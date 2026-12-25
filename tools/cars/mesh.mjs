// Small mesh kit for the car builder: vectors, rays, and the writer for packed GLB files.
// Car space: x left, y up, z ahead, metres.
import { writeFileSync } from 'node:fs';
import { MeshoptEncoder } from './meshopt.mjs';

export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(a[0], a[1], a[2]), unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// Rays against a pile of triangles. any(o, d, max): does something stand in the way? hit(o, d, max): distance of the first thing.
export function caster(tris) {
  const n = tris.length, T = new Float64Array(n * 9), C = new Float64Array(n * 3), order = new Int32Array(n), nodes = [];
  tris.forEach((t, i) => { order[i] = i; for (let k = 0; k < 9; k++) T[i * 9 + k] = t[(k / 3) | 0][k % 3]; for (let c = 0; c < 3; c++) C[i * 3 + c] = (t[0][c] + t[1][c] + t[2][c]) / 3; });
  (function build(from, to) {
    const box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], me = nodes.length; nodes.push(null);
    for (let q = from; q < to; q++) for (let k = 0; k < 9; k++) { const v = T[order[q] * 9 + k], c = k % 3; if (v < box[c]) box[c] = v; if (v > box[c + 3]) box[c + 3] = v; }
    if (to - from <= 4) { nodes[me] = { box, from, to, l: -1, r: -1 }; return me; }
    const e = [0, 1, 2].map((c) => box[c + 3] - box[c]), ax = e.indexOf(Math.max(...e)), part = [...order.subarray(from, to)].sort((a, b) => C[a * 3 + ax] - C[b * 3 + ax]); order.set(part, from);
    const mid = (from + to) >> 1, l = build(from, mid), r = build(mid, to); nodes[me] = { box, from, to, l, r }; return me;
  })(0, n);
  const B = new Float64Array(nodes.length * 6), L = new Int32Array(nodes.length * 4); nodes.forEach((q, i) => { B.set(q.box, i * 6); L.set([q.l, q.r, q.from, q.to], i * 4); });
  const S = new Int32Array(128);
  function hit(o, d, max = 1e9, first = false) {
    const ix = 1 / (d[0] || 1e-12), iy = 1 / (d[1] || 1e-12), iz = 1 / (d[2] || 1e-12); let top = 0, best = max; S[top++] = 0;
    while (top) {
      const q = S[--top], b = q * 6; let a0 = (B[b] - o[0]) * ix, a1 = (B[b + 3] - o[0]) * ix, t0 = Math.min(a0, a1), t1 = Math.max(a0, a1);
      a0 = (B[b + 1] - o[1]) * iy; a1 = (B[b + 4] - o[1]) * iy; t0 = Math.max(t0, Math.min(a0, a1)); t1 = Math.min(t1, Math.max(a0, a1));
      a0 = (B[b + 2] - o[2]) * iz; a1 = (B[b + 5] - o[2]) * iz; t0 = Math.max(t0, Math.min(a0, a1)); t1 = Math.min(t1, Math.max(a0, a1));
      if (t1 < Math.max(t0, 0) || t0 > best) continue;
      const l = L[q * 4]; if (l >= 0) { S[top++] = l; S[top++] = L[q * 4 + 1]; continue; }
      for (let k = L[q * 4 + 2]; k < L[q * 4 + 3]; k++) {
        const i = order[k] * 9, ax = T[i], ay = T[i + 1], az = T[i + 2], ux = T[i + 3] - ax, uy = T[i + 4] - ay, uz = T[i + 5] - az, vx = T[i + 6] - ax, vy = T[i + 7] - ay, vz = T[i + 8] - az;
        const px = d[1] * vz - d[2] * vy, py = d[2] * vx - d[0] * vz, pz = d[0] * vy - d[1] * vx, det = ux * px + uy * py + uz * pz; if (Math.abs(det) < 1e-14) continue;
        const sx = o[0] - ax, sy = o[1] - ay, sz = o[2] - az, u = (sx * px + sy * py + sz * pz) / det; if (u < -1e-9 || u > 1 + 1e-9) continue;
        const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, w = (d[0] * qx + d[1] * qy + d[2] * qz) / det; if (w < -1e-9 || u + w > 1 + 1e-9) continue;
        const t = (vx * qx + vy * qy + vz * qz) / det; if (t > 1e-6 && t < best) { best = t; if (first) return t; }
      }
    }
    return best;
  }
  return { hit, any: (o, d, max) => hit(o, d, max, true) < max };
}
// Even directions over a half ball around n, more of them near n.
export function halfBall(n, count) {
  const a = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], u = unit(cross(a, n)), v = cross(n, u), out = [];
  for (let i = 0; i < count; i++) { const r = Math.sqrt((i + 0.5) / count), f = i * 2.399963, z = Math.sqrt(1 - r * r), x = r * Math.cos(f), y = r * Math.sin(f); out.push([u[0] * x + v[0] * y + n[0] * z, u[1] * x + v[1] * y + n[1] * z, u[2] * x + v[2] * y + n[2] * z]); }
  return out;
}

