// Run: node braketest.test.mjs
import assert from 'node:assert/strict';
import { buildTrack } from './js/track.js';
import { createBrakeTest, longestStraight } from './js/braketest.js';

const track = buildTrack([1, 2, 3, 4, 4, 2, 2, 4, 4, 2, 2, 2, 2, 2, 2, 3, 4, 4, 2, 4, 2, 4, 2, 2, 2]), road = longestStraight(track);
assert.ok(Math.abs(road.from - track.starts[9]) < 1e-6 && Math.abs(road.length - 6 * 43.3) < 0.1);
{ const across = buildTrack([1, 4, 4, 4, 2, 2, 4, 4, 4, 2]), r = longestStraight(across); assert.ok(Math.abs(r.length - 2 * 43.3) < 0.1); }
// A car whose tyres give at most `tyres` g along the road and that sways from `limit` on. The wheels always obey.
function run({ limit = 9, tyres = 9 }) {
  const test = createBrakeTest(track); let s = 0, v = 60; const brakes = [];
  for (let i = 0; i < 40000 && !test.done; i++) {
    const dt = 0.02, u = test.drive({ known: true, s, v }, dt, 150);
    if (u !== null) { const depth = v / 150 - u; test.feel({ right: depth > limit ? 0.5 : 0.06, ahead: -Math.min(tyres, depth * 0.56) }); v -= depth * 550 * dt; brakes.push(s); } else v = Math.min(140, v + 120 * dt);
    s = (s + v * dt) % track.length;
  }
  assert.ok(brakes.every((x) => x > road.from + 55 && x < road.from + road.length - 15), 'only on the straight'); return test;
}
{ const t = run({ limit: 0.37 }); assert.ok(t.done); assert.equal(t.best, 0.34); assert.equal(t.rows.at(-1).calm, false); }
{ const t = run({ tyres: 0.16 }); assert.equal(t.best, 0.28, 'deeper only locks the wheels'); assert.equal(t.rows.length, 5); }
assert.equal(run({}).best, 0.52, 'better every time: the last one'); assert.equal(run({ limit: 0 }).best, null);
{ const t = createBrakeTest(track); t.drive({ known: true, s: road.from + 80, v: 120 }, 0.02, 150); assert.ok(t.braking); t.fail(); assert.ok(t.done && t.best === null); }
console.log('brake test tests passed');
