// Along the track: concrete elements with the arrows of a Carrera HYBRID track (outside white and blue, inside white and
// red, pointing the way), tyre stacks behind a rubber belt in the curves, catch fence, boards.
import * as THREE from '../../vendor/three.min.js';
import { ROAD, random, clamp, drawn, wear, worn, word, ribbon, bent, runs, instanced } from './kit.js';
import { KERB_W, RUNOFF_W, GRAVEL_W } from './surface.js';

const NEAR = 9.1, FAR = ROAD + KERB_W + RUNOFF_W + GRAVEL_W + 0.4;
export const WALL_H = 0.95;
const TILE = 10;                              // metres of wall in one picture: four elements of 2.5 m
const PAINT = { Out: ['#2a6794', '#cfcdc4'], In: ['#a02b26', '#cfcdc4'] };

// How far from the centre line the barrier stands on each side, 0 = no room. Outside a curve it stands further back
// (p.wide: 0..1, left and right), as far as no building is in the way.
export function planRails(pts, clear, at, blocked) {
  const n = pts.length, ring = (i) => (i + n - 1) % (n - 1); for (const p of pts) p.wide = [0, 0];
  return [-1, 1].map((side, k) => {
    const least = (list, r) => list.map((_, i) => { let m = 1e9; for (let j = -r; j <= r; j++) m = Math.min(m, list[ring(i + j)]); return m; }), calm = (list, r) => list.map((_, i) => { let s = 0; for (let j = -r; j <= r; j++) s += list[ring(i + j)]; return s / (2 * r + 1); });
    const most = pts.map((p) => { for (let d = NEAR; d < FAR + 0.8; d += 0.4) if (blocked(...at(p, side * d))) return clamp((d - 0.9 - NEAR) / (FAR - NEAR)); return 1; }), free = calm(least(most, 5), 5);
    pts.forEach((p, i) => { p.wide[k] = Math.min(clamp((-side * p.turn - 0.06) * 1.8), free[i]); });
    const want = pts.map((p) => NEAR + (FAR - NEAR) * p.wide[k]);
    const room = pts.map((p, i) => { if (side * p.bend * NEAR > 0.72) return 0; for (let d = want[i]; d >= NEAR - 0.01; d -= 0.4) if (clear(...at(p, side * d)) >= d - 0.12) return d; return 0; });
    const off = pts.map((_, i) => { if (!room[i]) return 0; let m = 1e9; for (let j = -6; j <= 6; j++) { const r = room[ring(i + j)]; if (r) m = Math.min(m, r); } return m; });
    return off.map((o, i) => { if (!o) return 0; let s = 0, c = 0; for (let j = -6; j <= 6; j++) { const r = off[ring(i + j)]; if (r) { s += r; c++; } } return Math.min(s / c, off[i] + 0.6); });
  });
}

