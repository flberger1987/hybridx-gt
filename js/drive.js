// The drive core: turns what the thumbs do (hands) into the command frame. Pure: no DOM, no navigator,
// the clock is injected. It owns the controls, the simulation and everything that decides what the car gets:
// arbitration between inputs, what "let go" means, the gas lock, engine off, creep guard, brake light.
import { drive as encode, stepOf, DEFAULT_ASSIST } from '../protocol.js';
import { profile } from './settings.js';
import { createAids } from './aids.js';
import { createLights } from './lights.js';
import { createSim, step as simStep, reset as simReset, rpmOf, GEAR_TOP, NEUTRAL, REVERSE_GEAR } from '../sim.js';

const AUTO_RATE = 1.2;              // 1/s: the autopilot changes speed gently, no wheel spin and no locked wheels
// 1/s: every stop, the emergency stop too. Speed 1 is about 1.5 m/s, so 0.7 slows down with 1.05 m/s2. Our car's tyres give
// 1.8 to 2.0 at most: with the gas cut at once the wheels lock, the car slides sideways (0.29 g on a straight, recorded
// 25.12.2026) and stops hardly sooner. In a curve the tyres already hold the car in, so less is left for the brakes.
export const STOP_RATE = 0.7, STOP_RATE_CURVE = 0.45;
const AUTO_STEER = 2.5;             // 1/s

