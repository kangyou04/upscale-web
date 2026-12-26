let ortPromise = null;
let bgSessionState = null;
let bgBytesCache = null;
const BG_CACHE_NAME = "ai-studio-models-v3";
const MODEL_SIZE = 1024;
const IMAGENET_MEAN = [0.485, 0.456, 0.406];
const IMAGENET_STD = [0.229, 0.224, 0.225];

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

export async function fetchModelBytesWithCache(modelUrl, signal, onProgress) {
  if (bgBytesCache && bgBytesCache.url === modelUrl) {
    onProgress?.({ stage: "download", percent: 35 });
    return bgBytesCache.bytes;
  }
  let cache = null;
  try {
    if ("caches" in window) {
      cache = await caches.open(BG_CACHE_NAME);
      const cached = await cache.match(modelUrl);
      if (cached && cached.ok) {
        onProgress?.({ stage: "download", percent: 35 });
        const bytes = new Uint8Array(await cached.arrayBuffer());
        bgBytesCache = { url: modelUrl, bytes };
        return bytes;
      }
    }
  } catch {
    // Cache API unavailable; fall back to direct fetch.
  }

  const response = await fetch(modelUrl, { signal, mode: "cors" });
  if (!response.ok) {
    throw new Error(`Failed to fetch cutout model (${response.status})`);
  }

  const total = Number(response.headers.get("content-length") || 0);
  if (!response.body || !total) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    bgBytesCache = { url: modelUrl, bytes };
    try {
      await cache?.put(modelUrl, new Response(bytes, { headers: { "content-type": "application/octet-stream" } }));
    } catch {
      // Ignore storage quota errors.
    }
    onProgress?.({ stage: "download", percent: 35 });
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
    const pct = Math.min(38, Math.max(4, Math.round((loaded / total) * 38)));
    onProgress?.({
      stage: "download",
      percent: pct,
      loadedMb: (loaded / 1048576).toFixed(0),
      totalMb,
    });
  }

  if (loaded < bytes.length) {
    bytes = bytes.subarray(0, loaded);
  }

  bgBytesCache = { url: modelUrl, bytes };
  try {
    await cache?.put(modelUrl, new Response(bytes, { headers: { "content-type": "application/octet-stream" } }));
  } catch {
    // Ignore storage quota errors.
  }
  return bytes;
}

async function createSession(ort, bytes, preferredProvider) {
  const session = await ort.InferenceSession.create(bytes, {
    executionProviders: [preferredProvider],
    graphOptimizationLevel: "all",
  });
  return { ort, session, provider: preferredProvider };
}

async function getBgSession({ modelUrl, wasmPath, signal, onProgress, forceWasm = false }) {
  if (bgSessionState && bgSessionState.url === modelUrl && (!forceWasm || bgSessionState.provider === "wasm")) {
    return bgSessionState;
  }
  const ort = await getOrt(wasmPath);
  const bytes = await fetchModelBytesWithCache(modelUrl, signal, onProgress);
  onProgress?.({ stage: "init", percent: 44 });

  if (!forceWasm && typeof navigator !== "undefined" && navigator.gpu) {
    try {
      const created = await createSession(ort, bytes, "webgpu");
      bgSessionState = { ...created, url: modelUrl };
      return bgSessionState;
    } catch {
      // Fall through to WASM.
    }
  }
  const created = await createSession(ort, bytes, "wasm");
  bgSessionState = { ...created, url: modelUrl };
  return bgSessionState;
}

function canvasToPngBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("PNG encoding failed"));
    }, "image/png");
  });
}

function sigmoid(x) {
  if (x >= 0) {
    const z = Math.exp(-x);
    return 1 / (1 + z);
  }
  const z = Math.exp(x);
  return z / (1 + z);
}

