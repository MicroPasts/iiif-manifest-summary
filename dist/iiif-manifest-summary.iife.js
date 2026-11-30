/**
 * @micropasts/iiif-manifest-summary v0.1.9
 * Zero-dependency IIIF Presentation v2/v3 summary Web Components
 * License: MIT
 */
(function () {
'use strict';
const MANIFEST_CACHE = new Map();
const IN_FLIGHT = new Map();

function pickLangValue(val, preferredLang = 'en') {
  if (!val) return '';
  if (typeof val === 'string') return val.trim();
  if (Array.isArray(val)) {
    const parts = val.map((v) => pickLangValue(v, preferredLang)).filter(Boolean);
    return parts.join(' · ');
  }
  if (typeof val === 'object') {
    // IIIF v3 language map: { en: ["Title"], none: ["..."] }
    if (val[preferredLang]) return pickLangValue(val[preferredLang], preferredLang);
    if (val.none) return pickLangValue(val.none, preferredLang);
    const firstKey = Object.keys(val)[0];
    if (firstKey && Array.isArray(val[firstKey])) {
      return pickLangValue(val[firstKey], preferredLang);
    }
    if (typeof val['@value'] === 'string') return val['@value'].trim();
    if (typeof val.value === 'string') return val.value.trim();
  }
  return '';
}

function stripHtml(value) {
  const input = String(value ?? '');
  if (!input) return '';

  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(input, 'text/html');
    doc.querySelectorAll('br').forEach((node) => node.replaceWith('\n'));
    doc.querySelectorAll('p, div, li').forEach((node) => node.append(' '));
    return (doc.body.textContent || '')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  return input
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|li)>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#(?:x([0-9a-f]+)|([0-9]+));/gi, (_, hex, dec) =>
      String.fromCodePoint(parseInt(hex || dec, hex ? 16 : 10)))
    .replace(/\s+/g, ' ')
    .trim();
}

function formatRightsLabel(rights) {
  const value = String(rights || '').trim();
  if (!value || value === 'Not specified' || value === 'Unavailable') return value || 'Not specified';

  const ccPublicDomain = value.match(/creativecommons\.org\/publicdomain\/mark(?:\/)?(?:([0-9.]+))?/i);
  if (ccPublicDomain) return 'Public Domain Mark';

  const ccZero = value.match(/creativecommons\.org\/publicdomain\/zero\/([0-9.]+)/i);
  if (ccZero) return `CC0 ${ccZero[1]}`;
  if (/creativecommons\.org\/publicdomain\/zero/i.test(value)) return 'CC0';

  const ccLicense = value.match(/creativecommons\.org\/licenses\/(?:cc-)?(by(?:-nc|-nd|-sa|-nc-sa|-nc-nd)?|zero)\/([0-9.]+)/i);
  if (ccLicense) {
    const code = ccLicense[1].toUpperCase();
    const version = ccLicense[2];
    if (code === 'ZERO') return `CC0 ${version}`;
    return `CC ${code} ${version}`;
  }

  const rightsStatement = value.match(/rightsstatements\.org\/vocab\/([^/]+)\/([0-9.]+)/i);
  if (rightsStatement) {
    const labels = {
      'InC': 'In Copyright',
      'InC-EDU': 'In Copyright - Educational Use',
      'InC-NC': 'In Copyright - Non-Commercial Use',
      'InC-RUU': 'In Copyright - Rights-holder(s) Unlocatable or Unidentifiable',
      'InC-OW-EU': 'In Copyright - EU Orphan Work',
      'NoC-NC': 'No Copyright - Non-Commercial Use',
      'NoC-OKLR': 'No Copyright - Other Known Legal Restrictions',
      'NoC-US': 'No Copyright - United States',
      'NKC': 'No Known Copyright',
      'UND': 'Copyright Undetermined',
    };
    const code = rightsStatement[1];
    return labels[code] || code.replaceAll('-', ' ');
  }

  return value;
}

