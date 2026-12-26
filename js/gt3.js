// The GT3 cars: bodies (which one, see bodies.js), their materials and their wheels. The files come from tools/cars, which
// also tells what is in them. Car space: x left, y up, z ahead, metres.
// Geometry and pictures exist once per file; paint and materials belong to one car.
import * as THREE from '../vendor/three.min.js';
import { createPaint } from './livery.js';
import { BODIES } from './bodies.js';
import { PROBE_GLSL } from './probe.js';
import { haze } from './scenery/kit.js';

const once = {}, share = (key, make) => (once[key] ??= make());
// { geo: { name: geometry }, pics: { material: { base, orm, normal } }, shadow, extras }
const load = (file) => share(file, () => new THREE.GLTFLoader().setMeshoptDecoder(THREE.MeshoptDecoder).loadAsync(file).then(({ scene, asset }) => {
  const geo = {}, pics = {}; scene.traverse((o) => { if (!o.isMesh) return; geo[o.name] = o.geometry; const m = o.material; if (m.map || m.roughnessMap) pics[m.name] ??= { base: m.map, orm: m.roughnessMap, normal: m.normalMap }; }); for (const p of Object.values(pics)) for (const t of Object.values(p)) if (t) t.anisotropy = 8;
  // What throws the car's shadow on the road: the light version of everything solid, in one piece.
  const solid = ['paint', 'chassis', 'fittings', 'glass'].map((k) => geo[`${k}-far`]).filter(Boolean).map((g) => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(Float32Array.from(g.attributes.position.array), 3)).setIndex([...g.index.array]));
  // What stands in front of the windscreen and would only be in the driver's way (a roof scoop) is left out from inside.
  const { index, attributes } = geo.paint ?? {}, away = asset.extras.outside ?? []; geo.inner = geo.paint;
  if (geo.paint && away.length) { const p = attributes.position, hidden = (v) => away.some(([x, y0, y1, z0, z1]) => Math.abs(p.getX(v)) < x && p.getY(v) > y0 && p.getY(v) < y1 && p.getZ(v) > z0 && p.getZ(v) < z1), keep = []; for (let i = 0; i < index.count; i += 3) { const t = [0, 1, 2].map((k) => index.getX(i + k)); if (!t.every(hidden)) keep.push(...t); } geo.inner = new THREE.BufferGeometry().setIndex(keep); for (const [k, a] of Object.entries(attributes)) geo.inner.setAttribute(k, a); }
  geo.lining = geo.inner;
  // The dark edge of the windscreen runs through where the scoop was: { x, low: [y, z], high: [y, z] }.
  const brow = asset.extras.brow; if (brow) { const { x, low, high } = brow, only = (g) => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(Float32Array.from(g.attributes.position.array), 3)).setIndex([...g.index.array]), strip = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-x, ...low, x, ...low, x, ...high, -x, ...high], 3)).setIndex([0, 1, 2, 0, 2, 3]); geo.lining = THREE.mergeGeometries([only(geo.inner), strip]); geo.lining.computeVertexNormals(); }
  return { geo, pics, shadow: solid.length ? THREE.mergeGeometries(solid) : null, extras: asset.extras };
}));

// ---- Small drawn patterns, shared by all cars ----
function drawn(w, h, draw, { srgb = false, repeat = true } = {}) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
const flank = () => share('flank', () => drawn(2048, 128, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; const text = (t, x, size, y = 0.42) => { g.font = `800 ${size}px "Saira Condensed", sans-serif`; g.save(); g.translate(x, h * y); g.scale(1.5, 1); g.fillText(t, 0, 0); g.restore(); }; for (const x of [0, 1024]) { text('HYBRIDX', x + 256, 62); text('30/68-18', x + 700, 34); g.fillRect(x + 880, h * 0.38, 70, 6); g.fillRect(x + 480, h * 0.38, 70, 6); } g.globalAlpha = 0.5; g.fillRect(0, h * 0.86, w, 3); }, { srgb: false }));

const pixel = (key, rgba) => share(key, () => { const t = new THREE.DataTexture(new Uint8Array(rgba), 1, 1); t.needsUpdate = true; return t; }), dot = () => pixel('dot', [255, 255, 255, 255]), flat = () => pixel('flat', [128, 128, 255, 255]);   // stand-ins until a body is on

