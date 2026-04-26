# Design Experimentation Sandbox

Isolated design exploration for the Backcountry Cookbook project.
**No production files were modified.** All experiments are self-contained.

---

## Directory Structure

```
experiments/
├── shared/
│   └── base.css               # Shared page foundation (816×1056px, print rules)
├── dividers/
│   ├── var-a-field-manual.html
│   ├── var-b-rugged-notebook.html
│   └── var-c-ranger-handbook.html
├── recipes/
│   ├── var-a-field-manual.html
│   ├── var-b-rugged-notebook.html
│   └── var-c-ranger-handbook.html
├── continuations/
│   ├── var-a-field-manual.html
│   ├── var-b-rugged-notebook.html
│   └── var-c-ranger-handbook.html
├── content/
│   ├── var-a-field-manual.html
│   ├── var-b-rugged-notebook.html
│   └── var-c-ranger-handbook.html
├── icons/
│   └── icon-system.html
├── typography/
│   └── typography-system.html
└── outputs/                   # Export PDFs/PNGs go here
```

---

## Sample Source Content

| Category    | Source file                                         |
|-------------|-----------------------------------------------------|
| Divider     | `data/covers/campfire-chapter.json`                 |
| Recipe (1)  | `data/recipes/chili-mac.json`                       |
| Recipe (2)  | `data/recipes/ramen-carbonara.json` (secondary ref) |
| Continuation| Custom deep-content page (chili mac extended)       |
| Content     | `data/content/foundations/` (field cooking section) |

---

## Design Variations

### Three Core Directions

| Direction             | Philosophy                                                                                    |
|-----------------------|-----------------------------------------------------------------------------------------------|
| **Var A — Field Manual**     | Clean, high-density reference. Strong typographic hierarchy, minimal ornamentation. Rules and structure carry meaning. Feels like a technical field guide. |
| **Var B — Rugged Notebook**  | Worn field journal. Dark header bands, warm tan palette, bracket/stamp-style marks. Feels tactile and handworked. |
| **Var C — Ranger Handbook**  | Vintage government-manual aesthetic. Double-rule borders, ornamental dividers, numbered sections, drop caps. Feels authoritative and timeless. |

---

## Page-Type Notes

### Divider Pages (`/dividers/`)

#### Var A — Field Manual
- **Changed:** Replaced image-dependent hero with full-typography composition. Left-aligned title with large vertical rule accent. Metadata strip at bottom.
- **Why:** Reduces dependency on photography quality. Strong even without a hero image.
- **Strengths:** Works at any print resolution; highly legible chapter marker.
- **Weaknesses:** Less dramatic than photo-backed designs; may feel sparse on short chapter titles.
- **Recommended Use:** Chapters with concise names (1–3 words).

