# Backcountry Cookbook

A custom-built cookbook publishing system designed for print-ready output with structured JSON content and JavaScript-based rendering. This system generates highly styled, layout-controlled pages optimized for physical book production.

## Project Overview

This repository implements a specialized rendering engine for cookbook content, prioritizing print accuracy, layout control, and visual hierarchy. The system separates content from presentation, enabling efficient iteration on both recipes and educational material while maintaining consistent, publication-quality output.

**Core Goals:**
- Print-ready layout with precise pagination and styling
- Structured, reusable content system via JSON
- Block-based composition for flexibility and maintainability
- Browser-native rendering with CSS print optimizations

## Architecture Overview

### Content-Driven System

Content is defined in JSON files organized by type:
- **Recipes** (`data/recipes/`) — Structured recipe data with metadata, ingredients, steps, and presentation details
- **Content Pages** (`data/content/`) — Educational and reference material organized by topic (foundations, stoves, fire cooking, water safety, etc.)
- **Covers** (`data/covers/`) — Chapter dividers and front matter
- **Manifest** (`data/index.json`) — Defines page order and composition of the final book

### Rendering Engine

The JavaScript renderer (`app.js`) processes JSON content and generates styled HTML pages:

1. **Manifest Loading** — Reads `index.json` to determine book structure
2. **Content Assembly** — Loads individual JSON files per manifest entry
3. **Block Rendering** — Converts content blocks into semantic HTML
4. **Pagination** — Automatically divides content across fixed-height pages
5. **TOC Generation** — Builds table of contents with accurate page numbers
6. **Page Numbering** — Applies sequential numbering after layout

### Separation of Concerns

- **Content** (JSON) — Structure, text, metadata
- **Layout** (JavaScript) — Rendering logic, pagination, composition
- **Styling** (CSS) — Visual hierarchy, typography, print rules

## Content System

### Recipe Structure

Recipes use a fixed schema defined in `0-recipe-template.json`:

```json
{
  "type": "recipe",
  "hero": {
    "image": { "src": "...", "alt": "..." },
    "tag": "No-Cook",
    "title": "Recipe Name"
  },
  "meta": {
    "calories": 300,
    "packedWeight": "4 oz",
    "cookingTime": "~15 min"
  },
  "content": {
    "left": {
      "cookingImplements": ["Pot", "Spoon"],
      "ingredients": [
        { "quantity": 1, "unit": "cup", "item": "Rice" }
      ]
    },
    "right": {
      "steps": ["Step 1", "Step 2"],
      "note": "Optional note"
    }
  },
  "quote": "Optional inspirational quote"
}
```

**Key Features:**
- Visual tagging system (e.g., "No-Cook", "One-Pot", "Vegetarian")
- Metadata display (calories, weight, time)
- Two-column layout (ingredients left, steps right)
- Hero image with overlay title treatment

### Non-Recipe Content

Content pages use a block-based system supporting multiple content types:

**Available Block Types:**
- `intro` — Opening statement with emphasized styling
- `paragraph` — Standard body text
- `section` — Heading + content pairing
- `callout` — Highlighted notes (variants: note, tip, warning)
- `quote` — Blockquote styling for emphasis
- `list` — Bulleted list
- `checklist` — Visual checkbox list for reference
- `table` — Tabular data with headers
- `grid` — Multi-column layout container (nested blocks)

Example block structure:
```json
{
  "type": "section",
  "heading": "Water Treatment",
  "content": "Chemical treatments use oxidizing agents..."
}
```

### Content Organization

Content is grouped by thematic sections:

- **Foundations** — Cooking philosophy, meal planning, calorie density, ingredient sourcing, camp kitchens, fuel efficiency, weather considerations
- **Make-Ahead Meals** — Dehydration philosophy, home dehydration techniques, fuel/water planning
- **Backpacking Stoves** — Stove types, boil-only vs. simmer cooking, pan-frying techniques, DIY alcohol stoves
- **Fire Cooking** — Fire safety, building fires, coal cooking, Dutch ovens
- **Alternative Cooking** — Smoking, solar cooking, field dehydration, sprouting
- **Water Safety** — Waterborne illness, treatment methods, field hygiene

## Rendering System

### Block Renderer

The `renderBlock()` function maps block types to HTML generation:

```javascript
switch (block.type) {
  case 'intro': return renderIntro(block);
  case 'section': return renderSection(block);
  case 'callout': return renderCallout(block);
  // ... additional types
}
```

Each block type has a dedicated renderer function creating semantic HTML with appropriate class hooks for styling.

### Pagination Engine

Content pages use dynamic pagination (`renderContent()` function):

1. Temporary off-screen container created for measurement
2. Blocks rendered sequentially
3. Wrapper height checked after each block
4. On overflow: block removed, new page started, block re-added
5. Fixed page dimensions applied post-measurement

**Constraints:**
- Page height: 1056px (~11 inches @ 96 DPI)
- Wrapper max height: 976px (accounts for 40px padding top/bottom)
- Page width: 816px (~8.5 inches)

### Grid Layout

The `grid` block type enables multi-column layouts:

```json
{
  "type": "grid",
  "columns": 2,
  "items": [
    { "type": "section", "heading": "Column 1", "content": "..." },
    { "type": "section", "heading": "Column 2", "content": "..." }
  ]
}
```

Grids use CSS custom properties (`--grid-columns`) for responsive column counts.

## Print & Export Strategy

### CSS Print Rules

Print optimization via `@page` and media queries:

