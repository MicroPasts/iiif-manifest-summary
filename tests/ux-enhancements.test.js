import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildViewerUrl,
  clearManifestCache,
  extractCollectionManifests,
  fetchManifestSummary,
  getUiLabels,
  seedManifest,
  summarizeManifest,
} from '../src/core.js';
import {
  DEFAULT_PLAYGROUND_STATE,
  analyzeManifestSummary,
  buildStarterSnippet,
} from '../demo/playground-config.js';

test('buildViewerUrl builds preset and custom viewer URLs', () => {
  const uri = 'https://example.org/iiif/book/manifest.json';
  assert.match(buildViewerUrl('mirador', uri), /projectmirador\.org.*iiif-content=https%3A%2F%2F/);
  assert.match(buildViewerUrl('uv', uri), /uv-v4\.netlify\.app.*manifest=https%3A%2F%2F/);
  assert.match(buildViewerUrl('theseus', uri), /theseusviewer\.org/);
  assert.match(buildViewerUrl('clover', uri), /clover-iiif/);
  assert.equal(
    buildViewerUrl('https://my.museum/view?m={manifest}', uri),
    `https://my.museum/view?m=${encodeURIComponent(uri)}`,
  );
  assert.equal(buildViewerUrl('unknown', uri), null);
});

test('extractCollectionManifests handles v3 items and v2 manifests/members', () => {
  const v3 = extractCollectionManifests({
    type: 'Collection',
    items: [
      { id: 'https://example.org/m1', type: 'Manifest' },
      { id: 'https://example.org/sub', type: 'Collection' },
      { id: 'https://example.org/m2', type: 'Manifest' },
    ],
  });
  assert.deepEqual(v3, ['https://example.org/m1', 'https://example.org/m2']);

  const v2 = extractCollectionManifests({
    '@type': 'sc:Collection',
    manifests: [{ '@id': 'https://example.org/v2-1', '@type': 'sc:Manifest' }],
  });
  assert.deepEqual(v2, ['https://example.org/v2-1']);
});

test('lang support selects Welsh/French language maps and UI labels', async () => {
  clearManifestCache();
  seedManifest('https://example.org/bilingual', {
    '@context': 'http://iiif.io/api/presentation/3/context.json',
    id: 'https://example.org/bilingual',
    type: 'Manifest',
    label: { en: ['English Title'], cy: ['Teitl Cymraeg'], fr: ['Titre Français'] },
    items: [],
  });

  const cy = await fetchManifestSummary('https://example.org/bilingual', { lang: 'cy' });
  const fr = await fetchManifestSummary('https://example.org/bilingual', { lang: 'fr' });
  assert.equal(cy.label, 'Teitl Cymraeg');
  assert.equal(fr.label, 'Titre Français');

  assert.equal(getUiLabels('cy').inspect, 'Archwilio');
  assert.equal(getUiLabels('fr').copyUri, 'Copier l’URI');
  assert.equal(getUiLabels('cy', { inspect: 'Gweld' }).inspect, 'Gweld');
  clearManifestCache();
});

test('network/CORS failure produces a clearer message', async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); };
    clearManifestCache();
    const res = await fetchManifestSummary('https://blocked.example.org/manifest.json');
    assert.equal(res.error, true);
    assert.match(res.summary, /CORS|browser access/i);
  } finally {
    globalThis.fetch = originalFetch;
    clearManifestCache();
  }
});

test('analyzeManifestSummary reports facts and flags missing fields', () => {
  const minimal = summarizeManifest({ items: [] }, 'https://example.org/min');
  const report = analyzeManifestSummary(minimal);
  assert.ok(report.facts.some((f) => f.label === 'IIIF Version' && f.value === 'IIIF v3'));
  assert.ok(report.warnings.some((w) => /thumbnail/i.test(w)));
  assert.ok(report.warnings.some((w) => /rights/i.test(w)));
});

test('buildStarterSnippet generates HTML, CDN, React, Vue, and WordPress snippets', () => {
  const state = { ...DEFAULT_PLAYGROUND_STATE, lang: 'cy', viewer: 'mirador', lazy: true };
  assert.match(buildStarterSnippet(state, 'html'), /lang="cy"/);
  assert.match(buildStarterSnippet(state, 'html'), /viewer="mirador"/);
  assert.match(buildStarterSnippet(state, 'html'), /loading="lazy"/);
  assert.match(buildStarterSnippet(state, 'cdn'), /cdn\.jsdelivr\.net/);
  assert.match(buildStarterSnippet(state, 'react'), /export function ManifestCard/);
  assert.match(buildStarterSnippet(state, 'vue'), /<template>/);
  assert.match(buildStarterSnippet(state, 'wordpress'), /WordPress Custom HTML/);
});

class MockEl {
  constructor() {
    this.attributes = {};
    this.isConnected = true;
  }
  attachShadow() { this.shadowRoot = { innerHTML: '', querySelector() { return null; } }; }
  querySelector() { return null; }
  getAttribute(name) { return Object.hasOwn(this.attributes, name) ? this.attributes[name] : null; }
  hasAttribute(name) { return Object.hasOwn(this.attributes, name); }
}

globalThis.HTMLElement = MockEl;
globalThis.customElements = { get() {}, define() {} };
const { IiifManifestSummary } = await import('../src/shadow.js');

test('Shadow component renders skeleton, viewer link, Welsh UI labels, and direct error link', () => {
  const el = new IiifManifestSummary();
  el.attributes.lang = 'cy';
  el.attributes.viewer = 'mirador';
  el._renderLoading();
  assert.match(el.shadowRoot.innerHTML, /aria-busy="true"/);

  el._data = summarizeManifest({
    id: 'https://example.org/m',
    label: { cy: ['Llyfr'] },
    items: [],
  });
  el._renderData();
  assert.match(el.shadowRoot.innerHTML, /Agor yn y gwyliwr/);
  assert.match(el.shadowRoot.innerHTML, /Archwilio/);
  assert.match(el.shadowRoot.innerHTML, /projectmirador\.org/);

  el._data = { ...el._data, error: true, summary: 'Unable to load manifest — CORS' };
  el._renderData();
  assert.match(el.shadowRoot.innerHTML, /Agor y maniffest yn uniongyrchol/);
});

test('loading="lazy" defers load until IntersectionObserver reports intersection', () => {
  let observerCb = null;
  const originalIO = globalThis.IntersectionObserver;
  globalThis.IntersectionObserver = class {
    constructor(cb) { observerCb = cb; }
    observe() {}
    disconnect() {}
  };
  try {
    const el = new IiifManifestSummary();
    el.attributes.loading = 'lazy';
    el.attributes.manifest = 'https://example.org/lazy';
    let loaded = null;
    el.load = (u) => { loaded = u; };
    el.connectedCallback();
    assert.equal(loaded, null);
    observerCb([{ isIntersecting: true }]);
    assert.equal(loaded, 'https://example.org/lazy');
  } finally {
    globalThis.IntersectionObserver = originalIO;
  }
});
