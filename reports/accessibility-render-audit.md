# Accessibility Render Audit Report

**Generated:** 2026-05-01 (manual static analysis)  
**Scope:** Full render pipeline — JSON schemas → `app.js` renderer → `index.html` templates → `styles.css`  
**Target:** PDF accessibility (Chrome print-to-PDF) and AT reading readiness

---

## Summary

| Category | Count |
|---|---|
| Fixed automatically | 11 |
| Needs author review | 7 |
| Renderer / schema mismatch | 3 |
| Possible PDF export limitation | 6 |
| Risky to change now | 4 |
| Optional later improvements | 6 |

---

## Fixed Automatically

These changes were applied to the source files as part of this audit.

| # | Finding | File(s) Changed | Description |
|---|---|---|---|
| F-01 | Recipe title not a heading | `index.html` | `<div class="title">` → `<h1 class="title">`. Element is absolutely positioned; layout unchanged. |
| F-02 | Meta icons have no alt attribute | `index.html` | Added `alt=""` and `aria-hidden="true"` to grain, scale, timer icons. |
| F-03 | Banner images have no alt attribute | `index.html` | Added `alt=""` to `banner-left.png` and `banner-right.png`. |
| F-04 | Meta values have no accessible label | `app.js` | Added `aria-label="Calories: …"`, `aria-label="Packed weight: …"`, `aria-label="Cooking time: …"` to meta `<span>` elements. |
| F-05 | Callout type labels only in CSS `::before` | `app.js`, `styles.css` | Added `.sr-only` span with "Note:", "Trail Tip:", "Caution:" prefix inside each callout. Added `.sr-only` CSS utility class. |
| F-06 | Table `<th>` elements missing `scope` | `app.js` | Added `scope="col"` to all header cells in `renderTable`. |
| F-07 | Page number footers in reading order | `app.js` | Added `aria-hidden="true"` to `.page-number` elements. |
| F-08 | Checklist checkbox has misleading ARIA label | `app.js` | Changed `aria-label="checkbox"` to `aria-hidden="true"` on decorative checkbox spans. |
| F-09 | Continuation subsections missing headings | `app.js` | `renderContinuationSubsection` now renders an `<h2>` from the `title` parameter. CSS `.continuation-section h2` style already existed. |
| F-10 | Section divider vignette overlay not hidden | `app.js` | Added `aria-hidden="true"` to `.sd-vignette` decorative overlay. |
| F-11 | Decorative corners and separators not hidden | `app.js` | Added `aria-hidden="true"` to `.sd-notecard-corner` (×2) and `.cds-separator` (×2). |

---

## Needs Author Review

These issues require content decisions that cannot be automated.

| # | Finding | Severity | Location | Recommendation |
|---|---|---|---|---|
| A-01 | Recipe hero images have empty alt text | Medium | `data/recipes/*.json` — `hero.image.alt` field | Provide a brief descriptive alt text for each recipe image (e.g., "Skillet of trail pancakes over a camp stove"). Keep to 1–2 sentences. Do not invent alt text for images you cannot see. |
| A-02 | Continuation substitutions section has no heading | Low | `app.js` `renderContinuationPage` — `fg-substitutions` block | Add `<h2>Substitutions</h2>` to match the heading pattern used in Tips, Tricks, etc. (§ 2.9 fix pattern). |
| A-03 | Chapter divider contents card has no label | Very Low | `app.js` `renderChapterDivider` — `cd-contents-label` | `cd-contents-label` has `textContent = ''`. Consider populating with "In this chapter:" or adding `aria-label` to the card container. |
| A-04 | Recipe note field has no accessible label | Low | `app.js` `renderRecipe` — `.note` paragraph | The note paragraph has no "Note:" label for AT. Consider adding `aria-label="Note: [text]"` on the `<p class="note">` element, or prepending a `.sr-only` span. |
| A-05 | Cover page images lack alt text fields | Low | `data/covers/*.json` — `image.alt` field | Verify that all cover JSON files provide meaningful `image.alt` values. Decorative full-bleed covers can use `alt=""`. |
| A-06 | Chapter divider images use chapter title as alt | Low | `app.js` `renderChapterDivider`, `renderChapterDividerSidebarLayout` | Hero sketch images use `img.alt = data.chapter` (the chapter name). If the sketch is purely decorative, use `alt=""`. If it depicts specific content, provide a descriptive alt text in the JSON. |
| A-07 | Section divider hero image uses title as alt | Very Low | `app.js` `renderSectionDivider` | `sd-hero-img.alt = data.title`. If the illustration is decorative, use `alt=""`. If informative, provide a description in the JSON. |

---

## Renderer / Schema Mismatches

Cases where JSON schema and renderer behavior are not aligned for accessibility.

| # | Finding | Schema Field | Current Behavior | Recommended Fix |
|---|---|---|---|---|
| R-01 | `image` block has no `decorative` field | `blocks[].type === "image"` | `alt` defaults to empty string via `safeString`; no way to explicitly declare an image as decorative vs. informative | Add optional `"decorative": true` field. Renderer: if `decorative === true`, set `alt=""`. If no `alt` and no `decorative` flag, log a warning. No breaking change to existing data. |
| R-02 | `callout` block — `variant` values are undocumented | `blocks[].type === "callout"`, `variant` field | Unknown variants silently fall back to "Note" label and CSS class | Document `"note"`, `"tip"`, `"warning"` as the only valid variants in `docs/block-type-reference.json`. Add a renderer warning for unknown values. |
| R-03 | Variation steps not in ordered list | `variation.changes.steps[]` | Each step is a `<p>`; sequential steps should be `<ol> > <li>` | Wrap variation steps in `<ol>` in `renderRecipe`. Add CSS for `.variation-section ol` if needed. Low risk but requires print preview check. |

