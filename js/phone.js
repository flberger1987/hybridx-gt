// The remote control on the phone: two thumbs, gas and steering, sent to the computer (tools/phone-server.mjs). The code
// is behind the # in the address. Tilt steering is not possible here: phones give the sensor to https pages only.
import { tr, number } from './i18n.js';
const $ = (id) => document.getElementById(id);
const SEND_MS = 33, REST_MS = 120, AGAIN_MS = 1200, KEEP_LAST_MS = 1500, SLOW_MS = 600, HELLO_MS = 800, START_MS = 1500, EDGE = 42;
let ws = null, code = '', gas = 0, steer = 0, sent = '', sentAt = 0, heard = 0, openAt = 0, tries = 0, refused = '', car = null, last = null;
let picking = false, halted = false, wasAuto = false, asked = 0;
const marks = new Map();               // what was just tapped, until the computer says the same: { on, at }
const de = (v, d) => number(v, d);
const lapTime = (s) => (!s ? '–' : s < 60 ? de(s, 2) : `${Math.floor(s / 60)}:${de(s % 60, 2).padStart(5, '0')}`);
const text = (el, t) => { if (el.textContent !== t) el.textContent = t; };
// Saira has no figures of equal width: every figure gets a cell, so the number does not jump.
const figures = (el, t) => { if (el.textContent !== t) el.replaceChildren(...[...t].map((c) => (/\d/.test(c) ? Object.assign(document.createElement('i'), { textContent: c }) : c))); };
// #CODE, or #CODE-key with the key of the car this phone shall drive (pair.js).
let wanted = null;
const readCode = () => { [code, wanted = null] = decodeURIComponent(location.hash.slice(1)).trim().split('-'); };

function connect() {
  if (refused || !code || document.hidden || ws) return;
  const mine = ws = new WebSocket(`ws://${location.host}/pad`);
  mine.onopen = () => { openAt = performance.now(); mine.send(JSON.stringify({ type: 'join', code, ...(wanted ? { key: wanted } : {}) })); };
  mine.onmessage = (e) => { const m = JSON.parse(e.data); if (m.type === 'no') refused = m.why === 'full' ? 'full' : 'code'; else if (m.type === 'car') { heard = performance.now(); tries = 0; car = last = m; } show(); };
  mine.onclose = () => { if (ws !== mine) return; ws = car = null; tries++; show(); setTimeout(connect, AGAIN_MS); };
}
const say = (o) => { if (ws?.readyState === 1) ws.send(JSON.stringify(o)); };

// All the time while connected, so the computer notices when the phone is gone.
function push() { const now = performance.now(); sent = `${gas.toFixed(3)} ${steer.toFixed(3)}`; sentAt = now; say({ type: 'pad', g: +gas.toFixed(3), s: +steer.toFixed(3), t: Math.round(now) }); }
setInterval(() => { if (`${gas.toFixed(3)} ${steer.toFixed(3)}` !== sent || performance.now() - sentAt >= REST_MS) push(); }, SEND_MS);

