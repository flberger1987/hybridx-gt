// Trees, bushes and grass. A wood is made of pictures: single trees in front, groups behind, staggered in depth, so it
// is dense without costing much. Every picture turns to the viewer, is lit as if it were round, and throws a shadow.
import * as THREE from '../../vendor/three.min.js';
import { random, clamp, mix, instanced, haze, patch } from './kit.js';
import { woods } from './surface.js';

const CELL = 512, COLS = 4, ROWS = 3;
// Cells: 0..3 single trees, 4..7 groups of trees, 8..9 bushes, 10 undergrowth, 11 empty.
const image = (name) => new Promise((done, fail) => { const i = new Image(); i.onload = () => done(i); i.onerror = fail; i.src = `assets/tree/${name}.webp`; });

// A spruce, drawn branch by branch: whorls that hang down, dark inside, light tips.
function spruce(rnd) {
  const c = document.createElement('canvas'); c.width = c.height = CELL; const g = c.getContext('2d'), H = 498, x = CELL / 2, N = 54, lean = (rnd() - 0.5) * 10;
  g.fillStyle = '#2a211a'; g.beginPath(); g.moveTo(x - 6, 510); g.lineTo(x + 6, 510); g.lineTo(x + lean + 1, 16); g.lineTo(x + lean - 1, 16); g.fill(); g.lineCap = 'round';
  for (let i = 0; i <= N; i++) {
    const t = i / N, y = 498 - H * (0.03 + 0.95 * t), cx = x + lean * t, w = H * 0.215 * (1 - t) ** 0.82 * (0.72 + rnd() * 0.5) + 3, high = 4 + 11 * (1 - t);
    for (const side of [-1, 1, 0]) { const reach = side ? w : w * 0.75; for (let k = 0; k < reach / 1.5; k++) {
      const f = rnd(), px = side ? cx + side * f * w : cx + (rnd() - 0.5) * 1.5 * reach, py = y + (side ? f * f : 0.25) * w * 0.42 + (rnd() - 0.5) * 5, tip = side ? f : 0.35 + rnd() * 0.4, v = (0.38 + tip * 0.6) * (0.75 + rnd() * 0.45);
      g.strokeStyle = `rgb(${70 * v},${88 * v},${50 * v})`; g.lineWidth = 1.1 + rnd() * 1.5; g.beginPath(); g.moveTo(px, py); g.lineTo(px + side * 3 + (rnd() - 0.5) * 5, py + high * (0.4 + rnd() * 0.7)); g.stroke();
    } }
  }
  return c;
}
async function woodPicture() {
  const [oakImage, ashImage, bush] = await Promise.all(['oak_medium', 'ash_medium', 'bush_1'].map(image)), rnd = random(19);
  const c = document.createElement('canvas'); c.width = CELL * COLS; c.height = CELL * ROWS; const g = c.getContext('2d');
  const tmp = document.createElement('canvas'); tmp.width = tmp.height = CELL; const t = tmp.getContext('2d');
  // Puts one tree on a canvas, darkened and shifted towards olive. dim 0..1. x: middle, foot: ground line, size: height.
  const tree = (to, img, x, foot, size, dim, flip = false, wide = 1) => {
    t.globalCompositeOperation = 'source-over'; t.clearRect(0, 0, CELL, CELL); t.drawImage(img, 0, 0, CELL, CELL); t.globalCompositeOperation = 'source-atop'; t.fillStyle = `rgba(17,22,13,${dim})`; t.fillRect(0, 0, CELL, CELL);
    to.save(); to.translate(x, foot); to.scale(flip ? -wide : wide, 1); to.drawImage(tmp, -size / 2, -size, size, size); to.restore();
  };
  // Broad trees: the same picture several times, the back ones dark. That closes the gaps between the leaves.
  const dense = (img) => { const d = document.createElement('canvas'); d.width = d.height = CELL; const q = d.getContext('2d'); tree(q, img, 262, 508, 470, 0.66, true, 0.94); tree(q, img, 246, 508, 490, 0.5, false, 0.86); tree(q, img, 254, 500, 440, 0.34, true, 0.98); tree(q, img, 250, 508, 470, 0.18, true, 0.9); tree(q, img, 256, 508, 500, 0); q.globalCompositeOperation = 'source-atop'; q.fillStyle = 'rgba(88,80,40,.22)'; q.fillRect(0, 0, CELL, CELL); return d; };
  const oak = dense(oakImage), ash = dense(ashImage), firs = [0, 1, 2].map(() => spruce(rnd)), half = (img) => (img === oak || img === ash ? 0.47 : 0.24);
  const cell = (i, draw) => { g.save(); g.beginPath(); g.rect(i % COLS * CELL + 2, Math.floor(i / COLS) * CELL + 2, CELL - 4, CELL - 4); g.clip(); g.translate(i % COLS * CELL, Math.floor(i / COLS) * CELL); draw(); g.restore(); };
  [oak, ash, firs[0], firs[1]].forEach((img, i) => cell(i, () => g.drawImage(img, 0, 0)));
  // Groups: tall ones behind, lower ones in front, all of them whole, dark towards the ground.
  const mixes = [[oak, ash, firs[2], oak], firs, [ash, firs[0], oak, firs[1], firs[2]], [firs[1], firs[0], firs[2], ash]];
  mixes.forEach((kinds, i) => cell(4 + i, () => {
    for (let row = 0; row < 4; row++) for (let k = 0; k < 8; k++) { const img = kinds[Math.floor(rnd() * kinds.length)], size = mix(498, 270, row / 3) * (0.78 + rnd() * 0.22), edge = half(img) * size + 5; tree(g, img, clamp((k + 0.5 + (rnd() - 0.5) * 0.9) * CELL / 8, edge, CELL - edge), 510, size, mix(0.6, 0.12, row / 3), rnd() < 0.5); }
    for (let k = 0; k < 7; k++) tree(g, bush, 74 + k * 61, 516, 110 + rnd() * 60, 0.55, rnd() < 0.5, 1.15);
    g.globalCompositeOperation = 'source-atop'; const l = g.createLinearGradient(0, 0, 0, CELL); l.addColorStop(0.45, 'rgba(12,15,9,0)'); l.addColorStop(1, 'rgba(12,15,9,.62)'); g.fillStyle = l; g.fillRect(0, 0, CELL, CELL); g.globalCompositeOperation = 'source-over';
  }));
  for (const i of [8, 9]) cell(i, () => { for (let k = 0; k < 7; k++) { const size = 260 + rnd() * 190; tree(g, bush, 150 + rnd() * 210, 515, size, 0.62 - k * 0.07, rnd() < 0.5, 1.1); } });
  cell(10, () => { for (let k = 0; k < 14; k++) tree(g, bush, 80 + (k % 7) * 58 + rnd() * 16, 520, 140 + rnd() * 100, k < 7 ? 0.66 : 0.42, rnd() < 0.5, 1.2); });
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.premultiplyAlpha = true; map.anisotropy = 4; return map;
}
// A strip of unmown grass, denser and higher in some places. Repeats sideways.
function grassPicture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const g = c.getContext('2d'), rnd = random(8), w = c.width; g.lineCap = 'round';
  for (let k = 0; k < 900; k++) { const x = rnd() * w, thick = 0.62 + 0.38 * Math.sin(x / w * Math.PI * 6 + 1) * Math.sin(x / w * Math.PI * 4), high = (30 + rnd() * 92) * thick, bend = (rnd() - 0.5) * 40, v = 0.45 + rnd() * 0.55, l = g.createLinearGradient(0, 128, 0, 128 - high); l.addColorStop(0, `rgb(${34 * v},${40 * v},${20 * v})`); l.addColorStop(1, rnd() < 0.2 ? `rgb(${158 * v},${142 * v},${88 * v})` : `rgb(${98 * v},${114 * v},${52 * v})`); g.strokeStyle = l; g.lineWidth = 1.3 + rnd() * 1.8;
    for (const o of [-w, 0, w]) if (x + o > -40 && x + o < w + 40) { g.beginPath(); g.moveTo(x + o, 129); g.quadraticCurveTo(x + o, 128 - high * 0.6, x + o + bend, 128 - high); g.stroke(); } }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.premultiplyAlpha = true; map.anisotropy = 4; map.wrapS = THREE.RepeatWrapping; return map;
}

