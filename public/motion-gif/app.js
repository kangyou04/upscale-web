import { GIFEncoder, quantize, applyPalette } from "https://cdn.jsdelivr.net/npm/gifenc@1.0.3/dist/gifenc.esm.js";
import { I18N, SEO_LANDING_COPY, SUPPORTED_LANGS, detectLang } from "./i18n.js";
import {
  MIN_FRAME_DELAY_SEC,
  MAX_FRAME_DELAY_SEC,
  DELAY_STEP_SEC,
  clampDelaySec,
  summarizeMultiTiming,
} from "./timing.js";
import { decodeAnimatedGifToCanvases } from "./gif-decoder.js";
import {
  buildExtractedFrameFilename,
  captureNativeVideoFrame,
  clampFrameTimestamp,
  computeSafeLastFrameTime,
  formatFrameTimecode,
  normalizeFrameFormat,
  stashStudioHandoffBlob,
  stepFrameTimestamp,
} from "./frame-extractor.js";

const $ = (id) => document.getElementById(id);
const SEO_SLUG = document.documentElement?.dataset?.seoSlug || "";
const INITIAL_MODE_ATTR = document.documentElement?.dataset?.initialMode || "";
let activeLang = detectLang();
const t = (key) => {
  const seoDict = SEO_SLUG ? (SEO_LANDING_COPY[SEO_SLUG]?.[activeLang] || SEO_LANDING_COPY[SEO_SLUG]?.ko) : null;
  if (seoDict && seoDict[key] !== undefined) return seoDict[key];
  const dict = I18N[activeLang] || I18N.ko;
  return dict[key] !== undefined ? dict[key] : (I18N.ko[key] !== undefined ? I18N.ko[key] : key);
};
const formatTpl = (key, vars = {}) =>
  String(t(key)).replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : ""));

const PRESETS = [
  { id: "bounce", name: "바운스 (통통 탄성)", short: "바운스", icon: "🏀" },
  { id: "float", name: "둥실 부유 (플로트)", short: "둥실 부유", icon: "🎈" },
  { id: "wiggle", name: "까딱 흔들기 (이모티콘)", short: "흔들기", icon: "👋" },
  { id: "heartbeat", name: "두근두근 (심장박동)", short: "두근두근", icon: "💓" },
  { id: "spin", name: "360° 연속 회전", short: "360° 회전", icon: "🌀" },
  { id: "neon", name: "네온 펄스 글로우", short: "네온 글로우", icon: "⚡" },
  { id: "glitch", name: "글리치 RGB 시프트", short: "글리치", icon: "📺" },
  { id: "zoompop", name: "줌 펀치 (강조)", short: "줌 펀치", icon: "💥" },
  { id: "shake", name: "부들부들 진동", short: "진동 충격", icon: "💢" },
  { id: "swing", name: "시계추 스윙", short: "시계추", icon: "🔔" },
  { id: "popin", name: "톡 팝인 등장", short: "팝인 등장", icon: "✨" },
  { id: "sparkle", name: "스파클 별빛 숨쉬기", short: "별빛 반짝", icon: "🌟" },
];

const MAX_MULTI_FRAMES = 20;

const state = {
  mode: "single", // "single" | "multi"
  presetId: "bounce",
  shape: "none", // "none" | "circle" | "rounded" | "heart"
  duration: 1.4,
  intensity: 1.0,
  scaleRatio: 0.74,
  outlineOn: true,
  outlinePx: 8,
  bgMode: "transparent",
  caption: "",
  captionPos: "bottom",
  captionColor: "#ffffff",
  captionSize: 1.0,
  captionSync: false,
  size: 512,
  fps: 20,
  maxColors: 128,
  // Multi-frame slideshow state
  multiFrames: [], // [{ id, canvas, thumbUrl, delaySec }]
  frameDelay: 0.4, // default uniform seconds per frame
  multiFit: "cover", // "cover" | "contain"
  activeMultiIdx: 0,
  // Video-to-GIF & Frame Extractor state
  videoEl: null,
  videoUrl: null,
  videoReady: false,
  videoDuration: 0,
  videoWidth: 0,
  videoHeight: 0,
  videoFileName: "video",
  vStart: 0,
  vDur: 3.0,
  frameTime: 0,
  frameFormat: "png",
  frameIsLast: false,
  lastCapturedFrameBlob: null,
  lastCapturedFrameName: "",
  // GIF-to-Video state
  gif2vidFrames: [], // [{ canvas, delayMs }]
  gif2vidWidth: 0,
  gif2vidHeight: 0,
  gif2vidIdx: 0,
  gif2vidFormat: "mp4", // "mp4" | "webm"
  gif2vidLoops: 2,
  gif2vidSpeed: 1.0,
  gif2vidName: "",
  playing: true,
  sampleIdx: 0,
  rawCanvas: null,
  spriteCanvas: null,
  neonLimeCanvas: null,
  neonCyanCanvas: null,
  glitchRedCanvas: null,
  glitchCyanCanvas: null,
  resultUrl: null,
};

const canvas = $("motion-canvas");
const ctx = canvas.getContext("2d", { willReadFrequently: true });

function showToast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => t.classList.remove("show"), 2200);
}

