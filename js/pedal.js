// What the throttle that was sent means for the car, as two pedals. Pure.
// The car has no brake of its own: it brakes when the motor is told to turn slower than the wheels do. How far below them is
// the brake pressure. BITE below is as much as our car can use (braketest.js), more only locks the wheels.
import { CM_S_PER_STEP } from '../protocol.js';

const FULL_CM_S = 127 * CM_S_PER_STEP, BITE = 0.28;
// A little below, the car only rolls, and the quicker the more: at 90 cm/s nothing pulls or brakes 15 cm/s below, at 160 cm/s
// 25 cm/s below (acceleration sensor, 24 laps on 26.12.2026).
const free = (wheel) => 0.04 + 0.1 * wheel / FULL_CM_S;

// out: throttle, 1 = full. wheel: speed of the wheels in cm/s, filtered (locate.js): a single reading jumps by up to 9 cm/s. Returns 0..1.13 = gas, -1..0 = brake.
export function pedalOf(out, wheel) {
  const w = Math.abs(wheel), under = w / FULL_CM_S - Math.abs(out) - free(w);
  return under > 0 ? -Math.min(1, under / (BITE - free(w))) : Math.abs(out);
}
