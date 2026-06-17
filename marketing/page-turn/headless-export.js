const fs = require("fs");
const path = require("path");
const http = require("http");
const { chromium } = require("playwright-core");

const ROOT = process.cwd();
const OUT_DIR = process.argv[2] || "frames/headless-sequence";
const START_FRAME = Number(process.argv[3] || 0);
const FRAME_LIMIT = process.argv[4] ? Number(process.argv[4]) : null;
const PORT = Number(process.env.PORT || 8099);

const MIME = {
  ".html": "text/html",
  ".js": "application/javascript",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".css": "text/css"
};

function serveFile(req, res) {
  const cleanUrl = decodeURIComponent(req.url.split("?")[0]);
  const relPath = cleanUrl === "/" ? "renderer.html" : cleanUrl.replace(/^\/+/, "");
  const filePath = path.resolve(ROOT, relPath);

  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end(`Not found: ${relPath}`);
      return;
    }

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

  console.log(`Serving ${ROOT}`);
  console.log(`URL: http://127.0.0.1:${PORT}/renderer.html`);
  console.log(`Output: ${OUT_DIR}`);

  const browser = await chromium.launch({
    executablePath: "/usr/bin/chromium",
    headless: true,
    args: [
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "--disable-gpu"
    ]
  });

const renderConfig = JSON.parse(
  fs.readFileSync(path.join(ROOT, "config.json"), "utf8")
);

const page = await browser.newPage({
  viewport: {
    width: Number(renderConfig.width || 2560),
    height: Number(renderConfig.height || 1440)
  },
  deviceScaleFactor: 1
});

  page.on("console", msg => {
    const text = msg.text();
    if (msg.type() === "error") {
      console.error(`[browser error] ${text}`);
    }
  });

  page.on("pageerror", err => {
    console.error("[page error]", err);
  });

  await page.goto(`http://127.0.0.1:${PORT}/renderer.html`, {
    waitUntil: "domcontentloaded"
  });

  await page.waitForFunction(() => window.__PAGE_TURN_READY__ === true, {
    timeout: 120000
  });

  const totalFrames = await page.evaluate(() => {
    return window.pageTurnExport.getTotalFrames();
  });

  const endFrame = FRAME_LIMIT
    ? Math.min(totalFrames, START_FRAME + FRAME_LIMIT)
    : totalFrames;

  console.log(`Total frames: ${totalFrames}`);
  console.log(`Rendering frames ${START_FRAME} to ${endFrame - 1}`);

  for (let f = START_FRAME; f < endFrame; f++) {
    const result = await page.evaluate(frameNumber => {
      return window.pageTurnExport.renderFrame(frameNumber);
    }, f);

    const base64 = result.dataUrl.replace(/^data:image\/png;base64,/, "");
    const filename = `frame_${String(f).padStart(6, "0")}.png`;
    const outPath = path.join(OUT_DIR, filename);

    fs.writeFileSync(outPath, Buffer.from(base64, "base64"));

    if (f === START_FRAME || f % 10 === 0 || f === endFrame - 1) {
      console.log(
        `${f + 1}/${totalFrames} ${filename} ${result.shotName} ` +
        `local ${result.localFrame + 1}/${result.shotFrames}`
      );
    }
  }

  await browser.close();

  server.close();

  console.log("Done.");
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
