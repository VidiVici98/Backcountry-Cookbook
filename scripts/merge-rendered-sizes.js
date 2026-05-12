#!/usr/bin/env node
/**
 * merge-rendered-sizes.js
 *
 * Merges data from reports/rendered-image-sizes.json into
 * reports/image-review-manifest.json.
 *
 * For each image in the manifest, finds the matching rendered-size record
 * (matched by normalised path fragment), then computes / stores:
 *
 *   rendered_css_width / rendered_css_height
 *   required_width / required_height        (exact 300 PPI)
 *   recommended_width / recommended_height  (required × 1.05)
 *   resize_status                           (see STATUS_* constants below)
 *   resize_note                             (human-readable explanation)
 *   rendered_page_number / rendered_page_id
 *   multiple_render_sizes
 *
 * Existing manifest fields are preserved; only sizing fields are updated.
 *
 * STATUS values
 * -------------
 *   TARGET_UNKNOWN              – image not found in rendered-image-sizes.json
 *   NEVER_RENDERED              – image exists in source dir but never appears
 *                                  in the rendered book
 *   OK_FOR_300PPI               – source dimensions ≥ required (within 2 % slack)
 *   UNDERSIZED_FOR_300PPI       – source dimensions < required
 *   OVERSIZED_CAN_DOWNSCALE     – source significantly larger than recommended
 *   MULTIPLE_RENDER_SIZES_USE_LARGEST – image renders at different sizes in
 *                                  different page contexts; largest used
 *
 * Usage:
 *   node scripts/merge-rendered-sizes.js
 *
 * The manifest path can be overridden with:
 *   MANIFEST_PATH=/path/to/manifest.json node scripts/merge-rendered-sizes.js
 *
 * The rendered-sizes path can be overridden with:
 *   SIZES_PATH=/path/to/sizes.json node scripts/merge-rendered-sizes.js
 */

"use strict";

const fs   = require("fs");
const path = require("path");

// ---------------------------------------------------------------------------
// Paths
// ---------------------------------------------------------------------------
const MANIFEST_FILE = process.env.MANIFEST_PATH
  || path.join(process.cwd(), "reports", "image-review-manifest.json");

const SIZES_FILE = process.env.SIZES_PATH
  || path.join(process.cwd(), "reports", "rendered-image-sizes.json");

// ---------------------------------------------------------------------------
// Status constants
// ---------------------------------------------------------------------------
const STATUS = {
  TARGET_UNKNOWN:                    "TARGET_UNKNOWN",
  NEVER_RENDERED:                    "NEVER_RENDERED",
  OK_FOR_300PPI:                     "OK_FOR_300PPI",
  UNDERSIZED_FOR_300PPI:             "UNDERSIZED_FOR_300PPI",
  OVERSIZED_CAN_DOWNSCALE:           "OVERSIZED_CAN_DOWNSCALE",
  MULTIPLE_RENDER_SIZES_USE_LARGEST: "MULTIPLE_RENDER_SIZES_USE_LARGEST",
};

// Allow 2 % slack when deciding OK_FOR_300PPI (rounding, minor size differences)
const OK_SLACK = 0.98;

// "Significantly" oversized = source ≥ recommended × 1.2 in both dimensions
const OVERSIZED_FACTOR = 1.2;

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

function writeAtomicJSON(filePath, data) {
  const tmp = filePath + ".merge.tmp";
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + "\n", "utf8");
  fs.renameSync(tmp, filePath);
}

/**
 * Normalise a path so it can be compared regardless of leading slash or
 * OS-specific separators.  Returns a lower-case forward-slash string
 * starting without a leading slash.
 */
function normPath(p) {
  if (!p) return "";
  return p.replace(/\\/g, "/").replace(/^\/+/, "").toLowerCase();
}

/**
 * Given a manifest entry `path` (absolute on the GIMP operator's machine)
 * and an optional `rel_path` (repo-relative), produce candidate normalised
 * fragments that might match a rendered /assets/... pathname.
 */
