// Zero Work Studio — Browser Image Compressor & Format Converter Engine (WebP / JPG / PNG-8)
// Zero-dependency ES module compatible with both modern browsers and Node 20+ unit tests.
// Includes perceptual Median-Cut RGBA quantization, subtle 0.65 serpentine Floyd-Steinberg
// dithering (preserving exact alpha === 0 pixels), native CompressionStream("deflate") PNG-8
// encoding with IEEE 802.3 CRC32, target-KB binary search + geometric step-down, and anti-inflation.

export const COMPRESS_FORMATS = ["webp", "jpg", "png"];
export const COMPRESS_TARGET_KB_PRESETS = [0, 1024, 500, 200];
export const COMPRESS_MAX_EDGE_PRESETS = [0, 2560, 1920, 1280];

// Precomputed IEEE 802.3 CRC32 lookup table for PNG chunk integrity
const PNG_CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  PNG_CRC_TABLE[n] = c >>> 0;
}

const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

// Lookup table mapping 6-bit index (0..63) uniformly onto 0..255 with exact 0 and 255 endpoints
const QUANT6_TO_8 = new Uint8Array(64);
for (let i = 0; i < 64; i += 1) {
  QUANT6_TO_8[i] = Math.round((i * 255) / 63);
}

// Lookup table mapping 5-bit index (0..31) uniformly onto 0..255 with exact 0 and 255 endpoints
const QUANT5_TO_8 = new Uint8Array(32);
for (let i = 0; i < 32; i += 1) {
  QUANT5_TO_8[i] = Math.round((i * 255) / 31);
}

// Lookup table mapping 4-bit index (0..15) uniformly onto 0..255 with exact 0 and 255 endpoints
const QUANT4_TO_8 = new Uint8Array(16);
for (let i = 0; i < 16; i += 1) {
  QUANT4_TO_8[i] = Math.round((i * 255) / 15);
}

/**
 * Normalizes a format identifier or MIME hint to "webp" | "jpg" | "png".
 * @param {string} fmt
 * @returns {"webp" | "jpg" | "png"}
 */
export function normalizeCompressFormat(fmt) {
  const s = String(fmt ?? "").trim().toLowerCase();
  if (s === "jpg" || s === "jpeg" || s === "image/jpeg" || s === "image/jpg") return "jpg";
  if (s === "png" || s === "image/png") return "png";
  return "webp";
}

/**
 * Converts a format string into its canonical browser MIME type.
 * @param {string} fmt
 * @returns {"image/webp" | "image/jpeg" | "image/png"}
 */
export function formatToMime(fmt) {
  const norm = normalizeCompressFormat(fmt);
  if (norm === "jpg") return "image/jpeg";
  if (norm === "png") return "image/png";
  return "image/webp";
}

/**
 * Computes proportional target dimensions bounded by maxEdge (0 = never downscale, never upscale).
 * @param {number} srcW
 * @param {number} srcH
 * @param {number} [maxEdge=0]
 * @returns {{ width: number, height: number, resized: boolean, scale: number }}
 */
export function computeResizeDimensions(srcW, srcH, maxEdge = 0) {
  const rawW = Number(srcW);
  const rawH = Number(srcH);
  const rawCap = Number(maxEdge);

  const w = Math.max(1, Math.round(Number.isFinite(rawW) && rawW > 0 ? rawW : 1));
  const h = Math.max(1, Math.round(Number.isFinite(rawH) && rawH > 0 ? rawH : 1));
  const cap = Math.max(0, Math.round(Number.isFinite(rawCap) && rawCap > 0 ? rawCap : 0));

  const longest = Math.max(w, h);
  if (cap <= 0 || longest <= cap) {
    return { width: w, height: h, resized: false, scale: 1 };
  }

  const scale = cap / longest;
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
    resized: true,
    scale,
  };
}

/**
 * Formats a byte size into a compact human-readable string ("512 B", "8.4 KB", "284 KB", "3.42 MB").
 * @param {number} bytes
 * @returns {string}
 */
