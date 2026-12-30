import type { RenderView } from '../contracts';
import { DROP } from '../../shared/config';
import { shipAt } from '../../shared/drop';
import type { AirState, GameMap, ShipView, ZoneView } from '../../shared/types';
import { link } from '../input/link';
import { classCell, el } from './dom';
import { bakeMap, bakeNames, type Place } from './mapbase';
import { S } from './strings';

/** Kropki nie wymagają 60 kl./s. */
const PERIOD = 1 / 20;
/** Połowa boku okolicy widocznej na małej mapie, w metrach. */
const NEAR = 38;
const OUTLINE = '#0a0718';
const TAU = Math.PI * 2;

/** Ile metrów w bok da się jeszcze przelecieć; ciąg i hamowanie jak w stepAir. */
export function flyRange(y: number, fuel: number): number {
  const jet = fuel * DROP.fuelTime, high = Math.max(0, y - DROP.brakeY);
  const boosted = Math.min(jet, high / DROP.jetFallSpeed);
  const free = (high - boosted * DROP.jetFallSpeed) / DROP.fallSpeed;
  const brake = Math.min(y, DROP.brakeY) / DROP.landSpeed, late = Math.min(brake, jet - boosted);
  return (boosted + late) * DROP.jetSteerSpeed + (free + brake - late) * DROP.steerSpeed;
}

/** Bok małej i dużej mapy w pikselach CSS; progi jak w arkuszach. */
function sizes(): [number, number] {
  if (innerWidth <= 1010 || innerHeight <= 560) return [112, Math.round(Math.max(150, Math.min(240, innerHeight * 0.58)))];
  return [innerWidth <= 1180 ? 164 : 200, Math.round(Math.max(240, Math.min(420, innerHeight - 330)))];
}

