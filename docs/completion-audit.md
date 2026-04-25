# Cookbook Completion Audit

**Audited:** April 25, 2026  
**Scope:** All JSON content, assets, renderer behavior, and structural integrity

---

## Overall Readiness Summary

| Area | Estimated Completion |
|---|---|
| Recipe content | ~52% |
| Continuation pages | ~45% |
| Variation sections | ~40% |
| Non-recipe content pages | ~75% |
| Visual assets | ~92% |
| Book structure / index integrity | ~85% |
| **Overall** | **~58%** |

### What is left at a high level

- **22 of 46 recipes** have empty or template-level steps and/or ingredients — they are shells with structure but no actual content
- **3 critical structural errors** block correct rendering (missing cover file, wrong content in a file, file not in index)
- **2 foundational pages** (Preface and How to Use This Book) are near-empty single-sentence stubs
- A large number of recipes with real content still lack variation sections
- The Reference Guide is hardcoded in HTML and underdeveloped relative to the book's scope

### Biggest blockers to calling the book "finished"

1. **22 blank recipes** — steps and ingredients are template placeholders (`""` / `1000 cal`)
2. `data/content/make-ahead/make-ahead-philosophy.json` contains **Solar Cooking content, not Make-Ahead Philosophy** — a copy/paste error that produces a wrong page in that chapter
3. `data/covers/alternative-cooking.json` **does not exist** — the index references it, causing a 404 at render
4. `data/recipes/powdered-custard.json` is **not in the index** — this complete recipe is invisible
5. Preface and How-to-Use pages render as a single sentence each instead of real content

---

## High Priority Remaining Work

1. Write steps and correct missing/empty ingredients for all 22 incomplete recipes (see table below)
2. Fix `make-ahead-philosophy.json` — replace Solar Cooking content with actual Make-Ahead Philosophy
3. Create `data/covers/alternative-cooking.json` to fix broken chapter cover
4. Add `powdered-custard.json` to `data/index.json`
5. Convert `preface.json` and `how-to-use.json` from old string schema to block-based system with real content
6. Fix the variation bug in `almost-instant-cheescake.json` — variation is labeled "Cold-Soak Pad Thai" with Pad Thai content (copied from `ramen-pad-thai.json`)
7. Write actual calorie and weight values for all 22 incomplete recipes (all currently show `1000` / `""`)
8. Write continuation pages for the 10+ complete recipes that still have only template placeholder continuation content

---

## Recipe Completion Breakdown

