// Run: node track.test.mjs
import assert from 'node:assert/strict';
import { buildTrack, poseAt, trackSvg, isCurve, PIECES, START } from './js/track.js';
import { createScan, createLocator, FULL_SPEED_CM_S } from './js/locate.js';
import { DEFAULT_MOTION, fitMotion } from './js/motion.js';
import { createCalibration, createRecorder } from './js/calibration.js';
import { createDemoCar, DEMO_CODES } from './js/demo-car.js';
import { createDrive } from './js/drive.js';
import { DEFAULTS } from './js/settings.js';
import { describe, drive as encode, stepOf, TILE_NAMES } from './protocol.js';

const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg ?? ''} ${a} != ${b}`);

// ---- geometry ----
for (const c of Object.keys(PIECES)) assert.ok(TILE_NAMES[c], `name for ${c}`);
assert.deepEqual([0x02, 0x03, 0x06, 0x0a].map(isCurve), [false, true, true, false]);
{ const t = buildTrack([1, 4, 4, 4, 2, 4, 4, 4]);                     // the plain oval closes exactly
  near(t.gap, 0, 1e-6); near(t.angle, 0, 1e-6); assert.ok(t.closed); near(t.length, 2 * 43.301 + 2 * Math.PI * 37.5, 0.01);
  const p = poseAt(t, 43.301 + Math.PI * 37.5 / 2); near(p.h, Math.PI / 2, 0.02); near(p.x, 37.5, 0.5);   // a quarter into the right curve
  near(poseAt(t, 10, 5).x, 5, 1e-6, 'lateral is to the right'); near(poseAt(t, -1).s ?? 0, 0, 1);
  near(poseAt(t, t.length + 10).y, 10, 1e-6, 'the ring wraps'); assert.match(trackSvg(t).d, /^M.*Z$/); }
assert.ok(buildTrack([1, 3, 3, 3, 2, 3, 3, 3]).closed, 'left oval');
assert.ok(buildTrack([1, 9, 9, 9, 9, 9, 9, 2, 9, 9, 9, 9, 9, 9]).closed, 'wide oval');
assert.ok(buildTrack([1, 0x0c, 0x0c, 4, 4, 2, 4, 4, 4]).closed, 'two small curves are one standard curve');
near(buildTrack(DEMO_CODES).gap, 0, 1e-6, 'demo track, the hairpin fits exactly');
assert.equal(buildTrack([1, 4, 4, 4, 2, 4, 4]).closed, false); assert.equal(buildTrack([1, 2, 4, 4, 4, 2, 4, 4, 4]).closed, false);

// ---- scan and locate, against the demo car ----
const rig = (codes) => { const car = createDemoCar({ codes, sensors: false, clock: { setInterval() {}, clearInterval() {} } }); return car; };
async function linkOf(car, onPacket) { const l = await car.transport.request(); l.onData((b) => onPacket(describe(b))); return l; }

for (const codes of [DEMO_CODES, [1, 4, 4, 4, 2, 4, 4, 4], [1, 2, 2, 3, 3, 3, 2, 2, 2, 3, 3, 3]]) {
  const car = rig(codes), scan = createScan({ build: buildTrack });
  const link = await linkOf(car, (t) => scan.packet(t));
  await link.write(encode({ throttle: 0.24 }).bytes);
  for (let i = 0; i < 5000 && scan.state.phase !== 'done'; i++) car.tick();
  assert.equal(scan.state.phase, 'done'); assert.deepEqual(scan.state.codes, codes); assert.equal(scan.state.lap, 1);
}
// A lost piece: the lap does not close, the next one is measured again. Three bad laps fail.
const lap = (codes) => { const out = []; let c = 0; return (list = codes) => { for (const t of list) { c++; for (let i = 0; i < 5; i++) out.push({ tile: t, count: c & 0xff }); } return out.splice(0); }; };
{ const oval = [1, 4, 4, 4, 2, 4, 4, 4], next = lap(oval), scan = createScan({ build: buildTrack }), feed = (l) => l.forEach((t) => scan.packet(t));
  feed(next([2, 4])); assert.equal(scan.state.phase, 'search');
  feed(next(oval.slice(0, -1))); feed(next()); assert.equal(scan.state.lap, 2); feed(next([1, 4])); assert.equal(scan.state.phase, 'done'); assert.deepEqual(scan.state.codes, oval);
  const bad = createScan({ build: buildTrack }), n2 = lap([1, 4, 4]); for (let i = 0; i < 5; i++) n2().forEach((t) => bad.packet(t));
  assert.deepEqual([bad.state.phase, bad.state.reason], ['failed', 'gap']); }
// Unread packets inside a piece and off-track codes do not disturb; a counter that never steps is reported.
{ const scan = createScan({ build: buildTrack }); let c = 0;
  for (const t of [1, 4, 4, 4, 2, 4, 4, 4, 1, 4]) { c++; for (const x of [null, t, 0x00, t, null]) scan.packet({ tile: x, count: c }); }
  assert.equal(scan.state.phase, 'done');
  const dead = createScan({ build: buildTrack }); for (let k = 0; k < 4; k++) for (const t of [1, 4, 2, 4]) dead.packet({ tile: t, count: 7 });
  assert.deepEqual([dead.state.phase, dead.state.reason], ['failed', 'counter']); }

// The locator stays close to the true place, also when the real speed is 20 % off its model, and recovers.
for (const factor of [1, 0.8]) {
  const car = rig(DEMO_CODES), loc = createLocator(car.track), dt = 0.045;
  const link = await linkOf(car, (t) => loc.packet(t));
  await link.write(encode({ throttle: 0.5 * factor }).bytes);
  let worst = 0, sum = 0, n = 0;
  for (let i = 0; i < 1200; i++) {
    car.tick(); loc.advance(dt, 0.5, 0);
    if (i < 500) continue;
    const d = Math.abs(loc.pose().s - car.s), e = Math.min(d, car.track.length - d); worst = Math.max(worst, e); sum += e; n++;
  }
  assert.ok(loc.pose().known); assert.ok(sum / n < 5, `mean ${sum / n}`); assert.ok(worst < 14, `worst ${worst}`);
  if (factor < 1) near(loc.pose().scale, factor, 0.08, 'learned speed scale');
  console.log(`locator, car at ${factor * 100} % of the model speed: mean ${(sum / n).toFixed(1)} cm, worst ${worst.toFixed(1)} cm`);
}
// Unknown at first; start/finish or a unique row of codes gives the place; steering moves the car sideways.
{ const t = buildTrack(DEMO_CODES), loc = createLocator(t); let c = 0; const on = (code) => { c++; loc.packet({ tile: code, count: c }); };
  assert.equal(loc.pose().known, false); on(2); assert.equal(loc.pose().known, false);
  on(START); loc.advance(0.02, 0, 0); assert.ok(loc.pose().known); assert.equal(loc.pose().piece, 0);
  on(6); assert.equal(loc.pose().piece, 1); on(2); on(2); assert.equal(loc.pose().piece, 3);
  for (let i = 0; i < 100; i++) loc.advance(0.02, 0.5, 1); near(loc.pose().lateral, 7, 0.1);
  const mid = createLocator(t); let k = 0; for (const code of [4, 4, 3]) mid.packet({ tile: code, count: ++k }); assert.equal(mid.pose().piece, 10); }

// ---- autopilot in the drive core ----
for (const mode of ['arcade', 'real']) {
  const d = createDrive({ cfg: { ...DEFAULTS, mode, track: false, assist: 0x62 }, now: () => 0 }), h = d.hand('touch'), tilt = d.hand('tilt', { priority: -1 });
  d.autopilot(0.24); let f = d.tick(0.02); near(f.out, 0.024, 1e-9, 'starts gently'); for (let i = 0; i < 20; i++) f = d.tick(0.02); near(f.out, 0.24, 1e-9); assert.ok(f.auto);
  assert.deepEqual([f.bytes[10], f.bytes[14] & 0xa0], [0x22, 0x20], 'lane assist and track mode forced on');
  tilt.wheel(0.5); f = d.tick(0.02); assert.ok(f.auto, 'tilt does not end it'); assert.equal(f.bytes[7], 0);
  h.pedal(-0.5); assert.equal(d.tick(0.02).auto, false, 'the brake takes over'); h.pedal(null);
  d.halt('y'); d.autopilot(0.24); for (let i = 0; i < 20; i++) d.tick(0.02);
  d.autopilot(0); f = d.tick(0.02); assert.ok(f.auto && f.out > 0.2, 'rolls out'); for (let i = 0; i < 20; i++) f = d.tick(0.02); assert.deepEqual([f.auto, f.out], [false, 0]);
  d.autopilot(0); assert.equal(d.tick(0.02).auto, false, '0 does not start it');
  d.autopilot(0.24); d.halt('x'); f = d.tick(0.02); assert.deepEqual([f.auto, f.out], [false, 0]);
  d.engine(false); d.autopilot(0.24); assert.equal(d.tick(0.02).auto, false, 'not with the engine off');
}
// ---- calibration: a car that is slower than the model, needs some throttle to move and cuts the curves ----
const REAL = { k: 128, u0: 0.05, lengths: { 0x03: 0.93, 0x04: 0.93, 0x06: 0.96 } };
async function calibrate(options) {
  const car = createDemoCar({ clock: { setInterval() {}, clearInterval() {} }, motion: REAL, tau: 0.2, ...options }), loc = createLocator(car.track, 0), cal = createCalibration(car.track), d = createDrive({ cfg: { ...DEFAULTS }, now: () => 0 }), rec = createRecorder({ max: 50, now: () => 0 });
  let t = 0, done = false, u = 0, fastest = 0; const link = await linkOf(car, (p) => { const at = loc.packet(p); rec.add(p.raw, d.packet(), loc.pose()); done ||= cal.packet(t, at); });
  for (let i = 0; i < 20000 && !done; i++) { d.autopilot(cal.speed); for (let k = 0; k < 3; k++) { u = stepOf(d.tick(0.015).out) / 127; loc.advance(0.015, u, 0); cal.throttle(u); } fastest = Math.max(fastest, u); await link.write(d.packet()); car.tick(); t += 0.045; }
  assert.ok(done); near(fastest, 0.32, 0.005, 'hairpin: slower laps'); assert.equal(rec.length, 50); assert.equal(JSON.parse(rec.json({ track: [1] })).rows[0][1].length, 40);
  return { ...cal.result(), t };
}
{ const r = await calibrate(); assert.ok(r.motion, r.reason); near(r.motion.k, 128, 5); near(r.motion.u0, 0.05, 0.02); near(r.motion.lengths[0x04], 0.93, 0.04); assert.ok(r.error < 0.05);
  console.log(`calibration: ${r.t.toFixed(0)} s, k ${r.motion.k}, u0 ${r.motion.u0}, spread ${(r.error * 100).toFixed(1)} %`);
  // With it the place is better than without, also with wild throttle and late radio.
  const errorOf = async (motion, sensors = false) => {
    const car = createDemoCar({ clock: { setInterval() {}, clearInterval() {} }, motion: REAL, tau: 0.2, sensors }), loc = createLocator(car.track, null, { motion }), q = [], rnd = ((s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; })(5);
    const link = await car.transport.request(); link.onData((b) => q.push([3, b.slice()])); let u = 0.3, sum = 0, n = 0;
    for (let i = 0; i < 3000; i++) { if (i % 25 === 0) u = 0.15 + rnd() * 0.7; await link.write(encode({ throttle: u }).bytes); car.tick(); for (let k = 0; k < 3; k++) { q.forEach((p) => p[0]--); while (q[0]?.[0] < 0) loc.packet(describe(q.shift()[1])); loc.advance(0.015, u, 0); } if (i > 600) { const e = Math.abs(loc.pose().s - car.s); sum += Math.min(e, car.track.length - e); n++; near(loc.pose().v, car.v, 25); } }
    return sum / n; };
  const plain = await errorOf(DEFAULT_MOTION), fitted = await errorOf(r.motion), measured = await errorOf(DEFAULT_MOTION, true); assert.ok(fitted < plain && fitted < 2.5, `${plain} ${fitted}`); assert.ok(measured < 3.5, `the speed model is a fifth off here: ${measured}`); console.log(`place with changing throttle: ${plain.toFixed(1)} cm, calibrated ${fitted.toFixed(1)} cm, with speed sensor ${measured.toFixed(1)} cm`); }
// Sensors: a packet of our car on a right hand curve (recorded 25.12.2026).
{ const p = describe(Uint8Array.from('af 01 9a f9 00 00 00 00 00 d5 95 36 04 00 11 00 32 00 48'.split(' '), (h) => parseInt(h, 16)));
  near(p.speed, 58.9, 0.1); near(p.accel.up, 1.03, 0.01); near(p.accel.right, 0.07, 0.01); assert.deepEqual([p.count, p.tile], [54, 4]);
  assert.equal(describe(new Uint8Array(20)).accel, null, 'nothing but zeros is no sensor'); }
assert.equal(fitMotion([]).reason, 'few');
// Missed pieces and rolling backwards keep the place.
{ const t = buildTrack(DEMO_CODES), loc = createLocator(t, 2); loc.packet({ tile: 2, count: 5 }); for (let i = 0; i < 40; i++) loc.advance(0.02, 0.5, 0); loc.packet({ tile: 2, count: 7 }); assert.equal(loc.pose().piece, 4);
  assert.equal(loc.next().code, 0x04); for (let i = 0; i < 60; i++) loc.advance(0.02, -0.4, 0); loc.packet({ tile: 2, count: 8 }); assert.equal(loc.pose().piece, 3); }
assert.ok(FULL_SPEED_CM_S > 100);
console.log('track tests passed');

// Spinning wheels: they turn much more than the piece is long. (Above 80 cm/s that is a piece read late or not at all, see below.)
{ const loc = createLocator(buildTrack(DEMO_CODES), 2), on = (count, speed, n) => { let at; for (let i = 0; i < n; i++) { at = loc.packet({ tile: 2, count, speed }); loc.advance(0.045, 0.4, 0); } return at; }; const step = (count, speed) => loc.packet({ tile: 2, count, speed }).slipped;
  on(1, 60, 5); step(2, 60); on(2, 60, 15); assert.equal(step(3, 60), false); on(3, 70, 26); assert.equal(step(4, 60), true); }

// A piece that the sensor did not read at high speed: the counter steps once, the wheels have rolled two pieces and the code is
// the one after next. Where the codes are the same it may have been read late as well: pose().ahead then says how much farther on it
// may be. Both are from recordings of 25.12.2026 (90 + 37 cm at pieces 13 and 14, 81 + 14 cm at pieces 24 and 0).
{ const ring = buildTrack([1, 2, 3, 4, 4, 2, 2, 4, 4, 2, 2, 2, 2, 2, 2, 3, 4, 4, 2, 4, 2, 4, 2, 2, 2]), n = ring.codes.length;
  const run = (from, hidden, spin = 1) => { const loc = createLocator(ring, from), got = []; let count = 5, way = 0, idx = from, lost = false; const send = (tile) => { const at = loc.packet({ tile, count: count & 0xff, speed: 165 * spin }); if (at.entered) got.push(at); lost ||= !loc.pose().known; };
    for (let i = 0; i < 240; i++) { loc.advance(0.01, 1, 0); way += 1.65; if (way >= ring.lengths[idx]) { way -= ring.lengths[idx]; idx = (idx + 1) % n; if (idx !== hidden) count++; } send(idx === hidden ? ring.codes[(idx + n - 1) % n] : ring.codes[idx]); } return { got, lost, right: loc.pose().piece === idx }; };
  // hidden: not read. slow: read so many cm late. ahead: what the locator says while the car is on the piece.
  const drive = ({ hidden = null, slow = null, cm = 0 }) => { const loc = createLocator(ring, 9), seen = {}, got = []; let count = 5, way = 0, idx = 9, read = 9; for (let i = 0; i < 190; i++) { loc.advance(0.01, 1, 0); way += 1.65; if (way >= ring.lengths[idx]) { way -= ring.lengths[idx]; idx++; } const next = idx > read && idx !== hidden && !(idx === slow && way < cm); if (next) { read = idx; count++; } const at = loc.packet({ tile: ring.codes[read], count, speed: 165 }); if (at.entered) got.push(at); const p = loc.pose(); seen[idx] = Math.max(seen[idx] ?? 0, ring.starts[idx] + way - p.s - p.ahead); if (idx === 16) break; } return { loc, seen, got }; };
  const good = drive({}); assert.ok(good.got.every((g) => !g.unsure && !g.slipped && !g.skipped.length)); assert.equal(good.loc.pose().ahead, 0);
  for (const hidden of [12, 13, 14]) { const { seen, got, loc } = drive({ hidden }); assert.equal(loc.pose().piece, 16); assert.deepEqual(got.flatMap((g) => g.skipped).length, 1, `piece ${hidden} not read`); assert.ok(got.every((g) => !g.slipped)); assert.ok(seen[14] < 22, `it brakes in time: ${seen[14]}`); }
  { const { seen, got, loc } = drive({ slow: 12, cm: 36 }); assert.equal(loc.pose().piece, 16); assert.ok(got.some((g) => g.unsure)); assert.ok(got.every((g) => !g.slipped && !g.skipped.length), 'read late, none is missing'); assert.ok(seen[13] < 22 && seen[14] < 14, `${seen[13]} ${seen[14]}`); assert.equal(loc.pose().ahead, 0); }
  const missed = run(21, 0); assert.deepEqual(missed.got.flatMap((g) => g.skipped), [0]); assert.ok(!missed.lost && missed.right, 'start/finish not read: it still knows where it is'); assert.ok(missed.got.every((g) => !g.slipped), 'and does not take it for wheels that spin');
  assert.deepEqual(run(21, null).got.flatMap((g) => g.skipped), []); const spun = run(9, null, 1.8); assert.deepEqual(spun.got.slice(0, 4).flatMap((g) => g.skipped), []); assert.ok(!spun.lost); }
