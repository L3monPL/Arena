import { Color, Vector3, type Scene } from 'three';
import type { GameEvent, GameMap, PlayerView, ZoneView } from '../../shared/types';
import type { EntityLayer, Quality, RenderView } from '../contracts';
import { Character } from './character/character';
import { disposeJetpack } from './character/jetpack';
import { disposeSkinGeometries, skinGeometry } from './character/model';
import { BODIES } from './character/skins';
import { F } from './fx/atlas';
import { bladeFx } from './fx/bladeFx';
import { jetFx, LandingMarks, landFx, leapFx } from './fx/drop';
import { Effects } from './fx/effects';
import { RangeRing } from './fx/rangeRing';
import { Shields } from './fx/shield';
import { Mode } from './fx/sprites';
import { ABOVE_STORM, StormZone } from './fx/zone';
import { PropBatch } from './loot/batch';
import { LootField, lootColor } from './loot/field';
import { rand } from './math';
import { DropShip } from './ship/ship';
import { disposeWeaponModels } from './weapons/models';

/** Łuk zamachu kogoś, kogo nie widać. */
const SLASH = new Color(0x35b8ff);
const AMBER = new Color(0xffa030);
/** Kolory pierścieni pod postaciami: własny, oglądany po odpadnięciu, wróg. */
const RING = { self: new Color(0x35e0ff), watched: new Color(0xe6f0ff), enemy: new Color(0xff3a4a) };
const base = new Vector3(), tip = new Vector3();
const BULLET_Y = 1.12;
/** Po tylu sekundach nieobecności gracz na pewno wyszedł, a nie siedzi w krzaku. */
const FORGET = 90;

export class Entities implements EntityLayer {
  private chars = new Map<string, Character>();
  private fx: Effects;
  private props: PropBatch;
  private loot: LootField;
  private shields = new Shields();
  private frame = 0;
  private time = 0;
  private trailT = 0;
  /** Sekundy do następnego wyładowania w kadrze. */
  private boltT = 0;
  /** Nigdy nierysowana postać: bez niej three.js zwalnia shadery po zakończeniu meczu. */
  private keeper: Character | null = null;

  private range: RangeRing;
  private storm: StormZone;
  private zone: ZoneView | null = null;
  private ship: DropShip;
  private marks: LandingMarks;

  /** Animator zaczyna od cięcia w stronę malejącego kąta i zmienia stronę co zamach; łuk musi iść za ostrzem. */
  private side = new WeakMap<Character, number>();

  constructor(private scene: Scene, map: GameMap, q: Quality) {
    this.range = new RangeRing(map);
    this.storm = new StormZone(scene, map.half, q);
    this.fx = new Effects(scene, q);
    this.ship = new DropShip(scene, this.fx);
    this.marks = new LandingMarks(map);
    this.props = new PropBatch();
    this.props.mesh.renderOrder = ABOVE_STORM;
    this.loot = new LootField(this.props, this.fx);
    scene.add(this.props.mesh, this.shields.mesh, this.range.mesh);
    // Geometrie z góry, żeby wejście nowego gracza nie przycinało klatki
    for (let i = 0; i < BODIES.length; i++) skinGeometry(i);
  }

