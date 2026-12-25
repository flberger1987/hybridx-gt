// Pictures in and out: the browser of the tests (Playwright) reads PNG and JPEG and writes WebP, so no extra tool is needed.
import { chromium } from '@playwright/test';
let page = null, browser = null;
async function open() { if (page) return page; browser = await chromium.launch(); page = await browser.newPage(); await page.goto('about:blank'); return page; }
export const close = async () => { await browser?.close(); page = browser = null; };
// { w, h, data: RGBA } of a file's bytes, scaled to at most size.
export async function read(bytes, mime, size = 4096) {
  const p = await open(), r = await p.evaluate(async ([b64, mime, size]) => {
    const blob = await (await fetch(`data:${mime};base64,${b64}`)).blob(), raw = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), w = Math.min(size, raw.width), h = Math.round(raw.height * w / raw.width);
    const c = new OffscreenCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(raw, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data; let s = ''; for (let i = 0; i < d.length; i += 32768) s += String.fromCharCode(...d.subarray(i, i + 32768)); return { w, h, s: btoa(s) };
  }, [Buffer.from(bytes).toString('base64'), mime, size]);
  return { w: r.w, h: r.h, data: new Uint8ClampedArray(Buffer.from(r.s, 'base64')) };
}
// WebP bytes. size: new width; q 1 = without loss.
export async function write({ w, h, data }, q = 0.85, size = w) {
  const p = await open(), s = await p.evaluate(async ([b64, w, h, q, W]) => {
    const raw = atob(b64), d = new Uint8ClampedArray(raw.length); for (let i = 0; i < d.length; i++) d[i] = raw.charCodeAt(i); const H = Math.round(h * W / w), a = new OffscreenCanvas(w, h); a.getContext('2d').putImageData(new ImageData(d, w, h), 0, 0); let c = a;
    for (let k = w; k > W;) { k = Math.max(W, k / 2); const n = new OffscreenCanvas(k, Math.round(h * k / w)), g = n.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, n.width, n.height); c = n; } void H;
    const b = new Uint8Array(await (await c.convertToBlob({ type: 'image/webp', quality: q })).arrayBuffer()); let o = ''; for (let i = 0; i < b.length; i += 32768) o += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(o);
  }, [Buffer.from(data.buffer, data.byteOffset, data.byteLength).toString('base64'), w, h, q, size]);
  return Buffer.from(s, 'base64');
}
// Fills a box [u0, u1, v0, v1] with a colour, where the test says so.
export function fill({ w, h, data }, [u0, u1, v0, v1], colour, test = () => true) { for (let y = Math.floor(v0 * h); y < v1 * h; y++) for (let x = Math.floor(u0 * w); x < u1 * w; x++) { const i = (y * w + x) * 4; if (test(data[i], data[i + 1], data[i + 2], data[i + 3])) for (let c = 0; c < colour.length; c++) data[i + c] = colour[c]; } }
