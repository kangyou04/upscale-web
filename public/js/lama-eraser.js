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
  let bytes = new Uint8Array(total);
  let loaded = 0;
  const totalMb = (total / 1048576).toFixed(0);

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
    const pct = Math.min(42, Math.max(4, Math.round((loaded / total) * 42)));
    onProgress?.({ stage: "download", percent: pct, loadedMb: (loaded / 1048576).toFixed(0), totalMb });
  }

  if (loaded < bytes.length) {
    bytes = bytes.subarray(0, loaded);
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

function findMaskComponents(maskData, width, height) {
  // Downsample mask to a compact grid (max 160px) for fast connected-component clustering
  const step = Math.max(1, Math.ceil(Math.max(width, height) / 160));
  const gw = Math.ceil(width / step);
  const gh = Math.ceil(height / step);
  const grid = new Uint8Array(gw * gh);

  let any = false;
  for (let y = 0; y < height; y++) {
    const gy = Math.floor(y / step);
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      if (maskData[(rowOff + x) * 4 + 3] > 20) {
        grid[gy * gw + Math.floor(x / step)] = 1;
        any = true;
      }
    }
  }
  if (!any) return [];

  const visited = new Uint8Array(gw * gh);
  const boxes = [];
  const queue = new Int32Array(gw * gh);

  for (let i = 0; i < grid.length; i++) {
    if (!grid[i] || visited[i]) continue;
    let head = 0;
    let tail = 0;
    queue[tail++] = i;
    visited[i] = 1;
    let minGx = gw;
    let minGy = gh;
    let maxGx = -1;
    let maxGy = -1;

    while (head < tail) {
      const idx = queue[head++];
      const gx = idx % gw;
      const gy = (idx - gx) / gw;
      if (gx < minGx) minGx = gx;
      if (gy < minGy) minGy = gy;
      if (gx > maxGx) maxGx = gx;
      if (gy > maxGy) maxGy = gy;

      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nx = gx + dx;
          const ny = gy + dy;
          if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
          const nIdx = ny * gw + nx;
          if (grid[nIdx] && !visited[nIdx]) {
            visited[nIdx] = 1;
            queue[tail++] = nIdx;
          }
        }
      }
    }

    boxes.push({
      minX: Math.max(0, minGx * step),
      minY: Math.max(0, minGy * step),
      maxX: Math.min(width - 1, (maxGx + 1) * step - 1),
      maxY: Math.min(height - 1, (maxGy + 1) * step - 1),
    });
  }

  // Merge nearby boxes if they fit together inside a single 512x512 native crop
  const merged = [];
  for (const box of boxes) {
    let absorbed = false;
    for (const m of merged) {
      const uMinX = Math.min(m.minX, box.minX);
      const uMinY = Math.min(m.minY, box.minY);
      const uMaxX = Math.max(m.maxX, box.maxX);
      const uMaxY = Math.max(m.maxY, box.maxY);
      if (uMaxX - uMinX <= 300 && uMaxY - uMinY <= 300) {
        m.minX = uMinX;
        m.minY = uMinY;
        m.maxX = uMaxX;
        m.maxY = uMaxY;
        absorbed = true;
        break;
      }
    }
    if (!absorbed) merged.push({ ...box });
  }
  return merged;
}

export function buildAutoCornerMaskCanvas(W, H) {
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  const shortSide = Math.min(W, H);
  const isLarge = W > 1024 && H > 1024;
  const wmSize = shortSide < 420 ? Math.max(20, Math.round(shortSide * 0.17)) : (isLarge ? 96 : 48);
  const margin = shortSide < 420 ? Math.max(8, Math.round(shortSide * 0.075)) : (isLarge ? 64 : 32);
  const pad = Math.max(6, Math.round(wmSize * 0.24));
  const x = Math.max(0, W - margin - wmSize - pad);
  const y = Math.max(0, H - margin - wmSize - pad);
  const w = Math.min(W - x, wmSize + pad * 2);
  const h = Math.min(H - y, wmSize + pad * 2);
  ctx.fillStyle = "rgba(239, 68, 68, 0.85)";
  ctx.fillRect(x, y, w, h);
  return c;
}

