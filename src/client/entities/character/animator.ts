import { Quaternion, Vector3, type Bone, type Object3D } from 'three';
import { PLAYER, SABER, WEAPONS } from '../../../shared/config';
import type { PlayerView, WeaponId } from '../../../shared/types';
import { clamp, damp, dampAngle, lerp, smooth, Spring, TAU, wrapAngle } from '../math';
import type { WeaponModel } from '../weapons/models';
import { FallPose } from './fallPose';
import { solveArm } from './ik';
import { B, DIM } from './rig';

interface Hold { x: number; y: number; twist: number; two: boolean; kick: number; rise: number }
/** Jak postać trzyma daną broń. */
const HOLD: Record<WeaponId, Hold> = {
  blaster: { x: -0.1, y: 1.13, twist: 0.3, two: false, kick: 0.13, rise: 0.55 },
  scatter: { x: -0.08, y: 1.05, twist: -0.5, two: true, kick: 0.22, rise: 0.4 },
  rifle: { x: -0.08, y: 1.12, twist: -0.5, two: true, kick: 0.13, rise: 0.22 },
  lance: { x: -0.08, y: 1.13, twist: -0.55, two: true, kick: 0.26, rise: 0.35 },
  rotary: { x: -0.14, y: 0.9, twist: -0.5, two: true, kick: 0.05, rise: 0.04 },
  saber: { x: -0.2, y: 1.0, twist: -0.15, two: false, kick: 0, rise: 0 },
};
/** Ostrze zatacza trochę więcej niż stożek trafień, żeby brzeg zasięgu nie wyglądał na pudło. */
const SWEEP = (WEAPONS.saber.melee?.arc ?? 1) + 0.35;
const X = new Vector3(1, 0, 0), S = new Vector3(), T = new Vector3(), q = new Quaternion(), ax = new Vector3();

export interface AnimOut {
  /** Stopa właśnie dotknęła ziemi: 0 brak, 1 lewa, -1 prawa. */
  step: number;
  /** 0..1 widoczność ze śmierci i odrodzenia. */
  fade: number;
  spin: number;
  /** 0..1 siła trwającego zamachu, 0 = brak. */
  swing: number;
  /** 0..1 jak bardzo ostrze ma być wysunięte. */
  blade: number;
}

export class Animator {
  readonly out: AnimOut = { step: 0, fade: 1, spin: 0, swing: 0, blade: 1 };
  yaw = 0;
  private t = Math.random() * 10;
  private phase = 0;
  private hipYaw = 0;
  private back = false;
  private speed = 0;
  private lean = 0;
  private side = 0;
  private recoil = new Spring(260, 20);
  private rise = new Spring(190, 17);
  private stagger = new Spring(120, 11);
  private staggerX = new Spring(120, 11);
  private hatS = new Spring(240, 13);
  private clothX = new Spring(70, 8);
  private clothZ = new Spring(70, 8);
  private tailX = new Spring(38, 5);
  private tailZ = new Spring(38, 5);
  private reload = 0;
  private reloadT = 0;
  private heal = 0;
  private roll = 9;
  private rollX = 0;
  private rollZ = 1;
  private dead = -1;
  private deadX = 0;
  private deadZ = -1;
  private born = 9;
  private swap = 1;
  private spinV = 0;
  private swingT = 9;
  /** Strona, z której rusza zamach: 1 = lewa; zmienia się co zamach. */
  private swingSide = 1;
  private swingAt = 0;
  private landT = 9;
  private pushT = 9;
  readonly fall = new FallPose();

  constructor(private b: Bone[], private weapon: Object3D, private girth: number, private capeOut: number, private skirt: boolean, private helmet = false) {}

