/**
 * @fileoverview Speed limit detection.
 *
 * 1. Camera vision: finds red-ringed circular speed signs in the live frame (colour + shape analysis),
 *    crops the sign interior and reads the digits with on-device OCR (tesseract.js, lazy-loaded).
 *    A value is only accepted after two matching reads, so random noise never shows up.
 * 2. GPS: queries OpenStreetMap `maxspeed` tags for the road you're on (Overpass API), throttled.
 *
 * Vision wins when fresh; GPS is the fallback.
 * @author Kaushik S <https://kaushikieee.dev>
 */

export type LimitSource = 'vision' | 'gps';

export interface SpeedLimitReading {
  value: number;
  source: LimitSource;
  at: number;
}

export interface RingBox {
  x: number;
  y: number;
  w: number;
  h: number;
  score: number;
}

const VALID_LIMITS = [10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 80, 90, 100, 110, 120, 130];

export function snapSpeedLimit(n: number): number | null {
  return VALID_LIMITS.includes(n) ? n : null;
}

/** Parses an OSM maxspeed tag such as "50", "50 mph", "RU:urban" (ignored → null). */
export function parseOsmMaxspeed(tag: string): number | null {
  const m = /^\s*(\d{1,3})\s*(mph)?/i.exec(tag);
  if (!m) return null;
  let v = Number(m[1]);
  if (m[2]) v = Math.round(v * 1.609);
  return v >= 5 && v <= 150 ? v : null;
}

/**
 * Finds hollow red circular rings (speed-limit sign borders) in an RGBA buffer.
 * Pure function — unit tested.
 */
export function findRedRingCandidates(rgba: Uint8ClampedArray | Uint8Array, w: number, h: number): RingBox[] {
  const n = w * h;
  const mask = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const r = rgba[i * 4];
    const g = rgba[i * 4 + 1];
    const b = rgba[i * 4 + 2];
    if (r > 110 && r > g * 1.55 && r > b * 1.45 && r - g > 45) mask[i] = 1;
  }

  const seen = new Uint8Array(n);
  const qx = new Int32Array(n);
  const qy = new Int32Array(n);
  const out: RingBox[] = [];

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i0 = y * w + x;
      if (!mask[i0] || seen[i0]) continue;
      let head = 0;
      let tail = 0;
      qx[tail] = x;
      qy[tail] = y;
      tail++;
      seen[i0] = 1;
      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;
      let area = 0;
      while (head < tail) {
        const cx = qx[head];
        const cy = qy[head];
        head++;
        area++;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;
        const nb = [cx + 1, cy, cx - 1, cy, cx, cy + 1, cx, cy - 1];
        for (let k = 0; k < 8; k += 2) {
          const nx = nb[k];
          const ny = nb[k + 1];
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const ni = ny * w + nx;
          if (mask[ni] && !seen[ni]) {
            seen[ni] = 1;
            qx[tail] = nx;
            qy[tail] = ny;
            tail++;
          }
        }
      }

      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      if (bw < 9 || bh < 9) continue;
      const aspect = bw / bh;
      if (aspect < 0.7 || aspect > 1.4) continue;
      const fill = area / (bw * bh);
      if (fill < 0.12 || fill > 0.6) continue;

      // Interior must be bright (white sign face) and mostly not red
      const ix0 = Math.round(minX + bw * 0.3);
      const ix1 = Math.round(maxX - bw * 0.3);
      const iy0 = Math.round(minY + bh * 0.3);
      const iy1 = Math.round(maxY - bh * 0.3);
      let bright = 0;
      let red = 0;
      let cnt = 0;
      for (let yy = iy0; yy <= iy1; yy++) {
        for (let xx = ix0; xx <= ix1; xx++) {
          const ii = yy * w + xx;
          const lum = rgba[ii * 4] * 0.299 + rgba[ii * 4 + 1] * 0.587 + rgba[ii * 4 + 2] * 0.114;
          if (lum > 125) bright++;
          if (mask[ii]) red++;
          cnt++;
        }
      }
      if (cnt === 0 || bright / cnt < 0.35 || red / cnt > 0.25) continue;
      out.push({ x: minX, y: minY, w: bw, h: bh, score: bw * bh });
    }
  }
  out.sort((a, b) => b.score - a.score);
  return out.slice(0, 3);
}

type OcrWorker = {
  recognize: (img: HTMLCanvasElement) => Promise<{ data: { text: string; confidence: number } }>;
  setParameters: (p: Record<string, string>) => Promise<unknown>;
};

/** Camera-vision speed sign reader (red ring detection + digit OCR + temporal voting). */
export class SpeedSignReader {
  private scanCv = document.createElement('canvas');
  private scanCtx = this.scanCv.getContext('2d', { willReadFrequently: true });
  private ocrCv = document.createElement('canvas');
  private ocrCtx = this.ocrCv.getContext('2d', { willReadFrequently: true });
  private worker: OcrWorker | null = null;
  private loading: Promise<void> | null = null;
  private busy = false;
  private lastScan = 0;
  private votes: { value: number; at: number }[] = [];
  private reading: SpeedLimitReading | null = null;

