// From the 3D scenes to the picture on screen: world with 4x smoothed edges -> shade in corners, a little blur from
// movement and from the lens -> the car on top -> light that spills over -> exposure, film curve, grain -> last edges.
// Every step has a price, so weak devices drop them one by one (weaker()).
import * as THREE from '../vendor/three.min.js';

const QUAD = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const NOISE = 'float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }';
const pass = (uniforms, fragmentShader, extra) => new THREE.ShaderMaterial({ uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])), vertexShader: QUAD, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...extra });

// Shade where surfaces meet, from the depth picture, at half size. Radius in metres, fades out with distance.
const shadeShader = `uniform highp sampler2D depth; uniform vec2 px; uniform vec4 lens; uniform vec2 range; varying vec2 vUv; ${NOISE}
  float far(vec2 uv) { float z = texture2D(depth, uv).r * 2.0 - 1.0; return 2.0 * range.x * range.y / (range.y + range.x - z * (range.y - range.x)); }
  vec3 at(vec2 uv) { uv = (floor(uv / px) + 0.5) * px; float d = far(uv);      // the middle of a pixel, or flat ground gets stripes
     return vec3((uv * 2.0 - 1.0) * lens.xy * d, -d); }
  void main() {
    vec2 o = vUv - 0.5 * px; vec3 p = at(o); float d = -p.z; if (d > 46.0) { gl_FragColor = vec4(1.0); return; }
    vec3 r = at(o + vec2(px.x, 0.0)) - p, l = p - at(o - vec2(px.x, 0.0)), t = at(o + vec2(0.0, px.y)) - p, b = p - at(o - vec2(0.0, px.y));
    vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
    float turn = ign(gl_FragCoord.xy) * 6.2831853, R = 0.9, sum = 0.0; vec2 reach = min(R / (d * lens.xy * 2.0), vec2(0.16));
    for (int i = 0; i < 10; i++) {
      float f = (float(i) + 0.6) / 10.0, a = turn + float(i) * 2.399963; vec2 uv = o + vec2(cos(a), sin(a)) * reach * f;
      vec3 v = at(uv) - p; float vv = dot(v, v), vn = dot(v, n) - 0.012 - d * 0.0012;
      sum += max(vn, 0.0) / (vv + 0.02) * smoothstep(R * R * 1.6, 0.0, vv);
    }
    gl_FragColor = vec4(clamp(1.0 - sum * 0.17 * smoothstep(46.0, 22.0, d), 0.0, 1.0), clamp(d / 90.0, 0.0, 1.0), 0.0, 1.0);
  }`;
const softShader = `uniform sampler2D tex; uniform vec2 px; varying vec2 vUv;
  void main() { vec2 c = texture2D(tex, vUv).rg; float s = 0.0, w = 0.0;
    for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) { vec2 q = texture2D(tex, vUv + (vec2(x, y) + 0.5) * px).rg; float k = 1.0 / (0.02 + abs(q.g - c.g) * 30.0 / (c.g + 0.05)); s += q.r * k; w += k; }
    gl_FragColor = vec4(s / w, c.g, 0.0, 1.0); }`;
// World picture + shade + blur along the way every point moved since the last frame + blur of what lies in front of or
// behind the sharp distance (cameras with a long lens). The car comes later and stays sharp. Hands the depth on to it.
const joinShader = `uniform sampler2D tex, shade; uniform highp sampler2D depth; uniform mat4 back; uniform vec2 size; uniform vec4 lens; uniform float shaded, moved, keep; varying vec2 vUv; ${NOISE}
  float soft(float z) { float d = 2.0 * lens.x * lens.y / (lens.y + lens.x - (z * 2.0 - 1.0) * (lens.y - lens.x)); return lens.w * clamp((d - lens.z) / d, -1.0, 1.0); }      // blur in pixels, < 0 in front
  void main() {
    float z = texture2D(depth, vUv).r; vec3 c = texture2D(tex, vUv).rgb;
    vec2 v = vec2(0.0); float len = 0.0;
    if (moved > 0.0) { vec4 q = back * vec4(vec3(vUv, z) * 2.0 - 1.0, 1.0); v = (vUv - (q.xy / q.w * 0.5 + 0.5)) * moved; len = length(v * size); v *= min(1.0, 0.012 * size.x / max(len, 1e-4)); }
    float own = lens.w > 0.0 ? soft(z) : 0.0, wide = abs(own);
    if (wide > 0.7) {
      float j = ign(gl_FragCoord.xy), w = 1.0;
      for (int i = 0; i < 26; i++) {
        float f = (float(i) + j) / 26.0, a = float(i) * 2.399963; vec2 o = vec2(cos(a), sin(a)) * sqrt(f) * wide, at = vUv + o / size + v * (fract(f * 7.0 + j) - 0.5);
        float near = own > 0.0 ? smoothstep(-0.2, 0.8, abs(soft(texture2D(depth, at).r)) - length(o) * 0.75) : 1.0; c += texture2D(tex, at).rgb * near; w += near;      // nothing sharp runs into the blur
      } c /= w;
    } else if (len > 1.2) { float j = ign(gl_FragCoord.xy); for (int i = 1; i < 8; i++) c += texture2D(tex, vUv - v * ((float(i) + j) / 8.0 - 0.5)).rgb; c /= 8.0; }
    if (shaded > 0.0) c *= mix(1.0, texture2D(shade, vUv).r, shaded);
    gl_FragColor = vec4(c, 1.0); gl_FragDepth = keep > 0.5 ? z : 1.0;
  }`;
