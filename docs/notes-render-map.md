# Render Map: HTML ↔ JavaScript ↔ JSON ↔ CSS Cross-Reference

This file is a structured cross-reference designed to support the future `scripts/audit-repo.js`. All mappings are predictable and scannable. Mark findings with `[MISMATCH]`, `[UNUSED]`, `[LEGACY]`, or `[MISSING]` for automated scanning.

---

## 1. HTML Mount Points → JS Selectors

Maps each HTML element that JS depends on to its selector and current status.

| HTML Element | JS Selector | Used By | Status |
|---|---|---|---|
| `<main id="book">` | `document.getElementById('book')` | `initManifestRender()` | **Active — required** |
| `<section class="page recipe" style="display: none">` | `document.querySelector('section.page.recipe[style*="display: none"]')` | `initManifestRender()` → `renderRecipe()` | **Active — required** |
| `<section class="page cover-template">` | `document.querySelector('section.page.cover-template')` | `initManifestRender()` | **Active — required (selector null-check only)** |
| `<section id="reference-guide">` | `document.querySelector('#reference-guide')` | `initManifestRender()` | **Active — required** |
| `#render-status` | `document.getElementById('render-status')` | `setRenderStatus()` | **[MISSING] Not in HTML — function is a no-op** |
| `.page.recipe.variations` | *(no selector)* | *(not referenced)* | **[LEGACY] Unused empty element** |

### Sub-selectors within recipe template (all relative to cloned `.page.recipe`)

| Internal Selector | JS Code | Populated With |
|---|---|---|
| `.hero img` | `el.querySelector('.hero img')` | `data.hero.image.src` / `.alt` |
| `.hero .tags-container` | `el.querySelector('.hero .tags-container')` | Tag `<span class="ip-tag">` elements |
| `.hero .title` | `el.querySelector('.hero .title')` | `data.hero.title` |
| `.meta span` (index 0) | `el.querySelectorAll('.meta span')[0]` | `data.meta.calories` + " cal" |
| `.meta span` (index 1) | `el.querySelectorAll('.meta span')[1]` | `data.meta.packedWeight` |
| `.meta span` (index 2) | `el.querySelectorAll('.meta span')[2]` | `data.meta.cookingTime` |
| `.content .left` | `el.querySelector('.content .left')` | Container check |
| `.content .left p` | `left.querySelector('p')` | `cookingImplements.join(', ')` |
| `.content .left ul` | `left.querySelector('ul')` | `<li>` per ingredient |
| `.content .right` | `el.querySelector('.content .right')` | Container check |
| `.content .right ol` | `right.querySelector('ol')` | `<li>` per step |
| `.right .note` | `right.querySelector('.note')` | `data.content.right.note` |
| `.quote` | `el.querySelector('.quote')` | `data.quote` |

---

## 2. Manifest Entry Types → Renderer Functions → JSON Schema → CSS Output

### `cover` / `chapter-cover`

| Step | Value |
|------|-------|
| Manifest type | `cover`, `chapter-cover` |
| Renderer | `renderCover(data, template)` |
| JSON fields read | `data.image.src`, `data.image.alt` |
| CSS classes emitted | `page`, `cover-template` |
| CSS classes with rules | `page`, `cover-template` ✓ |
| Notes | `template` parameter unused |

---

### `recipe`

| Step | Value |
|------|-------|
| Manifest type | `recipe` |
| Renderer | `renderRecipe(data, template)` then optionally `renderContinuationPage(data, recipeName)` |
| JSON fields read | See recipe schema in `notes-js.md` |
| CSS classes emitted | `page`, `recipe`, `hero`, `tags-container`, `ip-tag`, `title-wrapper`, `title`, `meta`, `content`, `left`, `right`, `note`, `quote`, `variation-section`, `variation-tape`, `variation-section-title`, `variation-card-body`, `variation-section-body`, `field-guide-link` |
| CSS classes with rules | All listed above have CSS rules ✓ |
| Continuation classes emitted | `page-continuation`, `field-guide-page`, `field-guide-inner`, `field-guide-title` (new block path); additionally `continuation-section`, `recipe-tips`, `recipe-tricks`, `recipe-troubleshooting`, `recipe-substitutions`, `recipe-notes`, `quick-fix` (legacy fallback only) |
| CSS classes with rules | All continuation classes have CSS rules ✓ |

