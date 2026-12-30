import { ACESFilmicToneMapping, AdditiveBlending, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial, PerspectiveCamera, RingGeometry, Scene, Vector3, WebGLRenderer } from 'three';
import { WEAPONS } from '../../shared/config';
import { DEFAULT_STYLE, type Style } from '../../shared/style';
import type { PlayerView } from '../../shared/types';
import { Character } from './character/character';
import { createAtlas } from './fx/atlas';
import { bladeFx } from './fx/bladeFx';
import { Particles } from './fx/particles';
import { Slashes } from './fx/slash';
import { SpriteBatch } from './fx/sprites';
import { Tracers } from './fx/tracers';
import { Waves } from './fx/wave';
import { waveBurst } from './fx/waveFx';
import { damp } from './math';

/** Co pokazuje postać: w menu głównym stoi; z bliska stoi, strzela, trzyma miecz, macha nim albo puszcza falę. */
export type Act = 'menu' | 'pose' | 'shoot' | 'blade' | 'swing' | 'wave';
/** Kadr: odległość kamery, punkt patrzenia i najmniejsza szerokość pola widzenia w metrach, high = wysokość kamery na metr odległości. */
const SHOT: Record<Act, { dist: number; x: number; y: number; wide: number; high: number }> = {
  menu: { dist: 7, x: 0, y: 1.2, wide: 2.3, high: 0.17 }, pose: { dist: 5.9, x: -0.12, y: 1.1, wide: 1.9, high: 0.17 }, shoot: { dist: 9, x: 0, y: 1.2, wide: 3.4, high: 0.17 },
  blade: { dist: 4.5, x: -0.42, y: 1.5, wide: 1.5, high: 0.17 }, swing: { dist: 6, x: -0.1, y: 1.2, wide: 2.1, high: 0.17 }, wave: { dist: 13, x: 0, y: 0.5, wide: 7, high: 0.5 },
};
/** tan(połowy kąta widzenia) razy dwa: szerokość kadru na metr odległości przy proporcjach 1:1. */
const VIEW = 0.4252;
export interface Showcase { show(skin: number, style: Style, act: Act): void; /** Obrót w radianach dodany przez gracza. */ turn(by: number): void; run(on: boolean): void;
  /** Rysuje miniaturę wariantu; wołaj w obsłudze zdarzenia, żeby podgląd zdążył wrócić przed odświeżeniem ekranu. */
  snap(out: HTMLCanvasElement, skin: number, style: Style, what: 'face' | 'trail' | 'blade' | 'wave'): void }

const FRONT = Math.PI / 2, SIDE = 0.22;
/** Strzał w zwolnionym tempie, bo przez kadr przeleciałby w kilku klatkach. */
const SLOW = 0.2;
/** Fala wolniej niż w grze, żeby było widać szczegóły. */
const WAVE_SLOW = 0.7;
const base = new Vector3(), tip = new Vector3();

const model = (skin: number, style: Style): PlayerView => ({
  id: 'menu', name: '', isBot: false, skin, style, x: 0, z: 0, vx: 0, vz: 0, dashT: 0, dashCd: 0, dashDx: 0, dashDz: 0, air: 'ground', y: 0, vy: 0, fuel: 0,
  aim: FRONT, hp: 100, armor: 0, alive: true, weapon: 'saber', reloading: false, healing: false, shielded: false, bubble: false, boosted: false, inBush: false, kills: 0,
});

