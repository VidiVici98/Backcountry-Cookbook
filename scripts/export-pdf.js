const { chromium } = require("playwright");
const { PDFDocument } = require("pdf-lib");
const { spawnSync, spawn } = require("child_process");
const fs = require("fs");
const path = require("path");

const CONFIG_FILE = path.join(__dirname, "..", "config", "export-pdf.config.json");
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
const rawOutputDir = cfg("PDF_OUTPUT_DIR", "outputDir", "exports");
const OUTPUT_DIR = path.isAbsolute(rawOutputDir)
  ? rawOutputDir
  : path.join(process.cwd(), rawOutputDir);
const CHUNK_SIZE = cfg("PDF_CHUNK_SIZE", "chunkSize", 5, Number);
const MAX_STABILIZE_CHECKS = cfg("PDF_MAX_STABILIZE_CHECKS", "maxStabilizeChecks", 120, Number);
const STABILIZE_INTERVAL_MS = cfg("PDF_STABILIZE_INTERVAL_MS", "stabilizeIntervalMs", 2000, Number);
const REQUIRED_STABLE_CHECKS = cfg("PDF_REQUIRED_STABLE_CHECKS", "requiredStableChecks", 4, Number);
const MAX_PAGES = cfg("PDF_MAX_PAGES", "maxPages", null, (v) => (v === "null" || v === "" ? null : Number(v)));
const START_PAGE = cfg("PDF_START_PAGE", "startPage", 1, Number);
const END_PAGE = cfg("PDF_END_PAGE", "endPage", null, (v) => (v === "null" || v === "" ? null : Number(v)));
const DELETE_CHUNKS = cfg("PDF_DELETE_CHUNKS", "deleteChunks", true, (v) => v !== "false" && v !== "0");
const OPTIMIZE = cfg("PDF_OPTIMIZE", "optimize", true, (v) => v !== "false" && v !== "0");
const OPTIMIZE_QUALITY = cfg("PDF_OPTIMIZE_QUALITY", "optimizeQuality", 85, Number);
const OUTPUT_FILE_NAME = cfg("PDF_OUTPUT_FILE", "outputFile", MAX_PAGES ? `book-pages-1-${MAX_PAGES}.pdf` : "book.pdf");
const OUTPUT_FILE = path.join(OUTPUT_DIR, OUTPUT_FILE_NAME);
const START_OWN_SERVER = cfg("PDF_START_OWN_SERVER", "startOwnServer", false, (v) => v !== "false" && v !== "0");
const EXPORT_SERVER_PORT = cfg("PDF_EXPORT_SERVER_PORT", "exportServerPort", 5501, Number);

function gsImageArgs(quality) {
  return [
    `-dJPEGQ=${quality}`,
    "-dColorImageDownsampleType=/Bicubic",
    "-dColorImageResolution=150",
    "-dGrayImageDownsampleType=/Bicubic",
    "-dGrayImageResolution=150",
    "-dMonoImageDownsampleType=/Bicubic",
    "-dMonoImageResolution=150",
  ];
}

function mergeWithGhostscript(partFiles, outputFile, optimize, quality) {
  const gsArgs = [
    "-dBATCH",
    "-dNOPAUSE",
    "-dQUIET",
    "-sDEVICE=pdfwrite",
    "-dCompatibilityLevel=1.5",
  ];
  if (optimize) gsArgs.push(...gsImageArgs(quality));
  gsArgs.push(`-sOutputFile=${outputFile}`, ...partFiles);

  const result = spawnSync("gs", gsArgs, { stdio: "pipe" });

  if (result.error) {
    if (result.error.code === "ENOENT") return false;
    throw new Error(`Ghostscript error: ${result.error.message}`);
  }
  if (result.status !== 0) {
    const stderr = result.stderr ? result.stderr.toString().trim() : "";
    throw new Error(`Ghostscript failed (exit ${result.status})${stderr ? `: ${stderr}` : ""}`);
  }
  return true;
}