// Built-in crisp transparent sticker samples
function createSampleSticker(idx) {
  const s = 420;
  const c = document.createElement("canvas");
  c.width = s; c.height = s;
  const g = c.getContext("2d");

  if (idx % 3 === 0) {
    const cx = s / 2, cy = s / 2 + 12;
    const grad = g.createRadialGradient(cx - 40, cy - 55, 25, cx, cy, 155);
    grad.addColorStop(0, "#fffef7");
    grad.addColorStop(1, "#ffe5b8");
    g.fillStyle = grad;
    g.beginPath();
    g.ellipse(cx, cy, 145, 132, 0, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 8;
    g.strokeStyle = "#2b2118";
    g.stroke();

    for (const dir of [-1, 1]) {
      g.fillStyle = "#ffe5b8";
      g.beginPath();
      g.ellipse(cx + dir * 92, cy - 102, 34, 42, dir * 0.35, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = "#ff9ebb";
      g.beginPath();
      g.ellipse(cx + dir * 92, cy - 100, 16, 22, dir * 0.35, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = "rgba(255, 118, 148, 0.55)";
    g.beginPath(); g.ellipse(cx - 72, cy + 16, 26, 16, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(cx + 72, cy + 16, 26, 16, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#221814";
    g.beginPath(); g.arc(cx - 46, cy - 14, 15, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(cx + 46, cy - 14, 15, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#ffffff";
    g.beginPath(); g.arc(cx - 51, cy - 19, 5, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(cx + 41, cy - 19, 5, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "#221814";
    g.lineWidth = 7;
    g.lineCap = "round";
    g.beginPath(); g.arc(cx - 12, cy + 14, 12, 0.1 * Math.PI, 0.9 * Math.PI); g.stroke();
    g.beginPath(); g.arc(cx + 12, cy + 14, 12, 0.1 * Math.PI, 0.9 * Math.PI); g.stroke();
  } else if (idx % 3 === 1) {
    const cx = s / 2, cy = s / 2;
    const grad = g.createLinearGradient(60, 60, 360, 360);
    grad.addColorStop(0, "#d4ff3f");
    grad.addColorStop(1, "#38bdf8");
    g.fillStyle = grad;
    g.beginPath();
    g.roundRect(65, 95, 290, 230, 52);
    g.fill();
    g.lineWidth = 10;
    g.strokeStyle = "#0f172a";
    g.stroke();
    g.fillStyle = "#0f172a";
    g.font = "900 84px Pretendard, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("LIVE", cx, cy - 12);
    g.font = "800 32px JetBrains Mono, monospace";
    g.fillText("ZERO WORK", cx, cy + 56);
  } else {
    const cx = s / 2, cy = s / 2;
    g.fillStyle = "#facc15";
    g.strokeStyle = "#1e1b4b";
    g.lineWidth = 10;
    g.lineJoin = "round";
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 155 : 72;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = "#1e1b4b";
    g.font = "900 60px Pretendard, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("BEST!", cx, cy + 6);
  }
  return c;
}

function applyShapeClip(srcCanvas, shape) {
  if (shape === "none") return srcCanvas;
  const side = Math.min(srcCanvas.width, srcCanvas.height);
  const c = document.createElement("canvas");
  c.width = side; c.height = side;
  const g = c.getContext("2d");
  g.save();
  g.beginPath();
  if (shape === "circle") {
    g.arc(side / 2, side / 2, side * 0.48, 0, Math.PI * 2);
  } else if (shape === "rounded") {
    const m = side * 0.04;
    g.roundRect(m, m, side - m * 2, side - m * 2, side * 0.22);
  } else if (shape === "heart") {
    const cx = side / 2;
    const topY = side * 0.28;
    g.moveTo(cx, side * 0.88);
    g.bezierCurveTo(side * 0.05, side * 0.60, side * 0.05, side * 0.14, cx, topY);
    g.bezierCurveTo(side * 0.95, side * 0.14, side * 0.95, side * 0.60, cx, side * 0.88);
  }
  g.closePath();
  g.clip();
  const sx = (srcCanvas.width - side) / 2;
  const sy = (srcCanvas.height - side) / 2;
  g.drawImage(srcCanvas, sx, sy, side, side, 0, 0, side, side);
  g.restore();
  return c;
}

function buildSilhouette(src, color) {
  const c = document.createElement("canvas");
  c.width = src.width; c.height = src.height;
  const g = c.getContext("2d");
  g.drawImage(src, 0, 0);
  g.globalCompositeOperation = "source-in";
  g.fillStyle = color;
  g.fillRect(0, 0, c.width, c.height);
  return c;
}

function buildOutlined(src, color, radius) {
  const pad = radius + 4;
  const out = document.createElement("canvas");
  out.width = src.width + pad * 2;
  out.height = src.height + pad * 2;
  const g = out.getContext("2d");
  const sil = buildSilhouette(src, color);
  const steps = 16;
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    g.drawImage(sil, pad + Math.cos(a) * radius, pad + Math.sin(a) * radius);
  }
  g.drawImage(src, pad, pad);
  return out;
}

function buildTinted(src, color) {
  const c = document.createElement("canvas");
  c.width = src.width; c.height = src.height;
  const g = c.getContext("2d");
  g.drawImage(src, 0, 0);
  g.globalCompositeOperation = "source-atop";
  g.fillStyle = color;
  g.globalAlpha = 0.72;
  g.fillRect(0, 0, c.width, c.height);
  return c;
}

function rebuildSpriteCaches() {
  if (!state.rawCanvas) return;
  const clipped = applyShapeClip(state.rawCanvas, state.shape);
  const base = state.outlineOn && state.outlinePx > 0
    ? buildOutlined(clipped, "#ffffff", state.outlinePx)
    : clipped;
  state.spriteCanvas = base;
  // Precompute crisp 1-bit-alpha-safe Neon double rings & RGB Glitch channels!
  state.neonLimeCanvas = buildOutlined(base, "#d4ff3f", 10);
  state.neonCyanCanvas = buildOutlined(base, "#38bdf8", 14);
  state.glitchRedCanvas = buildTinted(base, "#ff2a5f");
  state.glitchCyanCanvas = buildTinted(base, "#00f0ff");
}

function imgToCanvas(img, maxDim = 640) {
  const nw = img.width || img.naturalWidth;
  const nh = img.height || img.naturalHeight;
  const ratio = Math.min(1, maxDim / Math.max(nw, nh));
  const w = Math.max(1, Math.round(nw * ratio));
  const h = Math.max(1, Math.round(nh * ratio));
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d");
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = "high";
  g.drawImage(img, 0, 0, w, h);
  return c;
}

function setSingleImage(img) {
  state.rawCanvas = imgToCanvas(img, 640);
  rebuildSpriteCaches();
}

// Render single-image seamless-loop frame at u in [0, 1)
function renderSingleFrame(targetCtx, W, H, u) {
  targetCtx.clearRect(0, 0, W, H);
  if (state.bgMode !== "transparent") {
    targetCtx.fillStyle = state.bgMode;
    targetCtx.fillRect(0, 0, W, H);
  }

  const sprite = state.spriteCanvas;
  if (!sprite) return;

  const baseScale = (Math.min(W, H) * state.scaleRatio) / Math.max(sprite.width, sprite.height);
  const drawW = sprite.width * baseScale;
  const drawH = sprite.height * baseScale;
  const k = state.intensity;
  const tau = Math.PI * 2;

  let tx = 0, ty = 0, rot = 0, sx = 1, sy = 1, alpha = 1;
  let pivotY = 0;

  switch (state.presetId) {
    case "bounce": {
      const s = Math.abs(Math.sin(u * Math.PI));
      ty = -s * H * 0.14 * k;
      const squash = (1 - s) * 0.12 * k;
      sx = 1 + squash;
      sy = 1 - squash * 0.85;
      break;
    }
    case "float": {
      ty = Math.sin(u * tau) * H * 0.065 * k;
      rot = Math.sin(u * tau) * 0.06 * k;
      break;
    }
    case "wiggle": {
      rot = Math.sin(u * tau * 2) * 0.18 * k;
      ty = Math.abs(Math.sin(u * tau * 2)) * -H * 0.025 * k;
      break;
    }
    case "heartbeat": {
      const beat = Math.pow(Math.max(0, Math.sin(u * tau)), 6) * 0.18
                 + Math.pow(Math.max(0, Math.sin((u - 0.18) * tau)), 6) * 0.11;
      sx = sy = 1 + beat * k;
      break;
    }
    case "spin": {
      rot = u * tau;
      break;
    }
    case "neon": {
      // Crisp 1-bit-alpha-safe neon pulse: alternates lime/cyan outer rings + subtle zoom (zero jagged halo!)
      const pulse = Math.sin(u * tau) * 0.5 + 0.5;
      sx = sy = 1 + pulse * 0.07 * k;
      const chosen = pulse > 0.62
        ? state.neonCyanCanvas
        : pulse > 0.25
        ? state.neonLimeCanvas
        : sprite;
      const scaleFix = (Math.min(W, H) * state.scaleRatio) / Math.max(sprite.width, sprite.height);
      const cw = chosen.width * scaleFix;
      const ch = chosen.height * scaleFix;
      targetCtx.save();
      targetCtx.translate(W / 2, H / 2);
      targetCtx.scale(sx, sy);
      if (state.bgMode !== "transparent") {
        targetCtx.shadowColor = pulse > 0.5 ? "rgba(56, 189, 248, 0.85)" : "rgba(212, 255, 63, 0.85)";
        targetCtx.shadowBlur = (16 + pulse * 20) * k;
      }
      targetCtx.drawImage(chosen, -cw / 2, -ch / 2, cw, ch);
      targetCtx.restore();
      drawCaption(targetCtx, W, H, state.captionSync ? { tx: 0, ty: 0, sx, sy, rot: 0 } : null);
      return;
    }
    case "glitch": {
      // True Red/Cyan RGB chromatic split + horizontal slice tear!
      const wave = Math.sin(u * tau * 3);
      const active = wave > 0.35;
      const shift = active ? (8 + Math.abs(Math.sin(u * tau * 17)) * 12) * k : 0;
      const jY = active ? Math.cos(u * tau * 13) * 4 * k : 0;
      targetCtx.save();
      targetCtx.translate(W / 2, H / 2);
      if (active) {
        targetCtx.drawImage(state.glitchRedCanvas, -drawW / 2 - shift, -drawH / 2 + jY, drawW, drawH);
        targetCtx.drawImage(state.glitchCyanCanvas, -drawW / 2 + shift, -drawH / 2 - jY, drawW, drawH);
      }
      // Draw main sprite in 5 horizontal slices with tear offsets when active
      const slices = 5;
      for (let s = 0; s < slices; s++) {
        const sy0 = (sprite.height / slices) * s;
        const sh0 = sprite.height / slices;
        const dy0 = -drawH / 2 + (drawH / slices) * s;
        const dh0 = drawH / slices;
        const tear = active && (s === 1 || s === 3) ? (s === 1 ? shift * 0.7 : -shift * 0.6) : 0;
        targetCtx.drawImage(sprite, 0, sy0, sprite.width, sh0, -drawW / 2 + tear, dy0, drawW, dh0);
      }
      targetCtx.restore();
      drawCaption(targetCtx, W, H, state.captionSync ? { tx: active ? shift * 0.4 : 0, ty: 0, sx: 1, sy: 1, rot: 0 } : null);
      return;
    }
    case "zoompop": {
      const z = Math.sin(u * tau);
      sx = sy = 1 + z * 0.16 * k;
      break;
    }
    case "shake": {
      tx = Math.sin(u * tau * 6) * W * 0.032 * k;
      ty = Math.cos(u * tau * 5) * H * 0.02 * k;
      rot = Math.sin(u * tau * 6) * 0.05 * k;
      break;
    }
    case "swing": {
      pivotY = -drawH * 0.45;
      rot = Math.sin(u * tau) * 0.24 * k;
      break;
    }
    case "popin": {
      if (u < 0.25) {
        const p = u / 0.25;
        const ease = 1 - Math.pow(1 - p, 3);
        sx = sy = 0.15 + ease * 1.0 * (1 + Math.sin(p * Math.PI) * 0.18 * k);
        alpha = Math.min(1, p * 2.5);
      } else if (u > 0.85) {
        const p = (u - 0.85) / 0.15;
        sx = sy = 1 - p * 0.85;
        alpha = 1 - p;
      }
      break;
    }
    case "sparkle": {
      sx = sy = 1 + Math.sin(u * tau) * 0.04 * k;
      ty = Math.sin(u * tau) * H * 0.025 * k;
      break;
    }
  }

  targetCtx.save();
  targetCtx.globalAlpha = alpha;
  targetCtx.translate(W / 2 + tx, H / 2 + ty + pivotY);
  targetCtx.rotate(rot);
  targetCtx.scale(sx, sy);
  targetCtx.drawImage(sprite, -drawW / 2, -drawH / 2 - pivotY, drawW, drawH);
  targetCtx.restore();

  if (state.presetId === "sparkle") {
    const stars = [
      { x: 0.18, y: 0.22, ph: 0.0 },
      { x: 0.83, y: 0.20, ph: 0.28 },
      { x: 0.84, y: 0.76, ph: 0.56 },
      { x: 0.17, y: 0.74, ph: 0.82 },
    ];
    for (const st of stars) {
      const p = Math.sin((u + st.ph) * tau) * 0.5 + 0.5;
      const r = (6 + p * 14) * k;
      drawStar(targetCtx, W * st.x, H * st.y, r, p);
    }
  }

  drawCaption(targetCtx, W, H, state.captionSync ? { tx, ty: ty * 0.5, sx, sy, rot: rot * 0.35 } : null);
}

// Render one multi-photo slideshow frame
function renderMultiFrame(targetCtx, W, H, idx) {
  targetCtx.clearRect(0, 0, W, H);
  if (state.bgMode !== "transparent") {
    targetCtx.fillStyle = state.bgMode;
    targetCtx.fillRect(0, 0, W, H);
  }
  const item = state.multiFrames[idx];
  if (!item) return;
  const img = item.canvas;
  if (state.multiFit === "cover") {
    const scale = Math.max(W / img.width, H / img.height);
    const dw = img.width * scale;
    const dh = img.height * scale;
    targetCtx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
  } else {
    const scale = Math.min(W / img.width, H / img.height);
    const dw = img.width * scale;
    const dh = img.height * scale;
    targetCtx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
  }
  drawCaption(targetCtx, W, H, null);
}

function drawStar(g, x, y, r, alpha) {
  g.save();
  g.globalAlpha = 0.35 + alpha * 0.65;
  g.fillStyle = "#d4ff3f";
  g.beginPath();
  g.moveTo(x, y - r);
  g.quadraticCurveTo(x, y, x + r, y);
  g.quadraticCurveTo(x, y, x, y + r);
  g.quadraticCurveTo(x, y, x - r, y);
  g.quadraticCurveTo(x, y, x, y - r);
  g.closePath();
  g.fill();
  g.restore();
}

function drawCaption(g, W, H, motion) {
  const txt = state.caption.trim();
  if (!txt) return;
  const fontSize = Math.round(W * 0.102 * state.captionSize);
  const baseY = state.captionPos === "top" ? H * 0.12 : H * 0.89;
  g.save();
  if (motion) {
    g.translate(W / 2 + motion.tx, baseY + motion.ty);
    g.rotate(motion.rot);
    g.scale(motion.sx, motion.sy);
    g.translate(-W / 2, -baseY);
  }
  g.font = `900 ${fontSize}px Pretendard, sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineWidth = Math.max(4, Math.round(fontSize * 0.19));
  g.lineJoin = "round";
  g.strokeStyle = "#0b0d12";
  g.strokeText(txt, W / 2, baseY);
  g.fillStyle = state.captionColor;
  g.fillText(txt, W / 2, baseY);
  g.restore();
}

function getFrameDelaySec(idx) {
  const f = state.multiFrames[idx];
  return clampDelaySec(f?.delaySec ?? state.frameDelay, state.frameDelay);
}

function getMultiSummaryText() {
  const delays = state.multiFrames.map((_, i) => getFrameDelaySec(i));
  const sum = summarizeMultiTiming(delays);
  if (sum.count === 0) {
    return formatTpl("multiCountTpl", { n: 0, max: MAX_MULTI_FRAMES });
  }
  if (sum.isUniform) {
    return formatTpl("multiSummaryUniform", {
      n: sum.count,
      total: sum.totalSec.toFixed(2),
      each: sum.firstSec.toFixed(2),
    });
  }
  return formatTpl("multiSummaryRamp", {
    n: sum.count,
    total: sum.totalSec.toFixed(2),
    first: sum.firstSec.toFixed(2),
    last: sum.lastSec.toFixed(2),
  });
}

function syncMultiTimingUi() {
  if ($("inp-frame-delay")) $("inp-frame-delay").value = state.frameDelay.toFixed(2);
  if ($("val-frame-delay")) $("val-frame-delay").textContent = `${state.frameDelay.toFixed(2)}s`;
  if ($("multi-timing-summary")) {
    $("multi-timing-summary").textContent = getMultiSummaryText();
  }
}

function updateFilmstripBarsAndSummary() {
  const delays = state.multiFrames.map((_, i) => getFrameDelaySec(i));
  const maxD = Math.max(MIN_FRAME_DELAY_SEC, ...delays);
  document.querySelectorAll("#filmstrip-list .frame-chip").forEach((chip, i) => {
    const d = delays[i] ?? state.frameDelay;
    const pct = Math.max(8, Math.round((d / maxD) * 100));
    const fill = chip.querySelector(".frame-delay-bar-fill");
    if (fill) fill.style.width = `${pct}%`;
    const badge = chip.querySelector(".frame-sec-badge");
    if (badge) badge.textContent = `${d.toFixed(2)}s`;
  });
  syncMultiTimingUi();
  syncMeta();
}

function getGif2VidTotalMs() {
  if (!state.gif2vidFrames.length) return 0;
  let sum = 0;
  for (const f of state.gif2vidFrames) {
    sum += Math.max(20, Math.round((f.delayMs || 100) / state.gif2vidSpeed));
  }
  return sum;
}

function selectGif2VidMime(preferred) {
  const hasWebCodecs = typeof VideoEncoder !== "undefined" && typeof VideoFrame !== "undefined";
  const hasMediaRecorder = typeof MediaRecorder !== "undefined";
  if (preferred === "mp4" && hasWebCodecs) {
    return { mime: "video/mp4", ext: "mp4", fellBack: false, useWebCodecs: true };
  }
  if (!hasMediaRecorder) return null;
  const mp4Candidates = ["video/mp4;codecs=avc1.42E01E", "video/mp4;codecs=avc1", "video/mp4"];
  const webmCandidates = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
  if (preferred === "mp4") {
    for (const m of mp4Candidates) {
      if (MediaRecorder.isTypeSupported(m)) return { mime: m, ext: "mp4", fellBack: false };
    }
    for (const m of webmCandidates) {
      if (MediaRecorder.isTypeSupported(m)) return { mime: m, ext: "webm", fellBack: true };
    }
    return { mime: "", ext: "webm", fellBack: true };
  }
  for (const m of webmCandidates) {
    if (MediaRecorder.isTypeSupported(m)) return { mime: m, ext: "webm", fellBack: false };
  }
  for (const m of mp4Candidates) {
    if (MediaRecorder.isTypeSupported(m)) return { mime: m, ext: "mp4", fellBack: true };
  }
  return { mime: "", ext: "webm", fellBack: false };
}

function getGif2VidOutputSize() {
  const sw = state.gif2vidWidth || state.size;
  const sh = state.gif2vidHeight || state.size;
  const maxDim = Math.max(sw, sh);
  const scale = state.size / maxDim;
  const w = Math.max(16, Math.round((sw * scale) / 2) * 2);
  const h = Math.max(16, Math.round((sh * scale) / 2) * 2);
  return { w, h };
}

function renderGif2VidFrame(targetCtx, W, H, idx) {
  targetCtx.clearRect(0, 0, W, H);
  targetCtx.fillStyle = state.bgMode === "transparent" ? "#0e1117" : state.bgMode;
  targetCtx.fillRect(0, 0, W, H);
  const item = state.gif2vidFrames[idx];
  if (!item) return;
  const img = item.canvas;
  targetCtx.imageSmoothingEnabled = true;
  targetCtx.imageSmoothingQuality = "high";
  const scale = Math.min(W / img.width, H / img.height);
  const dw = img.width * scale;
  const dh = img.height * scale;
  targetCtx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
  drawCaption(targetCtx, W, H, null);
}

function syncGif2VidUi() {
  $("gif2vid-format-pills")?.querySelectorAll("[data-vformat]").forEach((b) => {
    b.classList.toggle("is-active", b.dataset.vformat === state.gif2vidFormat);
  });
  $("gif2vid-loop-pills")?.querySelectorAll("[data-vloop]").forEach((b) => {
    b.classList.toggle("is-active", Number(b.dataset.vloop) === state.gif2vidLoops);
  });
  if ($("val-gif2vid-speed")) $("val-gif2vid-speed").textContent = `${state.gif2vidSpeed.toFixed(1)}×`;
  if ($("inp-gif2vid-speed")) $("inp-gif2vid-speed").value = state.gif2vidSpeed.toFixed(1);

  if (!state.gif2vidFrames.length) {
    if ($("gif2vid-info-badge")) $("gif2vid-info-badge").textContent = t("gif2vidWaiting");
    if ($("gif2vid-summary")) $("gif2vid-summary").textContent = t("gif2vidWaiting");
    return;
  }
  const onceSec = getGif2VidTotalMs() / 1000;
  const totalSec = onceSec * state.gif2vidLoops;
  const picked = selectGif2VidMime(state.gif2vidFormat);
  const fmtLabel = (picked?.ext || state.gif2vidFormat).toUpperCase();
  if ($("gif2vid-info-badge")) {
    $("gif2vid-info-badge").textContent = `${state.gif2vidWidth}×${state.gif2vidHeight} · ${state.gif2vidFrames.length}f`;
  }
  if ($("gif2vid-summary")) {
    $("gif2vid-summary").textContent = formatTpl("gif2vidSummaryTpl", {
      n: state.gif2vidFrames.length,
      once: onceSec.toFixed(2),
      loops: state.gif2vidLoops,
      total: totalSec.toFixed(2),
      fmt: fmtLabel,
    });
  }
}

function syncMeta() {
  if (state.mode === "frame") {
    $("active-preset-name").textContent = state.videoReady
      ? `${t("frameTitle")} (${state.videoWidth}×${state.videoHeight})`
      : t("frameTitle");
    $("stage-meta").textContent = state.videoReady
      ? `${state.videoWidth}×${state.videoHeight} (100% Native) · ${formatFrameTimecode(state.frameTime)} / ${formatFrameTimecode(state.videoDuration)} · ${state.frameFormat.toUpperCase()}`
      : t("frameWaiting");
  } else if (state.mode === "gif2vid") {
    $("active-preset-name").textContent = state.gif2vidFrames.length
      ? `${t("gif2vidTitle")} (${state.gif2vidWidth}×${state.gif2vidHeight})`
      : t("gif2vidTitle");
    if (state.gif2vidFrames.length) {
      const { w, h } = getGif2VidOutputSize();
      const totalSec = (getGif2VidTotalMs() / 1000) * state.gif2vidLoops;
      const picked = selectGif2VidMime(state.gif2vidFormat);
      const fmtLabel = (picked?.ext || state.gif2vidFormat).toUpperCase();
      $("stage-meta").textContent = `${w}×${h} · ${state.gif2vidFrames.length}f · ${totalSec.toFixed(1)}s · ${fmtLabel}`;
    } else {
      $("stage-meta").textContent = t("gif2vidWaiting");
    }
  } else if (state.mode === "video") {
    $("active-preset-name").textContent = state.videoReady
      ? `${t("videoPresetTitle")} (${state.videoWidth}×${state.videoHeight})`
      : t("videoPresetTitle");
    const outH = state.videoReady
      ? Math.max(16, Math.round(state.size * (state.videoHeight / state.videoWidth)))
      : state.size;
    $("stage-meta").textContent = state.videoReady
      ? `${state.size}×${outH} · ${state.vDur.toFixed(1)}s · ${state.fps}fps · ${state.maxColors}c`
      : t("videoWaiting");
  } else if (state.mode === "multi") {
    $("active-preset-name").textContent = formatTpl("multiPresetTitle", { n: state.multiFrames.length });
    $("stage-meta").textContent = `${state.size}×${state.size} · ${getMultiSummaryText()} · ${state.maxColors}c`;
  } else {
    const pr = PRESETS.find((p) => p.id === state.presetId) || PRESETS[0];
    const dict = (I18N[activeLang] || I18N.ko).presets || I18N.ko.presets;
    $("active-preset-name").textContent = dict[pr.id]?.[0] || pr.name;
    $("stage-meta").textContent = `${state.size}×${state.size} · ${state.fps}fps · ${state.maxColors}c`;
  }
  $("canvas-stage").classList.toggle("is-checker", state.mode !== "video" && state.mode !== "gif2vid" && state.mode !== "frame" && state.bgMode === "transparent");
}

function syncFrameExtractorUi() {
  const ready = Boolean(state.videoReady && state.videoEl);
  for (const id of [
    "btn-frame-first",
    "btn-frame-prev",
    "btn-frame-next",
    "btn-frame-last",
    "inp-frame-time",
    "btn-frame-to-upscale",
    "btn-frame-to-cutout",
  ]) {
    const btn = $(id);
    if (btn) btn.disabled = !ready;
  }
  $("frame-format-pills")?.querySelectorAll("[data-fformat]").forEach((b) => {
    b.classList.toggle("is-active", b.dataset.fformat === state.frameFormat);
  });
  const maxSafe = ready ? computeSafeLastFrameTime(state.videoDuration) : 10;
  const inp = $("inp-frame-time");
  if (inp) {
    inp.max = String(maxSafe);
    inp.value = String(clampFrameTimestamp(state.frameTime, state.videoDuration || 10));
  }
  if ($("val-frame-time")) {
    $("val-frame-time").textContent = formatFrameTimecode(state.frameTime);
  }
  if ($("frame-info-badge")) {
    $("frame-info-badge").textContent = ready
      ? `${state.videoWidth}×${state.videoHeight} · ${formatFrameTimecode(state.frameTime)}`
      : t("frameWaiting");
  }
}

function renderFrameExtractorPreview() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#0e1117";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (state.videoReady && state.videoEl && state.videoEl.readyState >= 2) {
    const scale = Math.min(canvas.width / state.videoWidth, canvas.height / state.videoHeight);
    const dw = state.videoWidth * scale;
    const dh = state.videoHeight * scale;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(state.videoEl, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);
  } else {
    ctx.fillStyle = "#94a3b8";
    ctx.font = "700 20px Pretendard, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(t("videoCanvasPrompt"), canvas.width / 2, canvas.height / 2);
  }
}

function setMode(nextMode) {
  state.mode = nextMode === "multi"
    ? "multi"
    : nextMode === "video"
    ? "video"
    : nextMode === "gif2vid"
    ? "gif2vid"
    : nextMode === "frame"
    ? "frame"
    : "single";
  const isFrame = state.mode === "frame";
  const isVidLike = state.mode === "video" || isFrame;
  document.querySelectorAll("[data-gif-mode]").forEach((btn) => {
    const active = btn.dataset.gifMode === state.mode;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-selected", String(active));
  });
  $("single-controls").hidden = state.mode !== "single";
  $("multi-controls").hidden = state.mode !== "multi";
  $("video-controls").hidden = state.mode !== "video";
  if ($("gif2vid-controls")) $("gif2vid-controls").hidden = state.mode !== "gif2vid";
  if ($("frame-controls")) $("frame-controls").hidden = !isFrame;
  if ($("shared-bg-cap-block")) $("shared-bg-cap-block").hidden = isFrame;
  if ($("shared-export-block")) $("shared-export-block").hidden = isFrame;
  $("filmstrip-box").hidden = state.mode !== "multi";
  $("opt-fps-wrap").hidden = state.mode === "multi" || state.mode === "gif2vid";
  const colorsWrap = $("sel-colors")?.closest(".opt-item");
  if (colorsWrap) colorsWrap.hidden = state.mode === "gif2vid";
  $("btn-sample-swap").hidden = state.mode !== "single";
  $("btn-upload").hidden = isVidLike || state.mode === "gif2vid";
  $("btn-upload-video").hidden = !isVidLike;
  if ($("btn-video-sample")) $("btn-video-sample").hidden = !isVidLike;
  if ($("btn-upload-gif")) $("btn-upload-gif").hidden = state.mode !== "gif2vid";
  if ($("btn-gif2vid-sample")) $("btn-gif2vid-sample").hidden = state.mode !== "gif2vid";
  $("btn-export-gif").hidden = state.mode === "gif2vid" || isFrame;
  $("btn-export-webm").hidden = isVidLike || state.mode === "gif2vid";
  if ($("btn-export-gif2vid")) $("btn-export-gif2vid").hidden = state.mode !== "gif2vid";
  if ($("btn-export-frame")) $("btn-export-frame").hidden = !isFrame;
  if ($("btn-export-last-frame")) $("btn-export-last-frame").hidden = !isFrame;
  if ($("result-send-upscale-btn")) $("result-send-upscale-btn").hidden = !isFrame;
  if ($("result-send-cutout-btn")) $("result-send-cutout-btn").hidden = !isFrame;

  if (state.mode === "multi" && state.multiFrames.length === 0) {
    loadMultiSamples();
  }
  if (state.mode === "gif2vid" && state.gif2vidFrames.length === 0) {
    loadGif2VidSample();
  }
  if (isFrame) {
    state.playing = false;
    if (state.videoEl && !state.videoEl.paused) state.videoEl.pause();
    if ($("btn-play-toggle")) {
      $("btn-play-toggle").classList.remove("is-active");
      $("btn-play-toggle").setAttribute("aria-pressed", "false");
      $("btn-play-toggle").textContent = t("playResume");
    }
    syncFrameExtractorUi();
    renderFrameExtractorPreview();
  } else if (state.mode === "video" && state.videoEl && state.videoReady && state.playing) {
    state.videoEl.play().catch(() => {});
  } else if (state.videoEl && !state.videoEl.paused) {
    state.videoEl.pause();
  }
  syncGif2VidUi();
  syncFrameExtractorUi();
  renderFilmstrip();
  syncMeta();
}

function renderPresetGrid() {
  const dict = (I18N[activeLang] || I18N.ko).presets || I18N.ko.presets;
  $("preset-grid").innerHTML = PRESETS.map(
    (p) => {
      const shortLabel = dict[p.id]?.[1] || p.short;
      return `<button type="button" class="preset-btn ${p.id === state.presetId ? "is-active" : ""}" data-preset="${p.id}">
        <span class="p-icon">${p.icon}</span><span>${shortLabel}</span>
      </button>`;
    }
  ).join("");
  $("preset-grid").querySelectorAll("[data-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.presetId = btn.dataset.preset;
      renderPresetGrid();
      syncMeta();
    });
  });
}

function applyLanguage(lang) {
  if (!SUPPORTED_LANGS.includes(lang)) lang = "ko";
  activeLang = lang;
  document.documentElement.lang = lang === "zh" ? "zh-CN" : lang;
  try { localStorage.setItem("ai-photo-upscale.lang", lang); } catch {}
  document.title = t("pageTitle");

  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.dataset.i18n;
    const val = t(key);
    if (typeof val === "string") el.textContent = val;
  });

  if ($("inp-caption")) $("inp-caption").placeholder = t("capPlaceholder");
  const homeHref = lang === "ko" ? "/" : `/${lang}`;
  const langPrefix = lang === "ko" ? "" : `/${lang}`;
  document.querySelectorAll('a[data-i18n="backStudio"], a[data-i18n="footerHome"]').forEach((a) => {
    a.setAttribute("href", homeHref);
  });
  document.querySelectorAll("a[data-seo-link]").forEach((a) => {
    const slug = a.getAttribute("data-seo-link");
    if (slug) a.setAttribute("href", `${langPrefix}/${slug}`);
  });
  document.querySelectorAll("a[data-substudio-link]").forEach((a) => {
    const base = a.getAttribute("data-substudio-link");
    if (base) a.setAttribute("href", `${base}?lang=${lang}`);
  });
  if (SEO_SLUG) {
    const seoFaq = SEO_LANDING_COPY[SEO_SLUG]?.[lang]?.faq || SEO_LANDING_COPY[SEO_SLUG]?.ko?.faq;
    if (Array.isArray(seoFaq)) {
      document.querySelectorAll('[data-seo-faq="1"]').forEach((item, idx) => {
        const pair = seoFaq[idx];
        if (!pair) return;
        const sumEl = item.querySelector("summary");
        const pEl = item.querySelector("p");
        if (sumEl) sumEl.textContent = pair[0];
        if (pEl) pEl.textContent = pair[1];
      });
    }
    const targetUrl = `${location.origin}${langPrefix}/${SEO_SLUG}`;
    const canonicalEl = document.querySelector('link[rel="canonical"]');
    if (canonicalEl) canonicalEl.setAttribute("href", targetUrl);
    const ogUrlEl = document.querySelector('meta[property="og:url"]');
    if (ogUrlEl) ogUrlEl.setAttribute("content", targetUrl);
  }
  const isLight = document.documentElement.dataset.theme === "light";
  if ($("theme-toggle-btn")) $("theme-toggle-btn").textContent = isLight ? t("themeDark") : t("themeLight");
  if ($("btn-play-toggle")) $("btn-play-toggle").textContent = state.playing ? t("playPause") : t("playResume");

  $("lang-pills")?.querySelectorAll("[data-lang]").forEach((b) => {
    b.classList.toggle("is-active", b.dataset.lang === lang);
  });

  renderPresetGrid();
  syncMultiTimingUi();
  syncGif2VidUi();
  syncFrameExtractorUi();
  renderFilmstrip();
  syncMeta();
}

function renderFilmstrip() {
  const list = $("filmstrip-list");
  if (!list) return;
  $("filmstrip-count").textContent = formatTpl("multiCountTpl", {
    n: state.multiFrames.length,
    max: MAX_MULTI_FRAMES,
  });

  const delays = state.multiFrames.map((_, i) => getFrameDelaySec(i));
  const maxD = Math.max(MIN_FRAME_DELAY_SEC, ...delays);

  list.innerHTML = state.multiFrames.map((f, idx) => {
    const d = delays[idx];
    const pct = Math.max(8, Math.round((d / maxD) * 100));
    return `
    <div class="frame-chip ${idx === state.activeMultiIdx ? "is-current" : ""}" data-fidx="${idx}">
      <span class="frame-num">${idx + 1}</span>
      <span class="frame-sec-badge mono">${d.toFixed(2)}s</span>
      <img src="${f.thumbUrl}" alt="Frame ${idx + 1}" />
      <div class="frame-delay-bar"><div class="frame-delay-bar-fill" style="width:${pct}%"></div></div>
      <div class="frame-delay-row">
        <button type="button" data-fdelay-step="${-DELAY_STEP_SEC}" title="-0.05s" aria-label="Frame ${idx + 1} faster">−</button>
        <input type="number" class="frame-delay-input mono" data-fdelay-input="${idx}" min="${MIN_FRAME_DELAY_SEC}" max="${MAX_FRAME_DELAY_SEC}" step="${DELAY_STEP_SEC}" value="${d.toFixed(2)}" aria-label="Frame ${idx + 1} delay seconds" />
        <button type="button" data-fdelay-step="${DELAY_STEP_SEC}" title="+0.05s" aria-label="Frame ${idx + 1} slower">+</button>
      </div>
      <div class="frame-chip-bar">
        <button type="button" data-fmove="-1" title="◀">◀</button>
        <button type="button" data-fmove="1" title="▶">▶</button>
        <button type="button" data-fdel="1" title="×">×</button>
      </div>
    </div>
  `;
  }).join("");

  list.querySelectorAll(".frame-chip").forEach((chip) => {
    const idx = Number(chip.dataset.fidx);
    const delayInput = chip.querySelector("[data-fdelay-input]");

    chip.querySelector("img")?.addEventListener("click", () => {
      state.activeMultiIdx = idx;
      lastMultiSwitch = performance.now();
      list.querySelectorAll(".frame-chip").forEach((c, i) => c.classList.toggle("is-current", i === idx));
      renderMultiFrame(ctx, canvas.width, canvas.height, idx);
    });

    chip.querySelectorAll("[data-fdelay-step]").forEach((b) => {
      b.addEventListener("click", () => {
        const delta = Number(b.dataset.fdelayStep);
        const nextVal = clampDelaySec(getFrameDelaySec(idx) + delta, state.frameDelay);
        state.multiFrames[idx].delaySec = nextVal;
        if (delayInput) delayInput.value = nextVal.toFixed(2);
        updateFilmstripBarsAndSummary();
      });
    });

    delayInput?.addEventListener("input", (e) => {
      const parsed = Number(e.target.value);
      if (!Number.isFinite(parsed) || parsed <= 0) return;
      state.multiFrames[idx].delaySec = clampDelaySec(parsed, state.frameDelay);
      updateFilmstripBarsAndSummary();
    });

    delayInput?.addEventListener("change", (e) => {
      const nextVal = clampDelaySec(e.target.value, getFrameDelaySec(idx));
      state.multiFrames[idx].delaySec = nextVal;
      e.target.value = nextVal.toFixed(2);
      updateFilmstripBarsAndSummary();
    });

    chip.querySelectorAll("[data-fmove]").forEach((b) => {
      b.addEventListener("click", () => {
        const dir = Number(b.dataset.fmove);
        const target = idx + dir;
        if (target < 0 || target >= state.multiFrames.length) return;
        const arr = state.multiFrames;
        [arr[idx], arr[target]] = [arr[target], arr[idx]];
        renderFilmstrip();
        syncMultiTimingUi();
        syncMeta();
      });
    });

    chip.querySelector("[data-fdel]")?.addEventListener("click", () => {
      const [removed] = state.multiFrames.splice(idx, 1);
      if (removed?.thumbUrl?.startsWith("blob:")) URL.revokeObjectURL(removed.thumbUrl);
      if (state.activeMultiIdx >= state.multiFrames.length) state.activeMultiIdx = 0;
      renderFilmstrip();
      syncMultiTimingUi();
      syncMeta();
    });
  });
}

function loadMultiSamples() {
  state.multiFrames.forEach((f) => { if (f.thumbUrl?.startsWith("blob:")) URL.revokeObjectURL(f.thumbUrl); });
  const baseDelay = clampDelaySec(state.frameDelay, 0.4);
  state.multiFrames = [0, 1, 2].map((i) => {
    const c = createSampleSticker(i);
    return { id: `sample-${i}`, canvas: c, thumbUrl: c.toDataURL("image/png"), delaySec: baseDelay };
  });
  state.activeMultiIdx = 0;
  lastMultiSwitch = performance.now();
  syncMultiTimingUi();
  renderFilmstrip();
  syncMeta();
}

function addMultiFiles(files) {
  const imgs = files.filter((f) => f && f.type && f.type.startsWith("image/"));
  if (!imgs.length) return;
  const slots = MAX_MULTI_FRAMES - state.multiFrames.length;
  const toLoad = imgs.slice(0, Math.max(0, slots));
  let loaded = 0;
  toLoad.forEach((file) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      state.multiFrames.push({
        id: `f-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        canvas: imgToCanvas(img, 720),
        thumbUrl: url,
        delaySec: clampDelaySec(state.frameDelay, 0.4),
      });
      loaded += 1;
      if (loaded === toLoad.length) {
        syncMultiTimingUi();
        renderFilmstrip();
        syncMeta();
        showToast(formatTpl("toastMultiAdded", { n: toLoad.length }));
      }
    };
    img.src = url;
  });
}

function seekVideoTo(video, sec) {
  return new Promise((resolve) => {
    const maxAllowed = Math.max(0, (video.duration || 0) - 0.015);
    const clamped = Math.max(0, Math.min(maxAllowed, sec));
    if (Math.abs(video.currentTime - clamped) < 0.002 && video.readyState >= 2) {
      resolve();
      return;
    }
    const onSeeked = () => {
      video.removeEventListener("seeked", onSeeked);
      resolve();
    };
    video.addEventListener("seeked", onSeeked, { once: true });
    video.currentTime = clamped;
    setTimeout(() => {
      video.removeEventListener("seeked", onSeeked);
      resolve();
    }, 800);
  });
}

function loadVideoFile(file) {
  if (!file || !file.type.startsWith("video/")) return;
  if (state.videoUrl) URL.revokeObjectURL(state.videoUrl);
  state.videoUrl = URL.createObjectURL(file);
  state.videoFileName = (file.name || "video").replace(/\.[^.]+$/, "") || "video";
  if (!state.videoEl) {
    state.videoEl = document.createElement("video");
    state.videoEl.muted = true;
    state.videoEl.playsInline = true;
    state.videoEl.preload = "auto";
  }
  const v = state.videoEl;
  state.videoReady = false;
  v.onloadedmetadata = async () => {
    state.videoReady = true;
    state.videoDuration = Math.max(0.2, Number(v.duration) || 2);
    state.videoWidth = v.videoWidth || 640;
    state.videoHeight = v.videoHeight || 360;
    state.vStart = 0;
    state.vDur = Math.min(3.0, state.videoDuration);
    state.frameTime = 0;
    state.frameIsLast = false;

    const startInp = $("inp-vstart");
    const durInp = $("inp-vdur");
    startInp.disabled = false;
    durInp.disabled = false;
    startInp.max = String(Math.max(0, Number((state.videoDuration - 0.2).toFixed(1))));
    startInp.value = "0";
    durInp.max = String(Math.min(10, Number(state.videoDuration.toFixed(1))));
    durInp.value = String(Number(state.vDur.toFixed(1)));
    $("val-vstart").textContent = "0.0s";
    $("val-vdur").textContent = `${state.vDur.toFixed(1)}s`;
    $("video-info-badge").textContent = formatTpl("videoSourceBadge", {
      w: state.videoWidth,
      h: state.videoHeight,
      sec: state.videoDuration.toFixed(1),
    });

    if (state.mode !== "video" && state.mode !== "frame") {
      setMode("video");
    }
    if (state.mode === "frame") {
      v.pause();
      state.playing = false;
      await seekVideoTo(v, 0);
      syncFrameExtractorUi();
      renderFrameExtractorPreview();
    } else {
      v.currentTime = 0;
      if (state.playing) v.play().catch(() => {});
    }
    syncMeta();
    showToast(t("toastVideoLoaded"));
  };
  v.src = state.videoUrl;
  v.load();
}

async function seekFrameExtractorTo(targetSec, isLast = false) {
  if (!state.videoReady || !state.videoEl) {
    showToast(t("toastNeedVideo"));
    return;
  }
  state.playing = false;
  state.videoEl.pause();
  if ($("btn-play-toggle")) {
    $("btn-play-toggle").classList.remove("is-active");
    $("btn-play-toggle").setAttribute("aria-pressed", "false");
    $("btn-play-toggle").textContent = t("playResume");
  }
  const resolved = isLast
    ? computeSafeLastFrameTime(state.videoDuration)
    : clampFrameTimestamp(targetSec, state.videoDuration);
  state.frameTime = resolved;
  state.frameIsLast = Boolean(isLast);
  await seekVideoTo(state.videoEl, resolved);
  syncFrameExtractorUi();
  renderFrameExtractorPreview();
  syncMeta();
  if (isLast) {
    showToast(formatTpl("toastLastFrameReady", { time: formatFrameTimecode(resolved) }));
  }
}

async function loadSampleHdVideo() {
  const sampleBtn = $("btn-video-sample");
  if (sampleBtn) sampleBtn.disabled = true;
  try {
    const W = 1280;
    const H = 720;
    const FPS = 30;
    const TOTAL = 60;
    const off = document.createElement("canvas");
    off.width = W;
    off.height = H;
    const g = off.getContext("2d");

    const drawSampleFrame = (idx) => {
      const fNum = idx + 1;
      const u = idx / (TOTAL - 1);
      const grad = g.createLinearGradient(0, 0, W, H);
      grad.addColorStop(0, "#0b1120");
      grad.addColorStop(0.55, "#172554");
      grad.addColorStop(1, "#1e1b4b");
      g.fillStyle = grad;
      g.fillRect(0, 0, W, H);

      // Moving golden & lime studio bokeh orbs so every frame has unique visual coordinates
      const orbX = 220 + u * 840;
      const orbY = 360 - Math.sin(u * Math.PI) * 140;
      const orbGrad = g.createRadialGradient(orbX, orbY, 16, orbX, orbY, 190);
      orbGrad.addColorStop(0, "#f4ffcc");
      orbGrad.addColorStop(0.35, "#d4ff3f");
      orbGrad.addColorStop(1, "rgba(212, 255, 63, 0)");
      g.fillStyle = orbGrad;
      g.beginPath();
      g.arc(orbX, orbY, 190, 0, Math.PI * 2);
      g.fill();

      // Studio viewfinder frame
      g.strokeStyle = "rgba(212, 255, 63, 0.55)";
      g.lineWidth = 4;
      g.strokeRect(64, 56, W - 128, H - 112);

      g.fillStyle = "#f8fafc";
      g.font = "800 54px 'JetBrains Mono', monospace";
      g.textAlign = "center";
      g.textBaseline = "middle";
      const label = fNum >= TOTAL - 1
        ? `FINAL FRAME ${String(fNum).padStart(2, "0")} / ${TOTAL} · I2V READY`
        : `STUDIO HD CLIP · FRAME ${String(fNum).padStart(2, "0")} / ${TOTAL}`;
      g.fillText(label, W / 2, H / 2 - 18);

      g.fillStyle = "#d4ff3f";
      g.font = "700 28px 'JetBrains Mono', monospace";
      g.fillText(`1280×720 NATIVE HD · ${(idx / FPS).toFixed(3)}s`, W / 2, H / 2 + 48);
      return off;
    };

    let videoBlob = null;
    let ext = "mp4";
    try {
      const { encodeTimedFramesToMp4 } = await import("/js/fast-mp4.js");
      const schedule = Array.from({ length: TOTAL }, (_, i) => ({ stepIndex: i, durationMs: Math.round(1000 / FPS) }));
      const encoded = await encodeTimedFramesToMp4({
        width: W,
        height: H,
        fps: FPS,
        bitrate: 6_000_000,
        bgColor: "#0b1120",
        schedule,
        renderStep: (stepIdx) => drawSampleFrame(stepIdx),
      });
      if (encoded?.blob) {
        videoBlob = encoded.blob;
        ext = "mp4";
      }
    } catch {}

    if (!videoBlob && typeof MediaRecorder !== "undefined" && typeof off.captureStream === "function") {
      const stream = off.captureStream(FPS);
      const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9") ? "video/webm;codecs=vp9" : "video/webm";
      const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 5_000_000 });
      const chunks = [];
      rec.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunks.push(e.data); };
      const stopped = new Promise((r) => { rec.onstop = r; });
      rec.start();
      for (let i = 0; i < TOTAL; i += 1) {
        drawSampleFrame(i);
        await new Promise((r) => setTimeout(r, 18));
      }
      rec.stop();
      await stopped;
      stream.getTracks().forEach((tr) => tr.stop());
      videoBlob = new Blob(chunks, { type: "video/webm" });
      ext = "webm";
    }

    if (videoBlob) {
      const sampleFile = new File([videoBlob], `studio-hd-sample-1280x720.${ext}`, {
        type: ext === "mp4" ? "video/mp4" : "video/webm",
      });
      loadVideoFile(sampleFile);
    }
  } finally {
    if (sampleBtn) sampleBtn.disabled = false;
  }
}

async function exportVideoFrame({ jumpToLast = false } = {}) {
  if (!state.videoReady || !state.videoEl) {
    showToast(t("toastNeedVideo"));
    return;
  }
  const btnCur = $("btn-export-frame");
  const btnLast = $("btn-export-last-frame");
  if (btnCur) btnCur.disabled = true;
  if (btnLast) btnLast.disabled = true;
  try {
    if (jumpToLast) {
      await seekFrameExtractorTo(0, true);
    } else {
      await seekVideoTo(state.videoEl, state.frameTime);
      renderFrameExtractorPreview();
    }
    const cap = await captureNativeVideoFrame(state.videoEl, { format: state.frameFormat, quality: 0.94 });
    const filename = buildExtractedFrameFilename({
      baseName: state.videoFileName,
      timeSec: state.frameTime,
      width: cap.width,
      height: cap.height,
      isLastFrame: jumpToLast || state.frameIsLast,
      format: cap.format,
    });
    state.lastCapturedFrameBlob = cap.blob;
    state.lastCapturedFrameName = filename;

    if (state.resultUrl) URL.revokeObjectURL(state.resultUrl);
    state.resultUrl = URL.createObjectURL(cap.blob);

    const vidEl = $("result-video-el");
    if (vidEl) {
      vidEl.pause();
      vidEl.removeAttribute("src");
      vidEl.hidden = true;
    }
    $("result-title").dataset.i18n = "resultFrameTitle";
    $("result-title").textContent = t("resultFrameTitle");
    $("result-gif-img").hidden = false;
    $("result-gif-img").src = state.resultUrl;
    if ($("result-send-upscale-btn")) $("result-send-upscale-btn").hidden = false;
    if ($("result-send-cutout-btn")) $("result-send-cutout-btn").hidden = false;

    const kb = (cap.byteLength / 1024).toFixed(1);
    $("result-meta").textContent = `${cap.width}×${cap.height}px (100% Native) · ${cap.format.toUpperCase()} · ${formatFrameTimecode(state.frameTime)} · ${kb} KB`;
    const dl = $("result-download-link");
    dl.href = state.resultUrl;
    dl.download = filename;
    $("result-card").hidden = false;
    dl.click();

    try {
      window.umami?.track?.("video_frame_extract", {
        format: cap.format,
        isLast: Boolean(jumpToLast || state.frameIsLast),
        width: cap.width,
        height: cap.height,
      });
    } catch {}

    const darkWarn = cap.isNearBlack ? t("toastDarkFrameWarn") : "";
    showToast(
      formatTpl("toastFrameSaved", {
        w: cap.width,
        h: cap.height,
        fmt: cap.format.toUpperCase(),
        kb,
      }) + darkWarn,
    );
  } catch (err) {
    console.error("[frame-extract-error]", err);
    showToast(t("toastVideoError"));
  } finally {
    if (btnCur) btnCur.disabled = false;
    if (btnLast) btnLast.disabled = false;
  }
}

async function sendCurrentFrameToStudio(targetMode = "upscale") {
  if (!state.videoReady || !state.videoEl) {
    showToast(t("toastNeedVideo"));
    return;
  }
  showToast(t("toastHandoffSending"));
  await seekVideoTo(state.videoEl, state.frameTime);
  const cap = await captureNativeVideoFrame(state.videoEl, { format: "png" });
  const filename = buildExtractedFrameFilename({
    baseName: state.videoFileName,
    timeSec: state.frameTime,
    width: cap.width,
    height: cap.height,
    isLastFrame: state.frameIsLast,
    format: "png",
  });
  if (window.self !== window.top && window.parent) {
    window.parent.postMessage(
      { type: "handoff-from-frame", blob: cap.blob, name: filename, targetMode },
      window.location.origin,
    );
    return;
  }
  await stashStudioHandoffBlob({
    blob: cap.blob,
    name: filename,
    targetMode,
  });
  const langPrefix = activeLang === "ko" ? "" : `/${activeLang}`;
  const dest = targetMode === "remove-bg" ? `${langPrefix}/remove-bg` : (langPrefix || "/");
  window.location.href = dest;
}

async function loadGifBuffer(arrayBuffer, name = "animated") {
  try {
    const decoded = await decodeAnimatedGifToCanvases(arrayBuffer, { maxFrames: 400, maxDim: 960 });
    state.gif2vidFrames = decoded.frames;
    state.gif2vidWidth = decoded.width;
    state.gif2vidHeight = decoded.height;
    state.gif2vidIdx = 0;
    state.gif2vidName = name.replace(/\.gif$/i, "") || "animated";
    lastGif2VidSwitch = performance.now();
    if (state.mode !== "gif2vid") setMode("gif2vid");
    syncGif2VidUi();
    syncMeta();
    const truncNote = decoded.truncated ? t("toastGifTrunc") : "";
    showToast(formatTpl("toastGifLoaded", { n: decoded.frames.length, w: decoded.width, h: decoded.height }) + truncNote);
  } catch (err) {
    console.error("[gif2vid-decode]", err);
    showToast(t("toastGifError"));
  }
}

async function loadGifFile(file) {
  if (!file) return;
  const buf = await file.arrayBuffer();
  await loadGifBuffer(buf, file.name || "animated.gif");
}

async function loadGif2VidSample() {
  // Build a real 6-frame animated GIF in memory and decode it through the same pipeline
  const W = 320;
  const H = 320;
  const off = document.createElement("canvas");
  off.width = W;
  off.height = H;
  const og = off.getContext("2d", { willReadFrequently: true });
  const samples = [0, 1, 2].map((i) => createSampleSticker(i));
  const gif = GIFEncoder();
  const sampleDelays = [500, 350, 250, 200, 150, 150];
  for (let i = 0; i < sampleDelays.length; i++) {
    og.fillStyle = "#111622";
    og.fillRect(0, 0, W, H);
    const img = samples[i % samples.length];
    const scale = (W * (0.68 + (i % 2) * 0.08)) / Math.max(img.width, img.height);
    const dw = img.width * scale;
    const dh = img.height * scale;
    og.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
    const rgba = og.getImageData(0, 0, W, H).data;
    const palette = quantize(rgba, 128);
    const index = applyPalette(rgba, palette);
    gif.writeFrame(index, W, H, { palette, delay: sampleDelays[i], repeat: 0 });
  }
  gif.finish();
  await loadGifBuffer(gif.bytes().buffer, "sample-gif");
}

async function exportGifToVideo() {
  if (!state.gif2vidFrames.length) {
    const needGifMsg = {
      ko: "먼저 변환할 움직이는 GIF 파일을 올려주세요",
      en: "Please upload an animated GIF file first",
      ja: "先に変換する動くGIFファイルを選択してください",
      zh: "请先上传需要转换的动态 GIF 文件",
    };
    showToast(needGifMsg[activeLang] || needGifMsg.en);
    return;
  }
  const picked = selectGif2VidMime(state.gif2vidFormat);
  if (!picked) {
    showToast(t("toastNoMediaRec"));
    return;
  }

  const btn = $("btn-export-gif2vid");
  const prog = $("progress-wrap");
  const fill = $("progress-fill");
  const lbl = $("progress-label");
  const pctEl = $("progress-pct");

  btn.disabled = true;
  prog.hidden = false;
  lbl.textContent = formatTpl("progGif2VidEncoding", { fmt: picked.ext.toUpperCase() });
  fill.style.width = "3%";
  pctEl.textContent = "3%";

  try {
    const { w: W, h: H } = getGif2VidOutputSize();
    const off = document.createElement("canvas");
    off.width = W;
    off.height = H;
    const og = off.getContext("2d");
    const loops = Math.max(1, state.gif2vidLoops);

    let blob = null;
    let finalExt = picked.ext;
    let fellBack = Boolean(picked.fellBack);

    if (picked.ext === "mp4") {
      try {
        const { encodeTimedFramesToMp4 } = await import("/js/fast-mp4.js");
        const schedule = [];
        for (let l = 0; l < loops; l += 1) {
          for (let i = 0; i < state.gif2vidFrames.length; i += 1) {
            const f = state.gif2vidFrames[i];
            schedule.push({
              stepIndex: i,
              durationMs: Math.max(20, Math.round((f.delayMs || 100) / state.gif2vidSpeed)),
            });
          }
        }
        const fast = await encodeTimedFramesToMp4({
          width: W,
          height: H,
          fps: 30,
          bitrate: 6_000_000,
          bgColor: state.bgMode === "transparent" ? "#0e1117" : state.bgMode,
          schedule,
          renderStep: (stepIdx) => {
            renderGif2VidFrame(og, W, H, stepIdx);
            return off;
          },
          onProgress: (pct) => {
            fill.style.width = `${pct}%`;
            pctEl.textContent = `${pct}%`;
          },
        });
        if (fast?.blob) {
          blob = fast.blob;
          finalExt = "mp4";
          fellBack = false;
        }
      } catch {}
    }

    if (!blob) {
      if (typeof MediaRecorder === "undefined" || typeof off.captureStream !== "function") {
        showToast(t("toastNoMediaRec"));
        return;
      }
      const fallbackPicked = picked.useWebCodecs
        ? (() => {
            const mp4Mimes = ["video/mp4;codecs=avc1.42E01E", "video/mp4;codecs=avc1", "video/mp4"];
            for (const m of mp4Mimes) {
              if (MediaRecorder.isTypeSupported(m)) return { mime: m, ext: "mp4", fellBack: false };
            }
            const webmMimes = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
            for (const m of webmMimes) {
              if (MediaRecorder.isTypeSupported(m)) return { mime: m, ext: "webm", fellBack: true };
            }
            return { mime: "", ext: "webm", fellBack: true };
          })()
        : picked;

      finalExt = fallbackPicked.ext;
      fellBack = Boolean(fallbackPicked.fellBack);
      const stream = off.captureStream(30);
      const recOpts = { videoBitsPerSecond: 5_000_000 };
      if (fallbackPicked.mime) recOpts.mimeType = fallbackPicked.mime;
      const rec = new MediaRecorder(stream, recOpts);
      const chunks = [];
      rec.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunks.push(e.data); };
      const stopped = new Promise((resolve) => { rec.onstop = resolve; });

      renderGif2VidFrame(og, W, H, 0);
      rec.start(100);

      const totalFrames = state.gif2vidFrames.length * loops;
      let doneCount = 0;

      for (let l = 0; l < loops; l++) {
        for (let i = 0; i < state.gif2vidFrames.length; i++) {
          const f = state.gif2vidFrames[i];
          const targetMs = Math.max(20, Math.round((f.delayMs || 100) / state.gif2vidSpeed));
          const frameStart = performance.now();
          renderGif2VidFrame(og, W, H, i);
          while (true) {
            const remaining = targetMs - (performance.now() - frameStart);
            if (remaining <= 0) break;
            await new Promise((r) => setTimeout(r, Math.min(25, remaining)));
            renderGif2VidFrame(og, W, H, i);
          }
          doneCount += 1;
          const pct = Math.min(99, Math.round((doneCount / totalFrames) * 100));
          fill.style.width = `${pct}%`;
          pctEl.textContent = `${pct}%`;
        }
      }

      rec.stop();
      await stopped;
      stream.getTracks().forEach((tr) => tr.stop());

      const blobType = fallbackPicked.mime || (finalExt === "mp4" ? "video/mp4" : "video/webm");
      blob = new Blob(chunks, { type: blobType });
    }

    if (state.resultUrl) URL.revokeObjectURL(state.resultUrl);
    state.resultUrl = URL.createObjectURL(blob);

    const kb = (blob.size / 1024).toFixed(1);
    const totalSec = ((getGif2VidTotalMs() / 1000) * loops).toFixed(2);
    const filename = `zerowork-${state.gif2vidName || "gif"}-${W}x${H}.${finalExt}`;

    $("result-title").dataset.i18n = "resultVideoTitle";
    $("result-title").textContent = t("resultVideoTitle");
    $("result-gif-img").hidden = true;
    const vidEl = $("result-video-el");
    if (vidEl) {
      vidEl.hidden = false;
      vidEl.src = state.resultUrl;
      vidEl.play().catch(() => {});
    }
    $("result-meta").textContent = `${W}×${H}px · ${finalExt.toUpperCase()} · ${totalSec}s (${loops}×) · ${kb} KB`;
    const dl = $("result-download-link");
    dl.href = state.resultUrl;
    dl.download = filename;
    $("result-card").hidden = false;
    fill.style.width = "100%";
    pctEl.textContent = "100%";
    dl.click();

    try {
      window.umami?.track?.("gif_to_video_export", {
        format: finalExt,
        loops,
        frames: state.gif2vidFrames.length,
        size: W,
      });
    } catch {}

    const fbNote = fellBack ? t("toastVideoFallback") : "";
    showToast(formatTpl("toastVideoSaved", { fmt: finalExt.toUpperCase(), kb }) + fbNote);
  } catch (err) {
    console.error("[gif2vid-export]", err);
    showToast(t("toastVideoError"));
  } finally {
    btn.disabled = false;
    prog.hidden = true;
  }
}

