// Lager Lichtwacht – Aufbau: Gelände (Blöcke), Gebäude (Meshes mit Block-Kollisionskern), Ausstattung (Dresser),
// unsichtbare Hindernisse (feines Raster, überschreibt groundAt/clearAt nur für die Lagerwelt), Lichter, Rauch, Animation.
// Koordinaten im Plan relativ zur Dorfmitte (Leuchtfeuer), +z = Süden (Bach, Felder), -z = Norden (Portal).

const HUB_W = 100, HUB_D = 100, HUB_H = 40, HUB_BASE = 6, HUB_CX = 50, HUB_CZ = 50;
const HUB_PI = Math.PI, HUB_HP = Math.PI / 2;
// Gebäude: id, x, z (Mitte relativ), ry (nur Vielfache von 90°)
const HUB_GEB = [
  { id: 'hub_leuchtfeuer', x: 0, z: 0, ry: 0 },
  { id: 'hub_aeltestenhaus', x: -10, z: -18, ry: 0, k: 'ida' },
  { id: 'hub_schmiede', x: -17, z: -6.5, ry: HUB_HP, k: 'hilde' },
  { id: 'hub_turm', x: 21, z: -7, ry: 0, k: 'oswin' },
  { id: 'hub_kartenzelt', x: 5.5, z: -13, ry: 0, k: 'wenna' },
  { id: 'hub_stand2', x: 13.5, z: -14.2, ry: 0, k: 'mara' },
  { id: 'hub_stand0', x: 9.7, z: -13.6, ry: 0.0 },
  { id: 'hub_stand1', x: 17.6, z: -10.8, ry: -HUB_HP },
  { id: 'hub_stand3', x: 17.6, z: -14.4, ry: -HUB_HP },
  { id: 'hub_haus_a', x: -26.5, z: 0, ry: HUB_HP },
  { id: 'hub_haus_b', x: -23, z: -14, ry: 0 },
  { id: 'hub_haus_d', x: -22.5, z: 7.5, ry: HUB_HP },
  { id: 'hub_haus_c', x: 22.5, z: -18.5, ry: -HUB_HP },
  { id: 'hub_haus_e', x: 11, z: -22, ry: 0 },
  { id: 'hub_haus_f', x: 16.5, z: 7, ry: HUB_PI },
  { id: 'hub_haus_a', x: 25.5, z: 2, ry: -HUB_HP, v: 1 },
  { id: 'hub_haus_b', x: 23, z: 9, ry: HUB_PI, v: 1 },
  { id: 'hub_haus_d', x: -12.5, z: -26.5, ry: 0, v: 1 },
  { id: 'hub_haus_c', x: -27.5, z: -8.5, ry: HUB_HP, v: 1 },
  { id: 'hub_haus_e', x: -24, z: 21, ry: 0, v: 1 },
  { id: 'hub_muehle', x: 16, z: 27, ry: HUB_PI },
  { id: 'hub_stall', x: -12, z: 26.5, ry: HUB_PI },
  { id: 'hub_wachturm', x: 9, z: -28, ry: 0.3 },
  { id: 'hub_portalplatz', x: 0, z: -28, ry: 0 },
  { id: 'hub_bruecke', x: 0, z: 15, ry: 0 },
];
// Wege: [Breite, [x,z], [x,z], ...] (Pfadblöcke)
const HUB_WEGE = [
  [3.2, [0, -8], [0, -24]], [3.2, [8, 0], [23, 0]], [3.2, [-8, 0], [-24, 0]], [3.2, [0, 8], [0, 32]],
  [2.0, [-10, -14.8], [-10, -9.5]], [2.0, [-13.4, -4.7], [-9.5, -3.5]], [1.6, [17, -4.9], [17, -1.5]], [1.6, [21, -4.3], [21, -1.5]],
  [1.4, [-24, -12], [-24, -2]], [1.4, [-26.5, -3.2], [-24, -3.2]], [1.4, [-20, 8.3], [-14, 8.3], [-9, 5]],
  [1.4, [9.9, -19.8], [9, -17]], [1.6, [13, -10], [13, -6], [8.5, -6]], [1.4, [23.4, -15.8], [23.4, -2]],
  [1.4, [15.6, 4.8], [15.6, 1.5]], [1.4, [23.9, 6.8], [23.9, 1.5]], [1.4, [-12.4, -23.5], [-12.4, -21], [-6, -21], [-1.5, -21]],
  [1.4, [-1.5, 22], [-8, 22.5]], [1.4, [1.5, 24], [12, 24.5], [14.5, 25]], [1.4, [-24, 18.8], [-24, 14], [-15, 11], [-6, 11]],
];
function hubFlussZ(x) { return HUB_CZ + 15 + Math.sin((x - HUB_CX) * 0.09) * 2.0; }
function hubXf(b, lx, lz) { const c = Math.cos(b.ry || 0), s = Math.sin(b.ry || 0); return [b.x + lx * c + lz * s, b.z - lx * s + lz * c]; }

// ---------- Unsichtbare Hindernisse (0,5-m-Raster): Oberkante je Zelle ----------
class HubHindernis {
  constructor(W, D, base) { this.S = 2; this.W = W * 2; this.D = D * 2; this.top = new Float32Array(this.W * this.D); this.base = base; }
  set(i, j, t) { if (i < 0 || j < 0 || i >= this.W || j >= this.D) return; const k = j * this.W + i; if (t > this.top[k]) this.top[k] = t; }
  at(x, z) { const i = Math.floor(x * 2), j = Math.floor(z * 2); if (i < 0 || j < 0 || i >= this.W || j >= this.D) return 0; return this.top[j * this.W + i]; }
  kreis(x, z, r, t) { for (let j = Math.floor((z - r) * 2); j <= Math.floor((z + r) * 2); j++) for (let i = Math.floor((x - r) * 2); i <= Math.floor((x + r) * 2); i++) { const px = (i + 0.5) / 2, pz = (j + 0.5) / 2; if (Math.hypot(px - x, pz - z) <= r + 0.05) this.set(i, j, t); } }
  rechteck(x, z, hw, hd, ry, t) {
    const c = Math.cos(ry), s = Math.sin(ry), R = Math.hypot(hw, hd) + 0.5;
    for (let j = Math.floor((z - R) * 2); j <= Math.floor((z + R) * 2); j++) for (let i = Math.floor((x - R) * 2); i <= Math.floor((x + R) * 2); i++) {
      const px = (i + 0.5) / 2 - x, pz = (j + 0.5) / 2 - z, lx = px * c - pz * s, lz = px * s + pz * c;
      if (Math.abs(lx) <= hw + 0.05 && Math.abs(lz) <= hd + 0.05) this.set(i, j, t);
    }
  }
  linie(x0, z0, x1, z1, th, t) { const L = Math.hypot(x1 - x0, z1 - z0); this.rechteck((x0 + x1) / 2, (z0 + z1) / 2, th / 2, L / 2, Math.atan2(x1 - x0, z1 - z0), t); }
  // Welt-Abfragen der Lagerwelt erweitern (nur diese Instanz)
  install(world) {
    const ob = this, proto = Object.getPrototypeOf(world);
    world.hubHindernis = ob;
    world.groundAt = function (fx, fz, fromY) {
      const g = proto.groundAt.call(this, fx, fz, fromY), t = ob.at(fx, fz);
      if (t > g) { if (fromY >= t - 0.001) return t; return Math.floor(fromY) + 1; }
      return g;
    };
    world.clearAt = function (fx, fz, y, h) {
      const t = ob.at(fx, fz);
      if (t > 0 && y < t - 0.06 && y + h > ob.base - 0.5) return false;
      return proto.clearAt.call(this, fx, fz, y, h);
    };
  }
}

