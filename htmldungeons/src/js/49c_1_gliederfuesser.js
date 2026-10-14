// Paket enemies: Gliederfüßer und Flieger als echte Mesh-Modelle.
// Spinnen (8 Beine: Springspinne, Höhlenspinne), Glutskorpion, Kristallkäfer, Nachtfalter, Höhlenfledermaus.
// Nutzt den Baukasten aus 49b_0_beast_kit.js (eb*). Animationsarten: 'cs_arthro' (Beinwesen), 'cs_flyer' (Flügelwesen).

// ---------------------------------------------------------------------
// Gemeinsame Beinanimation für Spinnen, Skorpione und Käfer
// Teilnamen (optional vorhanden): head abd shellL/R fangL/R mandL/R antL/R armL/R fingL/R tail1..5 sting, Beine legL0.. shinL0..
// ---------------------------------------------------------------------
ANIMS.cs_arthro = (rig, s) => {
  const d = rig.def, st = ebSt(rig, s), t = (s.t || 0) + st.seed, w = s.walk || 0, ph = (s.phase || 0) * (d.gait || 1.8);
  const A = ebAtk(rig, s), dead = s.dead || 0, n = d.legs, base = d.legBase, air = s.air ? 1 : 0;
  const wind = A ? A.wind * (1 - A.strike) : 0, strike = A ? A.strike * (1 - A.rec) : 0;
  const crouch = ebTo(st, 'cr', (A && A.strike < 0.01 && A.rec < 0.01) ? A.wind : 0, 12);
  const dd = easeOut(Math.min(dead * 2.2, 1));
  for (let i = 0; i < n; i++) for (const sd of [-1, 1]) {
    const L = sd < 0 ? 'L' : 'R', off = ((i + (sd < 0 ? 0 : 1)) & 1) ? Math.PI : 0;
    const sn = Math.sin(ph + off), cs = Math.cos(ph + off);
    let swing = base[i] + sn * (d.stride || 0.3) * w, lift = (d.lift || 0.05) + Math.max(0, cs) * (d.step || 0.35) * w + air * (d.airLift || 0.35);
    let knee = (d.knee || 0.05) + Math.max(0, cs) * 0.2 * w;
    if (i === 0) { lift += (wind * 0.8 - strike * 0.15) * (d.raiseF ?? 1); knee += wind * 0.3 * (d.raiseF ?? 1); swing += (wind * 0.25 - strike * 0.35) * (d.raiseF ?? 1); }
    lift -= crouch * 0.12; knee += crouch * 0.25;
    if (dead > 0) { swing = base[i] * (1 - dd * 0.5) + Math.sin(t * 20 + i) * 0.2 * (1 - Math.min(dead, 1)); lift = 0.7 * dd; knee = 1.1 * dd; }
    setRot(rig, 'leg' + L + i, 0, -sd * swing, sd * lift);
    setRot(rig, 'shin' + L + i, 0, 0, -sd * knee);
  }
  const bob = Math.abs(Math.sin(ph * 2)) * (d.bob || 0.025) * w + Math.sin(t * 2.2) * 0.008;
  setPos(rig, 'root', 0, bob - crouch * (d.crouchY || 0.06) + (dead > 0 ? 0.1 * dd : 0) + (strike * 0.05), (d.lunge || 0.18) * strike - wind * 0.05);
  setRot(rig, 'root', -0.2 * wind * (d.rear ?? 1) + 0.15 * strike, 0, dead > 0 ? Math.PI * dd : Math.sin(ph) * 0.03 * w);
  setRot(rig, 'head', Math.sin(t * 1.3) * 0.05 + crouch * 0.1 - strike * 0.25 + (s.hurt > 0 ? -0.3 * s.hurt : 0), Math.sin(t * 0.8) * 0.1 * (1 - w), 0);
  setRot(rig, 'abd', Math.sin(t * 2.2) * 0.03 - crouch * 0.1 + Math.sin(ph) * 0.04 * w, Math.sin(ph) * 0.07 * w, 0);
  // Giftklauen / Mundwerkzeuge
  const open = A ? wind * 0.6 - strike * 0.4 : Math.max(0, Math.sin(t * 1.1)) * 0.12;
  setRot(rig, 'fangL', 0, 0, -open); setRot(rig, 'fangR', 0, 0, open);
  setRot(rig, 'mandL', 0, -open, 0); setRot(rig, 'mandR', 0, open, 0);
  setRot(rig, 'antL', Math.sin(t * 3.1) * 0.15 + crouch * 0.3, Math.sin(t * 2.2) * 0.2, 0);
  setRot(rig, 'antR', Math.sin(t * 2.9 + 1) * 0.15 + crouch * 0.3, -Math.sin(t * 2.4 + 1) * 0.2, 0);
  // Scheren (Skorpion): Armgelenk + beweglicher Finger
  const snap = A ? (wind * 0.7 - strike * 0.9) : 0.12 + Math.max(0, Math.sin(t * 1.7)) * 0.2;
  for (const sd of [-1, 1]) {
    const L = sd < 0 ? 'L' : 'R';
    setRot(rig, 'arm' + L, -0.05 - wind * 0.45 + strike * 0.35 + Math.sin(t * 1.4 + sd) * 0.04, -sd * (0.25 + wind * 0.2 - strike * 0.3), 0);
    setRot(rig, 'fing' + L, 0, sd * snap * 0.8, 0);
  }
  // Schwanz (Skorpion): Kette aus 5 Gliedern, Stachelstoß beim Angriff
  if (d.tailBase) for (let k = 0; k < d.tailBase.length; k++) {
    const sw = Math.sin(t * 1.6 + k * 0.7) * (0.03 + k * 0.012);
    setRot(rig, 'tail' + (k + 1), d.tailBase[k] + sw - wind * 0.35 + strike * 0.45 + crouch * 0.1 + (dead > 0 ? dd * 0.8 : 0), Math.sin(t * 1.1 + k) * 0.05, 0);
  }
  setScl(rig, 'sting', 1 + wind * 0.2);
  // Flügeldecken (Käfer)
  const lid = wind * 0.28 + Math.max(0, Math.sin(t * 0.9)) * 0.03;
  setRot(rig, 'shellL', 0, 0, -lid); setRot(rig, 'shellR', 0, 0, lid);
  if (s.hurt > 0) addRot(rig, 'root', -0.18 * s.hurt, 0, 0);
};

