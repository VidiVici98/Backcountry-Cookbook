# Audit Rules

Rules and configuration for the automated repository audit (`scripts/audit-repo.js`). This file is the authoritative spec the script must implement. Source docs are reference inputs — do not audit or modify them.

---

## 1. Purpose

The audit script scans active production source files for quality issues: dead code, placeholder content, missing assets, CSS/JS mismatches, and structural violations. It produces two output reports per run and optionally applies high-confidence automated fixes to CSS, JavaScript (review markers only), and HTML (review markers only). JSON and assets are never modified.

---

## 2. Source-of-Truth Docs

These files are reference material for the script. They define expected behavior, schema, and component structure. They are **not scan targets** and must not be modified by the script.

| File | Role |
|------|------|
| `docs/notes-js.md` | JS architecture, function inventory, render pipeline, expected DOM selectors |
| `docs/notes-html.md` | HTML structure, mount points, templates, protected elements |
| `docs/notes-css.md` | CSS section structure, flagging conventions, class inventory |
| `docs/notes-render-map.md` | Cross-reference: HTML mounts ↔ JS renderers ↔ JSON fields ↔ CSS classes emitted |
| `docs/block-type-reference.json` | Canonical list of supported block types and their required/optional fields |

---

## 3. Active Scan Targets

A thing counts as **actively used** only if it is referenced from one of these files or folders. References from anywhere else (docs, comments, ignored folders) do not count as active usage.

| Target | Type |
|--------|------|
| `app.js` | JavaScript — main renderer |
| `index.html` | HTML — application shell |
| `styles.css` | CSS — all styles |
| `data/index.json` | JSON — manifest |
| `data/recipes/` | JSON — recipe pages |
| `data/content/` | JSON — content pages |
| `data/covers/` | JSON — cover pages |
| `assets/images/` | Image assets |
| `assets/icons/` | Icon assets |
| `assets/fonts/` | Font assets |

---

## 4. Ignored Areas

These paths must be completely excluded from all scans. References originating from these paths do not count as active usage for any category.

```
node_modules/
.git/
.venv/
.cache/
exports/
experiments/
dist/
build/
```

Any generated output folder, temporary folder, or cache folder is also excluded. If `experiments/` exists it must not contribute to active usage counts for assets, CSS selectors, JS functions, JSON block types, or manifest entries.

---

## 5. Report Outputs

The script generates exactly two output files per run. Both are overwritten on every run — git history handles version control.

| File | Format | Contents |
|------|--------|----------|
| `docs/audit-report.md` | Markdown | Human-readable findings grouped by category, sorted by confidence |
| `docs/audit-report.json` | JSON | Machine-readable findings array with structured fields for tooling |

### JSON report record schema (per finding)

```json
{
  "id": "unique-slug",
  "category": "css | js | html | json | asset",
  "confidence": "High confidence | Medium confidence | Low confidence",
  "type": "unused | placeholder | missing | mismatch | legacy | duplicate | marker-only",
  "file": "relative/path/to/file.ext",
  "line": 42,
  "description": "Human-readable description of the finding",
  "autoFixed": true,
  "fixApplied": "Description of what was changed, or null"
}
```

---

## 6. Confidence Levels

Use exactly three levels. Do not invent sub-levels or qualified variants.

| Level | Meaning | Allowed Auto-Actions |
|-------|---------|---------------------|
| **High confidence** | Verified by cross-referencing at least two sources (e.g. class emitted in JS + confirmed absent from CSS). No ambiguity. | CSS: auto-comment. JS/HTML: insert review marker. |
| **Medium confidence** | Pattern match strong but not fully verified across all sources. May have an alternate explanation. | Report only. No auto-edit. |
| **Low confidence** | Speculative, based on name matching or limited context. Needs manual review before any action. | Report only. Flag as "Needs manual review." |

---

## 7. Marker and Comment Wording

### CSS auto-comment format

Wrap commented-out CSS with structured markers so they are easily found and reverted:

```css
/* AUDIT: auto-commented — <reason> [High confidence] */
/* <original declaration or ruleset here> */
/* END AUDIT */
```

For multi-line rulesets, wrap the entire block:

