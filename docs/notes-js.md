# JavaScript Architecture Notes

## Overview

The project uses **vanilla JavaScript** with no framework or build tools. All rendering logic lives in a single file. A separate Node.js script handles PDF export.

---

## Files

| File | Responsibility |
|------|---------------|
| [app.js](../app.js) | Main rendering engine: loads manifest, dispatches renderers, paginates content, assembles final book DOM |
| [scripts/export-pdf.js](../scripts/export-pdf.js) | Node.js CLI: launches Playwright, waits for render to stabilize, exports PDF in chunks, merges with pdf-lib |
| [scripts/audit-repo.js](../scripts/audit-repo.js) | **Empty file.** Placeholder for future audit tooling. |

---

## app.js — Function Reference

### Section: LOADERS

#### `loadManifest()`
- **Purpose:** Fetches `data/index.json` and returns the manifest array.
- **Inputs:** None.
- **Returns:** Parsed JSON array, or `[]` on failure.
- **Touches DOM:** No.
- **Reads JSON:** Yes — `data/index.json`.
- **Renders blocks:** No.
- **Status:** Active.

#### `loadJSON(path)`
- **Purpose:** Generic async JSON loader for any file path.
- **Inputs:** `path` — relative URL string.
- **Returns:** Parsed JSON object, or `null` on failure.
- **Touches DOM:** No.
- **Reads JSON:** Yes.
- **Renders blocks:** No.
- **Status:** Active.

---

### Section: SAFE HELPERS

#### `safeString(v)`
- **Purpose:** Coerces any value to a safe string; returns `''` for `null`, `undefined`, or objects.
- **Inputs:** Any value.
- **Returns:** String.
- **Touches DOM:** No.
- **Status:** Active. Used throughout all renderers.

#### `normalizeArray(val)`
- **Purpose:** Ensures a value is always an array. A plain string wraps into a single-element array.
- **Inputs:** Any value.
- **Returns:** Array.
- **Touches DOM:** No.
- **Status:** Active.

#### `sanitizeText(val)`
- **Purpose:** Thin alias — currently calls `safeString(val)` with no additional sanitization.
- **Inputs:** Any value.
- **Returns:** String.
- **Touches DOM:** No.
- **Status:** Active but possibly redundant. Adds no behavior beyond `safeString`. **Audit candidate:** could be collapsed into `safeString` or given real sanitization logic.

#### `hasContinuationContent(continuation)`
- **Purpose:** Returns `true` if a recipe's `continuation` object contains any non-empty lists (tips, tricks, troubleshooting, substitutions, notes).
- **Inputs:** `continuation` — object from recipe JSON.
- **Returns:** Boolean.
- **Touches DOM:** No.
- **Status:** Active. Used as guard in both `renderRecipe()` and `renderContinuationPage()`.

---

### Section: RENDERERS — Cover

#### `renderCover(data, template)`
- **Purpose:** Creates a cover page element with a full-width image. Does NOT clone the template; creates a fresh `<section>` directly.
- **Inputs:** `data` — cover JSON (`data.image.src`, `data.image.alt`); `template` — HTML template element (parameter accepted but not used).
- **Returns:** `<section class="page cover-template">` DOM element.
- **Touches DOM:** Yes (createElement).
- **Reads JSON:** Indirectly (via pre-loaded `data`).
- **Renders blocks:** No.
- **Status:** Active. Note: the `template` parameter is accepted but unused — all markup is created programmatically.

---

### Section: RENDERERS — Recipe

#### `renderRecipe(data, template)`
- **Purpose:** Populates the HTML recipe template by cloning it and filling in all recipe fields: hero image, tags, title, meta (calories, weight, time), cooking implements, ingredients, steps, note, quote, variation section, and field-guide-link.
- **Inputs:** `data` — full recipe JSON; `template` — `.page.recipe` hidden HTML element (cloneNode).
- **Returns:** Populated `<section class="page recipe">` DOM element.
- **Touches DOM:** Yes (cloneNode, innerHTML resets, createElement, textContent).
- **Reads JSON:** Indirectly.
- **Renders blocks:** No (handles recipe schema directly; not block-based).
- **JSON fields consumed:**
  - `data.hero.image.src` / `.alt`
  - `data.hero.tags` or `data.hero.tag` (both handled via `normalizeArray`)
  - `data.hero.title`
  - `data.meta.calories`, `.packedWeight`, `.cookingTime`
  - `data.content.left.cookingImplements` (array of strings)
  - `data.content.left.ingredients` (array of `{quantity, unit, item}`)
  - `data.content.right.steps` (array of strings)
  - `data.content.right.note`
  - `data.quote`
  - `data.variation` (see variation sub-schema below)
  - `data.continuation` (checked via `hasContinuationContent`)