| Recipe | File | Status | Key Gaps | Priority |
|---|---|---|---|---|
| Almost Instant Cheesecake | `almost-instant-cheescake.json` | **Near** | Variation section contains Pad Thai content (copy/paste bug); variation should be a Cheesecake variant | High |
| Apple Crisp | `apple-crisp.json` | **Incomplete** | All 4 steps empty; no weight; no calorie data (`1000` placeholder); template continuation; no variation | High |
| Bacon Bell Pepper Frittata | `bacon-pepper-frittata.json` | **Incomplete** | All 4 steps empty; no weight; template continuation; no variation | High |
| Bean Burrito | `bean-burrito.json` | **Complete** | — | — |
| Steamed Bread Pudding | `bread-pudding.json` | **Complete** | — | — |
| Breakfast Quesadillas | `breakfast-quesadillas.json` | **Complete** | — | — |
| Breakfast Rice | `breakfast-rice.json` | **Incomplete** | All 4 steps empty; no weight; template continuation; no variation | High |
| Campfire Baked Potato | `campfire-baked-potato.json` | **Incomplete** | All 4 steps empty; no weight; no variation; has a real continuation — steps must be written to match it | High |
| Campfire Calzone | `campfire-calzone.json` | **Incomplete** | All 4 steps empty; no weight; variation title "Stromboli" exists but no ingredient changes or steps written | High |
| Campfire Donut Holes | `campfire-donut-holes.json` | **Incomplete** | All 4 steps empty; no weight; no variation; no continuation | High |
| Campfire Baked Muffins | `campfire-muffins.json` | **Near** | Has real steps; only 3 ingredients (very bare); image is line-art style, inconsistent with rest of book | Medium |
| Cheddar Chicken Casserole | `cheddar-chicken-casserole.json` | **Incomplete** | All 4 steps empty; only 3 ingredients; no weight; no variation; no continuation | High |
| Cheeseburger Baozi | `cheeseburger-baozi.json` | **Near** | Complete steps and continuation; no variation section at all | Medium |
| Chia Pudding | `chia-pudding.json` | **Near** | Only 1 step (very thin for a full recipe page); variation is present and good | Medium |
| Chicken Pot Pie | `chicken-pot-pie.json` | **Incomplete** | All 4 steps empty; only 4 ingredients; no weight; no variation; has template continuation | High |
| Classic Chili Mac | `chili-mac.json` | **Complete** | — | — |
| Cinnamon Rolls | `cinnamon-rolls.json` | **Complete** | — | — |
| Cold Soak Smoothie | `cold-soak-smoothie.json` | **Near** | Uses `fruit.png` (generic); a smoothie-specific image would strengthen the page | Low |
| Dehydrated Soup | `dehydrated-soup.json` | **Incomplete** | All ingredients empty; all 4 steps empty; no weight; no variation; template continuation — pure shell | High |
| Dump Cake | `dump-cake.json` | **Incomplete** | All 4 steps empty; no weight; no variation; no continuation | High |
| Dutch Baby Pancakes | `dutch-babies.json` | **Incomplete** | ALL ingredients empty; ALL steps empty; no weight; variation title "Fried Banana Dutch Baby" exists but no content; has a complete continuation — steps must match it | High |
| Dutch Oven Lasagna | `dutch-oven-lasagna.json` | **Incomplete** | All 4 steps empty; no weight; no variation; no continuation | High |
| Foil Philly Cheese | `foil-philly-cheese.json` | **Incomplete** | All 4 steps empty; no weight; no variation; template continuation | High |
| Garlic Parmesan Ramen | `garlic-parm-ramen.json` | **Complete** | — | — |
| DIY Trail Mix | `gorp.json` | **Complete** | — | — |
| Jerky Noodles | `jerky-noodles.json` | **Complete** | — | — |
| Loaded Trail Grits | `loaded-trail-grits.json` | **Incomplete** | All 4 steps empty; only 3 ingredients listed; no weight; template continuation; no variation | High |
| Maple Beef Jerky | `maple-beef-jerky.json` | **Incomplete** | 2 of 3 ingredients empty; all 4 steps empty; no weight; template continuation; no variation | High |
| Make-Ahead Meatloaf | `meatloaf.json` | **Near** | Steps complete; no variation; continuation is real but a variation section is missing | Medium |
| Mochi | `mochi.json` | **Incomplete** | All 4 steps empty; no weight; no variation; has a complete continuation — steps must match it; questionable field-usability (needs detail on no-cook mochi prep) | High |
| Loaded Oatmeal | `oatmeal.json` | **Incomplete** | All 4 steps empty; no weight; template continuation; no variation | High |
| One-Pot Thanksgiving | `one-pot-thanksgiving.json` | **Complete** | — | — |
| Pina Colada Energy Balls | `pina-colada-energy-balls.json` | **Complete** | — | — |
| Pizza Wraps | `pizza-wraps.json` | **Near** | Steps present but recipe is thin (3 steps, 4 ingredients); this recipe needs more substance | Medium |
| Hearty Potato Chowder | `potato-chowder.json` | **Complete** | — | — |
| Powdered Custard | `powdered-custard.json` | **Near** | Complete recipe with steps, but: uses `blank-placeholder.webp`; **not in `data/index.json`** — invisible in book; no variation | High |
| Homemade Protein Bars | `protein-bars.json` | **Incomplete** | All 4 steps empty; ingredients have real data but no weight; template continuation; no variation; title has typo "Protien" | High |
| Ramen Carbonara | `ramen-carbonara.json` | **Incomplete** | All 4 steps empty; only 3 ingredients (underdeveloped); no weight; template continuation; no variation | High |
| Ramen Pad Thai | `ramen-pad-thai.json` | **Complete** | — | — |
| Red Lentil Sloppy Joes | `red-lentil-sloppy-joes.json` | **Near** | Complete recipe; no variation (lentils + different sauce, vegan swap, or grain swap would add value) | Low |
| Simple Shepherd's Pie | `shephards-pie.json` | **Near** | Complete recipe; no variation | Low |
| Stuffed French Toast | `stuffed-french-toast.json` | **Near** | Complete steps (5); has variation "Fried Breakfast Sandwich"; template continuation (placeholder strings) | Medium |
| Cheesy Taco Hashbrowns | `taco-hashbrowns.json` | **Near** | Steps complete; no variation; template continuation | Medium |
| Trail Flatbread | `trail-flatbread.json` | **Incomplete** | All 4 steps empty; no weight; variation title "Cinnamon Bread" with no content; template continuation | High |
| Trail Fudge | `trail-fudge.json` | **Incomplete** | ALL ingredients empty; ALL steps empty; no weight; no variation; no continuation — pure template shell | High |
| Trail Pancakes | `trail-pancakes.json` | **Incomplete** | All 4 steps empty; no weight; variation title "Johnny Cakes" with no content; no continuation | High |
| Unstuffed Peppers | `unstuffed-peppers.json` | **Near** | Complete steps; no variation | Low |

