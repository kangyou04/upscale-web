// Zero Work Studio — High-Fidelity Before/After Split Comparison Card Exporter
// Pure ES module (0 external dependencies). Pure layout/label helpers run in Node & browsers;
// exportCompareCardPng renders a native-resolution Canvas 2D split comparison PNG.

const SUPPORTED_LANGS = new Set(["ko", "en", "ja", "zh"]);

const PILL_FONT_FAMILY =
  '"Plus Jakarta Sans", "Pretendard Variable", "Noto Sans KR", "Noto Sans JP", "Noto Sans SC", system-ui, sans-serif';

/**
 * Normalizes a raw slider split percentage into a clean comparison split in [10, 90].
 * Extreme inspection positions (<= 4% or >= 96%) and non-finite inputs snap to 50%
 * so exported comparison cards always show both Before and After halves.
 */
export function normalizeCompareSplitPercent(rawPercent) {
  if (
    rawPercent === null ||
    rawPercent === undefined ||
    rawPercent === "" ||
    typeof rawPercent === "boolean"
  ) {
    return 50;
  }
  const n = Number(rawPercent);
  if (!Number.isFinite(n)) return 50;
  if (n <= 4 || n >= 96) return 50;
  return Math.min(90, Math.max(10, Math.round(n * 10) / 10));
}

/**
 * Resolves output card dimensions from the After image dimensions.
 * Preserves 100% native 1:1 resolution whenever minEdge <= longest side <= maxEdge,
 * upscaling tiny sticker/thumbnail inputs cleanly to minEdge so vector badges/dividers stay crisp
 * on SNS feeds, and scaling down proportionally only when longest side exceeds maxEdge.
 */
export function resolveCompareCardDimensions(afterW, afterH, maxEdge = 2560, minEdge = 960) {
  const rawW = Number(afterW);
  const rawH = Number(afterH);
  const rawCap = Number(maxEdge);
  const rawFloor = Number(minEdge);

  const w = Math.max(2, Math.round(Number.isFinite(rawW) && rawW > 0 ? rawW : 2));
  const h = Math.max(2, Math.round(Number.isFinite(rawH) && rawH > 0 ? rawH : 2));
  const cap = Math.max(2, Math.round(Number.isFinite(rawCap) && rawCap > 0 ? rawCap : 2560));
  const floor = Math.min(cap, Math.max(2, Math.round(Number.isFinite(rawFloor) && rawFloor >= 0 ? rawFloor : 960)));

  const longest = Math.max(w, h);
  if (longest < floor) {
    const upScale = floor / longest;
    return {
      width: Math.max(2, Math.round(w * upScale)),
      height: Math.max(2, Math.round(h * upScale)),
      scale: upScale,
    };
  }
  if (longest <= cap) {
    return { width: w, height: h, scale: 1 };
  }

  const scale = cap / longest;
  return {
    width: Math.max(2, Math.round(w * scale)),
    height: Math.max(2, Math.round(h * scale)),
    scale,
  };
}

/**
 * Computes the integer X pixel coordinate for the Before/After divider within [1, width - 1].
 */
export function computeCompareSplitX(width, splitPercent) {
  const pct = normalizeCompareSplitPercent(splitPercent);
  const rawW = Number(width);
  const w = Math.max(2, Math.round(Number.isFinite(rawW) && rawW > 0 ? rawW : 2));
  return Math.min(w - 1, Math.max(1, Math.round((w * pct) / 100)));
}

/**
 * Returns localized corner badge labels ({ before, after }) across ko / en / ja / zh
 * and studio modes ("upscale" | "remove-bg" | "erase").
 */