- **Variation sub-schema:**
  - `variation.title`
  - `variation.content` — plain text paragraph
  - `variation.changes.ingredients` — array of `{action, quantity, unit, item}` (actions: `add`, `remove`, substitute)
  - `variation.changes.steps` — array of strings
  - `variation.note`
- **CSS classes emitted:** `variation-section`, `variation-tape`, `variation-section-title`, `variation-card-body`, `variation-section-body`, `field-guide-link`
- **Status:** Active.

---

### Section: RENDERERS — Continuation / Field Guide

#### `renderContinuationSubsection(id, icon, title, items, cssClass)`
- **Purpose:** Creates a continuation sub-section (tips, tricks, troubleshooting, etc.) supporting mixed content: plain strings render as `<ul><li>`, block objects render recursively via `renderBlock()`.
- **Inputs:** `id` (string), `icon` (string — currently always empty), `title` (string — currently unused in output), `items` (array of strings or block objects), `cssClass` (string).
- **Returns:** `<section class="continuation-section {cssClass}">` DOM element.
- **Touches DOM:** Yes.
- **Renders blocks:** Yes — recursively calls `renderBlock()` for object items.
- **Status:** Active. Note: `icon` and `title` parameters are accepted but `icon` is always `''` (see `FIELD_GUIDE_ICONS`) and `title` does not appear in the rendered output — only `id` and `cssClass` are used.

#### `renderContinuationPage(data, recipeName)`
- **Purpose:** Creates a full field guide continuation page for a recipe. Renders tips, tricks, troubleshooting, substitutions, and notes sections.
- **Inputs:** `data` — full recipe JSON (`data.continuation`); `recipeName` — string for page title.
- **Returns:** `<section class="page page-continuation field-guide-page">` DOM element, or `null` if no continuation content.
- **Touches DOM:** Yes.
- **Reads JSON:** Yes (`data.continuation.tips`, `.tricks`, `.troubleshooting`, `.substitutions`, `.notes`).
- **Renders blocks:** Yes — continuation items can be block objects; delegates to `renderContinuationSubsection` → `renderBlock`.
- **CSS classes emitted:** `page-continuation`, `field-guide-page`, `field-guide-inner`, `field-guide-header`, `field-guide-title`, `continuation-section`, `recipe-tips`, `recipe-tricks`, `recipe-troubleshooting`, `recipe-substitutions`, `recipe-notes`, `quick-fix`
- **Status:** Active.
- **Audit note:** `FIELD_GUIDE_ICONS` constant defines icon strings for all subsection types but all values are empty strings `''`. Icon functionality is vestigial or was never implemented.
- **Audit note:** A `sections[]` array is built (listing fg-tips, fg-tricks, etc. objects) but is never used in the output. It appears to be leftover from a planned navigation feature.
- **Audit note:** `substitutions` is not included in the `sections[]` array even though it renders, creating an inconsistency.

---

### Section: BLOCK RENDERERS

#### `renderBlock(block)`
- **Purpose:** Central dispatcher. Routes block objects to their dedicated renderer based on `block.type`.
- **Inputs:** `block` — JSON block object with `type` field.
- **Returns:** DOM element or `null`.
- **Touches DOM:** Yes (delegates).
- **Renders blocks:** Yes.
- **Supported types:** `intro`, `paragraph`, `section`, `callout`, `quote`, `list`, `checklist`, `table`, `grid`, `subsection`
- **Unknown types:** Logs `console.warn("Unknown block type: {type}")` and returns `null`.
- **Status:** Active.

