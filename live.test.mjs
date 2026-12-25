// Run: node live.test.mjs
import assert from 'node:assert/strict';
import { createLive } from './js/live.js';

const rig = (ok, host = 'localhost') => { const sent = []; let tick = null; const live = createLive({ host, setTimer: (fn) => { tick ??= fn; }, fetcher: async (url, o) => { if (o) sent.push(o.body.trim().split('\n').map((l) => JSON.parse(l))); return { ok }; } }); return { live, sent, flush: () => tick?.() }; };
{ const r = rig(true); assert.equal(await r.live.ready, true); r.live.start({ car: 'x' }); r.live.row([1, 'af', 'af', null]); r.live.event('auto', { level: 'calm' }); await r.flush();
  assert.deepEqual(r.sent[0].map((l) => l.type), ['start', 'event', 'rows']); assert.equal(r.sent[0][0].car, 'x'); assert.deepEqual(r.sent[0][2].rows, [[1, 'af', 'af', null]]);
  await r.flush(); assert.equal(r.sent.length, 1, 'nothing new, nothing sent'); }
{ const r = rig(false); assert.equal(await r.live.ready, false, 'a server without --live'); r.live.row([1]); await r.flush(); assert.equal(r.sent.length, 0); }
{ let asked = 0; const live = createLive({ host: 'example.com', fetcher: async () => { asked++; return { ok: true }; } }); assert.equal(await live.ready, false); assert.equal(asked, 0, 'never away from this computer'); }
// Commands: each once, only fresh ones.
{ let c = { id: 1, at: 1000, tune: { grip: 1.1 } }, now = 1500; const got = [], live = createLive({ host: 'localhost', setTimer() {}, clock: () => now, fetcher: async (u) => (u === '/live/command' ? { status: 200, json: async () => c } : { ok: true }) }); await live.ready;
  await live.ask(); live.onCommand((x) => got.push(x.id)); await live.ask(); await live.ask(); assert.deepEqual(got, [1], 'once'); c = { id: 2, at: 1000 }; now = 60_000; await live.ask(); assert.deepEqual(got, [1], 'old ones are ignored'); c = { id: 3, at: 60_000 }; await live.ask(); assert.deepEqual(got, [1, 3]); }
console.log('live tests passed');
