// Run: node rivals.test.mjs
import assert from 'node:assert/strict';
import { speedLimit, standings } from './js/traffic.js';
import { createAutoCar } from './js/autocar.js';
import { createDemoCar, DEMO_CODES } from './js/demo-car.js';
import { buildTrack } from './js/track.js';

const L = 500, car = (s, v, o = {}) => ({ s, v, known: true, off: false, gone: false, ...o });
assert.equal(speedLimit(car(0, 80), [], L), Infinity); assert.equal(speedLimit(car(100, 80), [car(60, 80)], L), Infinity, 'behind does not matter');
assert.ok(speedLimit(car(0, 80), [car(200, 0)], L) > 150, 'far ahead'); assert.ok(speedLimit(car(0, 80), [car(40, 60)], L) < 60, 'too close: slower than the car ahead'); assert.equal(speedLimit(car(0, 40), [car(13, 0)], L), 0, 'bumper to bumper');
assert.ok(speedLimit(car(490, 80), [car(20, 50)], L) < 70, 'across start/finish'); assert.equal(speedLimit(car(0, 80), [car(200, 0, { known: false })], L), 36); assert.equal(speedLimit(car(0, 80), [car(300, 0, { off: true })], L), 42); assert.equal(speedLimit(car(0, 80), [car(20, 0, { gone: true })], L), Infinity);
assert.deepEqual(standings([{ key: 'a', laps: 1, s: 10, known: true }, { key: 'b', laps: 0, s: 400, known: true }, { key: 'c', laps: 1, s: 90, known: true }], L).map((c) => [c.key, c.gap]), [['c', 0], ['a', 80], ['b', 190]]);

// Three cars of different speed on one track for three minutes: nobody touches, all go round.
let t = 0; const track = buildTrack(DEMO_CODES), clock = { now: () => t * 1000, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {} };
const field = [[0.1, 'fast', 150], [0.45, 'calm', 128], [0.8, 'limit', 146]].map(([start, level, k]) => { const demo = createDemoCar({ start, motion: { k, u0: 0, lengths: {} }, clock }); return { demo, auto: createAutoCar({ transport: demo.transport, track, level, clock, now: () => t * 1000 }) }; });
for (const f of field) await f.auto.session.connect();
assert.ok(field.every((f) => f.auto.start()));
let closest = 1e9, reported = 1e9;
async function drive(seconds, each = () => {}) {
  for (let i = 0; i < seconds / 0.045; i++) {
    for (let k = 0; k < 3; k++) { t += 0.015; for (const f of field) f.auto.tick(0.015, field.filter((o) => o !== f).map((o) => o.auto.place)); }
    for (const f of field) { await f.auto.session.pump(); f.demo.tick(); }
    for (const a of field) for (const b of field) if (a !== b) { const d = Math.abs(a.demo.s - b.demo.s), g = Math.min(d, track.length - d); closest = Math.min(closest, g); }
    each(i);
  }
}
await drive(180);
assert.ok(closest > 11, `closest ${closest.toFixed(1)} cm between the middles, a car is 10 long`); assert.ok(field.every((f) => f.auto.laps > 15), field.map((f) => f.auto.laps).join()); void reported;
console.log(`three cars, 180 s: laps ${field.map((f) => f.auto.laps).join(', ')}, never closer than ${closest.toFixed(1)} cm`);
// One stops: the others wait behind it. Stop is stop for all.
field[1].auto.stop(); closest = 1e9; await drive(12); assert.ok(closest > 11, `standing car: ${closest.toFixed(1)}`); assert.ok(field.every((f) => Math.abs(f.demo.v) < 3), 'they wait');
field[1].auto.start(); await drive(12); assert.ok(field.some((f) => f.demo.v > 20), 'and go on'); for (const f of field) f.auto.halt(); await drive(2); assert.ok(field.every((f) => Math.abs(f.demo.v) < 1 && !f.auto.driving));
console.log('rivals tests passed');
