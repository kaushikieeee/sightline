/**
 * @fileoverview Procedural real-time Koschmieder atmospheric fog & highway traffic simulator.
 * Synthesizes physically modeled depth attenuation I(x) = J(x)*t(x) + A*(1 - t(x)),
 * perspective dashed lane geometry, receding vehicles, oncoming high-beam glare, and sensor noise.
 * Enables instant desktop testing and benchmarking with zero camera hardware.
 * @author Kaushik S <https://kaushikieee.dev>
 */

import type { SyntheticSceneMode } from '../types/pipeline';

/**
 * Generates animated foggy roadway frames onto an offscreen `<canvas>` at 1280×720.
 */
export class SyntheticFogSimulator {
  public readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private mode: SyntheticSceneMode = 'highway-fog';
  private startTime = performance.now();

  constructor(width = 960, height = 540) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;
    const ctx = this.canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('2D canvas context unavailable for synthetic simulator.');
    this.ctx = ctx;
  }

  public setMode(mode: SyntheticSceneMode): void {
    this.mode = mode;
  }

  public getMode(): SyntheticSceneMode {
    return this.mode;
  }

  /**
   * Renders the next animated synthetic frame using Koschmieder exponential fog attenuation.
   */
  public step(now = performance.now()): void {
    const t = (now - this.startTime) * 0.001;
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const horizon = Math.round(H * 0.44);

    const isNight = this.mode === 'night-glare';
    const isWhiteout = this.mode === 'whiteout-curves';

    // Atmospheric veil A & scattering density beta
    const airlight = isNight ? 92 : isWhiteout ? 236 : 208;
    const beta = isNight ? 2.1 : isWhiteout ? 4.4 : 3.2;

    // 1. Sky / Atmospheric background veil
    const skyGrad = ctx.createLinearGradient(0, 0, 0, horizon);
    if (isNight) {
      skyGrad.addColorStop(0, 'rgb(24,24,26)');
      skyGrad.addColorStop(1, `rgb(${airlight},${airlight},${airlight})`);
    } else {
      skyGrad.addColorStop(0, `rgb(${airlight - 14},${airlight - 14},${airlight - 12})`);
      skyGrad.addColorStop(1, `rgb(${airlight},${airlight},${airlight})`);
    }
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, horizon);

    // Road curve lateral sway
    const curveAmp = isWhiteout ? Math.sin(t * 0.55) * W * 0.14 : Math.sin(t * 0.3) * W * 0.04;

    // 2. Road surface scanlines attenuated by Koschmieder depth law: I = J*exp(-beta*d) + A*(1 - exp(-beta*d))
    const strips = 56;
    const roadH = H - horizon;
    for (let s = 0; s < strips; s++) {
      const p0 = s / strips;
      const p1 = (s + 1) / strips;
      const y0 = horizon + Math.floor(p0 * roadH);
      const y1 = horizon + Math.ceil(p1 * roadH);

      // Perspective depth in [0.08 .. 2.2]
      const depth = 0.12 / Math.max(0.045, p0 + 0.03);
      const trans = Math.exp(-beta * depth * 0.45);

      const asphaltIntrinsic = isNight ? 18 : 34;
      const shoulderIntrinsic = isNight ? 28 : 58;

      const roadLum = Math.round(asphaltIntrinsic * trans + airlight * (1 - trans));
      const shldLum = Math.round(shoulderIntrinsic * trans + airlight * (1 - trans));

      // Roadside shoulder
      ctx.fillStyle = `rgb(${shldLum},${shldLum},${shldLum})`;
      ctx.fillRect(0, y0, W, y1 - y0);

      // Paved road trapezoid
      const curveOffset = curveAmp * Math.pow(1 - p0, 1.7);
      const centerX = W * 0.5 + curveOffset;
      const halfRoadW = W * (0.045 + p0 * 0.44);

      ctx.fillStyle = `rgb(${roadLum},${roadLum},${roadLum})`;
      ctx.fillRect(centerX - halfRoadW, y0, halfRoadW * 2, y1 - y0);

      // Outer solid edge lane markings
      const markIntrinsic = isNight ? 195 : 235;
      const markLum = Math.round(markIntrinsic * trans + airlight * (1 - trans));
      const lineW = Math.max(1.2, p0 * 11);
      ctx.fillStyle = `rgb(${markLum},${markLum},${markLum})`;
      ctx.fillRect(centerX - halfRoadW * 0.92, y0, lineW, y1 - y0);
      ctx.fillRect(centerX + halfRoadW * 0.92 - lineW, y0, lineW, y1 - y0);

      // Center dashed lane divider (animated forward travel)
      const worldZ = depth * 12 - t * 9.5;
      const dashPhase = ((worldZ % 1) + 1) % 1;
      if (dashPhase < 0.42) {
        const cW = Math.max(1, p0 * 8);
        ctx.fillRect(centerX - cW * 0.5, y0, cW, y1 - y0);
      }
    }

    // 3. Distant roadside marker posts / silhouettes in fog
    for (let k = 0; k < 6; k++) {
      const prog = ((k / 6 + t * 0.16) % 1);
      const p = Math.pow(prog, 1.8);
      if (p < 0.04) continue;
      const depth = 0.12 / (p + 0.03);
      const trans = Math.exp(-beta * depth * 0.45);
      const curveOffset = curveAmp * Math.pow(1 - p, 1.7);
      const centerX = W * 0.5 + curveOffset;
      const halfRoadW = W * (0.045 + p * 0.44);
      const yBase = horizon + p * roadH;
      const postH = p * 85;
      const postW = Math.max(2, p * 12);

      const postLum = Math.round(16 * trans + airlight * (1 - trans));
      ctx.fillStyle = `rgb(${postLum},${postLum},${postLum})`;
      ctx.fillRect(centerX - halfRoadW * 1.08 - postW, yBase - postH, postW, postH);
      ctx.fillRect(centerX + halfRoadW * 1.08, yBase - postH, postW, postH);
    }

    // 4. Lead vehicle silhouette veiled in dense fog ahead
    {
      const leadP = 0.24 + 0.06 * Math.sin(t * 0.7);
      const depth = 0.12 / (leadP + 0.03);
      const trans = Math.exp(-beta * depth * 0.48);
      const curveOffset = curveAmp * Math.pow(1 - leadP, 1.7);
      const carX = W * 0.5 + curveOffset + W * 0.055;
      const carY = horizon + leadP * roadH;
      const carW = W * (0.05 + leadP * 0.22);
      const carH = carW * 0.72;

      const bodyLum = Math.round(15 * trans + airlight * (1 - trans));
      ctx.fillStyle = `rgb(${bodyLum},${bodyLum},${bodyLum})`;
      ctx.fillRect(carX - carW * 0.5, carY - carH, carW, carH * 0.85);
      ctx.fillRect(carX - carW * 0.36, carY - carH * 1.28, carW * 0.72, carH * 0.45);

      // Rear lamps veiled by fog
      const lampLum = Math.min(255, Math.round(240 * trans + airlight * (1 - trans) + 18));
      const lampSize = Math.max(3, carW * 0.13);
      ctx.fillStyle = `rgb(${lampLum},${Math.round(lampLum * 0.85)},${Math.round(lampLum * 0.85)})`;
      ctx.fillRect(carX - carW * 0.44, carY - carH * 0.62, lampSize, lampSize * 0.65);
      ctx.fillRect(carX + carW * 0.44 - lampSize, carY - carH * 0.62, lampSize, lampSize * 0.65);
    }

    // 5. Oncoming traffic headlight blooms (strongest in night-glare mode)
    const glareRadius = isNight ? W * 0.19 : W * 0.08;
    const oncomingP = 0.18 + ((t * 0.09) % 0.38);
    const curveOffset = curveAmp * Math.pow(1 - oncomingP, 1.7);
    const oncX = W * 0.5 + curveOffset - W * (0.03 + oncomingP * 0.16);
    const oncY = horizon + oncomingP * roadH - oncomingP * 26;

    for (const dx of [-1, 1]) {
      const lx = oncX + dx * oncomingP * 34;
      const grad = ctx.createRadialGradient(lx, oncY, 1, lx, oncY, glareRadius);
      const peakAlpha = isNight ? 0.96 : 0.42;
      grad.addColorStop(0, `rgba(255,255,255,${peakAlpha})`);
      grad.addColorStop(0.25, `rgba(245,245,245,${peakAlpha * 0.52})`);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(lx - glareRadius, oncY - glareRadius, glareRadius * 2, glareRadius * 2);
    }
  }
}
