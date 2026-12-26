// Pure browser-side Image Metadata (EXIF / GPS / XMP / PNG AI Prompt) Inspector & Scrubber
// Zero external dependencies; runs 100% locally in the browser.

const EXIF_TAGS = {
  0x010f: "Make",
  0x0110: "Model",
  0x0112: "Orientation",
  0x0131: "Software",
  0x0132: "DateTime",
  0x013b: "Artist",
  0x010e: "ImageDescription",
  0x8298: "Copyright",
  0x8769: "ExifIFDPointer",
  0x8825: "GPSInfoIFDPointer",
  // ExifIFD
  0x829a: "ExposureTime",
  0x829d: "FNumber",
  0x8827: "ISO",
  0x9003: "DateTimeOriginal",
  0x9004: "DateTimeDigitized",
  0x920a: "FocalLength",
  0xa434: "LensModel",
  0x9286: "UserComment",
};

const GPS_TAGS = {
  0x0001: "GPSLatitudeRef",
  0x0002: "GPSLatitude",
  0x0003: "GPSLongitudeRef",
  0x0004: "GPSLongitude",
  0x0005: "GPSAltitudeRef",
  0x0006: "GPSAltitude",
};

function decodeAscii(bytes, start, length) {
  let end = Math.min(bytes.length, start + length);
  while (end > start && bytes[end - 1] === 0) end -= 1;
  try {
    return new TextDecoder("utf-8", { fatal: false }).decode(bytes.subarray(start, end)).trim();
  } catch {
    let out = "";
    for (let i = start; i < end; i++) out += String.fromCharCode(bytes[i]);
    return out.trim();
  }
}

function readExifValue(view, bytes, tiffStart, type, count, valueOffset, little) {
  const typeSizes = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };
  const unit = typeSizes[type];
  if (!unit || count <= 0 || count > 200000) return null;
  const totalBytes = unit * count;
  const dataOffset = totalBytes <= 4 ? valueOffset : tiffStart + view.getUint32(valueOffset, little);
  if (dataOffset < tiffStart || dataOffset + totalBytes > bytes.length) return null;

  if (type === 2) {
    return decodeAscii(bytes, dataOffset, count);
  }
  if (type === 7) {
    // Undefined (e.g. UserComment)
    if (count > 8) {
      const prefix = decodeAscii(bytes, dataOffset, 8);
      if (prefix.startsWith("ASCII")) return decodeAscii(bytes, dataOffset + 8, count - 8);
      if (prefix.startsWith("UNICODE")) {
        try {
          return new TextDecoder(little ? "utf-16le" : "utf-16be").decode(bytes.subarray(dataOffset + 8, dataOffset + count)).replace(/\0+$/, "").trim();
        } catch {}
      }
    }
    return decodeAscii(bytes, dataOffset, Math.min(count, 4096));
  }
  if (type === 3) {
    if (count === 1) return view.getUint16(dataOffset, little);
    const arr = [];
    for (let i = 0; i < Math.min(count, 16); i++) arr.push(view.getUint16(dataOffset + i * 2, little));
    return arr;
  }
  if (type === 4) {
    if (count === 1) return view.getUint32(dataOffset, little);
    const arr = [];
    for (let i = 0; i < Math.min(count, 16); i++) arr.push(view.getUint32(dataOffset + i * 4, little));
    return arr;
  }
  if (type === 5) {
    const readRat = (off) => {
      const n = view.getUint32(off, little);
      const d = view.getUint32(off + 4, little);
      return d ? n / d : 0;
    };
    if (count === 1) return readRat(dataOffset);
    const arr = [];
    for (let i = 0; i < Math.min(count, 8); i++) arr.push(readRat(dataOffset + i * 8));
    return arr;
  }
  if (type === 10) {
    const readSRat = (off) => {
      const n = view.getInt32(off, little);
      const d = view.getInt32(off + 4, little);
      return d ? n / d : 0;
    };
    if (count === 1) return readSRat(dataOffset);
    const arr = [];
    for (let i = 0; i < Math.min(count, 8); i++) arr.push(readSRat(dataOffset + i * 8));
    return arr;
  }
  if (type === 1) {
    return count === 1 ? bytes[dataOffset] : Array.from(bytes.subarray(dataOffset, dataOffset + Math.min(count, 16)));
  }
  return null;
}

