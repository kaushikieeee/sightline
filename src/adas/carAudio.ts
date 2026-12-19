/**
 * @fileoverview Automotive cockpit audio (pure Web Audio — no files, no speech, no pops).
 * - Indicator relay tick/tock with selectable style (classic relay / soft modern click)
 * - Autopilot engage / disengage chimes, overtake-complete chime
 * - Caution ding, urgent 3-pulse takeover alarm, SOS beep
 * @author Kaushik S <https://kaushikieee.dev>
 */

export type TickStyle = 'classic' | 'soft' | 'off';

export class CarAudioSynth {
  public enabled = true;
  public tickStyle: TickStyle = 'classic';
  private ctx: AudioContext | null = null;
  private bus: GainNode | null = null;
  private lastCautionAt = 0;
  private lastTakeoverAt = 0;

  public unlock(): void {
    try {
      const Ctx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      if (!this.ctx) {
        this.ctx = new Ctx();
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 40;
        const master = this.ctx.createGain();
        master.gain.value = 0.9;
        master.connect(hp);
        hp.connect(this.ctx.destination);
        this.bus = master;
        // Silent keep-alive so the output device never sleeps/wakes (which pops on macOS)
        const osc = this.ctx.createOscillator();
        const silent = this.ctx.createGain();
        silent.gain.value = 0;
        osc.connect(silent);
        silent.connect(this.ctx.destination);
        osc.start();
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch {
      // audio unavailable
    }
  }

  private tone(freq: number, at: number, dur: number, vol: number, type: OscillatorType = 'sine', endFreq?: number): void {
    if (!this.enabled) return;
    if (!this.ctx) this.unlock();
    const ctx = this.ctx;
    if (!ctx || !this.bus) return;
    const t0 = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.012, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0004, t0 + dur);
    g.gain.linearRampToValueAtTime(0, t0 + dur + 0.02);
    osc.connect(g);
    g.connect(this.bus);
    osc.start(t0);
    osc.stop(t0 + dur + 0.04);
    osc.onended = () => {
      osc.disconnect();
      g.disconnect();
    };
  }

  /** Filtered noise burst — gives the indicator relay its mechanical "click". */
  private click(at: number, vol: number, hpFreq: number, dur: number): void {
    if (!this.enabled) return;
    if (!this.ctx) this.unlock();
    const ctx = this.ctx;
    if (!ctx || !this.bus) return;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = hpFreq;
    bp.Q.value = 3.5;
    const g = ctx.createGain();
    const t0 = ctx.currentTime + at;
    g.gain.setValueAtTime(vol, t0);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.bus);
    src.start(t0);
    src.onended = () => {
      src.disconnect();
      bp.disconnect();
      g.disconnect();
    };
  }

  /** Indicator flasher sound. `on` = lamp switching on (tick), off = lamp switching off (tock). */
  public playIndicator(on: boolean): void {
    if (this.tickStyle === 'off') return;
    if (this.tickStyle === 'classic') {
      this.click(0, on ? 0.55 : 0.4, on ? 3200 : 2100, 0.03);
      this.tone(on ? 1700 : 1150, 0, 0.022, on ? 0.05 : 0.035, 'triangle', on ? 900 : 600);
    } else {
      this.tone(on ? 1320 : 990, 0, 0.05, 0.06, 'sine');
    }
  }

  public playAutopilotEngage(): void {
    this.tone(523.25, 0, 0.22, 0.12);
    this.tone(1046.5, 0, 0.16, 0.035, 'triangle');
    this.tone(783.99, 0.12, 0.34, 0.14);
    this.tone(1567.98, 0.12, 0.22, 0.035, 'triangle');
  }

  public playAutopilotDisengage(): void {
    this.tone(783.99, 0, 0.18, 0.1);
    this.tone(587.33, 0.11, 0.28, 0.11);
  }

  /** Bright ascending triad for a successful overtake. */
  public playOvertakeComplete(): void {
    this.tone(659.25, 0, 0.16, 0.1);
    this.tone(830.61, 0.09, 0.16, 0.1);
    this.tone(987.77, 0.18, 0.32, 0.12);
    this.tone(1975.5, 0.18, 0.22, 0.025, 'triangle');
  }

  public playCautionDing(): void {
    const now = performance.now();
    if (now - this.lastCautionAt < 2500) return;
    this.lastCautionAt = now;
    this.tone(880, 0, 0.32, 0.1);
    this.tone(1760, 0, 0.18, 0.03, 'triangle');
  }

  public playTakeoverAlarm(): void {
    const now = performance.now();
    if (now - this.lastTakeoverAt < 1000) return;
    this.lastTakeoverAt = now;
    for (let i = 0; i < 3; i++) {
      this.tone(987.77, i * 0.15, 0.11, 0.17, 'triangle');
      this.tone(1479.98, i * 0.15, 0.11, 0.08);
    }
  }

  public playSosBeep(): void {
    this.tone(1180, 0, 0.14, 0.16, 'sawtooth');
    this.tone(880, 0, 0.14, 0.1);
  }
}