function extractThumbnail(manifest) {
  // IIIF v3 thumbnail array/object
  if (manifest.thumbnail) {
    const t = Array.isArray(manifest.thumbnail) ? manifest.thumbnail[0] : manifest.thumbnail;
    if (typeof t === 'string') return t;
    if (t?.id) return t.id;
    if (t['@id']) return t['@id'];
  }
  // IIIF v2 thumbnail
  if (manifest.sequences?.[0]?.canvases?.[0]?.thumbnail) {
    const t2 = manifest.sequences[0].canvases[0].thumbnail;
    if (typeof t2 === 'string') return t2;
    if (t2['@id']) return t2['@id'];
    if (t2.id) return t2.id;
  }
  // IIIF v3 first item thumbnail
  const firstCanvas = manifest.items?.[0];
  if (firstCanvas?.thumbnail) {
    const tc = Array.isArray(firstCanvas.thumbnail) ? firstCanvas.thumbnail[0] : firstCanvas.thumbnail;
    if (tc?.id) return tc.id;
    if (tc['@id']) return tc['@id'];
  }
  return null;
}

function extractPaintingThumbnail(manifest) {
  const canvas = manifest?.items?.[0] || manifest?.sequences?.[0]?.canvases?.[0];
  const annotations = Array.isArray(canvas?.items)
    ? canvas.items.flatMap((page) => Array.isArray(page?.items) ? page.items : [])
    : (Array.isArray(canvas?.images) ? canvas.images : []);
  for (const annotation of annotations) {
    const motivations = Array.isArray(annotation?.motivation) ? annotation.motivation : [annotation?.motivation];
    if (!motivations.some((motivation) => motivation === 'painting' || motivation === 'sc:painting')) continue;
    const bodies = Array.isArray(annotation.body) ? annotation.body : [annotation.body || annotation.resource];
    for (const body of bodies) {
      if (!body || (body.type !== 'Image' && body['@type'] !== 'dctypes:Image')) continue;
      const id = body.id || body['@id'];
      if (typeof id !== 'string' || !id.trim()) continue;
      const services = Array.isArray(body.service) ? body.service : [body.service];
      for (const service of services) {
        const serviceId = service?.id || service?.['@id'];
        const profiles = Array.isArray(service?.profile) ? service.profile : [service?.profile];
        if (typeof serviceId === 'string' && /^https?:\/\//i.test(serviceId) &&
            profiles.some((profile) => typeof profile === 'string' && /(?:^|\/)level[12](?:\.json)?$/i.test(profile))) {
          return `${serviceId.replace(/\/+$/, '')}/full/200,/0/default.jpg`;
        }
      }
      return id;
    }
  }
  return null;
}

function extensionLabel(value) {
  const match = value.match(/^https?:\/\/iiif\.io\/api\/extension\/(navplace|text-granularity|georef)(?:\/\d+(?:\.\d+)*)?\/context\.json$/i);
  if (!match) return value;
  return {
    navplace: 'navPlace',
    'text-granularity': 'textGranularity',
    georef: 'geoReference',
  }[match[1].toLowerCase()];
}

function extractCanvasCount(manifest) {
  if (Array.isArray(manifest.items)) {
    return manifest.items.filter((i) => i?.type === 'Canvas').length || manifest.items.length;
  }
  if (Array.isArray(manifest.sequences?.[0]?.canvases)) {
    return manifest.sequences[0].canvases.length;
  }
  return 0;
}

function extractMetadata(manifest) {
  if (!Array.isArray(manifest.metadata)) return [];
  return manifest.metadata
    .map((entry) => ({
      label: stripHtml(pickLangValue(entry?.label)) || 'Field',
      value: stripHtml(pickLangValue(entry?.value)) || '',
    }));
}