// ---------------------------------------------------------------------
// SPINNEN
// ---------------------------------------------------------------------
const CS_SP = {
  spring: { rootY: 0.36, col: '#3b2a33', col2: '#7a4a3a', mark: '#d8b060', eye: '#ff3a2a', eyeEm: 1.5, eyeN: 4, fur: 1, len: 1, thick: 1.5, abdR: 0.27, leg: '#33262d', leg2: '#7a5040', venom: '#b0ff40', glow: 0 },
  hoehle: { rootY: 0.46, col: '#27393b', col2: '#4f7f7c', mark: '#8ae8d0', eye: '#40ffc0', eyeEm: 2.0, eyeN: 6, fur: 0, len: 1.3, thick: 1.05, abdR: 0.22, leg: '#1f2e2e', leg2: '#5a9a92', venom: '#70ffe8', glow: 1 },
};

function csSpiderReg(k) {
  const P = CS_SP[k], pre = 'cs_sp_' + k + '_', c1 = hexRGB(P.col), c2 = hexRGB(P.col2), mk = hexRGB(P.mark), L = P.len, T = P.thick;
  regMesh(pre + 'abd', (m) => {
    const prof = (v) => {
      const e = Math.pow(Math.sin(Math.PI * Math.pow(clamp(v, 0.001, 0.999), 0.72)), 0.55);
      return { z: -0.72 + v * 0.66, y: 0.1 + 0.03 * e, rx: P.abdR * e, ryT: P.abdR * 1.08 * e, ryB: P.abdR * 0.85 * e };
    };
    m.color(P.col).mat('smooth');
    ebLoft(m, 16, 12, prof, {
      col: (u, v, p) => {
        const top = ebSS(0.15, 0.95, Math.cos(u * TAU));
        let c = ebMix(c1, c2, top * 0.55 + ebBlot(p, 6, 3) * 0.45);
        const ch = Math.sin(v * 18 + Math.abs(Math.sin(u * TAU)) * 5);
        if (top > 0.45 && ch > 0.5 && v > 0.12 && v < 0.88) c = ebMix(c, mk, 0.75 * top);
        if (P.glow && top > 0.3 && Math.sin(v * 26) * Math.sin(u * TAU * 4) > 0.82) return [mk[0], mk[1], mk[2], 1.6];
        if (Math.cos(u * TAU) < -0.5) c = ebMul(c, 0.7);
        return c;
      },
    });
    if (P.fur) ebFur(m, ebLoftF(prof), 110, { seed: 5, w: [0.04, 0.075], h: [0.06, 0.12], out: (u, v) => [0, 0.1, prof(v).z], wind: 0.2,
      where: (u, v, p, n) => n[1] > -0.1, dir: (u, v, p, n) => [n[0] * 0.5, n[1] * 0.5, -0.8], col: (u, v, p) => [ebMul(c1, 0.9), ebMix(c2, mk, 0.35)] });
    // Spinnwarzen
    m.color(P.leg).mat('smooth');
    for (const s2 of [-1, 1]) { m.save().t(s2 * 0.04, 0.07, -0.75); ebEllip(m, 0.03, 0.03, 0.05, { seg: 6, rings: 4 }); m.restore(); }
  });
  regMesh(pre + 'head', (m) => {
    m.color(P.col).mat('smooth');
    ebLoft(m, 14, 9, (v) => {
      const e = Math.pow(Math.sin(Math.PI * clamp(0.06 + v * 0.94, 0, 1)), 0.5);
      return { z: -0.06 + v * 0.38, y: 0.06 + 0.04 * Math.sin(Math.PI * v), rx: 0.19 * e, ryT: 0.14 * e, ryB: 0.09 * e };
    }, { col: (u, v, p) => ebMix(c1, c2, ebSS(0.2, 1, Math.cos(u * TAU)) * 0.4 + ebBlot(p, 7, 5) * 0.3) });
    // Rückenmarke
    m.color(P.mark, P.glow ? 0.6 : 0).mat(-1); m.save().t(0, 0.168, 0.06).rx(-0.15); ebEllip(m, 0.04, 0.012, 0.07, { seg: 7, rings: 4 }); m.restore();
    // Augen: ein grosses Paar vorn, kleinere dahinter
    const E = P.eyeN === 4 ? [[0.062, 0.105, 0.3, 0.05], [0.12, 0.125, 0.26, 0.034], [0.085, 0.17, 0.2, 0.03], [0.05, 0.14, 0.31, 0.02]]
      : [[0.05, 0.12, 0.305, 0.03], [0.09, 0.135, 0.27, 0.027], [0.065, 0.17, 0.22, 0.025]];
    for (const e of E) for (const s2 of [-1, 1]) { m.save().t(s2 * e[0], e[1], e[2]); ebEye(m, e[3], { col: P.eye, em: P.eyeEm, glint: false, seg: 8 }); m.restore(); }
    // Kiefertaster
    m.color(P.leg2).mat('smooth');
    for (const s2 of [-1, 1]) m.tube([[s2 * 0.11, 0.02, 0.28], [s2 * 0.15, -0.03, 0.34], [s2 * 0.12, -0.1, 0.38]], (t) => 0.028 * (1 - t * 0.5), 6);
  });
  regMesh(pre + 'fang', (m) => {
    m.color(P.leg).mat('smooth');
    m.tube([[0, 0.02, 0], [0.005, -0.02, 0.05], [0.02, -0.1, 0.07]], (t) => 0.034 - t * 0.014, 7);
    m.color('#e8e0d0').mat('bone');
    m.tube([[0.02, -0.1, 0.07], [0.028, -0.17, 0.065], [0.02, -0.23, 0.05]], (t) => 0.014 * (1 - t * 0.8) + 0.002, 6);
    m.color(P.venom, 1.8).mat(-1); m.save().t(0.02, -0.225, 0.05); m.sphere(0.014, { seg: 6, rings: 4 }); m.restore();
  });
  regMesh(pre + 'fem', (m) => {
    m.color(P.leg).mat('smooth');
    m.sphere(0.052 * T, { seg: 8, rings: 5 });
    const pts = ebBez([0, 0, 0], [-0.18 * L, 0.12 * L, 0], [-0.34 * L, 0.2 * L, 0], 6);
    m.tube(pts, (t) => (0.046 - t * 0.016) * T, 7);
    m.color(P.leg2); m.save().t(-0.34 * L, 0.2 * L, 0); m.sphere(0.034 * T, { seg: 7, rings: 5 }); m.restore();
    if (P.fur) { m.color(P.leg2); for (let i = 0; i < 6; i++) { const t = 0.15 + i * 0.13; m.save().t(-0.34 * L * t * 1.1, 0.2 * L * t + 0.03, 0).rz(0.5); m.cone(0.01, 0.045, 4); m.restore(); } }
  });
  regMesh(pre + 'tib', (m) => {
    const dy = -(P.rootY - 0.02 + 0.2 * L);
    const pts = ebBez([0, 0, 0], [-0.17 * L, 0.0, 0], [-0.27 * L, dy, 0], 7);
    m.color(P.leg2).mat('smooth');
    m.tube(pts.slice(0, 4), (t) => (0.034 - t * 0.008) * T, 6);
    m.color(P.leg);
    m.tube(pts.slice(3), (t) => (0.027 - t * 0.016) * T, 6);
    // Dornen
    m.color(P.leg2);
    for (let i = 1; i < 5; i++) { const q = pts[i]; m.save().t(q[0], q[1], q[2]).rz(-1.2); m.cone(0.008, 0.04, 4); m.restore(); }
    m.color('#d8d0c0'); m.save().t(pts[7][0], pts[7][1], 0).rz(0.4); m.cone(0.012, 0.035, 4); m.restore();
  });
}
for (const k in CS_SP) csSpiderReg(k);

