// The drive over the place on the track: speed, push to the side, side force, force along the road (along), the offset from
// the middle of the road, gas and brake (pedal, see pedal.js) and the time since the lap began, for this lap, the last and the
// best one.
// Pure. One value per STEP cm, so laps can be compared at the same place.
const STEP = 4;

export function createLapData(length) {
  const n = Math.max(8, Math.round(length / STEP)), empty = () => ({ v: new Array(n).fill(null), push: new Array(n).fill(null), g: new Array(n).fill(null), along: new Array(n).fill(null), off: new Array(n).fill(null), pedal: new Array(n).fill(null), t: new Array(n).fill(null), time: null });
  let now = empty(), last = null, best = null, at = null, whole = false;
  return {
    n, get now() { return now; }, get last() { return last; }, get best() { return best; }, get at() { return at; },
    // pose from the locator, push, side force and force along the road in g, offset in cm.
    add(pose, push, g, along = null, off = null, pedal = null, t = null) {
      if (!pose.known) return;
      const i = Math.floor((((pose.s / length) % 1) + 1) % 1 * n) % n;
      if (t !== null && t < 0.5 && i > n * 0.8) return;       // the lap has just begun, the place still glides over the line (locate.js)
      // Fill what was driven between two packets.
      if (at !== null) { let k = at, steps = (i - at + n) % n; if (steps < n / 6) while (steps-- > 0) { k = (k + 1) % n; now.v[k] = pose.v; now.push[k] = push; now.g[k] = g; now.along[k] = along; now.off[k] = off; now.pedal[k] = pedal; now.t[k] = t; } }
      now.v[i] = pose.v; now.push[i] = push; now.g[i] = g; now.along[i] = along; now.off[i] = off; now.pedal[i] = pedal; now.t[i] = t; at = i;
    },
    // A lap is over. time: s, or null when it does not count.
    lap(time) {
      if (whole && time !== null) { now.time = time; last = now; if (!best || time < best.time) best = now; }
      whole = true; now = empty(); if (at !== null) at = n - 1;       // the new lap is filled from the line on, not from the end of the old one
    },
    // How far behind another lap this one is at every place, in s. null where one of them has no value.
    behind: (lap, other) => lap.t.map((t, i) => (t === null || other.t[i] === null ? null : t - other.t[i])),
    // Time per piece of a lap against another one: [{ piece, lost (s) }], most first. Pieces that are not whole are left out.
    against(track, lap, other) {
      const d = this.behind(lap, other), index = (s) => Math.min(n - 1, Math.max(0, Math.floor(s / length * n))), out = [];
      track.starts.forEach((s, piece) => { const a = piece ? d[index(s)] : 0, b = piece === track.starts.length - 1 && lap.time && other.time ? lap.time - other.time : d[index(s + track.lengths[piece])]; if (a !== null && b !== null) out.push({ piece, lost: b - a }); });
      return out.sort((a, b) => b.lost - a.lost);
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
