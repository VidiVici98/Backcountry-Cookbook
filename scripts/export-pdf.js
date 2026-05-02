const { chromium } = require("playwright");
const { PDFDocument } = require("pdf-lib");
const { spawnSync, spawn } = require("child_process");
const http = require("http");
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
// When true (default), generate the PDF in a single page.pdf() call with no
// pageRanges — Chromium renders all print pages at once.  This avoids the
// incremental state build-up that causes "Printing failed" crashes in chunked
// mode at higher page numbers.  Set to false to use the legacy chunked path.
const SINGLE_PASS = cfg("PDF_SINGLE_PASS", "singlePass", true, (v) => v !== "false" && v !== "0");
// When true, the export script starts its own http-server process (no live reload)
// instead of depending on whatever is running at PDF_URL (e.g. VS Code Live Server).
// VS Code Live Server injects a live-reload script that can reload the page mid-export
// when chunk PDFs are written to disk, causing the render to restart and breaking chunked export.
const START_OWN_SERVER = cfg("PDF_START_OWN_SERVER", "startOwnServer", true, (v) => v !== "false" && v !== "0");
const EXPORT_SERVER_PORT = cfg("PDF_EXPORT_SERVER_PORT", "exportServerPort", 5501, Number);
const EXPORT_URL = START_OWN_SERVER ? `http://localhost:${EXPORT_SERVER_PORT}` : PDF_URL;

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

