/**
 * @fileoverview Next-generation GPU WebGL 3D procedural highway, overtaking & volumetric fog simulator.
 * Features interactive ego overtaking maneuvers with realistic body-roll banking, AI passing cars,
 * 3D parallax roadside conifer trees, continuous steel W-beam guardrails, reflective curve chevrons,
 * micro-roughness wet asphalt puddle reflections, sculpted aerodynamic vehicles with tire spray wakes,
 * oncoming high-beam Mie glare, windshield raindrop refraction, and exact 3D ground-truth target projection.
 * @author Kaushik S <https://kaushikieee.dev>
 */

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
  /** Active ego maneuver phase. */
  phase: 'cruising' | 'pulling-out' | 'passing' | 'merging-back' | 'autopilot-takeover';
  /** Whether overtaking right now is safe given fog visibility, oncoming traffic, and road curves. */
  safeToOvertake: boolean;
  /** True while AI Autopilot is actively counter-steering & braking after an unsafe overtake. */
  takeoverActive: boolean;
  /** Plain-English ADAS overtaking advisory. */
  reason: string;
  /** Distance to nearest oncoming vehicle in meters (null if none). */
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
      fogPatchiness: 0.88,
      airlightLevel: 0.76,
      daylight: 0.58,
      curvature: 0.42,
      hills: 0.42,
      lanes: 2,
      wetAsphalt: 0.58,
      precipType: 0,
      precipIntensity: 0.0,
      wipers: 0,
      leadTraffic: 1,
      oncomingTraffic: 1,
      streetlamps: 0.22,
      headlightBeam: 0.6,
      roadFurniture: 1,
      hazardType: 4,
      sensorNoise: 0.14,
      cameraFov: 1.0,
      cameraHeight: 1.38,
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
      daylight: 0.64,
      curvature: 0.24,
      hills: 0.25,
      lanes: 4,
      wetAsphalt: 0.72,
      precipType: 0,
      precipIntensity: 0.0,
      wipers: 0,
      leadTraffic: 2,
      oncomingTraffic: 2,
      streetlamps: 0.74,
      headlightBeam: 0.48,
      roadFurniture: 1,
      hazardType: 0,
      sensorNoise: 0.12,
      cameraFov: 1.0,
      cameraHeight: 1.38,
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
    description: 'Rain-slicked midnight highway with blinding oncoming high-beams, wipers, and overtaking cars.',
    config: {
      speedKmh: 88,
      fogDensity: 0.48,
      fogPatchiness: 0.5,
      airlightLevel: 0.22,
      daylight: 0.05,
      curvature: 0.3,
      hills: 0.22,
      lanes: 4,
      wetAsphalt: 0.96,
      precipType: 1,
      precipIntensity: 0.74,
      wipers: 2,
      leadTraffic: 2,
      oncomingTraffic: 3,
      streetlamps: 0.92,
      headlightBeam: 0.78,
      roadFurniture: 1,
      hazardType: 0,
      sensorNoise: 0.24,
      cameraFov: 1.0,
      cameraHeight: 1.32,
      lanePosition: 0.0,
      windshieldDrops: 0.65,
      bridges: 1,
      aiOvertaking: 1,
    },
  },
  {
    id: 'alpine-whiteout',
    name: 'Highway Whiteout',
    shortCode: 'Whiteout',
    description: 'Extreme whiteout snowstorm on winding curves with a stalled car hidden ahead.',
    config: {
      speedKmh: 58,
      fogDensity: 0.86,
      fogPatchiness: 0.84,
      airlightLevel: 0.94,
      daylight: 0.92,
      curvature: 0.76,
      hills: 0.62,
      lanes: 2,
      wetAsphalt: 0.38,
      precipType: 2,
      precipIntensity: 0.8,
      wipers: 1,
      leadTraffic: 1,
      oncomingTraffic: 1,
      streetlamps: 0.16,
      headlightBeam: 0.65,
      roadFurniture: 1,
      hazardType: 1,
      sensorNoise: 0.16,
      cameraFov: 1.04,
      cameraHeight: 1.44,
      lanePosition: 0.0,
      windshieldDrops: 0.25,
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
      fogDensity: 0.74,
      fogPatchiness: 0.78,
      airlightLevel: 0.62,
      daylight: 0.42,
      curvature: 0.22,
      hills: 0.18,
      lanes: 2,
      wetAsphalt: 0.6,
      precipType: 1,
      precipIntensity: 0.28,
      wipers: 1,
      leadTraffic: 1,
      oncomingTraffic: 1,
      streetlamps: 0.55,
      headlightBeam: 0.64,
      roadFurniture: 1,
      hazardType: 2,
      sensorNoise: 0.16,
      cameraFov: 1.0,
      cameraHeight: 1.38,
      lanePosition: 0.0,
      windshieldDrops: 0.22,
      bridges: 0,
      aiOvertaking: 0,
    },
  },
];

export function createSimulatorConfig(
  scenario: SyntheticSceneMode = 'interstate-fog'
): SimulatorConfig {
  const preset = SIMULATOR_PRESETS.find((p) => p.id === scenario) ?? SIMULATOR_PRESETS[0];
  return {
    scenario: preset.id,
    paused: false,
    ...preset.config,
  };
}

