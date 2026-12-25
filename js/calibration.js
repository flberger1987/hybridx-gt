// The calibration drive: some laps, each at another steady speed. The times between the piece edges give the speed
// model and how long each kind of piece is for this car (motion.js). Pure; the page drives the car.
import { tr } from './i18n.js';
import { isCurve } from './track.js';
import { createStopwatch, fitMotion } from './motion.js';

const LAPS = [0.21, 0.27, 0.33, 0.39], LAPS_TIGHT = [0.2, 0.24, 0.28, 0.32];       // with a hairpin
const HAIRPINS = new Set([0x05, 0x06]);

export function createCalibration(track) {
  const laps = track.codes.some((c) => HAIRPINS.has(c)) ? LAPS_TIGHT : LAPS;
  const watch = createStopwatch(), runs = [];
  let lap = 0, left = 0, last = null;
  return {
    // The throttle for now, and how far it is: 0..1.
    get speed() { return laps[Math.min(lap, laps.length - 1)]; },
    get progress() { return Math.min(1, (lap * (track.codes.length + 1) + left) / (laps.length * (track.codes.length + 1))); },
    get lap() { return Math.min(lap + 1, laps.length); }, laps: laps.length,
    throttle(u) { watch.throttle(u); },
    // t: seconds. at: { entered, piece } from the locator. Returns true when the drive is over.
    packet(t, at) {
      if (at.entered) {
        const run = watch.edge(t);
        if (run && last !== null && at.piece !== null && at.piece === (last + 1) % track.codes.length) runs.push({ ...run, code: track.codes[last], length: track.lengths[last] });
        if (at.piece !== null && ++left > track.codes.length) { left = 0; lap++; }
        last = at.piece;
      }
      return lap >= laps.length;
    },
    // { motion, error } or { reason }
    result: () => fitMotion(runs),
    hasCurve: track.codes.some(isCurve),
  };
}

// Keeps the last minutes of packets and commands, to look at a skid or an unknown byte later.
export function createRecorder({ max = 6000, now = () => performance.now() } = {}) {
  const rows = []; const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return {
    add(bytes, sent, pose) { const row = [Math.round(now()), hex(bytes), hex(sent), pose ? [pose.piece, +pose.s.toFixed(1), +pose.v.toFixed(1)] : null]; rows.push(row); if (rows.length > max) rows.splice(0, rows.length - max); return row; },
    get length() { return rows.length; },
    json: (extra) => JSON.stringify({ format: 'carrera-hybrid-messung-1', columns: ['ms', 'vom Auto', 'zum Auto', tr('[Teil, cm, cm/s] geschätzt')], ...extra, rows }),
  };
}
