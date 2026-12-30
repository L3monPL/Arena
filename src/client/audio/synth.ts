import type { Engine } from './engine';

/** Muzyka obcej planety: wolne pady, dzwoniące arpeggio i głęboki bas. Własny motyw w d-moll. */
const BPM = 92;
const STEP = 60 / BPM / 4;
const BAR = 16;
/** [bas, składniki akordu]; każdy akord trwa dwa takty. */
const CHORDS: readonly (readonly [number, readonly number[]])[] = [
  [38, [62, 65, 69, 76]], [34, [62, 65, 70, 74]], [43, [62, 67, 71, 74]], [36, [60, 64, 67, 74]],
];
/** Które szesnastki arpeggia brzmią i jaki składnik akordu grają. */
const ARP: readonly number[] = [0, -1, 2, 1, -1, 3, -1, 2, 0, -1, 3, -1, 1, 2, -1, 3];
const hz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

export function createSynth(e: Engine) {
  const { ctx } = e;
  let delay: GainNode | null = null;
  let step = 0;

  /** Echo powstaje dopiero przy pierwszym meczu w kosmosie. */
  const echo = (): GainNode => {
    if (delay) return delay;
    delay = ctx.createGain();
    delay.gain.value = 0.5;
    const d = ctx.createDelay(1);
    d.delayTime.value = STEP * 3;
    const back = ctx.createGain();
    back.gain.value = 0.42;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2400;
    delay.connect(d).connect(lp).connect(e.music);
    lp.connect(back).connect(d);
    return delay;
  };
  const osc = (wave: OscillatorType, f: number, t: number, len: number, out: AudioNode, detune = 0): OscillatorNode => {
    const o = ctx.createOscillator();
    o.type = wave;
    o.frequency.value = f;
    o.detune.value = detune;
    o.connect(out);
    o.start(t);
    o.stop(t + len);
    return o;
  };
  const env = (t: number, attack: number, hold: number, release: number, gain: number): GainNode => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.setValueAtTime(gain, t + attack + hold);
    g.gain.linearRampToValueAtTime(0, t + attack + hold + release);
    return g;
  };
  const pad = (notes: readonly number[], t: number, len: number): void => {
    const g = env(t, 1.4, Math.max(0.1, len - 1.4), 1.6, 0.05), f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = 1.2;
    f.frequency.setValueAtTime(420, t);
    f.frequency.linearRampToValueAtTime(1500, t + len * 0.6);
    f.frequency.linearRampToValueAtTime(480, t + len + 1.6);
    f.connect(g).connect(e.music);
    let last: OscillatorNode | null = null;
    for (const n of notes) for (const d of [-7, 7]) last = osc('sawtooth', hz(n - 12), t, len + 1.7, f, d);
    if (last) last.onended = () => g.disconnect();
  };
  const bell = (midi: number, t: number, gain: number): void => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    g.connect(e.music);
    g.connect(echo());
    osc('triangle', hz(midi), t, 0.52, g).onended = () => g.disconnect();
    osc('sine', hz(midi + 12), t, 0.3, g, 4);
  };
  const bass = (midi: number, t: number, len: number): void => {
    const g = env(t, 0.02, len * 0.5, len * 0.5, 0.34);
    g.connect(e.music);
    osc('triangle', hz(midi), t, len + 0.05, g);
    osc('sine', hz(midi), t, len + 0.06, g).onended = () => g.disconnect();
  };

  return {
    /** Planuje szesnastki od next do until i zwraca chwilę następnej. */
    play(next: number, until: number, restart: boolean, inGame: boolean): number {
      if (restart) step = 0;
      for (; next < until; next += STEP, step++) {
        const i = step % BAR, bar = Math.floor(step / BAR), [root, notes] = CHORDS[Math.floor(bar / 2) % CHORDS.length]!;
        if (step % (BAR * 2) === 0) pad(notes, next, BAR * 2 * STEP);
        if (i === 0 || i === 6 || (i === 10 && bar % 2 === 1)) bass(root, next, STEP * (i === 0 ? 5 : 3));
        // W trakcie walki arpeggio odpoczywa co drugie cztery takty, żeby nie męczyło
        const k = ARP[i]!;
        if (k >= 0 && (!inGame || Math.floor(bar / 4) % 2 === 1)) bell(notes[k]! + (bar % 4 === 3 && i > 8 ? 12 : 0), next, 0.11);
      }
      return next;
    },
    /** Sygnał początku albo końca meczu. */
    fanfare(t: number, end: boolean): void {
      (end ? [50, 57, 62, 69, 74, 81] : [50, 57, 62, 69]).forEach((m, i) => bell(m, t + i * 0.09, end ? 0.75 : 0.6));
      bass(38, t, end ? 1.6 : 0.9);
    },
  };
}
