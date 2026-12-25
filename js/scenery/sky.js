// The sky: the upper half of the sky photo, drifting clouds, and towards the horizon the same haze the land fades into.
// The photo's own horizon (another circuit) stays hidden. The light on everything comes from this sky as well.
import * as THREE from '../../vendor/three.min.js';
import { haze, hazeUniforms, HAZE_GLSL, HAZE_UNIFORMS } from './kit.js';

// azimuth: where the sun stands (rad, 0 = straight ahead at the start line, clockwise). up: lowest useful height of the sun.
// photo: brightness and saturation of the photo. air, glow: colour of the haze and what the sun adds to it.
// land, wood: what the car's paint mirrors from the ground and from the trees around.
export const SKIES = {
  day: { file: 'day', azimuth: 2.2, up: 0.6, photo: [1.5, 0.8], air: [0.6, 0.72, 0.86], glow: [0.6, 0.52, 0.4], thick: 0.001, cloud: [[1.75, 1.72, 1.68], [0.8, 0.87, 0.98], 0.565],
         sunColour: 0xfff1e0, sun: 5.4, env: 0.92, land: [0.13, 0.135, 0.11], wood: [0.05, 0.065, 0.04], exposure: 1.2, warm: [1.02, 1, 0.97], fill: 0.9, lamps: 0, spill: 0.05 },
  evening: { file: 'sunset', azimuth: 0.62, up: 0.29, photo: [0.78, 0.92], air: [0.4, 0.4, 0.47], glow: [2.6, 1.35, 0.55], thick: 0.0017, cloud: [[1.9, 1.12, 0.72], [0.34, 0.36, 0.47], 0.57],
             sunColour: 0xffca8a, sun: 7.2, env: 0.72, land: [0.09, 0.08, 0.07], wood: [0.04, 0.038, 0.03], exposure: 1.05, warm: [0.99, 1, 1.02], fill: 1.1, lamps: 1, spill: 0.09 },
};

// The direction to the sun in a sky photo: its brightest pixel.
function findSun(texture) {
  const { data, width, height } = texture.image; let best = -1, at = 0;
  for (let i = 0; i < width * height * 4; i += 4) { const v = data[i] + data[i + 1] + data[i + 2]; if (v > best) { best = v; at = i / 4; } }
  const u = ((at % width) + 0.5) / width, v = (Math.floor(at / width) + 0.5) / height;
  return { around: (u - 0.5) * 2 * Math.PI, height: (0.5 - v) * Math.PI };
}

const photos = {};
export const loadSky = (name) => (photos[name] ??= new THREE.HDRLoader().loadAsync(`assets/sky/${SKIES[name].file}.hdr`).then((texture) => ({ texture, ...findSun(texture) })));

