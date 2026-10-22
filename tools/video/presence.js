/* The model's "presence": a cloud of square points that can take shapes (cursor block, sphere, torus, cube, pixel grid, ...)
 * and morph between them. Abstract, monochrome, no face. Reacts to the voice and the beat.
 *
 * V.Presence.draw(ctx, o)
 *   x, y        centre; r radius in px (default 220); t time in seconds
 *   shape       'sphere' (default) | 'torus' | 'cube' | 'helix' | 'plane' | 'block' | 'pixels' | 'scatter' | 'ring'
 *   to, k       morph: draws `shape` -> `to` with progress k (0..1), each point staggered (stagger 0..1)
 *   energy      0..1 surface agitation (use f.a.rms or f.energy)   speak 0..1 voice ripples (use f.a.vox)
 *   kick        0..1 radial punch (use f.kick)                     spec  Float32Array(24) -> per-band spikes (use f.spec)
 *   spin        yaw speed multiplier (default 1); yaw, pitch optional absolute angles (radians, added)
 *   dot         point size multiplier (default 1);   alpha  overall opacity;  color default paper; accent colour for `accentFrac` of the points
 *   halo        0..1 thin concentric outline rings pulsing with the beat
 *   glow        0..1 soft core light
 *   count       fraction of points drawn 0..1 (default 1)
 */
