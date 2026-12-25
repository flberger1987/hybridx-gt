// Watches a running drive (js/live.js, server with --live).
//   node tools/live.mjs            a summary of the newest drive
//   node tools/live.mjs --laps     one line per lap: time, speeds, sliding, settings
//   node tools/live.mjs --follow   one line per event as it happens, and a short state line now and then
import { readdirSync, readFileSync, statSync, openSync, readSync, closeSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, stepFromFrame, tileName } from '../protocol.js';

const dir = fileURLToPath(new URL('../live', import.meta.url)), bytes = (h) => Uint8Array.from(h.match(/../g) ?? [], (x) => parseInt(x, 16));
const newest = () => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.jsonl')).map((f) => join(dir, f)).sort((a, b) => statSync(a).mtimeMs - statSync(b).mtimeMs).at(-1) ?? null : null);
const n1 = (v) => (v === undefined || v === null ? '–' : (+v).toFixed(1));
const read = ([ms, rx, tx, pose]) => { const f = bytes(tx); return { ms, t: describe(bytes(rx)), gas: stepFromFrame(f), steer: f[7] > 127 ? f[7] - 256 : f[7], pose }; };

function eventLine(e) {
  const at = `${(e.ms / 1000).toFixed(1)} s`, place = e.piece === undefined || e.piece === null ? '' : `, Teil ${e.piece}, ${n1(e.v)} cm/s`;
  if (e.name === 'runde') return `${at} Runde ${e.laps}: ${e.time.toFixed(2)} s, Grip ${Math.round(e.grip.reduce((a, b) => a + b, 0) / e.grip.length * 100)} %`;
  return `${at} ${e.name}${e.why ? ` (${e.why})` : ''}${e.level ? ` ${e.level}` : ''}${e.what ? ` ${e.what}` : ''}${place}${e.message ? `: ${e.message}` : ''}`;
}
function state(rows) {
  const r = rows.map(read), l = r.at(-1), g = r.filter((x) => x.t.accel), max = (f) => Math.max(0, ...g.map(f));
  return `${(l.ms / 1000).toFixed(1)} s ${l.t.tile === null ? 'kein Code' : tileName(l.t.tile)} | Gas ${l.gas} | Tempo ${n1(l.t.speed)} cm/s, max ${n1(Math.max(...r.map((x) => x.t.speed ?? 0)))} | quer max ${max((x) => Math.abs(x.t.accel.right)).toFixed(2)} g, längs max ${max((x) => Math.abs(x.t.accel.ahead)).toFixed(2)} g | Akku ${l.t.batteryRaw}`;
}
const startLine = (s) => `Verbunden${s.demo ? ' (Demo-Auto)' : ''}: Auto ${s.car}, Strecke ${s.track ? `${s.track.length} Teile` : 'keine'}, Fahrhilfe ${s.aids}, Auto-Stufe ${s.pilotLevel}${s.tune ? `, Fernsteuerung ${s.remote ? 'an' : 'aus'}` : ', alte Fassung der Seite'}`;

if (process.argv.includes('--follow')) {
  let file = newest(), pos = file ? statSync(file).size : 0, rest = '', rows = [], said = Date.now(), lastRow = Date.now(), quiet = true;
  console.log(file ? 'Lese mit.' : 'Warte auf die erste Verbindung.');
  setInterval(() => {
    const now = newest(); if (!now) return;
    if (now !== file) { file = now; pos = 0; rest = ''; }
    const size = statSync(file).size;
    if (size > pos) {
      const buf = Buffer.alloc(size - pos), fd = openSync(file, 'r'); readSync(fd, buf, 0, buf.length, pos); closeSync(fd); pos = size;
      const lines = (rest + buf.toString()).split('\n'); rest = lines.pop();
      for (const line of lines) { let o; try { o = JSON.parse(line); } catch { continue; } if (o.type === 'start') console.log(startLine(o)); else if (o.type === 'event') console.log(eventLine(o)); else { rows.push(...o.rows); lastRow = Date.now(); if (quiet) { quiet = false; said = Date.now() - 50_000; } } }
    }
    // A state line once a minute, and one when the data stop.
    if (rows.length && Date.now() - said > 60_000) { console.log(state(rows)); rows = []; said = Date.now(); }
    if (!quiet && Date.now() - lastRow > 5000) { quiet = true; if (rows.length) console.log(state(rows)); rows = []; console.log('Keine Daten mehr.'); }
  }, 400);
} else if (process.argv.includes('--laps')) {
  // Per lap: time, speeds, and where it was pushed sideways most (piece, g), with the settings in use.
  const { buildTrack, bendOf } = await import('../js/track.js'); let track = null, push = 0, lap = null; const out = [];
  const fresh = () => ({ max: 0, min: 1e9, push: 0, at: null, over: 0, n: 0 }); lap = fresh();
  for (const l of readFileSync(newest(), 'utf8').split('\n').filter(Boolean)) { const o = JSON.parse(l);
    if (o.type === 'start' && o.track) track = buildTrack(o.track);
    if (o.type === 'event') { if (o.codes) track = buildTrack(o.codes); if (o.name === 'runde') { out.push({ time: o.time, ...lap, grip: o.grip.reduce((a, b) => a + b, 0) / o.grip.length, pull: o.pull, tune: o.tune }); lap = fresh(); } else if (['auto', 'tuning', 'ende', 'neben der Strecke', 'rutscht', 'schlupf'].includes(o.name)) { out.push({ text: eventLine(o) }); if (o.name === 'auto') lap = fresh(); } }
    if (o.type === 'rows' && track) for (const r of o.rows) { const { t, pose } = read(r); if (!pose || !t.accel) continue; push += (t.accel.right - bendOf(track, pose[0]) * pose[2] ** 2 / 981 - push) * 0.3; lap.n++; lap.max = Math.max(lap.max, t.speed); lap.min = Math.min(lap.min, t.speed || 1e9); if (Math.abs(push) > 0.11) lap.over++; if (Math.abs(push) > lap.push) { lap.push = Math.abs(push); lap.at = pose[0]; } } }
  for (const o of out.slice(-30)) console.log(o.text ?? `Runde ${o.time.toFixed(2)} s | Tempo ${o.min.toFixed(0)} bis ${o.max.toFixed(0)} | Schieben max ${o.push.toFixed(2)} g in Teil ${o.at}, ${(o.over / o.n * 100).toFixed(0)} % über 0,11 | Grip ${(o.grip * 100).toFixed(0)} %, Zug ${(o.pull ?? 1).toFixed(2)}${o.tune ? ` | ${Object.entries(o.tune).map(([k, v]) => `${k} ${v}`).join(' ')}` : ''}`);
} else {
  const file = newest(); if (!file) { console.log('Noch keine Fahrt aufgezeichnet.'); process.exit(); }
  const all = readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean), rows = all.filter((o) => o.type === 'rows').flatMap((o) => o.rows);
  console.log(file); for (const o of all) if (o.type === 'start') console.log(startLine(o)); else if (o.type === 'event') console.log(' ', eventLine(o));
  if (rows.length) { console.log(`${rows.length} Pakete in ${((rows.at(-1)[0] - rows[0][0]) / 1000).toFixed(0)} s, zuletzt vor ${((Date.now() - statSync(file).mtimeMs) / 1000).toFixed(0)} s`); console.log(state(rows)); }
}
