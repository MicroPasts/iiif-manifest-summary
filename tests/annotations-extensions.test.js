import assert from 'node:assert/strict';
import test from 'node:test';
import { clearManifestCache, fetchManifestSummary, seedManifest, summarizeManifest } from '../src/core.js';

const extension = 'http://iiif.io/api/extension/navplace/context.json';
const manifest = {
  '@context': [extension, 'http://iiif.io/api/presentation/3/context.json', extension],
  type: 'Manifest',
  items: [{
    type: 'Canvas',
    items: [{
      type: 'AnnotationPage',
      items: [
        { id: 'painting', type: 'Annotation', motivation: 'painting', body: { type: 'Image' } },
        { id: 'comment', type: 'Annotation', motivation: 'commenting', body: { type: 'TextualBody' } },
        { id: 'reference-only', type: 'Annotation' },
      ],
    }],
    annotations: [{ id: 'external-page', type: 'AnnotationPage' }],
  }],
};

test('counts embedded v3 annotations including paintings, not references', () => {
  const result = summarizeManifest(manifest);
  assert.equal(result.annotationCount, 2);
  assert.deepEqual(result.extensions, [extension]);
});

test('counts v2 annotations and ignores untyped objects and context definitions', () => {
  const result = summarizeManifest({
    '@context': ['http://iiif.io/api/presentation/2/context.json', 'https://example.org/context.json', { type: 'Annotation', body: 'not an annotation' }],
    sequences: [{ canvases: [{
      images: [{ '@type': 'oa:Annotation', motivation: 'sc:painting', resource: {} }],
      otherContent: [{ '@type': 'sc:AnnotationList', resources: [
        { '@type': 'oa:Annotation', on: 'canvas', resource: {} },
        { '@type': 'oa:Annotation', '@id': 'https://example.org/reference' },
        { body: 'untyped' },
      ] }],
    }] }],
  });
  assert.equal(result.annotationCount, 2);
  assert.deepEqual(result.extensions, ['https://example.org/context.json']);
});

test('reports no embedded annotations or additional contexts when absent', () => {
  const result = summarizeManifest({ '@context': 'https://iiif.io/api/presentation/3/context.json', items: [] });
  assert.equal(result.annotationCount, 0);
  assert.deepEqual(result.extensions, []);
});

test('handles repeated object references and cycles without counting twice', () => {
  const annotation = { type: 'Annotation', body: 'value' };
  const object = { items: [annotation, annotation] };
  object.self = object;
  assert.equal(summarizeManifest(object).annotationCount, 1);
});

test('seeded summaries are cached without fetching referenced annotation pages', async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = () => { throw new Error('unexpected network request'); };
    clearManifestCache();
    seedManifest('https://example.org/manifest', manifest);
    const result = await fetchManifestSummary('https://example.org/manifest');
    assert.equal(result.annotationCount, 2);
    assert.deepEqual(result.extensions, [extension]);
  } finally {
    globalThis.fetch = originalFetch;
    clearManifestCache();
  }
});

test('fetch failure does not report a misleading annotation count', async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => ({ ok: false, status: 404 });
    clearManifestCache();
    const result = await fetchManifestSummary('https://example.org/missing');
    assert.equal(result.error, true);
    assert.equal(result.annotationCount, null);
    assert.deepEqual(result.extensions, []);
  } finally {
    globalThis.fetch = originalFetch;
    clearManifestCache();
  }
});

class MockRoot {
  querySelector() { return null; }
}

globalThis.HTMLElement = class extends MockRoot {
  constructor() {
    super();
    this.attributes = {};
    this.isConnected = true;
  }
  attachShadow() { this.shadowRoot = new MockRoot(); }
  getAttribute(name) { return Object.hasOwn(this.attributes, name) ? this.attributes[name] : null; }
  hasAttribute(name) { return Object.hasOwn(this.attributes, name); }
};
globalThis.customElements = { get() {}, define() {} };
const { IiifManifestSummary } = await import('../src/shadow.js');
const { IiifManifestSummaryTailwind } = await import('../src/tailwind-component.js');