```css
/* AUDIT: auto-commented — duplicate ruleset [High confidence] */
/*
.selector {
  property: value;
}
*/
/* END AUDIT */
```

### JS review marker format

Insert a single-line comment immediately before the suspicious code. Do not wrap the code in a block comment. Do not disable the code.

```js
/* AUDIT: <reason> [<confidence>] — manual review required */
```

Example:

```js
/* AUDIT: suspected unused function — not called from any active file [High confidence] — manual review required */
function countPages(el) {
```

### HTML review marker format

Insert an HTML comment immediately before the suspicious element. Do not disable the markup.

```html
<!-- AUDIT: <reason> [<confidence>] — manual review required -->
```

Example:

```html
<!-- AUDIT: legacy empty template — comment says "removed - now dynamic", no JS selector targets this [High confidence] — manual review required -->
<section class="page recipe variations" style="display: none;"></section>
```

### Existing flagging convention (from `docs/notes-css.md`)

The project already uses these inline CSS comment patterns. The audit script must respect and not duplicate them:

- `/* **to remove** <reason> */` — marks a rule for deletion
- `/* **suggested update - <value> */` — marks a suggested change

Do not overwrite these existing markers with AUDIT markers if they already exist on the same line or block.

---

## 8. CSS Audit Rules

### 8.1 Auto-comment (High confidence required)

The following are the only categories where the script may directly modify `styles.css`:

| Finding Type | Action |
|---|---|
| Duplicate declaration inside the same ruleset (same property declared twice, second overrides first) | Comment out the first (overridden) declaration |
| Overridden declaration inside the same ruleset (a later declaration in the same block makes an earlier one inert) | Comment out the earlier (overridden) declaration |
| Exact duplicate identical ruleset (same selector + same declarations block appearing twice) | Comment out the second occurrence |
| Unused CSS custom property defined in `:root` confirmed unused in all active scan targets | Comment out the `--property-name: value` line |
| CSS declaration referencing a missing asset file, where the declaration can be isolated to a single property | Comment out that property declaration |

### 8.2 Report only (do not auto-comment)

All of the following are **report-only** regardless of confidence level:

- Suspected unused selectors (a selector that has no matching element in HTML, and whose class is not emitted by JS)
- Selector conflicts across separate rulesets
- Specificity conflicts
- Media-query conflicts
- Any selector or class likely tied to JS-generated classes (see Section 14 for the protected list)
- Anything uncertain about print behavior (`@media print`, `break-*`, `page-break-*`)

### 8.3 JS-emitted class protection

Never auto-comment any CSS selector or rule for a class that appears in the JS-emitted class inventory. See Section 14 for the full list. When in doubt, treat as protected.

### 8.4 Known mismatches to check

From `docs/notes-render-map.md`:

| Class | Issue |
|-------|-------|
| `render-status` | Emitted by JS, no CSS rule — report as Medium confidence (element is also missing from HTML) |
| `render-status--ready` | Same |
| `render-status--loading` | Same |
| `cd-contents-label` | Emitted by JS, no CSS rule — High confidence missing rule |
| `block-list--spaced` | Default variant, no dedicated rule — Low confidence (may be intentional fallback) |
| `recipe-tips` | Emitted by JS, no CSS rule — Medium confidence (continuation subsection scoping classes) |
| `recipe-tricks` | Same |
| `recipe-troubleshooting` | Same |
| `recipe-substitutions` | Same |
| `recipe-notes` | Same |
| `.page-section-divider { display: none }` | JS renders these pages but CSS hides them; zero manifest entries — Medium confidence mismatch |
| `cd-style-{design}` | Dynamic class, no CSS rules for any `cd-style-*` variant found — Low confidence (may be intentional) |

---

## 9. JavaScript Audit Rules

### 9.1 Never modify behavior

The script must never:
- Wrap JS code in a real block comment that disables it
- Delete, move, or rewrite any JS function
- Change any logic, condition, default value, or expression

### 9.2 Auto-insert review markers (all confidence levels)

Insert a `/* AUDIT: … */` marker immediately before the item. Confidence level is included in the marker text.

