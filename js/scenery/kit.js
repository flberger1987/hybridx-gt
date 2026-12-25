// Tools the circuit is built with: sizes, textures drawn on a canvas, geometry that follows the track, haze.
// Units: metres in the size of the real car. The cars are 1:50 models, so 1 cm of track is 0.5 m here.
// Axes: x right, y up, -z ahead at heading 0.
import * as THREE from '../../vendor/three.min.js';
import { WIDTH_CM } from '../track.js';

export const M = 0.5;
export const ROAD = (WIDTH_CM / 2) * M;      // half the road width
export const ROAD_Y = 0.06;

// Always the same "random" scenery for the same track.
export function random(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; }; }
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const mix = (a, b, f) => a + (b - a) * f;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---- Textures ----
const loader = new THREE.TextureLoader();
export function photo(name, srgb = false) {
  const t = loader.load(`assets/tex/${name}.webp`); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; return t;
}
export function canvasOf(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d', { willReadFrequently: false }), w, h); return c; }
export function drawn(w, h, draw, { repeat = true, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(canvasOf(w, h, draw)); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
export function word(g, text, x, y, px, colour, spacing = 2, weight = 800) {
  g.font = `${weight} ${px}px "Saira Condensed", "Arial Narrow", sans-serif`; g.fillStyle = colour; g.textAlign = 'center'; g.textBaseline = 'middle';
  if ('letterSpacing' in g) g.letterSpacing = `${spacing}px`; g.fillText(text, x, y);
}
// Dirt specks, scratches and runs of water on a painted face.
export function wear(g, x, y, w, h, rnd, { specks = 300, runs = 14, dark = '24,21,18', alpha = 0.16 } = {}) {
  for (let i = 0; i < specks; i++) { g.fillStyle = `rgba(${dark},${rnd() * alpha})`; const s = 0.6 + rnd() ** 3 * 5; g.fillRect(x + rnd() * w, y + rnd() * h, s, s * (0.5 + rnd())); }
  for (let i = 0; i < runs; i++) {
    const a = x + rnd() * w, len = h * (0.2 + rnd() * 0.7), l = g.createLinearGradient(0, y, 0, y + len); l.addColorStop(0, `rgba(${dark},${0.05 + rnd() * alpha})`); l.addColorStop(1, `rgba(${dark},0)`);
    g.fillStyle = l; g.fillRect(a, y, 1 + rnd() * 5, len);
  }
}

// Noise that repeats, four kinds in one picture: r broad clouds, g finer clouds, b cracks (ridges), a grain.
// It breaks up every large surface, so nothing looks like wallpaper.
export function createNoise() {
  const N = 256, rnd = random(41), data = new Uint8Array(N * N * 4), ease = (t) => t * t * (3 - 2 * t);
  const layer = (cells) => { const v = Float32Array.from({ length: cells * cells }, rnd), out = new Float32Array(N * N);
    for (let y = 0; y < N; y++) { const fy = y / N * cells, j = Math.floor(fy), b = ease(fy - j), r0 = j % cells * cells, r1 = (j + 1) % cells * cells;
      for (let x = 0; x < N; x++) { const fx = x / N * cells, i = Math.floor(fx), a = ease(fx - i), i1 = (i + 1) % cells; out[y * N + x] = (v[r0 + i] * (1 - a) + v[r0 + i1] * a) * (1 - b) + (v[r1 + i] * (1 - a) + v[r1 + i1] * a) * b; } }
    return out; };
  const L = [4, 8, 16, 32, 64].map(layer), K = [16, 32, 64, 128].map(layer), C = [6, 12, 24].map(layer);
  for (let i = 0; i < N * N; i++) {
    data[i * 4] = clamp((L[0][i] * 0.5 + L[1][i] * 0.25 + L[2][i] * 0.125 + L[3][i] * 0.07 + L[4][i] * 0.055 - 0.5) * 1.5 + 0.5) * 255;
    data[i * 4 + 1] = clamp((K[0][i] * 0.45 + K[1][i] * 0.27 + K[2][i] * 0.17 + K[3][i] * 0.11 - 0.5) * 1.5 + 0.5) * 255;
    data[i * 4 + 2] = clamp(1 - Math.abs(C[0][i] * 0.6 + C[1][i] * 0.28 + C[2][i] * 0.12 - 0.5) * 9) * 255;
    data[i * 4 + 3] = rnd() * 255;
  }
  const t = new THREE.DataTexture(data, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

// Worn paint: a layer of colour that lies where noise says so. Drawn at a fraction of the size and scaled up softly.
// amount(x, y): 0..1 over the picture, how much paint is gone there. size: how fine the spots are.
export function worn(g, w, h, noise, { colour, amount, size = 1, soft = 0.07, part = 2, shift = 0, strength = 0.9 }) {
  const W = Math.ceil(w / part), H = Math.ceil(h / part), d = noise.image.data, N = 256, at = (x, y, c) => { const i = Math.floor(x), k = Math.floor(y), a = x - i, b = y - k, q = (m, n) => d[(((n % N) + N) % N * N + ((m % N) + N) % N) * 4 + c]; return ((q(i, k) * (1 - a) + q(i + 1, k) * a) * (1 - b) + (q(i, k + 1) * (1 - a) + q(i + 1, k + 1) * a) * b) / 255; };
  const c = document.createElement('canvas'); c.width = W; c.height = H; const q = c.getContext('2d'), image = q.createImageData(W, H), o = image.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const X = x * part * size + shift, Y = y * part * size + shift * 1.7, n = at(X * 0.6, Y * 0.6, 1) * 0.55 + at(X * 2.1, Y * 2.1, 1) * 0.3 + at(X * 0.13, Y * 0.13, 0) * 0.15, k = clamp((n - (0.78 - 0.4 * amount(x / W, y / H))) / soft), i = (y * W + x) * 4;
    if (k > 0) { o[i] = colour[0]; o[i + 1] = colour[1]; o[i + 2] = colour[2]; o[i + 3] = k * strength * 255; }
  }
  q.putImageData(image, 0, 0); g.drawImage(c, 0, 0, w, h);
}

// ---- Haze ----
// Distance turns everything into the colour of the air: brighter towards the sun, thinner higher up. The sky (sky.js)
// uses the same colour at the horizon, so land and sky meet without an edge. These objects are shared by every
// material: three.js copies plain objects by reference.
export const haze = { colour: { r: 0.6, g: 0.7, b: 0.8 }, glow: { r: 1, g: 0.9, b: 0.7 }, sun: { x: 0, y: 1, z: 0 } };
export const HAZE_GLSL = `
  vec3 hazeColour(vec3 dir) { float s = max(dot(dir, hazeSun), 0.0); return hazeAir + hazeGlow * (0.22 * pow(s, 3.0) + 0.6 * pow(s, 16.0)); }`;
export const HAZE_UNIFORMS = 'uniform vec3 hazeAir, hazeGlow, hazeSun;';
export const hazeUniforms = () => ({ hazeAir: { value: haze.colour }, hazeGlow: { value: haze.glow }, hazeSun: { value: haze.sun } });
{
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vHaze;\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\n vHaze = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;\n#endif';
  C.fog_pars_fragment = `#ifdef USE_FOG\n uniform float fogDensity; uniform vec3 fogColor; varying vec3 vHaze; ${HAZE_UNIFORMS} ${HAZE_GLSL}\n#endif`;
  C.fog_fragment = `#ifdef USE_FOG
    float hazeD = length(vHaze); vec3 hazeDir = vHaze / max(hazeD, 0.001);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeColour(hazeDir), 1.0 - exp(-hazeD * fogDensity * exp(-max(vHaze.y, 0.0) * 0.006)));
  #endif`;
  for (const k of ['standard', 'physical', 'basic', 'lambert']) Object.assign(THREE.ShaderLib[k].uniforms, hazeUniforms());

  // Two shadow maps for one sun: a sharp one that moves with the car and one of the whole circuit that is drawn once
  // per track. The first light is black and only carries its shadow over to the sun, the light after it.
  C.lights_fragment_begin = C.lights_fragment_begin
    .replace('DirectionalLight directionalLight;', 'DirectionalLight directionalLight; float carried = 1.0;')
    .replace(/directLight\.color \*= \( directLight\.visible && receiveShadow \) \? (getShadow\( directionalShadowMap\[ i \].*?\)) : 1\.0;/, 'if (receiveShadow) carried = min(carried, $1); directLight.color *= carried;')
    .replace(/(getDirectionalLightInfo[\s\S]*?)RE_Direct\( directLight/, '$1if (directLight.color.r > 0.0) RE_Direct( directLight');
}

// ---- Geometry ----
// samples: [{x, z, h, s, ...}] in metres. profile(sample) -> [[lateral, height], ...]: extruded along the samples.
// uv: u runs over the profile (metres), v along the track (metres, or along(sample)). extra(sample): third value of `lane`.
export function ribbon(samples, profile, { uScale = 1, vScale = 1, along = (p) => p.s, extra } = {}) {
  const k = profile(samples[0]).length, n = samples.length, pos = new Float32Array(n * k * 3), uv = new Float32Array(n * k * 2), lane = extra && new Float32Array(n * k * 4), idx = [];
  let v = 0;
  for (const p of samples) {
    let u = 0, last = null; const c = Math.cos(p.h), s = Math.sin(p.h), a = along(p) * vScale, e = extra?.(p);
    for (const [l, y] of profile(p)) {
      if (last) u += Math.hypot(l - last[0], y - last[1]); last = [l, y];
      pos[v * 3] = p.x + c * l; pos[v * 3 + 1] = y; pos[v * 3 + 2] = p.z + s * l; uv[v * 2] = u * uScale; uv[v * 2 + 1] = a;
      if (lane) { lane[v * 4] = l; lane[v * 4 + 1] = p.s; lane[v * 4 + 2] = e[0]; lane[v * 4 + 3] = e[1]; } v++;
    }
  }
  for (let i = 0; i + 1 < n; i++) for (let j = 0; j + 1 < k; j++) { const a = i * k + j, b = a + 1, c = a + k, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (lane) g.setAttribute('lane', new THREE.BufferAttribute(lane, 4));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
// The same with hard edges: every strip of the profile keeps its own normals.
export function bent(samples, profile, options = {}) {
  const k = profile(samples[0]).length, list = []; let u0 = 0;
  for (let j = 0; j + 1 < k; j++) list.push(ribbon(samples, (p) => profile(p).slice(j, j + 2), options));
  const first = profile(samples[0]);                                    // u goes on over the edges
  list.forEach((g, j) => { const uv = g.attributes.uv; if (j) for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) + u0); u0 += Math.hypot(first[j + 1][0] - first[j][0], first[j + 1][1] - first[j][1]) * (options.uScale ?? 1); });
  return THREE.mergeGeometries(list);
}
// The parts of the samples where test() holds, as separate runs.
export function runs(samples, test) {
  const out = []; let cur = null;
  for (const p of samples) { if (test(p)) (cur ??= []).push(p); else { if (cur?.length > 1) out.push(cur); cur = null; } }
  if (cur?.length > 1) out.push(cur); return out;
}
const V = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1), E = new THREE.Euler();
export const place = (frame, x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S).premultiply(frame);

const boxes = new Map();
// A box whose texture keeps its scale: uv in metres on every side.
function boxOf(w, h, d) {
  const key = `${w.toFixed(3)}|${h.toFixed(3)}|${d.toFixed(3)}`; let g = boxes.get(key); if (g) return g;
  g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); const uv = g.attributes.uv, n = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) { const nx = Math.abs(n.getX(i)) > 0.5, ny = Math.abs(n.getY(i)) > 0.5; uv.setXY(i, uv.getX(i) * (nx ? d : w), uv.getY(i) * (ny ? d : h)); }
  boxes.set(key, g); return g;
}

// Collects static parts per material and merges them: a few draw calls for the whole circuit.
export class Parts {
  constructor(materials) { this.materials = materials; this.lists = {}; }
  add(name, geometry, matrix) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n);
    if (matrix) g.applyMatrix4(matrix); (this.lists[name] ??= []).push(g);
  }
  // A box in the local space of `frame`, centred at x, z and standing on y.
  box(name, frame, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) { this.add(name, boxOf(w, h, d), place(frame, x, y + h / 2, z, rx, ry, rz)); }
  // A bar from a to b with a square cut: trusses, rails, cables.
  bar(name, frame, a, b, w, d = w) {
    const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), len = from.distanceTo(to), dir = to.clone().sub(from).normalize();
    const m = new THREE.Matrix4().compose(from.add(to).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir), S);
    this.add(name, boxOf(w, len, d), m.premultiply(frame));
  }
  tube(name, frame, x, y, z, r0, r1, h, sides = 10) { this.add(name, new THREE.CylinderGeometry(r1, r0, h, sides, 1, true), place(frame, x, y + h / 2, z)); }
  // cast: false for flat paint and glass panes, which throw no shadow worth drawing
  build(group, { cast = () => true, order = {} } = {}) {
    for (const [name, list] of Object.entries(this.lists)) {
      const m = new THREE.Mesh(THREE.mergeGeometries(list), this.materials[name]); m.name = name;
      m.castShadow = cast(name); m.receiveShadow = true; if (order[name]) m.renderOrder = order[name]; group.add(m);
    }
    boxes.clear();
  }
}
export function instanced(group, geometry, material, list, put, { cast = true, receive = true } = {}) {
  if (!list.length) return null;
  const m = new THREE.InstancedMesh(geometry, material, list.length), o = new THREE.Object3D();
  list.forEach((it, i) => { o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); put(o, it, i, m); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
  m.castShadow = cast; m.receiveShadow = receive; m.computeBoundingSphere(); group.add(m); return m;
}
// Adds code to a standard material: { vertex: [[find, replace]], fragment: [...], uniforms }.
export function patch(material, { uniforms = {}, vertex = [], fragment = [], key }) {
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    for (const [a, b] of vertex) s.vertexShader = s.vertexShader.replace(a, b);
    for (const [a, b] of fragment) s.fragmentShader = s.fragmentShader.replace(a, b);
  };
  if (key) material.customProgramCacheKey = () => key;
  return material;
}
