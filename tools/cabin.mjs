// Builds the insides of the cars, assets/car/cabin-*.glb, from three car models by toddeppe (CC BY 4.0, see
// assets/README.md):
//   MESHOPT=<folder of meshoptimizer> nice node tools/cabin.mjs gt|bmw|porsche <model.glb> <out.glb>
// Another model needs an entry in LOOKS (below) and one in js/cockpit/cabins.js.
// The models are far too heavy (up to 2.5 million triangles) and their pictures too coarse for a look from 40 cm. So only
// what the driver can see is kept and thinned out, as finely as its distance to the eye asks for, and the pictures are
// replaced by colour, roughness, metal, shade and kind of surface per corner: js/cockpit/skin.js draws suede, weave and
// grain from that, sharp at any distance.
// Car space: x left, y up, z ahead, metres, origin on the ground in the middle of the car.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { SURFACE } from '../js/cockpit/kit.js';
import { SKIN, CAP } from '../js/cockpit/skin.js';
import { shadeAll } from '../js/cockpit/shade.js';
import { CABINS } from '../js/cockpit/cabins.js';

const [, , which, modelFile, outFile] = process.argv, C = CABINS[which]; if (!C || !outFile) { console.log('node tools/cabin.mjs gt|bmw|porsche <model.glb> <out.glb>'); process.exit(1); }
const dir = process.env.MESHOPT ? pathToFileURL(process.env.MESHOPT + '/').href : 'meshoptimizer/', { MeshoptSimplifier } = await import(dir + 'meshopt_simplifier.js'), { MeshoptEncoder } = await import(dir + 'meshopt_encoder.js'); await MeshoptSimplifier.ready; await MeshoptEncoder.ready;
const t0 = Date.now(), lap = (s) => console.log(`${((Date.now() - t0) / 1000).toFixed(1)} s  ${s}`);

