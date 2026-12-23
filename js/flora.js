// Trees, undergrowth, impostors. Near trees are full geometry, far trees are baked billboards.
import * as THREE from 'three';
import { G, M, V3, Geo, rng, hash2, clamp, lerp, smooth, fbm, noise } from './core.js';
import { cellUV, CELL } from './textures.js';
import { height, normalAt, nearest, streamDist, farH, path, PEAK, PL } from './terrain.js';

function card(g, p, dir, up, w, h, cell, ctr, wind, tint = [1, 1, 1], bend = 0) { // foliage card with rounded normals
  const [u, v, s] = cellUV(cell), side = new V3().crossVectors(dir, up).normalize(), a = [], n = new V3(), q = new V3(), fn = new V3().crossVectors(side, up).normalize();
  const rows = bend ? 4 : 1;
  for (let j = 0; j <= rows; j++) for (const i of [0, 1]) { const t = j / rows; q.copy(p).addScaledVector(side, (i - .5) * w).addScaledVector(up, h * t); q.y -= bend * t * t * h; if (bend) q.addScaledVector(fn, 0); n.copy(q).sub(ctr).normalize().lerp(fn, .15).normalize(); a.push(g.vert(q.x, q.y, q.z, n.x, n.y, n.z, u + i * s, v + t * s, ...tint, wind)); }
  for (let j = 0; j < rows; j++) g.quad(a[j * 2], a[j * 2 + 1], a[j * 2 + 3], a[j * 2 + 2]);
}
const rv = r => { const v = new V3(); do v.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1); while (v.lengthSq() > 1 || v.lengthSq() < .05); return v.normalize(); };
function crown(leaf, r, c, rad, sq, n, size, cell, all, tint) {
  for (let i = 0; i < n; i++) { const d = rv(r); d.y = d.y * .8 + .15; const p = c.clone().add(new V3(d.x * rad, d.y * rad * sq, d.z * rad).multiplyScalar(.45 + r() * .6)); const up = d.clone().lerp(rv(r), .55).normalize(), s = size * (.75 + r() * .5); const b = .7 + .35 * clamp((p.y - c.y) / rad * .5 + .5) + r() * .1; card(leaf, p, rv(r), up, s, s, cell, all, .6 + r() * .4, tint.map(t => t * b)); }
}
function broadTree(seed, o) {
  const r = rng(seed), bark = new Geo(), leaf = new Geo(), H = o.h, tr = o.r, tips = [];
  const lean = [(r() - .5) * o.lean, (r() - .5) * o.lean], pts = [];
  const flare = t => 1 + (o.flare || .8) * Math.exp(-t * H / (o.butt ? 1.3 : .7));
  const n = 9; for (let i = 0; i <= n; i++) { const t = i / n; pts.push([lean[0] * t * t * H + Math.sin(t * 5 + seed) * o.wob * t, -.6 + t * (H * o.fork + .6), lean[1] * t * t * H + Math.cos(t * 4 + seed) * o.wob * t, tr * (1 - t * .42) * flare(t)]); }
  bark.tube(pts, o.seg || 12, { vs: .3, us: Math.max(1, Math.round(tr * 4)), lobes: o.butt || 0, lobe: t => o.butt ? 1.9 * Math.exp(-t * H * .75) : 0, col: o.bark });
  const top = pts[n], all = new V3(top[0], H * o.cy, top[2]);
  for (let i = 0; i < o.br; i++) {
    const a = i * 2.4 + r(), t0 = lerp(o.b0, 1, Math.pow(i / o.br, .8)), k = Math.min(n, Math.round(t0 * n)), s = pts[k], L = o.bl * (1 - .35 * (i / o.br)) * (.8 + r() * .4), up = o.bup + r() * .3, b = []; let x = s[0], y = s[1], z = s[2], an = a;
    for (let j = 0; j <= 5; j++) { b.push([x, y, z, Math.max(.025, s[3] * .5 * (1 - j / 5.6))]); an += (r() - .5) * o.tw; x += Math.cos(an) * L / 5; z += Math.sin(an) * L / 5; y += L / 5 * (up + (r() - .5) * o.tw * .6); }
    bark.tube(b, 6, { vs: .4, col: o.bark, wind: t => t * .25 }); tips.push([b[5], b[3]]);
  }
  for (const [a, b] of tips) { crown(leaf, r, new V3(a[0], a[1] + o.cr * .15, a[2]), o.cr, o.sq, o.n, o.ls, o.cell, all, o.tint); if (o.cell2) crown(leaf, r, new V3(b[0], b[1] + .2, b[2]), o.cr * .7, o.sq, o.n * .35 | 0, o.ls, o.cell2, all, o.tint); }
  if (o.hang) for (let i = 0; i < o.hang; i++) { const t = tips[r() * tips.length | 0][r() * 2 | 0], L = o.hl * (.5 + r()); card(leaf, new V3(t[0] + (r() - .5), t[1] + .1, t[2] + (r() - .5)), rv(r), new V3(0, -1, 0), L * .5, -L * .001 - L, o.hc, all, .9, [1, 1, 1]); }
  return { bark: bark.build(), leaf: leaf.build(), H: H * (o.cy > 1 ? o.cy : 1) + o.cr, col: tr * 1.5 };
}
function palm(seed, h, fronds, L, kind) {
  const r = rng(seed), bark = new Geo(), leaf = new Geo(), pts = [], lx = (r() - .5) * h * .3, lz = (r() - .5) * h * .3;
  if (kind !== 'banana') { for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push([lx * t * t, -.4 + t * (h + .4), lz * t * t, (kind === 'fern' ? .13 : .17) * (1 + .9 * Math.exp(-t * 9)) * (1 - .25 * t)]); } bark.tube(pts, 9, { vs: 1.1, us: 1, col: kind === 'fern' ? [.45, .38, .3] : [.95, .9, .82] }); } else { pts.push([0, -.3, 0, .16], [0, h * .5, 0, .13], [0, h, 0, .08]); bark.tube(pts, 8, { col: [.55, .7, .35] }); lx; }
  const T = pts[pts.length - 1], top = new V3(T[0], T[1], T[2]);
  for (let i = 0; i < fronds; i++) { const a = i * 2.4, el = kind === 'banana' ? lerp(1.25, .5, i / fronds) : lerp(1.3, -.35, i / fronds), up = new V3(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)), side = new V3(-Math.sin(a), 0, Math.cos(a)), fn = new V3().crossVectors(side, up); const g = leaf, [u, v, s] = cellUV(kind === 'fern' ? CELL.fern : kind === 'banana' ? CELL.banana : CELL.palm), W = L * (kind === 'banana' ? .42 : kind === 'fern' ? .5 : .62), ids = []; const sh = .7 + r() * .4;
    for (let j = 0; j <= 6; j++) { const t = j / 6, c = top.clone().addScaledVector(up, L * t); c.y -= L * .55 * t * t * (kind === 'banana' ? .8 : 1); for (const q of [-1, 0, 1]) { const p = c.clone().addScaledVector(side, q * W / 2); p.y -= Math.abs(q) * W * .16; ids.push(g.vert(p.x, p.y, p.z, up.x * .3 + side.x * q * .4, .85, up.z * .3 + side.z * q * .4, u + (q + 1) / 2 * s, v + t * s, sh, sh, sh, t)); } }
    for (let j = 0; j < 6; j++) for (const q of [0, 1]) { const b = j * 3 + q; g.quad(ids[b], ids[b + 1], ids[b + 4], ids[b + 3]); } }
  if (kind === 'coco') for (let i = 0; i < 7; i++) { const a = i * .9; bark.lathe([[.001, .13], [.1, .08], [.12, 0], [.08, -.1], [.001, -.14]], 7, { x: top.x + Math.cos(a) * .24, y: top.y - .16, z: top.z + Math.sin(a) * .24, col: [.62, .6, .25] }); }
  return { bark: bark.build(), leaf: leaf.build(), H: h + L * .7, col: .25 };
}
const LEAF = { vPars: 'attribute float aW; varying float vThin;', v: `{ vec3 ip = vec3(0.);
#ifdef USE_INSTANCING
 ip = instanceMatrix[3].xyz;
#endif
 float ph = ip.x*.21+ip.z*.17; float g = texture2D(uNoise, ip.xz*.004+uTime*.013*vec2(1.,.6)).r; float w = uWind*aW*(.35+g*1.3);
 transformed += w*vec3(sin(uTime*1.3+ph+position.y*.35)*.16+sin(uTime*4.1+position.x*3.+ph)*.03, sin(uTime*3.3+position.z*2.7)*.03, cos(uTime*1.1+ph+position.x*.3)*.12); vThin=1.; }` };
