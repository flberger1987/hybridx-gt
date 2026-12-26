// Everything flat: asphalt with its traces, kerbs, run-off, gravel, lawn and the land around.
import * as THREE from '../../vendor/three.min.js';
import { ROAD, ROAD_Y, random, clamp, mix, smooth, photo, drawn, wear, worn, ribbon, runs, patch, Parts } from './kit.js';

export const KERB_W = 1.35, RUNOFF_W = 3.2, GRAVEL_W = 5.6;
const BLUE = '#2c5a7a', RED = '#93302a', WHITE = '#c6c3b9';

// ---- Asphalt ----
// lane: across (m), along (m), racing line (m), load (0..1: how hard the tyres work here).
const LANE = [['#include <common>', '#include <common>\nattribute vec4 lane; varying vec4 vLane;'], ['#include <uv_vertex>', '#include <uv_vertex>\nvLane = lane;']];
function roadMaterial(noise) {
  const m = new THREE.MeshStandardMaterial({ map: photo('asphalt_track_Diffuse', true), normalMap: photo('asphalt_track_nor_gl'), roughness: 0.9, metalness: 0, normalScale: new THREE.Vector2(1.1, 1.1) });
  return patch(m, { key: 'road', uniforms: { noise: { value: noise } }, vertex: LANE, fragment: [
    ['#include <common>', '#include <common>\nvarying vec4 vLane; uniform sampler2D noise; float rubber, paintW;'],
    ['#include <map_fragment>', `
      vec2 P = vLane.xy; float edge = ${ROAD.toFixed(2)} - abs(P.x);
      float g1 = texture2D(map, vMapUv).g / 0.0137, g2 = texture2D(map, vMapUv.yx * 0.37 + 0.3).g / 0.0137;
      vec4 broad = texture2D(noise, vec2(P.x * 0.019, P.y * 0.0061)), mid = texture2D(noise, P * vec2(0.11, 0.043)), fine = texture2D(noise, P * 0.83);
      float stone = mix(g1, g2, 0.35); vec3 c = vec3(0.079, 0.082, 0.085) * mix(1.0, stone, 0.95) * (0.74 + broad.r * 0.34 + mid.g * 0.18);
      // The paver laid it in strips, each day a new length: slightly different grey, sealed joints.
      float strip = floor((P.x + 2.1) / 4.2 + 0.5), len = floor(P.y / 41.0); c *= 0.965 + 0.07 * fract(sin(strip * 17.3 + len * 5.1) * 43.7);
      float wob = (mid.r - 0.5) * 0.07, aw = fwidth(P.x) + 0.008, as = fwidth(P.y) + 0.008;
      float joint = smoothstep(aw + 0.018, 0.012, abs(abs(P.x) - 2.1 + wob)) * smoothstep(0.3, 0.55, broad.g) + smoothstep(as + 0.02, 0.012, abs(mod(P.y + wob, 41.0) - 3.0)) * step(P.y, 1e5);
      float crack = smoothstep(0.86, 1.0, texture2D(noise, P * vec2(0.085, 0.052)).b) * smoothstep(0.62, 0.8, texture2D(noise, P * vec2(0.017, 0.011) + 0.4).g);
      // Rubber: a dark band on the racing line, two wheel tracks in it, long streaks, more where cars brake and turn.
      float off = P.x - vLane.z, load = vLane.w, streak = texture2D(noise, vec2(P.x * 0.55, P.y * 0.0035)).g, thin = texture2D(noise, vec2(P.x * 2.3, P.y * 0.008)).g;
      float band = exp(-pow(off / 2.5, 2.0)), tracks = exp(-pow((abs(off) - 0.86) / 0.36, 2.0));
      rubber = clamp((band * (0.42 + 0.34 * load) + tracks * (0.34 + 0.4 * load) * (0.5 + thin)) * (0.55 + streak * 0.85), 0.0, 0.92);
      c = mix(c, vec3(0.03, 0.0308, 0.0335), rubber);
      // Off the line it is dusty, and crumbs of rubber collect outside the line in the curves.
      float dust = smoothstep(3.6, 0.0, edge) * (0.3 + 0.7 * mid.r) * (1.0 - band); c = mix(c, vec3(0.13, 0.122, 0.108), dust * 0.25);
      float marble = smoothstep(2.3, 3.2, abs(off)) * smoothstep(5.6, 4.0, abs(off)) * load * smoothstep(0.45, 0.8, texture2D(noise, P * vec2(0.6, 0.17)).g); c *= 1.0 - 0.6 * marble * smoothstep(0.72, 0.9, texture2D(noise, P * 0.71).a);
      c *= 1.0 - 0.4 * clamp(joint * smoothstep(0.35, 0.7, mid.g) + crack * 0.9, 0.0, 1.0);
      // The white edge line, driven over and patched.
      paintW = smoothstep(aw, 0.0, abs(edge - 0.27) - 0.075) * (0.84 - 0.5 * smoothstep(0.45, 0.85, fine.g) - 0.25 * smoothstep(0.5, 0.9, mid.g)); c = mix(c, vec3(0.56, 0.55, 0.52) * (0.85 + 0.2 * g1), clamp(paintW, 0.0, 1.0));
      diffuseColor.rgb = c;`],
    ['#include <roughnessmap_fragment>', // Polished stones and rubber shine when the light comes in low.
      'float roughnessFactor = clamp(mix(0.84 - broad.r * 0.12 - (stone - 1.0) * 0.1, 0.56, rubber) - joint * 0.15 - paintW * 0.2, 0.35, 1.0);'],
    ['#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, nonPerturbedNormal, rubber * 0.5));'],
  ] });
}