function manifestPathFragments(entry) {
  const frags = new Set();
  const add = (p) => { if (p) frags.add(normPath(p)); };

  add(entry.rel_path);   // e.g. "assets/images-review-source/recipes/foo.png"
  add(entry.path);        // absolute — will normalise

  // The rendered book references assets/images/... or assets/images-optimized/...
  // Derive from the source path by swapping folder name
  const rp = normPath(entry.rel_path || entry.path || "");
  for (const folder of ["images-review-source", "images-optimized", "images"]) {
    if (rp.includes(folder)) {
      // Strip up to and including that folder prefix, keep sub-path
      const idx = rp.indexOf(folder);
      const subPath = rp.slice(idx + folder.length).replace(/^\/+/, "");
      add("assets/images/" + subPath);
      add("assets/images-optimized/" + subPath);
      add("assets/images-review-source/" + subPath);
      break;
    }
  }

  return [...frags];
}

/**
 * Determine resize_status for one image entry given its source dimensions
 * (source_width/source_height from the manifest) and computed targets.
 */
function computeResizeStatus(entry, record) {
  if (!record) {
    // Check if image is in any rendered context at all
    return STATUS.TARGET_UNKNOWN;
  }

  if (record.multiple_render_sizes) {
    // Will still fall through to sizing checks below; flag is extra info
  }

  const srcW = entry.source_width;
  const srcH = entry.source_height;
  const reqW = record.required_width;
  const reqH = record.required_height;
  const recW = record.recommended_width;
  const recH = record.recommended_height;

  if (!srcW || !srcH) {
    // Dimensions not yet captured (image not yet opened in GIMP)
    if (record.multiple_render_sizes) {
      return STATUS.MULTIPLE_RENDER_SIZES_USE_LARGEST;
    }
    return STATUS.TARGET_UNKNOWN;
  }

  // Undersized: source is smaller than required (minus slack)
  if (srcW < reqW * OK_SLACK || srcH < reqH * OK_SLACK) {
    if (record.multiple_render_sizes) {
      return STATUS.MULTIPLE_RENDER_SIZES_USE_LARGEST; // most urgent flag
    }
    return STATUS.UNDERSIZED_FOR_300PPI;
  }

  // Oversized: source is much larger than recommended
  if (srcW >= recW * OVERSIZED_FACTOR && srcH >= recH * OVERSIZED_FACTOR) {
    return STATUS.OVERSIZED_CAN_DOWNSCALE;
  }

  // Multiple render sizes but dimensionally OK
  if (record.multiple_render_sizes) {
    return STATUS.MULTIPLE_RENDER_SIZES_USE_LARGEST;
  }

  return STATUS.OK_FOR_300PPI;
}