#### `renderIntro(block)`
- **Purpose:** Renders a large lead paragraph.
- **Inputs:** `block.text`
- **Returns:** `<p class="block block-intro">`
- **Touches DOM:** Yes.
- **Status:** Active. Used 27 times across content files.

#### `renderParagraph(block)`
- **Purpose:** Renders a standard body paragraph.
- **Inputs:** `block.text`
- **Returns:** `<p class="block block-paragraph">`
- **Touches DOM:** Yes.
- **Status:** Active. Used 23 times across content files.

#### `renderSection(block)`
- **Purpose:** Renders a section with optional heading and body paragraph.
- **Inputs:** `block.heading` (optional), `block.content` (optional)
- **Returns:** `<section class="block block-section">`
- **CSS classes emitted:** `block-section`, `section-heading`, `section-content`
- **Touches DOM:** Yes.
- **Status:** Active. Most-used block type (162 uses in content files, 82 more in continuations).

#### `renderCallout(block)`
- **Purpose:** Renders a callout card in one of three visual variants.
- **Inputs:** `block.variant` (default: `note`), `block.text`
- **Returns:** `<div class="block block-callout callout-{variant}">`
- **CSS classes emitted:** `block-callout`, `callout-note`, `callout-tip`, `callout-warning`, `callout-text`
- **Touches DOM:** Yes.
- **Status:** Active. Used 49 times in content, 21 in continuations.
- **Supported variants:** `note`, `tip`, `warning`. No validation — unknown variants silently produce `callout-{unknown}` class.

#### `renderQuote(block)`
- **Purpose:** Renders a block quote.
- **Inputs:** `block.text`
- **Returns:** `<blockquote class="block block-quote">`
- **Touches DOM:** Yes.
- **Status:** Active. Used 26 times.

#### `renderList(block)`
- **Purpose:** Renders an unordered list with optional heading. Supports `spaced` and `compact` variants.
- **Inputs:** `block.variant` (default: `spaced`), `block.heading` (optional), `block.items` (array of strings)
- **Returns:** `<div class="block block-list-container">`
- **CSS classes emitted:** `block-list-container`, `block-list-heading`, `block-list`, `block-list--spaced`, `block-list--compact`
- **Touches DOM:** Yes.
- **Status:** Active. Used 62 times in content, 50 in continuations.

#### `renderSubsection(block)`
- **Purpose:** Renders an h3-level sub-section wrapper that recursively renders child blocks.
- **Inputs:** `block.title` (optional), `block.content` (array of block objects)
- **Returns:** `<div class="block block-subsection">`
- **CSS classes emitted:** `block-subsection`, `block-subsection-title`
- **Touches DOM:** Yes.
- **Renders blocks:** Yes (recursive).
- **Status:** Active but rarely used — only 1 use in content files (not counted in continuations). **Audit candidate:** low actual usage.

#### `renderChecklist(block)`
- **Purpose:** Renders an interactive-looking checkbox list (decorative checkboxes only — no actual interaction behavior).
- **Inputs:** `block.items` (array of strings)
- **Returns:** `<ul class="block block-checklist">`
- **CSS classes emitted:** `block-checklist`, `checklist-item`, `checkbox`
- **Touches DOM:** Yes.
- **Status:** Active. Used 20 times.

#### `renderTable(block)`
- **Purpose:** Renders a data table with optional header row.
- **Inputs:** `block.headers` (array of strings, optional), `block.rows` (array of arrays)
- **Returns:** `<div class="block block-table-wrapper">`
- **CSS classes emitted:** `block-table-wrapper`, `block-table`
- **Touches DOM:** Yes.
- **Status:** Active. Used 22 times in content, 23 in continuations.

#### `renderGrid(block)`
- **Purpose:** Renders a multi-column grid layout. Each item in `block.items` is a block object rendered recursively into a `grid-column`.
- **Inputs:** `block.columns` (number, default: 2), `block.items` (array of block objects)
- **Returns:** `<div class="block block-grid">` with `--grid-columns` CSS custom property set inline.
- **CSS classes emitted:** `block-grid`, `grid-column`
- **Touches DOM:** Yes.
- **Renders blocks:** Yes (recursive).
- **Status:** Active. Used 17 times in content, 11 in continuations.

