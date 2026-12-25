// Gears for the sound, where the app knows none: from the speed (0..1 of the top speed) and the gas it works out gear, rpm
// and the moments of the shifts. Pure. A model car changes its speed within tenths of a second, a hundred times quicker
// than a real one shifts. So the speed is followed softly, every gear is held for a moment, and a shift may jump a gear.
const FOLLOW_S = 0.11;                 // how fast the sound follows the speed
const HOLD_UP = 0.36, HOLD_DOWN = 0.24;   // s: at least this long between two shifts
const UP = 0.8, UP_GAS = 0.155;        // shift up at this rpm (0..1), plus this at full gas
const DOWN_OFF = 0.8, DOWN_ON = 0.6, KICK = 0.76;     // shift down when the lower gear would turn at most this: off the gas, driving on, floored
const REVERSE_TOP = 0.32;
const LAUNCH = 0.34;                   // rpm at full gas while the clutch slips

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

// The engine speed (0..1) while the clutch slips from standstill: never below idle, a little up with the gas.
export const slipRpm = (rolling, gas, idle) => Math.max(rolling, idle + (LAUNCH - idle) * clamp(gas));

export function createDrivetrain({ tops, idle = 0.2 }) {
  let v = 0, gear = 1, since = 9, load = 0, pull = 0;
  const top = (g) => (g < 0 ? REVERSE_TOP : tops[g - 1]);
  return {
    get gear() { return gear; }, get speed() { return v; },
    // The other engine keeps the gear, a new ratio set comes with it.
    setCar(t, i) { tops = t; idle = i; gear = Math.min(gear, tops.length); },
    reset() { v = 0; gear = 1; since = 9; load = pull = 0; },
    // speed: -1..1. gas: 0..1, or null when nobody knows it (Automodus): then the change of speed tells. brake: 0..1.
    // Returns { gear (-1, 1..), rpm (0..1), gas, shift (-1, 0, 1) }.
    step(dt, { speed, gas = null, brake = 0 }) {
      const want = Math.abs(speed), before = v, was = gear;
      v += (want - v) * (1 - Math.exp(-dt / FOLLOW_S)); if (v < 1e-4) v = 0;
      if (dt > 0) pull += ((v - before) / dt - pull) * (1 - Math.exp(-dt / 0.06));
      const guess = clamp(v < 0.01 && want < 0.01 ? 0 : 0.16 + 0.34 * v * v + pull * 1.5), aim = gas === null ? (pull < -0.14 ? 0 : guess) : clamp(gas);
      load += (aim - load) * (gas === null ? 1 - Math.exp(-dt / 0.05) : 1);
      since += dt;
      if (speed < -0.005) gear = -1; else if (gear < 0) gear = 1;
      if (gear > 0) {
        const slowing = brake > 0.05 || pull < -0.14, r = v / top(gear), low = gear > 1 ? v / top(gear - 1) : 9;
        if (!slowing && r > UP + UP_GAS * load && gear < tops.length && since > HOLD_UP) {
          gear++; since = 0;
          while (gear < tops.length && Math.max(v, want * 0.97) / top(gear) > 1) gear++;      // it is already faster than this gear
        } else if (gear > 1 && since > HOLD_DOWN && low < (slowing ? DOWN_OFF : load > 0.9 ? KICK : load < 0.05 ? 0.7 : DOWN_ON)) {
          gear--; since = 0;
          while (gear > 1 && v / top(gear - 1) < 0.5) gear--;
        }
      }
      return { gear, rpm: clamp(slipRpm(v / top(gear), load, idle)), gas: load, shift: gear > 0 && was > 0 ? Math.sign(gear - was) : 0 };
    },
  };
}
