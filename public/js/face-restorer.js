// Browser-native Face Detection (YOLOFace 8n ONNX) + Face Restoration (GFPGAN v1.4 ONNX)
// 100% local in-browser WebGPU/WASM with Cache API persistence — zero server cost.

const FACE_CACHE_NAME = "ai-studio-face-models-v1";
const DET_URL = "https://huggingface.co/facefusion/models-3.0.0/resolve/main/yoloface_8n.onnx";
const GFPGAN_URL = "https://huggingface.co/facefusion/models-3.0.0/resolve/main/gfpgan_1.4.onnx";

let ortPromise = null;
const sessionMap = new Map();
const bytesMap = new Map();

async function getOrt(wasmPath) {
  if (!ortPromise) {
    ortPromise = import("/vendor/ort/ort.webgpu.min.mjs").then((mod) => {
      const ort = mod.default || mod;
      ort.env.wasm.wasmPaths = wasmPath;
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.proxy = false;
      ort.env.logLevel = "error";
      return ort;
    });
  }
  return ortPromise;
}

async function fetchCachedBytes(url, signal, onProgress, tag) {
  if (bytesMap.has(url)) return bytesMap.get(url);
  let cache = null;
  try {
    if ("caches" in window) {
      cache = await caches.open(FACE_CACHE_NAME);
      const hit = await cache.match(url);
      if (hit && hit.ok) {
        const bytes = new Uint8Array(await hit.arrayBuffer());
        bytesMap.set(url, bytes);
        return bytes;
      }
    }
  } catch {}

  const res = await fetch(url, { signal, mode: "cors" });
  if (!res.ok) throw new Error(`Failed to fetch ${tag} model (${res.status})`);
  const total = Number(res.headers.get("content-length") || 0);
  if (!res.body || !total) {
    const bytes = new Uint8Array(await res.arrayBuffer());
    bytesMap.set(url, bytes);
    try { await cache?.put(url, new Response(bytes, { headers: { "content-type": "application/octet-stream" } })); } catch {}
    return bytes;
  }

  const reader = res.body.getReader();
  let bytes = new Uint8Array(total);
  let loaded = 0;
  while (true) {
    if (signal?.aborted) {
      await reader.cancel();
      throw new DOMException("Aborted", "AbortError");
    }
    const { done, value } = await reader.read();
    if (done) break;
    if (loaded + value.byteLength > bytes.length) {
      const grown = new Uint8Array(Math.max(loaded + value.byteLength, bytes.length * 2));
      grown.set(bytes.subarray(0, loaded), 0);
      bytes = grown;
    }
    bytes.set(value, loaded);
    loaded += value.byteLength;
    onProgress?.({ stage: "face_download", tag, loaded, total, percent: Math.round((loaded / total) * 100) });
  }
  if (loaded < bytes.length) {
    bytes = bytes.subarray(0, loaded);
  }
  bytesMap.set(url, bytes);
  try { await cache?.put(url, new Response(bytes, { headers: { "content-type": "application/octet-stream" } })); } catch {}
  return bytes;
}