// ---- What every piece is made of. First match wins; null: leave it out. "slot" 1: the colour of the cage, set per car. ----
const cap = (c, r = 0.42) => ({ c: CAP[c], r }), paint = (c, r = 0.45) => ({ c, r, s: 'paint' }), cage = { c: 0x54585d, r: 0.46, s: 'paint', slot: 1 };
const LOOKS = {
  gt: { model: { turn: 0, y: 0.01, z: 0.053, mesh: /^INTERIOR/, blocks: /^(BODY|CHASSIS|GLASS)\|(?!.*(Wind|Window))/ }, looks: [
    [/^Net-Nylon/, SKIN.webBlack], [/^Net-Red/, { c: 0x7a2422, r: 0.35, m: 0.7 }], [/^RollCage-GrayPaint/, cage], [/BlackRubber/, SKIN.pad], [/Alcantara/, SKIN.suede], [/CarbonFiber/, SKIN.carbonMatt], [/Aluminum/, SKIN.alu], [/Steel|Titanium/, SKIN.steel],
    [/RedNylon/, SKIN.web], [/BluePlastic/, cap('blue')], [/RedPlastic|RedPaint/, cap('red')], [/GreenPlastic/, cap('green')], [/OrangePlastic|YellowPlastic/, cap('amber')], [/WhitePlastic/, cap('white')], [/PinkPlastic/, cap('grey')], [/GoldPaint/, { c: 0x5f4c26, r: 0.5, m: 0.6 }], [/BlackPaint/, paint(0x222326)], [/Tape/, SKIN.rubber], [/BlackHole/, SKIN.hole], [/./, SKIN.plastic]] },
  bmw: { model: { turn: -90, y: 0.018, z: 0, mesh: /^(INSIDE|INTERIOR)/, blocks: /^(BODY|FLOOR|GLASS)\|(?!.*(Window|Windshield))/ }, looks: [
    [/^Interior#/, (px) => (px.rough > 0.72 ? SKIN.suede : px.metal > 0.35 ? SKIN.carbonMatt : SKIN.plastic)], [/^RollCage/, cage], [/^NetNylon/, SKIN.webBlack], [/^NetRed|RedAnodized/, { c: 0x7a2422, r: 0.35, m: 0.7 }], [/Alcantara|SeatFabric/, SKIN.suede], [/^DashPanel#18$/, SKIN.carbonMatt], [/^DashPanel/, SKIN.shell], [/^Gauge/, SKIN.shell], [/CarbonFiber/, SKIN.carbon],
    [/Aluminum/, SKIN.alu], [/Steel|Titanium/, SKIN.steel], [/BlueAnodize/, { c: 0x28466b, r: 0.35, m: 0.7 }], [/Blue/, cap('blue')], [/RedPaint/, paint(0x7c1f1c, 0.4)], [/Red/, cap('red')], [/Green/, cap('green')], [/Orange|Yellow/, cap('amber')], [/White/, cap('white')], [/Pink|GrayPlastic/, cap('grey')], [/GoldPaint/, { c: 0x5f4c26, r: 0.5, m: 0.6 }], [/BlackPaint/, paint(0x222326)], [/Rubber|ShiftBoot/, SKIN.rubber], [/Nylon/, SKIN.webBlack], [/BlackHole/, SKIN.hole], [/./, SKIN.plastic]] },
  // Colours by the mean colour of the piece (tone): what is white in the model is painted sheet metal and tubes.
  // print: part of the colour picture that holds the model's own print, erase: maker's marks in it, as [u0, v0, u1, v1].
  porsche: { model: { turn: 0, y: 0.006, z: 0.051, mesh: /^Interior/, blocks: /^(Body|Chassis|Glass)\|(?!.*(Window-|SideWindow|Windshield|Mirror))/ },
    print: { crop: [0, 0, 0.5, 0.262], erase: [[0, 0.034, 0.112, 0.139], [0.018, 0, 0.112, 0.034], [0.115, 0.038, 0.172, 0.068], [0.125, 0.068, 0.172, 0.083], [0.17, 0.04, 0.46, 0.068], [0, 0.139, 0.085, 0.163], [0.312, 0.066, 0.446, 0.14], [0.36, 0.139, 0.446, 0.174], [0.288, 0.174, 0.446, 0.194], [0.279, 0.196, 0.446, 0.25], [0.245, 0.207, 0.312, 0.248]] }, looks: [
      [/^xNet/, SKIN.webBlack], [/^xNylon/, SKIN.web], [/^AnodizedRed/, { c: 0x7a2422, r: 0.35, m: 0.7 }], [/^Anodizedblue/, { c: 0x28466b, r: 0.35, m: 0.7 }], [/^RollCage/, cage], [/^RollBarPad/, SKIN.pad], [/^Alcantara/, SKIN.suede], [/^SteeringRubber/, { ...SKIN.suede, c: 0x2a2a2c }], [/^SteeringGold/, { c: 0x5f4c26, r: 0.5, m: 0.6 }], [/^xSteeringCarbon/, SKIN.carbon], [/^xCarbonFiber/, SKIN.carbonMatt], [/^Metal/, SKIN.steel], [/^xScrew/, SKIN.black],
      [/Red/, cap('red')], [/LightBlue|Blue/, cap('blue')], [/Green/, cap('green')], [/Orange|Yellow/, cap('amber')], [/Pink/, cap('grey')], [/PlasticWhite/, cap('grey')], [/./, (px, g) => { const [r, v, b] = g.tone, l = (r + v + b) / 3; return r > 1.6 * v && r > 0.3 ? cap('red') : b > 1.4 * r && b > 0.3 ? cap('blue') : l > 0.6 ? cage : l > 0.36 ? { c: 0x55585c, r: 0.5 } : /^Paint/.test(g.id) ? paint(0x222326) : SKIN.plastic; }]] },
}[which], PRINT = LOOKS.print;

// ---- Reading the model ----
const b = readFileSync(modelFile), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n);
function read(i) {
  const a = j.accessors[i], v = j.bufferViews[a.bufferView], [size, get] = { 5121: [1, 'getUint8'], 5123: [2, 'getUint16'], 5125: [4, 'getUint32'], 5126: [4, 'getFloat32'] }[a.componentType], c = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], step = v.byteStride || c * size, off = (v.byteOffset || 0) + (a.byteOffset || 0), dv = new DataView(bin.buffer, bin.byteOffset), o = a.componentType === 5126 ? new Float32Array(a.count * c) : new Uint32Array(a.count * c);
  for (let k = 0; k < a.count; k++) for (let q = 0; q < c; q++) o[k * c + q] = dv[get](off + k * step + q * size, true); return o;
}
const times = (a, d) => { const o = Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * d[c * 4 + k]; return o; };
const local = (q) => { if (q.matrix) return q.matrix; const [x, y, z, w] = q.rotation ?? [0, 0, 0, 1], [s, u, v] = q.scale ?? [1, 1, 1], t = q.translation ?? [0, 0, 0]; return [(1 - 2 * (y * y + z * z)) * s, 2 * (x * y + z * w) * s, 2 * (x * z - y * w) * s, 0, 2 * (x * y - z * w) * u, (1 - 2 * (x * x + z * z)) * u, 2 * (y * z + x * w) * u, 0, 2 * (x * z + y * w) * v, 2 * (y * z - x * w) * v, (1 - 2 * (x * x + y * y)) * v, 0, ...t, 1]; };
// The browser of the tests reads the pictures: roughness, metal and baked shade are looked up per corner.
const browser = await chromium.launch(), page = await browser.newPage(), pictures = {};
async function picture(i) { return (pictures[i] ??= (async () => { const im = j.images[j.textures[i].source], v = j.bufferViews[im.bufferView], url = `data:${im.mimeType};base64,${bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength).toString('base64')}`; const s = await page.evaluate(async (u) => { const m = new Image(); m.src = u; await m.decode(); const c = new OffscreenCanvas(1024, 1024), g = c.getContext('2d'); g.drawImage(m, 0, 0, 1024, 1024); const d = g.getImageData(0, 0, 1024, 1024).data; let t = ''; for (let k = 0; k < d.length; k += 8192) t += String.fromCharCode(...d.subarray(k, k + 8192)); return btoa(t); }, url); return Buffer.from(s, 'base64'); })()); }

