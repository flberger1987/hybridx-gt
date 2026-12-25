// The surfaces of the cockpit: one material for everything matt and one for lacquered carbon, both read colour, roughness,
// metal, shade and structure from the vertices (kit.js). Plus the sheet for all printed signs.
import * as THREE from '../../vendor/three.min.js';

// Skins shared by the parts. Dark, but never black: black has no shape.
export const SKIN = {
  suede: { c: 0x303031, r: 0.96, s: 'suede' }, pad: { c: 0x343537, r: 0.92, s: 'rubber' }, plastic: { c: 0x26272a, r: 0.58 }, shell: { c: 0x1d1e21, r: 0.52 }, hole: { c: 0x050506, r: 1 }, rubber: { c: 0x19191b, r: 0.88, s: 'rubber' },
  carbon: { c: 0x292a2c, r: 0.42, s: 'carbon', gloss: true }, carbonMatt: { c: 0x2f3135, r: 0.6, s: 'carbon' }, black: { c: 0x1a1b1d, r: 0.42, m: 0.55, s: 'metal' }, alu: { c: 0x8c9095, r: 0.38, m: 0.92, s: 'metal' }, steel: { c: 0x6d7074, r: 0.34, m: 0.95, s: 'metal' },
  floor: { c: 0x101113, r: 0.9 }, web: { c: 0x541a1c, r: 0.85, s: 'web' }, webBlack: { c: 0x1c1d1f, r: 0.85, s: 'web' }, tie: { c: 0x0e0e0f, r: 0.5 }, cable: { c: 0x161618, r: 0.75, s: 'web' },
};
// Button caps: colours as printed plastic, not as light.
export const CAP = { red: 0x7d2a27, amber: 0x9a732c, green: 0x33594a, blue: 0x2f4d6c, white: 0x9c9d99, grey: 0x4d5054, black: 0x232427 };

// ---- Structures ----
// Seven small pictures in one texture. Red: brightness, green: roughness (128 = unchanged), blue and alpha: slope across and up.
const N = 256;
function structures() {
  const data = new Uint8Array(N * N * 4 * 7), rnd = new Float32Array(65536); let s = 7; for (let i = 0; i < rnd.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; rnd[i] = s / 2 ** 32; }
  const at = (x, y, n, seed) => rnd[(((y % n + n) % n) * 257 + ((x % n + n) % n) * 31 + seed * 977) & 65535];
  const noise = (x, y, n, seed) => { const X = x * n, Y = y * n, i = Math.floor(X), k = Math.floor(Y), u = X - i, v = Y - k, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (at(i, k, n, seed) * (1 - a) + at(i + 1, k, n, seed) * a) * (1 - b) + (at(i, k + 1, n, seed) * (1 - a) + at(i + 1, k + 1, n, seed) * a) * b; };
  const height = new Float32Array(N * N);
  const layer = (l, bump, f) => {                                    // f -> [brightness, roughness, height]
    const o = l * N * N * 4; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, [a, r, h] = f(x / N, y / N); data[o + i * 4] = a * 128; data[o + i * 4 + 1] = r * 128; height[i] = h; }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, dx = height[y * N + ((x + 1) % N)] - height[y * N + ((x + N - 1) % N)], dy = height[((y + 1) % N) * N + x] - height[((y + N - 1) % N) * N + x]; data[o + i * 4 + 2] = Math.max(0, Math.min(255, 128 - dx * bump * 127)); data[o + i * 4 + 3] = Math.max(0, Math.min(255, 128 - dy * bump * 127)); }
  };
  layer(0, 0.45, (x, y) => { const h = noise(x, y, 88, 1) * 0.6 + noise(x, y, 44, 2) * 0.4; return [0.94 + h * 0.12, 0.92 + h * 0.16, h]; });
  layer(1, 1.1, (x, y) => { const nap = noise(x, y, 5, 3) * 0.6 + noise(x, y, 11, 4) * 0.4, h = noise(x, y, 120, 5) * 0.6 + noise(x, y, 63, 6) * 0.4; return [0.7 + nap * 0.3 + h * 0.3, 1, h]; });
  // Twill 2/2: threads of 2.2 mm, over two, under two.
  const o = 2 * N * N * 4, T = 16;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const X = x / N * T, Y = y / N * T, i = Math.floor(X), k = Math.floor(Y), up = (i + k) % 4 < 2, [a, b, m, q] = up ? [X - i, Y - k, i, k] : [Y - k, X - i, k, i];
    const place = ((m + q) % 4 + (up ? 0 : 2)) % 4 % 2 + b, across = (a - 0.5) * 2, bow = (place / 2 - 0.5) * 0.3, fibre = 0.9 + 0.2 * rnd[(Math.floor(a * 16) * 13 + m * 71 + (up ? 0 : 500)) & 65535], edge = Math.max(0, Math.abs(across) - 0.8) * 2.2, own = 0.92 + 0.16 * at(m, q >> 1, 64, up ? 11 : 12);
    const p = o + (y * N + x) * 4, n = [across * 0.13, bow]; data[p] = Math.max(0, (up ? 1.1 : 0.9) * fibre * own * (1 - edge * 0.35) * 128); data[p + 1] = (up ? 0.95 : 1.05) * 128; data[p + 2] = 128 + (up ? n[0] : n[1]) * 127; data[p + 3] = 128 + (up ? n[1] : n[0]) * 127;
  }
  layer(3, 0.1, (x, y) => { const big = noise(x, y, 4, 13) * 0.55 + noise(x, y, 9, 14) * 0.3 + noise(x, y, 23, 15) * 0.15, h = noise(x, y, 40, 16) * 0.5; return [0.96 + big * 0.08, 0.8 + big * 0.4, h]; });
  layer(4, 1.6, (x, y) => { const h = noise(x, y, 64, 17); return [0.9 + h * 0.2, 1, h]; });
  layer(5, 1.2, (x, y) => { const a = x * 16, b = y * 32, z = (a + (Math.floor(b) % 2 ? 0.5 : 0)) % 1, h = Math.sin(z * Math.PI) * Math.sin((b % 1) * Math.PI); return [0.6 + h * 0.6, 1, h]; });
  layer(6, 0.12, (x, y) => { const h = noise(x, y, 128, 18) * 0.7 + noise(x * 0.25, y, 64, 19) * 0.3; return [0.97 + h * 0.06, 0.93 + h * 0.14, h]; });
  const t = new THREE.DataArrayTexture(data, N, N, 7); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

