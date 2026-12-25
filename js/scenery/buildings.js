// Few buildings, but complete ones: pit building with race control, grandstands with people, start gantry, footbridge,
// marshal posts, floodlight masts. Local axes of a building: x along the track, y up, z away from the track.
import * as THREE from '../../vendor/three.min.js';
import { random, clamp, mix, drawn, wear, word, instanced, place, patch } from './kit.js';
import { BOARDS } from './barriers.js';

const LOOKS = 32;                             // people in the crowd picture: 24 sit, 4 stand in dark overalls, 4 in orange

// ---- Materials ----
function plaster(base, { panel = [2.6, 1.3], joint = 0.3, stains = 40, seed = 4, size = 512, metres = 5.2 } = {}) {
  return drawn(size, size, (g, w, h) => {
    const rnd = random(seed), px = w / metres; g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 260; k++) { const r = 10 + rnd() * 70, x = rnd() * w, y = rnd() * h, q = g.createRadialGradient(x, y, 1, x, y, r), v = rnd() < 0.5 ? '0,0,0' : '255,255,255'; q.addColorStop(0, `rgba(${v},${rnd() * 0.05})`); q.addColorStop(1, `rgba(${v},0)`); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
    wear(g, 0, 0, w, h, rnd, { specks: 900, runs: stains, alpha: 0.12 });
    g.fillStyle = `rgba(0,0,0,${joint})`; for (let x = 0; x < w - 1; x += panel[0] * px) g.fillRect(x, 0, 2, h); for (let y = 0; y < h - 1; y += panel[1] * px) g.fillRect(0, y, w, 2);
    g.fillStyle = `rgba(255,255,255,${joint * 0.35})`; for (let x = 0; x < w - 1; x += panel[0] * px) g.fillRect(x + 2, 0, 1, h); for (let y = 0; y < h - 1; y += panel[1] * px) g.fillRect(0, y + 2, w, 1);
  });
}
const metric = (t, w, h = w) => { t.repeat.set(1 / w, 1 / h); return t; };
// Rooms behind glass: ceiling lights, blinds, a few people as shadows. The pane itself mirrors the sky (clearcoat).
const rooms = () => drawn(1024, 256, (g, w, h) => {
  const rnd = random(12), b = w / 8; g.fillStyle = '#0d1114'; g.fillRect(0, 0, w, h);
  const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, 'rgba(120,128,130,.30)'); l.addColorStop(0.35, 'rgba(70,76,80,.18)'); l.addColorStop(1, 'rgba(0,0,0,.4)'); g.fillStyle = l; g.fillRect(0, 0, w, h);
  for (let k = 0; k < 20; k++) { g.fillStyle = `rgba(214,204,178,${0.1 + rnd() * 0.35})`; g.fillRect(rnd() * w, 14 + rnd() * 34, 26 + rnd() * 50, 3); }
  for (let k = 0; k < 13; k++) { const x = rnd() * w, y = h * (0.42 + rnd() * 0.08); g.fillStyle = 'rgba(4,5,6,.85)'; g.beginPath(); g.ellipse(x, y, 7, 9, 0, 0, 7); g.fill(); g.beginPath(); g.roundRect(x - 15, y + 9, 30, h, 9); g.fill(); }
  for (let k = 0; k < 8; k++) if (rnd() < 0.3) { g.fillStyle = 'rgba(150,152,150,.55)'; g.fillRect(k * b, 0, b, h * (0.25 + rnd() * 0.6)); }
  for (let k = 0; k < 8; k++) { g.fillStyle = '#15171a'; g.fillRect(k * b - 4, 0, 8, h); g.fillStyle = 'rgba(170,178,184,.4)'; g.fillRect(k * b + 4, 0, 1.5, h); } g.fillStyle = '#15171a'; g.fillRect(0, h - 10, w, 10); g.fillRect(0, 0, w, 8);
});
const door = () => drawn(512, 384, (g, w, h) => { const rnd = random(21); g.fillStyle = '#8d9194'; g.fillRect(0, 0, w, h); for (let k = 0; k < 6; k++) { const y = k * h / 6, l = g.createLinearGradient(0, y, 0, y + h / 6); l.addColorStop(0, 'rgba(255,255,255,.16)'); l.addColorStop(0.9, 'rgba(0,0,0,.12)'); l.addColorStop(1, 'rgba(0,0,0,.6)'); g.fillStyle = l; g.fillRect(0, y, w, h / 6); } wear(g, 0, 0, w, h, rnd, { specks: 600, runs: 24, alpha: 0.14 }); });
const inside = () => drawn(512, 384, (g, w, h) => {      // back wall of a garage
  const rnd = random(33); g.fillStyle = '#474b4f'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,.35)'; for (let x = 0; x < w; x += 64) g.fillRect(x, 0, 2, h);
  g.fillStyle = '#1c1f22'; g.fillRect(30, h - 130, 200, 130); g.fillStyle = '#6d1f1c'; g.fillRect(250, h - 104, 110, 104); g.fillStyle = 'rgba(0,0,0,.5)'; for (let k = 0; k < 5; k++) { g.fillRect(34, h - 126 + k * 25, 192, 2); g.fillRect(254, h - 100 + k * 20, 102, 2); }
  for (let k = 0; k < 3; k++) { g.fillStyle = '#0b1218'; g.fillRect(52 + k * 62, 96, 54, 34); g.fillStyle = `rgba(${90 + rnd() * 60},${140 + rnd() * 40},170,.65)`; for (let q = 0; q < 6; q++) g.fillRect(56 + k * 62, 100 + q * 5, 8 + rnd() * 38, 2); }
  g.fillStyle = 'rgba(20,20,20,.8)'; for (let k = 0; k < 4; k++) { g.beginPath(); g.ellipse(430, h - 18 - k * 34, 44, 17, 0, 0, 7); g.fill(); } g.fillStyle = 'rgba(235,238,235,.5)'; g.fillRect(20, 18, w - 40, 5);
}, { repeat: false });
const signs = () => drawn(2048, 512, (g, w) => {          // rows: Carrera HYBRID, HybridX (dark), and the garage numbers
  const rnd = random(9); BOARDS.forEach(([text], i) => { const y = i * 192; g.fillStyle = '#17191c'; g.fillRect(0, y, w, 192); word(g, text, w / 2, y + 100, 136, '#dcdad3', 10, 600); wear(g, 0, y, w, 192, rnd, { specks: 500, runs: 20, alpha: 0.12, dark: '120,120,115' }); });
  for (let k = 0; k < 16; k++) { g.fillStyle = '#1b1d20'; g.fillRect(k * 128, 384, 128, 128); word(g, ['100', '50'][k - 14] ?? String(k + 1), k * 128 + 64, 452, 92, '#d9d7cf', 0, 600); }   // the last two: distance boards
}, { repeat: false });

