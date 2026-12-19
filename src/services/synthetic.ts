/**
 * @fileoverview True 3D Three.js real-time highway, overtaking, and volumetric fog simulator.
 * Renders continuous vertex-curved 3D wet asphalt, continuous glitch-free steel W-beam guardrails,
 * sculpted metallic 3D sedans/trucks/two-wheelers/pedestrians, volumetric golden streetlamp cones,
 * emerald highway gantries, 3D pine forests, oncoming xenon headlights, rain/snow particles,
 * real THREE.FogExp2 exponential scattering, interactive overtaking + AI Autopilot Takeover,
 * and exact THREE.Box3 camera projection for zero-false-positive object tracking.
 * @author Kaushik S <https://kaushikieee.dev>
 */

import * as THREE from 'three';
import type { DetectedVru, VruKind } from '../adas/vruDetector';
import type { SimulatorConfig, SyntheticSceneMode } from '../types/pipeline';

export interface SimulatorPreset {
  id: SyntheticSceneMode;
  name: string;
  shortCode: string;
  description: string;
  config: Omit<SimulatorConfig, 'scenario' | 'paused'>;
}

export interface OvertakeStatus {
  phase: 'cruising' | 'pulling-out' | 'passing' | 'merging-back' | 'autopilot-takeover';
  safeToOvertake: boolean;
  takeoverActive: boolean;
  reason: string;
  oncomingDistMeters: number | null;
}

export interface ProjectedPathSample {
  leftX: number;
  rightX: number;
  centerX: number;
  y: number;
}

export const SIMULATOR_PRESETS: ReadonlyArray<SimulatorPreset> = [
  {
    id: 'valley-mist',
    name: 'Rural Fog & Rider',
    shortCode: 'Rural Rider',
    description: 'Two-lane foggy rural road with a two-wheeler rider ahead and oncoming headlights.',
    config: {
      speedKmh: 68,
      fogDensity: 0.72,
      fogPatchiness: 0.85,
      airlightLevel: 0.76,
      daylight: 0.58,
      curvature: 0.42,
      hills: 0.36,
      lanes: 2,
      wetAsphalt: 0.62,
      precipType: 0,
      precipIntensity: 0.0,
      wipers: 0,
      leadTraffic: 1,
      oncomingTraffic: 1,
      streetlamps: 0.35,
      headlightBeam: 0.65,
      roadFurniture: 1,
      hazardType: 4,
      sensorNoise: 0.1,
      cameraFov: 1.0,
      cameraHeight: 1.42,
      lanePosition: 0.0,
      windshieldDrops: 0.0,
      bridges: 0,
      aiOvertaking: 0,
    },
  },
  {
    id: 'interstate-fog',
    name: 'Blind Overtake',
    shortCode: 'Overtake',
    description: 'Foggy highway with a slower freight truck ahead, passing traffic, and oncoming headlights.',
    config: {
      speedKmh: 82,
      fogDensity: 0.62,
      fogPatchiness: 0.68,
      airlightLevel: 0.78,
      daylight: 0.66,
      curvature: 0.24,
      hills: 0.22,
      lanes: 4,
      wetAsphalt: 0.75,
      precipType: 0,
      precipIntensity: 0.0,
      wipers: 0,
      leadTraffic: 2,
      oncomingTraffic: 2,
      streetlamps: 0.78,
      headlightBeam: 0.52,
      roadFurniture: 1,
      hazardType: 0,
      sensorNoise: 0.08,
      cameraFov: 1.0,
      cameraHeight: 1.42,
      lanePosition: 0.0,
      windshieldDrops: 0.0,
      bridges: 1,
      aiOvertaking: 1,
    },
  },
  {
    id: 'midnight-glare',
    name: 'Night Rain & Glare',
    shortCode: 'Night Glare',
    description: 'Rain-slicked midnight highway with blinding oncoming xenon beams and overtaking traffic.',
    config: {
      speedKmh: 88,
      fogDensity: 0.48,
      fogPatchiness: 0.5,
      airlightLevel: 0.2,
      daylight: 0.05,
      curvature: 0.3,
      hills: 0.2,
      lanes: 4,
      wetAsphalt: 0.96,
      precipType: 1,
      precipIntensity: 0.75,
      wipers: 2,
      leadTraffic: 2,
      oncomingTraffic: 3,
      streetlamps: 0.95,
      headlightBeam: 0.85,
      roadFurniture: 1,
      hazardType: 0,
      sensorNoise: 0.14,
      cameraFov: 1.0,
      cameraHeight: 1.38,
      lanePosition: 0.0,
      windshieldDrops: 0.6,
      bridges: 1,
      aiOvertaking: 1,
    },
  },
  {
    id: 'alpine-whiteout',
    name: 'Highway Whiteout',
    shortCode: 'Whiteout',
    description: 'Extreme whiteout snowstorm on winding mountain curves with a stalled car hidden ahead.',
    config: {
      speedKmh: 58,
      fogDensity: 0.86,
      fogPatchiness: 0.84,
      airlightLevel: 0.94,
      daylight: 0.92,
      curvature: 0.74,
      hills: 0.52,
      lanes: 2,
      wetAsphalt: 0.4,
      precipType: 2,
      precipIntensity: 0.82,
      wipers: 1,
      leadTraffic: 1,
      oncomingTraffic: 1,
      streetlamps: 0.2,
      headlightBeam: 0.7,
      roadFurniture: 1,
      hazardType: 1,
      sensorNoise: 0.1,
      cameraFov: 1.04,
      cameraHeight: 1.46,
      lanePosition: 0.0,
      windshieldDrops: 0.2,
      bridges: 0,
      aiOvertaking: 0,
    },
  },
  {
    id: 'hazard-drill',
    name: 'Pedestrian Crossing',
    shortCode: 'Pedestrian',
    description: 'Dense twilight mist with a pedestrian crossing the road ahead.',
    config: {
      speedKmh: 54,
      fogDensity: 0.72,
      fogPatchiness: 0.78,
      airlightLevel: 0.62,
      daylight: 0.44,
      curvature: 0.22,
      hills: 0.16,
      lanes: 2,
      wetAsphalt: 0.64,
      precipType: 1,
      precipIntensity: 0.3,
      wipers: 1,
      leadTraffic: 1,
      oncomingTraffic: 1,
      streetlamps: 0.6,
      headlightBeam: 0.68,
      roadFurniture: 1,
      hazardType: 2,
      sensorNoise: 0.1,
      cameraFov: 1.0,
      cameraHeight: 1.42,
      lanePosition: 0.0,
      windshieldDrops: 0.2,
      bridges: 0,
      aiOvertaking: 0,
    },
  },
];

export function createSimulatorConfig(
  scenario: SyntheticSceneMode = 'valley-mist'
): SimulatorConfig {
  const preset = SIMULATOR_PRESETS.find((p) => p.id === scenario) ?? SIMULATOR_PRESETS[0];
  return {
    scenario: preset.id,
    paused: false,
    ...preset.config,
  };
}

/** Generates a soft radial glow texture for volumetric headlight / taillight / streetlamp sprites. */
function createGlowTexture(innerHex: string, midHex: string): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 128;
  const ctx = cv.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, innerHex);
  g.addColorStop(0.28, midHex);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(cv);
  tex.needsUpdate = true;
  return tex;
}

