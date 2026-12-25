// Keeps the self-driving cars apart. Pure. The cars only follow each other: they do not overtake, because no car reports
// where it is across the road.
// A car: { s (cm on the track), v (cm/s), known (is the place sure), off (it has left the track), gone (picked up) }
const CAR_CM = 10;            // a 1:50 car, a little generous
const GAP_CM = 13, GAP_S = 0.28;      // free road to the car ahead: fixed and per speed
const PULL = 2.2;             // 1/s: how firmly the gap is held
const BRAKE = 110;            // cm/s2 that a following car can surely slow down with
const UNSURE = 36, YELLOW = 42;       // cm/s: another car's place is not known; a car lies beside the track

// How fast may this car go because of the others? cm/s, Infinity = free.
export function speedLimit(me, others, length) {
  let cap = Infinity;
  for (const o of others) {
    if (o.gone) continue;
    if (o.off) cap = Math.min(cap, YELLOW);
    if (!me.known || !o.known) { cap = Math.min(cap, UNSURE); continue; }
    const room = ((o.s - me.s) % length + length) % length - CAR_CM;
    if (room > length / 2) continue;                              // it is behind
    if (room < 5) { cap = 0; continue; }
    const ahead = Math.max(0, o.v), want = GAP_CM + Math.max(0, me.v) * GAP_S;
    cap = Math.min(cap, Math.max(0, ahead + (room - want) * PULL), Math.sqrt(ahead ** 2 + 2 * BRAKE * Math.max(0, room - 6)));
  }
  return cap;
}

// Right behind another car that moves: the lights show it (lights.js).
export function tailing(me, others, length) { return me.known && me.v > 25 && others.some((o) => { if (o.gone || !o.known || o.v < 15) return false; const room = ((o.s - me.s) % length + length) % length - CAR_CM; return room > 0 && room < 24; }); }

// The order on the road: laps, then the way round. cars: [{ key, laps, s, known }]. Returns them with gap (cm behind the first).
export function standings(cars, length) {
  const way = (c) => c.laps * length + (c.known ? c.s : 0), order = [...cars].sort((a, b) => way(b) - way(a));
  return order.map((c) => ({ ...c, gap: order.length ? way(order[0]) - way(c) : 0 }));
}
