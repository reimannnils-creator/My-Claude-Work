// Bosse 2–8 (Paket bosses): gemeinsame Helfer (BS2) auf Basis von BS1 aus 48a_b1_0_kern.js:
// Gestenkanäle für Angriffsanimationen, Stoffbahnen mit Wind, Kristallsplitter, Leuchten zur Laufzeit, Standard-Tod/-Schritte.

const BS2 = {
  // Zeitfenster je Angriff: [Ende der Ausholphase, Ende des Zuschlagens] als Anteil der Gesamtdauer
  TIM: { slam: [0.55, 0.7], sweep: [0.5, 0.68], charge: [0.42, 0.78], leap: [0.62, 0.8], volley: [0.1, 0.92], breath: [0.35, 0.88], beam: [0.25, 0.92], rain: [0.12, 0.85],
    summon: [0.12, 0.7], nova: [0.55, 0.7], spin: [0.25, 0.9], spikes: [0.5, 0.66], zone: [0.2, 0.75], teleport: [0.3, 0.7] },
  // Gestenkanäle der laufenden Angriffsaktion (null in Ruhe): wind 0..1 ausholen, hit 0..1 zuschlagen, k 1 → 0 beim Zurückkehren
  ch(S) {
    const a = S.act; if (!a) return null;
    const p = BS1.actP(a), T = BS2.TIM[a.id] || [0.5, 0.7];
    const wind = easeInOut(BS1.seg(p, 0, T[0])), hit = easeOut(BS1.seg(p, T[0], T[1])), rec = easeInOut(BS1.seg(p, Math.min(0.96, T[1] + 0.1), 1));
    return { id: a.id, p, wind, hit, rec, k: 1 - rec, u: Math.sin(p * Math.PI), hold: p > T[0] && p < T[1] + 0.1 };
  },
  // Brüllen aus atkInfo (Phasenwechsel, Auftrittsszene, Nova)
  roar(s) { const a = s.atk; return a && a.kind === 'roar' ? Math.sin(clamp(a.p, 0, 1) * Math.PI) : 0; },
  // Leuchtstärke eines Rig-Teils zur Laufzeit setzen (nur ein Boss pro Szene, Definition wird geteilt)
  em(rig, name, v) { const i = rig.def.idx[name]; if (i !== undefined) rig.def.parts[i].em = v; },
  // Stoffbahn: Gitter aus rows×cols Punkten, fn(k, i) → [x,y,z]; Wind wächst mit der Reihe (wind0..wind1). Beidseitig sichtbar.
  cloth(m, rows, cols, fn, o = {}) {
    const P = [];
    for (let k = 0; k < rows; k++) { const r = []; for (let i = 0; i < cols; i++) r.push(fn(k, i)); P.push(r); }
    const c0 = m.col, c1 = o.col2 ? hexRGB(o.col2) : c0, w0 = o.wind0 ?? 0, w1 = o.wind1 ?? 0.8;
    const nrm = (k, i) => {
      const a = P[Math.min(rows - 1, k + 1)][i], b = P[Math.max(0, k - 1)][i], c = P[k][Math.min(cols - 1, i + 1)], d = P[k][Math.max(0, i - 1)];
      let n = V3.cross([c[0] - d[0], c[1] - d[1], c[2] - d[2]], [a[0] - b[0], a[1] - b[1], a[2] - b[2]]); const l = Math.hypot(n[0], n[1], n[2]) || 1; return [n[0] / l, n[1] / l, n[2] / l];
    };
    const V = (k, i) => {
      const p = P[k][i], n = nrm(k, i), t = k / (rows - 1), band = o.band ? (0.5 + 0.5 * Math.sin(i / (cols - 1) * Math.PI * o.band)) : 0;
      const col = o.col2 ? mixRGB(c0, c1, clamp(o.grad ? t : band, 0, 1)) : null;
      m.v(p[0], p[1], p[2], n[0], n[1], n[2], i / (cols - 1) * (o.uvw || 2), t * (o.uvh || 2), 1 - (o.ao ?? 0.25) * (1 - t), col, lerp(w0, w1, t));
    };
    for (let k = 0; k < rows - 1; k++) for (let i = 0; i < cols - 1; i++) { V(k, i); V(k, i + 1); V(k + 1, i + 1); V(k, i); V(k + 1, i + 1); V(k + 1, i); }
    return m;
  },
  // gefurchtes Drehgewand: prof = [[r, y], …]; folds Falten, amp Tiefe
  flute(m, prof, seg, folds, amp, seed, colA, colB) {
    const P = [], rc = [], ca = hexRGB(colA), cb = hexRGB(colB);
    prof.forEach(([r, y], k) => {
      const row = []; for (let i = 0; i < seg; i++) { const a = i / seg * TAU, f = 1 + Math.sin(a * folds + k * 0.4 + seed) * amp * (0.4 + k / prof.length) + (noise3(Math.cos(a) * 2, k * 0.5, Math.sin(a) * 2, seed) - 0.5) * 0.06; row.push([Math.cos(a) * r * f, y, Math.sin(a) * r * f]); }
      P.push(row); rc.push(mixRGB(ca, cb, k / (prof.length - 1)));
    });
    BS1.grid(m, P, true, (k, i, p) => [p[0], 0.15, p[2]], (k, i) => [i / seg * 4, k * 0.6], rc);
  },
  // Kristallsplitter (sechskantig, spitz) von p in Richtung d
  shard(m, p, d, len, r, seg = 5) { m.save().t(p[0], p[1], p[2]); BS1.alignY(m, d[0], d[1], d[2]); m.cyl(r, r * 0.85, len * 0.7, seg, { caps: false, flat: true }); m.save().t(0, len * 0.7, 0); m.cyl(r * 0.85, 0.0001, len * 0.3, seg, { caps: false, flat: true }); m.restore(); m.restore(); return m; },
  // Punkt auf einer Ellipsoid-Oberseite (Halbachsen rx,ry,rz) über (x,z) – für Leuchtmuster
  top(rx, ry, rz, x, z, k = 1.0) { const q = 1 - (x / rx) ** 2 - (z / rz) ** 2; return [x * k, ry * Math.sqrt(Math.max(0.02, q)) * k, z * k]; },
  // Regenbogenfarbe (h 0..1) als RGB, optional heller (k > 1) für Leuchtendes
  hue(h, k = 1, sat = 0.75) { h = ((h % 1) + 1) % 1; const f = (n) => { const q = (n + h * 6) % 6; return 1 - sat * Math.max(0, Math.min(q, 4 - q, 1)); }; return [Math.min(1.6, f(5) * k), Math.min(1.6, f(3) * k), Math.min(1.6, f(1) * k)]; },
  // Tönung eines Rig-Teils zur Laufzeit setzen (Definition wird geteilt; nur ein Boss pro Szene)
  tint(rig, name, c) { const i = rig.def.idx[name]; if (i !== undefined) { const r = rig.def.parts[i].rgb; r[0] = c[0]; r[1] = c[1]; r[2] = c[2]; } },
  // Rig-Teil verstecken/zeigen (Skalierung)
  show(rig, name, v) { setScl(rig, name, Math.max(0.001, v)); },
  // Tod: normierter Fortschritt 0..1 aus s.dead (verlangsamte Todeszeit bis ca. 1.6)
  dp(s, a, b) { return BS1.seg(s.dead, a, b); },
  // Schritte mit Staub/Beben: Fuß-Gelenknamen [links, rechts], walkPh-Faktor
  steps(e, feet, fac = 0.55, shake = 0.12, vol = 0.7) {
    const sp = Math.floor((e.walkPh * fac) / Math.PI + 0.5);
    if (e._b2step !== undefined && sp !== e._b2step && e.walkAmt > 0.3) {
      const f = BS1.bone(e, feet[sp % 2 ? 1 : 0], 0, 0, 0.2);
      if (f) FXK.dust(f[0], f[1] + 0.1, f[2], 5);
      if (G.player && e.dist(G.player) < 14) G.shake = Math.max(G.shake, shake);
      if (shake > 0.05) AUDIO.play('land', posVol(e) * vol, 0.5);
    }
    e._b2step = sp;
  },
  // Dynamisches Licht an einem Gelenk
  light(e, bone, r, cr, cg, cb, ox = 0, oy = 0, oz = 0, k = 1) { const run = e.run, c = BS1.bone(e, bone, ox, oy, oz); if (run && c) run.dynLights.push([c[0], c[1], c[2], r * k, cr * k, cg * k, cb * k]); },
  // Fade des Leuchtens beim Tod
  deadK(e) { return e.alive ? 1 : 1 - clamp(e.deadT / 1.3, 0, 1); },
};
