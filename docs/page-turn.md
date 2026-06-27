# Page Turn Renderer

Overview
--------

The page-turn renderer provides an interactive, paginated viewer optimized for presenting the cookbook as a book-like experience (page curl/slide transitions, keyboard and touch navigation, print-friendly export behavior). It is intended for marketing previews and on-screen reading where a physical page-turn metaphor is desired.

When to use
-----------

- Use for previewing assembled pages in a two-page or single-page spread.
- Do not use as a replacement for the print-rendering pipeline — final PDF/export must still be produced by the export pipeline and verified in print preview.

Renderer inputs
---------------

- Pages: an ordered array of page HTML fragments or valid URLs to page HTML/PDF resources (the same pages that appear in the book manifest).
- Manifest: the book manifest (usually `data/index.json`) or a subset manifest that lists the pages to render in the page-turn view.
- Config: JSON object controlling interaction, animation, and accessibility options (documented below).

Configuration
--------------

The renderer reads a configuration object with the following recommended keys and defaults. The actual project may expose the config via a dedicated config file (for example `config/page-turn.config.json`) or via an initialization call.

Example config

```json
{
  "enabled": true,
  "startPage": 1,
  "view": "single",          
  "transition": "curl",     
  "duration": 500,           
  "easing": "cubic-bezier(.2,.8,.2,1)",
  "showControls": true,
  "keyboard": true,
  "touch": true,
  "loop": false,
  "autoPlay": false,
  "autoPlayInterval": 4000,
  "accessibleLabels": {
    "next": "Next page",
    "prev": "Previous page",
    "page": "Page"
  },
  "printFallback": "pdf"    
}
```

Key settings

- `enabled` (boolean): toggle the page-turn UI on/off.
- `startPage` (integer): 1-based page index to display initially.
- `view` ("single" | "spread"): initial layout for 1-up or 2-up spreads.
- `transition` (string): visual effect for page changes; common values: `curl`, `slide`, `fade`.
- `duration` (ms): animation length in milliseconds.
- `easing` (string): CSS timing function for the transition.
- `showControls` (boolean): show on-screen prev/next buttons and thumbnails.
- `keyboard` / `touch` (boolean): enable keyboard and touch navigation.
- `loop` (boolean): whether navigation wraps at start/end.
- `autoPlay` / `autoPlayInterval`: automated page advance for demos.
- `accessibleLabels`: object with ARIA-friendly labels to support screen readers.
- `printFallback`: how the UI should behave when the user requests print/export. Recommended value: `pdf` (direct user to the export pipeline), `html` (render printable HTML pages), or `none`.

How to include the renderer in your site
---------------------------------------

There are two common integration patterns:

1. Static integration: include the page-turn script and CSS in your preview site and wire a container element with a `data-manifest` attribute.

```html
<div class="page-turn" data-manifest="/data/index.json" id="pageTurn"></div>
<script src="/assets/page-turn/page-turn.js"></script>
<link rel="stylesheet" href="/assets/page-turn/page-turn.css">
<script>
  PageTurnRenderer.init(document.getElementById('pageTurn'), {
    manifest: '/data/index.json',
    config: { "view": "spread", "transition": "slide" }
  });
</script>
```

2. Programmatic integration: assemble the pages server-side or from the manifest and call the renderer with a pages array and config object.

```js
const pages = await loadPagesFromManifest('/data/index.json', { chapter: 'recipes' });
PageTurnRenderer.render('#pageTurn', pages, config);
```

Accessibility and keyboard support
---------------------------------

- Ensure the renderer exposes semantic controls with ARIA roles and meaningful labels (see `accessibleLabels`).
- Provide a way to skip directly to page numbers (a page index input) for keyboard-only users.
- Respect reduced-motion preferences (turn off transitions when `prefers-reduced-motion` is set).

Print and export considerations
-------------------------------

- The page-turn view is a screen-first affordance. For printing or producing the final book PDF, rely on the project's established export pipeline (see [docs/export-pdf.md](docs/export-pdf.md)).
- When `printFallback` is `pdf`, the renderer should present a clear link/button that launches the repository's export script or points to a generated PDF.

Performance
-----------

- Prefetch adjacent pages (previous/next) to reduce perceived latency during transitions.
- If pages contain large images, use appropriately sized images for screen preview (do not fetch full-resolution print assets unless needed).

Examples and recipes
---------------------

- Example: a marketing preview that shows the cover then navigates into the first chapter using `view: spread` and `startPage: 2`.
- Example: an interactive demo with `autoPlay: true` for kiosks; pair this with `showControls: false` and `loop: true`.

Troubleshooting
----------------

- Stuttery animations: reduce `duration` or disable transitions; prefetch images.
- Page ordering issues: verify the manifest ordering in `data/index.json` and any chapter filtering applied before passing pages to the renderer.
- Accessibility issues: ensure ARIA roles are present and that keyboard focus is managed when pages change.

Related documentation
---------------------

- Book manifest: [data/index.json](data/index.json)
- Export pipeline and PDF guidance: [docs/export-pdf.md](docs/export-pdf.md)
- Page map and navigation: [docs/pdf-page-map.md](docs/pdf-page-map.md)

Maintenance notes
------------------

- Keep the page-turn assets separate from the print/export pipeline.
- When adding new page transition effects, add them behind a feature flag in the config so they can be tested without affecting production exports.

Authoring checklist
--------------------

- Verify manifest order before previewing.
- Use the `startPage` config to land on intended content.
- Test with `prefers-reduced-motion` and a keyboard-only workflow.
