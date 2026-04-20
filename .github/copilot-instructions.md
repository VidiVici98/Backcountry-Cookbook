# Copilot Instructions: Backcountry Cookbook

## Project Overview

This is a **print-first cookbook publishing system**, not a standard web application. It uses structured JSON content and a JavaScript block renderer to generate print-ready pages with precise layout control.

**Key Differentiators:**
- Output target is physical print (PDF via browser print), not browser display
- Layout is intentional and constrained (8.5×11" pages, fixed dimensions)
- Content is separated from rendering logic and styling
- Pagination happens dynamically based on content height measurement
- Visual hierarchy and print behavior are first-class concerns

**This is NOT:**
- A CMS or database-driven application
- A responsive web design system
- A framework-based SPA
- Meant for infinite scroll or dynamic user interaction

---

## Core Architecture Rules

### JSON is the Source of Truth

- All content lives in JSON files (`data/recipes/`, `data/content/`, `data/covers/`)
- The manifest (`data/index.json`) defines page ordering and book structure
- Renderer reads JSON and outputs HTML—never the reverse
- Do NOT embed content directly in HTML templates

### Renderer Interprets Blocks, Not Raw HTML

- Content pages use a block-based system (`intro`, `paragraph`, `section`, `callout`, `quote`, `list`, `checklist`, `table`, `grid`)
- Each block type has a dedicated rendering function in `app.js`
- Do NOT bypass the block system by injecting raw HTML strings
- Do NOT create custom inline rendering unless extending the block system properly

### Do NOT Introduce New Patterns Without Matching Existing Structure

- Study existing block types before creating new ones
- New renderers must follow the `renderBlockType(block)` pattern
- New blocks must be added to the `renderBlock()` switch statement
- Maintain consistent return types (DOM elements, not HTML strings)

### Do NOT Duplicate Logic Across Files

- Rendering logic lives in `app.js`
- Styling lives in `styles.css`
- Content lives in JSON
- If logic exists in one place, reference it—don't rewrite it

### Respect the Existing Block System

- Blocks are self-contained units of content
- Blocks should not depend on external state
- Nested blocks (e.g., `grid` containing other blocks) must use the renderer recursively
- Do not create "magic" blocks that break composability

---

## Content System Rules

### Recipes vs. Non-Recipe Pages Are Different

**Recipes:**
- Use a fixed schema defined in `0-recipe-template.json`
- Rendered via `renderRecipe()` using the recipe HTML template
- Always full-page layouts with hero image, metadata, ingredients, steps, and optional quote
- Have visual tags (e.g., "No-Cook", "Vegetarian")

**Non-Recipe Pages:**
- Use the block-based system
- Rendered via `renderContent()` with automatic pagination
- Composed from multiple block types
- Flexible length (can span multiple pages)

### Variations Are NOT Full Recipes

- Recipe variations are lightweight modifications of a base recipe
- Do NOT create full recipe JSON files for simple variations unless explicitly required
- Variations should be handled as alternate ingredient lists or step modifications
- Avoid redundant duplication of identical content across variation files

### Content Should Remain Structured and Consistent

- Follow existing JSON schemas exactly
- Do not invent new fields without updating the renderer
- Use the template files as starting points (`0-recipe-template.json`)
- Maintain consistent naming conventions across files

### Avoid Redundant Duplication of Content

- If content is identical across multiple files, question whether it should be duplicated
- Shared reference data belongs in the reference guide, not individual recipes
- Do not copy-paste large blocks of text—use structured references

---

## Renderer Constraints

### Only Use Supported Block Types

Supported types:
- `intro`
- `paragraph`
- `section`
- `callout` (variants: `note`, `tip`, `warning`)
- `quote`
- `list`
- `checklist`
- `table`
- `grid`

If you need a new type, you must:
1. Add a rendering function (`renderNewType()`)
2. Update the `renderBlock()` switch statement
3. Add corresponding CSS styles
4. Document the new type

### New Blocks Must Follow Existing Renderer Patterns

Example pattern:
```javascript
function renderNewBlock(block) {
  const el = document.createElement('div');
  el.className = 'block block-new-type';
  // Build element structure
  return el;
}
```

**Requirements:**
- Return a DOM element, not an HTML string
- Use semantic HTML where possible
- Add `block` class for consistent spacing
- Use `safeString()` for any user-provided text

### Do NOT Introduce Inline HTML Rendering Shortcuts

❌ **Wrong:**
```javascript
element.innerHTML = `<div class="content">${data.text}</div>`;
```

✅ **Correct:**
```javascript
const div = document.createElement('div');
div.className = 'content';
div.textContent = safeString(data.text);
element.appendChild(div);
```

### Maintain Separation of Concerns

- **Data (JSON):** Structure and content only
- **Rendering (JS):** Transform JSON to DOM
- **Styling (CSS):** Visual presentation

Do NOT:
- Put styling logic in JavaScript (e.g., inline styles for layout)
- Put rendering logic in JSON (e.g., HTML strings)
- Mix concerns across layers

---

## Styling & Layout Rules

### Layout is Intentional and Precise

- Page dimensions are fixed: 816px × 1056px (~8.5×11" @ 96 DPI)
- Grid layouts use CSS custom properties (`--grid-columns`)
- Spacing is controlled via CSS variables (`--spacing-md`, etc.)
- Do NOT introduce arbitrary pixel values outside the design system

### Print Behavior Matters

Critical considerations:
- Page breaks must be controlled (`page-break-after`, `page-break-inside`)
- Blocks should not orphan across pages
- Headers should not appear alone at page bottom
- Tables and grids must remain cohesive

### Do NOT Make Arbitrary Style Changes

- Existing styles are calibrated for print output
- Small CSS tweaks can break pagination or visual hierarchy
- If a style seems wrong, verify against print preview before changing
- Test changes in browser print preview (Ctrl+P / Cmd+P)

### Respect Existing Class Naming and Structure

- Block classes follow `.block-{type}` pattern
- Utility classes are minimal and intentional
- Do not introduce BEM, utility-first, or other naming schemes
- Keep specificity low and predictable

### Avoid "Quick Fixes" That Break Print Layout

Examples of dangerous "fixes":
- Adding `overflow: auto` to fix content clipping (breaks page breaks)
- Using `position: absolute` for alignment (breaks flow)
- Changing `box-sizing` globally (affects measurements)
- Adding margins/padding without understanding pagination logic

---

## Print System Awareness

### CSS @page and Break Rules Are Critical

Key rules:
```css
@page {
  size: letter;
  margin: 0;
}

.page {
  page-break-after: always;
}

.block {
  page-break-inside: avoid;
}
```

These rules control how content flows to physical pages. Do NOT remove or override them without understanding pagination consequences.

### Avoid Breaking Blocks Across Pages

- Blocks use `page-break-inside: avoid` to stay cohesive
- Large blocks that exceed page height will overflow (known limitation)
- Do not "fix" this by removing break rules—content should be restructured instead

### Preserve Visual Hierarchy for Print

- Headings must stay with their content (`page-break-after: avoid`)
- Tables should not split mid-row
- Lists should not orphan single items
- Callouts and quotes are visual units that should not break

### Do NOT Assume Infinite Scroll Layout

- Content must fit within discrete pages
- Pagination is not virtualized—all pages render at once
- Browser print dialog handles final page breaks
- Do not optimize for scrolling performance

---

## When Copilot SHOULD Be Used

### Large Structured Transformations

- Migrating old content format to new block-based system
- Converting recipe data from one schema to another
- Bulk updating JSON field names across multiple files

### Repetitive JSON Generation

- Creating multiple recipe files from a template
- Generating content blocks with consistent structure
- Building tables or lists with predictable patterns

### Bulk Refactoring Within Defined Patterns

- Renaming CSS classes across all stylesheets
- Updating renderer function signatures consistently
- Reorganizing file structure while preserving imports

### Renderer Extensions Following Existing Architecture

- Adding a new block type with full renderer function
- Extending the grid system with additional layout options
- Implementing new callout variants

---

## When Copilot SHOULD NOT Be Used

### Small Manual Edits That Require Precision

- Adjusting specific recipe ingredient quantities
- Tweaking padding/margin for single elements
- Correcting typos in content strings

### Layout-Sensitive Styling Tweaks

- Fine-tuning print page breaks
- Adjusting hero image positioning
- Modifying grid column widths for specific content

### Decisions Involving Content Structure Ambiguity

- Determining whether variations should be separate recipes
- Deciding block type for ambiguous content
- Choosing between grid vs. multiple sections

### Anything That Risks Breaking Print Layout Without Full Context

- Changing pagination logic
- Modifying page dimensions
- Altering break rules without testing

---

## Code Generation Guidelines

### Be Explicit, Not Generic

❌ **Generic:**
```javascript
// Add content to page
function addContent(data) { /* ... */ }
```

✅ **Explicit:**
```javascript
// Render a section block with heading and content
function renderSection(block) {
  const container = document.createElement('section');
  container.className = 'block block-section';
  // ...
}
```

### Follow Existing Naming Conventions

- Functions: `renderBlockType()`, `loadJSON()`, `safeString()`
- Classes: `.block-type`, `.page`, `.hero`
- Variables: `camelCase` for JavaScript, `kebab-case` for CSS

### Do Not Over-Engineer

- Prefer simple, readable code over clever abstractions
- Do not introduce classes or factories unless complexity demands it
- Avoid unnecessary dependencies or libraries
- Keep the system small and understandable

### Prefer Clarity Over Abstraction

- Explicit conditionals over complex ternaries
- Named functions over arrow function chains
- Comments for non-obvious logic
- Descriptive variable names

### Avoid Introducing Unnecessary Dependencies

- This project uses vanilla JavaScript—no frameworks
- Do not suggest React, Vue, or similar
- Do not add build tools unless absolutely necessary
- Keep the system browser-native

---

## Common Mistakes to Avoid

### Treating Variations as Full Recipes

- Variations are NOT standalone recipes with their own full hero sections, metadata, and structure
- Do not duplicate the entire recipe schema for a variation
- Variations should modify ingredients or steps, not create parallel content

### Breaking Layout Consistency

- Do not introduce one-off styles that only apply to single recipes
- Do not use inline styles to "fix" layout issues
- Maintain grid alignment and spacing consistency

### Ignoring Print Constraints

- Do not add features that only work in browser (e.g., interactive elements)
- Do not use viewport units or dynamic sizing
- Test changes in print preview, not just browser window

### Over-Abstracting Simple Structures

- Do not create generic "content builder" systems
- Do not introduce template engines or DSLs
- Keep block rendering direct and explicit

### Generating Unused or Redundant Data

- Do not create fields in JSON that the renderer ignores
- Do not duplicate content across recipe and content files
- Do not add "future-proofing" fields without immediate use

### Modifying Core Pagination Logic Without Testing

- The `renderContent()` pagination algorithm is fragile
- Do not change height calculations without verifying output
- Do not add features that interfere with page measurement

### Creating Blocks That Don't Compose

- Blocks should work independently and in combination
- Do not create blocks that depend on specific ordering
- Do not introduce global state that blocks rely on

---

## Development Workflow Awareness

### Content is Often Created Before Final Rendering Behavior

- JSON files may exist before renderer supports all features
- Graceful degradation is acceptable (unknown blocks log warnings but don't break)
- Iteration on content and renderer happens in parallel

### JSON Templates Are Reused Intentionally

- `0-recipe-template.json` is the authoritative recipe schema
- Copying templates is expected workflow
- Templates may contain placeholder values to be replaced

### Iteration is Expected, Not One-Shot Generation

- Content will be revised multiple times
- Renderer logic evolves as needs are discovered
- Print output is verified manually after changes

### System Evolves Through Controlled Additions

- New features should extend existing patterns
- Breaking changes require updating all dependent content
- Backwards compatibility matters for existing JSON files

---

## Testing and Verification

### Always Test in Print Preview

- Changes must be verified in browser print preview (Ctrl+P / Cmd+P)
- Screen rendering is not sufficient validation
- Check pagination, page breaks, and visual hierarchy

### Verify Against Multiple Content Types

- Test renderer changes with recipes, content pages, and reference material
- Ensure grid layouts work with different column counts
- Verify callout variants render correctly

### Check the Full Book Assembly

- Changes to pagination affect table of contents page numbers
- Verify manifest ordering after adding/removing content
- Ensure page numbering increments correctly

---

## Final Guidance

This system prioritizes **print quality, layout precision, and structured content** over typical web development patterns. When in doubt:

1. Check existing implementations first
2. Maintain separation of concerns (JSON → JS → CSS)
3. Test in print preview
4. Prefer explicit over clever
5. Do not break backwards compatibility without coordination

---

**Remember:** This is a publishing system, not a web app. Print output is the only deliverable that matters.