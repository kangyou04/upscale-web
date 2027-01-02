// Browser-native Face Detection (YuNet ONNX) + Face Restoration (RestoreFormer++ ONNX)
// 100% local in-browser WebGPU/WASM with Cache API persistence — zero server cost.

import { fetchCachedModelBytes, getOrt, hasWorkingWebGpu } from "./ort-runtime.js";

const FACE_CACHE_NAME = "ai-studio-face-models-v2";
const DET_URL = "/models/face_detection_yunet_2023mar.onnx";
const RESTORE_URL = "https://huggingface.co/facefusion/models-3.0.0/resolve/728b9659bd9691bf32cbf7f61af478d94b7ba81e/restoreformer_plus_plus.onnx";
const MODEL_HASH = {
  [DET_URL]: "8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4",
  [RESTORE_URL]: "164818b70d1745da4108a45c9263b05452236d14ac0ffab2202af0ac4a438195",
};

const sessionMap = new Map();

async function fetchCachedBytes(url, signal, onProgress, tag) {
  return fetchCachedModelBytes({
    cacheName: FACE_CACHE_NAME,
    url,
    signal,
    onProgress,
    progressStage: "face_download",
    progressMaxPct: 100,
    cachedPct: 100,
    errorLabel: `${tag} model`,
    extraProgress: { tag },
  });
}