export function getCompareCardLabels({ lang = "ko", mode = "upscale", scale = 4 } = {}) {
  let normLang = "ko";
  if (lang) {
    const raw = String(lang).trim().toLowerCase();
    if (raw) {
      const base = raw.split(/[-_]/)[0];
      normLang = SUPPORTED_LANGS.has(base) ? base : "en";
    }
  }

  const numScale = Number(scale);
  const s = numScale === 2 ? 2 : numScale === 1 ? 1 : 4;

  switch (normLang) {
    case "ko":
      return {
        before: "원본",
        after:
          mode === "remove-bg"
            ? "배경 제거"
            : mode === "erase"
              ? "AI 지우개"
              : mode === "compress"
                ? "용량 압축"
                : s > 1
                  ? `${s}× 업스케일`
                  : "복원 결과",
      };
    case "ja":
      return {
        before: "元画像",
        after:
          mode === "remove-bg"
            ? "背景透過"
            : mode === "erase"
              ? "AI消しゴム"
              : mode === "compress"
                ? "容量圧縮"
                : s > 1
                  ? `${s}× 高画質化`
                  : "補正後",
      };
    case "zh":
      return {
        before: "原图",
        after:
          mode === "remove-bg"
            ? "抠图结果"
            : mode === "erase"
              ? "AI 消除"
              : mode === "compress"
                ? "压缩结果"
                : s > 1
                  ? `${s}× 超清`
                  : "增强结果",
      };
    case "en":
    default:
      return {
        before: "BEFORE",
        after:
          mode === "remove-bg"
            ? "CUTOUT"
            : mode === "erase"
              ? "AI ERASER"
              : mode === "compress"
                ? "COMPRESSED"
                : s > 1
                  ? `AFTER ${s}×`
                  : "AFTER",
      };
  }
}

function loadImageElementFromUrl(url) {
  return new Promise((resolve, reject) => {
    if (typeof Image === "undefined") {
      reject(new Error("COMPARE_CARD_IMAGE_UNSUPPORTED"));
      return;
    }
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("COMPARE_CARD_IMAGE_DECODE_FAILED"));
    img.src = url;
  });
}

async function loadDrawable(src) {
  if (!src) {
    throw new Error("COMPARE_CARD_MISSING_SOURCE");
  }

  if (typeof Blob !== "undefined" && src instanceof Blob) {
    if (typeof createImageBitmap === "function") {
      try {
        const bmp = await createImageBitmap(src);
        if (bmp.width > 0 && bmp.height > 0) {
          return {
            drawable: bmp,
            width: bmp.width,
            height: bmp.height,
            cleanup: () => {
              try {
                bmp.close?.();
              } catch {
                // ignore close errors
              }
            },
          };
        }
        bmp.close?.();
      } catch {
        // Fall through to URL.createObjectURL + Image decode fallback
      }
    }

    if (typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
      const objectUrl = URL.createObjectURL(src);
      try {
        const img = await loadImageElementFromUrl(objectUrl);
        const width = img.naturalWidth || img.width;
        const height = img.naturalHeight || img.height;
        if (!(width > 0 && height > 0)) {
          throw new Error("COMPARE_CARD_INVALID_DIMENSIONS");
        }
        return {
          drawable: img,
          width,
          height,
          cleanup: () => {
            try {
              URL.revokeObjectURL(objectUrl);
            } catch {
              // ignore revoke errors
            }
          },
        };
      } catch (err) {
        try {
          URL.revokeObjectURL(objectUrl);
        } catch {
          // ignore revoke errors
        }
        throw err;
      }
    }

    throw new Error("COMPARE_CARD_BLOB_DECODE_UNSUPPORTED");
  }

  if (typeof src === "string") {
    const img = await loadImageElementFromUrl(src);
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    if (!(width > 0 && height > 0)) {
      throw new Error("COMPARE_CARD_INVALID_DIMENSIONS");
    }
    return {
      drawable: img,
      width,
      height,
      cleanup: () => {},
    };
  }

  if (typeof HTMLImageElement !== "undefined" && src instanceof HTMLImageElement) {
    if (!src.complete && typeof src.decode === "function") {
      await src.decode();
    }
    const width = src.naturalWidth || src.width;
    const height = src.naturalHeight || src.height;
    if (!(width > 0 && height > 0)) {
      throw new Error("COMPARE_CARD_INVALID_DIMENSIONS");
    }
    return {
      drawable: src,
      width,
      height,
      cleanup: () => {},
    };
  }

  const width = Number(src.naturalWidth || src.width);
  const height = Number(src.naturalHeight || src.height);
  if (!(width > 0 && height > 0)) {
    throw new Error("COMPARE_CARD_INVALID_DIMENSIONS");
  }
  return {
    drawable: src,
    width,
    height,
    cleanup: () => {},
  };
}

