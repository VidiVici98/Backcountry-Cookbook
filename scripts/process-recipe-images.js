#!/usr/bin/env node
'use strict';

/**
 * Recipe Image Normalization & Optimization Script
 *
 * Processes recipe sketch images toward a consistent middle-ground style:
 *   - Reduces excessive saturation (moves colorful images toward neutral/sketch look)
 *   - Slight brightness lift (helps faint/washed-out sketches)
 *   - Auto-levels (normalise histogram)
 *   - Resize to max dimension if needed (never upscales)
 *   - Strips EXIF/metadata
 *   - Outputs PNG and/or WebP to a separate folder — originals untouched
 *
 * Usage:
 *   node scripts/process-recipe-images.js
 *   node scripts/process-recipe-images.js --dry-run
 *   node scripts/process-recipe-images.js --format both
 *   node scripts/process-recipe-images.js --update-json --format png
 *
 * Options:
 *   --format png|webp|both   Output format(s). Default: png
 *   --update-json            Update recipe JSON image paths to processed files.
 *                            Default format for JSON references is PNG (print-safe).
 *   --dry-run                Report what would happen without writing files.
 *   --input <dir>            Recipe JSON directory. Default: data/recipes
 *   --output <dir>           Processed image output directory. Default: assets/images-processed
 *   --report <dir>           Report output directory. Default: reports
 *   --max-size <px>          Max image dimension (px). Default: 2400
 *   --quality <0-100>        WebP quality. Default: 85
 */

const path = require('path');
const fs   = require('fs');

let sharp;
try {
  sharp = require('sharp');
} catch (e) {
  console.error('[ERROR] sharp is not installed. Run: npm install');
  process.exit(1);
}

// ─── CLI argument parsing ─────────────────────────────────────────────────────

const args = process.argv.slice(2);

function getArg(flag, defaultVal) {
  const idx = args.indexOf(flag);
  if (idx !== -1 && args[idx + 1] && !args[idx + 1].startsWith('--')) {
    return args[idx + 1];
  }
  return defaultVal;
}

function hasFlag(flag) {
  return args.includes(flag);
}

const ROOT = path.resolve(__dirname, '..');

const opts = {
  format:     getArg('--format',   'png'),
  updateJson: hasFlag('--update-json'),
  dryRun:     hasFlag('--dry-run'),
  inputDir:   path.resolve(ROOT, getArg('--input',    'data/recipes')),
  outputDir:  path.resolve(ROOT, getArg('--output',   'assets/images-processed')),
  reportDir:  path.resolve(ROOT, getArg('--report',   'reports')),
  maxSize:    parseInt(getArg('--max-size', '2400'), 10),
  quality:    parseInt(getArg('--quality',  '85'),   10),
};

if (!['png', 'webp', 'both'].includes(opts.format)) {
  console.error('[ERROR] --format must be one of: png, webp, both');
  process.exit(1);
}

// ─── Utilities ────────────────────────────────────────────────────────────────

