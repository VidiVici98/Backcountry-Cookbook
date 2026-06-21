#!/usr/bin/env node
'use strict';

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const http = require('http');
const { once } = require('events');
const { chromium } = require('playwright');

/*
  Renders the cookbook normally through its existing HTML/CSS/JS pipeline,
  finds #caloric-density--table-2, clones that rendered table into a
  transparent animation canvas, and exports PNG frames.

  Optional overrides:
    WIDTH=1920 HEIGHT=1080 FPS=30 DURATION=4 node marketing/page-turn/render-caloric-density-table.js
*/

const PROJECT_ROOT = path.resolve(process.env.BOOK_ROOT || path.join(__dirname, '..', '..'));
const OUTPUT_DIR = path.join(__dirname, 'table-frames');
const SELECTOR = '#caloric-density--table-2';

const WIDTH = Number(process.env.WIDTH || 1536);
const HEIGHT = Number(process.env.HEIGHT || 1024);
const FRAME_RATE = String(process.env.FPS || '30000/1001');
const DURATION_SECONDS = Number(process.env.DURATION || 3.6);

function parseFrameRate(value) {
  const parts = String(value).trim().split('/');

  if (parts.length === 1) {
    return Number(parts[0]);
  }

  if (parts.length === 2) {
    return Number(parts[0]) / Number(parts[1]);
  }

  return NaN;
}

const FPS = parseFrameRate(FRAME_RATE);
const TOTAL_FRAMES = Math.max(2, Math.round(FPS * DURATION_SECONDS));

const MAX_TABLE_WIDTH = WIDTH * 0.84;
const MAX_TABLE_HEIGHT = HEIGHT * 0.80;

const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.ico': 'image/x-icon',
};

function createStaticServer(rootDir) {
  return http.createServer((req, res) => {
    try {
      const requestUrl = new URL(req.url, 'http://127.0.0.1');

      const relativePath =
        decodeURIComponent(requestUrl.pathname).replace(/^\/+/, '') || 'index.html';

      let filePath = path.resolve(rootDir, relativePath);
      const rootPrefix = `${rootDir}${path.sep}`;

      if (filePath !== rootDir && !filePath.startsWith(rootPrefix)) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Forbidden');
        return;
      }

      if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
        filePath = path.join(filePath, 'index.html');
      }

      if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not found');
        return;
      }

      const extension = path.extname(filePath).toLowerCase();

      res.writeHead(200, {
        'Content-Type': MIME_TYPES[extension] || 'application/octet-stream',
        'Cache-Control': 'no-store',
      });

      fs.createReadStream(filePath).pipe(res);
    } catch (error) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(`Server error: ${error.message}`);
    }
  });
}

async function listenOnRandomPort(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');

  const address = server.address();
  return `http://127.0.0.1:${address.port}`;
}

async function closeServer(server) {
  if (!server.listening) {
    return;
  }

  await new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
      } else {
        resolve();
      }
    });
  });
}

async function cleanOutputDirectory() {
  await fsp.rm(OUTPUT_DIR, { recursive: true, force: true });
  await fsp.mkdir(OUTPUT_DIR, { recursive: true });
}

function getFramePath(frameNumber) {
  return path.join(
    OUTPUT_DIR,
    `frame_${String(frameNumber).padStart(4, '0')}.png`
  );
}

