// Reads the track from the telemetry: learns it (createScan) and finds the car on it (createLocator). Pure.
// The car tells two things: the code of the piece it is on (byte 12) and a counter that steps when it enters
// the next piece (byte 11). WHERE on the piece it is, and how far from the centre line, it does not tell:
// the locator works that out from the speed and steering that were sent, with a Kalman filter (motion.js) that
// corrects itself at every new piece.
// Byte 11 as a piece counter comes from the OmegaSim recordings. HybridX noted it as constant. So the scan
// checks it and says so if it never steps (reason 'counter').
import { START, isPiece, isCurve, PIECES } from './track.js';
import { createFilter, DEFAULT_MOTION, wheelNoise, R_EDGE, R_SURE } from './motion.js';

export const FULL_SPEED_CM_S = DEFAULT_MOTION.k;       // speed at full throttle: 0.0119 m/s per throttle step (OmegaSim, measured)

// Splits the packet stream into pieces. feed() returns what happened: entered = a new piece began,
// steps = how many pieces the counter went on (more than 1: packets were lost),
// left = code of the piece that ended (majority of its packets, null = not read), code = first reading on this piece.
function createReader() {
  let count = null, votes = new Map(), lastCode = null, silent = 0;
  return {
    feed({ tile, count: c }) {
      const ev = { entered: false, steps: 0, left: null, code: null, noCounter: false };
      if (count !== null && c !== count) {
        ev.entered = true; silent = 0; ev.steps = Math.min(3, (c - count + 256) % 256);
        let best = 0;
        for (const [code, n] of votes) if (n > best) { best = n; ev.left = code; }
        votes = new Map();
      }
      count = c;
      if (tile !== null && isPiece(tile)) {
        if (!votes.size) ev.code = tile;
        votes.set(tile, (votes.get(tile) ?? 0) + 1);
        if (lastCode !== null && tile !== lastCode && !ev.entered) silent++;     // the code changed, the counter did not
        lastCode = tile;
      }
      ev.noCounter = silent >= 6;
      return ev;
    },
  };
}

const MAX_PIECES = 80, MAX_LAPS = 3;

// Learns the ring from start/finish to start/finish. packet(t) returns the state:
//   { phase: 'search' | 'lap' | 'done' | 'failed', pieces, lap, codes?, gap?, reason?: 'gap' | 'counter' | 'long' }
// build: buildTrack. A lap that does not close is driven again, up to MAX_LAPS times.
export function createScan({ build }) {
  const reader = createReader();
  let codes = [], st = { phase: 'search', pieces: 0, lap: 1 };
  const fail = (reason) => (st = { ...st, phase: 'failed', reason });
  return {
    get state() { return st; },
    packet(t) {
      if (st.phase === 'done' || st.phase === 'failed') return st;
      const ev = reader.feed(t);
      if (ev.noCounter) return fail('counter');
      if (!ev.entered || ev.left === null) return st;
      if (ev.left === START) {
        if (st.phase === 'lap') {
          const track = build(codes);
          if (track.closed) return (st = { ...st, phase: 'done', codes, gap: track.gap });
          st = { ...st, gap: track.gap };
          if (st.lap >= MAX_LAPS) return fail('gap');
          st.lap++;
        }
        codes = [START];
        return (st = { ...st, phase: 'lap', pieces: 1 });
      }
      if (st.phase !== 'lap') return st;
      codes.push(ev.left);
      st = { ...st, pieces: codes.length };
      return codes.length > MAX_PIECES ? fail('long') : st;
    },
  };
}

