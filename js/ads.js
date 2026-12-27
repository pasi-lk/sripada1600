// Two advertising places: a quiet strip on still screens, and an optional ad after a death that lets the player go on from the same spot.
// Nothing is shown while walking, climbing or worshipping. A new network is added as one more entry in BANNER or VIDEO.
import { ADS } from './config.js';
const $ = s => document.querySelector(s), esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safe = u => /^https:\/\//.test(u || '') ? esc(u) : '';
const own = () => { const o = ADS.own || {}, i = safe(o.img), l = safe(o.link); return i ? `<a ${l ? `href="${l}"` : ''} target="_blank" rel="sponsored noopener"><img src="${i}" alt="${esc(o.name || '')}"></a>` : ''; };
const sample = tr => `<div class="adt"><b>${esc(tr(['ඔයාගේ දැන්වීම මෙතන', 'Your ad here']))}</b><span>${esc(tr(['Test දැන්වීමක්', 'Test advertisement']))}</span></div>`;
const BANNER = { test: sample, own };
const VIDEO = { test: sample, own };
// The big one shown once when the link is opened. 'house' invites sponsors; 'own' shows ADS.open.img (portrait 4:5 works best).
const OPEN = {
  // An ad network's own code, on its own small page (adframe.html). The frame may not move the player to another page; an empty ad closes itself.
  code: () => { const o = ADS.open, w = o.w || 300, h = o.h || 250; return `<div class="aof"><iframe title="${esc(tr(['දැන්වීමක්', 'Advertisement']))}" width="${w}" height="${h}" scrolling="no" sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox" src="${esc(o.src)}"></iframe></div>`; },
  own: () => { const o = ADS.open, i = safe(o.img), l = safe(o.link); return i ? `<a ${l ? `href="${l}"` : ''} target="_blank" rel="sponsored noopener"><img src="${i}" alt="${esc(o.name || '')}"></a>` : ''; },
  house: () => { const o = ADS.open, m = esc(o.mail || ''); return `<div class="aoh"><b>${esc(tr(['ඔයාගේ දැන්වීම මෙතන දාන්න', 'Put your advertisement here']))}</b><strong>${esc(o.count || '')}</strong><p>${esc(tr(['දෙනෙක් මේ ගේම් එක ගහලා', 'people have played this game']))}</p>${m ? `<a href="mailto:${m}?subject=Siripade%201600%20-%20Ad">${esc(tr(['Email එකක් එවන්න', 'Send an email']))}</a><small>${m}</small>` : ''}</div>`; }
};
let tr = p => p[0], where = '';
export const ads = {
  opening() {
    const h = OPEN[ADS.open?.kind]?.(); if (!h || sessionStorage.getItem('adseen')) return;
    const d = document.createElement('div'); d.id = 'ado'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', tr(['දැන්වීමක්', 'Advertisement']));
    d.innerHTML = `<div class="aoc"><div class="aot"><span>${esc(tr(['දැන්වීමක්', 'Advertisement']))}<em>${esc(tr(['(මේ ad එක විතරයි. ඊට පස්සේ ads නෑ)', '(Only this one. No more ads after it)']))}</em></span><b id="aon"></b><button id="aox" hidden>${esc(tr(['වහන්න', 'Close']))} ×</button></div>${h}</div>`;
    let iv; const f = d.querySelector('iframe'), msg = e => { if (f && e.source === f.contentWindow && e.data === 'ad-empty') end(); }; addEventListener('message', msg); const key = e => { if (e.key === 'Escape') { e.stopPropagation(); if (!d.querySelector('#aox').hidden) end(); } }, end = () => { clearInterval(iv); d.remove(); removeEventListener('keydown', key, true); removeEventListener('message', msg); try { sessionStorage.setItem('adseen', 1); } catch { } };
    const img = d.querySelector('img'); if (img) { d.hidden = true; img.onload = () => { d.hidden = false; }; img.onerror = end; }
    addEventListener('keydown', key, true); document.body.append(d); d.querySelector('#aox').onclick = end;
    // The close button comes after ADS.open.wait seconds; the wait only runs while the page is being looked at.
    let left = ADS.open.wait || 0; const tick = () => { d.querySelector('#aon').textContent = left > 0 ? left : ''; d.querySelector('#aox').hidden = left > 0; if (left <= 0) clearInterval(iv); };
    iv = setInterval(() => { if (document.hidden || d.hidden) return; left--; tick(); }, 1000); tick();
  },
  // Three questions first; the WhatsApp chat opens only when all are answered. Nothing is stored: the answers go into the message.
  ask(back) {
    if ($('#adq')) return; const d = document.createElement('div'); d.id = 'adq'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'aqh');
    const G = [['a2', ['2. දැන්වීමෙන් ඕන මොකක්ද?', '2. What do you want from it?'], [['නම ප්‍රසිද්ධ කරගන්න', 'Make our name known'], ['Calls / messages ගන්න', 'Get calls / messages'], ['දෙයක් විකුණන්න', 'Sell something']]], ['a3', ['3. කොච්චර කාලයක් දාන්නද?', '3. For how long?'], [['සතියක්', 'One week'], ['සති දෙකක්', 'Two weeks'], ['මාසයක්', 'One month'], ['තාම හිතුවේ නෑ', 'Not sure yet']]]];
    d.innerHTML = `<form novalidate><h2 id="aqh">${esc(tr(['ඔබේ දැන්වීම මෙතනට', 'Advertise here']))}</h2><label>${esc(tr(['1. ඔබේ business එක මොකක්ද?', '1. What is your business?']))}<input type="text" name="a1" maxlength="80" autocomplete="organization" placeholder="${esc(tr(['නම සහ වර්ගය', 'Name and type']))}"></label>${G.map(([n, q, o]) => `<fieldset><legend>${esc(tr(q))}</legend><div class="op">${o.map(x => `<label><input type="radio" name="${n}" value="${esc(x[0])}"><span>${esc(tr(x))}</span></label>`).join('')}</div></fieldset>`).join('')}<p role="alert"></p><div class="ac"><button type="submit">${esc(tr(['WhatsApp එකෙන් යවන්න', 'Send on WhatsApp']))}</button><button type="button">${esc(tr(['ආපහු', 'Back']))}</button></div></form>`;
    const f = d.querySelector('form'), er = d.querySelector('[role=alert]'), end = () => { d.remove(); back?.focus(); };
    for (const k of ['keydown', 'keyup']) d.addEventListener(k, e => { e.stopPropagation(); if (k === 'keydown' && e.key === 'Escape') end(); });
    f.querySelector('[type=button]').onclick = end; f.oninput = () => { er.textContent = ''; };
    f.onsubmit = e => { e.preventDefault(); const v = n => (f.elements[n].value || '').trim(), a = [v('a1'), v('a2'), v('a3')];
      if (a[0].length < 2 || !a[1] || !a[2]) { er.textContent = tr(['ප්‍රශ්න තුනටම උත්තර දෙන්න', 'Please answer all three questions']); if (a[0].length < 2) f.elements.a1.focus(); return; }
      const m = `"සිරිපාදේ 1600" ගේම් එකේ දැන්වීමක් ගැන\n\nBusiness එක: ${a[0]}\nඕන දේ: ${a[1]}\nකාලය: ${a[2]}`, l = document.createElement('a'); l.href = `https://wa.me/${ADS.wa}?text=${encodeURIComponent(m)}`; l.target = '_blank'; l.rel = 'noopener noreferrer'; document.body.append(l); l.click(); l.remove(); end(); };
    document.body.append(d); f.elements.a1.focus({ preventScroll: true });
  },
  init(t) { tr = t; try { this.opening(); } catch { } const A = $('#bAd'); if (A && safe(ADS.link)) { const b = A.firstElementChild; b.dataset.t = 'adsee'; b.textContent = tr(['Official Facebook page එක follow කරන්න', 'Follow the official Facebook page']); A.hidden = false; A.onclick = () => { const l = document.createElement('a'); l.href = ADS.link; l.target = '_blank'; l.rel = 'noopener'; document.body.append(l); l.click(); l.remove(); }; } else if (A && ADS.wa) { A.hidden = false; A.onclick = () => this.ask(A); } const h = BANNER[ADS.banner]?.(tr); if (!h) return; const d = document.createElement('div'); d.id = 'adb'; d.hidden = true; d.innerHTML = `<small>${esc(tr(['දැන්වීමක්', 'Advertisement']))}</small>${h}`; document.body.append(d); },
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
