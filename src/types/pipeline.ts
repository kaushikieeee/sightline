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

/** Synthetic fog simulator scenario preset IDs. */
export type SyntheticSceneMode =
  | 'interstate-fog'
  | 'alpine-whiteout'
  | 'midnight-glare'
  | 'valley-mist'
  | 'gantry-rain'
  | 'hazard-drill';

/** Comprehensive real-time configuration for the GPU 3D volumetric roadway simulator. */
export interface SimulatorConfig {
  scenario: SyntheticSceneMode;
  paused: boolean;
  /** Vehicle cruising speed in km/h (0..160). */
  speedKmh: number;
  /** Atmospheric scattering density beta (0..1). */
  fogDensity: number;
  /** Drifting low-lying FBM mist bank patchiness (0..1). */
  fogPatchiness: number;
  /** Atmospheric veil luminance A (0.06..1.0). */
  airlightLevel: number;
  /** Ambient daylight vs midnight sky (0 = night, 1 = overcast day). */
  daylight: number;
  /** Horizontal road spline curvature amplitude (0..1). */
  curvature: number;
  /** Vertical rolling hill elevation amplitude (0..1). */
  hills: number;
  /** Road width / lane layout (2, 4, or 6 lanes). */
  lanes: 2 | 4 | 6;
  /** Wet asphalt specular reflection intensity (0..1). */
  wetAsphalt: number;
  /** Precipitation kind: 0 = None, 1 = Rain, 2 = Snow. */
  precipType: 0 | 1 | 2;
  /** Rain or snow intensity (0..1). */
  precipIntensity: number;
  /** Windshield wiper cadence: 0 = Off, 1 = Intermittent, 2 = Fast. */
  wipers: 0 | 1 | 2;
  /** Number of lead vehicles ahead in traffic (0..4). */
  leadTraffic: number;
  /** Number of oncoming vehicles with headlight glare (0..3). */
  oncomingTraffic: number;
  /** Overhead streetlamp gantry light shaft intensity (0..1). */
  streetlamps: number;
  /** Own vehicle headlight forward beam & backscatter (0..1). */
  headlightBeam: number;
  /** Reflective cat's-eye road studs & guardrails (0 | 1). */
  roadFurniture: number;
  /** Roadside hazard obstacle: 0 = None, 1 = Stalled Vehicle, 2 = Crossing Figure, 3 = Work Zone Cones, 4 = Two-Wheeler Rider. */
  hazardType: 0 | 1 | 2 | 3 | 4;
  /** Simulated CMOS sensor ISO shot noise (0..1). */
  sensorNoise: number;
  /** Camera field-of-view zoom factor (0.75..1.45). */
  cameraFov: number;
  /** Camera mounting height in meters (0.95 coupe .. 2.40 truck). */
  cameraHeight: number;
  /** Lateral lane position offset (-1 left lane .. +1 right shoulder). */
  lanePosition: number;
  /** Windshield raindrop refraction beads (0..1). */
  windshieldDrops: number;
  /** Overhead highway bridges / arch overpasses (0 | 1). */
  bridges: number;
  /** Enable AI passing cars overtaking in the adjacent lane (0 | 1). */
  aiOvertaking: number;
}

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

import type { AdasConfig } from '../adas/speedPhysics';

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
  adas: AdasConfig;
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