for (const Component of [IiifManifestSummary, IiifManifestSummaryTailwind]) {
  test(`${Component.name} opts into indicators and updates them without reloading`, () => {
    const component = new Component();
    const root = component.shadowRoot || component;
    component._data = summarizeManifest(manifest);
    component._renderData();
    assert.doesNotMatch(root.innerHTML, /Embedded annotations:|Extensions \/ additional contexts:/);

    component.attributes['show-annotation-count'] = '';
    component.attributeChangedCallback('show-annotation-count', null, '');
    assert.match(root.innerHTML, /Embedded annotations: 2/);
    assert.doesNotMatch(root.innerHTML, /Extensions \/ additional contexts:/);

    component.attributes['show-extensions'] = '';
    component.attributes.extensions = `${extension}, Extra <feature> & more`;
    component.attributeChangedCallback('show-extensions', null, '');
    assert.match(root.innerHTML, /Extensions \/ additional contexts:/);
    assert.match(root.innerHTML, /Extra &lt;feature&gt; &amp; more/);
    assert.match(root.innerHTML, /title="http:\/\/iiif\.io\/api\/extension\/navplace\/context\.json">navPlace<\/span>/);
    assert.equal(root.innerHTML.split(extension).length - 1, 1);

    component.attributes.extensions = 'Another feature';
    component.attributeChangedCallback('extensions', 'old', 'Another feature');
    assert.match(root.innerHTML, /Another feature/);
    assert.doesNotMatch(root.innerHTML, /Extra &lt;feature/);

    component.attributes.fields = 'annotation-count';
    component.attributeChangedCallback('fields', null, 'annotation-count');
    assert.match(root.innerHTML, /Embedded annotations: 2/);
    assert.doesNotMatch(root.innerHTML, /Extensions \/ additional contexts:/);

    delete component.attributes['show-annotation-count'];
    component.attributeChangedCallback('show-annotation-count', '', null);
    assert.doesNotMatch(root.innerHTML, /Embedded annotations:/);
  });

  test(`${Component.name} labels known contexts and preserves unknown ones`, () => {
    const component = new Component();
    const root = component.shadowRoot || component;
    component.attributes['show-extensions'] = '';
    component._data = summarizeManifest({
      '@context': [
        'https://iiif.io/api/extension/navplace/context.json',
        'http://iiif.io/api/extension/text-granularity/context.json',
        'https://iiif.io/api/extension/georef/1/context.json',
        'https://example.org/other?x=1&y=2',
      ],
    });
    component._renderData();
    assert.match(root.innerHTML, />navPlace<\/span>/);
    assert.match(root.innerHTML, />textGranularity<\/span>/);
    assert.match(root.innerHTML, />geoReference<\/span>/);
    assert.match(root.innerHTML, />https:\/\/example\.org\/other\?x=1&amp;y=2<\/span>/);
    assert.deepEqual(component._data.extensions, [
      'https://iiif.io/api/extension/navplace/context.json',
      'http://iiif.io/api/extension/text-granularity/context.json',
      'https://iiif.io/api/extension/georef/1/context.json',
      'https://example.org/other?x=1&y=2',
    ]);
  });

  test(`${Component.name} enables painting thumbnails without overriding manifest thumbnails`, () => {
    const component = new Component();
    const root = component.shadowRoot || component;
    component._data = summarizeManifest({ items: [{ type: 'Canvas', items: [{ items: [{
      type: 'Annotation', motivation: 'painting', body: { type: 'Image', id: 'https://example.org/image.jpg' },
    }] }] }] });
    component._renderData();
    assert.doesNotMatch(root.innerHTML, /example\.org\/image\.jpg/);
    component.attributes['use-painting-thumbnail'] = '';
    component.attributeChangedCallback('use-painting-thumbnail', null, '');
    assert.match(root.innerHTML, /example\.org\/image\.jpg/);
    component._data.thumbnail = 'https://example.org/thumbnail.jpg';
    component._renderData();
    assert.match(root.innerHTML, /example\.org\/thumbnail\.jpg/);
    assert.doesNotMatch(root.innerHTML, /example\.org\/image\.jpg/);
    delete component.attributes['use-painting-thumbnail'];
    component._data.thumbnail = null;
    component.attributeChangedCallback('use-painting-thumbnail', '', null);
    assert.doesNotMatch(root.innerHTML, /example\.org\/image\.jpg/);
  });

  test(`${Component.name} handles empty values and errors`, () => {
    const component = new Component();
    const root = component.shadowRoot || component;
    component.attributes['show-annotation-count'] = '';
    component.attributes['show-extensions'] = '';
    component._data = summarizeManifest({ items: [] });
    component._renderData();
    assert.match(root.innerHTML, /Embedded annotations: 0/);
    assert.match(root.innerHTML, /Extensions \/ additional contexts: None declared/);
    component._data = { ...component._data, error: true, annotationCount: null };
    component._renderData();
    assert.doesNotMatch(root.innerHTML, /Embedded annotations:|Extensions \/ additional contexts:/);
  });
}