function people() {
  return drawn(1024, 1024, (g) => {
    const rnd = random(77), pick = (list) => list[Math.floor(rnd() * list.length)];
    const cloth = ['#2b3442', '#3b3f45', '#1d1f23', '#4b4f3c', '#6b665a', '#4a2628', '#3d4d61', '#57544e', '#23303a', '#7d786d', '#31363b', '#4f3a30', '#4a545e', '#96928a', '#3c4a3f', '#5e2422', '#2a2e33', '#34445a', '#8a8f94', '#40506a'], legs = ['#1c2028', '#2a3342', '#33302c', '#4a4438', '#191a1c'], skin = ['#c99a7c', '#b98768', '#8a5d42', '#d8ab8d', '#a87656', '#5f3f2d'], hair = ['#1d1612', '#3a2718', '#5b432b', '#8b7450', '#23201e', '#7d7a76'];
    const shade = (x, y, w, h, a, b) => { const l = g.createLinearGradient(x, y, x + w, y); l.addColorStop(0, `rgba(0,0,0,${b})`); l.addColorStop(0.35, `rgba(255,255,255,${a})`); l.addColorStop(1, `rgba(0,0,0,${b * 1.3})`); g.fillStyle = l; g.fillRect(x, y, w, h); };
    const head = (x, y, r, kind) => {                                                // no drawn face: from the track it is light and shade
      const s = pick(skin), hue = pick(hair), ball = (dx, dy, rx, ry, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(x + dx * r, y + dy * r, rx * r, ry * r, 0, 0, 7); g.fill(); };
      g.fillStyle = s; g.fillRect(x - r * 0.4, y + r * 0.5, r * 0.8, r * 1.1); g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(x - r * 0.42, y + r * 0.85, r * 0.84, r * 0.8);
      if (kind === 2) ball(0, 0.35, 1, 1.5, hue); ball(0, 0, 0.76, 1.02, s); ball(0.34, 0.16, 0.42, 0.8, 'rgba(40,18,10,.26)'); ball(0, -0.05, 0.6, 0.17, 'rgba(36,18,12,.34)'); ball(0, 0.72, 0.5, 0.3, 'rgba(40,18,10,.3)');
      const top = kind === 1 ? pick(cloth) : hue; g.fillStyle = top; g.beginPath(); g.ellipse(x, y - r * 0.38, r * 0.84, r * 0.76, 0, Math.PI, 0); g.fill(); if (kind === 1) { g.fillStyle = top; g.fillRect(x - r * 0.9, y - r * 0.44, r * 1.8, r * 0.16); ball(0, -0.14, 0.72, 0.16, 'rgba(0,0,0,.4)'); } ball(-0.3, -0.75, 0.3, 0.2, 'rgba(255,255,255,.1)');
    };
    for (let i = 0; i < LOOKS; i++) {
      g.save(); g.beginPath(); g.rect(i % 8 * 128, Math.floor(i / 8) * 256, 128, 256); g.clip(); g.translate(i % 8 * 128 + 64, Math.floor(i / 8) * 256);
      if (i < 24) {                                                                 // sitting, seen from the front, 1.3 m from foot to head
        const c = pick(cloth), l = pick(legs), wide = 35 + rnd() * 9, lean = (rnd() - 0.5) * 10, y = 56 + rnd() * 16;
        const block = (c, x, y0, w, h, r) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y0, w, h, r); g.fill(); }, low = y + 74, apart = 3 + rnd() * 7;
        for (const k of [-1, 1]) { const x = k < 0 ? -apart - 25 : apart; block(l, x + 1, low + 30, 22, 246 - low - 34, 6); shade(x + 1, low + 30, 22, 246 - low - 34, 0.03, 0.4); block('#121213', x - 1, 238, 25, 17, 6); }                            // shins and shoes
        for (const k of [-1, 1]) { const x = k < 0 ? -apart - 28 : apart - 1; block(l, x, low - 8, 29, 48, 12); shade(x, low - 6, 29, 44, 0.09, 0.3); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x + 3, low + 34, 23, 6); }                                          // thighs, towards the viewer
        g.fillStyle = c; g.beginPath(); g.moveTo(lean - 11, y); g.quadraticCurveTo(lean - wide, y + 4, -wide - 1, y + 34); g.lineTo(-wide + 4, low + 6); g.lineTo(wide - 4, low + 6); g.lineTo(wide + 1, y + 34); g.quadraticCurveTo(lean + wide, y + 4, lean + 11, y); g.fill();
        g.save(); g.globalCompositeOperation = 'source-atop'; const q = g.createLinearGradient(0, y, 0, low + 6); q.addColorStop(0, 'rgba(255,255,255,.07)'); q.addColorStop(1, 'rgba(0,0,0,.42)'); g.fillStyle = q; g.fillRect(-wide - 2, y, wide * 2 + 4, low + 6 - y); g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(-wide * 0.6, y + 32, 3, 48); g.fillRect(wide * 0.56, y + 32, 3, 48); if (rnd() < 0.6) { g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(lean - 1, y + 4, 2, 76); } if (rnd() < 0.18) { g.fillStyle = 'rgba(190,188,180,.4)'; g.fillRect(-wide, y + 38 + rnd() * 14, wide * 2, 5 + rnd() * 8); } g.restore();
        const s = pick(skin), act = rnd(); g.fillStyle = c; g.lineCap = 'round'; g.strokeStyle = c; g.lineWidth = 17;
        if (act < 0.16) { g.beginPath(); g.moveTo(-wide + 6, y + 30); g.lineTo(-22, y + 58); g.lineTo(-8, y + 14); g.stroke(); g.fillStyle = s; g.beginPath(); g.arc(-7, y + 8, 8, 0, 7); g.fill(); g.fillStyle = '#101113'; g.fillRect(-13, y - 6, 12, 18); }          // takes a picture
        else if (act < 0.24) { for (const k of [-1, 1]) { g.beginPath(); g.moveTo(k * (wide - 6), y + 24); g.lineTo(k * (wide + 9), y - 12); g.lineTo(k * (wide - 2), y - 44); g.stroke(); g.fillStyle = s; g.beginPath(); g.arc(k * (wide - 3), y - 50, 8, 0, 7); g.fill(); } }                              // cheers
        else { g.strokeStyle = 'rgba(0,0,0,.22)'; g.lineWidth = 3; g.beginPath(); g.moveTo(-wide + 14, y + 52); g.quadraticCurveTo(0, y + 74, wide - 14, y + 52); g.stroke(); g.fillStyle = s; g.beginPath(); g.ellipse(-9, low - 4, 7, 6, 0, 0, 7); g.ellipse(9, low - 3, 7, 6, 0, 0, 7); g.fill(); }
        head(lean + (rnd() - 0.5) * 6, y - 19, 15.5, i % 3);
      } else {                                                                      // standing, 1.8 m
        const c = i < 28 ? pick(['#22262c', '#2b2f35', '#3a2022', '#2c3a48']) : '#b8541c'; g.fillStyle = c; g.beginPath(); g.roundRect(-24, 128, 21, 116, 6); g.roundRect(3, 128, 21, 116, 6); g.roundRect(-31, 46, 62, 96, 14); g.fill(); g.fillStyle = '#111'; g.fillRect(-26, 240, 23, 14); g.fillRect(3, 240, 23, 14);
        g.save(); g.globalCompositeOperation = 'source-atop'; shade(-34, 44, 68, 204, 0.08, 0.42); if (i >= 28) { g.fillStyle = 'rgba(214,214,190,.85)'; g.fillRect(-32, 104, 64, 7); g.fillRect(-26, 206, 52, 7); } g.restore();
        g.strokeStyle = c; g.lineWidth = 13; g.lineCap = 'round'; for (const k of [-1, 1]) { g.beginPath(); g.moveTo(k * 28, 58); g.lineTo(k * 35, 98); g.lineTo(k * (i % 2 ? 30 : 10), 126 - (i % 2 ? 0 : 12)); g.stroke(); } g.fillStyle = '#1a1a1b'; g.beginPath(); g.arc(-14, 118, 6, 0, 7); g.arc(14, 118, 6, 0, 7); g.fill(); head(0, 26, 12.5, 1);
      }
      g.restore();
    }
  }, { repeat: false });
}

