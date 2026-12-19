/**
 * @fileoverview GPU-accelerated WebGL 3D procedural highway & volumetric atmospheric fog simulator.
 * Features ground-locked 3D perspective projection across curved hilly roadways, height-stratified
 * Koschmieder volumetric mist, wet asphalt specular mirror reflections, multi-vehicle aerodynamic
 * silhouettes with wet tire spray wakes, oncoming high-beam Mie glare, elevated highway gantries,
 * roadside hazard drills, refractive windshield raindrop beads cleared by animated wipers, and CMOS noise.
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

export const SIMULATOR_PRESETS: ReadonlyArray<SimulatorPreset> = [
  {
    id: 'interstate-fog',
    name: 'Interstate Fog',
    shortCode: 'Interstate',
    description: '4-lane wet expressway in drifting morning fog with gantry lamps and moderate traffic.',
    config: {
      speedKmh: 78,
      fogDensity: 0.62,
      fogPatchiness: 0.58,
      airlightLevel: 0.78,
      daylight: 0.66,
      curvature: 0.28,
      hills: 0.26,
      lanes: 4,
      wetAsphalt: 0.62,
      precipType: 0,
      precipIntensity: 0.0,
      wipers: 0,
      leadTraffic: 2,
      oncomingTraffic: 1,
      streetlamps: 0.7,
      headlightBeam: 0.45,
      roadFurniture: 1,
      hazardType: 0,
      sensorNoise: 0.14,
      cameraFov: 1.0,
      cameraHeight: 1.38,
      lanePosition: 0.0,
      windshieldDrops: 0.0,
      bridges: 1,
    },
  },
  {
    id: 'alpine-whiteout',
    name: 'Alpine Whiteout',
    shortCode: 'Whiteout',
    description: 'Extreme high-altitude whiteout on winding 2-lane mountain S-curves with driving snow.',
    config: {
      speedKmh: 52,
      fogDensity: 0.88,
      fogPatchiness: 0.82,
      airlightLevel: 0.94,
      daylight: 0.92,
      curvature: 0.82,
      hills: 0.68,
      lanes: 2,
      wetAsphalt: 0.35,
      precipType: 2,
      precipIntensity: 0.78,
      wipers: 1,
      leadTraffic: 1,
      oncomingTraffic: 1,
      streetlamps: 0.15,
      headlightBeam: 0.65,
      roadFurniture: 1,
      hazardType: 1,
      sensorNoise: 0.2,
      cameraFov: 1.04,
      cameraHeight: 1.48,
      lanePosition: 0.0,
      windshieldDrops: 0.25,
      bridges: 0,
    },
  },
  {
    id: 'midnight-glare',
    name: 'Midnight Glare',
    shortCode: 'Night Glare',
    description: 'Pitch-black rain-slicked highway with blinding oncoming high-beams and wet reflections.',
    config: {
      speedKmh: 86,
      fogDensity: 0.46,
      fogPatchiness: 0.44,
      airlightLevel: 0.22,
      daylight: 0.05,
      curvature: 0.32,
      hills: 0.24,
      lanes: 4,
      wetAsphalt: 0.94,
      precipType: 1,
      precipIntensity: 0.72,
      wipers: 2,
      leadTraffic: 2,
      oncomingTraffic: 3,
      streetlamps: 0.88,
      headlightBeam: 0.76,
      roadFurniture: 1,
      hazardType: 0,
      sensorNoise: 0.34,
      cameraFov: 1.0,
      cameraHeight: 1.32,
      lanePosition: 0.0,
      windshieldDrops: 0.65,
      bridges: 1,
    },
  },
  {
    id: 'valley-mist',
    name: 'Rural Two-Wheeler',
    shortCode: 'Rural Rider',
    description: 'Two-lane rural road in thick morning mist with a two-wheeler rider ahead.',
    config: {
      speedKmh: 64,
      fogDensity: 0.72,
      fogPatchiness: 0.85,
      airlightLevel: 0.72,
      daylight: 0.55,
      curvature: 0.44,
      hills: 0.45,
      lanes: 2,
      wetAsphalt: 0.48,
      precipType: 0,
      precipIntensity: 0.0,
      wipers: 0,
      leadTraffic: 1,
      oncomingTraffic: 1,
      streetlamps: 0.2,
      headlightBeam: 0.58,
      roadFurniture: 1,
      hazardType: 4,
      sensorNoise: 0.18,
      cameraFov: 1.0,
      cameraHeight: 1.38,
      lanePosition: 0.0,
      windshieldDrops: 0.0,
      bridges: 0,
    },
  },
  {
    id: 'gantry-rain',
    name: 'Storm Expressway',
    shortCode: 'Storm',
    description: '6-lane motorway in torrential spray, dense overhead gantries, and sweeping wipers.',
    config: {
      speedKmh: 98,
      fogDensity: 0.56,
      fogPatchiness: 0.62,
      airlightLevel: 0.5,
      daylight: 0.34,
      curvature: 0.18,
      hills: 0.16,
      lanes: 6,
      wetAsphalt: 0.96,
      precipType: 1,
      precipIntensity: 0.94,
      wipers: 2,
      leadTraffic: 4,
      oncomingTraffic: 2,
      streetlamps: 0.95,
      headlightBeam: 0.6,
      roadFurniture: 1,
      hazardType: 0,
      sensorNoise: 0.28,
      cameraFov: 1.08,
      cameraHeight: 1.65,
      lanePosition: 0.0,
      windshieldDrops: 0.8,
      bridges: 1,
    },
  },
  {
    id: 'hazard-drill',
    name: 'Hazard Obstacle',
    shortCode: 'Hazard Drill',
    description: 'Low-visibility stress test with veiled cones and work-zone obstruction in heavy fog.',
    config: {
      speedKmh: 46,
      fogDensity: 0.82,
      fogPatchiness: 0.66,
      airlightLevel: 0.84,
      daylight: 0.76,
      curvature: 0.24,
      hills: 0.18,
      lanes: 4,
      wetAsphalt: 0.54,
      precipType: 1,
      precipIntensity: 0.35,
      wipers: 1,
      leadTraffic: 1,
      oncomingTraffic: 1,
      streetlamps: 0.48,
      headlightBeam: 0.62,
      roadFurniture: 1,
      hazardType: 3,
      sensorNoise: 0.22,
      cameraFov: 1.0,
      cameraHeight: 1.38,
      lanePosition: 0.0,
      windshieldDrops: 0.3,
      bridges: 1,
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

// Ground-locked 3D projection aligned identically to the road-plane horizon!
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
  float heightStrat = exp(-max(0.0, heightMeters) * 0.055 * (0.4 + uFogPatch));
  float mistWave = fbm(vec2(screenPos.x * 2.1 + uTime * 0.075, heightMeters * 0.25 + screenPos.y * 3.0 - uTime * 0.03));
  float mistMod = mix(1.0, (0.48 + 1.25 * mistWave) * (0.72 + 0.45 * heightStrat), uFogPatch);
  return exp(-beta * dz * mistMod);
}

// Compute subtle refractive windshield raindrop offset + wiper wipe mask
vec3 computeWindshieldDroplets(vec2 uv, vec2 sc) {
  if (uDrops <= 0.005) return vec3(0.0);
  float wiperClear = 1.0;
  if (uWipers > 0.5) {
    float freq = uWipers > 1.5 ? 4.4 : 2.0;
    float phase = fract(uTime * freq / 6.28318);
    // Distance to wiper sweep arcs lowers raindrop buildup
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
      d.y *= 0.72; // slight gravity teardrop elongation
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

void main() {
  float aspect = uRes.x / max(1.0, uRes.y);
  vec2 scRaw = (vUv - 0.5) * vec2(aspect, 1.0);

  // Subtle windshield droplet refraction before scene evaluation
  vec3 dropInfo = computeWindshieldDroplets(vUv, scRaw);
  vec2 sc = scRaw + dropInfo.xy;

  // Suspension micro-bob & lateral lane positioning
  float speedNorm = clamp(uDist > 0.0 ? 1.0 : 0.0, 0.0, 1.0);
  float bob = (sin(uTime * 10.5) * 0.0014 + sin(uTime * 3.4) * 0.0018) * speedNorm;
  float camH = uCamH + bob;
  float laneW = 3.55;
  float halfRoad = uLanes * 0.5 * laneW;
  float egoBase = uLanes > 2.5 ? laneW * 0.5 : laneW * 0.48;
  float egoLaneOffset = egoBase + uLanePos * (halfRoad - 1.2);

  float camBaseX = roadCenterX(uDist) + egoLaneOffset;
  float camSlopeX = (roadCenterX(uDist + 1.0) - roadCenterX(uDist));
  float camBaseY = roadElevY(uDist);
  float camSlopeY = (roadElevY(uDist + 1.0) - roadElevY(uDist));

  // Neutral photographic fog veil & sky dome
  vec3 airCol = mix(vec3(0.06, 0.065, 0.075), vec3(0.92, 0.93, 0.94), uAirlight);
  vec3 skyZenith = mix(vec3(0.012, 0.015, 0.02), vec3(0.54, 0.56, 0.60), uDaylight);
  vec3 skyHorizon = mix(skyZenith, airCol, clamp(0.45 + uFogDensity * 0.55, 0.0, 1.0));

  float horizonY = clamp(0.045 + camSlopeY * 0.38 + bob * 0.75, -0.18, 0.24);

  // 1. SKY DOME & VOLUMETRIC OVERCAST STRATA
  float skyT = clamp((sc.y - horizonY) / 0.55, 0.0, 1.0);
  vec3 col = mix(skyHorizon, skyZenith, pow(skyT, 0.65));
  float cloudFbm = fbm(vec2(sc.x * 2.2 + uTime * 0.02, sc.y * 4.8 + 1.5));
  col = mix(col, mix(col * 0.8, airCol, 0.48), cloudFbm * 0.36 * (1.0 - skyT * 0.5));

  // 2. LAYERED MOUNTAIN RIDGES & CONIFER FOREST SILHOUETTES
  float panShift = camSlopeX * 2.6 + uDist * 0.0007;
  float farRidge = horizonY + 0.042 + 0.095 * fbm(vec2(sc.x * 2.3 + panShift * 0.35, 2.7)) - 0.022;
  if (sc.y < farRidge && sc.y >= horizonY - 0.012) {
    float tFar = fogTransmittance(165.0, sc, 12.0);
    vec3 ridgeCol = mix(vec3(0.028, 0.032, 0.04), vec3(0.14, 0.15, 0.16), uDaylight);
    col = mix(airCol, ridgeCol, tFar);
  }
  float pineNoise = vnoise(vec2(sc.x * 52.0 + panShift * 3.2, 1.4));
  float nearTrees = horizonY + 0.016 + 0.044 * fbm(vec2(sc.x * 8.8 + panShift * 1.05, 5.9)) + 0.014 * pineNoise;
  if (sc.y < nearTrees && sc.y >= horizonY - 0.015) {
    float tTree = fogTransmittance(76.0, sc, 5.0);
    vec3 treeCol = mix(vec3(0.014, 0.017, 0.019), vec3(0.085, 0.095, 0.09), uDaylight);
    col = mix(airCol, treeCol, tTree);
  }

  float pixelDz = 260.0;
  float wetSpecAccumulator = 0.0;

  // 3. 3D PERSPECTIVE CURVED HILLY ASPHALT, PAINTED LANES & SHOULDER
  float belowH = horizonY - sc.y;
  if (belowH > 0.0018) {
    float dz = clamp(camH / (belowH * uFov), 2.0, 240.0);
    for (int it = 0; it < 3; it++) {
      float wzTmp = uDist + dz;
      float relY = (roadElevY(wzTmp) - camBaseY - camSlopeY * dz) - camH;
      float targetDz = clamp(-relY / max(0.0018, (horizonY - sc.y) * uFov), 2.0, 240.0);
      dz = mix(dz, targetDz, 0.62);
    }
    pixelDz = dz;

    float wz = uDist + dz;
    float curveX = roadCenterX(wz) - camBaseX - camSlopeX * dz;
    float worldX = sc.x * dz * uFov - curveX;
    float pxMeters = max(0.022, (dz * uFov) / max(320.0, uRes.y) * 1.3);

    float macroGrain = fbm(vec2(worldX * 0.42, wz * 0.11));
    float microGrain = vnoise(vec2(worldX * 6.2, wz * 2.5));
    float puddleNoise = fbm(vec2(worldX * 0.34 + 3.8, wz * 0.075));
    float wetness = uWet * smoothstep(0.24, 0.72, puddleNoise + uWet * 0.38);

    vec3 shoulderCol = mix(vec3(0.025, 0.027, 0.025), vec3(0.155, 0.165, 0.15), uDaylight);
    shoulderCol *= 0.72 + 0.52 * macroGrain;

    vec3 tarmacCol = mix(vec3(0.022, 0.023, 0.026), vec3(0.14, 0.145, 0.15), uDaylight);
    tarmacCol *= (0.80 + 0.30 * microGrain) * (1.0 - wetness * 0.35);

    // Longitudinal tire polish tracks in lanes
    float lanePhase = abs(fract((worldX + halfRoad) / laneW) - 0.5);
    float tireTrack = smoothstep(0.25, 0.14, abs(lanePhase - 0.21));
    tarmacCol *= 1.0 - tireTrack * 0.17;
    tarmacCol = mix(tarmacCol, skyHorizon * 0.68, wetness * 0.42);

    // Road lane paint markings
    float mark = 0.0;
    float paintWear = 0.80 + 0.20 * vnoise(vec2(worldX * 3.2, wz * 0.45));
    float edgeDist = min(abs(worldX + (halfRoad - 0.26)), abs(worldX - (halfRoad - 0.26)));
    mark = max(mark, smoothstep(0.11 + pxMeters, 0.035, edgeDist));

    if (uLanes > 2.5) {
      float dblC = min(abs(worldX - 0.14), abs(worldX + 0.14));
      mark = max(mark, smoothstep(0.085 + pxMeters, 0.028, dblC));
    } else {
      float dash2 = smoothstep(0.48, 0.52, fract(wz / 10.5)) * (1.0 - smoothstep(0.84, 0.88, fract(wz / 10.5)));
      mark = max(mark, dash2 * smoothstep(0.09 + pxMeters, 0.028, abs(worldX)));
    }

    float dash = smoothstep(0.46, 0.50, fract(wz / 11.0)) * (1.0 - smoothstep(0.84, 0.88, fract(wz / 11.0)));
    if (uLanes > 3.5) {
      mark = max(mark, dash * smoothstep(0.08 + pxMeters, 0.025, min(abs(worldX - laneW), abs(worldX + laneW))));
    }
    if (uLanes > 5.5) {
      mark = max(mark, dash * smoothstep(0.08 + pxMeters, 0.025, min(abs(worldX - laneW * 2.0), abs(worldX + laneW * 2.0))));
    }

    // Reflective cat's-eye studs
    float studGlow = 0.0;
    if (uFurniture > 0.5) {
      float studZ = abs(fract(wz / 14.0) - 0.5) * 14.0;
      float studX = min(min(abs(worldX), abs(worldX - (halfRoad - 0.26))), abs(worldX + (halfRoad - 0.26)));
      if (uLanes > 3.5) studX = min(studX, min(abs(worldX - laneW), abs(worldX + laneW)));
      studGlow = smoothstep(0.14 + pxMeters, 0.02, studX) * smoothstep(0.28 + pxMeters, 0.04, studZ);
      studGlow *= (0.42 + 0.95 * uHeadlight) * exp(-dz * 0.021);
    }

    vec3 paintCol = mix(vec3(0.56), vec3(0.96), uDaylight) * paintWear;
    tarmacCol = mix(tarmacCol, paintCol, mark * 0.92);
    tarmacCol += vec3(0.98) * studGlow * 0.88;

    // Own vehicle forward headlight pool on tarmac
    float beamLat = exp(-pow((worldX - egoLaneOffset) / (2.9 + dz * 0.15), 2.0));
    float beamDepth = exp(-dz * 0.03) * smoothstep(1.8, 6.5, dz);
    tarmacCol += (vec3(0.25) + vec3(0.42) * mark) * beamLat * beamDepth * uHeadlight * (1.22 - uDaylight * 0.65);

    // Overhead streetlamp reflections on asphalt
    if (uStreetlamps > 0.01) {
      float lampSpacing = 44.0;
      float lampPhaseZ = (fract(wz / lampSpacing) - 0.5) * lampSpacing;
      float lampPool = exp(-(lampPhaseZ * lampPhaseZ) / 64.0) * exp(-(worldX * worldX) / (halfRoad * halfRoad * 1.35));
      tarmacCol += vec3(0.28 + 0.42 * wetness) * lampPool * uStreetlamps * (1.15 - uDaylight * 0.55);
    }

    float roadMask = 1.0 - smoothstep(halfRoad - pxMeters, halfRoad + pxMeters * 2.0, abs(worldX));
    vec3 groundCol = mix(shoulderCol, tarmacCol, roadMask);

    // Roadside gravel verge + subtle shadow under guardrails
    if (uFurniture > 0.5) {
      float railFoot = smoothstep(0.32 + pxMeters, 0.04, abs(abs(worldX) - (halfRoad + 1.1)));
      groundCol *= 1.0 - railFoot * 0.35;
    }

    float tGround = fogTransmittance(dz, sc, 0.0);
    col = mix(airCol, groundCol, tGround);
    wetSpecAccumulator = wetness * roadMask;
  }

  // 4. ELEVATED 3D GUARDRAIL DELINEATOR POSTS & CURVE CHEVRONS (back-to-front)
  if (uFurniture > 0.5) {
    float postStep = 14.0;
    float basePost = floor(uDist / postStep);
    for (int i = 10; i >= 1; i--) {
      float wzPost = (basePost + float(i)) * postStep;
      float dz = wzPost - uDist;
      if (dz < 3.0 || dz > 145.0) continue;
      float scale = 1.0 / (dz * uFov);
      float tPost = fogTransmittance(dz, sc, 0.6);

      for (int side = 0; side < 2; side++) {
        float sgn = side == 0 ? -1.0 : 1.0;
        float px = sgn * (halfRoad + 1.12);
        vec2 bp = projectPoint(px, 0.0, dz, horizonY, camBaseX, camSlopeX, camBaseY, camSlopeY, camH);
        vec2 pr = sc - bp;
        float postW = max(0.0014, 0.11 * scale);
        float postH = 0.92 * scale;
        if (pr.y >= 0.0 && pr.y <= postH && abs(pr.x) < postW) {
          vec3 pCol = mix(vec3(0.08), vec3(0.38), uDaylight);
          // Retro-reflective white tab near top of post
          if (pr.y > postH * 0.68 && pr.y < postH * 0.88) {
            pCol = vec3(0.96) * (0.45 + 0.85 * uHeadlight);
          }
          col = mix(airCol, pCol, tPost);
        }
      }
    }
  }

  // 5. OVERHEAD STREETLAMPS, VOLUMETRIC MIE SHAFTS & HIGHWAY OVERPASS GANTRIES
  if (uStreetlamps > 0.01 || uBridges > 0.5) {
    float lampSpacing = 44.0;
    float baseIdx = floor(uDist / lampSpacing);
    for (int i = 5; i >= 1; i--) {
      float wzLamp = (baseIdx + float(i)) * lampSpacing;
      float dz = wzLamp - uDist;
      if (dz < 3.5 || dz > 195.0) continue;
      float tLamp = fogTransmittance(dz, sc, 5.5);
      float scale = 1.0 / (dz * uFov);

      // Highway overpass bridge / gantry arch every 3rd interval
      if (uBridges > 0.5 && mod(baseIdx + float(i), 3.0) < 0.5) {
        vec2 gL = projectPoint(-(halfRoad + 2.2), 5.8, dz, horizonY, camBaseX, camSlopeX, camBaseY, camSlopeY, camH);
        vec2 gR = projectPoint( (halfRoad + 2.2), 5.8, dz, horizonY, camBaseX, camSlopeX, camBaseY, camSlopeY, camH);
        vec2 pilL = projectPoint(-(halfRoad + 1.8), 0.0, dz, horizonY, camBaseX, camSlopeX, camBaseY, camSlopeY, camH);
        vec2 pilR = projectPoint( (halfRoad + 1.8), 0.0, dz, horizonY, camBaseX, camSlopeX, camBaseY, camSlopeY, camH);
        float deckH = max(0.004, 0.85 * scale);
        float pilW = max(0.0025, 0.45 * scale);
        vec3 concrete = mix(vec3(0.035), vec3(0.22), uDaylight);

        // Left & right bridge concrete piers
        if ((abs(sc.x - pilL.x) < pilW && sc.y >= pilL.y && sc.y <= gL.y) ||
            (abs(sc.x - pilR.x) < pilW && sc.y >= pilR.y && sc.y <= gR.y)) {
          col = mix(airCol, concrete * 0.85, tLamp);
        }
        // Horizontal overpass span
        if (sc.x >= gL.x && sc.x <= gR.x && abs(sc.y - gL.y) < deckH) {
          col = mix(airCol, concrete, tLamp);
        }
        // Overhead illuminated reflective highway gantry signboard
        vec2 signC = projectPoint(halfRoad * 0.36, 5.95, dz, horizonY, camBaseX, camSlopeX, camBaseY, camSlopeY, camH);
        vec2 signHalf = vec2(2.7, 0.92) * scale;
        float sdS = sdRoundBox(sc - signC, signHalf, 0.06 * scale);
        if (sdS < 0.0) {
          float border = smoothstep(-0.14 * scale, -0.04 * scale, sdS);
          vec3 signCol = mix(vec3(0.09), vec3(0.28), uDaylight);
          signCol = mix(signCol, vec3(0.9), border * 0.85);
          vec2 ls = (sc - signC) / max(vec2(0.001), signHalf);
          float txt = step(abs(ls.y - 0.22), 0.14) * step(abs(ls.x), 0.68)
                    + step(abs(ls.y + 0.22), 0.11) * step(abs(ls.x + 0.14), 0.42);
          signCol = mix(signCol, vec3(0.95), clamp(txt, 0.0, 1.0) * 0.72);
          col = mix(airCol, signCol, tLamp);
        }
      }

      // Streetlamp poles & volumetric Mie cones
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
          float energy = uStreetlamps * (1.05 - uDaylight * 0.45) * (0.24 + 0.76 * tLamp);
          col += vec3(0.96, 0.97, 1.0) * (core * 1.15 + halo * 0.42 + cone * 0.24 * uFogDensity) * energy;
        }
      }
    }
  }

  // 6. LEAD TRAFFIC (Aerodynamic Sedans, SUVs & Semi-Trucks + Wet Tire Spray Plumes)
  for (int i = 0; i < 4; i++) {
    if (float(i) >= uLeadCount - 0.1) continue;
    float slot = 3.0 - float(i);
    float dz = 17.0 + slot * 20.0 + sin(uTime * (0.32 + float(i) * 0.12) + float(i) * 2.3) * 5.0;
    if (dz > 145.0) continue;

    bool isTruck = (i == 0 || i == 2);
    float laneSlot = mod(float(i), 2.0) < 0.5 ? egoBase : (uLanes > 2.5 ? laneW * 1.5 : egoBase);
    if (uLanes < 2.5) laneSlot = egoBase;

    float scale = 1.0 / (dz * uFov);
    float vehW = isTruck ? 2.52 : 1.94;
    float vehH = isTruck ? 3.65 : 1.46;

    vec2 baseC = projectPoint(laneSlot, 0.0, dz, horizonY, camBaseX, camSlopeX, camBaseY, camSlopeY, camH);
    float tVeh = fogTransmittance(dz, sc, 1.2);
    vec2 pRel = sc - baseC;

    // Wet tire wake spray mist kicking up behind rear wheels
    if (uWet > 0.15) {
      float sprayW = vehW * 0.75 * scale;
      float sprayH = (isTruck ? 1.8 : 1.0) * scale;
      vec2 spUv = (pRel - vec2(0.0, sprayH * 0.45)) / max(vec2(0.001), vec2(sprayW, sprayH));
      float spEnv = exp(-dot(spUv, spUv) * 1.8);
      float spNoise = fbm(spUv * 3.5 + vec2(0.0, uTime * 3.8 + float(i)));
      col = mix(col, airCol * 1.04, clamp(spEnv * spNoise * uWet * 0.48 * tVeh, 0.0, 0.55));
    }

    // Wet road taillight reflection streaks below bumper
    if (wetSpecAccumulator > 0.02 && sc.y < baseC.y && pixelDz < dz + 14.0) {
      float dy = baseC.y - sc.y;
      float streakW = max(0.004, 0.24 * scale);
      float lx1 = abs(sc.x - (baseC.x - vehW * 0.38 * scale));
      float lx2 = abs(sc.x - (baseC.x + vehW * 0.38 * scale));
      float streak = (exp(-(lx1 * lx1) / (streakW * streakW)) + exp(-(lx2 * lx2) / (streakW * streakW)))
                   * exp(-dy * 13.0) * wetSpecAccumulator;
      col += vec3(0.95, 0.30, 0.22) * streak * 0.58 * (0.3 + 0.7 * tVeh);
    }

    // Underbody contact ambient occlusion shadow
    float shadow = exp(-pow(pRel.x / (vehW * 0.58 * scale), 2.0) - pow((pRel.y + 0.02 * scale) / (0.14 * scale), 2.0));
    if (sc.y <= baseC.y + 0.08 * scale) {
      col *= 1.0 - shadow * 0.62 * tVeh;
    }

    float bodyMask = 0.0;
    vec3 bodyShade = mix(vec3(0.045), vec3(0.24), uDaylight);

    // Tires
    float tireL = sdRoundBox(pRel - vec2(-vehW * 0.40, 0.24) * scale, vec2(0.18, 0.24) * scale, 0.04 * scale);
    float tireR = sdRoundBox(pRel - vec2( vehW * 0.40, 0.24) * scale, vec2(0.18, 0.24) * scale, 0.04 * scale);
    if (min(tireL, tireR) < 0.0) {
      bodyMask = 1.0;
      bodyShade = vec3(0.015);
    }

    if (isTruck) {
      // Semi-trailer box + rear doors + reflective safety tape + ICC bumper
      float dBox = sdRoundBox(pRel - vec2(0.0, 2.05) * scale, vec2(vehW * 0.49, 1.55) * scale, 0.08 * scale);
      if (dBox < 0.0) {
        bodyMask = 1.0;
        float vGrad = clamp((pRel.y / max(0.001, vehH * scale)), 0.0, 1.0);
        bodyShade = mix(vec3(0.06), vec3(0.32), uDaylight) * (0.76 + 0.38 * vGrad);
        // Center trailer door seam
        if (abs(pRel.x) < 0.03 * scale) bodyShade *= 0.65;
        // High-visibility retro-reflective DOT conspicuity strip
        if (abs(pRel.y - 0.85 * scale) < 0.06 * scale && abs(pRel.x) < vehW * 0.44 * scale) {
          bodyShade = vec3(0.92) * (0.5 + 0.6 * uHeadlight);
        }
      }
    } else {
      // Sculpted aerodynamic sedan / fastback silhouette (tapered trapezoid greenhouse + wider haunches)
      float dLower = sdRoundBox(pRel - vec2(0.0, 0.60) * scale, vec2(vehW * 0.49, 0.35) * scale, 0.14 * scale);
      float dGreen = sdTrapezoid(pRel - vec2(0.0, 1.14) * scale, vehW * 0.44 * scale, vehW * 0.31 * scale, 0.26 * scale);
      if (min(dLower, dGreen) < 0.0) {
        bodyMask = 1.0;
        float vGrad = clamp((pRel.y / max(0.001, vehH * scale)), 0.0, 1.0);
        bodyShade = mix(vec3(0.045), vec3(0.25), uDaylight) * (0.72 + 0.48 * vGrad);
        // Tinted rear glass
        float dGlass = sdTrapezoid(pRel - vec2(0.0, 1.15) * scale, vehW * 0.36 * scale, vehW * 0.26 * scale, 0.18 * scale);
        if (dGlass < 0.0) {
          bodyShade = mix(vec3(0.018), vec3(0.10), uDaylight) + skyHorizon * 0.12;
        }
        // Rear license plate
        float dPlate = sdRoundBox(pRel - vec2(0.0, 0.56) * scale, vec2(0.22, 0.08) * scale, 0.01 * scale);
        if (dPlate < 0.0) bodyShade = mix(bodyShade, vec3(0.84), 0.72);
      }
    }

    if (bodyMask > 0.5) {
      col = mix(airCol, bodyShade, tVeh);
    }

    // Dual taillights + 3rd center high-mount stop lamp + Mie fog halo
    float tailY = isTruck ? 0.96 : 0.82;
    vec2 tlP = baseC + vec2(-vehW * 0.39, tailY) * scale;
    vec2 trP = baseC + vec2( vehW * 0.39, tailY) * scale;
    float coreSz = max(0.0024, 0.13 * scale);
    float bloomSz = max(0.015, (1.2 + 2.5 * uFogDensity) * scale);
    float dTL = length(sc - tlP);
    float dTR = length(sc - trP);
    float tailCore = exp(-(dTL * dTL) / (coreSz * coreSz)) + exp(-(dTR * dTR) / (coreSz * coreSz));
    float tailBloom = (exp(-dTL / bloomSz) + exp(-dTR / bloomSz)) * (0.28 + 0.56 * uFogDensity);
    col += vec3(1.0, 0.22, 0.14) * (tailCore * 1.1 + tailBloom * 0.44) * (0.22 + 0.78 * tVeh);
  }

  // 7. ONCOMING TRAFFIC WITH VOLUMETRIC MIE HEADLIGHT GLARE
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
    if (dOnc < 0.0) {
      col = mix(airCol, vec3(0.025), tOnc);
    }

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

    float nightBoost = mix(1.38, 0.54, uDaylight);
    col += vec3(0.98, 0.99, 1.0) * (beamCore * 1.48 + beamHalo * 0.64 + (flareL + flareR) * 0.34) * nightBoost * (0.28 + 0.72 * tOnc);

    if (wetSpecAccumulator > 0.02 && sc.y < baseC.y) {
      float dy = baseC.y - sc.y;
      float wStreak = max(0.005, 0.28 * scale + dy * 0.06);
      float refl = (exp(-pow((sc.x - hlL.x) / wStreak, 2.0)) + exp(-pow((sc.x - hlR.x) / wStreak, 2.0)))
                 * exp(-dy * 7.2) * wetSpecAccumulator * nightBoost;
      col += vec3(0.96, 0.98, 1.0) * refl * 0.74 * (0.3 + 0.7 * tOnc);
    }
  }

  // 8. HIDDEN ROADSIDE HAZARD DRILLS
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
          vec3 coneCol = mix(vec3(0.24), vec3(0.96), band);
          col = mix(airCol, coneCol, fogTransmittance(cdz, sc, 0.3));
        }
      }
    } else {
      // Two-Wheeler / Scooter Rider cruising slowly on right rural shoulder with single taillight
      float riderX = egoBase + 0.65 + sin(uTime * 1.4) * 0.14;
      vec2 rc = projectPoint(riderX, 0.0, hzDz, horizonY, camBaseX, camSlopeX, camBaseY, camSlopeY, camH);
      vec2 pr = sc - rc;
      float wheel = sdRoundBox(pr - vec2(0.0, 0.32) * scale, vec2(0.11, 0.32) * scale, 0.05 * scale);
      float bike = sdRoundBox(pr - vec2(0.0, 0.68) * scale, vec2(0.24, 0.24) * scale, 0.08 * scale);
      float rider = sdRoundBox(pr - vec2(0.0, 1.14) * scale, vec2(0.25, 0.32) * scale, 0.10 * scale);
      float helmet = length(pr - vec2(0.0, 1.62) * scale) - 0.16 * scale;
      if (min(min(wheel, bike), min(rider, helmet)) < 0.0) {
        col = mix(airCol, vec3(0.02), tHz);
      }
      // Single narrow red taillight + fog halo
      vec2 tl = rc + vec2(0.0, 0.72) * scale;
      float dtl = length(sc - tl);
      float core = exp(-(dtl * dtl) / max(1e-5, pow(0.09 * scale, 2.0)));
      float halo = exp(-dtl / max(0.012, (0.9 + 1.8 * uFogDensity) * scale)) * (0.25 + 0.55 * uFogDensity);
      col += vec3(1.0, 0.22, 0.14) * (core * 1.15 + halo * 0.42) * (0.24 + 0.76 * tHz);
    }
  }

  // 9. OWN HEADLIGHT FOG BACKSCATTER VEIL
  if (uHeadlight > 0.01 && uFogDensity > 0.08) {
    float bs = exp(-pow(sc.x * 1.35, 2.0) - pow((sc.y + 0.24) * 2.2, 2.0));
    col = mix(col, airCol * 1.06, bs * uHeadlight * uFogDensity * 0.34);
  }

  // 10. PRECIPITATION (Rain Streaks / Swirling Snow)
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

  // Windshield droplet subtle specular rim
  col += vec3(dropInfo.z) * (0.35 + 0.65 * uAirlight);

  // 11. ANIMATED WINDSHIELD WIPERS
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
      if (proj > 0.06 && proj < 0.72 && perp < 0.0075) {
        col = vec3(0.015);
      }
    }
  }

  // 12. CMOS SENSOR SHOT NOISE & OPTICAL VIGNETTE
  if (uNoise > 0.001) {
    float n1 = hash12(vUv * uRes + fract(uTime * 61.7) * 197.0) - 0.5;
    float n2 = hash12(vUv * uRes + fract(uTime * 37.3 + 0.41) * 311.0) - 0.5;
    col += (n1 + n2) * uNoise * 0.13;
  }
  col *= 1.0 - dot(vUv - 0.5, vUv - 0.5) * 0.28;

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

/**
 * Real-time WebGL 3D procedural volumetric highway & fog simulator.
 */
