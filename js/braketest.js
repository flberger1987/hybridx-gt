// How hard can the car slow down? Pure. The motor brakes the harder, the further the throttle is below the speed of the
// wheels: that distance (depth, 1 = full throttle) is what is tested. On the longest straight, once per lap: speed up,
// then hold the throttle `depth` below the speed for a moment. Every lap deeper, until the car sways or slows down no
// better: then only the wheels lock. The acceleration sensor tells what the car does; the wheels fall faster than the car.
import { isCurve } from './track.js';

const DEPTHS = [0.16, 0.22, 0.28, 0.34, 0.4, 0.46, 0.52], MIN_V = 95, END_V = 62, HOLD_S = 0.5, AFTER_S = 0.2, ROOM_CM = 75;
const MEAN = 4, GAIN = 1.06;         // packets averaged; a deeper step must slow the car down this much better to count
export const SWAY_G = 0.2;           // more to the side than this on a straight is swaying; rolling along it is 0.05

// The longest run of straights: { from (cm), length }.
export function longestStraight(track) {
  const n = track.codes.length, first = track.codes.findIndex(isCurve); let best = { from: 0, length: 0 }, cur = null;
  for (let k = 1; k <= n; k++) { const i = (first + k) % n; if (isCurve(track.codes[i])) { cur = null; continue; } cur ??= { from: track.starts[i], length: 0 }; cur.length += track.lengths[i]; if (cur.length > best.length) best = { ...cur }; }
  return best;
}

export function createBrakeTest(track) {
  const road = longestStraight(track), rows = []; let step = 0, run = null, done = false, used = false, idle = 0;
  const into = (s) => ((s - road.from) % track.length + track.length) % track.length;
  return {
    road, get rows() { return rows; }, get done() { return done; }, get braking() { return run !== null; }, get depth() { return DEPTHS[step] ?? null; },
    // The depth that slowed the car down best without swaying, or null.
    get best() { return bestRow()?.depth ?? null; },
    // Main loop. pose: place and speed. k: cm/s at full throttle. Returns the throttle, or null when the pilot drives.
    drive(pose, dt, k) {
      if (run?.after !== undefined) { run.after += dt; if (run.after > AFTER_S) finish(); return null; }      // the car answers late: the sensor counts a little longer
      const x = into(pose.s);
      if (done || !pose.known) return null;
      if (run) {
        run.t += dt; run.v = pose.v;
        if (run.t > HOLD_S || pose.v < END_V || road.length - x < 20) { run.after = 0; return null; }
        return Math.max(0, pose.v / k - run.depth);
      }
      if (x > road.length) { used = false; return null; }
      if (!used && pose.v > MIN_V && road.length - x > ROOM_CM && x > 60) { used = true; run = { depth: DEPTHS[step], t: 0, v0: pose.v, v: pose.v, side: 0, last: [], pull: 0 }; return Math.max(0, pose.v / k - run.depth); }
      return null;
    },
    // Every packet: the acceleration sensor, g.
    feel(accel) {
      if (!run || !accel) return;
      run.side = Math.max(run.side, Math.abs(accel.right)); run.last.push(-accel.ahead); if (run.last.length > MEAN) run.last.shift();
      if (run.last.length === MEAN) run.pull = Math.max(run.pull, run.last.reduce((a, b) => a + b, 0) / MEAN);
    },
    // The car left the track or slid badly: that was too much.
    fail() { if (run) { run.side = 9; finish(); } },
  };
  function bestRow() { return rows.filter((r) => r.calm).reduce((a, r) => (!a || r.decel > a.decel * GAIN ? r : a), null); }
  function finish() {
    const row = { depth: run.depth, from: Math.round(run.v0), to: Math.round(run.v), decel: +(run.pull * 9.81).toFixed(2), sway: +run.side.toFixed(2), calm: run.side < SWAY_G };
    rows.push(row); run = null; step++; idle = bestRow() === row ? 0 : idle + 1;
    if (!row.calm || idle >= 2 || step >= DEPTHS.length) done = true;
  }
}
