// All texts of the app that need a translation, in German as they stand in the code. For js/lang/*.js and i18n.test.mjs.
//   node tools/texts.mjs            lists them
//   node tools/texts.mjs en         only those that js/lang/en.js does not have, ready to paste
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { ASSIST_LEVELS, TILE_NAMES } from '../protocol.js';

const root = fileURLToPath(new URL('../', import.meta.url));
export async function texts() {
  const all = new Set([...ASSIST_LEVELS.map((a) => a.label), ...Object.values(TILE_NAMES)]), read = (f) => readFile(root + f, 'utf8'), un = (s) => s.replace(/\\(.)/g, '$1');
  for (const f of [...await readdir(root + 'js'), ...(await readdir(root + 'js/cockpit')).map((n) => `cockpit/${n}`)]) {
    if (!f.endsWith('.js')) continue; const code = await read(`js/${f}`);
    for (const m of code.matchAll(/(?<![\w.$])tr\('((?:[^'\\]|\\.)*)'/g)) all.add(un(m[1]));
    // Words that go to the phone in German and are looked up there.
    for (const line of code.split('\n')) if (/translated there/.test(line)) for (const m of line.matchAll(/'((?:[^'\\]|\\.)*)'/g)) if (/[a-zäöü]{3}/.test(m[1]) && !/^(lifted|stale|connected|code|silence)$/.test(m[1])) all.add(un(m[1]));
  }
  for (const f of ['index.html', 'phone.html']) {
    const page = (await read(f)).replace(/<!--[\s\S]*?-->|<(script|style)[\s\S]*?<\/\1>/g, ''), plain = (s) => s.replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
    for (const m of page.matchAll(/>([^<>]+)</g)) if (/[A-Za-zÄÖÜäöü]{2}/.test(m[1])) all.add(plain(m[1]));
    for (const m of page.matchAll(/(?:title|aria-label|placeholder)="([^"]+)"/g)) all.add(plain(m[1]));
  }
  for (const same of ['HybridX', 'HybridX GT', 'Hybrid', 'GT', 'km/h', 'mph', 'D', 'N', 'R', 'X']) all.delete(same);
  return [...all].sort((a, b) => a.localeCompare(b, 'de'));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const lang = process.argv[2], have = lang ? (await import(`../js/lang/${lang}.js`).catch(() => ({ default: {} }))).default : {}, q = (s) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  for (const s of await texts()) if (!(s in have)) console.log(lang ? `  ${q(s)}: '',` : s);
}