// ---------- Gelände ----------
function hubGelaende(C) {
  const { W, D, base, world, floor, hmap, region } = C;
  const rv = (a) => 35.5 + (valueNoise2(a * 2.1 + 3, 0.5, 9) - 0.5) * 6;
  C.rand = rv;
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    const dx = x + 0.5 - HUB_CX, dz = z + 0.5 - HUB_CZ, d = Math.hypot(dx, dz), a = Math.atan2(dz, dx), r = rv(a), i = z * W + x;
    if (d < r) {
      for (let y = 0; y < base; y++) world.set(x, y, z, y === base - 1 ? B.GRASS : y > base - 4 ? B.DIRT : B.STONE);
      floor[i] = base; region[i] = 0; hmap[i] = base;
    } else {
      const n = valueNoise2(x * 0.11, z * 0.11, 5), e = d - r;
      let hh = base + 1 + Math.floor(e * 0.5 + n * 3.2 + (e > 6 ? (e - 6) * 0.35 : 0));
      hh = Math.min(hh, HUB_H - 6);
      for (let y = 0; y < hh; y++) world.set(x, y, z, y === hh - 1 ? B.GRASS : y > hh - 4 ? B.DIRT : B.STONE);
      hmap[i] = hh; floor[i] = -1;
    }
  }
  // Bach (West -> Ost), Ufer flach abgestuft; außerhalb des Dorfes als Tal durch die Hügel
  C.wasser = new Uint8Array(W * D); C.ufer = new Uint8Array(W * D);
  for (let x = 0; x < W; x++) {
    const zr = hubFlussZ(x + 0.5);
    for (let z = Math.floor(zr - 7); z <= Math.ceil(zr + 7); z++) {
      if (z < 0 || z >= D) continue;
      const i = z * W + x, dd = Math.abs(z + 0.5 - zr);
      if (dd < 2.1) {
        for (let y = base - 3; y < HUB_H; y++) world.set(x, y, z, 0);
        world.set(x, base - 4, z, B.SAND); world.set(x, base - 3, z, B.SAND); world.set(x, base - 2, z, B.WATER);
        floor[i] = base - 1; hmap[i] = base - 1; C.wasser[i] = 1; region[i] = 0;
      } else if (dd < 3.3) {
        for (let y = base - 1; y < HUB_H; y++) world.set(x, y, z, 0);
        world.set(x, base - 2, z, hash3(x, z, 3) < 0.55 ? B.SAND : B.DIRT);
        if (floor[i] < 0) C.ufer[i] = 2; else C.ufer[i] = 1;
        floor[i] = base - 1; hmap[i] = base - 1; region[i] = 0;
      } else if (floor[i] < 0 && dd < 7) {
        // Talhänge
        const lim = base + Math.floor((dd - 3.3) * 1.2);
        for (let y = lim; y < HUB_H; y++) world.set(x, y, z, 0);
        if (lim > 0) world.set(x, lim - 1, z, B.GRASS);
        hmap[i] = Math.min(hmap[i], lim);
      }
    }
  }
  // Wege (Pfadblöcke) mit leicht unruhigen Rändern
  const setTop = (x, z, b) => { if (x < 0 || z < 0 || x >= W || z >= D) return; const i = z * W + x; if (floor[i] !== base) return; world.set(x, base - 1, z, b); C.weg[i] = 1; };
  C.weg = new Uint8Array(W * D);
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    const dx = x + 0.5 - HUB_CX, dz = z + 0.5 - HUB_CZ, d = Math.hypot(dx, dz), wob = (valueNoise2(x * 0.4, z * 0.4, 8) - 0.5) * 0.8;
    if (d < 7.4 + wob * 0.5) setTop(x, z, B.COBBLE);
    else if (d > 8.4 + wob && d < 10.4 + wob) setTop(x, z, B.PATH);
  }
  for (const w of HUB_WEGE) {
    const br = w[0];
    for (let k = 1; k < w.length - 1; k++) {
      const [x0, z0] = w[k], [x1, z1] = w[k + 1], L = Math.hypot(x1 - x0, z1 - z0);
      for (let s = 0; s <= L; s += 0.35) {
        const px = HUB_CX + lerp(x0, x1, s / L), pz = HUB_CZ + lerp(z0, z1, s / L), rr = br / 2 + (valueNoise2(px * 0.5, pz * 0.5, 4) - 0.5) * 0.7;
        for (let z = Math.floor(pz - rr); z <= Math.floor(pz + rr); z++) for (let x = Math.floor(px - rr); x <= Math.floor(px + rr); x++) if (Math.hypot(x + 0.5 - px, z + 0.5 - pz) <= rr + 0.2) setTop(x, z, B.PATH);
      }
    }
  }
  // Marktplatz und Portalplatz gepflastert
  const pflaster = (x0, z0, x1, z1) => { for (let z = Math.floor(HUB_CZ + z0); z < HUB_CZ + z1; z++) for (let x = Math.floor(HUB_CX + x0); x < HUB_CX + x1; x++) if (hash3(x, z, 5) < 0.93 || (x > HUB_CX + x0 + 1 && x < HUB_CX + x1 - 2 && z > HUB_CZ + z0 + 1 && z < HUB_CZ + z1 - 2)) setTop(x, z, B.COBBLE); };
  pflaster(8, -16, 19, -7);
  // Felder & Gärten: Erde
  const erde = (x0, z0, x1, z1) => { for (let z = Math.floor(HUB_CZ + z0); z < HUB_CZ + z1; z++) for (let x = Math.floor(HUB_CX + x0); x < HUB_CX + x1; x++) { const i = z * W + x; if (floor[i] === base) { world.set(x, base - 1, z, B.DIRT); C.feld[i] = 1; } } };
  C.feld = new Uint8Array(W * D);
  erde(3, 20, 12, 30); erde(-10, 29.5, -2, 33.5); erde(19, 17.5, 26, 21); erde(-20, -23.5, -15, -20.5); erde(10.5, 11, 14.5, 13.5); erde(-30, 15.5, -27, 22);
}

