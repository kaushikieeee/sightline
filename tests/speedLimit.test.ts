import { describe, expect, it } from 'vitest';
import {
  findRedRingCandidates,
  parseOsmMaxspeed,
  snapSpeedLimit,
} from '../src/adas/speedLimit';

describe('Speed Limit Vision & GPS Helpers', () => {
  it('validates standard speed limit buckets', () => {
    expect(snapSpeedLimit(80)).toBe(80);
    expect(snapSpeedLimit(40)).toBe(40);
    expect(snapSpeedLimit(100)).toBe(100);
    expect(snapSpeedLimit(12)).toBeNull();
    expect(snapSpeedLimit(200)).toBeNull();
  });

  it('parses OpenStreetMap maxspeed tags in km/h and mph', () => {
    expect(parseOsmMaxspeed('60')).toBe(60);
    expect(parseOsmMaxspeed('80 km/h')).toBe(80);
    expect(parseOsmMaxspeed('50 mph')).toBe(80);
    expect(parseOsmMaxspeed('none')).toBeNull();
    expect(parseOsmMaxspeed('')).toBeNull();
  });

  it('detects a synthetic red-ring speed sign candidate in RGBA pixels', () => {
    const w = 80;
    const h = 80;
    const rgba = new Uint8ClampedArray(w * h * 4);
    const cx = 40;
    const cy = 40;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const d = Math.hypot(x - cx, y - cy);
        if (d >= 11 && d <= 16) {
          // Red ring
          rgba[i] = 225;
          rgba[i + 1] = 25;
          rgba[i + 2] = 30;
          rgba[i + 3] = 255;
        } else if (d < 11) {
          // White interior
          rgba[i] = 240;
          rgba[i + 1] = 240;
          rgba[i + 2] = 240;
          rgba[i + 3] = 255;
        } else {
          // Dark road background
          rgba[i] = 30;
          rgba[i + 1] = 35;
          rgba[i + 2] = 40;
          rgba[i + 3] = 255;
        }
      }
    }

    const candidates = findRedRingCandidates(rgba, w, h);
    expect(candidates.length).toBeGreaterThan(0);
    const best = candidates[0];
    expect(best.w).toBeGreaterThanOrEqual(20);
    expect(best.h).toBeGreaterThanOrEqual(20);
  });
});
