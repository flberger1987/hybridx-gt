// Run: node tuning.test.mjs
import assert from 'node:assert/strict';
import { buildTrack } from './js/track.js';
import { createPilot, TUNE } from './js/pilot.js';
import { createLapData } from './js/lapdata.js';
import { createTuner } from './js/tuner.js';
import { DEFAULT_MOTION } from './js/motion.js';

const track = buildTrack([1, 2, 3, 4, 4, 2, 2, 4, 4, 2, 2, 2, 2, 2, 2, 3, 4, 4, 2, 4, 2, 4, 2, 2, 2]);
// Every value does what it says, at once.
{ const p = createPilot(track, { level: 'calm', motion: DEFAULT_MOTION }), base = p.lapTime, vmax = () => Math.max(...p.plan.map((q) => q.v)), vmin = () => Math.min(...p.plan.map((q) => q.v)), hard = () => Math.min(...p.plan.map((q) => q.rate));
  const top = vmax(), slow = vmin(), brake = hard();
  p.retune({ grip: 1.3 }); assert.ok(vmin() > slow * 1.1 && p.lapTime < base); p.retune({ grip: 1 }); assert.ok(Math.abs(p.lapTime - base) < 1e-6);
  p.retune({ top: 0.7 }); assert.ok(vmax() < top * 0.8); p.retune({ top: 1, brake: 0.6 }); assert.ok(hard() > brake * 0.75); const up = p.up; p.retune({ brake: 1, pull: 1.5 }); assert.ok(p.up > up * 1.4 && p.lapTime < base);
  const pose = { known: true, s: 0, v: 60, scale: 1, piece: 0 }; p.piece(1, null, 1); p.piece(2, 1, 2); p.retune({ ...TUNE, slide: 0.05 }); const a = p.drive(pose, 0.09).throttle; p.retune({ slide: 0.2 }); assert.ok(p.drive(pose, 0.09).throttle > a); }
{ const p = createPilot(track, { level: 'limit', motion: DEFAULT_MOTION, across: 5 }), wide = Math.max(...p.plan.map((q) => Math.abs(q.offset))); assert.ok(wide > 0.1); p.retune({ lane: 0 }); assert.ok(p.plan.every((q) => q.offset === 0)); p.retune({ lane: 1 }); assert.ok(Math.abs(Math.max(...p.plan.map((q) => Math.abs(q.offset))) - wide) < 1e-6);
  const learn = (on) => { const q = createPilot(track, { level: 'fast', motion: DEFAULT_MOTION, tune: { learn: on } }); let t = 0; for (let l = 0; l < 5; l++) for (let i = 0; i < 25; i++) { t += 0.4; q.piece(i, 0.4, t); } return q; };
  assert.ok(learn(true).percent > 105 && learn(true).pull > 1); assert.equal(learn(false).percent, 100); assert.equal(learn(false).pull, 1); const q = learn(true); q.forget(); assert.equal(q.percent, 100); }
// Laps over the place.
{ const d = createLapData(track.length), go = (v, time) => { for (let s = 0; s < track.length; s += v * 0.033) d.add({ known: true, s, v }, 0.02, 0.1); d.lap(time); }; go(80, 13); assert.equal(d.last, null, 'the first lap is not whole'); go(80, 13); go(90, 11.6); go(70, 14.9);
  assert.equal(d.best.time, 11.6); assert.equal(d.last.time, 14.9); assert.ok(d.last.v.filter((v) => v === null).length < 3); d.add({ known: false, s: 5, v: 1 }, 0, 0);
  const l = d.losses(track, (s) => (s < track.starts[2] ? 140 : 70)); assert.ok([0, 1].includes(l[0].piece) && l[0].lost > 0.2); }
// The tuner finds the best values of a made-up car, also with noisy lap times, and does not keep what makes it slide.
{ let r = 7; const rnd = () => { r = (r * 1664525 + 1013904223) >>> 0; return r / 2 ** 32 - 0.5; }, best = { lead: 0.2, brake: 1.24, pull: 1.45, grip: 1.12, top: 1.08 };
  const time = (t) => 12 + Object.entries(best).reduce((s, [k, v]) => s + ((t[k] - v) / v) ** 2 * 6, 0) + rnd() * 0.02, slides = (t) => t.grip > 1.2;
  let tune = { ...TUNE, lead: 0.11 }; const tuner = createTuner(tune), first = time(tune); let laps = 0; for (; laps < 400 && !tuner.done; laps++) { const n = tuner.lap(slides(tune) ? null : time(tune), slides(tune)); if (n) tune = n; }
  assert.ok(tuner.done, 'comes to an end'); assert.ok(time(tuner.best) < first - 1, `${first} -> ${time(tuner.best)}`); assert.ok(tuner.best.grip <= 1.2); assert.equal(tuner.lap(1), null); console.log(`tuner: ${first.toFixed(2)} s -> ${time(tuner.best).toFixed(2)} s in ${laps} laps`); }
console.log('tuning tests passed');