const downShader = `uniform sampler2D tex; uniform vec2 px; uniform float first; varying vec2 vUv;
  vec3 t(float x, float y) { vec3 c = texture2D(tex, vUv + vec2(x, y) * px).rgb; return first > 0.5 ? min(c, vec3(24.0)) : c; }
  float w(vec3 c) { return first > 0.5 ? 1.0 / (1.0 + max(c.r, max(c.g, c.b))) : 1.0; }
  void main() {
    vec3 a = (t(-1.0, -1.0) + t(1.0, -1.0) + t(-1.0, 1.0) + t(1.0, 1.0)) * 0.25, b = (t(-2.0, -2.0) + t(0.0, -2.0) + t(-2.0, 0.0) + t(0.0, 0.0)) * 0.25, c = (t(2.0, -2.0) + t(0.0, -2.0) + t(2.0, 0.0) + t(0.0, 0.0)) * 0.25;
    vec3 d = (t(-2.0, 2.0) + t(0.0, 2.0) + t(-2.0, 0.0) + t(0.0, 0.0)) * 0.25, e = (t(2.0, 2.0) + t(0.0, 2.0) + t(2.0, 0.0) + t(0.0, 0.0)) * 0.25;
    float wa = w(a) * 4.0, wb = w(b), wc = w(c), wd = w(d), we = w(e); gl_FragColor = vec4((a * wa + b * wb + c * wc + d * wd + e * we) / (wa + wb + wc + wd + we), 1.0);
  }`;
const upShader = `uniform sampler2D tex; uniform vec2 px; uniform float part; varying vec2 vUv;
  void main() { vec3 c = texture2D(tex, vUv).rgb * 4.0; vec2 o = px;
    c += (texture2D(tex, vUv + vec2(o.x, 0.0)).rgb + texture2D(tex, vUv - vec2(o.x, 0.0)).rgb + texture2D(tex, vUv + vec2(0.0, o.y)).rgb + texture2D(tex, vUv - vec2(0.0, o.y)).rgb) * 2.0;
    c += texture2D(tex, vUv + o).rgb + texture2D(tex, vUv - o).rgb + texture2D(tex, vUv + vec2(o.x, -o.y)).rgb + texture2D(tex, vUv + vec2(-o.x, o.y)).rgb; gl_FragColor = vec4(c / 16.0 * part, 1.0); }`;
// Film curve after Hajime Uchimura and others (Polyphony Digital, SIGGRAPH 2025): straight in the middle, so light and shade
// keep their true distance; a short toe for deep blacks and a long shoulder for the sky. Every channel on its own makes
// bright colours pale but turns their hue; half of it is taken back in a space where hue is a direction (OKLab).
const finishShader = `uniform sampler2D tex, spill; uniform float exposure, spilled, time, vignette; uniform vec3 warm; varying vec2 vUv; ${NOISE}
  const float PEAK = 2.5, LINE = 1.11, K = 0.7413, MID = 0.538;
  vec3 curve(vec3 x) {
    vec3 low = mix(MID * pow(x / MID, vec3(1.28)), x, smoothstep(0.0, MID, x)), high = PEAK * (0.444 + K) - PEAK * K * exp((0.444 - x / PEAK) / K);
    return mix(low, high, step(LINE, x)) / PEAK;
  }
  const mat3 toCone = mat3(0.4122, 0.2119, 0.0883, 0.5363, 0.6807, 0.2817, 0.0514, 0.1074, 0.6300), fromCone = mat3(4.0767, -1.2685, -0.0042, -3.3077, 2.6098, -0.7034, 0.2310, -0.3413, 1.7076);
  const mat3 toLab = mat3(0.2105, 1.9780, 0.0259, 0.7936, -2.4286, 0.7828, -0.0041, 0.4506, -0.8087), fromLab = mat3(1.0, 1.0, 1.0, 0.3963, -0.1056, -0.0895, 0.2158, -0.0639, -1.2915);
  vec3 film(vec3 c) {
    vec3 bent = curve(c), a = toLab * pow(toCone * (c / PEAK) + 1e-7, vec3(1.0 / 3.0)), b = toLab * pow(toCone * bent + 1e-7, vec3(1.0 / 3.0));
    a.yz *= b.x / max(a.x, 1e-4) * (1.0 - smoothstep(0.85, 1.5, a.x)); vec3 same = fromLab * vec3(b.x, a.yz); same = fromCone * (same * same * same);
    return clamp(mix(bent, same, 0.5), 0.0, 1.0);
  }
  void main() {
    vec3 c = texture2D(tex, vUv).rgb; if (spilled > 0.0) c = mix(c, texture2D(spill, vUv).rgb * 0.244, spilled);
    vec2 d = vUv - 0.5; c *= warm * exposure * (1.0 - vignette * smoothstep(0.3, 0.9, length(d)));
    c = film(c); c = mix(1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308))));
    c += (ign(gl_FragCoord.xy + fract(time * 7.3) * 191.0) - 0.5) * 0.012; gl_FragColor = vec4(c, 1.0);
  }`;
