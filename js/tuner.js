// Looks for better settings by itself: changes one value, drives a lap to get used to it and one that counts, and keeps it if that was
// quicker and the car did not slide. Pure. The pilot's own learning (grip, pull) goes on until it brings nothing more; then this takes over.
import { tr } from './i18n.js';
const STEPS = [
  { key: 'lead', by: 0.03, min: 0.05, max: 0.32 }, { key: 'brake', by: 0.1, min: 0.6, max: 1.8 }, { key: 'bite', by: 0.04, min: 0.12, max: 0.45 },
  { key: 'pull', by: 0.15, min: 0.6, max: 2.5 }, { key: 'grip', by: 0.06, min: 0.7, max: 1.6 }, { key: 'top', by: 0.08, min: 0.5, max: 1.25 },
];
const LAPS = 1, BETTER = 0.005, ROUNDS = 1;       // lap times of our car scatter by 0.3 %

export function createTuner(tune) {
  let best = { ...tune }, ref = null, times = [], step = 0, dir = 1, trial = null, misses = 0, done = false, warm = 1, note = tr('misst die Ausgangszeit');
  const mean = () => times.reduce((a, b) => a + b, 0) / times.length;
  const clean = (v) => Math.round(v * 1000) / 1000;
  function next() {
    for (let tries = 0; tries < STEPS.length * 2; tries++) {
      if (misses >= STEPS.length * 2 * ROUNDS) break;
      const { key, by, min, max } = STEPS[step % STEPS.length], value = clean(best[key] + dir * by);
      if (value >= min && value <= max) { trial = { key, value }; note = `probiert ${key} ${value}`; return { ...best, [key]: value }; }
      turn();
    }
    done = true; trial = null; note = 'fertig'; return best;
  }
  function turn() { misses++; if (dir === 1) dir = -1; else { dir = 1; step++; } }
  return {
    get best() { return best; }, get done() { return done; }, get note() { return note; }, get trial() { return trial; }, get time() { return ref; },
    // After every lap. time: s, or null if it did not count; slid: the car slid or left the track. Returns new settings or null.
    lap(time, slid = false) {
      if (done) return null;
      if (slid && trial) { times = []; turn(); warm = 1; return next(); }      // too much: back at once
      if (time === null) { times = []; return null; }
      if (warm > 0) { warm--; return null; }                                  // the first lap with new values starts with the old speed
      times.push(time); if (times.length < LAPS) return null;
      const t = mean(); times = []; warm = 1;
      if (ref === null) { ref = t; return next(); }
      if (t < ref * (1 - BETTER)) { ref = t; best = { ...best, [trial.key]: trial.value }; misses = 0; }      // once more the same way
      else turn();
      return next();
    },
  };
}
