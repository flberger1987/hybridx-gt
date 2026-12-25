// Builds the car files of the 3D view from finished models (see cars.mjs):
//   MESHOPT=<folder> nice node tools/cars/build.mjs <folder with the models> [gt bmw porsche wheel]
// Result: assets/car/body-<id>.glb, wheel.glb and, for a body with rims of its own, wheel-<id>.glb. What js/gt3.js expects in a body file, in car space (x left,
// y up, z ahead, metres, ground = underside of the tyres, wheels missing), every mesh also as "<name>-far" for other cars:
//   paint     takes the livery. uv: the model's own layout, one place per point. uv1: [part: 0 body 1 wing 2 end plate 3 mirror, 0]
//             picture: colour and, in alpha, where the car keeps its own look; shade, roughness, metal; bumps
//   chassis, fittings   solid, with pictures           grille   wire mesh, uv in metres
//   glass     tint and printed edge in the picture     lens     clear covers, colour from the picture
//   drl, tail shine                                    cabin    what one sees through the panes: colour at the corners
//   banner    a strip on the windscreen for lettering, uv 0..1
//   asset.extras   { wheels: [{ x, z, r, wide }, ...] front and rear, eye: [height, z], outside, brow: see cars.mjs }
// wheel.glb: tyre, rim, brake around the hub, axle = x, outside +x, for a front wheel; and blur, a dish for turning spokes.
import { readFileSync } from 'node:fs';
import { MeshoptSimplifier } from './meshopt.mjs';
import { writeGlb, caster, add, unit, halfBall } from './mesh.mjs';
import { tube, turned, join, mirror } from './shapes.mjs';
import { read, write, fill, close } from './pictures.mjs';
import { cars, wheel } from './cars.mjs';

const [, , DIR, ...which] = process.argv, OUT = new URL('../../assets/car/', import.meta.url).pathname; if (!DIR) { console.log('node tools/cars/build.mjs <folder with the models> [gt bmw porsche wheel]'); process.exit(1); }
const SIDES = { base: 'baseColorTexture', orm: 'metallicRoughnessTexture' };

// ---- Reading ----
function open(file) {
  const b = readFileSync(`${DIR}/${file}`), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n), view = new DataView(bin.buffer, bin.byteOffset);
  const get = (i) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], c = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type], size = a.componentType === 5123 ? 2 : 4, step = v.byteStride || c * size, off = (v.byteOffset || 0) + (a.byteOffset || 0), o = a.componentType === 5126 ? new Float32Array(a.count * c) : new Uint32Array(a.count * c); for (let k = 0; k < a.count; k++) for (let q = 0; q < c; q++) { const at = off + k * step + q * size; o[k * c + q] = a.componentType === 5126 ? view.getFloat32(at, true) : size === 2 ? view.getUint16(at, true) : view.getUint32(at, true); } return o; };
  const times = (a, m) => { const o = Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * m[c * 4 + k]; return o; }, local = (q) => { if (q.matrix) return q.matrix; const [x, y, z, w] = q.rotation ?? [0, 0, 0, 1], [a, c, d] = q.scale ?? [1, 1, 1], t = q.translation ?? [0, 0, 0]; return [(1 - 2 * (y * y + z * z)) * a, 2 * (x * y + z * w) * a, 2 * (x * z - y * w) * a, 0, 2 * (x * y - z * w) * c, (1 - 2 * (x * x + z * z)) * c, 2 * (y * z + x * w) * c, 0, 2 * (x * z + y * w) * d, 2 * (y * z - x * w) * d, (1 - 2 * (x * x + y * y)) * d, 0, ...t, 1]; };
  const list = []; (function walk(ids, m, name) { for (const i of ids) { const q = j.nodes[i], w = times(m, local(q)), own = /^Object_/.test(q.name ?? 'Object_') ? name : q.name; if (q.mesh != null) for (const p of j.meshes[q.mesh].primitives) list.push({ name: own, material: j.materials[p.material].name, p, w }); walk(q.children ?? [], w, own); } })(j.scenes[0].nodes, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], '');
  return {
    list, plain: (q) => !j.materials.find((m) => m.name === q.material).pbrMetallicRoughness.baseColorTexture,
    // One part as { pos, nor, uv, idx }, turned by deg around the height axis and moved.
    load({ p, w: m }, deg = 0, [mx, mz] = [0, 0], up = 0) {
      const P = get(p.attributes.POSITION), N = get(p.attributes.NORMAL), uv = get(p.attributes.TEXCOORD_0), idx = get(p.indices), c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180);
      for (let k = 0; k < P.length; k += 3) for (const [a, w] of [[P, 1], [N, 0]]) { const [x, y, z] = [0, 1, 2].map((r) => m[r] * a[k] + m[4 + r] * a[k + 1] + m[8 + r] * a[k + 2] + m[12 + r] * w), l = w ? 1 : Math.hypot(x, y, z) || 1; a[k] = (c * x + s * z) / l + mx * w; a[k + 1] = y / l + up * w; a[k + 2] = (-s * x + c * z) / l + mz * w; }
      return { pos: P, nor: N, uv, idx };
    },
    async picture(material, kind, size) { const m = j.materials.find((q) => q.name === material), t = kind === 'normal' ? m.normalTexture : m.pbrMetallicRoughness[SIDES[kind]], im = j.images[j.textures[t.index].source], v = j.bufferViews[im.bufferView]; return read(bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength), im.mimeType, size); },
  };
}