  constructor() {
    this.ocrCv.width = 128;
    this.ocrCv.height = 128;
  }

  private async ensureWorker(): Promise<void> {
    if (this.worker) return;
    if (!this.loading) {
      this.loading = (async () => {
        try {
          const T = await import('tesseract.js');
          const w = await T.createWorker('eng');
          await w.setParameters({
            tessedit_char_whitelist: '0123456789',
            tessedit_pageseg_mode: T.PSM.SINGLE_LINE,
          });
          this.worker = w as unknown as OcrWorker;
        } catch {
          this.worker = null;
        }
      })();
    }
    await this.loading;
  }

  public getReading(maxAgeMs = 120000): SpeedLimitReading | null {
    if (!this.reading) return null;
    return performance.now() - this.reading.at <= maxAgeMs ? this.reading : null;
  }

  /** Synchronously samples the frame; OCR runs async in the background. */
  public scan(source: CanvasImageSource, srcW: number, srcH: number): void {
    const now = performance.now();
    if (this.busy || now - this.lastScan < 650 || !this.scanCtx || !this.ocrCtx || srcW < 32 || srcH < 32) return;
    this.lastScan = now;

    const sw = 256;
    const sh = Math.max(64, Math.round((srcH / srcW) * sw));
    this.scanCv.width = sw;
    this.scanCv.height = sh;
    this.scanCtx.drawImage(source, 0, 0, sw, sh);
    const img = this.scanCtx.getImageData(0, 0, sw, sh);
    const cands = findRedRingCandidates(img.data, sw, sh);
    if (cands.length === 0) return;

    const c = cands[0];
    const sx = srcW / sw;
    const sy = srcH / sh;
    const inset = 0.22;
    const cx = (c.x + c.w * inset) * sx;
    const cy = (c.y + c.h * inset) * sy;
    const cw = c.w * (1 - inset * 2) * sx;
    const ch = c.h * (1 - inset * 2) * sy;
    const ctx = this.ocrCtx;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, 128, 128);
    ctx.drawImage(source, cx, cy, cw, ch, 8, 8, 112, 112);
    const d = ctx.getImageData(0, 0, 128, 128);
    for (let i = 0; i < d.data.length; i += 4) {
      const lum = d.data[i] * 0.299 + d.data[i + 1] * 0.587 + d.data[i + 2] * 0.114;
      const v = lum < 105 ? 0 : 255;
      d.data[i] = v;
      d.data[i + 1] = v;
      d.data[i + 2] = v;
    }
    ctx.putImageData(d, 0, 0);

    this.busy = true;
    void (async () => {
      try {
        await this.ensureWorker();
        if (!this.worker) return;
        const res = await this.worker.recognize(this.ocrCv);
        const digits = res.data.text.replace(/\D/g, '');
        const value = digits ? snapSpeedLimit(Number(digits)) : null;
        if (value && res.data.confidence > 55) {
          const t = performance.now();
          this.votes = this.votes.filter((v) => t - v.at < 5000);
          this.votes.push({ value, at: t });
          if (this.votes.filter((v) => v.value === value).length >= 2) {
            this.reading = { value, source: 'vision', at: t };
          }
        }
      } catch {
        // ignore OCR failures
      } finally {
        this.busy = false;
      }
    })();
  }
}

/** GPS + OpenStreetMap maxspeed lookup (throttled, cached). */
export class GpsSpeedLimitService {
  private lastAt = 0;
  private lastLat = 0;
  private lastLon = 0;
  private inflight = false;
  private reading: SpeedLimitReading | null = null;

  public getReading(): SpeedLimitReading | null {
    return this.reading;
  }

  public update(lat: number | null, lon: number | null): void {
    if (lat === null || lon === null || this.inflight || !navigator.onLine) return;
    const now = performance.now();
    const moved = Math.hypot((lat - this.lastLat) * 111000, (lon - this.lastLon) * 111000 * Math.cos((lat * Math.PI) / 180));
    if (now - this.lastAt < 15000 && moved < 120) return;
    this.lastAt = now;
    this.lastLat = lat;
    this.lastLon = lon;
    this.inflight = true;
    const q = `[out:json][timeout:8];way(around:30,${lat.toFixed(6)},${lon.toFixed(6)})[highway][maxspeed];out tags 3;`;
    fetch(`https://overpass-api.de/api/interpreter?data=${encodeURIComponent(q)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { elements?: { tags?: { maxspeed?: string } }[] } | null) => {
        const tag = j?.elements?.find((e) => e.tags?.maxspeed)?.tags?.maxspeed;
        const v = tag ? parseOsmMaxspeed(tag) : null;
        if (v) this.reading = { value: v, source: 'gps', at: performance.now() };
      })
      .catch(() => undefined)
      .finally(() => {
        this.inflight = false;
      });
  }
}
