// Zero Work Studio — Cutout Background Fill, Natural Studio Shadow & Aspect Framing Engine
// Pure client-side Canvas 2D compositor (0 MB extra weights, 0 external dependencies).
// Preserves 100% bit-exact raw cutout when Transparent + No Shadow + Original is selected,
// and preserves native 1:1 subject pixels without downscaling on high-res photos.

export const CUTOUT_BACKGROUNDS = {
  transparent: { id: "transparent", type: "transparent" },
  white: { id: "white", type: "solid", color: "#ffffff" },
  "studio-gray": { id: "studio-gray", type: "radial", inner: "#f8fafc", outer: "#dce3ee" },
  "id-blue": { id: "id-blue", type: "linear", top: "#e0f2fe", bottom: "#bae6fd" },
  "warm-cream": { id: "warm-cream", type: "radial", inner: "#fffdf9", outer: "#ece4d6" },
  "peach-glow": { id: "peach-glow", type: "linear", top: "#fff1f2", bottom: "#fed7aa" },
  "noir-dark": { id: "noir-dark", type: "radial", inner: "#2a303d", outer: "#0f1117" },
  custom: { id: "custom", type: "solid" },
};

export const CUTOUT_ASPECTS = {
  original: { id: "original", ratioW: 0, ratioH: 0, minW: 0, minH: 0 },
  "1:1": { id: "1:1", ratioW: 1, ratioH: 1, minW: 1200, minH: 1200 },
  "3:4": { id: "3:4", ratioW: 3, ratioH: 4, minW: 900, minH: 1200 },
  "4:5": { id: "4:5", ratioW: 4, ratioH: 5, minW: 1080, minH: 1350 },
  "9:16": { id: "9:16", ratioW: 9, ratioH: 16, minW: 1080, minH: 1920 },
};

