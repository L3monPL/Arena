import { Color, Group, Matrix4, Mesh, SkinnedMesh, Sphere, Vector3 } from 'three';
import type { PlayerView, WeaponId } from '../../../shared/types';
import { createPaintMaterial, type PaintMaterial } from '../material';
import { ABOVE_STORM } from '../fx/zone';
import { damp } from '../math';
import { Thrust } from '../thrust';
import { BLADE, giveBlade, takeBlade, type Blade } from '../weapons/blade';
import { isRainbow, rainbow, setBladeColor } from '../weapons/bladeColor';
import { weaponModels, type WeaponModel } from '../weapons/models';
import { Animator } from './animator';
import { Jetpack } from './jetpack';
import { skinGeometry } from './model';
import { B, createSkeleton } from './rig';
import { BODIES, rigOf } from './skins';
import { SPACE_SKINS } from './space/skins';

const BOOST = new Color(0xff9a20), SHIELD = new Color(0x7fdcff), HEAL = new Color(0x4fe07a), tmp = new Color();
const IDENT = new Matrix4();
const addScaled = (a: Color, b: Color, k: number): void => { a.r += b.r * k; a.g += b.g * k; a.b += b.b * k; };

/** Tyle trwa chowanie ostrza, zanim w dłoni pojawi się inna broń. */
const SHEATHE = 0.11;

/** Jedna postać: dwa-trzy draw calle (ciało, broń, lufy lasera obrotowego albo ostrze miecza). */
export class Character {
  readonly group = new Group();
  readonly anim: Animator;
  /** Własna kopia stanu: sesja mutuje swoje obiekty, a ukryty gracz znika z listy. */
  readonly p: PlayerView;
  /** Numer klatki, w której gracz był ostatnio w widoku. */
  seen = -1;
  absent = 0;
  shield = 0;
  bubble = 0;
  /** Zmiana stanu lotu w tej klatce. Efekty idą za stanem, a nie za zdarzeniem, bo własny ruch wyprzedza serwer. */
  drop: 'jump' | 'land' | null = null;
  readonly thrust = new Thrust();
  private jet: Jetpack;
  private body: PaintMaterial;
  private arms: PaintMaterial;
  private mesh: SkinnedMesh;
  private gun = new Group();
  private gunMesh: Mesh;
  private spin: Mesh;
  private model: WeaponModel;
  private weapon: WeaponId = 'blaster';
  /** Tworzone przy pierwszym mieczu w dłoni. */
  private saber: Blade | null = null;
  private open = 0;
  private sheathe = 0;
  /** Wspólny z ostrzem i łukami zamachu, więc tęczowy zmienia się wszędzie naraz. */
  readonly bladeColor: Color;
  private flash = 0;
  private appear = 0;
  private bush = 1;
  private glow = new Color(0, 0, 0);

  constructor(src: PlayerView) {
    this.p = { ...src };
    this.bladeColor = setBladeColor(new Color(), src.style[1], SPACE_SKINS[src.skin % SPACE_SKINS.length].blade);
    const def = BODIES[src.skin % BODIES.length], rig = rigOf(def), skel = createSkeleton(rig);
    this.body = createPaintMaterial();
    this.arms = createPaintMaterial();
    this.mesh = new SkinnedMesh(skinGeometry(src.skin % BODIES.length), this.body.mat);
    this.mesh.add(skel.bones[0]);
    this.mesh.bind(skel, IDENT);
    // Stała kula: liczenie jej z kości co klatkę byłoby drogie
    this.mesh.boundingSphere = new Sphere(new Vector3(0, 1, 0), 2);
    const models = weaponModels();
    this.model = models.blaster;
    this.gunMesh = new Mesh(this.model.geo, this.arms.mat);
    this.spin = new Mesh(models.rotary.spin!, this.arms.mat);
    this.spin.position.y = models.rotary.spinY;
    this.spin.visible = false;
    this.gun.add(this.gunMesh, this.spin);
    skel.bones[B.root].add(this.gun);
    this.jet = new Jetpack(this.arms.mat, def.girth, ABOVE_STORM);
    skel.bones[B.spine].add(this.jet.mesh);
    this.group.add(this.mesh);
    this.group.scale.setScalar(def.tall);
    for (const m of [this.mesh, this.gunMesh, this.spin]) m.receiveShadow = true;
    // Postacie rysują się po burzy, żeby pył nie ukrywał wrogów
    for (const m of [this.mesh, this.gunMesh, this.spin]) m.renderOrder = ABOVE_STORM;
    const cape = def.cut === 'cape';
    this.anim = new Animator(skel.bones, this.gun, def.girth, cape ? 0.1 : 0.03, !cape);
    this.anim.reset(src.aim);
    this.setWeapon(src.weapon);
  }