---

### `content`

| Step | Value |
|------|-------|
| Manifest type | `content` |
| Renderer | `renderContent(data)` → `renderBlock(block)` dispatches |
| JSON format (new) | `{ "type": "page", "title": "", "blocks": [...] }` |
| JSON format (legacy) | `{ "id": "", "title": "", "content": "string" }` — 2 files use this |
| CSS classes emitted | `page`, `page-group`, `page-title` + block-specific classes |
| Per-block classes | See Block Renderers section below |

---

### `reference`

| Step | Value |
|------|-------|
| Manifest type | `reference` |
| Renderer | Clone of `#reference-guide` static HTML element |
| JSON fields read | None (static HTML) |
| CSS classes used | `ref-header`, `ref-title`, `ref-subtitle`, `ref-section`, `ref-table`, `ref-note` |
| CSS classes with rules | All have CSS rules ✓ |

---

### `section-divider`

| Step | Value |
|------|-------|
| Manifest type | `section-divider` |
| Renderer | `renderSectionDivider(data)` |
| JSON fields read | `data.heroImage`, `data.title`, `data.style.*`, `data.note.*` |
| CSS classes emitted | `page`, `page-section-divider`, `sd-vignette`, `sd-frame`, `sd-hero-img`, `sd-title`, `sd-notecard`, `sd-notecard-heading`, `sd-notecard-list`, `sd-notecard-corner` |
| CSS classes with rules | All have CSS rules ✓ |
| Active usage | **[UNUSED]** Zero `section-divider` entries in `data/index.json` |
| CSS display issue | **[MISMATCH]** `.page-section-divider { display: none }` in CSS — these pages would be invisible even if rendered |

---

### `chapter-divider` (standard layout)

| Step | Value |
|------|-------|
| Manifest type | `chapter-divider` |
| Renderer | `renderChapterDivider(data, derivedItems)` |
| JSON fields read | `data.chapter`, `data.image`, `data.design`, `data.items`, `data.layout` |
| CSS classes emitted | `page`, `chapter-divider-page`, `cd-style-{design}`, `cd-title`, `cd-image`, `cd-contents-card`, `cd-contents-label`, `cd-contents-list` |
| CSS classes with rules | `chapter-divider-page` ✓, `cd-title` ✓, `cd-image` ✓, `cd-contents-card` ✓, `cd-contents-list` ✓ |
| Missing CSS | **[MISSING]** `.cd-contents-label` — emitted by JS but no CSS rule defined |
| `cd-style-{design}` | Dynamic class; CSS rules for variants must exist per design value. Needs manual review. |

---

### `chapter-divider` (sidebar layout — when `data.layout === 'sidebar'`)

| Step | Value |
|------|-------|
| Renderer | `renderChapterDividerSidebarLayout(data, items)` |
| JSON fields read | `data.chapterLabel`, `data.chapter`, `data.image`, `data.quote`, `items[]` |
| CSS classes emitted | `page`, `chapter-divider-page`, `chapter-divider--sidebar-layout`, `cds-sidebar`, `cds-chapter-label`, `cds-separator`, `cds-title-wrap`, `cds-title`, `cds-main`, `cds-image-zone`, `cds-image-wrap`, `cds-image`, `cds-image-divider`, `cd-contents-card`, `cds-notecard`, `cd-contents-list`, `sd-notecard-corner`, `cds-quote` |
| CSS classes with rules | All `cds-*` classes have CSS rules ✓; `cd-contents-card`, `cd-contents-list`, `sd-notecard-corner` also defined ✓ |

---

### `toc` (built dynamically, not fetched from file)