function extractEmbeddedAnnotationCount(manifest) {
  const seen = new WeakSet();
  const pending = [manifest];
  let count = 0;
  while (pending.length) {
    const value = pending.pop();
    if (!value || typeof value !== 'object' || seen.has(value)) continue;
    seen.add(value);
    if (Array.isArray(value)) {
      for (const child of value) pending.push(child);
      continue;
    }
    const types = [value.type, value['@type']].flat();
    const isAnnotation = types.some((type) =>
      type === 'Annotation' || type === 'oa:Annotation' ||
      type === 'http://www.w3.org/ns/oa#Annotation' ||
      type === 'https://www.w3.org/ns/oa#Annotation');
    const isEmbedded = Object.keys(value).some((key) =>
      !['id', '@id', 'type', '@type', '@context'].includes(key));
    if (isAnnotation && isEmbedded) count += 1;
    for (const [key, child] of Object.entries(value)) {
      if (key !== '@context') pending.push(child);
    }
  }
  return count;
}

function extractExtensionContexts(manifest) {
  const contexts = Array.isArray(manifest?.['@context'])
    ? manifest['@context']
    : [manifest?.['@context']];
  return [...new Set(contexts
    .filter((context) => typeof context === 'string')
    .map((context) => context.trim())
    .filter((context) => context && !/^https?:\/\/iiif\.io\/api\/presentation\/[23](?:\.\d+)?\/context\.json$/i.test(context)))];
}

const CARD_FIELDS = ['version', 'canvas-count', 'annotation-count', 'extensions', 'thumbnail', 'label', 'summary', 'metadata', 'rights'];

function getCardOptions(element, data) {
  const fieldsAttribute = element.getAttribute('fields');
  const requested = fieldsAttribute === null
    ? CARD_FIELDS
    : fieldsAttribute.split(',').map((field) => field.trim().toLowerCase()).filter(Boolean);
  const invalid = requested.filter((field) => !CARD_FIELDS.includes(field));
  if (invalid.length) console.warn(`Unknown summary fields: ${invalid.join(', ')}`);
  const fields = new Set(requested);
  const metadataAttribute = element.getAttribute('metadata-fields');
  const labels = metadataAttribute === null ? null : new Set(
    metadataAttribute.split(',').map((label) => label.trim().toLowerCase()).filter(Boolean)
  );
  const metadata = labels === null
    ? data.metadata
    : (data.allMetadata || data.metadata).filter((entry) => labels.has(entry.label.trim().toLowerCase()));
  const suppliedExtensions = (element.getAttribute('extensions') || '')
    .split(',').map((extension) => extension.trim()).filter(Boolean);
  const extensions = [...new Set([...(data.extensions || []), ...suppliedExtensions])]
    .map((value) => ({ value, label: extensionLabel(value) }));
  return { fields, metadata, extensions };
}

function updateActionVisibility(root, selector, hidden) {
  const button = root.querySelector(selector);
  if (button) {
    button.hidden = hidden;
    button.style.display = hidden ? 'none' : '';
  }
}

function getInspectLabel(value) {
  return value?.trim() || 'Inspect';
}

/**
 * Normalize a raw IIIF v2 or v3 manifest JSON object into a compact summary.
 */
function summarizeManifest(manifest, manifestUri = '') {
  const isV3 =
    String(manifest?.['@context'] || '').includes('/presentation/3/') ||
    Array.isArray(manifest?.items);

  const version = isV3 ? 'IIIF v3' : 'IIIF v2';
  const rawLabel =
    pickLangValue(manifest?.label) ||
    manifest?.['@id'] ||
    manifest?.id ||
    manifestUri ||
    'Untitled Manifest';
  const label = stripHtml(rawLabel);

  const summary =
    pickLangValue(manifest?.summary) ||
    pickLangValue(manifest?.description) ||
    '';
  const plainSummary = stripHtml(summary);
  const summaryCharacters = Array.from(plainSummary);
  const summaryStart = summaryCharacters.slice(0, 219).join('');
  const lastWordBoundary = summaryStart.search(/\s+\S*$/);
  const compactSummary =
    summaryCharacters.length > 220
      ? `${(lastWordBoundary >= 110 ? summaryStart.slice(0, lastWordBoundary) : summaryStart).trimEnd()}…`
      : plainSummary;

  const rights =
    manifest?.rights ||
    pickLangValue(manifest?.license) ||
    'Not specified';

  const thumbnail = extractThumbnail(manifest || {});
  const canvasCount = extractCanvasCount(manifest || {});
  const allMetadata = extractMetadata(manifest || {});
  const metadata = allMetadata.slice(0, 4).filter((entry) => entry.value);

  return {
    uri: manifest?.id || manifest?.['@id'] || manifestUri,
    version,
    label,
    summary: compactSummary,
    fullSummary: plainSummary,
    rights,
    rightsLabel: formatRightsLabel(rights),
    thumbnail,
    paintingThumbnail: extractPaintingThumbnail(manifest),
    canvasCount,
    annotationCount: extractEmbeddedAnnotationCount(manifest),
    extensions: extractExtensionContexts(manifest),
    metadata,
    allMetadata: allMetadata.filter((entry) => entry.value),
  };
}

