import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const srcDir = path.join(root, 'src');
const demoDir = path.join(root, 'demo');
const distDir = path.join(root, 'dist');
const docsDir = path.join(root, 'docs');

fs.mkdirSync(distDir, { recursive: true });
fs.mkdirSync(docsDir, { recursive: true });

const readSrc = (file) => fs.readFileSync(path.join(srcDir, file), 'utf8');
const readDemo = (file) => fs.readFileSync(path.join(demoDir, file), 'utf8');

const stripImports = (code) =>
  code.replace(/^import\s+[\s\S]*?from\s+['"].*?['"];?\s*$/gm, '');

const stripExports = (code) =>
  code
    .replace(/^export\s+(async\s+function|function|class|const|let|var)\s+/gm, '$1 ')
    .replace(/^export\s*\{[\s\S]*?\};?\s*$/gm, '');

const coreCode = readSrc('core.js');
const shadowCode = readSrc('shadow.js');
const tailwindCode = readSrc('tailwind-component.js');
const demoHtml = readDemo('demo.html');
const { name, version } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

const banner = `/**
 * ${name} v${version}
 * Zero-dependency IIIF Presentation v2/v3 summary Web Components
 * License: MIT
 */\n`;

const esmBundle = [
  banner,
  '// --- core.js ---',
  coreCode.trim(),
  '\n// --- shadow.js ---',
  stripImports(shadowCode).trim(),
  '\n// --- tailwind-component.js ---',
  stripImports(tailwindCode).trim(),
  '',
].join('\n');

const iifeBody = [
  stripExports(stripImports(coreCode)).trim(),
  stripExports(stripImports(shadowCode)).trim(),
  stripExports(stripImports(tailwindCode)).trim(),
  `window.IiifManifestSummaryLib = {
    summarizeManifest,
    seedManifest,
    clearManifestCache,
    fetchManifestSummary,
    emitManifestSelect,
    copyTextToClipboard,
    IiifManifestSummary,
    IiifManifestSummaryTailwind
  };`,
].join('\n\n');

const iifeBundle = `${banner}(function () {\n'use strict';\n${iifeBody}\n})();\n`;

fs.writeFileSync(path.join(distDir, 'iiif-manifest-summary.esm.js'), esmBundle, 'utf8');
fs.writeFileSync(path.join(distDir, 'iiif-manifest-summary.iife.js'), iifeBundle, 'utf8');
fs.writeFileSync(path.join(docsDir, 'iiif-manifest-summary.esm.js'), esmBundle, 'utf8');
fs.writeFileSync(path.join(docsDir, 'index.html'), demoHtml, 'utf8');
fs.writeFileSync(path.join(docsDir, 'demo-viewer.js'), readDemo('demo-viewer.js'), 'utf8');
fs.writeFileSync(path.join(docsDir, 'demo-viewer-frame.html'), readDemo('demo-viewer-frame.html'), 'utf8');
fs.writeFileSync(path.join(docsDir, 'demo-viewer-frame.js'), readDemo('demo-viewer-frame.js'), 'utf8');

console.log('Built dist/ and docs/ for @micropasts/iiif-manifest-summary.');