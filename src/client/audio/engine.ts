/** Graf audio: szyny, pogłos, limit głosów i proste klocki syntezy. */
export interface Spot { gain: number; pan: number; /** 0 = blisko, 1 = na granicy słyszalności. */ far: number }
export const CENTER: Spot = { gain: 1, pan: 0, far: 0 };

const MAX_VOICES = 28;

export interface Voice {
  noise(o: { at?: number; dur: number; type: BiquadFilterType; from: number; to?: number; q?: number; gain: number; attack?: number }): void;
  tone(o: { at?: number; dur: number; wave?: OscillatorType; from: number; to?: number; gain: number; attack?: number }): void;
}

export interface Engine {
  readonly ctx: AudioContext;
  readonly music: GainNode;
  readonly ambient: GainNode;
  readonly noise: AudioBuffer;
  setVolume(v: number): void;
  /** null, gdy dźwięk jest za cichy albo zabrakło głosów. */
  voice(spot: Spot, dur: number, important?: boolean): Voice | null;
}

function noiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
  const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

/** Suche echo otwartej przestrzeni: kilka odbić od fasad i krótki ogon. */
function canyon(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const b = ctx.createBuffer(2, Math.floor(sr * 1.3), sr);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      lp += ((Math.random() * 2 - 1) - lp) * 0.32;
      d[i] = lp * Math.exp(-t * 4.6) * 0.5;
    }
    for (const [t, g] of [[0.071, 0.5], [0.133, 0.35], [0.228, 0.25]] as const) {
      const at = Math.floor((t + c * 0.011) * sr);
      for (let i = 0; i < 160; i++) d[at + i]! += (Math.random() * 2 - 1) * g * (1 - i / 160);
    }
  }
  return b;
}

export function createEngine(): Engine {
  const ctx = new AudioContext({ latencyHint: 'interactive' });
  const master = ctx.createGain();
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16;
  comp.ratio.value = 5;
  comp.attack.value = 0.002;
  comp.release.value = 0.18;
  // Drugi stopień pilnuje, żeby salwa z bliska nie przesterowała wyjścia
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -7;
  limit.knee.value = 0;
  limit.ratio.value = 20;
  limit.attack.value = 0.001;
  limit.release.value = 0.08;
  const trim = ctx.createGain();
  trim.gain.value = 0.7;
  master.connect(comp).connect(limit).connect(trim).connect(ctx.destination);
  const sfx = ctx.createGain();
  const music = ctx.createGain();
  const ambient = ctx.createGain();
  for (const b of [sfx, music, ambient]) b.connect(master);
  const reverb = ctx.createConvolver();
  reverb.buffer = canyon(ctx);
  const wet = ctx.createGain();
  wet.gain.value = 0.32;
  reverb.connect(wet).connect(master);
  sfx.connect(reverb);
  music.connect(reverb);
  const noise = noiseBuffer(ctx, 2);
  const ends: number[] = [];

  return {
    ctx, music, ambient, noise,
    setVolume(v): void { master.gain.setTargetAtTime(v * v * 1.4, ctx.currentTime, 0.03); },
    voice(spot, dur, important = false): Voice | null {
      if (ctx.state !== 'running' || spot.gain < 0.012) return null;
      const now = ctx.currentTime;
      for (let i = ends.length - 1; i >= 0; i--) if (ends[i]! < now) ends.splice(i, 1);
      if (ends.length >= (important ? MAX_VOICES : MAX_VOICES - 8)) return null;
      ends.push(now + dur);

      const out = ctx.createGain();
      out.gain.value = spot.gain;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 18000 * (1 - spot.far) ** 2 + 900;
      const pan = ctx.createStereoPanner();
      pan.pan.value = spot.pan;
      out.connect(lp).connect(pan).connect(sfx);

      const env = (t: number, len: number, gain: number, attack: number): GainNode => {
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(gain, t + attack);
        g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(len, attack + 0.01));
        g.connect(out);
        return g;
      };
      // Węzły odpinają się same po zatrzymaniu ostatniego źródła; łańcuch wyjściowy trzeba odpiąć ręcznie
      let live = 0;
      const track = (s: AudioScheduledSourceNode, g: GainNode): void => {
        live++;
        s.onended = () => { g.disconnect(); if (--live === 0) pan.disconnect(); };
      };
      return {
        noise(o): void {
          const t = now + (o.at ?? 0);
          const s = ctx.createBufferSource();
          s.buffer = noise;
          s.loop = true;
          const f = ctx.createBiquadFilter();
          f.type = o.type;
          f.Q.value = o.q ?? 0.7;
          f.frequency.setValueAtTime(o.from, t);
          if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
          const g = env(t, o.dur, o.gain, o.attack ?? 0.001);
          s.connect(f).connect(g);
          track(s, g);
          s.start(t, Math.random() * 1.5);
          s.stop(t + o.dur + 0.02);
        },
        tone(o): void {
          const t = now + (o.at ?? 0);
          const s = ctx.createOscillator();
          s.type = o.wave ?? 'sine';
          s.frequency.setValueAtTime(o.from, t);
          if (o.to) s.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
          const g = env(t, o.dur, o.gain, o.attack ?? 0.002);
          s.connect(g);
          track(s, g);
          s.start(t);
          s.stop(t + o.dur + 0.02);
        },
      };
    },
  };
}