// ---------- Platzierung von Gebäuden: Blockkern + Hindernisse ----------
function hubKerne(C) {
  const { W, world, floor, hmap, region, base, ob } = C;
  for (const b0 of HUB_GEB) {
    const info = HUB_BAU[b0.id] || {};
    const b = { x: HUB_CX + b0.x, z: HUB_CZ + b0.z, ry: b0.ry || 0 };
    for (const r of info.core || []) {
      const p0 = hubXf(b, r[0], r[1]), p1 = hubXf(b, r[2], r[3]);
      const x0 = Math.round(Math.min(p0[0], p1[0])), x1 = Math.round(Math.max(p0[0], p1[0])), z0 = Math.round(Math.min(p0[1], p1[1])), z1 = Math.round(Math.max(p0[1], p1[1]));
      for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
        const i = z * W + x; for (let y = base; y < base + 3; y++) world.set(x, y, z, B.PLANKS);
        floor[i] = -1; hmap[i] = base + 3; region[i] = -1;
      }
    }
    for (const o of info.obst || []) { const p = hubXf(b, o[0], o[1]); ob.rechteck(p[0], p[1], o[2], o[3], b.ry, base + 3.5); }
    for (const o of info.obstKreis || []) { const p = hubXf(b, o[0], o[1]); ob.kreis(p[0], p[1], o[2], base + 3.5); }
    for (const o of info.stufe || []) { const p = hubXf(b, o[0], o[1]); ob.rechteck(p[0], p[1], o[2], o[3], b.ry, base + o[4]); }
    const ht = HUB_HAUSTYPEN[b0.id]; if (ht) { const p = hubXf(b, ht.tuerX ?? 0, ht.d / 2 + 0.37); ob.rechteck(p[0], p[1], 0.75, 0.28, b.ry, base + 0.36); }
  }
  // Leuchtfeuer-Stufen begehbar (niedrige Hindernisse = Stufen)
  ob.kreis(HUB_CX, HUB_CZ, 3.05, base + 0.32); ob.kreis(HUB_CX, HUB_CZ, 2.6, base + 0.64); ob.kreis(HUB_CX, HUB_CZ, 2.15, base + 1.0);
  ob.kreis(HUB_CX, HUB_CZ, 1.35, base + 5);
  // Brücke und Steg: Bohlen-Blöcke auf Bodenhöhe über dem Wasser
  const deck = (x0, z0, x1, z1) => { for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) { const i = z * W + x; world.set(x, base - 1, z, B.PLANKS); world.set(x, base - 2, z, B.PLANKS); floor[i] = base; hmap[i] = base; C.deck[i] = 1; } };
  C.deck = new Uint8Array(W * C.D);
  const bz = Math.round(hubFlussZ(HUB_CX));
  deck(HUB_CX - 2, bz - 4, HUB_CX + 2, bz + 4);
  C.steg = { x: HUB_CX + 9, z: Math.floor(hubFlussZ(HUB_CX + 9) - 3.3) };
  deck(C.steg.x - 1, C.steg.z, C.steg.x + 1, C.steg.z + 4);
  // Brückengeländer
  for (const s of [-1, 1]) ob.linie(HUB_CX + s * 1.95, bz - 4.3, HUB_CX + s * 1.95, bz + 4.3, 0.2, base + 3);
  // Wasser selbst ist nicht begehbar (außer Brücke/Steg); Ufer außerhalb des Dorfes ebenso
  for (let i = 0; i < W * C.D; i++) { if (C.deck[i]) continue; const x = i % W, z = (i / W) | 0; if (C.wasser[i] || C.ufer[i] === 2) { ob.set(x * 2, z * 2, base + 3); ob.set(x * 2 + 1, z * 2, base + 3); ob.set(x * 2, z * 2 + 1, base + 3); ob.set(x * 2 + 1, z * 2 + 1, base + 3); } }
  // Steg-Seiten
  for (const s of [-1, 1]) ob.linie(C.steg.x + s * 1.05, C.steg.z + 1.2, C.steg.x + s * 1.05, C.steg.z + 4.0, 0.15, base + 3);
  ob.linie(C.steg.x - 1, C.steg.z + 4.05, C.steg.x + 1, C.steg.z + 4.05, 0.15, base + 3);
}