---

### Section: CHAPTER/SECTION DIVIDER RENDERERS

#### `renderSectionDivider(data)`
- **Purpose:** Renders a full-page section divider with hero image, title, and optional notecard overlay.
- **Inputs:** `data.heroImage`, `data.title`, `data.style` (`heroScale`, `cardRotation`, `cardOffsetX`, `cardOffsetY`), `data.note` (`title`, `items`).
- **Returns:** `<section class="page page-section-divider">`
- **CSS classes emitted:** `page-section-divider`, `sd-vignette`, `sd-frame`, `sd-hero-img`, `sd-title`, `sd-notecard`, `sd-notecard-heading`, `sd-notecard-list`, `sd-notecard-corner`
- **Touches DOM:** Yes.
- **Status:** **Likely unused.** There are zero `section-divider` type entries in `data/index.json`. Additionally, `.page-section-divider { display: none }` in the CSS means these pages would not be visible even if rendered. Needs manual review.

#### `renderChapterDividerSidebarLayout(data, items)`
- **Purpose:** Renders a two-column sidebar-layout chapter divider page.
- **Inputs:** `data.chapterLabel`, `data.chapter`, `data.image`, `data.quote`; `items` — array of content titles.
- **Returns:** `<section class="page chapter-divider-page chapter-divider--sidebar-layout">`
- **CSS classes emitted:** `chapter-divider-page`, `chapter-divider--sidebar-layout`, `cds-sidebar`, `cds-chapter-label`, `cds-separator`, `cds-title-wrap`, `cds-title`, `cds-main`, `cds-image-zone`, `cds-image-wrap`, `cds-image`, `cds-image-divider`, `cd-contents-card`, `cds-notecard`, `cd-contents-list`, `sd-notecard-corner`, `cds-quote`
- **Touches DOM:** Yes.
- **Status:** Active (used by `renderChapterDivider` when `data.layout === 'sidebar'`).

#### `renderChapterDivider(data, derivedItems)`
- **Purpose:** Dispatcher for chapter divider pages. Delegates to sidebar layout when `data.layout === 'sidebar'`; otherwise renders standard layout.
- **Inputs:** `data` — chapter divider JSON; `derivedItems` — array of content-page titles derived from manifest.
- **Returns:** `<section class="page chapter-divider-page">` (standard) or sidebar variant.
- **CSS classes emitted (standard):** `chapter-divider-page`, `cd-style-{design}` (if `data.design` present), `cd-title`, `cd-image`, `cd-contents-card`, `cd-contents-label`, `cd-contents-list`
- **Touches DOM:** Yes.
- **Status:** Active.
- **Note:** `cd-contents-label` class is emitted (with an empty `textContent`) but has no CSS rule defined. Needs manual review.

---

### Section: CONTENT RENDERER (Pagination)

#### `renderContent(data)`
- **Purpose:** Renders block-based content pages with automatic pagination. Creates a hidden measurement container (fixed 816px width, with all CSS custom properties set as inline styles), renders each block, measures `scrollHeight`, and wraps overflow onto new pages.
- **Inputs:** `data.title`, `data.blocks` (array of block objects). Fallback: `data.content` (legacy string).
- **Returns:** `<section class="page-group">` containing one or more `<section class="page">` children.
- **Touches DOM:** Yes (appends/removes measurement container to `document.body`).
- **Reads JSON:** Indirectly.
- **Renders blocks:** Yes.
- **Constants:** `PAGE_HEIGHT = 970`, `SAFETY_BUFFER = 60`, `WRAPPER_MAX_HEIGHT = 910`.
- **Status:** Active.
- **Legacy fallback:** If `data.blocks` is not an array, falls back to rendering `data.title` as `<h1>` and `data.content` as `<p>`. Two content files (`data/content/foundations/preface.json`, `data/content/foundations/how-to-use.json`) still use this legacy string format.

---

### Section: MAIN ENGINE

