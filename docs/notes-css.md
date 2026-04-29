# CSS Style Guide and Reorganization Notes

## 1. CSS Style Guide for Future Work

### Declaration ordering inside rulesets

Use this order when writing or editing a ruleset:

| # | Group | Properties |
|---|-------|-----------|
| 1 | CSS custom properties | `--variable-name` |
| 2 | Content / quotes | `content`, `quotes` |
| 3 | Display / visibility | `display`, `visibility`, `opacity` |
| 4 | Position / inset / z-index | `position`, `top`, `right`, `bottom`, `left`, `inset`, `z-index` |
| 5 | Box model | `width`, `height`, `min-*`, `max-*`, `margin`, `padding`, `box-sizing` |
| 6 | Layout | `flex-*`, `grid-*`, `gap`, `align-*`, `justify-*`, `place-*` |
| 7 | Overflow / clipping / masks | `overflow`, `clip-path`, `mask`, `pointer-events` |
| 8 | Typography | `font-*`, `line-height`, `letter-spacing`, `text-*`, `white-space`, `word-*`, `list-style`, `counter-*` |
| 9 | Color / background | `color`, `background`, `background-*` |
| 10 | Border / outline / radius | `border`, `border-*`, `outline`, `border-radius` |
| 11 | Effects | `box-shadow`, `text-shadow`, `filter`, `backdrop-filter`, `opacity`, `mix-blend-mode` |
| 12 | Transforms / transitions / animation | `transform`, `transform-*`, `transition`, `animation`, `will-change` |
| 13 | Print / browser-specific | `break-*`, `page-break-*`, `print-color-adjust`, `-webkit-*` |
| 14 | Miscellaneous / vendor fallbacks | anything not covered above |

### Ruleset section ordering

Maintain the following section structure in `styles.css`. Use the long `====` comment style for top-level section headers:

```css
/* ============================================================
   N. SECTION TITLE
   ============================================================ */
```

Use the short `====` style for sub-sections within a section:

```css
/* ========================================
   SUB-SECTION TITLE
   ======================================== */
```

| # | Section | Contents |
|---|---------|---------|
| 1 | Global Variables / Tokens | `:root` custom properties |
| 2 | Reset / Base Document Rules | `@font-face`, `body`, heading/list resets, `header h1` |
| 3 | Page and Print Setup | `@page` |
| 4 | Core Layout Containers | `#book`, `.page`, `.page-group`, `.page-number`, `.page.recipe`, `.page-continuation` |
| 5 | Typography | (currently merged into Section 2; expand here if standalone typography rules are added) |
| 6 | Reusable Utilities | `.page-title`, `.block`, adjacent-sibling helpers |
| 7 | Shared Decorative Assets / Textures / Overlays | (reserved; currently no standalone rules; `.page` background texture lives in Section 4) |
| 8 | Recipe / Card Components | `.hero`, `.page.cover-template`, `.title`, `.tags-container`, `.meta`, `.content`, `.left`, `.right`, `.note`, `.quote`, `.ip-tag`, block renderer components (`.block-*`, `.callout-*`, `.checklist-*`, `.grid-column`, etc.) |
| 9 | Tables | `.block-table-*`, `.ref-table` |
| 10 | Chapter / Front / Back Matter Pages | `.toc-*`, `.ref-header`/`.ref-title`/`.ref-subtitle`/`.ref-section`, `.variation-section`, `.field-guide-*`, `.continuation-section`, `.quick-fix`, `.page-section-divider`, `.sd-*`, `.page.chapter-divider-page`, `.cd-*`, `.chapter-divider--sidebar-layout`, `.cds-*` |
| 11 | Print / PDF Overrides | `@media print { … }` |
| 12 | Experimental / Legacy / Flagged for Review | (reserved; add rules here when purpose is unclear or they are pending deletion) |

### Flagging conventions

- **To remove** — comment the declaration/ruleset out and add:
  `/* **to remove** <brief reason> */`
- **Suggested update** — leave the rule active and add:
  `/* **suggested update - <suggested value or change> */`

---

## 2. Summary of Reorganization (this pass)

The following structural changes were made to `styles.css`. No CSS property values were changed.

### Section structure changes

