# PDF Accessibility Readiness

**Document scope:** Backcountry Cookbook render pipeline  
**Date reviewed:** 2026-05-01  
**Primary target:** PDF export via Chrome print-to-PDF (Ctrl+P / Cmd+P → Save as PDF)

---

## 1. JSON Field → Semantic Output Mapping

This table documents the intended accessible rendering for each major JSON field type across the two main content categories.

### 1.1 Recipe Pages (`type: "recipe"`)

| JSON Field | Rendered Element | Notes |
|---|---|---|
| `hero.title` | `<h1 class="title">` | Recipe name; top-level heading for the page |
| `hero.image.src` | `<img>` inside `.hero` | Informative image (finished dish); see alt text section |
| `hero.image.alt` | `img.alt` attribute | Must be provided in JSON; currently many recipes have `""` |
| `hero.tags[]` | `<span class="ip-tag">` | Dietary/method badges; text content is sufficient label |
| `meta.calories` | `<span aria-label="Calories: X cal">` | Icon is decorative (`aria-hidden`); label on span |
| `meta.packedWeight` | `<span aria-label="Packed weight: X">` | Icon is decorative (`aria-hidden`); label on span |
| `meta.cookingTime` | `<span aria-label="Cooking time: X">` | Icon is decorative (`aria-hidden`); label on span |
| `content.left.cookingImplements[]` | `<p>` (comma-separated) | **See § 4 — risky to change to list now** |
| `content.left.ingredients[]` | `<ul> > <li>` | Unordered list; correct semantics |
| `content.right.steps[]` | `<ol> > <li>` | Ordered list; correct semantics |
| `content.right.note` | `<p class="note">` | Plain paragraph; no heading label |
| `quote` | `<div class="quote">` | Visual blockquote styling via CSS; **not a `<blockquote>` element** — see § 4 |
| `variation.title` | `<h3 class="variation-section-title">` | Sub-heading within the recipe |
| `variation.content` | `<p class="variation-section-body">` | Plain paragraph |
| `variation.changes.ingredients[]` | `<ul> > <li>` | Action-prefixed items (Add/Remove/Substitute) |
| `variation.changes.steps[]` | `<p>` per step | **Not wrapped in `<ol>`** — see § 4 |
| `variation.note` | `<p class="variation-section-body">` | Plain paragraph |
| `continuation.tips[]` | `<section> > <h2>Tips</h2> > <ul>` | Section with heading; correct |
| `continuation.tricks[]` | `<section> > <h2>Tricks</h2> > <ul>` | Section with heading; correct |
| `continuation.troubleshooting[]` | `<section> > <h2>Troubleshooting</h2> > <ul>` | Items get `.quick-fix` class |
| `continuation.substitutions[]` | `<section> > <ul>` | Missing heading — see § 4 |
| `continuation.notes[]` | `<section> > <h2>Field Notes</h2> > <ul>` | Section with heading; correct |

### 1.2 Content Pages (`type: "content"`)

| JSON Field | Rendered Element | Notes |
|---|---|---|
| `title` | `<h1 class="page-title">` | Top-level page heading |
| `blocks[].type: "intro"` | `<p class="block block-intro">` | Introductory paragraph |
| `blocks[].type: "paragraph"` | `<p class="block block-paragraph">` | Body paragraph |
| `blocks[].type: "section"` | `<section> > <h2> + <p>` | Semantic section with heading |
| `blocks[].type: "subsection"` | `<div> > <h3> + child blocks` | Nested content; `div` rather than `section` |
| `blocks[].type: "callout"` | `<div> > <span class="sr-only">[Label]</span> > <p>` | Label in DOM for AT; visual label from CSS `::before` |
| `blocks[].type: "quote"` | `<blockquote>` | Semantic blockquote; correct |
| `blocks[].type: "list"` | `<div> > optional <h4> > <ul>` | Unordered list; heading at h4 level |
| `blocks[].type: "checklist"` | `<ul class="block-checklist"> > <li>` | Checkbox span is `aria-hidden`; text is accessible |
| `blocks[].type: "table"` | `<table> > <thead th scope="col"> > <tbody td>` | Proper table semantics with column scope |
| `blocks[].type: "grid"` | `<div> > .grid-column > (block)` | Layout container; child blocks retain their semantics |
| `blocks[].type: "image"` | `<figure> > <img> + optional <figcaption>` | Semantic figure; alt from `block.alt` |

