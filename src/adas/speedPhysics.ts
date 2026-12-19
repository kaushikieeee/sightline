/**
 * @fileoverview Physics-coupled ADAS Safe-Speed & Stopping-Sightline engine.
 * Maps real-time optical visibility distance to maximum safe speed across rural roads,
 * highways, road friction states, and vehicle classes (Car, Two-Wheeler, Heavy Truck).
 * @author Kaushik S <https://kaushikieee.dev>
 */

export type VehicleClass = 'car' | 'two-wheeler' | 'truck';
export type RoadSurface = 'dry' | 'wet' | 'fog-slick';
export type SafetyStatus = 'safe' | 'caution' | 'danger';

export interface AdasConfig {
  enabled: boolean;
  vehicleClass: VehicleClass;
  roadSurface: RoadSurface;
  /** Driver reaction time in seconds (typically 1.2s–2.0s in fog/night). */
  reactionTimeSec: number;
  /** Enable spoken voice + chime alerts for overdriving visibility or VRU hazards. */
  voiceAlerts: boolean;
  /** Enable real-time pedestrian / two-wheeler / obstacle corridor detection. */
  vruDetection: boolean;
  /** Two-wheeler audio-first simplified HUD mode. */
  riderMode: boolean;
  /** Enable automatic accelerometer G-force crash detection. */
  crashDetection: boolean;
  /** Impact trigger threshold in G-force (default 4.5G). */
  crashThresholdG: number;
  /** Regional emergency helpline number (e.g. 112, 108, 911). */
  emergencyNumber: string;
  /** ICE (In Case of Emergency) contact phone number. */
  iceContactPhone: string;
  /** ICE medical details (blood group, allergies, rider name). */
  iceMedicalNotes: string;
}

export interface SafeSpeedAssessment {
  /** Estimated forward visibility distance in meters. */
  visibilityMeters: number;
  /** Current vehicle speed in km/h (from GPS or 3D simulator). */
  currentSpeedKmh: number;
  /** Physics-derived maximum safe speed in km/h so stopping distance <= visibility. */
  safeMaxSpeedKmh: number;
  /** Total stopping distance at current speed (reaction + braking) in meters. */
  stoppingDistanceMeters: number;
  /** Ratio of stoppingDistance / visibilityMeters (> 1.0 means overdriving sightline). */
  sightlineRatio: number;
  /** Risk classification. */
  status: SafetyStatus;
  /** Plain-English advisory string for HUD / voice alert. */
  advisory: string;
}

const GRAVITY = 9.81;

/** Effective tire-road friction coefficient mu by road surface & vehicle class. */
export function getFrictionMu(surface: RoadSurface, vehicle: VehicleClass): number {
  const base = surface === 'dry' ? 0.72 : surface === 'wet' ? 0.44 : 0.28;
  // Two-wheelers have narrower contact patch & higher lockup risk in fog; heavy trucks need longer braking distance
  const factor = vehicle === 'two-wheeler' ? 0.82 : vehicle === 'truck' ? 0.74 : 1.0;
  return base * factor;
}

/**
 * Creates factory default ADAS configuration tailored for rural roads, highways,
 * two-wheeler protection, and Golden-Hour emergency care.
 */
export function createDefaultAdasConfig(): AdasConfig {
  return {
    enabled: true,
    vehicleClass: 'car',
    roadSurface: 'wet',
    reactionTimeSec: 1.5,
    voiceAlerts: false,
    vruDetection: true,
    riderMode: false,
    crashDetection: true,
    crashThresholdG: 4.5,
    emergencyNumber: '112',
    iceContactPhone: '',
    iceMedicalNotes: '',
  };
}

/**
 * Computes total stopping distance in meters:
 * `D_stop = v * t_react + v^2 / (2 * mu * g)`
 *
 * @param {number} speedKmh - Speed in km/h.
 * @param {number} reactionTimeSec - Reaction time in seconds.
 * @param {number} mu - Friction coefficient.
 * @returns {number} Stopping distance in meters.
 */
