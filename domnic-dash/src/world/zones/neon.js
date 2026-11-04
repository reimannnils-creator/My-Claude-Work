// Zone 3 – Neon-Boulevard: Hochstraße durch eine Nachtstadt. Türme mit Fensterlichtern (prozedural im Shader),
// Neon-Schilder aus Leuchtröhren, Skybridges über der Bahn, nasser Asphalt, Nieselregen, Stadtraster tief unten.
export const theme = {
  id: 'neon',
  sky: {
    zenith: '#03020c', mid: '#140a33', horizon: '#4a1656', midH: 0.22,
    sunDir: [0, -30], sunColor: '#000000', sunSize: 0.0, sunGlow: 0, sunHalo: 0, sunInt: 0,
    horizonGlow: 0.9, horizonGlowCol: '#ff2fa8',
    moonDir: [-22, 21], moonColor: '#d6f2ff', moonSize: 0.075, moonPhase: 0.55, moonRing: 0,
    stars: 0.85,
    clouds: 0.3, cloudLit: '#7a2a8a', cloudShade: '#0c0618', cloudScale: 0.5, cloudSharp: 0.3, cloudSpeed: 0.006,
  },
  fog: { color: '#3a1248', near: 30, far: 260 },
  light: {
    sun: '#9fb8ff', sunInt: 0.7, sunDir: [140, 58],
    hemiSky: '#4a3aa8', hemiGround: '#ff3fa0', hemiInt: 0.55,
    exposure: 1.2, env: 0.85, glowMul: 1.2,
  },
  env: { top: '#0e0a26', horizon: '#6a1e6e', bottom: '#120818', sun: '#38e8ff', sunInt: 1.2, sunSize: 0.12 },
  grade: { saturation: 1.22, contrast: 1.08, tint: '#f6f0ff', vignette: 0.36, ca: 0.18 },
  bloom: { strength: 0.95, radius: 0.8, threshold: 1.1 },
  bend: { h: 0.0015, vMin: -0.0012, vMax: -0.0002, len: 420 },
  ground: { type: 'city', y: -46, colors: ['#0d0b18', '#ffb35a', '#ff3fc8', '#3ff0ff'] },
  ambient: { shape: 'streak', color: '#9fd8ff', color2: '#ffb0f0', count: 900, size: 0.22, vel: [0.6, -14, 3], yMin: -6, box: [60, 26, 120], intensity: 0.9, wobble: 0.05, opacity: 0.55 },
  backdrop: [
    { kind: 'skyline', seed: 41, top: '#1c1238', bottom: '#2a1648', h: 0.75, fog: 0.35, windows: ['#ffcf8a', '#7fe8ff', '#ff8ad8'], neon: ['#ff3fd0', '#2ff3ff'], glow: 2.5 },
    { kind: 'skyline', seed: 57, top: '#0a0718', bottom: '#120a24', h: 0.62, fog: 0.12, windows: ['#ffcf8a', '#7fe8ff', '#ffe9b0', '#ff7ad9'], neon: ['#ff3fd0', '#2ff3ff', '#b46bff'], glow: 3.0 },
  ],
};

const WINDOW_HOOK = {
  vertexHead: 'varying vec3 vBPos;\nvarying vec3 vBN;\n',
  vertex: `
#ifdef INSTANCED
  vBPos = pos * vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
#else
  vBPos = pos;
#endif
  vBN = nrm;
`,
  fragmentHead: 'varying vec3 vBPos;\nvarying vec3 vBN;\n',
  fragment: `
{
  vec3 on = normalize(vBN);
  if (abs(on.y) < 0.5) {
    vec2 q = abs(on.x) > 0.5 ? vec2(vBPos.z, vBPos.y) : vec2(vBPos.x, vBPos.y);
    vec2 csz = vec2(2.4, 3.3);
    vec2 cell = floor(q / csz); vec2 f = fract(q / csz);
    float win = step(0.16, f.x) * step(f.x, 0.84) * step(0.22, f.y) * step(f.y, 0.74);
    float seed = dot(vColor, vec3(17.0, 31.0, 7.0)) + on.x * 3.0 + on.z * 5.0;
    float h = fract(sin(dot(cell + seed, vec2(12.9898, 78.233))) * 43758.5453);
    float floorLit = step(0.25, fract(sin((cell.y + seed) * 91.7) * 4375.5));
    float lit = step(0.56, h) * floorLit;
    vec3 wc = mix(vec3(1.0, 0.6, 0.28), vec3(0.35, 0.7, 1.0), step(0.8, h));
    wc = mix(wc, vec3(1.0, 0.35, 0.85), step(0.94, h));
    emissive += wc * win * lit * (0.8 + 0.9 * h) * uGlowMul;
    albedo = mix(albedo, vec3(0.02, 0.025, 0.04), win * 0.8);
    rough = mix(rough, 0.12, win);
  }
}
`,
};

