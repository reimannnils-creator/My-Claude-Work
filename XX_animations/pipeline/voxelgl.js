// voxelgl.js - tiny WebGL voxel renderer for the Minecraft episodes: a real perspective world (terrain to the horizon with fog,
// trees, original mob models, no outlines), rendered at 1.5x resolution and scaled down (smooth edges, sharp blocks).
// Needs engine.js + mckit.js (IMG, canvasOf, tint) and world3d.js (model part definitions in texels).
// Units: 1 block = 1.0 world unit; entity parts are in texels (16 per block), y up, front = +z.  Camera looks along +z at yaw 0.
const VG = { S: 1024, RW: 1620, RH: 2880, atlas: new Map(), ready: false, bufs: new Map() };
VG.init = function (imgs) {
  if (VG.ready) return; VG.ready = true;
  const cv = VG.cv = document.createElement('canvas'); cv.width = VG.RW; cv.height = VG.RH;
  const gl = VG.gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: true, preserveDrawingBuffer: true });
  if (!gl) throw new Error('no webgl');
  // atlas: shelf packing of all registered images
  const list = [...new Set(imgs)], ac = canvasOf(VG.S, VG.S), ag = ac.getContext('2d'); let x = 1, y = 1, rowH = 0;
  list.sort((a, b) => b.height - a.height);
  for (const im of list) {
    if (x + im.width + 1 > VG.S) { x = 1; y += rowH + 1; rowH = 0; }
    ag.drawImage(im, x, y); VG.atlas.set(im, { x, y, w: im.width, h: im.height }); x += im.width + 1; rowH = Math.max(rowH, im.height);
  }
  const tx = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tx);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, ac);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const pr = VG.pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec3 p; attribute vec2 t; attribute vec3 c; uniform mat4 m; varying vec2 vt; varying vec3 vc; varying float vd; void main(){ vec4 q = m * vec4(p, 1.0); gl_Position = q; vt = t; vc = c; vd = q.w; }'));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, 'precision mediump float; uniform sampler2D s; uniform vec2 fog; varying vec2 vt; varying vec3 vc; varying float vd; void main(){ vec4 col = texture2D(s, vt); if (col.a < 0.5) discard; float f = clamp((vd - fog.x) / (fog.y - fog.x), 0.0, 1.0); f = f * f; gl_FragColor = vec4(col.rgb * vc * (1.0 - f), 1.0 - f); }'));
  gl.linkProgram(pr); gl.useProgram(pr);
  VG.loc = { p: gl.getAttribLocation(pr, 'p'), t: gl.getAttribLocation(pr, 't'), c: gl.getAttribLocation(pr, 'c'), m: gl.getUniformLocation(pr, 'm'), fog: gl.getUniformLocation(pr, 'fog') };
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
};
// ---------------------------------------------------------------- mesh building
VG.Mesh = class { constructor() { this.v = []; }
  quad(a, b, c, d, rect, shade, tint = [1, 1, 1], flip = false) {
    const r = rect, S = VG.S, e = .002, u0 = (r.x + e) / S, u1 = (r.x + r.w - e) / S, v0 = (r.y + e) / S, v1 = (r.y + r.h - e) / S;
    const col = [shade * tint[0], shade * tint[1], shade * tint[2]];
    const A = [a, b, c, d], UV = flip ? [[u1, v0], [u0, v0], [u0, v1], [u1, v1]] : [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    for (const i of [0, 1, 2, 0, 2, 3]) this.v.push(A[i][0], A[i][1], A[i][2], UV[i][0], UV[i][1], col[0], col[1], col[2]);
  }
  get f32() { return new Float32Array(this.v); }
};
VG.rect = (img, r) => { const a = VG.atlas.get(img); if (!a) throw new Error('image not in atlas'); return { x: a.x + r[0], y: a.y + r[1], w: r[2], h: r[3] }; };
// ---------------------------------------------------------------- camera / rendering
VG.cam = { pos: [0, 2, 0], yaw: 0, pitch: 0, fov: 60 };
VG.matrix = function (c) {
  const f = 1 / Math.tan(c.fov * Math.PI / 360), asp = VG.RW / VG.RH, n = .1, fa = 200;
  const P = [f / asp, 0, 0, 0, 0, f, 0, 0, 0, 0, (fa + n) / (n - fa), -1, 0, 0, 2 * fa * n / (n - fa), 0];
  const cy = Math.cos(c.yaw), sy = Math.sin(c.yaw), cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
  // view = Rx(-pitch) * Ry(-yaw) * T(-pos); camera looks along +z, OpenGL looks along -z -> flip z
  const R1 = [cy, 0, sy, 0, 0, 1, 0, 0, -sy, 0, cy, 0, 0, 0, 0, 1];
  const R2 = [1, 0, 0, 0, 0, cp, sp, 0, 0, -sp, cp, 0, 0, 0, 0, 1].map((v, i) => v);
  const FZ = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1];
  const T = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -c.pos[0], -c.pos[1], -c.pos[2], 1];
  const mul = (A, B) => { const o = new Array(16).fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) o[j * 4 + i] += A[k * 4 + i] * B[j * 4 + k]; return o; };
  return mul(P, mul(FZ, mul(R2, mul(R1, T))));
};
VG.begin = function (cam, sky = [0.75, 0.88, 1.0], fog = [40, 90]) {
  const gl = VG.gl; VG.cam = cam; VG.M = VG.matrix(cam);
  gl.viewport(0, 0, VG.RW, VG.RH); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.useProgram(VG.pr); gl.uniformMatrix4fv(VG.loc.m, false, new Float32Array(VG.M)); gl.uniform2f(VG.loc.fog, fog[0], fog[1]);
};
VG.draw = function (mesh, key) {
  const gl = VG.gl, data = mesh.f32 ? mesh.f32 : mesh; if (!data.length) return;
  let b = key && VG.bufs.get(key);
  if (!b) { b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, key ? gl.STATIC_DRAW : gl.STREAM_DRAW); if (key) VG.bufs.set(key, { b, n: data.length / 8 }); b = { b, n: data.length / 8 }; }
  else gl.bindBuffer(gl.ARRAY_BUFFER, b.b);
  const st = 32; gl.enableVertexAttribArray(VG.loc.p); gl.vertexAttribPointer(VG.loc.p, 3, gl.FLOAT, false, st, 0);
  gl.enableVertexAttribArray(VG.loc.t); gl.vertexAttribPointer(VG.loc.t, 2, gl.FLOAT, false, st, 12);
  gl.enableVertexAttribArray(VG.loc.c); gl.vertexAttribPointer(VG.loc.c, 3, gl.FLOAT, false, st, 20);
  gl.drawArrays(gl.TRIANGLES, 0, b.n); if (!key) gl.deleteBuffer(b.b);
};
VG.blit = function () { ctx.save(); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(VG.cv, 0, 0, W, H); ctx.restore(); };
// world point -> screen (1080x1920)
VG.proj = function (x, y, z) {
  const m = VG.M, X = m[0] * x + m[4] * y + m[8] * z + m[12], Y = m[1] * x + m[5] * y + m[9] * z + m[13], Wc = m[3] * x + m[7] * y + m[11] * z + m[15];
  return [(X / Wc * .5 + .5) * W, (1 - (Y / Wc * .5 + .5)) * H, Wc];
};
// ---------------------------------------------------------------- terrain
VG.hash = (x, z, s = 1) => { let h = (x * 374761393 + z * 668265263 + s * 144665) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
VG.noise = (x, z, s) => { const x0 = Math.floor(x), z0 = Math.floor(z), fx = x - x0, fz = z - z0, sm = t => t * t * (3 - 2 * t); const a = VG.hash(x0, z0, s), b = VG.hash(x0 + 1, z0, s), c = VG.hash(x0, z0 + 1, s), d = VG.hash(x0 + 1, z0 + 1, s); return (a + (b - a) * sm(fx)) + ((c + (d - c) * sm(fx)) - (a + (b - a) * sm(fx))) * sm(fz); };
// theme: {top, side, bottom, tint (rgb 0-1 for top and side overlay), fill} images; returns {mesh, height(x,z)}
VG.terrain = function (opts) {
  const R = opts.radius ?? 34, clear = opts.clear ?? 6, hs = x => 0, blocks = new Map();
  const height = (x, z) => { const d = Math.hypot(x, z), amp = Math.min(1, Math.max(0, (d - clear) / 12)); return Math.round((VG.noise(x / 7, z / 7, opts.seed || 3) * 3.2 + VG.noise(x / 3, z / 3, 9) * 1.2 - 1.6) * amp); };
  for (let x = -R; x <= R; x++) for (let z = -R; z <= R; z++) { const h = height(x, z); for (let y = h - 2; y <= h; y++) blocks.set(x + ',' + y + ',' + z, y === h ? 'top' : 'dirt'); }
  for (const f of (typeof opts.extra === 'function' ? opts.extra(height) : (opts.extra || []))) blocks.set(f.x + ',' + f.y + ',' + f.z, f);   // extra blocks {x,y,z,top,side,bottom,tint}
  const m = new VG.Mesh(), T = opts.tint || [.47, .75, .35], has = (x, y, z) => blocks.has(x + ',' + y + ',' + z);
  const topR = VG.rect(opts.top, [0, 0, 16, 16]), sideR = VG.rect(opts.side, [0, 0, 16, 16]), dirtR = VG.rect(opts.dirt, [0, 0, 16, 16]);
  const face = (x, y, z, dir, b) => {
    const isTop = b === 'top', r = isTop ? (dir === 'u' ? topR : sideR) : dirtR; const t = (isTop && dir === 'u' && !b.rect) ? T : [1, 1, 1];
    const X = x, Y = y, Z = z; const q = {
      u: [[X, Y + 1, Z], [X + 1, Y + 1, Z], [X + 1, Y + 1, Z + 1], [X, Y + 1, Z + 1], 1.0],
      n: [[X + 1, Y + 1, Z], [X, Y + 1, Z], [X, Y, Z], [X + 1, Y, Z], .8],            // -z
      s: [[X, Y + 1, Z + 1], [X + 1, Y + 1, Z + 1], [X + 1, Y, Z + 1], [X, Y, Z + 1], .8],  // +z
      w: [[X, Y + 1, Z], [X, Y + 1, Z + 1], [X, Y, Z + 1], [X, Y, Z], .62],           // -x
      e: [[X + 1, Y + 1, Z + 1], [X + 1, Y + 1, Z], [X + 1, Y, Z], [X + 1, Y, Z + 1], .62],  // +x
    }[dir];
    m.quad(q[0], q[1], q[2], q[3], r, q[4], t);
  };
  const ov = opts.sideOverlay;
  for (const [k, b] of blocks) {
    const [x, y, z] = k.split(',').map(Number);
    if (typeof b === 'object') { const rt = VG.rect(b.top, [0, 0, 16, 16]), rs = VG.rect(b.side, [0, 0, 16, 16]), tt = b.tint || [1, 1, 1];
      const Q = (dir, r, sh, tint) => { const X = x, Y = y, Z = z, q = { u: [[X, Y + 1, Z], [X + 1, Y + 1, Z], [X + 1, Y + 1, Z + 1], [X, Y + 1, Z + 1]], n: [[X + 1, Y + 1, Z], [X, Y + 1, Z], [X, Y, Z], [X + 1, Y, Z]], s: [[X, Y + 1, Z + 1], [X + 1, Y + 1, Z + 1], [X + 1, Y, Z + 1], [X, Y, Z + 1]], w: [[X, Y + 1, Z], [X, Y + 1, Z + 1], [X, Y, Z + 1], [X, Y, Z]], e: [[X + 1, Y + 1, Z + 1], [X + 1, Y + 1, Z], [X + 1, Y, Z], [X + 1, Y, Z + 1]] }[dir]; m.quad(q[0], q[1], q[2], q[3], r, sh, tint); };
      if (!has(x, y + 1, z)) Q('u', rt, 1.0, tt); if (!has(x, y, z - 1)) Q('n', rs, .8, tt); if (!has(x, y, z + 1)) Q('s', rs, .8, tt); if (!has(x - 1, y, z)) Q('w', rs, .62, tt); if (!has(x + 1, y, z)) Q('e', rs, .62, tt);
      continue; }
    const top = b === 'top';
    if (!has(x, y + 1, z)) face(x, y, z, 'u', b);
    for (const [dx, dz, dir] of [[0, -1, 'n'], [0, 1, 's'], [-1, 0, 'w'], [1, 0, 'e']]) if (!has(x + dx, y, z + dz)) face(x, y, z, dir, b);
  }
  return { mesh: m, height };
};
// ---------------------------------------------------------------- entity parts (W3 style, texels) -> mesh
VG.parts = function (parts, o = {}) {
  const m = new VG.Mesh(), k = (o.scale ?? 1) / 16, KX = o.sx ?? 1, KY = o.sy ?? 1, ex = o.x ?? 0, ey = o.y ?? 0, ez = o.z ?? 0, cy = Math.cos(o.yaw ?? 0), sy = Math.sin(o.yaw ?? 0), light = o.light ?? 1;
  const place = (p, part) => {
    let [x, y, z] = p;
    if (part.swingX) { const { cy: c0, cz, a } = part.swingX, c = Math.cos(a), s = Math.sin(a), yy = y - c0, zz = z - cz; y = c0 + yy * c - zz * s; z = cz + yy * s + zz * c; }
    if (part.swingZ) { const { cx, cy: c0, a } = part.swingZ, c = Math.cos(a), s = Math.sin(a), xx = x - cx, yy = y - c0; x = cx + xx * c - yy * s; y = c0 + xx * s + yy * c; }
    const X = x * k * KX, Z = z * k * KX; return [ex + X * cy + Z * sy, ey + y * k * KY, ez - X * sy + Z * cy];
  };
  for (const part of parts) {
    const { w, h, d } = part, u = part.u || 0, v = part.v || 0, g = part.inflate || 0, x0 = part.x0 - g, y0 = part.y0 - g, z0 = part.z0 - g, gw = w + 2 * g, gh = h + 2 * g, gd = d + 2 * g;
    const F = [
      ['front', [x0, y0 + gh, z0 + gd], [gw, 0, 0], [0, -gh, 0], [u + d, v + d, w, h], .86], ['back', [x0 + gw, y0 + gh, z0], [-gw, 0, 0], [0, -gh, 0], [u + 2 * d + w, v + d, w, h], .7],
      ['right', [x0, y0 + gh, z0], [0, 0, gd], [0, -gh, 0], [u, v + d, d, h], .78], ['left', [x0 + gw, y0 + gh, z0 + gd], [0, 0, -gd], [0, -gh, 0], [u + d + w, v + d, d, h], .78],
      ['top', [x0, y0 + gh, z0], [gw, 0, 0], [0, 0, gd], [u + d, v, w, d], 1.0], ['bottom', [x0, y0, z0 + gd], [gw, 0, 0], [0, 0, -gd], [u + d + w, v, w, d], .55]];
    for (const [name, O, U, V, r, sh] of F) {
      let img = part.img, rr = part.region || r; const ft = part.faceTex && part.faceTex[name]; if (ft) { img = ft.img; rr = ft.r; } else if (part.faceTex && name === 'bottom') { img = (part.faceTex.top || part.faceTex.front).img; rr = (part.faceTex.top || part.faceTex.front).r; }
      if (!img) continue;
      const A = place(O, part), B = place(O.map((q, i) => q + U[i]), part), C = place(O.map((q, i) => q + U[i] + V[i]), part), D = place(O.map((q, i) => q + V[i]), part);
      m.quad(A, B, C, D, VG.rect(img, rr), sh * light, o.tint || [1, 1, 1]);
    }
  }
  return m;
};
// all images used by the scenes (call once with IMG + extras)
VG.collect = function (extra = []) { return [...Object.values(IMG).filter(i => i && i.width), ...extra]; };

// tree as extra blocks: type 'oak' | 'spruce'; returns [{x,y,z,top,side,tint}] standing on terrain height
VG.tree = function (x, z, height, type = 'oak', h = 5) {
  const out = [], y0 = height(x, z) + 1, log = type === 'oak' ? [IMG.oak_log_top, IMG.oak_log] : [IMG.spruce_log_top, IMG.spruce_log], lf = type === 'oak' ? IMG.oak_leaves : IMG.spruce_leaves, tint = type === 'oak' ? [.37, .66, .23] : [.38, .6, .38];
  for (let i = 0; i < h; i++) out.push({ x, y: y0 + i, z, top: log[0], side: log[1] });
  const L = (dx, dy, dz) => out.push({ x: x + dx, y: y0 + dy, z: z + dz, top: lf, side: lf, tint });
  if (type === 'oak') { for (let dy = h - 3; dy <= h - 2; dy++) for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) if ((dx || dz) && Math.abs(dx) + Math.abs(dz) < 4) L(dx, dy, dz); for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { L(dx, h - 1, dz); if (Math.abs(dx) + Math.abs(dz) < 2) L(dx, h, dz); } }
  else { const rows = [[2, h - 4], [2, h - 3], [1, h - 2], [1, h - 1], [0, h]]; for (const [r, dy] of rows) for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) if ((dx || dz || dy === h) && Math.abs(dx) + Math.abs(dz) <= r + (r === 2 ? 1 : 0)) L(dx, dy, dz); }
  return out;
};