// Traces on the asphalt, eight pictures in one texture: repair, old repair, sealed cracks, fine cracks, braking marks, a
// slide, a braking zone, stains. u across, v along the road.
function marksMaterial() {
  const rnd = random(23), W = 256, H = 512;
  const map = drawn(W * 4, H * 2, (g) => {
    const cell = (i, f) => { g.save(); g.beginPath(); g.rect(i % 4 * W, Math.floor(i / 4) * H, W, H); g.clip(); g.translate(i % 4 * W, Math.floor(i / 4) * H); f(); g.restore(); };
    const specks = (n, a, lo, hi) => { for (let k = 0; k < n; k++) { const v = lo + rnd() * (hi - lo) | 0; g.fillStyle = `rgba(${v},${v},${v},${a * rnd()})`; g.fillRect(16 + rnd() * (W - 32), 16 + rnd() * (H - 32), 1 + rnd() * 2, 1 + rnd() * 2); } };
    const wander = (x, y, step, n, turn) => { g.beginPath(); g.moveTo(x, y); let a = rnd() * 7; for (let k = 0; k < n; k++) { a += (rnd() - 0.5) * turn; x += Math.sin(a) * step * 0.6; y += step * (0.4 + rnd() * 0.6); x = clamp(x, 14, W - 14); g.lineTo(x, y); } g.stroke(); };
    cell(0, () => { g.fillStyle = 'rgba(40,40,41,.5)'; g.fillRect(16, 16, W - 32, H - 32); specks(5000, 0.4, 24, 95); g.strokeStyle = 'rgba(14,14,15,.6)'; g.lineWidth = 3.5; g.strokeRect(16, 16, W - 32, H - 32); });
    cell(1, () => { g.fillStyle = 'rgba(112,109,102,.4)'; g.fillRect(16, 16, W - 32, H - 32); specks(4000, 0.4, 60, 150); g.strokeStyle = 'rgba(20,20,20,.5)'; g.lineWidth = 3; g.strokeRect(16, 16, W - 32, H - 32); });
    cell(2, () => { g.lineJoin = 'round'; g.lineCap = 'round'; for (let k = 0; k < 4; k++) { g.strokeStyle = `rgba(13,13,14,${0.3 + rnd() * 0.3})`; g.lineWidth = 2 + rnd() * 2.2; wander(40 + k * 56, -10 + rnd() * 120, 11, 34 + rnd() * 18, 0.75); } });
    cell(3, () => { for (let k = 0; k < 16; k++) { g.strokeStyle = `rgba(14,13,12,${0.35 + rnd() * 0.4})`; g.lineWidth = 0.8 + rnd(); wander(rnd() * W, rnd() * H * 0.8, 9, 12 + rnd() * 20, 1.7); } });
    const smear = (x, w, a0, a1, from, to, bend = 0) => { for (let k = 0; k < 26; k++) { const o = (rnd() - 0.5) * w, f = from + rnd() * (to - from) * 0.25, t = to - rnd() * (to - from) * 0.12, a = a0 + rnd() * (a1 - a0), l = g.createLinearGradient(0, t, 0, f); l.addColorStop(0, 'rgba(10,10,11,0)'); l.addColorStop(0.3, `rgba(10,10,11,${a})`); l.addColorStop(0.6, `rgba(10,10,11,${a * 0.8})`); l.addColorStop(1, 'rgba(10,10,11,0)'); g.strokeStyle = l; g.lineWidth = 1.5 + rnd() * w * 0.16; g.beginPath(); g.moveTo(x + o, f); g.quadraticCurveTo(x + o + bend * 0.25, (f + t) / 2, x + o + bend, t); g.stroke(); } };
    cell(4, () => { smear(74, 26, 0.1, 0.4, H - 6, 6); smear(182, 26, 0.08, 0.34, H - 6, 6); });
    cell(5, () => { smear(60, 22, 0.1, 0.42, H - 6, 6, 60); smear(150, 26, 0.12, 0.45, H - 6, 6, 66); });
    cell(6, () => { for (let k = 0; k < 7; k++) smear(30 + rnd() * 196, 16 + rnd() * 12, 0.04, 0.2, H - 6 - rnd() * 120, 6 + rnd() * 140, (rnd() - 0.5) * 16); });
    cell(7, () => { for (let k = 0; k < 5; k++) { const x = 60 + rnd() * 136, y = 80 + rnd() * 350, r = 26 + rnd() * 34, l = g.createRadialGradient(x, y, 2, x, y, r); l.addColorStop(0, 'rgba(12,12,13,.5)'); l.addColorStop(0.6, 'rgba(14,14,15,.28)'); l.addColorStop(1, 'rgba(14,14,15,0)'); g.fillStyle = l; g.fillRect(x - r, y - r, 2 * r, 2 * r); } });
  }, { repeat: false });
  return new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.62, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
}