  warm(view: RenderView, draw: () => void): void {
    const p = view.players.find((q) => q.id === view.selfId), fx = this.fx;
    if (!p) return;
    const { x, z } = p;
    // Mecz pokazowy kończy się w promie, a rozgrzać trzeba postacie na ziemi i w powietrzu
    view.players.forEach((q, i) => Object.assign(q, { air: 'ground', y: 0, vx: 0, vz: 0, x: x + (i % 4) * 2 - 3, z: z + Math.floor(i / 4) * 2 - 2 }));
    this.update(view, 0.2);
    for (const w of ['blaster', 'scatter', 'rotary'] as const) { fx.muzzle(w, x, 1, z, 0); }
    fx.tracers.fire(-1, 'blaster', x, 1, z, 0);
    for (const s of ['wood', 'stone', 'dirt'] as const) fx.impact(s, x, 1, z, 1, 0);
    fx.hit(x, z, 1, 0, true, 20); fx.hit(x, z, 1, 0, false, 20);
    fx.crateBreak(x, z); fx.spawn(x, z);
    leapFx(fx, x, 3, z); landFx(fx, x, z);
    fx.slashes.add(p.id, x, z, 0, 1, SLASH); fx.bolts.add(x, z, 0, 5);
    // Cztery warianty obejmują wszystkie bryły fali
    for (const kind of [0, 1, 2, 3]) fx.wave(x, z, 0, kind);
    p.shielded = true;
    this.update(view, 0.016);
    // Mecz pokazowy może nie mieć jeszcze burzy, a jej shadery też muszą być gotowe
    this.storm.update({ x, z, r: 6, nextX: x, nextZ: z, nextR: 3, stage: 0, stages: 1, shrinking: false, timeLeft: 0, dps: 0 }, 1);
    this.ship.warm(true);
    draw();
    this.ship.warm(false);
    this.keeper ??= new Character(p);
    this.scene.add(this.keeper.group);
    // Ostrze ma własny shader i rysuje się dopiero wysunięte, a na starcie nikt nie trzyma miecza
    const armed = { ...p, weapon: 'saber' as const, alive: true };
    for (let i = 0; i < 6; i++) this.keeper.update(armed, false, 0.05, this.time);
    draw();
    for (let i = 0; i < 6; i++) this.keeper.update({ ...armed, air: 'fall', y: 2, vy: -5 }, false, 0.05, this.time);
    draw();
    this.keeper.group.visible = false;
    draw();
    this.clear();
  }

  update(view: RenderView, dt: number): void {
    this.frame++; this.time += dt; this.trailT += dt;
    const trail = this.trailT > 0.07;
    if (trail) this.trailT = 0;
    const focus = view.players.find((p) => p.id === view.focusId);
    this.fx.begin();
    this.shields.begin(this.time);
    this.zone = view.zone;
    this.storm.update(view.zone, dt);
    this.ship.update(view.ship, focus, view.phase === 'waiting', dt, this.time);
    for (const p of view.players) {
      let c = this.chars.get(p.id);
      if (c && c.p.skin !== p.skin) { c.dispose(); this.chars.delete(p.id); c = undefined; }
      if (!c) { c = new Character(p); this.chars.set(p.id, c); this.scene.add(c.group); }
      c.seen = this.frame;
      c.update(p, p.id === view.focusId, dt, this.time);
    }
    for (const [id, c] of this.chars) {
      if (c.seen !== this.frame) {
        c.update(null, false, dt, this.time);
        if (c.absent > FORGET) { c.dispose(); this.chars.delete(id); continue; }
      }
      this.decorate(c, id === view.focusId, id === view.selfId, trail);
    }
    this.range.update(focus, dt);
    this.discharge(focus, dt);
    this.loot.update(view.loot, view.crates, focus, dt);
    this.fx.update(dt);
    this.fx.end();
    this.shields.end();
  }

  /** Wyładowania tylko tam, gdzie patrzy kamera, i tylko w burzy. */
  private discharge(f: PlayerView | undefined, dt: number): void {
    const s = this.zone;
    if (!s || (this.boltT -= dt) > 0) return;
    this.boltT = rand(0.12, 0.6);
    if (!f || f.air !== 'ground') return;
    // Kilka losowań: przy granicy większość kadru leży jeszcze w kole
    for (let i = 0; i < 4; i++) {
      const x = f.x + rand(-22, 22), z = f.z + rand(-15, 12), d = Math.hypot(x - s.x, z - s.z) - s.r;
      if (d < 2.5) continue;
      // Tuż za ścianą iskra biegnie wzdłuż niej, żeby nie wpadała do bezpiecznego koła
      const a = d < 7 ? Math.atan2(z - s.z, x - s.x) + Math.PI / 2 : rand(0, Math.PI * 2);
      this.fx.bolts.add(x, z, a, rand(4, 8));
      return;
    }
  }