function seedManifest(uri, manifestJson) {
  MANIFEST_CACHE.set(uri, summarizeManifest(manifestJson, uri));
}

function clearManifestCache() {
  MANIFEST_CACHE.clear();
}

async function fetchManifestSummary(uri) {
  if (!uri) return null;
  if (MANIFEST_CACHE.has(uri)) return MANIFEST_CACHE.get(uri);
  if (IN_FLIGHT.has(uri)) return IN_FLIGHT.get(uri);

  const promise = fetch(uri, { headers: { Accept: 'application/json' } })
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    })
    .then((json) => {
      const summary = summarizeManifest(json, uri);
      MANIFEST_CACHE.set(uri, summary);
      IN_FLIGHT.delete(uri);
      return summary;
    })
    .catch((err) => {
      IN_FLIGHT.delete(uri);
      return {
        uri,
        version: 'IIIF',
        label: uri,
        summary: `Unable to load manifest (${err?.message || 'CORS or network error'}).`,
        fullSummary: `Unable to load manifest (${err?.message || 'CORS or network error'}).`,
        rights: 'Unavailable',
        rightsLabel: 'Unavailable',
        thumbnail: null,
        paintingThumbnail: null,
        canvasCount: 0,
        annotationCount: null,
        extensions: [],
        metadata: [],
        allMetadata: [],
        error: true,
      };
    });

  IN_FLIGHT.set(uri, promise);
  return promise;
}

function emitManifestSelect(target, data) {
  if (!data) return;
  target.dispatchEvent(
    new CustomEvent('heritage:select', {
      bubbles: true,
      composed: true,
      detail: {
        uri: data.uri,
        label: data.label,
        canvasCount: data.canvasCount,
        version: data.version,
      },
    })
  );
}

async function copyTextToClipboard(text) {
  const value = String(text ?? '').trim();
  if (!value) return false;

  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === 'function' &&
    typeof window !== 'undefined' &&
    window.isSecureContext
  ) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      // Fallback below
    }
  }

  try {
    const ta = document.createElement('textarea');
    ta.value = value;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return Boolean(ok);
  } catch {
    return false;
  }
}

let globalTemplate = null;

class IiifManifestSummary extends HTMLElement {
  static get observedAttributes() {
    return ['manifest', 'listen', 'hide-inspect', 'hide-copy', 'inspect-label', 'fields', 'metadata-fields', 'show-annotation-count', 'show-extensions', 'extensions', 'use-painting-thumbnail'];
  }