// Export animated GIF via gifenc (Single Motion, Multi-Photo, and Video-to-GIF!)
async function exportGif() {
  if (state.mode === "multi" && state.multiFrames.length < 2) {
    showToast(t("toastNeedMulti"));
    return;
  }
  if (state.mode === "video" && (!state.videoReady || !state.videoEl)) {
    showToast(t("toastNeedVideo"));
    return;
  }
  const btn = $("btn-export-gif");
  const prog = $("progress-wrap");
  const fill = $("progress-fill");
  const lbl = $("progress-label");
  const pctEl = $("progress-pct");

  btn.disabled = true;
  prog.hidden = false;
  lbl.textContent = state.mode === "video" ? t("progVideoGifEncoding") : t("progGifEncoding");
  fill.style.width = "4%";
  pctEl.textContent = "4%";

  try {
    const isVideo = state.mode === "video";
    const isMulti = state.mode === "multi";
    const W = state.size;
    const H = isVideo
      ? Math.max(16, Math.round(W * (state.videoHeight / state.videoWidth)))
      : state.size;
    const frameCount = isVideo
      ? Math.max(4, Math.round(state.vDur * state.fps))
      : isMulti
      ? state.multiFrames.length
      : Math.max(8, Math.round(state.duration * state.fps));
    // GIF stores hundredths of a second. Round cumulative timestamps to avoid drift.
    const frameTick = (i) => Math.round(i * 100 / state.fps);
    const isTransparent = !isVideo && state.bgMode === "transparent";
    const paletteMax = isTransparent ? Math.min(255, state.maxColors) : state.maxColors;

    const off = document.createElement("canvas");
    off.width = W; off.height = H;
    const og = off.getContext("2d", { willReadFrequently: true });
    const gif = GIFEncoder();

    const wasPlaying = state.playing;
    if (isVideo) {
      state.playing = false;
      state.videoEl.pause();
    }

    for (let i = 0; i < frameCount; i++) {
      const frameDelayMs = isMulti
        ? Math.max(50, Math.round(getFrameDelaySec(i) * 1000))
        : (frameTick(i + 1) - frameTick(i)) * 10;

      if (isVideo) {
        const tSec = state.vStart + (i / frameCount) * state.vDur;
        await seekVideoTo(state.videoEl, tSec);
        og.drawImage(state.videoEl, 0, 0, W, H);
        drawCaption(og, W, H, null);
      } else if (isMulti) {
        renderMultiFrame(og, W, H, i);
      } else {
        renderSingleFrame(og, W, H, i / frameCount);
      }
      const rgba = og.getImageData(0, 0, W, H).data;

      if (isTransparent) {
        const palette = quantize(rgba, paletteMax, { format: "rgba4444", oneBitAlpha: true });
        let transparentIndex = palette.findIndex((c) => c[3] === 0);
        if (transparentIndex < 0) {
          palette.push([0, 0, 0, 0]);
          transparentIndex = palette.length - 1;
        }
        const index = applyPalette(rgba, palette, "rgba4444");
        for (let p = 0; p < W * H; p++) {
          if (rgba[p * 4 + 3] < 128) index[p] = transparentIndex;
        }
        gif.writeFrame(index, W, H, {
          palette,
          delay: frameDelayMs,
          transparent: true,
          transparentIndex,
          dispose: 2,
          repeat: 0,
        });
      } else {
        const palette = quantize(rgba, paletteMax);
        const index = applyPalette(rgba, palette);
        gif.writeFrame(index, W, H, { palette, delay: frameDelayMs, repeat: 0 });
      }

      const pct = Math.round(((i + 1) / frameCount) * 100);
      fill.style.width = `${pct}%`;
      pctEl.textContent = `${pct}%`;
      if (i % 3 === 0) await new Promise((r) => setTimeout(r, 0));
    }

    if (isVideo && wasPlaying) {
      state.playing = true;
      state.videoEl.currentTime = state.vStart;
      state.videoEl.play().catch(() => {});
    }

    gif.finish();
    const blob = new Blob([gif.bytes()], { type: "image/gif" });
    if (state.resultUrl) URL.revokeObjectURL(state.resultUrl);
    state.resultUrl = URL.createObjectURL(blob);

    const kb = (blob.size / 1024).toFixed(1);
    const filename = isVideo
      ? `zerowork-video-${W}px.gif`
      : isMulti
      ? `zerowork-slideshow-${frameCount}f-${W}px.gif`
      : `zerowork-${state.presetId}-${W}px.gif`;
    $("result-title").dataset.i18n = "resultTitle";
    $("result-title").textContent = t("resultTitle");
    const vidEl = $("result-video-el");
    if (vidEl) {
      vidEl.pause();
      vidEl.removeAttribute("src");
      vidEl.hidden = true;
    }
    $("result-gif-img").hidden = false;
    $("result-gif-img").src = state.resultUrl;
    const multiNote = isMulti ? ` · ${getMultiSummaryText()}` : "";
    const metaLabels = {
      ko: [`${frameCount}프레임`, `${state.maxColors}색`, isTransparent ? "투명 배경" : "배경 포함"],
      en: [`${frameCount}f`, `${state.maxColors}c`, isTransparent ? "Transparent" : "Solid/Video"],
      ja: [`${frameCount}フレーム`, `${state.maxColors}色`, isTransparent ? "透過背景" : "背景あり"],
      zh: [`${frameCount}帧`, `${state.maxColors}色`, isTransparent ? "透明背景" : "含背景"],
    }[activeLang] || [`${frameCount}f`, `${state.maxColors}c`, isTransparent ? "Transparent" : "Solid"];
    $("result-meta").textContent = `${W}×${H}px · ${metaLabels[0]}${multiNote} · ${metaLabels[1]} · ${kb} KB · ${metaLabels[2]}`;
    const dl = $("result-download-link");
    dl.href = state.resultUrl;
    dl.download = filename;
    $("result-card").hidden = false;
    dl.click();
    try {
      window.umami?.track?.("motion_gif_export", {
        mode: state.mode,
        preset: state.mode === "single" ? state.presetId : state.mode,
        size: W,
        colors: state.maxColors,
        frames: frameCount,
      });
    } catch {}
    showToast(formatTpl("toastGifSaved", { kb }));
  } catch (err) {
    console.error("[motion-gif-export]", err);
    showToast(t("toastGifSaveErr"));
  } finally {
    btn.disabled = false;
    prog.hidden = true;
  }
}

