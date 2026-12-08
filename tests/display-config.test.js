import assert from 'node:assert/strict';
import test from 'node:test';
import { emitManifestSelect, getCardOptions, summarizeManifest } from '../src/core.js';

class MockElement {
  constructor() {
    this.attributes = {};
    this.isConnected = true;
    this.events = [];
  }
  attachShadow() {
    this.shadowRoot = {
      innerHTML: '',
      querySelector() { return null; },
    };
  }
  querySelector() { return null; }
  getAttribute(name) {
    return Object.hasOwn(this.attributes, name) ? this.attributes[name] : null;
  }
  hasAttribute(name) {
    return Object.hasOwn(this.attributes, name);
  }
  dispatchEvent(event) {
    this.events.push(event);
    return true;
  }
}

globalThis.HTMLElement = MockElement;
globalThis.customElements = { get() {}, define() {} };
if (typeof globalThis.CustomEvent === 'undefined') {
  globalThis.CustomEvent = class CustomEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.bubbles = Boolean(init.bubbles);
      this.composed = Boolean(init.composed);
      this.detail = init.detail;
    }
  };
}

const { IiifManifestSummary } = await import('../src/shadow.js');
const { IiifManifestSummaryTailwind } = await import('../src/tailwind-component.js');

const richManifest = {
  '@context': 'http://iiif.io/api/presentation/3/context.json',
  id: 'https://example.org/iiif/rich/manifest.json',
  type: 'Manifest',
  label: { en: ['Rich Sample Manuscript'] },
  summary: { en: ['A concise archival description.'] },
  rights: 'http://creativecommons.org/licenses/by/4.0/',
  metadata: [
    { label: { en: ['Repository'] }, value: { en: ['Bodleian'] } },
    { label: { en: ['Date'] }, value: { en: ['1450'] } },
    { label: { en: ['Language'] }, value: { en: ['Latin'] } },
    { label: { en: ['Material'] }, value: { en: ['Vellum'] } },
    { label: { en: ['Shelfmark'] }, value: { en: ['MS. Bodl. 123'] } },
  ],
  items: [{ type: 'Canvas', id: 'c1' }, { type: 'Canvas', id: 'c2' }],
};

for (const Component of [IiifManifestSummary, IiifManifestSummaryTailwind]) {
  test(`${Component.name} filters sections with fields and selects entries with metadata-fields`, () => {
    const el = new Component();
    const root = el.shadowRoot || el;
    el._data = summarizeManifest(richManifest);

    el.attributes.fields = 'label, metadata';
    el.attributes['metadata-fields'] = 'Shelfmark, Repository';
    el._renderData();

    assert.match(root.innerHTML, /Rich Sample Manuscript/);
    assert.match(root.innerHTML, /MS\. Bodl\. 123/);
    assert.match(root.innerHTML, /Bodleian/);
    assert.doesNotMatch(root.innerHTML, /Vellum/);
    assert.doesNotMatch(root.innerHTML, /CC BY 4\.0/);
    assert.doesNotMatch(root.innerHTML, /2 canvases/);
  });

  test(`${Component.name} supports custom inspect-label and hide-inspect / hide-copy`, () => {
    const el = new Component();
    const root = el.shadowRoot || el;
    el._data = summarizeManifest(richManifest);
    el.attributes['inspect-label'] = 'Open in Viewer';
    el._renderData();

    assert.match(root.innerHTML, /Open in Viewer/);

    el.attributes['hide-inspect'] = '';
    el.attributes['hide-copy'] = '';
    el._renderData();

    assert.match(root.innerHTML, /(?:class="[^"]*select-btn[^"]*"|data-iiif-select)[^>]*hidden/);
    assert.match(root.innerHTML, /(?:class="[^"]*copy-uri[^"]*"|data-iiif-copy)[^>]*hidden/);
  });
}

test('IiifManifestSummary supports instance-level custom template', () => {
  const el = new IiifManifestSummary();
  el._data = summarizeManifest(richManifest);
  el.template = (summary, escapeHtml) =>
    `<section class="custom">${escapeHtml(summary.label)} (${summary.canvasCount})</section>`;
  el._renderData();
  assert.match(el.shadowRoot.innerHTML, /<section class="custom">Rich Sample Manuscript \(2\)<\/section>/);
});

test('IiifManifestSummaryTailwind reacts to dynamic manifest and card-class attribute changes', () => {
  assert.ok(IiifManifestSummaryTailwind.observedAttributes.includes('manifest'));
  assert.ok(IiifManifestSummaryTailwind.observedAttributes.includes('card-class'));

  const el = new IiifManifestSummaryTailwind();
  el._data = summarizeManifest(richManifest);
  el._renderData();

  el.attributes['card-class'] = 'border-sky-400 shadow-lg';
  el.attributeChangedCallback('card-class', null, 'border-sky-400 shadow-lg');
  assert.match(el.innerHTML, /border-sky-400 shadow-lg/);

  let loadedUrl = null;
  el.load = (url) => { loadedUrl = url; };
  el.attributes.manifest = 'https://example.org/iiif/next/manifest.json';
  el.attributeChangedCallback('manifest', null, 'https://example.org/iiif/next/manifest.json');
  assert.equal(loadedUrl, 'https://example.org/iiif/next/manifest.json');
});

test('getCardOptions warns on unknown fields and ignores them', () => {
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (msg) => warnings.push(msg);
  try {
    const el = new MockElement();
    el.attributes.fields = 'label, nonexistent-field';
    const opts = getCardOptions(el, summarizeManifest(richManifest));
    assert.equal(opts.fields.has('label'), true);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /nonexistent-field/);
  } finally {
    console.warn = originalWarn;
  }
});

test('emitManifestSelect dispatches a bubbling, composed heritage:select event', () => {
  const target = new MockElement();
  const data = summarizeManifest(richManifest);
  emitManifestSelect(target, data);
  assert.equal(target.events.length, 1);
  const ev = target.events[0];
  assert.equal(ev.type, 'heritage:select');
  assert.equal(ev.bubbles, true);
  assert.equal(ev.composed, true);
  assert.deepEqual(ev.detail, {
    uri: 'https://example.org/iiif/rich/manifest.json',
    label: 'Rich Sample Manuscript',
    canvasCount: 2,
    version: 'IIIF v3',
  });
});
