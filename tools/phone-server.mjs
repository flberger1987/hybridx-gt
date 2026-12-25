// Lets phones in the same Wi-Fi drive a car. The app on this computer keeps the Bluetooth links; this only passes on what
// the thumbs do (to the app) and what the car does (to the phone).
// Off until the app asks for it. Then a second port is open in the local network. It serves the phone page and nothing
// else, and takes only phones that know the code from the app's screen. It closes when the app closes.
import { createServer } from 'node:http';
import { randomInt } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { accept } from './ws.mjs';

const FILES = { '/': ['phone.html', 'text/html; charset=utf-8'], '/js/phone.js': ['js/phone.js', 'text/javascript; charset=utf-8'], '/js/i18n.js': ['js/i18n.js', 'text/javascript; charset=utf-8'],
  ...Object.fromEntries(['en', 'es', 'fr', 'it', 'nl', 'pl', 'pt'].map((l) => [`/js/lang/${l}.js`, [`js/lang/${l}.js`, 'text/javascript; charset=utf-8']])), '/css/phone.css': ['css/phone.css', 'text/css; charset=utf-8'],
  '/css/theme.css': ['css/theme.css', 'text/css; charset=utf-8'], '/assets/font/SairaCondensed-SemiBold.woff2': ['assets/font/SairaCondensed-SemiBold.woff2', 'font/woff2'], '/assets/font/SairaCondensed-ExtraBold.woff2': ['assets/font/SairaCondensed-ExtraBold.woff2', 'font/woff2'] };
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', MAX_PHONES = 5, MAX_WRONG = 20, JOIN_MS = 5000;
const newCode = () => Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
const num = (v) => (Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0);

// This computer's addresses in the local network, the likely one first.
export function addresses(nets = networkInterfaces()) {
  return Object.entries(nets).flatMap(([name, list]) => (list ?? []).filter((a) => a.family === 'IPv4' && !a.internal && /^(192\.168|10|172\.(1[6-9]|2\d|3[01]))\./.test(a.address)).map((a) => ({ name, address: a.address })))
    .sort((a, b) => /^(en|eth|wl)/.test(b.name) - /^(en|eth|wl)/.test(a.name) || a.name.localeCompare(b.name)).map((a) => a.address);
}

// root: the project folder. port: for the phones. bind: tests use this computer only.
export function createPhoneServer({ root, port, bind = '0.0.0.0', log = () => {} }) {
  let host = null, server = null, code = '', wrong = 0, next = 1; const phones = new Map();

  async function page(req, res) {
    const hit = req.method === 'GET' && FILES[req.url.split('?')[0]]; if (!hit) return res.writeHead(404).end();
    try { res.writeHead(200, { 'content-type': hit[1], 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY' }).end(await readFile(join(root, hit[0]))); } catch { res.writeHead(404).end(); }
  }
  function knock(req, socket, head) {
    const from = req.headers.origin;
    if (req.url !== '/pad' || !host || !from || new URL(from).host !== req.headers.host) return socket.destroy();
    const ws = accept(req, socket, head); if (!ws) return;
    let id = null; const late = setTimeout(() => ws.close(), JOIN_MS);
    ws.onMessage = (m) => {
      if (id === null) {
        if (m.type !== 'join') return ws.close();
        if (String(m.code).toUpperCase() !== code) { ws.send({ type: 'no', why: 'code' }); ws.close(); if (++wrong >= MAX_WRONG) { host?.send({ type: 'closed', why: 'wrong' }); shut(); } return; }
        if (phones.size >= MAX_PHONES) { ws.send({ type: 'no', why: 'full' }); return ws.close(); }
        clearTimeout(late); id = next++; phones.set(id, ws); host.send({ type: 'join', id, ...(/^\w{1,24}$/.test(m.key ?? '') ? { key: m.key } : {}) }); return;
      }
      // Numbers and the key of a car only: a phone cannot send anything else to the app.
      if (m.type === 'pad') host?.send({ type: 'pad', id, g: num(m.g), s: num(m.s), t: Number.isFinite(m.t) ? m.t : 0 });
      else if (m.type === 'auto' || m.type === 'stop' || m.type === 'finish' || m.type === 'handover') host?.send({ type: m.type, id });
      else if (m.type === 'take' && /^\w{1,24}$/.test(m.key)) host?.send({ type: 'take', id, key: m.key });
      else if (m.type === 'mark' && /^\w{1,24}$/.test(m.key)) host?.send({ type: 'mark', id, key: m.key, on: m.on === true });
      else if (m.type === 'race' && ['start', 'finish', 'stop', 'grand'].includes(m.go)) host?.send({ type: 'race', id, go: m.go });
    };
    ws.onClose = () => { clearTimeout(late); if (id !== null && phones.delete(id)) host?.send({ type: 'leave', id }); };
  }
  function shut() { for (const p of [...phones.values()]) p.close(); phones.clear(); server?.close(); server?.closeAllConnections?.(); server = null; }

  // The app connects from this computer: opens the door for the phones.
  function connect(req, socket, head) {
    const name = (req.headers.host ?? '').replace(/:\d+$/, ''), from = req.headers.origin;
    if (!['localhost', '127.0.0.1', '[::1]'].includes(name) || !from || new URL(from).host !== req.headers.host) return socket.destroy();
    const ws = accept(req, socket, head); if (!ws) return;
    host?.close(); shut(); host = ws; code = newCode(); wrong = 0;
    ws.onMessage = (m) => { if (m.type === 'car') phones.get(m.id)?.send({ type: 'car', ...m.car }); };
    ws.onClose = () => { if (host === ws) { host = null; shut(); log('phones: closed'); } };
    const s = createServer(page); server = s; s.on('upgrade', knock);
    s.on('error', (e) => { ws.send({ type: 'closed', why: e.code === 'EADDRINUSE' ? 'port' : 'error' }); ws.close(); });
    s.listen(port, bind, () => { ws.send({ type: 'open', code, port: s.address().port, addresses: addresses() }); log(`phones: open on port ${s.address().port}`); });
  }
  return { connect, get phones() { return phones.size; } };
}