| Finding Type | Wording Template |
|---|---|
| Suspected unused function | `/* AUDIT: suspected unused function — no call found in active files [<confidence>] — manual review required */` |
| Exact duplicate function | `/* AUDIT: duplicate function — identical to <other location> [High confidence] — manual review required */` |
| Old or legacy renderer path | `/* AUDIT: legacy renderer path — <reason> [<confidence>] — manual review required */` |
| Deprecated/debug/test-only code | `/* AUDIT: <deprecated|debug|test-only> code — <reason> [<confidence>] — manual review required */` |
| Renderer not tied to active block types | `/* AUDIT: renderer for unused block type — not found in active JSON [<confidence>] — manual review required */` |
| Constant or helper with no references | `/* AUDIT: unreferenced constant or helper — no usage found in active files [<confidence>] — manual review required */` |
| Code supporting a removed/undocumented block structure | `/* AUDIT: supports removed or undocumented structure — <reason> [<confidence>] — manual review required */` |

### 9.3 Known findings to mark

From `docs/notes-js.md` and `docs/notes-render-map.md`:

| Item | Location | Confidence | Marker reason |
|---|---|---|---|
| `countPages(el)` | `app.js` | High confidence | No call found in any active file |
| `setRenderStatus()` | `app.js` | High confidence | Targets `#render-status` which is absent from HTML; silently no-ops |
| `renderSectionDivider()` | `app.js` | High confidence | Zero `section-divider` entries in manifest; renderer is unreachable |
| `FIELD_GUIDE_ICONS` constant | `renderContinuationPage()` in `app.js` | High confidence | All values are `''`; icons never render; constant is dead |
| `sections[]` array inside `renderContinuationPage` | `app.js` | High confidence | Built but never referenced or used in output |
| `sanitizeText` function | `app.js` | Medium confidence | Trivial alias for `safeString` with no added behavior |
| `template` parameter in `renderCover` | `app.js` | Medium confidence | Parameter accepted but never read |
| `PAGE_HEIGHT` value inconsistency | `renderContent` vs `buildTOC` | Medium confidence | `970` vs `1056` — different pagination math, not a duplicate but a logical inconsistency; report only |

### 9.4 Do not mark

- Any function in the active render pipeline (see Section 14 for the protected list)
- Any function called by `initManifestRender()`, `buildTOC()`, `renderContent()`, or `renderBlock()`
- Any block renderer function for a type that exists in `docs/block-type-reference.json`

---

## 10. HTML Audit Rules

### 10.1 Never modify behavior

The script must never:
- Remove any HTML element
- Disable any HTML with comments that wrap the element
- Move, rename, or restructure any element that a JS selector depends on

### 10.2 Auto-insert review markers

Insert an `<!-- AUDIT: … -->` comment immediately before the flagged element. Do not wrap or enclose the element.

| Finding Type | Wording Template |
|---|---|
| Legacy empty template | `<!-- AUDIT: legacy empty template — <reason> [<confidence>] — manual review required -->` |
| Redundant container not used by JS or CSS | `<!-- AUDIT: redundant container — not referenced by JS or CSS [<confidence>] — manual review required -->` |
| Static markup replaced by JS rendering | `<!-- AUDIT: static markup — replaced by JS rendering [<confidence>] — manual review required -->` |
| Placeholder or sample markup | `<!-- AUDIT: placeholder/sample markup — <reason> [<confidence>] — manual review required -->` |
| Duplicate static section | `<!-- AUDIT: duplicate static section — identical to <other location> [<confidence>] — manual review required -->` |

### 10.3 Known findings to mark

From `docs/notes-html.md`:

| Element | Confidence | Marker reason |
|---|---|---|
| `<section class="page recipe variations" style="display: none;">` | High confidence | Empty; comment says "removed - now dynamic"; no JS selector targets it |
| Inline `style="padding: 0px;"` on `#reference-guide` | Low confidence | Cosmetic inline style; should be a CSS rule; but may be intentional |
| Inline `transform` styles on `.meta img` | Low confidence | Hardcoded positioning in HTML; may be intentional for print precision |

### 10.4 Protected elements — never mark or touch

