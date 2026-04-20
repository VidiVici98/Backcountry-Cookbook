# Backcountry Cookbook — Book Expansion Roadmap

This document defines a structured plan for expanding the cookbook beyond its current recipe-first foundation into a full, multi-chapter publishing system. It covers content structure, rendering enhancements, UX strategy, known system risks, and future features.

---

## 1. Content System Expansion

### 1.1 Variation Pages

Recipe variations are currently not a first-class page type. The roadmap calls for a clean, systematic way to branch from a base recipe.

**Approach:**
- Variations should be rendered as continuation pages attached to a base recipe, not standalone files.
- Each variation gets a `variation-frame` within an existing recipe page or its own `.page.recipe.variations` page if it exceeds content height.
- JSON structure should allow a `variations` array on any recipe with fields: `name`, `description`, `ingredient_changes`, `step_changes`, `tags`.

**Constraints:**
- Do not duplicate the entire recipe schema per variation.
- Variation pages should inherit base recipe metadata (cook time, dietary tags) unless explicitly overridden.

---

### 1.2 Reference Pages

The system currently supports block-based content pages but lacks a dedicated reference page archetype. Reference pages serve as quick-lookup material: gear tables, water treatment comparisons, altitude charts, etc.

**Planned reference page types:**
- Technique summaries (e.g., "How to simmer on alcohol stove")
- Gear comparison tables
- Ingredient substitution matrices
- Altitude / environmental modifier tables
- Fuel consumption estimates by stove type

**Rendering approach:** These will use the existing `table` and `grid` block types. Reference pages may introduce a new `reference-header` section in the block schema to distinguish them visually from standard content pages.

---

### 1.3 Troubleshooting Pages

A "what went wrong" format for common field problems: food burned, fuel ran out, water won't boil, stove won't light.

**Format:** Problem → Cause → Field Fix → Prevention  
**Block types:** `callout` (warning), `section`, `list`  
**JSON key:** A `type: "troubleshooting"` page type in the manifest, rendered like content pages.

---

### 1.4 Field Condition Modifiers

Recipes assume sea-level, calm-air, moderate-temperature conditions. Field conditions change everything.

**Planned modifier system:**
- Content blocks of type `callout` with subtype `altitude`, `cold`, `wind`, `fuel-limited`
- Each modifier block describes how to adapt a specific recipe step or ingredient
- No rendering changes required — uses existing `callout` block with new visual variants

**Example JSON:**
```json
{
  "type": "callout",
  "variant": "altitude",
  "text": "Above 8,000 ft: add 2–3 min to boil time and increase water ratio by 10%."
}
```

---

## 2. Recipe System Evolution

### 2.1 Improved JSON Schema for Variations

Current schema treats all recipes as monolithic. The schema should evolve to allow:

```json
{
  "id": "chili-mac",
  "variations": [
    {
      "name": "Vegan Version",
      "ingredient_changes": [
        { "replace": "beef jerky", "with": "sun-dried tomatoes", "amount": "1/4 cup" }
      ],
      "step_changes": [],
      "tags": ["Vegan"]
    }
  ]
}
```

**Rules:**
- `ingredient_changes` uses `replace`/`with`/`amount` structure
- `step_changes` uses `step_index` + `new_text`
- Variations that require fundamentally different steps should become separate recipes

---

### 2.2 Optional and Conditional Steps

Some steps are conditional on equipment or preference. A `condition` field on steps would allow the renderer to mark optional steps visually.

```json
{
  "steps": [
    { "text": "Soak protein for 10 minutes.", "condition": "cold-soak" },
    { "text": "Boil 2 cups water.", "condition": "stove-required" }
  ]
}
```

Renderer would add a subtle visual indicator (e.g., a tag) for conditional steps. No structural changes to the DOM — just CSS class addition.

---

### 2.3 Multi-Method Cooking Paths

A recipe that can be made via stove, fire, or cold-soak needs a way to express divergent paths without duplicating the full recipe.

**Planned approach:** A `methods` array at the recipe level, each containing an override for `steps` and any relevant `ingredient_changes`. The renderer would display the primary method and mark alternatives as callout blocks.

---

## 3. Rendering System Enhancements

### 3.1 Continuation Pages

Long content pages already paginate via height measurement in `app.js`. The continuation system should be hardened:

- Continuation pages need consistent top-of-page context (chapter label, page title restatement)
- A `renderContinuationHeader(pageTitle)` helper should be added to `app.js` when continuation rendering is formalized
- CSS `.continuation-section.force-break` already exists and works correctly

### 3.2 Side-by-Side Comparison Layouts

Useful for comparing two recipes, two methods, or two gear options. Would use the existing `grid` block with `columns: 2` and a new `compare` variant that renders column headers.

```json
{
  "type": "grid",
  "columns": 2,
  "variant": "compare",
  "headers": ["Alcohol Stove", "Canister Stove"],
  "items": [...]
}
```

No new rendering infrastructure needed — extend `renderGrid()` to check for `variant: "compare"` and optionally render column headers.

### 3.3 Expandable Reference Blocks

For screen preview only, some reference tables are long enough to benefit from an expand/collapse pattern. This is explicitly **screen-only** — print always renders the full table.

**Implementation note:** This requires a small JS addition to `app.js`. Not yet in scope.

### 3.4 Reusable Content Modules

