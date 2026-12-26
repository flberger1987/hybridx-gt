// How far does steering move the car across the track? Pure. The car does not report where it is across, and the lane assist
// pulls it back. But the way round a curve is shorter inside than outside, and the car measures how far its wheels roll. So it
// drives calm laps with a little steering to the right, to the left and none, and the difference of the ways tells the offset.
// Each single curve is too inexact for that (2 cm), a dozen laps are enough (recordings of 25.12.2026).
import { bendOf } from './track.js';

const PLAN = [0, 1, -1, 1, -1, 0, 1, -1, 1, -1, 1, -1], MOST_LAPS = 20;
export const PUSH = 40 / 127;          // the steering in these laps
const LEAST_CM = 1.5, MOST_CM = 15, SURE = 3;      // cm at full steering; the result must be this many times its uncertainty

export function createLineTest(track) {
  const turn = track.codes.map((_, k) => bendOf(track, k) * track.lengths[k]), sum = turn.reduce((s, x) => s + Math.abs(x), 0), rows = [];
  let step = 0, laps = 0, on = false, way = 0, over = 0, bad = false, seen = 0, done = false, result = null;
  const mean = (l) => l.reduce((s, x) => s + x, 0) / l.length, spread = (l) => { const m = mean(l); return l.reduce((s, x) => s + (x - m) ** 2, 0) / (l.length - 1); };
  function finish() {
    done = true; const right = rows.filter((r) => r.side > 0).map((r) => r.over), left = rows.filter((r) => r.side < 0).map((r) => r.over); if (right.length < 3 || left.length < 3) { result = { across: null }; return; }
    // To the right a right-hand curve gets shorter and a left-hand one longer.
    const across = (mean(left) - mean(right)) / sum / (2 * PUSH), error = Math.sqrt(spread(left) / left.length + spread(right) / right.length) / sum / (2 * PUSH);
    result = { across: across >= LEAST_CM && across <= MOST_CM && across > SURE * error ? +across.toFixed(1) : null, measured: +across.toFixed(1), error: +error.toFixed(1) };
  }
  return {
    get steer() { return on && !done ? PLAN[step] * PUSH : 0; }, get done() { return done; }, get result() { return result; }, rows,
    get progress() { return [Math.min(PLAN.length, step + 1), PLAN.length]; },
    // Every packet. speed: of the wheels, cm/s. at: from the locator. dt: s since the last packet.
    packet(speed, at, dt) {
      if (done) return; way += Math.max(0, speed ?? 0) * dt; if (at?.slipped || at?.skipped?.length || at?.unsure) bad = true; if (!at?.entered) return;
      if (at.piece === null) { bad = true; way = 0; return; }
      const last = (at.piece + track.codes.length - 1) % track.codes.length; if (turn[last]) { over += Math.sign(turn[last]) * (way - track.lengths[last]); seen++; } way = 0;
      if (track.codes[at.piece] !== 0x01) return;
      if (on) { if (!bad && seen === turn.filter(Boolean).length) { rows.push({ side: PLAN[step], over }); step++; } laps++; }
      on = true; over = seen = 0; bad = false; if (step >= PLAN.length || laps >= MOST_LAPS) finish();
    },
  };
}