| Step | Value |
|------|-------|
| Manifest type | `toc` |
| Renderer | `buildTOC(pageStructure, entryToPageMap, nextPageNum)` |
| JSON fields read | None (derived from manifest structure and rendered page numbers) |
| CSS classes emitted | `page`, `page-title`, `toc-section-label`, `toc-list`, `toc-item`, `toc-link`, `toc-meta` |
| CSS classes with rules | All have CSS rules ✓ |
| Note | `toc` entries in manifest are placeholders (skipped during render step); TOC is generated after all content is laid out |

---

## 3. Block Renderers: JSON Field → Renderer → CSS Output

### `intro`

| JSON fields | `block.text` |
|---|---|
| Renderer | `renderIntro(block)` |
| CSS emitted | `block`, `block-intro` |
| CSS rules exist | ✓ |
| Usage count | 27 content + 26 continuation |

---

### `paragraph`

| JSON fields | `block.text` |
|---|---|
| Renderer | `renderParagraph(block)` |
| CSS emitted | `block`, `block-paragraph` |
| CSS rules exist | ✓ |
| Usage count | 23 content + 3 continuation |

---

### `section`

| JSON fields | `block.heading` (optional), `block.content` (optional) |
|---|---|
| Renderer | `renderSection(block)` |
| CSS emitted | `block`, `block-section`, `section-heading`, `section-content` |
| CSS rules exist | ✓ |
| Usage count | 162 content + 82 continuation |

---

### `callout`

| JSON fields | `block.variant` (default: `note`), `block.text` |
|---|---|
| Renderer | `renderCallout(block)` |
| CSS emitted | `block`, `block-callout`, `callout-{variant}`, `callout-text` |
| Supported variants | `note`, `tip`, `warning` |
| CSS rules exist | `callout-note` ✓, `callout-tip` ✓, `callout-warning` ✓ |
| Unknown variant handling | No validation — emits `callout-{unknown}` class silently |
| Usage count | 49 content + 21 continuation |

---

### `quote`

| JSON fields | `block.text` |
|---|---|
| Renderer | `renderQuote(block)` |
| CSS emitted | `block`, `block-quote` |
| CSS rules exist | ✓ |
| Usage count | 26 content + 2 continuation |

---

### `list`

| JSON fields | `block.variant` (default: `spaced`), `block.heading` (optional), `block.items` (array) |
|---|---|
| Renderer | `renderList(block)` |
| CSS emitted | `block-list-container`, `block-list-heading`, `block-list`, `block-list--spaced` or `block-list--compact` |
| CSS rules exist | `block-list--spaced` — no explicit rule (default styling fallback); `block-list--compact` ✓ |
| Note | `block-list--spaced` is the default variant but has no dedicated CSS rule — relies on base `.block-list` styles. Needs manual review. |
| Usage count | 62 content + 50 continuation |

---

### `checklist`

| JSON fields | `block.items` (array of strings) |
|---|---|
| Renderer | `renderChecklist(block)` |
| CSS emitted | `block`, `block-checklist`, `checklist-item`, `checkbox` |
| CSS rules exist | ✓ |
| Usage count | 20 content + 0 continuation |

---

### `table`

| JSON fields | `block.headers` (array, optional), `block.rows` (array of arrays) |
|---|---|
| Renderer | `renderTable(block)` |
| CSS emitted | `block`, `block-table-wrapper`, `block-table` |
| CSS rules exist | ✓ |
| Usage count | 22 content + 23 continuation |

---

### `grid`

| JSON fields | `block.columns` (number, default: 2), `block.items` (array of block objects) |
|---|---|
| Renderer | `renderGrid(block)` |
| CSS emitted | `block`, `block-grid` (with `--grid-columns` inline CSS var), `grid-column` |
| CSS rules exist | ✓ |
| Recursive | Yes — each item is passed to `renderBlock()` |
| Usage count | 17 content + 11 continuation |

---

### `subsection`

| JSON fields | `block.title` (optional), `block.content` (array of block objects) |
|---|---|
| Renderer | `renderSubsection(block)` |
| CSS emitted | `block`, `block-subsection`, `block-subsection-title` |
| CSS rules exist | ✓ |
| Recursive | Yes |
| Usage count | 1 content + 0 continuation |
| Flag | Very low usage — `subsection` is documented in `block-type-reference.json` but almost never used. |

