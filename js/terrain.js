// The compressed journey: path, landmarks, mountain shape, streams and terrain meshes.
import * as THREE from 'three';
import { G, M, V3, clamp, lerp, smooth, fbm, noise, hash2 } from './core.js';
export const PEAK = { x: 10, z: -968 };
export const X0 = -260, Z0 = 130, STEP = 2, NX = 261, NZ = 636; // z runs from 130 down to -1140

const ctrl = [[0, 78], [2, 45], [-4, 12], [4, -25], [-9, -60], [-30, -95], [-20, -135], [15, -165], [32, -205], [10, -245], [-20, -275], [-36, -315], [-25, -352], [-5, -388], [25, -415], [42, -452], [27, -497], [-9, -518], [-40, -550], [-34, -592], [-5, -622], [30, -647], [44, -688], [20, -716], [-15, -737], [-41, -767], [-32, -800], [-12, -826]];
for (let i = 0; i <= 26; i++) { const t = i / 26, r = lerp(130, 13, t), a = Math.PI / 2 + Math.sin(t * 1.9 * Math.PI * 2 + 2.6) * .62 * (1 - t * .3) * smooth(1.02, .86, t); ctrl.push([PEAK.x + Math.cos(a) * r, PEAK.z + Math.sin(a) * r]); }
ctrl.push([PEAK.x, PEAK.z + 5]);
const curve = new THREE.CatmullRomCurve3(ctrl.map(p => new V3(p[0], 0, p[1])), false, 'centripetal');
export const PL = Math.floor(curve.getLength());
export const path = curve.getSpacedPoints(PL).map(p => ({ x: p.x, z: p.z, y: 0 })); // one sample per metre
const pgrid = new Map(), PG = 10;
path.forEach((p, i) => { const k = Math.floor(p.x / PG) + ',' + Math.floor(p.z / PG); (pgrid.get(k) || pgrid.set(k, []).get(k)).push(i); });
export function nearest(x, z, R = 5) { // {d, i} distance to the path and index along it
  const cx = Math.floor(x / PG), cz = Math.floor(z / PG); let b = 1e9, bi = -1;
  for (let r = 0; r <= R; r++) { for (let a = -r; a <= r; a++) for (let c = -r; c <= r; c++) { if (Math.max(Math.abs(a), Math.abs(c)) !== r) continue; const l = pgrid.get((cx + a) + ',' + (cz + c)); if (l) for (const i of l) { const q = path[i], d = (q.x - x) ** 2 + (q.z - z) ** 2; if (d < b) { b = d; bi = i; } } } if (bi >= 0 && r * PG > Math.sqrt(b)) break; }
  return { d: bi < 0 ? R * PG : Math.sqrt(b), i: bi };
}
export const at = (x, z) => nearest(x, z).i;

