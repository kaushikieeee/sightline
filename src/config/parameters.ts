/**
 * @fileoverview Declarative registry of all 42 optical parameters across 8 processing groups,
 * along with validation, clamping, and formatting utilities.
 * @author Kaushik S <https://kaushikieee.dev>
 */

import type {
  OpticalParams,
  ParamDescriptor,
  ParamGroupDescriptor,
  ParamGroupKey,
  ParamKey,
} from '../types/pipeline';

/** Ordered list of parameter groups displayed in the tuning drawer. */
export const PARAM_GROUPS: ReadonlyArray<ParamGroupDescriptor> = [
  {
    key: 'dehaze',
    code: '01',
    title: 'Atmospheric Dehazing',
    subtitle: 'Dark Channel Prior scattering & veil transmission recovery',
  },
  {
    key: 'contrast',
    code: '02',
    title: 'Local Contrast & Clarity',
    subtitle: 'Deviation-normalized local gain & micro-texture unsharp mask',
  },
  {
    key: 'tone',
    code: '03',
    title: 'Radiometry & Tone Curve',
    subtitle: 'Exposure, gamma, sigmoidal S-curve & dynamic range anchors',
  },
  {
    key: 'glare',
    code: '04',
    title: 'Glare & Lens Control',
    subtitle: 'Oncoming headlight bloom compression & peripheral vignette',
  },
  {
    key: 'denoise',
    code: '05',
    title: 'Temporal & Spatial NR',
    subtitle: 'Motion-gated frame accumulation, bilateral smoothing & dither',
  },
  {
    key: 'edges',
    code: '06',
    title: 'Road Geometry & Edges',
    subtitle: 'Scharr/Sobel/DoG gradient operators & horizon corridor masking',
  },
  {
    key: 'abstraction',
    code: '07',
    title: 'Structural Abstraction',
    subtitle: 'Structure-tensor bilateral flow, ETF contours & quantization',
  },
  {
    key: 'optics',
    code: '08',
    title: 'Optics & Output Matrix',
    subtitle: 'Monochrome purity, photometric polarity & digital zoom/pan',
  },
];