// Painted concrete kerb. u over the width, v along: four blocks of 1.2 m.
export const KERB_TILE = 4.8;
function kerbMaterial(colour, seed, noise) {
  const map = drawn(256, 1024, (g, w, h) => {
    const rnd = random(seed), b = h / 4; g.fillStyle = '#8f8c84'; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 4; k++) { g.fillStyle = k % 2 ? WHITE : colour; g.globalAlpha = 0.93; g.fillRect(0, k * b, w * 0.93, b); g.globalAlpha = 1; }
    // Paint is gone where tyres run over it, mostly on the road side, and along the edges of the blocks.
    const gone = (x, y) => 0.36 + 0.3 * (1 - x) ** 3 + 0.34 * Math.max(0, 1 - Math.abs((y * 4 + 0.5) % 1 - 0.5) * 14) + 0.5 * Math.max(0, x - 0.86) * 7;
    worn(g, w, h, noise, { colour: [128, 125, 117], amount: gone, shift: seed * 31, soft: 0.05 }); worn(g, w, h, noise, { colour: [74, 72, 68], amount: (x, y) => gone(x, y) - 0.1, shift: seed * 57, size: 1.7, strength: 0.6 });
    for (let k = 0; k < 70; k++) { const x = rnd() * w * 0.75, y = rnd() * h, len = 60 + rnd() * 330, l = g.createLinearGradient(0, y, 0, y + len); l.addColorStop(0, 'rgba(18,18,19,0)'); l.addColorStop(0.5, `rgba(18,18,19,${0.12 + rnd() * 0.36})`); l.addColorStop(1, 'rgba(18,18,19,0)'); g.fillStyle = l; g.fillRect(x, y, 3 + rnd() * 17, len); }
    wear(g, 0, 0, w, h, rnd, { specks: 2600, runs: 0, alpha: 0.2 });
    const l = g.createLinearGradient(0, 0, w, 0); l.addColorStop(0, 'rgba(26,25,24,.62)'); l.addColorStop(0.1, 'rgba(26,25,24,.18)'); l.addColorStop(0.7, 'rgba(60,50,36,0)'); l.addColorStop(1, 'rgba(66,54,38,.75)'); g.fillStyle = l; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(20,19,18,.75)'; for (let k = 0; k < 4; k++) g.fillRect(0, k * b - 1.5, w, 3);
  });
  // Ribs across, 20 cm apart: a small ramp and a sharp drop.
  const normalMap = drawn(4, 64, (g, w, h) => { for (let y = 0; y < h; y++) { const f = y / h, s = f < 0.8 ? 0.07 : -0.3; g.fillStyle = `rgb(128,${Math.round(128 + s * 127)},${Math.round(128 + Math.sqrt(1 - s * s) * 127)})`; g.fillRect(0, h - 1 - y, w, 1); } }, { srgb: false });
  normalMap.repeat.set(1, KERB_TILE / 0.2);
  return new THREE.MeshStandardMaterial({ map, normalMap, normalScale: new THREE.Vector2(0.7, 0.7), roughness: 0.72 });
}

