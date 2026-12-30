import {
  BufferAttribute, Color, CustomBlending, DynamicDrawUsage, InstancedBufferGeometry, InstancedInterleavedBuffer,
  InterleavedBufferAttribute, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, type Texture,
} from 'three';

const STRIDE = 15;
/** 0 = zwrócony do kamery, 1 = płasko na ziemi, 2 = rozciągnięty wzdłuż osi. */
export const enum Mode { Billboard, Flat, Axis }

const VERT = `
attribute vec4 aPos; attribute vec4 aAxis; attribute vec4 aColor; attribute vec3 aMisc;
uniform float uBias;
varying vec2 vUv; varying vec4 vCol; varying float vAdd;
void main(){
  vCol = aColor; vAdd = aMisc.y;
  vec2 q = position.xy;
  vec2 cell = vec2(mod(aMisc.x, 4.0), floor(aMisc.x / 4.0));
  vUv = (cell + 0.5 + vec2(q.x, -q.y) * 0.985) / 4.0;
  float c = cos(aAxis.w), s = sin(aAxis.w);
  vec4 mv;
  float bias = uBias;
  if (aMisc.z < 0.5) {
    mv = viewMatrix * vec4(aPos.xyz, 1.0);
    mv.xy += vec2(q.x * c - q.y * s, q.x * s + q.y * c) * aPos.w;
    // Kłąb wysunięty ku kamerze, żeby ziemia nie ucinała go prostą linią
    bias += aPos.w * 0.4;
  } else if (aMisc.z < 1.5) {
    vec2 r = vec2(q.x * c + q.y * s, q.x * s - q.y * c) * aPos.w;
    mv = viewMatrix * vec4(aPos.x + r.x, aPos.y, aPos.z + r.y, 1.0);
  } else {
    vec3 a = (viewMatrix * vec4(aPos.xyz, 1.0)).xyz, d = (viewMatrix * vec4(aAxis.xyz, 0.0)).xyz;
    vec3 p = a + d * (q.y + 0.5);
    vec3 side = cross(d, p);
    float l = length(side);
    side = l > 1e-5 ? side / l : vec3(1.0, 0.0, 0.0);
    mv = vec4(p + side * q.x * aPos.w, 1.0);
  }
  float len = length(mv.xyz);
  mv.xyz *= 1.0 - min(bias, len * 0.5) / len;
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = `
uniform sampler2D uMap;
varying vec2 vUv; varying vec4 vCol; varying float vAdd;
const float HDR_GAIN = 2.0;
void main(){
  vec4 t = texture2D(uMap, vUv);
  float a = t.a * vCol.a;
  if (a < 0.003) discard;
  gl_FragColor = vec4(vCol.rgb * t.rgb, 1.0);
  #ifndef TONE_MAPPING
  // Do bufora HDR: oświetlony piasek ma tam jasność ponad 1, więc płaski kolor musi za nim nadążyć
  gl_FragColor.rgb *= HDR_GAIN;
  #endif
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  // Mieszanie z premultiplikacją: jedna partia rysuje dym i ogień naraz
  gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - vAdd));
}`;

/** Partia sprite'ów wypełniana od nowa co klatkę: jeden draw call na wszystko. */
export class SpriteBatch {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private data: Float32Array;
  private buf: InstancedInterleavedBuffer;
  private n = 0;

  constructor(readonly capacity: number, map: Texture, bias: number, order: number) {
    const g = new InstancedBufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.data = new Float32Array(capacity * STRIDE);
    this.buf = new InstancedInterleavedBuffer(this.data, STRIDE, 1);
    this.buf.setUsage(DynamicDrawUsage);
    this.buf.addUpdateRange(0, 0);
    g.setAttribute('aPos', new InterleavedBufferAttribute(this.buf, 4, 0));
    g.setAttribute('aAxis', new InterleavedBufferAttribute(this.buf, 4, 4));
    g.setAttribute('aColor', new InterleavedBufferAttribute(this.buf, 4, 8));
    g.setAttribute('aMisc', new InterleavedBufferAttribute(this.buf, 3, 12));
    const m = new ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, uniforms: { uMap: { value: map }, uBias: { value: bias } },
      transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
      side: 2,
    });
    this.mesh = new Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
  }
  begin(): void { this.n = 0; }
  push(x: number, y: number, z: number, size: number, rot: number, frame: number, c: Color, alpha: number, add: number, mode: Mode,
    ax = 0, ay = 0, az = 0, gain = 1): void {
    if (this.n >= this.capacity || alpha <= 0.002) return;
    const d = this.data;
    let i = this.n++ * STRIDE;
    d[i++] = x; d[i++] = y; d[i++] = z; d[i++] = size;
    d[i++] = ax; d[i++] = ay; d[i++] = az; d[i++] = rot;
    d[i++] = c.r * gain; d[i++] = c.g * gain; d[i++] = c.b * gain; d[i++] = alpha;
    d[i++] = frame; d[i++] = add; d[i] = mode;
  }
  end(): void {
    this.mesh.geometry.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    this.buf.updateRanges[0] ??= { start: 0, count: 0 };
    this.buf.updateRanges[0].count = this.n * STRIDE;
    this.buf.needsUpdate = true;
  }
  dispose(): void { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