// All meshes in car space, cut into connected pieces: "<name>#<number>", the largest first.
const angle = LOOKS.model.turn * Math.PI / 180, spin = [Math.cos(angle), 0, -Math.sin(angle), 0, 0, 1, 0, 0, Math.sin(angle), 0, Math.cos(angle), 0, 0, LOOKS.model.y, LOOKS.model.z, 1], pieces = [], blocks = [];
const jobs = []; (function walk(ids, m, name) { for (const i of ids) { const q = j.nodes[i], w = times(m, local(q)); if (q.mesh !== undefined) for (const p of j.meshes[q.mesh].primitives) jobs.push([p, w, name]); walk(q.children ?? [], w, (q.name ?? '').replace(/_n3d_\d+$/, '').replace(/^(Interior|Inside)-/, '')); } })(j.scenes[j.scene ?? 0].nodes, spin, '');
for (const [p, m, name] of jobs) {
  const mat = j.materials[p.material], key = `${mat.name}|${name}`, inside = LOOKS.model.mesh.test(key); if (!inside && !LOOKS.model.blocks.test(key)) continue;
  const P = read(p.attributes.POSITION), Q = read(p.attributes.NORMAL), I = read(p.indices), N = P.length / 3;
  for (let k = 0; k < N; k++) { const a = [P[k * 3], P[k * 3 + 1], P[k * 3 + 2]], d = [Q[k * 3], Q[k * 3 + 1], Q[k * 3 + 2]], e = [0, 1, 2].map((r) => m[r] * d[0] + m[r + 4] * d[1] + m[r + 8] * d[2]), l = Math.hypot(...e) || 1; for (let r = 0; r < 3; r++) { P[k * 3 + r] = m[r] * a[0] + m[r + 4] * a[1] + m[r + 8] * a[2] + m[r + 12]; Q[k * 3 + r] = e[r] / l; } }
  if (!inside) { const idx = MeshoptSimplifier.simplify(I, P, 3, Math.min(I.length, 9000 * 3), 0.05, [])[0]; for (const v of idx) blocks.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); continue; }
  const pbr = mat.pbrMetallicRoughness, uvOf = (t) => read(p.attributes[`TEXCOORD_${t.texCoord ?? 0}`]), UV = uvOf(pbr.metallicRoughnessTexture), CV = uvOf(pbr.baseColorTexture), px = await picture(pbr.metallicRoughnessTexture.index), base = await picture(pbr.baseColorTexture.index);
  const spot = (A, v) => { const f = (q) => Math.min(1023, Math.max(0, Math.floor((q % 1 + 1) % 1 * 1024))); return (f(A[v * 2 + 1]) * 1024 + f(A[v * 2])) * 4; }, look = (v) => { const o = spot(UV, v), q = spot(CV, v); return { shade: px[o] / 255, rough: px[o + 1] / 255, metal: px[o + 2] / 255, color: [base[q] / 255, base[q + 1] / 255, base[q + 2] / 255], uv: [CV[v * 2], CV[v * 2 + 1]] }; };
  const root = Int32Array.from({ length: N }, (_, k) => k), find = (k) => { while (root[k] !== k) k = root[k] = root[root[k]]; return k; }, at = new Map(); for (let k = 0; k < N; k++) { const h = `${Math.round(P[k * 3] * 2e4)},${Math.round(P[k * 3 + 1] * 2e4)},${Math.round(P[k * 3 + 2] * 2e4)}`; if (at.has(h)) root[find(k)] = find(at.get(h)); else at.set(h, k); } for (let k = 0; k < I.length; k += 3) { root[find(I[k])] = find(I[k + 1]); root[find(I[k + 1])] = find(I[k + 2]); }
  const by = new Map(); for (let k = 0; k < I.length; k += 3) { const r = find(I[k]); (by.get(r) ?? by.set(r, []).get(r)).push(I[k], I[k + 1], I[k + 2]); }
  [...by.values()].sort((a, c) => c.length - a.length).forEach((idx, c) => {
    // Corners with the same place and direction become one: seams of the picture layout are of no use any more.
    const id = `${name}#${c}`, seen = new Map(), g = { id, p: [], n: [], px: [], idx: [] }; g.printed = !!PRINT && idx.every((v) => CV[v * 2] >= PRINT.crop[0] && CV[v * 2] <= PRINT.crop[2] && CV[v * 2 + 1] >= PRINT.crop[1] && CV[v * 2 + 1] <= PRINT.crop[3]);
    for (const v of idx) { const h = `${g.printed ? `${CV[v * 2].toFixed(4)},${CV[v * 2 + 1].toFixed(4)},` : ''}${Math.round(P[v * 3] * 1e5)},${Math.round(P[v * 3 + 1] * 1e5)},${Math.round(P[v * 3 + 2] * 1e5)},${Math.round(Q[v * 3] * 20)},${Math.round(Q[v * 3 + 1] * 20)},${Math.round(Q[v * 3 + 2] * 20)}`; if (!seen.has(h)) { seen.set(h, g.px.length); g.p.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); g.n.push(Q[v * 3], Q[v * 3 + 1], Q[v * 3 + 2]); g.px.push(look(v)); } g.idx.push(seen.get(h)); }
    g.lo = [1e9, 1e9, 1e9]; g.hi = [-1e9, -1e9, -1e9]; g.p.forEach((v, k) => { g.lo[k % 3] = Math.min(g.lo[k % 3], v); g.hi[k % 3] = Math.max(g.hi[k % 3], v); }); g.mid = g.lo.map((v, k) => (v + g.hi[k]) / 2); g.tone = [0, 1, 2].map((k) => g.px.map((q) => q.color[k]).sort((a, d) => a - d)[g.px.length >> 1]);
    // Maker's marks go: the piece that carries one, not only its picture.
    if (g.printed) { const m = [0, 1].map((k) => (Math.min(...g.px.map((q) => q.uv[k])) + Math.max(...g.px.map((q) => q.uv[k]))) / 2); if (PRINT.erase.some(([a, d, e, f]) => m[0] > a && m[0] < e && m[1] > d && m[1] < f)) return; }
    pieces.push(g);
  });
}
// The print as a picture of its own, a little toned down, the maker's marks painted over.
if (PRINT) {
  const im = j.images[j.textures[j.materials.find((m) => /Interior/.test(m.name)).pbrMetallicRoughness.baseColorTexture.index].source], v = j.bufferViews[im.bufferView], url = `data:${im.mimeType};base64,${bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength).toString('base64')}`;
  const s = await page.evaluate(async ([u, { crop: [a, d, e, f], erase }]) => { const m = new Image(); m.src = u; await m.decode(); const W = 2048, H = Math.round(W * (f - d) / (e - a)), c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.filter = 'saturate(0.52) brightness(0.74)'; g.drawImage(m, a * m.width, d * m.height, (e - a) * m.width, (f - d) * m.height, 0, 0, W, H); for (const [p, q, r, t] of erase) g.clearRect((p - a) / (e - a) * W, (q - d) / (f - d) * H, (r - p) / (e - a) * W, (t - q) / (f - d) * H); return c.toDataURL('image/webp', 0.86).split(',')[1]; }, [url, PRINT]);
  writeFileSync(outFile.replace(/glb$/, 'webp'), Buffer.from(s, 'base64')); lap(`${outFile.replace(/glb$/, 'webp')}: ${Math.round(s.length * 0.75 / 1024)} KB`);
}
await browser.close(); lap(`${pieces.length} pieces, ${Math.round(pieces.reduce((a, g) => a + g.idx.length / 3, 0))} triangles`);