function csSpiderDef(k) {
  const P = CS_SP[k], pre = 'cs_sp_' + k + '_', L = P.len, K = [1, 1.05, 1.05, 1], ZP = [0.2, 0.11, 0.01, -0.09];
  const parts = [
    { n: 'root', piv: [0, P.rootY, 0] },
    { n: 'abd', p: 'root', piv: [0, 0, -0.02], mesh: pre + 'abd' },
    { n: 'head', p: 'root', mesh: pre + 'head' },
    { n: 'fangL', p: 'head', piv: [-0.06, 0.03, 0.3], mesh: pre + 'fang' },
    { n: 'fangR', p: 'head', piv: [0.06, 0.03, 0.3], mesh: pre + 'fang', ms: [-1, 1, 1] },
  ];
  for (let i = 0; i < 4; i++) for (const sd of [-1, 1]) {
    const Ls = sd < 0 ? 'L' : 'R', kk = K[i] * (i === 0 ? 1.05 : 1);
    parts.push({ n: 'leg' + Ls + i, p: 'root', piv: [sd * 0.1, -0.02, ZP[i]], mesh: pre + 'fem', ms: [-sd * kk, kk, kk] });
    parts.push({ n: 'shin' + Ls + i, p: 'leg' + Ls + i, piv: [sd * 0.34 * L * kk, 0.2 * L * kk, 0], mesh: pre + 'tib', ms: [-sd * kk, kk, kk] });
  }
  return ebDef('cs_arthro', parts, { height: 0.8, legs: 4, legBase: [0.85, 0.32, -0.22, -0.72], gait: 2.0, stride: 0.3, lift: 0.04, step: 0.4, knee: 0.04, lunge: 0.25, raiseF: 1.2 });
}
ENEMY_MODELS.springspinne = () => csSpiderDef('spring');
ENEMY_MODELS.hoehlenspinne = () => csSpiderDef('hoehle');

