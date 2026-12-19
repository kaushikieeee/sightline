/**
 * @fileoverview Pure monochrome 2D tactical HUD reticle, perspective lane-corridor overlay,
 * and smooth anti-aliased 256-bin luminance histogram renderer.
 * Strictly achromatic (#000000 / #FFFFFF / neutral alpha) — zero chromatic accents.
 * @author Kaushik S <https://kaushikieee.dev>
 */

import type { FrameTelemetry, HudOptions } from '../types/pipeline';

export function renderTacticalHud(
  hudCanvas: HTMLCanvasElement,
  glCanvas: HTMLCanvasElement,
  hud: HudOptions
): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cw = Math.max(1, Math.round((hudCanvas.clientWidth || window.innerWidth) * dpr));
  const ch = Math.max(1, Math.round((hudCanvas.clientHeight || window.innerHeight) * dpr));
  if (hudCanvas.width !== cw || hudCanvas.height !== ch) {
    hudCanvas.width = cw;
    hudCanvas.height = ch;
  }

  const ctx = hudCanvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, cw, ch);

  if (!hud.showReticle && !hud.showCorridor && !hud.showGrid) return;
  if (!glCanvas.width || !glCanvas.height) return;

  const scale = Math.min(cw / glCanvas.width, ch / glCanvas.height);
  const dw = glCanvas.width * scale;
  const dh = glCanvas.height * scale;
  const x0 = (cw - dw) * 0.5;
  const y0 = (ch - dh) * 0.5;

  ctx.save();
  ctx.lineWidth = Math.max(1, 1 * dpr);

  if (hud.showGrid) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.setLineDash([4 * dpr, 5 * dpr]);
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

  if (hud.showCorridor) {
    const bottomY = y0 + dh;
    const halfBase = dw * 0.5 * hud.laneSpread;
    const halfApex = dw * 0.045;

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.62)';
    ctx.lineWidth = Math.max(1, 1.25 * dpr);
    ctx.beginPath();
    ctx.moveTo(cx - halfBase, bottomY);
    ctx.lineTo(cx - halfApex, hy + dh * 0.03);
    ctx.moveTo(cx + halfBase, bottomY);
    ctx.lineTo(cx + halfApex, hy + dh * 0.03);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
    ctx.lineWidth = Math.max(1, 1 * dpr);
    for (const frac of [0.25, 0.5, 0.75]) {
      const ty = hy + (bottomY - hy) * frac;
      const hw = halfApex + (halfBase - halfApex) * frac;
      const tickLen = 9 * dpr;
      ctx.beginPath();
      ctx.moveTo(cx - hw, ty);
      ctx.lineTo(cx - hw + tickLen, ty);
      ctx.moveTo(cx + hw, ty);
      ctx.lineTo(cx + hw - tickLen, ty);
      ctx.stroke();
    }
  }

  if (hud.showReticle) {
    const r = 15 * dpr;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.lineWidth = Math.max(1, 1.15 * dpr);

    ctx.beginPath();
    ctx.moveTo(x0 + dw * 0.22, hy);
    ctx.lineTo(cx - r * 1.5, hy);
    ctx.moveTo(cx + r * 1.5, hy);
    ctx.lineTo(x0 + dw * 0.78, hy);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, hy, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx, hy - r * 1.5);
    ctx.lineTo(cx, hy - r * 0.65);
    ctx.moveTo(cx, hy + r * 0.65);
    ctx.lineTo(cx, hy + r * 1.5);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
    for (const step of [-2, -1, 1, 2]) {
      const py = hy + step * 24 * dpr;
      if (py < y0 + 10 || py > y0 + dh - 10) continue;
      const w = (16 - Math.abs(step) * 3.5) * dpr;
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
 * Renders a smooth anti-aliased filled monochrome luminance curve with Airlight marker.
 */
export function renderMonochromeHistogram(
  histCanvas: HTMLCanvasElement,
  telemetry: FrameTelemetry
): void {
  const ctx = histCanvas.getContext('2d');
  if (!ctx) return;

  const W = histCanvas.width;
  const H = histCanvas.height;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#070707';
  ctx.fillRect(0, 0, W, H);

  // Subtle vertical quartile hairlines
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  for (const q of [0.25, 0.5, 0.75]) {
    ctx.fillRect(Math.round(W * q), 0, 1, H);
  }

  const maxCount = Math.max(1, telemetry.maxHistBin);
  const hist = telemetry.histogram;

  // 3-bin smooth curve for clean studio waveform silhouette
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let i = 0; i < 256; i++) {
    const prev = hist[Math.max(0, i - 1)] ?? 0;
    const curr = hist[i] ?? 0;
    const next = hist[Math.min(255, i + 1)] ?? 0;
    const smooth = (prev + curr * 2 + next) * 0.25;
    const norm = Math.min(1, Math.sqrt(smooth / maxCount));
    const x = (i / 255) * W;
    const y = H - norm * (H - 5) - 1;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, H);
  ctx.closePath();

  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.42)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0.04)');
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.86)';
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // Airlight A vertical indicator
  const airX = Math.min(W - 1, Math.max(1, Math.round(telemetry.airlight * (W - 1))));
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(airX, 0, 1, H);
}
