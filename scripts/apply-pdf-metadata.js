/**
 * apply-pdf-metadata.js
 *
 * Post-export step: reads config/pdf-metadata.json, applies PDF metadata
 * (title, author, subject, keywords, creator, producer) to the exported PDF
 * using pdf-lib, optionally preserves the original, verifies the written
 * fields, and writes a build summary report to docs/pdf-build-summary.md.
 *
 * Usage:
 *   node scripts/apply-pdf-metadata.js [options]
 *
 * Options:
 *   --profile=<name>     Apply a named profile from config.profiles (e.g. print, digital)
 *   --input=<path>       Override input PDF path (default: exports/ per export config)
 *   --output=<path>      Override output PDF path (default: same as input, in-place)
 *
 * Requirements:
 *   pdf-lib (already listed in package.json devDependencies)
 *
 * No external tools (ExifTool, Ghostscript, pdfcpu) are required.
 */

const { PDFDocument } = require("pdf-lib");
const fs = require("fs");
const path = require("path");

// ---------------------------------------------------------------------------
// Config paths
// ---------------------------------------------------------------------------
const METADATA_CONFIG_FILE = path.join(process.cwd(), "config", "pdf-metadata.json");
const EXPORT_CONFIG_FILE = path.join(__dirname, "..", "config", "export-pdf.config.json");

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function loadJSON(filePath, label) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`${label} not found: ${filePath}`);
  }
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (err) {
    throw new Error(`Could not parse ${label}: ${err.message}`);
  }
}

/**
 * Merge base pdf config with an optional named profile.
 * Profile fields override base fields where present and non-empty.
 * Falls back to book.title / book.author when the pdf block has blank values.
 */
function resolveMetadata(config, profile) {
  const base = config.pdf || {};
  const book  = config.book || {};
  const profileData =
    profile && config.profiles && config.profiles[profile]
      ? config.profiles[profile]
      : {};

  // Keywords: prefer profile array, fall back to base array
  const keywords =
    (profileData.keywords && profileData.keywords.length > 0)
      ? profileData.keywords
      : (base.keywords || []);

  return {
    // Profile title → pdf.title → book.title (never silently blank if book has a title)
    title:        profileData.title   || base.title   || book.title   || "",
    // pdf.author → book.author (author is never taken from profile)
    author:       base.author                          || book.author  || "",
    // Profile subject → pdf.subject (no book-level fallback for subject)
    subject:      profileData.subject || base.subject  || "",
    keywords,
    creator:      base.creator                         || "",
    producer:     base.producer                        || "",
    displayTitle: base.displayTitle !== undefined ? !!base.displayTitle : true,
    language:     book.language                        || "",
  };
}

