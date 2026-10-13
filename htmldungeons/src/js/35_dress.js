// Modell-Deko für Level und Lager: Biome registrieren eine Ausstattungsfunktion, die Modelle (regMesh) streut.
// Alles wird in statische Batches je Region gebacken (Renderer.createStatic) – tausende Details ohne Zeichenkosten pro Objekt.
// Deko ist rein optisch (keine Kollision): große Objekte nur abseits begehbarer Felder ('wall', 'wallEdge', 'blocked')
// oder bewusst am Rand ('edge'). Kleinkram (Gras, Blumen, Kiesel) darf überall auf 'walk'.
//
//   regDress('auen', (D) => {
//     D.grass({ density: 6, colors: ['#5fa040', '#79b84c'], h: [0.25, 0.55] });
//     D.scatter({ ids: ['auen_eiche1', 'auen_eiche2'], on: 'wallEdge', density: 0.05, scale: [0.9, 1.3], reserve: 2 });
//     D.scatter({ ids: ['auen_blume'], on: 'walk', density: 0.04, scale: [0.8, 1.2], avoid: 0 });
//   });
//
// Spaltenarten (D.kind): 'walk' begehbar | 'lava' | 'water' (Oberfläche Wasser) | 'wall' Mauer/Klippe | 'blocked' Boden, aber nicht frei
// Zusätzliche Filter: 'edge' (begehbar, neben Mauer), 'wallEdge' (Mauer, neben begehbar), 'open' (begehbar, >= 3 von Mauer),
// 'shore' (begehbar, neben Wasser), 'room' (in einem Raum), 'corr' (Gang), 'any' (alles außer Lava/Wasser)

const BIOME_DRESS = {};
// Ambient-Effekte je Name (BIOMES[id].ambient): AMBIENT_FX[name] = (run, player, dt) => { FX.add(...) } – ersetzt die eingebauten
const AMBIENT_FX = {};
function regDress(id, fn) { BIOME_DRESS[id] = fn; }
const DRESS_REGION = 24;

