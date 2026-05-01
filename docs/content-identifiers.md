# Content Identifiers

Every rendered page in the book has a stable HTML `id` attribute stamped by the renderer at build time. These ids are predictable, derived from file paths, and suitable for use as PDF bookmark targets and internal anchor links.

---

## ID Convention

### Page-level ids

Each manifest entry type produces a namespaced id:

| Manifest type | Pattern | Example |
|---|---|---|
| `recipe` | `recipe--<filename>` | `recipe--oatmeal` |
| `content` | `content--<filename>` | `content--preface` |
| `cover` / `chapter-cover` | `cover--<filename>` | `cover--foundations-chapter` |
| `chapter-divider` | `chapter--<title-slug>` | `chapter--campfire-cooking` |
| `toc` | `toc`, `toc--p2`, … | `toc` |
| `reference` | `reference` | `reference` |
| `continuation` (field guide) | `recipe--<filename>--field-guide` | `recipe--oatmeal--field-guide` |

The `<filename>` slug is the JSON file's basename without `.json`, already hyphen-separated, lowercased. No further transformation is applied.

For content pages that span multiple rendered `.page` elements, only the first page gets the base id. Continuation pages receive `<base-id>--p2`, `--p3`, etc.

### Slug generation (titles)

When no file is available (e.g. `chapter-divider` entries without a `file` field), a title slug is generated:

```
toLowerCase() → strip smart-quotes → replace non-alphanumeric runs with '-' → trim hyphens
```

### Block-level ids (sections within content pages)

Individual `section` and `subsection` blocks in content JSON can carry an explicit `"id"` field:

```json
{ "type": "section", "id": "water-treatment-methods", "heading": "..." }
```

This id is set as the DOM element's `id`, enabling intra-page anchor links. The renderer supports this for `renderSection()` and `renderSubsection()`. Other block types do not currently support block-level ids.

---

## Explicit JSON ids (content pages)

Some content files declare a top-level `"id"` field (separate from the page-level DOM id above). These are **not** currently used as DOM page ids — the file-based slug is always preferred to guarantee uniqueness. The JSON `"id"` field is reserved for block-level use and future tooling.

Files with explicit top-level `"id"`:

| File | JSON id |
|---|---|
| `data/content/alternative-cooking/dehydration.json` | `field-dehydration-systems` |
| `data/content/alternative-cooking/smoking-drying.json` | `smoking-and-drying-techniques` |
| `data/content/alternative-cooking/solar.json` | `solar-cooking` |
| `data/content/alternative-cooking/sprouts.json` | `sprouts-and-microgreens` |
| `data/content/make-ahead/home-dehydration.json` | `home-dehydration-systems` |
| `data/content/make-ahead/make-ahead-philosophy.json` | `solar-cooking` ⚠️ duplicate |
| `data/content/water/field-hygiene.json` | `field-hygiene-practices` |
| `data/content/water/water-illness.json` | `waterborne-illness-risks` |
| `data/content/water/water-treatment.json` | `water-treatment-methods` |

> **Known issue:** `make-ahead-philosophy.json` has `"id": "solar-cooking"`, which conflicts with `solar.json`. This appears to be a copy-paste error. The duplicate is logged as a warning and does not affect page-level DOM ids. See [reports/id-audit.md](../reports/id-audit.md).

---

## Duplicate detection

The renderer detects duplicate page ids at render time and logs a warning to the browser console:

```
[IDs] Duplicate page ID "content--stoveless-weight-savings" for "Stoveless Weight Savings Breakdown" — assigned "content--stoveless-weight-savings--2"
```

This happens for manifest entries that reference the same file twice. The second occurrence gets a numeric suffix (`--2`, `--3`, …). See the audit report for current duplicates.

---

## Full page ID table

See [reports/id-audit.md](../reports/id-audit.md) for the complete list of all generated page ids.

---

## Implementation location

- Utility functions: `app.js` — `generateSlug()`, `entryFileSlug()`, `buildEntryPageId()`, `assignPageIds()`
- Wired in: `initManifestRender()` Step 1b
- Block-level id support: `renderSection()`, `renderSubsection()`