| Element | Selector | Reason |
|---|---|---|
| `<main id="book">` | `#book` | Primary JS mount point |
| `<section class="page recipe" style="display: none">` (and all its children) | `section.page.recipe[style*="display: none"]` | Recipe template cloned by JS; internal structure required |
| `<section class="page cover-template">` | `section.page.cover-template` | Required as non-null querySelector result |
| `<section id="reference-guide">` | `#reference-guide` | Clone source for reference pages |

---

## 11. JSON Audit Rules

### 11.1 Never modify JSON

The script must never edit, reformat, reorder, add, or remove content from any JSON file. All JSON findings are **report-only**.

### 11.2 Files treated as known templates/reference (skip placeholder checks)

| File | Reason |
|------|--------|
| `data/recipes/0-recipe-template.json` | Explicit template; placeholder values intentional |
| `docs/block-type-reference.json` | Reference documentation; not a content file |

All other JSON files in `data/recipes/`, `data/content/`, `data/covers/`, and `data/index.json` are treated as active content and must not contain placeholders.

### 11.3 Placeholder definition

A placeholder is any value that does not represent final expected content for its field. Flag any of the following:

```
""  (empty string)
null
[]  (empty array where content is expected)
TODO
TBD
TK
placeholder
lorem
ipsum
coming soon
sample
example
draft
fixme
xxx
0   (numeric zero where field expects a real nonzero value)
obviously fake filler (e.g. "Title", "Item 1", "Step 1", "Note here")
generic template text copied verbatim from the template file
```

### 11.4 Recipe JSON checks (`data/recipes/*.json`, excluding `0-recipe-template.json`)

Required fields and validations:

| Field | Check |
|-------|-------|
| `hero.image.src` | Non-empty string; referenced file must exist in `assets/images/` |
| `hero.image.alt` | Non-empty string (warn if empty; alt text matters for PDF accessibility) |
| `hero.title` | Non-empty string; not a placeholder |
| `hero.tags` | Array; at least one non-empty tag string (or `hero.tag` singular — both handled) |
| `meta.calories` | Nonzero number |
| `meta.packedWeight` | Non-empty string |
| `meta.cookingTime` | Non-empty string |
| `content.left.cookingImplements` | Non-empty array of strings |
| `content.left.ingredients` | Non-empty array; each item has `quantity`, `unit`, `item` fields; none should be empty/zero placeholders |
| `content.right.steps` | Non-empty array; each step is a non-empty string |
| `content.right.note` | Optional; if present, flag if clearly a placeholder |
| `quote` | Optional; flag if empty string (treat as intentional absence only if clearly structural) |
| `variation` | If present, check `title`, `content` or `changes` sub-fields for placeholders |
| `variation.changes.ingredients[].action` | Must be `add`, `remove`, or `substitute` if present |
| `continuation.tips` | If present: each item must be non-empty string or valid block object |
| `continuation.tricks` | Same |
| `continuation.troubleshooting` | Same |
| `continuation.notes` | Same |
| `continuation.substitutions` | Each item must have `ingredient` (string) and `alternatives` (non-empty array) |

### 11.5 Content JSON checks (`data/content/**/*.json`)

| Field | Check |
|-------|-------|
| `type` | Must be `"page"` for block-based files; or `"id"` field present for legacy string format |
| `title` | Non-empty string |
| `blocks` | Non-empty array (for block-based files); flag if empty |
| `blocks[].type` | Must be one of the 10 supported types: `intro`, `paragraph`, `section`, `callout`, `quote`, `list`, `checklist`, `table`, `grid`, `subsection` |
| `blocks[].text` | Required for `intro`, `paragraph`, `quote`; must be non-empty |
| `callout.variant` | Must be `note`, `tip`, or `warning` if present |
| `list.items` | Must be a non-empty array |
| `table.rows` | Must be a non-empty array of arrays |
| `grid.items` | Must be a non-empty array of block objects |
| `subsection.content` | Must be a non-empty array of block objects |
| Legacy format (`content` string field) | Report as `[LEGACY]`; do not flag text content as placeholder unless clearly fake |

Validate nested blocks recursively (blocks inside `grid.items`, `subsection.content`).

### 11.6 Cover JSON checks (`data/covers/*.json`)

| Field | Check |
|-------|-------|
| `type` | Must be `"cover"` |
| `image.src` | Non-empty string; referenced file must exist in `assets/images/` |
| `image.alt` | Non-empty string (warn if empty) |