// Shade from the pictures or the corners goes into the light that comes from all around, also into its mirror image.
const SHADE = (ao) => `#include <aomap_fragment>
  { float shade = ${ao}; float open = clamp(pow(dot(normal, geometryViewDir) * 0.5 + 0.5 + shade, exp2(-10.0 * material.roughness - 1.0)) - 1.0 + shade, 0.0, 1.0) * mix(0.35, 1.0, shade);
    reflectedLight.indirectDiffuse *= shade; reflectedLight.indirectSpecular *= open; reflectedLight.directDiffuse *= mix(0.55, 1.0, shade); reflectedLight.directSpecular *= mix(0.4, 1.0, shade);
    #ifdef USE_CLEARCOAT
      clearcoatSpecularIndirect *= clamp(shade * shade * 1.35 - 0.1, 0.0, 1.0); clearcoatSpecularDirect *= shade;
    #endif
  }`;
const patch = (m, key, edit) => { m.onBeforeCompile = (s) => edit(s); m.customProgramCacheKey = () => key; return m; };
// On the circuit everything that shines mirrors its surroundings (probe.js), in the showroom the studio.
const mirrors = (m, probe) => { if (!probe) return m; const edit = m.onBeforeCompile, key = m.customProgramCacheKey(); return patch(m, `${key}-probe`, (s) => { edit(s); Object.assign(s.uniforms, probe.uniforms); swap(s, 'fragmentShader', '#include <envmap_physical_pars_fragment>', `#include <envmap_physical_pars_fragment>${PROBE_GLSL}`); swap(s, 'fragmentShader', '#include <lights_fragment_maps>', THREE.ShaderChunk.lights_fragment_maps.replace(/= getIBLRadiance\((.*?)\);/g, '= mirrored($1, geometryPosition);')); }); };
const swap = (s, stage, from, to) => { s[stage] = s[stage].replace(from, to); };

