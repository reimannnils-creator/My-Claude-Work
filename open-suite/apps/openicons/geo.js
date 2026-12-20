// OpenIcons · reine Geometrie (ohne Dokumentzustand): Abflachen von Pfaden, Pathfinder (boolesche Operationen),
// Versatz, Konturlinie, Verzerrungen, Nachzeichnen von Text, Formengeneratoren, Farbrechnung.
export const r2 = v => Math.round(v * 100) / 100;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- Kurven abflachen ----------
export function cubic(p0, p1, p2, p3, out, step = 2) {
  const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) + Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) + Math.hypot(p3[0] - p2[0], p3[1] - p2[1]);
  const n = clamp(Math.ceil(len / step), 6, 80);
  for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; out.push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]); }
}
export function flattenNodes(nodes, closed, step = 2) {
  if (!nodes.length) return [];
  const pts = [[nodes[0].x, nodes[0].y]];
  const seg = (a, b) => { if (a.ox != null || b.ix != null) cubic([a.x, a.y], [a.ox ?? a.x, a.oy ?? a.y], [b.ix ?? b.x, b.iy ?? b.y], [b.x, b.y], pts, step); else pts.push([b.x, b.y]); };
  for (let i = 1; i < nodes.length; i++) seg(nodes[i - 1], nodes[i]);
  if (closed && nodes.length > 2) { seg(nodes.at(-1), nodes[0]); pts.pop(); }
  return pts;
}
let probe;
function probePath(d) { if (!probe) { probe = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); probe.setAttribute('style', 'position:fixed;left:-9999px;width:0;height:0'); document.body.appendChild(probe); } const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); probe.appendChild(p); return p; }
export function bboxOfD(d) { const p = probePath(d); let b; try { b = p.getBBox(); } catch { b = { x: 0, y: 0, width: 0, height: 0 }; } p.remove(); return { x: b.x, y: b.y, w: b.width, h: b.height }; }
// d-String → [{pts, closed}]; eigener Parser für M L H V C S Q T Z (absolut und relativ), Bögen über das Browser-Pfadmodell
export function flattenD(d, step = 2) {
  const out = [];
  if (/[Aa]/.test(d)) {
    for (const part of d.split(/(?=M)/).filter(s => s.trim())) { const p = probePath(part); const L = p.getTotalLength(); const n = clamp(Math.ceil(L / step), 8, 600); const pts = []; for (let i = 0; i < n; i++) { const q = p.getPointAtLength(L * i / n); pts.push([q.x, q.y]); } p.remove(); out.push({ pts, closed: /z\s*$/i.test(part) }); }
    return out;
  }
  const tk = d.match(/[a-zA-Z]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) || []; let i = 0, cmd = '', x = 0, y = 0, sx = 0, sy = 0, cur = null, lc = null, lq = null;
  const num = () => parseFloat(tk[i++]); const flush = closed => { if (cur && cur.pts.length > 1) { cur.closed = closed; out.push(cur); } cur = null; };
  while (i < tk.length) {
    if (/[a-zA-Z]/.test(tk[i])) cmd = tk[i++]; const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase();
    if (C === 'Z') { if (cur) { flush(true); } x = sx; y = sy; lc = lq = null; continue; }
    if (C === 'M') { flush(false); let nx = num(), ny = num(); if (rel) { nx += x; ny += y; } x = sx = nx; y = sy = ny; cur = { pts: [[x, y]] }; cmd = rel ? 'l' : 'L'; lc = lq = null; continue; }
    if (!cur) cur = { pts: [[x, y]] };
    if (C === 'L') { let nx = num(), ny = num(); if (rel) { nx += x; ny += y; } x = nx; y = ny; cur.pts.push([x, y]); lc = lq = null; }
    else if (C === 'H') { let nx = num(); if (rel) nx += x; x = nx; cur.pts.push([x, y]); lc = lq = null; }
    else if (C === 'V') { let ny = num(); if (rel) ny += y; y = ny; cur.pts.push([x, y]); lc = lq = null; }
    else if (C === 'C' || C === 'S') { let x1, y1; if (C === 'C') { x1 = num(); y1 = num(); if (rel) { x1 += x; y1 += y; } } else { x1 = lc ? 2 * x - lc[0] : x; y1 = lc ? 2 * y - lc[1] : y; } let x2 = num(), y2 = num(), nx = num(), ny = num(); if (rel) { x2 += x; y2 += y; nx += x; ny += y; } cubic([x, y], [x1, y1], [x2, y2], [nx, ny], cur.pts, step); lc = [x2, y2]; lq = null; x = nx; y = ny; }
    else if (C === 'Q' || C === 'T') { let x1, y1; if (C === 'Q') { x1 = num(); y1 = num(); if (rel) { x1 += x; y1 += y; } } else { x1 = lq ? 2 * x - lq[0] : x; y1 = lq ? 2 * y - lq[1] : y; } let nx = num(), ny = num(); if (rel) { nx += x; ny += y; } cubic([x, y], [x + 2 / 3 * (x1 - x), y + 2 / 3 * (y1 - y)], [nx + 2 / 3 * (x1 - nx), ny + 2 / 3 * (y1 - ny)], [nx, ny], cur.pts, step); lq = [x1, y1]; lc = null; x = nx; y = ny; }
    else { i++; }
  }
  flush(false);
  return out.map(r => { if (r.closed && r.pts.length > 2) { const a = r.pts[0], b = r.pts.at(-1); if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6) r.pts.pop(); } return r; });
}
export const ringsToD = rings => rings.map(r => 'M' + r.pts.map(p => `${r2(p[0])} ${r2(p[1])}`).join('L') + (r.closed ? 'Z' : '')).join('');
export const bboxOfPts = rings => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; rings.forEach(r => r.pts.forEach(p => { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); })); return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; };
export const area = pts => { let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };

