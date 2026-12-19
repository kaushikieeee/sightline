/**
 * @fileoverview Pure monochrome 2D tactical HUD reticle, perspective lane-corridor overlay,
 * and smooth anti-aliased 256-bin luminance histogram renderer.
 * Strictly achromatic (#000000 / #FFFFFF / neutral alpha) — zero chromatic accents.
 * @author Kaushik S <https://kaushikieee.dev>
 */

import type { SafeSpeedAssessment } from '../adas/speedPhysics';
import type { DetectedVru } from '../adas/vruDetector';
import type { ProjectedPathSample } from '../services/synthetic';
import type { FrameTelemetry, HudOptions } from '../types/pipeline';

export function renderTacticalHud(
  hudCanvas: HTMLCanvasElement,
  glCanvas: HTMLCanvasElement,
  hud: HudOptions,
  vruTargets: ReadonlyArray<DetectedVru> = [],
  speedAssessment: SafeSpeedAssessment | null = null,
  aiPath: ReadonlyArray<ProjectedPathSample> = [],
  takeoverActive = false,
  compareSplit: number | null = null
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

  const hasAdasOverlay =
    vruTargets.length > 0 || speedAssessment !== null || aiPath.length > 1 || compareSplit !== null;
  if (!hud.showReticle && !hud.showCorridor && !hud.showGrid && !hasAdasOverlay) return;
  if (!glCanvas.width || !glCanvas.height) return;

  const scale = Math.min(cw / glCanvas.width, ch / glCanvas.height);
  const dw = glCanvas.width * scale;
  const dh = glCanvas.height * scale;
  const x0 = (cw - dw) * 0.5;
  const y0 = (ch - dh) * 0.5;

  ctx.save();
  ctx.lineWidth = Math.max(1, 1 * dpr);

  // When in Compare mode, clip AI path & VRU brackets strictly to the right (Sightline) side
  // so the left half remains 100% pure unaltered Original!
  if (compareSplit !== null) {
    ctx.save();
    const splitPx = x0 + compareSplit * dw;
    ctx.beginPath();
    ctx.rect(splitPx, y0, Math.max(0, x0 + dw - splitPx), dh);
    ctx.clip();
  }

  // Curved AI Autopilot Driving Path Ribbon (pure monochrome white translucent corridor)
  if (aiPath.length >= 2) {
    ctx.beginPath();
    ctx.moveTo(x0 + aiPath[0].leftX * dw, y0 + aiPath[0].y * dh);
    for (let i = 1; i < aiPath.length; i++) {
      ctx.lineTo(x0 + aiPath[i].leftX * dw, y0 + aiPath[i].y * dh);
    }
    for (let i = aiPath.length - 1; i >= 0; i--) {
      ctx.lineTo(x0 + aiPath[i].rightX * dw, y0 + aiPath[i].y * dh);
    }
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, y0 + aiPath[0].y * dh, 0, y0 + aiPath[aiPath.length - 1].y * dh);
    grad.addColorStop(0, takeoverActive ? 'rgba(255, 255, 255, 0.28)' : 'rgba(255, 255, 255, 0.14)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0.01)');
    ctx.fillStyle = grad;
    ctx.fill();

    // Crisp monochrome corridor rails
    ctx.strokeStyle = takeoverActive ? 'rgba(255, 255, 255, 0.92)' : 'rgba(255, 255, 255, 0.50)';
    ctx.lineWidth = (takeoverActive ? 2.2 : 1.35) * dpr;
    ctx.beginPath();
    ctx.moveTo(x0 + aiPath[0].leftX * dw, y0 + aiPath[0].y * dh);
    for (let i = 1; i < aiPath.length; i++) {
      ctx.lineTo(x0 + aiPath[i].leftX * dw, y0 + aiPath[i].y * dh);
    }
    ctx.moveTo(x0 + aiPath[0].rightX * dw, y0 + aiPath[0].y * dh);
    for (let i = 1; i < aiPath.length; i++) {
      ctx.lineTo(x0 + aiPath[i].rightX * dw, y0 + aiPath[i].y * dh);
    }
    ctx.stroke();

    // Center AI trajectory dashed spine
    ctx.strokeStyle = takeoverActive ? 'rgba(255, 255, 255, 0.85)' : 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 1.1 * dpr;
    ctx.setLineDash([6 * dpr, 7 * dpr]);
    ctx.beginPath();
    ctx.moveTo(x0 + aiPath[0].centerX * dw, y0 + aiPath[0].y * dh);
    for (let i = 1; i < aiPath.length; i++) {
      ctx.lineTo(x0 + aiPath[i].centerX * dw, y0 + aiPath[i].y * dh);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }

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

  // Draw monochrome VRU (Person / Two-Wheeler / Obstacle) corner target brackets
  if (vruTargets.length > 0) {
    ctx.font = `600 ${Math.round(11 * dpr)}px -apple-system, BlinkMacSystemFont, "Inter", sans-serif`;
    for (const target of vruTargets) {
      const bx = x0 + target.x * dw;
      const by = y0 + target.y * dh;
      const bw = Math.max(24 * dpr, target.w * dw);
      const bh = Math.max(24 * dpr, target.h * dh);
      const corner = Math.min(12 * dpr, bw * 0.28, bh * 0.28);

      ctx.strokeStyle = target.urgent ? '#ffffff' : 'rgba(255, 255, 255, 0.78)';
      ctx.lineWidth = (target.urgent ? 2 : 1.3) * dpr;

      ctx.beginPath();
      // Top-left
      ctx.moveTo(bx, by + corner); ctx.lineTo(bx, by); ctx.lineTo(bx + corner, by);
      // Top-right
      ctx.moveTo(bx + bw - corner, by); ctx.lineTo(bx + bw, by); ctx.lineTo(bx + bw, by + corner);
      // Bottom-left
      ctx.moveTo(bx, by + bh - corner); ctx.lineTo(bx, by + bh); ctx.lineTo(bx + corner, by + bh);
      // Bottom-right
      ctx.moveTo(bx + bw - corner, by + bh); ctx.lineTo(bx + bw, by + bh); ctx.lineTo(bx + bw, by + bh - corner);
      ctx.stroke();

      const ttcLabel = target.ttcSec !== null ? ` · ${target.ttcSec}s` : '';
      const tag = `${target.kind} · ${target.distanceMeters}m${ttcLabel}`;
      const padX = 6 * dpr;
      const tagW = ctx.measureText(tag).width + padX * 2;
      const tagH = 18 * dpr;
      const tagY = Math.max(y0 + 4 * dpr, by - tagH - 4 * dpr);

      ctx.fillStyle = target.urgent ? '#ffffff' : 'rgba(0, 0, 0, 0.78)';
      ctx.fillRect(bx, tagY, tagW, tagH);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
      ctx.lineWidth = 1 * dpr;
      ctx.strokeRect(bx, tagY, tagW, tagH);

      ctx.fillStyle = target.urgent ? '#000000' : '#ffffff';
      ctx.fillText(tag, bx + padX, tagY + 13 * dpr);
    }
  }

  // End right-half Compare clip before drawing Compare labels/handle & bottom speed pill
  if (compareSplit !== null) {
    ctx.restore();

    const splitPx = x0 + compareSplit * dw;
    const pillFont = `600 ${Math.round(11.5 * dpr)}px -apple-system, BlinkMacSystemFont, "Inter", sans-serif`;
    ctx.font = pillFont;

    // Left badge: "Original"
    if (splitPx - x0 > 90 * dpr) {
      const txt = 'Original';
      const tw = ctx.measureText(txt).width + 18 * dpr;
      const th = 24 * dpr;
      const lx = x0 + 16 * dpr;
      const ly = y0 + 16 * dpr;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.76)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 1 * dpr;
      ctx.beginPath();
      ctx.roundRect(lx, ly, tw, th, 999);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(txt, lx + 9 * dpr, ly + 16 * dpr);
    }

    // Right badge: "Sightline"
    if (x0 + dw - splitPx > 96 * dpr) {
      const txt = 'Sightline';
      const tw = ctx.measureText(txt).width + 18 * dpr;
      const th = 24 * dpr;
      const rx = x0 + dw - tw - 16 * dpr;
      const ry = y0 + 16 * dpr;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(rx, ry, tw, th, 999);
      ctx.fill();
      ctx.fillStyle = '#000000';
      ctx.fillText(txt, rx + 9 * dpr, ry + 16 * dpr);
    }

    // Center draggable monochrome handle on the vertical divider
    const cy = y0 + dh * 0.5;
    const hr = 15 * dpr;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 1.5 * dpr;
    ctx.beginPath();
    ctx.arc(splitPx, cy, hr, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Crisp left/right chevrons inside handle
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 1.6 * dpr;
    ctx.beginPath();
    ctx.moveTo(splitPx - 3.5 * dpr, cy - 4 * dpr);
    ctx.lineTo(splitPx - 7.5 * dpr, cy);
    ctx.lineTo(splitPx - 3.5 * dpr, cy + 4 * dpr);
    ctx.moveTo(splitPx + 3.5 * dpr, cy - 4 * dpr);
    ctx.lineTo(splitPx + 7.5 * dpr, cy);
    ctx.lineTo(splitPx + 3.5 * dpr, cy + 4 * dpr);
    ctx.stroke();
  }

  // Minimal monochrome ADAS Safe-Speed & Sightline pill at bottom-center of stage
  if (speedAssessment) {
    const isDanger = speedAssessment.status === 'danger';
    const isCaution = speedAssessment.status === 'caution';
    const pillW = Math.min(dw - 24 * dpr, 330 * dpr);
    const pillH = 38 * dpr;
    const px = x0 + (dw - pillW) * 0.5;
    const py = y0 + dh - pillH - 16 * dpr;

    ctx.fillStyle = isDanger ? '#ffffff' : 'rgba(6, 6, 6, 0.80)';
    ctx.strokeStyle = isDanger ? '#ffffff' : isCaution ? 'rgba(255,255,255,0.65)' : 'rgba(255,255,255,0.22)';
    ctx.lineWidth = (isDanger ? 1.5 : 1) * dpr;

    ctx.beginPath();
    ctx.roundRect(px, py, pillW, pillH, 10 * dpr);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isDanger ? '#000000' : '#ffffff';
    ctx.font = `600 ${Math.round(12 * dpr)}px -apple-system, BlinkMacSystemFont, "Inter", sans-serif`;
    const mainTxt = isDanger
      ? `SLOW DOWN · Safe max ${speedAssessment.safeMaxSpeedKmh} km/h`
      : `Safe max ${speedAssessment.safeMaxSpeedKmh} km/h · Visibility ${speedAssessment.visibilityMeters} m`;
    ctx.fillText(mainTxt, px + 12 * dpr, py + 16 * dpr);

    // Stopping distance vs visibility bar
    const barX = px + 12 * dpr;
    const barY = py + 25 * dpr;
    const barW = pillW - 24 * dpr;
    const barH = 4 * dpr;
    const fillFrac = Math.min(1, Math.max(0.05, speedAssessment.sightlineRatio));

    ctx.fillStyle = isDanger ? 'rgba(0,0,0,0.2)' : 'rgba(255,255,255,0.18)';
    ctx.fillRect(barX, barY, barW, barH);
    ctx.fillStyle = isDanger ? '#000000' : '#ffffff';
    ctx.fillRect(barX, barY, barW * fillFrac, barH);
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
