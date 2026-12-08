import {
  fetchManifestSummary,
  emitManifestSelect,
  copyTextToClipboard,
  getCardOptions,
  updateActionVisibility,
  getInspectLabel,
  getUiLabels,
  buildViewerUrl,
} from './core.js';

export class IiifManifestSummaryTailwind extends HTMLElement {
  static get observedAttributes() {
    return ['manifest', 'card-class', 'lang', 'viewer', 'loading', 'hide-inspect', 'hide-copy', 'inspect-label', 'fields', 'metadata-fields', 'show-annotation-count', 'show-extensions', 'extensions', 'use-painting-thumbnail'];
  }

  static classes = {
    card:
      'rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 text-zinc-900 dark:text-zinc-100',
    btn:
      'rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 px-2.5 py-1 text-[11px] font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors',
  };

  constructor() {
    super();
    this._data = null;
    this._initialized = false;
    this.labels = null;
    this._observer = null;
    this._onExternalSelect = this._onExternalSelect.bind(this);
  }

  connectedCallback() {
    if (this._initialized) return;
    this._initialized = true;
    const url = this.getAttribute('manifest');
    if (url) this._scheduleLoad(url);

    const listenEvent = this.getAttribute('listen');
    if (listenEvent) {
      window.addEventListener(listenEvent, this._onExternalSelect);
    }
  }

  disconnectedCallback() {
    this._disconnectObserver();
    const listenEvent = this.getAttribute('listen');
    if (listenEvent) {
      window.removeEventListener(listenEvent, this._onExternalSelect);
    }
  }

  _disconnectObserver() {
    if (this._observer) {
      this._observer.disconnect();
      this._observer = null;
    }
  }

