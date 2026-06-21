const canvas = document.getElementById("stage");
const ctx = canvas.getContext("2d");

const playBtn = document.getElementById("play");
const pauseBtn = document.getElementById("pause");
const exportBtn = document.getElementById("export");
const scrub = document.getElementById("scrub");
const statusEl = document.getElementById("status");

let cfg;
let shots = [];
let pageCache = new Map();
let totalSequenceFrames = 0;
let playing = false;
let startTime = 0;
let raf = null;
let currentProgress = 0;

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function easeInOut(t) {
  t = clamp(t, 0, 1);
  return t < 0.5
    ? 4 * t * t * t
    : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function smoothStep(edge0, edge1, value) {
  if (edge0 === edge1) return value >= edge1 ? 1 : 0;
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}
function hashNoise(seed) {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

function signedNoise(seed) {
  return hashNoise(seed) * 2 - 1;
}
function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Missing or failed image: ${src}`));
    img.src = src;
  });
}

function pagePath(pageNumber) {
  if (Number(pageNumber) === 0) return "__TRANSPARENT_PAGE__";

  const source = cfg.source || {};
  const prefix = source.prefix || "input/pt2";
  const extension = source.extension || "png";

  return `${prefix}-${pageNumber}.${extension}`;
}

function createTransparentPageImage() {
  const off = document.createElement("canvas");
  off.width = cfg?.page?.width || 840;
  off.height = cfg?.page?.height || 1180;
  return off;
}

async function loadPageImage(pageNumber) {
  const path = pagePath(pageNumber);

  if (pageCache.has(path)) return pageCache.get(path);

  let img;

  if (path === "__TRANSPARENT_PAGE__") {
    img = createTransparentPageImage();
  } else {
    statusEl.textContent = `Loading ${path}`;
    img = await loadImage(path);
  }

  pageCache.set(path, img);
  return img;
}

function getPageImage(pageNumber) {
  const path = pagePath(pageNumber);
  const img = pageCache.get(path);

  if (!img) throw new Error(`Page image not loaded: ${path}`);

  return img;
}

function mergeShotDefaults(rawShot) {
  return {
    ...(cfg.defaultShot || {}),
    ...rawShot
  };
}

function buildAllSheets(startLeft, endLeft) {
  const sheets = [];

  for (let front = startLeft + 1; front <= endLeft; front += 2) {
    sheets.push({
      front,
      back: Math.min(front + 1, endLeft)
    });
  }

  return sheets;
}

function reduceVisibleSheets(allSheets, maxVisibleSheets, endLeft) {
  maxVisibleSheets = Math.max(1, Math.floor(Number(maxVisibleSheets || 1)));

  if (allSheets.length <= maxVisibleSheets) return allSheets.map(s => ({ ...s }));

  const keepStart = Math.min(4, Math.floor(maxVisibleSheets * 0.25));
  const keepEnd = Math.min(4, Math.floor(maxVisibleSheets * 0.25));
  const middleCount = Math.max(0, maxVisibleSheets - keepStart - keepEnd);

  const reduced = [];

  for (let i = 0; i < keepStart && i < allSheets.length; i++) {
    reduced.push({ ...allSheets[i] });
  }

  const middleStart = keepStart;
  const middleEnd = allSheets.length - keepEnd - 1;

  for (let i = 0; i < middleCount && middleEnd >= middleStart; i++) {
    const t = middleCount <= 1 ? 0.5 : i / (middleCount - 1);
    const index = Math.round(middleStart + t * (middleEnd - middleStart));
    const sheet = allSheets[index];

    if (sheet && !reduced.some(s => s.front === sheet.front && s.back === sheet.back)) {
      reduced.push({ ...sheet });
    }
  }

  for (let i = Math.max(0, allSheets.length - keepEnd); i < allSheets.length; i++) {
    const sheet = allSheets[i];

    if (sheet && !reduced.some(s => s.front === sheet.front && s.back === sheet.back)) {
      reduced.push({ ...sheet });
    }
  }

  if (reduced.length === 0) reduced.push({ ...allSheets[allSheets.length - 1] });

  reduced.sort((a, b) => a.front - b.front);

  return reduced;
}

function prepareShots() {
  if (!Array.isArray(cfg.shots) || cfg.shots.length === 0) {
    throw new Error("config.json needs a shots array.");
  }

  return cfg.shots.map((rawShot, index) => {
    const shot = mergeShotDefaults(rawShot);
    const startLeft = Number(shot.startLeft);
    const endLeft = Number(shot.endLeft);

    if (!Number.isFinite(startLeft) || !Number.isFinite(endLeft)) {
      throw new Error(`Shot ${index + 1} is missing startLeft or endLeft.`);
    }

    if (endLeft <= startLeft) {
      throw new Error(`Shot ${index + 1} must have endLeft greater than startLeft.`);
    }

    const frames = Math.max(2, Number(shot.frames || cfg.frames || 120));
    const maxVisibleSheets = Math.max(1, Number(shot.maxVisibleSheets || 12));
    const allSheets = buildAllSheets(startLeft, endLeft);
    const sheets = reduceVisibleSheets(allSheets, maxVisibleSheets, endLeft);

    return {
      index,
      name: shot.name || `shot-${String(index + 1).padStart(3, "0")}`,
      startLeft,
      endLeft,
      startRight: startLeft + 1,
      endRight: endLeft + 1,
      frames,
      lag: Number(shot.lag ?? 0.03),
      sheetOffsetX: Number(shot.sheetOffsetX ?? 1.0),
      sheetOffsetY: Number(shot.sheetOffsetY ?? 1.1),
      fanAmount: Number(shot.fanAmount ?? 0.65),
      fanCurl: Number(shot.fanCurl ?? 0.035),
      edgeLineAlpha: Number(shot.edgeLineAlpha ?? 0.36),
      edgeLineWidth: Number(shot.edgeLineWidth ?? 1.1),
      dogEarEnabled: shot.dogEarEnabled !== false,
      dogEarSize: Number(shot.dogEarSize ?? 72),
      dogEarDrop: Number(shot.dogEarDrop ?? 82),
      dogEarAlpha: Number(shot.dogEarAlpha ?? 0.58),
      entropy: Number(shot.entropy ?? 0.18),
lagJitter: Number(shot.lagJitter ?? 0.22),
curlJitter: Number(shot.curlJitter ?? 0.16),
offsetJitter: Number(shot.offsetJitter ?? 0.18),
      maxVisibleSheets,
      allSheetCount: allSheets.length,
      visibleSheetCount: sheets.length,
      leftRevealMode: shot.leftRevealMode || "normal",
      sheets
    };
  });
}

function getMaxPageNeeded() {
  let maxPage = 0;

  for (const shot of shots) {
    maxPage = Math.max(maxPage, shot.startLeft, shot.startRight, shot.endLeft, shot.endRight);

    for (const sheet of shot.sheets) {
      maxPage = Math.max(maxPage, sheet.front, sheet.back);
    }
  }

  return maxPage;
}

async function loadAllShotImages() {
  const pages = new Set();

  for (const shot of shots) {
    pages.add(shot.startLeft);
    pages.add(shot.startRight);
    pages.add(shot.endLeft);
    pages.add(shot.endRight);

    for (const sheet of shot.sheets) {
      pages.add(sheet.front);
      pages.add(sheet.back);
    }
  }

  const list = Array.from(pages).sort((a, b) => a - b);

  for (let i = 0; i < list.length; i++) {
    const pageNumber = list[i];
    statusEl.textContent = `Loading page ${i + 1}/${list.length}: ${pagePath(pageNumber)}`;
    await loadPageImage(pageNumber);
  }
}

function getShotAtFrame(globalFrame) {
  let offset = 0;

  for (const shot of shots) {
    const start = offset;
    const end = offset + shot.frames;

    if (globalFrame < end) {
      const localFrame = globalFrame - start;
      const localProgress = shot.frames <= 1 ? 1 : localFrame / (shot.frames - 1);

      return {
        shot,
        localFrame,
        localProgress: clamp(localProgress, 0, 1),
        globalFrame
      };
    }

    offset = end;
  }

  const lastShot = shots[shots.length - 1];

  return {
    shot: lastShot,
    localFrame: lastShot.frames - 1,
    localProgress: 1,
    globalFrame: totalSequenceFrames - 1
  };
}

function getShotAtGlobalProgress(globalProgress) {
  const frame = Math.round(
    clamp(globalProgress, 0, 1) * Math.max(0, totalSequenceFrames - 1)
  );

  return getShotAtFrame(frame);
}

function getLayout() {
  const pageW = cfg.page.width;
  const pageH = cfg.page.height;
  const gutter = cfg.page.gutter || 20;
  const spreadW = pageW * 2;

  const leftX = (cfg.width - spreadW) / 2;
  const rightX = leftX + pageW;
  const pageY = cfg.page.y;

  return {
    pageW,
    pageH,
    gutter,
    spreadW,
    leftX,
    rightX,
    pageY,
    spineX: rightX
  };
}

function getBookDepthState(progress, shot) {
  const b3d = cfg.book3D || {};
  const rawProgress = clamp(progress, 0, 1);
  const p = easeInOut(rawProgress);

  const configuredTotal = Number((cfg.source && cfg.source.totalPages) || 254);
  const totalPages = Math.max(1, configuredTotal, getMaxPageNeeded(), shot.endRight);
  const maxDepth = Number(b3d.maxDepth ?? 22);

  const movingLeftPage = shot.startLeft + (shot.endLeft - shot.startLeft) * p;
  const leftRatio = clamp(movingLeftPage / totalPages, 0, 1);

  let leftDepth = maxDepth * leftRatio;
  const rightDepth = maxDepth * (1 - leftRatio);

  let leftReveal = 1;
  const delayLeft =
    shot.leftRevealMode === "after-flip" ||
    (b3d.delayLeftDepthWhenStartLeftIsZero && shot.startLeft <= 0);

  if (delayLeft) {
    leftReveal = smoothStep(0.965, 1.0, rawProgress);
    leftDepth *= leftReveal;
  }

  return {
    rawProgress,
    p,
    totalPages,
    maxDepth,
    skew: Number(b3d.skew ?? 8),
    pageLineCount: Number(b3d.pageLineCount ?? 12),
    pageLineAlpha: Number(b3d.pageLineAlpha ?? 0.16),
    shadowAlpha: Number(b3d.shadowAlpha ?? 0.24),
    leftDepth,
    rightDepth,
    leftAlpha: maxDepth <= 0 ? 0 : clamp(leftDepth / maxDepth, 0, 1),
    rightAlpha: maxDepth <= 0 ? 0 : clamp(rightDepth / maxDepth, 0, 1),
    leftReveal
  };
}

function drawRoundedImage(img, x, y, w, h, r) {
  ctx.save();

  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
  ctx.clip();

  ctx.drawImage(img, x, y, w, h);
  ctx.restore();
}

function drawBackground() {
  ctx.clearRect(0, 0, cfg.width, cfg.height);

  if (cfg.transparent) return;

  ctx.fillStyle = cfg.background || "#181410";
  ctx.fillRect(0, 0, cfg.width, cfg.height);
}

function drawBookDepth(progress, layout, shot) {
  const b3d = cfg.book3D || {};
  if (b3d.enabled === false) return;

  const { leftX, rightX, pageY, pageW, pageH, spineX } = layout;
  const state = getBookDepthState(progress, shot);

  const {
    maxDepth,
    skew,
    pageLineCount,
    pageLineAlpha,
    shadowAlpha,
    leftDepth,
    rightDepth,
    leftAlpha,
    rightAlpha,
    leftReveal
  } = state;

  function drawStackShadow(x, y, w, h, depth, side, alphaMult = 1) {
    if (depth <= 0.35 || alphaMult <= 0.001) return;

    const dir = side === "left" ? -1 : 1;
    const dx = dir * skew;
    const dy = depth;

    ctx.save();
    ctx.globalAlpha = shadowAlpha * alphaMult;
    ctx.filter = "blur(16px)";
    ctx.fillStyle = "#000";

    ctx.beginPath();
    ctx.moveTo(x + dx * 0.22, y + h + dy * 0.22);
    ctx.lineTo(x + w + dx * 0.22, y + h + dy * 0.22);
    ctx.lineTo(x + w + dx * 1.15, y + h + dy * 1.35);
    ctx.lineTo(x + dx * 1.15, y + h + dy * 1.35);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawStackBlock(x, y, w, h, depth, side, alphaMult = 1) {
    if (depth <= 0.35 || alphaMult <= 0.001) return;

    const dir = side === "left" ? -1 : 1;
    const dx = dir * skew;
    const dy = depth;

    drawStackShadow(x, y, w, h, depth, side, alphaMult);

    ctx.save();
    ctx.globalAlpha = alphaMult;

    const bottomGrad = ctx.createLinearGradient(x, y + h, x, y + h + dy);
    bottomGrad.addColorStop(0.00, "rgba(238,229,209,0.94)");
    bottomGrad.addColorStop(0.40, "rgba(214,201,173,0.90)");
    bottomGrad.addColorStop(1.00, "rgba(142,119,84,0.84)");

    ctx.fillStyle = bottomGrad;
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x + w + dx, y + h + dy);
    ctx.lineTo(x + dx, y + h + dy);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = alphaMult;

    const edgeX = side === "left" ? x : x + w;
    const edgeGrad = ctx.createLinearGradient(edgeX, 0, edgeX + dx, 0);

    if (side === "left") {
      edgeGrad.addColorStop(0.00, "rgba(113,91,61,0.78)");
      edgeGrad.addColorStop(0.55, "rgba(199,184,151,0.88)");
      edgeGrad.addColorStop(1.00, "rgba(238,229,209,0.92)");
    } else {
      edgeGrad.addColorStop(0.00, "rgba(238,229,209,0.92)");
      edgeGrad.addColorStop(0.45, "rgba(199,184,151,0.88)");
      edgeGrad.addColorStop(1.00, "rgba(113,91,61,0.78)");
    }

    ctx.fillStyle = edgeGrad;
    ctx.beginPath();

    if (side === "left") {
      ctx.moveTo(x, y);
      ctx.lineTo(x + dx, y + dy);
      ctx.lineTo(x + dx, y + h + dy);
      ctx.lineTo(x, y + h);
    } else {
      ctx.moveTo(x + w, y);
      ctx.lineTo(x + w + dx, y + dy);
      ctx.lineTo(x + w + dx, y + h + dy);
      ctx.lineTo(x + w, y + h);
    }

    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = pageLineAlpha * alphaMult;
    ctx.strokeStyle = "rgba(62,48,31,0.72)";
    ctx.lineWidth = 0.7;

    for (let i = 1; i <= pageLineCount; i++) {
      const t = i / (pageLineCount + 1);
      const yy = y + h + dy * t;
      const xx = dx * t;

      ctx.beginPath();
      ctx.moveTo(x + xx, yy);
      ctx.lineTo(x + w + xx, yy);
      ctx.stroke();
    }

    ctx.restore();

    ctx.save();
    ctx.globalAlpha = pageLineAlpha * 0.85 * alphaMult;
    ctx.strokeStyle = "rgba(64,49,30,0.66)";
    ctx.lineWidth = 0.65;

    for (let i = 1; i <= pageLineCount; i++) {
      const t = i / (pageLineCount + 1);
      const yy0 = y + dy * t;
      const yy1 = y + h + dy * t;

      if (side === "left") {
        const xx = x + dx * t;
        ctx.beginPath();
        ctx.moveTo(xx, yy0);
        ctx.lineTo(xx, yy1);
        ctx.stroke();
      } else {
        const xx = x + w + dx * t;
        ctx.beginPath();
        ctx.moveTo(xx, yy0);
        ctx.lineTo(xx, yy1);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  drawStackBlock(rightX, pageY, pageW, pageH, rightDepth, "right", rightAlpha);
  drawStackBlock(leftX, pageY, pageW, pageH, leftDepth, "left", leftAlpha * leftReveal);

  ctx.save();
  const spineGrad = ctx.createLinearGradient(
    spineX - maxDepth * 0.75,
    0,
    spineX + maxDepth * 0.75,
    0
  );

  spineGrad.addColorStop(0.00, "rgba(0,0,0,0.00)");
  spineGrad.addColorStop(0.40, "rgba(0,0,0,0.18)");
  spineGrad.addColorStop(0.50, "rgba(0,0,0,0.30)");
  spineGrad.addColorStop(0.60, "rgba(0,0,0,0.18)");
  spineGrad.addColorStop(1.00, "rgba(0,0,0,0.00)");

  ctx.fillStyle = spineGrad;
  ctx.fillRect(
    spineX - maxDepth * 0.75,
    pageY + maxDepth * 0.20,
    maxDepth * 1.5,
    pageH + maxDepth * 0.55
  );
  ctx.restore();
}

function drawBasePages(layout, shot) {
  const { leftX, rightX, pageY, pageW, pageH, gutter, spineX } = layout;
  const r = cfg.page.radius || 6;

  drawRoundedImage(getPageImage(shot.startLeft), leftX, pageY, pageW, pageH, r);
  drawRoundedImage(getPageImage(shot.endRight), rightX, pageY, pageW, pageH, r);

  const gutterGrad = ctx.createLinearGradient(spineX - gutter / 2, 0, spineX + gutter / 2, 0);
  gutterGrad.addColorStop(0.00, "rgba(0,0,0,.22)");
  gutterGrad.addColorStop(0.35, "rgba(0,0,0,.08)");
  gutterGrad.addColorStop(0.50, "rgba(255,255,255,.08)");
  gutterGrad.addColorStop(0.65, "rgba(0,0,0,.08)");
  gutterGrad.addColorStop(1.00, "rgba(0,0,0,.22)");

  ctx.fillStyle = gutterGrad;
  ctx.fillRect(spineX - gutter / 2, pageY, gutter, pageH);

  ctx.strokeStyle = "rgba(255,255,255,.18)";
  ctx.lineWidth = 1;
  ctx.strokeRect(leftX, pageY, pageW, pageH);
  ctx.strokeRect(rightX, pageY, pageW, pageH);
}

function drawPageVolumeOverlay(progress, layout, shot) {
  const b3d = cfg.book3D || {};
  if (b3d.enabled === false) return;

  const { leftX, rightX, pageY, pageW, pageH, spineX } = layout;
  const state = getBookDepthState(progress, shot);
  const { p, leftAlpha, rightAlpha, leftReveal } = state;

  ctx.save();

  if (leftAlpha > 0.01 && leftReveal > 0.01) {
    ctx.save();
    ctx.globalAlpha = leftAlpha * leftReveal;

    const leftSurface = ctx.createLinearGradient(leftX, 0, spineX, 0);
    leftSurface.addColorStop(0.00, "rgba(0,0,0,0.07)");
    leftSurface.addColorStop(0.72, "rgba(0,0,0,0.00)");
    leftSurface.addColorStop(1.00, "rgba(0,0,0,0.13)");

    ctx.fillStyle = leftSurface;
    ctx.fillRect(leftX, pageY, pageW, pageH);

    ctx.strokeStyle = "rgba(255,248,225,0.22)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(leftX + 1, pageY + 8);
    ctx.lineTo(leftX + 1, pageY + pageH - 8);
    ctx.stroke();

    const leftBottomGrad = ctx.createLinearGradient(0, pageY + pageH * 0.88, 0, pageY + pageH);
    leftBottomGrad.addColorStop(0.00, "rgba(0,0,0,0.00)");
    leftBottomGrad.addColorStop(1.00, "rgba(0,0,0,0.13)");

    ctx.fillStyle = leftBottomGrad;
    ctx.fillRect(leftX, pageY + pageH * 0.88, pageW, pageH * 0.12);
    ctx.restore();
  }

  if (rightAlpha > 0.01) {
    ctx.save();
    ctx.globalAlpha = rightAlpha;

    const rightSurface = ctx.createLinearGradient(spineX, 0, rightX + pageW, 0);
    rightSurface.addColorStop(0.00, "rgba(0,0,0,0.14)");
    rightSurface.addColorStop(0.28, "rgba(0,0,0,0.00)");
    rightSurface.addColorStop(1.00, `rgba(0,0,0,${0.08 - 0.03 * p})`);

    ctx.fillStyle = rightSurface;
    ctx.fillRect(rightX, pageY, pageW, pageH);

    const rightBottomGrad = ctx.createLinearGradient(0, pageY + pageH * 0.88, 0, pageY + pageH);
    rightBottomGrad.addColorStop(0.00, "rgba(0,0,0,0.00)");
    rightBottomGrad.addColorStop(1.00, "rgba(0,0,0,0.13)");

    ctx.fillStyle = rightBottomGrad;
    ctx.fillRect(rightX, pageY + pageH * 0.88, pageW, pageH * 0.12);

    ctx.strokeStyle = "rgba(255,248,225,0.22)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rightX + pageW - 1, pageY + 8);
    ctx.lineTo(rightX + pageW - 1, pageY + pageH - 8);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

function drawPageTurnShadow(progress, layout) {
  const { leftX, pageW, pageH, pageY, spineX } = layout;
  const p = clamp(progress, 0, 1);
  const intensity = Math.sin(p * Math.PI);

  if (intensity <= 0.01) return;

  const slices = cfg.slices || 88;
  const localW = 1;

  const shadowLiftX = 0.10;
  const shadowLiftY = 0.34;
  const broadAlpha = 0.26;
  const broadBlur = 18;
  const closeAlpha = 0.20;
  const closeBlur = 7;
  const creaseAlpha = 0.24;
  const creaseBlur = 9;
  const overlapPx = 3.5;

  function clipToPages() {
    ctx.beginPath();
    ctx.rect(leftX, pageY, pageW * 2, pageH);
    ctx.clip();
  }

  function pageBoundary(u) {
    const delayed = clamp((p * 1.08 - (1 - u) * 0.10) / 0.98, 0, 1);
    const t = easeInOut(delayed);
    const theta = t * Math.PI;
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    const x = spineX + pageW * u * c;
    const lift =
      s *
      pageH *
      0.105 *
      Math.pow(u, 0.85) *
      (0.70 + 0.30 * Math.sin(u * Math.PI));
    const y = pageY - lift;

    return { x, y, theta, lift };
  }

  function drawStripShadowLayer(alpha, blur, xScale, yScale, extraSpread) {
    ctx.save();
    clipToPages();
    ctx.globalAlpha = alpha * intensity;
    ctx.filter = `blur(${blur}px)`;
    ctx.fillStyle = "#000";

    for (let i = 0; i < slices; i++) {
      const u0 = i / slices;
      const u1 = (i + 1) / slices;
      const uc = (u0 + u1) / 2;
      const p0 = pageBoundary(u0);
      const p1 = pageBoundary(u1);
      const pc = pageBoundary(uc);
      const castX = pc.lift * shadowLiftX * xScale;
      const castY = pc.lift * shadowLiftY * yScale;
      const x0 = p0.x + castX;
      const y0 = p0.y + castY;
      const x1 = p1.x + castX;
      const y1 = p1.y + castY;
      const dx = x1 - x0;
      const dy = y1 - y0;
      const len = Math.hypot(dx, dy) || 1;
      const ex = dx / len;
      const ey = dy / len;
      const spread = overlapPx + extraSpread;
      const leftPoint = i === 0
        ? { x: x0, y: y0 }
        : { x: x0 - ex * spread, y: y0 - ey * spread };
      const rightPoint = { x: x1 + ex * spread, y: y1 + ey * spread };
      const edgeFade = Math.sin(Math.PI * clamp(uc, 0, 1)) * 0.55 + 0.45;
      const foldBoost = Math.max(0, 1 - Math.abs(p1.theta - Math.PI / 2) / (Math.PI * 0.45));
      const stripAlpha = 0.55 * edgeFade + 0.45 * foldBoost;

      ctx.save();
      ctx.globalAlpha = alpha * intensity * stripAlpha;
      ctx.transform(
        (rightPoint.x - leftPoint.x) / localW,
        (rightPoint.y - leftPoint.y) / localW,
        0,
        1,
        leftPoint.x,
        leftPoint.y
      );
      ctx.fillRect(0, pageH * -0.015, localW, pageH * 1.03);
      ctx.restore();
    }

    ctx.restore();
  }

  function drawCreaseShadow() {
    let foldU = 0.5;
    let bestDist = Infinity;

    for (let i = 0; i <= 100; i++) {
      const u = i / 100;
      const b = pageBoundary(u);
      const dist = Math.abs(b.theta - Math.PI / 2);

      if (dist < bestDist) {
        bestDist = dist;
        foldU = u;
      }
    }

    const foldStrength = clamp(1 - bestDist / (Math.PI * 0.34), 0, 1);
    if (foldStrength <= 0.02) return;

    const center = pageBoundary(foldU);
    const left = pageBoundary(clamp(foldU - 0.035, 0, 1));
    const right = pageBoundary(clamp(foldU + 0.035, 0, 1));
    const castX = center.lift * shadowLiftX * 0.85;
    const castY = center.lift * shadowLiftY * 0.85;
    const x0 = left.x + castX;
    const x1 = right.x + castX;

    ctx.save();
    clipToPages();
    ctx.globalAlpha = creaseAlpha * intensity * foldStrength;
    ctx.filter = `blur(${creaseBlur}px)`;

    const grad = ctx.createLinearGradient(x0, 0, x1, 0);
    grad.addColorStop(0.00, "rgba(0,0,0,0.00)");
    grad.addColorStop(0.45, "rgba(0,0,0,0.95)");
    grad.addColorStop(0.55, "rgba(0,0,0,0.95)");
    grad.addColorStop(1.00, "rgba(0,0,0,0.00)");

    ctx.fillStyle = grad;
    ctx.fillRect(
      Math.min(x0, x1) - pageW * 0.06,
      pageY + pageH * 0.02 + castY * 0.20,
      Math.abs(x1 - x0) + pageW * 0.12,
      pageH * 0.96
    );
    ctx.restore();
  }

  function drawOuterEdgeShadow() {
    const edge = pageBoundary(1);
    const castX = edge.lift * shadowLiftX;
    const castY = edge.lift * shadowLiftY;
    const x = edge.x + castX;

    ctx.save();
    clipToPages();
    ctx.globalAlpha = 0.14 * intensity;
    ctx.filter = "blur(6px)";

    const grad = ctx.createLinearGradient(x - pageW * 0.035, 0, x + pageW * 0.055, 0);
    grad.addColorStop(0.00, "rgba(0,0,0,0.00)");
    grad.addColorStop(0.38, "rgba(0,0,0,0.75)");
    grad.addColorStop(1.00, "rgba(0,0,0,0.00)");

    ctx.fillStyle = grad;
    ctx.fillRect(
      x - pageW * 0.04,
      pageY + pageH * 0.02 + castY * 0.12,
      pageW * 0.10,
      pageH * 0.96
    );
    ctx.restore();
  }

  function drawSpineContactShadow() {
    const x = spineX - pageW * p * 0.045;

    ctx.save();
    clipToPages();
    ctx.globalAlpha = 0.12 * intensity;
    ctx.filter = "blur(5px)";

    const grad = ctx.createLinearGradient(x - pageW * 0.04, 0, x + pageW * 0.05, 0);
    grad.addColorStop(0.00, "rgba(0,0,0,0.00)");
    grad.addColorStop(0.50, "rgba(0,0,0,0.80)");
    grad.addColorStop(1.00, "rgba(0,0,0,0.00)");

    ctx.fillStyle = grad;
    ctx.fillRect(
      x - pageW * 0.045,
      pageY + pageH * 0.02,
      pageW * 0.095,
      pageH * 0.96
    );
    ctx.restore();
  }

  drawStripShadowLayer(broadAlpha, broadBlur, 1.0, 1.0, 4);
  drawStripShadowLayer(closeAlpha, closeBlur, 0.55, 0.55, 1);
  drawCreaseShadow();
  drawOuterEdgeShadow();
  drawSpineContactShadow();
}

function drawTurningPage(progress, layout, shot) {
  const { pageW, pageH, pageY, spineX } = layout;
  const fanAmount = Number(shot.fanAmount ?? 0.65);
  const fanCurl = Number(shot.fanCurl ?? 0.035);
  const slices = cfg.slices || 88;
  const localW = 1;
  const overlapPx = 2.8;
  const srcBleedPx = 2;
  const sheets = shot.sheets;
  const sheetCount = sheets.length;
  const lag = Number(shot.lag ?? 0.03);
  const sheetOffsetX = Number(shot.sheetOffsetX ?? 1.0);
  const sheetOffsetY = Number(shot.sheetOffsetY ?? 1.1);
  const edgeLineAlpha = Number(shot.edgeLineAlpha ?? 0.36);
  const edgeLineWidth = Number(shot.edgeLineWidth ?? 1.1);
  const backFaceThreshold = Number(cfg.pageTurn?.backFaceThreshold ?? 0.42);
  const multiEnabled = sheetCount > 1;

  function sheetProgress(sheetIndex) {
  if (!multiEnabled) return clamp(progress, 0, 1);

  const entropy = Number(shot.entropy ?? 0.18);
  const lagJitter = Number(shot.lagJitter ?? 0.22);

  const n = signedNoise(shot.startLeft * 101 + shot.endLeft * 17 + sheetIndex * 37);
  const jitteredLag = lag * (1 + n * lagJitter * entropy);

  const startDelay = sheetIndex * jitteredLag;

  return clamp(
    (progress - startDelay) / Math.max(0.001, 1 - startDelay),
    0,
    1
  );
}
  function pageBoundary(u, localProgress, sheetIndex) {
    const entropy = Number(shot.entropy ?? 0.18);
const curlJitter = Number(shot.curlJitter ?? 0.16);
const offsetJitter = Number(shot.offsetJitter ?? 0.18);

const sheetNoise = signedNoise(shot.startLeft * 71 + shot.endLeft * 29 + sheetIndex * 53);
const curlNoise = 1 + sheetNoise * curlJitter * entropy;
const offsetNoise = 1 + sheetNoise * offsetJitter * entropy;
const fanDelay = multiEnabled
  ? sheetIndex * fanCurl * curlNoise * Math.sin(u * Math.PI)
  : 0;
      const delayed = clamp((localProgress * 1.08 - (1 - u) * 0.10 - fanDelay) / 0.98, 0, 1);
    const t = easeInOut(delayed);
    const theta = t * Math.PI;
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    const x = spineX + pageW * u * c;
    const lift =
      s *
      pageH *
      0.105 *
      Math.pow(u, 0.85) *
      (0.70 + 0.30 * Math.sin(u * Math.PI));
    const y = pageY - lift;
    const cascadeVisibility = Math.sin(localProgress * Math.PI);
    const offsetStrength = 0.25 + cascadeVisibility * 0.75;
const offsetX =
  multiEnabled
    ? sheetIndex * sheetOffsetX * fanAmount * offsetNoise * offsetStrength * Math.sin(theta * 0.85)
    : 0;

const offsetY =
  multiEnabled
    ? sheetIndex * sheetOffsetY * fanAmount * offsetNoise * offsetStrength * (0.35 + Math.sin(theta) * 0.65)
    : 0;

    return {
      x: x + offsetX,
      y: y + offsetY,
      theta,
      s,
      lift
    };
  }

  function drawSheetEdgeLines(localProgress, sheetIndex) {
    if (!multiEnabled) return;

    const edge = pageBoundary(1, localProgress, sheetIndex);
    const nearEdge = pageBoundary(0.965, localProgress, sheetIndex);
    const edgeStrength = 0.28 + Math.sin(localProgress * Math.PI) * 0.72;

    ctx.save();
    ctx.globalAlpha = edgeLineAlpha * edgeStrength;
    ctx.lineWidth = edgeLineWidth;
    ctx.strokeStyle = "rgba(68,55,38,0.95)";
    ctx.filter = "blur(0.2px)";
    ctx.beginPath();
    ctx.moveTo(edge.x, edge.y + pageH * 0.012);
    ctx.lineTo(edge.x, edge.y + pageH * 0.988);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = edgeLineAlpha * 0.38 * edgeStrength;
    ctx.lineWidth = Math.max(0.8, edgeLineWidth * 0.75);
    ctx.strokeStyle = "rgba(255,245,220,0.75)";
    ctx.filter = "blur(0.15px)";
    ctx.beginPath();
    ctx.moveTo(nearEdge.x, nearEdge.y + pageH * 0.02);
    ctx.lineTo(nearEdge.x, nearEdge.y + pageH * 0.98);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = edgeLineAlpha * 0.26 * edgeStrength;
    ctx.lineWidth = Math.max(0.7, edgeLineWidth * 0.7);
    ctx.strokeStyle = "rgba(65,52,37,0.8)";
    ctx.beginPath();
    ctx.moveTo(nearEdge.x, nearEdge.y + pageH * 0.985);
    ctx.lineTo(edge.x, edge.y + pageH * 0.99);
    ctx.stroke();
    ctx.restore();
  }

  function drawSheet(sheet, sheetIndex, pass = "both") {
    const localProgress = sheetProgress(sheetIndex);
    const sheetOpacity = 1;

    const srcFront = getPageImage(sheet.front);
    const srcBack = getPageImage(sheet.back);

    for (let i = 0; i < slices; i++) {
      const u0 = i / slices;
      const u1 = (i + 1) / slices;
      const uc = (u0 + u1) / 2;
      const p0 = pageBoundary(u0, localProgress, sheetIndex);
      const p1 = pageBoundary(u1, localProgress, sheetIndex);
      const useBack = p1.theta > Math.PI * backFaceThreshold;

      // A page can have right/front-facing strips and left/back-facing
      // strips in the same frame. They need opposite stack orders.
      if (pass === "front" && useBack) continue;
      if (pass === "back" && !useBack) continue;

      const img = useBack ? srcBack : srcFront;
      const activeSliceW = img.width / slices;
      const rawSx = useBack ? (slices - i - 1) * activeSliceW : i * activeSliceW;
      const sx = clamp(rawSx - srcBleedPx, 0, img.width - 1);
      const sw = clamp(activeSliceW + 1 + srcBleedPx * 2, 1, img.width - sx);
      const dx = p1.x - p0.x;
      const dy = p1.y - p0.y;
      const len = Math.hypot(dx, dy) || 1;
      const ex = dx / len;
      const ey = dy / len;
      const p0o = i === 0
        ? { x: p0.x, y: p0.y }
        : { x: p0.x - ex * overlapPx, y: p0.y - ey * overlapPx };
      const p1o = { x: p1.x + ex * overlapPx, y: p1.y + ey * overlapPx };
      const topLeft = { x: p0o.x, y: p0o.y };
      const topRight = { x: p1o.x, y: p1o.y };
      const sheetDarken = sheetIndex * 0.008;
      const shade = 0.08 + Math.sin(p1.theta) * 0.31 + Math.abs(uc - 0.5) * 0.04 + sheetDarken;
      const highlight = Math.max(0, Math.sin(p1.theta) - 0.58) * 0.22;

      ctx.save();
      ctx.globalAlpha = sheetOpacity;
      ctx.transform(
        (topRight.x - topLeft.x) / localW,
        (topRight.y - topLeft.y) / localW,
        0,
        1,
        topLeft.x,
        topLeft.y
      );

      if (useBack) {
        ctx.translate(localW, 0);
        ctx.scale(-1, 1);
      }

      ctx.drawImage(img, sx, 0, sw, img.height, 0, 0, localW, pageH);

      if (shade > 0) {
        ctx.globalAlpha = sheetOpacity * shade;
        ctx.fillStyle = "#000";
        ctx.fillRect(0, 0, localW, pageH);
      }

      if (highlight > 0) {
        ctx.globalAlpha = sheetOpacity * highlight;
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, localW * 0.32, pageH);
      }

      ctx.restore();
    }

  }

  function drawDogEar() {
    if (shot.dogEarEnabled === false) return;

    const sheetIndex = 0;
    const localProgress = sheetProgress(sheetIndex);
    const strength =
      Math.sin(localProgress * Math.PI) *
      smoothStep(0.06, 0.22, localProgress) *
      (1 - smoothStep(0.86, 0.98, localProgress));

    if (strength <= 0.015) return;

    const size = Number(shot.dogEarSize ?? 72) * strength;
    const drop = Number(shot.dogEarDrop ?? 82) * strength;
    const alpha = Number(shot.dogEarAlpha ?? 0.58) * strength;
    const edge = pageBoundary(1, localProgress, sheetIndex);
    const inner = pageBoundary(0.90, localProgress, sheetIndex);
    const inner2 = pageBoundary(0.82, localProgress, sheetIndex);
    const vx = edge.x - inner.x;
    const vy = edge.y - inner.y;
    const len = Math.hypot(vx, vy) || 1;
    const ux = vx / len;
    const uy = vy / len;
    const dx = -uy;
    const dy = ux;
    const downX = dx * drop * 0.28;
    const downY = Math.abs(dy * drop) + drop * 0.72;

    const corner = { x: edge.x, y: edge.y + pageH * 0.006 };
    const foldBase = { x: edge.x - ux * size, y: edge.y - uy * size + pageH * 0.006 };
    const foldTip = { x: edge.x + downX - ux * size * 0.10, y: edge.y + downY };
    const creaseEnd = {
      x: edge.x - ux * size * 0.82,
      y: edge.y - uy * size * 0.82 + downY * 0.55
    };

    ctx.save();

    const foldGrad = ctx.createLinearGradient(corner.x, corner.y, foldTip.x, foldTip.y);
    foldGrad.addColorStop(0.00, "rgba(245,238,218,0.92)");
    foldGrad.addColorStop(0.45, "rgba(198,184,152,0.74)");
    foldGrad.addColorStop(1.00, "rgba(93,74,48,0.52)");

    ctx.globalAlpha = alpha;
    ctx.fillStyle = foldGrad;
    ctx.beginPath();
    ctx.moveTo(corner.x, corner.y);
    ctx.lineTo(foldBase.x, foldBase.y);
    ctx.quadraticCurveTo(inner2.x, inner2.y + drop * 0.28, foldTip.x, foldTip.y);
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = alpha * 0.75;
    ctx.strokeStyle = "rgba(60,45,28,0.70)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(corner.x, corner.y);
    ctx.quadraticCurveTo(inner.x, inner.y + drop * 0.28, creaseEnd.x, creaseEnd.y);
    ctx.stroke();

    ctx.globalAlpha = alpha * 0.55;
    ctx.strokeStyle = "rgba(255,250,232,0.75)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(foldBase.x, foldBase.y);
    ctx.quadraticCurveTo(inner.x, inner.y + drop * 0.10, foldTip.x, foldTip.y);
    ctx.stroke();
    ctx.restore();
  }

  /*
    Forward page cascade draw order:
    - earlier sheets draw first
    - later sheets draw last/on top
    - delayed later sheets are not drawn before they actually start
  */

  /*
    Correct multi-flip painter order:

    FRONT / RIGHT:
      Earlier sheets are above later sheets on the right stack.
      Draw later sheets first, then earlier sheets over them.

    BACK / LEFT:
      Later sheets land on top of earlier sheets on the left stack.
      Draw earlier sheets first, then later sheets over them.
  */

  // Right/front-facing strips: deepest sheet first.
  for (let s = sheetCount - 1; s >= 0; s--) {
    drawSheet(sheets[s], s, "front");
  }

  // Left/back-facing strips: earliest landed page first.
  for (let s = 0; s < sheetCount; s++) {
    drawSheet(sheets[s], s, "back");
  }

  // Cosmetic page-edge lines belong over both passes.
  for (let s = 0; s < sheetCount; s++) {
    drawSheetEdgeLines(sheetProgress(s), s);
  }

  drawDogEar();

  ctx.save();
  const spineGrad = ctx.createLinearGradient(spineX - 7, 0, spineX + 8, 0);
  spineGrad.addColorStop(0, "rgba(0,0,0,0.24)");
  spineGrad.addColorStop(0.42, "rgba(0,0,0,0.10)");
  spineGrad.addColorStop(0.58, "rgba(255,255,255,0.10)");
  spineGrad.addColorStop(1, "rgba(0,0,0,0.18)");

  ctx.fillStyle = spineGrad;
  ctx.fillRect(spineX - 6, pageY, 14, pageH);
  ctx.restore();
}

function drawVignette() {
  if (cfg.transparent || cfg.showVignette === false) return;

  const grad = ctx.createRadialGradient(
    cfg.width / 2,
    cfg.height / 2,
    cfg.height * 0.2,
    cfg.width / 2,
    cfg.height / 2,
    cfg.width * 0.62
  );

  grad.addColorStop(0, "rgba(0,0,0,0)");
  grad.addColorStop(1, "rgba(0,0,0,.42)");

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, cfg.width, cfg.height);
}

function renderShot(shot, progress) {
  const layout = getLayout();

  drawBackground(layout);
  drawBookDepth(progress, layout, shot);
  drawBasePages(layout, shot);
  drawPageVolumeOverlay(progress, layout, shot);
  drawPageTurnShadow(progress, layout);
  drawTurningPage(progress, layout, shot);
  drawVignette();
}

function renderGlobal(globalProgress) {
  currentProgress = clamp(globalProgress, 0, 1);
  scrub.value = Math.round(currentProgress * 1000);

  const info = getShotAtGlobalProgress(currentProgress);
  renderShot(info.shot, info.localProgress);

  const depthState = getBookDepthState(info.localProgress, info.shot);
  statusEl.textContent =
    `${info.shot.name} | frame ${info.localFrame + 1}/${info.shot.frames} | ` +
    `total ${info.globalFrame + 1}/${totalSequenceFrames} | ` +
    `sheets ${info.shot.visibleSheetCount}/${info.shot.allSheetCount} | ` +
    `depth L ${depthState.leftDepth.toFixed(1)} / R ${depthState.rightDepth.toFixed(1)}`;
}

function render(progress) {
  renderGlobal(progress);
}

function play() {
  pause();

  const fps = Number(cfg.fps || 60);
  const durationMs = (totalSequenceFrames / fps) * 1000;

  if (currentProgress >= 0.999) currentProgress = 0;

  playing = true;
  startTime = performance.now() - currentProgress * durationMs;

  function tick(now) {
    if (!playing) return;

    const elapsed = now - startTime;
    const progress = clamp(elapsed / durationMs, 0, 1);
    renderGlobal(progress);

    if (progress >= 1) {
      playing = false;
      raf = null;
      return;
    }

    raf = requestAnimationFrame(tick);
  }

  raf = requestAnimationFrame(tick);
}

function pause() {
  playing = false;

  if (raf) {
    cancelAnimationFrame(raf);
    raf = null;
  }
}

async function canvasToBlob() {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (!blob) {
        reject(new Error("Failed to create PNG blob from canvas."));
        return;
      }

      resolve(blob);
    }, "image/png");
  });
}

async function exportFrames() {
  pause();

  if (!window.showDirectoryPicker) {
    alert("Frame export needs Chrome/Edge with File System Access API. Open this from Chrome using localhost.");
    return;
  }

  const dir = await window.showDirectoryPicker({ mode: "readwrite" });
  const total = totalSequenceFrames;

  for (let f = 0; f < total; f++) {
    const info = getShotAtFrame(f);
    renderShot(info.shot, info.localProgress);

    const blob = await canvasToBlob();
    const name = `frame_${String(f).padStart(6, "0")}.png`;
    const handle = await dir.getFileHandle(name, { create: true });
    const writable = await handle.createWritable();

    await writable.write(blob);
    await writable.close();

    statusEl.textContent = `Exported ${f + 1}/${total} | ${info.shot.name}`;
    await new Promise(r => setTimeout(r, 5));
  }

  statusEl.textContent = `Done. Exported ${total} PNG frames.`;
}

async function init() {
  cfg = await fetch("config.json").then(r => r.json());
  canvas.width = cfg.width;
  canvas.height = cfg.height;

  shots = prepareShots();
  totalSequenceFrames = shots.reduce((sum, shot) => sum + shot.frames, 0);

  await loadAllShotImages();
  renderGlobal(0);

  statusEl.textContent = `Ready. ${shots.length} shots, ${totalSequenceFrames} frames.`;
  window.__PAGE_TURN_READY__ = true;
}

playBtn.addEventListener("click", play);
pauseBtn.addEventListener("click", pause);
exportBtn.addEventListener("click", exportFrames);

scrub.addEventListener("input", () => {
  pause();
  render(Number(scrub.value) / 1000);
});

window.pageTurnExport = {
  getTotalFrames() {
    return totalSequenceFrames;
  },

  getStatus() {
    return statusEl.textContent;
  },

  renderFrame(frameNumber) {
    const frame = Math.max(0, Math.min(Number(frameNumber), totalSequenceFrames - 1));
    const info = getShotAtFrame(frame);
    renderShot(info.shot, info.localProgress);

    return {
      frame,
      shotName: info.shot.name,
      localFrame: info.localFrame,
      shotFrames: info.shot.frames,
      totalFrames: totalSequenceFrames,
      dataUrl: canvas.toDataURL("image/png")
    };
  }
};

init().catch(err => {
  console.error(err);
  statusEl.textContent = err.message || "Error loading renderer. Check file names and config.json.";
});