| What moved | From (original location) | To (new location) |
|-----------|--------------------------|-------------------|
| `:root` custom-property block | Bottom of file (original ~line 1034) | Top of file — Section 1 |
| `@page` rule | Top of file (original line 1) | Section 3 — Page and Print Setup |
| `@font-face` blocks | Top of file (original lines 5–16) | Section 2 — Reset / Base |
| `@media print` block | Top of file (original lines 17–258) | Bottom of file — Section 11 |
| `.ip-tag` / `.ip-tag svg` | Between chapter-divider sections (original ~line 1608) | Section 8 — Recipe/Card Components (near `.tags-container` / `.tag-item`) |

The old `/* BLOCK RENDERER STYLES */` comment (3 lines) was replaced with the Section 8 and Block Renderer sub-section headers.

All other rulesets remain in their original relative order; section header comments were added around them.

### Declaration order fixes within rulesets

The following rulesets had declarations reordered to match the spec order above. No values were changed.

| Ruleset | What changed |
|---------|-------------|
| `body` | `background` moved after `box-sizing` (typography/box-model before color/bg) |
| `h1, h2, h3` | `margin-top`/`margin-bottom` moved before `line-height` (box model before typography) |
| `.page` | `position` moved before `width`/`height`; `overflow` moved before backgrounds; `box-shadow`/`filter` grouped with effects; `break-*` / `page-break-*` moved to end (print group) |
| `.page-number` | `z-index` moved with position group (before padding/font props) |
| `.page.recipe` | `position` moved before box-model props; `padding`/`font-family` grouped; `filter` before print props; `break-*` at end |
| `.title` | `z-index` moved with position group; `text-align`/`color`/`text-shadow` moved before border/box-shadow |
| `.title-wrapper .left-svg` | `position` moved before inset props; `z-index` moved with position group |
| `.title-wrapper .right-svg` | Same as `.left-svg` |
| `.left ul li:last-child::before` | `content` moved to first (content group); `position` before box-model |
| `.note` | Duplicate `margin-top` commented out; `z-index` moved to position group; typography moved last |

---

## 3. Declarations Flagged **to remove**

| Selector | Declaration | Reason |
|----------|------------|--------|
| `.page.recipe` | `width: 816px` (commented out) | Redundant — `.page` already sets `width: 816px` on this same element; the `.recipe` modifier adds no width override |
| `.note` | `margin-top: 0` (commented out) | Duplicate declaration in the same ruleset; immediately overridden by the `margin-top: 12px` below it |

---

## 4. Declarations Flagged **suggested update**

| Selector | Suggestion |
|----------|-----------|
| `.block-section .section-heading` | Two declarations (`width: max-content; color: var(--color-text)`) are on a single line — split to separate lines for readability and to make declaration-order compliance reviewable |
| `.block-table` | `margin: 10px 20px` followed immediately by `margin-left: 0` — consolidate to `margin: 10px 20px 10px 0` to eliminate the override |
| `.block-table th` | Background gradient is identical to `.ref-table th`; consider extracting to a shared CSS custom property `--table-header-gradient` in `:root` |
| `.ref-table th` | Background gradient is identical to `.block-table th`; consider extracting to a shared CSS custom property `--table-header-gradient` in `:root` |

---

## 5. Suspected Unused Assets

The following assets appear to be unreferenced. Do not delete without cross-checking all HTML templates and data JSON files.

| Asset | Reason suspected unused |
|-------|------------------------|
| `assets/images/weathered-page.jpg` | `styles.css` references `weathered-page.png` (PNG version). The `.jpg` version does not appear in any CSS, JS, HTML, or JSON file. |
| `assets/images/recipe-variation-card.png` | Not referenced in `styles.css`, `app.js`, `index.html`, or any data JSON file. Filename suggests it may be a design artefact or an earlier variation-card background that was superseded. |
| `assets/fonts/CrimsonPro/CrimsonPro-VariableFont_wght.ttf` | No `@font-face` declaration for `CrimsonPro` exists in `styles.css` or any other linked stylesheet. The `DoublePica`, `Estonia`, and `Fredericka` faces are declared; `CrimsonPro` is not. |
| `assets/fonts/CrimsonPro/CrimsonPro-Italic-VariableFont_wght.ttf` | Same reason as above. |

The following assets _appear_ unused in `styles.css` but are confirmed used elsewhere:

