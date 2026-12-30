import { BufferAttribute, BufferGeometry, Color, CustomBlending, Mesh, OneFactor, ShaderMaterial, ZeroFactor } from 'three';
import { WAVE } from '../../../shared/config';
import { NOISE } from '../weapons/blade';

const SEG = 32, MAX = 4, LIFE = 0.42;

const VERT = `uniform vec4 uAt; varying vec2 vQ;
void main(){
  vQ = position.xy;
  float a = uAt.w + (vQ.x * 2.0 - 1.0) * ${WAVE.arc.toFixed(3)}, r = mix(0.5, ${WAVE.range.toFixed(2)}, vQ.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(uAt.x + cos(a) * r, 0.9 + 0.25 * sin(vQ.x * 3.1416), uAt.z + sin(a) * r, 1.0);
}`;
const FRAG = `uniform vec3 uColor; uniform float uT; varying vec2 vQ;
${NOISE}
void main(){
  // Czoło biegnie na zewnątrz i zwalnia, za nim gasnące echo i smugi powietrza
  float front = 1.0 - pow(1.0 - uT, 2.4), d = front - vQ.y, fade = (1.0 - uT) * smoothstep(0.0, 0.14, vQ.x) * smoothstep(1.0, 0.86, vQ.x);
  float rim = smoothstep(-0.03, 0.0, d) * exp(-max(d, 0.0) * 22.0);
  float echo = smoothstep(0.035, 0.0, abs(d - 0.16)) * 0.5 + smoothstep(0.03, 0.0, abs(d - 0.3)) * 0.28;
  float air = step(0.0, d) * exp(-d * 4.0) * (0.12 + 0.5 * smoothstep(0.5, 0.9, noise(vec2(vQ.x * 34.0, vQ.y * 4.0 - uT * 6.0))));
  vec3 c = (mix(uColor, vec3(1.0), 0.6) * rim * 1.7 + uColor * (echo + air)) * fade;
  gl_FragColor = vec4(c, 1.0);
  #ifndef TONE_MAPPING
  gl_FragColor.rgb *= 2.0;
  #endif
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Fale uderzeniowe: wachlarz w kształcie pola działania. */
export class Waves {
  readonly meshes: Mesh<BufferGeometry, ShaderMaterial>[] = [];
  private geo = new BufferGeometry();
  private age = new Array<number>(MAX).fill(1);
  private next = 0;
  constructor() {
    const pos: number[] = [], idx: number[] = [];
    for (let i = 0; i <= SEG; i++) {
      pos.push(i / SEG, 0, 0, i / SEG, 1, 0);
      if (i < SEG) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    this.geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    this.geo.setIndex(idx);
    for (let i = 0; i < MAX; i++) {
      const m = new Mesh(this.geo, new ShaderMaterial({
        vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: 2,
        uniforms: { uAt: { value: [0, 0, 0, 0] }, uT: { value: 0 }, uColor: { value: new Color(0x55d8ff) } },
        blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
      }));
      m.frustumCulled = false; m.renderOrder = 10; m.visible = false;
      this.meshes.push(m);
    }
  }
  add(x: number, z: number, angle: number): void {
    const i = this.next;
    this.next = (i + 1) % MAX;
    this.age[i] = 0;
    this.meshes[i].material.uniforms.uAt.value = [x, 0, z, angle];
  }
  update(dt: number): void {
    this.meshes.forEach((m, i) => {
      this.age[i] = Math.min(1, this.age[i] + dt / LIFE);
      m.visible = this.age[i] < 1;
      m.material.uniforms.uT.value = this.age[i];
    });
  }
  clear(): void { this.age.fill(1); this.update(0); }
  dispose(): void { this.geo.dispose(); for (const m of this.meshes) { m.removeFromParent(); m.material.dispose(); } }
}
