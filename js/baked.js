// Reads world.bin (made by bake.mjs): the ground heights and the 13 bodies. Returns null if it cannot be read; the game then works them out itself.
import * as THREE from 'three';
import { getFile } from './core.js';
async function read() {
  if (typeof DecompressionStream === 'undefined') return null;
  let t; const late = new Promise((_, no) => { t = setTimeout(() => no(new Error('too slow')), 30000); });
  try {
    const z = await Promise.race([getFile('world.bin', 10000), late]);
    const b = await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), n = new Uint32Array(b, 0, 1)[0], h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), o = 4 + n;
    const at = (T, [p, l]) => new T(b, o + p, l);
    const undelta = (a, w) => { for (let i = 1; i < a.length; i++) a[i] += i % w ? a[i - 1] : a[i - w]; return a; };
    const q = undelta(at(Uint16Array, h.H), h.nx), wear = undelta(at(Uint8Array, h.wear), h.nx), H = new Float32Array(q.length), W = new Float32Array(q.length); for (let i = 0; i < q.length; i++) { H[i] = h.lo + q[i] * h.st; W[i] = wear[i] / 255; }
    const sum = (a, w) => { for (let i = w; i < a.length; i++) a[i] += a[i - w]; return a; };
    const geo = m => {
      const N = m.n, P = sum(at(Uint16Array, m.p), 3), C = sum(at(Uint8Array, m.c), 3), pos = new Float32Array(N * 3), col = new Float32Array(N * 3), wt = sum(at(Uint8Array, m.w), 4), sw = new Float32Array(N * 4); for (let i = 0; i < N * 3; i++) { pos[i] = m.lo[i % 3] + P[i] * m.st[i % 3]; col[i] = (C[i] / 255) ** 2; }
      for (let i = 0; i < N * 4; i += 4) { const s = wt[i] + wt[i + 1] + wt[i + 2] + wt[i + 3] || 1; for (let k = 0; k < 4; k++) sw[i + k] = wt[i + k] / s; }
      const g = new THREE.BufferGeometry(), A = (k, a, s, z) => g.setAttribute(k, new THREE.BufferAttribute(a, s, z)); A('position', pos, 3); A('normal', sum(at(Int8Array, m.nr), 4), 4, true); A('color', col, 3); A('aM', new Float32Array(at(Uint8Array, m.m)), 1); A('skinIndex', at(Uint8Array, m.b), 4); A('skinWeight', sw, 4);
      g.setIndex(new THREE.BufferAttribute(sum(at(Uint16Array, m.i), 3), 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(...m.s), m.s[3]); return g;
    };
    const bodies = {}; for (const k in h.bodies) bodies[k] = h.bodies[k].map(geo); return { H, wear: W, bodies };
  } catch (e) { console.info('world.bin not used:', e.message); return null; } finally { clearTimeout(t); }
}
export const baked = read();
