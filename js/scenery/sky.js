// The sky: the upper half of the sky photo with clouds painted into it once (clouds.js), and towards the horizon the same
// haze the land fades into. The light on everything comes from this sky as well.
import * as THREE from '../../vendor/three.min.js';
import { haze, hazeUniforms, HAZE_GLSL, HAZE_UNIFORMS } from './kit.js';
import { createClouds } from './clouds.js';

// azimuth: where the sun stands (rad, 0 = straight ahead at the start line, clockwise). up: lowest useful height of the sun.
// photo: brightness and saturation of the photo. air, glow: colour of the haze and what the sun adds to it.
// lit, shade, veil: clouds in the sun, their dark side, thin ice clouds. cover: less = more clouds. high: how high they grow (km).
// sun, env: light of the sun and of the sky. Out in the open the sun gives four times as much, that makes a bright day.
// land, wood: what mirrors from the ground and from the trees around.
export const SKIES = {
  day: { file: 'day', azimuth: 2.2, up: 0.6, photo: [2.3, 1.12], air: [0.5, 0.66, 0.88], glow: [0.6, 0.52, 0.4], thick: 0.0007, cover: 0.535, high: 1.5, lit: [8.6, 8.2, 7.7], shade: [0.62, 0.78, 1.02], veil: [1.5, 1.6, 1.75],
         sunColour: 0xfff4e6, sun: 13, env: 0.7, land: [0.13, 0.135, 0.11], wood: [0.05, 0.065, 0.04], exposure: 1.3, warm: [1.0, 1, 1.0], fill: 0.9, lamps: 0, spill: 0.05 },
  evening: { file: 'sunset', azimuth: 0.62, up: 0.29, photo: [0.9, 1.25], air: [0.4, 0.46, 0.6], glow: [1.9, 1.0, 0.45], thick: 0.0009, cover: 0.5, high: 1.2, lit: [8.6, 5.3, 3.3], shade: [0.42, 0.52, 0.76], veil: [1.7, 1.3, 1.1],
             sunColour: 0xffcb98, sun: 11, env: 1.0, land: [0.12, 0.115, 0.115], wood: [0.045, 0.045, 0.04], exposure: 1.4, warm: [0.95, 1, 1.08], fill: 1.1, lamps: 1, spill: 0.08 },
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

export function createSky(renderer, noise, detail = {}) {
  const uniforms = { picture: { value: null }, noise: { value: noise }, time: { value: 0 }, mirror: { value: 0 }, land: { value: new THREE.Color() }, wood: { value: new THREE.Color() }, ...hazeUniforms() }, clouds = createClouds(renderer, detail);
  const material = new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false, toneMapped: false,
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `uniform sampler2D picture, noise; uniform float mirror; uniform vec3 land, wood; varying vec3 vDir; ${HAZE_UNIFORMS} ${HAZE_GLSL}
      void main() {
        vec3 d = normalize(vDir); float h = d.y, a = atan(d.z, d.x) * 0.15915494 + 0.5;
        vec3 c = textureLod(picture, vec2(a, max(asin(clamp(h, -1.0, 1.0)) * 0.63661977, 0.0005)), 0.0).rgb;
        c = mix(c, hazeColour(d), exp(-max(h, 0.0) * 13.0) * 0.92);
        if (mirror > 0.5) {                                                  // the picture for reflections has land and trees
          c = mix(wood * 1.6 + hazeAir * 0.05, min(c, vec3(6.0)), smoothstep(0.05, 0.1, h + (texture2D(noise, vec2(a * 3.77, 0.3)).g - 0.5) * 0.06));
          c = mix(land, c, smoothstep(-0.03, 0.012, h));
        }
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), material); dome.frustumCulled = false; dome.renderOrder = 50;   // last: only where nothing else is
  const mirrored = new THREE.Scene(); const twin = new THREE.Mesh(dome.geometry, material); twin.frustumCulled = false; mirrored.add(twin);

  const lights = {}, done = {};                                                       // per sky: the painted picture and the light made from it
  return {
    dome, uniforms,
    // Puts up a sky. Returns its settings, the direction to the sun and the light picture for scene.environment.
    async set(name) {
      const S = SKIES[name], p = await loadSky(name), heading = S.azimuth, high = Math.max(Math.sin(p.height), S.up), flat = Math.sqrt(1 - high * high);
      const sun = new THREE.Vector3(Math.sin(heading) * flat, high, -Math.cos(heading) * flat);
      const picture = await (done[name] ??= clouds({ ...S, photo: p.texture, look: S.photo, turn: p.around - Math.atan2(sun.z, sun.x), sun }));
      return { ...S, strength: S.sun, sun, picture, light: null };
    },
    // Hangs up what set() made. In one go, so that a sky never stands over the light of another.
    show(name, { picture, sun, air, glow, land, wood }) {
      uniforms.picture.value = picture; uniforms.land.value.setRGB(...land); uniforms.wood.value.setRGB(...wood);
      [haze.colour.r, haze.colour.g, haze.colour.b] = air; [haze.glow.r, haze.glow.g, haze.glow.b] = glow; Object.assign(haze.sun, { x: sun.x, y: sun.y, z: sun.z });
      if (!lights[name]) { const maker = new THREE.PMREMGenerator(renderer); uniforms.mirror.value = 1; lights[name] = maker.fromScene(mirrored, 0, 0.1, 100).texture; uniforms.mirror.value = 0; maker.dispose(); }
      return lights[name];
    },
  };
}
