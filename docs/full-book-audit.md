# Backcountry Cookbook — Full Pre-Publication Audit

**Date:** 2026-05-05  
**Auditor:** Automated repo-wide audit  
**Scope:** All JSON content, recipe data, app.js, styles.css, index.html, assets, and data/index.json  

---

## 1. Executive Summary

The book is structurally sound and impressively ambitious. The rendering architecture (JSON → JS → DOM → print) is well-built and mostly reliable. The visual design is distinctive and appropriate. The content is genuinely useful.

However, several issues **must be resolved before final publication**:

- **One recipe (`powdered-custard`) has a missing placeholder image** that does not exist in the asset folder — it will render a broken image in every print.  
- **One content page (`make-ahead-philosophy`) is completely blank** — a single empty `{}` block — and will print as a full empty page.  
- **Three recipes have literal placeholder text** ("Add tips here", "Add tricks here") in their Field Guide continuation pages — those pages will print with this placeholder copy visible.  
- **The Recipe Index is severely incomplete** — only 20 of 47 recipes are listed, with hardcoded page numbers that will drift as content changes.  
- **A CSS selector is broken** (missing comma creates descendant combinator instead of grouped selector) — the parchment/warm background gradient never applies to `block-table td` cells.  
- **The graphite-noise texture in CSS uses an incorrect relative path** (`../assets/images/...` from a root-level CSS file) — the handwritten quote texture likely does not render in all environments.  
- **~27 recipe hero images are missing `alt` text** — accessibility and PDF tag tree compliance gap.  
- **Total image assets are ~198 MB** — the book will be slow to load and render, and the exported PDF may be extremely large.

---

## 2. Blockers

### B-1 — Missing hero image: `powdered-custard.json`
- **Severity:** BLOCKER  
- **File:** `data/recipes/powdered-custard.json`  
- **What:** `hero.image.src` is set to `../assets/images/blank-placeholder.webp`, which does not exist in `assets/images/`. The file `blank-placeholder.webp` is not present anywhere in the repository.  
- **Why it matters:** This will produce a broken image `<img>` on the printed recipe page. Every reader sees an empty rectangle where the recipe photo should be.  
- **Suggested action:** Replace with the correct recipe hero image (e.g., a custard or pudding photo), or remove the image reference and adjust the template.

---

### B-2 — Completely empty content page: `make-ahead-philosophy.json`
- **Severity:** BLOCKER  
- **File:** `data/content/make-ahead/make-ahead-philosophy.json`  
- **What:** The `blocks` array contains exactly one element: `{}` — an object with no `type` field and no content. The renderer logs a warning and skips it. The page will be rendered completely blank (only the page background texture and footer).  
- **Why it matters:** A blank page in the middle of the Make-Ahead chapter wastes a page, confuses the reader, and signals incomplete work. The chapter divider and cover immediately precede it, making the chapter appear to have empty editorial.  
- **Suggested action:** Write the Make-Ahead Philosophy content or remove the entry from `data/index.json` entirely if the page is no longer needed.

---

### B-3 — Three recipes with placeholder Field Guide pages
- **Severity:** BLOCKER  
- **Files:**  
  - `data/recipes/apple-crisp.json`  
  - `data/recipes/chicken-pot-pie.json`  
  - `data/recipes/trail-flatbread.json`  
- **What:** Each of these recipes has a `continuation` block where all four fields (`tips`, `tricks`, `troubleshooting`, `notes`) contain literal placeholder strings: `"Add tips here"`, `"Add tricks here"`, `"Add troubleshooting items here"`, `"Optional field notes here"`. The renderer evaluates these as valid content (non-empty strings) and generates a full "Field Guide" continuation page for each recipe with these placeholder strings printed verbatim.  
- **Why it matters:** Printed books showing `Add tips here` on a full page are unpublishable.  
- **Suggested action:** Either (a) fill in real Field Guide content for all three recipes, or (b) empty the continuation fields to suppress Field Guide page generation.

---

## 3. High Priority Issues

### H-1 — Recipe Index severely incomplete and hardcoded
- **Severity:** HIGH  
- **File:** `data/indexes/recipe-index.json`  
- **What:** The Recipe Index table lists only 20 of 47 recipes in the book. 27 recipes are entirely absent, including: Dutch Baby Pancakes, Dutch Oven Lasagna, Foil Philly Cheese, Garlic Parmesan Ramen, Hearty Potato Chowder, Instant Custard, Jerky Noodles, Loaded Trail Grits, Maple Beef Jerky, Meatloaf, Mochi, One-Pot Thanksgiving, Pina Colada Energy Balls, Pizza Wraps, Protein Bars, Ramen Carbonara, Ramen Pad Thai, Red Lentil Sloppy Joes, Simple Apple Crisp, Simple Shepherd's Pie, Steamed Bread Pudding, Stuffed French Toast, Trail Flatbread, Trail Fudge, Trail Oatmeal, Trail Pancakes, and Unstuffed Peppers. Additionally, all page numbers are hardcoded (from `reports/pdf-page-map.json`) and will become stale if any content is added, removed, or reordered.  
- **Why it matters:** The Recipe Index is a reader-facing navigation tool. A 57% incomplete index undermines the book's utility as a reference. Stale page numbers direct readers to the wrong pages.  
- **Suggested action:** Regenerate the Recipe Index from the actual manifest, either by updating the JSON manually or by automating it from a fresh PDF export. At minimum, add all 27 missing recipes before publication.

---

