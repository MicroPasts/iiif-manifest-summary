/**
 * @micropasts/iiif-manifest-summary v0.1.11
 * Zero-dependency IIIF Presentation v2/v3 summary Web Components
 * License: MIT
 */
(function () {
'use strict';
const MANIFEST_CACHE = new Map();
const RAW_MANIFEST_CACHE = new Map();
const IN_FLIGHT = new Map();

const UI_LABELS = {
  en: {
    inspect: 'Inspect',
    copyUri: 'Copy URI',
    copied: 'Copied',
    readMore: 'Read more',
    readLess: 'Read less',
    rights: 'Rights',
    canvases: 'canvas(es)',
    embeddedAnnotations: 'Embedded annotations',
    extensions: 'Extensions / additional contexts',
    noneDeclared: 'None declared',
    openInViewer: 'Open in viewer',
    openManifest: 'Open manifest directly',
    close: 'Close',
    loading: 'Loading IIIF manifest summary…',
  },
  cy: {
    inspect: 'Archwilio',
    copyUri: 'Copïo URI',
    copied: 'Copïwyd',
    readMore: 'Darllen mwy',
    readLess: 'Darllen llai',
    rights: 'Hawliau',
    canvases: 'cynfas(au)',
    embeddedAnnotations: 'Anodiadau mewnosodedig',
    extensions: 'Estyniadau / cyd-destunau ychwanegol',
    noneDeclared: 'Dim wedi’u datgan',
    openInViewer: 'Agor yn y gwyliwr',
    openManifest: 'Agor y maniffest yn uniongyrchol',
    close: 'Cau',
    loading: 'Yn llwytho crynodeb maniffest IIIF…',
  },
  fr: {
    inspect: 'Inspecter',
    copyUri: 'Copier l’URI',
    copied: 'Copié',
    readMore: 'Lire la suite',
    readLess: 'Réduire',
    rights: 'Droits',
    canvases: 'canevas',
    embeddedAnnotations: 'Annotations intégrées',
    extensions: 'Extensions / contextes supplémentaires',
    noneDeclared: 'Aucune déclarée',
    openInViewer: 'Ouvrir dans la visionneuse',
    openManifest: 'Ouvrir le manifeste directement',
    close: 'Fermer',
    loading: 'Chargement du résumé du manifeste IIIF…',
  },
};

function getUiLabels(lang = 'en', overrides = null) {
  const baseLang = String(lang || 'en').trim().toLowerCase().split('-')[0];
  const base = UI_LABELS[baseLang] || UI_LABELS.en;
  return overrides && typeof overrides === 'object' ? { ...base, ...overrides } : { ...base };
}

const VIEWER_TEMPLATES = {
  mirador: 'https://projectmirador.org/embed/?iiif-content={manifest}',
  uv: 'https://uv-v4.netlify.app/#?manifest={manifest}',
  theseus: 'https://theseusviewer.org/?iiif-content={manifest}',
  clover: 'https://samvera-labs.github.io/clover-iiif/docs/viewer/demo?iiif-content={manifest}',
};

function buildViewerUrl(viewer, manifestUri) {
  const v = String(viewer || '').trim();
  const uri = String(manifestUri || '').trim();
  if (!v || !uri) return null;
  const preset = VIEWER_TEMPLATES[v.toLowerCase()];
  if (preset) {
    return preset.replace('{manifest}', encodeURIComponent(uri));
  }
  if (/^https?:\/\//i.test(v) && v.includes('{manifest}')) {
    return v.replaceAll('{manifest}', encodeURIComponent(uri));
  }
  return null;
}

function extractCollectionManifests(collection) {
  if (!collection || typeof collection !== 'object') return [];
  const urls = [];
  // IIIF v3 Collection: items[]
  if (Array.isArray(collection.items)) {
    for (const item of collection.items) {
      if (item && (item.type === 'Manifest' || !item.type)) {
        const id = item.id || item['@id'];
        if (typeof id === 'string' && id.trim()) urls.push(id.trim());
      }
    }
  }
  // IIIF v2 Collection: manifests[] or members[]
  for (const key of ['manifests', 'members']) {
    if (Array.isArray(collection[key])) {
      for (const item of collection[key]) {
        if (item && (item['@type'] === 'sc:Manifest' || item.type === 'Manifest' || key === 'manifests')) {
          const id = item['@id'] || item.id;
          if (typeof id === 'string' && id.trim()) urls.push(id.trim());
        }
      }
    }
  }
  return [...new Set(urls)];
}

async function fetchCollectionManifests(uri) {
  if (!uri) return [];
  const res = await fetch(uri, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  return extractCollectionManifests(json);
}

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

function extractMetadata(manifest, preferredLang = 'en') {
  if (!Array.isArray(manifest.metadata)) return [];
  return manifest.metadata
    .map((entry) => ({
      label: stripHtml(pickLangValue(entry?.label, preferredLang)) || 'Field',
      value: stripHtml(pickLangValue(entry?.value, preferredLang)) || '',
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

function getInspectLabel(value, fallback = 'Inspect') {
  return value?.trim() || fallback;
}

/**
 * Normalize a raw IIIF v2 or v3 manifest JSON object into a compact summary.
 */
function summarizeManifest(manifest, manifestUri = '', preferredLang = 'en') {
  const lang = String(preferredLang || 'en').trim().toLowerCase() || 'en';
  const isV3 =
    String(manifest?.['@context'] || '').includes('/presentation/3/') ||
    Array.isArray(manifest?.items);

  const version = isV3 ? 'IIIF v3' : 'IIIF v2';
  const rawLabel =
    pickLangValue(manifest?.label, lang) ||
    manifest?.['@id'] ||
    manifest?.id ||
    manifestUri ||
    'Untitled Manifest';
  const label = stripHtml(rawLabel);

  const summary =
    pickLangValue(manifest?.summary, lang) ||
    pickLangValue(manifest?.description, lang) ||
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
    pickLangValue(manifest?.license, lang) ||
    'Not specified';

  const thumbnail = extractThumbnail(manifest || {});
  const canvasCount = extractCanvasCount(manifest || {});
  const allMetadata = extractMetadata(manifest || {}, lang);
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
  RAW_MANIFEST_CACHE.set(uri, manifestJson);
  MANIFEST_CACHE.set(`${uri}::en`, summarizeManifest(manifestJson, uri, 'en'));
}

function clearManifestCache() {
  MANIFEST_CACHE.clear();
  RAW_MANIFEST_CACHE.clear();
}

async function fetchManifestSummary(uri, options = {}) {
  if (!uri) return null;
  const lang = String(options?.lang || 'en').trim().toLowerCase() || 'en';
  const cacheKey = `${uri}::${lang}`;
  if (MANIFEST_CACHE.has(cacheKey)) return MANIFEST_CACHE.get(cacheKey);
  if (RAW_MANIFEST_CACHE.has(uri)) {
    const summary = summarizeManifest(RAW_MANIFEST_CACHE.get(uri), uri, lang);
    MANIFEST_CACHE.set(cacheKey, summary);
    return summary;
  }
  if (IN_FLIGHT.has(uri)) {
    const rawOrError = await IN_FLIGHT.get(uri);
    if (rawOrError?.__raw) {
      const summary = summarizeManifest(rawOrError.__raw, uri, lang);
      MANIFEST_CACHE.set(cacheKey, summary);
      return summary;
    }
    return rawOrError;
  }

  const promise = fetch(uri, { headers: { Accept: 'application/json' } })
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    })
    .then((json) => {
      RAW_MANIFEST_CACHE.set(uri, json);
      IN_FLIGHT.delete(uri);
      return { __raw: json };
    })
    .catch((err) => {
      IN_FLIGHT.delete(uri);
      const isHttp = /^HTTP \d+/.test(err?.message || '');
      const message = isHttp
        ? `Unable to load manifest (${err.message}).`
        : 'Unable to load manifest — the server may block browser access (CORS) or be unreachable.';
      return {
        uri,
        version: 'IIIF',
        label: uri,
        summary: message,
        fullSummary: message,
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
  const result = await promise;
  if (result?.__raw) {
    const summary = summarizeManifest(result.__raw, uri, lang);
    MANIFEST_CACHE.set(cacheKey, summary);
    return summary;
  }
  return result;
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
    return ['manifest', 'listen', 'lang', 'viewer', 'loading', 'hide-inspect', 'hide-copy', 'inspect-label', 'fields', 'metadata-fields', 'show-annotation-count', 'show-extensions', 'extensions', 'use-painting-thumbnail'];
  }

  static setTemplate(fn) {
    globalTemplate = fn;
  }

  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._data = null;
    this.template = null;
    this.labels = null;
    this._observer = null;
    this._onExternalSelect = this._onExternalSelect.bind(this);
  }

  connectedCallback() {
    const url = this.getAttribute('manifest');
    if (url) this._scheduleLoad(url);

    const listenEvent = this.getAttribute('listen');
    if (listenEvent) {
      window.addEventListener(listenEvent, this._onExternalSelect);
    }
  }

  disconnectedCallback() {
    this._disconnectObserver();
    const listenEvent = this.getAttribute('listen');
    if (listenEvent) {
      window.removeEventListener(listenEvent, this._onExternalSelect);
    }
  }

  _disconnectObserver() {
    if (this._observer) {
      this._observer.disconnect();
      this._observer = null;
    }
  }

  _scheduleLoad(url) {
    this._disconnectObserver();
    if (this.getAttribute('loading') === 'lazy' && typeof IntersectionObserver === 'function') {
      this._renderLoading();
      this._observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            this._disconnectObserver();
            this.load(url);
          }
        },
        { rootMargin: '200px' },
      );
      this._observer.observe(this);
      return;
    }
    this.load(url);
  }

  attributeChangedCallback(name, oldVal, newVal) {
    if (oldVal === newVal || !this.isConnected) return;
    if (name === 'manifest' && newVal) {
      this._scheduleLoad(newVal);
    } else if (name === 'lang') {
      const url = this.getAttribute('manifest');
      if (url) this.load(url);
      else if (this._data && !this._loading) this._renderData();
    } else if (typeof (this.template || globalTemplate) !== 'function') {
      if (name === 'hide-inspect' || name === 'hide-copy') {
        updateActionVisibility(this.shadowRoot, name === 'hide-inspect' ? '.select-btn' : '.copy-uri', newVal !== null);
      } else if (name === 'inspect-label') {
        const button = this.shadowRoot.querySelector('.select-btn');
        const ui = getUiLabels(this.getAttribute('lang'), this.labels);
        if (button) button.textContent = getInspectLabel(newVal, ui.inspect);
      } else if (['viewer', 'fields', 'metadata-fields', 'show-annotation-count', 'show-extensions', 'extensions', 'use-painting-thumbnail'].includes(name) && !this._loading) {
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
    const lang = this.getAttribute('lang') || 'en';
    this._data = await fetchManifestSummary(url, { lang });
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
    const ui = getUiLabels(this.getAttribute('lang'), this.labels);
    this.shadowRoot.innerHTML = `
      <style>
        :host { display: block; font-family: system-ui, -apple-system, sans-serif; }
        .skeleton-card { padding: 14px; border: 1px solid var(--iiif-border, #e4e4e7); border-radius: var(--iiif-radius, 0.5rem); background: var(--iiif-bg, #ffffff); }
        @media (prefers-color-scheme: dark) { :host(:not([theme="light"])) .skeleton-card { background: #18181b; border-color: #3f3f46; } }
        :host([theme="dark"]) .skeleton-card { background: #18181b; border-color: #3f3f46; }
        .sk { background: rgba(127, 127, 127, 0.22); border-radius: 4px; animation: iiif-pulse 1.4s ease-in-out infinite; }
        .sk-row { display: flex; justify-content: space-between; margin-bottom: 10px; }
        .sk-body { display: flex; gap: 12px; align-items: center; margin-bottom: 10px; }
        .sk-thumb { width: 56px; height: 56px; flex-shrink: 0; }
        .sk-lines { flex: 1; display: flex; flex-direction: column; gap: 6px; }
        @keyframes iiif-pulse { 0%, 100% { opacity: 0.45; } 50% { opacity: 0.9; } }
        .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; }
      </style>
      <div class="skeleton-card" role="status" aria-busy="true">
        <span class="sr-only">${this._esc(ui.loading)}</span>
        <div class="sk-row"><div class="sk" style="width: 52px; height: 16px;"></div><div class="sk" style="width: 78px; height: 14px;"></div></div>
        <div class="sk-body">
          <div class="sk sk-thumb"></div>
          <div class="sk-lines">
            <div class="sk" style="width: 75%; height: 16px;"></div>
            <div class="sk" style="width: 55%; height: 12px;"></div>
          </div>
        </div>
        <div class="sk" style="width: 100%; height: 12px; margin-bottom: 6px;"></div>
        <div class="sk" style="width: 82%; height: 12px;"></div>
      </div>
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

    const ui = getUiLabels(this.getAttribute('lang'), this.labels);
    const viewerUrl = !d.error ? buildViewerUrl(this.getAttribute('viewer'), d.uri) : null;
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
        button, .action-link { font-size: 11px; padding: 3px 8px; border-radius: 4px; border: 1px solid var(--iiif-border); background: transparent; color: inherit; cursor: pointer; text-decoration: none; display: inline-flex; align-items: center; }
        button:hover, .action-link:hover { background: var(--iiif-surface); }
        .error-link { display: inline-block; margin-top: 4px; font-size: 11px; color: var(--iiif-accent); text-underline-offset: 2px; }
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
          ${show('canvas-count') ? `<span part="canvases" class="canvases">${d.canvasCount} ${this._esc(ui.canvases)}</span>` : ''}
        </div>` : ''}
        ${show('label') || (show('thumbnail') && thumbnail) ? `<div class="body">
          ${show('thumbnail') && thumbnail ? `<button type="button" class="thumb-button" data-open-lightbox aria-label="View larger thumbnail"><img part="thumb" class="thumb" src="${this._esc(thumbnail)}" alt=""></button>` : ''}
          ${show('label') ? `<div>
            <div part="title" class="title">${this._esc(d.label)}</div>
          </div>` : ''}
        </div>` : ''}
        ${(show('summary') || d.error) && d.summary ? `<p part="summary" class="summary">${this._esc(d.summary)}</p>` : ''}
        ${d.error && /^https?:\/\//i.test(d.uri || '') ? `<a class="error-link" href="${this._esc(d.uri)}" target="_blank" rel="noopener noreferrer">${this._esc(ui.openManifest)} ↗</a>` : ''}
        ${(show('summary') || d.error) && d.fullSummary && d.fullSummary !== d.summary ? `<button type="button" class="summary-toggle" aria-expanded="false">${this._esc(ui.readMore)}</button>` : ''}
        ${show('annotation-count') && this.hasAttribute('show-annotation-count') && d.annotationCount != null ? `<div part="annotation-count" class="extra-info">${this._esc(ui.embeddedAnnotations)}: ${d.annotationCount}</div>` : ''}
        ${show('extensions') && this.hasAttribute('show-extensions') && !d.error ? `<div part="extensions" class="extra-info">${this._esc(ui.extensions)}: ${extensions.length ? extensions.map(({ value, label }) => `<span title="${this._esc(value)}">${this._esc(label)}</span>`).join(', ') : this._esc(ui.noneDeclared)}</div>` : ''}
        ${
          show('metadata') && metadata?.length
            ? `<div part="meta" class="meta">${metadata
                .map((m) => `<div><span>${this._esc(m.label)}</span><strong>${this._esc(m.value)}</strong></div>`)
                .join('')}</div>`
            : ''
        }
        <div class="footer">
          ${show('rights') ? `<span part="rights" class="rights" title="${this._esc(d.rights)}">${this._esc(ui.rights)}: ${this._esc(d.rightsLabel || d.rights)}</span>` : ''}
          <div class="btns">
            ${viewerUrl ? `<a class="action-link viewer-link" href="${this._esc(viewerUrl)}" target="_blank" rel="noopener noreferrer">${this._esc(ui.openInViewer)} ↗</a>` : ''}
            <button type="button" class="copy-uri" data-uri="${this._esc(d.uri)}"${this.hasAttribute('hide-copy') ? ' hidden style="display: none"' : ''}>${this._esc(ui.copyUri)}</button>
            <button type="button" class="select-btn"${this.hasAttribute('hide-inspect') ? ' hidden style="display: none"' : ''}>${this._esc(getInspectLabel(this.getAttribute('inspect-label'), ui.inspect))}</button>
          </div>
        </div>
      </div>
      ${show('thumbnail') && thumbnail ? `<dialog class="lightbox" aria-label="Larger manifest thumbnail">
        <button type="button" class="lightbox-close" data-close-lightbox aria-label="${this._esc(ui.close)}">${this._esc(ui.close)}</button>
        <img class="lightbox-image" src="${this._esc(thumbnail)}" alt="${this._esc(d.label)}">
      </dialog>` : ''}
    `;

    this.shadowRoot.querySelector('.summary-toggle')?.addEventListener('click', (event) => {
      const button = event.currentTarget;
      const expanded = button.getAttribute('aria-expanded') === 'true';
      this.shadowRoot.querySelector('.summary').textContent = expanded ? d.summary : d.fullSummary;
      button.setAttribute('aria-expanded', String(!expanded));
      button.textContent = expanded ? ui.readMore : ui.readLess;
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
        btn.textContent = ui.copied;
        setTimeout(() => {
          btn.textContent = ui.copyUri;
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
    return ['manifest', 'card-class', 'lang', 'viewer', 'loading', 'hide-inspect', 'hide-copy', 'inspect-label', 'fields', 'metadata-fields', 'show-annotation-count', 'show-extensions', 'extensions', 'use-painting-thumbnail'];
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
    this.labels = null;
    this._observer = null;
    this._onExternalSelect = this._onExternalSelect.bind(this);
  }

  connectedCallback() {
    if (this._initialized) return;
    this._initialized = true;
    const url = this.getAttribute('manifest');
    if (url) this._scheduleLoad(url);

    const listenEvent = this.getAttribute('listen');
    if (listenEvent) {
      window.addEventListener(listenEvent, this._onExternalSelect);
    }
  }

  disconnectedCallback() {
    this._disconnectObserver();
    const listenEvent = this.getAttribute('listen');
    if (listenEvent) {
      window.removeEventListener(listenEvent, this._onExternalSelect);
    }
  }

  _disconnectObserver() {
    if (this._observer) {
      this._observer.disconnect();
      this._observer = null;
    }
  }

  _scheduleLoad(url) {
    this._disconnectObserver();
    if (this.getAttribute('loading') === 'lazy' && typeof IntersectionObserver === 'function') {
      this._renderLoading();
      this._observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            this._disconnectObserver();
            this.load(url);
          }
        },
        { rootMargin: '200px' },
      );
      this._observer.observe(this);
      return;
    }
    this.load(url);
  }

  attributeChangedCallback(name, oldVal, newVal) {
    if (oldVal === newVal) return;
    if (name === 'manifest' && newVal) {
      if (this.isConnected) this._scheduleLoad(newVal);
    } else if (name === 'lang') {
      const url = this.getAttribute('manifest');
      if (url && this.isConnected) this.load(url);
      else if (this._data && !this._loading) this._renderData();
    } else if (name === 'hide-inspect' || name === 'hide-copy') {
      updateActionVisibility(this, name === 'hide-inspect' ? '[data-iiif-select]' : '[data-iiif-copy]', newVal !== null);
    } else if (name === 'inspect-label') {
      const button = this.querySelector('[data-iiif-select]');
      const ui = getUiLabels(this.getAttribute('lang'), this.labels);
      if (button) button.textContent = getInspectLabel(newVal, ui.inspect);
    } else if (['card-class', 'viewer', 'fields', 'metadata-fields', 'show-annotation-count', 'show-extensions', 'extensions', 'use-painting-thumbnail'].includes(name) && !this._loading) {
      this._renderData();
    }
  }

  _onExternalSelect(e) {
    if (e.detail?.manifest) {
      this.setAttribute('manifest', e.detail.manifest);
      this.load(e.detail.manifest);
    }
  }

  _renderLoading() {
    const c = IiifManifestSummaryTailwind.classes;
    const ui = getUiLabels(this.getAttribute('lang'), this.labels);
    this.innerHTML = `
      <div class="${c.card} animate-pulse space-y-3" role="status" aria-busy="true">
        <span class="sr-only">${this._esc(ui.loading)}</span>
        <div class="flex items-center justify-between">
          <div class="h-4 w-14 rounded bg-zinc-200 dark:bg-zinc-800"></div>
          <div class="h-3 w-20 rounded bg-zinc-200 dark:bg-zinc-800"></div>
        </div>
        <div class="flex items-center gap-3">
          <div class="h-14 w-14 shrink-0 rounded bg-zinc-200 dark:bg-zinc-800"></div>
          <div class="flex-1 space-y-2">
            <div class="h-4 w-3/4 rounded bg-zinc-200 dark:bg-zinc-800"></div>
            <div class="h-3 w-1/2 rounded bg-zinc-200 dark:bg-zinc-800"></div>
          </div>
        </div>
        <div class="space-y-1.5">
          <div class="h-3 w-full rounded bg-zinc-200 dark:bg-zinc-800"></div>
          <div class="h-3 w-5/6 rounded bg-zinc-200 dark:bg-zinc-800"></div>
        </div>
      </div>
    `;
  }

  async load(url) {
    this._loading = true;
    this._renderLoading();
    const lang = this.getAttribute('lang') || 'en';
    this._data = await fetchManifestSummary(url, { lang });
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
    const ui = getUiLabels(this.getAttribute('lang'), this.labels);
    const viewerUrl = !d.error ? buildViewerUrl(this.getAttribute('viewer'), d.uri) : null;
    const { fields, metadata, extensions } = getCardOptions(this, d);
    const show = (field) => fields.has(field);
    const thumbnail = d.thumbnail || (this.hasAttribute('use-painting-thumbnail') && d.paintingThumbnail);
    const cardClass = `${c.card} ${this.getAttribute('card-class') || ''}`.trim();

    this.innerHTML = `
      <div class="${cardClass}">
        ${show('version') || show('canvas-count') ? `<div class="flex items-center justify-between gap-2 mb-2">
          ${show('version') ? `<span class="inline-flex items-center rounded bg-sky-700 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">${this._esc(d.version)}</span>` : ''}
          ${show('canvas-count') ? `<span class="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">${d.canvasCount} ${this._esc(ui.canvases)}</span>` : ''}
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
        ${d.error && /^https?:\/\//i.test(d.uri || '') ? `<a href="${this._esc(d.uri)}" target="_blank" rel="noopener noreferrer" class="mt-1.5 inline-block text-xs font-medium text-sky-700 dark:text-sky-400 underline">${this._esc(ui.openManifest)} ↗</a>` : ''}
        ${(show('summary') || d.error) && d.fullSummary && d.fullSummary !== d.summary ? `<button type="button" data-iiif-summary-toggle aria-expanded="false" class="${c.btn} mt-1">${this._esc(ui.readMore)}</button>` : ''}
        ${show('annotation-count') && this.hasAttribute('show-annotation-count') && d.annotationCount != null ? `<div class="mt-2 break-words text-xs">${this._esc(ui.embeddedAnnotations)}: ${d.annotationCount}</div>` : ''}
        ${show('extensions') && this.hasAttribute('show-extensions') && !d.error ? `<div class="mt-2 break-words text-xs">${this._esc(ui.extensions)}: ${extensions.length ? extensions.map(({ value, label }) => `<span title="${this._esc(value)}">${this._esc(label)}</span>`).join(', ') : this._esc(ui.noneDeclared)}</div>` : ''}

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
          ${show('rights') ? `<span class="inline-block max-w-full break-words rounded border border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.5 font-medium text-zinc-800 dark:text-zinc-200" title="${this._esc(d.rights)}">${this._esc(ui.rights)}: ${this._esc(d.rightsLabel || d.rights)}</span>` : ''}
          <div class="flex items-center gap-1.5">
            ${viewerUrl ? `<a href="${this._esc(viewerUrl)}" target="_blank" rel="noopener noreferrer" data-iiif-viewer class="${c.btn} inline-flex items-center">${this._esc(ui.openInViewer)} ↗</a>` : ''}
            <button type="button" data-iiif-copy data-uri="${this._esc(d.uri)}" class="${c.btn}"${this.hasAttribute('hide-copy') ? ' hidden style="display: none"' : ''}>${this._esc(ui.copyUri)}</button>
            <button type="button" data-iiif-select class="${c.btn}"${this.hasAttribute('hide-inspect') ? ' hidden style="display: none"' : ''}>${this._esc(getInspectLabel(this.getAttribute('inspect-label'), ui.inspect))}</button>
          </div>
        </div>
      </div>
      ${show('thumbnail') && thumbnail ? `<dialog data-iiif-lightbox aria-label="Larger manifest thumbnail" class="w-[min(90vw,900px)] max-h-[90vh] rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-3 text-zinc-900 dark:text-zinc-100 backdrop:bg-black/75">
        <button type="button" data-close-lightbox aria-label="${this._esc(ui.close)}" class="${c.btn} float-right mb-2">${this._esc(ui.close)}</button>
        <img src="${this._esc(thumbnail)}" alt="${this._esc(d.label)}" class="block h-auto max-h-[calc(90vh-52px)] w-full object-contain">
      </dialog>` : ''}
    `;

    this.querySelector('[data-iiif-summary-toggle]')?.addEventListener('click', (event) => {
      const button = event.currentTarget;
      const expanded = button.getAttribute('aria-expanded') === 'true';
      button.previousElementSibling.textContent = expanded ? d.summary : d.fullSummary;
      button.setAttribute('aria-expanded', String(!expanded));
      button.textContent = expanded ? ui.readMore : ui.readLess;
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
        btn.textContent = ui.copied;
        setTimeout(() => {
          btn.textContent = ui.copyUri;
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

const PASSTHROUGH_ATTRS = [
  'theme',
  'lang',
  'loading',
  'viewer',
  'card-class',
  'hide-inspect',
  'hide-copy',
  'inspect-label',
  'fields',
  'metadata-fields',
  'show-annotation-count',
  'show-extensions',
  'extensions',
  'use-painting-thumbnail',
];

class IiifManifestList extends HTMLElement {
  static get observedAttributes() {
    return ['manifests', 'collection', 'variant', ...PASSTHROUGH_ATTRS];
  }

  connectedCallback() {
    this._render();
  }

  attributeChangedCallback(name, oldVal, newVal) {
    if (oldVal === newVal || !this.isConnected) return;
    this._render();
  }

  async _render() {
    const collectionUrl = (this.getAttribute('collection') || '').trim();
    const rawManifests = (this.getAttribute('manifests') || '').trim();
    let urls = rawManifests
      ? rawManifests.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean)
      : [];

    if (collectionUrl) {
      try {
        const fromCollection = await fetchCollectionManifests(collectionUrl);
        urls = [...new Set([...urls, ...fromCollection])];
      } catch {
        this.innerHTML = `<p role="alert">Unable to load IIIF collection: ${collectionUrl.replace(/</g, '&lt;')}</p>`;
        return;
      }
    }

    const tag = this.getAttribute('variant') === 'tailwind'
      ? 'iiif-manifest-summary-tw'
      : 'iiif-manifest-summary';

    const grid = document.createElement('div');
    grid.style.display = 'grid';
    grid.style.gridTemplateColumns = 'repeat(auto-fill, minmax(280px, 1fr))';
    grid.style.gap = '1rem';

    for (const url of urls) {
      const card = document.createElement(tag);
      for (const attr of PASSTHROUGH_ATTRS) {
        if (this.hasAttribute(attr)) {
          card.setAttribute(attr, this.getAttribute(attr) ?? '');
        }
      }
      card.setAttribute('manifest', url);
      grid.appendChild(card);
    }

    this.innerHTML = '';
    this.appendChild(grid);
  }
}

if (!customElements.get('iiif-manifest-list')) {
  customElements.define('iiif-manifest-list', IiifManifestList);
}

window.IiifManifestSummaryLib = {
    summarizeManifest,
    seedManifest,
    clearManifestCache,
    fetchManifestSummary,
    extractCollectionManifests,
    fetchCollectionManifests,
    buildViewerUrl,
    getUiLabels,
    UI_LABELS,
    emitManifestSelect,
    copyTextToClipboard,
    IiifManifestSummary,
    IiifManifestSummaryTailwind,
    IiifManifestList
  };
})();