async function exportWebm() {
  if (typeof MediaRecorder === "undefined") {
    showToast(t("toastNoMediaRec"));
    return;
  }
  const btn = $("btn-export-webm");
  btn.disabled = true;
  const prevBg = state.bgMode;
  let stream = null;
  try {
    const off = document.createElement("canvas");
    off.width = state.size; off.height = state.size;
    const og = off.getContext("2d");
    stream = off.captureStream(30);
    const mimeCandidates = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"];
    const mime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m));
    if (!mime) {
      showToast(t("toastNoMediaRec"));
      return;
    }
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4_000_000 });
    const chunks = [];
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    const done = new Promise((resolve) => { rec.onstop = resolve; });
    rec.start();

    if (state.bgMode === "transparent") state.bgMode = "#0e1117";

    if (state.mode === "multi" && state.multiFrames.length >= 2) {
      for (let f = 0; f < state.multiFrames.length; f++) {
        const stepsPerFrame = Math.max(2, Math.round(getFrameDelaySec(f) * 30));
        for (let s = 0; s < stepsPerFrame; s++) {
          renderMultiFrame(og, off.width, off.height, f);
          await new Promise((r) => setTimeout(r, 1000 / 30));
        }
      }
    } else {
      const totalFrames = Math.round(state.duration * 30);
      for (let i = 0; i < totalFrames; i++) {
        renderSingleFrame(og, off.width, off.height, i / totalFrames);
        await new Promise((r) => setTimeout(r, 1000 / 30));
      }
    }

    rec.stop();
    await done;

    const ext = mime.includes("mp4") ? "mp4" : "webm";
    const blob = new Blob(chunks, { type: mime.split(";")[0] });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `zerowork-${state.mode === "multi" ? "slideshow" : state.presetId}-${state.size}px.${ext}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    try {
      window.umami?.track?.("motion_webm_export", {
        mode: state.mode,
        preset: state.mode === "single" ? state.presetId : state.mode,
        size: state.size,
      });
    } catch {}
    showToast(formatTpl("toastWebmSaved", { kb: (blob.size / 1024).toFixed(0) }));
  } catch (err) {
    console.error("[motion-gif-webm]", err);
    showToast(t("toastNoMediaRec"));
  } finally {
    state.bgMode = prevBg;
    stream?.getTracks().forEach((tr) => tr.stop());
    btn.disabled = false;
  }
}

function handleIncomingFiles(fileList) {
  const all = Array.from(fileList || []).filter(Boolean);
  const videoFile = all.find((f) => f.type && f.type.startsWith("video/"));
  if (videoFile) {
    loadVideoFile(videoFile);
    return;
  }
  const gifFile = all.find((f) => f.type === "image/gif" || /\.gif$/i.test(f.name || ""));
  if (gifFile && (all.length === 1 || state.mode === "gif2vid")) {
    loadGifFile(gifFile);
    return;
  }
  const files = all.filter((f) => f.type && f.type.startsWith("image/"));
  if (!files.length) return;
  if (files.length >= 2 || state.mode === "multi") {
    if (state.mode !== "multi") {
      state.multiFrames = [];
      setMode("multi");
    }
    addMultiFiles(files);
    return;
  }
  if (state.mode === "video") setMode("single");
  const url = URL.createObjectURL(files[0]);
  const img = new Image();
  img.onload = () => {
    setSingleImage(img);
    URL.revokeObjectURL(url);
    const loadedMsg = {
      ko: "이미지 적용 완료! 모션과 모양 크롭을 골라보세요",
      en: "Image loaded! Choose a motion preset and shape crop",
      ja: "画像を適用しました！モーションと切り抜き形状を選んでください",
      zh: "图片已加载！请选择动效预设与裁剪形状",
    };
    showToast(loadedMsg[activeLang] || loadedMsg.en);
  };
  img.onerror = () => {
    URL.revokeObjectURL(url);
  };
  img.src = url;
}

// Check handoff from Upscaler / Background Remover
function checkSessionHandoff() {
  try {
    const raw = sessionStorage.getItem("zws.motionGifHandoff");
    if (!raw) return false;
    sessionStorage.removeItem("zws.motionGifHandoff");
    const parsed = JSON.parse(raw);
    if (!parsed?.dataUrl) return false;
    const img = new Image();
    img.onload = () => {
      setSingleImage(img);
      showToast(t("toastHandoffLoaded"));
    };
    img.src = parsed.dataUrl;
    return true;
  } catch {
    return false;
  }
}

// Event bindings
document.querySelectorAll("[data-gif-mode]").forEach((btn) => {
  btn.addEventListener("click", () => setMode(btn.dataset.gifMode));
});

$("btn-upload").addEventListener("click", () => $("file-input").click());
$("btn-upload-video").addEventListener("click", () => $("video-file-input").click());
$("btn-video-sample")?.addEventListener("click", () => loadSampleHdVideo());
$("btn-upload-gif")?.addEventListener("click", () => $("gif-file-input")?.click());
$("btn-gif2vid-sample")?.addEventListener("click", () => loadGif2VidSample());
$("gif-file-input")?.addEventListener("change", (e) => {
  const f = e.target.files?.[0];
  if (f) loadGifFile(f);
  e.target.value = "";
});
$("gif2vid-format-pills")?.querySelectorAll("[data-vformat]").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.gif2vidFormat = btn.dataset.vformat;
    syncGif2VidUi();
    syncMeta();
  });
});
$("gif2vid-loop-pills")?.querySelectorAll("[data-vloop]").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.gif2vidLoops = Number(btn.dataset.vloop) || 2;
    syncGif2VidUi();
    syncMeta();
  });
});
$("inp-gif2vid-speed")?.addEventListener("input", (e) => {
  state.gif2vidSpeed = Math.max(0.5, Math.min(2.0, Number(e.target.value) || 1.0));
  syncGif2VidUi();
  syncMeta();
});
$("video-file-input").addEventListener("change", (e) => {
  loadVideoFile(e.target.files?.[0]);
  e.target.value = "";
});
const secSuffix = () => (activeLang === "ko" ? "초" : activeLang === "ja" || activeLang === "zh" ? "秒" : "s");
$("inp-vstart").addEventListener("input", (e) => {
  state.vStart = Number(e.target.value);
  const maxDur = Math.max(0.5, Math.min(10, state.videoDuration - state.vStart));
  if (state.vDur > maxDur) {
    state.vDur = maxDur;
    $("inp-vdur").value = String(Number(state.vDur.toFixed(1)));
    $("val-vdur").textContent = `${state.vDur.toFixed(1)}${secSuffix()}`;
  }
  $("val-vstart").textContent = `${state.vStart.toFixed(1)}${secSuffix()}`;
  if (state.videoEl) state.videoEl.currentTime = state.vStart;
  syncMeta();
});
$("inp-vdur").addEventListener("input", (e) => {
  state.vDur = Math.min(Number(e.target.value), Math.max(0.5, state.videoDuration - state.vStart));
  $("val-vdur").textContent = `${state.vDur.toFixed(1)}${secSuffix()}`;
  syncMeta();
});
$("btn-multi-add").addEventListener("click", () => $("file-input").click());
$("btn-multi-sample").addEventListener("click", loadMultiSamples);
$("btn-multi-clear").addEventListener("click", () => {
  state.multiFrames.forEach((f) => { if (f.thumbUrl?.startsWith("blob:")) URL.revokeObjectURL(f.thumbUrl); });
  state.multiFrames = [];
  syncMultiTimingUi();
  renderFilmstrip();
  syncMeta();
});
$("file-input").addEventListener("change", (e) => {
  handleIncomingFiles(e.target.files);
  e.target.value = "";
});
window.addEventListener("paste", (e) => {
  const files = [...(e.clipboardData?.items || [])]
    .filter((it) => it.type.startsWith("image/"))
    .map((it) => it.getAsFile())
    .filter(Boolean);
  if (files.length) handleIncomingFiles(files);
});

const stageEl = $("canvas-stage");
const dropOverlay = $("stage-drop-overlay");
stageEl.addEventListener("dragover", (e) => { e.preventDefault(); dropOverlay.hidden = false; });
stageEl.addEventListener("dragleave", () => { dropOverlay.hidden = true; });
stageEl.addEventListener("drop", (e) => {
  e.preventDefault();
  dropOverlay.hidden = true;
  handleIncomingFiles(e.dataTransfer?.files);
});

$("btn-play-toggle").addEventListener("click", (e) => {
  state.playing = !state.playing;
  e.currentTarget.classList.toggle("is-active", state.playing);
  e.currentTarget.setAttribute("aria-pressed", String(state.playing));
  e.currentTarget.textContent = state.playing ? t("playPause") : t("playResume");
  if ((state.mode === "video" || state.mode === "frame") && state.videoEl && state.videoReady) {
    if (state.playing) state.videoEl.play().catch(() => {});
    else {
      state.videoEl.pause();
      if (state.mode === "frame") {
        state.frameTime = clampFrameTimestamp(state.videoEl.currentTime, state.videoDuration);
        syncFrameExtractorUi();
        renderFrameExtractorPreview();
        syncMeta();
      }
    }
  }
});

$("btn-sample-swap").addEventListener("click", () => {
  state.sampleIdx = (state.sampleIdx + 1) % 3;
  state.rawCanvas = createSampleSticker(state.sampleIdx);
  rebuildSpriteCaches();
});

$("shape-pills").querySelectorAll("[data-shape]").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.shape = btn.dataset.shape;
    $("shape-pills").querySelectorAll("[data-shape]").forEach((b) => b.classList.toggle("is-active", b === btn));
    rebuildSpriteCaches();
  });
});

$("inp-duration").addEventListener("input", (e) => {
  state.duration = Number(e.target.value);
  $("val-duration").textContent = `${state.duration.toFixed(1)}${secSuffix()}`;
});
$("inp-intensity").addEventListener("input", (e) => {
  state.intensity = Number(e.target.value) / 100;
  $("val-intensity").textContent = `${e.target.value}%`;
});
$("inp-scale").addEventListener("input", (e) => {
  state.scaleRatio = Number(e.target.value) / 100;
  $("val-scale").textContent = `${e.target.value}%`;
});
$("btn-sticker-outline").addEventListener("click", (e) => {
  state.outlineOn = !state.outlineOn;
  e.currentTarget.classList.toggle("is-active", state.outlineOn);
  e.currentTarget.setAttribute("aria-pressed", String(state.outlineOn));
  rebuildSpriteCaches();
});
$("inp-outline-size").addEventListener("input", (e) => {
  state.outlinePx = Number(e.target.value);
  $("val-outline").textContent = `${state.outlinePx}px`;
  rebuildSpriteCaches();
});

$("inp-frame-delay").addEventListener("input", (e) => {
  state.frameDelay = clampDelaySec(e.target.value, 0.4);
  state.multiFrames.forEach((f) => { f.delaySec = state.frameDelay; });
  syncMultiTimingUi();
  renderFilmstrip();
  syncMeta();
  lastMultiSwitch = performance.now();
});
$("fit-pills").querySelectorAll("[data-fit]").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.multiFit = btn.dataset.fit;
    $("fit-pills").querySelectorAll("[data-fit]").forEach((b) => b.classList.toggle("is-active", b === btn));
  });
});

$("bg-pills").querySelectorAll("[data-bg]").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.bgMode = btn.dataset.bg;
    $("bg-pills").querySelectorAll(".pill").forEach((b) => b.classList.toggle("is-active", b === btn));
    syncMeta();
  });
});
$("inp-bg-color").addEventListener("input", (e) => {
  state.bgMode = e.target.value;
  $("bg-pills").querySelectorAll(".pill").forEach((b) => b.classList.remove("is-active"));
  e.target.closest(".pill")?.classList.add("is-active");
  syncMeta();
});

$("inp-caption").addEventListener("input", (e) => { state.caption = e.target.value; });
$("sel-caption-pos").addEventListener("change", (e) => { state.captionPos = e.target.value; });
$("caption-colors").querySelectorAll("[data-cap-color]").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.captionColor = btn.dataset.capColor;
    $("caption-colors").querySelectorAll("[data-cap-color]").forEach((b) => b.classList.toggle("is-active", b === btn));
  });
});
$("inp-caption-size").addEventListener("input", (e) => { state.captionSize = Number(e.target.value) / 100; });
$("btn-caption-sync").addEventListener("click", (e) => {
  state.captionSync = !state.captionSync;
  e.currentTarget.classList.toggle("is-active", state.captionSync);
  e.currentTarget.setAttribute("aria-pressed", String(state.captionSync));
});

$("sel-size").addEventListener("change", (e) => { state.size = Number(e.target.value); syncMeta(); });
$("sel-fps").addEventListener("change", (e) => { state.fps = Number(e.target.value); syncMeta(); });
$("sel-colors").addEventListener("change", (e) => { state.maxColors = Number(e.target.value); syncMeta(); });

$("btn-export-gif").addEventListener("click", exportGif);
$("btn-export-webm").addEventListener("click", exportWebm);
$("btn-export-gif2vid")?.addEventListener("click", exportGifToVideo);
$("btn-export-frame")?.addEventListener("click", () => exportVideoFrame({ jumpToLast: false }));
$("btn-export-last-frame")?.addEventListener("click", () => exportVideoFrame({ jumpToLast: true }));
$("btn-frame-first")?.addEventListener("click", () => seekFrameExtractorTo(0, false));
$("btn-frame-last")?.addEventListener("click", () => seekFrameExtractorTo(0, true));
$("btn-frame-prev")?.addEventListener("click", () =>
  seekFrameExtractorTo(stepFrameTimestamp(state.frameTime, -1, state.videoDuration), false),
);
$("btn-frame-next")?.addEventListener("click", () =>
  seekFrameExtractorTo(stepFrameTimestamp(state.frameTime, 1, state.videoDuration), false),
);
$("inp-frame-time")?.addEventListener("input", (e) => {
  seekFrameExtractorTo(Number(e.target.value), false);
});
$("frame-format-pills")?.querySelectorAll("[data-fformat]").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.frameFormat = normalizeFrameFormat(btn.dataset.fformat);
    syncFrameExtractorUi();
    syncMeta();
  });
});
$("btn-frame-to-upscale")?.addEventListener("click", () => sendCurrentFrameToStudio("upscale"));
$("btn-frame-to-cutout")?.addEventListener("click", () => sendCurrentFrameToStudio("remove-bg"));
$("result-send-upscale-btn")?.addEventListener("click", () => sendCurrentFrameToStudio("upscale"));
$("result-send-cutout-btn")?.addEventListener("click", () => sendCurrentFrameToStudio("remove-bg"));
$("result-close-btn").addEventListener("click", () => { $("result-card").hidden = true; });

$("lang-pills")?.querySelectorAll("[data-lang]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const nextLang = btn.dataset.lang;
    applyLanguage(nextLang);
    if (SEO_SLUG && SUPPORTED_LANGS.includes(nextLang)) {
      const targetPath = nextLang === "ko" ? `/${SEO_SLUG}` : `/${nextLang}/${SEO_SLUG}`;
      try { history.replaceState(null, "", targetPath); } catch {}
    }
  });
});

$("theme-toggle-btn").addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem("ai-photo-upscale.theme", next); } catch {}
  $("theme-toggle-btn").textContent = next === "light" ? t("themeDark") : t("themeLight");
});

window.addEventListener("storage", (e) => {
  if (e.key === "ai-photo-upscale.theme" && (e.newValue === "light" || e.newValue === "dark")) {
    document.documentElement.dataset.theme = e.newValue;
    if ($("theme-toggle-btn")) $("theme-toggle-btn").textContent = e.newValue === "light" ? t("themeDark") : t("themeLight");
  }
});

let embedHidden = false;
let lastFramePreviewKey = "";

window.addEventListener("message", (e) => {
  if (e.origin !== window.location.origin) return;
  if ((e.data?.type === "set-theme" || e.data?.type === "theme") && (e.data.theme === "light" || e.data.theme === "dark")) {
    document.documentElement.dataset.theme = e.data.theme;
    if ($("theme-toggle-btn")) $("theme-toggle-btn").textContent = e.data.theme === "light" ? t("themeDark") : t("themeLight");
  }
  if (e.data?.type === "zws-visibility") {
    embedHidden = e.data.active === false;
    if (!embedHidden) lastFramePreviewKey = "";
  }
  if (e.data?.type === "set-motion-mode" && ["single", "multi", "video", "gif2vid", "frame"].includes(e.data.mode)) {
    if (state.mode !== e.data.mode) setMode(e.data.mode);
  }
  if (e.data?.type === "load-motion-image" && e.data.dataUrl) {
    const img = new Image();
    img.onload = () => {
      if (state.mode !== "single") setMode("single");
      setSingleImage(img);
      showToast(t("toastHandoffLoaded"));
    };
    img.src = e.data.dataUrl;
  }
});

if (window.self !== window.top && typeof ResizeObserver !== "undefined") {
  const targetEl = document.querySelector("main.studio-main") || document.body;
  let lastSentHeight = 0;
  const postEmbedHeight = () => {
    const rectH = Math.ceil(targetEl.getBoundingClientRect().height);
    const h = Math.min(12000, Math.max(760, rectH));
    if (Math.abs(h - lastSentHeight) < 4) return;
    lastSentHeight = h;
    window.parent?.postMessage({ type: "motion-gif-height", height: h }, window.location.origin);
  };
  new ResizeObserver(postEmbedHeight).observe(targetEl);
  window.addEventListener("load", postEmbedHeight, { once: true });
}

// Boot
let startTs = performance.now();
let lastMultiSwitch = performance.now();
let lastGif2VidSwitch = performance.now();
const hasHandoff = checkSessionHandoff();
if (!hasHandoff) {
  state.rawCanvas = createSampleSticker(0);
  rebuildSpriteCaches();
}
applyLanguage(activeLang);
if (!hasHandoff && ["multi", "video", "gif2vid", "frame"].includes(INITIAL_MODE_ATTR)) {
  setMode(INITIAL_MODE_ATTR);
}
window.addEventListener("pagehide", () => {
  if (state.resultUrl) URL.revokeObjectURL(state.resultUrl);
  if (state.videoUrl) URL.revokeObjectURL(state.videoUrl);
  for (const f of state.multiFrames || []) {
    if (f?.thumbUrl) URL.revokeObjectURL(f.thumbUrl);
  }
});

function tick(now) {
  if (document.hidden || embedHidden) {
    requestAnimationFrame(tick);
    return;
  }
  if (state.mode === "frame" && !state.playing) {
    const key = `${state.videoReady}:${state.frameTime.toFixed(3)}:${state.frameIsLast}:${state.videoWidth}x${state.videoHeight}`;
    if (key !== lastFramePreviewKey) {
      lastFramePreviewKey = key;
      renderFrameExtractorPreview();
    }
    requestAnimationFrame(tick);
    return;
  }
  if (state.playing) {
    if (state.mode === "frame") {
      if (state.videoReady && state.videoEl && state.videoEl.readyState >= 2) {
        state.frameTime = clampFrameTimestamp(state.videoEl.currentTime, state.videoDuration);
        state.frameIsLast = false;
        syncFrameExtractorUi();
        syncMeta();
      }
      renderFrameExtractorPreview();
    } else if (state.mode === "gif2vid") {
      if (state.gif2vidFrames.length > 0) {
        if (state.gif2vidIdx >= state.gif2vidFrames.length) state.gif2vidIdx = 0;
        const cur = state.gif2vidFrames[state.gif2vidIdx];
        const curDelayMs = Math.max(20, Math.round((cur?.delayMs || 100) / state.gif2vidSpeed));
        if (now - lastGif2VidSwitch >= curDelayMs) {
          lastGif2VidSwitch = now;
          state.gif2vidIdx = (state.gif2vidIdx + 1) % state.gif2vidFrames.length;
        }
        renderGif2VidFrame(ctx, canvas.width, canvas.height, state.gif2vidIdx);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    } else if (state.mode === "video") {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#0e1117";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      if (state.videoReady && state.videoEl && state.videoEl.readyState >= 2) {
        const v = state.videoEl;
        if (v.currentTime < state.vStart || v.currentTime >= state.vStart + state.vDur) {
          v.currentTime = state.vStart;
        }
        const scale = Math.min(canvas.width / state.videoWidth, canvas.height / state.videoHeight);
        const dw = state.videoWidth * scale;
        const dh = state.videoHeight * scale;
        ctx.drawImage(v, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);
        drawCaption(ctx, canvas.width, canvas.height, null);
      } else {
        ctx.fillStyle = "#94a3b8";
        ctx.font = "700 20px Pretendard, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(t("videoCanvasPrompt"), canvas.width / 2, canvas.height / 2);
      }
    } else if (state.mode === "multi") {
      if (state.multiFrames.length > 0) {
        if (state.activeMultiIdx >= state.multiFrames.length) state.activeMultiIdx = 0;
        const curDelayMs = Math.max(50, Math.round(getFrameDelaySec(state.activeMultiIdx) * 1000));
        if (now - lastMultiSwitch >= curDelayMs) {
          lastMultiSwitch = now;
          state.activeMultiIdx = (state.activeMultiIdx + 1) % state.multiFrames.length;
          document.querySelectorAll(".frame-chip").forEach((c, idx) => {
            c.classList.toggle("is-current", idx === state.activeMultiIdx);
          });
        }
        renderMultiFrame(ctx, canvas.width, canvas.height, state.activeMultiIdx);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    } else {
      const elapsedSec = (now - startTs) / 1000;
      const u = (elapsedSec % state.duration) / state.duration;
      renderSingleFrame(ctx, canvas.width, canvas.height, u);
    }
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