async function getFaceSession(url, wasmPath, signal, onProgress, tag, forceWasm = false) {
  const key = `${url}:${forceWasm ? "wasm" : "auto"}`;
  if (sessionMap.has(key)) return sessionMap.get(key);
  if (!forceWasm && sessionMap.has(url + ":wasm")) return sessionMap.get(url + ":wasm");
  if (forceWasm) {
    const autoKey = `${url}:auto`;
    const prev = sessionMap.get(autoKey);
    if (prev?.session) {
      try { await prev.session.release?.(); } catch {}
      sessionMap.delete(autoKey);
    }
  }
  const ort = await getOrt(wasmPath);
  const bytes = await fetchCachedBytes(url, signal, onProgress, tag);
  signal?.throwIfAborted();
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hash = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
  if (hash !== MODEL_HASH[url]) {
    try { await (await caches.open(FACE_CACHE_NAME)).delete(url); } catch {}
    throw new Error("Face model integrity check failed");
  }
  signal?.throwIfAborted();
  const canWebGpu = !forceWasm && (await hasWorkingWebGpu());
  const providers = canWebGpu ? [["webgpu"], ["wasm"]] : [["wasm"]];
  let lastErr = null;
  for (const ep of providers) {
    try {
      const session = await ort.InferenceSession.create(bytes, {
        executionProviders: ep,
        graphOptimizationLevel: "all",
      });
      const entry = { ort, session, provider: ep[0] };
      sessionMap.set(key, entry);
      return entry;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error(`Failed to init ${tag} session`);
}

function iou(a, b) {
  const x1 = Math.max(a.x1, b.x1);
  const y1 = Math.max(a.y1, b.y1);
  const x2 = Math.min(a.x2, b.x2);
  const y2 = Math.min(a.y2, b.y2);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const areaA = Math.max(1, (a.x2 - a.x1) * (a.y2 - a.y1));
  const areaB = Math.max(1, (b.x2 - b.x1) * (b.y2 - b.y1));
  return inter / (areaA + areaB - inter);
}

async function detectFaces(srcCanvas, wasmPath, signal, onProgress) {
  const det = await getFaceSession(DET_URL, wasmPath, signal, onProgress, "face-det");
  const W = srcCanvas.width;
  const H = srcCanvas.height;
  const S = 640;
  const ratio = Math.min(S / W, S / H);
  const nw = Math.round(W * ratio);
  const nh = Math.round(H * ratio);
  const padX = Math.floor((S - nw) / 2);
  const padY = Math.floor((S - nh) / 2);

  const c = document.createElement("canvas");
  c.width = S; c.height = S;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, S, S);
  ctx.drawImage(srcCanvas, 0, 0, W, H, padX, padY, nw, nh);
  const rgba = ctx.getImageData(0, 0, S, S).data;
  const area = S * S;
  const input = new Float32Array(3 * area);
  for (let i = 0; i < area; i += 1) {
    const p = i * 4;
    // YuNet expects BGR pixels in the original 0..255 range.
    input[i] = rgba[p + 2];
    input[area + i] = rgba[p + 1];
    input[2 * area + i] = rgba[p];
  }

  let outputs;
  const inName = det.session.inputNames[0];
  let provider = det.provider;
  const tensor = new det.ort.Tensor("float32", input, [1, 3, S, S]);
  try {
    outputs = await det.session.run({ [inName]: tensor });
  } catch (err) {
    signal?.throwIfAborted();
    if (det.provider !== "webgpu") throw err;
    const detWasm = await getFaceSession(DET_URL, wasmPath, signal, onProgress, "face-det", true);
    provider = detWasm.provider;
    outputs = await detWasm.session.run({ [detWasm.session.inputNames[0]]: tensor });
  } finally {
    tensor.dispose?.();
  }

  const boxes = [];
  try {
    for (const stride of [8, 16, 32]) {
      const [cls, obj, rect, points] = await Promise.all(
        ["cls", "obj", "bbox", "kps"].map((name) => outputs[`${name}_${stride}`].getData())
      );
      boxes.push(...decodeYuNet(cls, obj, rect, points, stride, S, padX, padY, ratio));
    }
  } finally {
    for (const output of Object.values(outputs)) output.dispose?.();
  }

  boxes.sort((a, b) => b.conf - a.conf);
  const kept = [];
  for (const b of boxes) {
    if (kept.every((k) => iou(k, b) < 0.42)) kept.push(b);
    if (kept.length >= 6) break;
  }
  return { faces: kept, provider };
}

// Each stride gives one class score, objectness, box and five landmarks per cell.
export function decodeYuNet(cls, obj, rect, points, stride, size, padX, padY, ratio) {
  const cols = size / stride;
  const boxes = [];
  for (let i = 0; i < cls.length; i++) {
    const conf = Math.sqrt(Math.max(0, Math.min(1, cls[i])) * Math.max(0, Math.min(1, obj[i])));
    if (!(conf >= 0.7)) continue;
    const x = i % cols;
    const y = Math.floor(i / cols);
    const px = (offset) => ((x + offset) * stride - padX) / ratio;
    const py = (offset) => ((y + offset) * stride - padY) / ratio;
    const cx = px(rect[4 * i]);
    const cy = py(rect[4 * i + 1]);
    const bw = Math.exp(rect[4 * i + 2]) * stride / ratio;
    const bh = Math.exp(rect[4 * i + 3]) * stride / ratio;
    if (bw < 18 || bh < 18 || !Number.isFinite(cx + cy + bw + bh)) continue;
    const landmarks = Array.from({ length: 5 }, (_, k) => [
      px(points[10 * i + 2 * k]), py(points[10 * i + 2 * k + 1]),
    ]);
    boxes.push({ x1: cx - bw / 2, y1: cy - bh / 2, x2: cx + bw / 2, y2: cy + bh / 2, conf, landmarks });
  }
  return boxes;
}

function createEllipticalFeatherMask(size) {
  const c = document.createElement("canvas");
  c.width = size; c.height = size;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(size * 0.5, size * 0.5, size * 0.28, size * 0.5, size * 0.5, size * 0.49);
  g.addColorStop(0.0, "rgba(255,255,255,1)");
  g.addColorStop(0.72, "rgba(255,255,255,0.95)");
  g.addColorStop(1.0, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return c;
}

// Least-squares similarity transform from YuNet eye, nose and lip points to FFHQ 512.
export function faceTransform(landmarks) {
  const target = [[193, 240], [319, 240], [256, 314], [202, 371], [313, 371]];
  const mean = (pairs, i) => pairs.reduce((sum, p) => sum + p[i], 0) / pairs.length;
  const x = mean(landmarks, 0), y = mean(landmarks, 1);
  const u = mean(target, 0), v = mean(target, 1);
  let dot = 0, cross = 0, norm = 0;
  for (let i = 0; i < target.length; i++) {
    const dx = landmarks[i][0] - x, dy = landmarks[i][1] - y;
    const du = target[i][0] - u, dv = target[i][1] - v;
    dot += dx * du + dy * dv;
    cross += dx * dv - dy * du;
    norm += dx * dx + dy * dy;
  }
  const a = dot / norm, b = cross / norm;
  if (!(norm > 1) || !Number.isFinite(a + b) || a * a + b * b < 1e-8) return null;
  return [a, b, -b, a, u - a * x + b * y, v - b * x - a * y];
}

export async function restoreFacesOnBlob({ blob, imageBlob, wasmPath, signal, onProgress, blendStrength = 0.78 }) {
  signal?.throwIfAborted();
  const startedAt = performance.now();
  const srcBlob = blob || imageBlob;
  if (!srcBlob) throw new Error("Missing image blob for face restoration");
  const bmp = await createImageBitmap(srcBlob);
  const workCanvas = document.createElement("canvas");
  let workCtx;
  try {
    workCanvas.width = bmp.width;
    workCanvas.height = bmp.height;
    workCtx = workCanvas.getContext("2d", { willReadFrequently: true });
    workCtx.drawImage(bmp, 0, 0);
  } finally {
    bmp.close?.();
  }

  const reportDownload = (p) => {
    if (p?.stage === "face_download") {
      onProgress?.({
        stage: "download",
        percent: p.tag === "face-det" ? Math.round((p.percent || 0) * 0.1) : 15 + Math.round((p.percent || 0) * 0.45),
        modelName: p.tag === "face-det" ? "YuNet" : "RestoreFormer++",
        loadedMb: Math.round((p.loaded || 0) / 1048576),
        totalMb: Math.round((p.total || 0) / 1048576),
      });
    } else {
      onProgress?.(p);
    }
  };

  onProgress?.({ stage: "detect", percent: 0 });
  const { faces: detections, provider } = await detectFaces(workCanvas, wasmPath, signal, reportDownload);
  signal?.throwIfAborted();
  const faces = detections.map((face) => faceTransform(face.landmarks)).filter(Boolean);
  if (!faces.length) {
    return { blob: srcBlob, resultBlob: srcBlob, facesRestored: 0, elapsedMs: Math.round(performance.now() - startedAt), provider };
  }

  let restorer = await getFaceSession(RESTORE_URL, wasmPath, signal, reportDownload, "face-restore");
  const F = 512;
  const maskCanvas = createEllipticalFeatherMask(F);

  for (let idx = 0; idx < faces.length; idx += 1) {
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
    const transform = new DOMMatrix(faces[idx]);
    const cropC = document.createElement("canvas");
    cropC.width = cropC.height = F;
    const cropCtx = cropC.getContext("2d", { willReadFrequently: true });
    cropCtx.setTransform(transform);
    // Reflect at the image boundary to keep near-edge faces free of black borders.
    for (const col of [0, -1, 1]) {
      for (const row of [0, -1, 1]) {
        cropCtx.save();
        cropCtx.translate(col === 1 ? 2 * workCanvas.width : 0, row === 1 ? 2 * workCanvas.height : 0);
        cropCtx.scale(col ? -1 : 1, row ? -1 : 1);
        cropCtx.drawImage(workCanvas, 0, 0);
        cropCtx.restore();
      }
    }

    const rgba = cropCtx.getImageData(0, 0, F, F).data;
    const area = F * F;
    const inArr = new Float32Array(3 * area);
    for (let i = 0; i < area; i += 1) {
      const p = i * 4;
      inArr[i] = (rgba[p] / 255 - 0.5) / 0.5;
      inArr[area + i] = (rgba[p + 1] / 255 - 0.5) / 0.5;
      inArr[2 * area + i] = (rgba[p + 2] / 255 - 0.5) / 0.5;
    }

    let outputs;
    const tensor = new restorer.ort.Tensor("float32", inArr, [1, 3, F, F]);
    try {
      outputs = await restorer.session.run({ [restorer.session.inputNames[0]]: tensor });
    } catch (err) {
      signal?.throwIfAborted();
      if (restorer.provider !== "webgpu") throw err;
      restorer = await getFaceSession(RESTORE_URL, wasmPath, signal, reportDownload, "face-restore", true);
      outputs = await restorer.session.run({ [restorer.session.inputNames[0]]: tensor });
    } finally {
      tensor.dispose?.();
    }

    const outTensor = outputs[restorer.session.outputNames[0]];
    const outImg = cropCtx.createImageData(F, F);
    try {
      const outData = await outTensor.getData();
      if (outData.length !== 3 * area) throw new Error("Unexpected face restoration output");
      const dst = outImg.data;
      for (let i = 0; i < area; i += 1) {
        const p = i * 4;
        const r = (outData[i] * 0.5 + 0.5) * 255;
        const g = (outData[area + i] * 0.5 + 0.5) * 255;
        const b = (outData[2 * area + i] * 0.5 + 0.5) * 255;
        dst[p] = r <= 0 ? 0 : r >= 255 ? 255 : Math.round(r);
        dst[p + 1] = g <= 0 ? 0 : g >= 255 ? 255 : Math.round(g);
        dst[p + 2] = b <= 0 ? 0 : b >= 255 ? 255 : Math.round(b);
        dst[p + 3] = 255;
      }
    } finally {
      for (const output of Object.values(outputs)) output.dispose?.();
    }

    const faceCanvas = document.createElement("canvas");
    faceCanvas.width = F; faceCanvas.height = F;
    const fCtx = faceCanvas.getContext("2d");
    fCtx.putImageData(outImg, 0, 0);
    fCtx.globalCompositeOperation = "destination-in";
    fCtx.drawImage(maskCanvas, 0, 0);

    signal?.throwIfAborted();
    workCtx.save();
    workCtx.setTransform(transform.inverse());
    workCtx.globalCompositeOperation = "source-atop";
    workCtx.globalAlpha = blendStrength;
    workCtx.imageSmoothingQuality = "high";
    workCtx.drawImage(faceCanvas, 0, 0);
    workCtx.restore();

    onProgress?.({ stage: "restore", percent: Math.min(99, 60 + Math.round(((idx + 1) / faces.length) * 38)), done: idx + 1, total: faces.length });
  }

  const outBlob = await new Promise((resolve, reject) => {
    workCanvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Face restore PNG encode failed"))), "image/png");
  });
  signal?.throwIfAborted();
  return { blob: outBlob, resultBlob: outBlob, facesRestored: faces.length, elapsedMs: Math.round(performance.now() - startedAt), provider: restorer.provider };
}
