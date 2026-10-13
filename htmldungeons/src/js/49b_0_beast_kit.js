// Paket „Tier- und Wesen-Gegner“ (enemies_beasts): gemeinsame Bausteine.
// Mesh-IDs: 'eb_*', Animationsarten: 'eb_*'. Modelle werden über ENEMY_MODELS[id] eingehängt (Datendateien bleiben unverändert).
// Inhalt: Parametrische Flächen (Rümpfe, Panzer, Flügel), Fellbüschel, Flammen, Augen, Pilze, Eiszapfen,
// Animations-Zustand je Rig, Partikel- und Lichthelfer.

// ---------- Vektorhilfen ----------
function ebN(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
function ebX(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function ebMix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function ebMul(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }
function ebH(i, s, k = 0) { return hash3(i, s, 77 + k); }
const ebSS = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// Quadratische/kubische Bézier-Kurve als Punktliste (für tube)
function ebBez(p0, p1, p2, n = 6, p3) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    if (p3) out.push([0, 1, 2].map((k) => u * u * u * p0[k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t * t * t * p3[k]));
    else out.push([0, 1, 2].map((k) => u * u * p0[k] + 2 * u * t * p1[k] + t * t * p2[k]));
  }
  return out;
}

// ---------- Parametrische Fläche ----------
// f(u,v) -> [x,y,z] (lokal), nu×nv Zellen, glatte Normalen über Differenzen.
// o: { out(u,v,p) -> Bezugspunkt (Normalen zeigen davon weg), flip, col(u,v,p) -> [r,g,b(,leuchten)], ao(u,v,p), wind(u,v,p), us, vs }
function ebSurfPN(f, u, v, o) {
  const e = 1e-3, p = f(u, v);
  const u0 = Math.max(0, u - e), u1 = Math.min(1, u + e), v0 = Math.max(0, v - e), v1 = Math.min(1, v + e);
  const a = f(u0, v), b = f(u1, v), c = f(u, v0), d = f(u, v1);
  let n = ebX([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [d[0] - c[0], d[1] - c[1], d[2] - c[2]]);
  let l = Math.hypot(n[0], n[1], n[2]);
  if (l < 1e-10) { // Pol: Normale etwas versetzt bestimmen
    if (o && o._noPole) n = [0, 1, 0];
    else { const vv = v < 0.5 ? v + 0.02 : v - 0.02; n = ebSurfPN(f, u, vv, Object.assign({}, o, { _noPole: true, flip: false })).n; }
  } else n = [n[0] / l, n[1] / l, n[2] / l];
  if (o && o.out) { const r = o.out(u, v, p); if ((p[0] - r[0]) * n[0] + (p[1] - r[1]) * n[1] + (p[2] - r[2]) * n[2] < 0) n = [-n[0], -n[1], -n[2]]; }
  if (o && o.flip) n = [-n[0], -n[1], -n[2]];
  return { p, n };
}
function ebSurf(m, nu, nv, f, o = {}) {
  const Gd = [], us = o.us || 1, vs = o.vs || 1;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu, v = j / nv, q = ebSurfPN(f, u, v, o);
    q.u = u; q.v = v; q.c = o.col ? o.col(u, v, q.p, q.n) : null; q.w = o.wind ? o.wind(u, v, q.p) : null; q.ao = o.ao ? o.ao(u, v, q.p) : 1;
    Gd.push(q);
  }
  const em0 = m.em;
  const put = (q) => {
    m.em = q.c && q.c.length > 3 ? q.c[3] : em0;
    m.v(q.p[0], q.p[1], q.p[2], q.n[0], q.n[1], q.n[2], q.u * us, q.v * vs, q.ao, q.c, q.w);
  };
  const W = nu + 1;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = Gd[j * W + i], b = Gd[j * W + i + 1], c = Gd[(j + 1) * W + i + 1], d = Gd[(j + 1) * W + i];
    put(a); put(b); put(c); put(a); put(c); put(d);
  }
  m.em = em0;
  return m;
}
// Rumpf/Körper: Querschnitte entlang einer Achse. prof(v) -> {x,y,z, rx, ryT (oben), ryB (unten), sq (Kantigkeit <1 = eckiger)}
// u läuft um den Querschnitt (0 = Rückenmitte, 0.25 = +x, 0.5 = Bauch), v von hinten (0) nach vorne (1).
function ebLoftF(prof) {
  return (u, v) => {
    const P = prof(v), a = u * TAU;
    let s = Math.sin(a), c = Math.cos(a);
    const k = P.sq || 1;
    if (k !== 1) { s = Math.sign(s) * Math.pow(Math.abs(s), k); c = Math.sign(c) * Math.pow(Math.abs(c), k); }
    const ry = c >= 0 ? (P.ryT ?? P.ry) : (P.ryB ?? P.ry);
    return [(P.x || 0) + s * P.rx, P.y + c * ry, P.z];
  };
}
function ebLoft(m, nu, nv, prof, o = {}) {
  const f = ebLoftF(prof);
  return ebSurf(m, nu, nv, f, Object.assign({ out: (u, v) => { const P = prof(v); return [P.x || 0, P.y, P.z]; } }, o));
}
// Ellipsoid mit glatten Normalen (über Skalierung)
function ebEllip(m, rx, ry, rz, o = {}) { m.save().s(rx, ry, rz); m.sphere(1, Object.assign({ seg: 12, rings: 8 }, o)); m.restore(); return m; }

