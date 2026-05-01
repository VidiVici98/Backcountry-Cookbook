# PDF Internal Navigation

## Concepts: three distinct navigation features

| Feature | What it is | How it is set up |
|---|---|---|
| **Internal links** | Clickable `<a href="#id">` links rendered on pages (TOC, cross-references) | Emitted by the renderer; preserved by Chromium `page.pdf()` |
| **Sidebar bookmarks / outline** | Navigation tree in the PDF viewer sidebar panel | Applied post-export via `pdfcpu` using a generated page map |
| **PDF metadata** | Title, author, subject, keywords in File → Properties | Applied post-export via `scripts/apply-pdf-metadata.js` |

These three are independent. Internal links work without bookmarks. Bookmarks work without changing internal links. Metadata is separate from both.

---

## Internal links

### How they work

The renderer stamps every major book page with a stable HTML `id` attribute (see [content-identifiers.md](content-identifiers.md)). The Table of Contents entries are rendered as `<a href="#id">` anchor links pointing to those ids.

When Chromium (Playwright) exports the page to PDF via `page.pdf()`, it preserves `<a href="#fragment">` links as clickable PDF internal links — provided the target `id` exists in the same rendered document at the time of export.

Verified: Playwright `page.pdf()` with `preferCSSPageSize: true` preserves internal anchor links when not subsequently re-processed by Ghostscript.

### What is clickable in the exported PDF

- **TOC section headers** (chapter names) — link to the chapter cover/divider page
- **TOC content entries** (article titles) — link to the first page of that content

Links use `class="toc-anchor"` inside the existing `.toc-section-label` and `.toc-link` elements. Visual appearance is unchanged (inherits color and text-decoration from parent).

### What is NOT linked in the TOC

- Recipes are excluded from the TOC listing (pre-existing behaviour), so they have no TOC links. Recipe pages still receive stable ids (`recipe--<slug>`) and appear in the PDF sidebar bookmarks.
- The Reference Guide entry does not appear in the TOC listing. Its page has `id="reference"`.
- Field Guide (continuation) pages are excluded from the TOC. They have ids of the form `recipe--<slug>--field-guide`.

---

## Internal link status

Ghostscript (`gs`) is **installed** on this system. With `"optimize": true` in `scripts/export-pdf.config.json` (the current default), Ghostscript is used for the PDF merge and **all internal link annotations are stripped**.

To preserve internal links, set `"optimize": false` in `scripts/export-pdf.config.json` before exporting. This uses pdf-lib for the merge, which preserves `<a href="#id">` links.

See the Ghostscript warning in Limitations below.

---

## PDF sidebar bookmarks / outline navigation

PDF bookmarks (the sidebar navigation panel in PDF viewers) are separate from clickable in-page links. They require writing a PDF outline tree to the document catalog. Bookmarks are implemented via `pdfcpu`.

See [pdf-bookmarks.md](pdf-bookmarks.md) for full details on generating and applying bookmarks.

**Quick reference:**

```
npm run generate:page-map   # Render the book and extract page numbers
npm run apply:bookmarks     # Apply sidebar bookmarks to exports/book.pdf
```

---

## Limitations

### Ghostscript strips internal links

If the export pipeline runs Ghostscript (`gs`) for optimization (`"optimize": true` in `scripts/export-pdf.config.json`), **all PDF internal link annotations are stripped**. Ghostscript's `pdfwrite` device does not preserve annotation data from input PDFs by default.

**Ghostscript IS installed** on this system. The current default config has `optimize: true`, which means internal links are stripped unless you override this.

**Workaround options:**

1. Set `"optimize": false` in `scripts/export-pdf.config.json` to use pdf-lib merge only. Internal links will be preserved; file size will be larger.
2. Add `-dPreserveAnnots=true` to the Ghostscript args in `mergeWithGhostscript()` in `scripts/export-pdf.js`. This flag is supported in Ghostscript 9.55+ but may not work for all annotation types.
3. Maintain separate exports: Ghostscript-optimized PDF for print (no navigation), pdf-lib PDF for digital distribution (with navigation and bookmarks).

### Multi-page content items

Content pages that overflow to multiple rendered `.page` elements link to the **first page only** (the one with the base id). Pages 2, 3, etc. have ids like `content--preface--p2` but are not individually linked from the TOC. They do not appear as separate bookmark entries.

### Section-level (block-level) links

Individual `section` and `subsection` blocks support `"id"` fields in JSON for intra-page anchoring. These ids are present in the DOM but are not currently linked from the TOC or any auto-generated index. They are available for manual cross-reference links if added to content JSON in the future.

---

## Testing internal links

1. Set `"optimize": false` in `scripts/export-pdf.config.json`
2. Start a local server: `npx http-server -p 5500`
3. Open `http://localhost:5500` in a browser
4. Open browser DevTools console — check for `[IDs] Duplicate` warnings
5. Click a TOC link — it should scroll to the correct page section
6. Run `npm run export:pdf` then `npm run apply:metadata`
7. Open `exports/book.pdf` in Firefox PDF viewer or Adobe Acrobat
8. Click a TOC entry — it should jump to the correct page

---

## Configuration reference

| Config key | File | Effect on navigation |
|---|---|---|
| `optimize` | `scripts/export-pdf.config.json` | `false` = links preserved; `true` = links stripped by Ghostscript |
| `outputFile` | `scripts/export-pdf.config.json` | Final PDF output path |
| `build.applyMetadata` | `config/pdf-metadata.json` | `false` = skip metadata step |
| `build.verifyAfterWrite` | `config/pdf-metadata.json` | `false` = skip post-write verification |
| `build.applyBookmarks` | `config/pdf-metadata.json` | `false` = skip bookmark step |

No changes to the export command are needed for internal links. Anchors are emitted by the renderer automatically.