// ---- Geometry: { pos, nor, uv, idx, part?, color? } with typed arrays ----
function merge(list) {
  const n = list.reduce((s, m) => s + m.pos.length / 3, 0), t = list.reduce((s, m) => s + m.idx.length, 0), out = { pos: new Float32Array(n * 3), nor: new Float32Array(n * 3), uv: new Float32Array(n * 2), part: new Uint8Array(n), color: new Uint8Array(n * 4).fill(255), idx: new Uint32Array(t) }; let v = 0, i = 0;
  for (const m of list) { out.pos.set(m.pos, v * 3); out.nor.set(m.nor, v * 3); if (m.uv) out.uv.set(m.uv, v * 2); out.part.fill(m.part ?? 0, v, v + m.pos.length / 3); if (m.color) out.color.set(m.color, v * 4); for (let k = 0; k < m.idx.length; k++) out.idx[i + k] = m.idx[k] + v; v += m.pos.length / 3; i += m.idx.length; } return out;
}
// Welds corners that are alike in every respect: the models come with split ones, and that stops the thinning.
function weld(m) { const id = new Map(), map = new Uint32Array(m.pos.length / 3), keep = []; for (let k = 0; k < map.length; k++) { const s = `${Math.round(m.pos[k * 3] * 1e5)},${Math.round(m.pos[k * 3 + 1] * 1e5)},${Math.round(m.pos[k * 3 + 2] * 1e5)},${Math.round(m.nor[k * 3] * 60)},${Math.round(m.nor[k * 3 + 1] * 60)},${Math.round(m.nor[k * 3 + 2] * 60)},${Math.round(m.uv[k * 2] * 8192)},${Math.round(m.uv[k * 2 + 1] * 8192)},${m.part?.[k] ?? 0}`; if (!id.has(s)) { id.set(s, keep.length); keep.push(k); } map[k] = id.get(s); } return pick(m, keep, m.idx.map((v) => map[v])); }
const pick = (m, keep, idx) => { const o = { idx: Uint32Array.from(idx) }; for (const [k, c] of [['pos', 3], ['nor', 3], ['uv', 2], ['part', 1], ['color', 4]]) if (m[k]) { o[k] = new m[k].constructor(keep.length * c); keep.forEach((v, i) => { for (let q = 0; q < c; q++) o[k][i * c + q] = m[k][v * c + q]; }); } return o; };
const compact = (m) => { const map = new Map(), keep = [], idx = m.idx.map((v) => { let i = map.get(v); if (i === undefined) { i = keep.length; map.set(v, i); keep.push(v); } return i; }); return pick(m, keep, idx); };
// Fewer triangles: shape, normals and layout count. error: metres.
function thin(m, count, error = 0.004, rough = false) {
  if (m.idx.length / 3 <= count) return compact(m); const n = m.pos.length / 3, attr = new Float32Array(n * 5); for (let k = 0; k < n; k++) { for (let c = 0; c < 3; c++) attr[k * 5 + c] = m.nor[k * 3 + c]; for (let c = 0; c < 2; c++) attr[k * 5 + 3 + c] = m.uv[k * 2 + c]; }
  let [idx] = MeshoptSimplifier.simplifyWithAttributes(m.idx, m.pos, 3, attr, 5, [0.35, 0.35, 0.35, 0.6, 0.6], null, Math.round(count) * 3, error, ['Prune', 'ErrorAbsolute']);
  // Heaps of tiny parts do not get simpler that way, or vanish: seen from afar their rough outline will do.
  if (rough && (idx.length > count * 4.5 || idx.length < count)) [idx] = MeshoptSimplifier.simplifySloppy(m.idx, m.pos, 3, null, Math.round(count) * 3, 1);
  return compact({ ...m, idx });
}
const tris = (m) => Array.from({ length: m.idx.length / 3 }, (_, t) => [0, 1, 2].map((c) => { const v = m.idx[t * 3 + c] * 3; return [m.pos[v], m.pos[v + 1], m.pos[v + 2]]; }));
// Leaves out what nobody can see: neither from outside nor, where eyes are given, from the seat.
function cull(m, cast, eyes = []) {
  const keep = []; tris(m).forEach(([a, b, c], t) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = unit([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]); let see = false;
    for (const q of [[1 / 3, 1 / 3, 1 / 3], [0.8, 0.1, 0.1], [0.1, 0.8, 0.1], [0.1, 0.1, 0.8]]) { const p = [0, 1, 2].map((k) => a[k] * q[0] + b[k] * q[1] + c[k] * q[2]); for (const s of [1, -1]) { const N = n.map((x) => x * s), o = add(p, N, 0.0015); if (halfBall(N, 14).some((d) => d[1] > -0.35 && !cast.any(o, d, 9))) { see = true; break; } for (const e of eyes) { const d = [e[0] - o[0], e[1] - o[1], e[2] - o[2]], l = Math.hypot(...d); if (d[0] * N[0] + d[1] * N[1] + d[2] * N[2] > 0 && !cast.any(o, d.map((x) => x / l), l)) { see = true; break; } } if (see) break; } if (see) break; }
    if (see) keep.push(m.idx[t * 3], m.idx[t * 3 + 1], m.idx[t * 3 + 2]); });
  return compact({ ...m, idx: Uint32Array.from(keep) });
}
const typed = ({ pos, nor, tri }) => ({ pos: Float32Array.from(pos.flat()), nor: Float32Array.from(nor.flat()), uv: new Float32Array(pos.length * 2), idx: Uint32Array.from(tri.flat()) });
const entry = (name, m, material, more = {}) => ({ name, material, attributes: { position: m.pos, normal: m.nor, ...more }, index: m.idx });