/** Generates procedural high-resolution asphalt color + wet puddle roughness textures. */
function createAsphaltTextures(lanes: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 512;
  const colCv = document.createElement('canvas');
  colCv.width = w;
  colCv.height = h;
  const ctx = colCv.getContext('2d')!;

  const rghCv = document.createElement('canvas');
  rghCv.width = w;
  rghCv.height = h;
  const rctx = rghCv.getContext('2d')!;

  // Base slate-charcoal tarmac
  ctx.fillStyle = '#252930';
  ctx.fillRect(0, 0, w, h);

  // Roughness base (mid-rough dry, darker = glossy wet puddles)
  rctx.fillStyle = '#9c9c9c';
  rctx.fillRect(0, 0, w, h);

  // Aggregate micro-grain & subtle wet puddle streaks
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const v = 30 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    ctx.fillRect(x, y, 2, 2);
  }
  for (let i = 0; i < 40; i++) {
    const px = Math.random() * w;
    const py = Math.random() * h;
    const rx = 20 + Math.random() * 55;
    const ry = 40 + Math.random() * 110;
    const g = rctx.createRadialGradient(px, py, 2, px, py, Math.max(rx, ry));
    g.addColorStop(0, 'rgba(20,20,20,0.75)');
    g.addColorStop(1, 'rgba(140,140,140,0)');
    rctx.fillStyle = g;
    rctx.fillRect(px - rx, py - ry, rx * 2, ry * 2);
  }

  // Darker tire wear tracks in each lane
  const laneCount = Math.max(2, lanes);
  const lanePx = w / laneCount;
  ctx.fillStyle = 'rgba(10, 12, 16, 0.28)';
  for (let l = 0; l < laneCount; l++) {
    const cx = (l + 0.5) * lanePx;
    ctx.fillRect(cx - lanePx * 0.28, 0, lanePx * 0.16, h);
    ctx.fillRect(cx + lanePx * 0.12, 0, lanePx * 0.16, h);
  }

  // Outer crisp white edge stripes
  ctx.fillStyle = '#edf1f7';
  ctx.fillRect(10, 0, 7, h);
  ctx.fillRect(w - 17, 0, 7, h);

  // Center highway double-yellow (4/6-lane) or dashed yellow (2-lane)
  ctx.fillStyle = '#f5be20';
  if (laneCount >= 4) {
    ctx.fillRect(w * 0.5 - 7, 0, 5, h);
    ctx.fillRect(w * 0.5 + 2, 0, 5, h);
  } else {
    ctx.fillRect(w * 0.5 - 3, 40, 6, 200);
    ctx.fillRect(w * 0.5 - 3, 300, 6, 170);
  }

  // White dashed lane separators for multi-lane highways
  ctx.fillStyle = '#e8edf4';
  if (laneCount >= 4) {
    for (let l = 1; l < laneCount; l++) {
      if (l === laneCount / 2) continue;
      const x = Math.round(l * lanePx) - 3;
      ctx.fillRect(x, 30, 5, 180);
      ctx.fillRect(x, 286, 5, 180);
    }
  }

  const map = new THREE.CanvasTexture(colCv);
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, 16);
  map.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(rghCv);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(1, 16);

  return { map, roughnessMap };
}

interface TrackedActor {
  group: THREE.Group;
  kind: VruKind;
  active: boolean;
  blinkerMesh?: THREE.Mesh;
  legL?: THREE.Mesh;
  legR?: THREE.Mesh;
}

/**
 * True Three.js 3D volumetric roadway & ADAS overtaking simulator.
 */
export class SyntheticFogSimulator {
  public readonly canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private fog: THREE.FogExp2;

  private config: SimulatorConfig;
  private lastTick = performance.now();
  private simTime = 0;
  private simDist = 0;

  // Interactive ego overtaking & AI Autopilot Takeover state
  private overtakeTimer = -1;
  private readonly overtakeDuration = 6.2;
  private takeoverTimer = -1;
  private readonly takeoverDuration = 3.2;
  private takeoverStartShift = 0;
  private takeoverReason = '';
  private overtakeShift = 0;
  private cameraRoll = 0;
  private accelPitch = 0;

  // Dynamic 3D scene references
  private hemiLight!: THREE.HemisphereLight;
  private dirLight!: THREE.DirectionalLight;
  private egoHeadlightL!: THREE.SpotLight;
  private egoHeadlightR!: THREE.SpotLight;
  private egoTargetL = new THREE.Object3D();
  private egoTargetR = new THREE.Object3D();

  private roadGeo!: THREE.BufferGeometry;
  private roadMat!: THREE.MeshStandardMaterial;
  private roadTex!: THREE.CanvasTexture;
  private roadRoughTex!: THREE.CanvasTexture;
  private builtLanes = 0;

  private groundGeo!: THREE.BufferGeometry;
  private groundMat!: THREE.MeshStandardMaterial;
  private railLeftGeo!: THREE.BufferGeometry;
  private railRightGeo!: THREE.BufferGeometry;
  private railPosts: THREE.Group[] = [];
  private trees: THREE.Group[] = [];
  private lamps: { group: THREE.Group; light?: THREE.PointLight; cone: THREE.Mesh }[] = [];
  private gantries: THREE.Group[] = [];

  private leadVehicles: TrackedActor[] = [];
  private passerVehicle!: TrackedActor;
  private oncomingVehicles: { group: THREE.Group; light: THREE.PointLight }[] = [];
  private hazardStalled!: TrackedActor;
  private hazardPedestrian!: TrackedActor;
  private hazardTwoWheeler!: TrackedActor;
  private hazardCones!: TrackedActor;

  private precipPoints!: THREE.Points;
  private precipMat!: THREE.PointsMaterial;
  private glowWhiteTex!: THREE.CanvasTexture;
  private glowRedTex!: THREE.CanvasTexture;
  private glowAmberTex!: THREE.CanvasTexture;

  private readonly segs = 72;
  private readonly zNear = 8; // behind camera
  private readonly zFar = -185; // ahead into fog