export function normalizeHexColor(hex, fallback = "#dbeafe") {
  const s = String(hex || "").trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(s)) {
    return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`.toLowerCase();
  }
  return fallback;
}

export function isCutoutPassthrough({ bgId = "transparent", shadow = false, aspectId = "original" } = {}) {
  return bgId === "transparent" && !shadow && aspectId === "original";
}

export function findAlphaBoundingBox(rgbaData, width, height, alphaThreshold = 16) {
  const w = Math.max(1, Math.floor(width));
  const h = Math.max(1, Math.floor(height));
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < h; y += 1) {
    const rowOff = y * w * 4;
    for (let x = 0; x < w; x += 1) {
      if (rgbaData[rowOff + x * 4 + 3] >= alphaThreshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return {
      minX: 0,
      minY: 0,
      maxX: w - 1,
      maxY: h - 1,
      width: w,
      height: h,
      empty: true,
      touchesTop: false,
      touchesBottom: false,
      touchesLeft: false,
      touchesRight: false,
    };
  }

  const edgeTolX = Math.max(3, Math.round(w * 0.008));
  const edgeTolY = Math.max(3, Math.round(h * 0.008));

  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
    empty: false,
    touchesTop: minY <= edgeTolY,
    touchesBottom: maxY >= h - 1 - edgeTolY,
    touchesLeft: minX <= edgeTolX,
    touchesRight: maxX >= w - 1 - edgeTolX,
  };
}

export function computeCutoutPlacement({
  srcW,
  srcH,
  bbox,
  aspectId = "original",
  shadow = false,
  maxSide = 4096,
}) {
  const w = Math.max(1, Math.round(srcW));
  const h = Math.max(1, Math.round(srcH));
  const spec = CUTOUT_ASPECTS[aspectId] || CUTOUT_ASPECTS.original;
  const safeBox = bbox && bbox.width > 0 && bbox.height > 0
    ? bbox
    : { minX: 0, minY: 0, maxX: w - 1, maxY: h - 1, width: w, height: h, touchesBottom: false };

  if (!spec || spec.id === "original") {
    return {
      outW: w,
      outH: h,
      scale: 1,
      fullDx: 0,
      fullDy: 0,
      fullDw: w,
      fullDh: h,
      subjectCenterX: (safeBox.minX + safeBox.maxX + 1) / 2,
      subjectBottomY: safeBox.maxY + 1,
      subjectWidth: safeBox.width,
      subjectHeight: safeBox.height,
      touchesBottom: Boolean(safeBox.touchesBottom),
      isIdentity: true,
    };
  }

  const touchesTop = Boolean(safeBox.touchesTop);
  const touchesBottom = Boolean(safeBox.touchesBottom);
  const touchesLeft = Boolean(safeBox.touchesLeft);
  const touchesRight = Boolean(safeBox.touchesRight);

  // Case A: Tight close-up cropped by BOTH top and bottom frame edges (e.g. 16:9 cinema portrait).
  // Cover vertically so neither the top-cropped hairline nor bottom-cropped torso detaches into mid-air.
  if (touchesTop && touchesBottom) {
    const rawUnit = Math.max(
      spec.minW / spec.ratioW,
      spec.minH / spec.ratioH,
      h / spec.ratioH,
    );
    const maxUnit = maxSide / Math.max(spec.ratioW, spec.ratioH);
    const unit = Math.min(rawUnit, maxUnit);
    const outW = Math.max(16, Math.round(unit * spec.ratioW));
    const outH = Math.max(16, Math.round(unit * spec.ratioH));

    let scale = outH / h;
    if (touchesLeft && touchesRight) {
      scale = Math.max(scale, outW / w);
    }
    const fullDw = Math.round(w * scale);
    const fullDh = Math.round(h * scale);
    const boxCenterX = ((safeBox.minX + safeBox.maxX + 1) / 2) * scale;
    let fullDx = Math.round(outW / 2 - boxCenterX);
    if (touchesLeft && fullDx > 0) fullDx = 0;
    if (touchesRight && fullDx + fullDw < outW) fullDx = outW - fullDw;
    const fullDy = Math.round((outH - fullDh) / 2);

    return {
      outW,
      outH,
      scale,
      fullDx,
      fullDy,
      fullDw,
      fullDh,
      subjectCenterX: outW / 2,
      subjectBottomY: outH,
      subjectWidth: Math.min(outW, safeBox.width * scale),
      subjectHeight: outH,
      focusNormX: 0.5,
      focusNormY: 0.45,
      touchesTop,
      touchesBottom,
      isIdentity: false,
    };
  }

  const fillW = (touchesBottom || touchesTop) ? 0.86 : 0.82;
  const fillH = (touchesBottom || touchesTop) ? 0.86 : (shadow ? 0.78 : 0.82);

  // Size canvas so native subject pixels need 0 downscaling whenever <= maxSide,
  // while guaranteeing e-commerce (1200x1200) and ID-photo (900x1200) minimum resolutions.
  const reqW = safeBox.width / fillW;
  const reqH = safeBox.height / fillH;
  const rawUnit = Math.max(
    spec.minW / spec.ratioW,
    spec.minH / spec.ratioH,
    reqW / spec.ratioW,
    reqH / spec.ratioH,
  );
  const maxUnit = maxSide / Math.max(spec.ratioW, spec.ratioH);
  const unit = Math.min(rawUnit, maxUnit);

  const outW = Math.max(16, Math.round(unit * spec.ratioW));
  const outH = Math.max(16, Math.round(unit * spec.ratioH));

  let scale = Math.min((outW * fillW) / safeBox.width, (outH * fillH) / safeBox.height);
  if (touchesLeft && touchesRight) {
    scale = Math.max(scale, outW / w);
  } else if (Math.abs(scale - 1) < 0.025) {
    scale = 1;
  }

  const scaledBoxW = safeBox.width * scale;
  const scaledBoxH = safeBox.height * scale;
  const fullDw = Math.round(w * scale);
  const fullDh = Math.round(h * scale);

  // Center subject horizontally; anchor flush to bottom for half-body portraits (touchesBottom),
  // flush to top for ceiling-mounted cutouts (touchesTop), or center optically for freestanding objects.
  let fullDx = Math.round((outW - scaledBoxW) / 2 - safeBox.minX * scale);
  if (touchesLeft && fullDx > 0) fullDx = 0;
  if (touchesRight && fullDx + fullDw < outW) fullDx = outW - fullDw;

  const shadowLift = shadow && !touchesBottom && !touchesTop ? outH * 0.022 : 0;
  let fullDy;
  if (touchesBottom) {
    fullDy = outH - fullDh;
  } else if (touchesTop) {
    fullDy = 0;
  } else {
    fullDy = Math.round((outH - scaledBoxH) / 2 - shadowLift - safeBox.minY * scale);
  }

  const subjectCenterX = fullDx + ((safeBox.minX + safeBox.maxX + 1) / 2) * scale;
  const subjectTopY = Math.max(0, fullDy + safeBox.minY * scale);
  const subjectBottomY = Math.min(outH, fullDy + (safeBox.maxY + 1) * scale);

  return {
    outW,
    outH,
    scale,
    fullDx,
    fullDy,
    fullDw,
    fullDh,
    subjectCenterX,
    subjectBottomY,
    subjectWidth: scaledBoxW,
    subjectHeight: scaledBoxH,
    focusNormX: Math.max(0.15, Math.min(0.85, subjectCenterX / outW)),
    focusNormY: Math.max(0.15, Math.min(0.85, (subjectTopY + (subjectBottomY - subjectTopY) * 0.44) / outH)),
    touchesTop,
    touchesBottom,
    isIdentity: false,
  };
}

function fillStudioBackground(ctx, width, height, bgId, customColor) {
  const preset = CUTOUT_BACKGROUNDS[bgId] || CUTOUT_BACKGROUNDS.transparent;
  if (preset.type === "transparent") return;

  if (preset.type === "solid") {
    ctx.fillStyle = preset.id === "custom" ? normalizeHexColor(customColor) : preset.color;
    ctx.fillRect(0, 0, width, height);
    return;
  }

  if (preset.type === "linear") {
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, preset.top);
    grad.addColorStop(1, preset.bottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    return;
  }

  if (preset.type === "radial") {
    const cx = width * 0.5;
    const cy = height * 0.44;
    const r = Math.hypot(width, height) * 0.62;
    const grad = ctx.createRadialGradient(cx, cy, Math.min(width, height) * 0.06, cx, cy, r);
    grad.addColorStop(0, preset.inner);
    grad.addColorStop(1, preset.outer);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }
}

function drawNaturalStudioShadow(ctx, cutoutBmp, placement, bgId) {
  const { outW, outH, fullDx, fullDy, fullDw, fullDh, subjectCenterX, subjectBottomY, subjectWidth, touchesBottom } = placement;
  const isDarkBg = bgId === "noir-dark";

  // 1. Grounded elliptical contact shadow under freestanding products / full-body figures
  if (!touchesBottom && subjectWidth > 4) {
    const rx = Math.max(12, subjectWidth * 0.43);
    const ry = Math.max(4, Math.min(outH * 0.065, subjectWidth * 0.085));
    const cy = Math.min(outH - ry * 0.35, subjectBottomY - ry * 0.12);

    ctx.save();
    ctx.translate(subjectCenterX, cy);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
    g.addColorStop(0, isDarkBg ? "rgba(0, 0, 0, 0.56)" : "rgba(15, 23, 42, 0.30)");
    g.addColorStop(0.52, isDarkBg ? "rgba(0, 0, 0, 0.24)" : "rgba(15, 23, 42, 0.13)");
    g.addColorStop(1, "rgba(15, 23, 42, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 2. Soft neutral ambient silhouette drop shadow (zero subject RGB bleed)
  const maxShadowSide = 720;
  const sRatio = Math.min(1, maxShadowSide / Math.max(outW, outH));
  const sw = Math.max(16, Math.round(outW * sRatio));
  const sh = Math.max(16, Math.round(outH * sRatio));

  const silCanvas = document.createElement("canvas");
  silCanvas.width = sw;
  silCanvas.height = sh;
  const silCtx = silCanvas.getContext("2d");
  silCtx.imageSmoothingEnabled = true;
  silCtx.imageSmoothingQuality = "high";
  silCtx.drawImage(
    cutoutBmp,
    fullDx * sRatio,
    fullDy * sRatio,
    fullDw * sRatio,
    fullDh * sRatio,
  );
  silCtx.globalCompositeOperation = "source-in";
  silCtx.fillStyle = isDarkBg ? "rgba(0, 0, 0, 1)" : "rgba(15, 23, 42, 1)";
  silCtx.fillRect(0, 0, sw, sh);

  const blurCanvas = document.createElement("canvas");
  blurCanvas.width = sw;
  blurCanvas.height = sh;
  const blurCtx = blurCanvas.getContext("2d");
  const blurPx = Math.max(4, Math.round(Math.min(sw, sh) * 0.026));
  const offY = Math.max(2, Math.round(sh * (touchesBottom ? 0.01 : 0.018)));

  if ("filter" in blurCtx) {
    blurCtx.filter = `blur(${blurPx}px)`;
    blurCtx.globalAlpha = isDarkBg ? 0.42 : 0.19;
    blurCtx.drawImage(silCanvas, 0, offY);
  } else {
    // Fallback multi-tap soft offset if CanvasRenderingContext2D.filter is unavailable
    const taps = [
      [0, offY, 0.07],
      [-blurPx * 0.4, offY, 0.04],
      [blurPx * 0.4, offY, 0.04],
      [0, offY + blurPx * 0.45, 0.04],
    ];
    for (const [tx, ty, alpha] of taps) {
      blurCtx.globalAlpha = alpha;
      blurCtx.drawImage(silCanvas, tx, ty);
    }
  }

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(blurCanvas, 0, 0, outW, outH);
  ctx.restore();
}

function canvasToPngBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Cutout studio PNG export failed"));
    }, "image/png");
  });
}

export async function extractCutoutBboxFromBlob(cutoutBlob) {
  const bmp = await createImageBitmap(cutoutBlob);
  try {
    // Scan at up to 1024px max side for fast (<6ms) bounding-box detection, then map back to native coords
    const maxScan = 1024;
    const ratio = Math.min(1, maxScan / Math.max(bmp.width, bmp.height));
    const sw = Math.max(1, Math.round(bmp.width * ratio));
    const sh = Math.max(1, Math.round(bmp.height * ratio));
    const c = document.createElement("canvas");
    c.width = sw;
    c.height = sh;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(bmp, 0, 0, sw, sh);
    const smallBox = findAlphaBoundingBox(ctx.getImageData(0, 0, sw, sh).data, sw, sh, 16);
    if (smallBox.empty || ratio === 1) {
      return {
        srcW: bmp.width,
        srcH: bmp.height,
        bbox: ratio === 1 ? smallBox : {
          minX: 0,
          minY: 0,
          maxX: bmp.width - 1,
          maxY: bmp.height - 1,
          width: bmp.width,
          height: bmp.height,
          empty: true,
          touchesTop: false,
          touchesBottom: false,
          touchesLeft: false,
          touchesRight: false,
        },
      };
    }
    const inv = 1 / ratio;
    const minX = Math.max(0, Math.floor(smallBox.minX * inv));
    const minY = Math.max(0, Math.floor(smallBox.minY * inv));
    const maxX = Math.min(bmp.width - 1, Math.ceil((smallBox.maxX + 1) * inv) - 1);
    const maxY = Math.min(bmp.height - 1, Math.ceil((smallBox.maxY + 1) * inv) - 1);
    return {
      srcW: bmp.width,
      srcH: bmp.height,
      bbox: {
        minX,
        minY,
        maxX,
        maxY,
        width: Math.max(1, maxX - minX + 1),
        height: Math.max(1, maxY - minY + 1),
        empty: false,
        touchesTop: smallBox.touchesTop,
        touchesBottom: smallBox.touchesBottom,
        touchesLeft: smallBox.touchesLeft,
        touchesRight: smallBox.touchesRight,
      },
    };
  } finally {
    bmp.close?.();
  }
}

export async function composeCutoutStudio({
  rawCutoutBlob,
  rawReferenceBlob = null,
  cachedMeta = null,
  bgId = "transparent",
  customColor = "#dbeafe",
  shadow = false,
  aspectId = "original",
}) {
  if (!rawCutoutBlob) throw new Error("Missing raw cutout blob");

  if (isCutoutPassthrough({ bgId, shadow, aspectId })) {
    const meta = cachedMeta || await extractCutoutBboxFromBlob(rawCutoutBlob);
    return {
      resultBlob: rawCutoutBlob,
      referenceBlob: rawReferenceBlob,
      width: meta.srcW,
      height: meta.srcH,
      cachedMeta: meta,
      isPassthrough: true,
    };
  }

  const meta = cachedMeta || await extractCutoutBboxFromBlob(rawCutoutBlob);
  const placement = computeCutoutPlacement({
    srcW: meta.srcW,
    srcH: meta.srcH,
    bbox: meta.bbox,
    aspectId,
    shadow,
  });

  const cutoutBmp = await createImageBitmap(rawCutoutBlob);
  let refBmp = null;
  try {
    const outCanvas = document.createElement("canvas");
    outCanvas.width = placement.outW;
    outCanvas.height = placement.outH;
    const outCtx = outCanvas.getContext("2d");
    outCtx.imageSmoothingEnabled = true;
    outCtx.imageSmoothingQuality = "high";

    fillStudioBackground(outCtx, placement.outW, placement.outH, bgId, customColor);

    if (shadow) {
      drawNaturalStudioShadow(outCtx, cutoutBmp, placement, bgId);
    }

    outCtx.drawImage(
      cutoutBmp,
      placement.fullDx,
      placement.fullDy,
      placement.fullDw,
      placement.fullDh,
    );

    const resultBlob = await canvasToPngBlob(outCanvas);

    // Keep Before reference image 100% pixel-aligned with After result when aspectId !== 'original'
    let alignedReferenceBlob = rawReferenceBlob;
    if (rawReferenceBlob && !placement.isIdentity) {
      refBmp = await createImageBitmap(rawReferenceBlob);
      const refCanvas = document.createElement("canvas");
      refCanvas.width = placement.outW;
      refCanvas.height = placement.outH;
      const refCtx = refCanvas.getContext("2d");
      refCtx.imageSmoothingEnabled = true;
      refCtx.imageSmoothingQuality = "high";
      refCtx.fillStyle = "#14161d";
      refCtx.fillRect(0, 0, placement.outW, placement.outH);
      refCtx.drawImage(
        refBmp,
        placement.fullDx,
        placement.fullDy,
        placement.fullDw,
        placement.fullDh,
      );
      alignedReferenceBlob = await canvasToPngBlob(refCanvas);
    }

    return {
      resultBlob,
      referenceBlob: alignedReferenceBlob,
      width: placement.outW,
      height: placement.outH,
      focusNormX: placement.focusNormX ?? 0.5,
      focusNormY: placement.focusNormY ?? 0.5,
      cachedMeta: meta,
      isPassthrough: false,
    };
  } finally {
    cutoutBmp.close?.();
    refBmp?.close?.();
  }
}