// Write a Buffer/Uint8Array in chunks to avoid the 2 GB writeFileSync limit
function writeLargeFile(filePath, bytes) {
  const WRITE_CHUNK = 256 * 1024 * 1024; // 256 MB
  const fd = fs.openSync(filePath, "w");
  try {
    for (let i = 0; i < bytes.length; i += WRITE_CHUNK) {
      fs.writeSync(fd, bytes, i, Math.min(WRITE_CHUNK, bytes.length - i));
    }
  } finally {
    fs.closeSync(fd);
  }
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
(async () => {
  // --- Parse CLI args ---
  const args = process.argv.slice(2);
  const profileArg = args.find((a) => a.startsWith("--profile="));
  const profile = profileArg ? profileArg.split("=")[1] : null;
  const inputArg  = args.find((a) => a.startsWith("--input="));
  const outputArg = args.find((a) => a.startsWith("--output="));

  // --- Load configs ---
  const metaConfig   = loadJSON(METADATA_CONFIG_FILE, "PDF metadata config (config/pdf-metadata.json)");
  const exportConfig = (() => {
    try { return JSON.parse(fs.readFileSync(EXPORT_CONFIG_FILE, "utf8")); } catch { return {}; }
  })();

  const buildOptions     = metaConfig.build || {};
  const applyMetadata    = buildOptions.applyMetadata    !== false;
  const verifyAfterWrite = buildOptions.verifyAfterWrite !== false;
  const preserveOriginal = buildOptions.preserveOriginalExport !== false;

  if (!applyMetadata) {
    console.log("Metadata application is disabled in config (build.applyMetadata = false). Exiting.");
    process.exit(0);
  }

  // --- Resolve PDF path ---
  const outputDir      = path.join(process.cwd(), exportConfig.outputDir || "exports");
  const outputFileName = exportConfig.outputFile || "book.pdf";
  const defaultPdfPath = path.join(outputDir, outputFileName);

  const inputFile  = inputArg  ? path.resolve(inputArg.split("=")[1])  : defaultPdfPath;
  const outputFile = outputArg ? path.resolve(outputArg.split("=")[1]) : inputFile;

  if (!fs.existsSync(inputFile)) {
    console.error(`Input PDF not found: ${inputFile}`);
    console.error("Run 'npm run export:pdf' first to generate the PDF, then run this script.");
    process.exit(1);
  }

  // --- Resolve metadata (with optional profile override) ---
  const metadata = resolveMetadata(metaConfig, profile);
  if (profile) console.log(`Profile: ${profile}`);
  console.log(`Title: ${metadata.title || "(blank)"}`);
  console.log(`Author: ${metadata.author || "(blank)"}`);

  // --- Preserve original if output == input ---
  let origPath = null;
  if (preserveOriginal && path.resolve(outputFile) === path.resolve(inputFile)) {
    origPath = inputFile.replace(/\.pdf$/i, ".orig.pdf");
    fs.copyFileSync(inputFile, origPath);
    console.log(`Original preserved: ${path.relative(process.cwd(), origPath)}`);
  }

  // --- Load, modify, save PDF ---
  console.log(`Reading: ${path.relative(process.cwd(), inputFile)}`);
  const pdfBytes = fs.readFileSync(inputFile);
  const pdfDoc   = await PDFDocument.load(pdfBytes);

  // Apply non-blank fields only
  if (metadata.title)   pdfDoc.setTitle(metadata.title, { showInWindowTitleBar: metadata.displayTitle });
  if (metadata.author)  pdfDoc.setAuthor(metadata.author);
  if (metadata.subject) pdfDoc.setSubject(metadata.subject);
  if (metadata.keywords.length > 0) pdfDoc.setKeywords(metadata.keywords);
  if (metadata.creator) pdfDoc.setCreator(metadata.creator);
  if (metadata.producer) pdfDoc.setProducer(metadata.producer);
  pdfDoc.setModificationDate(new Date());

  // Note: pdf-lib does not expose a language setter.
  // Language is stored in XMP metadata (not the PDF Info dictionary) and
  // requires low-level manipulation not supported by pdf-lib v1.x.
  // See docs/pdf-export-settings.md for details.

  const modifiedBytes = await pdfDoc.save();
  writeLargeFile(outputFile, modifiedBytes);

  const finalSize = fs.statSync(outputFile).size;
  console.log(
    `Written: ${path.relative(process.cwd(), outputFile)} (${(finalSize / 1024 / 1024).toFixed(2)} MB)`
  );

  // --- Verify ---
  let verifyResult = null;
  let verifyStatus = "skipped";
  if (verifyAfterWrite) {
    const verifyBytes = fs.readFileSync(outputFile);
    const verifyDoc   = await PDFDocument.load(verifyBytes);

    verifyResult = {
      title:    verifyDoc.getTitle()    || "",
      author:   verifyDoc.getAuthor()   || "",
      subject:  verifyDoc.getSubject()  || "",
      keywords: verifyDoc.getKeywords() || "",
      creator:  verifyDoc.getCreator()  || "",
      producer: verifyDoc.getProducer() || "",
    };

    const checks = [
      ["title",    metadata.title],
      ["author",   metadata.author],
      ["subject",  metadata.subject],
      ["keywords", metadata.keywords.join(", ")],
    ];

    console.log("\nMetadata verification:");
    let allOk = true;
    for (const [field, expected] of checks) {
      const got = verifyResult[field] || "";
      const ok  = !expected || got.length > 0;
      console.log(`  ${ok ? "✓" : "✗"} ${field}: ${got || "(blank)"}`);
      if (!ok) allOk = false;
    }
    verifyStatus = allOk ? "pass" : "fail — some fields missing";
    console.log(allOk ? "Verification passed.\n" : "Verification: some fields blank.\n");
  }

  // --- Build summary report ---
  const docsDir = path.join(process.cwd(), "docs");
  fs.mkdirSync(docsDir, { recursive: true });
  const reportPath = path.join(docsDir, "pdf-build-summary.md");

  const now        = new Date().toISOString().replace("T", " ").slice(0, 19) + " UTC";
  const profileNote = profile ? `\`${profile}\`` : "_none (base metadata)_";
  const origNote   = origPath
    ? `\`${path.relative(process.cwd(), origPath)}\``
    : "No (output path differs from input)";

  const metaRows = verifyResult
    ? Object.entries(verifyResult)
        .map(([k, v]) => `| \`${k}\` | ${v || "_(blank)_"} |`)
        .join("\n")
    : "_Verification skipped (build.verifyAfterWrite = false)._";

  const report = `# PDF Build Summary

Generated: ${now}

## Export

| Field | Value |
|---|---|
| Input PDF | \`${path.relative(process.cwd(), inputFile)}\` |
| Output PDF | \`${path.relative(process.cwd(), outputFile)}\` |
| File size | ${(finalSize / 1024 / 1024).toFixed(2)} MB |
| Page count | — (check export log) |
| Profile | ${profileNote} |
| Original preserved | ${origNote} |

## Metadata Written (verified by read-back)

| Field | Value |
|---|---|
${metaRows}

Verification status: **${verifyStatus}**

> Note: \`language\` is not settable via pdf-lib v1.x (requires XMP manipulation). Field is stored in config but not written to PDF. See \`docs/pdf-export-settings.md\`.

## Internal Links

Chromium \`page.pdf()\` preserves \`<a href="#id">\` anchor links as PDF GoTo actions.
pdf-lib merge (the current default when Ghostscript is absent) also preserves these links.

If Ghostscript was used for optimization (\`optimize: true\` and \`gs\` is installed), links will be stripped.
Check \`config/export-pdf.config.json\` and the export log for which merge path was used.

See \`docs/pdf-navigation.md\` for the full internal-link and anchor analysis.

## PDF Bookmarks / Outline Navigation

**Not implemented in this release.**

- pdf-lib does not support writing PDF outline trees.
- Ghostscript is not installed on this system.
- pdfcpu is not installed on this system.

Bookmarks require a post-processing tool with outline support. See \`docs/pdf-navigation.md\` for the recommended path.

## Manual Checks Required Before Release

- [ ] Open final PDF in Firefox PDF viewer or Adobe Acrobat
- [ ] Verify TOC links jump to correct pages (internal link test)
- [ ] Check metadata via File → Properties / Document Properties dialog in viewer
- [ ] Confirm title bar shows correct title (if \`displayTitle: true\`)
- [ ] Confirm page count matches expected book length
- [ ] Confirm no \`.orig.pdf\` files are left in exports/ before distribution
`;

  fs.writeFileSync(reportPath, report, "utf8");
  console.log(`Build summary: ${path.relative(process.cwd(), reportPath)}`);
})().catch((err) => {
  console.error("Metadata application failed:");
  console.error(err.message || err);
  process.exit(1);
});