(function () {
  const V = window.V;
  const N = 1500;
  const rnd = (i, k) => V.hash(i * 31 + k * 977 + 5);
  const LAY = {};
  const mk = () => new Float32Array(N * 3);
  const PHI = Math.PI * (3 - Math.sqrt(5));

  LAY.sphere = mk(); LAY.torus = mk(); LAY.cube = mk(); LAY.helix = mk(); LAY.plane = mk(); LAY.block = mk(); LAY.pixels = mk(); LAY.scatter = mk(); LAY.ring = mk();
  for (let i = 0; i < N; i++) {
    // sphere (fibonacci)
    const y = 1 - (2 * (i + 0.5)) / N, rr = Math.sqrt(1 - y * y), th = PHI * i;
    LAY.sphere.set([Math.cos(th) * rr, y, Math.sin(th) * rr], i * 3);
    // torus
    const u = (i / N) * Math.PI * 2 * 38, v = (i / N) * Math.PI * 2;
    const R = 0.72, rt = 0.3; LAY.torus.set([(R + rt * Math.cos(u)) * Math.cos(v), rt * Math.sin(u) * 1.1, (R + rt * Math.cos(u)) * Math.sin(v)], i * 3);
    // cube surface
    const f = Math.floor(rnd(i, 1) * 6), a = rnd(i, 2) * 2 - 1, b = rnd(i, 3) * 2 - 1, s = 0.78;
    const c = [[s, a * s, b * s], [-s, a * s, b * s], [a * s, s, b * s], [a * s, -s, b * s], [a * s, b * s, s], [a * s, b * s, -s]][f];
    LAY.cube.set(c, i * 3);
    // helix (double)
    const h = i / N, ang = h * Math.PI * 2 * 5 + (i % 2) * Math.PI;
    LAY.helix.set([Math.cos(ang) * 0.5, (h * 2 - 1) * 1.1, Math.sin(ang) * 0.5], i * 3);
    // plane: flat grid in XZ
    const gx = 40, gi = i % gx, gj = Math.floor(i / gx);
    LAY.plane.set([(gi / (gx - 1)) * 2 - 1, 0.0, (gj / (N / gx - 1)) * 2 - 1], i * 3);
    // block (a text-cursor block, 0.34 wide x 0.8 tall, thin)
    LAY.block.set([(rnd(i, 4) * 2 - 1) * 0.17, (rnd(i, 5) * 2 - 1) * 0.4, (rnd(i, 6) * 2 - 1) * 0.04], i * 3);
    // pixels: regular 2D grid (50 x 30)
    const px = i % 50, py = Math.floor(i / 50);
    LAY.pixels.set([(px / 49) * 2 - 1, ((py / 29) * 2 - 1) * 0.6, 0], i * 3);
    // scatter: wide random cloud
    LAY.scatter.set([(rnd(i, 7) * 2 - 1) * 2.2, (rnd(i, 8) * 2 - 1) * 1.3, (rnd(i, 9) * 2 - 1) * 1.2], i * 3);
    // ring: a thin disc ring
    const ra = (i / N) * Math.PI * 2 * 3, rd = 0.82 + (rnd(i, 10) - 0.5) * 0.08;
    LAY.ring.set([Math.cos(ra) * rd, (rnd(i, 11) - 0.5) * 0.04, Math.sin(ra) * rd], i * 3);
  }
  const SEED = new Float32Array(N); for (let i = 0; i < N; i++) SEED[i] = rnd(i, 12);

  const P = (V.Presence = { N, layouts: LAY });
  const tmp = new Float32Array(N * 4);

  P.draw = function (ctx, o = {}) {
    const t = o.t ?? 0, cx = o.x ?? 960, cy = o.y ?? 540, R = o.r ?? 220;
    const A = LAY[o.shape || "sphere"], B = o.to ? LAY[o.to] : null, k = o.k ?? 0, stg = o.stagger ?? 0.55;
    const energy = o.energy ?? 0.3, speak = o.speak ?? 0, kick = o.kick ?? 0, spec = o.spec;
    const spin = o.spin ?? 1, yaw = (o.yaw || 0) + t * 0.22 * spin, pitch = (o.pitch ?? 0.38) + Math.sin(t * 0.17) * 0.08;
    const cyw = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const dotS = (o.dot ?? 1) * (R / 220), alpha = o.alpha ?? 1, count = Math.floor(N * (o.count ?? 1));
    const flat = o.flat ?? 0; // 1 = no rotation/perspective (for pixel grids facing the camera)
    const colAcc = o.accent || "#ff5a1f", colMain = o.color || "#ecebe6", accFrac = o.accentFrac ?? 0.04;
    ctx.save();
    // halo rings
    if (o.halo) {
      ctx.strokeStyle = V.rgba(colMain, 0.16 * o.halo * alpha); ctx.lineWidth = 1.5;
      for (let j = 0; j < 3; j++) { const rr = R * (1.35 + j * 0.28 + 0.05 * kick * (j + 1)); ctx.beginPath(); ctx.arc(cx, cy, rr, 0, V.TAU); ctx.stroke(); }
    }
    if (o.glow) V.glow(ctx, cx, cy, R * 1.5, "#ffffff", 0.16 * o.glow * alpha);
    // compute points
    for (let i = 0; i < count; i++) {
      let x = A[i * 3], y = A[i * 3 + 1], z = A[i * 3 + 2];
      if (B) { const kk = V.ease.inOut3(V.clamp((k * (1 + stg) - stg * SEED[i]))); x += (B[i * 3] - x) * kk; y += (B[i * 3 + 1] - y) * kk; z += (B[i * 3 + 2] - z) * kk; }
      // agitation: radial noise + voice ripple + band spikes
      const len = Math.hypot(x, y, z) || 1, nx = x / len, ny = y / len, nz = z / len;
      let d = energy * 0.09 * V.noise2(i * 0.173, t * 0.9, 3) + kick * 0.07;
      if (speak) d += speak * 0.16 * Math.sin(ny * 7 + t * 9 + SEED[i] * 2) * 0.6 + speak * 0.06 * V.noise2(i * 0.31, t * 14, 5);
      if (spec) { const band = Math.min(23, Math.floor(((ny + 1) / 2) * 24)); d += spec[band] * 0.22 * (0.5 + SEED[i]); }
      x += nx * d; y += ny * d; z += nz * d;
      let X = x, Y = y, Z = z;
      if (!flat) { // rotate yaw then pitch
        const x1 = x * cyw + z * syw, z1 = -x * syw + z * cyw; X = x1; Y = y * cp - z1 * sp; Z = y * sp + z1 * cp;
      }
      const s = flat ? 1 : 1 / (1 - Z * 0.22);
      tmp[i * 4] = cx + X * R * s; tmp[i * 4 + 1] = cy + Y * R * s; tmp[i * 4 + 2] = Z; tmp[i * 4 + 3] = s;
    }
    // draw back to front in 3 depth buckets (square points)
    const buckets = flat ? [[-9, 9, 0.9]] : [[-9, -0.25, 0.28], [-0.25, 0.35, 0.6], [0.35, 9, 1]];
    for (const [lo, hi, a] of buckets) {
      ctx.fillStyle = V.rgba(colMain, a * alpha);
      for (let i = 0; i < count; i++) {
        const Z = tmp[i * 4 + 2]; if (Z < lo || Z >= hi || SEED[i] < accFrac) continue;
        const sz = Math.max(1.2, (1.5 + 1.3 * SEED[i]) * dotS * tmp[i * 4 + 3] * (flat ? 1.2 : 0.7 + 0.4 * Z));
        ctx.fillRect(tmp[i * 4] - sz / 2, tmp[i * 4 + 1] - sz / 2, sz, sz);
      }
      ctx.fillStyle = V.rgba(colAcc, Math.min(1, a * 1.1) * alpha);
      for (let i = 0; i < count; i++) {
        const Z = tmp[i * 4 + 2]; if (Z < lo || Z >= hi || SEED[i] >= accFrac) continue;
        const sz = Math.max(2, 3.4 * dotS * tmp[i * 4 + 3]);
        ctx.fillRect(tmp[i * 4] - sz / 2, tmp[i * 4 + 1] - sz / 2, sz, sz);
      }
    }
    ctx.restore();
  };
})();
