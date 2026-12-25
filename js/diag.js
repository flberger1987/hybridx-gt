// Diagnostics page for a one-session real-car test. See the "Diagnostics" section in docs/technik.md.
// Reuses the car session (same auto-reconnect). Results and logs are kept in localStorage ('hybridx.diag').
import { ASSIST_LEVELS, DEFAULT_ASSIST, LIGHT_HEAD, TRACK_RAIL, TRACK_FREE, raw, hex, stepFromFrame } from '../protocol.js';
import { createCarSession } from './car-session.js';
import { webBluetoothTransport } from './web-bluetooth.js';
import { bindCarUi } from './car-ui.js';
import { createDiagLog } from './diag-log.js';
import { START_FINISH } from './laps.js';

const $ = (id) => document.getElementById(id);
const h2 = (n) => n.toString(16).padStart(2, '0');
const isStartFinish = (k) => START_FINISH.has(parseInt(k, 16));
const sgn = (n) => (n > 0 ? `+${n}` : `${n}`);
const de = (v, d) => v.toLocaleString('de', { minimumFractionDigits: d, maximumFractionDigits: d });
// Bytes side by side, each with its number on top (css/diag.css). name(value, i): the class of one byte.
const bytes = (el, list, name) => { el.innerHTML = list.map((v, i) => `<span class="${name(v, i)}">${h2(v)}</span>`).join(' '); };

// ---- Persistent session data ----
const log = createDiagLog({ storage: localStorage, now: Date.now });
let uiDirty = true;          // data changed, the live view needs a redraw
const cmdHex = () => ({ assist: `0x${h2(cmd.assist)}`, flags: `0x${h2(cmd.flags)}` });

// ---- Command state (the frame the heartbeat sends) ----
const cmd = { thr: 0, s7: 0, s9: 0, assist: DEFAULT_ASSIST, flags: TRACK_RAIL | LIGHT_HEAD };
const frame = () => raw.command({ throttleDelta: cmd.thr, steer7: cmd.s7, steer9: cmd.s9, assist: cmd.assist, flags: cmd.flags });
// The report lists the assist and flag values that went to the car: note them whenever a new frame goes out.
function noteUsed() { const c = cmdHex(); log.used(c.assist, c.flags); }
const session = createCarSession({ transport: webBluetoothTransport(navigator.bluetooth), getPacket: frame });

const FLAG_BOXES = [...document.querySelectorAll('[data-flag]')];
const assistSel = $('assist');
for (const l of ASSIST_LEVELS) assistSel.add(new Option(`${l.label}  0x${h2(l.value)}`, `0x${h2(l.value)}`));
assistSel.add(new Option('Eigener Wert', 'custom'));
let customValid = DEFAULT_ASSIST;

$('thr').min = raw.LIMITS.reverseDelta;
$('thr').max = raw.LIMITS.maxDelta;
$('revLimit').textContent = raw.LIMITS.reverseDelta;

function readUI() {
  cmd.thr = +$('thr').value; cmd.s7 = +$('s7').value; cmd.s9 = +$('s9').value;
  if (assistSel.value === 'custom') {
    const m = /^(?:0x)?([0-9a-f]{1,2})$/i.exec($('assistHex').value.trim());
    if (m) customValid = parseInt(m[1], 16);
    $('assistHex').classList.toggle('bad', !m);
    cmd.assist = customValid;
  } else cmd.assist = parseInt(assistSel.value, 16);
  cmd.flags = FLAG_BOXES.reduce((f, b) => (b.checked ? f | +b.dataset.flag : f), 0);
}

// UI is the source of truth: write the controls, then sync() reads them back into cmd and sends.
function setCmd(p) {
  if (p.thr !== undefined) $('thr').value = p.thr;
  if (p.link !== undefined) $('link').checked = p.link;
  if (p.s7 !== undefined) $('s7').value = p.s7;
  if (p.s9 !== undefined) $('s9').value = p.s9;
  else if (p.s7 !== undefined && $('link').checked) $('s9').value = p.s7;
  if (p.assist !== undefined) {
    const key = `0x${h2(p.assist)}`;
    const known = ASSIST_LEVELS.some((l) => `0x${h2(l.value)}` === key);
    assistSel.value = known ? key : 'custom';
    if (!known) $('assistHex').value = key;
  }
  if (p.flags !== undefined) for (const b of FLAG_BOXES) b.checked = (p.flags & +b.dataset.flag) !== 0;
  sync();
}
const trackMode = (mode) => {
  let f = cmd.flags & ~(TRACK_RAIL | TRACK_FREE);
  f |= mode === 'rail' ? TRACK_RAIL : TRACK_FREE;
  return f;
};

