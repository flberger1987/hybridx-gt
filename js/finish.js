// The orderly end of the Automodus: the car drives its lap to the end and stands just before start/finish. Pure.
// The emergency stop is something else and always at once (safety.js).
import { START } from './track.js';

const STAND_CM = 12;                   // the car's middle this far before the line: its nose is about 7 cm away from it
const ROLL_CM = 13;                    // from walking pace the car still rolls this far: radio 0.2 s, then it rolls out gently
const BRAKE = 80, LAG_S = 0.25;        // cm/s2, gentle (it can do 180); s until it answers
const CREEP = 34;                      // cm/s: slower the car may stop on the way or read badly
const STILL_S = 1.2;                   // it stands behind another car: the end of the queue is the end as well

// stand: how far before the line, for a queue of cars (race.js).
export function createFinish(track, { stand = STAND_CM } = {}) {
  const line = track.starts[Math.max(0, track.codes.indexOf(START))], L = track.length;
  let skip = null, last = null, still = 0, moved = false;
  return {
    // Every tick. pose: from the locator. Returns the speed that is allowed, cm/s; 0 = let it roll out now, it is there.
    limit(pose, dt) {
      if (!pose.known) { last = null; return Infinity; }                       // it looks for its place first
      const v = Math.max(0, pose.v), way = ((line - pose.s) % L + L) % L;
      if (v > 8) { moved = true; still = 0; } else if (moved && (still += dt) > STILL_S) return 0;
      // Too close to stop in time: one more lap.
      if (skip === null) skip = way - stand < v * v / (2 * BRAKE) + v * LAG_S + ROLL_CM && v > 8 ? 1 : 0;
      if (last !== null && way > last + L / 2) { if (skip > 0) skip--; else return 0; }          // over the line: here, not another lap
      last = way; const rest = way + skip * L - stand;
      if (rest <= ROLL_CM) return 0;
      return Math.max(CREEP, Math.sqrt(2 * BRAKE * Math.max(0, rest - ROLL_CM - v * LAG_S)));
    },
  };
}
