# PDF Build Summary

Generated: 2026-06-21 19:56:44 UTC

## Export

| Field | Value |
|---|---|
| Input PDF | `exports/backcountry-cookbook-page-turn-2-20.pdf` |
| Output PDF | `exports/backcountry-cookbook-page-turn-2-20.pdf` |
| File size | 118.59 MB |
| Page count | — (check export log) |
| Profile | `digital` |
| Original preserved | `exports/backcountry-cookbook-page-turn-2-20.orig.pdf` |

## Metadata Written (verified by read-back)

| Field | Value |
|---|---|
| `title` | Ultimate Guide To Backcountry Cooking - Digital PDF Edition |
| `author` | Bryan G. Hickman |
| `subject` | Digital PDF edition of the Ultimate Guide To Backcountry Cooking with trail recipes and backcountry cooking references. |
| `keywords` | home dehydration backcountry cooking backpacking cookbook backpacking meals trail meals campfire cooking outdoor cooking hiking recipes ultralight backpacking food dehydrated meals cold soak recipes stoveless backpacking meals camp cooking one pot camping meals backpacking food thru hiking meals camping cookbook trail recipes fuel efficient cooking dutch oven camping survival cooking hiking meal prep lightweight camping food |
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
