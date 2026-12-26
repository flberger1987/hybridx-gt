// The 3D view: the circuit (scenery.js), the car (supercar.js), light, cameras (cameras.js), picture (post.js).
// The car is a second scene drawn on top, with its own depth: the cabin stays sharp and exact at a few centimetres
// while the road blurs a little with speed. three.js is loaded with this module only.
import * as THREE from '../vendor/three.min.js';
import { poseAt } from './track.js';
import { createScenery, toWorld, ROAD_Y, M } from './scenery.js';
import { ready, drawnByProcessor } from './ready.js';
import { createSky, loadSky, SKIES } from './scenery/sky.js';
import { createPicture } from './post.js';
import { CAMERAS, createCameras, tvPlaces } from './cameras.js';
import { loadCar, loadRival } from './supercar.js';
import { createProbe } from './probe.js';

export { CAMERAS };
const MOST_PIXELS = 6.5e6;                   // more than this nobody sees, but every graphics chip feels it

// Dark shade right under a car: strongest at the tyres.
function contactShade() {
  const W = 64, H = 112, data = new Uint8Array(W * H * 4), fall = (dx, dy, soft) => Math.exp(-Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) * soft);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const X = Math.abs((x + 0.5) / W - 0.5) * 3.2, Y = Math.abs((y + 0.5) / H - 0.5) * 5.6, rim = Math.min(1, (1.6 - X) * 4, (2.8 - Y) * 3);
    data[(y * W + x) * 4 + 3] = 255 * Math.min(0.94, fall(X - 0.74, Y - 1.95, 4.2) * 0.8 + fall(Math.abs(X - 0.84) - 0.1, Math.abs(Y - 1.3) - 0.12, 7) * 0.4) * Math.max(0, rim);
  }
  const map = new THREE.DataTexture(data, W, H); map.magFilter = map.minFilter = THREE.LinearFilter; map.needsUpdate = true;
  return new THREE.Mesh(new THREE.PlaneGeometry(3.2, 5.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x050506, map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }));
}

