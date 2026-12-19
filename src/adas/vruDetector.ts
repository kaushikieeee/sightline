/**
 * @fileoverview Lightweight real-time on-device Vulnerable Road User (VRU) & Obstacle Detector.
 * Scans the forward road corridor & rural shoulders in the 1/8-resolution optical buffer
 * to spot pedestrians, two-wheelers, and stalled vehicles hidden in fog — zero ML model downloads.
 * @author Kaushik S <https://kaushikieee.dev>
 */

export type VruKind = 'Person / Rider' | 'Two-Wheeler' | 'Road Obstacle';

export interface DetectedVru {
  id: number;
  kind: VruKind;
  /** Normalized bounding box in viewport coordinates [0..1] (top-left origin). */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Estimated forward distance in meters. */
  distanceMeters: number;
  /** Estimated Time-To-Collision in seconds (null if stationary). */
  ttcSec: number | null;
  /** Risk level based on distance and TTC. */
  urgent: boolean;
}

/**
 * Detects dark/high-contrast vertical silhouettes and sudden corridor intrusions
 * inside the forward road plane using the 1/8-res `mean` RGBA readback buffer.
 *
 * Note: WebGL `readPixels` has row `y = 0` at bottom of image and `y = h - 1` at top.
 *
 * @param {Uint8Array} rgba - 1/8-res RGBA buffer (`.g` = local luminance).
 * @param {number} w - Buffer width.
 * @param {number} h - Buffer height.
 * @param {number} horizonY - Normalized horizon Y from top `[0.15..0.85]`.
 * @param {number} speedKmh - Current vehicle speed in km/h for TTC calculation.
 * @returns {DetectedVru[]} Up to 3 highest-priority road-corridor targets.
 */
export function detectRoadHazards(
  rgba: Uint8Array,
  w: number,
  h: number,
  horizonY: number,
  speedKmh: number
): DetectedVru[] {
  if (w < 12 || h < 8) return [];

  // Convert top-down horizonY into WebGL bottom-up row indices
  const glHorizonRow = Math.round((1 - horizonY) * h);
  const minRow = Math.max(2, Math.round(h * 0.14)); // ignore hood/bottom bumper
  const maxRow = Math.min(h - 2, glHorizonRow + 2);
  if (maxRow <= minRow + 2) return [];

  const minCol = Math.max(1, Math.round(w * 0.16));
  const maxCol = Math.min(w - 2, Math.round(w * 0.84));

  // Compute row-wise median/average background road luminance so dark silhouettes pop cleanly
  const rowMean = new Float32Array(h);
  for (let y = minRow; y < maxRow; y++) {
    let sum = 0;
    let cnt = 0;
    for (let x = minCol; x < maxCol; x++) {
      sum += rgba[(y * w + x) * 4 + 1] ?? 0;
      cnt++;
    }
    rowMean[y] = cnt > 0 ? sum / cnt : 128;
  }

  // Flag pixels significantly darker than their road-row fog/asphalt baseline (silhouettes in fog)
  const mask = new Uint8Array(w * h);
  for (let y = minRow; y < maxRow; y++) {
    const base = rowMean[y];
    const thresh = Math.max(14, base * 0.22);
    for (let x = minCol; x < maxCol; x++) {
      const lum = rgba[(y * w + x) * 4 + 1] ?? 0;
      if (base - lum > thresh) {
        mask[y * w + x] = 1;
      }
    }
  }

  // Simple fast connected-component scan (BFS) to group silhouettes
  const visited = new Uint8Array(w * h);
  const candidates: DetectedVru[] = [];
  const queueX = new Int16Array(w * h);
  const queueY = new Int16Array(w * h);

  let nextId = 1;
  for (let y = minRow; y < maxRow; y++) {
    for (let x = minCol; x < maxCol; x++) {
      const idx = y * w + x;
      if (!mask[idx] || visited[idx]) continue;

      let head = 0;
      let tail = 0;
      queueX[tail] = x;
      queueY[tail] = y;
      tail++;
      visited[idx] = 1;

      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;
      let area = 0;

      while (head < tail) {
        const cx = queueX[head];
        const cy = queueY[head];
        head++;
        area++;

        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;

        const neighbors = [
          [cx + 1, cy],
          [cx - 1, cy],
          [cx, cy + 1],
          [cx, cy - 1],
        ];
        for (const [nx, ny] of neighbors) {
          if (nx < minCol || nx >= maxCol || ny < minRow || ny >= maxRow) continue;
          const nIdx = ny * w + nx;
          if (mask[nIdx] && !visited[nIdx]) {
            visited[nIdx] = 1;
            queueX[tail] = nx;
            queueY[tail] = ny;
            tail++;
          }
        }
      }

      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      // Filter tiny speckle noise and giant road-wide shadows
      if (area < 5 || bw > w * 0.32 || bh > h * 0.45) continue;

      const aspectRatio = bh / Math.max(1, bw);
      let kind: VruKind = 'Road Obstacle';
      if (aspectRatio >= 1.35) {
        kind = 'Person / Rider';
      } else if (aspectRatio >= 0.85 && bw <= w * 0.14) {
        kind = 'Two-Wheeler';
      }

      // Convert WebGL bottom-up box to top-down normalized coordinates [0..1]
      const normX = minX / w;
      const normW = bw / w;
      const normTop = 1 - (maxY + 1) / h;
      const normH = bh / h;
      const bottomFromHorizon = Math.max(0.02, normTop + normH - horizonY);

      // Perspective distance estimate from base row below horizon
      const distanceMeters = Math.round(Math.min(95, Math.max(7, 8.5 / bottomFromHorizon)));
      const speedMs = speedKmh / 3.6;
      const ttcSec = speedMs > 1.5 ? Number((distanceMeters / speedMs).toFixed(1)) : null;
      const urgent = distanceMeters <= 24 || (ttcSec !== null && ttcSec <= 2.4);

      candidates.push({
        id: nextId++,
        kind,
        x: normX,
        y: normTop,
        w: normW,
        h: normH,
        distanceMeters,
        ttcSec,
        urgent,
      });
    }
  }

  // Prioritize closest / most urgent hazards, return top 3
  candidates.sort((a, b) => a.distanceMeters - b.distanceMeters);
  return candidates.slice(0, 3);
}
