# Chapter Divider Template — Experiment

**Location:** `experiments/chapter-divider-template/`  
**Scope:** Experiment only. No production files were modified.  
**Status:** Review-ready

---

## What Was Created

A new chapter divider page system for the Backcountry Cookbook, built as a self-contained HTML/CSS experiment. The template replaces the existing production design (`chapter-divider-page` in `styles.css`) with a cleaner, more compositionally intentional layout that better serves print/PDF output.

### Files

| File | Purpose |
|------|---------|
| `chapter-divider-template.html` | Master showcase — all 4 examples on separate printable pages |
| `outputs/chapter-divider-example-01.html` | Foundations chapter (short title, 6 items, with image) |
| `outputs/chapter-divider-example-02.html` | Backpacking Stoves chapter (medium title, 5 items, with image) |
| `outputs/chapter-divider-example-03.html` | Campfire Cooking chapter (medium title, 4 items, with chapter image) |
| `outputs/chapter-divider-example-04.html` | Advanced & Alternative Cooking Methods (long title, 4 items, no image) |

To render as PDF: open any file in a browser and use **Ctrl+P / Cmd+P → Save as PDF**.

---

## Existing Content and Assets Used

### Chapter content (from `data/covers/`)
- `foundations-chapter.json` → Example 01
- `backpacking-stoves-chapter.json` → Example 02
- `campfire-chapter.json` → Example 03
- `alternative-chapter.json` → Example 04

### Images (from `assets/images/`)
- `parchment.png` → page background texture (all pages)
- `foundations.png` → Example 01 chapter illustration
- `jetboil.png` → Example 02 chapter illustration
- `Campfire_Cooking_Chapter.png` → Example 03 chapter illustration
- Example 04 uses a typographic-only composition (no illustration available)

### Fonts (from `assets/fonts/`, all local — no external CDN)
- `IMFellDoublePica-Italic.ttf` → chapter title (display face)
- `IMFellDoublePica-Regular.ttf` → declared for completeness; italic is primary
- `CrimsonPro-VariableFont_wght.ttf` → contents list, labels, eyebrow
- `CrimsonPro-Italic-VariableFont_wght.ttf` → italic content items

### Shared base
- `experiments/shared/base.css` → page dimensions, print rules, screen shadow

---

## Layout Design Decisions

### Three-Zone Composition
The page is divided into three explicit zones:

1. **Header zone** (~310px): Eyebrow label → ornamental rule → chapter title → ornamental rule → tagline  
2. **Image zone** (flex-grow fills remaining space, min 140px): Chapter illustration, vertically centered  
3. **Footer zone** (~220px): "In This Chapter" header rule + contents list  

This mirrors the visual rhythm of a traditional letterpress chapter opener — the title lands in the upper third, the illustration anchors the center, and the contents anchor the bottom.

### Double-Rule Border Frame
An outer 2px border with an inset 0.75px hairline rule creates a classic field-guide framing device without heavy decoration. Corner diamonds (rotated 10px squares) reinforce the four corners without requiring SVG assets. This approach is CSS-only and print-safe.

### IMFellDoublePica for the Title
The existing production design uses a `75px bold italic` title in a generic serif stack without a declared display typeface. IMFellDoublePica-Italic gives the title a genuine hand-set letterpress quality — variable stroke widths, slightly uneven letterforms — that matches the rustic/vintage cookbook aesthetic far better than a clean digital serif.

Three size variants handle different title lengths:
- **Default (86px)** — single-word titles (e.g., "Foundations")
- **`--medium` (72px)** — two-word titles (e.g., "Campfire Cooking", "Backpacking Stoves")
- **`--long` (46px)** — four-plus-word titles that wrap to 2–3 lines (e.g., "Advanced & Alternative Cooking Methods")

### Ornamental Rules
The `✦ line · diamond · line ✦` ornament separating the eyebrow from the title, and the title from the tagline, is a single reusable CSS component (`.cd-ornament`). It uses a CSS flex layout: two `flex: 1` spans for the lines, a Unicode `✦` character for the center mark. No SVG or image dependency. Renders clearly at any resolution and scales well to B&W print.

### Tagline / Subtitle
The production JSON schema does not include a subtitle field. These were authored from the intro text of the corresponding `data/content/` pages. In a production adoption, a `tagline` or `subtitle` field would need to be added to the chapter-divider JSON schema or rendered from the content intro block.

### Contents List Styling
The `—` em-dash bullet (positioned absolutely, colored in `--cd-gold`) replaces the existing notecard + rotate + tape-image approach. It is visually cleaner, reliable in B&W print, and does not depend on the `notecard.png` asset. The pale rule separating each item (`--cd-rule: #c8b89a`) maintains list structure without visual noise.

Two-column layout (`.cd-contents-list--two-col`) is applied for 6+ items (Example 01). Shorter lists remain single-column for better whitespace balance and readability.