const knots = [[-200, 1], [80, 0], [140, 6], [240, 14], [330, 17], [352, 14], [380, 19], [430, 27], [500, 38], [550, 52], [590, 58], [640, 72], [690, 104], [740, 121], [800, 132], [975, 132], [1050, 80], [1150, 10], [1400, 0]];
function ramp(s) { for (let i = 1; i < knots.length; i++) if (s < knots[i][0]) { const a = knots[i - 1], b = knots[i]; return lerp(a[1], b[1], smooth(a[0], b[0], s) * .6 + .4 * (s - a[0]) / (b[0] - a[0])); } return 0; }
function base(x, z) {
  const s = -z, ax = Math.abs(x); let h = ramp(s);
  const n = fbm(x * .012 + 9, z * .012 + 40, 4), n2 = fbm(x * .05, z * .05 + 7, 4);
  const low = smooth(720, 560, s), vill = smooth(-20, 70, s);
  h += low * smooth(45, 190, ax) * (24 + 60 * n) * lerp(.35, 1, vill);             // valley sides
  h -= (1 - low) * smooth(28, 150, ax) * (60 + 40 * n);                               // open drops high up
  h += (n2 - .5) * 9 * smooth(6, 30, ax + 10) * lerp(.15, 1, vill);
  const gx = x + 78, gz = z + 512; h -= 48 * Math.exp(-(gx * gx + gz * gz) / 1150);    // Nilihela gorge
  const TR = ter => { for (const [tx, tz, ty, r0, r1] of [[-36, -808, 134, 9, 24], [48, -460, 32, 5, 11]]) { const d = Math.hypot(x - tx, z - tz); if (d < r1) ter = lerp(ter, ty, smooth(r1, r0, d)); } return ter; };
  const r = Math.hypot(x - PEAK.x, z - PEAK.z), ang = Math.atan2(z - PEAK.z, x - PEAK.x);
  // broad green cone after aerial photographs: straight 45-50 degree flanks, rounded shoulders, a narrow top
  const rg = Math.abs(noise(Math.cos(ang) * 2.6 + 20, Math.sin(ang) * 2.6 + 20 + r * .004) - .5) * 2, rr = r * (1 + (.2 * (rg - .45) + .12 * (noise(Math.cos(ang) * 8 + 50, Math.sin(ang) * 8 + 50 + r * .02) - .5)) * smooth(16, 70, r));
  const x1 = Math.max(rr - 7, 0) / 158, k = 1 - Math.pow(x1, 1.1), cone = 176 * (k > .12 ? k : .12 * Math.exp((k - .12) / .12));
  h += cone; if (r < 170 && r > 15) { h += (fbm(x * .07, z * .07, 4) - .5) * 11 * smooth(15, 40, r) * smooth(170, 120, r); const st = (h * .055 + noise(x * .03, z * .03) * 1.6) % 1; h += smooth(.55, .95, st) * 3.2 * smooth(.45, .62, noise(x * .035 + 60, z * .035 + 9)) * smooth(24, 45, r); } // ledges
  return TR(h);
}
// Streams carve the ground. pts: [x, z, bedDrop]; the water line follows the carved bed.
export const streams = [
  { id: 'dola', w: 2.6, deep: .45, pts: [[-130, -40], [-80, -52], [-45, -66], [-22, -64], [-9, -62], [6, -66], [30, -58], [70, -44], [130, -20]] },
  { id: 'river', w: 9.5, deep: 1.7, pts: [[150, -392], [100, -386], [68, -380], [48, -374], [20, -364], [0, -356], [-25, -354], [-55, -348], [-90, -340], [-150, -330]] },
  { id: 'seetha', w: 4, deep: .6, pts: [[40, -560], [14, -568], [-8, -577], [-24, -588], [-34, -593], [-46, -597], [-70, -606], [-110, -618]] },
];
const seg = (s, x, z) => { let b = 1e9, bt = 0; for (let i = 0; i < s.line.length - 1; i++) { const a = s.line[i], c = s.line[i + 1], dx = c.x - a.x, dz = c.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)), d = Math.hypot(a.x + dx * t - x, a.z + dz * t - z); if (d < b) { b = d; bt = i + t; } } return { d: b, t: bt }; };
const H = new Float32Array(NX * NZ), wear = new Float32Array(NX * NZ);
export const sAt = (s, t) => { const i = Math.min(Math.floor(t), s.line.length - 2), f = t - i, a = s.line[i], b = s.line[i + 1]; return { y: lerp(a.y, b.y, f), x: lerp(a.x, b.x, f), z: lerp(a.z, b.z, f), dx: b.x - a.x, dz: b.z - a.z, slope: (a.y - b.y) / 2 }; };

