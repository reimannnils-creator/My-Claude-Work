// Partikel: leuchtende/rauchige Sprites und kleine Würfel-Splitter, Boden-Effekte.
// Formen (shape): 0 Splitter, 1 weicher Punkt mit Kern, 2 Ring, 3 Funkenstern, 4 Wolke/Rauch (unregelmäßig, Licht von oben), 5 Blatt/Raute.

class Particles {
  constructor() { this.list = []; this.cubes = []; this.max = 3000; }
  clear() { this.list.length = 0; this.cubes.length = 0; }
  // o: {x,y,z, vx,vy,vz, life, size, size2, col:[r,g,b], col2, a, add, shape, grav, drag, spin, rise}
  add(o) {
    if (this.list.length >= this.max) this.list.shift();
    const p = Object.assign({ vx: 0, vy: 0, vz: 0, life: 1, size: 0.2, size2: null, col: [1, 1, 1], col2: null, a: 1, add: true, shape: 1, grav: 0, drag: 0, rot: 0, spin: 0, t: 0 }, o);
    if (p.size2 == null) p.size2 = p.size * 0.2;
    this.list.push(p);
    return p;
  }
  cube(o) {
    if (this.cubes.length > 400) this.cubes.shift();
    this.cubes.push(Object.assign({ vx: 0, vy: 0, vz: 0, life: 1.2, s: 0.15, col: [0.5, 0.5, 0.5], em: 0, grav: 18, t: 0, rx: 0, ry: 0, sx: rnd.range(-8, 8), sy: rnd.range(-8, 8) }, o));
  }
  burst(x, y, z, n, o = {}) {
    for (let i = 0; i < n; i++) {
      const a = rnd() * TAU, e = (o.up ?? 0.5) + rnd() * (o.upVar ?? 0.5), sp = (o.speed ?? 4) * (0.4 + rnd() * 0.8);
      this.add({
        x: x + rnd.range(-1, 1) * (o.spread || 0), y: y + rnd.range(-1, 1) * (o.spreadY || 0), z: z + rnd.range(-1, 1) * (o.spread || 0),
        vx: Math.cos(a) * sp * (1 - e * 0.5), vy: e * sp * (o.vyMul ?? 1), vz: Math.sin(a) * sp * (1 - e * 0.5),
        life: (o.life || 0.6) * (0.6 + rnd() * 0.8), size: (o.size || 0.2) * (0.7 + rnd() * 0.6), size2: o.size2, col: o.col || [1, 0.8, 0.4], col2: o.col2,
        a: o.a ?? 1, add: o.add ?? true, shape: o.shape ?? 1, grav: o.grav ?? 6, drag: o.drag ?? 1.5, spin: rnd.range(-4, 4),
      });
    }
  }
  debris(x, y, z, n, col, o = {}) {
    for (let i = 0; i < n; i++) {
      const a = rnd() * TAU, sp = (o.speed || 4) * (0.5 + rnd());
      this.cube({ x: x + rnd.range(-0.3, 0.3), y: y + rnd.range(0, 0.6), z: z + rnd.range(-0.3, 0.3), vx: Math.cos(a) * sp, vy: rnd.range(2, 6) * (o.up || 1), vz: Math.sin(a) * sp, s: (o.s || 0.14) * (0.6 + rnd() * 0.8), col: Array.isArray(col[0]) ? rnd.pick(col) : col, em: o.em || 0, life: o.life || 1.2 });
    }
  }
  ring(x, y, z, r, n, o = {}) {
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU;
      this.add({ x: x + Math.cos(a) * r, y, z: z + Math.sin(a) * r, vx: Math.cos(a) * (o.out || 3), vy: o.vy ?? 0.5, vz: Math.sin(a) * (o.out || 3), life: o.life || 0.5, size: o.size || 0.25, col: o.col || [1, 1, 1], col2: o.col2, grav: o.grav ?? 0, drag: o.drag ?? 2, add: o.add ?? true, shape: o.shape ?? 1 });
    }
  }
  update(dt, world) {
    const L = this.list;
    let j = 0;
    for (let i = 0; i < L.length; i++) {
      const p = L[i];
      p.t += dt;
      if (p.t >= p.life) continue;
      p.vy -= p.grav * dt;
      const d = Math.max(0, 1 - p.drag * dt);
      p.vx *= d; p.vy *= d; p.vz *= d;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.rot += p.spin * dt;
      L[j++] = p;
    }
    L.length = j;
    const C = this.cubes;
    j = 0;
    for (let i = 0; i < C.length; i++) {
      const c = C[i];
      c.t += dt; if (c.t >= c.life) continue;
      c.vy -= c.grav * dt;
      c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
      c.rx += c.sx * dt; c.ry += c.sy * dt;
      if (world) {
        const g = world.groundAt(c.x, c.z, c.y + 0.5);
        if (c.y - c.s / 2 < g && c.vy < 0) { c.y = g + c.s / 2; c.vy *= -0.35; c.vx *= 0.6; c.vz *= 0.6; c.sx *= 0.5; c.sy *= 0.5; }
      }
      C[j++] = c;
    }
    C.length = j;
  }
  draw(R) {
    for (const p of this.list) {
      const k = p.t / p.life;
      const c = p.col2 ? mixRGB(p.col, p.col2, k) : p.col;
      const a = p.a * (k < 0.1 ? k / 0.1 : 1 - Math.max(0, (k - 0.5) / 0.5));
      const s = lerp(p.size, p.size2, k);
      R.pushParticle(p.x, p.y, p.z, s, c[0], c[1], c[2], a, p.add, p.shape, p.rot);
    }
    for (const c of this.cubes) {
      const k = c.t / c.life, s = c.s * (k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1);
      R.pushCube(c.x, c.y, c.z, s, s, s, c.col[0], c.col[1], c.col[2], c.em, c.ry, 1, c.rx);
    }
  }
}
const FX = new Particles();