  _scheduleLoad(url) {
    this._disconnectObserver();
    if (this.getAttribute('loading') === 'lazy' && typeof IntersectionObserver === 'function') {
      this._renderLoading();
      this._observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            this._disconnectObserver();
            this.load(url);
          }
        },
        { rootMargin: '200px' },
      );
      this._observer.observe(this);
      return;
    }
    this.load(url);
  }

  attributeChangedCallback(name, oldVal, newVal) {
    if (oldVal === newVal) return;
    if (name === 'manifest' && newVal) {
      if (this.isConnected) this._scheduleLoad(newVal);
    } else if (name === 'lang') {
      const url = this.getAttribute('manifest');
      if (url && this.isConnected) this.load(url);
      else if (this._data && !this._loading) this._renderData();
    } else if (name === 'hide-inspect' || name === 'hide-copy') {
      updateActionVisibility(this, name === 'hide-inspect' ? '[data-iiif-select]' : '[data-iiif-copy]', newVal !== null);
    } else if (name === 'inspect-label') {
      const button = this.querySelector('[data-iiif-select]');
      const ui = getUiLabels(this.getAttribute('lang'), this.labels);
      if (button) button.textContent = getInspectLabel(newVal, ui.inspect);
    } else if (['card-class', 'viewer', 'fields', 'metadata-fields', 'show-annotation-count', 'show-extensions', 'extensions', 'use-painting-thumbnail'].includes(name) && !this._loading) {
      this._renderData();
    }
  }

  _onExternalSelect(e) {
    if (e.detail?.manifest) {
      this.setAttribute('manifest', e.detail.manifest);
      this.load(e.detail.manifest);
    }
  }

  _renderLoading() {
    const c = IiifManifestSummaryTailwind.classes;
    const ui = getUiLabels(this.getAttribute('lang'), this.labels);
    this.innerHTML = `
      <div class="${c.card} animate-pulse space-y-3" role="status" aria-busy="true">
        <span class="sr-only">${this._esc(ui.loading)}</span>
        <div class="flex items-center justify-between">
          <div class="h-4 w-14 rounded bg-zinc-200 dark:bg-zinc-800"></div>
          <div class="h-3 w-20 rounded bg-zinc-200 dark:bg-zinc-800"></div>
        </div>
        <div class="flex items-center gap-3">
          <div class="h-14 w-14 shrink-0 rounded bg-zinc-200 dark:bg-zinc-800"></div>
          <div class="flex-1 space-y-2">
            <div class="h-4 w-3/4 rounded bg-zinc-200 dark:bg-zinc-800"></div>
            <div class="h-3 w-1/2 rounded bg-zinc-200 dark:bg-zinc-800"></div>
          </div>
        </div>
        <div class="space-y-1.5">
          <div class="h-3 w-full rounded bg-zinc-200 dark:bg-zinc-800"></div>
          <div class="h-3 w-5/6 rounded bg-zinc-200 dark:bg-zinc-800"></div>
        </div>
      </div>
    `;
  }

  async load(url) {
    this._loading = true;
    this._renderLoading();
    const lang = this.getAttribute('lang') || 'en';
    this._data = await fetchManifestSummary(url, { lang });
    this._loading = false;
    this._renderData();
  }

  _esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  _renderData() {
    const d = this._data;
    if (!d) return;
    const c = IiifManifestSummaryTailwind.classes;
    const ui = getUiLabels(this.getAttribute('lang'), this.labels);
    const viewerUrl = !d.error ? buildViewerUrl(this.getAttribute('viewer'), d.uri) : null;
    const { fields, metadata, extensions } = getCardOptions(this, d);
    const show = (field) => fields.has(field);
    const thumbnail = d.thumbnail || (this.hasAttribute('use-painting-thumbnail') && d.paintingThumbnail);
    const cardClass = `${c.card} ${this.getAttribute('card-class') || ''}`.trim();

    this.innerHTML = `
      <div class="${cardClass}">
        ${show('version') || show('canvas-count') ? `<div class="flex items-center justify-between gap-2 mb-2">
          ${show('version') ? `<span class="inline-flex items-center rounded bg-sky-700 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">${this._esc(d.version)}</span>` : ''}
          ${show('canvas-count') ? `<span class="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">${d.canvasCount} ${this._esc(ui.canvases)}</span>` : ''}
        </div>` : ''}

        ${show('label') || (show('thumbnail') && thumbnail) ? `<div class="flex items-start gap-3">
          ${show('thumbnail') && thumbnail ? `<button type="button" data-open-lightbox aria-label="View larger thumbnail" class="shrink-0 rounded border-0 p-0">
            <img src="${this._esc(thumbnail)}" alt="" class="h-14 w-14 rounded object-cover border border-zinc-200 dark:border-zinc-700">
          </button>` : ''}
          ${show('label') ? `<div class="min-w-0">
            <h3 class="text-sm font-bold text-zinc-900 dark:text-zinc-100 leading-snug">${this._esc(d.label)}</h3>
          </div>` : ''}
        </div>` : ''}

        ${(show('summary') || d.error) && d.summary ? `<p class="mt-2 text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">${this._esc(d.summary)}</p>` : ''}
        ${d.error && /^https?:\/\//i.test(d.uri || '') ? `<a href="${this._esc(d.uri)}" target="_blank" rel="noopener noreferrer" class="mt-1.5 inline-block text-xs font-medium text-sky-700 dark:text-sky-400 underline">${this._esc(ui.openManifest)} ↗</a>` : ''}
        ${(show('summary') || d.error) && d.fullSummary && d.fullSummary !== d.summary ? `<button type="button" data-iiif-summary-toggle aria-expanded="false" class="${c.btn} mt-1">${this._esc(ui.readMore)}</button>` : ''}
        ${show('annotation-count') && this.hasAttribute('show-annotation-count') && d.annotationCount != null ? `<div class="mt-2 break-words text-xs">${this._esc(ui.embeddedAnnotations)}: ${d.annotationCount}</div>` : ''}
        ${show('extensions') && this.hasAttribute('show-extensions') && !d.error ? `<div class="mt-2 break-words text-xs">${this._esc(ui.extensions)}: ${extensions.length ? extensions.map(({ value, label }) => `<span title="${this._esc(value)}">${this._esc(label)}</span>`).join(', ') : this._esc(ui.noneDeclared)}</div>` : ''}

        ${
          show('metadata') && metadata?.length
            ? `<div class="mt-2.5 grid grid-cols-2 gap-2 rounded-md bg-zinc-50 dark:bg-zinc-950/70 p-2 text-xs border border-zinc-200/70 dark:border-zinc-800">${metadata
                .map(
                  (m) =>
                    `<div><span class="block text-[10px] uppercase tracking-wide text-zinc-500 dark:text-zinc-400">${this._esc(m.label)}</span><strong class="font-medium text-zinc-900 dark:text-zinc-100">${this._esc(m.value)}</strong></div>`
                )
                .join('')}</div>`
            : ''
        }

        <div class="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 dark:border-zinc-800 pt-2 text-[11px]">
          ${show('rights') ? `<span class="inline-block max-w-full break-words rounded border border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.5 font-medium text-zinc-800 dark:text-zinc-200" title="${this._esc(d.rights)}">${this._esc(ui.rights)}: ${this._esc(d.rightsLabel || d.rights)}</span>` : ''}
          <div class="flex items-center gap-1.5">
            ${viewerUrl ? `<a href="${this._esc(viewerUrl)}" target="_blank" rel="noopener noreferrer" data-iiif-viewer class="${c.btn} inline-flex items-center">${this._esc(ui.openInViewer)} ↗</a>` : ''}
            <button type="button" data-iiif-copy data-uri="${this._esc(d.uri)}" class="${c.btn}"${this.hasAttribute('hide-copy') ? ' hidden style="display: none"' : ''}>${this._esc(ui.copyUri)}</button>
            <button type="button" data-iiif-select class="${c.btn}"${this.hasAttribute('hide-inspect') ? ' hidden style="display: none"' : ''}>${this._esc(getInspectLabel(this.getAttribute('inspect-label'), ui.inspect))}</button>
          </div>
        </div>
      </div>
      ${show('thumbnail') && thumbnail ? `<dialog data-iiif-lightbox aria-label="Larger manifest thumbnail" class="w-[min(90vw,900px)] max-h-[90vh] rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-3 text-zinc-900 dark:text-zinc-100 backdrop:bg-black/75">
        <button type="button" data-close-lightbox aria-label="${this._esc(ui.close)}" class="${c.btn} float-right mb-2">${this._esc(ui.close)}</button>
        <img src="${this._esc(thumbnail)}" alt="${this._esc(d.label)}" class="block h-auto max-h-[calc(90vh-52px)] w-full object-contain">
      </dialog>` : ''}
    `;

    this.querySelector('[data-iiif-summary-toggle]')?.addEventListener('click', (event) => {
      const button = event.currentTarget;
      const expanded = button.getAttribute('aria-expanded') === 'true';
      button.previousElementSibling.textContent = expanded ? d.summary : d.fullSummary;
      button.setAttribute('aria-expanded', String(!expanded));
      button.textContent = expanded ? ui.readMore : ui.readLess;
    });

    const lightbox = this.querySelector('[data-iiif-lightbox]');
    this.querySelector('[data-open-lightbox]')?.addEventListener('click', () => {
      if (typeof lightbox?.showModal === 'function') lightbox.showModal();
      else lightbox?.setAttribute('open', '');
    });
    this.querySelector('[data-close-lightbox]')?.addEventListener('click', () => {
      if (typeof lightbox?.close === 'function') lightbox.close();
      else lightbox?.removeAttribute('open');
    });
    lightbox?.addEventListener('click', (event) => {
      if (event.target === lightbox) {
        if (typeof lightbox.close === 'function') lightbox.close();
        else lightbox.removeAttribute('open');
      }
    });

    this.querySelector('[data-iiif-copy]')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const ok = await copyTextToClipboard(btn.getAttribute('data-uri') || '');
      if (ok) {
        btn.textContent = ui.copied;
        setTimeout(() => {
          btn.textContent = ui.copyUri;
        }, 1200);
      }
    });

    this.querySelector('[data-iiif-select]')?.addEventListener('click', () => {
      emitManifestSelect(this, d);
    });
  }
}

if (!customElements.get('iiif-manifest-summary-tw')) {
  customElements.define('iiif-manifest-summary-tw', IiifManifestSummaryTailwind);
}