// The steering wheel turns; everything between its paddles and the driver belongs to it.
const [hx, hy, hz] = C.hub.at, up = [Math.cos(C.hub.turn[0]), Math.sin(C.hub.turn[0])], onWheel = (g) => { const y = g.mid[1] - hy, z = g.mid[2] - hz, along = z * up[0] - y * up[1], r = Math.hypot(g.mid[0] - hx, y); return along > -0.09 && along < C.hub.deep && r < 0.17 && g.hi[0] - g.lo[0] < 0.32 && g.hi[1] - g.lo[1] < 0.3; };
const within = (g, box) => box.every(([a, c], k) => g.lo[k] >= a && g.hi[k] <= c); let kept = pieces.filter((g) => !C.drop.some((d) => (d instanceof RegExp ? d.test(g.id) : within(g, d)))); for (const g of kept) g.wheel = /SteeringWheel/.test(g.id) || onWheel(g);
if (C.noWheel) kept = kept.filter((g) => !g.wheel); if (process.env.LIST) { for (const g of kept.filter((q) => q.wheel)) console.log('wheel', g.id, g.idx.length / 3, g.mid.map((v) => v.toFixed(3)).join(' ')); }

// ---- What the driver sees ----
// Pictures of triangle numbers from the seat, the head moved and turned a little. The wheel hides nothing, it turns away.
const W = 2000, H = 940, FOV = 63 * Math.PI / 180;
function watch(list, eyes, turns) {
  const depth = new Float32Array(W * H), id = new Int32Array(W * H), f = H / 2 / Math.tan(FOV / 2), seen = list.map((g) => new Uint8Array(g.idx.length / 3)), start = []; let sum = 0; for (const g of list) { start.push(sum); sum += g.idx.length / 3; }
  for (const eye of eyes) for (const yaw of [-0.32, 0, 0.32]) for (const turn of turns) {
    depth.fill(1e9); id.fill(-1); const cp = Math.cos(-0.1), sp = Math.sin(-0.1), cy = Math.cos(yaw), sy = Math.sin(yaw), ct = Math.cos(turn), st = Math.sin(turn);
    list.forEach((g, gi) => {
      const N = g.px.length, X = new Float32Array(N), Y = new Float32Array(N), Z = new Float32Array(N);
      for (let k = 0; k < N; k++) {
        let x = g.p[k * 3], y = g.p[k * 3 + 1], z = g.p[k * 3 + 2]; if (turn) { const a = x - hx, c = (y - hy) * up[0] + (z - hz) * up[1], d = (z - hz) * up[0] - (y - hy) * up[1], a2 = a * ct - c * st, c2 = a * st + c * ct; x = hx + a2; y = hy + c2 * up[0] - d * up[1]; z = hz + d * up[0] + c2 * up[1]; }
        x -= eye[0]; y -= eye[1]; z -= eye[2]; const r = -x * cy + z * sy, w = x * sy + z * cy, v = y * cp - w * sp, q = w * cp + y * sp; Z[k] = q; X[k] = W / 2 + r / q * f; Y[k] = H / 2 - v / q * f;
      }
      for (let t = 0; t < g.idx.length; t += 3) {
        const [a, c, d] = [g.idx[t], g.idx[t + 1], g.idx[t + 2]]; if (Z[a] < 0.03 || Z[c] < 0.03 || Z[d] < 0.03) { if (Z[a] > 0 || Z[c] > 0 || Z[d] > 0) if (Math.min(Math.abs(Z[a]), Math.abs(Z[c]), Math.abs(Z[d])) < 0.2) seen[gi][t / 3] = 1; continue; }
        const x0 = Math.max(0, Math.floor(Math.min(X[a], X[c], X[d]))), x1 = Math.min(W - 1, Math.ceil(Math.max(X[a], X[c], X[d]))), y0 = Math.max(0, Math.floor(Math.min(Y[a], Y[c], Y[d]))), y1 = Math.min(H - 1, Math.ceil(Math.max(Y[a], Y[c], Y[d]))); if (x0 > x1 || y0 > y1) continue;
        const area = (X[c] - X[a]) * (Y[d] - Y[a]) - (X[d] - X[a]) * (Y[c] - Y[a]); if (Math.abs(area) < 1e-9) continue; const ia = 1 / Z[a], ic = 1 / Z[c], ie = 1 / Z[d];
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const px = x + 0.5 - X[a], py = y + 0.5 - Y[a], u = (px * (Y[d] - Y[a]) - (X[d] - X[a]) * py) / area, v = ((X[c] - X[a]) * py - px * (Y[c] - Y[a])) / area; if (u < -0.02 || v < -0.02 || u + v > 1.02) continue; const z = 1 / (ia + u * (ic - ia) + v * (ie - ia)), o = y * W + x; if (z < depth[o]) { depth[o] = z; id[o] = start[gi] + t / 3; } }
      }
    });
    for (let o = 0; o < id.length; o++) if (id[o] >= 0) { let gi = start.length - 1, lo = 0; while (lo < gi) { const m = (lo + gi + 1) >> 1; if (start[m] <= id[o]) lo = m; else gi = m - 1; } seen[lo][id[o] - start[lo]] = 1; }
  }
  // Neighbours of what is seen stay too, so that no edge shows when the car leans.
  list.forEach((g, gi) => { for (let round = 0; round < 2; round++) { const near = new Uint8Array(g.px.length), s = seen[gi]; for (let t = 0; t < s.length; t++) if (s[t]) for (let k = 0; k < 3; k++) near[g.idx[t * 3 + k]] = 1; for (let t = 0; t < s.length; t++) if (!s[t] && (near[g.idx[t * 3]] || near[g.idx[t * 3 + 1]] || near[g.idx[t * 3 + 2]])) s[t] = 1; } g.idx = g.idx.filter((_, k) => seen[gi][Math.floor(k / 3)]); });
}
for (const g of kept) for (let t = 0; t < g.idx.length; t += 3) for (let k = 0; k < 3; k++) { if (g.wheel) break; const v = g.idx[t + k]; blocks.push(g.p[v * 3], g.p[v * 3 + 1], g.p[v * 3 + 2]); }
const E = C.eye, eyes = [E, [E[0] + 0.035, E[1] + 0.012, E[2] + 0.04], [E[0] - 0.035, E[1] - 0.012, E[2] - 0.04]];
watch(kept.filter((g) => !g.wheel), eyes, [0]); watch(kept.filter((g) => g.wheel), eyes, [0, 0.5, 1, 1.5, -0.5, -1, -1.5]); kept = kept.filter((g) => g.idx.length); lap(`seen: ${Math.round(kept.reduce((a, g) => a + g.idx.length / 3, 0))} triangles in ${kept.length} pieces`);