### 1.3 Chapter and Navigation Pages

| Page Type | Rendered Element | Heading | Notes |
|---|---|---|---|
| Cover / chapter cover | `<section class="page cover-template">` | None | Image-only; alt from `data.image.alt` |
| Chapter divider (standard) | `<section class="page chapter-divider-page">` | `<h1 class="cd-title">` | Chapter name as h1 |
| Chapter divider (sidebar) | `<section class="page chapter-divider--sidebar-layout">` | `<h1 class="cds-title">` | Rotated visually; still h1 in DOM |
| Field guide / continuation | `<section class="page page-continuation">` | `<h1 class="field-guide-title">` | "[Recipe] — Field Guide" |
| Table of contents | `<section class="page">` | `<h1 class="page-title">` | Sections use `.toc-section-label` (not a heading) |
| Reference guide | `<section class="page" id="reference-guide">` | `<h1 class="ref-title">` | Static HTML; full table semantics |

---

## 2. Changes Applied (Fixed Automatically)

The following improvements were made to the render pipeline as part of this audit.

### 2.1 Recipe Title — Promoted to `<h1>`

**File:** `index.html` (recipe template)  
**Change:** `<div class="title">` → `<h1 class="title">`  
**Reason:** The recipe name is the most important heading on each recipe page. A generic `<div>` is not announced as a heading by assistive technology or tagged as a heading in exported PDFs.  
**Safety:** The element is absolutely positioned; the existing `.title { font-size: 36px }` rule overrides the global `h1` font-size. No layout change.

### 2.2 Recipe Metadata — Accessible Labels on Spans

**File:** `app.js` (`renderRecipe`)  
**Change:** Added `aria-label` attributes to the three metadata `<span>` elements:
- `aria-label="Calories: X cal"`
- `aria-label="Packed weight: X"`
- `aria-label="Cooking time: X"`  

**Reason:** The metadata icons are decorative (`aria-hidden="true"`); without explicit labels, a screen reader or PDF tag reader would encounter unlabeled values with no context. The `aria-label` provides context directly on the value container.

### 2.3 Metadata Icons — Marked Decorative

**File:** `index.html` (recipe template)  
**Change:** Added `alt=""` and `aria-hidden="true"` to grain, scale, and timer SVG icons.  
**Reason:** These icons provide visual context for the adjacent text values but the meaning is now conveyed by the `aria-label` on the span. The icons should not be announced separately.

### 2.4 Banner Images — Alt Text Added

**File:** `index.html` (recipe template)  
**Change:** Added `alt=""` to `banner-left.png` and `banner-right.png`.  
**Reason:** Decorative scroll/banner ornaments flanking the recipe title. No meaningful content; empty alt marks them as presentational.

### 2.5 Callout Blocks — DOM Label Added

**File:** `app.js` (`renderCallout`)  
**Change:** Added `<span class="sr-only">[Label]: </span>` before each callout's text paragraph.  
**Reason:** The callout type labels ("Note", "Trail Tip", "Caution") are currently generated only by CSS `::before` pseudo-elements. CSS-generated content is typically **not** tagged in Chrome's print-to-PDF output, meaning the label is invisible to screen readers of the PDF. The DOM span ensures the label is in the tag tree.  
**Trade-off:** On the live web page, some screen readers may announce the label twice (once from the DOM span, once from CSS `::before`). This is acceptable for a print-primary project. Sighted users are unaffected.

### 2.6 Table Headers — `scope="col"` Added

**File:** `app.js` (`renderTable`)  
**Change:** Added `scope="col"` to all `<th>` elements generated in block tables.  
**Reason:** `scope` is required for PDF accessibility tools to associate header cells with data cells, especially in complex tables.  
**Note:** Row headers (`scope="row"`) are not yet supported in the block table schema. If a future block needs row headers, this should be extended.

### 2.7 Page Number Footers — Hidden from AT