// ---------------------------------------------------------------------
// GLUTSKORPION
// ---------------------------------------------------------------------
const CS_SK = { shell: '#7a2e16', shell2: '#c4622a', plate: '#a24a20', glow: '#ffb030', dark: '#3a160c', claw: '#8e3a1a', belly: '#c8883e' };
regMesh('cs_sk_body', (m) => {
  const c1 = hexRGB(CS_SK.shell), c2 = hexRGB(CS_SK.shell2), pl = hexRGB(CS_SK.plate);
  m.color(CS_SK.shell).mat('scale');
  // Vorderschild + Hinterleib mit Platten
  ebLoft(m, 16, 18, (v) => {
    const seg = Math.floor(v * 7), f = v * 7 - seg;
    const ridge = 0.04 * Math.pow(Math.sin(f * Math.PI), 0.4) * (v > 0.25 ? 1 : 0);
    const e = Math.pow(Math.sin(Math.PI * clamp(0.04 + v * 0.96, 0, 1)), 0.45);
    return { z: -0.62 + v * 1.0, y: 0.05, rx: (0.2 + v * 0.08) * e + ridge * 0.4, ryT: (0.1 + v * 0.03) * e + ridge, ryB: 0.07 * e, sq: 0.8 };
  }, { col: (u, v, p) => {
    const top = ebSS(0.1, 0.95, Math.cos(u * TAU)), seg = Math.floor(v * 7), f = v * 7 - seg;
    let c = ebMix(ebMix(c1, c2, top * 0.7), pl, (seg & 1) * 0.35);
    if (f < 0.1 || f > 0.92) c = ebMul(c, 0.6);
    if (Math.cos(u * TAU) < -0.3) c = ebMix(c, hexRGB(CS_SK.belly), 0.75);
    return c;
  } });
  // Augenhöcker
  m.color('#4a1c0e').mat('smooth'); m.save().t(0, 0.17, 0.3); ebEllip(m, 0.05, 0.03, 0.05); m.restore();
  m.color('#ffc040', 1.8).mat(-1);
  for (const s2 of [-1, 1]) { m.save().t(s2 * 0.025, 0.2, 0.31); m.sphere(0.017, { seg: 6, rings: 4 }); m.restore(); }
  for (const s2 of [-1, 1]) for (let i = 0; i < 2; i++) { m.save().t(s2 * (0.12 + i * 0.03), 0.12 - i * 0.01, 0.36 - i * 0.02); m.sphere(0.012, { seg: 6, rings: 4 }); m.restore(); }
  // glühende Ritzen
  m.color(CS_SK.glow, 1.3).mat(-1);
  for (let i = 0; i < 5; i++) { m.save().t(0, 0.141 + i * 0.002, -0.35 + i * 0.14); ebEllip(m, 0.06 + i * 0.006, 0.006, 0.012); m.restore(); }
  // Kieferfühler
  m.color(CS_SK.dark).mat('smooth');
  for (const s2 of [-1, 1]) m.tube([[s2 * 0.05, 0.02, 0.36], [s2 * 0.045, -0.02, 0.43], [s2 * 0.02, -0.04, 0.47]], 0.02, 6);
});
regMesh('cs_sk_arm', (m) => { // Oberarm, zeigt nach vorn-aussen (links = -x)
  m.color(CS_SK.shell).mat('scale');
  m.tube([[0, 0, 0], [-0.1, 0, 0.1], [-0.18, 0, 0.22]], (t) => 0.045 - t * 0.008, 8);
  m.color(CS_SK.claw); m.save().t(-0.18, 0, 0.22); m.sphere(0.048, { seg: 8, rings: 5 }); m.restore();
  m.save().t(0, 0, 0); m.sphere(0.055, { seg: 8, rings: 5 }); m.restore();
});
regMesh('cs_sk_hand', (m) => { // Schere (fester Finger), Ursprung am Handgelenk, zeigt nach +z
  m.color(CS_SK.claw).mat('scale');
  m.save().t(0, 0, 0.14); ebEllip(m, 0.1, 0.06, 0.16, { seg: 12, rings: 8 }); m.restore();
  m.color(CS_SK.shell2);
  m.save().t(0, 0.045, 0.1); ebEllip(m, 0.06, 0.025, 0.12, { seg: 8, rings: 5 }); m.restore();
  m.color(CS_SK.dark).mat('smooth');
  m.tube([[0.045, -0.02, 0.22], [0.07, -0.02, 0.35], [0.03, -0.02, 0.44]], (t) => 0.05 * (1 - t) + 0.006, 7);
});
regMesh('cs_sk_fing', (m) => { // beweglicher Finger
  m.color(CS_SK.dark).mat('smooth');
  m.tube([[0, 0, 0], [-0.07, 0, 0.12], [-0.03, 0, 0.22]], (t) => 0.04 * (1 - t) + 0.005, 7);
});
for (let i = 1; i <= 5; i++) regMesh('cs_sk_tail' + i, (m) => { // Schwanzglied zeigt nach +y
  const r = 0.075 - i * 0.008;
  m.color(i & 1 ? CS_SK.shell : CS_SK.plate).mat('scale');
  m.cyl(r * 1.05, r * 0.88, 0.2, 10, { caps: true });
  m.color(CS_SK.shell2); m.save().t(0, 0.2, 0); m.sphere(r * 0.95, { seg: 10, rings: 6 }); m.restore();
  m.color(CS_SK.glow, 0.9).mat(-1); m.save().t(0, 0.1, r * 0.95).s(1, 1, 0.3); m.sphere(r * 0.35, { seg: 6, rings: 4 }); m.restore();
  m.color(CS_SK.dark).mat('smooth');
  for (const s2 of [-1, 1]) { m.save().t(s2 * r * 0.7, 0.14, 0).rz(-s2 * 1.1); m.cone(0.012, 0.045, 4); m.restore(); }
});
regMesh('cs_sk_sting', (m) => {
  m.color(CS_SK.glow, 1.0).mat('glow'); m.save().t(0, 0.04, 0); ebEllip(m, 0.075, 0.09, 0.075, { seg: 12, rings: 8 }); m.restore();
  m.color('#2a0c06').mat('smooth');
  m.tube([[0, 0.1, 0], [0.0, 0.18, 0.03], [0.0, 0.25, 0.1], [0, 0.26, 0.2]], (t) => 0.036 * (1 - t) + 0.004, 7);
  m.color('#ffe070', 2.2).mat(-1); m.save().t(0, 0.255, 0.19); m.sphere(0.012, { seg: 6, rings: 4 }); m.restore();
});
regMesh('cs_sk_fem', (m) => {
  m.color(CS_SK.shell).mat('scale');
  m.sphere(0.045, { seg: 8, rings: 5 });
  m.tube(ebBez([0, 0, 0], [-0.1, 0.09, 0], [-0.2, 0.1, 0], 5), (t) => 0.05 - t * 0.014, 7);
  m.color(CS_SK.claw); m.save().t(-0.2, 0.1, 0); m.sphere(0.03, { seg: 7, rings: 5 }); m.restore();
});
regMesh('cs_sk_tib', (m) => {
  const dy = -(0.4 - 0.0 + 0.1);
  const pts = ebBez([0, 0, 0], [-0.1, -0.02, 0], [-0.16, dy, 0], 6);
  m.color(CS_SK.claw).mat('scale'); m.tube(pts, (t) => 0.04 - t * 0.02, 6);
  m.color('#2a1208'); m.save().t(pts[6][0], pts[6][1], 0).rz(0.3); m.cone(0.012, 0.035, 4); m.restore();
});
function csScorpionDef() {
  const P = [
    { n: 'root', piv: [0, 0.4, 0] },
    { n: 'head', p: 'root', mesh: 'cs_sk_body' },
    { n: 'armL', p: 'root', piv: [-0.14, 0.0, 0.3], mesh: 'cs_sk_arm' },
    { n: 'armR', p: 'root', piv: [0.14, 0.0, 0.3], mesh: 'cs_sk_arm', ms: [-1, 1, 1] },
    { n: 'handL', p: 'armL', piv: [-0.18, 0, 0.22], mesh: 'cs_sk_hand' },
    { n: 'handR', p: 'armR', piv: [0.18, 0, 0.22], mesh: 'cs_sk_hand', ms: [-1, 1, 1] },
    { n: 'fingL', p: 'handL', piv: [0.045, -0.02, 0.22], mesh: 'cs_sk_fing' },
    { n: 'fingR', p: 'handR', piv: [-0.045, -0.02, 0.22], mesh: 'cs_sk_fing', ms: [-1, 1, 1] },
  ];
  // Schwanz: 5 Glieder, Gelenk am Hinterleib
  let par = 'root', piv = [0, 0.06, -0.6];
  for (let i = 1; i <= 5; i++) { parts5(P, 'tail' + i, par, piv, 'cs_sk_tail' + i); par = 'tail' + i; piv = [0, 0.2, 0]; }
  P.push({ n: 'sting', p: 'tail5', piv: [0, 0.2, 0], mesh: 'cs_sk_sting' });
  [0.18, -0.05, -0.28].forEach((z, i) => {
    for (const sd of [-1, 1]) {
      const L = sd < 0 ? 'L' : 'R';
      P.push({ n: 'leg' + L + i, p: 'root', piv: [sd * 0.16, -0.02, z], mesh: 'cs_sk_fem', ms: [-sd, 1, 1] });
      P.push({ n: 'shin' + L + i, p: 'leg' + L + i, piv: [sd * 0.2, 0.1, 0], mesh: 'cs_sk_tib', ms: [-sd, 1, 1] });
    }
  });
  return ebDef('cs_arthro', P, { height: 0.9, legs: 3, legBase: [0.55, 0.05, -0.5], gait: 1.8, stride: 0.32, lift: 0.04, step: 0.38, knee: 0.04, lunge: 0.2, raiseF: 0.3, tailBase: [-1.15, 0.5, 0.5, 0.5, 0.45] });
}
function parts5(P, n, p, piv, mesh) { P.push({ n, p, piv, mesh }); }
ENEMY_MODELS.skorpion = csScorpionDef;

