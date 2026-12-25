/**
 * Zero-dependency browser-local animated GIF decoder.
 * Uses native WebCodecs ImageDecoder when available (Chrome/Edge),
 * with a pure-JS GIF89a LZW + disposal fallback (Firefox/Safari/Node tests).
 */

const MAX_DECODE_FRAMES = 400;

function readSubBlocks(bytes, offset) {
  const chunks = [];
  let total = 0;
  let i = offset;
  while (i < bytes.length) {
    const size = bytes[i++];
    if (size === 0) break;
    const end = Math.min(bytes.length, i + size);
    chunks.push(bytes.subarray(i, end));
    total += end - i;
    i = end;
  }
  const out = new Uint8Array(total);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return { data: out, nextOffset: i };
}

function lzwDecode(minCodeSize, data, pixelCount) {
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  let codeSize = minCodeSize + 1;
  let codeMask = (1 << codeSize) - 1;

  const prefix = new Int32Array(4096);
  const suffix = new Uint8Array(4096);
  const stack = new Uint8Array(4096);

  for (let i = 0; i < clearCode; i++) {
    prefix[i] = -1;
    suffix[i] = i;
  }

  let nextCode = eoiCode + 1;
  let prevCode = -1;
  let firstChar = 0;

  const out = new Uint8Array(pixelCount);
  let outPos = 0;

  let bitBuf = 0;
  let bitCount = 0;
  let dataPos = 0;

  while (outPos < pixelCount) {
    while (bitCount < codeSize && dataPos < data.length) {
      bitBuf |= data[dataPos++] << bitCount;
      bitCount += 8;
    }
    if (bitCount < codeSize) break;

    const code = bitBuf & codeMask;
    bitBuf >>= codeSize;
    bitCount -= codeSize;

    if (code === clearCode) {
      codeSize = minCodeSize + 1;
      codeMask = (1 << codeSize) - 1;
      nextCode = eoiCode + 1;
      prevCode = -1;
      continue;
    }
    if (code === eoiCode) break;

    let cur = code;
    let sp = 0;

    if (prevCode === -1) {
      if (cur < clearCode) {
        out[outPos++] = cur;
        prevCode = cur;
        firstChar = cur;
      }
      continue;
    }

    if (cur >= nextCode) {
      stack[sp++] = firstChar;
      cur = prevCode;
    }

    while (cur >= clearCode && sp < 4096) {
      stack[sp++] = suffix[cur];
      cur = prefix[cur];
    }

    firstChar = suffix[cur];
    stack[sp++] = firstChar;

    if (nextCode < 4096) {
      prefix[nextCode] = prevCode;
      suffix[nextCode] = firstChar;
      nextCode++;
      if (nextCode === (1 << codeSize) && codeSize < 12) {
        codeSize++;
        codeMask = (1 << codeSize) - 1;
      }
    }

    prevCode = code;

    while (sp > 0 && outPos < pixelCount) {
      out[outPos++] = stack[--sp];
    }
  }

  return out;
}

/**
 * Pure-JS GIF89a decoder returning full composited RGBA frames.
 * Exported for both browser fallback and Node unit testing.
 */
