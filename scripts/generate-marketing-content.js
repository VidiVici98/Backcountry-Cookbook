#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

let chromium = null;
try {
  ({ chromium } = require("playwright"));
} catch {
  chromium = null;
}

const ROOT = path.resolve(__dirname, "..");
const MARKETING_ROOT = path.join(ROOT, "marketing");
const CONFIG_PATH = path.join(MARKETING_ROOT, "config", "social-pipeline.json");
const TEMPLATE_DIR = path.join(MARKETING_ROOT, "config", "templates");
const POSTS_DIR = path.join(MARKETING_ROOT, "generated", "posts");
const CAPTIONS_DIR = path.join(MARKETING_ROOT, "generated", "captions");
const IMAGES_DIR = path.join(MARKETING_ROOT, "generated", "images");
const QUEUE_DIR = path.join(MARKETING_ROOT, "generated", "queue");
const DISCOVERY_FILE = path.join(QUEUE_DIR, "discovered-items.json");
const REVIEW_QUEUE_FILE = path.join(QUEUE_DIR, "review-queue.json");

const CONTENT_TYPES = new Set([
  "bts",
  "recipe",
  "tip",
  "making-of",
  "bugfix",
  "milestone",
  "before-after"
]);

const REQUIRED_DIRS = [
  path.join(MARKETING_ROOT, "bts", "raw"),
  path.join(MARKETING_ROOT, "bts", "processed"),
  path.join(MARKETING_ROOT, "bts", "archive"),
  POSTS_DIR,
  CAPTIONS_DIR,
  IMAGES_DIR,
  QUEUE_DIR,
  path.join(MARKETING_ROOT, "config")
];

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function ensureStructure() {
  for (const dirPath of REQUIRED_DIRS) {
    ensureDir(dirPath);
  }
  if (!fs.existsSync(REVIEW_QUEUE_FILE)) {
    writeJson(REVIEW_QUEUE_FILE, { generated_at: null, items: [] });
  }
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function writeJson(filePath, payload) {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
}

function readText(filePath, fallback = "") {
  if (!fs.existsSync(filePath)) return fallback;
  return fs.readFileSync(filePath, "utf8");
}

function relativeToRoot(filePath) {
  return path.relative(ROOT, filePath).replace(/\\/g, "/");
}

function hash(value) {
  return crypto.createHash("sha1").update(value).digest("hex");
}

function slugify(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

function todayISODate() {
  return new Date().toISOString().slice(0, 10);
}

function parseArgs(argv) {
  const flags = new Set(argv.slice(2));
  const all = flags.has("--all");
  return {
    scan: all || flags.has("--scan"),
    generate: all || flags.has("--generate"),
    render: all || flags.has("--render"),
    force: flags.has("--force")
  };
}

function loadConfig() {
  if (!fs.existsSync(CONFIG_PATH)) {
    throw new Error(`Missing config: ${CONFIG_PATH}`);
  }
  return readJson(CONFIG_PATH);
}

function listFilesRecursive(startDir) {
  const files = [];
  if (!fs.existsSync(startDir)) return files;

  const stack = [startDir];
  while (stack.length > 0) {
    const current = stack.pop();
    const entries = fs.readdirSync(current, { withFileTypes: true });
    for (const entry of entries) {
      const abs = path.join(current, entry.name);
      if (entry.name.startsWith(".")) continue;
      if (entry.isDirectory()) {
        stack.push(abs);
      } else if (entry.isFile()) {
        files.push(abs);
      }
    }
  }
  return files;
}

function getSourceType(relPath) {
  const lower = relPath.toLowerCase();
  const ext = path.extname(lower);
  const imageExt = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg"]);

  if (lower.startsWith("data/recipes/") && ext === ".json" && !lower.includes("0-recipe-template")) return "recipe-json";
  if (lower.startsWith("data/covers/") && ext === ".json") return "cover-image";
  if (
    (lower.startsWith("reports/") || lower.startsWith("exports/") || lower.includes("/reports/") || lower.includes("/exports/")) &&
    [".log", ".txt", ".json", ".md"].includes(ext)
  ) return "export-log";
  if (/(^|\/)changelog/i.test(lower) || /(release|notes|summary|audit)\.(md|txt|json)$/i.test(lower)) return "changelog-note";
  if (imageExt.has(ext) && /(before|after)/i.test(lower)) return "before-after-asset";
  if (imageExt.has(ext) && /(screenshot|render|preview|page)/i.test(lower)) return "rendered-preview";
  if (imageExt.has(ext) && lower.startsWith("marketing/bts/")) return "bts-image";
  if (imageExt.has(ext) && /cover/i.test(lower)) return "cover-image";
  if (lower.startsWith("docs/") && ext === ".md") return "changelog-note";
  return null;
}

function titleFromPath(relPath) {
  const base = path.basename(relPath, path.extname(relPath));
  return base
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\bcheescake\b/gi, "cheesecake")
    .replace(/\bshephards\b/gi, "shepherds")
    .replace(/\b\w/g, (m) => m.toUpperCase());
}

function scanSources(config) {
  const discovered = [];
  const sourceFolders = Array.isArray(config.sourceFoldersToScan) ? config.sourceFoldersToScan : [];

  for (const folder of sourceFolders) {
    const absFolder = path.join(ROOT, folder);
    if (!fs.existsSync(absFolder)) continue;

    const files = listFilesRecursive(absFolder);
    for (const absFile of files) {
      const relPath = relativeToRoot(absFile);
      const sourceType = getSourceType(relPath);
      if (!sourceType) continue;

      const stat = fs.statSync(absFile);
      discovered.push({
        id: hash(relPath).slice(0, 12),
        source_path: relPath,
        source_type: sourceType,
        source_name: titleFromPath(relPath),
        extension: path.extname(relPath).toLowerCase(),
        size_bytes: stat.size,
        modified_at: stat.mtime.toISOString()
      });
    }
  }

  discovered.sort((a, b) => a.source_path.localeCompare(b.source_path));

  const payload = {
    generated_at: new Date().toISOString(),
    count: discovered.length,
    items: discovered
  };

  writeJson(DISCOVERY_FILE, payload);

  const byType = discovered.reduce((acc, item) => {
    acc[item.source_type] = (acc[item.source_type] || 0) + 1;
    return acc;
  }, {});

  console.log(`[scan] discovered ${discovered.length} source item(s)`);
  Object.keys(byType).sort().forEach((key) => {
    console.log(`  - ${key}: ${byType[key]}`);
  });

  return payload;
}

function mapSourceTypeToContentType(sourceType) {
  if (sourceType === "recipe-json") return "recipe";
  if (sourceType === "before-after-asset") return "before-after";
  if (sourceType === "export-log") return "bugfix";
  if (sourceType === "changelog-note") return "milestone";
  if (sourceType === "cover-image") return "making-of";
  if (sourceType === "rendered-preview") return "bts";
  return "bts";
}

function unique(array) {
  return Array.from(new Set(array));
}

function templateCaption(item, contentType, config) {
  const detail = item.source_name || "today's build detail";
  const technicalDetail = `${item.source_type} from ${item.source_path}`;
  const beforeState = `an earlier draft of ${detail}`;
  const afterState = `a polished production-ready version of ${detail}`;
  const layoutChoice = `layout pass for ${detail}`;
  const benefit = "iterate faster while keeping page quality consistent";

  if (contentType === "before-after") {
    return `This started as ${beforeState} and became ${afterState}.`;
  }
  if (contentType === "bugfix") {
    return `Making a print-ready cookbook means solving more than recipes. Today's work: ${technicalDetail}.`;
  }
  if (contentType === "milestone") {
    return `Building the book from structured data lets us ${benefit}.`;
  }
  if (contentType === "recipe") {
    return `Behind the scenes: ${detail}.`;
  }
  if (contentType === "tip") {
    return `Small detail, big difference: ${layoutChoice}.`;
  }
  return `Behind the scenes: ${detail}.`;
}

function buildDraft(item, config, force = false) {
  const date = todayISODate();
  const contentType = mapSourceTypeToContentType(item.source_type);
  const slugCore = slugify(`${contentType}-${item.source_name}-${item.id}`) || item.id;
  const postId = `${date}-${slugCore}`;

  const postPath = path.join(POSTS_DIR, `${postId}.json`);
  if (fs.existsSync(postPath)) {
    const existing = readJson(postPath);
    const locked = ["approved", "reviewed"].includes(existing.status);
    if (locked && !force) {
      return { skipped: true, reason: `locked status (${existing.status})`, postPath, id: postId };
    }
  }

  const caption = templateCaption(item, contentType, config);
  const ctaOptions = Array.isArray(config.ctaTextOptions) ? config.ctaTextOptions : [];
  const cta = ctaOptions.length ? ctaOptions[parseInt(item.id.slice(0, 2), 16) % ctaOptions.length] : "Follow along for more updates.";
  const hashtags = unique([
    ...(config.defaultHashtags || []),
    contentType === "recipe" ? "#BackpackingRecipes" : "#BookDesign",
    item.source_type === "before-after-asset" ? "#BeforeAndAfter" : "#BTS"
  ]);

  const draft = {
    id: postId,
    status: "draft",
    source: item.source_path,
    platforms: Array.isArray(config.supportedPlatforms) ? config.supportedPlatforms : ["instagram", "facebook", "pinterest"],
    content_type: CONTENT_TYPES.has(contentType) ? contentType : "bts",
    title: `${contentType === "recipe" ? "Recipe Spotlight" : "Behind the scenes"}: ${item.source_name}`,
    caption: `${caption} ${cta}`.trim(),
    short_caption: caption.length > 140 ? `${caption.slice(0, 137)}...` : caption,
    hashtags,
    cta,
    image_prompt_or_source: item.source_path,
    image_output: `marketing/generated/images/${postId}-instagram.png`,
    notes: `Auto-generated from ${item.source_type}. Review and edit before posting.`,
    created_at: new Date().toISOString()
  };

  writeJson(postPath, draft);

  const captionPath = path.join(CAPTIONS_DIR, `${postId}.md`);
  const markdown = [
    `# ${draft.title}`,
    "",
    `- **ID:** ${draft.id}`,
    `- **Status:** ${draft.status}`,
    `- **Platforms:** ${draft.platforms.join(", ")}`,
    `- **Content Type:** ${draft.content_type}`,
    `- **Source:** ${draft.source}`,
    `- **Image Output:** ${draft.image_output}`,
    "",
    "## Caption",
    "",
    draft.caption,
    "",
    "## Short Caption",
    "",
    draft.short_caption,
    "",
    "## Hashtags",
    "",
    draft.hashtags.join(" "),
    "",
    "## CTA",
    "",
    draft.cta,
    ""
  ].join("\n");
  fs.writeFileSync(captionPath, markdown, "utf8");

  return { skipped: false, id: postId, postPath, captionPath };
}

function loadDiscoveredOrScan(config) {
  if (fs.existsSync(DISCOVERY_FILE)) {
    return readJson(DISCOVERY_FILE);
  }
  return scanSources(config);
}

function rebuildReviewQueue() {
  const items = [];
  if (fs.existsSync(POSTS_DIR)) {
    const files = fs.readdirSync(POSTS_DIR).filter((name) => name.endsWith(".json"));
    for (const file of files) {
      const postPath = path.join(POSTS_DIR, file);
      const post = readJson(postPath);
      const baseName = path.basename(file, ".json");
      items.push({
        post_id: post.id,
        title: post.title,
        platforms: post.platforms || [],
        status: post.status || "draft",
        image_path: post.image_output || "",
        caption_path: `marketing/generated/captions/${baseName}.md`,
        source_path: post.source || ""
      });
    }
  }

  items.sort((a, b) => a.post_id.localeCompare(b.post_id));
  const queue = {
    generated_at: new Date().toISOString(),
    items
  };
  writeJson(REVIEW_QUEUE_FILE, queue);
  return queue;
}

function chooseTemplateName(post) {
  if (post.content_type === "before-after") return "before-after-card.html";
  if (post.content_type === "recipe") return "recipe-teaser-card.html";
  if (post.content_type === "tip") return "quote-card.html";
  return "bts-card.html";
}

function renderTemplate(templateName, post, config) {
  const css = readText(path.join(TEMPLATE_DIR, "base.css"), "");
  const htmlTemplate = readText(path.join(TEMPLATE_DIR, templateName), "<section class=\"card\"><h1>{{title}}</h1></section>");

  const beforeState = `Draft stage from ${path.basename(post.source || "source")}`;
  const afterState = `Refined layout for ${path.basename(post.source || "source")}`;

  const html = htmlTemplate
    .replace(/{{title}}/g, post.title || "Backcountry Cookbook")
    .replace(/{{caption}}/g, post.caption || "")
    .replace(/{{short_caption}}/g, post.short_caption || "")
    .replace(/{{brandName}}/g, config.brandName || config.projectName || "Backcountry Cookbook")
    .replace(/{{sourceName}}/g, path.basename(post.source || "source"))
    .replace(/{{beforeState}}/g, beforeState)
    .replace(/{{afterState}}/g, afterState);

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <style>${css}</style>
</head>
<body>
${html}
</body>
</html>`;
}

async function renderImages(config, force = false) {
  const posts = fs.readdirSync(POSTS_DIR)
    .filter((name) => name.endsWith(".json"))
    .map((name) => readJson(path.join(POSTS_DIR, name)));

  if (!posts.length) {
    console.log("[render] no posts available");
    return { rendered: 0, skipped: 0, missingDependencies: [] };
  }

  if (!chromium) {
    console.log("[render] skipped: playwright dependency unavailable");
    return { rendered: 0, skipped: posts.length, missingDependencies: ["playwright"] };
  }

  const size = (((config.outputImageSizes || {}).instagram || {}).feed) || { width: 1080, height: 1080 };

  let browser;
  try {
    browser = await chromium.launch({ headless: true });
  } catch (error) {
    const message = String(error && error.message ? error.message : error);
    console.log(`[render] skipped: ${message}`);
    return { rendered: 0, skipped: posts.length, missingDependencies: ["playwright-chromium"] };
  }

  let rendered = 0;
  let skipped = 0;

  try {
    for (const post of posts) {
      if (["approved", "reviewed"].includes(post.status) && !force) {
        skipped += 1;
        continue;
      }

      const outputAbs = path.join(ROOT, post.image_output);
      if (fs.existsSync(outputAbs) && ["approved", "reviewed"].includes(post.status) && !force) {
        skipped += 1;
        continue;
      }

      ensureDir(path.dirname(outputAbs));
      const page = await browser.newPage({ viewport: { width: size.width, height: size.height } });
      const templateName = chooseTemplateName(post);
      const html = renderTemplate(templateName, post, config);
      await page.setContent(html, { waitUntil: "load" });
      await page.screenshot({ path: outputAbs, type: "png" });
      await page.close();
      rendered += 1;
    }
  } finally {
    await browser.close();
  }

  console.log(`[render] rendered ${rendered} image(s), skipped ${skipped}`);
  return { rendered, skipped, missingDependencies: [] };
}

function generateDrafts(config, force = false) {
  const discovered = loadDiscoveredOrScan(config);
  const results = {
    generated: 0,
    skipped: 0,
    reasons: {}
  };

  for (const item of discovered.items || []) {
    const output = buildDraft(item, config, force);
    if (output.skipped) {
      results.skipped += 1;
      results.reasons[output.reason] = (results.reasons[output.reason] || 0) + 1;
    } else {
      results.generated += 1;
    }
  }

  console.log(`[generate] created ${results.generated} draft post(s), skipped ${results.skipped}`);
  Object.keys(results.reasons).forEach((reason) => {
    console.log(`  - ${reason}: ${results.reasons[reason]}`);
  });

  return results;
}

function printUsage() {
  console.log("Usage:");
  console.log("  node scripts/generate-marketing-content.js --scan");
  console.log("  node scripts/generate-marketing-content.js --generate");
  console.log("  node scripts/generate-marketing-content.js --render");
  console.log("  node scripts/generate-marketing-content.js --all");
  console.log("  Optional flags: --force");
}

async function main() {
  ensureStructure();
  const args = parseArgs(process.argv);

  if (!args.scan && !args.generate && !args.render) {
    printUsage();
    process.exitCode = 1;
    return;
  }

  const config = loadConfig();
  const summary = {
    scanned: false,
    discovered: 0,
    generated: 0,
    skippedDrafts: 0,
    rendered: 0,
    skippedRender: 0,
    missingDependencies: []
  };

  if (args.scan) {
    const scanned = scanSources(config);
    summary.scanned = true;
    summary.discovered = scanned.count || 0;
  }

  if (args.generate) {
    const generated = generateDrafts(config, args.force);
    summary.generated = generated.generated;
    summary.skippedDrafts = generated.skipped;
    const queue = rebuildReviewQueue();
    console.log(`[queue] wrote ${queue.items.length} item(s) to ${relativeToRoot(REVIEW_QUEUE_FILE)}`);
  }

  if (args.render) {
    const rendered = await renderImages(config, args.force);
    summary.rendered = rendered.rendered;
    summary.skippedRender = rendered.skipped;
    summary.missingDependencies = rendered.missingDependencies;
    const queue = rebuildReviewQueue();
    console.log(`[queue] refreshed ${queue.items.length} item(s) after rendering`);
  }

  if (!args.generate && !args.render) {
    const queue = rebuildReviewQueue();
    console.log(`[queue] refreshed ${queue.items.length} item(s)`);
  }

  console.log("\nSummary:");
  console.log(`- scanned: ${summary.scanned} (discovered=${summary.discovered})`);
  console.log(`- generated drafts: ${summary.generated} (skipped=${summary.skippedDrafts})`);
  console.log(`- rendered images: ${summary.rendered} (skipped=${summary.skippedRender})`);
  if (summary.missingDependencies.length > 0) {
    console.log(`- missing dependencies: ${summary.missingDependencies.join(", ")}`);
  } else {
    console.log("- missing dependencies: none");
  }
}

main().catch((error) => {
  console.error("[error]", error && error.stack ? error.stack : error);
  process.exit(1);
});