**File:** `app.js` (`addPageFooter`)  
**Change:** Added `aria-hidden="true"` to `.page-number` elements.  
**Reason:** Page numbers are visual navigation artifacts. In a tagged PDF, they disrupt reading order by appearing mid-content when encountered by a screen reader. Hiding them from the accessibility tree allows the content to be read in proper sequence.

### 2.8 Checklist Checkboxes — Corrected ARIA

**File:** `app.js` (`renderChecklist`)  
**Change:** Changed `aria-label="checkbox"` to `aria-hidden="true"` on checkbox `<span>` elements.  
**Reason:** The previous `aria-label="checkbox"` was announcing a generic element-type description, not a meaningful label. In a print/PDF context, the visual checkbox is decorative; the text of each list item carries all meaning. Using `aria-hidden` removes the meaningless label.

### 2.9 Continuation Subsections — Headings Added

**File:** `app.js` (`renderContinuationSubsection`)  
**Change:** The `title` parameter (previously received but unused) now creates an `<h2>` heading inside each section.  
**Reason:** Tips, Tricks, Troubleshooting, and Field Notes sections had IDs and CSS-based structure but no DOM headings, making them invisible to document outline navigation and PDF tag trees. The CSS already included `.continuation-section h2 { ... }` styling, confirming headings were planned but never wired up.

### 2.10 Decorative Elements — `aria-hidden` Added

**File:** `app.js`  
**Changes:**
- `sd-vignette` (dark radial overlay on section divider): `aria-hidden="true"`
- `sd-notecard-corner` (folded paper corner on notecards): `aria-hidden="true"` (both instances)
- `cds-separator` divs (decorative lines in chapter sidebar): `aria-hidden="true"` (both instances)

**Reason:** These are purely visual decorations with no informational content.

### 2.11 `.sr-only` Utility Class Added

**File:** `styles.css`  
**Change:** Added standard visually-hidden utility class:
```css
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
```
**Reason:** Required by the callout label change (§ 2.5). Uses absolute positioning so it does not affect print page flow or pagination measurement.

---

## 3. Findings Needing Author Review

These issues were identified but not automatically fixed. They require content decisions or risk assessment before changes are made.

### 3.1 Recipe Hero Images — Alt Text Is Systematically Empty

**Severity:** Medium  
**Location:** `data/recipes/*.json` — `hero.image.alt` field  
**Finding:** Many (possibly all) recipe JSON files have `"alt": ""` for the hero image. Food photography in a cookbook is generally informative (shows the finished dish), not decorative.  
**Recommendation:** For each recipe, provide a brief descriptive alt text such as `"Trail pancakes cooking in a pan over a camp stove"`. Keep descriptions concise.  
**Why not fixed automatically:** Alt text for photographs requires human judgment about the image content. Invented alt text would be worse than empty alt text.

### 3.2 Cooking Implements — Rendered as a Paragraph, Not a List

**Severity:** Low  
**Location:** `app.js` (`renderRecipe`), `index.html` (recipe template `.left p`)  
**Finding:** `cookingImplements` is a JSON array but rendered as a `<p>` with comma-separated values (`p.textContent = data.content.left.cookingImplements.join(', ')`). A `<ul>` would be more semantically correct.  
**Risk of changing:** The `.left p { font-style: italic }` CSS style applies to this paragraph. Converting to a `<ul>` would pick up the heavier `.left ul` styles (bold, larger font) and break visual consistency with the existing ingredient list layout.  
**Recommendation if changed:** Add a distinct class (e.g., `.cooking-implements-list`) and restyle separately. Requires CSS and renderer changes in tandem.

### 3.3 Recipe Quote — Not a `<blockquote>`

**Severity:** Low  
**Location:** `app.js` (`renderRecipe`), recipe template `.quote` div  
**Finding:** The recipe quote rendered at the bottom of the page uses `<div class="quote">`. The content block `renderQuote` correctly uses `<blockquote>`, but the recipe-level quote uses a div.  
**Risk of changing:** The `.quote` CSS shares styles with `.block-quote` (both are listed in the same rule). Changing the template element from `div` to `blockquote` is likely safe but needs print preview verification, as `<blockquote>` has browser default margin that could affect layout.  
**Recommendation:** Change `<div class="quote">` in the template to `<blockquote class="quote">`. The shared CSS rule would continue to apply. Verify in print preview.