export function decodeGifBytesFallback(inputBytes, maxFrames = MAX_DECODE_FRAMES) {
  const bytes = inputBytes instanceof Uint8Array ? inputBytes : new Uint8Array(inputBytes);
  if (bytes.length < 13) throw new Error("Invalid GIF: too short");
  const sig = String.fromCharCode(...bytes.subarray(0, 6));
  if (sig !== "GIF87a" && sig !== "GIF89a") {
    throw new Error("Invalid GIF signature");
  }

  const width = bytes[6] | (bytes[7] << 8);
  const height = bytes[8] | (bytes[9] << 8);
  const lsdPacked = bytes[10];
  const hasGct = (lsdPacked & 0x80) !== 0;
  const gctSize = hasGct ? 1 << ((lsdPacked & 0x07) + 1) : 0;

  let i = 13;
  let gct = null;
  if (hasGct) {
    gct = bytes.subarray(i, i + gctSize * 3);
    i += gctSize * 3;
  }

  const canvasRgba = new Uint8ClampedArray(width * height * 4);
  const frames = [];
  let truncated = false;

  let gce = { disposal: 0, hasTrans: false, transIndex: -1, delayMs: 100 };

  while (i < bytes.length) {
    const blk = bytes[i++];
    if (blk === 0x3b) break; // Trailer

    if (blk === 0x21) {
      const label = bytes[i++];
      if (label === 0xf9 && bytes[i] === 4) {
        const packed = bytes[i + 1];
        const delayCs = bytes[i + 2] | (bytes[i + 3] << 8);
        const transIndex = bytes[i + 4];
        gce = {
          disposal: (packed >> 2) & 0x07,
          hasTrans: (packed & 0x01) !== 0,
          transIndex,
          delayMs: delayCs > 0 ? Math.max(20, delayCs * 10) : 100,
        };
        i += 6; // blockSize(1) + 4 bytes + terminator(1)
      } else {
        i = readSubBlocks(bytes, i).nextOffset;
      }
      continue;
    }

    if (blk === 0x2c) {
      const left = bytes[i] | (bytes[i + 1] << 8);
      const top = bytes[i + 2] | (bytes[i + 3] << 8);
      const fw = bytes[i + 4] | (bytes[i + 5] << 8);
      const fh = bytes[i + 6] | (bytes[i + 7] << 8);
      const imgPacked = bytes[i + 8];
      i += 9;

      const hasLct = (imgPacked & 0x80) !== 0;
      const interlaced = (imgPacked & 0x40) !== 0;
      const lctSize = hasLct ? 1 << ((imgPacked & 0x07) + 1) : 0;
      let colorTable = gct;
      if (hasLct) {
        colorTable = bytes.subarray(i, i + lctSize * 3);
        i += lctSize * 3;
      }

      const minCodeSize = bytes[i++];
      const { data: lzwData, nextOffset } = readSubBlocks(bytes, i);
      i = nextOffset;

      if (frames.length >= maxFrames) {
        truncated = true;
        break;
      }

      const prevBackup = gce.disposal === 3 ? new Uint8ClampedArray(canvasRgba) : null;
      const indices = lzwDecode(minCodeSize, lzwData, fw * fh);

      const passStarts = [0, 4, 2, 1];
      const passSteps = [8, 8, 4, 2];
      let srcRow = 0;

      const writeRow = (dstY) => {
        const y = top + dstY;
        if (y < 0 || y >= height) {
          srcRow++;
          return;
        }
        const rowOff = srcRow * fw;
        for (let x = 0; x < fw; x++) {
          const dx = left + x;
          if (dx < 0 || dx >= width) continue;
          const colorIdx = indices[rowOff + x];
          if (gce.hasTrans && colorIdx === gce.transIndex) continue;
          if (!colorTable || colorIdx * 3 + 2 >= colorTable.length) continue;
          const p = (y * width + dx) * 4;
          canvasRgba[p] = colorTable[colorIdx * 3];
          canvasRgba[p + 1] = colorTable[colorIdx * 3 + 1];
          canvasRgba[p + 2] = colorTable[colorIdx * 3 + 2];
          canvasRgba[p + 3] = 255;
        }
        srcRow++;
      };

      if (interlaced) {
        for (let pass = 0; pass < 4; pass++) {
          for (let y = passStarts[pass]; y < fh; y += passSteps[pass]) {
            writeRow(y);
          }
        }
      } else {
        for (let y = 0; y < fh; y++) {
          writeRow(y);
        }
      }

      frames.push({
        rgba: new Uint8ClampedArray(canvasRgba),
        delayMs: gce.delayMs,
      });

      if (gce.disposal === 2) {
        for (let y = 0; y < fh; y++) {
          const dy = top + y;
          if (dy < 0 || dy >= height) continue;
          for (let x = 0; x < fw; x++) {
            const dx = left + x;
            if (dx < 0 || dx >= width) continue;
            const p = (dy * width + dx) * 4;
            canvasRgba[p] = 0;
            canvasRgba[p + 1] = 0;
            canvasRgba[p + 2] = 0;
            canvasRgba[p + 3] = 0;
          }
        }
      } else if (gce.disposal === 3 && prevBackup) {
        canvasRgba.set(prevBackup);
      }

      gce = { disposal: 0, hasTrans: false, transIndex: -1, delayMs: 100 };
      continue;
    }

    break;
  }

  return { width, height, frames, truncated };
}

