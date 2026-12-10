let ortPromise = null;
let lamaSessionState = null;
let lamaBytesCache = null;
const LAMA_CACHE_NAME = "ai-studio-models-v3";
const LAMA_SIZE = 512;
export const DEFAULT_LAMA_MODEL_URL =
  "https://huggingface.co/Carve/LaMa-ONNX/resolve/main/lama_fp32.onnx";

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

async function fetchLamaBytesWithCache(modelUrl, signal, onProgress) {
  if (lamaBytesCache && lamaBytesCache.url === modelUrl) {
    onProgress?.({ stage: "download", percent: 40 });
    return lamaBytesCache.bytes;
  }

  let cache = null;
  try {
    if ("caches" in window) {
      cache = await caches.open(LAMA_CACHE_NAME);
      const cached = await cache.match(modelUrl);
      if (cached && cached.ok) {
        onProgress?.({ stage: "download", percent: 40 });
        const bytes = new Uint8Array(await cached.arrayBuffer());
        lamaBytesCache = { url: modelUrl, bytes };
        return bytes;
      }
    }
  } catch {
    // Cache API unavailable; fall back to direct fetch.
  }

  const response = await fetch(modelUrl, { signal, mode: "cors" });
  if (!response.ok) {
    throw new Error(`Failed to fetch LaMa model (${response.status})`);
  }

  const total = Number(response.headers.get("content-length") || 0);
  if (!response.body || !total) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    lamaBytesCache = { url: modelUrl, bytes };
    try {
      await cache?.put(
        modelUrl,
        new Response(bytes, { headers: { "content-type": "application/octet-stream" } }),
      );
    } catch {}
    onProgress?.({ stage: "download", percent: 40 });
    return bytes;
  }

  const reader = response.body.getReader();
  const chunks = [];
  let loaded = 0;

  while (true) {
    if (signal?.aborted) {
      await reader.cancel();
      throw new DOMException("Aborted", "AbortError");
    }
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.byteLength;
    const pct = Math.min(42, Math.max(4, Math.round((loaded / total) * 42)));
    onProgress?.({ stage: "download", percent: pct, loadedMb: (loaded / 1048576).toFixed(0), totalMb: (total / 1048576).toFixed(0) });
  }

  const bytes = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  lamaBytesCache = { url: modelUrl, bytes };
  try {
    await cache?.put(
      modelUrl,
      new Response(bytes, { headers: { "content-type": "application/octet-stream" } }),
    );
  } catch {
    // Ignore storage quota errors.
  }
  return bytes;
}

async function getLamaSession(modelUrl, wasmPath, signal, onProgress) {
  if (lamaSessionState && lamaSessionState.url === modelUrl) {
    return lamaSessionState;
  }
  const [ort, bytes] = await Promise.all([
    getOrt(wasmPath),
    fetchLamaBytesWithCache(modelUrl, signal, onProgress),
  ]);

  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
  onProgress?.({ stage: "init", percent: 55 });

  const providers = "gpu" in navigator ? ["webgpu", "wasm"] : ["wasm"];
  let lastError = null;
  for (const ep of providers) {
    try {
      const session = await ort.InferenceSession.create(bytes, {
        executionProviders: [ep],
        graphOptimizationLevel: "all",
      });
      lamaSessionState = { url: modelUrl, ort, session, provider: ep };
      return lamaSessionState;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error("Failed to initialize LaMa ONNX session");
}

function findMaskBounds(maskData, width, height) {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      if (maskData[(rowOff + x) * 4 + 3] > 20) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return null;
  return { minX, minY, maxX, maxY };
}

function computeCropRect(bounds, imgW, imgH) {
  const bw = bounds.maxX - bounds.minX + 1;
  const bh = bounds.maxY - bounds.minY + 1;
  // Use at least 512x512 context window for 1:1 native pixel fidelity on small marks
  const desired = Math.max(LAMA_SIZE, Math.ceil(Math.max(bw, bh) * 2.2));
  const cropW = Math.min(imgW, desired);
  const cropH = Math.min(imgH, desired);
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cy = (bounds.minY + bounds.maxY) / 2;
  const x = Math.max(0, Math.min(imgW - cropW, Math.round(cx - cropW / 2)));
  const y = Math.max(0, Math.min(imgH - cropH, Math.round(cy - cropH / 2)));
  return { x, y, w: cropW, h: cropH };
}

function canvasToBlob(canvas, type = "image/png") {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Failed to encode PNG blob"));
    }, type);
  });
}