### H-2 — 27 recipe hero images missing `alt` text
- **Severity:** HIGH  
- **Files:** `data/recipes/chili-mac.json`, `cinnamon-rolls.json`, `cold-soak-smoothie.json`, `dehydrated-soup.json`, `dump-cake.json`, `dutch-babies.json`, `dutch-oven-lasagna.json`, `foil-philly-cheese.json`, `gorp.json`, `loaded-trail-grits.json`, `maple-beef-jerky.json`, `mochi.json`, `oatmeal.json`, `potato-chowder.json`, `powdered-custard.json`, `protein-bars.json`, `ramen-carbonara.json`, `shephards-pie.json`, `stuffed-french-toast.json`, `taco-hashbrowns.json`, `trail-flatbread.json`, `trail-fudge.json`, `trail-pancakes.json`, `unstuffed-peppers.json`, `chicken-pot-pie.json`  
- **What:** The `hero.image.alt` field is an empty string `""` in all these files. The renderer injects this value into the `<img alt="">` in the recipe template.  
- **Why it matters:** Screen readers, PDF tag trees, and accessibility standards require descriptive alt text. A blank alt string conveys no information. If PDF accessibility compliance is required, this is a systemic failure.  
- **Suggested action:** Write brief descriptive alt text for each hero image (e.g., `"Sketch of classic chili mac in a camp pot."`). A one-sentence description per image is sufficient.

---

### H-3 — CSS missing comma: `.block-table td` background never applied
- **Severity:** HIGH  
- **File:** `styles.css`, lines 1304–1315  
- **What:** The rule block reads:
  ```css
  .ref-table td
  .block-table td {
      background: linear-gradient(…);
  }
  ```
  Because there is no comma between the two selectors, the browser interprets this as a *descendant combinator*: "`.block-table td` elements that are descendants of `.ref-table td`". This selector never matches any real DOM node (a table data cell cannot contain another table data cell in normal use). The warm parchment background gradient is never applied to `block-table td` cells; they instead receive the plain `text-align/padding/border` rule from lines 1295–1303.  
- **Why it matters:** All rendered `block-table` cells lack their parchment background gradient. Tables appear visually flat and inconsistent with the design intent.  
- **Suggested action:** Add a comma between the selectors: `.ref-table td, .block-table td {`.

---

### H-4 — Broken relative path for graphite-noise texture in CSS
- **Severity:** HIGH  
- **File:** `styles.css`, line 830  
- **What:** The CSS rule references the graphite noise texture as:
  ```css
  url('../assets/images/graphite-noise.png')
  ```
  The `styles.css` file is at the project root. In CSS, relative URLs are resolved relative to the stylesheet file location. A path starting with `../` from root goes *above* the web root directory, which is unreachable. The correct path should be `url('assets/images/graphite-noise.png')` (or the absolute path `url('/assets/images/graphite-noise.png')`).  
- **Why it matters:** This means the graphite grain texture layer in the handwritten quote effect likely fails to load in normal server environments (it may accidentally work in some local dev setups depending on the server, which could mask the bug). The quote text will be missing the grain texture layer.  
- **Suggested action:** Change to `url('assets/images/graphite-noise.png')` to match the relative path convention used by other CSS assets in the same file (e.g., `weathered-page.png`).

---

### H-5 — Missing image alt text in content blocks
- **Severity:** HIGH  
- **Files:**  
  - `data/content/foundations/logistics.json` (block 1 inside grid@8, block 26)  
  - `data/content/foundations/pest-prevention.json` (block 0 inside grid@11)  
  - `data/content/backpacking-stoves/make-alcohol-stove.json` (blocks 7 and 8)  
  - `data/content/fire-cooking/build-fire.json` (grid@5 block 0, grid@6 block 1, grid@7 block 0)  
- **What:** Multiple `image` blocks in content JSON files have `src` set but no `alt` value.  
- **Why it matters:** The same accessibility concerns as H-2 — screen readers and PDF tag trees cannot describe these images.  
- **Suggested action:** Add descriptive `alt` text to each image block.

---

## 4. Medium Priority Issues

### M-1 — Multiple recipes with `calories: 1000` (likely placeholder)
- **Severity:** MEDIUM  
- **Files:** `bacon-pepper-frittata.json`, `breakfast-rice.json`, `campfire-baked-potato.json`, `dutch-oven-lasagna.json`, `foil-philly-cheese.json`, `gorp.json`, `loaded-trail-grits.json`, `mochi.json`, `oatmeal.json`, `stuffed-french-toast.json`, `taco-hashbrowns.json`  
- **What:** Eleven recipes share the exact calorie value of `1000`. This is likely a copy-paste artifact from the recipe template (`0-recipe-template.json` specifies `1000`). Real calorie counts for these recipes vary widely.  
- **Why it matters:** Inaccurate calorie data misleads readers planning food for trips where calorie counting matters (long-distance hiking, cold-weather trips). It also damages credibility.  
- **Suggested action:** Verify and update actual calorie values for each affected recipe. Use per-ingredient caloric math or nutritional references.

---

### M-2 — Multiple recipes missing `packedWeight`
- **Severity:** MEDIUM  
- **Files:** `bacon-pepper-frittata.json`, `breakfast-rice.json`, `foil-philly-cheese.json`, `gorp.json`, `loaded-trail-grits.json`, `oatmeal.json`, `stuffed-french-toast.json`  
- **What:** Seven recipes have an empty `packedWeight` field in `meta`. The renderer displays this field in the recipe metadata strip alongside calories and cooking time.  
- **Why it matters:** Packed weight is a primary metric for backpackers. An empty or missing field renders as blank in the metadata strip, making the layout look incomplete.  
- **Suggested action:** Add realistic packed weights (dry ingredient totals in oz or grams) to each missing recipe.

---

### M-3 — Empty variation blocks that render a Variation section
- **Severity:** MEDIUM  
- **Files:** `foil-philly-cheese.json`, `oatmeal.json`, `shephards-pie.json`, `unstuffed-peppers.json`  
- **What:** These recipes include a `variation` field with an empty title, empty ingredient changes (action + item both `""`), and empty steps. Despite containing no real content, the renderer still constructs and appends a Variation card to the recipe.  
- **Why it matters:** An empty variation card renders as a blank card-shaped element on the recipe page, taking up space and appearing unfinished.  
- **Suggested action:** Either fill in real variation content, or remove the `variation` field from these recipes entirely. A missing `variation` field suppresses rendering.

---