async function main() {
  if (
    !Number.isFinite(WIDTH) ||
    !Number.isFinite(HEIGHT) ||
    !Number.isFinite(FPS) ||
    !Number.isFinite(DURATION_SECONDS)
  ) {
    throw new Error('WIDTH, HEIGHT, FPS, and DURATION must be valid numbers.');
  }

  const entryFile = path.join(PROJECT_ROOT, 'index.html');

  if (!fs.existsSync(entryFile)) {
    throw new Error(
      `Could not find cookbook entry file:\n${entryFile}\n\n` +
      'Set BOOK_ROOT=/path/to/the/folder-containing-index.html if needed.'
    );
  }

  await cleanOutputDirectory();

  const server = createStaticServer(PROJECT_ROOT);
  let browser;

  try {
    const baseUrl = await listenOnRandomPort(server);

    console.log(`Serving cookbook renderer: ${baseUrl}`);
    console.log(`Target selector: ${SELECTOR}`);
    console.log(
      `Frames: ${TOTAL_FRAMES} at ${WIDTH}x${HEIGHT}, ${FRAME_RATE} fps`
    );
    console.log(`Output: ${OUTPUT_DIR}`);

    browser = await chromium.launch({
      headless: true,
      args: [
        '--disable-gpu',
        '--disable-dev-shm-usage',
        '--no-sandbox',
      ],
    });

    const page = await browser.newPage({
      viewport: {
        width: WIDTH,
        height: HEIGHT,
      },
      deviceScaleFactor: 1,
    });

    page.on('pageerror', (error) => {
      console.warn(`[page error] ${error.message}`);
    });

    page.on('console', (message) => {
      if (message.type() === 'error') {
        console.warn(`[browser console] ${message.text()}`);
      }
    });

    await page.goto(baseUrl, {
      waitUntil: 'domcontentloaded',
      timeout: 120000,
    });

    console.log(
      'Waiting for the cookbook renderer to build the populated caloric-density table ' +
      '(up to 10 minutes)...'
    );

    try {
      await page.waitForFunction(
        (selector) => {
          const source = document.querySelector(selector);

          if (!source) {
            return false;
          }

          const table =
            source.tagName === 'TABLE'
              ? source
              : source.querySelector('table');

          if (!table) {
            return false;
          }

          const rect = table.getBoundingClientRect();
          const rowCount = table.querySelectorAll('tr').length;
          const cellCount = table.querySelectorAll('th, td').length;

          return (
            rect.width > 100 &&
            rect.height > 100 &&
            rowCount >= 2 &&
            cellCount >= 4
          );
        },
        SELECTOR,
        {
          timeout: 600000,
          polling: 500,
        }
      );
    } catch (error) {
      const debugPng = path.join(
        __dirname,
        'table-render-timeout.png'
      );

      const debugHtml = path.join(
        __dirname,
        'table-render-timeout.html'
      );

      console.error(
        `\nTimed out waiting for the populated table. Saving debug files:\n` +
        `  ${debugPng}\n` +
        `  ${debugHtml}`
      );

      await page.screenshot({
        path: debugPng,
        fullPage: true,
      });

      await fsp.writeFile(
        debugHtml,
        await page.content(),
        'utf8'
      );

      throw error;
    }

    await page.evaluate(async () => {
      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }
    });

    await page.waitForTimeout(500);

    const setupInfo = await page.evaluate((options) => {
      const source = document.querySelector(options.selector);

      if (!source) {
        throw new Error(`Target not found: ${options.selector}`);
      }

      const style = document.createElement('style');
      style.id = 'table-animation-export-style';

      style.textContent = `
        html,
        body {
          width: ${options.width}px !important;
          height: ${options.height}px !important;
          min-width: ${options.width}px !important;
          min-height: ${options.height}px !important;
          margin: 0 !important;
          padding: 0 !important;
          overflow: hidden !important;
          background: transparent !important;
        }

        #table-animation-stage {
          position: fixed !important;
          inset: 0 !important;
          width: ${options.width}px !important;
          height: ${options.height}px !important;
          overflow: hidden !important;
          background: transparent !important;
          z-index: 2147483647 !important;
          pointer-events: none !important;
        }

        #table-animation-shell {
          position: absolute !important;
          transform-origin: top left !important;
          will-change: transform !important;
        }

        #table-animation-shell [data-table-anim-title],
        #table-animation-shell [data-table-anim-cell] {
          will-change: opacity, transform, clip-path, box-shadow !important;
        }
      `;

      document.head.appendChild(style);

      const stage = document.createElement('div');
      stage.id = 'table-animation-stage';

      const shell = document.createElement('div');
      shell.id = 'table-animation-shell';

      /*
        Keep the source element's ID when cloning it. That makes your existing
        ID-specific cookbook CSS apply to the export clone too.
      */
      const clone = source.cloneNode(true);

      clone.style.position = 'static';
      clone.style.margin = '0';
      clone.style.maxWidth = 'none';
      clone.style.minWidth = '0';
      clone.removeAttribute('aria-hidden');

      shell.appendChild(clone);
      stage.appendChild(shell);
      document.body.appendChild(stage);

      /*
        Hide the normal book renderer after the clone is made. The transparent
        stage remains visible and is the only thing captured in PNG output.
      */
      for (const child of Array.from(document.body.children)) {
        if (child !== stage) {
          child.style.visibility = 'hidden';
        }
      }

      const box = clone.getBoundingClientRect();

      if (!box.width || !box.height) {
        throw new Error(
          `Target rendered at ${box.width}x${box.height}; cannot animate it.`
        );
      }

      const scale = Math.min(
        options.maxTableWidth / box.width,
        options.maxTableHeight / box.height
      );

      shell.style.left =
        `${Math.round((options.width - box.width * scale) / 2)}px`;

      shell.style.top =
        `${Math.round((options.height - box.height * scale) / 2)}px`;

      shell.style.transform = `scale(${scale})`;

      const table = clone.matches('table')
        ? clone
        : clone.querySelector('table');

      if (!table) {
        throw new Error(
          `${options.selector} rendered, but no <table> exists inside it.`
        );
      }

      const titleNodes = Array.from(
        clone.querySelectorAll(
          'caption, .table-title, .table-heading, .reference-table-title, h1, h2, h3, h4, h5, h6'
        )
      );

      titleNodes.forEach((node) => {
        node.setAttribute('data-table-anim-title', '');
      });

      const allRows = Array.from(table.querySelectorAll('tr'));

      let headerRows = Array.from(table.querySelectorAll('thead tr'));
      let bodyRows = Array.from(table.querySelectorAll('tbody tr'));

      /*
        Fall back safely if the table uses only tr/th/td without thead/tbody.
      */
      if (!headerRows.length && allRows.length) {
        headerRows = [allRows[0]];
      }

      if (!bodyRows.length) {
        bodyRows = allRows.filter((row) => !headerRows.includes(row));
      }

      const headerCells = headerRows.flatMap((row) =>
        Array.from(row.cells)
      );

      const bodyCellRows = bodyRows.map((row) =>
        Array.from(row.cells)
      );

      for (const cell of [...headerCells, ...bodyCellRows.flat()]) {
        cell.setAttribute('data-table-anim-cell', '');
      }

      const firstHeaderRow = headerRows[0];
      let caloricColumnIndex = -1;

      if (firstHeaderRow) {
        caloricColumnIndex = Array.from(firstHeaderRow.cells).findIndex(
          (cell) => /calor/i.test(cell.textContent || '')
        );
      }

      const highlightCells =
        caloricColumnIndex >= 0
          ? bodyRows
              .map((row) => row.cells[caloricColumnIndex])
              .filter(Boolean)
          : [];

      const clamp = (value) => Math.max(0, Math.min(1, value));

      const easeOutCubic = (value) => {
        const t = clamp(value);
        return 1 - Math.pow(1 - t, 3);
      };

      function setCellState(cells, progress, direction) {
        const p = easeOutCubic(progress);
        const offsetX = (1 - p) * direction * 24;
        const rightInset = (1 - p) * 100;

        for (const cell of cells) {
          cell.style.opacity = String(p);
          cell.style.transform = `translateX(${offsetX}px)`;
          cell.style.clipPath = `inset(0 ${rightInset}% 0 0)`;
        }
      }

      window.__TABLE_ANIMATION__ = {
        set(progress) {
          const t = clamp(progress);

          /*
            5%–22%:
            Title fades in and settles downward by 16px.
          */
          const titleProgress = easeOutCubic((t - 0.05) / 0.17);

          for (const node of titleNodes) {
            node.style.opacity = String(titleProgress);
            node.style.transform =
              `translateY(${(1 - titleProgress) * -16}px)`;
          }

          /*
            18%–36%:
            Header cells wipe in from the left.
          */
          setCellState(
            headerCells,
            (t - 0.18) / 0.18,
            -1
          );

          /*
            32%–86%:
            Body rows cascade downward. Alternating rows arrive from opposite
            sides by only 24px, so it feels constructed—not like a slideshow.
          */
          const bodyStart = 0.32;
          const bodyEnd = 0.86;
          const rowCount = Math.max(1, bodyCellRows.length);
          const rowStep = (bodyEnd - bodyStart) / rowCount;
          const rowRevealDuration = Math.max(0.11, rowStep * 2.2);

          bodyCellRows.forEach((cells, index) => {
            const rowStart = bodyStart + index * rowStep;
            const direction = index % 2 === 0 ? -1 : 1;

            setCellState(
              cells,
              (t - rowStart) / rowRevealDuration,
              direction
            );
          });

          /*
            87%–100%:
            Quietly outline a column whose header contains "calor".
            This should find Calories, Caloric Density, Calories/Oz, etc.
          */
          const highlightProgress = easeOutCubic((t - 0.87) / 0.13);
          const alpha = 0.30 * highlightProgress;

          for (const cell of highlightCells) {
            cell.style.boxShadow =
              `inset 0 0 0 2px rgba(193, 132, 56, ${alpha})`;
          }
        },

        info: {
          sourceWidth: box.width,
          sourceHeight: box.height,
          scale,
          titleNodeCount: titleNodes.length,
          headerRowCount: headerRows.length,
          bodyRowCount: bodyRows.length,
          caloricColumnIndex,
        },
      };

      window.__TABLE_ANIMATION__.set(0);

      return window.__TABLE_ANIMATION__.info;
    }, {
      selector: SELECTOR,
      width: WIDTH,
      height: HEIGHT,
      maxTableWidth: MAX_TABLE_WIDTH,
      maxTableHeight: MAX_TABLE_HEIGHT,
    });

    console.log(
      `Rendered table source: ` +
      `${Math.round(setupInfo.sourceWidth)}x${Math.round(setupInfo.sourceHeight)} CSS px`
    );

    console.log(
      `Rows: ${setupInfo.bodyRowCount}; ` +
      `highlight column index: ${setupInfo.caloricColumnIndex}; ` +
      `export scale: ${setupInfo.scale.toFixed(3)}`
    );

    for (let frame = 0; frame < TOTAL_FRAMES; frame += 1) {
      const progress = frame / (TOTAL_FRAMES - 1);

      await page.evaluate((value) => {
        window.__TABLE_ANIMATION__.set(value);
      }, progress);

      await page.screenshot({
        path: getFramePath(frame),
        omitBackground: true,
      });

      if (
        frame === 0 ||
        frame === TOTAL_FRAMES - 1 ||
        frame % 5 === 0
      ) {
        process.stdout.write(
          `\rRendered frame ${String(frame + 1).padStart(3, ' ')}/${TOTAL_FRAMES}`
        );
      }
    }

    process.stdout.write('\n');
    console.log(`Done: ${OUTPUT_DIR}`);
  } finally {
    if (browser) {
      await browser.close();
    }

    await closeServer(server);
  }
}

main().catch((error) => {
  console.error('\nTable-frame render failed:\n');
  console.error(error.stack || error.message);
  process.exitCode = 1;
});
