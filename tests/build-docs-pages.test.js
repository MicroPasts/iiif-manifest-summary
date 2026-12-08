import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  extractHeadingExcerpts,
  parseReadmeToPages,
  renderMarkdownToHtml,
  syncDocsFromReadme,
} from '../scripts/build-docs-pages.mjs';

function withTempDir(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iiif-summary-docs-test-'));
  try {
    return fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('splits README sections cleanly while ignoring # comments inside fenced code blocks and skipping Contents', () => {
  const sample = [
    '# My Summary Component',
    '',
    'Intro paragraph.',
    '',
    '## Contents',
    '- [Features](#features)',
    '',
    '## Features',
    '- Feature A',
    '',
    '## Quick Start',
    '```bash',
    '# Not a heading',
    '## Also not a heading',
    'npm install',
    '```',
    '',
    '## Props API',
    '| Prop | Type |',
    '| :--- | :--- |',
    "| `theme` | `'dark' \\| 'light'` |",
  ].join('\n');

  const { projectTitle, pages } = parseReadmeToPages(sample);
  assert.equal(projectTitle, 'My Summary Component');
  assert.deepEqual(
    pages.map((p) => p.fileName),
    ['index.html', 'quick-start.html', 'props-api.html'],
  );
});

test('renders GFM tables with escaped pipes, code blocks with Copy buttons, Mermaid blocks, and heading anchors', () => {
  const md = [
    '### Options',
    '',
    '| Name | Value |',
    '| :--- | :--- |',
    '| `mode` | `a \\| b` |',
    '',
    '```js',
    'const x = 1 < 2;',
    '```',
    '',
    '```mermaid',
    'flowchart LR',
    '  A --> B',
    '```',
  ].join('\n');

  const { html, headings } = renderMarkdownToHtml(md);
  assert.deepEqual(headings, [{ level: 3, id: 'options', text: 'Options' }]);
  assert.match(html, /<th scope="col">Name<\/th>/);
  assert.match(html, /<code>a \| b<\/code>/);
  assert.match(html, /data-copy-code/);
  assert.match(html, /const x = 1 &lt; 2;/);
  assert.match(html, /<pre class="mermaid">flowchart LR\n  A --&gt; B<\/pre>/);
});

test('extracts a per-heading excerpt, skipping code, tables, and headings inside fences', () => {
  const md = [
    '### Install',
    '',
    '```bash',
    '## not a heading',
    'npm i x',
    '```',
    '',
    'Run the **installer** with `npm`.',
    '',
    '### Table only',
    '| a | b |',
    '| --- | --- |',
    '',
    '### Listy',
    '- First [item](#x)',
  ].join('\n');
  assert.deepEqual(extractHeadingExcerpts(md), ['Run the installer with npm.', '', 'First item']);
});

test('search index uses section excerpts and the search UI escapes result HTML', () => {
  withTempDir((tmp) => {
    const readmePath = path.join(tmp, 'README.md');
    const outDir = path.join(tmp, 'guide');
    fs.writeFileSync(
      readmePath,
      '# Demo\n\nIntro.\n\n## Features\n- A\n\n## Usage\n\nUsage intro.\n\n### Fields <b>\n\nPick sections to show.\n',
      'utf8',
    );
    syncDocsFromReadme({ rootDir: tmp, readmePath, outDir });
    const index = JSON.parse(fs.readFileSync(path.join(outDir, 'search-index.json'), 'utf8'));
    const fieldsEntry = index.find((e) => e.title.startsWith('Fields'));
    assert.equal(fieldsEntry.excerpt, 'Pick sections to show.');
    const js = fs.readFileSync(path.join(outDir, 'docs.js'), 'utf8');
    assert.match(js, /esc\(m\.title\)/);
    assert.match(js, /esc\(m\.href\)/);
  });
});

test('syncs pages whenever README.md changes and prunes deleted sections automatically', () => {
  withTempDir((tmp) => {
    const readmePath = path.join(tmp, 'README.md');
    const outDir = path.join(tmp, 'docs', 'guide');

    fs.writeFileSync(
      readmePath,
      '# Demo\n\nHello.\n\n## Features\n- Fast\n\n## Old Section\nOld body.\n',
      'utf8',
    );

    const first = syncDocsFromReadme({ rootDir: tmp, readmePath, outDir });
    assert.equal(first.pageCount, 2);
    assert.equal(fs.existsSync(path.join(outDir, 'index.html')), true);
    assert.equal(fs.existsSync(path.join(outDir, 'old-section.html')), true);
    assert.equal(fs.existsSync(path.join(outDir, 'docs.css')), true);
    assert.equal(fs.existsSync(path.join(outDir, 'docs.js')), true);
    assert.equal(fs.existsSync(path.join(outDir, 'search-index.json')), true);

    fs.writeFileSync(
      readmePath,
      '# Demo\n\nUpdated intro.\n\n## Features\n- Faster\n\n## New Guide\nFresh body.\n',
      'utf8',
    );

    const second = syncDocsFromReadme({ rootDir: tmp, readmePath, outDir });
    assert.equal(second.pageCount, 2);
    assert.equal(fs.existsSync(path.join(outDir, 'old-section.html')), false);
    assert.equal(fs.existsSync(path.join(outDir, 'new-guide.html')), true);
    assert.match(fs.readFileSync(path.join(outDir, 'index.html'), 'utf8'), /Updated intro\./);
    assert.match(fs.readFileSync(path.join(outDir, 'new-guide.html'), 'utf8'), /Fresh body\./);
  });
});

test('generates all sections cleanly from the repository README.md', () => {
  withTempDir((tmp) => {
    const outDir = path.join(tmp, 'guide');
    const result = syncDocsFromReadme({
      readmePath: path.resolve(process.cwd(), 'README.md'),
      outDir,
    });

    assert.ok(result.pageCount >= 10, `expected at least 10 pages, got ${result.pageCount}`);
    assert.equal(fs.existsSync(path.join(outDir, 'index.html')), true);
    assert.equal(fs.existsSync(path.join(outDir, 'architecture.html')), true);
    assert.equal(fs.existsSync(path.join(outDir, 'configuration-playground.html')), true);

    const indexHtml = fs.readFileSync(path.join(outDir, 'index.html'), 'utf8');
    assert.match(indexHtml, /Launch Live Demo/);
    assert.match(indexHtml, /\.\.\/index\.html/);
    assert.match(indexHtml, /\.\.\/playground\.html/);
    assert.match(indexHtml, /\.\.\/images\/screenshot-summary-iiif\.png/);
    assert.match(indexHtml, /document\.createElement\('base'\)/);

    const archHtml = fs.readFileSync(path.join(outDir, 'architecture.html'), 'utf8');
    assert.match(archHtml, /class="mermaid"/);
    assert.match(archHtml, /mermaid\.esm\.min\.mjs/);

    const playgroundDocHtml = fs.readFileSync(
      path.join(outDir, 'configuration-playground.html'),
      'utf8',
    );
    assert.match(playgroundDocHtml, /href="\.\.\/playground\.html"/);

    const searchIndex = JSON.parse(fs.readFileSync(path.join(outDir, 'search-index.json'), 'utf8'));
    assert.ok(searchIndex.length > 20);
  });
});