### M-4 — Empty continuations present but non-rendering (silent dead weight)
- **Severity:** MEDIUM  
- **Files:** `bean-burrito.json`, `powdered-custard.json`, `shephards-pie.json`  
- **What:** These recipes have a `continuation` block where all fields are either absent or contain only empty strings `""`. The renderer's `hasContinuationContent()` check evaluates these as empty and skips Field Guide page generation, but the field still occupies JSON structure.  
- **Why it matters:** Cosmetic clutter in the JSON; the field appears filled but contains nothing. It creates confusion when reviewing or editing the recipe files.  
- **Suggested action:** Either fill in real Field Guide content, or remove the `continuation` field entirely to make the absence explicit.

---

### M-5 — Rehydration Ratios appendix is thin (only 2 blocks)
- **Severity:** MEDIUM  
- **File:** `data/content/appendix/rehydration-ratios.json`  
- **What:** The appendix page contains only two reference tables with no introductory text, no usage guidance, no callouts, and no section headings. Compared to other reference pages, this is the thinnest content in the appendix.  
- **Why it matters:** For a book focused on water ratios and field cooking, rehydration is central. A bare two-table page without context is a missed opportunity and may be confusing to beginners.  
- **Suggested action:** Add at least an intro block explaining how to use the tables, and consider adding a callout or tip for common adjustment scenarios.

---

### M-6 — DIY Index references an internal report file in a callout
- **Severity:** MEDIUM  
- **File:** `data/indexes/diy-index.json`  
- **What:** A `callout` block with `variant: note` reads: *"Additional embedded projects (pot cozy, foil windscreen, DIY dehydrators) are located within their parent chapters. See reports/index-candidates.md for details and how to tag them for future index versions."* The reference to `reports/index-candidates.md` is an internal development artifact, not reader-facing content.  
- **Why it matters:** Published books should not contain references to internal work files or development notes. This callout will appear verbatim on the printed DIY Projects Index page.  
- **Suggested action:** Remove or rewrite this callout. Replace with a reader-facing note about where to find additional projects within the book.

---

### M-7 — Recipe Index page numbers hardcoded and likely stale
- **Severity:** MEDIUM  
- **File:** `data/indexes/recipe-index.json`  
- **What:** All page numbers in the Recipe Index are hardcoded strings sourced from `reports/pdf-page-map.json`. Any content addition, removal, or reordering will cause these numbers to drift silently. Even the correct 20 entries listed may point to wrong pages after further editing.  
- **Why it matters:** Wrong page numbers in a printed index are a significant quality defect.  
- **Suggested action:** Treat the Recipe Index as a generated artifact. After all content is finalized, regenerate it from a fresh export, or add a warning comment that these numbers are a snapshot.

---

### M-8 — `make-ahead-philosophy.json` assigned to `data/content/foundations/meal-planning.json` location conflict
- **Severity:** MEDIUM  
- **File:** `data/index.json`, entry 22  
- **What:** The `Backcountry Meal Planning` page (index entry 22) is listed under the `Make-Ahead Meals` chapter in `index.json`, but its file lives in `data/content/foundations/meal-planning.json`. This creates a confusing disconnect between the chapter/folder organization and the rendered chapter placement.  
- **Why it matters:** Maintainability. Someone editing the Make-Ahead chapter's content files would look in `data/content/make-ahead/` and miss this file. Someone moving foundation files risks removing a page from the wrong chapter.  
- **Suggested action:** Either move `meal-planning.json` to `data/content/make-ahead/`, or document explicitly that this cross-placement is intentional.

---

### M-9 — CSS missing `.block-spacer` style
- **Severity:** MEDIUM  
- **File:** `styles.css` / `app.js`  
- **What:** `app.js` implements `renderSpacer()` which creates a `div.block.block-spacer` element. The `spacer` block type is handled in the `renderBlock()` switch. However, `.block-spacer` has no CSS rule in `styles.css`. A spacer block with no defined height produces no visual effect.  
- **Why it matters:** If spacer blocks are used in content JSON files to create visual breathing room, they silently do nothing.  
- **Suggested action:** Add a `.block-spacer` rule with a minimum height (or a `height` property based on a `size` parameter), or remove the spacer implementation if it is unused.

---

## 5. Low Priority / Polish

### L-1 — Several recipes missing `quote` field
- **Severity:** LOW  
- **Files:** `breakfast-rice.json`, `dutch-babies.json`, `foil-philly-cheese.json`, `loaded-trail-grits.json`, `oatmeal.json`, `stuffed-french-toast.json`, `taco-hashbrowns.json`  
- **What:** Seven recipes do not include a `quote` field. The renderer renders an empty `.quote` div in the recipe template when the field is absent, which takes up whitespace without content.  
- **Why it matters:** The quote zone is a distinct visual element on the recipe layout. Empty it creates a blank gap in the page flow. It also creates inconsistency — some recipes have a warm, personality-rich quote; others have nothing.  
- **Suggested action:** Add a short, characterful quote to each affected recipe. The quote can be culinary, trail-relevant, or simply atmospheric.

---

### L-2 — Filename typo: `almost-instant-cheescake.json`
- **Severity:** LOW  
- **File:** `data/recipes/almost-instant-cheescake.json`  
- **What:** The filename contains a typo (`cheescake` instead of `cheesecake`). The index entry points to this misspelled filename correctly, so the book renders. But the filename is visible in developer tools, logs, and export paths.  
- **Why it matters:** Minor professionalism concern and potential source of confusion in future file management.  
- **Suggested action:** Rename to `almost-instant-cheesecake.json` and update the reference in `data/index.json`.

---

### L-3 — Filename inconsistency: `shephards-pie.json`
- **Severity:** LOW  
- **File:** `data/recipes/shephards-pie.json`  
- **What:** The filename uses `shephards` (Americanized informal spelling). The index title correctly uses "Shepherd's Pie". The recipe hero title also shows the correct name. The mismatch is filename-only but worth cleaning up.  
- **Why it matters:** Minor filename cleanliness. Future tooling or text-search operations would look for `shepherds`.  
- **Suggested action:** Rename to `shepherds-pie.json` and update the `data/index.json` reference.

---