export function computeStoppingDistance(
  speedKmh: number,
  reactionTimeSec: number,
  mu: number
): number {
  const v = Math.max(0, speedKmh) / 3.6;
  const safeMu = Math.max(0.12, mu);
  return v * Math.max(0.3, reactionTimeSec) + (v * v) / (2 * safeMu * GRAVITY);
}

/**
 * Solves the quadratic stopping-distance equation for the maximum safe speed (km/h)
 * whose stopping distance fits inside `visibilityMeters` with a safety margin.
 *
 * `v^2 / (2*mu*g) + t_r * v - D_eff = 0`
 *
 * @param {number} visibilityMeters - Effective optical visibility in meters.
 * @param {number} reactionTimeSec - Reaction time in seconds.
 * @param {number} mu - Tire-road friction coefficient.
 * @returns {number} Recommended maximum safe speed in km/h (capped at 120 km/h).
 */
export function computeSafeMaxSpeedKmh(
  visibilityMeters: number,
  reactionTimeSec: number,
  mu: number
): number {
  const dEff = Math.max(5, visibilityMeters * 0.85); // 15% safety buffer before hazard
  const a = 1 / (2 * Math.max(0.12, mu) * GRAVITY);
  const b = Math.max(0.3, reactionTimeSec);
  const disc = b * b + 4 * a * dEff;
  const vMs = (-b + Math.sqrt(disc)) / (2 * a);
  return Math.min(120, Math.max(10, Math.round(vMs * 3.6)));
}

/**
 * Estimates optical visibility distance (meters) from live camera frame statistics
 * when running on a real camera/video feed (not simulator).
 * Uses local contrast deviation & dark-channel fog veil ratio.
 *
 * @param {number} airlight - Estimated atmospheric veil brightness in [0.15, 1.0].
 * @param {number} meanLuminance - Mean frame luminance in [0, 1].
 * @param {number} meanDarkChannel - Mean dark channel intensity in [0, 1].
 * @returns {number} Estimated forward visibility in meters (15m .. 300m).
 */
export function estimateCameraVisibilityMeters(
  airlight: number,
  meanLuminance: number,
  meanDarkChannel: number
): number {
  // Higher dark-channel / airlight ratio indicates heavier homogeneous fog veil
  const veilRatio = Math.min(0.96, Math.max(0.05, meanDarkChannel / Math.max(0.2, airlight)));
  // Low-light darkness also restricts effective headlight sightline
  const darkPenalty = meanLuminance < 0.14 ? 0.55 : 1.0;
  const rawMeters = (1 - veilRatio) * 260 + 18;
  return Math.round(Math.min(300, Math.max(15, rawMeters * darkPenalty)));
}

/**
 * Produces a complete real-time safe-speed assessment comparing current speed vs visibility.
 */
export function evaluateSafeSpeed(
  visibilityMeters: number,
  currentSpeedKmh: number,
  config: AdasConfig
): SafeSpeedAssessment {
  const mu = getFrictionMu(config.roadSurface, config.vehicleClass);
  const stoppingDistanceMeters = computeStoppingDistance(
    currentSpeedKmh,
    config.reactionTimeSec,
    mu
  );
  const safeMaxSpeedKmh = computeSafeMaxSpeedKmh(
    visibilityMeters,
    config.reactionTimeSec,
    mu
  );

  const sightlineRatio = stoppingDistanceMeters / Math.max(1, visibilityMeters);

  let status: SafetyStatus = 'safe';
  let advisory = `Safe speed · Stop in ${Math.round(stoppingDistanceMeters)} m`;

  if (currentSpeedKmh > safeMaxSpeedKmh + 8 || sightlineRatio > 1.05) {
    status = 'danger';
    advisory = `Slow down to ${safeMaxSpeedKmh} km/h · Visibility ${visibilityMeters} m`;
  } else if (currentSpeedKmh > safeMaxSpeedKmh - 6 || sightlineRatio > 0.78) {
    status = 'caution';
    advisory = `Caution · Keep under ${safeMaxSpeedKmh} km/h`;
  }

  return {
    visibilityMeters,
    currentSpeedKmh: Math.round(currentSpeedKmh),
    safeMaxSpeedKmh,
    stoppingDistanceMeters: Math.round(stoppingDistanceMeters),
    sightlineRatio,
    status,
    advisory,
  };
}
