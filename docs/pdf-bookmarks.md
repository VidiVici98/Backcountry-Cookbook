# PDF Sidebar Bookmarks

Reference for the PDF outline / sidebar navigation tree.

---

## What bookmarks are (and aren't)

**PDF sidebar bookmarks** (also called the outline or navigation tree) are the clickable entries that appear in the left-side panel of PDF viewers such as Acrobat, Evince, and Firefox. They let readers jump directly to chapters and pages without scrolling.

Bookmarks are **not** the same as:
- **Internal links** — clickable `<a href="#id">` links printed on the page (TOC entries, cross-references). See [pdf-navigation.md](pdf-navigation.md).
- **PDF metadata** — title, author, subject in File → Properties. See [pdf-export-settings.md](pdf-export-settings.md).

All three are independent and can be applied separately.

---

## How bookmarks are generated

Bookmarks require two things:
1. A mapping of book content titles to their final PDF page numbers.
2. A post-processing tool that can write an outline tree into the PDF.

### Step 1 — Generate the page map

`scripts/generate-page-map.js` launches Chromium via Playwright, renders the book, and queries the DOM for all `.page` elements in order. It cross-references each DOM page with the manifest (`data/index.json`) using the same `buildEntryPageId()` slug logic as `app.js`.

Output:
- `reports/pdf-page-map.json` — machine-readable; consumed by `apply-pdf-bookmarks.js`
- `reports/pdf-page-map.md` — human-readable table for review

Page numbers in the map reflect rendered DOM order, which matches PDF page order when no pages are skipped. If `maxPages` was used during export, the numbers for included pages are still accurate.

### Step 2 — Apply bookmarks

`scripts/apply-pdf-bookmarks.js` reads the page map, builds a bookmark tree, and invokes `pdfcpu bookmarks import` to write the outline to the PDF.

pdfcpu **preserves existing PDF link annotations** (GoTo actions). It does not strip internal links the way Ghostscript does.

---

## Bookmark structure

The generated outline follows the book's manifest structure:

| Level | Entry type | Notes |
|---|---|---|
| 1 | `chapter-cover` | "Backcountry Cookbook" (front cover) |
| 1 | `toc` | "Table of Contents" (first TOC page only) |
| 1 | `chapter-divider` | Chapter name (e.g., "Foundations") |
| 2 | `content` | Article pages under their chapter |
| 2 | `recipe` | Recipe pages under their chapter |
| 1 | `reference` | "Reference Guide" |

Chapter image cover pages (`cover` type) are **not** included as separate entries — the chapter-divider page serves as the navigation anchor for each chapter.

Field Guide continuation pages (`continuation` type) are excluded from bookmarks.

---

## How to run

### Prerequisites

1. A local server serving the book:
   ```
   npx http-server -p 5500
   ```

