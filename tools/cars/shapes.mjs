// Simple solids for the few parts the models lack (light strips, lamp bowls). All return { pos, nor, tri }.
import { sub, add, dot, cross, unit, len } from './mesh.mjs';

// Normals that are soft over gentle bends and hard over edges. Splits corners where needed.
export function creased(pos, tri, angle = 32) {
  const cos = Math.cos(angle * Math.PI / 180), key = (p) => p.map((v) => Math.round(v * 2e4)).join(), at = new Map(), face = tri.map(([a, b, c]) => cross(sub(pos[b], pos[a]), sub(pos[c], pos[a]))), un = face.map(unit), out = { pos: [], nor: [], tri: [] }, seen = new Map();
  tri.forEach((t, i) => t.forEach((v) => { const k = key(pos[v]); (at.get(k) ?? at.set(k, []).get(k)).push(i); }));
  tri.forEach((t, i) => { if (len(face[i]) < 1e-12) return; out.tri.push(t.map((v) => { const k = key(pos[v]); let n = [0, 0, 0]; for (const j of at.get(k)) if (dot(un[j], un[i]) > cos) n = add(n, face[j]); n = unit(n); const id = k + '|' + n.map((x) => Math.round(x * 50)).join(); if (!seen.has(id)) { seen.set(id, out.pos.length); out.pos.push(pos[v]); out.nor.push(n); } return seen.get(id); })); });
  return out;
}
// Skin over rings of equal length. closed: the ring closes on itself. caps: flat ends.
export function loft(rings, { closed = true, caps = true, angle = 40 } = {}) {
  const n = rings[0].length, pos = rings.flat(), tri = [];
  for (let r = 0; r + 1 < rings.length; r++) for (let i = 0; i < (closed ? n : n - 1); i++) { const j = (i + 1) % n, a = r * n + i, b = r * n + j; tri.push([a, b, b + n], [a, b + n, a + n]); }
  if (caps) for (const [r, flip] of [[0, true], [rings.length - 1, false]]) { const c = pos.length, m = rings[r].reduce((s, p) => add(s, p, 1 / n), [0, 0, 0]); pos.push(m); for (let i = 0; i < n; i++) { const a = r * n + i, b = r * n + (i + 1) % n; tri.push(flip ? [c, b, a] : [c, a, b]); } }
  if (closed && caps) { let v = 0; for (const [a, b, c] of tri) v += dot(pos[a], cross(pos[b], pos[c])); if (v < 0) tri.forEach((t) => t.reverse()); }      // outside is outside
  return creased(pos, tri, angle);
}
// Tube along points. r: radius or function of 0..1; flat: how flat it is, and in which direction it is thin.
export function tube(path, r, { seg = 10, caps = true, flat = null } = {}) {
  let ref = [0, 1, 0]; const N = path.length, rings = path.map((p, i) => {
    const d = unit(sub(path[Math.min(N - 1, i + 1)], path[Math.max(0, i - 1)])); if (Math.abs(dot(d, ref)) > 0.95) ref = [0, 0, 1]; let u = flat ? unit(sub(flat.dir, d.map((x) => x * dot(d, flat.dir)))) : unit(cross(ref, d)); const v = cross(d, u), R = typeof r === 'function' ? r(i / (N - 1)) : r;
    return Array.from({ length: seg }, (_, k) => { const a = k / seg * 2 * Math.PI; return add(add(p, u, Math.cos(a) * R * (flat ? flat.k : 1)), v, Math.sin(a) * R); });
  });
  return loft(rings, { caps });
}
// Turned part around the axis through c in direction d. profile: [[along, radius], ...]
export function turned(profile, c, d, { seg = 24, angle = 35 } = {}) {
  d = unit(d); const u = unit(cross(Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], d)), v = cross(d, u);
  return loft(profile.map(([a, r]) => Array.from({ length: seg }, (_, k) => { const f = k / seg * 2 * Math.PI; return add(add(add(c, d, a), u, Math.cos(f) * r), v, Math.sin(f) * r); })), { caps: false, angle });
}
export const mirror = (m) => ({ pos: m.pos.map(([x, y, z]) => [-x, y, z]), nor: m.nor.map(([x, y, z]) => [-x, y, z]), tri: m.tri.map(([a, b, c]) => [a, c, b]) });
export function join(...list) { const out = { pos: [], nor: [], tri: [] }; for (const m of list.flat()) { const o = out.pos.length; for (const p of m.pos) out.pos.push(p); for (const n of m.nor) out.nor.push(n); for (const t of m.tri) out.tri.push([t[0] + o, t[1] + o, t[2] + o]); } return out; }
export const both = (m) => join(m, mirror(m));
