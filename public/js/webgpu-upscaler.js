import * as ort from "/vendor/ort/ort.webgpu.min.mjs";

let cachedSession = null;
let cachedProvider = null;
let loadingPromise = null;

export async function probeBrowserAccelerator() {
  if (typeof navigator !== "undefined" && "gpu" in navigator && navigator.gpu) {
    try {
      const adapter = await navigator.gpu.requestAdapter();
      if (adapter) return "webgpu";
    } catch {
      // Fall through to WASM.
    }
  }
  return "wasm";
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

async function getSession(modelUrl, wasmPath) {
  if (cachedSession) {
    return { session: cachedSession, provider: cachedProvider };
  }
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    ort.env.wasm.wasmPaths = wasmPath;
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.simd = true;

    const preferred = await probeBrowserAccelerator();
    const attempts = preferred === "webgpu" ? [["webgpu", "wasm"], ["wasm"]] : [["wasm"]];

    let lastError = null;
    for (const providers of attempts) {
      try {
        const session = await ort.InferenceSession.create(modelUrl, {
          executionProviders: providers,
          graphOptimizationLevel: "all",
        });
        cachedSession = session;
        cachedProvider = providers[0];
        return { session, provider: cachedProvider };
      } catch (err) {
        lastError = err;
      }
    }
    throw lastError || new Error("Failed to initialize ONNX Runtime session.");
  })();

  try {
    return await loadingPromise;
  } finally {
    loadingPromise = null;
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

function nchwCropToImageData(outputData, outW, outH, cropX, cropY, cropW, cropH) {
  const plane = outW * outH;
  const rgba = new Uint8ClampedArray(cropW * cropH * 4);
  for (let y = 0; y < cropH; y += 1) {
    const srcRow = (cropY + y) * outW;
    const dstRow = y * cropW;
    for (let x = 0; x < cropW; x += 1) {
      const srcIdx = srcRow + cropX + x;
      const dstIdx = (dstRow + x) * 4;
      const r = outputData[srcIdx];
      const g = outputData[plane + srcIdx];
      const b = outputData[2 * plane + srcIdx];
      rgba[dstIdx] = r <= 0 ? 0 : r >= 1 ? 255 : Math.round(r * 255);
      rgba[dstIdx + 1] = g <= 0 ? 0 : g >= 1 ? 255 : Math.round(g * 255);
      rgba[dstIdx + 2] = b <= 0 ? 0 : b >= 1 ? 255 : Math.round(b * 255);
      rgba[dstIdx + 3] = 255;
    }
  }
  return new ImageData(rgba, cropW, cropH);
}

function canvasToBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Failed to encode PNG output."));
    }, "image/png");
  });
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

export async function upscaleInBrowser({
  imageBitmap,
  scale,
  modelUrl,
  wasmPath,
  maxInputSide = 1536,
  signal,
  onProgress,
}) {
  const startedAt = performance.now();
  onProgress?.({ stage: "init", percent: 5, done: 0, total: 1 });

  const { session, provider } = await getSession(modelUrl, wasmPath);
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

  const fitted = fitDimensions(imageBitmap.width, imageBitmap.height, maxInputSide);
  const srcCanvas = document.createElement("canvas");
  srcCanvas.width = fitted.width;
  srcCanvas.height = fitted.height;
  const srcCtx = srcCanvas.getContext("2d", { willReadFrequently: true });
  srcCtx.imageSmoothingEnabled = true;
  srcCtx.imageSmoothingQuality = "high";
  srcCtx.drawImage(imageBitmap, 0, 0, fitted.width, fitted.height);

  const modelScale = 4;
  const tileSize = provider === "webgpu" ? 128 : 96;
  const pad = 12;

  const xCount = Math.ceil(fitted.width / tileSize);
  const yCount = Math.ceil(fitted.height / tileSize);
  const totalTiles = xCount * yCount;

  const fullOutCanvas = document.createElement("canvas");
  fullOutCanvas.width = fitted.width * modelScale;
  fullOutCanvas.height = fitted.height * modelScale;
  const fullOutCtx = fullOutCanvas.getContext("2d");

  const inputName = session.inputNames[0];
  const outputName = session.outputNames[0];
  let doneTiles = 0;

  for (let ty = 0; ty < yCount; ty += 1) {
    for (let tx = 0; tx < xCount; tx += 1) {
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

      const x0 = tx * tileSize;
      const y0 = ty * tileSize;
      const x1 = Math.min(x0 + tileSize, fitted.width);
      const y1 = Math.min(y0 + tileSize, fitted.height);

      const px0 = Math.max(0, x0 - pad);
      const py0 = Math.max(0, y0 - pad);
      const px1 = Math.min(fitted.width, x1 + pad);
      const py1 = Math.min(fitted.height, y1 + pad);
      const pw = px1 - px0;
      const ph = py1 - py0;

      const tilePixels = srcCtx.getImageData(px0, py0, pw, ph).data;
      const inputTensor = new ort.Tensor("float32", rgbaToNchwFloat32(tilePixels, pw, ph), [1, 3, ph, pw]);

      let outputs;
      try {
        outputs = await session.run({ [inputName]: inputTensor });
        const outTensor = outputs[outputName];
        const outData = await outTensor.getData();

        const validX = (x0 - px0) * modelScale;
        const validY = (y0 - py0) * modelScale;
        const validW = (x1 - x0) * modelScale;
        const validH = (y1 - y0) * modelScale;

        const patch = nchwCropToImageData(outData, pw * modelScale, ph * modelScale, validX, validY, validW, validH);
        fullOutCtx.putImageData(patch, x0 * modelScale, y0 * modelScale);
      } finally {
        inputTensor.dispose?.();
        if (outputs) {
          for (const tensor of Object.values(outputs)) {
            tensor?.dispose?.();
          }
        }
      }

      doneTiles += 1;
      const percent = Math.min(96, Math.round(10 + (doneTiles / totalTiles) * 86));
      onProgress?.({ stage: "tile", percent, done: doneTiles, total: totalTiles, provider });
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  const finalWidth = fitted.width * scale;
  const finalHeight = fitted.height * scale;
  const resultCanvas =
    scale === modelScale ? fullOutCanvas : drawResizedCanvas(fullOutCanvas, finalWidth, finalHeight);
  const referenceCanvas = drawResizedCanvas(srcCanvas, finalWidth, finalHeight);

  const [resultBlob, referenceBlob] = await Promise.all([
    canvasToBlob(resultCanvas),
    canvasToBlob(referenceCanvas),
  ]);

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