// Edges that are still hard after the film curve (dark against sky). After FXAA by Timothy Lottes, the short form.
const edgeShader = `uniform sampler2D tex; uniform vec2 px; varying vec2 vUv;
  void main() {
    vec3 L = vec3(0.299, 0.587, 0.114), m = texture2D(tex, vUv).rgb; float a = dot(texture2D(tex, vUv + vec2(-1.0, -1.0) * px).rgb, L), b = dot(texture2D(tex, vUv + vec2(1.0, -1.0) * px).rgb, L), c = dot(texture2D(tex, vUv + vec2(-1.0, 1.0) * px).rgb, L), d = dot(texture2D(tex, vUv + px).rgb, L), e = dot(m, L);
    float lo = min(e, min(min(a, b), min(c, d))), hi = max(e, max(max(a, b), max(c, d))); if (hi - lo < max(0.06, hi * 0.15)) { gl_FragColor = vec4(m, 1.0); return; }
    vec2 dir = vec2(-((a + b) - (c + d)), (a + c) - (b + d)); float r = max((a + b + c + d) * 0.03125, 0.0078125); dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + r), -6.0, 6.0) * px;
    vec3 A = 0.5 * (texture2D(tex, vUv + dir * (1.0 / 3.0 - 0.5)).rgb + texture2D(tex, vUv + dir * (2.0 / 3.0 - 0.5)).rgb), B = A * 0.5 + 0.25 * (texture2D(tex, vUv - dir * 0.5).rgb + texture2D(tex, vUv + dir * 0.5).rgb);
    float l = dot(B, L); gl_FragColor = vec4(l < lo || l > hi ? A : B, 1.0);
  }`;