// Walks over every point of the picture that a mesh covers: fn(x, y, place in the car, direction, only in the margin).
function over(m, size, fn, edge = 1.5) {
  for (let t = 0; t < m.idx.length; t += 3) { const [a, b, c] = [m.idx[t], m.idx[t + 1], m.idx[t + 2]], q = [a, b, c].map((v) => [m.uv[v * 2] * size, m.uv[v * 2 + 1] * size]), det = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[0][0]); if (Math.abs(det) < 1e-9) continue; const slack = edge / Math.sqrt(Math.abs(det));
    const lo = [0, 1].map((k) => Math.max(0, Math.floor(Math.min(q[0][k], q[1][k], q[2][k]) - edge))), hi = [0, 1].map((k) => Math.min(size - 1, Math.ceil(Math.max(q[0][k], q[1][k], q[2][k]) + edge)));
    for (let y = lo[1]; y <= hi[1]; y++) for (let x = lo[0]; x <= hi[0]; x++) { const px = x + 0.5 - q[0][0], py = y + 0.5 - q[0][1], v = (px * (q[2][1] - q[0][1]) - py * (q[2][0] - q[0][0])) / det, w = ((q[1][0] - q[0][0]) * py - (q[1][1] - q[0][1]) * px) / det; if (v < -slack || w < -slack || v + w > 1 + slack) continue; const u = 1 - v - w; const c0 = Math.max(0, u), c1 = Math.max(0, v), c2 = Math.max(0, w), sum = c0 + c1 + c2, mix = (l) => [0, 1, 2].map((k) => (c0 * l[a * 3 + k] + c1 * l[b * 3 + k] + c2 * l[c * 3 + k]) / sum); fn(x, y, mix(m.pos), mix(m.nor), v < 0 || w < 0 || u < 0); } }
}