export function surfaceMaterials(noise) {
  const paint = drawn(256, 256, (g, w, h) => { g.fillStyle = 'rgba(200,198,190,.9)'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'destination-out'; worn(g, w, h, noise, { colour: [0, 0, 0], amount: () => 0.5, size: 1.6 }); });
  const chequer = drawn(1024, 160, (g, w, h) => { const rnd = random(3), a = 32; for (let x = 0; x < w / a; x++) for (let y = 0; y < h / a; y++) { g.fillStyle = (x + y) % 2 ? 'rgba(26,26,28,.9)' : 'rgba(204,202,195,.92)'; g.fillRect(x * a, y * a, a, a); }
    for (let k = 0; k < 60; k++) { g.fillStyle = `rgba(24,24,25,${rnd() * 0.3})`; g.fillRect(w * (0.2 + rnd() * 0.6), 0, 2 + rnd() * 20, h); } worn(g, w, h, noise, { colour: [62, 61, 60], amount: () => 0.46, size: 1.3 }); }, { repeat: false });
  const flat = { transparent: true, depthWrite: false, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 };
  return {
    road: roadMaterial(noise), marks: marksMaterial(), kerbOut: kerbMaterial(BLUE, 7, noise), kerbIn: kerbMaterial(RED, 8, noise),
    paint: new THREE.MeshStandardMaterial({ map: paint, ...flat }), chequer: new THREE.MeshStandardMaterial({ map: chequer, ...flat }), ground: groundMaterial(noise),
  };
}