function resizeNote(status, entry, record) {
  const srcW = entry.source_width;
  const srcH = entry.source_height;
  const reqW = record ? record.required_width  : null;
  const reqH = record ? record.required_height : null;
  const recW = record ? record.recommended_width  : null;
  const recH = record ? record.recommended_height : null;

  switch (status) {
    case STATUS.TARGET_UNKNOWN:
      return "No rendered size data found for this image.";

    case STATUS.NEVER_RENDERED:
      return "Image is not referenced in the rendered book.";

    case STATUS.OK_FOR_300PPI:
      return `Source (${srcW}×${srcH}) meets 300 PPI requirement (${reqW}×${reqH}).`;

    case STATUS.UNDERSIZED_FOR_300PPI:
      if (srcW && reqW) {
        return `Source (${srcW}×${srcH}) is too small for 300 PPI — required ${reqW}×${reqH}.`;
      }
      return "Source dimensions smaller than required for 300 PPI.";

    case STATUS.OVERSIZED_CAN_DOWNSCALE:
      return `Source (${srcW}×${srcH}) exceeds recommended (${recW}×${recH}) — downscale advised.`;

    case STATUS.MULTIPLE_RENDER_SIZES_USE_LARGEST:
      return `Image renders at multiple sizes; largest context used for targets (${recW}×${recH} recommended).`;

    default:
      return "";
  }
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
(function main() {
  // Load inputs
  const manifest = loadJSON(MANIFEST_FILE, "manifest");
  const sizesData = loadJSON(SIZES_FILE, "rendered-image-sizes");

  const images       = sizesData.images || [];
  const sizesGenTime = sizesData.generated || null;

  // Build lookup: normPath(src) → rendered-size record
  /** @type {Map<string, object>} */
  const sizesByPath = new Map();
  for (const img of images) {
    sizesByPath.set(normPath(img.src), img);
  }

  let updated = 0;
  let unchanged = 0;

  // Process manifest entries
  const manifestImages = manifest.images || [];

  for (const entry of manifestImages) {
    // Find the rendered-size record by trying all path fragments
    let record = null;
    for (const frag of manifestPathFragments(entry)) {
      if (sizesByPath.has(frag)) {
        record = sizesByPath.get(frag);
        break;
      }
    }

    // Determine whether this entry's image was found in the rendered book at all
    // but we have no size data (e.g. image referenced in JSON but never appears)
    // → status NEVER_RENDERED only if image is NOT in sizes at all
    const status = record
      ? computeResizeStatus(entry, record)
      : STATUS.TARGET_UNKNOWN;

    const note = resizeNote(status, entry, record);

    // Update entry fields
    if (record) {
      entry.rendered_css_width    = record.rendered_css_width;
      entry.rendered_css_height   = record.rendered_css_height;
      entry.rendered_inches_w     = record.rendered_inches_w;
      entry.rendered_inches_h     = record.rendered_inches_h;
      entry.required_width        = record.required_width;
      entry.required_height       = record.required_height;
      entry.recommended_width     = record.recommended_width;
      entry.recommended_height    = record.recommended_height;
      entry.rendered_page_number  = record.largest_render_page;
      entry.rendered_page_id      = record.largest_render_page_id;
      entry.multiple_render_sizes = record.multiple_render_sizes;
      entry.rendered_sizes_generated = sizesGenTime;
    } else {
      // Ensure fields exist even if no rendered data
      entry.rendered_css_width    = entry.rendered_css_width    ?? null;
      entry.rendered_css_height   = entry.rendered_css_height   ?? null;
      entry.rendered_inches_w     = entry.rendered_inches_w     ?? null;
      entry.rendered_inches_h     = entry.rendered_inches_h     ?? null;
      entry.required_width        = entry.required_width        ?? null;
      entry.required_height       = entry.required_height       ?? null;
      entry.recommended_width     = entry.recommended_width     ?? null;
      entry.recommended_height    = entry.recommended_height    ?? null;
      entry.rendered_page_number  = entry.rendered_page_number  ?? null;
      entry.rendered_page_id      = entry.rendered_page_id      ?? null;
      entry.multiple_render_sizes = entry.multiple_render_sizes ?? false;
      entry.rendered_sizes_generated = sizesGenTime;
    }

    entry.resize_status     = status;
    entry.resize_note       = note;

    // Preserve last_resize_action / last_resize_result if they exist (set by GIMP plugin)
    entry.last_resize_action = entry.last_resize_action ?? null;
    entry.last_resize_result = entry.last_resize_result ?? null;

    updated++;
  }

  // Update manifest metadata
  manifest.rendered_sizes_generated = sizesGenTime;
  manifest.updated = new Date().toISOString();

  // Write back atomically
  writeAtomicJSON(MANIFEST_FILE, manifest);

  console.log(`merge-rendered-sizes: updated ${updated} entries in ${MANIFEST_FILE}`);
  if (unchanged > 0) console.log(`  ${unchanged} entries unchanged.`);
})();
