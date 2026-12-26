// What the cars mirror: a small picture of the circuit in all six directions, taken from the middle of the own car. One
// side per frame; when all six are there they take the place of the last picture. In between the car moves on, so the
// paint works out where the mirrored ray meets the road or the barrier and looks there: the mirror image slides along the
// body smoothly instead of jumping ten times a second.
import * as THREE from '../vendor/three.min.js';

const HIGH = 0.7;                       // where it is taken from, metres above the road

export const PROBE_GLSL = `
  uniform samplerCube probeMap; uniform vec4 probeAt, probeWall; uniform vec2 probeSide;
  vec3 mirrored(vec3 viewDir, vec3 n, float rough, vec3 place) {
    if (probeAt.w < 0.5) return getIBLRadiance(viewDir, n, rough);
    vec3 r = normalize((vec4(normalize(mix(reflect(-viewDir, n), n, rough * rough)), 0.0) * viewMatrix).xyz), P = cameraPosition + (vec4(place, 0.0) * viewMatrix).xyz - probeAt.xyz;
    float side = dot(r.xz, probeWall.xy), off = dot(P.xz, probeWall.xy), t = abs(side) < 1e-3 ? 60.0 : ((side > 0.0 ? probeSide.x : -probeSide.y) - off) / side; if (t < 0.0 || P.y + ${HIGH.toFixed(1)} + r.y * t > 1.1) t = 60.0;
    if (r.y < -1e-3) t = min(t, (P.y + ${HIGH.toFixed(1)}) / -r.y);
    return textureLod(probeMap, P + r * t, rough * (1.8 - 0.8 * rough) * 7.0).rgb;
  }`;

export function createProbe(renderer, { size = 256 } = {}) {
  const make = () => new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  let front = make(), back = make(), side = 0, off = false, last = null; const at = new THREE.Vector3(), taken = [new THREE.Vector3(), new THREE.Vector3()], rig = new THREE.CubeCamera(0.3, 1800, back); rig.coordinateSystem = renderer.coordinateSystem; rig.updateCoordinateSystem();
  for (const c of rig.children) c.layers.enable(3);                                    // other cars too
  // at: middle and whether there is a picture. wall: direction across the track. side: how far the barrier is, right and left.
  const uniforms = { probeMap: { value: front.texture }, probeAt: { value: new THREE.Vector4(0, 0, 0, 0) }, probeWall: { value: new THREE.Vector4(1, 0, 0, 0) }, probeSide: { value: new THREE.Vector2(9, 9) } };
  function shoot(scene) {
    if (!side) { taken[1].copy(at); rig.position.copy(at); rig.updateMatrixWorld(true); }
    back.texture.generateMipmaps = side === 5; renderer.setRenderTarget(back, side); renderer.render(scene, rig.children[side]);
    if (++side < 6) return; side = 0; [front, back] = [back, front]; taken.reverse(); uniforms.probeMap.value = front.texture; uniforms.probeAt.value.set(taken[0].x, taken[0].y, taken[0].z, 1);
  }
  return {
    uniforms,
    // After the picture is drawn, for the next one. p: place and heading, speed in m/s, right, left: distance to the barrier.
    update(scene, p, speed, dt, right, left) {
      if (off) return;
      const far = !last || Math.hypot(p.x - last.x, p.z - last.z) > 12; last = { x: p.x, z: p.z }; if (far) side = 0;
      const ahead = far ? 0 : Math.min(speed * dt * 8, 9); at.set(p.x + Math.sin(p.h) * ahead, HIGH + 0.06, p.z - Math.cos(p.h) * ahead);      // it is looked at a few frames later
      uniforms.probeWall.value.set(Math.cos(p.h), Math.sin(p.h), 0, 0); uniforms.probeSide.value.set(right || 40, left || 40);
      const was = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; for (let i = far ? 6 : 1; i > 0; i--) shoot(scene); renderer.setRenderTarget(was); renderer.shadowMap.autoUpdate = auto;
    },
    cut() { last = null; },
    // Too dear for this device: the cars mirror the open sky again. false: it was off already.
    drop() { if (off) return false; off = true; uniforms.probeAt.value.w = 0; return true; },
  };
}