export function createSky(renderer, noise) {
  const uniforms = {
    photo: { value: null }, turn: { value: 0 }, look: { value: new THREE.Vector2(1, 1) }, noise: { value: noise }, time: { value: 0 }, mirror: { value: 0 }, cover: { value: 0.5 },
    lit: { value: new THREE.Color() }, shade: { value: new THREE.Color() }, land: { value: new THREE.Color() }, wood: { value: new THREE.Color() }, ...hazeUniforms(),
  };
  const material = new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false, toneMapped: false,
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `uniform sampler2D photo, noise; uniform float turn, time, mirror, cover; uniform vec2 look; uniform vec3 lit, shade, land, wood; varying vec3 vDir; ${HAZE_UNIFORMS} ${HAZE_GLSL}
      float field(vec2 p) { vec2 q = p + (texture2D(noise, p * 0.9).rg - 0.5) * 0.035; return texture2D(noise, q).r * 0.5 + texture2D(noise, q * 2.7 + 0.31).r * 0.27 + texture2D(noise, q * 6.1 + 0.7).g * 0.15 + texture2D(noise, q * 15.0).g * 0.08; }
      void main() {
        vec3 d = normalize(vDir); float h = d.y;
        // Nothing below 10 degrees is taken from the photo.
        float e = asin(clamp(h, -1.0, 1.0)); e = 0.17 + max(e, 0.0) * 0.89;
        float a = atan(d.z, d.x) + turn;
        vec3 c = textureLod(photo, vec2(fract(a * 0.15915494 + 0.5), e * 0.31830989 + 0.5), 0.0).rgb;
        c = min(c, vec3(mirror > 0.5 ? 5.0 : 14.0)); c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, look.y) * look.x;
        if (h > 0.01) {
          vec2 p = d.xz / (h + 0.11) * 0.055 + vec2(time * 0.0004, time * 0.00015);
          float n = field(p), k = smoothstep(cover, cover + 0.13, n), thick = smoothstep(cover + 0.03, cover + 0.3, n);
          float edge = clamp((n - field(p + normalize(hazeSun.xz + 1e-4) * 0.012)) * 6.0 + 0.5, 0.0, 1.0), sun = max(dot(d, hazeSun), 0.0);
          vec3 cloud = mix(lit, shade, clamp(thick * 0.95 * (1.0 - edge * 0.6), 0.0, 1.0)) * (1.0 + 0.6 * pow(sun, 10.0));
          // High thin veils behind them.
          float thin = smoothstep(0.5, 0.95, texture2D(noise, vec2(p.x * 0.7 + p.y * 0.3, p.y * 1.7 - p.x * 0.6)).r * 0.75 + texture2D(noise, vec2(p.x * 2.6 + p.y, p.y * 5.0)).g * 0.25);
          c = mix(c, lit * 0.85, thin * 0.3); c = mix(c, cloud, k * 0.9);
        }
        c = mix(c, hazeColour(d), exp(-max(h, 0.0) * 9.0) * 0.96);
        if (mirror > 0.5) {                                                  // the picture for reflections has land and trees
          c = mix(wood * 1.6 + hazeAir * 0.05, c, smoothstep(0.05, 0.1, h + (texture2D(noise, vec2(a * 0.6, 0.3)).g - 0.5) * 0.06));
          c = mix(land, c, smoothstep(-0.03, 0.012, h));
        }
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), material); dome.frustumCulled = false; dome.renderOrder = 50;   // last: only where nothing else is
  const mirrored = new THREE.Scene(); const twin = new THREE.Mesh(dome.geometry, material); twin.frustumCulled = false; mirrored.add(twin);

  const lights = {};
  return {
    dome, uniforms,
    // Puts up a sky. Returns its settings, the direction to the sun and the light picture for scene.environment.
    async set(name) {
      const S = SKIES[name], p = await loadSky(name), heading = S.azimuth, high = Math.max(Math.sin(p.height), S.up), flat = Math.sqrt(1 - high * high);
      const sun = new THREE.Vector3(Math.sin(heading) * flat, high, -Math.cos(heading) * flat);
      uniforms.photo.value = p.texture; uniforms.turn.value = p.around - Math.atan2(sun.z, sun.x); uniforms.look.value.set(...S.photo);
      uniforms.lit.value.setRGB(...S.cloud[0]); uniforms.shade.value.setRGB(...S.cloud[1]); uniforms.cover.value = S.cloud[2]; uniforms.land.value.setRGB(...S.land); uniforms.wood.value.setRGB(...S.wood);
      [haze.colour.r, haze.colour.g, haze.colour.b] = S.air; [haze.glow.r, haze.glow.g, haze.glow.b] = S.glow; Object.assign(haze.sun, { x: sun.x, y: sun.y, z: sun.z });
      if (!lights[name]) {
        const maker = new THREE.PMREMGenerator(renderer), t = uniforms.time.value; uniforms.mirror.value = 1; uniforms.time.value = 0;
        lights[name] = maker.fromScene(mirrored, 0, 0.1, 100).texture; uniforms.mirror.value = 0; uniforms.time.value = t; maker.dispose();
      }
      return { ...S, strength: S.sun, sun, light: lights[name] };
    },
  };
}
