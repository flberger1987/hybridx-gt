// Run: node trace.test.mjs
import assert from 'node:assert/strict';
import { buildTrack, bendOf } from './js/track.js';
import { createLane } from './js/lane.js';
import { createTrace } from './js/trace.js';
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
