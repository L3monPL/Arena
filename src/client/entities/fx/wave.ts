import {
  BoxGeometry, BufferAttribute, BufferGeometry, CustomBlending, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial,
} from 'three';
import { WAVE_FX } from '../../../shared/style';
import * as GL from './waveShaders';

const MAX = 4;
/** Czas życia w sekundach, kolejność jak WAVE_FX. */
const LIFE = [0.42, 0.95, 0.75, 0.8, 1, 1.15, 1.05];
type Part = 'floor' | 'box' | 'wall' | 'card';
/** Bryła dokładana do wzoru na ziemi. */
const EXTRA: (Part | null)[] = [null, 'box', 'wall', 'card', 'box', 'card', 'card'];

/** Siatka u, v w zakresie 0–1; wachlarz i ściana powstają z niej w shaderze. */
function sheet(cols: number, rows: number): BufferGeometry {
  const g = new BufferGeometry(), pos: number[] = [], idx: number[] = [], n = rows + 1;
  for (let i = 0; i <= cols; i++) for (let j = 0; j <= rows; j++) {
    pos.push(i / cols, j / rows, 0);
    if (i < cols && j < rows) { const k = i * n + j; idx.push(k, k + 1, k + n, k + 1, k + n + 1, k + n); }
  }
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  return g;
}
const rnd = (i: number, k: number): number => { const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); };
function instanced(base: BufferGeometry, count: number, seed: (i: number) => number[]): InstancedBufferGeometry {
  const g = new InstancedBufferGeometry();
  g.setIndex(base.index);
  g.setAttribute('position', base.attributes['position']!);
  g.instanceCount = count;
  g.setAttribute('seed', new InstancedBufferAttribute(new Float32Array(Array.from({ length: count }, (_, i) => seed(i)).flat()), 4));
  return g;
}
const COLS = 11, ROWS = 5;
function boxes(): BufferGeometry {
  const n = COLS * ROWS, g = instanced(new BoxGeometry(2, 1, 2).translate(0, 0.5, 0), n, (i) => [(i + 0.5) / n, rnd(i, 1), rnd(i, 2), rnd(i, 3)]);
  g.setAttribute('cell', new InstancedBufferAttribute(new Float32Array(Array.from({ length: n }, (_, i) => [0.08 + (0.84 * (i % COLS)) / (COLS - 1), 0.2 + (0.75 * Math.floor(i / COLS)) / (ROWS - 1)]).flat()), 2));
  return g;
}
function cards(): BufferGeometry {
  const quad = new BufferGeometry();
  quad.setAttribute('position', new BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
  quad.setIndex([0, 1, 2, 0, 2, 3]);
  // Ujemne pierwsze ziarno oznacza kartę, na której rysuje się czarna dziura
  return instanced(quad, 11, (i) => [(i ? 1 : -1) * ((i + 0.5) / 11), rnd(i, 5), rnd(i, 6), rnd(i, 7)]);
}

const SOURCE: Record<Part, { geo: () => BufferGeometry; vert: string; frag: string }> = {
  floor: { geo: () => sheet(32, 1), vert: GL.FLOOR_VERT, frag: GL.FLOOR_FRAG },
  box: { geo: boxes, vert: GL.BOX_VERT, frag: GL.BOX_FRAG },
  wall: { geo: () => sheet(40, 10), vert: GL.WALL_VERT, frag: GL.WALL_FRAG },
  card: { geo: cards, vert: GL.CARD_VERT, frag: GL.CARD_FRAG },
};
const PARTS = Object.keys(SOURCE) as Part[];

/** Fale uderzeniowe: wzór w kształcie pola działania i bryła zależna od wybranego wyglądu. */
export class Waves {
  readonly group = new Group();
  private slots: { age: number; kind: number; uniforms: Record<'uAt' | 'uS' | 'uLife' | 'uFx', { value: number | number[] }>; parts: Record<Part, Mesh<BufferGeometry, ShaderMaterial>> }[] = [];
  private next = 0;
  constructor() {
    const geo = Object.fromEntries(PARTS.map((p) => [p, SOURCE[p].geo()])) as Record<Part, BufferGeometry>;
    for (let i = 0; i < MAX; i++) {
      const uniforms = { uAt: { value: [0, 0, 0, 0] }, uS: { value: 0 }, uLife: { value: 1 }, uFx: { value: 0 } };
      const parts = Object.fromEntries(PARTS.map((p, k) => {
        const m = new Mesh(geo[p], new ShaderMaterial({
          vertexShader: SOURCE[p].vert, fragmentShader: SOURCE[p].frag, uniforms, transparent: true, depthWrite: p === 'box', side: 2,
          blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
        }));
        m.frustumCulled = false; m.renderOrder = 10 + k * 0.1; m.visible = false;
        this.group.add(m);
        return [p, m];
      })) as Record<Part, Mesh<BufferGeometry, ShaderMaterial>>;
      this.slots.push({ age: 9, kind: 0, uniforms, parts });
    }
  }
  add(x: number, z: number, angle: number, kind: number = WAVE_FX.classic): void {
    const s = this.slots[this.next]!;
    this.next = (this.next + 1) % MAX;
    s.age = 0;
    s.kind = kind;
    s.uniforms.uAt.value = [x, 0, z, angle];
    s.uniforms.uFx.value = kind;
    s.uniforms.uLife.value = LIFE[kind]!;
  }
  update(dt: number): void {
    for (const s of this.slots) {
      s.age += dt;
      s.uniforms.uS.value = s.age;
      const on = s.age < LIFE[s.kind]!;
      for (const p of PARTS) s.parts[p].visible = on && (p === 'floor' || p === EXTRA[s.kind]);
    }
  }
  clear(): void { for (const s of this.slots) s.age = 9; this.update(0); }
  dispose(): void {
    this.group.removeFromParent();
    for (const p of PARTS) this.slots[0]!.parts[p].geometry.dispose();
    for (const s of this.slots) for (const p of PARTS) s.parts[p].material.dispose();
  }
}
