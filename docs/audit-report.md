# Audit Report

Generated: 2026-05-01T07:44:02.143Z

> Run `npm run audit` to regenerate. Rules in `docs/audit-rules.md`.

---

## Summary

| Metric | Value |
|---|---|
| Total findings | 147 |
| Auto-fixed | 0 |
| Files changed | 0 |
| Changed files | _none_ |

**By category:**

| Category | Total | High | Medium | Low |
|---|---|---|---|---|
| css | 12 | 1 | 9 | 2 |
| js | 1 | 0 | 1 | 0 |
| html | 3 | 1 | 0 | 2 |
| json | 61 | 7 | 38 | 16 |
| asset | 60 | 1 | 5 | 54 |
| renderer | 10 | 4 | 4 | 2 |

---

## CSS

| Confidence | Location | Description | Action Taken |
|---|---|---|---|
| Medium confidence | `styles.css` | JS emits class "render-status" but no CSS rule found; #render-status element absent from HTML too | — |
| Medium confidence | `styles.css` | JS emits class "render-status--ready" but no CSS rule found | — |
| Medium confidence | `styles.css` | JS emits class "render-status--loading" but no CSS rule found | — |
| High confidence | `styles.css` | renderChapterDivider() emits class "cd-contents-label" but no CSS rule defined for it | — |
| Low confidence | `styles.css` | "block-list--spaced" variant class has no dedicated CSS rule — may be intentional fallback to base .block-list styles | — |
| Medium confidence | `styles.css` | Continuation renderer emits "recipe-tips" but no CSS rule defined | — |
| Medium confidence | `styles.css` | Continuation renderer emits "recipe-tricks" but no CSS rule defined | — |
| Medium confidence | `styles.css` | Continuation renderer emits "recipe-troubleshooting" but no CSS rule defined | — |
| Medium confidence | `styles.css` | Continuation renderer emits "recipe-substitutions" but no CSS rule defined | — |
| Medium confidence | `styles.css` | Continuation renderer emits "recipe-notes" but no CSS rule defined | — |
| Medium confidence | `styles.css` | `.page-section-divider { display: none }` — CSS hides these pages; renderSectionDivider() exists but zero manifest entries trigger it | — |
| Low confidence | `styles.css` | `cd-style-{design}` — renderChapterDivider() emits dynamic `cd-style-<design>` class but no `cd-style-*` CSS rules found | — |

---

## JavaScript

| Confidence | Location | Description | Action Taken |
|---|---|---|---|
| Medium confidence | `app.js` | PAGE_HEIGHT: renderContent() uses 970, buildTOC() uses 1056 — different pagination math between the two paginators | — |

---

## HTML

| Confidence | Location | Description | Action Taken |
|---|---|---|---|
| High confidence | `index.html` | id="render-status" element absent from index.html; setRenderStatus() in app.js calls getElementById("render-status") — always no-op | — |
| Low confidence | `index.html:50` | Inline style="padding: 0px;" on #reference-guide — cosmetic inline style; should ideally be a CSS rule | — |
| Low confidence | `index.html:25` | Inline transform styles on .meta img icons — hardcoded pixel positioning; HTML comment notes alignment issues in print preview | — |

---

## JSON