function parseIfd(view, bytes, tiffStart, ifdOffset, little, tagDict) {
  const out = {};
  const abs = tiffStart + ifdOffset;
  if (abs < tiffStart || abs + 2 > bytes.length) return out;
  const entries = view.getUint16(abs, little);
  for (let i = 0; i < entries; i++) {
    const entryOff = abs + 2 + i * 12;
    if (entryOff + 12 > bytes.length) break;
    const tag = view.getUint16(entryOff, little);
    const name = tagDict[tag];
    if (!name) continue;
    const type = view.getUint16(entryOff + 2, little);
    const count = view.getUint32(entryOff + 4, little);
    const val = readExifValue(view, bytes, tiffStart, type, count, entryOff + 8, little);
    if (val !== null && val !== "") out[name] = val;
  }
  return out;
}

function parseTiffExif(bytes, tiffStart) {
  if (tiffStart + 8 > bytes.length) return {};
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const endian = view.getUint16(tiffStart, false);
  const little = endian === 0x4949;
  if (!little && endian !== 0x4d4d) return {};
  if (view.getUint16(tiffStart + 2, little) !== 0x002a) return {};
  const ifd0Off = view.getUint32(tiffStart + 4, little);
  const ifd0 = parseIfd(view, bytes, tiffStart, ifd0Off, little, EXIF_TAGS);
  const result = { ...ifd0 };
  if (typeof ifd0.ExifIFDPointer === "number") {
    Object.assign(result, parseIfd(view, bytes, tiffStart, ifd0.ExifIFDPointer, little, EXIF_TAGS));
  }
  if (typeof ifd0.GPSInfoIFDPointer === "number") {
    Object.assign(result, parseIfd(view, bytes, tiffStart, ifd0.GPSInfoIFDPointer, little, GPS_TAGS));
  }
  delete result.ExifIFDPointer;
  delete result.GPSInfoIFDPointer;
  return result;
}

function dmsToDecimal(dms, ref) {
  if (!Array.isArray(dms) || dms.length < 3) return null;
  const dec = Number(dms[0]) + Number(dms[1]) / 60 + Number(dms[2]) / 3600;
  if (!Number.isFinite(dec)) return null;
  const sign = ref === "S" || ref === "W" ? -1 : 1;
  return Number((dec * sign).toFixed(6));
}

