import { buildReferenceBlobFromResult, fitFileForRemoteUpload } from "./ort-runtime.js";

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

const CLOUDRUN_MAX_OUTPUT_SIDE = 4096;
const CLOUDRUN_MAX_UPLOAD_BYTES = 18 * 1024 * 1024;

async function fitFileForCloudRun(file, scale) {
  const safeScale = Math.max(1, Number(scale) || 1);
  const maxInputSide = Math.max(256, Math.floor(CLOUDRUN_MAX_OUTPUT_SIDE / safeScale));
  return fitFileForRemoteUpload(file, {
    maxInputSide,
    maxBytes: CLOUDRUN_MAX_UPLOAD_BYTES,
  });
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
    let payload = null;
    try {
      payload = await res.clone().json();
    } catch {
      payload = null;
    }
    const err = new Error(payload?.message || `Cloud Run Kandinsky request failed (${res.status})`);
    const serverCode = typeof payload?.error === "string" ? payload.error : "";
    if (
      serverCode === "GPU_CONCURRENT_LIMIT" ||
      serverCode === "GPU_BURST_LIMIT" ||
      serverCode === "AI20_EMERGENCY_DISABLED" ||
      serverCode === "AI20_DAILY_LIMIT"
    ) {
      err.code = serverCode;
    } else {
      err.code = res.status === 413 ? "GPU_UPLOAD_SIZE" : res.status === 429 ? "AI20_DAILY_LIMIT" : "KANDINSKY_LIMIT";
    }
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

  let uploadedPaths;
  try {
    uploadedPaths = await uploadRes.json();
  } catch {
    const err = new Error("Invalid JSON from Kandinsky upload.");
    err.code = "KANDINSKY_LIMIT";
    throw err;
  }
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

  let callJson;
  try {
    callJson = await callRes.json();
  } catch {
    const err = new Error("Invalid JSON from Kandinsky enhance call.");
    err.code = "KANDINSKY_LIMIT";
    throw err;
  }
  const { event_id: eventId } = callJson || {};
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

  try {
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
            try {
              completedPayload = JSON.parse(parsed.data);
            } catch {
              const err = new Error("Invalid SSE JSON payload from Kandinsky server.");
              err.code = "KANDINSKY_LIMIT";
              throw err;
            }
            break;
          }
        }
        boundary = buffer.indexOf("\n\n");
      }
      if (completedPayload) break;
    }
  } finally {
    await reader.cancel().catch(() => {});
    try { reader.releaseLock(); } catch {}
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