// ---------------------------------------------------------------------
// KRISTALLKÄFER: schwarzer Panzer mit blauen Kristallen auf dem Rücken
// ---------------------------------------------------------------------
const CS_KK = { shell: '#252a3e', shell2: '#3a4670', crys: '#5cc8ff', crys2: '#bfeaff', dark: '#141726' };
regMesh('cs_kk_body', (m) => {
  const c1 = hexRGB(CS_KK.shell), c2 = hexRGB(CS_KK.shell2);
  m.color(CS_KK.shell).mat('smooth');
  // Halsschild
  ebLoft(m, 14, 8, (v) => {
    const e = Math.pow(Math.sin(Math.PI * clamp(0.08 + v * 0.92, 0, 1)), 0.5);
    return { z: -0.02 + v * 0.3, y: 0.06, rx: 0.2 * e * (1 - v * 0.2), ryT: 0.13 * e, ryB: 0.08 * e };
  }, { col: (u, v, p) => ebMix(c1, c2, ebSS(0.2, 1, Math.cos(u * TAU)) * 0.5) });
  // Hinterleib unten
  ebLoft(m, 14, 9, (v) => {
    const e = Math.pow(Math.sin(Math.PI * clamp(0.05 + v * 0.95, 0, 1)), 0.55);
    return { z: -0.6 + v * 0.62, y: -0.01, rx: 0.26 * e, ryT: 0.14 * e, ryB: 0.12 * e };
  }, { col: (u, v, p) => ebMul(c1, 0.8 + 0.2 * Math.sin(p[2] * 40)) });
  // Kristalle am Halsschild
  m.color(CS_KK.crys, 0.9).mat('crystal');
  for (let i = 0; i < 3; i++) { m.save().t((i - 1) * 0.09, 0.16, 0.1 + (i & 1) * 0.05).rz((i - 1) * -0.35).rx(0.2); m.crystal(0.03, 0.12 + (i === 1) * 0.06, { seg: 5 }); m.restore(); }
  // Hüften
  m.color('#10131f').mat('smooth');
  for (const z of [0.17, 0, -0.17]) for (const x of [-0.13, 0.13]) { m.save().t(x, -0.05, z); m.sphere(0.05, { seg: 8, rings: 5 }); m.restore(); }
});
regMesh('cs_kk_shell', (m) => { // linke Flügeldecke mit Kristallbesatz
  const L = 0.66, c1 = hexRGB(CS_KK.shell), c2 = hexRGB(CS_KK.shell2), cc = hexRGB(CS_KK.crys);
  const f = (u, v) => {
    const w = 0.28 * Math.pow(Math.sin(Math.PI * clamp(0.16 + v * 0.84, 0, 1)), 0.5);
    const h = 0.2 * Math.pow(Math.sin(Math.PI * clamp(0.22 + v * 0.78, 0, 1)), 0.55) + 0.012;
    const a = u * (Math.PI / 2 + 0.42);
    return [-Math.sin(a) * w - 0.004, Math.cos(a) * h, -v * L];
  };
  m.color(CS_KK.shell).mat('smooth');
  ebSurf(m, 10, 14, f, { out: (u, v) => [0, -0.05, -v * L], col: (u, v, p) => {
    let c = ebMix(c1, c2, ebSS(0.1, 0.22, p[1]) * 0.6 + ebBlot(p, 9, 4) * 0.2);
    if (Math.sin(u * 30) > 0.8) c = ebMul(c, 0.75);
    const r = ebBlot(p, 12, 9);
    if (r > 0.62 && u > 0.05) return [cc[0], cc[1], cc[2], (r - 0.55) * 4];
    return c;
  } });
  m.color(CS_KK.dark, 0).mat(-1);
  ebSurf(m, 6, 8, (u, v) => { const p = f(u * 0.98, v); return [p[0] * 0.96, p[1] - 0.012, p[2]]; }, { out: (u, v) => [0, 0.3, -v * L] });
  // Kristallspitzen
  m.color(CS_KK.crys, 1.0).mat('crystal');
  const spots = [[0.45, 0.22, -0.15], [0.3, 0.25, -0.34], [0.55, 0.18, -0.5], [0.15, 0.2, -0.55]];
  spots.forEach((q, i) => { m.save().t(-q[0] * 0.5, q[1] * 0.8, q[2]).rz(0.25 + i * 0.1).rx(-0.2); m.crystal(0.04 + (i & 1) * 0.015, 0.14 + (i % 3) * 0.05, { seg: 5 }); m.restore(); });
  m.color(CS_KK.crys2, 1.6); m.save().t(-0.16, 0.26, -0.24); m.crystal(0.03, 0.12, { seg: 5 }); m.restore();
});
regMesh('cs_kk_head', (m) => {
  m.color(CS_KK.shell).mat('smooth');
  m.save().t(0, 0.015, 0.05); ebEllip(m, 0.13, 0.095, 0.11); m.restore();
  m.color(CS_KK.shell2); m.save().t(0, 0.06, 0.1); ebEllip(m, 0.085, 0.045, 0.07, { seg: 10, rings: 6 }); m.restore();
  m.color(CS_KK.crys, 1.2).mat('crystal'); m.save().t(0, 0.1, 0.02).rx(-0.5); m.crystal(0.03, 0.12, { seg: 5 }); m.restore();
  for (const s2 of [-1, 1]) { m.save().t(s2 * 0.1, 0.035, 0.095); ebEye(m, 0.046, { col: '#9be8ff', em: 2.0, glint: false }); m.restore(); }
});
regMesh('cs_kk_mand', (m) => {
  m.color('#0e1019').mat('smooth');
  m.tube([[0, 0, 0], [-0.04, -0.01, 0.06], [-0.01, -0.012, 0.11], [0.04, -0.01, 0.13]], (t) => 0.026 * (1 - t) + 0.003, 6);
  m.color(CS_KK.crys, 0.8).mat('crystal'); m.save().t(-0.02, -0.004, 0.07); m.cone(0.01, 0.04, 4); m.restore();
});
regMesh('cs_kk_ant', (m) => {
  m.color('#12141f').mat('smooth');
  m.tube([[0, 0, 0], [-0.03, 0.07, 0.03]], 0.012, 5);
  m.tube(ebBez([-0.03, 0.07, 0.03], [-0.07, 0.12, 0.1], [-0.12, 0.12, 0.2], 5), (t) => 0.009 - t * 0.003, 5);
  m.color(CS_KK.crys, 1.2).mat('crystal'); m.save().t(-0.12, 0.12, 0.2).rx(1.3); m.crystal(0.016, 0.06, { seg: 4 }); m.restore();
});
regMesh('cs_kk_fem', (m) => {
  m.color('#171a29').mat('smooth'); m.sphere(0.036, { seg: 7, rings: 5 });
  m.tube(ebBez([0, 0, 0], [-0.1, 0.1, 0], [-0.22, 0.12, 0], 5), (t) => 0.048 - t * 0.014, 6);
  m.color(CS_KK.shell2); m.save().t(-0.22, 0.12, 0); m.sphere(0.028, { seg: 6, rings: 4 }); m.restore();
});
regMesh('cs_kk_tib', (m) => {
  m.color('#171a29').mat('smooth');
  m.tube(ebBez([0, 0, 0], [-0.03, -0.2, 0], [-0.1, -0.37, 0], 5), (t) => 0.036 - t * 0.014, 6);
  m.color(CS_KK.crys, 0.9).mat('crystal');
  for (let i = 0; i < 2; i++) { const t = 0.35 + i * 0.3; m.save().t(-0.03 - t * 0.06, -0.08 - t * 0.27, 0).rz(-1.7); m.crystal(0.012, 0.05, { seg: 4 }); m.restore(); }
  m.color('#0e1019'); m.save().t(-0.1, -0.37, 0).rz(0.5); m.cone(0.011, 0.03, 4); m.restore();
});
function csKristallkaeferDef() {
  const P = [
    { n: 'root', piv: [0, 0.35, 0] },
    { n: 'body', p: 'root', mesh: 'cs_kk_body' },
    { n: 'shellL', p: 'body', piv: [-0.004, 0.09, 0.03], mesh: 'cs_kk_shell' },
    { n: 'shellR', p: 'body', piv: [0.004, 0.09, 0.03], mesh: 'cs_kk_shell', ms: [-1, 1, 1] },
    { n: 'head', p: 'root', piv: [0, 0.02, 0.28], mesh: 'cs_kk_head' },
    { n: 'mandL', p: 'head', piv: [-0.05, -0.03, 0.14], mesh: 'cs_kk_mand' },
    { n: 'mandR', p: 'head', piv: [0.05, -0.03, 0.14], mesh: 'cs_kk_mand', ms: [-1, 1, 1] },
    { n: 'antL', p: 'head', piv: [-0.06, 0.07, 0.13], mesh: 'cs_kk_ant' },
    { n: 'antR', p: 'head', piv: [0.06, 0.07, 0.13], mesh: 'cs_kk_ant', ms: [-1, 1, 1] },
  ];
  [0.17, 0, -0.17].forEach((z, i) => {
    for (const sd of [-1, 1]) {
      const L = sd < 0 ? 'L' : 'R', ms = sd < 0 ? 1 : [-1, 1, 1];
      P.push({ n: 'leg' + L + i, p: 'root', piv: [sd * 0.13, -0.05, z], mesh: 'cs_kk_fem', ms });
      P.push({ n: 'shin' + L + i, p: 'leg' + L + i, piv: [sd * 0.22, 0.12, 0], mesh: 'cs_kk_tib', ms });
    }
  });
  return ebDef('cs_arthro', P, { height: 0.8, legs: 3, legBase: [0.55, 0.05, -0.5], gait: 1.7, stride: 0.36, lift: 0.05, step: 0.4, knee: 0.05, lunge: 0.2, raiseF: 0.3 });
}
ENEMY_MODELS.kristallkaefer = csKristallkaeferDef;

