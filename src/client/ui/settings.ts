import type { Quality, Settings } from '../contracts';
import { el } from './dom';
import { S } from './strings';

/** localStorage bywa zablokowany (tryb prywatny, polityka przeglądarki); gra ma działać mimo to. */
export function load(key: string): string | null {
  try { return localStorage.getItem(`dust-arena.${key}`); } catch { return null; }
}
export function save(key: string, value: string): void {
  try { localStorage.setItem(`dust-arena.${key}`, value); } catch { /* bez zapisu */ }
}

const QUALITIES: Quality[] = ['low', 'medium', 'high'];

export function loadSettings(): Settings {
  const q = load('quality') as Quality;
  const raw = load('volume');
  const v = raw === null ? NaN : Number(raw);
  const phone = matchMedia('(pointer: coarse)').matches;
  return {
    quality: QUALITIES.includes(q) ? q : phone ? 'low' : 'medium',
    volume: Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.7,
  };
}

let forms = 0;
/** Formularz używany w menu i w pauzie; refresh wyrównuje go po zmianie w drugim miejscu. */
export function settingsForm(s: Settings, changed: () => void): { root: HTMLElement; refresh: () => void } {
  const n = ++forms;
  const root = el('div', 'da-settings');
  const ql = el('div', 'da-field', root);
  el('span', 'da-label', ql, S.settings.quality);
  const seg = el('div', 'da-seg', ql);
  seg.setAttribute('role', 'radiogroup');
  seg.setAttribute('aria-label', S.settings.quality);
  const radios = QUALITIES.map((q) => {
    const l = el('label', '', seg);
    const i = el('input', '', l);
    i.type = 'radio';
    i.name = `da-q${n}`;
    i.addEventListener('change', () => { s.quality = q; save('quality', q); changed(); });
    el('span', '', l, S.settings.q[q]);
    return i;
  });
  const vl = el('label', 'da-field', root);
  el('span', 'da-label', vl, S.settings.volume);
  const wrap = el('span', 'da-range', vl);
  const range = el('input', '', wrap);
  range.type = 'range';
  range.min = '0';
  range.max = '100';
  const out = el('output', '', wrap);
  range.addEventListener('input', () => {
    s.volume = Number(range.value) / 100;
    out.textContent = range.value;
    save('volume', String(s.volume));
    changed();
  });
  const refresh = (): void => {
    radios.forEach((r, i) => { r.checked = QUALITIES[i] === s.quality; });
    range.value = out.textContent = String(Math.round(s.volume * 100));
  };
  refresh();
  return { root, refresh };
}
