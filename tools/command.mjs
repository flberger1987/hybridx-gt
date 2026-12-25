// Sends one command to the running app and waits for its answer (js/live.js, server with --live).
//   node tools/command.mjs tune grip=1.1 lead=0.2 learn=0     node tools/command.mjs start [calm|fast|limit] [all]
//   node tools/command.mjs finish | stop                               node tools/command.mjs forget | braketest | linetest
import { mkdirSync, writeFileSync, renameSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('../live', import.meta.url)), [what, ...rest] = process.argv.slice(2), id = Date.now();
const body = what === 'tune' ? { tune: Object.fromEntries(rest.map((r) => r.split('=')).map(([k, v]) => [k, +v])) } : what === 'start' ? { auto: 'start', level: rest.find((r) => r !== 'all'), all: rest.includes('all') } : what === 'stop' || what === 'finish' ? { auto: what } : what === 'forget' ? { forget: true } : what === 'braketest' ? { brakeTest: true } : what === 'linetest' ? { lineTest: true } : null;
if (!body) { console.log('tune key=value … | start [level] [all] | finish | stop | forget | braketest | linetest'); process.exit(1); }
mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, 'command.tmp'), JSON.stringify({ id, at: Date.now(), ...body })); renameSync(join(dir, 'command.tmp'), join(dir, 'command.json'));
for (let i = 0; i < 20; i++) {
  await new Promise((r) => setTimeout(r, 200));
  const file = readdirSync(dir).filter((f) => f.endsWith('.jsonl')).map((f) => join(dir, f)).sort((a, b) => statSync(a).mtimeMs - statSync(b).mtimeMs).at(-1);
  const hit = file && readFileSync(file, 'utf8').split('\n').slice(-60).find((l) => l.includes(`"id":${id}`)); if (hit) { console.log(JSON.parse(hit).message); process.exit(); }
}
console.log('Keine Antwort: Seite nicht offen, alte Fassung oder kein Server mit --live.'); process.exit(2);
