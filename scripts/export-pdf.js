const { chromium } = require("playwright");
const { PDFDocument } = require("pdf-lib");
const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const CONFIG_FILE = path.join(__dirname, "export-pdf.config.json");

function loadConfig() {
  let fileConfig = {};
  if (fs.existsSync(CONFIG_FILE)) {
    try {
      fileConfig = JSON.parse(fs.readFileSync(CONFIG_FILE, "utf8"));
    } catch (err) {
      console.warn(`Warning: Could not parse config file (${CONFIG_FILE}): ${err.message}`);
    }
  }
  return fileConfig;
}

const fileConfig = loadConfig();

function cfg(envKey, configKey, defaultValue, transform) {
  const envVal = process.env[envKey];
  if (envVal !== undefined) return transform ? transform(envVal) : envVal;
  if (fileConfig[configKey] !== undefined && fileConfig[configKey] !== null) {
    return transform ? transform(String(fileConfig[configKey])) : fileConfig[configKey];
  }
  return defaultValue;
}

const PDF_URL = cfg("PDF_URL", "url", "http://localhost:5500");
const OUTPUT_DIR = path.join(process.cwd(), cfg("PDF_OUTPUT_DIR", "outputDir", "exports"));
const CHUNK_SIZE = cfg("PDF_CHUNK_SIZE", "chunkSize", 5, Number);
const MAX_STABILIZE_CHECKS = cfg("PDF_MAX_STABILIZE_CHECKS", "maxStabilizeChecks", 120, Number);
const STABILIZE_INTERVAL_MS = cfg("PDF_STABILIZE_INTERVAL_MS", "stabilizeIntervalMs", 2000, Number);
const REQUIRED_STABLE_CHECKS = cfg("PDF_REQUIRED_STABLE_CHECKS", "requiredStableChecks", 4, Number);
const MAX_PAGES = cfg("PDF_MAX_PAGES", "maxPages", null, (v) => (v === "null" || v === "" ? null : Number(v)));
const DELETE_CHUNKS = cfg("PDF_DELETE_CHUNKS", "deleteChunks", true, (v) => v !== "false" && v !== "0");
const OPTIMIZE = cfg("PDF_OPTIMIZE", "optimize", true, (v) => v !== "false" && v !== "0");
const OPTIMIZE_QUALITY = cfg("PDF_OPTIMIZE_QUALITY", "optimizeQuality", 85, Number);
const OUTPUT_FILE_NAME = cfg("PDF_OUTPUT_FILE", "outputFile", MAX_PAGES ? `book-pages-1-${MAX_PAGES}.pdf` : "book.pdf");
const OUTPUT_FILE = path.join(OUTPUT_DIR, OUTPUT_FILE_NAME);

function optimizePdf(inputFile, quality) {
  const tempFile = inputFile.replace(/\.pdf$/i, ".optimizing.pdf");

  const gsArgs = [
    "-dBATCH",
    "-dNOPAUSE",
    "-dQUIET",
    "-sDEVICE=pdfwrite",
    "-dCompatibilityLevel=1.5",
    `-dJPEGQ=${quality}`,
    "-dColorImageDownsampleType=/Bicubic",
    "-dColorImageResolution=150",
    "-dGrayImageDownsampleType=/Bicubic",
    "-dGrayImageResolution=150",
    "-dMonoImageDownsampleType=/Bicubic",
    "-dMonoImageResolution=150",
    `-sOutputFile=${tempFile}`,
    inputFile,
  ];

  const result = spawnSync("gs", gsArgs, { stdio: "pipe" });

  if (result.error) {
    if (result.error.code === "ENOENT") {
      console.warn("Ghostscript (gs) not found — skipping PDF optimization.");
      console.warn("Install Ghostscript to enable optimization: https://www.ghostscript.com/");
    } else {
      console.warn(`PDF optimization failed: ${result.error.message}`);
    }
    return false;
  }

  if (result.status !== 0) {
    const stderr = result.stderr ? result.stderr.toString().trim() : "";
    console.warn(`Ghostscript exited with code ${result.status}${stderr ? `: ${stderr}` : ""}`);
    try { fs.unlinkSync(tempFile); } catch (cleanupErr) {
      console.warn(`Could not remove temp file: ${tempFile}: ${cleanupErr.message}`);
    }
    return false;
  }

  const originalSize = fs.statSync(inputFile).size;
  const optimizedSize = fs.statSync(tempFile).size;

  fs.renameSync(tempFile, inputFile);

  const saved = (((originalSize - optimizedSize) / originalSize) * 100).toFixed(1);
  console.log(
    `Optimized: ${(originalSize / 1024 / 1024).toFixed(2)} MB → ${(optimizedSize / 1024 / 1024).toFixed(2)} MB (${saved}% reduction)`
  );
  return true;
}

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
  console.log(`Opening: ${PDF_URL}`);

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

  await page.goto(PDF_URL, {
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

  await browser.close();

  console.log("Merging chunked PDFs...");
  await mergePdfParts(partFiles, OUTPUT_FILE);

  if (DELETE_CHUNKS) {
    partFiles.forEach((file) => {
      try {
        fs.unlinkSync(file);
      } catch (err) {
        console.warn(`Could not remove chunk file: ${file}`);
      }
    });
  }

  if (OPTIMIZE) {
    console.log(`Optimizing PDF at ${OPTIMIZE_QUALITY}% quality...`);
    optimizePdf(OUTPUT_FILE, OPTIMIZE_QUALITY);
  }

  console.log(`Done: ${OUTPUT_FILE}`);
})().catch((err) => {
  console.error("PDF export failed:");
  console.error(err);
  process.exit(1);
});