async function inflateBytes(compressed) {
  if (typeof DecompressionStream === "undefined") return null;
  try {
    const ds = new DecompressionStream("deflate");
    const stream = new Blob([compressed]).stream().pipeThrough(ds);
    const buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

async function parsePngChunks(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const textFields = [];
  let exif = {};
  let pos = 8; // skip PNG signature
  while (pos + 12 <= bytes.length) {
    const len = view.getUint32(pos, false);
    const type = decodeAscii(bytes, pos + 4, 4);
    const dataStart = pos + 8;
    const dataEnd = dataStart + len;
    if (dataEnd > bytes.length) break;

    if (type === "tEXt") {
      const nul = bytes.indexOf(0, dataStart);
      if (nul > dataStart && nul < dataEnd) {
        const key = decodeAscii(bytes, dataStart, nul - dataStart);
        const val = decodeAscii(bytes, nul + 1, dataEnd - (nul + 1));
        if (key && val) textFields.push({ key, value: val });
      }
    } else if (type === "zTXt") {
      const nul = bytes.indexOf(0, dataStart);
      if (nul > dataStart && nul + 2 < dataEnd) {
        const key = decodeAscii(bytes, dataStart, nul - dataStart);
        const inflated = await inflateBytes(bytes.subarray(nul + 2, dataEnd));
        if (inflated) {
          const val = new TextDecoder("utf-8", { fatal: false }).decode(inflated).trim();
          if (key && val) textFields.push({ key, value: val });
        }
      }
    } else if (type === "iTXt") {
      const nul1 = bytes.indexOf(0, dataStart);
      if (nul1 > dataStart && nul1 + 3 < dataEnd) {
        const key = decodeAscii(bytes, dataStart, nul1 - dataStart);
        const compFlag = bytes[nul1 + 1];
        const nul2 = bytes.indexOf(0, nul1 + 3);
        const nul3 = nul2 >= 0 ? bytes.indexOf(0, nul2 + 1) : -1;
        if (nul3 >= 0 && nul3 + 1 <= dataEnd) {
          const payload = bytes.subarray(nul3 + 1, dataEnd);
          let val = "";
          if (compFlag === 1) {
            const inflated = await inflateBytes(payload);
            if (inflated) val = new TextDecoder("utf-8", { fatal: false }).decode(inflated).trim();
          } else {
            val = new TextDecoder("utf-8", { fatal: false }).decode(payload).trim();
          }
          if (key && val) textFields.push({ key, value: val });
        }
      }
    } else if (type === "eXIf") {
      exif = { ...exif, ...parseTiffExif(bytes, dataStart) };
    } else if (type === "IEND") {
      break;
    }
    pos = dataEnd + 4; // skip CRC
  }
  return { textFields, exif };
}

function parseJpegSegments(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let exif = {};
  const textFields = [];
  let pos = 2; // skip FFD8
  while (pos + 4 <= bytes.length) {
    if (bytes[pos] !== 0xff) break;
    while (pos < bytes.length && bytes[pos] === 0xff) pos += 1;
    if (pos >= bytes.length) break;
    const marker = bytes[pos++];
    if (marker === 0xda || marker === 0xd9) break; // SOS or EOI
    if (pos + 2 > bytes.length) break;
    const segLen = view.getUint16(pos, false);
    const dataStart = pos + 2;
    const dataEnd = pos + segLen;
    if (dataEnd > bytes.length || segLen < 2) break;

    if (marker === 0xe1) {
      // APP1: EXIF or XMP
      const header6 = decodeAscii(bytes, dataStart, 6);
      if (header6 === "Exif") {
        exif = { ...exif, ...parseTiffExif(bytes, dataStart + 6) };
      } else {
        const xmpHdr = decodeAscii(bytes, dataStart, 29);
        if (xmpHdr.startsWith("http://ns.adobe.com/xap/1.0/")) {
          const xmp = decodeAscii(bytes, dataStart + 29, dataEnd - (dataStart + 29));
          if (xmp) textFields.push({ key: "XMP", value: xmp });
        }
      }
    } else if (marker === 0xfe) {
      // COM comment
      const comment = decodeAscii(bytes, dataStart, dataEnd - dataStart);
      if (comment) textFields.push({ key: "Comment", value: comment });
    }
    pos = dataEnd;
  }
  return { exif, textFields };
}

function parseWebpChunks(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let exif = {};
  const textFields = [];
  let pos = 12; // skip RIFF....WEBP
  while (pos + 8 <= bytes.length) {
    const id = decodeAscii(bytes, pos, 4);
    const size = view.getUint32(pos + 4, true);
    const dataStart = pos + 8;
    const dataEnd = dataStart + size;
    if (dataEnd > bytes.length) break;
    if (id === "EXIF") {
      const hdr = decodeAscii(bytes, dataStart, 6);
      exif = { ...exif, ...parseTiffExif(bytes, hdr === "Exif" ? dataStart + 6 : dataStart) };
    } else if (id === "XMP ") {
      const xmp = decodeAscii(bytes, dataStart, size);
      if (xmp) textFields.push({ key: "XMP", value: xmp });
    }
    pos = dataEnd + (size % 2);
  }
  return { exif, textFields };
}

function extractAiPrompts(textFields, exif) {
  const prompts = [];
  const candidates = [...textFields];
  if (typeof exif.UserComment === "string" && exif.UserComment.length > 8) {
    candidates.push({ key: "UserComment", value: exif.UserComment });
  }
  if (typeof exif.ImageDescription === "string" && exif.ImageDescription.length > 8) {
    candidates.push({ key: "ImageDescription", value: exif.ImageDescription });
  }

  for (const { key, value } of candidates) {
    const lk = key.toLowerCase();
    if (lk === "parameters" || (lk === "usercomment" && /Steps:\s*\d+/i.test(value))) {
      prompts.push({ source: "Stable Diffusion / A1111", text: value });
      continue;
    }
    if (lk === "prompt" || lk === "workflow") {
      try {
        const json = JSON.parse(value);
        const extracted = [];
        for (const node of Object.values(json)) {
          if (node && typeof node === "object" && node.inputs) {
            const cls = String(node.class_type || "");
            if (/CLIPTextEncode|Prompt|String/i.test(cls) && typeof node.inputs.text === "string" && node.inputs.text.trim()) {
              extracted.push(node.inputs.text.trim());
            }
          }
        }
        prompts.push({
          source: `ComfyUI (${key})`,
          text: extracted.length ? extracted.join("\n---\n") : value.slice(0, 1200),
        });
      } catch {
        prompts.push({ source: `AI (${key})`, text: value.slice(0, 1200) });
      }
      continue;
    }
    if (lk === "description" || lk === "comment") {
      try {
        const obj = JSON.parse(value);
        if (obj.prompt || obj.uc) {
          prompts.push({
            source: "NovelAI",
            text: [obj.prompt, obj.uc ? `Negative: ${obj.uc}` : ""].filter(Boolean).join("\n"),
          });
          continue;
        }
      } catch {}
      if (value.length > 16) {
        prompts.push({ source: key, text: value.slice(0, 1000) });
      }
    }
    if (lk === "xmp") {
      const m = value.match(/<rdf:li[^>]*>([^<]{12,})<\/rdf:li>/i);
      if (m && m[1]) {
        prompts.push({ source: "XMP Description", text: m[1].trim() });
      }
    }
  }
  return prompts;
}

export async function inspectImageMetadata(file) {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let format = "UNKNOWN";
  let exif = {};
  let textFields = [];

  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    format = "PNG";
    const parsed = await parsePngChunks(bytes);
    exif = parsed.exif;
    textFields = parsed.textFields;
  } else if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    format = "JPEG";
    const parsed = parseJpegSegments(bytes);
    exif = parsed.exif;
    textFields = parsed.textFields;
  } else if (
    bytes.length >= 12 &&
    decodeAscii(bytes, 0, 4) === "RIFF" &&
    decodeAscii(bytes, 8, 4) === "WEBP"
  ) {
    format = "WebP";
    const parsed = parseWebpChunks(bytes);
    exif = parsed.exif;
    textFields = parsed.textFields;
  }

  const lat = dmsToDecimal(exif.GPSLatitude, exif.GPSLatitudeRef);
  const lng = dmsToDecimal(exif.GPSLongitude, exif.GPSLongitudeRef);
  const gps = lat !== null && lng !== null ? { lat, lng } : null;

  const camera = {
    make: exif.Make || "",
    model: exif.Model || "",
    lens: exif.LensModel || "",
    software: exif.Software || "",
    dateTime: exif.DateTimeOriginal || exif.DateTime || exif.DateTimeDigitized || "",
    iso: exif.ISO ? `ISO ${Array.isArray(exif.ISO) ? exif.ISO[0] : exif.ISO}` : "",
    fNumber: typeof exif.FNumber === "number" ? `f/${Number(exif.FNumber.toFixed(1))}` : "",
    exposure:
      typeof exif.ExposureTime === "number" && exif.ExposureTime > 0
        ? exif.ExposureTime < 1
          ? `1/${Math.round(1 / exif.ExposureTime)}s`
          : `${Number(exif.ExposureTime.toFixed(2))}s`
        : "",
    focalLength: typeof exif.FocalLength === "number" ? `${Math.round(exif.FocalLength)}mm` : "",
  };

  const aiPrompts = extractAiPrompts(textFields, exif);

  const rawFields = [];
  for (const [k, v] of Object.entries(exif)) {
    rawFields.push({ key: k, value: Array.isArray(v) ? v.join(", ") : String(v) });
  }
  for (const tf of textFields) {
    rawFields.push({ key: tf.key, value: tf.value.length > 260 ? `${tf.value.slice(0, 260)}…` : tf.value });
  }

  const hasPrivacyRisk = Boolean(
    gps || camera.make || camera.model || camera.dateTime || camera.software || aiPrompts.length > 0,
  );

  return {
    format,
    fileSize: file.size || bytes.length,
    totalFields: rawFields.length,
    hasPrivacyRisk,
    hasGps: Boolean(gps),
    gps,
    camera,
    aiPrompts,
    rawFields,
  };
}