function createCanvas2D(width, height) {
  if (typeof document !== "undefined" && typeof document.createElement === "function") {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }
  if (typeof OffscreenCanvas !== "undefined") {
    return new OffscreenCanvas(width, height);
  }
  throw new Error("COMPARE_CARD_CANVAS_UNSUPPORTED");
}

function drawContainAligned(ctx, drawable, srcW, srcH, dstW, dstH) {
  const safeSrcW = Math.max(1, srcW);
  const safeSrcH = Math.max(1, srcH);
  const srcAspect = safeSrcW / safeSrcH;
  const dstAspect = dstW / dstH;

  if (Math.abs(srcAspect - dstAspect) <= 0.015) {
    ctx.drawImage(drawable, 0, 0, dstW, dstH);
    return;
  }

  const fitScale = Math.min(dstW / safeSrcW, dstH / safeSrcH);
  const drawW = Math.max(1, Math.round(safeSrcW * fitScale));
  const drawH = Math.max(1, Math.round(safeSrcH * fitScale));
  const drawX = Math.round((dstW - drawW) / 2);
  const drawY = Math.round((dstH - drawH) / 2);
  ctx.drawImage(drawable, drawX, drawY, drawW, drawH);
}

function paintStudioCheckerboard(ctx, regionX, regionY, regionW, regionH, canvasW, canvasH) {
  const tile = Math.max(12, Math.round(Math.min(canvasW, canvasH) / 48));

  ctx.fillStyle = "#161922";
  ctx.fillRect(regionX, regionY, regionW, regionH);

  try {
    const patternCanvas = createCanvas2D(tile * 2, tile * 2);
    const pCtx = patternCanvas.getContext("2d");
    if (pCtx) {
      pCtx.fillStyle = "#161922";
      pCtx.fillRect(0, 0, tile * 2, tile * 2);
      pCtx.fillStyle = "#222734";
      pCtx.fillRect(0, 0, tile, tile);
      pCtx.fillRect(tile, tile, tile, tile);
      const pattern = ctx.createPattern(patternCanvas, "repeat");
      if (pattern) {
        ctx.fillStyle = pattern;
        ctx.fillRect(regionX, regionY, regionW, regionH);
        return;
      }
    }
  } catch {
    // Fall back to direct tile fills
  }

  ctx.fillStyle = "#222734";
  const startCol = Math.max(0, Math.floor(regionX / tile));
  const endCol = Math.ceil((regionX + regionW) / tile);
  const startRow = Math.max(0, Math.floor(regionY / tile));
  const endRow = Math.ceil((regionY + regionH) / tile);

  for (let row = startRow; row < endRow; row += 1) {
    for (let col = startCol; col < endCol; col += 1) {
      if ((row + col) % 2 === 0) {
        ctx.fillRect(col * tile, row * tile, tile, tile);
      }
    }
  }
}

