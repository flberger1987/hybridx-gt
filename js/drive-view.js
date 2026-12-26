// The drive: the 3D picture (world.js) over the whole screen, or the instruments where there is no track or no 3D. With
// the small map, the order of the cars and the display. It draws only while the page is open.
import { tr } from './i18n.js';
import { buildTrack } from './track.js';
import { createGlide } from './glide.js';
import { layTrack, layCars } from './track-map.js';
import { settings, cfg } from './settings.js';
import { $, session } from './state.js';
import { onTap } from './tap.js';
import { page, onPage } from './router.js';
import { message } from './messages.js';
import { el, de, put, figures, press } from './ui.js';
import * as rivals from './rivals.js';
import { seat } from './seat.js';
import { phase } from './race-panel.js';
import * as telemap from './telemap.js';

export const CAMERAS = { cockpit: tr('Cockpit'), chase: tr('Verfolger'), front: tr('Front'), tv: 'TV', none: tr('Nur Instrumente') };
const VIEWS = ['cockpit', 'chase', 'front', 'tv'];
let own = null, app = null, world = null, loading = null, broken = false, on3d = false, open = false, lastFrame = 0, linedAt = 0, listedAt = 0, side = 0, loop = 0;      // side: where the car is shown across the road while the driven line is shown

export function setTrack(track) { glides.clear(); world?.setTrack(track ?? buildTrack([1, 2])); layTrack($('miniMap'), track); if (open) look(); }

// Where the viewer stands, for the sound.
export const ear = () => (on3d && world ? world.ear : null);

// The driven line in colours (page „Analyse“), else the road stays free.
export function drawLine() { world?.setLine(telemap.line3d(seat.trace)); }

// What the display in the car shows.
function dashState(f) {
  const { real } = seat, text = (id) => $(id).textContent;
  return { speed: text('speedText'), unit: text('unitText'), gear: real ? text('gearText') : f.out < -0.02 ? 'R' : f.out > 0.02 ? 'D' : 'N',
           rpm: real ? Math.min(1, f.rpm) : Math.min(1, Math.abs(f.out)), hot: real && f.limiter, lap: text('lapNow'), last: text('lapLast'), best: text('lapBest'), engineOn: f.engineOn, out: Math.max(0, f.out), brake: Math.max(0, -f.pedal) };
}

// The display for the cameras outside the car, and gas and brake next to the instruments.
const revs = [...$('hudRevs').children]; let lit = -1;
function drawHud(d, f) {
  const n = Math.round((d.engineOn ? d.rpm : 0) * revs.length) * (d.hot ? -1 : 1);
  if (n !== lit) { lit = n; revs.forEach((e, i) => { e.className = i < Math.abs(n) ? (d.hot || i >= 15 ? 'hot' : i >= 11 ? 'warm' : 'on') : ''; }); }
  put($('hudGear'), d.gear); figures($('hudSpeed'), String(d.speed)); put($('hudUnit'), d.unit);
  $('hudGas').style.width = `${Math.max(0, Math.min(1, f.out)) * 100}%`; $('hudBrake').style.width = `${Math.max(0, -f.pedal) * 100}%`;
}
// The cars: mark them to start together, click one to sit in it. The rows stay where they are and stay the same elements, so a
// click never hits another car.
const rows = new Map();
function row(key) {
  const mark = el('input', { type: 'checkbox' }), place = el('b'), name = el('span'), info = el('i'), sit = el('button', { className: 'seat' }, place, name, info), li = el('li', { data: { key } }, el('label', { title: tr('Markieren: startet mit den anderen im Automodus') }, mark), sit);
  mark.onchange = () => { rivals.mark(key, mark.checked); drawOrder(); }; onTap(sit, () => { rivals.sitIn(key); drawOrder(); });
  return { li, mark, place, name, info, sit };
}
function drawOrder() {
  const list = rivals.grid(); $('grid').hidden = !list.length; $('drive').style.setProperty('--cars', list.length ? list.length + 2.4 : 0);
  for (const [key, r] of rows) if (!list.some((o) => o.key === key)) { r.li.remove(); rows.delete(key); }
  for (const o of list) {
    if (!rows.has(o.key)) { rows.set(o.key, row(o.key)); $('order').append(rows.get(o.key).li); }
    const r = rows.get(o.key); r.li.className = o.here ? 'me' : ''; r.li.style.setProperty('--c', o.colour); r.mark.checked = o.marked; r.mark.setAttribute('aria-label', tr('{0} markieren', o.name)); press(r.sit, o.here); r.sit.title = o.here ? tr('Du sitzt in diesem Auto') : tr('In {0} setzen und steuern', o.name);
    put(r.place, o.place ?? '–'); put(r.name, o.name); put(r.info, o.note || (o.still ? tr('steht') : o.place === 1 ? tr('Runde {0}', Math.max(1, o.laps)) : `+${de(o.gap / 100, 1)} m`));
  }
  const on = phase(); $('raceDrive').hidden = !!on;
  const { n, run, ending } = rivals.race(), wait = n - run, go = !on && (wait > 0 || (n > 0 && ending === n)); $('raceGo').hidden = !go; if (go) put($('raceGo'), wait === 1 ? tr('Ein Auto starten') : wait ? tr('{0} Autos starten', wait) : tr('Weiterfahren'));
}