function optimizePdfInPlace(inputFile, quality) {
  const tempFile = inputFile.replace(/\.pdf$/i, ".optimizing.pdf");

  const gsArgs = [
    "-dBATCH",
    "-dNOPAUSE",
    "-dQUIET",
    "-sDEVICE=pdfwrite",
    "-dCompatibilityLevel=1.5",
    ...gsImageArgs(quality),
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
    const count = await page.evaluate(() =>
      Array.from(document.querySelectorAll("section.page")).filter(
        (p) => getComputedStyle(p).display !== "none"
      ).length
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

  return await page.evaluate(() =>
    Array.from(document.querySelectorAll("section.page")).filter(
      (p) => getComputedStyle(p).display !== "none"
    ).length
  );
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

  // Write in chunks to support merged files larger than the 2 GB writeFileSync limit
  const WRITE_CHUNK = 256 * 1024 * 1024; // 256 MB
  const fd = fs.openSync(outputFile, "w");
  try {
    for (let i = 0; i < mergedBytes.length; i += WRITE_CHUNK) {
      fs.writeSync(fd, mergedBytes, i, Math.min(WRITE_CHUNK, mergedBytes.length - i));
    }
  } finally {
    fs.closeSync(fd);
  }
}
async function getPdfPageCount(file) {
  const bytes = fs.readFileSync(file);
  const pdf = await PDFDocument.load(bytes);
  return pdf.getPageCount();
}

async function appendPdfToMerged(chunkFile, outputFile) {
  if (!fs.existsSync(outputFile)) {
    fs.copyFileSync(chunkFile, outputFile);
    return;
  }

  const mergedPdf = await PDFDocument.create();

  for (const file of [outputFile, chunkFile]) {
    const bytes = fs.readFileSync(file);
    const pdf = await PDFDocument.load(bytes);
    const copiedPages = await mergedPdf.copyPages(pdf, pdf.getPageIndices());
    copiedPages.forEach((p) => mergedPdf.addPage(p));
  }

  const tempOutput = outputFile.replace(/\.pdf$/i, ".merging.pdf");
  const mergedBytes = await mergedPdf.save();
  fs.writeFileSync(tempOutput, mergedBytes);
  fs.renameSync(tempOutput, outputFile);
}

function removeFileIfExists(file) {
  try {
    if (fs.existsSync(file)) fs.unlinkSync(file);
  } catch (err) {
    console.warn(`Could not remove file: ${file}: ${err.message}`);
  }
}

function emptyLinuxTrash() {
  const trashDir = path.join(process.env.HOME || "", ".local", "share", "Trash");

  for (const subdir of ["files", "info"]) {
    const dir = path.join(trashDir, subdir);
    if (!fs.existsSync(dir)) continue;

    for (const item of fs.readdirSync(dir)) {
      fs.rmSync(path.join(dir, item), { recursive: true, force: true });
    }
  }
}
function formatDuration(ms) {
  const totalSeconds = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return minutes ? `${minutes}m ${seconds}s` : `${seconds}s`;
}

function getChunkCount(startPage, endPage, chunkSize) {
  return Math.ceil((endPage - startPage + 1) / chunkSize);
}

(async () => {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  // Start a private HTTP server to avoid VS Code Live Server interference.
  // Live Server reloads the page whenever files change in the project directory
  // (including when PDF chunks are written to exports/), which interrupts
  // Playwright's page.pdf() calls mid-export causing "Printing failed" errors.
  let ownServerProcess = null;
  let effectiveUrl = PDF_URL;
  if (START_OWN_SERVER) {
    const httpServerBin = path.join(process.cwd(), "node_modules", ".bin", "http-server");
    ownServerProcess = spawn(httpServerBin, [".", "-p", String(EXPORT_SERVER_PORT), "--silent", "-c-1"], {
      cwd: process.cwd(),
      stdio: "ignore",
      detached: false,
    });
    effectiveUrl = `http://localhost:${EXPORT_SERVER_PORT}`;
    // Give the server a moment to bind its port before navigating
    await new Promise((resolve) => setTimeout(resolve, 1500));
    console.log(`Started own HTTP server on port ${EXPORT_SERVER_PORT}`);
  }

  let browser = null;
  const partFiles = [];
  let actualLastPage = 0;

  try {
  console.log(`Opening: ${effectiveUrl}`);

  browser = await chromium.launch({
    headless: true,
    args: [
      // In Linux containers (e.g. Crostini), /dev/shm is limited to ~64 MB.
      // Chromium uses shared memory heavily during PDF rendering; without this
      // flag the renderer process crashes immediately ("Target crashed").
      "--disable-dev-shm-usage",
      "--no-sandbox",
    ],
  });
  const page = await browser.newPage({
    viewport: { width: 1200, height: 1600 },
  });

  page.on("console", (msg) => {
    console.log(`[browser:${msg.type()}] ${msg.text()}`);
  });

  page.on("pageerror", (err) => {
    console.error("[page error]", err);
  });

  await page.goto(effectiveUrl, {
    waitUntil: "domcontentloaded",
    timeout: 180000,
  });

  await page.emulateMedia({ media: "print" });
  await waitForPageAssets(page);

  const totalPages = await waitForStablePageCount(page);
  if (!totalPages) {
    throw new Error("No printable pages were rendered.");
  }

const computedEnd = END_PAGE ? Math.min(END_PAGE, totalPages) : totalPages;
const computedStart = Math.max(1, START_PAGE);

const exportPages = MAX_PAGES
  ? Math.min(computedEnd, MAX_PAGES)
  : computedEnd;

console.log(`Rendered pages (visible): ${totalPages}`);
console.log(`Exporting pages ${computedStart}–${exportPages} in chunks of ${CHUNK_SIZE}...`);

actualLastPage = exportPages;
removeFileIfExists(OUTPUT_FILE);
removeFileIfExists(OUTPUT_FILE.replace(/\.pdf$/i, ".merging.pdf"));

let expectedMergedPages = 0;
const totalChunks = getChunkCount(computedStart, actualLastPage, CHUNK_SIZE);
let completedChunks = 0;
let totalChunkTimeMs = 0;

for (let start = computedStart; start <= actualLastPage; start += CHUNK_SIZE) {
  const chunkStartedAt = Date.now();
  let end = Math.min(start + CHUNK_SIZE - 1, actualLastPage);
    const partFile = path.join(
      OUTPUT_DIR,
      `book.part-${String(start).padStart(3, "0")}-${String(end).padStart(3, "0")}.pdf`
    );

    let exported = false;
    let singlePageFailed = false;
    while (!exported && !singlePageFailed && end >= start) {
      console.log(`Exporting pages ${start}-${end}...`);
      try {
        await page.pdf({
          path: partFile,
          printBackground: true,
          preferCSSPageSize: true,
          pageRanges: `${start}-${end}`,
          timeout: 0,
        });
        exported = true;
      } catch (err) {
        const msg = err.message || "";
        if (msg.includes("Page range exceeds page count")) {
          console.warn(`Page range ${start}-${end} out of bounds — reducing end to ${end - 1}`);
          end -= 1;
        } else if (msg.includes("Printing failed") || msg.includes("Protocol error")) {
          if (end === start) {
            console.warn(`Page ${start} failed to print (PDF engine error) — skipping page ${start}.`);
            singlePageFailed = true;
          } else {
            const mid = Math.floor((start + end) / 2);
            console.warn(`PDF engine error for pages ${start}-${end} — halving range to ${start}-${mid}`);
            end = mid;
          }
        } else {
          throw err;
        }
      }
    }

    if (!exported && !singlePageFailed) {
      console.warn(`Page ${start} is beyond print range — stopping export at page ${start - 1}.`);
      actualLastPage = start - 1;
      break;
    }
if (exported) {
  if (OPTIMIZE) {
    console.log(`Optimizing chunk ${start}-${end} at ${OPTIMIZE_QUALITY}% quality...`);
    optimizePdfInPlace(partFile, OPTIMIZE_QUALITY);
  }

  console.log(`Merging chunk ${start}-${end} into running PDF...`);
  await appendPdfToMerged(partFile, OUTPUT_FILE);

  expectedMergedPages += end - start + 1;
  const actualMergedPages = await getPdfPageCount(OUTPUT_FILE);

  if (actualMergedPages !== expectedMergedPages) {
    throw new Error(
      `Merged PDF page count mismatch. Expected ${expectedMergedPages}, got ${actualMergedPages}. Keeping chunk for debugging: ${partFile}`
    );
  }

  partFiles.push(partFile);

  if (DELETE_CHUNKS) {
    removeFileIfExists(partFile);
    emptyLinuxTrash();
    console.log(`Cleaned chunk ${start}-${end}. Merged pages so far: ${actualMergedPages}`);
  }
  completedChunks += 1;

const chunkTimeMs = Date.now() - chunkStartedAt;
totalChunkTimeMs += chunkTimeMs;

const averageChunkTimeMs = totalChunkTimeMs / completedChunks;
const chunksRemaining = totalChunks - completedChunks;
const estimatedRemainingMs = averageChunkTimeMs * chunksRemaining;

console.log(
  `Chunk ${completedChunks}/${totalChunks} finished in ${formatDuration(chunkTimeMs)}. ` +
  `Average: ${formatDuration(averageChunkTimeMs)}. ` +
  `Estimated remaining: ${formatDuration(estimatedRemainingMs)}.`
);
}
  }

} finally {
    if (browser) await browser.close().catch(() => {});
    if (ownServerProcess) {
      ownServerProcess.kill();
      ownServerProcess = null;
    }
  }

  if (partFiles.length === 0) {
    throw new Error("No pages were exported.");
  }
if (!fs.existsSync(OUTPUT_FILE)) {
  throw new Error("No merged PDF was created.");
}

const finalSize = fs.statSync(OUTPUT_FILE).size;
console.log(`Final PDF: ${(finalSize / 1024 / 1024).toFixed(2)} MB`);

  console.log(`Done: ${OUTPUT_FILE}`);
})().catch((err) => {
  console.error("PDF export failed:");
  console.error(err);
  process.exit(1);
});