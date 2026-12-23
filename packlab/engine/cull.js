// Leaves out what a view cannot show.
/** The six sides of what a matrix shows; a box is out when it lies behind one of them. */
export const planes = M => [0, 1, 2].flatMap(i => [1, -1].map(s => [0, 1, 2, 3].map(c => M[c * 4 + 3] + s * M[c * 4 + i])));
export const inside = (P, lo, hi) => P.every(p => (p[0] > 0 ? hi : lo)[0] * p[0] + (p[1] > 0 ? hi : lo)[1] * p[1] + (p[2] > 0 ? hi : lo)[2] * p[2] + p[3] > -1e-4);
/** Sorts the faces of a large mesh (14 floats a vertex, 6 vertices a face) into cells of the land, so that a view only draws those it can show. Faces in one place stay in their order. */
export function cells(v, size = 32) {
  const F = 84, n = v.length / F; if (n < 600 || n % 1) return { v, cells: null }; const at = new Map(), of = new Int32Array(n), list = [];
  for (let i = 0; i < n; i++) { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let k = 0; k < F; k += 14) for (let a = 0; a < 3; a++) { const x = v[i * F + k + a]; if (x < lo[a]) lo[a] = x; if (x > hi[a]) hi[a] = x; } const key = lo.map((x, a) => Math.floor((x + hi[a]) / 2 / size)).join(); let c = at.get(key); if (c === undefined) { at.set(key, c = list.length); list.push({ lo, hi, n: 0, key: key.split(',').map(Number) }); } const q = list[c]; for (let a = 0; a < 3; a++) { q.lo[a] = Math.min(q.lo[a], lo[a]); q.hi[a] = Math.max(q.hi[a], hi[a]); } q.n++; of[i] = c; }
  const order = list.map((_, i) => i).sort((a, b) => list[a].key[0] - list[b].key[0] || list[a].key[2] - list[b].key[2] || list[a].key[1] - list[b].key[1]); let from = 0; for (const i of order) { list[i].from = from; list[i].at = from; from += list[i].n; }
  const out = new Float32Array(v.length); for (let i = 0; i < n; i++) out.set(v.subarray(i * F, i * F + F), list[of[i]].at++ * F); return { v: out, cells: order.map(i => ({ lo: list[i].lo, hi: list[i].hi, from: list[i].from * 6, n: list[i].n * 6 })) };
}