---

## Possible PDF Export Limitations

These cannot be resolved by source changes alone. They are inherent to the browser-to-PDF pipeline.

| # | Finding | Impact | Notes |
|---|---|---|---|
| P-01 | CSS `::before` content not in PDF tag tree | Medium | Chrome print-to-PDF does not tag pseudo-element content. Callout labels are mitigated by `.sr-only` DOM spans (F-05). Step counters and TOC counters remain CSS-only. |
| P-02 | `list-style: none` on `<ol>` / `<ul>` | Low | iOS VoiceOver may drop list role when `list-style: none` is set. Affects web reading; PDF tag behavior differs. Ingredients (`<ul>`) and steps (`<ol>`) are both affected. |
| P-03 | `.sr-only` elements in print | Low | `.sr-only` uses `position: absolute` to hide text. Chrome PDF export should include these in the tag tree (they are not `display: none`). Verify in the exported PDF that labels appear. |
| P-04 | Variation list arrow (`→`) from CSS `::before` | Very Low | `→` symbol is CSS-generated. The text prefix ("Add:", "Remove:", "Substitute:") already conveys meaning in the DOM; arrow is decorative. |
| P-05 | Page number position in tag tree | Low | Even with `aria-hidden="true"`, whether Chrome excludes page numbers from PDF tags depends on PDF export mode. Verify page numbers are tagged as Artifacts in the output PDF. |
| P-06 | Tagged PDF mode not explicitly enabled | Medium | Chrome's standard "Save as PDF" output may not produce fully tagged PDFs in all versions. For maximum accessibility, test with "Print using system dialog" → PDF printer, or use a dedicated PDF accessibility tool. |

---

## Risky to Change Now

Changes identified as improvements but deferred due to layout/regression risk.

| # | Finding | Risk | Recommended Approach |
|---|---|---|---|
| RC-01 | Cooking implements rendered as `<p>`, not `<ul>` | Medium — `.left p` and `.left ul` have distinct CSS styling; converting would pick up bold, larger-font list styles | Change in a dedicated branch. Add `.cooking-implements-list` class, add CSS rule to restore italic/normal weight appearance. Verify in print preview. |
| RC-02 | Recipe `quote` div not a `<blockquote>` | Low — `<blockquote>` has browser default margins that might affect page layout | Change `<div class="quote">` to `<blockquote class="quote">` in template. The CSS rule already covers both `.block-quote, .quote`. Test in print preview before merging. |
| RC-03 | TOC section labels not heading elements | Low — heading CSS would visually break TOC section labels | Add `role="heading" aria-level="2"` to `.toc-section-label` as ARIA fallback instead of changing element type. |
| RC-04 | Pagination height measurement and `.sr-only` | Very Low — absolutely positioned elements removed from flow | No action needed now. Monitor if any future `.sr-only` usage is added inside block renderers; verify against pagination. |

---

## Optional Later Improvements

Low-priority improvements for a future web/PWA reading context.

| # | Finding | Recommendation |
|---|---|---|
| O-01 | Recipe pages have no landmark role | Add `role="article"` to each `section.page.recipe` for better landmark navigation |
| O-02 | TOC pages have no `<nav>` landmark | Wrap TOC content in `<nav aria-label="Table of Contents">` |
| O-03 | Recipe metadata could use definition list | Replace `<span>` pairs with `<dl> <dt>Calories</dt> <dd>900 cal</dd>` etc. for richer semantics. Currently mitigated by `aria-label`. |
| O-04 | Block `list` heading is `<h4>` — hierarchy gap | If content pages use h1 → h2 → h4 (skipping h3), reconsider heading level in `renderList`. Depends on nesting context. |
| O-05 | `renderSubsection` uses `<div>` not `<section>` | `<section>` would be more semantic. Low risk, but verify CSS does not target `div.block-subsection` in ways that break on `section.block-subsection`. |
| O-06 | Add descriptive page titles per page | Each `<section class="page">` could benefit from a `title` attribute for PDF bookmark navigation. |

---

## Files Changed in This Audit

| File | Changes |
|---|---|
| `index.html` | Recipe title: `div.title` → `h1.title`; alt="" on banner images; alt="" + aria-hidden on meta icons |
| `app.js` | Meta aria-labels; callout sr-only labels; table th scope; page footer aria-hidden; checkbox aria-hidden; continuation section headings; decorative element aria-hidden (vignette, corners, separators) |
| `styles.css` | Added `.sr-only` utility class |
| `docs/pdf-accessibility-readiness.md` | Created — full field mapping, change log, verification checklist |
| `reports/accessibility-render-audit.md` | Created — this file |

---

## How to Re-Run This Audit

This audit was performed by static analysis of the source files. To refresh:

1. Re-read `app.js` in full — check all `createElement` calls for missing `alt`, `aria-*`, `role`, `scope`
2. Re-read `index.html` templates — check for unlabeled interactive elements, missing `alt`, structural headings
3. Search CSS for `content:` values that contain non-empty, non-decorative strings — verify each has a DOM equivalent
4. Check all `data/recipes/*.json` for empty `hero.image.alt` fields
5. Export the PDF and run it through [PAC 2024](https://www.pdf-accessibility.org/en/pac-2024/) or Adobe Acrobat Accessibility Checker

---

> This report documents findings as of the audit date. It does not constitute a conformance claim against WCAG 2.x or PDF/UA. The exported PDF must be independently verified.
