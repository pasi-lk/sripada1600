// Every surface texture is generated here, so nothing is downloaded or copied.
import * as THREE from 'three';
import { rng, noise, fbm, clamp, lerp, smooth, hash2 } from './core.js';
let N = 512;
function field() { return { c: new Float32Array(N * N * 3), h: new Float32Array(N * N) }; }
function finish(f, str, aniso, rep = true) {
  const a = new Uint8Array(N * N * 4), b = new Uint8Array(N * N * 4), W = i => (i + N) % N;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, h = f.h[i];
    const dx = (f.h[y * N + W(x + 1)] - f.h[y * N + W(x - 1)]) * str, dy = (f.h[W(y + 1) * N + x] - f.h[W(y - 1) * N + x]) * str;
    const l = 1 / Math.hypot(dx, dy, 1), ao = clamp(.55 + h * .6, .3, 1);
    for (let k = 0; k < 3; k++) a[i * 4 + k] = clamp(f.c[i * 3 + k] * ao) * 255;
    a[i * 4 + 3] = 255; b[i * 4] = (-dx * l * .5 + .5) * 255; b[i * 4 + 1] = (-dy * l * .5 + .5) * 255; b[i * 4 + 2] = clamp(h) * 255; b[i * 4 + 3] = 255;
  }
  const mk = (d, srgb) => { const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  return { map: mk(a, true), nrm: mk(b, false) };
}
function splat(f, cx, cy, len, wid, ang, col, z, curl) { // one leaf / blade, wrapped at the edges
  const c = Math.cos(ang), s = Math.sin(ang), R = Math.ceil(len);
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
    const u = (x * c + y * s) / len, v = (-x * s + y * c) / wid; if (Math.abs(u) > 1) continue;
    const w = Math.pow(1 - u * u, .7) * (1 - u * .25); if (Math.abs(v) > w) continue;
    const i = ((Math.floor(cy + y) + N * 4) % N) * N + ((Math.floor(cx + x) + N * 4) % N);
    const vein = Math.abs(v) < .1 ? .8 : 1, sh = .8 + .2 * (1 - Math.abs(v / w)) + v * curl;
    for (let k = 0; k < 3; k++) f.c[i * 3 + k] = col[k] * vein * sh;
    f.h[i] = z + .12 * (1 - Math.abs(v / w)) + v * curl * .2;
  }
}
const each = (f, fn) => { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, r = fn(x / N, y / N); f.c[i * 3] = r[0]; f.c[i * 3 + 1] = r[1]; f.c[i * 3 + 2] = r[2]; f.h[i] = r[3]; } };
const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
function worley(x, y, p, s) { let a = 9, b = 9; const ix = Math.floor(x), iy = Math.floor(y); for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const cx = ((ix + i) % p + p) % p, cy = ((iy + j) % p + p) % p; const d = Math.hypot(ix + i + hash2(cx, cy, s) - x, iy + j + hash2(cx, cy, s + 1) - y); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return [a, b]; }

