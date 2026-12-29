/** كل صوت اللعبة (Web Audio API): موتور، كلاكس، كاوتش، هواء، غرز، تصادم، وكتم */
export interface SoundFrame { speedKmh: number; throttle: number; drifting: boolean; horn: boolean }

export function createSoundEngine() {
  let ctx: AudioContext | null = null, master: GainNode, engine: OscillatorNode, sub: OscillatorNode;
  let tone: BiquadFilterNode, engineGain: GainNode, horn: GainNode, screech: GainNode, wind: GainNode;
  let muted = false;

  const gain = (value: number, to: AudioNode = master) => {
    const g = ctx!.createGain();
    g.gain.value = value;
    g.connect(to);
    return g;
  };
  const osc = (type: OscillatorType, freq: number, to: AudioNode) => {
    const o = ctx!.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.connect(to);
    o.start();
    return o;
  };
  const noise = (buffer: AudioBuffer, type: BiquadFilterType, freq: number, q: number) => {
    const src = ctx!.createBufferSource(), filter = ctx!.createBiquadFilter(), out = gain(0);
    src.buffer = buffer;
    src.loop = true;
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    src.connect(filter).connect(out);
    src.start();
    return out;
  };

  const unlock = () => {
    if (ctx) return void ctx.resume();
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 1;
    master.connect(ctx.createDynamicsCompressor()).connect(ctx.destination); // يمنع التشويه
    master.disconnect();
    const limiter = ctx.createDynamicsCompressor();
    master.connect(limiter).connect(ctx.destination);

    engineGain = gain(0);
    tone = ctx.createBiquadFilter();
    tone.connect(engineGain);
    engine = osc('sawtooth', 60, tone);
    sub = osc('square', 30, tone);
    horn = gain(0);
    osc('sawtooth', 420, horn);
    osc('sawtooth', 500, horn);
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    screech = noise(buffer, 'bandpass', 1400, 6);
    wind = noise(buffer, 'lowpass', 700, 0.5);
  };
  addEventListener('keydown', unlock);
  addEventListener('pointerdown', unlock);

  const beep = (freq: number, seconds: number, type: OscillatorType) => {
    if (!ctx) return;
    const out = gain(0.18), o = osc(type, freq, out);
    out.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + seconds);
    o.stop(ctx.currentTime + seconds);
  };

  return {
    toggleMute(): boolean {
      muted = !muted;
      if (ctx) master.gain.value = muted ? 0 : 1;
      return muted;
    },
    update(f: SoundFrame): void {
      if (!ctx) return;
      const t = ctx.currentTime, gear = (f.speedKmh % 55) / 55;
      const pitch = 50 + gear * 65 + f.speedKmh * 0.3 + f.throttle * 8;
      engine.frequency.setTargetAtTime(pitch, t, 0.06);
      sub.frequency.setTargetAtTime(pitch / 2, t, 0.06);
      tone.frequency.setTargetAtTime(300 + f.throttle * 700 + f.speedKmh * 2, t, 0.1); // رفع الرجل بيكتم الصوت
      engineGain.gain.setTargetAtTime(0.035 + f.throttle * 0.035, t, 0.1);
      horn.gain.setTargetAtTime(f.horn ? 0.11 : 0, t, 0.02);
      screech.gain.setTargetAtTime(f.drifting ? 0.2 : 0, t, 0.05);
      wind.gain.setTargetAtTime((Math.max(0, f.speedKmh - 80) / 165) * 0.12, t, 0.2);
    },
    nearMiss: (combo: number) => beep(520 + Math.min(combo, 12) * 70, 0.25, 'triangle'),
    crash: () => beep(70, 0.5, 'square'),
  };
}