### 3.4 Continuation Page — Substitutions Section Has No Heading

**Severity:** Low  
**Location:** `app.js` (`renderContinuationPage`), `fg-substitutions` section  
**Finding:** The Substitutions section in the field guide page is built inline in `renderContinuationPage` (not via `renderContinuationSubsection`). It creates a `<section>` and `<ul>` but no heading.  
**Recommendation:** Add an `<h2>Substitutions</h2>` heading to the substitutions section, consistent with the other subsections now fixed in § 2.9.

### 3.5 Table of Contents — Section Labels Are Not Headings

**Severity:** Low  
**Location:** `app.js` (`buildTOC`)  
**Finding:** TOC chapter groups are labeled using `<div class="toc-section-label">` (styled as uppercase small caps). These are not heading elements and won't appear in the document outline.  
**Risk:** The TOC is a visual layout construct. Changing labels to `<h2>` elements would inherit the global h2 styling and likely break the carefully calibrated TOC layout.  
**Recommendation:** Consider adding `role="heading" aria-level="2"` to `.toc-section-label` as a lower-risk alternative. This is an ARIA fallback since semantic heading markup is risky here.

### 3.6 Variation Steps — Not an Ordered List

**Severity:** Low  
**Location:** `app.js` (`renderRecipe`)  
**Finding:** `variation.changes.steps[]` renders each step as a separate `<p>`. Since these are sequential instructions, an `<ol>` would be more semantically appropriate.  
**Recommendation:** Wrap variation steps in an `<ol>` with `<li>` per step. CSS adjustment may be needed for the `.variation-section` step style.

### 3.7 Chapter Divider — Contents Card Has No Label

**Severity:** Very Low  
**Location:** `app.js` (`renderChapterDivider`)  
**Finding:** `<p class="cd-contents-label">` is created with empty `textContent = ''`. This was likely meant to say "In this chapter:" or similar. The list of contents items has no accessible label.  
**Recommendation:** Either populate the label with meaningful text (e.g., "In this chapter:") or add an `aria-label` to the containing card div. The empty paragraph is currently harmless (empty elements are not announced by AT).

---

## 4. Renderer / Schema Mismatches

These are cases where the JSON schema, renderer, and semantic output are misaligned.

### 4.1 `image` Block — `decorative` Field Not in Schema

**Finding:** The `image` block type in `renderImage` always uses `block.alt` (defaults to empty string via `safeString`). There is no `decorative: true` field in the schema to explicitly mark an image as non-informative.  
**Impact:** Content authors cannot distinguish informative images from decorative ones in JSON.  
**Proposed schema addition:**
```json
{
  "type": "image",
  "src": "...",
  "alt": "Description for informative images",
  "decorative": false,
  "caption": "Optional visible caption"
}
```
**Proposed renderer behavior:** If `decorative: true`, render `alt=""`. If `decorative` is absent and `alt` is absent, render `alt=""` and log a warning. No breaking change to existing data.

### 4.2 `callout` Block — `variant` Determines Label But No Schema Validation

**Finding:** The `variant` field (`"note"`, `"tip"`, `"warning"`) determines the CSS class and now the sr-only label. Unknown variants silently fall back to "Note".  
**Recommendation:** Document the three valid variants in the block-type reference. A future schema validation script could warn on unknown variants.

### 4.3 Recipe `note` Field — No Heading or Role

**Finding:** `content.right.note` renders as `<p class="note">` with no label. Visually it appears below the steps, but it is not labeled as a "Note" for AT.  
**Proposed change:** In `renderRecipe`, add a visually hidden label like `aria-label="Note: [text]"` on the `<p class="note">`, or prepend a `.sr-only` span with "Note:".  
**Risk:** Low. Purely additive.

---

## 5. Possible PDF Export Limitations

These issues exist at the browser-to-PDF layer and cannot be fully resolved by source changes alone.

### 5.1 CSS `::before` / `::after` Content Not Tagged

Chrome's print-to-PDF does **not** reliably include CSS pseudo-element content in the PDF accessibility tag tree. Affected content:

