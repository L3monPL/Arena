import type { Engine } from './engine';
import { createSynth } from './synth';

export function createMusic(e: Engine) {
  const { ctx } = e;
  const synth = createSynth(e);
  let next = 0;
  let playing = false;
  return {
    /** Planuje nuty z wyprzedzeniem; wołane co klatkę. */
    update(inGame: boolean): void {
      const now = ctx.currentTime;
      e.music.gain.setTargetAtTime(inGame ? 0.26 : 0.9, now, 0.8);
      const fresh = !playing || next < now - 0.2;
      if (fresh) next = now + 0.1;
      next = synth.play(next, now + 0.35, !playing, inGame);
      playing = true;
    },
    /** Akord na początek lub koniec meczu. */
    strum(end: boolean): void { synth.fanfare(ctx.currentTime + 0.02, end); },
  };
}

/** Ciche tło planety. */
export function createWind(e: Engine): void {
  const { ctx } = e;
  const s = ctx.createBufferSource();
  s.buffer = e.noise;
  s.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = 420;
  f.Q.value = 0.8;
  const g = ctx.createGain();
  g.gain.value = 0.045;
  const lfo = (hzv: number, depth: number, to: AudioParam): void => {
    const o = ctx.createOscillator();
    o.frequency.value = hzv;
    const d = ctx.createGain();
    d.gain.value = depth;
    o.connect(d).connect(to);
    o.start();
  };
  // Dwa okresy niewspółmierne, żeby podmuchy się nie powtarzały
  lfo(0.07, 190, f.frequency);
  lfo(0.113, 0.022, g.gain);
  const level = ctx.createGain();
  level.gain.value = 0.35;
  s.connect(f).connect(g).connect(level).connect(e.ambient);
  s.start();
}