class Dresser {
  constructor(run, o = {}) {
    this.run = run; this.world = run.world; this.L = run.L || null;
    const W = this.W = this.world.W, D = this.D = this.world.D;
    this.rng = RNG(((run.spec && run.spec.seed) || 7) * 97 + 13 + (o.seed || 0));
    const qs = G.settings ? G.settings.quality : 2;
    this.q = o.q ?? (qs === 0 ? 0.35 : qs === 1 ? 0.65 : 1);
    this.regions = new Map();
    this.occ = new Uint8Array(W * D);
    this.count = 0; this.blades = 0;
    // Spaltendaten
    const N = W * D;
    this.top = new Int16Array(N); this.kinds = new Uint8Array(N); // 0 walk, 1 lava, 2 water, 3 wall, 4 blocked
    const L = this.L;
    for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
      const k = z * W + x;
      let top, kind;
      if (L && L.floor) {
        const f = L.floor[k];
        top = f >= 0 ? f : L.hmap[k];
        if (f < 0) kind = 3; else if (L.walk[k] === 1) kind = 0; else if (L.walk[k] === 2) kind = 1; else kind = 4;
      } else {
        top = this.world.columnTop(x, z); kind = 0;
      }
      if (top > 0 && kind !== 3) {
        const b = this.world.get(x, top - 1, z);
        if (b === B.WATER) kind = 2; else if (b === B.LAVA) kind = 1;
      }
      // Wasser über dem Boden?
      if (kind === 0 && this.world.get(x, top, z) === B.WATER) kind = 2;
      this.top[k] = top; this.kinds[k] = kind;
    }
    // Abstand zur nächsten Mauer (für begehbare Felder) per BFS
    this.wallDist = new Uint8Array(N).fill(255);
    const q = [];
    for (let k = 0; k < N; k++) if (this.kinds[k] === 3) { this.wallDist[k] = 0; q.push(k); }
    for (let h = 0; h < q.length; h++) {
      const k = q[h], x = k % W, z = (k / W) | 0, d = this.wallDist[k] + 1;
      if (d > 12) continue;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, nz = z + dz; if (nx < 0 || nz < 0 || nx >= W || nz >= D) continue;
        const j = nz * W + nx; if (this.wallDist[j] > d) { this.wallDist[j] = d; q.push(j); }
      }
    }
    // Requisiten freihalten
    if (run.props) for (const p of run.props) this.block(p.x, p.z, 1.6);
    if (run.pickups) for (const p of run.pickups) this.block(p.x, p.z, 0.8);
    if (L && L.props) for (const p of L.props) if (p.x !== undefined) this.block(p.x, p.z, 1.2);
  }
  // ---- Abfragen ----
  key(x, z) { return (Math.floor(z) * this.W + Math.floor(x)); }
  inside(x, z) { return x >= 0 && z >= 0 && x < this.W && z < this.D; }
  topAt(x, z) { return this.inside(x, z) ? this.top[this.key(x, z)] : 0; }
  kindAt(x, z) { if (!this.inside(x, z)) return 'wall'; return ['walk', 'lava', 'water', 'wall', 'blocked'][this.kinds[this.key(x, z)]]; }
  // Exakte Bodenhöhe an einer Weltposition (Oberkante des höchsten festen Blocks unter y)
  groundY(x, z, fromY = 200) { const g = this.world.groundAt ? this.world.groundAt(x, z, fromY) : null; return typeof g === 'number' ? g : this.topAt(x, z); }
  near(x, z, kindCode) { for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, nz = z + dz; if (this.inside(nx, nz) && this.kinds[nz * this.W + nx] === kindCode) return true; } return false; }
  matches(x, z, on) {
    const k = z * this.W + x, kd = this.kinds[k];
    switch (on) {
      case 'walk': return kd === 0;
      case 'edge': return kd === 0 && this.wallDist[k] === 1;
      case 'open': return kd === 0 && this.wallDist[k] >= 3;
      case 'wall': return kd === 3;
      case 'wallEdge': return kd === 3 && this.near(x, z, 0);
      case 'wallDeep': return kd === 3 && !this.near(x, z, 0) && this.wallDist[k] === 0;
      case 'blocked': return kd === 4;
      case 'water': return kd === 2;
      case 'shore': return kd === 0 && this.near(x, z, 2);
      case 'lava': return kd === 1;
      case 'lavaEdge': return kd === 0 && this.near(x, z, 1);
      case 'room': return kd === 0 && this.L && this.L.region && this.L.region[k] >= 0 && this.L.region[k] < 1000 && !(this.L.isCorr && this.L.isCorr[k]);
      case 'corr': return kd === 0 && this.L && this.L.isCorr && !!this.L.isCorr[k];
      case 'any': return kd === 0 || kd === 3 || kd === 4;
      default: return typeof on === 'function' ? on(x, z, this) : false;
    }
  }
  free(x, z, r = 1) { const r2 = Math.ceil(r); for (let dz = -r2; dz <= r2; dz++) for (let dx = -r2; dx <= r2; dx++) { const nx = Math.floor(x) + dx, nz = Math.floor(z) + dz; if (!this.inside(nx, nz)) continue; if (dx * dx + dz * dz <= r * r + 0.5 && this.occ[nz * this.W + nx]) return false; } return true; }
  block(x, z, r = 1) { const r2 = Math.ceil(r); for (let dz = -r2; dz <= r2; dz++) for (let dx = -r2; dx <= r2; dx++) { const nx = Math.floor(x) + dx, nz = Math.floor(z) + dz; if (!this.inside(nx, nz)) continue; if (dx * dx + dz * dz <= r * r + 0.5) this.occ[nz * this.W + nx] = 1; } }
  // ---- Ausgabe ----
  mb(x, z) {
    const rk = Math.floor(x / DRESS_REGION) + ',' + Math.floor(z / DRESS_REGION);
    let m = this.regions.get(rk); if (!m) { m = new MB(); this.regions.set(rk, m); }
    return m;
  }
  // Ein registriertes Mesh platzieren. sc: Zahl oder [x,y,z]; o: {rx, rz, tint:[r,g,b]}
  mesh(id, x, y, z, ry = 0, sc = 1, o = {}) { bakeInto(this.mb(x, z), id, x, y, z, ry, sc, o); this.count++; }
  // Direkt mit einem Builder zeichnen (Einzelstücke): fn(mb) in Weltkoordinaten
  custom(x, z, fn) { const m = this.mb(x, z); m.save(); fn(m); m.restore(); this.count++; }
  // ---- Streuen ----
  // o: { ids: [..] | id, fn(D, x, y, z, rng) statt ids, on: Filter, density: Wahrscheinlichkeit je Feld, scale: [a,b] | Zahl,
  //      jitter: 0..0.5 Versatz im Feld, avoid: Radius frei halten (0 = egal), reserve: Radius belegen, yOff, tilt: max. Neigung,
  //      tint: [r,g,b]-Streuung (z. B. 0.12), minWall/maxWall: Abstand zur Mauer, area: (x,z)=>bool, step: Raster (1), max: Höchstzahl }
  scatter(o) {
    const r = this.rng, step = o.step || 1, dens = (o.density ?? 0.05) * (o.noQ ? 1 : this.q);
    const ids = o.ids ? (Array.isArray(o.ids) ? o.ids : [o.ids]) : null;
    let n = 0;
    for (let z = 0; z < this.D; z += step) for (let x = 0; x < this.W; x += step) {
      if (o.max && n >= o.max) return n;
      if (r() > dens) continue;
      if (!this.matches(x, z, o.on || 'walk')) continue;
      const k = z * this.W + x;
      if (o.minWall !== undefined && this.wallDist[k] < o.minWall) continue;
      if (o.maxWall !== undefined && this.wallDist[k] > o.maxWall) continue;
      if (o.area && !o.area(x, z)) continue;
      const j = o.jitter ?? 0.35;
      const px = x + 0.5 + r.range(-j, j), pz = z + 0.5 + r.range(-j, j);
      const av = o.avoid ?? 1;
      if (av > 0 && !this.free(px, pz, av)) continue;
      const py = this.top[k] + (o.yOff || 0);
      const sc = Array.isArray(o.scale) ? r.range(o.scale[0], o.scale[1]) : (o.scale || 1);
      const ry = o.ry !== undefined ? o.ry : r.range(0, TAU);
      if (o.fn) o.fn(this, px, py, pz, r, sc, ry);
      else {
        const id = ids[Math.floor(r() * ids.length)];
        const t = o.tint ? 1 + r.range(-o.tint, o.tint) : 0;
        const tilt = o.tilt || 0;
        this.mesh(id, px, py, pz, ry, sc, { rx: tilt ? r.range(-tilt, tilt) : 0, rz: tilt ? r.range(-tilt, tilt) : 0, tint: t ? [t, t * (1 + r.range(-0.04, 0.04)), t] : null });
      }
      if (o.reserve) this.block(px, pz, o.reserve);
      n++;
    }
    return n;
  }
  // Gras: schnelle Halme direkt in die Batches. o: { density: Halme je Feld, colors, h: [min,max], w, on, minWall, area, tip }
  grass(o = {}) {
    const r = this.rng, dens = (o.density ?? 5) * this.q, cols = (o.colors || ['#5c9a3c', '#6fae46', '#4f8a34']).map(hexRGB);
    const h0 = (o.h || [0.25, 0.5])[0], h1 = (o.h || [0.25, 0.5])[1], w = o.w || 0.07, on = o.on || 'walk';
    const tip = o.tip ? hexRGB(o.tip) : null;
    for (let z = 0; z < this.D; z++) for (let x = 0; x < this.W; x++) {
      if (!this.matches(x, z, on)) continue;
      const k = z * this.W + x;
      if (o.minWall !== undefined && this.wallDist[k] < o.minWall) continue;
      if (o.area && !o.area(x, z)) continue;
      if (this.occ[k] && !o.overProps) continue;
      // Büschelweise: Rauschen steuert die Dichte (Lichtungen und dichte Flecken)
      const nz = valueNoise2(x * 0.18, z * 0.18, 3);
      const cnt = Math.floor(dens * (0.25 + nz * 1.5) + r());
      if (cnt <= 0) continue;
      const m = this.mb(x, z), y = this.top[k];
      for (let i = 0; i < cnt; i++) {
        const px = x + r(), pz = z + r(), h = r.range(h0, h1) * (0.7 + nz * 0.6), a = r() * TAU;
        const c = cols[Math.floor(r() * cols.length)], f = 0.85 + r() * 0.3;
        const c0 = [c[0] * f * 0.7, c[1] * f * 0.7, c[2] * f * 0.7], c1 = tip ? tip : [c[0] * f * 1.15, c[1] * f * 1.15, c[2] * f * 1.1];
        const ca = Math.cos(a), sa = Math.sin(a), lean = r.range(-0.12, 0.12);
        const bx0 = px - ca * w / 2, bz0 = pz + sa * w / 2, bx1 = px + ca * w / 2, bz1 = pz - sa * w / 2;
        const tx = px + sa * lean, tz = pz + ca * lean;
        const ny = 0.6;
        m.P.push(bx0, y, bz0, bx1, y, bz1, tx, y + h, tz);
        m.N.push(sa * 0.8, ny, ca * 0.8, sa * 0.8, ny, ca * 0.8, sa * 0.6, 0.8, ca * 0.6);
        m.U.push(0, 0, 1, 0, 0.5, 1);
        m.C.push(c0[0], c0[1], c0[2], 0, c0[0], c0[1], c0[2], 0, c1[0], c1[1], c1[2], o.em || 0);
        m.X.push(-1, 0, 0.75, -1, 0, 0.75, -1, 1, 1);
        this.blades++;
      }
    }
  }
  // Alle Regionen hochladen und in world.statics eintragen
  finish() {
    if (!G.R) return;
    const st = this.world.statics || (this.world.statics = []);
    for (const m of this.regions.values()) { const g = G.R.createStatic(m); if (g) st.push(g); }
    this.regions.clear();
  }
}

