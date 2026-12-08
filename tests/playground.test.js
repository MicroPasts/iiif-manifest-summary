import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import {
  ALL_CARD_FIELDS,
  DEFAULT_PLAYGROUND_STATE,
  PLAYGROUND_PRESETS,
  SEEDED_MANIFESTS,
  applyConfigToElement,
  buildCssSnippet,
  buildHtmlSnippet,
  normalizePlaygroundState,
  parseStateFromQuery,
  serializeStateToQuery,
} from '../demo/playground-config.js';
import { summarizeManifest } from '../src/core.js';

test('seeded playground manifests normalize cleanly with expected features', () => {
  const v3 = summarizeManifest(
    SEEDED_MANIFESTS['https://example.org/iiif/antiquarian-topography/manifest.json'],
    'https://example.org/iiif/antiquarian-topography/manifest.json',
  );
  assert.equal(v3.version, 'IIIF v3');
  assert.equal(v3.canvasCount, 3);
  assert.equal(v3.annotationCount, 2);
  assert.deepEqual(v3.extensions, ['http://iiif.io/api/extension/navplace/context.json']);
  assert.equal(v3.allMetadata.length, 6);
  assert.ok(v3.fullSummary.length > 220);

  const v2 = summarizeManifest(
    SEEDED_MANIFESTS['https://example.org/iiif/hadrian-denarius/manifest.json'],
    'https://example.org/iiif/hadrian-denarius/manifest.json',
  );
  assert.equal(v2.version, 'IIIF v2');
  assert.equal(v2.canvasCount, 2);
  assert.equal(v2.rightsLabel, 'Public Domain Mark');
});

test('buildHtmlSnippet generates idiomatic shadow and tailwind markup with escaped attributes', () => {
  const shadowSnippet = buildHtmlSnippet({
    ...DEFAULT_PLAYGROUND_STATE,
    variant: 'shadow',
    theme: 'dark',
    inspectLabel: 'Open "Viewer" & Inspect',
    hideCopy: true,
    fields: ['label', 'thumbnail', 'metadata'],
    metadataFields: 'Repository, Shelfmark',
    extensions: 'CustomExt',
  });

  assert.match(shadowSnippet, /^<iiif-manifest-summary\n/);
  assert.match(shadowSnippet, /theme="dark"/);
  assert.match(shadowSnippet, /inspect-label="Open &quot;Viewer&quot; &amp; Inspect"/);
  assert.match(shadowSnippet, /hide-copy/);
  assert.match(shadowSnippet, /fields="label, thumbnail, metadata"/);
  assert.match(shadowSnippet, /metadata-fields="Repository, Shelfmark"/);
  assert.match(shadowSnippet, /extensions="CustomExt"/);
  assert.doesNotMatch(shadowSnippet, /card-class=/);

  const twSnippet = buildHtmlSnippet({
    ...DEFAULT_PLAYGROUND_STATE,
    variant: 'tailwind',
    theme: 'dark',
    cardClass: 'border-sky-400 shadow-lg',
    hideInspect: true,
    inspectLabel: 'Ignored when hidden',
    showAnnotationCount: false,
    showExtensions: false,
    usePaintingThumbnail: false,
  });

  assert.match(twSnippet, /^<iiif-manifest-summary-tw\n/);
  assert.match(twSnippet, /card-class="border-sky-400 shadow-lg"/);
  assert.match(twSnippet, /hide-inspect/);
  assert.doesNotMatch(twSnippet, /theme=/);
  assert.doesNotMatch(twSnippet, /inspect-label=/);
  assert.doesNotMatch(twSnippet, /show-annotation-count/);
  assert.doesNotMatch(twSnippet, /fields=/);
});

