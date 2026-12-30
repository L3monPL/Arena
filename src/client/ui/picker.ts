import { SKIN_COUNT } from '../../shared/config';
import { BLADE_COLOR_COUNT, DEFAULT_STYLE, isStyle, type Style } from '../../shared/style';
import { isFree, levelOf, pointsFor, type Item } from '../progress';
import { createShowcase, type Act, type Showcase } from '../entities/showcase';
import { el } from './dom';
import { icon } from './icons';
import type { Profile } from './profile';
import { load, save } from './settings';
import { S } from './strings';

const colorText = (i: number): string => (i === 0 ? S.about.ownColor : i === BLADE_COLOR_COUNT - 1 ? S.about.rainbow : S.about.color);
/** Zakładki w kolejności pól picked: postać, smuga, kolor, efekt, fala. */
const TABS: { names: string[]; about: (i: number) => string; act: Act; snap: 'face' | 'trail' | 'blade' | 'wave' }[] = [
  { names: S.skins, about: (i) => S.about.skins[i]!, act: 'pose', snap: 'face' },
  { names: S.style.trail, about: (i) => S.about.trail[i]!, act: 'shoot', snap: 'trail' },
  { names: S.style.color, about: colorText, act: 'blade', snap: 'blade' },
  { names: S.style.blade, about: (i) => S.about.blade[i]!, act: 'swing', snap: 'blade' },
  { names: S.style.wave, about: (i) => S.about.wave[i]!, act: 'wave', snap: 'wave' },
];
/** Bok miniatury w pikselach; na ekranie jest mniejsza. */
const THUMB = 192;

function savedStyle(): Style {
  try {
    const v: unknown = JSON.parse(load('style') ?? 'null');
    // Zapis sprzed fal ma trzy numery
    if (Array.isArray(v) && v.length === 3) v.push(0);
    return isStyle(v) ? v : DEFAULT_STYLE;
  } catch { return DEFAULT_STYLE; }
}

/** Zapisany wygląd w kolejności zakładek; bez zapisanej postaci zostają same dodatki. */
export function savedLook(): Item[] {
  const raw = load('skin'), skin = raw === null ? NaN : Number(raw);
  const style = savedStyle().map((n, i): Item => [i + 1, n]);
  return Number.isInteger(skin) && skin >= 0 && skin < SKIN_COUNT ? [[0, skin], ...style] : style;
}

/** Personalizacja na cały ekran: z lewej duży podgląd z opisem, z prawej zakładki i kafelki. Podgląd stoi też obok menu głównego. */
export function createPicker(root: HTMLElement, profile: Profile, back: () => void) {
  const box = el('section', 'da-hero', root);
  box.setAttribute('aria-label', S.style.preview);
  const canvas = el('canvas', '', box);
  const info = el('div', 'da-about', box);
  info.setAttribute('aria-live', 'polite');
  const kind = el('p', 'da-kind', info), name = el('p', 'da-name', info), text = el('p', '', info), need = el('p', 'da-need', info);

  const panel = el('section', 'da-looks', root);
  panel.setAttribute('aria-label', S.menu.panels[1]);
  const nav = el('div', 'da-seg', panel);
  nav.setAttribute('role', 'radiogroup');
  nav.setAttribute('aria-label', S.menu.panels[1]);
  const grid = el('div', 'da-tiles', panel);
  grid.setAttribute('role', 'radiogroup');
  const close = el('button', 'da-play', panel, S.style.back);
  close.type = 'button';
  close.addEventListener('click', back);

  const starters = S.skins.map((_, n) => n).filter((n) => isFree([0, n]));
  const picked = [starters[Math.floor(Math.random() * starters.length)]!, 0, 0, 0, 0];
  for (const item of savedLook()) if (profile.has(item)) picked[item[0]] = item[1];
  /** Oglądany, jeszcze zablokowany wariant bieżącej zakładki; nie jest zakładany ani zapisywany. */
  let trying: number | null = null;
  const styleOf = (p: number[]): Style => [p[1]!, p[2]!, p[3]!, p[4]!];
  let tab = 0;
  let stage: Showcase | null = null;

  S.style.tabs.forEach((label, k) => {
    const l = el('label', '', nav), i = el('input', '', l);
    i.type = 'radio';
    i.name = 'da-look';
    i.checked = k === 0;
    i.addEventListener('change', () => { tab = k; trying = null; fill(); draw(); });
    el('span', '', l, label);
  });

  /** Kafelki bieżącej zakładki; miniatury miecza zależą od postaci i pozostałych wyborów, więc powstają przy wejściu. */
  function fill(): void {
    const { names, snap } = TABS[tab]!, k = tab;
    grid.setAttribute('aria-label', S.style.kinds[k]!);
    grid.replaceChildren(...names.map((label, n) => {
      const tile = document.createElement('label');
      const lock = profile.has([k, n]) ? 0 : levelOf([k, n]);
      tile.className = lock ? 'da-tile locked' : 'da-tile';
      const full = tile.title = lock ? S.rank.locked(label, lock) : label;
      const i = el('input', '', tile);
      i.type = 'radio';
      i.name = 'da-tile';
      i.checked = picked[k] === n;
      i.setAttribute('aria-label', full);
      i.addEventListener('change', () => {
        trying = lock ? n : null;
        if (lock) return draw();
        picked[k] = n;
        if (k === 0) save('skin', String(n)); else save('style', JSON.stringify(styleOf(picked)));
        draw();
      });
      const pic = el('canvas', '', tile);
      pic.width = pic.height = THUMB;
      const p = picked.map((v, at) => (at === k ? n : v));
      // Bez WebGL zamiast obrazka jest sama nazwa
      if (stage) stage.snap(pic, p[0]!, styleOf(p), snap); else pic.replaceWith(label);
      if (lock) { const b = el('span', 'da-lock', tile, S.rank.short(lock)); b.prepend(icon('lock')); }
      return tile;
    }));
    grid.scrollTop = 0;
  }
  function draw(): void {
    const t = TABS[tab]!, n = trying ?? picked[tab]!, look = picked.map((v, k) => (k === tab ? n : v));
    kind.textContent = S.style.kinds[tab]!;
    name.textContent = t.names[n]!;
    text.textContent = t.about(n);
    need.hidden = trying === null;
    if (trying !== null) { const l = levelOf([tab, n]); need.textContent = S.rank.missing(l, pointsFor(l) - profile.points); }
    stage?.show(look[0]!, styleOf(look), panel.hidden ? 'menu' : t.act);
  }

  let drag = 0;
  canvas.addEventListener('pointerdown', (e) => { drag = e.clientX; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    if (!canvas.hasPointerCapture(e.pointerId)) return;
    stage?.turn((e.clientX - drag) * 0.012);
    drag = e.clientX;
  });

  return {
    get skin() { return picked[0]!; },
    get style() { return styleOf(picked); },
    panel,
    /** Przełącza między menu głównym a personalizacją. */
    open(on: boolean): void {
      panel.hidden = !on;
      trying = null;
      if (on) fill();
      draw();
    },
    run(on: boolean): void {
      if (on && !stage) {
        // Bez drugiego kontekstu WebGL zostaje sam wybór po nazwie
        try { stage = createShowcase(canvas); } catch { canvas.hidden = true; }
      }
      draw();
      stage?.run(on);
    },
  };
}
