// Paints a GT3 car. Every shape is drawn by its place on the car, not in the picture: the body is laid out flat by its own
// uv, and a shader decides for every point what colour lies there. So a line runs over fender, bonnet and door without a
// step, and its edge is as sharp as the picture allows. Units: metres, x left, y up, z ahead.
import * as THREE from '../vendor/three.min.js';

// ---- Layers ----
// Where a layer lies is told in two lengths: z along the car, and g, the way up the flank and over the shoulder to the
// middle (about 0.1 at the sill, 0.95 at the shoulder, 1.7 in the middle of the bonnet).
//   sweep  [z, lean, bend, side, soft]   everything ahead (side 1) or behind (side -1) of a line z = z + lean g + bend g²
//   band   [z, lean, bend, width, grow]  a stripe along that line, growing wider with g
//   flank  [y, rise, bend, width, front, back]  a stripe along the side, pointed at both ends
//   sill   [y, rise, kick]               everything below a line that kicks up behind
//   stripe [x, width, taper]             lengthways over bonnet, roof and tail
//   hood   [z, x, narrow]                the bonnet in between the fenders
//   roof   []                            roof and pillars
//   nose   [z]                           the front end
//   shards [z, lean, side, size, spread] splinters that thin out along a line
//   dashes [z, lean, side, size, spread] the same with slanted strokes
//   dots   [z, lean, side, size, spread] the same with round dots
//   wave   [y, high, long, shift]        a wave along the side, filled below
//   panels [gap]                         fine lines across the car
export const KINDS = ['sweep', 'band', 'flank', 'sill', 'stripe', 'hood', 'roof', 'nose', 'shards', 'dashes', 'dots', 'wave', 'panels'];
const MOST = 16, STICKERS = 22;
const VERTEX = `attribute vec2 uv1; varying vec3 P, N; varying float part; varying vec2 where; uniform vec2 shift;
  void main() { P = position; N = normal; part = uv1.x; where = uv; gl_Position = vec4(uv * 2.0 - 1.0 + shift, 0.0, 1.0); }`;
