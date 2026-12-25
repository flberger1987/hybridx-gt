// The driver's display and the shift lights above it. Drawn like the dashes of racing suppliers: gear in the middle, speed
// and lap beside it, one colour per meaning. It only draws when something it shows has changed.
import { tr } from '../i18n.js';
import * as THREE from '../../vendor/three.min.js';
import { FONT } from './skin.js';

export const PANE = { w: 0.262, h: 0.124 }, LAMPS = 15;
const W = 1024, H = 484, INK = '#f3f4f5', DIM = '#969ea7', LINE = '#272b30', GAS = '#4c9df2', BRAKE = '#e5343f', GOOD = '#46c98a', LATE = '#eba93a';
const LAMP = { off: [0.022, 0.024, 0.027], green: [0.02, 1.3, 0.2], amber: [1.9, 0.75, 0.01], red: [2.6, 0.03, 0.03], blue: [0.03, 0.75, 3] };

const seconds = (t) => { const m = /^(\d+):(\d+(?:\.\d+)?)$/.exec(t ?? ''); return m ? m[1] * 60 + +m[2] : null; };

export function createScreen() {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { alpha: false }), map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  // Coated glass without reflections: a low sun behind the car must not wash out the numbers.
  const material = new THREE.MeshBasicMaterial({ map, color: new THREE.Color(1.5, 1.5, 1.5), fog: false });
  // The picture is seen much smaller than it is drawn: a sharper step of it than the graphics card would take.
  material.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.rgb *= texture2D(map, vMapUv, -0.8).rgb + 0.004;'); };
  const light = new Float32Array(LAMPS * 4).fill(1), lampMap = new THREE.DataTexture(light, LAMPS, 1, THREE.RGBAFormat, THREE.FloatType); lampMap.minFilter = lampMap.magFilter = THREE.NearestFilter;
  const lamps = new THREE.MeshBasicMaterial({ map: lampMap, fog: false });

  let lit = null, shown = '', at = 0, urgent = '', order = ['speed', 'gear', 'times'];
  function setLamps(n, hot) {
    const key = hot ? 'hot' : n; if (key === lit) return; lit = key;
    for (let i = 0; i < LAMPS; i++) light.set(hot ? LAMP.blue : i >= n ? LAMP.off : i < 6 ? LAMP.green : i < 11 ? LAMP.amber : LAMP.red, i * 4), (light[i * 4 + 3] = 1);
    lampMap.needsUpdate = true;
  }
  const text = (t, x, y, size, colour = INK, align = 'left', weight = 800) => { g.font = FONT(size, weight); g.fillStyle = colour; g.textAlign = align; g.fillText(t, x, y); };
  // Digits of equal width, so the time does not dance.
  const digits = (t, right, y, size, colour = INK) => { g.font = FONT(size, 800); g.fillStyle = colour; g.textAlign = 'center'; const w = g.measureText('0').width; let x = right; for (const ch of [...String(t)].reverse()) { const k = /\d/.test(ch) ? w : /[-–+]/.test(ch) ? w * 0.78 : w * 0.5; g.fillText(ch, x - k / 2, y); x -= k; } };

  function draw(d) {
    g.fillStyle = '#07080a'; g.fillRect(0, 0, W, H); g.textBaseline = 'alphabetic';
    // Engine speed: a band over the full width, the last part is the red zone.
    const x0 = 22, x1 = W - 22, bar = (a, b, colour) => { g.fillStyle = colour; g.fillRect(x0 + (x1 - x0) * a, 18, (x1 - x0) * (b - a), 34); };
    bar(0, 0.9, '#1a1d21'); bar(0.9, 1, '#3d1216');
    if (d.engineOn) { bar(0, Math.min(d.rpm, 0.78), INK); if (d.rpm > 0.78) bar(0.78, Math.min(d.rpm, 0.9), LATE); if (d.rpm > 0.9) bar(0.9, d.rpm, BRAKE); }
    g.fillStyle = '#07080a'; for (let i = 1; i < 9; i++) g.fillRect(x0 + (x1 - x0) * i / 9 - 2, 18, 4, 34);
    if (!d.engineOn) { text(tr('Motor aus'), W / 2, 300, 128, INK, 'center', 600); return; }
    // Three blocks side by side, in the order of the make.
    const mid = order[1] === 'gear'; let x = 22; for (const name of order) { const w = name === 'gear' ? 292 : mid ? 316 : 296; BLOCKS[name](d, x, x + w); x += w + (mid ? 28 : 48); }
  }
  const gapOf = (d) => { const a = seconds(d.last), b = seconds(d.best); return a !== null && b !== null ? a - b : null; }, rule = (l, r) => { g.fillStyle = LINE; g.fillRect(l, 262, r - l, 2); };
  const BLOCKS = {
    // Speed, and how far the last lap was from the best.
    speed(d, l, r) {
      const gap = gapOf(d); rule(l, r); text(d.unit === 'KM/H' ? 'km/h' : String(d.unit).toLowerCase(), l + 2, 112, 42, DIM, 'left', 600); digits(d.speed, r, 240, 160);
      text(tr('Abstand'), l + 2, 308, 42, DIM, 'left', 600); digits(gap === null ? '–' : gap <= 0 ? '0.0' : `+${gap.toFixed(1)}`, r, 410, 108, gap === null ? DIM : gap <= 0 ? GOOD : LATE);
    },
    // Gear between brake and gas.
    gear(d, l, r) {
      text(d.gear, (l + r) / 2, 424, 460, d.hot ? LATE : INK, 'center');
      for (const [x, v, colour] of [[l, d.brake, BRAKE], [r - 26, d.out, GAS]]) { g.fillStyle = '#1a1d21'; g.fillRect(x, 82, 26, 360); const h = 360 * Math.max(0, Math.min(1, v)); g.fillStyle = colour; g.fillRect(x, 442 - h, 26, h); }
    },
    // This lap, last and best.
    times(d, l, r) {
      const gap = gapOf(d); rule(l, r); text(tr('Runde'), l, 112, 42, DIM, 'left', 600); digits(d.lap, r, 240, 130);
      text(tr('Letzte'), l, 324, 42, DIM, 'left', 600); digits(d.last, r, 329, 80, gap !== null && gap <= 0 ? GOOD : INK); text(tr('Beste'), l, 398, 42, DIM, 'left', 600); digits(d.best, r, 403, 80);
    },
  };

  return {
    material, lamps,
    // order: 'speed gear times' in any order
    setLayout(next) { order = next.split(' '); shown = ''; at = 0; },
    show({ speed, unit, gear, rpm = 0, hot = false, lap, last, best, engineOn = true, out = 0, brake = 0 }) {
      setLamps(engineOn ? Math.max(0, Math.min(LAMPS, Math.round((rpm - 0.4) / 0.54 * LAMPS))) : 0, engineOn && hot);
      const step = (v, n) => Math.round(Math.max(0, Math.min(1, v)) * n) / n, d = { speed, unit, gear, rpm: step(rpm, 60), hot, lap: lap ?? '–', last: last ?? '–', best: best ?? '–', engineOn, out: step(out, 25), brake: step(brake, 25) };
      const key = Object.values(d).join(); if (key === shown) return;
      // At most 25 pictures a second; gear and engine at once.
      const now = performance.now(), must = `${gear}${engineOn}${hot}`; if (now - at < 40 && must === urgent) return;
      shown = key; at = now; urgent = must; draw(d); map.needsUpdate = true;
    },
    redraw() { shown = ''; at = 0; },
  };
}
