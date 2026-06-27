/**
 * Floating Elements Headless Export
 * 
 * Render cookbook recipe pages to PNG frame sequence with floating animations.
 * 
 * USAGE:
 *   node floating-elements-export.js <pageNumber> <outputDir> [framesCount]
 * 
 * EXAMPLE:
 *   node floating-elements-export.js 52 ./frames 120
 *   → Renders recipe page 52 as 120 PNG frames with floating animations
 * 
 * REQUIREMENTS:
 * - Chromium/Chrome browser installed
 * - Node.js with playwright-core
 * - marketing/page-turn/floating-elements.* files present
 */

const fs = require("fs");
const path = require("path");
const http = require("http");
const { chromium } = require("playwright-core");

const ROOT = process.cwd();
const PAGE_NUMBER = Number(process.argv[2] || 52);
const OUT_DIR = process.argv[3] || `frames-floating-page-${PAGE_NUMBER}`;
const FRAME_COUNT = Number(process.argv[4] || 120);

const MIME = {
  ".html": "text/html",
  ".js": "application/javascript",
  ".json": "application/json",
  ".png": "image/png",
  ".css": "text/css",
  ".svg": "image/svg+xml"
};

const PORT = 8098;

function serveFile(req, res) {
  const cleanUrl = decodeURIComponent(req.url.split("?")[0]);
  // Map root to marketing/floating-elements-render.html
  let relPath;
  if (cleanUrl === "/" || cleanUrl === "") {
    relPath = "marketing/floating-elements-render.html";
  } else {
    relPath = cleanUrl.replace(/^\/+/, "");
  }
  
  const filePath = path.resolve(ROOT, relPath);

  if (!filePath.startsWith(ROOT)) {
    console.log(`[server] FORBIDDEN: ${filePath}`);
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      console.log(`[server] NOT FOUND (${err.code}): ${filePath}`);
      res.writeHead(404);
      res.end(`Not found: ${relPath}`);
      return;
    }

    console.log(`[server] ✓ ${relPath}`);
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Cache-Control": "no-store"
    });
    res.end(data);
  });
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const server = http.createServer(serveFile);

  await new Promise(resolve => {
    server.listen(PORT, "127.0.0.1", resolve);
  });

  console.log(`\n📚 Floating Elements Renderer`);
  console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
  console.log(`Serving from: ${ROOT}`);
  console.log(`URL: http://127.0.0.1:${PORT}/`);
  console.log(`Page: ${PAGE_NUMBER}`);
  console.log(`Frames: ${FRAME_COUNT}`);
  console.log(`Output: ${path.resolve(OUT_DIR)}`);
  console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`);

  const browser = await chromium.launch({
    executablePath: "/usr/bin/chromium",
    headless: true,
    args: [
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "--disable-gpu"
    ]
  });

  const page = await browser.newPage({
    viewport: {
      width: 1920,
      height: 1080
    },
    deviceScaleFactor: 1
  });

  page.on("console", msg => {
    const text = msg.text();
    if (msg.type() === "error") {
      console.error(`[browser error] ${text}`);
    } else if (msg.type() === "log") {
      // Log important messages from renderer
      if (text.includes("Frame") || text.includes("Ready")) {
        console.log(`[renderer] ${text}`);
      }
    }
  });

  page.on("pageerror", err => {
    console.error("[page error]", err.toString());
  });

  console.log("Loading page...");
  
  await page.goto(`http://127.0.0.1:${PORT}/`, {
    waitUntil: "domcontentloaded"
  });

  console.log("Waiting for initialization...");
  
  await page.waitForFunction(() => window.__FLOATING_EXPORT_READY__ === true, {
    timeout: 60000
  });

  // Check for errors
  const error = await page.evaluate(() => window.__FLOATING_EXPORT_ERROR__);
  if (error) {
    throw new Error(`Renderer error: ${error}`);
  }

  console.log("Starting frame capture...\n");

  for (let f = 0; f < FRAME_COUNT; f++) {
    // Render frame (apply animations)
await page.evaluate(({ frameNum, pageNum }) => { window.floatingExport.renderFrame(frameNum, pageNum); }, { frameNum: f, pageNum: PAGE_NUMBER });

    // Wait for rendering
    await new Promise(r => setTimeout(r, 10));

    const fileName = `frame_${String(f).padStart(6, "0")}.png`;
    const filePath = path.join(OUT_DIR, fileName);

    // Screenshot the first .page element (the target page)
const pageElement = await page.evaluateHandle(() => window.floatingExport.getTargetPage());    await pageElement.screenshot({ path: filePath });

    const progress = Math.round((f + 1) / FRAME_COUNT * 100);
    process.stdout.write(`\r✓ Frame ${f + 1}/${FRAME_COUNT} (${progress}%)`);
  }

  console.log(`\n\n✅ Export complete!`);
  console.log(`📁 Output: ${path.resolve(OUT_DIR)}`);
  console.log(`🎬 Frames: ${FRAME_COUNT}`);
  console.log(`\nTo create video:\n  ffmpeg -i ${path.join(OUT_DIR, 'frame_%06d.png')} -c:v libx264 -pix_fmt yuv420p output.mp4\n`);

  await browser.close();
  server.close();
}

main().catch(err => {
  console.error("\n❌ Error:", err.message);
  process.exit(1);
});
