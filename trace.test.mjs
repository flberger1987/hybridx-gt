// Run: node trace.test.mjs
import assert from 'node:assert/strict';
import { buildTrack, bendOf } from './js/track.js';
import { createLane } from './js/lane.js';
import { createTrace } from './js/trace.js';
import { createLapData } from './js/lapdata.js';
import { pedalOf } from './js/pedal.js';
import { QUANTITIES, colourOf, css } from './js/heat.js';

const track = buildTrack([1, 2, 4, 4, 4, 2, 2, 4, 4, 4]), pieceAt = (s) => track.starts.findLastIndex((x) => x <= s), V = 80, DT = 0.033;
const force = (s) => bendOf(track, pieceAt(s)) * V * V / 981;      // what a car in the middle of the road feels, g
// In the middle of the road it stays there, all round.
{ const lane = createLane(track); let worst = 0; for (let s = 0, i = 0; i < 400; i++, s = (s + V * DT) % track.length) worst = Math.max(worst, Math.abs(lane.add({ known: true, piece: pieceAt(s), v: V }, force(s), DT))); assert.ok(worst < 0.1, `${worst}`); }
// It turns less than the road in a right curve: it runs wide to the left. More: to the right. An unknown place: nothing.
for (const [f, sign] of [[0.8, -1], [1.2, 1]]) { const lane = createLane(track); let o = 0; for (let s = track.starts[2]; s < track.starts[4]; s += V * DT) o = lane.add({ known: true, piece: pieceAt(s), v: V }, force(s) * f, DT); assert.ok(o * sign > 1 && Math.abs(o) < 9.6, `${o}`); assert.equal(lane.add({ known: false, piece: null, v: V }, 1, DT), 0); }
// Laps: the first is not whole, the second counts, a spoiled one does not.
{ const t = createTrace(track); let s = 200, now = 0; const go = (laps, spoil) => { const end = laps * track.length; for (let d = 0; d < end; d += V * DT) { s = (s + V * DT) % track.length; now += DT; t.packet({ accel: { ahead: 0.1, right: force(s), up: 1 } }, { known: true, piece: pieceAt(s), s, v: V, lateral: 0 }, 0.02, now); if (spoil) { t.spoil(); spoil = false; } } };
  go(1); assert.equal(t.laps.last, null); go(1); assert.ok(Math.abs(t.laps.last.time - track.length / V) < 0.08); assert.ok(t.laps.last.v.every((v) => Math.abs(v - V) < 1) && t.laps.last.along.every((v) => Math.abs(v - 0.1) < 0.02) && t.laps.last.off.every((v) => Math.abs(v) < 0.2));
  const kept = t.laps.last; go(1, true); assert.equal(t.laps.last, kept, 'left the track: does not count'); go(1); assert.notEqual(t.laps.last, kept); assert.ok(t.past.length > 300 && t.past.at(-1).t - t.past[0].t <= 12.01); }
// Colours: ends, middle, and beyond the ends.
for (const [k, q] of Object.entries(QUANTITIES)) { const hex = (c) => c.map((v) => Math.round(v * 255)).join(); assert.equal(hex(colourOf(k, q.from)), q.ramp[0].join()); assert.equal(hex(colourOf(k, q.to * 9)), q.ramp.at(-1).join()); }
assert.equal(css(colourOf('along', 0)), 'rgb(107 112 120)'); assert.deepEqual(colourOf('g', -0.2), colourOf('g', 0.2));
console.log('trace tests passed');

// ---- gas and brake: the motor brakes when it is told to turn slower than the wheels do ----
{ assert.equal(pedalOf(0.6, 0.6 * 149.5), 0.6); assert.equal(pedalOf(0.55, 0.6 * 149.5), 0.55, 'it only rolls'); assert.equal(pedalOf(144 / 127, 180), 144 / 127, 'spinning at full throttle is no brake');
  const soft = pedalOf(0.45, 90), hard = pedalOf(0.35, 90); assert.ok(soft < 0 && hard < soft && hard >= -1, `${soft} ${hard}`); assert.equal(pedalOf(0, 150), -1); assert.equal(pedalOf(0, 0), 0); }

// ---- one lap against another: how far behind at every place, and which pieces cost the time ----
{ const d = createLapData(track.length), n = track.codes.length, drive = (v, slow, time) => { let t = 0; for (let s = 0; s < track.length; s += 2) { const k = track.starts.findLastIndex((x) => x <= s); t += 2 / (k === slow ? v / 2 : v); d.add({ known: true, s, v }, 0, 0, 0, 0, 0.5, t); } d.lap(time ?? t); };
  drive(80); drive(80); drive(80, 3); assert.ok(d.best.time < d.last.time); assert.equal(d.last.pedal[5], 0.5); const gap = d.behind(d.last, d.best), cost = track.lengths[3] / 80; assert.ok(Math.abs(gap[0]) < 0.02 && Math.abs(gap.at(-1) - cost) < 0.06, `${gap.at(-1)} ${cost}`);
  d.add({ known: true, s: track.length - 3, v: 80 }, 0, 0, 0, 0, 0.5, 0.02); assert.equal(d.now.t.at(-1), null, 'still before the line in the picture, but the new lap has begun');
  const lost = d.against(track, d.last, d.best); assert.equal(lost[0].piece, 3); assert.ok(Math.abs(lost[0].lost - cost) < 0.12); assert.ok(Math.abs(lost.reduce((s, l) => s + l.lost, 0) - (d.last.time - d.best.time)) < 0.08); assert.equal(lost.length, n); }

