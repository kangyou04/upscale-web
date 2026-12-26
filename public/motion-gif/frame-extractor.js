/**
 * Zero Work Studio — Native-Resolution Video Frame & Last-Frame Extractor Engine.
 * Zero-dependency ES module compatible with both modern browsers and Node 20+ unit tests.
 *
 * Provides:
 * - Pre-EOF safe last-frame timestamp calculation (prevents blank EOF packets for AI I2V chaining)
 * - Sub-millisecond (0.001s) clamping, frame-by-frame stepping, and MM:SS.mmm timecode formatting
 * - Sanitized descriptive filenames for extracted frames & I2V last-frames
 * - 1:1 native-resolution offscreen canvas frame capture (PNG lossless / WebP / JPG) with 8×8 interior luminance black-frame detection
 * - Lossless IndexedDB Blob handoff to Main Studio (4x Upscale / Remove BG / Compress) with sessionStorage dataURL fallback & 5-minute TTL
 */

export const DEFAULT_VIDEO_FPS = 30;
export const FRAME_EXPORT_FORMATS = ["png", "webp", "jpg"];

const DB_NAME = "zws-handoff-v1";
const STORE_NAME = "payloads";
const HANDOFF_RECORD_KEY = "main-studio";
const SESSION_FALLBACK_KEY = "zws.mainStudioHandoff";
const HANDOFF_MAX_AGE_MS = 5 * 60 * 1000;

/**
 * Normalizes a format identifier or MIME hint to "png" | "webp" | "jpg".
 * Defaults to lossless "png" for maximum AI I2V chaining & upscaling fidelity.
 * @param {string} fmt
 * @returns {"png" | "webp" | "jpg"}
 */
export function normalizeFrameFormat(fmt) {
  const s = String(fmt ?? "").trim().toLowerCase();
  if (s === "webp" || s === "image/webp") return "webp";
  if (s === "jpg" || s === "jpeg" || s === "image/jpeg" || s === "image/jpg") return "jpg";
  return "png";
}

/**
 * Maps a frame format or MIME hint to its canonical browser encoding MIME string.
 * @param {string} fmt
 * @returns {"image/png" | "image/webp" | "image/jpeg"}
 */
export function frameFormatToMime(fmt) {
  const norm = normalizeFrameFormat(fmt);
  if (norm === "webp") return "image/webp";
  if (norm === "jpg") return "image/jpeg";
  return "image/png";
}

/**
 * Computes a safe pre-EOF timestamp for the final visible frame of an HTML5 video.
 * Seeking directly to literal `video.duration` often lands on an EOF blank packet or stale decoder state.
 * @param {number} durationSec
 * @param {number} [fps=DEFAULT_VIDEO_FPS]
 * @returns {number}
 */
export function computeSafeLastFrameTime(durationSec, fps = DEFAULT_VIDEO_FPS) {
  const dur = Number(durationSec);
  if (!Number.isFinite(dur) || dur <= 0) return 0;
  const safeFps = Math.max(10, Math.min(120, Number(fps) || DEFAULT_VIDEO_FPS));
  const frameDur = 1 / safeFps;
  const margin = Math.min(Math.max(frameDur * 1.05, 0.035), dur * 0.25);
  return Math.max(0, Math.round((dur - margin) * 1000) / 1000);
}

/**
 * Clamps an arbitrary target timestamp into `[0, computeSafeLastFrameTime(durationSec, fps)]`
 * with 0.001s millisecond precision.
 * @param {number} targetSec
 * @param {number} durationSec
 * @param {number} [fps=DEFAULT_VIDEO_FPS]
 * @returns {number}
 */
export function clampFrameTimestamp(targetSec, durationSec, fps = DEFAULT_VIDEO_FPS) {
  const maxSec = computeSafeLastFrameTime(durationSec, fps);
  const t = Number(targetSec);
  if (!Number.isFinite(t) || t <= 0) return 0;
  return Math.min(maxSec, Math.max(0, Math.round(t * 1000) / 1000));
}