/** Postać z gry na małej scenie w menu. Ma osobny renderer, bo leży nad przyciemnionym tłem; poza menu nic nie rysuje. */
export function createShowcase(canvas: HTMLCanvasElement): Showcase {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  const scene = new Scene(), stage = new Group(), pivot = new Group(), cam = new PerspectiveCamera(24, 1, 0.1, 30);
  const light = (color: number, power: number, x: number, y: number, z: number): void => { const l = new DirectionalLight(color, power); l.position.set(x, y, z); scene.add(l); };
  light(0xfff1dc, 2.6, 2, 4, 5);
  light(0x35e0ff, 2.2, -4, 2, -3);
  light(0xff4fc8, 1.6, 4, 1, -3);
  scene.add(new HemisphereLight(0xb4c6ff, 0x5a4a86, 1.5), stage);
  stage.add(pivot);
  for (const [a, b, o] of [[0.86, 0.9, 0.9], [0.62, 0.86, 0.12], [1, 1.015, 0.45]] as const) {
    const ring = new Mesh(new RingGeometry(a, b, 72).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: 0x35e0ff, transparent: true, opacity: o, blending: AdditiveBlending, depthWrite: false }));
    stage.add(ring);
  }

  const air = new SpriteBatch(1200, createAtlas(), 0.05, 10), tracers = new Tracers(16), particles = new Particles(200), slashes = new Slashes(), waves = new Waves();
  scene.add(air.mesh, slashes.mesh, waves.group);

  let act: Act = 'menu', next = 0, side = 1, dust = 0, shots = 0, back = 0;
  const lens = { ...SHOT.menu };
  let who: Character | null = null, view = model(0, DEFAULT_STYLE), raf = 0, last = 0, time = 0, yaw = 0, w = 0, h = 0;

  function play(dt: number): void {
    // Obrót postaci o kąt t przesuwa kierunek w świecie o -t
    const a = view.aim - pivot.rotation.y;
    if (who && (act === 'shoot' || act === 'swing' || act === 'wave') && (next -= dt) <= 0) {
      if (act === 'shoot') {
        next = 1.5;
        const m = WEAPONS.blaster.muzzle;
        who.anim.shoot('blaster');
        tracers.fire(++shots, 'blaster', stage.position.x + Math.cos(a) * m, 1.12, Math.sin(a) * m, a, view.style[0]);
      } else if (act === 'wave') {
        next = 2;
        who.anim.push();
        waves.add(stage.position.x, 0, a, view.style[3]);
        waveBurst(particles, view.style[3], stage.position.x, 0, a, (n) => n);
      } else {
        next = 1.7;
        side = -side;
        who.swing(view.aim);
        slashes.add('menu', 0, 0, a, side, who.bladeColor, view.style[2]);
      }
    }
    if ((dust += dt) > 0.07) {
      dust = 0;
      if (who?.blade(base, tip)) bladeFx(particles, view.style[2], who.bladeColor, base, tip, who.anim.out.swing > 0.1);
    }
    air.begin();
    tracers.update(dt * SLOW, air);
    particles.update(dt, air);
    air.end();
    slashes.update(dt);
    waves.update(dt * WAVE_SLOW);
  }
  function frame(now: number): void {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)), cw = canvas.clientWidth, ch = canvas.clientHeight;
    last = now;
    if (!cw || !ch) return;
    if (cw !== w || ch !== h) {
      w = cw; h = ch;
      renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
      renderer.setSize(w, h, false);
      cam.aspect = w / h;
      cam.updateProjectionMatrix();
    }
    time += dt;
    // Przy strzale kamera się cofa, a postać staje z boku, żeby w kadrze zmieściła się smuga
    const aside = act === 'shoot' || act === 'wave';
    back = damp(back, aside ? 1 : 0, 7, dt);
    const shot = SHOT[act];
    for (const k of ['dist', 'x', 'y', 'wide', 'high'] as const) lens[k] = damp(lens[k], shot[k], 7, dt);
    // W wąskim polu kamera się cofa, żeby zmieściła się szerokość
    const dist = Math.max(lens.dist, lens.wide / (VIEW * cam.aspect));
    cam.position.set(lens.x, lens.y - 0.15 + dist * lens.high, dist);
    cam.lookAt(lens.x, lens.y, 0);
    stage.position.x = -back * dist * VIEW * cam.aspect * 0.275;
    pivot.rotation.y = yaw + Math.sin(time * 0.6) * 0.35 * (1 - back);
    view.aim = aside ? SIDE : FRONT;
    who?.update(view, false, dt, time);
    play(dt);
    renderer.render(scene, cam);
  }
  return {
    show(skin, style, now) {
      if (now !== act) { act = now; next = 0.7; tracers.clear(); slashes.clear(); particles.clear(); waves.clear(); }
      if (!who || skin !== view.skin || style[1] !== view.style[1] || style[2] !== view.style[2]) {
        who?.dispose();
        view = model(skin, style);
        side = 1;
        who = new Character(view);
        pivot.add(who.group);
      } else if (style[0] !== view.style[0]) { view.style = style; next = 0; tracers.clear(); }
      else if (style[3] !== view.style[3]) { view.style = style; next = 0; waves.clear(); }
      // Przy wyborze postaci miecz zasłaniałby hełm
      view.weapon = act === 'shoot' || act === 'pose' || act === 'wave' ? 'blaster' : 'saber';
    },
    snap(out, skin, style, what) {
      const t = 1.3, dir = what === 'trail', wave = what === 'wave', c = dir || wave ? null : new Character({ ...model(skin, style), weapon: what === 'face' ? 'blaster' : 'saber' });
      stage.visible = slashes.mesh.visible = false;
      waves.clear();
      if (wave) { waves.add(-2.7, 0, 0, style[3]); waves.update(style[3] ? 0.42 : 0.16); }
      air.begin();
      if (dir) {
        const one = new Tracers(1);
        one.fire(3, 'blaster', -1.1, 1.2, 0, 0, style[0]);
        // Po drodze rysuje na próżno, liczy się tylko ostatnia klatka
        for (let i = 0; i < 8; i++) {
          // Sama smuga: z bliska wiązka by ją zasłoniła
          if (i === 7 && style[0]) one.kill(3);
          air.begin(); one.update(0.0074, air);
        }
      }
      air.end();
      if (c) {
        scene.add(c.group);
        for (let i = 0; i < 14; i++) c.update(c.p, false, 0.1, t);
        if (what === 'face') c.group.rotation.y += 0.35;
      }
      const [x, y, d] = wave ? [0.1, 0.5, 13.5] : what === 'face' ? [-0.02, 1.52, 3.3] : dir ? [0, 1.2, 4.2] : [-0.52, 1.6, 3.6];
      cam.aspect = 1;
      cam.updateProjectionMatrix();
      cam.position.set(x, y + d * (wave ? 0.75 : 0.12), d);
      cam.lookAt(x, y, 0);
      renderer.setPixelRatio(1);
      renderer.setSize(out.width, out.height, false);
      renderer.render(scene, cam);
      const g = out.getContext('2d');
      g?.clearRect(0, 0, out.width, out.height);
      g?.drawImage(canvas, 0, 0);
      c?.dispose();
      waves.clear();
      stage.visible = true;
      // Następna klatka przywróci rozmiar podglądu
      w = h = 0;
    },
    turn(by) { yaw += by; },
    run(on) {
      cancelAnimationFrame(raf);
      if (on) { last = performance.now(); raf = requestAnimationFrame(frame); }
    },
  };
}