export function makeTextures(q, aniso) {
  N = q.texN; const T = {}, S = N / 512, r = rng(7); let f;
  f = field(); // leaf litter
  each(f, (x, y) => { const n = fbm(x * 8, y * 8, 5, 8, 3); return [.2 * n + .08, .14 * n + .055, .09 * n + .03, n * .3]; });
  const LC = [[.42, .25, .12], [.5, .33, .17], [.34, .2, .11], [.27, .17, .1], [.46, .38, .2], [.3, .3, .14], [.56, .42, .27], [.38, .17, .09]];
  for (let i = 0; i < 1500; i++) { const c = LC[r() * LC.length | 0], b = .55 + r() * .6; splat(f, r() * N, r() * N, (9 + r() * 15) * S, (3.5 + r() * 5) * S, r() * 6.3, c.map(v => v * b), .25 + i / 1500 * .5, (r() - .5) * .5); }
  T.litter = finish(f, 5, aniso);
  f = field(); // trodden earth
  each(f, (x, y) => { const n = fbm(x * 6, y * 6, 6, 6, 11), m = fbm(x * 32, y * 32, 3, 32, 5), [a] = worley(x * 22, y * 22, 22, 4), peb = smooth(.3, .12, a) * (hash2(x * 22 | 0, y * 22 | 0, 9) > .55 ? 1 : 0); const c = mixc([.25, .155, .09], [.43, .29, .18], n * .7 + m * .3); return [...mixc(c, [.42, .39, .34], peb * .7), n * .5 + m * .22 + peb * .35]; });
  for (let i = 0; i < 90; i++) splat(f, r() * N, r() * N, (6 + r() * 11) * S, (2.5 + r() * 4) * S, r() * 6.3, LC[r() * LC.length | 0].map(v => v * .8), .7, .1);
  T.soil = finish(f, 5, aniso);
  f = field(); // gneiss rock with lichen and moss stain
  each(f, (x, y) => { const n = fbm(x * 5 + fbm(x * 4, y * 4, 3, 4, 77) * 1.4, y * 5, 6, 0, 21), n2 = fbm(x * 24, y * 24, 4, 24, 8), [a, b] = worley(x * 5 + n2 * .22, y * 5 + n2 * .22, 5, 31), crack = smooth(.0, .055, b - a); const edge = smooth(0, .06, Math.min(x, y, 1 - x, 1 - y)); const lich = smooth(.6, .7, fbm(x * 9, y * 9, 4, 9, 51)); let c = mixc([.2, .195, .185], [.5, .48, .44], .35 * n + .5 * n2 + .1); c = mixc(c, [.56, .58, .5], lich * .5); c = mixc([.09, .085, .075], c, lerp(1, crack, .8)); return [...c, (n * edge + .5 * (1 - edge)) * .45 + n2 * .35 + crack * .25]; });
  T.rock = finish(f, 7, aniso);
  f = field(); // short grass and moss
  each(f, (x, y) => { const n = fbm(x * 8, y * 8, 5, 8, 61); return [.10 + .08 * n, .13 + .1 * n, .04 + .03 * n, n * .3]; });
  for (let i = 0; i < 9000; i++) { const b = .5 + r() * .7, y = r(); splat(f, r() * N, r() * N, (4 + r() * 8) * S, .9 * S + .4, -1.57 + (r() - .5) * 2.2, [lerp(.2, .42, y * y) * b, lerp(.33, .4, y) * b, .11 * b], .2 + i / 9000 * .6, 0); }
  T.grass = finish(f, 4, aniso);
  f = field(); // bark
  each(f, (x, y) => { const w = fbm(x * 6, y * 3, 4, 0, 3) * .5, e = smooth(0, .08, Math.min(x, 1 - x, y, 1 - y)); const rd = Math.abs(fbm(x * 22 + w * 2 * e, y * 4, 4, 0, 90) - .5) * 2, n = fbm(x * 30, y * 30, 3, 30, 14); const h = clamp(rd * 1.5) * e + .4 * (1 - e); let c = mixc([.13, .1, .075], [.43, .37, .3], h * .75 + n * .3); const mo = smooth(.56, .72, fbm(x * 5, y * 5, 5, 5, 17)); c = mixc(c, [.2, .25, .1], mo * .7); c = mixc(c, [.55, .56, .5], smooth(.68, .74, fbm(x * 7, y * 7, 4, 7, 44)) * .6); return [...c, h * .8 + n * .2]; });
  T.bark = finish(f, 6, aniso);
  f = field(); // thatch
  each(f, () => [.17, .125, .07, .1]);
  for (let i = 0; i < 5200; i++) { const b = .45 + r() * .75, g = r(); splat(f, r() * N, r() * N, (18 + r() * 34) * S, (1.1 + r()) * S + .3, 1.57 + (r() - .5) * .24, [lerp(.5, .42, g) * b, lerp(.4, .37, g) * b, lerp(.23, .27, g) * b], .15 + (i / 5200) * .7, 0); }
  T.thatch = finish(f, 5, aniso);
  const NN = 256, d = new Uint8Array(NN * NN * 4); // tiling noise
  for (let y = 0; y < NN; y++) for (let x = 0; x < NN; x++) { const i = (y * NN + x) * 4, u = x / NN, v = y / NN; d[i] = fbm(u * 4, v * 4, 6, 4, 100) * 255; d[i + 1] = fbm(u * 8, v * 8, 5, 8, 200) * 255; d[i + 2] = fbm(u * 16, v * 16, 4, 16, 300) * 255; d[i + 3] = noise(u * 64, v * 64, 64, 400) * 255; }
  const t = new THREE.DataTexture(d, NN, NN); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; T.noise = t;
  T.leaf = leafAtlas(q.leafN, aniso);
  return T;
}