// ---------- Pathfinder ----------
function winding(px, py, rings) { let w = 0, c = 0; for (const r of rings) { const P = r.pts, n = P.length; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; if ((a[1] <= py) !== (b[1] <= py)) { const t = (py - a[1]) / (b[1] - a[1]); if (a[0] + t * (b[0] - a[0]) > px) { w += b[1] > a[1] ? 1 : -1; c++; } } } } return { w, c }; }
const inside = (px, py, shape) => { const k = winding(px, py, shape.rings); return shape.rule === 'evenodd' ? (k.c & 1) === 1 : k.w !== 0; };
function segs(shape) { const s = []; shape.rings.forEach(r => { const P = r.pts, n = P.length; if (n < 3) return; for (let i = 0; i < n; i++) s.push([P[i], P[(i + 1) % n]]); }); return s; }
function splitAt(edges, other) {
  const out = [];
  for (const [a, b] of edges) {
    const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy; if (L2 < 1e-10) continue; const ts = [];
    for (const [c, d] of other) {
      const ex = d[0] - c[0], ey = d[1] - c[1]; const den = dx * ey - dy * ex;
      if (Math.abs(den) > 1e-12) { const t = ((c[0] - a[0]) * ey - (c[1] - a[1]) * ex) / den, u = ((c[0] - a[0]) * dy - (c[1] - a[1]) * dx) / den; if (t > 1e-9 && t < 1 - 1e-9 && u > -1e-9 && u < 1 + 1e-9) ts.push(t); }
      for (const q of [c, d]) { const t = ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / L2; if (t > 1e-9 && t < 1 - 1e-9) { const px = a[0] + t * dx, py = a[1] + t * dy; if (Math.hypot(px - q[0], py - q[1]) < 1e-6) ts.push(t); } }
    }
    ts.sort((p, q) => p - q); let prev = a, last = 0;
    for (const t of ts) { if (t - last < 1e-9) continue; const p = [a[0] + t * dx, a[1] + t * dy]; out.push([prev, p]); prev = p; last = t; }
    out.push([prev, b]);
  }
  return out;
}
const key = p => Math.round(p[0] * 1000) + ',' + Math.round(p[1] * 1000);
function chain(edges) {
  const adj = new Map(); const add = (k, i) => { if (!adj.has(k)) adj.set(k, []); adj.get(k).push(i); };
  edges.forEach((e, i) => { add(key(e[0]), i); add(key(e[1]), i); }); const used = new Array(edges.length).fill(false); const rings = [];
  for (let s = 0; s < edges.length; s++) {
    if (used[s]) continue; used[s] = true; const pts = [edges[s][0]]; let cur = edges[s][1], k = key(cur), start = key(edges[s][0]);
    for (let g = 0; g < edges.length + 2; g++) {
      if (k === start) break; pts.push(cur); const cand = (adj.get(k) || []).find(i => !used[i]); if (cand == null) break;
      used[cand] = true; const e = edges[cand]; cur = key(e[0]) === k ? e[1] : e[0]; k = key(cur);
    }
    if (pts.length >= 3 && k === start) rings.push({ pts, closed: true });
  }
  return rings;
}
export function tidy(rings, eps = 1e-3) {
  return rings.map(r => { let P = r.pts.filter((p, i, a) => { const q = a[(i + a.length - 1) % a.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > eps; }); let ch = true; while (ch && P.length > 3) { ch = false; for (let i = 0; i < P.length; i++) { const a = P[(i + P.length - 1) % P.length], b = P[i], c = P[(i + 1) % P.length]; const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); const L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; if (Math.abs(cr) / L < 1e-4) { P.splice(i, 1); ch = true; break; } } } return { pts: P, closed: true }; }).filter(r => r.pts.length >= 3 && Math.abs(area(r.pts)) > 1e-3);
}
// shape: { rings:[{pts}], rule } ; op: union | intersect | subtract (A minus B) | exclude
export function boolOp(A, B, op) {
  const f = { union: (a, b) => a || b, intersect: (a, b) => a && b, subtract: (a, b) => a && !b, exclude: (a, b) => a !== b }[op];
  const eA = splitAt(segs(A), segs(B)), eB = splitAt(segs(B), segs(A)); const keep = []; const d = 0.004;
  const test = (e, fromB) => {
    const dx = e[1][0] - e[0][0], dy = e[1][1] - e[0][1], L = Math.hypot(dx, dy); if (L < 1e-5) return; const mx = (e[0][0] + e[1][0]) / 2, my = (e[0][1] + e[1][1]) / 2, nx = -dy / L * d, ny = dx / L * d;
    const ap = inside(mx + nx, my + ny, A), am = inside(mx - nx, my - ny, A), bp = inside(mx + nx, my + ny, B), bm = inside(mx - nx, my - ny, B);
    if (f(ap, bp) === f(am, bm)) return; if (fromB && ap !== am) return; keep.push(e);
  };
  eA.forEach(e => test(e, false)); eB.forEach(e => test(e, true));
  return { rings: tidy(chain(keep)), rule: 'evenodd' };
}