// Paint: metal flakes under clear coat, wrapped foil a little duller. Where the car keeps its own look (alpha of the paint
// picture near 1: carbon, plastic, latches) the pictures of the model decide.
function paintMaterial() {
  const m = new THREE.MeshPhysicalMaterial({ map: dot(), normalMap: flat(), metalness: 0, roughness: 0.5, clearcoat: 1, clearcoatRoughness: 0.035 }), u = { detail: { value: dot() }, metal: { value: 0.25 } }; m.userData.u = u;
  return patch(m, 'car-paint', (s) => {
    Object.assign(s.uniforms, u); swap(s, 'vertexShader', '#include <common>', '#include <common>\nvarying vec3 vPlace;'); swap(s, 'vertexShader', '#include <begin_vertex>', '#include <begin_vertex>\nvPlace = position;');
    swap(s, 'fragmentShader', '#include <common>', `#include <common>
      varying vec3 vPlace; uniform sampler2D detail; uniform float metal; float foil, own; vec3 orm;
      float grain(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }`);
    swap(s, 'fragmentShader', '#include <map_fragment>', `vec4 coat = texture2D(map, vMapUv); orm = texture2D(detail, vMapUv).rgb; own = smoothstep(0.6, 0.8, coat.a); foil = min(coat.a * 2.0, 1.0) * (1.0 - own);
      float far = length(fwidth(vPlace)) * 1000.0; diffuseColor.rgb *= coat.rgb;`);
    swap(s, 'fragmentShader', '#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(0.4, 0.42, foil), max(orm.g, 0.3), own);'); swap(s, 'fragmentShader', '#include <metalnessmap_fragment>', 'float metalnessFactor = mix(min(metal * 1.5, 0.85) * (1.0 - foil), orm.b * 0.6, own);');
    swap(s, 'fragmentShader', '#include <normal_fragment_maps>', `vec3 plain = normal;
      #include <normal_fragment_maps>
      normal = normalize(mix(plain, normal, own * smoothstep(6.0, 1.5, far)));
      { vec3 q = floor(vPlace * 1600.0), n = vec3(grain(q), grain(q + 17.3), grain(q + 41.7)) - 0.5; normal = normalize(normal + n * 0.34 * (1.0 - foil) * (1.0 - own) * metal * smoothstep(1.6, 0.35, far)); }`);
    swap(s, 'fragmentShader', '#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.clearcoat *= mix(1.0 - 0.25 * foil, 0.15 + 0.55 * orm.b, own); material.clearcoatRoughness += foil * 0.05 + own * 0.12; material.clearcoatF0 = vec3(0.055); material.clearcoatF90 = 0.7;');
    swap(s, 'fragmentShader', '#include <aomap_fragment>', SHADE('orm.r'));
  });
}
// Solid parts with the pictures of the model.
const solidMaterial = (key, more = {}, edit = () => {}) => patch(new THREE.MeshStandardMaterial({ map: dot(), normalMap: flat(), roughnessMap: dot(), metalnessMap: dot(), roughness: 1, metalness: 1, side: THREE.DoubleSide, ...more }), key, (s) => { swap(s, 'fragmentShader', '#include <aomap_fragment>', SHADE('texelRoughness.r')); edit(s); });
const dress = (m, p) => { m.map = p.base; m.roughnessMap = m.metalnessMap = p.orm; m.normalMap = p.normal ?? flat(); };
// Wire mesh in front of the openings: square wires, in the distance an even veil.
const grilleMaterial = () => patch(new THREE.MeshStandardMaterial({ color: 0x24262a, roughness: 0.45, metalness: 0.7, side: THREE.DoubleSide, map: dot(), alphaToCoverage: true, alphaTest: 0.02 }), 'car-grille', (s) => {
  swap(s, 'fragmentShader', '#include <map_fragment>', 'vec2 g = abs(fract(vMapUv * 95.0) - 0.5), w = fwidth(vMapUv * 95.0); vec2 wire = smoothstep(0.29 - w, 0.29 + w, g); diffuseColor.a = mix(max(wire.x, wire.y), 0.62, smoothstep(0.35, 0.9, max(w.x, w.y))); diffuseColor.rgb *= 0.55 + 0.9 * max(g.x, g.y);');
});
// Glass: tint and printed edge come from the picture. From the driver's seat it is almost clear, and the print a veil.
// Two materials instead of one that changes: a changed one would have to be compiled again in the middle of a drive.
function glassMaterial(inside) {
  const m = new THREE.MeshPhysicalMaterial({ map: dot(), roughness: 0.02, metalness: 0, transparent: true, clearcoat: 1, clearcoatRoughness: 0.02, side: inside ? THREE.BackSide : THREE.FrontSide }), u = { tint: { value: inside ? 0.03 : 0.5 } };
  return patch(m, `car-glass-${inside}`, (s) => {
    Object.assign(s.uniforms, u); swap(s, 'fragmentShader', '#include <common>', '#include <common>\nuniform float tint;');
    swap(s, 'fragmentShader', '#include <map_fragment>', 'float solid = smoothstep(0.8, 0.95, texture2D(map, vMapUv).a); diffuseColor = vec4(mix(vec3(0.004, 0.006, 0.008), vec3(0.006), solid), mix(tint, tint < 0.1 ? 0.6 : 1.0, solid));');
    // From inside: fine dust that only shows where the sun shines through it, most when one looks towards the sun.
    if (inside) { Object.assign(s.uniforms, { sunTo: { value: haze.sun } }); swap(s, 'vertexShader', '#include <common>', '#include <common>\nvarying vec3 vPlace;'); swap(s, 'vertexShader', '#include <begin_vertex>', '#include <begin_vertex>\nvPlace = position;'); swap(s, 'fragmentShader', '#include <common>', `#include <common>
      varying vec3 vPlace; uniform vec3 sunTo; float speck(vec2 p) { vec2 i = floor(p), f = fract(p); float n = fract(sin(dot(i, vec2(12.9898, 78.233))) * 43758.5453), r = fract(n * 57.31); return smoothstep(0.32, 0.0, length(f - 0.25 - 0.5 * vec2(n, r))) * step(0.72, r); }`); }
    if (inside) swap(s, 'fragmentShader', '#include <opaque_fragment>', `{ vec3 to = normalize((vec4(-geometryViewDir, 0.0) * viewMatrix).xyz); vec2 q = vec2(vPlace.x, vPlace.y - vPlace.z * 0.6);
      float wiped = 0.55 + 0.45 * smoothstep(0.62, 0.7, length(q - vec2(0.1, 0.35))), dust = (0.6 + speck(q * 230.0) * 0.8 + speck(q * 470.0) * 0.5) * wiped, against = max(dot(to, sunTo), 0.0);
      float veil = (1.0 - solid) * dust * (0.002 + 0.022 * pow(against, 4.0) + 0.06 * pow(against, 30.0)); outgoingLight = (outgoingLight * diffuseColor.a + vec3(1.0, 0.9, 0.76) * veil * 4.0) / max(diffuseColor.a + veil, 1e-3); diffuseColor.a = clamp(diffuseColor.a + veil, 0.0, 1.0); }\n#include <opaque_fragment>`);
    else swap(s, 'fragmentShader', '#include <opaque_fragment>', '{ vec3 c = clearcoatSpecularIndirect + clearcoatSpecularDirect; diffuseColor.a = clamp(diffuseColor.a + max(max(c.r, c.g), c.b) * 0.6 * step(0.2, tint), 0.0, 1.0); }\n#include <opaque_fragment>');
  });
}
const lensMaterial = () => patch(new THREE.MeshPhysicalMaterial({ map: dot(), roughness: 0.02, transparent: true, clearcoat: 1, clearcoatRoughness: 0.02, depthWrite: false }), 'car-lens', (s) => {
  swap(s, 'fragmentShader', '#include <map_fragment>', 'vec3 c = texture2D(map, vMapUv).rgb; float red = smoothstep(0.02, 0.12, c.r - max(c.g, c.b)); diffuseColor = vec4(mix(vec3(0.02, 0.024, 0.03), vec3(0.16, 0.0, 0.003), red), mix(0.1, 0.42, red));');
  swap(s, 'fragmentShader', '#include <opaque_fragment>', '{ float k = clearcoatSpecularIndirect.g + clearcoatSpecularDirect.g; diffuseColor.a = clamp(diffuseColor.a + k * 0.5, 0.0, 1.0); }\n#include <opaque_fragment>');
});
// Rear lamps: what is red in the picture shines.
const tailMaterial = () => patch(new THREE.MeshStandardMaterial({ map: dot(), roughness: 0.25, emissive: 0xff1206 }), 'car-tail', (s) => swap(s, 'fragmentShader', '#include <emissivemap_fragment>', 'totalEmissiveRadiance *= smoothstep(0.02, 0.09, diffuseColor.r - max(diffuseColor.g, diffuseColor.b));'));
const cabinMaterial = () => patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: THREE.DoubleSide }), 'car-cabin', (s) => { swap(s, 'fragmentShader', '#include <color_fragment>', 'diffuseColor.rgb = vColor.rgb * vColor.rgb * 0.8;'); swap(s, 'fragmentShader', '#include <roughnessmap_fragment>', 'float roughnessFactor = max(vColor.a, 0.25);'); swap(s, 'fragmentShader', '#include <aomap_fragment>', SHADE('0.55')); });