// Wait for app.js to set window.bookRenderComplete = true, then wait for all
// dynamically added images to finish loading (or error).  Falls back to the
// legacy stable-count poll if the signal is never set (e.g. old cached build).
async function waitForRenderComplete(page) {
  console.log("Waiting for render to complete (window.bookRenderComplete)...");

  try {
    await page.waitForFunction(() => window.bookRenderComplete === true, {
      timeout: 90000,
      polling: 500,
    });
  } catch (err) {
    const val = await page.evaluate(() => window.bookRenderComplete);
    console.warn(`Render-complete signal timed out (bookRenderComplete=${val}) — falling back to stable page-count poll.`);
    // Wait for assets and return stable count (same post-processing as success path below).
    await waitForPageAssets(page);
    const fbCount = await waitForStablePageCount(page);
    const fbDiag = await page.evaluate(() => window.bookDiagnostics || null);
    if (fbDiag) {
      console.log(`[browser:render] DOM pages: ${fbDiag.totalDomPages}, files loaded: ${fbDiag.filesLoaded ? fbDiag.filesLoaded.length : '?'}, failed: ${fbDiag.filesFailed ? fbDiag.filesFailed.length : '?'}`);
      if (fbDiag.filesFailed && fbDiag.filesFailed.length > 0)
        console.error("[browser:render] Failed files:", fbDiag.filesFailed);
    }
    return fbCount;
  }

  // Wait for any images that were added dynamically during render.
  await page.evaluate(async () => {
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

  const count = await page.evaluate(
    () => document.querySelectorAll("section.page").length
  );

  // Surface render diagnostics from the browser to the Node console.
  const diag = await page.evaluate(() => window.bookDiagnostics || null);
  if (diag) {
    console.log(`[browser:render] DOM pages: ${diag.totalDomPages}, files loaded: ${diag.filesLoaded.length}, failed: ${diag.filesFailed.length}`);
    if (diag.filesFailed.length > 0)
      console.error("[browser:render] Failed files:", diag.filesFailed);
    if (diag.entriesSkipped.length > 0)
      console.warn("[browser:render] Skipped entries:", JSON.stringify(diag.entriesSkipped));
    if (diag.duplicateIds.length > 0)
      console.warn("[browser:render] Duplicate IDs:", JSON.stringify(diag.duplicateIds));
    if (diag.missingFields.length > 0)
      console.warn("[browser:render] Blocks with missing fields:", JSON.stringify(diag.missingFields));
    if (diag.unsupportedBlockTypes.length > 0)
      console.warn("[browser:render] Unsupported block types:", JSON.stringify(diag.unsupportedBlockTypes));
  }

  return count;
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

// Poll until a local HTTP server on `port` responds to a HEAD /, or timeout.
function waitForServer(port, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const deadline = Date.now() + timeoutMs;
    function tryOnce() {
      const req = http.request(
        { hostname: "localhost", port, path: "/", method: "HEAD", timeout: 500 },
        () => resolve()
      );
      req.on("error", () => {
        if (Date.now() < deadline) setTimeout(tryOnce, 250);
        else reject(new Error(`Server on port ${port} did not start within ${timeoutMs}ms`));
      });
      req.on("timeout", () => {
        req.destroy();
        if (Date.now() < deadline) setTimeout(tryOnce, 250);
        else reject(new Error(`Server on port ${port} timed out`));
      });
      req.end();
    }
    tryOnce();
  });
}

// Start project's own http-server (no live reload) and return the child process.
function startExportServer(port) {
  const bin = path.join(__dirname, "..", "node_modules", ".bin", "http-server");
  const root = path.join(__dirname, "..");
  const proc = spawn(bin, [root, "-p", String(port), "--silent", "--no-cache"], {
    stdio: "pipe",
    detached: false,
  });
  proc.stderr.on("data", () => {}); // suppress
  proc.on("error", (err) => {
    console.error(`[export-server] Failed to start: ${err.message}`);
  });
  return proc;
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

(async () => {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  // Start a private HTTP server with no live reload so VS Code Live Server
  // cannot inject a reload script that restarts the render mid-export.
  let ownServerProc = null;
  if (START_OWN_SERVER) {
    console.log(`Starting export server on port ${EXPORT_SERVER_PORT}...`);
    ownServerProc = startExportServer(EXPORT_SERVER_PORT);
    await waitForServer(EXPORT_SERVER_PORT);
    console.log(`Export server ready.`);
  }

  console.log(`Opening: ${EXPORT_URL}`);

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

  const partFiles = [];
  try {
    await page.goto(EXPORT_URL, {
      waitUntil: "domcontentloaded",
      timeout: 180000,
    });

    // emulateMedia must be set before the render begins — switching print CSS
    // on a fully-rendered 250-page document causes a layout thrash that crashes
    // the PDF engine.  Call it immediately after goto, before waitForRenderComplete.
    await page.emulateMedia({ media: "print" });

    const totalPages = await waitForRenderComplete(page);
    if (!totalPages) {
      throw new Error("No printable pages were rendered.");
    }

    const exportPages = MAX_PAGES ? Math.min(totalPages, MAX_PAGES) : totalPages;
    console.log(`Rendered pages (DOM): ${totalPages}`);
    if (MAX_PAGES) console.log(`Limiting export to first ${exportPages} pages.`);
    console.log(`Exporting in chunks of ${CHUNK_SIZE} pages...`);
    console.log(`Note: DOM page count includes hidden elements (e.g. display:none chapter dividers).`);
    console.log(`      Chromium PDF page count may differ; chunk errors are handled gracefully.`);

    if (SINGLE_PASS) {
      // Generate the full PDF in one shot — no page ranges, no chunking.
      // This avoids the incremental state that can cause "Printing failed" crashes.
      const rangeArg = MAX_PAGES ? `1-${exportPages}` : undefined;
      console.log(`Exporting all pages in single pass${rangeArg ? ` (range: ${rangeArg})` : ""}...`);
      await page.pdf({
        path: OUTPUT_FILE,
        printBackground: true,
        preferCSSPageSize: true,
        ...(rangeArg ? { pageRanges: rangeArg } : {}),
        timeout: 0,
      });
      console.log(`Single-pass export complete.`);
      // Skip the merge step — file is already written directly to OUTPUT_FILE.
    } else {
      // Legacy chunked export path.
      let actualLastPage = exportPages;
      let firstChunkDone = false;
      for (let start = 1; start <= actualLastPage; start += CHUNK_SIZE) {
        let end = Math.min(start + CHUNK_SIZE - 1, actualLastPage);
        const partFile = path.join(
          OUTPUT_DIR,
          `book.part-${String(start).padStart(3, "0")}-${String(end).padStart(3, "0")}.pdf`
        );

        let exported = false;
        while (!exported && end >= start) {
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
            if (!firstChunkDone) {
              firstChunkDone = true;
              if (end < Math.min(start + CHUNK_SIZE - 1, exportPages)) {
                console.log(`PDF page count (Chromium): up to page ${end} visible.`);
              }
            }
          } catch (err) {
            if (err.message && err.message.includes("Page range exceeds page count")) {
              console.warn(`Page range ${start}-${end} out of bounds — reducing end to ${end - 1}`);
              end -= 1;
            } else if (err.message && (err.message.includes("Printing failed") || err.message.includes("Target crashed") || err.message.includes("crashed"))) {
              // Chromium PDF engine error — try a smaller range.
              // If already a single page, skip it and move on.
              if (end > start) {
                console.warn(`PDF engine error for pages ${start}-${end} — halving range to ${start}-${Math.floor((start + end) / 2)}`);
                end = Math.floor((start + end) / 2);
              } else {
                console.error(`Page ${start} failed to print (PDF engine error) — skipping page ${start}.`);
                exported = "skipped";
              }
            } else {
              throw err;
            }
          }
        }

        if (exported === "skipped") {
          // Single page crashed — skip it, continue from start+1.
        } else if (!exported) {
          console.warn(`Page ${start} is beyond print range — stopping export at page ${start - 1}.`);
          actualLastPage = start - 1;
          break;
        } else {
          partFiles.push(partFile);
        }
      }
    }
  } finally {
    await browser.close();
    if (ownServerProc) {
      ownServerProc.kill();
      ownServerProc = null;
    }
  }

  if (!SINGLE_PASS && partFiles.length === 0) {
    throw new Error("No pages were exported.");
  }

  if (SINGLE_PASS) {
    // Single-pass: file already written; optionally optimize in place.
    if (OPTIMIZE) {
      console.log(`Optimizing PDF at ${OPTIMIZE_QUALITY}% quality...`);
      const optimized = optimizePdfInPlace(OUTPUT_FILE, OPTIMIZE_QUALITY);
      if (optimized) {
        const finalSize = fs.statSync(OUTPUT_FILE).size;
        console.log(`Final PDF: ${(finalSize / 1024 / 1024).toFixed(2)} MB`);
      }
    } else {
      const finalSize = fs.statSync(OUTPUT_FILE).size;
      console.log(`Final PDF: ${(finalSize / 1024 / 1024).toFixed(2)} MB`);
    }
  } else {
    // Chunked path: merge chunks.
    console.log(`Merging ${partFiles.length} chunk(s)...`);
    let mergedViaGs = false;
    if (OPTIMIZE) {
      console.log(`Merging and optimizing with Ghostscript at ${OPTIMIZE_QUALITY}% quality...`);
      mergedViaGs = mergeWithGhostscript(partFiles, OUTPUT_FILE, true, OPTIMIZE_QUALITY);
      if (!mergedViaGs) {
        console.warn("Ghostscript not found — falling back to pdf-lib for merge.");
        console.warn("Install Ghostscript to enable optimization: https://www.ghostscript.com/");
      }
    }

    if (!mergedViaGs) {
      await mergePdfParts(partFiles, OUTPUT_FILE);
      if (OPTIMIZE) {
        console.log(`Optimizing PDF at ${OPTIMIZE_QUALITY}% quality...`);
        optimizePdfInPlace(OUTPUT_FILE, OPTIMIZE_QUALITY);
      }
    }

    if (DELETE_CHUNKS) {
      partFiles.forEach((file) => {
        try {
          fs.unlinkSync(file);
        } catch (err) {
          console.warn(`Could not remove chunk file: ${file}`);
        }
      });
    }

    if (mergedViaGs) {
      const finalSize = fs.statSync(OUTPUT_FILE).size;
      console.log(`Final PDF: ${(finalSize / 1024 / 1024).toFixed(2)} MB`);
    }
  }

  console.log(`Done: ${OUTPUT_FILE}`);
})().catch((err) => {
  console.error("PDF export failed:");
  console.error(err);
  process.exit(1);
});