// ---- What is on the screen ----
// Without a car to drive there are no controls: one sentence says what to do. [title, text, still trying]
const SAME_NET = tr('Handy und Rechner müssen im selben WLAN sein. Am Rechner muss der Zugang für Handys offen sein.');
const GATE = {
  nocode: () => [tr('Scanne den Code am Rechner'), tr('Öffne dort „Handy verbinden“ und richte die Kamera auf den Code.')],
  code: () => [tr('Der Code gilt nicht mehr'), tr('Scanne den neuen Code auf dem Bildschirm des Rechners.')],
  full: () => [tr('Alle Plätze sind belegt'), tr('Fünf Handys sind schon verbunden. Schließe die Seite auf einem davon.')],
  connect: () => [tr('Verbinde mit dem Rechner'), tr('Einen Moment.'), true],
  lost: () => [tr('Verbindung weg'), last?.auto ? tr('Ich verbinde neu. Anhalten kannst du dein Auto am Rechner.') : tr('Dein Auto geht vom Gas. Ich verbinde neu.'), true],
  silent: () => [tr('Der Rechner antwortet nicht'), SAME_NET, true],
  wait: () => [tr('Warte auf die App am Rechner'), tr('Ihr Fenster muss im Vordergrund sein.'), true],
  none: () => [tr('Noch kein Auto verbunden'), tr('Verbinde am Rechner ein Auto. Dann geht es hier weiter.'), true],
};
function view() {
  if (refused) return refused; if (!code) return 'nocode';
  const now = performance.now(), before = tries > 2 ? 'silent' : last ? 'lost' : 'connect';
  if (ws?.readyState !== 1) return before;
  if (!car) return now - openAt < HELLO_MS ? before : 'wait';
  if (now - heard > KEEP_LAST_MS) return 'wait';
  return car.none ? (car.cars.length ? 'pick' : 'none') : picking ? 'pick' : 'drive';
}
function show() {
  const v = view(), gate = GATE[v]?.(); if (v !== 'drive') letGo();
  $('gate').hidden = !gate; $('pick').hidden = v !== 'pick'; $('retry').hidden = v !== 'full';
  if (gate) { text($('gate').querySelector('h1'), gate[0]); text($('gate').querySelector('div p'), gate[1]); $('gate').querySelector('.busy').hidden = !gate[2]; }
  if (v === 'pick') drawPick(); if (car && !car.none) drawCar(); drawCount();
}
setInterval(show, 250);

// 3, 2, 1 over the controls: the lights of a race, or before the thumbs take over a car that drives by itself.
let counted = 0;
function drawCount() {
  const h = car && !car.none ? car.heat : null, n = h?.count || car?.count || 0, go = !!h?.go; $('count').hidden = !n && !go; if (n !== counted) { if (n || counted) navigator.vibrate?.(n ? 60 : 250); counted = n; } if (!n && !go) return;
  $('count').classList.toggle('go', go); [...$('count').querySelectorAll('i')].forEach((e, i) => e.classList.toggle('on', go || i <= 3 - n)); text($('count').querySelector('b'), go ? tr('Los!') : String(n)); text($('count').querySelector('small'), go ? '' : h ? tr('Halte das Gas bereit') : tr('Gleich fährst du'));
}
const HEAT = { warmup: [tr('Aufwärmrunde'), tr('Das Auto fährt selbst zum Start.')], form: [tr('Fliegender Start'), tr('Halte das Gas bereit. An Start/Ziel fährst du.')], grid: [tr('Startaufstellung'), tr('Halte das Gas bereit.')], lights: [tr('Am Start'), tr('Halte das Gas bereit.')], home: [tr('Im Ziel'), tr('Das Auto fährt selbst zurück zum Start.')] };

const OFF_HELP = { 'hängt fest': tr('Schau nach, was im Weg ist.'), 'Akku leer': tr('Lade das Auto auf.') };
function drawCar() {
  const now = performance.now(), { off, auto } = car;
  // The app says that the car stands, not why: a drive that ends without the thumbs was stopped.
  if (wasAuto && !auto) halted = true; if (auto || gas) halted = false; if (auto || gas || off) asked = 0; wasAuto = auto;
  const [word, kind] = !car.link ? [tr('Nicht verbunden'), 'bad'] : off ? [((w) => w[0].toUpperCase() + w.slice(1))(tr(off)), 'warn'] : car.heat?.done ? [tr('Ziel, Platz {0}', car.heat.place), 'ok'] : HEAT[car.heat?.phase] ? [HEAT[car.heat.phase][0], 'info'] : car.heat?.lap ? [tr('Platz {0}, Runde {1}/{2}', car.heat.place, car.heat.lap, car.heat.of), 'info'] : car.ending ? [tr('Zum Start'), 'info'] : auto ? [tr('Automodus'), 'info'] : halted || car.locked && gas > 0 ? [car.v > 0.05 ? tr('Hält an') : tr('Angehalten'), ''] : gas || car.v > 0.05 ? [tr('Du fährst'), 'info'] : [tr('Bereit'), 'ok'];
  const [hint, bad] = !car.link ? [tr('Das Auto antwortet nicht. Der Rechner verbindet neu.'), 1] : off ? [OFF_HELP[off] ?? tr('Stelle das Auto zurück auf die Strecke.'), 1] : HEAT[car.heat?.phase] ? [HEAT[car.heat.phase][1]] : car.ending ? [tr('Fährt die Runde zu Ende und hält vor Start/Ziel. Gas übernimmt.')] : auto ? [tr('Fährt selbst. Gas übernimmt.')] : car.locked && gas > 0 ? [tr('Gas kurz loslassen.'), 1]
    : asked && now - asked > START_MS ? [tr('Der Automodus startet nicht. Sieh am Rechner nach.'), 1] : car.t && now - car.t > SLOW_MS ? [tr('Die Verbindung ist langsam.'), 1] : [''];
  document.documentElement.style.setProperty('--c', car.colour); text($('car'), car.name); text($('state'), word); $('state').className = `state ${kind}`;
  figures($('speed'), de(car.v, 1)); figures($('lap'), String(car.heat?.lap || car.lap)); figures($('last'), lapTime(car.last)); figures($('best'), lapTime(car.best));
  text($('note'), hint); $('note').classList.toggle('warn', !!bad); $('auto').setAttribute('aria-pressed', auto); $('self').setAttribute('aria-pressed', !auto);
}