// ---- Wheels ----
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
function createWheels(far) {
  const paint = { value: new THREE.Color(0xb3231c) }, tone = { value: new THREE.Color(0x17181a) }, uv1 = (s) => { swap(s, 'vertexShader', '#include <common>', '#include <common>\nattribute vec2 uv1; varying float vPart;'); swap(s, 'vertexShader', '#include <begin_vertex>', '#include <begin_vertex>\nvPart = uv1.x;'); swap(s, 'fragmentShader', '#include <common>', '#include <common>\nvarying float vPart; uniform vec3 paint;'); };
  const mats = {
    tyre: solidMaterial('car-tyre', { metalness: 0 }, (s) => { s.uniforms.print = { value: flank() }; swap(s, 'fragmentShader', '#include <common>', '#include <common>\nuniform sampler2D print;'); swap(s, 'fragmentShader', '#include <map_fragment>', '#include <map_fragment>\n float word = vMapUv.y > 0.775 && vMapUv.y < 0.905 ? texture2D(print, vec2(vMapUv.x, 1.0 - (vMapUv.y - 0.775) / 0.13)).r : 0.0; diffuseColor.rgb = mix(diffuseColor.rgb * 1.3 + 0.002, vec3(0.42, 0.4, 0.36), word * 0.85);'); }),
    // What is painted black in the picture takes the colour of the livery; metal stays metal.
    rim: solidMaterial('car-rim', {}, (s) => { s.uniforms.paint = tone; swap(s, 'fragmentShader', '#include <common>', '#include <common>\nuniform vec3 paint;'); swap(s, 'fragmentShader', '#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n float bare = smoothstep(0.3, 0.6, texelMetalness.b); diffuseColor.rgb = mix(paint, diffuseColor.rgb, bare); metalnessFactor = mix(0.45, metalnessFactor, bare); roughnessFactor = mix(0.33, roughnessFactor, bare);'); }),
    brake: solidMaterial('car-brake', {}, (s) => { s.uniforms.paint = paint; uv1(s); swap(s, 'fragmentShader', '#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n if (vPart > 0.5) { float l = dot(diffuseColor.rgb, vec3(0.33)); diffuseColor.rgb = paint * clamp(0.45 + l * 1.6, 0.0, 1.2); metalnessFactor = 0.1; roughnessFactor = 0.38; }'); }),
    blur: new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.55, transparent: true, depthWrite: false, vertexColors: true }),
  };
  const group = new THREE.Group(), mesh = {}; for (const k of ['tyre', 'rim', 'brake', 'blur']) { const m = new THREE.InstancedMesh(new THREE.BufferGeometry(), mats[k], 4); m.frustumCulled = false; m.castShadow = m.receiveShadow = k !== 'blur'; mesh[k] = m; group.add(m); }
  const at = [[1, 0], [-1, 0], [1, 1], [-1, 1]], M = new THREE.Matrix4(), q = new THREE.Quaternion(), r = new THREE.Quaternion(), p = new THREE.Vector3(), size = new THREE.Vector3(); let roll = 0, axles = null, from = null;
  return {
    group, mats,
    // common: the shared wheel; own: a file with rims and brakes of this body only.
    set(list, common, own, rim, brake) {
      from = { tyre: common, rim: own, brake: own, blur: own }; for (const [k, f] of Object.entries(from)) { const g = f.geo[k + (far ? '-far' : '')] ?? f.geo[k]; mesh[k].geometry = g; } dress(mats.tyre, common.pics.tyre); dress(mats.rim, own.pics.wheel); dress(mats.brake, own.pics.wheel);
      axles = list; tone.value.set(rim); mats.blur.color.set(rim); paint.value.set(brake);
    },
    move(steer, speed, dt) {
      if (!axles) return; roll = (roll + speed * dt / axles[0].r) % (2 * Math.PI); const fast = Math.min(1, Math.max(0, (Math.abs(speed) - 5) / 9));
      at.forEach(([side, back], i) => {
        const w = axles[back]; p.set(side * w.x, w.r, w.z); q.setFromAxisAngle(Y, (back ? 0 : steer) + (side < 0 ? Math.PI : 0)); const fit = ({ extras: e }) => size.set(w.wide / e.wide, w.r / e.r, w.r / e.r);
        mesh.brake.setMatrixAt(i, M.compose(p, q, fit(from.brake))); q.multiply(r.setFromAxisAngle(X, roll * side)); for (const k of ['tyre', 'rim', 'blur']) mesh[k].setMatrixAt(i, M.compose(p, q, fit(from[k])));
      });
      for (const m of Object.values(mesh)) m.instanceMatrix.needsUpdate = true; mats.blur.opacity = fast; mesh.blur.visible = fast > 0;
    },
    dispose() { for (const m of Object.values(mesh)) m.dispose(); for (const m of Object.values(mats)) m.dispose(); },
  };
}

