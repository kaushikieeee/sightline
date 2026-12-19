/**
 * @fileoverview Authentic automotive ADAS cockpit audio synthesizer (Web Audio API).
 * Synthesizes realistic EV/ADAS chimes without external audio files:
 * - Autopilot Engage / Disengage harmonic dual-tone dings
 * - Urgent 3-pulse Autopilot Takeover / Collision boop-boop-boop alarm
 * - Mechanical turn-signal indicator tick-tock relay
 * - Gentle speed / caution bell ding
 * - Crash SOS emergency pulse
 * @author Kaushik S <https://kaushikieee.dev>
 */

export class CarAudioSynth {
  private ctx: AudioContext | null = null;
  private masterBus: AudioNode | null = null;
  private lastCautionAt = 0;
  private lastTakeoverAt = 0;
  private lastIndicatorAt = 0;
  private indicatorPhase = false;

  /**
   * Unlocks Web Audio and mounts a DC-blocking highpass bus + silent keep-alive
   * so macOS CoreAudio / Bluetooth DACs never tear down and pop when TTS finishes.
   */
  public unlock(): void {
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      if (!this.ctx) {
        this.ctx = new Ctx();
        const dcBlocker = this.ctx.createBiquadFilter();
        dcBlocker.type = 'highpass';
        dcBlocker.frequency.value = 35;
        dcBlocker.connect(this.ctx.destination);
        this.masterBus = dcBlocker;

        // Zero-gain keep-alive prevents hardware audio route teardown pop after speechSynthesis ends
        const keepAliveOsc = this.ctx.createOscillator();
        const silentGain = this.ctx.createGain();
        silentGain.gain.value = 0;
        keepAliveOsc.connect(silentGain);
        silentGain.connect(this.ctx.destination);
        keepAliveOsc.start();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    } catch {
      // Ignore blocked audio context
    }
  }

  private tone(
    freq: number,
    startOffset: number,
    duration: number,
    volume: number,
    type: OscillatorType = 'sine',
    endFreq?: number
  ): void {
    if (!this.ctx) this.unlock();
    const ctx = this.ctx;
    if (!ctx) return;

    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    }

    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + duration);
    // Smooth ramp to exact zero before osc.stop() eliminates waveform step pops
    gain.gain.linearRampToValueAtTime(0, now + duration + 0.018);

    osc.connect(gain);
    gain.connect(this.masterBus ?? ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.03);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
  }

  /** Warm ascending Tesla/EV-style Autopilot engage dual chime (C5 -> G5). */
  public playAutopilotEngage(): void {
    this.unlock();
    this.tone(523.25, 0.0, 0.22, 0.13, 'sine');
    this.tone(1046.5, 0.0, 0.16, 0.04, 'triangle');
    this.tone(783.99, 0.12, 0.34, 0.15, 'sine');
    this.tone(1567.98, 0.12, 0.22, 0.04, 'triangle');
  }

  /** Soft descending disengage / lane-complete chime (G5 -> D5). */
  public playAutopilotDisengage(): void {
    this.unlock();
    this.tone(783.99, 0.0, 0.18, 0.11, 'sine');
    this.tone(587.33, 0.11, 0.28, 0.12, 'sine');
  }

  /** Subtle warm single bell ding for speed limit / caution advisory. */
  public playCautionDing(): void {
    const now = performance.now();
    if (now - this.lastCautionAt < 2800) return;
    this.lastCautionAt = now;
    this.unlock();
    this.tone(880, 0.0, 0.28, 0.1, 'sine');
    this.tone(1760, 0.0, 0.16, 0.03, 'triangle');
  }

  /** Authentic mechanical turn-signal relay tick-tock while changing lanes. */
  public playIndicatorTick(): void {
    const now = performance.now();
    if (now - this.lastIndicatorAt < 380) return;
    this.lastIndicatorAt = now;
    this.unlock();
    this.indicatorPhase = !this.indicatorPhase;
    if (this.indicatorPhase) {
      this.tone(1450, 0.0, 0.028, 0.075, 'triangle', 680);
    } else {
      this.tone(920, 0.0, 0.024, 0.055, 'triangle', 460);
    }
  }

  /** Urgent 3-pulse ADAS Autopilot Takeover / Blind-Overtake boop-boop-boop! */
  public playTakeoverAlarm(): void {
    const now = performance.now();
    if (now - this.lastTakeoverAt < 1100) return;
    this.lastTakeoverAt = now;
    this.unlock();
    for (let i = 0; i < 3; i++) {
      const t = i * 0.15;
      this.tone(987.77, t, 0.11, 0.18, 'triangle');
      this.tone(1479.98, t, 0.11, 0.09, 'sine');
    }
  }

  /** Sharp emergency SOS countdown pulse. */
  public playSosBeep(): void {
    this.unlock();
    this.tone(1180, 0.0, 0.14, 0.18, 'sawtooth');
    this.tone(880, 0.0, 0.14, 0.12, 'sine');
  }
}
