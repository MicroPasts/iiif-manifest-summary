import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

for (const path of ['../demo/demo.html', '../docs/index.html']) {
  test(`${path} includes the Cookbook annotation and extension examples`, () => {
    const html = readFileSync(new URL(path, import.meta.url), 'utf8');
    assert.match(html, /<iiif-manifest-summary\s+manifest="https:\/\/iiif\.io\/api\/cookbook\/recipe\/0154-geo-extension\/manifest\.json"\s+show-extensions use-painting-thumbnail><\/iiif-manifest-summary>/);
    assert.match(html, /<iiif-manifest-summary-tw\s+manifest="https:\/\/iiif\.io\/api\/cookbook\/recipe\/0021-tagging\/manifest\.json"\s+show-annotation-count use-painting-thumbnail><\/iiif-manifest-summary-tw>/);
  });
}

test('published demo files match their authored sources', () => {
  for (const [source, output] of [
    ['demo.html', 'index.html'],
    ['demo-viewer.js', 'demo-viewer.js'],
    ['demo-viewer-frame.html', 'demo-viewer-frame.html'],
    ['demo-viewer-frame.js', 'demo-viewer-frame.js'],
  ]) {
    assert.equal(
      readFileSync(new URL(`../docs/${output}`, import.meta.url), 'utf8'),
      readFileSync(new URL(`../demo/${source}`, import.meta.url), 'utf8'),
    );
  }
});