#### Var B — Rugged Notebook
- **Changed:** Dark full-bleed background (#231a0e). Large outlined title treatment. Horizontal band with chapter number. Texture via letterpress-style CSS shadow.
- **Why:** Creates maximum visual contrast between chapter divider and recipe pages.
- **Strengths:** High drama, clear chapter break signal, readable at a glance.
- **Weaknesses:** Heavy ink use in print; all-caps long titles compress poorly.
- **Recommended Use:** Mid-chapter dividers where contrast is needed.

#### Var C — Ranger Handbook
- **Changed:** Centered composition with ornamental rule above/below title. Serif italic chapter name. Vintage badge-style chapter number.
- **Why:** Honors the heritage/craft identity of backcountry cooking.
- **Strengths:** Beautiful at slow reading pace; strong sense of place.
- **Weaknesses:** More complex; requires careful kerning/title length control.
- **Recommended Use:** Front matter, section openers, and special chapters.

---

### Recipe Pages (`/recipes/`)

All variations source content from **Chili Mac** (`data/recipes/chili-mac.json`).

#### Var A — Field Manual
- **Changed:** Two-column layout (ingredients left, steps right). Ingredients use dotted-rule baseline grid. Steps use large number + em-rule. Metadata in a ruled strip above content.
- **Why:** Maximizes information density while maintaining clear scanning hierarchy.
- **Strengths:** Best readability during active cooking; all information visible at once.
- **Weaknesses:** Dense — some users may find it intimidating.
- **Recommended Use:** Recipes with 6+ ingredients and 5+ steps.

#### Var B — Rugged Notebook
- **Changed:** Full-width dark header with recipe title. Cream body with warm rules. Steps use filled circle step numbers. Ingredient group headers use the rust accent color.
- **Why:** Creates strong visual identity that distinguishes recipe pages from content pages.
- **Strengths:** Visually distinctive; warm and approachable.
- **Weaknesses:** Header takes significant vertical space; less room for content.
- **Recommended Use:** Featured or hero recipes. Shorter ingredient lists.

#### Var C — Ranger Handbook
- **Changed:** Outer border frame (double rule). Centered recipe title with ornamental divider. Recipe body in justified text. Ingredients in compact two-column format. Steps in hanging-indent format.
- **Why:** Brings a sense of occasion and formality appropriate for the most-loved recipes.
- **Strengths:** Beautiful as a printed artifact; polished.
- **Weaknesses:** Formal feel may not suit casual trail meals.
- **Recommended Use:** Classic recipes, featured dishes, or show-stopping meals.

---

### Continuation Pages (`/continuations/`)

All variations present extended technique content (chili mac continued: troubleshooting, variations, storage).

#### Var A — Field Manual
- **Changed:** Structured multi-section layout (Troubleshooting, Variations, Storage). Each section uses a rule separator and uppercase label. Troubleshooting uses a two-column problem/solution table. Callout for altitude note.
- **Why:** Continuation pages should feel like a reference — not narrative filler.
- **Strengths:** Highly scannable; expert knowledge is immediately accessible.
- **Weaknesses:** Can feel cold without narrative throughline.
- **Recommended Use:** Technical content, troubleshooting, reference material.

#### Var B — Rugged Notebook
- **Changed:** "Field Notes" section identity header. Narrative-first layout flows naturally into structured tips. Bracket-style callouts. Wide margin annotation column.
- **Why:** Some continuation content has a storytelling quality that benefits from a warmer treatment.
- **Strengths:** Feels exploratory and editorial; draws readers in.
- **Weaknesses:** Harder to scan quickly; doesn't suit pure reference content.
- **Recommended Use:** Technique deep-dives, ingredient context, narrative tips.

#### Var C — Ranger Handbook
- **Changed:** Official-manual section numbering (1.1, 1.2…). Formal section titles with ornamental rules. Problem/cause/solution structured as a register table. Field notes in a stamp callout.
- **Why:** Some readers trust authoritative formats for technical information.
- **Strengths:** High credibility; structured and thorough.
- **Weaknesses:** May feel overly formal for a cookbook.
- **Recommended Use:** Food safety content, water treatment, technique standards.

---

### Content Pages (`/content/`)

All variations present a two-page multi-page content spread: "Cooking Without a Kitchen."

#### Var A — Field Manual
- **Changed:** Two-page layout with consistent page header strip (section + page title + page number). Section headings use thin rule separators. In-line callout strips. Pull-quote via font-size and italic only (no box).
- **Why:** Carries the same visual language of the recipe pages for consistency.
- **Strengths:** Cohesive with recipe system; very legible.
- **Weaknesses:** Can look similar to recipe pages without clear page-type signal.
- **Recommended Use:** All general content pages.

#### Var B — Rugged Notebook
- **Changed:** Two-column body layout. Dark header band on page 1 with chapter title. Annotation strip spans full width between sections. Blockquote with large typographic quote mark.
- **Why:** Content-heavy pages benefit from a two-column scan pattern.
- **Strengths:** Handles large amounts of text well; natural column break rhythm.
- **Weaknesses:** Two-column may confuse page-break continuity; tricky in print.
- **Recommended Use:** Dense reference material (gear guides, ingredient references).

#### Var C — Ranger Handbook
- **Changed:** Outer border frame persists across both pages. Centered page header with section breadcrumb. Numbered sections (§1, §2…) with hanging title format. Double-ruled data table. Two-column bullet lists. Drop cap on first paragraph of each page.
- **Why:** Extended content benefits from a structure system that guides reading order.
- **Strengths:** Authoritative and organized; confident at high word counts.
- **Weaknesses:** Complex visual grammar; slower to parse.
- **Recommended Use:** Technical reference sections, field standards, water safety.

---

## Icon System (`/icons/`)

**File:** `icons/icon-system.html`

- **Set:** 12 functional icons (Fire, Stove, Cookware, Water, Temp, Time, Serves, Pack Weight, Altitude, Vegetarian, Dehydrate, No Cook)
- **Style:** Line-only SVG (`stroke`, no `fill`), 20×20 viewBox, `stroke-linecap: round`
- **Sizes tested:** 12px (inline text), 16px (metadata strip), 20px (section accent), 28px (decorative)
- **Contexts tested:**
  - A: Reference grid (all icons labeled)
  - B: Inline metadata strip (practical recipe usage)
  - C: Tag-style icon+label chips
  - D: Size comparison at four scales
- **Guidance:** Icons should always appear alongside a visible text label except in the metadata-strip context where repeated icons establish established meaning. Never use icons as decorative fill.

---

## Typography System (`/typography/`)

**File:** `typography/typography-system.html`

- **Page 1:** Scale comparison (h1–h4, body, small, label) across Field Manual and Rugged Notebook palettes. Contextual usage (steps, ingredients, callouts, pull-quotes).
- **Page 2:** Spacing rhythm scale (4px → 48px). Recipe metadata label styles. Heading hierarchy in context.

### Key scale decisions:

| Level | Field Manual | Rugged Notebook |
|-------|-------------|-----------------|
| H1    | 36px / 700 / -0.02em tracking | 34px / 700 / italic |
| H2    | 22px / 700 | 21px / 700 |
| H3    | 14px / 700 / uppercase / 0.1em | 13px / 700 / uppercase / rust |
| H4    | 11.5px / 700 | 11px / 700 |
| Body  | 10.5px / 1.68 line-height | 10px / 1.7 |
| Small | 8.5px | 8.5px |
| Label | 7.5px / uppercase / 0.28em | 7.5px / uppercase / rust |

---

## Implementation / Safety Notes

- All files are self-contained HTML + scoped inline CSS
- Base page shell is shared via `../shared/base.css`
- No production files (`app.js`, `styles.css`, `data/`) were modified
- No new renderer logic was introduced
- All styles are scoped to variation-specific class names
- Files can be opened directly in any browser; no build step required

---

## Next Steps (Recommendations)

1. **Print review** each variation in Chrome (Ctrl+P, Save as PDF, Letter, No margin, Background graphics on)
2. **Compare** divider + recipe + continuation as a group — does the system cohere?
3. **Select** one primary direction (or a hybrid) to carry forward
4. **Token extraction** — if a direction is chosen, extract CSS variables into the main `styles.css`
5. **Icon integration** — chosen icons can be embedded as inline SVG in `app.js` renderer or as a shared sprite
