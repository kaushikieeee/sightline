/**
 * @fileoverview Declarative registry of all 42 optical parameters across 8 clear groups
 * with straightforward everyday labels, descriptions, validation, and formatting utilities.
 * @author Kaushik S <https://kaushikieee.dev>
 */

import type {
  OpticalParams,
  ParamDescriptor,
  ParamGroupDescriptor,
  ParamGroupKey,
  ParamKey,
} from '../types/pipeline';

/** The 6 everyday primary sliders surfaced right at the top of the Sidecar for effortless tuning. */
export const QUICK_PARAM_KEYS: ReadonlyArray<ParamKey> = [
  'omega',
  'cgain',
  'expo',
  'glareSuppress',
  'edge',
  'zoom',
];

/** Ordered list of parameter groups displayed in the Sidecar's Advanced section. */
export const PARAM_GROUPS: ReadonlyArray<ParamGroupDescriptor> = [
  {
    key: 'dehaze',
    code: '01',
    title: 'Fog Clearing',
    subtitle: 'Cut through mist and haze to reveal distant road detail',
  },
  {
    key: 'contrast',
    code: '02',
    title: 'Detail & Sharpness',
    subtitle: 'Bring out faint textures, curbs, and highway signs',
  },
  {
    key: 'tone',
    code: '03',
    title: 'Brightness & Shadows',
    subtitle: 'Balance dark asphalt, bright sky, and overall exposure',
  },
  {
    key: 'glare',
    code: '04',
    title: 'Headlight Glare',
    subtitle: 'Tone down oncoming high-beams and bright reflections',
  },
  {
    key: 'denoise',
    code: '05',
    title: 'Grain & Smoothness',
    subtitle: 'Clean up low-light camera noise without blurry trails',
  },
  {
    key: 'edges',
    code: '06',
    title: 'Lane & Edge Highlight',
    subtitle: 'Outline lane markings, road edges, and vehicles ahead',
  },
  {
    key: 'abstraction',
    code: '07',
    title: 'Outline Sketch Style',
    subtitle: 'Simplify the road into bold outlines and clean shaded zones',
  },
  {
    key: 'optics',
    code: '08',
    title: 'Color, Zoom & Framing',
    subtitle: 'Black & white mode, inverted view, and digital zoom',
  },
];