function sync() {
  readUI();
  assistHexVisible();
  const f = [...frame()], out = (id, v, at) => { $(id).textContent = `${sgn(v)}  0x${h2(f[at])}`; };
  out('thrOut', cmd.thr, 6); out('s7Out', cmd.s7, 7); out('s9Out', cmd.s9, 9);
  bytes($('preview'), f, (v, i) => ([6, 7, 9, 10, 14].includes(i) ? 'set' : ''));      // the bytes these controls set
  for (const b of document.querySelectorAll('[data-assist]')) b.setAttribute('aria-pressed', parseInt(b.dataset.assist, 16) === cmd.assist);
  if (session.state === 'connected' && !session.paused) noteUsed();
  session.pump();
}
function assistHexVisible() { $('assistHex').hidden = assistSel.value !== 'custom'; }

// ---- Safety: throttle back to 0 ----
function zero() { endPause(); setCmd({ thr: 0 }); }
$('stop').onclick = zero;
// The space bar stops too, like in the app. Not while typing, and a checkbox still gets its key.
addEventListener('keydown', (e) => { if (e.code !== 'Space' || e.target.matches('input[type=text], input[type=number], textarea, select')) return; zero(); if (!e.target.matches('input[type=checkbox]')) e.preventDefault(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { zero(); log.save(); } });
addEventListener('pagehide', () => { zero(); log.save(); });

// ---- Manual controls ----
$('thr').oninput = sync;
$('s7').oninput = () => { if ($('link').checked) $('s9').value = $('s7').value; sync(); };
$('s9').oninput = () => { if ($('link').checked) $('s7').value = $('s9').value; sync(); };
$('link').onchange = () => { if ($('link').checked) $('s9').value = $('s7').value; sync(); };
assistSel.onchange = sync;
$('assistHex').oninput = sync;
for (const b of FLAG_BOXES) b.onchange = sync;

// Time of day of a log entry (ms since the log began), with tenths.
const clock = (t) => { const d = new Date(log.data.t0 + t); return `${d.toLocaleTimeString('de')},${Math.floor(d.getMilliseconds() / 100)}`; };

// ---- Event log (one line per button press in a guided test) ----
function record(test, label, extra = {}) {
  const ev = log.record(test, label, { ...extra, cmd: { thr: cmd.thr, s7: cmd.s7, s9: cmd.s9, ...cmdHex() } });
  uiDirty = true;
  const n = log.data.events.filter((e) => e.test === test).length;
  showRec(test, `${clock(ev.t)} gespeichert: „${label}${extra.ms === undefined ? '' : ` ${extra.ms} ms`}“, ${n === 1 ? '1 Eintrag' : `${n} Einträge`}`);
}
const showRec = (test, text) => { const el = document.querySelector(`[data-rec="${test}"]`); if (el) el.textContent = text; };

// ---- Guided test 1: assist levels ----
for (const l of ASSIST_LEVELS) {
  const v = `0x${h2(l.value)}`;
  $('assistRows').insertAdjacentHTML('beforeend', `<button data-assist="${v}">${l.label} <code>${v}</code></button><input type="text" data-note="assist.${v}" placeholder="Notiz" aria-label="Notiz zur Stufe ${l.label}">`);
  document.querySelector(`#assistRows [data-assist="${v}"]`).onclick = () => {
    setCmd({ assist: l.value, thr: clampThr($('assistThr').value) });
    record('assist', `Stufe ${l.label} ${v}`, { throttle: cmd.thr });
  };
}
const clampThr = (v) => Math.max(0, Math.min(127, Math.round(+v) || 0));

// ---- Guided test 2: heartbeat loss ----
let pauseStart = null, pauseSeconds = 0, pauseTimer = null;
function endPause() {
  clearTimeout(pauseTimer); pauseTimer = null;
  // Resume with throttle 0: a car that stopped during the pause must not start again by surprise.
  setCmd({ thr: 0 });
  if (session.paused) session.resume();
  uiDirty = true;
}
$('hbDrive').onclick = () => { setCmd({ thr: clampThr($('hbThr').value) }); record('hb', 'losgefahren', { throttle: cmd.thr }); };
for (const b of document.querySelectorAll('[data-pause]')) b.onclick = () => {
  const n = +b.dataset.pause;
  if (session.state !== 'connected') return showRec('hb', 'Verbinde erst das Auto.');
  if (cmd.thr <= 0) return showRec('hb', 'Erst losfahren: Das Auto muss rollen.');
  clearTimeout(pauseTimer);              // a pause already running is extended; the drive command stays as it is
  pauseStart = performance.now(); pauseSeconds = n;
  session.pause();
  pauseTimer = setTimeout(endPause, n * 1000);
  record('hb', `Sendepause ${n} s`, { seconds: n });
};
for (const b of document.querySelectorAll('[data-hb]')) b.onclick = () => record('hb', b.dataset.hb, { pauseSeconds, duringPause: session.paused });
$('hbStoppedNow').onclick = () => {
  if (pauseStart === null) return showRec('hb', 'Wähle erst eine Pause.');
  record('hb', 'Auto stand nach', { ms: Math.round(performance.now() - pauseStart), pauseSeconds, duringPause: session.paused });
};

// ---- Guided test 3: byte 7 vs byte 9 ----
const B79 = [['Byte 7: -100', -100, 0], ['Byte 9: -100', 0, -100], ['Byte 7: +100', 100, 0], ['Byte 9: +100', 0, 100]];
let lastB79 = null;
for (const [mode, name] of [['rail', 'Schalter Bahn'], ['free', 'Schalter Frei']]) {
  $('b79Rows').append(Object.assign(document.createElement('span'), { textContent: name }));
  for (const [label, s7, s9] of B79) {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = () => {
      setCmd({ link: false, s7, s9, thr: clampThr($('b79Thr').value), flags: trackMode(mode) });
      lastB79 = `${label}, ${name}`;
      record('b79', lastB79, { s7, s9, mode });
    };
    $('b79Rows').append(b);
  }
}
for (const b of document.querySelectorAll('[data-b79]')) b.onclick = () => record('b79', b.dataset.b79, { preset: lastB79 });
$('b79Reset').onclick = () => setCmd({ s7: 0, s9: 0, thr: 0 });

// ---- Guided test 4 and 5 buttons ----
$('tileMark').onclick = () => record('tile', 'Start/Ziel markiert', lastT ? { tileCode: tileCode(lastT), tileName: tileText(lastT) } : { tileCode: null, tileName: null });
const battMark = (label) => (lastT ? record('battery', label, { raw: lastT.batteryRaw, pct: lastT.batteryPct }) : showRec('battery', 'Noch kein Akkuwert. Verbinde das Auto.'));
$('battFull').onclick = () => battMark('frisch geladen');
$('battEmpty').onclick = () => battMark('steht, Akku leer');

// ---- Notes ----
for (const el of document.querySelectorAll('[data-note]')) {
  el.value = log.data.notes[el.dataset.note] ?? '';
  el.oninput = () => log.note(el.dataset.note, el.value);
}

// ---- Telemetry ----
let lastT = null, prevRaw = null;   // newest decoded notification, and the bytes before it
const tileCode = (t) => `0x${h2(t.tile ?? 0xff)}`;     // 0xff = no tile
const tileText = (t) => t.tileName ?? 'none', shown = (name) => (name === 'none' ? 'kein Teil' : name);      // 'none' is what the saved logs say

session.on('telemetry', (t) => {
  if (!log.ingest(t)) return;
  prevRaw = lastT?.raw ?? null; lastT = t;
  uiDirty = true;
});

// ---- Render (at most every 100 ms) ----
function render() {
  if (!uiDirty) return;
  uiDirty = false;
  if (lastT) {
    bytes($('rawHex'), [...lastT.raw], (v, i) => (!prevRaw || prevRaw[i] !== v ? 'chg' : ''));
    for (const el of document.querySelectorAll('[data-raw]')) el.textContent = lastT.raw[el.dataset.raw] ?? '–';
    const { accel, speed } = lastT, g = (v) => (accel ? `${accel[v] < 0 ? '-' : '+'}${de(Math.abs(accel[v]), 2)} g` : '–');
    $('tileNow').textContent = $('tileNow2').textContent = `${shown(tileText(lastT))}, ${tileCode(lastT)}`;
    $('speed').textContent = speed === undefined ? '–' : `${de(speed / 100, 2)} m/s`; $('ahead').textContent = g('ahead'); $('right').textContent = g('right');
    $('battPct').textContent = `${lastT.batteryPct} %`; $('echo').textContent = sgn(stepFromFrame({ 6: lastT.throttleEcho })); $('counter').textContent = lastT.counter;
  }
  const D = log.data;
  $('rawList').textContent = D.raw.slice().reverse().map((e) => `${clock(e.t)}  ${e.hex}`).join('\n');
  $('tileLog').textContent = D.tileLog.slice(-60).reverse().map((e) => `${clock(e.t)}  ${e.code}  ${shown(e.name)}`).join('\n');
  $('tilesSeen').innerHTML = Object.entries(D.tilesSeen).sort().map(([k, v]) =>
    `<span class="chip seen${isStartFinish(k) ? ' sf' : ''}${lastT && k === tileCode(lastT) ? ' cur' : ''}" data-code="${k}"><code>${k}</code>${shown(v.name)}<small>${v.count}×</small></span>`).join('');
  const s = log.summary(), n = s?.samples;
  $('battSum').textContent = $('battSum2').textContent = s ? `Anfang ${s.first}, jetzt ${s.last} (${s.lastPct} %), kleinster ${s.min}, größter ${s.max}, ${n} ${n === 1 ? 'Messung' : 'Messungen'}` : 'Noch keine Messung.';
  $('battLog').textContent = D.battLog.slice(-60).reverse().map((e) => `${clock(e.t)}  ${e.raw}`).join('\n');
}
setInterval(() => {
  render();
  const [text, kind] = session.state !== 'connected' ? ['Nicht verbunden', ''] : session.paused && pauseStart !== null ? [`Sendet nicht, noch ${de(Math.max(0, pauseSeconds - (performance.now() - pauseStart) / 1000), 1)} s`, 'warn'] : [pauseStart === null ? 'Sendet' : 'Sendet wieder', 'ok'];
  $('hbState').textContent = text; $('hbState').className = `state ${kind}`;
}, 100);
setInterval(log.flush, 1000);

// ---- Link ----
bindCarUi({
  session, els: { connect: $('connect'), status: $('status'), notice: $('notice'), rate: $('rate') },
  onLinkEvent: (e) => { if (e !== 'restored') zero(); },   // user, lost and closed: throttle back to 0
});
// Also on a reconnect: a fresh link starts at throttle 0.
session.on('state', ({ state, name }) => {
  document.body.dataset.link = state; $('status').className = `state ${{ connected: 'ok', reconnecting: 'warn' }[state] ?? ''}`;
  $('connect').classList.toggle('primary', state === 'idle'); $('copy').classList.toggle('primary', state === 'connected');      // what comes next
  if (state !== 'connected') return;
  log.setDevice(name); setCmd({ thr: 0 }); noteUsed(); uiDirty = true;
});

// ---- Report ----
const buildReport = () => log.report({ userAgent: navigator.userAgent, lastFrame: hex(frame()) });
$('copy').onclick = async () => {
  const text = JSON.stringify(buildReport(), null, 2);
  const ta = $('reportText');
  ta.value = text;
  try {
    await navigator.clipboard.writeText(text);
    ta.hidden = true; $('copyState').textContent = `Kopiert, ${text.length.toLocaleString('de')} Zeichen.`;
  } catch {
    ta.hidden = false; ta.focus(); ta.select();
    $('copyState').textContent = 'Die Zwischenablage ist gesperrt. Kopiere den Text unten von Hand.';
  }
};
let clearTimer = null;
$('clear').onclick = () => {
  if (!clearTimer) {
    $('clear').textContent = 'Wirklich alles löschen';
    clearTimer = setTimeout(() => { clearTimer = null; $('clear').textContent = 'Alles löschen'; }, 3000);
    return;
  }
  clearTimeout(clearTimer); clearTimer = null; $('clear').textContent = 'Alles löschen';
  log.clear();
  for (const el of document.querySelectorAll('[data-note]')) el.value = '';
  for (const el of document.querySelectorAll('[data-rec]')) el.textContent = '';
  $('reportText').hidden = true; $('copyState').textContent = 'Alles gelöscht.';
  lastT = prevRaw = null;
  for (const el of document.querySelectorAll('#live td[id], [data-raw], #tileNow2')) el.textContent = '–';
  $('rawHex').textContent = 'Noch keine Daten.';
  uiDirty = true;
};

setCmd({});
if (log.data.raw.length) bytes($('rawHex'), log.data.raw.at(-1).hex.split(' ').map((x) => parseInt(x, 16)), () => '');      // where the last session ended
