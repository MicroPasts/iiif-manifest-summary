import {
  fetchManifestSummary,
  emitManifestSelect,
  copyTextToClipboard,
  getCardOptions,
  updateActionVisibility,
  getInspectLabel,
  getUiLabels,
  buildViewerUrl,
} from './core.js';

let globalTemplate = null;

export class IiifManifestSummary extends HTMLElement {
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