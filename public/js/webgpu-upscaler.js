import { canvasToBlob, fetchCachedModelBytes, getOrt, hasWorkingWebGpu } from "./ort-runtime.js";

const sessionCache = new Map();
const loadingPromises = new Map();
const UPSCALE_CACHE_NAME = "ai-studio-upscale-models-v1";

export async function probeBrowserAccelerator() {
  return (await hasWorkingWebGpu()) ? "webgpu" : "wasm";
}

export function fitDimensions(width, height, maxSide) {
  const longest = Math.max(width, height);
  if (longest <= maxSide) {
    return { width, height, resized: false };
  }
  const ratio = maxSide / longest;
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
    resized: true,
  };
}

async function fetchModelInput(modelUrl, signal, onProgress) {
  // Local same-origin models (/models/...) can be passed directly; remote HF models use shared cached stream fetch
  if (!/^https?:\/\//i.test(modelUrl)) return modelUrl;
  return fetchCachedModelBytes(modelUrl, {
    cacheName: UPSCALE_CACHE_NAME,
    signal,
    onProgress: (info) => {
      onProgress?.({
        stage: "download",
        percent: Math.min(18, Math.max(2, Math.round((info.ratio || 0) * 18))),
        loaded: info.loaded,
        total: info.total,
        loadedMb: info.loadedMb,
        totalMb: info.totalMb,
      });
    },
  });
}

async function getSession(modelUrl, wasmPath, signal, onProgress) {
  if (sessionCache.has(modelUrl)) {
    return sessionCache.get(modelUrl);
  }
  if (loadingPromises.has(modelUrl)) return loadingPromises.get(modelUrl);

  const p = (async () => {
    const ort = await getOrt(wasmPath);

    const modelSource = await fetchModelInput(modelUrl, signal, onProgress);
    const preferred = await probeBrowserAccelerator();
    const attempts = preferred === "webgpu" ? [["webgpu", "wasm"], ["wasm"]] : [["wasm"]];

    let lastError = null;
    for (const providers of attempts) {
      try {
        const session = await ort.InferenceSession.create(modelSource, {
          executionProviders: providers,
          graphOptimizationLevel: "all",
        });
        const entry = { session, provider: providers[0], ort };
        sessionCache.set(modelUrl, entry);
        return entry;
      } catch (err) {
        lastError = err;
      }
    }
    throw lastError || new Error("Failed to initialize ONNX Runtime session.");
  })();

  loadingPromises.set(modelUrl, p);
  try {
    return await p;
  } finally {
    loadingPromises.delete(modelUrl);
  }
}

function rgbaToNchwFloat32(rgba, width, height) {
  const pixels = width * height;
  const data = new Float32Array(3 * pixels);
  for (let i = 0; i < pixels; i += 1) {
    const base = i * 4;
    data[i] = rgba[base] / 255;
    data[pixels + i] = rgba[base + 1] / 255;
    data[2 * pixels + i] = rgba[base + 2] / 255;
  }
  return data;
}

// Cosine feather ramp weight in [0.001, 1.0] for seamless overlap blending across tiles
function buildFeatherWeights(len, fadeLeft, fadeRight) {
  const w = new Float32Array(len);
  w.fill(1.0);
  if (fadeLeft > 0) {
    const fl = Math.min(fadeLeft, len);
    for (let i = 0; i < fl; i += 1) {
      const t = (i + 0.5) / fl;
      w[i] = Math.min(w[i], 0.5 - 0.5 * Math.cos(t * Math.PI));
    }
  }
  if (fadeRight > 0) {
    const fr = Math.min(fadeRight, len);
    for (let i = 0; i < fr; i += 1) {
      const t = (i + 0.5) / fr;
      const idx = len - 1 - i;
      w[idx] = Math.min(w[idx], 0.5 - 0.5 * Math.cos(t * Math.PI));
    }
  }
  return w;
}

function drawResizedCanvas(sourceCanvas, width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(sourceCanvas, 0, 0, width, height);
  return canvas;
}

export function getDevicePerfProfile() {
  if (typeof navigator === "undefined") {
    return { isMobile: false, isConstrained: false, lowMemory: false, maxOutputSide: 6144, maxOutputPixels: 40_000_000 };
  }
  const ua = navigator.userAgent || "";
  const isMobile = /iPhone|iPad|iPod|Android|Mobile/i.test(ua);
  const isSafari = /Safari/i.test(ua) && !/Chrome|Chromium|Edg/i.test(ua);
  const mem = Number(navigator.deviceMemory || 0);
  const cores = Number(navigator.hardwareConcurrency || 0);
  const lowMemory = (mem > 0 && mem <= 4) || (isMobile && cores > 0 && cores <= 4);
  const isConstrained = isMobile || isSafari || lowMemory;
  return {
    isMobile,
    isConstrained,
    lowMemory,
    maxOutputSide: isConstrained ? 4096 : 6144,
    maxOutputPixels: lowMemory ? 12_000_000 : isConstrained ? 16_000_000 : 40_000_000,
  };
}

export function resolveAutoTileSize(provider) {
  const { isConstrained, lowMemory } = getDevicePerfProfile();
  if (provider === "webgpu") {
    if (lowMemory) return 112;
    if (isConstrained) return 128;
    return 192;
  }
  if (lowMemory) return 64;
  return isConstrained ? 80 : 96;
}

export function computeSafeWebGpuDimensions(
  width,
  height,
  maxInputSide = 1536,
  scale = 4,
  modelScale = 4,
  profileOverride = null,
) {
  const profile = profileOverride || getDevicePerfProfile();
  const constrained = Boolean(profile.isConstrained || profile.isMobile || profile.isSafari || profile.lowMemory || profile.isLowMemory);
  let effectiveMax = maxInputSide;
  let deviceClamped = false;
  if (constrained) {
    const safeCap = Math.max(256, Math.floor((profile.maxOutputSide || 4096) / Math.max(1, modelScale)));
    if (safeCap < effectiveMax) {
      effectiveMax = safeCap;
    }
  }
  let fitted = fitDimensions(width, height, effectiveMax);
  if (constrained) {
    const outPixels = fitted.width * modelScale * fitted.height * modelScale;
    const maxPixels = profile.maxOutputPixels || 16_000_000;
    if (outPixels > maxPixels) {
      const shrink = Math.sqrt(maxPixels / outPixels);
      fitted = {
        width: Math.max(1, Math.floor(fitted.width * shrink)),
        height: Math.max(1, Math.floor(fitted.height * shrink)),
        resized: true,
      };
    }
    const desktopFitted = fitDimensions(width, height, maxInputSide);
    deviceClamped = fitted.width < desktopFitted.width || fitted.height < desktopFitted.height;
  }
  return {
    inputWidth: fitted.width,
    inputHeight: fitted.height,
    outputWidth: fitted.width * scale,
    outputHeight: fitted.height * scale,
    resized: fitted.resized,
    deviceClamped,
  };
}

export async function upscaleInBrowser({
  imageBitmap,
  scale,
  modelUrl,
  wasmPath,
  maxInputSide = 1536,
  photoStyle = "sharp",
  signal,
  onProgress,
}) {
  const startedAt = performance.now();
  onProgress?.({ stage: "init", percent: 5, done: 0, total: 1 });

  const { session, provider, ort } = await getSession(modelUrl, wasmPath, signal, onProgress);
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

  const modelScale = 4;
  const safePlan = computeSafeWebGpuDimensions(imageBitmap.width, imageBitmap.height, maxInputSide, scale, modelScale);
  const fitted = { width: safePlan.inputWidth, height: safePlan.inputHeight, resized: safePlan.resized };
  const srcCanvas = document.createElement("canvas");
  srcCanvas.width = fitted.width;
  srcCanvas.height = fitted.height;
  const srcCtx = srcCanvas.getContext("2d", { willReadFrequently: true });
  srcCtx.imageSmoothingEnabled = true;
  srcCtx.imageSmoothingQuality = "high";
  srcCtx.drawImage(imageBitmap, 0, 0, fitted.width, fitted.height);

  // Preserve alpha channel & extrapolate foreground edge RGB into transparent pixels to prevent black border halos
  let alphaCanvas = null;
  const fullSrcImg = srcCtx.getImageData(0, 0, fitted.width, fitted.height);
  const fullSrcData = fullSrcImg.data;
  let hasTransparency = false;
  for (let i = 3; i < fullSrcData.length; i += 4) {
    if (fullSrcData[i] < 255) {
      hasTransparency = true;
      break;
    }
  }
  if (hasTransparency) {
    alphaCanvas = document.createElement("canvas");
    alphaCanvas.width = fitted.width;
    alphaCanvas.height = fitted.height;
    const alphaCtx = alphaCanvas.getContext("2d");
    const alphaImg = alphaCtx.createImageData(fitted.width, fitted.height);
    const ad = alphaImg.data;
    const sw = fitted.width;
    const sh = fitted.height;
    const known = new Uint8Array(sw * sh);
    for (let p = 0; p < sw * sh; p += 1) {
      const i4 = p * 4;
      const a = fullSrcData[i4 + 3];
      ad[i4] = 255;
      ad[i4 + 1] = 255;
      ad[i4 + 2] = 255;
      ad[i4 + 3] = a;
      if (a >= 16) {
        known[p] = 1;
        fullSrcData[i4 + 3] = 255;
      }
    }
    alphaCtx.putImageData(alphaImg, 0, 0);

    // 6-pass 4-neighbor RGB dilation into transparent pixels eliminates dark fringe bleeding during 4x CNN tiling
    for (let pass = 0; pass < 6; pass += 1) {
      const newlyFilled = [];
      for (let y = 0; y < sh; y += 1) {
        const row = y * sw;
        for (let x = 0; x < sw; x += 1) {
          const p = row + x;
          if (known[p]) continue;
          let rSum = 0, gSum = 0, bSum = 0, cnt = 0;
          if (x > 0 && known[p - 1]) { const k = (p - 1) * 4; rSum += fullSrcData[k]; gSum += fullSrcData[k + 1]; bSum += fullSrcData[k + 2]; cnt++; }
          if (x + 1 < sw && known[p + 1]) { const k = (p + 1) * 4; rSum += fullSrcData[k]; gSum += fullSrcData[k + 1]; bSum += fullSrcData[k + 2]; cnt++; }
          if (y > 0 && known[p - sw]) { const k = (p - sw) * 4; rSum += fullSrcData[k]; gSum += fullSrcData[k + 1]; bSum += fullSrcData[k + 2]; cnt++; }
          if (y + 1 < sh && known[p + sw]) { const k = (p + sw) * 4; rSum += fullSrcData[k]; gSum += fullSrcData[k + 1]; bSum += fullSrcData[k + 2]; cnt++; }
          if (cnt > 0) {
            const i4 = p * 4;
            fullSrcData[i4] = Math.round(rSum / cnt);
            fullSrcData[i4 + 1] = Math.round(gSum / cnt);
            fullSrcData[i4 + 2] = Math.round(bSum / cnt);
            fullSrcData[i4 + 3] = 255;
            newlyFilled.push(p);
          }
        }
      }
      if (!newlyFilled.length) break;
      for (let j = 0; j < newlyFilled.length; j += 1) known[newlyFilled[j]] = 1;
    }
    for (let p = 0; p < sw * sh; p += 1) {
      if (!known[p]) {
        const i4 = p * 4;
        fullSrcData[i4] = 128;
        fullSrcData[i4 + 1] = 128;
        fullSrcData[i4 + 2] = 128;
        fullSrcData[i4 + 3] = 255;
      }
    }
    srcCtx.putImageData(fullSrcImg, 0, 0);
  }

  // Adaptive tile size tuned for device RAM / mobile WebGPU / WASM + cosine-feathered overlap blending
  const tileSize = resolveAutoTileSize(provider);
  const overlap = 16;
  const step = tileSize - overlap;

  const xs = [];
  for (let x = 0; x < fitted.width; x += step) {
    const x0 = Math.max(0, Math.min(x, fitted.width - tileSize));
    if (!xs.length || xs[xs.length - 1] !== x0) xs.push(x0);
    if (x0 + tileSize >= fitted.width) break;
  }
  const ys = [];
  for (let y = 0; y < fitted.height; y += step) {
    const y0 = Math.max(0, Math.min(y, fitted.height - tileSize));
    if (!ys.length || ys[ys.length - 1] !== y0) ys.push(y0);
    if (y0 + tileSize >= fitted.height) break;
  }
  const totalTiles = xs.length * ys.length;

  const fullW = fitted.width * modelScale;
  const fullH = fitted.height * modelScale;
  const accRgb = new Float32Array(fullW * fullH * 3);
  const accW = new Float32Array(fullW * fullH);

  const inputName = session.inputNames[0];
  const outputName = session.outputNames[0];
  let doneTiles = 0;

  for (let yi = 0; yi < ys.length; yi += 1) {
    for (let xi = 0; xi < xs.length; xi += 1) {
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

      const x0 = xs[xi];
      const y0 = ys[yi];
      const x1 = Math.min(x0 + tileSize, fitted.width);
      const y1 = Math.min(y0 + tileSize, fitted.height);
      const pw = x1 - x0;
      const ph = y1 - y0;

      const tilePixels = srcCtx.getImageData(x0, y0, pw, ph).data;
      const inputTensor = new ort.Tensor("float32", rgbaToNchwFloat32(tilePixels, pw, ph), [1, 3, ph, pw]);

      let outputs;
      try {
        outputs = await session.run({ [inputName]: inputTensor });
        const outTensor = outputs[outputName];
        const outData = await outTensor.getData();

        const outW = pw * modelScale;
        const outH = ph * modelScale;
        const plane = outW * outH;
        const fadePx = overlap * modelScale;
        const wx = buildFeatherWeights(outW, xi > 0 ? fadePx : 0, xi < xs.length - 1 ? fadePx : 0);
        const wy = buildFeatherWeights(outH, yi > 0 ? fadePx : 0, yi < ys.length - 1 ? fadePx : 0);

        const dstBaseX = x0 * modelScale;
        const dstBaseY = y0 * modelScale;
        for (let y = 0; y < outH; y += 1) {
          const wRow = wy[y];
          const srcRow = y * outW;
          const dstRow = (dstBaseY + y) * fullW + dstBaseX;
          for (let x = 0; x < outW; x += 1) {
            const w = wRow * wx[x];
            const sIdx = srcRow + x;
            const dIdx = dstRow + x;
            const d3 = dIdx * 3;
            accRgb[d3] += outData[sIdx] * w;
            accRgb[d3 + 1] += outData[plane + sIdx] * w;
            accRgb[d3 + 2] += outData[2 * plane + sIdx] * w;
            accW[dIdx] += w;
          }
        }
      } finally {
        inputTensor.dispose?.();
        if (outputs) {
          for (const tensor of Object.values(outputs)) {
            tensor?.dispose?.();
          }
        }
      }

      doneTiles += 1;
      const percent = Math.min(96, Math.round(18 + (doneTiles / totalTiles) * 78));
      onProgress?.({ stage: "tile", percent, done: doneTiles, total: totalTiles, provider });
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  const fullOutCanvas = document.createElement("canvas");
  fullOutCanvas.width = fullW;
  fullOutCanvas.height = fullH;
  const fullOutCtx = fullOutCanvas.getContext("2d");
  const outImg = fullOutCtx.createImageData(fullW, fullH);
  const rgbaOut = outImg.data;
  const totalPx = fullW * fullH;
  for (let i = 0; i < totalPx; i += 1) {
    const invW = accW[i] > 1e-6 ? 1 / accW[i] : 1;
    const i3 = i * 3;
    const i4 = i * 4;
    const r = accRgb[i3] * invW;
    const g = accRgb[i3 + 1] * invW;
    const b = accRgb[i3 + 2] * invW;
    rgbaOut[i4] = r <= 0 ? 0 : r >= 1 ? 255 : Math.round(r * 255);
    rgbaOut[i4 + 1] = g <= 0 ? 0 : g >= 1 ? 255 : Math.round(g * 255);
    rgbaOut[i4 + 2] = b <= 0 ? 0 : b >= 1 ? 255 : Math.round(b * 255);
    rgbaOut[i4 + 3] = 255;
  }
  fullOutCtx.putImageData(outImg, 0, 0);
  if (alphaCanvas) {
    fullOutCtx.save();
    fullOutCtx.imageSmoothingEnabled = true;
    fullOutCtx.imageSmoothingQuality = "high";
    fullOutCtx.globalCompositeOperation = "destination-in";
    fullOutCtx.drawImage(alphaCanvas, 0, 0, fullW, fullH);
    fullOutCtx.restore();
  }

  const finalWidth = fitted.width * scale;
  const finalHeight = fitted.height * scale;
  const resultCanvas =
    scale === modelScale ? fullOutCanvas : drawResizedCanvas(fullOutCanvas, finalWidth, finalHeight);
  if (photoStyle === "natural") {
    // The padded RGB source is opaque. Keep the output alpha mask exactly once.
    const ctx = resultCanvas.getContext("2d");
    ctx.save();
    ctx.globalCompositeOperation = "source-atop";
    ctx.globalAlpha = 0.35;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(srcCanvas, 0, 0, finalWidth, finalHeight);
    ctx.restore();
  }
  const referenceSource = alphaCanvas ? (() => {
    const cleanOrig = document.createElement("canvas");
    cleanOrig.width = fitted.width;
    cleanOrig.height = fitted.height;
    const cctx = cleanOrig.getContext("2d");
    cctx.imageSmoothingEnabled = true;
    cctx.imageSmoothingQuality = "high";
    cctx.drawImage(imageBitmap, 0, 0, fitted.width, fitted.height);
    return cleanOrig;
  })() : srcCanvas;
  const referenceCanvas = drawResizedCanvas(referenceSource, finalWidth, finalHeight);

  const [resultBlob, referenceBlob] = await Promise.all([
    canvasToBlob(resultCanvas),
    canvasToBlob(referenceCanvas),
  ]);

  // Release large canvas backing stores promptly to avoid mobile Safari OOM
  srcCanvas.width = 0;
  srcCanvas.height = 0;
  fullOutCanvas.width = 0;
  fullOutCanvas.height = 0;
  if (resultCanvas !== fullOutCanvas) {
    resultCanvas.width = 0;
    resultCanvas.height = 0;
  }
  if (referenceSource !== srcCanvas) {
    referenceSource.width = 0;
    referenceSource.height = 0;
  }
  referenceCanvas.width = 0;
  referenceCanvas.height = 0;
  if (alphaCanvas) {
    alphaCanvas.width = 0;
    alphaCanvas.height = 0;
  }

  onProgress?.({ stage: "done", percent: 100, done: totalTiles, total: totalTiles, provider });

  return {
    provider,
    inputWidth: fitted.width,
    inputHeight: fitted.height,
    outputWidth: finalWidth,
    outputHeight: finalHeight,
    resizedInput: fitted.resized,
    elapsedMs: Math.round(performance.now() - startedAt),
    referenceBlob,
    resultBlob,
  };
}