---

## 4. CSS Classes Emitted by JS — Verification Against styles.css

| CSS Class | Emitted By | CSS Rule | Status |
|---|---|---|---|
| `page` | All renderers | ✓ | OK |
| `page-group` | `renderContent` | ✓ (`.page-group { display: contents }`) | OK |
| `page-continuation` | `renderContinuationPage` | ✓ | OK |
| `page-title` | `renderContent`, `buildTOC` | ✓ | OK |
| `page-number` | `addPageFooter` | ✓ | OK |
| `render-status` | `setRenderStatus` | **[MISSING]** No CSS rule | Mismatch |
| `render-status--ready` | `setRenderStatus` | **[MISSING]** No CSS rule | Mismatch |
| `render-status--loading` | `setRenderStatus` | **[MISSING]** No CSS rule | Mismatch |
| `page-section-divider` | `renderSectionDivider` | ✓ but `display: none` | Functional mismatch |
| `chapter-divider-page` | `renderChapterDivider` | ✓ but `display: none` | Note: display is overridden by layout variants |
| `chapter-divider--sidebar-layout` | `renderChapterDividerSidebarLayout` | ✓ (`display: flex`) | OK |
| `field-guide-page` | `renderContinuationPage` | ✓ | OK |
| `ip-tag` | `renderRecipe` | ✓ | OK |
| `variation-section` | `renderRecipe` | ✓ | OK |
| `variation-tape` | `renderRecipe` | ✓ (`.variation-tape { display: none }`) | OK — intentionally hidden |
| `variation-section-title` | `renderRecipe` | ✓ | OK |
| `variation-card-body` | `renderRecipe` | ✓ | OK |
| `variation-section-body` | `renderRecipe` | ✓ | OK |
| `field-guide-link` | `renderRecipe` | ✓ | OK |
| `field-guide-inner` | `renderContinuationPage` | ✓ | OK |
| `field-guide-header` | `renderContinuationPage` | ✓ | OK |
| `field-guide-title` | `renderContinuationPage` | ✓ | OK |
| `continuation-section` | `renderContinuationSubsection` | ✓ | OK |
| `recipe-tips` | `renderContinuationPage` | **[MISSING]** No CSS rule | Needs review |
| `recipe-tricks` | `renderContinuationPage` | **[MISSING]** No CSS rule | Needs review |
| `recipe-troubleshooting` | `renderContinuationPage` | **[MISSING]** No CSS rule | Needs review |
| `recipe-substitutions` | `renderContinuationPage` | **[MISSING]** No CSS rule | Needs review |
| `recipe-notes` | `renderContinuationPage` | **[MISSING]** No CSS rule | Needs review |
| `quick-fix` | `renderContinuationPage` | ✓ | OK |
| `block` | All block renderers | ✓ | OK |
| `block-intro` | `renderIntro` | ✓ | OK |
| `block-paragraph` | `renderParagraph` | ✓ | OK |
| `block-section` | `renderSection` | ✓ | OK |
| `section-heading` | `renderSection` | ✓ | OK |
| `section-content` | `renderSection` | ✓ | OK |
| `block-callout` | `renderCallout` | ✓ | OK |
| `callout-note` | `renderCallout` | ✓ | OK |
| `callout-tip` | `renderCallout` | ✓ | OK |
| `callout-warning` | `renderCallout` | ✓ | OK |
| `callout-text` | `renderCallout` | ✓ | OK |
| `block-quote` | `renderQuote` | ✓ | OK |
| `block-list-container` | `renderList` | ✓ | OK |
| `block-list-heading` | `renderList` | ✓ | OK |
| `block-list` | `renderList` | ✓ | OK |
| `block-list--spaced` | `renderList` | **[MISSING]** No dedicated rule (falls through to `.block-list`) | Needs review |
| `block-list--compact` | `renderList` | ✓ | OK |
| `block-subsection` | `renderSubsection` | ✓ | OK |
| `block-subsection-title` | `renderSubsection` | ✓ | OK |
| `block-checklist` | `renderChecklist` | ✓ (via `@media print` and base) | OK |
| `checklist-item` | `renderChecklist` | ✓ | OK |
| `checkbox` | `renderChecklist` | ✓ | OK |
| `block-table-wrapper` | `renderTable` | ✓ | OK |
| `block-table` | `renderTable` | ✓ | OK |
| `block-grid` | `renderGrid` | ✓ | OK |
| `grid-column` | `renderGrid` | ✓ | OK |
| `cd-title` | `renderChapterDivider` | ✓ | OK |
| `cd-image` | `renderChapterDivider` | ✓ | OK |
| `cd-contents-card` | `renderChapterDivider` | ✓ | OK |
| `cd-contents-label` | `renderChapterDivider` | **[MISSING]** No CSS rule | Mismatch |
| `cd-contents-list` | `renderChapterDivider` | ✓ | OK |
| `cd-style-{design}` | `renderChapterDivider` | **[MISSING]** No CSS rules for `cd-style-*` variants found | Needs manual review |
| `cds-sidebar` | `renderChapterDividerSidebarLayout` | ✓ | OK |
| `cds-chapter-label` | `renderChapterDividerSidebarLayout` | ✓ | OK |
| `cds-separator` | `renderChapterDividerSidebarLayout` | ✓ | OK |
| `cds-title-wrap` | `renderChapterDividerSidebarLayout` | ✓ | OK |
| `cds-title` | `renderChapterDividerSidebarLayout` | ✓ | OK |
| `cds-main` | `renderChapterDividerSidebarLayout` | ✓ | OK |
| `cds-image-zone` | `renderChapterDividerSidebarLayout` | ✓ | OK |
| `cds-image-wrap` | `renderChapterDividerSidebarLayout` | ✓ | OK |
| `cds-image` | `renderChapterDividerSidebarLayout` | ✓ | OK |
| `cds-image-divider` | `renderChapterDividerSidebarLayout` | ✓ | OK |
| `cds-notecard` | `renderChapterDividerSidebarLayout` | ✓ | OK |
| `cds-quote` | `renderChapterDividerSidebarLayout` | ✓ | OK |
| `sd-vignette` | `renderSectionDivider` | ✓ | OK (but page hidden) |
| `sd-frame` | `renderSectionDivider` | ✓ | OK (but page hidden) |
| `sd-hero-img` | `renderSectionDivider` | ✓ | OK (but page hidden) |
| `sd-title` | `renderSectionDivider` | ✓ | OK (but page hidden) |
| `sd-notecard` | `renderSectionDivider` | ✓ | OK (but page hidden) |
| `sd-notecard-heading` | `renderSectionDivider` | ✓ | OK |
| `sd-notecard-list` | `renderSectionDivider` | ✓ | OK |
| `sd-notecard-corner` | `renderSectionDivider` + `renderChapterDivider*` | ✓ | OK — shared across both renderers |
| `toc-section-label` | `buildTOC` | ✓ | OK |
| `toc-list` | `buildTOC` | ✓ | OK |
| `toc-item` | `buildTOC` | ✓ | OK |
| `toc-link` | `buildTOC` | ✓ | OK |
| `toc-meta` | `buildTOC` | ✓ | OK |