export function createDrive({ cfg, sim = createSim(), now = () => performance.now() }) {
  const hands = new Map();          // name -> { priority, p, w, at, hand }
  let seq = 0;                      // newest-wins counter for equal priorities
  let steer = 0;                    // what the car gets (held in realistic mode while no thumb steers)
  let gasLock = false;
  let engineOn = true;
  const aids = createAids();        // shapes gas and steering on the way to the car
  let out = 0;                      // the speed command after the aids: sim output (realistic) or the pedal (arcade)
  let sound = { rpm: 0, load: 0 };  // arcade has no gearbox: a hidden one drives the sound only
  let arcadeV = 0, arcadeGear = 0;
  let last = now();
  let cur = null, curKey = '';      // the frame bytes now, and the same as a string for change detection
  let sentSteer = 0;                // the steering after the aids
  let auto = null;                  // autopilot: the speed it wants; the car's lane assist steers
  let how = { up: AUTO_RATE, down: AUTO_RATE, steer: 0 };   // its limits, and where in the lane it wants to be
  let stopping = null;              // a stop is under way: { track }: the lane assist stays on until the car stands
  let lent = false;                 // the hands at this computer drive another car (rivals.js, sit): this one hears only its phone
  const lights = createLights(); let lamps = { brake: true, head: true, blink: false }, sign = { slow: false, behind: false };
  let shut = false;                 // before the start of a race no hand counts
  const subs = { bytes: new Set(), controls: new Set() };
  const emit = (event) => { for (const fn of [...subs[event]]) fn(); };

  const real = () => profile(cfg).real;

  // Per axis: the highest priority wins, then the newest report. Hands with null are not on that axis.
  // here: only the hands at this computer. Else those that drive this car.
  function winner(axis, here = false) {
    let best = null;
    for (const h of hands.values()) {
      const v = h[axis]; if (here ? h.remote : shut || (lent && !h.remote)) continue;
      if (v === null || (best && (h.priority < best.priority || (h.priority === best.priority && h.at[axis] < best.at[axis])))) continue;
      best = h;
    }
    return best && best[axis];
  }
  const thumbPedal = () => winner('p') ?? 0;
  const pedal = () => (gasLock ? 0 : thumbPedal());

  // Steering holds or centres on release, see profile().steeringHolds.
  function resolve() {
    const w = winner('w');
    steer = w ?? (profile(cfg).steeringHolds ? steer : 0);
  }

  // cfg.raceLights: like a racing car, see lights.js. Else the plain brake light: arcade = no gas; realistic = braking or
  // standing still. Engine off: all lights off.
  const braking = () => engineOn && (real() ? pedal() < -0.05 || Math.abs(out) < 0.01 : pedal() <= 0);

  // Recompute the frame; tell the owner when the bytes changed.
  const stopRate = () => (aids.onCurve() ? STOP_RATE_CURVE : STOP_RATE);
  function refresh(dt = 0) {
    if (dt && cfg.raceLights) lamps = lights.step(dt, { out, foot: auto !== null ? 0 : pedal(), auto: auto !== null, ...sign });
    const on = cfg.raceLights ? lamps : { brake: braking(), head: true, blink: false };
    if (stopping) { out = Math.sign(out) * Math.max(0, Math.abs(out) - stopRate() * dt); aids.follow(out); if (Math.abs(out) < 1e-6) { out = 0; stopping = null; sim.v = 0; } }
    else if (auto !== null) {
      out += Math.max(-(how.down ?? stopRate()) * dt, Math.min(how.up * dt, auto - out)); aids.follow(out);
      if (auto === 0 && Math.abs(out) < 1e-6) { out = 0; auto = null; sim.v = 0; }     // it has rolled out: the driver is back
    }
    else if (!real()) out = aids.gas(engineOn ? pedal() : 0, dt, cfg);   // engine off: arcade slows down like off the gas; realistic rolls out (tick)
    sentSteer = auto !== null ? sentSteer + Math.max(-AUTO_STEER * dt, Math.min(AUTO_STEER * dt, how.steer - sentSteer)) : aids.steer(steer, dt, cfg);
    const byItself = auto !== null || !!stopping?.track;
    cur = encode({ steer: sentSteer, throttle: out, track: cfg.track || byItself, head: engineOn && cfg.lights && on.head, blink: engineOn && (cfg.blink || on.blink),
                   brake: engineOn && on.brake, assist: byItself ? DEFAULT_ASSIST : cfg.assist, boost: auto !== null }).bytes;
    const key = cur.join();
    if (key === curKey) return;
    curKey = key;
    emit('bytes');
  }

  const lift = () => { if (thumbPedal() <= 0) gasLock = false; };   // pedal 0 or less, or no thumb at all

  function makeHand(priority, remote) {
    const h = { priority, remote, p: null, w: null, at: { p: 0, w: 0 } };
    h.hand = {
      pedal(v) { if (v && !shut && !(lent && !remote) && (v < 0 || !gasLock)) auto = stopping = null; h.p = v; h.at.p = ++seq; if (v === null || v <= 0) lift(); refresh(); emit('controls'); },
      wheel(v) { h.w = v; h.at.w = ++seq; resolve(); refresh(); emit('controls'); },
      off() { h.p = h.w = null; lift(); resolve(); refresh(); emit('controls'); },
    };
    return h;
  }

  function stepSound(dt) {
    arcadeV += (Math.abs(out) - arcadeV) * Math.min(1, dt * 3);
    let r = arcadeV / GEAR_TOP[arcadeGear];
    if (r > 0.92 && arcadeGear < GEAR_TOP.length - 1) arcadeGear++;
    else if (r < 0.45 && arcadeGear > 0) arcadeGear--;
    r = arcadeV / GEAR_TOP[arcadeGear];
    sound = { rpm: r, load: engineOn ? Math.abs(pedal()) : 0 };
  }

  function frame() {
    const r = real();
    const gear = sim.gear === NEUTRAL ? NEUTRAL : sim.reverse || sim.gear === REVERSE_GEAR ? REVERSE_GEAR : sim.gear;
    const gas = pedal();
    return {
      steer, sentSteer, lamps: { brake: !!(cur[14] & 0x01), head: !!(cur[14] & 0x02), blink: !!(cur[14] & 0x04) }, auto: auto !== null, pedal: thumbPedal(), out, gasLocked: gasLock, engineOn, bytes: cur,
      rpm: r ? rpmOf(sim) : sound.rpm, limiter: r && sim.limiter, gear,
      // The shift pause cuts the load; reverse is driven with the brake side.
      curve: auto === null && aids.inCurve(cfg) && out > 0, recovering: aids.recovering(cfg),
      load: r ? (sim.shiftLeft > 0 ? 0 : sim.reverse ? Math.max(0, -gas) : Math.max(0, gas)) : sound.load,
    };
  }

  const api = {
    sim,
    // 'bytes': the frame bytes changed. 'controls': a hand reported, or a halt or setCfg (steer or
    // thumb pedal may have changed). Returns the unsubscribe.
    on(event, fn) {
      if (!subs[event]) throw new Error(`unknown drive event: ${event}`);
      subs[event].add(fn);
      return () => subs[event].delete(fn);
    },
    // remote: not a hand at this computer, but a phone.
    hand(name, { priority = 0, remote = false } = {}) {
      if (!hands.has(name)) hands.set(name, makeHand(priority, remote));
      return hands.get(name).hand;
    },

    // The hands at this computer, whichever car they drive. lend(true): they drive another one now.
    handsOff() { for (const h of hands.values()) if (!h.remote) h.hand.off(); },
    here: () => ({ pedal: winner('p', true) ?? 0, steer: winner('w', true) ?? 0 }),
    lend(on) { if (on === lent) return; lent = on; if (!on && thumbPedal() > 0) gasLock = true; resolve(); refresh(); emit('controls'); },
    get lent() { return lent; },
    // No hand counts while it is shut. A gas that is held when it opens counts at once.
    shut(on) { shut = on; gasLock = false; resolve(); refresh(); emit('controls'); },

    // Advance the simulation by dt seconds (default: the time since the last tick, at most 0.1 s).
    tick(dt) {
      const t = now();
      dt ??= Math.min(0.1, (t - last) / 1000);
      last = t;
      aids.advance(dt);
      if (auto !== null || stopping) sim.v = Math.max(0, out);
      else if (real()) {
        // Engine off: no gas, brakes still work, and no reverse from standstill.
        const gas = pedal(), p = engineOn ? gas : Math.min(0, gas);
        if (engineOn || sim.v > 0.005 || sim.reverse) out = simStep(sim, p, dt);
        else { sim.v = 0; out = 0; }                   // engine off and (almost) stopped: exactly 0, no creeping
        const wanted = out;
        out = aids.gas(wanted, dt, cfg);
        if (out !== wanted) sim.v = out;               // the simulation slows down with the car
      } else {
        stepSound(dt);
      }
      refresh(dt);
      return frame();
    },
    frame() { return frame(); },                       // the current frame, without advancing
    packet: () => cur,

    // The track piece from the telemetry (null = none read).
    tile(code) { aids.tile(code); refresh(); },
    ahead(next) { aids.ahead(next); },                 // the next curve on a scanned track, see aids.js
    spin() { aids.spin(); },                           // a turn sensor reports that the car spins

    // Drive by itself at speed v (0..1) on the track. 0 = slow down, then the driver has the car again. Any gas or brake, halt() or engine off takes over again.
    // up, down: 1/s; without down, 0 rolls out as gently as every stop. steer: -1..1, only a wish for the side of the lane.
    autopilot(v, { up = AUTO_RATE, down = v ? AUTO_RATE : null, steer: side = 0 } = {}) { if (engineOn && (v || auto !== null)) { if (v) stopping = null; auto = v; how = { up, down, steer: side }; } refresh(); },

    // Safety stop: zero the controls, reset the sim, roll out gently (STOP_RATE). The gas lock stays: zeroing is not a lift.
    // now: gas off at once, for when nothing can be sent any more: the link is gone, or the page goes to sleep.
    halt(_why, { now: atOnce = false } = {}) {
      for (const h of hands.values()) h.p = h.w = null;
      stopping = atOnce || Math.abs(out) < 0.01 ? null : { track: auto !== null || !!stopping?.track };
      auto = null; steer = 0; sentSteer = 0; if (!stopping) out = 0; arcadeV = 0; arcadeGear = 0;
      simReset(sim); aids.reset(); if (stopping) { aids.follow(out); sim.v = Math.max(0, out); }
      refresh(); emit('controls');
    },
    // For the lights: slow = off the track or a slow lap, behind = close behind another car.
    signal(s) { sign = { ...sign, ...s }; },
    get stopping() { return stopping !== null; },
    // The car dropped the link: a thumb that is still on the gas must lift before the gas works again.
    linkLost() { gasLock ||= thumbPedal() > 0; api.halt('link', { now: true }); },
    linkBack() { if (thumbPedal() > 0) gasLock = true; },
    engine(on) { engineOn = on; if (!on) auto = null; refresh(); },
    setCfg(c = cfg) {
      cfg = c;
      const p = profile(cfg);                          // the only writer of these three
      sim.boost = p.boost; sim.auto = p.auto; sim.stick = p.stick;
      resolve(); refresh(); emit('controls');
    },
  };
  api.setCfg();
  return api;
}
