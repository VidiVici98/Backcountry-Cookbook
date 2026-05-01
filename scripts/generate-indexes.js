/**
 * generate-indexes.js
 *
 * Generates three reader-facing index pages for the Backcountry Cookbook:
 *   - Recipe Index
 *   - DIY / Field Projects Index
 *   - Reference & Quick Lookup Index
 *
 * Uses reports/pdf-page-map.json (if present) for accurate page numbers.
 * Falls back to "—" for any entries not yet in the page map.
 *
 * Also produces reports/index-candidates.md — a classification report
 * showing what was detected, what needs author review, and what was
 * not automatically classified.
 *
 * Usage:
 *   node scripts/generate-indexes.js
 *
 * For accurate page numbers, run page map generation first:
 *   npm run generate:page-map && npm run generate:indexes
 *
 * Outputs:
 *   data/indexes/recipe-index.json      Recipe Index content page
 *   data/indexes/diy-index.json         DIY / Field Projects index page
 *   data/indexes/reference-index.json   Reference & Quick Lookup index page
 *   reports/index-candidates.md         Classification report for author review
 */

"use strict";

const fs   = require("fs");
const path = require("path");

// ---------------------------------------------------------------------------
// Paths
// ---------------------------------------------------------------------------
const ROOT              = process.cwd();
const MANIFEST_FILE     = path.join(ROOT, "data", "index.json");
const PAGE_MAP_FILE     = path.join(ROOT, "reports", "pdf-page-map.json");
const REPORTS_DIR       = path.join(ROOT, "reports");
const INDEXES_DIR       = path.join(ROOT, "data", "indexes");
const CANDIDATES_MD     = path.join(REPORTS_DIR, "index-candidates.md");