/** Complete registry of all 42 tunable controls written in straightforward language. */
export const PARAM_DESCRIPTORS: ReadonlyArray<ParamDescriptor> = [
  // --- 01: Fog Clearing ---
  {
    key: 'omega',
    label: 'Fog Clearing',
    group: 'dehaze',
    description: 'How strongly haze and fog are stripped away from the image.',
    min: 0,
    max: 1,
    step: 0.01,
    defaultValue: 0.86,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'tFloor',
    label: 'Deep Fog Limit',
    group: 'dehaze',
    description: 'Keeps very distant, thick fog from turning grainy when pushed hard.',
    min: 0.05,
    max: 0.6,
    step: 0.01,
    defaultValue: 0.14,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'patchPasses',
    label: 'Fog Blend Smoothness',
    group: 'dehaze',
    description: 'Higher values reduce halos around poles and silhouettes.',
    min: 1,
    max: 5,
    step: 1,
    defaultValue: 2,
    control: 'slider',
    precision: 0,
  },
  {
    key: 'autoAirlight',
    label: 'Auto Fog Brightness',
    group: 'dehaze',
    description: 'Automatically measures how bright the fog is every few frames.',
    min: 0,
    max: 1,
    step: 1,
    defaultValue: 1,
    control: 'toggle',
    precision: 0,
  },
  {
    key: 'manualAirlight',
    label: 'Manual Fog Brightness',
    group: 'dehaze',
    description: 'Set fog brightness yourself when Auto Fog Brightness is off.',
    min: 0.15,
    max: 1,
    step: 0.01,
    defaultValue: 0.78,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'airlightPct',
    label: 'Bright Sky Sensitivity',
    group: 'dehaze',
    description: 'How brightly the sky must glow before it sets the fog level.',
    min: 0.9,
    max: 0.999,
    step: 0.001,
    defaultValue: 0.992,
    control: 'slider',
    precision: 3,
  },
  {
    key: 'airlightRoi',
    label: 'Fog Measurement Area',
    group: 'dehaze',
    description: 'Where on screen to measure fog so oncoming headlights do not throw it off.',
    min: 0,
    max: 3,
    step: 1,
    defaultValue: 1,
    control: 'select',
    options: [
      { value: 0, label: 'Whole Screen' },
      { value: 1, label: 'Upper Sky (Recommended)' },
      { value: 2, label: 'Middle Horizon Band' },
      { value: 3, label: 'Center Road Only' },
    ],
  },

  // --- 02: Detail & Sharpness ---
  {
    key: 'cgain',
    label: 'Detail Boost',
    group: 'contrast',
    description: 'Amplifies faint contrast hidden inside flat white fog.',
    min: 1,
    max: 12,
    step: 0.1,
    defaultValue: 5.2,
    control: 'slider',
    unit: '×',
    precision: 1,
  },
  {
    key: 'flat',
    label: 'Even Out Lighting',
    group: 'contrast',
    description: 'Balances dark road shoulders and bright misty sky together.',
    min: 0,
    max: 1,
    step: 0.01,
    defaultValue: 0.55,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'midtone',
    label: 'Target Mid Brightness',
    group: 'contrast',
    description: 'Sets the middle brightness level that dark and light areas move toward.',
    min: 0.2,
    max: 0.7,
    step: 0.01,
    defaultValue: 0.44,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'sharpen',
    label: 'Sharpness',
    group: 'contrast',
    description: 'Makes road paint, curbs, and signs crisper.',
    min: 0,
    max: 2,
    step: 0.02,
    defaultValue: 0.36,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'sharpenRadius',
    label: 'Sharpen Size',
    group: 'contrast',
    description: 'Controls whether sharpening targets tiny textures or wider edges.',
    min: 0.5,
    max: 3,
    step: 0.05,
    defaultValue: 1.25,
    control: 'slider',
    unit: ' px',
    precision: 2,
  },

  // --- 03: Brightness & Shadows ---
  {
    key: 'expo',
    label: 'Brightness',
    group: 'tone',
    description: 'Raises or lowers overall image brightness.',
    min: 0.3,
    max: 3.5,
    step: 0.01,
    defaultValue: 1.2,
    control: 'slider',
    unit: '×',
    precision: 2,
  },
  {
    key: 'gam',
    label: 'Midtone Weight',
    group: 'tone',
    description: 'Lower values brighten dark roads; higher values deepen shadows.',
    min: 0.35,
    max: 2.2,
    step: 0.01,
    defaultValue: 0.86,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'scurve',
    label: 'Contrast Punch',
    group: 'tone',
    description: 'Separates dark pavement more clearly from bright lane markings.',
    min: 0,
    max: 1,
    step: 0.01,
    defaultValue: 0.22,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'shadows',
    label: 'Lift Shadows',
    group: 'tone',
    description: 'Brightens (+) or darkens (−) deep shadow areas.',
    min: -1,
    max: 1,
    step: 0.02,
    defaultValue: 0.14,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'highlights',
    label: 'Soften Bright Areas',
    group: 'tone',
    description: 'Tones down (−) or boosts (+) the brightest spots on screen.',
    min: -1,
    max: 1,
    step: 0.02,
    defaultValue: -0.16,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'blackPoint',
    label: 'Darken Blacks',
    group: 'tone',
    description: 'Turns leftover washed-out gray into true crisp black.',
    min: 0,
    max: 0.3,
    step: 0.005,
    defaultValue: 0.02,
    control: 'slider',
    precision: 3,
  },
  {
    key: 'whitePoint',
    label: 'Brighten Whites',
    group: 'tone',
    description: 'Sets the top white limit for bright road markings.',
    min: 0.7,
    max: 1,
    step: 0.005,
    defaultValue: 0.98,
    control: 'slider',
    precision: 3,
  },

  // --- 04: Headlight Glare ---
  {
    key: 'glareSuppress',
    label: 'Headlight Glare Cut',
    group: 'glare',
    description: 'Softens blinding oncoming headlights and bright wet reflections.',
    min: 0,
    max: 1,
    step: 0.01,
    defaultValue: 0.35,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'glareThreshold',
    label: 'Glare Cutoff Level',
    group: 'glare',
    description: 'How bright a light must be before glare reduction kicks in.',
    min: 0.5,
    max: 0.98,
    step: 0.01,
    defaultValue: 0.82,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'vignette',
    label: 'Edge Darkening',
    group: 'glare',
    description: 'Negative brightens dark corners; positive subtly dims distracting outer edges.',
    min: -1,
    max: 1,
    step: 0.02,
    defaultValue: 0.12,
    control: 'slider',
    precision: 2,
  },

  // --- 05: Grain & Smoothness ---
  {
    key: 'nr',
    label: 'Smooth Flicker',
    group: 'denoise',
    description: 'Blends frames smoothly over time to quiet down noisy night cameras.',
    min: 0,
    max: 0.95,
    step: 0.01,
    defaultValue: 0.42,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'motionGate',
    label: 'Stop Ghost Trails',
    group: 'denoise',
    description: 'Keeps moving cars and passing lines sharp while smoothing still areas.',
    min: 0,
    max: 1,
    step: 0.01,
    defaultValue: 0.65,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'dn',
    label: 'Smooth Camera Grain',
    group: 'denoise',
    description: 'Softens speckled noise while keeping road lines sharp.',
    min: 0,
    max: 1,
    step: 0.01,
    defaultValue: 0.45,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'dither',
    label: 'Smooth Fog Gradients',
    group: 'denoise',
    description: 'Removes stepped bands in thick gray fog.',
    min: 0,
    max: 1,
    step: 0.05,
    defaultValue: 0.4,
    control: 'slider',
    precision: 2,
  },

  // --- 06: Lane & Edge Highlight ---
  {
    key: 'edge',
    label: 'Lane & Edge Highlight',
    group: 'edges',
    description: 'Traces road lines, guardrails, and car outlines so they stand out.',
    min: 0,
    max: 1,
    step: 0.01,
    defaultValue: 0.5,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'edgeOp',
    label: 'Detection Style',
    group: 'edges',
    description: 'Choose general road outlines or focus specifically on painted lane stripes.',
    min: 0,
    max: 2,
    step: 1,
    defaultValue: 0,
    control: 'select',
    options: [
      { value: 0, label: 'Balanced Road Edges' },
      { value: 1, label: 'Classic Sharp Edges' },
      { value: 2, label: 'Painted Lane Stripes' },
    ],
  },
  {
    key: 'edgeThresh',
    label: 'Ignore Faint Noise',
    group: 'edges',
    description: 'Higher values highlight only the strongest road lines and shapes.',
    min: 0.02,
    max: 0.5,
    step: 0.01,
    defaultValue: 0.16,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'edgeRadius',
    label: 'Line Thickness',
    group: 'edges',
    description: 'Widens or narrows the highlighted outlines.',
    min: 0.75,
    max: 3,
    step: 0.05,
    defaultValue: 1.4,
    control: 'slider',
    unit: ' px',
    precision: 2,
  },
  {
    key: 'edgeStyle',
    label: 'Highlight Shade',
    group: 'edges',
    description: 'Draw highlighted road lines in white, black, or auto-contrasting.',
    min: 0,
    max: 2,
    step: 1,
    defaultValue: 0,
    control: 'select',
    options: [
      { value: 0, label: 'Bright White' },
      { value: 1, label: 'Auto Contrast' },
      { value: 2, label: 'Solid Black' },
    ],
  },
  {
    key: 'horizonCut',
    label: 'Ignore Sky Above',
    group: 'edges',
    description: 'Prevents treetops and clouds from lighting up as road edges.',
    min: 0,
    max: 0.85,
    step: 0.01,
    defaultValue: 0.28,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'corridorFocus',
    label: 'Focus on Road Ahead',
    group: 'edges',
    description: 'Concentrates lane highlighting inside the driving path in front of you.',
    min: 0,
    max: 1,
    step: 0.01,
    defaultValue: 0.3,
    control: 'slider',
    precision: 2,
  },

  // --- 07: Outline Sketch Style ---
  {
    key: 'toon',
    label: 'Outline Sketch Mode',
    group: 'abstraction',
    description: 'Turns messy fog textures into clean shaded shapes with bold lane lines.',
    min: 0,
    max: 1,
    step: 1,
    defaultValue: 0,
    control: 'toggle',
    precision: 0,
  },
  {
    key: 'levels',
    label: 'Shade Steps',
    group: 'abstraction',
    description: 'Number of distinct gray steps in Outline Sketch Mode.',
    min: 2,
    max: 16,
    step: 1,
    defaultValue: 6,
    control: 'slider',
    precision: 0,
  },
  {
    key: 'ink',
    label: 'Outline Darkness',
    group: 'abstraction',
    description: 'How bold the dark sketched outlines appear.',
    min: 0,
    max: 1,
    step: 0.01,
    defaultValue: 0.88,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'abst',
    label: 'Surface Simplification',
    group: 'abstraction',
    description: 'Smooths out noisy asphalt while keeping straight lines crisp.',
    min: 0,
    max: 1,
    step: 0.01,
    defaultValue: 0.55,
    control: 'slider',
    precision: 2,
  },

  // --- 08: Color, Zoom & Framing ---
  {
    key: 'mono',
    label: 'Black & White',
    group: 'optics',
    description: 'Full black & white maximizes contrast; 0 keeps natural road and light colors.',
    min: 0,
    max: 1,
    step: 0.01,
    defaultValue: 0,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'invert',
    label: 'Invert Light & Dark',
    group: 'optics',
    description: 'Flips image polarity so dark shapes pop on a white background.',
    min: 0,
    max: 1,
    step: 1,
    defaultValue: 0,
    control: 'toggle',
    precision: 0,
  },
  {
    key: 'zoom',
    label: 'Zoom',
    group: 'optics',
    description: 'Zoom in closer on distant lanes and traffic ahead.',
    min: 1,
    max: 4,
    step: 0.05,
    defaultValue: 1,
    control: 'slider',
    unit: '×',
    precision: 2,
  },
  {
    key: 'panX',
    label: 'Shift Left / Right',
    group: 'optics',
    description: 'Move the view horizontally when zoomed in.',
    min: -1,
    max: 1,
    step: 0.02,
    defaultValue: 0,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'panY',
    label: 'Shift Up / Down',
    group: 'optics',
    description: 'Move the view vertically when zoomed in.',
    min: -1,
    max: 1,
    step: 0.02,
    defaultValue: 0,
    control: 'slider',
    precision: 2,
  },
];