### Image Treatment
A CSS `filter: sepia(30%) contrast(0.90) brightness(1.04)` is applied to all illustrations. This:
- Unifies stylistically different source images under a common aged/muted tone
- Reduces harsh contrast artifacts when printing in B&W or muted color
- Reduces visual competition with the black title text above

### No-Image Fallback
Example 04 demonstrates the typographic-only variant: three ornamental `✦` characters and a short italic pull-quote replace the illustration. This ensures the layout remains coherent and intentional even when no chapter image exists — a real scenario in the current data (several chapters use `blank-placeholder.webp`).

### Color Palette
```
--cd-bg:    #f2ede0   warm parchment ground
--cd-ink:   #1a1410   near-black letterpress ink
--cd-brown: #4a3220   dark brown (frame, strong rules)
--cd-gold:  #7a5c3a   mid-brown gold (ornaments, eyebrow, bullets)
--cd-muted: #9a8468   muted brown (eyebrow text, tagline, placeholder)
--cd-rule:  #c8b89a   pale warm rule (list separators)
```
The palette reads as warm and naturalistic in color and retains clear hierarchy in greyscale.

---

## Strengths

- **Typographic clarity.** IMFellDoublePica italic at large size creates an immediate, distinguished title hierarchy that signals "chapter opening" without requiring illustration.
- **Consistent three-zone rhythm.** Header / image / contents division is stable across all four title lengths and content quantities.
- **Print-reliable.** No JavaScript, no animation, no viewport-relative sizing. Every measurement is in `px` or `%` of the 816×1056 fixed container. B&W print output is readable.
- **No new external assets.** All fonts, images, and textures were already in the repository.
- **Graceful no-image fallback.** The typographic placeholder in Example 04 means the template does not break or look empty when no chapter illustration exists.
- **Reusable CSS pattern.** The template CSS is self-contained and well-commented. Extending to a new chapter requires only a new HTML instance — no new CSS needed for the common cases.
- **Clean B&W output.** The warm palette desaturates to a clean tonal range with good contrast. The `parchment.png` texture provides subtle depth without fighting the text.

---

## Known Weaknesses and Tradeoffs

- **Tagline field not in production schema.** The tagline / subtitle text was manually authored from prose in `data/content/` JSON files. A production implementation would require adding a `tagline` field to the chapter-divider JSON schema and updating `renderChapterDivider()` in `app.js`. The divider renders acceptably without a tagline, but it benefits the layout's breathing room.
- **Title size is manually selected.** The three size modifiers (`--medium`, `--long`, default) are applied per-instance. A JavaScript implementation would need a simple heuristic (e.g., character count or word count threshold) to auto-select the right variant.
- **IMFellDoublePica is a non-variable font.** At 86px the letterforms are excellent; at very small sizes (for very long titles below 40px) they lose some of their charm. Extremely long chapter titles (6+ words) may need further adjustment.
- **Image aspect ratios vary.** `foundations.png`, `jetboil.png`, and `Campfire_Cooking_Chapter.png` have different dimensions and aspect ratios. The `max-width`/`max-height` constraints handle this well in most cases, but the image zone height is not perfectly uniform across examples. A fixed-height image container with `object-fit: contain` would make this more predictable for a production renderer.
- **CSS `filter` does not print on all browsers.** The `sepia()/contrast()` image filter used for the vintage tone may be stripped in some print contexts (Safari, older Chromium). The fallback is the raw image at `opacity: 0.80`, which is still acceptable.
- **No chapter number in production data.** The eyebrow label uses "Chapter One / Two / Three / Four" manually. The production `data/index.json` would need to track chapter order to inject this automatically.

---

## Readability and Print/PDF Notes

- Tested layout in browser at 816×1056px screen render (visual inspection).
- All text elements have explicit `font-family` stacks with Georgia and Times New Roman fallbacks.
- `@media print` overrides reinforce the background color in case the parchment texture does not print.
- `break-inside: avoid` on list items prevents orphaned single items across page breaks (though in practice each divider is a single page, this guards against renderer edge cases).
- Minimum font sizes: eyebrow at 9.5px, footer label at 9px, contents items at 15.5px. All are at or above comfortable print legibility thresholds for a high-contrast serif face.

---

## Recommendation

**Recommend for production consideration with minor schema additions.**

This template is a meaningful improvement over the current production chapter divider in:
1. Typographic quality (IMFellDoublePica vs. anonymous bold italic)
2. Compositional clarity (three-zone vs. positionally arbitrary layout)
3. Print reliability (no absolute-positioned image that may clip; no notecard rotation that may misalign)
4. Graceful degradation (no-image fallback; title length variants)

To adopt in production, the following changes would be required outside `/experiments/`:
1. Add `tagline` (optional string) to the chapter-divider JSON schema.
2. Update `renderChapterDivider()` in `app.js` to render the new structure (three `div` zones, `.cd-ornament`, `.cd-footer-header`).
3. Add the new CSS classes to `styles.css`, scoped to `.page.chapter-divider-page`.
4. Decide on chapter number handling (auto-derived from manifest index vs. stored in JSON).