  static setTemplate(fn) {
    globalTemplate = fn;
  }

  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._data = null;
    this.template = null;
    this._onExternalSelect = this._onExternalSelect.bind(this);
  }

  connectedCallback() {
    const url = this.getAttribute('manifest');
    if (url) this.load(url);

    const listenEvent = this.getAttribute('listen');
    if (listenEvent) {
      window.addEventListener(listenEvent, this._onExternalSelect);
    }
  }

  disconnectedCallback() {
    const listenEvent = this.getAttribute('listen');
    if (listenEvent) {
      window.removeEventListener(listenEvent, this._onExternalSelect);
    }
  }

  attributeChangedCallback(name, oldVal, newVal) {
    if (oldVal === newVal || !this.isConnected) return;
    if (name === 'manifest' && newVal) {
      this.load(newVal);
    } else if (typeof (this.template || globalTemplate) !== 'function') {
      if (name === 'hide-inspect' || name === 'hide-copy') {
        updateActionVisibility(this.shadowRoot, name === 'hide-inspect' ? '.select-btn' : '.copy-uri', newVal !== null);
      } else if (name === 'inspect-label') {
        const button = this.shadowRoot.querySelector('.select-btn');
        if (button) button.textContent = getInspectLabel(newVal);
      } else if (['fields', 'metadata-fields', 'show-annotation-count', 'show-extensions', 'extensions', 'use-painting-thumbnail'].includes(name) && !this._loading) {
        this._renderData();
      }
    }
  }

  _onExternalSelect(e) {
    if (e.detail?.manifest) {
      this.setAttribute('manifest', e.detail.manifest);
      this.load(e.detail.manifest);
    }
  }

  async load(url) {
    this._loading = true;
    this._renderLoading();
    this._data = await fetchManifestSummary(url);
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

  _renderLoading() {
    this.shadowRoot.innerHTML = `
      <style>
        :host { display: block; font-family: system-ui, -apple-system, sans-serif; }
        .box { padding: 14px; border: 1px solid #e4e4e7; border-radius: 0.5rem; font-size: 12px; color: #71717a; }
      </style>
      <div class="box">Loading IIIF manifest summary…</div>
    `;
  }

  _renderData() {
    const d = this._data;
    if (!d) return;

    const customFn = this.template || globalTemplate;
    if (typeof customFn === 'function') {
      this.shadowRoot.innerHTML = customFn(d, this._esc.bind(this));
      return;
    }

    const { fields, metadata, extensions } = getCardOptions(this, d);
    const show = (field) => fields.has(field);
    const thumbnail = d.thumbnail || (this.hasAttribute('use-painting-thumbnail') && d.paintingThumbnail);
    this.shadowRoot.innerHTML = `
      <style>
        :host {
          --iiif-bg: #ffffff;
          --iiif-fg: #18181b;
          --iiif-muted: #52525b;
          --iiif-border: #e4e4e7;
          --iiif-surface: rgba(127, 127, 127, 0.08);
          --iiif-accent: #0284c7;
          --iiif-radius: 0.5rem;
          --iiif-font: system-ui, -apple-system, sans-serif;

          display: block;
          font-family: var(--iiif-font);
          color: var(--iiif-fg);
        }

        @media (prefers-color-scheme: dark) {
          :host(:not([theme="light"])) {
            --iiif-bg: #18181b;
            --iiif-fg: #f4f4f5;
            --iiif-muted: #a1a1aa;
            --iiif-border: #3f3f46;
          }
        }

        :host([theme="dark"]) {
          --iiif-bg: #18181b;
          --iiif-fg: #f4f4f5;
          --iiif-muted: #a1a1aa;
          --iiif-border: #3f3f46;
        }

        .card {
          background: var(--iiif-bg);
          color: var(--iiif-fg);
          border: 1px solid var(--iiif-border);
          border-radius: var(--iiif-radius);
          padding: 14px;
        }

        .top { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 8px; }
        .badge { background: var(--iiif-accent); color: #fff; font-size: 10px; font-weight: 700; padding: 2px 6px; border-radius: 4px; text-transform: uppercase; }
        .canvases { font-size: 11px; color: var(--iiif-muted); font-family: ui-monospace, monospace; }
        .body { display: flex; gap: 12px; align-items: flex-start; }
        .thumb { width: 64px; height: 64px; object-fit: cover; border-radius: 4px; flex-shrink: 0; border: 1px solid var(--iiif-border); }
        .title { font-weight: 700; font-size: 15px; line-height: 1.3; }
        .summary { margin: 8px 0; font-size: 12.5px; line-height: 1.45; color: var(--iiif-fg); }
        .summary-toggle { margin-top: -4px; }
        .extra-info { margin: 8px 0; font-size: 11px; overflow-wrap: anywhere; }
        .meta { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 6px; margin: 8px 0; padding: 8px; border-radius: 4px; background: var(--iiif-surface); font-size: 11px; }
        .meta span { display: block; color: var(--iiif-muted); }
        .footer { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; border-top: 1px solid var(--iiif-border); padding-top: 8px; margin-top: 8px; font-size: 11px; }
        .rights { display: inline-block; max-width: 100%; box-sizing: border-box; padding: 2px 6px; border: 1px solid var(--iiif-border); border-radius: 4px; background: var(--iiif-surface); color: var(--iiif-fg); font-weight: 500; overflow-wrap: anywhere; }
        .btns { display: flex; gap: 6px; }
        button { font-size: 11px; padding: 3px 8px; border-radius: 4px; border: 1px solid var(--iiif-border); background: transparent; color: inherit; cursor: pointer; }
        button:hover { background: var(--iiif-surface); }
        .thumb-button { padding: 0; border: 0; background: transparent; border-radius: 4px; }
        .thumb-button:hover { background: transparent; }
        .lightbox {
          width: min(90vw, 900px);
          max-height: 90vh;
          padding: 12px;
          border: 1px solid var(--iiif-border);
          border-radius: var(--iiif-radius);
          background: var(--iiif-bg);
          color: var(--iiif-fg);
        }
        .lightbox::backdrop { background: rgba(0, 0, 0, 0.78); }
        .lightbox-close { float: right; margin-bottom: 8px; }
        .lightbox-image { display: block; width: 100%; max-height: calc(90vh - 52px); object-fit: contain; }
      </style>
      <div part="card" class="card">
        ${show('version') || show('canvas-count') ? `<div part="header" class="top">
          ${show('version') ? `<span part="badge" class="badge">${this._esc(d.version)}</span>` : ''}
          ${show('canvas-count') ? `<span part="canvases" class="canvases">${d.canvasCount} canvas(es)</span>` : ''}
        </div>` : ''}
        ${show('label') || (show('thumbnail') && thumbnail) ? `<div class="body">
          ${show('thumbnail') && thumbnail ? `<button type="button" class="thumb-button" data-open-lightbox aria-label="View larger thumbnail"><img part="thumb" class="thumb" src="${this._esc(thumbnail)}" alt=""></button>` : ''}
          ${show('label') ? `<div>
            <div part="title" class="title">${this._esc(d.label)}</div>
          </div>` : ''}
        </div>` : ''}
        ${(show('summary') || d.error) && d.summary ? `<p part="summary" class="summary">${this._esc(d.summary)}</p>` : ''}
        ${(show('summary') || d.error) && d.fullSummary && d.fullSummary !== d.summary ? '<button type="button" class="summary-toggle" aria-expanded="false">Read more</button>' : ''}
        ${show('annotation-count') && this.hasAttribute('show-annotation-count') && d.annotationCount != null ? `<div part="annotation-count" class="extra-info">Embedded annotations: ${d.annotationCount}</div>` : ''}
        ${show('extensions') && this.hasAttribute('show-extensions') && !d.error ? `<div part="extensions" class="extra-info">Extensions / additional contexts: ${extensions.length ? extensions.map(({ value, label }) => `<span title="${this._esc(value)}">${this._esc(label)}</span>`).join(', ') : 'None declared'}</div>` : ''}
        ${
          show('metadata') && metadata?.length
            ? `<div part="meta" class="meta">${metadata
                .map((m) => `<div><span>${this._esc(m.label)}</span><strong>${this._esc(m.value)}</strong></div>`)
                .join('')}</div>`
            : ''
        }
        <div class="footer">
          ${show('rights') ? `<span part="rights" class="rights" title="${this._esc(d.rights)}">Rights: ${this._esc(d.rightsLabel || d.rights)}</span>` : ''}
          <div class="btns">
            <button type="button" class="copy-uri" data-uri="${this._esc(d.uri)}"${this.hasAttribute('hide-copy') ? ' hidden style="display: none"' : ''}>Copy URI</button>
            <button type="button" class="select-btn"${this.hasAttribute('hide-inspect') ? ' hidden style="display: none"' : ''}>${this._esc(getInspectLabel(this.getAttribute('inspect-label')))}</button>
          </div>
        </div>
      </div>
      ${show('thumbnail') && thumbnail ? `<dialog class="lightbox" aria-label="Larger manifest thumbnail">
        <button type="button" class="lightbox-close" data-close-lightbox aria-label="Close">Close</button>
        <img class="lightbox-image" src="${this._esc(thumbnail)}" alt="${this._esc(d.label)}">
      </dialog>` : ''}
    `;

    this.shadowRoot.querySelector('.summary-toggle')?.addEventListener('click', (event) => {
      const button = event.currentTarget;
      const expanded = button.getAttribute('aria-expanded') === 'true';
      this.shadowRoot.querySelector('.summary').textContent = expanded ? d.summary : d.fullSummary;
      button.setAttribute('aria-expanded', String(!expanded));
      button.textContent = expanded ? 'Read more' : 'Read less';
    });

    const lightbox = this.shadowRoot.querySelector('.lightbox');
    this.shadowRoot.querySelector('[data-open-lightbox]')?.addEventListener('click', () => {
      if (typeof lightbox?.showModal === 'function') lightbox.showModal();
      else lightbox?.setAttribute('open', '');
    });
    this.shadowRoot.querySelector('[data-close-lightbox]')?.addEventListener('click', () => {
      if (typeof lightbox?.close === 'function') lightbox.close();
      else lightbox?.removeAttribute('open');
    });
    lightbox?.addEventListener('click', (event) => {
      if (event.target === lightbox) {
        if (typeof lightbox.close === 'function') lightbox.close();
        else lightbox.removeAttribute('open');
      }
    });

    this.shadowRoot.querySelector('.copy-uri')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const ok = await copyTextToClipboard(btn.getAttribute('data-uri') || '');
      if (ok) {
        btn.textContent = 'Copied';
        setTimeout(() => {
          btn.textContent = 'Copy URI';
        }, 1200);
      }
    });

    this.shadowRoot.querySelector('.select-btn')?.addEventListener('click', () => {
      emitManifestSelect(this, d);
    });
  }
}