// 2D cutout of a model (transparent background), drawn at screen (cx, baseY = feet) with height hpx; flip mirrors horizontally
VG.sprite = function (parts, o = {}) {
  const D = 14, fov = 16, vis = 2 * D * Math.tan(fov * Math.PI / 360), hb = o.hBlocks ?? 2.0, px = o.ppb ?? ((o.h ?? 600) / hb);   // px per block
  VG.begin({ pos: [0, hb / 2 + (o.dy ?? 0), -D], yaw: 0, pitch: 0, fov }, undefined, [1000, 2000]);
  VG.draw(VG.parts(parts, { x: 0, y: 0, z: 0, yaw: o.yaw ?? Math.PI, scale: o.scale ?? 1, sx: o.sx, sy: o.sy, tint: o.tint, light: o.light }));
  const S = VG.RH / vis, k = px / S;                     // gl pixels per block = S ; screen scale k
  ctx.save(); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.globalAlpha *= o.alpha ?? 1;
  ctx.translate(o.x, o.y); if (o.flip) ctx.scale(-1, 1); if (o.rot) ctx.rotate(o.rot);
  const w = VG.RW * k, h = VG.RH * k; ctx.drawImage(VG.cv, 0, 0, VG.RW, VG.RH, -w / 2, -h / 2 - (hb / 2) * px, w, h); ctx.restore();
};
