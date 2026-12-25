// A race of all marked cars. Pure: no DOM, no clock; the page calls tick() (race-panel.js).
//   warm-up   all drive a slow lap by themselves, so every car knows its place. Hands do not count yet.
//   standing  they line up before start/finish in the order they come, then the lights: 3, 2, 1, go
//   flying    they close up behind the first, and the race begins when it crosses the line; the count runs before it
//   race      laps count from the line. When the first is through, every car ends at its next crossing
//   home      each car drives a slow lap by itself and lines up again
// cars: [{ key, human (somebody drives it), place() -> { s, v, known, off, gone }, driving(), start(straight), pace(cm/s),
//          shut(on) (hands do not count), park(cm before the line), seize() (Automodus ends, the hands have it), halt() }]
import { START } from './track.js';

export const LINE_CM = 12, SLOT_CM = 30;       // where the first one stands, and how far behind it the next: a car is about 10 long
const WARM = 52, SLOW = 38, HURRY = 66;        // cm/s: the warm-up, the first and the others while they close up
const FAR_CM = 90;                             // nearer to the line than this it is too late to stop there in good order
const LOST_S = 12, AWAY_S = 25;                // beside the track for so long: the start goes on without it, the end too
const COUNT = 3, WAIT_S = [0.3, 1.3];          // the lights go out after a little while nobody can foresee