  constructor(width = 1280, height = 720, initialScenario: SyntheticSceneMode = 'valley-mist') {
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;
    this.config = createSimulatorConfig(initialScenario);

    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2(0xc4cdd6, 0.022);
    this.scene.fog = this.fog;
    this.scene.background = new THREE.Color(0xc4cdd6);

    this.camera = new THREE.PerspectiveCamera(56, width / height, 0.3, 240);
    this.camera.position.set(0, 1.42, 0);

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
      this.renderer.toneMappingExposure = 1.08;
      this.buildScene();
    } catch {
      this.renderer = null;
    }
  }

  private buildScene(): void {
    this.glowWhiteTex = createGlowTexture('rgba(230,244,255,1)', 'rgba(180,218,255,0.45)');
    this.glowRedTex = createGlowTexture('rgba(255,60,40,1)', 'rgba(255,25,15,0.42)');
    this.glowAmberTex = createGlowTexture('rgba(255,195,90,1)', 'rgba(255,150,40,0.38)');

    // 1. Lights
    this.hemiLight = new THREE.HemisphereLight(0x9fb8d4, 0x263228, 0.9);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xdce8f8, 0.85);
    this.dirLight.position.set(18, 38, 12);
    this.scene.add(this.dirLight);

    // Ego vehicle twin low-beam spotlights
    this.egoHeadlightL = new THREE.SpotLight(0xeef5ff, 42, 72, Math.PI / 4.4, 0.65, 1.4);
    this.egoHeadlightR = new THREE.SpotLight(0xeef5ff, 42, 72, Math.PI / 4.4, 0.65, 1.4);
    this.egoHeadlightL.target = this.egoTargetL;
    this.egoHeadlightR.target = this.egoTargetR;
    this.scene.add(this.egoHeadlightL, this.egoHeadlightR, this.egoTargetL, this.egoTargetR);

    // 2. Continuous 3D Road Ribbon + Grass Verge + Continuous Left/Right Steel Guardrails
    const createRibbonGeo = () => {
      const g = new THREE.BufferGeometry();
      const verts = new Float32Array((this.segs + 1) * 2 * 3);
      const uvs = new Float32Array((this.segs + 1) * 2 * 2);
      const indices: number[] = [];
      for (let i = 0; i <= this.segs; i++) {
        const t = i / this.segs;
        uvs[i * 4 + 0] = 0;
        uvs[i * 4 + 1] = t;
        uvs[i * 4 + 2] = 1;
        uvs[i * 4 + 3] = t;
        if (i < this.segs) {
          const a = i * 2;
          const b = a + 1;
          const c = a + 2;
          const d = a + 3;
          indices.push(a, c, b, b, c, d);
        }
      }
      g.setAttribute('position', new THREE.BufferAttribute(verts, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      g.setIndex(indices);
      return g;
    };

    this.groundGeo = createRibbonGeo();
    this.groundMat = new THREE.MeshStandardMaterial({
      color: 0x263822,
      roughness: 0.96,
      metalness: 0.0,
    });
    const groundMesh = new THREE.Mesh(this.groundGeo, this.groundMat);
    groundMesh.frustumCulled = false;
    this.scene.add(groundMesh);

    this.roadGeo = createRibbonGeo();
    this.roadMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.45,
      metalness: 0.14,
    });
    this.rebuildRoadTextures(this.config.lanes);
    const roadMesh = new THREE.Mesh(this.roadGeo, this.roadMat);
    roadMesh.frustumCulled = false;
    this.scene.add(roadMesh);

    // Continuous 3D Steel W-Beam Guardrails (ZERO popping/glitching!)
    const railMat = new THREE.MeshStandardMaterial({
      color: 0x9aa4b0,
      roughness: 0.42,
      metalness: 0.72,
      side: THREE.DoubleSide,
    });
    this.railLeftGeo = createRibbonGeo();
    this.railRightGeo = createRibbonGeo();
    const rL = new THREE.Mesh(this.railLeftGeo, railMat);
    const rR = new THREE.Mesh(this.railRightGeo, railMat);
    rL.frustumCulled = false;
    rR.frustumCulled = false;
    this.scene.add(rL, rR);

    // 3. Guardrail Posts with Reflective Markers
    const postGeo = new THREE.BoxGeometry(0.12, 0.85, 0.12);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x5c646e, metalness: 0.6, roughness: 0.5 });
    const refGeo = new THREE.BoxGeometry(0.14, 0.18, 0.14);
    const refMat = new THREE.MeshBasicMaterial({ color: 0xfff0c8 });
    for (let i = 0; i < 24; i++) {
      const grp = new THREE.Group();
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.y = 0.42;
      const ref = new THREE.Mesh(refGeo, refMat);
      ref.position.y = 0.72;
      grp.add(post, ref);
      this.scene.add(grp);
      this.railPosts.push(grp);
    }

    // 4. Layered 3D Conifer Pine Trees
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1c, roughness: 0.95 });
    const pineMat1 = new THREE.MeshStandardMaterial({ color: 0x17321e, roughness: 0.9 });
    const pineMat2 = new THREE.MeshStandardMaterial({ color: 0x1e3f25, roughness: 0.88 });
    for (let i = 0; i < 36; i++) {
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 2.2, 6), trunkMat);
      trunk.position.y = 1.1;
      const c1 = new THREE.Mesh(new THREE.ConeGeometry(2.1, 4.2, 7), pineMat1);
      c1.position.y = 3.5;
      const c2 = new THREE.Mesh(new THREE.ConeGeometry(1.6, 3.6, 7), pineMat2);
      c2.position.y = 5.6;
      const c3 = new THREE.Mesh(new THREE.ConeGeometry(1.0, 2.8, 7), pineMat1);
      c3.position.y = 7.4;
      tree.add(trunk, c1, c2, c3);
      const s = 0.8 + (i % 5) * 0.18;
      tree.scale.set(s, s, s);
      this.scene.add(tree);
      this.trees.push(tree);
    }

    // 5. Golden-Amber Sodium Streetlamps + Volumetric Light Cones
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x454c54, metalness: 0.65, roughness: 0.45 });
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffd180 });
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xffb85c,
      transparent: true,
      opacity: 0.13,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    for (let i = 0; i < 10; i++) {
      const grp = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 8.2, 7), poleMat);
      pole.position.y = 4.1;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.1, 0.1), poleMat);
      arm.position.set(1.0, 8.1, 0);
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.14, 0.25), bulbMat);
      bulb.position.set(2.0, 8.0, 0);

      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.glowAmberTex,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      halo.position.set(2.0, 7.9, 0);
      halo.scale.set(4.5, 4.5, 1);

      const cone = new THREE.Mesh(new THREE.ConeGeometry(3.4, 7.8, 12, 1, true), coneMat);
      cone.position.set(2.0, 4.0, 0);

      grp.add(pole, arm, bulb, halo, cone);

      // Attach real PointLight to the nearest 4 streetlamps for wet tarmac reflections
      let pt: THREE.PointLight | undefined;
      if (i < 4) {
        pt = new THREE.PointLight(0xffb454, 30, 34, 1.5);
        pt.position.set(2.0, 7.4, 0);
        grp.add(pt);
      }

      this.scene.add(grp);
      this.lamps.push({ group: grp, light: pt, cone });
    }

    // 6. Overhead Emerald-Green Highway Gantries
    const trussMat = new THREE.MeshStandardMaterial({ color: 0x565e68, metalness: 0.6, roughness: 0.5 });
    const signMat = new THREE.MeshStandardMaterial({ color: 0x0b5e34, roughness: 0.45, metalness: 0.1 });
    const signTextMat = new THREE.MeshBasicMaterial({ color: 0xf0f4f8 });
    for (let i = 0; i < 2; i++) {
      const g = new THREE.Group();
      const pilL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 6.4, 0.55), trussMat);
      pilL.position.set(-8.6, 3.2, 0);
      const pilR = new THREE.Mesh(new THREE.BoxGeometry(0.55, 6.4, 0.55), trussMat);
      pilR.position.set(8.6, 3.2, 0);
      const span = new THREE.Mesh(new THREE.BoxGeometry(17.8, 0.65, 0.5), trussMat);
      span.position.set(0, 6.1, 0);
      const board = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.8, 0.18), signMat);
      board.position.set(3.2, 6.2, 0.35);
      const bar1 = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.22, 0.05), signTextMat);
      bar1.position.set(3.2, 6.55, 0.46);
      const bar2 = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.18, 0.05), signTextMat);
      bar2.position.set(2.8, 5.95, 0.46);
      g.add(pilL, pilR, span, board, bar1, bar2);
      this.scene.add(g);
      this.gantries.push(g);
    }

    // 7. Real 3D Vehicles (Lead Traffic + AI Overtaking Passer + Oncoming + Hazards)
    const carColors = [0x1c2c44, 0x6b1b22, 0x8e96a0, 0x2a313a];
    for (let i = 0; i < 4; i++) {
      const isTruck = i === 0 || i === 2;
      const mesh = isTruck ? this.createTruckMesh() : this.createCarMesh(carColors[i % carColors.length], false);
      this.scene.add(mesh.group);
      this.leadVehicles.push(mesh);
    }

    this.passerVehicle = this.createCarMesh(0x881a24, true);
    this.scene.add(this.passerVehicle.group);

    for (let i = 0; i < 3; i++) {
      const onc = this.createOncomingCarMesh(carColors[(i + 2) % carColors.length]);
      this.scene.add(onc.group);
      this.oncomingVehicles.push(onc);
    }

    this.hazardStalled = this.createCarMesh(0x3a4048, true, 'Road Hazard');
    this.hazardPedestrian = this.createPedestrianMesh();
    this.hazardTwoWheeler = this.createTwoWheelerMesh();
    this.hazardCones = this.createConesMesh();
    this.scene.add(
      this.hazardStalled.group,
      this.hazardPedestrian.group,
      this.hazardTwoWheeler.group,
      this.hazardCones.group
    );

    // 8. 3D Rain / Snow Particle System
    const count = 850;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3 + 0] = (Math.random() - 0.5) * 32;
      pos[i * 3 + 1] = Math.random() * 14;
      pos[i * 3 + 2] = -Math.random() * 65;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.precipMat = new THREE.PointsMaterial({
      color: 0xeaf2fc,
      size: 0.16,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    this.precipPoints = new THREE.Points(pGeo, this.precipMat);
    this.precipPoints.frustumCulled = false;
    this.scene.add(this.precipPoints);
  }

  private createCarMesh(colorHex: number, withBlinker: boolean, kind: VruKind = 'Vehicle'): TrackedActor {
    const g = new THREE.Group();
    const paint = new THREE.MeshStandardMaterial({ color: colorHex, metalness: 0.65, roughness: 0.28 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x0b1018, metalness: 0.85, roughness: 0.12 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x111214, roughness: 0.92 });
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2218 });

    // Lower body
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.66, 4.4), paint);
    body.position.y = 0.62;
    // Upper cabin
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.56, 2.2), paint);
    cabin.position.set(0, 1.18, 0.15);
    const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.42, 0.08), glass);
    rearGlass.position.set(0, 1.18, 1.26);
    rearGlass.rotation.x = -0.22;

    // 4 3D Wheels
    const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.24, 12);
    wheelGeo.rotateZ(Math.PI * 0.5);
    for (const [wx, wz] of [[-0.92, -1.35], [0.92, -1.35], [-0.92, 1.35], [0.92, 1.35]]) {
      const w = new THREE.Mesh(wheelGeo, tireMat);
      w.position.set(wx, 0.32, wz);
      g.add(w);
    }

    // Crimson LED taillights + soft volumetric fog halos
    const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.08), tailMat);
    tlL.position.set(-0.68, 0.78, 2.21);
    const tlR = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.08), tailMat);
    tlR.position.set(0.68, 0.78, 2.21);

    for (const tx of [-0.68, 0.68]) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.glowRedTex,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      sp.position.set(tx, 0.78, 2.28);
      sp.scale.set(1.35, 1.35, 1);
      g.add(sp);
    }

    // License plate
    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.14, 0.04),
      new THREE.MeshBasicMaterial({ color: 0xe4e8ee })
    );
    plate.position.set(0, 0.52, 2.21);

    g.add(body, cabin, rearGlass, tlL, tlR, plate);

    let blinkerMesh: THREE.Mesh | undefined;
    if (withBlinker) {
      blinkerMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.14, 0.1),
        new THREE.MeshBasicMaterial({ color: 0xffa010 })
      );
      blinkerMesh.position.set(0.84, 0.78, 2.22);
      blinkerMesh.visible = false;
      g.add(blinkerMesh);
    }

    return { group: g, kind, active: true, blinkerMesh };
  }

  private createTruckMesh(): TrackedActor {
    const g = new THREE.Group();
    const trailerMat = new THREE.MeshStandardMaterial({ color: 0xd0d6de, roughness: 0.6, metalness: 0.22 });
    const cabMat = new THREE.MeshStandardMaterial({ color: 0x2b3648, roughness: 0.4, metalness: 0.5 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x111214, roughness: 0.92 });
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2218 });
    const stripeMat = new THREE.MeshBasicMaterial({ color: 0xf4f6f8 });

    const trailer = new THREE.Mesh(new THREE.BoxGeometry(2.55, 2.95, 9.2), trailerMat);
    trailer.position.set(0, 2.28, 0);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.5, 2.6), cabMat);
    cab.position.set(0, 1.7, -5.8);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.12, 0.08), stripeMat);
    stripe.position.set(0, 0.92, 4.62);

    const wheelGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.36, 12);
    wheelGeo.rotateZ(Math.PI * 0.5);
    for (const [wx, wz] of [[-1.12, 3.4], [1.12, 3.4], [-1.12, 2.2], [1.12, 2.2], [-1.12, -5.6], [1.12, -5.6]]) {
      const w = new THREE.Mesh(wheelGeo, tireMat);
      w.position.set(wx, 0.48, wz);
      g.add(w);
    }

    for (const tx of [-0.96, 0.96]) {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.08), tailMat);
      tl.position.set(tx, 1.05, 4.62);
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.glowRedTex,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      sp.position.set(tx, 1.05, 4.7);
      sp.scale.set(1.6, 1.6, 1);
      g.add(tl, sp);
    }

    g.add(trailer, cab, stripe);
    return { group: g, kind: 'Vehicle', active: true };
  }

  private createOncomingCarMesh(colorHex: number): { group: THREE.Group; light: THREE.PointLight } {
    const actor = this.createCarMesh(colorHex, false);
    const g = actor.group;
    g.rotation.y = Math.PI; // Facing toward ego camera!

    // Bright xenon headlights on front (-z in local space, rotated to face camera)
    const hlMat = new THREE.MeshBasicMaterial({ color: 0xe6f4ff });
    for (const hx of [-0.66, 0.66]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.16, 0.1), hlMat);
      hl.position.set(hx, 0.68, -2.22);
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.glowWhiteTex,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      sp.position.set(hx, 0.68, -2.35);
      sp.scale.set(3.2, 3.2, 1);
      g.add(hl, sp);
    }

    const light = new THREE.PointLight(0xd8ecff, 40, 42, 1.5);
    light.position.set(0, 1.0, -2.6);
    g.add(light);
    return { group: g, light };
  }

  private createTwoWheelerMesh(): TrackedActor {
    const g = new THREE.Group();
    const bikeMat = new THREE.MeshStandardMaterial({ color: 0x202630, metalness: 0.6, roughness: 0.35 });
    const jacketMat = new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.85 });
    const helmetMat = new THREE.MeshStandardMaterial({ color: 0xdbe2ec, metalness: 0.3, roughness: 0.25 });

    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.16, 12), bikeMat);
    wheel.rotation.z = Math.PI * 0.5;
    wheel.position.set(0, 0.32, 0.6);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.52, 1.5), bikeMat);
    frame.position.set(0, 0.68, 0);
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.68, 0.36), jacketMat);
    torso.position.set(0, 1.24, 0.1);
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), helmetMat);
    helmet.position.set(0, 1.72, 0.1);

    const tl = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.12, 0.08),
      new THREE.MeshBasicMaterial({ color: 0xff2218 })
    );
    tl.position.set(0, 0.78, 0.78);
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.glowRedTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    sp.position.set(0, 0.78, 0.85);
    sp.scale.set(1.2, 1.2, 1);

    g.add(wheel, frame, torso, helmet, tl, sp);
    return { group: g, kind: 'Two-Wheeler', active: false };
  }

  private createPedestrianMesh(): TrackedActor {
    const g = new THREE.Group();
    const coatMat = new THREE.MeshStandardMaterial({ color: 0x242c36, roughness: 0.88 });
    const pantMat = new THREE.MeshStandardMaterial({ color: 0x161a20, roughness: 0.92 });
    const headMat = new THREE.MeshStandardMaterial({ color: 0x9c8270, roughness: 0.75 });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.72, 0.26), coatMat);
    torso.position.y = 1.15;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 10), headMat);
    head.position.y = 1.68;
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.78, 0.18), pantMat);
    legL.position.set(-0.12, 0.39, 0);
    const legR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.78, 0.18), pantMat);
    legR.position.set(0.12, 0.39, 0);

    g.add(torso, head, legL, legR);
    return { group: g, kind: 'Pedestrian', active: false, legL, legR };
  }

  private createConesMesh(): TrackedActor {
    const g = new THREE.Group();
    const coneMat = new THREE.MeshStandardMaterial({ color: 0xf45c14, roughness: 0.55 });
    const bandMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (let i = 0; i < 4; i++) {
      const c = new THREE.Group();
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.82, 10), coneMat);
      body.position.y = 0.41;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.18, 10), bandMat);
      band.position.y = 0.48;
      c.add(body, band);
      c.position.set(-i * 0.45, 0, -i * 3.8);
      g.add(c);
    }
    return { group: g, kind: 'Road Hazard', active: false };
  }

  private rebuildRoadTextures(lanes: number): void {
    if (this.builtLanes === lanes && this.roadTex) return;
    this.builtLanes = lanes;
    this.roadTex?.dispose();
    this.roadRoughTex?.dispose();
    const { map, roughnessMap } = createAsphaltTextures(lanes);
    this.roadTex = map;
    this.roadRoughTex = roughnessMap;
    this.roadMat.map = map;
    this.roadMat.roughnessMap = roughnessMap;
    this.roadMat.needsUpdate = true;
  }

  private roadCenterX(wz: number): number {
    return this.config.curvature * (Math.sin(wz * 0.015) * 12.5 + Math.cos(wz * 0.006) * 16.0);
  }

  private roadElevY(wz: number): number {
    return this.config.hills * (Math.sin(wz * 0.012) * 1.7 + Math.cos(wz * 0.007) * 1.0);
  }

  public getConfig(): SimulatorConfig {
    return { ...this.config };
  }

  public applyScenario(scenario: SyntheticSceneMode): SimulatorConfig {
    const paused = this.config.paused;
    this.config = createSimulatorConfig(scenario);
    this.config.paused = paused;
    this.overtakeTimer = -1;
    this.takeoverTimer = -1;
    this.overtakeShift = 0;
    this.rebuildRoadTextures(this.config.lanes);
    return this.getConfig();
  }

  public updateConfig(patch: Partial<SimulatorConfig>): SimulatorConfig {
    this.config = { ...this.config, ...patch };
    if (patch.lanes !== undefined) this.rebuildRoadTextures(this.config.lanes);
    return this.getConfig();
  }

  public toggleOvertake(): { mode: 'started' | 'aborted' | 'autopilot-takeover'; reason: string } {
    if (this.takeoverTimer >= 0) {
      return { mode: 'autopilot-takeover', reason: this.takeoverReason };
    }
    if (this.overtakeTimer >= 0) {
      if (this.overtakeTimer < this.overtakeDuration * 0.72) {
        this.overtakeTimer = this.overtakeDuration * 0.72;
      }
      return { mode: 'aborted', reason: 'Returning to lane' };
    }

    const status = this.getOvertakeStatus();
    if (!status.safeToOvertake) {
      this.takeoverTimer = 0;
      this.takeoverStartShift = this.overtakeShift;
      this.takeoverReason = status.reason;
      return { mode: 'autopilot-takeover', reason: status.reason };
    }

    this.overtakeTimer = 0;
    return { mode: 'started', reason: 'AI Overtake engaged' };
  }

  public isOvertaking(): boolean {
    return this.overtakeTimer >= 0;
  }

  public isTakeoverActive(): boolean {
    return this.takeoverTimer >= 0;
  }

  public getEffectiveSpeedKmh(): number {
    if (this.config.paused) return 0;
    if (this.takeoverTimer >= 0) {
      const f = Math.min(1, this.takeoverTimer / this.takeoverDuration);
      return Math.max(22, Math.round(this.config.speedKmh - Math.sin(f * Math.PI) * 28));
    }
    const surge =
      this.overtakeTimer >= 0
        ? Math.sin((this.overtakeTimer / this.overtakeDuration) * Math.PI) * 24
        : 0;
    return Math.round(this.config.speedKmh + surge);
  }

  public getOvertakeStatus(): OvertakeStatus {
    const c = this.config;
    const beta = 0.003 + Math.pow(Math.min(1, Math.max(0, c.fogDensity)), 1.45) * 0.072;
    const visMeters = Math.round(2.996 / beta);

    let minOncoming: number | null = null;
    for (let i = 0; i < Math.round(c.oncomingTraffic); i++) {
      const cycle = ((this.simTime * 0.18 + i * 0.37) % 1 + 1) % 1;
      const dz = 155.0 + (9.5 - 155.0) * cycle;
      if (minOncoming === null || dz < minOncoming) minOncoming = Math.round(dz);
    }

    if (this.takeoverTimer >= 0) {
      return {
        phase: 'autopilot-takeover',
        safeToOvertake: false,
        takeoverActive: true,
        reason: this.takeoverReason || 'Unsafe overtake — Autopilot intervening',
        oncomingDistMeters: minOncoming,
      };
    }

    let phase: OvertakeStatus['phase'] = 'cruising';
    if (this.overtakeTimer >= 0) {
      const f = this.overtakeTimer / this.overtakeDuration;
      phase = f < 0.25 ? 'pulling-out' : f < 0.72 ? 'passing' : 'merging-back';
    }

    const twoLane = c.lanes <= 2;
    if (twoLane && minOncoming !== null && minOncoming < 105) {
      return {
        phase,
        safeToOvertake: false,
        takeoverActive: false,
        reason: `Do not overtake · Oncoming car ${minOncoming} m`,
        oncomingDistMeters: minOncoming,
      };
    }
    if (visMeters < 65) {
      return {
        phase,
        safeToOvertake: false,
        takeoverActive: false,
        reason: `Blind overtake risk · Only ${visMeters} m visibility`,
        oncomingDistMeters: minOncoming,
      };
    }
    if (twoLane && c.curvature > 0.55) {
      return {
        phase,
        safeToOvertake: false,
        takeoverActive: false,
        reason: 'No passing · Blind curve ahead',
        oncomingDistMeters: minOncoming,
      };
    }
    return {
      phase,
      safeToOvertake: true,
      takeoverActive: false,
      reason: phase === 'cruising' ? 'Clear to overtake' : 'AI Overtake active',
      oncomingDistMeters: minOncoming,
    };
  }

  public step(now = performance.now()): void {
    const dt = Math.min(0.08, Math.max(0, (now - this.lastTick) * 0.001));
    this.lastTick = now;

    if (!this.config.paused) {
      this.simTime += dt;
      this.simDist += (this.getEffectiveSpeedKmh() / 3.6) * dt;

      if (this.takeoverTimer >= 0) {
        this.takeoverTimer += dt;
        const f = this.takeoverTimer / this.takeoverDuration;
        if (f >= 1.0) {
          this.takeoverTimer = -1;
          this.overtakeShift = 0;
          this.accelPitch = 0;
        } else {
          const driftDir = this.config.lanes > 2.5 ? 1.55 : -1.65;
          const prevShift = this.overtakeShift;
          if (f < 0.18) {
            const t = f / 0.18;
            this.overtakeShift = this.takeoverStartShift + driftDir * (t * t * (3 - 2 * t));
          } else {
            const t = Math.min(1, (f - 0.18) / 0.44);
            const ease = t * t * (3 - 2 * t);
            this.overtakeShift = (this.takeoverStartShift + driftDir) * (1 - ease);
          }
          const latVel = (this.overtakeShift - prevShift) / Math.max(0.008, dt);
          this.cameraRoll =
            this.cameraRoll * 0.8 + Math.max(-0.06, Math.min(0.06, -latVel * 0.009)) * 0.2;
          this.accelPitch = -Math.sin(Math.min(1, f * 1.25) * Math.PI) * 0.025;
        }
      } else if (this.overtakeTimer >= 0) {
        this.overtakeTimer += dt;
        const f = this.overtakeTimer / this.overtakeDuration;
        if (f >= 1.0) {
          this.overtakeTimer = -1;
          this.overtakeShift = 0;
          this.accelPitch = 0;
        } else {
          const sIn = Math.min(1, Math.max(0, f / 0.24));
          const sOut = Math.min(1, Math.max(0, (1 - f) / 0.26));
          const smooth = Math.min(sIn * sIn * (3 - 2 * sIn), sOut * sOut * (3 - 2 * sOut));
          const targetLat = this.config.lanes > 2.5 ? 3.55 : -3.45;
          const prevShift = this.overtakeShift;
          this.overtakeShift = targetLat * smooth;
          const latVel = (this.overtakeShift - prevShift) / Math.max(0.008, dt);
          this.cameraRoll =
            this.cameraRoll * 0.85 + Math.max(-0.05, Math.min(0.05, -latVel * 0.008)) * 0.15;
          this.accelPitch = Math.sin(f * Math.PI) * 0.015;
        }
      } else {
        this.overtakeShift *= 0.88;
        this.accelPitch *= 0.9;
        const cSlope = this.config.curvature * Math.cos(this.simDist * 0.015) * 0.014;
        this.cameraRoll = this.cameraRoll * 0.92 + cSlope * 0.08;
      }
    }

    if (!this.renderer) return;

    const c = this.config;
    const laneW = 3.55;
    const halfRoad = c.lanes * 0.5 * laneW;
    const egoBase = c.lanes > 2.5 ? laneW * 0.5 : laneW * 0.48;
    const egoLat = egoBase + c.lanePosition * (halfRoad - 1.2) + this.overtakeShift;

    const camBaseX = this.roadCenterX(this.simDist) + egoLat;
    const camSlopeX = this.roadCenterX(this.simDist + 1.0) - this.roadCenterX(this.simDist);
    const camBaseY = this.roadElevY(this.simDist);
    const camSlopeY = this.roadElevY(this.simDist + 1.0) - this.roadElevY(this.simDist);

    const relX = (wz: number, lat: number) =>
      this.roadCenterX(wz) - camBaseX - camSlopeX * (wz - this.simDist) + lat;
    const relY = (wz: number, h: number) =>
      this.roadElevY(wz) - camBaseY - camSlopeY * (wz - this.simDist) + h;

    // 1. Update Atmosphere, Sky, Fog & Wetness
    const fogColor = new THREE.Color().setRGB(
      0.045 + c.airlightLevel * 0.78,
      0.055 + c.airlightLevel * 0.81,
      0.085 + c.airlightLevel * 0.83
    );
    this.scene.background = fogColor;
    this.fog.color.copy(fogColor);
    this.fog.density = 0.004 + Math.pow(c.fogDensity, 1.45) * 0.056;

    this.hemiLight.intensity = 0.25 + c.daylight * 1.15;
    this.dirLight.intensity = 0.12 + c.daylight * 0.95;
    this.roadMat.roughness = Math.max(0.12, 0.72 - c.wetAsphalt * 0.56);
    this.roadMat.metalness = 0.08 + c.wetAsphalt * 0.34;
    this.roadTex.offset.y = -(this.simDist / 12.0) % 1;
    this.roadRoughTex.offset.y = this.roadTex.offset.y;

    // Camera pose (subtle suspension bob + overtaking banking roll + braking/accel pitch)
    const bob = Math.sin(this.simTime * 10.5) * 0.012;
    this.camera.position.set(0, c.cameraHeight + bob, 0);
    this.camera.rotation.set(this.accelPitch - 0.025, 0, this.cameraRoll);
    this.camera.fov = 56 / c.cameraFov;
    this.camera.updateProjectionMatrix();

    // Update Ego Headlight Spotlights
    const hlInt = c.headlightBeam * (75 - c.daylight * 45);
    this.egoHeadlightL.intensity = hlInt;
    this.egoHeadlightR.intensity = hlInt;
    this.egoHeadlightL.position.set(-0.75, 0.85, -0.5);
    this.egoHeadlightR.position.set(0.75, 0.85, -0.5);
    this.egoTargetL.position.set(relX(this.simDist + 28, egoLat - 0.7), relY(this.simDist + 28, 0), -28);
    this.egoTargetR.position.set(relX(this.simDist + 28, egoLat + 0.7), relY(this.simDist + 28, 0), -28);

    // 2. Update Continuous 3D Road, Grass Verge & Glitch-Free Steel Guardrail Ribbons
    const roadPos = this.roadGeo.attributes.position as THREE.BufferAttribute;
    const gndPos = this.groundGeo.attributes.position as THREE.BufferAttribute;
    const rLPos = this.railLeftGeo.attributes.position as THREE.BufferAttribute;
    const rRPos = this.railRightGeo.attributes.position as THREE.BufferAttribute;

    for (let i = 0; i <= this.segs; i++) {
      const t = i / this.segs;
      const z = this.zNear + (this.zFar - this.zNear) * t; // +8 behind camera .. -185 ahead
      const wz = this.simDist - z;
      const cx = relX(wz, 0);
      const cy = relY(wz, 0);

      roadPos.setXYZ(i * 2, cx - halfRoad, cy, z);
      roadPos.setXYZ(i * 2 + 1, cx + halfRoad, cy, z);

      gndPos.setXYZ(i * 2, cx - 95, cy - 0.06, z);
      gndPos.setXYZ(i * 2 + 1, cx + 95, cy - 0.06, z);

      const railX = halfRoad + 1.05;
      rLPos.setXYZ(i * 2, cx - railX, cy + 0.44, z);
      rLPos.setXYZ(i * 2 + 1, cx - railX, cy + 0.76, z);

      rRPos.setXYZ(i * 2, cx + railX, cy + 0.44, z);
      rRPos.setXYZ(i * 2 + 1, cx + railX, cy + 0.76, z);
    }
    roadPos.needsUpdate = true;
    gndPos.needsUpdate = true;
    rLPos.needsUpdate = true;
    rRPos.needsUpdate = true;
    this.roadGeo.computeVertexNormals();

    // 3. Position Guardrail Posts (12 pairs smoothly recycled)
    const postSpacing = 14;
    const basePost = Math.floor(this.simDist / postSpacing);
    for (let i = 0; i < 12; i++) {
      const wz = (basePost + i) * postSpacing;
      const z = -(wz - this.simDist);
      const pL = this.railPosts[i * 2];
      const pR = this.railPosts[i * 2 + 1];
      pL.position.set(relX(wz, -(halfRoad + 1.12)), relY(wz, 0), z);
      pR.position.set(relX(wz, halfRoad + 1.12), relY(wz, 0), z);
    }

    // 4. Position 3D Pine Trees along both verges
    const treeSpacing = 11;
    const baseTree = Math.floor(this.simDist / treeSpacing);
    for (let i = 0; i < 18; i++) {
      const idx = baseTree + i;
      const wz = idx * treeSpacing;
      const z = -(wz - this.simDist);
      const jitterL = ((Math.sin(idx * 12.9898) * 43758.5453) % 1 + 1) % 1;
      const jitterR = ((Math.sin(idx * 78.233) * 43758.5453) % 1 + 1) % 1;
      this.trees[i * 2].position.set(relX(wz, -(halfRoad + 4.5 + jitterL * 10)), relY(wz, 0), z);
      this.trees[i * 2 + 1].position.set(relX(wz, halfRoad + 4.5 + jitterR * 10), relY(wz, 0), z);
    }

    // 5. Position Streetlamps & Volumetric Cones
    const lampSpacing = 42;
    const baseLamp = Math.floor(this.simDist / lampSpacing);
    for (let i = 0; i < 5; i++) {
      const wz = (baseLamp + i) * lampSpacing;
      const z = -(wz - this.simDist);
      const show = c.streetlamps > 0.05;
      const leftObj = this.lamps[i * 2];
      const rightObj = this.lamps[i * 2 + 1];
      leftObj.group.visible = show;
      rightObj.group.visible = show;
      if (show) {
        leftObj.group.position.set(relX(wz, -(halfRoad + 1.4)), relY(wz, 0), z);
        leftObj.group.rotation.y = 0;
        rightObj.group.position.set(relX(wz, halfRoad + 1.4), relY(wz, 0), z);
        rightObj.group.rotation.y = Math.PI;
        const coneOp = (0.06 + c.fogDensity * 0.14) * c.streetlamps * (1.1 - c.daylight * 0.55);
        (leftObj.cone.material as THREE.MeshBasicMaterial).opacity = coneOp;
        if (leftObj.light) leftObj.light.intensity = 34 * c.streetlamps * (1.15 - c.daylight * 0.5);
        if (rightObj.light) rightObj.light.intensity = 34 * c.streetlamps * (1.15 - c.daylight * 0.5);
      }
    }

    // 6. Position Overhead Highway Gantries
    const gantrySpacing = 126;
    const baseGantry = Math.floor(this.simDist / gantrySpacing);
    for (let i = 0; i < this.gantries.length; i++) {
      const g = this.gantries[i];
      g.visible = c.bridges > 0.5;
      if (g.visible) {
        const wz = (baseGantry + i + 1) * gantrySpacing;
        g.position.set(relX(wz, 0), relY(wz, 0), -(wz - this.simDist));
      }
    }

    // 7. Lead Vehicles
    for (let i = 0; i < this.leadVehicles.length; i++) {
      const actor = this.leadVehicles[i];
      actor.active = i < Math.round(c.leadTraffic);
      actor.group.visible = actor.active;
      if (!actor.active) continue;
      const slot = 3 - i;
      const dz = 19 + slot * 22 + Math.sin(this.simTime * (0.3 + i * 0.11) + i * 2.1) * 5;
      const laneSlot = i % 2 === 0 ? egoBase : c.lanes > 2.5 ? laneW * 1.5 : egoBase;
      const wz = this.simDist + dz;
      actor.group.position.set(relX(wz, laneSlot), relY(wz, 0), -dz);
      const yaw = Math.atan(this.roadCenterX(wz + 2) - this.roadCenterX(wz)) * 0.5;
      actor.group.rotation.y = -yaw;
    }

    // 8. AI Overtaking Passing Car (with blinking right turn signal as it merges ahead!)
    {
      const pCycle = ((this.simTime * 0.085 + 0.12) % 1 + 1) % 1;
      const visible = c.aiOvertaking >= 0.5 && pCycle >= 0.22;
      this.passerVehicle.active = visible;
      this.passerVehicle.group.visible = visible;
      if (visible) {
        const pNorm = (pCycle - 0.22) / 0.78;
        const dz = 4.5 + (130 - 4.5) * Math.pow(pNorm, 1.55);
        const mergeT = Math.min(1, Math.max(0, (pNorm - 0.52) / 0.32));
        const mergeSmooth = mergeT * mergeT * (3 - 2 * mergeT);
        const passLane = c.lanes > 2.5 ? laneW * 1.5 : -laneW * 0.52;
        const lat = passLane + (egoBase - passLane) * mergeSmooth;
        const wz = this.simDist + dz;
        this.passerVehicle.group.position.set(relX(wz, lat), relY(wz, 0), -dz);
        if (this.passerVehicle.blinkerMesh) {
          this.passerVehicle.blinkerMesh.visible =
            pNorm > 0.46 && pNorm < 0.88 && Math.floor(this.simTime * 4.4) % 2 === 0;
        }
      }
    }

    // 9. Oncoming Vehicles with Xenon Headlights
    for (let i = 0; i < this.oncomingVehicles.length; i++) {
      const onc = this.oncomingVehicles[i];
      const show = i < Math.round(c.oncomingTraffic);
      onc.group.visible = show;
      if (!show) continue;
      const cycle = ((this.simTime * 0.18 + i * 0.37) % 1 + 1) % 1;
      const dz = 155 + (8.5 - 155) * cycle;
      const oppLane = -(laneW * 0.55 + (c.lanes > 3.5 && i === 1 ? laneW : 0));
      const wz = this.simDist + dz;
      onc.group.position.set(relX(wz, oppLane), relY(wz, 0), -dz);
      onc.light.intensity = (1.3 - c.daylight * 0.75) * 44;
    }

    // 10. Roadside Hazard Drills (Stalled Car, Pedestrian, Cones, Two-Wheeler Rider)
    this.hazardStalled.active = c.hazardType === 1;
    this.hazardPedestrian.active = c.hazardType === 2;
    this.hazardCones.active = c.hazardType === 3;
    this.hazardTwoWheeler.active = c.hazardType === 4;

    this.hazardStalled.group.visible = this.hazardStalled.active;
    this.hazardPedestrian.group.visible = this.hazardPedestrian.active;
    this.hazardCones.group.visible = this.hazardCones.active;
    this.hazardTwoWheeler.group.visible = this.hazardTwoWheeler.active;

    if (c.hazardType > 0) {
      const hzCycle = ((this.simTime * 0.062 + 0.35) % 1 + 1) % 1;
      const hzDz = 76 + (11.5 - 76) * hzCycle;
      const wz = this.simDist + hzDz;

      if (this.hazardStalled.active) {
        this.hazardStalled.group.position.set(relX(wz, egoBase + 0.95), relY(wz, 0), -hzDz);
        this.hazardStalled.group.rotation.y = 0.12;
        if (this.hazardStalled.blinkerMesh) {
          this.hazardStalled.blinkerMesh.visible = Math.floor(this.simTime * 3.2) % 2 === 0;
        }
      } else if (this.hazardPedestrian.active) {
        const crossX = halfRoad * 0.9 + (-halfRoad * 0.35 - halfRoad * 0.9) * hzCycle;
        this.hazardPedestrian.group.position.set(relX(wz, crossX), relY(wz, 0), -hzDz);
        const stride = Math.sin(this.simTime * 7.5) * 0.35;
        if (this.hazardPedestrian.legL) this.hazardPedestrian.legL.rotation.x = stride;
        if (this.hazardPedestrian.legR) this.hazardPedestrian.legR.rotation.x = -stride;
      } else if (this.hazardCones.active) {
        this.hazardCones.group.position.set(relX(wz, egoBase + 1.1), relY(wz, 0), -hzDz);
      } else if (this.hazardTwoWheeler.active) {
        const riderX = egoBase + 0.6 + Math.sin(this.simTime * 1.4) * 0.14;
        this.hazardTwoWheeler.group.position.set(relX(wz, riderX), relY(wz, 0), -hzDz);
      }
    }

    // 11. 3D Rain / Snow Particles
    const hasPrecip = c.precipType > 0 && c.precipIntensity > 0.02;
    this.precipPoints.visible = hasPrecip;
    if (hasPrecip) {
      const attr = this.precipPoints.geometry.attributes.position as THREE.BufferAttribute;
      const fallSpeed = c.precipType === 1 ? 18 : 4.5;
      const fwdSpeed = this.getEffectiveSpeedKmh() / 3.6;
      this.precipMat.size = c.precipType === 2 ? 0.24 : 0.12;
      this.precipMat.opacity = 0.3 + c.precipIntensity * 0.55;
      for (let i = 0; i < attr.count; i++) {
        let y = attr.getY(i) - fallSpeed * dt;
        let z = attr.getZ(i) + fwdSpeed * dt;
        if (y < 0) y += 14;
        if (z > 0) z -= 65;
        attr.setY(i, y);
        attr.setZ(i, z);
      }
      attr.needsUpdate = true;
    }

    this.scene.updateMatrixWorld();
    this.camera.updateMatrixWorld();
    this.renderer.render(this.scene, this.camera);
  }

  /**
   * Projects actual 3D `THREE.Box3` bounding boxes through the live 3D camera
   * for mathematically exact, zero-false-positive object tracking.
   */
  public getProjectedTargets(mirrorX = false): DetectedVru[] {
    if (!this.renderer) return [];
    const speedMs = this.getEffectiveSpeedKmh() / 3.6;
    const actors: TrackedActor[] = [
      ...this.leadVehicles,
      this.passerVehicle,
      this.hazardStalled,
      this.hazardPedestrian,
      this.hazardTwoWheeler,
      this.hazardCones,
    ];

    const targets: DetectedVru[] = [];
    const box = new THREE.Box3();
    const corner = new THREE.Vector3();
    let id = 1;

    for (const actor of actors) {
      if (!actor.active || !actor.group.visible) continue;
      const dz = -actor.group.position.z;
      if (dz < 5 || dz > 92) continue;

      box.setFromObject(actor.group);
      const min = box.min;
      const max = box.max;

      let minX = 1;
      let maxX = 0;
      let minY = 1;
      let maxY = 0;
      let anyInFront = false;

      for (const cx of [min.x, max.x]) {
        for (const cy of [min.y, max.y]) {
          for (const cz of [min.z, max.z]) {
            corner.set(cx, cy, cz).project(this.camera);
            if (corner.z < 1) anyInFront = true;
            let u = corner.x * 0.5 + 0.5;
            if (mirrorX) u = 1 - u;
            const v = 0.5 - corner.y * 0.5;
            if (u < minX) minX = u;
            if (u > maxX) maxX = u;
            if (v < minY) minY = v;
            if (v > maxY) maxY = v;
          }
        }
      }

      if (!anyInFront) continue;
      const x = Math.max(0, minX);
      const y = Math.max(0, minY);
      const w = Math.min(1, maxX) - x;
      const h = Math.min(1, maxY) - y;
      if (w < 0.015 || h < 0.02 || x > 0.96 || y > 0.94) continue;

      const dist = Math.round(dz);
      const ttcSec = speedMs > 1.5 ? Number((dz / speedMs).toFixed(1)) : null;
      const isVru = actor.kind === 'Pedestrian' || actor.kind === 'Two-Wheeler';
      const urgent = dist <= (isVru ? 28 : 20) || (ttcSec !== null && ttcSec <= (isVru ? 2.8 : 2.0));

      targets.push({
        id: id++,
        kind: actor.kind,
        confidence: 1,
        x,
        y,
        w,
        h,
        distanceMeters: dist,
        ttcSec,
        urgent,
      });
    }

    targets.sort((a, b) => a.distanceMeters - b.distanceMeters);
    return targets.slice(0, 5);
  }

  /** Projects curved AI Autopilot lane ribbon points through the exact Three.js camera. */
  public getProjectedPathPoints(mirrorX = false): ProjectedPathSample[] {
    if (!this.renderer) return [];
    const c = this.config;
    const laneW = 3.55;
    const halfRoad = c.lanes * 0.5 * laneW;
    const egoBase = c.lanes > 2.5 ? laneW * 0.5 : laneW * 0.48;
    const egoLat = egoBase + c.lanePosition * (halfRoad - 1.2) + this.overtakeShift;

    const camBaseX = this.roadCenterX(this.simDist) + egoLat;
    const camSlopeX = this.roadCenterX(this.simDist + 1.0) - this.roadCenterX(this.simDist);
    const camBaseY = this.roadElevY(this.simDist);
    const camSlopeY = this.roadElevY(this.simDist + 1.0) - this.roadElevY(this.simDist);

    const targetLane = this.overtakeTimer >= 0 ? egoBase + this.overtakeShift : egoBase;
    const samples: ProjectedPathSample[] = [];
    const pt = new THREE.Vector3();

    const proj = (lat: number, dz: number): [number, number] => {
      const wz = this.simDist + dz;
      const rx = this.roadCenterX(wz) - camBaseX - camSlopeX * dz + lat;
      const ry = this.roadElevY(wz) - camBaseY - camSlopeY * dz + 0.08;
      pt.set(rx, ry, -dz).project(this.camera);
      let u = pt.x * 0.5 + 0.5;
      if (mirrorX) u = 1 - u;
      return [u, 0.5 - pt.y * 0.5];
    };

    for (let i = 0; i < 10; i++) {
      const dz = 6 + i * 5.2;
      const [lx, y] = proj(targetLane - 1.05, dz);
      const [rx] = proj(targetLane + 1.05, dz);
      const [cx] = proj(targetLane, dz);
      samples.push({ leftX: lx, rightX: rx, centerX: cx, y });
    }
    return samples;
  }
}
