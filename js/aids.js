// Driving aids: they sit between the driver and the command frame and shape what the car gets.
// Pure: no DOM, no clock; time comes in as dt. drive.js owns the one instance.
//   steering  expo (fine around the centre, full lock stays reachable), less lock at speed, limited turn rate
//   gas       limited rise (no wheel spin) and limited fall: the motor brakes the driven wheels as hard as the command
//             drops. From full speed to 0 at once they lock, and the car spins (seen on the real car).
//   curves    a speed limit for the piece the car is on, and before it: on a scanned track the car slows down in time
//   recovery  off the track or spinning: gentle gas and full lock until the car reads the track again
// Rise: recorded on our car (25.12.2026): from 0.24 to 0.6 with 2.2 per second it slid sideways off a straight; with small
// steps it held. Fall and brake: the tyres of our car give 1.8 to 2.0 m/s2 at most (brake test and 26 recorded stops of the
// same day), and speed 1 is about 1.5 m/s: 1.2 per second is the limit, more only locks the wheels. The rest is estimated.
export const AID_PRESETS = {
  off:     { expo: 0,    lessLock: 0,    steerRate: Infinity, gasRate: Infinity, fallRate: Infinity, brakeRate: Infinity, maxGas: 1 },
  sport:   { expo: 0.25, lessLock: 0.2,  steerRate: 14,       gasRate: 1.1,      fallRate: 1.1,      brakeRate: 1.3,      maxGas: 1 },
  comfort: { expo: 0.4,  lessLock: 0.35, steerRate: 9,        gasRate: 0.8,      fallRate: 0.95,     brakeRate: 1.15,     maxGas: 0.75 },
  kids:    { expo: 0.5,  lessLock: 0.4,  steerRate: 7,        gasRate: 0.6,      fallRate: 0.8,      brakeRate: 1,        maxGas: 0.45 },
};

// Tile code -> how tight the curve is. 1 = the curve speed from the settings, below 1 = milder, above 1 = tighter.
export const CURVE_TIGHTNESS = {
  0x03: 1, 0x04: 1,          // standard curves
  0x05: 1.4, 0x06: 1.4,      // hairpins
  0x08: 0.5, 0x09: 0.5,      // big curves
  0x0b: 1, 0x0c: 1,          // small curves
};
const TILE_HOLD_S = 1;       // a curve report counts this long: covers short read gaps, frees a car that left the track
const MIN_CURVE_CAP = 0.25;  // never so slow that the car stops in the curve
const OFF_TRACK = 0x00, OFF_AFTER_S = 0.25;
const RECOVER = { gasRate: 0.5, maxGas: 0.4, holdS: 4 };   // after holdS the driver has the full gas again, wherever the car is

const clamp1 = (v) => Math.max(-1, Math.min(1, v));

export function createAids() {
  let steer = 0, gas = 0;            // what the car gets now
  let tile = null, tileAge = Infinity, offFor = null, recover = 0;
  let ahead = null;                  // { code, gap }: the next piece and the distance to it, in seconds at speed 1

  const limitOf = (code, curveSpeed) => (CURVE_TIGHTNESS[code] ? Math.max(MIN_CURVE_CAP, 1 - (1 - curveSpeed) * CURVE_TIGHTNESS[code]) : 1);
  // The gas limit here and now. curveSpeed: 0..1 from the settings, 1 = no limit.
  function curveCap({ track, curveSpeed = 1 }, p) {
    if (!track || curveSpeed >= 1) return 1;
    let cap = tileAge < TILE_HOLD_S ? limitOf(tile, curveSpeed) : 1;
    if (ahead && p.fallRate < Infinity) {            // braking point: from here the normal fall still reaches the limit in time
      const to = limitOf(ahead.code, curveSpeed);
      cap = Math.min(cap, Math.sqrt(to * to + 2 * p.fallRate * 0.8 * Math.max(0, ahead.gap)));
    }
    return cap;
  }
  // handTune: factors for rise and fall from the tuning panel.
  const preset = (cfg) => { const p = AID_PRESETS[cfg.aids] ?? AID_PRESETS.off, t = cfg.handTune; return t && (t.rise !== 1 || t.fall !== 1) ? { ...p, gasRate: p.gasRate * t.rise, fallRate: p.fallRate * t.fall, brakeRate: p.brakeRate * t.fall } : p; };
  const recovering = (cfg) => recover > 0 && cfg.track && preset(cfg).gasRate !== Infinity;

  return {
    // Every telemetry packet. null = nothing read: the last piece counts until it is too old.
    tile(code) {
      if (code === null) return;
      if (code === OFF_TRACK) { offFor ??= 0; return; }
      offFor = null; recover = 0; tile = code; tileAge = 0;
    },
    // The next piece from the locator, or null. gap: distance / top speed.
    ahead(next) { ahead = next; },
    spin() { recover = RECOVER.holdS; },
    advance(dt) {
      tileAge += dt; recover = Math.max(0, recover - dt);
      if (offFor !== null && offFor < OFF_AFTER_S && (offFor += dt) >= OFF_AFTER_S) recover = RECOVER.holdS;
    },

    // want: -1..1 from the driver (or the simulation). dt 0 = the driver moved between two ticks: only limits
    // without a rate act.
    gas(want, dt, cfg) {
      const p = preset(cfg), r = recovering(cfg), top = r ? Math.min(p.maxGas, RECOVER.maxGas) : p.maxGas;
      const cap = Math.min(top, want > 0 ? curveCap(cfg, p) : 1), to = Math.max(-cap, Math.min(cap, want));
      const step = (rate) => (rate === Infinity ? Infinity : rate * dt);
      const now = Math.abs(gas), same = to * gas >= 0, goal = same ? Math.abs(to) : 0, dir = Math.sign(gas) || Math.sign(to);
      // Another direction than now: first down to standstill, then the other way.
      let next = goal < now ? Math.max(goal, now - step(same ? p.fallRate : p.brakeRate)) : Math.min(goal, now + step(r ? RECOVER.gasRate : p.gasRate));
      if (!same && next === 0 && p.gasRate === Infinity) return (gas = to);
      return (gas = dir * next + 0);
    },
    steer(want, dt, cfg) {
      const p = preset(cfg), w = clamp1(want), less = recovering(cfg) ? 0 : p.lessLock;
      const to = ((1 - p.expo) * w + p.expo * w ** 3) * (1 - less * Math.abs(gas));
      const max = p.steerRate === Infinity ? Infinity : p.steerRate * dt;
      return (steer = Math.abs(to - steer) <= max ? to : steer + Math.sign(to - steer) * max);
    },
    // Somebody else drives (autopilot): the limits go on from there.
    follow(v) { gas = v; },
    // The car is on a curve, or has just been.
    onCurve: () => tileAge < TILE_HOLD_S && !!CURVE_TIGHTNESS[tile],
    inCurve: (cfg) => curveCap(cfg, preset(cfg)) < 1,
    recovering,
    reset() { steer = 0; gas = 0; },
  };
}