| Confidence | Location | Description | Action Taken |
|---|---|---|---|
| Medium confidence | `data/recipes/apple-crisp.json` | hero.image.alt is empty | — |
| Medium confidence | `data/recipes/bacon-pepper-frittata.json` | hero.image.alt is empty | — |
| Low confidence | `data/recipes/bacon-pepper-frittata.json` | meta.packedWeight is empty — may be intentional for some recipe types | — |
| Medium confidence | `data/recipes/bread-pudding.json` | hero.image.alt is empty | — |
| Medium confidence | `data/recipes/breakfast-rice.json` | hero.image.alt is empty | — |
| Low confidence | `data/recipes/breakfast-rice.json` | meta.packedWeight is empty — may be intentional for some recipe types | — |
| Medium confidence | `data/recipes/campfire-baked-potato.json` | hero.image.alt is empty | — |
| Medium confidence | `data/recipes/campfire-calzone.json` | hero.image.alt is empty | — |
| Medium confidence | `data/recipes/campfire-donut-holes.json` | hero.image.alt is empty | — |
| Medium confidence | `data/recipes/cheddar-chicken-casserole.json` | hero.image.alt is empty | — |
| Medium confidence | `data/recipes/cheeseburger-baozi.json` | hero.image.alt is empty | — |
| Medium confidence | `data/recipes/chia-pudding.json` | hero.image.alt is empty | — |
| Medium confidence | `data/recipes/chicken-pot-pie.json` | hero.image.alt is empty | — |
| Medium confidence | `data/recipes/chili-mac.json` | hero.image.alt is empty | — |
| Medium confidence | `data/recipes/cinnamon-rolls.json` | hero.image.alt is empty | — |
| Medium confidence | `data/recipes/cold-soak-smoothie.json` | hero.image.alt is empty | — |
| Medium confidence | `data/recipes/dehydrated-soup.json` | hero.image.alt is empty | — |
| Medium confidence | `data/recipes/dump-cake.json` | hero.image.alt is empty | — |
| Medium confidence | `data/recipes/dutch-babies.json` | hero.image.alt is empty | — |
| Medium confidence | `data/recipes/dutch-oven-lasagna.json` | hero.image.alt is empty | — |
| Medium confidence | `data/recipes/foil-philly-cheese.json` | hero.image.alt is empty | — |
| Low confidence | `data/recipes/foil-philly-cheese.json` | meta.packedWeight is empty — may be intentional for some recipe types | — |
| Medium confidence | `data/recipes/gorp.json` | hero.image.alt is empty | — |
| Low confidence | `data/recipes/gorp.json` | meta.packedWeight is empty — may be intentional for some recipe types | — |
| Medium confidence | `data/recipes/loaded-trail-grits.json` | hero.image.alt is empty | — |
| Low confidence | `data/recipes/loaded-trail-grits.json` | meta.packedWeight is empty — may be intentional for some recipe types | — |
| Medium confidence | `data/recipes/maple-beef-jerky.json` | hero.image.alt is empty | — |
| Medium confidence | `data/recipes/mochi.json` | hero.image.alt is empty | — |
| Medium confidence | `data/recipes/oatmeal.json` | hero.image.alt is empty | — |
| Low confidence | `data/recipes/oatmeal.json` | meta.packedWeight is empty — may be intentional for some recipe types | — |
| High confidence | `data/recipes/oatmeal.json` | content.right.steps — all steps are empty strings | — |
| Medium confidence | `data/recipes/potato-chowder.json` | hero.image.alt is empty | — |
| High confidence | `data/recipes/powdered-custard.json` | hero.image.src references missing file: ../assets/images/blank-placeholder.webp | — |
| Medium confidence | `data/recipes/powdered-custard.json` | hero.image.alt is empty | — |
| Medium confidence | `data/recipes/protein-bars.json` | hero.image.alt is empty | — |
| Medium confidence | `data/recipes/ramen-carbonara.json` | hero.image.alt is empty | — |
| Medium confidence | `data/recipes/shephards-pie.json` | hero.image.alt is empty | — |
| Medium confidence | `data/recipes/stuffed-french-toast.json` | hero.image.alt is empty | — |
| Low confidence | `data/recipes/stuffed-french-toast.json` | meta.packedWeight is empty — may be intentional for some recipe types | — |
| Medium confidence | `data/recipes/taco-hashbrowns.json` | hero.image.alt is empty | — |
| Medium confidence | `data/recipes/trail-flatbread.json` | hero.image.alt is empty | — |
| Medium confidence | `data/recipes/trail-fudge.json` | hero.image.alt is empty | — |
| Medium confidence | `data/recipes/trail-pancakes.json` | hero.image.alt is empty | — |
| Medium confidence | `data/recipes/unstuffed-peppers.json` | hero.image.alt is empty | — |
| Medium confidence | `data/content/backpacking-stoves/backpacking-stoves.json` | Placeholder at blocks[10].text: "Your stove isn’t just gear—it’s your kitchen. Choose it based on how you actually eat, not how you think you should." — looks like unfilled template text | — |
| High confidence | `data/content/backpacking-stoves/make-alcohol-stove.json` | Unsupported block type "image" at blocks[3].items[1] | — |
| High confidence | `data/content/backpacking-stoves/make-alcohol-stove.json` | Unsupported block type "image" at blocks[7] | — |
| High confidence | `data/content/backpacking-stoves/make-alcohol-stove.json` | Unsupported block type "image" at blocks[8] | — |
| Medium confidence | `data/content/foundations/cook-systems.json` | Placeholder at blocks[0].text: "Your cooking system defines how you eat in the backcountry. It impacts weight, fuel usage, meal complexity, and overall efficiency. The right choice depends on your trip—not on what works best in isolation." — looks like unfilled template text | — |
| Medium confidence | `data/content/foundations/cook-systems.json` | Placeholder at blocks[4].text: "Your stove is only part of the system—fuel, cookware, and meal design all need to align with it." — looks like unfilled template text | — |
| High confidence | `data/content/foundations/logistics.json` | Unsupported block type "image" at blocks[8].items[1] | — |
| High confidence | `data/content/foundations/logistics.json` | Unsupported block type "image" at blocks[26] | — |
| Low confidence | `data/index.json` | Duplicate manifest title "Foundations" (2 times) | — |
| Low confidence | `data/index.json` | Duplicate manifest title "Camp Kitchens" (3 times) | — |
| Low confidence | `data/index.json` | Duplicate manifest title "Make-Ahead Meals" (2 times) | — |
| Low confidence | `data/index.json` | Duplicate manifest title "Stoveless Cooking" (2 times) | — |
| Low confidence | `data/index.json` | Duplicate manifest title "Backpacking Stoves" (2 times) | — |
| Low confidence | `data/index.json` | Duplicate manifest title "Campfire Cooking" (2 times) | — |
| Low confidence | `data/index.json` | Duplicate manifest title "Advanced & Alternative Cooking Methods" (2 times) | — |
| Low confidence | `data/index.json` | Duplicate manifest title "Water Safety" (2 times) | — |
| Low confidence | `data/index.json` | Duplicate manifest title "Appendix" (2 times) | — |