export function formatByteSize(bytes) {
  const raw = Number(bytes);
  const safe = Number.isFinite(raw) && raw > 0 ? raw : 0;
  if (safe < 1024) {
    return `${Math.max(0, Math.round(safe))} B`;
  }
  if (safe < 1024 * 1024) {
    return `${(safe / 1024).toFixed(safe < 10 * 1024 ? 1 : 0)} KB`;
  }
  return `${(safe / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Summarizes byte savings and formatted size labels between original and compressed payloads.
 * @param {{ originalBytes?: number, compressedBytes?: number }} [sizes]
 */
export function summarizeCompression({ originalBytes, compressedBytes } = {}) {
  const rawOrig = Number(originalBytes);
  const rawComp = Number(compressedBytes);
  const orig = Math.max(0, Number.isFinite(rawOrig) ? rawOrig : 0);
  const comp = Math.max(0, Number.isFinite(rawComp) ? rawComp : 0);
  const savedBytes = orig - comp;
  const savedPercent = orig > 0 ? Math.round(((orig - comp) / orig) * 1000) / 10 : 0;

  return {
    originalBytes: orig,
    compressedBytes: comp,
    savedBytes,
    savedPercent,
    originalText: formatByteSize(orig),
    compressedText: formatByteSize(comp),
  };
}

function pngCrc32(typeBytes, dataBytes) {
  let c = 0xffffffff;
  for (let i = 0; i < typeBytes.length; i += 1) {
    c = PNG_CRC_TABLE[(c ^ typeBytes[i]) & 0xff] ^ (c >>> 8);
  }
  for (let i = 0; i < dataBytes.length; i += 1) {
    c = PNG_CRC_TABLE[(c ^ dataBytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildPngChunk(typeAscii, dataBytes) {
  const typeBytes = new Uint8Array(4);
  for (let i = 0; i < 4; i += 1) {
    typeBytes[i] = typeAscii.charCodeAt(i) & 0xff;
  }
  const len = dataBytes.length;
  const chunk = new Uint8Array(12 + len);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, len, false);
  chunk.set(typeBytes, 4);
  if (len > 0) {
    chunk.set(dataBytes, 8);
  }
  view.setUint32(8 + len, pngCrc32(typeBytes, dataBytes), false);
  return chunk;
}

async function deflateZlibBytes(rawBytes) {
  if (typeof CompressionStream !== "function") {
    throw new Error("CompressionStream('deflate') is not available in this runtime.");
  }
  const stream = new Blob([rawBytes]).stream().pipeThrough(new CompressionStream("deflate"));
  const ab = await new Response(stream).arrayBuffer();
  return new Uint8Array(ab);
}

// Perceptual channel range weights matching squared distance metric (3*dPR^2 + 6*dPG^2 + 2*dPB^2 + 4*dA^2)
const WEIGHT_R = Math.sqrt(3);
const WEIGHT_G = Math.sqrt(6);
const WEIGHT_B = Math.sqrt(2);
const WEIGHT_A = 2;

function createMedianBox(start, end, order, histPR, histPG, histPB, histA, histCount) {
  let minPR = Infinity;
  let maxPR = -Infinity;
  let minPG = Infinity;
  let maxPG = -Infinity;
  let minPB = Infinity;
  let maxPB = -Infinity;
  let minA = 255;
  let maxA = 0;
  let pixelCount = 0;

  for (let i = start; i < end; i += 1) {
    const idx = order[i];
    const pr = histPR[idx];
    const pg = histPG[idx];
    const pb = histPB[idx];
    const a = histA[idx];
    if (pr < minPR) minPR = pr;
    if (pr > maxPR) maxPR = pr;
    if (pg < minPG) minPG = pg;
    if (pg > maxPG) maxPG = pg;
    if (pb < minPB) minPB = pb;
    if (pb > maxPB) maxPB = pb;
    if (a < minA) minA = a;
    if (a > maxA) maxA = a;
    pixelCount += histCount[idx];
  }

  const rSpan = (maxPR - minPR) * WEIGHT_R;
  const gSpan = (maxPG - minPG) * WEIGHT_G;
  const bSpan = (maxPB - minPB) * WEIGHT_B;
  const aSpan = (maxA - minA) * WEIGHT_A;

  let splitAxis = 1; // default G
  let maxRange = gSpan;
  if (rSpan > maxRange) {
    maxRange = rSpan;
    splitAxis = 0;
  }
  if (bSpan > maxRange) {
    maxRange = bSpan;
    splitAxis = 2;
  }
  if (aSpan > maxRange) {
    maxRange = aSpan;
    splitAxis = 3;
  }

  return {
    start,
    end,
    pixelCount,
    splitAxis,
    maxRange,
    minA,
    maxA,
  };
}

function buildMedianCutPalette(rgba, totalPixels, limitColors, hasZeroAlpha) {
  const budget = Math.max(1, limitColors - (hasZeroAlpha ? 1 : 0));

  // Open-addressing 262,144-slot hash table on non-zero-alpha 32-bit RGBA keys.
  // Subsampling up to 98,304 evenly distributed non-transparent pixels keeps load factor < 0.38
  // with 100% exact 8-bit color centroids and < 4 ms runtime even on 4K photos.
  const MAX_SAMPLES = 98304;
  const HASH_SIZE = 1 << 18;
  const HASH_MASK = HASH_SIZE - 1;
  const sampleStride = totalPixels > MAX_SAMPLES ? Math.max(1, Math.floor(totalPixels / MAX_SAMPLES)) : 1;
  const maxUnique = Math.min(totalPixels, MAX_SAMPLES) + 16;

  const hashKeys = new Uint32Array(HASH_SIZE);
  const hashVals = new Int32Array(HASH_SIZE);
  const histR = new Uint8Array(maxUnique);
  const histG = new Uint8Array(maxUnique);
  const histB = new Uint8Array(maxUnique);
  const histA = new Uint8Array(maxUnique);
  const histPR = new Float32Array(maxUnique);
  const histPG = new Float32Array(maxUnique);
  const histPB = new Float32Array(maxUnique);
  const histCount = new Uint32Array(maxUnique);

  let uniqueCount = 0;
  let sampledNonZero = 0;

  for (let p = 0; p < totalPixels; p += sampleStride) {
    const off = p * 4;
    const a = rgba[off + 3];
    if (a === 0) continue;

    const r = rgba[off];
    const g = rgba[off + 1];
    const b = rgba[off + 2];
    const key = (((r << 24) | (g << 16) | (b << 8) | a) >>> 0); // always >= 1 since a >= 1

    let slot = ((key * 2654435761) >>> 14) & HASH_MASK;
    while (true) {
      const existing = hashKeys[slot];
      if (existing === key) {
        histCount[hashVals[slot]] += 1;
        break;
      }
      if (existing === 0) {
        if (uniqueCount < maxUnique) {
          const idx = uniqueCount;
          uniqueCount += 1;
          hashKeys[slot] = key;
          hashVals[slot] = idx;
          histR[idx] = r;
          histG[idx] = g;
          histB[idx] = b;
          histA[idx] = a;
          const af = a / 255;
          histPR[idx] = r * af;
          histPG[idx] = g * af;
          histPB[idx] = b * af;
          histCount[idx] = 1;
        }
        break;
      }
      slot = (slot + 1) & HASH_MASK;
    }

    sampledNonZero += 1;
    if (sampledNonZero >= MAX_SAMPLES) break;
  }

  // Fallback sweep if strided pass missed sparse non-zero pixels on a mostly transparent canvas
  if (uniqueCount === 0) {
    for (let p = 0; p < totalPixels; p += 1) {
      const off = p * 4;
      const a = rgba[off + 3];
      if (a > 0) {
        histR[0] = rgba[off];
        histG[0] = rgba[off + 1];
        histB[0] = rgba[off + 2];
        histA[0] = a;
        const af = a / 255;
        histPR[0] = histR[0] * af;
        histPG[0] = histG[0] * af;
        histPB[0] = histB[0] * af;
        histCount[0] = 1;
        uniqueCount = 1;
        break;
      }
    }
  }

  const entries = [];
  if (hasZeroAlpha) {
    entries.push({ r: 0, g: 0, b: 0, a: 0 });
  }

  if (uniqueCount === 0) {
    if (entries.length === 0) {
      entries.push({ r: 0, g: 0, b: 0, a: 0 });
    }
    return { entries, isExactLossless: true };
  }

  // Fast path: image already uses fewer or equal unique colors than the palette budget
  if (uniqueCount <= budget) {
    for (let i = 0; i < uniqueCount; i += 1) {
      entries.push({
        r: histR[i],
        g: histG[i],
        b: histB[i],
        a: histA[i],
      });
    }
    return { entries, isExactLossless: sampleStride === 1 };
  }

  const order = new Int32Array(uniqueCount);
  for (let i = 0; i < uniqueCount; i += 1) {
    order[i] = i;
  }

  const axisArrays = [histPR, histPG, histPB, histA];
  const boxes = [
    createMedianBox(0, uniqueCount, order, histPR, histPG, histPB, histA, histCount),
  ];

  const popWeightedLimit = Math.max(1, Math.floor(budget * 0.75));

  while (boxes.length < budget) {
    const usePopWeight = boxes.length < popWeightedLimit;
    let bestBoxIdx = -1;
    let bestScore = 0;

    for (let i = 0; i < boxes.length; i += 1) {
      const box = boxes[i];
      if (box.end - box.start < 2 || box.maxRange <= 0) continue;
      const score = usePopWeight
        ? box.maxRange * Math.pow(box.pixelCount, 0.6)
        : box.maxRange * Math.pow(box.pixelCount, 0.22);
      if (score > bestScore) {
        bestScore = score;
        bestBoxIdx = i;
      }
    }

    if (bestBoxIdx < 0) break;

    const target = boxes[bestBoxIdx];
    const axisArr = axisArrays[target.splitAxis];
    order.subarray(target.start, target.end).sort((i, j) => axisArr[i] - axisArr[j]);

    const halfPixels = target.pixelCount * 0.5;
    const lastValid = target.end - 1;
    let acc = 0;
    let mid = lastValid;
    for (let i = target.start; i < lastValid; i += 1) {
      acc += histCount[order[i]];
      if (acc >= halfPixels) {
        mid = i + 1;
        break;
      }
    }
    if (mid <= target.start) mid = target.start + 1;
    if (mid >= target.end) mid = target.end - 1;

    boxes[bestBoxIdx] = createMedianBox(
      target.start,
      mid,
      order,
      histPR,
      histPG,
      histPB,
      histA,
      histCount
    );
    boxes.push(
      createMedianBox(
        mid,
        target.end,
        order,
        histPR,
        histPG,
        histPB,
        histA,
        histCount
      )
    );
  }

  for (let bIdx = 0; bIdx < boxes.length; bIdx += 1) {
    const box = boxes[bIdx];
    let totalWeight = 0;
    let sumA = 0;
    let sumAlphaWeight = 0;
    let sumR = 0;
    let sumG = 0;
    let sumB = 0;

    for (let i = box.start; i < box.end; i += 1) {
      const idx = order[i];
      const count = histCount[idx];
      const a = histA[idx];
      const aw = count * a;
      totalWeight += count;
      sumA += aw;
      sumAlphaWeight += aw;
      sumR += aw * histR[idx];
      sumG += aw * histG[idx];
      sumB += aw * histB[idx];
    }

    if (totalWeight > 0 && sumAlphaWeight > 0) {
      entries.push({
        r: Math.min(255, Math.max(0, Math.round(sumR / sumAlphaWeight))),
        g: Math.min(255, Math.max(0, Math.round(sumG / sumAlphaWeight))),
        b: Math.min(255, Math.max(0, Math.round(sumB / sumAlphaWeight))),
        a: box.minA === 255 ? 255 : Math.min(255, Math.max(1, Math.round(sumA / totalWeight))),
      });
    }
  }

  // Fast 2-pass weighted Voronoi (K-Means) centroid refinement (~4-8ms even on 4K photos)
  const fixedStart = hasZeroAlpha ? 1 : 0;
  const kLen = entries.length;
  if (kLen > fixedStart + 1) {
    const kmStride = uniqueCount > 8192 ? Math.max(1, Math.floor(uniqueCount / 8192)) : 1;
    const cPR = new Float32Array(kLen);
    const cPG = new Float32Array(kLen);
    const cPB = new Float32Array(kLen);
    const cA = new Uint8Array(kLen);
    const accCount = new Float64Array(kLen);
    const accAW = new Float64Array(kLen);
    const accR = new Float64Array(kLen);
    const accG = new Float64Array(kLen);
    const accB = new Float64Array(kLen);

    let hasOpaqueCentroid = false;
    for (let k = fixedStart; k < kLen; k += 1) {
      if (entries[k].a === 255) {
        hasOpaqueCentroid = true;
        break;
      }
    }

    for (let pass = 0; pass < 2; pass += 1) {
      for (let k = fixedStart; k < kLen; k += 1) {
        const e = entries[k];
        const af = e.a / 255;
        cPR[k] = e.r * af;
        cPG[k] = e.g * af;
        cPB[k] = e.b * af;
        cA[k] = e.a;
      }
      accCount.fill(0);
      accAW.fill(0);
      accR.fill(0);
      accG.fill(0);
      accB.fill(0);

      for (let i = pass % kmStride; i < uniqueCount; i += kmStride) {
        const pr = histPR[i];
        const pg = histPG[i];
        const pb = histPB[i];
        const a = histA[i];
        const onlyOpaque = a === 255 && hasOpaqueCentroid;

        let bestK = fixedStart;
        let bestDist = Infinity;
        for (let k = fixedStart; k < kLen; k += 1) {
          if (onlyOpaque && cA[k] < 255) continue;
          const dr = pr - cPR[k];
          const dg = pg - cPG[k];
          const db = pb - cPB[k];
          const da = a - cA[k];
          const dist = 3 * dr * dr + 6 * dg * dg + 2 * db * db + 4 * da * da;
          if (dist < bestDist) {
            bestDist = dist;
            bestK = k;
          }
        }

        const count = histCount[i];
        const aw = count * a;
        accCount[bestK] += count;
        accAW[bestK] += aw;
        accR[bestK] += aw * histR[i];
        accG[bestK] += aw * histG[i];
        accB[bestK] += aw * histB[i];
      }

      for (let k = fixedStart; k < kLen; k += 1) {
        if (accCount[k] > 0 && accAW[k] > 0) {
          const prevOpaque = entries[k].a === 255;
          entries[k] = {
            r: Math.min(255, Math.max(0, Math.round(accR[k] / accAW[k]))),
            g: Math.min(255, Math.max(0, Math.round(accG[k] / accAW[k]))),
            b: Math.min(255, Math.max(0, Math.round(accB[k] / accAW[k]))),
            a: prevOpaque ? 255 : Math.min(255, Math.max(1, Math.round(accAW[k] / accCount[k]))),
          };
        }
      }
    }
  }

  return { entries, isExactLossless: false };
}

/**
 * Quantizes an 8-bit RGBA buffer via perceptual Median-Cut + subtle 0.65 serpentine Floyd-Steinberg
 * dithering and encodes a valid palette-indexed PNG-8 (`colorType = 3`) Uint8Array via native
 * `CompressionStream("deflate")`. Works in both modern browsers and Node 20+.
 *
 * @param {Uint8Array | Uint8ClampedArray} rgba
 * @param {number} width
 * @param {number} height
 * @param {number} [maxColors=256]
 * @returns {Promise<Uint8Array>}
 */
export async function encodeQuantizedPngBytes(rgba, width, height, maxColors = 256) {
  const w = Math.max(1, Math.floor(Number(width) || 0));
  const h = Math.max(1, Math.floor(Number(height) || 0));
  const totalPixels = w * h;
  if (!rgba || rgba.length < totalPixels * 4) {
    throw new Error(`Invalid RGBA buffer: expected ${totalPixels * 4} bytes for ${w}x${h}.`);
  }

  const limitColors = Math.min(256, Math.max(16, Math.round(Number(maxColors) || 256)));

  let hasZeroAlpha = false;
  let hasSemiAlpha = false;
  for (let p = 3, end = totalPixels * 4; p < end; p += 4) {
    const a = rgba[p];
    if (a === 0) {
      hasZeroAlpha = true;
    } else if (a < 255) {
      hasSemiAlpha = true;
    }
  }

  const { entries, isExactLossless } = buildMedianCutPalette(
    rgba,
    totalPixels,
    limitColors,
    hasZeroAlpha
  );

  // Order palette entries by ascending alpha (so alpha=0 is index 0 and tRNS omits all trailing
  // opaque 255 entries per PNG spec 11.3.2.1), then by perceptual luminance for index locality.
  entries.sort((c1, c2) => {
    if (c1.a !== c2.a) return c1.a - c2.a;
    const lum1 = 0.299 * c1.r + 0.587 * c1.g + 0.114 * c1.b;
    const lum2 = 0.299 * c2.r + 0.587 * c2.g + 0.114 * c2.b;
    return lum1 - lum2;
  });

  const palLen = Math.min(256, Math.max(1, entries.length));
  const palR = new Uint8Array(palLen);
  const palG = new Uint8Array(palLen);
  const palB = new Uint8Array(palLen);
  const palA = new Uint8Array(palLen);
  const palPR = new Float32Array(palLen);
  const palPG = new Float32Array(palLen);
  const palPB = new Float32Array(palLen);

  let lastNonOpaqueIdx = -1;
  let firstOpaqueIdx = palLen;

  for (let i = 0; i < palLen; i += 1) {
    const e = entries[i];
    palR[i] = e.r;
    palG[i] = e.g;
    palB[i] = e.b;
    palA[i] = e.a;
    const af = e.a / 255;
    palPR[i] = e.r * af;
    palPG[i] = e.g * af;
    palPB[i] = e.b * af;
    if (e.a < 255) {
      lastNonOpaqueIdx = i;
    } else if (firstOpaqueIdx === palLen) {
      firstOpaqueIdx = i;
    }
  }

  const nonZeroStartIdx = hasZeroAlpha && palLen > 1 ? 1 : 0;
  const opaqueStartIdx = firstOpaqueIdx < palLen ? firstOpaqueIdx : nonZeroStartIdx;

  function findNearestDirect(r, g, b, a) {
    if (a === 255) {
      let bestIdx = opaqueStartIdx;
      let bestDist = Infinity;
      for (let i = opaqueStartIdx; i < palLen; i += 1) {
        const dr = r - palR[i];
        const dg = g - palG[i];
        const db = b - palB[i];
        const da = 255 - palA[i];
        const dist = 3 * dr * dr + 6 * dg * dg + 2 * db * db + 4 * da * da;
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = i;
          if (dist === 0) break;
        }
      }
      return bestIdx;
    }

    const af = a / 255;
    const pr = r * af;
    const pg = g * af;
    const pb = b * af;
    const startIdx = a <= 3 ? 0 : nonZeroStartIdx;
    let bestIdx = startIdx;
    let bestDist = Infinity;
    for (let i = startIdx; i < palLen; i += 1) {
      const dr = pr - palPR[i];
      const dg = pg - palPG[i];
      const db = pb - palPB[i];
      const da = a - palA[i];
      const dist = 3 * dr * dr + 6 * dg * dg + 2 * db * db + 4 * da * da;
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
        if (dist === 0) break;
      }
    }
    return bestIdx;
  }

  // Lazy Voronoi cell caches keep 1080p-4K dithering under ~30ms while small buffers use direct exact search
  const useCellCache = totalPixels > 32768 && palLen > 24 && !isExactLossless;
  const opaqueCache = useCellCache ? new Int16Array(1 << 18).fill(-1) : null;
  const alphaCache = useCellCache && hasSemiAlpha ? new Int16Array(1 << 19).fill(-1) : null;

  function lookupNearest(r, g, b, a) {
    if (!useCellCache) {
      return findNearestDirect(r, g, b, a);
    }
    if (a === 255) {
      const rq = r >> 2;
      const gq = g >> 2;
      const bq = b >> 2;
      const key = (rq << 12) | (gq << 6) | bq;
      let cached = opaqueCache[key];
      if (cached < 0) {
        cached = findNearestDirect(QUANT6_TO_8[rq], QUANT6_TO_8[gq], QUANT6_TO_8[bq], 255);
        opaqueCache[key] = cached;
      }
      return cached;
    }
    if (alphaCache) {
      const rq = r >> 3;
      const gq = g >> 3;
      const bq = b >> 3;
      const aq = a >> 4;
      const key = (rq << 14) | (gq << 9) | (bq << 4) | aq;
      let cached = alphaCache[key];
      if (cached < 0) {
        cached = findNearestDirect(
          QUANT5_TO_8[rq],
          QUANT5_TO_8[gq],
          QUANT5_TO_8[bq],
          Math.max(1, QUANT4_TO_8[aq])
        );
        alphaCache[key] = cached;
      }
      return cached;
    }
    return findNearestDirect(r, g, b, a);
  }

  // Build PNG scanline buffer directly: 1 filter byte (0 = None, optimal for indexed colorType=3) + w index bytes per row
  const rowStride = w + 1;
  const rawScanlines = new Uint8Array(h * rowStride);

  if (isExactLossless) {
    // Exact palette map without dithering noise when total unique colors <= palette budget
    for (let y = 0; y < h; y += 1) {
      const scanRowOff = y * rowStride;
      rawScanlines[scanRowOff] = 0;
      const pixRowOff = y * w * 4;
      for (let x = 0; x < w; x += 1) {
        const pOff = pixRowOff + x * 4;
        const a = rgba[pOff + 3];
        rawScanlines[scanRowOff + 1 + x] =
          a === 0 ? 0 : findNearestDirect(rgba[pOff], rgba[pOff + 1], rgba[pOff + 2], a);
      }
    }
  } else {
    // Subtle 0.65 serpentine Floyd-Steinberg dithering with 2 rolling padded error rows
    const DITHER_STRENGTH = 0.65;
    const MAX_BLEED = 24;
    let currErr = new Float32Array((w + 2) * 4);
    let nextErr = new Float32Array((w + 2) * 4);

    for (let y = 0; y < h; y += 1) {
      const scanRowOff = y * rowStride;
      rawScanlines[scanRowOff] = 0; // Filter type 0 (None)
      const reverse = (y & 1) === 1;
      const dir = reverse ? -1 : 1;
      let x = reverse ? w - 1 : 0;

      for (let step = 0; step < w; step += 1, x += dir) {
        const pOff = (y * w + x) * 4;
        const origA = rgba[pOff + 3];

        // Preserve exact alpha === 0 transparent pixels with zero error bleed
        if (origA === 0) {
          rawScanlines[scanRowOff + 1 + x] = 0;
          continue;
        }

        const bx = x + 1;
        const eOff = bx * 4;

        let erIn = currErr[eOff];
        let egIn = currErr[eOff + 1];
        let ebIn = currErr[eOff + 2];
        if (erIn > MAX_BLEED) erIn = MAX_BLEED;
        else if (erIn < -MAX_BLEED) erIn = -MAX_BLEED;
        if (egIn > MAX_BLEED) egIn = MAX_BLEED;
        else if (egIn < -MAX_BLEED) egIn = -MAX_BLEED;
        if (ebIn > MAX_BLEED) ebIn = MAX_BLEED;
        else if (ebIn < -MAX_BLEED) ebIn = -MAX_BLEED;

        let r = Math.round(rgba[pOff] + erIn);
        let g = Math.round(rgba[pOff + 1] + egIn);
        let b = Math.round(rgba[pOff + 2] + ebIn);
        if (r < 0) r = 0;
        else if (r > 255) r = 255;
        if (g < 0) g = 0;
        else if (g > 255) g = 255;
        if (b < 0) b = 0;
        else if (b > 255) b = 255;

        let a = 255;
        if (origA < 255) {
          let eaIn = currErr[eOff + 3];
          if (eaIn > MAX_BLEED) eaIn = MAX_BLEED;
          else if (eaIn < -MAX_BLEED) eaIn = -MAX_BLEED;
          a = Math.round(origA + eaIn);
          if (a < 1) a = 1;
          else if (a > 255) a = 255;
        }

        const pIdx = lookupNearest(r, g, b, a);
        rawScanlines[scanRowOff + 1 + x] = pIdx;

        const er = (r - palR[pIdx]) * DITHER_STRENGTH;
        const eg = (g - palG[pIdx]) * DITHER_STRENGTH;
        const eb = (b - palB[pIdx]) * DITHER_STRENGTH;
        const ea = origA < 255 ? (a - palA[pIdx]) * DITHER_STRENGTH : 0;

        const fwdOff = (bx + dir) * 4;
        const backOff = (bx - dir) * 4;

        currErr[fwdOff] += er * 0.4375;      // 7/16
        currErr[fwdOff + 1] += eg * 0.4375;
        currErr[fwdOff + 2] += eb * 0.4375;
        currErr[fwdOff + 3] += ea * 0.4375;

        nextErr[backOff] += er * 0.1875;     // 3/16
        nextErr[backOff + 1] += eg * 0.1875;
        nextErr[backOff + 2] += eb * 0.1875;
        nextErr[backOff + 3] += ea * 0.1875;

        nextErr[eOff] += er * 0.3125;        // 5/16
        nextErr[eOff + 1] += eg * 0.3125;
        nextErr[eOff + 2] += eb * 0.3125;
        nextErr[eOff + 3] += ea * 0.3125;

        nextErr[fwdOff] += er * 0.0625;      // 1/16
        nextErr[fwdOff + 1] += eg * 0.0625;
        nextErr[fwdOff + 2] += eb * 0.0625;
        nextErr[fwdOff + 3] += ea * 0.0625;
      }

      const tmp = currErr;
      currErr = nextErr;
      nextErr = tmp;
      nextErr.fill(0);
    }
  }

  // Assemble PNG chunks: signature + IHDR (colorType=3) + PLTE + optional tRNS + IDAT + IEND
  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, w, false);
  ihdrView.setUint32(4, h, false);
  ihdr[8] = 8; // bitDepth = 8
  ihdr[9] = 3; // colorType = 3 (palette-indexed)
  ihdr[10] = 0; // compression = deflate
  ihdr[11] = 0; // filter = adaptive
  ihdr[12] = 0; // interlace = none

  const plte = new Uint8Array(palLen * 3);
  for (let i = 0; i < palLen; i += 1) {
    const off = i * 3;
    plte[off] = palR[i];
    plte[off + 1] = palG[i];
    plte[off + 2] = palB[i];
  }

  const chunks = [
    PNG_SIGNATURE,
    buildPngChunk("IHDR", ihdr),
    buildPngChunk("PLTE", plte),
  ];

  if (lastNonOpaqueIdx >= 0) {
    const trns = palA.subarray(0, lastNonOpaqueIdx + 1);
    chunks.push(buildPngChunk("tRNS", trns));
  }

  const idatCompressed = await deflateZlibBytes(rawScanlines);
  chunks.push(buildPngChunk("IDAT", idatCompressed));
  chunks.push(buildPngChunk("IEND", new Uint8Array(0)));

  let totalByteLen = 0;
  for (let i = 0; i < chunks.length; i += 1) {
    totalByteLen += chunks[i].length;
  }

  const pngBytes = new Uint8Array(totalByteLen);
  let writeOffset = 0;
  for (let i = 0; i < chunks.length; i += 1) {
    pngBytes.set(chunks[i], writeOffset);
    writeOffset += chunks[i].length;
  }

  return pngBytes;
}

function throwIfAborted(signal) {
  if (signal?.aborted) {
    throw new DOMException("Aborted", "AbortError");
  }
}

function createWorkCanvas(w, h) {
  if (typeof document !== "undefined" && typeof document.createElement === "function") {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    return canvas;
  }
  if (typeof OffscreenCanvas !== "undefined") {
    return new OffscreenCanvas(w, h);
  }
  throw new Error("Canvas 2D API is not available in this runtime.");
}

function canvasToBlob(canvas, mime, quality) {
  if (typeof canvas.toBlob === "function") {
    return new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error(`Failed to encode canvas as ${mime}.`));
        },
        mime,
        quality
      );
    });
  }
  if (typeof canvas.convertToBlob === "function") {
    const opts = quality === undefined ? { type: mime } : { type: mime, quality };
    return canvas.convertToBlob(opts);
  }
  throw new Error("Canvas Blob encoding API is unavailable.");
}

function renderBitmapToCanvas(source, w, h, matteFill = null) {
  const canvas = createWorkCanvas(w, h);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Failed to acquire 2D canvas context.");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  if (matteFill) {
    ctx.fillStyle = matteFill;
    ctx.fillRect(0, 0, w, h);
  } else {
    ctx.clearRect(0, 0, w, h);
  }
  ctx.drawImage(source, 0, 0, w, h);
  return { canvas, ctx };
}

function mapQualityToPngPaletteSize(qNorm) {
  if (qNorm >= 0.80) return 256;
  if (qNorm >= 0.65) return 192;
  if (qNorm >= 0.50) return 128;
  return 64;
}

function canonicalMime(mime) {
  const s = String(mime ?? "").trim().toLowerCase();
  if (s === "image/jpg") return "image/jpeg";
  return s;
}

/**
 * Compresses and/or converts an image in the browser to WebP, JPG, or perceptual indexed PNG-8,
 * honoring optional targetMaxKB caps (binary search + progressive resolution step-down) and
 * anti-inflation guards.
 *
 * @param {{
 *   imageBitmap: ImageBitmap | HTMLImageElement | HTMLCanvasElement | OffscreenCanvas,
 *   sourceFile?: Blob | File | null,
 *   format?: "webp" | "jpg" | "png" | string,
 *   quality?: number,
 *   targetMaxKB?: number,
 *   autoQuality?: boolean,
 *   maxEdge?: number,
 *   matteColor?: string,
 *   signal?: AbortSignal | null,
 * }} [options]
 */
export async function compressImageInBrowser(options = {}) {
  const {
    imageBitmap,
    sourceFile = null,
    format = "webp",
    quality = 84,
    targetMaxKB = 0,
    autoQuality = false,
    maxEdge = 0,
    matteColor = "#ffffff",
    signal = null,
  } = options;

  throwIfAborted(signal);

  const srcW = Number(imageBitmap?.width || imageBitmap?.naturalWidth || 0);
  const srcH = Number(imageBitmap?.height || imageBitmap?.naturalHeight || 0);
  if (!imageBitmap || srcW <= 0 || srcH <= 0) {
    throw new Error("compressImageInBrowser requires a valid imageBitmap with positive dimensions.");
  }

  const startedAt = performance.now();
  const { width, height, resized } = computeResizeDimensions(srcW, srcH, maxEdge);

  let actualFmt = normalizeCompressFormat(format);
  let actualMime = formatToMime(actualFmt);
  const rawQuality = Number(quality);
  const qualityInt = Math.min(100, Math.max(20, Math.round(Number.isFinite(rawQuality) && rawQuality > 0 ? rawQuality : 84)));
  const qNorm = qualityInt / 100;
  const rawTargetKB = Number(targetMaxKB);
  const targetBytes = Math.max(0, Math.round((Number.isFinite(rawTargetKB) && rawTargetKB > 0 ? rawTargetKB : 0) * 1024));
  const safeMatte = typeof matteColor === "string" && matteColor.trim() ? matteColor.trim() : "#ffffff";

  let finalW = width;
  let finalH = height;
  let resultBlob = null;
  let qualityUsed = qualityInt;

  if (actualFmt === "webp" || actualFmt === "jpg") {
    let { canvas: workCanvas } = renderBitmapToCanvas(
      imageBitmap,
      width,
      height,
      actualFmt === "jpg" ? safeMatte : null
    );

    const encodeLossy = async (canvas, q, canvasW, canvasH) => {
      throwIfAborted(signal);
      let blob = await canvasToBlob(canvas, actualMime, q);
      throwIfAborted(signal);

      // Graceful WebP fallback to JPEG if browser runtime lacks WebP canvas encoding
      if (actualFmt === "webp" && blob.type !== "image/webp") {
        actualFmt = "jpg";
        actualMime = "image/jpeg";
        const matted = renderBitmapToCanvas(imageBitmap, canvasW, canvasH, safeMatte);
        if (canvas === workCanvas) {
          workCanvas = matted.canvas;
        }
        blob = await canvasToBlob(matted.canvas, actualMime, q);
        throwIfAborted(signal);
      }
      return blob;
    };

    if (targetBytes > 0) {
      const qFirst = autoQuality ? 0.84 : qNorm;
      const firstBlob = await encodeLossy(workCanvas, qFirst, width, height);

      if (firstBlob.size <= targetBytes) {
        resultBlob = firstBlob;
        qualityUsed = Math.round(qFirst * 100);
        if (autoQuality) {
          // Keep the proven fit until a higher quality also fits the byte cap.
          let lo = qualityUsed + 1;
          let hi = 96;
          while (lo <= hi) {
            const q = (lo + hi) >> 1;
            const candidate = await encodeLossy(workCanvas, q / 100, width, height);
            if (candidate.size <= targetBytes) {
              resultBlob = candidate;
              qualityUsed = q;
              lo = q + 1;
            } else {
              hi = q - 1;
            }
          }
        }
      } else {
        let fitBlob = null;
        let fitQ = 0.28;
        let oversizeBlob = firstBlob;

        if (qFirst > 0.28) {
          const floorBlob = await encodeLossy(workCanvas, 0.28, width, height);
          if (floorBlob.size <= targetBytes) {
            fitBlob = floorBlob;
            fitQ = 0.28;
            // Binary-search quality in [0.28, qFirst] across remaining 5 iterations (6 probes total)
            let lo = 0.28;
            let hi = qFirst;
            for (let iter = 0; iter < 5; iter += 1) {
              const mid = (lo + hi) * 0.5;
              const midBlob = await encodeLossy(workCanvas, mid, width, height);
              if (midBlob.size <= targetBytes) {
                fitBlob = midBlob;
                fitQ = mid;
                lo = mid;
              } else {
                hi = mid;
              }
            }
          } else {
            oversizeBlob = floorBlob;
          }
        }

        if (fitBlob) {
          resultBlob = fitBlob;
          qualityUsed = Math.round(fitQ * 100);
        } else {
          // Even q = 0.28 exceeds targetBytes: progressively step dimensions down (up to 4 geometric steps)
          resultBlob = oversizeBlob;
          qualityUsed = Math.round(Math.min(qFirst, 0.28) * 100);
          let curW = width;
          let curH = height;
          let scaleFactor = 1;
          let refSize = oversizeBlob.size;
          let lastStepCanvas = workCanvas;

          for (let step = 0; step < 4; step += 1) {
            if (Math.max(curW, curH) <= 240) break;

            const stepMult = Math.max(
              0.55,
              Math.min(0.88, Math.sqrt(targetBytes / Math.max(1, refSize)) * 0.96)
            );
            scaleFactor *= stepMult;
            const minScale = Math.min(1, 240 / Math.max(width, height));
            const effScale = Math.max(minScale, scaleFactor);
            const nextW = Math.max(1, Math.round(width * effScale));
            const nextH = Math.max(1, Math.round(height * effScale));
            if (nextW === curW && nextH === curH) break;

            curW = nextW;
            curH = nextH;
            const { canvas: stepCanvas } = renderBitmapToCanvas(
              imageBitmap,
              curW,
              curH,
              actualFmt === "jpg" ? safeMatte : null
            );
            lastStepCanvas = stepCanvas;

            // 3-step quality search in [0.45, 0.82]
            const loBlob = await encodeLossy(stepCanvas, 0.45, curW, curH);
            if (loBlob.size < resultBlob.size) {
              resultBlob = loBlob;
              qualityUsed = 45;
              finalW = curW;
              finalH = curH;
            }

            if (loBlob.size <= targetBytes) {
              let bestStepBlob = loBlob;
              let bestStepQ = 0.45;
              const hiBlob = await encodeLossy(stepCanvas, 0.82, curW, curH);
              if (hiBlob.size <= targetBytes) {
                bestStepBlob = hiBlob;
                bestStepQ = 0.82;
              } else {
                const midQ = (0.45 + 0.82) * 0.5;
                const midBlob = await encodeLossy(stepCanvas, midQ, curW, curH);
                if (midBlob.size <= targetBytes) {
                  bestStepBlob = midBlob;
                  bestStepQ = midQ;
                }
              }
              resultBlob = bestStepBlob;
              qualityUsed = Math.round(bestStepQ * 100);
              finalW = curW;
              finalH = curH;
              break;
            }

            refSize = loBlob.size;
          }

          if (resultBlob.size > targetBytes && lastStepCanvas !== workCanvas) {
            const rescueBlob = await encodeLossy(lastStepCanvas, 0.28, curW, curH);
            if (rescueBlob.size < resultBlob.size) {
              resultBlob = rescueBlob;
              qualityUsed = 28;
              finalW = curW;
              finalH = curH;
            }
          }
        }
      }
    } else {
      // Quality-driven encode + Anti-Inflation Guard for matching-MIME unresized inputs
      let bestBlob = await encodeLossy(workCanvas, qNorm, width, height);
      let bestQ = qNorm;

      const sameInputMime =
        !resized &&
        sourceFile instanceof Blob &&
        sourceFile.size > 0 &&
        canonicalMime(sourceFile.type) === actualMime;

      if (sameInputMime && bestBlob.size >= sourceFile.size) {
        if (qNorm < 0.99) {
          let lastTriedQ = qNorm;
          for (const delta of [0.08, 0.16, 0.24]) {
            const candQ = Math.max(0.52, Math.round((qNorm - delta) * 100) / 100);
            if (candQ >= lastTriedQ) continue;
            lastTriedQ = candQ;
            const candBlob = await encodeLossy(workCanvas, candQ, width, height);
            if (candBlob.size < bestBlob.size) {
              bestBlob = candBlob;
              bestQ = candQ;
            }
            if (bestBlob.size < sourceFile.size) break;
          }
        }
        if (bestBlob.size > sourceFile.size) {
          bestBlob = sourceFile.slice(0, sourceFile.size, actualMime);
        }
      }

      resultBlob = bestBlob;
      qualityUsed = Math.round(bestQ * 100);
    }
  } else {
    // Case B: PNG (Lossless PNG-32 at >=99% unlimited, otherwise Perceptual Indexed PNG-8 vs Lossless)
    const { canvas: workCanvas, ctx: workCtx } = renderBitmapToCanvas(imageBitmap, width, height, null);
    const hasDeflateStream = typeof CompressionStream === "function";

    throwIfAborted(signal);
    const losslessBlob = await canvasToBlob(workCanvas, "image/png");
    throwIfAborted(signal);

    if (qNorm >= 0.99 && targetBytes === 0) {
      resultBlob = losslessBlob;
      qualityUsed = qualityInt;
    } else if (!hasDeflateStream) {
      resultBlob = losslessBlob;
      qualityUsed = qualityInt;
    } else {
      const initialPalette = mapQualityToPngPaletteSize(qNorm);
      const rgba = workCtx.getImageData(0, 0, width, height).data;
      throwIfAborted(signal);
      const quantBytes = await encodeQuantizedPngBytes(rgba, width, height, initialPalette);
      throwIfAborted(signal);
      const quantBlob = new Blob([quantBytes], { type: "image/png" });

      resultBlob = quantBlob.size <= losslessBlob.size ? quantBlob : losslessBlob;
      qualityUsed = qualityInt;

      if (targetBytes > 0 && resultBlob.size > targetBytes) {
        for (const pSize of [128, 64, 32]) {
          if (pSize >= initialPalette) continue;
          throwIfAborted(signal);
          const candBytes = await encodeQuantizedPngBytes(rgba, width, height, pSize);
          throwIfAborted(signal);
          const candBlob = new Blob([candBytes], { type: "image/png" });
          if (candBlob.size < resultBlob.size) {
            resultBlob = candBlob;
            qualityUsed = pSize === 128 ? 56 : pSize === 64 ? 42 : 30;
          }
          if (resultBlob.size <= targetBytes) break;
        }
      }

      if (targetBytes > 0 && resultBlob.size > targetBytes) {
        let curW = width;
        let curH = height;
        let scaleFactor = 1;
        let refSize = resultBlob.size;
        const stepPalettes = Array.from(new Set([Math.min(256, initialPalette), 64, 32])).sort((a, b) => b - a);

        for (let step = 0; step < 4; step += 1) {
          if (Math.max(curW, curH) <= 240) break;

          const stepMult = Math.max(
            0.55,
            Math.min(0.88, Math.sqrt(targetBytes / Math.max(1, refSize)) * 0.96)
          );
          scaleFactor *= stepMult;
          const minScale = Math.min(1, 240 / Math.max(width, height));
          const effScale = Math.max(minScale, scaleFactor);
          const nextW = Math.max(1, Math.round(width * effScale));
          const nextH = Math.max(1, Math.round(height * effScale));
          if (nextW === curW && nextH === curH) break;

          curW = nextW;
          curH = nextH;
          const { ctx: stepCtx } = renderBitmapToCanvas(imageBitmap, curW, curH, null);
          const stepRgba = stepCtx.getImageData(0, 0, curW, curH).data;

          let metTarget = false;
          for (const pSize of stepPalettes) {
            throwIfAborted(signal);
            const candBytes = await encodeQuantizedPngBytes(stepRgba, curW, curH, pSize);
            throwIfAborted(signal);
            const candBlob = new Blob([candBytes], { type: "image/png" });
            if (candBlob.size < resultBlob.size) {
              resultBlob = candBlob;
              finalW = curW;
              finalH = curH;
              qualityUsed = pSize >= 192 ? 80 : pSize >= 128 ? 58 : pSize >= 64 ? 42 : 30;
            }
            if (candBlob.size <= targetBytes) {
              metTarget = true;
              break;
            }
          }
          if (metTarget) break;
          refSize = resultBlob.size;
        }
      }
    }

    // Anti-inflation guard when re-saving an already-optimized unresized PNG without a target cap
    if (
      targetBytes === 0 &&
      !resized &&
      sourceFile instanceof Blob &&
      sourceFile.size > 0 &&
      canonicalMime(sourceFile.type) === "image/png" &&
      resultBlob.size > sourceFile.size
    ) {
      resultBlob = sourceFile.slice(0, sourceFile.size, "image/png");
    }
  }

  let referenceBlob;
  if (sourceFile instanceof Blob) {
    referenceBlob = sourceFile;
  } else {
    const { canvas: refCanvas } = renderBitmapToCanvas(imageBitmap, finalW, finalH, null);
    throwIfAborted(signal);
    referenceBlob = await canvasToBlob(refCanvas, "image/png");
  }

  const origBytesForSummary = sourceFile?.size || resultBlob.size;
  const summary = summarizeCompression({
    originalBytes: origBytesForSummary,
    compressedBytes: resultBlob.size,
  });

  return {
    resultBlob,
    referenceBlob,
    width: finalW,
    height: finalH,
    format: actualFmt,
    mime: resultBlob.type || actualMime,
    qualityUsed,
    targetMaxKB: targetBytes > 0 ? Math.round(targetBytes / 1024) : 0,
    targetMet: targetBytes > 0 ? resultBlob.size <= targetBytes : null,
    elapsedMs: Math.round(performance.now() - startedAt),
    provider: "local",
    originalBytes: sourceFile?.size || 0,
    compressedBytes: resultBlob.size,
    ...summary,
  };
}