export const PARAM_MAP: Readonly<Record<ParamKey, ParamDescriptor>> = PARAM_DESCRIPTORS.reduce(
  (acc, desc) => {
    acc[desc.key] = desc;
    return acc;
  },
  {} as Record<ParamKey, ParamDescriptor>
);

export function createDefaultParams(): OpticalParams {
  const out = {} as OpticalParams;
  for (const desc of PARAM_DESCRIPTORS) {
    out[desc.key] = desc.defaultValue;
  }
  return out;
}

export function sanitizeParams(
  raw: Partial<Record<string, unknown>>,
  fallback: OpticalParams = createDefaultParams()
): OpticalParams {
  const out: OpticalParams = { ...fallback };
  for (const desc of PARAM_DESCRIPTORS) {
    const candidate = raw[desc.key];
    if (typeof candidate === 'number' && Number.isFinite(candidate)) {
      const clamped = Math.min(desc.max, Math.max(desc.min, candidate));
      out[desc.key] =
        desc.control === 'select' || desc.control === 'toggle' || desc.step >= 1
          ? Math.round(clamped)
          : clamped;
    }
  }
  return out;
}

export function getParamsByGroup(group: ParamGroupKey): ParamDescriptor[] {
  return PARAM_DESCRIPTORS.filter((d) => d.group === group);
}

export function formatParamValue(desc: ParamDescriptor, value: number): string {
  if (desc.control === 'toggle') {
    return value >= 0.5 ? 'On' : 'Off';
  }
  if (desc.control === 'select' && desc.options) {
    const match = desc.options.find((o) => o.value === Math.round(value));
    return match ? match.label : String(Math.round(value));
  }
  const precision = desc.precision ?? 2;
  const formatted = value.toFixed(precision);
  return desc.unit ? `${formatted}${desc.unit}` : formatted;
}