// ---------------------------------------------------------------------
// FLIEGER: Nachtfalter und Höhlenfledermaus (ANIMS.cs_flyer)
// ---------------------------------------------------------------------
ANIMS.cs_flyer = (rig, s) => {
  const d = rig.def, st = ebSt(rig, s), t = (s.t || 0) + st.seed, A = ebAtk(rig, s), dead = s.dead || 0, w = s.walk || 0;
  const fl = d.flap || 14, amp = d.amp || 0.8, dih = d.dih || 0.15;
  const stretch = A ? A.wind * 0.35 : 0;
  const f1 = Math.sin(t * fl) * amp * (1 - stretch) + dih, f2 = Math.sin(t * fl - 0.8) * amp * (d.amp2 || 1.2) * (1 - stretch) + dih;
  // Vorzeichen: linker Flügel (-x) hebt sich bei negativem rz
  for (const sd of [-1, 1]) {
    const L = sd < 0 ? 'L' : 'R';
    setRot(rig, 'wing' + L, 0.05 * Math.sin(t * fl + 1), 0, sd * f1);
    setRot(rig, 'wing' + L + '2', 0.12 * Math.sin(t * fl - 0.5), 0, sd * f2 * (d.outer ?? 0.6));
  }
  const bob = Math.sin(t * 3) * 0.12 + Math.sin(t * fl) * 0.04;
  setPos(rig, 'root', 0, bob + 0.0, 0);
  let pitch = 0.1 * w + (A ? Math.sin(A.p * Math.PI) * 0.8 : 0);
  setRot(rig, 'root', pitch, Math.sin(t * 0.9) * 0.1, Math.sin(t * 1.3) * 0.06);
  setRot(rig, 'head', -0.1 * pitch + Math.sin(t * 2) * 0.05, Math.sin(t * 1.1) * 0.15, 0);
  setRot(rig, 'abd', 0.2 + Math.sin(t * fl * 0.5) * 0.12, 0, 0);
  setRot(rig, 'antL', 0.5 + Math.sin(t * 5) * 0.12, 0.2, 0); setRot(rig, 'antR', 0.5 + Math.sin(t * 5 + 1) * 0.12, -0.2, 0);
  setRot(rig, 'earL', Math.sin(t * 6) * 0.08, 0, -0.1); setRot(rig, 'earR', Math.sin(t * 6 + 1) * 0.08, 0, 0.1);
  setRot(rig, 'jaw', A ? A.wind * 0.7 - A.strike * 0.5 : Math.max(0, Math.sin(t * 0.7)) * 0.1, 0, 0);
  if (dead > 0) { const k = Math.min(dead * 2, 1); setPos(rig, 'root', 0, -1.4 * easeIn(k), 0); setRot(rig, 'root', 0.6 * k, k * 8, 2 * k); }
  if (s.hurt > 0) addRot(rig, 'root', -0.3 * s.hurt, 0, 0);
};

