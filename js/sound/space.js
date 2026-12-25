// Who is heard from where: from places on the track to distance (m at the scale of a real car) and side. Pure.
import { poseAt } from '../track.js';
const M = 0.5;                         // m per cm of the model track: 1:50
const FAR_M = 220;                     // further away nothing is heard
// Where the ear is, seen from the own car: behind it, or ahead looking back. [m ahead, look back]
const EAR = { cockpit: [0, 0], chase: [-7, 0], front: [10, 1], tv: [0, 0] };

// track: buildTrack(). me: { s, lateral }. cars: rivals.shown() plus model. view: the camera. ear: { x, y, h } of the camera in
// track cm, for tv. Returns { own: { dist, side } or null, others: [...] } for EngineSound.update().
export function hear({ track, me, cars = [], view = 'cockpit', ear = null, modelOf = () => undefined }) {
  if (!track || !me) return { own: null, others: [] };
  const p = poseAt(track, me.s, me.lateral ?? 0), [ahead, back] = EAR[view] ?? EAR.cockpit, at = view === 'tv' && ear ? ear : { x: p.x + Math.sin(p.h) * ahead / M, y: p.y + Math.cos(p.h) * ahead / M, h: p.h + back * Math.PI };
  const from = (q) => { const dx = q.x - at.x, dy = q.y - at.y, d = Math.hypot(dx, dy); return { dist: d * M, side: d < 2 ? 0 : (dx * Math.cos(at.h) - dy * Math.sin(at.h)) / d }; };
  const others = [];
  for (const c of cars) if (!c.gone && c.known !== false) { const o = from(poseAt(track, c.s, c.lateral ?? 0)); if (o.dist < FAR_M) others.push({ key: c.key, model: c.model ?? modelOf(c.car), speed: c.out ?? 0, ...o }); }
  return { own: view === 'tv' && ear ? from(p) : null, others };
}