// print: a picture that is laid on as well, by a second set of coordinates; where it is empty there is nothing.
function fromVertices(material, pictures, print = null) {
  material.onBeforeCompile = (s) => {
    s.uniforms.structure = { value: pictures }; if (print) s.uniforms.print = print;
    s.vertexShader = `${print ? 'attribute vec2 uv1; varying vec2 vPrint;' : ''} attribute vec4 tint, surf; varying vec4 vTint; varying vec3 vSurf; varying vec2 vMetric; flat varying float vLayer;\n${s.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>\n${print ? 'vPrint = uv1;' : ''} vTint = vec4(pow(tint.rgb, vec3(2.2)), tint.a); vSurf = surf.xyz; vMetric = uv; vLayer = floor(surf.w * 255.0 + 0.5);`)}`;
    const swap = { map_fragment: `vec4 st = texture(structure, vec3(vMetric, vLayer)); float worn = texture(structure, vec3(vMetric * 0.13 + 0.31, 3.0)).g * 2.0;
        // Weave finer than the pixels fades out, else it shows as false stripes.
        if (vLayer == 2.0) st = mix(st, vec4(0.5, 0.5, 0.502, 0.502), 0.92 * smoothstep(0.22, 0.6, 16.0 * max(length(dFdx(vMetric)), length(dFdy(vMetric)))));
        diffuseColor.rgb = vTint.rgb * st.r * 2.0 * mix(0.88, 1.12, worn - 0.5);
        ${print ? 'vec4 ink = texture2D(print, vPrint, -0.7); if (ink.a < 0.45) discard; diffuseColor.rgb *= pow(ink.rgb, vec3(2.2)); totalInk = diffuseColor.rgb * 0.1;' : ''}`,
      roughnessmap_fragment: 'float roughnessFactor = clamp(vSurf.y * st.g * 2.0 * mix(0.84, 1.16, worn - 0.5), 0.06, 1.0);',
      metalnessmap_fragment: 'float metalnessFactor = vSurf.z;',
      normal_fragment_maps: `{ vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vMetric), s1 = dFdy(vMetric);
        vec3 a = cross(q1, normal), b = cross(normal, q0), t = a * s0.x + b * s1.x, u = a * s0.y + b * s1.y; float d = max(dot(t, t), dot(u, u)), k = d == 0.0 ? 0.0 : inversesqrt(d); vec2 h = st.ba * 2.0 - 1.004;
        normal = normalize(normal + (t * h.x + u * h.y) * k);
        if (vLayer == 1.0) diffuseColor.rgb *= 1.0 + 1.3 * pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.0); }`,   // the fibres of suede catch light at the rim
      emissivemap_fragment: `totalEmissiveRadiance += vTint.rgb * vTint.a * ${print ? '0.0 + totalInk' : '4.0'};`,
      aomap_fragment: `float ambientOcclusion = vSurf.x; reflectedLight.indirectDiffuse *= ambientOcclusion * vec3(2.2, 2.1, 1.95);
        #if defined( USE_CLEARCOAT )
          clearcoatSpecularIndirect *= ambientOcclusion * ambientOcclusion;
        #endif
        #if defined( USE_ENVMAP ) && defined( STANDARD )
          reflectedLight.indirectSpecular *= computeSpecularOcclusion(saturate(dot(geometryNormal, geometryViewDir)), ambientOcclusion, material.roughness);
        #endif` };
    let f = s.fragmentShader; for (const [k, code] of Object.entries(swap)) f = f.replace(`#include <${k}>`, code);
    s.fragmentShader = `${print ? 'uniform sampler2D print; varying vec2 vPrint; vec3 totalInk;' : ''} uniform highp sampler2DArray structure; varying vec4 vTint; varying vec3 vSurf; varying vec2 vMetric; flat varying float vLayer;\n${f}`;
  };
  material.customProgramCacheKey = () => (print ? 'cockpit-print' : 'cockpit');
  return material;
}