// ---------- Versatz und Konturlinie ----------
const norm = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1; return [dy / L, -dx / L]; };
export function offsetRing(pts, dist, closed = true, miter = 3) {
  const n = pts.length, out = [];
  for (let i = 0; i < n; i++) {
    const a = pts[(i + n - 1) % n], b = pts[i], c = pts[(i + 1) % n]; let n1 = norm(a, b), n2 = norm(b, c);
    if (!closed && i === 0) n1 = n2; if (!closed && i === n - 1) n2 = n1;
    let mx = n1[0] + n2[0], my = n1[1] + n2[1]; const ml = Math.hypot(mx, my);
    if (ml < 1e-6) { out.push([b[0] + n2[0] * dist, b[1] + n2[1] * dist]); continue; }
    mx /= ml; my /= ml; const k = clamp(1 / (mx * n2[0] + my * n2[1]), -miter, miter); out.push([b[0] + mx * dist * k, b[1] + my * dist * k]);
  }
  return out;
}
// Versatz einer Menge Ringe (evenodd-verschachtelt): positiv = Fläche wächst
export function offsetRings(rings, dist) {
  return rings.filter(r => r.closed && r.pts.length > 2).map(r => {
    const depth = rings.filter(o => o !== r && o.closed && winding(r.pts[0][0], r.pts[0][1], [o]).c & 1).length; const outward = (area(r.pts) > 0 ? 1 : -1) * (depth & 1 ? -1 : 1);
    return { pts: offsetRing(r.pts, -dist * outward), closed: true };
  });
}
export function strokeToRings(rings, sw, cap = '', join = '') {
  const h = sw / 2, out = [];
  for (const r of rings) {
    const P = r.pts; if (P.length < 2) continue;
    if (r.closed && P.length > 2) { out.push({ pts: offsetRing(P, h, true), closed: true }); out.push({ pts: offsetRing(P, -h, true).reverse(), closed: true }); continue; }
    const L = offsetRing(P, h, false), R = offsetRing(P, -h, false).reverse(); const pts = [...L]; const capPts = (a, b, dir) => {
      if (cap === 'round') { const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; const ang0 = Math.atan2(a[1] - c[1], a[0] - c[0]); const s = []; for (let i = 1; i < 8; i++) { const t = ang0 + dir * Math.PI * i / 8; s.push([c[0] + Math.cos(t) * h, c[1] + Math.sin(t) * h]); } return s; }
      if (cap === 'square') { const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; const v = [a[0] - c[0], a[1] - c[1]]; const o = [-v[1] * dir, v[0] * dir]; return [[a[0] + o[0], a[1] + o[1]], [b[0] + o[0], b[1] + o[1]]]; } return [];
    };
    pts.push(...capPts(L.at(-1), R[0], -1), ...R, ...capPts(R.at(-1), L[0], -1)); out.push({ pts, closed: true });
  }
  return out;
}

