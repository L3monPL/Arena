import type { Engine } from './engine';

/** Obwody grające bez przerwy, których głośność zmienia się co klatkę: burza jonowa, ostrze, prom, pęd powietrza, jetpack. */
export interface Drone { set(k: number, pan?: number): void }

function drone(e: Engine, level: number, glide: number, build: (out: AudioNode) => void | ((k: number) => void)): Drone {
  const { ctx } = e;
  let out: GainNode | null = null, side: StereoPannerNode | null = null, last = 0, lastPan = 0;
  /** Zmiana barwy razem z siłą. */
  let bend: void | ((k: number) => void);
  return {
    set(k, pan = 0): void {
      if (!out || !side) {
        // Oscylatory powstają dopiero, gdy pierwszy raz mają zabrzmieć
        if (k <= 0) return;
        out = ctx.createGain();
        out.gain.value = 0;
        side = ctx.createStereoPanner();
        out.connect(side).connect(e.ambient);
        bend = build(out);
      }
      if (Math.abs(pan - lastPan) > 0.02) { lastPan = pan; side.pan.setTargetAtTime(pan, ctx.currentTime, 0.05); }
      if (Math.abs(k - last) < 0.01 && !(k === 0 && last !== 0)) return;
      last = k;
      out.gain.setTargetAtTime(k * level, ctx.currentTime, glide);
      if (bend) bend(k);
    },
  };
}
const tone = (ctx: AudioContext, wave: OscillatorType, f: number, gain: number, to: AudioNode | AudioParam): void => {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = wave;
  o.frequency.value = f;
  g.gain.value = gain;
  o.connect(g);
  if (to instanceof AudioParam) g.connect(to); else g.connect(to);
  o.start();
};

/** Burza jonowa: niski pomruk, rozstrojone buczenie i syk ładunków. */
export const createStorm = (e: Engine): Drone => drone(e, 0.5, 0.35, (out) => {
  const { ctx } = e, s = ctx.createBufferSource();
  s.buffer = e.noise;
  s.loop = true;
  const layer = (type: BiquadFilterType, f: number, q: number, gain: number, rate: number, depth: number): void => {
    const b = ctx.createBiquadFilter(), g = ctx.createGain();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    g.gain.value = gain;
    tone(ctx, 'sine', rate, depth, b.frequency);
    s.connect(b).connect(g).connect(out);
  };
  layer('lowpass', 210, 0.7, 0.6, 0.17, 80);
  layer('bandpass', 2600, 5, 0.18, 0.31, 1100);
  s.start();
  const low = ctx.createBiquadFilter();
  low.type = 'lowpass';
  low.frequency.value = 320;
  low.connect(out);
  tone(ctx, 'sine', 0.11, 140, low.frequency);
  for (const f of [55, 55.6, 82.1]) tone(ctx, 'sawtooth', f, 0.13, low);
});

/** Ostrze: czysta kwinta z powolnym falowaniem i cichym szklanym tonem u góry. */
export const createHum = (e: Engine): Drone => drone(e, 0.16, 0.06, (out) => {
  const { ctx } = e, body = ctx.createGain();
  body.gain.value = 0.8;
  body.connect(out);
  tone(ctx, 'sine', 5.3, 0.16, body.gain);
  tone(ctx, 'triangle', 146.8, 0.5, body);
  tone(ctx, 'sine', 220.6, 0.34, body);
  tone(ctx, 'sine', 293.2, 0.2, body);
  tone(ctx, 'sine', 1174, 0.035, body);
});

const loop = (e: Engine, type: BiquadFilterType, f: number, q: number, gain: number, out: AudioNode): BiquadFilterNode => {
  const s = e.ctx.createBufferSource(), b = e.ctx.createBiquadFilter(), g = e.ctx.createGain();
  s.buffer = e.noise;
  s.loop = true;
  b.type = type;
  b.frequency.value = f;
  b.Q.value = q;
  g.gain.value = gain;
  s.connect(b).connect(g).connect(out);
  s.start(0, Math.random() * 1.5);
  return b;
};

/** Silniki promu: niski, lekko dudniący szum i ledwie słyszalny wizg turbin. */
export const createShipHum = (e: Engine): Drone => drone(e, 0.55, 0.25, (out) => {
  const { ctx } = e, low = loop(e, 'lowpass', 170, 0.8, 0.9, out);
  tone(ctx, 'sine', 0.23, 35, low.frequency);
  loop(e, 'bandpass', 720, 1.2, 0.09, out);
  const body = ctx.createBiquadFilter();
  body.type = 'lowpass';
  body.frequency.value = 240;
  body.connect(out);
  for (const f of [43.6, 44.2, 65.4]) tone(ctx, 'sawtooth', f, 0.14, body);
  tone(ctx, 'sine', 1318, 0.006, out);
});
/** Pęd powietrza: im szybciej, tym głośniej i wyżej. */
export const createRush = (e: Engine): Drone => drone(e, 1, 0.12, (out) => {
  const a = loop(e, 'bandpass', 500, 0.8, 0.8, out), b = loop(e, 'bandpass', 1400, 2.5, 0.35, out);
  tone(e.ctx, 'sine', 0.7, 90, a.frequency);
  tone(e.ctx, 'sine', 1.9, 180, b.frequency);
  return (k) => {
    a.frequency.setTargetAtTime(260 + 620 * k, e.ctx.currentTime, 0.15);
    b.frequency.setTargetAtTime(700 + 1700 * k, e.ctx.currentTime, 0.15);
  };
});
/** Ciąg jetpacka: syk dysz na niskim pomruku. */
export const createJet = (e: Engine): Drone => drone(e, 0.62, 0.07, (out) => {
  const hiss = loop(e, 'bandpass', 1100, 0.7, 0.55, out);
  loop(e, 'lowpass', 260, 0.9, 0.8, out);
  tone(e.ctx, 'sine', 31, 160, hiss.frequency);
  tone(e.ctx, 'triangle', 82, 0.16, out);
  return (k) => { hiss.frequency.setTargetAtTime(700 + 900 * k, e.ctx.currentTime, 0.08); };
});