// ---------- Fell ----------
// Einzelnes Büschel: zwei gekreuzte Dreiecke, Normale der Oberfläche (weiche Beleuchtung), Wind an der Spitze
function ebTuft(m, p, n, dir, w, h, cB, cT, wind = 0.3) {
  let side = ebX(dir, n); if (Math.hypot(side[0], side[1], side[2]) < 1e-4) side = ebX(dir, [0, 1, 0]); side = ebN(side);
  const side2 = ebN(ebX(dir, side));
  const tip = [p[0] + dir[0] * h, p[1] + dir[1] * h, p[2] + dir[2] * h];
  const hw = w / 2;
  const put = (q, c, wv) => m.v(q[0], q[1], q[2], n[0], n[1], n[2], 0, 0, wv > 0 ? 1 : 0.75, c, wv);
  put([p[0] - side[0] * hw, p[1] - side[1] * hw, p[2] - side[2] * hw], cB, 0);
  put([p[0] + side[0] * hw, p[1] + side[1] * hw, p[2] + side[2] * hw], cB, 0);
  put(tip, cT, wind);
  const hw2 = hw * 0.75;
  put([p[0] - side2[0] * hw2, p[1] - side2[1] * hw2, p[2] - side2[2] * hw2], cB, 0);
  put([p[0] + side2[0] * hw2, p[1] + side2[1] * hw2, p[2] + side2[2] * hw2], cB, 0);
  put(tip, cT, wind);
}
// Fell auf einer parametrischen Fläche f(u,v). o: {seed, where(u,v,p), w:[a,b], h:[a,b], dir(u,v,p,n) -> Vektor, col(u,v,p) -> [basis, spitze], wind, out}
function ebFur(m, f, count, o = {}) {
  const seed = o.seed || 1;
  let made = 0;
  for (let i = 0; made < count && i < count * 6; i++) {
    const u = ebH(i, seed, 1), v = ebH(i, seed, 2);
    const q = ebSurfPN(f, u, v, o);
    if (o.where && !o.where(u, v, q.p, q.n)) continue;
    made++;
    const r1 = ebH(i, seed, 3), r2 = ebH(i, seed, 4);
    const w = lerp(o.w ? o.w[0] : 0.06, o.w ? o.w[1] : 0.1, r1), h = lerp(o.h ? o.h[0] : 0.08, o.h ? o.h[1] : 0.16, r2);
    let d = o.dir ? o.dir(u, v, q.p, q.n) : [q.n[0], q.n[1], q.n[2] - 0.8];
    d = ebN([d[0] + (ebH(i, seed, 5) - 0.5) * 0.4, d[1] + (ebH(i, seed, 6) - 0.5) * 0.3, d[2] + (ebH(i, seed, 7) - 0.5) * 0.4]);
    const cc = o.col ? o.col(u, v, q.p) : [m.col, ebMul(m.col, 1.3)];
    const k = 0.85 + ebH(i, seed, 8) * 0.3;
    // leicht in die Oberfläche versenken, damit keine Lücke entsteht
    const p = [q.p[0] - q.n[0] * 0.01, q.p[1] - q.n[1] * 0.01, q.p[2] - q.n[2] * 0.01];
    ebTuft(m, p, q.n, d, w, h, ebMul(cc[0], k), ebMul(cc[1], k), o.wind ?? 0.3);
  }
  return m;
}