**Summary:** 15 Complete · 13 Near · 22 Incomplete (technically: 0 content)

---

## Continuation & Variation Gaps

| Recipe | Type | Issue | Suggested Improvement |
|---|---|---|---|
| Apple Crisp | Continuation | Template placeholder strings (`"Add tips here"`) | Write tips about topping crispness control, Dutch oven coal management, and moisture balance |
| Bacon Bell Pepper Frittata | Continuation | Template placeholder | Write guidance on egg cooking temperature, avoiding rubbery texture, and cast iron heat control |
| Bean Burrito | Continuation | Exists, appears real | Verify content is substantive; add section on bean rehydration time tradeoffs |
| Breakfast Rice | Continuation | Template placeholder | Write tips on grain cooking with minimal water and breakfast seasoning combinations |
| Campfire Calzone | Continuation | Missing entirely | Write tips on dough proofing in cold weather and foil-sealing technique for campfire baking |
| Campfire Calzone | Variation | Title "Stromboli" with zero content | Write actual ingredient swaps (pepperoni → salami) and folding technique difference |
| Campfire Donut Holes | Both | Missing entirely | Write tips on oil temperature control over open flame; a savory variation would add value |
| Campfire Muffins | Variation | "Chocolate Chip Muffins" — real variation but very thin (just flavor swap) | Expand to include ratios and substitution for add-ins that handle trail conditions well |
| Cheddar Chicken Casserole | Both | Missing entirely | Write tips on hydrating chicken fully before combining; variation with different protein or grain base |
| Cheeseburger Baozi | Variation | Missing entirely | Add a variation — e.g., filled with sausage and egg for breakfast, or a sweet red bean version |
| Chia Pudding | Continuation | Exists, real | Worth verifying depth; overnight cold-soak timing guidance is critical for this recipe |
| Chicken Pot Pie | Continuation | Template placeholder | Write guidance on thickening without breaking, pie dough in cold weather, and simmer vs. steam finishing |
| Classic Chili Mac | Continuation | Exists, real | Confirm troubleshooting section covers scorching and water ratio issues |
| Cinnamon Rolls | Continuation | Exists, real | Confirm guidance covers dough in cold weather and steam finishing |
| Dehydrated Soup | Both | Missing — entire recipe is blank | Once recipe is written, continuation should cover customization and bouillon substitution ratios |
| Dump Cake | Both | Missing entirely | Write tips on heat distribution in Dutch oven and preventing burned crust; berry substitution variation |
| Dutch Baby Pancakes | Variation | "Fried Banana Dutch Baby" — variation title and ingredient listed but steps are empty | Write the variation steps (caramelizing banana first, modified heat timing) |
| Dutch Oven Lasagna | Both | Missing entirely | Write tips on layering order, cheese melting, and foil sealing to trap steam; a vegetarian variation |
| Foil Philly Cheese | Continuation | Template placeholder | Write tips on foil-packet moisture trapping, coal vs. grate placement, timing over variable heat |
| Foil Philly Cheese | Variation | Missing | A chicken Philly or vegetarian mushroom variant would work well |
| Loaded Trail Grits | Both | Template placeholder continuation, no variation | Write grits tips (ratio, scorching, stir frequency); variation with different protein topping |
| Maple Beef Jerky | Continuation | Template placeholder | Write tips on dehydrator temperature, cure time, safe moisture levels, and storage duration |
| Maple Beef Jerky | Variation | Missing | Turkey jerky or spicy chipotle variant are natural additions |
| Mochi | Variation | Missing | Sweet filling variation (red bean, peanut butter) would differentiate this recipe meaningfully |
| Loaded Oatmeal | Both | Template placeholder, no variation | Oatmeal variation with different savory vs. sweet base combinations would be practical |
| Homemade Protein Bars | Both | Template placeholder, no variation | Write tips on bar consistency with different weather temps; no-nut variation for group trips |
| Ramen Carbonara | Both | Template placeholder, no variation | Write a spicy variation; tips on emulsifying the sauce without scrambling egg |
| Red Lentil Sloppy Joes | Variation | Missing | A spiced Indian-style filling variation (cumin/coriander) would be distinct and useful |
| Simple Shepherd's Pie | Variation | Missing | A vegetarian version (rehydrated lentils instead of lamb) would complement the vegetarian section |
| Stuffed French Toast | Continuation | Template placeholder strings | Write tips on egg saturation control, syrup-free serving in the field, and campfire timing |
| Cheesy Taco Hashbrowns | Continuation + Variation | Template placeholder; no variation | Write tips on potato browning over camp stove; variation with breakfast vs. dinner flavoring |
| Trail Flatbread | Both | Template placeholder continuation; variation title "Cinnamon Bread" with no content | Write flatbread cooking tips (heat, char management, folding); write out sweet vs. savory variation |
| Trail Fudge | Both | Missing — entire recipe is blank | Write tips on fudge setting in warm weather and storage precautions |
| Trail Pancakes | Both | No continuation; variation "Johnny Cakes" with no content | Write tips on skillet heat, thickness control, and no-egg alternatives; write out the Johnny Cakes swap |
| Unstuffed Peppers | Variation | Missing | A grain swap (quinoa instead of Knorr rice) or a vegan chorizo variant would add real value |

