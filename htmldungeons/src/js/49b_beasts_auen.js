// Paket enemies_beasts – Auen-Gegner: Zündkäfer, verderbtes Wildschwein, Springspinne, Steinbrecher (Elite).

// =====================================================================
// Zündkäfer: dunkelgrüner Panzerkäfer mit glühendem Leuchtbauch und Faserlunte samt Funken auf dem Rücken.
// =====================================================================
const EB_ZK = { chit: '#1d2717', chit2: '#2b3a20', ely: '#2e4d22', ely2: '#5f8f3a', glow: '#ff8a26', glow2: '#ffe070', band: '#1a1c12' };

regMesh('eb_zk_body', (m) => {
  // Halsschild (Pronotum) mit Randwulst
  m.color(EB_ZK.chit).mat('smooth');
  ebLoft(m, 14, 8, (v) => {
    const z = -0.02 + v * 0.3, k = Math.sin(Math.PI * clamp(0.08 + v * 0.92, 0, 1));
    return { z, y: 0.05 + v * 0.02, rx: 0.2 * Math.pow(k, 0.45) * (1 - v * 0.25), ryT: 0.13 * Math.pow(k, 0.6), ryB: 0.08 * Math.pow(k, 0.6) };
  }, { col: (u, v, p) => { const top = ebSS(0, 0.12, p[1] - 0.05); const rim = ebSS(0.16, 0.19, Math.abs(p[0])); return ebMix(ebMix(hexRGB(EB_ZK.chit), hexRGB(EB_ZK.chit2), top), hexRGB('#3c5a28'), rim * 0.8); } });
  // Hinterleib (Unterseite) mit Segmentbändern
  m.color(EB_ZK.chit);
  ebLoft(m, 14, 10, (v) => {
    const z = -0.62 + v * 0.64, k = Math.sin(Math.PI * clamp(0.04 + v * 0.96, 0, 1));
    return { z, y: -0.02, rx: 0.25 * Math.pow(k, 0.55), ryT: 0.14 * Math.pow(k, 0.5), ryB: 0.11 * Math.pow(k, 0.6) };
  }, { col: (u, v, p) => { const band = (Math.sin(p[2] * 48) > 0.55 && p[1] < -0.04) ? 0.6 : 1; return ebMul(hexRGB(p[1] < -0.05 ? '#3a3020' : EB_ZK.chit), band); } });
  // Hüftansätze
  m.color('#141a10');
  for (const z of [0.18, 0, -0.18]) for (const x of [-0.13, 0.13]) { m.save().t(x, -0.05, z); m.sphere(0.05, { seg: 8, rings: 5 }); m.restore(); }
  // kleine Glutflecken an den Flanken (Hitze im Inneren)
  m.color(EB_ZK.glow, 1.0).mat(-1);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { m.save().t(s * 0.235, -0.02, -0.12 - i * 0.12); ebEllip(m, 0.012, 0.025, 0.035, { seg: 6, rings: 4 }); m.restore(); }
});
// linke Flügeldecke (rechte = gespiegelt); Scharnier vorne an der Mittelnaht
regMesh('eb_zk_ely', (m) => {
  const L = 0.64;
  const f = (u, v) => {
    const w = 0.275 * Math.pow(Math.sin(Math.PI * clamp(0.16 + v * 0.84, 0, 1)), 0.5);
    const h = 0.2 * Math.pow(Math.sin(Math.PI * clamp(0.22 + v * 0.78, 0, 1)), 0.55) + 0.012;
    const a = u * (Math.PI / 2 + 0.42);
    return [-Math.sin(a) * w - 0.004, Math.cos(a) * h, -v * L];
  };
  m.color(EB_ZK.ely).mat('smooth');
  ebSurf(m, 10, 14, f, {
    out: (u, v) => [0, -0.05, -v * L],
    col: (u, v, p) => {
      let c = ebMix(hexRGB(EB_ZK.ely), hexRGB(EB_ZK.ely2), ebSS(0.12, 0.2, p[1]) * 0.7);
      // Rillen längs
      if (Math.sin(u * 34) > 0.75) c = ebMul(c, 0.72);
      // Warnstreifen und glühende Naht
      if (u < 0.05) return [1, 0.55, 0.16, 0.9];
      const stripe = ebSS(0.5, 0.56, u) * (1 - ebSS(0.64, 0.7, u)) * ebSS(0.1, 0.25, v) * (1 - ebSS(0.8, 0.9, v));
      if (stripe > 0.05) return [lerp(c[0], 1.0, stripe), lerp(c[1], 0.5, stripe), lerp(c[2], 0.12, stripe), stripe * 0.55];
      return ebMul(c, 1 - ebSS(0.85, 1, v) * 0.35);
    },
  });
  // Innenseite dunkel (sichtbar beim Aufklappen)
  m.color('#3a1a08', 0.35).mat(-1);
  ebSurf(m, 6, 8, (u, v) => { const p = f(u * 0.98, v); return [p[0] * 0.96, p[1] - 0.012, p[2]]; }, { out: (u, v) => [0, 0.3, -v * L] });
});
// Leuchtbauch: glühende Kugel mit dunklen Chitinringen
regMesh('eb_zk_bulb', (m) => {
  m.color(EB_ZK.glow, 1.3).mat('glow');
  ebSurf(m, 14, 9, (u, v) => {
    const a = u * TAU, th = v * Math.PI;
    return [Math.sin(th) * Math.cos(a) * 0.19, Math.sin(th) * Math.sin(a) * 0.16, -0.02 - (1 - Math.cos(th)) * 0.12];
  }, { out: () => [0, 0, -0.12], col: (u, v) => { const c = ebMix(hexRGB(EB_ZK.glow), hexRGB(EB_ZK.glow2), ebSS(0.4, 1, v)); return [c[0], c[1], c[2], 1.1 + v * 0.9]; } });
  m.color(EB_ZK.band, 0).mat('smooth');
  for (const [z, r] of [[-0.035, 0.175], [-0.1, 0.19], [-0.17, 0.15]]) { m.save().t(0, 0, z).rx(Math.PI / 2).s(1, 1, 0.86); m.torus(r, 0.022, 14, 5); m.restore(); }
});
// Faserlunte: verdrillter Strang mit verkohlter Spitze
regMesh('eb_zk_wick', (m) => {
  const pts = ebBez([0, 0, 0], [0, 0.16, 0.02], [0.05, 0.26, -0.16], 8, [0.07, 0.28, -0.26]);
  m.color('#a07a48').mat('rope');
  for (let k = 0; k < 3; k++) {
    const tw = pts.map((p, i) => { const a = i * 0.9 + k * TAU / 3; return [p[0] + Math.cos(a) * 0.009, p[1] + Math.sin(a) * 0.009 * 0.6, p[2] + Math.sin(a) * 0.009]; });
    m.tube(tw, (t) => 0.013 * (1 - t * 0.3), 5);
  }
  m.color('#2a1a10').mat('smooth');
  m.save().t(0, -0.005, 0); m.cyl(0.035, 0.028, 0.035, 8); m.restore();
  m.color('#1a1210'); m.save().t(0.07, 0.28, -0.26); m.sphere(0.02, { seg: 6, rings: 4 }); m.restore();
});
regMesh('eb_zk_spark', (m) => {
  ebFlame(m, 0.13, 0.09, { cards: 3, k: 4, seed: 2, colB: '#fffbe0', colM: '#ffc040', colT: '#ff5010', em: 2.4 });
  m.color('#fff8d0', 2.5).mat(-1); m.sphere(0.03, { seg: 6, rings: 4 });
});
regMesh('eb_zk_head', (m) => {
  m.color(EB_ZK.chit).mat('smooth');
  m.save().t(0, 0.015, 0.05); ebEllip(m, 0.125, 0.095, 0.11); m.restore();
  m.color('#34502a'); m.save().t(0, 0.06, 0.1); ebEllip(m, 0.085, 0.045, 0.07, { seg: 10, rings: 6 }); m.restore();
  // Facettenaugen
  for (const s of [-1, 1]) { m.save().t(s * 0.1, 0.035, 0.095); ebEye(m, 0.046, { col: '#ffcc30', em: 1.5, glint: false }); m.restore(); }
  // Mundwerkzeuge (Taster)
  m.color('#3a2416');
  for (const s of [-1, 1]) m.tube([[s * 0.04, -0.03, 0.12], [s * 0.05, -0.07, 0.15], [s * 0.035, -0.1, 0.17]], (t) => 0.012 * (1 - t * 0.5), 5);
});
regMesh('eb_zk_mand', (m) => {
  m.color('#3a1d10').mat('smooth');
  m.tube([[0, 0, 0], [-0.03, -0.008, 0.055], [-0.005, -0.012, 0.105], [0.035, -0.01, 0.125]], (t) => 0.024 * (1 - t) + 0.003, 6);
  m.color('#6a3a1a'); m.save().t(-0.02, -0.004, 0.06); m.cone(0.008, 0.03, 4); m.restore();
});
regMesh('eb_zk_ant', (m) => {
  m.color('#24180f').mat('smooth');
  m.tube([[0, 0, 0], [-0.03, 0.07, 0.03]], 0.012, 5);
  m.tube(ebBez([-0.03, 0.07, 0.03], [-0.07, 0.12, 0.1], [-0.12, 0.12, 0.2], 5), (t) => 0.009 - t * 0.003, 5);
  m.color('#c86a20', 0.25);
  for (let i = 0; i < 3; i++) { m.save().t(-0.12 - i * 0.012, 0.12, 0.2 + i * 0.022).rx(0.3); ebEllip(m, 0.026, 0.009, 0.014, { seg: 7, rings: 4 }); m.restore(); }
});
regMesh('eb_zk_fem', (m) => {
  m.color('#1a2214').mat('smooth');
  m.sphere(0.034, { seg: 7, rings: 5 });
  m.tube(ebBez([0, 0, 0], [-0.1, 0.1, 0], [-0.22, 0.12, 0], 5), (t) => 0.036 - t * 0.012, 6);
  m.color('#2e4a22'); m.save().t(-0.22, 0.12, 0); m.sphere(0.028, { seg: 6, rings: 4 }); m.restore();
});
regMesh('eb_zk_tib', (m) => {
  m.color('#1a2214').mat('smooth');
  m.tube(ebBez([0, 0, 0], [-0.03, -0.2, 0], [-0.1, -0.37, 0], 5), (t) => 0.025 - t * 0.01, 6);
  // Dornen
  m.color('#5a3a1a');
  for (let i = 0; i < 3; i++) { const t = 0.3 + i * 0.22; m.save().t(-0.03 - t * 0.06, -0.08 - t * 0.27, 0).rz(-1.9); m.cone(0.008, 0.035, 4); m.restore(); }
  // Fußglieder + Krallen
  m.color('#24301a');
  m.tube([[-0.1, -0.37, 0], [-0.14, -0.4, 0], [-0.19, -0.41, 0]], 0.012, 5);
  m.color('#3a2416'); m.save().t(-0.19, -0.41, 0).rz(0.6); m.cone(0.01, 0.03, 4); m.restore();
});