export class SyntheticFogSimulator {
  public readonly canvas: HTMLCanvasElement;
  private gl: WebGLRenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};

  private config: SimulatorConfig;
  private lastTick = performance.now();
  private simTime = 0;
  private simDist = 0;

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
    return this.getConfig();
  }

  public updateConfig(patch: Partial<SimulatorConfig>): SimulatorConfig {
    this.config = { ...this.config, ...patch };
    return this.getConfig();
  }

  public step(now = performance.now()): void {
    const dt = Math.min(0.08, Math.max(0, (now - this.lastTick) * 0.001));
    this.lastTick = now;

    if (!this.config.paused) {
      this.simTime += dt;
      this.simDist += (this.config.speedKmh / 3.6) * dt;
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

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /**
   * Computes exact 3D-projected screen-space bounding boxes for every real vehicle,
   * two-wheeler, pedestrian, or obstacle currently in front of the ego car.
   * Mirrors the GLSL projection math 1:1 so simulator object tracking has zero false positives.
   */
  public getProjectedTargets(mirrorX = false): DetectedVru[] {
    const c = this.config;
    const aspect = this.canvas.width / Math.max(1, this.canvas.height);
    const speedMs = (c.paused ? 0 : c.speedKmh) / 3.6;

    const roadCenterX = (wz: number) =>
      c.curvature * (Math.sin(wz * 0.016) * 13.0 + Math.cos(wz * 0.0062) * 19.0);
    const roadElevY = (wz: number) =>
      c.hills * (Math.sin(wz * 0.013) * 1.85 + Math.cos(wz * 0.0075) * 1.15);

    const speedNorm = this.simDist > 0 ? 1 : 0;
    const bob = (Math.sin(this.simTime * 10.5) * 0.0014 + Math.sin(this.simTime * 3.4) * 0.0018) * speedNorm;
    const camH = c.cameraHeight + bob;
    const laneW = 3.55;
    const halfRoad = c.lanes * 0.5 * laneW;
    const egoBase = c.lanes > 2.5 ? laneW * 0.5 : laneW * 0.48;
    const egoLaneOffset = egoBase + c.lanePosition * (halfRoad - 1.2);

    const camBaseX = roadCenterX(this.simDist) + egoLaneOffset;
    const camSlopeX = roadCenterX(this.simDist + 1.0) - roadCenterX(this.simDist);
    const camBaseY = roadElevY(this.simDist);
    const camSlopeY = roadElevY(this.simDist + 1.0) - roadElevY(this.simDist);
    const horizonY = Math.min(0.24, Math.max(-0.18, 0.045 + camSlopeY * 0.38 + bob * 0.75));

    const projectToViewport = (latX: number, heightY: number, dz: number): [number, number] => {
      const wz = this.simDist + dz;
      const rx = roadCenterX(wz) - camBaseX - camSlopeX * dz;
      const ry = roadElevY(wz) - camBaseY - camSlopeY * dz;
      const sx = (rx + latX) / (dz * c.cameraFov);
      const sy = horizonY + (ry + heightY - camH) / (dz * c.cameraFov);
      // Convert centered aspect-scaled coords -> top-left [0..1] viewport UV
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
      if (dz < 6 || dz > 92) return;
      const [uLeft, vBot] = projectToViewport(latX - widthM * 0.5, 0, dz);
      const [uRight, vTop] = projectToViewport(latX + widthM * 0.5, heightM, dz);
      const x = Math.min(uLeft, uRight);
      const w = Math.abs(uRight - uLeft);
      const y = Math.min(vTop, vBot);
      const h = Math.abs(vBot - vTop);
      if (x + w < 0.02 || x > 0.98 || y + h < 0.05 || y > 0.98 || w < 0.012 || h < 0.018) return;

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
      const dz = 17.0 + slot * 20.0 + Math.sin(this.simTime * (0.32 + i * 0.12) + i * 2.3) * 5.0;
      const isTruck = i === 0 || i === 2;
      const laneSlot = i % 2 === 0 ? egoBase : c.lanes > 2.5 ? laneW * 1.5 : egoBase;
      pushBox('Vehicle', laneSlot, isTruck ? 2.55 : 1.96, isTruck ? 3.65 : 1.48, dz);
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
}
