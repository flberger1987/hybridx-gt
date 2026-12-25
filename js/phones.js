// Phones as remote controls: the app's side of tools/phone-server.mjs. No DOM. The server passes on what the thumbs do.
// on: { change(id?, key?), pad(id, { g, s, t }), take(id, { key }), auto(id), stop(id), finish(id), handover(id), mark(id, { key, on }),
// race(id, { go }), leave(id) }
import { tr } from './i18n.js';
export function createPhones({ url, make = (u) => new WebSocket(u), on }) {
  let ws = null, state = 'off', door = null, why = ''; const list = [];
  const set = (s, reason = '') => { state = s; why = reason; on.change(); };
  return {
    list, get state() { return state; }, get why() { return why; },
    // Where a phone finds the page: ['http://192.168.1.5:8001/#CODE', …], the likely one first.
    get links() { return door ? door.addresses.map((a) => `http://${a}:${door.port}/#${door.code}`) : []; },
    open() {
      if (ws) return; set('opening'); const mine = ws = make(url); let reason = '';
      mine.onmessage = (e) => {
        const m = JSON.parse(e.data);
        if (m.type === 'open') { door = m; set('open'); }
        else if (m.type === 'closed') reason = m.why;
        else if (m.type === 'join') { let n = 1; while (list.some((p) => p.n === n)) n++; list.push({ id: m.id, n, name: tr('Handy {0}', n) }); on.change(m.id, m.key); }
        else if (m.type === 'leave') { const i = list.findIndex((p) => p.id === m.id); if (i >= 0) list.splice(i, 1); on.leave(m.id); on.change(); }
        else on[m.type]?.(m.id, m);
      };
      mine.onclose = () => { if (ws !== mine) return; const was = state; ws = door = null; for (const p of list.splice(0)) on.leave(p.id); set('off', reason || (was === 'opening' ? 'server' : was === 'open' ? 'lost' : '')); };
    },
    close() { state = 'closing'; ws?.close(); },
    send(id, car) { if (ws?.readyState === 1) ws.send(JSON.stringify({ type: 'car', id, car })); },
  };
}
