// Has the car left the track? Pure. On the track the car reads a piece code in every packet while it drives: 2,600 of
// 2,600 in a recording of 4 laps (25.12.2026). So a gap means something. Signs:
//   lifted   the acceleration sensor does not feel the ground: picked up, on its side or on its back
//   code     the car reports 0x00: beside the track (seen on our car 25.12.2026, first packet after it left)
//   silence  it drives, but reads no code
//   empty    the battery byte falls to 0: the car has switched its motor off (seen on our car 25.12.2026)
//   stale    it drives, the last code stays, but no new piece comes for longer than the longest piece
const CODE_S = 0.2, SILENCE_S = 0.35, SILENCE_CM = 14, STALE_CM = 115, LIFT_S = 0.2, LIFT_G = 0.4, BACK_PACKETS = 3;

export function createOffTrack() {
  let off = null, codeFor = 0, quiet = 0, quietCm = 0, since = 0, good = 0, count = null, everRead = false, liftFor = 0, grace = 0, powered = false;
  return {
    // null = on the track, else one of the signs.
    get state() { return off; },
    // t: a telemetry packet, dt: seconds since the last one.
    packet(t, dt) {
      const read = t.tile !== null && t.tile !== 0, moved = count !== null && t.count !== count; count = t.count;
      codeFor = t.tile === 0 ? codeFor + dt : 0;
      liftFor = t.accel && Math.abs(t.accel.up - 1) > LIFT_G ? liftFor + dt : 0;
      if (read) { everRead = true; quiet = quietCm = 0; }
      if (moved) { quiet = quietCm = since = 0; }
      if (t.dead && powered) { good = 0; return off = 'empty'; } powered ||= t.dead === false;
      if (liftFor >= LIFT_S) off = 'lifted'; else if (!off && codeFor >= CODE_S + grace) off = 'code';
      if (off) { good = liftFor || !read || since > STALE_CM ? 0 : good + 1; if (good >= BACK_PACKETS) off = null; }
      if (read) grace = 0;
      return off;
    },
    // Main loop. v: speed in cm/s.
    advance(dt, v) {
      const cm = Math.abs(v) * dt; quiet += dt; quietCm += cm; since += cm;
      if (off || !everRead) { good = off ? good : 0; return off; }
      if (quiet > SILENCE_S + grace && quietCm > SILENCE_CM) off = 'silence'; else if (since > STALE_CM) off = 'stale';
      if (off) good = 0;
      return off;
    },
    // wait: s. The car was just put back: it reads its first code only after it has moved a little.
    reset(wait = 0) { off = null; codeFor = quiet = quietCm = since = good = liftFor = 0; grace = wait; },
  };
}