| Pseudo-element | Location | Content | Mitigation Applied |
|---|---|---|---|
| `.block-callout::before` | Callout blocks | "Note", "Trail Tip", "Caution" | ✅ sr-only DOM span added |
| `.right ol li::before` | Recipe steps | Roman numeral counter | ⚠️ `<ol>` semantics convey order; numerals are visual only |
| `.left ul li:last-child::before` | Ingredient list | Water SVG icon | ✅ Decorative; last ingredient text already conveys meaning |
| `.toc-item::before` | TOC entries | Decimal-leading-zero counter | ⚠️ `<ol>` semantics convey order; decoration only |
| `.variation-section ul li::before` | Variation changes | `→` arrow symbol | ✅ Prefix text (Add/Remove/Substitute) conveys meaning |
| `.sd-title::after` | Section divider title | Decorative underline bar | ✅ Decorative `content: ''` |
| `.checkbox::after` | Checklist items | Visual checkbox mark | ✅ Checkbox span is now `aria-hidden` |

### 5.2 Absolutely Positioned Elements and Reading Order

The recipe layout places certain elements using absolute positioning within the hero:
- `.title-wrapper` and `.title`: absolute position, page-relative
- `.tags-container`: absolute top-right of hero
- `.meta`: standard flow but below hero
- `.content`: two-column CSS grid

The DOM order (hero → tags → title → meta → ingredients/steps) is reasonable for a screen reader. However, the visual title sits over the hero image while the tags appear at the top-right. The DOM order differs slightly from exact visual order. This is an acceptable trade-off for print layout.

### 5.3 `list-style: none` and VoiceOver

Both `.left ul` (ingredients) and `.right ol` (steps) use `list-style: none` with custom CSS counters/markers. On **iOS VoiceOver**, `list-style: none` can cause the list role to be dropped, meaning items may not be announced as "list, X items." This is a known browser quirk and primarily affects web reading. For PDF accessibility, the tagged structure is determined differently.

**Note:** This is not an issue for most screen readers (NVDA, JAWS, macOS VoiceOver) or for PDF tag readers.

### 5.4 `.sr-only` Content in Print

The `.sr-only` class uses `position: absolute; width: 1px; height: 1px`. In print/PDF output:
- The element takes no visual space (no layout impact).
- Chrome's PDF export **does** include absolutely positioned 1×1px elements in the tag tree if they contain text and are not hidden via `display: none` or `visibility: hidden`.
- This means `.sr-only` spans **should** appear in the PDF tag tree, which is the intended behavior.

If a future Chrome update changes this behavior, `.sr-only` labels may stop appearing in PDF tags. Manual PDF verification is still required (see § 7).

### 5.5 Document Language

The `<html lang="en">` attribute is present. PDF export from Chrome should preserve this as the document language tag. Verify in Acrobat under Document Properties → Advanced.

### 5.6 Document Title

The `<title>Backcountry Cookbook</title>` element is present. This becomes the PDF document title if "Use document title" is selected in Chrome's print-to-PDF settings. Verify this in the exported PDF's Document Properties.

---

## 6. Risky to Change Now

These items were identified as accessibility improvements but carry meaningful layout or regression risk and should not be changed without thorough print-preview testing.

### 6.1 Recipe Title Styling Breakage

**Concern:** The `<div class="title">` → `<h1 class="title">` change (§ 2.1) is considered safe because `.title { font-size: 36px }` overrides the global h1 rule. However, if any other CSS rule targets `h1` elements (e.g., in `@print` blocks or future additions) without `.title` specificity, the recipe title font size could change unexpectedly.  
**Mitigation:** The CSS does not currently have any print-specific h1 rules. The change is tracked here for awareness.

### 6.2 Converting `.quote` (Recipe) to `<blockquote>`

See § 3.3. Converting the recipe-level quote div to `<blockquote>` carries risk from browser default `<blockquote>` margin. Needs print preview check before applying.

### 6.3 Converting Cooking Implements to `<ul>`

See § 3.2. CSS currently expects `.left p` for the implements list. A `<ul>` would pick up `.left ul` styles (bold, larger font). Requires CSS changes in tandem and print verification.

