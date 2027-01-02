// Zero Work Studio — Shared Browser ONNX Runtime, Model Cache & Remote Upload Fit Helper
// Deduplicates ORT loading, in-flight model downloads, WebGPU adapter checks, and transparency-safe upload fitting.

let ortPromise = null;
const inFlightDownloads = new Map();

export async function getOrt(wasmPath) {
  if (!ortPromise) {
    ortPromise = import("/vendor/ort/ort.webgpu.min.mjs")
      .then((mod) => {
        const ort = mod.default || mod;
        if (wasmPath) ort.env.wasm.wasmPaths = wasmPath;
        ort.env.wasm.numThreads = 1;
        ort.env.wasm.proxy = false;
        ort.env.logLevel = "error";
        return ort;
      })
      .catch((err) => {
        ortPromise = null;
        throw err;
      });
  }
  return ortPromise;
}

export async function hasWorkingWebGpu() {
  if (typeof navigator === "undefined" || !navigator.gpu) return false;
  try {
    return Boolean(await navigator.gpu.requestAdapter());
  } catch {
    return false;
  }
}

export async function fetchCachedModelBytes({
  cacheName,
  url,
  signal,
  onProgress,
  progressMaxPct = 40,
  cachedPct = 35,
  errorLabel = "model",
  progressStage = "download",
  extraProgress = null,
}) {
  let cache = null;
  try {
    if (typeof window !== "undefined" && "caches" in window) {
      cache = await caches.open(cacheName);
      const cached = await cache.match(url);
      if (cached && cached.ok) {
        onProgress?.({ stage: progressStage, percent: cachedPct, ...(extraProgress || {}) });
        return new Uint8Array(await cached.arrayBuffer());
      }
    }
  } catch {
    // Cache API unavailable; fall back to direct fetch.
  }

  // Deduplicate concurrent downloads of the same model URL unless caller passes its own abort signal
  const canShare = !signal && inFlightDownloads.has(url);
  if (canShare) {
    const sharedBytes = await inFlightDownloads.get(url);
    onProgress?.({ stage: progressStage, percent: cachedPct, ...(extraProgress || {}) });
    return sharedBytes;
  }

  const downloadTask = (async () => {
    const response = await fetch(url, { signal, mode: "cors" });
    if (!response.ok) {
      throw new Error(`Failed to fetch ${errorLabel} (${response.status})`);
    }
    const total = Number(response.headers.get("content-length") || 0);
    if (!response.body || !total) {
      const bytes = new Uint8Array(await response.arrayBuffer());
      try {
        await cache?.put(url, new Response(bytes, { headers: { "content-type": "application/octet-stream" } }));
      } catch {}
      onProgress?.({ stage: progressStage, percent: cachedPct, ...(extraProgress || {}) });
      return bytes;
    }

    const reader = response.body.getReader();
    let bytes = new Uint8Array(total);
    let loaded = 0;
    const totalMb = (total / 1048576).toFixed(0);
    try {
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
        const pct = Math.min(progressMaxPct, Math.max(4, Math.round((loaded / total) * progressMaxPct)));
        onProgress?.({
          stage: progressStage,
          percent: pct,
          loaded,
          total,
          loadedMb: (loaded / 1048576).toFixed(0),
          totalMb,
          ...(extraProgress || {}),
        });
      }
    } finally {
      try { reader.releaseLock(); } catch {}
    }
    if (loaded < bytes.length) {
      bytes = bytes.subarray(0, loaded);
    }
    try {
      await cache?.put(url, new Response(bytes, { headers: { "content-type": "application/octet-stream" } }));
    } catch {}
    return bytes;
  })();

  if (!signal) {
    inFlightDownloads.set(url, downloadTask);
    downloadTask.finally(() => inFlightDownloads.delete(url));
  }
  return downloadTask;
}

export function canvasToBlob(canvas, type = "image/png", quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error(`Failed to encode ${type} output.`));
    }, type, quality);
  });
}

