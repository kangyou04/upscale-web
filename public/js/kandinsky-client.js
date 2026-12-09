function parseSseEventBlock(block) {
  const lines = block.split(/\r?\n/);
  let event = "message";
  const dataLines = [];
  for (const line of lines) {
    if (line.startsWith("event:")) {
      event = line.slice(6).trim();
    } else if (line.startsWith("data:")) {
      dataLines.push(line.slice(5).trim());
    }
  }
  return { event, data: dataLines.join("\n") };
}

function resolveFileUrl(spaceUrl, fileObj) {
  if (!fileObj) return null;
  if (typeof fileObj === "string") return fileObj.startsWith("http") ? fileObj : `${spaceUrl}/gradio_api/file=${fileObj}`;
  if (fileObj.url) return fileObj.url;
  if (fileObj.path) return `${spaceUrl}/gradio_api/file=${fileObj.path}`;
  return null;
}

async function buildReferenceBlobFromResult(sourceFile, resultBlob) {
  const [srcBmp, resBmp] = await Promise.all([createImageBitmap(sourceFile), createImageBitmap(resultBlob)]);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = resBmp.width;
    canvas.height = resBmp.height;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(srcBmp, 0, 0, resBmp.width, resBmp.height);
    return await new Promise((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Reference encode failed"))), "image/png");
    });
  } finally {
    srcBmp.close?.();
    resBmp.close?.();
  }
}

const CLOUDRUN_MAX_OUTPUT_SIDE = 4096;

async function fitFileForCloudRun(file, scale) {
  const safeScale = Math.max(1, Number(scale) || 1);
  const maxInputSide = Math.max(256, Math.floor(CLOUDRUN_MAX_OUTPUT_SIDE / safeScale));
  let bmp;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    return file;
  }
  try {
    const longest = Math.max(bmp.width, bmp.height);
    if (longest <= maxInputSide) return file;
    const ratio = maxInputSide / longest;
    const w = Math.max(1, Math.round(bmp.width * ratio));
    const h = Math.max(1, Math.round(bmp.height * ratio));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bmp, 0, 0, w, h);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) return file;
    return new File([blob], (file.name || "input").replace(/\.[^.]+$/, "") + ".png", { type: "image/png" });
  } finally {
    bmp.close?.();
  }
}

async function upscaleWithCloudRunProxy({ file, scale, creativity, signal, onProgress }) {
  const startedAt = performance.now();
  onProgress?.({ stage: "server", percent: 18 });

  const uploadFile = await fitFileForCloudRun(file, scale);
  const form = new FormData();
  form.append("file", uploadFile, uploadFile.name || "input.png");
  form.append("scale", String(scale));
  form.append("creativity", String(creativity));

  const res = await fetch("/api/kandinsky/enhance", {
    method: "POST",
    body: form,
    signal,
  });

  if (!res.ok) {
    const err = new Error(`Cloud Run Kandinsky request failed (${res.status})`);
    err.code = res.status === 429 ? "AI20_DAILY_LIMIT" : "KANDINSKY_LIMIT";
    throw err;
  }

  onProgress?.({ stage: "server", percent: 82 });
  const resultBlob = await res.blob();
  const referenceBlob = await buildReferenceBlobFromResult(file, resultBlob);
  onProgress?.({ stage: "done", percent: 100 });

  return {
    provider: "AI 2.0",
    summary: "",
    elapsedMs: Math.round(performance.now() - startedAt),
    referenceBlob,
    resultBlob,
  };
}

