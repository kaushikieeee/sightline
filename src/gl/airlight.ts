/**
 * @fileoverview Pure, unit-testable radiometric histogram, ROI airlight quantile estimator,
 * and shadow/highlight clipping analyzer operating on the 1/8-resolution luminance buffer.
 * @author Kaushik S <https://kaushikieee.dev>
 */

export interface RadiometricStats {
  /** Estimated atmospheric veil luminance in [0.15, 1.0]. */
  airlight: number;
  /** Mean frame luminance in [0, 1]. */
  meanLuminance: number;
  /** Percentage of pixels near shadow floor (<= bin 3) in [0, 100]. */
  shadowClipPct: number;
  /** Percentage of pixels near highlight ceiling (>= bin 252) in [0, 100]. */
  highlightClipPct: number;
  /** Peak bin count across interior bins (used for normalizing histogram display). */
  maxHistBin: number;
}

/**
 * Checks whether pixel `(x, y)` inside a `w × h` grid falls inside the selected Airlight ROI.
 * Note: WebGL `readPixels` row `y = 0` corresponds to the bottom of the viewport,
 * while `y = h - 1` corresponds to the top (sky/horizon).
 *
 * @param {number} x - Column index `[0, w - 1]`.
 * @param {number} y - Row index `[0, h - 1]` (0 = bottom, h-1 = top).
 * @param {number} w - Buffer width.
 * @param {number} h - Buffer height.
 * @param {number} roiMode - `0` Full, `1` Upper 50%, `2` Mid Horizon 30–70%, `3` Center Corridor.
 * @returns {boolean} True if pixel belongs to the airlight estimation zone.
 */
export function isPixelInAirlightRoi(
  x: number,
  y: number,
  w: number,
  h: number,
  roiMode: number
): boolean {
  const nx = (x + 0.5) / Math.max(1, w);
  const ny = (y + 0.5) / Math.max(1, h); // 0 = bottom, 1 = top sky
  switch (Math.round(roiMode)) {
    case 1: // Upper Horizon (Top 50% of image)
      return ny >= 0.5;
    case 2: // Horizon Band (35% to 75% vertical band)
      return ny >= 0.35 && ny <= 0.75;
    case 3: // Center Corridor
      return nx >= 0.25 && nx <= 0.75 && ny >= 0.25 && ny <= 0.85;
    case 0:
    default:
      return true;
  }
}

/**
 * Computes a 256-bin luminance histogram, ROI airlight quantile, mean luminance,
 * and clipping percentages from an RGBA `Uint8Array` where `.g` holds mean luminance.
 *
 * @param {Uint8Array} rgba - RGBA pixel readback buffer (`w * h * 4` bytes).
 * @param {number} w - Buffer width.
 * @param {number} h - Buffer height.
 * @param {number} quantile - Target percentile in `[0.90, 0.999]`.
 * @param {number} roiMode - Spatial ROI selector (`0..3`).
 * @param {Uint32Array} [outHist] - Optional reusable 256-bin histogram buffer.
 * @returns {RadiometricStats & { histogram: Uint32Array }} Computed radiometric metrics.
 */
export function analyzeLuminanceBuffer(
  rgba: Uint8Array,
  w: number,
  h: number,
  quantile: number,
  roiMode: number,
  outHist?: Uint32Array
): RadiometricStats & { histogram: Uint32Array } {
  const fullHist = outHist ?? new Uint32Array(256);
  fullHist.fill(0);
  const roiHist = new Uint32Array(256);

  const totalPixels = Math.max(1, w * h);
  let roiCount = 0;
  let lumSum = 0;

  for (let y = 0; y < h; y++) {
    const rowOffset = y * w;
    for (let x = 0; x < w; x++) {
      const idx = (rowOffset + x) * 4;
      const lumaBin = rgba[idx + 1] ?? 0;
      fullHist[lumaBin]++;
      lumSum += lumaBin;

      if (isPixelInAirlightRoi(x, y, w, h, roiMode)) {
        roiHist[lumaBin]++;
        roiCount++;
      }
    }
  }

  const activeHist = roiCount > 0 ? roiHist : fullHist;
  const activeTotal = roiCount > 0 ? roiCount : totalPixels;
  const clampedQ = Math.min(0.9995, Math.max(0.5, quantile));
  const targetCount = activeTotal * clampedQ;

  let cumulative = 0;
  let quantileBin = 255;
  for (let bin = 0; bin < 256; bin++) {
    cumulative += activeHist[bin];
    if (cumulative >= targetCount) {
      quantileBin = bin;
      break;
    }
  }

  const airlight = Math.min(1.0, Math.max(0.2, quantileBin / 255));
  const meanLuminance = lumSum / (totalPixels * 255);

  const shadowPixels = fullHist[0] + fullHist[1] + fullHist[2] + fullHist[3];
  const highlightPixels = fullHist[252] + fullHist[253] + fullHist[254] + fullHist[255];

  let maxHistBin = 1;
  for (let b = 2; b < 254; b++) {
    if (fullHist[b] > maxHistBin) maxHistBin = fullHist[b];
  }

  return {
    airlight,
    meanLuminance,
    shadowClipPct: (shadowPixels / totalPixels) * 100,
    highlightClipPct: (highlightPixels / totalPixels) * 100,
    maxHistBin,
    histogram: fullHist,
  };
}
