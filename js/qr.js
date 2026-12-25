// A QR code for a short text: byte mode, version 3, error correction L, at most 53 bytes. Pure. Returns rows of 0 / 1.
const N = 29, DATA = 55, EC = 15;

const EXP = [], LOG = []; for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x > 255) x ^= 0x11d; }
const mul = (a, b) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);

// Reed-Solomon check bytes.
function check(data) {
  let gen = [1]; for (let i = 0; i < EC; i++) { const next = new Array(gen.length + 1).fill(0); gen.forEach((g, k) => { next[k] ^= g; next[k + 1] ^= mul(g, EXP[i]); }); gen = next; }
  const rest = [...data, ...new Array(EC).fill(0)]; for (let i = 0; i < data.length; i++) { const f = rest[i]; if (f) gen.forEach((g, k) => { rest[i + k] ^= mul(g, f); }); }
  return rest.slice(data.length);
}
const MASKS = [(r, c) => (r + c) % 2, (r) => r % 2, (r, c) => c % 3, (r, c) => (r + c) % 3, (r, c) => ((r >> 1) + Math.floor(c / 3)) % 2, (r, c) => (r * c) % 2 + (r * c) % 3, (r, c) => ((r * c) % 2 + (r * c) % 3) % 2, (r, c) => ((r + c) % 2 + (r * c) % 3) % 2];

function penalty(m) {
  let p = 0, dark = 0; const lines = [...m, ...m.map((_, c) => m.map((row) => row[c]))];
  for (const l of lines) { let run = 1; for (let i = 1; i <= N; i++) { if (i < N && l[i] === l[i - 1]) run++; else { if (run >= 5) p += run - 2; run = 1; } } const s = l.join(''); for (const q of ['10111010000', '00001011101']) for (let i = s.indexOf(q); i >= 0; i = s.indexOf(q, i + 1)) p += 40; }
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { dark += m[r][c]; if (r && c && m[r][c] === m[r - 1][c] && m[r][c] === m[r][c - 1] && m[r][c] === m[r - 1][c - 1]) p += 3; }
  return p + Math.floor(Math.abs(dark / N / N - 0.5) * 20) * 10;
}

export function qr(text) {
  const bytes = [...new TextEncoder().encode(text)]; if (bytes.length > DATA - 2) throw new Error('too long for this QR code');
  const bits = [0, 1, 0, 0]; const put = (v, n) => { for (let i = n - 1; i >= 0; i--) bits.push((v >> i) & 1); };
  put(bytes.length, 8); bytes.forEach((b) => put(b, 8)); for (let i = 0; i < 4 && bits.length < DATA * 8; i++) bits.push(0); while (bits.length % 8) bits.push(0);
  const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2)); for (let pad = 0xec; data.length < DATA; pad ^= 0xec ^ 0x11) data.push(pad);
  const stream = [...data, ...check(data)].flatMap((b) => Array.from({ length: 8 }, (_, i) => (b >> (7 - i)) & 1));

  const m = Array.from({ length: N }, () => new Array(N).fill(null)), set = (r, c, v) => { if (r >= 0 && c >= 0 && r < N && c < N) m[r][c] = v; };
  for (const [r0, c0] of [[0, 0], [0, N - 7], [N - 7, 0]]) for (let r = -1; r < 8; r++) for (let c = -1; c < 8; c++) { const d = Math.max(Math.abs(r - 3), Math.abs(c - 3)); set(r0 + r, c0 + c, d === 2 || d > 3 ? 0 : 1); }
  for (let r = -2; r < 3; r++) for (let c = -2; c < 3; c++) set(22 + r, 22 + c, Math.max(Math.abs(r), Math.abs(c)) === 1 ? 0 : 1);
  for (let i = 8; i < N - 8; i++) m[6][i] = m[i][6] = (i + 1) % 2;
  const form = [...Array(9).keys()].filter((i) => i !== 6).flatMap((i) => [[8, i], [i, 8]]).concat(Array.from({ length: 8 }, (_, i) => [8, N - 1 - i]), Array.from({ length: 8 }, (_, i) => [N - 1 - i, 8]));
  for (const [r, c] of form) m[r][c] = 0;
  const fixed = m.map((row) => row.map((v) => v !== null)); let k = 0;
  for (let c = N - 1, up = true; c > 0; c -= 2, up = !up) { if (c === 6) c--; for (let i = 0; i < N; i++) { const r = up ? N - 1 - i : i; for (const x of [c, c - 1]) if (!fixed[r][x]) m[r][x] = stream[k++] ?? 0; } }

  let best = null, least = Infinity;
  MASKS.forEach((mask, id) => {
    const t = m.map((row, r) => row.map((v, c) => (fixed[r][c] ? v : v ^ (mask(r, c) === 0 ? 1 : 0))));
    // Format: level L = 01, mask, BCH.
    const five = (1 << 3) | id; let rem = five << 10; for (let i = 14; i >= 10; i--) if (rem & (1 << i)) rem ^= 0x537 << (i - 10); const f = ((five << 10) | rem) ^ 0x5412, bit = (i) => (f >> i) & 1;
    for (let i = 0; i < 6; i++) t[i][8] = bit(i); t[7][8] = bit(6); t[8][8] = bit(7); t[8][7] = bit(8); for (let i = 9; i < 15; i++) t[8][14 - i] = bit(i);
    for (let i = 0; i < 8; i++) t[8][N - 1 - i] = bit(i); for (let i = 8; i < 15; i++) t[N - 15 + i][8] = bit(i); t[N - 8][8] = 1;
    const p = penalty(t); if (p < least) { least = p; best = t; }
  });
  return best;
}