#### `countPages(el)`
- **Purpose:** Counts how many `.page` elements are inside a rendered result element.
- **Inputs:** DOM element.
- **Returns:** Integer.
- **Touches DOM:** Yes (reads).
- **Status:** Active. (Note: not currently called within `initManifestRender` — uses `getAllPages` instead. Needs manual review.)

#### `addPageFooter(page, pageNum)`
- **Purpose:** Appends or updates a `.page-number` div with the given page number.
- **Inputs:** `page` — DOM element; `pageNum` — integer.
- **Side effects:** Appends child to `page`.
- **CSS classes emitted:** `page-number`
- **Touches DOM:** Yes.
- **Status:** Active.

#### `getAllPages(el)`
- **Purpose:** Extracts all `.page` children from a rendering result. Handles the `page-group` wrapper pattern used by `renderContent`.
- **Inputs:** DOM element (a single `.page`, a `.page-group`, or a container with `.page` children).
- **Returns:** Array of `.page` DOM elements.
- **Touches DOM:** Yes (reads).
- **Status:** Active.

#### `setRenderStatus(state)`
- **Purpose:** Updates a status indicator element (`#render-status`) with loading/ready state.
- **Inputs:** `state` — `'ready'` or any other string for loading.
- **Side effects:** Sets `textContent` and `className` on `#render-status`.
- **CSS classes emitted:** `render-status`, `render-status--ready`, `render-status--loading`
- **Touches DOM:** Yes.
- **Status:** **Effectively a no-op.** `#render-status` does not exist in `index.html`. The function is guarded (`if (!el) return`) so it silently does nothing. Needs manual review — either the element is missing from HTML or the function is orphaned.

#### `initManifestRender()`
- **Purpose:** Main async entry point. Loads the manifest, renders all entries in order, assembles TOC, numbers all pages, calibrates variation card headers.
- **Inputs:** None (reads from DOM and fetches manifest).
- **Side effects:** Clears and rebuilds `#book` entirely.
- **Touches DOM:** Yes (heavy).
- **Reads JSON:** Yes (all manifest-referenced files).
- **Renders blocks:** Yes (via delegates).
- **Status:** Active.
- **DOM selectors used:**
  - `document.getElementById('book')`
  - `document.querySelector('section.page.recipe[style*="display: none"]')`
  - `document.querySelector('section.page.cover-template')`
  - `document.querySelector('#reference-guide')`

#### `buildTOC(pageStructure, entryToPageMap, nextPageNum)`
- **Purpose:** Generates Table of Contents pages with accurate page numbers. Uses same height-measurement pagination approach as `renderContent`. Builds a hierarchical chapter→content structure, skipping recipes, references, TOC entries, and continuation pages.
- **Inputs:** `pageStructure` — array of page entry objects; `entryToPageMap` — `{title: pageNum}` map; `nextPageNum` — integer (unused).
- **Returns:** Array of `<section class="page">` DOM elements.
- **Touches DOM:** Yes (measurement container appended/removed from body).
- **CSS classes emitted:** `page-title`, `toc-section-label`, `toc-list`, `toc-item`, `toc-link`, `toc-meta`
- **Status:** Active.
- **Constants (duplicated from `renderContent`):** `PAGE_HEIGHT = 1056`, `SAFETY_BUFFER = 60`, `WRAPPER_MAX_HEIGHT = 996`. Note: `PAGE_HEIGHT` differs from `renderContent` (970 vs 1056). Needs manual review.

---

## Event Listeners

| Event | Target | Handler | Trigger |
|-------|--------|---------|---------|
| `DOMContentLoaded` | `document` | `initManifestRender()` | Page load (if DOM not yet ready) |
| *(immediate)* | — | `initManifestRender()` | Page load (if DOM already ready) |

No user interaction event listeners. The application is fully static after initial render.

---

## Render Pipeline Overview