// ---------------------------------------------------------------------------
// JSON helpers
// ---------------------------------------------------------------------------
function loadJSON(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Slug helpers — mirror app.js / generate-page-map.js exactly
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

function buildEntryBaseId(entry) {
  switch (entry.type) {
    case "recipe":          return `recipe--${entryFileSlug(entry)}`;
    case "content":
    case "index":           return `content--${entryFileSlug(entry)}`;
    case "cover":
    case "chapter-cover":   return `cover--${entryFileSlug(entry)}`;
    case "chapter-divider": return `chapter--${generateSlug(entry.title || "")}`;
    case "toc":             return "toc";
    case "reference":       return "reference";
    case "section-divider": return `section--${entryFileSlug(entry)}`;
    case "continuation":    return `recipe--${entryFileSlug(entry)}--field-guide`;
    default:                return `page--${entryFileSlug(entry)}`;
  }
}

// ---------------------------------------------------------------------------
// Classification tables
//
// Standalone DIY / field project pages (identified by file slug).
// These are pages whose primary purpose is a build or hands-on process.
// ---------------------------------------------------------------------------
const STANDALONE_DIY_FILES = new Set([
  "make-alcohol-stove",   // DIY Alcohol Stove — full build guide
  "home-dehydration",     // Home Dehydration Systems — equipment and setup process
  "dehydration",          // Field Dehydration Systems — sun/air/DIY dehydrator techniques
  "smoking-drying",       // Smoking & Drying Techniques — field food preservation process
  "sprouts",              // Sprouts & Microgreens — grow-your-own field project
]);

// Standalone reference / quick-lookup pages.
// These are pages whose primary purpose is charts, tables, or field reference.
const STANDALONE_REFERENCE_FILES = new Set([
  "rehydration-ratios",       // Rehydration Ratio Reference — appendix table
  "caloric-density",          // Caloric Density Comparison Tables — appendix table
  "food-safety-reference",    // Food Safety Reference — appendix table
  "measurement-conversions",  // Measurement Conversion Tables — appendix table
  "water-treatment",          // Water Treatment Methods — comparison guide
  "water-illness",            // Understanding Waterborne Illnesses — safety reference
  "food-safety",              // Safe Food Preparation & Handling — safety reference
  "calories",                 // Calorie Density & Meal Design — planning reference
]);

// ---------------------------------------------------------------------------
// Embedded candidate detection
//
// These keyword patterns match section/subsection headings that suggest
// an embedded DIY project or reference table within a larger content file.
// ---------------------------------------------------------------------------
const DIY_HEADING_KEYWORDS = [
  /\bdiy\b/i,
  /\bmaking your own\b/i,
  /\bmaking a\b/i,
  /\bmake your own\b/i,
  /\bbuild your own\b/i,
  /\bconstruct\b/i,
  /\bfield build\b/i,
  /\bfield project\b/i,
  /\bwindscreen\b/i,
  /\bpot cozy\b/i,
];

const REFERENCE_HEADING_KEYWORDS = [
  /\bquick reference\b/i,
  /\bcheat sheet\b/i,
  /\bcomparison table\b/i,
  /\bconversion\b/i,
  /\bfield chart\b/i,
];

/** Recursively scan blocks for embedded DIY or reference section headings. */
function scanBlocksForEmbedded(blocks) {
  const candidates = [];
  if (!Array.isArray(blocks)) return candidates;

  for (const block of blocks) {
    const heading = block.heading || block.title || "";

    if (heading) {
      const isDIY = DIY_HEADING_KEYWORDS.some(rx => rx.test(heading));
      const isRef = REFERENCE_HEADING_KEYWORDS.some(rx => rx.test(heading));
      if (isDIY) {
        candidates.push({ title: heading, type: "project",   id: block.id || null, source: "heading keyword scan", indexGroup: "diy" });
      }
      if (isRef) {
        candidates.push({ title: heading, type: "reference", id: block.id || null, source: "heading keyword scan", indexGroup: "reference" });
      }
    }

    // Recurse into subsection content arrays
    if (Array.isArray(block.content)) {
      for (const child of block.content) {
        if (typeof child !== "object" || !child) continue;
        const ch = child.heading || child.title || "";
        if (!ch) continue;
        if (DIY_HEADING_KEYWORDS.some(rx => rx.test(ch))) {
          candidates.push({ title: ch, type: "project",   id: child.id || null, source: "heading keyword scan (nested)", indexGroup: "diy" });
        }
        if (REFERENCE_HEADING_KEYWORDS.some(rx => rx.test(ch))) {
          candidates.push({ title: ch, type: "reference", id: child.id || null, source: "heading keyword scan (nested)", indexGroup: "reference" });
        }
      }
    }

    // Recurse into grid items
    if (block.type === "grid" && Array.isArray(block.items)) {
      candidates.push(...scanBlocksForEmbedded(block.items));
    }
  }

  return candidates;
}

/** Find all embedded index candidates within a loaded content file. */
function findEmbeddedCandidates(fileData) {
  const candidates = [];

  // Manual indexEntries take priority — always include them
  if (Array.isArray(fileData.indexEntries)) {
    for (const entry of fileData.indexEntries) {
      if (entry.includeInIndex) {
        candidates.push({
          title:      entry.title || "(untitled)",
          type:       entry.type  || "unknown",
          id:         entry.id    || null,
          source:     "indexEntries metadata",
          indexGroup: entry.indexGroup || null,
        });
      }
    }
  }

  // Keyword scan of blocks
  if (Array.isArray(fileData.blocks)) {
    candidates.push(...scanBlocksForEmbedded(fileData.blocks));
  }

  return candidates;
}

// ---------------------------------------------------------------------------
// Route a manifest entry to its category
// Returns: "recipe" | "diy" | "reference" | "content" | null
// null means skip (covers, dividers, toc, etc.)
// ---------------------------------------------------------------------------
function classifyEntry(entry) {
  if (entry.type === "recipe")  return "recipe";
  if (entry.type !== "content") return null;

  const slug = entryFileSlug(entry);
  if (STANDALONE_DIY_FILES.has(slug))       return "diy";
  if (STANDALONE_REFERENCE_FILES.has(slug)) return "reference";
  return "content"; // scan for embedded candidates or mark unclassified
}

// ---------------------------------------------------------------------------
// Build index page JSON  (rendered via renderContent())
// ---------------------------------------------------------------------------
function buildRecipeIndexPage(recipes, generatedAt) {
  const sorted = [...recipes].sort((a, b) => a.title.localeCompare(b.title));

  const rows = sorted.map(r => [
    r.title,
    r.chapter || "—",
    r.pageNumber != null ? String(r.pageNumber) : "—",
  ]);

  return {
    type:            "content",
    title:           "Recipe Index",
    generated:       true,
    generatedAt,
    pageMapSource:   "reports/pdf-page-map.json",
    blocks: [
      {
        type: "intro",
        text: "All recipes in this book, listed alphabetically. Page numbers reflect the print layout at time of last index generation.",
      },
      {
        type:    "table",
        headers: ["Recipe", "Chapter", "Page"],
        rows,
      },
    ],
  };
}

function buildDIYIndexPage(diyEntries, generatedAt) {
  const rows = diyEntries.map(e => [
    e.title,
    e.chapter || "—",
    e.pageNumber != null ? String(e.pageNumber) : "—",
  ]);

  return {
    type:          "content",
    title:         "DIY & Field Projects",
    generated:     true,
    generatedAt,
    pageMapSource: "reports/pdf-page-map.json",
    blocks: [
      {
        type: "intro",
        text: "Build-it-yourself projects, field construction guides, and hands-on preparation techniques for the backcountry kitchen.",
      },
      {
        type:    "table",
        headers: ["Project", "Chapter", "Page"],
        rows,
      },
      {
        type:    "callout",
        variant: "note",
        text:    "Additional embedded projects (pot cozy, foil windscreen, DIY dehydrators) are located within their parent chapters. See reports/index-candidates.md for details and how to tag them for future index versions.",
      },
    ],
  };
}

function buildReferenceIndexPage(refEntries, generatedAt) {
  const rows = refEntries.map(e => [
    e.title,
    e.chapter || "—",
    e.pageNumber != null ? String(e.pageNumber) : "—",
  ]);

  return {
    type:          "content",
    title:         "Reference & Quick Lookup",
    generated:     true,
    generatedAt,
    pageMapSource: "reports/pdf-page-map.json",
    blocks: [
      {
        type: "intro",
        text: "Charts, tables, conversion guides, and field reference sheets. Use these pages for quick in-field lookups without reading full chapters.",
      },
      {
        type:    "table",
        headers: ["Reference", "Chapter", "Page"],
        rows,
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// Build index-candidates.md
// ---------------------------------------------------------------------------
function buildCandidatesMarkdown({ recipes, diy, reference, embedded, unclassified, pageMapStatus }) {
  const now = new Date().toISOString().replace("T", " ").slice(0, 19) + " UTC";

  const lines = [
    "# Index Candidates Report",
    "",
    `Generated: ${now}  `,
    `Page map: ${pageMapStatus}`,
    "",
    "---",
    "",
    "## Recipes",
    "",
    `${recipes.length} recipes found. All included in \`data/indexes/recipe-index.json\`.`,
    "",
    "| Title | Chapter | Page | Base ID |",
    "|---|---|---|---|",
    ...recipes
      .slice()
      .sort((a, b) => a.title.localeCompare(b.title))
      .map(r => `| ${r.title} | ${r.chapter || "—"} | ${r.pageNumber != null ? r.pageNumber : "—"} | \`${r.baseId}\` |`),
    "",
    "---",
    "",
    "## DIY / Field Projects",
    "",
    `${diy.length} standalone DIY/project pages detected. All included in \`data/indexes/diy-index.json\`.`,
    "",
    "| Title | Chapter | Page | File |",
    "|---|---|---|---|",
    ...diy.map(e => `| ${e.title} | ${e.chapter || "—"} | ${e.pageNumber != null ? e.pageNumber : "—"} | \`${e.file || "—"}\` |`),
    "",
    "---",
    "",
    "## Reference / Quick Lookup",
    "",
    `${reference.length} standalone reference pages detected. All included in \`data/indexes/reference-index.json\`.`,
    "",
    "| Title | Chapter | Page | File |",
    "|---|---|---|---|",
    ...reference.map(e => `| ${e.title} | ${e.chapter || "—"} | ${e.pageNumber != null ? e.pageNumber : "—"} | \`${e.file || "—"}\` |`),
    "",
    "---",
    "",
    "## Embedded Index Candidates (Needs Author Review)",
    "",
    "These are sections inside larger content files whose headings suggest a DIY project or reference entry.",
    "They are **not** split from their parent files. They are reported here for manual review.",
    "",
    "To include an embedded item in a future index, add an `indexEntries` array to the parent JSON file.",
    "See `docs/generated-indexes.md` for the schema.",
    "",
  ];

  if (embedded.length === 0) {
    lines.push("No embedded candidates detected.");
  } else {
    for (const host of embedded) {
      lines.push(`### ${host.title}`);
      lines.push("");
      lines.push(`- **File:** \`${host.file || "—"}\``);
      lines.push(`- **Chapter:** ${host.chapter || "—"}`);
      lines.push(`- **Page:** ${host.pageNumber != null ? host.pageNumber : "—"}`);
      lines.push(`- **Base ID:** \`${host.baseId}\``);
      lines.push("");
      lines.push("Detected embedded candidates:");
      lines.push("");
      for (const c of host.candidates) {
        const idNote = c.id ? `id: \`${c.id}\`` : "id: **none — add one to enable direct linking**";
        lines.push(`- **${c.title}**`);
        lines.push(`  - type: \`${c.type}\`, index group: \`${c.indexGroup || "?"}\`, ${idNote}`);
        lines.push(`  - detection source: ${c.source}`);
      }
      lines.push("");
    }
  }

  lines.push("---");
  lines.push("");
  lines.push("## Unclassified / Needs Review");
  lines.push("");

  if (unclassified.length === 0) {
    lines.push("No unclassified content entries.");
  } else {
    lines.push("These content pages were not automatically classified and have no detected embedded candidates.");
    lines.push("Review manually to determine if they belong in an index category.");
    lines.push("");
    lines.push("| Title | Chapter | File |");
    lines.push("|---|---|---|");
    for (const e of unclassified) {
      lines.push(`| ${e.title} | ${e.chapter || "—"} | \`${e.file || "—"}\` |`);
    }
  }

  lines.push("");
  lines.push("---");
  lines.push("");
  lines.push("## Regeneration");
  lines.push("");
  lines.push("After content or layout changes, regenerate with:");
  lines.push("");
  lines.push("```");
  lines.push("npm run generate:page-map   # requires local server at http://localhost:5500");
  lines.push("npm run generate:indexes");
  lines.push("```");
  lines.push("");
  lines.push("Or as a combined command:");
  lines.push("");
  lines.push("```");
  lines.push("npm run generate:page-map && npm run generate:indexes");
  lines.push("```");
  lines.push("");

  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
function main() {
  console.log("Loading manifest...");
  const manifest = loadJSON(MANIFEST_FILE);
  if (!manifest || !Array.isArray(manifest)) {
    throw new Error("Could not load data/index.json");
  }

  // Load page map if available
  let pageMapLookup  = null;
  let pageMapStatus  = "not found — page numbers shown as '—'";
  const pageMap = loadJSON(PAGE_MAP_FILE);
  if (pageMap && Array.isArray(pageMap.entries)) {
    pageMapLookup = new Map();
    for (const e of pageMap.entries) {
      if (e.isFirstPage && e.baseId) {
        pageMapLookup.set(e.baseId, e.pageNumber);
      }
    }
    pageMapStatus = `loaded (generated ${pageMap.generated}, ${pageMap.totalPages} pages)`;
    console.log(`Page map loaded: ${pageMap.totalPages} pages`);
  } else {
    console.warn(
      "No page map found at reports/pdf-page-map.json.\n" +
      "Page numbers will be '—'. Run `npm run generate:page-map` for accurate page numbers."
    );
  }

  function getPageNumber(baseId) {
    if (!pageMapLookup) return null;
    return pageMapLookup.get(baseId) ?? null;
  }

  // Walk the manifest and classify each entry
  const recipes     = [];
  const diy         = [];
  const reference   = [];
  const embedded    = [];
  const unclassified = [];

  let currentChapter = null;

  for (const entry of manifest) {
    if (entry.type === "chapter-divider") {
      currentChapter = entry.title;
      continue;
    }
    // chapter-cover resets chapter context to null for front-matter entries
    if (entry.type === "chapter-cover" || entry.type === "cover") {
      // keep chapter as-is; covers belong to the chapter they precede
      continue;
    }

    const classification = classifyEntry(entry);
    if (classification === null) continue; // skip toc, dividers, etc.

    const baseId     = buildEntryBaseId(entry);
    const pageNumber = getPageNumber(baseId);

    const item = {
      title:      entry.title,
      file:       entry.file || null,
      chapter:    currentChapter,
      baseId,
      pageNumber,
    };

    if (classification === "recipe") {
      recipes.push(item);
    } else if (classification === "diy") {
      diy.push(item);
    } else if (classification === "reference") {
      reference.push(item);
    } else {
      // "content" — load the file and scan for embedded candidates
      const fileData = entry.file ? loadJSON(path.join(ROOT, entry.file)) : null;
      const candidates = fileData ? findEmbeddedCandidates(fileData) : [];

      if (candidates.length > 0) {
        embedded.push({ ...item, candidates });
      } else {
        unclassified.push(item);
      }
    }
  }

  console.log(
    `Classified: ${recipes.length} recipes, ${diy.length} DIY, ${reference.length} reference, ` +
    `${embedded.length} with embedded candidates, ${unclassified.length} unclassified`
  );

  const generatedAt = new Date().toISOString().split("T")[0];

  // Build index page JSON
  const recipeIndexPage    = buildRecipeIndexPage(recipes, generatedAt);
  const diyIndexPage       = buildDIYIndexPage(diy, generatedAt);
  const referenceIndexPage = buildReferenceIndexPage(reference, generatedAt);

  // Write outputs
  fs.mkdirSync(INDEXES_DIR, { recursive: true });
  fs.mkdirSync(REPORTS_DIR, { recursive: true });

  fs.writeFileSync(
    path.join(INDEXES_DIR, "recipe-index.json"),
    JSON.stringify(recipeIndexPage, null, 2) + "\n",
    "utf8"
  );
  fs.writeFileSync(
    path.join(INDEXES_DIR, "diy-index.json"),
    JSON.stringify(diyIndexPage, null, 2) + "\n",
    "utf8"
  );
  fs.writeFileSync(
    path.join(INDEXES_DIR, "reference-index.json"),
    JSON.stringify(referenceIndexPage, null, 2) + "\n",
    "utf8"
  );

  const candidatesMd = buildCandidatesMarkdown({
    recipes, diy, reference, embedded, unclassified, pageMapStatus,
  });
  fs.writeFileSync(CANDIDATES_MD, candidatesMd, "utf8");

  console.log("\nOutputs written:");
  console.log(`  data/indexes/recipe-index.json    (${recipes.length} entries)`);
  console.log(`  data/indexes/diy-index.json       (${diy.length} entries)`);
  console.log(`  data/indexes/reference-index.json (${reference.length} entries)`);
  console.log(`  reports/index-candidates.md       (${embedded.length} files with embedded candidates, ${unclassified.length} unclassified)`);

  if (!pageMapLookup) {
    console.log(
      "\nNote: All page numbers are '—'. For accurate page numbers, run:\n" +
      "  npm run generate:page-map && npm run generate:indexes"
    );
  }
}

main();
