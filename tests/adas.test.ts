import { describe, expect, it } from 'vitest';
import {
  buildEmergencyMessage,
  buildSmsUri,
  buildWhatsAppUri,
} from '../src/adas/emergency';
import {
  computeSafeMaxSpeedKmh,
  computeStoppingDistance,
  createDefaultAdasConfig,
  estimateCameraVisibilityMeters,
  evaluateSafeSpeed,
  getFrictionMu,
} from '../src/adas/speedPhysics';
import { filterRoadDetections } from '../src/adas/vruDetector';

describe('ADAS Safe-Speed Physics, VRU Shield & Crash SOS', () => {
  it('computes stricter safe speeds for wet roads and two-wheelers', () => {
    const dryCar = computeSafeMaxSpeedKmh(60, 1.5, getFrictionMu('dry', 'car'));
    const wetCar = computeSafeMaxSpeedKmh(60, 1.5, getFrictionMu('wet', 'car'));
    const wetBike = computeSafeMaxSpeedKmh(60, 1.5, getFrictionMu('wet', 'two-wheeler'));

    expect(dryCar).toBeGreaterThan(wetCar);
    expect(wetCar).toBeGreaterThan(wetBike);
    expect(computeStoppingDistance(80, 1.5, 0.44)).toBeGreaterThan(80);
  });

  it('flags danger when driving faster than current optical visibility allows', () => {
    const cfg = createDefaultAdasConfig();
    cfg.roadSurface = 'wet';

    const danger = evaluateSafeSpeed(40, 95, cfg);
    expect(danger.status).toBe('danger');
    expect(danger.sightlineRatio).toBeGreaterThan(1.0);

    const safe = evaluateSafeSpeed(140, 45, cfg);
    expect(safe.status).toBe('safe');

    expect(estimateCameraVisibilityMeters(0.85, 0.7, 0.72)).toBeLessThan(80);
  });

  it('filters COCO-SSD road predictions strictly above confidence floor with accurate classes & TTC', () => {
    const preds = [
      { class: 'person', score: 0.86, bbox: [180, 110, 32, 72] as [number, number, number, number] },
      { class: 'motorcycle', score: 0.78, bbox: [240, 120, 40, 62] as [number, number, number, number] },
      { class: 'potted plant', score: 0.91, bbox: [10, 10, 50, 50] as [number, number, number, number] },
      { class: 'car', score: 0.31, bbox: [100, 100, 60, 40] as [number, number, number, number] },
    ];

    const targets = filterRoadDetections(preds, 416, 234, 60, 0.52);
    expect(targets.length).toBe(2);
    expect(targets.map((t) => t.kind).sort()).toEqual(['Pedestrian', 'Two-Wheeler']);
    expect(targets[0].distanceMeters).toBeGreaterThan(3);
    expect(targets[0].ttcSec).not.toBeNull();
  });

  it('formats Golden-Hour Crash SOS dispatch packet with GPS, G-force, and ICE notes', () => {
    const packet = {
      timestampIso: '2026-12-19T12:30:00.000Z',
      peakG: 6.4,
      speedKmh: 72,
      visibilityMeters: 44,
      gps: { lat: 12.97159, lon: 77.59456, speedKmh: 72, accuracyMeters: 8, updatedAt: 1 },
      emergencyNumber: '112',
      iceContactPhone: '+919800000000',
      iceMedicalNotes: 'O+, No allergies',
    };

    const msg = buildEmergencyMessage(packet);
    expect(msg).toContain('12.97159, 77.59456');
    expect(msg).toContain('6.4G');
    expect(msg).toContain('44m');
    expect(msg).toContain('O+, No allergies');
    expect(buildSmsUri(packet)).toContain('sms:+919800000000');
    expect(buildWhatsAppUri(packet)).toContain('https://wa.me/919800000000');
  });
});