// ----- Nachtfalter -----
const CS_NF = { body: '#4a3a5a', fur: '#8a7098', wing: '#7a5a98', wing2: '#b08ad0', rim: '#2a1c3a', spot: '#ffd870', spot2: '#7af0ff', eye: '#ffe080' };
// Flügelfläche: u Spannweite 0..1 (nach -x), v Sehne 0..1 (Vorderkante -> Hinterkante)
function csMothWingF(kind) {
  return (u, v) => {
    const S = kind ? 0.7 : 0.95, e = Math.pow(Math.sin(Math.PI * clamp(0.1 + u * 0.9, 0, 1)), 0.6);
    const c = (kind ? 0.5 : 0.44) * (0.3 + 0.7 * Math.pow(1 - u, 0.5)) * (kind ? 1 : 1.0);
    const z0 = kind ? -0.12 - 0.05 * u : 0.14 - 0.12 * u * u - 0.04 * u;
    const tail = kind ? Math.max(0, v - 0.7) * u * 0.5 : 0;
    return [-u * S, 0.04 * Math.sin(v * 3) * u - 0.1 * u * u + (kind ? 0.02 : 0), z0 - v * c * (kind ? (0.8 + e * 0.4) : 1) - tail];
  };
}
function csMothWing(m, kind) {
  const f = csMothWingF(kind), w = hexRGB(CS_NF.wing), w2 = hexRGB(CS_NF.wing2), rim = hexRGB(CS_NF.rim), sp = hexRGB(CS_NF.spot), sp2 = hexRGB(CS_NF.spot2);
  m.color(CS_NF.wing).mat('feather');
  ebSurf(m, 18, 14, f, { out: () => [0, 0.5, 0], col: (u, v, p) => {
    let c = ebMix(w, w2, ebSS(0.1, 0.9, v) * 0.7 + ebBlot(p, 7, 2) * 0.3);
    c = ebMix(c, rim, ebSS(0.78, 1.0, Math.max(u, v)) * 0.85);
    // Adern
    if (Math.abs(Math.sin(v * 9 + u * 3)) > 0.93) c = ebMul(c, 0.7);
    // Augenfleck
    const du = u - (kind ? 0.5 : 0.52), dv = v - (kind ? 0.45 : 0.48), r = Math.hypot(du * 1.3, dv * 0.95);
    if (r < 0.2) { if (r < 0.06) return [0.05, 0.03, 0.1, 0.2]; if (r < 0.13) return [sp2[0], sp2[1], sp2[2], 1.5]; return [sp[0], sp[1], sp[2], 1.2]; }
    if (r < 0.25) return [rim[0], rim[1], rim[2], 0];
    return c;
  }, ao: (u, v) => 1 - 0.25 * (1 - ebSS(0, 0.25, u)) });
}
regMesh('cs_nf_wing', (m) => csMothWing(m, 0));
regMesh('cs_nf_wing2', (m) => csMothWing(m, 1));
regMesh('cs_nf_body', (m) => {
  m.color(CS_NF.body).mat('fur');
  // Brust + Hinterleib in einem Stück (zeigt nach +z)
  const prof = (v) => { const e = Math.pow(Math.sin(Math.PI * clamp(0.05 + v * 0.9, 0, 1)), 0.6); return { z: -0.34 + v * 0.55, y: 0, rx: (0.09 + 0.07 * Math.exp(-Math.pow((v - 0.75) * 4, 2))) * e, ryT: (0.09 + 0.07 * Math.exp(-Math.pow((v - 0.75) * 4, 2))) * e, ryB: 0.08 * e }; };
  ebLoft(m, 12, 12, prof, { col: (u, v, p) => ebMix(hexRGB(CS_NF.body), hexRGB(CS_NF.fur), (v > 0.5 ? 0.5 : 0.1) + (Math.sin(p[2] * 60) > 0.6 ? 0.2 : 0)) });
  ebFur(m, ebLoftF(prof), 90, { seed: 3, w: [0.03, 0.05], h: [0.04, 0.08], where: (u, v) => v > 0.45, out: (u, v) => [0, 0, prof(v).z], wind: 0.35, dir: (u, v, p, n) => [n[0] * 0.5, n[1] * 0.6, -0.7], col: () => [hexRGB(CS_NF.fur), hexRGB('#d8c8e8')] });
  m.color('#cfc0e0').mat('fur'); m.save().t(0, 0, 0.18); ebEllip(m, 0.1, 0.095, 0.08); m.restore();
});
regMesh('cs_nf_head', (m) => {
  m.color(CS_NF.body).mat('fur'); ebEllip(m, 0.085, 0.08, 0.075);
  for (const s2 of [-1, 1]) { m.save().t(s2 * 0.055, 0.015, 0.045); ebEye(m, 0.04, { col: CS_NF.eye, em: 1.6, glint: false }); m.restore(); }
  m.color('#c0b0d0').mat('fur'); m.save().t(0, -0.015, 0.075); ebEllip(m, 0.05, 0.035, 0.04); m.restore();
  m.color('#2a1c3a').mat('smooth'); m.tube(ebBez([0, -0.04, 0.1], [0, -0.1, 0.16], [0, -0.04, 0.2], 5), 0.008, 5);
});
regMesh('cs_nf_ant', (m) => { // gefiederter Fühler
  m.color('#2a1c3a').mat('smooth');
  const pts = ebBez([0, 0, 0], [-0.05, 0.14, 0.04], [-0.14, 0.26, 0.16], 7);
  m.tube(pts, (t) => 0.009 * (1 - t * 0.6), 5);
  m.color('#8a70a8').mat('feather');
  for (let i = 1; i < 7; i++) for (const s2 of [-1, 1]) { const q = pts[i]; m.save().t(q[0], q[1], q[2]).rz(s2 * 1.1).ry(0.6); m.cone(0.006, 0.07 * (1 - i / 9), 4); m.restore(); }
});
function csFalterDef() {
  const P = [
    { n: 'root', piv: [0, 0.6, 0] },
    { n: 'body', p: 'root', mesh: 'cs_nf_body' },
    { n: 'head', p: 'root', piv: [0, 0.03, 0.3], mesh: 'cs_nf_head' },
    { n: 'antL', p: 'head', piv: [-0.04, 0.07, 0.04], mesh: 'cs_nf_ant' },
    { n: 'antR', p: 'head', piv: [0.04, 0.07, 0.04], mesh: 'cs_nf_ant', ms: [-1, 1, 1] },
    { n: 'wingL', p: 'root', piv: [-0.07, 0.07, 0.03], mesh: 'cs_nf_wing' },
    { n: 'wingR', p: 'root', piv: [0.07, 0.07, 0.03], mesh: 'cs_nf_wing', ms: [-1, 1, 1] },
    { n: 'wingL2', p: 'root', piv: [-0.07, 0.05, -0.02], mesh: 'cs_nf_wing2' },
    { n: 'wingR2', p: 'root', piv: [0.07, 0.05, -0.02], mesh: 'cs_nf_wing2', ms: [-1, 1, 1] },
  ];
  return ebDef('cs_flyer', P, { height: 1.2, flap: 11, amp: 0.7, amp2: 1.1, dih: 0.2, outer: 0.5 });
}
ENEMY_MODELS.nachtfalter = csFalterDef;

