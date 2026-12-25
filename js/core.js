// Shared helpers: noise, random, global shader uniforms, material factory, quality presets.
import * as THREE from 'three';
export const V3 = THREE.Vector3;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function hash2(x, y, s = 0) { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
// value noise; per>0 makes it tile
export function noise(x, y, per = 0, s = 0) {
  const ix = Math.floor(x), iy = Math.floor(y); let fx = x - ix, fy = y - iy;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const w = per ? (v => ((v % per) + per) % per) : (v => v);
  const x0 = w(ix), x1 = w(ix + 1), y0 = w(iy), y1 = w(iy + 1);
  const a = hash2(x0, y0, s), b = hash2(x1, y0, s), c = hash2(x0, y1, s), d = hash2(x1, y1, s);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
export function fbm(x, y, o = 5, per = 0, s = 0) { let v = 0, a = .5, n = 0; for (let i = 0; i < o; i++) { v += a * noise(x, y, per, s + i); n += a; a *= .5; x *= 2; y *= 2; per *= 2; } return v / n; }

export const QUALITY = {
  // Used by itself on phones whose graphics memory ran out once.
  lite: { pr: 1, shadow: 512, shadowR: 26, post: false, ao: false, msaa: 0, lite: true, treeNear: 22, treeFar: 280, under: 11, underD: .3, texN: 256, leafN: 512, rain: 500, mist: 5, env: false, farTrees: 2200 },
  low: { pr: 1.35, shadow: 1024, shadowR: 32, post: false, ao: false, msaa: 0, treeNear: 30, treeFar: 430, under: 15, underD: .45, texN: 256, leafN: 1024, rain: 900, mist: 8, env: false, farTrees: 5000 },
  medium: { pr: 1, shadow: 2048, shadowR: 42, post: true, ao: false, msaa: 4, treeNear: 48, treeFar: 420, under: 24, underD: .8, texN: 512, leafN: 2048, rain: 2200, mist: 18, env: true, farTrees: 12000 },
  high: { pr: 1.5, shadow: 4096, shadowR: 55, post: true, ao: true, msaa: 4, treeNear: 70, treeFar: 600, under: 34, underD: 1, texN: 512, leafN: 2048, rain: 4000, mist: 28, env: true, farTrees: 22000 },
};

const U = v => ({ value: v });
export const G = {
  uTime: U(0), uWind: U(.35), uWet: U(0), uRain: U(0), uSun: U(new V3(.4, .8, .3)), uSunCol: U(new THREE.Color(1, .95, .85)),
  uFogCol: U(new THREE.Color(.6, .7, .75)), uFogGlow: U(new THREE.Color(1, .8, .5)), uFogD: U(.004), uFogH: U(new THREE.Vector2(0, .02)),
  uPl: U(new V3()), uNoise: U(null), uZen: U(new THREE.Color(.2, .4, .7)), uHor: U(new THREE.Color(.7, .8, .85)), uCloud: U(.4), uNight: U(0), uTrans: U(1), uCan: U(0),
};

// Height-based atmospheric fog replaces three's default fog everywhere.
const C = THREE.ShaderChunk;
C.fog_pars_vertex = `#ifdef USE_FOG
varying float vFogDepth; varying vec3 vWPos;
#endif`;
C.fog_vertex = `#ifdef USE_FOG
vFogDepth = -mvPosition.z; vWPos = cameraPosition + transpose(mat3(viewMatrix)) * mvPosition.xyz;
#endif`;
export const FOG_FN = `
uniform vec3 uFogCol, uFogGlow, uSun; uniform float uFogD; uniform vec2 uFogH;
vec3 applyFog(vec3 col, vec3 wp){
  vec3 d = wp - cameraPosition; float L = length(d); vec3 dir = d / max(L, .001);
  float k = uFogH.y; float a = clamp(k * (cameraPosition.y - uFogH.x), -3., 12.); float b = k * d.y;
  float integ = abs(b) > .001 ? (1. - exp(-clamp(b,-14.,14.))) / b : 1.;
  float f = 1. - exp(-uFogD * L * (.22 + exp(-a) * integ));
  float g = pow(max(dot(dir, uSun), 0.), 5.);
  return mix(col, uFogCol + uFogGlow * g, clamp(f, 0., 1.));
}`;
C.fog_pars_fragment = `#ifdef USE_FOG
uniform vec3 fogColor; varying float vFogDepth; varying vec3 vWPos; ${FOG_FN}
#endif`;
C.fog_fragment = `#ifdef USE_FOG
gl_FragColor.rgb = applyFog(gl_FragColor.rgb, vWPos);
#endif`;
// fog must be mixed in linear light, before tone mapping
for (const k of ['meshstandard', 'meshphysical', 'meshbasic', 'meshlambert']) {
  const L = THREE.ShaderLib[k === 'meshphysical' ? 'physical' : k.replace('mesh', '')]; if (!L) continue;
  L.fragmentShader = L.fragmentShader.replace('#include <fog_fragment>', '').replace('#include <tonemapping_fragment>', '#include <fog_fragment>\n#include <tonemapping_fragment>');
}

let matId = 0;
export function M(params, h = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: .9, metalness: 0, ...params });
  const id = h.key || 'm' + matId++;
  m.customProgramCacheKey = () => id;
  m.onBeforeCompile = s => {
    for (const k in G) s.uniforms[k] = G[k];
    for (const k in h.uniforms || {}) s.uniforms[k] = h.uniforms[k];
    const pars = 'uniform float uTime,uWind,uWet,uRain,uNight,uTrans; uniform vec3 uPl,uSunCol; uniform sampler2D uNoise;\n';
    let v = s.vertexShader, f = s.fragmentShader;
    v = v.replace('#include <common>', '#include <common>\n' + pars + (h.vPars || ''));
    if (h.vNormal) v = v.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + h.vNormal);
    if (h.v) v = v.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + h.v);
    if (h.vEnd) v = v.replace('#include <fog_vertex>', '#include <fog_vertex>\n' + h.vEnd);
    f = f.replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n' + pars + (h.fPars || ''));
    if (h.f) f = f.replace('#include <map_fragment>', '#include <map_fragment>\n' + h.f);
    if (h.fRough) f = f.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + h.fRough);
    if (h.fNormal) f = f.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + h.fNormal);
    if (h.fEmis) f = f.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + h.fEmis);
    if (h.fLight) f = f.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + h.fLight);
    s.vertexShader = v; s.fragmentShader = f;
  };
  return m;
}

