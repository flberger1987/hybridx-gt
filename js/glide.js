// From the measured place to a smooth picture. Pure. The place is worked out 50 times a second, the screen draws 60 or 120
// times: without this the car stood still in every fifth or every second picture and jumped in the next one. So each picture
// moves the car on by its own speed and pulls it softly to the measured place. Only for the picture and the sound, never for
// driving.
const SPEED_S = 0.09, PLACE_S = 0.16;  // s: how quickly the shown speed and place follow
const ACROSS = 9;                      // 1/s: a damped spring for the way across the road
const BACK_CM = 6;
const JUMP_CM = 45;                    // further off it was wrong before: go there at once

export function createGlide(length) {
  let s = null, v = 0, lateral = 0, side = 0; const ease = (dt, t) => 1 - Math.exp(-dt / t), wrap = (d) => { const r = ((d % length) + length) % length; return r > length / 2 ? r - length : r; };
  return {
    // pose: from the locator. dt: s since the last picture. Returns { s, v, lateral } to draw.
    step(pose, dt) {
      const gap = s === null ? 0 : wrap(pose.s - s);
      if (s === null || !pose.known || Math.abs(gap) > JUMP_CM) { s = pose.known ? pose.s : null; v = pose.v; lateral = pose.lateral; side = 0; return { s: pose.s, v, lateral }; }
      v += (pose.v - v) * ease(dt, pose.v < v ? SPEED_S / 2 : SPEED_S); let way = v * dt; way += (gap - way) * ease(dt, PLACE_S);
      if (pose.v >= 0 && way < 0 && gap > -BACK_CM) way = 0;                       // it stopped a little too far on: it does not creep back
      s = (((s + way) % length) + length) % length;
      for (let left = Math.min(dt, 0.1); left > 1e-6; left -= 0.01) { const h = Math.min(left, 0.01); side += (ACROSS * ACROSS * (pose.lateral - lateral) - 2 * ACROSS * side) * h; lateral += side * h; }
      return { s, v, lateral };
    },
  };
}