// ---- Which car ----
// Opens by itself while this phone has no car and there is one to choose. Buttons stay while the text changes: a tap must not get lost.
const rows = new Map();
function drawPick() {
  $('closePick').hidden = !!car.none; text($('me'), car.none ? car.name : '');
  for (const [key, b] of rows) if (!car.cars.some((c) => c.key === key)) { b.remove(); rows.delete(key); }
  const several = car.cars.length > 1, race = car.race ?? { n: 0, run: 0, ending: 0 }, wait = race.n - race.run;
  text($('pickHelp'), several ? tr('Tippe auf ein Auto, um es zu steuern. Mit Haken startet es im Automodus.') : tr('Tippe auf das Auto, um es zu steuern.'));
  $('raceBar').hidden = !car.cars.length; $('raceStop').disabled = !race.run; $('grand').disabled = !race.n || !!car.cars.some((c) => c.heat); $('raceGo').disabled = !race.n; $('raceGo').dataset.go = wait || race.ending === race.run ? 'start' : 'finish';
  text($('raceGo'), !race.n ? tr('Kein Auto markiert') : wait ? (!several ? tr('Im Automodus starten') : wait === 1 ? tr('Ein Auto im Automodus starten') : tr('{0} Autos im Automodus starten', wait)) : race.ending === race.run ? tr('Weiterfahren') : tr('Runde beenden'));
  for (const c of car.cars) {
    let row = rows.get(c.key);
    if (!row) {
      row = document.createElement('div'); row.className = 'row'; row.innerHTML = '<button class="mark" role="checkbox"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button><button class="take"><i class="swatch"></i><span><b></b><small class="state"></small></span></button>'; rows.set(c.key, row); $('cars').append(row);
      tap(row.querySelector('.mark'), () => { const on = row.querySelector('.mark').getAttribute('aria-checked') !== 'true'; marks.set(c.key, { on, at: performance.now() }); say({ type: 'mark', key: c.key, on }); show(); });
      const b = row.querySelector('.take'); tap(b, () => { if (b.disabled) return; picking = false; if (c.key !== car?.key) { halted = wasAuto = false; say({ type: 'take', key: c.key }); } show(); });
    }
    const set = marks.get(c.key); if (set && (set.on === c.marked || performance.now() - set.at > 1000)) marks.delete(c.key);
    const mark = row.querySelector('.mark'), b = row.querySelector('.take'); mark.hidden = !several; mark.setAttribute('aria-checked', String(marks.get(c.key)?.on ?? c.marked)); mark.setAttribute('aria-label', tr('{0} markieren', c.name));
    const mine = c.key === car.key, who = b.querySelector('small'); b.disabled = !c.free; b.setAttribute('aria-pressed', mine); row.style.setProperty('--c', c.colour);
    text(b.querySelector('b'), c.name); text(who, c.free ? (mine && c.auto ? tr('dein Auto, Automodus') : tr(c.who)) : tr('{0} fährt', c.who)); who.className = `state ${mine || !c.free ? '' : c.who === 'frei' ? 'ok' : 'info'}`;
  }
}