// Growable mesh builder used for trees, houses and props.
export class Geo {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.w = []; this.i = []; }
  get count() { return this.p.length / 3; }
  vert(x, y, z, nx, ny, nz, u, v, r = 1, g = 1, b = 1, w = 0) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.uv.push(u, v); this.c.push(r, g, b); this.w.push(w); return this.count - 1; }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  // tube through points [[x,y,z,r],...]
  tube(pts, seg = 8, { col = [1, 1, 1], vs = .5, us = 1, wind = () => 0, lobes = 0, lobe = () => 0 } = {}) {
    const base = this.count; let len = 0; const T = new V3(), N = new V3(), B = new V3(), up = new V3();
    let pn = null;
    pts.forEach((p, k) => {
      const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)];
      T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      if (!pn) { up.set(Math.abs(T.y) > .9 ? 1 : 0, Math.abs(T.y) > .9 ? 0 : 1, 0); N.crossVectors(up, T).normalize(); }
      else N.copy(pn).addScaledVector(T, -pn.dot(T)).normalize();
      pn = N.clone(); B.crossVectors(T, N);
      if (k) len += Math.hypot(p[0] - pts[k - 1][0], p[1] - pts[k - 1][1], p[2] - pts[k - 1][2]);
      for (let s = 0; s <= seg; s++) {
        const an = s / seg * Math.PI * 2, c = Math.cos(an), q = Math.sin(an);
        const r = p[3] * (1 + (lobes ? lobe(k / (pts.length - 1)) * Math.pow(.5 + .5 * Math.cos(an * lobes), 3) : 0));
        const x = N.x * c + B.x * q, y = N.y * c + B.y * q, z = N.z * c + B.z * q;
        this.vert(p[0] + x * r, p[1] + y * r, p[2] + z * r, x, y, z, s / seg * us, len * vs, ...col, wind(k / (pts.length - 1)));
      }
    });
    for (let k = 0; k < pts.length - 1; k++) for (let s = 0; s < seg; s++) { const a = base + k * (seg + 1) + s; this.quad(a, a + 1, a + seg + 2, a + seg + 1); }
    return this;
  }
  box(cx, cy, cz, sx, sy, sz, { ry = 0, rz = 0, rx = 0, col = [1, 1, 1], us = 1, jit = 0, rand = Math.random } = {}) {
    const e = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)), v = new V3(), n = new V3();
    const F = [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]], J = {};
    for (const f of F) {
      n.set(...f); const U = Math.abs(f[1]) ? new V3(1, 0, 0) : new V3(f[2], 0, -f[0]), W = new V3().crossVectors(n, U), ids = [];
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        v.copy(n).addScaledVector(U, a).addScaledVector(W, b); const key = v.toArray().map(Math.round).join(); if (jit && !J[key]) J[key] = [0, 0, 0].map(() => (rand() - .5) * jit);
        v.set(v.x * sx / 2, v.y * sy / 2, v.z * sz / 2); if (jit) v.add(new V3(...J[key]));
        const du = Math.abs(f[0]) ? sz : sx, dv = Math.abs(f[1]) ? sz : sy; v.applyMatrix4(e); const nn = n.clone().applyMatrix4(e);
        ids.push(this.vert(v.x + cx, v.y + cy, v.z + cz, nn.x, nn.y, nn.z, (a + 1) / 2 * du * us, (b + 1) / 2 * dv * us, ...col));
      } this.quad(...ids);
    } return this;
  }
  lathe(prof, seg = 14, { x = 0, y = 0, z = 0, col = [1, 1, 1] } = {}) {
    const base = this.count;
    prof.forEach((p, k) => { const a = prof[Math.max(0, k - 1)], b = prof[Math.min(prof.length - 1, k + 1)]; const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
      for (let s = 0; s <= seg; s++) { const an = s / seg * Math.PI * 2, c = Math.cos(an), q = Math.sin(an); this.vert(x + p[0] * c, y + p[1], z + p[0] * q, dy / l * c, -dx / l, dy / l * q, s / seg * 2, p[1] * 2, ...col); } });
    for (let k = 0; k < prof.length - 1; k++) for (let s = 0; s < seg; s++) { const a = base + k * (seg + 1) + s; this.quad(a, a + seg + 1, a + seg + 2, a + 1); }
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aW', new THREE.Float32BufferAttribute(this.w, 1));
    g.setIndex(this.i); return g;
  }
}
export const store = {
  get(k) { try { return JSON.parse(localStorage.getItem('sripada1600.' + k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('sripada1600.' + k, JSON.stringify(v)); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem('sripada1600.' + k); } catch { } },
};

// Large files come from a free CDN copy of this repository (window.__cdn, set by the published page); if it fails they come from the game's own site.
export async function getFile(path, wait = 8000) {
  const cdn = window.__cdn;
  if (cdn) { const c = new AbortController(), t = setTimeout(() => c.abort(), wait); try { const r = await fetch(cdn + path, { signal: c.signal }); clearTimeout(t); if (r.ok) return await r.arrayBuffer(); } catch { } finally { clearTimeout(t); } window.__cdn = ''; }
  const r = await fetch(path); if (!r.ok) throw new Error(path + ' ' + r.status); return r.arrayBuffer();
}
window.__js = true;
