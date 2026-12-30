import { GLSL3, UnsignedInt101111Type, LinearFilter, Mesh, NoBlending, OrthographicCamera, PlaneGeometry, RawShaderMaterial, RGBFormat, Scene, type Camera, type Texture, Vector2, Vector3, type WebGLRenderer, WebGLRenderTarget } from 'three';
import type { Grade } from './themes/theme';

export interface PostOptions { samples: number; bloomLevels: number; sharpen: number; /** Wygładzanie w obrazie zamiast MSAA: na zintegrowanej grafice kilka razy tańsze. */ fxaa: boolean }
export interface Post {
  configure(o: PostOptions): void;
  setGrade(g: Grade): void;
  resize(w: number, h: number): void;
  render(scene: Scene, camera: Camera): void;
  dispose(): void;
}

const VERT = 'in vec3 position; out vec2 vUv; void main(){ vUv = position.xy + 0.5; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }';
const HEAD = 'precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uA; uniform vec2 uTexel;';
/** Próg liczony na najmniejszym poziomie; dzielenie przez jasność gasi migające iskry. */
const DOWN = `${HEAD} uniform float uFirst;
vec3 tap(vec2 d){ vec3 c = min(texture(uA, vUv + d * uTexel).rgb, vec3(12.0)); if (uFirst > 0.5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(1.0, 2.1, l) / (1.0 + l * 0.12); } return c; }
void main(){ o = vec4(tap(vec2(0.0)) * 0.5 + (tap(vec2(-1.0,-1.0)) + tap(vec2(1.0,-1.0)) + tap(vec2(-1.0,1.0)) + tap(vec2(1.0,1.0))) * 0.125, 1.0); }`;
const UP = `${HEAD} uniform sampler2D uB; uniform float uMix;
void main(){ vec3 s = vec3(0.0); for (int i = 0; i < 4; i++) { vec2 d = vec2(float(i & 1), float(i >> 1)) * 2.0 - 1.0; s += texture(uA, vUv + d * uTexel).rgb * 0.25; } o = vec4(texture(uB, vUv).rgb + s * uMix, 1.0); }`;
const FINAL = `${HEAD} uniform sampler2D uB; uniform float uAspect, uSharp; uniform vec3 uVignette, uLights;
vec3 aces(vec3 c){
  const mat3 A = mat3(0.59719,0.07600,0.02840, 0.35458,0.90834,0.13383, 0.04823,0.01566,0.83777);
  const mat3 B = mat3(1.60475,-0.10208,-0.00327, -0.53108,1.10813,-0.07276, -0.07367,-0.00605,1.07602);
  c = A * (c / 0.6); c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081); return clamp(B * c, 0.0, 1.0); }
#ifdef FXAA
/** Zakres 0..1: uśrednianie i progi działają jak na gotowym obrazie, choć wejście jest HDR. */
vec3 at(vec2 d){ vec3 c = textureLod(uA, vUv + d * uTexel, 0.0).rgb * EXPOSURE; return c / (1.0 + max(c.r, max(c.g, c.b))); }
float luma(vec3 c){ return sqrt(dot(c, vec3(0.299, 0.587, 0.114))); }
/** Wygładza tylko krawędzie o wyraźnym kontraście; reszta obrazu dostaje lekkie wyostrzenie. */
vec3 smoothEdges(){
  vec3 c = at(vec2(0.0)), n = at(vec2(0.0, 1.0)), s = at(vec2(0.0, -1.0)), e = at(vec2(1.0, 0.0)), w = at(vec2(-1.0, 0.0));
  float lc = luma(c), ln = luma(n), ls = luma(s), le = luma(e), lw = luma(w);
  float hi = max(lc, max(max(ln, ls), max(le, lw))), lo = min(lc, min(min(ln, ls), min(le, lw)));
  if (hi - lo < max(0.06, hi * 0.14)) return clamp(c + (c - (n + s + e + w) * 0.25) * 0.55, 0.0, 0.98);
  float nw = luma(at(vec2(-1.0, 1.0))), ne = luma(at(vec2(1.0, 1.0))), sw = luma(at(vec2(-1.0, -1.0))), se = luma(at(vec2(1.0, -1.0)));
  vec2 dir = vec2((nw + ne) - (sw + se), (nw + sw) - (ne + se));
  float inv = 1.0 / (min(abs(dir.x), abs(dir.y)) + max((nw + ne + sw + se) * 0.03125, 0.0078));
  dir = clamp(dir * inv, -8.0, 8.0);
  vec3 a = 0.5 * (at(dir * (1.0 / 3.0 - 0.5)) + at(dir * (2.0 / 3.0 - 0.5)));
  vec3 b = a * 0.5 + 0.25 * (at(dir * -0.5) + at(dir * 0.5));
  float lb = luma(b), mn = min(lo, min(min(nw, ne), min(sw, se))), mx = max(hi, max(max(nw, ne), max(sw, se)));
  return lb < mn || lb > mx ? a : b;
}
#endif
void main(){
#ifdef FXAA
  vec3 c = smoothEdges();
  c /= (1.0 - max(c.r, max(c.g, c.b))) * EXPOSURE;
#else
  vec3 c = texture(uA, vUv).rgb;
#endif
  if (uSharp > 0.0) {
    // Wyostrzenie oddaje szczegół tracony przy renderowaniu w niższej rozdzielczości
    vec3 n = texture(uA, vUv + vec2(uTexel.x, 0.0)).rgb + texture(uA, vUv - vec2(uTexel.x, 0.0)).rgb + texture(uA, vUv + vec2(0.0, uTexel.y)).rgb + texture(uA, vUv - vec2(0.0, uTexel.y)).rgb;
    vec3 k = min(c, vec3(4.0)), q4 = min(n * 0.25, vec3(4.0));
    c = max(c + (k - q4) * uSharp, c * 0.6);
  }
  c += texture(uB, vUv).rgb * 0.22;
  vec2 q = (vUv - 0.5) * vec2(mix(1.0, uAspect, 0.35), 1.0);
  c *= mix(vec3(1.0), uVignette, smoothstep(0.38, 1.0, length(q) * 1.12) * 0.85);
  c = aces(c * EXPOSURE);
  // Korekcja: chłodne cienie, światła w barwie motywu, odrobina nasycenia
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, 0.97);
  c = mix(c + vec3(0.010, 0.002, 0.022) * (1.0 - l), c * uLights, smoothstep(0.08, 0.6, l));
  c = clamp(c, 0.0, 1.0);
  c = mix(c * 12.92, 1.055 * pow(c, vec3(0.41666)) - 0.055, step(0.0031308, c));
  c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
  o = vec4(c, 1.0);
}`;