function computeCropRect(bounds, imgW, imgH) {
  const bw = bounds.maxX - bounds.minX + 1;
  const bh = bounds.maxY - bounds.minY + 1;
  // Prefer 1:1 square context window whenever possible so 512x512 LaMa input has zero aspect-ratio distortion
  const desired = Math.max(LAMA_SIZE, Math.ceil(Math.max(bw, bh) * 2.2));
  const minImgSide = Math.min(imgW, imgH);
  if (Math.max(bw, bh) * 1.35 <= minImgSide) {
    const sq = Math.min(minImgSide, desired);
    const cx = (bounds.minX + bounds.maxX) / 2;
    const cy = (bounds.minY + bounds.maxY) / 2;
    const x = Math.max(0, Math.min(imgW - sq, Math.round(cx - sq / 2)));
    const y = Math.max(0, Math.min(imgH - sq, Math.round(cy - sq / 2)));
    return { x, y, w: sq, h: sq };
  }
  const cropW = Math.min(imgW, desired);
  const cropH = Math.min(imgH, desired);
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cy = (bounds.minY + bounds.maxY) / 2;
  const x = Math.max(0, Math.min(imgW - cropW, Math.round(cx - cropW / 2)));
  const y = Math.max(0, Math.min(imgH - cropH, Math.round(cy - cropH / 2)));
  return { x, y, w: cropW, h: cropH };
}