export function createMinimap(root: HTMLElement, map: GameMap, places: readonly Place[]) {
  const box = el('div', 'da-map', root);
  const canvas = el('canvas', '', box);
  const g = canvas.getContext('2d')!;
  el('kbd', '', box, 'M');
  const legend = el('div', 'da-legend', box);
  for (const [cls, text] of [['route', S.map.route], ['reach', S.map.reach], ['', S.map.circle]] as const) {
    const s = el('span', '', legend);
    el('i', cls, s);
    s.append(text);
  }
  const isBig = classCell(box, 'big');
  const { half } = map;
  let dpr = 1, small = 0, large = 0;
  let base: HTMLCanvasElement, names: HTMLCanvasElement;
  let big = false, air: AirState = 'ground';
  let wait = 0, blink = 0;
  /** Bieżący wycinek: piksele na metr i lewy górny róg w metrach. */
  let k = 1, x0 = 0, z0 = 0;
  const X = (v: number): number => (v - x0) * k;
  const Z = (v: number): number => (v - z0) * k;

  const fit = (): void => {
    const s = (big ? large : small) - 6;
    box.style.width = box.style.height = `${s + 6}px`;
    canvas.width = canvas.height = Math.round(s * dpr);
    isBig(big);
    link.bigMap = big;
    wait = 0;
  };
  const layout = (): void => {
    const [s, l] = sizes(), d = Math.min(2, devicePixelRatio || 1);
    if (s === small && l === large && d === dpr) return;
    small = s; large = l; dpr = d;
    base = bakeMap(map, Math.round(Math.max(s * half / Math.min(NEAR, half), l) * d));
    names = bakeNames(half, Math.round((l - 6) * d), d, places);
    fit();
  };
  const open = (v: boolean): void => { if (v !== big) { big = v; fit(); } };
  layout();
  addEventListener('resize', layout);
  box.addEventListener('pointerdown', () => open(!big));

  const ring = (x: number, z: number, r: number, color: string, width: number): void => {
    g.lineWidth = width * dpr;
    g.strokeStyle = color;
    g.beginPath();
    g.arc(X(x), Z(z), r, 0, TAU);
    g.stroke();
  };
  const dot = (x: number, z: number, r: number, color: string): void => {
    g.fillStyle = color;
    g.beginPath();
    g.arc(X(x), Z(z), r * dpr, 0, TAU);
    g.fill();
    g.stroke();
  };
  /** Strzałka w pikselach płótna: gracz, prom albo kierunek do koła poza wycinkiem. */
  const arrow = (px: number, pz: number, angle: number, size: number, color: string): void => {
    g.save();
    g.translate(px, pz);
    g.rotate(angle);
    g.scale(dpr * size, dpr * size);
    g.beginPath();
    g.moveTo(8, 0); g.lineTo(-5.5, 5.5); g.lineTo(-3, 0); g.lineTo(-5.5, -5.5);
    g.closePath();
    g.lineWidth = 3.2 / size;
    g.strokeStyle = OUTLINE;
    g.stroke();
    g.fillStyle = color;
    g.fill();
    g.restore();
  };

  const drawZone = (z: ZoneView): void => {
    const n = canvas.width, r = Math.max(0, z.r * k);
    // Burza przykrywa wszystko poza kołem; płótno samo przycina koło większe od wycinka
    g.fillStyle = '#0b0620b8';
    g.beginPath();
    g.rect(0, 0, n, n);
    g.arc(X(z.x), Z(z.z), r, 0, TAU);
    g.fill('evenodd');
    ring(z.x, z.z, r, '#b06bff', 2);
    if (r === 0) return;
    // Ostatnie koło ma promień 0: zostaje kropka w miejscu, do którego idzie burza
    const next = Math.max(2 * dpr, z.nextR * k);
    ring(z.nextX, z.nextZ, next, OUTLINE, 3.6);
    ring(z.nextX, z.nextZ, next, '#f1faff', 1.8);
    const cx = X(z.nextX), cz = Z(z.nextZ);
    if (cx + next > 0 && cx - next < n && cz + next > 0 && cz - next < n) return;
    // Następne koło jest poza wycinkiem: strzałka na brzegu w jego stronę
    const dx = cx - n / 2, dz = cz - n / 2, m = (n / 2 - 11 * dpr) / Math.max(Math.abs(dx), Math.abs(dz));
    arrow(n / 2 + dx * m, n / 2 + dz * m, Math.atan2(dz, dx), 1.2, '#f1faff');
  };
  const drawRoute = (s: ShipView): void => {
    const at = shipAt(s), px = X(at.x), pz = Z(at.z);
    g.lineCap = 'butt';
    g.setLineDash([9 * dpr, 6 * dpr]);
    for (const [color, width, x, z] of [['#ffb35c66', 2, X(s.x1), Z(s.z1)], [OUTLINE, 5, X(s.x2), Z(s.z2)], ['#ffb35c', 3, X(s.x2), Z(s.z2)]] as const) {
      g.strokeStyle = color;
      g.lineWidth = width * dpr;
      g.beginPath();
      g.moveTo(px, pz);
      g.lineTo(x, z);
      g.stroke();
    }
    g.setLineDash([]);
    arrow(px, pz, Math.atan2(at.vz, at.vx), 1.5, '#ffb35c');
  };

  return {
    toggle(): void { open(!big); },
    reset(): void { air = 'ground'; open(false); },
    update(view: RenderView, dt: number): void {
      blink += dt;
      wait -= dt;
      const eye = view.focusId ?? view.selfId;
      const me = view.players.find((q) => q.id === eye);
      const now = me?.alive && eye === view.selfId ? me.air : 'ground';
      // Desant otwiera dużą mapę, lądowanie ją zamyka; pomiędzy decyduje gracz
      if ((now === 'ground') !== (air === 'ground')) open(now !== 'ground');
      air = now;
      if (wait > 0) return;
      wait = PERIOD;
      const n = canvas.width;
      if (big) {
        x0 = z0 = -half;
        k = n / (half * 2);
        g.drawImage(base, 0, 0, n, n);
      } else {
        const r = Math.min(NEAR, half), room = half - r;
        x0 = Math.max(-room, Math.min(room, me?.x ?? 0)) - r;
        z0 = Math.max(-room, Math.min(room, me?.z ?? 0)) - r;
        k = n / (r * 2);
        const q = base.width / (half * 2);
        g.drawImage(base, (x0 + half) * q, (z0 + half) * q, r * 2 * q, r * 2 * q, 0, 0, n, n);
      }
      if (view.zone && view.phase !== 'waiting') drawZone(view.zone);
      if (view.ship) drawRoute(view.ship);
      if (me && now !== 'ground') {
        g.setLineDash([5 * dpr, 4 * dpr]);
        const r = flyRange(me.y, me.fuel) * k;
        ring(me.x, me.z, r, OUTLINE, 3.6);
        ring(me.x, me.z, r, '#35e0ff', 2);
        g.setLineDash([]);
      }
      if (big) g.drawImage(names, 0, 0, n, n);
      g.lineWidth = 1.2 * dpr;
      g.strokeStyle = OUTLINE;
      for (const q of view.players) if (q.alive && q.id !== eye && q.air === 'ground') dot(q.x, q.z, 3.6, '#ff4f6b');
      // W promie położenie gracza to położenie promu
      if (me?.alive && now !== 'ship') arrow(X(me.x), Z(me.z), me.aim, big ? 1.25 : 1, eye === view.selfId ? '#ffffff' : '#f2b84b');
    },
  };
}
