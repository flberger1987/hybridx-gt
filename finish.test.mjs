// Run: node finish.test.mjs
import assert from 'node:assert/strict';
import { createFinish } from './js/finish.js';
import { createAutoCar } from './js/autocar.js';
import { createDemoCar } from './js/demo-car.js';
import { buildTrack } from './js/track.js';

const CODES = [1, 2, 3, 4, 4, 2, 2, 4, 4, 2, 2, 2, 2, 2, 2, 3, 4, 4, 2, 4, 2, 4, 2, 2, 2], track = buildTrack(CODES), L = track.length;
// ---- The rule alone ----
{ const f = createFinish(track); assert.equal(f.limit({ known: false }, 0.02), Infinity, 'first it finds its place');
  assert.ok(f.limit({ known: true, s: 200, v: 90 }, 0.02) > 200, 'far away: as fast as ever'); assert.ok(f.limit({ known: true, s: L - 60, v: 60 }, 0.02) < 60); assert.equal(f.limit({ known: true, s: L - 20, v: 34 }, 0.02), 0); }
{ const f = createFinish(track); assert.ok(f.limit({ known: true, s: L - 40, v: 140 }, 0.02) > 200, 'too late for this lap: one more'); assert.ok(f.limit({ known: true, s: 10, v: 140 }, 0.02) > 200, 'over the line'); assert.equal(f.limit({ known: true, s: L - 15, v: 34 }, 0.02), 0); }
{ const f = createFinish(track); f.limit({ known: true, s: L - 200, v: 60 }, 0.02); f.limit({ known: true, s: L - 24, v: 40 }, 0.001); assert.equal(f.limit({ known: true, s: 3, v: 40 }, 0.02), 0, 'rolled over the line: stop here'); }
{ const f = createFinish(track); f.limit({ known: true, s: 300, v: 60 }, 0.02); let c = 1; for (let i = 0; i < 80; i++) c = f.limit({ known: true, s: 300, v: 0 }, 0.02); assert.equal(c, 0, 'it stands in a queue'); }

// ---- Simulated cars, from every place of the lap ----
async function field(list) {
  let t = 0; const clock = { now: () => t * 1000, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {} };
  const cars = list.map(([start, level]) => { const demo = createDemoCar({ codes: CODES, start, motion: { k: 150, u0: 0, lengths: {} }, clock }), log = []; return { demo, log, auto: createAutoCar({ transport: demo.transport, track, level, clock, now: () => t * 1000, onEvent: (n) => log.push(n) }) }; });
  for (const c of cars) await c.auto.session.connect(); for (const c of cars) assert.ok(c.auto.start());
  return { cars, async run(seconds, until = () => false) { for (let i = 0; i < seconds / 0.045 && !until(); i++) { for (let k = 0; k < 3; k++) { t += 0.015; for (const c of cars) c.auto.tick(0.015, cars.filter((o) => o !== c).map((o) => o.auto.place)); } for (const c of cars) { await c.auto.session.pump(); c.demo.tick(); } } } };
}
const before = (c) => ((-c.demo.s % L) + L) % L;            // cm to the line
{ const ends = []; for (const wait of [21, 23.5, 26, 28, 30, 31.5]) for (const level of ['calm', 'fast']) {
    const { cars: [c], run } = await field([[0.3, level]]); await run(wait); assert.ok(c.demo.v > 20); c.auto.finish(); assert.ok(c.auto.ending && c.auto.driving); await run(40, () => !c.auto.driving); await run(1.5);
    assert.ok(!c.auto.driving && !c.auto.ending && Math.abs(c.demo.v) < 1, `it stands, ${level} ${wait}`); assert.ok(c.log.includes('home')); ends.push(before(c)); }
  assert.ok(ends.every((e) => e > 3 && e < 26), ends.map((e) => e.toFixed(1)).join()); console.log(`stands ${Math.min(...ends).toFixed(1)} to ${Math.max(...ends).toFixed(1)} cm before the line`); }
// Three cars: they stand one behind the other, the first before the line.
{ const { cars, run } = await field([[0.1, 'calm'], [0.45, 'calm'], [0.8, 'calm']]); await run(30); for (const c of cars) c.auto.finish(); await run(60, () => cars.every((c) => !c.auto.driving)); await run(1.5);
  const at = cars.map(before).sort((a, b) => a - b); assert.ok(cars.every((c) => !c.auto.driving && Math.abs(c.demo.v) < 1)); assert.ok(at[0] > 3 && at[0] < 26 && at[1] - at[0] > 11 && at[2] - at[1] > 11 && at[2] < 110, at.map((x) => x.toFixed(0)).join()); }
// It can be called off, by going on or by an emergency stop.
{ const { cars: [c], run } = await field([[0.3, 'calm']]); await run(25); c.auto.finish(); c.auto.goOn(); assert.equal(c.auto.ending, false); await run(20); assert.ok(c.auto.driving && c.demo.v > 20); c.auto.finish(); c.auto.halt(); assert.ok(!c.auto.driving && !c.auto.ending); }
console.log('finish tests passed');