### L-4 — `cd-contents-label` renders an empty paragraph
- **Severity:** LOW  
- **File:** `app.js`, line 849  
- **What:** In `renderChapterDivider()`, a `<p class="cd-contents-label">` element is created with empty `textContent = ''`. This element has no CSS styling and no content. It adds a blank paragraph to the chapter divider cards before the chapter contents list.  
- **Why it matters:** A zero-height empty element is harmless but indicates removed or abandoned functionality (likely a "In this chapter:" label that was removed). It creates unnecessary DOM noise.  
- **Suggested action:** Remove the element creation (lines 847–850 in app.js) if the label is no longer needed.

---

### L-5 — `countPages()` function appears unused
- **Severity:** LOW  
- **File:** `app.js`, lines 1489–1494 (marked with AUDIT comment)  
- **What:** The `countPages()` function counts `.page` children of an element. The calling code in `initManifestRender()` uses `getAllPages()` instead. `countPages()` is never called in the current codebase.  
- **Why it matters:** Dead code increases cognitive load during maintenance. The AUDIT comment already flags this.  
- **Suggested action:** Remove `countPages()` unless there is a future use case planned for it.

---

### L-6 — `setRenderStatus()` is always a no-op
- **Severity:** LOW  
- **Files:** `app.js` (line 1542), `index.html`  
- **What:** `setRenderStatus()` targets `document.getElementById('render-status')`. There is no element with `id="render-status"` in `index.html`. The function calls return immediately after the null check. The render-status display mechanism is inoperable.  
- **Why it matters:** While not a visible issue in the final book, it means there is no in-page render status indicator. The associated CSS classes (`.render-status`, `.render-status--ready`, `.render-status--loading`) in `styles.css` are also dead.  
- **Suggested action:** Either add a `#render-status` element to `index.html` (possibly hidden in print, visible in browser), or remove the function and its CSS.

---

### L-7 — `FIELD_GUIDE_ICONS` constant is vestigial
- **Severity:** LOW  
- **File:** `app.js`, lines 344–350 (marked with AUDIT comment)  
- **What:** Inside `renderContinuationPage()`, a `FIELD_GUIDE_ICONS` object is declared with all values as empty strings (`tips: '', tricks: '', ...`). These values are passed to `renderContinuationSubsection()` but the rendering function never uses the icon parameter. Icons never appear in the Field Guide pages.  
- **Why it matters:** Dead code. The AUDIT comment flags this. Removing it would simplify the function signature.  
- **Suggested action:** Remove `FIELD_GUIDE_ICONS` and the `icon` parameter from `renderContinuationSubsection()`, or restore icon rendering if it was planned.

---

### L-8 — `sections[]` array built but never used in `renderContinuationPage()`
- **Severity:** LOW  
- **File:** `app.js`, lines 362–367 (marked with AUDIT comment)  
- **What:** A `sections = []` array is populated with `{ id, label }` objects for each non-empty continuation section, but this array is never referenced after construction. It was likely intended for a navigation header or section summary that was never implemented.  
- **Why it matters:** Dead code. The AUDIT comment flags this.  
- **Suggested action:** Remove the `sections` array construction (lines 362–367).

---

### L-9 — Duplicate `letter-spacing` in `.callout-copyright .callout-title`
- **Severity:** LOW  
- **File:** `styles.css`, lines 745–748  
- **What:** The rule block for `.callout-copyright .callout-title` declares `letter-spacing` twice: once `0.44em` and then `0.15em`. The second declaration overrides the first, making the first meaningless.  
- **Why it matters:** Minor CSS inconsistency. The intended value appears to be `0.15em`.  
- **Suggested action:** Remove the first `letter-spacing: 0.44em` declaration.

---

### L-10 — Inconsistent CSS image path styles
- **Severity:** LOW  
- **File:** `styles.css`  
- **What:** CSS background images use three different path formats:
  - `url(assets/images/weathered-page.png)` — relative from root, no quotes
  - `url("/assets/images/parchment.png")` — absolute path with double quotes
  - `url('assets/images/leather.jpg')` — relative from root with single quotes
  - `url('../assets/images/graphite-noise.png')` — incorrect parent-relative path (see H-4)  
- **Why it matters:** Inconsistency is a maintenance hazard. In server-dependent contexts, relative vs. absolute paths can behave differently.  
- **Suggested action:** Standardize to one format — preferably `url('assets/images/filename.ext')` (quoted, root-relative) throughout the entire CSS file.

---

### L-11 — `@media (max-width: 600px)` grid override is unreachable in print context
- **Severity:** LOW  
- **File:** `styles.css`, line 1139–1143  
- **What:** A responsive breakpoint overrides `.block-grid` to `grid-template-columns: 1fr` at viewports narrower than 600px. The book always renders at 816px (either in the browser or the Playwright/Chromium PDF export). This rule never fires during production rendering.  
- **Why it matters:** No functional impact, but dead CSS. Could confuse future maintainers into thinking the grid is responsive.  
- **Suggested action:** Remove or retain as documentation. If browser-preview responsiveness is desired, it's harmless to keep.

---

### L-12 — Recipe variation blocks with title but no content
- **Severity:** LOW  
- **Files:** Multiple recipes including `trail-flatbread.json` (variation titled "Cinnamon Bread"), `chicken-pot-pie.json` ("Chicken & Rice Pot"), and others  
- **What:** The variation sections of these recipes have a title and some changes, but the step descriptions are generic ("Prepare base as normal." as the full variation instruction) and ingredients changes use `action: "substitute"` with arrow notation (`"Dried Onions & Italian Seasoning -> Brown Sugar & Cinnamon"`) rather than separate items. This works but may not render as expected since `renderRecipe()` parses `action` types.  
- **Why it matters:** Minor quality concern for the Field Guide-style reading experience.  
- **Suggested action:** Review variation rendering for `action: "substitute"` and verify these render correctly.

---

## 6. Content & Editorial Findings

