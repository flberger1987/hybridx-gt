// What one car did on the track, for the telemetry map: values per place for this lap, the last and the best one, the
// line it took, and the last seconds. Pure.
import { createLapData } from './lapdata.js';
import { createLane } from './lane.js';
import { pedalOf } from './pedal.js';
import { START } from './track.js';

const SMOOTH_S = 0.06, KEEP_S = 12;

export function createTrace(track) {
  const laps = createLapData(track.length), lane = createLane(track), past = [];
  let along = 0, right = 0, push = 0, roll = 0, at = null, lapAt = null, piece = null, slow = false;
  return {
    track, laps, past, get along() { return along; }, get right() { return right; }, get push() { return push; }, get offset() { return lane.offset; },
    // t: telemetry packet, pose: from the locator, pushed: sideways push in g (slide.js), now: s, out: throttle that was sent.
    packet(t, pose, pushed, now, out = 0) {
      const dt = at === null ? 0 : Math.min(0.2, now - at), k = at === null ? 1 : 1 - Math.exp(-dt / SMOOTH_S); at = now;
      if (t.accel) { along += (t.accel.ahead - along) * k; right += (t.accel.right - right) * k; } push = pushed; roll += (Math.abs(pose.v) - roll) * k;
      past.push({ t: now, v: pose.v, along, right }); while (past.length && now - past[0].t > KEEP_S) past.shift();
      if (!pose.known) { piece = null; lane.reset(); return; }
      if (pose.piece !== piece) { if (piece !== null && track.codes[pose.piece] === START) { laps.lap(lapAt === null || slow ? null : now - lapAt); lapAt = now; slow = false; }
        else if (piece !== null && pose.piece !== piece && track.codes[(piece + 1) % track.codes.length] === START) lapAt = null;        // it did not read the line (locate.js)
        piece = pose.piece; }
      lane.add(pose, t.accel?.right ?? 0, dt);
      if (pose.v > 3) laps.add(pose, pushed, right, along, lane.offset, pedalOf(out, roll), lapAt === null ? null : now - lapAt);
    },
    // The car left the track or was stopped: this lap does not count.
    spoil() { slow = true; lane.reset(); },
  };
}