export function leafMat(T, key, extra = '', push = false) {
  return M({ map: T.leaf, side: THREE.DoubleSide, roughness: .62, vertexColors: true, alphaTest: .42, alphaToCoverage: false, envMapIntensity: .35 }, { key: 'leaf' + key, vPars: LEAF.vPars, v: LEAF.v + (push ? `{ vec4 wp = instanceMatrix*vec4(transformed,1.); vec2 d = wp.xz-uPl.xz; float L=length(d); float k=smoothstep(1.1,.2,L)*aW*step(abs(wp.y-uPl.y),2.5); transformed.xz += normalize(d+.001)*k*.45; transformed.y -= k*.25; }` : '') + extra,
    fPars: 'varying float vThin;', f: '{ float lum=dot(diffuseColor.rgb,vec3(.3,.6,.1)); diffuseColor.rgb*= 1.05; diffuseColor.rgb*=mix(1.,.72,uWet); }', fRough: 'roughnessFactor=mix(.68,.3,uWet);',
    fNormal: 'normal = normalize(vNormal);', // rounded crown normals on both faces
    fLight: `{ vec3 Ls = normalize((viewMatrix*vec4(uSun,0.)).xyz); float bk = pow(max(dot(-geometryViewDir, Ls),0.),3.)*.9 + .22*max(dot(-normal,Ls),0.); reflectedLight.directDiffuse += diffuseColor.rgb*vec3(1.1,1.25,.45)*uSunCol*bk*uTrans*.35; }` });
}