### 11.7 Manifest checks (`data/index.json`)

| Check | Rule |
|-------|------|
| Entry `type` | Must be one of: `cover`, `chapter-cover`, `toc`, `recipe`, `content`, `reference`, `section-divider`, `chapter-divider` |
| Entry `file` | If present, file must exist on disk |
| Entry `title` | Must be non-empty string |
| `section-divider` entries | Flag as `[UNUSED]` — no JSON data files exist for this type |
| Duplicate `title` values | Report; may be intentional (e.g. chapter cover + chapter divider sharing title) but flag for review |

### 11.8 Duplicate/structural checks across JSON files

- Flag duplicate `hero.title` values across recipe files (two recipes with the same title is likely a copy/paste error)
- Flag `id` field collisions across content files where `id` is present
- Flag any recipe file where all `content.right.steps` are empty strings (the full steps array is blank)

---

## 12. Placeholder Rules

A placeholder is defined in Section 11.3. Apply these rules uniformly across all active JSON:

- Flag at the field level, not the file level. A file may have one placeholder field without the whole file being invalid.
- Report the finding with the field path, actual value, and why it is flagged.
- Do not flag fields that are legitimately optional and empty when the schema allows absence (e.g. a recipe with no `quote` field at all is fine; a recipe with `"quote": ""` is a placeholder unless that is a documented structural sentinel).
- `0` in `meta.calories` is a placeholder. Calorie data is required.
- An empty `tags` array (`[]`) is a placeholder unless the schema explicitly documents it as optional.
- Steps array where every element is `""` is a placeholder — the recipe has no content.

---

## 13. Asset Audit Rules

### 13.1 No file operations

Assets are **report-only**. The script must never delete, move, rename, compress, or convert any file.

### 13.2 Missing asset checks

Scan all active source files for asset references and verify each referenced file exists on disk:

| Source | Reference patterns to scan |
|--------|--------------------------|
| `styles.css` | `url(...)` values |
| `index.html` | `src=`, `href=` attributes |
| `app.js` | String literals ending in image/icon/font extensions |
| `data/recipes/*.json` | `hero.image.src` |
| `data/covers/*.json` | `image.src` |
| `data/content/**/*.json` | Any `src` field inside block objects |

For each reference: resolve relative to the file's location, check existence, report if missing.

If a missing asset reference is inside an isolated CSS declaration (e.g. `background-image: url(...)`), the declaration may be auto-commented as a High-confidence CSS fix. The asset file itself is never touched.

### 13.3 Unused asset checks

An asset is unused if it is not referenced from any active scan target (see Section 3). References from comments, docs, or ignored folders do not count.

Report unused assets with Medium confidence (the script cannot know about runtime-constructed paths). Flag as Low confidence if the filename pattern suggests it is part of a numbered series (e.g. `image-04.png` where `image-01.png` through `image-03.png` are used).

### 13.4 Duplicate and conflict checks

| Check | Rule |
|-------|------|
| Duplicate basenames | Two files with the same name in different subdirectories — report |
| Same basename, different extensions | e.g. `banner.png` and `banner.svg` — report; may be intentional replacement |
| Case mismatch | File is `Grain.svg` but referenced as `grain.svg` — report as High confidence on case-sensitive systems |

### 13.5 Image quality checks (report-only, Low confidence unless clearly obvious)

| Check | Rule |
|-------|------|
| Suspiciously large file | File > 2 MB — flag with dimensions and byte size if obtainable |
| Transparent PNG with no meaningful transparency | Needs manual review |
| Huge transparent canvas with tiny visible content | Needs manual review |

---

## 14. Protected Items

The script must never auto-comment, disable, delete, mark as unused, or modify these items. List is derived from active render pipeline documentation (`docs/notes-js.md`, `docs/notes-html.md`, `docs/notes-render-map.md`).

### Protected HTML elements

| Element | Reason |
|---------|--------|
| `<main id="book">` | JS mount point |
| `<section class="page recipe" style="display: none">` and all children | Recipe template |
| `<section class="page cover-template">` | Cover template selector target |
| `<section id="reference-guide">` | Reference page clone source |