export async function eraseInBrowser({
  imageBitmap,
  maskCanvas,
  modelUrl = DEFAULT_LAMA_MODEL_URL,
  wasmPath,
  signal,
  onProgress,
}) {
  const W = imageBitmap.width;
  const H = imageBitmap.height;

  // Prepare original full-resolution canvas
  const origCanvas = document.createElement("canvas");
  origCanvas.width = W;
  origCanvas.height = H;
  const origCtx = origCanvas.getContext("2d", { willReadFrequently: true });
  origCtx.drawImage(imageBitmap, 0, 0, W, H);

  // Normalize mask to exact image dimensions
  const normMaskCanvas = document.createElement("canvas");
  normMaskCanvas.width = W;
  normMaskCanvas.height = H;
  const normMaskCtx = normMaskCanvas.getContext("2d", { willReadFrequently: true });
  normMaskCtx.drawImage(maskCanvas, 0, 0, W, H);
  const fullMaskData = normMaskCtx.getImageData(0, 0, W, H).data;

  const bounds = findMaskBounds(fullMaskData, W, H);
  if (!bounds) {
    throw new Error("EMPTY_MASK");
  }

  const { ort, session, provider } = await getLamaSession(modelUrl, wasmPath, signal, onProgress);
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

  onProgress?.({ stage: "infer", percent: 75, provider });

  // Smart context crop around mask
  const crop = computeCropRect(bounds, W, H);

  const img512 = document.createElement("canvas");
  img512.width = LAMA_SIZE;
  img512.height = LAMA_SIZE;
  img512.getContext("2d", { willReadFrequently: true }).drawImage(
    origCanvas,
    crop.x,
    crop.y,
    crop.w,
    crop.h,
    0,
    0,
    LAMA_SIZE,
    LAMA_SIZE,
  );
  const rgba512 = img512.getContext("2d").getImageData(0, 0, LAMA_SIZE, LAMA_SIZE).data;

  const mask512 = document.createElement("canvas");
  mask512.width = LAMA_SIZE;
  mask512.height = LAMA_SIZE;
  mask512.getContext("2d", { willReadFrequently: true }).drawImage(
    normMaskCanvas,
    crop.x,
    crop.y,
    crop.w,
    crop.h,
    0,
    0,
    LAMA_SIZE,
    LAMA_SIZE,
  );
  const mRgba512 = mask512.getContext("2d").getImageData(0, 0, LAMA_SIZE, LAMA_SIZE).data;

  const area = LAMA_SIZE * LAMA_SIZE;
  const imgArr = new Float32Array(3 * area);
  const maskArr = new Float32Array(area);
  for (let i = 0; i < area; i++) {
    imgArr[i] = rgba512[i * 4] / 255.0;
    imgArr[area + i] = rgba512[i * 4 + 1] / 255.0;
    imgArr[2 * area + i] = rgba512[i * 4 + 2] / 255.0;
    maskArr[i] = mRgba512[i * 4 + 3] > 20 ? 1.0 : 0.0;
  }

  const outputs = await session.run({
    image: new ort.Tensor("float32", imgArr, [1, 3, LAMA_SIZE, LAMA_SIZE]),
    mask: new ort.Tensor("float32", maskArr, [1, 1, LAMA_SIZE, LAMA_SIZE]),
  });

  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
  onProgress?.({ stage: "composite", percent: 92, provider });

  const outData = (outputs.output || outputs[Object.keys(outputs)[0]]).data;
  const out512 = document.createElement("canvas");
  out512.width = LAMA_SIZE;
  out512.height = LAMA_SIZE;
  const octx = out512.getContext("2d");
  const oImg = octx.createImageData(LAMA_SIZE, LAMA_SIZE);
  for (let i = 0; i < area; i++) {
    oImg.data[i * 4] = Math.max(0, Math.min(255, Math.round(outData[i])));
    oImg.data[i * 4 + 1] = Math.max(0, Math.min(255, Math.round(outData[area + i])));
    oImg.data[i * 4 + 2] = Math.max(0, Math.min(255, Math.round(outData[2 * area + i])));
    oImg.data[i * 4 + 3] = 255;
  }
  octx.putImageData(oImg, 0, 0);

  // Resize inpainted crop back to crop.w x crop.h and blend ONLY masked pixels onto original
  const patchCanvas = document.createElement("canvas");
  patchCanvas.width = crop.w;
  patchCanvas.height = crop.h;
  const pctx = patchCanvas.getContext("2d", { willReadFrequently: true });
  pctx.imageSmoothingEnabled = true;
  pctx.imageSmoothingQuality = "high";
  pctx.drawImage(out512, 0, 0, crop.w, crop.h);
  const patchData = pctx.getImageData(0, 0, crop.w, crop.h).data;

  // Feather mask slightly (2px blur) for seamless edges
  const featherCanvas = document.createElement("canvas");
  featherCanvas.width = crop.w;
  featherCanvas.height = crop.h;
  const fctx = featherCanvas.getContext("2d", { willReadFrequently: true });
  fctx.filter = "blur(1.5px)";
  fctx.drawImage(normMaskCanvas, crop.x, crop.y, crop.w, crop.h, 0, 0, crop.w, crop.h);
  const featherData = fctx.getImageData(0, 0, crop.w, crop.h).data;

  const resultCanvas = document.createElement("canvas");
  resultCanvas.width = W;
  resultCanvas.height = H;
  const rctx = resultCanvas.getContext("2d", { willReadFrequently: true });
  rctx.drawImage(origCanvas, 0, 0);
  const cropOrigImg = rctx.getImageData(crop.x, crop.y, crop.w, crop.h);
  const dst = cropOrigImg.data;

  for (let i = 0; i < crop.w * crop.h; i++) {
    const a = featherData[i * 4 + 3] / 255.0;
    if (a > 0.01) {
      const idx = i * 4;
      dst[idx] = Math.round(dst[idx] * (1 - a) + patchData[idx] * a);
      dst[idx + 1] = Math.round(dst[idx + 1] * (1 - a) + patchData[idx + 1] * a);
      dst[idx + 2] = Math.round(dst[idx + 2] * (1 - a) + patchData[idx + 2] * a);
    }
  }
  rctx.putImageData(cropOrigImg, crop.x, crop.y);

  const [referenceBlob, resultBlob] = await Promise.all([
    canvasToBlob(origCanvas, "image/png"),
    canvasToBlob(resultCanvas, "image/png"),
  ]);

  onProgress?.({ stage: "done", percent: 100, provider });
  return { referenceBlob, resultBlob, provider };
}
