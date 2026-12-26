// Where the viewer sits: in the car, on a calm arm behind it, on a car driving ahead, at the cameras of a TV crew.
import * as THREE from '../vendor/three.min.js';

export const CAMERAS = ['cockpit', 'chase', 'front', 'tv'];
const turn = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

// Places for TV cameras: behind the barrier, where no fence stands. Low ones for long shots, some higher up for the overview.
// Of all places around a spot the one with the clearest view of the car on its way there is taken: no fence, post or
// building in between. Returns [{ at, s (m along the track), room (how much of the scene around the car) }].
export function tvPlaces({ pts, length, rails, behind, at, taken }) {
  const out = [], n = pts.length, count = Math.max(3, Math.round(length / 44)), sample = (s) => pts[Math.round((((s % length) + length) % length) / length * (n - 1))];
  const hidden = (x, z, s, k, o, d) => {
    let sum = 0;
    for (let back = 34; back >= -6; back -= 4) {
      const c = sample(s - back), dx = c.x - x, dz = c.z - z, long = Math.hypot(dx, dz); if (sample(s - back * d / (o + d)).fence[k]) sum += 1;
      for (const t of taken) { const f = Math.max(0, Math.min(1, ((t.x - x) * dx + (t.z - z) * dz) / long ** 2)); if (f < 0.95 && Math.hypot(x + dx * f - t.x, z + dz * f - t.z) < t.r * 0.62) { sum += 2; break; } }
    }
    return sum;
  };
  for (let k = 0; k < count; k++) {
    const mid = (k + 0.5) / count * length, high = [2.5, 3.6, 5.6][k % 3]; let best = null;
    for (const shift of [0, 5, -5, 10, -10, 15, -15]) for (const side of [-1, 1]) for (const d of [3.2, 1.5]) {
      const s = (((mid + shift) % length) + length) % length, p = sample(s), i = side < 0 ? 0 : 1, o = rails[i][p.i]; if (!o || p.fence[i]) continue;
      const [x, z] = at(p, side * (o + d)); if (behind(x, z) < 1 || taken.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + 0.5)) continue;
      const price = hidden(x, z, s, i, o, d) + Math.abs(shift) * 0.06 + (Math.abs(p.turn) > 0.1 && Math.sign(p.turn) !== side ? 0.8 : 0) + (k % 2 === i ? 0 : 0.3); if (!best || price < best.price) best = { price, at: new THREE.Vector3(x, high, z), s };
    }
    if (!best) { const p = sample(mid), [x, z] = at(p, Math.sign(p.turn || 1) * 8.7); if (behind(x, z) > -1.6) best = { at: new THREE.Vector3(x, 3.2, z), s: mid }; }
    if (best) out.push({ at: best.at, s: best.s, room: [1, 1.5, 1.9][k % 3] });
  }
  return out;
}

// Vibration of a mount: a few sines that never meet, so it does not swing in time. Returns -1..1.
const tremble = (t, seed) => Math.sin(t * 71.3 + seed) * 0.4 + Math.sin(t * 43.7 + seed * 2.1) * 0.35 + Math.sin(t * 27.1 + seed * 3.7) * 0.25;

export function createCameras() {
  let heading = null, arm = 0, bank = 0, nod = 0, tvAt = null, zoom = 20, look = 0;
  const here = new THREE.Vector3(), offset = new THREE.Vector3();
  return {
    reset() { heading = null; tvAt = null; },
    // Sets camera position, direction and fov, and for post.js in userData.focus how far away it is sharp and how much it blurs behind that. c: { view, p, v, dt, time, car, body, yaw, bend, push, side, pitch, roll, shake, ahead(m, lateral m), tv, s and length (m) }.
    // Returns true when the picture jumped to another place.
    place(camera, c) {
      const { p, dt } = c, fast = Math.min(1, Math.abs(c.v) / 70), k = (rate) => Math.min(1, dt * rate), rough = fast * Math.min(1, fast + 0.25); let cut = false; camera.userData.focus = null;
      if (c.view === 'cockpit') {
        look += (Math.max(-0.3, Math.min(0.3, c.bend * 0.3)) - look) * k(5); camera.fov = 57 + fast * 4;
        camera.position.copy(c.car.eye).add(offset.set(-c.side * 0.03 + c.shake.x, c.shake.y, -c.push * 0.035)).applyMatrix4(c.body.matrixWorld);
        // The head gives way a moment later than the seat: it nods under braking and leans into the bend.
        nod += (c.push * 0.012 - nod) * k(7); camera.rotation.set(-0.1 + c.pitch * 0.6 + nod + tremble(c.time, 1) * rough * 0.0007, c.yaw - look, -c.roll * 0.55 - c.side * 0.012 + tremble(c.time, 5) * rough * 0.0006);
      } else if (c.view === 'chase') {
        if (heading === null) { heading = p.h; arm = 0; cut = true; }
        heading += turn(heading, p.h) * k(3.4); arm += (c.push * 0.7 + fast * 0.7 - arm) * k(1.8);                // falls back under power, closes up when braking
        const d = 6.2 + arm; camera.fov = 43 + fast * 6;
        camera.position.set(p.x - Math.sin(heading) * d, 1.72 + c.shake.y * 1.2, p.z + Math.cos(heading) * d); camera.lookAt(p.x + Math.sin(p.h) * 3.6, 0.72, p.z - Math.cos(p.h) * 3.6);
        bank += (c.side * -0.014 - bank) * k(3); camera.rotateZ(bank); camera.rotateX(tremble(c.time, 2) * rough * 0.0005);
      } else if (c.view === 'front') {
        const q = c.ahead(9.4, 2); camera.fov = 25; camera.position.set(q.x, 0.82 + c.shake.y * 1.5, q.z); camera.lookAt(p.x, 0.62, p.z); camera.rotateX(tremble(c.time, 3) * rough * 0.0006); camera.rotateZ(tremble(c.time, 4) * rough * 0.0008); camera.userData.focus = { at: 9.6, blur: 5.5 };
      } else {
        // The next camera ahead has the picture until the car is past it: it comes closer, swings by, cut.
        here.set(p.x, 0.62, p.z); const ahead = (q) => (((q.s - c.s + 7) % c.length) + c.length) % c.length; let best = null; for (const q of c.tv) if (!best || ahead(q) < ahead(best)) best = q;
        cut = best !== tvAt; tvAt = best; if (best) camera.position.copy(best.at); else camera.position.set(p.x + 12, 5, p.z + 12);
        // The operator pulls the zoom a little late and never holds quite still.
        const d = camera.position.distanceTo(here), want = Math.max(6.5, Math.min(38, 2 * Math.atan(2.45 * (best?.room ?? 1.4) / d) * 57.3)); zoom = cut ? want : zoom + (want - zoom) * k(3.2); camera.fov = zoom;
        here.x += Math.sin(c.time * 0.9) * 0.1; here.y += Math.sin(c.time * 1.3 + 2) * 0.06 + (best?.room ?? 1) * 0.3; camera.lookAt(here); camera.userData.focus = { at: d, blur: Math.min(8, 90 / camera.fov) };
      }
      return cut;
    },
  };
}
