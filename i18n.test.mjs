// Run: node i18n.test.mjs
// Every text of the app has a translation in every language, with the same values in it.
import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import { LANGS, tr, lang, number } from './js/i18n.js';
import { texts } from './tools/texts.mjs';

assert.equal(lang, 'de', 'without a page the texts stay as they are'); assert.equal(tr('{0} von {1} bereit', 2, 3), '2 von 3 bereit'); assert.equal(tr('Fahren'), 'Fahren'); assert.equal(number(1.5, 2), '1,50');
const all = await texts(), values = (s) => [...s.matchAll(/\{\d\}/g)].map((m) => m[0]).sort().join(); assert.ok(all.length > 500, `${all.length} texts`);
assert.deepEqual((await readdir(new URL('./js/lang/', import.meta.url))).filter((f) => f.endsWith('.js')).map((f) => f.slice(0, 2)).sort(), Object.keys(LANGS).filter((l) => l !== 'de').sort());
for (const l of Object.keys(LANGS)) {
  if (l === 'de') continue; const words = (await import(`./js/lang/${l}.js`)).default;
  assert.deepEqual(all.filter((s) => !words[s]?.trim()), [], `${l}: missing, see node tools/texts.mjs ${l}`); assert.deepEqual(Object.keys(words).filter((s) => !all.includes(s)), [], `${l}: no longer used`);
  for (const s of all) { assert.equal(values(words[s]), values(s), `${l}: ${s}`); assert.equal(/^\s/.test(words[s]) + /\s$/.test(words[s]) * 2, /^\s/.test(s) + /\s$/.test(s) * 2, `${l}, spaces at the ends: ${s}`); }
}
console.log(`i18n tests passed: ${all.length} texts in ${Object.keys(LANGS).length} languages`);