// ---- Thumbs ----
// axis: 'x' or 'y'. set(v): -1..1, right and down are positive. The value is gone at once when the thumb is, the picture follows.
function pad(id, axis, set) {
  const el = $(id); let finger = null, way = 1;
  const to = (v) => { set(v); el.style.setProperty('--v', v.toFixed(4)); if (v) el.dataset.way = v < 0 ? 'up' : 'down'; };
  const at = (e) => { const r = el.getBoundingClientRect(), v = axis === 'x' ? e.clientX - r.left - r.width / 2 : e.clientY - r.top - r.height / 2; to(Math.max(-1, Math.min(1, v / way))); };
  const off = () => { if (finger === null) return; finger = null; el.classList.remove('held'); to(0); push(); };
  new ResizeObserver(() => { way = Math.max(1, (axis === 'x' ? el.clientWidth : el.clientHeight) / 2 - EDGE); el.style.setProperty('--d', `${way}px`); }).observe(el);
  el.addEventListener('pointerdown', (e) => { if (finger !== null) return; finger = e.pointerId; el.setPointerCapture(finger); el.classList.add('held'); at(e); });
  el.addEventListener('pointermove', (e) => { if (e.pointerId === finger) at(e); });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(type, (e) => { if (e.pointerId === finger) off(); });
  return off;
}
const soft = (v, dead) => (Math.abs(v) < dead ? 0 : Math.sign(v) * (Math.abs(v) - dead) / (1 - dead));
const offs = [pad('gas', 'y', (v) => { gas = soft(-v, 0.08); }), pad('steer', 'x', (v) => { steer = soft(v, 0.06); })];
function letGo() { offs.forEach((f) => f()); }

// ---- Buttons ----
// iOS sends no click while a thumb is on a control: the pointer itself counts. A click with detail 0 comes from the keyboard.
function tap(el, fn) {
  let down = null; el.addEventListener('pointerdown', (e) => { down = e.pointerId; }); el.addEventListener('pointercancel', () => { down = null; });
  el.addEventListener('pointerup', (e) => { if (e.pointerId !== down) return; down = null; if (el.contains(document.elementFromPoint(e.clientX, e.clientY))) fn(); }); el.addEventListener('click', (e) => { if (e.detail === 0) fn(); });
}
const halt = () => { letGo(); halted = true; asked = 0; say({ type: 'stop' }); };
tap($('auto'), () => { if (car && !car.none && !car.auto) { asked = performance.now(); say({ type: 'auto' }); } });
// Takes the car over while it drives: the computer counts 3, 2, 1, see drawCount().
tap($('self'), () => { if (car?.auto && !car.count) say({ type: 'handover' }); });
tap($('grand'), () => { if (!$('grand').disabled) say({ type: 'race', go: 'grand' }); });
tap($('name'), () => { if (!car?.cars?.length) return; letGo(); picking = true; show(); });
tap($('raceGo'), () => { if (!$('raceGo').disabled) say({ type: 'race', go: $('raceGo').dataset.go }); });
tap($('raceStop'), () => { if (!$('raceStop').disabled) say({ type: 'race', go: 'stop' }); });
tap($('closePick'), () => { picking = false; show(); });
tap($('retry'), () => { refused = ''; connect(); show(); });
// Stops when the finger comes down, not when it leaves.
$('stop').addEventListener('pointerdown', halt); $('stop').addEventListener('click', (e) => { if (e.detail === 0) halt(); });

const away = () => { letGo(); gas = steer = 0; say({ type: 'pad', g: 0, s: 0, t: 0 }); };
document.addEventListener('visibilitychange', () => { if (document.hidden) away(); else connect(); });
addEventListener('pagehide', away); addEventListener('blur', away);
addEventListener('hashchange', () => { readCode(); refused = ''; tries = 0; car = last = null; const old = ws; ws = null; old?.close(); connect(); show(); });
for (const type of ['gesturestart', 'contextmenu', 'dblclick']) addEventListener(type, (e) => e.preventDefault());
readCode(); connect(); show();