// ---------- Ausstattung (in statische Batches gebacken) ----------
function hubAusstattung(C, D) {
  const { base, ob } = C, r = RNG(777);
  const A = (x, z) => [HUB_CX + x, HUB_CZ + z];
  const put = (id, x, z, ry = 0, sc = 1, y = base, o) => { D.mesh(id, HUB_CX + x, y, HUB_CZ + z, ry, sc, o || {}); D.block(HUB_CX + x, HUB_CZ + z, 0.9); };
  const hk = (x, z, rr, t = base + 3) => ob.kreis(HUB_CX + x, HUB_CZ + z, rr, t);
  const hr = (x, z, hw, hd, ry = 0, t = base + 3) => ob.rechteck(HUB_CX + x, HUB_CZ + z, hw, hd, ry, t);
  C.lichter = C.lichter || []; C.rauch = C.rauch || []; C.feuer = C.feuer || []; C.glut = C.glut || [];
  const licht = (x, y, z, rad, cr, cg, cb) => C.lichter.push([HUB_CX + x, base + y, HUB_CZ + z, rad, cr, cg, cb]);
  // Gebäude
  for (const b0 of HUB_GEB) {
    const info = HUB_BAU[b0.id] || {};
    D.mesh(b0.id, HUB_CX + b0.x, base + (b0.id === 'hub_bruecke' ? 0.04 : 0), HUB_CZ + b0.z, b0.ry || 0, 1);
    const blockR = info.w ? Math.max(info.w, info.d) * 0.6 : 2.5; D.block(HUB_CX + b0.x, HUB_CZ + b0.z, blockR);
    const ht = HUB_HAUSTYPEN[b0.id]; if (ht) { const p = hubXf(b0, ht.tuerX ?? 0, ht.d / 2 + 1.1); D.block(HUB_CX + p[0], HUB_CZ + p[1], 1.3); }
    for (const l of info.licht || []) { const p = hubXf(b0, l[0], l[2]); licht(p[0], l[1], p[1], l[3], l[4], l[5], l[6]); }
    for (const s of info.rauch || []) { const p = hubXf(b0, s[0], s[2]); C.rauch.push([HUB_CX + p[0], base + s[1], HUB_CZ + p[1]]); }
    for (const g of info.glut || []) { const p = hubXf(b0, g[0], g[2]); C.glut.push([HUB_CX + p[0], base + g[1], HUB_CZ + p[1]]); }
  }
  // Leuchtfeuer: Feuer & Licht (Flamme wird animiert gezeichnet)
  C.feuer.push([HUB_CX, base + 4.6, HUB_CZ, 1.1]);
  // --- Platz: Bänke, Laternen, Blumenkübel, Banner ---
  for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + Math.PI / 4, x = Math.cos(a) * 5.4, z = Math.sin(a) * 5.4; put('hub_bank', x, z, Math.atan2(-x, -z) + Math.PI, 1); hr(x, z, 0.8, 0.3, Math.atan2(-x, -z), base + 0.45); }
  for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + 0.26, x = Math.cos(a) * 7.0, z = Math.sin(a) * 7.0; if (Math.abs(x) < 2.2 || Math.abs(z) < 2.2) continue; const ry = Math.atan2(x, z) + HUB_HP; put('hub_laterne', x, z, ry); hk(x, z, 0.22); const p = [x + Math.cos(ry) * 0.62, z - Math.sin(ry) * 0.62]; licht(p[0], 2.2, p[1], 7, 1.6, 1.15, 0.55); }
  for (const s of [-1, 1]) { put('hub_banner_blau', s * 2.4, -7.6, 0); hk(s * 2.4, -7.6, 0.25); put('hub_banner_rot', s * 2.4, 7.6, HUB_PI); hk(s * 2.4, 7.6, 0.25); put('hub_banner_gruen', 7.6, s * 2.4, HUB_HP); hk(7.6, s * 2.4, 0.25); put('hub_banner_gruen', -7.6, s * 2.4, -HUB_HP); hk(-7.6, s * 2.4, 0.25); }
  for (let k = 0; k < 4; k++) { const a = k / 4 * TAU, x = Math.cos(a) * 3.75, z = Math.sin(a) * 3.75; put('hub_toepfe', x + Math.cos(a + 0.5) * 0.4, z + Math.sin(a + 0.5) * 0.4, a, 0.9, base + 0.32); }
  // --- Versammlungsplatz: Dorflinde mit Rundbank, Sitzstämme ---
  put('hub_linde', -4.5, -11.5, 0.6, 0.85); hk(-4.5, -11.5, 0.75);
  put('hub_rundbank', -4.5, -11.5, 0.2, 1); hk(-4.5, -11.5, 1.45, base + 0.48);
  put('hub_sitzstamm', -7.5, -9.3, 0.5); put('hub_sitzstamm', -2.1, -8.8, -0.4); put('hub_tisch', -8.2, -12.6, 0.3); put('hub_hocker', -8.2, -11.6, 0); put('hub_hocker', -9.1, -13.1, 0.2);
  hr(-8.2, -12.6, 0.75, 0.45, 0.3);
  // --- Ältestenhaus: Gartenbeete dahinter, Laternen ---
  put('hub_beet_kohl', -17.5, -21.5, 0); put('hub_beet_karotte', -17.5, -20.2, 0); put('hub_vogelscheuche', -15.6, -22.6, 0.4);
  hr(-17.5, -20.85, 1.25, 1.15);
  for (const [x, z] of [[-20.5, -23], [-20.5, -19.6]]) put('hub_lattenzaun', x + 1, z, 0);
  put('hub_lattenzaun', -14.6, -21.3, HUB_HP); put('hub_lattenzaun', -20.6, -21.3, HUB_HP);
  // --- Schmiede-Umfeld ---
  put('hub_holzstapel', -21.6, -1.3, 0, 1); hr(-21.6, -1.5, 0.6, 0.55);
  put('hub_fass', -13.3, -2.5, 0.2); put('hub_kiste', -12.8, -10.4, 0.4, 0.9); put('hub_fass', -13.3, -10.8, 0, 0.9); hk(-13.3, -2.5, 0.35); hr(-13.0, -10.6, 0.6, 0.6);
  // --- Gelehrtenturm-Umfeld: Lesepult, Bücher, Kristalle, Menhir ---
  put('hub_pult', 18.6, -3.3, 0.2); hk(18.6, -3.3, 0.35);
  put('hub_buecher2', 19.6, -3.0, 0.5); put('hub_buecher1', 15.1, -4.2, -0.3);
  put('hub_kristall', 25.4, -4.4, 0.3, 1.0); hk(25.4, -4.4, 0.45);
  put('hub_buecherregal', 15.6, -4.62, 0); hr(15.6, -4.62, 0.72, 0.22);
  put('hub_runensockel', 24.0, -2.6, 0.4); hk(24.0, -2.6, 0.55); C.schwebe = [HUB_CX + 24.0, base + 1.55, HUB_CZ - 2.6]; put('hub_kristall_violett', 14.6, -9.4, 1.1, 0.9);
  put('hub_menhir', 25.6, -8.6, 0.4, 0.9); hk(25.6, -8.6, 0.55);
  // --- Markt: Kisten, Fässer, Säcke, Karren ---
  put('hub_karren', 11.2, -9.2, 0.6); hr(11.4, -9.1, 1.0, 0.65, 0.6);
  put('hub_fass', 15.9, -12.4, 0.3); put('hub_fass', 16.0, -13.2, 1.1, 0.9); hr(15.95, -12.8, 0.35, 0.8);
  put('hub_kiste', 7.6, -12.4, 0.2, 0.85); put('hub_kiste', 7.8, -12.0, 0.9, 0.7, base + 0.52); hk(7.7, -12.3, 0.45);
  put('hub_saecke', 12.0, -15.6, 0.3, 0.9);
  put('hub_kuerbisse', 8.6, -15.4, 0.4, 0.9);
  put('hub_laterne', 13.0, -9.8, -HUB_HP); hk(13.0, -9.8, 0.22); licht(13.0, 2.2, -10.4, 7, 1.6, 1.15, 0.55);
  // --- Heldenlager (Zelt, Feuer, Lagertruhe) ---
  put('hub_zelt', -8.6, 5.6, HUB_HP + 0.25); hr(-8.6, 5.6, 1.15, 1.35, HUB_HP + 0.25);
  put('hub_feuerstelle', -5.4, 8.4, 0); hk(-5.4, 8.4, 0.5, base + 0.3);
  C.feuer.push([HUB_CX - 5.4, base + 0.35, HUB_CZ + 8.4, 0.4]); licht(-5.4, 1.0, 8.4, 6, 2.0, 1.0, 0.4);
  put('hub_sitzstamm', -4.2, 9.9, 0.3); put('hub_sitzstamm', -6.9, 9.4, -0.5);
  put('hub_kiste', -9.8, 7.8, 0.3, 0.8); put('hub_rundschild', -10.4, 4.0, -1.2, 0.9, base + 0.4, { rx: -0.25 });
  // --- Übungsplatz (Puppe ist Entität) ---
  put('hub_zielscheibe', -16.6, 10.0, 2.5); hk(-16.6, 10.0, 0.6);
  put('hub_zielscheibe', -17.6, 6.8, 2.0); hk(-17.6, 6.8, 0.6);
  put('hub_waffenstaender', -11.9, 2.6, HUB_PI); hr(-11.9, 2.6, 0.9, 0.35);
  put('hub_heu', -15.4, 3.0, 0.2); put('hub_heu', -15.1, 3.1, 1.4, 1, base + 0.55); hr(-15.3, 3.0, 0.65, 0.5, 0.2);
  for (const [x, z, ry] of [[-18.5, 2.5, HUB_HP], [-18.5, 4.5, HUB_HP], [-12.7, 11.4, 0.1]]) { put('hub_zaun', x, z, ry); }
  ob.linie(HUB_CX - 18.5, HUB_CZ + 1.5, HUB_CX - 18.5, HUB_CZ + 5.5, 0.2, base + 3);
  // --- Brunnen ---
  put('hub_brunnen', 7.5, 6.5, 0.4); hk(7.5, 6.5, 1.1);
  put('hub_trog', 9.8, 5.2, 0.4 + HUB_HP); hr(9.8, 5.2, 0.8, 0.3, 0.4 + HUB_HP);
  put('hub_fass_wasser', 5.5, 8.3, 0); hk(5.5, 8.3, 0.4);
  // --- Gärten und Wäscheleinen ---
  put('hub_beet_salat', 12.5, 11.6, 0); put('hub_beet_bohnen', 12.5, 12.9, 0); hr(12.5, 12.25, 1.25, 1.2);
  put('hub_sonnenblume', 10.3, 11.8, 0.4); put('hub_bienenkorb', 14.6, 11.0, 0.3); hk(14.6, 11.0, 0.45);
  put('hub_waescheleine', 20.5, 5.4, 0.05); hk(18.6, 5.4, 0.15); hk(22.4, 5.5, 0.15);
  put('hub_waescheleine', -19.5, 12.6, HUB_HP + 0.1);
  put('hub_beet_kuerbis', -28.4, 18.0, HUB_HP); put('hub_beet_kohl', -28.4, 20.6, HUB_HP); hr(-28.4, 19.3, 0.6, 2.6);
  put('hub_beet_karotte', 20.5, 19.0, 0.1); put('hub_beet_salat', 23.5, 19.6, 0.1); hr(22, 19.3, 3, 0.7, 0.1);
  // --- Hausdetails (Bänke, Holz, Fässer) ---
  const hausDeko = [['hub_haus_a', 'hub_bank', 1.9, 3.3, 0], ['hub_haus_b', 'hub_holzstapel', 3.6, 0, HUB_HP], ['hub_haus_d', 'hub_fass', -2.6, 3.0, 0], ['hub_haus_c', 'hub_toepfe', 1.4, 3.2, 0], ['hub_haus_e', 'hub_bank', -1.0, 2.7, 0], ['hub_haus_f', 'hub_saecke', -1.8, 2.7, 0.3]];
  for (const b0 of HUB_GEB) {
    const dd = hausDeko.find((h) => h[0] === b0.id); if (!dd) continue;
    const p = hubXf(b0, dd[2] * (b0.v ? -1 : 1), dd[3]); put(dd[1], p[0], p[1], (b0.ry || 0) + dd[4] + (dd[1] === 'hub_holzstapel' ? 0 : 0));
    if (dd[1] === 'hub_bank') hr(p[0], p[1], 0.8, 0.3, b0.ry || 0, base + 0.45); else if (dd[1] === 'hub_holzstapel') hr(p[0], p[1], 0.6, 0.55, (b0.ry || 0) + dd[4]); else hk(p[0], p[1], 0.4);
  }
  // --- Portalplatz: Feuerschalen, Wachen-Wegweiser ---
  hk(0, -28, 3.3, base + 0.1); for (const s of [-1, 1]) hk(s * 1.5, -27.6, 0.45);
  hr(5.5, -13, 1.25, 0.72);
  for (const s of [-1, 1]) { put('hub_feuerschale', s * 3.2, -25.2, 0); hk(s * 3.2, -25.2, 0.45); C.feuer.push([HUB_CX + s * 3.2, base + 1.55, HUB_CZ - 25.2, 0.3]); licht(s * 3.2, 2.0, -25.2, 6, 2.0, 1.1, 0.45); }
  put('hub_wegweiser', 2.6, -9.6, 0.6); hk(2.6, -9.6, 0.2);
  put('hub_wegweiser', -2.2, 11.2, 2.8); hk(-2.2, 11.2, 0.2);
  // --- Straßenlaternen entlang der Wege ---
  const lat = [[2.3, -17, -HUB_HP], [-2.3, -21.5, HUB_HP], [14, 2.3, HUB_PI], [19.5, -2.3, 0], [-14.5, 2.3, HUB_PI], [-21.5, -2.3, 0], [2.3, 11.5, -HUB_HP], [-2.3, 20.5, HUB_HP], [2.3, 27, -HUB_HP]];
  for (const [x, z, ry] of lat) { put('hub_laterne', x, z, ry); hk(x, z, 0.22); const c = Math.cos(ry), s = Math.sin(ry); licht(x + c * 0.62, 2.2, z - s * 0.62, 7, 1.6, 1.15, 0.55); }
  // --- Bach: Steg, Boot, Schilf, Seerosen, Steine ---
  const sx = C.steg.x - HUB_CX, sz = C.steg.z - HUB_CZ;
  D.mesh('hub_steg', C.steg.x, base + 0.02, C.steg.z + 0.3, 0, 1);
  D.mesh('hub_boot', C.steg.x + 2.0, base - 1.2, C.steg.z + 3.2, 0.25, 1);
  D.mesh('hub_boot', HUB_CX - 18, base - 1.2, hubFlussZ(HUB_CX - 18) + 0.6, 1.6, 0.9);
  D.scatter({ ids: ['hub_schilf'], on: 'any', density: 0.32, scale: [0.7, 1.15], avoid: 0, area: (x, z) => C.ufer[z * C.W + x] && !C.deck[z * C.W + x] && hash3(x, z, 2) < 0.75, noQ: true });
  D.scatter({ ids: ['hub_seerose'], on: 'water', density: 0.08, scale: [0.8, 1.3], avoid: 0, yOff: -0.165, area: (x, z) => !C.deck[z * C.W + x], noQ: true });
  D.scatter({ ids: ['hub_kiesel'], on: 'any', density: 0.15, scale: [0.8, 1.6], avoid: 0, area: (x, z) => C.ufer[z * C.W + x] === 1 });
  // --- Felder: Weizen, Vogelscheuche, Heuballen ---
  D.scatter({ ids: ['hub_weizen'], on: 'walk', density: 1, scale: [0.95, 1.1], avoid: 0, jitter: 0.08, area: (x, z) => C.feld[z * C.W + x] && z >= HUB_CZ + 20 && x >= HUB_CX + 3 && x < HUB_CX + 12, noQ: true });
  D.scatter({ ids: ['hub_weizen'], on: 'walk', density: 1, scale: [0.95, 1.1], avoid: 0, jitter: 0.08, area: (x, z) => C.feld[z * C.W + x] && z >= HUB_CZ + 29 && x < HUB_CX - 2, noQ: true });
  put('hub_vogelscheuche', 7.4, 25.2, -0.3); hk(7.4, 25.2, 0.25);
  put('hub_heurolle', 20.5, 23.8, 0.4); hr(20.5, 23.8, 0.6, 0.6, 0.4); put('hub_heurolle', 22.0, 25.4, 1.3); hr(22.0, 25.4, 0.6, 0.6, 1.3);
  put('hub_heu', 18.2, 30.4, 0.2); put('hub_heu', 19.3, 30.6, -0.1); put('hub_heu', 18.8, 30.5, 1.5, 1, base + 0.55); hr(18.8, 30.5, 1.1, 0.5);
  put('hub_karren', 12.8, 29.6, 2.2); hr(12.8, 29.6, 1.0, 0.65, 2.2);
  // --- Stallungen: Koppel, Tröge, Heu ---
  put('hub_trog', -8.5, 21.0, 0); hr(-8.5, 21.0, 0.8, 0.3);
  put('hub_heurolle', -18.5, 21.5, 0.3); hr(-18.5, 21.5, 0.6, 0.6, 0.3);
  put('hub_kiste', -6.0, 23.4, 0.6); hk(-6.0, 23.4, 0.4);
  for (let i = 0; i < 5; i++) put('hub_zaun', -18 + i * 2.05, 18.2, 0, 1);
  for (let i = 0; i < 3; i++) put('hub_zaun', -19.0, 19.2 + i * 2.05, HUB_HP, 1);
  ob.linie(HUB_CX - 19, HUB_CZ + 18.2, HUB_CX - 9, HUB_CZ + 18.2, 0.2, base + 3);
  ob.linie(HUB_CX - 19, HUB_CZ + 18.2, HUB_CX - 19, HUB_CZ + 24.2, 0.2, base + 3);
  // --- Wachturm, Bienen, Kleinkram am Rand ---
  put('hub_bienenkorb', 24.2, 22.3, 0.2); put('hub_bienenkorb', 25.4, 21.6, -0.3); hk(24.8, 22, 0.9);
  put('hub_holzstapel', 5.5, -27.6, 0.4); hr(5.5, -27.6, 0.6, 0.55, 0.4);
  put('hub_fass', -25.7, 3.8, 0.4); hk(-25.7, 3.8, 0.35);
  // --- Dorfrand: Zaun entlang des Randes mit Lücken an Wegen/Bach ---
  const W = C.W;
  for (let a = 0; a < TAU; a += 0.055) {
    const rr = C.rand(a) - 2.2, x = Math.cos(a) * rr, z = Math.sin(a) * rr, gx = Math.floor(HUB_CX + x), gz = Math.floor(HUB_CZ + z), i = gz * W + gx;
    if (C.weg[i] || C.wasser[i] || C.ufer[i] || C.floor[i] !== base) continue;
    if (Math.abs(x) < 3 || valueNoise2(a * 4, 1, 3) < 0.38) continue;
    if (!D.free(HUB_CX + x, HUB_CZ + z, 1.0)) continue;
    D.mesh('hub_zaun', HUB_CX + x, base, HUB_CZ + z, -a + HUB_HP + Math.PI, 1);
    ob.rechteck(HUB_CX + x, HUB_CZ + z, 1.0, 0.12, -a + HUB_HP + Math.PI, base + 3);
  }
  // --- Bäume im Dorf (gezielt) ---
  const baeume = [['hub_kirsche0', -15.5, -15.5], ['hub_kirsche1', 6.5, -20.5], ['hub_birke0', 27.5, -11], ['hub_eiche1', -29.5, 6.5], ['hub_herbst0', 20, 14.5], ['hub_kirsche1', -18, 15.5], ['hub_eiche0', 29, 10], ['hub_birke1', -6.8, -20.5], ['hub_herbst2', -21, -26.5], ['hub_eiche2', 27, 20.5], ['hub_kirsche0', 4, 31.5], ['hub_herbst1', -26, 26.5], ['hub_birke0', 9.5, 17.5], ['hub_eiche1', -6, 30.5], ['hub_tanne0', 15, -27], ['hub_birke1', -29.5, -15.5]];
  for (const [id, x, z] of baeume) { put(id, x, z, r() * TAU, r.range(0.9, 1.15)); hk(x, z, 0.42); }
  // --- Natur außerhalb (Hügel): Wald ---
  const W0 = C.W;
  const rand = (x, z) => { const dx = x + 0.5 - HUB_CX, dz = z + 0.5 - HUB_CZ; return Math.hypot(dx, dz) - C.rand(Math.atan2(dz, dx)); };
  const tal = (x, z) => !C.wasser[z * W0 + x] && !C.ufer[z * W0 + x];
  D.scatter({ ids: ['hub_eiche_f0', 'hub_eiche_f1', 'hub_eiche_f2', 'hub_herbst_f0', 'hub_herbst_f1', 'hub_eiche_f1', 'hub_birke0'], on: 'wall', density: 0.1, scale: [0.85, 1.25], avoid: 1.4, reserve: 1.8, area: (x, z) => rand(x, z) > 0.6 && rand(x, z) < 4.5 && tal(x, z) });
  D.scatter({ ids: ['hub_tanne0', 'hub_tanne1', 'hub_tanne0'], on: 'wall', density: 0.035, scale: [0.85, 1.35], avoid: 1.3, reserve: 1.6, area: (x, z) => rand(x, z) > 2.5 && tal(x, z) });
  D.scatter({ ids: ['hub_eiche_f0', 'hub_eiche_f1', 'hub_eiche_f2', 'hub_herbst_f0', 'hub_herbst_f1', 'hub_herbst_f2'], on: 'wall', density: 0.045, scale: [0.9, 1.35], avoid: 1.5, reserve: 1.8, area: (x, z) => rand(x, z) > 4.5 && tal(x, z) });
  D.scatter({ ids: ['hub_busch0', 'hub_busch1', 'hub_farn', 'hub_farn', 'hub_busch2'], on: 'wall', density: 0.06, scale: [0.8, 1.3], avoid: 0.6, area: (x, z) => rand(x, z) > -0.2 && !C.wasser[z * W0 + x] });
  D.scatter({ ids: ['hub_stein0', 'hub_stein1', 'hub_stein2'], on: 'wall', density: 0.03, scale: [0.7, 1.4], avoid: 1, area: (x, z) => rand(x, z) > 0 });
  D.grass({ density: 4, on: 'wall', colors: ['#5c9a3c', '#6fae46', '#82b84e'], h: [0.3, 0.6], area: (x, z) => rand(x, z) > -0.5 && !C.wasser[z * W0 + x] });
  // --- Bodenbewuchs im Dorf ---
  const gruen = (x, z) => { const i = z * W0 + x; return !C.weg[i] && !C.feld[i] && !C.wasser[i] && !C.deck[i] && C.floor[i] === base; };
  D.grass({ density: 6, on: 'walk', colors: ['#5c9a3c', '#6fae46', '#7cba4c', '#4f8a34'], h: [0.18, 0.42], area: gruen, tip: '#b8d86a' });
  D.grass({ density: 2.5, on: 'any', colors: ['#6a9a3a', '#7aa844'], h: [0.25, 0.55], area: (x, z) => C.ufer[z * W0 + x] === 1 });
  D.scatter({ ids: ['hub_blumen0', 'hub_blumen1', 'hub_blumen2', 'hub_blumen3', 'hub_blumen4', 'hub_blumen5'], on: 'walk', density: 0.09, scale: [0.8, 1.3], avoid: 0, area: (x, z) => gruen(x, z) && valueNoise2(x * 0.2, z * 0.2, 6) > 0.45 });
  D.scatter({ ids: ['hub_gras', 'hub_farn'], on: 'walk', density: 0.05, scale: [0.8, 1.2], avoid: 0, area: (x, z) => gruen(x, z) && D.wallDist[z * W0 + x] <= 2 });
  D.scatter({ ids: ['hub_busch0', 'hub_busch1', 'hub_busch2'], on: 'walk', density: 0.08, scale: [0.6, 0.95], avoid: 0.9, reserve: 0.8, area: (x, z) => gruen(x, z) && D.wallDist[z * W0 + x] === 1 });
  D.scatter({ ids: ['hub_kiesel'], on: 'walk', density: 0.06, scale: [0.6, 1.2], avoid: 0, area: (x, z) => C.weg[z * W0 + x] && hash3(x, z, 9) < 0.5 });
  D.scatter({ ids: ['hub_pilze'], on: 'walk', density: 0.02, scale: [0.8, 1.2], avoid: 0, area: (x, z) => gruen(x, z) && D.wallDist[z * W0 + x] <= 2 });
}