### CE-1 — `chicken-pot-pie.json` recipe is underwhelming
- **Severity:** MEDIUM  
- **File:** `data/recipes/chicken-pot-pie.json`  
- **What:** The recipe contains only 4 ingredients (2 pouches chicken, 2oz dried corn, 1oz dried peas, 8oz water) and 4 basic steps. There is no gravy, thickener, or seasoning listed. The note suggests adjusting water "for soup-like or stew-style" but no actual technique is given. The field guide continuation uses placeholder text. The quote is identical to the `trail-flatbread.json` quote: *"Simple ingredients, steady heat—sometimes that's all you need to make something worth eating."*  
- **Why it matters:** A Chicken Pot Pie named in the recipe index with no thickener (no cream of chicken, no gravy powder, no flour) will not produce anything resembling pot pie. The recipe as written produces thin chicken broth with vegetables. This will confuse or disappoint readers trying to make it.  
- **Suggested action:** Add thickener ingredients and updated steps, or rename and reframe the recipe.

---

### CE-2 — Duplicate quote between `chicken-pot-pie.json` and `trail-flatbread.json`
- **Severity:** LOW  
- **Files:** `data/recipes/chicken-pot-pie.json`, `data/recipes/trail-flatbread.json`  
- **What:** Both recipes use the exact same quote: *"Simple ingredients, steady heat—sometimes that's all you need to make something worth eating."*  
- **Why it matters:** Repeated quotes across adjacent pages look like a copy-paste error, especially since these two recipes appear near each other in the Campfire Cooking chapter (entries 86 and 88).  
- **Suggested action:** Write a distinct quote for one or both recipes.

---

### CE-3 — `bacon-pepper-frittata.json` — steps reference "dried peppers and onions" but ingredient list only includes "Chopped Bell Peppers"
- **Severity:** MEDIUM  
- **File:** `data/recipes/bacon-pepper-frittata.json`  
- **What:** Step 1 reads: *"Add dried peppers and onions to a small amount of water. Let sit 5–10 minutes."* The ingredient list contains "Chopped Bell Peppers" (fresh/pre-chopped, not dried) and no onions at all.  
- **Why it matters:** Readers following step 1 will look for "dried onions" that are not in the ingredient list. The rehydration instruction is only relevant for dried/dehydrated peppers. Using fresh pre-chopped peppers does not require a 5–10 minute rehydration soak.  
- **Suggested action:** Either (a) change the ingredient to "Dehydrated Bell Peppers and Dehydrated Onion" to match the step, or (b) update step 1 to say "If using fresh peppers and onions, skip this step; if using dehydrated, soak 5–10 minutes."

---

### CE-4 — `foil-philly-cheese.json` is missing a key ingredient
- **Severity:** MEDIUM  
- **File:** `data/recipes/foil-philly-cheese.json`  
- **What:** A Philly Cheesesteak recipe would be expected to include cheese (the "cheese" in the name). The ingredient list contains: Roast Beef, Bell Pepper, Onion, Salt, Pepper, and Foil. No cheese is listed.  
- **Why it matters:** The recipe title includes "Cheese" but the core cheese component is absent. Readers attempting this recipe will wonder why there is no cheese.  
- **Suggested action:** Add a cheese ingredient (provolone, American, Cheez Whiz packet, etc.) to the ingredient list and a corresponding step.

---

### CE-5 — `oatmeal.json` and `gorp.json` are very thin recipes
- **Severity:** LOW  
- **Files:** `data/recipes/oatmeal.json`, `data/recipes/gorp.json`  
- **What:** Both recipes have minimal ingredient lists (4–5 items each) and brief steps that largely state the obvious. `oatmeal.json` is titled "Trail Oatmeal" with instant oats and basic toppings; `gorp.json` is "DIY Trail Mix" with 5 generic ingredients. Neither has a variation that meaningfully extends the recipe. For an advanced cookbook, these feel like placeholder or filler content.  
- **Why it matters:** These are some of the first recipes a reader reaches in the book (early in Stoveless and Make-Ahead). Thin content early undermines the book's authority.  
- **Suggested action:** Consider expanding oatmeal to include calorie ratios, customization options, and flavoring techniques. Consider expanding GORP to include ratio guidance (calories per oz, fat-to-sugar ratios, common mistakes).

---

### CE-6 — `almost-instant-cheescake.json` — lacks any baking/setting instructions
- **Severity:** LOW  
- **File:** `data/recipes/almost-instant-cheescake.json`  
- **What:** The recipe is a no-bake "cold soak" approach to cheesecake, but the steps reference general assembly without specifying chill time, texture goals, or what to do if the result is too loose. These details are critical for a no-bake dairy dessert in field conditions where temperature control is variable.  
- **Why it matters:** Food safety and outcome quality. Underchilled cream cheese / soft cheesecake in warm conditions is both unappetizing and potentially unsafe.  
- **Suggested action:** Add field guidance on chill time requirements, acceptable temperature ranges, and what to do if no cold source is available.

---

### CE-7 — `field-dehydration.json` lacks specifics on safe moisture removal targets
- **Severity:** MEDIUM  
- **File:** `data/content/alternative-cooking/dehydration.json`  
- **What:** The page covers sun drying, open-air drying, and DIY dehydrators with general bullet points, but the warning callout only says "improper dehydration can lead to spoilage." There are no target moisture levels, no indicators for when food is fully dry (crispness test, texture descriptions), no guidance on how long each method typically takes, and no food-type-specific minimum requirements.  
- **Why it matters:** Improper dehydration is a real food safety risk (botulism, mold). The callout mentions risk but the page provides no actionable safety criteria.  
- **Suggested action:** Add guidance on target texture/crispness indicators for common food types, or link to food-safety reference page. Consider a minimum temp/time table for the most common dehydrated foods.

---

### CE-8 — `preface.json` is unusually brief
- **Severity:** LOW  
- **File:** `data/content/foundations/preface.json`  
- **What:** The Preface contains only 4 blocks: an intro paragraph, two section paragraphs, and a small 2-column grid. Total content is approximately 200 words. This is thin for a preface in a 100+ page book and does not contextualize the scope of the project for a first-time reader.  
- **Why it matters:** The preface is the reader's first substantive impression of the author's voice and intent. A very short preface may signal rushed production.  
- **Suggested action:** Optional expansion of the preface with the author's personal motivation, what makes this book different, and a brief orientation to the chapters.

---

## 7. JSON Structure & Rendering Findings

