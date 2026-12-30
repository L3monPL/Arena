import { CanvasTexture, LinearMipmapLinearFilter, NoColorSpace } from 'three';
import { TAU } from '../math';

/** Kadry atlasu 4x4. RGB to mnożnik cienia, alfa to kształt. */
export const F = {
  puff: 0, glow: 1, streak: 2, star: 3, ring: 4, flame: 5, scorch: 6, splat: 7,
  selfRing: 8, enemyRing: 9, plus: 10, spark: 11, beam: 12, range: 13, scuff: 14, laser: 15,
} as const;
const S = 256;

/** Stały generator, żeby atlas był zawsze taki sam. */
function lcg(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

export function createAtlas(): CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = cv.height = S * 4;
  const x = cv.getContext('2d')!;
  const R = S / 2 - 8;
  const cell = (i: number, draw: (r: () => number) => void): void => {
    x.save();
    x.beginPath();
    x.rect((i % 4) * S, Math.floor(i / 4) * S, S, S);
    x.clip();
    x.translate((i % 4) * S + S / 2, Math.floor(i / 4) * S + S / 2);
    draw(lcg(i * 977 + 13));
    x.restore();
  };
  const radial = (cx: number, cy: number, r: number, stops: [number, string][]): void => {
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
    for (const [o, c] of stops) g.addColorStop(o, c);
    x.fillStyle = g;
    x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill();
  };
  const blob = (r: number, wob: number, n: number, rnd: () => number): void => {
    const pts = Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU, q = r * (1 - wob * rnd()); return [Math.cos(a) * q, Math.sin(a) * q]; });
    x.beginPath();
    for (let i = 0; i <= n; i++) {
      const p = pts[i % n], q = pts[(i + 1) % n], mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
      if (i === 0) x.moveTo(mx, my); else x.quadraticCurveTo(p[0], p[1], mx, my);
    }
    x.fill();
  };

  cell(F.puff, (r) => {
    // Kłąb z jasną górą: dym czyta się jako bryła, nie plama
    for (let i = 0; i < 26; i++) {
      const a = r() * TAU, d = Math.sqrt(r()) * R * 0.52, q = R * (0.26 + r() * 0.24), cy = Math.sin(a) * d;
      const l = Math.round(205 - (cy / R) * 75);
      radial(Math.cos(a) * d, cy, q, [[0, `rgba(${l},${l},${l},.55)`], [0.6, `rgba(${l},${l},${l},.4)`], [1, `rgba(${l},${l},${l},0)`]]);
    }
  });
  cell(F.glow, () => radial(0, 0, R, [[0, 'rgba(255,255,255,1)'], [0.2, 'rgba(255,255,255,.55)'], [0.5, 'rgba(255,255,255,.16)'], [1, 'rgba(255,255,255,0)']]));
  cell(F.streak, () => {
    for (let i = 0; i < 14; i++) {
      const k = 1 - i / 14;
      x.fillStyle = 'rgba(255,255,255,.16)';
      x.beginPath(); x.ellipse(0, 0, R * (0.12 + 0.75 * k * k), R * (0.55 + 0.45 * k), 0, 0, TAU); x.fill();
    }
  });
  cell(F.star, (r) => {
    radial(0, 0, R * 0.7, [[0, 'rgba(255,255,255,1)'], [0.45, 'rgba(255,255,255,.6)'], [1, 'rgba(255,255,255,0)']]);
    x.fillStyle = 'rgba(255,255,255,.95)';
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + r() * 0.3, l = R * (0.55 + r() * 0.42), w = 0.13;
      x.beginPath(); x.moveTo(Math.cos(a - w * 2) * R * 0.2, Math.sin(a - w * 2) * R * 0.2);
      x.lineTo(Math.cos(a) * l, Math.sin(a) * l);
      x.lineTo(Math.cos(a + w * 2) * R * 0.2, Math.sin(a + w * 2) * R * 0.2); x.fill();
    }
  });
  cell(F.ring, () => radial(0, 0, R, [[0, 'rgba(255,255,255,0)'], [0.62, 'rgba(255,255,255,0)'], [0.86, 'rgba(255,255,255,.85)'], [0.93, 'rgba(255,255,255,1)'], [1, 'rgba(255,255,255,0)']]));
  cell(F.flame, (r) => {
    x.filter = 'blur(5px)';
    x.fillStyle = 'rgba(235,105,60,.9)'; blob(R * 0.9, 0.3, 13, r);
    x.fillStyle = 'rgba(255,185,120,1)'; blob(R * 0.64, 0.32, 11, r);
    x.fillStyle = 'rgba(255,255,255,1)'; blob(R * 0.36, 0.3, 9, r);
    x.filter = 'none';
  });
  cell(F.scorch, (r) => {
    radial(0, 0, R * 0.85, [[0, 'rgba(255,255,255,.95)'], [0.5, 'rgba(255,255,255,.7)'], [1, 'rgba(255,255,255,0)']]);
    x.strokeStyle = 'rgba(255,255,255,.22)'; x.lineCap = 'round'; x.filter = 'blur(4px)';
    for (let i = 0; i < 40; i++) {
      const a = r() * TAU, l = R * (0.6 + r() * 0.38);
      x.lineWidth = 2 + r() * 7; x.beginPath(); x.moveTo(Math.cos(a) * R * 0.3, Math.sin(a) * R * 0.3); x.lineTo(Math.cos(a) * l, Math.sin(a) * l); x.stroke();
    }
    x.filter = 'none';
  });
  cell(F.splat, (r) => {
    x.fillStyle = '#fff'; blob(R * 0.5, 0.4, 12, r);
    for (let i = 0; i < 16; i++) {
      const a = r() * TAU, d = R * (0.45 + r() * 0.42), q = R * (0.03 + r() * 0.09);
      x.beginPath(); x.ellipse(Math.cos(a) * d, Math.sin(a) * d, q * 1.6, q, a, 0, TAU); x.fill();
    }
  });
  cell(F.selfRing, () => {
    x.strokeStyle = 'rgba(255,255,255,.95)'; x.lineWidth = 9;
    for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(0, 0, R * 0.86, (i / 4) * TAU + 0.16, ((i + 1) / 4) * TAU - 0.16); x.stroke(); }
    x.strokeStyle = 'rgba(255,255,255,.4)'; x.lineWidth = 3; x.beginPath(); x.arc(0, 0, R * 0.74, 0, TAU); x.stroke();
    // Grot w kierunku +X = kierunek celowania
    x.fillStyle = '#fff'; x.beginPath(); x.moveTo(R, 0); x.lineTo(R * 0.8, -R * 0.13); x.lineTo(R * 0.8, R * 0.13); x.fill();
  });
  cell(F.enemyRing, () => {
    radial(0, 0, R * 0.95, [[0, 'rgba(255,255,255,0)'], [0.6, 'rgba(255,255,255,.06)'], [0.9, 'rgba(255,255,255,.35)'], [1, 'rgba(255,255,255,0)']]);
    x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = 7; x.beginPath(); x.arc(0, 0, R * 0.85, 0, TAU); x.stroke();
  });
  cell(F.plus, () => { x.fillStyle = '#fff'; x.beginPath(); x.roundRect(-R * 0.25, -R * 0.75, R * 0.5, R * 1.5, 14); x.roundRect(-R * 0.75, -R * 0.25, R * 1.5, R * 0.5, 14); x.fill(); });
  cell(F.spark, () => {
    radial(0, 0, R * 0.4, [[0, 'rgba(255,255,255,1)'], [1, 'rgba(255,255,255,0)']]);
    x.fillStyle = '#fff';
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; x.beginPath(); x.moveTo(Math.cos(a) * R * 0.95, Math.sin(a) * R * 0.95); x.quadraticCurveTo(0, 0, Math.cos(a + TAU / 4) * R * 0.95, Math.sin(a + TAU / 4) * R * 0.95); x.quadraticCurveTo(0, 0, Math.cos(a) * R * 0.95, Math.sin(a) * R * 0.95); x.fill(); }
  });
  cell(F.beam, () => {
    // Wzdłuż osi: jasny u podstawy, znika ku górze; w poprzek miękki
    for (let i = -R; i < R; i += 2) {
      const k = (1 - Math.abs(i) / R) ** 1.6, g = x.createLinearGradient(0, R, 0, -R);
      g.addColorStop(0, `rgba(255,255,255,${k})`); g.addColorStop(0.35, `rgba(255,255,255,${k * 0.45})`); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(i, -R, 2, R * 2);
    }
  });
  cell(F.range, () => {
    radial(0, 0, R * 0.96, [[0, 'rgba(255,255,255,.12)'], [0.75, 'rgba(255,255,255,.18)'], [1, 'rgba(255,255,255,.42)']]);
    x.strokeStyle = '#fff'; x.lineWidth = 6; x.setLineDash([26, 14]); x.beginPath(); x.arc(0, 0, R * 0.96, 0, TAU); x.stroke(); x.setLineDash([]);
  });
  cell(F.scuff, (r) => { x.filter = 'blur(6px)'; x.fillStyle = 'rgba(255,255,255,.8)'; x.scale(1, 0.62); blob(R * 0.8, 0.35, 10, r); x.filter = 'none'; });
  cell(F.laser, () => {
    // Prosty pręt na całą wysokość kadru: elipsa rozciągnięta wzdłuż toru wyglądała jak soczewka
    x.fillStyle = 'rgba(255,255,255,.3)';
    for (let i = 0; i < 5; i++) { const w = R * (0.95 - i * 0.13), h = R * (1 - i * 0.012); x.beginPath(); x.roundRect(-w, -h, w * 2, h * 2, [w, w, w, w].map((c) => c * 0.35)); x.fill(); }
  });

  const t = new CanvasTexture(cv);
  t.colorSpace = NoColorSpace;
  t.minFilter = LinearMipmapLinearFilter;
  t.flipY = false;
  t.anisotropy = 4;
  return t;
}