---

## 5. JSON Block Types: Renderer Support vs. Actual Usage

| Block Type | Renderer | Content JSON | Continuation JSON | Reference Doc | Assessment |
|---|---|---|---|---|---|
| `intro` | `renderIntro` | 27 | 26 | Yes | Active |
| `paragraph` | `renderParagraph` | 23 | 3 | Yes | Active |
| `section` | `renderSection` | 162 | 82 | Yes | Active |
| `callout` | `renderCallout` | 49 | 21 | Yes | Active |
| `quote` | `renderQuote` | 26 | 2 | Yes | Active |
| `list` | `renderList` | 62 | 50 | Yes | Active |
| `checklist` | `renderChecklist` | 20 | 0 | Yes | Active |
| `table` | `renderTable` | 22 | 23 | Yes | Active |
| `grid` | `renderGrid` | 17 | 11 | Yes | Active |
| `subsection` | `renderSubsection` | 1 | 0 | Yes | Low usage; documented but rarely used |

All supported block types have at least one usage in actual JSON content. No orphaned renderers among block types.

---

## 6. Manifest Types: Renderer Support vs. Actual Usage

| Manifest Type | Renderer Function | Manifest Count | Assessment |
|---|---|---|---|
| `chapter-cover` | `renderCover` | 1 | Active |
| `cover` | `renderCover` | 9 | Active |
| `toc` | `buildTOC` (dynamic) | 2 | Active |
| `chapter-divider` | `renderChapterDivider` | 9 | Active |
| `content` | `renderContent` | 28 | Active (2 legacy format) |
| `recipe` | `renderRecipe` | 46 | Active |
| `reference` | HTML clone | 1 | Active |
| `section-divider` | `renderSectionDivider` | **0** | **[UNUSED]** Renderer exists, zero manifest entries |