// parts: [{ name, material, attributes: { position, normal, uv: Float32Array, uv1, color: Uint8Array }, index }], packed with
// EXT_meshopt_compression. materials: { name: { base, orm, normal } }, every picture a WebP file as Buffer.
export function writeGlb(file, parts, materials, extras) {
  const chunks = [], views = [], accessors = [], images = [], textures = []; let at = 0, plain = 0;
  const lay = (b) => { const pad = (4 - (b.length % 4)) % 4, o = at; chunks.push(Buffer.from(b.buffer, b.byteOffset, b.byteLength), Buffer.alloc(pad)); at += b.length + pad; return o; };
  const put = (data, count, stride, mode, filter, accessor, target) => { const e = MeshoptEncoder.encodeGltfBuffer(data, count, stride, mode); views.push({ buffer: 1, byteOffset: plain, byteLength: count * stride, ...(mode === 'ATTRIBUTES' ? { byteStride: stride } : {}), target, extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: lay(e), byteLength: e.length, byteStride: stride, count, mode, ...(filter ? { filter } : {}) } } }); plain += count * stride + ((4 - (count * stride) % 4) % 4); accessors.push({ bufferView: views.length - 1, count, ...accessor }); return accessors.length - 1; };
  const names = Object.keys(materials), meshes = parts.map((p) => {
    const n = p.attributes.position.length / 3, attributes = {}, wide = (a, c) => { const o = new Uint8Array(n * 4); for (let k = 0; k < n; k++) for (let q = 0; q < c; q++) o[k * 4 + q] = a[k * c + q]; return o; }, { position, normal, uv, uv1, color } = p.attributes;
    const [order, used] = MeshoptEncoder.reorderMesh(Uint32Array.from(p.index), true, true), idx = Uint32Array.from(p.index, (v) => order[v]), sort = (a, c) => { const o = new a.constructor(used * c); for (let k = 0; k < n; k++) if (order[k] !== 0xffffffff) for (let q = 0; q < c; q++) o[order[k] * c + q] = a[k * c + q]; return o; };
    const P = sort(position, 3), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; P.forEach((v, k) => { lo[k % 3] = Math.min(lo[k % 3], v); hi[k % 3] = Math.max(hi[k % 3], v); });
    attributes.POSITION = put(MeshoptEncoder.encodeFilterExp(P, used, 12, 15), used, 12, 'ATTRIBUTES', 'EXPONENTIAL', { componentType: 5126, type: 'VEC3', min: lo, max: hi }, 34962);
    const N4 = new Float32Array(used * 4); sort(normal, 3).forEach((v, k) => { N4[Math.floor(k / 3) * 4 + k % 3] = v; }); attributes.NORMAL = put(MeshoptEncoder.encodeFilterOct(N4, used, 8, 12), used, 8, 'ATTRIBUTES', 'OCTAHEDRAL', { componentType: 5122, normalized: true, type: 'VEC3' }, 34962);
    if (uv) attributes.TEXCOORD_0 = put(MeshoptEncoder.encodeFilterExp(sort(uv, 2), used, 8, 15), used, 8, 'ATTRIBUTES', 'EXPONENTIAL', { componentType: 5126, type: 'VEC2' }, 34962);
    if (uv1) attributes.TEXCOORD_1 = put(sort(wide(uv1, 2), 4), used, 4, 'ATTRIBUTES', null, { componentType: 5121, type: 'VEC2' }, 34962);
    if (color) attributes.COLOR_0 = put(sort(color, 4), used, 4, 'ATTRIBUTES', null, { componentType: 5121, normalized: true, type: 'VEC4' }, 34962);
    const small = used < 65536, list = small ? Uint16Array.from(idx) : idx, indices = put(new Uint8Array(list.buffer), list.length, small ? 2 : 4, 'TRIANGLES', null, { componentType: small ? 5123 : 5125, type: 'SCALAR' }, 34963);
    return { name: p.name, primitives: [{ attributes, indices, ...(p.material ? { material: names.indexOf(p.material) } : {}) }] };
  });
  const picture = (webp) => { views.push({ buffer: 0, byteOffset: lay(webp), byteLength: webp.length }); images.push({ bufferView: views.length - 1, mimeType: 'image/webp' }); textures.push({ extensions: { EXT_texture_webp: { source: images.length - 1 } } }); return { index: textures.length - 1 }; };
  const list = names.map((name) => { const m = materials[name], orm = m.orm && picture(m.orm); return { name, pbrMetallicRoughness: { ...(m.base ? { baseColorTexture: picture(m.base) } : {}), ...(orm ? { metallicRoughnessTexture: orm } : {}) }, ...(orm ? { occlusionTexture: orm } : {}), ...(m.normal ? { normalTexture: picture(m.normal) } : {}) }; });
  const bin = Buffer.concat(chunks), used = ['EXT_meshopt_compression', 'KHR_mesh_quantization', ...(images.length ? ['EXT_texture_webp'] : [])], json = { asset: { version: '2.0', generator: 'tools/cars', copyright: extras.copyright, extras }, extensionsUsed: used, extensionsRequired: used, scene: 0, scenes: [{ nodes: meshes.map((_, i) => i) }], nodes: parts.map((p, i) => ({ name: p.name, mesh: i })), meshes, materials: list, textures, images, accessors, bufferViews: views, buffers: [{ byteLength: bin.length }, { byteLength: plain, extensions: { EXT_meshopt_compression: { fallback: true } } }] };
  let js = Buffer.from(JSON.stringify(json)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 32)]);
  const head = Buffer.alloc(20); head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + js.length + bin.length, 8); head.writeUInt32LE(js.length, 12); head.write('JSON', 16); const h2 = Buffer.alloc(8); h2.writeUInt32LE(bin.length, 0); h2.write('BIN\0', 4);
  const all = Buffer.concat([head, js, h2, bin]); writeFileSync(file, all); return all.length;
}