export function buildFlora(T, scene, q, renderer) {
  const dark = [.8, .86, .75];
  const types = {
    giant: [broadTree(11, { h: 31, r: .62, lean: .05, wob: .5, fork: .82, butt: 5, flare: 1.1, seg: 20, br: 12, b0: .62, bl: 8, bup: .45, tw: .8, cr: 3.1, sq: .62, n: 26, ls: 2.5, cell: CELL.broad, cell2: CELL.small, cy: .8, tint: dark, bark: [.95, .9, .82], hang: 12, hl: 6, hc: CELL.vine }), broadTree(23, { h: 26, r: .5, lean: .09, wob: .7, fork: .8, butt: 4, flare: 1, seg: 18, br: 11, b0: .58, bl: 7, bup: .55, tw: 1, cr: 2.9, sq: .6, n: 25, ls: 2.4, cell: CELL.small, cy: .8, tint: [.86, .95, .7], bark: [.8, .78, .74], hang: 10, hl: 5, hc: CELL.vine })],
    mid: [broadTree(31, { h: 13, r: .2, lean: .16, wob: .5, fork: .85, br: 9, b0: .45, bl: 3.8, bup: .6, tw: 1.1, cr: 1.9, sq: .7, n: 17, ls: 1.9, cell: CELL.broad, cy: .75, tint: [.9, 1, .8], bark: [.85, .8, .74], seg: 9 }), broadTree(47, { h: 10, r: .15, lean: .22, wob: .6, fork: .85, br: 8, b0: .35, bl: 3.2, bup: .5, tw: 1.2, cr: 1.7, sq: .65, n: 16, ls: 1.8, cell: CELL.small, cy: .7, tint: [1, 1.05, .8], bark: [.9, .88, .8], seg: 9 })],
    cloud: [broadTree(53, { h: 5.2, r: .2, lean: .3, wob: .55, fork: .7, br: 9, b0: .25, bl: 3, bup: .42, tw: 1.9, cr: 1.25, sq: .5, n: 19, ls: 1.25, cell: CELL.cloud, cy: .72, tint: [.95, .95, .85], bark: [.72, .8, .56], hang: 26, hl: 1.1, hc: CELL.moss }), broadTree(61, { h: 4.4, r: .17, lean: .4, wob: .5, fork: .7, br: 8, b0: .2, bl: 2.5, bup: .4, tw: 2, cr: 1.1, sq: .5, n: 17, ls: 1.2, cell: CELL.cloud, cell2: CELL.rhodo, cy: .72, tint: [1, .95, .88], bark: [.7, .76, .55], hang: 16, hl: .9, hc: CELL.moss })],
    coco: [palm(3, 13, 22, 4.4, 'coco'), palm(5, 10.5, 20, 4.2, 'coco')], fernt: [palm(8, 3.4, 15, 2.3, 'fern')], banana: [palm(9, 2.2, 9, 2.4, 'banana')],
  };
  const barkM = M({ map: T.bark.map, normalMap: T.bark.nrm, vertexColors: true, roughness: .95 }, { key: 'bark', fPars: '', f: `{ float ms=smoothstep(.45,.75,texture2D(uNoise,vWPos.xy*.19+vWPos.z*.13).r+.12); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.12,.17,.05),ms*.55); diffuseColor.rgb*=mix(1.,.6,uWet); }`, fRough: 'roughnessFactor=mix(.95,.5,uWet);' });
  const lm = leafMat(T, 'tree');
  // all trees, placed deterministically
  const trees = [], cols = []; const kinds = []; for (const k in types) types[k].forEach((g, i) => kinds.push({ k, g, list: [] })); const kid = (k, v) => { const a = kinds.filter(t => t.k === k); return kinds.indexOf(a[Math.floor(v * a.length)]); };
  const add = (k, x, z, s, v) => { const y = height(x, z); trees.push({ t: kid(k, v), x, y, z, s, r: v * 40, i: 0 }); };
  const n = new V3();
  for (let z = 126; z > -1130; z -= 5.2) for (let x = -250; x < 252; x += 5.2) {
    const i = x * 7 | 0, j = z * 7 | 0, h1 = hash2(i, j, 1), h2 = hash2(i, j, 2), h3 = hash2(i, j, 3), px = x + (h1 - .5) * 4.6, pz = z + (h2 - .5) * 4.6;
    const p = nearest(px, pz, 4); if (p.d < 2.9 + h3 * 1.4) continue; if (streamDist(px, pz) < 1.6) continue;
    const v = Math.hypot(px * .9, pz - 42); const y = height(px, pz); normalAt(px, pz, n);
    if (v < 50) { if (v > 38 && h3 < .5) add(h3 < .3 ? 'coco' : 'mid', px, pz, .85 + h1 * .35, h2); continue; }
    if (Math.hypot(px - 47, pz + 459) < 7 || Math.hypot(px + 34, pz + 809) < 8) continue;
    const hi = smooth(75, 125, y + (h1 - .5) * 30); if (n.y < lerp(.5, .3, hi)) continue; const rp = Math.hypot(px - PEAK.x, pz - PEAK.z); if (rp < 17) continue;  if (p.d < 40 && fbm(px * .03, pz * .03, 2) < .3 && h3 < .6) continue;
    if (h2 < hi) { if (rp < 168) continue; add(h3 < .06 ? 'fernt' : 'cloud', px, pz, .75 + h1 * .65 - .3 * smooth(210, 290, y), h1); if (h3 > .25) add('cloud', px + 2.4, pz + (h2 - .5) * 3, .6 + h2 * .5 - .25 * smooth(210, 290, y), h2); }
    else if (h3 < .27) add('giant', px, pz, .75 + h1 * .45, h2); else if (h3 < .32) add('fernt', px, pz, .9 + h1 * .5, h2); else if (h3 < .93) add('mid', px, pz, .75 + h1 * .75, h2);
  }
  for (let z = PEAK.z + 165; z > PEAK.z - 170; z -= 3.2) for (let x = PEAK.x - 170; x < PEAK.x + 170; x += 3.2) { const i = x * 9 | 0, j = z * 9 | 0, h1 = hash2(i, j, 21), h2 = hash2(i, j, 22), px = x + h1 * 3, pz = z + h2 * 3, rp = Math.hypot(px - PEAK.x, pz - PEAK.z); if (rp < 16.5 || rp > 168 || nearest(px, pz, 2).d < 2.6 + h1) continue; normalAt(px, pz, n); if (n.y < .26) continue; if (fbm(px * .035, pz * .035, 2) < .4 && h2 < .7) continue; add('cloud', px, pz, (.3 + h2 * .42) * lerp(.7, 1, smooth(17, 60, rp)), h1); }
  for (const [x, z, k] of [[-14, 30, 'banana'], [-15.5, 27.5, 'banana'], [-12, 28, 'banana'], [17, 22, 'banana'], [18.5, 24, 'banana'], [14, 60, 'banana'], [-20, 55, 'coco'], [21, 40, 'coco'], [-24, 34, 'coco'], [12, 8, 'coco'], [-17, 4, 'coco'], [23, 62, 'coco'], [-27, 64, 'coco'], [25, 12, 'mid']]) add(k, x, z, .95 + hash2(x, z) * .25, hash2(x, z, 5));
  for (const t of trees) cols.push({ x: t.x, z: t.z, r: kinds[t.t].g.col * t.s * .75 + .08, y: t.y, h: kinds[t.t].g.H * .5, tree: true });
  // impostor atlas
  const IS = 256, rt = new THREE.WebGLRenderTarget(IS * 4, IS * 4, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, colorSpace: THREE.SRGBColorSpace }); const sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, 0, .1, 200);
  sc.add(new THREE.HemisphereLight(0xffffff, 0x556644, 3)); const old = renderer.getClearColor(new THREE.Color()), oa = renderer.getClearAlpha(), otm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; renderer.setClearColor(0x2c3a17, 0); renderer.setRenderTarget(rt); renderer.clear();
  const bm0 = new THREE.MeshLambertMaterial({ map: T.bark.map, vertexColors: true }), lm0 = new THREE.MeshLambertMaterial({ map: T.leaf, side: 2, vertexColors: true, alphaTest: .4 });
  kinds.forEach((K, i) => { const g = K.g; g.leaf.computeBoundingBox(); const b = g.leaf.boundingBox, w = Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z), hh = b.max.y; K.iw = w; K.ih = hh; const a = new THREE.Mesh(g.bark, bm0), c = new THREE.Mesh(g.leaf, lm0); sc.add(a, c); cam.left = -w; cam.right = w; cam.top = hh; cam.bottom = 0; cam.position.set(0, 0, 90); cam.updateProjectionMatrix(); rt.viewport.set((i % 4) * IS, (i >> 2) * IS, IS, IS); rt.scissor.set((i % 4) * IS, (i >> 2) * IS, IS, IS); rt.scissorTest = true; renderer.setRenderTarget(rt); renderer.render(sc, cam); sc.remove(a, c); });
  renderer.setRenderTarget(null); renderer.setClearColor(old, oa); renderer.toneMapping = otm;
  const impM = M({ map: rt.texture, alphaTest: .35, roughness: .95, envMapIntensity: .2 }, { key: 'imp', vPars: 'attribute vec4 aI; attribute vec4 aJ; varying vec2 vC;', v: `{ vec3 d = cameraPosition-aI.xyz; d.y=0.; d=normalize(d); vec3 s = vec3(d.z,0.,-d.x); vC=position.xy; transformed = aI.xyz + s*position.x*aJ.x + vec3(0.,1.,0.)*position.y*aJ.y; vNormal = normalize((viewMatrix*vec4(normalize(s*position.x*1.1+vec3(0.,position.y*1.1-.2,0.)+d*.55),0.)).xyz);
#ifdef USE_MAP
 vMapUv = (vec2(mod(aI.w,4.),floor(aI.w/4.)) + vec2(position.x*.5+.5,position.y)*.98+.01)*.25;
#endif
 }`, fPars: 'varying vec2 vC;', f: 'diffuseColor.rgb*=.62+.38*vC.y; diffuseColor.rgb*=mix(vec3(.8,.86,.7),vec3(1.7,2.5,.85),smoothstep(120.,190.,vWPos.y));', fNormal: 'normal=normalize(vNormal);' });
  const ig = new THREE.InstancedBufferGeometry(); ig.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); ig.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); ig.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); ig.setIndex([0, 1, 2, 0, 2, 3]);
  const mkImp = max => { const g = ig.clone(); const A = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); g.setAttribute('aI', A); g.setAttribute('aJ', B); g.instanceCount = 0; const m = new THREE.Mesh(g, impM); m.frustumCulled = false; scene.add(m); return { g, A, B, n: 0, put(t, x, y, z, s) { const K = kinds[t]; A.array.set([x, y - .2, z, t], this.n * 4); B.array.set([K.iw * s, K.ih * s, 0, 0], this.n * 4); this.n++; }, done() { g.instanceCount = this.n; A.needsUpdate = B.needsUpdate = true; } }; };
  const near = mkImp(trees.length), far = mkImp(q.farTrees), r = rng(5); // the outer hills
  for (let i = 0, tries = 0; i < q.farTrees && tries < q.farTrees * 4; tries++) { const a = r() * 6.283, d = 250 + Math.pow(r(), 1.6) * 1500, x = Math.cos(a) * d * .8, z = -480 + Math.sin(a) * (d + 260); if (Math.abs(x) < 248 && z < 118 && z > -1128) continue; const y = farH(x, z); if (y < -40) continue; far.put(y > 150 ? kid('cloud', r()) : kid(r() < .4 ? 'giant' : 'mid', r()), x, y - .5, z, (y > 150 ? 1.9 : 1.25) + r() * .5); i++; } far.done();
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new V3(0, 1, 0), P = new V3(), S = new V3();
  for (const K of kinds) { const max = 460; K.b = new THREE.InstancedMesh(K.g.bark, barkM, max); K.l = new THREE.InstancedMesh(K.g.leaf, lm, max); for (const m of [K.b, K.l]) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.count = 0; scene.add(m); } }

  // undergrowth around the player
  const mkU = (fn) => { const g = new Geo(); fn(g); return g.build(); }, O = new V3(0, -.6, 0);
  const cross = (cell, w, h, k, lean = .25, by = 0) => g => { for (let i = 0; i < k; i++) { const a = i / k * Math.PI * (k > 3 ? 2 : 1), d = new V3(Math.cos(a), 0, Math.sin(a)), up = new V3(d.x * lean, 1, d.z * lean).normalize(); card(g, new V3(d.x * .04, by, d.z * .04), d, up, w, h, cell, O, .7, [1, 1, 1]); } };
  const fernG = g => { for (let i = 0; i < 9; i++) { const a = i * 2.4, el = .45 + (i % 3) * .28, up = new V3(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)), sd = new V3(-Math.sin(a), 0, Math.cos(a)), [u, v, s] = cellUV(CELL.fern), ids = [], L = .85 + (i % 2) * .25; for (let j = 0; j <= 4; j++) { const t = j / 4, c = up.clone().multiplyScalar(L * t); c.y -= .42 * t * t * L; for (const q of [-1, 1]) ids.push(g.vert(c.x + sd.x * q * .2, c.y, c.z + sd.z * q * .2, up.x * .4, .9, up.z * .4, u + (q + 1) / 2 * s, v + t * s, .8 + t * .3, .8 + t * .3, .8 + t * .3, t)); } for (let j = 0; j < 4; j++) g.quad(ids[j * 2], ids[j * 2 + 1], ids[j * 2 + 3], ids[j * 2 + 2]); } };
  const UM = leafMat(T, 'under', '', true);
  const under = [['fern', mkU(fernG)], ['shrub', mkU(cross(CELL.shrub, 1.15, 1.1, 5, .5))], ['grass', mkU(cross(CELL.grass, .8, .55, 4, .3))], ['sap', mkU(cross(CELL.broad, 1.5, 1.7, 4, .35, .1))], ['cloudb', mkU(cross(CELL.cloud, 1.2, 1.1, 4, .4))], ['rhodo', mkU(cross(CELL.rhodo, 1.5, 1.5, 4, .4))], ['paddy', mkU(cross(CELL.paddy, .7, .6, 3, .2))]].map(([k, g]) => { const m = new THREE.InstancedMesh(g, UM, 5200); m.frustumCulled = false; m.receiveShadow = true; m.castShadow = q.treeNear > 60; m.count = 0; scene.add(m); m.userData.k = k; return m; });
  const U = Object.fromEntries(under.map(m => [m.userData.k, m]));
  let tx = 1e9, tz = 1e9, ux = 1e9, uz = 1e9; const paddies = [{ x: 27, z: 74, w: 11, h: 15 }, { x: -27, z: 80, w: 11, h: 14 }];
  function update(x, z, force) {
    if (force || Math.hypot(x - tx, z - tz) > 6) { tx = x; tz = z; near.n = 0; for (const K of kinds) K.b.count = 0; const N2 = q.treeNear ** 2, F2 = q.treeFar ** 2;
      for (const t of trees) { const d = (t.x - x) ** 2 + (t.z - z) ** 2; const K = kinds[t.t]; if (d < N2 && K.b.count < 460) { M4.compose(P.set(t.x, t.y - .05, t.z), Q.setFromAxisAngle(Y, t.r), S.setScalar(t.s)); K.b.setMatrixAt(K.b.count, M4); K.l.setMatrixAt(K.b.count, M4); K.b.count++; } else if (d < F2) near.put(t.t, t.x, t.y, t.z, t.s); }
      for (const K of kinds) { K.l.count = K.b.count; K.b.instanceMatrix.needsUpdate = K.l.instanceMatrix.needsUpdate = true; } near.done(); }
    if (force || Math.hypot(x - ux, z - uz) > 2.5) { ux = x; uz = z; for (const m of under) m.count = 0; const R = q.under, st = .95 / Math.sqrt(q.underD), i0 = Math.floor((x - R) / st), i1 = Math.ceil((x + R) / st), j0 = Math.floor((z - R) / st), j1 = Math.ceil((z + R) / st);
      for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const a = hash2(i, j, 71), b = hash2(i, j, 72), c = hash2(i, j, 73), px = (i + a) * st, pz = (j + b) * st, d = Math.hypot(px - x, pz - z); if (d > R) continue; const fade = smooth(R, R * .72, d);
        let pad = false; for (const f of paddies) if (Math.abs(px - f.x) < f.w / 2 && Math.abs(pz - f.z) < f.h / 2) pad = true; const y = height(px, pz); let k, s = .7 + c * .6;
        if (pad) { k = 'paddy'; s *= 1.1; } else { const p = nearest(px, pz, 2).d; if (p < 1.35 + b * .8) continue; if (streamDist(px, pz) < .35) continue; const dens = fbm(px * .09, pz * .09, 3); const v = Math.hypot(px, pz - 42); if (v < 34) { if (c > .4) continue; k = 'grass'; s *= .55; } else { const hi = y > 95 + a * 40; if (Math.hypot(px - PEAK.x, pz - PEAK.z) < 14.5) continue; if (Math.hypot(px - 47, pz + 459) < 5.5 || Math.hypot(px + 34, pz + 809) < 6) continue; if (c > dens * 1.75) continue; const e = hash2(i, j, 74), edge = p < 3.6; k = hi ? (e < .32 ? 'fern' : e < .55 ? 'grass' : e < .93 ? 'cloudb' : 'rhodo') : edge ? (e < .4 ? 'fern' : e < .72 ? 'grass' : 'shrub') : (e < .34 ? 'fern' : e < .66 ? 'shrub' : e < .8 ? 'grass' : 'sap'); normalAt(px, pz, n); if (n.y < .55) continue; if (edge) s *= .8; } }
        const m = U[k]; if (m.count >= 5200) continue; M4.compose(P.set(px, y - .04, pz), Q.setFromAxisAngle(Y, a * 40), S.set(s, s * (.8 + b * .4) * fade, s)); m.setMatrixAt(m.count++, M4); }
      for (const m of under) m.instanceMatrix.needsUpdate = true; }
  }
  return { update, cols, trees, kinds, barkM, near, far };
}