### JS-1 — `block type` missing on first block of `make-ahead-philosophy.json`
- **Severity:** BLOCKER (see B-2)  
- **File:** `data/content/make-ahead/make-ahead-philosophy.json`  
- **What:** The single block `{}` has no `type` property. The renderer's `renderBlock()` switch falls through to default and returns null. The page renders blank.  
- **Suggested action:** Replace the block with real content.

---

### JS-2 — Fields on blocks that the renderer ignores
- **Severity:** LOW  
- Multiple content JSON blocks (especially in `copyright.json`) include custom layout fields such as `marginTop`, `marginBottom`, `align`, `marginRight`, `marginLeft` on individual blocks. The renderer does not read these fields. They have no effect on the output.  
- **Why it matters:** These fields suggest an expectation of per-block layout control that does not exist in the renderer. They are silently ignored.  
- **Suggested action:** Document that per-block margin/alignment fields are not supported, and remove them from affected files to avoid future confusion.

---

### JS-3 — Blocks with `id` fields used inconsistently
- **Severity:** LOW  
- Many blocks in content files include an `id` field (e.g., `"id": "preface--why-this-book-exists"`). The renderer does not set `block.id` as the DOM element's `id`. This field has no effect.  
- **Why it matters:** The `id` fields may have been intended for in-page anchor navigation, but since they are not applied to the DOM, any `href="#preface--why-this-book-exists"` link would be broken.  
- **Suggested action:** Either implement DOM `id` assignment in `renderBlock()` for navigation use, or remove the `id` fields from block objects to reduce confusion.

---

### JS-4 — `section` block in `copyright.json` uses empty heading
- **Severity:** LOW  
- **File:** `data/content/foundations/copyright.json`  
- **What:** Block 0 is `{ "type": "section", "heading": "", "content": "..." }`. The section heading is an empty string. The renderer creates a `section-heading` element but it contains no text.  
- **Why it matters:** An empty heading with its styling (border-bottom, spacing) will still appear visually as a horizontal separator, which may be intentional or unintentional.  
- **Suggested action:** Verify that the empty heading renders as intended (as a horizontal rule separator), or remove the section wrapper and use a `paragraph` block instead.

---

### JS-5 — Variation `action: "substitute"` uses freeform arrow notation
- **Severity:** LOW  
- **Files:** `trail-flatbread.json`, others  
- **What:** Some ingredient changes use `"action": "substitute"` with a free-text `item` like `"Dried Onions & Italian Seasoning -> Brown Sugar & Cinnamon"`. The renderer in `renderRecipe()` handles `add`, `remove`, and `substitute` action types, but the arrow notation is a convention embedded in the text string, not parsed separately.  
- **Why it matters:** This works cosmetically but the output is a single list item with an arrow, rather than properly structured sub-items.  
- **Suggested action:** Standardize the `substitute` pattern and verify expected rendering.

---

## 8. Index & Navigation Findings

### IN-1 — Recipe Index contains only 20 of 47 recipes
- **Severity:** HIGH (see H-1)

---

### IN-2 — `Backcountry Meal Planning` placed in wrong chapter/folder
- **Severity:** MEDIUM (see M-8)

---

### IN-3 — `data/index.json` chapter-divider entries have no `file` property
- **Severity:** INFO  
- All 9 `chapter-divider` entries in `index.json` have no `file` property. The renderer handles this gracefully by constructing a minimal chapter divider from `entry.title` and `derivedItems`. This is intentional, but it means chapter dividers cannot have custom cover art or distinct per-chapter layouts without adding file support.  
- **Suggested action:** No action required. Documenting this as intentional behavior is sufficient.

---

### IN-4 — Section dividers are `display: none` in CSS
- **Severity:** INFO  
- **File:** `styles.css`, line 1500; `app.js`  
- Chapter divider pages use `display: none` and are excluded from PDF rendering. This is noted in multiple code comments. The section-divider type does render in HTML (with `display: none`) — it is intentionally hidden. This is fine, but it means chapter divider pages are never visible in the browser preview either, which could cause confusion during editing.  
- **Suggested action:** No action required; document this as intended.

---

### IN-5 — TOC skips all recipe entries by design
- **Severity:** INFO  
- **File:** `app.js`, buildTOC() line 1757  
- The `buildTOC()` function explicitly skips entries of type `recipe`. The TOC only lists chapter headers and content pages. Recipes are not navigable from the TOC.  
- **Suggested action:** No action required, but consider whether a dedicated Recipe Index page in the front matter or TOC sufficiently compensates. (Currently the Recipe Index is at the back in the Appendix.)

---

## 9. Asset Findings

### A-1 — 5 unreferenced images in `assets/images/`
- **Severity:** MEDIUM  
- **Files:**  
  - `assets/images/boil-in-bag.png` (1.1 MB)  
  - `assets/images/chlorine-tablets.png` (2.5 MB)  
  - `assets/images/insulated-pouch-closed.png` (2.0 MB)  
  - `assets/images/ramen.png` (2.9 MB)  
  - `assets/images/uv-water-putification.png` (1.6 MB)  
- **What:** These 5 image files exist in `assets/images/` but are not referenced in any JSON content file, JavaScript, CSS, or HTML file in the repository.  
- **Why it matters:** Unused assets add ~10 MB to the repository and deployment footprint. The `uv-water-putification.png` filename also contains a typo ("putification" → "purification").  
- **Suggested action:** Either (a) reference these images in appropriate content pages if they were intended to be used, or (b) remove them from the repository.

---

### A-2 — Total image assets ~198 MB; multiple files exceed 10 MB
- **Severity:** MEDIUM  
- **Files:** `dried-soup.png` (11.7 MB), `weathered-page.png` (14.9 MB), `front-cover.png` (5.3 MB), `parchment.png` (3.7 MB), and 30+ additional files over 2 MB.  
- **What:** The total size of all images in `assets/images/` is approximately 198 MB. The `weathered-page.png` background texture alone is 14.9 MB; `dried-soup.png` is 11.7 MB. These are uncompressed or high-resolution PNG files.  
- **Why it matters:** Loading 198 MB of images on page load will make the browser extremely slow. PDF export via Playwright may time out or produce a very large file. The `dried-soup.png` at 11.7 MB for a single recipe image is likely an export artifact.  
- **Suggested action:** Compress all PNG images using a tool like `pngquant` or `oxipng`. Target 200–500 KB per recipe image. The chapter cover images (currently 3 MB each) could be reduced to 500 KB without visible quality loss at the 816px render width. The `weathered-page.png` background texture is the highest-priority optimization target.

