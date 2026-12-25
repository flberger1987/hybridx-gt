// Run: node pilot.test.mjs
import assert from 'node:assert/strict';
import { buildTrack, isCurve } from './js/track.js';
import { createLocator } from './js/locate.js';
import { createPilot, racingLine, LEVELS } from './js/pilot.js';
import { createOffTrack } from './js/offtrack.js';
import { createDemoCar, DEMO_CODES } from './js/demo-car.js';
import { DEFAULT_MOTION } from './js/motion.js';
import { createDrive } from './js/drive.js';
import { DEFAULTS } from './js/settings.js';
import { describe, stepOf, CM_S_PER_STEP } from './protocol.js';

// ---- off the track ----
{ const o = createOffTrack(), on = (tile, count, n = 1) => { for (let i = 0; i < n; i++) { o.packet({ tile, count }, 0.045); o.advance(0.045, 60); } return o.state; };
  assert.equal(on(2, 1, 5), null); assert.equal(on(0, 1, 4), null, 'a short gap'); assert.equal(on(2, 1, 2), null);
  assert.equal(on(0, 1, 8), 'code'); assert.equal(on(2, 1, 2), 'code', 'one reading is not enough'); assert.equal(on(2, 1, 2), null, 'back on the track');
  assert.equal(on(null, 1, 6), null); assert.equal(on(null, 1, 20), 'silence', 'driving, but nothing is read'); assert.equal(on(4, 2, 3), null);
  assert.equal(on(4, 2, 30), null); assert.equal(on(4, 2, 20), 'stale', 'the last code stays, but no new piece comes'); assert.equal(on(4, 2, 9), 'stale'); assert.equal(on(4, 3, 3), null);
  const lifted = (up) => { for (let i = 0; i < 12; i++) o.packet({ tile: 4, count: 3, accel: { ahead: 0, right: 0, up } }, 0.03); return o.state; }; assert.equal(lifted(1), null); assert.equal(lifted(0.3), 'lifted'); assert.equal(lifted(1), null);
  for (let i = 0; i < 200; i++) { o.packet({ tile: null, count: 2 }, 0.045); o.advance(0.045, 0); } assert.equal(o.state, null, 'standing still is fine');
  o.reset(2); assert.equal(on(0, 3, 20), null, 'just put back: time to find the first code'); assert.equal(on(2, 3, 2), null); assert.equal(on(0, 3, 8), 'code', 'after that as strict as ever');
  const floor = createOffTrack(); for (let i = 0; i < 200; i++) { floor.packet({ tile: null, count: 0 }, 0.045); floor.advance(0.045, 80); } assert.equal(floor.state, null, 'never was on a track'); }

// ---- the plan ----
const demo = buildTrack(DEMO_CODES);
const home = buildTrack([1, 2, 3, 4, 4, 2, 2, 4, 4, 2, 2, 2, 2, 2, 2, 3, 4, 4, 2, 4, 2, 4, 2, 2, 2]);       // a real layout
{ const free = racingLine(home, 3.5), centre = racingLine(home, 0), hard = (l) => Math.sqrt(l.bend.reduce((s, b) => s + b * b, 0) / l.n);
  assert.ok(free.offset.every((e) => Math.abs(e) <= 3.5)); assert.ok(centre.offset.every((e) => e === 0)); assert.ok(hard(free) < hard(centre) * 0.95, 'the line bends less than the lane');
  assert.ok(free.offset.some((e) => e > 1.5) && free.offset.some((e) => e < -1.5), 'it uses both sides'); }
{ const at = (level) => createPilot(demo, { level, motion: DEFAULT_MOTION }); const [calm, fast, limit] = Object.keys(LEVELS).map(at);
  assert.ok(calm.lapTime > fast.lapTime); assert.ok(calm.plan.every((p) => p.offset === 0));
  // No level starts quicker through a curve than the proven one: they all feel their way up.
  { const slow = (p) => Math.min(...p.plan.map((q) => q.v)); assert.ok(slow(calm) < slow(fast) && slow(limit) <= slow(fast) * 1.05, `${slow(calm)} ${slow(fast)} ${slow(limit)}`); const most = Object.keys(LEVELS).map((level) => slow(createPilot(demo, { level, motion: DEFAULT_MOTION, grip: demo.codes.map(() => 9) }))); assert.ok(most[0] < most[1] && most[1] < most[2] && most[2] < slow(fast) * 1.25, `${most}`); }
  for (const p of [calm, fast, limit]) { const v = p.plan.map((q) => q.v), n = v.length; assert.ok(Math.min(...v) >= 31); assert.ok(p.plan.every((q) => q.rate <= 0.85 && q.rate >= -1.65), 'inside the limits of the tyres');
    const slow = v.indexOf(Math.min(...v)), piece = Math.floor(slow / n * demo.length); assert.ok(isCurve(demo.codes[demo.starts.findLastIndex((s) => s <= piece)]), 'slowest in a curve'); }
  // Without a place it only creeps.
  assert.deepEqual(fast.drive({ known: false }), { throttle: 0.24, steer: 0 });
  const pose = { known: true, s: 200, v: 0, scale: 1 }; assert.equal(fast.drive(pose).throttle, 0.26, 'gently from standstill'); fast.piece(4, null, 1); fast.piece(5, 0.5, 2); assert.ok(fast.drive({ ...pose, v: 60 }).throttle > 0.35);
  assert.ok(fast.drive({ ...pose, v: 60 }, 0.18).throttle < fast.drive({ ...pose, v: 60 }).throttle * 0.8, 'sliding: less gas'); }

