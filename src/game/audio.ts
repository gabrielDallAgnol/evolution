/**
 * Lightweight procedural Web Audio foley engine for the hero.
 * Produces surface-aware footsteps, tool draw/stow clicks, weighted swing whooshes,
 * chop/mine/hammer impacts, shield clanks, roll cloth whooshes and pickup chimes with
 * zero external audio assets required (until real `.ogg` files replace them in step 6).
 */

export type SurfaceKind = 'grass' | 'path' | 'stone' | 'wood';

export class HeroAudio {
  private ctx: AudioContext | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private muted = false;

  get isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  /** Lazily initialize / resume Web Audio on first user interaction. */
  unlock(): void {
    if (this.muted || typeof window === 'undefined') return;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.noiseBuf = this.makeNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  private ready(): AudioContext | null {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  private makeNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 1.0;
    const buf = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  private playNoise(opts: {
    duration: number;
    gain: number;
    filterType: BiquadFilterType;
    freqStart: number;
    freqEnd?: number;
    q?: number;
    attack?: number;
  }): void {
    const ctx = this.ready();
    if (!ctx || !this.noiseBuf) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = opts.filterType;
    filter.Q.value = opts.q ?? 1.2;
    filter.frequency.setValueAtTime(opts.freqStart, t);
    if (opts.freqEnd !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, opts.freqEnd), t + opts.duration);
    }

    const amp = ctx.createGain();
    const atk = opts.attack ?? 0.008;
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.linearRampToValueAtTime(opts.gain, t + atk);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + opts.duration);

