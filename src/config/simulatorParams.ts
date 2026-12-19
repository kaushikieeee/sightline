/**
 * @fileoverview Straightforward everyday descriptors for all 22 interactive 3D Road Simulator controls.
 * @author Kaushik S <https://kaushikieee.dev>
 */

import type { SimulatorConfig } from '../types/pipeline';

export type SimParamKey = Exclude<keyof SimulatorConfig, 'scenario' | 'paused'>;

export interface SimParamDescriptor {
  key: SimParamKey;
  label: string;
  section: 'atmosphere' | 'road' | 'traffic' | 'optics';
  control: 'slider' | 'toggle' | 'select';
  min: number;
  max: number;
  step: number;
  unit?: string;
  precision?: number;
  options?: ReadonlyArray<{ value: number; label: string }>;
}

export const SIM_SECTIONS: ReadonlyArray<{
  key: SimParamDescriptor['section'];
  title: string;
}> = [
  { key: 'atmosphere', title: 'Weather & Fog' },
  { key: 'road', title: 'Road & Speed' },
  { key: 'traffic', title: 'Traffic, Lights & Hazards' },
  { key: 'optics', title: 'Car View & Windshield' },
];

export const SIM_PARAM_DESCRIPTORS: ReadonlyArray<SimParamDescriptor> = [
  // Weather & Fog
  { key: 'fogDensity', label: 'Fog Thickness', section: 'atmosphere', control: 'slider', min: 0, max: 1, step: 0.01, precision: 2 },
  { key: 'fogPatchiness', label: 'Drifting Mist Patches', section: 'atmosphere', control: 'slider', min: 0, max: 1, step: 0.01, precision: 2 },
  { key: 'airlightLevel', label: 'Fog Brightness', section: 'atmosphere', control: 'slider', min: 0.06, max: 1, step: 0.01, precision: 2 },
  { key: 'daylight', label: 'Daylight', section: 'atmosphere', control: 'slider', min: 0, max: 1, step: 0.01, precision: 2 },
  {
    key: 'precipType',
    label: 'Rain or Snow',
    section: 'atmosphere',
    control: 'select',
    min: 0,
    max: 2,
    step: 1,
    options: [
      { value: 0, label: 'None (Fog Only)' },
      { value: 1, label: 'Rain' },
      { value: 2, label: 'Snow' },
    ],
  },
  { key: 'precipIntensity', label: 'Rain / Snow Strength', section: 'atmosphere', control: 'slider', min: 0, max: 1, step: 0.01, precision: 2 },
  { key: 'wetAsphalt', label: 'Wet Road Reflections', section: 'atmosphere', control: 'slider', min: 0, max: 1, step: 0.01, precision: 2 },

  // Road & Speed
  { key: 'speedKmh', label: 'Driving Speed', section: 'road', control: 'slider', min: 0, max: 160, step: 2, unit: ' km/h', precision: 0 },
  { key: 'curvature', label: 'Road Curves', section: 'road', control: 'slider', min: 0, max: 1, step: 0.01, precision: 2 },
  { key: 'hills', label: 'Hills', section: 'road', control: 'slider', min: 0, max: 1, step: 0.01, precision: 2 },
  {
    key: 'lanes',
    label: 'Road Size',
    section: 'road',
    control: 'select',
    min: 2,
    max: 6,
    step: 2,
    options: [
      { value: 2, label: '2-Lane Country Road' },
      { value: 4, label: '4-Lane Highway' },
      { value: 6, label: '6-Lane Expressway' },
    ],
  },
  { key: 'roadFurniture', label: 'Guardrails & Reflectors', section: 'road', control: 'toggle', min: 0, max: 1, step: 1, precision: 0 },
  { key: 'bridges', label: 'Highway Overpasses', section: 'road', control: 'toggle', min: 0, max: 1, step: 1, precision: 0 },

  // Traffic, Lights & Hazards
  { key: 'leadTraffic', label: 'Cars Ahead', section: 'traffic', control: 'slider', min: 0, max: 4, step: 1, precision: 0 },
  { key: 'oncomingTraffic', label: 'Oncoming Headlights', section: 'traffic', control: 'slider', min: 0, max: 3, step: 1, precision: 0 },
  { key: 'streetlamps', label: 'Streetlights', section: 'traffic', control: 'slider', min: 0, max: 1, step: 0.01, precision: 2 },
  { key: 'headlightBeam', label: 'Your Headlight Glow', section: 'traffic', control: 'slider', min: 0, max: 1, step: 0.01, precision: 2 },
  {
    key: 'hazardType',
    label: 'Hidden Road Hazard',
    section: 'traffic',
    control: 'select',
    min: 0,
    max: 4,
    step: 1,
    options: [
      { value: 0, label: 'None (Clear Lane)' },
      { value: 1, label: 'Stalled Car Ahead' },
      { value: 2, label: 'Person Crossing Road' },
      { value: 3, label: 'Traffic Cones' },
      { value: 4, label: 'Two-Wheeler Rider Ahead' },
    ],
  },

  // Car View & Windshield
  { key: 'cameraHeight', label: 'Driver Height', section: 'optics', control: 'slider', min: 0.95, max: 2.4, step: 0.05, unit: ' m', precision: 2 },
  { key: 'lanePosition', label: 'Lane Position', section: 'optics', control: 'slider', min: -1, max: 1, step: 0.05, precision: 2 },
  { key: 'cameraFov', label: 'Camera Lens View', section: 'optics', control: 'slider', min: 0.75, max: 1.45, step: 0.02, unit: '×', precision: 2 },
  { key: 'windshieldDrops', label: 'Raindrops on Glass', section: 'optics', control: 'slider', min: 0, max: 1, step: 0.02, precision: 2 },
  {
    key: 'wipers',
    label: 'Windshield Wipers',
    section: 'optics',
    control: 'select',
    min: 0,
    max: 2,
    step: 1,
    options: [
      { value: 0, label: 'Off' },
      { value: 1, label: 'Slow' },
      { value: 2, label: 'Fast' },
    ],
  },
  { key: 'sensorNoise', label: 'Camera Grain', section: 'optics', control: 'slider', min: 0, max: 1, step: 0.01, precision: 2 },
];

/**
 * Computes approximate sightline visibility distance in meters from fog thickness.
 */
export function computeVisibilityMeters(fogDensity: number): number {
  const beta = 0.003 + Math.pow(Math.min(1, Math.max(0, fogDensity)), 1.45) * 0.072;
  return Math.round(2.996 / beta);
}
