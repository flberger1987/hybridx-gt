// How much of the sky every point sees past the big parts (blocks): the cabin is looked at from many sides, each time as a
// small depth picture. Written to the first value of surf.
export function shadeAll(parts, blocks, light, floor, dirs = 36, res = 160) {
  const T = Float32Array.from(blocks), nT = T.length / 3, depth = new Float32Array(res * res), sums = parts.map((o) => new Float32Array(o.count)), P = parts.map((o) => o.p), Nn = parts.map((o) => o.n);
  const px = new Float32Array(nT), py = new Float32Array(nT), pz = new Float32Array(nT); let total = 0;
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < T.length; i++) { const k = i % 3; if (T[i] < lo[k]) lo[k] = T[i]; if (T[i] > hi[k]) hi[k] = T[i]; }
  const mid = lo.map((v, k) => (v + hi[k]) / 2), half = Math.hypot(...hi.map((v, k) => v - lo[k])) / 2 + 0.02, scale = res / (2 * half), lift = 1.6 / scale;
  for (let s = 0; s < dirs && nT; s++) {
    const y = 1 - (2 * (s + 0.5)) / dirs, r = Math.sqrt(1 - y * y), a = s * 2.399963, D = [Math.cos(a) * r, y, Math.sin(a) * r], w = 0.45 + 0.55 * Math.max(0, Math.min(1, (y + 0.15) / 0.4));
    const U = Math.abs(D[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], A = [U[1] * D[2] - U[2] * D[1], U[2] * D[0] - U[0] * D[2], U[0] * D[1] - U[1] * D[0]], l = Math.hypot(...A); A.forEach((v, i) => (A[i] = v / l)); const B = [D[1] * A[2] - D[2] * A[1], D[2] * A[0] - D[0] * A[2], D[0] * A[1] - D[1] * A[0]];
    const row = (V, off) => [V[0] * scale, V[1] * scale, V[2] * scale, off - (V[0] * mid[0] + V[1] * mid[1] + V[2] * mid[2]) * scale], ax = row(A, res / 2), bx = row(B, res / 2);
    for (let i = 0, k = 0; i < nT; i++, k += 3) { const X = T[k], Y = T[k + 1], Z = T[k + 2]; px[i] = X * ax[0] + Y * ax[1] + Z * ax[2] + ax[3]; py[i] = X * bx[0] + Y * bx[1] + Z * bx[2] + bx[3]; pz[i] = X * D[0] + Y * D[1] + Z * D[2]; }
    depth.fill(-1e9);
    for (let i = 0; i < nT; i += 3) {
      const x0 = px[i], y0 = py[i], x1 = px[i + 1], y1 = py[i + 1], x2 = px[i + 2], y2 = py[i + 2], area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (Math.abs(area) < 1e-6) continue;
      const xa = Math.max(0, Math.ceil(Math.min(x0, x1, x2) - 0.5)), xb = Math.min(res - 1, Math.floor(Math.max(x0, x1, x2) - 0.5)), ya = Math.max(0, Math.ceil(Math.min(y0, y1, y2) - 0.5)), yb = Math.min(res - 1, Math.floor(Math.max(y0, y1, y2) - 0.5));
      const k1 = 1 / area, z0 = pz[i], dz1 = pz[i + 1] - z0, dz2 = pz[i + 2] - z0, dbx = (y2 - y0) * k1, dcx = -(y1 - y0) * k1;
      for (let yy = ya; yy <= yb; yy++) {
        const Y = yy + 0.5 - y0; let b = ((xa + 0.5 - x0) * (y2 - y0) - (x2 - x0) * Y) * k1, c = ((x1 - x0) * Y - (xa + 0.5 - x0) * (y1 - y0)) * k1;
        for (let o = yy * res + xa, e = yy * res + xb; o <= e; o++, b += dbx, c += dcx) if (b >= 0 && c >= 0 && b + c <= 1) { const z = z0 + b * dz1 + c * dz2; if (z > depth[o]) depth[o] = z; }
      }
    }
    for (let q = 0; q < parts.length; q++) {
      const p = P[q], n = Nn[q], sum = sums[q];
      for (let i = 0, k = 0; i < sum.length; i++, k += 3) {
        const c = n[k] * D[0] + n[k + 1] * D[1] + n[k + 2] * D[2]; if (c <= 0) continue;
        const X = p[k] + n[k] * lift, Y = p[k + 1] + n[k + 1] * lift, Z = p[k + 2] + n[k + 2] * lift, z = X * D[0] + Y * D[1] + Z * D[2] + lift * 0.6;
        const fx = X * ax[0] + Y * ax[1] + Z * ax[2] + ax[3] - 0.5, fy = X * bx[0] + Y * bx[1] + Z * bx[2] + bx[3] - 0.5, ix = Math.floor(fx), iy = Math.floor(fy); let see = 1;
        if (ix >= 0 && iy >= 0 && ix < res - 1 && iy < res - 1) { const u = fx - ix, t = fy - iy, o = iy * res + ix; see = (depth[o] < z ? (1 - u) * (1 - t) : 0) + (depth[o + 1] < z ? u * (1 - t) : 0) + (depth[o + res] < z ? (1 - u) * t : 0) + (depth[o + res + 1] < z ? u * t : 0); }
        sum[i] += c * w * see;
      }
    }
    total += 0.25 * w;                                             // mean of the cosine over the sphere
  }
  parts.forEach((o, q) => { for (let i = 0; i < o.count; i++) { const k = total ? sums[q][i] / total : 1; o.surf[i * 4] = Math.round(255 * Math.min(1, (o.lift[i] + floor + (1 - floor) * k) * light * o.shade[i])); } });
}
