// The cars of the 3D view: the driver's own one with its cockpit (cockpit.js), and the others on the track. The bodies
// come from gt3.js. Car space: x left, y up, z ahead, origin on the ground in the middle of the car. Metres.
import * as THREE from '../vendor/three.min.js';
import { createShell } from './gt3.js';
import { createCockpit, SEAT_X } from './cockpit.js';
import { carById } from './garage.js';

const LOCK = 0.5;                                                 // full lock of the front wheels, rad

// Another car on the track: seen from outside only, in the light version. probe: what the paint mirrors, or null (probe.js).
export async function loadRival(id, probe) {
  const shell = await createShell({ far: true, probe, lamps: true }), root = new THREE.Group(); root.add(shell.group); let wanted = null;
  const setCar = async (next) => { if (wanted === next) return; wanted = next; await shell.set(carById(next)); };
  await setCar(id);
  return { root, setCar, update(state, dt) { shell.wheels.move(state.steer * LOCK, state.speed, dt); shell.lights(state, dt); }, dispose: shell.dispose };
}

// The driver's own car.
export async function loadCar(id, probe) {
  const shell = await createShell({ probe, lamps: true }), root = new THREE.Group(), cockpit = createCockpit(); root.add(shell.group, cockpit.root);

  // The shadow on the road: the light version of the body, never drawn itself, and plain wheels.
  const shadow = new THREE.Group(), hidden = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }), wheel = new THREE.CylinderGeometry(1, 1, 1, 18).rotateZ(Math.PI / 2);
  const solid = new THREE.Mesh(new THREE.BufferGeometry(), hidden), tyres = [1, -1, 1, -1].map(() => new THREE.Mesh(wheel, hidden));
  for (const m of [solid, ...tyres]) { m.castShadow = true; shadow.add(m); }

  const eye = new THREE.Vector3(SEAT_X, 1, -0.12);
  let wanted = null, inside = null;
  // Puts another body on the car. The last call wins.
  async function setCar(next) {
    const car = carById(next); if (wanted === car.id) return; wanted = car.id;
    const s = await shell.set(car); if (wanted !== car.id) return shell.set(carById(wanted));
    // A cockpit made for this very body knows where the eye is; the other one is moved to it.
    await cockpit.setModel(car.model); if (wanted !== car.id) return;
    if (cockpit.eye) { eye.copy(cockpit.eye); cockpit.root.position.set(0, 0, 0); } else { [eye.y, eye.z] = s.eye; cockpit.root.position.set(0, eye.y - 1, eye.z + 0.12); }
    if (s.shadow) solid.geometry = s.shadow;
    tyres.forEach((t, i) => { const w = s.wheels[i >> 1]; t.position.set((i % 2 ? -1 : 1) * w.x, w.r, w.z); t.scale.set(w.wide, w.r, w.r); });
  }
  await setCar(id);

  return {
    root, shadow, setCar, display: cockpit.display, eye, mirror: cockpit.mirror,
    // Inside: cockpit, clear panes. Outside: dark panes, no cabin.
    seenFromInside(on) { if (inside === on) return; inside = on; cockpit.root.visible = on; shell.seenFromInside(on); },
    // steer -1..1, speed m/s, brakeOn, lights
    update(state, dt) { if (inside) cockpit.steer(state.steer); shell.wheels.move(state.steer * LOCK, state.speed, dt); shell.lights(state, dt); },
  };
}
