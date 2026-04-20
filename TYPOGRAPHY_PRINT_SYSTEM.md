## 1. System Overview

This typography and layout system uses fluid scaling for on-screen development and fixed print scaling for predictable output. On screen, `clamp()`-driven type steps adapt to viewport size for comfortable reading. In print, those fluid values are overridden with fixed `pt` values to keep pagination and hierarchy stable.

The design philosophy is readability-first, print-accurate, and minimally decorative: clear hierarchy, consistent spacing rhythm, and restrained visual styling that supports content rather than competing with it.

## 2. Variable System

### Type Scale

- `--base-size`: fluid base size (`clamp(15px, 1.5vw, 17px)`)
- `--step--1`: smaller supporting text size
- `--step-0`: base body size
- `--step-1`: emphasized body / intro size
- `--step-2`: section heading size
- `--step-3`: page-level heading size

### Spacing Scale

Spacing tokens are derived from `--base-size` for consistent rhythm:

- `--space-xs`
- `--space-sm`
- `--space-md`
- `--space-lg`
- `--space-xl`
- `--space-xxl`

### Color Tokens

Existing color tokens remain in use for readability and semantic meaning:

- Text and surface: `--color-text`, `--color-text-light`, `--color-border`, `--color-bg-light`
- Callouts: `--color-callout-note-*`, `--color-callout-tip-*`, `--color-callout-warning-*`

### Line Length

- `--max-prose-width: 60ch` limits long text lines for better readability.

## 3. Print Behavior

`@page` defines final printed geometry:

- Size: `8.5in 11in`
- Margins: `0.75in 0.75in 0.85in 0.75in`

Print mode uses fixed typography (`pt`) because fluid viewport scaling is not reliable for exact printed pagination. In `@media print`, type steps are locked (`10pt` through `24pt`) and body text is normalized for print consistency.

Break control rules reduce awkward pagination:

- `break-after: page` for each `.page`
- `break-inside: avoid` for major block units (`.block`, `.block-section`, `.block-table`, `.block-callout`, `.block-grid`, recipe hero/recipe page)
- Heading break avoidance (`h1`, `h2`, `h3`) to prevent orphaned titles

## 4. Layout Decisions

Recipe pages keep a two-column strategy:

- Left column (ingredients) is tighter and slightly smaller for fast scanning
- Right column (steps) has larger text and looser spacing for procedural readability
- Metadata is intentionally de-emphasized (`--step--1`, muted color, subtle letter-spacing)

Block spacing follows a shared scale so intros, sections, callouts, lists, tables, and grids feel consistent. This improves scannability and keeps visual rhythm predictable across mixed content pages.

## 5. Future Recommendations

- **A4 tuning:** update `@page size` and margins, then adjust print type overrides (`--step-*`) to maintain line counts and break quality.
- **Density adjustments:** increase/decrease `--step-0` and `--space-md`/`--space-lg` together to keep hierarchy balanced.
- **Extended type scale:** add `--step-4` (larger display titles) or `--step--2` (fine metadata) if new content types require extra hierarchy levels.