// ---------- Belebung: animierte Teile (Flamme, Mühlenflügel, Rauch, Funken) ----------
class HubBelebung extends Prop {
  constructor(x, y, z, o) { super('hubdeko', x, y, z, o); }
  update(dt) {
    this.t += dt;
    const lod = G.settings ? G.settings.quality : 2;
    if (this.art === 'feuer') {
      const n = this.gross ? (lod ? 3 : 1) : 1;
      for (let i = 0; i < n; i++) if (rnd() < (this.gross ? 0.9 : 0.45)) {
        const s = this.s || 1, a = rnd() * TAU, rr = rnd() * 0.6 * s;
        FX.add({ x: this.x + Math.cos(a) * rr, y: this.y + rnd() * 0.3 * s, z: this.z + Math.sin(a) * rr, vx: rnd.range(-0.3, 0.3), vy: rnd.range(1.4, 2.6) * Math.sqrt(s), vz: rnd.range(-0.3, 0.3), life: rnd.range(0.4, 0.9), size: 0.25 * s, size2: 0.04, col: [1, 0.78, 0.3], col2: [1, 0.25, 0.05] });
      }
      if (this.gross && rnd() < dt * 6) FX.add({ x: this.x + rnd.range(-0.6, 0.6), y: this.y + 2.2, z: this.z + rnd.range(-0.6, 0.6), vx: rnd.range(-0.6, 0.6), vy: rnd.range(2, 3.5), vz: rnd.range(-0.6, 0.6), life: 2.2, size: 0.07, size2: 0.02, col: [1, 0.85, 0.4], shape: 0, drag: 0.3 });
    } else if (this.art === 'rauch') {
      this.cd = (this.cd || rnd()) - dt;
      if (this.cd <= 0) { this.cd = lod ? 0.28 : 0.6; const w = 0.35; FX.add({ x: this.x + rnd.range(-0.1, 0.1), y: this.y, z: this.z + rnd.range(-0.1, 0.1), vx: w + rnd.range(-0.1, 0.1), vy: rnd.range(0.7, 1.0), vz: w * 0.6, life: rnd.range(3.5, 5), size: 0.32, size2: 1.4, col: [0.62, 0.6, 0.6], col2: [0.85, 0.84, 0.86], add: false, a: 0.32, shape: 1, drag: 0.15 }); }
    } else if (this.art === 'glut') {
      if (rnd() < dt * 3) FX.add({ x: this.x + rnd.range(-0.4, 0.4), y: this.y, z: this.z + rnd.range(-0.3, 0.3), vx: rnd.range(-0.8, 0.8), vy: rnd.range(1.5, 3), vz: rnd.range(-0.8, 0.8), life: 0.9, size: 0.06, size2: 0.02, col: [1, 0.8, 0.3], shape: 0, grav: 4 });
      if (rnd() < dt * 4) FX.add({ x: this.x + rnd.range(-0.3, 0.3), y: this.y + 0.05, z: this.z + rnd.range(-0.2, 0.2), vy: 0.6, life: 0.6, size: 0.3, size2: 0.05, col: [1, 0.55, 0.15], col2: [0.8, 0.15, 0.02] });
    }
  }
  draw(R) {
    const t = G.time + this.t * 0;
    if (this.art === 'flamme') {
      const p1 = 1 + Math.sin(t * 7.3) * 0.06 + Math.sin(t * 11.1) * 0.04, p2 = 1 + Math.sin(t * 9.7 + 1) * 0.08;
      R.pushMeshAt('hub_flamme', this.x, this.y, this.z, t * 0.5, [p1, p2 * 1.1, p1]);
      R.pushMeshAt('hub_flamme', this.x, this.y + 0.04, this.z, -t * 0.8 + 1.3, [p2 * 0.72, p1 * 1.35, p2 * 0.72], 1, 0.95, 0.85);
      R.pushMeshAt('hub_flamme_kern', this.x, this.y + 0.02, this.z, t * 1.2, [p1, p2 * 1.15, p1]);
      const fl = 0.85 + Math.sin(t * 13) * 0.08 + Math.sin(t * 7.7) * 0.07;
      R.addLight(this.x, this.y + 2.2, this.z, 24 * fl, 3.2 * fl, 1.8 * fl, 0.75 * fl);
    } else if (this.art === 'kristall') {
      const y = this.y + Math.sin(t * 1.6) * 0.12;
      R.pushMeshAt('hub_schwebekristall', this.x, y, this.z, t * 0.7, 1, 1, 1, 1, 0.3 + Math.sin(t * 3) * 0.15);
      R.pushMeshAt('hub_runenring', this.x, this.y - 0.35, this.z, -t * 0.5, 1, 1, 1, 1, 0.2, 0, 1, 0.25, 0);
      R.addLight(this.x, y + 0.3, this.z, 6, 0.5, 1.0, 1.8);
      if (rnd() < 0.08) FX.add({ x: this.x + rnd.range(-0.4, 0.4), y: y + rnd.range(-0.3, 0.5), z: this.z + rnd.range(-0.4, 0.4), vy: 0.4, life: 1.2, size: 0.06, col: [0.5, 0.85, 1], shape: 1, drag: 0 });
    } else if (this.art === 'muehle') {
      R.pushMeshAt('hub_muehle_fluegel', this.x, this.y, this.z, this.yaw, 1, 1, 1, 1, 0, 0, 1, 0, -t * 0.55);
    }
  }
}