// ---- Land ----
// One mesh for lawn, gravel, run-off and hills. A picture of distances around the track tells the shader what lies where:
// r = to the edge of the road, g = into the run-off, b = into the gravel, a = to the barrier (all in metres).
const field = { value: null }, area = { value: new THREE.Vector4(0, 0, 1, 1) };
function groundMaterial(noise) {
  const m = new THREE.MeshStandardMaterial({ map: photo('grass_Diffuse', true), normalMap: photo('gravel_floor_nor_gl'), roughness: 1 });
  return patch(m, { key: 'ground', uniforms: { noise: { value: noise }, field, area, gravelMap: { value: photo('gravel_floor_Diffuse', true) }, tarMap: { value: photo('asphalt_track_Diffuse', true) } },
    vertex: [['#include <common>', '#include <common>\nattribute float wood; varying float vWood; varying vec3 vAt;'], ['#include <uv_vertex>', '#include <uv_vertex>\nvWood = wood; vAt = position;']],
    fragment: [
      ['#include <common>', '#include <common>\nvarying float vWood; varying vec3 vAt; uniform sampler2D noise, field, gravelMap, tarMap; uniform vec4 area; float gravel, tar;'],
      ['#include <map_fragment>', `
        vec2 P = vAt.xz; vec4 F = texture2D(field, (P - area.xy) * area.zw);
        vec4 n1 = texture2D(noise, P * 0.0093), n2 = texture2D(noise, P * 0.047), n3 = texture2D(noise, P * 0.31);
        float rough = (n2.g - 0.5) + (n3.g - 0.5) * 0.7;
        // Lawn: two scales of the photo, mown in lanes that follow the track, drier and thinner in places.
        vec3 grass = mix(texture2D(map, P * 0.36).rgb, texture2D(map, P.yx * 0.113 + 0.4).rgb, 0.42) * vec3(0.92, 1.12, 0.74);
        float mow = smoothstep(-0.22, 0.22, sin(F.r * 2.35 + (n2.r - 0.5) * 0.7)) * smoothstep(24.0, 14.0, F.r);
        grass *= (0.66 + n1.r * 0.42 + n2.g * 0.28) * mix(0.93, 1.09, mow);
        float dry = smoothstep(0.5, 0.86, n1.g * 0.55 + n2.r * 0.5); grass = mix(grass, vec3(0.135, 0.118, 0.056) * (0.6 + n3.g * 0.8), dry * 0.45);
        // Long grass at the foot of the barrier and worn earth beside the road.
        float foot = exp(-abs(F.a) * 2.2); grass *= mix(vec3(1.0), vec3(0.62, 0.66, 0.55), foot * 0.8);
        vec3 earth = vec3(0.13, 0.1, 0.068) * (0.6 + n3.g * 0.75);
        float bare = smoothstep(0.75, 0.05, F.r + rough * 0.9) + smoothstep(0.75, 0.95, n2.g * 0.6 + n1.g * 0.5) * 0.35; grass = mix(grass, earth, clamp(bare, 0.0, 1.0) * 0.8);
        // Woods: dark floor near by, the look of tree tops on the far hills.
        float crowns = texture2D(noise, P * 0.021).g * 0.45 + texture2D(noise, P * 0.083).g * 0.55; vec3 tops = mix(vec3(0.008, 0.014, 0.008), vec3(0.04, 0.052, 0.022), smoothstep(0.3, 0.75, crowns)) * (0.75 + n1.r * 0.5); grass = mix(grass, tops, vWood);
        vec3 stones = mix(texture2D(gravelMap, P * 0.41).rgb, texture2D(gravelMap, P.yx * 0.17).rgb, 0.35); stones = mix(vec3(dot(stones, vec3(0.33))), stones, 0.55) * vec3(0.76, 0.8, 0.83) * (0.7 + n2.g * 0.45) * (0.92 + 0.1 * sin(F.r * 9.0 + n2.r * 5.0));
        gravel = smoothstep(-0.32, 0.32, F.b + rough * 0.9);
        vec3 deck = vec3(0.1, 0.099, 0.097) * (texture2D(tarMap, P * 0.31).g / 0.0137 * 0.6 + 0.4) * (0.72 + n1.g * 0.3 + n2.r * 0.24); deck = mix(deck, vec3(0.16, 0.14, 0.11), smoothstep(0.5, -0.1, F.g) * 0.5);
        tar = smoothstep(-0.04, 0.05, F.g + (n3.g - 0.5) * 0.1);
        vec3 c = mix(mix(grass, stones, gravel), deck, tar);
        // Little light reaches the ground right at the barrier.
        c *= 1.0 - 0.5 * exp(-abs(F.a) * 4.5); diffuseColor.rgb = c;`],
      ['#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.96, 0.88, tar);'],
      ['#include <normal_fragment_maps>', `
        vec3 bump = texture2D(normalMap, vAt.xz * 0.41).xyz * 2.0 - 1.0; bump.xy *= mix(0.55, 1.0, gravel) * (1.0 - tar * 0.75) * (1.0 - vWood);
        normal = normalize((viewMatrix * vec4(normalize(inverseTransformDirection(normal, viewMatrix) + vec3(bump.x, 0.0, -bump.y) * 0.8), 0.0)).xyz);`],
    ] });
}