```
DOMContentLoaded
    │
    └─► initManifestRender()
            │
            ├─ loadManifest() → data/index.json
            │
            ├─ Select DOM templates from HTML:
            │    #book, .page.recipe, .page.cover-template, #reference-guide
            │
            ├─ For each manifest entry (Step 1: render):
            │    cover / chapter-cover → renderCover()
            │    recipe               → renderRecipe() [+ renderContinuationPage()]
            │    content              → renderContent() → renderBlock() per block
            │    reference            → clone #reference-guide
            │    section-divider      → renderSectionDivider()  [NO current entries]
            │    chapter-divider      → renderChapterDivider() → std or sidebar layout
            │    toc                  → SKIPPED (built separately)
            │
            ├─ Build page map with page numbers (Step 2)
            │
            ├─ buildTOC() with accurate page numbers (Step 3)
            │
            ├─ Assemble #book:
            │    front cover → TOC pages → all remaining pages (Step 4)
            │
            ├─ addPageFooter() on all section.page elements (Step 5)
            │
            └─ Calibrate .variation-section --vc-header-height (Step 6)
```

---

## CSS Classes Emitted by JavaScript

All classes produced by the renderer. Classes grouped by component:

### Layout / Page
`page`, `page-group`, `page-continuation`, `page-section-divider`, `chapter-divider-page`, `chapter-divider--sidebar-layout`, `field-guide-page`

### Page Numbers / Status
`page-number`, `render-status`, `render-status--ready`, `render-status--loading`

### Cover
*(no additional classes beyond `page cover-template`)*

### Recipe
`ip-tag`, `variation-section`, `variation-tape`, `variation-section-title`, `variation-card-body`, `variation-section-body`, `field-guide-link`

### Continuation / Field Guide
`field-guide-inner`, `field-guide-header`, `field-guide-title`, `continuation-section`, `recipe-tips`, `recipe-tricks`, `recipe-troubleshooting`, `recipe-substitutions`, `recipe-notes`, `quick-fix`

### Block Types
`block`, `block-intro`, `block-paragraph`, `block-section`, `section-heading`, `section-content`, `block-callout`, `callout-note`, `callout-tip`, `callout-warning`, `callout-text`, `block-quote`, `block-list-container`, `block-list-heading`, `block-list`, `block-list--spaced`, `block-list--compact`, `block-subsection`, `block-subsection-title`, `block-checklist`, `checklist-item`, `checkbox`, `block-table-wrapper`, `block-table`, `block-grid`, `grid-column`

### Chapter Dividers (standard)
`cd-title`, `cd-image`, `cd-contents-card`, `cd-contents-label`, `cd-contents-list`, `cd-style-{design}`

### Chapter Dividers (sidebar)
`cds-sidebar`, `cds-chapter-label`, `cds-separator`, `cds-title-wrap`, `cds-title`, `cds-main`, `cds-image-zone`, `cds-image-wrap`, `cds-image`, `cds-image-divider`, `cds-notecard`, `cds-quote`

### Section Dividers
`sd-vignette`, `sd-frame`, `sd-hero-img`, `sd-title`, `sd-notecard`, `sd-notecard-heading`, `sd-notecard-list`, `sd-notecard-corner`

### TOC
`page-title`, `toc-section-label`, `toc-list`, `toc-item`, `toc-link`, `toc-meta`

---

## DOM Selectors JavaScript Depends On (from HTML)

| Selector | Purpose | Required? |
|----------|---------|-----------|
| `#book` | Mount point; entire book rendered here | **Required** |
| `section.page.recipe[style*="display: none"]` | Recipe template for cloneNode | **Required** |
| `section.page.cover-template` | Cover template reference | **Required** |
| `#reference-guide` | Cloned for reference manifest entries | **Required** |
| `.hero img` | Recipe hero image | Required (part of recipe template) |
| `.hero .tags-container` | Recipe tag list container | Required |
| `.hero .title` | Recipe title element | Required |
| `.meta span` | Meta data text spans (calories, weight, time) | Required |
| `.content .left` | Left column container | Required |
| `.content .right` | Right column container | Required |
| `.content .left p` | Cooking implements text | Required |
| `.content .left ul` | Ingredients list | Required |
| `.content .right ol` | Steps list | Required |
| `.right .note` | Recipe note | Required |
| `.quote` | Recipe quote | Required |
| `#render-status` | Render status indicator | **NOT present in HTML** — no-op |

---

## Block Types: Renderer Support vs. JSON Usage

