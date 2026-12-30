import type { GameMap } from '../../shared/types';

const ROOFS = new Set(['habitat', 'hangar', 'lab', 'reactor', 'shipWreck']);
const GLOWING = new Set(['crystal', 'generator', 'pod']);
const C = { ground: '#4a4075', road: '#6d5ca0', bush: '#2b8d8f', roof: '#c3cde0', ridge: '#5d6790', stone: '#262344', wood: '#8b93b8', glow: '#35e0ff' };

export interface Place { name: string; x: number; z: number }

/** Stała część mapy, rysowana raz do bufora o boku n pikseli. */
export function bakeMap(map: GameMap, n: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  const k = n / (map.half * 2);
  const p = (v: number): number => (v + map.half) * k;
  g.fillStyle = C.ground;
  g.fillRect(0, 0, n, n);
  g.lineCap = 'round';
  g.strokeStyle = C.road;
  for (const r of map.roads) {
    g.lineWidth = r.width * k;
    g.beginPath();
    g.moveTo(p(r.x1), p(r.z1));
    g.lineTo(p(r.x2), p(r.z2));
    g.stroke();
  }
  g.fillStyle = C.bush;
  for (const b of map.bushes) {
    g.beginPath();
    g.arc(p(b.x), p(b.z), b.r * k, 0, 7);
    g.fill();
  }
  for (const o of map.obstacles) {
    const roof = ROOFS.has(o.kind);
    g.fillStyle = roof ? C.roof : GLOWING.has(o.kind) ? C.glow : o.surface === 'stone' ? C.stone : C.wood;
    g.save();
    g.translate(p(o.x), p(o.z));
    g.rotate(o.rot);
    if (o.shape.type === 'circle') {
      g.beginPath();
      g.arc(0, 0, Math.max(0.6, o.shape.r) * k, 0, 7);
      g.fill();
    } else {
      const w = o.shape.w * k;
      const d = Math.max(0.6, o.shape.d) * k;
      g.fillRect(-w / 2, -d / 2, w, d);
      if (roof) {
        g.strokeStyle = C.ridge;
        g.lineWidth = Math.max(1, 0.35 * k);
        g.strokeRect(-w / 2, -d / 2, w, d);
        g.beginPath();
        g.moveTo(-w / 2, 0);
        g.lineTo(w / 2, 0);
        g.stroke();
      }
    }
    g.restore();
  }
  return c;
}

/** Nazwy miejsc na przezroczystym tle; leżą nad liniami mapy taktycznej, żeby trasa i koła ich nie przekreślały. */
export function bakeNames(half: number, n: number, dpr: number, places: readonly Place[]): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  const size = Math.max(9.5, Math.min(13, n / dpr / 32)) * dpr;
  g.font = `700 ${size}px "Avenir Next","Segoe UI",Roboto,system-ui,sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = 3.5 * dpr;
  g.strokeStyle = '#0a0718e6';
  g.fillStyle = '#ffffff';
  const at = (v: number): number => (v + half) / (half * 2) * n;
  const put: { x: number; y: number; w: number }[] = [];
  for (const { name, x, z } of places) {
    // Podpis nie może wyjść poza mapę ani wejść na sąsiedni
    const w = g.measureText(name).width / 2 + 4 * dpr, px = Math.max(w, Math.min(n - w, at(x)));
    let py = at(z);
    for (const o of put) if (Math.abs(o.x - px) < o.w + w && Math.abs(o.y - py) < size * 1.25) py = o.y + size * 1.25;
    put.push({ x: px, y: py, w });
    g.strokeText(name, px, py);
    g.fillText(name, px, py);
  }
  return c;
}
