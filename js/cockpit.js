// The inside of a GT3 car, seen from the driver's seat. Cabin and steering wheel come from three models (assets/car/
// cabin-*.glb, see cockpit/cabins.js), one for the Porsche, one for the BMW, one for Mustang and Ferrari; display, shift lights, view back and all
// print are ours, and every make has its own colours, display and steering wheel (cockpit/makes.js).
// Car space: x left, y up, z ahead, metres, origin on the ground in the middle of the car. The driver sits on the left.
import * as THREE from '../vendor/three.min.js';
import { createAtlas, createSkins } from './cockpit/skin.js';
import { CABINS } from './cockpit/cabins.js';
import { MAKES } from './cockpit/makes.js';
import { buildWheel, wheelSigns } from './cockpit/wheel.js';
import { buildDevices, buildSigns } from './cockpit/devices.js';
import { createScreen, PANE, LAMPS } from './cockpit/screen.js';
import { rbox, roundRect } from './cockpit/kit.js';

export const SEAT_X = CABINS.gt.eye[0];
const TURN = 1.4;                                                  // rad at full lock; more would hide the display in every bend

const files = {};
// The meshes of a cabin file: { still, wheel, each also '-gloss' and '-print' }, their corners as skin.js reads them.
const loadCabin = ({ file, print }) => (files[file] ??= Promise.all([new THREE.GLTFLoader().setMeshoptDecoder(THREE.MeshoptDecoder).loadAsync(file), print ? new THREE.TextureLoader().loadAsync(print) : null]).then(([{ scene }, picture]) => {
  const out = { picture }; if (picture) { picture.flipY = false; picture.anisotropy = 16; } scene.traverse((o) => { if (!o.isMesh) return; const g = o.geometry; g.setAttribute('tint', g.attributes._tint); g.setAttribute('surf', g.attributes._surf); g.deleteAttribute('_tint'); g.deleteAttribute('_surf'); out[o.name] = g; }); return out;
}, (e) => { delete files[file]; throw e; }));