/**
 * Steps forward or backward by `deltaFrames` at `fps` and clamps safely within `[0, safeLastFrame]`.
 * @param {number} currentSec
 * @param {number} deltaFrames
 * @param {number} durationSec
 * @param {number} [fps=DEFAULT_VIDEO_FPS]
 * @returns {number}
 */
export function stepFrameTimestamp(currentSec, deltaFrames, durationSec, fps = DEFAULT_VIDEO_FPS) {
  const safeFps = Math.max(10, Math.min(120, Number(fps) || DEFAULT_VIDEO_FPS));
  const cur = Number.isFinite(Number(currentSec)) ? Number(currentSec) : 0;
  const steps = Number.isFinite(Number(deltaFrames)) ? Number(deltaFrames) : 0;
  return clampFrameTimestamp(cur + steps / safeFps, durationSec, safeFps);
}

/**
 * Formats seconds into `"MM:SS.mmm"` timecode (e.g. `"00:04.965"`).
 * @param {number} sec
 * @returns {string}
 */
export function formatFrameTimecode(sec) {
  const safe = Math.max(0, Number.isFinite(Number(sec)) ? Number(sec) : 0);
  const totalMs = Math.round(safe * 1000);
  const mins = Math.floor(totalMs / 60000);
  const secs = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${String(ms).padStart(3, "0")}`;
}

/**
 * Builds a clean, filesystem-safe download filename for an extracted video frame.
 * @param {{
 *   baseName?: string,
 *   timeSec?: number,
 *   width?: number,
 *   height?: number,
 *   isLastFrame?: boolean,
 *   format?: string
 * }} [options]
 * @returns {string}
 */
export function buildExtractedFrameFilename({
  baseName = "video",
  timeSec = 0,
  width = 0,
  height = 0,
  isLastFrame = false,
  format = "png",
} = {}) {
  const stripped = String(baseName ?? "")
    .trim()
    .replace(/\.[^.\\/]+$/, "");
  const cleanBase =
    stripped
      .replace(/[\\/:*?"<>|\x00-\x1f]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .trim() || "video";

  const ext = normalizeFrameFormat(format);
  const numSec = Number(timeSec);
  const safeSec = Number.isFinite(numSec) && numSec > 0 ? numSec : 0;
  const secTag = `${safeSec.toFixed(3)}s`;

  const numW = Number(width);
  const numH = Number(height);
  const dimTag =
    Number.isFinite(numW) && Number.isFinite(numH) && numW > 0 && numH > 0
      ? `-${Math.round(numW)}x${Math.round(numH)}`
      : "";

  const kindTag = isLastFrame ? "last-frame" : `frame-${secTag}`;
  return isLastFrame
    ? `${cleanBase}-last-frame-${secTag}${dimTag}.${ext}`
    : `${cleanBase}-${kindTag}${dimTag}.${ext}`;
}

/**
 * Captures the current decoded frame of an HTMLVideoElement at 100% native 1:1 pixel resolution,
 * measures 8×8 interior Rec.709 luminance for near-black fade-out warnings, and encodes to Blob.
 * @param {HTMLVideoElement} videoEl
 * @param {{ format?: string, quality?: number }} [options]
 * @returns {Promise<{
 *   blob: Blob,
 *   width: number,
 *   height: number,
 *   format: "png" | "webp" | "jpg",
 *   mime: string,
 *   byteLength: number,
 *   meanLuma: number,
 *   isNearBlack: boolean
 * }>}
 */
export async function captureNativeVideoFrame(videoEl, { format = "png", quality = 0.94 } = {}) {
  if (!videoEl) {
    throw new Error("A valid video element is required for frame extraction.");
  }
  const rawW = Number(videoEl.videoWidth) || 0;
  const rawH = Number(videoEl.videoHeight) || 0;
  const width = Number.isFinite(rawW) ? Math.round(rawW) : 0;
  const height = Number.isFinite(rawH) ? Math.round(rawH) : 0;
  if (width <= 0 || height <= 0) {
    throw new Error("Video native dimensions are unavailable (videoWidth/videoHeight <= 0).");
  }

  let canvas = null;
  if (typeof document !== "undefined" && typeof document.createElement === "function") {
    canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
  } else if (typeof OffscreenCanvas !== "undefined") {
    canvas = new OffscreenCanvas(width, height);
  } else {
    throw new Error("Canvas 2D API is unavailable in this runtime.");
  }

  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    throw new Error("Unable to acquire 2D canvas context for native frame capture.");
  }
  ctx.imageSmoothingEnabled = false;

  const normFormat = normalizeFrameFormat(format);
  const targetMime = frameFormatToMime(normFormat);

  if (normFormat === "jpg") {
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, width, height);
  }
  ctx.drawImage(videoEl, 0, 0, width, height);

  // Sample an 8×8 interior grid for Rec.709 luminance without copying full 4K buffers
  let meanLuma = 128;
  let sampledCount = 0;
  try {
    let lumaSum = 0;
    const gridN = 8;
    for (let gy = 0; gy < gridN; gy += 1) {
      const sy = Math.min(height - 1, Math.max(0, Math.floor(((gy + 0.5) / gridN) * height)));
      for (let gx = 0; gx < gridN; gx += 1) {
        const sx = Math.min(width - 1, Math.max(0, Math.floor(((gx + 0.5) / gridN) * width)));
        const px = ctx.getImageData(sx, sy, 1, 1)?.data;
        if (px && px.length >= 3) {
          lumaSum += 0.2126 * px[0] + 0.7152 * px[1] + 0.0722 * px[2];
          sampledCount += 1;
        }
      }
    }
    if (sampledCount > 0) {
      meanLuma = lumaSum / sampledCount;
    }
  } catch {
    // Gracefully ignore tainted cross-origin SecurityError so local/CORS-safe capture flow stays resilient
    sampledCount = 0;
  }

  const roundedLuma = Math.round(meanLuma * 10) / 10;
  const isNearBlack = sampledCount > 0 ? roundedLuma < 7 : false;

  const qNum = Number(quality);
  const safeQuality = Number.isFinite(qNum) ? Math.min(1, Math.max(0.05, qNum)) : 0.94;

  let blob = null;
  if (typeof canvas.toBlob === "function") {
    blob = await new Promise((resolve, reject) => {
      const onBlob = (result) => {
        if (result) resolve(result);
        else reject(new Error("Canvas toBlob returned null."));
      };
      if (normFormat === "png") {
        canvas.toBlob(onBlob, targetMime);
      } else {
        canvas.toBlob(onBlob, targetMime, safeQuality);
      }
    });
  } else if (typeof canvas.convertToBlob === "function") {
    blob =
      normFormat === "png"
        ? await canvas.convertToBlob({ type: targetMime })
        : await canvas.convertToBlob({ type: targetMime, quality: safeQuality });
  } else if (typeof canvas.toDataURL === "function") {
    const dataUrl =
      normFormat === "png"
        ? canvas.toDataURL(targetMime)
        : canvas.toDataURL(targetMime, safeQuality);
    blob = dataUrlToBlob(dataUrl, targetMime);
  }

  if (!blob) {
    throw new Error("Failed to encode video frame Blob.");
  }

  return {
    blob,
    width,
    height,
    format: normFormat,
    mime: blob.type || targetMime,
    byteLength: blob.size,
    meanLuma: roundedLuma,
    isNearBlack,
  };
}

function bytesToBase64(bytes) {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString("base64");
  }
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode.apply(null, sub);
  }
  return btoa(binary);
}

async function blobToDataUrl(blob) {
  const mime = blob?.type || "image/png";
  const ab = await blob.arrayBuffer();
  const b64 = bytesToBase64(new Uint8Array(ab));
  return `data:${mime};base64,${b64}`;
}

function dataUrlToBlob(dataUrl, fallbackMime = "image/png") {
  const str = String(dataUrl || "");
  const commaIdx = str.indexOf(",");
  if (commaIdx === -1) return null;
  const header = str.slice(0, commaIdx);
  const body = str.slice(commaIdx + 1);
  const mimeMatch = header.match(/^data:([^;,]+)/i);
  const mime = mimeMatch ? mimeMatch[1] : fallbackMime;
  if (!/;base64/i.test(header)) {
    return new Blob([decodeURIComponent(body)], { type: mime });
  }
  if (typeof Buffer !== "undefined") {
    const buf = Buffer.from(body, "base64");
    return new Blob([new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength)], { type: mime });
  }
  const bin = atob(body);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    out[i] = bin.charCodeAt(i);
  }
  return new Blob([out], { type: mime });
}

function openHandoffDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined" || !indexedDB || typeof indexedDB.open !== "function") {
      reject(new Error("IndexedDB unavailable."));
      return;
    }
    let req;
    try {
      req = indexedDB.open(DB_NAME, 1);
    } catch (err) {
      reject(err);
      return;
    }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("IndexedDB open error."));
    req.onblocked = () => reject(new Error("IndexedDB open blocked."));
  });
}

async function idbPutRecord(record) {
  const db = await openHandoffDb();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(record, HANDOFF_RECORD_KEY);
      req.onerror = () => reject(req.error || new Error("IndexedDB put failed."));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error("IndexedDB write transaction failed."));
      tx.onabort = () => reject(tx.error || new Error("IndexedDB write transaction aborted."));
    });
  } finally {
    try {
      db.close();
    } catch {
      // ignore close error
    }
  }
}

async function idbTakeRecord() {
  const db = await openHandoffDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(HANDOFF_RECORD_KEY);
      let record = null;
      req.onsuccess = () => {
        record = req.result ?? null;
        if (record !== null && record !== undefined) {
          try {
            store.delete(HANDOFF_RECORD_KEY);
          } catch {
            // ignore cleanup error
          }
        }
      };
      req.onerror = () => reject(req.error || new Error("IndexedDB get failed."));
      tx.oncomplete = () => resolve(record);
      tx.onerror = () => reject(tx.error || new Error("IndexedDB read transaction failed."));
      tx.onabort = () => reject(tx.error || new Error("IndexedDB read transaction aborted."));
    });
  } finally {
    try {
      db.close();
    } catch {
      // ignore close error
    }
  }
}

function normalizeHandoffArgs(arg1, arg2, arg3) {
  const isBlobInstance = typeof Blob !== "undefined" && arg1 instanceof Blob;
  if (arg1 && typeof arg1 === "object" && "blob" in arg1 && !isBlobInstance) {
    return {
      blob: arg1.blob,
      name: arg1.name,
      targetMode: arg1.targetMode,
      createdAt: arg1.createdAt,
    };
  }
  if (arg2 && typeof arg2 === "object") {
    return {
      blob: arg1,
      name: arg2.name,
      targetMode: arg2.targetMode,
      createdAt: arg2.createdAt,
    };
  }
  return {
    blob: arg1,
    name: arg2,
    targetMode: arg3,
    createdAt: undefined,
  };
}

/**
 * Stashes a full-resolution extracted frame Blob for lossless cross-page handoff to Main Studio
 * (`upscale`, `remove-bg`, `compress`), bypassing `sessionStorage`'s ~5 MB limit via IndexedDB
 * with automatic `sessionStorage` base64 dataURL fallback.
 *
 * Accepts either `stashStudioHandoffBlob({ blob, name, targetMode })` or
 * `stashStudioHandoffBlob(blob, { name, targetMode })` / `stashStudioHandoffBlob(blob, name, targetMode)`.
 * @param {Blob | { blob: Blob, name?: string, targetMode?: string, createdAt?: number }} arg1
 * @param {string | { name?: string, targetMode?: string, createdAt?: number }} [arg2]
 * @param {string} [arg3]
 * @returns {Promise<boolean>}
 */
export async function stashStudioHandoffBlob(arg1, arg2, arg3) {
  const parsed = normalizeHandoffArgs(arg1, arg2, arg3);
  let blob = parsed.blob;
  if (blob instanceof Uint8Array || blob instanceof ArrayBuffer) {
    blob = new Blob([blob], { type: "image/png" });
  }
  if (!blob || typeof blob.arrayBuffer !== "function") {
    return false;
  }

  const name = String(parsed.name || blob.name || "extracted-frame.png").trim() || "extracted-frame.png";
  const targetMode = String(parsed.targetMode || "upscale").trim() || "upscale";
  const tsNum = Number(parsed.createdAt);
  const createdAt = Number.isFinite(tsNum) && tsNum > 0 ? tsNum : Date.now();

  try {
    if (typeof sessionStorage !== "undefined" && sessionStorage) {
      sessionStorage.removeItem(SESSION_FALLBACK_KEY);
    }
  } catch {
    // ignore storage permission error
  }

  const record = { blob, name, targetMode, createdAt };
  try {
    await idbPutRecord(record);
    return true;
  } catch {
    // Fall back to sessionStorage base64 dataURL when IndexedDB is unavailable or blocked
  }

  try {
    if (typeof sessionStorage !== "undefined" && sessionStorage) {
      const dataUrl = await blobToDataUrl(blob);
      sessionStorage.setItem(
        SESSION_FALLBACK_KEY,
        JSON.stringify({
          dataUrl,
          name,
          mime: blob.type || "image/png",
          targetMode,
          createdAt,
        })
      );
      return true;
    }
  } catch {
    // Quota exceeded or storage disabled
  }
  return false;
}

/**
 * Consumes and immediately deletes any pending Main Studio handoff payload from IndexedDB
 * (or `sessionStorage` fallback). Entries older than 5 minutes (`5 * 60 * 1000` ms) are discarded.
 * @param {{ now?: number, maxAgeMs?: number }} [options]
 * @returns {Promise<{ blob: Blob, name: string, targetMode: string, createdAt: number } | null>}
 */
export async function consumeStudioHandoffBlob({
  now = Date.now(),
  maxAgeMs = HANDOFF_MAX_AGE_MS,
} = {}) {
  const currentNow = Number.isFinite(Number(now)) ? Number(now) : Date.now();
  const ttl = Number.isFinite(Number(maxAgeMs)) && Number(maxAgeMs) > 0 ? Number(maxAgeMs) : HANDOFF_MAX_AGE_MS;

  let idbRecord = null;
  try {
    idbRecord = await idbTakeRecord();
  } catch {
    idbRecord = null;
  }

  let sessionRaw = null;
  try {
    if (typeof sessionStorage !== "undefined" && sessionStorage) {
      sessionRaw = sessionStorage.getItem(SESSION_FALLBACK_KEY);
      if (sessionRaw !== null) {
        sessionStorage.removeItem(SESSION_FALLBACK_KEY);
      }
    }
  } catch {
    sessionRaw = null;
  }

  if (idbRecord && typeof idbRecord === "object") {
    const createdAt = Number(idbRecord.createdAt);
    const expired = !Number.isFinite(createdAt) || currentNow - createdAt > ttl;
    if (!expired) {
      let blob = idbRecord.blob;
      if (blob && !(typeof Blob !== "undefined" && blob instanceof Blob) && idbRecord.dataUrl) {
        blob = dataUrlToBlob(idbRecord.dataUrl, idbRecord.mime || "image/png");
      }
      if (blob && typeof blob.size === "number" && blob.size > 0) {
        return {
          blob,
          name: String(idbRecord.name || "extracted-frame.png"),
          targetMode: String(idbRecord.targetMode || "upscale"),
          createdAt,
        };
      }
    }
  }

  if (sessionRaw) {
    try {
      const parsed = JSON.parse(sessionRaw);
      const createdAt = Number(parsed?.createdAt);
      if (Number.isFinite(createdAt) && currentNow - createdAt <= ttl && parsed?.dataUrl) {
        const blob = dataUrlToBlob(parsed.dataUrl, parsed.mime || "image/png");
        if (blob && blob.size > 0) {
          return {
            blob,
            name: String(parsed.name || "extracted-frame.png"),
            targetMode: String(parsed.targetMode || "upscale"),
            createdAt,
          };
        }
      }
    } catch {
      return null;
    }
  }

  return null;
}
