/**
 * @fileoverview Golden-Hour Emergency Care & Crash-Zero SOS service.
 * Monitors accelerometer G-force impacts, tracks live GPS coordinates & speed,
 * manages a 15-second cancelable crash countdown, formats SMS/WhatsApp crash packets
 * with ICE medical data, and synthesizes offline Web Audio / Voice alerts.
 * @author Kaushik S <https://kaushikieee.dev>
 */

export interface GpsSnapshot {
  lat: number | null;
  lon: number | null;
  speedKmh: number | null;
  accuracyMeters: number | null;
  updatedAt: number;
}

export interface CrashReportPacket {
  timestampIso: string;
  peakG: number;
  speedKmh: number;
  visibilityMeters: number;
  gps: GpsSnapshot;
  emergencyNumber: string;
  iceContactPhone: string;
  iceMedicalNotes: string;
}

/**
 * Formats a concise, plain-text Golden-Hour emergency dispatch message containing
 * GPS map pin, crash impact G-force, visibility conditions, and ICE medical notes.
 */
export function buildEmergencyMessage(packet: CrashReportPacket): string {
  const hasGps = packet.gps.lat !== null && packet.gps.lon !== null;
  const coords = hasGps
    ? `${packet.gps.lat!.toFixed(5)}, ${packet.gps.lon!.toFixed(5)}`
    : 'GPS unavailable';
  const mapLink = hasGps
    ? `https://maps.google.com/?q=${packet.gps.lat!.toFixed(5)},${packet.gps.lon!.toFixed(5)}`
    : 'Location pending';

  const lines = [
    'SIGHTLINE CRASH ALERT — EMERGENCY ASSISTANCE NEEDED',
    `Location: ${coords}`,
    `Map: ${mapLink}`,
    `Impact: ${packet.peakG.toFixed(1)}G | Speed: ${Math.round(packet.speedKmh)} km/h | Fog Visibility: ${packet.visibilityMeters}m`,
    `Time: ${new Date(packet.timestampIso).toLocaleTimeString()}`,
  ];

  if (packet.iceMedicalNotes.trim()) {
    lines.push(`Medical / ICE: ${packet.iceMedicalNotes.trim()}`);
  }
  return lines.join('\n');
}

/**
 * Builds an `sms:` URI pre-populated with the crash alert packet.
 */
export function buildSmsUri(packet: CrashReportPacket): string {
  const target = packet.iceContactPhone.trim() || packet.emergencyNumber.trim() || '112';
  const body = encodeURIComponent(buildEmergencyMessage(packet));
  return `sms:${target}?&body=${body}`;
}

/**
 * Builds a WhatsApp share URL pre-populated with the crash alert packet.
 */
export function buildWhatsAppUri(packet: CrashReportPacket): string {
  const phone = packet.iceContactPhone.replace(/[^\d]/g, '');
  const text = encodeURIComponent(buildEmergencyMessage(packet));
  return phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`;
}

/**
 * Manages live GPS speed/coordinates, DeviceMotion G-force impact detection,
 * and offline Web Audio chimes + Web Speech voice advisories.
 */
export class EmergencyAndAudioService {
  private gps: GpsSnapshot = {
    lat: null,
    lon: null,
    speedKmh: null,
    accuracyMeters: null,
    updatedAt: 0,
  };
  private watchId: number | null = null;
  private audioCtx: AudioContext | null = null;
  private lastVoiceAt = 0;
  private lastChimeAt = 0;
  private motionHandler: ((ev: DeviceMotionEvent) => void) | null = null;

  public getGps(): GpsSnapshot {
    return { ...this.gps };
  }

  /** Starts watching device GPS for real-time speed and crash coordinates. */
  public startGpsTracking(): void {
    if (this.watchId !== null || !('geolocation' in navigator)) return;
    try {
      this.watchId = navigator.geolocation.watchPosition(
        (pos) => {
          const speedMs = pos.coords.speed;
          this.gps = {
            lat: pos.coords.latitude,
            lon: pos.coords.longitude,
            speedKmh:
              typeof speedMs === 'number' && Number.isFinite(speedMs) && speedMs >= 0
                ? speedMs * 3.6
                : this.gps.speedKmh,
            accuracyMeters: pos.coords.accuracy,
            updatedAt: Date.now(),
          };
        },
        () => {
          // Ignore permission denied gracefully; app works seamlessly without GPS
        },
        { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 }
      );
    } catch {
      // Ignore geolocation startup errors
    }
  }

  /** Starts listening to 3-axis accelerometer impacts exceeding `thresholdG`. */
  public startCrashSensor(thresholdG: number, onImpact: (peakG: number) => void): void {
    if (this.motionHandler) return;
    this.motionHandler = (ev: DeviceMotionEvent) => {
      const a = ev.accelerationIncludingGravity || ev.acceleration;
      if (!a || a.x === null || a.y === null || a.z === null) return;
      const g = Math.hypot(a.x, a.y, a.z) / 9.81;
      if (g >= thresholdG) {
        onImpact(g);
      }
    };
    window.addEventListener('devicemotion', this.motionHandler);
  }

  public stopCrashSensor(): void {
    if (this.motionHandler) {
      window.removeEventListener('devicemotion', this.motionHandler);
      this.motionHandler = null;
    }
  }

  /** Plays a clean synthesized tone without external sound assets. */
  public playAlertChime(urgent = false): void {
    const now = performance.now();
    if (now - this.lastChimeAt < (urgent ? 900 : 2500)) return;
    this.lastChimeAt = now;
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      if (!this.audioCtx) this.audioCtx = new Ctx();
      if (this.audioCtx.state === 'suspended') this.audioCtx.resume();

      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      osc.type = urgent ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(urgent ? 880 : 620, this.audioCtx.currentTime);
      if (urgent) {
        osc.frequency.setValueAtTime(1120, this.audioCtx.currentTime + 0.11);
      }
      gain.gain.setValueAtTime(0.001, this.audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.12, this.audioCtx.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, this.audioCtx.currentTime + 0.24);
      osc.connect(gain);
      gain.connect(this.audioCtx.destination);
      osc.start();
      osc.stop(this.audioCtx.currentTime + 0.26);
    } catch {
      // Ignore blocked audio context
    }
  }

  /** Speaks a concise audio-first driving advisory without abrupt stream cancellation pops. */
  public speakAdvisory(message: string, minIntervalMs = 5500): void {
    const now = performance.now();
    if (now - this.lastVoiceAt < minIntervalMs) return;
    try {
      if (!('speechSynthesis' in window)) return;
      // Never violently cancel an in-flight utterance (causes CoreAudio DAC pops on macOS/iOS)
      if (window.speechSynthesis.speaking || window.speechSynthesis.pending) return;
      this.lastVoiceAt = now;
      const u = new SpeechSynthesisUtterance(message);
      u.rate = 1.04;
      u.pitch = 1.0;
      u.volume = 0.85;
      window.speechSynthesis.speak(u);
    } catch {
      // Ignore unsupported speech synthesis
    }
  }
}