// ---------- Flammen ----------
// Flammenzunge(n): gekreuzte, gewellte Streifen, Farbe von hell (unten) nach dunkelrot (Spitze). Leuchten über m.em.
function ebFlame(m, h, w, o = {}) {
  const cards = o.cards || 3, K = o.k || 6, seed = o.seed || 1;
  const cB = hexRGB(o.colB || '#fff2a0'), cM = hexRGB(o.colM || '#ffa020'), cT = hexRGB(o.colT || '#d02808');
  const em0 = m.em; m.em = o.em ?? 2.0;
  for (let c = 0; c < cards; c++) {
    m.save().ry(c / cards * Math.PI + seed * 0.7);
    const row = [];
    for (let k = 0; k <= K; k++) {
      const t = k / K, y = t * h;
      const hw = w * 0.5 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.95)), 0.7) * (1 - t * 0.7);
      const sx = Math.sin(t * 3.2 + seed * 2.1 + c) * w * 0.3 * t;
      const col = t < 0.45 ? ebMix(cB, cM, t / 0.45) : ebMix(cM, cT, (t - 0.45) / 0.55);
      row.push([[sx - hw, y, 0], [sx + hw, y, 0], col, t]);
    }
    for (let k = 0; k < K; k++) {
      const A = row[k], B = row[k + 1];
      const put = (q, R) => m.v(q[0], q[1], q[2], 0, 0, 1, 0, 0, 1, R[2], R[3] * (o.wind ?? 0.6));
      put(A[0], A); put(A[1], A); put(B[1], B); put(A[0], A); put(B[1], B); put(B[0], B);
    }
    m.restore();
  }
  m.em = em0;
  return m;
}

// ---------- Augen ----------
// Glänzendes oder leuchtendes Auge um den Ursprung; o: {col, em, glint, seg, sy}
function ebEye(m, r, o = {}) {
  m.save().color(o.col || '#101014', o.em || 0).mat(o.mat || 'smooth');
  ebEllip(m, r, r * (o.sy || 1), r, { seg: o.seg || 10, rings: 7 });
  if (o.glint !== false) { m.color('#ffffff', 1.4).mat(-1); m.save().t(r * 0.32, r * 0.42 * (o.sy || 1), r * 0.72); m.sphere(r * 0.2, { seg: 6, rings: 4 }); m.restore(); }
  m.restore();
  return m;
}

