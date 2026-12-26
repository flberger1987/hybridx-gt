// Clouds with depth: a layer of air is walked through step by step, with light from the sun and shade from the cloud
// itself. Far too dear for every frame, so it is painted once into a picture of the upper half of the sky, in small tiles
// with a break between them: the page steers real cars meanwhile.
import * as THREE from '../../vendor/three.min.js';
import { random } from './kit.js';
import { ready } from '../ready.js';

const shader = `uniform sampler2D photo, grain; uniform float turn, cover, high, steps, looks; uniform vec2 px; uniform vec2 look; uniform vec3 sunTo, lit, shade, veil; varying vec2 vUv;
  // Noise in three dimensions from one picture: green is red one slice further.
  float n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); vec2 r = textureLod(grain, (i.xy + vec2(37.0, 239.0) * i.z + f.xy + 0.5) / 256.0, 0.0).rg; return mix(r.x, r.y, f.z); }
  const float LOW = 1.15; float top;
  // Kilometres. Flat below, round above; the edges are eaten away by finer noise.
  float dense(vec3 p, float fine) {
    float h = (p.y - LOW) / (top - LOW); if (h < 0.0 || h > 1.0) return 0.0; vec3 q = p * vec3(0.52, 0.8, 0.52) + 11.0;
    float n = n3(q) * 0.56 + n3(q * 2.1 + 3.1) * 0.27 + n3(q * 4.3 + 7.7) * 0.17, field = n3(vec3(p.xz * 0.13 + 5.0, 1.5));
    float d = n + (field - 0.5) * 0.34 - cover - 0.3 * h * h - 0.6 * (1.0 - smoothstep(0.0, 0.09, h)); if (d <= 0.0) return 0.0;
    if (fine > 0.0) d -= ((1.0 - abs(n3(p * 5.3) * 2.0 - 1.0)) * 0.5 + mix(0.12, 1.0 - abs(n3(p * 11.7) * 2.0 - 1.0), fine) * 0.3 + mix(0.5, n3(p * 25.0), fine * fine) * 0.2) * 0.17 * (1.0 - smoothstep(0.1, 0.42, d));
    return clamp(d * 7.0, 0.0, 1.0);
  }
  float lobe(float c, float g) { return (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5) * 0.25; }
  vec3 sky(vec2 at, float jump) {
    float a = (at.x - 0.5) * 6.2831853, e = at.y * 1.5707963; vec3 d = vec3(cos(a) * cos(e), sin(e), sin(a) * cos(e)); top = LOW + high;
    // Nothing below 10 degrees is taken from the photo: its own horizon is another circuit.
    float pe = 0.17 + e * 0.89; vec3 c = textureLod(photo, vec2(fract((a + turn) * 0.15915494 + 0.5), pe * 0.31830989 + 0.5), 0.0).rgb;
    c = min(c, vec3(14.0)); c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, look.y) * look.x;
    float facing = dot(d, sunTo), up = d.y + 0.012;
    // High thin ice clouds, drawn out by the wind.
    vec2 w = d.xz / (up + 0.09); w = vec2(w.x * 0.8 + w.y * 0.6, w.y * 0.8 - w.x * 0.6); float t = n3(vec3(w * vec2(0.7, 1.7), 0.3)) * 0.5 + n3(vec3(w * vec2(1.9, 4.6) + n3(vec3(w * 1.6, 4.0)) * 1.7, 2.3)) * 0.3 + n3(vec3(w * vec2(5.0, 11.0) + n3(vec3(w * 3.0, 9.0)) * 2.0, 5.3)) * 0.2;
    c = mix(c, veil, smoothstep(0.45, 1.0, t) * 0.3);
    float from = LOW / up, to = min(top / up, from + 14.0), len = (to - from) / steps, left = 1.0, deep = 0.0, mass = 0.0; vec3 sum = vec3(0.0);
    float phase = mix(lobe(facing, 0.72), lobe(facing, -0.12), 0.62) * 1.0 + 0.2;
    // Long steps through clear air. At the first bit of cloud one step back, then on in short ones.
    float at_ = from + len * jump, slow = 0.0;
    if (e > 0.02 && from < 42.0) for (int i = 0; i < 160; i++) {
      if (float(i) >= steps * 1.25 || at_ > to || left < 0.015) break;
      vec3 p = d * at_; float detail = clamp(9.0 / at_ - 0.25, 0.05, 1.0), k = dense(p, detail), step_ = slow > 0.0 ? len * 0.25 : len;
      if (k <= 0.0) { slow -= 1.0; at_ += step_; continue; } if (slow <= 0.0) { slow = 6.0; at_ -= len * 0.75; continue; } slow = 6.0;
      float own = 0.0; for (int j = 0; j < 5; j++) { float s = 0.07 * pow(1.75, float(j)); own += dense(p + sunTo * s, j < 2 ? detail : 0.0) * s * 0.8; }
      // Light that has been scattered many times reaches deeper than the direct one.
      float bright = exp(-own * 9.0) + 0.42 * exp(-own * 2.4) + 0.16 * exp(-own * 0.6), h = clamp((p.y - LOW) / (top - LOW), 0.0, 1.0);
      vec3 l = lit * phase * bright * (0.45 + 0.55 * (1.0 - exp(-k * 6.0))) + shade * (0.55 + 0.6 * h); float gone = 1.0 - exp(-k * step_ * 13.0);
      sum += l * left * gone; deep += at_ * left * gone; mass += left * gone; left *= 1.0 - gone; at_ += step_;
    }
    if (mass > 0.0) { float far = exp(-max(deep / mass - 4.0, 0.0) * 0.045); sum = mix(c * (1.0 - left), sum, far); }
    return c * left + sum;
  }
  void main() {
    // Several looks per pixel, each a little beside the other and starting at another depth.
    float dice = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); vec3 c = vec3(0.0);
    for (int i = 0; i < 6; i++) { if (float(i) >= looks) break; float k = (float(i) + 0.5) / looks; c += sky(vUv + (vec2(k, fract(k * 2.618 + 0.3)) - 0.5) * px, fract(dice + float(i) * 0.618)); }
    gl_FragColor = vec4(c / looks, 1.0);
  }`;