export function build(k) {
  const { E, Geo, longBox, longCyl, propMaterial, T, rng, along, SEG, HALF } = k;
  const r = rng(303);

  // ---------------- Fahrbahn: nasser Asphalt, Neon-Linien ----------------
  const D = k.deckCanvases({ emissive: true });
  const { col, hgt, orm, emi, L, Lh } = D;
  T.rect(col.g, 0, 0, col.w, col.h, '#1b1a22');
  T.grain(col.g, col.w, col.h, { alpha: 0.35, op: 'overlay', seed: 31 });
  T.speckle(col.g, col.w, col.h, 4000, ['#2b2a34', '#121117', '#34323e'], 0.5, 1.3, 33, 0.8);
  T.blotch(col.g, col.w, col.h, { cell: 6, alpha: 0.25, op: 'multiply', seed: 34 });
  // Reifenspuren
  for (const lx of [-2.4, 0, 2.4]) for (const o of [-0.45, 0.45]) {
    k.mRect([{ g: col.g, L, fill: 'rgba(10,10,14,0.35)' }], lx + o - 0.12, 0, 0.24, 10);
  }
  T.rect(hgt.g, 0, 0, 512, 512, '#808080');
  T.grain(hgt.g, 512, 512, { alpha: 0.5, op: 'overlay', seed: 35 });
  // Rauheit: Asphalt 0.62, Pfützen glänzend
  T.rect(orm.g, 0, 0, 512, 512, 'rgb(255,160,0)');
  for (let i = 0; i < 26; i++) {
    const x = r() * 512, y = r() * 512, rx = 20 + r() * 70, ry = 30 + r() * 110;
    const gr = orm.g.createRadialGradient(x, y, 2, x, y, Math.max(rx, ry));
    gr.addColorStop(0, 'rgb(255,25,0)'); gr.addColorStop(0.7, 'rgb(255,40,0)'); gr.addColorStop(1, 'rgba(255,160,0,0)');
    orm.g.fillStyle = gr;
    for (const oy of [-512, 0, 512]) { orm.g.beginPath(); orm.g.ellipse(x, y + oy, rx, ry, 0, 0, Math.PI * 2); orm.g.fill(); }
    col.g.fillStyle = 'rgba(8,8,16,0.14)';
    for (const oy of [-1024, 0, 1024]) { col.g.beginPath(); col.g.ellipse(x * 2, y * 2 + oy, rx * 2, ry * 2, 0, 0, Math.PI * 2); col.g.fill(); }
  }
  // Spurtrenner: weiße Striche mit Cyan-Leuchten (3 m Strich, 2 m Lücke)
  for (const dx of [-1.2, 1.2]) {
    for (let y = 0; y < 10; y += 5) {
      k.mRect([{ g: col.g, L, fill: '#e8f6ff' }, { g: emi.g, L: Lh, fill: '#36d8ff' }, { g: orm.g, L: Lh, fill: 'rgb(255,90,0)' }, { g: hgt.g, L: Lh, fill: '#a0a0a0' }], dx - 0.07, y + 1, 0.14, 3);
    }
  }
  // Außenlinien: durchgehend Magenta
  for (const dx of [-3.6, 3.6]) {
    k.mRect([{ g: col.g, L, fill: '#ffd0f4' }, { g: emi.g, L: Lh, fill: '#ff2fc8' }, { g: orm.g, L: Lh, fill: 'rgb(255,70,0)' }], dx - 0.08, 0, 0.16, 10);
  }
  // Randstreifen mit Leucht-Pucks
  for (const sgn of [-1, 1]) {
    const x0 = sgn < 0 ? -4.2 : 3.72;
    k.mRect([{ g: col.g, L, fill: '#26252e' }, { g: orm.g, L: Lh, fill: 'rgb(255,110,90)' }], x0, 0, 0.48, 10);
    for (let y = 0.5; y < 10; y += 1) {
      const c = (y | 0) % 2 ? ['#9ff4ff', '#2fe0ff'] : ['#ffb0ee', '#ff3fd0'];
      k.mRect([{ g: col.g, L, fill: c[0] }, { g: emi.g, L: Lh, fill: c[1] }], x0 + 0.18, y - 0.06, 0.12, 0.12);
    }
  }
  emi.g.filter = 'blur(1.2px)'; emi.g.drawImage(emi.c, 0, 0); emi.g.filter = 'none';
  // Seiten: Beton mit Neonstreifen
  const S = k.sideCanvases({ emissive: true });
  T.rect(S.col.g, 0, 0, 512, 256, '#2a2833');
  T.blotch(S.col.g, 512, 256, { cell: 4, alpha: 0.3, op: 'overlay', seed: 12 });
  for (let x = 0; x < 512; x += 64) T.rect(S.col.g, x, 0, 2, 256, '#1a1920');
  T.rect(S.col.g, 0, 40, 512, 10, '#ff8ae6'); T.rect(S.emi.g, 0, 40, 512, 10, '#ff2fd0');
  T.rect(S.col.g, 0, 58, 512, 4, '#9ff4ff'); T.rect(S.emi.g, 0, 58, 512, 4, '#2fe0ff');
  T.rect(S.hgt.g, 0, 0, 512, 256, '#777');
  const deckMats = k.deckMaterials({ ...D, normalStrength: 1.2, normalScale: 0.6, emissive: '#ffffff', emissiveIntensity: 3.0, envIntensity: 0.9, side: { ...S, roughness: 0.6, emissive: '#ffffff', emissiveIntensity: 2.4 } });

  // ---------------- Geländer: Metallbarriere mit Neonröhren ----------------
  const rail = new Geo();
  for (const sx of [-1, 1]) {
    const x = sx * (HALF + 0.3);
    rail.add(longBox(0.22, 0.75, SEG, 2), { pos: [x, 0.38, 0], color: '#3a3946', jitter: 0.02 });
    rail.add(longBox(0.36, 0.08, SEG, 2), { pos: [x, 0.78, 0], color: '#5a5868' });
    rail.add(longCyl(0.05, SEG, 6, 2), { pos: [x - sx * 0.13, 0.66, 0], color: sx < 0 ? '#2ff3ff' : '#ff2fd0', glow: 2.2 });
    rail.add(longBox(0.03, 0.05, SEG, 2), { pos: [x - sx * 0.12, 0.2, 0], color: sx < 0 ? '#ff2fd0' : '#2ff3ff', glow: 2.0 });
    along(4, (z) => {
      rail.add(E.geo.box(0.3, 1.2, 0.18), { pos: [x + sx * 0.05, 0.6, z], color: '#4a4858' });
    });
    // Laternen (Neonmast)
    along(20, (z) => {
      rail.add(E.geo.cylinder(0.07, 0.09, 5.5, 6), { pos: [x + sx * 0.35, 2.75, z], color: '#3a3946' });
      rail.add(E.geo.box(1.4, 0.08, 0.14), { pos: [x - sx * 0.25, 5.45, z], color: '#3a3946' });
      rail.add(E.geo.box(0.9, 0.06, 0.2), { pos: [x - sx * 0.45, 5.38, z], color: sx < 0 ? '#9ff4ff' : '#ffb0ee', glow: 3.0 });
    }, 10);
  }
  const railMat = propMaterial({ roughness: 0.35, metalness: 0.6, glow: 1.6 });

  // ---------------- Stützen: Beton-T mit Lichtringen ----------------
  const sup = new Geo();
  sup.add(E.geo.box(2.4, 44, 2.4), { pos: [0, -24, 0], color: '#2c2a36', flat: true });
  sup.add(E.geo.box(7.2, 1.2, 3.2), { pos: [0, -2.2, 0], color: '#34323e', flat: true });
  for (const y of [-8, -16, -24, -32]) sup.add(E.geo.box(2.6, 0.18, 2.6), { pos: [0, y, 0], color: '#2ff3ff', glow: 2.0 });
  const supMat = propMaterial({ roughness: 0.7, glow: 1.8 });

  // ---------------- Deko ----------------
  const bMat = propMaterial({ roughness: 0.4, metalness: 0.35, glow: 1.0 });
  bMat.hooks = {
    ...bMat.hooks,
    vertexHead: bMat.hooks.vertexHead + WINDOW_HOOK.vertexHead,
    vertex: bMat.hooks.vertex + WINDOW_HOOK.vertex,
    fragmentHead: bMat.hooks.fragmentHead + WINDOW_HOOK.fragmentHead,
    fragment: bMat.hooks.fragment + WINDOW_HOOK.fragment,
  };
  bMat.needsUpdate = true;
  // Turm: Einheits-Quader (Basis y=0) + Dachkante; Größe über Instanz-Skalierung
  const tower = new Geo();
  tower.add(E.geo.box(1, 1, 1), { pos: [0, 0.5, 0], color: '#262838' });
  const towerGeo = tower.build();
  // Dachaufbauten (nicht skaliert): Antennen + Leuchtkrone
  const crown = new Geo();
  crown.add(E.geo.box(1, 0.25, 1), { pos: [0, 0.12, 0], color: '#ffffff', glow: 1.6 });
  crown.add(E.geo.cylinder(0.02, 0.02, 1.4, 4), { pos: [0.25, 0.9, 0.2], color: '#555' });
  crown.add(E.geo.sphere(0.04, 6, 4), { pos: [0.25, 1.6, 0.2], color: '#ff3040', glow: 4 });

  // Neon-Schilder: dunkle Platte + Leuchtröhren-Symbole (eigene Formen)
  function signGeo(variant) {
    const g = new Geo();
    g.add(E.geo.box(3.2, 4.4, 0.25), { pos: [0, 0, 0], color: '#121018' });
    const tube = (geo, o) => g.add(geo, { ...o, color: '#ffffff', glow: 1.4 });
    if (variant === 0) {
      tube(E.geo.torus(1.0, 0.07, 6, 40), { pos: [0, 0.6, 0.2] });
      tube(E.geo.torus(0.55, 0.07, 6, 30), { pos: [0, 0.6, 0.2] });
      tube(E.geo.box(2.2, 0.12, 0.12), { pos: [0, -1.3, 0.2] });
      tube(E.geo.box(1.4, 0.12, 0.12), { pos: [0, -1.7, 0.2] });
    } else if (variant === 1) {
      for (let i = 0; i < 3; i++) {
        tube(E.geo.box(1.8, 0.12, 0.12), { pos: [-0.2 + i * 0.2, 1.2 - i * 1.1, 0.2], rot: [0, 0, 0.7] });
        tube(E.geo.box(1.8, 0.12, 0.12), { pos: [0.2 + i * 0.2, 1.2 - i * 1.1, 0.2], rot: [0, 0, -0.7] });
      }
    } else {
      tube(E.geo.torus(0.9, 0.07, 6, 3), { pos: [0, 0.4, 0.2], rot: [0, 0, Math.PI / 2] });
      tube(E.geo.sphere(0.22, 10, 8), { pos: [0, 0.3, 0.2] });
      for (let i = 0; i < 4; i++) tube(E.geo.box(0.12, 0.5 + (i % 2) * 0.4, 0.12), { pos: [-1.0 + i * 0.66, -1.6, 0.2] });
    }
    // Rahmen
    g.add(E.geo.box(3.4, 0.1, 0.1), { pos: [0, 2.25, 0.15], color: '#ffffff', glow: 0.8 });
    g.add(E.geo.box(3.4, 0.1, 0.1), { pos: [0, -2.25, 0.15], color: '#ffffff', glow: 0.8 });
    return g.build();
  }
  // Skybridge über der Bahn
  const bridge = new Geo();
  bridge.add(E.geo.box(90, 3.2, 5), { pos: [0, 0, 0], color: '#2a2a3a' });
  bridge.add(E.geo.box(90, 1.0, 5.2), { pos: [0, 0.2, 0], color: '#0c0c14' });
  bridge.add(E.geo.box(90, 0.6, 5.3), { pos: [0, 0.2, 0], color: '#ffd8a0', glow: 1.2 });
  bridge.add(E.geo.box(90, 0.12, 5.4), { pos: [0, -1.65, 0], color: '#2ff3ff', glow: 2.6 });
  bridge.add(E.geo.box(90, 0.12, 5.4), { pos: [0, 1.65, 0], color: '#ff2fd0', glow: 2.6 });
  // Holo-Werbetafel auf Gerüst
  const board = new Geo();
  board.add(E.geo.box(0.4, 14, 0.4), { pos: [-4, -7, 0], color: '#3a3946' });
  board.add(E.geo.box(0.4, 14, 0.4), { pos: [4, -7, 0], color: '#3a3946' });
  board.add(E.geo.box(10, 5.5, 0.3), { pos: [0, 2.6, 0], color: '#151320' });
  board.add(E.geo.planeXY(9.4, 5, 1, 6), { pos: [0, 2.6, 0.17], color: '#ffffff', colorFn: (x, y) => (Math.floor((y - 0.1) * 3) % 2 ? '#ff4fd8' : '#40e8ff'), glow: 1.1 });
  board.add(E.geo.planeXY(9.4, 5, 1, 6), { pos: [0, 2.6, -0.17], rot: [0, Math.PI, 0], color: '#ffffff', colorFn: (x, y) => (Math.floor((y - 0.1) * 3) % 2 ? '#40e8ff' : '#b06bff'), glow: 1.1 });

  const signMat = propMaterial({ roughness: 0.3, metalness: 0.2, glow: 2.6 });
  const bridgeMat = propMaterial({ roughness: 0.4, metalness: 0.3, glow: 1.2 });
  const boardMat = propMaterial({ roughness: 0.4, glow: 1.0 });
  const side = (rr) => (rr() < 0.5 ? -1 : 1);
  const GROUND = -46;
  const towerColors = ['#262838', '#2c2440', '#1e2a3a', '#302a3c', '#24303a'];
  const towerPlace = (near) => (rr, s, emit) => {
    const sd = side(rr);
    const x = sd * (near ? 14 + rr() * 10 : 30 + rr() * 60);
    const w = 8 + rr() * 12, d = 8 + rr() * 14;
    const h = (near ? 40 : 55) + Math.pow(rr(), 1.5) * (near ? 70 : 110);
    emit(x + sd * w * 0.5, GROUND, 0, 0, w, h, d);
  };

  return {
    track: [
      ...k.deckParts(deckMats, { thick: 1.3 }),
      { name: 'rail', geo: rail.build(), mat: railMat, castShadow: true },
      { name: 'pillar', geo: sup.build(), mat: supMat, every: 2, receiveShadow: false },
    ],
    decor: [
      { name: 'towerNear', geo: towerGeo, mat: bMat, spacing: 22, maxPer: 1, colors: towerColors, place: towerPlace(true) },
      { name: 'towerFar', geo: towerGeo, mat: bMat, spacing: 13, maxPer: 1, colors: towerColors, ahead: 340, place: towerPlace(false) },
      { name: 'sign0', geo: signGeo(0), mat: signMat, spacing: 42, maxPer: 1, colors: ['#ff3fd0', '#2ff3ff', '#ffd040', '#9f6bff'],
        place: (rr, s, emit) => { const sd = side(rr); emit(sd * (12.5 + rr() * 2), 4 + rr() * 14, 0, sd < 0 ? Math.PI / 2 : -Math.PI / 2, 1 + rr() * 0.6); } },
      { name: 'sign1', geo: signGeo(1), mat: signMat, spacing: 50, maxPer: 1, colors: ['#2ff3ff', '#ff3fd0', '#7dff8a'],
        place: (rr, s, emit) => { const sd = side(rr); emit(sd * (12.5 + rr() * 2), 6 + rr() * 16, 0, sd < 0 ? Math.PI / 2 : -Math.PI / 2, 1 + rr() * 0.5); } },
      { name: 'sign2', geo: signGeo(2), mat: signMat, spacing: 55, maxPer: 1, colors: ['#ffd040', '#ff3fd0', '#2ff3ff'],
        place: (rr, s, emit) => { const sd = side(rr); emit(sd * (12.5 + rr() * 2), 2 + rr() * 12, 0, sd < 0 ? Math.PI / 2 : -Math.PI / 2, 1.2 + rr() * 0.6); } },
      { name: 'bridge', geo: bridge.build(), mat: bridgeMat, spacing: 150, maxPer: 1, ahead: 340, place: (rr, s, emit) => emit(0, 20 + rr() * 6, 0, 0, 1) },
      { name: 'board', geo: board.build(), mat: boardMat, spacing: 90, maxPer: 1,
        place: (rr, s, emit) => { const sd = side(rr); emit(sd * (11 + rr() * 3), 9 + rr() * 4, 0, sd * 0.35, 1); } },
    ],
  };
}