async function body(id) {
  const C = cars[id], t0 = Date.now(), lap = (s) => console.log(`${id} ${((Date.now() - t0) / 1000).toFixed(1)}s ${s}`), src = open(C.file);
  // Ground and wheels from the tyres.
  const tyre = (re) => box(src.load(src.list.find((q) => re.test(q.name)), C.turn, C.move)), front = tyre(/^Tire.LF/), rear = tyre(/^Tire.LR/), up = C.up ?? -Math.min(front.lo[1], rear.lo[1]);
  const wheels = [front, rear].map(({ lo, hi }) => ({ x: (lo[0] + hi[0]) / 2, z: (lo[2] + hi[2]) / 2, r: (hi[1] + up) / 2, wide: hi[0] - lo[0] })); lap(`up ${up.toFixed(4)} wheels ${JSON.stringify(wheels.map((w) => Object.values(w).map((v) => +v.toFixed(3))))}`);
  if (C.wheel) await ownWheel(id, C, src);
  const groups = {}, more = []; for (const q of src.list) { const [, kind, look = {}] = C.parts.find(([re]) => re.test(q.name)) ?? []; if (!kind) { console.log('   no entry for', q.name); continue; } if (kind === 'drop') continue; const m = src.load(q, C.turn, C.move, up); m.part = look.part ?? 0; if (look.uv) for (let k = 0; k < m.uv.length; k++) m.uv[k] = look.uv[k & 1]; m.look = look; m.name = q.name; m.material = q.material; (groups[kind] ??= []).push(m); }

  // ---- Pictures ----
  const get = async (material, kind, size) => { const p = await src.picture(material, kind, size); for (const [box, colour, test] of C.clean[`${material}-${kind}`] ?? []) fill(p, box, colour, test); return p; }, materials = {};
  const skinOf = C.pictures.paint, base = await get(skinOf, 'base', 2048), orm = await get(skinOf, 'orm', 2048), look = { w: 2048, h: 2048, data: new Uint8ClampedArray(2048 * 2048 * 4) }, sure = new Uint8Array(2048 * 2048);
  // Where the livery goes: everything painted. The rest keeps the colour of the model, without its stickers.
  for (const m of groups.paint) over({ ...m }, 2048, (x, y, p) => { const i = (y * 2048 + x) * 4, o = [orm.data[i], orm.data[i + 1], orm.data[i + 2]], own = m.look.own ?? (C.own(p, o) ? C.ownColour ?? true : null); if (!own) { if (!sure[i / 4]) look.data[i + 3] = 0; return; } sure[i / 4] = 1; const c = own === true ? [base.data[i], base.data[i + 1], base.data[i + 2]] : own; look.data.set([...c, 255], i); });
  for (const [name, material] of [['chassis', C.pictures.chassis], ['glass', C.pictures.glass]]) { const S = C.pictures.size; materials[name] = { base: await write(await get(material, 'base'), 0.88, S), orm: await write(await get(material, 'orm'), 0.85, S), normal: await write(await get(material, 'normal'), 0.88, S) }; }
  // The cabin gets its colours at the corners.
  for (const [i, m] of groups.cabin.entries()) { if (m.material === 'none') continue; const c = (get.cache ??= {})[m.material] ??= { base: await src.picture(m.material, 'base', 1024), orm: await src.picture(m.material, 'orm', 1024) }, n = m.pos.length / 3; m.color = new Uint8Array(n * 4); for (let k = 0; k < n; k++) { const at = (Math.min(1023, Math.floor(Math.abs(m.uv[k * 2 + 1] % 1) * 1024)) * 1024 + Math.min(1023, Math.floor(Math.abs(m.uv[k * 2] % 1) * 1024))) * 4; for (let q = 0; q < 3; q++) m.color[k * 4 + q] = c.base.data[at + q]; m.color[k * 4 + 3] = c.orm.data[at + 1]; } m.uv.fill(0); void i; }
  lap('pictures');

  // ---- Shapes ----
  const N = C.count, raw = {}; for (const [k, l] of Object.entries(groups)) { raw[k] = thin(weld(merge(l)), N[k] * 2.6, 0.003); lap(`${k} ${l.reduce((s, m) => s + m.idx.length / 3, 0)} -> ${raw[k].idx.length / 3}`); }
  const solid = [raw.paint, raw.chassis, raw.fittings].flatMap(tris), hide = caster(solid), eyes = [-0.12, 0, 0.12].flatMap((dx) => [[0.37 + dx, C.eye[0], C.eye[1]], [0.37 + dx, C.eye[0] + 0.05, C.eye[1] - 0.1]]);
  for (const k of ['paint', 'chassis', 'fittings']) raw[k] = cull(raw[k], hide, k === 'paint' ? eyes : []); raw.cabin = cull(raw.cabin, caster([...solid, ...tris(raw.cabin)])); lap('hidden parts left out: ' + ['paint', 'chassis', 'fittings', 'cabin'].map((k) => `${k} ${raw[k].idx.length / 3}`).join(', '));
  // Shade, roughness and metal of the skin. Without shade of its own it is cast with rays, at a quarter of the size.
  if (C.pictures.shade) { const S = 512, block = caster([...solid, ...tris(raw.grille), ...src.list.filter((q) => /^Tire/.test(q.name)).flatMap((q) => tris(src.load(q, C.turn, C.move, up))), [[-3, 0, -4], [3, 0, -4], [0, 0, 8]]]), light = new Float32Array(S * S).fill(-1), sure = new Uint8Array(S * S);
    over(raw.paint, S, (x, y, p, n, margin) => { const i = y * S + x; if (sure[i] || (margin && light[i] >= 0)) return; const N = unit(n), o = add(p, N, 0.004); let s = 0; for (const d of halfBall(N, 48)) s += Math.min(1, block.hit(o, d, 0.8) / 0.8) ** 0.6; light[i] = s / 48; if (!margin) sure[i] = 1; });
    for (let k = 0; k < 8; k++) { const was = light.slice(); for (let i = 0; i < S * S; i++) if (was[i] < 0) { const l = [i - 1, i + 1, i - S, i + S].map((q) => was[q] ?? -1).filter((v) => v >= 0); if (l.length) light[i] = l.reduce((a, b) => a + b) / l.length; } }
    const at = (x, y) => { const v = light[Math.max(0, Math.min(S - 1, y)) * S + Math.max(0, Math.min(S - 1, x))]; return v < 0 ? 1 : v; }; for (let y = 0; y < 2048; y++) for (let x = 0; x < 2048; x++) { const fx = x / 4 - 0.375, fy = y / 4 - 0.375, X = Math.floor(fx), Y = Math.floor(fy), a = fx - X, b = fy - Y, i = (y * 2048 + x) * 4; orm.data[i] = 255 * ((at(X, Y) * (1 - a) + at(X + 1, Y) * a) * (1 - b) + (at(X, Y + 1) * (1 - a) + at(X + 1, Y + 1) * a) * b); if (look.data[i + 3] === 0) { orm.data[i + 1] = 128; orm.data[i + 2] = 0; } }
    for (const m of groups.paint) if (Array.isArray(m.look.own)) over(m, 2048, (x, y) => { const i = (y * 2048 + x) * 4; orm.data[i + 1] = 105; orm.data[i + 2] = 110; }); lap('shade'); }
  materials.paint = { base: await write(look, 0.9), orm: await write(orm, 0.88), ...(C.pictures.bumps ? { normal: await write(await get(skinOf, 'normal'), 0.9, C.pictures.bumps) } : {}) };
  const skin = caster([raw.paint, raw.fittings, raw.lens, raw.glass].flatMap(tris)), sit = ([x, y], deep) => { const t = skin.hit([x, y, 4], [0, 0, -1], 9); return [x, y, 4 - t - deep]; };
  // Light strips and bowls.
  const lights = [], chrome = []; for (const s of C.strips) { const path = s.path.flatMap((p, i) => (i + 1 < s.path.length ? [0, 0.25, 0.5, 0.75].map((t) => [p[0] + (s.path[i + 1][0] - p[0]) * t, p[1] + (s.path[i + 1][1] - p[1]) * t]) : [p])); lights.push(tube(path.map((p) => sit(p, s.in)), s.r, { seg: 7 })); }
  for (const b of C.bowls) { const p = sit(b.at, b.in), d = unit([0.05, 0, 1]), r = b.r; lights.push(turned([[-0.004, r * 0.75], [0.004, r * 0.62], [0.009, r * 0.35], [0.011, 0.001]], p, d, { seg: 20, angle: 60 })); chrome.push(turned([[-0.02, r * 0.75], [-0.003, r * 1.02], [0.002, r * 1.12], [0.002, r * 1.25], [-0.015, r * 1.3]], p, d, { seg: 24, angle: 40 })); }
  if (lights.length) { const l = join(lights), drl = typed(join(l, mirror(l))); drl.color = null; raw.drl = raw.drl ? merge([raw.drl, drl]) : drl; }
  if (chrome.length) { const l = join(chrome), m = typed(join(l, mirror(l))); m.color = new Uint8Array(m.pos.length / 3 * 4).map((_, i) => [205, 210, 216, 40][i % 4]); raw.cabin = merge([raw.cabin, m]); }
  // The strip for lettering on the windscreen.
  if (C.banner) { const pane = caster(tris(raw.glass).concat(tris(raw.fittings))), W = 24, H = 4, m = { pos: [], nor: [], uv: [], idx: [] }; for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) { const X = C.banner.half * (1 - 2 * x / W), Y = C.banner.y[0] + (C.banner.y[1] - C.banner.y[0]) * y / H, at = (a, b) => 4 - pane.hit([a, b, 4], [0, 0, -1], 9), z = at(X, Y), n = unit([-(at(X + 0.02, Y) - at(X - 0.02, Y)) / 0.04, -(at(X, Y + 0.01) - at(X, Y - 0.01)) / 0.02, 1]); m.pos.push(X + n[0] * 0.002, Y + n[1] * 0.002, z + n[2] * 0.002); m.nor.push(...n); m.uv.push(1 - x / W, y / H); } for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = y * (W + 1) + x, b = a + W + 1; m.idx.push(a, b + 1, a + 1, a, b, b + 1); } more.push(entry('banner', { pos: Float32Array.from(m.pos), nor: Float32Array.from(m.nor), idx: Uint32Array.from(m.idx) }, null, { uv: Float32Array.from(m.uv) })); }

  const parts = []; for (const [k, m] of Object.entries(raw)) for (const far of ['', '-far']) {
    const count = far ? { paint: 11500, chassis: 1800, glass: 900, fittings: 1600, lens: 500, tail: 500, cabin: 1300, grille: 300, drl: 400 }[k] : k === 'drl' ? 1e9 : N[k], g = thin(m, count, far ? 0.02 : k === 'cabin' ? 0.012 : 0.004, !!far), at = (c) => Float32Array.from({ length: g.pos.length / 3 * 2 }, (_, i) => c(i >> 1)[i & 1]);
    // Wire mesh: metres, laid on from the front.
    const uv = k === 'grille' ? at((v) => [g.pos[v * 3], g.pos[v * 3 + 1]]) : g.uv, n = g.pos.length / 3;
    parts.push(entry(k + far, g, { paint: 'paint', chassis: 'chassis', glass: 'glass', fittings: 'glass', lens: 'glass', tail: 'glass' }[k], { ...(k === 'cabin' || k === 'drl' ? {} : { uv }), ...(k === 'paint' ? { uv1: Uint8Array.from({ length: n * 2 }, (_, i) => (i & 1 ? 0 : g.part[i >> 1])) } : {}), ...(k === 'cabin' ? { color: g.color } : {}) }));
  }
  parts.push(...more);
  const size = writeGlb(`${OUT}body-${id}.glb`, parts, materials, { copyright: `„${C.source}“ by toddeppe, ${C.url}, CC BY 4.0, changed`, wheels: wheels.map((w) => Object.fromEntries(Object.entries(w).map(([k, v]) => [k, +v.toFixed(4)]))), eye: C.eye, ...(C.outside ? { outside: C.outside, brow: C.brow } : {}) });
  lap(`${(size / 1e6).toFixed(2)} MB, ` + parts.map((p) => `${p.name} ${p.index.length / 3}`).join(', ')); lap('pictures ' + Object.entries(materials).map(([k, m]) => `${k} ${Object.entries(m).map(([n, b]) => `${n} ${b.length >> 10}`).join(' ')}`).join(', '));
}