if (!customElements.get('iiif-manifest-summary')) {
  customElements.define('iiif-manifest-summary', IiifManifestSummary);
}

class IiifManifestSummaryTailwind extends HTMLElement {
  static get observedAttributes() {
    return ['hide-inspect', 'hide-copy', 'inspect-label', 'fields', 'metadata-fields', 'show-annotation-count', 'show-extensions', 'extensions', 'use-painting-thumbnail'];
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
    this._onExternalSelect = this._onExternalSelect.bind(this);
  }

  connectedCallback() {
    if (this._initialized) return;
    this._initialized = true;
    const url = this.getAttribute('manifest');
    if (url) this.load(url);

    const listenEvent = this.getAttribute('listen');
    if (listenEvent) {
      window.addEventListener(listenEvent, this._onExternalSelect);
    }
  }

  disconnectedCallback() {
    const listenEvent = this.getAttribute('listen');
    if (listenEvent) {
      window.removeEventListener(listenEvent, this._onExternalSelect);
    }
  }

  attributeChangedCallback(name, oldVal, newVal) {
    if (oldVal === newVal) return;
    if (name === 'hide-inspect' || name === 'hide-copy') {
      updateActionVisibility(this, name === 'hide-inspect' ? '[data-iiif-select]' : '[data-iiif-copy]', newVal !== null);
    } else if (name === 'inspect-label') {
      const button = this.querySelector('[data-iiif-select]');
      if (button) button.textContent = getInspectLabel(newVal);
    } else if (['fields', 'metadata-fields', 'show-annotation-count', 'show-extensions', 'extensions', 'use-painting-thumbnail'].includes(name) && !this._loading) {
      this._renderData();
    }
  }