export function buildingMaterials(time) {
  const std = (o) => new THREE.MeshStandardMaterial(o), two = THREE.DoubleSide, atlas = signs();
  const steelBump = drawn(64, 64, (g, w) => { for (let x = 0; x < w; x++) { const s = Math.sin(x / w * Math.PI * 2) * 0.6; g.fillStyle = `rgb(${128 + s * 110 | 0},128,${Math.sqrt(1 - s * s) * 127 + 128 | 0})`; g.fillRect(x, 0, 1, w); } }, { srgb: false });
  const crowd = std({ map: people(), alphaTest: 0.5, side: two, roughness: 1 });
  patch(crowd, { key: 'crowd', uniforms: { time }, vertex: [['#include <common>', '#include <common>\nuniform float time; attribute float look;'], ['#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = (vMapUv + vec2(mod(look, 8.0), 3.0 - floor(look / 8.0))) / vec2(8.0, 4.0);'],
    ['#include <begin_vertex>', '#include <begin_vertex>\nfloat beat = instanceMatrix[3].x * 3.1 + look * 7.0; transformed.x += sin(time * 0.7 + beat) * 0.02 * position.y; transformed.y += max(0.0, sin(time * 2.6 + beat) - 0.8) * 0.18;']] });
  const lit = rooms(), room = inside();
  return {
    concrete: std({ map: metric(plaster('#8c8a84', { panel: [2.6, 5.2], joint: 0.22, stains: 70 }), 5.2), roughness: 0.94 }),
    cladding: std({ map: metric(plaster('#a9aba9', { panel: [1.3, 2.6], joint: 0.3, stains: 26, seed: 6 }), 5.2), roughness: 0.55, metalness: 0.15 }),
    graphite: std({ map: metric(plaster('#2a2d31', { panel: [1.3, 2.6], joint: 0.5, stains: 16, seed: 7 }), 5.2), roughness: 0.5, metalness: 0.25 }),
    roof: std({ color: 0x74787a, normalMap: metric(steelBump, 0.32, 1), roughness: 0.5, metalness: 0.45 }), roofDeck: std({ map: metric(plaster('#6b6c6a', { panel: [5.2, 5.2], joint: 0.1, stains: 0, seed: 8 }), 5.2), roughness: 0.95 }),
    steel: std({ color: 0xa3a6a6, roughness: 0.5, metalness: 0.2 }), steelDark: std({ color: 0x23262a, roughness: 0.5, metalness: 0.4 }), galva: std({ color: 0x7e8386, roughness: 0.55, metalness: 0.25 }), dark: std({ color: 0x0d0e10, roughness: 0.85 }),
    glass: new THREE.MeshPhysicalMaterial({ map: metric(lit, 10.4, 3.2), roughness: 0.9, clearcoat: 1, clearcoatRoughness: 0.03, emissive: 0xffdcae, emissiveMap: lit, emissiveIntensity: 0 }), pane: std({ color: 0x9fb0b4, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.1, depthWrite: false, side: two }),
    door: std({ map: metric(door(), 4.4, 3.3), roughness: 0.6 }), inside: std({ map: room, roughness: 0.9, emissive: 0xfff0dc, emissiveMap: room, emissiveIntensity: 0.2 }), insideWall: std({ color: 0x33363a, roughness: 0.9 }), epoxy: std({ color: 0x55595c, roughness: 0.32 }),
    lane: std({ map: metric(drawn(512, 512, (g, w, h) => { const rnd = random(14); g.fillStyle = '#56565a'; g.fillRect(0, 0, w, h); for (let k = 0; k < 9000; k++) { const v = 50 + rnd() * 80 | 0; g.fillStyle = `rgba(${v},${v},${v},.35)`; g.fillRect(rnd() * w, rnd() * h, 2, 2); } for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(18,18,19,${rnd() * 0.22})`; g.fillRect(rnd() * w, rnd() * h, 80 + rnd() * 300, 2 + rnd() * 9); } }), 6), roughness: 0.88 }), line: std({ color: 0xb9b7ae, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    lamp: std({ color: 0x8d9296, emissive: 0xffe2b8, emissiveIntensity: 0, roughness: 0.25 }), tube: std({ color: 0xffffff, emissive: 0xf2f4ea, emissiveIntensity: 1.3 }), screen: std({ color: 0x0a0d10, emissive: 0x3f6f8f, emissiveIntensity: 0.7, roughness: 0.3 }), signal: std({ color: 0x1c0605, emissive: 0xff2a14, emissiveIntensity: 0.0, roughness: 0.3 }),
    orange: std({ color: 0xa84f1f, roughness: 0.75 }), sign: std({ map: atlas, roughness: 0.5 }), seat: std({ roughness: 0.62 }), crowd,
    flag: patch(std({ map: atlas, side: two, roughness: 0.9 }), { key: 'flag', uniforms: { time }, vertex: [['#include <common>', '#include <common>\nuniform float time;'], ['#include <begin_vertex>', '#include <begin_vertex>\nfloat fl = position.x / 2.4, wave = position.x * 3.0 - time * 5.0 + instanceMatrix[3].x; transformed.z += sin(wave) * 0.2 * fl; transformed.y += sin(wave * 0.7) * 0.05 * fl - fl * fl * 0.2;']] }),
  };
}

// ---- Places ----
// Looks for free ground for the big buildings before the barriers are planned. Returns { stand, pit, more, blocked(x, z) }.
export function planSites({ pts, n, L, clear, sampleAt, startS, taken, fine }) {
  const rnd = random(n * 7 + 1), ring = (a, b) => { const d = Math.abs(a - b) % L; return Math.min(d, L - d); }, sites = [];
  // length along the track, depth away from it, off: front to centre line. The frame: x along, z away, origin at the front.
  function site(length, depth, off, wish) {
    let best = null;
    for (let i = 0; i < n - 1; i += 4) for (const side of [-1, 1]) {
      const p = pts[i], ux = Math.sin(p.h), uz = -Math.cos(p.h), ox = side * Math.cos(p.h), oz = side * Math.sin(p.h); let ok = true;
      for (let a = -0.5; ok && a <= 0.5; a += 0.125) for (let b = 0; ok && b <= 1; b += 0.25) { const x = p.x + ux * a * length + ox * (off + b * depth), z = p.z + uz * a * length + oz * (off + b * depth); ok = clear(x, z) >= off - 0.4 && taken.every((t) => Math.hypot(t.x - x, t.z - z) > t.r); }
      if (!ok) continue; const score = wish(p, side); if (!best || score > best.score) best = { score, p, side, ux, uz, ox, oz };
    }
    if (!best) return null;
    const { p, side, ux, uz, ox, oz } = best, x = p.x + ox * off, z = p.z + oz * off;
    for (let a = -0.5; a <= 0.501; a += Math.min(0.25, 6 / length)) for (let b = 0; b <= 1; b += 0.5) taken.push({ x: x + ux * a * length + ox * b * depth, z: z + uz * a * length + oz * b * depth, r: 6, building: true, people: b === 0 });
    const frame = new THREE.Matrix4().makeBasis(new THREE.Vector3(ux * side, 0, uz * side), new THREE.Vector3(0, 1, 0), new THREE.Vector3(ox, 0, oz)).setPosition(x, 0, z); frame.side = side; frame.s = p.s;
    sites.push([p.x, p.z, ux, uz, ox, oz, length / 2 + 1, off - 0.2, off + depth + 1]); return frame;
  }
  const straightness = (p) => { let k = 0; for (let d = -36; d <= 36; d += 6) k += Math.abs(sampleAt(p.s + d).turn); return -k; }, closeToStart = (p) => -ring(p.s, startS) * 0.05 + straightness(p);
  const first = (lengths, extra, depth, off, wish) => { for (const len of lengths) { const f = site(len + extra, depth, off, wish); if (f) { f.len = len; return f; } } return null; };
  const stand = first([56, 42, 28, 21], 0, 13.6, 10.7, closeToStart), pit = first([47, 36.4, 26, 15.6], 9, 20, 9.9, closeToStart), more = [];
  for (let k = 0; k < (fine ? 2 : 1); k++) { const f = first([21], 2, 9.5, 18.8, (p, side) => Math.max(0, -side * p.turn) * 3 + Math.min(ring(p.s, startS), 90) * 0.02 + rnd() * 0.6); if (f) more.push(f); }
  return { stand, pit, more, ring, straightness, blocked: (x, z) => sites.some(([px, pz, ux, uz, ox, oz, half, from, to]) => { const dx = x - px, dz = z - pz, out = dx * ox + dz * oz; return Math.abs(dx * ux + dz * uz) < half && out > from && out < to; }) };
}

// ---- Construction ----
export function buildBuildings(group, parts, materials, { pts, n, L, rails, clear, at, behind, sampleAt, startS, taken, sites }) {
  const rnd = random(n * 7 + 3), crowd = [], seats = [], flags = [], { ring, straightness } = sites;
  const free = (x, z, gap = 0, back = 1) => behind(x, z) > back && taken.every((t) => Math.hypot(t.x - x, t.z - z) > t.r + gap);
  // Puts a part of the sign picture on a plane: row 0 or 1 a word, 2 the garage number.
  const sign = (frame, row, x, y, z, w, h, turn = Math.PI, number = 0, crop = 1) => {
    const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv, [u0, u1, v0, v1] = row < 2 ? [0.5 - crop / 2, 0.5 + crop / 2, 1 - (row + 1) * 0.375, 1 - row * 0.375] : [number / 16, (number + 1) / 16, 0, 0.25];
    for (let i = 0; i < uv.count; i++) uv.setXY(i, mix(u0, u1, uv.getX(i)), mix(v0, v1, uv.getY(i))); parts.add('sign', g, place(frame, x, y, z, 0, turn));
  };
  const person = (frame, x, y, z, look, light = 0.8, scale = 1, turn = 0) => crowd.push([frame, x, y, z, look, light, scale, turn]);
  const crew = (frame, x, y, z, light = 0.8) => person(frame, x, y, z, 24 + Math.floor(rnd() * 4), light, 1.385);
  // Where the start gantry stands in the building's own x.
  const gateAt = (frame) => { const p = sampleAt(startS), v = new THREE.Vector3(p.x, 0, p.z).applyMatrix4(frame.clone().invert()); return v.x; };

  function grandstand(frame, length, rows, roofed) {
    const f = frame, step = 0.86, rise = 0.45, base = 1.5, D = 1 + rows * step, top = base + rows * rise, half = length / 2, bays = Math.max(2, Math.round(length / 7)), bay = length / bays;
    const b = (...a) => parts.box(a[0], f, ...a.slice(1)), stairs = []; for (let k = 0; k <= bays; k += 2) stairs.push(-half + clamp(k * bay, 0.7, length - 0.7));
    b('concrete', 0, 0, 0.1, length, base + 0.35, 0.2); for (const y of [0.62, 0.88]) b('steel', 0, base + y, 0.1, length, 0.045, 0.045); for (let x = -half + 0.05; x <= half; x += length / bays / 3) b('steel', x, base + 0.3, 0.1, 0.05, 0.62, 0.05); b('graphite', 0, 0, -0.02, length, 0.95, 0.06);
    for (let r = 0; r < rows; r++) b('concrete', 0, base + r * rise - (r ? 0.75 : 1.4), 1 + (r + 0.5) * step, length, r ? 0.75 : 1.4, step + 0.02);
    for (const x of stairs) for (let r = 0; r < rows; r++) b('steel', x, base + r * rise, 1 + r * step + 0.05, 1.05, 0.03, 0.06);
    // Frame underneath, open to the back and to the sides.
    for (let k = 0; k <= bays; k++) { const x = -half + 0.15 + k * (length - 0.3) / bays; parts.bar('steelDark', f, [x, 0.4, 1], [x, top - 0.8, D], 0.22, 0.34); for (const z of [D * 0.45, D * 0.75]) b('steelDark', x, 0, z, 0.2, base + (z - 1) / step * rise - 1, 0.2); b('steel', x, 0, D + 0.3, 0.3, top + (roofed ? 5.4 : 0.9), 0.36); if (k < bays) parts.bar('steelDark', f, [x, 0.3, D + 0.3], [x + bay, top - 0.6, D + 0.3], 0.07); }
    b('dark', 0, 0, D * 0.62, length - 0.8, top * 0.55, 0.12); b('cladding', 0, top - 0.55, D + 0.14, length, 1.75, 0.1); b('steel', 0, top + 1.2, D + 0.1, length, 0.08, 0.14);
    for (const x of [-half, half]) { parts.bar('cladding', f, [x, base - 0.35, 0.9], [x, top - 0.2, D + 0.1], 0.08, 1.15); parts.bar('steel', f, [x, base + 0.75, 0.9], [x, top + 0.9, D + 0.1], 0.06); }
    for (let r = 0; r < rows; r++) for (let x = -half + 0.5; x < half - 0.3; x += 0.54) {
      if (stairs.some((s) => Math.abs(s - x) < 0.8)) continue; const y = base + r * rise, z = 1 + r * step + 0.52, block = Math.floor((x + half) / (bay * 2)) + (r >= rows / 2 ? 1 : 0); seats.push([f, x, y, z, block % 2]);
      // People sit in groups, the best places are full, the edges are not.
      const full = 0.6 + 0.35 * Math.sin(x * 0.23 + r * 0.5 + f.s) + 0.12 * Math.sin(x * 1.3 + r) - 0.18 * (Math.abs(x) / half) ** 3; if (rnd() < full) person(f, x + (rnd() - 0.5) * 0.08, y, z - 0.08, Math.floor(rnd() * 24), roofed ? mix(1.05, 0.62, r / rows) : 1, 0.94 + rnd() * 0.12, (rnd() - 0.5) * 0.5);
    }
    if (!roofed) return;
    const H = top + 4.2, front = -1.6, slope = 0.075, at2 = (z, dy) => H + (D + 0.3 - z) * slope + dy;
    for (let k = 0; k <= bays; k++) {
      const x = -half + 0.15 + k * (length - 0.3) / bays, zs = [D + 0.3, D * 0.8, D * 0.6, D * 0.4, D * 0.2, 0.2, front + 0.3], low = (i) => at2(zs[i], mix(-1.45, -0.32, i / 6)), up = (i) => at2(zs[i], -0.05);
      parts.bar('steel', f, [x, up(0), zs[0]], [x, up(6), zs[6]], 0.13, 0.16); parts.bar('steel', f, [x, low(0), zs[0]], [x, low(6), zs[6]], 0.13, 0.16);
      for (let i = 0; i < 6; i++) { parts.bar('steel', f, [x, low(i), zs[i]], [x, up(i + 1), zs[i + 1]], 0.07); parts.bar('steel', f, [x, low(i), zs[i]], [x, up(i), zs[i]], 0.07); }
      parts.bar('steel', f, [x, top + 0.2, D + 0.3], [x, low(2), zs[2]], 0.1, 0.12); parts.bar('galva', f, [x, up(0), D + 0.3], [x, 0, D + 2.8], 0.05);
    }
    for (let z = front + 0.4; z < D; z += 1.7) parts.bar('steelDark', f, [-half, at2(z, 0.03), z], [half, at2(z, 0.03), z], 0.09);
    parts.box('roof', f, 0, at2((front + D + 0.8) / 2, 0.1), (front + D + 0.8) / 2, length + 0.8, 0.09, D + 0.9 - front, slope); b('steelDark', 0, at2(front, -0.42), front, length + 0.8, 0.85, 0.14); b('steelDark', 0, at2(D + 0.8, -0.3), D + 0.85, length + 0.8, 0.5, 0.1);
    for (const x of length > 34 ? [-length / 4, length / 4] : [0]) sign(f, x < 0 ? 1 : 0, x, at2(front, 0.005), front - 0.08, 7.6, 0.66, Math.PI, 0, 0.95);
    for (let k = 0; k < bays; k++) b('tube', -half + (k + 0.5) * bay, at2(1.5, -0.12), 1.5, 1.6, 0.06, 0.14);
  }

  function pits(frame, length) {
    const f = frame, b = (...a) => parts.box(a[0], f, ...a.slice(1)), z0 = 8.7, cut = 7.4, half = length / 2, c = -cut / 2, G = 4.15, U = 7.75, gate = gateAt(f), bays = Math.max(2, Math.floor((length) / 5.2)), w = length / bays;
    const x0 = c - half, x1 = c + half, all = length + cut;
    // Pit lane: working lane, fast lane, marks.
    b('lane', 0, 0, 4.9, all + 10, 0.045, 7.8); for (const [z, d] of [[1.35, 0.12], [4.6, 0.12]]) b('line', 0, 0.044, z, all + 9, 0.006, d); for (let k = 0; k <= bays; k++) b('line', x0 + k * w, 0.044, 6.6, 0.1, 0.006, 3.6);
    b('concrete', 0, 0, 0.7, all + 6, 0.2, 1);
    // Garages: pillars, a room behind each door, doors open, half down or closed.
    for (let k = 0; k <= bays; k++) { const x = x0 + k * w; b('concrete', x, 0, z0 + 0.3, 0.62, G, 0.7); b('insideWall', x, 0, z0 + 3.6, 0.2, G - 0.3, 6); }
    b('epoxy', c, 0, z0 + 3.4, length, 0.06, 6.6); b('insideWall', c, 3.75, z0 + 3.4, length, 0.12, 6.6); b('concrete', c, 0, z0 + 8.3, length, G, 3.2);
    for (let k = 0; k < bays; k++) {
      const x = x0 + (k + 0.5) * w, state = [0, 0, 1, 0, 2, 0, 1][(k * 3 + 1) % 7], low = [3.05, 1.9, 0][state], ww = w - 0.62;
      b('door', x, low, z0 + 0.42, ww, 3.45 - low, 0.07); const back = new THREE.PlaneGeometry(w - 0.3, 3.7); parts.add('inside', back, place(f, x, 1.88, z0 + 6.62, 0, Math.PI));
      if (state < 2) { for (const dx of [-1.1, 1.1]) b('tube', x + dx, 3.62, z0 + 3.2, 0.12, 0.05, 4.4); if (rnd() < 0.8) crew(f, x + (rnd() - 0.5) * 2.4, 0.06, z0 + 1.6 + rnd() * 2.5, 0.42); b(rnd() < 0.5 ? 'steelDark' : 'cladding', x - ww / 2 + 0.7, 0.06, z0 + 2.3 + rnd() * 2, 0.7, 1.05, 1.5); if (rnd() < 0.6) for (let q = 0; q < 3; q++) parts.tube('dark', f, x + ww / 2 - 0.6, 0.06 + q * 0.33, z0 + 1.5, 0.36, 0.36, 0.3, 12); }
      sign(f, 2, x, 3.93, z0 - 0.17, 0.5, 0.5, Math.PI, k % 16); if (rnd() < 0.5) crew(f, x + (rnd() - 0.5) * 3, 0.05, z0 - 0.6 - rnd() * 1.5);
    }
    b('cladding', c, 3.5, z0 + 0.02, length + 0.4, 0.95, 0.34); b('graphite', c, 3.62, z0 - 0.155, 7, 0.72, 0.03); sign(f, 0, c, 3.98, z0 - 0.18, 6.4, 0.7, Math.PI, 0, 0.85);
    // Back side, seen from the other straight: plinth, high windows, doors, downpipes.
    b('graphite', c, 0, z0 + 9.92, length, 0.5, 0.06); b('steelDark', c, G - 0.1, z0 + 9.93, length, 0.14, 0.08);
    for (let k = 0; k < bays; k++) { const x = x0 + (k + 0.5) * w; b('glass', x, 2.55, z0 + 9.91, w - 1.5, 0.75, 0.05); b('steel', x, 2.47, z0 + 9.94, w - 1.4, 0.06, 0.1); if (k % 2) { b('door', x + 0.9, 0, z0 + 9.93, 1.05, 2.15, 0.05); b('steelDark', x + 0.9, 2.18, z0 + 10.2, 1.5, 0.07, 0.6); b('tube', x + 0.9, 2.36, z0 + 9.96, 0.4, 0.07, 0.06); } else b('steel', x - 0.8, 0.5, z0 + 10.05, 1.1, 1.25, 0.3); parts.tube('galva', f, x0 + k * w, 0, z0 + 10, 0.06, 0.06, G + 3.5, 8); }
    // Upper floor: glass behind a terrace, slim posts, a roof that throws shade, technics on top.
    b('concrete', c, G + 0.02, z0 + 4.6, length + 0.4, 0.3, 10.6); b('glass', c, G + 0.32, z0 + 6.2, length - 0.4, U - G - 0.32, 7.2); b('graphite', c, G + 0.32, z0 + 2.56, length - 0.3, 0.18, 0.1);
    b('pane', c, G + 0.32, z0 - 0.55, length + 0.2, 1.02, 0.03); b('steel', c, G + 1.34, z0 - 0.55, length + 0.3, 0.05, 0.07); for (let k = 0; k <= bays * 2; k++) b('steel', x0 + k * w / 2, G + 0.32, z0 - 0.55, 0.05, 1.05, 0.05);
    for (let k = 0; k <= bays; k++) b('steel', x0 + k * w, G + 0.3, z0 - 0.2, 0.16, U - G - 0.2, 0.16);
    b('cladding', c, U, z0 + 4.3, length + 2, 0.42, 12.6); b('graphite', c, U + 0.42, z0 + 4.3, length + 1.6, 0.05, 12.2); b('roofDeck', c, U + 0.47, z0 + 4.3, length + 1, 0.03, 11.6);
    for (let k = 0; k < bays; k += 2) { const x = x0 + (k + 0.7) * w; b('steel', x, U + 0.5, z0 + 6 + rnd() * 2, 2.4, 1.25, 1.7); b('dark', x, U + 0.75, z0 + 5.1 + rnd(), 1.7, 0.7, 0.05); b('galva', x + 2, U + 0.5, z0 + 7.4, 0.5, 0.6, 3.4); if (k % 4 === 0) parts.tube('galva', f, x - 2, U + 0.5, z0 + 7, 0.2, 0.2, 1.4); }
    for (let x = x0 + 1; x < x1; x += 1.05) if (rnd() < 0.42) crew(f, x, G + 0.32, z0 + 0.1 + rnd() * 1.4, 0.7);
    // Race control at the end: a tower with glass on all sides at the top.
    const t = x1 + cut / 2 + 0.2, T = 11.2; b('graphite', t, 0, z0 + 4.2, cut - 0.4, T, 8); b('glass', t, T, z0 + 4.2, cut + 0.5, 2.9, 8.9); b('cladding', t, T + 2.9, z0 + 4.2, cut + 1.7, 0.4, 10.1); b('steelDark', t, T - 0.14, z0 + 4.2, cut + 0.7, 0.16, 9.1);
    b('steel', t + 1.5, T + 3.3, z0 + 5, 1.6, 0.9, 1.6); b('galva', t - 1.6, T + 3.3, z0 + 5, 0.07, 4.2, 0.07); for (const y of [1.6, 2.6, 3.4]) b('galva', t - 1.6, T + 3.3 + y, z0 + 5, 1.1 - y * 0.2, 0.04, 0.04);
    sign(f, 1, t, T - 1.35, z0 + 0.18, cut - 1.2, 1.5, Math.PI, 0, 0.42); for (const y of [2.2, 5.2]) b('glass', t, y, z0 + 0.18, cut - 2, 1.5, 0.06); b('dark', t - 1.8, 0, z0 + 0.18, 1.1, 2.2, 0.06);
    // Timing stands at the pit wall, backs to the track.
    for (let x = x0 + 4; x < x1 - 2; x += w * 2) {
      if (Math.abs(x - gate) < 3.2) continue; b('steelDark', x, 0.2, 0.95, 3.4, 0.35, 1.1); b('steelDark', x, 0.55, 0.45, 3.4, 1.05, 0.12); b('graphite', x, 2.75, 0.85, 3.8, 0.1, 1.7); for (const dx of [-1.65, 1.65]) b('steelDark', x + dx, 0.55, 0.45, 0.08, 2.2, 0.08); for (const dx of [-1.1, 0, 1.1]) { b('dark', x + dx, 1.62, 0.52, 0.9, 0.55, 0.06); b('screen', x + dx, 1.66, 0.56, 0.82, 0.47, 0.02); }
      for (const dx of [-0.9, 0.5]) if (rnd() < 0.8) crew(f, x + dx, 0.55, 1.2);
    }
    for (let k = 0; k < 4; k++) flags.push([f, t + cut / 2 + 2.4 + k * 2.6, 9, k % 2]);
  }

  if (sites.stand) grandstand(sites.stand, sites.stand.len, 14, true); if (sites.pit) pits(sites.pit, sites.pit.len); for (const f of sites.more) grandstand(f, f.len, 8, false);

  // Gantry over the start line: two lattice towers, a truss, the lights.
  const across = (s) => { const p = sampleAt(s); return new THREE.Matrix4().makeRotationY(-p.h).setPosition(p.x, 0, p.z); };
  const legAt = (p, side, want) => { for (let d = want; d > 8.5; d -= 0.05) if (clear(...at(p, side * d)) >= d - 0.03) return side * d; return side * 8.6; };
  {
    const f = across(startS), p = sampleAt(startS), [l, r] = [-1, 1].map((side) => legAt(p, side, 10)), H = 5.9, h = 1.25, mid = (l + r) / 2, W = r - l;
    for (const x of [l, r]) { const slim = Math.abs(x) < 9.8 ? 0.13 : 0.24; for (const dx of [-slim, slim]) for (const dz of [-0.24, 0.24]) parts.box('steelDark', f, x + dx, 0, dz, 0.07, H + h, 0.07); for (let y = 1; y < H; y += 0.7) { parts.bar('steelDark', f, [x - slim, y, -0.24], [x + slim, y + 0.7, -0.24], 0.035); parts.bar('steelDark', f, [x + slim, y, 0.24], [x - slim, y + 0.7, 0.24], 0.035); parts.bar('steelDark', f, [x - slim, y, -0.24], [x - slim, y + 0.7, 0.24], 0.035); parts.bar('steelDark', f, [x + slim, y, 0.24], [x + slim, y + 0.7, -0.24], 0.035); } }
    for (const y of [H, H + h]) for (const z of [-0.42, 0.42]) parts.box('steelDark', f, mid, y, z, W + 0.6, 0.09, 0.09);
    for (let x = l; x < r - 0.5; x += W / 18) for (const z of [-0.42, 0.42]) parts.bar('steelDark', f, [x, H, z], [x + W / 18, H + h, z], 0.045); for (let x = l; x <= r + 0.1; x += W / 9) { parts.box('steelDark', f, x, H, 0, 0.05, h, 0.8); }
    parts.box('graphite', f, 0, H + 0.06, 0.5, 10.4, h - 0.02, 0.06); parts.box('graphite', f, 0, H + 0.06, -0.5, 10.4, h - 0.02, 0.06); sign(f, 0, 0, H + h / 2 + 0.05, 0.54, 9.4, 0.88, 0); sign(f, 1, 0, H + h / 2 + 0.05, -0.54, 9.4, 0.88, Math.PI);
    parts.box('steelDark', f, 0, H - 0.82, 0.25, 3.7, 0.62, 0.2); for (let k = -2; k <= 2; k++) { parts.add('signal', new THREE.CylinderGeometry(0.2, 0.2, 0.06, 20).rotateX(Math.PI / 2), place(f, k * 0.68, H - 0.51, 0.37)); parts.box('steelDark', f, k * 0.68, H - 0.25, 0.42, 0.42, 0.03, 0.2); } for (const x of [-1.6, 1.6]) parts.box('steelDark', f, x, H - 0.25, 0.25, 0.05, 0.3, 0.05);
  }
  // Footbridge over the straightest place far from the start, with stairs down on both sides.
  {
    // Legs and stairs need clear ground behind the barriers on both sides.
    const fits = (p) => { const f = across(p.s), v = new THREE.Vector3(); for (const side of [-1, 1]) for (const x of [10.7, 13.6]) for (const z of [-9.4, -6, -3, 0, 1.8]) { v.set(side * x, 0, z).applyMatrix4(f); if (!free(v.x, v.z, 0, 0.6)) return false; } return true; };
    let spot = null, best = -4; for (let i = 0; i < n - 1; i += 4) { const p = pts[i]; if (ring(p.s, startS) < 48) continue; const sc = straightness(p) + Math.min(ring(p.s, startS), 90) * 0.02; if (sc > best && fits(p)) { best = sc; spot = p; } }
    if (spot) {
      const f = across(spot.s), X = 11.6, H = 5.7; for (const side of [-1, 1]) { const [x, z] = at(spot, side * 12); taken.push({ x, z, r: 5, building: true }); }
      parts.box('concrete', f, 0, H, 0, X * 2 + 2.4, 0.22, 2.5); for (const z of [-1.2, 1.2]) { parts.box('steel', f, 0, H - 0.18, z, X * 2 + 2.4, 0.34, 0.16); parts.box('steel', f, 0, H + 1.5, z, X * 2 + 2.4, 0.1, 0.1); for (let x = -X - 1.1; x < X + 1; x += 1.55) { parts.box('steel', f, x, H + 0.2, z, 0.07, 1.3, 0.07); parts.bar('steel', f, [x, H + 0.25, z], [x + 1.55, H + 1.5, z], 0.05); } parts.box('graphite', f, 0, H + 0.24, z * 1.07, 11, 1.16, 0.05); }
      sign(f, 0, 0, H + 0.82, 1.32, 9.6, 0.9, 0); sign(f, 1, 0, H + 0.82, -1.32, 9.6, 0.9, Math.PI);
      for (const side of [-1, 1]) { const x = side * X; for (const dz of [-1, 1]) parts.box('steel', f, x, 0, dz, 0.3, H, 0.3); parts.bar('steel', f, [x, 0.4, -1], [x, H - 0.4, 1], 0.09); parts.box('concrete', f, x, 0, 0, 1.4, 0.35, 3.2);
        const run = 7.6; for (const dx of [-0.75, 0.75]) { parts.bar('steelDark', f, [side * (X + 0.95) + dx, 0.05, -1 - run], [side * (X + 0.95) + dx, H + 0.1, -1.1], 0.06, 0.26); parts.bar('steel', f, [side * (X + 0.95) + dx, 1.1, -1 - run], [side * (X + 0.95) + dx, H + 1.15, -1.1], 0.05); } for (let k = 0; k < 24; k++) parts.box('steelDark', f, side * (X + 0.95), 0.2 + k * (H - 0.1) / 24, -1 - run + (k + 0.5) * run / 24, 1.45, 0.05, 0.3); }
      for (let k = 0; k < 7; k++) person(f, -7 + rnd() * 14, H + 0.22, -0.5 + rnd(), Math.floor(rnd() * 4) + 24, 0.8, 1.385, rnd() < 0.5 ? Math.PI : 0);
    }
  }
  // Floodlight masts: at the start and in the curves, where a race at night needs them.
  const masts = []; const wishes = [startS - 34, startS + 34]; for (let i = 1; i < n - 1; i++) if (Math.abs(pts[i].turn) > 0.5 && Math.abs(pts[i - 1].turn) <= 0.5) wishes.push(pts[i].s + 14);
  for (const s of wishes) for (const side of [1, -1]) {
    const p = sampleAt(s), hit = [22, 25, 28].map((d) => at(p, side * d)).find(([x, z]) => free(x, z, 3, 2) && masts.every(([a, b]) => Math.hypot(a - x, b - z) > 45)); if (!hit) continue;
    const [x, z] = hit, f = new THREE.Matrix4().makeRotationY(-p.h - side * Math.PI / 2).setPosition(x, 0, z), H = 17; masts.push([x, z]); taken.push({ x, z, r: 2.5, building: true });   // z towards the road
    parts.tube('galva', f, 0, 0, 0, 0.24, 0.11, H, 10); parts.box('concrete', f, 0, 0, 0, 1.1, 0.3, 1.1); parts.box('steel', f, 0.7, 0, 0, 0.5, 1.2, 0.35); for (const y of [H - 1.3, H - 0.4]) { parts.box('steelDark', f, 0, y, 0.12, 3.4, 0.1, 0.1); for (let k = 0; k < 4; k++) { const dx = -1.35 + k * 0.9; parts.box('steelDark', f, dx, y + 0.06, 0.3, 0.68, 0.52, 0.18, 0.55); parts.box('lamp', f, dx, y + 0.04, 0.42, 0.58, 0.42, 0.03, 0.55); } } break;
  }
  // Marshal posts: a cabin on a platform behind the barrier, a light panel, somebody on duty.
  let since = 40; for (let s = 20; s < L; s += 4) for (const side of [-1, 1]) {
    const p = sampleAt(s), o = rails[side < 0 ? 0 : 1][p.i]; since += 2; if (since < 80 || !o || Math.abs(p.turn) > 0.15) continue; const [x, z] = at(p, side * (o + 3.2)); if (!free(x, z, 4, 2.6)) continue; since = 0;
    const f = new THREE.Matrix4().makeRotationY(-p.h - side * Math.PI / 2).setPosition(x, 0, z); taken.push({ x, z, r: 3.4, building: true });
    parts.box('concrete', f, 0, 0, 0, 3.4, 0.7, 2.6); parts.box('cladding', f, -0.55, 0.7, -0.25, 2, 2.15, 1.7); parts.box('graphite', f, -0.55, 2.85, -0.1, 2.5, 0.12, 2.4); parts.box('glass', f, -0.55, 1.75, 0.61, 1.7, 0.75, 0.04); parts.box('orange', f, -0.55, 0.7, 0.62, 2, 0.32, 0.04);
    parts.box('steel', f, 0, 1.7, 1.25, 3.4, 0.05, 0.05); for (const dx of [-1.65, 0, 1.65]) parts.box('steel', f, dx, 0.7, 1.25, 0.05, 1.05, 0.05); person(f, 1.1, 0.7, 0.7, 28 + Math.floor(rnd() * 4), 0.85, 1.385, Math.PI);
    parts.box('galva', f, 1.5, 0.7, 1.5, 0.08, 2.9, 0.08); parts.box('steelDark', f, 1.5, 2.6, 1.54, 0.95, 0.75, 0.1);
  }
  // Distance boards before the curves.
  for (let i = 1; i < n - 1; i++) if (Math.abs(pts[i].turn) > 0.5 && Math.abs(pts[i - 1].turn) <= 0.5) for (const [d, k] of [[24, 0], [12, 1]]) {
    const p = sampleAt(pts[i].s - d), side = -Math.sign(pts[i].turn) || 1, o = rails[side < 0 ? 0 : 1][p.i], [x, z] = at(p, side * (o + 0.14)); if (Math.abs(p.turn) > 0.25 || !o || behind(x, z) < 0.05 || taken.some((t) => Math.hypot(t.x - x, t.z - z) < t.r - 2)) continue;
    const f = new THREE.Matrix4().makeRotationY(-p.h - side * 0.35).setPosition(x, 0, z), g = new THREE.PlaneGeometry(0.8, 0.8), uv = g.attributes.uv, num = 14 + k; for (let q = 0; q < uv.count; q++) uv.setXY(q, mix(num / 16, (num + 1) / 16, uv.getX(q)), uv.getY(q) / 4); parts.add('sign', g, place(f, 0, 1.62, 0.035)); parts.box('steelDark', f, 0, 1.21, 0, 0.84, 0.82, 0.05); for (const dx of [-0.25, 0.25]) parts.box('galva', f, dx, 0.95, 0, 0.05, 0.3, 0.05);      // on top of the wall, in front of the fence
  }

  // ---- People, seats, flags ----
  const m4 = new THREE.Matrix4(), tint = new THREE.Color(), local = (o, f, x, y, z, turn = 0) => { m4.copy(place(f, x, y, z, 0, turn)).decompose(o.position, o.quaternion, o.scale); };
  const seat = THREE.mergeGeometries([new THREE.BoxGeometry(0.45, 0.05, 0.4).translate(0, 0.43, 0), new THREE.BoxGeometry(0.45, 0.4, 0.05).rotateX(0.16).translate(0, 0.62, 0.2)]);
  instanced(group, seat, materials.seat, seats, (o, [f, x, y, z, c], i, m) => { local(o, f, x, y, z); m.setColorAt(i, c ? tint.setRGB(0.05, 0.085, 0.13) : tint.setRGB(0.2, 0.205, 0.205)); }, { cast: false });
  const body = new THREE.PlaneGeometry(0.65, 1.3).translate(0, 0.65, 0).rotateY(Math.PI);
  const all = instanced(group, body, materials.crowd, crowd, (o, [f, x, y, z, , light, scale, turn], i, m) => { local(o, f, x, y, z, turn); o.scale.setScalar(scale); const v = light * (0.86 + rnd() * 0.22); m.setColorAt(i, tint.setRGB(v, v * 0.99, v * 0.97)); }, { cast: false });
  all?.geometry.setAttribute('look', new THREE.InstancedBufferAttribute(new Float32Array(crowd.map((c) => c[4])), 1));
  if (flags.length) { const g = new THREE.PlaneGeometry(2.4, 1.35, 12, 3).translate(1.25, 0, 0), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, mix(0.33, 0.67, uv.getX(i)), mix(0.25, 0.625, uv.getY(i)));
    for (const [f, x, H] of flags) { parts.tube('galva', f, x, 0, 6, 0.07, 0.04, H, 8); const q = new THREE.Vector3(x, 0, 6).applyMatrix4(f); taken.push({ x: q.x, z: q.z, r: 1.5 }); } instanced(group, g, materials.flag, flags, (o, [f, x, H]) => { const q = new THREE.Vector3(x, H - 0.8, 6).applyMatrix4(f); o.position.copy(q); o.rotation.y = 0.7; }, { cast: false }); }
}
