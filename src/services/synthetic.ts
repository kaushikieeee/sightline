/**
 * @fileoverview Sightline 3D road simulator (Three.js).
 *
 * - Continuous world-space traffic: every vehicle has a real position and speed along the road.
 *   Vehicles are only ever (re)spawned out of sight — beyond the fog wall ahead or behind the camera —
 *   so nothing teleports. Pass a car and a new one drifts in naturally from the fog.
 * - AI traffic signals with amber indicators and changes lanes to overtake slower vehicles.
 * - Ego Autopilot: adaptive cruise, emergency braking, indicator-signalled overtakes,
 *   obstacle avoidance and Autopilot Takeover on unsafe overtakes.
 * - Colourful scenery: gradient sky + sun, rolling vertex-coloured hills, autumn forests,
 *   clear-coat car paint with environment reflections, sodium streetlamps, gantries, speed signs.
 * - Exact Box3 camera projection for zero-false-positive object tracking.
 *
 * @author Kaushik S <https://kaushikieee.dev>
 */

import * as THREE from 'three';
import type { DetectedVru, VruKind } from '../adas/vruDetector';
import type { SimulatorConfig, SyntheticSceneMode } from '../types/pipeline';

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

export interface SimulatorPreset {
  id: SyntheticSceneMode;
  name: string;
  tagline: string;
  shortCode: string;
  description: string;
  speedLimitKmh: number;
  config: Omit<SimulatorConfig, 'scenario' | 'paused'>;
}

export type IndicatorDir = 'left' | 'right' | null;

export type ManeuverPhase =
  | 'cruising'
  | 'signalling'
  | 'pulling-out'
  | 'passing'
  | 'merging-back'
  | 'autopilot-takeover'
  | 'avoiding';

export interface OvertakeHint {
  available: boolean;
  safe: boolean;
  reason: string;
}

export interface OvertakeHints {
  left: OvertakeHint;
  right: OvertakeHint;
  phase: ManeuverPhase;
  takeoverActive: boolean;
  aebActive: boolean;
}

export interface SimEvent {
  type: 'takeover' | 'aeb' | 'avoid' | 'overtake-complete' | 'overtake-start' | 'aborted';
  title: string;
  sub: string;
}

export interface IndicatorState {
  dir: IndicatorDir;
  on: boolean;
  /** Monotonic flash counter; changes on every on/off flip (used for tick/tock sound). */
  flip: number;
}

export interface IndicatorSettings {
  mode: 'auto' | 'off';
  signalSeconds: number;
}

export interface TopDownActor {
  lat: number;
  dz: number;
  kind: 'car' | 'truck' | 'rider' | 'ped' | 'obstacle' | 'oncoming';
  halfLen: number;
  halfW: number;
  urgent: boolean;
  blink: IndicatorDir;
}

export interface TopDownState {
  lanes: number;
  laneW: number;
  egoLat: number;
  plannedLat: number;
  actors: TopDownActor[];
  indicator: IndicatorDir;
  indicatorOn: boolean;
  hasOncomingLanes: boolean;
}

export interface ProjectedPathSample {
  leftX: number;
  rightX: number;
  centerX: number;
  y: number;
}

export interface SpeedSignSighting {
  value: number;
  distance: number;
}

export interface DriveStats {
  overtakes: number;
  prevented: number;
}

// ---------------------------------------------------------------------------
// Scenarios
// ---------------------------------------------------------------------------

const BASE_CONFIG: Omit<SimulatorConfig, 'scenario' | 'paused'> = {
  speedKmh: 70,
  fogDensity: 0.6,
  fogPatchiness: 0.7,
  airlightLevel: 0.75,
  daylight: 0.6,
  curvature: 0.3,
  hills: 0.3,
  lanes: 2,
  wetAsphalt: 0.6,
  precipType: 0,
  precipIntensity: 0,
  wipers: 0,
  leadTraffic: 1,
  oncomingTraffic: 1,
  streetlamps: 0.5,
  headlightBeam: 0.6,
  roadFurniture: 1,
  hazardType: 0,
  sensorNoise: 0.1,
  cameraFov: 1,
  cameraHeight: 1.42,
  lanePosition: 0,
  windshieldDrops: 0,
  bridges: 0,
  aiOvertaking: 1,
};

export const SIMULATOR_PRESETS: ReadonlyArray<SimulatorPreset> = [
  {
    id: 'valley-mist',
    name: 'Rural Fog & Rider',
    tagline: 'Two-wheeler ahead · 2-lane',
    shortCode: 'Rural Rider',
    description: 'Foggy two-lane country road with a two-wheeler rider ahead and oncoming traffic.',
    speedLimitKmh: 60,
    config: {
      ...BASE_CONFIG,
      speedKmh: 66,
      fogDensity: 0.58,
      airlightLevel: 0.78,
      daylight: 0.72,
      curvature: 0.38,
      hills: 0.45,
      lanes: 2,
      wetAsphalt: 0.5,
      leadTraffic: 0,
      oncomingTraffic: 2,
      streetlamps: 0.2,
      hazardType: 4,
    },
  },
  {
    id: 'interstate-fog',
    name: 'Highway Overtake',
    tagline: 'Slow truck ahead · 4-lane',
    shortCode: 'Overtake',
    description: 'Misty divided highway with slower trucks, faster passing traffic and overhead gantries.',
    speedLimitKmh: 100,
    config: {
      ...BASE_CONFIG,
      speedKmh: 96,
      fogDensity: 0.5,
      airlightLevel: 0.8,
      daylight: 0.82,
      curvature: 0.22,
      hills: 0.25,
      lanes: 4,
      wetAsphalt: 0.55,
      leadTraffic: 3,
      oncomingTraffic: 2,
      streetlamps: 0.6,
      bridges: 1,
    },
  },
  {
    id: 'midnight-glare',
    name: 'Night Rain & Glare',
    tagline: 'Oncoming high-beams · wet',
    shortCode: 'Night Glare',
    description: 'Rain-slicked night highway with blinding oncoming headlights and golden streetlamps.',
    speedLimitKmh: 80,
    config: {
      ...BASE_CONFIG,
      speedKmh: 88,
      fogDensity: 0.68,
      airlightLevel: 0.38,
      daylight: 0.03,
      curvature: 0.28,
      hills: 0.2,
      lanes: 4,
      wetAsphalt: 0.95,
      precipType: 1,
      precipIntensity: 0.95,
      wipers: 2,
      windshieldDrops: 0.75,
      sensorNoise: 0.28,
      leadTraffic: 3,
      oncomingTraffic: 3,
      streetlamps: 1,
      headlightBeam: 0.95,
      bridges: 1,
    },
  },
  {
    id: 'alpine-whiteout',
    name: 'Snow Whiteout',
    tagline: 'Stalled car hidden ahead',
    shortCode: 'Whiteout',
    description: 'Mountain whiteout with driving snow and a stalled car hidden on the road ahead.',
    speedLimitKmh: 50,
    config: {
      ...BASE_CONFIG,
      speedKmh: 58,
      fogDensity: 0.82,
      airlightLevel: 0.95,
      daylight: 0.9,
      curvature: 0.6,
      hills: 0.6,
      lanes: 2,
      wetAsphalt: 0.35,
      precipType: 2,
      precipIntensity: 0.8,
      wipers: 1,
      leadTraffic: 0,
      oncomingTraffic: 1,
      streetlamps: 0.15,
      hazardType: 1,
    },
  },
  {
    id: 'hazard-drill',
    name: 'Pedestrian Crossing',
    tagline: 'Person steps out · dusk',
    shortCode: 'Pedestrian',
    description: 'Dusk mist on a town road where a pedestrian steps out in front of the car.',
    speedLimitKmh: 40,
    config: {
      ...BASE_CONFIG,
      speedKmh: 52,
      fogDensity: 0.62,
      airlightLevel: 0.55,
      daylight: 0.35,
      curvature: 0.15,
      hills: 0.12,
      lanes: 2,
      wetAsphalt: 0.65,
      precipType: 1,
      precipIntensity: 0.25,
      wipers: 1,
      leadTraffic: 0,
      oncomingTraffic: 1,
      streetlamps: 0.8,
      hazardType: 2,
    },
  },
];

export function createSimulatorConfig(scenario: SyntheticSceneMode = 'valley-mist'): SimulatorConfig {
  const preset = SIMULATOR_PRESETS.find((p) => p.id === scenario) ?? SIMULATOR_PRESETS[0];
  return { scenario: preset.id, paused: false, ...preset.config };
}

/** Koschmieder meteorological visibility (m) for a normalized fog density. */
export function visibilityForFog(fogDensity: number): number {
  const beta = 0.003 + Math.pow(Math.min(1, Math.max(0, fogDensity)), 1.45) * 0.072;
  return Math.round(2.996 / beta);
}

// ---------------------------------------------------------------------------
// Internal helpers & types
// ---------------------------------------------------------------------------

const LANE_W = 3.55;
const BLINK_HALF_PERIOD = 0.36; // ≈ 83 flashes / min, within the 60–120 legal range
const SPAWN_AHEAD_MIN = 230;
const SPAWN_AHEAD_MAX = 330;

const ss = (x: number): number => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const hash = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

interface Actor {
  group: THREE.Group;
  blinkL: THREE.Object3D[];
  blinkR: THREE.Object3D[];
  legL?: THREE.Object3D;
  legR?: THREE.Object3D;
}

interface Vehicle {
  actor: Actor;
  kind: 'car' | 'truck';
  dir: 1 | -1;
  enabled: boolean;
  lat: number;
  wz: number;
  speed: number;
  factor: number;
  halfLen: number;
  halfW: number;
  blink: IndicatorDir;
  lastLaneChange: number;
  lc: { phase: 'signal' | 'move'; t: number; from: number; to: number } | null;
}

type HazardKind = 'stalled' | 'ped' | 'rider' | 'cones';

interface Hazard {
  actor: Actor;
  kind: HazardKind;
  active: boolean;
  lat: number;
  wz: number;
  speed: number;
  halfLen: number;
  halfW: number;
  crossing: boolean;
  crossed: boolean;
}

interface Leader {
  gap: number;
  speed: number;
  label: string;
  ref: Vehicle | Hazard | null;
  isStatic: boolean;
}

interface Maneuver {
  kind: 'overtake' | 'evade' | 'takeover';
  phase: 'signal' | 'out' | 'pass' | 'signal-in' | 'in' | 'drift' | 'recover';
  t: number;
  dir: -1 | 1;
  fromLat: number;
  toLat: number;
  driftLat: number;
  target: Vehicle | Hazard | null;
  targetLabel: string;
}

