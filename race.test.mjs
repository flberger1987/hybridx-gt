// Run: node race.test.mjs
import assert from 'node:assert/strict';
import { createRace, LINE_CM, SLOT_CM } from './js/race.js';
import { createAutoCar } from './js/autocar.js';
import { createDemoCar } from './js/demo-car.js';
import { buildTrack } from './js/track.js';

const CODES = [1, 2, 3, 4, 4, 2, 2, 4, 4, 2, 2, 2, 2, 2, 2, 3, 4, 4, 2, 4, 2, 4, 2, 2, 2], track = buildTrack(CODES), L = track.length;
// Simulated cars. list: [{ at: 0..1, level, k, human }]. A human holds the gas from the first second on, much too early.
async function meet(list, options) {
  let t = 0; const clock = { now: () => t * 1000, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {} }, log = [];
  const cars = list.map(({ at, level = 'fast', k = 150, human = false }, i) => {
    const demo = createDemoCar({ codes: CODES, start: at, motion: { k, u0: 0, lengths: {} }, clock }), auto = createAutoCar({ transport: demo.transport, track, level, clock, now: () => t * 1000 }); if (human) auto.setManual(true);
    return { key: `c${i}`, human, demo, auto, gas: 0, place: () => auto.place, driving: () => auto.driving, start: (s) => auto.start(s), pace: auto.pace, shut: auto.shut, park: auto.park, seize: auto.seize };
  });
  for (const c of cars) await c.auto.session.connect(); const race = createRace({ track, cars, random: () => 0.5, onEvent: (n, d) => log.push([n, d?.key ?? d, +t.toFixed(1)]), ...options }); let closest = 1e9;
  return { cars, race, log, get closest() { return closest; }, get t() { return t; }, async run(seconds, until = () => false, each = () => {}) {
    for (let i = 0; i < seconds / 0.045 && !until(); i++) { for (let j = 0; j < 3; j++) { t += 0.015; for (const c of cars) { if (c.human) c.auto.control(c.gas, 0); c.auto.tick(0.015, cars.filter((o) => o !== c).map((o) => o.auto.place)); } race.tick(0.015); } for (const c of cars) { await c.auto.session.pump(); c.demo.tick(); }
      for (const a of cars) for (const b of cars) if (a !== b) { const d = Math.abs(a.demo.s - b.demo.s) % L; closest = Math.min(closest, d, L - d); } each(); } } };
}
const before = (c) => ((-c.demo.s % L) + L) % L, names = (log, n) => log.filter((e) => e[0] === n);

// ---- Standing start: three cars, one driven by a person ----
{ const m = await meet([{ at: 0.2 }, { at: 0.5, human: true, k: 140 }, { at: 0.8, level: 'calm' }], { laps: 3 }), me = m.cars[1]; me.gas = 0.36;
  await m.run(120, () => m.race.phase === 'lights'); assert.equal(m.race.phase, 'lights'); await m.run(0.2);
  const line = m.cars.map((c) => before(c)).sort((a, b) => a - b); assert.ok(m.cars.every((c) => Math.abs(c.demo.v) < 2), 'they all stand, the gas of the person does not count yet'); line.forEach((s, i) => assert.ok(Math.abs(s - LINE_CM - i * SLOT_CM) < 14, `grid ${line.map((x) => x.toFixed(0))}`)); assert.ok(m.closest > 11, `closest ${m.closest}`);
  await m.run(8, () => m.race.phase === 'race'); assert.deepEqual(names(m.log, 'count').map((e) => e[1]), [3, 2, 1]); const [from, to] = [names(m.log, 'count')[0][2], names(m.log, 'go')[0][2]]; assert.ok(to - from > 3.2 && to - from < 4.6, `${to - from}`);
  await m.run(2.5); assert.ok(m.cars.every((c) => c.demo.v > 15), m.cars.map((c) => c.demo.v.toFixed(0)).join()); assert.ok(!me.auto.driving && m.cars[0].auto.driving, 'the person drives'); assert.equal(m.race.order.length, 3);
  await m.run(120, () => m.race.phase === 'home'); assert.equal(m.race.phase, 'home'); const ends = names(m.log, 'end'); assert.equal(ends.length, 3); const first = m.race.runs.find((r) => r.place === 1); assert.equal(first.laps, 3); assert.ok(m.race.runs.every((r) => r.place && r.laps >= 1 && r.best > 3 && r.total >= first.total - 1e-6 || r.laps < 3)); assert.deepEqual(m.race.order.map((r) => r.place), [1, 2, 3]);
  await m.run(120, () => m.race.phase === 'done'); assert.equal(m.race.phase, 'done'); await m.run(0.5); assert.ok(m.cars.every((c) => Math.abs(c.demo.v) < 2)); assert.ok(m.closest > 11, `closest ${m.closest}`);
  console.log(`standing start: grid ${line.map((x) => x.toFixed(0)).join(', ')} cm, over after ${m.t.toFixed(0)} s, never closer than ${m.closest.toFixed(0)} cm`); }

