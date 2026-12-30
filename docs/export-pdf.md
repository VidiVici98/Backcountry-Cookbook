# `scripts/export-pdf.js` — Export Script Reference

Generates a print-ready PDF of the full book by launching a headless Chromium browser, rendering the book with print media styles, exporting pages in chunks, merging them into a single file, and optionally optimizing (compressing) the result with Ghostscript.

---

## Usage

```bash
npm run export
```

Canonical full publishing pipeline (safe defaults):

- export all rendered pages in sequential chunks, then merge and optimize once
- page map generation
- index generation
- metadata embedding
- bookmark injection
- attribution embedding
- release manifest + checksum generation
- release validation + metadata verification

For raw PDF-only export (without post-processing), use:

```bash
npm run export:pdf
```

Or directly:

```bash
node scripts/export-pdf.js
```

---

## Configuration

Options are resolved in the following priority order (highest to lowest):

1. **Environment variables** — override everything
2. **`config/export-pdf.config.json`** — project-level defaults
3. **Built-in defaults** — fallback values

### Config file

Edit `config/export-pdf.config.json` to set project-level defaults:

```json
{
  "url": "http://localhost:5500",
  "outputDir": "exports",
  "outputFile": "book.pdf",
  "renderMode": "standard",
  "chunkSize": 10,
  "maxPages": null,
  "maxStabilizeChecks": 120,
  "stabilizeIntervalMs": 2000,
  "requiredStableChecks": 4,
  "deleteChunks": true,
  "optimize": true,
  "optimizeQuality": 85,
  "bakedArt": false,
  "bakeDpi": 300,
  "bakeFormat": "jpeg",
  "bakeQuality": 94,
  "bakeDir": "exports/baked-art"
}
```

---

## Options Reference

| Config key             | Environment variable            | Default          | Description                                                                                     |
|------------------------|---------------------------------|------------------|-------------------------------------------------------------------------------------------------|
| `url`                  | `PDF_URL`                       | `http://localhost:5500` | URL of the running book server to capture                                              |
| `outputDir`            | `PDF_OUTPUT_DIR`                | `exports`        | Directory where the final PDF (and temporary chunks) are written                                |
| `outputFile`           | `PDF_OUTPUT_FILE`               | `book.pdf`       | Filename for the final merged PDF                                                               |
| `renderMode`           | `PDF_RENDER_MODE`               | `standard`       | `standard` keeps decorative page backgrounds; `kdp` suppresses CSS image-backed artwork, contour overlays, and page-number halos while retaining foreground images |
| `chunkSize`            | `PDF_CHUNK_SIZE`                | `10`             | Number of pages per sequential Chromium chunk. Smaller values use less memory; larger values are faster |
| `maxPages`             | `PDF_MAX_PAGES`                 | *(all pages)*    | Cap the export at the first N pages. Useful for proofing. When set, `outputFile` defaults to `book-pages-1-N.pdf` |
| `maxStabilizeChecks`   | `PDF_MAX_STABILIZE_CHECKS`      | `120`            | Maximum number of polling attempts when waiting for the page count to stabilize                 |
| `stabilizeIntervalMs`  | `PDF_STABILIZE_INTERVAL_MS`     | `2000`           | Milliseconds between each page-count stability check                                            |
| `requiredStableChecks` | `PDF_REQUIRED_STABLE_CHECKS`    | `4`              | Consecutive identical page counts required before export begins                                 |
| `deleteChunks`         | `PDF_DELETE_CHUNKS`             | `true`           | Delete intermediate chunk PDFs after merging. Set to `false` to keep them for debugging         |
| `optimize`             | `PDF_OPTIMIZE`                  | `true`           | Merge and optimize chunks with Ghostscript in one pass. Requires Ghostscript to be installed    |
| `optimizeQuality`      | `PDF_OPTIMIZE_QUALITY`          | `85`             | JPEG compression quality (1–100) used during optimization. Lower values produce smaller files   |
| `optimizeImageResolutionDpi` | `PDF_OPTIMIZE_IMAGE_RESOLUTION_DPI` | `300` | Maximum image resolution used by Ghostscript optimization; images above this are downsampled |
| `bakedArt`             | `BAKED_ART`                     | `false`          | Enable two-pass baked-art mode (opaque baked plate + live text in final PDF)                    |
| `bakeDpi`              | `BAKE_DPI`                      | `300`            | Raster bake DPI used to capture each page art plate                                              |
| `bakeFormat`           | `BAKE_FORMAT`                   | `png`            | Plate format (`png`, `jpeg`/`jpg`)                                                               |
| `bakeQuality`          | `BAKE_QUALITY`                  | `94`             | JPEG baked-art quality (1–100). Only used when `bakeFormat` is `jpeg`                           |
| `bakeDir`              | `BAKE_DIR`                      | `exports/baked-art` | Directory for per-page baked art plates                                                      |

---

## Examples

### Export the full book (default settings)

```bash
npm run export
```

The configured page range defaults to the full rendered book (`startPage: 1`,
`endPage: null`). The exporter determines the total page count at runtime,
creates numbered chunks of `chunkSize` pages, and merges them automatically;
no per-chunk config edits or manual PDF merge are needed. Chunks are retained
until the final PDF passes its page-count check, then removed when
`deleteChunks` is enabled.

### Profile-specific release export

```bash
npm run export -- --profile=print
```

The render appearance is configured separately from the release profile in
`config/export-pdf.config.json`. Set `renderMode` to `kdp` for a clean manuscript,
or `standard` to retain the decorative page backgrounds. The equivalent
environment override for a direct PDF export is `PDF_RENDER_MODE=kdp`.
The KDP render mode also suppresses CSS shadows, filters, backdrop effects, and
blend modes within book pages. With baked-art enabled, page artwork and
transparency are composited onto opaque JPEG plates while text remains live.

