// Run: node garage.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CARS, MODELS, DEFAULT_CAR, carById, carTitle, identify } from './js/garage.js';
import { KINDS } from './js/livery.js';
import { BODIES } from './js/bodies.js';

assert.equal(new Set(CARS.map((c) => c.id)).size, CARS.length);
for (const c of CARS) { assert.ok(MODELS[c.model], c.id); assert.match(c.look.base, /^#[0-9a-f]{6}$/); for (const [kind, colour] of c.look.art) { assert.ok(KINDS.includes(kind), kind); assert.match(colour, /^#[0-9a-f]{6}$/); } assert.ok(c.look.art.length < 16, c.id); }
// Every model has a body file with everything the 3D view asks for.
for (const m of Object.keys(MODELS)) { const b = readFileSync(BODIES[m].file), g = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12))), names = g.meshes.map((q) => q.name), { wheels, eye } = g.asset.extras; for (const k of ['paint', 'chassis', 'glass', 'cabin']) assert.ok(names.includes(k) && names.includes(`${k}-far`), `${m} ${k}`); assert.ok(wheels[0].z > 0.8 && wheels[1].z < -0.8 && eye[0] > 0.7 && /CC BY 4.0/.test(g.asset.copyright), m); assert.ok(b.length < 6e6, `${m} ${b.length}`); }
assert.equal(carById('nope').id, DEFAULT_CAR);
assert.equal(carTitle(carById('50051009')), 'Porsche 911 GT3 R „Lionspeed GP Nr. 24“'); assert.equal(carTitle(carById('50051021')), 'Ford Mustang GT3 „No. 51“');

// A remembered device wins, then the article number, then a hint in the name; otherwise the driver is asked.
assert.deepEqual(identify({ id: 'a', name: 'HYBRID-BMW' }, { a: '50051034' }), { car: carById('50051034'), sure: true });
assert.equal(identify({ id: 'b', name: 'HYBRID 50051020' }, { a: '50051034' }).car.id, '50051020');
for (const [name, model] of [['HYBRID-Porsche', 'porsche'], ['HYBRID M4', 'bmw'], ['HYBRID_FORD', 'mustang'], ['HYBRID-296', 'ferrari']]) { const r = identify({ id: 'c', name }); assert.equal(r.car.model, model); assert.equal(r.sure, false); }
assert.deepEqual(identify({ id: 'd', name: 'HYBRID-1234' }), { car: null, sure: false });
assert.equal(identify({ id: 'e', name: undefined }, { e: 'gone' }).car, null);

// What the device information says counts like the name; the driver's own choice comes first.
assert.deepEqual([identify({ id: 'x', name: 'HYBRID-1', info: { model_number_string: '50051025' } })].map((r) => [r.car.id, r.sure]), [['50051025', true]]); assert.equal(identify({ id: 'x', name: 'HYBRID-1', info: { model_number_string: '50051025' } }, { x: '50051004' }).car.id, '50051004'); assert.equal(identify({ id: 'x', name: 'HYBRID-1', info: {} }).car, null);
console.log('garage tests passed');
