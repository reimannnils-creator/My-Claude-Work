// Bosse 1–4 (Paket bosses_1): gemeinsamer Kern – Formhelfer für organische Modelle, Boss-Zustand für Animationen
// (Angriffserkennung, Phasenglättung), verlängerter Tod, Zusatz-Zeichnen (Licht, Effekte) je Boss-Instanz.
// Alle eigenen Namen liegen im Namensraum BS1 (eine IIFE für alle Dateien).

const BS1 = {
  // ---------- Formhelfer (arbeiten auf einem MB) ----------
  // lokale +Y-Achse auf Richtung (dx,dy,dz) drehen (Transformationsstapel des MB)
  alignY(m, dx, dy, dz) {
    const L = Math.hypot(dx, dy, dz) || 1; dx /= L; dy /= L; dz /= L;
    m.ry(Math.atan2(dx, dz)).rx(Math.acos(clamp(dy, -1, 1)));
    return m;
  },
  // Gitterfläche aus Punkten P[k][i] (k Reihen, i Spalten). Normalen aus Differenzen, nach außen (outFn) orientiert.
  grid(m, P, wrap, outFn, uvFn, rowCols) {
    const R = P.length, Cn = P[0].length;
    const at = (k, i) => { k = clamp(k, 0, R - 1); if (wrap) i = (i + Cn) % Cn; else i = clamp(i, 0, Cn - 1); return P[k][i]; };
    const N = [];
    for (let k = 0; k < R; k++) {
      const row = [];
      for (let i = 0; i < Cn; i++) {
        const a = at(k, i + 1), b = at(k, i - 1), c = at(k + 1, i), d = at(k - 1, i);
        const du = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dv = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
        let n = V3.cross(dv, du); const l = Math.hypot(n[0], n[1], n[2]);
        const o = outFn(k, i, P[k][i]);
        if (l < 1e-6) n = V3.norm(o); else { n = [n[0] / l, n[1] / l, n[2] / l]; if (V3.dot(n, o) < 0) n = [-n[0], -n[1], -n[2]]; }
        row.push(n);
      }
      N.push(row);
    }
    const cols = wrap ? Cn : Cn - 1;
    for (let k = 0; k < R - 1; k++) for (let i = 0; i < cols; i++) {
      const i1 = (i + 1) % Cn;
      const iu = i1 === 0 ? Cn : i1; // Naht: UV läuft weiter
      const q = [[k, i, i], [k, i1, iu], [k + 1, i1, iu], [k + 1, i, i]];
      const vtx = (j) => { const [kk, ii, uu] = q[j]; const p = P[kk][ii], n = N[kk][ii]; const uv = uvFn(kk, uu); m.v(p[0], p[1], p[2], n[0], n[1], n[2], uv[0], uv[1], 1, rowCols ? rowCols[kk] : null); };
      vtx(0); vtx(2); vtx(1); vtx(0); vtx(3); vtx(2);
    }
    return m;
  },
  // Glatter, verrauschter Ellipsoid-Klumpen (weiche Normalen). o: {seg, rings, noise, freq, seed, hemi, fn(x,y,z)->Faktor, uv}
  blob(m, rx, ry, rz, o = {}) {
    const seg = o.seg || 14, rings = o.rings || 10, nz = o.noise || 0, fq = o.freq || 1.6, seed = o.seed || 1, fn = o.fn;
    const P = [];
    for (let k = 0; k <= rings; k++) {
      const th = (o.hemi ? 0.5 + 0.5 * k / rings : k / rings) * Math.PI, row = [];
      for (let i = 0; i < seg; i++) {
        const ph = i / seg * TAU;
        const x = Math.sin(th) * Math.cos(ph), y = -Math.cos(th), z = Math.sin(th) * Math.sin(ph);
        let f = 1;
        if (nz) f += (fbm3(x * fq + 7.3, y * fq + 1.1, z * fq + 3.7, seed, 3) - 0.5) * nz;
        if (fn) f *= fn(x, y, z);
        row.push([x * rx * f, y * ry * f, z * rz * f]);
      }
      P.push(row);
    }
    const per = TAU * (rx + rz) * 0.5 * (o.uv || 1), hh = Math.PI * ry * (o.uv || 1);
    return BS1.grid(m, P, true, (k, i, p) => [p[0] / rx, p[1] / ry, p[2] / rz], (k, i) => [i / seg * per, k / rings * hh]);
  },
  // Verrauschte Röhre entlang eines Pfades (Äste, Wurzeln, Beine). r: Zahl|(t)=>r. o: {noise, freq, seed, caps, flat (Querschnitt-Abplattung [sx, sy])}
  gtube(m, pts, r, seg = 8, o = {}) {
    const n = pts.length; if (n < 2) return m;
    const rad = (k) => (typeof r === 'function' ? r(k / (n - 1)) : r);
    const T = [];
    for (let k = 0; k < n; k++) { const a = pts[Math.max(0, k - 1)], b = pts[Math.min(n - 1, k + 1)]; T.push(V3.norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]])); }
    let up = Math.abs(T[0][1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let nn = V3.norm(V3.cross(up, T[0]));
    const NN = [], BB = [];
    for (let k = 0; k < n; k++) {
      if (k > 0) nn = V3.norm(V3.cross(T[k], V3.cross(nn, T[k])));
      NN.push(nn); BB.push(V3.norm(V3.cross(T[k], nn)));
    }
    const nz = o.noise || 0, fq = o.freq || 2.2, seed = o.seed || 3, fx = o.flat ? o.flat[0] : 1, fy = o.flat ? o.flat[1] : 1;
    const P = [];
    let len = 0; const L = [0];
    for (let k = 1; k < n; k++) { len += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1], pts[k][2] - pts[k - 1][2]); L.push(len); }
    for (let k = 0; k < n; k++) {
      const row = [], R0 = rad(k), p = pts[k], Nv = NN[k], Bv = BB[k];
      for (let i = 0; i < seg; i++) {
        const a = i / seg * TAU, c = Math.cos(a) * fx, s2 = Math.sin(a) * fy;
        let f = 1; if (nz) f += (noise3(Math.cos(a) * 1.3 + 5, L[k] * fq, Math.sin(a) * 1.3, seed) - 0.5) * nz;
        const R = R0 * f;
        row.push([p[0] + (Nv[0] * c + Bv[0] * s2) * R, p[1] + (Nv[1] * c + Bv[1] * s2) * R, p[2] + (Nv[2] * c + Bv[2] * s2) * R]);
      }
      P.push(row);
    }
    const circ = TAU * Math.max(rad(0), rad(n - 1), 0.05);
    // Farbverlauf entlang des Pfades: o.col0 → o.col1 ab o.colAt (0..1)
    let rc = null;
    if (o.col1) { const c0 = o.col0 ? hexRGB(o.col0) : m.col, c1 = hexRGB(o.col1), at = o.colAt ?? 0.5; rc = []; for (let k = 0; k < n; k++) rc.push(mixRGB(c0, c1, smooth(clamp((k / (n - 1) - at) / Math.max(0.01, 1 - at), 0, 1)))); }
    BS1.grid(m, P, true, (k, i, q) => [q[0] - pts[k][0], q[1] - pts[k][1], q[2] - pts[k][2]], (k, i) => [i / seg * circ, L[k]], rc);
    if (o.caps !== false) for (const [k, sg] of [[0, -1], [n - 1, 1]]) {
      if (rad(k) < 0.004) continue;
      const p = pts[k], t = T[k], row = P[k], cc = rc ? rc[k] : null;
      for (let i = 0; i < seg; i++) { const a = row[i], b = row[(i + 1) % seg]; m.v(p[0], p[1], p[2], t[0] * sg, t[1] * sg, t[2] * sg, 0.5, 0.5, 1, cc); m.v(a[0], a[1], a[2], t[0] * sg, t[1] * sg, t[2] * sg, 0, 0, 1, cc); m.v(b[0], b[1], b[2], t[0] * sg, t[1] * sg, t[2] * sg, 1, 0, 1, cc); }
    }
    return m;
  },
  // Gebogener Pfad von a nach b (Bogen 'bend' entlang Richtung 'side', Wackeln 'wob')
  path(a, b, n = 6, o = {}) {
    const out = [], bend = o.bend || 0, side = o.side || [0, 1, 0], wob = o.wob || 0, seed = o.seed || 1;
    for (let k = 0; k < n; k++) {
      const t = k / (n - 1), s = Math.sin(t * Math.PI);
      const w = wob ? [(hash3(k, seed, 1) - 0.5) * wob * s, (hash3(k, seed, 2) - 0.5) * wob * s, (hash3(k, seed, 3) - 0.5) * wob * s] : [0, 0, 0];
      out.push([lerp(a[0], b[0], t) + side[0] * bend * s + w[0], lerp(a[1], b[1], t) + side[1] * bend * s + w[1], lerp(a[2], b[2], t) + side[2] * bend * s + w[2]]);
    }
    return out;
  },
  // Dorn/Stachel: Kegel von p in Richtung d
  thorn(m, p, d, len, r, seg = 6) { m.save().t(p[0], p[1], p[2]); BS1.alignY(m, d[0], d[1], d[2]); m.cyl(r, 0.0001, len, seg, { caps: true }); m.restore(); return m; },
  // gebogener Dorn (Kralle): Röhre mit Spitze
  claw(m, p, d, len, r, curl = 0.3, seg = 6, up = [0, 1, 0], o = {}) {
    const dd = V3.norm(d); let side = V3.cross(dd, V3.cross(up, dd)); side = Math.hypot(side[0], side[1], side[2]) < 1e-4 ? [0, 0, 1] : V3.norm(side);
    const pts = [];
    for (let k = 0; k <= 6; k++) { const t = k / 6; pts.push([p[0] + dd[0] * len * t + side[0] * curl * len * t * t, p[1] + dd[1] * len * t + side[1] * curl * len * t * t, p[2] + dd[2] * len * t + side[2] * curl * len * t * t]); }
    return BS1.gtube(m, pts, (t) => r * Math.max(0.02, 1 - Math.pow(t, 1.3)), seg, Object.assign({ caps: true }, o));
  },
  // hängende Strähne (Moos, Ranken): Karte nach unten, Wind an der Spitze
  strand(m, p, len, w, ry = 0, lean = 0.1) { m.save().t(p[0], p[1], p[2]).ry(ry).rz(Math.PI).rx(lean); m.card(w, len, { bend: len * 0.15, windTop: 0.9 }); m.restore(); return m; },
  // Laubbüschel aus vielen kleinen, spitzen Blättern (Rauten) um einen Klumpen; Normalen nach außen, Wind an den Spitzen.
  // o: {sy, size, col2 (zweiter Farbton), seed, wind, inner (dunkler Füllklumpen), spread}
  leaves(m, r, n, o = {}) {
    const seed = o.seed || 1, sy = o.sy || 0.8, sz = o.size || 0.22, c0 = m.col, c1 = o.col2 ? hexRGB(o.col2) : [c0[0] * 1.3, c0[1] * 1.25, c0[2] * 1.1], wd = o.wind ?? 0.8;
    if (o.inner !== false) { const sv = m.col; m.col = [c0[0] * 0.55, c0[1] * 0.6, c0[2] * 0.55]; BS1.blob(m, r * 0.78, r * 0.78 * sy, r * 0.78, { noise: 0.5, seed: seed + 3, seg: 10, rings: 6 }); m.col = sv; }
    for (let i = 0; i < n; i++) {
      const u = hash3(i, seed, 1), v = hash3(i, seed, 2), w = hash3(i, seed, 3), q = hash3(i, seed, 4);
      const th = u * TAU, cph = 1 - 2 * (0.08 + v * 0.84), sph = Math.sqrt(1 - cph * cph), rr = r * (0.82 + w * 0.3);
      const nrm = V3.norm([sph * Math.cos(th), cph / sy, sph * Math.sin(th)]);
      const c = [sph * Math.cos(th) * rr, cph * rr * sy, sph * Math.sin(th) * rr];
      // Tangente: grob nach unten/außen hängend, zufällig gedreht
      let tg = V3.cross(nrm, [Math.cos(q * TAU), 0.3, Math.sin(q * TAU)]); if (Math.hypot(tg[0], tg[1], tg[2]) < 1e-3) tg = [1, 0, 0]; tg = V3.norm(tg);
      const bi = V3.norm(V3.cross(nrm, tg));
      const L = sz * (0.75 + w * 0.5), W = L * 0.42, bend = L * 0.25;
      const base = [c[0] - tg[0] * L * 0.5, c[1] - tg[1] * L * 0.5, c[2] - tg[2] * L * 0.5];
      const tip = [c[0] + tg[0] * L * 0.5 + nrm[0] * bend, c[1] + tg[1] * L * 0.5 + nrm[1] * bend, c[2] + tg[2] * L * 0.5 + nrm[2] * bend];
      const lf = [c[0] + bi[0] * W * 0.5 + nrm[0] * bend * 0.4, c[1] + bi[1] * W * 0.5 + nrm[1] * bend * 0.4, c[2] + bi[2] * W * 0.5 + nrm[2] * bend * 0.4];
      const rt = [c[0] - bi[0] * W * 0.5 + nrm[0] * bend * 0.4, c[1] - bi[1] * W * 0.5 + nrm[1] * bend * 0.4, c[2] - bi[2] * W * 0.5 + nrm[2] * bend * 0.4];
      const f = 0.78 + hash3(i, seed, 6) * 0.4, mx2 = hash3(i, seed, 7);
      const col = [lerp(c0[0], c1[0], mx2) * f, lerp(c0[1], c1[1], mx2) * f, lerp(c0[2], c1[2], mx2) * f];
      const ao = 0.55 + 0.45 * clamp((cph + 1) / 2 + 0.2, 0, 1);
      const V = (p, uu, vv, wn) => m.v(p[0], p[1], p[2], nrm[0], nrm[1], nrm[2], uu, vv, ao, col, wn * wd);
      V(base, 0.1, 0, 0.3); V(lf, 0, 0.25, 0.7); V(tip, 0.1, 0.5, 1); V(base, 0.1, 0, 0.3); V(tip, 0.1, 0.5, 1); V(rt, 0.2, 0.25, 0.7);
    }
    return m;
  },
  // Konsolenpilz (Baumschwamm)
  fungus(m, p, r, ry, col = '#e0b878', col2 = '#b0703a') { m.save().t(p[0], p[1], p[2]).ry(ry); m.color(col2).mat('smooth'); m.save().s(1, 0.28, 1); m.sphere(r, { seg: 10, rings: 4, hemi: true }); m.restore(); m.color(col); m.save().t(0, 0.012, 0).s(0.82, 0.22, 0.82); m.sphere(r, { seg: 10, rings: 3, hemi: true }); m.restore(); m.restore(); return m; },
  // Farbe als Hex aus RGB 0..1
  hex(c) { return '#' + c.map((v) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0')).join(''); },
  mix(a, b, t) { return BS1.hex(mixRGB(hexRGB(a), hexRGB(b), t)); },

  // ---------- Animationshelfer ----------
  seg(p, a, b) { return clamp((p - a) / (b - a), 0, 1); },
  // Zustand des Bosses für ANIMS (rig.ent wird beim Erzeugen gesetzt; Zwischensequenz-Schauspieler ohne ent → Ruhe)
  st(rig) {
    const e = rig.ent, D = e && e.data;
    return { e, ph: D ? D.b1ph || 0 : 0, act: D && D.b1a ? D.b1a : null, intro: D && D.b1intro ? D.b1intro : null, rage: e ? clamp(1 - e.hp / e.maxHp, 0, 1) : 0 };
  },
  // Fortschritt einer erkannten Aktion (0..1)
  actP(a) { return a ? clamp(a.t / a.dur, 0, 1) : 0; },

  // ---------- Boss-Instanzen ----------
  cfg: {},
  // Registriert Modell + Instanzlogik. cfg: {def:()=>rigDef, deathSlow, fx(e,dt), draw(e,R), init(e), death(e, d0, d1), light:[r,g,b]}
  boss(id, cfg) {
    const key = 'boss_' + id;
    BS1.cfg[key] = cfg;
    ENEMY_MODELS[key] = cfg.def;
    const E = ENEMIES[key];
    if (!E) return;
    const prev = E.init;
    E.init = (e) => { if (prev) prev(e); BS1.attach(e, cfg); };
  },
  attach(e, cfg) {
    e.rig.ent = e; e.b1cfg = cfg; e._b1cd = {};
    const baseUpdate = e.update, baseDraw = e.draw;
    e.update = function (dt) {
      if (!this.alive) {
        const d0 = this.deadT, sl = cfg.deathSlow || 0.4;
        baseUpdate.call(this, dt * sl);
        if (!this.remove) this.animateE(dt * sl, 0);
        if (cfg.death) cfg.death(this, d0, this.deadT, dt);
        return;
      }
      baseUpdate.call(this, dt);
      BS1.tick(this, dt);
      if (cfg.fx && this.alive) cfg.fx(this, dt);
    };
    e.draw = function (R) {
      baseDraw.call(this, R);
      if (cfg.draw) cfg.draw(this, R);
    };
    if (cfg.init) cfg.init(e);
  },
  // Angriffe erkennen (Abklingzeiten springen hoch), Aktions-Zeitgeber, Phase glätten
  tick(e, dt) {
    const D = e.data, cds = D.cds, prev = e._b1cd;
    if (cds) for (const k in cds) {
      const v = cds[k], pv = prev[k];
      if (pv === undefined ? v > 0.5 : v > pv + 0.5) {
        let id = null; for (const a of BS1.ATK_IDS) if (k.startsWith(a)) { id = a; break; }
        if (id) { D.b1a = { id, t: 0, dur: Math.max(0.4, D.busy || 1) }; if (e.b1cfg.onAct) e.b1cfg.onAct(e, id); }
      }
      prev[k] = v;
    }
    if (D.b1a) { D.b1a.t += dt; if (D.b1a.t > D.b1a.dur) D.b1a = null; }
    const ph = D.phase || 0;
    D.b1ph = D.b1ph === undefined ? ph : D.b1ph + clamp(ph - D.b1ph, -dt * 0.7, dt * 0.7);
    if (D.b1intro) { const I = D.b1intro; I.t += dt; if (I.tick) I.tick(e, dt, I); }
  },
  // Zwischensequenz-Steuerung: e.data.b1intro = {kind, t, dur, tick}
  intro(e, kind, dur, tick) { e.data.b1intro = { kind, t: 0, dur, tick }; return e.data.b1intro; },
  introP(I, kind) { return I && I.kind === kind ? clamp(I.t / I.dur, 0, 1) : -1; },
  // Partikel an einer Gelenkposition (nach drawRig gültig)
  bone(e, name, x = 0, y = 0, z = 0) { return boneWorld(e.rig, name, x, y, z); },
};
BS1.ATK_IDS = Object.keys(BOSS_ATTACKS).sort((a, b) => b.length - a.length);