const turned = (eye) => `
  vec4 foot = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); vec2 size = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz)), to = normalize(${eye});
  vec3 wp = foot.xyz + vec3(to.y, 0.0, -to.x) * position.x * size.x * sign(instanceMatrix[2][2]) + vec3(0.0, position.y * size.y, 0.0);`;
const CELL_UV = ['#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = (uv + vec2(mod(kind, ${COLS}.0), ${ROWS - 1}.0 - floor(kind / ${COLS}.0))) / vec2(${COLS}.0, ${ROWS}.0);`];
// Smaller mip levels lose alpha, so far trees would get thin: raise it with the level.
const ALPHA = 'float lod = max(0.0, 0.5 * log2(max(dot(dFdx(vMapUv) * 2048.0, dFdx(vMapUv) * 2048.0), dot(dFdy(vMapUv) * 1536.0, dFdy(vMapUv) * 1536.0)))); diffuseColor.a *= 1.0 + lod * 0.28;';
const alive = { sunLight: { value: new THREE.Color() }, skyLight: { value: new THREE.Color() } };
export function setPlantLight(sunColour, sun, air) { alive.sunLight.value.set(sunColour).multiplyScalar(sun / Math.PI); alive.skyLight.value.setRGB(...air).multiplyScalar(0.82); }

export async function plantMaterials() {
  const map = await woodPicture(), side = THREE.DoubleSide;
  const tree = patch(new THREE.MeshBasicMaterial({ map, alphaTest: 0.42, alphaToCoverage: true, side }), {
    key: 'tree', uniforms: { ...alive, sunTo: { value: haze.sun } },
    vertex: [['#include <common>', '#include <common>\nattribute float kind; attribute float dim; varying float vDim; varying vec3 vRight, vTo, vTint; varying vec2 vPart;'], CELL_UV,
      ['#include <project_vertex>', `${turned('cameraPosition.xz - foot.xz')} vDim = dim; vRight = vec3(to.y, 0.0, -to.x) * sign(instanceMatrix[2][2]); vTo = vec3(to.x, 0.0, to.y); vPart = uv; if (kind > 3.5 && kind < 7.5) vPart.x = 0.5 + (uv.x - 0.5) * 0.45; float hue = fract(sin(dot(foot.xz, vec2(12.9898, 78.233))) * 4375.85); vTint = mix(vec3(0.8, 0.92, 0.86), vec3(1.18, 1.06, 0.8), hue); vec4 mvPosition = viewMatrix * vec4(wp, 1.0); gl_Position = projectionMatrix * mvPosition;`]],
    fragment: [['#include <common>', '#include <common>\nvarying float vDim; varying vec3 vRight, vTo, vTint; varying vec2 vPart; uniform vec3 sunLight, skyLight, sunTo;'],
      ['#include <map_fragment>', `vec4 leaf = texture2D(map, vMapUv); diffuseColor.rgb = leaf.rgb / max(leaf.a, 0.02); diffuseColor.a = leaf.a; ${ALPHA}
        // As if the crown were round: bright towards the sun, dark away from it, light shining through against the sun.
        vec3 n = normalize(vRight * (vPart.x - 0.5) * 1.9 + vec3(0.0, (vPart.y - 0.42) * 1.5, 0.0) + vTo * 0.62); float d = dot(n, sunTo), through = pow(max(dot(-vTo, sunTo), 0.0), 3.0);
        float open = smoothstep(0.0, 0.75, vPart.y); vec3 light = sunLight * (max(d * 0.8 + 0.2, 0.0) * (0.3 + 0.7 * open) + through * 0.3 * open) * vDim + skyLight * (0.28 + 0.5 * open);
        diffuseColor.rgb = pow(diffuseColor.rgb, vec3(0.94)) * vTint * light * 1.2;`]],
  });
  // Seen from the sun, for the shadow map.
  const shadow = patch(new THREE.MeshDepthMaterial({ map, alphaTest: 0.42, side }), { key: 'treeShadow', uniforms: { sunTo: { value: haze.sun } }, vertex: [['#include <common>', '#include <common>\nattribute float kind; uniform vec3 sunTo;'], CELL_UV, ['#include <project_vertex>', `${turned('sunTo.xz')} gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);`]] });
  const grass = patch(new THREE.MeshStandardMaterial({ map: grassPicture(), alphaTest: 0.4, side, roughness: 1 }), {
    key: 'blades', vertex: [['#include <uv_vertex>', '#include <uv_vertex>\nvMapUv.x = uv.x * 0.4 + fract(instanceMatrix[3].x * 7.31);'], ['#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);']],
    fragment: [['#include <map_fragment>', 'vec4 leaf = texture2D(map, vMapUv); diffuseColor.rgb *= leaf.rgb / max(leaf.a, 0.02); diffuseColor.a = leaf.a;'], ['#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);']],
  });
  return { tree, treeShadow: shadow, grass };
}

export function buildPlants(group, materials, { pts, n, rails, clear, at, land, taken, bounds, centre, fine }) {
  const rnd = random(n * 13 + 1), trees = [], free = (x, z, gap) => taken.every((t) => Math.hypot(t.x - x, t.z - z) > t.r + gap);
  const put = (x, z, y, kind, size, wide = 1, dim = 1) => trees.push([x, y, z, kind, size, wide, dim, rnd() < 0.5 ? -1 : 1]);
  const reach = Math.max(bounds.x1 - bounds.x0, bounds.z1 - bounds.z0) / 2 + 118, grid = fine ? 7.4 : 11;
  for (let gz = -reach; gz < reach; gz += grid) for (let gx = -reach; gx < reach; gx += grid) {
    const x = centre.x + gx + (rnd() - 0.5) * grid, z = centre.z + gz + (rnd() - 0.5) * grid, d = clear(x, z); if (d < 27 || d > 150) continue;
    const w = woods(x, z, d), thin = rnd(); if (!free(x, z, 4)) continue;
    // The edge of a wood is lower and mixed, behind it stand the groups. Deep inside only every second place.
    if (w > 0.6) { if (d > 92 && thin > 0.55) continue; const y = land(x, z, d) - 0.3, deep = clamp((d - 48) / 40), conifers = Math.sin(x * 0.016 + 2) + Math.sin(z * 0.021) > 0.35; put(x, z, y, conifers ? (thin < 0.6 ? 5 : 7) : (thin < 0.5 ? 4 : 6), mix(11.5, 16.5, deep) * (0.85 + rnd() * 0.3), 1.25, mix(1, 0.72, deep)); if (deep < 0.35 && rnd() < 0.5) put(x + (rnd() - 0.5) * 9, z + (rnd() - 0.5) * 9, y, Math.floor(rnd() * 4), 10 + rnd() * 6); }
    else if (w > 0.12) { const y = land(x, z, d) - 0.15; if (thin < 0.5) put(x, z, y, Math.floor(rnd() * 4), 8 + rnd() * 6); else if (thin < 0.85) put(x, z, y, 8 + Math.floor(rnd() * 3), 2.6 + rnd() * 2.6, 1.3); }
    else if (thin < 0.018) put(x, z, land(x, z, d) - 0.15, Math.floor(rnd() * 2), 10 + rnd() * 5);
    else if (thin < 0.05) put(x, z, land(x, z, d) - 0.15, 8 + Math.floor(rnd() * 2), 1.8 + rnd() * 1.8, 1.3);
  }
  // Drawn from the inside out would be cheaper, but the viewer moves; sorting by place keeps neighbours together.
  const plane = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), m = instanced(group, plane, materials.tree, trees, (o, [x, y, z, , size, wide, , flip]) => { o.position.set(x, y, z); o.scale.set(size * wide, size, flip); }, { receive: false });
  if (m) { m.customDepthMaterial = materials.treeShadow; m.frustumCulled = false; plane.setAttribute('kind', new THREE.InstancedBufferAttribute(Float32Array.from(trees, (t) => t[3]), 1)); plane.setAttribute('dim', new THREE.InstancedBufferAttribute(Float32Array.from(trees, (t) => t[6]), 1)); }

  // Grass that nobody mows: a strip at the foot of the barriers, in front where no gravel lies, and behind.
  const blades = [], step = fine ? 1 : 3, wave = (s, a) => 0.5 + 0.5 * Math.sin(s * 0.37 + a) * Math.sin(s * 0.11 + a * 2);
  for (let i = 0; i < n - 1; i += step) for (const side of [-1, 1]) {
    const p = pts[i], k = side < 0 ? 0 : 1, o = rails[k][i]; if (!o) continue;
    for (const [from, to, high, much] of p.wide[k] > 0.02 ? [[0.42, 1.1, 0.3, 0.8]] : [[-0.05, -0.16, 0.2, 1], [-0.16, -0.42, 0.13, 0.75], [0.42, 1, 0.3, 0.8]]) {
      if (rnd() > much) continue; const l = o + mix(from, to, rnd()), [x, z] = at(p, side * l); if (clear(x, z) < l - 0.05 || taken.some((t) => t.building && Math.hypot(t.x - x, t.z - z) < t.r - 1.2)) continue;
      blades.push([x, z, high * (0.35 + wave(p.s, side + from) * 0.9) * (0.75 + rnd() * 0.5), -p.h + Math.PI / 2 + (rnd() - 0.5) * 0.5]);
    }
  }
  const tint = new THREE.Color(), near = instanced(group, new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), materials.grass, blades, (o, [x, z, high, turn], i, q) => { o.position.set(x, -0.01, z); o.rotation.y = turn; o.scale.set(1.25, high, 1); const v = 0.7 + rnd() * 0.35; q.setColorAt(i, tint.setRGB(v * (0.86 + rnd() * 0.18), v, v * 0.8)); }, { cast: false }); if (near) near.name = 'blades';
}
