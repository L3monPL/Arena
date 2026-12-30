import { Vector3 } from 'three';
import type { GameMap } from '../../../shared/types';
import { isPink } from '../palette';

/** Fioletowo-turkusowy regolit z kraterami i żyłami minerałów, ścieżki z płyt i lądowiska. Alfa = co świeci. */
export const SPACE_PAINT = /* glsl */`
float height(vec2 p){ vec2 w = p + 1.4 * vec2(fbm(p*0.3), fbm(p*0.3+9.0)); return fbm(w*0.5) * 0.9 + fbm(w*2.1) * 0.22; }
vec4 paint(vec2 p){
  float warp = fbm(p*0.45) - 0.5, warp2 = fbm(p*1.7+20.0) - 0.5;
  vec2 L = normalize(vec2(-0.85, 0.45));
  float hgt = height(p), lit = (hgt - height(p + L*0.10)) * 1.3 + (hgt - height(p + L*0.4)) * 0.6;

  float big = fbm(p*0.07+2.0), mid = fbm(p*0.3 + warp);
  vec3 c = mix(vec3(0.275,0.250,0.425), vec3(0.375,0.305,0.545), smoothstep(0.36, 0.62, big + warp*0.3));
  c = mix(c, vec3(0.205,0.355,0.455), smoothstep(0.50, 0.66, fbm(p*0.075+31.0) + warp*0.2) * 0.75);
  c = mix(c, c*1.28 + 0.02, smoothstep(0.48, 0.70, mid) * 0.5);
  c = mix(c, c*0.74, smoothstep(0.54, 0.72, fbm(p*0.28+33.0)) * 0.6);
  c *= 1.0 + clamp(lit, -0.13, 0.13);

  // Kratery: ciemniejsze dno i brzeg podświetlony od strony światła; krater szerszy od swojej komórki gaśnie przy jej granicy
  vec4 cc = cells(p*0.13+5.0); vec2 cq = (p*0.13+5.0 - cc.yz) / 0.13;
  float cr = 1.1 + 2.3*fract(cc.w*37.0), cd = length(cq) + warp*0.7, hole = step(0.45, cc.w) * smoothstep(0.0, 0.16, cc.x);
  c *= 1.0 - 0.20 * hole * (1.0 - smoothstep(cr*0.72, cr, cd));
  c *= 1.0 + 0.26 * hole * exp(-pow((cd-cr)/0.20, 2.0)) * (0.35 + 0.65*dot(normalize(cq+1e-3), L));

  // Żyły biegną krawędziami komórek, ale tylko miejscami, żeby grunt pozostał spokojny
  vec4 vn = cells(p*0.24 + vec2(warp*0.55, warp2*0.16) + 17.0);
  float area = smoothstep(0.53, 0.64, fbm(p*0.095+12.0)), vein = area * (1.0 - smoothstep(0.008, 0.022, vn.x)), halo = area * (1.0 - smoothstep(0.0, 0.16, vn.x));
  vec3 veinC = mix(vec3(0.16,0.80,0.93), vec3(0.86,0.30,0.76), smoothstep(0.50, 0.60, fbm(p*0.05+50.0)));

  // Kamyki malowane na płasko
  vec4 pb = cells(p*2.2); vec2 pq = p*2.2 - pb.yz; float pr = 0.05 + 0.22*fract(pb.w*57.0), peb = step(0.91, pb.w);
  c = mix(c, c*0.55, peb*(1.0-smoothstep(pr*0.6, pr*1.5, length(pq - vec2(0.05,-0.035)))));
  c = mix(c, mix(c*0.95, c*1.5, clamp(0.5 + dot(pq, L)/pr*0.6, 0.0, 1.0)), peb*(1.0-smoothstep(pr*0.75, pr, length(pq*vec2(1.0,1.25)))));

  // Ścieżki z płyt i okrągłe lądowiska
  float paved = 0.0, lamp = 0.0, inner = 0.0; vec3 lampC = vec3(0.30,0.86,0.97);
  float grit = 0.86 + 0.26*fbm(p*1.1+3.0);
  for (int i=0;i<uRoads;i++){
    vec2 d = uRoad[i].zw - uRoad[i].xy, q = p - uRoad[i].xy; float hw = uRoadW[i].x*0.5, len = length(d);
    if (len < hw) continue;
    d /= len; float along = dot(q, d), side = dot(q, vec2(-d.y, d.x)), over = max(abs(side) - hw, max(-along, along - len));
    // Brzeg wykruszony całymi płytami i przysypany
    vec2 tile = vec2(1.6, uRoadW[i].x / 3.0), id = floor(vec2(along, side + hw) / tile), f = fract(vec2(along, side + hw) / tile);
    float lost = step(0.86, hash(id + uRoadW[i].y*13.0)), m = (1.0 - smoothstep(-0.06, 0.02, over)) * (1.0 - lost) * (1.0 - smoothstep(0.10, 0.22, warp + warp2*0.4));
    vec2 e = min(f, 1.0 - f) * tile; float seam = 1.0 - smoothstep(0.02, 0.07, min(e.x, e.y));
    vec3 slab = vec3(0.385,0.375,0.535) * grit * (0.93 + 0.14*hash(id+3.0));
    slab *= 1.0 - 0.38*seam; slab *= 1.0 + 0.16*(1.0-smoothstep(0.02,0.05,abs(min(e.x,e.y)-0.10)));
    c = mix(c, slab, m); paved = max(paved, m);
    // Na skrzyżowaniu lampki stałyby na środku drogi
    inner = max(inner, step(over, -0.4));
    float g = abs(fract(along/4.8) - 0.5) * 4.8;
    lamp = max(lamp, (1.0 - smoothstep(0.07, 0.11, max(g*0.45, abs(abs(side) - hw + 0.22)))) * step(over, 0.0));
  }
  lamp *= 1.0 - inner;
  for (int i=0;i<uRoads;i++){
    vec2 d = uRoad[i].zw - uRoad[i].xy, q = p - uRoad[i].xy; float R = uRoadW[i].x*0.5;
    if (length(d) >= R) continue;
    float r = length(q), a = atan(q.y, q.x), m = 1.0 - smoothstep(R-0.05, R+0.03, r);
    float ring = min(abs(r - R*0.52), abs(r - R*0.94)), spoke = abs(fract(a/6.28318*8.0) - 0.5) * r * 0.785;
    vec3 slab = vec3(0.330,0.335,0.470) * grit * (r < R*0.52 ? 1.10 : 1.0);
    slab *= 1.0 - 0.36*(1.0 - smoothstep(0.02, 0.06, min(ring, r > R*0.52 ? spoke : 9.0)));
    float wear = smoothstep(0.30, 0.52, fbm(p*1.4+8.0));
    // Biały pierścień, przerywany pomarańczowy i cztery groty wskazujące środek
    float white = 1.0 - smoothstep(0.09, 0.13, abs(r - R*0.80));
    float dash = (1.0 - smoothstep(0.10, 0.14, abs(r - R*0.64))) * step(0.5, fract(a/6.28318*16.0));
    vec2 k = abs(q); k = k.x > k.y ? k : k.yx; float arrow = (1.0 - smoothstep(0.11, 0.15, abs(k.x - k.y - R*0.20))) * step(k.y, 0.75) * step(k.x, R*0.40);
    slab = mix(slab, vec3(0.72,0.75,0.86), white*wear*0.8);
    slab = mix(slab, vec3(0.86,0.47,0.24), max(dash, arrow)*wear*0.8);
    slab *= 1.0 - 0.28*exp(-r*r*0.10)*fbm(p*2.3);
    c = mix(c, slab, m); paved = max(paved, m); lamp *= 1.0 - m;
    float g = abs(fract(a/6.28318*20.0) - 0.5) * r * 0.314;
    lamp = max(lamp, 1.0 - smoothstep(0.08, 0.13, length(vec2(g, r - R*0.94))));
  }
  vein *= 1.0 - paved; halo *= 1.0 - paved;

  for (int i=0;i<uBushes;i++){ float d = length(p-uBush[i].xy) + warp2*0.9, m = 1.0-smoothstep(uBush[i].z-0.55, uBush[i].z+0.35, d);
    c = mix(c, vec3(0.13,0.30,0.35)*(0.8+0.5*fbm(p*3.0)), m*0.9); vein *= 1.0-m; halo *= 1.0-m; }

  float ao = 0.0, drift = 0.0;
  for (int i=0;i<uBoxes;i++){
    vec2 q = p - uBox[i].xy; float cs = uBoxR[i].x, sn = uBoxR[i].y; q = vec2(q.x*cs+q.y*sn, -q.x*sn+q.y*cs);
    float d; if (uBoxR[i].z > 0.5) d = length(q) - uBox[i].z; else { vec2 e = abs(q) - uBox[i].zw; d = length(max(e,0.0)) + min(max(e.x,e.y),0.0); }
    float reach = 0.35 + 0.28*min(uBoxR[i].w, 5.0);
    ao = max(ao, exp(-max(d,0.0)/reach*2.2) * (0.36 + 0.05*min(uBoxR[i].w,5.0)));
    drift = max(drift, 1.0 - smoothstep(0.1, 0.9, d + warp2*1.2));
  }
  c = mix(c, vec3(0.35,0.30,0.50), drift*0.3);
  c = mix(c, c*vec3(0.30,0.28,0.42), ao);
  c = mix(c, veinC*0.45, halo*0.32);
  // Poświata kryształów, roślin i drzwi zastępuje prawdziwe światła; ujemna siła = magenta
  for (int i=0;i<uLamps;i++){ float d = length(p-uLamp[i].xy); c += (uLamp[i].z > 0.0 ? vec3(0.03,0.27,0.31) : vec3(0.30,0.06,0.24)) * abs(uLamp[i].z) * exp(-d*d*0.20); }
  float edge = smoothstep(uHalf-3.2, uHalf+0.2, max(abs(p.x),abs(p.y)) + warp*3.0);
  c = mix(c, vec3(0.20,0.18,0.31)*(0.75+0.5*fbm(p*1.3)), edge*0.8);
  // Przygaszone barwy: kolorowe mają być postacie, nie grunt
  c = mix(vec3(dot(c, vec3(0.30, 0.55, 0.15))), c, 0.74) * 1.06;
  c *= 0.94 + 0.12*hash(floor(p*46.0));
  float glow = max(vein * (0.55 + 0.45*fbm(p*0.9)) * (1.0-edge), lamp);
  c = mix(c, lamp > vein ? lampC : veinC, glow);
  return vec4(clamp(c,0.0,1.0), glow);
}`;

export function glowPools(map: GameMap): Vector3[] {
  const out: Vector3[] = [];
  for (const o of map.obstacles) {
    if (o.kind === 'crystal' && o.shape.type === 'circle') out.push(new Vector3(o.x, o.z, (isPink(o.id) ? -1 : 1) * (0.55 + o.shape.r * 0.35)));
    else if (o.kind === 'alienPlant') out.push(new Vector3(o.x, o.z, isPink(o.id) ? 0.8 : -0.8));
    else if (o.kind === 'reactor') for (const [x, z] of [[-1, 0], [1, 0], [0, 1]]) out.push(new Vector3(o.x + x * 4.4, o.z + z * 4.4, 0.8));
    else if (o.shape.type === 'box' && (o.kind === 'habitat' || o.kind === 'lab' || o.kind === 'hangar')) {
      const c = Math.cos(o.rot), s = Math.sin(o.rot), lz = o.shape.d / 2 + 0.9;
      out.push(new Vector3(o.x - lz * s, o.z + lz * c, 0.9));
    }
  }
  return out;
}
