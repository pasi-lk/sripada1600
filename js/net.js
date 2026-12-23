// Player name and the shared leaderboard. Works only where js/config.js names a server; otherwise the game runs without it.
import { store } from './core.js';
import { BOARD } from './config.js';
const uid = () => crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
let me = store.get('me') || {}; if (!me.key) { me.key = uid(); store.set('me', me); }
async function call(fn, body = {}) { const c = new AbortController(), t = setTimeout(() => c.abort(), 9000); try { const r = await fetch(`${BOARD.url}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { 'content-type': 'application/json', apikey: BOARD.key, ...(BOARD.key.startsWith('ey') ? { authorization: 'Bearer ' + BOARD.key } : {}) }, body: JSON.stringify(body), signal: c.signal }); if (!r.ok) throw Error(r.status); return await r.json(); } finally { clearTimeout(t); } }
export const net = {
  on: !!BOARD.url, uid, get name() { return me.name || ''; },
  // If the server cannot be reached the name is kept here and registered later, so nobody is locked out of the game.
  async setName(n) { n = n.trim().replace(/[<>]/g, '').replace(/\s+/g, ' '); let r; try { r = await call('sp_name', { p_key: me.key, p_name: n }); } catch { r = 'later'; } if (r === 'ok' || r === 'later') { me.name = n; me.late = r === 'later' ? 1 : 0; store.set('me', me); return 'ok'; } return r; },
  async save(S, phone, done = false) { if (!this.on || !me.name || !S.run) return ''; if (me.late) { const r = await this.setName(me.name); if (r === 'taken' || r === 'bad') { me.name = (me.name.slice(0, 12) + ' ' + Math.floor(100 + Math.random() * 900)); await this.setName(me.name); } if (me.late) return ''; } return call('sp_save', { p_key: me.key, p_run: S.run, p_merit: S.pin, p_secs: Math.round(S.time || S.played), p_places: S.seen.length, p_done: done, p_phone: phone }).catch(() => ''); },
  get hasPin() { return !!me.pin; },
  async setPin(pin, S) { if (me.late) await this.setName(me.name); const r = await call('sp_pin', { p_key: me.key, p_pin: pin }); if (r === 'ok') { me.pin = 1; store.set('me', me); if (S) this.keep(S); } return r; },
  // With a PIN the journey itself is kept on the server too, so it can go on in another browser.
  keep(S) { if (this.on && me.pin && S && S.played > 5) return call('sp_keep', { p_key: me.key, p_save: S }).catch(() => ''); },
  async login(n, pin) { const r = await call('sp_login', { p_name: n, p_pin: pin }); if (r.r === 'ok') { me = { key: r.key, name: r.name, pin: 1 }; store.set('me', me); } return r; },
  board: k => call('sp_board', { p_kind: k }), stats: () => call('sp_stats')
};