---

## Image & Visual Punch List

| Recipe / Page | Current State | Needed Asset | Priority |
|---|---|---|---|
| Powdered Custard | `blank-placeholder.webp` — shows generic gray box | Create/source custard or pudding image consistent with book style | High |
| Cold Soak Smoothie | `fruit.png` — generic fruit illustration, not a smoothie | Create a smoothie-specific image (cup, blended look) | Medium |
| Campfire Baked Muffins | `muffin-line-art.png` — line-art style, inconsistent with photo style of all other recipes | Replace with a photo-style muffin image | Medium |
| Foundations Chapter | No chapter cover (`"file": ""` in index) — falls back to blank render | Create `data/covers/foundations.json` and add a Foundations chapter cover image | High |
| Make-Ahead Meals Chapter | No chapter cover (`"file": ""` in index) — falls back to blank render | Create `data/covers/make-ahead.json` and associated image | High |
| Advanced & Alternative Cooking | `data/covers/alternative-cooking.json` referenced but does not exist — 404 at render | Create the file; `Backpacking_Stoves_Chapter.png` or similar already exists in assets | High |
| `sourcing-ingredients.json` | Cover exists on disk and has `Sourcing_Ingredients_Chapter.png`, but is NOT in the index | Either add a Sourcing Ingredients chapter to index or remove the orphaned file | Medium |
| All alt text | Most recipe images have empty `alt` fields (`"alt": ""`) | Write descriptive alt text for all recipe images | Low |

---

## Whole-Book Gaps