---

## Assets

| Confidence | Location | Description | Action Taken |
|---|---|---|---|
| High confidence | `assets/images/blank-placeholder.webp` | Referenced asset not found: assets/images/blank-placeholder.webp | — |
| Low confidence | `assets/images/baozi (1).png` | Asset appears unused: assets/images/baozi (1).png | — |
| Low confidence | `assets/images/chicken-casserole (1).png` | Asset appears unused: assets/images/chicken-casserole (1).png | — |
| Low confidence | `assets/images/chicken-pot-pie (1).png` | Asset appears unused: assets/images/chicken-pot-pie (1).png | — |
| Low confidence | `assets/images/file_000000000ba071fd9a7877ab7108ec4a.png` | Asset appears unused: assets/images/file_000000000ba071fd9a7877ab7108ec4a.png | — |
| Low confidence | `assets/images/file_00000000fb8071fdb352db093a0bb1a7.png` | Asset appears unused: assets/images/file_00000000fb8071fdb352db093a0bb1a7.png | — |
| Medium confidence | `assets/images/insulated-pouch-closed.png` | Asset appears unused: assets/images/insulated-pouch-closed.png | — |
| Medium confidence | `assets/images/insulated-pouch-multi.png` | Asset appears unused: assets/images/insulated-pouch-multi.png | — |
| Medium confidence | `assets/fonts/CrimsonPro/CrimsonPro-Italic-VariableFont_wght.ttf` | Asset appears unused: assets/fonts/CrimsonPro/CrimsonPro-Italic-VariableFont_wght.ttf | — |
| Medium confidence | `assets/fonts/CrimsonPro/CrimsonPro-VariableFont_wght.ttf` | Asset appears unused: assets/fonts/CrimsonPro/CrimsonPro-VariableFont_wght.ttf | — |
| Medium confidence | `assets/fonts/DoublePica/IMFellDoublePica-Regular.ttf` | Asset appears unused: assets/fonts/DoublePica/IMFellDoublePica-Regular.ttf | — |
| Low confidence | `assets/images/1-foundation.png` | Large asset: assets/images/1-foundation.png (3.5 MB) | — |
| Low confidence | `assets/images/2-kitchen.png` | Large asset: assets/images/2-kitchen.png (3.3 MB) | — |
| Low confidence | `assets/images/3-make-ahead.png` | Large asset: assets/images/3-make-ahead.png (3.5 MB) | — |
| Low confidence | `assets/images/4-stoveless.png` | Large asset: assets/images/4-stoveless.png (3.5 MB) | — |
| Low confidence | `assets/images/5-backpacking-stoves.png` | Large asset: assets/images/5-backpacking-stoves.png (3.0 MB) | — |
| Low confidence | `assets/images/6-campfire.png` | Large asset: assets/images/6-campfire.png (3.6 MB) | — |
| Low confidence | `assets/images/7-alt-cooking.png` | Large asset: assets/images/7-alt-cooking.png (3.5 MB) | — |
| Low confidence | `assets/images/8-water.png` | Large asset: assets/images/8-water.png (3.4 MB) | — |
| Low confidence | `assets/images/9-appendix.png` | Large asset: assets/images/9-appendix.png (3.3 MB) | — |
| Low confidence | `assets/images/apple-crisp.png` | Large asset: assets/images/apple-crisp.png (2.4 MB) | — |
| Low confidence | `assets/images/baozi (1).png` | Large asset: assets/images/baozi (1).png (2.1 MB) | — |
| Low confidence | `assets/images/baozi.png` | Large asset: assets/images/baozi.png (2.1 MB) | — |
| Low confidence | `assets/images/breakfast-quesadillas.png` | Large asset: assets/images/breakfast-quesadillas.png (3.0 MB) | — |
| Low confidence | `assets/images/calzone.png` | Large asset: assets/images/calzone.png (2.2 MB) | — |
| Low confidence | `assets/images/chia-pudding.png` | Large asset: assets/images/chia-pudding.png (2.5 MB) | — |
| Low confidence | `assets/images/chicken-casserole (1).png` | Large asset: assets/images/chicken-casserole (1).png (2.1 MB) | — |
| Low confidence | `assets/images/chicken-casserole.png` | Large asset: assets/images/chicken-casserole.png (3.0 MB) | — |
| Low confidence | `assets/images/chicken-pot-pie (1).png` | Large asset: assets/images/chicken-pot-pie (1).png (2.2 MB) | — |
| Low confidence | `assets/images/chicken-pot-pie.png` | Large asset: assets/images/chicken-pot-pie.png (2.5 MB) | — |
| Low confidence | `assets/images/chilli.png` | Large asset: assets/images/chilli.png (2.0 MB) | — |
| Low confidence | `assets/images/donut-holes.png` | Large asset: assets/images/donut-holes.png (2.0 MB) | — |
| Low confidence | `assets/images/dried-soup.png` | Large asset: assets/images/dried-soup.png (11.8 MB) | — |
| Low confidence | `assets/images/dutch-baby.png` | Large asset: assets/images/dutch-baby.png (2.5 MB) | — |
| Low confidence | `assets/images/file_000000000ba071fd9a7877ab7108ec4a.png` | Large asset: assets/images/file_000000000ba071fd9a7877ab7108ec4a.png (2.0 MB) | — |
| Low confidence | `assets/images/file_00000000fb8071fdb352db093a0bb1a7.png` | Large asset: assets/images/file_00000000fb8071fdb352db093a0bb1a7.png (2.9 MB) | — |
| Low confidence | `assets/images/flatbread.png` | Large asset: assets/images/flatbread.png (2.5 MB) | — |
| Low confidence | `assets/images/foil-philly.png` | Large asset: assets/images/foil-philly.png (2.5 MB) | — |
| Low confidence | `assets/images/french-toast.png` | Large asset: assets/images/french-toast.png (2.1 MB) | — |
| Low confidence | `assets/images/frittata.png` | Large asset: assets/images/frittata.png (2.3 MB) | — |
| Low confidence | `assets/images/front-cover.png` | Large asset: assets/images/front-cover.png (5.3 MB) | — |
| Low confidence | `assets/images/garlic-ramen.png` | Large asset: assets/images/garlic-ramen.png (3.4 MB) | — |
| Low confidence | `assets/images/insulated-pouch-closed.png` | Large asset: assets/images/insulated-pouch-closed.png (2.0 MB) | — |
| Low confidence | `assets/images/insulated-pouch-multi.png` | Large asset: assets/images/insulated-pouch-multi.png (2.3 MB) | — |
| Low confidence | `assets/images/jerky-noodles.png` | Large asset: assets/images/jerky-noodles.png (3.0 MB) | — |
| Low confidence | `assets/images/meatloaf.png` | Large asset: assets/images/meatloaf.png (2.6 MB) | — |
| Low confidence | `assets/images/mochi.png` | Large asset: assets/images/mochi.png (2.1 MB) | — |
| Low confidence | `assets/images/notecard.png` | Large asset: assets/images/notecard.png (2.0 MB) | — |
| Low confidence | `assets/images/oatmeal.png` | Large asset: assets/images/oatmeal.png (2.3 MB) | — |
| Low confidence | `assets/images/pancakes.png` | Large asset: assets/images/pancakes.png (2.3 MB) | — |
| Low confidence | `assets/images/parchment.png` | Large asset: assets/images/parchment.png (3.7 MB) | — |
| Low confidence | `assets/images/pizza-wraps.png` | Large asset: assets/images/pizza-wraps.png (2.8 MB) | — |
| Low confidence | `assets/images/potato-chowder.png` | Large asset: assets/images/potato-chowder.png (2.7 MB) | — |
| Low confidence | `assets/images/ramen-carbonara.png` | Large asset: assets/images/ramen-carbonara.png (2.3 MB) | — |
| Low confidence | `assets/images/shephards-pie.png` | Large asset: assets/images/shephards-pie.png (2.4 MB) | — |
| Low confidence | `assets/images/sloppy-joes.png` | Large asset: assets/images/sloppy-joes.png (2.1 MB) | — |
| Low confidence | `assets/images/thanksgiving.png` | Large asset: assets/images/thanksgiving.png (2.7 MB) | — |
| Low confidence | `assets/images/trail-bars.png` | Large asset: assets/images/trail-bars.png (2.4 MB) | — |
| Low confidence | `assets/images/unstuffed-peppers.png` | Large asset: assets/images/unstuffed-peppers.png (3.1 MB) | — |
| Low confidence | `assets/images/weathered-page.png` | Large asset: assets/images/weathered-page.png (14.9 MB) | — |

