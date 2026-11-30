import assert from 'node:assert/strict';
import test from 'node:test';
import { summarizeManifest } from '../src/core.js';

const service = 'https://example.org/iiif/image';
const image = {
  id: 'https://example.org/full.jpg',
  type: 'Image',
  service: [{ id: service, type: 'ImageService3', profile: 'level1' }],
};
const v3 = (body, motivation = 'painting') => ({
  items: [{ type: 'Canvas', items: [{ type: 'AnnotationPage', items: [
    { type: 'Annotation', motivation, body },
  ] }] }],
});

test('extracts a small IIIF painting image without replacing an explicit thumbnail', () => {
  const result = summarizeManifest({ ...v3(image), thumbnail: { id: 'https://example.org/thumb.jpg' } });
  assert.equal(result.thumbnail, 'https://example.org/thumb.jpg');
  assert.equal(result.paintingThumbnail, `${service}/full/200,/0/default.jpg`);
});

test('uses direct image IDs when no suitable image service is declared', () => {
  for (const body of [
    { type: 'Image', id: 'https://example.org/direct.jpg' },
    { type: 'Image', id: 'https://example.org/direct.jpg', service: { id: service, profile: 'level0' } },
  ]) {
    assert.equal(summarizeManifest(v3(body)).paintingThumbnail, 'https://example.org/direct.jpg');
  }
});

test('supports v2 painting annotations and level 2 services', () => {
  const result = summarizeManifest({
    sequences: [{ canvases: [{ images: [{
      '@type': 'oa:Annotation', motivation: 'sc:painting',
      resource: {
        '@type': 'dctypes:Image', '@id': 'https://example.org/direct.jpg',
        service: { '@id': `${service}/`, profile: 'http://iiif.io/api/image/2/level2.json' },
      },
    }] }] }],
  });
  assert.equal(result.paintingThumbnail, `${service}/full/200,/0/default.jpg`);
});

test('ignores non-painting, non-image, missing and referenced resources', () => {
  assert.equal(summarizeManifest(v3(image, 'commenting')).paintingThumbnail, null);
  assert.equal(summarizeManifest(v3({ type: 'TextualBody', id: 'https://example.org/text' })).paintingThumbnail, null);
  assert.equal(summarizeManifest({ items: [{ type: 'Canvas', items: [{ id: 'external-page', type: 'AnnotationPage' }] }] }).paintingThumbnail, null);
  assert.equal(summarizeManifest(v3({ type: 'Image' })).paintingThumbnail, null);
});