// Standard-Ausstattung, falls ein Biom (noch) keine eigene registriert
regMesh('dress_kiesel', (m) => { m.color('#8c877c').mat('stone'); m.rock(0.16, { seed: 3 }); m.save().t(0.18, 0, 0.08); m.rock(0.1, { seed: 5 }); m.restore(); });
regMesh('dress_fels', (m) => { m.color('#7d7a72').mat('stone'); m.rock(0.7, { seed: 11 }); m.save().t(0.5, 0, 0.3); m.rock(0.35, { seed: 12 }); m.restore(); });
regMesh('dress_busch', (m) => { m.color('#3f7a2e').mat('leaf'); m.save().t(0, 0.35, 0); m.foliage(0.55, 14, { seed: 4, size: 0.5 }); m.restore(); m.color('#4c8a36'); m.sphere(0.38, { seg: 7, rings: 5, noise: 0.35, seed: 9, sy: 0.8 }); });
regDress('default', (D) => {
  const bio = D.run.bio || {}, gr = bio.grass;
  if (gr !== false) D.grass({ density: 3, colors: gr && gr.colors ? gr.colors : undefined });
  D.scatter({ ids: ['dress_kiesel'], on: 'walk', density: 0.03, scale: [0.6, 1.4], avoid: 0 });
  D.scatter({ ids: ['dress_fels'], on: 'wallEdge', density: 0.06, scale: [0.6, 1.5], avoid: 1, reserve: 1 });
  D.scatter({ ids: ['dress_busch'], on: 'edge', density: 0.05, scale: [0.7, 1.2], avoid: 1, reserve: 1 });
});

function dressLevel(run) {
  if (!G.R || !run.world) return null;
  const id = (run.bio && run.bio.id) || (run.spec && run.spec.biome);
  const fn = BIOME_DRESS[id] || BIOME_DRESS.default;
  const D = new Dresser(run);
  try { fn(D); } catch (e) { console.error('Deko ' + id + ': ' + (e && e.message)); }
  D.finish();
  return D;
}