const FRAGMENT = `precision highp float; varying vec3 P, N; varying float part; uniform vec3 base; uniform float finish, belt, lift, kick; uniform vec2 cabin; uniform int count, stickers;
  uniform vec4 A[${MOST}], B[${MOST}]; uniform vec3 C[${MOST}]; uniform vec4 at[${STICKERS}], cell[${STICKERS}], how[${STICKERS}]; uniform sampler2D glyphs, keep; uniform vec3 wing, mirror; uniform float carbonWing; varying vec2 where;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(41.31, 289.17))) * 43758.5453); }
  float edge(float d) { float w = max(fwidth(d), 1e-5) * 0.75; return smoothstep(w, -w, d); }                      // 1 inside (d < 0)
  float tri(vec2 p, vec2 a, vec2 b, vec2 c) { vec2 e0 = b - a, e1 = c - b, e2 = a - c; float s = sign(e0.x * e1.y - e0.y * e1.x); vec2 n0 = normalize(vec2(e0.y, -e0.x)) * s, n1 = normalize(vec2(e1.y, -e1.x)) * s, n2 = normalize(vec2(e2.y, -e2.x)) * s; return max(dot(p - a, n0), max(dot(p - b, n1), dot(p - c, n2))); }
  void main() {
    float s = abs(P.x), g = P.y + (1.0 - s) * 0.85, z = P.z; vec3 c = base; float f = finish; bool body = part < 0.5;                 // part: 1 wing, 2 end plates, 3 mirrors
    if (part > 0.5 && part < 2.5) c = wing; else if (part > 2.5) c = mirror;
    if (body) for (int i = 0; i < ${MOST}; i++) {
      if (i >= count) break; vec4 a = A[i], b = B[i]; float kind = a.x, k = 0.0;
      if (kind < 0.5) { float d = z - (a.y + a.z * g + a.w * g * g); k = edge(b.x > 0.0 ? -d : d); }
      else if (kind < 1.5) { float d = z - (a.y + a.z * g + a.w * g * g); k = edge((abs(d) - b.x - b.y * g) / sqrt(1.0 + a.z * a.z)); }
      else if (kind < 2.5) { float t = clamp((z - b.z) / (b.y - b.z), 0.0, 1.0), w = b.x * pow(max(4.0 * t * (1.0 - t), 0.0), 0.6) * mix(1.25, 0.75, t); k = z < b.y && z > b.z ? edge(abs(P.y - lift - (a.y + a.z * z + a.w * z * z)) - w) : 0.0; k *= smoothstep(0.35, 0.45, s); }
      else if (kind < 3.5) { float y = a.y + lift + a.z * z + a.w * kick * pow(max(-z - 0.2, 0.0), 2.0); k = edge(P.y - y); }
      else if (kind < 4.5) { float w = a.z * (1.0 + a.w * z * 0.4); k = edge(abs(s - a.y * (1.0 + a.w * z * 0.4)) - w); }
      else if (kind < 5.5) { float x = a.z - a.w * (z - a.y); k = edge(max(max(a.y - z, s - x), 0.42 - P.y)); }
      else if (kind < 6.5) { k = edge(max(max(belt - P.y, z - cabin.x + (P.y - belt) * 0.8), cabin.y - z)); }
      else if (kind < 7.5) { k = edge(a.y - z - 0.12 * s * s); }
      else if (kind < 10.5) {                                                    // splinters, strokes, dots along a line
        float d = (z - (a.y + a.z * g)) * a.w, size = b.x, spread = b.y; vec2 q = vec2(z - a.z * g * (kind < 8.5 ? 0.3 : 1.0), g);
        if (kind < 8.5) { k = edge(-d); for (int m = 0; m < 2; m++) { float S = size * (m == 0 ? 1.0 : 0.55); vec2 u = q / S + float(m) * 7.3; vec2 id = floor(u); for (int n = 0; n < 9; n++) { vec2 I = id + vec2(float(n % 3) - 1.0, float(n / 3) - 1.0); float r = hash(I + 0.7), r2 = hash(I + 3.1), r3 = hash(I + 9.2); vec2 o = (I + vec2(r, r2)) * S; float where = (o.x * 1.0 - float(m) * 7.3 * S); float dd = d; float away = -((where + a.z * (o.y - float(m) * 7.3 * S) * 0.3) - (a.y + a.z * (o.y - float(m) * 7.3 * S))) * a.w; if (r3 < smoothstep(spread, -spread * 0.25, away)) { vec2 p = q + float(m) * 7.3 * S - o; float an = r2 * 6.28; vec2 v0 = vec2(cos(an), sin(an)) * S * 0.95, v1 = vec2(cos(an + 1.9 + r), sin(an + 1.9 + r)) * S * 0.8, v2 = vec2(cos(an + 4.2), sin(an + 4.2)) * S * 0.7; k = max(k, edge(tri(p, v0, v1, v2))); } } } }
        else if (kind < 9.5) { float row = floor(q.y / size), r = hash(vec2(row, 5.0)); float x = (q.x + r * 3.0) / (size * 7.0), id = floor(x), r2 = hash(vec2(id, row)); float centre = (id + 0.5) * size * 7.0 - r * 3.0, away = -(centre - a.y) * a.w; k = r2 < smoothstep(spread, -spread * 0.2, away) ? edge(max(abs(fract(q.y / size) - 0.5) - 0.27, (abs(fract(x) - 0.5) - 0.3 - 0.16 * r2) * 7.0) * size) : 0.0; }
        else { vec2 h = vec2(q.x, q.y + 0.5 * size * mod(floor(q.x / (size * 0.866)), 2.0)) / vec2(size * 0.866, size); vec2 o = (fract(h) - 0.5) * vec2(0.866, 1.0) * size; float rad = size * 0.72 * smoothstep(spread, 0.0, -d); k = max(edge(-d), edge(length(o) - rad) * step(0.02 * size, rad)); }
      }
      else if (kind < 11.5) { float y = a.y + lift + a.z * sin(z / a.w * 6.2832 + b.x) + 0.35 * a.z * sin(z / a.w * 13.1 + b.x * 2.0); k = edge(P.y - y); }
      else { float d = abs(fract((z - 0.22 * g) / a.y) - 0.5) * a.y; k = edge(d - 0.004) * 0.8; }
      c = mix(c, C[i], k); f = mix(f, b.w, k);
    }
    if (part < 1.5) for (int i = 0; i < ${STICKERS}; i++) {                                                         // stickers: thrown on from one side
      if (i >= stickers) break; vec4 q = at[i], h = how[i]; vec2 p = h.x < 0.5 ? vec2((P.x > 0.0 ? -1.0 : 1.0) * (P.z - q.x), P.y - q.y) : h.x < 1.5 ? vec2(P.x - q.x, q.y - P.z) : h.x < 2.5 ? vec2(P.x - q.x, P.y - q.y) : vec2(q.x - P.x, P.y - q.y);
      bool sees = h.x < 0.5 ? s > 0.3 && abs(N.x) > 0.35 : h.x < 1.5 ? N.y > 0.35 : h.x < 2.5 ? N.z > 0.2 && P.z > 1.0 : N.z < -0.2 && P.z < -1.0; if ((part > 0.5) != (h.w > 0.5)) sees = false;
      float co = cos(h.y), si = sin(h.y); p = vec2(co * p.x + si * p.y, -si * p.x + co * p.y) / q.zw + 0.5; vec2 dx = dFdx(p) * cell[i].zw * 1024.0, dy = dFdy(p) * cell[i].zw * 1024.0; float lod = clamp(0.5 * log2(max(dot(dx, dx), dot(dy, dy))), 0.0, 4.0); if (!sees || p.x < 0.0 || p.y < 0.0 || p.x > 1.0 || p.y > 1.0) continue;
      vec4 t = textureLod(glyphs, cell[i].xy + p * cell[i].zw, lod); vec3 ink = h.z > 0.5 ? C[${MOST - 1}] : t.rgb; c = mix(c, ink, t.a); f = mix(f, 0.45, t.a);
    }
    // Where the car keeps its own look (carbon, plastic, latches): alpha 1. A painted wing covers its carbon.
    vec4 k = texture2D(keep, where); float stays = smoothstep(0.35, 0.65, k.a) * (part > 0.5 && part < 1.5 ? carbonWing : 1.0);
    gl_FragColor = mix(vec4(c, f * 0.5), vec4(k.rgb, 1.0), stays);
  }`;