function drawSplitDividerAndHandle(ctx, splitX, width, height) {
  const minDim = Math.min(width, height);
  const lineWidth = Math.max(2, Math.round(minDim / 420));

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(splitX, 0);
  ctx.lineTo(splitX, height);
  ctx.strokeStyle = "rgba(0, 0, 0, 0.42)";
  ctx.lineWidth = lineWidth + 2;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(splitX, 0);
  ctx.lineTo(splitX, height);
  ctx.strokeStyle = "#d4ff3f";
  ctx.lineWidth = lineWidth;
  ctx.stroke();
  ctx.restore();

  const cy = Math.round(height / 2);
  const r = Math.max(15, Math.round(minDim * 0.024));
  const ringStroke = Math.max(2, Math.round(r * 0.11));

  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.46)";
  ctx.shadowBlur = Math.max(6, Math.round(r * 0.45));
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = Math.max(2, Math.round(r * 0.14));
  ctx.beginPath();
  ctx.arc(splitX, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(11, 12, 15, 0.92)";
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(splitX, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = "#d4ff3f";
  ctx.lineWidth = ringStroke;
  ctx.stroke();

  const tipOffset = r * 0.46;
  const baseOffset = r * 0.2;
  const armHalfH = r * 0.25;
  const chevronStroke = Math.max(1.8, Math.round(r * 0.115 * 10) / 10);

  ctx.strokeStyle = "#f5f7fa";
  ctx.lineWidth = chevronStroke;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Left '<' chevron
  ctx.beginPath();
  ctx.moveTo(splitX - baseOffset, cy - armHalfH);
  ctx.lineTo(splitX - tipOffset, cy);
  ctx.lineTo(splitX - baseOffset, cy + armHalfH);
  ctx.stroke();

  // Right '>' chevron
  ctx.beginPath();
  ctx.moveTo(splitX + baseOffset, cy - armHalfH);
  ctx.lineTo(splitX + tipOffset, cy);
  ctx.lineTo(splitX + baseOffset, cy + armHalfH);
  ctx.stroke();
  ctx.restore();
}

function traceCapsulePath(ctx, x, y, w, h) {
  const r = Math.min(w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
  ctx.lineTo(x + w, y + h - r);
  ctx.arc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  ctx.lineTo(x + r, y + h);
  ctx.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  ctx.lineTo(x, y + r);
  ctx.arc(x + r, y + r, r, Math.PI, (Math.PI * 3) / 2);
  ctx.closePath();
}

function measurePillPair(ctx, fontPx, leftText, rightText) {
  ctx.font = `700 ${fontPx}px ${PILL_FONT_FAMILY}`;
  const padX = Math.max(8, Math.round(fontPx * 0.82));
  const pillH = Math.max(18, Math.round(fontPx * 1.95));
  const leftMetrics = ctx.measureText(leftText);
  const rightMetrics = ctx.measureText(rightText);
  const leftPillW = Math.ceil(leftMetrics.width) + padX * 2;
  const rightPillW = Math.ceil(rightMetrics.width) + padX * 2;
  return {
    pillH,
    leftPillW,
    rightPillW,
    leftMetrics,
    rightMetrics,
  };
}

function drawPillBadge(ctx, { x, y, w, h, text, metrics, fontPx, fillStyle, strokeStyle, textColor }) {
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.28)";
  ctx.shadowBlur = 8;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 2;
  traceCapsulePath(ctx, x, y, w, h);
  ctx.fillStyle = fillStyle;
  ctx.fill();
  ctx.restore();

  ctx.save();
  traceCapsulePath(ctx, x, y, w, h);
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.font = `700 ${fontPx}px ${PILL_FONT_FAMILY}`;
  ctx.fillStyle = textColor;
  ctx.textAlign = "center";

  const ascent = metrics?.actualBoundingBoxAscent;
  const descent = metrics?.actualBoundingBoxDescent;
  if (Number.isFinite(ascent) && Number.isFinite(descent) && ascent + descent > 0) {
    ctx.textBaseline = "alphabetic";
    ctx.fillText(text, x + w / 2, y + h / 2 + (ascent - descent) / 2);
  } else {
    ctx.textBaseline = "middle";
    ctx.fillText(text, x + w / 2, y + h / 2);
  }
  ctx.restore();
}

function drawCornerPillBadges(ctx, width, height, leftText, rightText) {
  const minDim = Math.min(width, height);
  let fontPx = Math.max(12, Math.min(28, Math.round(minDim * 0.022)));
  let pad = Math.max(12, Math.round(minDim * 0.022));
  const minGap = 8;

  let measured = measurePillPair(ctx, fontPx, leftText, rightText);
  if (pad + measured.leftPillW + minGap > width - pad - measured.rightPillW) {
    const availForPills = Math.max(24, width - pad * 2 - minGap);
    const ratio = availForPills / Math.max(1, measured.leftPillW + measured.rightPillW);
    fontPx = Math.max(7, Math.floor(fontPx * ratio));
    if (fontPx < 12) {
      pad = Math.max(4, Math.min(pad, Math.round(width * 0.03)));
    }
    measured = measurePillPair(ctx, fontPx, leftText, rightText);
    while (fontPx > 7 && pad + measured.leftPillW + minGap > width - pad - measured.rightPillW) {
      fontPx -= 1;
      pad = Math.max(4, Math.min(pad, Math.round(fontPx * 0.5)));
      measured = measurePillPair(ctx, fontPx, leftText, rightText);
    }
  }

  drawPillBadge(ctx, {
    x: pad,
    y: pad,
    w: measured.leftPillW,
    h: measured.pillH,
    text: leftText,
    metrics: measured.leftMetrics,
    fontPx,
    fillStyle: "rgba(11, 12, 15, 0.80)",
    strokeStyle: "rgba(255, 255, 255, 0.22)",
    textColor: "#f3f5f8",
  });

  drawPillBadge(ctx, {
    x: width - pad - measured.rightPillW,
    y: pad,
    w: measured.rightPillW,
    h: measured.pillH,
    text: rightText,
    metrics: measured.rightMetrics,
    fontPx,
    fillStyle: "rgba(11, 12, 15, 0.84)",
    strokeStyle: "rgba(212, 255, 63, 0.72)",
    textColor: "#d4ff3f",
  });
}

function encodeCanvasToPngBlob(canvas) {
  if (typeof canvas.toBlob === "function") {
    return new Promise((resolve, reject) => {
      canvas.toBlob((b) => {
        if (b) {
          resolve(b);
        } else {
          reject(new Error("COMPARE_CARD_ENCODE_FAILED"));
        }
      }, "image/png");
    });
  }
  if (typeof canvas.convertToBlob === "function") {
    return canvas.convertToBlob({ type: "image/png" }).then((b) => {
      if (!b) throw new Error("COMPARE_CARD_ENCODE_FAILED");
      return b;
    });
  }
  return Promise.reject(new Error("COMPARE_CARD_ENCODE_FAILED"));
}

/**
 * Renders a Before/After split comparison card PNG Blob with high-quality smoothing,
 * optional studio checkerboard behind transparent cutouts, lime split divider/handle,
 * and localized corner pill badges.
 */
export async function exportCompareCardPng(options = {}) {
  const {
    beforeSource,
    afterSource,
    splitPercent = 50,
    lang = "ko",
    mode = "upscale",
    scale = 4,
    showCheckerboard = false,
    beforeLabel,
    afterLabel,
    maxEdge = 2560,
  } = options || {};

  let beforeImg = null;
  let afterImg = null;

  try {
    beforeImg = await loadDrawable(beforeSource);
    afterImg = await loadDrawable(afterSource);

    const { width, height } = resolveCompareCardDimensions(
      afterImg.width,
      afterImg.height,
      maxEdge,
    );
    const normalizedPct = normalizeCompareSplitPercent(splitPercent);
    const splitX = computeCompareSplitX(width, normalizedPct);

    const canvas = createCanvas2D(width, height);
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("COMPARE_CARD_CONTEXT_UNAVAILABLE");
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    // Right Half ([splitX, width]) — AFTER
    ctx.save();
    ctx.beginPath();
    ctx.rect(splitX, 0, width - splitX, height);
    ctx.clip();
    if (showCheckerboard) {
      paintStudioCheckerboard(ctx, splitX, 0, width - splitX, height, width, height);
    } else {
      ctx.fillStyle = "#0f1117";
      ctx.fillRect(splitX, 0, width - splitX, height);
    }
    drawContainAligned(ctx, afterImg.drawable, afterImg.width, afterImg.height, width, height);
    ctx.restore();

    // Left Half ([0, splitX]) — BEFORE
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, splitX, height);
    ctx.clip();
    ctx.fillStyle = "#0f1117";
    ctx.fillRect(0, 0, splitX, height);
    drawContainAligned(ctx, beforeImg.drawable, beforeImg.width, beforeImg.height, width, height);
    ctx.restore();

    // Split Divider Line & Center Handle
    drawSplitDividerAndHandle(ctx, splitX, width, height);

    // Localized Corner Pill Badges
    const defaults = getCompareCardLabels({ lang, mode, scale });
    const resolvedBeforeLabel =
      typeof beforeLabel === "string" && beforeLabel.trim()
        ? beforeLabel.trim()
        : defaults.before;
    const resolvedAfterLabel =
      typeof afterLabel === "string" && afterLabel.trim()
        ? afterLabel.trim()
        : defaults.after;

    drawCornerPillBadges(ctx, width, height, resolvedBeforeLabel, resolvedAfterLabel);

    const blob = await encodeCanvasToPngBlob(canvas);
    return {
      blob,
      width,
      height,
      splitPercent: normalizedPct,
      splitX,
    };
  } finally {
    beforeImg?.cleanup?.();
    afterImg?.cleanup?.();
  }
}