// ---- Thinning out: the error may be about a third of a pixel at the distance the piece is seen from. The wheel is the
// nearest thing and lacquered, there every bent reflection shows: it only gets lighter if it is very heavy. ----
const heavy = kept.reduce((a, g) => a + (g.wheel ? g.idx.length / 3 : 0), 0) > 30000;
for (const g of kept) {
  if (g.printed || (g.wheel && !heavy)) continue; let near = 9; for (let k = 0; k < g.p.length; k += 3) near = Math.min(near, Math.hypot(g.p[k] - E[0], g.p[k + 1] - E[1], g.p[k + 2] - E[2])); const pos = Float32Array.from(g.p), nor = Float32Array.from(g.n);
  const [idx] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(g.idx), pos, 3, nor, 3, Array(3).fill((g.wheel ? 0.012 : 0.007) * near), null, 0, Math.max(0.12, near) * (g.wheel ? 0.00007 : 0.00028), ['ErrorAbsolute']); g.idx = Array.from(idx);
}
lap(`thinned: ${Math.round(kept.reduce((a, g) => a + g.idx.length / 3, 0))} triangles`);

// ---- Writing: the wheel in its own frame, so that it can turn ----
const MESHES = ['still', 'still-gloss', 'still-print', 'wheel', 'wheel-gloss', 'wheel-print'], bags = Object.fromEntries(MESHES.map((k) => [k, { p: [], n: [], uv: [], print: [], tint: [], surf: [], shade: [], lift: [], idx: [], count: 0 }]));
for (const g of kept) {
  const found = LOOKS.looks.find(([re]) => re.test(g.id))[1], at = new Map(); if (!found) continue;
  for (const v of g.idx) {
    const s = g.printed ? { c: 0xd0d0d0, r: 0.5 } : typeof found === 'function' ? found(g.px[v], g) : found, o = bags[(g.wheel ? 'wheel' : 'still') + (g.printed ? '-print' : s.gloss ? '-gloss' : '')], h = `${s.gloss ? 1 : 0},${v}`;
    if (!at.has(h)) {
      at.set(h, o.count++); const turned = (q) => (g.wheel ? [q[0], q[1] * up[0] + q[2] * up[1], q[2] * up[0] - q[1] * up[1]] : q), P = turned(g.p.slice(v * 3, v * 3 + 3).map((q, k) => q - (g.wheel ? C.hub.at[k] : 0))), N = turned(g.n.slice(v * 3, v * 3 + 3)), [a, c, d] = N.map(Math.abs), [layer, tile] = SURFACE[s.s ?? 'plain'];
      o.p.push(...P); o.n.push(...N); o.uv.push(...(d >= a && d >= c ? [P[0], P[1]] : c >= a ? [P[0], P[2]] : [P[2], P[1]]).map((q) => q / tile));
      if (g.printed) { const [a, d, e, f] = PRINT.crop, [u, w] = g.px[v].uv; o.print.push((u - a) / (e - a), (w - d) / (f - d)); } o.tint.push(s.c >> 16 & 255, s.c >> 8 & 255, s.c & 255, s.slot ?? 0); o.surf.push(255, (s.r ?? 0.6) * 255, (s.m ?? 0) * 255, layer); o.shade.push(0.35 + 0.65 * g.px[v].shade); o.lift.push(0.16 + (C.bright && within(g, C.bright[0]) ? C.bright[1] : 0));
    }
    o.idx.push(at.get(h));
  }
}
// A triangle whose corners fell into different meshes (matt beside gloss) would tear: there are none, pieces are of one kind.
const list = Object.values(bags).map((o) => ({ ...o, p: Float32Array.from(o.p), n: Float32Array.from(o.n), surf: Uint8Array.from(o.surf) })); shadeAll(list.slice(0, 3), blocks, C.light ?? 1, C.floor ?? 0.34, 180, 420); shadeAll(list.slice(3), [], 0.75, 1, 0); lap('shade');
const chunks = [], views = [], accessors = []; let at = 0, plain = 0; const lay = (q) => { const pad = (4 - (q.length % 4)) % 4, o = at; chunks.push(Buffer.from(q.buffer, q.byteOffset, q.byteLength), Buffer.alloc(pad)); at += q.length + pad; return o; };
const put = (data, count, stride, mode, filter, accessor, target) => { const e = MeshoptEncoder.encodeGltfBuffer(data, count, stride, mode); views.push({ buffer: 1, byteOffset: plain, byteLength: count * stride, ...(mode === 'ATTRIBUTES' ? { byteStride: stride } : {}), target, extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: lay(e), byteLength: e.length, byteStride: stride, count, mode, ...(filter ? { filter } : {}) } } }); plain += count * stride + ((4 - (count * stride) % 4) % 4); accessors.push({ bufferView: views.length - 1, count, ...accessor }); return accessors.length - 1; };
const full = list.map((o, i) => ({ ...o, name: MESHES[i] })).filter((o) => o.count), meshes = full.map((o) => {
  const [order, used] = MeshoptEncoder.reorderMesh(Uint32Array.from(o.idx), true, true), idx = Uint32Array.from(o.idx, (v) => order[v]), sort = (a, c) => { const q = new a.constructor(used * c); for (let k = 0; k < o.count; k++) if (order[k] !== 0xffffffff) for (let r = 0; r < c; r++) q[order[k] * c + r] = a[k * c + r]; return q; };
  const P = sort(o.p, 3), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; P.forEach((v, k) => { lo[k % 3] = Math.min(lo[k % 3], v); hi[k % 3] = Math.max(hi[k % 3], v); }); const N4 = new Float32Array(used * 4); sort(o.n, 3).forEach((v, k) => { N4[Math.floor(k / 3) * 4 + k % 3] = v; });
  const attributes = { POSITION: put(MeshoptEncoder.encodeFilterExp(P, used, 12, 15), used, 12, 'ATTRIBUTES', 'EXPONENTIAL', { componentType: 5126, type: 'VEC3', min: lo, max: hi }, 34962), NORMAL: put(MeshoptEncoder.encodeFilterOct(N4, used, 8, 14), used, 8, 'ATTRIBUTES', 'OCTAHEDRAL', { componentType: 5122, normalized: true, type: 'VEC3' }, 34962), TEXCOORD_0: put(MeshoptEncoder.encodeFilterExp(sort(Float32Array.from(o.uv), 2), used, 8, 16), used, 8, 'ATTRIBUTES', 'EXPONENTIAL', { componentType: 5126, type: 'VEC2' }, 34962), _TINT: put(sort(Uint8Array.from(o.tint), 4), used, 4, 'ATTRIBUTES', null, { componentType: 5121, normalized: true, type: 'VEC4' }, 34962), _SURF: put(sort(o.surf, 4), used, 4, 'ATTRIBUTES', null, { componentType: 5121, normalized: true, type: 'VEC4' }, 34962) };
  const small = used < 65536, l = small ? Uint16Array.from(idx) : idx; if (o.print.length) attributes.TEXCOORD_1 = put(MeshoptEncoder.encodeFilterExp(sort(Float32Array.from(o.print), 2), used, 8, 16), used, 8, 'ATTRIBUTES', 'EXPONENTIAL', { componentType: 5126, type: 'VEC2' }, 34962);
  console.log(`  ${o.name}: ${idx.length / 3} triangles, ${used} corners`); return { name: o.name, primitives: [{ attributes, indices: put(new Uint8Array(l.buffer), l.length, small ? 2 : 4, 'TRIANGLES', null, { componentType: small ? 5123 : 5125, type: 'SCALAR' }, 34963) }] };
});
const body = Buffer.concat(chunks), used = ['EXT_meshopt_compression', 'KHR_mesh_quantization'], js0 = Buffer.from(JSON.stringify({ asset: { version: '2.0', generator: 'tools/cabin.mjs', extras: j.asset.extras }, extensionsUsed: used, extensionsRequired: used, scene: 0, scenes: [{ nodes: meshes.map((_, i) => i) }], nodes: full.map(({ name }, mesh) => ({ name, mesh })), meshes, accessors, bufferViews: views, buffers: [{ byteLength: body.length }, { byteLength: plain, extensions: { EXT_meshopt_compression: { fallback: true } } }] })), js = Buffer.concat([js0, Buffer.alloc((4 - (js0.length % 4)) % 4, 32)]);
const head = Buffer.alloc(20), h2 = Buffer.alloc(8); head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + js.length + body.length, 8); head.writeUInt32LE(js.length, 12); head.write('JSON', 16); h2.writeUInt32LE(body.length, 0); h2.write('BIN\0', 4); writeFileSync(outFile, Buffer.concat([head, js, h2, body])); lap(`${outFile}: ${Math.round((28 + js.length + body.length) / 1024)} KB`);