  /** Pierścień, tarcza, kurz i smużki: wszystko, co towarzyszy żywej postaci. */
  private decorate(c: Character, focus: boolean, self: boolean, trail: boolean): void {
    const p = c.p, seen = c.opacity;
    this.shields.push(p.x, p.y, p.z, c.shield * seen);
    this.shields.push(p.x, p.y, p.z, c.bubble * seen, true);
    if (c.drop === 'jump') leapFx(this.fx, p.x, p.y, p.z);
    else if (c.drop === 'land') landFx(this.fx, p.x, p.z);
    if (!p.alive || seen < 0.05) return;
    if (p.air !== 'ground') {
      this.marks.shadow(this.fx, p.x, p.y, p.z, seen);
      if (focus) this.marks.target(this.fx, p.x, p.y, p.z, self ? RING.self : RING.watched, seen, this.time);
      jetFx(this.fx, c.nozzle, c.thrust.k, seen, this.time, trail);
      return;
    }
    // Pierścień narasta, gdy postać wstaje z lądowania
    const a = seen * c.grounded;
    // Oglądany nie jest wrogiem, ale nie jest też mną: ten sam pierścień w jasnym kolorze
    this.fx.slashes.follow(p.id, p.x, p.z);
    if (focus) this.fx.ground.push(p.x, 0.03, p.z, 1.75, c.anim.yaw, F.selfRing, self ? RING.self : RING.watched, 0.95 * a, 0, Mode.Flat);
    else this.fx.ground.push(p.x, 0.03, p.z, 1.45, 0, F.enemyRing, RING.enemy, 0.75 * a, 0.05, Mode.Flat);
    if (p.boosted) this.fx.ground.push(p.x, 0.025, p.z, 2.6 + Math.sin(this.time * 9) * 0.2, 0, F.glow, AMBER, 0.55 * a, 1, Mode.Flat);
    const step = c.anim.out.step;
    if (step !== 0 && c.absent === 0) {
      const y = c.anim.yaw + (step * Math.PI) / 2, x = p.x - Math.cos(y) * 0.12, z = p.z - Math.sin(y) * 0.12;
      this.fx.emit('stepDust', x, 0.1, z, -p.vx * 0.12 + rand(-0.4, 0.4), 0.3, -p.vz * 0.12 + rand(-0.4, 0.4));
    }
    if (!trail || c.absent > 0) return;
    if (p.style[2] && c.blade(base, tip)) bladeFx(this.fx.particles, p.style[2], c.bladeColor, base, tip, c.anim.out.swing > 0.1);
    const s = this.zone;
    if (s && Math.random() < 0.16 && Math.hypot(p.x - s.x, p.z - s.z) > s.r) this.fx.emit('stormPuff', p.x - rand(0.6, 1.4), rand(0.2, 0.9), p.z + rand(-0.8, 0.8), rand(2.4, 4), 0.3, rand(-0.3, 0.6));
    if (p.dashT > 0) this.fx.emit('dust', p.x + rand(-0.3, 0.3), 0.2, p.z + rand(-0.3, 0.3), rand(-1, 1), 0.6, rand(-1, 1));
    if (p.boosted && Math.random() < 0.7) this.fx.emit('amber', p.x + rand(-0.45, 0.45), rand(0.2, 1.4), p.z + rand(-0.45, 0.45), 0, 1.2, 0);
    if (p.healing && Math.random() < 0.45) this.fx.emit('heal', p.x + rand(-0.5, 0.5), rand(0.6, 1.4), p.z + rand(-0.5, 0.5), 0, 1.1, 0);
  }