// Light that hangs around a lamp when one looks into it, and the short flames from the exhaust when the driver lifts off.
// One mesh of small squares that turn to the viewer. places: [[x, y, z, size, kind]], kind 0 head light, 1 tail light, 2 flame.
function createGlow() {
  const uniforms = { power: { value: new THREE.Vector3() } }, mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: `attribute vec4 how; uniform vec3 power; varying vec2 vAt; varying vec3 vShine;
      void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vec3 to = normalize(-p.xyz), ahead = normalize((modelViewMatrix * vec4(0.0, 0.0, how.w < 0.5 ? 1.0 : -1.0, 0.0)).xyz); float seen = max(dot(to, ahead), 0.0); vAt = how.xy;
        vShine = how.w < 0.5 ? vec3(1.0, 0.96, 0.9) * power.x * seen * seen * seen : how.w < 1.5 ? vec3(1.0, 0.03, 0.01) * power.y * seen : vec3(1.0, 0.42, 0.12) * power.z * smoothstep(0.0, 0.3, seen); p.xyz += to * 0.1; p.xy += how.xy * how.z; gl_Position = projectionMatrix * p; }`,
    fragmentShader: 'varying vec2 vAt; varying vec3 vShine; void main() { float r = dot(vAt, vAt); if (r > 1.0) discard; float k = (1.0 - r) * (1.0 - r); gl_FragColor = vec4(vShine * k * (0.12 / (r * 9.0 + 0.12)), 1.0); }' }));
  mesh.renderOrder = 6; mesh.frustumCulled = false; let pops = [], was = false, time = 0;
  return {
    mesh,
    set(places) { const pos = [], how = [], idx = []; places.forEach(([x, y, z, size, kind], i) => { for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(x, y, z); how.push(a, b, size, kind); } idx.push(...[0, 1, 2, 0, 2, 3].map((k) => i * 4 + k)); }); mesh.geometry.dispose(); mesh.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('how', new THREE.Float32BufferAttribute(how, 4)).setIndex(idx); },
    update({ braking, lights, speed = 0 }, dt) {
      time += dt; if (braking && !was && speed > 18) pops = [0.03, 0.11, 0.2, 0.36].filter(() => Math.random() < 0.7).map((t) => time + t + Math.random() * 0.05); was = braking; pops = pops.filter((t) => time < t + 0.07);
      uniforms.power.value.set(lights ? 7 : 0, braking ? 5 : lights ? 0.8 : 0, pops.some((t) => time >= t) ? 5 + Math.random() * 5 : 0);
    },
    dispose() { mesh.geometry.dispose(); mesh.material.dispose(); },
  };
}
// The middle of a lamp on the left and on the right.
const lampsOf = (g, size, kind) => [1, -1].map((side) => { const p = g.attributes.position; let n = 0, x = 0, y = 0, z = 0; for (let i = 0; i < p.count; i++) if (p.getX(i) * side > 0) { n++; x += p.getX(i); y += p.getY(i); z += p.getZ(i); } return [x / n, y / n, z / n, size, kind]; });

