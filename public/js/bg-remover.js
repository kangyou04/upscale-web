let ortPromise = null;
let bgSessionPromise = null;
const BG_CACHE_NAME = "ai-studio-models-v1";
const ISNET_SIZE = 1024;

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

async function fetchModelBytesWithCache(modelUrl, signal, onProgress) {
  let cache = null;
  try {
    if ("caches" in window) {
      cache = await caches.open(BG_CACHE_NAME);
      const cached = await cache.match(modelUrl);
      if (cached && cached.ok) {
        onProgress?.({ stage: "download", percent: 30 });
        return new Uint8Array(await cached.arrayBuffer());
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
    const buf = new Uint8Array(await response.arrayBuffer());
    try {
      await cache?.put(modelUrl, new Response(buf, { headers: { "content-type": "application/octet-stream" } }));
    } catch {
      // Ignore storage quota errors.
    }
    onProgress?.({ stage: "download", percent: 35 });
    return buf;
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
    const pct = Math.min(35, Math.max(4, Math.round((loaded / total) * 35)));
    onProgress?.({ stage: "download", percent: pct });
  }

  const bytes = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    await cache?.put(modelUrl, new Response(bytes, { headers: { "content-type": "application/octet-stream" } }));
  } catch {
    // Ignore storage quota errors.
  }
  return bytes;
}

async function getBgSession({ modelUrl, wasmPath, signal, onProgress }) {
  if (bgSessionPromise) {
    return bgSessionPromise;
  }
  bgSessionPromise = (async () => {
    const ort = await getOrt(wasmPath);
    const bytes = await fetchModelBytesWithCache(modelUrl, signal, onProgress);
    onProgress?.({ stage: "init", percent: 42 });
    const session = await ort.InferenceSession.create(bytes, {
      executionProviders: ["wasm"],
      graphOptimizationLevel: "all",
    });
    return { ort, session };
  })().catch((err) => {
    bgSessionPromise = null;
    throw err;
  });
  return bgSessionPromise;
}

function canvasToPngBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("PNG encoding failed"));
    }, "image/png");
  });
}

export async function removeBackgroundInBrowser({ imageBitmap, modelUrl, wasmPath, signal, onProgress }) {
  const startedAt = performance.now();
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

  onProgress?.({ stage: "download", percent: 6 });
  const { ort, session } = await getBgSession({ modelUrl, wasmPath, signal, onProgress });
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

  onProgress?.({ stage: "infer", percent: 55 });

  // Prepare 1024x1024 normalized input tensor: (pixel - 128) / 256
  const inputCanvas = document.createElement("canvas");
  inputCanvas.width = ISNET_SIZE;
  inputCanvas.height = ISNET_SIZE;
  const inputCtx = inputCanvas.getContext("2d", { willReadFrequently: true });
  inputCtx.imageSmoothingEnabled = true;
  inputCtx.imageSmoothingQuality = "high";
  inputCtx.drawImage(imageBitmap, 0, 0, ISNET_SIZE, ISNET_SIZE);

  const rgba = inputCtx.getImageData(0, 0, ISNET_SIZE, ISNET_SIZE).data;
  const area = ISNET_SIZE * ISNET_SIZE;
  const inputData = new Float32Array(3 * area);
  for (let i = 0; i < area; i += 1) {
    const p = i * 4;
    inputData[i] = (rgba[p] - 128) / 256;
    inputData[area + i] = (rgba[p + 1] - 128) / 256;
    inputData[2 * area + i] = (rgba[p + 2] - 128) / 256;
  }

  const inputName = session.inputNames[0];
  const outputName = session.outputNames[0];
  const tensor = new ort.Tensor("float32", inputData, [1, 3, ISNET_SIZE, ISNET_SIZE]);

  const outputs = await session.run({ [inputName]: tensor });
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

  onProgress?.({ stage: "infer", percent: 84 });
  const maskData = outputs[outputName].data;

  // Normalize mask range safely to 0..255
  let minVal = Infinity;
  let maxVal = -Infinity;
  for (let i = 0; i < area; i += 1) {
    const v = maskData[i];
    if (v < minVal) minVal = v;
    if (v > maxVal) maxVal = v;
  }
  const span = maxVal - minVal > 1e-6 ? maxVal - minVal : 1;

  const maskCanvas = document.createElement("canvas");
  maskCanvas.width = ISNET_SIZE;
  maskCanvas.height = ISNET_SIZE;
  const maskCtx = maskCanvas.getContext("2d");
  const maskImage = maskCtx.createImageData(ISNET_SIZE, ISNET_SIZE);
  for (let i = 0; i < area; i += 1) {
    const norm = Math.max(0, Math.min(1, (maskData[i] - minVal) / span));
    const a = Math.round(norm * 255);
    const p = i * 4;
    maskImage.data[p] = 255;
    maskImage.data[p + 1] = 255;
    maskImage.data[p + 2] = 255;
    maskImage.data[p + 3] = a;
  }
  maskCtx.putImageData(maskImage, 0, 0);

  // Composite smooth alpha mask onto original resolution image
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
    provider: "browser",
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
    err.code = "BG_SERVER_LIMIT";
    throw err;
  }

  onProgress?.({ stage: "server", percent: 84 });
  const resultBlob = await res.blob();

  // Match reference bitmap dimensions to output so compare slider & 1:1 loupe align cleanly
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