export const grid = { H, wear };
export function buildHeights(baked) {
  // path profile: smoothed base height, never dropping sharply
  const raw = path.map(p => base(p.x, p.z)); let a = raw.slice();
  for (let k = 0; k < 3; k++) { const o = a.slice(); for (let i = 0; i <= PL; i++) { let s = 0, n = 0; for (let j = -7; j <= 7; j++) { const q = clamp(i + j, 0, PL); s += o[q]; n++; } a[i] = s / n; } }
  path.forEach((p, i) => p.y = a[i]);
  for (const s of streams) {
    const c = new THREE.CatmullRomCurve3(s.pts.map(p => new V3(p[0], 0, p[1]))), n = Math.floor(c.getLength() / 2);
    s.line = c.getSpacedPoints(n).map(p => ({ x: p.x, z: p.z, y: 0 }));
    const b = s.line.map(p => { const q = nearest(p.x, p.z, 2); return lerp(base(p.x, p.z), q.i >= 0 ? path[q.i].y : 0, q.i < 0 ? 0 : smooth(18, 4, q.d)) - .55; });
    // force the water downhill along its course, flat near the crossing
    let ci = 0, cd = 1e9; s.line.forEach((p, i) => { const q = nearest(p.x, p.z, 1); if (q.d < cd) { cd = q.d; ci = i; } }); s.cross = ci;
    const yc = b[ci] - (s.id === 'river' ? .5 : 0); const flat = s.id === 'river' ? 17 : 4;
    for (let i = ci; i < b.length; i++) b[i] = i < ci + flat ? yc - (i - ci) * .012 : Math.min(b[i], b[i - 1] - .02);
    for (let i = ci - 1; i >= 0; i--) b[i] = i > ci - flat ? yc + (ci - i) * .012 : Math.max(b[i], b[i + 1] + .02);
    if (s.id === 'river') for (let i = 0; i < ci - 21; i++) b[i] += 8.5;                 // waterfall upstream
    s.line.forEach((p, i) => p.y = b[i]);
  }
  if (baked) { H.set(baked.H); wear.set(baked.wear); return; }
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const x = X0 + i * STEP, z = Z0 - j * STEP; let h = base(x, z); const q = nearest(x, z, 3), k = j * NX + i;
    if (q.i >= 0) {
      const p = path[q.i], hi = p.y, up = smooth(150, 260, hi); const w = smooth(lerp(13, 7, up), 2.2, q.d);
      h = lerp(h, hi - .06 * smooth(2, 0, q.d), w); wear[k] = smooth(2.6, .5, q.d + (noise(x * .7, z * .7) - .5) * 1.3);
    }
    const v = smooth(46, 12, Math.hypot(x, (z - 42) * .8)); h = lerp(h, path[36].y + .1, v * .92);
    const rp = Math.hypot(x - PEAK.x, z - PEAK.z); if (rp < 14) h = lerp(h, path[PL].y, smooth(14, 9.5, rp));
    for (const s of streams) { const e = seg(s, x, z); if (e.d < s.w * 3.2) { const w = sAt(s, e.t), wob = 1 + (noise(x * .3, z * .3) - .5) * .5, half = s.w * .5 * wob; const bed = w.y - s.deep * (1 - Math.pow(clamp(e.d / half), 2.2)); const bank = w.y + .28 + (e.d - half) * .45; const t = e.d < half ? bed : lerp(bank, h, smooth(half, s.w * 2.2, e.d)); h = e.d < half ? bed : (h < bank && e.d < half * 1.6 ? Math.max(h, w.y + .1) : t); if (e.d < half * 1.3) wear[k] = Math.max(wear[k] * .3, .0); } }
    H[k] = h;
  }
}
export function height(x, z) {
  const fx = clamp((x - X0) / STEP, 0, NX - 1.001), fz = clamp((Z0 - z) / STEP, 0, NZ - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * NX + i;
  // same diagonal as the mesh
  const a = H[k], b = H[k + 1], c = H[k + NX], d = H[k + NX + 1];
  return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
}
export function normalAt(x, z, o = new V3(), e = 1.2) { return o.set(height(x - e, z) - height(x + e, z), 2 * e, height(x, z - e) - height(x, z + e)).normalize(); }
export function waterAt(x, z) { for (const s of streams) { if (x < -152 || x > 152) return null; const e = seg(s, x, z); if (e.d < s.w * .75) { const w = sAt(s, e.t), l = Math.hypot(w.dx, w.dz) || 1; return { y: w.y, fx: w.dx / l, fz: w.dz / l, s, d: e.d, t: e.t }; } } return null; }
export function streamDist(x, z) { let b = 1e9; for (const s of streams) { const e = seg(s, x, z).d - s.w * .5; if (e < b) b = e; } return b; }

export function terrainMeshes(T, scene) {
  const grp = new THREE.Group(); scene.add(grp);
  const tex = { tL: T.litter.map, tS: T.soil.map, tR: T.rock.map, tG: T.grass.map, nL: T.litter.nrm, nS: T.soil.nrm, nR: T.rock.nrm, nG: T.grass.nrm }, un = {}; for (const k in tex) un[k] = { value: tex[k] };
  const mat = M({ roughness: 1 }, { key: 'terrain', uniforms: un,
    vPars: 'attribute vec2 aS; varying vec2 vS; varying vec3 vN2; varying vec3 vP2;', v: 'vS = aS; vN2 = normal; vP2 = position;',
    fPars: `varying vec2 vS; varying vec3 vN2; varying vec3 vP2; uniform sampler2D tL,tS,tR,tG,nL,nS,nR,nG; vec3 gN; float gR;
      vec4 two(sampler2D t, vec2 p, float m){ ${T.low ? 'return texture2D(t,p);' : 'return mix(texture2D(t,p), texture2D(t,p.yx*.37+.31), m);'} }`,
    f: `{ vec2 p = vP2.xz; vec3 N = normalize(vN2); vec4 nz = texture2D(uNoise, p*.012), nf = texture2D(uNoise, p*.11);
      float mx = smoothstep(.35,.65,nz.g);
      vec3 aw = pow(abs(N), vec3(4.)); aw /= aw.x+aw.y+aw.z; float rs = .16;
      vec3 rk = texture2D(tR,vP2.zy*rs).rgb*aw.x + two(tR,p*rs,mx*.5).rgb*aw.y + texture2D(tR,vP2.xy*rs).rgb*aw.z;
      vec3 rn = ${T.low ? 'texture2D(nR,aw.y>.5?p*rs:aw.x>aw.z?vP2.zy*rs:vP2.xy*rs).xyz' : 'texture2D(nR,vP2.zy*rs).xyz*aw.x + texture2D(nR,p*rs).xyz*aw.y + texture2D(nR,vP2.xy*rs).xyz*aw.z'};
      vec3 li = two(tL,p*.42,mx*.6).rgb, ln = texture2D(nL,p*.42).xyz; vec3 so = two(tS,p*.3,mx*.5).rgb, sn = texture2D(nS,p*.3).xyz; vec3 gr = two(tG,p*.4,mx*.5).rgb, gn = texture2D(nG,p*.4).xyz;
      float hiR=smoothstep(110.,190.,vP2.y); float pt=texture2D(uNoise,vec2((vP2.x+vP2.z*.6)*.009,vP2.y*.017)).r*.62+texture2D(uNoise,vP2.xz*.021).g*.38; float bare=hiR*smoothstep(.535,.60,pt)*smoothstep(.90,.74,N.y); float wR = max(bare, smoothstep(mix(.80,.50,hiR),mix(.62,.26,hiR),N.y + (nf.r-.5)*.25 + (rn.z-.5)*.12)), wS = smoothstep(.25,.75,vS.x + (nf.g-.5)*.5 + (sn.z-ln.z)*.3), wG = smoothstep(.35,.7,vS.y + (nz.r-.5)*.5 + (nf.b-.5)*.35 + (gn.z-ln.z)*.3);
      vec3 c = mix(li, gr, wG); vec3 n = mix(ln, gn, wG); c = mix(c, so*mix(vec3(1.),vec3(1.5,1.4,1.2),hiR), wS); n = mix(n, sn, wS);
      vec3 rm = mix(rk, gr*.75, smoothstep(.5,.75,nf.r+N.y*.18)*.7*smoothstep(.2,.7,N.y)); rm *= .5+1.4*texture2D(tR,vP2.xz*.021+vP2.y*.013).g; rm = mix(rm, rm*vec3(1.35,.86,.55), hiR*smoothstep(.4,.7,nz.b)*.8); c = mix(c, rm, wR); c = mix(c, c*vec3(1.0,1.5,.55)+vec3(.012,.03,.0), hiR*wG*(1.-wR)*(1.-wS)*.75); n = mix(n, rn, wR);
      c *= .72 + nz.b*.62; c = mix(c, c*vec3(.8,.95,.6), smoothstep(.45,.7,nz.r)*(1.-wS)*.5);
      float pud = uWet*smoothstep(.5,.62,nz.b*.55+nf.r*.5+wS*.12-n.z*.25)*smoothstep(.93,.985,N.y);
      float bank = smoothstep(.9,.2,vS.x < 0. ? 1. : 1.);
      gR = mix(.96, .38, uWet*(.55+.3*wS)); gR = mix(gR,.03,pud); c *= mix(1.,.55,uWet*(1.-wR*.35)); c = mix(c, vec3(.05,.042,.03), pud*.65);
      vec2 tn = (n.xy-.5)*2.*(1.-pud)*1.25; vec3 wn = normalize(N + vec3(tn.x, 0., -tn.y)*smoothstep(90.,20.,vFogDepth)); gN = normalize((viewMatrix*vec4(wn,0.)).xyz);
      float far = smoothstep(120.,420.,vFogDepth); vec3 canopy = mix(vec3(.045,.075,.022), vec3(.10,.14,.045), nf.r*.6+nz.g*.4); canopy = mix(canopy, mix(vec3(.05,.10,.016),vec3(.13,.21,.04),nf.r*.6+nz.g*.4), hiR); c = mix(c, canopy, far*(1.-wR)*(1.-wS*.9));
      diffuseColor.rgb = c; }`,
    fRough: 'roughnessFactor = gR;', fNormal: 'normal = gN;' });
  const CS = 30; // chunk of 30 cells
  for (let cz = 0; cz < NZ - 1; cz += CS) for (let cx = 0; cx < NX - 1; cx += CS) {
    const w = Math.min(CS, NX - 1 - cx), h = Math.min(CS, NZ - 1 - cz), n = (w + 1) * (h + 1), P = new Float32Array(n * 3), N = new Float32Array(n * 3), S = new Float32Array(n * 2), I = new Uint16Array(w * h * 6), v = new V3(); let q = 0;
    for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++, q++) { const gi = cx + i, gj = cz + j, x = X0 + gi * STEP, z = Z0 - gj * STEP, y = H[gj * NX + gi]; P.set([x, y, z], q * 3); normalAt(x, z, v, 2); N.set([v.x, v.y, v.z], q * 3); const vg = smooth(75, 30, Math.hypot(x, z - 42)), hi = smooth(150, 230, y); S.set([wear[gj * NX + gi], Math.max(vg * .95, hi * .62, .22)], q * 2); }
    q = 0; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = j * (w + 1) + i, b = a + 1, c = a + w + 1, d = c + 1; I.set([a, b, c, b, d, c], q); q += 6; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('aS', new THREE.BufferAttribute(S, 2)); g.setIndex(new THREE.BufferAttribute(I, 1));
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = !T.low; grp.add(m);
  }
  // distant mountains
  const R = 88, g = new THREE.PlaneGeometry(9000, 9000, T.low ? 150 : 230, T.low ? 150 : 230); g.rotateX(-Math.PI / 2); const pa = g.attributes.position;
  for (let i = 0; i < pa.count; i++) { let x = pa.getX(i), z = pa.getZ(i) - 480; pa.setZ(i, z); pa.setY(i, farH(x, z)); }
  g.computeVertexNormals();
  const fm = M({ roughness: 1 }, { key: 'far', vPars: 'varying vec3 vP2; varying vec3 vN2;', v: 'vP2=position; vN2=normal;', fPars: 'varying vec3 vP2; varying vec3 vN2;', f: `{ vec4 a=texture2D(uNoise,vP2.xz*.0011), b=texture2D(uNoise,vP2.xz*.013); vec3 c=mix(vec3(.035,.065,.022),vec3(.10,.135,.05),a.g*.5+b.r*.5); c*=.6+b.b*.7; c=mix(c,vec3(.2,.19,.16),smoothstep(.74,.6,vN2.y+b.g*.12)); diffuseColor.rgb=c; }` });
  const far = new THREE.Mesh(g, fm); scene.add(far);
  return grp;
}
export function farH(x, z) {
  const inx = Math.max(Math.abs(x) - 236, 0), inz = Math.max(-1112 - z, z - 104, 0), d = Math.max(inx, inz); if (d <= 0) return -60;
  const n = fbm(x * .0011 + 5, z * .0011 + 3, 6), rd = 1 - Math.abs(fbm(x * .0017 + 40, z * .0017 + 9, 5) - .5) * 2; const north = smooth(200, -1600, z);
  const e = height(clamp(x, X0, X0 + 520), clamp(z, -1138, 128)); const m = (n * 150 + Math.pow(rd, 3) * 210) * lerp(.35, 1, north) - 25;
  let mm = m; // neighbours seen from the summit: the flat-topped block and a sharp cone
  const dx = x - 1330, dz = z + 1750, db = Math.hypot(dx * 1.0, dz * 1.45); mm = Math.max(mm, 120 * smooth(760, 160, db) + 118 * smooth(262, 175, db + (fbm(x * .006, z * .006, 3) - .5) * 60)); const dc = Math.hypot(x + 1050, z + 1500); mm = Math.max(mm, 235 * Math.pow(clamp(1 - dc / 760), 1.25));
  return lerp(e - 3, mm, smooth(0, 420, d)) - 3 * smooth(40, 0, d);
}