/**
 * Browser entry point: decodes an animated GIF ArrayBuffer into canvas frames
 * using native ImageDecoder first, falling back to pure-JS GIF89a decoder.
 */
export async function decodeAnimatedGifToCanvases(arrayBuffer, { maxFrames = MAX_DECODE_FRAMES, maxDim = 960 } = {}) {
  const bytes = new Uint8Array(arrayBuffer);

  // Fast native path (Chrome / Edge / Chromium)
  if (typeof ImageDecoder !== "undefined") {
    try {
      const supported = await ImageDecoder.isTypeSupported("image/gif");
      if (supported) {
        const decoder = new ImageDecoder({ data: bytes, type: "image/gif" });
        await decoder.tracks.ready;
        const track = decoder.tracks.selectedTrack;
        const totalFrames = Math.max(1, track?.frameCount || 1);
        const count = Math.min(totalFrames, maxFrames);
        const truncated = totalFrames > maxFrames;

        const frames = [];
        let outW = 0;
        let outH = 0;
        let srcW = 0;
        let srcH = 0;

        for (let i = 0; i < count; i++) {
          const { image } = await decoder.decode({ frameIndex: i });
          try {
            if (i === 0) {
              srcW = image.displayWidth || image.codedWidth;
              srcH = image.displayHeight || image.codedHeight;
              const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
              outW = Math.max(16, Math.round((srcW * scale) / 2) * 2);
              outH = Math.max(16, Math.round((srcH * scale) / 2) * 2);
            }
            const c = document.createElement("canvas");
            c.width = outW;
            c.height = outH;
            const g = c.getContext("2d");
            g.imageSmoothingEnabled = true;
            g.imageSmoothingQuality = "high";
            g.drawImage(image, 0, 0, outW, outH);
            const rawMs = image.duration ? Math.round(image.duration / 1000) : 100;
            frames.push({
              canvas: c,
              delayMs: Math.max(20, rawMs || 100),
            });
          } finally {
            image.close();
          }
        }
        decoder.close();
        if (frames.length > 0) {
          return {
            width: outW,
            height: outH,
            srcWidth: srcW,
            srcHeight: srcH,
            frames,
            truncated,
            decoderUsed: "ImageDecoder",
          };
        }
      }
    } catch {
      // Fall through to pure-JS GIF89a decoder
    }
  }

  // Pure-JS fallback path (Firefox / Safari / older browsers)
  const decoded = decodeGifBytesFallback(bytes, maxFrames);
  if (!decoded.frames.length) {
    throw new Error("No decodable GIF frames found");
  }
  const scale = Math.min(1, maxDim / Math.max(decoded.width, decoded.height));
  const outW = Math.max(16, Math.round((decoded.width * scale) / 2) * 2);
  const outH = Math.max(16, Math.round((decoded.height * scale) / 2) * 2);

  const tmp = document.createElement("canvas");
  tmp.width = decoded.width;
  tmp.height = decoded.height;
  const tg = tmp.getContext("2d");

  const frames = decoded.frames.map((f) => {
    const imgData = new ImageData(f.rgba, decoded.width, decoded.height);
    tg.clearRect(0, 0, decoded.width, decoded.height);
    tg.putImageData(imgData, 0, 0);
    const c = document.createElement("canvas");
    c.width = outW;
    c.height = outH;
    const g = c.getContext("2d");
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = "high";
    g.drawImage(tmp, 0, 0, outW, outH);
    return { canvas: c, delayMs: f.delayMs };
  });

  return {
    width: outW,
    height: outH,
    srcWidth: decoded.width,
    srcHeight: decoded.height,
    frames,
    truncated: decoded.truncated,
    decoderUsed: "FallbackJS",
  };
}
