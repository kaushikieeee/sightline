/**
 * @fileoverview Streamlined 8 essential controls for the 3D Road Simulator.
 * @author Kaushik S <https://kaushikieee.dev>
 */

import type { SimulatorConfig } from '../types/pipeline';

export type SimParamKey = Exclude<keyof SimulatorConfig, 'scenario' | 'paused'>;

export interface SimParamDescriptor {
  key: SimParamKey;
  label: string;
  control: 'slider' | 'select';
  min: number;
  max: number;
  step: number;
  unit?: string;
  precision?: number;
  options?: ReadonlyArray<{ value: number; label: string }>;
}

/** 8 clean, straightforward controls covering fog, speed, lighting, curves, traffic, weather, and hazards. */
export const SIM_PARAM_DESCRIPTORS: ReadonlyArray<SimParamDescriptor> = [
  { key: 'fogDensity', label: 'Fog Thickness', control: 'slider', min: 0, max: 1, step: 0.01, precision: 2 },
  { key: 'speedKmh', label: 'Driving Speed', control: 'slider', min: 0, max: 150, step: 2, unit: ' km/h', precision: 0 },
  { key: 'daylight', label: 'Day / Night', control: 'slider', min: 0, max: 1, step: 0.01, precision: 2 },
  { key: 'curvature', label: 'Road Curves', control: 'slider', min: 0, max: 1, step: 0.01, precision: 2 },
  { key: 'leadTraffic', label: 'Cars Ahead', control: 'slider', min: 0, max: 4, step: 1, precision: 0 },
  { key: 'oncomingTraffic', label: 'Oncoming Headlights', control: 'slider', min: 0, max: 3, step: 1, precision: 0 },
  {
    key: 'precipType',
    label: 'Weather',
    control: 'select',
    min: 0,
    max: 2,
    step: 1,
    options: [
      { value: 0, label: 'Fog Only' },
      { value: 1, label: 'Rain + Wipers' },
      { value: 2, label: 'Snow + Wipers' },
    ],
  },
  {
    key: 'hazardType',
    label: 'Road Hazard Drill',
    control: 'select',
    min: 0,
    max: 4,
    step: 1,
    options: [
      { value: 0, label: 'None (Clear Lane)' },
      { value: 4, label: 'Two-Wheeler Rider' },
      { value: 2, label: 'Person Crossing Road' },
      { value: 1, label: 'Stalled Car Ahead' },
      { value: 3, label: 'Traffic Cones' },
    ],
  },
];

export function computeVisibilityMeters(fogDensity: number): number {
  const beta = 0.003 + Math.pow(Math.min(1, Math.max(0, fogDensity)), 1.45) * 0.072;
  return Math.round(2.996 / beta);
}
