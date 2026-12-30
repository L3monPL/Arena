import { AdditiveBlending, Color, DynamicDrawUsage, IcosahedronGeometry, InstancedMesh, Matrix4, ShaderMaterial } from 'three';

const m = new Matrix4(), c = new Color();
const VERT = `varying vec3 vN; varying vec3 vP; varying vec3 vL; varying float vK; varying float vB;
void main(){ vK = instanceColor.r; vB = instanceColor.g; vL = position; vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vP = -mv.xyz;
vN = normalMatrix * mat3(instanceMatrix) * normal; gl_Position = projectionMatrix * mv; }`;
const FRAG = `uniform float uTime; uniform vec3 uCol; varying vec3 vN; varying vec3 vP; varying vec3 vL; varying float vK; varying float vB;
void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vP))), 2.4);
float band = smoothstep(0.86, 1.0, sin(vL.y * 9.0 - uTime * 5.0)) * 0.22;
vec3 col = mix(uCol * (f * 0.5 + band * 0.45 + 0.012), vec3(0.75, 0.95, 1.0) * (f * 1.5 + band * 0.5 + 0.09), vB);
gl_FragColor = vec4(col * vK, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

/** Osłona po lądowaniu i bańka pod klawiszem (jaśniejsza), jeden draw call dla wszystkich. */
export class Shields {
  readonly mesh: InstancedMesh<IcosahedronGeometry, ShaderMaterial>;
  private n = 0;
  constructor(private max = 32) {
    const mat = new ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uTime: { value: 0 }, uCol: { value: new Color().setRGB(0.25, 0.8, 1) } }, transparent: true, depthWrite: false, blending: AdditiveBlending });
    this.mesh = new InstancedMesh(new IcosahedronGeometry(1, 4), mat, max);
    this.mesh.setColorAt(0, c.set(0xffffff));
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 9;
  }
  begin(time: number): void { this.n = 0; this.mesh.material.uniforms.uTime.value = time; }
  push(x: number, y: number, z: number, k: number, bubble = false): void {
    if (k < 0.02 || this.n >= this.max) return;
    const r = 0.95 * (1.25 - 0.25 * k);
    this.mesh.setMatrixAt(this.n, m.makeScale(r, 1.2, r).setPosition(x, y + 1, z));
    this.mesh.setColorAt(this.n++, c.setRGB(k, bubble ? 1 : 0, 0));
  }
  end(): void {
    this.mesh.count = this.n; this.mesh.visible = this.n > 0;
    if (this.n) { this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true; }
  }
  dispose(): void { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); }
}
