const MANIFEST_CACHE = new Map();
const RAW_MANIFEST_CACHE = new Map();
const IN_FLIGHT = new Map();

export const UI_LABELS = {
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

export function getUiLabels(lang = 'en', overrides = null) {
  const baseLang = String(lang || 'en').trim().toLowerCase().split('-')[0];
  const base = UI_LABELS[baseLang] || UI_LABELS.en;
  return overrides && typeof overrides === 'object' ? { ...base, ...overrides } : { ...base };
}

export const VIEWER_TEMPLATES = {
  mirador: 'https://projectmirador.org/embed/?iiif-content={manifest}',
  uv: 'https://uv-v4.netlify.app/#?manifest={manifest}',
  theseus: 'https://theseusviewer.org/?iiif-content={manifest}',
  clover: 'https://samvera-labs.github.io/clover-iiif/docs/viewer/demo?iiif-content={manifest}',
};

export function buildViewerUrl(viewer, manifestUri) {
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

export function extractCollectionManifests(collection) {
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

export async function fetchCollectionManifests(uri) {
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

export function stripHtml(value) {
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

export function formatRightsLabel(rights) {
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

export function getCardOptions(element, data) {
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

export function updateActionVisibility(root, selector, hidden) {
  const button = root.querySelector(selector);
  if (button) {
    button.hidden = hidden;
    button.style.display = hidden ? 'none' : '';
  }
}

export function getInspectLabel(value, fallback = 'Inspect') {
  return value?.trim() || fallback;
}

/**
 * Normalize a raw IIIF v2 or v3 manifest JSON object into a compact summary.
 */
export function summarizeManifest(manifest, manifestUri = '', preferredLang = 'en') {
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

export function seedManifest(uri, manifestJson) {
  RAW_MANIFEST_CACHE.set(uri, manifestJson);
  MANIFEST_CACHE.set(`${uri}::en`, summarizeManifest(manifestJson, uri, 'en'));
}

export function clearManifestCache() {
  MANIFEST_CACHE.clear();
  RAW_MANIFEST_CACHE.clear();
}

export async function fetchManifestSummary(uri, options = {}) {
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

export function emitManifestSelect(target, data) {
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

export async function copyTextToClipboard(text) {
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