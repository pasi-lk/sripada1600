// Two advertising places: a quiet strip on still screens, and an optional ad after a death that lets the player go on from the same spot.
// Nothing is shown while walking, climbing or worshipping. A new network is added as one more entry in BANNER or VIDEO.
import { ADS } from './config.js';
const $ = s => document.querySelector(s), esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safe = u => /^https:\/\//.test(u || '') ? esc(u) : '';
const own = () => { const o = ADS.own || {}, i = safe(o.img), l = safe(o.link); return i ? `<a ${l ? `href="${l}"` : ''} target="_blank" rel="sponsored noopener"><img src="${i}" alt="${esc(o.name || '')}"></a>` : ''; };
const sample = tr => `<div class="adt"><b>${esc(tr(['ඔයාගේ දැන්වීම මෙතන', 'Your ad here']))}</b><span>${esc(tr(['Test දැන්වීමක්', 'Test advertisement']))}</span></div>`;
const BANNER = { test: sample, own };
const VIDEO = { test: sample, own };
let tr = p => p[0], where = '';
export const ads = {
  init(t) { tr = t; const h = BANNER[ADS.banner]?.(tr); if (!h) return; const d = document.createElement('div'); d.id = 'adb'; d.hidden = true; d.innerHTML = `<small>${esc(tr(['දැන්වීමක්', 'Advertisement']))}</small>${h}`; document.body.append(d); },
  // where: 'load', 'menu', a panel's name, or '' while playing
  at(w) { where = w; const d = $('#adb'); if (!d) return; const on = ['load', 'menu', 'pause', 'map', 'board'].includes(w) && innerHeight >= 520; d.hidden = !on; document.body.classList.toggle('adon', on); },
  resize() { this.at(where); },
  get test() { return ADS.video === 'test'; },
  get video() { return !!VIDEO[ADS.video]; },
  // Resolves to 'done' (watched), 'closed' (player gave up) or 'none' (nothing to show).
  play() {
    const h = VIDEO[ADS.video]?.(tr); if (!h) return Promise.resolve('none');
    return new Promise(res => {
      const d = document.createElement('div'); d.id = 'adv'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.innerHTML = `<div class="adh"><span>${esc(tr(['දැන්වීමක්', 'Advertisement']))}</span><b id="adn" aria-live="off"></b><button id="adx">${esc(tr(['නවත්තන්න', 'Stop']))}</button></div><div class="adm">${h}</div><div class="adp"><i></i></div>`;
      const end = r => { clearInterval(iv); d.remove(); res(r); }, img = d.querySelector('img'); let t = 0, last = performance.now(), ready = !img; const T = ADS.secs || 10;
      if (img) { img.onload = () => { ready = true; }; img.onerror = () => end('none'); }
      const iv = setInterval(() => { const n = performance.now(), dt = Math.min((n - last) / 1000, .5); last = n; if (document.hidden) return; t += dt; if (!ready) { if (t > 6) end('none'); return; } if (img && !d.dataset.s) { d.dataset.s = 1; t = 0; } $('#adn').textContent = Math.max(0, Math.ceil(T - t)); d.querySelector('.adp i').style.width = Math.min(100, t / T * 100) + '%'; if (t >= T) end('done'); }, 100);
      document.body.append(d); $('#adx').onclick = () => end('closed'); $('#adx').focus({ preventScroll: true });
    });
  }
};
