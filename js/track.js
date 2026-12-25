// Track geometry: from the piece codes the car reads to a centre line in cm. Pure.
// Coordinates: x right, y ahead, heading in radians, 0 = +y, clockwise positive (a right curve adds).
// Sizes: straight 43.3 x 25 cm and curve radius 37.5 / 112.5 cm (Carrera). They fit together exactly:
// 43.3 = 2 * 37.5 / sqrt(3). The hairpin (half a straight, then 180 degrees at half the radius) and the
// small 30 degree curve are the OmegaSim project's measurements. Start, pit and narrow pieces count as a
// plain straight: their real length is not confirmed.
export const START = 0x01, WIDTH_CM = 25;
const R1 = 37.5, R2 = 3 * R1, STRAIGHT = 2 * R1 / Math.sqrt(3), HAIRPIN_R = R1 / 2;
const line = [STRAIGHT, 0];
const arc = (r, deg) => [r * Math.abs(deg) * Math.PI / 180, deg * Math.PI / 180];

// code -> segments [length in cm, turn in radians]
export const PIECES = {
  0x01: [line], 0x02: [line], 0x07: [line], 0x0a: [line],
  0x03: [arc(R1, -60)], 0x04: [arc(R1, 60)],
  0x05: [[STRAIGHT / 2, 0], arc(HAIRPIN_R, -180)], 0x06: [[STRAIGHT / 2, 0], arc(HAIRPIN_R, 180)],
  0x08: [arc(R2, -30)], 0x09: [arc(R2, 30)],
  0x0b: [arc(R1, -30)], 0x0c: [arc(R1, 30)],
};
export const isPiece = (code) => code in PIECES;
export const isCurve = (code) => PIECES[code]?.some(([, turn]) => turn !== 0) ?? false;

// How much the car turns per cm on piece i of a track (right = positive).
export const bendOf = (track, i) => PIECES[track.codes[i]].reduce((s, [, turn]) => s + turn, 0) / track.lengths[i];

const SAMPLE_CM = 1.5;
const GAP_CM = 15, GAP_DEG = 20;        // a real layout has some play; a missing piece is far more than this

// codes: the pieces in driving order. Returns { codes, points, starts, lengths, length, gap, angle, closed }.
// points: { x, y, h, s, piece } along the centre line; starts[i]: s where piece i begins.
export function buildTrack(codes) {
  const points = [{ x: 0, y: 0, h: 0, s: 0, piece: 0 }], starts = [], lengths = [];
  let x = 0, y = 0, h = 0, s = 0;
  codes.forEach((code, piece) => {
    starts.push(s);
    for (const [len, turn] of PIECES[code]) {
      const n = Math.ceil(len / SAMPLE_CM), x0 = x, y0 = y, h0 = h, r = turn ? len / turn : 0;
      for (let i = 1; i <= n; i++) {
        const f = i / n; h = h0 + turn * f;
        x = turn ? x0 + r * (Math.cos(h0) - Math.cos(h)) : x0 + Math.sin(h0) * len * f;
        y = turn ? y0 + r * (Math.sin(h) - Math.sin(h0)) : y0 + Math.cos(h0) * len * f;
        points.push({ x, y, h, s: s + len * f, piece });
      }
      s += len;
    }
    lengths.push(s - starts[piece]);
  });
  const gap = Math.hypot(x, y), turns = h / (2 * Math.PI);
  const angle = Math.abs(turns - Math.round(turns)) * 360;
  return { codes: [...codes], points, starts, lengths, length: s, gap, angle, closed: codes.length >= 3 && gap <= GAP_CM && angle <= GAP_DEG };
}

// The place at s cm (any number, the track is a ring), lateral cm to the right of the centre line.
export function poseAt(track, s, lateral = 0) {
  const p = track.points, at = ((s % track.length) + track.length) % track.length;
  let lo = 0, hi = p.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (p[mid].s <= at) lo = mid; else hi = mid; }
  const a = p[lo], b = p[hi], f = (at - a.s) / (b.s - a.s || 1), h = a.h + (b.h - a.h) * f;
  return { x: a.x + (b.x - a.x) * f + Math.cos(h) * lateral, y: a.y + (b.y - a.y) * f - Math.sin(h) * lateral, h, piece: b.piece };
}

// SVG: the centre line as a path (north up) and a viewBox that fits the whole road.
export function trackSvg(track) {
  const xs = track.points.map((p) => p.x), ys = track.points.map((p) => -p.y), m = WIDTH_CM;
  const x = Math.min(...xs) - m, y = Math.min(...ys) - m;
  return { d: 'M' + track.points.map((p) => `${p.x.toFixed(1)} ${(-p.y).toFixed(1)}`).join('L') + (track.closed ? 'Z' : ''),
           viewBox: [x, y, Math.max(...xs) + m - x, Math.max(...ys) + m - y].map((v) => v.toFixed(1)).join(' ') };
}
