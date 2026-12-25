// One car in a quiet studio: soft boxes above, a dark floor that mirrors a little, nothing behind it (see-through).
//   const room = await createShowroom(canvas, { carId }); room.start(); ... room.stop(); room.dispose();
// Turns slowly by itself and with finger or mouse. Draws only between start() and stop(), and only while it can be seen.
import * as THREE from '../vendor/three.min.js';
import { createShell } from './gt3.js';
import { carById } from './garage.js';
import { ready, drawnByProcessor } from './ready.js';

// The room as the paint sees it: long light boxes in the dark make clean lines along the body.
function studio(renderer) {
  const room = new THREE.Scene(), glow = (v) => new THREE.MeshBasicMaterial({ color: new THREE.Color(v, v, v * 1.02), side: THREE.DoubleSide }), box = (w, h, x, y, z, v, tx = 0, ty = 0.4, tz = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glow(v)); m.position.set(x, y, z); m.lookAt(tx, ty, tz); room.add(m); };
  room.add(new THREE.Mesh(new THREE.SphereGeometry(30, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 d; void main() { d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec3 d; void main() { float y = normalize(d).y; vec3 c = mix(vec3(0.055, 0.058, 0.064), vec3(0.20, 0.21, 0.225), smoothstep(-0.05, 0.75, y)); c = mix(c, vec3(0.03), smoothstep(0.0, -0.25, y)); gl_FragColor = vec4(c, 1.0); }' })));
  box(2.6, 11, 0, 7.5, 0, 4.2); box(1.1, 12, -4.6, 6.2, 0, 3.2); box(1.1, 12, 4.6, 6.2, 0, 3.2); box(12, 2.2, 0, 3.4, 12, 1.5); box(12, 1.6, 0, 3.2, -12, 1.8); box(1.4, 9, 12, 2.6, 2, 1.7); box(1.4, 9, -12, 2.6, -2, 1.7);
  const pm = new THREE.PMREMGenerator(renderer), t = pm.fromScene(room, 0.012, 0.1, 60); pm.dispose(); room.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); return t;
}

export async function createShowroom(canvas, { carId } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (drawnByProcessor(renderer)) { renderer.dispose(); throw new Error('no graphics card'); }                       // the page then does without it
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.8; renderer.setClearColor(0, 0); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.info.autoReset = false;
  const scene = new THREE.Scene(), env = studio(renderer), camera = new THREE.PerspectiveCamera(24, 1.5, 0.5, 60), stage = new THREE.Group(); scene.environment = env.texture; scene.add(stage);
  const key = new THREE.DirectionalLight(0xffffff, 0.9); key.position.set(2.5, 8, 3.5); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 9; key.shadow.normalBias = 0.02; Object.assign(key.shadow.camera, { left: -3.4, right: 3.4, top: 3.4, bottom: -3.4, near: 1, far: 16 }); scene.add(key);

  const shell = await createShell(); stage.add(shell.group);

  // Floor: shade under the car and its faint mirror image, both fading out to nothing.
  const image = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), blob = document.createElement('canvas'); blob.width = 128; blob.height = 256;
  { const g = blob.getContext('2d'); g.filter = 'blur(13px)'; g.fillStyle = '#fff'; g.fillRect(34, 32, 60, 192); g.filter = 'blur(5px)'; g.globalAlpha = 0.6; g.fillRect(36, 38, 56, 180); }
  const floorU = { image: { value: image.texture }, blob: { value: new THREE.CanvasTexture(blob) }, size: { value: new THREE.Vector2(1, 1) }, turn: { value: 0 }, show: { value: 1 } };
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(16, 16).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: floorU, transparent: true, depthWrite: false, vertexShader: 'varying vec3 w; void main() { w = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }',
    fragmentShader: `varying vec3 w; uniform sampler2D image, blob; uniform vec2 size; uniform float turn, show;
      void main() {
        float c = cos(turn), s = sin(turn); vec2 p = vec2(c * w.x - s * w.z, s * w.x + c * w.z); vec2 uv = p / vec2(3.0, 6.2) + 0.5; float shade = textureLod(blob, clamp(uv, 0.0, 1.0), 0.0).a;
        vec2 at = gl_FragCoord.xy / size; vec4 m = vec4(0.0); float far = length(p / vec2(1.05, 2.4)); for (int i = 0; i < 8; i++) { float a = float(i) * 0.785 + 0.3; m += textureLod(image, at + vec2(cos(a), sin(a)) * vec2(0.6, 1.0) * 0.0035 * (0.4 + far), 1.2); } m /= 8.0;
        float fade = smoothstep(2.6, 0.7, far) * 0.34 * show; float dark = shade * 0.82 * show; vec3 light = m.rgb * fade;
        gl_FragColor = vec4(light, 1.0 - (1.0 - dark) * (1.0 - m.a * fade));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); floor.material.premultipliedAlpha = true; floor.material.blending = THREE.CustomBlending; floor.material.blendSrc = THREE.OneFactor; floor.material.blendDst = THREE.OneMinusSrcAlphaFactor; floor.renderOrder = -1; scene.add(floor);

  let near = 1, aim = [0, 0.42, 0], yaw = -0.62, tilt = 0.2, spin = 0, drag = null, running = false, seen = true, frame = 0, last = 0, w = 0, h = 0, wanted = null, swapAt = null, next = null, lost = false;
  function resize() {
    const cw = canvas.clientWidth, ch = canvas.clientHeight; if (!cw || !ch) return false; const ratio = Math.min(devicePixelRatio || 1, 2); if (cw === w && ch === h && renderer.getPixelRatio() === ratio) return true;
    w = cw; h = ch; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); image.setSize(Math.round(w * ratio / 2), Math.round(h * ratio / 2)); floorU.size.value.set(w * ratio, h * ratio); return true;
  }
  function draw() {
    if (!resize()) return;
    const a = w / h; camera.aspect = a; const fit = Math.max(1, 1.5 / a), d = 8.5 * fit * near; camera.position.set(aim[0], aim[1] + 0.2 + Math.sin(tilt) * d, aim[2] + Math.cos(tilt) * d); camera.lookAt(...aim); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    stage.rotation.y = yaw; floorU.turn.value = yaw; renderer.info.reset();
    // Mirror image: the car upside down under the floor, small and without shadows.
    floor.visible = false; stage.scale.y = -1; const auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(image); renderer.clear(); renderer.render(scene, camera); renderer.setRenderTarget(null); stage.scale.y = 1; floor.visible = true; renderer.shadowMap.autoUpdate = auto;
    renderer.render(scene, camera);
  }
  function tick(now) {
    frame = 0; if (!running || !seen || document.hidden || lost) return; const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!drag) { spin += ((calm ? 0 : 0.16) - spin) * Math.min(1, dt * 1.6); yaw += spin * dt; tilt += (0.2 - tilt) * Math.min(1, dt * 0.5); }
    // Change of cars: fade out, swap, fade in.
    if (swapAt !== null) { const t = (now - swapAt) / 180; if (t < 1) canvas.style.opacity = String(1 - t); else if (next) { const go = next; next = null; canvas.style.opacity = '0'; go(); } }
    draw(); ask();
  }
  const ask = () => { if (!frame && running && seen && !document.hidden) frame = requestAnimationFrame(tick); };
  const wake = () => { last = performance.now(); ask(); };

  // Finger or mouse: sideways turns the car, up and down moves the eye a little. A page can still be scrolled.
  const down = (e) => { if (e.button) return; drag = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId }; canvas.setPointerCapture?.(e.pointerId); canvas.style.cursor = 'grabbing'; };
  const move = (e) => { if (!drag || e.pointerId !== drag.id) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y, now = performance.now(), k = 5.2 / Math.max(300, w); yaw += dx * k; tilt = Math.max(0.03, Math.min(0.75, tilt + dy * 0.004)); spin = Math.max(-4, Math.min(4, dx * k / Math.max(0.008, (now - drag.t) / 1000))); drag = { ...drag, x: e.clientX, y: e.clientY, t: now }; if (!running) return; ask(); };
  const up = () => { if (drag && performance.now() - drag.t > 80) spin = 0; drag = null; canvas.style.cursor = 'grab'; };
  const events = [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up], ['webglcontextlost', (e) => { e.preventDefault(); lost = true; }], ['webglcontextrestored', () => { lost = false; wake(); }]]; for (const [n, f] of events) canvas.addEventListener(n, f); canvas.style.touchAction = 'pan-y'; canvas.style.cursor = 'grab';
  const watch = typeof IntersectionObserver === 'function' ? new IntersectionObserver((l) => { seen = l.at(-1).isIntersecting; if (seen) wake(); }) : null; watch?.observe(canvas); document.addEventListener('visibilitychange', wake);

  async function put(id) { const car = carById(id); await shell.set(car); shell.lights({ braking: false, lights: true }); shell.wheels.move(0.2, 0, 0); }
  // The page steers real cars meanwhile: the shaders are compiled beside it, not in the first picture.
  await put(carId); wanted = carById(carId).id; renderer.debug.checkShaderErrors = false; await ready(renderer, scene, camera, { targets: [image, null], shadows: image });
  const stop = () => { running = false; if (frame) cancelAnimationFrame(frame); frame = 0; if (next) { const go = next; next = null; go(); } };
  return {
    async setCar(id) {
      id = carById(id).id; if (id === wanted) return; wanted = id;
      if (running && seen && !document.hidden && !calm) { swapAt = performance.now(); next?.(); await new Promise((done) => { next = done; }); } if (wanted !== id) return;
      await put(id); if (wanted !== id) return; draw(); swapAt = null; canvas.style.transition = 'opacity 200ms'; canvas.style.opacity = '1'; setTimeout(() => { canvas.style.transition = ''; }, 220);
    },
    start() { if (running) return; running = true; wake(); }, stop,
    resize() { w = 0; if (running) wake(); else draw(); },
    dispose() { stop(); watch?.disconnect(); document.removeEventListener('visibilitychange', wake); for (const [n, f] of events) canvas.removeEventListener(n, f); shell.dispose(); env.dispose(); image.dispose(); floorU.blob.value.dispose(); floor.geometry.dispose(); floor.material.dispose(); renderer.dispose(); },
    // For pictures and tests: how it is turned, from how high, how close, and where to look.
    view(turn, height = 0.2, close = 1, at = [0, 0.42, 0]) { yaw = turn; tilt = height; near = close; aim = at; spin = 0; draw(); }, renderer,
  };
}
