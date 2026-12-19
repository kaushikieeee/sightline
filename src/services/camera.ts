/**
 * @fileoverview Camera hardware controller managing MediaStream acquisition,
 * multi-lens device enumeration, hardware torch (flashlight), hardware lens zoom,
 * and Screen Wake Lock lifecycle.
 * @author Kaushik S <https://kaushikieee.dev>
 */

export interface CameraHardwareCapabilities {
  torchSupported: boolean;
  torchActive: boolean;
  zoomSupported: boolean;
  zoomMin: number;
  zoomMax: number;
  zoomStep: number;
  zoomCurrent: number;
}

export interface CameraDeviceOption {
  deviceId: string;
  label: string;
}

/**
 * Manages live camera streams, hardware track capabilities, and display wake locks.
 */
export class CameraService {
  private stream: MediaStream | null = null;
  private wakeLock: WakeLockSentinel | null = null;
  private torchEnabled = false;
  private activeDeviceId = '';

  /**
   * Starts a video camera stream and attaches it to the supplied `<video>` element.
   *
   * @param {HTMLVideoElement} videoEl - Target video sink element.
   * @param {string} [deviceId] - Optional specific camera deviceId.
   * @returns {Promise<CameraHardwareCapabilities>} Probed hardware lens capabilities.
   */
  public async startCamera(
    videoEl: HTMLVideoElement,
    deviceId?: string
  ): Promise<CameraHardwareCapabilities> {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Camera API unavailable. Serve Sightline over HTTPS or localhost.');
    }

    const videoConstraints: MediaTrackConstraints = deviceId
      ? {
          deviceId: { exact: deviceId },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
          frameRate: { ideal: 30 },
        }
      : {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
          frameRate: { ideal: 30 },
        };

    const nextStream = await navigator.mediaDevices.getUserMedia({
      video: videoConstraints,
      audio: false,
    });

    this.stopCamera(videoEl);
    this.stream = nextStream;
    this.torchEnabled = false;

    const track = nextStream.getVideoTracks()[0];
    this.activeDeviceId = track?.getSettings().deviceId ?? deviceId ?? '';

    videoEl.srcObject = nextStream;
    videoEl.loop = false;
    try {
      await videoEl.play();
    } catch {
      // Autoplay policies handled via muted playsinline attributes
    }

    await this.requestWakeLock();
    return this.getCapabilities();
  }

  /**
   * Stops any active camera tracks and detaches from the video element.
   *
   * @param {HTMLVideoElement} [videoEl] - Optional video element to clear.
   */
  public stopCamera(videoEl?: HTMLVideoElement): void {
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    this.torchEnabled = false;
    if (videoEl && videoEl.srcObject) {
      videoEl.srcObject = null;
    }
  }

  /**
   * Enumerates available video input sensors (ultra-wide, primary, telephoto, front).
   *
   * @returns {Promise<CameraDeviceOption[]>} Discovered camera devices.
   */
  public async listVideoDevices(): Promise<CameraDeviceOption[]> {
    if (!navigator.mediaDevices?.enumerateDevices) return [];
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((d) => d.kind === 'videoinput')
      .map((d, idx) => ({
        deviceId: d.deviceId,
        label: d.label || `Optical Sensor ${idx + 1}`,
      }));
  }

  /**
   * Returns currently active camera `deviceId`.
   */
  public getActiveDeviceId(): string {
    return this.activeDeviceId;
  }

  /**
   * Probes hardware torch and optical zoom capabilities on the active video track.
   */
  public getCapabilities(): CameraHardwareCapabilities {
    const fallback: CameraHardwareCapabilities = {
      torchSupported: false,
      torchActive: false,
      zoomSupported: false,
      zoomMin: 1,
      zoomMax: 1,
      zoomStep: 0.1,
      zoomCurrent: 1,
    };

    const track = this.stream?.getVideoTracks()[0];
    if (!track || typeof track.getCapabilities !== 'function') return fallback;

    const caps = track.getCapabilities() as MediaTrackCapabilities & {
      torch?: boolean;
      zoom?: { min: number; max: number; step?: number };
    };
    const settings = track.getSettings() as MediaTrackSettings & { zoom?: number };

    return {
      torchSupported: Boolean(caps.torch),
      torchActive: this.torchEnabled,
      zoomSupported: Boolean(caps.zoom && caps.zoom.max > caps.zoom.min),
      zoomMin: caps.zoom?.min ?? 1,
      zoomMax: caps.zoom?.max ?? 1,
      zoomStep: caps.zoom?.step || 0.1,
      zoomCurrent: settings.zoom ?? caps.zoom?.min ?? 1,
    };
  }

  /**
   * Toggles hardware LED torch if supported by the mobile rear camera.
   *
   * @returns {Promise<boolean>} Resulting torch state.
   */
  public async toggleTorch(): Promise<boolean> {
    const track = this.stream?.getVideoTracks()[0];
    if (!track) return false;
    const next = !this.torchEnabled;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      this.torchEnabled = next;
    } catch {
      this.torchEnabled = false;
    }
    return this.torchEnabled;
  }

  /**
   * Sets hardware lens zoom multiplier on supported cameras.
   *
   * @param {number} zoom - Hardware zoom level.
   */
  public async setHardwareZoom(zoom: number): Promise<void> {
    const track = this.stream?.getVideoTracks()[0];
    if (!track) return;
    try {
      await track.applyConstraints({
        advanced: [{ zoom } as MediaTrackConstraintSet],
      });
    } catch {
      // Ignore unsupported constraint rejections
    }
  }

  /**
   * Acquires a Screen Wake Lock to keep dashboard/windshield displays awake.
   */
  public async requestWakeLock(): Promise<void> {
    try {
      if (!('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
      if (this.wakeLock && !this.wakeLock.released) return;
      this.wakeLock = await navigator.wakeLock.request('screen');
    } catch {
      // Ignore unsupported or battery-saver blocked wake lock requests
    }
  }
}