// The strip on the windscreen with the car's lettering.
function bannerPicture(look) { const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const g = c.getContext('2d'); g.fillStyle = look.banner ?? '#e9ebed'; g.font = '800 104px "Saira Condensed", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.letterSpacing = '14px'; g.fillText('HYBRIDX', 512, 68); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }

// One car's body and wheels. far: the light version for the others on the track.
const KINDS = ['paint', 'chassis', 'fittings', 'grille', 'cabin', 'glass', 'lens', 'drl', 'tail', 'banner'];
// probe: what the car mirrors, see probe.js; without it the light of the scene. lamps: with glow and flames (out on the circuit).
export async function createShell({ far = false, probe = null, lamps = false } = {}) {
  const phone = globalThis.matchMedia?.('(pointer: coarse)').matches, paint = createPaint({ wide: far || phone ? 2048 : 4096 }), group = new THREE.Group(), wheels = createWheels(far);
  const mats = { paint: paintMaterial(), chassis: solidMaterial('car-solid'), fittings: solidMaterial('car-solid'), grille: grilleMaterial(), cabin: cabinMaterial(), glass: glassMaterial(false), pane: glassMaterial(true), lens: lensMaterial(), drl: new THREE.MeshStandardMaterial({ color: 0xdfe8f2, emissive: 0xe4efff, roughness: 0.15 }), tail: tailMaterial(), banner: new THREE.MeshStandardMaterial({ map: dot(), transparent: true, roughness: 0.4, depthWrite: false }), inside: new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.9, side: THREE.BackSide }) };
  for (const k of ['paint', 'chassis', 'fittings', 'glass', 'lens']) mirrors(mats[k], probe); for (const k of ['rim', 'tyre']) mirrors(wheels.mats[k], probe);
  const mesh = Object.fromEntries(Object.entries(mats).map(([k, m]) => { const o = new THREE.Mesh(new THREE.BufferGeometry(), m); o.castShadow = o.receiveShadow = ['paint', 'chassis', 'fittings'].includes(k); if (k === 'cabin') o.receiveShadow = true; group.add(o); return [k, o]; })); group.add(wheels.group);
  // The skin first: what lies behind it then costs nothing. The cabin last, then what one looks through.
  for (const k of ['fittings', 'chassis', 'grille', 'inside']) mesh[k].renderOrder = 1; wheels.group.traverse((o) => { o.renderOrder = 1; }); mesh.cabin.renderOrder = 2; mesh.glass.renderOrder = mesh.pane.renderOrder = 3; mesh.banner.renderOrder = 4; mesh.lens.renderOrder = 5; mesh.inside.visible = mesh.pane.visible = false;
  const glow = lamps && createGlow(); if (glow) group.add(glow.mesh);
  group.add(paint.mesh);                                                                                             // never drawn here, but compiled with the rest
  mesh.paint.onBeforeRender = (renderer) => { if (paint.paint(renderer)) mats.paint.map = paint.texture; }; let from = false, shapes = null, banner = null;
  const dressUp = () => { mesh.paint.geometry = from ? shapes.inner : shapes.outer; mesh.inside.geometry = shapes.lining; for (const [k, on] of [['inside', from], ['pane', from], ['glass', !from], ['cabin', !from], ['banner', !from]]) mesh[k].visible = on && shapes.has(k); };
  return {
    group, mats, mesh, wheels,
    async set(car) {
      const info = BODIES[car.model], { look } = car, [{ geo, pics, shadow, extras }, common, own] = await Promise.all([load(info.file), load('assets/car/wheel.glb'), load(info.wheel ?? 'assets/car/wheel.glb'), globalThis.document?.fonts?.load('800 40px "Saira Condensed"').catch(() => {})]);
      for (const k of KINDS) { const g = geo[k + (far ? '-far' : '')] ?? geo[k]; mesh[k].visible = !!g;                      // a missing part keeps a shape all the same, or its shader would change
        mesh[k].geometry = g ?? geo.glass; } mesh.pane.geometry = mesh.glass.geometry; const outer = mesh.paint.geometry, whole = far ? outer : geo.paint;
      shapes = { outer: whole, inner: far ? outer : geo.inner, lining: far ? outer : geo.lining, has: (k) => k !== 'banner' || !!geo.banner }; dressUp();
      dress(mats.chassis, pics.chassis); for (const k of ['fittings']) dress(mats[k], pics.glass); for (const k of ['glass', 'pane', 'lens', 'tail']) mats[k].map = pics.glass.base;
      mats.paint.normalMap = pics.paint.normal ?? flat(); mats.paint.userData.u.detail.value = pics.paint.orm; mats.paint.userData.u.metal.value = look.metal ?? 0.25; paint.set(car, whole, info, pics.paint.base);
      banner?.dispose(); mats.banner.map = banner = bannerPicture(look); wheels.set(extras.wheels, common, own, look.rim ?? '#33363b', look.brake ?? '#b3231c');
      if (glow) glow.set([...(geo.drl ? lampsOf(geo.drl, 0.34, 0) : []), ...(geo.tail ? lampsOf(geo.tail, 0.3, 1) : []), ...(info.exhaust ?? []).map((q) => [...q, 0.22, 2])]);
      return { wheels: extras.wheels, eye: extras.eye, shadow };
    },
    lights(state, dt = 0) { const { braking, lights } = state; if (glow) glow.update(state, dt); mats.tail.emissiveIntensity = braking ? 16 : lights ? 3 : 0.2; mats.drl.emissiveIntensity = lights ? 9 : 0.12; },
    // From the driver's seat the panes are clear, the back of the skin is dark, and the cockpit takes the place of the cabin.
    seenFromInside(on) { if (from === on) return; from = on; if (shapes) dressUp(); },
    dispose() { paint.dispose(); wheels.dispose(); if (glow) glow.dispose(); banner?.dispose(); for (const m of Object.values(mats)) m.dispose(); },
  };
}