// ---------- Gesamtaufbau ----------
function hubBaueWelt(run, titleMode) {
  const W = HUB_W, D = HUB_D, base = HUB_BASE;
  const bio = BIOMES.lager;
  // Eigene Palette: grasgrüne Seitenflächen, damit Hänge und Ufer nicht als braune Stufen wirken
  const pal = Object.assign({}, bio.pal, { [B.GRASS]: { top: '#7cc44a', side: '#62903c' }, [B.PATH]: { top: '#c8a874', side: '#9a7a50' } });
  const world = new VoxelWorld(W, HUB_H, D, pal); world.seed = 4242;
  const N = W * D;
  const C = { W, D, base, world, floor: new Int16Array(N).fill(-1), walk: new Uint8Array(N), hmap: new Int16Array(N), region: new Int16Array(N).fill(-1), isCorr: new Uint8Array(N) };
  C.ob = new HubHindernis(W, D, base);
  hubGelaende(C);
  hubKerne(C);
  // Begehbarkeit (vor den Hindernis-Abfragen berechnet, Hindernisse danach abgezogen)
  for (let i = 0; i < N; i++) {
    const x = i % W, z = (i / W) | 0;
    if (C.floor[i] < 0) continue;
    C.walk[i] = world.clearAt(x + 0.5, z + 0.5, C.floor[i], 1.8) ? 1 : 0;
    if (C.weg[i]) C.isCorr[i] = 1;
  }
  const L = { spec: run.spec, bio, world, W, D, H: HUB_H, rooms: [{ id: 0, x: HUB_CX, z: HUB_CZ, r: 34, h: base, main: true, kind: 'start' }], corr: [], floor: C.floor, region: C.region, isCorr: C.isCorr, walk: C.walk, hmap: C.hmap, lights: [], fires: [], props: [], pools: [], rng: RNG(4242) };
  run.L = L; run.bio = bio; run.world = world;
  run.env = JSON.parse(JSON.stringify(bio.env)); run.env.sunDir = V3.norm(run.env.sunDir);
  run.env.fogDen = Math.min(run.env.fogDen ?? 0.009, 0.0065);
  run.explored = new Uint8Array(N).fill(1);
  run.roomState = [{ id: 0, cleared: true, entered: true }];
  run.flowT = 0; run.fires = [];
  // Ausstattung backen
  C.lichter = []; C.rauch = []; C.feuer = []; C.glut = [];
  if (G.R && typeof Dresser === 'function') {
    const Dr = new Dresser(run, { seed: 5 });
    // Plätze für Requisiten und Figuren freihalten
    for (const [x, z, rr] of HUB_FREI) Dr.block(HUB_CX + x, HUB_CZ + z, rr);
    try { hubAusstattung(C, Dr); } catch (e) { console.error('Lager-Ausstattung: ' + (e && e.message), e && e.stack); }
    Dr.finish(); run.dressInfo = Dr;
  }
  // Hindernisse aus dem Raster in die Begehbarkeit übernehmen
  for (let i = 0; i < N; i++) { if (!C.walk[i]) continue; const x = i % W, z = (i / W) | 0; const t = C.ob.at(x + 0.5, z + 0.5); if (t > base + 1.2) C.walk[i] = 0; }
  C.ob.install(world);
  run.flow = new FlowField(L);
  L.lights = C.lichter; run.staticLights = C.lichter;
  // Animierte Teile
  const add = (p) => { run.props.push(p); return p; };
  add(new HubBelebung(HUB_CX, base + 4.25, HUB_CZ, { art: 'flamme', id: 'hub_flamme' }));
  for (const f of C.feuer) add(new HubBelebung(f[0], f[1], f[2], { art: 'feuer', s: f[3] || 0.5, gross: (f[3] || 0) > 1 }));
  for (const s of C.rauch) add(new HubBelebung(s[0], s[1], s[2], { art: 'rauch' }));
  for (const g of C.glut) add(new HubBelebung(g[0], g[1], g[2], { art: 'glut' }));
  if (C.schwebe) add(new HubBelebung(C.schwebe[0], C.schwebe[1], C.schwebe[2], { art: 'kristall' }));
  const mu = HUB_GEB.find((b) => b.id === 'hub_muehle'), mf = HUB_BAU.hub_muehle.fluegel, mp = hubXf(mu, mf[0], mf[2]);
  add(new HubBelebung(HUB_CX + mp[0], base + mf[1], HUB_CZ + mp[1], { art: 'muehle', yaw: mu.ry }));
  run.hubC = C;
  return C;
}
// Freizuhaltende Plätze (Requisiten/Figuren): [x, z, r]
// Lager-Stimmung: Pollen, Löwenzahnflug, vereinzelt treibende Blätter (ersetzt den eingebauten 'pollen'-Effekt)
AMBIENT_FX.lichtwacht = (run, p, dt) => {
  const c = p || (G.cam ? { x: G.cam.target[0], y: G.cam.target[1], z: G.cam.target[2] } : null); if (!c) return;
  if (rnd() < dt * 9) FX.add({ x: c.x + rnd.range(-12, 12), y: c.y + rnd.range(0.4, 3.5), z: c.z + rnd.range(-12, 12), vx: rnd.range(0.1, 0.4), vy: rnd.range(-0.05, 0.12), vz: rnd.range(-0.1, 0.2), life: 4, size: 0.045, col: [1, 0.97, 0.75], shape: 1, drag: 0 });
  if (rnd() < dt * 1.2) FX.add({ x: c.x + rnd.range(-10, 10), y: c.y + rnd.range(1, 4), z: c.z + rnd.range(-10, 10), vx: rnd.range(0.3, 0.7), vy: rnd.range(-0.02, 0.1), vz: rnd.range(0, 0.3), life: 6, size: 0.08, col: [1, 1, 1], a: 0.7, add: false, shape: 1, drag: 0 });
  if (rnd() < dt * 0.8) { const herbst = rnd() < 0.5; FX.add({ x: c.x + rnd.range(-9, 9), y: c.y + rnd.range(3, 6), z: c.z + rnd.range(-9, 9), vx: rnd.range(0.2, 0.6), vy: -0.45, vz: rnd.range(-0.2, 0.2), life: 7, size: 0.1, col: herbst ? [0.95, 0.55, 0.15] : [1, 0.75, 0.85], a: 0.9, add: false, shape: 0, spin: rnd.range(-3, 3), drag: 0 }); }
};
BIOMES.lager.ambient = 'lichtwacht';
const HUB_FREI = [[0, 10, 1.5], [5.5, -13, 1.6], [0, -27, 2.2], [-6.6, 3.9, 1.0], [-9.5, -9.5, 1.0], [-14, 5.5, 1.2], [-10, -12.3, 0.8], [13.5, -13.4, 0.8], [3.6, -10.6, 0.8], [17.5, -2.6, 0.8], [-13.6, -7.2, 0.8]];
