// The digital twin: the app's own code (locator, pilot, throttle) drives a simulated car with the tyres that were measured on
// ours. Tries a tuning here before it goes on the real track.
//   node tools/twin.mjs                          as it drives now
//   node tools/twin.mjs brake=1.1 grip=1.25      with other values (names as in tools/command.mjs)
// Prints for good, middling and little grip: mean lap from the fifth on, how often it left the track, and how far it ran wide at
// most (7 cm is the edge). Checked against 24 real laps of 26.12.2026: 10.1 to 10.3 s here, 10.14 to 10.35 s there, and most
// pieces within 0.05 s. It knows our track only: the way per piece comes from recordings.
import { buildTrack, bendOf } from '../js/track.js';
import { createLocator } from '../js/locate.js';
import { createPilot } from '../js/pilot.js';
import { createDrive } from '../js/drive.js';
import { createSlideWatch } from '../js/slide.js';
import { DEFAULTS } from '../js/settings.js';
import { describe, stepFromFrame, CM_S_PER_STEP } from '../protocol.js';

const CODES = [1, 2, 3, 4, 4, 2, 2, 4, 4, 2, 2, 2, 2, 2, 2, 3, 4, 4, 2, 4, 2, 4, 2, 2, 2];
const MOTION = { k: 147.2, u0: 0, lengths: { 1: 1, 2: 1, 3: 0.985, 4: 1.112 }, fitted: true };
const TUNE = { grip: 1.2, pull: 1.75, brake: 1, top: 1.25, lane: 1, lead: 0.2, bite: 0.28, slide: 0.16, boost: 1, learn: true };
// What the car had learned at the end of those laps.
const LEARNED = [1.545, 1.545, 1.182, 1.182, 1.074, 1.164, 1.545, 1.545, 1.364, 1.545, 1.518, 1.465, 1.412, 1.491, 1.545, 1.182, 1.182, 1.545, 1.545, 1.545, 1.545, 1.545, 1.545, 1.545, 1.545];
// cm that the car drives more or less than the filter expects on a piece: it runs wide or cuts.
const WIDE = { 1: 5, 2: 8, 3: -1.5, 4: -0.5, 5: -2, 6: -3, 7: 5, 8: 5, 14: 3.5, 15: 10, 16: -4, 17: -3, 18: -7, 19: 5, 21: 5 };
// The tyres only pull or brake while the wheels turn quicker or slower than the road goes by. Measured on both our cars: force
// along the road in g = slip * 0.8, up to 0.09 g ahead and 0.14 g back. Beyond that the wheels only spin or lock.
const GRIP = { slip: 0.8, drive: 0.09, brake: 0.141, wheel: 0.973 };
const RADIO_S = 0.065, MOTOR_S = 0.11, EDGE = 7;      // s, s, cm
const LATE = 0.06;                     // so often it reads a piece up to 18 cm late, above 120 cm/s

const T = buildTrack(CODES), n = CODES.length, bend = CODES.map((_, i) => bendOf(T, i)), way = CODES.map((c, i) => (MOTION.lengths[c] * T.lengths[i] + (WIDE[i] ?? 0)) / T.lengths[i]);
const swings = CODES.map((_, k) => bend[k] !== 0 && [k + n - 1, k + 1].some((o) => Math.sign(bend[o % n]) === -Math.sign(bend[k])));