export function createRace({ track, cars, laps = 5, flying = false, random = Math.random, onEvent = () => {} }) {
  const L = track.length, line = track.starts[Math.max(0, track.codes.indexOf(START))];
  const runs = cars.map((car) => ({ car, key: car.key, human: car.human, s: null, way: 0, since: L, laps: 0, begun: null, last: null, lapAt: null, best: null, off: 0, out: false, place: null, total: null, slot: null }));
  let phase = 'warmup', t = 0, clock = 0, count = 0, flag = false, placed = 0, lead = null, wait = 0, still = 0;
  const far = (r) => (r.begun === null ? -to({ ...r, s: r.s ?? line }) : r.laps * L + (r.s === null ? 0 : L - to(r)));
  const active = () => runs.filter((r) => !r.out), to = (r) => ((line - r.s) % L + L) % L || L;      // cm to the line
  const enter = (p) => { phase = p; t = 0; still = 0; onEvent('phase', p); };
  const drop = (r) => { r.out = true; r.car.shut(false); r.car.pace(Infinity); onEvent('out', r); };

  // Follows a car over the track. Returns true when it has just crossed the line.
  function follow(r, dt) {
    const p = r.car.place(); r.off = p.off || p.gone ? r.off + dt : 0; r.v = p.v; if (!p.known || p.gone) { r.s = null; return false; }
    if (r.s === null) { r.s = p.s; return false; }
    let d = (p.s - r.s) % L; if (d > L / 2) d -= L; if (d < -L / 2) d += L; const before = to(r); r.s = p.s; r.way += d; r.since += d;
    // The place is an estimate and may step back over the line: one crossing counts once.
    if (d > 0 && d < L / 4 && before <= d + 1e-9 && r.since > L / 2) { r.since = 0; return true; }
    return false;
  }
  // Line up: who comes first stands first. Too close to the line: once more round, to the end of the queue.
  function lineUp(next) { const list = active().sort((a, b) => way(a) - way(b)); list.forEach((r, i) => { r.slot = i; r.car.pace(WARM); r.car.park(LINE_CM + i * SLOT_CM); }); enter(next); }
  const way = (r) => (to(r) < FAR_CM ? to(r) + L : to(r));
  const parked = (dt) => { const list = active(); still = list.length && list.every((r) => !r.car.driving() && Math.abs(r.v) < 4) ? still + dt : 0; return still > 0.8; };
  function go() {
    clock = 0; count = 0;
    for (const r of active()) { r.car.pace(Infinity); r.car.shut(false); r.laps = 0; if (r.human) r.car.seize(); else if (!flying) r.car.start(true); if (flying && r === lead) { r.begun = r.lapAt = 0; } }
    enter('race'); onEvent('go');
  }
  function end(r) {
    r.place = ++placed; r.total = clock; if (r.laps >= laps) flag = true;
    r.car.shut(true); r.car.pace(WARM); if (!r.car.driving()) r.car.start(true); onEvent('end', r);
  }
  function crossed(r) {
    if (r.begun === null) { r.begun = r.lapAt = clock; return; }
    r.laps++; r.last = clock - r.lapAt; r.lapAt = clock; r.best = Math.min(r.best ?? Infinity, r.last); onEvent('lap', r);
    if (r.laps >= laps || flag) end(r);
  }

  for (const { car } of runs) { car.shut(true); car.pace(WARM); car.start(false); }
  onEvent('phase', phase);
  const api = {
    get phase() { return phase; }, get count() { return count; }, get laps() { return laps; }, get flying() { return flying; }, runs,
    // How far a car is behind the first, in cm.
    behind(r) { const first = api.order.find((o) => !o.out); return first && !r.out ? Math.max(0, far(first) - far(r)) : 0; },
    // The order now: who is through first, then by laps and the way.
    get order() { return [...runs].sort((a, b) => (a.place ?? 99) - (b.place ?? 99) || a.out - b.out || (phase === 'race' || phase === 'home' || phase === 'done' ? far(b) - far(a) : (a.slot ?? 99) - (b.slot ?? 99))); },
    // How many are ready for the next step, of how many.
    get ready() { const list = active(); return [phase === 'warmup' ? list.filter((r) => r.way >= L * 0.95).length : list.filter((r) => !r.car.driving()).length, list.length]; },
    tick(dt) {
      if (!phase || phase === 'done') return; t += dt; clock += dt;
      for (const r of runs) { const over = follow(r, dt); if (over && phase === 'race' && !r.out && r.place === null) crossed(r); if (over && phase === 'form' && r === lead && count > 0) return go(); }
      for (const r of active()) if (r.place === null ? r.off > (phase === 'race' ? (flag ? AWAY_S : Infinity) : LOST_S) : r.off > LOST_S) drop(r);
      const list = active(); if (!list.length) return api.stop();
      // One that was put back on the track goes on by itself.
      if (phase !== 'race' && phase !== 'lights') for (const r of list) if (!r.off && !r.car.driving() && (r.slot === null || phase === 'form')) r.car.start(false);
      if (phase === 'warmup') { if (list.every((r) => r.s !== null && r.way >= L * 0.95)) { if (!flying) lineUp('grid'); else { gather(list); enter('form'); } } }
      else if (phase === 'form') {
        if (lead.out) gather(list); const tail = Math.max(...list.map((r) => ((lead.s - r.s) % L + L) % L)), close = tail < (list.length - 1) * 48 + 5 || t > 45, eta = to(lead) / Math.max(20, lead.v);
        for (const r of list) r.car.pace(r === lead ? (close ? WARM : SLOW) : HURRY);
        if (count > 0 || (close && eta <= COUNT && eta > COUNT - 0.3)) { const n = Math.max(1, Math.min(COUNT, Math.ceil(eta))); if (!count || n < count) { count = n; onEvent('count', n); } }
      }
      else if (phase === 'grid') { if (parked(dt)) { wait = COUNT + WAIT_S[0] + random() * (WAIT_S[1] - WAIT_S[0]); enter('lights'); } }
      else if (phase === 'lights') { const n = Math.max(1, COUNT - Math.floor(t)); if (n !== count) { count = n; onEvent('count', n); } if (t >= wait) go(); }
      else if (phase === 'race') { if (list.every((r) => r.place !== null)) lineUp('home'); }
      else if (phase === 'home' && parked(dt)) { for (const r of list) { r.car.shut(false); r.car.pace(Infinity); } enter('done'); }
    },
    // Called off. The cars stay as they are; the page stops them.
    stop() { if (!phase || phase === 'done') return; phase = null; for (const { car } of runs) { car.shut(false); car.pace(Infinity); } onEvent('phase', null); },
  };
  // The first is the one with the most free road before it, so the others have the least to catch up.
  function gather(list) { const free = (r) => Math.min(L, ...list.filter((o) => o !== r).map((o) => ((o.s - r.s) % L + L) % L || L)); lead = [...list].sort((a, b) => free(b) - free(a))[0]; for (const r of list) r.slot = null; }
  return api;
}