export function createPost(renderer: WebGLRenderer, exposure: number): Post {
  const make = (frag: string, extra: Record<string, { value: number | Texture | Vector3 | null }> = {}): RawShaderMaterial => new RawShaderMaterial({
    glslVersion: GLSL3, vertexShader: VERT, fragmentShader: frag, depthTest: false, depthWrite: false, blending: NoBlending,
    uniforms: { uA: { value: null }, uTexel: { value: new Vector2() }, ...extra },
  });
  const down = make(DOWN, { uFirst: { value: 0 } }), up = make(UP, { uB: { value: null }, uMix: { value: 0.85 } });
  const fin = make(FINAL.replaceAll('EXPOSURE', exposure.toFixed(3)), { uB: { value: null }, uAspect: { value: 1 }, uSharp: { value: 0 }, uVignette: { value: new Vector3() }, uLights: { value: new Vector3() } });
  const quad = new Mesh(new PlaneGeometry(1, 1), down), stage = new Scene(), cam = new OrthographicCamera();
  quad.frustumCulled = false;
  stage.add(quad);
  let opt: PostOptions = { samples: 4, bloomLevels: 4, sharpen: 0, fxaa: false }, w = 1, h = 1;
  let main: WebGLRenderTarget | null = null, downs: WebGLRenderTarget[] = [], ups: WebGLRenderTarget[] = [];

  function free(): void {
    main?.dispose();
    for (const t of [...downs, ...ups]) t.dispose();
    main = null; downs = []; ups = [];
  }
  function alloc(): WebGLRenderTarget {
    free();
    main = new WebGLRenderTarget(w, h, { format: RGBFormat, type: UnsignedInt101111Type, samples: opt.samples, magFilter: LinearFilter, minFilter: LinearFilter });
    for (let i = 0, s = 4; i < opt.bloomLevels; i++, s *= 2) {
      const t = (): WebGLRenderTarget => new WebGLRenderTarget(Math.max(2, Math.ceil(w / s)), Math.max(2, Math.ceil(h / s)), { format: RGBFormat, type: UnsignedInt101111Type, depthBuffer: false });
      downs.push(t());
      if (i < opt.bloomLevels - 1) ups.push(t());
    }
    return main;
  }
  function pass(m: RawShaderMaterial, src: WebGLRenderTarget, dst: WebGLRenderTarget | null, texel = 1): void {
    quad.material = m;
    m.uniforms.uA.value = src.texture;
    (m.uniforms.uTexel.value as Vector2).set(texel / src.width, texel / src.height);
    renderer.setRenderTarget(dst);
    renderer.render(stage, cam);
  }
  return {
    configure(o) {
      if (o.fxaa !== opt.fxaa) { fin.defines = o.fxaa ? { FXAA: 1 } : {}; fin.needsUpdate = true; }
      opt = o;
      free();
    },
    setGrade(g) { (fin.uniforms.uVignette.value as Vector3).set(...g.vignette); (fin.uniforms.uLights.value as Vector3).set(...g.lights); },
    resize(nw, nh) { if (nw !== w || nh !== h) { w = nw; h = nh; free(); } },
    render(scene, camera) {
      const target = main ?? alloc();
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      const auto = renderer.autoClear, shadows = renderer.shadowMap.autoUpdate;
      renderer.autoClear = false; renderer.shadowMap.autoUpdate = false;
      downs.forEach((t, i) => { down.uniforms.uFirst.value = i === 0 ? 1 : 0; pass(down, i === 0 ? target : downs[i - 1], t, i === 0 ? 1.5 : 1); });
      let last = downs[downs.length - 1];
      for (let i = ups.length - 1; i >= 0; i--) { up.uniforms.uB.value = downs[i].texture; pass(up, last, ups[i]); last = ups[i]; }
      fin.uniforms.uB.value = last.texture; fin.uniforms.uAspect.value = w / h; fin.uniforms.uSharp.value = opt.sharpen;
      pass(fin, target, null);
      renderer.autoClear = auto; renderer.shadowMap.autoUpdate = shadows;
    },
    dispose() { free(); down.dispose(); up.dispose(); fin.dispose(); quad.geometry.dispose(); },
  };
}