function draw(now) {
  if (!open) return;
  loop = requestAnimationFrame(draw);
  const dt = Math.min(0.1, (now - lastFrame) / 1000), { track } = own, { frame, pose } = seat, dash = dashState(frame); lastFrame = now;
  drawHud(dash, frame);
  message('place', track && pose && !pose.known && !seat.auto && seat.linked ? { text: tr('Position unbekannt. Fahre über Start/Ziel.'), tone: 'info', on: 'drive' } : null);
  if (now - listedAt > 250) { listedAt = now; drawOrder(); }
  if (!track) return;
  const all = smooth(cars(), track, dt); layCars($('miniMap'), track, all.map((c) => ({ ...c, own: c.key === seat.key })));
  if (!world && !loading && wanted() && !app.moving()) look();            // they stand now
  if (!on3d || !world) return;
  if (cfg.heat3d && now - linedAt > 400) { linedAt = now; drawLine(); }
  world.setRivals(all.filter((c) => c.key !== seat.key));
  const me = all.find((c) => c.key === seat.key) ?? pose;
  side += ((cfg.heat3d ? seat.trace.offset : me.lateral) - side) * (cfg.heat3d ? Math.min(1, dt * 6) : 1);
  world.render({ ...pose, s: me.s, lateral: side }, { steer: frame.sentSteer, out: frame.out, v: me.v, braking: frame.lamps.brake, lights: shines(frame.lamps), dash }, dt);
  if (drawn) ready(); drawn = true;                                        // from the second picture on it runs smoothly
}

// Each car as it is drawn: the screen is quicker than the places are worked out (glide.js).
const glides = new Map();
function smooth(list, track, dt) {
  for (const key of glides.keys()) if (!list.some((c) => c.key === key)) glides.delete(key);
  return list.map((c) => { if (!glides.has(c.key)) glides.set(c.key, createGlide(track.length)); return { ...c, ...glides.get(c.key).step(c, dt) }; });
}
// Every car on the track, the own one too when the driver sits in another.
export function cars() {
  const p = own.pose(), f = own.frame; if (!p) return [];
  return [...rivals.shown(), ...(session.state === 'connected' || !seat.other ? [{ key: 'own', car: cfg.car, colour: rivals.OWN, s: p.s, lateral: p.lateral, v: p.v, known: p.known, steer: f.sentSteer, out: f.out, lamps: f.lamps, gone: own.off === 'lifted' }] : [])];
}

// Head lights in the picture, blinking ones too.
export const shines = (l) => l.head && !(l.blink && Math.floor(performance.now() / 260) % 2);

const loadText = (text) => { put($('worldLoad'), text); $('worldLoad').hidden = !text; };
// The first picture keeps the app busy for up to two seconds (measured on a Mac), and a busy app does not steer. So it
// loads only while every car stands, and cars that are about to start wait for it (whenReady).
let pending = null, drawn = false;
const wanted = () => !!own.track && cfg.camera !== 'none' && !broken;
// Does it now, or as soon as the picture is there. Any stop and leaving the page call it off (callOff).
export function whenReady(fn) { if (!open || !wanted() || drawn || (!world && !loading)) return fn(); pending = fn; }
export const callOff = () => { pending = null; };
function ready() { const fn = pending; pending = null; fn?.(); }

// Picture or instruments, and which camera. Loads the 3D part the first time it is needed.
async function look() {
  const want = wanted();
  if (want && !world) {
    if (loading) return;
    if (app.moving()) { showPicture(false); return message('picture', { text: tr('Das 3D-Bild lädt, sobald alle Autos stehen.'), tone: 'info', on: 'drive', close: true, action: { label: tr('Alle anhalten'), run: app.stopAll } }); }
    message('picture', null); document.body.classList.add('in3d'); loadText(tr('Lade die Rennstrecke …'));
    try {
      loading = import('./world.js').then((m) => m.createWorld($('world'), { carId: seat.car, daytime: cfg.daytime }));
      const w = await loading; w.setTrack(own.track ?? buildTrack([1, 2])); await w.prepare(); world = w;
    } catch (e) { broken = true; message('result', { text: tr('Das 3D-Bild lädt nicht{0}. Du fährst mit Instrumenten.', e?.message ? ` (${e.message})` : ''), tone: 'warn', close: true, action: { label: tr('Neu versuchen'), run: () => { broken = false; look(); } } }); }
    loading = null; loadText(''); return look();             // the page, the track or the camera may have changed meanwhile
  }
  showPicture(want); if (!want) { message('picture', null); ready(); }
  $('camBtn').hidden = !own.track || broken; if (cfg.camera === 'none') return;
  world?.setView(cfg.camera); world?.setCar(seat.car); world?.setDaytime(cfg.daytime); drawLine();
}
function showPicture(on) { on3d = on; document.body.classList.toggle('in3d', on); document.body.classList.toggle('incar', on && cfg.camera === 'cockpit'); }
const applyLook = () => { if (open) look(); };
export function nextCamera() { if (page() !== 'drive' || !own.track) return; settings.set('camera', VIEWS[(VIEWS.indexOf(cfg.camera) + 1) % VIEWS.length]); }

// a: { own: the driver's car, see track-panel.js; moving(): any car drives; stopAll(); startTogether() }
export function init(a) {
  app = a; own = a.own;
  onTap($('camBtn'), nextCamera);
  addEventListener('keydown', (e) => { if (e.code === 'KeyC' && !e.repeat && !e.target.closest?.('select, input')) nextCamera(); });
  let seen = ''; settings.subscribe(() => { const k = [cfg.camera, cfg.daytime, seat.car].join(); if (k !== seen) { seen = k; applyLook(); } });
  onPage((now) => {
    open = now === 'drive'; cancelAnimationFrame(loop); if (!open) return callOff();
    layTrack($('miniMap'), own.track); look(); drawOrder(); lastFrame = performance.now(); loop = requestAnimationFrame(draw);
  });
  rivals.onSit(() => { applyLook(); drawOrder(); });
  onTap($('raceGo'), () => app.startTogether());
  addEventListener('resize', () => { if (open) layTrack($('miniMap'), own.track); });
}