function makeGlowTexture(inner: string, mid: string): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 128;
  const ctx = cv.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 1, 64, 64, 64);
  g.addColorStop(0, inner);
  g.addColorStop(0.3, mid);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeAsphaltTextures(lanes: number): { map: THREE.CanvasTexture; rough: THREE.CanvasTexture } {
  const w = 512;
  const h = 512;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d')!;
  const rcv = document.createElement('canvas');
  rcv.width = w;
  rcv.height = h;
  const rctx = rcv.getContext('2d')!;

  ctx.fillStyle = '#30343b';
  ctx.fillRect(0, 0, w, h);
  rctx.fillStyle = '#b4b4b4';
  rctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 9000; i++) {
    const v = 36 + Math.floor(Math.random() * 30);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  }
  // Patched asphalt repairs
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = 'rgba(20,22,26,0.35)';
    ctx.fillRect(Math.random() * w, Math.random() * h, 40 + Math.random() * 90, 30 + Math.random() * 60);
  }
  // Glossy puddles in the roughness map
  for (let i = 0; i < 36; i++) {
    const px = Math.random() * w;
    const py = Math.random() * h;
    const r = 25 + Math.random() * 80;
    const g = rctx.createRadialGradient(px, py, 2, px, py, r);
    g.addColorStop(0, 'rgba(25,25,25,0.85)');
    g.addColorStop(1, 'rgba(180,180,180,0)');
    rctx.fillStyle = g;
    rctx.fillRect(px - r, py - r, r * 2, r * 2);
  }

  const laneCount = Math.max(2, lanes);
  const lanePx = w / laneCount;
  ctx.fillStyle = 'rgba(14,16,20,0.32)';
  for (let l = 0; l < laneCount; l++) {
    const cx = (l + 0.5) * lanePx;
    ctx.fillRect(cx - lanePx * 0.3, 0, lanePx * 0.15, h);
    ctx.fillRect(cx + lanePx * 0.15, 0, lanePx * 0.15, h);
  }

  ctx.fillStyle = '#f1f4f8';
  ctx.fillRect(8, 0, 8, h);
  ctx.fillRect(w - 16, 0, 8, h);

  ctx.fillStyle = '#f7c41f';
  if (laneCount >= 4) {
    ctx.fillRect(w * 0.5 - 8, 0, 5, h);
    ctx.fillRect(w * 0.5 + 3, 0, 5, h);
  } else {
    ctx.fillRect(w * 0.5 - 3, 30, 6, 200);
    ctx.fillRect(w * 0.5 - 3, 286, 6, 200);
  }

  ctx.fillStyle = '#eef2f7';
  if (laneCount >= 4) {
    for (let l = 1; l < laneCount; l++) {
      if (l === laneCount / 2) continue;
      const x = Math.round(l * lanePx) - 3;
      ctx.fillRect(x, 24, 6, 190);
      ctx.fillRect(x, 280, 6, 190);
    }
  }

  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, 16);
  map.anisotropy = 8;

  const rough = new THREE.CanvasTexture(rcv);
  rough.wrapS = THREE.RepeatWrapping;
  rough.wrapT = THREE.RepeatWrapping;
  rough.repeat.set(1, 16);
  return { map, rough };
}