  _onExternalSelect(e) {
    if (e.detail?.manifest) {
      this.setAttribute('manifest', e.detail.manifest);
      this.load(e.detail.manifest);
    }
  }

  async load(url) {
    this._loading = true;
    const c = IiifManifestSummaryTailwind.classes;
    this.innerHTML = `<div class="${c.card} text-xs text-zinc-500 dark:text-zinc-400 animate-pulse">Loading IIIF manifest summary…</div>`;
    this._data = await fetchManifestSummary(url);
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
    const { fields, metadata, extensions } = getCardOptions(this, d);
    const show = (field) => fields.has(field);
    const thumbnail = d.thumbnail || (this.hasAttribute('use-painting-thumbnail') && d.paintingThumbnail);
    const cardClass = `${c.card} ${this.getAttribute('card-class') || ''}`.trim();

    this.innerHTML = `
      <div class="${cardClass}">
        ${show('version') || show('canvas-count') ? `<div class="flex items-center justify-between gap-2 mb-2">
          ${show('version') ? `<span class="inline-flex items-center rounded bg-sky-700 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">${this._esc(d.version)}</span>` : ''}
          ${show('canvas-count') ? `<span class="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">${d.canvasCount} canvas(es)</span>` : ''}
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
        ${(show('summary') || d.error) && d.fullSummary && d.fullSummary !== d.summary ? `<button type="button" data-iiif-summary-toggle aria-expanded="false" class="${c.btn} mt-1">Read more</button>` : ''}
        ${show('annotation-count') && this.hasAttribute('show-annotation-count') && d.annotationCount != null ? `<div class="mt-2 break-words text-xs">Embedded annotations: ${d.annotationCount}</div>` : ''}
        ${show('extensions') && this.hasAttribute('show-extensions') && !d.error ? `<div class="mt-2 break-words text-xs">Extensions / additional contexts: ${extensions.length ? extensions.map(({ value, label }) => `<span title="${this._esc(value)}">${this._esc(label)}</span>`).join(', ') : 'None declared'}</div>` : ''}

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
          ${show('rights') ? `<span class="inline-block max-w-full break-words rounded border border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.5 font-medium text-zinc-800 dark:text-zinc-200" title="${this._esc(d.rights)}">Rights: ${this._esc(d.rightsLabel || d.rights)}</span>` : ''}
          <div class="flex items-center gap-1.5">
            <button type="button" data-iiif-copy data-uri="${this._esc(d.uri)}" class="${c.btn}"${this.hasAttribute('hide-copy') ? ' hidden style="display: none"' : ''}>Copy URI</button>
            <button type="button" data-iiif-select class="${c.btn}"${this.hasAttribute('hide-inspect') ? ' hidden style="display: none"' : ''}>${this._esc(getInspectLabel(this.getAttribute('inspect-label')))}</button>
          </div>
        </div>
      </div>
      ${show('thumbnail') && thumbnail ? `<dialog data-iiif-lightbox aria-label="Larger manifest thumbnail" class="w-[min(90vw,900px)] max-h-[90vh] rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-3 text-zinc-900 dark:text-zinc-100 backdrop:bg-black/75">
        <button type="button" data-close-lightbox aria-label="Close" class="${c.btn} float-right mb-2">Close</button>
        <img src="${this._esc(thumbnail)}" alt="${this._esc(d.label)}" class="block h-auto max-h-[calc(90vh-52px)] w-full object-contain">
      </dialog>` : ''}
    `;

    this.querySelector('[data-iiif-summary-toggle]')?.addEventListener('click', (event) => {
      const button = event.currentTarget;
      const expanded = button.getAttribute('aria-expanded') === 'true';
      button.previousElementSibling.textContent = expanded ? d.summary : d.fullSummary;
      button.setAttribute('aria-expanded', String(!expanded));
      button.textContent = expanded ? 'Read more' : 'Read less';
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
        btn.textContent = 'Copied';
        setTimeout(() => {
          btn.textContent = 'Copy URI';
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

window.IiifManifestSummaryLib = {
    summarizeManifest,
    seedManifest,
    clearManifestCache,
    fetchManifestSummary,
    emitManifestSelect,
    copyTextToClipboard,
    IiifManifestSummary,
    IiifManifestSummaryTailwind
  };
})();