// ---- Flying start: nobody stops, the count ends when the first crosses the line ----
{ const m = await meet([{ at: 0.1 }, { at: 0.45, k: 142 }, { at: 0.75, human: true }], { laps: 2, flying: true }), me = m.cars[2]; let slow = 1e9, gap = 0;
  me.gas = 0.36; await m.run(150, () => m.race.phase === 'race', () => { if (m.race.phase === 'form') slow = Math.min(slow, ...m.cars.map((c) => c.demo.v)); }); assert.equal(m.race.phase, 'race'); assert.ok(slow > 15, `nobody stands: ${slow}`); assert.deepEqual(names(m.log, 'count').map((e) => e[1]), [3, 2, 1]);
  const way = m.cars.map((c) => (c.demo.s % L + L) % L).map((s) => (s < 20 ? 0 : L - s)); gap = Math.max(...way); assert.ok(way.some((w) => w === 0) && gap < 130, `together at the line: ${way.map((w) => w.toFixed(0))}`); assert.ok(m.closest > 11, `closest ${m.closest}`);
  await m.run(1); assert.ok(!me.auto.driving && me.demo.v > 30, 'the person has the car at once'); await m.run(120, () => m.race.phase === 'done'); assert.equal(m.race.phase, 'done'); assert.equal(m.race.runs.filter((r) => r.place).length, 3); assert.equal(m.race.runs.find((r) => r.place === 1).laps, 2);
  console.log(`flying start: the last was ${gap.toFixed(0)} cm behind the first at the line`); }

// ---- One car alone, and called off ----
{ const m = await meet([{ at: 0.3 }], { laps: 1 }); await m.run(200, () => m.race.phase === 'done'); assert.equal(m.race.runs[0].place, 1); assert.ok(m.race.runs[0].best > 5); }
{ const m = await meet([{ at: 0.3, human: true }, { at: 0.6 }], {}); await m.run(10); m.race.stop(); assert.equal(m.race.phase, null); for (const c of m.cars) c.auto.halt(); await m.run(2.5); m.cars[0].auto.control(0, 0); m.cars[0].gas = 0.4; await m.run(0.1); m.cars[0].gas = 0; await m.run(0.1); m.cars[0].gas = 0.4; await m.run(2); assert.ok(m.cars[0].demo.v > 20, 'the hands count again'); }
// ---- A car that is taken away in the warm-up: the others start without it ----
{ const m = await meet([{ at: 0.2 }, { at: 0.6 }], { laps: 1 }), gone = m.cars[1]; const place = gone.place; await m.run(5); gone.place = () => ({ ...place(), gone: true, off: true }); m.race.runs[1].car.place = gone.place; const others = gone.auto; Object.defineProperty(others, 'place', { get: () => ({ s: 0, v: 0, known: false, off: true, gone: true }) }); await m.run(150, () => m.race.phase === 'done'); assert.equal(m.race.phase, 'done'); assert.ok(m.race.runs[1].out && !m.race.runs[0].out); assert.equal(names(m.log, 'out').length, 1); }
console.log('race tests passed');
