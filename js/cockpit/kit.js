// Building kit for the cockpit. Hundreds of small parts, but the graphics card gets few big meshes: every vertex carries
// its own colour, roughness, metal and surface structure (skin.js), so parts of any material can be merged.
// Also here: the shade inside the cabin, worked out once per car when it is built.
import * as THREE from '../../vendor/three.min.js';
import { shadeAll } from './shade.js';

// Surface structures, see skin.js: number of the picture and how many metres one picture covers.
export const SURFACE = { plain: [0, 0.03], suede: [1, 0.05], carbon: [2, 0.0352], paint: [3, 0.12], rubber: [4, 0.018], web: [5, 0.024], metal: [6, 0.03] };

// ---- Shapes ----
// A curved face from a grid of points: at(u, v) with u, v 0..1 gives [x, y, z]. round: v closes to a ring.
// Texture coordinates are metres on the face, so the structures have the right scale.
export function face(nu, nv, at, { round = false, flip = false } = {}) {
  const w = nv + 1, n = (nu + 1) * w, p = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx = [];
  for (let i = 0; i <= nu; i++) for (let k = 0; k <= nv; k++) p.set(at(i / nu, k / nv), (i * w + k) * 3);
  const d = (a, b) => Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]);
  for (let i = 0; i <= nu; i++) for (let k = 0; k <= nv; k++) {
    const o = i * w + k, a = i ? o - w : o, b = i < nu ? o + w : o, c = k ? o - 1 : round ? o + nv - 1 : o, e = k < nv ? o + 1 : round ? o - nv + 1 : o;
    const s = [0, 1, 2].map((q) => p[b * 3 + q] - p[a * 3 + q]), t = [0, 1, 2].map((q) => p[e * 3 + q] - p[c * 3 + q]), f = flip ? -1 : 1;
    const x = (s[1] * t[2] - s[2] * t[1]) * f, y = (s[2] * t[0] - s[0] * t[2]) * f, z = (s[0] * t[1] - s[1] * t[0]) * f, l = Math.hypot(x, y, z) || 1;
    nor.set([x / l, y / l, z / l], o * 3);
    uv[o * 2] = i ? uv[(o - w) * 2] + d(o, o - w) : 0; uv[o * 2 + 1] = k ? uv[(o - 1) * 2 + 1] + d(o, o - 1) : 0;
    if (i < nu && k < nv) flip ? idx.push(o, o + 1, o + w, o + 1, o + w + 1, o + w) : idx.push(o, o + w, o + 1, o + 1, o + w, o + w + 1);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.grid = [nu, nv];
  return g;
}
// Rounds the corners of a line of points. r: one radius or one per point.
export function soften(pts, r, n = 4) {
  const out = [pts[0]], sub = (a, b) => a.map((v, i) => v - b[i]), len = (a) => Math.hypot(...a);
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i], a = sub(pts[i - 1], p), b = sub(pts[i + 1], p), q = Math.min(Array.isArray(r) ? r[i] ?? 0 : r, len(a) * 0.49, len(b) * 0.49);
    if (q < 1e-5) { out.push(p); continue; }
    const s = a.map((v, k) => p[k] + v / len(a) * q), e = b.map((v, k) => p[k] + v / len(b) * q);
    for (let k = 0; k <= n; k++) { const t = k / n; out.push(p.map((v, c) => s[c] * (1 - t) ** 2 + 2 * v * t * (1 - t) + e[c] * t * t)); }
  }
  return out.push(pts.at(-1)), out;
}
// Point at t (0..1) on a line of points, by length. Same number of points for every section of a body.
export function along(pts, t) {
  let sum = 0; const l = pts.map((p, i) => (sum += i ? Math.hypot(...p.map((v, k) => v - pts[i - 1][k])) : 0)), want = t * sum;
  let i = 1; while (i < pts.length - 1 && l[i] < want) i++;
  const k = l[i] === l[i - 1] ? 0 : Math.max(0, Math.min(1, (want - l[i - 1]) / (l[i] - l[i - 1]))); return pts[i].map((v, c) => pts[i - 1][c] + (v - pts[i - 1][c]) * k);
}
// A body along a line in space. ring(t, a) -> [half width across, half width up]; up: which way "up" is, else it follows the line.
export function sweep(pts, segs, sides, ring, { up = null, square = 2, tension = 0.5, smooth = true } = {}) {
  const c = smooth ? new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'centripetal', tension) : null, frames = [], U = up ? new THREE.Vector3(...up) : null; let last = null;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, p = c ? c.getPointAt(t) : new THREE.Vector3(...along(pts, t)), q = c ? c.getTangentAt(t) : new THREE.Vector3(...along(pts, Math.min(1, t + 0.01))).sub(new THREE.Vector3(...along(pts, Math.max(0, t - 0.01)))).normalize();
    const n = U ? new THREE.Vector3().crossVectors(U, q).normalize() : last ? last.clone().addScaledVector(q, -last.dot(q)).normalize() : new THREE.Vector3(Math.abs(q.x) > 0.9 ? 0 : 1, Math.abs(q.x) > 0.9 ? 1 : 0, 0).cross(q).normalize();
    frames.push({ p, n, b: new THREE.Vector3().crossVectors(q, n) }); last = n;
  }
  const pow = (v) => Math.sign(v) * Math.abs(v) ** (2 / square);
  return face(segs, sides, (u, v) => {
    const f = frames[Math.round(u * segs)], a = v * 2 * Math.PI, [w, h] = [ring(u, a)].flat(), x = pow(Math.cos(a)) * w, y = pow(Math.sin(a)) * (h ?? w);
    return [f.p.x + f.n.x * x + f.b.x * y, f.p.y + f.n.y * x + f.b.y * y, f.p.z + f.n.z * x + f.b.z * y];
  }, { round: true, flip: true });
}
export const pipe = (pts, r, { segs = 24, sides = 14, ...o } = {}) => sweep(pts, segs, sides, () => [r, r], o);
// Turned part around the z axis: profile [radius, z] from the edge at the back to the middle at the front (towards -z).
export const turned = (profile, sides = 24, bumps = null) => face(profile.length - 1, sides, (u, v) => { const [r, z] = profile[Math.round(u * (profile.length - 1))], a = v * 2 * Math.PI, k = bumps ? r * bumps(a, u) : r; return [Math.cos(a) * k, Math.sin(a) * k, z]; }, { round: true });
export const knob = (r, h, edge = 0.0012, sides = 24, bumps) => turned([[r, 0], [r, -h + edge], [r - edge * 0.3, -h + edge * 0.3], [r - edge, -h], [r * 0.4, -h], [0.00001, -h]], sides, bumps);
export const rbox = (w, h, d, r = 0.003, seg = 2) => new THREE.RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
// A flat part with chamfered edge, its front at z = 0 looking to -z. outline: points [x, y]; holes: more outlines.
export function plate(outline, depth, edge = 0.001, holes = []) {
  const s = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y))); for (const h of holes) s.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y))));
  return new THREE.ExtrudeGeometry(s, { depth: Math.max(0.0001, depth - 2 * edge), bevelEnabled: edge > 0, bevelSize: edge, bevelOffset: -edge, bevelThickness: edge, bevelSegments: 2, curveSegments: 6 }).translate(0, 0, edge);
}
// Closed outline from the half with x >= 0, given from top to bottom.
export const mirrored = (half, r, n = 5) => { const ring = [...half, ...half.slice().reverse().map(([x, y]) => [-x, y])].filter((p, i, l) => { const q = l[(i + 1) % l.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-4; }); return soften([...ring, ring[0], ring[1]], r, n).slice(1, -1); };
export const circle = (x, y, r, n = 24) => Array.from({ length: n }, (_, i) => [x + Math.cos(i / n * 2 * Math.PI) * r, y + Math.sin(i / n * 2 * Math.PI) * r]);
export const roundRect = (w, h, r, x = 0, y = 0) => { const a = w / 2, b = h / 2; return soften([[x, y + b], [x + a, y + b], [x + a, y - b], [x - a, y - b], [x - a, y + b], [x, y + b]], r, 5).slice(0, -1); };

// ---- Collecting parts ----
// skin: { c: colour, r: roughness, m: metal 0..1, s: surface name, glow: 0..1, gloss: true = under clear lacquer }
export function createKit(atlas) {
  const CAP = 1 << 16, fresh = () => ({ count: 0, p: new Float32Array(CAP * 3), n: new Float32Array(CAP * 3), uv: new Float32Array(CAP * 2), tint: new Uint8Array(CAP * 4), surf: new Uint8Array(CAP * 4), shade: new Float32Array(CAP), lift: new Float32Array(CAP), idx: [], casts: [] }), parts = { main: fresh(), gloss: fresh() }, signs = { p: [], n: [], uv: [], idx: [] }, blocks = [];
  let base = new THREE.Matrix4(); const v = new THREE.Vector3(), N = new THREE.Matrix3(), eul = new THREE.Euler(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  const matrix = ({ at = [0, 0, 0], turn = [0, 0, 0], size = null, matrix: given = null } = {}) => given ?? new THREE.Matrix4().compose(new THREE.Vector3(...at), q.setFromEuler(eul.set(...turn)), size ? new THREE.Vector3(...size) : one);
  const room = (o, n) => { if (o.shade.length < n) for (const k of ['p', 'n', 'uv', 'tint', 'surf', 'shade', 'lift']) { const a = new o[k].constructor(o[k].length * 2); a.set(o[k]); o[k] = a; } };
  const kit = {
    parts, signs, blocks,
    // Everything built in fn stands in this frame.
    within(place, fn) { const before = base; base = before.clone().multiply(matrix(place)); fn(); base = before; },
    // shade: extra darkness of the whole part. lift: light thrown back from the bonnet and the dashboard, for what
    // looks down or to the driver. block: the part takes light from the others and
    // throws a shadow; small parts do not, their shadow would be finer than the shadow map.
    add(geo, skin, place = {}, { shade = 1, lift = 0, block = false } = {}) {
      const o = parts[skin.gloss ? 'gloss' : 'main'], m = base.clone().multiply(matrix(place)), first = o.count, P = geo.attributes.position, G = geo.attributes.normal, T = geo.attributes.uv, [layer, tile] = SURFACE[skin.s ?? 'plain'];
      N.getNormalMatrix(m); const mirror = m.determinant() < 0, col = [skin.c >> 16 & 255, skin.c >> 8 & 255, skin.c & 255, (skin.glow ?? 0) * 255], surf = [255, (skin.r ?? 0.6) * 255, (skin.m ?? 0) * 255, layer];
      const [sx, sy, sz] = place.size ?? [1, 1, 1], pa = P.array, ga = G.array, ta = T.array, e = m.elements, f = N.elements; room(o, first + P.count); o.count += P.count;
      for (let i = 0, j = first; i < P.count; i++, j++) {
        const x = pa[i * 3], y = pa[i * 3 + 1], z = pa[i * 3 + 2], u = ga[i * 3], v = ga[i * 3 + 1], w = ga[i * 3 + 2], a = Math.abs(u), b = Math.abs(v), c = Math.abs(w);
        for (let k = 0; k < 3; k++) o.p[j * 3 + k] = e[k] * x + e[k + 4] * y + e[k + 8] * z + e[k + 12];
        const nx = f[0] * u + f[3] * v + f[6] * w, ny = f[1] * u + f[4] * v + f[7] * w, nz = f[2] * u + f[5] * v + f[8] * w, l = Math.hypot(nx, ny, nz) || 1; o.n[j * 3] = nx / l; o.n[j * 3 + 1] = ny / l; o.n[j * 3 + 2] = nz / l;
        // Grids bring their own coordinates in metres, everything else is printed on from the side it faces.
        const s = geo.grid ? ta[i * 2] : c >= b || a > b ? (c >= a ? x * sx : z * sz) : x * sx, t = geo.grid ? ta[i * 2 + 1] : c >= a && c >= b ? y * sy : b >= a ? z * sz : y * sy; o.uv[j * 2] = s / tile; o.uv[j * 2 + 1] = t / tile;
        o.tint.set(col, j * 4); o.surf.set(surf, j * 4); o.shade[j] = shade; o.lift[j] = lift;
      }
      const I = geo.index, n = I ? I.count : P.count;
      for (let i = 0; i < n; i += 3) { const a = first + (I ? I.getX(i) : i), b = first + (I ? I.getX(i + 1) : i + 1), c = first + (I ? I.getX(i + 2) : i + 2); const to = block ? o.casts : o.idx; mirror ? to.push(a, c, b) : to.push(a, b, c); if (block && !geo.grid) for (const k of [a, b, c]) blocks.push(o.p[k * 3], o.p[k * 3 + 1], o.p[k * 3 + 2]); }
      // For the shade a coarse version of curved faces will do.
      if (block && geo.grid) { const [nu, nv] = geo.grid, at = (i, k) => blocks.push(...[0, 1, 2].map((c) => o.p[(first + Math.min(i, nu) * (nv + 1) + Math.min(k, nv)) * 3 + c])); for (let i = 0; i < nu; i += 3) for (let k = 0; k < nv; k += 3) { at(i, k); at(i + 3, k); at(i, k + 3); at(i, k + 3); at(i + 3, k); at(i + 3, k + 3); } }
      geo.dispose();
    },
    // Print on a flat face that looks to -z: x, y its middle, w, h its size in metres. draw(g, w, h) in millimetres from the
    // middle, x to the right as the driver reads it, y down.
    sign(x, y, z, w, h, draw) {
      const r = atlas.place(w, h, draw), first = signs.p.length / 3; N.getNormalMatrix(base);
      for (const [a, b] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) { v.set(x - a * w / 2, y + b * h / 2, z).applyMatrix4(base); signs.p.push(v.x, v.y, v.z); v.set(0, 0, -1).applyMatrix3(N).normalize(); signs.n.push(v.x, v.y, v.z); signs.uv.push(a < 0 ? r[0] : r[2], b > 0 ? r[1] : r[3]); }
      signs.idx.push(first, first + 2, first + 1, first, first + 3, first + 2);
    },
    // A triangle that only takes light away, e.g. the roof.
    dark(quad) { const [a, b, c, d] = quad; for (const p of [a, b, c, a, c, d]) blocks.push(...p); },
    // The finished meshes' geometries. light: brightness of the place as a whole.
    finish({ light = 1, floor = 0.1 } = {}) {
      shadeAll(Object.values(parts), blocks, light, floor);
      const out = {};
      for (const [k, o] of Object.entries(parts)) {
        const g = new THREE.BufferGeometry(); if (o.count) { for (const [name, key, size] of [['position', 'p', 3], ['normal', 'n', 3], ['uv', 'uv', 2], ['tint', 'tint', 4], ['surf', 'surf', 4]]) g.setAttribute(name, new THREE.BufferAttribute(o[key].slice(0, o.count * size), size, size === 4)); g.setIndex(new THREE.BufferAttribute(Uint32Array.from(o.casts.concat(o.idx)), 1)); g.userData.casts = o.casts.length; }
        out[k] = g;
      }
      const g = (out.signs = new THREE.BufferGeometry()); if (signs.idx.length) { g.setAttribute('position', new THREE.Float32BufferAttribute(signs.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(signs.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(signs.uv, 2)); g.setIndex(signs.idx); }
      return out;
    },
  };
  return kit;
}
