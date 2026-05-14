/**
 * generate-page-map.js
 *
 * Renders the book in Chromium (Playwright), extracts the ordered list of
 * rendered .page elements and their stable DOM ids, then cross-references
 * with the manifest (data/index.json) to produce a structured page map.
 *
 * Outputs:
 *   docs/pdf-page-map.json   Machine-readable page map (used by apply-pdf-bookmarks.js)
 *   docs/pdf-page-map.md     Human-readable table for review
 *
 * Usage:
 *   node scripts/generate-page-map.js [--url=http://localhost:5500]
 *
 * The URL must serve the rendered book (same as the export URL). Run a local
 * server first: npx http-server -p 5500
 *
 * Page numbers in the output map reflect the order of rendered DOM pages,
 * which matches the PDF page order when no pages are skipped during export.
 * If MAX_PAGES is used during export, the page numbers are still accurate
 * for the pages that were included.
 */

const { chromium } = require("playwright");
const fs   = require("fs");
const path = require("path");

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------
const EXPORT_CONFIG_FILE   = path.join(__dirname, "..", "config", "export-pdf.config.json");
const METADATA_CONFIG_FILE = path.join(process.cwd(), "config", "pdf-metadata.json");
const MANIFEST_FILE        = path.join(process.cwd(), "data", "index.json");
const PAGE_MAP_JSON        = path.join(process.cwd(), "docs", "pdf-page-map.json");
const PAGE_MAP_MD          = path.join(process.cwd(), "docs", "pdf-page-map.md");

function loadJSON(filePath, label) {
  if (!fs.existsSync(filePath)) throw new Error(`${label} not found: ${filePath}`);
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (err) {
    throw new Error(`Could not parse ${label}: ${err.message}`);
  }
}