const PNG_SAFE_CHUNKS = new Set([
  "IHDR", "PLTE", "tRNS", "IDAT", "IEND",
  "sRGB", "iCCP", "gAMA", "cHRM", "pHYs", "sBIT", "bKGD",
]);

export function stripPngChunksLossless(bytes) {
  if (
    !bytes ||
    bytes.length < 33 ||
    bytes[0] !== 0x89 ||
    bytes[1] !== 0x50 ||
    bytes[2] !== 0x4e ||
    bytes[3] !== 0x47
  ) {
    return null;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const keptSlices = [bytes.subarray(0, 8)];
  let totalLen = 8;
  let pos = 8;
  let sawIhdr = false;
  let sawIdat = false;
  let sawIend = false;

  while (pos + 12 <= bytes.length) {
    const len = view.getUint32(pos, false);
    const chunkEnd = pos + 12 + len;
    if (chunkEnd > bytes.length) return null;
    const type = decodeAscii(bytes, pos + 4, 4);
    if (type === "IHDR") sawIhdr = true;
    if (type === "IDAT") sawIdat = true;
    if (PNG_SAFE_CHUNKS.has(type)) {
      const slice = bytes.subarray(pos, chunkEnd);
      keptSlices.push(slice);
      totalLen += slice.byteLength;
    }
    if (type === "IEND") {
      sawIend = true;
      break;
    }
    pos = chunkEnd;
  }

  if (!sawIhdr || !sawIdat || !sawIend) return null;
  const out = new Uint8Array(totalLen);
  let off = 0;
  for (const s of keptSlices) {
    out.set(s, off);
    off += s.byteLength;
  }
  return out;
}

export async function stripImageMetadata(imageBitmap, outputFormat = "png", sourceFile = null) {
  const startedAt = performance.now();
  const fmt = String(outputFormat || "png").toLowerCase();

  // 100% lossless bit-exact PNG chunk scrubber when keeping PNG format with upright orientation
  if (fmt === "png" && sourceFile && typeof sourceFile.arrayBuffer === "function") {
    try {
      const srcBytes = new Uint8Array(await sourceFile.arrayBuffer());
      if (srcBytes.length >= 33 && srcBytes[0] === 0x89 && srcBytes[1] === 0x50) {
        const parsed = await parsePngChunks(srcBytes);
        const orient = Number(parsed.exif?.Orientation || 1);
        if (!orient || orient === 1) {
          const cleanBytes = stripPngChunksLossless(srcBytes);
          if (cleanBytes) {
            const cleanBlob = new Blob([cleanBytes], { type: "image/png" });
            const verified = await inspectImageMetadata(cleanBlob);
            if (verified.totalFields === 0) {
              return {
                referenceBlob: cleanBlob,
                resultBlob: cleanBlob,
                verified,
                provider: "local",
                elapsedMs: Math.round(performance.now() - startedAt),
              };
            }
          }
        }
      }
    } catch {
      // Fall through to canvas scrub.
    }
  }

  const W = imageBitmap.width;
  const H = imageBitmap.height;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  const mime =
    fmt === "jpg" || fmt === "jpeg"
      ? "image/jpeg"
      : fmt === "webp"
        ? "image/webp"
        : "image/png";
  if (mime === "image/jpeg") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);
  }
  ctx.drawImage(imageBitmap, 0, 0, W, H);
  const quality = mime === "image/png" ? undefined : 0.96;

  const cleanBlob = await new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Failed to strip metadata"));
    }, mime, quality);
  });

  const verified = await inspectImageMetadata(cleanBlob);
  return {
    referenceBlob: cleanBlob,
    resultBlob: cleanBlob,
    verified,
    provider: "local",
    elapsedMs: Math.round(performance.now() - startedAt),
  };
}