// ---------- Vereinfachen, Unterteilen, Warp ----------
export function dp(pts, tol, closed = false) {
  if (pts.length < 3) return pts; const d = (p, a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / l; };
  const rec = (P, lo, hi, keep) => { let m = 0, idx = -1; for (let i = lo + 1; i < hi; i++) { const v = d(P[i], P[lo], P[hi]); if (v > m) { m = v; idx = i; } } if (m > tol) { keep[idx] = true; rec(P, lo, idx, keep); rec(P, idx, hi, keep); } };
  if (!closed) { const k = new Array(pts.length).fill(false); k[0] = k[pts.length - 1] = true; rec(pts, 0, pts.length - 1, k); return pts.filter((_, i) => k[i]); }
  let far = 0, fd = 0; pts.forEach((p, i) => { const v = Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1]); if (v > fd) { fd = v; far = i; } });
  const A = pts.slice(0, far + 1), B = [...pts.slice(far), pts[0]]; return [...dp(A, tol).slice(0, -1), ...dp(B, tol).slice(0, -1)];
}
export function subdivide(pts, closed, maxLen) {
  const out = []; const n = pts.length; const m = closed ? n : n - 1;
  for (let i = 0; i < m; i++) { const a = pts[i], b = pts[(i + 1) % n]; const k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / maxLen)); for (let j = 0; j < k; j++) out.push([a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k]); }
  if (!closed) out.push(pts.at(-1)); return out;
}
export function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
// Glatte Kurve durch Punkte (Catmull-Rom → Bézier-Knoten)
export function smoothNodesFromPts(pts, closed, k = 1 / 6) {
  const n = pts.length, nodes = pts.map(p => ({ x: p[0], y: p[1] }));
  for (let i = 0; i < n; i++) { if (!closed && (i === 0 || i === n - 1)) continue; const a = pts[(i + n - 1) % n], c = pts[(i + 1) % n]; const tx = (c[0] - a[0]) * k, ty = (c[1] - a[1]) * k; Object.assign(nodes[i], { ix: pts[i][0] - tx, iy: pts[i][1] - ty, ox: pts[i][0] + tx, oy: pts[i][1] + ty }); }
  return nodes;
}
// de Casteljau: Knotenpfad an den Segmentmitten teilen
export function addMidNodes(nodes, closed) {
  const n = nodes.length, ns = nodes.map(q => ({ ...q })), out = [], m = closed ? n : n - 1; const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  for (let i = 0; i < n; i++) {
    out.push(ns[i]); if (i >= m) continue; const a = ns[i], b = ns[(i + 1) % n];
    if (a.ox == null && b.ix == null) { out.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }); continue; }
    const p0 = [a.x, a.y], p1 = [a.ox ?? a.x, a.oy ?? a.y], p2 = [b.ix ?? b.x, b.iy ?? b.y], p3 = [b.x, b.y];
    const p01 = mid(p0, p1), p12 = mid(p1, p2), p23 = mid(p2, p3), p012 = mid(p01, p12), p123 = mid(p12, p23), m3 = mid(p012, p123);
    a.ox = p01[0]; a.oy = p01[1]; b.ix = p23[0]; b.iy = p23[1]; out.push({ x: m3[0], y: m3[1], ix: p012[0], iy: p012[1], ox: p123[0], oy: p123[1] });
  }
  return out;
}