// Blur: how far outside the spokes lie at a radius, and how much of the circle they fill.
function blurOf(rim, r1) {
  const cast = caster(tris(rim)), R = 20, S = 180, r0 = 0.03, face = [], fill = []; for (let i = 0; i <= R; i++) { const r = r0 + (r1 - r0) * i / R, x = Array.from({ length: S }, (_, k) => { const a = k / S * 2 * Math.PI, d = cast.hit([0.4, Math.cos(a) * r, Math.sin(a) * r], [-1, 0, 0], 1); return 0.4 - d; }).sort((a, b) => b - a); face.push(x[Math.floor(S * 0.06)]); fill.push(x.filter((v) => v > face[i] - 0.03).length / S); }
  const seg = 48, pos = [], nor = [], color = [], idx = []; for (let i = 0; i <= R; i++) for (let k = 0; k <= seg; k++) { const r = r0 + (r1 - r0) * i / R, a = k / seg * 2 * Math.PI, s = (face[Math.min(R, i + 1)] - face[Math.max(0, i - 1)]) / ((r1 - r0) / R * 2), l = Math.hypot(1, s); pos.push(face[i] - 0.004, Math.cos(a) * r, Math.sin(a) * r); nor.push(1 / l, -s / l * Math.cos(a), -s / l * Math.sin(a)); color.push(255, 255, 255, Math.round(255 * Math.min(1, fill[i] * 1.05))); } for (let i = 0; i < R; i++) for (let k = 0; k < seg; k++) { const a = i * (seg + 1) + k, b = a + seg + 1; idx.push(a, b, b + 1, a, b + 1, a + 1); }
  return entry('blur', { pos: Float32Array.from(pos), nor: Float32Array.from(nor), idx: Uint32Array.from(idx) }, null, { color: Uint8Array.from(color) });
}
const box = (m) => { const lo = [9, 9, 9], hi = [-9, -9, -9]; m.pos.forEach((v, k) => { lo[k % 3] = Math.min(lo[k % 3], v); hi[k % 3] = Math.max(hi[k % 3], v); }); return { lo, hi, mid: lo.map((v, k) => (v + hi[k]) / 2) }; };
// Rims and brakes that only one body has; the tyre is the common one.
async function ownWheel(id, C, src) {
  const W = C.wheel, tyre = box(src.load(src.list.find((q) => /^Tire.LF/.test(q.name)), C.turn)), take = (list) => { const m = weld(merge(list.map((q) => { const g = src.load(q, C.turn); g.part = W.brake.test(q.name) ? 1 : 0; if (src.plain(q)) g.uv.fill(0.02); return g; }))); for (let k = 0; k < m.pos.length; k++) m.pos[k] -= tyre.mid[k % 3]; return m; };
  const rim = take(src.list.filter((q) => W.rim.test(q.name) && !W.disc.test(q.name))), brake = take(src.list.filter((q) => W.brake.test(q.name) || (W.rim.test(q.name) && W.disc.test(q.name)))), parts = [], wheel = {};
  for (const [k, m] of [['rim', rim], ['brake', brake]]) for (const far of ['', '-far']) { const g = thin(m, far ? { rim: 2200, brake: 500 }[k] : W.count[k], far ? 0.01 : 0.002); parts.push(entry(k + far, g, 'wheel', { uv: g.uv, uv1: Uint8Array.from({ length: g.pos.length / 3 * 2 }, (_, i) => (i & 1 ? 0 : g.part[i >> 1])) })); }
  parts.push(blurOf(rim, 0.226)); for (const kind of ['base', 'orm', 'normal']) wheel[kind] = await write(await src.picture(W.picture, kind, 2048), 0.86, 1024);
  const size = writeGlb(`${OUT}wheel-${id}.glb`, parts, { wheel }, { copyright: `Wheel of „${C.source}“ by toddeppe, CC BY 4.0, changed`, r: (tyre.hi[1] - tyre.lo[1]) / 2, wide: tyre.hi[0] - tyre.lo[0] }); console.log(`wheel-${id} ${(size / 1e6).toFixed(2)} MB, ` + parts.map((p) => `${p.name} ${p.index.length / 3}`).join(', '));
}

