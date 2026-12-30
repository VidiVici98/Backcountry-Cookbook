const { chromium } = require("playwright");
const { PDFDocument, PDFName } = require("pdf-lib");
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

function parseCliOptions(argv) {
  const options = {
    bakedArt: undefined,
    bakeDpi: undefined,
    bakeFormat: undefined,
    bakeQuality: undefined,
    bakeDir: undefined,
  };

  const extractCliArgValue = (i, inlineValue) => {
    if (inlineValue !== undefined) return { value: inlineValue, nextIndex: i };
    if (i + 1 < argv.length && !argv[i + 1].startsWith("--")) {
      return { value: argv[i + 1], nextIndex: i + 1 };
    }
    return { value: undefined, nextIndex: i };
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--baked-art") {
      options.bakedArt = true;
      continue;
    }
    if (arg === "--no-baked-art") {
      options.bakedArt = false;
      continue;
    }

    if (arg.startsWith("--bake-dpi")) {
      const [, inline] = arg.split("=", 2);
      const { value, nextIndex } = extractCliArgValue(i, arg.includes("=") ? inline : undefined);
      i = nextIndex;
      if (value !== undefined) options.bakeDpi = Number(value);
      continue;
    }

    if (arg.startsWith("--bake-format")) {
      const [, inline] = arg.split("=", 2);
      const { value, nextIndex } = extractCliArgValue(i, arg.includes("=") ? inline : undefined);
      i = nextIndex;
      if (value !== undefined) options.bakeFormat = String(value);
      continue;
    }

    if (arg.startsWith("--bake-quality")) {
      const [, inline] = arg.split("=", 2);
      const { value, nextIndex } = extractCliArgValue(i, arg.includes("=") ? inline : undefined);
      i = nextIndex;
      if (value !== undefined) options.bakeQuality = Number(value);
      continue;
    }

    if (arg.startsWith("--bake-dir")) {
      const [, inline] = arg.split("=", 2);
      const { value, nextIndex } = extractCliArgValue(i, arg.includes("=") ? inline : undefined);
      i = nextIndex;
      if (value !== undefined) options.bakeDir = String(value);
    }
  }

  return options;
}

const cliOptions = parseCliOptions(process.argv.slice(2));

function cfg(envKey, configKey, defaultValue, transform) {
  const envVal = process.env[envKey];
  if (envVal !== undefined) return transform ? transform(envVal) : envVal;
  if (fileConfig[configKey] !== undefined && fileConfig[configKey] !== null) {
    return transform ? transform(String(fileConfig[configKey])) : fileConfig[configKey];
  }
  return defaultValue;
}

const CSS_PIXELS_PER_INCH = 96;

function toFinitePositiveNumber(value, label) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) {
    throw new Error(`${label} must be a positive number. Received: ${value}`);
  }
  return n;
}

function readInchSizeConfig(configValue, fallback, label) {
  if (!configValue || typeof configValue !== "object") {
    return { width: fallback.width, height: fallback.height };
  }
  const width = configValue.width ?? fallback.width;
  const height = configValue.height ?? fallback.height;
  return {
    width: toFinitePositiveNumber(width, `${label}.width`),
    height: toFinitePositiveNumber(height, `${label}.height`),
  };
}

function readBleedConfig(configValue) {
  if (!configValue || typeof configValue !== "object") {
    return { top: 0, right: 0, bottom: 0, left: 0 };
  }

  const all = configValue.all;
  const x = configValue.x;
  const y = configValue.y;

  const left = configValue.left ?? x ?? all ?? 0;
  const right = configValue.right ?? x ?? all ?? 0;
  const top = configValue.top ?? y ?? all ?? 0;
  const bottom = configValue.bottom ?? y ?? all ?? 0;

  const normalize = (raw, key) => {
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0) {
      throw new Error(`trimBleedIn.${key} must be a non-negative number. Received: ${raw}`);
    }
    return n;
  };

  return {
    top: normalize(top, "top"),
    right: normalize(right, "right"),
    bottom: normalize(bottom, "bottom"),
    left: normalize(left, "left"),
  };
}

function buildTrimScalePlan(layoutSizeIn, trimSizeIn, trimBleedIn, targetDpi) {
  const fitScale = Math.min(
    trimSizeIn.width / layoutSizeIn.width,
    trimSizeIn.height / layoutSizeIn.height
  );

  // Fill model: scale up until trim is fully covered, then crop overflow evenly.
  const trimScale = Math.max(
    trimSizeIn.width / layoutSizeIn.width,
    trimSizeIn.height / layoutSizeIn.height
  );

  const scaledContentIn = {
    width: layoutSizeIn.width * trimScale,
    height: layoutSizeIn.height * trimScale,
  };

  const padWithinTrimIn = {
    x: (trimSizeIn.width - scaledContentIn.width) / 2,
    y: (trimSizeIn.height - scaledContentIn.height) / 2,
  };

  // Negative pad means intentional center-crop overflow in fill mode.
  // Chromium PDF margins must be non-negative, so split crop from printable pad.
  const cropWithinTrimIn = {
    x: Math.max(0, -padWithinTrimIn.x),
    y: Math.max(0, -padWithinTrimIn.y),
  };

  const printablePadWithinTrimIn = {
    x: Math.max(0, padWithinTrimIn.x),
    y: Math.max(0, padWithinTrimIn.y),
  };

  const paperSizeIn = {
    width: trimSizeIn.width + trimBleedIn.left + trimBleedIn.right,
    height: trimSizeIn.height + trimBleedIn.top + trimBleedIn.bottom,
  };

  const contentOffsetIn = {
    x: trimBleedIn.left + padWithinTrimIn.x,
    y: trimBleedIn.top + padWithinTrimIn.y,
  };

  const contentMarginsIn = {
    top: trimBleedIn.top + printablePadWithinTrimIn.y,
    right: trimBleedIn.right + printablePadWithinTrimIn.x,
    bottom: trimBleedIn.bottom + printablePadWithinTrimIn.y,
    left: trimBleedIn.left + printablePadWithinTrimIn.x,
  };

  return {
    fitScale,
    trimScale,
    printScaleFromFit: fitScale > 0 ? trimScale / fitScale : 1,
    paperSizeIn,
    scaledContentIn,
    cropWithinTrimIn,
    contentOffsetIn,
    contentMarginsIn,
    targetDpi,
    platePixelSize: {
      width: Math.max(1, Math.round(scaledContentIn.width * targetDpi)),
      height: Math.max(1, Math.round(scaledContentIn.height * targetDpi)),
    },
    trimPixelSize: {
      width: Math.max(1, Math.round(trimSizeIn.width * targetDpi)),
      height: Math.max(1, Math.round(trimSizeIn.height * targetDpi)),
    },
  };
}

const PDF_URL = cfg("PDF_URL", "url", "http://localhost:5500");
const rawOutputDir = cfg("PDF_OUTPUT_DIR", "outputDir", "exports");
const OUTPUT_DIR = path.isAbsolute(rawOutputDir)
  ? rawOutputDir
  : path.join(process.cwd(), rawOutputDir);
const CHUNK_SIZE = cfg("PDF_CHUNK_SIZE", "chunkSize", 10, Number);
const MAX_STABILIZE_CHECKS = cfg("PDF_MAX_STABILIZE_CHECKS", "maxStabilizeChecks", 120, Number);
const STABILIZE_INTERVAL_MS = cfg("PDF_STABILIZE_INTERVAL_MS", "stabilizeIntervalMs", 2000, Number);
const REQUIRED_STABLE_CHECKS = cfg("PDF_REQUIRED_STABLE_CHECKS", "requiredStableChecks", 4, Number);
const MAX_PAGES = cfg("PDF_MAX_PAGES", "maxPages", null, (v) => (v === "null" || v === "" ? null : Number(v)));
const START_PAGE = cfg("PDF_START_PAGE", "startPage", 1, Number);
const END_PAGE = cfg("PDF_END_PAGE", "endPage", null, (v) => (v === "null" || v === "" ? null : Number(v)));
const PAGE_RANGE_MODE = cfg("PDF_PAGE_RANGE_MODE", "pageRangeMode", "logical-number", String);
const EXPORT_SOURCE = cfg("PDF_EXPORT_SOURCE", "exportSource", "spread-preview", String);
const EXPORT_RENDER_MODE = cfg("PDF_RENDER_MODE", "renderMode", "standard", (v) => String(v).trim().toLowerCase());
if (!["standard", "kdp"].includes(EXPORT_RENDER_MODE)) {
  throw new Error(`Unsupported PDF renderMode "${EXPORT_RENDER_MODE}". Use "standard" or "kdp".`);
}
const STRICT_SPREAD_SOURCE = cfg("PDF_STRICT_SPREAD_SOURCE", "strictSpreadSource", true, (v) => v !== "false" && v !== "0");
const DELETE_CHUNKS = cfg("PDF_DELETE_CHUNKS", "deleteChunks", true, (v) => v !== "false" && v !== "0");
const OPTIMIZE = cfg("PDF_OPTIMIZE", "optimize", true, (v) => v !== "false" && v !== "0");
const OPTIMIZE_QUALITY = cfg("PDF_OPTIMIZE_QUALITY", "optimizeQuality", 85, Number);
const OPTIMIZE_IMAGE_RESOLUTION_DPI = cfg(
  "PDF_OPTIMIZE_IMAGE_RESOLUTION_DPI",
  "optimizeImageResolutionDpi",
  300,
  Number
);
const STRIP_PDF_METADATA = process.env.PDF_STRIP_METADATA === "true";
const OUTPUT_FILE_NAME = cfg("PDF_OUTPUT_FILE", "outputFile", MAX_PAGES ? `book-pages-1-${MAX_PAGES}.pdf` : "book.pdf");
const OUTPUT_FILE = path.join(OUTPUT_DIR, OUTPUT_FILE_NAME);
const START_OWN_SERVER = cfg("PDF_START_OWN_SERVER", "startOwnServer", false, (v) => v !== "false" && v !== "0");
const EXPORT_SERVER_PORT = cfg("PDF_EXPORT_SERVER_PORT", "exportServerPort", 5501, Number);
const AUTO_INSTALL_DEPS = cfg("PDF_AUTO_INSTALL_DEPS", "autoInstallDeps", true, (v) => v !== "false" && v !== "0");
const VERBOSE_TERMINAL = cfg("PDF_VERBOSE_TERMINAL", "verboseTerminal", false, (v) => v !== "false" && v !== "0");
const VERBOSE = cfg("PDF_VERBOSE", "verbose", VERBOSE_TERMINAL, (v) => v !== "false" && v !== "0");
const PROGRESS_UPDATE_MS = Math.max(250, cfg("PDF_PROGRESS_UPDATE_MS", "progressUpdateMs", 1000, Number));
const BAKED_ART = cliOptions.bakedArt ?? cfg("BAKED_ART", "bakedArt", false, (v) => v !== "false" && v !== "0");
const BAKE_DPI = cliOptions.bakeDpi ?? cfg("BAKE_DPI", "bakeDpi", 300, Number);
const LAYOUT_SIZE_IN = readInchSizeConfig(fileConfig.layoutSizeIn, { width: 8.5, height: 11 }, "layoutSizeIn");
const TRIM_SIZE_IN = readInchSizeConfig(fileConfig.trimSizeIn, LAYOUT_SIZE_IN, "trimSizeIn");
const TRIM_BLEED_IN = readBleedConfig(fileConfig.trimBleedIn);
const LAYOUT_ASPECT = LAYOUT_SIZE_IN.width > 0 ? (LAYOUT_SIZE_IN.height / LAYOUT_SIZE_IN.width) : 0;
const TRIM_ASPECT = TRIM_SIZE_IN.width > 0 ? (TRIM_SIZE_IN.height / TRIM_SIZE_IN.width) : 0;
const EFFECTIVE_LAYOUT_SIZE_IN = Math.abs(LAYOUT_ASPECT - TRIM_ASPECT) > 0.000001
  ? {
      width: LAYOUT_SIZE_IN.width,
      height: LAYOUT_SIZE_IN.width * TRIM_ASPECT,
    }
  : LAYOUT_SIZE_IN;