### Protected JS functions

| Function | Reason |
|----------|--------|
| `loadManifest()` | Active loader |
| `loadJSON()` | Active loader |
| `safeString()` | Active helper, used throughout |
| `normalizeArray()` | Active helper |
| `hasContinuationContent()` | Active guard |
| `renderCover()` | Active renderer |
| `renderRecipe()` | Active renderer |
| `renderContinuationSubsection()` | Active renderer |
| `renderContinuationPage()` | Active renderer |
| `renderBlock()` | Active dispatcher |
| `renderIntro()` | Active block renderer |
| `renderParagraph()` | Active block renderer |
| `renderSection()` | Active block renderer |
| `renderCallout()` | Active block renderer |
| `renderQuote()` | Active block renderer |
| `renderList()` | Active block renderer |
| `renderSubsection()` | Active block renderer |
| `renderChecklist()` | Active block renderer |
| `renderTable()` | Active block renderer |
| `renderGrid()` | Active block renderer |
| `renderChapterDivider()` | Active renderer |
| `renderChapterDividerSidebarLayout()` | Active renderer |
| `renderContent()` | Active renderer + paginator |
| `addPageFooter()` | Active helper |
| `getAllPages()` | Active helper |
| `initManifestRender()` | Main entry point |
| `buildTOC()` | Active TOC builder |
| `DOMContentLoaded` event listener | Application bootstrap |

### Protected CSS classes (emitted by JS — never auto-comment rules for these)

The full inventory is in `docs/notes-render-map.md` Section 4. Key classes include:
`page`, `page-group`, `page-continuation`, `page-title`, `page-number`, `cover-template`, `recipe`, `hero`, `tags-container`, `ip-tag`, `title-wrapper`, `title`, `meta`, `content`, `left`, `right`, `note`, `quote`, `variation-section`, `variation-tape`, `variation-section-title`, `variation-card-body`, `variation-section-body`, `field-guide-link`, `field-guide-page`, `field-guide-inner`, `field-guide-header`, `field-guide-title`, `continuation-section`, `recipe-tips`, `recipe-tricks`, `recipe-troubleshooting`, `recipe-substitutions`, `recipe-notes`, `quick-fix`, `block`, `block-intro`, `block-paragraph`, `block-section`, `section-heading`, `section-content`, `block-callout`, `callout-note`, `callout-tip`, `callout-warning`, `callout-text`, `block-quote`, `block-list-container`, `block-list-heading`, `block-list`, `block-list--spaced`, `block-list--compact`, `block-subsection`, `block-subsection-title`, `block-checklist`, `checklist-item`, `checkbox`, `block-table-wrapper`, `block-table`, `block-grid`, `grid-column`, `chapter-divider-page`, `chapter-divider--sidebar-layout`, `cd-title`, `cd-image`, `cd-contents-card`, `cd-contents-label`, `cd-contents-list`, `cds-sidebar`, `cds-chapter-label`, `cds-separator`, `cds-title-wrap`, `cds-title`, `cds-main`, `cds-image-zone`, `cds-image-wrap`, `cds-image`, `cds-image-divider`, `cds-notecard`, `cds-quote`, `page-section-divider`, `sd-vignette`, `sd-frame`, `sd-hero-img`, `sd-title`, `sd-notecard`, `sd-notecard-heading`, `sd-notecard-list`, `sd-notecard-corner`, `toc-section-label`, `toc-list`, `toc-item`, `toc-link`, `toc-meta`, `render-status`, `render-status--ready`, `render-status--loading`

### Protected block types (never mark renderer as unused for these)

Defined in `docs/block-type-reference.json`:
`intro`, `paragraph`, `section`, `callout`, `quote`, `list`, `checklist`, `table`, `grid`, `subsection`

### Protected assets

| Protection rule | Scope |
|-----------------|-------|
| Font files referenced by `@font-face` in `styles.css` | Never flag as unused |
| Image assets referenced by `hero.image.src` in any recipe JSON | Never flag as unused |
| Image assets referenced by `image.src` in any cover JSON | Never flag as unused |
| Image assets referenced by inline `src` attributes in `index.html` | Never flag as unused |
| Image assets referenced by string literals in `app.js` | Never flag as unused |
| Image assets referenced by `url(...)` in `styles.css` | Never flag as unused |