  private setWeapon(w: WeaponId): void {
    if (w === this.weapon) return;
    this.weapon = w;
    this.model = weaponModels()[w];
    this.gunMesh.geometry = this.model.geo;
    this.spin.visible = this.model.spin !== null;
    this.anim.swapped();
    if (w === 'saber' && !this.saber) {
      this.saber = takeBlade(this.bladeColor, this.p.style[2], ABOVE_STORM);
      this.gun.add(this.saber.mesh);
    }
  }
  /** Zamach mieczem; angle = kierunek w świecie, w którym symulacja liczyła trafienia. */
  swing(angle: number): void { this.anim.swing(angle); }
  /** Nasada i czubek ostrza w świecie, w pozie z ostatniego update; false, gdy ostrza nie widać. */
  blade(outBase: Vector3, outTip: Vector3): boolean {
    if (!this.saber?.mesh.visible || !this.group.visible || !this.gun.visible) return false;
    this.gun.updateWorldMatrix(true, false);
    outBase.set(0, 0, BLADE.z).applyMatrix4(this.gun.matrixWorld);
    outTip.set(0, 0, BLADE.z + BLADE.length * this.open).applyMatrix4(this.gun.matrixWorld);
    return true;
  }
  /** Dysza jetpacka i kierunek wylotu w świecie. */
  readonly nozzle = (side: number, at: Vector3, dir: Vector3): void => {
    this.jet.mesh.updateWorldMatrix(true, false);
    this.jet.nozzle(side, at, dir);
  };
  /** 1 = stoi na ziemi, 0 = w pełni w powietrzu. */
  get grounded(): number { return 1 - this.anim.fall.weight; }
  hitFlash(): void { this.flash = 1; }
  /** Miejsce wyrzutu łusek w świecie. */
  get opacity(): number { return this.appear * this.anim.out.fade; }

