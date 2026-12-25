// The language of the app. The texts stand in the code in German; tr() looks them up in js/lang/<language>.js. {0}, {1}: values.
// A text without a translation stays German. tools/texts.mjs lists all texts and finds missing ones (i18n.test.mjs).
// Every module that imports tr waits until the words are there, so tr() works in constants too.
export const LANGS = { de: 'Deutsch', en: 'English', es: 'Español', fr: 'Français', it: 'Italiano', nl: 'Nederlands', pl: 'Polski', pt: 'Português' };

const page = globalThis.document;
function wanted() {
  if (!page) return 'de';                                                                    // tests in Node
  let own = null; try { own = JSON.parse(localStorage.getItem('hybridx.settings') ?? '{}')?.lang; } catch { /* storage is blocked */ }
  return [own, ...(navigator.languages ?? [navigator.language])].map((l) => String(l ?? '').slice(0, 2).toLowerCase()).find((l) => LANGS[l]) ?? 'en';
}
export const lang = wanted();
let words = {};
if (lang !== 'de') { try { words = (await import(`./lang/${lang}.js`)).default; } catch { /* then German */ } }

export const tr = (text, ...values) => (words[text] ?? text).replace(/\{(\d)\}/g, (_, i) => values[i] ?? '');
export const number = (v, least, most = least) => v.toLocaleString(lang, { minimumFractionDigits: least, maximumFractionDigits: most });

// The texts of the page itself.
if (page) {
  page.documentElement.lang = lang;
  if (lang !== 'de') {
    const walk = page.createTreeWalker(page.documentElement, NodeFilter.SHOW_TEXT), nodes = []; while (walk.nextNode()) nodes.push(walk.currentNode);
    for (const n of nodes) { const key = n.data.replace(/\s+/g, ' ').trim(); if (words[key]) n.data = n.data.replace(/\S[\s\S]*\S|\S/, () => words[key]); }
    for (const e of page.querySelectorAll('[title], [aria-label], [placeholder]')) for (const a of ['title', 'aria-label', 'placeholder']) { const key = e.getAttribute(a); if (words[key]) e.setAttribute(a, words[key]); }
  }
}