// ---------- Pilze, Eis, Steine ----------
// Hutpilz (unten-mittig). o: {cap, gill, gillEm, stem, spots, spotCol, tilt}
function ebShroom(m, capR, stemH, o = {}) {
  m.save();
  m.color(o.stem || '#e8dcc4', 0).mat('skin');
  m.cyl(capR * 0.28, capR * 0.2, stemH, 7, { caps: false });
  m.t(0, stemH, 0);
  m.color(o.gill || '#c8b8a0', o.gillEm || 0).mat(-1);
  m.save().t(0, -0.002, 0).s(1, -1, 1); m.disc(capR * 0.92, 10); m.restore();
  m.color(o.cap || '#a83a3a', o.capEm || 0).mat('slime');
  m.lathe([[capR * 0.92, 0], [capR, capR * 0.12], [capR * 0.86, capR * 0.36], [capR * 0.55, capR * 0.56], [capR * 0.15, capR * 0.64], [0, capR * 0.65]], 10);
  if (o.spots) {
    m.color(o.spotCol || '#f4ecd8', o.spotEm || 0).mat(-1);
    for (let i = 0; i < o.spots; i++) {
      const a = ebH(i, 31, 1) * TAU, rr = 0.25 + ebH(i, 31, 2) * 0.5;
      const yy = capR * (0.62 - rr * rr * 0.5);
      m.save().t(Math.cos(a) * capR * rr * 0.9, yy, Math.sin(a) * capR * rr * 0.9); ebEllip(m, capR * 0.11, capR * 0.04, capR * 0.11, { seg: 6, rings: 3 }); m.restore();
    }
  }
  m.restore();
  return m;
}
// Konsolenpilz (Baumschwamm), flache Seite zeigt nach -z (an die Rinde)
function ebBracket(m, r, o = {}) {
  m.save().color(o.col || '#b8925a', o.em || 0).mat(o.mat || 'wood');
  ebSurf(m, 10, 4, (u, v) => {
    const a = (u - 0.5) * Math.PI * 1.05, rr = r * (0.25 + 0.75 * v);
    return [Math.sin(a) * rr, (1 - v * v) * r * 0.32 - v * r * 0.08, Math.cos(a) * rr * 0.75];
  }, { col: (u, v) => ebMix(hexRGB(o.col || '#b8925a'), hexRGB(o.rim || '#f0dcb0'), ebSS(0.75, 1, v)) });
  m.color(o.under || '#e8d8b8', o.underEm || 0);
  ebSurf(m, 10, 2, (u, v) => { const a = (u - 0.5) * Math.PI * 1.05, rr = r * (0.25 + 0.75 * v); return [Math.sin(a) * rr, -v * r * 0.08 - 0.004, Math.cos(a) * rr * 0.75]; }, { flip: true });
  m.restore();
  return m;
}
// Eiszapfen (hängt nach unten von y=0)
function ebIcicle(m, r, h, o = {}) {
  m.save().color(o.col || '#d8f2ff', o.em ?? 0.25).mat('ice');
  m.s(1, -1, 1); m.cyl(r, 0.001, h, o.seg || 5, { caps: true, flat: true });
  m.restore();
  return m;
}
// Eiskristall-Büschel (Spitzen nach oben)
function ebIceSpikes(m, n, r, h, o = {}) {
  const seed = o.seed || 3;
  m.save().color(o.col || '#bfe8ff', o.em ?? 0.35).mat('crystal');
  for (let i = 0; i < n; i++) {
    const a = ebH(i, seed, 1) * TAU, d = ebH(i, seed, 2) * r * 0.6, hh = h * (0.55 + ebH(i, seed, 3) * 0.6);
    m.save().t(Math.cos(a) * d, 0, Math.sin(a) * d).rz((ebH(i, seed, 4) - 0.5) * 0.9).rx((ebH(i, seed, 5) - 0.5) * 0.9);
    m.crystal(r * (0.22 + ebH(i, seed, 6) * 0.18), hh, { seg: 5 });
    m.restore();
  }
  m.restore();
  return m;
}
// Fleckige Färbung nach Rauschen (für Moos/Flecken)
function ebBlot(p, scale, seed) { return fbm3(p[0] * scale + 11, p[1] * scale + 3, p[2] * scale + 7, seed, 3); }

// ---------- Teile/Definition ----------
function ebDef(kind, parts, o = {}) {
  const d = mkDef(parts);
  d.kind = kind; d.sc = o.sc || 1; d.height = o.height || 1;
  Object.assign(d, o);
  return d;
}

