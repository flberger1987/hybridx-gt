// Pictures of all cars for the gallery (js/gallery.js), taken from the 3D models of the app. Run after a change of a model or
// a livery, on a computer with a graphics card:   node tools/cars/gallery.mjs
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { CARS } from '../../js/garage.js';

const root = fileURLToPath(new URL('../../', import.meta.url)), out = join(root, 'assets/car/small'), W = 360, H = 190;
const TYPES = { '.js': 'text/javascript', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const page = `<!doctype html><link rel="stylesheet" href="/css/theme.css"><canvas id="c" style="display:block;width:${W}px;height:${H}px"></canvas>`;
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://x').pathname; if (path === '/') return res.writeHead(200, { 'content-type': 'text/html' }).end(page);
  try { const data = await readFile(join(root, path)); res.writeHead(200, { 'content-type': path.endsWith('.css') ? 'text/css' : TYPES[extname(path)] ?? 'application/octet-stream' }).end(data); } catch { res.writeHead(404).end(); }
}).listen(0, '127.0.0.1');
await new Promise((done) => server.once('listening', done));
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const p = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 }); await p.goto(`http://127.0.0.1:${server.address().port}/`); await mkdir(out, { recursive: true });
  await p.evaluate(async (id) => { const { createShowroom } = await import('/js/showroom.js'); window.room = await createShowroom(document.getElementById('c'), { carId: id }); }, CARS[0].id);
  let sum = 0;
  for (const car of CARS) {
    const url = await p.evaluate(async ([id, w, h]) => {
      await window.room.setCar(id); const small = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = small.getContext('2d'); g.imageSmoothingQuality = 'high';
      window.room.view(-0.72, 0.24, 0.8, [0.05, 0.42, 0]); g.drawImage(document.getElementById('c'), 0, 0, w, h); return small.toDataURL('image/webp', 0.84);
    }, [car.id, W, H]);
    const data = Buffer.from(url.split(',')[1], 'base64'); sum += data.length; await writeFile(join(out, `${car.id}.webp`), data);
  }
  console.log(`${CARS.length} pictures, ${Math.round(sum / 1024)} KB`);
} finally { await browser.close(); server.close(); }
