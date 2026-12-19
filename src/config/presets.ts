/**
 * @fileoverview Five focused, everyday driving presets.
 * @author Kaushik S <https://kaushikieee.dev>
 */

import type { OpticalParams, OpticalPreset } from '../types/pipeline';
import { createDefaultParams } from './parameters';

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

export const BUILTIN_PRESETS: ReadonlyArray<OpticalPreset> = [
  makePreset(
    'dense-fog',
    'Fog',
    'Dense Fog',
    'Strong haze clearing and crisp contrast for thick fog.',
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
      mono: 0.0,
    }
  ),
  makePreset(
    'night-glare',
    'Night',
    'Night & Glare',
    'Brightens dark roads while softening oncoming headlights.',
    {
      omega: 0.72,
      tFloor: 0.16,
      cgain: 2.2,
      flat: 0.28,
      midtone: 0.24,
      expo: 1.24,
      gam: 0.92,
      shadows: 0.14,
      highlights: -0.58,
      glareSuppress: 0.95,
      glareThreshold: 0.56,
      sharpen: 0.45,
      nr: 0.6,
      motionGate: 0.74,
      dn: 0.72,
      edge: 0.32,
      edgeStyle: 0,
      mono: 0.0,
    }
  ),
  makePreset(
    'lane-lock',
    'Lanes',
    'Lane Lines',
    'Highlights painted road stripes while ignoring sky clutter.',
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
    'natural-chroma',
    'Color',
    'Keep Colors',
    'Clears fog while keeping red brake lights and signal colors.',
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
    'Off',
    'Original',
    'No enhancement — unaltered camera picture.',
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

export function findPresetById(
  id: string,
  customPresets: ReadonlyArray<OpticalPreset> = []
): OpticalPreset | undefined {
  return BUILTIN_PRESETS.find((p) => p.id === id) ?? customPresets.find((p) => p.id === id);
}
