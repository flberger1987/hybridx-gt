// The scanned track as an SVG: the big map on the page „Strecke“ and the small one in the drive. The road, a line for
// start/finish, and dots for the cars. Turned by a quarter where the track then fills the space better.
import { poseAt, trackSvg, WIDTH_CM } from './track.js';

const NS = 'http://www.w3.org/2000/svg';
const node = (name, props) => { const e = document.createElementNS(NS, name); for (const [k, v] of Object.entries(props)) e.setAttribute(k, v); return e; };

// least: the smallest size to show, in cm (a scan begins with one piece).
export function layTrack(svg, track, least = 0) {
  let g = svg.querySelector('g');
  if (!g) { g = node('g', {}); g.append(node('path', { class: 'road' }), node('path', { class: 'mid' }), node('path', { class: 'finish' }), node('path', { class: 'ahead' })); svg.append(g); }
  const { d, viewBox } = track ? trackSvg(track) : { d: '', viewBox: '0 0 10 10' }; let [x, y, w, h] = viewBox.split(' ').map(Number);
  if (w < least) { x -= (least - w) / 2; w = least; } if (h < least) { y -= (least - h) / 2; h = least; }
  // Hidden pages have no size: then the shape of the last visible layout, or a wide one.
  const box = svg.getBoundingClientRect(), W = box.width || 3, H = box.height || 2, turn = !!track && Math.min(W / h, H / w) > Math.min(W / w, H / h) * 1.05;
  svg.setAttribute('viewBox', turn ? `${-y - h} ${x} ${h} ${w}` : `${x} ${y} ${w} ${h}`); g.setAttribute('transform', turn ? 'rotate(90)' : '');
  for (const p of g.querySelectorAll('.road, .mid')) p.setAttribute('d', d);
  const at = (s, side) => { const p = poseAt(track, s, side); return `${p.x.toFixed(1)} ${(-p.y).toFixed(1)}`; }, half = WIDTH_CM / 2;
  g.querySelector('.finish').setAttribute('d', track ? `M${at(0, -half)}L${at(0, half)}` : '');
  g.querySelector('.ahead').setAttribute('d', track && track.length > 40 ? `M${at(12, -5)}L${at(19, 0)}L${at(12, 5)}` : '');      // which way round
}

// dots: [{ key, colour, s, lateral, known, own }]
export function layCars(svg, track, dots) {
  const g = svg.querySelector('g'); if (!g || !track) return;
  const old = new Map([...g.querySelectorAll('circle')].map((c) => [c.dataset.key, c]));
  for (const dot of dots) {
    const o = { ...dot, own: !!dot.own };
    let c = old.get(o.key); old.delete(o.key);
    if (!c) { c = node('circle', { class: 'other', r: 13 }); if (o.key === 'own') c.id = `${svg.id}Car`; c.dataset.key = o.key; g.insertBefore(c, g.querySelector('circle.own')); }
    if (o.own !== c.classList.contains('own')) { c.setAttribute('class', o.own ? 'own' : 'other'); c.setAttribute('r', o.own ? 15 : 13); if (o.own) g.append(c); }      // own: the driver sits in it
    const p = poseAt(track, o.s, o.lateral); c.setAttribute('cx', p.x.toFixed(1)); c.setAttribute('cy', (-p.y).toFixed(1)); c.style.fill = o.colour; c.style.opacity = o.known ? 1 : 0.35;
  }
  for (const c of old.values()) c.remove();
}