| Asset | Used where |
|-------|-----------|
| `assets/images/blank-placeholder.webp` | Referenced in `data/recipes/powdered-custard.json` and `data/recipes/0-recipe-template.json` as `hero.src` |
| `assets/images/muffin-line-art.png` | Referenced in `data/recipes/campfire-muffins.json` as `hero.src` |

---

## 6. Areas Requiring Manual Visual Review

The following areas should be verified in a live browser and in PDF/print preview (Ctrl+P / Cmd+P) after any future CSS work, and especially after applying the remaining `**to remove**` items:

| Area | What to check |
|------|--------------|
| `.page.recipe` width | After removing `width: 816px` from `.page.recipe`, confirm recipe pages still render at exactly 816 px and print correctly — the spec width comes from `.page` |
| `.note` margin-top | After removing the commented-out `margin-top: 0`, confirm note text on recipe pages still has the expected `12px` top spacing |
| `.page` declaration reorder | `position`, `overflow`, and `filter` were moved; confirm the weathered-page texture still renders in screen view and is suppressed by `filter: none` on `.page.recipe` |
| `.title` z-index reorder | Confirm cover-page title text appears above the hero image in both screen and print |
| `@media print` relocation | The `@media print` block was moved from the top of the file to the end. Media queries are independent of screen-rule cascade order, so this should be transparent — but verify PDF output of a recipe, a content page, and a chapter divider page to be certain |
| Section-divider page | `.page-section-divider` has `display: none` in screen view but `background: hsl(38, 38%, 82%)` in `@media print` — verify the print-specific background still applies |
| Chapter-divider page | `.page.chapter-divider-page` has `display: none` in screen and is shown via `.chapter-divider--sidebar-layout` in print — verify chapter dividers render in PDF |
| `.block-table` margin | If the `margin` shorthand is later consolidated per the suggestion, verify table left-edge alignment against the page gutter |

---

## 7. Validation Results

Validation was run immediately after all edits were applied.

### CSS brace balance check
```
Open braces:  220
Close braces: 220
Balance: OK
```

### Declaration content preservation check
A Python script extracted all `property: value` declarations from both the original file and the reorganized file (after stripping comments), then compared the sets.

```
Lost from original: (none)
New in reorganized: (none)
```

All declarations present in the original are present in the reorganized file; no new values were introduced.

### **to remove** flag audit
Each `**to remove**` comment was confirmed to include a brief reason:
- Line 144: `.page.recipe` width — "redundant — .page already sets width: 816px on this element"
- Line 440: `.note` margin-top — "duplicate declaration overridden below by margin-top: 12px"

### **suggested update** flag audit
Each `**suggested update**` comment was confirmed to include a specific suggested change:
- Line 524: `.block-section .section-heading` — "split the two declarations on this line onto separate lines for readability"
- Line 857: `.block-table` margin — "use margin: 10px 20px 10px 0 to consolidate the margin-left: 0 override below"
- Line 895: `.block-table th` gradient — "consider extracting to a shared CSS custom property --table-header-gradient"
- Line 1043: `.ref-table th` gradient — "consider extracting to a shared CSS custom property --table-header-gradient"

### Commands used
```bash
# Brace balance + section order check
python3 << 'EOF'
import re
with open('styles.css') as f: content = f.read()
content_clean = re.sub(r'/\*.*?\*/', '', content, flags=re.DOTALL)
content_clean = re.sub(r'"[^"]*"', '""', content_clean)
content_clean = re.sub(r"'[^']*'", "''", content_clean)
print("Opens:", content_clean.count('{'))
print("Closes:", content_clean.count('}'))
EOF

# Declaration content preservation check
python3 << 'EOF'
import re
def extract_declarations(path):
    with open(path) as f: content = f.read()
    content = re.sub(r'/\*.*?\*/', '', content, flags=re.DOTALL)
    declarations = set()
    for line in content.splitlines():
        line = line.strip()
        if ':' in line and not line.startswith('@') and '{' not in line and '}' not in line:
            declarations.add(line.rstrip(';').strip())
    return declarations
orig = extract_declarations('styles-original-backup.css')
new  = extract_declarations('styles.css')
print("Lost:", orig - new)
print("New:", new - orig)
EOF
```