// Four painted elements side by side: x along the track, y from top to bottom.
function arrows([colour, white], seed, noise, rubber) {
  return drawn(2048, 256, (g, w, h) => {
    const rnd = random(seed), e = w / 4, tip = h * 0.42;
    g.fillStyle = '#9a978e'; g.fillRect(0, 0, w, h); g.fillStyle = white; g.fillRect(0, h * 0.03, w, h * 0.97);
    g.fillStyle = colour; for (let k = -1; k < 5; k++) { const x = k * e + e * 0.1; g.beginPath(); g.moveTo(x, h * 0.03); g.lineTo(x + e / 2, h * 0.03); g.lineTo(x + e / 2 + tip, h / 2); g.lineTo(x + e / 2, h); g.lineTo(x, h); g.lineTo(x + tip, h / 2); g.fill(); }
    for (let k = 0; k < 4; k++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '70,66,58' : '255,252,240'},${rnd() * 0.09})`; g.fillRect(k * e, 0, e, h); }     // no element looks like the next
    // Chips down to the concrete, black marks of tyres, water runs, dirt from below.
    const chip = rubber ? [38, 37, 36] : [142, 138, 129], joint = (x) => Math.max(0, 1 - Math.abs((x * 4 + 0.5) % 1 - 0.5) * 22);
    worn(g, w, h, noise, { colour: chip, amount: (x, y) => (rubber ? 0.08 : 0.17) + 0.34 * y ** 3 + 0.42 * joint(x) + 0.3 * Math.max(0, 0.06 - y) * 16, shift: seed * 41, size: 1.25, soft: 0.045, part: 3 });
    for (let k = 0; k < 26; k++) { const x = rnd() * w, y = h * (0.35 + rnd() * 0.5), len = 40 + rnd() * 330, l = g.createLinearGradient(x, 0, x + len, 0); l.addColorStop(0, 'rgba(20,20,21,0)'); l.addColorStop(0.3, `rgba(20,20,21,${0.1 + rnd() * 0.32})`); l.addColorStop(1, 'rgba(20,20,21,0)'); g.fillStyle = l; g.fillRect(x, y, len, 2 + rnd() * 9); }
    wear(g, 0, 0, w, h, rnd, { specks: 2600, runs: 120, alpha: 0.17, dark: '40,36,30' });
    const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, 'rgba(50,46,40,.22)'); l.addColorStop(0.1, 'rgba(50,46,40,.04)'); l.addColorStop(0.62, 'rgba(60,51,40,.03)'); l.addColorStop(0.86, 'rgba(60,50,37,.36)'); l.addColorStop(1, 'rgba(46,38,28,.82)'); g.fillStyle = l; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 40; k++) { const x = rnd() * w, r = 20 + rnd() * 60, q = g.createRadialGradient(x, h, 2, x, h, r); q.addColorStop(0, 'rgba(58,47,33,.5)'); q.addColorStop(1, 'rgba(58,47,33,0)'); g.fillStyle = q; g.fillRect(x - r, h - r, 2 * r, r); }
    for (let k = 0; k < 4; k++) { const x = k * e; g.fillStyle = 'rgba(16,15,14,.95)'; g.fillRect(x - 2.5, 0, 5, h); g.fillStyle = 'rgba(240,236,224,.3)'; g.fillRect(x + 2.5, 0, 2, h); if (x === 0) { g.fillStyle = 'rgba(16,15,14,.95)'; g.fillRect(w - 2.5, 0, 3, h); }
      if (rubber) for (const o of [0.5, 0.02, 0.98]) for (const y of [0.16, 0.84]) { g.fillStyle = 'rgba(28,27,26,.9)'; g.beginPath(); g.arc(x + e * o, h * y, 5, 0, 7); g.fill(); }
      else { g.fillStyle = 'rgba(24,22,20,.85)'; g.fillRect(x + e * 0.22, h * 0.9, e * 0.1, h * 0.1); g.fillRect(x + e * 0.68, h * 0.9, e * 0.1, h * 0.1); } }
  });
}
// Welded mesh with a wire rope every half metre. From afar the picture gets smaller and turns into a grey veil by itself.
const meshPicture = () => drawn(256, 256, (g, w) => { g.clearRect(0, 0, w, w); g.strokeStyle = 'rgba(158,164,168,.9)'; g.lineWidth = 2.2; g.beginPath(); for (let k = 0; k < 8; k++) { const a = (k + 0.5) * 32; g.moveTo(a, 0); g.lineTo(a, w); g.moveTo(0, a); g.lineTo(w, a); } g.stroke(); g.strokeStyle = 'rgba(112,118,122,1)'; g.lineWidth = 6; g.beginPath(); g.moveTo(0, 3); g.lineTo(w, 3); g.stroke(); });

export const BOARDS = [['HybridX RING', '#17191c', '#dcdad3'], ['HybridX', '#d5d3cb', '#1b1d20']];
export function barrierMaterials(noise) {
  const board = drawn(1536, 384, (g, w) => { const rnd = random(31); BOARDS.forEach(([text, bg, fg], i) => { const y = i * 192; g.fillStyle = bg; g.fillRect(0, y, w, 192); word(g, text, w / 2, y + 100, 128, fg, 7, 600); g.fillStyle = '#a3231f'; g.fillRect(0, y + 180, w, 12); wear(g, 0, y, w, 192, rnd, { specks: 700, runs: 30, alpha: 0.13 }); g.strokeStyle = 'rgba(0,0,0,.4)'; for (let x = 0; x <= w; x += w / 3) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 192); g.stroke(); } }); }, { repeat: false });
  const two = { side: THREE.DoubleSide };
  return {
    wallOut: new THREE.MeshStandardMaterial({ map: arrows(PAINT.Out, 5, noise), roughness: 0.74 }), wallIn: new THREE.MeshStandardMaterial({ map: arrows(PAINT.In, 6, noise), roughness: 0.74 }),
    beltOut: new THREE.MeshStandardMaterial({ map: arrows(PAINT.Out, 15, noise, true), roughness: 0.62, ...two }), beltIn: new THREE.MeshStandardMaterial({ map: arrows(PAINT.In, 16, noise, true), roughness: 0.62, ...two }),
    fence: new THREE.MeshStandardMaterial({ map: meshPicture(), transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.55, metalness: 0.3 }),
    board: new THREE.MeshStandardMaterial({ map: board, roughness: 0.6 }), tyre: new THREE.MeshStandardMaterial({ roughness: 0.88 }),
  };
}

// Marks every sample that has a fence: p.fence[0] left, [1] right.
export function buildBarriers(group, parts, materials, { pts, rails, clear, at, behind, tone, taken, fine }) {
  for (const p of pts) p.fence = [false, false];
  const posts = [], fences = [], stacks = [], tops = [], rnd = random(pts.length + 5);
  // Turns a ribbon so that the picture runs along the track and stands upright.
  const upright = (g, high, side) => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) { const v = clamp(uv.getX(i) / high); uv.setXY(i, uv.getY(i), side < 0 ? 1 - v : v); } return g; };
  for (const side of [-1, 1]) {
    // face: points [distance to the centre line, height] from the ground up, or from the road outwards.
    const soft = rails[side < 0 ? 0 : 1], face = (list) => (side < 0 ? list.map(([l, y]) => [-l, y]).reverse() : list);
    for (const run of runs(pts, (p) => soft[p.i] > 0)) {
      if (run.length < 8) continue;
      const o = (p) => soft[p.i];
      // Own length of the barrier, rounded so that whole elements fit: outside of a bend it is longer than the road.
      let sum = 0, last = null; const own = new Map(); for (const p of run) { const [x, z] = at(p, side * o(p)); if (last) sum += Math.hypot(x - last[0], z - last[1]); last = [x, z]; own.set(p, sum); }
      const fit = Math.max(1, Math.round(sum / 2.5)) * 2.5 / sum / TILE, along = (p) => own.get(p) * fit;
      const deep = new Map(run.map((p) => { let d = 0.06; while (d < 0.3 && clear(...at(p, side * (o(p) + d + 0.04))) >= o(p) + d + 0.03) d += 0.04; return [p, d]; }));
      const outside = (p) => -side * p.turn, open = (p, d) => clear(...at(p, side * (o(p) + d))) > o(p) + d - 0.2;
      // Concrete: foot, face, top, back.
      parts.add(`wall${tone(side)}`, upright(ribbon(run, (p) => face([[o(p) - 0.05, 0], [o(p) - 0.015, 0.2], [o(p), WALL_H]]), { along }), WALL_H + 0.01, side));
      parts.add('concrete', bent(run, (p) => { const a = o(p), d = deep.get(p); return face([[a, WALL_H], [a + d * 0.12, WALL_H + 0.02], [a + d, WALL_H + 0.02], [a + d, 0]]); }, { along: (p) => own.get(p) }));
      // Tyres and belt in front of it, outside the curves.
      for (const part of runs(run, (p) => outside(p) > 0.3 && o(p) > NEAR + 2.2)) {
        if (part.length < 4) continue;
        parts.add(`belt${tone(side)}`, upright(ribbon(part, (p) => face([[-0.02, 0.1], [0, 0.55], [0.02, 0.98]].map(([d, y]) => [o(p) - 1.42 + d, y])), { along }), 0.885, side));
        let next = -1; for (const p of part) { const s = own.get(p); if (s < next) continue; next = s + 0.67; stacks.push([...at(p, side * (o(p) - 1.05)), rnd()]); tops.push([...at(p, side * (o(p) - 0.38)), rnd()]); }
      }
      // Catch fence: outside the curves and in front of people.
      const guarded = (p) => outside(p) > 0.1 || taken.some((t) => t.people && Math.hypot(t.x - at(p, side * o(p))[0], t.z - at(p, side * o(p))[1]) < t.r + 7);
      for (const part of runs(run, (p) => guarded(p) && open(p, 0.8))) {
        if (part.length < 5) continue; for (const p of part) p.fence[side < 0 ? 0 : 1] = true; const l = (p, d) => side * (o(p) + d);
        fences.push(ribbon(part, (p) => [[l(p, 0.42), 0.95], [l(p, 0.42), 3.35], [l(p, 0.02), 3.95]], { uScale: 1.6, along: (p) => own.get(p) * 1.6 }));
        let next = -1; for (const p of part) { const s = own.get(p); if (s < next && p !== part.at(-1)) continue; next = s + 3.75; posts.push([p, side, o(p)]); }
      }
    }
  }
  for (const f of fences) { const uv = f.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i)); parts.add('fence', f); }
  for (const [p, side, o] of posts) {
    const f = new THREE.Matrix4().makeRotationY(-p.h).setPosition(...((q) => [q[0], 0, q[1]])(at(p, side * (o + 0.46))));
    parts.box('galva', f, 0, 0, 0, 0.09, 3.36, 0.12); parts.bar('galva', f, [0, 3.33, 0], [-side * 0.42, 3.98, 0], 0.08, 0.1);
  }
  // Tyres: a stack of five behind the belt, only the upper ones in the second row.
  const ring = (from, to) => { const list = []; for (let k = from; k < to; k++) list.push([0.2, k * 0.212 + 0.03], [0.3, k * 0.212 + 0.012], [0.335, k * 0.212 + 0.106], [0.3, k * 0.212 + 0.2], [0.2, k * 0.212 + 0.185]); return new THREE.LatheGeometry(list.map(([x, y]) => new THREE.Vector2(x, y)), fine ? 11 : 7); };
  const grey = new THREE.Color(), set = (o, [x, z, r], i, m) => { o.position.set(x + (r - 0.5) * 0.05, 0, z + (r * 7 % 1 - 0.5) * 0.05); o.rotation.y = r * 6; const v = 0.022 + (r * 13 % 1) * 0.03; m.setColorAt(i, grey.setRGB(v * 1.03, v, v * 0.94)); };
  instanced(group, ring(0, 5), materials.tyre, stacks, set); instanced(group, ring(3, 5), materials.tyre, tops, set, { cast: false });

  // A few boards, in pairs, on straights where the view goes and nothing else stands.
  let since = 60;
  for (const side of [-1, 1]) for (const part of runs(pts, (p) => Math.abs(p.turn) < 0.05 && rails[side < 0 ? 0 : 1][p.i] > 0)) {
    const step = part[1].s - part[0].s, need = Math.round(13 / step);
    for (let i = 4; i + need < part.length; i += need) {
      const slice = part.slice(i, i + need), l = side * (rails[side < 0 ? 0 : 1][part[i].i] + 1.15), mid = slice[need >> 1], [x, z] = at(mid, l); since += 13;
      if (since < 62 || !slice.every((p) => behind(...at(p, l)) > 0.7 && behind(...at(p, l * 1.15)) > 0.7) || taken.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + 8)) continue; since = 0;
      const f = new THREE.Matrix4().makeRotationY(-mid.h - side * Math.PI / 2).setPosition(x, 0, z);         // z towards the road
      for (const [row, dx] of [[0, -3.1], [1, 3.1]]) {
        const g = new THREE.PlaneGeometry(6, 0.75), uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setY(k, (uv.getY(k) + (1 - row)) / 2); parts.add('board', g, new THREE.Matrix4().makeTranslation(dx, 1.62, 0.04).premultiply(f));
        parts.box('steelDark', f, dx, 1.225, 0, 6.06, 0.79, 0.06); for (const a of [-2.4, 0, 2.4]) parts.box('galva', f, dx + a, 0, -0.08, 0.07, 1.95, 0.07);
      }
      taken.push({ x, z, r: 7 });
    }
  }
}
