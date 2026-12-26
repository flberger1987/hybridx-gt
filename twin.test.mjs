// Run: node twin.test.mjs
import assert from 'node:assert/strict';
import { run, trial } from './tools/twin.mjs';

// ---- the twin drives like our car did on 26.12.2026: 10.14 to 10.35 s, no lap off the track ----
{ const [, now] = trial(); assert.equal(now.off, 0); assert.ok(now.lap > 10 && now.lap < 10.4, `${now.lap}`);
  // Slower in the curves: more room at the edge.
  const [, slow] = trial({ grip: 1.05 }); assert.ok(slow.lap > now.lap && slow.widest < now.widest, `${slow.lap} ${slow.widest} ${now.widest}`); }
// Too quick for the tyres: it leaves the track here too.
assert.notEqual(run({ tune: { grip: 1.6 }, side: 0.19, change: 0.165 }).off, null);
console.log('twin tests passed');