function dilateBinaryMask(srcAlpha, w, h, radius = 2) {
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(h - 1, y + radius);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(w - 1, x + radius);
      let hit = 0;
      for (let ny = y0; ny <= y1 && !hit; ny++) {
        const row = ny * w;
        for (let nx = x0; nx <= x1; nx++) {
          if (srcAlpha[(row + nx) * 4 + 3] > 20) {
            hit = 1;
            break;
          }
        }
      }
      out[y * w + x] = hit;
    }
  }
  return out;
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
  const startedAt = performance.now();
  const W = imageBitmap.width;
  const H = imageBitmap.height;

  // Prepare original full-resolution canvas
  const origCanvas = document.createElement("canvas");
  origCanvas.width = W;
  origCanvas.height = H;
  const origCtx = origCanvas.getContext("2d", { willReadFrequently: true });
  origCtx.drawImage(imageBitmap, 0, 0, W, H);

  // Normalize mask to exact image dimensions & binarize alpha (0 or 255) so semi-transparent brush (0.72) blends 100%!
  const normMaskCanvas = document.createElement("canvas");
  normMaskCanvas.width = W;
  normMaskCanvas.height = H;
  const normMaskCtx = normMaskCanvas.getContext("2d", { willReadFrequently: true });
  normMaskCtx.drawImage(maskCanvas, 0, 0, W, H);
  const fullMaskImg = normMaskCtx.getImageData(0, 0, W, H);
  const fullMaskData = fullMaskImg.data;
  for (let i = 0; i < fullMaskData.length; i += 4) {
    if (fullMaskData[i + 3] > 20) {
      fullMaskData[i] = 255;
      fullMaskData[i + 1] = 255;
      fullMaskData[i + 2] = 255;
      fullMaskData[i + 3] = 255;
    } else {
      fullMaskData[i + 3] = 0;
    }
  }
  normMaskCtx.putImageData(fullMaskImg, 0, 0);

  const components = findMaskComponents(fullMaskData, W, H);
  if (!components.length) {
    throw new Error("EMPTY_MASK");
  }

  const { ort, session, provider } = await getLamaSession(modelUrl, wasmPath, signal, onProgress);
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

  const resultCanvas = document.createElement("canvas");
  resultCanvas.width = W;
  resultCanvas.height = H;
  const rctx = resultCanvas.getContext("2d", { willReadFrequently: true });
  rctx.drawImage(origCanvas, 0, 0);

  const img512 = document.createElement("canvas");
  img512.width = LAMA_SIZE;
  img512.height = LAMA_SIZE;
  const img512Ctx = img512.getContext("2d", { willReadFrequently: true });

  const mask512 = document.createElement("canvas");
  mask512.width = LAMA_SIZE;
  mask512.height = LAMA_SIZE;
  const mask512Ctx = mask512.getContext("2d", { willReadFrequently: true });

  const out512 = document.createElement("canvas");
  out512.width = LAMA_SIZE;
  out512.height = LAMA_SIZE;
  const octx = out512.getContext("2d");

  const area = LAMA_SIZE * LAMA_SIZE;
  const imgArr = new Float32Array(3 * area);
  const maskArr = new Float32Array(area);

  for (let cIdx = 0; cIdx < components.length; cIdx++) {
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
    const bounds = components[cIdx];
    const pct = Math.min(92, Math.round(60 + ((cIdx + 0.5) / components.length) * 32));
    onProgress?.({ stage: "infer", percent: pct, provider, regionDone: cIdx + 1, regionTotal: components.length });

    // Smart context crop around this component (using latest resultCanvas so adjacent regions stay seamless)
    const crop = computeCropRect(bounds, W, H);

    img512Ctx.clearRect(0, 0, LAMA_SIZE, LAMA_SIZE);
    img512Ctx.drawImage(resultCanvas, crop.x, crop.y, crop.w, crop.h, 0, 0, LAMA_SIZE, LAMA_SIZE);
    const rgba512 = img512Ctx.getImageData(0, 0, LAMA_SIZE, LAMA_SIZE).data;

    // Dilate mask in native crop pixel coordinates first so anti-aliased fringes are 100% covered regardless of crop scale
    const nativeMaskCanvas = document.createElement("canvas");
    nativeMaskCanvas.width = crop.w;
    nativeMaskCanvas.height = crop.h;
    const nmCtx = nativeMaskCanvas.getContext("2d", { willReadFrequently: true });
    nmCtx.drawImage(normMaskCanvas, crop.x, crop.y, crop.w, crop.h, 0, 0, crop.w, crop.h);
    const nmRgba = nmCtx.getImageData(0, 0, crop.w, crop.h).data;
    const coreNative = dilateBinaryMask(nmRgba, crop.w, crop.h, 2);
    const inpaintNative = dilateBinaryMask(
      (() => {
        const tmp = new Uint8Array(crop.w * crop.h * 4);
        for (let i = 0; i < coreNative.length; i++) tmp[i * 4 + 3] = coreNative[i] ? 255 : 0;
        return tmp;
      })(),
      crop.w,
      crop.h,
      2,
    ); // Total 4px outward dilation in native pixels for clean LaMa context

    const inpaintNativeCanvas = document.createElement("canvas");
    inpaintNativeCanvas.width = crop.w;
    inpaintNativeCanvas.height = crop.h;
    const inCtx = inpaintNativeCanvas.getContext("2d");
    const inImg = inCtx.createImageData(crop.w, crop.h);
    for (let i = 0; i < inpaintNative.length; i++) {
      if (inpaintNative[i]) {
        const i4 = i * 4;
        inImg.data[i4] = 255;
        inImg.data[i4 + 1] = 255;
        inImg.data[i4 + 2] = 255;
        inImg.data[i4 + 3] = 255;
      }
    }
    inCtx.putImageData(inImg, 0, 0);

    mask512Ctx.clearRect(0, 0, LAMA_SIZE, LAMA_SIZE);
    mask512Ctx.drawImage(inpaintNativeCanvas, 0, 0, crop.w, crop.h, 0, 0, LAMA_SIZE, LAMA_SIZE);
    const mRgba512 = mask512Ctx.getImageData(0, 0, LAMA_SIZE, LAMA_SIZE).data;

    for (let i = 0; i < area; i++) {
      imgArr[i] = rgba512[i * 4] / 255.0;
      imgArr[area + i] = rgba512[i * 4 + 1] / 255.0;
      imgArr[2 * area + i] = rgba512[i * 4 + 2] / 255.0;
      maskArr[i] = mRgba512[i * 4 + 3] > 20 ? 1.0 : 0.0;
    }

    const imgTensor = new ort.Tensor("float32", imgArr, [1, 3, LAMA_SIZE, LAMA_SIZE]);
    const maskTensor = new ort.Tensor("float32", maskArr, [1, 1, LAMA_SIZE, LAMA_SIZE]);
    let outputs = null;
    const oImg = octx.createImageData(LAMA_SIZE, LAMA_SIZE);
    try {
      outputs = await session.run({ image: imgTensor, mask: maskTensor });
      const outTensor = outputs.output || outputs[Object.keys(outputs)[0]];
      const outData = typeof outTensor.getData === "function" ? await outTensor.getData() : outTensor.data;
      for (let i = 0; i < area; i++) {
        oImg.data[i * 4] = Math.max(0, Math.min(255, Math.round(outData[i])));
        oImg.data[i * 4 + 1] = Math.max(0, Math.min(255, Math.round(outData[area + i])));
        oImg.data[i * 4 + 2] = Math.max(0, Math.min(255, Math.round(outData[2 * area + i])));
        oImg.data[i * 4 + 3] = 255;
      }
    } finally {
      imgTensor.dispose?.();
      maskTensor.dispose?.();
      for (const t of Object.values(outputs || {})) {
        t?.dispose?.();
      }
    }
    octx.putImageData(oImg, 0, 0);

    // Resize inpainted crop back to crop.w x crop.h and blend ONLY masked pixels onto resultCanvas.
    // Core painted stroke (+2px fringe) stays 100% opaque (a = 1.0, zero ghosting!), while outer 2..5px feathers smoothly into untouched original pixels.
    const patchCanvas = document.createElement("canvas");
    patchCanvas.width = crop.w;
    patchCanvas.height = crop.h;
    const pctx = patchCanvas.getContext("2d", { willReadFrequently: true });
    pctx.imageSmoothingEnabled = true;
    pctx.imageSmoothingQuality = "high";
    pctx.drawImage(out512, 0, 0, crop.w, crop.h);
    const patchData = pctx.getImageData(0, 0, crop.w, crop.h).data;

    const featherCanvas = document.createElement("canvas");
    featherCanvas.width = crop.w;
    featherCanvas.height = crop.h;
    const fctx = featherCanvas.getContext("2d", { willReadFrequently: true });
    fctx.filter = "blur(2.2px)";
    fctx.drawImage(inpaintNativeCanvas, 0, 0);
    const featherData = fctx.getImageData(0, 0, crop.w, crop.h).data;

    const cropOrigImg = rctx.getImageData(crop.x, crop.y, crop.w, crop.h);
    const dst = cropOrigImg.data;
    for (let i = 0; i < crop.w * crop.h; i++) {
      const a = coreNative[i] ? 1.0 : featherData[i * 4 + 3] / 255.0;
      if (a > 0.01) {
        const idx = i * 4;
        dst[idx] = Math.round(dst[idx] * (1 - a) + patchData[idx] * a);
        dst[idx + 1] = Math.round(dst[idx + 1] * (1 - a) + patchData[idx + 1] * a);
        dst[idx + 2] = Math.round(dst[idx + 2] * (1 - a) + patchData[idx + 2] * a);
      }
    }
    rctx.putImageData(cropOrigImg, crop.x, crop.y);
  }

  onProgress?.({ stage: "composite", percent: 96, provider });

  const [referenceBlob, resultBlob] = await Promise.all([
    canvasToBlob(origCanvas, "image/png"),
    canvasToBlob(resultCanvas, "image/png"),
  ]);

  onProgress?.({ stage: "done", percent: 100, provider });
  return {
    referenceBlob,
    resultBlob,
    provider,
    regionCount: components.length,
    elapsedMs: Math.round(performance.now() - startedAt),
  };
}