| Section / Topic | Issue | Suggested Fix | Priority |
|---|---|---|---|
| Preface | Single sentence stored in old schema — renders as one paragraph with only a title and one line of text | Rewrite as a 8–12 block page using block system: origin of the book, intended audience, how recipes were developed | High |
| How to Use This Book | Single sentence stored in old schema — renders as one paragraph | Rewrite as a full block page: chapter map, recipe page anatomy, continuation page explanation, icons/tags reference | High |
| Make-Ahead Philosophy | **WRONG CONTENT** — the file contains a complete Solar Cooking page (wrong `id`, wrong `title`, wrong body text) | Delete the solar cooking content and write the actual make-ahead philosophy: why prep at home, what survives, timing systems | Critical |
| Stoveless Chapter | Chapter cover exists; no intro/context page between cover and first recipe | Add a 1–2 page stoveless cooking intro covering what "stoveless" means in practice, cold soak tools, and food safety | Medium |
| Backpacking Stoves Chapter | Chapter starts with 5 technique pages before the first recipe — no unified intro explaining how to navigate the chapter | Add a short chapter intro guide page | Low |
| Reference Guide | Hardcoded in HTML (not in data system); contains only: conversions, rehydration ratios, calorie density — missing altitude cooking, storage tables, common substitution ratios, emergency nutrition reference | Expand HTML reference guide or migrate to block system; add: altitude boil temp chart, ingredient shelf life, common swaps | Medium |
| Bean Types Demo | `bean-types-demo.json` exists with real content (subsection blocks, comparisons) but is not in the index — it was likely developed to be placed in Foundations | Add to index in the Foundations chapter | Medium |
| Sourcing Ingredients | A cover for this chapter (`sourcing-ingredients.json`) exists on disk but has no index entry and no corresponding content pages | Either build out this chapter or remove the orphaned cover file | Medium |
| Campfire / Dutch Oven Crossover | Dutch oven recipes appear in the Backpacking Stoves chapter; Dutch Oven guide content is in Campfire — creates confusing cross-chapter dependency | Add a callout or forward-reference in the Dutch Ovens content page to the Backpacking Stoves chapter recipes | Low |
| LNT & Trip Ethics | No Leave No Trace guidance anywhere in the book despite fire-safety section covering some area | A short callout or page in the Foundations chapter on LNT cooking and waste principles would complete the ethics coverage | Low |
| End Matter | No closing content after the Water chapter — book ends on Water Treatment and then a Reference Guide with no closing note | Add a short "Field Kitchen Philosophy" closing page or a "Further Reading / Resources" page | Low |

---

## Structural / System Gaps

- **Missing chapter covers:** Foundations and Make-Ahead Meals both have `"file": ""` in `data/index.json`, meaning the renderer loads no cover file and creates a blank chapter break.
- **`alternative-cooking.json` cover is missing:** Referenced as `"type": "chapter-cover"` but the file doesn't exist. Renderer will silently skip or error on this entry.
- **`powdered-custard.json` not in index:** A complete, well-written recipe is invisible to the book. Should be placed in the Stoveless chapter after the Cheesecake.
- **`bean-types-demo.json` not in index:** Contains real, structured block content with subsection types. Should be placed in the Foundations / Ingredients section.
- **`sourcing-ingredients.json` orphaned:** Chapter cover exists on disk with a real image but is not referenced anywhere. Either remove or build out a Sourcing Ingredients chapter.
- **Old-schema content pages not detected:** The renderer has a fallback for `content` (string field) vs `blocks` (array), but `preface.json` and `how-to-use.json` will render as a title + one sentence rather than a proper page. Neither file uses the block system.
- **No `"type"` field on many content files:** Several content JSONs lack the `"type"` field (e.g., `alternative-cooking/*.json`). This doesn't break rendering but is inconsistent with files that do have `"type": "content"` or `"type": "page"`.
- **Variation rendering skipped when `changes` fields are all empty:** The renderer only renders a variation section if `variation.content` or `variation.changes` is truthy with real items. Empty template variations (e.g., all `""` items) silently produce nothing — consistent behavior but means the named variation titles like "Stromboli" or "Johnny Cakes" never appear in print.

---

## Redundancy & Consolidation Opportunities

- **Four ramen variants** (`ramen-pad-thai.json`, `ramen-carbonara.json`, `garlic-parm-ramen.json`, `jerky-noodles.json`) sit in the Stoveless chapter all using instant ramen as a base. Carbonara is currently incomplete. Consider whether all four need to exist at full recipe length, or whether two could be combined as one recipe with strong variations.
- **Three breakfast grain bases** (`breakfast-rice.json`, `loaded-trail-grits.json`, `oatmeal.json`) use the same structural approach (boil grain + add toppings). Two of the three are currently empty. A shared "Warm Breakfast Grain Base" concept would reduce duplication and make the three standalone recipes feel more distinct.
- **Cold-soak desserts** (`almost-instant-cheescake.json`, `chia-pudding.json`, `powdered-custard.json`) are all no-cook, water-based desserts. They benefit from different positioning — Cheesecake is a prestige dessert, Chia Pudding is nutrition-forward, Custard is a comfort food — but the distinction is not clearly communicated on the pages themselves.
- **Energy bar adjacency** (`pina-colada-energy-balls.json`, `protein-bars.json`) are both Make-Ahead, No-Cook snacks. They appear in different chapters. If both stay, variation sections should explicitly differentiate them — balls are soft and textured, bars are dense and firm.
- **Altitude / environment coverage repeated** across `environment-considerations.json` and implicitly referenced in `backpacking-stoves.json` and `boil-only.json`. These don't need to be merged but should cross-reference each other.