  /** src = null, gdy gracza nie ma w widoku (krzak): dogrywa zniknięcie na ostatnim stanie. */
  update(src: PlayerView | null, self: boolean, dt: number, time: number): void {
    const p = this.p;
    this.drop = null;
    if (src) {
      // Po długiej nieobecności nie dogrywamy ruchu ze starego miejsca
      if (this.appear < 0.05) this.anim.reset(src.aim);
      const was = p.alive, from = p.air, y = p.y;
      Object.assign(p, src);
      if (p.alive && from === 'ship' && p.air === 'fall') { this.drop = 'jump'; this.appear = 1; this.anim.leap(Math.atan2(p.vz, p.vx)); }
      // Nowy mecz też stawia na ziemi, ale z dowolnej wysokości
      if (p.alive && from === 'fall' && p.air === 'ground' && y < 2) { this.drop = 'land'; this.anim.land(); }
      // Kto pojawia się w widoku już martwy, nie może stać jak żywy
      if (!p.alive && !this.anim.isDead) { if (was && this.appear > 0.05 && p.air === 'ground') this.anim.die(-Math.cos(p.aim), -Math.sin(p.aim)); else this.anim.vanish(); }
      if (p.alive && this.anim.isDead) this.anim.spawn();
      // Ostrze najpierw się chowa, a dopiero potem w dłoni pojawia się inna broń
      if (this.weapon === 'saber' && p.weapon !== 'saber' && p.alive && this.sheathe < SHEATHE) this.sheathe += dt;
      else { this.sheathe = 0; this.setWeapon(p.weapon); }
      this.absent = 0;
      // Pasażera nie widać, a po skoku ma być widoczny od razu
      if (p.air === 'ship') { this.appear = this.shield = 0; this.group.visible = false; return; }
    } else {
      this.absent += dt;
      if (this.appear < 0.01) { this.group.visible = false; return; }
      p.vx *= 0.9; p.vz *= 0.9;
    }
    // Trup leży do końca meczu: po zniknięciu nie ma już czego animować
    if (!p.alive && this.anim.isDead && this.anim.out.fade <= 0) { this.group.visible = false; return; }
    this.group.position.set(p.x, p.y, p.z);
    this.anim.update(p, this.model, dt, this.weapon);
    this.thrust.update(p, dt);
    const pack = this.anim.fall.weight;
    this.jet.mesh.visible = pack > 0.05;
    this.jet.mesh.scale.setScalar(Math.max(0.05, pack));
    this.group.rotation.y = Math.PI / 2 - this.anim.yaw;
    this.spin.rotation.z = this.anim.out.spin;

    this.appear = damp(this.appear, src ? 1 : 0, src ? 11 : 9, dt);
    this.bush = damp(this.bush, self && p.inBush ? 0.5 : 1, 10, dt);
    const fade = this.appear * this.bush * this.anim.out.fade;
    this.group.visible = fade > 0.02;
    this.mesh.castShadow = this.gunMesh.castShadow = this.spin.castShadow = this.jet.mesh.castShadow = fade > 0.45 && p.y < 6;

    if (this.saber) {
      if (isRainbow(p.style[1])) rainbow(this.bladeColor, time);
      const want = this.weapon === 'saber' && this.sheathe === 0 && p.alive ? this.anim.out.blade : 0;
      this.open = want > this.open ? Math.min(want, this.open + dt / 0.2) : Math.max(want, this.open - dt / SHEATHE);
      this.saber.update(this.weapon === 'saber' ? this.open : 0, fade, time, this.anim.out.swing);
    }

    this.flash = Math.max(0, this.flash - dt / 0.14);
    // Bańka trwa pół sekundy, więc pojawia się i pęka od razu
    const bubble = !!src && p.bubble && p.alive;
    this.bubble = damp(this.bubble, bubble ? 1 : 0, bubble ? 40 : 25, dt);
    this.shield = damp(this.shield, src && p.shielded && p.alive && p.air === 'ground' ? 1 : 0, 9, dt);
    tmp.setRGB(0, 0, 0);
    if (p.alive) {
      if (p.boosted) addScaled(tmp, BOOST, 0.34 + 0.14 * Math.sin(time * 9));
      if (p.shielded && p.air === 'ground') addScaled(tmp, SHIELD, 0.2);
      if (p.healing) addScaled(tmp, HEAL, 0.16 + 0.08 * Math.sin(time * 7));
    }
    this.glow.lerp(tmp, 1 - Math.exp(-9 * dt));
    this.paint(this.body, fade);
    this.paint(this.arms, fade);
  }
  private paint(m: PaintMaterial, fade: number): void {
    m.u.uFade.value = fade > 0.98 ? 1 : fade;
    m.u.uGlow.value.copy(this.glow);
    const f = m.u.uFlash.value;
    f.x = 1; f.y = 0.3 + 0.6 * this.flash; f.z = 0.2 + 0.55 * this.flash; f.w = this.flash * 0.62;
  }
  dispose(): void {
    this.group.removeFromParent();
    this.mesh.skeleton.dispose();
    this.body.mat.dispose();
    this.arms.mat.dispose();
    if (this.saber) giveBlade(this.saber);
    this.saber = null;
  }
}