export async function createWorld(canvas, { carId, daytime = 'day', onProgress = () => {} } = {}) {
  const phone = matchMedia('(pointer: coarse)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  const software = drawnByProcessor(renderer);
  let ratio = software ? 0.4 : Math.min(devicePixelRatio, phone ? 1.75 : 2);
  renderer.shadowMap.enabled = !software; renderer.shadowMap.type = THREE.PCFShadowMap;
  onProgress('Lade Fahrzeug und Himmel');

  const probe = software || phone ? null : createProbe(renderer), known = (name) => (SKIES[name] ? name : 'day');
  const [car, scenery] = await Promise.all([loadCar(carId, probe), document.fonts?.load('600 40px "Saira Condensed"').catch(() => {}).then(() => createScenery({ fine: !phone && !software })), loadSky(known(daytime))]);
  const sky = createSky(renderer, scenery.noise, software ? { width: 512, steps: 16, looks: 1 } : phone ? { width: 2048, steps: 48, looks: 2 } : {}), picture = createPicture(renderer, { software, phone }), cameras = createCameras();

  const scene = new THREE.Scene(), carScene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xffffff, 0.002); scene.add(sky.dome);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.4, 3200), carCamera = new THREE.PerspectiveCamera(60, 1, 0.04, 60);
  camera.rotation.order = 'YXZ';
  // One sun, two shadow maps (see kit.js): what stands still is drawn once per track, the cars every frame. The black
  // light has to come first. In the car's scene the same two: its own shade, and the shade of the circuit on the car.
  const lightOf = (size, half, near, far, layer) => {
    const l = new THREE.DirectionalLight(0xffffff, 0); l.castShadow = !software; l.shadow.mapSize.set(size, size); Object.assign(l.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near, far });
    if (layer) l.shadow.camera.layers.set(layer); return l;
  };
  const nearSun = lightOf(phone ? 1024 : 2048, 13, 1, 90, 2), sun = lightOf(phone ? 2048 : 4096, 100, 1, 1400, 1), cabinSun = lightOf(1024, 3.2, 1, 30), carSun = new THREE.DirectionalLight(0xffffff, 1);
  nearSun.shadow.normalBias = 0.012; nearSun.shadow.bias = -0.0002; nearSun.shadow.radius = 2.2; sun.shadow.normalBias = 0.07; sun.shadow.bias = -0.00012; sun.shadow.radius = 1.7; sun.shadow.autoUpdate = false; cabinSun.shadow.normalBias = 0.003; cabinSun.shadow.bias = -0.0004;
  carSun.castShadow = !software; carSun.shadow = sun.shadow;
  const fill = new THREE.HemisphereLight(0xe8f0ff, 0x8a8078, 1);                       // light bounced around the cabin
  scene.add(nearSun, nearSun.target, sun, sun.target); carScene.add(cabinSun, cabinSun.target, carSun, carSun.target, fill);
  const pivot = new THREE.Group(), body = new THREE.Group(); body.add(car.root); pivot.add(body); carScene.add(pivot);
  const shadowPivot = new THREE.Group(); shadowPivot.add(car.shadow); scene.add(shadowPivot);
  // Layers: 0 the picture, 1 stands still and throws a shadow, 2 moves and throws one, 3 other cars (post.js draws them last).
  const moves = (root, layer = 0) => root.traverse((o) => { o.layers.set(layer); if (o.castShadow) o.layers.enable(2); }); moves(car.shadow); for (const l of [nearSun, sun]) l.layers.enable(3);
  const contact = contactShade(); contact.position.y = ROAD_Y + 0.012; shadowPivot.add(contact);

  // Rear view screen in the cockpit: a small picture of the world behind the car, every other frame.
  const back = new THREE.WebGLRenderTarget(384, 104, { samples: software ? 0 : 2 }), backCamera = new THREE.PerspectiveCamera(20, 384 / 104, 0.5, 900); let backTurn = 0; backCamera.layers.enable(3);
  back.texture.colorSpace = THREE.SRGBColorSpace; back.texture.wrapS = THREE.RepeatWrapping; back.texture.repeat.x = -1; back.texture.offset.x = 1; car.mirror.map = back.texture;
  function renderBack(p, yaw) {
    if (software || backTurn++ % 2) return;
    backCamera.position.set(p.x - Math.sin(p.h) * 2.4, 1.25, p.z + Math.cos(p.h) * 2.4); backCamera.rotation.set(0, yaw + Math.PI, 0); backCamera.updateMatrixWorld();
    const auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(back); renderer.clear(); renderer.render(scene, backCamera); renderer.setRenderTarget(null); renderer.shadowMap.autoUpdate = auto;
  }

  renderer.debug.checkShaderErrors = false;                                            // asking for errors waits for the compiler

  let track = null, path = null, wheelAt = 0, wheelV = 0, latAt = null, slide = 0, circuit = null, tv = [], S = null, sunDir = new THREE.Vector3(0, 1, 0), w = 0, h = 0, view = 'cockpit';
  let time = 0, lean = 0, pitch = 0, roll = 0, v = 0, slow = 0, frames = 0, sum = 0;

  let asked = null;
  async function setDaytime(name) {
    asked = known(name); const mine = asked; await loadSky(mine); if (asked !== mine) return;      // the last call wins
    const next = await sky.set(mine); if (asked !== mine || (S && S.name === mine)) return; S = { ...next, name: mine, light: sky.show(mine, next) }; sunDir = S.sun;
    scene.environment = carScene.environment = S.light; scene.environmentIntensity = S.env; carScene.environmentIntensity = S.env * 1.05;
    for (const l of [sun, carSun]) { l.color.set(S.sunColour); l.intensity = S.strength; }
    scene.fog.density = S.thick; fill.intensity = S.fill; picture.look(S); scenery.setDaytime(S); fitSun();
  }
  // Lays the big shadow map around the circuit.
  function fitSun() {
    if (!circuit || !S) return;
    const { x0, x1, z0, z1 } = circuit.bounds, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, cam = sun.shadow.camera, turnBack = new THREE.Matrix4().lookAt(sunDir, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)).invert(), box = new THREE.Box3(), v = new THREE.Vector3();
    for (const x of [x0, x1]) for (const z of [z0, z1]) for (const y of [0, 14]) box.expandByPoint(v.set(x - cx, y, z - cz).applyMatrix4(turnBack));
    Object.assign(cam, { left: box.min.x, right: box.max.x, bottom: box.min.y, top: box.max.y }); cam.updateProjectionMatrix();
    for (const l of [sun, carSun]) { l.target.position.set(cx, 0, cz); l.position.copy(l.target.position).addScaledVector(sunDir, 700); } sun.shadow.needsUpdate = true;
  }
  await setDaytime(daytime);

  // The line the car is shown on: the centre line, rounded off. Track pieces jump from straight to full bend; a car
  // turns in and out softly. One sample per cm of track.
  function softLine(t) {
    const n = Math.round(t.length), R = 26, out = [];
    for (let i = 0; i < n; i++) {
      let x = 0, y = 0, w = 0;
      for (let d = -R; d <= R; d += 2) { const g = Math.exp(-d * d / 220), at = t.closed ? i + d : Math.max(0, Math.min(t.length - 0.01, i + d)), p = poseAt(t, at / n * t.length); x += p.x * g; y += p.y * g; w += g; }
      out.push({ x: x / w, y: y / w, h: 0 });
    }
    out.forEach((p, i) => { const a = out[t.closed ? (i + n - 2) % n : Math.max(0, i - 2)], b = out[t.closed ? (i + 2) % n : Math.min(n - 1, i + 2)]; p.h = Math.atan2(b.x - a.x, b.y - a.y); });
    return out;
  }
  function onLine(s, lateral = 0) {
    const n = path.length, f = (((s / track.length) % 1) + 1) % 1 * n, i = Math.floor(f) % n, k = f - Math.floor(f), a = path[i], b = path[(i + 1) % n];
    const h = a.h + Math.atan2(Math.sin(b.h - a.h), Math.cos(b.h - a.h)) * k;
    return { x: a.x + (b.x - a.x) * k + Math.cos(h) * lateral, y: a.y + (b.y - a.y) * k - Math.sin(h) * lateral, h };
  }
  const bendAt = (s) => { const a = onLine(s - 3).h, b = onLine(s + 3).h; return Math.atan2(Math.sin(b - a), Math.cos(b - a)) / (6 * M); };       // rad/m

  function setTrack(t) {
    if (circuit) { scene.remove(circuit.group); circuit.dispose(); }
    onProgress('Baue Rennstrecke');
    track = t; path = softLine(t); circuit = scenery.build(t); scene.add(circuit.group); tv = tvPlaces(circuit); cameras.reset(); picture.cut(); probe?.cut(); fitSun();
  }

  // A line on the road: what was driven (telemap.js), every point with its colour, null = nothing there. The road stays
  // free otherwise; what the autopilot plans is shown on the page "Analyse".
  let guide = null;
  function setLine(line) {
    if (guide) { scene.remove(guide); guide.geometry.dispose(); guide.material.dispose(); guide = null; }
    if (!path || !line?.some((q) => q.colour)) return;
    const n = line.length, pos = [], col = [], idx = [];
    line.forEach(({ offset, colour }, i) => {
      const s = i / n * track.length, c = (colour ?? [0, 0, 0]).map((v) => v ** 2.2);
      for (const side of [-0.45, 0.45]) { const q = toWorld(onLine(s, offset + side)); pos.push(q.x, ROAD_Y + 0.03, q.z); col.push(...c); }
      const a = i * 2, b = (i + 1) % n * 2; if (colour && line[(i + 1) % n].colour) idx.push(a, a + 1, b, a + 1, b + 1, b);
    });
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx);
    guide = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide })); guide.renderOrder = 1; scene.add(guide);
  }

  // ---- Other cars ----
  // list: [{ key, car, s, lateral, v (cm/s), known, steer, gone }], every frame.
  const others = new Map();
  let around = [];
  function setRivals(list) {
    around = list;
    for (const [key, o] of others) if (!list.some((r) => r.key === key)) { scene.remove(o.pivot); o.model?.dispose(); others.delete(key); }
    for (const r of list) {
      if (others.has(r.key)) { others.get(r.key).model?.setCar(r.car); continue; }
      const o = { pivot: new THREE.Group(), model: null, steer: 0, v: 0, s: null }; others.set(r.key, o); o.pivot.visible = false; scene.add(o.pivot);
      loadRival(r.car, probe).then(async (m) => { moves(m.root, 3); await ready(renderer, m.root, camera, { home: scene, targets: [picture.frame], shadows: picture.frame }); if (others.get(r.key) !== o) return m.dispose(); o.model = m; o.pivot.add(m.root); const shade = contact.clone(); shade.visible = true; shade.position.y = 0.012; o.pivot.add(shade); });
    }
  }
  function moveRivals(dt) {
    for (const r of around) {
      const o = others.get(r.key); o.pivot.visible = !!o.model && r.known && !r.gone; if (!o.pivot.visible) continue;
      const p = toWorld(onLine(r.s, r.lateral)), want = Math.max(-1, Math.min(1, r.steer * 0.8 + bendAt(r.s + 6) * 9)), speed = r.v * M;
      o.steer += (want - o.steer) * Math.min(1, dt * 6); o.pivot.position.set(p.x, ROAD_Y, p.z); o.pivot.rotation.y = Math.PI - p.h;
      o.model.update({ steer: o.steer, speed, braking: r.lamps ? r.lamps.brake : speed < o.v - 0.25, lights: r.lamps ? r.lamps.head && !(r.lamps.blink && Math.floor(performance.now() / 260) % 2) : true }, dt); o.v += (speed - o.v) * Math.min(1, dt * 8);
    }
  }

  function resize() {
    if (canvas.clientWidth === w && canvas.clientHeight === h) return;
    w = canvas.clientWidth; h = canvas.clientHeight; if (w * h * ratio * ratio > MOST_PIXELS) ratio = Math.sqrt(MOST_PIXELS / (w * h));
    renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); picture.setSize(w, h, ratio);
  }
  // Slow device: first the costly steps of the picture go, then pixels. Never back up, that would flicker.
  function adapt(dt) {
    if (software || document.hidden) return;
    frames++; sum += dt; if (frames < 50) return;
    const mean = sum / frames; frames = sum = 0; slow = mean > 1 / 38 ? slow + 1 : 0;
    if (slow < 2) return;
    slow = 0; if (ratio > 1.3) { ratio = Math.max(1, ratio * 0.8); w = 0; } else if (!picture.weaker() && !probe?.drop() && ratio > 0.75) { ratio = Math.max(0.75, ratio * 0.8); w = 0; }
  }

  // Call once after the first setTrack and wait: from then on the first picture comes without a pause.
  async function prepare() {
    resize(); const steps = []; picture.prepare((part, view, to) => steps.push(ready(renderer, part, view, { targets: [to] })));
    await Promise.all([ready(renderer, scene, camera, { targets: [picture.world], shadows: picture.world }), ready(renderer, carScene, carCamera, { targets: [picture.frame], shadows: picture.frame }), ...steps]);
  }

  return {
    prepare, setTrack, setLine, setRivals, setDaytime, setCar: car.setCar, debug: () => ({ yaw: pivot.rotation.y, wheel: wheelAt }), get ratio() { return ratio; }, renderer,
    get ear() { return { x: camera.position.x / M, y: -camera.position.z / M, h: -camera.rotation.y }; },       // in track cm, for the sound
    setView(name) { const next = CAMERAS.includes(name) ? name : 'cockpit'; if (next !== view) { cameras.reset(); picture.cut(); } view = next; },
    // pose: from createLocator. state: { steer, out (-1..1), braking, lights, dash: {...} } as shown to the driver.
    render({ s, lateral }, state, dt) {
      if (!track) return;
      resize(); adapt(dt); time += dt; scenery.time.value = sky.uniforms.time.value = time;
      const { steer } = state, speed = (state.v ?? state.out * 151) * M;                     // m/s in real-car size, from the locator
      const p = toWorld(onLine(s, lateral)), ahead = onLine(s + 24 + Math.abs(speed) * 0.5), bend = Math.atan2(Math.sin(ahead.h - p.h), Math.cos(ahead.h - p.h));
      // Weight transfer: the body leans out of the curve, squats and dives.
      const push = Math.max(-1, Math.min(1, (speed - v) / 12)), k = Math.min(1, dt * 6), bendNow = bendAt(s);
      v += (speed - v) * Math.min(1, dt * 7);
      const g1 = Math.max(-1, Math.min(1, v * v * bendNow / 16)); roll += (g1 * 0.035 - roll) * k; pitch += (push * -0.018 - pitch) * k;
      // The driver turns the wheel a moment before the bend. A damped spring: it neither jumps nor swings over.
      const want = Math.max(-1, Math.min(1, steer * 0.8 + bendAt(s + 3 + Math.abs(speed) / M * 0.1) * 9));
      for (let left = Math.min(dt, 0.1); left > 1e-6; left -= 0.01) { const h = Math.min(left, 0.01), W = 9; wheelV += (W * W * (want - wheelAt) - 2 * W * wheelV) * h; wheelAt += wheelV * h; }
      // Moving sideways, the nose points where the car goes.
      const side = latAt === null || dt <= 0 ? 0 : (lateral - latAt) * M / dt; latAt = lateral;
      slide += (Math.max(-0.2, Math.min(0.2, Math.atan2(side, Math.max(8, Math.abs(speed))))) - slide) * Math.min(1, dt * 7);
      lean += (steer - lean) * Math.min(1, dt * 5);
      const shake = Math.min(1, Math.abs(v) / 60) * 0.0035, jx = Math.sin(time * 47) * shake * 0.4, jy = (Math.sin(time * 61) + Math.sin(time * 38.3)) * shake * 0.5;
      const yaw = -p.h - slide - lean * 0.02;
      pivot.position.set(p.x, ROAD_Y, p.z); pivot.rotation.set(0, yaw + Math.PI, 0); body.rotation.set(-pitch, 0, roll); body.position.y = jy * 0.6;
      shadowPivot.position.set(p.x, 0, p.z); shadowPivot.rotation.y = yaw + Math.PI;
      car.update({ steer: wheelAt, speed: v, braking: state.braking, lights: state.lights }, dt); car.display(state.dash);

      car.seenFromInside(view === 'cockpit');
      moveRivals(dt);
      const inside = view === 'cockpit'; if (inside) pivot.updateMatrixWorld(true);
      if (cameras.place(camera, { view, p, v, dt, time, car, body, yaw, bend, push, side: g1, pitch, roll, shake: { x: jx, y: jy }, tv, s: s * M, length: circuit.length, ahead: (m, l) => toWorld(onLine(s + m / M, lateral * 0.5 + l / M)) })) picture.cut();
      camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
      // Outside the car shares the world's depth and can disappear behind a post. Inside it has its own.
      carCamera.position.copy(camera.position); carCamera.quaternion.copy(camera.quaternion); Object.assign(carCamera, { fov: camera.fov, aspect: camera.aspect, near: inside ? 0.04 : camera.near, far: inside ? 12 : camera.far }); carCamera.updateProjectionMatrix();
      const f = new THREE.Vector3(p.x, 0, p.z), grid = 26 / nearSun.shadow.mapSize.x * 8; f.x = Math.round(f.x / grid) * grid; f.z = Math.round(f.z / grid) * grid;      // steps: the shadow edges do not crawl
      nearSun.target.position.copy(f); nearSun.position.copy(f).addScaledVector(sunDir, 45); cabinSun.target.position.copy(pivot.position); cabinSun.position.copy(pivot.position).addScaledVector(sunDir, 14);
      picture.render(scene, camera, carScene, carCamera, { dt, time, spill: S.spill, movers: around.length > 0, hidden: !inside, crisp: inside }); if (inside) renderBack(p, yaw);
      const i = Math.floor((((s * M) % circuit.length) + circuit.length) % circuit.length / circuit.length * (circuit.pts.length - 1)); probe?.update(scene, p, speed, dt, circuit.rails[1][i] - lateral * M, circuit.rails[0][i] + lateral * M);
    },
  };
}