// ---------------------------------------------------------------------------
// Slug helpers — mirror app.js so IDs match exactly
// ---------------------------------------------------------------------------
function generateSlug(str) {
  return String(str)
    .toLowerCase()
    .replace(/['']/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function entryFileSlug(entry) {
  if (entry.file) {
    return entry.file.replace(/\\/g, "/").split("/").pop().replace(/\.json$/i, "");
  }
  return generateSlug(entry.title || "");
}

function buildEntryPageId(entry) {
  switch (entry.type) {
    case "recipe":          return `recipe--${entryFileSlug(entry)}`;
    case "content":         return `content--${entryFileSlug(entry)}`;
    case "cover":
    case "chapter-cover":   return `cover--${entryFileSlug(entry)}`;
    case "chapter-divider": return `chapter--${generateSlug(entry.title || "")}`;
    case "toc":             return "toc";
    case "reference":       return "reference";
    case "index":           return `index--${entryFileSlug(entry)}`;
    case "section-divider": return `section--${entryFileSlug(entry)}`;
    case "continuation":    return `recipe--${entryFileSlug(entry)}--field-guide`;
    default:                return `page--${entryFileSlug(entry)}`;
  }
}

// ---------------------------------------------------------------------------
// Determine whether an entry should appear in PDF sidebar bookmarks
// and at what depth (1 = top level, 2 = under a chapter)
// ---------------------------------------------------------------------------
function bookmarkInfo(entry, includeRecipes) {
  switch (entry.type) {
    case "chapter-cover":   return { inBookmarks: true,  depth: 1 };
    case "toc":             return { inBookmarks: true,  depth: 1 };
    case "chapter-divider": return { inBookmarks: true,  depth: 1 };
    case "cover":           return { inBookmarks: false, depth: 2 }; // chapter image cover — skipped; chapter-divider is the nav target
    case "content":         return { inBookmarks: true,  depth: 2 };
    case "index":           return { inBookmarks: true,  depth: 1 }; // index pages — top-level bookmarks
    case "recipe":          return { inBookmarks: includeRecipes === true, depth: 2 }; // off by default; enable via build.includeRecipeBookmarks
    case "reference":       return { inBookmarks: true,  depth: 1 };
    case "continuation":    return { inBookmarks: false, depth: 2 }; // field-guide continuations excluded
    default:                return { inBookmarks: false, depth: 1 };
  }
}

// ---------------------------------------------------------------------------
// Stabilize page count (mirror the logic in export-pdf.js)
// ---------------------------------------------------------------------------
const MAX_STABILIZE_CHECKS  = 120;
const STABILIZE_INTERVAL_MS = 2000;
const REQUIRED_STABLE_CHECKS = 4;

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

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
(async () => {
  // --- CLI args ---
  const args   = process.argv.slice(2);
  const urlArg = args.find((a) => a.startsWith("--url="));

  // Resolve URL from arg → export config → default
  let bookUrl;
  if (urlArg) {
    bookUrl = urlArg.split("=")[1];
  } else {
    let exportConfig = {};
    try { exportConfig = loadJSON(EXPORT_CONFIG_FILE, "export config"); } catch { /* ok */ }
    bookUrl = exportConfig.url || "http://localhost:5500";
  }

  console.log(`Generating page map from: ${bookUrl}`);

  // --- Load bookmark policy ---
  let metaConfig = {};
  try { metaConfig = JSON.parse(fs.readFileSync(METADATA_CONFIG_FILE, "utf8")); } catch { /* ok */ }
  const includeRecipes = (metaConfig.build || {}).includeRecipeBookmarks === true;
  console.log(`Recipe bookmarks: ${includeRecipes ? "enabled" : "disabled"} (build.includeRecipeBookmarks = ${includeRecipes})`);

  // --- Load manifest ---
  const manifest = loadJSON(MANIFEST_FILE, "manifest (data/index.json)");

  // Build a lookup: expectedId → manifest entry (first occurrence wins for dedup)
  const manifestById = new Map();
  const seenIds = new Set();
  for (const entry of manifest) {
    const baseId = buildEntryPageId(entry);
    if (!manifestById.has(baseId)) {
      manifestById.set(baseId, entry);
    }
  }

  // --- Launch Playwright ---
  const browser = await chromium.launch({ headless: true });
  const page    = await browser.newPage({ viewport: { width: 1200, height: 1600 } });

  page.on("console", (msg) => {
    if (msg.type() === "error") console.error(`[browser:error] ${msg.text()}`);
  });

  console.log("Loading page...");
  await page.goto(bookUrl, { waitUntil: "domcontentloaded", timeout: 180000 });
  await page.emulateMedia({ media: "print" });

  // Wait for fonts and images
  await page.evaluate(async () => {
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    const images = Array.from(document.images || []);
    await Promise.all(images.map((img) => {
      if (img.complete) return Promise.resolve();
      return new Promise((r) => { img.onload = r; img.onerror = r; });
    }));
  });

  console.log("Waiting for stable page count...");
  const totalPages = await waitForStablePageCount(page);
  if (!totalPages) throw new Error("No pages were rendered.");
  console.log(`Rendered pages: ${totalPages}`);

  // --- Extract page IDs from DOM (in order) ---
  const domPages = await page.evaluate(() => {
    return Array.from(document.querySelectorAll("section.page")).map((el, i) => ({
      pageNumber: i + 1,
      id: el.id || null,
      classes: el.className || "",
    }));
  });

  await browser.close();

  // --- Build page map ---
  // Track the current chapter context for depth-2 entries
  let currentChapter = null;
  // Track which toc page number we assign (toc entries get deduplicated id "toc")
  let tocPageCount = 0;

  // Build a base-id→entry map that handles dedup via --p2, --p3 suffixes
  // Base id = id without the --p<N> suffix
  function stripPageSuffix(id) {
    return id ? id.replace(/--p\d+$/, "") : id;
  }

  const pageMapEntries = domPages.map((domPage) => {
    const baseId = stripPageSuffix(domPage.id);
    const isFirstPage = !domPage.id || !domPage.id.match(/--p\d+$/);

    // Find matching manifest entry
    let manifestEntry = null;
    if (baseId) {
      manifestEntry = manifestById.get(baseId) || null;
    }

    // TOC pages: manifest has multiple "toc" entries but they all map to id "toc"
    // Only the first one gets the base id; subsequent toc pages get toc--p2, toc--p3
    const entryType  = manifestEntry ? manifestEntry.type : (baseId ? baseId.split("--")[0] : "unknown");
    const entryTitle = manifestEntry ? manifestEntry.title : (domPage.id || "(unknown)");
    const entryFile  = manifestEntry ? (manifestEntry.file || null) : null;

    // Update chapter context
    if (isFirstPage && manifestEntry && manifestEntry.type === "chapter-divider") {
      currentChapter = manifestEntry.title;
    }
    if (isFirstPage && manifestEntry && manifestEntry.type === "chapter-cover") {
      currentChapter = null; // front matter, no chapter yet
    }

    const bm = manifestEntry ? bookmarkInfo(manifestEntry, includeRecipes) : { inBookmarks: false, depth: 1 };

    // Only the first page of each manifest entry should appear in bookmarks
    const inBookmarks = bm.inBookmarks && isFirstPage;

    return {
      pageNumber:  domPage.pageNumber,
      id:          domPage.id || null,
      baseId:      baseId || null,
      isFirstPage,
      type:        entryType,
      title:       entryTitle,
      chapter:     currentChapter,
      file:        entryFile,
      inBookmarks,
      bookmarkDepth: bm.depth,
    };
  });

  // --- Write docs/ ---
  fs.mkdirSync(path.join(process.cwd(), "docs"), { recursive: true });

  const now = new Date().toISOString().replace("T", " ").slice(0, 19) + " UTC";

  const jsonOutput = {
    generated: now,
    source: bookUrl,
    totalPages,
    entries: pageMapEntries,
  };
  fs.writeFileSync(PAGE_MAP_JSON, JSON.stringify(jsonOutput, null, 2), "utf8");
  console.log(`Page map JSON: ${path.relative(process.cwd(), PAGE_MAP_JSON)}`);

  // Markdown table
  const bookmarkCount = pageMapEntries.filter((e) => e.inBookmarks).length;
  const mdLines = [
    `# PDF Page Map`,
    ``,
    `Generated: ${now}  `,
    `Source: ${bookUrl}  `,
    `Total rendered pages: ${totalPages}  `,
    `Bookmark entries: ${bookmarkCount}`,
    ``,
    `| Page | ID | Type | Title | Chapter | In Bookmarks |`,
    `|---|---|---|---|---|---|`,
    ...pageMapEntries.map((e) =>
      `| ${e.pageNumber} | \`${e.id || ""}\` | ${e.type} | ${e.title} | ${e.chapter || ""} | ${e.inBookmarks ? "✓" : ""} |`
    ),
  ];
  fs.writeFileSync(PAGE_MAP_MD, mdLines.join("\n") + "\n", "utf8");
  console.log(`Page map MD:   ${path.relative(process.cwd(), PAGE_MAP_MD)}`);

  console.log(`\nDone. ${totalPages} pages mapped, ${bookmarkCount} bookmark entries.`);
})().catch((err) => {
  console.error("Page map generation failed:");
  console.error(err.message || err);
  process.exit(1);
});
