// The page „Einstellungen“: groups of entries, each with one sentence. What a setting does is in settings.js, the texts are
// in help.js.
import { tr, LANGS } from './i18n.js';
import { message } from './messages.js';
import { ASSIST_LEVELS } from '../protocol.js';
import { cfg, settings, profile } from './settings.js';
import { $, session } from './state.js';
import { HELP } from './help.js';
import { CAMERAS } from './drive-view.js';
import { saveRecording } from './track-panel.js';
import { enableTilt, resetCentre } from './tilt.js';
import { el, put } from './ui.js';

// The words are read at the start of the page. With a connected car the page must not reload by itself: the link would be gone.
function relaunch() { if (session.state === 'idle') location.reload(); else message('notice', { text: tr('Die Sprache gilt nach dem Neuladen der Seite. Dabei trennt sich die Verbindung zu den Autos.'), tone: 'info', close: true, action: { label: tr('Neu laden'), run: () => location.reload() } }); }
const percent = (list) => list.map((v) => [v, v === 1 ? tr('Kein Limit') : `${v * 100} %`]);
// Pairs where the order matters: an object sorts keys that look like numbers.
const pairs = (o) => (Array.isArray(o) ? o : Object.entries(o));
// stops: the thumbs leave the controls, so the car stops before the change applies. when: classes that hide an entry
// where it means nothing (css: .real-only, .manual-only, .tilt-only).
const GROUPS = [
  [tr('Sprache'), '', [{ key: 'lang', name: tr('Sprache der App'), options: { '': tr('Wie der Browser'), ...LANGS }, after: relaunch }]],
  [tr('Fahren'), tr('Gilt, wenn du selbst fährst. Die Fahrhilfe steht beim Auto.'), [
    { key: 'mode', name: tr('Fahrmodus'), options: { arcade: tr('Arcade'), real: tr('Realistisch') }, stops: true },
    { key: 'gearbox', name: tr('Getriebe'), options: { manual: tr('Manuell'), auto: tr('Automatik') }, stops: true, when: 'real-only' },
    { key: 'shifter', name: tr('Schaltung'), options: { swipe: tr('Wischen am Gas'), paddles: tr('Tasten − / +'), stick: tr('H-Schaltung') }, stops: true, when: 'real-only manual-only' },
    { key: 'realism', name: tr('Realismus'), options: { scale: tr('Maßstab 1:50'), boost: tr('Doppelt schnell') }, when: 'real-only' },
    { key: 'curveSpeed', name: tr('Kurventempo'), options: percent([1, 0.8, 0.7, 0.6, 0.5, 0.4]), parse: Number },
    { key: 'track', name: tr('Bahn lesen'), flag: true },
    { key: 'assist', name: tr('Spurhilfe'), options: ASSIST_LEVELS.map((a) => [a.value, tr(a.label)]), parse: Number },
  ]],
  [tr('Bedienung'), tr('Tasten: Pfeile oder WASD fahren, Leertaste hält alle an, C Kamera, P Automodus, M Werte, R Runde, T Abstimmung. Controller (Xbox, PlayStation, Switch): Stick lenkt, RT gibt Gas, LT bremst, RB und LB schalten, Y oder Dreieck wechselt die Kamera, Steuerkreuz links und rechts das Auto, Menü startet den Automodus, Ansicht hält alle an. Jeder weitere Controller fährt ein eigenes Auto.'), [
    { key: 'controls', id: 'controlsSel', name: tr('Lenken'), options: { sliders: tr('Schieberegler'), wheel: tr('Lenkrad und Pedale'), tilt: tr('Neigen und Pedale') }, stops: true, after: () => { if (profile(cfg).tilt) enableTilt(); } },
    { key: 'pads', name: tr('Regler auf dem Bildschirm'), options: { auto: tr('Automatisch'), on: tr('Immer') } },
    { key: 'tiltDeg', name: tr('Neigung'), options: { 15: '15°', 25: '25°', 35: '35°', 45: '45°' }, parse: Number, when: 'tilt-only' },
    { id: 'tiltReset', name: tr('Geradeaus'), button: tr('Mitte setzen'), when: 'tilt-only', async run(b) { if (!(await resetCentre())) return; b.textContent = tr('Mitte gesetzt'); setTimeout(() => { b.textContent = tr('Mitte setzen'); }, 1200); } },
  ]],
  [tr('Bild und Ton'), '', [
    { key: 'camera', name: tr('Kamera'), options: CAMERAS },
    { key: 'daytime', name: tr('Licht im 3D-Bild'), options: { day: tr('Mittag'), evening: tr('Abend') } },
    { key: 'sound', name: tr('Motorklang'), flag: true },
    { key: 'volume', name: tr('Lautstärke'), parse: Number, options: [[0.25, tr('Leise')], [0.6, tr('Mittel')], [1, tr('Laut')], [1.4, tr('Sehr laut')]] },
    { key: 'unit', name: tr('Einheit'), options: { kmh: 'km/h', mph: 'mph' } },
    { key: 'topSpeed', name: tr('Tachoende'), options: { 200: '200 km/h', 250: '250 km/h', 300: '300 km/h', 350: '350 km/h' }, parse: Number },
  ]],
  [tr('Auto'), '', [
    { key: 'lights', name: tr('Licht'), flag: true },
    { key: 'raceLights', name: tr('Rennlicht'), flag: true },
    { key: 'blink', name: tr('Blinken'), flag: true },
  ]],
  [tr('Daten und Werkzeuge'), '', [
    { id: 'saveLog', name: tr('Messdaten'), button: tr('Datei sichern'), run() { put($('saved'), saveRecording()); } },
    { key: 'remote', name: tr('Fernsteuerung'), flag: true },
    { id: 'diag', name: tr('Diagnose'), link: 'diag.html', button: tr('Öffnen') },
    { id: 'telemetry', name: tr('Verbindung') },
  ]],
  [tr('Gut zu wissen'), '', [{ id: 'stop', name: tr('Anhalten') }, { id: 'laps', name: tr('Rundenzeit') }, { id: 'reconnect', name: tr('Neu verbinden') }]],
];

