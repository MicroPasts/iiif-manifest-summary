export const ALL_CARD_FIELDS = [
  'version',
  'canvas-count',
  'annotation-count',
  'extensions',
  'thumbnail',
  'label',
  'summary',
  'metadata',
  'rights',
];

export const SEEDED_MANIFESTS = {
  'https://example.org/iiif/antiquarian-topography/manifest.json': {
    '@context': [
      'http://iiif.io/api/extension/navplace/context.json',
      'http://iiif.io/api/presentation/3/context.json',
    ],
    id: 'https://example.org/iiif/antiquarian-topography/manifest.json',
    type: 'Manifest',
    label: {
      en: ['Antiquarian Topography of Hertfordshire (1728)'],
      cy: ['Topograffeg Hynafiaethol Swydd Hertford (1728)'],
      fr: ['Topographie antiquaire du Hertfordshire (1728)'],
    },
    summary: {
      en: [
        'Illustrated parish notes, Roman roads, earthwork observations, and field sketches compiled across Hertfordshire during the early eighteenth century. Includes measured plans of Romano-British sites, marginalia on coin finds, and architectural drawings of medieval churches.',
      ],
      cy: [
        'Nodiadau plwyf darluniadol, ffyrdd Rhufeinig, arsylwadau gwrthgloddiau a brasluniau maes a gasglwyd ledled Swydd Hertford yn y ddeunawfed ganrif gynnar.',
      ],
      fr: [
        'Notes paroissiales illustrées, voies romaines, observations de terrassements et croquis de terrain compilés dans le Hertfordshire au début du XVIIIe siècle.',
      ],
    },
    rights: 'http://creativecommons.org/licenses/by/4.0/',
    metadata: [
      { label: { en: ['Repository'] }, value: { en: ['County Archive'] } },
      { label: { en: ['Shelfmark'] }, value: { en: ['MS TOPO 14'] } },
      { label: { en: ['Date'] }, value: { en: ['1728'] } },
      { label: { en: ['Creator'] }, value: { en: ['John Chauncy'] } },
      { label: { en: ['Language'] }, value: { en: ['English, Latin'] } },
      { label: { en: ['Provenance'] }, value: { en: ['Bequeathed 1894'] } },
    ],
    items: [
      {
        id: 'https://example.org/iiif/antiquarian-topography/canvas/1',
        type: 'Canvas',
        items: [
          {
            id: 'https://example.org/iiif/antiquarian-topography/page/1',
            type: 'AnnotationPage',
            items: [
              {
                id: 'https://example.org/iiif/antiquarian-topography/anno/1',
                type: 'Annotation',
                motivation: 'painting',
                body: {
                  id: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 200'%3E%3Crect width='200' height='200' fill='%23e0f2fe'/%3E%3Crect x='20' y='20' width='160' height='160' rx='10' fill='%230284c7' opacity='0.18' stroke='%230284c7' stroke-width='4'/%3E%3Ctext x='100' y='96' text-anchor='middle' font-family='sans-serif' font-size='18' font-weight='bold' fill='%230369a1'%3EIIIF Canvas 1%3C/text%3E%3Ctext x='100' y='122' text-anchor='middle' font-family='sans-serif' font-size='12' fill='%230369a1'%3EPainting Image%3C/text%3E%3C/svg%3E",
                  type: 'Image',
                },
              },
              {
                id: 'https://example.org/iiif/antiquarian-topography/anno/2',
                type: 'Annotation',
                motivation: 'tagging',
                body: { type: 'TextualBody', value: 'Roman road' },
              },
            ],
          },
        ],
      },
      { id: 'https://example.org/iiif/antiquarian-topography/canvas/2', type: 'Canvas' },
      { id: 'https://example.org/iiif/antiquarian-topography/canvas/3', type: 'Canvas' },
    ],
  },
  'https://example.org/iiif/hadrian-denarius/manifest.json': {
    '@context': 'http://iiif.io/api/presentation/2/context.json',
    '@id': 'https://example.org/iiif/hadrian-denarius/manifest.json',
    '@type': 'sc:Manifest',
    label: 'Silver Denarius of Hadrian (RIC II.3 412)',
    description: 'Obverse and reverse multi-angle capture of a Roman imperial silver denarius struck in Rome.',
    license: 'https://creativecommons.org/publicdomain/mark/1.0/',
    metadata: [
      { label: 'Mint', value: 'Rome' },
      { label: 'Metal', value: 'Silver' },
      { label: 'Date', value: '119–122 CE' },
      { label: 'Denomination', value: 'Denarius' },
      { label: 'Weight', value: '3.24 g' },
    ],
    sequences: [{ canvases: [{ '@id': 'c1' }, { '@id': 'c2' }] }],
  },
};