function ebZuendkaeferDef() {
  const P = [
    { n: 'root', piv: [0, 0.35, 0] },
    { n: 'body', p: 'root', mesh: 'eb_zk_body' },
    { n: 'shellL', p: 'body', piv: [-0.004, 0.09, 0.03], mesh: 'eb_zk_ely' },
    { n: 'shellR', p: 'body', piv: [0.004, 0.09, 0.03], mesh: 'eb_zk_ely', ms: [-1, 1, 1] },
    { n: 'bulb', p: 'body', piv: [0, -0.01, -0.5], mesh: 'eb_zk_bulb' },
    { n: 'bulbHot', p: 'bulb', mesh: 'eb_zk_bulb', ms: 1.07, c: '#fff4c0', em: 1.4 },
    { n: 'wick', p: 'body', piv: [0, 0.2, -0.1], mesh: 'eb_zk_wick' },
    { n: 'spark', p: 'wick', piv: [0.07, 0.29, -0.27], mesh: 'eb_zk_spark' },
    { n: 'head', p: 'root', piv: [0, 0.02, 0.28], mesh: 'eb_zk_head' },
    { n: 'mandL', p: 'head', piv: [-0.05, -0.03, 0.14], mesh: 'eb_zk_mand' },
    { n: 'mandR', p: 'head', piv: [0.05, -0.03, 0.14], mesh: 'eb_zk_mand', ms: [-1, 1, 1] },
    { n: 'antL', p: 'head', piv: [-0.06, 0.07, 0.13], mesh: 'eb_zk_ant' },
    { n: 'antR', p: 'head', piv: [0.06, 0.07, 0.13], mesh: 'eb_zk_ant', ms: [-1, 1, 1] },
  ];
  [0.17, 0, -0.17].forEach((z, i) => {
    for (const sd of [-1, 1]) {
      const L = sd < 0 ? 'L' : 'R', ms = sd < 0 ? 1 : [-1, 1, 1];
      P.push({ n: 'leg' + L + i, p: 'root', piv: [sd * 0.13, -0.05, z], mesh: 'eb_zk_fem', ms });
      P.push({ n: 'shin' + L + i, p: 'leg' + L + i, piv: [sd * 0.22, 0.12, 0], mesh: 'eb_zk_tib', ms });
    }
  });
  return ebDef('eb_beetle', P, { height: 0.75, legs: 3, legBase: [0.55, 0.05, -0.5] });
}
ENEMY_MODELS.zuendkaefer = ebZuendkaeferDef;

