// Run: node lights.test.mjs
import assert from 'node:assert/strict';
import { createLights } from './js/lights.js';
import { createDrive } from './js/drive.js';
import { LIGHT_BRAKE, LIGHT_HEAD, LIGHT_BLINK } from './protocol.js';

const DT = 0.02;
// from -> to with a rate; returns the states.
function run(l, from, rate, seconds, more = {}) { const all = []; let out = from; for (let i = 0; i < seconds / DT; i++) { out = Math.max(0, out - rate * DT); all.push(l.step(DT, { out, ...more })); } return all; }
const flips = (list, key) => list.reduce((n, s, i) => n + (i && s[key] !== list[i - 1][key] ? 1 : 0), 0);
{ const l = createLights(); assert.equal(l.step(DT, { out: 0 }).brake, true, 'it stands on the brake'); run(l, 0.6, 0, 1); const steady = run(l, 0.6, 0, 1); assert.ok(steady.every((s) => !s.brake && s.head && !s.blink), 'driving: only the head lights'); }
{ const l = createLights(); run(l, 0.9, 0, 1); assert.ok(run(l, 0.9, 0.12, 1).every((s) => !s.brake), 'a little less gas is no braking'); }
{ const l = createLights(); run(l, 0.9, 0, 1); const s = run(l, 0.9, 0.6, 1); assert.ok(s.slice(15).every((x) => x.brake), 'steady light'); assert.ok(flips(s, 'brake') <= 1); }
{ const l = createLights(); run(l, 1, 0, 1); const s = run(l, 1, 1.2, 0.7), n = flips(s, 'brake'); assert.ok(n >= 4 && n <= 8, `hard: it flashes, ${n}`); }
{ const l = createLights(); run(l, 0.8, 0, 1); const s = run(l, 0.8, 0, 0.6, { behind: true }); assert.equal(flips(s, 'head'), 3 + 0, 'two flashes'); assert.equal(flips(run(l, 0.8, 0, 2, { behind: true }), 'head') , 0, 'not all the time'); }
{ const l = createLights(); assert.ok(run(l, 0.4, 0, 0.2, { slow: true }).every((s) => s.blink)); }
// In the car's frame: Automodus used to show the brake light all the time.
{ const d = createDrive({ cfg: { mode: 'arcade', lights: true, raceLights: true, track: true }, now: () => 0 }), fl = () => d.packet()[14], h = d.hand('keys'); d.autopilot(0.6); for (let i = 0; i < 80; i++) d.tick(DT); assert.equal(fl() & LIGHT_BRAKE, 0); assert.ok(fl() & LIGHT_HEAD);
  d.autopilot(0.1, { down: 0.8 }); for (let i = 0; i < 15; i++) d.tick(DT); assert.ok(fl() & LIGHT_BRAKE); d.signal({ slow: true }); d.autopilot(0.4); for (let i = 0; i < 40; i++) d.tick(DT); assert.ok(fl() & LIGHT_BLINK); assert.equal(d.frame().lamps.blink, true);
  d.signal({ slow: false }); d.engine(false); for (let i = 0; i < 80; i++) d.tick(DT); assert.equal(fl() & (LIGHT_BRAKE | LIGHT_HEAD | LIGHT_BLINK), 0, 'engine off: dark'); void h; }
console.log('lights tests passed');
