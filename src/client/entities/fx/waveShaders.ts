import { WAVE } from '../../../shared/config';
import { NOISE } from '../weapons/blade';

/** Czoło dobiega do końca zasięgu w tym czasie w każdym wariancie; dłużej żyje tylko to, co po nim zostaje. */
const RUN = 0.42;

/** uAt = x, 0, z, kąt; uS = wiek (s); uLife = czas życia; uFx = WAVE_FX: 1 lód, 2 tsunami, 3 gromy, 4 basy, 5 lawa, 6 czarna dziura. */
const COMMON = `uniform vec4 uAt; uniform float uS; uniform float uLife; uniform float uFx;
${NOISE}
bool fx(float k){ return abs(uFx - k) < 0.5; }
float front(){ return 1.0 - pow(1.0 - min(uS / ${RUN}, 1.0), 2.4); }
/** Kiedy czoło mija promień v. */
float passed(float v){ return ${RUN} * (1.0 - pow(1.0 - v, 1.0 / 2.4)); }
float ending(float len){ return 1.0 - smoothstep(uLife - len, uLife, uS); }
vec3 at(float u, float v, float y){
  float a = uAt.w + (u * 2.0 - 1.0) * ${WAVE.arc.toFixed(3)}, r = mix(0.5, ${WAVE.range.toFixed(2)}, v);
  return vec3(uAt.x + cos(a) * r, y, uAt.z + sin(a) * r);
}
vec3 hue(float h){ return clamp(abs(fract(h + vec3(0.0, 0.667, 0.333)) * 6.0 - 3.0) - 1.0, 0.0, 1.0); }
`;
/** Kolor jest już przemnożony przez krycie: alfa 0 dodaje światło, 1 zasłania tło. */
const END = `
  #ifndef TONE_MAPPING
  gl_FragColor.rgb *= 2.0;
  #endif
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const FLOOR_VERT = `${COMMON} varying vec2 vQ;
void main(){
  vQ = position.xy;
  vec3 p = at(vQ.x, vQ.y, uFx < 0.5 ? 0.9 + 0.25 * sin(vQ.x * 3.1416) : 0.09);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
export const FLOOR_FRAG = `${COMMON} varying vec2 vQ;
/** Odległość do krawędzi komórek: rysuje spękania. */
float crack(vec2 p){
  vec2 c = floor(p), f = fract(p); float a = 9.0, b = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(float(x), float(y)); float d = length(o + vec2(hash(c + o), hash(c + o + 7.3)) - f);
    if (d < a) { b = a; a = d; } else if (d < b) b = d;
  }
  return b - a;
}
void main(){
  float d = front() - vQ.y, on = step(0.0, d), side = smoothstep(0.0, 0.14, vQ.x) * smoothstep(1.0, 0.86, vQ.x);
  float rim = smoothstep(-0.03, 0.0, d) * exp(-max(d, 0.0) * 22.0), run = 1.0 - min(uS / ${RUN}, 1.0);
  // Miejsce na ziemi w metrach, żeby wzór nie rozciągał się z odległością
  float ang = (vQ.x * 2.0 - 1.0) * ${WAVE.arc.toFixed(3)}, r = mix(0.5, ${WAVE.range.toFixed(2)}, vQ.y);
  vec2 m = vec2(cos(ang), sin(ang)) * r;
  vec3 c = vec3(0.0); float a = 0.0;
  if (uFx < 0.5) {
    float echo = smoothstep(0.035, 0.0, abs(d - 0.16)) * 0.5 + smoothstep(0.03, 0.0, abs(d - 0.3)) * 0.28;
    float air = on * exp(-d * 4.0) * (0.12 + 0.5 * smoothstep(0.5, 0.9, noise(vec2(vQ.x * 34.0, vQ.y * 4.0 - uS * 14.0))));
    vec3 k = vec3(0.09, 0.69, 1.0);
    c = (mix(k, vec3(1.0), 0.6) * rim * 1.7 + k * (echo + air)) * run;
  } else if (fx(1.0)) {
    float e = crack(m * 1.7 + 3.0), frost = noise(m * 9.0) * 0.5 + 0.5;
    a = on * 0.6 * frost * ending(0.4);
    c = vec3(0.03, 0.26, 0.62) * a + vec3(0.6, 0.95, 1.0) * (rim * 1.6 * run + on * smoothstep(0.07, 0.0, e) * 0.35 * ending(0.5));
  } else if (fx(2.0)) {
    float foam = smoothstep(0.55, 0.8, noise(m * 5.0 - vec2(uS * 6.0, 0.0)) * 0.6 + noise(m * 13.0) * 0.4);
    a = on * 0.55 * ending(0.4);
    c = vec3(0.01, 0.16, 0.42) * a + vec3(0.65, 0.95, 1.0) * on * foam * (0.25 + exp(-d * 5.0)) * ending(0.45);
  } else if (fx(3.0)) {
    float beat = floor(uS * 26.0), bolt = 0.0;
    for (int i = 0; i < 6; i++) {
      float k = float(i), path = (k + 0.5) / 6.0 + (noise(vec2(vQ.y * 7.0, k * 9.1 + beat * 3.7)) - 0.5) * 0.2 + (noise(vec2(vQ.y * 24.0, k * 5.3 + beat)) - 0.5) * 0.06;
      float w = abs(vQ.x - path) * r * 1.9;
      bolt += (smoothstep(0.05, 0.0, w) * 1.6 + 0.022 / (w + 0.03) * 0.5) * step(0.3, hash(vec2(k, beat)));
    }
    c = (mix(vec3(0.5, 0.25, 1.0), vec3(1.0), clamp(bolt - 0.6, 0.0, 1.0)) * bolt * on + vec3(0.7, 0.5, 1.0) * rim * 1.6 * run) * ending(0.45);
    a = on * 0.25 * ending(0.4);
  } else if (fx(4.0)) {
    float ring = pow(0.5 + 0.5 * cos((vQ.y * 5.0 - uS * 7.0) * 6.2832), 5.0);
    c = hue(vQ.y * 0.9 - uS * 0.9) * (ring * 0.4 * on + rim * 2.0 * run) * ending(0.4);
    a = on * 0.3 * ending(0.35);
  } else if (fx(5.0)) {
    float e = crack(m * 1.15 + 11.0) + (noise(m * 8.0) - 0.5) * 0.07, hot = ending(0.75), w = 0.05 + 0.17 * hot;
    float glow = smoothstep(w, 0.0, e);
    a = on * 0.72 * ending(0.45);
    c = on * (vec3(1.0, 0.18, 0.02) * glow * 0.95 + vec3(1.0, 0.75, 0.25) * smoothstep(w * 0.4, 0.0, e) * 0.9 * hot + vec3(0.5, 0.06, 0.0) * exp(-e * 5.0) * 0.6) * ending(0.35)
      + vec3(1.0, 0.5, 0.1) * rim * 2.0 * run;
  } else {
    // Wir na ziemi wokół punktu pod czarną dziurą
    vec2 q = m - vec2(3.0, 0.0); float l = length(q), t = atan(q.y, q.x);
    float grow = smoothstep(0.0, 0.25, uS) * ending(0.25), arms = pow(0.5 + 0.5 * cos(t * 3.0 + log(l + 0.2) * 5.0 + uS * 16.0), 3.0);
    float disc = smoothstep(2.6, 0.6, l) * grow;
    a = disc * 0.8;
    c = mix(vec3(1.0, 0.35, 0.75), vec3(0.35, 0.2, 1.0), smoothstep(0.4, 2.4, l)) * arms * disc * (0.6 + noise(q * 5.0 + uS * 3.0)) + vec3(0.6, 0.35, 1.0) * rim * 1.5 * run;
  }
  gl_FragColor = vec4(c * side, a * side);${END}`;

/** Słupki: ostre kryształy lodu albo korektor dźwięku. seed: położenie, dwie losowe; cell: kratka korektora. */
export const BOX_VERT = `${COMMON} attribute vec4 seed; attribute vec2 cell; varying vec3 vW; varying vec3 vI;
void main(){
  bool ice = fx(1.0);
  float u = ice ? 0.06 + 0.88 * seed.x : cell.x, v = ice ? 0.12 + 0.86 * sqrt(seed.y) : cell.y, t = uS - passed(v), h, w, turn = ice ? seed.z * 6.28 : 0.0;
  if (ice) { h = (0.35 + 0.75 * seed.w) * (0.45 + 0.65 * v) * smoothstep(0.0, 0.08, t) * ending(0.22); w = (0.11 + 0.13 * seed.z) * step(0.0, t); }
  else { h = (0.15 + 1.6 * abs(sin(uS * 13.0 + seed.z * 6.28)) * (0.5 + 0.5 * seed.w)) * smoothstep(0.0, 0.07, t) * ending(0.3); w = 0.17 * step(0.0, t); }
  vec3 b = position;
  if (ice) b.xz *= 1.0 - 0.94 * b.y;
  float a = uAt.w + (u * 2.0 - 1.0) * ${WAVE.arc.toFixed(3)}, k = a + turn;
  vec3 p = at(u, v, b.y * h);
  p.xz += (vec2(cos(k), sin(k)) * b.x + vec2(-sin(k), cos(k)) * b.z) * w;
  // Kryształy wychylają się w stronę uderzenia
  if (ice) p.xz += vec2(cos(a), sin(a)) * b.y * h * 0.55;
  vW = p; vI = vec3(b.y, h, u);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
export const BOX_FRAG = `${COMMON} varying vec3 vW; varying vec3 vI;
void main(){
  vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
  if (fx(1.0)) {
    float lit = 0.35 + 0.65 * abs(dot(n, normalize(vec3(0.5, 0.7, 0.4)))), a = 0.86;
    gl_FragColor = vec4((mix(vec3(0.01, 0.13, 0.55), vec3(0.25, 0.75, 1.0), vI.x) * lit * lit * 1.3 + vec3(0.5, 0.9, 1.0) * pow(vI.x, 4.0) * 0.6) * a, a);
  } else {
    float led = step(fract(vI.x * vI.y * 7.0), 0.72), top = smoothstep(0.75, 1.0, vI.x);
    gl_FragColor = vec4((hue(vI.z * 0.85 - uS * 0.5) * (0.28 + 0.5 * vI.x + 0.3 * abs(n.y)) + top * 0.12) * led, 0.8 * led);
  }${END}`;

/** Ściana wody: wygięta kurtyna jadąca z czołem fali. */
export const WALL_VERT = `${COMMON} varying vec2 vQ;
void main(){
  vQ = position.xy;
  float f = front(), up = smoothstep(0.0, 0.1, uS) * (1.0 - smoothstep(0.4, 0.68, uS)), ends = sin(vQ.x * 3.1416);
  float h = 1.5 * up * pow(ends, 0.6) * (0.85 + 0.3 * noise(vec2(vQ.x * 9.0, uS * 7.0)));
  // Grzbiet wyprzedza podstawę i zawija się do przodu
  float curl = vQ.y * vQ.y * 0.16, y = h * sin(min(vQ.y * 1.25, 1.0) * 1.5708) * (1.0 - 0.3 * max(0.0, vQ.y - 0.8) * 5.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(at(vQ.x, max(0.0, f - 0.14 + curl * up), 0.05 + y), 1.0);
}`;
export const WALL_FRAG = `${COMMON} varying vec2 vQ;
void main(){
  float n = noise(vec2(vQ.x * 26.0, vQ.y * 5.0 + uS * 12.0)), streak = noise(vec2(vQ.x * 60.0, vQ.y * 3.0 + uS * 9.0));
  float foam = smoothstep(0.62, 0.95, vQ.y + (n - 0.5) * 0.5), a = (0.55 + 0.35 * foam) * (1.0 - smoothstep(0.45, 0.68, uS)) * smoothstep(0.0, 0.08, vQ.x) * smoothstep(1.0, 0.92, vQ.x);
  vec3 c = mix(vec3(0.01, 0.13, 0.5), vec3(0.05, 0.75, 0.85), vQ.y + 0.35 * (streak - 0.5));
  gl_FragColor = vec4(mix(c, vec3(0.95, 1.0, 1.0), foam) * a, a);${END}`;

/** Płaszczyzny zwrócone do kamery: pioruny z nieba, słupy ognia i sama czarna dziura. */
export const CARD_VERT = `${COMMON} attribute vec4 seed; varying vec2 vP; varying vec3 vK;
void main(){
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), p;
  vP = position.xy;
  if (fx(6.0)) {
    float s = seed.x < 0.0 ? 1.9 * (1.0 - pow(1.0 - min(uS / 0.22, 1.0), 3.0)) * ending(0.2) : 0.0;
    p = at(0.5, 0.5, 1.15) + (right * vP.x + up * (vP.y * 2.0 - 1.0)) * s;
    vK = vec3(1.0, 0.0, 0.0);
  } else {
    float u = 0.1 + 0.8 * abs(seed.x), v = 0.2 + 0.75 * seed.y, t = uS - passed(v) - (fx(3.0) ? seed.z * 0.28 : seed.z * 0.1), len = fx(3.0) ? 0.2 : 0.55, k = clamp(t / len, 0.0, 1.0);
    float live = step(0.0, t) * step(t, len);
    vec2 s = fx(3.0) ? vec2(0.7, 4.2) : vec2(0.42, 1.7 * (0.6 + 0.6 * seed.w) * sin(k * 3.1416));
    p = at(u, v, 0.05) + right * vP.x * s.x * live + vec3(0.0, vP.y * s.y * live, 0.0);
    vK = vec3(k, seed.zw);
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
export const CARD_FRAG = `${COMMON} varying vec2 vP; varying vec3 vK;
void main(){
  vec3 c = vec3(0.0); float a = 0.0;
  if (fx(3.0)) {
    float beat = floor(uS * 24.0) + vK.y * 50.0, x = vP.x - (noise(vec2(vP.y * 5.0, beat)) - 0.5) * 0.9 * vP.y - (noise(vec2(vP.y * 19.0, beat + 4.0)) - 0.5) * 0.3 * min(1.0, vP.y * 4.0);
    float w = abs(x), fade = (1.0 - vK.x) * smoothstep(0.0, 0.06, vP.y) * smoothstep(1.0, 0.55, vP.y) * smoothstep(1.0, 0.7, abs(vP.x));
    c = (vec3(1.0) * smoothstep(0.07, 0.02, w) * 2.2 + vec3(0.5, 0.25, 1.0) * 0.07 / (w + 0.06) * smoothstep(1.0, 0.2, abs(vP.x)) * smoothstep(0.0, 0.25, vP.y)) * fade;
  } else if (fx(5.0)) {
    float n = noise(vec2(vP.x * 3.0 + vK.y * 30.0, vP.y * 3.5 - uS * 9.0)), body = 1.0 - abs(vP.x) / (0.95 - 0.75 * vP.y) + (n - 0.55) * 1.1;
    float fire = smoothstep(0.0, 0.6, body) * smoothstep(0.0, 0.3, vP.y - 0.15 * vP.x * vP.x) * smoothstep(1.0, 0.6, vP.y) * smoothstep(1.0, 0.7, abs(vP.x));
    c = mix(vec3(1.0, 0.12, 0.01), vec3(1.0, 0.8, 0.3), fire * (1.0 - vP.y)) * fire * 0.95; a = fire * 0.5;
  } else {
    vec2 q = vec2(vP.x, vP.y * 2.0 - 1.0); float l = length(q), spin = uS * 14.0;
    // Dysk pochylony jak na zdjęciach z teleskopów: połowa przed kulą, połowa za nią
    vec2 tilt = mat2(0.94, -0.34, 0.34, 0.94) * q; vec2 e = vec2(tilt.x, tilt.y * 3.4); float g = length(e), t = atan(e.y, e.x);
    float band = smoothstep(0.42, 0.5, g) * smoothstep(0.98, 0.6, g) * (0.55 + 0.9 * noise(vec2(g * 16.0, t * 2.0 + spin * 0.2)) ) * (1.0 + 0.55 * cos(t + spin * 0.35));
    float core = smoothstep(0.37, 0.345, l), before = step(tilt.y, 0.0);
    float ring = exp(-abs(l - 0.385) * 34.0), halo = exp(-max(l - 0.38, 0.0) * 7.0) * step(0.37, l) * smoothstep(1.0, 0.7, l);
    vec3 disk = mix(vec3(1.0, 0.9, 0.65), vec3(1.0, 0.25, 0.55), smoothstep(0.45, 0.9, g)) * band * 1.15;
    c = disk * mix(1.0 - core, 1.0, before) + vec3(1.0, 0.8, 0.9) * ring * 1.5 * (1.0 - core * 0.6) + vec3(0.45, 0.2, 1.0) * halo * 0.6;
    a = max(core, halo * 0.45);
  }
  gl_FragColor = vec4(c, a);${END}`;