const DEFAULT_APPLY_TRIM_SCALING =
  Math.abs(TRIM_SIZE_IN.width - LAYOUT_SIZE_IN.width) > 0.000001 ||
  Math.abs(TRIM_SIZE_IN.height - LAYOUT_SIZE_IN.height) > 0.000001 ||
  TRIM_BLEED_IN.top > 0 ||
  TRIM_BLEED_IN.right > 0 ||
  TRIM_BLEED_IN.bottom > 0 ||
  TRIM_BLEED_IN.left > 0;
const APPLY_TRIM_SCALING = cfg(
  "PDF_APPLY_TRIM_SCALING",
  "applyTrimScaling",
  DEFAULT_APPLY_TRIM_SCALING,
  (v) => v !== "false" && v !== "0"
);
const TRIM_SCALE_PLAN = buildTrimScalePlan(EFFECTIVE_LAYOUT_SIZE_IN, TRIM_SIZE_IN, TRIM_BLEED_IN, BAKE_DPI);
const BAKE_FORMAT_RAW = (cliOptions.bakeFormat ?? cfg("BAKE_FORMAT", "bakeFormat", "png", String)).toLowerCase();
const BAKE_FORMAT = BAKE_FORMAT_RAW === "jpg" ? "jpeg" : BAKE_FORMAT_RAW;
const BAKE_ALLOW_FALLBACK = cfg("BAKE_ALLOW_FALLBACK", "bakeAllowFallback", false, (v) => v !== "false" && v !== "0");
// Default quality 94: high-fidelity, print-appropriate JPEG with minimal visible degradation.
// Configurable via --bake-quality=<1-100> or config bakeQuality. Only used in JPEG mode.
const BAKE_QUALITY = cliOptions.bakeQuality ?? cfg("BAKE_QUALITY", "bakeQuality", 94, Number);
const rawBakeDir = cliOptions.bakeDir ?? cfg("BAKE_DIR", "bakeDir", path.join(OUTPUT_DIR, "baked-art"), String);
const BAKE_DIR = path.isAbsolute(rawBakeDir)
  ? rawBakeDir
  : path.join(process.cwd(), rawBakeDir);
const EXPORT_VIEWPORT_WIDTH = 816;
const EXPORT_VIEWPORT_HEIGHT = 1056;
const BAKED_ART_STYLE_ID = "export-baked-art-style";
// Enable with bakeDebug:true in config or BAKE_DEBUG=1 env var to outline baked plates and
// add page-index labels during Pass B. Visible in the final PDF — for debugging only.
const BAKE_DEBUG = cfg("BAKE_DEBUG", "bakeDebug", false, (v) => v !== "false" && v !== "0");
// Legacy compatibility toggle. When true, Pass A forces typography tokens to values
// equivalent to a 1200px viewport. Leave disabled by default so Pass A and Pass B
// resolve the same CSS metrics and pagination.
const BAKE_FORCE_1200_METRICS = cfg(
  "BAKE_FORCE_1200_METRICS",
  "bakeForce1200Metrics",
  false,
  (v) => v !== "false" && v !== "0"
);

if (BAKED_ART) {
  if (!Number.isFinite(BAKE_DPI) || BAKE_DPI <= 0) {
    throw new Error(`Invalid bake DPI: ${BAKE_DPI}. Use --bake-dpi=<positive number> or BAKE_DPI.`);
  }
  if (!["png", "jpeg"].includes(BAKE_FORMAT)) {
    throw new Error(
      `Unsupported bake format: ${BAKE_FORMAT_RAW}. Supported values: png, jpeg (or jpg).`
    );
  }
  if (BAKE_FORMAT === "jpeg") {
    if (!Number.isFinite(BAKE_QUALITY) || BAKE_QUALITY < 1 || BAKE_QUALITY > 100) {
      throw new Error(
        `Invalid bake quality: ${BAKE_QUALITY}. Must be an integer 1–100. ` +
        "Use --bake-quality=<1-100> or set bakeQuality in config."
      );
    }
  }
}

if (!Number.isInteger(CHUNK_SIZE) || CHUNK_SIZE < 1) {
  throw new Error(`Invalid chunk size: ${CHUNK_SIZE}. Set chunkSize to a positive integer.`);
}
if (!Number.isInteger(OPTIMIZE_IMAGE_RESOLUTION_DPI) || OPTIMIZE_IMAGE_RESOLUTION_DPI < 1) {
  throw new Error(
    `Invalid optimization image resolution: ${OPTIMIZE_IMAGE_RESOLUTION_DPI}. ` +
    "Set optimizeImageResolutionDpi to a positive integer."
  );
}

function gsImageArgs(quality, imageResolutionDpi) {
  return [
    `-dJPEGQ=${quality}`,
    // Explicitly enable downsampling; resolution/type flags alone are ignored by Ghostscript.
    "-dDownsampleColorImages=true",
    "-dDownsampleGrayImages=true",
    "-dDownsampleMonoImages=true",
    "-dColorImageDownsampleType=/Bicubic",
    `-dColorImageResolution=${imageResolutionDpi}`,
    "-dGrayImageDownsampleType=/Bicubic",
    `-dGrayImageResolution=${imageResolutionDpi}`,
    "-dMonoImageDownsampleType=/Bicubic",
    `-dMonoImageResolution=${imageResolutionDpi}`,
  ];
}

function mergeWithGhostscript(partFiles, outputFile, optimize, quality, imageResolutionDpi) {
  const gsArgs = [
    "-dBATCH",
    "-dNOPAUSE",
    "-dQUIET",
    "-sDEVICE=pdfwrite",
    "-dCompatibilityLevel=1.5",
  ];
  if (optimize) gsArgs.push(...gsImageArgs(quality, imageResolutionDpi));
  gsArgs.push(`-sOutputFile=${outputFile}`, ...partFiles);

  const result = spawnSync("gs", gsArgs, { stdio: "pipe" });

  if (result.error) {
    if (result.error.code === "ENOENT") return false;
    console.warn(`Ghostscript error: ${result.error.message}`);
    return false;
  }
  if (result.status !== 0) {
    const stderr = result.stderr ? result.stderr.toString().trim() : "";
    console.warn(`Ghostscript failed (exit ${result.status})${stderr ? `: ${stderr}` : ""}`);
    return false;
  }
  return true;
}

function shouldAutoInstallPlaywright(err) {
  const msg = err && err.message ? err.message : "";
  return msg.includes("Executable doesn't exist") || msg.includes("Please run the following command to download new browsers");
}

function installPlaywrightChromium() {
  if (!AUTO_INSTALL_DEPS) return false;

  console.warn("[deps] Playwright Chromium is missing. Attempting auto-install (npx playwright install chromium)...");
  const npxBin = process.platform === "win32" ? "npx.cmd" : "npx";
  const result = spawnSync(npxBin, ["playwright", "install", "chromium"], {
    cwd: process.cwd(),
    stdio: "inherit",
  });

  if (result.error || result.status !== 0) {
    const detail = result.error ? result.error.message : `exit code ${result.status}`;
    console.warn(`[deps] Playwright browser install failed (${detail}).`);
    return false;
  }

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
      Array.from(document.querySelectorAll(window.__EXPORT_PAGE_SELECTOR__ || "#book > section.page")).filter(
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
    Array.from(document.querySelectorAll(window.__EXPORT_PAGE_SELECTOR__ || "#book > section.page")).filter(
      (p) => getComputedStyle(p).display !== "none"
    ).length
  );
}

async function prepareExportSource(page) {
  const source = normalizeExportSource(EXPORT_SOURCE);
  return await page.evaluate(({ source }) => {
    window.__EXPORT_PAGE_SELECTOR__ = "#book > section.page";

    const spreadToggle = document.getElementById("spread-preview-toggle");
    if (source === "spread-preview" && spreadToggle && !spreadToggle.checked) {
      spreadToggle.checked = true;
      spreadToggle.dispatchEvent(new Event("change", { bubbles: true }));
    }

    let styleEl = document.getElementById("export-source-style");
    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.id = "export-source-style";
      document.head.appendChild(styleEl);
    }

    if (source !== "spread-preview") {
      styleEl.textContent = "";
      const pageCount = Array.from(document.querySelectorAll("#book > section.page")).filter(
        (p) => getComputedStyle(p).display !== "none"
      ).length;
      return { sourceUsed: "book-dom", pageCount };
    }

    const spreads = Array.isArray(window.__spreadPreviewSpreads) ? window.__spreadPreviewSpreads : [];
    if (spreads.length === 0) {
      // Spread preview data not ready yet. Do not hide #book or we will export 0 pages.
      styleEl.textContent = "";
      const pageCount = Array.from(document.querySelectorAll("#book > section.page")).filter(
        (p) => getComputedStyle(p).display !== "none"
      ).length;
      return { sourceUsed: "book-dom-fallback", pageCount, reason: "spread-data-unavailable" };
    }

    const book = document.getElementById("book");
    if (!book) {
      throw new Error("Could not locate #book export root.");
    }

    const cloneExportPage = (node) => {
      if (!(node instanceof Element)) return null;
      const clone = node.cloneNode(true);
      clone.classList.remove("spread-preview-page-clone");
      clone.querySelectorAll(".spread-debug-overlay").forEach((n) => n.remove());
      return clone;
    };

    const buildPlaceholder = (node) => {
      const clone = cloneExportPage(node) || document.createElement("section");
      clone.classList.add("page", "spread-placeholder-page", "export-force-page");
      clone.dataset.pageType = "spreadPlaceholder";
      return clone;
    };

    const buildContentPage = (node) => {
      const clone = cloneExportPage(node);
      if (!clone) return null;
      clone.classList.add("page");
      return clone;
    };

    const exportPages = [];
    spreads.forEach((spread) => {
      [spread.leftPage, spread.rightPage].forEach((slotPage) => {
        if (!slotPage) return;
        if (slotPage.dataset?.pageType === "spreadPlaceholder") {
          const placeholder = buildPlaceholder(slotPage);
          exportPages.push(placeholder);
          return;
        }
        const pageEl = buildContentPage(slotPage);
        if (pageEl) exportPages.push(pageEl);
      });
    });

    book.innerHTML = "";
    exportPages.forEach((pageEl) => book.appendChild(pageEl));
    window.__EXPORT_PAGE_SELECTOR__ = "#book > section.page";

    styleEl.textContent = `
      #book { display: none !important; }
      #book { display: block !important; }
      #spread-preview-book { display: none !important; }
      #spread-preview-controls { display: none !important; }
      @media print {
        #book { display: none !important; }
        #book { display: block !important; }
        #spread-preview-book { display: none !important; }
        #spread-preview-controls { display: none !important; }
      }
    `;
    const pageCount = Array.from(document.querySelectorAll("#book > section.page")).filter(
      (p) => getComputedStyle(p).display !== "none"
    ).length;
    const firstPage = document.querySelector("#book > section.page");
    const firstType = firstPage?.dataset?.pageType || "(none)";
    return { sourceUsed: "spread-preview", pageCount, firstType };
  }, { source });
}

