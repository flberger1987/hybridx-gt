// ---- Settings: one object, saved as JSON ----
import { DEFAULT_ASSIST } from '../protocol.js';
import { DEFAULT_CAR } from './garage.js';
export const DEFAULTS = { lang: '', realism: 'scale', shifter: 'swipe', controls: 'sliders', mode: 'arcade', gearbox: 'manual', sound: true, volume: 0.6, unit: 'kmh', topSpeed: 300,
                          lights: true, raceLights: true, blink: false, track: true, assist: DEFAULT_ASSIST,
                          aids: 'sport', curveSpeed: 0.7,   // driving aids, see aids.js (curveSpeed 1 = no limit)
                          trackCodes: null, motion: null, pilotLevel: 'calm', rivalLevel: 'calm', phoneAids: 'sport', heat: 'v', heat3d: false, tune: null, handTune: null, remote: true, grips: {}, across: {}, raceStart: 'grid', raceLaps: 5, camera: 'cockpit', daytime: 'day', car: DEFAULT_CAR, garage: {},   // the scanned track, the calibration (motion.js), the autopilot (pilot.js), the 3D view (world.js), the cars (garage.js)
                          tiltDeg: 25, tiltCentre: 0,   // tilt steering: degrees for full lock, and the straight-ahead angle
                          pads: 'auto' };   // controls on the screen: 'auto' = on touch screens, 'on' = always
const KEY = 'hybridx.settings';

// Saved settings (or nothing) in, a full current-version cfg out. Pure.
export function migrate(saved) {
  const c = { ...DEFAULTS, ...saved };
  // v2: swipe became the default shifter. Older saved settings get it once; later choices are kept.
  if (!(c.ver >= 2)) { c.shifter = 'swipe'; c.ver = 2; }
  // v3: the real-car test showed the old default assist 0x60 barely helps; High (0x22) became the default.
  if (!(c.ver >= 3)) { if (c.assist === 0x60) c.assist = DEFAULT_ASSIST; c.ver = 3; }
  return c;
}

// How far full steering moves a car across, in cm, by its Bluetooth name (linetest.js). null: not measured, no racing line.
export const acrossOf = (cfg, car) => cfg.across?.[car] ?? null;
// What it learned on the racing line does not fit the middle of the lane.
export const levelKey = (cfg, car, level) => (acrossOf(cfg, car) ? `${level}+line` : level);
// What the Automodus learned about the grip, per car (its Bluetooth name) and level, on the track it was learned on.
export const learned = (cfg, car, track, level) => { const g = cfg.grips?.[car]; return g && g.track === track.codes.join() ? g[level] ?? null : null; };
export const withLearned = (cfg, car, track, level, grip) => { const key = track.codes.join(), old = cfg.grips?.[car]; return { ...cfg.grips, [car]: { ...(old?.track === key ? old : {}), track: key, [level]: grip } }; };

// Every fact other modules derive from the settings, worked out in one place. Pure.
export function profile(cfg) {
  const real = cfg.mode === 'real', manual = real && cfg.gearbox === 'manual';
  return {
    real, manual,
    swipeOn: manual && cfg.shifter === 'swipe',
    stick: cfg.gearbox === 'manual' && cfg.shifter === 'stick',   // sim.stick: the H-stick is the shifter
    auto: cfg.gearbox === 'auto',                                  // sim.auto: the app shifts
    boost: cfg.realism === 'boost' ? 2 : 1,                        // sim.boost: how much faster the physics run
    // Realistic mode keeps the steering where the thumb left it, like a real wheel. Not with Track mode on:
    // there the car's lane assist steers, and any held steer value fights it (real-car test 2026-12).
    steeringHolds: real && !cfg.track,
    tilt: cfg.controls === 'tilt',
    wheel: cfg.controls === 'wheel',
  };
}

// storage: anything with getItem / setItem. Blocked or broken storage (private mode, cookies off) must not
// stop the app: the settings then last for this visit. cfg is mutated in place and shared by reference.
export function createSettings({ storage }) {
  let saved = {};
  try { saved = JSON.parse(storage.getItem(KEY) || '{}') ?? {}; } catch { /* no saved settings */ }
  const cfg = migrate(saved), subs = [];
  const save = () => { try { storage.setItem(KEY, JSON.stringify(cfg)); } catch { /* keep going */ } };
  if (saved.ver !== cfg.ver) save();   // a migration runs once: store its result at once
  return {
    cfg,
    set(key, value) { cfg[key] = value; save(); subs.forEach((fn) => fn(cfg)); },
    subscribe(fn) { subs.push(fn); },
  };
}

// The app's own instance. Reading localStorage itself can throw when storage is blocked; Node has none.
const appStorage = () => { try { return globalThis.document ? localStorage : null; } catch { return null; } };
export const settings = createSettings({ storage: appStorage() });
export const cfg = settings.cfg;
