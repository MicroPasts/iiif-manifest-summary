import { seedManifest, fetchManifestSummary, copyTextToClipboard } from './iiif-manifest-summary.esm.js';
import {
  ALL_CARD_FIELDS,
  DEFAULT_PLAYGROUND_STATE,
  PLAYGROUND_PRESETS,
  SEEDED_MANIFESTS,
  analyzeManifestSummary,
  applyConfigToElement,
  buildStarterSnippet,
  parseStateFromQuery,
  serializeStateToQuery,
} from './playground-config.js';

export function setupPlayground(doc = document, win = window) {
  for (const [uri, json] of Object.entries(SEEDED_MANIFESTS)) {
    seedManifest(uri, json);
  }

  let state = parseStateFromQuery(win.location?.search || '');
  let activeElement = null;
  let activeFramework = 'html';

  const els = {
    variantShadow: doc.getElementById('pg-variant-shadow'),
    variantTailwind: doc.getElementById('pg-variant-tailwind'),
    presetSelect: doc.getElementById('pg-preset'),
    manifestInput: doc.getElementById('pg-manifest'),
    langSelect: doc.getElementById('pg-lang'),
    viewerSelect: doc.getElementById('pg-viewer'),
    lazyCheckbox: doc.getElementById('pg-lazy'),
    themeSelect: doc.getElementById('pg-theme'),
    shadowOnlyGroup: doc.getElementById('pg-shadow-only'),
    tailwindOnlyGroup: doc.getElementById('pg-tailwind-only'),
    cardClassInput: doc.getElementById('pg-card-class'),
    accentInput: doc.getElementById('pg-accent'),
    accentClear: doc.getElementById('pg-accent-clear'),
    radiusSelect: doc.getElementById('pg-radius'),
    hideInspect: doc.getElementById('pg-hide-inspect'),
    inspectLabel: doc.getElementById('pg-inspect-label'),
    hideCopy: doc.getElementById('pg-hide-copy'),
    showAnnotationCount: doc.getElementById('pg-show-annotation-count'),
    showExtensions: doc.getElementById('pg-show-extensions'),
    extensionsInput: doc.getElementById('pg-extensions'),
    usePaintingThumbnail: doc.getElementById('pg-use-painting-thumbnail'),
    paintingThumbNote: doc.getElementById('pg-painting-thumb-note'),
    fieldsContainer: doc.getElementById('pg-fields'),
    fieldsAllBtn: doc.getElementById('pg-fields-all'),
    fieldsNoneBtn: doc.getElementById('pg-fields-none'),
    metadataFieldsInput: doc.getElementById('pg-metadata-fields'),
    previewHost: doc.getElementById('pg-preview-host'),
    previewHint: doc.getElementById('pg-preview-hint'),
    codeOutput: doc.getElementById('pg-code-output'),
    codeTabs: doc.getElementById('pg-code-tabs'),
    checkerFacts: doc.getElementById('pg-checker-facts'),
    checkerWarnings: doc.getElementById('pg-checker-warnings'),
    copyCodeBtn: doc.getElementById('pg-copy-code'),
    copyUrlBtn: doc.getElementById('pg-copy-url'),
    resetBtn: doc.getElementById('pg-reset'),
    statusRegion: doc.getElementById('pg-status'),
    eventLog: doc.getElementById('pg-event-log'),
  };

  // Populate presets dropdown
  if (els.presetSelect) {
    els.presetSelect.innerHTML = '';
    for (const preset of PLAYGROUND_PRESETS) {
      const opt = doc.createElement('option');
      opt.value = preset.manifest;
      opt.textContent = preset.label;
      els.presetSelect.appendChild(opt);
    }
    const customOpt = doc.createElement('option');
    customOpt.value = '__custom__';
    customOpt.textContent = 'Custom Manifest URL…';
    els.presetSelect.appendChild(customOpt);
  }

  // Build field checkboxes
  if (els.fieldsContainer) {
    els.fieldsContainer.innerHTML = '';
    for (const field of ALL_CARD_FIELDS) {
      const label = doc.createElement('label');
      label.className = 'inline-flex items-center gap-1.5 rounded-md border border-stone-200 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-800/70 px-2.5 py-1 text-xs cursor-pointer select-none';
      const input = doc.createElement('input');
      input.type = 'checkbox';
      input.value = field;
      input.dataset.pgField = field;
      input.className = 'rounded border-stone-300 text-sky-600 focus:ring-sky-500';
      const span = doc.createElement('span');
      span.className = 'font-mono';
      span.textContent = field;
      label.appendChild(input);
      label.appendChild(span);
      els.fieldsContainer.appendChild(label);
    }
  }

  function announce(msg) {
    if (els.statusRegion) els.statusRegion.textContent = msg;
  }

  function syncControlsFromState() {
    if (els.variantShadow) els.variantShadow.checked = state.variant === 'shadow';
    if (els.variantTailwind) els.variantTailwind.checked = state.variant === 'tailwind';
    if (els.manifestInput) els.manifestInput.value = state.manifest;
    if (els.langSelect) els.langSelect.value = state.lang;
    if (els.viewerSelect) els.viewerSelect.value = state.viewer;
    if (els.lazyCheckbox) els.lazyCheckbox.checked = state.lazy;
    if (els.presetSelect) {
      const match = PLAYGROUND_PRESETS.find((p) => p.manifest === state.manifest);
      els.presetSelect.value = match ? match.manifest : '__custom__';
    }
    if (els.themeSelect) els.themeSelect.value = state.theme;
    if (els.cardClassInput) els.cardClassInput.value = state.cardClass;
    if (els.accentInput) els.accentInput.value = state.accentColor || '#0284c7';
    if (els.radiusSelect) els.radiusSelect.value = state.radius;
    if (els.hideInspect) els.hideInspect.checked = state.hideInspect;
    if (els.inspectLabel) els.inspectLabel.value = state.inspectLabel;
    if (els.hideCopy) els.hideCopy.checked = state.hideCopy;
    if (els.showAnnotationCount) els.showAnnotationCount.checked = state.showAnnotationCount;
    if (els.showExtensions) els.showExtensions.checked = state.showExtensions;
    if (els.extensionsInput) els.extensionsInput.value = state.extensions;
    if (els.usePaintingThumbnail) els.usePaintingThumbnail.checked = state.usePaintingThumbnail;
    if (els.metadataFieldsInput) els.metadataFieldsInput.value = state.metadataFields;

    if (els.fieldsContainer) {
      els.fieldsContainer.querySelectorAll('input[data-pg-field]').forEach((cb) => {
        cb.checked = state.fields.includes(cb.value);
      });
    }

    if (els.shadowOnlyGroup) {
      els.shadowOnlyGroup.classList.toggle('hidden', state.variant !== 'shadow');
    }
    if (els.tailwindOnlyGroup) {
      els.tailwindOnlyGroup.classList.toggle('hidden', state.variant !== 'tailwind');
    }
  }

  function renderPreviewAndCode() {
    const tag = state.variant === 'tailwind' ? 'iiif-manifest-summary-tw' : 'iiif-manifest-summary';
    const needsMount = !activeElement || activeElement.tagName.toLowerCase() !== tag;
    if (needsMount) {
      els.previewHost.innerHTML = '';
      activeElement = doc.createElement(tag);
      applyConfigToElement(activeElement, state);
      els.previewHost.appendChild(activeElement);
    } else {
      applyConfigToElement(activeElement, state);
    }

    els.previewHint?.classList.toggle('hidden', state.fields.length > 0);

    if (els.codeOutput) {
      els.codeOutput.textContent = buildStarterSnippet(state, activeFramework);
    }

    if (els.checkerFacts && els.checkerWarnings) {
      fetchManifestSummary(state.manifest, { lang: state.lang }).then((summary) => {
        if (els.paintingThumbNote) {
          if (summary?.thumbnail) {
            els.paintingThumbNote.textContent =
              'Fallback only: this manifest already declares its own thumbnail, so toggling this has no visible effect here. Try Sample IIIF v3 or a Cookbook preset.';
            els.paintingThumbNote.classList.remove('hidden');
          } else {
            els.paintingThumbNote.textContent = '';
            els.paintingThumbNote.classList.add('hidden');
          }
        }
        const { facts, warnings } = analyzeManifestSummary(summary);
        els.checkerFacts.innerHTML = facts
          .map(
            (f) =>
              `<div class="rounded border border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950/60 px-2.5 py-1.5"><span class="block text-[10px] uppercase tracking-wide text-stone-500 dark:text-zinc-400">${f.label}</span><strong class="text-xs font-medium break-words">${f.value}</strong></div>`,
          )
          .join('');
        els.checkerWarnings.innerHTML = warnings.length
          ? warnings
              .map(
                (w) =>
                  `<li class="rounded border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1.5 text-xs text-amber-900 dark:text-amber-200">${w}</li>`,
              )
              .join('')
          : '<li class="rounded border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1.5 text-xs text-emerald-900 dark:text-emerald-200">No issues detected — manifest has thumbnail, rights, summary, and metadata.</li>';
      });
    }

    if (win.history && typeof win.history.replaceState === 'function') {
      const qs = serializeStateToQuery(state);
      const nextUrl = `${win.location.pathname}${qs}`;
      win.history.replaceState(null, '', nextUrl);
    }
  }

  function update(patch) {
    state = { ...state, ...patch };
    syncControlsFromState();
    renderPreviewAndCode();
  }

  els.variantShadow?.addEventListener('change', () => {
    if (els.variantShadow.checked) update({ variant: 'shadow' });
  });
  els.variantTailwind?.addEventListener('change', () => {
    if (els.variantTailwind.checked) update({ variant: 'tailwind' });
  });

  els.presetSelect?.addEventListener('change', () => {
    if (els.presetSelect.value !== '__custom__') {
      update({ manifest: els.presetSelect.value });
    } else {
      els.manifestInput?.focus();
    }
  });

  els.manifestInput?.addEventListener('change', () => {
    const val = els.manifestInput.value.trim();
    if (val) update({ manifest: val });
  });

  els.langSelect?.addEventListener('change', () => update({ lang: els.langSelect.value }));
  els.viewerSelect?.addEventListener('change', () => update({ viewer: els.viewerSelect.value }));
  els.lazyCheckbox?.addEventListener('change', () => update({ lazy: els.lazyCheckbox.checked }));
  els.codeTabs?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-pg-framework]');
    if (!btn) return;
    activeFramework = btn.dataset.pgFramework;
    els.codeTabs.querySelectorAll('[data-pg-framework]').forEach((b) => {
      const active = b === btn;
      b.setAttribute('aria-pressed', String(active));
      b.classList.toggle('bg-sky-600', active);
      b.classList.toggle('text-white', active);
    });
    if (els.codeOutput) {
      els.codeOutput.textContent = buildStarterSnippet(state, activeFramework);
    }
  });
  els.themeSelect?.addEventListener('change', () => update({ theme: els.themeSelect.value }));
  els.cardClassInput?.addEventListener('input', () => update({ cardClass: els.cardClassInput.value }));
  els.accentInput?.addEventListener('input', () => update({ accentColor: els.accentInput.value }));
  els.accentClear?.addEventListener('click', () => update({ accentColor: '' }));
  els.radiusSelect?.addEventListener('change', () => update({ radius: els.radiusSelect.value }));

  els.hideInspect?.addEventListener('change', () => update({ hideInspect: els.hideInspect.checked }));
  els.inspectLabel?.addEventListener('input', () => update({ inspectLabel: els.inspectLabel.value }));
  els.hideCopy?.addEventListener('change', () => update({ hideCopy: els.hideCopy.checked }));
  els.showAnnotationCount?.addEventListener('change', () =>
    update({ showAnnotationCount: els.showAnnotationCount.checked }),
  );
  els.showExtensions?.addEventListener('change', () =>
    update({ showExtensions: els.showExtensions.checked }),
  );
  els.extensionsInput?.addEventListener('input', () =>
    update({ extensions: els.extensionsInput.value }),
  );
  els.usePaintingThumbnail?.addEventListener('change', () =>
    update({ usePaintingThumbnail: els.usePaintingThumbnail.checked }),
  );
  els.metadataFieldsInput?.addEventListener('input', () =>
    update({ metadataFields: els.metadataFieldsInput.value }),
  );

  els.fieldsContainer?.addEventListener('change', () => {
    const selected = [];
    els.fieldsContainer.querySelectorAll('input[data-pg-field]:checked').forEach((cb) => {
      selected.push(cb.value);
    });
    update({ fields: selected });
  });

  els.fieldsAllBtn?.addEventListener('click', () => update({ fields: [...ALL_CARD_FIELDS] }));
  els.fieldsNoneBtn?.addEventListener('click', () => update({ fields: [] }));

  els.copyCodeBtn?.addEventListener('click', async () => {
    const ok = await copyTextToClipboard(els.codeOutput?.textContent || '');
    if (ok) {
      els.copyCodeBtn.textContent = 'Copied!';
      announce('Copied HTML snippet to clipboard.');
      win.setTimeout(() => {
        els.copyCodeBtn.textContent = 'Copy HTML';
      }, 1500);
    }
  });

  els.copyUrlBtn?.addEventListener('click', async () => {
    const ok = await copyTextToClipboard(win.location.href);
    if (ok) {
      els.copyUrlBtn.textContent = 'Link Copied!';
      announce('Copied shareable playground URL.');
      win.setTimeout(() => {
        els.copyUrlBtn.textContent = 'Copy Share URL';
      }, 1500);
    }
  });

  els.resetBtn?.addEventListener('click', () => {
    state = { ...DEFAULT_PLAYGROUND_STATE, fields: [...ALL_CARD_FIELDS] };
    syncControlsFromState();
    renderPreviewAndCode();
    announce('Configuration reset to defaults.');
  });

  els.previewHost?.addEventListener('heritage:select', (event) => {
    const detail = event.detail || {};
    if (els.eventLog) {
      const entry = `[${new Date().toLocaleTimeString()}] heritage:select → ${detail.label || 'Untitled'} (${detail.version || 'IIIF'}, ${detail.canvasCount ?? 0} canvases)\nURI: ${detail.uri || '—'}`;
      els.eventLog.textContent = entry;
    }
  });

  syncControlsFromState();
  renderPreviewAndCode();

  return {
    getState: () => ({ ...state }),
    update,
  };
}
