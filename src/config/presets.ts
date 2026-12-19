/**
 * @fileoverview Built-in presets written in straightforward everyday language.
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
      mono: 1.0,
    }
  ),
  makePreset(
    'whiteout',
    'Max',
    'Heavy Whiteout',
    'Maximum visibility boost for near-zero whiteout fog.',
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
    'Lanes',
    'Lane Lines',
    'Focuses on painted lane stripes while ignoring sky clutter.',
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
    'Mist',
    'Light Mist',
    'Gentle clarity boost for morning haze or light drizzle.',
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
    'Night',
    'Night & Glare',
    'Brightens dark roads while softening blinding oncoming headlights.',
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
    'Sketch',
    'Clean Outlines',
    'Simplifies the road into clean shaded zones and crisp outlines.',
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
    'Invert',
    'Inverted View',
    'White background with dark obstacles for fast shape spotting.',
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
    'Color',
    'Keep Colors',
    'Clears fog while keeping red brake lights and traffic signal colors.',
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
    'No enhancement — shows the unaltered camera picture.',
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