```css
@page {
  size: letter;
  margin: 0;
}

@media print {
  .page { box-shadow: none; }
  #controls { display: none; }
}
```

### Page Break Control

- `page-break-after: always` on `.page` elements
- `page-break-inside: avoid` on blocks, sections, tables
- `page-break-after: avoid` on headings to prevent orphans

### Workflow

1. Open `index.html` in browser
2. Content renders with accurate pagination
3. Use browser print dialog (Ctrl+P / Cmd+P)
4. Save as PDF or send to printer
5. Verify page breaks and layout in preview

**Print Settings:**
- Paper size: Letter (8.5 × 11 inches)
- Margins: None (layout handles internal margins)
- Background graphics: Enabled (for visual elements)

## Recipe Tag System

Visual tags identify recipe characteristics at a glance:

**Tag Types (examples from existing recipes):**
- "No-Cook" — No heat required
- "Vegetarian" — Meatless
- "One-Pot" — Minimal cleanup
- Additional tags defined per recipe

**Rendering:**
- Tag appears as colored badge in hero section
- Positioned top-right over hero image
- Styled with border, shadow, and contrasting background

**Purpose:**
- Quick scanning for dietary restrictions
- Easy identification of cooking method
- Field usability enhancement

## Styling System

### Design Philosophy

CSS prioritizes precision over flexibility:
- Exact dimensions for print consistency
- Visual hierarchy through typography scale
- Controlled spacing with CSS custom properties
- Print-first mindset (screen as preview)

### Block Styling

Each block type has dedicated styles:

```css
.block-intro { font-size: 1.125rem; font-weight: 600; }
.block-callout { padding: 1.5rem; border-left: 4px solid; }
.block-table { width: 100%; border-collapse: collapse; }
```

Callout variants use semantic color coding:
- **Note** — Blue (information)
- **Tip** — Green (helpful advice)
- **Warning** — Orange (caution)

### CSS Custom Properties

Design tokens for consistency:

```css
:root {
  --spacing-md: 1rem;
  --font-size-base: 1rem;
  --line-height-base: 1.6;
  --color-text: #333;
  --color-callout-note-bg: #f0f4f8;
}
```

## Development Workflow

### Adding New Content

1. **Recipe:**
   - Copy `data/recipes/0-recipe-template.json`
   - Fill in recipe data (ingredients, steps, metadata)
   - Add hero image to `assets/images/` directory
   - Register in `data/index.json` manifest

2. **Content Page:**
   - Create new JSON file in appropriate `data/content/` subdirectory
   - Structure content using block types
   - Register in manifest at desired position

3. **Chapter Cover:**
   - Create cover JSON in `data/covers/`
   - Add `chapter-cover` entry to manifest

### Testing Changes

1. Edit JSON content files
2. Refresh browser to see updates
3. Check pagination breaks (adjust content if needed)
4. Test print preview for layout verification
5. Iterate on content or styling as necessary

### Manifest Structure

The `data/index.json` file defines book assembly:

```json
[
  { "type": "cover", "file": "data/covers/front.json", "title": "..." },
  { "type": "toc", "title": "Table of Contents" },
  { "type": "chapter-cover", "file": "...", "title": "Section Name" },
  { "type": "content", "file": "...", "title": "Page Title" },
  { "type": "recipe", "file": "...", "title": "Recipe Name" },
  { "type": "reference", "title": "Reference Guide" }
]
```

## Keyword Metadata Workflow (KDP/SEO)

A lightweight YAKE-based keyword workflow is available for metadata planning:

- Install Python dependency: `pip install -r requirements.txt`
- Run extraction: `npm run metadata`
- Outputs: `publishing/metadata-report.md` and `publishing/keywords.json`

See `docs/metadata-keyword-workflow.md` for setup and usage details.

## Known Gaps & Future Improvements

### Content Gaps
- Some content files are missing or incomplete (based on manifest references)
- Additional recipes needed to fill out stoveless and campfire sections
- Imagery placeholders not yet replaced with final photos

### Renderer Limitations
- Pagination does not handle oversized single blocks gracefully (keeps block on page even if overflow)
- No support for multi-page tables or lists (may split mid-row)
- Grid blocks do not break across pages
- No widow/orphan control beyond basic CSS rules

### Workflow Improvements
- No automated image optimization pipeline
- Manual manifest editing prone to errors
- No validation for JSON schema compliance
- Print margins require manual verification per browser

### Export Enhancements
- No built-in PDF generation (relies on browser print)
- No batch export for individual sections
- No metadata embedding in exported PDFs

## Design Philosophy

This system reflects specific priorities for backcountry cookbook production:

### Usability Over Aesthetics
Layout decisions prioritize field readability and practical use. Text size, contrast, and spacing optimize for varied lighting conditions and quick reference.

### Efficiency Through Structure
JSON content separation enables parallel workflows: writers work on content, designers refine styling, and the renderer maintains consistency automatically.

### Print-First Thinking
Web rendering serves as preview; final output targets physical media. This inverts typical web development assumptions and drives technical decisions.

### Real-World Application
Design accommodates actual backcountry constraints: weight-conscious meal planning, calorie density focus, fuel efficiency, environmental considerations, and safety protocols.

---

**Technical Stack:** HTML, CSS, JavaScript (vanilla, no frameworks)  
**Output Format:** Print-ready PDF via browser print  
**Page Dimensions:** US Letter (8.5 × 11 inches)  
**Target Use:** Physical cookbook for backcountry meal planning and field reference