---

## Renderer / Content Mismatch

| Confidence | Location | Description | Action Taken |
|---|---|---|---|
| High confidence | `app.js` | renderSectionDivider() coded but zero "section-divider" entries in data/index.json — renderer unreachable | — |
| High confidence | `app.js` | countPages() defined but never called; getAllPages() is used in the render pipeline | — |
| High confidence | `app.js` | FIELD_GUIDE_ICONS inside renderContinuationPage() — all values empty strings; icon feature is vestigial | — |
| High confidence | `app.js` | sections[] array inside renderContinuationPage() — built and populated but never referenced in rendered DOM output | — |
| Medium confidence | `app.js` | PAGE_HEIGHT: renderContent() uses 970, buildTOC() uses 1056 — inconsistent pagination math, may cause TOC page-number drift | — |
| Medium confidence | `app.js` | renderContent() legacy fallback handles string data.content; preface.json and how-to-use.json still use this format | — |
| Medium confidence | `app.js` | template param in renderCover(data, template) is accepted but never read; covers always built with createElement | — |
| Medium confidence | `app.js` | #render-status element absent from index.html; setRenderStatus() silently no-ops on every call | — |
| Low confidence | `app.js` | .page.chapter-divider-page has display:none in base CSS; sidebar variant overrides with display:flex — intentional but ambiguous | — |
| Low confidence | `app.js` | sanitizeText() is a trivial alias for safeString() with no additional sanitization behaviour | — |