### Override exported pages for a proof run

```bash
npm run export -- --pages=1-20
```

### Fast proof run (skips optimize + baked-art)

```bash
npm run export -- --fast
```

### Validation pass only (no export/build stages)

```bash
npm run export -- --validate-only --profile=digital
```

### Export with a custom server URL

```bash
PDF_URL=http://localhost:8080 npm run export:pdf
```

### Export only the first 20 pages (proofing)

```bash
PDF_MAX_PAGES=20 npm run export:pdf
```

### Export without optimization

```bash
PDF_OPTIMIZE=false npm run export:pdf
```

### Export with higher quality (less compression)

```bash
PDF_OPTIMIZE_QUALITY=95 npm run export:pdf
```

### Keep chunk files for debugging

```bash
PDF_DELETE_CHUNKS=false npm run export:pdf
```

### Export with larger chunks (faster on capable machines)

```bash
PDF_CHUNK_SIZE=10 npm run export:pdf
```

### Export with baked-art mode enabled (env)

```bash
BAKED_ART=1 BAKE_DPI=300 BAKE_FORMAT=jpeg BAKE_QUALITY=94 npm run export:pdf
```

### Export with baked-art mode enabled (CLI flags)

```bash
node scripts/export-pdf.js --baked-art --bake-dpi=300 --bake-format=jpeg --bake-quality=94 --bake-dir=exports/baked-art
```

---

## Remote Execution (GitHub Actions)

The repository includes a [`export-pdf` workflow](../.github/workflows/export-pdf.yml) that runs the full export pipeline on a GitHub-hosted runner.

### Triggering the workflow

1. Go to **Actions → Export PDF** in the GitHub repository
2. Click **Run workflow**
3. Fill in the optional inputs:

| Input              | Description                                                   | Default |
|--------------------|---------------------------------------------------------------|---------|
| `max_pages`        | Limit export to first N pages (blank = full book)             | *(full book)* |
| `optimize_quality` | JPEG quality for Ghostscript optimization (1–100)             | `85`    |
| `commit_pdf`       | Commit the exported PDF back to the repository (`true/false`) | `false` |

### Workflow steps

1. Checks out the repository
2. Installs Node.js dependencies and Playwright Chromium
3. Installs Ghostscript for PDF optimization
4. Starts `http-server` to serve the book locally on port 5500
5. Runs `npm run export:pdf` with the specified options
6. Uploads `exports/book*.pdf` as a downloadable artifact (retained 30 days)
7. Optionally commits the PDF back to the branch

### Downloading the artifact

After the workflow completes, go to the **Summary** tab of the workflow run and download the `backcountry-cookbook-pdf` artifact.

---

## Output

| File                                | Description                                             |
|-------------------------------------|---------------------------------------------------------|
| `exports/book.pdf`                  | Final merged (and optionally optimized) PDF             |
| `exports/book-pages-1-N.pdf`        | Final PDF when `maxPages` / `PDF_MAX_PAGES` is set      |
| `exports/book.part-NNN-NNN.pdf`     | Intermediate chunk files (deleted by default)           |

---

## Requirements

### Fresh machine setup

Install the locked Node.js dependencies (including `pdf-lib`, Playwright, and
`http-server`) and Playwright's Chromium browser:

```bash
npm ci
npx playwright install chromium
```

On Linux, if Playwright reports missing system libraries, install Chromium's
OS-level dependencies as well:

```bash
npx playwright install --with-deps chromium
```

Then run the full pipeline:

```bash
npm run export
```

The pipeline starts its own HTTP server when `startOwnServer` is enabled in
`config/export-pdf.config.json`. If disabled, start a server at `PDF_URL`
yourself.

| Tool | Required for | Installation |
|------|--------------|--------------|
| Node.js ≥ 18 and npm | All exports | [nodejs.org](https://nodejs.org) |
| npm packages (`pdf-lib`, Playwright, `http-server`) | PDF rendering, merging, metadata, and the pipeline's local server | `npm ci` |
| Playwright Chromium | All exports | `npx playwright install chromium` |
| Ghostscript (`gs`) | PDF optimization (enabled by default) | `brew install ghostscript` / `sudo apt-get install ghostscript` / [ghostscript.com](https://www.ghostscript.com) |
| pdfcpu CLI | PDF bookmarks when enabled (used by the default digital profile) | Install a platform binary from the [pdfcpu releases](https://github.com/pdfcpu/pdfcpu/releases/latest); place it on `PATH`, in `scripts/pdfcpu`, or in `~/go/bin/pdfcpu` |

> **Note:** If Ghostscript is not installed and `optimize` is `true`, the script logs a warning and skips optimization rather than failing.
> The export pipeline can also skip bookmarks if pdfcpu is unavailable; install it for a complete digital-profile export.

---

## Optimization Details

Optimization uses Ghostscript's `pdfwrite` device. When `optimize` is enabled, Ghostscript handles both **merging and optimization in a single pass**, which is highly memory-efficient (no multi-GB in-memory buffers). When Ghostscript is not installed, `pdf-lib` performs the merge and the optimization step is skipped with a warning.

Settings applied during optimization:

- **JPEG quality:** Controlled by `optimizeQuality` (default `85`)
- **Color, gray, and mono image resolution:** Controlled by `optimizeImageResolutionDpi` (default `300 DPI`, Bicubic downsampling)
- **PDF compatibility level:** 1.5

The script reports the before/after file size and percentage reduction after optimization completes.

> For print production work, consider increasing `optimizeQuality` to `95` or higher, and adjusting image resolution requirements if your printer requires 300 DPI.