/** Complete registry of all 42 tunable optical parameters. */
export const PARAM_DESCRIPTORS: ReadonlyArray<ParamDescriptor> = [
  // --- 01: Atmospheric Dehazing ---
  {
    key: 'omega',
    label: 'Haze Removal (ω)',
    group: 'dehaze',
    description: 'Fraction of atmospheric veil removed via Dark Channel Prior (Koschmieder model).',
    min: 0,
    max: 1,
    step: 0.01,
    defaultValue: 0.86,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'tFloor',
    label: 'Transmission Floor (t₀)',
    group: 'dehaze',
    description: 'Lower bound on medium transmission t(x) to prevent noise amplification at infinity.',
    min: 0.05,
    max: 0.6,
    step: 0.01,
    defaultValue: 0.14,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'patchPasses',
    label: 'Spatial Patch Scale',
    group: 'dehaze',
    description: 'Gaussian smoothing iterations on the 1/8-res dark channel and local mean maps.',
    min: 1,
    max: 5,
    step: 1,
    defaultValue: 2,
    control: 'slider',
    precision: 0,
  },
  {
    key: 'autoAirlight',
    label: 'Auto Airlight Tracking',
    group: 'dehaze',
    description: 'Continuously estimate atmospheric veil luminance A from frame histogram.',
    min: 0,
    max: 1,
    step: 1,
    defaultValue: 1,
    control: 'toggle',
    precision: 0,
  },
  {
    key: 'manualAirlight',
    label: 'Manual Airlight (A)',
    group: 'dehaze',
    description: 'Fixed atmospheric veil luminance used when Auto Airlight Tracking is disabled.',
    min: 0.15,
    max: 1,
    step: 0.01,
    defaultValue: 0.78,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'airlightPct',
    label: 'Airlight Quantile',
    group: 'dehaze',
    description: 'Luminance histogram percentile sampled to estimate peak fog veil brightness.',
    min: 0.9,
    max: 0.999,
    step: 0.001,
    defaultValue: 0.992,
    control: 'slider',
    precision: 3,
  },
  {
    key: 'airlightRoi',
    label: 'Airlight Sampling ROI',
    group: 'dehaze',
    description: 'Spatial zone sampled for airlight to exclude lower headlight beams or interior dash.',
    min: 0,
    max: 3,
    step: 1,
    defaultValue: 1,
    control: 'select',
    options: [
      { value: 0, label: 'Full Frame' },
      { value: 1, label: 'Upper Horizon (Top 50%)' },
      { value: 2, label: 'Horizon Band (Mid 30–70%)' },
      { value: 3, label: 'Center Corridor' },
    ],
  },

  // --- 02: Local Contrast & Clarity ---
  {
    key: 'cgain',
    label: 'Max Local Contrast Gain',
    group: 'contrast',
    description: 'Maximum adaptive local contrast amplification inversely scaled by local deviation.',
    min: 1,
    max: 12,
    step: 0.1,
    defaultValue: 5.2,
    control: 'slider',
    unit: 'x',
    precision: 1,
  },
  {
    key: 'flat',
    label: 'Luminance Equalization',
    group: 'contrast',
    description: 'Blends local mean brightness toward the target midtone anchor.',
    min: 0,
    max: 1,
    step: 0.01,
    defaultValue: 0.55,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'midtone',
    label: 'Target Midtone Anchor',
    group: 'contrast',
    description: 'Reference luminance value targeted by local brightness equalization.',
    min: 0.2,
    max: 0.7,
    step: 0.01,
    defaultValue: 0.44,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'sharpen',
    label: 'Micro-Clarity Sharpen',
    group: 'contrast',
    description: 'Unsharp mask detail reinforcement for distant signs, curbs, and pavement markings.',
    min: 0,
    max: 2,
    step: 0.02,
    defaultValue: 0.36,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'sharpenRadius',
    label: 'Sharpen Kernel Spread',
    group: 'contrast',
    description: 'Texel sampling radius of the high-frequency detail extractor.',
    min: 0.5,
    max: 3,
    step: 0.05,
    defaultValue: 1.25,
    control: 'slider',
    unit: 'px',
    precision: 2,
  },

  // --- 03: Radiometry & Tone Curve ---
  {
    key: 'expo',
    label: 'Radiometric Exposure',
    group: 'tone',
    description: 'Linear pre-curve exposure multiplier.',
    min: 0.3,
    max: 3.5,
    step: 0.01,
    defaultValue: 1.2,
    control: 'slider',
    unit: 'x',
    precision: 2,
  },
  {
    key: 'gam',
    label: 'Gamma Exponent (γ)',
    group: 'tone',
    description: 'Power-law tone response (< 1.0 lifts dark shadows; > 1.0 deepens midtones).',
    min: 0.35,
    max: 2.2,
    step: 0.01,
    defaultValue: 0.86,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'scurve',
    label: 'Sigmoidal S-Curve',
    group: 'tone',
    description: 'Global contrast S-curve separating dark road asphalt from bright lane paint.',
    min: 0,
    max: 1,
    step: 0.01,
    defaultValue: 0.22,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'shadows',
    label: 'Shadow Recovery',
    group: 'tone',
    description: 'Lifts (+) or crushes (-) low-luminance shadow regions.',
    min: -1,
    max: 1,
    step: 0.02,
    defaultValue: 0.14,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'highlights',
    label: 'Highlight Roll-Off',
    group: 'tone',
    description: 'Recovers (-) or boosts (+) upper-luminance highlights.',
    min: -1,
    max: 1,
    step: 0.02,
    defaultValue: -0.16,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'blackPoint',
    label: 'Black Point Floor',
    group: 'tone',
    description: 'Clips residual low-end gray veil below this level to pure black.',
    min: 0,
    max: 0.3,
    step: 0.005,
    defaultValue: 0.02,
    control: 'slider',
    precision: 3,
  },
  {
    key: 'whitePoint',
    label: 'White Point Ceiling',
    group: 'tone',
    description: 'Normalizes peak output white point.',
    min: 0.7,
    max: 1,
    step: 0.005,
    defaultValue: 0.98,
    control: 'slider',
    precision: 3,
  },

  // --- 04: Glare & Lens Control ---
  {
    key: 'glareSuppress',
    label: 'Headlight Glare Clamp',
    group: 'glare',
    description: 'Soft-knees localized oncoming headlight blooms prior to contrast gain.',
    min: 0,
    max: 1,
    step: 0.01,
    defaultValue: 0.35,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'glareThreshold',
    label: 'Glare Knee Threshold',
    group: 'glare',
    description: 'Luminance knee above which specular blooms are compressed.',
    min: 0.5,
    max: 0.98,
    step: 0.01,
    defaultValue: 0.82,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'vignette',
    label: 'Peripheral Vignette',
    group: 'glare',
    description: 'Negative compensates lens falloff; positive darkens distracting frame edges.',
    min: -1,
    max: 1,
    step: 0.02,
    defaultValue: 0.12,
    control: 'slider',
    precision: 2,
  },

  // --- 05: Temporal & Spatial NR ---
  {
    key: 'nr',
    label: 'Temporal Accumulation',
    group: 'denoise',
    description: 'Frame-to-frame exponential smoothing weight to suppress sensor shot noise.',
    min: 0,
    max: 0.95,
    step: 0.01,
    defaultValue: 0.42,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'motionGate',
    label: 'Motion Ghost Rejection',
    group: 'denoise',
    description: 'Rejects temporal history on moving vehicles/lanes to eliminate motion trails.',
    min: 0,
    max: 1,
    step: 0.01,
    defaultValue: 0.65,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'dn',
    label: 'Spatial Bilateral NR',
    group: 'denoise',
    description: 'Edge-preserving 9-tap spatial noise filter.',
    min: 0,
    max: 1,
    step: 0.01,
    defaultValue: 0.45,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'dither',
    label: 'Anti-Banding Dither',
    group: 'denoise',
    description: 'Interleaved gradient noise dithering to prevent 8-bit sky/fog contour steps.',
    min: 0,
    max: 1,
    step: 0.05,
    defaultValue: 0.4,
    control: 'slider',
    precision: 2,
  },

  // --- 06: Road Geometry & Edges ---
  {
    key: 'edge',
    label: 'Edge / Lane Reinforcement',
    group: 'edges',
    description: 'Overlay intensity of detected lane markings, road shoulders, and vehicle contours.',
    min: 0,
    max: 1,
    step: 0.01,
    defaultValue: 0.5,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'edgeOp',
    label: 'Gradient Operator',
    group: 'edges',
    description: 'Kernel used for structural feature extraction.',
    min: 0,
    max: 2,
    step: 1,
    defaultValue: 0,
    control: 'select',
    options: [
      { value: 0, label: 'Scharr (Rotational)' },
      { value: 1, label: 'Sobel (3×3 Classic)' },
      { value: 2, label: 'Symmetric Lane-Ridge' },
    ],
  },
  {
    key: 'edgeThresh',
    label: 'Edge Noise Gate',
    group: 'edges',
    description: 'Minimum gradient magnitude threshold before highlighting.',
    min: 0.02,
    max: 0.5,
    step: 0.01,
    defaultValue: 0.16,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'edgeRadius',
    label: 'Operator Sample Stride',
    group: 'edges',
    description: 'Texel offset multiplier for fine vs coarse boundary detection.',
    min: 0.75,
    max: 3,
    step: 0.05,
    defaultValue: 1.4,
    control: 'slider',
    unit: 'px',
    precision: 2,
  },
  {
    key: 'edgeStyle',
    label: 'Monochrome Edge Polarity',
    group: 'edges',
    description: 'Pure white vector lines, auto-inverting high-contrast lines, or dark technical ink.',
    min: 0,
    max: 2,
    step: 1,
    defaultValue: 0,
    control: 'select',
    options: [
      { value: 0, label: 'Pure White (#FFFFFF)' },
      { value: 1, label: 'Auto-Invert Contrast' },
      { value: 2, label: 'Dark Ink (#000000)' },
    ],
  },
  {
    key: 'horizonCut',
    label: 'Sky / Horizon Mask',
    group: 'edges',
    description: 'Suppresses upper-frame tree/sky edge clutter above the horizon line.',
    min: 0,
    max: 0.85,
    step: 0.01,
    defaultValue: 0.28,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'corridorFocus',
    label: 'Lane Trapezoid Mask',
    group: 'edges',
    description: 'Focuses edge reinforcement inside the forward road perspective corridor.',
    min: 0,
    max: 1,
    step: 0.01,
    defaultValue: 0.3,
    control: 'slider',
    precision: 2,
  },

  // --- 07: Structural Abstraction ---
  {
    key: 'toon',
    label: 'Structural Abstraction Pass',
    group: 'abstraction',
    description: 'Enables multi-pass structure-tensor bilateral flow + ETF contour integration.',
    min: 0,
    max: 1,
    step: 1,
    defaultValue: 0,
    control: 'toggle',
    precision: 0,
  },
  {
    key: 'levels',
    label: 'Quantization Tone Bands',
    group: 'abstraction',
    description: 'Number of discrete luminance steps in Structural Abstraction mode.',
    min: 2,
    max: 16,
    step: 1,
    defaultValue: 6,
    control: 'slider',
    precision: 0,
  },
  {
    key: 'ink',
    label: 'ETF Contour Ink Weight',
    group: 'abstraction',
    description: 'Strength of Edge-Tangent-Flow integrated structural ink outlines.',
    min: 0,
    max: 1,
    step: 0.01,
    defaultValue: 0.88,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'abst',
    label: 'Anisotropic Flow Smooth',
    group: 'abstraction',
    description: 'Orientation-aligned bilateral smoothing along local edge eigenvectors.',
    min: 0,
    max: 1,
    step: 0.01,
    defaultValue: 0.55,
    control: 'slider',
    precision: 2,
  },

  // --- 08: Optics & Output Matrix ---
  {
    key: 'mono',
    label: 'Monochrome Purity',
    group: 'optics',
    description: '1.00 outputs pure high-acuity monochrome B&W; lower values retain scene chroma.',
    min: 0,
    max: 1,
    step: 0.01,
    defaultValue: 1,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'invert',
    label: 'Photometric Negative',
    group: 'optics',
    description: 'Inverts luminance polarity (dark road markings on white ground).',
    min: 0,
    max: 1,
    step: 1,
    defaultValue: 0,
    control: 'toggle',
    precision: 0,
  },
  {
    key: 'zoom',
    label: 'Digital Optical Zoom',
    group: 'optics',
    description: 'Magnifies distant sightlines up to 4.0×.',
    min: 1,
    max: 4,
    step: 0.05,
    defaultValue: 1,
    control: 'slider',
    unit: 'x',
    precision: 2,
  },
  {
    key: 'panX',
    label: 'Optical Pan X',
    group: 'optics',
    description: 'Horizontal viewport center shift when zoomed.',
    min: -1,
    max: 1,
    step: 0.02,
    defaultValue: 0,
    control: 'slider',
    precision: 2,
  },
  {
    key: 'panY',
    label: 'Optical Pan Y',
    group: 'optics',
    description: 'Vertical viewport center shift when zoomed.',
    min: -1,
    max: 1,
    step: 0.02,
    defaultValue: 0,
    control: 'slider',
    precision: 2,
  },
];

