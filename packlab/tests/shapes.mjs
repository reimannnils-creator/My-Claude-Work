// stdin: {jobs, measured}. Casts the same rays at PackLab's shapes and compares the hit depths with the server's.
import { shape, settle } from '../engine/shapes.js';
const { jobs, measured } = JSON.parse(await new Promise(r => { let s = ''; process.stdin.on('data', d => s += d).on('end', () => r(s)); }));
const SIDES = { down: [1, -1], up: [1, 1], north: [2, -1], south: [2, 1], west: [0, -1], east: [0, 1] }, N = 16, CUBE = 1.6; // tolerance in pixels
const expand = s => s.split(' ').flatMap(t => { const [a, n] = t.split('*'); return Array(+(n || 1)).fill(a === '-1' ? null : a / 1000); });
function hit(o, axis, sign, quads) { // first surface along the axis, coming from outside
  let best = null; const [u, v] = [0, 1, 2].filter(a => a !== axis);
  for (const { p } of quads) for (const [a, b, c] of [[p[0], p[1], p[2]], [p[0], p[2], p[3]]]) {
    const d = (b[v] - c[v]) * (a[u] - c[u]) + (c[u] - b[u]) * (a[v] - c[v]); if (Math.abs(d) < 1e-9) continue;
    const l = ((b[v] - c[v]) * (o[u] - c[u]) + (c[u] - b[u]) * (o[v] - c[v])) / d, m = ((c[v] - a[v]) * (o[u] - c[u]) + (a[u] - c[u]) * (o[v] - c[v])) / d, k = 1 - l - m;
    if (l < -1e-9 || m < -1e-9 || k < -1e-9) continue; const x = l * a[axis] + m * b[axis] + k * c[axis]; if (best === null || (x - best) * sign > 0) best = x;
  }
  return best;
}
const full = n => !shape(n, {});
for (const [i, [id, states, around]] of jobs.entries()) {
  const name = id.replace('minecraft:', ''), M = measured[i]; if (!M?.out) { console.log(JSON.stringify({ i, name, states, error: M?.error || 'nicht gemessen' })); continue; }
  const near = new Map((around || []).filter(a => a[3] !== 'minecraft:air').map(([x, y, z, n, st]) => [`${x},${y},${z}`, { name: n.replace('minecraft:', ''), st: st || {}, full: full(n.replace('minecraft:', '')) }]));
  const mine = around ? settle(name, states, (x, y, z) => near.get(`${x},${y},${z}`)) : states, quads = shape(name, mine)?.q; if (!quads) { console.log(JSON.stringify({ i, name, states, cube: true, same: Object.values(M.out).every(s => expand(s).every(v => v === 0 || v === 1)) })); continue; }
  let good = 0, all = 0, worst = '', low = 1;
  for (const [side, [axis, sign]] of Object.entries(SIDES)) {
    const E = expand(M.out[side]), [u, v] = [0, 1, 2].filter(a => a !== axis); if (around && E.every(x => x === null)) continue; let g = 0, n = 0; // side covered by a neighbour
    for (let q = 0; q < N; q++) for (let p = 0; p < N; p++) { const o = [0, 0, 0]; if (around && E[q * N + p] === null) continue; n++; o[u] = (p + .5) / N; o[v] = (q + .5) / N; const h = hit(o, axis, sign, quads), e = E[q * N + p]; g += (h === null) === (e === null) && (h === null || Math.abs(h - e) * 16 <= CUBE); }
    good += g; all += n; if (g / n < low) { low = g / n; worst = side; }
  }
  // The engine often answers with one coarse outline box; then the outer dimensions have to agree.
  const span = [0, 1, 2].map(a => { const [lo, hi] = Object.entries(SIDES).filter(([, x]) => x[0] === a).sort((x, y) => x[1][1] - y[1][1]).map(([k]) => expand(M.out[k]).filter(v => v !== null)), P = quads.flatMap(q => q.p.map(v => v[a])), clip = v => Math.min(1, Math.max(0, v)); return [[lo.length ? Math.min(...lo) : null, clip(Math.min(...P))], [hi.length ? Math.max(...hi) : null, clip(Math.max(...P))]]; }).flat();
  const off = Math.max(...span.map(([e, h]) => e === null ? 0 : Math.abs(e - h) * 16)), blank = span.every(([e], i) => e === i % 2); // blank: the engine reports a full cube, which says nothing about the shape
  const state = Object.entries(M.now || {}).filter(([k, v]) => k in mine && (/connection|post/.test(k) || (k === 'minecraft:corner' && name.endsWith('stairs')))).filter(([k, v]) => mine[k] !== v).map(([k, v]) => `${k}: Original ${v}, PackLab ${mine[k]}`);
  console.log(JSON.stringify({ i, name, states, around, score: good / all, off: +off.toFixed(2), blank, worst: low < 1 ? `${worst} ${Math.round(low * 100)} %` : '', state }));
}
