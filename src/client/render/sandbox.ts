import { CapsuleGeometry, Mesh, MeshStandardMaterial, MeshToonMaterial } from 'three';
import { DROP } from '../../shared/config';
import { PLANET } from '../../shared/mapPlanet';
import { stepMovement } from '../../shared/movement';
import type { InputCmd, MoveState } from '../../shared/types';
import type { Quality } from '../contracts';
import { createWorld } from './index';

/** Strona testowa: WASD, mysz, R/F = wyżej/niżej, K = wstrząs, 1/2/3 = jakość; ?q=&x=&z=&y= ustawia stan początkowy. */
const canvas = document.querySelector<HTMLCanvasElement>('#game')!, hud = document.querySelector<HTMLElement>('#hud')!;
const params = new URLSearchParams(location.search), num = (k: string, d: number): number => Number(params.get(k) ?? d);
const isQuality = (v: string | null): v is Quality => v === 'low' || v === 'medium' || v === 'high';
const q = params.get('q');
const t0 = performance.now();
const world = createWorld(canvas, PLANET, isQuality(q) ? q : 'medium');
const boot = performance.now() - t0;

const hero = new Mesh(new CapsuleGeometry(0.42, 0.95, 6, 14), new MeshStandardMaterial({ color: 0x2f78b8, roughness: 0.6 }));
const foe = new Mesh(new CapsuleGeometry(0.42, 0.95, 6, 14), new MeshToonMaterial({ color: 0xc23a2c }));
for (const m of [hero, foe]) { m.castShadow = m.receiveShadow = true; m.position.y = 0.9; world.scene.add(m); }
const me: MoveState = { x: num('x', 0), z: num('z', 4), vx: 0, vz: 0, dashT: 0, dashCd: 0, dashDx: 0, dashDz: 0, air: 'ground', y: num('y', 0), vy: 0, fuel: 0 };
const keys = new Set<string>(), mouse = { x: innerWidth / 2, y: innerHeight / 2 };
addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (e.code === 'KeyK') world.shake(0.8);
  const n = ({ Digit1: 'low', Digit2: 'medium', Digit3: 'high' } as Record<string, Quality>)[e.code];
  if (n) world.setQuality(n);
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('pointermove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; });

const cmd: InputCmd = { seq: 0, mx: 0, mz: 0, aim: 0, aimDist: 0, fire: false, heal: false, reload: false, interact: false, dash: false, bubble: false, wave: false, jet: false, slot: -1 };
function step(dt: number): void {
  const d = (a: string, b: string): number => (keys.has(a) ? 1 : 0) - (keys.has(b) ? 1 : 0);
  cmd.mx = d('KeyD', 'KeyA'); cmd.mz = d('KeyS', 'KeyW'); cmd.dash = keys.has('Space');
  stepMovement(me, cmd, 1, dt, PLANET);
  me.y = Math.max(0, Math.min(DROP.shipY, me.y + d('KeyR', 'KeyF') * 15 * dt));
  world.setFocus(me.x, me.z, me.y);
  hero.position.set(me.x, me.y + 0.9, me.z);
  foe.position.x = me.x + 3.5; foe.position.z = me.z + 1;
  world.render(dt);
}

let last = performance.now(), frames = 0, acc = 0, cpu = 0;
function loop(now: number): void {
  requestAnimationFrame(loop);
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)), a = performance.now();
  last = now;
  step(dt);
  cpu += performance.now() - a; frames++; acc += dt;
  if (acc < 0.5) return;
  const i = world.renderer.info.render;
  hud.textContent = `${(frames / acc).toFixed(0)} fps | CPU ${(cpu / frames).toFixed(1)} ms | ${i.calls} wywołań | ${(i.triangles / 1000).toFixed(0)} tys. trójkątów | ${canvas.width}x${canvas.height} | x ${me.x.toFixed(1)} z ${me.z.toFixed(1)} y ${me.y.toFixed(1)} | start ${boot.toFixed(0)} ms`;
  frames = 0; acc = 0; cpu = 0;
}
requestAnimationFrame(loop);

/** Najlepsza z kilku serii, bo na wspólnym komputerze pomiar zakłócają inne programy. */
function bench(n = 10, series = 8): number {
  const gl = world.renderer.getContext(), px = new Uint8Array(4);
  let best = Infinity;
  for (let k = 0; k < series; k++) {
    const s = performance.now();
    for (let i = 0; i < n; i++) step(1 / 60);
    // readPixels wymusza dokończenie pracy GPU
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    best = Math.min(best, (performance.now() - s) / n);
  }
  return Math.round(best * 10) / 10;
}

function go(x: number, z: number, y = 0): void {
  me.x = x; me.z = z; me.y = y; mouse.x = innerWidth / 2; mouse.y = innerHeight / 2;
  for (let i = 0; i < 110; i++) step(1 / 60);
}
/** Zrzut z canvasa działa także przy ukrytej karcie; to = adres odbierający JPEG. */
async function shot(to: string, name: string, x: number, z: number, y = 0): Promise<string> {
  go(x, z, y);
  const { calls, triangles } = world.renderer.info.render;
  const body = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.9));
  await fetch(`${to}?n=${name}`, { method: 'POST', body, mode: 'no-cors' });
  return `${name}: ${calls} wywołań, ${triangles} trójkątów`;
}
/** Koszt poszczególnych elementów: czas klatki po wyłączeniu każdego z nich. */
function profile(): Record<string, number> {
  const r = world.renderer, out: Record<string, number> = { calosc: bench() };
  r.shadowMap.autoUpdate = false; out.bezCieni = bench(); r.shadowMap.autoUpdate = true;
  world.scene.children.forEach((c, i) => { if (!c.visible) return; c.visible = false; out[`bez_${i}_${c.type}`] = bench(); c.visible = true; });
  return out;
}
Object.assign(window, { sandbox: { world, me, bench, go, shot, profile } });
