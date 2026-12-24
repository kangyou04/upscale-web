export const MIN_FRAME_DELAY_SEC = 0.05;
export const MAX_FRAME_DELAY_SEC = 3.0;
export const DELAY_STEP_SEC = 0.05;

export function clampDelaySec(value, fallback = 0.4) {
  const num = Number(value);
  const base = Number.isFinite(num) ? num : fallback;
  const clamped = Math.min(MAX_FRAME_DELAY_SEC, Math.max(MIN_FRAME_DELAY_SEC, base));
  return Math.round(clamped * 20) / 20;
}

export function summarizeMultiTiming(delays) {
  const list = Array.isArray(delays) && delays.length > 0
    ? delays.map((d) => clampDelaySec(d, 0.4))
    : [];
  if (list.length === 0) {
    return {
      count: 0,
      totalSec: 0,
      minSec: 0,
      maxSec: 0,
      firstSec: 0,
      lastSec: 0,
      isUniform: true,
    };
  }
  let total = 0;
  let minSec = list[0];
  let maxSec = list[0];
  for (const d of list) {
    total += d;
    if (d < minSec) minSec = d;
    if (d > maxSec) maxSec = d;
  }
  return {
    count: list.length,
    totalSec: Math.round(total * 100) / 100,
    minSec,
    maxSec,
    firstSec: list[0],
    lastSec: list[list.length - 1],
    isUniform: Math.abs(maxSec - minSec) < 0.001,
  };
}