---

### A-3 — Typo in unreferenced filename: `uv-water-putification.png`
- **Severity:** LOW  
- **File:** `assets/images/uv-water-putification.png`  
- **What:** The filename contains "putification" instead of "purification".  
- **Why it matters:** If this image is reintroduced, anyone searching for "purification" would not find it.  
- **Suggested action:** Rename to `uv-water-purification.png` when adding it to content.

---

### A-4 — `parchment.png` referenced with two different path formats
- **Severity:** LOW  
- **File:** `styles.css`, lines 1629 and 1811  
- **What:** The parchment background is referenced twice: once as `url("/assets/images/parchment.png")` (absolute) and once as `url('/assets/images/parchment.png')` (absolute with single quotes). These are functionally equivalent but inconsistent in style.  
- **Suggested action:** Minor; normalize quote style.

---

## 10. CSS & Layout Findings

### CSS-1 — `.block-table td` background rule uses descendant combinator (broken selector)
- **Severity:** HIGH (see H-3)

---

### CSS-2 — `../assets/images/graphite-noise.png` incorrect path
- **Severity:** HIGH (see H-4)

---

### CSS-3 — `.left ul li:last-child::before` pins the water.svg icon only to the last ingredient
- **Severity:** LOW  
- **File:** `styles.css`, lines 421–429  
- **What:** The CSS rule `::before` on `.left ul li:last-child` always appends the water drop icon to whatever the last ingredient in any recipe's ingredient list happens to be. This works visually, but the icon's semantic meaning (water) is not necessarily accurate for the last ingredient. A recipe where the last ingredient is not water (e.g., a recipe ending with "shredded cheese") will show a water droplet next to cheese.  
- **Why it matters:** Visual inaccuracy. The icon is pinned structurally, not semantically.  
- **Suggested action:** Consider using a class-based approach to explicitly mark the water ingredient, or use a more neutral icon (a bullet or arrow) for the last item.

---

### CSS-4 — `.block` uses `break-inside: auto` rather than `avoid`
- **Severity:** LOW  
- **File:** `styles.css`, lines 220–224  
- **What:** The base `.block` class sets `break-inside: auto; page-break-inside: auto`. Individual block types override this for their own classes, but generic blocks that don't have a specialized type will permit breaks inside. This is intentional for long content but can result in mid-block page breaks for any unstyled block container.  
- **Suggested action:** Document this as intentional. Verify that all block types that should avoid breaks (section, callout, table) properly override this default.

---

### CSS-5 — Hero image positioning may clip at narrow or unexpected layouts
- **Severity:** LOW  
- **File:** `styles.css`, lines 237–244  
- **What:** `.hero img` sets `width: 50%; left: 50%; transform: translateX(50%)`. This places a 50%-wide image starting at the 50% mark, then shifts it right by 50% of its own width (25% of container). The image occupies 50%–100% of the container width. Any image taller than 325px clips at the hero's overflow boundary. Depending on image aspect ratios, this may work well or clip badly.  
- **Suggested action:** Verify recipe images at 325px height look correct across all recipes. Consider adding `object-position: top center` if headings are important.

---

### CSS-6 — Duplicate `10.` section heading in CSS
- **Severity:** INFO  
- **File:** `styles.css`  
- **What:** Two separate sections in `styles.css` are both labeled `/* 10. ... */` — one for "TABLES" and one for "CHAPTER / FRONT / BACK MATTER PAGES". The section numbering system breaks down at this point.  
- **Suggested action:** Renumber one section. Minor maintenance issue only.

---

## 11. Accessibility Findings

### AC-1 — 27+ recipe hero images have empty `alt` text
- **Severity:** HIGH (see H-2)

---

### AC-2 — Multiple content image blocks missing `alt` text
- **Severity:** HIGH (see H-5)

---

### AC-3 — Recipe step numbers (Roman numerals) are CSS-generated, not in DOM
- **Severity:** MEDIUM  
- **File:** `styles.css`, lines 459–472  
- **What:** Recipe step numbers are generated via CSS `counter()` using `::before` pseudo-elements with `content: counter(recipe-steps, upper-roman)`. These step numbers do not exist as text in the DOM — they are CSS-generated content.  
- **Why it matters:** CSS-generated content is not accessible to screen readers in all contexts, and may not appear in PDF tag trees. A reader relying on assistive technology would hear "Step: Bring water to a boil" without knowing it is step "I" or step "III".  
- **Suggested action:** Consider adding `.sr-only` spans containing the step number before each step text (as done in other accessibility-sensitive places in the codebase). This is especially important if the book targets any print accessibility standard.

---