async function loadRenderablePage(page, url) {
  await page.goto(url, {
    waitUntil: "domcontentloaded",
    timeout: 180000,
  });
  if (EXPORT_RENDER_MODE === "kdp") {
    await page.evaluate(() => {
      document.documentElement.dataset.exportRenderMode = "kdp";
    });
  }
  await page.emulateMedia({ media: "print" });
  await waitForPageAssets(page);
  // First stabilize the logical book render so spread preview data has time to initialize.
  await page.evaluate(() => { window.__EXPORT_PAGE_SELECTOR__ = "#book > section.page"; });
  const baseCount = await waitForStablePageCount(page);
  if (!baseCount) return 0;

  let prep = await prepareExportSource(page);
  if (prep && prep.sourceUsed === "spread-preview") {
    console.log(`Spread export first page type: ${prep.firstType || "unknown"}`);
  }
  if (normalizeExportSource(EXPORT_SOURCE) === "spread-preview" && (!prep || prep.sourceUsed !== "spread-preview")) {
    // Spread data can lag initial load; retry briefly before falling back.
    for (let i = 0; i < 80; i += 1) {
      await page.waitForTimeout(250);
      prep = await prepareExportSource(page);
      if (prep && prep.sourceUsed === "spread-preview") break;
    }
    if ((!prep || prep.sourceUsed !== "spread-preview") && STRICT_SPREAD_SOURCE) {
      throw new Error(
        "Spread-preview export source was requested but did not initialize in time. " +
        "Refusing to fall back to #book because strictSpreadSource=true."
      );
    }
  }
  const removedVariationTapes = await page.evaluate(() => {
    const selector = window.__EXPORT_PAGE_SELECTOR__ || "#book > section.page";
    let removed = 0;
    document.querySelectorAll(selector).forEach((pageEl) => {
      pageEl.querySelectorAll(".variation-tape").forEach((tape) => {
        tape.remove();
        removed += 1;
      });
    });
    return removed;
  });
  if (removedVariationTapes > 0) {
    console.log(`[export] Removed ${removedVariationTapes} variation tape image(s).`);
  }

  if (EXPORT_RENDER_MODE === "kdp") {
    const suppressed = await page.evaluate(() => {
      const selector = window.__EXPORT_PAGE_SELECTOR__ || "#book > section.page";
      const pages = Array.from(document.querySelectorAll(selector));

      let backgroundImages = 0;
      let pseudoBackgroundImages = 0;
      pages.forEach((pageEl) => {
        const elements = [pageEl, ...pageEl.querySelectorAll("*")];
        elements.forEach((el) => {
          const keepVariationCard = el.matches(".variation-section");
          if (!keepVariationCard && getComputedStyle(el).backgroundImage.includes("url(")) {
            el.style.setProperty("background-image", "none", "important");
            backgroundImages += 1;
          }
          ["before", "after"].forEach((pseudo) => {
            const keepVariationTitleIcon =
              pseudo === "before" && el.matches(".variation-section-title");
            if (keepVariationTitleIcon) return;
            if (getComputedStyle(el, `::${pseudo}`).backgroundImage.includes("url(")) {
              el.setAttribute(`data-kdp-hide-background-${pseudo}`, "true");
              pseudoBackgroundImages += 1;
            }
          });
        });
      });

      return { backgroundImages, pseudoBackgroundImages };
    });
    console.log(
      `[kdp] Suppressed ${suppressed.backgroundImages} background image(s) and ` +
      `${suppressed.pseudoBackgroundImages} pseudo-element background image(s).`
    );
  }
  return await waitForStablePageCount(page);
}

async function getVisiblePageSize(page) {
  return await page.evaluate(() => {
    const selector = window.__EXPORT_PAGE_SELECTOR__ || "#book > section.page";
    const firstVisiblePage = Array.from(document.querySelectorAll(selector)).find(
      (p) => getComputedStyle(p).display !== "none"
    );
    if (!firstVisiblePage) return null;
    const rect = firstVisiblePage.getBoundingClientRect();
    return {
      width: rect.width,
      height: rect.height,
    };
  });
}

function normalizeExportSource(source) {
  const token = String(source || "").trim().toLowerCase();
  if (token === "book-dom") return "book-dom";
  return "spread-preview";
}

async function injectExportTrimStyle(page) {
  if (!DEFAULT_APPLY_TRIM_SCALING) return;

  // Compute the page height (in CSS px) that matches the trim aspect ratio at
  // the design width (816 px). This makes Chromium's internal fit-to-paper
  // calculation use equal X and Y scales, eliminating the white side bars that
  // appear when the 8.5×11 layout aspect ratio is fit into the 6×7.7 trim.
  //
  //   trimAspectHeightPx = 816 × (7.7 / 6) = 1047.2 px
  //   scaleX = (6 in × 96 px/in) / 816 px = 0.7059
  //   scaleY = (7.7 in × 96 px/in) / 1047.2 px = 0.7059  ← equal → fill ✓
  const trimAspectHeightPx = EXPORT_VIEWPORT_WIDTH * (EFFECTIVE_LAYOUT_SIZE_IN.height / EFFECTIVE_LAYOUT_SIZE_IN.width);

  await page.evaluate(({ styleId, widthPx, heightPx, pageWidthIn, pageHeightIn }) => {
    let styleEl = document.getElementById(styleId);
    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    // Override @page size so Chromium measures content against trim-aspect
    // dimensions using exact physical trim inches. The later @page rule wins
    // over the one in styles.css and avoids an extra px->pt conversion mismatch.
    // Override .page height so element box matches the @page canvas exactly.
    styleEl.textContent = [
      `@page { size: ${pageWidthIn}in ${pageHeightIn}in; margin: 0; }`,
      `section.page {`,
      `  width: ${widthPx}px !important;`,
      `  height: ${heightPx}px !important;`,
      `  max-height: ${heightPx}px !important;`,
      `  overflow: hidden !important;`,
      `}`,
    ].join("\n");
  }, {
    styleId: "export-trim-height-style",
    widthPx: EXPORT_VIEWPORT_WIDTH,
    heightPx: trimAspectHeightPx,
    pageWidthIn: TRIM_SCALE_PLAN.paperSizeIn.width,
    pageHeightIn: TRIM_SCALE_PLAN.paperSizeIn.height,
  });
}

function withExportModeQuery(url) {
  const parsed = new URL(url);
  parsed.searchParams.set("export", "true");
  return parsed.toString();
}

async function markVisiblePages(page, source = EXPORT_SOURCE) {
  const normalizedSource = normalizeExportSource(source);
  return await page.evaluate(({ normalizedSource }) => {
    const selector = window.__EXPORT_PAGE_SELECTOR__ || "#book > section.page";
    const allPages = Array.from(document.querySelectorAll(selector));
    allPages.forEach((p) => p.removeAttribute("data-export-visible-index"));

    const visiblePages = allPages.filter(
      (p) => getComputedStyle(p).display !== "none"
    );

    visiblePages.forEach((p, i) => {
      p.setAttribute("data-export-visible-index", String(i + 1));
    });

    return { count: visiblePages.length, sourceUsed: normalizedSource === "spread-preview" ? "spread-preview" : "book-dom" };
  }, { normalizedSource });
}

function normalizeRangeMode(mode) {
  const token = String(mode || "").trim().toLowerCase();
  if (token === "visible-index" || token === "visible") return "visible-index";
  if (token === "physical-index" || token === "physical") return "physical-index";
  return "logical-number";
}

async function collectPageIndexMap(page, source = EXPORT_SOURCE) {
  await markVisiblePages(page, source);
  return await page.evaluate(() => {
    const selector = (window.__EXPORT_PAGE_SELECTOR__ || "#book > section.page") + "[data-export-visible-index]";
    const visiblePages = Array.from(document.querySelectorAll(selector))
      .sort((a, b) => {
        const ai = Number(a.getAttribute("data-export-visible-index")) || 0;
        const bi = Number(b.getAttribute("data-export-visible-index")) || 0;
        return ai - bi;
      });
    return visiblePages.map((el, i) => {
      const logicalText = (el.querySelector(".page-footer-number")?.textContent || "").trim();
      const logicalNumber = /^\d+$/.test(logicalText) ? Number(logicalText) : null;
      const physicalText = (el.dataset.physicalPageIndex || "").trim();
      const physicalIndex = /^\d+$/.test(physicalText) ? Number(physicalText) : null;
      const pageType = el.classList.contains("recto-blank-page")
        ? "intentionally-left-blank"
        : (el.classList.contains("cover-template")
          ? (i === 0 ? "front-cover" : "cover")
          : (el.dataset.entryTitle || el.id || "page")).trim();
      return {
        visibleIndex: Number(el.getAttribute("data-export-visible-index")) || (i + 1),
        logicalNumber,
        logicalText,
        physicalIndex,
        rectoVerso: (el.dataset.rectoVerso || "").trim(),
        spreadSide: (el.dataset.spreadSide || "").trim(),
        pageType,
        id: el.id || ""
      };
    });
  });
}