// Effekt-Bausteine
const FXK = {
  hit(x, y, z, col = [1, 0.9, 0.6], big = false) {
    FX.burst(x, y, z, big ? 18 : 9, { speed: big ? 7 : 5, life: 0.35, size: big ? 0.28 : 0.18, col, col2: [1, 0.3, 0.1], grav: 4, drag: 4, shape: 3 });
    FX.add({ x, y, z, life: 0.15, size: big ? 1.4 : 0.8, size2: 0.1, col: [1, 1, 0.9], a: 0.9, shape: 1 });
  },
  blood(x, y, z, col) { FX.debris(x, y, z, 5, col, { speed: 3, s: 0.1, life: 0.8 }); },
  smoke(x, y, z, n = 8, col = [0.5, 0.5, 0.55], size = 0.5) {
    FX.burst(x, y, z, n, { speed: 1.2, life: 1.0, size, size2: size * 2.2, col, add: false, a: 0.6, grav: -1, drag: 1, shape: 4, up: 0.8 });
  },
  dust(x, y, z, n = 6) { FX.burst(x, y, z, n, { speed: 1.6, life: 0.6, size: 0.25, size2: 0.6, col: [0.75, 0.7, 0.6], add: false, a: 0.5, grav: -0.5, drag: 3, up: 0.2, shape: 4 }); },
  sparkle(x, y, z, col = [1, 0.85, 0.3], n = 6) { FX.burst(x, y, z, n, { speed: 1.5, life: 0.9, size: 0.16, col, col2: [1, 1, 1], grav: -1, drag: 1.5, shape: 3, up: 0.9 }); },
  explosion(x, y, z, r = 3, col = [1, 0.6, 0.2]) {
    FX.burst(x, y, z, 40, { speed: r * 3, life: 0.6, size: 0.45, size2: 0.05, col: [1, 0.95, 0.6], col2: col, grav: 2, drag: 3, shape: 1, up: 0.3 });
    FX.burst(x, y, z, 16, { speed: r * 1.2, life: 1.4, size: 0.8, size2: 2.2, col: [0.35, 0.32, 0.32], add: false, a: 0.6, grav: -1.5, drag: 1.5, up: 0.6, shape: 4 });
    FX.add({ x, y: y + 0.5, z, life: 0.25, size: r * 1.6, size2: r * 0.4, col: [1, 0.9, 0.6], a: 1 });
    FX.ring(x, y + 0.2, z, 0.5, 24, { out: r * 4, life: 0.4, size: 0.3, col: [1, 0.7, 0.3] });
  },
  magic(x, y, z, col = [0.6, 0.4, 1], n = 12) { FX.burst(x, y, z, n, { speed: 2.5, life: 0.8, size: 0.2, size2: 0.02, col, col2: [1, 1, 1], grav: -2, drag: 2, shape: 3, up: 0.7 }); },
  spawn(x, y, z, col = [0.7, 0.3, 1]) {
    FX.ring(x, y + 0.1, z, 0.9, 20, { out: -1, vy: 3, life: 0.9, size: 0.2, col, col2: [1, 1, 1], drag: 0.5 });
    FX.burst(x, y + 0.5, z, 14, { speed: 1.2, life: 1.2, size: 0.35, size2: 0.05, col, grav: -3, drag: 1, up: 1 });
  },
  levelUp(x, y, z) {
    for (let i = 0; i < 3; i++) FX.ring(x, y + 0.2 + i * 0.6, z, 1.0, 24, { out: 0.5, vy: 3, life: 1.2, size: 0.18, col: [1, 0.9, 0.3], col2: [1, 1, 1], drag: 0.6 });
    FX.burst(x, y + 1, z, 30, { speed: 3, life: 1.5, size: 0.17, col: [1, 0.85, 0.3], col2: [1, 1, 1], grav: -1, drag: 1, shape: 3, up: 0.9 });
  },
  essence(x, y, z) { FX.add({ x, y, z, life: 0.4, size: 0.3, size2: 0.05, col: [0.5, 1, 0.9], a: 1 }); },
  // Neue Bausteine: Glut, fallende Blätter/Blütenblätter, Spritzer, Glühwürmchen, Staubkorn im Lichtstrahl
  embers(x, y, z, n = 4, spread = 0.5) { for (let i = 0; i < n; i++) FX.add({ x: x + rnd.range(-spread, spread), y, z: z + rnd.range(-spread, spread), vx: rnd.range(-0.4, 0.4), vy: rnd.range(0.8, 2.2), vz: rnd.range(-0.4, 0.4), life: rnd.range(0.9, 1.8), size: rnd.range(0.07, 0.13), size2: 0.01, col: [1, 0.75, 0.3], col2: [1, 0.25, 0.05], a: 1, shape: 3, grav: -0.4, drag: 0.3, spin: rnd.range(-3, 3) }); },
  leaves(x, y, z, col = [0.45, 0.75, 0.3], n = 3, spread = 1) { for (let i = 0; i < n; i++) FX.add({ x: x + rnd.range(-spread, spread), y: y + rnd.range(-0.3, 0.3), z: z + rnd.range(-spread, spread), vx: rnd.range(-0.5, 0.5), vy: rnd.range(-0.5, -0.2), vz: rnd.range(-0.5, 0.5), life: rnd.range(2.2, 3.6), size: rnd.range(0.09, 0.15), size2: 0.08, col: mixRGB(col, [1, 1, 0.6], rnd() * 0.35), a: 0.95, add: false, shape: 5, grav: 0.2, drag: 1.1, spin: rnd.range(-2.5, 2.5) }); },
  splash(x, y, z, n = 10, col = [0.75, 0.9, 1]) { FX.burst(x, y, z, n, { speed: 3.4, life: 0.5, size: 0.12, size2: 0.05, col, grav: 12, drag: 0.8, shape: 1, up: 1, a: 0.9 }); FX.ring(x, y + 0.03, z, 0.15, 14, { out: 1.8, vy: 0.1, life: 0.5, size: 0.1, col, drag: 2.4, shape: 1 }); },
  firefly(x, y, z, col = [0.9, 1, 0.45]) { FX.add({ x, y, z, vx: rnd.range(-0.3, 0.3), vy: rnd.range(-0.1, 0.25), vz: rnd.range(-0.3, 0.3), life: rnd.range(2.5, 4.5), size: 0.13, size2: 0.11, col, a: 0.9, shape: 1, drag: 0.5, spin: 0 }); },
  mote(x, y, z, col = [1, 0.95, 0.75]) { FX.add({ x, y, z, vx: rnd.range(-0.1, 0.1), vy: rnd.range(-0.05, 0.12), vz: rnd.range(-0.1, 0.1), life: rnd.range(3, 5), size: 0.05, size2: 0.05, col, a: 0.55, shape: 1, drag: 0.4 }); },
  lightning(x0, y0, z0, x1, y1, z1, col = [0.7, 0.85, 1]) {
    const n = 14;
    let px = x0, py = y0, pz = z0;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const nx = lerp(x0, x1, t) + (i < n ? rnd.range(-0.4, 0.4) : 0), ny = lerp(y0, y1, t) + (i < n ? rnd.range(-0.4, 0.4) : 0), nz = lerp(z0, z1, t) + (i < n ? rnd.range(-0.4, 0.4) : 0);
      for (let k = 0; k < 3; k++) { const u = k / 3; FX.add({ x: lerp(px, nx, u), y: lerp(py, ny, u), z: lerp(pz, nz, u), life: 0.18, size: 0.22, size2: 0.05, col, a: 1, shape: 1 }); }
      px = nx; py = ny; pz = nz;
    }
  },
};