const VS_SIM = `
attribute vec2 p;
varying vec2 vUv;
void main() {
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

const FS_SIM = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

varying vec2 vUv;

uniform vec2 uRes;
uniform float uTime;
uniform float uDist;
uniform float uFogDensity;
uniform float uFogPatch;
uniform float uAirlight;
uniform float uDaylight;
uniform float uCurvature;
uniform float uHills;
uniform float uLanes;
uniform float uWet;
uniform float uPrecipType;
uniform float uPrecipInt;
uniform float uWipers;
uniform float uLeadCount;
uniform float uOncomingCount;
uniform float uStreetlamps;
uniform float uHeadlight;
uniform float uFurniture;
uniform float uHazard;
uniform float uNoise;
uniform float uFov;
uniform float uCamH;
uniform float uLanePos;
uniform float uDrops;
uniform float uBridges;
uniform float uOvertakeShift;
uniform float uCameraRoll;
uniform float uAccelPitch;
uniform float uAiPasser;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash12(i + vec2(0.0, 0.0)), hash12(i + vec2(1.0, 0.0)), u.x),
    mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    s += a * vnoise(p);
    p = rot * p * 2.03 + vec2(13.1, 7.7);
    a *= 0.5;
  }
  return s;
}

float roadCenterX(float wz) {
  return uCurvature * (sin(wz * 0.016) * 13.0 + cos(wz * 0.0062) * 19.0);
}

float roadElevY(float wz) {
  return uHills * (sin(wz * 0.013) * 1.85 + cos(wz * 0.0075) * 1.15);
}

float sdRoundBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

float sdTrapezoid(vec2 p, float r1, float r2, float he) {
  vec2 k1 = vec2(r2, he);
  vec2 k2 = vec2(r2 - r1, 2.0 * he);
  p.x = abs(p.x);
  vec2 ca = vec2(p.x - min(p.x, (p.y < 0.0) ? r1 : r2), abs(p.y) - he);
  vec2 cb = p - k1 + k2 * clamp(dot(k1 - p, k2) / max(1e-5, dot(k2, k2)), 0.0, 1.0);
  float s = (cb.x < 0.0 && ca.y < 0.0) ? -1.0 : 1.0;
  return s * sqrt(min(dot(ca, ca), dot(cb, cb)));
}

// Segment distance for continuous 3D W-beam guardrails
float sdSegment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(1e-6, dot(ba, ba)), 0.0, 1.0);
  return length(pa - ba * h);
}

vec2 projectPoint(
  float latX,
  float heightY,
  float dz,
  float horizonY,
  float camBaseX,
  float camSlopeX,
  float camBaseY,
  float camSlopeY,
  float camH
) {
  float wz = uDist + dz;
  float rx = roadCenterX(wz) - camBaseX - camSlopeX * dz;
  float ry = roadElevY(wz) - camBaseY - camSlopeY * dz;
  float sx = (rx + latX) / (dz * uFov);
  float sy = horizonY + (ry + heightY - camH) / (dz * uFov);
  return vec2(sx, sy);
}

// Height-stratified volumetric Koschmieder fog transmittance
float fogTransmittance(float dz, vec2 screenPos, float heightMeters) {
  float beta = 0.003 + pow(uFogDensity, 1.45) * 0.072;
  float heightStrat = exp(-max(0.0, heightMeters) * 0.06 * (0.4 + uFogPatch));
  float mistWave = fbm(vec2(screenPos.x * 2.1 + uTime * 0.075, heightMeters * 0.25 + screenPos.y * 3.0 - uTime * 0.03));
  float mistMod = mix(1.0, (0.45 + 1.28 * mistWave) * (0.72 + 0.45 * heightStrat), uFogPatch);
  return exp(-beta * dz * mistMod);
}

vec3 computeWindshieldDroplets(vec2 uv, vec2 sc) {
  if (uDrops <= 0.005) return vec3(0.0);
  float wiperClear = 1.0;
  if (uWipers > 0.5) {
    float freq = uWipers > 1.5 ? 4.4 : 2.0;
    float phase = fract(uTime * freq / 6.28318);
    float dArcL = length(sc - vec2(-0.42, -0.54));
    float dArcR = length(sc - vec2( 0.16, -0.54));
    if (dArcL < 0.72 || dArcR < 0.72) {
      wiperClear = 0.18 + 0.82 * pow(phase, 0.7);
    }
  }
  vec2 offset = vec2(0.0);
  float spec = 0.0;
  for (int layer = 0; layer < 2; layer++) {
    float scale = layer == 0 ? 18.0 : 32.0;
    vec2 p = uv * vec2(scale * (uRes.x / max(1.0, uRes.y)), scale);
    p.y += uTime * (layer == 0 ? 0.45 : 0.9);
    vec2 cell = floor(p);
    vec2 f = fract(p) - 0.5;
    vec2 rnd = hash22(cell + float(layer) * 19.7);
    if (rnd.x > 1.0 - uDrops * 0.34 * wiperClear) {
      vec2 center = (rnd - 0.5) * 0.48;
      vec2 d = f - center;
      d.y *= 0.72;
      float r = 0.16 + 0.12 * rnd.y;
      float len = length(d);
      if (len < r) {
        float m = smoothstep(r, r * 0.2, len);
        offset += d * m * (layer == 0 ? 0.018 : 0.01);
        spec += smoothstep(r * 0.7, r * 0.1, length(d - vec2(-0.04, 0.05))) * m * 0.35;
      }
    }
  }
  return vec3(offset, spec);
}

// ACES-inspired photographic tone roll-off so headlights & streetlamps look natural
vec3 filmicTone(vec3 x) {
  return (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);
}

void main() {
  float aspect = uRes.x / max(1.0, uRes.y);
  vec2 scRaw = (vUv - 0.5) * vec2(aspect, 1.0);

  // Subtle realistic steering banking roll during curves & overtaking lane changes
  float cr = cos(uCameraRoll);
  float sr = sin(uCameraRoll);
  vec2 scRolled = mat2(cr, -sr, sr, cr) * scRaw;

  vec3 dropInfo = computeWindshieldDroplets(vUv, scRaw);
  vec2 sc = scRolled + dropInfo.xy;

  float speedNorm = clamp(uDist > 0.0 ? 1.0 : 0.0, 0.0, 1.0);
  float bob = (sin(uTime * 11.2) * 0.0013 + sin(uTime * 3.6) * 0.0018) * speedNorm;
  float camH = uCamH + bob;
  float laneW = 3.55;
  float halfRoad = uLanes * 0.5 * laneW;
  float egoBase = uLanes > 2.5 ? laneW * 0.5 : laneW * 0.48;
  // Combine manual lane offset + interactive overtaking lateral shift (meters)
  float egoLaneOffset = egoBase + uLanePos * (halfRoad - 1.2) + uOvertakeShift;

  float camBaseX = roadCenterX(uDist) + egoLaneOffset;
  float camSlopeX = (roadCenterX(uDist + 1.0) - roadCenterX(uDist));
  float camBaseY = roadElevY(uDist);
  float camSlopeY = (roadElevY(uDist + 1.0) - roadElevY(uDist));

  // Rich photographic atmospheric sky & twilight/mist color palette
  vec3 airCol = mix(vec3(0.045, 0.055, 0.082), vec3(0.84, 0.88, 0.92), uAirlight);
  vec3 skyZenith = mix(vec3(0.015, 0.025, 0.062), vec3(0.32, 0.44, 0.58), uDaylight);
  vec3 nightCityGlow = vec3(0.22, 0.14, 0.08) * (1.0 - uDaylight) * exp(-abs(sc.x) * 1.4);
  vec3 skyHorizon = mix(skyZenith + nightCityGlow, airCol, clamp(0.46 + uFogDensity * 0.54, 0.0, 1.0));

  float horizonY = clamp(0.045 + camSlopeY * 0.38 + bob * 0.75 - uAccelPitch * 0.015, -0.18, 0.24);

  // 1. SKY DOME & VOLUMETRIC OVERCAST CLOUDS
  float skyT = clamp((sc.y - horizonY) / 0.55, 0.0, 1.0);
  vec3 col = mix(skyHorizon, skyZenith, pow(skyT, 0.65));
  float cloudFbm = fbm(vec2(sc.x * 2.0 + uTime * 0.018, sc.y * 4.4 + 1.5));
  col = mix(col, mix(col * 0.78, airCol, 0.46), cloudFbm * 0.38 * (1.0 - skyT * 0.5));

  // 2. DISTANT BLUE-SLATE MOUNTAIN RIDGES & LUSH EVERGREEN HORIZON FOREST
  float panShift = camSlopeX * 2.6 + uDist * 0.0007;
  float farRidge = horizonY + 0.042 + 0.095 * fbm(vec2(sc.x * 2.2 + panShift * 0.35, 2.7)) - 0.022;
  if (sc.y < farRidge && sc.y >= horizonY - 0.012) {
    float tFar = fogTransmittance(165.0, sc, 12.0);
    vec3 ridgeCol = mix(vec3(0.025, 0.036, 0.058), vec3(0.16, 0.21, 0.28), uDaylight);
    col = mix(airCol, ridgeCol, tFar);
  }
  float pineNoise = vnoise(vec2(sc.x * 54.0 + panShift * 3.2, 1.4));
  float nearTrees = horizonY + 0.016 + 0.044 * fbm(vec2(sc.x * 8.6 + panShift * 1.05, 5.9)) + 0.015 * pineNoise;
  if (sc.y < nearTrees && sc.y >= horizonY - 0.015) {
    float tTree = fogTransmittance(78.0, sc, 5.0);
    vec3 treeCol = mix(vec3(0.012, 0.024, 0.018), vec3(0.055, 0.125, 0.072), uDaylight);
    col = mix(airCol, treeCol, tTree);
  }

  float pixelDz = 260.0;
  float wetSpecAccumulator = 0.0;
  float asphaltRoughJitter = 0.0;

  // 3. 3D CURVED HILLY ASPHALT, TAR SEAMS, WET PUDDLE REFLECTIONS & PAINT
  float belowH = horizonY - sc.y;
  if (belowH > 0.0018) {
    float dz = clamp(camH / (belowH * uFov), 1.8, 240.0);
    for (int it = 0; it < 3; it++) {
      float wzTmp = uDist + dz;
      float relY = (roadElevY(wzTmp) - camBaseY - camSlopeY * dz) - camH;
      float targetDz = clamp(-relY / max(0.0018, (horizonY - sc.y) * uFov), 1.8, 240.0);
      dz = mix(dz, targetDz, 0.62);
    }
    pixelDz = dz;

    float wz = uDist + dz;
    float curveX = roadCenterX(wz) - camBaseX - camSlopeX * dz;
    float worldX = sc.x * dz * uFov - curveX;
    float pxMeters = max(0.022, (dz * uFov) / max(320.0, uRes.y) * 1.3);

    float macroGrain = fbm(vec2(worldX * 0.42, wz * 0.11));
    float microGrain = vnoise(vec2(worldX * 7.5, wz * 3.2));
    float fineGrain = vnoise(vec2(worldX * 22.0, wz * 9.5));
    float puddleNoise = fbm(vec2(worldX * 0.36 + 3.8, wz * 0.075));
    float wetness = uWet * smoothstep(0.22, 0.72, puddleNoise + uWet * 0.40);
    asphaltRoughJitter = (microGrain - 0.5) * 0.018;

    // Mossy green roadside embankment & cool slate-blue wet tarmac
    vec3 shoulderCol = mix(vec3(0.018, 0.030, 0.020), vec3(0.095, 0.148, 0.078), uDaylight);
    shoulderCol *= 0.68 + 0.58 * macroGrain;

    vec3 tarmacCol = mix(vec3(0.020, 0.024, 0.032), vec3(0.115, 0.126, 0.142), uDaylight);
    tarmacCol *= (0.76 + 0.24 * microGrain + 0.12 * fineGrain) * (1.0 - wetness * 0.38);

    // Subtle dark asphalt tar crack seam along lane joints
    float crack = smoothstep(0.045, 0.01, abs(fract(worldX / laneW + 0.03 * sin(wz * 0.25)) - 0.5));
    tarmacCol *= 1.0 - crack * 0.22;

    // Tire wear tracks
    float lanePhase = abs(fract((worldX + halfRoad) / laneW) - 0.5);
    float tireTrack = smoothstep(0.25, 0.14, abs(lanePhase - 0.21));
    tarmacCol *= 1.0 - tireTrack * 0.18;

    // Wet sky puddle mirror reflection broken up by asphalt micro-texture
    float puddleFresnel = mix(0.24, 0.72, smoothstep(8.0, 95.0, dz));
    tarmacCol = mix(tarmacCol, skyHorizon * (0.65 + 0.18 * microGrain), wetness * puddleFresnel * 0.68);

    // Painted Road Markings (Crisp White outer/lane lines + Highway Yellow Centerlines!)
    float whiteMark = 0.0;
    float yellowMark = 0.0;
    float paintWear = 0.80 + 0.20 * vnoise(vec2(worldX * 3.2, wz * 0.45));
    float edgeDist = min(abs(worldX + (halfRoad - 0.26)), abs(worldX - (halfRoad - 0.26)));
    whiteMark = max(whiteMark, smoothstep(0.11 + pxMeters, 0.035, edgeDist));

    if (uLanes > 2.5) {
      float dblC = min(abs(worldX - 0.14), abs(worldX + 0.14));
      yellowMark = max(yellowMark, smoothstep(0.085 + pxMeters, 0.028, dblC));
    } else {
      float dash2 = smoothstep(0.48, 0.52, fract(wz / 10.5)) * (1.0 - smoothstep(0.84, 0.88, fract(wz / 10.5)));
      yellowMark = max(yellowMark, dash2 * smoothstep(0.095 + pxMeters, 0.028, abs(worldX)));
    }

    float dash = smoothstep(0.46, 0.50, fract(wz / 11.0)) * (1.0 - smoothstep(0.84, 0.88, fract(wz / 11.0)));
    if (uLanes > 3.5) {
      whiteMark = max(whiteMark, dash * smoothstep(0.08 + pxMeters, 0.025, min(abs(worldX - laneW), abs(worldX + laneW))));
    }
    if (uLanes > 5.5) {
      whiteMark = max(whiteMark, dash * smoothstep(0.08 + pxMeters, 0.025, min(abs(worldX - laneW * 2.0), abs(worldX + laneW * 2.0))));
    }

    float mark = max(whiteMark, yellowMark);

    // Reflective amber/white cat's-eye road studs
    float studGlow = 0.0;
    if (uFurniture > 0.5) {
      float studZ = abs(fract(wz / 14.0) - 0.5) * 14.0;
      float studX = min(min(abs(worldX), abs(worldX - (halfRoad - 0.26))), abs(worldX + (halfRoad - 0.26)));
      if (uLanes > 3.5) studX = min(studX, min(abs(worldX - laneW), abs(worldX + laneW)));
      studGlow = smoothstep(0.14 + pxMeters, 0.02, studX) * smoothstep(0.28 + pxMeters, 0.04, studZ);
      studGlow *= (0.45 + 0.95 * uHeadlight) * exp(-dz * 0.021);
    }

    vec3 whitePaint = mix(vec3(0.58, 0.60, 0.64), vec3(0.96, 0.97, 0.98), uDaylight) * paintWear;
    vec3 yellowPaint = mix(vec3(0.68, 0.48, 0.08), vec3(0.98, 0.78, 0.14), uDaylight) * paintWear;
    tarmacCol = mix(tarmacCol, whitePaint, whiteMark * 0.92);
    tarmacCol = mix(tarmacCol, yellowPaint, yellowMark * 0.94);
    tarmacCol += vec3(1.0, 0.86, 0.48) * studGlow * 0.92;

    // Own vehicle warm-white dual low-beam headlight cones on asphalt
    float beamL = exp(-pow((worldX - (egoLaneOffset - 0.7)) / (2.5 + dz * 0.14), 2.0));
    float beamR = exp(-pow((worldX - (egoLaneOffset + 0.7)) / (2.5 + dz * 0.14), 2.0));
    float beamDepth = exp(-dz * 0.028) * smoothstep(1.8, 6.0, dz);
    tarmacCol += (vec3(0.24, 0.25, 0.27) + vec3(0.45, 0.46, 0.48) * mark) * (beamL + beamR) * 0.65 * beamDepth * uHeadlight * (1.22 - uDaylight * 0.65);

    // Warm Golden-Amber Sodium Streetlamp pools on wet & dry asphalt
    if (uStreetlamps > 0.01) {
      float lampSpacing = 44.0;
      float lampPhaseZ = (fract(wz / lampSpacing) - 0.5) * lampSpacing;
      float lampPool = exp(-(lampPhaseZ * lampPhaseZ) / 60.0) * exp(-(worldX * worldX) / (halfRoad * halfRoad * 1.35));
      tarmacCol += vec3(1.0, 0.68, 0.30) * (0.24 + 0.48 * wetness * (0.7 + 0.6 * microGrain)) * lampPool * uStreetlamps * (1.2 - uDaylight * 0.55);
    }

    float roadMask = 1.0 - smoothstep(halfRoad - pxMeters, halfRoad + pxMeters * 2.0, abs(worldX));
    vec3 groundCol = mix(shoulderCol, tarmacCol, roadMask);

    if (uFurniture > 0.5) {
      float railFoot = smoothstep(0.32 + pxMeters, 0.04, abs(abs(worldX) - (halfRoad + 1.1)));
      groundCol *= 1.0 - railFoot * 0.38;
    }

    float tGround = fogTransmittance(dz, sc, 0.0);
    col = mix(airCol, groundCol, tGround);
    wetSpecAccumulator = wetness * roadMask;
  }

  // 4. 3D PARALLAX ROADSIDE CONIFER TREES (near-field depth rush on both verges)
  {
    float treeStep = 22.0;
    float baseTree = floor(uDist / treeStep);
    for (int i = 7; i >= 1; i--) {
      float idx = baseTree + float(i);
      float wzTree = idx * treeStep;
      float dz = wzTree - uDist;
      if (dz < 4.5 || dz > 140.0) continue;
      float scale = 1.0 / (dz * uFov);
      float tTr = fogTransmittance(dz, sc, 3.0);

      for (int side = 0; side < 2; side++) {
        float sgn = side == 0 ? -1.0 : 1.0;
        float jitter = hash12(vec2(idx, float(side) * 7.3));
        if (jitter < 0.25) continue;
        float tx = sgn * (halfRoad + 4.8 + jitter * 7.5);
        vec2 bp = projectPoint(tx, 0.0, dz, horizonY, camBaseX, camSlopeX, camBaseY, camSlopeY, camH);
        vec2 pr = sc - bp;
        float treeH = (7.0 + jitter * 5.0) * scale;
        float trunkW = max(0.0015, 0.22 * scale);

        if (pr.y >= 0.0 && pr.y <= treeH && abs(pr.x) < treeH * 0.34) {
          float hFrac = pr.y / max(0.001, treeH);
          // Tiered conifer pine boughs
          float tiers = 0.28 * (1.0 - hFrac) * (0.72 + 0.36 * fract(hFrac * 5.0));
          bool inFoliage = hFrac > 0.14 && abs(pr.x) < tiers * treeH;
          bool inTrunk = hFrac <= 0.22 && abs(pr.x) < trunkW;
          if (inFoliage || inTrunk) {
            vec3 foliageCol = inTrunk
              ? mix(vec3(0.03, 0.022, 0.016), vec3(0.16, 0.11, 0.07), uDaylight)
              : mix(vec3(0.012, 0.028, 0.016), vec3(0.055, 0.145, 0.068), uDaylight);
            foliageCol *= 0.72 + 0.45 * (pr.x / max(0.001, tiers * treeH) + 0.5);
            col = mix(airCol, foliageCol, tTr);
          }
        }
      }
    }
  }

  // 5. CONTINUOUS 3D STEEL W-BEAM GUARDRAILS, DELINEATOR POSTS & CURVE CHEVRONS
  if (uFurniture > 0.5) {
    float postStep = 14.0;
    float basePost = floor(uDist / postStep);
    for (int i = 9; i >= 1; i--) {
      float wzPost = (basePost + float(i)) * postStep;
      float wzNext = wzPost + postStep;
      float dz = wzPost - uDist;
      float dzNext = wzNext - uDist;
      if (dz < 2.8 || dz > 135.0) continue;
      float scale = 1.0 / (dz * uFov);
      float tPost = fogTransmittance(dz, sc, 0.65);

      for (int side = 0; side < 2; side++) {
        float sgn = side == 0 ? -1.0 : 1.0;
        float px = sgn * (halfRoad + 1.12);
        vec2 bp = projectPoint(px, 0.0, dz, horizonY, camBaseX, camSlopeX, camBaseY, camSlopeY, camH);
        vec2 railA = projectPoint(px, 0.64, dz, horizonY, camBaseX, camSlopeX, camBaseY, camSlopeY, camH);
        vec2 railB = projectPoint(px, 0.64, dzNext, horizonY, camBaseX, camSlopeX, camBaseY, camSlopeY, camH);

        // Continuous metallic W-beam rail span
        float railHalfH = max(0.0018, 0.14 * scale);
        float dRail = sdSegment(sc, railA, railB);
        if (dRail < railHalfH) {
          float metallic = 0.75 + 0.35 * smoothstep(railHalfH, 0.0, dRail);
          vec3 railCol = mix(vec3(0.08), vec3(0.42), uDaylight) * metallic;
          col = mix(airCol, railCol, tPost);
        }

        // Vertical post + retro-reflective marker tab
        vec2 pr = sc - bp;
        float postW = max(0.0014, 0.10 * scale);
        float postH = 0.92 * scale;
        if (pr.y >= 0.0 && pr.y <= postH && abs(pr.x) < postW) {
          vec3 pCol = mix(vec3(0.06), vec3(0.32), uDaylight);
          if (pr.y > postH * 0.68 && pr.y < postH * 0.88) {
            pCol = vec3(0.96) * (0.45 + 0.88 * uHeadlight);
          }
          col = mix(airCol, pCol, tPost);
        }

        // Curve Warning Chevron Board on outer bend when curvature is significant
        float curveRate = roadCenterX(wzPost + 6.0) - 2.0 * roadCenterX(wzPost) + roadCenterX(wzPost - 6.0);
        if (abs(curveRate) > 0.14 && sign(curveRate) == -sgn && mod(basePost + float(i), 2.0) < 0.5) {
          vec2 chC = projectPoint(px + sgn * 0.35, 1.35, dz, horizonY, camBaseX, camSlopeX, camBaseY, camSlopeY, camH);
          vec2 chHalf = vec2(0.34, 0.42) * scale;
          if (sdRoundBox(sc - chC, chHalf, 0.03 * scale) < 0.0) {
            vec2 lp = (sc - chC) / max(vec2(0.001), chHalf);
            float chev = step(abs(lp.x * sgn - abs(lp.y) * 0.85 + 0.2), 0.28);
            vec3 chCol = mix(vec3(0.06), vec3(0.98, 0.78, 0.08), chev) * (0.5 + 0.75 * uHeadlight);
            col = mix(airCol, chCol, tPost);
          }
        }
      }
    }
  }

  // 6. OVERHEAD STREETLAMPS, VOLUMETRIC MIE SHAFTS & HIGHWAY OVERPASSES
  if (uStreetlamps > 0.01 || uBridges > 0.5) {
    float lampSpacing = 44.0;
    float baseIdx = floor(uDist / lampSpacing);
    for (int i = 5; i >= 1; i--) {
      float wzLamp = (baseIdx + float(i)) * lampSpacing;
      float dz = wzLamp - uDist;
      if (dz < 3.5 || dz > 195.0) continue;
      float tLamp = fogTransmittance(dz, sc, 5.5);
      float scale = 1.0 / (dz * uFov);

      if (uBridges > 0.5 && mod(baseIdx + float(i), 3.0) < 0.5) {
        vec2 gL = projectPoint(-(halfRoad + 2.2), 5.8, dz, horizonY, camBaseX, camSlopeX, camBaseY, camSlopeY, camH);
        vec2 gR = projectPoint( (halfRoad + 2.2), 5.8, dz, horizonY, camBaseX, camSlopeX, camBaseY, camSlopeY, camH);
        vec2 pilL = projectPoint(-(halfRoad + 1.8), 0.0, dz, horizonY, camBaseX, camSlopeX, camBaseY, camSlopeY, camH);
        vec2 pilR = projectPoint( (halfRoad + 1.8), 0.0, dz, horizonY, camBaseX, camSlopeX, camBaseY, camSlopeY, camH);
        float deckH = max(0.004, 0.85 * scale);
        float pilW = max(0.0025, 0.45 * scale);
        vec3 concrete = mix(vec3(0.032), vec3(0.22), uDaylight);

        if ((abs(sc.x - pilL.x) < pilW && sc.y >= pilL.y && sc.y <= gL.y) ||
            (abs(sc.x - pilR.x) < pilW && sc.y >= pilR.y && sc.y <= gR.y)) {
          col = mix(airCol, concrete * 0.85, tLamp);
        }
        if (sc.x >= gL.x && sc.x <= gR.x && abs(sc.y - gL.y) < deckH) {
          col = mix(airCol, concrete, tLamp);
        }
        vec2 signC = projectPoint(halfRoad * 0.36, 5.95, dz, horizonY, camBaseX, camSlopeX, camBaseY, camSlopeY, camH);
        vec2 signHalf = vec2(2.7, 0.92) * scale;
        float sdS = sdRoundBox(sc - signC, signHalf, 0.06 * scale);
        if (sdS < 0.0) {
          float border = smoothstep(-0.14 * scale, -0.04 * scale, sdS);
          vec3 signCol = mix(vec3(0.02, 0.14, 0.08), vec3(0.04, 0.38, 0.20), uDaylight);
          signCol = mix(signCol, vec3(0.95), border * 0.88);
          vec2 ls = (sc - signC) / max(vec2(0.001), signHalf);
          float txt = step(abs(ls.y - 0.22), 0.14) * step(abs(ls.x), 0.68)
                    + step(abs(ls.y + 0.22), 0.11) * step(abs(ls.x + 0.14), 0.42);
          signCol = mix(signCol, vec3(0.96), clamp(txt, 0.0, 1.0) * 0.78);
          col = mix(airCol, signCol, tLamp);
        }
      }

      if (uStreetlamps > 0.01) {
        for (int side = 0; side < 2; side++) {
          float sgn = side == 0 ? -1.0 : 1.0;
          float poleX = sgn * (halfRoad + 1.45);
          vec2 baseP = projectPoint(poleX, 0.0, dz, horizonY, camBaseX, camSlopeX, camBaseY, camSlopeY, camH);
          vec2 topP = projectPoint(poleX, 8.2, dz, horizonY, camBaseX, camSlopeX, camBaseY, camSlopeY, camH);
          vec2 bulbP = projectPoint(sgn * (halfRoad - 0.55), 7.85, dz, horizonY, camBaseX, camSlopeX, camBaseY, camSlopeY, camH);

          float poleW = max(0.0012, 0.14 * scale);
          if (sc.y >= baseP.y && sc.y <= topP.y && abs(sc.x - baseP.x) < poleW) {
            col = mix(airCol, mix(vec3(0.03), vec3(0.18), uDaylight), tLamp);
          }
          if (sc.x >= min(topP.x, bulbP.x) && sc.x <= max(topP.x, bulbP.x) && abs(sc.y - topP.y) < poleW * 0.85) {
            col = mix(airCol, mix(vec3(0.03), vec3(0.18), uDaylight), tLamp);
          }

          vec2 dBulb = sc - bulbP;
          float dLen = length(dBulb);
          float coreR = max(0.0028, 0.30 * scale);
          float haloR = max(0.028, (3.2 + 5.8 * uFogDensity) * scale);
          float core = exp(-(dLen * dLen) / (coreR * coreR));
          float coneDx = abs(dBulb.x) / max(0.012, -dBulb.y + 0.03);
          float cone = smoothstep(1.15, 0.12, coneDx) * smoothstep(0.01, -0.018, dBulb.y) * smoothstep(-haloR * 2.4, -0.01, dBulb.y);
          float halo = exp(-dLen / haloR) * (0.28 + 0.68 * uFogDensity);
          float energy = uStreetlamps * (1.08 - uDaylight * 0.45) * (0.24 + 0.76 * tLamp);
          col += vec3(1.0, 0.74, 0.36) * (core * 1.2 + halo * 0.44 + cone * 0.26 * uFogDensity) * energy;
        }
      }
    }
  }

  // 7. LEAD TRAFFIC + AI OVERTAKING PASSER CAR (back-to-front)
  for (int i = 0; i < 5; i++) {
    bool isPasser = (i == 4);
    if (!isPasser && float(i) >= uLeadCount - 0.1) continue;
    if (isPasser && uAiPasser < 0.5) continue;

    float dz = 0.0;
    bool isTruck = false;
    float laneSlot = egoBase;

    if (isPasser) {
      // Fast passing sedan sweeps past from behind on adjacent left/passing lane and recedes into fog
      float pCycle = fract(uTime * 0.085 + 0.12);
      if (pCycle < 0.22) continue; // brief gap between passing cars
      float pNorm = (pCycle - 0.22) / 0.78;
      dz = mix(4.2, 135.0, pow(pNorm, 1.55));
      // Smoothly pulls back into right lane far ahead after passing!
      float mergeRight = smoothstep(0.55, 0.85, pNorm);
      float passLane = uLanes > 2.5 ? laneW * 1.5 : -laneW * 0.52;
      laneSlot = mix(passLane, egoBase, mergeRight);
      isTruck = false;
    } else {
      float slot = 3.0 - float(i);
      dz = 18.0 + slot * 20.0 + sin(uTime * (0.32 + float(i) * 0.12) + float(i) * 2.3) * 5.0;
      isTruck = (i == 0 || i == 2);
      laneSlot = mod(float(i), 2.0) < 0.5 ? egoBase : (uLanes > 2.5 ? laneW * 1.5 : egoBase);
      if (uLanes < 2.5) laneSlot = egoBase;
    }

    if (dz < 3.5 || dz > 145.0) continue;

    float scale = 1.0 / (dz * uFov);
    float vehW = isTruck ? 2.52 : 1.94;
    float vehH = isTruck ? 3.65 : 1.46;

    vec2 baseC = projectPoint(laneSlot, 0.0, dz, horizonY, camBaseX, camSlopeX, camBaseY, camSlopeY, camH);
    float tVeh = fogTransmittance(dz, sc, 1.2);
    vec2 pRel = sc - baseC;

    // Wet tire wake spray mist kicking up behind rear wheels
    if (uWet > 0.15) {
      float sprayW = vehW * 0.78 * scale;
      float sprayH = (isTruck ? 1.85 : 1.05) * scale;
      vec2 spUv = (pRel - vec2(0.0, sprayH * 0.45)) / max(vec2(0.001), vec2(sprayW, sprayH));
      float spEnv = exp(-dot(spUv, spUv) * 1.75);
      float spNoise = fbm(spUv * 3.6 + vec2(0.0, uTime * 4.2 + float(i)));
      col = mix(col, airCol * 1.04, clamp(spEnv * spNoise * uWet * 0.5 * tVeh, 0.0, 0.55));
    }

    // Textured wet-asphalt taillight reflection streaks
    if (wetSpecAccumulator > 0.02 && sc.y < baseC.y && pixelDz < dz + 14.0) {
      float dy = baseC.y - sc.y;
      float streakW = max(0.004, 0.24 * scale);
      float sxJ = sc.x + asphaltRoughJitter;
      float lx1 = abs(sxJ - (baseC.x - vehW * 0.38 * scale));
      float lx2 = abs(sxJ - (baseC.x + vehW * 0.38 * scale));
      float streak = (exp(-(lx1 * lx1) / (streakW * streakW)) + exp(-(lx2 * lx2) / (streakW * streakW)))
                   * exp(-dy * 12.5) * wetSpecAccumulator;
      col += vec3(0.95, 0.28, 0.20) * streak * 0.62 * (0.3 + 0.7 * tVeh);
    }

    float shadow = exp(-pow(pRel.x / (vehW * 0.58 * scale), 2.0) - pow((pRel.y + 0.02 * scale) / (0.14 * scale), 2.0));
    if (sc.y <= baseC.y + 0.08 * scale) {
      col *= 1.0 - shadow * 0.64 * tVeh;
    }

    float bodyMask = 0.0;
    vec3 bodyShade = mix(vec3(0.045), vec3(0.24), uDaylight);

    float tireL = sdRoundBox(pRel - vec2(-vehW * 0.40, 0.24) * scale, vec2(0.18, 0.24) * scale, 0.04 * scale);
    float tireR = sdRoundBox(pRel - vec2( vehW * 0.40, 0.24) * scale, vec2(0.18, 0.24) * scale, 0.04 * scale);
    if (min(tireL, tireR) < 0.0) {
      bodyMask = 1.0;
      bodyShade = vec3(0.014);
    }

    if (isTruck) {
      float dBox = sdRoundBox(pRel - vec2(0.0, 2.05) * scale, vec2(vehW * 0.49, 1.55) * scale, 0.08 * scale);
      if (dBox < 0.0) {
        bodyMask = 1.0;
        float vGrad = clamp((pRel.y / max(0.001, vehH * scale)), 0.0, 1.0);
        bodyShade = mix(vec3(0.055), vec3(0.32), uDaylight) * (0.76 + 0.38 * vGrad);
        if (abs(pRel.x) < 0.03 * scale) bodyShade *= 0.62;
        if (abs(pRel.y - 0.85 * scale) < 0.06 * scale && abs(pRel.x) < vehW * 0.44 * scale) {
          bodyShade = vec3(0.92) * (0.5 + 0.6 * uHeadlight);
        }
      }
    } else {
      float dLower = sdRoundBox(pRel - vec2(0.0, 0.60) * scale, vec2(vehW * 0.49, 0.35) * scale, 0.14 * scale);
      float dGreen = sdTrapezoid(pRel - vec2(0.0, 1.14) * scale, vehW * 0.44 * scale, vehW * 0.31 * scale, 0.26 * scale);
      if (min(dLower, dGreen) < 0.0) {
        bodyMask = 1.0;
        float vGrad = clamp((pRel.y / max(0.001, vehH * scale)), 0.0, 1.0);
        // Realistic distinct metallic car paint colors (burgundy, midnight blue, silver, slate)
        vec3 paintTint = isPasser
          ? vec3(0.55, 0.12, 0.14)
          : (i == 1 ? vec3(0.14, 0.22, 0.34) : vec3(0.32, 0.35, 0.38));
        bodyShade = mix(paintTint * 0.28, paintTint, uDaylight) * (0.72 + 0.48 * vGrad);
        if (abs(pRel.y - 0.92 * scale) < 0.06 * scale) bodyShade += skyHorizon * 0.16;
        float dGlass = sdTrapezoid(pRel - vec2(0.0, 1.15) * scale, vehW * 0.36 * scale, vehW * 0.26 * scale, 0.18 * scale);
        if (dGlass < 0.0) {
          bodyShade = mix(vec3(0.015), vec3(0.09), uDaylight) + skyHorizon * 0.14;
        }
        float dPlate = sdRoundBox(pRel - vec2(0.0, 0.56) * scale, vec2(0.22, 0.08) * scale, 0.01 * scale);
        if (dPlate < 0.0) bodyShade = mix(bodyShade, vec3(0.84), 0.72);
      }
    }

    if (bodyMask > 0.5) {
      col = mix(airCol, bodyShade, tVeh);
    }

    // Taillight cores + modern LED lightbar hint on passer + Mie fog halo
    float tailY = isTruck ? 0.96 : 0.82;
    vec2 tlP = baseC + vec2(-vehW * 0.39, tailY) * scale;
    vec2 trP = baseC + vec2( vehW * 0.39, tailY) * scale;
    float coreSz = max(0.0024, 0.13 * scale);
    float bloomSz = max(0.015, (1.2 + 2.5 * uFogDensity) * scale);
    float dTL = length(sc - tlP);
    float dTR = length(sc - trP);
    float tailCore = exp(-(dTL * dTL) / (coreSz * coreSz)) + exp(-(dTR * dTR) / (coreSz * coreSz));
    float tailBloom = (exp(-dTL / bloomSz) + exp(-dTR / bloomSz)) * (0.28 + 0.56 * uFogDensity);
    if (isPasser && abs(pRel.y - tailY * scale) < 0.04 * scale && abs(pRel.x) < vehW * 0.38 * scale) {
      tailCore += 0.55;
    }
    col += vec3(1.0, 0.22, 0.14) * (tailCore * 1.15 + tailBloom * 0.44) * (0.22 + 0.78 * tVeh);

    // Realistic blinking right turn-signal indicator on AI passing car as it merges back into lane!
    if (isPasser) {
      float pCycleSig = fract(uTime * 0.085 + 0.12);
      float pNormSig = (pCycleSig - 0.22) / 0.78;
      if (pNormSig > 0.48 && pNormSig < 0.88 && step(0.5, fract(uTime * 2.2)) > 0.5) {
        vec2 blinkP = baseC + vec2(vehW * 0.43, tailY) * scale;
        float dBl = length(sc - blinkP);
        float blGlow = exp(-(dBl * dBl) / max(1e-5, pow(0.14 * scale, 2.0))) + exp(-dBl / max(0.014, 1.3 * scale)) * 0.45;
        col += vec3(1.0, 0.65, 0.12) * blGlow * (0.3 + 0.7 * tVeh);
      }
    }
  }

  // 8. ONCOMING TRAFFIC WITH VOLUMETRIC MIE HEADLIGHT GLARE
  for (int i = 0; i < 3; i++) {
    if (float(i) >= uOncomingCount - 0.1) continue;
    float cycle = fract(uTime * 0.18 + float(i) * 0.37);
    float dz = mix(155.0, 9.5, cycle);
    float oppLane = -(laneW * 0.55 + (uLanes > 3.5 && i == 1 ? laneW : 0.0));
    float scale = 1.0 / (dz * uFov);
    float vehW = 1.90;
    vec2 baseC = projectPoint(oppLane, 0.0, dz, horizonY, camBaseX, camSlopeX, camBaseY, camSlopeY, camH);
    float tOnc = fogTransmittance(dz, sc, 1.0);

    vec2 pRel = sc - baseC;
    float dOnc = min(
      sdRoundBox(pRel - vec2(0.0, 0.58) * scale, vec2(vehW * 0.48, 0.34) * scale, 0.12 * scale),
      sdTrapezoid(pRel - vec2(0.0, 1.12) * scale, vehW * 0.42 * scale, vehW * 0.30 * scale, 0.25 * scale)
    );
    if (dOnc < 0.0) col = mix(airCol, vec3(0.024), tOnc);

    vec2 hlL = baseC + vec2(-vehW * 0.37, 0.68) * scale;
    vec2 hlR = baseC + vec2( vehW * 0.37, 0.68) * scale;
    float cR = max(0.0034, 0.17 * scale);
    float gR = max(0.025, (2.2 + 5.2 * uFogDensity) * scale);
    float dL = length(sc - hlL);
    float dR = length(sc - hlR);
    float beamCore = exp(-(dL * dL) / (cR * cR)) + exp(-(dR * dR) / (cR * cR));
    float beamHalo = (exp(-dL / gR) + exp(-dR / gR)) * (0.45 + 0.85 * uFogDensity);
    float flareL = exp(-abs(sc.y - hlL.y) / max(0.002, 0.055 * scale)) * exp(-abs(sc.x - hlL.x) / max(0.04, 2.3 * scale));
    float flareR = exp(-abs(sc.y - hlR.y) / max(0.002, 0.055 * scale)) * exp(-abs(sc.x - hlR.x) / max(0.04, 2.3 * scale));

    float nightBoost = mix(1.42, 0.56, uDaylight);
    col += vec3(0.84, 0.93, 1.0) * (beamCore * 1.48 + beamHalo * 0.64 + (flareL + flareR) * 0.34) * nightBoost * (0.28 + 0.72 * tOnc);

    if (wetSpecAccumulator > 0.02 && sc.y < baseC.y) {
      float dy = baseC.y - sc.y;
      float wStreak = max(0.005, 0.28 * scale + dy * 0.06);
      float sxJ = sc.x + asphaltRoughJitter * 1.4;
      float refl = (exp(-pow((sxJ - hlL.x) / wStreak, 2.0)) + exp(-pow((sxJ - hlR.x) / wStreak, 2.0)))
                 * exp(-dy * 7.2) * wetSpecAccumulator * nightBoost;
      col += vec3(0.84, 0.93, 1.0) * refl * 0.78 * (0.3 + 0.7 * tOnc);
    }
  }

  // 9. HIDDEN ROADSIDE HAZARD DRILLS (Stalled Car, Pedestrian, Cones, Two-Wheeler Rider)
  if (uHazard > 0.5) {
    float hzCycle = fract(uTime * 0.062 + 0.35);
    float hzDz = mix(76.0, 12.5, hzCycle);
    float scale = 1.0 / (hzDz * uFov);
    float tHz = fogTransmittance(hzDz, sc, 0.9);

    if (uHazard < 1.5) {
      vec2 hc = projectPoint(egoBase + 0.92, 0.0, hzDz, horizonY, camBaseX, camSlopeX, camBaseY, camSlopeY, camH);
      vec2 pr = sc - hc;
      float dCar = min(
        sdRoundBox(pr - vec2(0.0, 0.58) * scale, vec2(1.02, 0.36) * scale, 0.12 * scale),
        sdTrapezoid(pr - vec2(0.0, 1.10) * scale, 0.82 * scale, 0.58 * scale, 0.24 * scale)
      );
      if (dCar < 0.0) col = mix(airCol, vec3(0.022), tHz);
      if (step(0.5, fract(uTime * 1.6)) > 0.5) {
        vec2 fl = hc + vec2(-0.80, 0.68) * scale;
        vec2 fr = hc + vec2( 0.80, 0.68) * scale;
        float hg = exp(-length(sc - fl) / max(0.008, 0.62 * scale)) + exp(-length(sc - fr) / max(0.008, 0.62 * scale));
        col += vec3(0.96, 0.72, 0.25) * hg * 0.56 * tHz;
      }
    } else if (uHazard < 2.5) {
      float crossX = mix(halfRoad * 0.92, -halfRoad * 0.35, hzCycle);
      vec2 hc = projectPoint(crossX, 0.0, hzDz, horizonY, camBaseX, camSlopeX, camBaseY, camSlopeY, camH);
      vec2 pr = sc - hc;
      float torso = sdRoundBox(pr - vec2(0.0, 1.05) * scale, vec2(0.22, 0.40) * scale, 0.08 * scale);
      float head = length(pr - vec2(0.0, 1.62) * scale) - 0.13 * scale;
      float legL = sdRoundBox(pr - vec2(-0.09, 0.35) * scale, vec2(0.075, 0.35) * scale, 0.03 * scale);
      float legR = sdRoundBox(pr - vec2( 0.09, 0.35) * scale, vec2(0.075, 0.35) * scale, 0.03 * scale);
      if (min(min(torso, head), min(legL, legR)) < 0.0) col = mix(airCol, vec3(0.018), tHz);
    } else if (uHazard < 3.5) {
      for (int c = 3; c >= 0; c--) {
        float cdz = hzDz + float(c) * 4.6;
        float cScale = 1.0 / (cdz * uFov);
        float cX = egoBase + 1.15 - float(c) * 0.48;
        vec2 cc = projectPoint(cX, 0.0, cdz, horizonY, camBaseX, camSlopeX, camBaseY, camSlopeY, camH);
        vec2 pr = sc - cc;
        float hFrac = clamp(pr.y / max(0.001, 0.85 * cScale), 0.0, 1.0);
        float coneW = mix(0.22, 0.045, hFrac) * cScale;
        if (pr.y >= 0.0 && pr.y <= 0.85 * cScale && abs(pr.x) < coneW) {
          float band = step(0.44, hFrac) * step(hFrac, 0.68);
          vec3 coneCol = mix(vec3(0.96, 0.36, 0.06), vec3(0.98), band);
          col = mix(airCol, coneCol, fogTransmittance(cdz, sc, 0.3));
        }
      }
    } else {
      float riderX = egoBase + 0.65 + sin(uTime * 1.4) * 0.14;
      vec2 rc = projectPoint(riderX, 0.0, hzDz, horizonY, camBaseX, camSlopeX, camBaseY, camSlopeY, camH);
      vec2 pr = sc - rc;
      float wheel = sdRoundBox(pr - vec2(0.0, 0.32) * scale, vec2(0.11, 0.32) * scale, 0.05 * scale);
      float bike = sdRoundBox(pr - vec2(0.0, 0.68) * scale, vec2(0.24, 0.24) * scale, 0.08 * scale);
      float rider = sdRoundBox(pr - vec2(0.0, 1.14) * scale, vec2(0.25, 0.32) * scale, 0.10 * scale);
      float helmet = length(pr - vec2(0.0, 1.62) * scale) - 0.16 * scale;
      if (min(min(wheel, bike), min(rider, helmet)) < 0.0) col = mix(airCol, vec3(0.02), tHz);
      vec2 tl = rc + vec2(0.0, 0.72) * scale;
      float dtl = length(sc - tl);
      float core = exp(-(dtl * dtl) / max(1e-5, pow(0.09 * scale, 2.0)));
      float halo = exp(-dtl / max(0.012, (0.9 + 1.8 * uFogDensity) * scale)) * (0.25 + 0.55 * uFogDensity);
      col += vec3(1.0, 0.22, 0.14) * (core * 1.15 + halo * 0.42) * (0.24 + 0.76 * tHz);
    }
  }

  // 10. OWN HEADLIGHT FOG BACKSCATTER + DRIFTING LOW-LYING VOLUMETRIC MIST SHEETS
  if (uFogDensity > 0.12) {
    float mistBand = exp(-pow((sc.y - (horizonY - 0.06)) * 5.2, 2.0));
    float drift1 = fbm(vec2(sc.x * 2.6 - uTime * 0.22, sc.y * 5.0 + uDist * 0.015));
    float drift2 = fbm(vec2(sc.x * 4.4 + uTime * 0.16, sc.y * 7.5 - uDist * 0.02));
    col = mix(col, airCol * 1.03, mistBand * (drift1 * 0.55 + drift2 * 0.45) * uFogDensity * uFogPatch * 0.42);
  }
  if (uHeadlight > 0.01 && uFogDensity > 0.08) {
    float bs = exp(-pow(sc.x * 1.35, 2.0) - pow((sc.y + 0.24) * 2.2, 2.0));
    col = mix(col, airCol * 1.06, bs * uHeadlight * uFogDensity * 0.34);
  }

  // 11. PRECIPITATION (Rain Streaks / Swirling Snow)
  if (uPrecipType > 0.5 && uPrecipInt > 0.01) {
    float pAcc = 0.0;
    if (uPrecipType < 1.5) {
      for (int l = 0; l < 2; l++) {
        float lf = float(l) + 1.0;
        vec2 rp = scRaw * vec2(46.0 * lf, 7.2 * lf);
        rp.x += scRaw.y * 8.5 * lf;
        rp.y += uTime * (15.0 + 7.5 * lf);
        vec2 cell = floor(rp);
        vec2 f = fract(rp);
        if (hash12(cell + lf * 17.3) > 1.0 - uPrecipInt * 0.24) {
          pAcc += smoothstep(0.13, 0.0, abs(f.x - 0.5)) * smoothstep(0.0, 0.25, f.y) * smoothstep(1.0, 0.65, f.y) * (0.45 / lf);
        }
      }
      col += vec3(0.76) * pAcc * (0.35 + 0.65 * uAirlight);
    } else {
      for (int l = 0; l < 3; l++) {
        float lf = float(l) + 1.0;
        vec2 sp = scRaw * (13.5 * lf);
        sp.x += sin(uTime * 1.7 + sp.y * 0.4 + lf) * 1.25;
        sp.y += uTime * (3.0 + 2.3 * lf);
        vec2 cell = floor(sp);
        vec2 f = fract(sp) - 0.5;
        if (hash12(cell + lf * 31.7) > 1.0 - uPrecipInt * 0.28) {
          vec2 j = (hash22(cell + lf * 9.3) - 0.5) * 0.55;
          pAcc += smoothstep(0.15, 0.025, length(f - j)) * (0.58 / lf);
        }
      }
      col = mix(col, vec3(0.95), clamp(pAcc * 0.72, 0.0, 0.85));
    }
  }

  col += vec3(dropInfo.z) * (0.35 + 0.65 * uAirlight);

  // 12. ANIMATED WINDSHIELD WIPERS
  if (uWipers > 0.5) {
    float freq = uWipers > 1.5 ? 4.4 : 2.0;
    float sweep = 0.5 - 0.5 * cos(uTime * freq);
    float angle = mix(-1.22, 0.90, sweep);
    vec2 wDir = vec2(sin(angle), cos(angle));
    for (int w = 0; w < 2; w++) {
      vec2 pivot = vec2(w == 0 ? -0.42 : 0.16, -0.54);
      vec2 rel = scRaw - pivot;
      float proj = dot(rel, wDir);
      float perp = abs(dot(rel, vec2(-wDir.y, wDir.x)));
      if (proj > 0.06 && proj < 0.72 && perp < 0.0075) col = vec3(0.015);
    }
  }

  // 13. SUBTLE REALISTIC CAR HOOD EDGE, DASHBOARD COWL & WINDSHIELD GLASS SHEEN
  float glassSheen = smoothstep(0.6, 1.0, vUv.y) * 0.035;
  col += skyHorizon * glassSheen;
  float hoodCurve = -0.462 - 0.036 * scRaw.x * scRaw.x + bob * 1.8;
  if (scRaw.y < hoodCurve) {
    float hoodSheen = smoothstep(hoodCurve - 0.026, hoodCurve, scRaw.y);
    float hoodEdgeLine = smoothstep(0.005, 0.0, abs(scRaw.y - hoodCurve));
    vec3 hoodCol = vec3(0.016) + skyHorizon * (0.09 * hoodSheen + 0.12 * hoodEdgeLine);
    col = mix(col, hoodCol, smoothstep(hoodCurve + 0.003, hoodCurve - 0.003, scRaw.y));
  }

  // 14. PHOTOGRAPHIC TONE ROLL-OFF, SENSOR NOISE & VIGNETTE
  col = mix(col, filmicTone(col * 1.15), 0.32);
  if (uNoise > 0.001) {
    float n1 = hash12(vUv * uRes + fract(uTime * 61.7) * 197.0) - 0.5;
    float n2 = hash12(vUv * uRes + fract(uTime * 37.3 + 0.41) * 311.0) - 0.5;
    col += (n1 + n2) * uNoise * 0.12;
  }
  col *= 1.0 - dot(vUv - 0.5, vUv - 0.5) * 0.28;

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

export class SyntheticFogSimulator {
  public readonly canvas: HTMLCanvasElement;
  private gl: WebGLRenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};

  private config: SimulatorConfig;
  private lastTick = performance.now();
  private simTime = 0;
  private simDist = 0;

  // Interactive ego overtaking & AI Autopilot Takeover state
  private overtakeTimer = -1; // -1 = cruising, >= 0 active maneuver seconds
  private readonly overtakeDuration = 6.4;
  private takeoverTimer = -1; // >= 0 while AI Autopilot actively intervenes & counter-steers!
  private readonly takeoverDuration = 3.2;
  private takeoverStartShift = 0;
  private takeoverReason = '';
  private overtakeShift = 0;
  private cameraRoll = 0;
  private accelPitch = 0;

  constructor(width = 1280, height = 720, initialScenario: SyntheticSceneMode = 'interstate-fog') {
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;
    this.config = createSimulatorConfig(initialScenario);
    this.initGl();
  }

  private initGl(): void {
    const gl =
      this.canvas.getContext('webgl', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      }) || (this.canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);

    if (!gl) return;
    this.gl = gl;

    const compile = (type: number, src: string): WebGLShader => {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        throw new Error(`Simulator GLSL error: ${gl.getShaderInfoLog(sh)}`);
      }
      return sh;
    };

    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VS_SIM));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FS_SIM));
    gl.bindAttribLocation(prog, 0, 'p');
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error(`Simulator link error: ${gl.getProgramInfoLog(prog)}`);
    }
    this.program = prog;

    const uCount = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < uCount; i++) {
      const info = gl.getActiveUniform(prog, i);
      if (info) this.uniforms[info.name] = gl.getUniformLocation(prog, info.name);
    }

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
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
    return this.getConfig();
  }

  public updateConfig(patch: Partial<SimulatorConfig>): SimulatorConfig {
    this.config = { ...this.config, ...patch };
    return this.getConfig();
  }

  /**
   * Initiates an overtaking maneuver.
   * If overtaking is unsafe (oncoming car / dense blind fog / blind curve),
   * triggers an automatic AI AUTOPILOT TAKEOVER that counter-steers back to the safe lane and brakes!
   */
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
      // Begin brief unsafe drift, then Autopilot immediately seizes steering & brakes!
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

  /** Computes effective instantaneous speed (surge while overtaking, active braking during Autopilot Takeover). */
  public getEffectiveSpeedKmh(): number {
    if (this.config.paused) return 0;
    if (this.takeoverTimer >= 0) {
      const f = Math.min(1, this.takeoverTimer / this.takeoverDuration);
      const brakeDrop = Math.sin(f * Math.PI) * 28;
      return Math.max(22, Math.round(this.config.speedKmh - brakeDrop));
    }
    const surge =
      this.overtakeTimer >= 0
        ? Math.sin((this.overtakeTimer / this.overtakeDuration) * Math.PI) * 24
        : 0;
    return Math.round(this.config.speedKmh + surge);
  }

  /**
   * Evaluates real-time ADAS Safe-Overtaking status given oncoming vehicles, fog visibility,
   * and road curvature.
   */
  public getOvertakeStatus(): OvertakeStatus {
    const c = this.config;
    const beta = 0.003 + Math.pow(Math.min(1, Math.max(0, c.fogDensity)), 1.45) * 0.072;
    const visMeters = Math.round(2.996 / beta);

    // Find closest oncoming vehicle distance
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
      const effSpeed = this.getEffectiveSpeedKmh();
      this.simDist += (effSpeed / 3.6) * dt;

      // Update smooth S-curve overtaking or automatic AI Autopilot Takeover counter-steer + braking
      if (this.takeoverTimer >= 0) {
        this.takeoverTimer += dt;
        const f = this.takeoverTimer / this.takeoverDuration;
        if (f >= 1.0) {
          this.takeoverTimer = -1;
          this.overtakeShift = 0;
          this.accelPitch = 0;
        } else {
          // 0..0.18: brief driver drift toward passing lane -> 0.18..0.62: Autopilot counter-steers firmly back!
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
            this.cameraRoll * 0.8 + Math.max(-0.055, Math.min(0.055, -latVel * 0.008)) * 0.2;
          // Nose-dive braking pitch while Autopilot slows the vehicle
          this.accelPitch = -Math.sin(Math.min(1, f * 1.25) * Math.PI) * 1.15;
        }
      } else if (this.overtakeTimer >= 0) {
        this.overtakeTimer += dt;
        const f = this.overtakeTimer / this.overtakeDuration;
        if (f >= 1.0) {
          this.overtakeTimer = -1;
          this.overtakeShift = 0;
          this.accelPitch = 0;
        } else {
          // Shift left into adjacent passing lane (-3.4m) then merge smoothly back
          const smoothIn = Math.min(1, Math.max(0, f / 0.24));
          const smoothOut = Math.min(1, Math.max(0, (1 - f) / 0.26));
          const sIn = smoothIn * smoothIn * (3 - 2 * smoothIn);
          const sOut = smoothOut * smoothOut * (3 - 2 * smoothOut);
          const targetLat = this.config.lanes > 2.5 ? 3.55 : -3.45;
          const prevShift = this.overtakeShift;
          this.overtakeShift = targetLat * Math.min(sIn, sOut);
          const latVel = (this.overtakeShift - prevShift) / Math.max(0.008, dt);
          this.cameraRoll = this.cameraRoll * 0.85 + Math.max(-0.045, Math.min(0.045, -latVel * 0.007)) * 0.15;
          this.accelPitch = Math.sin(f * Math.PI) * 0.85;
        }
      } else {
        this.overtakeShift *= 0.88;
        this.accelPitch *= 0.9;
        // Subtle natural curve banking
        const cSlope = this.config.curvature * Math.cos(this.simDist * 0.016) * 0.014;
        this.cameraRoll = this.cameraRoll * 0.92 + cSlope * 0.08;
      }
    }

    const gl = this.gl;
    if (!gl || !this.program) return;

    const c = this.config;
    const u = this.uniforms;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(this.program);

    gl.uniform2f(u.uRes, this.canvas.width, this.canvas.height);
    gl.uniform1f(u.uTime, this.simTime);
    gl.uniform1f(u.uDist, this.simDist);
    gl.uniform1f(u.uFogDensity, c.fogDensity);
    gl.uniform1f(u.uFogPatch, c.fogPatchiness);
    gl.uniform1f(u.uAirlight, c.airlightLevel);
    gl.uniform1f(u.uDaylight, c.daylight);
    gl.uniform1f(u.uCurvature, c.curvature);
    gl.uniform1f(u.uHills, c.hills);
    gl.uniform1f(u.uLanes, c.lanes);
    gl.uniform1f(u.uWet, c.wetAsphalt);
    gl.uniform1f(u.uPrecipType, c.precipType);
    gl.uniform1f(u.uPrecipInt, c.precipIntensity);
    gl.uniform1f(u.uWipers, c.wipers);
    gl.uniform1f(u.uLeadCount, c.leadTraffic);
    gl.uniform1f(u.uOncomingCount, c.oncomingTraffic);
    gl.uniform1f(u.uStreetlamps, c.streetlamps);
    gl.uniform1f(u.uHeadlight, c.headlightBeam);
    gl.uniform1f(u.uFurniture, c.roadFurniture);
    gl.uniform1f(u.uHazard, c.hazardType);
    gl.uniform1f(u.uNoise, c.sensorNoise);
    gl.uniform1f(u.uFov, c.cameraFov);
    gl.uniform1f(u.uCamH, c.cameraHeight);
    gl.uniform1f(u.uLanePos, c.lanePosition);
    gl.uniform1f(u.uDrops, c.windshieldDrops);
    gl.uniform1f(u.uBridges, c.bridges);
    gl.uniform1f(u.uOvertakeShift, this.overtakeShift);
    gl.uniform1f(u.uCameraRoll, this.cameraRoll);
    gl.uniform1f(u.uAccelPitch, this.accelPitch);
    gl.uniform1f(u.uAiPasser, c.aiOvertaking);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /**
   * Computes exact 3D-projected screen-space bounding boxes for every real vehicle,
   * passing car, two-wheeler, pedestrian, or obstacle currently ahead.
   */
  public getProjectedTargets(mirrorX = false): DetectedVru[] {
    const c = this.config;
    const aspect = this.canvas.width / Math.max(1, this.canvas.height);
    const speedMs = this.getEffectiveSpeedKmh() / 3.6;

    const roadCenterX = (wz: number) =>
      c.curvature * (Math.sin(wz * 0.016) * 13.0 + Math.cos(wz * 0.0062) * 19.0);
    const roadElevY = (wz: number) =>
      c.hills * (Math.sin(wz * 0.013) * 1.85 + Math.cos(wz * 0.0075) * 1.15);

    const speedNorm = this.simDist > 0 ? 1 : 0;
    const bob = (Math.sin(this.simTime * 11.2) * 0.0013 + Math.sin(this.simTime * 3.6) * 0.0018) * speedNorm;
    const camH = c.cameraHeight + bob;
    const laneW = 3.55;
    const halfRoad = c.lanes * 0.5 * laneW;
    const egoBase = c.lanes > 2.5 ? laneW * 0.5 : laneW * 0.48;
    const egoLaneOffset = egoBase + c.lanePosition * (halfRoad - 1.2) + this.overtakeShift;

    const camBaseX = roadCenterX(this.simDist) + egoLaneOffset;
    const camSlopeX = roadCenterX(this.simDist + 1.0) - roadCenterX(this.simDist);
    const camBaseY = roadElevY(this.simDist);
    const camSlopeY = roadElevY(this.simDist + 1.0) - roadElevY(this.simDist);
    const horizonY = Math.min(
      0.24,
      Math.max(-0.18, 0.045 + camSlopeY * 0.38 + bob * 0.75 - this.accelPitch * 0.015)
    );

    const cr = Math.cos(-this.cameraRoll);
    const sr = Math.sin(-this.cameraRoll);

    const projectToViewport = (latX: number, heightY: number, dz: number): [number, number] => {
      const wz = this.simDist + dz;
      const rx = roadCenterX(wz) - camBaseX - camSlopeX * dz;
      const ry = roadElevY(wz) - camBaseY - camSlopeY * dz;
      const sx0 = (rx + latX) / (dz * c.cameraFov);
      const sy0 = horizonY + (ry + heightY - camH) / (dz * c.cameraFov);
      // Undo camera roll for exact screen alignment
      const sx = cr * sx0 - sr * sy0;
      const sy = sr * sx0 + cr * sy0;
      let u = sx / aspect + 0.5;
      if (mirrorX) u = 1 - u;
      const vTop = 0.5 - sy;
      return [u, vTop];
    };

    const targets: DetectedVru[] = [];
    let id = 1;

    const pushBox = (
      kind: VruKind,
      latX: number,
      widthM: number,
      heightM: number,
      dz: number
    ) => {
      if (dz < 5 || dz > 92) return;
      const [uLeft, vBot] = projectToViewport(latX - widthM * 0.5, 0, dz);
      const [uRight, vTop] = projectToViewport(latX + widthM * 0.5, heightM, dz);
      const x = Math.min(uLeft, uRight);
      const w = Math.abs(uRight - uLeft);
      const y = Math.min(vTop, vBot);
      const h = Math.abs(vBot - vTop);
      if (x + w < 0.02 || x > 0.98 || y + h < 0.05 || y > 0.95 || w < 0.012 || h < 0.018) return;

      const dist = Math.round(dz);
      const ttcSec = speedMs > 1.5 ? Number((dz / speedMs).toFixed(1)) : null;
      const isVru = kind === 'Pedestrian' || kind === 'Two-Wheeler';
      const urgent = dist <= (isVru ? 28 : 20) || (ttcSec !== null && ttcSec <= (isVru ? 2.8 : 2.0));

      targets.push({
        id: id++,
        kind,
        confidence: 1,
        x: Math.max(0, x),
        y: Math.max(0, y),
        w: Math.min(1, w),
        h: Math.min(1, h),
        distanceMeters: dist,
        ttcSec,
        urgent,
      });
    };

    // Lead vehicles
    for (let i = 0; i < Math.round(c.leadTraffic); i++) {
      const slot = 3.0 - i;
      const dz = 18.0 + slot * 20.0 + Math.sin(this.simTime * (0.32 + i * 0.12) + i * 2.3) * 5.0;
      const isTruck = i === 0 || i === 2;
      const laneSlot = i % 2 === 0 ? egoBase : c.lanes > 2.5 ? laneW * 1.5 : egoBase;
      pushBox('Vehicle', laneSlot, isTruck ? 2.55 : 1.96, isTruck ? 3.65 : 1.48, dz);
    }

    // AI Overtaking passing car
    if (c.aiOvertaking >= 0.5) {
      const pCycle = ((this.simTime * 0.085 + 0.12) % 1 + 1) % 1;
      if (pCycle >= 0.22) {
        const pNorm = (pCycle - 0.22) / 0.78;
        const dz = 4.2 + (135.0 - 4.2) * Math.pow(pNorm, 1.55);
        const mergeT = Math.min(1, Math.max(0, (pNorm - 0.55) / 0.3));
        const mergeRight = mergeT * mergeT * (3 - 2 * mergeT);
        const passLane = c.lanes > 2.5 ? laneW * 1.5 : -laneW * 0.52;
        const laneSlot = passLane + (egoBase - passLane) * mergeRight;
        pushBox('Vehicle', laneSlot, 1.96, 1.48, dz);
      }
    }

    // Active hazard drill
    if (c.hazardType > 0) {
      const hzCycle = ((this.simTime * 0.062 + 0.35) % 1 + 1) % 1;
      const hzDz = 76.0 + (12.5 - 76.0) * hzCycle;
      if (c.hazardType === 1) {
        pushBox('Road Hazard', egoBase + 0.92, 2.05, 1.42, hzDz);
      } else if (c.hazardType === 2) {
        const crossX = halfRoad * 0.92 + (-halfRoad * 0.35 - halfRoad * 0.92) * hzCycle;
        pushBox('Pedestrian', crossX, 0.72, 1.78, hzDz);
      } else if (c.hazardType === 3) {
        pushBox('Road Hazard', egoBase + 0.85, 1.1, 0.92, hzDz);
      } else if (c.hazardType === 4) {
        const riderX = egoBase + 0.65 + Math.sin(this.simTime * 1.4) * 0.14;
        pushBox('Two-Wheeler', riderX, 0.82, 1.78, hzDz);
      }
    }

    targets.sort((a, b) => a.distanceMeters - b.distanceMeters);
    return targets.slice(0, 5);
  }

  /**
   * Projects curved AI Autopilot lane-guidance path ribbons ahead along the 3D highway spline.
   */
  public getProjectedPathPoints(mirrorX = false): ProjectedPathSample[] {
    const c = this.config;
    const aspect = this.canvas.width / Math.max(1, this.canvas.height);
    const roadCenterX = (wz: number) =>
      c.curvature * (Math.sin(wz * 0.016) * 13.0 + Math.cos(wz * 0.0062) * 19.0);
    const roadElevY = (wz: number) =>
      c.hills * (Math.sin(wz * 0.013) * 1.85 + Math.cos(wz * 0.0075) * 1.15);

    const speedNorm = this.simDist > 0 ? 1 : 0;
    const bob =
      (Math.sin(this.simTime * 11.2) * 0.0013 + Math.sin(this.simTime * 3.6) * 0.0018) * speedNorm;
    const camH = c.cameraHeight + bob;
    const laneW = 3.55;
    const halfRoad = c.lanes * 0.5 * laneW;
    const egoBase = c.lanes > 2.5 ? laneW * 0.5 : laneW * 0.48;
    const egoLaneOffset = egoBase + c.lanePosition * (halfRoad - 1.2) + this.overtakeShift;

    const camBaseX = roadCenterX(this.simDist) + egoLaneOffset;
    const camSlopeX = roadCenterX(this.simDist + 1.0) - roadCenterX(this.simDist);
    const camBaseY = roadElevY(this.simDist);
    const camSlopeY = roadElevY(this.simDist + 1.0) - roadElevY(this.simDist);
    const horizonY = Math.min(
      0.24,
      Math.max(-0.18, 0.045 + camSlopeY * 0.38 + bob * 0.75 - this.accelPitch * 0.015)
    );
    const cr = Math.cos(-this.cameraRoll);
    const sr = Math.sin(-this.cameraRoll);

    const proj = (latX: number, dz: number): [number, number] => {
      const wz = this.simDist + dz;
      const rx = roadCenterX(wz) - camBaseX - camSlopeX * dz;
      const ry = roadElevY(wz) - camBaseY - camSlopeY * dz;
      const sx0 = (rx + latX) / (dz * c.cameraFov);
      const sy0 = horizonY + (ry - camH) / (dz * c.cameraFov);
      const sx = cr * sx0 - sr * sy0;
      const sy = sr * sx0 + cr * sy0;
      let u = sx / aspect + 0.5;
      if (mirrorX) u = 1 - u;
      return [u, 0.5 - sy];
    };

    const samples: ProjectedPathSample[] = [];
    const targetLaneX = this.overtakeTimer >= 0 ? egoBase + this.overtakeShift : egoBase;
    for (let i = 0; i < 10; i++) {
      const dz = 6 + i * 5.2;
      const [lx, y] = proj(targetLaneX - 1.05, dz);
      const [rx] = proj(targetLaneX + 1.05, dz);
      const [cx] = proj(targetLaneX, dz);
      samples.push({ leftX: lx, rightX: rx, centerX: cx, y });
    }
    return samples;
  }
}