async function hub() {
  const pics = open(wheel.file), src = open(wheel.shapes), parts = [], materials = {}, turn = cars.bmw.turn; const t = src.load(src.list.find((q) => q.name.startsWith('Tire_LF')), turn), lo = [9, 9, 9], hi = [-9, -9, -9]; t.pos.forEach((v, k) => { lo[k % 3] = Math.min(lo[k % 3], v); hi[k % 3] = Math.max(hi[k % 3], v); }); const c = [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2);
  const take = (re) => { const m = weld(merge(src.list.filter((q) => re.test(q.name)).map((q) => { const g = src.load(q, turn); g.part = /Caliper/.test(q.name) ? 1 : 0; return g; }))); for (let k = 0; k < m.pos.length; k++) m.pos[k] -= c[k % 3]; return m; };
  const list = { tyre: take(/^Tire_LF/), rim: take(/^Wheel_LF_(Wheel|Hub|WheelNut|ValveStem)/), brake: take(/^Wheel_LF_(Caliper|BrakeDisc)/) };
  for (const [k, m] of Object.entries(list)) for (const far of ['', '-far']) { const g = thin(m, far ? { tyre: 700, rim: 2200, brake: 500 }[k] : wheel.count[k], far ? 0.01 : 0.002); parts.push(entry(k + far, g, k === 'tyre' ? 'tyre' : 'wheel', { uv: g.uv, uv1: Uint8Array.from({ length: g.pos.length / 3 * 2 }, (_, i) => (i & 1 ? 0 : g.part[i >> 1])) })); }
  parts.push(blurOf(list.rim, 0.232));
  for (const [name, material] of [['tyre', 'TIRE'], ['wheel', 'WHEEL']]) { const m = materials[name] = {}; for (const kind of ['base', 'orm', 'normal']) { const p = await pics.picture(material, kind, 2048); for (const [box, colour, test] of wheel.clean[`${material}-${kind}`] ?? []) fill(p, box, colour, test); m[kind] = await write(p, 0.86, 1024); } }
  const size = writeGlb(`${OUT}wheel.glb`, parts, materials, { copyright: `Wheel of „${cars.bmw.source}“ and „${cars.gt.source}“ by toddeppe, CC BY 4.0, changed`, r: (hi[1] - lo[1]) / 2, wide: hi[0] - lo[0] }); console.log(`wheel ${(size / 1e6).toFixed(2)} MB, ` + parts.map((p) => `${p.name} ${p.index.length / 3}`).join(', '));
}
for (const id of which.length ? which : ['wheel', 'gt', 'bmw', 'porsche']) await (id === 'wheel' ? hub() : body(id)); await close();