// ----- Höhlenfledermaus -----
const CS_FM = { fur: '#3a2c2c', fur2: '#6a4a44', mem: '#4a3238', mem2: '#7a4a58', bone: '#2a1e20', eye: '#ff3a30', ear: '#c0707c' };
regMesh('cs_fm_body', (m) => {
  const c1 = hexRGB(CS_FM.fur), c2 = hexRGB(CS_FM.fur2);
  m.color(CS_FM.fur).mat('fur');
  const prof = (v) => { const e = Math.pow(Math.sin(Math.PI * clamp(0.04 + v * 0.92, 0, 1)), 0.6); return { z: -0.22 + v * 0.42, y: 0, rx: 0.12 * e, ryT: 0.11 * e, ryB: 0.1 * e }; };
  ebLoft(m, 12, 10, prof, { col: (u, v, p) => ebMix(c1, c2, (Math.cos(u * TAU) < 0 ? 0.7 : 0.1) + ebBlot(p, 8, 1) * 0.3) });
  ebFur(m, ebLoftF(prof), 100, { seed: 7, w: [0.03, 0.05], h: [0.04, 0.09], out: (u, v) => [0, 0, prof(v).z], wind: 0.25, dir: (u, v, p, n) => [n[0] * 0.4, n[1] * 0.5, -0.8], col: () => [c1, hexRGB(CS_FM.fur2)] });
  // Füsse
  m.color(CS_FM.bone).mat('smooth');
  for (const s2 of [-1, 1]) { m.tube([[s2 * 0.05, -0.08, -0.15], [s2 * 0.07, -0.15, -0.18], [s2 * 0.06, -0.2, -0.15]], 0.012, 5); m.save().t(s2 * 0.06, -0.205, -0.14).rx(0.6); m.cone(0.012, 0.04, 4); m.restore(); }
  // Schwanzflosse
  m.color(CS_FM.mem2).mat('cloth'); m.triFlat([-0.09, -0.02, -0.18], [0.09, -0.02, -0.18], [0, -0.05, -0.38]);
});
regMesh('cs_fm_head', (m) => {
  m.color(CS_FM.fur).mat('fur'); m.save().t(0, 0, 0.02); ebEllip(m, 0.1, 0.09, 0.1); m.restore();
  m.color(CS_FM.fur2); m.save().t(0, -0.03, 0.1); ebEllip(m, 0.055, 0.04, 0.06); m.restore();
  // Nase
  m.color(CS_FM.ear).mat('skin'); m.save().t(0, 0.0, 0.16); ebEllip(m, 0.026, 0.018, 0.02); m.restore();
  for (const s2 of [-1, 1]) { m.save().t(s2 * 0.055, 0.035, 0.085); ebEye(m, 0.03, { col: CS_FM.eye, em: 1.8, glint: false }); m.restore(); }
  // Ohren: gross, Innenseite rosa
  for (const s2 of [-1, 1]) {
    m.save().t(s2 * 0.06, 0.07, -0.01).rz(-s2 * 0.25);
    ebSurf(m, 6, 8, (u, v) => { const a = (u - 0.5) * 0.12 * (1 - v * 0.7); return [s2 * 0.0 + a, v * 0.2, -0.04 * v * v + 0.01 * Math.sin(u * 3.14)]; }, { col: (u, v) => ebMix(hexRGB(CS_FM.fur), hexRGB(CS_FM.ear), 0.6 * Math.sin(u * 3.14)) });
    m.restore();
  }
});
regMesh('cs_fm_jaw', (m) => {
  m.color(CS_FM.fur2).mat('fur'); m.save().t(0, -0.02, 0.05); ebEllip(m, 0.04, 0.02, 0.06, { seg: 8, rings: 5 }); m.restore();
  m.color('#f0ead8').mat('bone'); for (const s2 of [-1, 1]) { m.save().t(s2 * 0.025, 0.0, 0.1).rx(Math.PI); m.cone(0.008, 0.035, 4); m.restore(); }
});
// Flügel: Armknochen + 3 Finger + Flughaut mit Wellenrand (linker Flügel, nach -x)
regMesh('cs_fm_wing', (m) => {
  const S = [0, 0.02, 0.1], W = [-0.46, 0.1, 0.08];
  const F = [[-0.9, 0.0, 0.3], [-0.98, -0.1, 0.0], [-0.78, -0.18, -0.32]], B = [-0.08, -0.06, -0.2];
  const mid = (a, b, k) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.03, (a[2] + b[2]) / 2 - k];
  m.color(CS_FM.mem).mat('cloth');
  const tri = (a, b, c, ca, cb, cc) => { m.triFlat(a, b, c, [0, 0], [1, 0], [0, 1], [ca, cb, cc]); };
  const cm = hexRGB(CS_FM.mem), cm2 = hexRGB(CS_FM.mem2);
  const cE = cm2, cI = cm;
  const mk = (a, b) => mid(a, b, 0.05);
  // Fächer: Schulter - Handgelenk - Finger - Hinterleib
  tri(S, W, F[0], cI, cI, cE); tri(S, F[0], mk(F[0], F[1]), cI, cE, cE); tri(S, mk(F[0], F[1]), F[1], cI, cE, cE);
  tri(S, F[1], mk(F[1], F[2]), cI, cE, cE); tri(S, mk(F[1], F[2]), F[2], cI, cE, cE); tri(S, F[2], mk(F[2], B), cI, cE, cI); tri(S, mk(F[2], B), B, cI, cI, cI);
  tri(W, F[0], F[1], cI, cE, cE);
  // Knochen
  m.color(CS_FM.bone).mat('smooth');
  m.tube([S, [-0.22, 0.09, 0.1], W], (t) => 0.02 - t * 0.008, 6);
  for (const f of F) m.tube([W, [(W[0] + f[0]) / 2, (W[1] + f[1]) / 2 + 0.01, (W[2] + f[2]) / 2], f], (t) => 0.011 * (1 - t * 0.7) + 0.002, 5);
  m.color('#e8dcc8').mat('bone'); m.save().t(W[0], W[1], W[2]).rz(0.6); m.cone(0.012, 0.06, 4); m.restore();
});
function csFledermausDef() {
  const P = [
    { n: 'root', piv: [0, 0.5, 0] },
    { n: 'body', p: 'root', mesh: 'cs_fm_body' },
    { n: 'head', p: 'root', piv: [0, 0.05, 0.22], mesh: 'cs_fm_head' },
    { n: 'jaw', p: 'head', piv: [0, -0.02, 0.06], mesh: 'cs_fm_jaw' },
    { n: 'wingL', p: 'root', piv: [-0.08, 0.04, 0.02], mesh: 'cs_fm_wing' },
    { n: 'wingR', p: 'root', piv: [0.08, 0.04, 0.02], mesh: 'cs_fm_wing', ms: [-1, 1, 1] },
  ];
  return ebDef('cs_flyer', P, { height: 1.0, flap: 16, amp: 0.75, dih: 0.1, outer: 0.5 });
}
ENEMY_MODELS.fledermaus = csFledermausDef;