// Distances around the track on a grid of half a metre.
function buildField(pts, rails, bounds) {
  const cell = Math.max(0.5, Math.max(bounds.x1 - bounds.x0, bounds.z1 - bounds.z0) / 900), w = Math.ceil((bounds.x1 - bounds.x0) / cell), h = Math.ceil((bounds.z1 - bounds.z0) / cell), R = 27, r = Math.ceil(R / cell);
  const best = new Float32Array(w * h).fill(R * R), who = new Int32Array(w * h).fill(-1);
  pts.forEach((p, i) => {
    const cx = Math.round((p.x - bounds.x0) / cell - 0.5), cz = Math.round((p.z - bounds.z0) / cell - 0.5);
    for (let z = Math.max(0, cz - r); z <= Math.min(h - 1, cz + r); z++) { const dz = bounds.z0 + (z + 0.5) * cell - p.z, row = z * w;
      for (let x = Math.max(0, cx - r); x <= Math.min(w - 1, cx + r); x++) { const dx = bounds.x0 + (x + 0.5) * cell - p.x, d = dx * dx + dz * dz; if (d < best[row + x]) { best[row + x] = d; who[row + x] = i; } } }
  });
  const data = new Uint16Array(w * h * 4), H = THREE.DataUtils.toHalfFloat;
  for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
    const k = z * w + x, i = who[k]; let e = R, run = -9, gravel = -9, wall = 9;
    if (i >= 0) {
      const p = pts[i], d = Math.sqrt(best[k]), side = (bounds.x0 + (x + 0.5) * cell - p.x) * Math.cos(p.h) + (bounds.z0 + (z + 0.5) * cell - p.z) * Math.sin(p.h) >= 0 ? 1 : -1, wide = p.wide[side < 0 ? 0 : 1], o = rails[side < 0 ? 0 : 1][i];
      e = d - ROAD; if (wide > 0) { run = 0.35 + (KERB_W + RUNOFF_W) * wide - e; gravel = 0.35 + (KERB_W + RUNOFF_W + GRAVEL_W) * wide - e; } wall = o ? d - o : 9;
    }
    data[k * 4] = H(e); data[k * 4 + 1] = H(run); data[k * 4 + 2] = H(gravel); data[k * 4 + 3] = H(wall);
  }
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  field.value?.dispose(); field.value = t; area.value.set(bounds.x0, bounds.z0, 1 / (w * cell), 1 / (h * cell));
}

const hash = (x, z) => { const v = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return v - Math.floor(v); };
function bumps(x, z) { const i = Math.floor(x), k = Math.floor(z), a = smooth(0, 1, x - i), b = smooth(0, 1, z - k); return mix(mix(hash(i, k), hash(i + 1, k), a), mix(hash(i, k + 1), hash(i + 1, k + 1), a), b); }
export const rolling = (x, z) => bumps(x, z) * 0.6 + bumps(x * 2.3 + 7, z * 2.3) * 0.28 + bumps(x * 5.1, z * 5.1 + 3) * 0.12;