// ---- it drives and learns: a car that leaves the track when it takes a curve too fast ----
function lapRun(level, holds, seconds) {
  const car = createDemoCar({ clock: { setInterval() {}, clearInterval() {} } }), loc = createLocator(car.track), d = createDrive({ cfg: { ...DEFAULTS }, now: () => 0 }), pilot = createPilot(car.track, { level, motion: DEFAULT_MOTION }), off = createOffTrack();
  let t = 0, last = null, slips = [], times = [], write, lost = false;
  return car.transport.request().then(async (link) => {
    link.onData((b) => { const p = describe(b), a = loc.packet(p); off.packet(p, 0.045); if (a.entered && a.piece !== null) { const lap = pilot.piece(a.piece, last === null ? null : t - last, t); last = t; if (lap) times.push(lap.time); } });
    for (let i = 0; i < seconds / 0.045; i++) {
      for (let k = 0; k < 3; k++) { const c = pilot.drive(loc.pose()); d.autopilot(c.throttle, { up: 0.55, down: 1.7, steer: c.steer }); const f = d.tick(0.015); loc.advance(0.015, stepOf(f.out) / 127, f.sentSteer); }
      await link.write(d.packet()); car.tick(); t += 0.045;
      const piece = car.track.starts.findLastIndex((s) => s <= car.s), bend = Math.abs(car.track.points.find((p) => p.piece === piece && p.s > car.track.starts[piece] + car.track.lengths[piece] * 0.6).h - car.track.points.find((p) => p.piece === piece).h) / (car.track.lengths[piece] * 0.6);
      const need = (car.v / 100) ** 2 * bend * 100; if (need > holds && !lost) { slips.push(piece); pilot.slip(piece); lost = true; } if (need < holds * 0.7) lost = false;
    }
    return { pilot, times, slips, t };
  });
}
{ const r = await lapRun('fast', 99, 90); assert.ok(r.times.length > 6, `${r.times.length} laps`); assert.equal(r.slips.length, 0); assert.ok(r.times.at(-1) < r.times[0] * 0.97, `${r.times[0]} -> ${r.times.at(-1)}`); assert.ok(r.pilot.percent > 115);
  console.log(`pilot fast: lap ${r.times[0].toFixed(2)} s -> ${r.times.at(-1).toFixed(2)} s after ${r.times.length} laps`); }
{ const r = await lapRun('limit', 1.7, 240), half = Math.floor(r.slips.length / 2); assert.ok(r.slips.length > 0 && r.slips.length < 14, `${r.slips.length} slips`); const late = createPilot(demo, { level: 'limit', motion: DEFAULT_MOTION, grip: r.pilot.grip });
  assert.equal(late.percent, r.pilot.percent, 'what it learned can be kept'); assert.ok(r.times.at(-1) < r.times[0] * 1.02); void half; console.log(`pilot limit: ${r.slips.length} slips in ${r.times.length} clean laps, best ${r.pilot.best.toFixed(2)} s`); }
// ---- what the sensor feels: a piece where the car is pushed out gets no quicker, others do ----
{ const p = createPilot(home, { level: 'limit', motion: DEFAULT_MOTION }); let t = 0; const lap = (push) => { for (let i = 0; i < home.codes.length; i++) { p.piece(i, null, t); p.drive({ known: true, s: home.starts[i] + 5, piece: i, v: 80, scale: 1 }, i === 3 ? push : 0.05); t += 0.4; } };
  for (let k = 0; k < 5; k++) lap(0.2); assert.equal(p.grip[3], 1, 'held'); assert.ok(p.grip[8] > 1.05, `${p.grip[8]}`); lap(0.3); lap(0.05); assert.ok(p.grip[3] < 1, 'less'); }
// ---- another car lies beside the track: slow down, but not hard, least of all in a curve ----
{ const p = createPilot(home, { level: 'fast', motion: DEFAULT_MOTION }); p.piece(1, null, 0); p.piece(2, null, 1); const at = (i, v, cap) => v / DEFAULT_MOTION.k - p.drive({ known: true, s: home.starts[i] + home.lengths[i] / 2, piece: i, v, scale: 1 }, 0, cap).throttle;
  const straight = at(12, 95, 42), bend = at(8, 72, 30); assert.ok(straight > 0.15 && straight <= 0.2001, `${straight}`); assert.ok(bend > 0.03 && bend < straight * 0.9, `${bend}`); }
console.log('pilot tests passed');
