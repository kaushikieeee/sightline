/**
 * @fileoverview Core TypeScript definitions for Sightline's WebGL optical pipeline,
 * declarative parameter system, diagnostic view modes, HUD overlays, and telemetry.
 * @author Kaushik S <https://kaushikieee.dev>
 */

/** Identifiers for all numeric shader/optical parameters. */
export type ParamKey =
  // 1. Atmospheric Dehazing
  | 'omega'
  | 'tFloor'
  | 'patchPasses'
  | 'autoAirlight'
  | 'manualAirlight'
  | 'airlightPct'
  | 'airlightRoi'
  // 2. Local Contrast & Micro-Clarity
  | 'cgain'
  | 'flat'
  | 'midtone'
  | 'sharpen'
  | 'sharpenRadius'
  // 3. Radiometry & Tone Curve
  | 'expo'
  | 'gam'
  | 'scurve'
  | 'shadows'
  | 'highlights'
  | 'blackPoint'
  | 'whitePoint'
  // 4. Glare & Headlight Suppression
  | 'glareSuppress'
  | 'glareThreshold'
  | 'vignette'
  // 5. Temporal & Spatial Denoising
  | 'nr'
  | 'motionGate'
  | 'dn'
  | 'dither'
  // 6. Road Geometry & Edge Finder
  | 'edge'
  | 'edgeOp'
  | 'edgeThresh'
  | 'edgeRadius'
  | 'edgeStyle'
  | 'horizonCut'
  | 'corridorFocus'
  // 7. Structural Abstraction / Ink Mode
  | 'toon'
  | 'levels'
  | 'ink'
  | 'abst'
  // 8. Optics, Transform & Output Mode
  | 'mono'
  | 'invert'
  | 'zoom'
  | 'panX'
  | 'panY';

/** Map of all optical parameters to their numeric values. */
export type OpticalParams = Record<ParamKey, number>;

/** Logical parameter categories in the tuning inspector. */
export type ParamGroupKey =
  | 'dehaze'
  | 'contrast'
  | 'tone'
  | 'glare'
  | 'denoise'
  | 'edges'
  | 'abstraction'
  | 'optics';

/** UI control representation for a parameter. */
export type ParamControlType = 'slider' | 'toggle' | 'select';

/** Metadata descriptor for a single tunable parameter. */
export interface ParamDescriptor {
  /** Unique parameter key matching uniform/state binding. */
  key: ParamKey;
  /** Human-readable label shown in the instrument inspector. */
  label: string;
  /** Group category key. */
  group: ParamGroupKey;
  /** Concise technical explanation shown in tooltip/docs. */
  description: string;
  /** Minimum allowed value. */
  min: number;
  /** Maximum allowed value. */
  max: number;
  /** Step increment for UI controls. */
  step: number;
  /** Factory default value. */
  defaultValue: number;
  /** Control widget kind. */
  control: ParamControlType;
  /** Optional discrete options when `control === 'select'`. */
  options?: ReadonlyArray<{ value: number; label: string }>;
  /** Optional unit suffix (e.g., 'x', '%'). */
  unit?: string;
  /** Decimal precision for numeric formatting. */
  precision?: number;
}

/** Group metadata for organizing the parameter inspector. */
export interface ParamGroupDescriptor {
  key: ParamGroupKey;
  code: string;
  title: string;
  subtitle: string;
}

/** Diagnostic and comparison viewport modes. */
export type ViewMode =
  | 'enhanced'
  | 'split-v'
  | 'split-h'
  | 'quad'
  | 'transmission'
  | 'edges'
  | 'raw';

/** Internal processing resolution tiers. */
export type ResolutionTier = 640 | 960 | 1280 | 1920;

/** Active media input source type. */
export type InputSourceKind = 'none' | 'camera' | 'photo' | 'video' | 'synthetic';

/** Synthetic fog simulator weather profile. */
export type SyntheticSceneMode = 'highway-fog' | 'night-glare' | 'whiteout-curves';

/** HUD geometric overlay options. */
export interface HudOptions {
  /** Show live telemetry strip + 256-bin luminance histogram. */
  showTelemetry: boolean;
  /** Show horizon pitch line & vanishing-point reticle. */
  showReticle: boolean;
  /** Show perspective lane-corridor guide lines. */
  showCorridor: boolean;
  /** Show rule-of-thirds / optical calibration grid. */
  showGrid: boolean;
  /** Horizon vertical position (0.15 top to 0.85 bottom). */
  horizonY: number;
  /** Perspective lane width spread at bottom of frame (0.2 to 1.0). */
  laneSpread: number;
  /** OLED cabin brightness dimmer (0.25 to 1.0). */
  oledDimmer: number;
}

/** Physical mount and windshield projection transforms. */
export interface MountTransform {
  /** Horizontal flip for dashboard-to-windshield HUD reflection. */
  windshieldHudMirror: boolean;
  /** Vertical flip for inverted overhead/dash mounts. */
  flipVertical: boolean;
  /** Quadrant rotation in degrees (0, 90, 180, 270). */
  rotation: 0 | 90 | 180 | 270;
}

/** Named optical preset definition. */
export interface OpticalPreset {
  id: string;
  name: string;
  shortCode: string;
  description: string;
  builtIn: boolean;
  params: OpticalParams;
}

/** Complete persisted application state. */
export interface SightlineState {
  presetId: string;
  params: OpticalParams;
  viewMode: ViewMode;
  splitPos: number;
  resolutionTier: ResolutionTier;
  autoFpsGovernor: boolean;
  hud: HudOptions;
  mount: MountTransform;
  customPresets: OpticalPreset[];
}

/** Real-time frame telemetry emitted by the WebGL engine. */
export interface FrameTelemetry {
  fps: number;
  frameTimeMs: number;
  width: number;
  height: number;
  airlight: number;
  meanLuminance: number;
  shadowClipPct: number;
  highlightClipPct: number;
  histogram: Uint32Array;
  maxHistBin: number;
  webglVersion: 1 | 2;
}