// Animation: Sechsbeiner (Dreifußgang), Lunte/Leuchtbauch, Fühler
ANIMS.eb_beetle = (rig, s) => {
  const st = ebSt(rig, s), t = (s.t || 0) + st.seed, w = s.walk || 0, ph = (s.phase || 0) * 1.7;
  const fuse = s.fuse || 0, dead = s.dead || 0, n = rig.def.legs || 3, base = rig.def.legBase || [0.5, 0, -0.5];
  const crouch = ebTo(st, 'cr', fuse > 0 ? 1 : 0, 6);
  for (let i = 0; i < n; i++) for (const sd of [-1, 1]) {
    const L = sd < 0 ? 'L' : 'R', off = ((i + (sd < 0 ? 0 : 1)) % 2) ? Math.PI : 0;
    const swing = base[i] + Math.sin(ph + off) * 0.38 * w;
    const lift = 0.05 + Math.max(0, Math.cos(ph + off)) * 0.4 * w - crouch * 0.18 + (s.air ? 0.4 : 0);
    const knee = 0.05 + crouch * 0.25 + Math.max(0, Math.cos(ph + off)) * 0.2 * w;
    ebArthroLeg(rig, L + i, sd, swing, lift, knee);
  }
  const tremble = fuse > 0 ? Math.sin(t * 60) * 0.012 * (0.4 + fuse) : 0;
  setPos(rig, 'root', tremble, Math.abs(Math.sin(ph * 2)) * 0.02 * w - crouch * 0.07, 0);
  setRot(rig, 'body', Math.sin(t * 2.4) * 0.015 - crouch * 0.05, 0, Math.sin(ph) * 0.03 * w);
  // Flügeldecken heben sich beim Zünden, Leuchtbauch schwillt
  const open = crouch * (0.35 + Math.sin(t * 25) * 0.05 * fuse);
  setRot(rig, 'shellL', -open * 0.5, 0, -open); setRot(rig, 'shellR', -open * 0.5, 0, open);
  const pulse = 1 + Math.sin(t * (3 + fuse * 30)) * (0.03 + fuse * 0.06) + fuse * 0.3;
  setScl(rig, 'bulb', pulse);
  setScl(rig, 'bulbHot', fuse > 0 ? 0.5 + fuse * 0.6 + Math.sin(t * 40) * 0.08 : 0.001);
  setRot(rig, 'wick', Math.sin(t * 1.7) * 0.06 - crouch * 0.15, 0, Math.sin(t * 2.3) * 0.08);
  setScl(rig, 'spark', (0.8 + Math.sin(t * 23) * 0.15 + Math.sin(t * 37) * 0.1) * (1 + fuse * 1.6));
  setRot(rig, 'spark', 0, t * 4, 0);
  // Kopf, Fühler, Mandibeln
  setRot(rig, 'head', Math.sin(t * 1.3) * 0.05 + crouch * 0.12, Math.sin(t * 0.7) * 0.12 * (1 - w), 0);
  setRot(rig, 'antL', Math.sin(t * 3.1) * 0.15 + crouch * 0.4, Math.sin(t * 2.2) * 0.2, 0);
  setRot(rig, 'antR', Math.sin(t * 2.9 + 1) * 0.15 + crouch * 0.4, -Math.sin(t * 2.4 + 1) * 0.2, 0);
  const A = ebAtk(rig, s); const snap = A ? A.wind * (1 - A.strike) : (fuse > 0 ? 0.5 + Math.sin(t * 30) * 0.4 : Math.max(0, Math.sin(t * 1.1)) * 0.15);
  setRot(rig, 'mandL', 0, -snap * 0.6, 0); setRot(rig, 'mandR', 0, snap * 0.6, 0);
  if (A) { setPos(rig, 'root', 0, 0.06 * A.strike * (1 - A.rec), 0.15 * A.strike * (1 - A.rec)); }
  if (s.hurt > 0) { addRot(rig, 'body', -0.2 * s.hurt, 0, 0); addRot(rig, 'head', -0.3 * s.hurt, 0, 0); }
  // Funkenflug an der Lunte
  if (ebFxOk(rig) && !dead) {
    const k = ebEvery(st, 'sp', 3 + fuse * 45);
    if (k > 0) {
      const p = ebWorld(rig, 'spark', 0, 0.04, 0);
      if (p) for (let i = 0; i < k; i++) FX.add({ x: p[0], y: p[1], z: p[2], vx: rnd.range(-1, 1) * (0.6 + fuse * 2), vy: rnd.range(0.6, 2.2) * (1 + fuse), vz: rnd.range(-1, 1) * (0.6 + fuse * 2), life: rnd.range(0.25, 0.6), size: 0.05 + fuse * 0.03, size2: 0.01, col: [1, 0.85, 0.4], col2: [1, 0.35, 0.05], grav: 4, drag: 1.5, shape: 0 });
      if (fuse > 0.3 && rnd() < 0.3 && p) FX.add({ x: p[0], y: p[1] + 0.05, z: p[2], vy: 0.8, life: 0.8, size: 0.12, size2: 0.35, col: [0.35, 0.32, 0.3], add: false, a: 0.4, grav: -0.5, drag: 1 });
    }
    if (fuse > 0) { const p = ebWorld(rig, 'bulb', 0, 0, -0.1); if (p) ebLight(rig, p[0], p[1] + 0.2, p[2], 3 + fuse * 3, 1.4 * fuse, 0.6 * fuse, 0.15 * fuse); }
  }
  // Tod: auf den Rücken, Beine einziehen; nach eigener Zündung verschwunden
  if (dead > 0) {
    const e = rig.ent;
    if (e && e.fuse >= 1) { setScl(rig, 'root', 0.001); return; }
    const d = easeOut(Math.min(dead * 2.2, 1));
    setRot(rig, 'root', 0, 0, Math.PI * d); setPos(rig, 'root', 0, 0.12 * d, 0);
    for (let i = 0; i < n; i++) for (const sd of [-1, 1]) { const L = sd < 0 ? 'L' : 'R'; ebArthroLeg(rig, L + i, sd, base[i] * (1 - d * 0.5) + Math.sin(t * 20 + i) * 0.2 * (1 - Math.min(dead, 1)), 0.6 * d, 1.1 * d); }
  }
};
