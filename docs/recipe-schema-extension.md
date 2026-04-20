# Recipe Schema Extension Guide

## Overview

The Backcountry Cookbook supports two optional per-recipe extensions:

1. **Variation** — a brief inline section appended to the recipe page
2. **Continuation (Field Guide)** — a dedicated second page with tips, tricks, troubleshooting, substitutions, and field notes

## JSON Schema

```json
{
  "variation": {
    "title": "string — optional, defaults to 'Variation'",
    "content": "string — if absent, the section is not rendered"
  },
  "continuation": {
    "tips": ["string"],
    "tricks": ["string"],
    "troubleshooting": ["string"],
    "substitutions": [
      { "ingredient": "string", "alternatives": ["string"] }
    ],
    "notes": ["string"]
  }
}
```

## Rendering Rules

- **Variation**: Rendered at the bottom of the recipe page (after quote) only when `variation.content` is a non-empty string.
- **Continuation page**: Generated automatically when `continuation` has at least one non-empty subsection.
- If `continuation` is present but all arrays are empty → no page is generated.
- All fields use safe access (`?.`) — missing keys never throw.
- Single strings are normalized to arrays automatically.

## Adding New Subsection Types

To add a new section (e.g., "Gear Notes"):

1. Add `"gear": ["string"]` to the `continuation` object in your recipe JSON.
2. Add a `normalizeArray(c.gear)` check and a `renderContinuationSubsection(...)` call inside `renderContinuationPage()` in `app.js`.
3. Add the section to the `sections` array for mini-TOC auto-generation.
4. Add a `.recipe-gear` CSS class in `styles.css` if custom styling is needed.

## Backward Compatibility

- Existing recipe files need zero modifications.
- Any recipe with `variation.changes` (old format) but no `variation.content` will simply not render a variation section.
- The pipeline handles recipes with no continuation gracefully.
