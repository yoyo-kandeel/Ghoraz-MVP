import type { ExhaustProfileId, HornPresetId } from "./config/garageTuningSpec";

export interface DrivingAudioInput {
  speedKmh: number;
  throttle: number; // 0..1
  brake: number; // 0..1
  isReversing: boolean;
  isDrifting: boolean;
  driftIntensity: number; // 0..1
  handbrakeActive: boolean;
  offRoadFactor: number; // 0..1
  turboLevel: 0 | 1 | 2 | 3;
  exhaustProfile: ExhaustProfileId;
  hornPreset: HornPresetId;
  hornPressed: boolean;
  comboMultiplier: number;
}

export class DrivingSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  // Engine layers
  private idleOsc: OscillatorNode | null = null;
  private midOsc: OscillatorNode | null = null;
  private midFilter: BiquadFilterNode | null = null;
  private midGain: GainNode | null = null;
  private idleGain: GainNode | null = null;

  // Turbo & wind
  private turboOsc: OscillatorNode | null = null;
  private turboGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;

  // Tire screech / drift noise
  private tireGain: GainNode | null = null;
  private tireFilter: BiquadFilterNode | null = null;

  // Horn
  private hornOscA: OscillatorNode | null = null;
  private hornOscB: OscillatorNode | null = null;
  private hornGain: GainNode | null = null;

  private muted = false;
  private unlocked = false;
  private prevBoost = 0;
  private prevHornPressed = false;
  private lastPopTime = 0;

  public unlock(): void {
    if (this.unlocked && this.ctx) {
      if (this.ctx.state === "suspended") {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.45;
    master.connect(ctx.destination);
    this.masterGain = master;

    // 1. Low idle / rumble layer
    const idleOsc = ctx.createOscillator();
    idleOsc.type = "sawtooth";
    idleOsc.frequency.value = 42;
    const idleFilter = ctx.createBiquadFilter();
    idleFilter.type = "lowpass";
    idleFilter.frequency.value = 140;
    const idleGain = ctx.createGain();
    idleGain.gain.value = 0.08;
    idleOsc.connect(idleFilter);
    idleFilter.connect(idleGain);
    idleGain.connect(master);
    idleOsc.start();
    this.idleOsc = idleOsc;
    this.idleGain = idleGain;

    // 2. Mid RPM growl layer
    const midOsc = ctx.createOscillator();
    midOsc.type = "triangle";
    midOsc.frequency.value = 85;
    const midFilter = ctx.createBiquadFilter();
    midFilter.type = "bandpass";
    midFilter.frequency.value = 260;
    midFilter.Q.value = 1.6;
    const midGain = ctx.createGain();
    midGain.gain.value = 0.05;
    midOsc.connect(midFilter);
    midFilter.connect(midGain);
    midGain.connect(master);
    midOsc.start();
    this.midOsc = midOsc;
    this.midFilter = midFilter;
    this.midGain = midGain;

    // Shared noise buffer for wind & tire friction
    const noiseBuffer = this.createNoiseBuffer(ctx, 2.0);

    // 3. Wind rush layer
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noiseBuffer;
    windSrc.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = "bandpass";
    windFilter.frequency.value = 520;
    windFilter.Q.value = 0.7;
    const windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    windSrc.start();
    this.windFilter = windFilter;
    this.windGain = windGain;

    // 4. Tire screech / drift layer
    const tireSrc = ctx.createBufferSource();
    tireSrc.buffer = noiseBuffer;
    tireSrc.loop = true;
    const tireFilter = ctx.createBiquadFilter();
    tireFilter.type = "bandpass";
    tireFilter.frequency.value = 1150;
    tireFilter.Q.value = 3.2;
    const tireGain = ctx.createGain();
    tireGain.gain.value = 0;
    tireSrc.connect(tireFilter);
    tireFilter.connect(tireGain);
    tireGain.connect(master);
    tireSrc.start();
    this.tireFilter = tireFilter;
    this.tireGain = tireGain;

    // 5. Turbo whine layer
    const turboOsc = ctx.createOscillator();
    turboOsc.type = "sine";
    turboOsc.frequency.value = 2800;
    const turboGain = ctx.createGain();
    turboGain.gain.value = 0;
    turboOsc.connect(turboGain);
    turboGain.connect(master);
    turboOsc.start();
    this.turboOsc = turboOsc;
    this.turboGain = turboGain;

    // 6. Dual-tone horn layer
    const hornOscA = ctx.createOscillator();
    hornOscA.type = "sawtooth";
    hornOscA.frequency.value = 415;
    const hornOscB = ctx.createOscillator();
    hornOscB.type = "sawtooth";
    hornOscB.frequency.value = 523;
    const hornFilter = ctx.createBiquadFilter();
    hornFilter.type = "lowpass";
    hornFilter.frequency.value = 1800;
    const hornGain = ctx.createGain();
    hornGain.gain.value = 0;
    hornOscA.connect(hornFilter);
    hornOscB.connect(hornFilter);
    hornFilter.connect(hornGain);
    hornGain.connect(master);
    hornOscA.start();
    hornOscB.start();
    this.hornOscA = hornOscA;
    this.hornOscB = hornOscB;
    this.hornGain = hornGain;

    this.unlocked = true;
    if (ctx.state === "suspended") {
      void ctx.resume();
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.45, this.ctx.currentTime, 0.03);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public update(input: DrivingAudioInput): void {
    if (!this.unlocked || !this.ctx || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;

    const clampedSpeed = Math.max(0, Math.min(320, input.speedKmh));
    const speedRatio = clampedSpeed / 220;
    const throttle = Math.max(0, Math.min(1, input.throttle));

    // Simulated gear shift cadence (5 virtual gears)
    const virtualGearSpan = 44;
    const inGearRatio = (clampedSpeed % virtualGearSpan) / virtualGearSpan;
    const rpmNormalized = Math.min(1, 0.2 + inGearRatio * 0.65 + throttle * 0.25);

    const exhaustFreqBoost =
      input.exhaustProfile === "race_burble" ? 1.16 : input.exhaustProfile === "sport" ? 1.08 : 1.0;
    const exhaustGainBoost =
      input.exhaustProfile === "race_burble" ? 1.25 : input.exhaustProfile === "sport" ? 1.12 : 1.0;

    if (this.idleOsc && this.idleGain) {
      this.idleOsc.frequency.setTargetAtTime((38 + rpmNormalized * 42) * exhaustFreqBoost, now, 0.05);
      this.idleGain.gain.setTargetAtTime((0.07 + throttle * 0.06) * exhaustGainBoost, now, 0.06);
    }

    if (this.midOsc && this.midFilter && this.midGain) {
      const baseMid = input.isReversing ? 72 : 82;
      this.midOsc.frequency.setTargetAtTime((baseMid + rpmNormalized * 175) * exhaustFreqBoost, now, 0.05);
      this.midFilter.frequency.setTargetAtTime(220 + rpmNormalized * 780, now, 0.06);
      this.midGain.gain.setTargetAtTime(
        (0.04 + rpmNormalized * 0.11 + throttle * 0.08) * exhaustGainBoost,
        now,
        0.05
      );
    }

    // Subtle exhaust burble when lifting throttle at high speed with race exhaust
    if (
      input.exhaustProfile === "race_burble" &&
      clampedSpeed > 95 &&
      throttle < 0.08 &&
      now - this.lastPopTime > 0.14
    ) {
      this.lastPopTime = now;
      this.triggerExhaustBurble(now);
    }

    // Turbo spool & blow-off
    const boostTarget = input.turboLevel > 0 && throttle > 0.65 ? (input.turboLevel / 3) * throttle : 0;
    if (this.turboOsc && this.turboGain) {
      this.turboOsc.frequency.setTargetAtTime(2400 + rpmNormalized * 2200 + boostTarget * 900, now, 0.06);
      this.turboGain.gain.setTargetAtTime(boostTarget * 0.035, now, 0.07);
    }
    if (this.prevBoost > 0.25 && boostTarget < 0.05 && input.turboLevel > 0) {
      this.triggerTurboFlutter(now, input.turboLevel);
    }
    this.prevBoost = boostTarget;

    // Wind rush
    if (this.windFilter && this.windGain) {
      this.windFilter.frequency.setTargetAtTime(380 + speedRatio * 1200, now, 0.08);
      this.windGain.gain.setTargetAtTime(Math.pow(speedRatio, 1.4) * 0.14, now, 0.08);
    }

    // Tire drift / slip / off-road
    const slip = Math.max(
      input.isDrifting ? Math.max(0.35, input.driftIntensity) : 0,
      input.handbrakeActive && clampedSpeed > 25 ? 0.55 : 0,
      input.offRoadFactor * 0.45
    );
    if (this.tireFilter && this.tireGain) {
      const centerFreq = input.offRoadFactor > 0.4 ? 520 : 1050 + slip * 450;
      this.tireFilter.frequency.setTargetAtTime(centerFreq, now, 0.05);
      this.tireGain.gain.setTargetAtTime(clampedSpeed > 12 ? slip * 0.14 : 0, now, 0.05);
    }

    // Horn (press & hold, immediate stop on release)
    if (this.hornOscA && this.hornOscB && this.hornGain) {
      const [freqA, freqB] = this.getHornFrequencies(input.hornPreset);
      this.hornOscA.frequency.setTargetAtTime(freqA, now, 0.02);
      this.hornOscB.frequency.setTargetAtTime(freqB, now, 0.02);

      if (input.hornPressed) {
        this.hornGain.gain.setTargetAtTime(0.22, now, 0.015);
      } else if (this.prevHornPressed) {
        this.hornGain.gain.setTargetAtTime(0, now, 0.015);
      }
    }
    this.prevHornPressed = input.hornPressed;
  }

  public playNearMiss(comboStreak: number): void {
    if (!this.unlocked || !this.ctx || this.muted || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const pitchScale = Math.min(1.5, 1 + Math.max(0, comboStreak - 1) * 0.05);

    osc.type = "triangle";
    osc.frequency.setValueAtTime(540 * pitchScale, now);
    osc.frequency.exponentialRampToValueAtTime(880 * pitchScale, now + 0.12);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playCollision(intensity = 0.8): void {
    if (!this.unlocked || !this.ctx || this.muted || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const clamped = Math.max(0.2, Math.min(1, intensity));

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.24);

    gain.gain.setValueAtTime(0.28 * clamped, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  private triggerExhaustBurble(now: number): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.06);

    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  private triggerTurboFlutter(now: number, turboLevel: number): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(1950 + turboLevel * 250, now);
    osc.frequency.exponentialRampToValueAtTime(950, now + 0.11);

    gain.gain.setValueAtTime(0.045 * (turboLevel / 3), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  private getHornFrequencies(preset: HornPresetId): [number, number] {
    switch (preset) {
      case "sport_twin":
        return [440, 554.37];
      case "classic":
        return [349.23, 440];
      case "air_horn":
        return [293.66, 369.99];
      case "standard":
      default:
        return [415.3, 523.25];
    }
  }

  private createNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.unlocked = false;
  }
}