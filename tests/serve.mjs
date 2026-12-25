// Tiny zero-dependency static file server, for the app and the e2e tests. It listens on this computer only.
// Usage: node tests/serve.mjs [port] [--live]   (serves the project root)
// --live: also takes the telemetry of a running drive (js/live.js) and writes it to live/<time>.jsonl, and gives the page
// the command in live/command.json (tools/command.mjs). Commands can only be written as a file on this computer.
// Phones: when the app asks for it, tools/phone-server.mjs opens the next port in the local network.
import { createServer } from 'node:http';
import { appendFile, mkdir, readdir, readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPhoneServer } from '../tools/phone-server.mjs';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const port = Number(process.argv.slice(2).find((a) => /^\d+$/.test(a)) || process.env.PORT || 4173);
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json',
};

const live = process.argv.includes('--live'), MAX_POST = 2e6;
let liveFile = null;
async function takeLive(req, res) {
  if (!live) return res.writeHead(404).end();
  if (req.method === 'GET') return res.writeHead(200).end('live');
  // Only our own page may write.
  if (req.method !== 'POST' || (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host)) return res.writeHead(403).end();
  let body = ''; for await (const part of req) { body += part; if (body.length > MAX_POST) return res.writeHead(413).end(); }
  // The server was restarted during a drive: go on in the file of that drive.
  if (!liveFile && !body.startsWith('{"type":"start"')) { const old = (await readdir(join(root, 'live')).catch(() => [])).filter((f) => f.endsWith('.jsonl')).sort().at(-1); if (old) liveFile = join(root, 'live', old); }
  if (!liveFile || body.startsWith('{"type":"start"')) { await mkdir(join(root, 'live'), { recursive: true }); liveFile = join(root, 'live', `${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.jsonl`); }
  await appendFile(liveFile, body); res.writeHead(204).end();
}

const phones = createPhoneServer({ root, port: Number(process.env.PHONE_PORT) || port + 1, bind: process.env.PHONE_BIND, log: console.log });

createServer(async (req, res) => {
  if (req.url === '/live/command') {
    // Read first: there is no file until the first command was sent.
    const command = live && await readFile(join(root, 'live', 'command.json')).catch(() => null);
    command ? res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(command) : res.writeHead(live ? 204 : 404).end();
    return;
  }
  if (req.url === '/live') { try { await takeLive(req, res); } catch { res.writeHead(500).end(); } return; }
  try {
    let path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (path.endsWith('/')) path += 'index.html';
    const file = join(root, path);
    if (!file.startsWith(root) || path.startsWith('/live/')) { res.writeHead(403).end('forbidden'); return; }
    if (!(await stat(file)).isFile()) throw new Error('not a file');
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(await readFile(file));
  } catch {
    res.writeHead(404).end('not found');
  }
}).on('upgrade', (req, socket, head) => { try { req.url === '/pad/host' ? phones.connect(req, socket, head) : socket.destroy(); } catch { socket.destroy(); } }).listen(port, '127.0.0.1', () => console.log(`serving ${root} on http://localhost:${port}`));
