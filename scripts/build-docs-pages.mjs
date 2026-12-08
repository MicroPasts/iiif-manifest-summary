import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_ROOT = path.resolve(__dirname, '..');

/**
 * Escapes HTML special characters safely.
 */
export function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Strips inline markdown formatting to plain text (for titles, slugs, search snippets).
 */
export function stripInlineMarkdown(text) {
  return String(text)
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/\\\|/g, '|')
    .trim();
}

/**
 * Produces a stable, URL-safe slug for headings and page filenames.
 */
export function slugify(text) {
  const plain = stripInlineMarkdown(text)
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return plain || 'section';
}

/**
 * Produces a GitHub-compatible heading anchor ID.
 */
export function headingAnchorId(text) {
  return stripInlineMarkdown(text)
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

/**
 * Splits README markdown into an intro block and top-level `## ` sections
 * without being fooled by `## ` inside fenced code blocks.
 */
export function splitReadmeSections(markdown) {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  let title = 'IIIF Manifest Summary';
  let inFence = false;
  let fenceChar = '';
  const introLines = [];
  const sections = [];
  let currentSection = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fenceMatch = line.match(/^(\s*)(`{3,}|~{3,})/);
    if (fenceMatch) {
      const marker = fenceMatch[2][0];
      if (!inFence) {
        inFence = true;
        fenceChar = marker;
      } else if (marker === fenceChar) {
        inFence = false;
        fenceChar = '';
      }
      if (currentSection) currentSection.lines.push(line);
      else introLines.push(line);
      continue;
    }

    if (!inFence) {
      const h1Match = line.match(/^#\s+(.+)$/);
      if (h1Match && sections.length === 0 && !currentSection) {
        title = stripInlineMarkdown(h1Match[1]);
        continue;
      }

      const h2Match = line.match(/^##\s+(.+)$/);
      if (h2Match) {
        if (currentSection) {
          sections.push(currentSection);
        }
        const rawHeading = h2Match[1].trim();
        currentSection = {
          rawHeading,
          title: stripInlineMarkdown(rawHeading),
          shortTitle: stripInlineMarkdown(rawHeading).replace(/\s*\([^)]*\)\s*$/, '').trim(),
          slug: slugify(rawHeading),
          lines: [],
        };
        continue;
      }
    }

    if (currentSection) {
      currentSection.lines.push(line);
    } else {
      introLines.push(line);
    }
  }

  if (currentSection) {
    sections.push(currentSection);
  }

  return {
    title,
    introMarkdown: introLines.join('\n').replace(/^---\s*$/gm, '').trim(),
    sections,
  };
}

/**
 * Converts README sections into structured documentation pages.
 * A manual `## Contents` section (if present) is omitted because the site
 * generates sidebar navigation and overview cards automatically.
 * The first content section (typically "Features") is merged onto index.html alongside
 * the README hero/introduction; every remaining `## ` section gets its own page.
 */
export function parseReadmeToPages(markdown) {
  const { title, introMarkdown, sections } = splitReadmeSections(markdown);
  const filteredSections = sections.filter((s) => s.slug !== 'contents');
  const pages = [];
  const usedFiles = new Set(['index.html']);

  const firstSection = filteredSections[0];
  const overviewBody = firstSection
    ? `${introMarkdown}\n\n## ${firstSection.rawHeading}\n\n${firstSection.lines.join('\n').trim()}`
    : introMarkdown;

  pages.push({
    fileName: 'index.html',
    slug: 'index',
    navTitle: 'Overview & Features',
    pageTitle: title,
    summary: stripInlineMarkdown(introMarkdown.split(/\n{2,}/)[0] || ''),
    markdown: overviewBody.trim(),
    isHome: true,
  });

  for (let i = 1; i < filteredSections.length; i++) {
    const sec = filteredSections[i];
    const baseSlug = sec.slug;
    let fileName = `${baseSlug}.html`;
    let suffix = 2;
    while (usedFiles.has(fileName)) {
      fileName = `${baseSlug}-${suffix}.html`;
      suffix++;
    }
    usedFiles.add(fileName);

    const bodyMd = sec.lines.join('\n').replace(/^---\s*$/gm, '').trim();
    const firstPara = bodyMd
      .split(/\n{2,}/)
      .find(
        (block) =>
          block.trim() &&
          !block.trim().startsWith('#') &&
          !block.trim().startsWith('```') &&
          !block.trim().startsWith('|') &&
          !block.trim().startsWith('!['),
      );

    pages.push({
      fileName,
      slug: fileName.replace(/\.html$/, ''),
      navTitle: sec.shortTitle || sec.title,
      pageTitle: sec.title,
      summary: stripInlineMarkdown(firstPara || sec.title).slice(0, 180),
      markdown: bodyMd,
      isHome: false,
    });
  }

  return { projectTitle: title, pages };
}

/**
 * Returns one plain-text excerpt per `##`–`####` heading (in document order),
 * taken from the first prose paragraph or list item that follows the heading.
 * Headings followed only by tables/code get an empty string.
 */
export function extractHeadingExcerpts(markdown, maxLength = 160) {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const excerpts = [];
  let current = null;
  let inFence = false;
  let fenceChar = '';
  let buffer = [];
  const flush = () => {
    if (current !== null && buffer.length) {
      excerpts[current] = stripInlineMarkdown(buffer.join(' ')).replace(/\s+/g, ' ').slice(0, maxLength);
      current = null;
    }
    buffer = [];
  };
  for (const line of lines) {
    const fence = line.match(/^(\s*)(`{3,}|~{3,})/);
    if (fence) {
      if (!inFence) {
        flush();
        inFence = true;
        fenceChar = fence[2][0];
      } else if (fence[2][0] === fenceChar) {
        inFence = false;
      }
      continue;
    }
    if (inFence) continue;
    if (/^#{2,4}\s+.+$/.test(line)) {
      flush();
      excerpts.push('');
      current = excerpts.length - 1;
      continue;
    }
    if (current === null) continue;
    const t = line.trim();
    if (!t) {
      flush();
      continue;
    }
    if (t.startsWith('|') || t.startsWith('![') || /^-{3,}$/.test(t)) {
      flush();
      continue;
    }
    buffer.push(t.replace(/^([-*]|\d+\.)\s+/, '').replace(/^>\s?/, ''));
  }
  flush();
  return excerpts;
}

/**
 * Splits a markdown table row on unescaped `|` delimiters.
 */
function splitTableRow(line) {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  const cells = [];
  let current = '';
  for (let i = 0; i < trimmed.length; i++) {
    if (trimmed[i] === '\\' && trimmed[i + 1] === '|') {
      current += '|';
      i++;
    } else if (trimmed[i] === '|') {
      cells.push(current.trim());
      current = '';
    } else {
      current += trimmed[i];
    }
  }
  cells.push(current.trim());
  return cells;
}

const DEFAULT_REPO_BLOB_BASE = 'https://github.com/MicroPasts/iiif-manifest-summary/blob/main';
const DEFAULT_HOMEPAGE_BASE = 'https://micropasts.github.io/iiif-manifest-summary/';

function resolvePackageLinks(rootDir = DEFAULT_ROOT) {
  let repoBlobBase = DEFAULT_REPO_BLOB_BASE;
  let homepageBase = DEFAULT_HOMEPAGE_BASE;
  try {
    const pkgPath = path.join(rootDir, 'package.json');
    if (fs.existsSync(pkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      const rawUrl = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url;
      if (rawUrl) {
        const clean = rawUrl
          .replace(/^git\+/, '')
          .replace(/\.git$/, '')
          .replace(/\/$/, '');
        if (/^https?:\/\//i.test(clean)) {
          repoBlobBase = `${clean}/blob/main`;
        }
      }
      if (typeof pkg.homepage === 'string' && /^https?:\/\//i.test(pkg.homepage)) {
        const cleanedHome = pkg.homepage.replace(/#.*$/, '');
        homepageBase = cleanedHome.endsWith('/') ? cleanedHome : `${cleanedHome}/`;
      }
    }
  } catch {
    // Fall back to default repository/homepage URLs
  }
  return { repoBlobBase, homepageBase };
}

function resolveImageSrc(rawSrc) {
  const src = rawSrc.trim();
  if (src.startsWith('public/')) return `../${src.slice('public/'.length)}`;
  if (src.startsWith('./public/')) return `../${src.slice('./public/'.length)}`;
  if (src.startsWith('./images/')) return `../${src.slice('./'.length)}`;
  if (src.startsWith('images/')) return `../${src}`;
  return src;
}

/**
 * Renders inline markdown syntax (code spans, links, bold, italic).
 */
function renderInline(
  text,
  anchorPageMap = new Map(),
  repoBlobBase = DEFAULT_REPO_BLOB_BASE,
  homepageBase = DEFAULT_HOMEPAGE_BASE,
) {
  // Protect inline code spans first
  const codePlaceholders = [];
  let work = String(text).replace(/`([^`]+)`/g, (_, code) => {
    const idx = codePlaceholders.length;
    codePlaceholders.push(`<code>${escapeHtml(code)}</code>`);
    return `\u0000CODE${idx}\u0000`;
  });

  work = escapeHtml(work);

  // Inline markdown images ![alt](src)
  work = work.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt, rawSrc) => {
    const resolvedSrc = resolveImageSrc(rawSrc);
    return `<img src="${resolvedSrc}" alt="${alt}" loading="lazy" />`;
  });

  // Markdown links [label](href)
  work = work.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, rawHref) => {
    const href = rawHref.trim();
    let resolvedHref = href;
    let extraAttrs = '';
    if (href.startsWith('#')) {
      const targetAnchor = href.slice(1).toLowerCase();
      const targetPage = anchorPageMap.get(targetAnchor);
      if (targetPage) {
        resolvedHref = `${targetPage}#${targetAnchor}`;
      }
    } else if (homepageBase && href.startsWith(homepageBase)) {
      const suffix = href.slice(homepageBase.length);
      if (!suffix || suffix.startsWith('?') || suffix.startsWith('#')) {
        resolvedHref = `../index.html${suffix}`;
      } else {
        resolvedHref = `../${suffix}`;
      }
    } else if (/^https?:\/\//i.test(href)) {
      extraAttrs = ' target="_blank" rel="noreferrer"';
    } else if (href.startsWith('public/') || href.startsWith('./public/')) {
      resolvedHref = `../${href.replace(/^\.?\/?public\//, '')}`;
    } else if (
      !/^(mailto:|tel:|data:|javascript:|\/|\.\.\/)/i.test(href) &&
      !/\.html?(?:[#?].*)?$/i.test(href)
    ) {
      const normalizedPath = href.replace(/^\.\//, '');
      resolvedHref = `${repoBlobBase}/${normalizedPath}`;
      extraAttrs = ' target="_blank" rel="noreferrer"';
    }
    return `<a href="${resolvedHref}"${extraAttrs}>${label}</a>`;
  });

  // Bold & italic
  work = work.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  work = work.replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,;:!?]|$)/g, '$1<em>$2</em>');

  // Restore inline code spans
  work = work.replace(/\u0000CODE(\d+)\u0000/g, (_, idx) => codePlaceholders[Number(idx)]);

  return work;
}

/**
 * Converts a page's Markdown body into clean semantic HTML + extracted TOC headings.
 */
export function renderMarkdownToHtml(
  markdown,
  anchorPageMap = new Map(),
  options = {},
) {
  const repoBlobBase = options.repoBlobBase || DEFAULT_REPO_BLOB_BASE;
  const homepageBase = options.homepageBase ?? DEFAULT_HOMEPAGE_BASE;
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const out = [];
  const headings = [];
  const usedIds = new Set();

  const uniqueId = (rawText) => {
    const base = headingAnchorId(rawText) || 'section';
    let id = base;
    let n = 2;
    while (usedIds.has(id)) {
      id = `${base}-${n++}`;
    }
    usedIds.add(id);
    return id;
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];

    // Blank line
    if (!line.trim()) {
      i++;
      continue;
    }

    // Standalone image block ![alt](src)
    const imgMatch = line.trim().match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (imgMatch) {
      const alt = escapeHtml(imgMatch[1]);
      const resolvedSrc = resolveImageSrc(imgMatch[2]);
      out.push(
        `<figure class="doc-figure"><img src="${escapeHtml(resolvedSrc)}" alt="${alt}" loading="lazy" />${
          alt ? `<figcaption>${alt}</figcaption>` : ''
        }</figure>`,
      );
      i++;
      continue;
    }

    // Horizontal rule
    if (/^\s*---+\s*$/.test(line)) {
      out.push('<hr />');
      i++;
      continue;
    }

    // Fenced code block
    const fenceMatch = line.match(/^(\s*)(`{3,}|~{3,})([\w-]*)\s*$/);
    if (fenceMatch) {
      const fenceChar = fenceMatch[2][0];
      const lang = fenceMatch[3] || 'text';
      const codeLines = [];
      i++;
      while (i < lines.length && !new RegExp(`^\\s*${fenceChar}{3,}\\s*$`).test(lines[i])) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // consume closing fence
      const rawCode = codeLines.join('\n');
      if (lang.toLowerCase() === 'mermaid') {
        out.push(
          `<div class="mermaid-wrap">` +
            `<pre class="mermaid">${escapeHtml(rawCode)}</pre>` +
            `</div>`,
        );
      } else {
        out.push(
          `<div class="code-block">` +
            `<div class="code-header">` +
            `<span class="code-lang">${escapeHtml(lang)}</span>` +
            `<button type="button" class="copy-btn" data-copy-code aria-label="Copy ${escapeHtml(lang)} code snippet">Copy</button>` +
            `</div>` +
            `<pre tabindex="0"><code class="language-${escapeHtml(lang)}">${escapeHtml(rawCode)}</code></pre>` +
            `</div>`,
        );
      }
      continue;
    }

    // Headings (## to ####)
    const headingMatch = line.match(/^(#{2,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const rawText = headingMatch[2].trim();
      const id = uniqueId(rawText);
      const plainText = stripInlineMarkdown(rawText);
      headings.push({ level, id, text: plainText });
      out.push(
        `<h${level} id="${id}">` +
          `${renderInline(rawText, anchorPageMap, repoBlobBase, homepageBase)}` +
          `<a class="heading-anchor" href="#${id}" aria-label="Link to ${escapeHtml(plainText)}">#</a>` +
          `</h${level}>`,
      );
      i++;
      continue;
    }

    // GFM Table
    if (
      line.includes('|') &&
      i + 1 < lines.length &&
      /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(lines[i + 1])
    ) {
      const headerCells = splitTableRow(line);
      i += 2; // skip header & separator
      const bodyRows = [];
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
        bodyRows.push(splitTableRow(lines[i]));
        i++;
      }
      const thead = `<thead><tr>${headerCells.map((c) => `<th scope="col">${renderInline(c, anchorPageMap, repoBlobBase, homepageBase)}</th>`).join('')}</tr></thead>`;
      const tbody = `<tbody>${bodyRows
        .map((row) => `<tr>${row.map((c) => `<td>${renderInline(c, anchorPageMap, repoBlobBase, homepageBase)}</td>`).join('')}</tr>`)
        .join('')}</tbody>`;
      out.push(`<div class="table-wrap" tabindex="0"><table>${thead}${tbody}</table></div>`);
      continue;
    }

    // Blockquote
    if (/^\s*>\s?/.test(line)) {
      const quoteLines = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^\s*>\s?/, ''));
        i++;
      }
      out.push(`<blockquote><p>${renderInline(quoteLines.join(' '), anchorPageMap, repoBlobBase, homepageBase)}</p></blockquote>`);
      continue;
    }

    // Nested bullet or ordered list
    if (/^(\s*)([-*]|\d+\.)\s+/.test(line)) {
      const listItems = [];
      while (i < lines.length && /^(\s*)([-*]|\d+\.)\s+/.test(lines[i])) {
        const m = lines[i].match(/^(\s*)([-*]|\d+\.)\s+(.*)$/);
        const indent = m[1].length;
        const ordered = /\d+\./.test(m[2]);
        let content = m[3];
        i++;
        while (
          i < lines.length &&
          lines[i].trim() &&
          !/^(\s*)([-*]|\d+\.)\s+/.test(lines[i]) &&
          !/^(#{1,6})\s+/.test(lines[i]) &&
          !/^(\s*)(`{3,}|~{3,})/.test(lines[i])
        ) {
          content += ' ' + lines[i].trim();
          i++;
        }
        listItems.push({ indent, ordered, content });
      }
      out.push(renderNestedList(listItems, anchorPageMap, repoBlobBase, homepageBase));
      continue;
    }

    // Paragraph
    const paraLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,6})\s+/.test(lines[i]) &&
      !/^(\s*)(`{3,}|~{3,})/.test(lines[i]) &&
      !/^\s*---+\s*$/.test(lines[i]) &&
      !/^\s*>\s?/.test(lines[i]) &&
      !/^(\s*)([-*]|\d+\.)\s+/.test(lines[i])
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    if (paraLines.length > 0) {
      out.push(`<p>${renderInline(paraLines.join(' '), anchorPageMap, repoBlobBase, homepageBase)}</p>`);
    }
  }

  return { html: out.join('\n'), headings };
}

function renderNestedList(
  items,
  anchorPageMap,
  repoBlobBase = DEFAULT_REPO_BLOB_BASE,
  homepageBase = DEFAULT_HOMEPAGE_BASE,
) {
  let html = '';
  const stack = [];

  for (const item of items) {
    const tag = item.ordered ? 'ol' : 'ul';
    while (stack.length > 0 && item.indent < stack[stack.length - 1].indent) {
      html += `</li></${stack.pop().tag}>`;
    }
    if (stack.length === 0 || item.indent > stack[stack.length - 1].indent) {
      html += `<${tag}><li>${renderInline(item.content, anchorPageMap, repoBlobBase, homepageBase)}`;
      stack.push({ indent: item.indent, tag });
    } else {
      html += `</li><li>${renderInline(item.content, anchorPageMap, repoBlobBase, homepageBase)}`;
    }
  }

  while (stack.length > 0) {
    html += `</li></${stack.pop().tag}>`;
  }
  return html;
}

function buildDocsCss() {
  return `/* IIIF Manifest Summary Documentation Site Styles (synced from README.md) */
:root {
  --bg: #f8fafc;
  --surface: #ffffff;
  --surface-alt: #f1f5f9;
  --border: #e2e8f0;
  --border-strong: #cbd5e1;
  --text: #0f172a;
  --text-muted: #475569;
  --accent: #0284c7;
  --accent-hover: #0369a1;
  --accent-soft: rgba(2, 132, 199, 0.1);
  --code-bg: #0f172a;
  --code-text: #e2e8f0;
  --inline-code-bg: #e2e8f0;
  --inline-code-text: #1e293b;
}

html.dark {
  --bg: #09090b;
  --surface: #18181b;
  --surface-alt: #27272a;
  --border: #27272a;
  --border-strong: #3f3f46;
  --text: #f4f4f5;
  --text-muted: #a1a1aa;
  --accent: #38bdf8;
  --accent-hover: #0ea5e9;
  --accent-soft: rgba(56, 189, 248, 0.16);
  --code-bg: #09090b;
  --code-text: #e4e4e7;
  --inline-code-bg: #27272a;
  --inline-code-text: #e4e4e7;
}

* {
  box-sizing: border-box;
}

html,
body {
  margin: 0;
  padding: 0;
  background: var(--bg);
  color: var(--text);
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Inter, sans-serif;
  line-height: 1.65;
  -webkit-font-smoothing: antialiased;
}

:is(a, button, input, pre, .table-wrap):focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.skip-link {
  position: absolute;
  left: -9999px;
  top: 0;
  z-index: 100;
  background: var(--accent);
  color: #ffffff;
  padding: 0.6rem 1rem;
  font-size: 0.875rem;
  font-weight: 600;
  text-decoration: none;
  border-radius: 0 0 8px 0;
}
.skip-link:focus {
  left: 0;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

/* Top bar */
.topbar {
  position: sticky;
  top: 0;
  z-index: 40;
  min-height: 60px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem 1rem;
  padding: 0.55rem 1.25rem;
  border-bottom: 1px solid var(--border);
  background: color-mix(in srgb, var(--surface) 92%, transparent);
  backdrop-filter: blur(10px);
}

.topbar-left {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  min-width: 0;
  flex: 0 1 auto;
}

.brand {
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
  min-width: 0;
  text-decoration: none;
  color: var(--text);
  font-weight: 700;
  font-size: 0.95rem;
  letter-spacing: -0.01em;
  white-space: nowrap;
}

.brand-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border-radius: 8px;
  background: linear-gradient(135deg, #0284c7, #6366f1);
  color: #ffffff;
  font-weight: 800;
  font-size: 0.72rem;
  flex-shrink: 0;
}

.brand-badge {
  font-size: 0.7rem;
  font-weight: 600;
  padding: 0.15rem 0.5rem;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent);
  border: 1px solid color-mix(in srgb, var(--accent) 35%, transparent);
}

.topbar-right {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}

.search-wrap {
  position: relative;
}

.search-input {
  width: 220px;
  min-height: 34px;
  padding: 0.35rem 0.75rem;
  border-radius: 8px;
  border: 1px solid var(--border-strong);
  background: var(--surface-alt);
  color: var(--text);
  font-size: 0.82rem;
}

.search-results {
  position: absolute;
  right: 0;
  top: calc(100% + 6px);
  width: 340px;
  max-width: calc(100vw - 2rem);
  max-height: 360px;
  overflow-y: auto;
  background: var(--surface);
  border: 1px solid var(--border-strong);
  border-radius: 12px;
  box-shadow: 0 18px 40px rgba(2, 6, 23, 0.25);
  padding: 0.4rem;
  display: none;
  z-index: 60;
}
.search-results.open {
  display: block;
}

.search-item {
  display: block;
  padding: 0.55rem 0.7rem;
  border-radius: 8px;
  text-decoration: none;
  color: var(--text);
}
.search-item:hover,
.search-item:focus-visible {
  background: var(--accent-soft);
}
.search-item-title {
  font-size: 0.82rem;
  font-weight: 600;
}
.search-item-meta {
  font-size: 0.73rem;
  color: var(--text-muted);
  margin-top: 0.15rem;
}

.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  min-height: 34px;
  padding: 0.35rem 0.75rem;
  border-radius: 8px;
  border: 1px solid var(--border-strong);
  background: var(--surface);
  color: var(--text);
  font-size: 0.8rem;
  font-weight: 600;
  text-decoration: none;
  white-space: nowrap;
  flex-shrink: 0;
  cursor: pointer;
  transition: background-color 140ms ease, border-color 140ms ease;
}
.btn:hover {
  background: var(--surface-alt);
}
.btn-primary {
  background: #0284c7;
  border-color: #0284c7;
  color: #ffffff;
}
.btn-primary:hover {
  background: #0369a1;
  border-color: #0369a1;
}

.menu-toggle {
  display: none;
}

/* Main 3-column docs grid */
.layout {
  max-width: 1440px;
  margin: 0 auto;
  display: grid;
  grid-template-columns: 270px minmax(0, 1fr) 230px;
  gap: 2rem;
  padding: 1.5rem 1.25rem 4rem;
}

.sidebar {
  position: sticky;
  top: 84px;
  align-self: start;
  max-height: calc(100vh - 104px);
  overflow-y: auto;
  padding-right: 0.5rem;
}

.sidebar-label {
  font-size: 0.7rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--text-muted);
  margin: 0 0 0.65rem 0.65rem;
}

.nav-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.nav-link {
  display: block;
  padding: 0.48rem 0.7rem;
  border-radius: 8px;
  font-size: 0.84rem;
  font-weight: 500;
  color: var(--text-muted);
  text-decoration: none;
  border: 1px solid transparent;
  transition: background-color 120ms ease, color 120ms ease;
}
.nav-link:hover {
  color: var(--text);
  background: var(--surface-alt);
}
.nav-link[aria-current="page"] {
  color: var(--accent);
  background: var(--accent-soft);
  border-color: color-mix(in srgb, var(--accent) 30%, transparent);
  font-weight: 600;
}

/* Article prose */
.content {
  min-width: 0;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 16px;
  padding: 2rem 2.25rem;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.04);
}

.page-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.07em;
  color: var(--accent);
  margin-bottom: 0.5rem;
}

.content h1 {
  margin: 0 0 1rem;
  font-size: 1.9rem;
  line-height: 1.2;
  letter-spacing: -0.02em;
}

.content h2 {
  margin: 2rem 0 0.85rem;
  padding-top: 1.25rem;
  border-top: 1px solid var(--border);
  font-size: 1.35rem;
  line-height: 1.3;
  scroll-margin-top: 84px;
}

.content h3 {
  margin: 1.6rem 0 0.6rem;
  font-size: 1.08rem;
  line-height: 1.35;
  scroll-margin-top: 84px;
}

.content h4 {
  margin: 1.25rem 0 0.45rem;
  font-size: 0.95rem;
  scroll-margin-top: 84px;
}

.heading-anchor {
  margin-left: 0.45rem;
  color: var(--text-muted);
  text-decoration: none;
  opacity: 0.35;
  font-weight: 400;
}
.content :is(h2, h3, h4):hover .heading-anchor,
.heading-anchor:focus-visible {
  opacity: 1;
  color: var(--accent);
}

.content p {
  margin: 0.75rem 0;
  font-size: 0.94rem;
}

.content a {
  color: var(--accent);
  text-underline-offset: 3px;
}

.content ul,
.content ol {
  margin: 0.75rem 0;
  padding-left: 1.4rem;
  font-size: 0.93rem;
}

.content li {
  margin: 0.35rem 0;
}

.content code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 0.84em;
  background: var(--inline-code-bg);
  color: var(--inline-code-text);
  padding: 0.14rem 0.38rem;
  border-radius: 5px;
}

.content hr {
  border: none;
  border-top: 1px solid var(--border);
  margin: 1.75rem 0;
}

.content blockquote {
  margin: 1rem 0;
  padding: 0.75rem 1rem;
  border-left: 3px solid var(--accent);
  background: var(--accent-soft);
  border-radius: 0 10px 10px 0;
}

.doc-figure {
  margin: 1.25rem 0 1.75rem;
  padding: 0.65rem;
  border-radius: 14px;
  border: 1px solid var(--border-strong);
  background: var(--surface-alt);
}

.doc-figure img {
  display: block;
  width: 100%;
  height: auto;
  border-radius: 9px;
}

.doc-figure figcaption {
  margin-top: 0.6rem;
  font-size: 0.78rem;
  color: var(--text-muted);
  text-align: center;
}

.mermaid-wrap {
  margin: 1.25rem 0 1.5rem;
  padding: 1.15rem;
  border-radius: 14px;
  border: 1px solid var(--border-strong);
  background: var(--surface-alt);
  overflow-x: auto;
}

.mermaid-wrap .mermaid {
  margin: 0;
  display: flex;
  justify-content: center;
  background: transparent;
  font-size: 0.85rem;
}

/* Code blocks */
.code-block {
  margin: 1rem 0 1.25rem;
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid var(--border-strong);
  background: var(--code-bg);
}

.code-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.45rem 0.85rem;
  background: #1e293b;
  border-bottom: 1px solid #334155;
}

.code-lang {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.7rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: #cbd5e1;
}

.copy-btn {
  min-height: 26px;
  padding: 0.2rem 0.6rem;
  border-radius: 6px;
  border: 1px solid #475569;
  background: #0f172a;
  color: #f8fafc;
  font-size: 0.72rem;
  font-weight: 600;
  cursor: pointer;
}
.copy-btn:hover {
  background: #334155;
}

.code-block pre {
  margin: 0;
  padding: 1rem;
  overflow-x: auto;
  font-size: 0.82rem;
  line-height: 1.55;
  color: var(--code-text);
}
.code-block pre code {
  background: transparent;
  color: inherit;
  padding: 0;
  font-size: inherit;
}

/* Tables */
.table-wrap {
  margin: 1rem 0 1.35rem;
  overflow-x: auto;
  border: 1px solid var(--border-strong);
  border-radius: 12px;
}

.table-wrap table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.85rem;
}

.table-wrap th,
.table-wrap td {
  text-align: left;
  padding: 0.65rem 0.85rem;
  border-bottom: 1px solid var(--border);
  vertical-align: top;
}

.table-wrap th {
  background: var(--surface-alt);
  font-weight: 700;
  font-size: 0.78rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--text-muted);
}

.table-wrap tr:last-child td {
  border-bottom: none;
}

/* Quick links grid on Overview */
.section-cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 0.85rem;
  margin: 1.5rem 0 2rem;
}

.section-card {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  padding: 0.95rem 1.05rem;
  border-radius: 12px;
  border: 1px solid var(--border-strong);
  background: var(--surface-alt);
  text-decoration: none;
  color: var(--text);
  transition: border-color 140ms ease, transform 140ms ease;
}
.section-card:hover {
  border-color: var(--accent);
  transform: translateY(-1px);
}
.section-card-title {
  font-size: 0.88rem;
  font-weight: 700;
  color: var(--text);
}
.section-card-desc {
  font-size: 0.77rem;
  color: var(--text-muted);
  line-height: 1.45;
}

/* Pagination */
.pager {
  margin-top: 2.5rem;
  padding-top: 1.5rem;
  border-top: 1px solid var(--border);
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1rem;
}

.pager-link {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  padding: 0.85rem 1rem;
  border-radius: 12px;
  border: 1px solid var(--border-strong);
  background: var(--surface-alt);
  text-decoration: none;
  color: var(--text);
}
.pager-link:hover {
  border-color: var(--accent);
}
.pager-link.next {
  text-align: right;
  grid-column: 2;
}
.pager-dir {
  font-size: 0.72rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-muted);
}
.pager-title {
  font-size: 0.9rem;
  font-weight: 700;
  color: var(--accent);
}

/* Right TOC */
.toc {
  position: sticky;
  top: 84px;
  align-self: start;
  max-height: calc(100vh - 104px);
  overflow-y: auto;
}

.toc-list {
  list-style: none;
  margin: 0;
  padding: 0;
  border-left: 1px solid var(--border);
}

.toc-item a {
  display: block;
  padding: 0.3rem 0 0.3rem 0.85rem;
  font-size: 0.78rem;
  color: var(--text-muted);
  text-decoration: none;
}
.toc-item a:hover {
  color: var(--accent);
}
.toc-item.depth-3 a {
  padding-left: 1.4rem;
}
.toc-item.depth-4 a {
  padding-left: 1.95rem;
}

.docs-footer {
  margin-top: 2rem;
  font-size: 0.76rem;
  color: var(--text-muted);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 1rem;
}

.docs-footer-links {
  display: flex;
  align-items: center;
  gap: 1rem;
}

/* Responsive */
@media (max-width: 1180px) {
  .layout {
    grid-template-columns: 240px minmax(0, 1fr);
  }
  .toc {
    display: none;
  }
}

@media (max-width: 860px) {
  .topbar {
    padding: 0.55rem 0.85rem;
    gap: 0.5rem;
  }
  .topbar-left {
    width: 100%;
    justify-content: flex-start;
  }
  .topbar-right {
    width: 100%;
    gap: 0.45rem;
    padding-top: 0.45rem;
    border-top: 1px solid var(--border);
  }
  .menu-toggle {
    display: inline-flex;
  }
  .brand-badge {
    display: none;
  }
  .search-wrap {
    flex: 1 1 auto;
    min-width: 0;
  }
  .search-input {
    width: 100%;
    min-width: 0;
  }
  .search-results {
    left: 0;
    right: 0;
    width: 100%;
    max-width: none;
  }
  .btn {
    padding: 0.32rem 0.6rem;
    font-size: 0.76rem;
  }
  .layout {
    grid-template-columns: 1fr;
    padding: 1rem;
  }
  .sidebar {
    position: fixed;
    top: 106px;
    left: 0;
    bottom: 0;
    width: 280px;
    max-width: 84vw;
    max-height: none;
    background: var(--surface);
    border-right: 1px solid var(--border-strong);
    padding: 1rem;
    transform: translateX(-100%);
    transition: transform 180ms ease;
    z-index: 50;
  }
  .sidebar.open {
    transform: translateX(0);
    box-shadow: 0 20px 50px rgba(2, 6, 23, 0.35);
  }
  .content {
    padding: 1.35rem 1.15rem;
  }
  .pager {
    grid-template-columns: 1fr;
  }
  .pager-link.next {
    grid-column: 1;
    text-align: left;
  }
}
`;
}

function buildDocsJs() {
  return `/* IIIF Manifest Summary Documentation Client Enhancements (Theme sync, Copy buttons, Instant Search, Mobile Nav) */
(function () {
  var THEME_KEY = 'iiif-demo-theme';
  var liveRegion = document.getElementById('docs-live-status');

  function announce(msg) {
    if (!liveRegion) return;
    liveRegion.textContent = '';
    window.setTimeout(function () {
      liveRegion.textContent = msg;
    }, 20);
  }

  // Theme sync shared with the demo & configuration playground
  var themeBtn = document.getElementById('docs-theme-toggle');
  function applyTheme(theme) {
    var isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    if (themeBtn) {
      themeBtn.setAttribute('aria-pressed', String(isDark));
      themeBtn.textContent = isDark ? 'Light' : 'Dark';
      themeBtn.setAttribute('aria-label', isDark ? 'Switch to light theme' : 'Switch to dark theme');
    }
    try {
      window.localStorage.setItem(THEME_KEY, theme);
    } catch (_) {}
  }

  var savedTheme = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  try {
    var stored = window.localStorage.getItem(THEME_KEY);
    if (stored === 'light' || stored === 'dark') savedTheme = stored;
  } catch (_) {}
  applyTheme(savedTheme);

  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      var next = document.documentElement.classList.contains('dark') ? 'light' : 'dark';
      applyTheme(next);
      announce('Switched documentation to ' + next + ' theme.');
    });
  }

  // Mobile sidebar drawer
  var menuBtn = document.getElementById('docs-menu-toggle');
  var sidebar = document.getElementById('docs-sidebar');
  var topbar = document.querySelector('.topbar');
  if (menuBtn && sidebar) {
    menuBtn.addEventListener('click', function () {
      if (topbar) {
        sidebar.style.top = topbar.offsetHeight + 'px';
      }
      var open = sidebar.classList.toggle('open');
      menuBtn.setAttribute('aria-expanded', String(open));
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && sidebar.classList.contains('open')) {
        sidebar.classList.remove('open');
        menuBtn.setAttribute('aria-expanded', 'false');
        menuBtn.focus();
      }
    });
  }

  // Copy buttons for fenced code snippets
  document.querySelectorAll('[data-copy-code]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var block = btn.closest('.code-block');
      var codeEl = block && block.querySelector('pre code');
      if (!codeEl || !navigator.clipboard) return;
      navigator.clipboard.writeText(codeEl.textContent || '').then(function () {
        btn.textContent = 'Copied';
        announce('Code snippet copied to clipboard.');
        window.setTimeout(function () {
          btn.textContent = 'Copy';
        }, 1600);
      });
    });
  });

  // Client-side search powered by ./search-index.json
  var searchInput = document.getElementById('docs-search-input');
  var searchResults = document.getElementById('docs-search-results');
  var searchIndex = null;

  function loadIndex() {
    if (searchIndex) return Promise.resolve(searchIndex);
    return fetch('./search-index.json')
      .then(function (r) { return r.json(); })
      .then(function (data) {
        searchIndex = Array.isArray(data) ? data : [];
        return searchIndex;
      })
      .catch(function () { return []; });
  }

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function renderResults(query, items) {
    if (!searchResults) return;
    var q = query.trim().toLowerCase();
    if (!q) {
      searchResults.classList.remove('open');
      searchResults.innerHTML = '';
      return;
    }
    var matches = items.filter(function (entry) {
      return (
        entry.title.toLowerCase().indexOf(q) !== -1 ||
        entry.pageTitle.toLowerCase().indexOf(q) !== -1 ||
        entry.excerpt.toLowerCase().indexOf(q) !== -1
      );
    }).slice(0, 8);

    if (matches.length === 0) {
      searchResults.innerHTML = '<div class="search-item"><div class="search-item-title">No matching sections</div><div class="search-item-meta">Try another keyword such as shadow, tailwind, fields, rights, or playground.</div></div>';
    } else {
      searchResults.innerHTML = matches.map(function (m) {
        var excerpt = m.excerpt || '';
        if (excerpt.length > 110) excerpt = excerpt.slice(0, 110) + '…';
        return '<a class="search-item" href="' + esc(m.href) + '">' +
          '<div class="search-item-title">' + esc(m.title) + '</div>' +
          '<div class="search-item-meta">' + esc(m.pageTitle) + (excerpt ? ' · ' + esc(excerpt) : '') + '</div>' +
          '</a>';
      }).join('');
    }
    searchResults.classList.add('open');
  }

  if (searchInput && searchResults) {
    searchInput.addEventListener('input', function () {
      var val = searchInput.value;
      loadIndex().then(function (items) {
        renderResults(val, items);
      });
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === '/' && document.activeElement !== searchInput && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {
        e.preventDefault();
        searchInput.focus();
      } else if (e.key === 'Escape' && searchResults.classList.contains('open')) {
        searchResults.classList.remove('open');
      }
    });

    document.addEventListener('click', function (e) {
      if (!searchResults.contains(e.target) && e.target !== searchInput) {
        searchResults.classList.remove('open');
      }
    });
  }
})();
`;
}

function renderPageHtml({ page, pages, pageIndex, htmlBody, headings, projectTitle }) {
  const prevPage = pageIndex > 0 ? pages[pageIndex - 1] : null;
  const nextPage = pageIndex < pages.length - 1 ? pages[pageIndex + 1] : null;

  const navHtml = pages
    .map(
      (p) =>
        `<li><a class="nav-link" href="./${p.fileName}"${
          p.fileName === page.fileName ? ' aria-current="page"' : ''
        }>${escapeHtml(p.navTitle)}</a></li>`,
    )
    .join('\n');

  const tocHtml =
    headings.length > 0
      ? `<aside class="toc" aria-label="On this page">` +
        `<div class="sidebar-label">On This Page</div>` +
        `<ul class="toc-list">${headings
          .map(
            (h) =>
              `<li class="toc-item depth-${h.level}"><a href="#${h.id}">${escapeHtml(h.text)}</a></li>`,
          )
          .join('')}</ul>` +
        `</aside>`
      : '';

  const overviewCardsHtml = page.isHome
    ? `<div class="section-cards" aria-label="Documentation sections">${pages
        .slice(1)
        .map(
          (p) =>
            `<a class="section-card" href="./${p.fileName}">` +
            `<span class="section-card-title">${escapeHtml(p.navTitle)}</span>` +
            `<span class="section-card-desc">${escapeHtml(p.summary)}</span>` +
            `</a>`,
        )
        .join('')}</div>`
    : '';

  const pagerHtml =
    prevPage || nextPage
      ? `<nav class="pager" aria-label="Pagination">` +
        (prevPage
          ? `<a class="pager-link prev" href="./${prevPage.fileName}"><span class="pager-dir">← Previous</span><span class="pager-title">${escapeHtml(prevPage.navTitle)}</span></a>`
          : '') +
        (nextPage
          ? `<a class="pager-link next" href="./${nextPage.fileName}"><span class="pager-dir">Next →</span><span class="pager-title">${escapeHtml(nextPage.navTitle)}</span></a>`
          : '') +
        `</nav>`
      : '';

  const fullTitle = page.isHome
    ? `${projectTitle} — Documentation`
    : `${page.navTitle} — ${projectTitle} Docs`;

  const baseGuardScript = page.isHome
    ? `\n    <script>
      (function () {
        var p = location.pathname;
        if (!p.endsWith('/') && !/\\.html?$/i.test(p)) {
          var base = document.createElement('base');
          base.href = p + '/';
          document.head.appendChild(base);
        }
      })();
    </script>`
    : '';

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(fullTitle)}</title>
    <meta name="description" content="${escapeHtml(page.summary || projectTitle)}" />${baseGuardScript}
    <link rel="stylesheet" href="./docs.css" />
    <script>
      (function () {
        try {
          var t = localStorage.getItem('iiif-demo-theme');
          var isDark = t === 'dark' || (t !== 'light' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
          if (isDark) document.documentElement.classList.add('dark');
        } catch (e) {}
      })();
    </script>
  </head>
  <body>
    <a class="skip-link" href="#main-content">Skip to documentation content</a>
    <div id="docs-live-status" class="sr-only" role="status" aria-live="polite" aria-atomic="true"></div>

    <header class="topbar">
      <div class="topbar-left">
        <button
          id="docs-menu-toggle"
          type="button"
          class="btn menu-toggle"
          aria-expanded="false"
          aria-controls="docs-sidebar"
          aria-label="Toggle documentation navigation"
        >
          Menu
        </button>
        <a class="brand" href="./index.html">
          <span class="brand-mark" aria-hidden="true">IMS</span>
          <span>IIIF Manifest Summary</span>
          <span class="brand-badge">Docs</span>
        </a>
      </div>

      <div class="topbar-right">
        <div class="search-wrap">
          <label class="sr-only" for="docs-search-input">Search documentation</label>
          <input
            id="docs-search-input"
            type="search"
            class="search-input"
            placeholder="Search docs (press /)…"
            autocomplete="off"
          />
          <div id="docs-search-results" class="search-results" role="region" aria-label="Search results"></div>
        </div>
        <button id="docs-theme-toggle" type="button" class="btn" aria-pressed="false">Dark</button>
        <a class="btn" href="../playground.html">Playground</a>
        <a class="btn btn-primary" href="../index.html">Launch Live Demo</a>
      </div>
    </header>

    <div class="layout">
      <nav id="docs-sidebar" class="sidebar" aria-label="Documentation sections">
        <div class="sidebar-label">Guide</div>
        <ul class="nav-list">
          ${navHtml}
        </ul>
      </nav>

      <main id="main-content" class="content">
        <div class="page-eyebrow">${page.isHome ? 'Documentation' : 'IIIF Manifest Summary Guide'}</div>
        <h1>${escapeHtml(page.pageTitle)}</h1>
        ${overviewCardsHtml}
        ${htmlBody}
        ${pagerHtml}
        <footer class="docs-footer">
          <span>Synced automatically from <code>README.md</code> · <code>@micropasts/iiif-manifest-summary</code></span>
          <span class="docs-footer-links">
            <a href="../playground.html">Configuration Playground</a>
            <a href="../index.html">Open Live Demo →</a>
          </span>
        </footer>
      </main>

      ${tocHtml}
    </div>

    <script src="./docs.js"></script>${
      htmlBody.includes('class="mermaid"')
        ? `\n    <script type="module">\n      import mermaid from 'https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs';\n      const isDark = document.documentElement.classList.contains('dark');\n      mermaid.initialize({ startOnLoad: true, theme: isDark ? 'dark' : 'default', securityLevel: 'loose' });\n    </script>`
        : ''
    }
  </body>
</html>
`;
}

/**
 * Generates the full multi-page documentation site in `<outDir>` from `<readmePath>`.
 * Removes stale `.html` pages if sections were removed or renamed in `README.md`.
 */
export function syncDocsFromReadme(options = {}) {
  const rootDir = options.rootDir || DEFAULT_ROOT;
  const readmePath = options.readmePath || path.join(rootDir, 'README.md');
  const outDir = options.outDir || path.join(rootDir, 'docs', 'guide');
  const pkgLinks = resolvePackageLinks(rootDir);
  const repoBlobBase = options.repoBlobBase || pkgLinks.repoBlobBase;
  const homepageBase = options.homepageBase ?? pkgLinks.homepageBase;

  const markdown = fs.readFileSync(readmePath, 'utf8');
  const { projectTitle, pages } = parseReadmeToPages(markdown);

  // Pre-pass: map every heading anchor ID across all pages so intra-README links work cross-page
  const anchorPageMap = new Map();
  for (const page of pages) {
    anchorPageMap.set(headingAnchorId(page.pageTitle), page.fileName);
    const { headings } = renderMarkdownToHtml(page.markdown, new Map(), {
      repoBlobBase,
      homepageBase,
    });
    for (const h of headings) {
      if (!anchorPageMap.has(h.id)) {
        anchorPageMap.set(h.id, page.fileName);
      }
    }
  }

  fs.mkdirSync(outDir, { recursive: true });

  const writtenFiles = new Set(['docs.css', 'docs.js', 'search-index.json']);
  const searchIndex = [];

  pages.forEach((page, pageIndex) => {
    const { html, headings } = renderMarkdownToHtml(page.markdown, anchorPageMap, {
      repoBlobBase,
      homepageBase,
    });
    const fullHtml = renderPageHtml({
      page,
      pages,
      pageIndex,
      htmlBody: html,
      headings,
      projectTitle,
    });
    fs.writeFileSync(path.join(outDir, page.fileName), fullHtml, 'utf8');
    writtenFiles.add(page.fileName);

    searchIndex.push({
      title: page.navTitle,
      pageTitle: page.pageTitle,
      href: `./${page.fileName}`,
      excerpt: page.summary,
    });
    const excerpts = extractHeadingExcerpts(page.markdown);
    headings.forEach((h, idx) => {
      searchIndex.push({
        title: h.text,
        pageTitle: page.navTitle,
        href: `./${page.fileName}#${h.id}`,
        excerpt: excerpts[idx] || page.summary,
      });
    });
  });

  fs.writeFileSync(path.join(outDir, 'docs.css'), buildDocsCss(), 'utf8');
  fs.writeFileSync(path.join(outDir, 'docs.js'), buildDocsJs(), 'utf8');
  fs.writeFileSync(path.join(outDir, 'search-index.json'), JSON.stringify(searchIndex, null, 2), 'utf8');

  // Remove stale .html pages whose README sections were removed or renamed
  for (const existing of fs.readdirSync(outDir)) {
    if (existing.endsWith('.html') && !writtenFiles.has(existing)) {
      fs.unlinkSync(path.join(outDir, existing));
    }
  }

  return {
    outDir,
    pageCount: pages.length,
    pages: pages.map((p) => ({ fileName: p.fileName, title: p.navTitle })),
  };
}

// CLI execution
if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const result = syncDocsFromReadme();
  console.log(
    `[docs:sync] Generated ${result.pageCount} documentation pages in ${path.relative(DEFAULT_ROOT, result.outDir)}/ from README.md`,
  );
}