---

## Field Usability Issues

- **Campfire Baked Potato** — The continuation page is complete and detailed, but the actual recipe steps are entirely empty. A reader would open to this recipe and find no instructions.
- **Dutch Baby Pancakes** — Labeled "Advanced" but has zero ingredients and zero steps. The continuation page explains the technique in detail, yet the recipe itself is empty.
- **Mochi** — Tagged "No-Cook" but mochi in the field requires either pre-making (in which case it should be "Make-Ahead") or a microwave/hot water cook that isn't described. The tag and setup imply a different method than what the recipe probably requires.
- **Ramen Carbonara** — Only 3 ingredients (ramen package, bacon bits, water). Carbonara requires fat emulsification; at this ingredient count the recipe doesn't deliver on its name without more context (cheese, egg, technique guidance).
- **Dehydrated Soup** — Entirely empty. The recipe is conceptual only. No usable information whatsoever beyond the image and tags.
- **Trail Fudge** — Entirely empty. Fudge in a backcountry context has real temperament challenges (humidity, heat, setting time) that make it particularly important to have complete instructions and troubleshooting guidance.
- **Maple Beef Jerky** — First ingredient (2 lbs lean ground beef) is present but two of three ingredient slots are empty. Without the full marinade, this cannot be made safely. Jerky requires specific cure ratios to be food-safe — an incomplete recipe here is a food safety concern.
- **Powdered Custard** — Uses a raw egg as ingredient #2 with a brief safety note about pasteurized egg powder. The note is helpful but the primary recipe still calls for a raw egg and doesn't address water temperature or safe handling steps for a backcountry context.
- **Almost Instant Cheesecake** — The variation section contains instructions for making Ramen Pad Thai (exact Pad Thai steps were copy-pasted). A reader following the variation is instructed to "soak 20 to 30 minutes" and "add lime juice" with no reference to cheesecake.
- **Homemade Protein Bars** – Title has a typo: "Protien" instead of "Protein."
- **Camp Baking Recipes (Cinnamon Rolls, Campfire Muffins, Dutch Babies)** — None of these pages address the most critical field failure mode: insufficient or uneven heat causing underbaked center with overdone exterior. At minimum the continuation pages should cover this.
- **Campfire Calzone** — Cook time listed as `~1hr` but steps are empty. A campfire calzone in an hour is feasible but requires very specific technique (dough type, fire prep). The variation title "Stromboli" suggests differentiation that isn't explained.

---

## Final Polish Opportunities

- **Typo fix:** `protein-bars.json` title reads `"Homemade Protien Bars"` — fix to `"Protein"`
- **Calorie accuracy:** All 22 incomplete recipes show `"calories": 1000` (template default). Calorie accuracy matters for trip planning.
- **Packed weight accuracy:** Many recipes have empty `"packedWeight"` fields. This is a key field readers use for trip planning.
- **Cook time accuracy on incomplete recipes:** Many show `"cookingTime": "~"` — even a rough range would be useful.
- **Alt text on all images:** All recipe images have empty `"alt": ""` fields. Alt text is meaningful for accessibility if the book gains any digital distribution.
- **Make-ahead notes in ingredients section:** The `ingredients.json` content page could benefit from a callout block linking to the Make-Ahead chapter for shelf-stable alternatives.
- **Variation note formatting:** Complete recipes that have real variation notes (e.g., Bean Burrito, Chili Mac) vary in specificity. Some note fields are excellent, others are one generic sentence. Standardize note quality across the variation sections.
- **Continuation section icon fields:** The renderer declares `FIELD_GUIDE_ICONS` for tips, tricks, troubleshooting and notes but all are set to empty strings `''`. If icons are intended, this is where they'd be wired in.
- **Consistent tag vocabulary:** Tags used across recipes are not fully standardized. `"Advanced"`, `"Make-Ahead"`, `"One-Pot"`, `"No-Cook"`, `"Vegetarian"` appear across the book but some recipes arguably missing relevant tags (e.g., Cheeseburger Baozi is `"Make-Ahead"` + `"Advanced"` but not flagged for `"One-Pot"` even though it requires one pot).
- **Reference Guide depth:** The current Reference Guide covers only measurement conversions, rehydration ratios, and calorie density. Missing: altitude cooking temps by elevation, ingredient shelf life reference, common backcountry substitution table (e.g., powdered egg for fresh), stove fuel burn rate comparison.