function control(s, app) {
  if (s.options) {
    const select = el('select', { id: s.id ?? s.key }); for (const [v, text] of pairs(s.options)) select.add(new Option(text, v));
    select.onchange = () => { if (s.stops) app.stop(); settings.set(s.key, (s.parse ?? String)(select.value)); s.after?.(); };
    return select;
  }
  if (s.flag) { const b = el('button', { id: s.key, className: 'switch', role: 'switch' }, el('i'), el('span')); b.onclick = () => { settings.set(s.key, !cfg[s.key]); app.changed(s.key); }; return b; }
  if (s.link) return el('a', { id: s.id, className: 'button', href: s.link, textContent: s.button });
  if (s.button) { const b = el('button', { id: s.id, textContent: s.button }); b.onclick = () => s.run(b); return b; }
  if (s.id === 'telemetry') return el('span', { className: 'link' }, el('span', { id: 'tile', textContent: tr('kein Teil') }), ' · ', el('span', { id: 'rate', textContent: tr('nicht verbunden') }));
  return null;
}
// a: { stop(): what a setting with stops needs, changed(key) }
export function initSettingsPage(a) {
  for (const [title, text, list] of GROUPS) {
    const rows = list.map((s) => {
      const id = s.id ?? s.key, input = control(s, a), name = el(input?.matches('select') ? 'label' : 'b', { textContent: s.name, id: `${id}Name` }), help = el('p', { id: `${id}Help`, textContent: HELP[s.key ?? s.id] });
      if (name.matches('label')) name.htmlFor = input.id; else if (input?.matches('button')) input.setAttribute('aria-labelledby', `${id}Name ${s.flag ? '' : input.id}`.trim());
      if (input?.matches('select, button, a')) input.setAttribute('aria-describedby', help.id);
      return el('div', { className: `entry ${s.when ?? ''}` }, el('div', {}, name, help, id === 'saveLog' ? el('p', { id: 'saved', role: 'status' }) : null), input);
    });
    $('settingsList').append(el('section', { className: 'group' }, el('header', {}, el('h2', { textContent: title }), text ? el('p', { textContent: text }) : null), el('div', { className: 'panel' }, ...rows)));
  }
  $('settingsList').append(el('p', { className: 'muted small about' }, tr('Grundlage: '), el('a', { href: 'https://github.com/l4ci/HybridX', target: '_blank', rel: 'noopener', textContent: tr('HybridX auf GitHub') }), tr(' von Volker Otto (MIT). Hobbyprojekt ohne Verbindung zu Carrera oder Stadlbauer.')));
  session.on('rate', ({ sent, recv }) => put($('rate'), tr('{0}↑ {1}↓ Pakete/s', sent, recv)));
  session.on('telemetry', (t) => { if (t.tile !== null) put($('tile'), tr(t.tileName)); });
  session.on('state', ({ state }) => { if (state !== 'connected') put($('rate'), tr('nicht verbunden')); });
}
// What is saved shows in the page, whoever changed it.
export function showSettings() {
  for (const [, , list] of GROUPS) for (const s of list) {
    const e = s.key && $(s.id ?? s.key); if (!e) continue;
    if (s.options) { if (e.value !== String(cfg[s.key])) e.value = String(cfg[s.key]); } else { e.setAttribute('aria-checked', String(!!cfg[s.key])); put(e.lastElementChild, cfg[s.key] ? tr('An') : tr('Aus')); }
  }
}