export async function upscaleWithKandinsky({ backend = "hf", spaceUrl, file, scale, creativity, signal, onProgress }) {
  if (backend === "cloudrun") {
    return upscaleWithCloudRunProxy({ file, scale, creativity, signal, onProgress });
  }
  const startedAt = performance.now();
  const base = spaceUrl.replace(/\/+$/, "");

  onProgress?.({ stage: "server", percent: 12 });

  const form = new FormData();
  form.append("files", file, file.name || "input.png");

  const uploadRes = await fetch(`${base}/gradio_api/upload`, {
    method: "POST",
    body: form,
    signal,
  });

  if (!uploadRes.ok) {
    const err = new Error(`Upload failed (${uploadRes.status})`);
    err.code = "KANDINSKY_LIMIT";
    throw err;
  }

  const uploadedPaths = await uploadRes.json();
  const uploadedPath = Array.isArray(uploadedPaths) ? uploadedPaths[0] : null;
  if (!uploadedPath) {
    const err = new Error("Missing uploaded path from Kandinsky server.");
    err.code = "KANDINSKY_LIMIT";
    throw err;
  }

  onProgress?.({ stage: "server", percent: 30 });

  const callRes = await fetch(`${base}/gradio_api/call/enhance`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      data: [{ path: uploadedPath, meta: { _type: "gradio.FileData" } }, Number(scale), Number(creativity)],
    }),
    signal,
  });

  if (!callRes.ok) {
    const err = new Error(`Enhance request rejected (${callRes.status})`);
    err.code = "KANDINSKY_LIMIT";
    throw err;
  }

  const { event_id: eventId } = await callRes.json();
  if (!eventId) {
    const err = new Error("Missing event_id from Kandinsky server.");
    err.code = "KANDINSKY_LIMIT";
    throw err;
  }

  onProgress?.({ stage: "server", percent: 48 });

  const streamRes = await fetch(`${base}/gradio_api/call/enhance/${eventId}`, {
    method: "GET",
    signal,
  });

  if (!streamRes.ok || !streamRes.body) {
    const err = new Error(`Result stream failed (${streamRes.status})`);
    err.code = "KANDINSKY_LIMIT";
    throw err;
  }

  const reader = streamRes.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let completedPayload = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let boundary = buffer.indexOf("\n\n");
    while (boundary !== -1) {
      const block = buffer.slice(0, boundary).trim();
      buffer = buffer.slice(boundary + 2);
      if (block) {
        const parsed = parseSseEventBlock(block);
        if (parsed.event === "error") {
          const err = new Error(parsed.data || "Kandinsky Space returned an error.");
          err.code = "KANDINSKY_LIMIT";
          throw err;
        }
        if (parsed.event === "complete") {
          completedPayload = JSON.parse(parsed.data);
          break;
        }
      }
      boundary = buffer.indexOf("\n\n");
    }
    if (completedPayload) break;
  }

  if (!Array.isArray(completedPayload) || !Array.isArray(completedPayload[0]) || completedPayload[0].length < 2) {
    const err = new Error("Incomplete response from Kandinsky server.");
    err.code = "KANDINSKY_LIMIT";
    throw err;
  }

  onProgress?.({ stage: "server", percent: 85 });

  const [pair, summary] = completedPayload;
  const refUrl = resolveFileUrl(base, pair[0]);
  const resUrl = resolveFileUrl(base, pair[1]);
  if (!refUrl || !resUrl) {
    const err = new Error("Result image URLs missing.");
    err.code = "KANDINSKY_LIMIT";
    throw err;
  }

  const [refFetch, resFetch] = await Promise.all([
    fetch(refUrl, { signal }),
    fetch(resUrl, { signal }),
  ]);

  if (!refFetch.ok || !resFetch.ok) {
    const err = new Error("Failed to download output images.");
    err.code = "KANDINSKY_LIMIT";
    throw err;
  }

  const [referenceBlob, resultBlob] = await Promise.all([refFetch.blob(), resFetch.blob()]);
  onProgress?.({ stage: "done", percent: 100 });

  return {
    provider: "AI 2.0",
    summary: typeof summary === "string" ? summary : "",
    elapsedMs: Math.round(performance.now() - startedAt),
    referenceBlob,
    resultBlob,
  };
}