  reset(yaw: number): void {
    this.yaw = yaw; this.dead = -1; this.roll = 9; this.swingT = 9; this.heal = this.reload = 0; this.speed = 0; this.landT = this.pushT = 9; this.fall.reset();
    for (const s of [this.recoil, this.rise, this.stagger, this.staggerX, this.clothX, this.clothZ, this.tailX, this.tailZ, this.hatS]) s.reset();
  }
  shoot(w: WeaponId): void {
    const h = HOLD[w];
    this.recoil.v += h.kick * 42; this.rise.v += h.rise * 30; this.stagger.v -= h.kick * 10; this.hatS.v += h.kick * 3;
    this.spinV = 28;
  }
  /** Kierunek uderzenia w układzie świata. */
  hit(dx: number, dz: number, power: number): void {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    this.stagger.v += (dx * c + dz * s) * power * 5; this.staggerX.v += (dx * s - dz * c) * power * 5; this.hatS.v += power * 1.4;
  }
  swing(angle: number): void { this.swingT = 0; this.swingSide = -this.swingSide; this.swingAt = angle; }
  /** Pchnięcie wolną ręką przy fali uderzeniowej. */
  push(): void { this.pushT = 0; this.stagger.v += 2.5; }
  startReload(): void { this.reloadT = 0; }
  dash(dx: number, dz: number): void { this.roll = 0; this.rollX = dx; this.rollZ = dz; }
  die(dx: number, dz: number): void {
    if (this.dead >= 0) return;
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), l = Math.hypot(dx, dz) || 1;
    this.dead = 0; this.deadX = (dx * s - dz * c) / l; this.deadZ = (dx * c + dz * s) / l;
  }
  vanish(): void { this.dead = 3; }
  spawn(): void { this.born = 0; this.dead = -1; this.roll = 9; }
  swapped(): void { this.swap = 0; }
  /** Skok z promu i dotknięcie ziemi: przyklęk. */
  leap(yaw: number): void { this.reset(yaw); this.fall.leap(); }
  land(): void { this.landT = 0; }
  get isDead(): boolean { return this.dead >= 0; }

  update(p: PlayerView, m: WeaponModel, dt: number, held: WeaponId = p.weapon): void {
    this.t += dt;
    const hold = HOLD[held], b = this.b;
    const flying = p.air === 'fall', want = flying ? this.fall.heading(p.vx, p.vz, this.yaw) : p.aim, turn = want - this.yaw;
    if (this.dead < 0) this.yaw = dampAngle(this.yaw, want, flying ? 5 : 26, dt);
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    const walks = this.dead < 0 && !flying, vx = walks ? p.vx : 0, vz = walks ? p.vz : 0;
    // f = do przodu, l = w lewo (lokalne +X)
    const f = vx * c + vz * s, l = vx * s - vz * c, sp = Math.hypot(vx, vz);
    this.speed = damp(this.speed, sp, 14, dt);
    const run = clamp(this.speed / PLAYER.speed, 0, 1.25);

    // --- Nogi: biodra patrzą w stronę ruchu, przy cofaniu krok idzie wstecz ---
    let rel = 0;
    if (sp > 0.4) {
      rel = Math.atan2(l, f);
      const lim = this.back ? 1.45 : 1.85;
      this.back = Math.abs(rel) > lim;
      if (this.back) rel = wrapAngle(rel + Math.PI);
    }
    this.hipYaw = damp(this.hipYaw, sp > 0.4 ? clamp(rel, -1.15, 1.15) * 0.85 : hold.twist * 0.5, 13, dt);
    const delta = sp > 0.4 ? rel - this.hipYaw : 0;
    const prev = Math.sin(this.phase);
    this.phase = (this.phase + (this.back ? -1 : 1) * this.speed * 2.65 * dt) % TAU;
    const now = Math.sin(this.phase);
    this.out.step = run > 0.35 && prev * now < 0 ? (now > 0 ? 1 : -1) : 0;

    const amp = 0.88 * Math.min(1, run * 1.15);
    const rolling = this.roll < 0.42;
    const rk = rolling ? this.roll / 0.42 : 1;
    const kneel = 0.8 * smooth(0, 0.07, this.landT) * (1 - smooth(0.16, 0.5, this.landT));
    const tuck = rolling ? Math.sin(Math.min(1, rk * 1.05) * Math.PI) : kneel;
    this.landT += dt;
    this.pushT += dt;
    this.roll += dt;
    const legL = this.leg(B.thighL, 0, amp, run, delta, tuck, 0.09), legR = this.leg(B.thighR, Math.PI, amp, run, delta, tuck, -0.09);
    const breathe = Math.sin(this.t * 2.2) * 0.008 * (1 - Math.min(1, run));
    const bounce = Math.abs(Math.cos(this.phase)) * 0.045 * run;
    const hipY = lerp(Math.max(legL, legR) + DIM.ankle + bounce - 0.015, 0.52, tuck);
    b[B.hips].position.y = hipY;
    b[B.hips].rotation.set(clamp(f * 0.012, -0.05, 0.08) + tuck * 0.5, this.hipYaw, Math.sin(this.phase) * 0.05 * run);

    // --- Tułów ---
    this.heal = damp(this.heal, p.healing ? 1 : 0, 9, dt);
    this.reload = damp(this.reload, p.reloading ? 1 : 0, 12, dt);
    if (p.reloading) this.reloadT += dt;
    this.swap = Math.min(1, this.swap + dt / 0.28);
    this.lean = damp(this.lean, clamp(f * 0.036, -0.13, 0.24), 10, dt);
    this.side = damp(this.side, clamp(-l * 0.026, -0.18, 0.18), 10, dt);
    const stag = this.stagger.step(0, dt), stagX = this.staggerX.step(0, dt);
    const spine = b[B.spine];
    const cut = held === 'saber' ? this.cut(dt) : 0;
    const twist = hold.twist * (1 - this.heal * 0.7) + Math.sin(this.phase) * 0.07 * run * (hold.two ? 0.4 : 1) + this.az * 0.5 * cut;
    spine.position.set(0, hipY + (DIM.spineY - DIM.hipY) + breathe, 0);
    spine.rotation.set(this.lean + stag * 0.5 + tuck * 0.9 + 0.04 - this.heal * 0.1 + cut * 0.14, twist, this.side - stagX * 0.5, 'YXZ');
    spine.updateMatrix();
    const look = Math.sin(this.t * 0.7) * Math.sin(this.t * 0.31) * 0.16 * (1 - Math.min(1, run * 2));
    b[B.head].rotation.set(-this.lean * 0.7 - this.heal * 0.42 + tuck * 0.6 + stag * 0.4 + 0.02, -twist * 0.9 + look, -this.side * 0.6);
    const hatY = this.hatS.step(0, dt);
    // Hełm nie podskakuje na głowie, tylko kołyszą się jego dodatki
    b[B.hat].position.y = DIM.hatY - DIM.neckY + (this.helmet ? 0 : Math.max(0, hatY) * 0.5);
    b[B.hat].rotation.set(hatY * (this.helmet ? -0.16 : -0.5) - tuck * 0.1, 0, 0);

    this.weaponAndArms(p, held, m, hold, cut, hipY - DIM.hipY, run, tuck, dt);
    this.cloth(f, l, run, tuck, dt);
    this.body(dt, rk, rolling, tuck);
    this.fall.update(flying, p.vy, Math.hypot(p.vx, p.vz), turn, dt);
    this.fall.apply(b, this.weapon, this.girth, this.t);
  }

  private az = 0;
  /** Liczy kierunek ostrza (az, dodatni w lewo) i zwraca 0..1, jak mocno poza zamachu wypiera gardę. */
  private cut(dt: number): number {
    const t = (this.swingT += dt), k = clamp(t / SABER.time, 0, 1), rest = 1 - smooth(SABER.time + 0.12, SABER.time + 0.42, t);
    this.out.swing = t < SABER.time ? Math.sin(Math.min(1, k * 1.15) * Math.PI) ** 0.5 : 0;
    if (rest <= 0) { this.az = 0; return 0; }
    // Trafienia liczą się na początku zamachu, więc ostrze rusza od razu i dopiero na końcu hamuje
    const sweep = this.swingSide * SWEEP * (1 - 2 * (1 - (1 - k) ** 2.4));
    this.az = sweep + clamp(wrapAngle(this.yaw - this.swingAt), -0.6, 0.6);
    return rest * smooth(0, 0.035, t);
  }

  /** Ustawia nogę i zwraca jej pionowy zasięg od biodra do kostki. */
  private leg(i: number, off: number, amp: number, run: number, delta: number, tuck: number, splay: number): number {
    const ph = this.phase + off, idle = 1 - Math.min(1, run * 2.5);
    const sw = Math.sin(ph) * amp + 0.12 * run + idle * (splay > 0 ? 0.13 : -0.08);
    const lift = Math.max(0, Math.cos(ph));
    const th = lerp(sw, 1.9, tuck), kn = lerp(0.1 + idle * 0.04 + run * (0.22 + 1.25 * lift), 2.2, tuck);
    const b = this.b;
    b[i].rotation.set(-th * Math.cos(delta), 0, th * Math.sin(delta) * 0.9 + splay * (0.5 + idle * 0.8));
    b[i + 1].rotation.set(kn, 0, 0);
    const toe = Math.max(0, -Math.sin(ph)) * 0.55 * run;
    b[i + 2].rotation.set(clamp(th - kn + toe, -0.6, 0.9), 0, -splay * (0.5 + idle * 0.8));
    return Math.cos(th) * DIM.thigh + Math.cos(th - kn) * DIM.shin;
  }

  private weaponAndArms(p: PlayerView, held: WeaponId, m: WeaponModel, hold: Hold, cut: number, dy: number, run: number, tuck: number, dt: number): void {
    const b = this.b, w = this.weapon;
    const kick = this.recoil.step(0, dt), rise = this.rise.step(0, dt);
    const R = this.reload * (1 - this.heal), H = this.heal, sw = 1 - smooth(0, 1, this.swap);
    const cyc = (this.reloadT / Math.max(0.3, WEAPONS[p.weapon].reload)) * (p.weapon === 'blaster' || p.weapon === 'rifle' ? 4 : p.weapon === 'rotary' ? 3 : 2);
    const feed = 0.5 - 0.5 * Math.cos(cyc * TAU);
    const blade = held === 'saber', reach = blade ? 0.3 : WEAPONS[held].muzzle - m.muzzleZ;
    const down = Math.max(H, sw, tuck);
    w.position.set(
      hold.x - H * 0.16 + R * 0.05,
      hold.y + dy + Math.sin(this.phase * 2) * 0.012 * run - H * 0.26 - sw * 0.35 - tuck * 0.25 - R * 0.04 + rise * 0.05,
      reach - kick * 0.8 - H * 0.24 - R * 0.1 - sw * 0.2 - tuck * 0.2);
    // Podrzut w górę, przy przeładowaniu lufa w górę i przechył, przy leczeniu w dół
    w.rotation.set(-rise * 0.55 - R * (hold.two ? 0.42 : 0.7) + down * 0.95 + (R > 0.1 ? feed * 0.06 : 0), R * 0.35 + H * 0.3, R * -0.45 + Math.sin(this.t * 1.7) * 0.008, 'YXZ');
    this.out.blade = blade ? 1 - smooth(0.15, 0.6, Math.max(H, tuck * 0.8)) : 0;
    if (blade && down < 0.99) {
      // Garda: ostrze skosem w górę po prawej, w biegu niżej i dalej w bok, żeby nie zasłaniało postaci z góry
      const r = Math.min(1, run), gaz = lerp(-0.35, -0.75, r) + Math.sin(this.phase) * 0.1 * r, gel = lerp(0.72, 0.4, r) + Math.sin(this.t * 2.2) * 0.03;
      const k = clamp(this.swingT / SABER.time, 0, 1);
      // Zamachy na przemian opadają i wznoszą się
      const el = lerp(gel, 0.1 + this.swingSide * 0.22 * (1 - 2 * k), cut), az = lerp(gaz, this.az, cut), live = 1 - down;
      ax.set(-0.06 + Math.sin(az) * 0.46, 1.12 + dy, 0.12 + Math.cos(az) * 0.46);
      w.position.lerp(ax, cut * live);
      w.rotation.set(lerp(w.rotation.x, -el, live), lerp(w.rotation.y, az, live), 0, 'YXZ');
    }
    w.updateMatrix();
    this.spinV = damp(this.spinV, 0, 1.6, dt);
    this.out.spin += (this.spinV + (p.weapon === 'rotary' && p.reloading ? 3 : 0)) * dt;

    const sx = DIM.shoulderX * (0.6 + 0.4 * this.girth), sy = DIM.shoulderY - DIM.spineY;
    // Prawa ręka: zawsze na chwycie
    S.set(-sx, sy, 0).applyMatrix4(b[B.spine].matrix);
    T.set(0, -0.05, -0.02).applyMatrix4(w.matrix);
    solveArm(b[B.uarmR], b[B.farmR], b[B.handR], S, T, DIM.upper, DIM.fore, -0.75, -0.8, -0.35);
    b[B.handR].quaternion.copy(w.quaternion).multiply(gripR);

    // Lewa: łoże broni, magazynek, wstrzykiwacz albo swobodny ruch
    S.set(sx, sy, 0).applyMatrix4(b[B.spine].matrix);
    if (hold.two) T.set(...m.fore).applyMatrix4(w.matrix);
    else {
      const a = Math.sin(this.phase + Math.PI) * run;
      T.set(sx + 0.17, 0.82 + dy + Math.abs(a) * 0.12, 0.12 + a * 0.36);
    }
    if (R > 0.01) {
      // Dłoń krąży między pasem a zamkiem
      ax.set(0.02, 0.06, 0.12).applyMatrix4(w.matrix);
      ax.x = lerp(ax.x, 0.2, feed); ax.y = lerp(ax.y, 0.92 + dy, feed); ax.z = lerp(ax.z, 0.2, feed);
      T.lerp(ax, R);
    }
    // Wolna ręka równoważy zamach
    if (cut > 0.01) T.lerp(ax.set(sx + 0.3 - this.az * 0.08, 1.12 + dy, -0.12 + this.az * 0.16), cut);
    // W hełmie nie da się pić: wstrzykiwacz trafia w pierś
    if (H > 0.01) T.lerp(ax.set(0.07, (this.helmet ? 1.24 : 1.6) + dy + Math.sin(this.t * 9) * 0.012, this.helmet ? 0.34 : 0.36), H);
    const palm = smooth(0, 0.07, this.pushT) * (1 - smooth(0.2, 0.42, this.pushT));
    if (palm > 0.01) T.lerp(ax.set(0.12, 1.24 + dy, 0.66), palm);
    if (tuck > 0.01) T.lerp(ax.set(0.2, 0.75, 0.3), tuck);
    solveArm(b[B.uarmL], b[B.farmL], b[B.handL], S, T, DIM.upper, DIM.fore, 0.85, -0.7, -0.2);
    if (hold.two && R < 0.5 && H < 0.5) b[B.handL].quaternion.copy(w.quaternion).multiply(gripL);
    const bottle = H > 0.4 ? smooth(0.4, 0.7, H) : 0.0001;
    b[B.bottle].scale.setScalar(bottle);
    if (H > 0.4) b[B.bottle].quaternion.copy(b[B.handL].quaternion).invert().multiply(q.setFromAxisAngle(X, -1.95));
  }

  private cloth(f: number, l: number, run: number, tuck: number, dt: number): void {
    const b = this.b, flap = Math.sin(this.t * 13) * 0.05 * run;
    // Materiał zostaje z tyłu za ruchem
    const tx = this.clothX.step(clamp(-l * 0.075, -0.55, 0.55), dt), tz = this.clothZ.step(clamp(-f * 0.075, -0.6, 0.6), dt);
    const legs = this.skirt ? Math.abs(Math.sin(this.phase)) * 0.3 * Math.min(1, run) : 0, o = this.capeOut;
    const c = Math.cos(this.skirt ? this.hipYaw : 0), s = Math.sin(this.skirt ? this.hipYaw : 0);
    const lx = tx * c - tz * s, lz = tx * s + tz * c;
    const F = Math.max(lz, -0.06) + o + legs + tuck * 0.5, K = Math.min(lz, 0.06) - o - legs * 0.6 + flap;
    const LL = Math.max(lx, -0.06) + o * 0.5 + flap * 0.6, RR = Math.min(lx, 0.06) - o * 0.5 + flap * 0.6;
    b[B.clothF].rotation.set(-F, 0, lx * 0.4); b[B.clothB].rotation.set(-K, 0, lx * 0.5);
    b[B.clothL].rotation.set(-lz * 0.5, 0, LL); b[B.clothR].rotation.set(-lz * 0.5, 0, RR);
    const ux = this.tailX.step(clamp(-l * 0.13, -1, 1), dt), uz = this.tailZ.step(clamp(-f * 0.17, -1.35, 0.1), dt);
    b[B.tail1].rotation.set(-Math.min(uz, -0.12) + flap, 0, ux);
    b[B.tail2].rotation.set(clamp(-uz * 0.4 + this.tailZ.v * -0.03, -0.3, 0.6) + flap * 2.4, 0, ux * 0.35 + this.tailX.v * 0.03);
  }

  /** Ruch całej sylwetki: przewrót, upadek, odrodzenie. */
  private body(dt: number, rk: number, rolling: boolean, tuck: number): void {
    const root = this.b[B.root];
    root.position.set(0, 0, 0); root.quaternion.identity(); root.scale.setScalar(1);
    this.out.fade = 1;
    this.weapon.visible = true;
    if (rolling) {
      const c = Math.cos(this.yaw), s = Math.sin(this.yaw), f = this.rollX * c + this.rollZ * s, l = this.rollX * s - this.rollZ * c;
      const a = (1 - (1 - rk) ** 1.5) * TAU, py = 0.55;
      root.quaternion.setFromAxisAngle(ax.set(f, 0, -l).normalize(), a);
      S.set(0, py, 0).applyQuaternion(root.quaternion);
      root.position.set(-S.x, py - S.y - tuck * 0.02, -S.z);
      this.hatS.v += dt * 20;
    }
    if (this.dead >= 0) {
      this.dead += dt;
      const t = this.dead, fall = smooth(0, 0.42, t) ** 1.4, bump = t > 0.42 && t < 0.66 ? Math.sin(((t - 0.42) / 0.24) * Math.PI) * 0.07 : 0;
      const a = fall * (Math.PI / 2 - 0.1);
      root.quaternion.setFromAxisAngle(ax.set(this.deadZ, 0, -this.deadX).normalize(), a);
      root.position.set(this.deadX * fall * 0.35, fall * 0.17 + bump + Math.sin(fall * Math.PI) * 0.12, this.deadZ * fall * 0.35);
      // Rozrzucone kończyny
      const k = smooth(0.05, 0.45, t);
      this.b[B.thighL].rotation.set(-0.25 * k, 0, 0.35 * k); this.b[B.thighR].rotation.set(-0.7 * k, 0, -0.22 * k); this.b[B.shinR].rotation.x = 1.1 * k; this.b[B.shinL].rotation.x = 0.2 * k;
      if (!this.helmet) { const h = this.b[B.hat], u = smooth(0, 0.6, t); h.position.y += u * 0.42; h.rotation.set(-u * 0.5, u * 4, u * 0.5); }
      this.weapon.visible = t < 0.1;
      this.out.fade = 1 - smooth(1.5, 2.3, t);
    } else this.b[B.hat].position.z = 0;
    if (this.born < 0.45) {
      this.born += dt;
      const t = Math.min(1, this.born / 0.45), k = 1 + 1.9 * (t - 1) ** 3 + 0.9 * (t - 1) ** 2;
      root.scale.set(0.55 + 0.45 * k, Math.max(0.05, k), 0.55 + 0.45 * k);
      this.out.fade = Math.min(this.out.fade, smooth(0, 0.6, t));
    }
  }
}
const gripR = new Quaternion().setFromAxisAngle(X, -0.35);
const gripL = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 2.6);