export function createSkins(atlas) {
  const pictures = structures(), print = { value: null };
  return {
    main: fromVertices(new THREE.MeshStandardMaterial(), pictures),
    gloss: fromVertices(new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.1 }), pictures),
    print: fromVertices(new THREE.MeshStandardMaterial({ polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), pictures, print), setPrint(t) { print.value = t; },
    signs: atlas.material,
  };
}

// ---- Signs ----
// One picture for all print. Drawn again when the typeface has arrived.
export const FONT = (px, w = 600) => `${w} ${px}px "Saira Condensed", "Arial Narrow", sans-serif`;
export function createAtlas(W = 2048, H = 1024, perMetre = 3900) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.anisotropy = 16; t.premultiplyAlpha = true; t.colorSpace = THREE.NoColorSpace;
  let jobs = [], x = 0, y = 0, row = 0;
  // The print glows a little, like lit panels do: readable in the shade too.
  const material = new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  material.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'vec4 ink = texture2D(map, vMapUv); diffuseColor = vec4(pow(ink.rgb / max(ink.a, 0.004), vec3(2.2)), ink.a);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * 0.16;').replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= 0.5; reflectedLight.indirectSpecular *= 0.2;'); };
  const paint = (j) => { g.save(); g.beginPath(); g.rect(j.x, j.y, j.w, j.h); g.clip(); g.clearRect(j.x, j.y, j.w, j.h); g.translate(j.x + j.w / 2, j.y + j.h / 2); g.scale(perMetre / 1000, perMetre / 1000); g.textAlign = 'center'; g.textBaseline = 'middle'; j.draw(g, j.mw, j.mh); g.restore(); };
  return {
    material,
    clear() { jobs = []; x = y = row = 0; g.clearRect(0, 0, W, H); },
    place(mw, mh, draw) {
      const w = Math.ceil(mw * perMetre), h = Math.ceil(mh * perMetre); if (x + w > W) { x = 0; y += row + 4; row = 0; } if (y + h > H) console.warn('cockpit: sign sheet full');
      const j = { x, y, w, h, mw: mw * 1000, mh: mh * 1000, draw }; x += w + 4; row = Math.max(row, h); jobs.push(j); paint(j); t.needsUpdate = true;
      return [j.x / W, 1 - j.y / H, (j.x + w) / W, 1 - (j.y + h) / H];
    },
    redraw() { jobs.forEach(paint); t.needsUpdate = true; },
    get used() { return (y + row) / H; },
  };
}
