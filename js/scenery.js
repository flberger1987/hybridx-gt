// The race circuit around the scanned track. Everything follows the track geometry (track.js), so every layout gets a
// complete circuit: surface.js (asphalt, kerbs, land), barriers.js, buildings.js, plants.js, sky.js, tools in kit.js.
import * as THREE from '../vendor/three.min.js';
import { isCurve, START } from './track.js';
import { M, ROAD_Y, clamp, createNoise, Parts } from './scenery/kit.js';
import { surfaceMaterials, buildGround, buildRoad, createLand } from './scenery/surface.js';
import { barrierMaterials, buildBarriers, planRails } from './scenery/barriers.js';
import { buildingMaterials, planSites, buildBuildings } from './scenery/buildings.js';
import { plantMaterials, buildPlants, setPlantLight } from './scenery/plants.js';

export { M, ROAD_Y };
// The place at s cm on the track in metres: { x, z, h }.
export const toWorld = (p) => ({ x: p.x * M, z: -p.y * M, h: p.h });

// Materials and pictures are made once and kept; a new track only builds new shapes.
// fine: false on weak devices, then with fewer trees, tyres and blades of grass.
export async function createScenery({ fine = true } = {}) {
  const noise = createNoise(), time = { value: 0 }, plants = await plantMaterials(fine);
  const materials = { ...surfaceMaterials(noise), ...barrierMaterials(noise), ...buildingMaterials(time), ...plants };
  return {
    noise, time, materials,
    // S: a sky from sky.js.
    setDaytime(S) {
      setPlantLight(S.sunColour, S.strength, S.air); materials.lamp.emissiveIntensity = S.lamps * 9; materials.glass.emissiveIntensity = S.lamps * 3.4; materials.tube.emissiveIntensity = 1.2 + S.lamps * 3; materials.inside.emissiveIntensity = 0.12 + S.lamps * 0.6;
    },
    build: (track) => buildCircuit(track, materials, fine),
  };
}

function buildCircuit(track, materials, fine) {
  const group = new THREE.Group(), L = track.length * M, pts = track.points.map((p) => ({ x: p.x * M, z: -p.y * M, h: p.h, s: p.s * M, piece: p.piece }));
  const n = pts.length, step = L / (n - 1), curve = (i) => isCurve(track.codes[pts[i].piece]);
  const at = (p, l) => [p.x + Math.cos(p.h) * l, p.z + Math.sin(p.h) * l], near = pts.filter((_, i) => i % 3 === 0);
  const clear = (x, z) => { let d = 1e9; for (const p of near) { const a = p.x - x, b = p.z - z, q = a * a + b * b; if (q < d) d = q; } return Math.sqrt(d); };
  // The sample at s metres (the track is a ring).
  const sampleAt = (s) => pts[clamp(Math.round((((s % L) + L) % L) / step), 0, n - 1)];

  // Per sample: bend (1/m, right positive), racing line, how much of a curve this is (smooth -1..1), load on the tyres.
  const bend = pts.map((p, i) => { const q = pts[(i + 1) % (n - 1)], d = q.h - p.h; return Math.atan2(Math.sin(d), Math.cos(d)) / step; });
  const soft = (v, metres) => { const r = Math.max(1, Math.round(metres / step)), out = new Array(n); for (let i = 0; i < n; i++) { let sum = 0, w = 0; for (let k = -r; k <= r; k++) { const g = 1 - Math.abs(k) / (r + 1); sum += v[(i + k + 4 * (n - 1)) % (n - 1)] * g; w += g; } out[i] = sum / w; } return out; };
  const b1 = soft(bend, 9), b2 = soft(bend, 34), turn = soft(bend.map((b) => clamp(b * 60, -1, 1)), 5), ahead = Math.round(16 / step), load = soft(pts.map((_, i) => (curve(i) ? 0.85 : 0) + (curve((i + ahead) % (n - 1)) && !curve(i) ? 1 : 0)), 7);
  // Turned right over the lap = driven clockwise = the left side is the outside.
  const outer = pts[n - 1].h - pts[0].h >= 0 ? -1 : 1, tone = (side) => (side === outer ? 'Out' : 'In');
  pts.forEach((p, i) => { p.i = i; p.bend = bend[i]; p.line = clamp((b1[i] - 0.75 * b2[i]) * 110, -3.6, 3.6); p.turn = turn[i]; p.load = clamp(load[i]); });
  // Nobody drives a zigzag: between a left and a right bend the line changes sides over some length.
  soft(pts.map((p) => p.line), 15).forEach((v, i) => { pts[i].line = v; });
  // Kerbs go on through the short gap between two curves.
  const wide = Math.round(2.6 / step), most = turn.map((_, i) => { let m = 0; for (let k = -wide; k <= wide; k++) m = Math.max(m, Math.abs(turn[(i + k + n - 1) % (n - 1)])); return m; }); soft(most, 3).forEach((v, i) => { pts[i].kerb = v; });

  const taken = [], parts = new Parts(materials), startS = track.starts[Math.max(0, track.codes.indexOf(START))] * M + 10;
  const xs = pts.map((p) => p.x), zs = pts.map((p) => p.z), pad = 34, bounds = { x0: Math.min(...xs) - pad, x1: Math.max(...xs) + pad, z0: Math.min(...zs) - pad, z1: Math.max(...zs) + pad }, centre = { x: (bounds.x0 + bounds.x1) / 2, z: (bounds.z0 + bounds.z1) / 2 };
  const all = { pts, n, L, clear, at, sampleAt, tone, startS, taken, bounds, centre, fine };
  all.sites = planSites(all); const rails = all.rails = planRails(pts, clear, at, all.sites.blocked);
  // How far a place lies behind the nearest barrier. Without a barrier (inside a hairpin): behind where it would be.
  const behind = all.behind = (x, z) => { let best = 1e9, q = null; for (const p of pts) { const a = p.x - x, b = p.z - z, d = a * a + b * b; if (d < best) { best = d; q = p; } } const side = (x - q.x) * Math.cos(q.h) + (z - q.z) * Math.sin(q.h) < 0 ? 0 : 1; return Math.sqrt(best) - (rails[side][q.i] || 9.4); };
  buildBuildings(group, parts, materials, all); buildBarriers(group, parts, materials, all);
  all.land = createLand(clear, taken.filter((t) => t.building).map((t) => ({ x: t.x, z: t.z, r: t.r + 1 })), centre);
  buildRoad(group, materials, all); buildGround(group, materials, all); buildPlants(group, materials, all);
  parts.build(group, { cast: (name) => !['fence', 'pane', 'line', 'sign', 'inside', 'tube', 'screen'].includes(name), order: { fence: 3, pane: 2 } });
  // What stands still throws its shadow only once (world.js draws layer 1 into the big shadow map).
  group.traverse((o) => { if (o.castShadow) o.layers.enable(1); o.matrixAutoUpdate = false; });
  return { group, pts, length: L, rails, behind, at, taken, bounds, dispose() { group.traverse((o) => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); }); } };
}