function detectCanvasAlpha(canvas) {
  try {
    const sampleSide = Math.min(256, Math.max(1, Math.max(canvas.width, canvas.height)));
    const ratio = sampleSide / Math.max(1, Math.max(canvas.width, canvas.height));
    const sw = Math.max(1, Math.round(canvas.width * ratio));
    const sh = Math.max(1, Math.round(canvas.height * ratio));
    const probe = document.createElement("canvas");
    probe.width = sw;
    probe.height = sh;
    const pCtx = probe.getContext("2d", { willReadFrequently: true });
    pCtx.drawImage(canvas, 0, 0, sw, sh);
    const data = pCtx.getImageData(0, 0, sw, sh).data;
    probe.width = 0;
    probe.height = 0;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] < 250) return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function buildReferenceBlobFromResult(sourceFile, resultBlob) {
  const [srcBmp, resBmp] = await Promise.all([createImageBitmap(sourceFile), createImageBitmap(resultBlob)]);
  const canvas = document.createElement("canvas");
  try {
    canvas.width = resBmp.width;
    canvas.height = resBmp.height;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(srcBmp, 0, 0, resBmp.width, resBmp.height);
    return await canvasToBlob(canvas, "image/png");
  } finally {
    srcBmp.close?.();
    resBmp.close?.();
    canvas.width = 0;
    canvas.height = 0;
  }
}

// Fits an image safely under remote GPU resolution & byte limits while preserving alpha transparency (never flattening transparent PNG to opaque JPEG).
export async function fitFileForRemoteUpload(
  file,
  { maxInputSide = 4096, maxBytes = 18 * 1024 * 1024, hardLimitBytes = 20 * 1024 * 1024 } = {},
) {
  let bmp;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    if (file.size > hardLimitBytes) {
      const err = new Error("Upload exceeds 20MB remote GPU cap.");
      err.code = "GPU_UPLOAD_SIZE";
      throw err;
    }
    return file;
  }

  try {
    const longest = Math.max(bmp.width, bmp.height);
    if (longest <= maxInputSide && file.size <= maxBytes) {
      return file;
    }

    let targetSide = Math.min(longest, maxInputSide);
    const stem = (file.name || "input").replace(/\.[^.]+$/, "");

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const ratio = targetSide / longest;
      const w = Math.max(1, Math.round(bmp.width * ratio));
      const h = Math.max(1, Math.round(bmp.height * ratio));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(bmp, 0, 0, w, h);

      const hasAlpha = file.type !== "image/jpeg" && detectCanvasAlpha(canvas);
      let blob = null;
      let mime = "image/png";
      let ext = ".png";

      if (hasAlpha) {
        // Keep full alpha transparency: try PNG first, then high-quality transparent WebP (never opaque JPEG!)
        blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
        if (!blob || blob.size > maxBytes) {
          const webpBlob = await new Promise((resolve) => canvas.toBlob(resolve, "image/webp", 0.94));
          if (webpBlob && webpBlob.size < (blob?.size || Infinity)) {
            blob = webpBlob;
            mime = "image/webp";
            ext = ".webp";
          }
        }
      } else {
        const preferJpeg = file.type === "image/jpeg";
        blob = await new Promise((resolve) =>
          canvas.toBlob(resolve, preferJpeg ? "image/jpeg" : "image/png", preferJpeg ? 0.95 : undefined),
        );
        mime = preferJpeg ? "image/jpeg" : "image/png";
        ext = preferJpeg ? ".jpg" : ".png";
        if (!blob || blob.size > maxBytes) {
          blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
          mime = "image/jpeg";
          ext = ".jpg";
        }
      }

      canvas.width = 0;
      canvas.height = 0;

      if (blob && blob.size <= hardLimitBytes) {
        return new File([blob], `${stem}${ext}`, { type: mime });
      }
      // Re-scale down gently if still exceeding hard 20MB limit
      targetSide = Math.max(512, Math.round(targetSide * 0.78));
    }

    const err = new Error("Encoded image still exceeds 20MB remote GPU upload cap.");
    err.code = "GPU_UPLOAD_SIZE";
    throw err;
  } finally {
    bmp.close?.();
  }
}