// Height of the land: flat at the track and at buildings, spectator banks behind the barriers, hills far out.
// clear(x, z): distance to the centre line. sites: [{ x, z, r }] kept flat.
export function createLand(clear, sites, centre) {
  return (x, z, d = clear(x, z)) => {
    if (d < 19) return 0;
    let flat = 1; for (const s of sites) flat = Math.min(flat, smooth(s.r, s.r + 13, Math.hypot(x - s.x, z - s.z)));
    const far = Math.hypot(x - centre.x, z - centre.z);
    return flat * smooth(19, 48, d) * (0.7 + 4.4 * rolling(x / 46, z / 46)) + smooth(190, 1100, far) * (24 + 150 * rolling(x / 420 + 3, z / 420)) * smooth(0.25, 0.6, rolling(x / 610, z / 610 + 5) + 0.15);
  };
}
// How much wood grows here, 0..1.
export const woods = (x, z, d) => smooth(-0.1, 0.16, rolling(x / 58 + 11, z / 58) - 0.5 + (d - 47) / 46) * smooth(30, 38, d);

export function buildGround(group, materials, { pts, rails, clear, land, bounds, centre, fine }) {
  buildField(pts, rails, bounds);
  const N = fine ? 168 : 84, half = Math.max(bounds.x1 - bounds.x0, bounds.z1 - bounds.z0) / 2 + 60, E = 2100, line = Float32Array.from({ length: N + 1 }, (_, i) => { const t = i / N * 2 - 1, a = Math.abs(t); return Math.sign(t) * (a < 0.72 ? a / 0.72 * half : half + ((a - 0.72) / 0.28) ** 2.6 * (E - half)); });
  const pos = new Float32Array((N + 1) ** 2 * 3), wood = new Float32Array((N + 1) ** 2), idx = [];
  for (let k = 0, v = 0; k <= N; k++) for (let i = 0; i <= N; i++, v++) {
    const x = centre.x + line[i], z = centre.z + line[k], out = Math.max(Math.abs(line[i]), Math.abs(line[k])) > half, d = out ? 200 : clear(x, z);
    pos[v * 3] = x; pos[v * 3 + 1] = land(x, z, d); pos[v * 3 + 2] = z; wood[v] = woods(x, z, d);
    if (i < N && k < N) { const a = v, b = v + 1, c = v + N + 1; idx.push(a, c, b, b, c, c + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('wood', new THREE.BufferAttribute(wood, 1)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((N + 1) ** 2 * 2), 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, materials.ground); m.receiveShadow = true; m.frustumCulled = false; group.add(m);
}

// ---- Road, kerbs, marks ----
export function buildRoad(group, materials, { pts, sampleAt, tone, startS, L, fine }) {
  const add = (g, name, order = 0) => { const m = new THREE.Mesh(g, materials[name]); m.receiveShadow = true; m.renderOrder = order; group.add(m); return m; }, rnd = random(pts.length + 11), parts = new Parts(materials);
  const e = ROAD + 0.12; add(ribbon(pts, () => [[-e - 0.1, 0], [-e, ROAD_Y], [0, ROAD_Y], [e, ROAD_Y], [e + 0.1, 0]], { uScale: 1 / 3, vScale: 1 / 3, extra: (p) => [p.line, p.load] }), 'road');
  // Kerbs on both sides of a curve: a ramp up to 7 cm, flat, a soft step down behind. The ends run out.
  for (const side of [-1, 1]) for (const run of runs(pts, (p) => p.kerb > 0.04)) {
    const k = (p) => smooth(0, 1, (p.kerb - 0.04) * 2.4), out = (p) => mix(0.35, 1, k(p));
    const g = ribbon(run, (p) => { const a = k(p), w = KERB_W * out(p), list = [[ROAD - 0.03, ROAD_Y + 0.002], [ROAD + 0.1, ROAD_Y + 0.008], [ROAD + w * 0.45, ROAD_Y + 0.05 * a], [ROAD + w * 0.72, ROAD_Y + 0.072 * a], [ROAD + w * 0.9, ROAD_Y + 0.066 * a], [ROAD + w, -0.01]]; return side < 0 ? list.map(([l, y]) => [-l, y]).reverse() : list; }, { vScale: 1 / KERB_TILE });
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) { const j = i % 6; uv.setX(i, [0, 0.09, 0.45, 0.72, 0.9, 1][side < 0 ? 5 - j : j]); }
    parts.add(`kerb${tone(side)}`, g);
  }
  // Traces. kind: picture in the atlas. l: sideways place, w: width, from, len: along the road.
  const mark = (kind, from, len, l, w) => {
    const run = []; for (let s = from; s <= from + len + 0.01; s += Math.min(1.5, len / 3)) run.push({ ...sampleAt(s), at: (s - from) / len }); if (run.length < 2) return;
    const lat = (p) => (typeof l === 'function' ? l(p) : l), g = ribbon(run, (p) => [[clamp(lat(p) - w / 2, -ROAD + 0.4, ROAD - 0.4), ROAD_Y + 0.004], [clamp(lat(p) + w / 2, -ROAD + 0.4, ROAD - 0.4), ROAD_Y + 0.004]], { along: (p) => p.at });
    const uv = g.attributes.uv, cx = kind % 4 / 4, cy = 0.5 - Math.floor(kind / 4) * 0.5; for (let i = 0; i < uv.count; i++) uv.setXY(i, cx + (i % 2 ? 0.248 : 0.002), cy + 0.004 + uv.getY(i) * 0.492); parts.add('marks', g);
  };
  for (let s = 9; s < L - 14; s += 24 + rnd() * 30) mark(rnd() < 0.6 ? 0 : 1, s, 2.5 + rnd() * 7, (rnd() - 0.5) * 9, 1.1 + rnd() * 2);
  for (let s = 4; s < L - 14; s += 19 + rnd() * 26) mark(rnd() < 0.4 ? 2 : 3, s, 5 + rnd() * 8, (rnd() - 0.5) * 9.5, 1.6 + rnd() * 1.6);
  for (let i = 1; i < pts.length - 1; i++) if (Math.abs(pts[i].turn) > 0.5 && Math.abs(pts[i - 1].turn) <= 0.5) {
    const s = pts[i].s; for (let k = 0; k < 3; k++) mark(6, s - 26 + k * 8 + rnd() * 4, 15, (p) => p.line + (rnd() - 0.5) * 0.02, 3.4);
    for (let k = 0; k < 4; k++) mark(4, s - 24 + rnd() * 14, 8 + rnd() * 12, ((o) => (p) => p.line + o)((rnd() - 0.5) * 4), 2.3);
    for (let k = 0; k < 2; k++) mark(5, s + 4 + rnd() * 12, 9 + rnd() * 6, ((o) => (p) => p.line + o)((rnd() - 0.5) * 3), 2.6);
  }
  for (let k = 0; k < 4; k++) { const x = k % 2 ? 2.6 : -2.6; mark(4, startS - 5 - k * 6, 9, x, 2.1); mark(7, startS - 7 - k * 6, 4, x, 1.7); }
  // Start: a worn chequered strip and the grid boxes.
  const across = (s) => { const p = sampleAt(s); return new THREE.Matrix4().makeRotationY(-p.h).setPosition(p.x, 0, p.z); }, flat = (name, frame, x, z, w, d, uvs = 1) => { const g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), uv = g.attributes.uv; if (uvs !== 1) for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 2 + x, uv.getY(i) * d / 2); parts.add(name, g, new THREE.Matrix4().makeTranslation(x, ROAD_Y + 0.006, z).premultiply(frame)); };
  flat('chequer', across(startS), 0, 0, ROAD * 2 - 0.7, 1.7);
  for (let k = 0; k < 8 && Math.abs(sampleAt(startS - 6 - k * 6).turn) < 0.12; k++) { const f = across(startS - 5 - k * 6), x = k % 2 ? 2.7 : -2.7; flat('paint', f, x, 0, 2.5, 0.13, 0); flat('paint', f, x - 1.19, 0.5, 0.13, 1, 0); flat('paint', f, x + 1.19, 0.5, 0.13, 1, 0); }
  parts.build(group, { cast: () => false, order: { marks: 1, paint: 2, chequer: 2 } });
}
