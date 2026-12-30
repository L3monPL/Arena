import type { RenderView, WorldRenderer } from '../contracts';
import { PLAYER } from '../../shared/config';
import { barCell, cell, classCell, el, place, textCell } from './dom';

type Project = WorldRenderer['worldToScreen'];
const HEAD_Y = 2.95;

function plate(layer: HTMLElement) {
  const root = el('div', 'da-plate', layer);
  root.style.display = 'none';
  const name = el('span', '', root);
  const bars = el('div', 'da-pbar', root);
  const reload = el('div', 'da-preload', root);
  return {
    seen: 0, id: '', free: true,
    show: cell<boolean>((v) => { root.style.display = v ? '' : 'none'; }),
    at: place(root),
    name: textCell(name),
    hp: barCell(el('i', 'h', bars)),
    armor: barCell(el('i', 'a', bars)),
    reload: barCell(el('i', '', reload)),
    reloading: classCell(root, 'reloading'),
    own: classCell(root, 'own'),
    watched: classCell(root, 'watched'),
    shield: classCell(root, 'shield'),
  };
}
type Plate = ReturnType<typeof plate>;

export function createPlates(root: HTMLElement) {
  const layer = el('div', 'da-plates', root);
  const pool: Plate[] = [];
  const byId = new Map<string, Plate>();
  let frame = 0;
  const free = (id: string, p: Plate): void => { p.free = true; p.show(false); byId.delete(id); };

  return {
    clear(): void { for (const [id, p] of byId) free(id, p); },
    update(view: RenderView, project: Project): void {
      frame++;
      for (const p of view.players) {
        // W promie wszyscy stoją w jednym punkcie, a własny pasek przydaje się dopiero na ziemi
        if (!p.alive || p.air === 'ship' || (p.air === 'fall' && p.id === view.selfId)) continue;
        const s = project(p.x, p.y + HEAD_Y, p.z);
        if (!s.visible) continue;
        let n = byId.get(p.id);
        if (!n) {
          n = pool.find((q) => q.free);
          if (!n) { n = plate(layer); pool.push(n); }
          n.free = false;
          byId.set(p.id, n);
          n.name(p.name);
          n.own(p.id === view.selfId);
        }
        n.seen = frame;
        n.watched(p.id === view.focusId && p.id !== view.selfId);
        n.at(s.x, s.y);
        n.hp(p.hp / PLAYER.maxHp);
        n.armor(p.armor / PLAYER.maxArmor);
        n.shield(p.shielded);
        const r = p.id === view.selfId ? view.self?.reloadProgress ?? 0 : 0;
        n.reloading(r > 0);
        if (r > 0) n.reload(r);
        n.show(true);
      }
      for (const [id, n] of byId) if (n.seen !== frame) free(id, n);
    },
  };
}

const NUM_LIFE = 0.85;
/** Śruciny jednego strzału sumują się w jedną liczbę. */
const MERGE = 0.14;

export function createNumbers(root: HTMLElement) {
  const layer = el('div', 'da-numbers', root);
  const items = Array.from({ length: 20 }, () => {
    const n = el('b', '', layer);
    n.style.opacity = '0';
    return {
      n, t: NUM_LIFE, x: 0, z: 0, sum: 0, target: '', jitter: 0,
      text: textCell(n), armor: classCell(n, 'armor'), big: classCell(n, 'big'),
      opacity: cell<number>((v) => { n.style.opacity = String(v); }), at: place(n),
    };
  });
  let next = 0;
  return {
    clear(): void { for (const i of items) { i.t = NUM_LIFE; i.opacity(0); } },
    add(target: string, damage: number, x: number, z: number, armor: boolean): void {
      let i = items.find((q) => q.target === target && q.t < MERGE);
      if (!i) {
        i = items[next]!;
        next = (next + 1) % items.length;
        i.sum = 0;
        i.t = 0;
        i.target = target;
        i.jitter = (Math.random() - 0.5) * 36;
      }
      i.x = x;
      i.z = z;
      i.sum += damage;
      i.text(Math.round(i.sum));
      i.armor(armor);
      i.big(i.sum >= 60);
    },
    update(dt: number, project: Project): void {
      for (const i of items) {
        if (i.t >= NUM_LIFE) continue;
        i.t += dt;
        const k = Math.min(1, i.t / NUM_LIFE);
        const s = project(i.x, 1.9, i.z);
        i.opacity(!s.visible || k >= 1 ? 0 : k < 0.6 ? 1 : Math.round((1 - k) * 25) / 10);
        i.at(s.x + i.jitter * k, s.y - 46 * (1 - (1 - k) ** 3));
      }
    },
  };
}
