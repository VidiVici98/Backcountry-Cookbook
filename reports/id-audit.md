# ID Audit Report

Generated from `data/index.json` and `data/content/**/*.json`.

---

## Duplicate manifest entries (same file referenced twice)

| Issue | Entry title | File | Assigned ID |
|---|---|---|---|
| Duplicate file reference | Stoveless Weight Savings Breakdown | `data/content/stoveless/stoveless-weight-savings.json` | `content--stoveless-weight-savings--2` |

The same content file is listed twice in `data/index.json` with different titles. The second occurrence is rendered again with a de-duplicated id. Consider whether this is intentional (two separate page slots for the same content) or a manifest error.

---

## Duplicate JSON content `id` fields

| JSON id | File 1 | File 2 | Status |
|---|---|---|---|
| `solar-cooking` | `data/content/alternative-cooking/solar.json` | `data/content/make-ahead/make-ahead-philosophy.json` | ⚠️ Copy-paste error |

`make-ahead-philosophy.json` has `"id": "solar-cooking"` which is identical to `solar.json`. The page-level DOM id is unaffected (derived from filename), but if block-level ids from these files are ever used in cross-references, there would be a collision. Recommended fix: correct `make-ahead-philosophy.json`'s `id` to `make-ahead-philosophy` or remove the field.

---

## TOC entries without assigned ids

The two `toc` entries in the manifest both resolve to `toc` before de-duplication. The renderer handles this correctly:
- First TOC page: `id="toc"`
- Second TOC page (if generated): `id="toc--p2"`

---

## Complete page ID table

