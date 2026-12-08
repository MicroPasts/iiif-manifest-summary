import { fetchCollectionManifests } from './core.js';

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

export class IiifManifestList extends HTMLElement {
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