function formatBytes(bytes) {
  if (!bytes && bytes !== 0) return '—';
  if (bytes < 1024)        return `${bytes} B`;
  if (bytes < 1048576)     return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(2)} MB`;
}

function pctReduction(orig, out) {
  if (!orig || !out) return '—';
  return `${(((orig - out) / orig) * 100).toFixed(1)}%`;
}

// Recursively collect .json files (skips template files starting with '0-')
function findJsonFiles(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) {
      results.push(...findJsonFiles(full));
    } else if (name.endsWith('.json') && !name.startsWith('0-')) {
      results.push(full);
    }
  }
  return results;
}

// Extract hero.image.src from a recipe JSON.
// Returns { src, data } on success, or { src: null, warning } on skip/failure.
function extractImageSrc(jsonPath) {
  let data;
  try {
    data = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  } catch (e) {
    return { src: null, warning: `Failed to parse JSON: ${e.message}` };
  }
  if (data.type !== 'recipe') {
    return { src: null, warning: `Not a recipe (type: ${data.type || 'missing'})` };
  }
  const src = data?.hero?.image?.src;
  if (!src) {
    return { src: null, warning: 'No hero.image.src field found' };
  }
  return { src, data };
}

// Resolve image src to an absolute filesystem path.
//
// Paths in recipe JSONs like `../assets/images/burrito.png` are browser URLs
// resolved relative to the page root (index.html at repo root). Browsers
// normalize `../` from root back to root, so `../assets/images/X` and
// `assets/images/X` both resolve to `<root>/assets/images/X`.
// Strip all leading `../` segments and resolve from ROOT.
function resolveImagePath(_jsonPath, src) {
  const normalized = src.replace(/^(\.\.\/)+/, '');
  return path.resolve(ROOT, normalized);
}

// Convert an absolute output path back to a browser src string,
// using the same `../` prefix convention as existing recipe JSONs.
function toBrowserSrc(absPath) {
  const relFromRoot = path.relative(ROOT, absPath).split(path.sep).join('/');
  return '../' + relFromRoot;
}

// ─── Image normalization pipeline ─────────────────────────────────────────────
//
// Strategy: single normalization pass → raw pixel buffer → encode to PNG/WebP.
// This avoids double-encoding artifacts.
//
// Pipeline:
//   1. modulate: saturation × 0.45 (reduces color without going fully greyscale)
//                brightness × 1.05 (very slight lift for faint sketches)
//   2. normalise: auto-levels (stretch histogram to cover full dynamic range)
//   3. resize: only if exceeding maxSize, never upscale, maintain aspect ratio
//   4. raw: output uncompressed RGBA/RGB buffer for format-agnostic encoding
//
// No sharpening, no posterization, no hard contrast — conservative by design.

async function processImage(imagePath, outputPngPath, outputWebpPath) {
  const result = {
    originalPath:   imagePath,
    outputPngPath:  null,
    outputWebpPath: null,
    originalWidth:  null,
    originalHeight: null,
    outputWidth:    null,
    outputHeight:   null,
    originalSize:   null,
    outputPngSize:  null,
    outputWebpSize: null,
    pngReduction:   null,
    webpReduction:  null,
    warnings:       [],
    needsReview:    false,
    reviewReasons:  [],
    success:        false,
    error:          null,
  };

  try {
    result.originalSize = fs.statSync(imagePath).size;

    const meta = await sharp(imagePath).metadata();
    result.originalWidth  = meta.width;
    result.originalHeight = meta.height;

    // Flag unusual dimensions
    if (meta.width < 200 || meta.height < 200) {
      result.needsReview = true;
      result.reviewReasons.push(`Small dimensions: ${meta.width}×${meta.height}`);
    }
    if (meta.width > 4000 || meta.height > 4000) {
      result.needsReview = true;
      result.reviewReasons.push(`Large dimensions: ${meta.width}×${meta.height}`);
    }

    // Detect near-blank images via per-channel standard deviation.
    // Low stdev across all channels suggests very little visual information.
    try {
      const stats = await sharp(imagePath).stats();
      const rgbChannels = stats.channels.slice(0, Math.min(3, stats.channels.length));
      const avgStdev = rgbChannels.reduce((s, c) => s + c.stdev, 0) / rgbChannels.length;
      if (avgStdev < 8) {
        result.needsReview = true;
        result.reviewReasons.push(`Very low contrast (avg stdev: ${avgStdev.toFixed(1)}) — may be nearly blank`);
      }
    } catch (_) {
      // stats failure is non-fatal; continue processing
    }

    // Compute output dimensions for dry-run reporting
    const maxDim = Math.max(meta.width, meta.height);
    if (maxDim > opts.maxSize) {
      const scale = opts.maxSize / maxDim;
      result.outputWidth  = Math.round(meta.width  * scale);
      result.outputHeight = Math.round(meta.height * scale);
    } else {
      result.outputWidth  = meta.width;
      result.outputHeight = meta.height;
    }

    if (opts.dryRun) {
      if (opts.format === 'png'  || opts.format === 'both') result.outputPngPath  = outputPngPath;
      if (opts.format === 'webp' || opts.format === 'both') result.outputWebpPath = outputWebpPath;
      result.success = true;
      return result;
    }

    // Build normalization pipeline
    let pipeline = sharp(imagePath, { failOnError: false })
      .modulate({ saturation: 0.45, brightness: 1.05 })
      .normalise();

    if (maxDim > opts.maxSize) {
      pipeline = pipeline.resize(opts.maxSize, opts.maxSize, {
        fit: 'inside',
        withoutEnlargement: true,
      });
    }

    // Single normalization pass → raw pixel buffer (preserves alpha when present)
    const { data: rawBuf, info } = await pipeline.raw().toBuffer({ resolveWithObject: true });
    result.outputWidth  = info.width;
    result.outputHeight = info.height;

    const rawOpts = { raw: { width: info.width, height: info.height, channels: info.channels } };

    fs.mkdirSync(opts.outputDir, { recursive: true });

    if (opts.format === 'png' || opts.format === 'both') {
      await sharp(rawBuf, rawOpts)
        .png({ compressionLevel: 9 })
        .toFile(outputPngPath);
      result.outputPngPath = outputPngPath;
      result.outputPngSize = fs.statSync(outputPngPath).size;
      result.pngReduction  = pctReduction(result.originalSize, result.outputPngSize);
      if (result.outputPngSize > 5 * 1024 * 1024) {
        result.needsReview = true;
        result.reviewReasons.push(`Unusually large output PNG: ${formatBytes(result.outputPngSize)}`);
      }
    }

    if (opts.format === 'webp' || opts.format === 'both') {
      await sharp(rawBuf, rawOpts)
        .webp({ quality: opts.quality, effort: 6, lossless: false })
        .toFile(outputWebpPath);
      result.outputWebpPath = outputWebpPath;
      result.outputWebpSize = fs.statSync(outputWebpPath).size;
      result.webpReduction  = pctReduction(result.originalSize, result.outputWebpSize);
      if (result.outputWebpSize > 5 * 1024 * 1024) {
        result.needsReview = true;
        result.reviewReasons.push(`Unusually large output WebP: ${formatBytes(result.outputWebpSize)}`);
      }
    }

    result.success = true;
  } catch (e) {
    result.error = e.message;
    result.needsReview = true;
    result.reviewReasons.push(`Processing error: ${e.message}`);
  }

  return result;
}

// ─── JSON path update ─────────────────────────────────────────────────────────

function updateJsonImagePath(jsonPath, newRelativeSrc) {
  try {
    const raw  = fs.readFileSync(jsonPath, 'utf8');
    const data = JSON.parse(raw);
    // Detect indentation from existing file
    const indentMatch = raw.match(/\n(\s+)/);
    const indent = indentMatch ? indentMatch[1].length : 2;
    data.hero.image.src = newRelativeSrc;
    // Preserve trailing newline if present
    const trailing = raw.endsWith('\n') ? '\n' : '';
    fs.writeFileSync(jsonPath, JSON.stringify(data, null, indent) + trailing, 'utf8');
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

// ─── Report generation ────────────────────────────────────────────────────────

function generateMarkdownReport(results, timestamp, jsonUpdates) {
  const processed   = results.filter(r => r.imageResult?.success);
  const failed      = results.filter(r => r.imageResult && !r.imageResult.success);
  const missing     = results.filter(r => r.status === 'missing');
  const skipped     = results.filter(r => r.status === 'skipped');
  const reviewItems = results.filter(r => r.imageResult?.needsReview);

  const dryTag  = opts.dryRun ? ' *(dry run)*' : '';
  const relOut  = path.relative(ROOT, opts.outputDir);

  let md = `# Recipe Image Processing Report\n\n`;
  md += `**Generated:** ${timestamp}${dryTag}  \n`;
  md += `**Mode:** ${opts.dryRun ? '🔍 DRY RUN — no files were written' : '✅ LIVE'}  \n`;
  md += `**Format:** \`${opts.format}\`  \n`;
  md += `**JSON Update:** ${opts.updateJson ? 'Yes (`--update-json` passed)' : 'No'}  \n`;
  md += `**Max Dimension:** ${opts.maxSize}px  \n`;
  md += `**Output Directory:** \`${relOut}\`  \n\n`;

  md += `## Summary\n\n`;
  md += `| Metric | Count |\n|---|---|\n`;
  md += `| Recipe JSONs scanned | ${results.length} |\n`;
  md += `| Image references found | ${results.filter(r => r.imagePath).length} |\n`;
  md += `| Images processed successfully | ${processed.length} |\n`;
  md += `| Images failed | ${failed.length} |\n`;
  md += `| Images missing (file not found) | ${missing.length} |\n`;
  md += `| Skipped (no image / non-recipe) | ${skipped.length} |\n`;
  md += `| Flagged for manual review | ${reviewItems.length} |\n\n`;

  // Processed table
  md += `## Processed Images\n\n`;
  if (processed.length === 0) {
    md += `_No images were processed._\n\n`;
  } else {
    md += `| Recipe | Original File | Orig Dim | Out Dim | Orig Size | PNG Output | PNG Size | PNG Reduction |\n`;
    md += `|---|---|---|---|---|---|---|---|\n`;
    for (const r of results) {
      if (!r.imageResult?.success) continue;
      const ir    = r.imageResult;
      const name  = path.basename(r.jsonPath, '.json');
      const orig  = path.basename(ir.originalPath);
      const pngN  = ir.outputPngPath ? path.basename(ir.outputPngPath) : '—';
      const pngSz = ir.outputPngSize ? formatBytes(ir.outputPngSize) : opts.dryRun ? '*(dry)*' : '—';
      const pngR  = ir.pngReduction  || (opts.dryRun ? '*(dry)*' : '—');
      md += `| ${name} | ${orig} | ${ir.originalWidth}×${ir.originalHeight} | ${ir.outputWidth}×${ir.outputHeight} | ${formatBytes(ir.originalSize)} | ${pngN} | ${pngSz} | ${pngR} |\n`;
    }
    md += '\n';

    if (opts.format === 'webp' || opts.format === 'both') {
      md += `### WebP Outputs\n\n`;
      md += `| Recipe | WebP Output | WebP Size | WebP Reduction |\n`;
      md += `|---|---|---|---|\n`;
      for (const r of results) {
        if (!r.imageResult?.success || !r.imageResult.outputWebpPath) continue;
        const ir    = r.imageResult;
        const name  = path.basename(r.jsonPath, '.json');
        const webpN = path.basename(ir.outputWebpPath);
        const webpSz = ir.outputWebpSize ? formatBytes(ir.outputWebpSize) : opts.dryRun ? '*(dry)*' : '—';
        const webpR  = ir.webpReduction  || (opts.dryRun ? '*(dry)*' : '—');
        md += `| ${name} | ${webpN} | ${webpSz} | ${webpR} |\n`;
      }
      md += '\n';
    }
  }

  // Failed
  if (failed.length > 0) {
    md += `## Failed Images\n\n`;
    for (const r of failed) {
      md += `- **${path.basename(r.jsonPath, '.json')}**: \`${path.basename(r.imageResult.originalPath)}\` — ${r.imageResult.error}\n`;
    }
    md += '\n';
  }

  // Missing
  if (missing.length > 0) {
    md += `## Missing Images\n\n`;
    for (const r of missing) {
      md += `- **${path.basename(r.jsonPath, '.json')}**: \`${r.imageSrc}\` (resolved: \`${r.imagePath}\`)\n`;
    }
    md += '\n';
  }

  // Skipped
  if (skipped.length > 0) {
    md += `## Skipped\n\n`;
    for (const r of skipped) {
      md += `- **${path.basename(r.jsonPath, '.json')}**: ${r.skipReason}\n`;
    }
    md += '\n';
  }

  // Needs review
  const allReviewItems = [
    ...missing.map(r => ({ name: path.basename(r.jsonPath, '.json'), reason: `Missing image: \`${r.imageSrc}\`` })),
    ...failed.map(r => ({ name: path.basename(r.jsonPath, '.json'), reason: `Processing failed: ${r.imageResult.error}` })),
    ...reviewItems.flatMap(r =>
      r.imageResult.reviewReasons.map(reason => ({ name: path.basename(r.jsonPath, '.json'), reason }))
    ),
  ];

  if (allReviewItems.length > 0) {
    md += `## ⚠️ Needs Manual Review\n\n`;
    md += `These images may need attention before use:\n\n`;
    for (const item of allReviewItems) {
      md += `- [ ] **${item.name}**: ${item.reason}\n`;
    }
    md += '\n';
  }

  // JSON update log
  if (opts.updateJson && jsonUpdates.length > 0) {
    md += `## JSON Updates\n\n`;
    for (const u of jsonUpdates) {
      const rel = path.relative(ROOT, u.jsonPath);
      if (u.success) {
        md += `- ✅ \`${rel}\`: \`${u.oldSrc}\` → \`${u.newSrc}\`\n`;
      } else {
        md += `- ❌ \`${rel}\`: update failed — ${u.error}\n`;
      }
    }
    md += '\n';
  }

  // Normalization notes
  md += `## Normalization Pipeline Notes\n\n`;
  md += `The following conservative pipeline was applied to every image:\n\n`;
  md += `1. **Desaturate**: saturation multiplier × 0.45 (reduces color toward neutral/sketch look without going fully greyscale)\n`;
  md += `2. **Brightness**: multiplier × 1.05 (very slight lift helps faint washed-out sketches)\n`;
  md += `3. **Auto-levels**: histogram normalised to stretch dynamic range\n`;
  md += `4. **Resize**: max dimension capped at ${opts.maxSize}px, aspect ratio preserved, images never upscaled\n`;
  md += `5. **Metadata**: stripped (EXIF, ICC profiles, etc.)\n\n`;
  md += `No sharpening, posterization, or aggressive contrast adjustment was applied.\n`;
  md += `Sketch composition, line weight, and artistic style are not altered.\n`;

  return md;
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  const startTime = Date.now();

  console.log('\n╔══════════════════════════════════════════════╗');
  console.log('║   Recipe Image Normalization & Optimization  ║');
  console.log('╚══════════════════════════════════════════════╝\n');

  if (opts.dryRun) {
    console.log('  [DRY RUN] No files will be written.\n');
  }

  console.log(`  Input:      ${path.relative(ROOT, opts.inputDir)}`);
  console.log(`  Output:     ${path.relative(ROOT, opts.outputDir)}`);
  console.log(`  Reports:    ${path.relative(ROOT, opts.reportDir)}`);
  console.log(`  Format:     ${opts.format}`);
  console.log(`  Max dim:    ${opts.maxSize}px`);
  console.log(`  Quality:    ${opts.quality} (WebP)`);
  console.log(`  Update JSON: ${opts.updateJson ? 'yes' : 'no'}`);
  console.log('');

  const jsonFiles = findJsonFiles(opts.inputDir);
  if (jsonFiles.length === 0) {
    console.warn(`[WARN] No JSON files found in: ${opts.inputDir}`);
    process.exit(0);
  }
  console.log(`  Found ${jsonFiles.length} JSON files.\n`);

  const results     = [];
  const jsonUpdates = [];

  for (const jsonPath of jsonFiles) {
    const entry = {
      jsonPath,
      status:      null,
      imageSrc:    null,
      imagePath:   null,
      imageResult: null,
      skipReason:  null,
    };

    const { src, warning } = extractImageSrc(jsonPath);
    const label = path.basename(jsonPath, '.json');

    if (!src) {
      entry.status     = 'skipped';
      entry.skipReason = warning || 'No image src';
      results.push(entry);
      continue;
    }

    entry.imageSrc = src;

    // Skip placeholder images — they are intentional stand-ins, not real sketches
    if (src.includes('blank-placeholder') || src.includes('placeholder')) {
      entry.status     = 'skipped';
      entry.skipReason = 'Placeholder image';
      results.push(entry);
      continue;
    }

    const imagePath = resolveImagePath(jsonPath, src);
    entry.imagePath = imagePath;

    if (!fs.existsSync(imagePath)) {
      entry.status = 'missing';
      results.push(entry);
      console.warn(`  [MISS] ${label}: not found at ${path.relative(ROOT, imagePath)}`);
      continue;
    }

    entry.status = 'found';
    const baseName     = path.basename(imagePath, path.extname(imagePath));
    const outputPngPath  = path.join(opts.outputDir, baseName + '.png');
    const outputWebpPath = path.join(opts.outputDir, baseName + '.webp');

    process.stdout.write(`  Processing ${path.basename(imagePath)}... `);
    const imageResult = await processImage(imagePath, outputPngPath, outputWebpPath);
    entry.imageResult = imageResult;

    if (imageResult.success) {
      const origDim = `${imageResult.originalWidth}×${imageResult.originalHeight}`;
      const outDim  = `${imageResult.outputWidth}×${imageResult.outputHeight}`;
      const origSz  = formatBytes(imageResult.originalSize);
      const outSz   = imageResult.outputPngSize ? formatBytes(imageResult.outputPngSize) : opts.dryRun ? '(dry)' : '—';
      const red     = imageResult.pngReduction || (opts.dryRun ? '(dry)' : '—');
      console.log(`✓  ${origDim} → ${outDim}  ${origSz} → ${outSz} (${red})`);
      if (imageResult.needsReview) {
        for (const r of imageResult.reviewReasons) {
          console.warn(`    ⚠  ${r}`);
        }
      }

      // Update JSON if requested
      if (opts.updateJson && !opts.dryRun && imageResult.outputPngPath) {
        // Prefer PNG path for JSON reference (print-safe); fall back to WebP
        const targetPath = imageResult.outputPngPath || imageResult.outputWebpPath;
        // Use browser-relative src matching existing convention (../assets/...)
        const newRelSrc  = toBrowserSrc(targetPath);
        const updateRes  = updateJsonImagePath(jsonPath, newRelSrc);
        jsonUpdates.push({ jsonPath, oldSrc: src, newSrc: newRelSrc, ...updateRes });
        if (updateRes.success) {
          console.log(`    ✓ JSON updated: ${path.relative(ROOT, jsonPath)}`);
        } else {
          console.warn(`    ✗ JSON update failed: ${updateRes.error}`);
        }
      }
    } else {
      console.error(`✗  ${imageResult.error}`);
    }

    results.push(entry);
  }

  // ── Reports ────────────────────────────────────────────────────────────────

  const timestamp = new Date().toISOString();
  const mdReport  = generateMarkdownReport(results, timestamp, jsonUpdates);

  if (!opts.dryRun) {
    fs.mkdirSync(opts.reportDir, { recursive: true });
    const mdReportPath   = path.join(opts.reportDir, 'recipe-image-processing-report.md');
    const jsonReportPath = path.join(opts.reportDir, 'recipe-image-processing-report.json');

    fs.writeFileSync(mdReportPath, mdReport, 'utf8');
    fs.writeFileSync(
      jsonReportPath,
      JSON.stringify(
        {
          timestamp,
          opts: { ...opts, inputDir: path.relative(ROOT, opts.inputDir), outputDir: path.relative(ROOT, opts.outputDir), reportDir: path.relative(ROOT, opts.reportDir) },
          results: results.map(r => ({
            ...r,
            jsonPath:  path.relative(ROOT, r.jsonPath),
            imagePath: r.imagePath ? path.relative(ROOT, r.imagePath) : null,
            imageResult: r.imageResult ? {
              ...r.imageResult,
              originalPath:   path.relative(ROOT, r.imageResult.originalPath),
              outputPngPath:  r.imageResult.outputPngPath  ? path.relative(ROOT, r.imageResult.outputPngPath)  : null,
              outputWebpPath: r.imageResult.outputWebpPath ? path.relative(ROOT, r.imageResult.outputWebpPath) : null,
            } : null,
          })),
          jsonUpdates: jsonUpdates.map(u => ({
            ...u,
            jsonPath: path.relative(ROOT, u.jsonPath),
          })),
        },
        null,
        2
      ),
      'utf8'
    );

    console.log(`\n  Report (MD):   ${path.relative(ROOT, mdReportPath)}`);
    console.log(`  Report (JSON): ${path.relative(ROOT, jsonReportPath)}`);
  } else {
    console.log('\n  [DRY RUN] No report written. Preview:\n');
    // Print first 40 lines of the report as a preview
    const preview = mdReport.split('\n').slice(0, 40).join('\n');
    console.log(preview.split('\n').map(l => '  ' + l).join('\n'));
  }

  const elapsed    = ((Date.now() - startTime) / 1000).toFixed(1);
  const numOk      = results.filter(r => r.imageResult?.success).length;
  const numFailed  = results.filter(r => r.imageResult && !r.imageResult.success).length;
  const numMissing = results.filter(r => r.status === 'missing').length;
  const numReview  = results.filter(r => r.imageResult?.needsReview).length;

  console.log(`\n  Done in ${elapsed}s.`);
  console.log(`  ✓ Processed: ${numOk}  ✗ Failed: ${numFailed}  ? Missing: ${numMissing}  ⚠ Review: ${numReview}\n`);
}

main().catch(e => {
  console.error('\n[FATAL]', e.message);
  console.error(e.stack);
  process.exit(1);
});