export const PLAYGROUND_PRESETS = [
  {
    id: 'seeded-v3',
    label: 'Sample IIIF v3 (Offline-safe, navPlace + annotations)',
    manifest: 'https://example.org/iiif/antiquarian-topography/manifest.json',
  },
  {
    id: 'seeded-v2',
    label: 'Sample IIIF v2 (Offline-safe, Roman coin)',
    manifest: 'https://example.org/iiif/hadrian-denarius/manifest.json',
  },
  {
    id: 'getty-v3',
    label: 'Getty Museum IIIF v3 Manifest (Live)',
    manifest: 'https://media.getty.edu/iiif/manifest/3/894335b9-570a-4c70-a8d5-97b71f783333',
  },
  {
    id: 'cookbook-geo',
    label: 'IIIF Cookbook: Geographic Extension (Live)',
    manifest: 'https://iiif.io/api/cookbook/recipe/0154-geo-extension/manifest.json',
  },
  {
    id: 'cookbook-tagging',
    label: 'IIIF Cookbook: Tagging Annotation (Live)',
    manifest: 'https://iiif.io/api/cookbook/recipe/0021-tagging/manifest.json',
  },
];

export const DEFAULT_PLAYGROUND_STATE = {
  variant: 'shadow', // 'shadow' | 'tailwind'
  manifest: PLAYGROUND_PRESETS[0].manifest,
  lang: 'en', // 'en' | 'cy' | 'fr'
  viewer: '', // '' | 'mirador' | 'uv' | 'theseus' | 'clover'
  lazy: false,
  theme: 'auto', // 'auto' | 'light' | 'dark' (shadow only)
  cardClass: '', // tailwind only
  hideInspect: false,
  inspectLabel: 'Inspect',
  hideCopy: false,
  showAnnotationCount: true,
  showExtensions: true,
  extensions: '',
  usePaintingThumbnail: true,
  fields: [...ALL_CARD_FIELDS],
  metadataFields: '',
  accentColor: '',
  radius: '',
};

