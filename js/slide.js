// The acceleration sensor feels when the car slides: a push to the side that the curve does not explain. Pure.
import { bendOf } from './track.js';
const SPIN_G = 0.45, SPIN_PACKETS = 4;   // this much more than the curve explains, for this many packets: the car spins

export function createSlideWatch() {
  let push = 0, n = 0;
  return {
    get push() { return Math.abs(push); },            // g, smoothed
    // Returns true once when a spin begins.
    packet(t, pose, track) {
      if (!t.accel || !pose?.known) { push = n = 0; return false; }
      const more = t.accel.right - bendOf(track, pose.piece) * pose.v ** 2 / 981;
      push += (more - push) * 0.3; n = Math.abs(more) > SPIN_G ? n + 1 : 0;
      return n === SPIN_PACKETS;
    },
  };
}
