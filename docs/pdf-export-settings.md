# PDF Export Settings

Reference for the full PDF export and metadata pipeline.

---

## Overview

The canonical cookbook publishing command is:

```bash
npm run export
```

It runs the full deterministic pipeline with safe defaults.

The underlying sequential steps are:

1. **`npm run export:pdf`** — Chromium renders the book and exports pages to PDF chunks, which are merged into a single file (`exports/book.pdf`).
2. **`npm run generate:page-map`** — Playwright queries the rendered DOM to map each page ID to its PDF page number. Required for bookmarks.
3. **`npm run generate:indexes`** — Regenerates JSON index pages and index candidate report (consumes `docs/pdf-page-map.json` for page numbers).
4. **`npm run apply:metadata`** — pdf-lib reads the merged PDF, writes metadata fields from `config/pdf-metadata.json`, and saves the file in-place.
5. **`npm run apply:bookmarks`** — pdfcpu writes the sidebar bookmark/outline tree into the PDF.
6. **`npm run release:embed`** — embeds invisible attribution text on every page.
7. **`npm run release:manifest`** — writes release manifest + checksum.
8. **`npm run release:validate`** and **`npm run release:verify`** — validates release integrity and metadata presence.

The legacy combined export-only command remains available:

```
npm run export:full
```

For full publishing/release safety defaults, use `npm run export`.

---

## Metadata configuration

**File:** `config/pdf-metadata.json`

All PDF metadata is controlled from this file. Do not hard-code metadata values in scripts.

### Supported fields

#### `book` block — editorial/bibliographic data

| Field | Used by | Notes |
|---|---|---|
| `book.title` | Documentation only | Canonical book title |
| `book.subtitle` | Documentation only | Subtitle |
| `book.author` | — | Canonical author name (not written as `pdf.author` separately) |
| `book.publisher` | Documentation only | Leave blank if not set |
| `book.copyright` | Documentation only | Copyright notice |
| `book.edition` | Documentation only | e.g. `"First Edition"` |
| `book.version` | Documentation only | Semantic version string |
| `book.language` | Stored only | Written to config; **not written to PDF** (see Limitations) |

#### `pdf` block — PDF Info dictionary fields

| Field | Written to PDF | Notes |
|---|---|---|
| `pdf.title` | ✓ | Shown in PDF viewer title bar when `displayTitle: true` |
| `pdf.author` | ✓ | Shown in PDF viewer File → Properties |
| `pdf.subject` | ✓ | Free-text description field |
| `pdf.keywords` | ✓ | Array of strings; stored as comma-separated string in PDF |
| `pdf.creator` | ✓ | Application that created the source (leave blank if unset) |
| `pdf.producer` | ✓ | Application that produced the PDF (leave blank if unset) |
| `pdf.displayTitle` | ✓ | Sets ViewerPreferences `DisplayDocTitle`; shows `pdf.title` in title bar |

#### `profiles` block — per-release overrides

Profiles override `pdf.title`, `pdf.subject`, and `pdf.keywords` for a specific release type. `pdf.author`, `pdf.creator`, and `pdf.producer` are always taken from the base `pdf` block.

Currently defined profiles: `print`, `digital`.

Activate a profile with:
```
npm run apply:metadata:print
npm run apply:metadata:digital
node scripts/apply-pdf-metadata.js --profile=<name>
```

#### `build` block — pipeline behaviour

| Field | Default | Effect |
|---|---|---|
| `build.applyMetadata` | `true` | Set to `false` to skip the metadata step entirely |
| `build.verifyAfterWrite` | `true` | Read the PDF back and confirm fields were written |
| `build.preserveOriginalExport` | `true` | Copies `book.pdf` to `book.orig.pdf` before in-place edit |
| `build.applyBookmarks` | `true` | Set to `false` to skip the pdfcpu bookmark step |

---

## How to edit metadata safely

1. Open `config/pdf-metadata.json` in a text editor.
2. Edit the desired fields. Do not change the key names.
3. Run `npm run apply:metadata` to apply changes to the existing exported PDF, or `npm run export:full` to re-export and apply.
4. Check the verification output in the terminal and review `docs/pdf-build-summary.md`.