function resolveRangeByMode(pageMap, requestedStart, requestedEnd, mode) {
  const normalizedMode = normalizeRangeMode(mode);
  const totalPages = pageMap.length;
  const startVal = Math.max(1, Number(requestedStart) || 1);
  const endVal = Number.isFinite(Number(requestedEnd)) && Number(requestedEnd) > 0
    ? Number(requestedEnd)
    : totalPages;

  if (normalizedMode === "visible-index") {
    return {
      mode: normalizedMode,
      start: Math.max(1, startVal),
      end: Math.min(endVal, totalPages),
    };
  }

  const key = normalizedMode === "physical-index" ? "physicalIndex" : "logicalNumber";
  const startMatch = pageMap.find((row) => row[key] === startVal);
  const endMatches = pageMap.filter((row) => row[key] === endVal);
  const endMatch = endMatches.length ? endMatches[endMatches.length - 1] : null;

  if (!startMatch || !endMatch) {
    const sample = pageMap
      .filter((row) => row[key] !== null)
      .slice(0, 20)
      .map((row) => `${row.visibleIndex}:${row[key]}`)
      .join(", ");
    throw new Error(
      `Could not resolve export page range in mode "${normalizedMode}". ` +
      `Requested ${startVal}-${endVal}; ${startMatch ? "" : `start ${startVal} not found; `}` +
      `${endMatch ? "" : `end ${endVal} not found; `}` +
      `available sample (${key}): ${sample}`
    );
  }

  const resolvedStart = Math.min(startMatch.visibleIndex, endMatch.visibleIndex);
  const resolvedEnd = Math.max(startMatch.visibleIndex, endMatch.visibleIndex);
  return {
    mode: normalizedMode,
    start: Math.max(1, resolvedStart),
    end: Math.min(totalPages, resolvedEnd),
  };
}

function logResolvedRange(pageMap, requestedStart, requestedEnd, resolvedRange) {
  const inRange = pageMap.filter(
    (row) => row.visibleIndex >= resolvedRange.start && row.visibleIndex <= resolvedRange.end
  );
  const blankPages = inRange.filter((row) => row.pageType === "intentionally-left-blank");
  const sampleStart = inRange.slice(0, 5).map((row) => {
    return `v${row.visibleIndex} p${row.physicalIndex ?? "?"} l${row.logicalText || "-"} ${row.rectoVerso || ""} ${row.pageType}`;
  }).join(" | ");
  const sampleEnd = inRange.slice(-5).map((row) => {
    return `v${row.visibleIndex} p${row.physicalIndex ?? "?"} l${row.logicalText || "-"} ${row.rectoVerso || ""} ${row.pageType}`;
  }).join(" | ");

  console.log(`Page range mode: ${resolvedRange.mode}`);
  console.log(`Requested range: ${requestedStart}-${requestedEnd ?? "(end)"}`);
  console.log(`Resolved visible range: ${resolvedRange.start}-${resolvedRange.end}`);
  console.log(`Range sample start: ${sampleStart}`);
  console.log(`Range sample end: ${sampleEnd}`);
  if (blankPages.length > 0) {
    console.log(`Intentionally-left-blank pages in range: ${blankPages.map((row) => `v${row.visibleIndex}/p${row.physicalIndex}/l${row.logicalText || "-"}`).join(", ")}`);
  }

  const allBlankPages = pageMap
    .filter((row) => row.pageType === "intentionally-left-blank")
    .map((row) => `v${row.visibleIndex}/p${row.physicalIndex ?? "?"}/l${row.logicalText || "-"}/${row.rectoVerso || "?"}`);
  if (allBlankPages.length > 0) {
    console.log(`All intentionally-left-blank pages in export source: ${allBlankPages.join(", ")}`);
  } else {
    console.warn("No intentionally-left-blank pages found in current export source ordering.");
  }
}

async function suppressTextInk(page, start, end) {
  return await page.evaluate(({ start, end }) => {
    const props = [
      ["-webkit-text-fill-color", "transparent"],
      ["text-shadow", "none"],
      ["text-decoration-color", "transparent"],
      ["-webkit-text-stroke-color", "transparent"],
    ];

    const selector = (window.__EXPORT_PAGE_SELECTOR__ || "#book > section.page") + "[data-export-visible-index]";
    const pages = Array.from(document.querySelectorAll(selector))
      .filter((el) => {
        const idx = Number(el.getAttribute("data-export-visible-index"));
        return idx >= start && idx <= end;
      });

    const touched = new Set();
    pages.forEach((pageEl) => {
      const walker = document.createTreeWalker(pageEl, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          return node.nodeValue && node.nodeValue.trim()
            ? NodeFilter.FILTER_ACCEPT
            : NodeFilter.FILTER_REJECT;
        },
      });
      while (walker.nextNode()) {
        const parent = walker.currentNode.parentElement;
        if (parent) touched.add(parent);
      }
    });

    touched.forEach((el) => {
      if (el.hasAttribute("data-text-ink-suppressed")) return;
      props.forEach(([name, value]) => {
        el.style.setProperty(name, value, "important");
      });
      el.setAttribute("data-text-ink-suppressed", "1");
    });

    return touched.size;
  }, { start, end });
}

async function restoreTextInk(page) {
  await page.evaluate(() => {
    const props = [
      "-webkit-text-fill-color",
      "text-shadow",
      "text-decoration-color",
      "-webkit-text-stroke-color",
    ];
    document.querySelectorAll("[data-text-ink-suppressed='1']").forEach((el) => {
      props.forEach((name) => {
        el.style.removeProperty(name);
      });
      el.removeAttribute("data-text-ink-suppressed");
    });
  });
}

function buildBakedPlateOutputPath(pageNumber, bakeFormat, bakeDir) {
  const ext = bakeFormat === "jpeg" ? "jpg" : "png";
  return path.join(bakeDir, `page-${String(pageNumber).padStart(4, "0")}.${ext}`);
}

async function bakeArtPlatesForChunk(page, start, end, bakeFormat, bakeDir, bakeQuality) {
  await markVisiblePages(page, EXPORT_SOURCE);
  await suppressTextInk(page, start, end);
  try {
    const selectorBase = await page.evaluate(() => window.__EXPORT_PAGE_SELECTOR__ || "#book > section.page");
    for (let pageNumber = start; pageNumber <= end; pageNumber += 1) {
      const selector = `${selectorBase}[data-export-visible-index="${pageNumber}"]`;
      const target = page.locator(selector).first();
      const count = await target.count();
      if (count === 0) {
        throw new Error(
          `Could not find visible page ${pageNumber} for baked-art capture. ` +
          "The page may not have rendered yet or may be outside the current visible page range."
        );
      }

      await target.scrollIntoViewIfNeeded();
      await page.waitForTimeout(50);

      const clipRect = await target.boundingBox();
      if (!clipRect || clipRect.width <= 0 || clipRect.height <= 0) {
        throw new Error(
          `Could not determine capture bounds for page ${pageNumber}. ` +
          "Target page may be detached or not visible."
        );
      }

      // Clamp to the element's own CSS layout dimensions using floating-point
      // border-box values. offsetWidth/offsetHeight are integer-rounded and can
      // truncate fractional trim-adjusted heights, leaving a thin bottom seam.
      const cssSize = await target.evaluate((el) => ({
        width: el.getBoundingClientRect().width,
        height: el.getBoundingClientRect().height,
      }));
      const clampedWidth = cssSize.width;
      const clampedHeight = cssSize.height;

      const outputFile = buildBakedPlateOutputPath(pageNumber, bakeFormat, bakeDir);

      const clipLeft = Math.floor(Math.max(0, clipRect.x));
      const clipTop = Math.floor(Math.max(0, clipRect.y));
      const clipRight = Math.ceil(Math.max(clipRect.x, clipRect.x + clampedWidth));
      const clipBottom = Math.ceil(Math.max(clipRect.y, clipRect.y + clampedHeight));

      // omitBackground: true forces Playwright to composite the capture onto an
      // opaque white background before encoding. This is critical for JPEG mode:
      // JPEG has no alpha channel, so any transparency must be resolved before
      // encoding. With omitBackground=true the output is guaranteed opaque RGB —
      // no alpha channel, no smask needed when the image is embedded in the PDF.
      const screenshotOptions = {
        path: outputFile,
        type: bakeFormat,
        omitBackground: true,
        clip: {
          x: clipLeft,
          y: clipTop,
          width: Math.max(1, clipRight - clipLeft),
          height: Math.max(1, clipBottom - clipTop),
        },
      };
      if (bakeFormat === "jpeg") {
        // Playwright passes this directly to the JPEG encoder (0–100).
        // Higher values preserve more detail and reduce DCT compression artifacts,
        // which matters for artwork/photography in a print-intended document.
        screenshotOptions.quality = bakeQuality;
      }

      let captured = false;
      let lastErr = null;
      for (let attempt = 1; attempt <= 2 && !captured; attempt += 1) {
        try {
          await page.screenshot(screenshotOptions);
          captured = true;
        } catch (err) {
          lastErr = err;
          const msg = err && err.message ? err.message : String(err);
          if (VERBOSE) {
            console.warn(
              `[baked-art] Page ${pageNumber} capture attempt ${attempt} failed: ${msg}`
            );
          }
          if (attempt < 2) {
            await page.waitForTimeout(350);
          }
        }
      }

      if (!captured) {
        try {
          await page.reload({ waitUntil: "domcontentloaded", timeout: 180000 });
          await page.emulateMedia({ media: "print" });
          await waitForPageAssets(page);
          await waitForStablePageCount(page);
          await markVisiblePages(page, EXPORT_SOURCE);
          await suppressTextInk(page, start, end);

          const refreshed = page.locator(selector).first();
          await refreshed.scrollIntoViewIfNeeded();
          await page.waitForTimeout(50);
          const refreshedRect = await refreshed.boundingBox();
          if (!refreshedRect || refreshedRect.width <= 0 || refreshedRect.height <= 0) {
            throw new Error(`Could not recover capture bounds for page ${pageNumber} after reload.`);
          }

          const refreshedCssSize = await refreshed.evaluate((el) => ({
            width: el.getBoundingClientRect().width,
            height: el.getBoundingClientRect().height,
          }));

          const refreshedLeft = Math.floor(Math.max(0, refreshedRect.x));
          const refreshedTop = Math.floor(Math.max(0, refreshedRect.y));
          const refreshedRight = Math.ceil(Math.max(refreshedRect.x, refreshedRect.x + refreshedCssSize.width));
          const refreshedBottom = Math.ceil(Math.max(refreshedRect.y, refreshedRect.y + refreshedCssSize.height));

          screenshotOptions.clip = {
            x: refreshedLeft,
            y: refreshedTop,
            width: Math.max(1, refreshedRight - refreshedLeft),
            height: Math.max(1, refreshedBottom - refreshedTop),
          };
          await page.screenshot(screenshotOptions);
          captured = true;
          console.warn(`[baked-art] Recovered page ${pageNumber} capture after bake page reload.`);
        } catch (recoveryErr) {
          const original = lastErr && lastErr.message ? lastErr.message : String(lastErr || "unknown error");
          const recovery = recoveryErr && recoveryErr.message ? recoveryErr.message : String(recoveryErr);
          throw new Error(
            `[baked-art] Failed to capture page ${pageNumber}. ` +
            `Original error: ${original}. Recovery error: ${recovery}`
          );
        }
      }

      const compositeNote = bakeFormat === "jpeg"
        ? `opaque RGB JPEG quality=${bakeQuality}`
        : "opaque RGB PNG (lossless)";
      if (VERBOSE) {
        console.log(`  Plate captured: ${outputFile} [${compositeNote}]`);
      }
    }
  } finally {
    // Catch errors here so the real exception from the try block (e.g. a browser
    // OOM crash during screenshot) is not overwritten by a secondary failure.
    await restoreTextInk(page).catch((restoreErr) => {
      console.warn(`[baked-art] Warning: restoreTextInk failed in cleanup (browser may have crashed): ${restoreErr.message}`);
    });
  }
}

