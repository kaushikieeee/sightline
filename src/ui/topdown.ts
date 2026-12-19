/**
 * @fileoverview Tesla-style perspective top-down "FSD visualization" for the HUD panel:
 * road lanes, the ego car, surrounding traffic with blinking indicators, pedestrians,
 * riders, obstacles, and the planned Autopilot path.
 * @author Kaushik S <https://kaushikieee.dev>
 */

import type { TopDownState } from '../services/synthetic';

const AMBER = '#ffb300';
const CRIMSON = '#ff2a3c';
const CYAN = '#00e5ff';

export function renderTopDown(cv: HTMLCanvasElement, s: TopDownState): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = Math.max(1, Math.round(cv.clientWidth * dpr));
  const H = Math.max(1, Math.round(cv.clientHeight * dpr));
  if (cv.width !== W || cv.height !== H) {
    cv.width = W;
    cv.height = H;
  }
  const ctx = cv.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, W, H);

  const top = H * 0.04;
  const bottom = H * 0.98;
  const dzMin = -10;
  const dzMax = 85;
  const roadHalf = (s.lanes <= 2 ? 1 : s.lanes / 2) * s.laneW;
  const pxPerM = W / (roadHalf * 2 + 7);

  const q = (dz: number) => {
    const p = (dz - dzMin) / (dzMax - dzMin);
    return 1 - 1 / (1 + p * 2.4);
  };
  const qMax = q(dzMax);
  const Y = (dz: number) => bottom - (bottom - top) * (q(dz) / qMax);
  const S = (dz: number) => 1 - 0.68 * (q(dz) / qMax);
  const X = (lat: number, dz: number) => W / 2 + (lat - s.egoLat) * pxPerM * S(dz);

  // Road surface
  const g = ctx.createLinearGradient(0, top, 0, bottom);
  g.addColorStop(0, 'rgba(255,255,255,0.0)');
  g.addColorStop(1, 'rgba(255,255,255,0.07)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(X(-roadHalf, dzMin), Y(dzMin));
  ctx.lineTo(X(-roadHalf, dzMax), Y(dzMax));
  ctx.lineTo(X(roadHalf, dzMax), Y(dzMax));
  ctx.lineTo(X(roadHalf, dzMin), Y(dzMin));
  ctx.closePath();
  ctx.fill();

  const line = (lat: number, dashed: boolean, color: string, width: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width * dpr;
    ctx.setLineDash(dashed ? [10 * dpr, 12 * dpr] : []);
    ctx.beginPath();
    for (let dz = dzMin; dz <= dzMax; dz += 5) {
      const x = X(lat, dz);
      const y = Y(dz);
      if (dz === dzMin) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  };

  line(-roadHalf, false, 'rgba(255,255,255,0.55)', 1.6);
  line(roadHalf, false, 'rgba(255,255,255,0.55)', 1.6);
  line(0, s.lanes <= 2, 'rgba(255,196,40,0.75)', 1.6);
  if (s.lanes >= 4) {
    const per = s.lanes / 2;
    for (let k = 1; k < per; k++) {
      line(k * s.laneW, true, 'rgba(255,255,255,0.32)', 1.3);
      line(-k * s.laneW, true, 'rgba(255,255,255,0.32)', 1.3);
    }
  }

  // Planned Autopilot path
  ctx.fillStyle = 'rgba(0,229,255,0.14)';
  ctx.beginPath();
  const steps: number[] = [];
  for (let dz = 0; dz <= 60; dz += 4) steps.push(dz);
  const latAt = (dz: number) => {
    const k = Math.min(1, dz / 30);
    const t = k * k * (3 - 2 * k);
    return s.egoLat + (s.plannedLat - s.egoLat) * t;
  };
  steps.forEach((dz, i) => {
    const x = X(latAt(dz) - 0.95, dz);
    if (i === 0) ctx.moveTo(x, Y(dz));
    else ctx.lineTo(x, Y(dz));
  });
  [...steps].reverse().forEach((dz) => ctx.lineTo(X(latAt(dz) + 0.95, dz), Y(dz)));
  ctx.closePath();
  ctx.fill();

  const rrect = (cx: number, cy: number, w: number, h: number, r: number) => {
    ctx.beginPath();
    ctx.roundRect(cx - w / 2, cy - h / 2, w, h, r);
  };

  // Actors back-to-front
  const actors = [...s.actors].sort((a, b) => b.dz - a.dz);
  for (const a of actors) {
    const sc = S(a.dz);
    const cx = X(a.lat, a.dz);
    const yTop = Y(a.dz + a.halfLen);
    const yBot = Y(a.dz - a.halfLen);
    const cy = (yTop + yBot) / 2;
    const h = Math.max(4 * dpr, yBot - yTop);
    const w = a.halfW * 2 * pxPerM * sc;

    if (a.kind === 'ped') {
      ctx.fillStyle = a.urgent ? CRIMSON : '#ffffff';
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(3 * dpr, 0.45 * pxPerM * sc), 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    let fill = 'rgba(205,212,224,0.82)';
    if (a.kind === 'oncoming') fill = 'rgba(150,158,172,0.6)';
    if (a.kind === 'truck') fill = 'rgba(190,198,212,0.85)';
    if (a.kind === 'obstacle') fill = AMBER;
    if (a.kind === 'rider') fill = '#ffffff';
    if (a.urgent) fill = CRIMSON;
    ctx.fillStyle = fill;
    rrect(cx, cy, w, h, Math.min(w, h) * 0.28);
    ctx.fill();

    if (a.blink) {
      const side = a.blink === 'left' ? -1 : 1;
      ctx.fillStyle = AMBER;
      ctx.shadowColor = AMBER;
      ctx.shadowBlur = 10 * dpr;
      ctx.beginPath();
      ctx.arc(cx + side * w * 0.5, yBot - h * 0.12, Math.max(2.4 * dpr, w * 0.16), 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  }

  // Ego car
  const ew = 1.9 * pxPerM * S(0);
  const ey1 = Y(2.3);
  const ey2 = Y(-2.3);
  const ecy = (ey1 + ey2) / 2;
  const eh = ey2 - ey1;
  const eg = ctx.createLinearGradient(0, ey1, 0, ey2);
  eg.addColorStop(0, '#ffffff');
  eg.addColorStop(1, '#c9d2de');
  ctx.fillStyle = eg;
  ctx.shadowColor = 'rgba(0,229,255,0.55)';
  ctx.shadowBlur = 16 * dpr;
  rrect(W / 2, ecy, ew, eh, ew * 0.3);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(10,14,20,0.85)';
  rrect(W / 2, ecy - eh * 0.12, ew * 0.72, eh * 0.28, ew * 0.12);
  ctx.fill();

  if (s.indicator && s.indicatorOn) {
    const side = s.indicator === 'left' ? -1 : 1;
    ctx.fillStyle = AMBER;
    ctx.shadowColor = AMBER;
    ctx.shadowBlur = 14 * dpr;
    for (const yy of [ey1 + eh * 0.12, ey2 - eh * 0.12]) {
      ctx.beginPath();
      ctx.arc(W / 2 + side * ew * 0.52, yy, Math.max(3 * dpr, ew * 0.13), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
  }

  // Subtle cyan horizon fade
  const fade = ctx.createLinearGradient(0, top, 0, top + H * 0.22);
  fade.addColorStop(0, 'rgba(0,0,0,0.9)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, W, top + H * 0.22);
  ctx.globalCompositeOperation = 'source-over';
  void CYAN;
}