**Do not** edit author, copyright, or publisher fields unless authorized to do so.

---

## How to run export with metadata

### Standard (full pipeline)
```
npx http-server -p 5500   # or your preferred local server
npm run export:full
```

### Export only (no metadata)
```
npm run export:pdf
```

### Apply metadata to an already-exported PDF
```
npm run apply:metadata
```

### Apply a specific profile
```
npm run apply:metadata:print
npm run apply:metadata:digital
```

### Custom input/output paths
```
node scripts/apply-pdf-metadata.js --input=exports/book.pdf --output=exports/book-digital.pdf --profile=digital
```

---

## Verification

After `apply:metadata` runs, it reads the PDF back via pdf-lib and checks four fields: `title`, `author`, `subject`, `keywords`. Results are printed to the terminal and written to `docs/pdf-build-summary.md`.

**Manual check:** Open the final PDF in a PDF viewer and check File → Properties (or Document Properties). Verify that title, author, subject, and keywords are populated correctly.

---

## Dependencies

| Tool | Required | Status | Install |
|---|---|---|---|
| `pdf-lib` | Yes | Listed in `package.json` — run `npm install` | — |
| Node.js v18+ | Yes | Already required by Playwright | — |
| Ghostscript (`gs`) | Optional | **Installed** | `sudo apt install ghostscript` or [ghostscript.com](https://www.ghostscript.com/) |
| pdfcpu | For bookmarks | Not installed | See [pdf-bookmarks.md](pdf-bookmarks.md) |
| ExifTool | Not used | Not installed | Not required by current pipeline |

No new dependencies are introduced by the metadata step. pdf-lib is already present.

---

## Limitations

### Language field not written to PDF

`book.language` is stored in the config but pdf-lib v1.x does not expose a language setter. PDF language is part of the document catalog (`/Lang` key) and XMP metadata, neither of which is accessible via pdf-lib's public API without low-level manipulation. The field is preserved in config for future tooling.

**If language metadata is required:** Use ExifTool after the pdf-lib step:
```
exiftool -Language=en-US exports/book.pdf
```
ExifTool is not currently installed. Install with `sudo apt install libimage-exiftool-perl`.

### PDF bookmarks / outline navigation

pdf-lib does not support writing PDF outline trees (bookmarks). Bookmarks are implemented via `pdfcpu` as a separate post-processing step. See [pdf-bookmarks.md](pdf-bookmarks.md) for setup and usage.

### Ghostscript strips internal links

Ghostscript is **installed** on this system. With `"optimize": true` in `scripts/export-pdf.config.json` (the current default), Ghostscript is used for the PDF merge and **all internal link annotations and any applied bookmarks are stripped**. Set `"optimize": false` for a digital distribution PDF that preserves navigation. See [pdf-navigation.md](pdf-navigation.md).

### in-place edit after Ghostscript merge

If the pipeline runs Ghostscript merge (`mergeWithGhostscript`), the output file is already the result of `gs -sDEVICE=pdfwrite`. Applying pdf-lib metadata on top of a Ghostscript-produced PDF works correctly; pdf-lib loads the file and rewrites it.

---

## File reference

| File | Purpose |
|---|---|
| `config/pdf-metadata.json` | All metadata values and build options |
| `scripts/apply-pdf-metadata.js` | Metadata application script |
| `scripts/export-pdf.js` | Chromium PDF export and chunk merge |
| `scripts/export-pdf.config.json` | Export settings (URL, output path, optimization) |
| `scripts/generate-page-map.js` | Playwright page map generator (page numbers for bookmarks) |
| `scripts/apply-pdf-bookmarks.js` | pdfcpu bookmark application script |
| `docs/pdf-build-summary.md` | Auto-generated after each `apply:metadata` / `apply:bookmarks` run |
| `docs/pdf-page-map.json` | Machine-readable page map (generated by `generate:page-map`) |
| `docs/pdf-page-map.md` | Human-readable page map table |
| `exports/book.pdf` | Final output (default path) |
| `exports/book.orig.pdf` | Original pre-metadata backup (if `preserveOriginalExport: true`) |