export function waterMeshes(T, scene) {
  const mat = M({ color: 0x18231c, roughness: .06, transparent: true, depthWrite: false, envMapIntensity: .12 }, { key: 'water', uniforms: { uZen: G.uZen, uHor: G.uHor, uCan: G.uCan },
    vPars: 'attribute vec3 aF; varying vec3 vF; varying vec2 vU;', v: 'vF=aF; vU=uv;',
    fPars: 'varying vec3 vF; varying vec2 vU; uniform vec3 uZen,uHor; uniform float uCan; vec3 wN; float foam;',
    f: `{ float sp = 1.1 + vF.y*7.; vec2 a = vec2(vU.x*.9, vU.y*.24 - uTime*sp*.24), b = vec2(vU.x*1.7+.3, vU.y*.5 - uTime*sp*.41);
      vec4 n1=texture2D(uNoise,a*.6), n2=texture2D(uNoise,b*.8), n3=texture2D(uNoise,vec2(vU.x*4.,vU.y*1.1-uTime*sp*.9)*.7);
      vec2 g = (n1.rg-.5)*.9+(n2.gb-.5)*.7+(n3.ga-.5)*.35; g += uRain*(texture2D(uNoise,vWPos.xz*2.+uTime*vec2(1.3,2.1)).ab-.5)*.9; g*= .45+vF.y*1.2;
      wN = normalize(vec3(g.x,1.,g.y)); foam = smoothstep(.70-vF.y*.62,.90-vF.y*.46,n3.g*.6+n1.b*.5+vF.y*.35) + smoothstep(.22,.0,vF.x)*smoothstep(.48,.62,n2.r)*.4; foam=clamp(foam,0.,1.);
      vec3 V=normalize(cameraPosition-vWPos); float fr=.03+.97*pow(1.-max(dot(wN,V),0.),5.); vec3 R=reflect(-V,wN); vec3 sky=mix(uHor,uZen,pow(clamp(R.y,0.,1.),.5)); sky=mix(sky,uHor*vec3(.16,.22,.12)+sky*.12*step(.6,n1.r+n2.g*.4),uCan);
      vec3 deep=mix(vec3(.10,.095,.05),vec3(.018,.035,.026),smoothstep(0.,1.1,vF.x)); diffuseColor.rgb = mix(deep, vec3(.42,.46,.45), foam*.7);
      diffuseColor.a = clamp(smoothstep(0.,.14,vF.x)*(.5+vF.x*.75)+foam*.6,0.,.97)*step(.0,vF.x); wSky = sky*fr*.8; }`.replace('wSky', 'gSky'),
    fRough: 'roughnessFactor = mix(.08,.8,foam);', fNormal: 'normal = normalize((viewMatrix*vec4(wN,0.)).xyz);', fEmis: 'totalEmissiveRadiance += gSky;' });
  const obc = mat.onBeforeCompile; mat.onBeforeCompile = s => { obc(s); s.fragmentShader = s.fragmentShader.replace('vec3 wN; float foam;', 'vec3 wN; float foam; vec3 gSky;'); };
  for (const s of streams) {
    const C = 12, P = [], U = [], F = [], N = [], I = []; let len = 0;
    s.line.forEach((p, i) => { const a = s.line[Math.max(0, i - 1)], b = s.line[Math.min(s.line.length - 1, i + 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz), sl = clamp((a.y - b.y) / l * 1.3); len += 2;
      for (let c = 0; c <= C; c++) { const o = (c / C - .5) * s.w * 1.7, x = p.x - dz / l * o, z = p.z + dx / l * o; P.push(x, p.y, z); N.push(0, 1, 0); U.push(o * .5, len); F.push(p.y - height(x, z) + sl * .4, sl, 0); } });
    for (let i = 0; i < s.line.length - 1; i++) for (let c = 0; c < C; c++) { const a = i * (C + 1) + c; I.push(a, a + 1, a + C + 1, a + 1, a + C + 2, a + C + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aF', new THREE.Float32BufferAttribute(F, 3)); g.setIndex(I);
    mat.side = THREE.DoubleSide; const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.renderOrder = 2; scene.add(m);
  }
}

// Places on the way. The order follows the old Ratnapura route; distances are compressed.
export const PLACE = { village: at(-4, 12), pala: at(-9, -58), elephant: at(30, -200), leopard: at(-30, -300), river: at(-25, -352), storm: at(10, -402), cave: at(42, -452), nili: at(-24, -532), seetha: at(-34, -590), indi: at(30, -647), dharma: at(42, -684), gettam: at(-15, -737), hera: at(-34, -800), andi: at(-12, -826) };
PLACE.maha = PL - 66; PLACE.ahas = PL - 28; PLACE.summit = PL - 3;
