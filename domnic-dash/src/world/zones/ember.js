// Zone 4 – Glutwerk: Stahlbrücke über einem Lavasee. Schlote mit Glutkronen, Rohrleitungen, Zahnräder (drehen
// sich im Shader), Lavafälle, Fabrikblöcke, aufsteigende Glut. Rauchiger, glühender Himmel.
export const theme = {
  id: 'ember',
  sky: {
    zenith: '#120604', mid: '#3c1208', horizon: '#c2482a', midH: 0.26,
    sunDir: [18, 9], sunColor: '#ff6a2a', sunSize: 0.07, sunGlow: 1.5, sunHalo: 1.4, sunInt: 0.75,
    horizonGlow: 0.85, horizonGlowCol: '#ff5a1f',
    stars: 0.0,
    clouds: 0.62, cloudLit: '#ff7a40', cloudShade: '#1e0906', cloudScale: 0.7, cloudSharp: 0.28, cloudSpeed: 0.018,
  },
  fog: { color: '#8e3420', near: 30, far: 250 },
  light: {
    sun: '#ffb27a', sunInt: 1.55, sunDir: [115, 46],
    hemiSky: '#c0603a', hemiGround: '#ff4a12', hemiInt: 0.6,
    exposure: 1.08, env: 0.85, glowMul: 1.25,
  },
  env: { top: '#3a120a', horizon: '#e05a2a', bottom: '#ff5010', sun: '#ffb070', sunInt: 2.0 },
  grade: { saturation: 1.15, contrast: 1.07, tint: '#fff0e6', vignette: 0.36, ca: 0.16 },
  bloom: { strength: 0.85, radius: 0.8, threshold: 1.25 },
  bend: { h: 0.0019, vMin: -0.0017, vMax: -0.0002, len: 360 },
  ground: { type: 'lava', y: -9, colors: ['#22100c', '#ff3208', '#ffb43a', '#ff8a2a'] },
  ambient: { shape: 'ember', color: '#ffb040', color2: '#ff4a10', count: 700, size: 0.13, vel: [0.3, 2.6, 0.5], yMin: -9, box: [80, 30, 220], intensity: 4.0, wobble: 1.0, opacity: 1.0 },
  backdrop: [
    { kind: 'volcano', seed: 71, top: '#3a1610', bottom: '#7a2a18', h: 0.75, fog: 0.4, lava: '#ff7a2a', lights: '#ffb060', glow: 3.0 },
    { kind: 'volcano', seed: 83, top: '#1e0b08', bottom: '#4a1a10', h: 0.55, fog: 0.15, lava: '#ff5a1a', lights: '#ffc070', glow: 3.5 },
  ],
};

