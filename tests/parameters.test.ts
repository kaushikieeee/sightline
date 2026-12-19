import { describe, expect, it } from 'vitest';
import {
  PARAM_DESCRIPTORS,
  PARAM_GROUPS,
  PARAM_MAP,
  createDefaultParams,
  formatParamValue,
  getParamsByGroup,
  sanitizeParams,
} from '../src/config/parameters';
import { BUILTIN_PRESETS, findPresetById } from '../src/config/presets';

describe('Optical Parameter Registry', () => {
  it('registers 42 unique parameters across all 8 groups', () => {
    expect(PARAM_DESCRIPTORS.length).toBe(42);
    const keys = new Set(PARAM_DESCRIPTORS.map((d) => d.key));
    expect(keys.size).toBe(42);

    for (const group of PARAM_GROUPS) {
      expect(getParamsByGroup(group.key).length).toBeGreaterThan(0);
    }
  });

  it('has valid numeric bounds and defaults for every descriptor', () => {
    for (const desc of PARAM_DESCRIPTORS) {
      expect(desc.min).toBeLessThan(desc.max);
      expect(desc.step).toBeGreaterThan(0);
      expect(desc.defaultValue).toBeGreaterThanOrEqual(desc.min);
      expect(desc.defaultValue).toBeLessThanOrEqual(desc.max);
    }
  });

  it('clamps out-of-range and malformed values in sanitizeParams', () => {
    const clean = sanitizeParams({
      omega: 4.5,
      tFloor: -2,
      edgeOp: 1.8,
      toon: 0.9,
      cgain: Number.NaN,
      expo: 'invalid',
    });

    expect(clean.omega).toBe(1);
    expect(clean.tFloor).toBe(0.05);
    expect(clean.edgeOp).toBe(2);
    expect(clean.toon).toBe(1);
    expect(clean.cgain).toBe(createDefaultParams().cgain);
    expect(clean.expo).toBe(createDefaultParams().expo);
  });

  it('formats toggle, select, and unit parameters cleanly', () => {
    expect(formatParamValue(PARAM_MAP.toon, 1)).toBe('ON');
    expect(formatParamValue(PARAM_MAP.toon, 0)).toBe('OFF');
    expect(formatParamValue(PARAM_MAP.edgeOp, 0)).toContain('Scharr');
    expect(formatParamValue(PARAM_MAP.cgain, 5.2)).toBe('5.2x');
  });

  it('validates all built-in presets stay within parameter bounds', () => {
    expect(BUILTIN_PRESETS.length).toBe(9);
    for (const preset of BUILTIN_PRESETS) {
      expect(findPresetById(preset.id)?.name).toBe(preset.name);
      for (const desc of PARAM_DESCRIPTORS) {
        const v = preset.params[desc.key];
        expect(v).toBeGreaterThanOrEqual(desc.min);
        expect(v).toBeLessThanOrEqual(desc.max);
      }
    }
  });
});