// ---------- Animation ----------
// Laufzeitzustand je Rig (Zeitdelta, Glättung, Zufallsphase)
function ebSt(rig, s) {
  let st = rig._eb;
  const t = s.t || 0;
  if (!st) st = rig._eb = { lt: t, dt: 0.016, seed: Math.random() * 100, v: {}, acc: {} };
  let dt = t - st.lt; if (!(dt >= 0 && dt < 0.25)) dt = 0.016;
  st.dt = dt; st.lt = t;
  return st;
}
// Weich nachführen (exponentiell)
function ebTo(st, key, target, rate = 8) {
  const v = st.v[key] === undefined ? target : st.v[key];
  const n = v + (target - v) * (1 - Math.exp(-st.dt * rate));
  st.v[key] = n; return n;
}
// Anzahl der Ereignisse dieses Bildes bei einer Rate pro Sekunde
function ebEvery(st, key, rate) { const a = (st.acc[key] || 0) + st.dt * rate; const n = Math.floor(a); st.acc[key] = a - n; return n; }
// Angriffsfortschritt: p (0..1), hit = Zeitpunkt des Treffers (0..1), wind (Ausholen 0..1), strike (Schlag 0..1), rec (Erholung 0..1)
function ebAtk(rig, s) {
  const a = s.atk; if (!a || !(a.p >= 0 && a.p <= 1)) return null;
  const e = rig.ent, wu = e && e.type && e.type.atk ? (e.type.atk.windup || 0.5) : 0.5;
  const hit = clamp(wu / (wu + 0.35), 0.3, 0.85), p = a.p;
  const wind = p < hit ? easeInOut(clamp(p / (hit * 0.85), 0, 1)) : 1;
  const strike = p < hit * 0.85 ? 0 : easeOut(clamp((p - hit * 0.85) / (hit * 0.15 + 0.06), 0, 1));
  const rec = p > hit + 0.06 ? easeInOut(clamp((p - hit - 0.06) / (1 - hit - 0.06), 0, 1)) : 0;
  return { p, hit, wind, strike, rec, kind: a.kind };
}
// Weltposition eines Teils (aus dem letzten gezeichneten Bild). null, wenn unsicher (z. B. noch nie gezeichnet)
function ebWorld(rig, name, lx = 0, ly = 0, lz = 0) {
  const i = rig.def.idx[name]; if (i === undefined) return null;
  const W0 = rig.world[0], e = rig.ent;
  if (e) { if (Math.abs(W0[12] - e.x) + Math.abs(W0[14] - e.z) > 2.5 * (e.scale || 1) + 1) return null; }
  else if (!W0[12] && !W0[13] && !W0[14]) return null;
  return M4.transformPoint(rig.world[i], lx, ly, lz);
}
// Partikel nur, wenn das Spiel läuft und die Figur sichtbar sein kann
function ebFxOk(rig) { return typeof FX !== 'undefined' && G && !G.paused && (!rig.ent || rig.ent.alive !== false || (rig.ent.deadT || 0) < 1); }
// Punktlicht für dieses Bild (Lauf-Lichtliste, max. 16 Lichter im Renderer)
function ebLight(rig, x, y, z, r, cr, cg, cb) { if (G.run && G.run.dynLights && G.run.dynLights.length < 10) G.run.dynLights.push([x, y, z, r, cr, cg, cb]); }

// Gegner-Rig kennt seine Entität (für KI-Zustände wie Ducken, Sprung, Ansturm, Lunte). Reine Ergänzung, ändert kein Verhalten.
if (typeof Enemy !== 'undefined' && !Enemy.prototype._ebRigEnt) {
  const _ebAnimE = Enemy.prototype.animateE;
  Enemy.prototype.animateE = function (dt, walk) { if (this.rig) this.rig.ent = this; return _ebAnimE.call(this, dt, walk); };
  Enemy.prototype._ebRigEnt = true;
}

// Beinpaar-Hilfe für Gliederfüßer: Hüfte schwingt (Gier), hebt (z), Unterschenkel knickt. side: -1 links, +1 rechts.
function ebArthroLeg(rig, nm, side, swing, lift, knee) {
  setRot(rig, 'leg' + nm, 0, swing, side * lift);
  setRot(rig, 'shin' + nm, 0, 0, -side * knee);
}