Some blocks (nutrition disclaimers, leave-no-trace notes, stove safety warnings) appear across many pages. These should be stored in a shared `data/content/shared/` directory and referenced by ID in other JSON files rather than duplicated.

**Proposed schema:**
```json
{ "type": "include", "ref": "shared/stove-safety-warning" }
```

Renderer would resolve `include` blocks before layout. This is a meaningful renderer change — needs careful implementation.

### 3.5 Improved Grid and Table Usage

- Tables should support a `caption` field rendered below the table
- Grids should support `align: "center" | "start" | "end"` per column
- Both should support an optional `footnote` field

---

## 4. UX and Readability Improvements

### 4.1 Information Hierarchy

Current recipe pages use a two-column layout for ingredients and steps. The hierarchy should be reinforced:

- **Hero** → context and identity
- **Meta bar** → at-a-glance logistics
- **Ingredients** → preparation checklist
- **Steps** → execution sequence
- **Quote / note** → reflection or field wisdom

Each zone should have distinct visual weight. The current design achieves this; future iterations should not collapse these zones.

### 4.2 Scanning Patterns

Backcountry cooks read recipes in fragments, not sequentially. Step numbers should be large and high-contrast. Ingredient quantities should be visually separated from ingredient names (consider `<span class="qty">` in renderer output).

### 4.3 White Space Strategy

White space is currently emergent from block margins. A future pass should:

- Define intentional whitespace zones at top/bottom of each content type
- Standardize the visual "breathing room" between major sections
- Avoid margin collapse surprises by using `padding` on containers rather than `margin` on children at page edges

### 4.4 Print vs. Screen Divergence Strategy

Currently print styles are addons to screen styles via `@media print`. As complexity grows, consider:

- A dedicated `print.css` loaded only via `<link media="print">` for print-critical overrides
- Keeping screen styles uncluttered from print concerns
- Using `@media screen` wrappers for screen-only features (hover states, shadows, interactive indicators)

---

## 5. System Gaps and Risks

### 5.1 Missing Abstractions

| Gap | Risk | Mitigation |
|-----|------|-----------|
| No shared content module system | Identical safety/disclaimer blocks proliferate across files | Add `include` block type + `data/shared/` directory |
| No recipe ID system | Cross-references between recipes are impossible | Add `id` field to all recipe JSON; enforce uniqueness |
| No schema validation | Malformed JSON fails silently at render time | Add a lightweight schema check in `loadJSON()` or a build-time validator script |
| Variation rendering is fragile | CSS variations block had 3 conflicting definitions | Consolidated; maintain strict single-definition rule going forward |

### 5.2 JSON Structure Scaling Risks

- The `blocks` array in content pages has no depth limit. Deeply nested grids containing grids will cause layout and measurement failures.
- Recipe `steps` have no maximum practical length. Steps that exceed available column height are clipped silently.
- The manifest `data/index.json` is a flat array. As book length grows, this becomes hard to navigate. Consider chapter grouping within the manifest.

### 5.3 Renderer Complexity Risk

`app.js` currently handles: JSON loading, block rendering, recipe rendering, pagination, page numbering, TOC generation, and cover rendering — all in one file. As features are added, this becomes a maintenance risk.

**Recommended future split:**
- `renderer.js` — block and recipe rendering functions
- `paginator.js` — height measurement and page assembly
- `app.js` — orchestration only (load, sequence, call)

No split is needed now; document the risk for when the file exceeds ~800 lines of logic.

---

## 6. Future Features (No Implementation Yet)

These are validated ideas that should not be built until the core system is stable and the content library is larger.

### 6.1 Smart Recipe Scaling

Allow a recipe to be output at 1×, 2×, or 0.5× serving size, with ingredient quantities adjusted automatically. Requires:
- Quantities stored as numeric values + unit, not prose strings
- A scaling function applied at render time
- Print output labeled with scale factor

### 6.2 Multi-Trip Planning Mode

A UI mode (screen only) where the user selects a trip length and party size, and the system assembles a meal plan from the recipe library. Outputs a printable meal schedule and consolidated shopping list.

### 6.3 Ingredient Substitution System

A lookup table mapping common ingredients to backcountry alternatives, with calorie and weight tradeoffs. Rendered as a reference page. Could eventually be surfaced inline on recipe pages.

### 6.4 Fuel Estimation Modeling

Given a trip's meal plan and stove type, estimate total fuel consumption. Input: recipes selected, stove BTU rating, altitude, temperature. Output: oz of fuel required + 20% safety margin.

### 6.5 Offline-First Export Formats

- **Single-file HTML export:** All styles, fonts, and content inlined for offline use
- **PDF via headless Chrome:** Automated PDF generation matching print preview output
- **Plain-text trail card:** Ultra-minimal single-recipe summary for printing on index cards

---

## Appendix: Current Block Types Reference

| Block Type | Description | Print Safe |
|------------|-------------|------------|
| `intro` | Lead paragraph, larger type | ✓ |
| `paragraph` | Body text | ✓ |
| `section` | Heading + body text | ✓ |
| `callout` | Highlighted note (note / tip / warning) | ✓ |
| `quote` | Pull quote, italic | ✓ |
| `list` | Bulleted list | ✓ |
| `checklist` | Checkbox list | ✓ |
| `table` | Data table with header row | ✓ |
| `grid` | Multi-column layout | ✓ (linearized) |

---

*Last updated: April 2026. This document should be updated whenever the schema, renderer, or content architecture changes significantly.*