// ---- Stickers: number plates and the small signs every race car carries. ----
// One picture with fixed cells; the number is drawn per car. [x, y, w, h] in 1/1024.
const CELL = { door: [0, 0, 512, 420], hood: [512, 0, 420, 344], word: [0, 430, 512, 96], hybrid: [0, 530, 512, 70], tow: [0, 610, 150, 90], ext: [160, 610, 90, 90], spark: [260, 610, 100, 90], gt3: [370, 610, 220, 90], scale: [600, 610, 170, 90], strip: [0, 710, 700, 56], flag: [780, 610, 150, 90], small: [0, 780, 400, 60], big: [0, 850, 700, 160], digits: [520, 360, 480, 240] };
const FONT = '"Saira Condensed", "Arial Narrow", sans-serif';
function drawStickers(g, car) {
  const { number, look } = car, at = (name, fn) => { const [x, y, w, h] = CELL[name]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); fn(w, h); g.restore(); };
  const text = (t, x, y, size, colour, max, weight = 800) => { g.fillStyle = colour; g.font = `${weight} ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; const w = g.measureText(t).width; g.save(); g.translate(x, y); if (max && w > max) g.scale(max / w, 1); g.fillText(t, 0, 0); g.restore(); };
  g.clearRect(0, 0, 1024, 1024);
  const plate = (w, h, r) => { g.fillStyle = '#f4f4f1'; g.beginPath(); g.roundRect(3, 3, w - 6, h - 6, r); g.fill(); g.save(); g.clip(); g.fillStyle = '#15171b'; g.fillRect(0, 0, w, h * 0.17); g.fillStyle = look.accent ?? '#c4161c'; g.fillRect(0, h * 0.17, w, h * 0.028); g.fillStyle = '#15171b'; g.fillRect(0, h * 0.9, w, h * 0.1); g.restore(); text('GT3', w * 0.14, h * 0.093, h * 0.13, '#fff'); text('HYBRIDX', w * 0.7, h * 0.093, h * 0.115, '#fff', w * 0.5); text('1:50', w / 2, h * 0.952, h * 0.075, '#fff'); };
  if (number) { at('door', (w, h) => { plate(w, h, 16); text(String(number), w / 2, h * 0.565, h * 0.76, '#101216', w * 0.86); }); at('hood', (w, h) => { plate(w, h, 14); text(String(number), w / 2, h * 0.565, h * 0.76, '#101216', w * 0.86); }); at('digits', (w, h) => text(String(number), w / 2, h * 0.54, h * 0.98, '#fff', w * 0.9)); }
  at('word', (w, h) => text('HYBRIDX', w / 2, h * 0.54, h * 0.98, '#fff', w * 0.96)); at('hybrid', (w, h) => text('HYBRIDX SCALE RACING', w / 2, h * 0.54, h * 0.92, '#fff', w * 0.96));
  at('tow', (w, h) => { g.fillStyle = '#d3202a'; g.beginPath(); g.moveTo(w * 0.04, h * 0.5); g.lineTo(w * 0.36, h * 0.12); g.lineTo(w * 0.36, h * 0.34); g.lineTo(w * 0.96, h * 0.34); g.lineTo(w * 0.96, h * 0.66); g.lineTo(w * 0.36, h * 0.66); g.lineTo(w * 0.36, h * 0.88); g.fill(); text('TOW', w * 0.66, h * 0.51, h * 0.3, '#fff'); });
  at('ext', (w, h) => { g.fillStyle = '#d3202a'; g.beginPath(); g.arc(w / 2, h / 2, w * 0.46, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(w / 2, h / 2, w * 0.37, 0, 7); g.fill(); text('E', w / 2, h * 0.53, h * 0.62, '#d3202a'); });
  at('spark', (w, h) => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(w / 2, 2); g.lineTo(w - 3, h - 3); g.lineTo(3, h - 3); g.fill(); g.fillStyle = '#1c4fa0'; g.beginPath(); g.moveTo(w / 2, 12); g.lineTo(w - 12, h - 9); g.lineTo(12, h - 9); g.fill(); g.fillStyle = '#e2332a'; g.beginPath(); g.moveTo(w * 0.56, h * 0.3); g.lineTo(w * 0.38, h * 0.62); g.lineTo(w * 0.49, h * 0.62); g.lineTo(w * 0.43, h * 0.86); g.lineTo(w * 0.63, h * 0.53); g.lineTo(w * 0.52, h * 0.53); g.fill(); });
  at('gt3', (w, h) => { g.fillStyle = '#15171b'; g.beginPath(); g.roundRect(2, 4, w - 4, h - 8, 10); g.fill(); g.fillStyle = look.accent ?? '#c4161c'; g.fillRect(12, h * 0.78, w - 24, 5); text('GT3', w / 2, h * 0.45, h * 0.72, '#fff'); });
  at('scale', (w, h) => { g.fillStyle = '#f4f4f1'; g.beginPath(); g.roundRect(2, 14, w - 4, h - 28, 8); g.fill(); text('1:50', w / 2, h * 0.53, h * 0.58, '#15171b'); });
  at('flag', (w, h) => { for (let i = 0; i < 6; i++) for (let k = 0; k < 3; k++) { g.fillStyle = (i + k) % 2 ? '#15171b' : '#f4f4f1'; g.fillRect(8 + i * (w - 16) / 6, 18 + k * (h - 36) / 3, (w - 16) / 6 + 0.5, (h - 36) / 3 + 0.5); } });
  if (look.big) at('big', (w, h) => text(look.big, w / 2, h * 0.54, h * 0.98, '#fff', w * 0.97));
  at('strip', (w, h) => text('RACE CONTROL   /   LAP TIMER   /   BLUETOOTH LE', w / 2, h * 0.54, h * 0.72, '#fff', w * 0.97, 700)); at('small', (w, h) => text('HYBRID SCALE RACING', w / 2, h * 0.54, h * 0.8, '#fff', w * 0.97, 700));
}

const rgb = (hex) => new THREE.Color(hex);
const dark = (hex) => { const c = rgb(hex); return c.r * 0.21 + c.g * 0.72 + c.b * 0.07 < 0.19; };
// The paint of one car as a texture: colour, and in alpha how matt it is. dirty -> paint(renderer) before the next picture.
export function createPaint({ wide = 4096 } = {}) {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1024; const g = canvas.getContext('2d'), glyphs = new THREE.CanvasTexture(canvas); glyphs.colorSpace = THREE.SRGBColorSpace; glyphs.anisotropy = 4; glyphs.premultiplyAlpha = false;
  const vecs = (n, V) => Array.from({ length: n }, () => new V()), uniforms = { base: { value: new THREE.Color() }, finish: { value: 0 }, belt: { value: 0.8 }, lift: { value: 0 }, kick: { value: 1 }, cabin: { value: new THREE.Vector2(0.6, -1.3) }, count: { value: 0 }, stickers: { value: 0 }, A: { value: vecs(MOST, THREE.Vector4) }, B: { value: vecs(MOST, THREE.Vector4) }, C: { value: vecs(MOST, THREE.Color) }, at: { value: vecs(STICKERS, THREE.Vector4) }, cell: { value: vecs(STICKERS, THREE.Vector4) }, how: { value: vecs(STICKERS, THREE.Vector4) }, glyphs: { value: glyphs }, keep: { value: null }, carbonWing: { value: 1 }, wing: { value: new THREE.Color() }, mirror: { value: new THREE.Color() }, shift: { value: new THREE.Vector2() } };
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.DoubleSide, depthTest: false, depthWrite: false, toneMapped: false });
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), mesh = new THREE.Mesh(new THREE.BufferGeometry(), material); mesh.frustumCulled = false; mesh.visible = false; camera.layers.enableAll();                    // the world moves a car's parts to other layers, this mesh too
  let target = null, dirty = false;
  const make = (w) => { const h = w; target = new THREE.WebGLRenderTarget(w, h, { colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }); target.texture.anisotropy = 8; };
  make(wide);
  return {
    // The painter's own mesh, unseen. Kept in the car's scene, so that whoever compiles that scene ahead compiles it too.
    mesh,
    get texture() { return target.texture; },
    // car: from garage.js. info: { belt, cabin: [front, back], spots } of the body. keep: picture of what is not painted.
    set(car, geometry, info, keep) {
      const { look } = car, U = uniforms, light = rgb('#eef0f1'), black = rgb('#121418'), ink = dark(look.base) ? light : black;
      mesh.geometry = geometry; U.base.value.set(look.base); U.finish.value = look.finish ?? 0; U.belt.value = info.belt; U.lift.value = info.lift; U.kick.value = info.kick; U.cabin.value.set(...info.cabin); U.keep.value = keep; U.carbonWing.value = look.wing ? 0 : 1; U.wing.value.set(look.wing ?? '#141519'); U.mirror.value.set(look.mirror ?? look.base);
      const art = [...(look.art ?? [])]; U.count.value = Math.min(MOST - 1, art.length);
      art.slice(0, MOST - 1).forEach(([kind, colour, ...v], i) => { const k = KINDS.indexOf(kind), n = (j, d = 0) => v[j] ?? d; const [a, b] = { sweep: [[n(0), n(1), n(2)], [n(3, 1)]], band: [[n(0), n(1), n(2)], [n(3, 0.05), n(4)]], flank: [[n(0), n(1), n(2)], [n(3, 0.05), n(4, 1.6), n(5, -1.8)]], shards: [[n(0), n(1), n(2, 1)], [n(3, 0.2), n(4, 0.8)]], dashes: [[n(0), n(1), n(2, 1)], [n(3, 0.05), n(4, 0.8)]], dots: [[n(0), n(1), n(2, 1)], [n(3, 0.03), n(4, 0.5)]], wave: [[n(0), n(1), n(2, 1.5)], [n(3)]] }[kind] ?? [[n(0), n(1), n(2)], []]; U.A.value[i].set(k, a[0], a[1], a[2]); U.B.value[i].set(b[0] ?? 0, b[1] ?? 0, b[2] ?? 0, look.foil ?? 0.25); U.C.value[i].set(colour); });
      U.C.value[MOST - 1].copy(look.ink ? rgb(look.ink) : ink);
      drawStickers(g, car); glyphs.needsUpdate = true;
      // [cell, view 0 side 1 top 2 front 3 rear, a, b, width, turn, tinted, on the wing]
      const list = info.spots.filter(([name]) => (car.number || !['door', 'hood', 'digits'].includes(name)) && (look.big || name !== 'big')).slice(0, STICKERS); U.stickers.value = list.length;
      list.forEach(([name, view, a, b, w, turn = 0, onWing = 0], i) => { const [x, y, cw, ch] = CELL[name]; U.at.value[i].set(a, b, w, w * ch / cw); U.cell.value[i].set(x / 1024, 1 - (y + ch) / 1024, cw / 1024, ch / 1024); U.how.value[i].set(view, turn, ['word', 'hybrid', 'strip', 'small', 'digits', 'big'].includes(name) ? 1 : 0, onWing); });
      dirty = true;
    },
    paint(renderer) {
      if (!dirty) return false; dirty = false;
      const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info'); if (target.width > 1024 && /swiftshader|llvmpipe|software/i.test(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '')) { target.dispose(); make(1024); }
      const home = mesh.parent, was = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel(), auto = renderer.autoClear, shadows = renderer.shadowMap.autoUpdate, xr = renderer.xr.enabled; renderer.autoClear = false; renderer.shadowMap.autoUpdate = false; renderer.xr.enabled = false; target.texture.generateMipmaps = false;
      scene.add(mesh); mesh.visible = true; renderer.setRenderTarget(target); renderer.clear(); const px = 2 / target.width, py = 2 / target.height;
      // Drawn shifted a few times first: that paints a margin around every piece, so no seam shows in the distance.
      for (const [x, y] of [[-3, 0], [3, 0], [0, -3], [0, 3], [-1.5, -1.5], [1.5, 1.5], [1.5, -1.5], [-1.5, 1.5], [0, 0]]) { uniforms.shift.value.set(x * px, y * py); if (x === 0 && y === 0) target.texture.generateMipmaps = true; renderer.render(scene, camera); }
      mesh.visible = false; if (home) home.add(mesh); renderer.setRenderTarget(was, face, mip); renderer.autoClear = auto; renderer.shadowMap.autoUpdate = shadows; renderer.xr.enabled = xr; return true;
    },
    dispose() { target.dispose(); glyphs.dispose(); material.dispose(); },
  };
}