test('buildCssSnippet emits CSS custom properties only for Shadow DOM when configured', () => {
  assert.equal(buildCssSnippet(DEFAULT_PLAYGROUND_STATE), '');
  const css = buildCssSnippet({
    ...DEFAULT_PLAYGROUND_STATE,
    variant: 'shadow',
    accentColor: '#7c3aed',
    radius: '0.75rem',
  });
  assert.match(css, /--iiif-accent: #7c3aed;/);
  assert.match(css, /--iiif-radius: 0\.75rem;/);

  assert.equal(
    buildCssSnippet({
      ...DEFAULT_PLAYGROUND_STATE,
      variant: 'tailwind',
      accentColor: '#7c3aed',
    }),
    '',
  );
});

test('applyConfigToElement sets and clears attributes and CSS properties accurately', () => {
  const attrs = new Map();
  const props = new Map();
  const mockEl = {
    setAttribute(name, value) { attrs.set(name, value); },
    removeAttribute(name) { attrs.delete(name); },
    getAttribute(name) { return attrs.has(name) ? attrs.get(name) : null; },
    style: {
      setProperty(k, v) { props.set(k, v); },
      removeProperty(k) { props.delete(k); },
    },
  };

  applyConfigToElement(mockEl, {
    ...DEFAULT_PLAYGROUND_STATE,
    variant: 'shadow',
    theme: 'dark',
    hideCopy: true,
    fields: ['label', 'rights'],
    accentColor: '#10b981',
    radius: '1.25rem',
  });

  assert.equal(attrs.get('theme'), 'dark');
  assert.equal(attrs.get('hide-copy'), '');
  assert.equal(attrs.get('fields'), 'label, rights');
  assert.equal(props.get('--iiif-accent'), '#10b981');
  assert.equal(props.get('--iiif-radius'), '1.25rem');

  applyConfigToElement(mockEl, {
    ...DEFAULT_PLAYGROUND_STATE,
    variant: 'shadow',
    theme: 'auto',
    hideCopy: false,
    fields: [...ALL_CARD_FIELDS],
    accentColor: '',
    radius: '',
  });

  assert.equal(attrs.has('theme'), false);
  assert.equal(attrs.has('hide-copy'), false);
  assert.equal(attrs.has('fields'), false);
  assert.equal(props.has('--iiif-accent'), false);
  assert.equal(props.has('--iiif-radius'), false);
});

test('URL query serialization and parsing round-trips playground state', () => {
  assert.equal(serializeStateToQuery(DEFAULT_PLAYGROUND_STATE), '');

  const custom = normalizePlaygroundState({
    variant: 'tailwind',
    manifest: PLAYGROUND_PRESETS[2].manifest,
    cardClass: 'border-amber-400',
    hideInspect: false,
    inspectLabel: 'Open',
    hideCopy: true,
    showAnnotationCount: false,
    showExtensions: true,
    extensions: 'navPlace, Custom',
    usePaintingThumbnail: false,
    fields: ['label', 'summary', 'metadata'],
    metadataFields: 'Repository, Date',
  });

  const query = serializeStateToQuery(custom);
  assert.ok(query.startsWith('?'));
  const restored = parseStateFromQuery(query);
  assert.deepEqual(restored, custom);
});

test('published playground and docs build artifacts exist and stay synced with demo sources', () => {
  for (const file of ['playground.html', 'playground.js', 'playground-config.js']) {
    const demoContent = readFileSync(new URL(`../demo/${file}`, import.meta.url), 'utf8');
    const docsContent = readFileSync(new URL(`../docs/${file}`, import.meta.url), 'utf8');
    assert.equal(docsContent, demoContent, `docs/${file} should match demo/${file}`);
  }
  const html = readFileSync(new URL('../demo/playground.html', import.meta.url), 'utf8');
  assert.match(html, /id="pg-preview-hint"[^>]*class="hidden/);
  const js = readFileSync(new URL('../demo/playground.js', import.meta.url), 'utf8');
  assert.match(js, /previewHint\?\.classList\.toggle\('hidden', state\.fields\.length > 0\)/);
  assert.equal(existsSync(new URL('../docs/.nojekyll', import.meta.url)), true);
  assert.equal(existsSync(new URL('../docs/guide/index.html', import.meta.url)), true);
  assert.equal(existsSync(new URL('../docs/guide/search-index.json', import.meta.url)), true);
  assert.equal(existsSync(new URL('../docs/images/screenshot-summary-iiif.png', import.meta.url)), true);
});
