import { describe, expect, it } from 'vitest';
import { analyzeLuminanceBuffer, isPixelInAirlightRoi } from '../src/gl/airlight';

describe('Radiometric Airlight & Histogram Analyzer', () => {
  it('filters pixels accurately across Airlight ROI modes', () => {
    // Upper sky (mode 1): top rows y >= h/2
    expect(isPixelInAirlightRoi(5, 8, 10, 10, 1)).toBe(true);
    expect(isPixelInAirlightRoi(5, 1, 10, 10, 1)).toBe(false);

    // Horizon band (mode 2): 0.35 <= ny <= 0.75
    expect(isPixelInAirlightRoi(5, 5, 10, 10, 2)).toBe(true);
    expect(isPixelInAirlightRoi(5, 9, 10, 10, 2)).toBe(false);

    // Center corridor (mode 3)
    expect(isPixelInAirlightRoi(5, 5, 10, 10, 3)).toBe(true);
    expect(isPixelInAirlightRoi(0, 5, 10, 10, 3)).toBe(false);
  });

  it('computes percentile airlight, mean luminance, and clipping stats', () => {
    const w = 10;
    const h = 10;
    const buf = new Uint8Array(w * h * 4);

    // Bottom half (road, y < 5): very bright headlight glare (255) on 2 pixels, rest dark (2)
    // Top half (sky, y >= 5): uniform fog veil at bin 180
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        if (y < 5) {
          buf[idx + 1] = x < 1 && y < 2 ? 255 : 2;
        } else {
          buf[idx + 1] = 180;
        }
      }
    }

    // With Upper Horizon ROI (mode 1), lower-frame 255 headlights are excluded -> airlight ~ 180/255
    const skyStats = analyzeLuminanceBuffer(buf, w, h, 0.99, 1);
    expect(skyStats.airlight).toBeCloseTo(180 / 255, 2);
    expect(skyStats.shadowClipPct).toBeCloseTo(48, 1);
    expect(skyStats.highlightClipPct).toBeCloseTo(2, 1);

    // With Full Frame ROI (mode 0) at 0.99 quantile, 2% pixels at 255 push airlight to 1.0
    const fullStats = analyzeLuminanceBuffer(buf, w, h, 0.99, 0);
    expect(fullStats.airlight).toBeCloseTo(1.0, 2);
  });
});
