// Draws a track as a picture for the README, from the codes the car reads (js/track.js).
//   node tools/sketch.mjs docs/img/challenge-track.svg            our track
//   node tools/sketch.mjs my-track.svg 1,2,2,4,4,4,2,2,2,4,4,4     another one
import { writeFileSync } from 'node:fs';
import { buildTrack, poseAt, isCurve, WIDTH_CM } from '../js/track.js';

const OURS = [1, 2, 3, 4, 4, 2, 2, 4, 4, 2, 2, 2, 2, 2, 2, 3, 4, 4, 2, 4, 2, 4, 2, 2, 2];
const [, , file = 'track.svg', list] = process.argv, T = buildTrack(list ? list.split(',').map(Number) : OURS), L = T.length;
if (!T.closed) { console.error('This track does not close.'); process.exit(1); }

// A tall track lies on its side, as in the app.
const span = (k) => Math.max(...T.points.map((p) => p[k])) - Math.min(...T.points.map((p) => p[k])), turned = span('y') > span('x');
const r = (v) => +v.toFixed(1), at = (s, o = 0) => { const p = poseAt(T, s, o); return turned ? [p.y, p.x] : [p.x, -p.y]; };
const path = (from, to, o) => { const n = Math.max(2, Math.ceil((to - from) / 1.5)); return Array.from({ length: n + 1 }, (_, i) => at(from + (to - from) * i / n, o).map(r).join(' ')).reduce((d, p, i) => d + (i ? 'L' : 'M') + p, ''); };
const round = (o) => `${path(0, L * 0.99999, o)}Z`, edge = WIDTH_CM / 2;
const pts = Array.from({ length: 400 }, (_, i) => [at(i / 400 * L, edge), at(i / 400 * L, -edge)]).flat(), xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
const M = 26, FOOT = 26, box = [x0 - M, y0 - M, x1 - x0 + 2 * M, y1 - y0 + 2 * M + FOOT].map(r);

// The border strips are arrows that point the way it goes, blue on the left and red on the right, as on the real track.
const arrows = (side, colour) => { const n = Math.round(L / 7), h = side * (edge - 1.4), out = []; for (let i = 0; i < n; i++) { const s = i * L / n, q = [[0, -1.2], [3.2, -1.2], [4.6, 0], [3.2, 1.2], [0, 1.2], [1.4, 0]].map(([d, o]) => at(s + d, h + o).map(r).join(' ')); out.push(`M${q.join('L')}Z`); } return `<path d="${out.join('')}" fill="${colour}"/>`; };
const joints = T.starts.map((s) => `M${at(s, -edge + 2.8).map(r).join(' ')}L${at(s, edge - 2.8).map(r).join(' ')}`).join('');
const numbers = T.starts.map((s, i) => { const [x, y] = at(s + T.lengths[i] / 2); return `<text x="${r(x)}" y="${r(y + 3)}">${i + 1}</text>`; }).join('');
// Start/finish: two rows of squares across the road, on the joint before piece 1.
const flag = []; for (let row = 0; row < 2; row++) for (let k = 0; k < 7; k++) { const w = (WIDTH_CM - 5.6) / 7, o = -edge + 2.8 + k * w, s = (row - 1) * w; if ((k + row) % 2) flag.push(`M${[[s, o], [s + w, o], [s + w, o + w], [s, o + w]].map(([d, q]) => at((d + L) % L, q).map(r).join(' ')).join('L')}Z`); }
const go = (() => { const a = 4; return `M${[[-a, -a], [0, 0], [-a, a]].map(([d, o]) => at(L - 21 + d, -edge - 9 + o).map(r).join(' ')).join('L')}M${at(L - 38, -edge - 9).map(r).join(' ')}L${at(L - 21, -edge - 9).map(r).join(' ')}`; })();
const fy = r(y1 + M + 8), bar = r(x0);
const kinds = `${T.codes.filter((c) => !isCurve(c)).length} straights, ${T.codes.filter(isCurve).length} curves`;

writeFileSync(file, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.join(' ')}" width="${Math.round(box[2] * 2.4)}" height="${Math.round(box[3] * 2.4)}" role="img" aria-label="Track with ${T.codes.length} pieces, ${(L / 100).toFixed(2)} m">
<rect x="${box[0]}" y="${box[1]}" width="${box[2]}" height="${box[3]}" rx="8" fill="#101114"/>
<g fill="none" stroke-linejoin="round"><path d="${round(0)}" stroke="#f1f2f3" stroke-width="${WIDTH_CM}"/><path d="${round(0)}" stroke="#25282d" stroke-width="${WIDTH_CM - 5.6}"/><path d="${joints}" stroke="#454a52" stroke-width=".7"/><path d="${go}" stroke="#f1f2f3" stroke-width="2.2" stroke-linecap="round"/></g>
${arrows(-1, '#1c9ad6')}${arrows(1, '#e0232e')}
<path d="${flag.join('')}" fill="#f1f2f3"/>
<g font-family="system-ui, -apple-system, 'Segoe UI', sans-serif" font-weight="600" font-size="8.5" text-anchor="middle" fill="#c9cdd3">${numbers}</g>
<path d="M${bar} ${fy}v-3v6v-3h50v-3v6" fill="none" stroke="#868d96" stroke-width="1.2"/>
<g font-family="system-ui, -apple-system, 'Segoe UI', sans-serif" font-size="8.5" fill="#868d96"><text x="${bar + 56}" y="${fy + 3}">50 cm</text><text x="${r(x1)}" y="${fy + 3}" text-anchor="end">${(L / 100).toFixed(2)} m · ${kinds} · ${((x1 - x0) / 100).toFixed(2)} × ${((y1 - y0) / 100).toFixed(2)} m</text></g>
</svg>
`);
console.log(`${file}: ${T.codes.length} pieces, ${(L / 100).toFixed(2)} m, ${kinds}, ${((x1 - x0) / 100).toFixed(2)} x ${((y1 - y0) / 100).toFixed(2)} m`);
