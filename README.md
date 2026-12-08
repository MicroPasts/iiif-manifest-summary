# IIIF Manifest Summary Card

Zero-dependency JavaScript web components for displaying compact summaries of IIIF Presentation API v2 and v3 manifests. Show the manifest title, summary, rights/license, thumbnail, canvas count, and up to four metadata fields without loading a heavy IIIF viewer. Optionally show embedded annotation counts and declared extension contexts.

Package: `@micropasts/iiif-manifest-summary` · [Live Demo](https://micropasts.github.io/iiif-manifest-summary/) · [Configuration Playground](https://micropasts.github.io/iiif-manifest-summary/playground.html) · [Documentation](https://micropasts.github.io/iiif-manifest-summary/guide/index.html)

![A screenshot of the IIIF Manifest Summary demo](./images/screenshot-summary-iiif.png)

## Features

- IIIF Presentation API v2 and v3 support
- Named shadow-DOM and Tailwind CSS/light-DOM components
- Fetches manifests with the browser `fetch()` API
- Shared in-memory fetch and summary cache
- Optional counts of embedded annotations and display of extension contexts
- Loading and fetch-error states
- HTML-safe plain-text summaries and metadata
- Long descriptions have a compact preview and an accessible read-more control
- Creative Commons and RightsStatements-friendly license labels
- Clickable thumbnails with a native modal/overlay
- Copy-to-clipboard URI button
- Composed `heritage:select` event
- Support for IIIF language maps and legacy v2 values
- Custom templates for the shadow-DOM component
- No runtime dependencies

## Installation

### npm

```bash
npm install @micropasts/iiif-manifest-summary
```

Import the package in an application with a bundler or import map, then add a
card with a manifest URL:

```html
<script type="module">
  import '@micropasts/iiif-manifest-summary';
</script>

<iiif-manifest-summary
  manifest="https://example.org/iiif/manifest.json"
></iiif-manifest-summary>
```

### CDN

The IIFE build exposes `window.IiifManifestSummaryLib`:

```html
<script src="https://cdn.jsdelivr.net/npm/@micropasts/iiif-manifest-summary/dist/iiif-manifest-summary.iife.js"></script>

<iiif-manifest-summary
  manifest="https://example.org/iiif/manifest.json"
></iiif-manifest-summary>
```

The ESM build can also be loaded directly:

```html
<script type="module">
  import {
    IiifManifestSummary,
    IiifManifestSummaryTailwind,
  } from 'https://cdn.jsdelivr.net/npm/@micropasts/iiif-manifest-summary/dist/iiif-manifest-summary.esm.js';
</script>
```

CDNs do not rewrite package subpath exports. When importing individual source exports, use an npm-aware environment or configure the appropriate source/specifier paths.

## Components

Choose the shadow-DOM component for built-in, isolated styling, or the light-DOM
component when your application supplies Tailwind CSS. Both use the same
normalization, cache, events, and display options.

### `<iiif-manifest-summary>` — Shadow DOM

The default component renders inside an open shadow root and is isolated from page styles.

```html
<iiif-manifest-summary
  manifest="https://example.org/iiif/manifest.json"
  theme="dark"
></iiif-manifest-summary>
```

It is registered globally under `iiif-manifest-summary` when it is not already defined.

#### Attributes

| Attribute | Required | Values | Description |
| --- | --- | --- | --- |
| `manifest` | Yes | Manifest URL | URI to fetch and summarize. Initial load and subsequent changes are supported. |
| `lang` | No | Language code (`en`, `cy`, `fr`, …) | Preferred language for IIIF language maps and built-in UI labels (English, Welsh, and French built in). |
| `viewer` | No | `mirador`, `uv`, `theseus`, `clover`, or URL with `{manifest}` | Adds an **Open in viewer** link in the card footer. |
| `loading` | No | `lazy` or omitted | Defers fetching the manifest until the card nears the viewport (via `IntersectionObserver`). |
| `listen` | No | Custom event name | Listens for the named window event and uses `event.detail.manifest` to change manifests. |
| `theme` | No | `light`, `dark`, or omitted | Controls the built-in theme. `light` forces the light colors; `dark` forces dark colors; omitted follows `prefers-color-scheme: dark`. |
| `hide-inspect` | No | Boolean attribute | Hides the Inspect button in the built-in template; omitted by default. |
| `inspect-label` | No | Text | Label for the Inspect button; defaults to `Inspect`. |
| `hide-copy` | No | Boolean attribute | Hides the Copy URI button in the built-in template; omitted by default. |
| `fields` | No | Comma-separated field names | Card sections to display; omitted displays all enabled sections. See [Display configuration](#display-configuration). |
| `metadata-fields` | No | Comma-separated metadata labels | Metadata entries to display; omitted displays the first four manifest entries with values. See [Display configuration](#display-configuration). |
| `show-annotation-count` | No | Boolean attribute | Shows the count of embedded annotations, including painting annotations. |
| `show-extensions` | No | Boolean attribute | Shows additional context URIs and host-supplied extension names. |
| `extensions` | No | Comma-separated names | Adds host-supplied extension names to the extension display. |
| `use-painting-thumbnail` | No | Boolean attribute | Uses an embedded painting image when no thumbnail is declared. |

#### CSS custom properties

These variables can be set on the host element:

| Variable | Default in light mode | Purpose |
| --- | --- | --- |
| `--iiif-bg` | `#ffffff` | Card background |
| `--iiif-fg` | `#18181b` | Primary text |
| `--iiif-muted` | `#52525b` | Secondary text |
| `--iiif-border` | `#e4e4e7` | Card and thumbnail borders |
| `--iiif-surface` | `rgba(127, 127, 127, 0.08)` | Metadata and hover surface |
| `--iiif-accent` | `#0284c7` | IIIF version badge |
| `--iiif-radius` | `0.5rem` | Card radius |
| `--iiif-font` | `system-ui, -apple-system, sans-serif` | Component font |

Example:

```css
iiif-manifest-summary {
  --iiif-accent: #7c3aed;
  --iiif-radius: 0.75rem;
  --iiif-bg: #fafafa;
}
```

Dark-mode defaults for `--iiif-bg`, `--iiif-fg`, `--iiif-muted`, and `--iiif-border` are applied automatically for dark system preference unless the host has `theme="light"`. The `theme="dark"` attribute overrides system preference.

#### Shadow parts

The built-in template exposes the following parts for `::part(...)` styling:

| Part | Element |
| --- | --- |
| `card` | Outer card |
| `header` | Header row |
| `badge` | Version badge |
| `canvases` | Canvas-count text |
| `thumb` | Thumbnail image |
| `title` | Manifest title |
| `summary` | Summary text |
| `meta` | Metadata grid |
| `rights` | Rights or licence badge |
| `annotation-count` | Embedded annotation count, when enabled |
| `extensions` | Extension contexts and names, when enabled |

```css
iiif-manifest-summary::part(card) {
  max-width: 32rem;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.08);
}

iiif-manifest-summary::part(badge) {
  background: #7c3aed;
}
```

#### Custom template

Pass a render function to `IiifManifestSummary.setTemplate(...)` to replace the built-in card template for every shadow-DOM component:

```js
import { IiifManifestSummary } from '@micropasts/iiif-manifest-summary';

IiifManifestSummary.setTemplate((summary, escapeHtml) => `
  <article>
    <h2>${escapeHtml(summary.label)}</h2>
    <p>${escapeHtml(summary.canvasCount)} canvases</p>
  </article>
`);
```

Set the template on an individual instance before or after connected content is loaded:

```js
const element = document.querySelector('iiif-manifest-summary');

element.template = (summary, escapeHtml) => `
  <strong>${escapeHtml(summary.label)}</strong>
`;
```

The instance template takes precedence over the global template. The escape callback HTML-escapes `&`, `<`, `>`, `"`, and control text used in templates.

Both built-in card templates show a preview of descriptions longer than 220
characters and offer Read more / Read less controls. Custom shadow templates
can use `summary.fullSummary` to display the complete description.

### `<iiif-manifest-summary-tw>` — Tailwind/light DOM

This component renders directly into the host element, so its utility classes can be scanned and provided by Tailwind in the host application.

```html
<iiif-manifest-summary-tw
  manifest="https://example.org/iiif/manifest.json"
  card-class="border-sky-300 shadow-lg"
></iiif-manifest-summary-tw>
```

It is registered globally under `iiif-manifest-summary-tw` when it is not already defined.

#### Attributes

| Attribute | Required | Values | Description |
| --- | --- | --- | --- |
| `manifest` | Yes | Manifest URL | Initial URI to fetch and summarize. |
| `listen` | No | Custom event name | Listens for the named window event and uses `event.detail.manifest` to change manifests. |
| `card-class` | No | Tailwind/CSS classes | Extra classes appended to the built-in card classes. |
| `hide-inspect` | No | Boolean attribute | Hides the Inspect button; omitted by default. |
| `inspect-label` | No | Text | Label for the Inspect button; defaults to `Inspect`. |
| `hide-copy` | No | Boolean attribute | Hides the Copy URI button; omitted by default. |
| `fields` | No | Comma-separated field names | Card sections to display; omitted displays all enabled sections. |
| `metadata-fields` | No | Comma-separated metadata labels | Metadata entries to display; omitted displays the first four manifest entries with values. |
| `show-annotation-count` | No | Boolean attribute | Shows the count of embedded annotations, including painting annotations. |
| `show-extensions` | No | Boolean attribute | Shows additional context URIs and host-supplied extension names. |
| `extensions` | No | Comma-separated names | Adds host-supplied extension names to the extension display. |
| `use-painting-thumbnail` | No | Boolean attribute | Uses an embedded painting image when no thumbnail is declared. |

The component's `dark:` utilities follow the host application's Tailwind dark-mode
configuration. With Tailwind's default media-based strategy, they automatically
follow the system color scheme, including changes while the page is open. If the
application configures a class- or selector-based dark variant instead, the
application is responsible for updating that selector; the component does not
change the page's theme.

Ensure Tailwind scans the component's source (including dependencies if installed
from npm), or otherwise includes its utility classes in the generated CSS. For
example, Tailwind v3 can include
`./node_modules/@micropasts/iiif-manifest-summary/src/tailwind-component.js` in its
`content` configuration; Tailwind v4 can register the same file with `@source`.
If upgrading from an earlier version, update any source-scanning path that
references `src/tailwind.js`. The component is not a Tailwind configuration file:
do not import or register it as one. Its package subpath remains
`@micropasts/iiif-manifest-summary/tailwind`.
The demo uses a class-based variant, follows system changes until its theme toggle
is used, and then preserves the chosen theme in local storage. It also sets the
shadow component's `theme` attribute to match the selected demo theme. In other
applications, set that attribute when using an explicit page theme; the shadow
component does not automatically follow an ancestor's `dark` class.

#### Static Tailwind classes

The Tailwind component's default class groups are available as `IiifManifestSummaryTailwind.classes` and can be overridden before rendering:

```js
import { IiifManifestSummaryTailwind } from '@micropasts/iiif-manifest-summary';

IiifManifestSummaryTailwind.classes.card =
  'rounded-lg border border-slate-300 bg-white p-4';
IiifManifestSummaryTailwind.classes.btn =
  'rounded border px-2 py-1 text-xs';
```

### `<iiif-manifest-list>` — Multi-Manifest & Collection Grid

Render a responsive grid of summary cards from a comma/newline-separated list of manifest URLs or a IIIF Presentation v2/v3 Collection URL:

```html
<iiif-manifest-list
  collection="https://example.org/iiif/collection.json"
  variant="shadow"
  lang="cy"
  viewer="mirador"
  loading="lazy"
></iiif-manifest-list>
```

Use `manifests="url1, url2"` for explicit lists, `variant="tailwind"` to render `<iiif-manifest-summary-tw>` cards, and pass any display attribute (`theme`, `lang`, `viewer`, `loading`, `fields`, `metadata-fields`, `hide-inspect`, `hide-copy`, `show-annotation-count`, `show-extensions`, `use-painting-thumbnail`) through to every card.

### Display configuration

The following options work on both component variants. They control the built-in
templates, not custom shadow-DOM templates. By default the standard card sections
and both buttons are shown; annotations and extensions are opt-in. Adding or
removing these attributes after loading updates the display without fetching
the manifest again. Changing `fields` or
`metadata-fields` re-renders the card and resets any expanded description or
open lightbox.

Use `hide-inspect` and `hide-copy` independently, or together:

```html
<iiif-manifest-summary
  manifest="https://example.org/iiif/manifest.json"
  hide-inspect
  hide-copy
></iiif-manifest-summary>
```

As with HTML boolean attributes, any value (including `"false"`) means hidden.
Remove an attribute to show its button again:

```js
element.removeAttribute('hide-inspect');
element.toggleAttribute('hide-copy', true);
```

Use `inspect-label` to change the Inspect button text on either component:

```html
<iiif-manifest-summary
  manifest="https://example.org/iiif/manifest.json"
  inspect-label="Open viewer"
></iiif-manifest-summary>
```

Changing the attribute updates the button immediately without reloading the
manifest. Removing it or setting it to an empty or whitespace-only value restores
`Inspect`. The label is plain text; the button still dispatches `heritage:select`.
It has no effect on a custom shadow template or on `hide-inspect`.

Use `fields` to select the card sections (case-insensitive, comma-separated):

| Field | Displays |
| --- | --- |
| `version` | IIIF version badge |
| `canvas-count` | Number of canvases |
| `annotation-count` | Number of embedded annotations, when `show-annotation-count` is present |
| `extensions` | Additional contexts and names, when `show-extensions` is present |
| `thumbnail` | Thumbnail and its lightbox, when available |
| `label` | Manifest title |
| `summary` | Description and its Read more control, when available |
| `metadata` | Metadata entries selected by `metadata-fields` |
| `rights` | Rights or licence badge |

Omitting `fields` displays every enabled section; an empty `fields=""` displays none.
Unknown field names are ignored and reported in the browser console. Fetch errors
are always displayed even when `summary` is excluded. Button visibility is
independent of `fields`; hiding a section does not alter the Inspect event data.

Use `metadata-fields` to select manifest metadata by its displayed label:

```html
<iiif-manifest-summary-tw
  manifest="https://example.org/iiif/manifest.json"
  fields="label, thumbnail, summary, metadata, rights"
  metadata-fields="Artist, Date, Shelfmark"
  hide-copy
></iiif-manifest-summary-tw>
```

Labels are matched case-insensitively after language selection and HTML removal.
Selected entries keep manifest order; matching entries beyond the first four are
included, and duplicate labels are all included. An empty `metadata-fields=""`
shows no entries. Commas separate labels, so labels containing commas cannot be
selected with this attribute. `metadata-fields` has no visible effect unless
`metadata` is included in `fields`. Removing either attribute restores its default.

### Optional annotations and extensions

Both components can opt into these indicators independently:

```html
<iiif-manifest-summary
  manifest="https://example.org/iiif/manifest.json"
  show-annotation-count
  show-extensions
  extensions="Custom extension, Another extension"
></iiif-manifest-summary>
```

For real examples, the [IIIF Cookbook geographic extension manifest](https://iiif.io/api/cookbook/recipe/0154-geo-extension/manifest.json)
declares the navPlace context, and the [tagging annotation manifest](https://iiif.io/api/cookbook/recipe/0021-tagging/manifest.json)
contains two embedded annotations, including one painting annotation:

```html
<iiif-manifest-summary
  manifest="https://iiif.io/api/cookbook/recipe/0154-geo-extension/manifest.json"
  show-extensions
  use-painting-thumbnail
></iiif-manifest-summary>

<iiif-manifest-summary-tw
  manifest="https://iiif.io/api/cookbook/recipe/0021-tagging/manifest.json"
  show-annotation-count
  use-painting-thumbnail
></iiif-manifest-summary-tw>
```

`show-annotation-count` counts embedded objects typed as Web Annotations,
including painting annotations, in the supplied v2 or v3 manifest. A typed
object with only an ID, type, and context is treated as a reference, not an
embedded annotation. The count is labeled **Embedded annotations**: referenced
annotation pages are not fetched, so it may be smaller than the total number
associated with the manifest. Repeated references to the same JavaScript object
are counted once; separate embedded objects are counted separately.

`show-extensions` lists string URIs in the manifest's top-level `@context`,
excluding the IIIF Presentation v2/v3 context, alongside any comma-separated
names supplied through `extensions`. Duplicate strings are shown once. These
are declarations, not proof that an extension is used: additional contexts
can represent other vocabularies, inline contexts are not inspected, and
undeclared extensions cannot be detected. The component does not fetch or resolve
context documents. See the [IIIF extension registry](https://iiif.io/api/extension/).
Known navPlace, text granularity, and georeference context URIs are displayed
as `navPlace`, `textGranularity`, and `geoReference`, with the original URI
available in the label's tooltip. Other context URIs remain unchanged. The
JavaScript summary's `extensions` array always retains the original URIs.

`use-painting-thumbnail` displays a painting image from the first embedded
canvas when no manifest or canvas thumbnail is available. For declared level 1
or 2 IIIF Image Services it requests a 200-pixel-wide image; otherwise it uses
the image body's URL, which could be large. It does not fetch external
annotation pages. The fallback is opt-in and does not replace an existing
thumbnail. Its image is also used in the thumbnail lightbox. These Cookbook
manifests do not supply descriptive metadata fields, so no metadata is invented.

Both indicators are hidden by default. Their boolean attributes follow the usual
HTML rules, so `show-extensions="false"` still enables the display. A `fields`
filter must include `annotation-count` and/or `extensions` for enabled
indicators to appear. Changing these attributes, `extensions`, or
`use-painting-thumbnail` re-renders the
card without fetching again, resetting expanded descriptions and open
lightboxes. On fetch failure neither indicator is displayed. Custom shadow
templates can use `summary.annotationCount` and `summary.extensions` directly;
host-supplied names are a built-in template option and do not modify the cached
summary.

## Listening to external selection events

Set `listen` to an event name on either component:

```html
<iiif-manifest-summary listen="catalog:select"></iiif-manifest-summary>
```

Dispatch the event on `window`:

```js
window.dispatchEvent(
  new CustomEvent('catalog:select', {
    detail: {
      manifest: 'https://example.org/iiif/manifest.json',
    },
  }),
);
```

The listener is added on `connectedCallback()` and removed on `disconnectedCallback()`.

## Selection event

Both components dispatch a bubbling, composed `heritage:select` event when **Inspect** is clicked. `composed: true` allows the event to cross the shadow-DOM boundary.

```js
document.addEventListener('heritage:select', (event) => {
  const { uri, label, canvasCount, version } = event.detail;
  console.log(uri, label, canvasCount, version);
});
```

| Detail field | Type | Description |
| --- | --- | --- |
| `uri` | `string` | Resolved manifest URI |
| `label` | `string` | Displayed manifest label |
| `canvasCount` | `number` | Number of canvases/items found |
| `version` | `string` | `IIIF v2`, `IIIF v3`, or `IIIF` for fetch failures |

## Public methods

Methods are available on component instances:

| Method | Class | Description |
| --- | --- | --- |
| `load(url)` | Both | Fetch or retrieve a manifest summary and render it |
| `setTemplate(fn)` | `IiifManifestSummary` only (static) | Set a global custom shadow-DOM render function |

The shadow-DOM component also supports an instance `template` property that is checked before the global template.

## JavaScript API

All named exports are exported from the package entry point.

```js
import {
  summarizeManifest,
  seedManifest,
  clearManifestCache,
  fetchManifestSummary,
  emitManifestSelect,
  copyTextToClipboard,
  stripHtml,
  formatRightsLabel,
  IiifManifestSummary,
  IiifManifestSummaryTailwind,
} from '@micropasts/iiif-manifest-summary';
```

Subpath exports are also declared:

| Import | Exports |
| --- | --- |
| `@micropasts/iiif-manifest-summary/core` | Core utilities |
| `@micropasts/iiif-manifest-summary/shadow` | Shadow-DOM component |
| `@micropasts/iiif-manifest-summary/tailwind` | Tailwind component |

### `summarizeManifest(manifest, manifestUri?)`

Normalizes a raw IIIF v2 or v3 manifest object into a summary object.

```js
const summary = summarizeManifest(rawManifest, 'https://example.org/manifest');
```

The returned shape is:

```js
{
  uri: 'https://example.org/manifest',
  version: 'IIIF v3',
  label: 'Manifest title',
  summary: 'Short description',
  fullSummary: 'Short description',
  rights: 'http://creativecommons.org/licenses/by/4.0/',
  rightsLabel: 'CC BY 4.0',
  thumbnail: 'https://example.org/thumbnail.jpg',
  paintingThumbnail: 'https://example.org/image/full/200,/0/default.jpg',
  canvasCount: 12,
  annotationCount: 3,
  extensions: ['http://iiif.io/api/extension/navplace/context.json'],
  metadata: [
    { label: 'Repository', value: 'Example Archive' },
  ],
  allMetadata: [
    { label: 'Repository', value: 'Example Archive' },
  ],
  // present on fetch failure only:
  error: true,
}
```

The normalizer:

- Detects v3 from a Presentation 3 context or a top-level `items` array
- Prefers v3 `summary`, then v2 `description`
- Returns the full plain-text description in `fullSummary` and a preview of at most 220 characters in `summary` (shortened at a word boundary when possible)
- Uses v3 `rights`, or v2 `license`
- Checks a v3 manifest thumbnail, v2 sequence thumbnail, or v3 first-canvas thumbnail
- Separately exposes the first embedded canvas's painting image as
  `paintingThumbnail` for the opt-in display fallback
- Counts `items` that are canvases or falls back to v2 sequence canvases
- Counts embedded Web Annotation objects in `annotationCount` and returns
  top-level additional context URI strings in `extensions`; see
  [Optional annotations and extensions](#optional-annotations-and-extensions)
- `metadata` includes entries with values from the first four manifest metadata entries;
  `allMetadata` includes all entries with values for explicit label selection

Language-map values prefer the `en` language, then `none`, then the first available language. Arrays are joined with ` · `.

### `fetchManifestSummary(uri)`

Fetches and summarizes a manifest URI.

```js
const summary = await fetchManifestSummary(
  'https://example.org/iiif/manifest.json',
);
```

The request sends `Accept: application/json`. Concurrent requests for the same URI share an in-flight promise. HTTP and network failures return an error summary rather than rejecting:

```js
{
  uri,
  version: 'IIIF',
  label: uri,
  summary: 'Unable to load manifest (HTTP 404).',
  fullSummary: 'Unable to load manifest (HTTP 404).',
  rights: 'Unavailable',
  thumbnail: null,
  paintingThumbnail: null,
  canvasCount: 0,
  annotationCount: null,
  extensions: [],
  metadata: [],
  error: true,
}
```

### `seedManifest(uri, manifestJson)`

Places a raw manifest into the summary cache. This is useful for server-rendered data, testing, demos, and offline sandboxes.

```js
seedManifest('https://example.org/manifest.json', rawManifestJson);

const summary = await fetchManifestSummary(
  'https://example.org/manifest.json',
);
```

### `clearManifestCache()`

Clears the successful summary cache. In-flight fetches are not cancelled or cleared.

```js
clearManifestCache();
```

### `emitManifestSelect(target, summary)`

Dispatches `heritage:select` from `target` with a selected subset of summary fields. It is also used internally by the components.

```js
emitManifestSelect(document.querySelector('.container'), summary);
```

### `copyTextToClipboard(text)`

Copies text using `navigator.clipboard` in a secure context and falls back to a temporary textarea and `document.execCommand('copy')`.

```js
const copied = await copyTextToClipboard('https://example.org/manifest.json');
```

Returns `true` when the copy operation reports success, otherwise `false`.

### `stripHtml(value)`

Converts HTML markup to plain text. It is used for manifest labels, summaries, and metadata values. The browser implementation uses `DOMParser`; a built-in fallback handles tags and common character references.

```js
stripHtml('<p>A <strong>plain</strong> description &amp; title.</p>');
// 'A plain description & title.'
```

### `formatRightsLabel(rights)`

Converts common Creative Commons and RightsStatements URIs into readable labels.

```js
formatRightsLabel('http://creativecommons.org/licenses/by-sa/4.0/');
// 'CC BY-SA 4.0'

formatRightsLabel('http://creativecommons.org/licenses/cc-by/4.0/');
// 'CC BY 4.0'

formatRightsLabel('http://rightsstatements.org/vocab/InC-EDU/1.0/');
// 'In Copyright - Educational Use'
```

The `cc-by` form is recognized for display, but the canonical Creative Commons
URL uses `by` rather than `cc-by`. The original URI is preserved.

## Configuration Playground

Use the interactive [Configuration Playground](https://micropasts.github.io/iiif-manifest-summary/playground.html) to experiment with both `<iiif-manifest-summary>` (Shadow DOM) and `<iiif-manifest-summary-tw>` (Tailwind Light DOM) before embedding them in your site:

- Switch between offline-safe sample manifests (v2 and v3), live Getty and IIIF Cookbook manifests, or paste any custom IIIF manifest URL.
- Toggle every display attribute (`theme`, `card-class`, `hide-inspect`, `inspect-label`, `hide-copy`, `show-annotation-count`, `show-extensions`, `extensions`, `use-painting-thumbnail`).
- Filter visible sections with `fields` checkboxes and select specific `metadata-fields` labels.
- Customize Shadow DOM CSS variables (`--iiif-accent`, `--iiif-radius`) and copy starter snippets for **HTML**, **CDN**, **React**, **Vue**, or **WordPress**, or a shareable URL with your configuration encoded in query parameters.
- Inspect extracted manifest properties and common issues (missing thumbnail, missing rights, CORS/network errors, empty metadata) in the built-in **Manifest Checker**.
- Test `lang` (`en`, `cy`, `fr`), external `viewer` links (`mirador`, `uv`, `theseus`, `clover`), and `loading="lazy"`.
- Click **Inspect** in the live preview to observe the composed `heritage:select` event payload in real time.

## Demo

Run the local demo, configuration playground, and documentation site:

```bash
npm run dev
```

This builds `dist/` and `docs/` (including `docs/playground.html` and the multi-page `docs/guide/` site synced from `README.md`), then serves `docs/` on a local development server.

Demo and playground source files live in `demo/`; the build copies them into the deployable `docs/` directory. Library source remains in `src/`.

Open the demo to compare the Tailwind light-DOM component with the shadow-DOM component and see the IIIF Cookbook annotation and geographic extension examples. Select **Inspect** on any card to load its manifest in an embedded `@micropasts/iiif-viewer`. The viewer is loaded on demand from esm.sh and follows the demo theme; it requires network access to the CDN, the selected manifest, and its image services. Manifest and image servers must allow browser access.

## Architecture

```mermaid
flowchart LR
    subgraph Host["Host Web Application"]
        App["Application / Demo Page"]
        Theme["Theme & configuration"]
        Shadow["&lt;iiif-manifest-summary&gt;<br/>Shadow DOM component"]
        Tailwind["&lt;iiif-manifest-summary-tw&gt;<br/>Tailwind / light DOM component"]
        Custom["Custom template support"]
    end

    subgraph Core["JavaScript API and Core"]
        Fetch["fetchManifestSummary"]
        Cache["In-memory summary cache<br/>and in-flight requests"]
        Normalize["IIIF v2/v3 normalizer"]
        Extract["Titles, summaries, metadata, rights,<br/>thumbnails, counts, extension contexts"]
        Utilities["Copy URI · HTML stripping<br/>rights formatting · events"]
    end

    subgraph External["External Resources"]
        API["IIIF Manifest endpoints"]
        Bundle["Bundled ESM / IIFE library"]
    end

    subgraph DemoViewer["Optional Demo Viewer"]
        Parent["Demo page"]
        Bridge["postMessage bridge"]
        Frame["Viewer iframe"]
        Viewer["@micropasts/iiif-viewer"]
    end

    App --> Shadow
    App --> Tailwind
    Theme --> Shadow
    Shadow --> Custom
    Shadow --> Fetch
    Tailwind --> Fetch
    Fetch <--> Cache
    Fetch -->|"Browser fetch with JSON Accept header"| API
    API -->|"IIIF Presentation v2/v3 JSON"| Fetch
    Fetch --> Normalize
    Normalize --> Extract
    Extract --> Shadow
    Extract --> Tailwind
    Utilities --> Shadow
    Utilities --> Tailwind
    Shadow -->|"composed heritage:select event"| Parent
    Tailwind -->|"composed heritage:select event"| Parent
    Parent --> Bridge
    Bridge -->|"Selected manifest URI and theme"| Frame
    Frame --> Viewer
    Viewer -->|"Load manifest"| API
    Bundle -->|"Distributed package"| Host
```

## Build

```bash
npm run build
```

The build script creates:

- `dist/iiif-manifest-summary.esm.js`
- `dist/iiif-manifest-summary.iife.js`
- `docs/iiif-manifest-summary.esm.js`
- `docs/index.html`
- `docs/playground.html`, `docs/playground.js`, and `docs/playground-config.js`
- `docs/demo-viewer.js`, `docs/demo-viewer-frame.html`, and `docs/demo-viewer-frame.js`
- `docs/images/` (screenshots synced from `images/`)
- `docs/guide/` (multi-page documentation site synced from `README.md` with search index, dark/light theme sync, copyable code snippets, and Mermaid diagrams)
- `docs/.nojekyll`

To regenerate only the multi-page documentation site from `README.md` without rebuilding the bundles:

```bash
npm run docs:sync
```

The IIFE build exposes the package API through `window.IiifManifestSummaryLib`.

## Publishing

The package is authored by Daniel Pett and published as
`@micropasts/iiif-manifest-summary`. To release it:

1. Update the version in `package.json` and `package-lock.json`, run `npm test`
   and `npm run build`, and commit the changes.
2. Ensure the repository has an `NPM_TOKEN` Actions secret containing a granular
   npm access token with publish permission for the `@micropasts` package and
   permission to bypass 2FA in CI. The npm account must have publishing access.
3. Publish a GitHub release from that commit with a tag matching the version,
   such as `v0.1.4`. The workflow tests the release and publishes separately to
   npm and GitHub Packages. Prereleases use the `next` dist-tag instead of `latest`.

npm publishes are public and include provenance. GitHub Packages has its own
visibility setting: an organization package administrator must make the package
public in its GitHub package settings if it is not already public. The workflow's
`GITHUB_TOKEN` also needs package write access; for an existing package, grant
this repository Actions access in its package settings if necessary. GitHub's
npm registry requires authentication even for public packages. If only one
registry fails, rerun the failed job after correcting access rather than
republishing the version that succeeded.

## Browser support

The components use standard custom elements, shadow DOM, `fetch`, `Map`, `async`/`await`, and template literals. Serve module builds over HTTP(S); opening module files directly with `file://` may be restricted by browser module-loading rules.

## License

MIT