export async function removeBackgroundInBrowser({ imageBitmap, modelUrl, wasmPath, signal, onProgress }) {
  const startedAt = performance.now();
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

  onProgress?.({ stage: "download", percent: 6 });
  let ctxState = await getBgSession({ modelUrl, wasmPath, signal, onProgress, forceWasm: false });
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

  onProgress?.({ stage: "infer", percent: 56 });

  const inputCanvas = document.createElement("canvas");
  inputCanvas.width = MODEL_SIZE;
  inputCanvas.height = MODEL_SIZE;
  const inputCtx = inputCanvas.getContext("2d", { willReadFrequently: true });
  inputCtx.imageSmoothingEnabled = true;
  inputCtx.imageSmoothingQuality = "high";
  inputCtx.drawImage(imageBitmap, 0, 0, MODEL_SIZE, MODEL_SIZE);

  const rgba = inputCtx.getImageData(0, 0, MODEL_SIZE, MODEL_SIZE).data;
  const area = MODEL_SIZE * MODEL_SIZE;
  const inputData = new Float32Array(3 * area);
  const useImageNetNorm = !String(modelUrl || "").toLowerCase().includes("ormbg");
  for (let i = 0; i < area; i += 1) {
    const p = i * 4;
    if (useImageNetNorm) {
      inputData[i] = (rgba[p] / 255 - IMAGENET_MEAN[0]) / IMAGENET_STD[0];
      inputData[area + i] = (rgba[p + 1] / 255 - IMAGENET_MEAN[1]) / IMAGENET_STD[1];
      inputData[2 * area + i] = (rgba[p + 2] / 255 - IMAGENET_MEAN[2]) / IMAGENET_STD[2];
    } else {
      inputData[i] = rgba[p] / 255;
      inputData[area + i] = rgba[p + 1] / 255;
      inputData[2 * area + i] = rgba[p + 2] / 255;
    }
  }

  let outputs;
  let tensor = null;
  try {
    const inputName = ctxState.session.inputNames[0];
    tensor = new ctxState.ort.Tensor("float32", inputData, [1, 3, MODEL_SIZE, MODEL_SIZE]);
    outputs = await ctxState.session.run({ [inputName]: tensor });
  } catch (err) {
    tensor?.dispose?.();
    tensor = null;
    if (ctxState.provider === "webgpu" && !signal?.aborted) {
      // Automatic fallback to WASM if WebGPU shader limits fail during OrtRun()
      ctxState = await getBgSession({ modelUrl, wasmPath, signal, onProgress, forceWasm: true });
      const inputName = ctxState.session.inputNames[0];
      tensor = new ctxState.ort.Tensor("float32", inputData, [1, 3, MODEL_SIZE, MODEL_SIZE]);
      outputs = await ctxState.session.run({ [inputName]: tensor });
    } else {
      throw err;
    }
  } finally {
    tensor?.dispose?.();
  }

  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

  onProgress?.({ stage: "infer", percent: 86 });
  const outputName = ctxState.session.outputNames[ctxState.session.outputNames.length - 1];
  const outTensor = outputs[outputName];
  let rawMask;
  try {
    rawMask = typeof outTensor.getData === "function" ? await outTensor.getData() : new Float32Array(outTensor.data);
  } finally {
    for (const t of Object.values(outputs || {})) {
      t?.dispose?.();
    }
  }

  const maskCanvas = document.createElement("canvas");
  maskCanvas.width = MODEL_SIZE;
  maskCanvas.height = MODEL_SIZE;
  const maskCtx = maskCanvas.getContext("2d");
  const maskImage = maskCtx.createImageData(MODEL_SIZE, MODEL_SIZE);

  // Detect whether output is raw logits (outside [0, 1]) vs probabilities
  let needsSigmoid = false;
  for (let i = 0; i < area; i += 64) {
    const v = rawMask[i];
    if (v < -0.05 || v > 1.05) {
      needsSigmoid = true;
      break;
    }
  }

  for (let i = 0; i < area; i += 1) {
    const prob = needsSigmoid ? sigmoid(rawMask[i]) : Math.max(0, Math.min(1, rawMask[i]));
    const a = Math.round(prob * 255);
    const p = i * 4;
    maskImage.data[p] = 255;
    maskImage.data[p + 1] = 255;
    maskImage.data[p + 2] = 255;
    maskImage.data[p + 3] = a;
  }
  maskCtx.putImageData(maskImage, 0, 0);

  const outW = imageBitmap.width;
  const outH = imageBitmap.height;

  const refCanvas = document.createElement("canvas");
  refCanvas.width = outW;
  refCanvas.height = outH;
  const refCtx = refCanvas.getContext("2d");
  refCtx.drawImage(imageBitmap, 0, 0, outW, outH);

  const outCanvas = document.createElement("canvas");
  outCanvas.width = outW;
  outCanvas.height = outH;
  const outCtx = outCanvas.getContext("2d");
  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = "high";
  outCtx.drawImage(imageBitmap, 0, 0, outW, outH);
  outCtx.globalCompositeOperation = "destination-in";
  outCtx.drawImage(maskCanvas, 0, 0, outW, outH);
  outCtx.globalCompositeOperation = "source-over";

  const [referenceBlob, resultBlob] = await Promise.all([canvasToPngBlob(refCanvas), canvasToPngBlob(outCanvas)]);
  onProgress?.({ stage: "done", percent: 100 });

  return {
    provider: ctxState.provider,
    elapsedMs: Math.round(performance.now() - startedAt),
    referenceBlob,
    resultBlob,
  };
}

export async function removeBackgroundOnServer({ file, signal, onProgress }) {
  const startedAt = performance.now();
  onProgress?.({ stage: "server", percent: 22 });

  const form = new FormData();
  form.append("file", file, file.name || "input.png");

  const res = await fetch("/api/remove-bg", {
    method: "POST",
    body: form,
    signal,
  });

  if (!res.ok) {
    const err = new Error(`AI 2.0 background removal failed (${res.status})`);
    err.code = res.status === 429 ? "AI20_DAILY_LIMIT" : "BG_SERVER_LIMIT";
    throw err;
  }

  onProgress?.({ stage: "server", percent: 84 });
  const resultBlob = await res.blob();

  const [srcBmp, resBmp] = await Promise.all([createImageBitmap(file), createImageBitmap(resultBlob)]);
  let referenceBlob;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = resBmp.width;
    canvas.height = resBmp.height;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(srcBmp, 0, 0, resBmp.width, resBmp.height);
    referenceBlob = await canvasToPngBlob(canvas);
  } finally {
    srcBmp.close?.();
    resBmp.close?.();
  }

  onProgress?.({ stage: "done", percent: 100 });
  return {
    provider: "AI 2.0",
    elapsedMs: Math.round(performance.now() - startedAt),
    referenceBlob,
    resultBlob,
  };
}