| Block Type | Renderer Function | In Content JSON | In Continuation JSON | In `block-type-reference.json` |
|-----------|------------------|----------------|---------------------|-------------------------------|
| `intro` | `renderIntro` | 27 uses | 26 uses | Yes |
| `paragraph` | `renderParagraph` | 23 uses | 3 uses | Yes |
| `section` | `renderSection` | 162 uses | 82 uses | Yes |
| `callout` | `renderCallout` | 49 uses | 21 uses | Yes (3 variants) |
| `quote` | `renderQuote` | 26 uses | 2 uses | Yes |
| `list` | `renderList` | 62 uses | 50 uses | Yes |
| `checklist` | `renderChecklist` | 20 uses | 0 uses | Yes |
| `table` | `renderTable` | 22 uses | 23 uses | Yes |
| `grid` | `renderGrid` | 17 uses | 11 uses | Yes |
| `subsection` | `renderSubsection` | 1 use | 0 uses | Yes |

All 10 block types have both a renderer and documented usage in JSON content.

---

## Renderer Handlers with No Current JSON Usage

| Renderer | Status |
|----------|--------|
| `renderSectionDivider()` | No `section-divider` entries in `data/index.json`. CSS also hides these pages (`display: none`). Likely unused or legacy. |

---

## JSON/Content Structures Expected by JS

### Manifest entry (`data/index.json` entry)
```json
{
  "type": "cover | chapter-cover | toc | recipe | content | reference | section-divider | chapter-divider",
  "file": "path/to/file.json",
  "title": "Entry Title"
}
```

### Cover/chapter-cover JSON
```json
{ "type": "cover", "image": { "src": "...", "alt": "..." } }
```

### Recipe JSON (key fields)
```json
{
  "hero": { "image": { "src": "", "alt": "" }, "title": "", "tags": [] },
  "meta": { "calories": 0, "packedWeight": "", "cookingTime": "" },
  "content": {
    "left": { "cookingImplements": [], "ingredients": [{ "quantity": 0, "unit": "", "item": "" }] },
    "right": { "steps": [], "note": "" }
  },
  "quote": "",
  "variation": { "title": "", "content": "", "changes": { "ingredients": [], "steps": [] }, "note": "" },
  "continuation": { "tips": [], "tricks": [], "troubleshooting": [], "substitutions": [], "notes": [] }
}
```

### Content page JSON (block-based)
```json
{ "type": "page", "title": "", "section": "", "blocks": [ { "type": "...", ... } ] }
```

### Content page JSON (legacy string format — 2 files only)
```json
{ "id": "", "title": "", "content": "string", "footer": { "book": "", "page_number": null } }
```

### Chapter-divider JSON
```json
{
  "chapter": "",
  "title": "",
  "image": "",
  "design": "",
  "layout": "sidebar",
  "chapterLabel": "",
  "quote": "",
  "items": [],
  "note": { "title": "", "items": [] },
  "style": { "heroScale": 1, "cardRotation": -2.5, "cardOffsetX": 0, "cardOffsetY": 0 }
}
```

---

## Duplicate or Overlapping Functions

| Finding | Details |
|---------|---------|
| `sanitizeText` duplicates `safeString` | Both return `String(v)` for valid inputs; `sanitizeText` adds nothing new. |
| `PAGE_HEIGHT` constant defined in two functions | `renderContent` uses `970`; `buildTOC` uses `1056`. Inconsistency — needs manual review. |
| Measurement container setup is duplicated | `renderContent` and `buildTOC` both independently create hidden measurement containers with identical CSS custom property inline styles. Could be extracted. |

---

## Findings Flagged for Audit

These are observations only. No code has been changed.

