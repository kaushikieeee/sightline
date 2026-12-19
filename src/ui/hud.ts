/**
 * @fileoverview Pure monochrome 2D tactical HUD reticle, perspective lane-corridor overlay,
 * and 256-bin real-time luminance histogram renderer.
 * Strictly Black & White (#000000 / #FFFFFF / neutral alpha) — zero chromatic accents.
 * @author Kaushik S <https://kaushikieee.dev>
 */

import type { FrameTelemetry, HudOptions } from '../types/pipeline';

/**
 * Draws the geometric reticle, horizon pitch ticks, perspective lane guides,
 * and optical calibration grid onto the transparent HUD overlay canvas.
 *
 * @param {HTMLCanvasElement} hudCanvas - Overlay `<canvas>` matching viewport size.
 * @param {HTMLCanvasElement} glCanvas - Primary WebGL canvas (for aspect-fitted content rect).
 * @param {HudOptions} hud - Current HUD configuration.
 */
export function renderTacticalHud(
  hudCanvas: HTMLCanvasElement,
  glCanvas: HTMLCanvasElement,
  hud: HudOptions
): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cw = Math.max(1, Math.round(window.innerWidth * dpr));
  const ch = Math.max(1, Math.round(window.innerHeight * dpr));
  if (hudCanvas.width !== cw || hudCanvas.height !== ch) {
    hudCanvas.width = cw;
    hudCanvas.height = ch;
  }

  const ctx = hudCanvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, cw, ch);

  if (!hud.showReticle && !hud.showCorridor && !hud.showGrid) return;
  if (!glCanvas.width || !glCanvas.height) return;

  // Compute aspect-fitted image rectangle inside viewport
  const scale = Math.min(cw / glCanvas.width, ch / glCanvas.height);
  const dw = glCanvas.width * scale;
  const dh = glCanvas.height * scale;
  const x0 = (cw - dw) * 0.5;
  const y0 = (ch - dh) * 0.5;

  ctx.save();
  ctx.lineWidth = Math.max(1, 1 * dpr);

  // 1. Calibration Rule-of-Thirds Grid
  if (hud.showGrid) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.setLineDash([4 * dpr, 4 * dpr]);
    ctx.beginPath();
    for (let i = 1; i <= 2; i++) {
      const gx = x0 + (dw * i) / 3;
      const gy = y0 + (dh * i) / 3;
      ctx.moveTo(gx, y0);
      ctx.lineTo(gx, y0 + dh);
      ctx.moveTo(x0, gy);
      ctx.lineTo(x0 + dw, gy);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }

  const cx = x0 + dw * 0.5;
  const hy = y0 + dh * hud.horizonY;

  // 2. Perspective Lane Corridor Guides
  if (hud.showCorridor) {
    const bottomY = y0 + dh;
    const halfBase = dw * 0.5 * hud.laneSpread;
    const halfApex = dw * 0.045;

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = Math.max(1.25, 1.4 * dpr);
    ctx.beginPath();
    // Left lane boundary
    ctx.moveTo(cx - halfBase, bottomY);
    ctx.lineTo(cx - halfApex, hy + dh * 0.03);
    // Right lane boundary
    ctx.moveTo(cx + halfBase, bottomY);
    ctx.lineTo(cx + halfApex, hy + dh * 0.03);
    ctx.stroke();

    // Distance headway range ticks (25%, 50%, 75% down road plane)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = Math.max(1, 1 * dpr);
    for (const frac of [0.25, 0.5, 0.75]) {
      const ty = hy + (bottomY - hy) * frac;
      const hw = halfApex + (halfBase - halfApex) * frac;
      const tickLen = 8 * dpr;
      ctx.beginPath();
      ctx.moveTo(cx - hw, ty);
      ctx.lineTo(cx - hw + tickLen, ty);
      ctx.moveTo(cx + hw, ty);
      ctx.lineTo(cx + hw - tickLen, ty);
      ctx.stroke();
    }
  }

  // 3. Horizon Pitch Line & Vanishing-Point Optical Reticle
  if (hud.showReticle) {
    const r = 16 * dpr;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = Math.max(1, 1.2 * dpr);

    // Horizon wings
    ctx.beginPath();
    ctx.moveTo(x0 + dw * 0.18, hy);
    ctx.lineTo(cx - r * 1.6, hy);
    ctx.moveTo(cx + r * 1.6, hy);
    ctx.lineTo(x0 + dw * 0.82, hy);
    ctx.stroke();

    // Vanishing point bracket reticle
    ctx.beginPath();
    ctx.arc(cx, hy, r, 0, Math.PI * 2);
    ctx.stroke();

    // Center micro-ticks
    ctx.beginPath();
    ctx.moveTo(cx, hy - r * 1.6);
    ctx.lineTo(cx, hy - r * 0.65);
    ctx.moveTo(cx, hy + r * 0.65);
    ctx.lineTo(cx, hy + r * 1.6);
    ctx.stroke();

    // Pitch ladder marks
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
    for (const step of [-2, -1, 1, 2]) {
      const py = hy + step * 24 * dpr;
      if (py < y0 + 10 || py > y0 + dh - 10) continue;
      const w = (18 - Math.abs(step) * 4) * dpr;
      ctx.beginPath();
      ctx.moveTo(cx - w, py);
      ctx.lineTo(cx - 5 * dpr, py);
      ctx.moveTo(cx + 5 * dpr, py);
      ctx.lineTo(cx + w, py);
      ctx.stroke();
    }
  }

  ctx.restore();
}

/**
 * Renders a crisp 256-bin monochrome luminance histogram with airlight vertical marker.
 *
 * @param {HTMLCanvasElement} histCanvas - 256×54 histogram canvas.
 * @param {FrameTelemetry} telemetry - Current frame radiometric telemetry.
 */
export function renderMonochromeHistogram(
  histCanvas: HTMLCanvasElement,
  telemetry: FrameTelemetry
): void {
  const ctx = histCanvas.getContext('2d');
  if (!ctx) return;

  const W = histCanvas.width;
  const H = histCanvas.height;
  ctx.fillStyle = '#050505';
  ctx.fillRect(0, 0, W, H);

  // Quarter-scale vertical reference hairlines
  ctx.fillStyle = '#191919';
  for (const q of [64, 128, 192]) {
    ctx.fillRect(q, 0, 1, H);
  }

  const maxCount = Math.max(1, telemetry.maxHistBin);
  const hist = telemetry.histogram;

  ctx.fillStyle = '#d4d4d4';
  for (let i = 0; i < 256; i++) {
    const count = hist[i] ?? 0;
    if (count === 0) continue;
    const norm = Math.min(1, Math.sqrt(count / maxCount));
    const barH = Math.max(1, Math.round(norm * (H - 4)));
    const x = Math.round((i / 256) * W);
    ctx.fillRect(x, H - barH, 1, barH);
  }

  // Airlight A marker line in stark pure white
  const airX = Math.min(W - 1, Math.max(0, Math.round(telemetry.airlight * (W - 1))));
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(airX, 0, 1, H);
}
