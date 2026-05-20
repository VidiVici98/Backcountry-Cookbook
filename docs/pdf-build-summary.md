# PDF Build Summary

Generated: 2026-05-19 22:55:20 UTC

## Export

| Field | Value |
|---|---|
| Input PDF | `exports/book.pdf` |
| Output PDF | `exports/book.pdf` |
| File size | 3.82 MB |
| Page count | — (check export log) |
| Profile | _none (base metadata)_ |
| Original preserved | `exports/book.orig.pdf` |

## Metadata Written (verified by read-back)

| Field | Value |
|---|---|
| `title` | Ultimate Guide To Backcountry Cooking |
| `author` | Bryan G. Hickman |
| `subject` | Backpacking recipes, trail cooking methods, and backcountry food planning. |
| `keywords` | backpacking trail cooking camping recipes backcountry cooking dehydrated meals hiking food camp food outdoor cooking field cooking meal planning thru-hiking section hiking bushcraft food ultralight backpacking campfire cooking trail meals home dehydration complete guide |
| `creator` | Custom Typesetting & Rendering Engine |
| `producer` | pdf-lib (https://github.com/Hopding/pdf-lib) |

Verification status: **pass**

> Note: `language` is not settable via pdf-lib v1.x (requires XMP manipulation). Field is stored in config but not written to PDF. See `docs/pdf-export-settings.md`.

## Internal Links

Chromium `page.pdf()` preserves `<a href="#id">` anchor links as PDF GoTo actions.
pdf-lib merge (the current default when Ghostscript is absent) also preserves these links.

If Ghostscript was used for optimization (`optimize: true` and `gs` is installed), links will be stripped.
Check `config/export-pdf.config.json` and the export log for which merge path was used.

See `docs/pdf-navigation.md` for the full internal-link and anchor analysis.

## PDF Bookmarks / Outline Navigation

**Not implemented in this release.**

- pdf-lib does not support writing PDF outline trees.
- Ghostscript is not installed on this system.
- pdfcpu is not installed on this system.

Bookmarks require a post-processing tool with outline support. See `docs/pdf-navigation.md` for the recommended path.

## Manual Checks Required Before Release

- [ ] Open final PDF in Firefox PDF viewer or Adobe Acrobat
- [ ] Verify TOC links jump to correct pages (internal link test)
- [ ] Check metadata via File → Properties / Document Properties dialog in viewer
- [ ] Confirm title bar shows correct title (if `displayTitle: true`)
- [ ] Confirm page count matches expected book length
- [ ] Confirm no `.orig.pdf` files are left in exports/ before distribution
