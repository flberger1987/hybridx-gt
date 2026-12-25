// A simulated car on a simulated track: a CarTransport (see car-session.js), so the whole app runs without a car.
// It takes the same command frames and answers with the same notifications as far as they are known.
import { stepFromFrame, CM_S_PER_STEP } from '../protocol.js';
import { buildTrack, PIECES } from './track.js';
import { FULL_SPEED_CM_S } from './locate.js';
import { steadySpeed } from './motion.js';

// start, hairpin right, 4 straights, 4 right, left, straight
export const DEMO_CODES = [0x01, 0x06, 0x02, 0x02, 0x02, 0x02, 0x04, 0x04, 0x04, 0x04, 0x03, 0x02];
const TICK_MS = 45;

// motion: how this car really moves, see motion.js. across: full steering moves it this
// far to the side, in cm; inside a curve the way is shorter. sensors: also send speed and acceleration like our car does
// (see describe in protocol.js); false = an older car without them.
export function createDemoCar({ codes = DEMO_CODES, clock = globalThis, motion = { k: FULL_SPEED_CM_S, u0: 0, lengths: {} }, tau = 0.15, sensors = true, start = 0.7, name = 'DEMO-AUTO', across = 5 } = {}) {
  const track = buildTrack(codes), dataFns = new Set(), closedFns = new Set();
  let timer = null, want = 0, turn = 0, aside = 0, v = 0, s = track.length * start, count = 0, piece = null, seq = 0;

  const bendAt = (k) => PIECES[codes[k]].reduce((sum, [, angle]) => sum + angle, 0) / track.lengths[k];
  function tick(dt = TICK_MS / 1000) {
    const before = v;
    v += (steadySpeed(motion, want) - v) * Math.min(1, dt / tau);
    aside += (turn * across - aside) * Math.min(1, dt / 0.35); const curve = piece === null ? 0 : bendAt(piece);
    s = (s + v * dt / (motion.lengths[codes[piece ?? 0]] ?? 1) / (1 - curve * aside) + track.length) % track.length;
    let now = track.starts.length - 1;
    while (track.starts[now] > s) now--;
    if (piece !== null && now !== piece) count = (count + 1) & 0xff;
    piece = now;
    const b = new Uint8Array(20);
    b[9] = seq = (seq + 1) & 0xff; b[10] = 150; b[11] = count; b[12] = codes[piece];
    if (sensors) {
      const bend = bendAt(piece), g = (cm) => Math.round(cm / 981 * 99);
      b[1] = -g((v - before) / dt); b[2] = -99; b[3] = -g(v * v * bend); b[14] = 0xdf + Math.round(want * 127);
      const steps = Math.round(Math.abs(v) / CM_S_PER_STEP); b[16] = steps < 11 ? 0 : steps + (seq % 3) - 1;
    }
    for (const fn of [...dataFns]) fn(b);
  }
  const link = {
    name,
    async open() { clock.clearInterval(timer); timer = clock.setInterval(() => tick(), TICK_MS); },
    async write(bytes) { want = stepFromFrame(bytes) / 127; turn = (bytes[7] > 127 ? bytes[7] - 256 : bytes[7]) / 127; },
    onData(fn) { dataFns.add(fn); return () => dataFns.delete(fn); },
    onClosed(fn) { closedFns.add(fn); return () => closedFns.delete(fn); },
    close() { clock.clearInterval(timer); want = v = 0; for (const fn of [...closedFns]) fn(); },
  };
  return { tick, track, get s() { return s; }, get v() { return v; }, transport: { available: async () => ({ ok: true }), request: async () => link } };
}