function makeSpeedSignTexture(value: number): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(128, 128, 124, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#d7191f';
  ctx.lineWidth = 30;
  ctx.beginPath();
  ctx.arc(128, 128, 104, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#111111';
  ctx.font = `bold ${value >= 100 ? 92 : 118}px Helvetica, Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(value), 128, 136);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const SKY_VERT = `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SKY_FRAG = `
uniform vec3 topColor;
uniform vec3 horizonColor;
uniform vec3 groundColor;
uniform vec3 sunDir;
uniform vec3 sunColor;
uniform float sunStrength;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 c = h > 0.0
    ? mix(horizonColor, topColor, pow(clamp(h * 1.7, 0.0, 1.0), 0.55))
    : mix(horizonColor, groundColor, clamp(-h * 5.0, 0.0, 1.0));
  float sd = max(dot(d, normalize(sunDir)), 0.0);
  c += sunColor * (pow(sd, 900.0) * 6.0 + pow(sd, 12.0) * 0.35) * sunStrength;
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// ---------------------------------------------------------------------------
// Simulator
// ---------------------------------------------------------------------------

export class SyntheticFogSimulator {
  public readonly canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer | null = null;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly fog = new THREE.FogExp2(0xc8d0d8, 0.02);
  private pmrem: THREE.PMREMGenerator | null = null;
  private envTarget: THREE.WebGLRenderTarget | null = null;

  private config: SimulatorConfig;
  private speedLimitKmh = 60;
  private indicatorSettings: IndicatorSettings = { mode: 'auto', signalSeconds: 1.8 };

  private lastTick = performance.now();
  private simTime = 0;
  private simDist = 0;

  // Ego state
  private egoLat = LANE_W * 0.5;
  private egoSpeed = 18;
  private homeIdx = 0;
  private maneuver: Maneuver | null = null;
  private aebActive = false;
  private lastAebEventAt = -99;
  private lastAvoidEventAt = -99;
  private cameraRoll = 0;
  private cameraPitch = 0;
  private stats: DriveStats = { overtakes: 0, prevented: 0 };
  private events: SimEvent[] = [];

  // Scene objects
  private skyMat!: THREE.ShaderMaterial;
  private skyDome!: THREE.Mesh;
  private envScene = new THREE.Scene();
  private envSkyMat!: THREE.ShaderMaterial;
  private sunDir = new THREE.Vector3(-0.55, 0.16, -0.82).normalize();
  private hemi!: THREE.HemisphereLight;
  private sun!: THREE.DirectionalLight;
  private headL!: THREE.SpotLight;
  private headR!: THREE.SpotLight;
  private headTargetL = new THREE.Object3D();
  private headTargetR = new THREE.Object3D();

  private readonly segs = 80;
  private readonly zNear = 10;
  private readonly zFar = -230;
  private readonly groundCols: number[] = [];
  private roadGeo!: THREE.BufferGeometry;
  private roadMat!: THREE.MeshStandardMaterial;
  private roadTex: THREE.CanvasTexture | null = null;
  private roadRough: THREE.CanvasTexture | null = null;
  private builtLanes = 0;
  private groundGeo!: THREE.BufferGeometry;
  private railLGeo!: THREE.BufferGeometry;
  private railRGeo!: THREE.BufferGeometry;
  private railMesh: THREE.Mesh[] = [];
  private posts: THREE.Group[] = [];
  private trees: { group: THREE.Group; canopy: THREE.Mesh[]; side: number }[] = [];
  private canopyMats: THREE.MeshStandardMaterial[] = [];
  private lamps: { group: THREE.Group; light: THREE.PointLight | null; cone: THREE.Mesh }[] = [];
  private gantries: THREE.Group[] = [];
  private signs: { group: THREE.Group; face: THREE.Mesh }[] = [];
  private signTexValue = -1;
  private sunSprite!: THREE.Sprite;

  private vehicles: Vehicle[] = [];
  private oncomingLights: THREE.PointLight[] = [];
  private hazards: Hazard[] = [];

  private precip!: THREE.Points;
  private precipMat!: THREE.PointsMaterial;

  private glowRed!: THREE.CanvasTexture;
  private glowWhite!: THREE.CanvasTexture;
  private glowAmber!: THREE.CanvasTexture;

  private carBodyGeo!: THREE.ExtrudeGeometry;
  private carGlassGeo!: THREE.ExtrudeGeometry;
  private wheelGeo!: THREE.CylinderGeometry;
  private rimGeo!: THREE.CylinderGeometry;

  constructor(width = 1280, height = 720, initialScenario: SyntheticSceneMode = 'valley-mist') {
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;
    this.config = createSimulatorConfig(initialScenario);
    this.camera = new THREE.PerspectiveCamera(58, width / height, 0.25, 300);
    this.scene.fog = this.fog;

    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: true,
        alpha: false,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      });
      this.renderer.setSize(width, height, false);
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.05;
      this.pmrem = new THREE.PMREMGenerator(this.renderer);
      this.buildScene();
      this.applyScenario(initialScenario);
    } catch {
      this.renderer = null;
    }
  }

  // -------------------------------------------------------------------------
  // Scene construction
  // -------------------------------------------------------------------------

  private buildScene(): void {
    this.glowRed = makeGlowTexture('rgba(255,70,50,1)', 'rgba(255,30,20,0.42)');
    this.glowWhite = makeGlowTexture('rgba(235,246,255,1)', 'rgba(185,220,255,0.45)');
    this.glowAmber = makeGlowTexture('rgba(255,200,95,1)', 'rgba(255,150,30,0.42)');

    // Sky dome (+ a smaller copy for environment reflections)
    const skyUniforms = () => ({
      topColor: { value: new THREE.Color() },
      horizonColor: { value: new THREE.Color() },
      groundColor: { value: new THREE.Color() },
      sunDir: { value: this.sunDir.clone() },
      sunColor: { value: new THREE.Color(1.0, 0.82, 0.6) },
      sunStrength: { value: 1 },
    });
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: skyUniforms(),
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(260, 32, 16), this.skyMat);
    this.skyDome.renderOrder = -10;
    this.skyDome.frustumCulled = false;
    this.scene.add(this.skyDome);

    this.envSkyMat = new THREE.ShaderMaterial({
      uniforms: skyUniforms(),
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
    });
    this.envScene.add(new THREE.Mesh(new THREE.SphereGeometry(40, 24, 12), this.envSkyMat));

    this.sunSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: makeGlowTexture('rgba(255,244,214,1)', 'rgba(255,196,120,0.35)'),
        transparent: true,
        depthWrite: false,
        fog: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.sunSprite.scale.set(70, 70, 1);
    this.scene.add(this.sunSprite);

    // Lights
    this.hemi = new THREE.HemisphereLight(0xbcd6ff, 0x3d4a2a, 0.9);
    this.sun = new THREE.DirectionalLight(0xffd6a6, 1.4);
    this.sun.position.copy(this.sunDir).multiplyScalar(100).setY(60);
    this.scene.add(this.hemi, this.sun);

    this.headL = new THREE.SpotLight(0xeef5ff, 40, 80, Math.PI / 4.6, 0.6, 1.3);
    this.headR = new THREE.SpotLight(0xeef5ff, 40, 80, Math.PI / 4.6, 0.6, 1.3);
    this.headL.target = this.headTargetL;
    this.headR.target = this.headTargetR;
    this.scene.add(this.headL, this.headR, this.headTargetL, this.headTargetR);

    // Ground (rolling vertex-coloured hills), road ribbon, steel guardrail ribbons
    this.groundGeo = this.makeGrid(15, true);
    const groundMesh = new THREE.Mesh(
      this.groundGeo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 })
    );
    groundMesh.frustumCulled = false;
    this.scene.add(groundMesh);

    this.roadGeo = this.makeGrid(2, false);
    this.roadMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0.05 });
    const roadMesh = new THREE.Mesh(this.roadGeo, this.roadMat);
    roadMesh.frustumCulled = false;
    roadMesh.renderOrder = 1;
    this.scene.add(roadMesh);

    const railMat = new THREE.MeshStandardMaterial({
      color: 0xb7c0ca,
      roughness: 0.32,
      metalness: 0.85,
      side: THREE.DoubleSide,
    });
    this.railLGeo = this.makeGrid(2, false);
    this.railRGeo = this.makeGrid(2, false);
    for (const g of [this.railLGeo, this.railRGeo]) {
      const m = new THREE.Mesh(g, railMat);
      m.frustumCulled = false;
      this.scene.add(m);
      this.railMesh.push(m);
    }

    // Guardrail posts with amber/white reflectors
    const postGeo = new THREE.BoxGeometry(0.12, 0.9, 0.12);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x6c7480, metalness: 0.6, roughness: 0.45 });
    const refMatW = new THREE.MeshBasicMaterial({ color: 0xfff6dc });
    const refMatA = new THREE.MeshBasicMaterial({ color: 0xffb02e });
    const refGeo = new THREE.BoxGeometry(0.15, 0.16, 0.15);
    for (let i = 0; i < 28; i++) {
      const g = new THREE.Group();
      const p = new THREE.Mesh(postGeo, postMat);
      p.position.y = 0.45;
      const r = new THREE.Mesh(refGeo, i % 2 === 0 ? refMatA : refMatW);
      r.position.y = 0.78;
      g.add(p, r);
      this.scene.add(g);
      this.posts.push(g);
    }

    // Forest: pines + colourful broadleaf (autumn palette)
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a3423, roughness: 0.95 });
    const pineMats = [0x1f5a30, 0x2b6b39, 0x174a29].map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, flatShading: true })
    );
    const leafColors = [0xe0802b, 0xeab83a, 0xc4422d, 0x5ea53e, 0x8fbf3c, 0xd9622a];
    const leafMats = leafColors.map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, flatShading: true })
    );
    this.canopyMats = [...pineMats, ...leafMats];
    const pineGeo1 = new THREE.ConeGeometry(2.2, 4.4, 7);
    const pineGeo2 = new THREE.ConeGeometry(1.6, 3.6, 7);
    const pineGeo3 = new THREE.ConeGeometry(1.0, 2.8, 7);
    const leafGeo = new THREE.IcosahedronGeometry(2.4, 0);
    const trunkGeo = new THREE.CylinderGeometry(0.2, 0.32, 2.6, 6);
    for (let i = 0; i < 44; i++) {
      const g = new THREE.Group();
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.y = 1.3;
      g.add(trunk);
      const canopy: THREE.Mesh[] = [];
      if (i % 3 === 0) {
        const mat = leafMats[i % leafMats.length];
        const a = new THREE.Mesh(leafGeo, mat);
        a.position.set(0, 4.2, 0);
        const b = new THREE.Mesh(leafGeo, mat);
        b.position.set(0.9, 5.4, 0.3);
        b.scale.setScalar(0.72);
        canopy.push(a, b);
      } else {
        const mat = pineMats[i % pineMats.length];
        const c1 = new THREE.Mesh(pineGeo1, mat);
        c1.position.y = 3.6;
        const c2 = new THREE.Mesh(pineGeo2, mat);
        c2.position.y = 5.7;
        const c3 = new THREE.Mesh(pineGeo3, mat);
        c3.position.y = 7.5;
        canopy.push(c1, c2, c3);
      }
      g.add(...canopy);
      const s = 0.75 + hash(i) * 0.65;
      g.scale.setScalar(s);
      g.rotation.y = hash(i + 7) * Math.PI;
      this.scene.add(g);
      this.trees.push({ group: g, canopy, side: i % 2 === 0 ? -1 : 1 });
    }

    // Sodium streetlamps with volumetric cones
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x4d5560, metalness: 0.7, roughness: 0.4 });
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffd38a });
    for (let i = 0; i < 10; i++) {
      const g = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 8.4, 8), poleMat);
      pole.position.y = 4.2;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.1, 0.1), poleMat);
      arm.position.set(1.05, 8.3, 0);
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.26), bulbMat);
      bulb.position.set(2.1, 8.2, 0);
      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.glowAmber,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      halo.position.set(2.1, 8.1, 0);
      halo.scale.set(5, 5, 1);
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(3.6, 8, 14, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0xffb35a,
          transparent: true,
          opacity: 0.12,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
        })
      );
      cone.position.set(2.1, 4.1, 0);
      g.add(pole, arm, bulb, halo, cone);
      let light: THREE.PointLight | null = null;
      if (i < 4) {
        light = new THREE.PointLight(0xffb454, 30, 36, 1.5);
        light.position.set(2.1, 7.6, 0);
        g.add(light);
      }
      this.scene.add(g);
      this.lamps.push({ group: g, light, cone });
    }

    // Emerald highway gantries
    const trussMat = new THREE.MeshStandardMaterial({ color: 0x5e6772, metalness: 0.6, roughness: 0.45 });
    const signMat = new THREE.MeshStandardMaterial({ color: 0x0b6b3a, roughness: 0.4 });
    const textMat = new THREE.MeshBasicMaterial({ color: 0xf2f6fa });
    for (let i = 0; i < 2; i++) {
      const g = new THREE.Group();
      const pl = new THREE.Mesh(new THREE.BoxGeometry(0.55, 6.6, 0.55), trussMat);
      pl.position.set(-9, 3.3, 0);
      const pr = pl.clone();
      pr.position.x = 9;
      const span = new THREE.Mesh(new THREE.BoxGeometry(18.6, 0.6, 0.5), trussMat);
      span.position.y = 6.3;
      const board = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.9, 0.16), signMat);
      board.position.set(3.4, 6.35, 0.34);
      const t1 = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.24, 0.04), textMat);
      t1.position.set(3.4, 6.72, 0.44);
      const t2 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.2, 0.04), textMat);
      t2.position.set(3.0, 6.08, 0.44);
      const arrow = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.7, 0.04), textMat);
      arrow.position.set(5.6, 6.35, 0.44);
      g.add(pl, pr, span, board, t1, t2, arrow);
      this.scene.add(g);
      this.gantries.push(g);
    }

    // Speed limit signs (vision targets)
    const signPostMat = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, metalness: 0.6, roughness: 0.4 });
    for (let i = 0; i < 3; i++) {
      const g = new THREE.Group();
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 8), signPostMat);
      post.position.y = 1.3;
      const face = new THREE.Mesh(
        new THREE.CircleGeometry(0.48, 40),
        new THREE.MeshBasicMaterial({ color: 0xffffff })
      );
      face.position.set(0, 2.75, 0.03);
      const back = new THREE.Mesh(new THREE.CircleGeometry(0.48, 40), signPostMat);
      back.position.set(0, 2.75, 0.02);
      back.rotation.y = Math.PI;
      g.add(post, face, back);
      this.scene.add(g);
      this.signs.push({ group: g, face });
    }

    // Shared car geometry: extruded side profile gives a real sedan silhouette
    const prof = new THREE.Shape();
    prof.moveTo(0, 0.3);
    prof.lineTo(0, 0.8);
    prof.lineTo(0.22, 0.94);
    prof.lineTo(1.0, 1.0);
    prof.lineTo(1.55, 1.42);
    prof.lineTo(2.9, 1.44);
    prof.lineTo(3.5, 1.0);
    prof.lineTo(4.35, 0.88);
    prof.lineTo(4.58, 0.62);
    prof.lineTo(4.58, 0.3);
    prof.lineTo(0, 0.3);
    this.carBodyGeo = new THREE.ExtrudeGeometry(prof, {
      depth: 1.7,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.07,
      bevelSegments: 3,
    });
    this.carBodyGeo.rotateY(Math.PI / 2);
    this.carBodyGeo.translate(-0.85, 0, 2.29);

    const glass = new THREE.Shape();
    glass.moveTo(1.08, 1.02);
    glass.lineTo(1.6, 1.38);
    glass.lineTo(2.86, 1.39);
    glass.lineTo(3.42, 1.02);
    glass.lineTo(1.08, 1.02);
    this.carGlassGeo = new THREE.ExtrudeGeometry(glass, { depth: 1.84, bevelEnabled: false });
    this.carGlassGeo.rotateY(Math.PI / 2);
    this.carGlassGeo.translate(-0.92, 0, 2.29);

    this.wheelGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.26, 18);
    this.wheelGeo.rotateZ(Math.PI / 2);
    this.rimGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.28, 12);
    this.rimGeo.rotateZ(Math.PI / 2);

    // Traffic pools
    const paints = [0xd62828, 0x1f6feb, 0xf2f2f2, 0xf4c430, 0xf77f00, 0x16a3a3, 0x1d2026, 0xa9b0b8, 0x7b2cbf, 0x2e8b57];
    const trailers = [0xf4f4f4, 0x2a9d8f, 0xe76f51, 0x264653];
    for (let i = 0; i < 9; i++) {
      const isTruck = i % 4 === 0;
      const actor = isTruck
        ? this.makeTruck(trailers[i % trailers.length])
        : this.makeCar(paints[i % paints.length], false);
      this.scene.add(actor.group);
      this.vehicles.push({
        actor,
        kind: isTruck ? 'truck' : 'car',
        dir: 1,
        enabled: false,
        lat: 0,
        wz: 0,
        speed: 0,
        factor: 0.8,
        halfLen: isTruck ? 6.2 : 2.35,
        halfW: isTruck ? 1.28 : 0.95,
        blink: null,
        lastLaneChange: -99,
        lc: null,
      });
    }
    for (let i = 0; i < 4; i++) {
      const actor = this.makeCar(paints[(i * 3 + 2) % paints.length], true);
      this.scene.add(actor.group);
      const light = new THREE.PointLight(0xdcefff, 0, 46, 1.5);
      light.position.set(0, 1.0, -2.8);
      actor.group.add(light);
      this.oncomingLights.push(light);
      this.vehicles.push({
        actor,
        kind: 'car',
        dir: -1,
        enabled: false,
        lat: 0,
        wz: 0,
        speed: 0,
        factor: 1,
        halfLen: 2.35,
        halfW: 0.95,
        blink: null,
        lastLaneChange: -99,
        lc: null,
      });
    }

    // Hazards
    const mkHazard = (kind: HazardKind, actor: Actor, halfLen: number, halfW: number): Hazard => {
      this.scene.add(actor.group);
      return { actor, kind, active: false, lat: 0, wz: 0, speed: 0, halfLen, halfW, crossing: false, crossed: false };
    };
    this.hazards = [
      mkHazard('stalled', this.makeCar(0xc9ced6, false), 2.35, 0.95),
      mkHazard('ped', this.makePedestrian(), 0.3, 0.3),
      mkHazard('rider', this.makeRider(), 1.0, 0.45),
      mkHazard('cones', this.makeCones(), 6.5, 0.4),
    ];

    // Rain / snow
    const count = 900;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 34;
      pos[i * 3 + 1] = Math.random() * 14;
      pos[i * 3 + 2] = -Math.random() * 70;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.precipMat = new THREE.PointsMaterial({ color: 0xeef4fc, size: 0.14, transparent: true, opacity: 0.6, depthWrite: false });
    this.precip = new THREE.Points(pGeo, this.precipMat);
    this.precip.frustumCulled = false;
    this.scene.add(this.precip);
  }

  /** Builds an (segs+1) × cols vertex grid ribbon along the road. */
  private makeGrid(cols: number, withColor: boolean): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    const rows = this.segs + 1;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(rows * cols * 3), 3));
    if (withColor) {
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(rows * cols * 3), 3));
    }
    const uvs = new Float32Array(rows * cols * 2);
    const idx: number[] = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        uvs[(r * cols + c) * 2] = cols > 1 ? c / (cols - 1) : 0;
        uvs[(r * cols + c) * 2 + 1] = r / this.segs;
        if (r < this.segs && c < cols - 1) {
          const a = r * cols + c;
          const b = a + 1;
          const d = a + cols;
          const e = d + 1;
          idx.push(a, d, b, b, d, e);
        }
      }
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    g.setIndex(idx);
    return g;
  }

  private makeLamp(group: THREE.Group, tex: THREE.CanvasTexture, x: number, y: number, z: number, s: number): THREE.Sprite {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    sp.position.set(x, y, z);
    sp.scale.set(s, s, 1);
    group.add(sp);
    return sp;
  }

  private makeCar(paint: number, oncoming: boolean): Actor {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      this.carBodyGeo,
      new THREE.MeshPhysicalMaterial({ color: paint, metalness: 0.55, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.06 })
    );
    const glass = new THREE.Mesh(
      this.carGlassGeo,
      new THREE.MeshPhysicalMaterial({ color: 0x0c1118, metalness: 0.9, roughness: 0.05 })
    );
    g.add(body, glass);
    const tyre = new THREE.MeshStandardMaterial({ color: 0x121315, roughness: 0.9 });
    const rim = new THREE.MeshStandardMaterial({ color: 0xc9d0d8, metalness: 0.9, roughness: 0.25 });
    for (const [x, z] of [[-0.88, -1.45], [0.88, -1.45], [-0.88, 1.4], [0.88, 1.4]]) {
      const w = new THREE.Mesh(this.wheelGeo, tyre);
      w.position.set(x, 0.35, z);
      const r = new THREE.Mesh(this.rimGeo, rim);
      r.position.set(x, 0.35, z);
      g.add(w, r);
    }
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.13, 0.03), new THREE.MeshBasicMaterial({ color: 0xf2f2e8 }));
    plate.position.set(0, 0.5, 2.39);
    g.add(plate);

    // Full-width LED taillight bar
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2a1e });
    for (const x of [-0.62, 0.62]) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.05), tailMat);
      t.position.set(x, 0.82, 2.38);
      g.add(t);
      this.makeLamp(g, this.glowRed, x, 0.82, 2.46, 1.4);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.04, 0.05), tailMat);
    bar.position.set(0, 0.84, 2.38);
    g.add(bar);

    // Amber indicators (rear corners + mirrors)
    const blinkL: THREE.Object3D[] = [];
    const blinkR: THREE.Object3D[] = [];
    const ambMat = new THREE.MeshBasicMaterial({ color: 0xffa31a });
    for (const side of [-1, 1]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.06), ambMat);
      b.position.set(side * 0.86, 0.82, 2.38);
      const sp = this.makeLamp(g, this.glowAmber, side * 0.88, 0.82, 2.48, 1.5);
      const f = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.06), ambMat);
      f.position.set(side * 0.84, 0.66, -2.36);
      g.add(b, f);
      const list = side < 0 ? blinkL : blinkR;
      list.push(b, sp, f);
      b.visible = false;
      sp.visible = false;
      f.visible = false;
    }

    if (oncoming) {
      g.rotation.y = Math.PI;
      const hlMat = new THREE.MeshBasicMaterial({ color: 0xeaf6ff });
      for (const x of [-0.64, 0.64]) {
        const h = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.13, 0.06), hlMat);
        h.position.set(x, 0.7, -2.36);
        g.add(h);
        this.makeLamp(g, this.glowWhite, x, 0.7, -2.5, 3.4);
      }
    }
    return { group: g, blinkL, blinkR };
  }

  private makeTruck(trailerColor: number): Actor {
    const g = new THREE.Group();
    const trailer = new THREE.Mesh(
      new THREE.BoxGeometry(2.55, 2.95, 9.4),
      new THREE.MeshStandardMaterial({ color: trailerColor, roughness: 0.5, metalness: 0.15 })
    );
    trailer.position.set(0, 2.3, 0.4);
    const band = new THREE.Mesh(
      new THREE.BoxGeometry(2.58, 0.5, 9.42),
      new THREE.MeshStandardMaterial({ color: 0x1b1e24, roughness: 0.6 })
    );
    band.position.set(0, 1.25, 0.4);
    const cab = new THREE.Mesh(
      new THREE.BoxGeometry(2.45, 2.6, 2.4),
      new THREE.MeshPhysicalMaterial({ color: 0xc1121f, metalness: 0.5, roughness: 0.3, clearcoat: 1 })
    );
    cab.position.set(0, 1.75, -5.6);
    const ws = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.9, 0.05), new THREE.MeshPhysicalMaterial({ color: 0x0c1118, metalness: 0.9, roughness: 0.05 }));
    ws.position.set(0, 2.4, -6.82);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.1, 0.05), new THREE.MeshBasicMaterial({ color: 0xffe066 }));
    stripe.position.set(0, 0.95, 5.12);
    g.add(trailer, band, cab, ws, stripe);
    const tyre = new THREE.MeshStandardMaterial({ color: 0x121315, roughness: 0.9 });
    const big = new THREE.CylinderGeometry(0.5, 0.5, 0.38, 16);
    big.rotateZ(Math.PI / 2);
    for (const [x, z] of [[-1.12, 3.8], [1.12, 3.8], [-1.12, 2.6], [1.12, 2.6], [-1.12, -5.4], [1.12, -5.4]]) {
      const w = new THREE.Mesh(big, tyre);
      w.position.set(x, 0.5, z);
      g.add(w);
    }
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2a1e });
    for (const x of [-0.95, 0.95]) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.05), tailMat);
      t.position.set(x, 1.05, 5.12);
      g.add(t);
      this.makeLamp(g, this.glowRed, x, 1.05, 5.2, 1.7);
    }
    const blinkL: THREE.Object3D[] = [];
    const blinkR: THREE.Object3D[] = [];
    const ambMat = new THREE.MeshBasicMaterial({ color: 0xffa31a });
    for (const side of [-1, 1]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.06), ambMat);
      b.position.set(side * 1.18, 1.05, 5.12);
      const sp = this.makeLamp(g, this.glowAmber, side * 1.2, 1.05, 5.22, 1.8);
      g.add(b);
      b.visible = false;
      sp.visible = false;
      (side < 0 ? blinkL : blinkR).push(b, sp);
    }
    return { group: g, blinkL, blinkR };
  }

  private makeRider(): Actor {
    const g = new THREE.Group();
    const bike = new THREE.MeshStandardMaterial({ color: 0x23272f, metalness: 0.6, roughness: 0.35 });
    const jacket = new THREE.MeshStandardMaterial({ color: 0xd8e021, roughness: 0.7 });
    const helmet = new THREE.MeshPhysicalMaterial({ color: 0xe63946, metalness: 0.3, roughness: 0.2, clearcoat: 1 });
    const wheel = new THREE.CylinderGeometry(0.33, 0.33, 0.14, 16);
    wheel.rotateZ(Math.PI / 2);
    const w1 = new THREE.Mesh(wheel, bike);
    w1.position.set(0, 0.33, 0.7);
    const w2 = new THREE.Mesh(wheel, bike);
    w2.position.set(0, 0.33, -0.7);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.5, 1.5), bike);
    frame.position.y = 0.72;
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.7, 0.38), jacket);
    torso.position.set(0, 1.28, 0.1);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 12), helmet);
    head.position.set(0, 1.78, 0.08);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.06), new THREE.MeshBasicMaterial({ color: 0xff2a1e }));
    tl.position.set(0, 0.82, 0.82);
    g.add(w1, w2, frame, torso, head, tl);
    this.makeLamp(g, this.glowRed, 0, 0.82, 0.9, 1.3);
    return { group: g, blinkL: [], blinkR: [] };
  }

  private makePedestrian(): Actor {
    const g = new THREE.Group();
    const coat = new THREE.MeshStandardMaterial({ color: 0x2f5fa8, roughness: 0.85 });
    const pants = new THREE.MeshStandardMaterial({ color: 0x1b1f26, roughness: 0.9 });
    const skin = new THREE.MeshStandardMaterial({ color: 0xb98a6b, roughness: 0.7 });
    const bag = new THREE.MeshStandardMaterial({ color: 0xe76f51, roughness: 0.8 });
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.72, 0.28), coat);
    torso.position.y = 1.16;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), skin);
    head.position.y = 1.7;
    const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 0.18), bag);
    backpack.position.set(0, 1.2, 0.22);
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.8, 0.18), pants);
    legL.geometry.translate(0, -0.4, 0);
    legL.position.set(-0.12, 0.8, 0);
    const legR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.8, 0.18), pants);
    legR.geometry.translate(0, -0.4, 0);
    legR.position.set(0.12, 0.8, 0);
    g.add(torso, head, backpack, legL, legR);
    return { group: g, blinkL: [], blinkR: [], legL, legR };
  }

  private makeCones(): Actor {
    const g = new THREE.Group();
    const cone = new THREE.MeshStandardMaterial({ color: 0xff5a14, roughness: 0.5 });
    const band = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (let i = 0; i < 5; i++) {
      const c = new THREE.Group();
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.85, 12), cone);
      body.position.y = 0.42;
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.16, 12), band);
      b.position.y = 0.5;
      c.add(body, b);
      c.position.set(-i * 0.32, 0, -i * 3.2 + 6);
      g.add(c);
    }
    return { group: g, blinkL: [], blinkR: [] };
  }

  // -------------------------------------------------------------------------
  // Scenario / config
  // -------------------------------------------------------------------------

  private rebuildRoadTextures(): void {
    if (this.builtLanes === this.config.lanes && this.roadTex) return;
    this.builtLanes = this.config.lanes;
    this.roadTex?.dispose();
    this.roadRough?.dispose();
    const { map, rough } = makeAsphaltTextures(this.config.lanes);
    this.roadTex = map;
    this.roadRough = rough;
    this.roadMat.map = map;
    this.roadMat.roughnessMap = rough;
    this.roadMat.needsUpdate = true;
  }

  private applyAtmosphere(): void {
    if (!this.renderer) return;
    const c = this.config;
    const d = c.daylight;
    const f = c.fogDensity;
    const lerpHex = (a: number, b: number, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), clamp(t, 0, 1));

    const fogGray = new THREE.Color().setRGB(
      0.06 + c.airlightLevel * 0.82,
      0.07 + c.airlightLevel * 0.85,
      0.1 + c.airlightLevel * 0.88,
      THREE.SRGBColorSpace
    );
    const horizon = lerpHex(0x2b1d33, 0xf6d1a2, d).lerp(fogGray, clamp(f * 0.95, 0, 0.88));
    const top = lerpHex(0x050a1e, 0x2f6fc6, d).lerp(horizon, clamp(f * 0.7, 0, 0.8));
    const ground = horizon.clone().multiplyScalar(0.55);

    for (const mat of [this.skyMat, this.envSkyMat]) {
      mat.uniforms.topColor.value.copy(top);
      mat.uniforms.horizonColor.value.copy(horizon);
      mat.uniforms.groundColor.value.copy(ground);
      mat.uniforms.sunStrength.value = d * (1 - f * 0.75);
    }

    this.fog.color.copy(horizon);
    this.fog.density = 1.55 / visibilityForFog(f);

    this.hemi.color.copy(lerpHex(0x26324d, 0xc7dcff, d));
    this.hemi.groundColor.copy(lerpHex(0x161a12, 0x4f5c34, d));
    this.hemi.intensity = 0.35 + d * 1.0;
    this.sun.intensity = 0.1 + d * 1.9 * (1 - f * 0.5);
    (this.sunSprite.material as THREE.SpriteMaterial).opacity = d * (1 - f * 0.85);

    this.roadMat.roughness = clamp(0.75 - c.wetAsphalt * 0.55, 0.15, 0.85);
    this.roadMat.envMapIntensity = 0.5 + c.wetAsphalt * 0.9;

    const snow = c.precipType === 2 ? c.precipIntensity : 0;
    this.canopyMats.forEach((m, i) => {
      const base = new THREE.Color(m.userData.base ?? m.color.getHex());
      if (m.userData.base === undefined) m.userData.base = m.color.getHex();
      m.color.copy(base).lerp(new THREE.Color(0xeef3f8), snow * (i < 3 ? 0.45 : 0.35));
    });

    // Environment reflections from the sky
    if (this.pmrem) {
      this.envTarget?.dispose();
      this.envTarget = this.pmrem.fromScene(this.envScene, 0, 0.1, 100);
      this.scene.environment = this.envTarget.texture;
    }

    if (this.signTexValue !== this.speedLimitKmh) {
      this.signTexValue = this.speedLimitKmh;
      const tex = makeSpeedSignTexture(this.speedLimitKmh);
      for (const s of this.signs) {
        const m = s.face.material as THREE.MeshBasicMaterial;
        m.map?.dispose();
        m.map = tex;
        m.needsUpdate = true;
      }
    }
  }

  private sameDirLanes(): number[] {
    const n = this.config.lanes <= 2 ? 1 : Math.floor(this.config.lanes / 2);
    return Array.from({ length: n }, (_, k) => (k + 0.5) * LANE_W);
  }

  private oncomingLanes(): number[] {
    return this.sameDirLanes().map((x) => -x);
  }

  private homeLat(): number {
    return this.sameDirLanes()[this.homeIdx];
  }

  public getConfig(): SimulatorConfig {
    return { ...this.config };
  }

  public getSpeedLimitKmh(): number {
    return this.speedLimitKmh;
  }

  public setIndicatorSettings(s: Partial<IndicatorSettings>): void {
    this.indicatorSettings = { ...this.indicatorSettings, ...s };
  }

  public applyScenario(scenario: SyntheticSceneMode): SimulatorConfig {
    const paused = this.config.paused;
    this.config = createSimulatorConfig(scenario);
    this.config.paused = paused;
    const preset = SIMULATOR_PRESETS.find((p) => p.id === scenario) ?? SIMULATOR_PRESETS[0];
    this.speedLimitKmh = preset.speedLimitKmh;

    const lanes = this.sameDirLanes();
    this.homeIdx = lanes.length >= 3 ? 1 : lanes.length - 1;
    this.egoLat = this.homeLat();
    this.egoSpeed = this.config.speedKmh / 3.6;
    this.maneuver = null;
    this.aebActive = false;
    this.events = [];
    this.stats = { overtakes: 0, prevented: 0 };

    if (this.renderer) {
      this.rebuildRoadTextures();
      this.applyAtmosphere();
      this.resetTraffic();
    }
    return this.getConfig();
  }

  public updateConfig(patch: Partial<SimulatorConfig>): SimulatorConfig {
    this.config = { ...this.config, ...patch };
    if (this.renderer && (patch.fogDensity !== undefined || patch.daylight !== undefined || patch.streetlamps !== undefined)) {
      this.applyAtmosphere();
    }
    return this.getConfig();
  }

  // -------------------------------------------------------------------------
  // Traffic
  // -------------------------------------------------------------------------

  private laneFree(lat: number, wzMin: number, wzMax: number, self: Vehicle | null, includeEgo = true): boolean {
    for (const v of this.vehicles) {
      if (!v.enabled || v === self) continue;
      if (Math.abs(v.lat - lat) < 1.9 && v.wz + v.halfLen > wzMin && v.wz - v.halfLen < wzMax) return false;
    }
    if (includeEgo && self && Math.abs(this.egoLat - lat) < 1.9 && this.simDist > wzMin && this.simDist < wzMax) {
      return false;
    }
    return true;
  }

  private laneFactor(lat: number): number {
    const lanes = this.sameDirLanes();
    const isRightmost = Math.abs(lat - lanes[lanes.length - 1]) < 0.5;
    if (lanes.length === 1) return 0.62 + Math.random() * 0.16;
    return isRightmost ? 0.68 + Math.random() * 0.16 : 1.06 + Math.random() * 0.16;
  }

  private spawnSameDir(v: Vehicle, wzBase: number, behind: boolean): boolean {
    const lanes = this.sameDirLanes();
    for (let attempt = 0; attempt < 6; attempt++) {
      let lat: number;
      if (behind) {
        const passLanes = lanes.slice(0, lanes.length - 1);
        if (passLanes.length === 0) return false;
        lat = passLanes[Math.floor(Math.random() * passLanes.length)];
      } else {
        const r = Math.random();
        lat = lanes.length === 1 ? lanes[0] : r < 0.6 ? lanes[lanes.length - 1] : lanes[Math.floor(Math.random() * (lanes.length - 1))];
      }
      const wz = wzBase + (behind ? -attempt * 12 : attempt * 26);
      if (this.laneFree(lat, wz - 22, wz + 22, v, true)) {
        v.lat = lat;
        v.wz = wz;
        v.factor = this.laneFactor(lat);
        v.speed = (this.config.speedKmh / 3.6) * v.factor;
        v.blink = null;
        v.lc = null;
        v.lastLaneChange = this.simTime;
        return true;
      }
    }
    return false;
  }

  private spawnOncoming(v: Vehicle, wzBase: number): void {
    const lanes = this.oncomingLanes();
    const lat = lanes[lanes.length === 1 ? 0 : Math.random() < 0.65 ? lanes.length - 1 : 0];
    let wz = wzBase;
    for (const o of this.vehicles) {
      if (o.enabled && o.dir === -1 && o !== v && Math.abs(o.lat - lat) < 1 && Math.abs(o.wz - wz) < 60) wz = o.wz + 90;
    }
    v.lat = lat;
    v.wz = wz;
    v.speed = 20 + Math.random() * 6;
  }

  private resetTraffic(): void {
    const c = this.config;
    const sameCount = c.lanes <= 2 ? Math.round(c.leadTraffic) : Math.min(9, 1 + Math.round(c.leadTraffic) * 2);
    let n = 0;
    for (const v of this.vehicles) {
      if (v.dir !== 1) continue;
      v.enabled = n < sameCount;
      if (v.enabled) {
        v.enabled = this.spawnSameDir(v, this.simDist + 28 + n * 34 + Math.random() * 14, false);
      }
      v.actor.group.visible = v.enabled;
      n++;
    }
    let k = 0;
    for (const v of this.vehicles) {
      if (v.dir !== -1) continue;
      v.enabled = k < Math.round(c.oncomingTraffic);
      if (v.enabled) this.spawnOncoming(v, this.simDist + 60 + k * 140 + Math.random() * 60);
      v.actor.group.visible = v.enabled;
      k++;
    }

    const kindByType: Record<number, HazardKind | null> = { 0: null, 1: 'stalled', 2: 'ped', 3: 'cones', 4: 'rider' };
    const want = kindByType[c.hazardType] ?? null;
    for (const h of this.hazards) {
      h.active = h.kind === want;
      h.actor.group.visible = h.active;
      if (h.active) this.spawnHazard(h, this.simDist + (h.kind === 'rider' ? 60 : 130));
    }
  }

  private spawnHazard(h: Hazard, wz: number): void {
    const home = this.homeLat();
    const half = this.sameDirLanes().length * LANE_W;
    h.wz = wz;
    h.crossing = false;
    h.crossed = false;
    if (h.kind === 'stalled') {
      h.lat = home + 0.85;
      h.speed = 0;
    } else if (h.kind === 'cones') {
      h.lat = home + 0.55;
      h.speed = 0;
    } else if (h.kind === 'rider') {
      h.lat = home + 0.55;
      h.speed = 6.4;
    } else {
      h.lat = half + 2.4;
      h.speed = 0;
    }
  }

  /** Nearest object ahead in the corridor of a vehicle at (wz, lat). */
  private findLeader(wz: number, lat: number, halfW: number, self: Vehicle | null, halfLen: number): Leader | null {
    let best: Leader | null = null;
    const consider = (otherWz: number, otherLat: number, otherHalfW: number, otherHalfLen: number, speed: number, label: string, ref: Vehicle | Hazard | null, isStatic: boolean) => {
      if (otherWz <= wz) return;
      if (Math.abs(otherLat - lat) > halfW + otherHalfW + 0.1) return;
      const gap = otherWz - wz - otherHalfLen - halfLen;
      if (gap > 120) return;
      if (!best || gap < best.gap) best = { gap, speed, label, ref, isStatic };
    };
    for (const v of this.vehicles) {
      if (!v.enabled || v.dir !== 1 || v === self) continue;
      consider(v.wz, v.lat, v.halfW, v.halfLen, v.speed, v.kind === 'truck' ? 'Truck' : 'Car', v, false);
    }
    if (self) consider(this.simDist, this.egoLat, 0.95, 2.3, this.egoSpeed, 'Car', null, false);
    for (const h of this.hazards) {
      if (!h.active) continue;
      const label = h.kind === 'stalled' ? 'Stalled car' : h.kind === 'cones' ? 'Road works' : h.kind === 'rider' ? 'Two-wheeler' : 'Pedestrian';
      const effHalfW = h.kind === 'ped' && h.crossing ? 3.2 : h.halfW;
      consider(h.wz, h.lat, effHalfW, h.halfLen, h.speed, label, h, h.kind === 'stalled' || h.kind === 'cones');
    }
    return best;
  }

  private updateTraffic(dt: number): void {
    const setMs = this.config.speedKmh / 3.6;
    const lanes = this.sameDirLanes();

    for (const v of this.vehicles) {
      if (!v.enabled) continue;
      if (v.dir === -1) {
        v.wz -= v.speed * dt;
        if (v.wz - this.simDist < -40) this.spawnOncoming(v, this.simDist + SPAWN_AHEAD_MIN + Math.random() * 260);
        continue;
      }

      // AI lane change progress (signal first, then move)
      if (v.lc) {
        v.lc.t += dt;
        if (v.lc.phase === 'signal' && v.lc.t >= 1.6) {
          v.lc.phase = 'move';
          v.lc.t = 0;
        } else if (v.lc.phase === 'move') {
          const k = v.lc.t / 2.4;
          v.lat = v.lc.from + (v.lc.to - v.lc.from) * ss(k);
          if (k >= 1) {
            v.lat = v.lc.to;
            v.lc = null;
            v.blink = null;
            v.lastLaneChange = this.simTime;
          }
        }
      }

      const desired = setMs * v.factor;
      const lead = this.findLeader(v.wz, v.lat, v.halfW, v, v.halfLen);
      let target = desired;
      if (lead) {
        const dg = 8 + v.speed * 1.3;
        target = Math.min(desired, Math.max(0, lead.speed + (lead.gap - dg) * 0.45));
      }
      const a = clamp((target - v.speed) * 1.1, -7, 2.4);
      v.speed = Math.max(0, v.speed + a * dt);
      v.wz += v.speed * dt;

      // AI overtaking on multi-lane roads: signal, change lanes, pass, signal, return
      if (lanes.length > 1 && !v.lc && this.simTime - v.lastLaneChange > 5 && this.config.aiOvertaking >= 0.5) {
        let idx = 0;
        for (let i = 1; i < lanes.length; i++) if (Math.abs(lanes[i] - v.lat) < Math.abs(lanes[idx] - v.lat)) idx = i;
        if (lead && lead.gap < 34 && lead.speed < desired - 1.5 && idx > 0) {
          const to = lanes[idx - 1];
          if (this.laneFree(to, v.wz - 24, v.wz + 26, v)) {
            v.lc = { phase: 'signal', t: 0, from: v.lat, to };
            v.blink = 'left';
          }
        } else if (idx < lanes.length - 1 && this.simTime - v.lastLaneChange > 7) {
          const to = lanes[idx + 1];
          if (this.laneFree(to, v.wz - 16, v.wz + 34, v)) {
            v.lc = { phase: 'signal', t: 0, from: v.lat, to };
            v.blink = 'right';
          }
        }
      }

      // Continuous stream: recycle only when out of sight
      const dz = v.wz - this.simDist;
      if (dz < -45) {
        if (!this.spawnSameDir(v, this.simDist + SPAWN_AHEAD_MIN + Math.random() * (SPAWN_AHEAD_MAX - SPAWN_AHEAD_MIN), false)) {
          v.wz = this.simDist + SPAWN_AHEAD_MAX + 40;
        }
      } else if (dz > SPAWN_AHEAD_MAX + 60) {
        if (!this.spawnSameDir(v, this.simDist - 70 - Math.random() * 30, true)) {
          this.spawnSameDir(v, this.simDist + SPAWN_AHEAD_MIN, false);
        }
      }
    }

    // Hazards
    const half = lanes.length * LANE_W;
    for (const h of this.hazards) {
      if (!h.active) continue;
      const dz = h.wz - this.simDist;
      if (h.kind === 'rider') {
        h.wz += h.speed * dt;
      } else if (h.kind === 'ped') {
        if (!h.crossing && !h.crossed && dz < 48 && dz > 6) h.crossing = true;
        if (h.crossing) {
          h.lat -= 1.75 * dt;
          if (h.lat < -(half + 2.4)) {
            h.crossing = false;
            h.crossed = true;
          }
        }
      }
      if (dz < -30) this.spawnHazard(h, this.simDist + 260 + Math.random() * 140);
    }
  }

  // -------------------------------------------------------------------------
  // Ego Autopilot
  // -------------------------------------------------------------------------

  private pushEvent(e: SimEvent): void {
    this.events.push(e);
    if (this.events.length > 12) this.events.shift();
  }

  public consumeEvents(): SimEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  public getStats(): DriveStats {
    return { ...this.stats };
  }

  private nearestOncoming(lat: number): { dz: number; speed: number } | null {
    let best: { dz: number; speed: number } | null = null;
    for (const v of this.vehicles) {
      if (!v.enabled || v.dir !== -1 || Math.abs(v.lat - lat) > 2.2) continue;
      const dz = v.wz - this.simDist;
      if (dz < -3) continue;
      if (!best || dz < best.dz) best = { dz, speed: v.speed };
    }
    return best;
  }

  private evaluate(dir: -1 | 1, forEvade = false): OvertakeHint & { to: number | null } {
    const lanes = this.sameDirLanes();
    const idx = this.homeIdx;
    let to: number | null = null;
    if (dir < 0) to = idx - 1 >= 0 ? lanes[idx - 1] : this.config.lanes <= 2 ? -LANE_W * 0.5 : null;
    else to = idx + 1 < lanes.length ? lanes[idx + 1] : null;

    if (to === null) {
      return { to, available: false, safe: false, reason: dir < 0 ? 'No passing over centre line' : 'No lane on the right' };
    }
    const vis = visibilityForFog(this.config.fogDensity);
    const side = dir < 0 ? 'left' : 'right';
    if (to < 0) {
      if (!forEvade && vis < 70) return { to, available: true, safe: false, reason: `Fog too thick · ${vis} m visibility` };
      if (!forEvade && this.config.curvature > 0.55) return { to, available: true, safe: false, reason: 'Blind curve ahead' };
      const onc = this.nearestOncoming(to);
      if (onc) {
        const ttm = onc.dz / Math.max(1, this.egoSpeed + onc.speed);
        if (ttm < (forEvade ? 6 : 9.5)) return { to, available: true, safe: false, reason: `Oncoming vehicle · ${Math.round(onc.dz)} m` };
      }
    } else {
      if (!forEvade && vis < 40) return { to, available: true, safe: false, reason: `Fog too thick · ${vis} m visibility` };
      for (const v of this.vehicles) {
        if (!v.enabled || v.dir !== 1 || Math.abs(v.lat - to) > 1.8) continue;
        const dz = v.wz - this.simDist;
        if (dz > -18 && dz < 26) return { to, available: true, safe: false, reason: `Vehicle in ${side} lane` };
        if (dz > -65 && dz <= -18 && v.speed > this.egoSpeed + 2) {
          return { to, available: true, safe: false, reason: 'Fast car approaching from behind' };
        }
      }
    }
    return { to, available: true, safe: true, reason: `Clear to overtake ${side}` };
  }

  public getOvertakeHints(): OvertakeHints {
    const busy = this.maneuver !== null;
    const label = this.phaseLabel();
    const mk = (dir: -1 | 1): OvertakeHint => {
      if (busy) return { available: true, safe: false, reason: label };
      const e = this.evaluate(dir);
      return { available: e.available, safe: e.safe, reason: e.reason };
    };
    return {
      left: mk(-1),
      right: mk(1),
      phase: this.getPhase(),
      takeoverActive: this.maneuver?.kind === 'takeover',
      aebActive: this.aebActive,
    };
  }

  private getPhase(): ManeuverPhase {
    const m = this.maneuver;
    if (!m) return 'cruising';
    if (m.kind === 'takeover') return 'autopilot-takeover';
    if (m.kind === 'evade' && (m.phase === 'out' || m.phase === 'pass')) return 'avoiding';
    if (m.phase === 'signal') return 'signalling';
    if (m.phase === 'out') return 'pulling-out';
    if (m.phase === 'pass') return 'passing';
    return 'merging-back';
  }

  private phaseLabel(): string {
    switch (this.getPhase()) {
      case 'signalling':
        return 'Signalling…';
      case 'pulling-out':
        return 'Changing lanes';
      case 'passing':
        return `Passing ${this.maneuver?.targetLabel.toLowerCase() ?? 'vehicle'}`;
      case 'merging-back':
        return 'Returning to lane';
      case 'autopilot-takeover':
        return 'Autopilot intervening';
      case 'avoiding':
        return 'Avoiding obstacle';
      default:
        return 'Cruising';
    }
  }

  public toggleOvertake(dirIn: 'left' | 'right' = 'left'): { mode: 'started' | 'aborted' | 'autopilot-takeover' | 'busy'; reason: string } {
    const dir: -1 | 1 = dirIn === 'left' ? -1 : 1;
    const m = this.maneuver;
    if (m) {
      if (m.kind === 'takeover') return { mode: 'busy', reason: 'Autopilot intervening' };
      if (m.phase === 'signal') {
        this.maneuver = null;
        this.pushEvent({ type: 'aborted', title: 'Overtake cancelled', sub: 'Indicator off' });
        return { mode: 'aborted', reason: 'Overtake cancelled' };
      }
      if (m.phase === 'out' || m.phase === 'pass') {
        m.toLat = this.egoLat;
        m.phase = 'signal-in';
        m.t = 0;
        return { mode: 'aborted', reason: 'Returning to lane' };
      }
      return { mode: 'busy', reason: this.phaseLabel() };
    }

    const ev = this.evaluate(dir);
    if (!ev.safe) {
      const to = ev.to ?? this.egoLat + dir * LANE_W;
      this.maneuver = {
        kind: 'takeover',
        phase: 'drift',
        t: 0,
        dir,
        fromLat: this.homeLat(),
        toLat: to,
        driftLat: this.egoLat,
        target: null,
        targetLabel: '',
      };
      this.stats.prevented++;
      this.pushEvent({ type: 'takeover', title: 'AUTOPILOT TAKEOVER', sub: `${ev.reason} · Steering back & braking` });
      return { mode: 'autopilot-takeover', reason: ev.reason };
    }

    const lead = this.findLeader(this.simDist, this.homeLat(), 0.95, null, 2.3);
    this.maneuver = {
      kind: 'overtake',
      phase: 'signal',
      t: 0,
      dir,
      fromLat: this.homeLat(),
      toLat: ev.to as number,
      driftLat: this.egoLat,
      target: lead && lead.gap < 95 ? lead.ref : null,
      targetLabel: lead && lead.gap < 95 ? lead.label : 'Vehicle',
    };
    this.pushEvent({ type: 'overtake-start', title: 'Overtake', sub: `Signalling ${dirIn}` });
    return { mode: 'started', reason: `Overtaking ${dirIn}` };
  }

  public isOvertaking(): boolean {
    return this.maneuver !== null && this.maneuver.kind !== 'takeover';
  }

  public isTakeoverActive(): boolean {
    return this.maneuver?.kind === 'takeover';
  }

  public getEffectiveSpeedKmh(): number {
    return this.config.paused ? 0 : Math.round(this.egoSpeed * 3.6);
  }

  public getIndicator(): IndicatorState {
    const m = this.maneuver;
    let dir: IndicatorDir = null;
    if (m && m.kind !== 'takeover' && this.indicatorSettings.mode === 'auto') {
      const out = m.dir < 0 ? 'left' : 'right';
      const back = m.dir < 0 ? 'right' : 'left';
      if (m.phase === 'signal' || m.phase === 'out') dir = out;
      else if (m.phase === 'signal-in' || m.phase === 'in') dir = back;
    }
    const flip = Math.floor(this.simTime / BLINK_HALF_PERIOD);
    return { dir, on: dir !== null && flip % 2 === 0, flip: dir ? flip : -1 };
  }

  private updateEgo(dt: number): void {
    const setMs = this.config.speedKmh / 3.6;
    const sig = this.indicatorSettings.mode === 'auto' ? this.indicatorSettings.signalSeconds : 0;
    const m = this.maneuver;
    const home = this.homeLat();

    if (m) {
      m.t += dt;
      if (m.kind === 'takeover') {
        if (m.phase === 'drift') {
          this.egoLat = m.driftLat + (m.toLat - m.driftLat) * 0.3 * ss(m.t / 0.55);
          if (m.t >= 0.55) {
            m.phase = 'recover';
            m.t = 0;
            m.driftLat = this.egoLat;
          }
        } else {
          this.egoLat = m.driftLat + (m.fromLat - m.driftLat) * ss(m.t / 1.4);
          if (m.t >= 1.6) this.maneuver = null;
        }
      } else {
        if (m.phase === 'signal') {
          this.egoLat += (m.fromLat - this.egoLat) * Math.min(1, dt * 3);
          if (m.t >= sig) {
            m.phase = 'out';
            m.t = 0;
          }
        } else if (m.phase === 'out') {
          this.egoLat = m.fromLat + (m.toLat - m.fromLat) * ss(m.t / 2.2);
          if (m.t >= 2.2) {
            m.phase = 'pass';
            m.t = 0;
          }
        } else if (m.phase === 'pass') {
          this.egoLat = m.toLat;
          const t = m.target;
          const passed = !t || ('active' in t && !t.active) || ('enabled' in t && !t.enabled) || t.wz - this.simDist < -(t.halfLen + 7);
          const homeClear = this.laneFree(m.fromLat, this.simDist - 12, this.simDist + 18, null, false);
          if (m.toLat < 0) {
            const onc = this.nearestOncoming(m.toLat);
            if (onc && onc.dz / Math.max(1, this.egoSpeed + onc.speed) < 4 && homeClear) {
              m.phase = 'signal-in';
              m.t = 0;
              this.stats.prevented++;
              this.pushEvent({ type: 'takeover', title: 'AUTOPILOT TAKEOVER', sub: 'Oncoming vehicle · Returning to lane' });
            }
          }
          if (m.phase === 'pass' && ((passed && m.t > 1.0) || m.t > 16) && homeClear) {
            m.phase = 'signal-in';
            m.t = 0;
          }
        } else if (m.phase === 'signal-in') {
          if (m.t >= Math.min(sig, 1.2)) {
            m.phase = 'in';
            m.t = 0;
            m.driftLat = this.egoLat;
          }
        } else if (m.phase === 'in') {
          this.egoLat = m.driftLat + (m.fromLat - m.driftLat) * ss(m.t / 2.2);
          if (m.t >= 2.2) {
            this.egoLat = m.fromLat;
            if (m.kind === 'overtake') {
              this.stats.overtakes++;
              this.pushEvent({ type: 'overtake-complete', title: 'OVERTAKE COMPLETE', sub: `Passed ${m.targetLabel.toLowerCase()} safely` });
            } else {
              this.pushEvent({ type: 'overtake-complete', title: 'OBSTACLE CLEARED', sub: `${m.targetLabel} passed safely` });
            }
            this.maneuver = null;
          }
        }
      }
    } else {
      this.egoLat += (home - this.egoLat) * Math.min(1, dt * 2);
    }

    // Longitudinal control: adaptive cruise + emergency braking
    let vSet = setMs;
    const cur = this.maneuver;
    if (cur?.kind === 'overtake' && (cur.phase === 'out' || cur.phase === 'pass')) vSet = setMs + 5.5;
    if (cur?.kind === 'evade') vSet = Math.min(setMs, 10);
    const lead = this.findLeader(this.simDist, this.egoLat, 0.95, null, 2.3);
    let target = vSet;
    if (lead) {
      const dg = 6 + this.egoSpeed * 1.5;
      target = Math.min(vSet, Math.max(0, lead.speed + (lead.gap - dg) * 0.35));
    }
    let a = clamp((target - this.egoSpeed) * 1.2, -4.5, 2.2);
    let aeb = false;
    if (lead) {
      const closing = this.egoSpeed - lead.speed;
      const stopThreshold = (closing * closing) / 13 + 5.5;
      if (closing > 0.4 && (lead.gap < stopThreshold || lead.gap < 14)) {
        const neededDecel = (closing * closing) / Math.max(0.8, 2 * (lead.gap - 2.2));
        a = -Math.max(10.5, Math.min(24, neededDecel));
        aeb = true;
      }
    }
    if (cur?.kind === 'takeover') a = Math.min(a, -3.2);
    this.egoSpeed = Math.max(0, this.egoSpeed + a * dt);
    if (aeb && lead && lead.gap < 2.6 && this.egoSpeed > lead.speed) {
      this.egoSpeed = Math.max(0, lead.speed);
    }

    if (aeb && !this.aebActive && this.simTime - this.lastAebEventAt > 3 && lead) {
      this.lastAebEventAt = this.simTime;
      this.stats.prevented++;
      this.pushEvent({ type: 'aeb', title: 'COLLISION PREVENTED', sub: `Emergency braking · ${lead.label} ahead` });
    }
    this.aebActive = aeb;

    // Autopilot obstacle avoidance around stationary hazards
    if (!this.maneuver && lead && lead.isStatic && lead.gap < 70 && lead.gap > 6) {
      const ev = this.evaluate(-1, true);
      if (ev.safe && ev.to !== null) {
        this.maneuver = {
          kind: 'evade',
          phase: 'signal',
          t: 0,
          dir: -1,
          fromLat: home,
          toLat: ev.to,
          driftLat: this.egoLat,
          target: lead.ref,
          targetLabel: lead.label,
        };
        if (this.simTime - this.lastAvoidEventAt > 4) {
          this.lastAvoidEventAt = this.simTime;
          this.stats.prevented++;
          this.pushEvent({ type: 'avoid', title: 'OBSTACLE AHEAD', sub: `${lead.label} · Autopilot steering around` });
        }
      }
    }

    // Camera feel: roll into lane changes, pitch under braking/acceleration
    const latVel = (this.egoLat - (this.lastEgoLat ?? this.egoLat)) / Math.max(0.008, dt);
    this.lastEgoLat = this.egoLat;
    const curveRoll = this.config.curvature * Math.cos(this.simDist * 0.015) * 0.012;
    this.cameraRoll += (clamp(-latVel * 0.012, -0.05, 0.05) + curveRoll - this.cameraRoll) * Math.min(1, dt * 4);
    this.cameraPitch += (clamp(-a * 0.004, -0.03, 0.03) - this.cameraPitch) * Math.min(1, dt * 3);
  }

  private lastEgoLat: number | null = null;

  // -------------------------------------------------------------------------
  // Frame
  // -------------------------------------------------------------------------

  private roadCenterX(wz: number): number {
    return this.config.curvature * (Math.sin(wz * 0.015) * 12.5 + Math.cos(wz * 0.006) * 16);
  }

  private roadElevY(wz: number): number {
    return this.config.hills * (Math.sin(wz * 0.012) * 1.7 + Math.cos(wz * 0.007) * 1.0);
  }

  private hillHeight(wz: number, off: number, halfRoad: number): number {
    const a = Math.abs(off) - (halfRoad + 5);
    if (a <= 0) return -0.06;
    const ramp = Math.min(1, a / 18);
    const n = Math.sin(wz * 0.021 + off * 0.043) * 0.5 + Math.sin(wz * 0.0071 - off * 0.019 + 1.3) * 0.5;
    return -0.06 + ramp * (2 + (n * 0.5 + 0.5) * 10) * (0.4 + this.config.hills);
  }

  public step(now = performance.now()): void {
    const dt = Math.min(0.06, Math.max(0, (now - this.lastTick) * 0.001));
    this.lastTick = now;
    if (!this.config.paused) {
      this.simTime += dt;
      this.updateTraffic(dt);
      this.updateEgo(dt);
      this.simDist += this.egoSpeed * dt;
    }
    if (this.renderer) this.renderScene(dt);
  }

  private renderScene(dt: number): void {
    const renderer = this.renderer!;
    const c = this.config;
    const lanes = this.sameDirLanes();
    const halfRoad = lanes.length * LANE_W;
    const camBaseX = this.roadCenterX(this.simDist) + this.egoLat;
    const camSlopeX = this.roadCenterX(this.simDist + 1) - this.roadCenterX(this.simDist);
    const camBaseY = this.roadElevY(this.simDist);
    const camSlopeY = this.roadElevY(this.simDist + 1) - this.roadElevY(this.simDist);
    const relX = (wz: number, lat: number) => this.roadCenterX(wz) - camBaseX - camSlopeX * (wz - this.simDist) + lat;
    const relY = (wz: number, h: number) => this.roadElevY(wz) - camBaseY - camSlopeY * (wz - this.simDist) + h;
    const yawAt = (wz: number) => -Math.atan(this.roadCenterX(wz + 1) - this.roadCenterX(wz) - camSlopeX);
    const blinkOn = Math.floor(this.simTime / BLINK_HALF_PERIOD) % 2 === 0;

    // Camera
    const bob = Math.sin(this.simTime * 10.5) * 0.01 * Math.min(1, this.egoSpeed / 10);
    this.camera.position.set(0, c.cameraHeight + bob, 0);
    this.camera.rotation.set(this.cameraPitch - 0.02, 0, this.cameraRoll);
    this.camera.fov = 58 / c.cameraFov;
    this.camera.updateProjectionMatrix();
    this.skyDome.position.copy(this.camera.position);
    this.sunSprite.position.copy(this.sunDir).multiplyScalar(230).add(this.camera.position);

    // Headlights
    const hl = c.headlightBeam * (70 - c.daylight * 50);
    this.headL.intensity = hl;
    this.headR.intensity = hl;
    this.headL.position.set(-0.75, 0.8, -0.6);
    this.headR.position.set(0.75, 0.8, -0.6);
    this.headTargetL.position.set(relX(this.simDist + 30, this.egoLat - 0.7), relY(this.simDist + 30, 0), -30);
    this.headTargetR.position.set(relX(this.simDist + 30, this.egoLat + 0.7), relY(this.simDist + 30, 0), -30);

    // Road texture scrolls with world distance (positive offset = world-fixed)
    const tileLen = (this.zNear - this.zFar) / 16;
    if (this.roadTex && this.roadRough) {
      this.roadTex.offset.y = (this.simDist / tileLen) % 1;
      this.roadRough.offset.y = this.roadTex.offset.y;
    }

    // Ribbons
    if (this.groundCols.length === 0 || this.groundCols[8] !== halfRoad + 2.2) {
      const h = halfRoad;
      this.groundCols.length = 0;
      this.groundCols.push(-140, -85, -52, -32, -20, -(h + 5), -(h + 2.2), 0, h + 2.2, h + 5, 20, 32, 52, 85, 140);
    }
    const gPos = this.groundGeo.attributes.position as THREE.BufferAttribute;
    const gCol = this.groundGeo.attributes.color as THREE.BufferAttribute;
    const rPos = this.roadGeo.attributes.position as THREE.BufferAttribute;
    const lPos = this.railLGeo.attributes.position as THREE.BufferAttribute;
    const rrPos = this.railRGeo.attributes.position as THREE.BufferAttribute;
    const snow = c.precipType === 2 ? c.precipIntensity : 0;
    const grassA = new THREE.Color(0x356b28);
    const grassB = new THREE.Color(0x6fa83a);
    const dry = new THREE.Color(0xa69a4a);
    const dirt = new THREE.Color(0x6e6252);
    const snowC = new THREE.Color(0xe8eef4);
    const tmp = new THREE.Color();
    const railX = halfRoad + 1.05;

    for (let i = 0; i <= this.segs; i++) {
      const t = i / this.segs;
      const z = this.zNear + (this.zFar - this.zNear) * Math.pow(t, 1.35);
      const wz = this.simDist - z;
      const cx = relX(wz, 0);
      const cy = relY(wz, 0);
      rPos.setXYZ(i * 2, cx - halfRoad, cy, z);
      rPos.setXYZ(i * 2 + 1, cx + halfRoad, cy, z);
      lPos.setXYZ(i * 2, cx - railX, cy + 0.46, z);
      lPos.setXYZ(i * 2 + 1, cx - railX, cy + 0.78, z);
      rrPos.setXYZ(i * 2, cx + railX, cy + 0.46, z);
      rrPos.setXYZ(i * 2 + 1, cx + railX, cy + 0.78, z);
      for (let k = 0; k < this.groundCols.length; k++) {
        const off = this.groundCols[k];
        const idx = i * this.groundCols.length + k;
        gPos.setXYZ(idx, cx + off, cy + this.hillHeight(wz, off, halfRoad), z);
        if (Math.abs(off) <= halfRoad + 2.3) {
          tmp.copy(dirt);
        } else {
          const n1 = Math.sin(wz * 0.05 + off * 0.11) * 0.5 + 0.5;
          const n2 = Math.sin(wz * 0.013 - off * 0.07 + 2.1) * 0.5 + 0.5;
          tmp.copy(grassA).lerp(grassB, n1).lerp(dry, n2 * 0.45);
        }
        tmp.lerp(snowC, snow * 0.85);
        gCol.setXYZ(idx, tmp.r, tmp.g, tmp.b);
      }
    }
    // Road texture v follows the non-linear row spacing so dashes stay world-fixed
    const rUv = this.roadGeo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i <= this.segs; i++) {
      const t = i / this.segs;
      const v = (this.zNear - (this.zNear + (this.zFar - this.zNear) * Math.pow(t, 1.35))) / (this.zNear - this.zFar);
      rUv.setY(i * 2, v);
      rUv.setY(i * 2 + 1, v);
    }
    rUv.needsUpdate = true;
    for (const a of [gPos, gCol, rPos, lPos, rrPos]) a.needsUpdate = true;
    this.groundGeo.computeVertexNormals();
    this.roadGeo.computeVertexNormals();
    for (const m of this.railMesh) m.visible = c.roadFurniture > 0.5;

    // Posts
    const postSp = 14;
    const basePost = Math.floor(this.simDist / postSp);
    for (let i = 0; i < this.posts.length / 2; i++) {
      const wz = (basePost + i - 1) * postSp;
      const z = -(wz - this.simDist);
      this.posts[i * 2].position.set(relX(wz, -(halfRoad + 1.12)), relY(wz, 0), z);
      this.posts[i * 2 + 1].position.set(relX(wz, halfRoad + 1.12), relY(wz, 0), z);
      this.posts[i * 2].visible = c.roadFurniture > 0.5;
      this.posts[i * 2 + 1].visible = c.roadFurniture > 0.5;
    }

    // Trees (stable per-index jitter so they never jump)
    const treeSp = 9.5;
    const baseTree = Math.floor(this.simDist / treeSp);
    for (let i = 0; i < this.trees.length; i++) {
      const idx = baseTree + i - 2;
      const wz = idx * treeSp;
      const tr = this.trees[((idx % this.trees.length) + this.trees.length) % this.trees.length];
      const side = hash(idx * 3.1) < 0.5 ? -1 : 1;
      const off = side * (halfRoad + 6.5 + hash(idx * 7.7) * 22);
      tr.group.position.set(relX(wz, off), relY(wz, 0) + this.hillHeight(wz, off, halfRoad) + 0.06 - 0.25, -(wz - this.simDist));
    }

    // Streetlamps
    const lampSp = 42;
    const baseLamp = Math.floor(this.simDist / lampSp);
    const showLamps = c.streetlamps > 0.05;
    for (let i = 0; i < this.lamps.length / 2; i++) {
      const wz = (baseLamp + i) * lampSp;
      const z = -(wz - this.simDist);
      const L = this.lamps[i * 2];
      const R = this.lamps[i * 2 + 1];
      L.group.visible = showLamps;
      R.group.visible = showLamps;
      if (!showLamps) continue;
      L.group.position.set(relX(wz, -(halfRoad + 1.5)), relY(wz, 0), z);
      R.group.position.set(relX(wz, halfRoad + 1.5), relY(wz, 0), z);
      R.group.rotation.y = Math.PI;
      const op = (0.05 + c.fogDensity * 0.15) * c.streetlamps * (1.1 - c.daylight * 0.7);
      (L.cone.material as THREE.MeshBasicMaterial).opacity = op;
      const li = 34 * c.streetlamps * (1.15 - c.daylight * 0.7);
      if (L.light) L.light.intensity = li;
      if (R.light) R.light.intensity = li;
    }

    // Gantries
    const gSp = 140;
    const baseG = Math.floor(this.simDist / gSp);
    this.gantries.forEach((g, i) => {
      g.visible = c.bridges > 0.5;
      if (!g.visible) return;
      const wz = (baseG + i + 1) * gSp;
      g.position.set(relX(wz, 0), relY(wz, 0), -(wz - this.simDist));
      g.rotation.y = yawAt(wz);
    });

    // Speed signs
    const sSp = 330;
    const baseS = Math.floor(this.simDist / sSp);
    this.signs.forEach((s, i) => {
      const wz = (baseS + i) * sSp + 120;
      s.group.position.set(relX(wz, halfRoad + 2.2), relY(wz, 0), -(wz - this.simDist));
      s.group.rotation.y = yawAt(wz) + 0.15;
    });

    // Vehicles
    for (let vi = 0; vi < this.vehicles.length; vi++) {
      const v = this.vehicles[vi];
      v.actor.group.visible = v.enabled;
      if (!v.enabled) continue;
      const dz = v.wz - this.simDist;
      v.actor.group.position.set(relX(v.wz, v.lat), relY(v.wz, 0), -dz);
      const lcYaw = v.lc && v.lc.phase === 'move' ? (v.lc.to - v.lc.from) * -0.025 : 0;
      v.actor.group.rotation.y = yawAt(v.wz) + (v.dir === -1 ? Math.PI : 0) + lcYaw;
      const showL = v.blink === 'left' && blinkOn;
      const showR = v.blink === 'right' && blinkOn;
      v.actor.blinkL.forEach((o) => (o.visible = showL));
      v.actor.blinkR.forEach((o) => (o.visible = showR));
    }
    let oi = 0;
    for (const v of this.vehicles) {
      if (v.dir !== -1) continue;
      this.oncomingLights[oi].intensity = v.enabled ? (1.3 - c.daylight * 0.8) * 46 : 0;
      oi++;
    }

    // Hazards
    for (const h of this.hazards) {
      h.actor.group.visible = h.active;
      if (!h.active) continue;
      const dz = h.wz - this.simDist;
      h.actor.group.position.set(relX(h.wz, h.lat), relY(h.wz, 0), -dz);
      if (h.kind === 'ped') {
        h.actor.group.rotation.y = h.crossing ? Math.PI / 2 : 0;
        const stride = h.crossing ? Math.sin(this.simTime * 8) * 0.45 : 0;
        if (h.actor.legL) h.actor.legL.rotation.x = stride;
        if (h.actor.legR) h.actor.legR.rotation.x = -stride;
      } else {
        h.actor.group.rotation.y = yawAt(h.wz) + (h.kind === 'stalled' ? 0.08 : 0);
      }
      if (h.kind === 'stalled') {
        const on = Math.floor(this.simTime / 0.45) % 2 === 0;
        h.actor.blinkL.forEach((o) => (o.visible = on));
        h.actor.blinkR.forEach((o) => (o.visible = on));
      }
    }

    // Precipitation
    const hasPrecip = c.precipType > 0 && c.precipIntensity > 0.02;
    this.precip.visible = hasPrecip;
    if (hasPrecip) {
      const attr = this.precip.geometry.attributes.position as THREE.BufferAttribute;
      const fall = c.precipType === 1 ? 18 : 4.5;
      const fwd = this.egoSpeed;
      this.precipMat.size = c.precipType === 2 ? 0.22 : 0.1;
      this.precipMat.opacity = 0.3 + c.precipIntensity * 0.5;
      for (let i = 0; i < attr.count; i++) {
        let y = attr.getY(i) - fall * dt;
        let z = attr.getZ(i) + fwd * dt;
        if (y < 0) y += 14;
        if (z > 1) z -= 70;
        attr.setY(i, y);
        attr.setZ(i, z);
      }
      attr.needsUpdate = true;
    }

    renderer.render(this.scene, this.camera);
  }

  // -------------------------------------------------------------------------
  // Perception outputs
  // -------------------------------------------------------------------------

  private egoCorridor(lat: number, halfW: number): boolean {
    return Math.abs(lat - this.egoLat) < halfW + 1.05;
  }

  /** Projects each actor's real THREE.Box3 through the camera → exact detection boxes. */
  public getProjectedTargets(mirrorX = false): DetectedVru[] {
    if (!this.renderer) return [];
    const speedMs = this.egoSpeed;
    const items: { group: THREE.Group; kind: VruKind; lat: number; halfW: number; dz: number; speed: number }[] = [];
    for (const v of this.vehicles) {
      if (!v.enabled || v.dir !== 1) continue;
      items.push({ group: v.actor.group, kind: 'Vehicle', lat: v.lat, halfW: v.halfW, dz: v.wz - this.simDist, speed: v.speed });
    }
    for (const h of this.hazards) {
      if (!h.active) continue;
      const kind: VruKind = h.kind === 'ped' ? 'Pedestrian' : h.kind === 'rider' ? 'Two-Wheeler' : 'Road Hazard';
      items.push({ group: h.actor.group, kind, lat: h.lat, halfW: h.halfW, dz: h.wz - this.simDist, speed: h.speed });
    }

    const out: DetectedVru[] = [];
    const box = new THREE.Box3();
    const p = new THREE.Vector3();
    let id = 1;
    for (const it of items) {
      if (it.dz < 4 || it.dz > 95) continue;
      box.setFromObject(it.group);
      let minX = 1;
      let maxX = 0;
      let minY = 1;
      let maxY = 0;
      for (const x of [box.min.x, box.max.x]) {
        for (const y of [box.min.y, box.max.y]) {
          for (const z of [box.min.z, box.max.z]) {
            p.set(x, y, z).project(this.camera);
            let u = p.x * 0.5 + 0.5;
            if (mirrorX) u = 1 - u;
            const v = 0.5 - p.y * 0.5;
            minX = Math.min(minX, u);
            maxX = Math.max(maxX, u);
            minY = Math.min(minY, v);
            maxY = Math.max(maxY, v);
          }
        }
      }
      const x = Math.max(0, minX);
      const y = Math.max(0, minY);
      const w = Math.min(1, maxX) - x;
      const h = Math.min(1, maxY) - y;
      if (w < 0.012 || h < 0.018 || x > 0.97) continue;
      const closing = speedMs - it.speed;
      const ttcSec = closing > 0.8 ? Number((it.dz / closing).toFixed(1)) : null;
      const inPath = this.egoCorridor(it.lat, it.halfW);
      const isVru = it.kind === 'Pedestrian' || it.kind === 'Two-Wheeler';
      const urgent = inPath && (it.dz < (isVru ? 26 : 18) || (ttcSec !== null && ttcSec < (isVru ? 3 : 2.2)));
      out.push({ id: id++, kind: it.kind, confidence: 1, x, y, w, h, distanceMeters: Math.round(it.dz), ttcSec, urgent });
    }
    out.sort((a, b) => a.distanceMeters - b.distanceMeters);
    return out.slice(0, 6);
  }

  /** Tesla-style top-down scene for the HUD visualization. */
  public getTopDown(): TopDownState {
    const actors: TopDownActor[] = [];
    for (const v of this.vehicles) {
      if (!v.enabled) continue;
      const dz = v.wz - this.simDist;
      if (dz < -14 || dz > 90) continue;
      const blink = v.blink && Math.floor(this.simTime / BLINK_HALF_PERIOD) % 2 === 0 ? v.blink : null;
      actors.push({
        lat: v.lat,
        dz,
        kind: v.dir === -1 ? 'oncoming' : v.kind,
        halfLen: v.halfLen,
        halfW: v.halfW,
        urgent: false,
        blink,
      });
    }
    for (const h of this.hazards) {
      if (!h.active) continue;
      const dz = h.wz - this.simDist;
      if (dz < -14 || dz > 90) continue;
      const kind = h.kind === 'ped' ? 'ped' : h.kind === 'rider' ? 'rider' : 'obstacle';
      const inPath = this.egoCorridor(h.lat, h.halfW);
      actors.push({ lat: h.lat, dz, kind, halfLen: h.halfLen, halfW: h.halfW, urgent: inPath && dz < 30, blink: null });
    }
    const ind = this.getIndicator();
    return {
      lanes: this.config.lanes,
      laneW: LANE_W,
      egoLat: this.egoLat,
      plannedLat: this.plannedLat(),
      actors,
      indicator: ind.dir,
      indicatorOn: ind.on,
      hasOncomingLanes: true,
    };
  }

  private plannedLat(): number {
    const m = this.maneuver;
    if (!m) return this.homeLat();
    if (m.kind === 'takeover') return m.fromLat;
    if (m.phase === 'signal' || m.phase === 'out' || m.phase === 'pass') return m.toLat;
    return m.fromLat;
  }

  /** Curved Autopilot path ribbon projected through the camera. */
  public getProjectedPathPoints(mirrorX = false): ProjectedPathSample[] {
    if (!this.renderer) return [];
    const camBaseX = this.roadCenterX(this.simDist) + this.egoLat;
    const camSlopeX = this.roadCenterX(this.simDist + 1) - this.roadCenterX(this.simDist);
    const camBaseY = this.roadElevY(this.simDist);
    const camSlopeY = this.roadElevY(this.simDist + 1) - this.roadElevY(this.simDist);
    const planned = this.plannedLat();
    const p = new THREE.Vector3();
    const proj = (lat: number, dz: number): [number, number] => {
      const wz = this.simDist + dz;
      p.set(
        this.roadCenterX(wz) - camBaseX - camSlopeX * dz + lat,
        this.roadElevY(wz) - camBaseY - camSlopeY * dz + 0.05,
        -dz
      ).project(this.camera);
      let u = p.x * 0.5 + 0.5;
      if (mirrorX) u = 1 - u;
      return [u, 0.5 - p.y * 0.5];
    };
    const out: ProjectedPathSample[] = [];
    for (let i = 0; i < 12; i++) {
      const dz = 5 + i * 4.6;
      const lat = this.egoLat + (planned - this.egoLat) * ss(dz / 30);
      const [lx, y] = proj(lat - 1.0, dz);
      const [rx] = proj(lat + 1.0, dz);
      const [cx] = proj(lat, dz);
      out.push({ leftX: lx, rightX: rx, centerX: cx, y });
    }
    return out;
  }

  /** Simulated camera-vision read of the next visible speed limit sign. */
  public getSpeedSignSighting(): SpeedSignSighting | null {
    const vis = visibilityForFog(this.config.fogDensity);
    let best: SpeedSignSighting | null = null;
    const base = Math.floor(this.simDist / 330);
    for (let i = 0; i < 3; i++) {
      const wz = (base + i) * 330 + 120;
      const dz = wz - this.simDist;
      if (dz < 6 || dz > Math.min(90, vis * 1.3)) continue;
      if (!best || dz < best.distance) best = { value: this.speedLimitKmh, distance: Math.round(dz) };
    }
    return best;
  }
}