  handleEvent(ev: GameEvent, view: RenderView): void {
    const fx = this.fx;
    switch (ev.t) {
      case 'shot': {
        const c = this.chars.get(ev.by), first = ev.bullets[0];
        const y = ev.weapon === 'rotary' ? 0.95 : BULLET_Y;
        const aim = c?.absent === 0 ? c.p.aim : first?.angle ?? 0;
        fx.muzzle(ev.weapon, ev.x, y, ev.z, aim);
        for (const b of ev.bullets) fx.tracers.fire(b.id, ev.weapon, ev.x, y, ev.z, b.angle, c?.p.style[0]);
        if (!c) break;
        c.anim.shoot(ev.weapon);
        break;
      }
      case 'impact': {
        const t = fx.tracers.impact(ev.bullet, ev.x, ev.z);
        fx.impact(ev.surface, ev.x, t?.y ?? BULLET_Y, ev.z, t?.dx ?? 0, t?.dz ?? 0);
        break;
      }
      case 'hit': {
        const c = this.chars.get(ev.target), s = this.chars.get(ev.by);
        let dx = c && s ? c.p.x - s.p.x : 0, dz = c && s ? c.p.z - s.p.z : 0;
        const l = Math.hypot(dx, dz) || 1;
        dx /= l; dz /= l;
        fx.hit(ev.x, ev.z, dx, dz, ev.armor, ev.damage);
        if (c) { c.hitFlash(); c.anim.hit(dx, dz, Math.min(1, 0.3 + ev.damage / 60)); }
        break;
      }
      case 'kill': {
        const c = this.chars.get(ev.target), s = ev.by ? this.chars.get(ev.by) : undefined;
        c?.anim.die(s && s !== c ? ev.x - s.p.x : rand(-1, 1), s && s !== c ? ev.z - s.p.z : rand(-1, 1));
        for (let i = 0; i < 5; i++) fx.emit('dust', ev.x, 0.2, ev.z, rand(-2.4, 2.4), 0.5, rand(-2.4, 2.4));
        break;
      }
      case 'stormHit': {
        this.chars.get(ev.target)?.hitFlash();
        for (let i = 0; i < 5; i++) fx.emit('spark', ev.x + rand(-0.3, 0.3), rand(0.4, 1.7), ev.z + rand(-0.3, 0.3), rand(-4, 4), rand(0, 4), rand(-4, 4));
        fx.emit('stormPuff', ev.x, 1, ev.z);
        break;
      }
      case 'swing': {
        const c = this.chars.get(ev.by);
        const dir = -(c && this.side.get(c) || 1);
        if (c) { this.side.set(c, dir); c.swing(ev.angle); }
        fx.slashes.add(ev.by, c?.absent === 0 ? c.p.x : ev.x, c?.absent === 0 ? c.p.z : ev.z, ev.angle, dir, c?.bladeColor ?? SLASH, c?.p.style[2]);
        break;
      }
      case 'bubble': fx.ringAt(ev.x, ev.z, RING.self, 1.3); break;
      case 'wave': {
        const c = this.chars.get(ev.by), at = c?.absent === 0 ? c.p : ev;
        fx.wave(at.x, at.z, ev.angle, c?.p.style[3]);
        c?.anim.push();
        break;
      }
      case 'reflect': {
        const y = fx.tracers.seen(ev.bullet)?.y ?? BULLET_Y;
        fx.deflect(ev.bullet, ev.x, ev.z);
        fx.tracers.fire(ev.id, ev.weapon, ev.x, y, ev.z, ev.angle, this.chars.get(ev.by)?.p.style[0]);
        break;
      }
      case 'deflect': fx.deflect(ev.bullet, ev.x, ev.z); break;
      // Na początku meczu wszyscy trafiają od razu do promu
      case 'spawn': if (view.players.find((p) => p.id === ev.id)?.air !== 'ship') { this.chars.get(ev.id)?.anim.spawn(); fx.spawn(ev.x, ev.z); } break;
      case 'crateBreak': fx.crateBreak(ev.x, ev.z); break;
      case 'pickup': {
        const c = lootColor(ev.kind, ev.weapon);
        fx.ringAt(ev.x, ev.z, c, 1); fx.glints(ev.x, 0.6, ev.z, c, 10);
        break;
      }
      case 'reload': {
        this.chars.get(ev.by)?.anim.startReload();
        break;
      }
      case 'heal': {
        const c = this.chars.get(ev.by);
        if (c) fx.glints(c.p.x, 1, c.p.z, lootColor('medkit', undefined), 8);
        break;
      }
      case 'dash': {
        const c = this.chars.get(ev.by);
        if (!c) break;
        const p = c.p, l = Math.hypot(p.dashDx, p.dashDz);
        const dx = l > 0.1 ? p.dashDx : Math.cos(p.aim), dz = l > 0.1 ? p.dashDz : Math.sin(p.aim);
        c.anim.dash(dx, dz); fx.dash(ev.x, ev.z, dx, dz);
        break;
      }
      case 'matchStart': this.fx.decals.clear(); break;
      default: break;
    }
  }

  setQuality(q: Quality): void { this.fx.setQuality(q); this.storm.setQuality(q); }
  clear(): void {
    for (const c of this.chars.values()) c.dispose();
    this.chars.clear();
    this.loot.clear();
    this.range.clear();
    this.storm.clear();
    this.ship.clear();
    this.zone = null;
    this.fx.clear();
    this.shields.begin(0); this.shields.end();
  }
  dispose(): void {
    this.clear();
    this.keeper?.dispose();
    this.fx.dispose(); this.props.dispose(); this.range.dispose(); this.storm.dispose(); this.shields.dispose(); this.ship.dispose();
    disposeJetpack(); disposeSkinGeometries(); disposeWeaponModels();
  }
}