---

## Low Confidence / Manual Review

The following findings require manual review before any action is taken:

- **`styles.css`** — "block-list--spaced" variant class has no dedicated CSS rule — may be intentional fallback to base .block-list styles
- **`styles.css`** — `cd-style-{design}` — renderChapterDivider() emits dynamic `cd-style-<design>` class but no `cd-style-*` CSS rules found
- **`index.html`** — Inline style="padding: 0px;" on #reference-guide — cosmetic inline style; should ideally be a CSS rule
- **`index.html`** — Inline transform styles on .meta img icons — hardcoded pixel positioning; HTML comment notes alignment issues in print preview
- **`data/recipes/bacon-pepper-frittata.json`** — meta.packedWeight is empty — may be intentional for some recipe types
- **`data/recipes/breakfast-rice.json`** — meta.packedWeight is empty — may be intentional for some recipe types
- **`data/recipes/foil-philly-cheese.json`** — meta.packedWeight is empty — may be intentional for some recipe types
- **`data/recipes/gorp.json`** — meta.packedWeight is empty — may be intentional for some recipe types
- **`data/recipes/loaded-trail-grits.json`** — meta.packedWeight is empty — may be intentional for some recipe types
- **`data/recipes/oatmeal.json`** — meta.packedWeight is empty — may be intentional for some recipe types
- **`data/recipes/stuffed-french-toast.json`** — meta.packedWeight is empty — may be intentional for some recipe types
- **`data/index.json`** — Duplicate manifest title "Foundations" (2 times)
- **`data/index.json`** — Duplicate manifest title "Camp Kitchens" (3 times)
- **`data/index.json`** — Duplicate manifest title "Make-Ahead Meals" (2 times)
- **`data/index.json`** — Duplicate manifest title "Stoveless Cooking" (2 times)
- **`data/index.json`** — Duplicate manifest title "Backpacking Stoves" (2 times)
- **`data/index.json`** — Duplicate manifest title "Campfire Cooking" (2 times)
- **`data/index.json`** — Duplicate manifest title "Advanced & Alternative Cooking Methods" (2 times)
- **`data/index.json`** — Duplicate manifest title "Water Safety" (2 times)
- **`data/index.json`** — Duplicate manifest title "Appendix" (2 times)
- **`assets/images/baozi (1).png`** — Asset appears unused: assets/images/baozi (1).png
- **`assets/images/chicken-casserole (1).png`** — Asset appears unused: assets/images/chicken-casserole (1).png
- **`assets/images/chicken-pot-pie (1).png`** — Asset appears unused: assets/images/chicken-pot-pie (1).png
- **`assets/images/file_000000000ba071fd9a7877ab7108ec4a.png`** — Asset appears unused: assets/images/file_000000000ba071fd9a7877ab7108ec4a.png
- **`assets/images/file_00000000fb8071fdb352db093a0bb1a7.png`** — Asset appears unused: assets/images/file_00000000fb8071fdb352db093a0bb1a7.png
- **`assets/images/1-foundation.png`** — Large asset: assets/images/1-foundation.png (3.5 MB)
- **`assets/images/2-kitchen.png`** — Large asset: assets/images/2-kitchen.png (3.3 MB)
- **`assets/images/3-make-ahead.png`** — Large asset: assets/images/3-make-ahead.png (3.5 MB)
- **`assets/images/4-stoveless.png`** — Large asset: assets/images/4-stoveless.png (3.5 MB)
- **`assets/images/5-backpacking-stoves.png`** — Large asset: assets/images/5-backpacking-stoves.png (3.0 MB)
- **`assets/images/6-campfire.png`** — Large asset: assets/images/6-campfire.png (3.6 MB)
- **`assets/images/7-alt-cooking.png`** — Large asset: assets/images/7-alt-cooking.png (3.5 MB)
- **`assets/images/8-water.png`** — Large asset: assets/images/8-water.png (3.4 MB)
- **`assets/images/9-appendix.png`** — Large asset: assets/images/9-appendix.png (3.3 MB)
- **`assets/images/apple-crisp.png`** — Large asset: assets/images/apple-crisp.png (2.4 MB)
- **`assets/images/baozi (1).png`** — Large asset: assets/images/baozi (1).png (2.1 MB)
- **`assets/images/baozi.png`** — Large asset: assets/images/baozi.png (2.1 MB)
- **`assets/images/breakfast-quesadillas.png`** — Large asset: assets/images/breakfast-quesadillas.png (3.0 MB)
- **`assets/images/calzone.png`** — Large asset: assets/images/calzone.png (2.2 MB)
- **`assets/images/chia-pudding.png`** — Large asset: assets/images/chia-pudding.png (2.5 MB)
- **`assets/images/chicken-casserole (1).png`** — Large asset: assets/images/chicken-casserole (1).png (2.1 MB)
- **`assets/images/chicken-casserole.png`** — Large asset: assets/images/chicken-casserole.png (3.0 MB)
- **`assets/images/chicken-pot-pie (1).png`** — Large asset: assets/images/chicken-pot-pie (1).png (2.2 MB)
- **`assets/images/chicken-pot-pie.png`** — Large asset: assets/images/chicken-pot-pie.png (2.5 MB)
- **`assets/images/chilli.png`** — Large asset: assets/images/chilli.png (2.0 MB)
- **`assets/images/donut-holes.png`** — Large asset: assets/images/donut-holes.png (2.0 MB)
- **`assets/images/dried-soup.png`** — Large asset: assets/images/dried-soup.png (11.8 MB)
- **`assets/images/dutch-baby.png`** — Large asset: assets/images/dutch-baby.png (2.5 MB)
- **`assets/images/file_000000000ba071fd9a7877ab7108ec4a.png`** — Large asset: assets/images/file_000000000ba071fd9a7877ab7108ec4a.png (2.0 MB)
- **`assets/images/file_00000000fb8071fdb352db093a0bb1a7.png`** — Large asset: assets/images/file_00000000fb8071fdb352db093a0bb1a7.png (2.9 MB)
- **`assets/images/flatbread.png`** — Large asset: assets/images/flatbread.png (2.5 MB)
- **`assets/images/foil-philly.png`** — Large asset: assets/images/foil-philly.png (2.5 MB)
- **`assets/images/french-toast.png`** — Large asset: assets/images/french-toast.png (2.1 MB)
- **`assets/images/frittata.png`** — Large asset: assets/images/frittata.png (2.3 MB)
- **`assets/images/front-cover.png`** — Large asset: assets/images/front-cover.png (5.3 MB)
- **`assets/images/garlic-ramen.png`** — Large asset: assets/images/garlic-ramen.png (3.4 MB)
- **`assets/images/insulated-pouch-closed.png`** — Large asset: assets/images/insulated-pouch-closed.png (2.0 MB)
- **`assets/images/insulated-pouch-multi.png`** — Large asset: assets/images/insulated-pouch-multi.png (2.3 MB)
- **`assets/images/jerky-noodles.png`** — Large asset: assets/images/jerky-noodles.png (3.0 MB)
- **`assets/images/meatloaf.png`** — Large asset: assets/images/meatloaf.png (2.6 MB)
- **`assets/images/mochi.png`** — Large asset: assets/images/mochi.png (2.1 MB)
- **`assets/images/notecard.png`** — Large asset: assets/images/notecard.png (2.0 MB)
- **`assets/images/oatmeal.png`** — Large asset: assets/images/oatmeal.png (2.3 MB)
- **`assets/images/pancakes.png`** — Large asset: assets/images/pancakes.png (2.3 MB)
- **`assets/images/parchment.png`** — Large asset: assets/images/parchment.png (3.7 MB)
- **`assets/images/pizza-wraps.png`** — Large asset: assets/images/pizza-wraps.png (2.8 MB)
- **`assets/images/potato-chowder.png`** — Large asset: assets/images/potato-chowder.png (2.7 MB)
- **`assets/images/ramen-carbonara.png`** — Large asset: assets/images/ramen-carbonara.png (2.3 MB)
- **`assets/images/shephards-pie.png`** — Large asset: assets/images/shephards-pie.png (2.4 MB)
- **`assets/images/sloppy-joes.png`** — Large asset: assets/images/sloppy-joes.png (2.1 MB)
- **`assets/images/thanksgiving.png`** — Large asset: assets/images/thanksgiving.png (2.7 MB)
- **`assets/images/trail-bars.png`** — Large asset: assets/images/trail-bars.png (2.4 MB)
- **`assets/images/unstuffed-peppers.png`** — Large asset: assets/images/unstuffed-peppers.png (3.1 MB)
- **`assets/images/weathered-page.png`** — Large asset: assets/images/weathered-page.png (14.9 MB)
- **`app.js`** — .page.chapter-divider-page has display:none in base CSS; sidebar variant overrides with display:flex — intentional but ambiguous
- **`app.js`** — sanitizeText() is a trivial alias for safeString() with no additional sanitization behaviour

---

_End of report. Re-run `npm run audit` to refresh._
