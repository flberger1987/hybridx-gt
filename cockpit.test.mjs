// Run: node cockpit.test.mjs
// Reads the interiors and fits them out for every make without a screen: sound geometry, not too heavy, and a free view
// of the road and of the display.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from './vendor/three.min.js';
import { CABINS } from './js/cockpit/cabins.js';
import { MAKES } from './js/cockpit/makes.js';
import { buildWheel, wheelSigns } from './js/cockpit/wheel.js';
import { buildDevices, buildSigns } from './js/cockpit/devices.js';

const atlas = { place: () => [0, 1, 1, 0] }, sound = (g, name) => {
  assert.ok(g.attributes.position.array.every(Number.isFinite) && g.attributes.normal.array.every(Number.isFinite), `${name}: every point has a place and a direction`);
  const n = g.attributes.position.count; assert.ok(g.index.array.every((i) => i < n), `${name}: no triangle without points`);
};
// Distance from the eye to the first triangle in direction d.
function hit(g, [ox, oy, oz], d) {
  const p = g.attributes.position, I = g.index.array; let near = Infinity;
  for (let i = 0; i < I.length; i += 3) {
    const [a, b, c] = [I[i], I[i + 1], I[i + 2]], ax = p.getX(a), ay = p.getY(a), az = p.getZ(a), ex = p.getX(b) - ax, ey = p.getY(b) - ay, ez = p.getZ(b) - az, fx = p.getX(c) - ax, fy = p.getY(c) - ay, fz = p.getZ(c) - az;
    const hx = d[1] * fz - d[2] * fy, hy = d[2] * fx - d[0] * fz, hz = d[0] * fy - d[1] * fx, k = ex * hx + ey * hy + ez * hz; if (Math.abs(k) < 1e-14) continue;
    const sx = ox - ax, sy = oy - ay, sz = oz - az, u = (sx * hx + sy * hy + sz * hz) / k; if (u < 0 || u > 1) continue; const qx = sy * ez - sz * ey, qy = sz * ex - sx * ez, qz = sx * ey - sy * ex, v = (d[0] * qx + d[1] * qy + d[2] * qz) / k; if (v < 0 || u + v > 1) continue;
    const t = (fx * qx + fy * qy + fz * qz) / k; if (t > 0.02 && t < near) near = t;
  }
  return near;
}

await THREE.MeshoptDecoder.ready; const cabins = {};
for (const [name, C] of Object.entries(CABINS)) {
  const b = readFileSync(new URL(C.file, import.meta.url)); assert.ok(b.length < 4e6, `${name}: ${b.length} bytes`);
  const { scene } = await new THREE.GLTFLoader().setMeshoptDecoder(THREE.MeshoptDecoder).parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), ''), g = (cabins[name] = {}); let triangles = 0;
  scene.traverse((o) => { if (o.isMesh) { g[o.name] = o.geometry; sound(o.geometry, `${name} ${o.name}`); triangles += o.geometry.index.count / 3; assert.ok(o.geometry.attributes._tint && o.geometry.attributes._surf, `${name}: colour and surface of ${o.name}`); } });
  assert.ok(g.still && triangles > 20000 && triangles < 120000, `${name}: ${triangles} triangles`);
}
for (const [name, make] of Object.entries(MAKES)) {
  const C = CABINS[make.cabin], devices = buildDevices(atlas, C, make), parts = [cabins[make.cabin].still, cabins[make.cabin]['still-gloss'], devices.main, devices.gloss].filter((g) => g?.index); for (const g of [devices.main]) sound(g, `${name} devices`);
  if (make.wheel) sound(buildWheel(atlas, make).main, `${name} wheel`); else { assert.ok(cabins[make.cabin].wheel, `${name}: the model has a wheel`); wheelSigns(atlas, C, make); } buildSigns(atlas, C);
  assert.deepEqual(make.display.split(' ').sort(), ['gear', 'speed', 'times']);
  // The road from 5 m on, straight ahead and to the right.
  for (let az = -28; az <= C.free; az += 4) for (const el of [-5, -3, -1, 1]) { const a = az * Math.PI / 180, e = el * Math.PI / 180, d = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)]; for (const g of parts) assert.ok(hit(g, C.eye, d) === Infinity, `${name}: free view at ${az} degrees to the side, ${el} up`); }
  // The middle of the display.
  const d = C.pod.at.map((v, i) => v - C.eye[i]), l = Math.hypot(...d); for (const g of [cabins[make.cabin].still]) assert.ok(hit(g, C.eye, d.map((v) => v / l)) > l - 0.02, `${name}: nothing in front of the display`);
}
console.log('cockpit tests passed');
