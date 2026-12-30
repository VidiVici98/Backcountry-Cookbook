# KDP Print Export Profile

## Overview

This document describes the repository's conservative print-export policy. It is
not a claim that KDP universally rejects PDF metadata, bookmarks, or invisible
text. Check current KDP requirements and the book's selected trim size when
diagnosing a rejection; this profile alone cannot identify visual defects in a
specific exported PDF.

## Configuration Structure

### Export Profiles

The project now supports two export profiles controlled via `config/pdf-metadata.json` in the `buildProfiles` section:

#### `print` Profile (KDP-oriented)
- **Metadata**: Disabled (`applyMetadata: false`)
- **Bookmarks**: Disabled (`applyBookmarks: false`)
- **Use Case**: Print-on-demand submission via Amazon KDP
- **Features**: Omits authored metadata, bookmarks, and this repository's invisible attribution text
- **Rendering**: KDP mode suppresses CSS shadows, filters, backdrop effects, and blend modes; baked artwork is composited to opaque JPEG plates

#### `digital` Profile (Full Featured)
- **Metadata**: Enabled (`applyMetadata: true`)
- **Bookmarks**: Enabled (`applyBookmarks: true`)
- **Use Case**: Digital distribution, online reading, interactive PDFs
- **Features**: Full metadata, searchable bookmarks, rich document structure

## How to Use

### Exporting for Amazon KDP

Run the export pipeline with the `print` profile:

```bash
npm run export -- --profile=print
```

This will:
1. Render and export pages without metadata or bookmarks
2. Skip PDF metadata application
3. Skip PDF bookmark application
4. Produce a PDF using the repository's conservative print profile

### Default Export

```bash
npm run export
```

This uses the configured default profile (`print` in this repository). Use
`--profile=digital` to explicitly request a full-featured PDF with metadata and
bookmarks.

### Changing the Default Profile

Edit `config/export-pdf.config.json`:

```json
{
  "profile": "print",
  ...
}
```

Then subsequent exports will use the `print` profile by default.

## Configuration Files

### `config/export-pdf.config.json`
- **`profile`**: Default export profile ("print" or "digital")
- Override with `--profile=<name>` CLI argument

### `config/pdf-metadata.json`
- **`buildProfiles`**: Profile-specific build settings
  - **`print.applyMetadata`**: `false` for this repository's print policy
  - **`print.applyBookmarks`**: `false` for this repository's print policy
  - **`digital.applyMetadata`**: Always `true` for features
  - **`digital.applyBookmarks`**: Always `true` for features

## Build Pipeline Stages

The export pipeline respects profile settings at each stage:

1. **RENDER**: Exports PDF pages (profile-agnostic)
2. **PAGEMAP**: Generates page map (profile-agnostic)
3. **INDEX**: Generates index artifacts (profile-agnostic)
4. **META**: Applies metadata (skipped if `build.applyMetadata === false`)
5. **BOOKMARKS**: Applies bookmarks (skipped if `build.applyBookmarks === false`)
6. **ATTRIBUTION**: Embeds invisible attribution only for non-print profiles
7. **MANIFEST**: Generates release manifest (profile-agnostic)

For the `print` profile, stages **META**, **BOOKMARKS**, and invisible **ATTRIBUTION** are skipped.
The print profile is also selected by default from `config/export-pdf.config.json`;
an explicit `--profile` argument still overrides it.

## Validation

The export pipeline validates that build settings are correctly applied:

```bash
npm run export:validate -- --profile=print
```

This checks:
- PDF Info and XMP metadata are absent for the print profile
- Bookmarks are present/absent as expected
- File integrity and checksums

## Technical Details

### Print Metadata Policy

The print export removes the PDF Info dictionary and catalog XMP metadata after
the final merge. This removes fields such as:
- Title
- Author
- Subject
- Keywords
- Creator
- Producer

The digital profile retains PDF metadata.

### What "No Bookmarks" Means

- No PDF outline (sidebar navigation tree)
- No named destinations or internal links in outline
- The PDF content pages are unaffected; only the outline structure is removed

### Invisible Layers

The current renderer does not produce invisible text or hidden layers by default. However, if future features introduce:
- Hidden text annotations
- Optional content (OCG layers)
- Form fields or annotations

These would need to be explicitly removed for KDP compliance. The `print` profile configuration can be extended to include removal of these elements if needed.

## CLI Examples

```bash
# Export for Amazon KDP (print profile)
npm run export -- --profile=print

# Export digital version
npm run export -- --profile=digital

# Export pages 1-50 for print (disables bookmarks automatically)
npm run export -- --profile=print --pages=1-50

# Fast print export (skips optimization and baking)
npm run export -- --profile=print --fast

# Validate without exporting
npm run export -- --profile=print --validate-only
```

## Troubleshooting

### Metadata still in PDF

If metadata appears in the print PDF:
1. Verify `profile` is set to `print` in config or CLI
2. Check `config/pdf-metadata.json`: `buildProfiles.print.applyMetadata` should be `false`
3. Ensure the pipeline shows the print profile and logs metadata removal.

### Bookmarks still in PDF

If bookmarks appear:
1. Verify `profile` is set to `print` in config or CLI
2. Check `config/pdf-metadata.json`: `buildProfiles.print.applyBookmarks` should be `false`
3. Ensure pdfcpu is not accidentally being invoked
4. Check export pipeline log shows "Skipped (build.applyBookmarks=false)"

## Future Extensions

This configuration framework can be extended for other publishing platforms:

```json
"buildProfiles": {
  "print": { "applyMetadata": false, "applyBookmarks": false },
  "digital": { "applyMetadata": true, "applyBookmarks": true },
  "apple-books": { "applyMetadata": true, "applyBookmarks": true },
  "google-play": { "applyMetadata": true, "applyBookmarks": true }
}
```

Each profile can define custom metadata, bookmarks, and layer handling.

## References

- [Amazon KDP Print Requirements](https://kdp.amazon.com/en_US/help/topic/G202144800)
- [PDF Accessibility and Bookmarks](./pdf-bookmarks.md)
- [PDF Export Documentation](./export-pdf.md)
- [PDF Metadata Configuration](../config/pdf-metadata.json)