// 4x4 atlas of foliage drawn with canvas paths.
export const CELL = { broad: 0, small: 1, cloud: 2, fern: 3, palm: 4, banana: 5, grass: 6, shrub: 7, moss: 8, paddy: 9, rhodo: 10, fringe: 11, vine: 12, dry: 13 };
function leafAtlas(size, aniso) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size; const g = cv.getContext('2d', { willReadFrequently: true }), S = size / 4, r = rng(99);
  const leaf = (x, y, a, L, W, h, s, l) => {
    g.save(); g.translate(x, y); g.rotate(a); const gr = g.createLinearGradient(0, -W, 0, W); gr.addColorStop(0, `hsl(${h},${s}%,${l * 1.25}%)`); gr.addColorStop(.49, `hsl(${h},${s}%,${l}%)`); gr.addColorStop(.52, `hsl(${h - 4},${s}%,${l * .72}%)`); gr.addColorStop(1, `hsl(${h},${s}%,${l * .95}%)`);
    g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(L * .25, -W, L * .7, -W * .9, L, 0); g.bezierCurveTo(L * .7, W * .9, L * .25, W, 0, 0); g.fill();
    g.strokeStyle = `hsla(${h + 6},${s * .8}%,${l * 1.5}%,.75)`; g.lineWidth = Math.max(.6, W * .07); g.beginPath(); g.moveTo(0, 0); g.lineTo(L * .96, 0); g.stroke();
    if (W > S * .02) { g.lineWidth *= .45; for (let i = 1; i < 7; i++) { g.beginPath(); g.moveTo(L * i / 8, 0); g.lineTo(L * (i / 8 + .09), -W * .6 * Math.sin(i / 8 * 3.1)); g.moveTo(L * i / 8, 0); g.lineTo(L * (i / 8 + .09), W * .6 * Math.sin(i / 8 * 3.1)); g.stroke(); } }
    g.restore();
  };
  const cell = (i, fn) => { g.save(); g.beginPath(); g.rect((i % 4) * S + 2, (i >> 2) * S + 2, S - 4, S - 4); g.clip(); g.translate((i % 4) * S, (i >> 2) * S); fn(); g.restore(); };
  const stem = (x0, y0, x1, y1, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2 + (r() - .5) * S * .08, (y0 + y1) / 2, x1, y1); g.stroke(); };
  const sprig = (n, L, W, h, s, l, vary) => { // branch rising from bottom centre, with twigs and leaves
    for (let b = 0; b < 9; b++) { const a = -1.57 + (b / 8 - .5) * 2.5, len = S * (.38 + r() * .1) * (1 - Math.abs(b / 8 - .5) * .35); stem(S * .5, S * .93, S * .5 + Math.cos(a) * len * 1.05, S * .6 + Math.sin(a) * len, S * .008, '#3d3320'); }
    for (let k = 0; k < n; k++) { const a = -1.57 + (r() - .5) * 3, d = Math.sqrt(r()) * S * .37, x = S * .5 + Math.cos(a) * d * 1.05, y = S * .57 + Math.sin(a) * d * .95 + (r() - .5) * S * .1; const lit = lerp(.55, 1.15, k / n) * (.85 + r() * .3); leaf(x, y, a + (r() - .5) * 1.7, S * L * (.7 + r() * .5), S * W * (.8 + r() * .4), h + (r() - .5) * vary, s, l * lit); }
  };
  cell(0, () => sprig(130, .15, .034, 92, 42, 25, 22)); cell(1, () => sprig(260, .085, .021, 84, 40, 25, 22)); cell(2, () => sprig(330, .06, .02, 78, 33, 24, 34));
  cell(3, () => { stem(S * .5, S, S * .5, S * .04, S * .012, '#4a4a22'); for (let i = 0; i < 24; i++) for (const s of [-1, 1]) { const y = S * (.95 - i * .038), L = S * .44 * Math.sin(Math.PI * Math.pow((i + 3) / 28, .75)); const a = s > 0 ? -.35 : Math.PI + .35; for (let k = 0; k < 13; k++) { const px = S * .5 + Math.cos(a) * L * k / 13, py = y + Math.sin(a) * L * k / 13, l2 = S * .036 * (1 - k / 14); for (const q of [-1, 1]) leaf(px, py, a + q * 1.15, l2, l2 * .3, 94, 48, 24 + r() * 9); } } });
  cell(4, () => { stem(S * .5, S, S * .5, S * .02, S * .014, '#7a7a3a'); for (let i = 0; i < 46; i++) for (const s of [-1, 1]) { const y = S * (.97 - i * .0205), L = S * .47 * Math.sin(Math.PI * Math.pow((i + 5) / 54, .7)); leaf(S * .5, y, s > 0 ? -.5 : Math.PI + .5, L, S * .0105, 82, 40, 24 + r() * 12); } });
  cell(5, () => { leaf(S * .5, S * .99, -1.57, S * .97, S * .2, 86, 48, 30); g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 9; i++) { const s = r() < .5 ? -1 : 1, y = S * (.15 + r() * .7); g.beginPath(); g.moveTo(S * .5 + s * S * .03, y); g.lineTo(S * .5 + s * S * .3, y - S * .07); g.lineTo(S * .5 + s * S * .3, y - S * .045); g.fill(); } g.globalCompositeOperation = 'source-over'; });
  const blades = (n, h, s, l, sp, w) => { for (let i = 0; i < n; i++) { const x = S * (.5 + (r() - .5) * sp), t = (r() - .5) * S * .5, H = S * (.45 + r() * .5); const li = l * (.55 + .75 * i / n); const gr = g.createLinearGradient(0, S, 0, S - H); gr.addColorStop(0, `hsl(${h},${s}%,${li * .4}%)`); gr.addColorStop(1, `hsl(${h - r() * 24},${s}%,${li * 1.2}%)`); g.fillStyle = gr; g.beginPath(); g.moveTo(x - S * w, S); g.quadraticCurveTo(x, S - H * .6, x + t, S - H); g.quadraticCurveTo(x + S * w, S - H * .55, x + S * w, S); g.fill(); } };
  cell(6, () => blades(70, 84, 42, 28, .7, .011)); cell(9, () => { blades(90, 72, 55, 36, .8, .007); });
  cell(7, () => { for (let k = 0; k < 30; k++) { const a = -1.57 + (r() - .5) * 2.8, d = S * (.08 + r() * .22); stem(S * .5, S * .97, S * .5 + Math.cos(a) * d, S * .72 + Math.sin(a) * d, S * .007, '#46502a'); leaf(S * .5 + Math.cos(a) * d, S * .72 + Math.sin(a) * d, a + (r() - .5) * .8, S * (.2 + r() * .1), S * (.05 + r() * .02), 98 + r() * 14, 44, 17 + k * .5); } });
  cell(8, () => { for (let i = 0; i < 240; i++) { const x = r() * S, L = S * (.25 + r() * .7) * (1 - Math.abs(x / S - .5)); g.strokeStyle = `hsl(${72 + r() * 20},${22 + r() * 12}%,${24 + r() * 20}%)`; g.lineWidth = S * .005; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + (r() - .5) * S * .1, L * .4, x + (r() - .5) * S * .12, L * .7, x + (r() - .5) * S * .06, L); g.stroke(); } });
  cell(10, () => { sprig(150, .1, .026, 88, 34, 21, 16); for (let i = 0; i < 9; i++) { const x = S * (.2 + r() * .6), y = S * (.2 + r() * .45); for (let k = 0; k < 14; k++) { const a = r() * 6.3; leaf(x, y, a, S * .062, S * .019, 352, 72, 34 + r() * 14); } } });
  cell(11, () => { for (let i = 0; i < 420; i++) { const x = r() * S, L = S * (.4 + r() * .58), b = 22 + r() * 26; g.strokeStyle = `hsl(${36 + r() * 8},${30 + r() * 14}%,${b}%)`; g.lineWidth = S * .007; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (r() - .5) * S * .06, L); g.stroke(); } });
  cell(12, () => { for (let q = 0; q < 3; q++) { const x = S * (.25 + q * .25); stem(x, 0, x + (r() - .5) * S * .1, S * .98, S * .01, '#3f3a22'); for (let i = 0; i < 46; i++) leaf(x + (r() - .5) * S * .05, r() * S * .96, r() * 6.3, S * .085, S * .028, 95, 40, 18 + r() * 14); } });
  cell(13, () => sprig(90, .1, .026, 34, 42, 30, 20));
  const im = g.getImageData(0, 0, size, size).data, out = new Uint8Array(size * size * 4), avg = [[62, 78, 30], [60, 74, 30], [66, 74, 34], [48, 74, 24], [66, 82, 32], [70, 96, 36], [60, 74, 28], [40, 70, 26], [92, 96, 62], [92, 112, 36], [80, 66, 32], [98, 78, 46], [50, 68, 28], [90, 62, 34], [60, 70, 30], [60, 70, 30]];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const i = (y * size + x) * 4, o = ((size - 1 - y) * size + x) * 4, a = im[i + 3] / 255, m = avg[(y / S | 0) * 4 + (x / S | 0)]; for (let k = 0; k < 3; k++) out[o + k] = im[i + k] * a + m[k] * (1 - a); out[o + 3] = im[i + 3]; }
  const t = new THREE.DataTexture(out, size, size); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; return t;
}
export const cellUV = c => [(c % 4) / 4 + .003, 1 - ((c >> 2) + 1) / 4 + .003, .244]; // u0, v0, size