const LANE_CM = 7;            // how far a held steering moves the car off the centre line (guess: the car does not report it)
const LANE_W = 4.5;           // 1/s: how fast it gets there (critically damped, so it starts and ends softly)
const GLIDE_S = 0.22;         // a correction is blended in over this time, so the view does not jump
const HISTORY = 4;            // pieces compared when the place is unknown
const MISSED = 0.8, MISSED_CM_S = 80;      // so much of two pieces rolled at one step of the counter, and this quick: the car has not read the one between
// The car reads a piece late or not at all when it is quick (5 of 5 such steps above 150 cm/s, 25.12.2026): the wheels are right
// then, not the counter. LATE: so many piece lengths rolled when the counter steps, LONG: and it has not stepped yet.
// ROLL: the wheels turn a little more than the way when they pull.
// JUMP: cm, a correction this big is no longer only a matter for the picture (GLIDE_S). In normal laps they stay below 15.
const LATE = 1.7, LONG = 1.45, ROLL = 0.95, JUMP = 20;

// Follows the car on a known ring. packet(t) for each telemetry packet, advance(dt, out, steer) in the main loop.
// motion: the speed model (motion.js). piece: where the car is now, if known (right after a scan).
export function createLocator(track, piece = null, { motion = DEFAULT_MOTION } = {}) {
  const reader = createReader(), n = track.codes.length, filter = createFilter(motion);
  // Lengths as this car drives them: it may cut a curve.
  const ratio = track.codes.map((c) => motion.lengths[c] ?? 1), len = track.lengths.map((l, i) => l * ratio[i]);
  // Longer than the centre line = the car runs wide there. Offset to the right in cm.
  const wide = track.codes.map((c, i) => { const turn = PIECES[c].reduce((s, [, t]) => s + t, 0); return turn ? Math.max(-6, Math.min(6, -(ratio[i] - 1) * track.lengths[i] / turn)) : 0; });
  let wheel = null, turned = 0, whole = false, sent = 0;       // speed sensor: last value (null = this car has none), distance on this piece
  let idx = piece, seen = [], shown = 0, glide = 0, lateral = 0, drift = 0;
  let over = 0, late = false;       // cm that the car is farther on than its counter says, by its wheels. late: it can only be the piece read late, none is missing

  const along = () => (idx === null ? 0 : track.starts[idx] + Math.max(0, Math.min(len[idx] * 0.995, filter.p)) / ratio[idx]);
  // The shortest way round from b to a.
  const diff = (a, b) => { const d = (a - b) % track.length; return d > track.length / 2 ? d - track.length : d < -track.length / 2 ? d + track.length : d; };
  // Jump to the only place where the last codes fit; more than one or none = unknown.
  function search() {
    const fits = track.codes.map((_, i) => i).filter((i) => seen.every((c, k) => track.codes[(i - seen.length + 1 + k + n * HISTORY) % n] === c));
    return fits.length === 1 ? fits[0] : null;
  }
  return {
    // Returns { entered, piece, slipped, skipped, unsure }: entered = the car has just come to this piece. slipped = on the last one
    // the wheels turned much more or less than the piece is long: they spun or were locked. skipped = pieces in between that
    // it did not read: above 165 cm/s our car missed the start piece, 1 of 9 straights (25.12.2026). Its counter does not
    // notice either, but the wheels have rolled the way of two pieces and the code is the one after next. Where both codes
    // are the same it may have read the piece late as well. Then the counter is followed, pose().ahead says how much
    // farther on the car may be, and the next other code decides. unsure: the time of the last piece says nothing.
    packet(t) {
      const ev = reader.feed(t), before = along(), known = idx !== null, was = idx;
      let slipped = false, steps = ev.steps, unsure = false; const skipped = [];
      if (t.speed > 0) wheel = t.speed; else if (wheel !== null) wheel = 0;
      if (ev.entered) {
        if (known) {
          const back = filter.v < -3;                         // rolling back: onto the end of the piece before
          const a = (was + 1) % n, b = (was + 2) % n;
          if (steps === 1 && whole && wheel !== null && !back && ev.code !== track.codes[a] && ev.code === track.codes[b] && filter.v > MISSED_CM_S && turned + over > MISSED * (len[was] + len[a])) steps = 2;
          if (!back) for (let k = 1; k < steps; k++) skipped.push((was + k) % n);
          idx = (idx + (back ? n - 1 : steps)) % n;
          slipped = whole && wheel !== null && !back && steps === 1 && turned > 0 && Math.abs(turned / len[was] - 1) > 0.32;
          const doubt = over;
          if (steps !== 1 || back || !whole || late || filter.v < MISSED_CM_S) over = 0;
          else if (over) { over += turned * ROLL - len[was]; if (over < 0.6 * len[idx]) over = 0; }       // a short piece after a late one: all is well again
          if (!over && !doubt && steps === 1 && !back && whole && wheel !== null && filter.v > MISSED_CM_S && turned > LATE * len[was]) over = turned * ROLL - len[was];
          over = Math.min(over, len[idx]); late = false;
          if (over || doubt) { unsure = true; slipped = false; }
          turned = 0; whole = true;                             // from now on whole pieces are measured
          let left = 0; for (let k = 0; k < steps; k++) left += len[(was + k) % n];
          if (back) filter.edge(-len[idx], len[idx]); else filter.edge(left, 0, over || doubt ? R_SURE : R_EDGE);       // after a late piece ahead tells the rest
        }
      } else if (known) filter.within(len[idx]);
      if (ev.code !== null) {
        seen = [...seen, ev.code].slice(-HISTORY);
        const here = idx;
        if (ev.code === START && track.codes.filter((c) => c === START).length === 1) idx = track.codes.indexOf(START);
        else if (idx === null || track.codes[idx] !== ev.code) idx = search();
        if (idx !== here) over = 0; else if (over && track.codes[(idx + 1) % n] !== ev.code) late = true;
        if (idx !== null && idx !== here) { if (ev.entered) filter.edge(filter.p); else filter.place(len[idx]); }
      }
      // The sensor reads nothing below about 13 cm/s and holds its last value for a moment when the car stops.
      if (wheel) filter.speed(sent < 0 ? -wheel : wheel, wheel > 24 || sent > 0.15 ? wheelNoise(wheel) : 12);
      else if (wheel === 0 && !sent) filter.speed(0, 5);
      if (idx !== null && known) glide += diff(before, along());
      return { entered: ev.entered, piece: idx, slipped, skipped, unsure };
    },
    // out, steer: what the car was sent, -1..1
    advance(dt, out, steer) {
      filter.predict(dt, out); sent = out; turned += (wheel ?? 0) * dt;
      glide *= Math.exp(-dt / GLIDE_S);
      const goal = (idx === null ? 0 : wide[idx]) + steer * LANE_CM * Math.min(1, Math.abs(filter.v) / 35);
      for (let left = dt; left > 1e-6; left -= 0.02) { const h = Math.min(left, 0.02); drift += (LANE_W * LANE_W * (goal - lateral) - 2 * LANE_W * drift) * h; lateral += drift * h; }
      if (idx !== null) shown = along() + glide;
    },
    // known false: the place is lost (the last one is kept) until start/finish or a unique row of pieces.
    // v: cm/s. sigma: how sure the place is, in cm.
    // sensor: the speed is measured, not only estimated.
    // ahead: cm that it may be farther on than s: its wheels have rolled more than its counter says, or s still glides to the
    // place just found (up to 37 cm behind, a whole piece too late for the brakes).
    pose: () => ({ ahead: idx === null ? 0 : over + (glide < -JUMP ? Math.min(-glide, 2 * len[idx]) : 0) + (whole && wheel !== null && filter.v > MISSED_CM_S && turned > LONG * len[idx] ? Math.min(turned * ROLL - len[idx], len[(idx + 1) % n]) : 0), sensor: wheel !== null, s: shown, lateral, known: idx !== null, piece: idx, v: filter.v, scale: filter.c, sigma: filter.sigma }),
    // The next curve or other piece: { code, gap (cm) }, or null.
    next() {
      if (idx === null) return null;
      let gap = track.lengths[idx] - (along() - track.starts[idx]);
      for (let k = 1; k < Math.min(n, 5); k++) { const i = (idx + k) % n; if (isCurve(track.codes[i])) return { code: track.codes[i], gap }; gap += track.lengths[i]; }
      return null;
    },
  };
}