---

## 7. Mismatches Summary

### HTML ↔ JS Mismatches

| # | Type | Description |
|---|------|-------------|
| 1 | `[MISSING]` | `#render-status` referenced by JS (`setRenderStatus`) but absent from HTML. Function is no-op. |
| 2 | `[LEGACY]` | `section.page.recipe.variations` present in HTML but never selected or used by JS. |

### JS ↔ CSS Mismatches

| # | Type | Class | Description |
|---|------|-------|-------------|
| 3 | `[MISSING]` | `render-status` | Emitted by JS but no CSS rule |
| 4 | `[MISSING]` | `render-status--ready` | Emitted by JS but no CSS rule |
| 5 | `[MISSING]` | `render-status--loading` | Emitted by JS but no CSS rule |
| 6 | `[MISSING]` | `cd-contents-label` | Emitted by JS (`renderChapterDivider`) but no CSS rule |
| 7 | `[MISSING]` | `block-list--spaced` | Emitted as default variant but no dedicated CSS rule (falls through to base `.block-list`) |
| 8 | `[MISSING]` | `recipe-tips` | Emitted by continuation renderer, no CSS rule |
| 9 | `[MISSING]` | `recipe-tricks` | Emitted by continuation renderer, no CSS rule |
| 10 | `[MISSING]` | `recipe-troubleshooting` | Emitted by continuation renderer, no CSS rule |
| 11 | `[MISSING]` | `recipe-substitutions` | Emitted by continuation renderer, no CSS rule |
| 12 | `[MISSING]` | `recipe-notes` | Emitted by continuation renderer, no CSS rule |
| 13 | `[MISMATCH]` | `page-section-divider` | Has CSS rule but `display: none` — pages never visible |
| 14 | `[MISMATCH]` | `cd-style-{design}` | Emitted dynamically but no matching `cd-style-*` CSS rules found |

### JS ↔ JSON Mismatches

| # | Type | Description |
|---|------|-------------|
| 15 | `[LEGACY]` | `renderContent` fallback handles string `data.content`; 2 files (`preface.json`, `how-to-use.json`) still use this format |
| 16 | `[UNUSED]` | `sections[]` array built inside `renderContinuationPage` but never used |
| 17 | `[UNUSED]` | `FIELD_GUIDE_ICONS` object has all empty string values — icons never render |
| 18 | `[INCONSISTENCY]` | `PAGE_HEIGHT` = 970 in `renderContent` vs 1056 in `buildTOC` — different pagination math |

### Renderer ↔ Manifest Mismatches

| # | Type | Description |
|---|------|-------------|
| 19 | `[UNUSED]` | `renderSectionDivider` coded but zero `section-divider` manifest entries |
| 20 | `[UNUSED]` | `countPages()` function defined but never appears to be called |

---

## 8. Likely Legacy Rendering Paths