| Item | Location | Notes |
|------|----------|-------|
| `sanitizeText` | `app.js` | Trivial alias for `safeString`; no added safety. Could be removed or given real behavior. |
| `FIELD_GUIDE_ICONS` dictionary | `renderContinuationPage()` | All values are `''`. Icons were never implemented or were removed. The variable is dead. |
| `sections[]` array in `renderContinuationPage` | `renderContinuationPage()` | Built but never used. Appears to be leftover from a planned TOC/nav feature. |
| `setRenderStatus()` | `app.js` | Targets `#render-status` which does not exist in HTML. Function silently does nothing. |
| `renderSectionDivider()` | `app.js` | No manifest entries call it; CSS hides the page type. |
| `countPages()` | `app.js` | Defined but does not appear to be called anywhere in current code. |
| `cd-contents-label` class | `renderChapterDivider()` | Element created with empty `textContent` and no matching CSS rule. |
| Legacy content fallback in `renderContent` | `renderContent()` | Two content files (`preface.json`, `how-to-use.json`) use old string format. |
| `PAGE_HEIGHT` inconsistency | `renderContent` vs `buildTOC` | 970 vs 1056. May cause pagination differences between content pages and TOC pages. |
| Template `template` parameter in `renderCover` | `renderCover()` | Parameter accepted but completely unused. |
| `data.hero.tag` (singular) fallback | `renderRecipe()` | Handles both `tags` array and `tag` singular field via `normalizeArray`. If both are present, `tags` takes precedence. Needs manual review of which recipes use the singular form. |

---

## scripts/export-pdf.js — Function Reference

This is a Node.js script (not browser JS). Run via CLI.

| Function | Purpose |
|----------|---------|
| `waitForPageAssets(page)` | Waits for all fonts and images to load in the Playwright browser context |
| `waitForStablePageCount(page)` | Polls `section.page` count until stable for N consecutive checks |
| `mergePdfParts(partFiles, outputFile)` | Merges chunked PDF parts into a final output using pdf-lib |
| IIFE main | Opens browser, navigates to app, exports PDF in `CHUNK_SIZE` page chunks, merges, cleans up temp files |

**Environment variables:**
- `PDF_URL` — URL to open (default: `http://localhost:5500`)
- `PDF_CHUNK_SIZE` — pages per export chunk (default: `5`)
- `PDF_MAX_PAGES` — limit export to first N pages
- `PDF_MAX_STABILIZE_CHECKS` — max polling iterations (default: `120`)
- `PDF_STABILIZE_INTERVAL_MS` — poll interval ms (default: `2000`)
- `PDF_REQUIRED_STABLE_CHECKS` — consecutive stable checks required (default: `4`)

---

## Audit Script Inputs

The following are concrete checks the future `scripts/audit-repo.js` should perform:

1. **Dead function check:** Search `app.js` for `countPages` — verify it is called somewhere or flag as unused.
2. **DOM mount point check:** Verify `index.html` contains `id="book"`, `class="page recipe"` with inline `display:none`, `class="page cover-template"`, and `id="reference-guide"`.
3. **Missing `#render-status` element:** Check that `index.html` either contains `id="render-status"` or that `setRenderStatus` is documented as intentionally no-op.
4. **Legacy content format:** Scan all files referenced as `type: content` in `data/index.json`; flag any that lack a `blocks` array (currently: `preface.json`, `how-to-use.json`).
5. **Section-divider in manifest:** Confirm zero `section-divider` type entries exist or flag if any appear without a matching CSS fix removing `display: none`.
6. **Block type validation:** For each block in all content/continuation JSONs, verify `type` is one of the 10 supported types. Log any unknown types.
7. **`sanitizeText` / `safeString` duplication:** Flag the alias and suggest consolidation.
8. **`FIELD_GUIDE_ICONS` empty values:** Flag dead icon constant.
9. **Unused `sections[]` in `renderContinuationPage`:** Flag built-but-unused array.
10. **PAGE_HEIGHT discrepancy:** Check `renderContent` (970) vs `buildTOC` (1056) — flag the inconsistency.
11. **Recipe schema completeness:** For each recipe JSON, check for required fields (`hero.title`, `meta.calories`, `content.left.ingredients`, `content.right.steps`). Flag empty arrays or all-empty strings.
12. **`cd-contents-label` CSS gap:** Confirm `.cd-contents-label` rule exists in `styles.css` or flag as missing.
13. **`render-status` CSS gap:** Confirm `.render-status`, `.render-status--ready`, `.render-status--loading` rules exist or flag as missing.
14. **Manifest file references:** For every `file` field in `data/index.json`, verify the referenced file exists on disk.
