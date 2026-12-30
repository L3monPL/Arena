import { BufferAttribute, BufferGeometry, Color, Mesh, ShaderMaterial } from 'three';
import { WEAPONS } from '../../../shared/config';
import type { GameMap, PlayerView } from '../../../shared/types';
import { damp } from '../math';

const SEG = 160;
/** Połowa szerokości linii w metrach, z zapasem na wygładzenie brzegu. */
const HALF = 0.09;

const VERT = `
uniform float uR; uniform vec2 uC; varying vec2 vW; varying float vS; varying float vA;
void main(){
  vA = position.x; vS = position.z;
  vec2 d = vec2(cos(vA), sin(vA));
  vW = uC + d * (uR + vS * ${HALF.toFixed(3)});
  gl_Position = projectionMatrix * viewMatrix * vec4(vW.x, 0.05, vW.y, 1.0);
}`;
const FRAG = `
uniform float uR, uAim, uAlpha, uHalf, uArc; uniform vec3 uCol, uHot; varying vec2 vW; varying float vS; varying float vA;
void main(){
  // Kreski ok. 0,6 m niezależnie od promienia
  float n = floor(uR * 6.2832 / 1.1), t = abs(fract(vA / 6.2832 * n) - 0.5) * 2.0, w = fwidth(vA) / 6.2832 * n * 2.0;
  float dash = smoothstep(0.42 - w, 0.42 + w, t);
  float line = 1.0 - smoothstep(0.45, 1.0, abs(vS));
  float off = abs(atan(sin(vA - uAim), cos(vA - uAim))) * uR;
  // Tam, gdzie celujesz, linia jest ciągła i jaśniejsza
  float hot = 1.0 - smoothstep(1.2, 3.2, off);
  // Broń biała: zamiast punktu celowania cały łuk zamachu
  if (uArc > 0.0) hot = 1.0 - smoothstep(uArc - 0.04, uArc + 0.04, off / uR);
  // Nad przepaścią i skałami poza areną okręgu nie ma
  float inside = 1.0 - smoothstep(uHalf - 0.6, uHalf, max(abs(vW.x), abs(vW.y)));
  float a = line * inside * uAlpha * mix(dash * 0.42, 0.95, hot);
  if (a < 0.004) discard;
  gl_FragColor = vec4(mix(uCol, uHot, hot), a);
  #ifndef TONE_MAPPING
  gl_FragColor.rgb *= 2.0;
  #endif
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Okrąg na ziemi: tak daleko dolatuje pocisk z broni trzymanej w ręku. */
export class RangeRing {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private radius = 0;
  private alpha = 0;
  private who = '';

  constructor(map: GameMap) {
    const pos: number[] = [], idx: number[] = [];
    for (let i = 0; i <= SEG; i++) {
      const a = (i / SEG) * Math.PI * 2;
      pos.push(a, 0, -1, a, 0, 1);
      if (i < SEG) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setIndex(idx);
    this.mesh = new Mesh(g, new ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: 2,
      uniforms: { uR: { value: 1 }, uC: { value: { x: 0, y: 0 } }, uAim: { value: 0 }, uAlpha: { value: 0 }, uHalf: { value: map.half }, uArc: { value: 0 }, uCol: { value: new Color().setRGB(0.55, 0.7, 1) }, uHot: { value: new Color().setRGB(0.6, 0.95, 1) } },
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.visible = false;
  }
  /** W promie i w powietrzu nikt nie strzela, więc okręgu nie ma. */
  update(who: PlayerView | undefined, dt: number): void {
    const me = who?.alive && who.air === 'ground' ? who : undefined;
    // Przy zmianie oglądanego okrąg narasta od nowa, zamiast przeskoczyć na drugi koniec mapy
    if (me && me.id !== this.who) { this.who = me.id; this.alpha = 0; this.radius = 0; }
    this.alpha = damp(this.alpha, me ? 1 : 0, 10, dt);
    this.mesh.visible = this.alpha > 0.01;
    if (!me) { this.mesh.material.uniforms.uAlpha!.value = this.alpha; return; }
    const def = WEAPONS[me.weapon], want = def.range + def.muzzle, u = this.mesh.material.uniforms;
    // Po zmianie broni okrąg płynnie rośnie lub maleje
    this.radius = this.radius === 0 ? want : damp(this.radius, want, 12, dt);
    u.uR!.value = this.radius; u.uAlpha!.value = this.alpha; u.uAim!.value = me.aim; u.uArc!.value = def.melee?.arc ?? 0;
    u.uC!.value.x = me.x; u.uC!.value.y = me.z;
  }
  clear(): void { this.alpha = 0; this.radius = 0; this.mesh.visible = false; }
  dispose(): void { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