function grainPicture() {
  const N = 256, rnd = random(77), a = Uint8Array.from({ length: N * N }, () => rnd() * 256), data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4; data[i] = a[y * N + x]; data[i + 1] = a[(y + 239) % N * N + (x + 37) % N]; data[i + 3] = 255; }
  const t = new THREE.DataTexture(data, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

// width: of the picture around the whole horizon. Returns paint(sky settings) -> texture: u around, v from the horizon up.
export function createClouds(renderer, { width = 4096, steps = 96, looks = 5 } = {}) {
  let quad = null; const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), pause = () => new Promise((done) => setTimeout(done, 4));
  // Waits until the graphics chip is through with what it was given, without holding up the page. Returns how often it had to ask.
  async function drawn() { const gl = renderer.getContext(), f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); let looked = 0; while (looked++ < 400) { await pause(); if (gl.clientWaitSync(f, 0, 0) !== gl.TIMEOUT_EXPIRED) break; } gl.deleteSync(f); return looked; }
  return async function paint({ photo, turn, sun, look, cover, high, lit, shade, veil }) {
    const target = new THREE.WebGLRenderTarget(width, width / 4, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping });
    if (!quad) {
      const uniforms = Object.fromEntries(Object.entries({ photo, grain: grainPicture(), turn, cover, high, steps, looks, px: new THREE.Vector2(1 / width, 4 / width), look: new THREE.Vector2(), sunTo: new THREE.Vector3(), lit: new THREE.Color(), shade: new THREE.Color(), veil: new THREE.Color() }).map(([k, value]) => [k, { value }]));
      quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: shader, depthTest: false, depthWrite: false, toneMapped: false })); quad.frustumCulled = false;
      await ready(renderer, quad, camera, { targets: [target] });
    }
    const tiles = [], w = 512, h = 256, u = quad.material.uniforms; for (let y = 0; y < target.height; y += h) for (let x = 0; x < target.width; x += w) tiles.push([x, y]);
    for (const [x, y] of tiles) {
      u.photo.value = photo; u.turn.value = turn; u.cover.value = cover; u.high.value = high; u.look.value.set(...look); u.sunTo.value.copy(sun); u.lit.value.setRGB(...lit); u.shade.value.setRGB(...shade); u.veil.value.setRGB(...veil);
      target.scissorTest = true; target.scissor.set(x, y, w, h); const was = renderer.getRenderTarget(), auto = renderer.autoClear; renderer.autoClear = false; renderer.setRenderTarget(target); renderer.render(quad, camera); renderer.setRenderTarget(was); renderer.autoClear = auto;
      if (await drawn() > 25 && u.looks.value > 1) { u.looks.value = Math.max(1, u.looks.value - 2); u.steps.value = Math.max(28, u.steps.value * 0.6); }     // a slow chip takes fewer steps
    }
    return target.texture;
  };
}