// ---------- Text nachzeichnen (Pixelkanten → Ringe) ----------
export function traceMask(mask, W, H, scale, ox, oy, tol = 1) {
  const edges = new Map(); const on = (x, y) => x >= 0 && y >= 0 && x < W && y < H && mask[y * W + x]; const add = (a, b, c, d) => { const k = a + ',' + b; (edges.get(k) || edges.set(k, []).get(k)).push([c, d]); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (on(x, y)) { if (!on(x, y - 1)) add(x, y, x + 1, y); if (!on(x + 1, y)) add(x + 1, y, x + 1, y + 1); if (!on(x, y + 1)) add(x + 1, y + 1, x, y + 1); if (!on(x - 1, y)) add(x, y + 1, x, y); }
  const rings = [];
  for (const [k, list] of edges) {
    while (list.length) {
      const [sx, sy] = k.split(',').map(Number); let [cx, cy] = list.pop(); const pts = [[sx, sy]]; let px = sx, py = sy; let guard = 0;
      while ((cx !== sx || cy !== sy) && guard++ < 400000) { pts.push([cx, cy]); const l = edges.get(cx + ',' + cy); if (!l || !l.length) break; let idx = l.length - 1; if (l.length > 1) { const dx = cx - px, dy = cy - py; const ri = l.findIndex(([nx, ny]) => (nx - cx) * dy - (ny - cy) * dx > 0); if (ri >= 0) idx = ri; } const nxt = l.splice(idx, 1)[0]; px = cx; py = cy; cx = nxt[0]; cy = nxt[1]; }
      if (pts.length > 3) { const P = dp(pts, tol, true); if (P.length >= 3) rings.push({ pts: P.map(p => [ox + p[0] / scale, oy + p[1] / scale]), closed: true }); }
    }
  }
  return rings;
}

// ---------- Formengeneratoren (Rückgabe: Ringe) ----------
export const regular = (cx, cy, r, n, rot = -Math.PI / 2) => ({ pts: Array.from({ length: n }, (_, i) => [cx + Math.cos(rot + i * 2 * Math.PI / n) * r, cy + Math.sin(rot + i * 2 * Math.PI / n) * r]), closed: true });
export const spiral = (cx, cy, r, turns = 3, step = 0.12) => { const pts = []; const T = turns * Math.PI * 2; for (let t = 0; t <= T; t += step) { const k = t / T; pts.push([cx + Math.cos(t) * r * k, cy + Math.sin(t) * r * k]); } return { pts, closed: false }; };
export const gear = (cx, cy, r, teeth = 10, depth = .18) => { const pts = []; const R2 = r, R1 = r * (1 - depth); for (let i = 0; i < teeth; i++) { const a = i * 2 * Math.PI / teeth; const w = Math.PI / teeth; [[-.5, R1], [-.28, R2], [.28, R2], [.5, R1]].forEach(([f, rr]) => pts.push([cx + Math.cos(a + f * w * 1.9) * rr, cy + Math.sin(a + f * w * 1.9) * rr])); } return { pts, closed: true }; };
export const wave = (x, y, w, amp, periods = 3) => { const pts = []; const n = periods * 24; for (let i = 0; i <= n; i++) pts.push([x + w * i / n, y + Math.sin(i / n * periods * Math.PI * 2) * amp]); return { pts, closed: false }; };
export const arrowShape = (x, y, w, h) => ({ pts: [[x, y + h * .35], [x + w * .6, y + h * .35], [x + w * .6, y], [x + w, y + h / 2], [x + w * .6, y + h], [x + w * .6, y + h * .65], [x, y + h * .65]], closed: true });
export const heartNodes = (cx, cy, s) => [{ x: cx, y: cy + s * .85, ix: cx + s * .1, iy: cy + s * .78 }, { x: cx - s, y: cy - s * .15, ix: cx - s * .75, iy: cy + s * .55, ox: cx - s * 1.25, oy: cy - s * .55 }, { x: cx, y: cy - s * .35, ix: cx - s * .55, iy: cy - s * 1.15, ox: cx + s * .55, oy: cy - s * 1.15 }, { x: cx + s, y: cy - s * .15, ix: cx + s * 1.25, iy: cy - s * .55, ox: cx + s * .75, oy: cy + s * .55 }];
export const bolt = (x, y, w, h) => ({ pts: [[x + w * .6, y], [x + w * .1, y + h * .56], [x + w * .45, y + h * .56], [x + w * .32, y + h], [x + w * .9, y + h * .38], [x + w * .54, y + h * .38]], closed: true });
// Ringsektor (Kuchen/Donut) als d-String mit Bögen
export function sectorD(cx, cy, r, r0, a0, a1) {
  const P = (rr, a) => `${r2(cx + Math.cos(a) * rr)} ${r2(cy + Math.sin(a) * rr)}`; const big = (a1 - a0) % (Math.PI * 2) > Math.PI ? 1 : 0; const full = Math.abs(a1 - a0) >= Math.PI * 2 - 1e-6;
  if (full) { let d = `M${r2(cx - r)} ${r2(cy)}A${r} ${r} 0 1 0 ${r2(cx + r)} ${r2(cy)}A${r} ${r} 0 1 0 ${r2(cx - r)} ${r2(cy)}Z`; if (r0 > 0) d += `M${r2(cx - r0)} ${r2(cy)}A${r0} ${r0} 0 1 0 ${r2(cx + r0)} ${r2(cy)}A${r0} ${r0} 0 1 0 ${r2(cx - r0)} ${r2(cy)}Z`; return d; }
  return r0 > 0 ? `M${P(r, a0)}A${r} ${r} 0 ${big} 1 ${P(r, a1)}L${P(r0, a1)}A${r0} ${r0} 0 ${big} 0 ${P(r0, a0)}Z` : `M${r2(cx)} ${r2(cy)}L${P(r, a0)}A${r} ${r} 0 ${big} 1 ${P(r, a1)}Z`;
}

// ---------- Farben ----------
export const isHex = c => /^#[0-9a-f]{6}$/i.test(c || '') || /^#[0-9a-f]{3}$/i.test(c || '');
export function hex2rgb(h) { h = h.replace('#', ''); if (h.length === 3) h = [...h].map(c => c + c).join(''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
export const rgb2hex = (r, g, b) => '#' + [r, g, b].map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
export function rgb2hsl(r, g, b) { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b); let h = 0, s = 0; const l = (mx + mn) / 2; if (mx !== mn) { const d = mx - mn; s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; } return [h, s, l]; }
export function hsl2rgb(h, s, l) { h = ((h % 360) + 360) % 360; const f = n => { const k = (n + h / 30) % 12; return (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255; }; return [f(0), f(8), f(4)]; }
export function adjustHex(c, { dh = 0, ds = 0, dl = 0, invert = false, gray = false } = {}) {
  if (!isHex(c)) return c; let [r, g, b] = hex2rgb(c); if (invert) return rgb2hex(255 - r, 255 - g, 255 - b);
  let [h, s, l] = rgb2hsl(r, g, b); if (gray) s = 0; return rgb2hex(...hsl2rgb(h + dh, clamp(s + ds, 0, 1), clamp(l + dl, 0, 1)));
}
export const lerpHex = (a, b, t) => { if (!isHex(a) || !isHex(b)) return t < .5 ? a : b; const A = hex2rgb(a), B = hex2rgb(b); return rgb2hex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t); };
export const norm6 = c => isHex(c) ? rgb2hex(...hex2rgb(c)) : c;

// ---------- Bild- und Dateiformate ----------
export function icoFromPngs(list) { // list: [{size, data:Uint8Array}] → ICO mit PNG-Bildern
  const n = list.length; const head = 6 + 16 * n; let total = head; list.forEach(i => total += i.data.length); const out = new Uint8Array(total); const dv = new DataView(out.buffer);
  dv.setUint16(2, 1, true); dv.setUint16(4, n, true); let off = head;
  list.forEach((it, i) => { const e = 6 + 16 * i; out[e] = it.size >= 256 ? 0 : it.size; out[e + 1] = it.size >= 256 ? 0 : it.size; dv.setUint16(e + 4, 1, true); dv.setUint16(e + 6, 32, true); dv.setUint32(e + 8, it.data.length, true); dv.setUint32(e + 12, off, true); out.set(it.data, off); off += it.data.length; });
  return out;
}