export function escapeAttr(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function normalizePlaygroundState(input = {}) {
  const variant = input.variant === 'tailwind' ? 'tailwind' : 'shadow';
  const theme = ['auto', 'light', 'dark'].includes(input.theme) ? input.theme : 'auto';
  const fields = Array.isArray(input.fields)
    ? input.fields.filter((f) => ALL_CARD_FIELDS.includes(f))
    : [...ALL_CARD_FIELDS];

  return {
    variant,
    manifest: typeof input.manifest === 'string' && input.manifest.trim()
      ? input.manifest.trim()
      : DEFAULT_PLAYGROUND_STATE.manifest,
    lang: typeof input.lang === 'string' && input.lang.trim() ? input.lang.trim().toLowerCase() : 'en',
    viewer: typeof input.viewer === 'string' ? input.viewer.trim() : '',
    lazy: Boolean(input.lazy),
    theme,
    cardClass: typeof input.cardClass === 'string' ? input.cardClass.trim() : '',
    hideInspect: Boolean(input.hideInspect),
    inspectLabel: typeof input.inspectLabel === 'string' ? input.inspectLabel : 'Inspect',
    hideCopy: Boolean(input.hideCopy),
    showAnnotationCount: Boolean(input.showAnnotationCount),
    showExtensions: Boolean(input.showExtensions),
    extensions: typeof input.extensions === 'string' ? input.extensions.trim() : '',
    usePaintingThumbnail: Boolean(input.usePaintingThumbnail),
    fields,
    metadataFields: typeof input.metadataFields === 'string' ? input.metadataFields.trim() : '',
    accentColor: typeof input.accentColor === 'string' ? input.accentColor.trim() : '',
    radius: typeof input.radius === 'string' ? input.radius.trim() : '',
  };
}

export function areAllFieldsSelected(fields) {
  return (
    Array.isArray(fields) &&
    fields.length === ALL_CARD_FIELDS.length &&
    ALL_CARD_FIELDS.every((f) => fields.includes(f))
  );
}

/**
 * Generates an idiomatic HTML snippet representing the current configuration.
 */
export function buildHtmlSnippet(rawState) {
  const state = normalizePlaygroundState(rawState);
  const tag = state.variant === 'tailwind' ? 'iiif-manifest-summary-tw' : 'iiif-manifest-summary';
  const attrs = [`manifest="${escapeAttr(state.manifest)}"`];

  if (state.lang && state.lang !== 'en') {
    attrs.push(`lang="${escapeAttr(state.lang)}"`);
  }
  if (state.viewer) {
    attrs.push(`viewer="${escapeAttr(state.viewer)}"`);
  }
  if (state.lazy) {
    attrs.push('loading="lazy"');
  }
  if (state.variant === 'shadow' && state.theme !== 'auto') {
    attrs.push(`theme="${escapeAttr(state.theme)}"`);
  }
  if (state.variant === 'tailwind' && state.cardClass) {
    attrs.push(`card-class="${escapeAttr(state.cardClass)}"`);
  }
  if (state.hideInspect) {
    attrs.push('hide-inspect');
  } else if (state.inspectLabel.trim() && state.inspectLabel.trim() !== 'Inspect') {
    attrs.push(`inspect-label="${escapeAttr(state.inspectLabel.trim())}"`);
  }
  if (state.hideCopy) {
    attrs.push('hide-copy');
  }
  if (!areAllFieldsSelected(state.fields)) {
    attrs.push(`fields="${escapeAttr(state.fields.join(', '))}"`);
  }
  if (state.metadataFields) {
    attrs.push(`metadata-fields="${escapeAttr(state.metadataFields)}"`);
  }
  if (state.showAnnotationCount) {
    attrs.push('show-annotation-count');
  }
  if (state.showExtensions) {
    attrs.push('show-extensions');
  }
  if (state.extensions) {
    attrs.push(`extensions="${escapeAttr(state.extensions)}"`);
  }
  if (state.usePaintingThumbnail) {
    attrs.push('use-painting-thumbnail');
  }

  return `<${tag}\n  ${attrs.join('\n  ')}\n></${tag}>`;
}

/**
 * Generates an optional CSS custom properties snippet for the Shadow DOM variant.
 */
export function buildCssSnippet(rawState) {
  const state = normalizePlaygroundState(rawState);
  if (state.variant !== 'shadow') return '';
  const rules = [];
  if (state.accentColor) rules.push(`  --iiif-accent: ${state.accentColor};`);
  if (state.radius) rules.push(`  --iiif-radius: ${state.radius};`);
  if (rules.length === 0) return '';
  return `<style>\niiif-manifest-summary {\n${rules.join('\n')}\n}\n</style>`;
}

/**
 * Generates copy-paste starter snippets for HTML/CDN, React, Vue, or WordPress.
 */
export function buildStarterSnippet(rawState, framework = 'html') {
  const state = normalizePlaygroundState(rawState);
  const html = buildHtmlSnippet(state);
  const css = buildCssSnippet(state);
  const combined = css ? `${css}\n\n${html}` : html;

  if (framework === 'cdn') {
    return `<script src="https://cdn.jsdelivr.net/npm/@micropasts/iiif-manifest-summary/dist/iiif-manifest-summary.iife.js"></script>\n\n${combined}`;
  }
  if (framework === 'react') {
    const jsxTag = html.replace(/\n  /g, '\n      ');
    return `import '@micropasts/iiif-manifest-summary';\n\nexport function ManifestCard() {\n  return (\n    ${jsxTag}\n  );\n}`;
  }
  if (framework === 'vue') {
    return `<script setup>\nimport '@micropasts/iiif-manifest-summary';\n</script>\n\n<template>\n  ${html.replace(/\n/g, '\n  ')}\n</template>`;
  }
  if (framework === 'wordpress') {
    return `<!-- Paste into a WordPress Custom HTML block -->\n<script type="module" src="https://cdn.jsdelivr.net/npm/@micropasts/iiif-manifest-summary/dist/iiif-manifest-summary.esm.js"></script>\n${combined}`;
  }
  return combined;
}

/**
 * Analyzes a normalized manifest summary for the playground Manifest Checker.
 */
export function analyzeManifestSummary(summary) {
  if (!summary) {
    return { facts: [], warnings: ['No manifest loaded yet.'] };
  }
  const thumbnailSource = summary.thumbnail
    ? 'Declared thumbnail'
    : summary.paintingThumbnail
      ? 'Painting image fallback'
      : 'None';

  const facts = [
    { label: 'IIIF Version', value: summary.version || 'Unknown' },
    { label: 'Canvases', value: String(summary.canvasCount ?? 0) },
    { label: 'Thumbnail', value: thumbnailSource },
    { label: 'Rights', value: summary.rightsLabel || summary.rights || 'Not specified' },
    { label: 'Embedded Annotations', value: summary.annotationCount == null ? '—' : String(summary.annotationCount) },
    { label: 'Extensions', value: summary.extensions?.length ? summary.extensions.join(', ') : 'None' },
    { label: 'Metadata Fields', value: String(summary.allMetadata?.length ?? summary.metadata?.length ?? 0) },
  ];

  const warnings = [];
  if (summary.error) {
    warnings.push(summary.summary || 'Manifest failed to load.');
  } else {
    if (!summary.thumbnail && !summary.paintingThumbnail) {
      warnings.push('No thumbnail or painting image found — cards will render without a preview image.');
    } else if (!summary.thumbnail && summary.paintingThumbnail) {
      warnings.push('No explicit manifest thumbnail; enable use-painting-thumbnail to display the first canvas image.');
    }
    if (!summary.rights || summary.rights === 'Not specified') {
      warnings.push('No rights or license URI declared in the manifest.');
    }
    if (!summary.fullSummary) {
      warnings.push('No summary or description text found.');
    }
    if (!summary.allMetadata?.length) {
      warnings.push('No descriptive metadata entries found.');
    }
  }
  return { facts, warnings };
}

/**
 * Applies the configuration state to a live component element.
 */
export function applyConfigToElement(element, rawState) {
  const state = normalizePlaygroundState(rawState);

  const setOrRemove = (name, value) => {
    if (value !== null && value !== undefined && value !== '') {
      element.setAttribute(name, String(value));
    } else {
      element.removeAttribute(name);
    }
  };

  const toggleBool = (name, enabled) => {
    if (enabled) element.setAttribute(name, '');
    else element.removeAttribute(name);
  };

  setOrRemove('lang', state.lang && state.lang !== 'en' ? state.lang : null);
  setOrRemove('viewer', state.viewer || null);
  setOrRemove('loading', state.lazy ? 'lazy' : null);

  if (state.variant === 'shadow') {
    setOrRemove('theme', state.theme === 'auto' ? null : state.theme);
    element.removeAttribute('card-class');
    if (element.style && typeof element.style.setProperty === 'function') {
      if (state.accentColor) element.style.setProperty('--iiif-accent', state.accentColor);
      else element.style.removeProperty('--iiif-accent');
      if (state.radius) element.style.setProperty('--iiif-radius', state.radius);
      else element.style.removeProperty('--iiif-radius');
    }
  } else {
    element.removeAttribute('theme');
    setOrRemove('card-class', state.cardClass || null);
  }

  toggleBool('hide-inspect', state.hideInspect);
  setOrRemove(
    'inspect-label',
    state.inspectLabel.trim() && state.inspectLabel.trim() !== 'Inspect'
      ? state.inspectLabel.trim()
      : null,
  );
  toggleBool('hide-copy', state.hideCopy);

  if (areAllFieldsSelected(state.fields)) {
    element.removeAttribute('fields');
  } else {
    element.setAttribute('fields', state.fields.join(', '));
  }

  setOrRemove('metadata-fields', state.metadataFields || null);
  toggleBool('show-annotation-count', state.showAnnotationCount);
  toggleBool('show-extensions', state.showExtensions);
  setOrRemove('extensions', state.extensions || null);
  toggleBool('use-painting-thumbnail', state.usePaintingThumbnail);

  if (element.getAttribute('manifest') !== state.manifest) {
    element.setAttribute('manifest', state.manifest);
  }
}

/**
 * Serializes non-default playground state into URL search parameters.
 */
export function serializeStateToQuery(rawState) {
  const state = normalizePlaygroundState(rawState);
  const params = new URLSearchParams();

  if (state.variant !== DEFAULT_PLAYGROUND_STATE.variant) params.set('variant', state.variant);
  if (state.manifest !== DEFAULT_PLAYGROUND_STATE.manifest) params.set('manifest', state.manifest);
  if (state.lang !== 'en') params.set('lang', state.lang);
  if (state.viewer) params.set('viewer', state.viewer);
  if (state.lazy) params.set('lazy', '1');
  if (state.theme !== DEFAULT_PLAYGROUND_STATE.theme) params.set('theme', state.theme);
  if (state.cardClass) params.set('cardClass', state.cardClass);
  if (state.hideInspect) params.set('hideInspect', '1');
  if (state.inspectLabel.trim() && state.inspectLabel.trim() !== 'Inspect') {
    params.set('inspectLabel', state.inspectLabel.trim());
  }
  if (state.hideCopy) params.set('hideCopy', '1');
  if (!state.showAnnotationCount) params.set('showAnnotationCount', '0');
  if (!state.showExtensions) params.set('showExtensions', '0');
  if (state.extensions) params.set('extensions', state.extensions);
  if (!state.usePaintingThumbnail) params.set('usePaintingThumbnail', '0');
  if (!areAllFieldsSelected(state.fields)) params.set('fields', state.fields.join(','));
  if (state.metadataFields) params.set('metadataFields', state.metadataFields);
  if (state.accentColor) params.set('accent', state.accentColor);
  if (state.radius) params.set('radius', state.radius);

  const str = params.toString();
  return str ? `?${str}` : '';
}

/**
 * Parses URL search parameters back into a normalized playground state.
 */
export function parseStateFromQuery(search = '') {
  const params = new URLSearchParams(search);
  const input = { ...DEFAULT_PLAYGROUND_STATE };

  if (params.has('variant')) input.variant = params.get('variant');
  if (params.has('manifest')) input.manifest = params.get('manifest');
  if (params.has('lang')) input.lang = params.get('lang');
  if (params.has('viewer')) input.viewer = params.get('viewer');
  if (params.has('lazy')) input.lazy = params.get('lazy') === '1';
  if (params.has('theme')) input.theme = params.get('theme');
  if (params.has('cardClass')) input.cardClass = params.get('cardClass');
  if (params.has('hideInspect')) input.hideInspect = params.get('hideInspect') === '1';
  if (params.has('inspectLabel')) input.inspectLabel = params.get('inspectLabel');
  if (params.has('hideCopy')) input.hideCopy = params.get('hideCopy') === '1';
  if (params.has('showAnnotationCount')) {
    input.showAnnotationCount = params.get('showAnnotationCount') !== '0';
  }
  if (params.has('showExtensions')) {
    input.showExtensions = params.get('showExtensions') !== '0';
  }
  if (params.has('extensions')) input.extensions = params.get('extensions');
  if (params.has('usePaintingThumbnail')) {
    input.usePaintingThumbnail = params.get('usePaintingThumbnail') !== '0';
  }
  if (params.has('fields')) {
    const raw = params.get('fields') || '';
    input.fields = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (params.has('metadataFields')) input.metadataFields = params.get('metadataFields');
  if (params.has('accent')) input.accentColor = params.get('accent');
  if (params.has('radius')) input.radius = params.get('radius');

  return normalizePlaygroundState(input);
}