async function getFaceSession(url, wasmPath, signal, onProgress, tag, forceWasm = false) {
  const key = `${url}:${forceWasm ? "wasm" : "auto"}`;
  if (sessionMap.has(key)) return sessionMap.get(key);
  const ort = await getOrt(wasmPath);
  const bytes = await fetchCachedBytes(url, signal, onProgress, tag);
  const providers = (!forceWasm && typeof navigator !== "undefined" && navigator.gpu)
    ? [["webgpu"], ["wasm"]]
    : [["wasm"]];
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
    input[i] = rgba[p] / 255;
    input[area + i] = rgba[p + 1] / 255;
    input[2 * area + i] = rgba[p + 2] / 255;
  }

  let outputs;
  const inName = det.session.inputNames[0];
  const tensor = new det.ort.Tensor("float32", input, [1, 3, S, S]);
  try {
    outputs = await det.session.run({ [inName]: tensor });
  } catch {
    const detWasm = await getFaceSession(DET_URL, wasmPath, signal, onProgress, "face-det", true);
    outputs = await detWasm.session.run({ [detWasm.session.inputNames[0]]: tensor });
  } finally {
    tensor.dispose?.();
  }

  const outTensor = outputs[det.session.outputNames[0]];
  const data = await outTensor.getData();
  const dims = outTensor.dims; // [1, 20, 8400] or [1, 5, 8400]
  const numAnchors = dims[2] || 8400;
  const boxes = [];

  for (let i = 0; i < numAnchors; i += 1) {
    const conf = data[4 * numAnchors + i];
    if (conf < 0.42) continue;
    const cx = (data[0 * numAnchors + i] - padX) / ratio;
    const cy = (data[1 * numAnchors + i] - padY) / ratio;
    const bw = data[2 * numAnchors + i] / ratio;
    const bh = data[3 * numAnchors + i] / ratio;
    if (bw < 18 || bh < 18) continue;
    boxes.push({
      x1: cx - bw / 2,
      y1: cy - bh / 2,
      x2: cx + bw / 2,
      y2: cy + bh / 2,
      cx, cy, bw, bh, conf,
    });
  }
  outTensor.dispose?.();

  boxes.sort((a, b) => b.conf - a.conf);
  const kept = [];
  for (const b of boxes) {
    if (kept.every((k) => iou(k, b) < 0.42)) kept.push(b);
    if (kept.length >= 6) break;
  }
  return kept;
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

function extractEdgeClampedSquare(srcCanvas, sx, sy, side, outSize) {
  const sw = srcCanvas.width;
  const sh = srcCanvas.height;
  // Build a side x side intermediate canvas with replicated border strips when face box extends outside photo bounds
  const padCan = document.createElement("canvas");
  padCan.width = side;
  padCan.height = side;
  const pCtx = padCan.getContext("2d");

  const ix0 = Math.max(0, sx);
  const iy0 = Math.max(0, sy);
  const ix1 = Math.min(sw, sx + side);
  const iy1 = Math.min(sh, sy + side);
  const iw = Math.max(1, ix1 - ix0);
  const ih = Math.max(1, iy1 - iy0);
  const dx = ix0 - sx;
  const dy = iy0 - sy;

  pCtx.drawImage(srcCanvas, ix0, iy0, iw, ih, dx, dy, iw, ih);
  if (dy > 0) pCtx.drawImage(srcCanvas, ix0, iy0, iw, 1, dx, 0, iw, dy);
  if (dy + ih < side) pCtx.drawImage(srcCanvas, ix0, iy1 - 1, iw, 1, dx, dy + ih, iw, side - (dy + ih));
  if (dx > 0) pCtx.drawImage(padCan, dx, 0, 1, side, 0, 0, dx, side);
  if (dx + iw < side) pCtx.drawImage(padCan, dx + iw - 1, 0, 1, side, dx + iw, 0, side - (dx + iw), side);

  const outC = document.createElement("canvas");
  outC.width = outSize;
  outC.height = outSize;
  const oCtx = outC.getContext("2d", { willReadFrequently: true });
  oCtx.imageSmoothingEnabled = true;
  oCtx.imageSmoothingQuality = "high";
  oCtx.drawImage(padCan, 0, 0, side, side, 0, 0, outSize, outSize);
  return outC;
}

