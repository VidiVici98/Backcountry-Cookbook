/**
 * capture-rendered-sizes.js
 *
 * Renders the cookbook in Chromium (Playwright), measures the actual rendered
 * dimensions of every <img> element and CSS background-image in every .page,
 * then writes the results to reports/rendered-image-sizes.json.
 *
 * Target-size maths (print-first, 300 PPI):
 *   96 CSS px = 1 inch
 *   required_px  = css_px × (300 / 96)  = css_px × 3.125   (exact 300 PPI)
 *   recommended_px = required_px × 1.05                      (5 % headroom)
 *   Both values are rounded to the nearest integer.
 *
 * Usage:
 *   node scripts/capture-rendered-sizes.js [--url=http://localhost:5500]
 *
 * Requires a running local server before invocation:
 *   npx http-server -p 5500
 *
 * Outputs:
 *   reports/rendered-image-sizes.json
 */

"use strict";

const { chromium } = require("playwright");
const fs   = require("fs");
const path = require("path");

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------
const EXPORT_CONFIG_FILE   = path.join(__dirname, "..", "config", "export-pdf.config.json");
const OUTPUT_FILE          = path.join(process.cwd(), "reports", "rendered-image-sizes.json");

const PRINT_DPI            = 300;
const SCREEN_DPI           = 96;
const SCALE_FACTOR         = PRINT_DPI / SCREEN_DPI;   // 3.125
const HEADROOM             = 1.05;

// Stabilisation mirrors generate-page-map.js so layout is complete before capture.
const MAX_STABILIZE_CHECKS  = 120;
const STABILIZE_INTERVAL_MS = 2000;
const REQUIRED_STABLE_CHECKS = 4;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function loadJSON(filePath, label) {
  if (!fs.existsSync(filePath)) throw new Error(`${label} not found: ${filePath}`);
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (err) {
    throw new Error(`Could not parse ${label}: ${err.message}`);
  }
}

async function waitForStablePageCount(page) {
  let previous = -1;
  let stableChecks = 0;
  for (let i = 0; i < MAX_STABILIZE_CHECKS; i++) {
    const count = await page.evaluate(
      () => document.querySelectorAll("section.page").length
    );
    if (count > 0 && count === previous) {
      stableChecks++;
      if (stableChecks >= REQUIRED_STABLE_CHECKS) return count;
    } else {
      stableChecks = 0;
      previous = count;
    }
    await page.waitForTimeout(STABILIZE_INTERVAL_MS);
  }
  return await page.evaluate(() => document.querySelectorAll("section.page").length);
}

/** Convert a URL or relative src to a normalised path fragment for matching. */
function normaliseSrc(src, origin) {
  if (!src) return null;
  try {
    const u = new URL(src, origin);
    // Strip scheme + host; return the pathname (e.g. /assets/images/foo.png)
    return decodeURIComponent(u.pathname);
  } catch {
    return src;
  }
}

/**
 * Extract the url(...) value from a CSS background-image string.
 * Returns null if none found.
 */
function extractBgUrl(bgImage) {
  if (!bgImage || bgImage === "none") return null;
  const m = bgImage.match(/url\(["']?([^"')]+)["']?\)/);
  return m ? m[1] : null;
}

