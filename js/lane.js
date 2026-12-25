// The line the car really takes, estimated. Pure. The car does not report where it is across the road. Its side force and
// speed tell how much it turns; against the bend of the road that gives the angle to the road, and from that the drift to
// the side. The lane assist brings it back to the middle, so both fade out. Not for driving, only for the picture: on our
// car the turn per curve fits within a few degrees, the offset itself has not been checked against a camera.
import { bendOf } from './track.js';

const ANGLE_S = 0.25, BACK_S = 0.55;   // s: how long an angle and an offset last
const EDGE = 9.5;                      // cm: 25 cm of road, a car of 4 cm
const MIN_V = 25;                      // cm/s: slower the side force says nothing

export function createLane(track) {
  let angle = 0, offset = 0;
  return {
    get offset() { return offset; },
    // Every packet. pose from the locator, right: side force in g, dt: s since the last packet.
    add(pose, right, dt) {
      if (!pose.known || pose.piece === null) { angle = offset = 0; return 0; }
      const v = Math.abs(pose.v), h = Math.min(0.1, dt);
      if (v > MIN_V) angle += (981 * right / v - bendOf(track, pose.piece) * v) * h; else angle = 0;
      angle = Math.max(-0.5, Math.min(0.5, angle * Math.exp(-h / ANGLE_S)));
      offset = Math.max(-EDGE, Math.min(EDGE, (offset + Math.sin(angle) * v * h) * Math.exp(-h / BACK_S)));
      return offset;
    },
    reset() { angle = offset = 0; },
  };
}
