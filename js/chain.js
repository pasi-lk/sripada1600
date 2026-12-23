// The last climb: pull up the iron chain hand over hand, and hold on when the wind blows.
import { clamp, lerp, damp, angDiff } from './core.js';
import { PL, PLACE } from './terrain.js';
import { off } from './props.js';
const $ = s => document.querySelector(s);
export const SEG = [[PLACE.maha + 7, PLACE.ahas - 5, .8], [PLACE.ahas + 5, PL - 13, .62]];
export function makeChain(g) {
  const { P, C, tr, toast } = g; let c = null, btn = false, ui = '';
  const next = () => g.S.flags.ch1 ? g.S.flags.ch2 ? -1 : 1 : 0, at = i => off(Math.floor(i), -1.13, i % 1);
  function start(n) { const [a, b, st] = SEG[n]; g.doAct('chain', 1e9, null); g.act.k = 0; c = { n, u: a, v: a, a, b, st, want: 0, grip: 100, since: 1, ph: 'calm', t: n ? 2.6 : 4.2, k: 0, warned: false }; btn = false; P.kx = P.kz = 0; C.yaw = at(a).a + .28; C.pitch = .02; C.fp = false; $('#hud').classList.add('chain'); g.audio.S.chain(); if (!n) g.chatter('ch1'); }
  function stop() { c = null; btn = false; $('#hud').classList.remove('chain'); }
  function slide(m, hp) { c.u = Math.max(c.a, c.u - m); g.audio.S.fall(); g.shake(.5); if (hp) g.damage(hp); }
  function pull(h) {
    if (!c || g.busy || g.panel) return; if (btn || g.keys.Space) return;
    if (c.ph === 'blow') { c.grip -= 20; g.shake(.3); g.audio.S.chain(); return; }
    if (h !== c.want) { c.grip -= 11; g.shake(.12); g.audio.S.chain(); return toast(['අත මාරු කරන්න! වම, දකුණ, වම, දකුණ', 'Change hands! Left, right, left, right']); }
    c.grip -= c.since < .24 ? 9 : 2.6; c.since = 0; c.u = Math.min(c.b, c.u + c.st); c.want = 1 - h; g.S.st = Math.max(8, g.S.st - .5); g.audio.S.chain(); g.audio.S.step('rock', .8);
  }
  function step(dt) {
    if (!c) return; if (!g.act || g.act.type !== 'chain') return stop(); const hold = btn || g.keys.Space; c.since += dt; c.t -= dt;
    if (c.t <= 0) { if (c.ph === 'calm') { c.ph = 'warn'; c.t = 1.5; g.audio.S.gust(); if (!c.warned) { c.warned = true; g.chatter('ch2'); } } else if (c.ph === 'warn') { c.ph = 'blow'; c.t = 2 + c.n * .6; } else { c.ph = 'calm'; c.t = 4.5 + Math.random() * 2.5 - c.n; } }
    if (c.ph === 'blow') { c.grip -= dt * (hold ? 3 : 42); g.shake(hold ? .1 : .26); } else if (c.since > .4) c.grip += dt * (hold ? 20 : 11); c.grip = clamp(c.grip, 0, 100);
    if (c.grip <= 0) { slide(5, 16); c.grip = 60; c.ph = 'calm'; c.t = 4; toast(['අත ලිස්සුවා! ආයෙත් තදින් අල්ලගන්න', 'Your hand slipped! Take hold again']); }
    c.v = damp(c.v, c.u, 7, dt); c.k = damp(c.k, c.want, 10, dt); g.act.k = c.k; const o = at(c.v), sw = c.ph === 'blow' ? Math.sin(g.clock * 7) * (hold ? .03 : .13) : 0; P.pos.x = o.x + Math.cos(o.a) * sw; P.pos.z = o.z - Math.sin(o.a) * sw; P.h = P.yaw = o.a - .12; C.yaw += angDiff(C.yaw, o.a + .28) * (1 - Math.exp(-dt * .8));
    if (c.v > c.b - .12) { const n = c.n; g.act = null; stop(); g.flag(n ? 'ch2' : 'ch1'); g.S.pin += 3; g.audio.S.pin(); g.checkpoint(); toast(n ? ['මහගිරිදඹ ජයගත්තා! සාදු! පින් +3', 'You have climbed Mahagiridamba! Sadhu! Merit +3'] : ['පළමු දම්වැල ඉවරයි. පින් +3', 'The first chain is done. Merit +3']); if (n) g.wait(1.2).then(() => g.chatter('ch3')); }
  }
  function hud() { if (!c) return; const hold = btn || g.keys.Space; $('#grip i').style.width = c.grip + '%'; $('#grip').classList.toggle('low', c.grip < 35); $('#prg i').style.width = clamp((c.v - c.a) / (c.b - c.a)) * 100 + '%';
    const s = c.ph === 'calm' ? 'n' + c.want : hold ? 'ok' : 'w'; if (s !== ui) { ui = s; $('#cht').textContent = tr({ n0: ['වම් අතින් අදින්න', 'Pull with the left hand'], n1: ['දකුණු අතින් අදින්න', 'Pull with the right hand'], ok: ['හොඳයි, අත අරින්න එපා!', 'Good, do not let go!'], w: ['හුළඟ! තදින් අල්ලගෙන ඉන්න', 'The wind! Hold on tight'] }[s]); $('#cl').classList.toggle('on', s === 'n0'); $('#cr').classList.toggle('on', s === 'n1'); $('#ch').classList.toggle('on', s === 'w' || s === 'ok'); } }
  const bind = () => { for (const [id, h] of [['#cl', 0], ['#cr', 1]]) $(id).addEventListener('pointerdown', e => { e.preventDefault(); pull(h); }); const b = $('#ch'), up = () => { btn = false; b.classList.remove('dn'); }; b.addEventListener('pointerdown', e => { e.preventDefault(); btn = true; b.classList.add('dn'); try { b.setPointerCapture(e.pointerId); } catch { } }); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(k, up); addEventListener('blur', up); };
  return { start, stop, pull, step, hud, bind, next, at, get on() { return !!c; }, get c() { return c; } };
}