export async function restoreFacesOnBlob({ blob, imageBlob, wasmPath, signal, onProgress, blendStrength = 0.78 }) {
  const startedAt = performance.now();
  const srcBlob = blob || imageBlob;
  if (!srcBlob) throw new Error("Missing image blob for face restoration");
  const bmp = await createImageBitmap(srcBlob);
  const workCanvas = document.createElement("canvas");
  workCanvas.width = bmp.width;
  workCanvas.height = bmp.height;
  const workCtx = workCanvas.getContext("2d", { willReadFrequently: true });
  workCtx.drawImage(bmp, 0, 0);
  bmp.close?.();

  const reportDownload = (p) => {
    if (p?.stage === "face_download") {
      onProgress?.({
        stage: "download",
        percent: Math.round((p.percent || 0) * 0.5),
        modelName: p.tag === "face-det" ? "YOLOFace 8n" : "GFPGAN v1.4",
        loadedMb: Math.round((p.loaded || 0) / 1048576),
        totalMb: Math.round((p.total || 0) / 1048576),
      });
    } else {
      onProgress?.(p);
    }
  };

  onProgress?.({ stage: "detect", percent: 15 });
  const faces = await detectFaces(workCanvas, wasmPath, signal, reportDownload);
  if (!faces.length) {
    return { blob: srcBlob, resultBlob: srcBlob, facesRestored: 0, elapsedMs: Math.round(performance.now() - startedAt), provider: "webgpu" };
  }

  let gfp = await getFaceSession(GFPGAN_URL, wasmPath, signal, reportDownload, "gfpgan");
  const F = 512;
  const maskCanvas = createEllipticalFeatherMask(F);

  for (let idx = 0; idx < faces.length; idx += 1) {
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
    const f = faces[idx];
    const side = Math.round(Math.max(f.bw, f.bh) * 1.75);
    const half = Math.floor(side / 2);
    const sx = Math.round(f.cx - half);
    const sy = Math.round(f.cy - half * 1.05);

    const cropC = extractEdgeClampedSquare(workCanvas, sx, sy, side, F);
    const cropCtx = cropC.getContext("2d", { willReadFrequently: true });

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
    const tensor = new gfp.ort.Tensor("float32", inArr, [1, 3, F, F]);
    try {
      outputs = await gfp.session.run({ [gfp.session.inputNames[0]]: tensor });
    } catch {
      gfp = await getFaceSession(GFPGAN_URL, wasmPath, signal, onProgress, "gfpgan", true);
      outputs = await gfp.session.run({ [gfp.session.inputNames[0]]: tensor });
    } finally {
      tensor.dispose?.();
    }

    const outTensor = outputs[gfp.session.outputNames[0]];
    const outData = await outTensor.getData();
    const outImg = cropCtx.createImageData(F, F);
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
    outTensor.dispose?.();

    const faceCanvas = document.createElement("canvas");
    faceCanvas.width = F; faceCanvas.height = F;
    const fCtx = faceCanvas.getContext("2d");
    fCtx.putImageData(outImg, 0, 0);
    fCtx.globalCompositeOperation = "destination-in";
    fCtx.drawImage(maskCanvas, 0, 0);

    const ix0 = Math.max(0, sx);
    const iy0 = Math.max(0, sy);
    const ix1 = Math.min(workCanvas.width, sx + side);
    const iy1 = Math.min(workCanvas.height, sy + side);
    const iw = ix1 - ix0;
    const ih = iy1 - iy0;
    if (iw > 0 && ih > 0) {
      const fx0 = ((ix0 - sx) / side) * F;
      const fy0 = ((iy0 - sy) / side) * F;
      const fw = (iw / side) * F;
      const fh = (ih / side) * F;
      workCtx.save();
      workCtx.globalAlpha = blendStrength;
      workCtx.imageSmoothingEnabled = true;
      workCtx.imageSmoothingQuality = "high";
      workCtx.drawImage(faceCanvas, fx0, fy0, fw, fh, ix0, iy0, iw, ih);
      workCtx.restore();
    }

    onProgress?.({ stage: "restore", percent: Math.min(99, 60 + Math.round(((idx + 1) / faces.length) * 38)), done: idx + 1, total: faces.length });
  }

  const outBlob = await new Promise((resolve, reject) => {
    workCanvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Face restore PNG encode failed"))), "image/png");
  });
  return { blob: outBlob, resultBlob: outBlob, facesRestored: faces.length, elapsedMs: Math.round(performance.now() - startedAt), provider: gfp.provider };
}
