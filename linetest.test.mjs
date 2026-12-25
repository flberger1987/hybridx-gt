// Run: node linetest.test.mjs
import assert from 'node:assert/strict';
import { createLineTest, PUSH } from './js/linetest.js';
import { createLocator } from './js/locate.js';
import { createPilot, racingLine } from './js/pilot.js';
import { createDrive } from './js/drive.js';
import { createDemoCar } from './js/demo-car.js';
import { DEFAULT_MOTION } from './js/motion.js';
import { DEFAULTS } from './js/settings.js';
import { buildTrack } from './js/track.js';
import { describe, stepOf } from './protocol.js';

const CODES = [1, 2, 3, 4, 4, 2, 2, 4, 4, 2, 2, 2, 2, 2, 2, 3, 4, 4, 2, 4, 2, 4, 2, 2, 2];
// A simulated car that full steering moves `across` cm to the side.
async function measure(across) {
  const car = createDemoCar({ codes: CODES, across, clock: { setInterval() {}, clearInterval() {} } }), loc = createLocator(car.track), d = createDrive({ cfg: { ...DEFAULTS }, now: () => 0 }), pilot = createPilot(car.track, { level: 'calm', motion: DEFAULT_MOTION, tune: { learn: false } }), test = createLineTest(car.track), link = await car.transport.request(); let t = 0, last = null;
  link.onData((b) => { const p = describe(b), a = loc.packet(p); test.packet(p.speed, a, 0.045); if (a.entered && a.piece !== null) { pilot.piece(a.piece, last === null ? null : t - last, t); last = t; } });
  for (; t < 400 && !test.done; t += 0.045) { for (let k = 0; k < 3; k++) { const c = pilot.drive(loc.pose()); d.autopilot(c.throttle, { up: 0.55, down: 1.7, steer: test.steer }); const f = d.tick(0.015); loc.advance(0.015, stepOf(f.out) / 127, f.sentSteer); } await link.write(d.packet()); car.tick(); }
  return { ...test.result, t, rows: test.rows };
}
for (const real of [4, 7]) { const r = await measure(real); assert.ok(Math.abs(r.across - real) < 1.2, `${real} cm: ${r.across} +- ${r.error}`); assert.equal(r.rows.length, 12); console.log(`steering moves it ${real} cm: measured ${r.across} +- ${r.error} cm in ${r.t.toFixed(0)} s`); }
{ const r = await measure(0); assert.equal(r.across, null, `steering without effect: ${r.measured} +- ${r.error}`); }

// ---- The pilot uses the line only when it is measured ----
{ const track = buildTrack(CODES), of = (across, more = {}) => createPilot(track, { level: 'fast', motion: DEFAULT_MOTION, across, ...more }), wide = (p) => Math.max(...p.plan.map((q) => Math.abs(q.offset)));
  assert.equal(wide(of(null)), 0); assert.ok(wide(of(5)) > 1 && wide(of(5)) <= 2.001); assert.ok(wide(of(1.5)) <= 1.36, 'not further than the steering reaches');
  const best = (across) => of(across, { grip: CODES.map(() => 9) }).lapTime; assert.ok(best(5) < best(null) - 0.2, `${best(5)} ${best(null)}`); assert.ok(of(5).lapTime > best(null) - 0.1, 'and it starts carefully');
  const p = of(5); p.piece(1, null, 0); p.piece(2, null, 1); const s = p.plan.map((_, i) => p.drive({ known: true, s: i * 3, v: 80, scale: 1, piece: 0 }).steer); assert.ok(Math.max(...s) > 0.15 && Math.min(...s) < -0.15 && Math.max(...s.map(Math.abs)) <= 0.45);
  const l = racingLine(track, 3), steps = l.offset.map((e, i) => Math.abs(l.offset[(i + 1) % l.n] - e)); assert.ok(Math.max(...steps) < 0.1 * 3.2 + 1e-6, 'the car can follow it'); }
console.log('linetest tests passed');