    src.connect(filter).connect(amp).connect(ctx.destination);
    src.start(t, Math.random() * 0.5);
    src.stop(t + opts.duration + 0.02);
  }

  private playTone(opts: {
    type: OscillatorType;
    freqStart: number;
    freqEnd: number;
    duration: number;
    gain: number;
    attack?: number;
  }): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = opts.type;
    osc.frequency.setValueAtTime(opts.freqStart, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, opts.freqEnd), t + opts.duration);

    const amp = ctx.createGain();
    const atk = opts.attack ?? 0.005;
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.linearRampToValueAtTime(opts.gain, t + atk);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + opts.duration);

    osc.connect(amp).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + opts.duration + 0.02);
  }

  footstep(surface: SurfaceKind, speed01: number): void {
    const jitter = 0.88 + Math.random() * 0.24;
    const vol = (0.045 + speed01 * 0.065) * jitter;
    if (surface === 'grass') {
      this.playNoise({ duration: 0.085, gain: vol * 0.9, filterType: 'bandpass', freqStart: 780 * jitter, freqEnd: 420, q: 0.9 });
      this.playTone({ type: 'sine', freqStart: 95 * jitter, freqEnd: 48, duration: 0.06, gain: vol * 0.7 });
    } else if (surface === 'path') {
      this.playNoise({ duration: 0.075, gain: vol * 1.0, filterType: 'bandpass', freqStart: 1200 * jitter, freqEnd: 650, q: 1.3 });
      this.playTone({ type: 'triangle', freqStart: 120 * jitter, freqEnd: 58, duration: 0.055, gain: vol * 0.75 });
    } else if (surface === 'wood') {
      this.playTone({ type: 'triangle', freqStart: 195 * jitter, freqEnd: 88, duration: 0.075, gain: vol * 0.9 });
      this.playNoise({ duration: 0.045, gain: vol * 0.55, filterType: 'bandpass', freqStart: 900 * jitter, q: 1.6 });
    } else {
      // Stone
      this.playNoise({ duration: 0.055, gain: vol * 0.95, filterType: 'highpass', freqStart: 1450 * jitter, freqEnd: 900, q: 1.4 });
      this.playTone({ type: 'sine', freqStart: 155 * jitter, freqEnd: 68, duration: 0.05, gain: vol * 0.7 });
    }
  }

  /** Feet digging in to stop. */
  skid(surface: SurfaceKind): void {
    const hard = surface === 'stone';
    this.playNoise({ duration: 0.2, gain: 0.075, filterType: hard ? 'highpass' : 'bandpass', freqStart: hard ? 1900 : 900, freqEnd: hard ? 1100 : 380, q: 0.9, attack: 0.02 });
  }

  swing(tool: string | null, comboStep = 0): void {
    const jitter = 0.92 + Math.random() * 0.16;
    if (tool === 'sword') {
      const pitch = (comboStep === 2 ? 0.82 : 1.0 + comboStep * 0.08) * jitter;
      this.playNoise({ duration: 0.18, gain: 0.11, filterType: 'bandpass', freqStart: 1500 * pitch, freqEnd: 380 * pitch, q: 2.0, attack: 0.025 });
      this.playTone({ type: 'sine', freqStart: 320 * pitch, freqEnd: 110 * pitch, duration: 0.14, gain: 0.035 });
    } else if (tool === 'axe' || tool === 'pick') {
      this.playNoise({ duration: 0.22, gain: 0.12, filterType: 'bandpass', freqStart: 880 * jitter, freqEnd: 260, q: 1.6, attack: 0.035 });
      this.playTone({ type: 'triangle', freqStart: 190 * jitter, freqEnd: 72, duration: 0.17, gain: 0.045 });
    } else {
      this.playNoise({ duration: 0.14, gain: 0.09, filterType: 'bandpass', freqStart: 1150 * jitter, freqEnd: 460, q: 1.8, attack: 0.02 });
    }
  }

  /** Breath let go with a blow; `strain` is 0..1. */
  effort(strain: number): void {
    const jitter = 0.9 + Math.random() * 0.2;
    this.playNoise({ duration: 0.16 + 0.08 * strain, gain: 0.03 + 0.03 * strain, filterType: 'bandpass', freqStart: 980 * jitter, freqEnd: 520 * jitter, q: 2.2, attack: 0.03 });
    this.playNoise({ duration: 0.13, gain: 0.018 + 0.02 * strain, filterType: 'bandpass', freqStart: 2300 * jitter, freqEnd: 1500, q: 3, attack: 0.02 });
  }

  /** A trunk giving way. */
  woodCrack(): void {
    for (let i = 0; i < 4; i++) {
      window.setTimeout(() => {
        this.playNoise({ duration: 0.05 + Math.random() * 0.05, gain: 0.14, filterType: 'bandpass', freqStart: 1700 - i * 260, freqEnd: 500, q: 1.4 });
      }, i * (50 + Math.random() * 60));
    }
    this.playTone({ type: 'sawtooth', freqStart: 130, freqEnd: 62, duration: 0.35, gain: 0.035 });
  }

  /** A tree coming down on the ground. */
  treeFall(): void {
    this.playTone({ type: 'sine', freqStart: 92, freqEnd: 34, duration: 0.5, gain: 0.3 });
    this.playNoise({ duration: 0.55, gain: 0.16, filterType: 'lowpass', freqStart: 900, freqEnd: 180, q: 0.8 });
    this.playNoise({ duration: 0.9, gain: 0.05, filterType: 'highpass', freqStart: 2600, freqEnd: 1500, q: 0.7, attack: 0.05 });
  }

  impact(tool: string | null): void {
    const jitter = 0.9 + Math.random() * 0.2;
    if (tool === 'axe') {
      this.playTone({ type: 'triangle', freqStart: 175 * jitter, freqEnd: 58, duration: 0.12, gain: 0.16 });
      this.playNoise({ duration: 0.09, gain: 0.12, filterType: 'bandpass', freqStart: 950 * jitter, freqEnd: 420, q: 1.1 });
    } else if (tool === 'fist') {
      this.playTone({ type: 'sine', freqStart: 150 * jitter, freqEnd: 70, duration: 0.08, gain: 0.12 });
    } else if (tool === 'pick') {
      this.playTone({ type: 'sine', freqStart: 1480 * jitter, freqEnd: 920 * jitter, duration: 0.14, gain: 0.08 });
      this.playNoise({ duration: 0.075, gain: 0.11, filterType: 'highpass', freqStart: 1800, q: 1.4 });
    } else if (tool === 'hammer') {
      this.playTone({ type: 'triangle', freqStart: 240 * jitter, freqEnd: 78, duration: 0.11, gain: 0.15 });
      this.playNoise({ duration: 0.06, gain: 0.09, filterType: 'bandpass', freqStart: 1200 * jitter, q: 1.5 });
    } else {
      this.playNoise({ duration: 0.08, gain: 0.1, filterType: 'bandpass', freqStart: 1100 * jitter, freqEnd: 500, q: 1.2 });
    }
  }

  toolEquip(tool: string | null, drawing: boolean): void {
    const jitter = 0.94 + Math.random() * 0.12;
    if (tool === 'sword') {
      // Crisp metallic draw/sheathe ring
      this.playTone({
        type: 'sine',
        freqStart: (drawing ? 1120 : 1480) * jitter,
        freqEnd: (drawing ? 1680 : 960) * jitter,
        duration: 0.16,
        gain: 0.055,
        attack: 0.015,
      });
      this.playNoise({ duration: 0.12, gain: 0.06, filterType: 'highpass', freqStart: 2400, q: 2.2 });
    } else {
      // Leather & wood slide
      this.playNoise({
        duration: 0.11,
        gain: 0.065,
        filterType: 'bandpass',
        freqStart: (drawing ? 680 : 920) * jitter,
        freqEnd: (drawing ? 980 : 540) * jitter,
        q: 1.6,
      });
      this.playTone({ type: 'triangle', freqStart: 165 * jitter, freqEnd: 110, duration: 0.07, gain: 0.045 });
    }
  }

  roll(): void {
    this.playNoise({ duration: 0.28, gain: 0.09, filterType: 'bandpass', freqStart: 420, freqEnd: 190, q: 0.9, attack: 0.04 });
    this.playTone({ type: 'sine', freqStart: 110, freqEnd: 52, duration: 0.16, gain: 0.06 });
  }

  blockRaise(): void {
    this.playTone({ type: 'triangle', freqStart: 220, freqEnd: 140, duration: 0.08, gain: 0.065 });
    this.playNoise({ duration: 0.07, gain: 0.05, filterType: 'bandpass', freqStart: 750, q: 1.5 });
  }

  pickup(): void {
    this.playTone({ type: 'sine', freqStart: 520, freqEnd: 780, duration: 0.12, gain: 0.07, attack: 0.006 });
  }

  liftOrDrop(lift: boolean): void {
    this.playTone({
      type: 'triangle',
      freqStart: lift ? 110 : 145,
      freqEnd: lift ? 150 : 62,
      duration: 0.12,
      gain: 0.1,
    });
    this.playNoise({ duration: 0.09, gain: 0.06, filterType: 'lowpass', freqStart: 520 });
  }

  hit(): void {
    this.playTone({ type: 'sawtooth', freqStart: 150, freqEnd: 55, duration: 0.16, gain: 0.11 });
    this.playNoise({ duration: 0.12, gain: 0.1, filterType: 'lowpass', freqStart: 850 });
  }

  /** A slime letting go of the ground. */
  slimeHop(near: number): void {
    if (near < 0.02) return;
    const jitter = 0.9 + Math.random() * 0.2;
    this.playTone({ type: 'sine', freqStart: 190 * jitter, freqEnd: 420 * jitter, duration: 0.13, gain: 0.06 * near, attack: 0.02 });
  }

  /** A slime coming down: a wet, soft slap. */
  slimeLand(weight: number): void {
    if (weight < 0.02) return;
    const jitter = 0.9 + Math.random() * 0.2;
    this.playTone({ type: 'sine', freqStart: 240 * jitter, freqEnd: 80, duration: 0.12, gain: 0.11 * weight });
    this.playNoise({ duration: 0.09, gain: 0.09 * weight, filterType: 'bandpass', freqStart: 620 * jitter, freqEnd: 240, q: 2.4 });
  }

  slimeHurt(): void {
    const jitter = 0.92 + Math.random() * 0.16;
    this.playTone({ type: 'sine', freqStart: 620 * jitter, freqEnd: 260, duration: 0.2, gain: 0.1, attack: 0.01 });
    this.playNoise({ duration: 0.14, gain: 0.13, filterType: 'bandpass', freqStart: 900 * jitter, freqEnd: 260, q: 2 });
  }

  /** Paws on grass. */
  rabbitLand(weight: number): void {
    if (weight < 0.02) return;
    const jitter = 0.9 + Math.random() * 0.2;
    this.playNoise({ duration: 0.06, gain: 0.07 * weight, filterType: 'bandpass', freqStart: 900 * jitter, freqEnd: 420, q: 1 });
    this.playTone({ type: 'sine', freqStart: 120 * jitter, freqEnd: 60, duration: 0.05, gain: 0.06 * weight });
  }

  /** A hind foot stamped on the ground. */
  rabbitThump(near: number): void {
    if (near < 0.02) return;
    this.playTone({ type: 'sine', freqStart: 130, freqEnd: 46, duration: 0.13, gain: 0.22 * near });
    this.playNoise({ duration: 0.05, gain: 0.08 * near, filterType: 'lowpass', freqStart: 500 });
  }

  rabbitHurt(): void {
    const jitter = 0.94 + Math.random() * 0.12;
    this.playTone({ type: 'triangle', freqStart: 1150 * jitter, freqEnd: 820, duration: 0.13, gain: 0.07, attack: 0.01 });
    this.playNoise({ duration: 0.08, gain: 0.1, filterType: 'bandpass', freqStart: 900 * jitter, freqEnd: 400, q: 1.2 });
  }

  /** A hoof, with a good deal of weight on it. */
  boarStep(weight: number): void {
    if (weight < 0.02) return;
    const jitter = 0.88 + Math.random() * 0.24;
    this.playTone({ type: 'sine', freqStart: 105 * jitter, freqEnd: 44, duration: 0.09, gain: 0.17 * weight });
    this.playNoise({ duration: 0.06, gain: 0.08 * weight, filterType: 'bandpass', freqStart: 620 * jitter, freqEnd: 300, q: 0.9 });
  }

  /** A blast through the snout, with a grunt under it. */
  boarSnort(near: number): void {
    if (near < 0.02) return;
    const jitter = 0.92 + Math.random() * 0.16;
    this.playNoise({ duration: 0.3, gain: 0.2 * near, filterType: 'bandpass', freqStart: 820 * jitter, freqEnd: 360, q: 1.1, attack: 0.02 });
    this.playTone({ type: 'sawtooth', freqStart: 118 * jitter, freqEnd: 70, duration: 0.26, gain: 0.075 * near, attack: 0.03 });
  }

  boarHurt(): void {
    const jitter = 0.94 + Math.random() * 0.12;
    this.playTone({ type: 'sawtooth', freqStart: 330 * jitter, freqEnd: 150, duration: 0.24, gain: 0.085, attack: 0.015 });
    this.playNoise({ duration: 0.16, gain: 0.12, filterType: 'bandpass', freqStart: 1000 * jitter, freqEnd: 420, q: 1.3 });
  }
}