function bakedPlateMimeType(bakeFormat) {
  return bakeFormat === "jpeg" ? "image/jpeg" : "image/png";
}

// TODO (Chromium JPEG limitation — known): When baked JPEG plates are inserted
// as CSS background-image data URIs and Chromium's PDF generator runs (page.pdf()),
// Chromium may re-encode/re-embed the image as a generic deflate/lossless stream
// in the final PDF rather than preserving the original JPEG/DCT encoding. This
// means the file-size benefit of JPEG plate encoding may not be fully reflected
// in the final PDF even though the baked plate files themselves are true JPEGs.
//
// To verify encoding in the output PDF:
//   pdfimages -list <output.pdf>
// Expected result if DCT is preserved: "jpeg" or "jpx" in the enc column.
// If it shows "image" (lossless/deflate), Chromium re-encoded the image stream.
//
// A post-processing path to preserve JPEG/DCT encoding in the final PDF would
// require replacing image streams in the PDF binary after Chromium generates it,
// using a tool such as pdfcpu, pikepdf, or a custom PDF stream replacement script
// that locates each full-page image object and substitutes the original JPEG bytes
// with a /DCTDecode filter. This is outside the scope of the current baked-art
// pass but is the recommended next step if file sizes after JPEG baking remain
// similar in magnitude to PNG baking.

// Measure the top/left offsets of key layout anchors (titles, headings, blocks)
// relative to their containing page element. Used to detect layout drift between
// Pass A geometry and Pass B geometry after art suppression.
async function measureAnchorOffsets(page, start, end) {
  return await page.evaluate(({ start, end }) => {
    const pageSelector = window.__EXPORT_PAGE_SELECTOR__ || "#book > section.page";
    const results = [];
    const visiblePages = Array.from(document.querySelectorAll(`${pageSelector}[data-export-visible-index]`)).filter((el) => {
      const idx = Number(el.getAttribute("data-export-visible-index"));
      return idx >= start && idx <= end;
    });

    for (const pageEl of visiblePages) {
      const pageIdx = Number(pageEl.getAttribute("data-export-visible-index"));
      const pageRect = pageEl.getBoundingClientRect();
      const selectors = [
        { sel: "h1, [class*='title'], [class*='heading']", label: "title" },
        { sel: "h2, h3", label: "heading" },
        { sel: ".block", label: "block" },
      ];
      for (const { sel, label } of selectors) {
        const els = Array.from(pageEl.querySelectorAll(sel)).slice(0, 5);
        for (let i = 0; i < els.length; i += 1) {
          const rect = els[i].getBoundingClientRect();
          results.push({
            page: pageIdx,
            label: `${label}[${i}]`,
            top: Math.round((rect.top - pageRect.top) * 100) / 100,
            left: Math.round((rect.left - pageRect.left) * 100) / 100,
          });
        }
      }
    }
    return results;
  }, { start, end });
}

// Compare two sets of anchor offsets and return entries that drifted beyond
// the given pixel threshold. A non-empty result means Pass B suppression
// changed element geometry — art and live text will be misaligned in the PDF.
function compareAnchorOffsets(before, after, threshold = 1.0) {
  const afterMap = new Map(after.map((a) => [`${a.page}::${a.label}`, a]));
  return before
    .map((b) => {
      const a = afterMap.get(`${b.page}::${b.label}`);
      if (!a) return null;
      const topDrift = +(a.top - b.top).toFixed(2);
      const leftDrift = +(a.left - b.left).toFixed(2);
      if (Math.abs(topDrift) > threshold || Math.abs(leftDrift) > threshold) {
        return { page: b.page, label: b.label, topDrift, leftDrift };
      }
      return null;
    })
    .filter(Boolean);
}

async function applyBakedPlatesForChunk(page, start, end, bakeFormat, bakeDir) {
  await markVisiblePages(page, EXPORT_SOURCE);
  const mime = bakedPlateMimeType(bakeFormat);
  const plateDataUris = {};
  for (let pageNumber = start; pageNumber <= end; pageNumber += 1) {
    const plateFile = buildBakedPlateOutputPath(pageNumber, bakeFormat, bakeDir);
    if (!fs.existsSync(plateFile)) {
      throw new Error(
        `Missing baked art plate for page ${pageNumber}: ${plateFile}. ` +
        "Ensure Pass A completed successfully and BAKE_DIR points to the correct directory."
      );
    }
    const base64 = fs.readFileSync(plateFile).toString("base64");
    plateDataUris[String(pageNumber)] = `data:${mime};base64,${base64}`;
    const dataUriBytes = plateDataUris[String(pageNumber)].length;
    if (VERBOSE) {
      console.log(
        `  [baked-art] Plate loaded: page ${pageNumber} → ${plateFile}` +
        ` (data URI: ${(dataUriBytes / 1024 / 1024).toFixed(2)} MB)`
      );
    }
  }

  // NOTE: background-image is set directly on the element's inline style (not only via the CSS
  // custom property). Chromium's PDF print engine does not reliably resolve CSS custom properties
  // (set via inline style) when computing background-image for page.pdf(). Without the direct
  // inline-style assignment, var(--baked-plate-image) falls back to "none" in the PDF renderer,
  // leaving opaque-white pages. Both the CSS var and the direct inline-style are set so that
  // browser preview (which resolves custom properties correctly) and PDF output both work.
  await page.evaluate(({ start, end, plateDataUris, styleId }) => {
    const styleText = `
      section.page[data-baked-art-applied="1"] {
        --baked-plate-image: none;
        --baked-plate-overscan: 2px;
        background-color: #ffffff !important;
        background-image: var(--baked-plate-image) !important;
        background-size: calc(100% + var(--baked-plate-overscan)) calc(100% + var(--baked-plate-overscan)) !important;
        background-position: calc(-0.5 * var(--baked-plate-overscan)) calc(-0.5 * var(--baked-plate-overscan)) !important;
        background-repeat: no-repeat !important;
        filter: none !important;
        box-shadow: none !important;
        print-color-adjust: exact !important;
        -webkit-print-color-adjust: exact !important;
      }
      section.page[data-baked-art-applied="1"] :where(*) {
        background-image: none !important;
        background-color: transparent !important;
        border-image: none !important;
        box-shadow: none !important;
        filter: none !important;
      }
      section.page[data-baked-art-applied="1"] :is(img, svg, canvas, picture, video, iframe, object, embed) {
        visibility: hidden !important;
      }
      section.page[data-baked-art-applied="1"]::before,
      section.page[data-baked-art-applied="1"]::after,
      section.page[data-baked-art-applied="1"] *::before,
      section.page[data-baked-art-applied="1"] *::after {
        /* content: none intentionally omitted — it destroys the pseudo-element layout
           box entirely, collapsing dividers, decorative frames, and spacers out of
           the document flow and shifting all downstream content. */
        /* border: 0 intentionally omitted — changes pseudo-element box dimensions. */
        opacity: 0 !important;            /* visually hidden; layout box and flow contribution preserved */
        background: transparent !important;
        background-image: none !important;
        box-shadow: none !important;
        filter: none !important;
        color: transparent !important;
        border-color: transparent !important; /* hide border lines without changing border-width */
        outline: none !important;
      }
    `;

    let styleEl = document.getElementById(styleId);
    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = styleText;

    const selector = (window.__EXPORT_PAGE_SELECTOR__ || "#book > section.page") + "[data-export-visible-index]";
    const visiblePages = Array.from(document.querySelectorAll(selector));
    visiblePages.forEach((pageEl) => {
      const idx = Number(pageEl.getAttribute("data-export-visible-index"));
      if (idx >= start && idx <= end) {
        const plateData = plateDataUris[String(idx)];
        if (!plateData) return;
        pageEl.setAttribute("data-baked-art-applied", "1");
        // Set CSS custom property for browser preview (resolves correctly in interactive mode).
        pageEl.style.setProperty("--baked-plate-image", `url("${plateData}")`);
        // Set background-image directly on inline style so Chromium's PDF printing engine
        // renders the plate — the PDF engine does not reliably resolve CSS custom properties
        // from inline styles when computing background-image during page.pdf().
        pageEl.style.setProperty("background-image", `url("${plateData}")`, "important");
        pageEl.style.setProperty("background-size", "calc(100% + 2px) calc(100% + 2px)", "important");
        pageEl.style.setProperty("background-position", "-1px -1px", "important");
        pageEl.style.setProperty("background-repeat", "no-repeat", "important");
        pageEl.style.setProperty("print-color-adjust", "exact");
        pageEl.style.setProperty("-webkit-print-color-adjust", "exact");
        console.log(`[baked-art] Page ${idx}: background-image applied (data URI length=${plateData.length})`);
      } else {
        pageEl.removeAttribute("data-baked-art-applied");
        pageEl.style.removeProperty("--baked-plate-image");
        pageEl.style.removeProperty("--baked-plate-overscan");
        pageEl.style.removeProperty("background-image");
        pageEl.style.removeProperty("background-size");
        pageEl.style.removeProperty("background-position");
      }
    });
  }, {
    start,
    end,
    plateDataUris,
    styleId: BAKED_ART_STYLE_ID,
  });
}

