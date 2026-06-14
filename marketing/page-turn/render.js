const canvas = document.getElementById("stage");
const ctx = canvas.getContext("2d");

const playBtn = document.getElementById("play");
const pauseBtn = document.getElementById("pause");
const exportBtn = document.getElementById("export");
const scrub = document.getElementById("scrub");
const statusEl = document.getElementById("status");

let cfg;
let imgs = {};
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

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

async function init() {
  cfg = await fetch("config.json").then(r => r.json());

  canvas.width = cfg.width;
  canvas.height = cfg.height;

  imgs.currentLeft = await loadImage(cfg.images.currentLeft);
  imgs.turningFront = await loadImage(cfg.images.turningFront);
  imgs.turningBack = await loadImage(cfg.images.turningBack);
  imgs.revealedRight = await loadImage(cfg.images.revealedRight);

  render(0);
  statusEl.textContent = "Ready.";
}

function getLayout() {
  const pageW = cfg.page.width;
  const pageH = cfg.page.height;

  // gutter is now visual only, not physical spacing between pages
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

function drawBackground(layout) {
  const { leftX, rightX, pageY, pageW, pageH, gutter } = layout;

  ctx.clearRect(0, 0, cfg.width, cfg.height);

  const bg = ctx.createLinearGradient(0, 0, cfg.width, cfg.height);
  bg.addColorStop(0, "transparent");
  bg.addColorStop(0.55, cfg.background || "transparent");
  bg.addColorStop(1, "transparent");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, cfg.width, cfg.height);

  ctx.save();
  ctx.globalAlpha = 0;
  ctx.filter = "blur(22px)";
  ctx.fillStyle = "transparent";
  ctx.beginPath();
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = "transparent";
  ctx.fillRect(leftX - 4, pageY - 4, pageW * 2 + gutter + 8, pageH + 8);
}
function drawBasePages(layout) {
  const { leftX, rightX, pageY, pageW, pageH, gutter, spineX } = layout;
  const r = cfg.page.radius || 6;

  drawRoundedImage(imgs.currentLeft, leftX, pageY, pageW, pageH, r);
  drawRoundedImage(imgs.revealedRight, rightX, pageY, pageW, pageH, r);

  /*
    Visual gutter overlay.
    This creates the center fold look without creating actual empty space.
  */
  const gutterGrad = ctx.createLinearGradient(
    spineX - gutter / 2,
    0,
    spineX + gutter / 2,
    0
  );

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
function drawPageTurnShadow(progress, layout) {
  const { leftX, pageW, pageH, pageY, gutter, spineX } = layout;

  const p = clamp(progress, 0, 1);
  const intensity = Math.sin(p * Math.PI);

  if (intensity <= 0.01) return;

  const slices = cfg.slices || 88;
  const localW = 1;

  /*
    Main tuning values.

    shadowLiftX / shadowLiftY:
    how far the shadow moves away from the lifted page.
    Increase shadowLiftY if the shadow needs to fall farther down.

    broadAlpha:
    overall shadow darkness.

    broadBlur:
    softness of the cast shadow.

    creaseAlpha:
    dark fold/contact shadow near the page curl.
  */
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
    ctx.rect(leftX, pageY, pageW * 2, pageH);    ctx.clip();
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

    return {
      x,
      y,
      theta,
      lift
    };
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

      /*
        Project the lifted page down onto the paper below.
        The farther the strip is lifted, the farther its shadow falls.
      */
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
        : {
            x: x0 - ex * spread,
            y: y0 - ey * spread
          };

      const rightPoint = {
        x: x1 + ex * spread,
        y: y1 + ey * spread
      };

      /*
        Fade the shadow near the seam and outermost edge.
        This keeps it from looking like a hard black rectangle.
      */
      const edgeFade =
        Math.sin(Math.PI * clamp(uc, 0, 1)) * 0.55 + 0.45;

      const foldBoost =
        Math.max(0, 1 - Math.abs(p1.theta - Math.PI / 2) / (Math.PI * 0.45));

      const stripAlpha =
        0.55 * edgeFade +
        0.45 * foldBoost;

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

      ctx.fillRect(
        0,
        pageH * -0.015,
        localW,
        pageH * 1.03
      );

      ctx.restore();
    }

    ctx.restore();
  }

  function drawCreaseShadow() {
    /*
      Find the part of the curled sheet closest to vertical.
      That is where the fold should cast the darkest, narrowest shadow.
    */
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

    const foldStrength = clamp(
      1 - bestDist / (Math.PI * 0.34),
      0,
      1
    );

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
    /*
      Thin shadow from the free outside edge of the lifted page.
    */
    const edge = pageBoundary(1);
    const castX = edge.lift * shadowLiftX;
    const castY = edge.lift * shadowLiftY;

    const x = edge.x + castX;

    ctx.save();
    clipToPages();

    ctx.globalAlpha = 0.14 * intensity;
    ctx.filter = "blur(6px)";

    const grad = ctx.createLinearGradient(
      x - pageW * 0.035,
      0,
      x + pageW * 0.055,
      0
    );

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
    /*
      Keeps the turning sheet grounded at the seam.
    */
    const x = spineX - pageW * p * 0.045;

    ctx.save();
    clipToPages();

    ctx.globalAlpha = 0.12 * intensity;
    ctx.filter = "blur(5px)";

    const grad = ctx.createLinearGradient(
      x - pageW * 0.04,
      0,
      x + pageW * 0.05,
      0
    );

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

  /*
    Layer order:
    1. broad, soft cast shadow from full curled page
    2. closer, sharper cast shadow to anchor the page
    3. dark fold/crease shadow
    4. thin free-edge shadow
    5. spine contact shadow
  */
  drawStripShadowLayer(broadAlpha, broadBlur, 1.0, 1.0, 4);
  drawStripShadowLayer(closeAlpha, closeBlur, 0.55, 0.55, 1);
  drawCreaseShadow();
  drawOuterEdgeShadow();
  drawSpineContactShadow();

}
function drawTurningPage(progress, layout) {
  const { pageW, pageH, pageY, spineX } = layout;
  const slices = cfg.slices || 88;

  const srcFront = imgs.turningFront;
  const srcBack = imgs.turningBack;

  const srcSliceW = srcFront.width / slices;
  const localW = 1;

  const overlapPx = 2.8;
  const srcBleedPx = 2;

  function pageBoundary(u) {
    const delayed = clamp((progress * 1.08 - (1 - u) * 0.10) / 0.98, 0, 1);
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

    return { x, y, theta, s };
  }

  for (let i = 0; i < slices; i++) {
    const u0 = i / slices;
    const u1 = (i + 1) / slices;
    const uc = (u0 + u1) / 2;

    const p0 = pageBoundary(u0);
    const p1 = pageBoundary(u1);

    const useBack = p1.theta > Math.PI / 2;
    const img = useBack ? srcBack : srcFront;

    const rawSx = useBack
      ? (slices - i - 1) * srcSliceW
      : i * srcSliceW;

    const sx = clamp(rawSx - srcBleedPx, 0, img.width - 1);
    const sw = clamp(
      srcSliceW + 1 + srcBleedPx * 2,
      1,
      img.width - sx
    );

    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    const len = Math.hypot(dx, dy) || 1;

    const ex = dx / len;
    const ey = dy / len;

    const p0o = i === 0
      ? { x: p0.x, y: p0.y }
      : {
          x: p0.x - ex * overlapPx,
          y: p0.y - ey * overlapPx
        };

    const p1o = {
      x: p1.x + ex * overlapPx,
      y: p1.y + ey * overlapPx
    };

    const topLeft = { x: p0o.x, y: p0o.y };
    const topRight = { x: p1o.x, y: p1o.y };

    const shade =
      0.08 +
      Math.sin(p1.theta) * 0.31 +
      Math.abs(uc - 0.5) * 0.04;

    const highlight =
      Math.max(0, Math.sin(p1.theta) - 0.58) * 0.22;

    ctx.save();

    ctx.transform(
      (topRight.x - topLeft.x) / localW,
      (topRight.y - topLeft.y) / localW,
      0,
      1,
      topLeft.x,
      topLeft.y
    );

    /*
      Important:
      The back side uses reversed slice order, but also needs a local X flip.
      Without this, each individual strip is internally mirrored.
      With image pre-flipping, the whole landed page becomes backwards.
    */
    if (useBack) {
      ctx.translate(localW, 0);
      ctx.scale(-1, 1);
    }

    ctx.drawImage(
      img,
      sx,
      0,
      sw,
      img.height,
      0,
      0,
      localW,
      pageH
    );

    if (shade > 0) {
      ctx.globalAlpha = shade;
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, localW, pageH);
      ctx.globalAlpha = 1;
    }

    if (highlight > 0) {
      ctx.globalAlpha = highlight;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, localW * 0.32, pageH);
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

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

function render(progress) {
  currentProgress = clamp(progress, 0, 1);
  scrub.value = Math.round(currentProgress * 1000);

  const layout = getLayout();

  drawBackground(layout);
  drawBasePages(layout);
  drawPageTurnShadow(currentProgress, layout);
  drawTurningPage(currentProgress, layout);
  drawVignette();
}

function play() {
  playing = true;
  startTime = performance.now() - currentProgress * 2500;

  function tick(now) {
    if (!playing) return;

    const elapsed = now - startTime;
    const progress = (elapsed % 2500) / 2500;

    render(progress);
    raf = requestAnimationFrame(tick);
  }

  raf = requestAnimationFrame(tick);
}

function pause() {
  playing = false;
  if (raf) cancelAnimationFrame(raf);
}

async function canvasToBlob() {
  return new Promise(resolve => {
    canvas.toBlob(resolve, "image/png");
  });
}

async function exportFrames() {
  pause();

  if (!window.showDirectoryPicker) {
    alert("Frame export needs Chrome/Edge with File System Access API. Open this from Chrome using localhost.");
    return;
  }

  const dir = await window.showDirectoryPicker({ mode: "readwrite" });
  const total = cfg.frames || 75;

  for (let f = 0; f < total; f++) {
    const progress = f / (total - 1);
    render(progress);

    const blob = await canvasToBlob();
    const name = `frame_${String(f).padStart(4, "0")}.png`;

    const handle = await dir.getFileHandle(name, { create: true });
    const writable = await handle.createWritable();

    await writable.write(blob);
    await writable.close();

    statusEl.textContent = `Exported ${f + 1} / ${total}`;
    await new Promise(r => setTimeout(r, 5));
  }

  statusEl.textContent = `Done. Exported ${total} PNG frames.`;
}

playBtn.addEventListener("click", play);
pauseBtn.addEventListener("click", pause);
exportBtn.addEventListener("click", exportFrames);

scrub.addEventListener("input", () => {
  pause();
  render(Number(scrub.value) / 1000);
});

init().catch(err => {
  console.error(err);
  statusEl.textContent = "Error loading renderer. Check file names and config.json.";
});