| Path | Evidence |
|------|---------|
| `renderSectionDivider` | Zero manifest entries; CSS hides page type; renderer exists but is unreachable |
| Legacy string content in `renderContent` | Two content files (`preface.json`, `how-to-use.json`) use old format; all others use `blocks` array |
| `.page.recipe.variations` template in HTML | Explicitly commented as "removed - now dynamic"; empty element |
| `coverTemplate` parameter in `renderCover` | Parameter passed in but not used; new element always created fresh |

---

## 9. Likely Unused Block Rendering Logic

| Item | Evidence |
|------|---------|
| `subsection` block renderer | 1 usage in all content files combined; documented but not used in practice |
| `checklist` in continuations | 0 continuation usages; only used in standard content pages |

---

## 10. Likely Missing Renderer Support

No block types found in JSON content are missing a renderer. All 10 supported types are actively used. No unknown block types were detected in the scanned JSON.

The `section-divider` JSON schema (with fields like `heroImage`, `note.title`, `note.items`, `style.heroScale`, etc.) has no corresponding JSON data files on disk. If `section-divider` pages are ever added back to the manifest, matching JSON files will need to be created.

---

## 11. Audit Script Inputs

Concrete checks for `scripts/audit-repo.js` derived from this cross-reference:

### HTML Checks
1. Assert `id="book"` exists in `index.html`.
2. Assert `section.page.recipe` with inline `display: none` exists.
3. Assert `section.page.cover-template` exists.
4. Assert `id="reference-guide"` exists.
5. Flag `section.page.recipe.variations` as `[LEGACY]` if present.
6. Flag absence of `id="render-status"` (or flag `setRenderStatus` as intentionally no-op).
7. Detect inline `style=` attributes on non-template elements; suggest moving to CSS.

### JS ↔ CSS Checks
8. For each class name emitted by JS renderers, search `styles.css` for a matching selector rule.
9. Flag: `render-status`, `render-status--ready`, `render-status--loading` — no CSS rules.
10. Flag: `cd-contents-label` — no CSS rule.
11. Flag: `block-list--spaced` — no dedicated rule (may be intentional fallback; needs manual review).
12. Flag: `recipe-tips`, `recipe-tricks`, `recipe-troubleshooting`, `recipe-substitutions`, `recipe-notes` — no CSS rules.
13. Flag: `cd-style-*` dynamic classes — no CSS rules for any variant.
14. Flag: `.page-section-divider { display: none }` — hidden page type with active renderer.

### JSON ↔ Renderer Checks
15. For all content files referenced in `data/index.json` as `type: content`, confirm each has `blocks` array. Flag those with only `content` string field as `[LEGACY]`.
16. For all block objects in all JSON files, assert `type` field is one of: `intro`, `paragraph`, `section`, `callout`, `quote`, `list`, `checklist`, `table`, `grid`, `subsection`.
17. For `callout` blocks, assert `variant` is one of: `note`, `tip`, `warning` (or absent — defaults to `note`).
18. Check all `data/index.json` `file` references exist on disk.
19. Check for zero `section-divider` type entries in manifest; if found, flag `renderSectionDivider` as re-activated and verify CSS `display: none` is removed.
20. Check `PAGE_HEIGHT` value inconsistency: `renderContent` uses 970, `buildTOC` uses 1056.

### Dead Code Checks
21. Confirm `countPages()` is called somewhere in `app.js`; if not, flag as `[UNUSED]`.
22. Flag `FIELD_GUIDE_ICONS` all-empty values in `renderContinuationPage`.
23. Flag `sections[]` array built but not used in `renderContinuationPage`.
24. Flag `sanitizeText` as trivial alias of `safeString`.
25. Flag `template` parameter in `renderCover` as unused.

### Recipe Schema Checks
26. For each recipe JSON, verify required fields are non-empty: `hero.title`, `hero.tags` contains at least one item, `content.left.ingredients` is non-empty, `content.right.steps` contains at least one non-empty string.
27. For each recipe JSON, verify `variation` block — if `variation.changes.ingredients` has entries, each entry has `action` field that is `add`, `remove`, or `substitute`.