// Verify that all expected baked plate elements are present and have a non-empty
// background-image in the DOM before page.pdf() is called. Throws if any plate is
// missing or invisible — catches silent CSS failures before they produce a blank PDF.
async function verifyBakedPlatesBeforePdf(page, start, end, bakeDebug) {
  const issues = await page.evaluate(({ start, end, bakeDebug }) => {
    const problems = [];
    const markedPages = Array.from(
      document.querySelectorAll((window.__EXPORT_PAGE_SELECTOR__ || "#book > section.page") + "[data-export-visible-index][data-baked-art-applied='1']")
    );

    for (let idx = start; idx <= end; idx += 1) {
      const pageEl = markedPages.find(
        (el) => Number(el.getAttribute("data-export-visible-index")) === idx
      );
      if (!pageEl) {
        problems.push(`Page ${idx}: element not found with data-baked-art-applied="1"`);
        continue;
      }

      const computed = getComputedStyle(pageEl);
      const inlineBgImage = pageEl.style.backgroundImage || "(not set)";
      const computedBgImage = computed.backgroundImage || "(empty)";
      const display = computed.display;
      const visibility = computed.visibility;
      const opacity = computed.opacity;
      const zIndex = computed.zIndex;
      const position = computed.position;

      console.log(
        `[baked-art verify] Page ${idx}:` +
        ` inline-bg=${inlineBgImage.slice(0, 60)}...` +
        ` computed-bg=${computedBgImage.slice(0, 60)}...` +
        ` display=${display} visibility=${visibility}` +
        ` opacity=${opacity} z-index=${zIndex} position=${position}`
      );

      if (computedBgImage === "none" || computedBgImage === "" || computedBgImage === "(empty)") {
        problems.push(
          `Page ${idx}: computed background-image is "${computedBgImage}" — ` +
          "baked plate will not appear in PDF. CSS custom property may not have resolved."
        );
      }
      if (display === "none") {
        problems.push(`Page ${idx}: display is "none" — page is hidden.`);
      }
      if (visibility === "hidden") {
        problems.push(`Page ${idx}: visibility is "hidden" — page is not visible.`);
      }
      if (parseFloat(opacity) === 0) {
        problems.push(`Page ${idx}: opacity is 0 — page is invisible.`);
      }

      if (bakeDebug) {
        pageEl.style.setProperty("outline", "4px solid red", "important");
        pageEl.style.setProperty("outline-offset", "-4px", "important");
        const label = document.createElement("div");
        label.style.cssText = [
          "position:absolute",
          "top:4px",
          "left:4px",
          "background:rgba(255,0,0,0.85)",
          "color:white",
          "font-size:13px",
          "font-family:monospace",
          "padding:2px 8px",
          "z-index:99999",
          "pointer-events:none",
        ].join(";");
        label.textContent = `BAKED PLATE ${idx}`;
        pageEl.appendChild(label);
      }
    }

    return problems;
  }, { start, end, bakeDebug });

  if (issues.length > 0) {
    for (const issue of issues) {
      console.error(`[baked-art] PRE-PDF ASSERTION FAILED: ${issue}`);
    }
    throw new Error(
      `Pre-PDF assertion: ${issues.length} baked plate(s) missing or hidden. ` +
      "See above for per-page diagnostics. " +
      "Set bakeDebug:true in config to outline plates in the output."
    );
  }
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

async function stripPdfMetadata(pdfPath) {
  const pdfDoc = await PDFDocument.load(fs.readFileSync(pdfPath), {
    ignoreEncryption: true,
    updateMetadata: false,
  });
  delete pdfDoc.context.trailerInfo.Info;
  pdfDoc.catalog.delete(PDFName.of("Metadata"));
  fs.writeFileSync(pdfPath, await pdfDoc.save({ updateMetadata: false }));
}
async function getPdfPageCount(file) {
  const bytes = fs.readFileSync(file);
  const pdf = await PDFDocument.load(bytes);
  return pdf.getPageCount();
}

function removeFileIfExists(file) {
  try {
    if (fs.existsSync(file)) fs.unlinkSync(file);
  } catch (err) {
    console.warn(`Could not remove file: ${file}: ${err.message}`);
  }
}

function formatDuration(ms) {
  const totalSeconds = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return minutes ? `${minutes}m ${seconds}s` : `${seconds}s`;
}
const SPINNER_FRAMES = ["⠋","⠙","⠹","⠸","⠼","⠴","⠦","⠧","⠇","⠏"];
let spinnerIndex = 0;
let currentStep = "initializing export";
const DASHBOARD_SEPARATOR = "──────────────────────────────────────────────";
const DASHBOARD_LINE_COUNT = 13;
const DASHBOARD_REFRESH_MS = 3000;
const dashboardState = {
  enabled: process.stdout.isTTY,
  rendered: false,
  lineCount: DASHBOARD_LINE_COUNT,
  mode: "Standard Export",
  operation: "Starting",
  thermalWarning: "",
  thermalDetails: "",
  lastSnapshot: null,
  lastRenderedAt: 0,
  resources: {
    ramUsedGb: null,
    ramTotalGb: null,
    swapUsedGb: null,
    swapTotalGb: null,
  },
  thermalAlertChunkKey: "",
};

const originalConsoleLog = console.log.bind(console);
const originalConsoleWarn = console.warn.bind(console);
const originalConsoleError = console.error.bind(console);

function clearDashboard() {
  if (!dashboardState.enabled || !dashboardState.rendered) return;
  process.stdout.write(`\x1b[${dashboardState.lineCount}A`);
  process.stdout.write("\x1b[J");
  dashboardState.rendered = false;
}

function drawDashboardIfDue(force = false) {
  if (!dashboardState.lastSnapshot) return;
  const now = Date.now();
  if (!force && now - dashboardState.lastRenderedAt < DASHBOARD_REFRESH_MS) return;
  renderDashboard(dashboardState.lastSnapshot);
  dashboardState.lastRenderedAt = now;
}

function dashboardAwareConsoleWrite(writeFn, args, forceRefresh = false) {
  if (!dashboardState.enabled) {
    writeFn(...args);
    return;
  }
  clearDashboard();
  writeFn(...args);
  if (dashboardState.lastSnapshot) {
    drawDashboardIfDue(forceRefresh);
  }
}

console.log = (...args) => dashboardAwareConsoleWrite(originalConsoleLog, args, false);
console.warn = (...args) => dashboardAwareConsoleWrite(originalConsoleWarn, args, true);
console.error = (...args) => dashboardAwareConsoleWrite(originalConsoleError, args, true);

function renderDashboard(snapshot) {
  if (!dashboardState.enabled) {
    // Non-TTY environments keep plain logs for CI files/pipes.
    process.stdout.write(`\r[${snapshot.spinner}] ${snapshot.percent}% ${snapshot.chunkLabel} ${snapshot.pageLabel} Elapsed:${snapshot.elapsedText} ETA:${snapshot.etaText} ${snapshot.speedText}${snapshot.stepLabel ? ` | ${snapshot.stepLabel}` : ""}${snapshot.thermalWarning}`);
    return;
  }

  if (dashboardState.rendered) {
    process.stdout.write(`\x1b[${dashboardState.lineCount}A`);
  }

  const lines = [
    DASHBOARD_SEPARATOR,
    `${snapshot.spinner}  Chunk:      ${snapshot.chunkValue}`,
    `Pages:      ${snapshot.pagesValue}`,
    `Progress:   ${snapshot.percent}%`,
    "",
    `Elapsed:    ${snapshot.elapsedText}`,
    `ETA:        ${snapshot.etaText}`,
    `Speed:      ${snapshot.speedText}`,
    `RAM:        ${snapshot.ramText}`,
    `Swap:       ${snapshot.swapText}`,
    `Mode:       ${dashboardState.mode}`,
    `Status:     ${dashboardState.operation}${dashboardState.thermalWarning && dashboardState.thermalDetails ? ` | ${dashboardState.thermalDetails}` : ""}`,
    DASHBOARD_SEPARATOR,
  ];

  process.stdout.write(`${lines.join("\n")}\n`);
  dashboardState.rendered = true;
}

function completeDashboard() {
  if (!dashboardState.enabled) {
    process.stdout.write("\n");
    return;
  }
  if (dashboardState.rendered) {
    clearDashboard();
  }
}

function setDashboardMode(mode, forceRender = true) {
  dashboardState.mode = mode;
  drawDashboardIfDue(forceRender);
}

function setDashboardOperation(operation, forceRender = true) {
  dashboardState.operation = operation;
  drawDashboardIfDue(forceRender);
}

function formatGigabytes(bytes) {
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

function readLinuxMemorySnapshot() {
  try {
    const raw = fs.readFileSync("/proc/meminfo", "utf8");
    const wanted = [
      "MemTotal",
      "MemAvailable",
      "SwapTotal",
      "SwapFree",
    ];
    const values = {};
    raw.split("\n").forEach((line) => {
      const match = line.match(/^(\w+):\s+(\d+)\s+kB$/);
      if (!match) return;
      const key = match[1];
      if (!wanted.includes(key)) return;
      values[key] = Number(match[2]) * 1024;
    });

    if (!values.MemTotal || !values.MemAvailable) return null;

    const memUsed = Math.max(0, values.MemTotal - values.MemAvailable);
    const swapTotal = values.SwapTotal || 0;
    const swapFree = values.SwapFree || 0;
    const swapUsed = Math.max(0, swapTotal - swapFree);

    return {
      ramUsedGb: formatGigabytes(memUsed),
      ramTotalGb: formatGigabytes(values.MemTotal),
      swapUsedGb: formatGigabytes(swapUsed),
      swapTotalGb: formatGigabytes(swapTotal),
    };
  } catch {
    return null;
  }
}

function updateDashboardResources() {
  const snapshot = readLinuxMemorySnapshot();
  if (!snapshot) return;
  dashboardState.resources = snapshot;
}

function formatSizeMb(bytes) {
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

function setCurrentStep(step, announce = true) {
  currentStep = step;
  setDashboardOperation(step, true);
  if (announce) {
    console.log(`[step] ${step}`);
  }
}

function renderProgressLine({
  completedChunks,
  totalChunks,
  chunkStart,
  chunkEnd,
  actualLastPage,
  startedAt,
  averageChunkTimeMs,
  inFlight = false,
  stepLabel = "",
  chunkStartedAtMs = 0,
  forceRender = false,
}) {
  const elapsedMs = Date.now() - startedAt;
  const safeAverageChunkMs = Number.isFinite(averageChunkTimeMs) && averageChunkTimeMs > 0
    ? averageChunkTimeMs
    : elapsedMs / Math.max(1, completedChunks || 1);
  const chunksRemaining = Math.max(totalChunks - completedChunks, 0);
  const estimatedRemainingMs = safeAverageChunkMs * chunksRemaining;
  const elapsedSeconds = elapsedMs / 1000;
  const exportedPages = completedChunks > 0
    ? ((completedChunks - 1) * CHUNK_SIZE) + (chunkEnd - chunkStart + 1)
    : 0;
  const spinner = SPINNER_FRAMES[spinnerIndex++ % SPINNER_FRAMES.length];
  const pagesPerMinute = elapsedSeconds > 0
    ? (exportedPages / elapsedSeconds) * 60
    : 0;
  const progress = totalChunks
    ? completedChunks / totalChunks
    : 0;
  const percent = (progress * 100).toFixed(1);
  const currentChunkElapsedMs = inFlight && chunkStartedAtMs > 0
    ? Date.now() - chunkStartedAtMs
    : 0;
  const baselineChunkMs = Number.isFinite(averageChunkTimeMs) && averageChunkTimeMs > 0
    ? averageChunkTimeMs
    : 0;
  const slowdownFactor = baselineChunkMs > 0 ? currentChunkElapsedMs / baselineChunkMs : 0;
  const slowdownPercent = baselineChunkMs > 0
    ? ((currentChunkElapsedMs - baselineChunkMs) / baselineChunkMs) * 100
    : 0;
  const thermalWarning = inFlight && completedChunks >= 1 && slowdownFactor >= 1.6
    ? "Thermal slowdown suspected"
    : "";
  const thermalChunkKey = `${completedChunks + 1}:${chunkStart}-${chunkEnd}`;
  if (thermalWarning) {
    dashboardState.thermalDetails =
      `Chunk average: ${formatDuration(baselineChunkMs)} | ` +
      `Current chunk: ${formatDuration(currentChunkElapsedMs)} | ` +
      `${Math.round(Math.max(0, slowdownPercent))}% slower than baseline`;
    if (dashboardState.thermalAlertChunkKey !== thermalChunkKey) {
      dashboardState.thermalAlertChunkKey = thermalChunkKey;
      console.warn(
        "Thermal slowdown suspected\n" +
        `Chunk average: ${formatDuration(baselineChunkMs)}\n` +
        `Current chunk: ${formatDuration(currentChunkElapsedMs)}\n` +
        `${Math.round(Math.max(0, slowdownPercent))}% slower than baseline`
      );
    }
  } else {
    dashboardState.thermalDetails = "";
  }
  dashboardState.thermalWarning = thermalWarning;
  if (stepLabel) {
    setDashboardOperation(stepLabel, false);
  }
  const chunkCurrent = Math.min(completedChunks + (inFlight ? 1 : 0), totalChunks);

  const memory = dashboardState.resources;
  dashboardState.lastSnapshot = {
    spinner,
    percent,
    chunkLabel: `Chunk ${chunkCurrent}/${totalChunks}${inFlight ? "*" : ""}`,
    pageLabel: `Pages ${chunkStart}-${chunkEnd}/${actualLastPage}`,
    chunkValue: `${chunkCurrent} / ${totalChunks}${inFlight ? " *" : ""}`,
    pagesValue: `${chunkStart}-${chunkEnd} / ${actualLastPage}`,
    elapsedText: formatDuration(elapsedMs),
    etaText: formatDuration(estimatedRemainingMs),
    speedText: `${pagesPerMinute.toFixed(1)} p/min`,
    ramText: memory.ramUsedGb && memory.ramTotalGb
      ? `${memory.ramUsedGb} / ${memory.ramTotalGb}`
      : "n/a",
    swapText: memory.swapUsedGb && memory.swapTotalGb
      ? `${memory.swapUsedGb} / ${memory.swapTotalGb}`
      : "n/a",
    stepLabel,
    thermalWarning,
  };
  drawDashboardIfDue(forceRender);
}

function getChunkCount(startPage, endPage, chunkSize) {
  return Math.ceil((endPage - startPage + 1) / chunkSize);
}
process.on("SIGINT", async () => {
  console.log("\nInterrupt received. Cleaning up...");
  console.error(`[debug] Last step before interrupt: ${currentStep}`);

  try {
    if (bakeContext) await bakeContext.close().catch(() => {});
    if (context) await context.close().catch(() => {});
    if (browser) await browser.close().catch(() => {});
  } catch {}

  process.exit(1);
});
let browser = null;
let context = null;
let bakeContext = null; // separate high-DPR context for Pass A screenshots
(async () => {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  setCurrentStep("preparing export environment");

  // Start a private HTTP server to avoid VS Code Live Server interference.
  // Live Server reloads the page whenever files change in the project directory
  // (including when PDF chunks are written to exports/), which interrupts
  // Playwright's page.pdf() calls mid-export causing "Printing failed" errors.
  let ownServerProcess = null;
  let effectiveUrl = PDF_URL;
  if (START_OWN_SERVER) {
    setCurrentStep("starting local export server");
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
    console.log("Waiting 30 seconds for the server and page render to settle before export...");
    await new Promise((resolve) => setTimeout(resolve, 30000));
  }
  const partFiles = [];
  let actualLastPage = 0;
  let expectedMergedPages = 0;
  const exportStartedAt = Date.now();
  const effectiveExportUrl = withExportModeQuery(effectiveUrl);

  try {
  setCurrentStep("launching browser");
  console.log(`Opening: ${effectiveExportUrl}`);

  const launchOptions = {
    headless: true,
    args: [
      // In Linux containers (e.g. Crostini), /dev/shm is limited to ~64 MB.
      // Chromium uses shared memory heavily during PDF rendering; without this
      // flag the renderer process crashes immediately ("Target crashed").
      "--disable-dev-shm-usage",
      "--no-sandbox",
    ],
  };
  try {
    browser = await chromium.launch(launchOptions);
  } catch (err) {
    if (shouldAutoInstallPlaywright(err) && installPlaywrightChromium()) {
      browser = await chromium.launch(launchOptions);
    } else {
      throw err;
    }
  }
  // Main context always at 1x — PDF generation does not benefit from a high
  // device scale factor, and loading all pages at 3.125x exhausts RAM.
  // Pass A screenshots use a separate bakeContext at BAKE_SCALE (see below).
  context = await browser.newContext({
    viewport: { width: EXPORT_VIEWPORT_WIDTH, height: EXPORT_VIEWPORT_HEIGHT },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();

  page.on("console", (msg) => {
    const msgType = msg.type();
    if (VERBOSE || msgType === "warning" || msgType === "error" || msgType === "assert") {
      console.log(`[browser:${msgType}] ${msg.text()}`);
    }
  });

  page.on("pageerror", (err) => {
    console.error("[page error]", err);
  });

  setCurrentStep("loading renderable pages");
  const totalPages = await loadRenderablePage(page, effectiveExportUrl);
  if (!totalPages) {
    throw new Error("No printable pages were rendered.");
  }
  await injectExportTrimStyle(page);

  const markResult = await markVisiblePages(page, EXPORT_SOURCE);
  const pageMap = await collectPageIndexMap(page, EXPORT_SOURCE);
  if (!Array.isArray(pageMap) || pageMap.length === 0) {
    throw new Error("Could not build visible page map for export range resolution.");
  }

  const resolvedRange = resolveRangeByMode(pageMap, START_PAGE, END_PAGE, PAGE_RANGE_MODE);
  console.log(`Export source mode: ${markResult.sourceUsed} (configured: ${normalizeExportSource(EXPORT_SOURCE)})`);
  logResolvedRange(pageMap, START_PAGE, END_PAGE, resolvedRange);

const computedEnd = Math.min(resolvedRange.end, totalPages);
const computedStart = Math.max(1, resolvedRange.start);

const exportPages = MAX_PAGES
  ? Math.min(computedEnd, MAX_PAGES)
  : computedEnd;

console.log(`Rendered pages (visible): ${totalPages}`);
console.log(`Exporting pages ${computedStart}–${exportPages} in chunks of ${CHUNK_SIZE}...`);

let bakeCaptureScale = 1;
if (BAKED_ART) {
  setDashboardMode("Baked-Art Pass A/B");
  setCurrentStep("configuring baked-art capture context");
  const firstPageSize = await getVisiblePageSize(page);
  if (!firstPageSize || !firstPageSize.width || !firstPageSize.height) {
    throw new Error("Could not determine rendered page size for baked-art mode.");
  }
const effectiveTargetWidth = TRIM_SCALE_PLAN.trimPixelSize.width;
const effectiveTargetHeight = TRIM_SCALE_PLAN.trimPixelSize.height;
  bakeCaptureScale = Math.max(
    effectiveTargetWidth / firstPageSize.width,
    effectiveTargetHeight / firstPageSize.height
  );
  fs.mkdirSync(BAKE_DIR, { recursive: true });
  const qualityNote = BAKE_FORMAT === "jpeg" ? `, quality=${BAKE_QUALITY}` : "";
  console.log(`Baked-art mode enabled:`);
  console.log(`  Format:              ${BAKE_FORMAT}${qualityNote}`);
  console.log(`  DPI:                 ${BAKE_DPI}`);
  console.log(`  Capture scale:       ${bakeCaptureScale.toFixed(6)} (derived from trim crop + DPI target)`);
  console.log(`  CSS page size:       ${firstPageSize.width.toFixed(3)}×${firstPageSize.height.toFixed(3)}px`);
  console.log(`  Target trim pixels:  ${TRIM_SCALE_PLAN.trimPixelSize.width}×${TRIM_SCALE_PLAN.trimPixelSize.height}px`);
  console.log(`  Baked plate pixels:  ${effectiveTargetWidth}×${effectiveTargetHeight}px`);
  console.log(`  Bake dir:            ${BAKE_DIR}`);
  console.log(`  Plates:              opaque RGB (alpha composited before encode — no smask)`);
}

let bakePage = null;
let totalBakePages = 0;
let passBPageCount = totalPages;
let bakedArtEnabled = BAKED_ART;

if (bakedArtEnabled) {
  // Create a dedicated browser context for Pass A screenshot capture.
  // Key: viewport is set to match exactly one book page. Chromium uses lazy
  // tile rasterization — only content near the viewport is rasterized at full
  // DPI. A page-matched viewport means ~33 MB of high-DPR surface per
  // screenshot rather than loading all 246 pages at 3.125x simultaneously
  // (~8 GB). This prevents OOM crashes on memory-constrained systems.
  //
  // The bakePage is loaded ONCE and reused across all chunks. Per-chunk
  // reloads for Pass A are no longer needed.
  const bakePageSize = await getVisiblePageSize(page);
  if (!bakePageSize || !bakePageSize.width || !bakePageSize.height) {
    throw new Error("[baked-art] Could not determine page size for bake context viewport.");
  }
  const bakeViewW = Math.round(bakePageSize.width);
  const bakeViewH = Math.ceil(bakePageSize.height);
  bakeContext = await browser.newContext({
    viewport: { width: bakeViewW, height: bakeViewH },
    deviceScaleFactor: bakeCaptureScale,
  });
  // Optional legacy override for teams that explicitly want bake plates to use
  // 1200px-derived typography metrics. Disabled by default because forcing
  // different CSS metrics in Pass A can change pagination versus Pass B.
  if (BAKE_FORCE_1200_METRICS) {
    await bakeContext.route(/\/styles\.css(\?.*)?$/, async (route) => {
      const response = await route.fetch();
      const css = await response.text();
      const override = [
        "",
        "/* bake-context metrics override: force fluid type scale to 1200px-viewport values */",
        ":root {",
        "  --base-size: 17px;",
        "  --step--1:   15.2px;",
        "  --step-1:    20.8px;",
        "  --step-2:    27.6px;",
        "  --step-3:    36.4px;",
        "}",
      ].join("\n");
      await route.fulfill({
        status: 200,
        headers: { "content-type": "text/css; charset=utf-8" },
        body: css + override,
      });
    });
    console.log("  [baked-art] Legacy 1200px metrics override: enabled for Pass A capture.");
  }
  bakePage = await bakeContext.newPage();
  bakePage.on("console", (msg) => {
    const msgType = msg.type();
    if (VERBOSE || msgType === "warning" || msgType === "error" || msgType === "assert") {
      console.log(`[bake:${msgType}] ${msg.text()}`);
    }
  });
  bakePage.on("pageerror", (err) => { console.error("[bake page error]", err); });
  if (VERBOSE) {
    console.log(`  Bake viewport:       ${bakeViewW}\u00d7${bakeViewH} CSS px (page-matched \u2014 bounds DPR raster surface to one page at a time)`);
    console.log(`Loading baked-art capture page (one load shared across all chunks)...`);
  }
  totalBakePages = await loadRenderablePage(bakePage, effectiveExportUrl);
  await injectExportTrimStyle(bakePage);
  if (VERBOSE) {
    console.log(`  [baked-art] Bake page loaded: ${totalBakePages} pages`);
  }
}

actualLastPage = exportPages;
if (bakedArtEnabled) {
  setDashboardMode("Baked-Art Pass A/B");
} else {
  setDashboardMode("Standard Export");
}
removeFileIfExists(OUTPUT_FILE);
removeFileIfExists(OUTPUT_FILE.replace(/\.pdf$/i, ".merging.pdf"));

const totalChunks = getChunkCount(computedStart, actualLastPage, CHUNK_SIZE);
let completedChunks = 0;
let totalChunkTimeMs = 0;
for (let start = computedStart; start <= actualLastPage; start += CHUNK_SIZE) {
  const chunkStartedAt = Date.now();
  let end = Math.min(start + CHUNK_SIZE - 1, actualLastPage);
    setCurrentStep(`processing chunk ${completedChunks + 1}/${totalChunks} (pages ${start}-${end})`);
    const liveProgressTick = (forceRender = false) => {
      renderProgressLine({
        completedChunks,
        totalChunks,
        chunkStart: start,
        chunkEnd: end,
        actualLastPage,
        startedAt: exportStartedAt,
        averageChunkTimeMs: completedChunks > 0 ? totalChunkTimeMs / completedChunks : 0,
        inFlight: true,
        stepLabel: currentStep,
        chunkStartedAtMs: chunkStartedAt,
        forceRender,
      });
    };
    liveProgressTick(true);
    const progressTimer = setInterval(liveProgressTick, PROGRESS_UPDATE_MS);
    const partFile = path.join(
      OUTPUT_DIR,
      `book.part-${String(start).padStart(3, "0")}-${String(end).padStart(3, "0")}.pdf`
    );

    let exported = false;
    let singlePageFailed = false;
    try {

    if (bakedArtEnabled) {
      try {
        const fmtNote = BAKE_FORMAT === "jpeg" ? ` (JPEG quality=${BAKE_QUALITY})` : " (PNG lossless)";
        setDashboardMode("Baked-Art Pass A");
        setDashboardOperation(`Capturing page plates (${start}-${end})`);
        console.log(`Baked-art Pass A (pages ${start}-${end}): capturing plates${fmtNote}...`);
        // bakePage was loaded once before the chunk loop in a separate page-matched
        // viewport context at BAKE_SCALE. No per-chunk reload needed — suppressing
        // and restoring text ink leaves the page in its original state between chunks.
        if (VERBOSE) {
          console.log(`  [baked-art] Pass A page count: ${totalBakePages}`);
        }
        if (totalBakePages < start) {
          console.warn(`Chunk start ${start} is beyond rendered page count ${totalBakePages}. Stopping export.`);
          actualLastPage = start - 1;
          break;
        }
        end = Math.min(end, totalBakePages);
        await bakeArtPlatesForChunk(bakePage, start, end, BAKE_FORMAT, BAKE_DIR, BAKE_QUALITY);

  setDashboardMode("Baked-Art Pass B");
        setDashboardOperation(`Applying baked plates (${start}-${end})`);
        console.log(`Baked-art Pass B (pages ${start}-${end}): applying plates, suppressing original art layers, keeping live text...`);
        const passBPages = passBPageCount;
        if (VERBOSE) {
          console.log(`  [baked-art] Pass B page count: ${passBPages}`);
        }
        if (totalBakePages !== passBPages) {
          console.warn(
            `  [baked-art] WARNING: Pass A page count (${totalBakePages}) differs from Pass B (${passBPages}). ` +
            "Layout geometry may not be identical between passes — art/text alignment may drift."
          );
        }
        if (passBPages < start) {
          console.warn(`Chunk start ${start} is beyond rendered page count ${passBPages}. Stopping export.`);
          actualLastPage = start - 1;
          break;
        }
        end = Math.min(end, passBPages);

        // Measure key layout anchor positions before art suppression so we can
        // detect any geometry shift caused by the suppression CSS.
        await markVisiblePages(page, EXPORT_SOURCE);
        const anchorsBefore = await measureAnchorOffsets(page, start, end);

        await applyBakedPlatesForChunk(page, start, end, BAKE_FORMAT, BAKE_DIR);
        if (VERBOSE) {
          console.log(`  Pass B ready: baked plates applied, original visual layers suppressed, text nodes live.`);
        }

        // Re-measure anchors after suppression and warn on any layout shift.
        const anchorsAfter = await measureAnchorOffsets(page, start, end);
        const anchorDrifts = compareAnchorOffsets(anchorsBefore, anchorsAfter);
        if (anchorDrifts.length > 0) {
          console.warn(
            `  [baked-art] ALIGNMENT DRIFT DETECTED: ${anchorDrifts.length} element(s) shifted >1px after art suppression:`
          );
          anchorDrifts.slice(0, 10).forEach((d) => {
            const ts = d.topDrift >= 0 ? "+" : "";
            const ls = d.leftDrift >= 0 ? "+" : "";
            console.warn(`    Page ${d.page} ${d.label}: top ${ts}${d.topDrift}px  left ${ls}${d.leftDrift}px`);
          });
          if (anchorDrifts.length > 10) {
            console.warn(`    ... and ${anchorDrifts.length - 10} more.`);
          }
        } else {
          if (VERBOSE) {
            console.log(`  [baked-art] Anchor check: no layout drift detected (all elements within 1px).`);
          }
        }

        await verifyBakedPlatesBeforePdf(page, start, end, BAKE_DEBUG);
      } catch (bakeErr) {
        const message = bakeErr && bakeErr.message ? bakeErr.message : String(bakeErr);
        console.warn(`[baked-art] ${message}`);
        if (!BAKE_ALLOW_FALLBACK) {
          throw new Error(
            `[baked-art] Baked capture failed and fallback is disabled (bakeAllowFallback=false). ` +
            `Aborting export to avoid generating non-baked output. Root error: ${message}`
          );
        }
        console.warn("[baked-art] Falling back to non-baked export mode for remaining chunks.");
        bakedArtEnabled = false;
        setDashboardMode("Fallback Export");
        setCurrentStep(`fallback export without baked-art for pages ${start}-${end}`);
        if (bakeContext) {
          await bakeContext.close().catch(() => {});
          bakeContext = null;
        }
        bakePage = null;
        totalBakePages = 0;
        const fallbackPageCount = await loadRenderablePage(page, effectiveExportUrl);
        await injectExportTrimStyle(page);
        passBPageCount = fallbackPageCount;
        await markVisiblePages(page, EXPORT_SOURCE);
        if (fallbackPageCount < start) {
          actualLastPage = start - 1;
          break;
        }
        end = Math.min(end, fallbackPageCount);
      }
    }

    while (!exported && !singlePageFailed && end >= start) {
      try {
        setDashboardMode(bakedArtEnabled ? "Baked-Art PDF Print" : "Standard PDF Print");
        setDashboardOperation(`Printing pages ${start}-${end}`);
        await page.pdf({
          path: partFile,
          printBackground: true,
          preferCSSPageSize: true,
          scale: APPLY_TRIM_SCALING ? TRIM_SCALE_PLAN.printScaleFromFit : 1,
          margin: {
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
          },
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
  expectedMergedPages += end - start + 1;
  partFiles.push(partFile);

  const chunkFileSizeBytes = fs.existsSync(partFile) ? fs.statSync(partFile).size : 0;

  const chunkTimeMs = Date.now() - chunkStartedAt;
  completedChunks += 1;
  totalChunkTimeMs += chunkTimeMs;
  const averageChunkTimeMs = totalChunkTimeMs / completedChunks;
  updateDashboardResources();

  const elapsedSinceStartMs = Date.now() - exportStartedAt;
  const averageSpeedPpm = elapsedSinceStartMs > 0
    ? (expectedMergedPages / (elapsedSinceStartMs / 1000)) * 60
    : 0;

  console.log(`Chunk ${completedChunks}/${totalChunks} Complete`);
  console.log(`Pages: ${start}-${end}`);
  console.log(`Time: ${formatDuration(chunkTimeMs)}`);
  console.log(`Output Size: ${formatSizeMb(chunkFileSizeBytes)}`);
  console.log(`Average Speed: ${averageSpeedPpm.toFixed(2)} p/min`);

  renderProgressLine({
    completedChunks,
    totalChunks,
    chunkStart: start,
    chunkEnd: end,
    actualLastPage,
    startedAt: exportStartedAt,
    averageChunkTimeMs,
    inFlight: false,
    stepLabel: currentStep,
    chunkStartedAtMs: chunkStartedAt,
    forceRender: true,
  });
}
    } finally {
      clearInterval(progressTimer);
    }
  }
completeDashboard();
} finally {
    if (bakeContext) await bakeContext.close().catch(() => {});
    if (context) await context.close().catch(() => {});
    if (browser) await browser.close().catch(() => {});
    if (ownServerProcess) {
      ownServerProcess.kill();
      ownServerProcess = null;
    }
  }
  if (partFiles.length === 0) {
    throw new Error("No pages were exported.");
  }

  setDashboardMode("Final Merge");
  setDashboardOperation(`Merging ${partFiles.length} chunks`);
  let mergedWithGhostscript = false;
  if (OPTIMIZE) {
    console.log(`Merging ${partFiles.length} chunks and optimizing with Ghostscript...`);
    mergedWithGhostscript = mergeWithGhostscript(
      partFiles,
      OUTPUT_FILE,
      true,
      OPTIMIZE_QUALITY,
      OPTIMIZE_IMAGE_RESOLUTION_DPI
    );
    if (!mergedWithGhostscript) {
      console.warn("Falling back to pdf-lib merge; Ghostscript optimization was skipped.");
    }
  }
  if (!mergedWithGhostscript) {
    console.log(`Merging ${partFiles.length} chunks with pdf-lib...`);
    await mergePdfParts(partFiles, OUTPUT_FILE);
  }

  if (!fs.existsSync(OUTPUT_FILE)) {
    throw new Error("No merged PDF was created.");
  }

  if (STRIP_PDF_METADATA) {
    await stripPdfMetadata(OUTPUT_FILE);
    console.log("Removed PDF Info and XMP metadata for the print profile.");
  }

  const actualMergedPages = await getPdfPageCount(OUTPUT_FILE);
  if (actualMergedPages !== expectedMergedPages) {
    throw new Error(
      `Merged PDF page count mismatch. Expected ${expectedMergedPages}, got ${actualMergedPages}. ` +
      "Intermediate chunks have been kept for debugging."
    );
  }

  if (DELETE_CHUNKS) {
    for (const partFile of partFiles) {
      removeFileIfExists(partFile);
    }
  }

const finalSize = fs.statSync(OUTPUT_FILE).size;
console.log(
  `Export completed in ${formatDuration(Date.now() - exportStartedAt)}`
);
console.log(`Final PDF: ${(finalSize / 1024 / 1024).toFixed(2)} MB`);

  console.log(`Done: ${OUTPUT_FILE}`);
})().catch((err) => {
  console.error("PDF export failed:");
  console.error(`[debug] Last step: ${currentStep}`);
  console.error(err);
  process.exit(1);
});
