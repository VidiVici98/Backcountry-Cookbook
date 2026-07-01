# Amazon KDP PDF Compliance Configuration

## Overview

This document describes the PDF export configuration for Amazon Kindle Direct Publishing (KDP) compliance. Amazon KDP has strict requirements for print-on-demand PDF exports to ensure quality and prevent technical issues in production printing.

## KDP Requirements

Amazon KDP requires that print PDFs have **no metadata, no invisible text, no bookmarks, and no other non-visible layers**. These non-visible elements can cause:
- Print quality issues
- File corruption during KDP processing
- Unexpected page breaks or layout problems
- Failed QA checks during KDP submission

## Configuration Structure

### Export Profiles

The project now supports two export profiles controlled via `config/pdf-metadata.json` in the `buildProfiles` section:

#### `print` Profile (Amazon KDP Compliant)
- **Metadata**: Disabled (`applyMetadata: false`)
- **Bookmarks**: Disabled (`applyBookmarks: false`)
- **Use Case**: Print-on-demand submission via Amazon KDP
- **Features**: Clean, layer-free PDF optimized for commercial printing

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
4. Produce a clean PDF ready for KDP submission

### Default (Digital) Export

```bash
npm run export
# or explicitly:
npm run export -- --profile=digital
```

This produces a full-featured PDF with metadata and bookmarks.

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
  - **`print.applyMetadata`**: Always `false` for KDP
  - **`print.applyBookmarks`**: Always `false` for KDP
  - **`digital.applyMetadata`**: Always `true` for features
  - **`digital.applyBookmarks`**: Always `true` for features

## Build Pipeline Stages

The export pipeline respects profile settings at each stage:

1. **RENDER**: Exports PDF pages (profile-agnostic)
2. **PAGEMAP**: Generates page map (profile-agnostic)
3. **INDEX**: Generates index artifacts (profile-agnostic)
4. **META**: Applies metadata (skipped if `build.applyMetadata === false`)
5. **BOOKMARKS**: Applies bookmarks (skipped if `build.applyBookmarks === false`)
6. **ATTRIBUTION**: Embeds attribution layers (profile-agnostic)
7. **MANIFEST**: Generates release manifest (profile-agnostic)

For the `print` profile, stages **META** and **BOOKMARKS** are automatically skipped.

## Validation

The export pipeline validates that build settings are correctly applied:

```bash
npm run export:validate -- --profile=print
```

This checks:
- PDF metadata is present/absent as expected
- Bookmarks are present/absent as expected
- File integrity and checksums

## Technical Details

### What "No Metadata" Means

Metadata removed:
- Title
- Author
- Subject
- Keywords
- Creator
- Producer

These fields are set only for the `digital` profile.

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

# Export digital version (default)
npm run export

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
3. Ensure export pipeline log shows "Skipped (build.applyMetadata=false)"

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