### AC-4 — Cover template images have empty `alt` text
- **Severity:** MEDIUM  
- **File:** `index.html`, line 11; chapter cover JSON files  
- **What:** The cover template `<img>` in `index.html` starts with `alt=""`. Some cover JSON files provide alt text (e.g., `"alt": "Backcountry Cookbook Cover"`) while others do not (e.g., `stoveless-chapter-sidebar.json` has `"alt": "Backpacking Stoves Chapter Divider"` which is wrong — it's the Stoveless chapter). The mismatch between alt text and image content is a quality issue.  
- **Suggested action:** Audit all cover JSON files and verify that `alt` text accurately describes the image shown.

---

### AC-5 — Stoveless chapter cover has incorrect alt text
- **Severity:** LOW  
- **File:** `data/covers/stoveless-chapter-sidebar.json`  
- **What:** The file provides image alt text `"Backpacking Stoves Chapter Divider"` but the image is `assets/images/4-stoveless.png` and the cover is used for the Stoveless Cooking chapter, not the Backpacking Stoves chapter.  
- **Suggested action:** Change alt text to `"Stoveless Cooking Chapter Divider"`.

---

### AC-6 — Callout labels ("Note", "Trail Tip", "Caution") are CSS `::before` only
- **Severity:** LOW  
- **File:** `styles.css`, lines 615–725  
- **What:** The callout type labels (Note, Trail Tip, Caution) are injected via CSS `::before` `content:` properties. They are not in the DOM. Screen readers and PDF tag trees would not expose these labels.  
- **Why it matters:** For accessibility, readers may not know they are reading a warning callout vs. a general note.  
- **Suggested action:** In `renderCallout()` in app.js, add a `.sr-only` span with the callout type before the callout text, matching the pattern already used for page numbers.

---

### AC-7 — `.field-guide-link` renders empty text
- **Severity:** LOW  
- **File:** `app.js`, line 307  
- **What:** `fieldGuideLink.textContent = ''` — the "link" to the field guide page at the bottom of a recipe is rendered as an empty div. If this was intended to say "See Field Guide →" or similar, it was removed without removing the element.  
- **Suggested action:** Either add meaningful text to the field guide link, or remove the element entirely.

---

## 12. Additional Observations

### AO-1 — `data/index.json` chapter-divider `file` is always null; renderer derives items
- **Severity:** INFO  
- The renderer generates chapter divider content cards by scanning forward in the manifest until the next chapter boundary, collecting `content` entry titles as `derivedItems`. This is elegant but means chapter contents lists are always auto-generated — you cannot manually control which items appear on a chapter divider card or in what order. If the manifest order changes, the card changes. No separate chapter-divider JSON file is possible without explicit support.

---

### AO-2 — `reports/` directory is referenced from book content
- **Severity:** INFO  
- The `diy-index.json` callout references `reports/index-candidates.md` and the `recipe-index.json` references `reports/pdf-page-map.json`. These suggest a `reports/` directory with development artifacts. Neither file path was audited here. If these files exist in the repo, they are not part of the rendered book but are referenced from it.

---

### AO-3 — Debug flags in `HW_VARIATION_CONFIG` left as production defaults
- **Severity:** INFO  
- `HW_VARIATION_CONFIG.debug = false` and `HW_VARIATION_CONFIG.grainDebug = false` are the correct production settings. However, they are documented in the code as DevTools toggles. This is intentional and acceptable for a print-output project, but worth noting that setting either to `true` before export would produce visible debug UI in the PDF.

---

### AO-4 — `insulated-pouch-closed.png` is unused and large (2 MB)
- **Severity:** LOW  
- The open pouch (`insulated-pouch.png`) is used in `logistics.json` but the closed variant (`insulated-pouch-closed.png`) is not referenced anywhere. It may have been intended for a before/after sequence that was simplified.

---

### AO-5 — Book has no back-matter content (dedication, acknowledgments, etc.)
- **Severity:** INFO  
- The book structure moves directly from front matter (copyright, preface, about author) to chapter content. There is no colophon, back cover text, acknowledgments page, or glossary. This is entirely optional for a field cookbook but worth noting for completeness.

---

## 13. Recommended Next Tasks (scoped, safe follow-ups)

These are actions that could be performed safely and incrementally:

1. **[BLOCKER fix]** Add a real hero image for `powdered-custard.json` or remove the placeholder reference.

2. **[BLOCKER fix]** Write or remove the `make-ahead-philosophy.json` page content.

3. **[BLOCKER fix]** Fill in or clear placeholder continuation text in `apple-crisp.json`, `chicken-pot-pie.json`, and `trail-flatbread.json`.

4. **[HIGH — CSS]** Fix the missing comma in `.ref-table td .block-table td` → `.ref-table td, .block-table td`.

5. **[HIGH — CSS]** Fix the graphite-noise path: `../assets/images/` → `assets/images/` in `styles.css` line 830.

6. **[HIGH — content]** Audit and update all 27 missing alt text strings on recipe hero images.

7. **[HIGH — index]** Complete the Recipe Index — add the 27 missing recipes and verify page numbers against a fresh PDF export.

8. **[MEDIUM — metadata]** Audit and correct `calories: 1000` values across the 11 flagged recipes.

9. **[MEDIUM — metadata]** Add `packedWeight` to the 7 missing recipes.

10. **[MEDIUM — content]** Fix the `foil-philly-cheese.json` missing cheese ingredient.

11. **[MEDIUM — content]** Fix the `bacon-pepper-frittata.json` step/ingredient mismatch for dried onions.

12. **[MEDIUM — content]** Fix the `chicken-pot-pie.json` recipe to include a thickener/gravy element.

13. **[MEDIUM — DIY Index]** Remove the internal `reports/index-candidates.md` reference from the DIY Index callout.

14. **[MEDIUM — assets]** Compress all PNG images. Prioritize: `weathered-page.png` (15 MB), `dried-soup.png` (12 MB), chapter cover images (3 MB each). Target ≤500 KB per recipe image, ≤2 MB for background textures.

15. **[MEDIUM — accessibility]** Add `.sr-only` spans for callout type labels ("Note", "Trail Tip", "Caution") in the renderer.

16. **[LOW — cleanup]** Remove unused assets: `boil-in-bag.png`, `chlorine-tablets.png`, `insulated-pouch-closed.png`, `ramen.png`, `uv-water-putification.png`.

17. **[LOW — cleanup]** Remove or implement `countPages()`, `FIELD_GUIDE_ICONS`, the dead `sections[]` array in `renderContinuationPage()`, and the empty `fieldGuideLink` element.

18. **[LOW — naming]** Rename `almost-instant-cheescake.json` → `almost-instant-cheesecake.json`; rename `shephards-pie.json` → `shepherds-pie.json`; update `index.json` references accordingly.

19. **[LOW — empty]** Remove empty variation blocks from `foil-philly-cheese.json`, `oatmeal.json`, `shephards-pie.json`, `unstuffed-peppers.json`.

20. **[LOW — quote]** Add quotes to the 7 recipes currently missing them; deduplicate the shared quote between `chicken-pot-pie.json` and `trail-flatbread.json`.

---

*End of audit. All findings above are observational — no files were modified as part of this report.*
