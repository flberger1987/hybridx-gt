// Gets a part of a 3D scene ready before it is drawn for the first time. The first draw would compile every shader and
// upload every picture at once and hold up the page: seconds in Chrome on a Mac, and the page steers real cars meanwhile.
// Here the shaders are compiled side by side in the background, and the pictures go up one by one with a break between.
import * as THREE from '../vendor/three.min.js';

const pause = () => new Promise((done) => setTimeout(done));
const SHADOW_SIDE = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };
const kept = [];                       // three.js throws a shader away with its last material, so the stand-ins stay

// What the shadow map draws a mesh with, as three.js derives it (WebGLShadowMap). It is made there only while drawing.
function shadowOf(mesh) {
  const m = mesh.material, twin = mesh.clone(false); twin.material = new THREE.MeshDepthMaterial({ side: m.shadowSide ?? SHADOW_SIDE[m.side], map: m.map, alphaMap: m.alphaMap, alphaTest: m.alphaToCoverage ? 0.5 : m.alphaTest });
  kept.push(twin.material); return twin;
}
const pictures = (m) => [...Object.values(m), ...Object.values({ ...m.uniforms, ...m.userData.u }).map((u) => u?.value)].filter((v) => v?.isTexture && !v.isRenderTargetTexture && v.image);

// No graphics card: the processor would draw, and the same processor steers the cars and listens to the keys.
export function drawnByProcessor(renderer) { const gl = renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info'); return /swiftshader|llvmpipe|software/i.test(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : ''); }

// part: what is new. home: the scene with the lights it will stand in, if it is not there yet. targets: everything it is
// drawn to (null = the canvas): each kind has its own shaders. shadows: a linear target when it throws shadows.
export async function ready(renderer, part, camera, { home = null, targets = [null], shadows = null } = {}) {
  const compile = (what, to, scene) => { const was = renderer.getRenderTarget(); renderer.setRenderTarget(to); const job = renderer.compileAsync(what, camera, scene); renderer.setRenderTarget(was); return job; };
  for (const to of targets) await compile(part, to, home);
  const maps = new Set(), twins = new THREE.Group(), seen = new Set();
  part.traverse((o) => {
    for (const m of [o.material ?? []].flat()) for (const t of pictures(m)) maps.add(t);
    if (!shadows || !o.isMesh || !o.castShadow || o.customDepthMaterial || Array.isArray(o.material)) return;
    const m = o.material, kind = [m.side, m.shadowSide, !!m.map, m.map?.channel, !!m.alphaMap, m.alphaTest > 0, m.alphaToCoverage, o.isInstancedMesh, !!o.geometry.attributes.color, !!o.geometry.attributes.uv1].join(); if (!seen.has(kind)) { seen.add(kind); twins.add(shadowOf(o)); }
  });
  if (twins.children.length) await compile(twins, shadows, home ?? part);
  for (const t of maps) { await pause(); renderer.initTexture(t); }
}