### 6.4 Pagination Measurement

The `renderContent` and `buildTOC` functions measure DOM height to paginate content. Any changes that add hidden elements (such as `.sr-only` spans) could theoretically affect height measurements if the element is not truly removed from flow. The `.sr-only` class uses `position: absolute` which removes elements from normal flow — height measurements should be unaffected. However, any future `.sr-only` usage inside block renderers should be verified against pagination behavior.

---

## 7. Optional Later Improvements (Web / PWA Context)

These are improvements that would benefit a web or screen-reader reading context but are low priority for the current print-PDF workflow.

- Add `role="article"` to each recipe `<section>` page for cleaner landmark navigation
- Add `<nav aria-label="Table of Contents">` to TOC pages
- Convert `.toc-section-label` to `<h2>` elements with CSS reset to preserve visual style
- Add `lang` attributes to any non-English content (if present)
- Consider `<dl>` / `<dt>` / `<dd>` for recipe metadata (calories, weight, time)
- Add descriptive alt text to all recipe hero images (requires author input per recipe)

---

## 8. PDF Export Verification Steps

Source-level improvements do not guarantee final PDF accessibility. After each export, manually verify the following:

### 8.1 Basic Document Properties
- [ ] PDF title matches book title ("Backcountry Cookbook")
- [ ] Document language is set to English
- [ ] PDF is tagged (Check: File → Properties → Description in Acrobat, or run `pdfinfo` and look for `Tagged: yes`)

### 8.2 Text and Search
- [ ] All body text is selectable (not rasterized)
- [ ] Recipe names, ingredient text, and step text are searchable
- [ ] Special characters (→, Roman numerals, dashes) are correctly encoded

### 8.3 Heading Structure (Acrobat: Tags panel or Accessibility Checker)
- [ ] Each recipe page has an h1 (recipe name)
- [ ] Content pages have h1 (page title) + h2 for sections
- [ ] Chapter divider pages have h1 (chapter name)
- [ ] Field guide pages have h1 + h2 for each subsection
- [ ] Headings are not skipped (e.g., h1 → h3 without h2)

### 8.4 Lists and Tables
- [ ] Ingredient lists tagged as `<L>` (list) with `<LI>` items
- [ ] Step lists tagged as ordered lists or with items in sequence
- [ ] Block tables tagged as `<Table>` with `<TH>` and `<TD>` cells
- [ ] Reference guide tables (static HTML) retain `<thead>` / `<tbody>` tags

### 8.5 Images
- [ ] Hero images with non-empty alt text are tagged as `<Figure>` with `Alt` attribute
- [ ] Hero images with `alt=""` are tagged as `<Artifact>` (decorative)
- [ ] Cover images are tagged as `<Artifact>` or `<Figure>` with appropriate alt
- [ ] Decorative banner images (`banner-left.png`, `banner-right.png`) are artifacts

### 8.6 Callout Labels
- [ ] "Note:" prefix text appears before callout content in the tag tree
- [ ] "Trail Tip:" and "Caution:" labels appear in their respective callouts
- [ ] Labels are not doubled (CSS `::before` + DOM span should not both appear; if they do, mark CSS as artifact)

### 8.7 Reading Order
- [ ] Screen reader reading order: recipe name → metadata → description → ingredients → steps → note → quote → variation
- [ ] Page numbers do not interrupt content reading (should be tagged as Artifacts)
- [ ] Decorative elements (vignettes, banner ornaments, separators) are Artifacts

### 8.8 Automated Check
Run an accessibility check in Adobe Acrobat (Tools → Accessibility → Full Check) or use the free [PAC 2024](https://www.pdf-accessibility.org/en/pac-2024/) checker on the exported file. Common issues to watch for:
- Images without alt text flagged as failures
- Tables without headers
- Headings flagged as missing or out of order
- Document language not set

---

> **Disclaimer:** This document reflects the state of the source render pipeline as of the audit date. It does not certify that the exported PDF is fully accessible. PDF accessibility is affected by the rendering engine (Chrome version), PDF viewer behavior, and content decisions (particularly image alt text). Manual verification of the exported PDF is required before accessibility claims can be made.