// side, change: the grip across the road in g, and where the bend changes its side.
export function run({ tune = {}, side = 0.2, change = 0.175, seed = 1, laps: want = 13, level = 'limit', grip = LEARNED } = {}) {
  let r = seed; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647, noise = (s) => s * (rnd() + rnd() + rnd() + rnd() - 2) * 1.73;
  const all = { ...TUNE, ...tune }, loc = createLocator(T, null, { motion: MOTION }), d = createDrive({ cfg: { ...DEFAULTS }, now: () => 0 }), slide = createSlideWatch(), p = createPilot(T, { level, motion: MOTION, grip, tune: all, across: 6.4 });
  let late = 0, told = n - 1, t = 0, s = T.length - 20, v = 0, w = 0, u = 0, seq = 0, count = 0, piece = n - 1, out = 0, outV = 0, last = null, felt = 0, kap = 0, began = null, widest = 0, sentLast = null, restless = 0; const radio = [], laps = [];
  while (laps.length < want && t < 400) {
    const gap = 0.026 + rnd() * 0.006;                    // s between two packets
    for (let k = 0; k < 2; k++) {
      const c = p.drive(loc.pose(), slide.push); d.autopilot(Math.max(1e-4, c.throttle), { up: p.up, down: p.down, steer: c.steer }); const f = d.tick(gap / 2), sent = stepFromFrame(d.packet()) / 127; loc.advance(gap / 2, sent, f.sentSteer); radio.push([t + RADIO_S, sent]); if (sentLast !== null) restless += Math.abs(sent - sentLast); sentLast = sent;
      for (let h = 0; h < 6; h++) {
        const dt = gap / 12; t += dt; while (radio.length && radio[0][0] <= t) u = radio.shift()[1];
        kap += (bend[piece] - kap) * Math.min(1, v * dt / 9); const most = swings[piece] ? change : side, need = v * v * Math.abs(kap) / 981, has = Math.min(need, most), left = Math.sqrt(Math.max(0.05, 1 - (has / most) ** 2));
        // The tyres pull with the slip, less in a curve; the motor follows the throttle and feels the load.
        const pull = Math.max(-GRIP.brake * Math.max(left, 0.6), Math.min(GRIP.drive * Math.max(left, 0.55), GRIP.slip * (GRIP.wheel * w / Math.max(v, 10) - 1))); felt = pull - has * 0.05;
        w = Math.max(0, w + ((148 * u - w) / MOTOR_S - pull * 981 * 0.15) * dt); v = Math.max(0, v + felt * 981 * dt);
        outV = (outV + Math.max(0, need - most) * 981 * dt) * Math.exp(-dt / 0.3); out += outV * dt; if (need <= most) out *= Math.exp(-dt / 0.3); widest = Math.max(widest, out); if (out > EDGE) return { laps, off: piece, widest, restless: 0 };
        s += v / way[piece] * dt; if (s >= T.length) { s -= T.length; if (began !== null) laps.push(t - began); began = t; } const now = T.starts.findLastIndex((x) => x <= s); if (now !== piece) { piece = now; late = v > 120 && rnd() < LATE ? rnd() * 18 : 0; } else if (told !== piece && s - T.starts[piece] >= late) { count = (count + 1) & 255; told = piece; }
      }
    }
    const b = new Uint8Array(20), g = (x) => Math.round(x * 99) & 255, steps = Math.round((w + noise(1 + 0.05 * w)) / CM_S_PER_STEP); b[1] = g(-(felt + noise(0.012))); b[2] = g(-1); b[3] = g(-(Math.min(v * v * Math.abs(kap) / 981, swings[piece] ? change : side) * Math.sign(kap) + noise(0.03)));
    b[9] = ++seq & 255; b[10] = 149; b[11] = count; b[12] = CODES[told]; b[14] = 0xdf; b[16] = steps < 11 ? 0 : steps;
    const tel = describe(b), at = loc.packet(tel); slide.packet(tel, loc.pose(), T); if (at.entered && at.piece !== null) { p.piece(at.piece, last === null ? null : t - last, t, at.slipped, at.skipped, at.unsure); last = t; }
  }
  return { laps, off: null, widest, restless: restless / (laps.length + 1) };
}
// Eight drives for each grip: { lap (s), off (of 8), widest (cm) }.
export const trial = (tune = {}) => [[0.215, 0.19], [0.2, 0.175], [0.19, 0.165]].map(([side, change]) => { const all = [1, 7, 23, 91, 5, 17, 42, 77].map((seed) => run({ tune, side, change, seed })), times = all.flatMap((q) => q.laps.slice(4)); return { lap: times.reduce((a, b) => a + b, 0) / times.length, off: all.filter((q) => q.off !== null).length, widest: Math.max(...all.map((q) => q.widest)), restless: Math.max(...all.map((q) => q.restless)) }; });

if (process.argv[1] === (await import('node:url')).fileURLToPath(import.meta.url)) {
  const tune = Object.fromEntries(process.argv.slice(2).map((x) => x.split('=')).map(([k, v]) => [k, +v]));
  for (const [name, q] of [['now', trial()], ...(Object.keys(tune).length ? [[Object.entries(tune).map((e) => e.join('=')).join(' '), trial(tune)]] : [])]) console.log(name.padEnd(28), q.map((x) => `${Number.isFinite(x.lap) ? x.lap.toFixed(2) : ' –  '} s  off ${x.off}/8  wide ${x.widest.toFixed(1)} cm  gas ${x.restless.toFixed(1)}`).join('  |  '));
}