function calcTargets(cssW, cssH) {
  const reqW = Math.round(cssW * SCALE_FACTOR);
  const reqH = Math.round(cssH * SCALE_FACTOR);
  return {
    required_width:     reqW,
    required_height:    reqH,
    recommended_width:  Math.round(reqW * HEADROOM),
    recommended_height: Math.round(reqH * HEADROOM),
    rendered_css_width:  cssW,
    rendered_css_height: cssH,
    rendered_inches_w:   +(cssW / SCREEN_DPI).toFixed(4),
    rendered_inches_h:   +(cssH / SCREEN_DPI).toFixed(4),
  };
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
(async () => {
  // --- CLI args ---
  const args   = process.argv.slice(2);
  const urlArg = args.find((a) => a.startsWith("--url="));

  let bookUrl;
  if (urlArg) {
    bookUrl = urlArg.split("=")[1];
  } else {
    let exportConfig = {};
    try { exportConfig = loadJSON(EXPORT_CONFIG_FILE, "export config"); } catch { /* ok */ }
    bookUrl = exportConfig.url || "http://localhost:5500";
  }

  console.log(`Capturing rendered image sizes from: ${bookUrl}`);
  const timestamp = new Date().toISOString();

  // --- Launch Playwright ---
  const browser = await chromium.launch({ headless: true });
  const browserPage = await browser.newPage({ viewport: { width: 1200, height: 1600 } });

  browserPage.on("console", (msg) => {
    if (msg.type() === "error") console.error(`[browser:error] ${msg.text()}`);
  });

  console.log("Loading page...");
  await browserPage.goto(bookUrl, { waitUntil: "domcontentloaded", timeout: 180000 });
  await browserPage.emulateMedia({ media: "print" });

  // Wait for fonts
  await browserPage.evaluate(async () => {
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
  });

  // Wait for images to load
  await browserPage.evaluate(async () => {
    const images = Array.from(document.images || []);
    await Promise.all(images.map((img) => {
      if (img.complete) return Promise.resolve();
      return new Promise((r) => { img.onload = r; img.onerror = r; });
    }));
  });

  console.log("Waiting for stable page count...");
  const totalPages = await waitForStablePageCount(browserPage);
  if (!totalPages) throw new Error("No pages were rendered.");
  console.log(`Rendered pages: ${totalPages}`);

  const origin = bookUrl.replace(/\/$/, "");

  // --- Collect image usage data ---
  const rawUsages = await browserPage.evaluate((originArg) => {
    const usages = [];

    /**
     * Extract the url() value from a CSS background-image string.
     * Needed here too (browser context).
     */
    function extractBgUrlBrowser(bgImage) {
      if (!bgImage || bgImage === "none") return null;
      const m = bgImage.match(/url\(["']?([^"')]+)["']?\)/);
      return m ? m[1] : null;
    }

    function normSrc(src) {
      if (!src) return null;
      try {
        const u = new URL(src, originArg);
        return decodeURIComponent(u.pathname);
      } catch {
        return src;
      }
    }

    const pages = Array.from(document.querySelectorAll("section.page"));

    pages.forEach((pageEl, pageIdx) => {
      const pageId   = pageEl.id || null;
      const pageNum  = pageIdx + 1;

      // --- <img> elements ---
      const imgs = Array.from(pageEl.querySelectorAll("img"));
      imgs.forEach((img) => {
        const rect = img.getBoundingClientRect();
        const cssW  = Math.round(rect.width);
        const cssH  = Math.round(rect.height);
        if (cssW === 0 && cssH === 0) return; // invisible / not rendered

        const src = normSrc(img.src || img.getAttribute("src"));
        if (!src) return;

        // Block identifier: walk up to find a block class
        let blockId = null;
        let el = img.parentElement;
        while (el && el !== pageEl) {
          if (el.id) { blockId = el.id; break; }
          if (el.dataset && el.dataset.blockId) { blockId = el.dataset.blockId; break; }
          el = el.parentElement;
        }

        usages.push({
          src,
          source_type: "img",
          rendered_css_width:  cssW,
          rendered_css_height: cssH,
          page_number:  pageNum,
          page_id:      pageId,
          block_id:     blockId,
        });
      });

      // --- CSS background-image elements (limit to known image-bearing classes) ---
      const bgCandidates = Array.from(
        pageEl.querySelectorAll("*")
      ).filter((el) => {
        const style = window.getComputedStyle(el);
        const bg = style.backgroundImage;
        return bg && bg !== "none" && bg.includes("url(");
      });

      bgCandidates.forEach((el) => {
        const style  = window.getComputedStyle(el);
        const bgSrc  = extractBgUrlBrowser(style.backgroundImage);
        if (!bgSrc) return;

        const normalisedSrc = normSrc(bgSrc);
        if (!normalisedSrc) return;

        // Skip data URIs (inline svgs, etc.)
        if (normalisedSrc.startsWith("data:")) return;

        const rect = el.getBoundingClientRect();
        const cssW = Math.round(rect.width);
        const cssH = Math.round(rect.height);
        if (cssW === 0 && cssH === 0) return;

        usages.push({
          src: normalisedSrc,
          source_type: "background-image",
          rendered_css_width:  cssW,
          rendered_css_height: cssH,
          page_number:  pageNum,
          page_id:      pageId,
          block_id:     el.id || null,
        });
      });
    });

    return usages;
  }, origin);

  await browser.close();

  console.log(`Found ${rawUsages.length} image usages across ${totalPages} pages.`);

  // --- Group by normalised src path (keep all usages; annotate largest) ---
  /** @type {Map<string, object[]>} */
  const byPath = new Map();
  for (const usage of rawUsages) {
    const key = usage.src;
    if (!byPath.has(key)) byPath.set(key, []);
    byPath.get(key).push(usage);
  }

  const images = [];
  for (const [src, usageList] of byPath) {
    // Largest rendered area determines the print target
    let largest = usageList[0];
    for (const u of usageList) {
      if (u.rendered_css_width * u.rendered_css_height >
          largest.rendered_css_width * largest.rendered_css_height) {
        largest = u;
      }
    }

    const targets = calcTargets(largest.rendered_css_width, largest.rendered_css_height);

    const multipleRenderSizes = usageList.some(
      (u) => u.rendered_css_width !== largest.rendered_css_width ||
             u.rendered_css_height !== largest.rendered_css_height
    );

    images.push({
      src,
      // Sizing from largest render context
      ...targets,
      largest_render_page:    largest.page_number,
      largest_render_page_id: largest.page_id,
      multiple_render_sizes:  multipleRenderSizes,
      usage_count:            usageList.length,
      usages: usageList.map((u) => ({
        page_number: u.page_number,
        page_id:     u.page_id,
        block_id:    u.block_id,
        source_type: u.source_type,
        rendered_css_width:  u.rendered_css_width,
        rendered_css_height: u.rendered_css_height,
      })),
    });
  }

  // Sort by src path for stable diffs
  images.sort((a, b) => a.src.localeCompare(b.src));

  const output = {
    schema_version: 1,
    generated:      timestamp,
    book_url:       bookUrl,
    total_pages:    totalPages,
    scale_factor:   SCALE_FACTOR,
    headroom:       HEADROOM,
    images,
  };

  // Ensure reports/ dir exists
  const reportsDir = path.dirname(OUTPUT_FILE);
  if (!fs.existsSync(reportsDir)) fs.mkdirSync(reportsDir, { recursive: true });

  fs.writeFileSync(OUTPUT_FILE, JSON.stringify(output, null, 2) + "\n", "utf8");
  console.log(`\nWrote ${images.length} image records to: ${OUTPUT_FILE}`);

  // --- Print summary ---
  const multiCount = images.filter((i) => i.multiple_render_sizes).length;
  if (multiCount > 0) {
    console.log(`  ${multiCount} image(s) rendered at multiple sizes — largest used for targets.`);
  }
})();
