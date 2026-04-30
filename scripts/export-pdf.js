const { chromium } = crequire("playwright");
const { PDFDocument } = require("pdf-lib");
const fs = require("fs");
const path = require("path");

const URL = process.env.PDF_URL || "http://localhost:5500";
const OUTPUT_DIR = path.join(process.cwd(), "exports");
const OUTPUT_FILE = path.join(OUTPUT_DIR, process.env.PDF_MAX_PAGES ? `book-pages-1-${process.env.PDF_MAX_PAGES}.pdf` : "book.pdf");
const CHUNK_SIZE = Number(process.env.PDF_CHUNK_SIZE || 5);
const MAX_STABILIZE_CHECKS = Number(process.env.PDF_MAX_STABILIZE_CHECKS || 120);
const STABILIZE_INTERVAL_MS = Number(process.env.PDF_STABILIZE_INTERVAL_MS || 2000);
const REQUIRED_STABLE_CHECKS = Number(process.env.PDF_REQUIRED_STABLE_CHECKS || 4);
const MAX_PAGES = process.env.PDF_MAX_PAGES ? Number(process.env.PDF_MAX_PAGES) : null;

async function waitForPageAssets(page) {
  await page.evaluate(async () => {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }

    const images = Array.from(document.images || []);
    await Promise.all(
      images.map((img) => {
        if (img.complete) return Promise.resolve();
        return new Promise((resolve) => {
          img.onload = resolve;
          img.onerror = resolve;
        });
      })
    );
  });
}

async function waitForStablePageCount(page) {
  let previous = -1;
  let stableChecks = 0;

  for (let i = 0; i < MAX_STABILIZE_CHECKS; i += 1) {
    const count = await page.evaluate(
      () => document.querySelectorAll("section.page").length
    );

    if (count > 0 && count === previous) {
      stableChecks += 1;
      if (stableChecks >= REQUIRED_STABLE_CHECKS) return count;
    } else {
      stableChecks = 0;
      previous = count;
    }

    await page.waitForTimeout(STABILIZE_INTERVAL_MS);
  }

  return await page.evaluate(() => document.querySelectorAll("section.page").length);
}

async function mergePdfParts(partFiles, outputFile) {
  const mergedPdf = await PDFDocument.create();

  for (const file of partFiles) {
    const bytes = fs.readFileSync(file);
    const partPdf = await PDFDocument.load(bytes);
    const pageIndices = partPdf.getPageIndices();
    const copiedPages = await mergedPdf.copyPages(partPdf, pageIndices);
    copiedPages.forEach((p) => mergedPdf.addPage(p));
  }

  const mergedBytes = await mergedPdf.save();
  fs.writeFileSync(outputFile, mergedBytes);
}

(async () => {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  console.log(`Opening: ${URL}`);

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({
    viewport: { width: 1200, height: 1600 },
  });

  page.on("console", (msg) => {
    console.log(`[browser:${msg.type()}] ${msg.text()}`);
  });

  page.on("pageerror", (err) => {
    console.error("[page error]", err);
  });

  await page.goto(URL, {
    waitUntil: "domcontentloaded",
    timeout: 180000,
  });

  await page.emulateMedia({ media: "print" });
  await waitForPageAssets(page);

  const totalPages = await waitForStablePageCount(page);
  if (!totalPages) {
    throw new Error("No printable pages were rendered.");
  }

  const exportPages = MAX_PAGES ? Math.min(totalPages, MAX_PAGES) : totalPages;
  console.log(`Rendered pages: ${totalPages}`);
  if (MAX_PAGES) console.log(`Limiting export to first ${exportPages} pages.`);
  console.log(`Exporting in chunks of ${CHUNK_SIZE} pages...`);

  const partFiles = [];
  for (let start = 1; start <= exportPages; start += CHUNK_SIZE) {
    const end = Math.min(start + CHUNK_SIZE - 1, exportPages);
    const partFile = path.join(
      OUTPUT_DIR,
      `book.part-${String(start).padStart(3, "0")}-${String(end).padStart(3, "0")}.pdf`
    );
    console.log(`Exporting pages ${start}-${end}...`);
    await page.pdf({
      path: partFile,
      printBackground: true,
      preferCSSPageSize: true,
      pageRanges: `${start}-${end}`,
      timeout: 0,
    });
    partFiles.push(partFile);
  }

  console.log("Merging chunked PDFs...");
  await mergePdfParts(partFiles, OUTPUT_FILE);

  partFiles.forEach((file) => {
    try {
      fs.unlinkSync(file);
    } catch (err) {
      console.warn(`Could not remove temp file: ${file}`);
    }
  });

  await browser.close();
  console.log(`Done: ${OUTPUT_FILE}`);
})().catch((err) => {
  console.error("PDF export failed:");
  console.error(err);
  process.exit(1);
});