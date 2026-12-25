// The lights of the car the way racing cars use them. Pure. The car has three switches: brake light, head lights, and blinking
// head lights (protocol.js).
//   brake light   on while the car gets slower on purpose and while it stands on the brake; flashes when it brakes hard
//   head lights   on; two short flashes for the car ahead when it holds this one up (the light horn of endurance racing)
//   blinking      off the track, and in the slow laps before and after a race (like the pit limiter)
const SLOWER = 0.3, HARD = 0.95;       // 1/s of throttle: from here on it brakes, and brakes hard (the tyres give 1.2 at most)
const HOLD_S = 0.18, FLASH_HZ = 5;     // stays on for a moment, or it would flicker with every small correction
const HORN = [0.12, 0.12, 0.12, 0.12], HORN_AGAIN_S = 4;     // off, on, off, on

export function createLights() {
  let was = 0, rate = 0, lit = 0, hard = 0, clock = 0, horn = null, quiet = 0;
  return {
    // out: the speed command -1..1. foot: the driver's pedal -1..1, 0 in Automodus. auto: it drives by itself.
    // slow: off the track, or a slow lap. behind: right behind another car. Returns { brake, head, blink }.
    step(dt, { out, foot = 0, auto = false, slow = false, behind = false }) {
      clock += dt; if (dt > 0) { rate += ((Math.abs(was) - Math.abs(out)) / dt - rate) * Math.min(1, dt * 14); was = out; }
      const standing = Math.abs(out) < 0.01, braking = rate > SLOWER || (foot < -0.05 && out > -0.01);
      if (rate > HARD && Math.abs(out) > 0.12) hard = 0.35; else hard = Math.max(0, hard - dt);
      if (braking) lit = HOLD_S; else lit = Math.max(0, lit - dt);
      quiet = Math.max(0, quiet - dt); if (behind && !quiet && !standing && horn === null) { horn = 0; quiet = HORN_AGAIN_S; }
      let head = true; if (horn !== null) { horn += dt; let t = horn, i = 0; while (i < HORN.length && t >= HORN[i]) t -= HORN[i++]; if (i >= HORN.length) horn = null; else head = i % 2 === 1; }
      const on = standing || lit > 0; return { brake: on && (hard > 0 && !standing ? Math.floor(clock * FLASH_HZ * 2) % 2 === 0 : true), head, blink: slow && !standing };
    },
  };
}
