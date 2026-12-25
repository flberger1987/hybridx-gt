// Where the viewer sits: in the car, on a calm arm behind it, on a car driving ahead, at the cameras of a TV crew.
import * as THREE from '../vendor/three.min.js';

export const CAMERAS = ['cockpit', 'chase', 'front', 'tv'];
const turn = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

// Places for TV cameras: behind the barrier, where no fence stands. Low ones for long shots, some higher up for the overview.
// Returns [{ at, s (m along the track), room (how much of the scene around the car) }].
export function tvPlaces({ pts, length, rails, behind, at, taken }) {
  const out = [], n = pts.length, count = Math.max(3, Math.round(length / 44));
  for (let k = 0; k < count; k++) for (const shift of [0, 6, -6, 12, -12]) {
    const s = (((k + 0.5) / count * length + shift) % length + length) % length, p = pts[Math.round(s / length * (n - 1))], order = Math.abs(p.turn) > 0.1 ? [Math.sign(p.turn), -Math.sign(p.turn)] : k % 2 ? [1, -1] : [-1, 1], high = [2.5, 3.6, 5.6][k % 3]; let found = null;
    for (const side of order) { const o = rails[side < 0 ? 0 : 1][p.i]; if (!o || p.fence[side < 0 ? 0 : 1]) continue; for (const d of [3.2, 1.5]) { const [x, z] = at(p, side * (o + d)); if (behind(x, z) < 1 || taken.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + 0.5)) continue; found = new THREE.Vector3(x, high, z); break; } if (found) break; }
    if (!found && shift === -12) { const [x, z] = at(p, order[0] * 8.7); if (behind(x, z) > -1.6) found = new THREE.Vector3(x, 3.2, z); }
    if (found) { out.push({ at: found, s, room: [1, 1.5, 1.9][k % 3] }); break; }
  }
  return out;
}

export function createCameras() {
  let heading = null, arm = 0, tvAt = null, zoom = 20, look = 0;
  const here = new THREE.Vector3(), offset = new THREE.Vector3();
  return {
    reset() { heading = null; tvAt = null; },
    // Sets camera position, direction and fov. c: { view, p, v, dt, time, car, body, yaw, bend, push, side, pitch, roll, shake, ahead(m, lateral m), tv, s and length (m) }.
    // Returns true when the picture jumped to another place.
    place(camera, c) {
      const { p, dt } = c, fast = Math.min(1, Math.abs(c.v) / 70), k = (rate) => Math.min(1, dt * rate); let cut = false;
      if (c.view === 'cockpit') {
        look += (Math.max(-0.3, Math.min(0.3, c.bend * 0.3)) - look) * k(5); camera.fov = 57 + fast * 4;
        camera.position.copy(c.car.eye).add(offset.set(-c.side * 0.03 + c.shake.x, c.shake.y, -c.push * 0.035)).applyMatrix4(c.body.matrixWorld);
        camera.rotation.set(-0.1 + c.pitch * 0.6, c.yaw - look, -c.roll * 0.55 - c.side * 0.012);
      } else if (c.view === 'chase') {
        if (heading === null) { heading = p.h; arm = 0; cut = true; }
        heading += turn(heading, p.h) * k(3.4); arm += (c.push * 0.7 + fast * 0.7 - arm) * k(1.8);                // falls back under power, closes up when braking
        const d = 6.2 + arm; camera.fov = 43 + fast * 6;
        camera.position.set(p.x - Math.sin(heading) * d, 1.72 + c.shake.y * 1.2, p.z + Math.cos(heading) * d); camera.lookAt(p.x + Math.sin(p.h) * 3.6, 0.72, p.z - Math.cos(p.h) * 3.6);
      } else if (c.view === 'front') {
        const q = c.ahead(9.4, 2); camera.fov = 25; camera.position.set(q.x, 0.82 + c.shake.y * 1.5, q.z); camera.lookAt(p.x, 0.62, p.z);
      } else {
        // The next camera ahead has the picture until the car is past it: it comes closer, swings by, cut.
        here.set(p.x, 0.62, p.z); const ahead = (q) => (((q.s - c.s + 7) % c.length) + c.length) % c.length; let best = null; for (const q of c.tv) if (!best || ahead(q) < ahead(best)) best = q;
        cut = best !== tvAt; tvAt = best; if (best) camera.position.copy(best.at); else camera.position.set(p.x + 12, 5, p.z + 12);
        // The operator pulls the zoom a little late and never holds quite still.
        const d = camera.position.distanceTo(here), want = Math.max(6.5, Math.min(38, 2 * Math.atan(2.45 * (best?.room ?? 1.4) / d) * 57.3)); zoom = cut ? want : zoom + (want - zoom) * k(3.2); camera.fov = zoom;
        here.x += Math.sin(c.time * 0.9) * 0.1; here.y += Math.sin(c.time * 1.3 + 2) * 0.06 + (best?.room ?? 1) * 0.3; camera.lookAt(here);
      }
      return cut;
    },
  };
}