---

## 15. Automatic Commenting Rules

Summary of what the script may automatically edit:

### CSS (direct file edit allowed)

| Rule | Action |
|------|--------|
| Duplicate declaration (same property twice in one ruleset) | Comment out first (overridden) declaration with AUDIT marker |
| Overridden declaration (earlier property inert due to later one) | Comment out earlier declaration |
| Exact duplicate ruleset | Comment out second occurrence |
| Unused CSS custom property (confirmed unused across all active files) | Comment out `--property: value` line |
| Isolated CSS declaration referencing confirmed-missing asset | Comment out that declaration |

All auto-comments include the AUDIT marker format from Section 7. The original text is preserved in the comment.

### JavaScript (review markers only — no code disabled)

Insert `/* AUDIT: … */` marker before the item. See Section 9.2 for templates and Section 9.3 for known findings.

### HTML (review markers only — no markup disabled)

Insert `<!-- AUDIT: … -->` marker before the item. See Section 10.2 for templates and Section 10.3 for known findings.

---

## 16. Report-Only Rules

The following categories are **always report-only** regardless of confidence. The script documents them in the reports but takes no automated action.

| Category | Reason |
|----------|--------|
| Suspected unused CSS selectors | May be used by JS-generated classes not visible in static analysis |
| CSS selector conflicts across separate rulesets | Legitimate CSS specificity architecture |
| CSS specificity conflicts | May be intentional overrides |
| CSS media-query conflicts | Print vs screen may intentionally differ |
| JSON content issues (all) | JSON is never auto-edited |
| Asset issues (all) | Assets are never auto-modified |
| Missing CSS rules for JS-emitted classes | Report only; these classes have renderers that may be active |
| `PAGE_HEIGHT` inconsistency between `renderContent` and `buildTOC` | Logic issue, not structural; requires human judgment |
| `sanitizeText` / `safeString` duplication | Functional decision, not a bug |
| Recipes using `hero.tag` (singular) vs `hero.tags` (plural) | Both handled by renderer; report for consistency only |
| Legacy content JSON format (`preface.json`, `how-to-use.json`) | Two files are known legacy; report as `[LEGACY]` but do not auto-modify |

---

## 17. Needs Clarification / Uncertain Areas

These items from the existing docs are uncertain and require manual judgment before rules can be applied automatically. The script should flag these as Low confidence.

| Item | Uncertainty |
|------|------------|
| `cd-style-{design}` dynamic class | No `cd-style-*` CSS rules found — unclear if any chapter divider JSON actually uses the `design` field. Needs manual check of all chapter-divider JSON files. |
| `block-list--spaced` no dedicated CSS rule | May be intentional (fallback to base `.block-list` styles). Low confidence — do not auto-comment. |
| `render-status` / `render-status--ready` / `render-status--loading` missing from both HTML and CSS | Element absent from HTML, classes absent from CSS, function silently no-ops. Unclear whether this was removed intentionally or is incomplete. Report as Medium confidence mismatch. |
| `.page-section-divider { display: none }` | Renderer exists and is coded; CSS hides the page type; zero manifest entries. Unclear whether section dividers are a planned-but-inactive feature or entirely deprecated. Mark `renderSectionDivider` for review but do not remove. |
| `.page.chapter-divider-page { display: none }` | Standard chapter divider pages are also set to `display: none` in base CSS but rendered to DOM. The sidebar variant overrides this with `display: flex`. Unclear whether the base `display: none` should be removed or is intentional for JS-only activation. Low confidence. |
| Inline `transform` styles on `.meta img` in HTML | Hardcoded pixel values for icon positioning. An open HTML comment notes alignment issues in print preview. Unclear whether these should be moved to CSS or are required as-is for print calibration. Low confidence. |
| `quote` field empty strings in recipes | An empty `quote` field may be intentional (no quote for this recipe) or a placeholder. Cannot distinguish automatically. Flag as Low confidence and require manual review. |
| `meta.packedWeight` empty strings | Packed weight may be legitimately empty for some recipes (e.g. stoveless or no-cook). Flag as Low confidence. |