| ID | Type | Title |
|---|---|---|
| `cover--cookbook-front` | chapter-cover | Backcountry Cookbook |
| `toc` | toc | Table of Contents (Page 1) |
| `toc--2` | toc | Table of Contents (Page 2) |
| `chapter--foundations` | chapter-divider | Foundations |
| `cover--foundations-chapter` | cover | Foundations |
| `content--preface` | content | Preface |
| `content--how-to-use` | content | How to Use This Book |
| `content--field-philosophy` | content | Field Cooking Philosophy |
| `content--food-safety` | content | Safe Food Preparation & Handling |
| `content--calories` | content | Calorie Density & Meal Design |
| `content--ingredients` | content | Ingredient Sourcing & Storage |
| `chapter--camp-kitchens` | chapter-divider | Camp Kitchens |
| `cover--camp-kitchens-chapter` | cover | Camp Kitchens |
| `content--cook-systems` | content | Camp Kitchens |
| `content--logistics` | content | Fuel, Weight & Efficiency Tradeoffs |
| `content--environment-considerations` | content | Weather & Altitude Considerations |
| `chapter--make-ahead-meals` | chapter-divider | Make-Ahead Meals |
| `cover--make-ahead-chapter` | cover | Make-Ahead Meals |
| `content--make-ahead-philosophy` | content | Make-Ahead Philosophy |
| `content--home-dehydration` | content | Home Dehydration |
| `content--meal-planning` | content | Backcountry Meal Planning |
| `content--fuel-water-planning` | content | Planning For Fuel & Water Usage |
| `recipe--dehydrated-soup` | recipe | Dehydrated Soup |
| `recipe--protein-bars` | recipe | Protein Bars |
| `recipe--maple-beef-jerky` | recipe | Maple Beef Jerky |
| `recipe--gorp` | recipe | DIY Trail Mix |
| `chapter--stoveless-cooking` | chapter-divider | Stoveless Cooking |
| `cover--stoveless-chapter-sidebar` | cover | Stoveless Cooking |
| `content--stoveless-weight-savings` | content | Stoveless Cooking Weight Savings |
| `content--stoveless-weight-savings--2` | content | Stoveless Weight Savings Breakdown ⚠️ |
| `content--stoveless-cookware` | content | Stoveless Cookware Options |
| `content--stoveless-food` | content | Stoveless Food Selection |
| `recipe--pina-colada-energy-balls` | recipe | Pina Colada Energy Balls |
| `recipe--chia-pudding` | recipe | Chia Pudding |
| `recipe--cold-soak-smoothie` | recipe | Cold Soak Smoothie |
| `recipe--pizza-wraps` | recipe | Pizza Wraps |
| `recipe--ramen-pad-thai` | recipe | Ramen Pad Thai |
| `recipe--almost-instant-cheescake` | recipe | Almost Instant Cheesecake |
| `recipe--bean-burrito` | recipe | Bean Burrito |
| `recipe--ramen-carbonara` | recipe | Ramen Carbonara |
| `recipe--powdered-custard` | recipe | Instant Custard |
| `recipe--garlic-parm-ramen` | recipe | Garlic Parmesan Ramen |
| `recipe--jerky-noodles` | recipe | Jerky Noodles |
| `chapter--backpacking-stoves` | chapter-divider | Backpacking Stoves |
| `cover--backpacking-stoves-chapter` | cover | Backpacking Stoves |
| `content--backpacking-stoves` | content | Types of Backpacking Stoves |
| `content--make-alcohol-stove` | content | DIY Alcohol Stove |
| `content--boil-only` | content | Boil-Only Cooking |
| `content--simmer` | content | Simmer Cooking Techniques |
| `content--pan-fry` | content | Pan Frying & Searing |
| `recipe--unstuffed-peppers` | recipe | Unstuffed Peppers |
| `recipe--breakfast-quesadillas` | recipe | Breakfast Quesadillas |
| `recipe--taco-hashbrowns` | recipe | Cheesy Taco Hashbrowns |
| `recipe--bacon-pepper-frittata` | recipe | Bacon Bell Pepper Frittata |
| `recipe--meatloaf` | recipe | Meatloaf |
| `recipe--cheeseburger-baozi` | recipe | Cheeseburger Baozi |
| `recipe--one-pot-thanksgiving` | recipe | One-Pot Thanksgiving |
| `recipe--red-lentil-sloppy-joes` | recipe | Red Lentil Sloppy Joes |
| `recipe--breakfast-rice` | recipe | Breakfast Rice |
| `recipe--loaded-trail-grits` | recipe | Loaded Trail Grits |
| `recipe--oatmeal` | recipe | Trail Oatmeal |
| `recipe--shephards-pie` | recipe | Simple Shepherd's Pie |
| `recipe--potato-chowder` | recipe | Hearty Potato Chowder |
| `recipe--cheddar-chicken-casserole` | recipe | Cheddar Chicken Casserole |
| `recipe--trail-pancakes` | recipe | Trail Pancakes |
| `recipe--chili-mac` | recipe | Classic Chili Mac |
| `recipe--mochi` | recipe | Mochi |
| `recipe--bread-pudding` | recipe | Steamed Bread Pudding |
| `recipe--cinnamon-rolls` | recipe | Cinnamon Rolls |
| `recipe--dump-cake` | recipe | Campsite Dump Cake |
| `recipe--trail-fudge` | recipe | Trail Fudge |
| `cover--campfire-chapter` | cover | Campfire Cooking |
| `chapter--campfire-cooking` | chapter-divider | Campfire Cooking |
| `content--fire-safety` | content | Fire Safety & Ethics |
| `content--build-fire` | content | Mastering Fire Building |
| `content--coal-cooking` | content | Cooking Over Coals |
| `content--dutch-ovens` | content | Dutch Ovens & Fire Baking |
| `recipe--campfire-muffins` | recipe | Campfire Baked Muffins |
| `recipe--campfire-baked-potato` | recipe | Campfire Baked Potato |
| `recipe--stuffed-french-toast` | recipe | Stuffed French Toast |
| `recipe--foil-philly-cheese` | recipe | Foil Philly Cheese |
| `recipe--dutch-babies` | recipe | Dutch Baby Pancakes |
| `recipe--campfire-donut-holes` | recipe | Campfire Donut Holes |
| `recipe--apple-crisp` | recipe | Simple Apple Crisp |
| `recipe--dutch-oven-lasagna` | recipe | Dutch Oven Lasagna |
| `recipe--trail-flatbread` | recipe | Trail Flatbread |
| `recipe--campfire-calzone` | recipe | Campfire Calzone |
| `recipe--chicken-pot-pie` | recipe | Chicken Pot Pie |
| `chapter--advanced-alternative-cooking-methods` | chapter-divider | Advanced & Alternative Cooking Methods |
| `cover--alternative-chapter` | cover | Advanced & Alternative Cooking Methods |
| `content--smoking-drying` | content | Smoking & Drying |
| `content--solar` | content | Solar Cooking |
| `content--dehydration` | content | Field Dehydration |
| `content--sprouts` | content | Sprouts & Microgreens |
| `chapter--water-safety` | chapter-divider | Water Safety |
| `cover--water-safety-chapter-sidebar` | cover | Water Safety |
| `content--water-illness` | content | Understanding Waterborne Illnesses |
| `content--water-treatment` | content | Water Treatment Methods |
| `content--field-hygiene` | content | Field Hygiene & Sanitation |
| `chapter--appendix` | chapter-divider | Appendix |
| `cover--appendix` | cover | Appendix |
| `reference` | reference | Reference Guide |