export function build(k) {
  const { E, Geo, longBox, longCyl, rockGeo, propMaterial, T, rng, along, SEG, HALF, vStrip, NOISE_GLSL } = k;
  const r = rng(404);

  // ---------------- Fahrbahn: Riffelblech-Platten, Glutnähte, Warnstreifen ----------------
  const D = k.deckCanvases({ emissive: true });
  const { col, hgt, orm, emi, L, Lh } = D;
  T.rect(col.g, 0, 0, col.w, col.h, '#1e1a19');
  T.rect(hgt.g, 0, 0, 512, 512, '#202020');
  T.rect(orm.g, 0, 0, 512, 512, 'rgb(255,110,190)');
  for (let lane = 0; lane < 3; lane++) {
    const x0 = -3.6 + lane * 2.4;
    for (let y = -2.5 + (lane % 2) * 1.25; y < 10; y += 2.5) {
      const f = T.jit(r, '#45403d', 0.04, 0.02);
      k.mRect([{ g: col.g, L, fill: f }, { g: hgt.g, L: Lh, fill: '#9a9a9a' }], x0 + 0.06, y + 0.04, 2.28, 2.42);
      // Nieten
      for (const [nx, ny] of [[0.15, 0.12], [2.19, 0.12], [0.15, 2.34], [2.19, 2.34], [1.17, 0.12], [1.17, 2.34]]) {
        k.mRect([{ g: col.g, L, fill: '#6a625c' }, { g: hgt.g, L: Lh, fill: '#fff' }], x0 + nx - 0.03, y + ny - 0.03, 0.06, 0.06);
      }
    }
  }
  // Riffel-Muster (Höhe + Farbe)
  for (const [g, LL, a] of [[hgt.g, Lh, 0.55], [col.g, L, 0.12]]) {
    g.save(); g.globalAlpha = a; g.fillStyle = g === hgt.g ? '#ffffff' : '#7a726b';
    const step = LL.pxW(0.16);
    for (let y = 0; y < LL.H; y += step) for (let x = 0; x < LL.W; x += step) {
      const odd = ((x / step) + (y / step)) % 2 < 1;
      g.save(); g.translate(x + step / 2, y + step / 2); g.rotate(odd ? 0.6 : -0.6);
      g.fillRect(-step * 0.32, -step * 0.08, step * 0.64, step * 0.16); g.restore();
    }
    g.restore();
  }
  T.blotch(col.g, col.w, col.h, { cell: 7, alpha: 0.4, op: 'overlay', seed: 44 });
  T.blotch(col.g, col.w, col.h, { cell: 14, alpha: 0.25, op: 'multiply', seed: 45, tint: '#c8a080' });
  // Glutnähte (Spurtrenner)
  for (const dx of [-1.2, 1.2]) {
    k.mRect([{ g: col.g, L, fill: '#120d0c' }, { g: hgt.g, L: Lh, fill: '#000' }], dx - 0.13, 0, 0.26, 10);
    k.mRect([{ g: col.g, L, fill: '#ffb060' }, { g: emi.g, L: Lh, fill: '#ff6a1a' }, { g: orm.g, L: Lh, fill: 'rgb(255,120,0)' }], dx - 0.055, 0, 0.11, 10);
  }
  // Außen: gelbe Linie + Warnstreifen
  for (const dx of [-3.6, 3.6]) {
    k.mRect([{ g: col.g, L, fill: '#ffc23a' }, { g: orm.g, L: Lh, fill: 'rgb(255,150,0)' }], dx - 0.06, 0, 0.12, 10);
  }
  for (const sgn of [-1, 1]) {
    const x0 = sgn < 0 ? -4.2 : 3.68;
    for (const [g, LL] of [[col.g, L], [orm.g, Lh]]) {
      g.save();
      g.beginPath(); g.rect(LL.X(x0), 0, LL.pxW(0.52), LL.H); g.clip();
      g.fillStyle = g === col.g ? '#141210' : 'rgb(255,180,0)'; g.fillRect(LL.X(x0), 0, LL.pxW(0.52), LL.H);
      g.fillStyle = g === col.g ? '#f0b52a' : 'rgb(255,140,0)';
      const st = LL.pxH(0.5);
      for (let y = -st * 2; y < LL.H + st; y += st) {
        g.beginPath(); g.moveTo(LL.X(x0), y); g.lineTo(LL.X(x0 + 0.52), y + st * 0.5); g.lineTo(LL.X(x0 + 0.52), y + st); g.lineTo(LL.X(x0), y + st * 0.5); g.fill();
      }
      g.restore();
    }
  }
  hgt.g.filter = 'blur(0.8px)'; hgt.g.drawImage(hgt.c, 0, 0); hgt.g.filter = 'none';
  emi.g.filter = 'blur(1.5px)'; emi.g.drawImage(emi.c, 0, 0); emi.g.filter = 'none';
  // Seite: Stahlträger mit Nieten und Warnband
  const S = k.sideCanvases({ emissive: true });
  T.vgrad(S.col.g, 0, 0, 512, 256, [[0, '#3a3532'], [1, '#221e1c']]);
  for (let x = 0; x < 512; x += 32) { T.rect(S.col.g, x, 0, 4, 256, '#2a2523'); for (let y = 12; y < 256; y += 40) T.rect(S.col.g, x + 10, y, 5, 5, '#6a625c'); }
  for (let x = -40; x < 552; x += 40) { S.col.g.fillStyle = '#f0b52a'; S.col.g.beginPath(); S.col.g.moveTo(x, 0); S.col.g.lineTo(x + 20, 0); S.col.g.lineTo(x + 36, 24); S.col.g.lineTo(x + 16, 24); S.col.g.fill(); }
  T.rect(S.col.g, 0, 24, 512, 3, '#ff7a2a'); T.rect(S.emi.g, 0, 24, 512, 3, '#ff5a10');
  T.blotch(S.col.g, 512, 256, { cell: 4, alpha: 0.35, op: 'overlay', seed: 46 });
  T.rect(S.hgt.g, 0, 0, 512, 256, '#888');
  const deckMats = k.deckMaterials({ ...D, normalStrength: 2.4, metalness: 0.85, roughness: 1, emissive: '#ffffff', emissiveIntensity: 3.0, side: { ...S, roughness: 0.5, metalness: 0.6, emissive: '#ffffff', emissiveIntensity: 2 } });

  // ---------------- Geländer: Stahl mit glühendem Handlauf ----------------
  const rail = new Geo();
  for (const sx of [-1, 1]) {
    const x = sx * (HALF + 0.3);
    rail.add(longBox(0.12, 0.28, SEG, 2), { pos: [x, 0.14, 0], color: '#f0b52a' });
    rail.add(longCyl(0.07, SEG, 8, 2), { pos: [x, 1.0, 0], color: '#ff6a1a', glow: 1.2 });
    rail.add(longCyl(0.045, SEG, 6, 2), { pos: [x, 0.58, 0], color: '#4a4440' });
    along(2.5, (z) => rail.add(E.geo.box(0.12, 1.05, 0.12), { pos: [x, 0.5, z], color: '#3a3532' }));
    along(10, (z) => {
      rail.add(E.geo.box(0.4, 1.8, 0.4), { pos: [x + sx * 0.1, 0.9, z], color: '#2c2826' });
      rail.add(E.geo.box(0.46, 0.2, 0.46), { pos: [x + sx * 0.1, 1.85, z], color: '#ff8a2a', glow: 1.5 });
    }, 5);
  }
  const railMat = propMaterial({ roughness: 0.45, metalness: 0.7, glow: 1.7 });

  // ---------------- Stützen: Fachwerk-Pfeiler in die Lava ----------------
  const sup = new Geo();
  for (const sx of [-1, 1]) {
    sup.add(E.geo.box(0.7, 12, 0.7), { pos: [sx * 3, -7.2, 0], color: '#2c2826', colorFn: (x, y) => (y < -8 ? '#5a2a14' : '#2c2826') });
    for (let i = 0; i < 4; i++) sup.add(E.geo.box(0.22, 4.4, 0.22), { pos: [sx * 3, -3.6 - i * 2.6, 0.0], rot: [0.85 * (i % 2 ? 1 : -1), 0, 0], color: '#3a3532' });
  }
  for (let i = 0; i < 4; i++) sup.add(E.geo.box(6.3, 0.22, 0.22), { pos: [0, -2.4 - i * 2.6, 0], color: '#3a3532' });
  sup.add(E.geo.box(7.4, 0.5, 1.2), { pos: [0, -1.55, 0], color: '#2a2523' });
  sup.add(E.geo.cylinder(1.4, 2.0, 2.5, 8), { pos: [-3, -9, 0], color: '#3a1a10', glow: 0.3, flat: true });
  sup.add(E.geo.cylinder(1.4, 2.0, 2.5, 8), { pos: [3, -9, 0], color: '#3a1a10', glow: 0.3, flat: true });
  const supMat = propMaterial({ roughness: 0.6, metalness: 0.5, glow: 2.0 });

  // ---------------- Deko ----------------
  const LAVA = -9;
  // Schlot
  const chim = new Geo();
  chim.add(E.geo.cylinder(2.2, 3.4, 40, 14, 8), { pos: [0, 20, 0], color: '#3a2a24', colorFn: (x, y) => (Math.floor(y / 6) % 2 ? '#4a332a' : '#3a2a24'), jitter: 0.03 });
  for (const y of [10, 22, 34]) chim.add(E.geo.cylinder(2.7 - y * 0.012, 2.8 - y * 0.012, 0.6, 14), { pos: [0, y, 0], color: '#2a201c' });
  chim.add(E.geo.cylinder(2.35, 2.25, 1.0, 14, 1, true), { pos: [0, 40.4, 0], color: '#ff7a2a', glow: 2.4 });
  chim.add(E.geo.cylinder(2.0, 2.0, 0.3, 14), { pos: [0, 40.0, 0], color: '#ffb050', glow: 3.0 });
  chim.add(E.geo.cylinder(4.5, 5.5, 4, 10), { pos: [0, 2, 0], color: '#2c2220', flat: true });
  // Rauchfahne (weiche Kugeln)
  const smoke = new Geo();
  for (let i = 0; i < 7; i++) smoke.add(E.geo.icosphere(2.4 + i * 0.7, 1, false), { pos: [i * 1.2, 44 + i * 3.2, -i * 0.8], color: '#3a2420', colorFn: (x, y) => (y < 46 ? '#ff7a3a' : '#3a2622'), glowFn: (x, y) => Math.max(0, 0.6 - (y - 42) * 0.12), sway: 0.6 });
  // Zahnrad (dreht sich um lokale Z-Achse)
  function gearGeo(teeth, R) {
    const g = new Geo();
    const sh = new E.Shape();
    const n = teeth * 4;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const rr = (i % 4 < 2) ? R : R * 0.86;
      if (i === 0) sh.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); else sh.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    const hole = new E.Shape(); hole.arc(0, 0, R * 0.22, 0, Math.PI * 2, false);
    sh.holes.push(hole);
    g.add(E.geo.extrude(sh, { depth: R * 0.18, bevel: false, curveSegments: 8 }), { color: '#5a4a3e', jitter: 0.03 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      g.add(E.geo.box(R * 0.12, R * 0.5, R * 0.1), { pos: [Math.cos(a) * R * 0.5, Math.sin(a) * R * 0.5, 0], rot: [0, 0, a - Math.PI / 2], color: '#4a3c32' });
    }
    g.add(E.geo.cylinder(R * 0.24, R * 0.24, R * 0.3, 16), { rot: [Math.PI / 2, 0, 0], color: '#c8501a', glow: 0.7 });
    return g.build();
  }
  // Rohrleitung längs der Bahn (lang, unterteilt)
  const pipe = new Geo();
  pipe.add(E.geo.cylinder(0.75, 0.75, 40, 12, 20, true), { rot: [Math.PI / 2, 0, 0], color: '#5a4034', colorFn: (x, y, z) => (Math.abs(((z % 8) + 8) % 8 - 4) < 0.3 ? '#2a201c' : '#6a4a3a') });
  pipe.add(E.geo.cylinder(0.45, 0.45, 40, 10, 20, true), { pos: [1.7, 0.4, 0], rot: [Math.PI / 2, 0, 0], color: '#3a3532' });
  along(8, (z) => {
    pipe.add(E.geo.box(0.4, 9, 0.4), { pos: [0.8, -4.6, z], color: '#2a2523' });
    pipe.add(E.geo.torus(0.82, 0.1, 6, 16), { pos: [0, 0, z], color: '#ffb050', glow: 1.2 });
  });
  // Rohrbogen über die Bahn
  const pArc = new Geo();
  pArc.add(E.geo.torus(14, 0.65, 10, 40, Math.PI), { pos: [0, -2, 0], color: '#5a4034' });
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * Math.PI;
    pArc.add(E.geo.torus(0.75, 0.12, 6, 14), { pos: [Math.cos(a) * 14, -2 + Math.sin(a) * 14, 0], rot: [Math.PI / 2, a, 0], color: '#ff9a40', glow: 1.6 });
  }
  pArc.add(E.geo.box(1.2, 14, 1.2), { pos: [-14, -9, 0], color: '#2a2523' });
  pArc.add(E.geo.box(1.2, 14, 1.2), { pos: [14, -9, 0], color: '#2a2523' });
  // Lavafall: leuchtendes Band (Shader, fließt) aus einer Felskante
  const fallMat = new E.LitMaterial({
    color: '#000000', roughness: 1, side: 'double',
    hooks: {
      fragmentHead: NOISE_GLSL,
      fragment: `
        float t = mod(uTime, 1000.0);
        float n = dd_fbm(vec2(vUv.x * 6.0, vUv.y * 3.0 + t * 1.6));
        float streak = dd_noise(vec2(vUv.x * 18.0, vUv.y * 2.0 + t * 2.4));
        vec3 hot = mix(vec3(3.0, 0.55, 0.08), vec3(4.0, 2.2, 0.5), smoothstep(0.45, 0.85, n + streak * 0.3));
        float edge = smoothstep(0.0, 0.2, vUv.x) * smoothstep(1.0, 0.8, vUv.x);
        emissive += hot * (0.6 + 0.6 * n) * edge;
        albedo = vec3(0.05, 0.02, 0.01);
      `,
    },
  });
  const fall = new Geo({ uv: true });
  fall.add(vStrip(5, 26, 10), { pos: [0, 26, 0], color: '#ffffff' });
  const cliff = new Geo();
  cliff.add(rockGeo(7, 1, 91, 0.25, 0.8, [1.4, 2.0, 0.9]), { pos: [0, 14, -4.5], color: '#2a1a14', colorFn: (x, y) => (y > 24 ? '#3a2018' : y < 3 ? '#5a2410' : '#2a1a14'), flat: true });
  cliff.add(E.geo.box(6, 2, 4), { pos: [0, 26.5, -1], color: '#3a2a24', flat: true });
  // Fabrikblock mit Glutfenstern
  const fac = new Geo();
  fac.add(E.geo.box(16, 14, 12), { pos: [0, 7, 0], color: '#2c2422' });
  fac.add(E.geo.box(16.4, 1, 12.4), { pos: [0, 14, 0], color: '#3a2e2a' });
  for (let i = 0; i < 4; i++) for (const sz of [-1, 1]) fac.add(E.geo.box(2.2, 3, 0.2), { pos: [-5.4 + i * 3.6, 8, sz * 6.05], color: '#ffa040', glow: 1.6 });
  for (let i = 0; i < 3; i++) fac.add(E.geo.box(4, 3, 12), { pos: [-5 + i * 5, 15.5, 0], rot: [0, 0, 0.35], color: '#3a2e2a' });
  fac.add(E.geo.cylinder(1, 1.2, 10, 10), { pos: [5, 20, 3], color: '#3a2a24' });
  fac.add(E.geo.cylinder(1.1, 1.0, 0.6, 10), { pos: [5, 25, 3], color: '#ff7a2a', glow: 2.2 });
  // Fels-Inseln in der Lava
  const isle = new Geo();
  isle.add(rockGeo(4, 1, 95, 0.3, 1, [1.3, 0.6, 1.1]), { color: '#241612', colorFn: (x, y) => (y < 0.3 ? '#ff5a1a' : '#241612'), glowFn: (x, y) => (y < 0.4 ? 1.2 : 0), flat: true });

  const darkMat = propMaterial({ roughness: 0.55, metalness: 0.45, glow: 2.0 });
  const gearMat = propMaterial({ roughness: 0.4, metalness: 0.75, glow: 2.0, spin: 0.45 });
  const smokeMat = propMaterial({ roughness: 1, glow: 1.5 });
  const side = (rr) => (rr() < 0.5 ? -1 : 1);

  return {
    track: [
      ...k.deckParts(deckMats, { thick: 1.0 }),
      { name: 'rail', geo: rail.build(), mat: railMat, castShadow: true },
      { name: 'truss', geo: sup.build(), mat: supMat, receiveShadow: false },
    ],
    decor: [
      { name: 'chimney', geo: chim.build(), mat: darkMat, spacing: 46, maxPer: 1, ahead: 330,
        companions: [{ geo: smoke.build(), mat: smokeMat }],
        place: (rr, s, emit) => { const sd = side(rr); emit(sd * (32 + rr() * 50), LAVA - 1, 0, rr() * 6.28, 0.7 + rr() * 0.6); } },
      { name: 'gear', geo: gearGeo(14, 6), mat: gearMat, spacing: 40, maxPer: 1,
        place: (rr, s, emit) => { const sd = side(rr); emit(sd * (18 + rr() * 14), LAVA + 2 + rr() * 4, 0, sd * (Math.PI / 2 - 0.3), 0.8 + rr() * 0.8); } },
      { name: 'gearS', geo: gearGeo(10, 3), mat: gearMat, spacing: 28, maxPer: 1,
        place: (rr, s, emit) => { const sd = side(rr); emit(sd * (11 + rr() * 6), LAVA + 4 + rr() * 5, 0, sd * Math.PI / 2, 0.8 + rr() * 0.5); } },
      { name: 'pipe', geo: pipe.build(), mat: darkMat, spacing: 40, dense: false, jitter: 0, maxPer: 2,
        place: (rr, s, emit) => { emit(-7.4, -1.5, 0, 0, 1); if (rr() < 0.6) emit(7.4, -2.5, 0, Math.PI, 1); } },
      { name: 'pipeArc', geo: pArc.build(), mat: darkMat, spacing: 120, maxPer: 1, ahead: 330, place: (rr, s, emit) => emit(0, 0, 0, 0, 1) },
      { name: 'cliff', geo: cliff.build(), mat: darkMat, spacing: 70, maxPer: 1, ahead: 330,
        companions: [{ geo: fall.build(), mat: fallMat }],
        place: (rr, s, emit) => { const sd = side(rr); emit(sd * (20 + rr() * 30), LAVA - 2, 0, sd < 0 ? Math.PI / 2 : -Math.PI / 2, 0.9 + rr() * 0.4); } },
      { name: 'factory', geo: fac.build(), mat: darkMat, spacing: 60, maxPer: 1, ahead: 330,
        place: (rr, s, emit) => { const sd = side(rr); emit(sd * (40 + rr() * 50), LAVA - 1, 0, rr() * 6.28, 0.8 + rr() * 0.6); } },
      { name: 'isle', geo: isle.build(), mat: darkMat, spacing: 22, maxPer: 1,
        place: (rr, s, emit) => { const sd = side(rr); emit(sd * (12 + rr() * 40), LAVA + 0.2, 0, rr() * 6.28, 0.6 + rr() * 1.2); } },
    ],
  };
}