2. `pdfcpu` binary installed — see [Installing pdfcpu](#installing-pdfcpu).

3. An exported PDF at `exports/book.pdf`:
   ```
   npm run export:pdf
   ```

### Full pipeline with bookmarks

```
npx http-server -p 5500       # in a separate terminal
npm run export:pdf             # render and merge PDF
npm run generate:page-map      # extract page numbers (requires server)
npm run apply:metadata         # write PDF metadata
npm run apply:bookmarks        # write sidebar bookmarks via pdfcpu
```

Or run all post-export steps at once:
```
npm run export:full            # export:pdf + generate:page-map + apply:metadata + apply:bookmarks
```

### Apply bookmarks only (to an already-exported PDF)

```
npm run apply:bookmarks
```

### Preview the bookmarks JSON without applying

```
node scripts/apply-pdf-bookmarks.js --dry-run
```
The generated JSON is written to a temp file. The path is printed to the console.

### Custom input/output

```
node scripts/apply-pdf-bookmarks.js --input=exports/book.pdf --output=exports/book-nav.pdf
```

### Specify a pdfcpu binary path

```
node scripts/apply-pdf-bookmarks.js --pdfcpu=/usr/local/bin/pdfcpu
```

---

## Installing pdfcpu

pdfcpu is a Go-based CLI tool. No Go installation is required — download a pre-built binary.

### Option 1 — System PATH (recommended)

```
# Download Linux x86_64 binary
curl -L https://github.com/pdfcpu/pdfcpu/releases/latest/download/pdfcpu_0.12.0_Linux_x86_64.tar.xz \
  -o /tmp/pdfcpu.tar.xz
tar -xf /tmp/pdfcpu.tar.xz -C /tmp
sudo cp /tmp/pdfcpu_0.12.0_Linux_x86_64/pdfcpu /usr/local/bin/pdfcpu
pdfcpu version
```

### Option 2 — Local project binary

Place the `pdfcpu` binary at `scripts/pdfcpu`. The script checks this path first.

```
cp /path/to/pdfcpu scripts/pdfcpu
chmod +x scripts/pdfcpu
```

### Option 3 — project bin/ directory

Place the binary at `bin/pdfcpu`.

### macOS

Download the Darwin arm64 or x86_64 tarball from:
https://github.com/pdfcpu/pdfcpu/releases/latest

### Windows

Download the Windows zip from:
https://github.com/pdfcpu/pdfcpu/releases/latest

---

## Verify bookmarks

After applying, list the bookmarks:

```
pdfcpu bookmarks list exports/book.pdf
```

Or open the PDF in a viewer with a sidebar panel:
- **Evince** (Linux): View → Side Panel → Bookmarks
- **Firefox** (PDF viewer): sidebar button → Outline
- **Adobe Acrobat**: View → Navigation Panels → Bookmarks
- **macOS Preview**: View → Table of Contents

---

## Disabling bookmarks

Set `build.applyBookmarks` to `false` in `config/pdf-metadata.json`:

```json
"build": {
  "applyBookmarks": false
}
```

The `apply:bookmarks` script will exit cleanly with a message. The rest of the pipeline is unaffected.

---

## Configuration reference

| Config key | File | Effect |
|---|---|---|
| `build.applyBookmarks` | `config/pdf-metadata.json` | `false` = skip bookmark step |

No additional config keys are required. pdfcpu binary discovery uses PDFCPU_CANDIDATES in priority order (see script source).

---

## Limitations

### pdfcpu must be installed separately

pdfcpu is not a Node.js package and cannot be installed via `npm install`. A binary must be placed on PATH or at `scripts/pdfcpu`. The script exits with code 2 (not 1) when pdfcpu is not found, so the rest of the pipeline can continue gracefully.

### Page map must be regenerated after content changes

If the book is re-exported (new pages, reordered content, layout changes), the page map must be regenerated before applying bookmarks:

```
npm run generate:page-map
npm run apply:bookmarks
```

### Page map requires a running local server

`generate-page-map.js` uses Playwright and requires the same local server as the export. Start `npx http-server -p 5500` before running it.

### Bookmarks do not survive Ghostscript re-processing

If `pdfcpu bookmarks import` is run and then the PDF is later re-processed by Ghostscript (`gs -sDEVICE=pdfwrite`), both bookmarks and internal links will be stripped. Apply bookmarks **after** all Ghostscript processing is complete.

### Recommended pipeline order

For a digital-distribution PDF that preserves internal links and bookmarks:

1. Set `"optimize": false` in `scripts/export-pdf.config.json` (uses pdf-lib merge, not Ghostscript)
2. Export: `npm run export:pdf`
3. Generate page map: `npm run generate:page-map`
4. Apply metadata: `npm run apply:metadata`
5. Apply bookmarks: `npm run apply:bookmarks`

For a print-optimized PDF (Ghostscript merge, no navigation):

1. Keep `"optimize": true`
2. Export: `npm run export:pdf && npm run apply:metadata`
3. Skip `generate:page-map` and `apply:bookmarks`