export function createCockpit() {
  const root = new THREE.Group(), hub = new THREE.Group(), wheel = new THREE.Group(), pod = new THREE.Group(), rear = new THREE.Group(), eye = new THREE.Vector3(...CABINS.gt.eye), empty = new THREE.BufferGeometry();
  const atlas = createAtlas(), skins = createSkins(atlas), screen = createScreen(); hub.add(wheel); root.add(hub, pod, rear);
  const mesh = (to, material, geometry = empty, casts = true) => {
    const m = new THREE.Mesh(geometry, material); m.castShadow = casts; m.receiveShadow = casts; m.visible = geometry !== empty; to.add(m);
    // Of our own parts only the big ones throw a shadow: they come first in the list of triangles.
    m.onBeforeShadow = () => m.geometry.setDrawRange(0, m.geometry.userData.casts ?? Infinity); m.onAfterShadow = () => m.geometry.setDrawRange(0, Infinity);
    return m;
  };
  const show = (m, geometry, own) => { if (m.userData.own) m.geometry.dispose(); m.geometry = geometry ?? empty; m.userData.own = own; m.visible = !!geometry?.attributes.position; };
  const kinds = (to) => ({ main: mesh(to, skins.main), gloss: mesh(to, skins.gloss), print: mesh(to, skins.print, empty, false), signs: mesh(to, skins.signs, empty, false) }), cabin = kinds(root), devices = kinds(root), turning = kinds(wheel), plate = mesh(wheel, skins.main, empty, false);
  const guard = mesh(root, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide })); guard.receiveShadow = false;
  // Drawn from near to far and before the body, so that hidden points cost nothing.
  turning.main.renderOrder = turning.gloss.renderOrder = -3; devices.main.renderOrder = devices.gloss.renderOrder = -2; cabin.main.renderOrder = cabin.gloss.renderOrder = -1;

  // Display behind its glass, and the shift lights: one mesh, every lamp reads its own point of the texture.
  mesh(pod, screen.material, new THREE.PlaneGeometry(PANE.w, PANE.h).rotateY(Math.PI).translate(0, -0.007, -0.0012), false);
  const lamps = Array.from({ length: LAMPS }, (_, i) => { const g = rbox(0.0118, 0.0062, 0.003, 0.0012, 1), uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, (i + 0.5) / LAMPS, 0.5); return g.translate(((LAMPS - 1) / 2 - i) * 0.0168, 0.0655, 0.0002); });
  mesh(pod, screen.lamps, THREE.mergeGeometries(lamps), false);
  // The view back: a flat screen under the roof, over the horizon and beside the line of sight.
  const mirror = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), glass = new THREE.ShapeGeometry(new THREE.Shape(roundRect(1, 0.271, 0.034).map(([x, y]) => new THREE.Vector2(x, y)))), p = glass.attributes.position, uv = glass.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) + 0.5, p.getY(i) / 0.271 + 0.5);
  const back = mesh(rear, mirror, glass.rotateY(Math.PI), false); back.position.z = -0.0085;

  // Paints what the file marks as cage in the colour of the make.
  function paint(g, colour) { const t = g.attributes.tint, a = t.array; for (let i = 0; i < a.length; i += 4) if (a[i + 3] === 1) { a[i] = colour >> 16; a[i + 1] = colour >> 8 & 255; a[i + 2] = colour & 255; } t.needsUpdate = true; }

  let wanted = null;
  // Fits out the cabin for a make. Ready when its promise is; of several calls the last one counts.
  async function setModel(next) {
    const name = MAKES[next] ? next : 'porsche'; if (name === wanted) return files[CABINS[MAKES[name].cabin].file]; wanted = name;
    const make = MAKES[name], C = CABINS[make.cabin], parts = await loadCabin(C); if (wanted !== name) return;
    atlas.clear(); eye.set(...C.eye); hub.position.set(...C.hub.at); hub.rotation.set(...C.hub.turn); for (const [g, place] of [[pod, C.pod], [rear, C.rear]]) { g.position.set(...place.at); g.rotation.set(...place.turn); g.scale.setScalar(1); } pod.scale.setScalar(C.pod.size); back.scale.setScalar(C.rear.w);
    paint(parts.still, make.cage); show(cabin.main, parts.still); show(cabin.gloss, parts['still-gloss']); if (parts.picture) skins.setPrint(parts.picture); show(cabin.print, parts['still-print']); show(cabin.signs, buildSigns(atlas, C, make).signs, true);
    const [[fx, fy, fz], [bx, by, bz]] = C.roof; show(guard, new THREE.BufferGeometry().setFromPoints([[-fx, fy, fz], [fx, fy, fz], [bx, by, bz], [-bx, by, bz]].map((q) => new THREE.Vector3(...q))).setIndex([0, 1, 2, 0, 2, 3]), true);
    const own = buildDevices(atlas, C, make); for (const k of ['main', 'gloss', 'signs']) show(devices[k], own[k], true);
    if (make.wheel) { const w = buildWheel(atlas, make); for (const k of ['main', 'gloss', 'signs']) show(turning[k], w[k], true); show(plate, null); }
    show(turning.print, make.wheel ? null : parts['wheel-print']); if (!make.wheel) { show(turning.main, parts.wheel); show(turning.gloss, parts['wheel-gloss']); const w = wheelSigns(atlas, C, make); show(turning.signs, w.signs, true); show(plate, w.main, true); }
    screen.setLayout(make.display);
  }
  // The typeface may arrive after the first drawing.
  document.fonts?.load(`600 20px "Saira Condensed"`).then(() => { atlas.redraw(); screen.redraw(); }, () => {});

  return {
    root, setModel, mirror, eye, display: screen.show,
    // turn: -1..1
    steer(turn) { wheel.rotation.z = turn * TURN; },
  };
}
