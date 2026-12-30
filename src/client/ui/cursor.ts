import type { WeaponId } from '../../shared/types';

/**
 * Celownik jako kursor systemowy: rysuje go system, więc porusza się jak zwykła mysz
 * niezależnie od liczby klatek gry. Obraz musi być bitmapą, bo Safari nie przyjmuje SVG.
 */
const SIZE = 48;
const SHAPE: Record<WeaponId, { gap: number; len: number; width: number; arc?: number; parts?: number }> = {
  blaster: { gap: 6, len: 9, width: 2.5 },
  scatter: { gap: 15, len: 0, width: 3, arc: 0.42 },
  rifle: { gap: 4, len: 11, width: 2.5 },
  lance: { gap: 3, len: 18, width: 1.6 },
  rotary: { gap: 10, len: 7, width: 3.5 },
  // Dwa szerokie łuki: zamach trafia wszystko przed postacią, a nie punkt
  saber: { gap: 14, len: 0, width: 3, arc: 0.95, parts: 2 },
};
const cache = new Map<string, string>();

function paint(weapon: WeaponId, empty: boolean, scale: number): string {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE * scale;
  const g = c.getContext('2d');
  if (!g) return '';
  g.scale(scale, scale);
  g.translate(SIZE / 2, SIZE / 2);
  const { gap, len, width, arc, parts = 4 } = SHAPE[weapon];
  // Najpierw ciemna obwódka, potem jasny rdzeń: celownik ma być widoczny na jasnym gruncie i w cieniu
  for (const [color, extra] of [['#050a1c', 2.6], [empty ? '#ff7a5c' : '#b8f7ff', 0]] as const) {
    g.strokeStyle = g.fillStyle = color;
    g.lineWidth = width + extra;
    g.lineCap = extra ? 'square' : 'butt';
    for (let i = 0; i < parts; i++) {
      g.beginPath();
      if (arc) g.arc(0, 0, gap, i * 2 * Math.PI / parts - arc, i * 2 * Math.PI / parts + arc);
      else { g.moveTo(0, -gap); g.lineTo(0, -gap - len); }
      g.stroke();
      if (!arc) g.rotate(Math.PI / 2);
    }
    g.beginPath();
    g.arc(0, 0, 1.8 + extra / 2, 0, Math.PI * 2);
    g.fill();
  }
  return c.toDataURL();
}

export function weaponCursor(weapon: WeaponId, empty: boolean): string {
  const key = `${weapon}${empty ? '-' : ''}`;
  let css = cache.get(key);
  if (!css) {
    const at = `${SIZE / 2} ${SIZE / 2}, crosshair`;
    const x1 = `url(${paint(weapon, empty, 1)})`, sharp = `image-set(${x1} 1x, url(${paint(weapon, empty, 2)}) 2x) ${at}`;
    css = CSS.supports('cursor', sharp) ? sharp : `${x1} ${at}`;
    cache.set(key, css);
  }
  return css;
}