export function createPicture(renderer, { software = false, phone = false } = {}) {
  const half = THREE.HalfFloatType, samples = software ? 0 : 4, linear = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
  const world = new THREE.WebGLRenderTarget(4, 4, { type: half, samples, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
  const frame = new THREE.WebGLRenderTarget(4, 4, { type: half, samples, resolveDepthBuffer: false }), print = new THREE.WebGLRenderTarget(4, 4, linear);
  const shades = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, { ...linear, format: THREE.RGFormat })), spills = [0, 1, 2, 3, 4].map(() => new THREE.WebGLRenderTarget(4, 4, { ...linear, type: half }));
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false;
  const m = {
    shade: pass({ depth: world.depthTexture, px: new THREE.Vector2(), lens: new THREE.Vector4(), range: new THREE.Vector2() }, shadeShader),
    soft: pass({ tex: shades[0].texture, px: new THREE.Vector2() }, softShader),
    join: pass({ tex: world.texture, shade: shades[1].texture, depth: world.depthTexture, back: new THREE.Matrix4(), size: new THREE.Vector2(), lens: new THREE.Vector4(), shaded: 0, moved: 0, keep: 0 }, joinShader, { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth }),
    down: pass({ tex: null, px: new THREE.Vector2(), first: 0 }, downShader),
    up: pass({ tex: null, px: new THREE.Vector2(), part: 1 }, upShader, { blending: THREE.AdditiveBlending, transparent: true }),
    finish: pass({ tex: frame.texture, spill: spills[0].texture, exposure: 1, spilled: 0, time: 0, vignette: 0.32, warm: new THREE.Vector3(1, 1, 1) }, finishShader),
    edge: pass({ tex: print.texture, px: new THREE.Vector2() }, edgeShader),
  };
  const draw = (material, to, clear = true) => { quad.material = material; renderer.setRenderTarget(to); const auto = renderer.autoClear; renderer.autoClear = clear; renderer.render(quad, camera); renderer.autoClear = auto; };
  // What is switched on. A phone starts without the corner shade.
  const on = { shade: !software && !phone, focus: !software && !phone, move: !software, spill: !software, edge: !software && !phone };
  const last = new THREE.Matrix4(), now = new THREE.Matrix4(); let fresh = true, w = 4, h = 4;

  return {
    on, world, frame,
    // For the first picture: every step with the target it draws to. compile(scene, camera, target)
    prepare(compile) { for (const [k, to] of [['shade', shades[0]], ['soft', shades[1]], ['join', frame], ['down', spills[0]], ['up', spills[0]], ['finish', print], ['edge', null]]) compile(new THREE.Mesh(quad.geometry, m[k]), camera, to); },
    setSize(width, height, ratio) {
      w = Math.max(4, Math.round(width * ratio)); h = Math.max(4, Math.round(height * ratio)); const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2);
      world.setSize(w, h); frame.setSize(w, h); print.setSize(w, h); shades.forEach((t) => t.setSize(hw, hh)); spills.forEach((t, i) => t.setSize(Math.max(2, hw >> i), Math.max(2, hh >> i)));
      m.shade.uniforms.px.value.set(1 / w, 1 / h); m.soft.uniforms.px.value.set(1 / hw, 1 / hh); m.join.uniforms.size.value.set(w, h); m.edge.uniforms.px.value.set(1 / w, 1 / h); fresh = true;
    },
    cut() { fresh = true; },                                                // the camera jumped: no blur from there to here
    look({ exposure, warm }) { m.finish.uniforms.exposure.value = exposure; m.finish.uniforms.warm.value.set(...warm); },
    // Drops the next most expensive step. false: nothing left to drop.
    weaker() { for (const k of ['focus', 'shade', 'move', 'edge', 'spill']) if (on[k]) { on[k] = false; return true; } return false; },
    // movers: other cars are drawn after the blur, they move along (layer 3 of the scene).
    // hidden: the car can disappear behind parts of the world (outside views). crisp: leave small writing alone (cockpit).
    render(scene, view, carScene, carView, { dt, time, spill, movers, hidden, crisp }) {
      renderer.setRenderTarget(world); renderer.render(scene, view);
      if (on.shade) {
        const t = Math.tan(view.fov * Math.PI / 360); m.shade.uniforms.lens.value.set(t * view.aspect, t, 0, 0); m.shade.uniforms.range.value.set(view.near, view.far); draw(m.shade, shades[0]); draw(m.soft, shades[1]);
      }
      now.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse); const u = m.join.uniforms;
      if (fresh) last.copy(now); u.back.value.copy(now).invert().premultiply(last); last.copy(now);
      u.moved.value = on.move && !fresh && dt > 0.002 ? Math.min(1, 0.006 / dt) : 0; u.shaded.value = on.shade ? 0.85 : 0; u.keep.value = hidden || movers ? 1 : 0; fresh = false; const focus = on.focus && view.userData.focus; u.lens.value.set(view.near, view.far, focus?.at ?? 1, focus ? focus.blur * h / 1080 : 0);
      draw(m.join, frame); const auto = renderer.autoClear; renderer.autoClear = false;
      if (movers) { const shadows = renderer.shadowMap; view.layers.set(3); shadows.autoUpdate = false; renderer.render(scene, view); shadows.autoUpdate = true; view.layers.set(0); }
      if (!hidden) renderer.clearDepth(); renderer.render(carScene, carView); renderer.autoClear = auto;
      m.finish.uniforms.spilled.value = on.spill ? spill : 0; m.finish.uniforms.time.value = time;
      if (on.spill) {
        let from = frame; spills.forEach((t, i) => { m.down.uniforms.tex.value = from.texture; m.down.uniforms.px.value.set(1 / from.width, 1 / from.height); m.down.uniforms.first.value = i ? 0 : 1; draw(m.down, t); from = t; });
        for (let i = spills.length - 1; i > 0; i--) { m.up.uniforms.tex.value = spills[i].texture; m.up.uniforms.px.value.set(1 / spills[i].width, 1 / spills[i].height); m.up.uniforms.part.value = 0.9; draw(m.up, spills[i - 1], false); }
      }
      if (on.edge && !crisp) { draw(m.finish, print); draw(m.edge, null); } else draw(m.finish, null);
    },
  };
}