/** Fast O(1) lookup table from ParamKey to ParamDescriptor. */
export const PARAM_MAP: Readonly<Record<ParamKey, ParamDescriptor>> = PARAM_DESCRIPTORS.reduce(
  (acc, desc) => {
    acc[desc.key] = desc;
    return acc;
  },
  {} as Record<ParamKey, ParamDescriptor>
);

/**
 * Creates a fresh `OpticalParams` object populated with factory defaults.
 *
 * @returns {OpticalParams} Default parameter set.
 */
export function createDefaultParams(): OpticalParams {
  const out = {} as OpticalParams;
  for (const desc of PARAM_DESCRIPTORS) {
    out[desc.key] = desc.defaultValue;
  }
  return out;
}

/**
 * Clamps and sanitizes a partial parameter record against descriptor bounds.
 *
 * @param {Partial<Record<string, unknown>>} raw - Untrusted parameter object (from storage or URL).
 * @param {OpticalParams} [fallback] - Base fallback values for omitted keys.
 * @returns {OpticalParams} Validated and clamped parameter record.
 */
export function sanitizeParams(
  raw: Partial<Record<string, unknown>>,
  fallback: OpticalParams = createDefaultParams()
): OpticalParams {
  const out: OpticalParams = { ...fallback };
  for (const desc of PARAM_DESCRIPTORS) {
    const candidate = raw[desc.key];
    if (typeof candidate === 'number' && Number.isFinite(candidate)) {
      const clamped = Math.min(desc.max, Math.max(desc.min, candidate));
      out[desc.key] = desc.control === 'select' || desc.control === 'toggle' || desc.step >= 1
        ? Math.round(clamped)
        : clamped;
    }
  }
  return out;
}

/**
 * Returns descriptors belonging to a specific parameter group.
 *
 * @param {ParamGroupKey} group - Target group identifier.
 * @returns {ParamDescriptor[]} Filtered parameter descriptors.
 */
export function getParamsByGroup(group: ParamGroupKey): ParamDescriptor[] {
  return PARAM_DESCRIPTORS.filter((d) => d.group === group);
}

/**
 * Formats a parameter's numeric value for monochrome UI readout.
 *
 * @param {ParamDescriptor} desc - Parameter descriptor.
 * @param {number} value - Current numeric value.
 * @returns {string} Formatted telemetry string.
 */
export function formatParamValue(desc: ParamDescriptor, value: number): string {
  if (desc.control === 'toggle') {
    return value >= 0.5 ? 'ON' : 'OFF';
  }
  if (desc.control === 'select' && desc.options) {
    const match = desc.options.find((o) => o.value === Math.round(value));
    return match ? match.label : String(Math.round(value));
  }
  const precision = desc.precision ?? 2;
  const formatted = value.toFixed(precision);
  return desc.unit ? `${formatted}${desc.unit}` : formatted;
}
