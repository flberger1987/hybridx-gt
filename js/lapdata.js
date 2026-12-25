// The drive over the place on the track: speed, push to the side, side force, gas and brake (along) and the offset from
// the middle of the road, for this lap, the last and the best one.
// Pure. One value per STEP cm, so laps can be compared at the same place.
const STEP = 4;

export function createLapData(length) {
  const n = Math.max(8, Math.round(length / STEP)), empty = () => ({ v: new Array(n).fill(null), push: new Array(n).fill(null), g: new Array(n).fill(null), along: new Array(n).fill(null), off: new Array(n).fill(null), time: null });
  let now = empty(), last = null, best = null, at = null, whole = false;
  return {
    n, get now() { return now; }, get last() { return last; }, get best() { return best; }, get at() { return at; },
    // pose from the locator, push, side force and force along the road in g, offset in cm.
    add(pose, push, g, along = null, off = null) {
      if (!pose.known) return;
      const i = Math.floor((((pose.s / length) % 1) + 1) % 1 * n) % n;
      // Fill what was driven between two packets.
      if (at !== null) { let k = at, steps = (i - at + n) % n; if (steps < n / 6) while (steps-- > 0) { k = (k + 1) % n; now.v[k] = pose.v; now.push[k] = push; now.g[k] = g; now.along[k] = along; now.off[k] = off; } }
      now.v[i] = pose.v; now.push[i] = push; now.g[i] = g; now.along[i] = along; now.off[i] = off; at = i;
    },
    // A lap is over. time: s, or null when it does not count.
    lap(time) {
      if (whole && time !== null) { now.time = time; last = now; if (!best || time < best.time) best = now; }
      whole = true; now = empty();
    },
    // Where time is lost against a plan (cm/s at a place): [{ piece, lost (s) }], most first.
    losses(track, plan, lap = last) {
      if (!lap) return [];
      const out = track.codes.map((_, piece) => ({ piece, lost: 0 })), step = length / n;
      for (let i = 0; i < n; i++) { const s = (i + 0.5) * step, piece = track.starts.findLastIndex((x) => x <= s), v = lap.v[i]; if (v > 5) out[piece].lost += step / v - step / Math.max(5, plan(s)); }
      return out.sort((a, b) => b.lost - a.lost);
    },
  };
}
