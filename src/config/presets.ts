/**
 * @fileoverview Built-in calibrated monochrome optical presets for road, fog, night glare,
 * structural lane-finding, and photometric diagnostic scenarios.
 * @author Kaushik S <https://kaushikieee.dev>
 */

import type { OpticalParams, OpticalPreset } from '../types/pipeline';
import { createDefaultParams } from './parameters';

/** Helper to merge partial overrides onto factory defaults. */
function makePreset(
  id: string,
  shortCode: string,
  name: string,
  description: string,
  overrides: Partial<OpticalParams>
): OpticalPreset {
  return {
    id,
    shortCode,
    name,
    description,
    builtIn: true,
    params: {
      ...createDefaultParams(),
      ...overrides,
    },
  };
}

/** Built-in calibrated optical presets (all pure B&W / neutral monochrome by default). */
export const BUILTIN_PRESETS: ReadonlyArray<OpticalPreset> = [
  makePreset(
    'dense-fog',
    'DFG',
    'Dense Fog',
    'Aggressive Dark Channel Prior dehazing + local contrast gain in pure monochrome.',
    {
      omega: 0.88,
      tFloor: 0.13,
      cgain: 5.5,
      flat: 0.56,
      expo: 1.22,
      gam: 0.84,
      scurve: 0.25,
      sharpen: 0.42,
      nr: 0.42,
      motionGate: 0.65,
      dn: 0.52,
      edge: 0.35,
      edgeOp: 0,
      edgeStyle: 0,
      mono: 1.0,
    }
  ),
  makePreset(
    'whiteout',
    'WHT',
    'Whiteout Max',
    'Extreme scattering rejection with black-point anchoring and road-corridor edge lock.',
    {
      omega: 0.96,
      tFloor: 0.1,
      patchPasses: 3,
      cgain: 8.5,
      flat: 0.72,
      midtone: 0.42,
      expo: 1.15,
      gam: 0.82,
      scurve: 0.42,
      blackPoint: 0.045,
      sharpen: 0.75,
      nr: 0.52,
      motionGate: 0.6,
      dn: 0.62,
      edge: 0.75,
      edgeOp: 0,
      edgeThresh: 0.13,
      horizonCut: 0.34,
      corridorFocus: 0.45,
      mono: 1.0,
    }
  ),
  makePreset(
    'lane-lock',
    'LNE',
    'Lane Finder',
    'Symmetric ridge detector + horizon/trapezoid mask isolating painted road markings.',
    {
      omega: 0.88,
      tFloor: 0.14,
      cgain: 6.4,
      flat: 0.6,
      expo: 1.18,
      gam: 0.88,
      scurve: 0.35,
      sharpen: 0.55,
      nr: 0.45,
      motionGate: 0.7,
      dn: 0.6,
      edge: 0.95,
      edgeOp: 2,
      edgeThresh: 0.11,
      edgeRadius: 1.65,
      edgeStyle: 0,
      horizonCut: 0.38,
      corridorFocus: 0.55,
      mono: 1.0,
    }
  ),
  makePreset(
    'light-mist',
    'MST',
    'Light Mist',
    'Balanced haze cut and gentle micro-clarity for light morning mist or drizzle.',
    {
      omega: 0.58,
      tFloor: 0.2,
      cgain: 2.6,
      flat: 0.3,
      expo: 1.08,
      gam: 0.94,
      scurve: 0.15,
      sharpen: 0.28,
      glareSuppress: 0.2,
      nr: 0.28,
      motionGate: 0.75,
      dn: 0.28,
      edge: 0.18,
      mono: 1.0,
    }
  ),
  makePreset(
    'night-glare',
    'NGT',
    'Night & Glare',
    'Low-light shadow lift paired with strong oncoming headlight bloom compression.',
    {
      omega: 0.34,
      tFloor: 0.22,
      cgain: 3.6,
      flat: 0.68,
      midtone: 0.4,
      expo: 1.78,
      gam: 0.68,
      shadows: 0.36,
      highlights: -0.45,
      glareSuppress: 0.85,
      glareThreshold: 0.72,
      nr: 0.55,
      motionGate: 0.72,
      dn: 0.68,
      edge: 0.32,
      edgeStyle: 0,
      mono: 1.0,
    }
  ),
  makePreset(
    'structural-ink',
    'INK',
    'Structural Ink',
    'Structure-tensor anisotropic smoothing + Edge-Tangent-Flow contours & stepped tones.',
    {
      omega: 0.88,
      tFloor: 0.14,
      cgain: 4.5,
      flat: 0.6,
      expo: 1.2,
      gam: 0.86,
      nr: 0.55,
      motionGate: 0.65,
      dn: 0.58,
      edge: 0.82,
      toon: 1,
      levels: 6,
      ink: 0.92,
      abst: 0.58,
      mono: 1.0,
    }
  ),
  makePreset(
    'inverted-plate',
    'INV',
    'Negative Plate',
    'Photometric white-ground negative plate for high-contrast obstacle silhouette spotting.',
    {
      omega: 0.86,
      tFloor: 0.14,
      cgain: 5.8,
      flat: 0.58,
      expo: 1.2,
      gam: 0.85,
      scurve: 0.32,
      edge: 0.65,
      edgeOp: 0,
      edgeStyle: 0,
      mono: 1.0,
      invert: 1,
    }
  ),
  makePreset(
    'natural-chroma',
    'NAT',
    'Chroma Retain',
    'Dehazed clarity while preserving brake-light and traffic-signal color cues.',
    {
      omega: 0.82,
      tFloor: 0.15,
      cgain: 4.4,
      flat: 0.48,
      expo: 1.18,
      gam: 0.88,
      scurve: 0.18,
      glareSuppress: 0.4,
      nr: 0.38,
      motionGate: 0.7,
      dn: 0.42,
      edge: 0.25,
      edgeStyle: 0,
      mono: 0.0,
    }
  ),
  makePreset(
    'bypass',
    'RAW',
    'Sensor Bypass',
    'Neutral 1:1 unity pass with all optical stages neutralized.',
    {
      omega: 0,
      tFloor: 0.2,
      cgain: 1,
      flat: 0,
      sharpen: 0,
      expo: 1,
      gam: 1,
      scurve: 0,
      shadows: 0,
      highlights: 0,
      blackPoint: 0,
      whitePoint: 1,
      glareSuppress: 0,
      vignette: 0,
      nr: 0,
      dn: 0,
      dither: 0,
      edge: 0,
      toon: 0,
      mono: 0,
      invert: 0,
      zoom: 1,
      panX: 0,
      panY: 0,
    }
  ),
];

/**
 * Looks up a preset by ID across built-in and user-saved presets.
 *
 * @param {string} id - Preset identifier.
 * @param {ReadonlyArray<OpticalPreset>} [customPresets=[]] - Optional custom presets.
 * @returns {OpticalPreset | undefined} Matching preset if found.
 */
export function findPresetById(
  id: string,
  customPresets: ReadonlyArray<OpticalPreset> = []
): OpticalPreset | undefined {
  return BUILTIN_PRESETS.find((p) => p.id === id) ?? customPresets.find((p) => p.id === id);
}
