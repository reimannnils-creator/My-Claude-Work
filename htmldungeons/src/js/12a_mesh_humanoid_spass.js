// Lustige Kleidungsdetails für Humanoide. Aufruf aus humanoidDef (07_models.js): look.fun = ['schal', { k: 'flicken', col: '#e8a0b8' }, …]
// Jedes Zubehör liefert 1–2 Rig-Teile (Mesh, Elternknochen, Versatz). Meshes werden bei Bedarf einmalig registriert (Farbvarianten = eigene IDs).
// Verfügbar: schal brille flicken loeffel blume glocken knoepfe baer pilz socken
// Kontext c: { sc, hsF, torsoH, leg, B, fullHelm, hatLike, hood, armor, robe }

function funEnsure(id, fn) { if (!MESHES[id]) regMesh(id, fn); return id; }
const funKey = (...a) => a.map((v) => String(v || '').replace('#', '')).join('_');
function funHeart(r) { const pts = []; for (let i = 0; i < 22; i++) { const t = i / 22 * TAU; pts.push([r * 16 * Math.pow(Math.sin(t), 3) / 16, r * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16 - r * 0.1]); } return pts; }

const FUN_DEF = {
  // ---- Strickschal mit Streifen, wehenden Enden und Quasten ----
  schal(c, o) {
    if (c.robe && !o.force) return null;
    const a = o.col || '#d8483c', b = o.col2 || '#f4ecd8', R = 0.15 + (c.B.bw - 0.6) * 0.16;
    const ring = funEnsure('hf_schal_' + funKey(a, b, R.toFixed(2)), (m) => {
      m.mat('fabric'); const ys = [-0.046, 0, 0.046];
      ys.forEach((y, i) => { m.color(i === 1 ? b : a); m.save().t(0, y, 0).s(1, 0.9, 1); m.torus(R, 0.05, 18, 7); m.restore(); });
      m.color(a); m.save().t(R * 0.6, -0.02, R * 0.9).rz(0.2); m.sphere(0.06, { seg: 8, rings: 5 }); m.restore(); // Knoten vorn rechts
    });
    const tail = funEnsure('hf_schal_end_' + funKey(a, b), (m) => {
      m.mat('fabric'); m.wind(0.8); m.save().s(1, -1, 1);
      m.color(a); m.card(0.1, 0.4, { windTop: 0.9, bend: 0.02 });
      m.color(b); for (const d of [0.08, 0.15, 0.3]) { m.save().t(0, d, 0.004); m.card(0.1, 0.04, { windTop: 0.9 }); m.restore(); }
      m.color(b); for (const x of [-0.035, 0, 0.035]) { m.save().t(x, 0.4, 0); m.cyl(0.008, 0.004, 0.065, 5); m.restore(); }
      m.restore();
    });
    const sc = c.sc, zf = (typeof humTorsoZ === 'function' ? humTorsoZ(c.B, c.torsoH - 0.12) : 0.17);
    return [
      { n: 'fun_schal', p: 'torso', piv: [0, (c.torsoH - 0.015) * sc, 0.005 * sc], mesh: ring, ms: sc },
      { n: 'fun_schal_e', p: 'torso', piv: [R * 0.7 * sc, (c.torsoH - 0.05) * sc, (zf + 0.03) * sc], mesh: tail, ms: sc, mr: [0.05, 0.1, -0.06] },
    ];
  },
  // ---- Taucherbrille auf der Stirn (nur ohne Hut/Helm/Kapuze) ----
  brille(c, o) {
    if (c.hatLike || c.fullHelm || c.hood) return null;
    const brass = o.col || '#c89a3c', strap = o.col2 || '#5a3a22', glass = o.glass || '#8fe8ff';
    const id = funEnsure('hf_brille_' + funKey(brass, strap, glass), (m) => {
      m.color(strap).mat('leather');
      const pts = []; for (let i = 0; i <= 24; i++) pts.push(humHP(-Math.PI + i * (TAU / 24), 0.66, 1.04));
      m.tube(pts, 0.016, 6, { caps: false });
      for (const sx of [-1, 1]) {
        const f = humFace(sx * 0.42, 0.66, 0.03);
        m.save().t(f.p[0], f.p[1], f.p[2]).ry(f.ry).rx(f.rx).rx(Math.PI / 2);
        m.color(brass).mat('gold'); m.torus(0.066, 0.017, 16, 6);
        m.color(glass, 0.5).mat('crystal'); m.save().t(0, 0.004, 0); m.disc(0.06, 14); m.restore();
        m.color('#ffffff', 0.8).mat(-1); m.save().t(-0.02, 0.012, -0.02); m.sphere(0.009, { seg: 5, rings: 3 }); m.restore();
        m.restore();
      }
      const f0 = humFace(0, 0.66, 0.035); m.color(brass).mat('gold'); m.save().t(f0.p[0], f0.p[1], f0.p[2]).ry(f0.ry).rx(f0.rx); m.box(0.075, 0.016, 0.016, { bevel: 0.005 }); m.restore();
    });
    return { n: 'fun_brille', p: 'head', mesh: id, ms: c.hsF };
  },
  // ---- Herz-Flicken auf Knie und Ellbogen ----
  flicken(c, o) {
    const col = o.col || '#e8708c', col2 = o.col2 || '#f4ecd8', sc = c.sc, lw = c.B.lw, aw = c.B.aw;
    const patch = funEnsure('hf_flick_' + funKey(col, col2), (m) => {
      m.color(col).mat('fabric'); m.extrude(funHeart(0.06), 0.014);
      m.color(col2).mat('rope'); const poly = funHeart(0.066);
      for (let i = 0; i < poly.length; i += 2) { const p = poly[i]; m.save().t(p[0], p[1], 0.006).rz(Math.atan2(p[1], p[0]) + Math.PI / 2); m.box(0.014, 0.004, 0.004); m.restore(); }
    });
    return [
      { n: 'fun_flick1', p: 'shinR', piv: [0.005 * sc, -0.07 * sc, (lw * 0.5 + 0.012) * sc], mesh: patch, ms: sc * 0.9, mr: [0, 0, 0.25] },
      { n: 'fun_flick2', p: 'elbowL', piv: [0, -0.07 * sc, (aw * 0.5 + 0.01) * sc], mesh: patch, ms: sc * 0.8, mr: [0, 0, -0.3] },
    ];
  },
  // ---- Kochlöffel in der Gesäßtasche ----
  loeffel(c, o) {
    const w = o.col || '#b98a52', sc = c.sc;
    const id = funEnsure('hf_loeffel_' + funKey(w), (m) => {
      m.color(w).mat('wood'); m.cyl(0.013, 0.02, 0.34, 7);
      m.save().t(0, 0.36, 0).s(1, 0.5, 0.75); m.sphere(0.058, { seg: 10, rings: 7 }); m.restore();
      m.color(w).mat('wood'); m.color('#8a6236'); m.save().t(0, 0.376, 0.004).s(1, 0.3, 0.7); m.disc(0.04, 10); m.restore();
    });
    return { n: 'fun_loeffel', p: 'torso', piv: [0.12 * sc * (c.B.bw / 0.6), 0.1 * sc, -(c.B.bd / 2 + 0.015) * sc], mesh: id, ms: sc * 0.95, mr: [-0.35, 0, -0.32] };
  },
  // ---- Gänseblümchen hinter dem Ohr ----
  blume(c, o) {
    if (c.hood || c.fullHelm) return null;
    const pet = o.col || '#fff8ee', cen = o.col2 || '#ffcc33';
    const id = funEnsure('hf_blume_' + funKey(pet, cen), (m) => {
      m.color(cen, 0.15).mat('smooth'); m.save().t(0, 0, 0.014); m.sphere(0.02, { seg: 8, rings: 5, sy: 0.7 }); m.restore();
      m.color(pet).mat('fabric'); for (let i = 0; i < 9; i++) { m.save().rz(i / 9 * TAU).t(0, 0.04, 0.003).s(0.55, 1, 0.3); m.sphere(0.024, { seg: 7, rings: 5 }); m.restore(); }
      m.color('#4f9a3a').mat('leaf'); m.save().t(0, -0.03, -0.01).rz(0.6); m.card(0.04, 0.06); m.restore();
    });
    const f = humFace(1.15 * (o.side || 1), 0.38, 0.055);
    return { n: 'fun_blume', p: 'head', piv: [f.p[0] * c.hsF, f.p[1] * c.hsF, f.p[2] * c.hsF], mesh: id, ms: c.hsF * 1.1, mr: [f.rx, f.ry, 0.2] };
  },
  // ---- Glöckchen an den Schuhspitzen ----
  glocken(c, o) {
    const g = o.col || '#e8c040', sc = c.sc;
    const id = funEnsure('hf_glocke_' + funKey(g), (m) => {
      m.color(g).mat('gold'); m.sphere(0.03, { seg: 9, rings: 6 });
      m.color('#3a2a10').mat(-1); m.save().t(0, -0.022, 0.018); m.s(1.6, 0.35, 0.4); m.sphere(0.012, { seg: 5, rings: 3 }); m.restore();
      m.color(g).mat('gold'); m.save().t(0, 0.035, 0); m.torus(0.011, 0.004, 8, 4); m.restore();
    });
    return ['L', 'R'].map((S) => ({ n: 'fun_glocke' + S, p: 'foot' + S, piv: [0, 0.055 * sc, 0.17 * sc], mesh: id, ms: sc }));
  },
  // ---- Riesenknöpfe auf der Brust ----
  knoepfe(c, o) {
    if (c.armor) return null;
    const cols = o.cols || ['#e2483c', '#f0c040', '#3ac0b0'], sc = c.sc, out = [];
    [0.6, 0.43, 0.26].forEach((y, i) => {
      const id = funEnsure('hf_knopf_' + funKey(cols[i % cols.length]), (m) => {
        m.color(cols[i % cols.length]).mat('smooth'); m.rx(Math.PI / 2); m.cyl(0.04, 0.04, 0.016, 14);
        m.color('#2a1a10').mat(-1); for (const [x, z] of [[-0.012, -0.012], [0.012, -0.012], [-0.012, 0.012], [0.012, 0.012]]) { m.save().t(x, 0.0085, z); m.sphere(0.006, { seg: 5, rings: 3 }); m.restore(); }
      });
      const zf = (typeof humTorsoZ === 'function' ? humTorsoZ(c.B, y) : 0.15);
      out.push({ n: 'fun_knopf' + i, p: 'torso', piv: [0, y * sc, (zf + 0.006) * sc], mesh: id, ms: sc });
    });
    return out;
  },
  // ---- Plüschbär am Gürtel ----
  baer(c, o) {
    const fur = o.col || '#b9803f', sc = c.sc;
    const id = funEnsure('hf_baer_' + funKey(fur), (m) => {
      m.color('#8a6a40').mat('rope'); m.tube([[0, 0.06, 0], [0, 0.0, 0.004], [0, -0.05, 0]], 0.005, 4, { caps: false });
      m.wind(0.25);
      m.color(fur).mat('fur'); m.save().t(0, -0.1, 0); m.sphere(0.042, { seg: 9, rings: 6, sy: 1.15 }); m.restore();
      m.save().t(0, -0.17, 0.005); m.sphere(0.036, { seg: 9, rings: 6 }); m.restore();
      for (const sx of [-1, 1]) {
        m.save().t(sx * 0.026, -0.2, 0.0); m.sphere(0.015, { seg: 6, rings: 4 }); m.restore();
        m.save().t(sx * 0.047, -0.1, 0.008).rz(-sx * 0.5); m.sphere(0.017, { seg: 6, rings: 4, sy: 1.5 }); m.restore();
        m.save().t(sx * 0.024, -0.145, 0.012); m.sphere(0.02, { seg: 6, rings: 4, sy: 1.4 }); m.restore();
      }
      m.color('#e8d0a8').mat('fur'); m.save().t(0, -0.168, 0.034); m.sphere(0.017, { seg: 7, rings: 4 }); m.restore();
      m.color('#1a1008').mat(-1); for (const sx of [-1, 1]) { m.save().t(sx * 0.014, -0.162, 0.034); m.sphere(0.006, { seg: 5, rings: 3 }); m.restore(); }
      m.save().t(0, -0.17, 0.05); m.sphere(0.006, { seg: 5, rings: 3 }); m.restore();
    });
    return { n: 'fun_baer', p: 'torso', piv: [-(c.B.bw / 2 + 0.01) * sc, 0.07 * sc, 0.02 * sc], mesh: id, ms: sc };
  },
  // ---- Fliegenpilz-Anstecker auf der Schulter ----
  pilz(c, o) {
    const cap = o.col || '#d8382c', sc = c.sc;
    const id = funEnsure('hf_pilz_' + funKey(cap), (m) => {
      m.color('#f2ead8').mat('smooth'); m.cyl(0.014, 0.02, 0.05, 7);
      m.color(cap).mat('smooth'); m.save().t(0, 0.04, 0); m.sphere(0.05, { seg: 10, rings: 6, hemi: true, sy: 0.9 }); m.restore();
      m.color('#fff8ee').mat(-1); for (const [x, y, z] of [[0.02, 0.085, 0.01], [-0.022, 0.075, 0.02], [0.0, 0.07, -0.03], [-0.03, 0.06, -0.01]]) { m.save().t(x, y, z); m.sphere(0.009, { seg: 5, rings: 3 }); m.restore(); }
    });
    return { n: 'fun_pilz', p: 'torso', piv: [(c.B.bw / 2 - 0.09) * sc * (o.side || 1), (c.torsoH - 0.015) * sc, 0.03 * sc], mesh: id, ms: sc * 1.1, mr: [0, 0, -0.25 * (o.side || 1)] };
  },
  // ---- Ungleiche Ringelsocken ----
  socken(c, o) {
    const L = o.colL || ['#f0c040', '#3a7ad0'], Rr = o.colR || ['#e8708c', '#4aa860'], sc = c.sc, rad = c.B.lw * 0.5 * 0.92 + 0.012;
    return [['L', L], ['R', Rr]].map(([S, cols]) => ({
      n: 'fun_socke' + S, p: 'shin' + S, piv: [0, -0.2 * sc, 0], ms: sc,
      mesh: funEnsure('hf_socke_' + funKey(cols[0], cols[1], rad.toFixed(2)), (m) => {
        m.mat('fabric'); for (let i = 0; i < 3; i++) { m.color(cols[i % 2]); m.save().t(0, -i * 0.04, 0).s(1, 1, 0.9); m.cyl(rad, rad, 0.034, 12, { caps: false }); m.restore(); }
        m.color(cols[0]); m.save().t(0, 0.034, 0).s(1, 1, 0.9); m.torus(rad, 0.012, 14, 4); m.restore();
      }),
    }));
  },
};

// Eintrittspunkt für humanoidDef
function humFun(list, c) {
  const out = [];
  for (const e of list) {
    const o = typeof e === 'string' ? { k: e } : e, f = FUN_DEF[o.k]; if (!f) continue;
    try { const r = f(c, o); if (r) out.push(...(Array.isArray(r) ? r : [r])); } catch (err) { console.error('Spaßdetail ' + o.k + ': ' + err.message); }
  }
  return out;
}