---

## Suggested Final PR Roadmap

Work in priority order. Each PR should be independently mergeable.

### PR 1 — Critical structural fixes (do first)
- Fix `make-ahead-philosophy.json`: replace Solar Cooking body with actual Make-Ahead Philosophy content
- Create `data/covers/alternative-cooking.json` to fix the missing chapter cover
- Add `powdered-custard.json` to `data/index.json` in the correct position (Stoveless chapter)
- Fix variation bug in `almost-instant-cheescake.json` — write a real cheesecake variation to replace the Pad Thai content
- Fix `"Homemade Protien Bars"` typo in `protein-bars.json`

### PR 2 — Foundational pages (high visibility)
- Convert `preface.json` to block system with real content (origin, intent, structure of the book)
- Convert `how-to-use.json` to block system with real content (chapter map, recipe page anatomy, tag/icon legend)
- Decide on Foundations and Make-Ahead chapter covers: create JSON files and link them in `data/index.json`

### PR 3 — High-priority incomplete recipes (batch 1 of 3)
Fill in steps, ingredients, cals, and weight for:
- Trail Fudge, Dehydrated Soup, Dutch Babies, Mochi (highest-profile empties)
- Maple Beef Jerky (food safety concern — marinade ingredients missing)
- Ramen Carbonara, Protein Bars, Campfire Donut Holes

### PR 4 — High-priority incomplete recipes (batch 2 of 3)
Fill in steps, ingredients, cals, and weight for:
- Apple Crisp, Campfire Calzone, Loaded Trail Grits, Loaded Oatmeal
- Bacon Bell Pepper Frittata, Breakfast Rice, Cheddar Chicken Casserole

### PR 5 — High-priority incomplete recipes (batch 3 of 3)
Fill in steps, ingredients, cals, and weight for:
- Chicken Pot Pie, Dump Cake, Dutch Oven Lasagna, Foil Philly Cheese
- Trail Flatbread, Trail Pancakes, Campfire Baked Potato

### PR 6 — Continuation pages for complete recipes
Write real continuation content (replacing template placeholders) for:
- Stuffed French Toast, Taco Hashbrowns, Ramen Carbonara, Foil Philly Cheese
- Bacon Bell Pepper Frittata, Chicken Pot Pie, Maple Beef Jerky, Protein Bars

### PR 7 — Variation sections
Write meaningful variations for recipes that have none:
- Cheeseburger Baozi, Meatloaf, Red Lentil Sloppy Joes, Shepherd's Pie
- Unstuffed Peppers, Campfire Calzone (Stromboli), Dutch Babies (Fried Banana)
- Trail Pancakes (Johnny Cakes), Trail Flatbread (Cinnamon Bread)

### PR 8 — Orphaned / unindexed content
- Add `bean-types-demo.json` to Foundations chapter in `data/index.json`
- Decide fate of `sourcing-ingredients.json` cover: either build a Sourcing Ingredients chapter or remove the orphaned file
- Add a Stoveless chapter intro page (1 content page, block-based)

### PR 9 — Visuals
- Replace `powdered-custard.json` image (blank placeholder)
- Replace `cold-soak-smoothie.json` image (`fruit.png` is too generic)
- Replace `campfire-muffins.json` image (line-art style inconsistent with book)
- Write alt text for all recipe images

### PR 10 — Reference Guide and polish
- Expand Reference Guide with altitude cooking temps, shelf life table, substitution ratios
- Audit and standardize all recipe tags
- Review and tighten variation note language for all complete recipes
- Final read-through of all continuation pages for depth and accuracy
