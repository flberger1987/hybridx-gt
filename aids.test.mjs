// Run: node aids.test.mjs
import assert from 'node:assert/strict';
import { createAids, AID_PRESETS, CURVE_TIGHTNESS } from './js/aids.js';
import { createDrive } from './js/drive.js';
import { TILE_NAMES } from './protocol.js';

const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg ?? ''} ${a} != ${b}`);
const OFF = { aids: 'off', curveSpeed: 1, track: true };

// Off, unknown and missing presets change nothing.
for (const cfg of [OFF, { track: true }, { aids: 'nope', track: true }]) {
  const a = createAids();
  for (const v of [1, -0.5, 0.3, 0]) { near(a.gas(v, 0, cfg), v); near(a.steer(v, 0, cfg), v); }
}

for (const aids of ['sport', 'comfort', 'kids']) {
  const cfg = { aids, curveSpeed: 1, track: true }, p = AID_PRESETS[aids], a = createAids();
  // Gas rises with the limited rate, never over the top limit, and never between two ticks.
  assert.equal(a.gas(1, 0, cfg), 0);
  near(a.gas(1, 0.02, cfg), p.gasRate * 0.02);
  let g = 0; for (let i = 0; i < 200; i++) { const n = a.gas(1, 0.02, cfg); assert.ok(n >= g); g = n; }
  near(g, p.maxGas, aids);
  // Letting go slows down with the limited rate: at once, the driven wheels would lock. The brake is quicker.
  near(a.gas(0, 0, cfg), g, 'nothing between two ticks'); near(a.gas(0, 0.02, cfg), g - p.fallRate * 0.02);
  near(a.gas(g / 2, 0.02, cfg), g - p.fallRate * 0.04, 'easing off too');
  const before = a.gas(g, 1, cfg); near(a.gas(-1, 0.02, cfg), before - p.brakeRate * 0.02);
  assert.ok(p.brakeRate > p.fallRate);
  let t = 0; while (a.gas(0, 0.02, cfg) > 0) t += 0.02; near(a.gas(0, 0.02, cfg), 0); assert.ok(t > 0.4 && t < 1, `stops in ${t} s`); assert.ok(p.fallRate <= 1.2 && p.brakeRate <= 1.3, 'more would lock the wheels');
  // Brake held: to standstill, then backwards, never a jump over zero.
  for (let i = 0; i < 200; i++) a.gas(1, 0.02, cfg);
  let last = a.gas(1, 0.02, cfg); for (let i = 0; i < 100; i++) { const n = a.gas(-0.5, 0.02, cfg); assert.ok(last - n <= Math.max(p.brakeRate, p.gasRate) * 0.02 + 1e-9 && n <= last); last = n; }
  near(last, -Math.min(0.5, p.maxGas));
  // Full lock stays reachable at standstill, is smaller at speed, symmetric, and rate limited.
  const s = createAids(); near(s.steer(1, 0.02, cfg), Math.min(1, p.steerRate * 0.02));
  for (let i = 0; i < 100; i++) s.steer(1, 0.02, cfg);
  near(s.steer(1, 0.02, cfg), 1);
  for (let i = 0; i < 200; i++) s.gas(1, 0.02, cfg);
  let r = 0, l = 0; for (let i = 0; i < 100; i++) r = s.steer(1, 0.02, cfg);
  for (let i = 0; i < 100; i++) l = s.steer(-1, 0.02, cfg);
  assert.ok(r < 1 && r > 0.5); near(l, -r);
  // Fine around the centre.
  const c = createAids(); let m = 0; for (let i = 0; i < 100; i++) m = c.steer(0.3, 0.02, cfg); assert.ok(m > 0 && m < 0.3);
}

// Curves: only with Track on, only curve codes, tighter pieces are slower, and the cap ends on a straight.
{ const cfg = { aids: 'off', curveSpeed: 0.7, track: true }, a = createAids();
  a.tile(0x02); near(a.gas(1, 0, cfg), 1); assert.equal(a.inCurve(cfg), false);
  a.tile(0x03); near(a.gas(1, 0, cfg), 0.7); assert.equal(a.inCurve(cfg), true);
  near(a.gas(0.4, 0, cfg), 0.4, 'slower than the cap is left alone');
  near(a.gas(-0.5, 0, cfg), -0.5, 'reverse is not capped');
  a.tile(0x05); const hairpin = a.gas(1, 0, cfg); a.tile(0x08); const big = a.gas(1, 0, cfg);
  assert.ok(hairpin < 0.7 && big > 0.7 && big < 1);
  near(a.gas(1, 0, { ...cfg, track: false }), 1); near(a.gas(1, 0, { ...cfg, curveSpeed: 1 }), 1);
  // A read gap keeps the cap; after a second without a code it ends.
  a.tile(0x04); a.advance(0.5); a.tile(null); near(a.gas(1, 0, cfg), 0.7); a.advance(0.6); near(a.gas(1, 0, cfg), 1);
  a.tile(0x04); near(a.gas(1, 0, cfg), 0.7); a.tile(0x02); near(a.gas(1, 0, cfg), 1); }
// On a scanned track the car slows down before the curve, just as hard as when the gas is let go.
{ const cfg = { aids: 'sport', curveSpeed: 0.6, track: true }, a = createAids(), p = AID_PRESETS.sport;
  a.tile(0x02); for (let i = 0; i < 100; i++) { a.tile(0x02); a.gas(1, 0.02, cfg); }
  let gap = 0.6, v = 1, slowed = false; a.ahead({ code: 0x04, gap });
  while (gap > 0) { a.tile(0x02); a.ahead({ code: 0x04, gap }); const n = a.gas(1, 0.02, cfg); assert.ok(v - n <= p.fallRate * 0.02 + 1e-9); slowed ||= n < 1; v = n; gap -= v * 0.02; }
  assert.ok(slowed && v < 0.64 && v > 0.55, `${v} at the curve`);
  a.ahead(null); near(a.gas(1, 1, cfg), 1); a.ahead({ code: 0x04, gap: 5 }); near(a.gas(1, 0.02, cfg), 1, 'far away'); }
// Off the track or spinning: gentle gas and full lock, until a piece is read or the time is over.
{ const cfg = { aids: 'sport', curveSpeed: 1, track: true }, run = (a, n = 200) => { let g; for (let i = 0; i < n; i++) g = a.gas(1, 0.02, cfg); return g; };
  const a = createAids(); a.tile(0x02); near(run(a), 1);
  a.tile(0x00); a.advance(0.1); assert.equal(a.recovering(cfg), false, 'a short gap is nothing'); a.tile(0x02);
  a.tile(0x00); a.advance(0.3); assert.ok(a.recovering(cfg)); near(run(a), 0.4);
  let s = 0; for (let i = 0; i < 100; i++) s = a.steer(1, 0.02, cfg); near(s, 1, 'full lock');
  a.tile(0x02); assert.equal(a.recovering(cfg), false); near(run(a), 1);
  a.spin(); assert.ok(a.recovering(cfg)); a.advance(4.1); assert.equal(a.recovering(cfg), false);
  a.tile(0x00); a.advance(0.3); a.advance(4.1); assert.equal(a.recovering(cfg), false, 'free again although still off the track');
  a.spin(); assert.equal(a.recovering({ ...cfg, track: false }), false); assert.equal(a.recovering({ ...cfg, aids: 'off' }), false); }
for (const code of Object.keys(CURVE_TIGHTNESS)) assert.match(TILE_NAMES[code], /kurve|Haarnadel/i);

// ---- in the drive core ----
const thr = (d) => ((d.packet()[6] - 0xdf + 384) % 256) - 128;
const base = { gearbox: 'auto', lights: true, blink: false, aids: 'sport', curveSpeed: 0.6 };
{ const d = createDrive({ cfg: { ...base, mode: 'arcade', track: true }, now: () => 0 }), h = d.hand('touch');
  h.pedal(1); assert.equal(thr(d), 0); for (let i = 0; i < 50; i++) d.tick(0.02); assert.equal(thr(d), 127);
  d.tile(0x03); d.tick(0.02); assert.equal(thr(d), Math.round((1 - AID_PRESETS.sport.fallRate * 0.02) * 127), 'no hard stop in the curve');
  for (let i = 0; i < 40; i++) d.tick(0.02); assert.equal(thr(d), Math.round(0.6 * 127)); assert.equal(d.frame().curve, true);
  near(d.frame().out, 0.6, 'the gauge shows what the car gets');
  h.wheel(1); assert.equal(d.frame().steer, 1, 'the control on screen follows the thumb');
  h.pedal(null); d.tick(0.02); assert.ok(thr(d) > 60, 'off the gas: rolls out'); for (let i = 0; i < 30; i++) d.tick(0.02); assert.equal(thr(d), 0);
  h.pedal(1); d.tick(0.02); d.halt('x', { now: true }); assert.equal(thr(d), 0); assert.equal(d.packet()[7], 0); }
// Realistic: the simulation slows down with the car, so nothing jumps when the curve ends.
{ const d = createDrive({ cfg: { ...base, mode: 'real', track: true }, now: () => 0 }), h = d.hand('touch');
  h.pedal(1); for (let i = 0; i < 1500; i++) d.tick(0.02);
  const fast = d.frame().out; assert.ok(fast > 0.7, `fast ${fast}`);
  for (let i = 0; i < 40; i++) { d.tile(0x03); d.tick(0.02); near(d.sim.v, d.frame().out); } near(d.frame().out, 0.6);
  d.tile(0x02); d.tick(0.02); assert.ok(d.frame().out < 0.65, 'accelerates again from the curve speed'); }

console.log('aids tests passed');
