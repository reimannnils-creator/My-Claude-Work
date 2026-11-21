// world3d.js - the Minecraft world in real 3D (three.js r149, WebGL) under the 2D stage overlays (stagekit.js draws stickmen, particles, HUD on top).
// Load after vendor/three.min.js, engine.js, mckit.js and BEFORE stagekit.js. Every frame is still a pure function of t: W3.render(t, P) is called by stagekit.
//
// World: block (x, y, z) covers x..x+1, y..y+1 and depth -(z+1)..-z  (z = 0 is the action layer, z > 0 lies behind it, z < 0 in front).
// The camera looks straight along -z; the action plane (z = -0.5) is mapped exactly like the old 2D camera (B px per block), so 2D overlays line up.
// Look: Minecraft-like face shading + ambient occlusion baked into vertex colours, distance fog, background terrain layers, entities as textured box models.
const W3 = (window.THREE && window.TIMELINE && TL.events.world3d) ? { render(t, P) { return (this._i || (this._i = build3d())).render(t, P); }, project(x, y, z) { return this._i ? this._i.project(x, y, z) : null; } } : null;
function build3d() {
  const S = TL.events, DEF = S.defs, PORT = H > W, VFOV = 38, PLANE = -0.5;
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const R = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  R.setPixelRatio(1); R.setSize(W, H, false); R.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(VFOV, W / H, 0.05, 600);
  scene.add(new THREE.AmbientLight(0xffffff, 0.62));
  const sun = new THREE.DirectionalLight(0xffffff, 0.55); sun.position.set(-0.4, 1, 0.7); scene.add(sun);
  const ev = (S.events || []).slice().sort((a, b) => a.t - b.t), byType = {};
  for (const e of ev) (byType[e.type] || (byType[e.type] = [])).push(e);
  const of = k => byType[k] || [];
  const last = (list, t) => { let r = null; for (const e of list) { if (e.t <= t) r = e; else break; } return r; };
  const NEAREST = tx => { tx.magFilter = THREE.NearestFilter; tx.minFilter = THREE.NearestFilter; tx.generateMipmaps = false; return tx; };
  const texCache = {};
  const texOf = (key, tint) => { const k = key + (tint || ''); if (texCache[k]) return texCache[k]; const im = IMG[key]; let src = im; if (tint) { src = canvasOf(im.width, im.height); const g = src.getContext('2d'); g.drawImage(im, 0, 0); g.globalCompositeOperation = 'multiply'; g.fillStyle = tint; g.fillRect(0, 0, im.width, im.height); g.globalCompositeOperation = 'destination-in'; g.drawImage(im, 0, 0); } return (texCache[k] = NEAREST(new THREE.CanvasTexture(src))); };

  // ------------------------------------------------------------------ block face textures -> one atlas
  const faceKeys = {}, tiles = [];
  const tileOf = (key, tint, frame = 0) => { const k = key + '|' + (tint || '') + '|' + frame; if (faceKeys[k] === undefined) { faceKeys[k] = tiles.length; tiles.push({ key, tint, frame }); } return faceKeys[k]; };
  const faces = id => {                                                      // tile per face: [side, top, bottom]
    const d = DEF.blocks[id]; if (!d) throw new Error('unknown block ' + id);
    const side = d.overlay ? tileOf(d.side + '+' + d.overlay, d.tint) : tileOf(d.side, d.anim ? null : d.tint);
    const top = tileOf(d.top || d.side, d.top ? d.topTint : d.tint), bot = tileOf(d.bottom || d.top || d.side, d.bottom ? null : (d.top ? d.topTint : d.tint));
    return [side, top, bot];
  };
  const blockFaces = {}; for (const id in DEF.blocks) blockFaces[id] = faces(id);
  const TS = 18, COLS = 32, rows = Math.ceil(tiles.length / COLS), atlas = canvasOf(COLS * TS, Math.max(1, rows) * TS), ag = atlas.getContext('2d');
  ag.imageSmoothingEnabled = false;
  tiles.forEach((tl, i) => {
    const c = canvasOf(16, 16), g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    const [k1, k2] = tl.key.split('+'), im = IMG[k1], w = im.width;
    g.drawImage(im, 0, 0, w, w, 0, 0, 16, 16);
    if (k2) { const o = IMG[k2], t2 = canvasOf(16, 16), g2 = t2.getContext('2d'); g2.drawImage(o, 0, 0, o.width, o.width, 0, 0, 16, 16); g2.globalCompositeOperation = 'multiply'; g2.fillStyle = tl.tint; g2.fillRect(0, 0, 16, 16); g2.globalCompositeOperation = 'destination-in'; g2.drawImage(o, 0, 0, o.width, o.width, 0, 0, 16, 16); g.drawImage(t2, 0, 0); }
    else if (tl.tint) { g.globalCompositeOperation = 'multiply'; g.fillStyle = tl.tint; g.fillRect(0, 0, 16, 16); g.globalCompositeOperation = 'destination-in'; g.drawImage(im, 0, 0, w, w, 0, 0, 16, 16); }
    const x = (i % COLS) * TS + 1, y = Math.floor(i / COLS) * TS + 1;
    ag.drawImage(c, 0, 0, 16, 1, x, y - 1, 16, 1); ag.drawImage(c, 0, 15, 16, 1, x, y + 16, 16, 1);     // 1 px bleed border against seams
    ag.drawImage(c, 0, 0, 1, 16, x - 1, y, 1, 16); ag.drawImage(c, 15, 0, 1, 16, x + 16, y, 1, 16);
    ag.drawImage(c, x - x, 0, 16, 16, x, y, 16, 16);
  });
  const atlasTex = NEAREST(new THREE.CanvasTexture(atlas));
  const uvOf = i => { const x = (i % COLS) * TS + 1, y = Math.floor(i / COLS) * TS + 1, A = atlas.width, Bh = atlas.height; return [x / A, 1 - (y + 16) / Bh, (x + 16) / A, 1 - y / Bh]; };
  const blockMat = new THREE.MeshBasicMaterial({ map: atlasTex, vertexColors: true, alphaTest: 0.5, side: THREE.FrontSide });

  // ------------------------------------------------------------------ cells: static (merged, with AO) and dynamic (own meshes)
  const cellRecs = new Map();                                                // key x,y,z -> [{id,t0,t1,anim,c0,...}]
  const K = (x, y, z) => x + ',' + y + ',' + z;
  for (const e of ev) {
    const z = e.z || 0, k = K(e.x, e.y, z);
    if (e.type === 'place') { if (!cellRecs.has(k)) cellRecs.set(k, []); cellRecs.get(k).push({ id: e.block, t0: e.t, anim: e.dur ?? .22, t1: Infinity, c0: null, x: e.x, y: e.y, z }); }
    else if (e.type === 'brk' || e.type === 'pop') { const l = cellRecs.get(k); if (!l) continue; const r = l[l.length - 1]; if (r.t1 === Infinity) { r.t1 = e.type === 'brk' ? e.t + e.dur : e.t; r.c0 = e.type === 'brk' ? e.t : null; } }
  }
  // procedural background terrain (the "layers" behind the action plane)
  const terrain = [];
  for (const e of of('terrain')) generate(e, terrain);
  const transparent = id => { const d = DEF.blocks[id]; return !!(d && (d.alpha || d.cutout)); };
  const statics = new Map(), dynamics = [];
  for (const [k, list] of cellRecs) for (const r of list) {
    const d = DEF.blocks[r.id];
    if (r.t0 < 0 && r.t1 === Infinity && !d.anim) statics.set(k, r.id); else dynamics.push(r);
  }
  for (const c of terrain) { const k = K(c.x, c.y, c.z); if (!statics.has(k)) statics.set(k, c.id); }
  const solidAt = (x, y, z) => { const id = statics.get(K(x, y, z)); return id !== undefined && !transparent(id); };

  // face list: [normal, 4 corners (cube coords 0/1), shade, which tile (0 side 1 top 2 bottom)]
  const FACES = [
    { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], sh: 1.0, tile: 1 },
    { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], sh: 0.5, tile: 2 },
    { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], sh: 0.86, tile: 0 },
    { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], sh: 0.86, tile: 0 },
    { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], sh: 0.68, tile: 0 },
    { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], sh: 0.68, tile: 0 },
  ];
  // world corner of a cube corner: x+cx, y+cy, depth: z layer -> world z = -(z) - 1 + cz
  function pushCube(arr, x, y, z, id, shadeMul = 1, cull = true, ao = true) {
    const fs = blockFaces[id];
    for (const F of FACES) {
      const nx = x + F.n[0], ny = y + F.n[1], nz = z - F.n[2];              // layer index grows backwards (-z)
      if (cull && solidAt(nx, ny, nz) && !transparent(id)) continue;
      const [u0, v0, u1, v1] = uvOf(fs[F.tile]), uvs = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
      const vs = F.c.map(([cx, cy, cz], i) => {
        let a = 1;
        if (ao) {                                                            // vertex AO from the three neighbours in front of the face
          const sx = cx ? 1 : -1, sy = cy ? 1 : -1, sz = cz ? -1 : 1;        // sz in layer units (layer grows backwards)
          const axes = [[sx, 0, 0], [0, sy, 0], [0, 0, sz]].filter((_, j) => F.n[j] === 0);
          const o = [nx - x, ny - y, nz - z];
          const s1 = solidAt(x + o[0] + axes[0][0], y + o[1] + axes[0][1], z + o[2] + axes[0][2]), s2 = solidAt(x + o[0] + axes[1][0], y + o[1] + axes[1][1], z + o[2] + axes[1][2]);
          const cr = solidAt(x + o[0] + axes[0][0] + axes[1][0], y + o[1] + axes[0][1] + axes[1][1], z + o[2] + axes[0][2] + axes[1][2]);
          const lvl = s1 && s2 ? 0 : 3 - (s1 + s2 + cr); a = [0.52, 0.68, 0.84, 1][lvl];
        }
        const s = F.sh * a * shadeMul;
        return { p: [x + cx, y + cy, -z - 1 + cz], uv: uvs[i], c: s };
      });
      const flip = vs[0].c + vs[2].c < vs[1].c + vs[3].c;                     // quad diagonal along the brighter pair (no AO stripes)
      const order = flip ? [1, 2, 3, 1, 3, 0] : [0, 1, 2, 0, 2, 3];
      for (const i of order) { const v = vs[i]; arr.pos.push(...v.p); arr.uv.push(...v.uv); arr.col.push(v.c, v.c, v.c); }
    }
  }
  const mkGeo = arr => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(arr.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(arr.col, 3)); return g; };
  {
    const arr = { pos: [], uv: [], col: [] };
    for (const [k, id] of statics) { const [x, y, z] = k.split(',').map(Number); pushCube(arr, x, y, z, id); }
    if (arr.pos.length) scene.add(new THREE.Mesh(mkGeo(arr), blockMat));
  }
  // dynamic blocks: one small geometry per block type (no AO), meshes are shown/hidden/scaled per frame
  const unitGeo = {}, animMats = {};
  const geoFor = id => { if (unitGeo[id]) return unitGeo[id]; const arr = { pos: [], uv: [], col: [] }; pushCube(arr, -0.5, -0.5, -0.5, id, 1, false, false); const g = mkGeo(arr); g.translate(0, 0, 0); return (unitGeo[id] = g); };
  // animated blocks (lava, water, portal) get their own material with the current strip frame
  const animMat = id => {
    if (animMats[id]) return animMats[id]; const d = DEF.blocks[id], im = IMG[d.side], c = canvasOf(16, 16), tx = NEAREST(new THREE.CanvasTexture(c));
    const m = new THREE.MeshBasicMaterial({ map: tx, transparent: !!d.alpha, opacity: d.alpha || 1, color: d.tint ? new THREE.Color(d.tint) : 0xffffff, side: THREE.DoubleSide });
    m.userData = { c, im, fps: d.fps || 8, frame: -1 }; return (animMats[id] = m);
  };
  const boxGeo1 = new THREE.BoxGeometry(1, 1, 1);
  const crackMats = []; for (let i = 0; i < 10; i++) crackMats.push(new THREE.MeshBasicMaterial({ map: texOf('block_destroy_stage_' + i), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  const flashMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, depthWrite: false });
  for (const r of dynamics) {
    const d = DEF.blocks[r.id];
    const mesh = d.anim ? new THREE.Mesh(boxGeo1, animMat(r.id)) : new THREE.Mesh(geoFor(r.id), blockMat);
    mesh.position.set(r.x + .5, r.y + .5, -r.z - .5); mesh.visible = false; scene.add(mesh); r.mesh = mesh;
    if (r.c0 !== null) { r.crack = new THREE.Mesh(boxGeo1, crackMats[0]); r.crack.scale.setScalar(1.004); r.crack.position.copy(mesh.position); r.crack.visible = false; scene.add(r.crack); }
  }
  const blinks = {}; for (const e of of('blink')) (blinks[K(e.x, e.y, e.z || 0)] || (blinks[K(e.x, e.y, e.z || 0)] = [])).push(e);
  for (const r of dynamics) if (blinks[K(r.x, r.y, r.z)]) { r.flash = new THREE.Mesh(boxGeo1, flashMat); r.flash.scale.setScalar(1.01); r.flash.position.copy(r.mesh.position); r.flash.visible = false; scene.add(r.flash); }

  // ------------------------------------------------------------------ procedural terrain generators
  function noise1(x, seed) { const s = Math.sin(x * 12.9898 + seed * 78.233) * 43758.5453; return s - Math.floor(s); }
  function smooth(x, seed, scale) { const i = Math.floor(x / scale), f = x / scale - i, a = noise1(i, seed), b = noise1(i + 1, seed), u = f * f * (3 - 2 * f); return a + (b - a) * u; }
  function tree(out, x, y, z, seed) {
    const h = 4 + Math.floor(noise1(x * 3 + z, seed) * 2);
    for (let i = 0; i < h; i++) out.push({ x, y: y + i, z, id: 'log' });
    for (let dy = h - 2; dy <= h + 1; dy++) { const r = dy >= h ? 1 : 2; for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) { if (Math.abs(dx) === r && Math.abs(dz) === r && (dy === h + 1 || noise1(dx * 7 + dz * 3 + x, seed) < .5)) continue; if (dx === 0 && dz === 0 && dy < h) continue; out.push({ x: x + dx, y: y + dy, z: z + dz, id: 'leaves' }); } }
  }
  function generate(e, out) {
    const seed = e.seed || 1;
    if (e.kind === 'hills') {                                                 // rolling overworld hills with trees behind the action plane
      for (let x = e.x0; x <= e.x1; x++) for (let z = e.z0; z <= e.z1; z++) {
        const d = z - e.z0, h = Math.round((e.y || 0) + smooth(x + 500, seed, 9) * (2 + d * (e.rise ?? .35)) + smooth(z * 1.7 + x * .3, seed + 3, 5) * 2 - 1);
        const bottom = (e.bottom ?? -6);
        for (let y = bottom; y < h; y++) out.push({ x, y, z, id: y === h - 1 ? (e.top || 'grass') : (y > h - 4 ? 'dirt' : 'stone') });
        if (d > 1 && noise1(x * 5.3 + z * 11.7, seed + 9) < (e.trees ?? .045)) tree(out, x, h, z, seed);
      }
    } else if (e.kind === 'islands') {                                        // floating sky islands far behind (bedwars)
      const n = e.n || 14;
      for (let i = 0; i < n; i++) {
        const cx = e.x0 + noise1(i * 3.1, seed) * (e.x1 - e.x0), cz = Math.round(e.z0 + noise1(i * 7.7, seed) * (e.z1 - e.z0)), cy = Math.round((e.y || 0) + (noise1(i * 5.3, seed) - .5) * (e.dy || 10)), r = 2 + Math.floor(noise1(i * 9.1, seed) * 4);
        for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) { const dist = Math.sqrt(dx * dx + dz * dz); if (dist > r + .3) continue; const depth = Math.max(1, Math.round((r - dist) * 1.4 + 1)); for (let k = 0; k < depth; k++) out.push({ x: Math.round(cx) + dx, y: cy - k, z: cz + dz, id: k === 0 ? 'grass' : (k < 2 ? 'dirt' : 'stone') }); }
        if (r >= 3 && noise1(i * 13.3, seed) < .6) tree(out, Math.round(cx), cy + 1, cz, seed + i);
      }
    } else if (e.kind === 'wall') {                                           // solid back wall (caves, stronghold, nether walls) with ore speckles
      for (let x = e.x0; x <= e.x1; x++) for (let y = e.y0; y <= e.y1; y++) for (let z = e.z0; z <= (e.z1 ?? e.z0); z++) {
        const r = noise1(x * 3.7 + y * 11.3 + z, seed); out.push({ x, y, z, id: e.ores && r < .04 ? e.ores[Math.floor(r * 100) % e.ores.length] : e.id || 'stone' });
      }
    } else if (e.kind === 'slab') {                                           // flat ground going back: top block + filler
      for (let x = e.x0; x <= e.x1; x++) for (let z = e.z0; z <= e.z1; z++) for (let y = e.y0; y <= e.y1; y++) out.push({ x, y, z, id: y === e.y1 ? (e.top || e.id) : e.id });
    } else if (e.kind === 'pillars') {                                        // obsidian pillars (End)
      for (const [px, pz, ph, pr] of e.list) for (let dx = -pr; dx <= pr; dx++) for (let dz = -pr; dz <= pr; dz++) { if (dx * dx + dz * dz > pr * pr + 1) continue; for (let y = e.y || 0; y < (e.y || 0) + ph; y++) out.push({ x: px + dx, y, z: pz + dz, id: e.id || 'obsidian' }); }
    }
  }

  // ------------------------------------------------------------------ box models (vanilla UV layout), lit with real lights
  const lambert = (key, opts = {}) => new THREE.MeshLambertMaterial(Object.assign({ map: texOf(key), alphaTest: 0.5, side: THREE.DoubleSide }, opts));
  function boxPart(p, TW, TH, mat) {                                        // p = {x0,y0,z0,w,h,d,u,v,inf}  texels, y up, front +z
    const { w, h, d, u, v } = p, inf = p.inf || 0, X0 = p.x0 - inf, Y0 = p.y0 - inf, Z0 = p.z0 - inf, X1 = p.x0 + w + inf, Y1 = p.y0 + h + inf, Z1 = p.z0 + d + inf;
    const pos = [], uv = [], nor = [];
    const quad = (a, b, c, e, r, n) => {                                     // a,b,c,e corners (bl, br, tr, tl seen from outside), r = [u,v,w,h] texture rect
      const [ru, rv, rw, rh] = r, U0 = ru / TW, U1 = (ru + rw) / TW, V0 = 1 - (rv + rh) / TH, V1 = 1 - rv / TH;
      const P = [a, b, c, a, c, e], T = [[U0, V0], [U1, V0], [U1, V1], [U0, V0], [U1, V1], [U0, V1]];
      for (let i = 0; i < 6; i++) { pos.push(...P[i]); uv.push(...T[i]); nor.push(...n); }
    };
    quad([X0, Y0, Z1], [X1, Y0, Z1], [X1, Y1, Z1], [X0, Y1, Z1], [u + d, v + d, w, h], [0, 0, 1]);          // front
    quad([X1, Y0, Z0], [X0, Y0, Z0], [X0, Y1, Z0], [X1, Y1, Z0], [u + 2 * d + w, v + d, w, h], [0, 0, -1]);  // back
    quad([X0, Y0, Z0], [X0, Y0, Z1], [X0, Y1, Z1], [X0, Y1, Z0], [u, v + d, d, h], [-1, 0, 0]);             // right side of the entity (-x)
    quad([X1, Y0, Z1], [X1, Y0, Z0], [X1, Y1, Z0], [X1, Y1, Z1], [u + d + w, v + d, d, h], [1, 0, 0]);      // left side (+x)
    quad([X0, Y1, Z1], [X1, Y1, Z1], [X1, Y1, Z0], [X0, Y1, Z0], [u + d, v, w, d], [0, 1, 0]);              // top
    quad([X0, Y0, Z0], [X1, Y0, Z0], [X1, Y0, Z1], [X0, Y0, Z1], [u + d + w, v, w, d], [0, -1, 0]);         // bottom
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    return new THREE.Mesh(g, mat);
  }
  // model = {tex, tw, th, scale, parts: [{name, pivot:[x,y,z], boxes:[...], parent?, tex?, mat?}]} -> {root, g: {name: group}}
  function buildModel(spec) {
    const root = new THREE.Group(), inner = new THREE.Group(); inner.scale.setScalar(spec.scale || 1 / 16); root.add(inner);
    const g = {}, mats = [];
    for (const p of spec.parts) {
      const grp = new THREE.Group(), pv = p.pivot || [0, 0, 0]; grp.position.set(...pv);
      const parentPv = p.parent ? (spec.parts.find(q => q.name === p.parent).pivot || [0, 0, 0]) : [0, 0, 0];
      grp.position.set(pv[0] - parentPv[0], pv[1] - parentPv[1], pv[2] - parentPv[2]);
      (p.parent ? g[p.parent] : inner).add(grp);
      const mat = p.mat || spec.mat; mats.push(mat);
      for (const b of p.boxes) { const m = boxPart(b, p.tw || spec.tw, p.th || spec.th, b.mat || mat); m.position.set(-pv[0], -pv[1], -pv[2]); grp.add(m); }
      g[p.name] = grp;
    }
    return { root, g, mats };
  }
  const hurtTint = (model, k) => { for (const m of model.allMats || []) { if (!m.emissive) continue; const b = m.userData.base || (m.userData.base = m.color.clone()); m.color.setRGB(b.r, b.g * (1 - .62 * k), b.b * (1 - .62 * k)); m.emissive.setRGB(k * .3, 0, 0); } };   // vanilla red hurt overlay
  const collectMats = model => { const s = new Set(); model.root.traverse(o => { if (o.material) s.add(o.material); }); model.allMats = [...s].map(m => { const c = m.clone(); return c; }); const map = new Map([...s].map((m, i) => [m, model.allMats[i]])); model.root.traverse(o => { if (o.material) o.material = map.get(o.material); }); };

  // player (64x64 skin, wide arms) + optional armour
  function playerSpec(a) {
    const skin = 'entity_player_wide_' + (a.skin || 'steve');
    const sm = lambert(skin), parts = [
      { name: 'body', pivot: [0, 12, 0], boxes: [{ x0: -4, y0: 12, z0: -2, w: 8, h: 12, d: 4, u: 16, v: 16 }, { x0: -4, y0: 12, z0: -2, w: 8, h: 12, d: 4, u: 16, v: 32, inf: .25 }] },
      { name: 'head', pivot: [0, 24, 0], parent: 'body', boxes: [{ x0: -4, y0: 24, z0: -4, w: 8, h: 8, d: 8, u: 0, v: 0 }, { x0: -4, y0: 24, z0: -4, w: 8, h: 8, d: 8, u: 32, v: 0, inf: .5 }] },
      { name: 'armR', pivot: [-6, 22, 0], parent: 'body', boxes: [{ x0: -8, y0: 12, z0: -2, w: 4, h: 12, d: 4, u: 40, v: 16 }, { x0: -8, y0: 12, z0: -2, w: 4, h: 12, d: 4, u: 40, v: 32, inf: .25 }] },
      { name: 'armL', pivot: [6, 22, 0], parent: 'body', boxes: [{ x0: 4, y0: 12, z0: -2, w: 4, h: 12, d: 4, u: 32, v: 48 }, { x0: 4, y0: 12, z0: -2, w: 4, h: 12, d: 4, u: 48, v: 48, inf: .25 }] },
      { name: 'legR', pivot: [-2, 12, 0], boxes: [{ x0: -4, y0: 0, z0: -2, w: 4, h: 12, d: 4, u: 0, v: 16 }, { x0: -4, y0: 0, z0: -2, w: 4, h: 12, d: 4, u: 0, v: 32, inf: .25 }] },
      { name: 'legL', pivot: [2, 12, 0], boxes: [{ x0: 0, y0: 0, z0: -2, w: 4, h: 12, d: 4, u: 16, v: 48 }, { x0: 0, y0: 0, z0: -2, w: 4, h: 12, d: 4, u: 0, v: 48, inf: .25 }] },
    ];
    const spec = { tw: 64, th: 64, mat: sm, scale: 1 / 16 * .9375, parts };
    if (a.armor) {                                                           // armour layers (64x32) - leather is dyed with armorColor
      const key = 'entity_equipment_humanoid_' + a.armor, lkey = 'entity_equipment_humanoid_leggings_' + a.armor;
      const col = a.armor === 'leather' ? new THREE.Color(a.armorColor || '#a06540') : 0xffffff;
      const am = lambert(key, { color: col }), lm = lambert(lkey, { color: col });
      const add = (name, box) => parts.find(p => p.name === name).boxes.push(box);
      add('head', { x0: -4, y0: 24, z0: -4, w: 8, h: 8, d: 8, u: 0, v: 0, inf: 1, mat: am, tw: 64, th: 32 });
      add('body', { x0: -4, y0: 12, z0: -2, w: 8, h: 12, d: 4, u: 16, v: 16, inf: 1.0, mat: am, tw: 64, th: 32 });
      add('armR', { x0: -8, y0: 12, z0: -2, w: 4, h: 12, d: 4, u: 40, v: 16, inf: 1.0, mat: am, tw: 64, th: 32 });
      add('armL', { x0: 4, y0: 12, z0: -2, w: 4, h: 12, d: 4, u: 40, v: 16, inf: 1.0, mat: am, tw: 64, th: 32 });
      add('legR', { x0: -4, y0: 0, z0: -2, w: 4, h: 12, d: 4, u: 0, v: 16, inf: .5, mat: lm, tw: 64, th: 32 });
      add('legL', { x0: 0, y0: 0, z0: -2, w: 4, h: 12, d: 4, u: 0, v: 16, inf: .5, mat: lm, tw: 64, th: 32 });
      add('legR', { x0: -4, y0: 0, z0: -2, w: 4, h: 12, d: 4, u: 0, v: 16, inf: 1.0, mat: am, tw: 64, th: 32, boots: 1 });
      add('legL', { x0: 0, y0: 0, z0: -2, w: 4, h: 12, d: 4, u: 0, v: 16, inf: 1.0, mat: am, tw: 64, th: 32, boots: 1 });
    }
    return spec;
  }
  // boxes may carry their own texture size (armour 64x32 on a 64x64 skin model)
  const _boxPart = boxPart;
  function boxPartAny(b, TW, TH, mat) { return _boxPart(b, b.tw || TW, b.th || TH, mat); }

  function itemSprite(itemId, size = .9) {                                   // flat item (sword, tools) as a double-sided plane
    const d = DEF.items[itemId]; if (!d) return null;
    if (d.block) { const m = new THREE.Mesh(geoFor(d.block), blockMat); m.userData.block = true; return m; }
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshLambertMaterial({ map: texOf(d.tex), alphaTest: .5, side: THREE.DoubleSide }));
    return m;
  }

  // ------------------------------------------------------------------ entities from the actor list (3D players) and mobs / props
  const actors3d = [];
  for (const a of S.actors || []) if (a.model === 'player') {
    const spec = playerSpec(a), mdl = buildModelAny(spec); collectMats(mdl);
    scene.add(mdl.root); mdl.root.visible = false; actors3d.push({ a, m: mdl, held: null, heldId: null });
  }
  function buildModelAny(spec) {                                             // like buildModel but boxes may have own tw/th (armour)
    const root = new THREE.Group(), inner = new THREE.Group(); inner.scale.setScalar(spec.scale || 1 / 16); root.add(inner);
    const g = {};
    for (const p of spec.parts) {
      const grp = new THREE.Group(), pv = p.pivot || [0, 0, 0], parentPv = p.parent ? (spec.parts.find(q => q.name === p.parent).pivot || [0, 0, 0]) : [0, 0, 0];
      grp.position.set(pv[0] - parentPv[0], pv[1] - parentPv[1], pv[2] - parentPv[2]);
      (p.parent ? g[p.parent] : inner).add(grp);
      for (const b of p.boxes) { const m = boxPartAny(b, spec.tw, spec.th, b.mat || p.mat || spec.mat); m.position.set(-pv[0], -pv[1], -pv[2]); grp.add(m); }
      g[p.name] = grp;
    }
    return { root, g };
  }
  const zmoves = {}; for (const e of of('zmove')) (zmoves[e.actor] || (zmoves[e.actor] = [])).push(e);
  function laneZ(a, t) { let z = a.lane || 0; for (const e of zmoves[a.id] || []) { if (t < e.t) break; z = lerp(z, e.z, ease.inOut(clamp((t - e.t) / Math.max(.001, e.dur)))); } return PLANE - z; }
  function project(x, y, z) { const v = new THREE.Vector3(x, y, PLANE - z).project(cam); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; }
  function posePlayer(o, t) {
    const a = o.a, st = SK.actorPos(SK.actors[a.id], t), m = o.m;
    a.z3 = laneZ(a, t); SK.actors[a.id]._lane = PLANE - a.z3;
    m.root.visible = !st.hidden;
    if (st.hidden) return;
    m.root.position.set(st.x, st.y, a.z3 ?? PLANE);
    m.root.rotation.set(0, st.face > 0 ? Math.PI / 2 - .5 : -Math.PI / 2 + .5, 0);
    const G = m.g, ph = st.dist * 2.9;
    let legA = 0, armA = 0, armR = 0, lean = 0, headPitch = 0;
    if (st.mode === 'walk' || st.mode === 'bridge') { legA = Math.sin(ph * 2.6) * .7; armA = legA * .8; }
    if (st.mode === 'run') { legA = Math.sin(ph * 3.4) * 1.0; armA = legA * .9; lean = .12; }
    if (st.mode === 'jump') { legA = .5; armA = -.8; }
    if (st.mode === 'fall' || st.mode === 'knock') { armA = Math.sin(t * 22) * .6; armR = -2.6; legA = Math.sin(t * 20) * .4; }
    let hurt = 0, swing = -1, dead = 0, flip = 0, kick = 0, punch = -1, block = 0;
    for (const q of SK.actors[a.id].acts) {
      if (t < q.t || t >= q.t + q.dur) continue; const u = (t - q.t) / q.dur;
      if (q.kind === 'swing' || q.kind === 'mine') swing = q.kind === 'mine' ? ((u * (q.rate || 3)) % 1) : u;
      if (q.kind === 'hurt') hurt = 1 - u;
      if (q.kind === 'place' || q.kind === 'throw' || q.kind === 'point') swing = u;
      if (q.kind === 'cheer') { armR = -2.8 + Math.sin(u * 30) * .2; armA = 0; }
      if (q.kind === 'die') dead = u;
      if (q.kind === 'flip') flip = ease.inOut(u) * Math.PI * 2 * (q.dir || 1);
      if (q.kind === 'kick') kick = Math.sin(Math.min(1, u * 1.6) * Math.PI);
      if (q.kind === 'punch') punch = u;
      if (q.kind === 'block') block = 1;
      if (q.kind === 'crouch') lean = .45;
    }
    if (a.deadFrom !== undefined && t >= a.deadFrom) dead = Math.min(1, (t - a.deadFrom) / .45);
    for (const q of SK.actors[a.id].acts) if (q.kind === 'hurt' && t >= q.t && t < q.t + .45) hurt = Math.max(hurt, 1 - (t - q.t) / .45);
    let armL = -armA, cheer = false;
    for (const q of SK.actors[a.id].acts) if (q.kind === 'cheer' && t >= q.t && t < q.t + q.dur) cheer = true;
    if (cheer) armL = -2.8 + Math.sin(t * 18) * .2;
    if (flip) { legA = -1.2; armA = -1.4; armL = 1.4; }
    G.legR.rotation.x = legA - kick * 1.6; G.legL.rotation.x = -legA; G.armL.rotation.x = block ? -1.5 : armL;
    G.armR.rotation.x = swing >= 0 ? -2.4 + swing * 2.6 : punch >= 0 ? -1.55 * Math.sin(Math.min(1, punch * 1.5) * Math.PI) : block ? -1.3 : (armR || (armA - (o.heldId ? .35 : 0)));
    G.armR.rotation.z = swing >= 0 ? .25 : 0;
    G.body.rotation.x = lean;
    const fz = -flip * (st.face > 0 ? 1 : -1);
    m.root.rotation.order = 'ZYX';
    m.root.rotation.z = dead * (st.face > 0 ? 1 : -1) * Math.PI / 2 + fz;
    if (fz) m.root.position.set(st.x + .9 * Math.sin(fz), st.y + .9 - .9 * Math.cos(fz), a.z3 ?? PLANE);
    hurtTint(m, Math.max(hurt, dead > 0 ? .8 : 0));
    // held item follows the right hand
    const hs = (() => { let r = null; for (const e of SK.actors[a.id].holds) { if (e.t <= t) r = e; else break; } return r; })(), item = hs ? hs.item : a.hold;
    if (item !== o.heldId) {
      if (o.held) { G.armR.remove(o.held); o.held = null; }
      const sp = item ? itemSprite(item, 14) : null;
      if (sp && sp.userData.block) { const hold = new THREE.Group(); hold.position.set(0, -11.5, -1.5); sp.scale.setScalar(6); sp.position.set(-3, -3, -3); hold.add(sp); G.armR.add(hold); o.held = hold; }
      else if (sp) { const hold = new THREE.Group(); hold.position.set(0, -10.5, .5); hold.rotation.set(0, Math.PI / 2, 2.06); sp.position.set(5.2, 5.2, 0); hold.add(sp); G.armR.add(hold); o.held = hold; }
      o.heldId = item;
    }
  }

  // ---- props: chest, bed, villager, dropped items, mobs
  const props = [];
  const chestTex = k => lambert(k);
  for (const e of of('chest')) {
    const mat = chestTex(e.ender ? 'entity_chest_ender' : 'entity_chest_normal');
    const spec = { tw: 64, th: 64, mat, parts: [
      { name: 'base', pivot: [0, 0, 0], boxes: [{ x0: -7, y0: 0, z0: -7, w: 14, h: 10, d: 14, u: 0, v: 19 }] },
      { name: 'lid', pivot: [0, 10, -7], boxes: [{ x0: -7, y0: 10, z0: -7, w: 14, h: 5, d: 14, u: 0, v: 0 }, { x0: -1, y0: 8, z0: 7, w: 2, h: 4, d: 1, u: 0, v: 0 }] }] };
    const mdl = buildModel(spec); mdl.root.position.set(e.x + .5, e.y, -(e.z || 0) - .5); mdl.root.rotation.y = rad(e.yaw3 ?? 0); scene.add(mdl.root);
    props.push({ e, kind: 'chest', m: mdl });
  }
  for (const e of of('bed')) {
    const col = { red: '#b02e26', blue: '#3c44aa', green: '#5e7c16', yellow: '#fed83d' }[e.color] || '#b02e26';
    const grp = new THREE.Group(), wool = texOf('block_' + e.color + '_wool'), planks = texOf('block_oak_planks');
    const top = new THREE.Mesh(new THREE.BoxGeometry(2, .32, 1), [new THREE.MeshLambertMaterial({ map: wool }), new THREE.MeshLambertMaterial({ map: wool }), new THREE.MeshLambertMaterial({ map: wool }), new THREE.MeshLambertMaterial({ map: wool }), new THREE.MeshLambertMaterial({ map: wool }), new THREE.MeshLambertMaterial({ map: wool })]);
    top.position.set(1, .4, 0); grp.add(top);
    const pillow = new THREE.Mesh(new THREE.BoxGeometry(.55, .1, .8), new THREE.MeshLambertMaterial({ color: 0xf2f2f2 })); pillow.position.set(1.62, .6, 0); grp.add(pillow);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2, .24, 1), new THREE.MeshLambertMaterial({ map: planks })); frame.position.set(1, .12, 0); grp.add(frame);
    grp.position.set(e.x, e.y, -(e.z || 0) - .5); scene.add(grp); props.push({ e, kind: 'bed', g: grp }); void col;
  }
  for (const e of of('mob')) if (e.kind === 'villager') {
    const mat = lambert('entity_villager_villager');
    const spec = { tw: 64, th: 64, mat, parts: [
      { name: 'body', pivot: [0, 0, 0], boxes: [{ x0: -4, y0: 12, z0: -3, w: 8, h: 12, d: 6, u: 16, v: 20 }, { x0: -4, y0: 6, z0: -3, w: 8, h: 18, d: 6, u: 0, v: 38, inf: .5 }, { x0: -4, y0: 0, z0: -2, w: 4, h: 12, d: 4, u: 0, v: 22 }, { x0: 0, y0: 0, z0: -2, w: 4, h: 12, d: 4, u: 0, v: 22 }] },
      { name: 'arms', pivot: [0, 21, 1], boxes: [{ x0: -8, y0: 15, z0: -1, w: 4, h: 8, d: 4, u: 44, v: 22 }, { x0: 4, y0: 15, z0: -1, w: 4, h: 8, d: 4, u: 44, v: 22 }, { x0: -4, y0: 15, z0: -1, w: 8, h: 4, d: 4, u: 40, v: 38 }] },
      { name: 'head', pivot: [0, 24, 0], boxes: [{ x0: -4, y0: 24, z0: -4, w: 8, h: 10, d: 8, u: 0, v: 0 }, { x0: -1, y0: 23, z0: 4, w: 2, h: 4, d: 2, u: 24, v: 0 }] }] };
    const mdl = buildModel(spec); mdl.g.arms.rotation.x = -.75; mdl.root.position.set(e.x + .5, e.y, -(e.z || 0) - .5); scene.add(mdl.root);
    props.push({ e, kind: 'villager', m: mdl });
  } else if (['enderman', 'blaze', 'crystal', 'dragon'].includes(e.kind)) {
    props.push(makeMob(e));
  }
  function makeMob(e) {
    if (e.kind === 'enderman') {
      const mat = lambert('entity_enderman_enderman'), eyes = new THREE.MeshBasicMaterial({ map: texOf('entity_enderman_enderman_eyes'), transparent: true, depthWrite: false });
      const spec = { tw: 64, th: 32, mat, parts: [
        { name: 'body', pivot: [0, 30, 0], boxes: [{ x0: -4, y0: 30, z0: -2, w: 8, h: 12, d: 4, u: 32, v: 16 }] },
        { name: 'head', pivot: [0, 42, 0], boxes: [{ x0: -4, y0: 42, z0: -4, w: 8, h: 8, d: 8, u: 0, v: 0 }, { x0: -4, y0: 42, z0: -4, w: 8, h: 8, d: 8, u: 0, v: 0, inf: .05, mat: eyes }] },
        { name: 'armR', pivot: [-5, 40, 0], boxes: [{ x0: -6, y0: 10, z0: -1, w: 2, h: 30, d: 2, u: 56, v: 0 }] },
        { name: 'armL', pivot: [5, 40, 0], boxes: [{ x0: 4, y0: 10, z0: -1, w: 2, h: 30, d: 2, u: 56, v: 0 }] },
        { name: 'legR', pivot: [-2, 30, 0], boxes: [{ x0: -3, y0: 0, z0: -1, w: 2, h: 30, d: 2, u: 56, v: 0 }] },
        { name: 'legL', pivot: [2, 30, 0], boxes: [{ x0: 1, y0: 0, z0: -1, w: 2, h: 30, d: 2, u: 56, v: 0 }] }] };
      const mdl = buildModel(Object.assign(spec, { scale: 2.9 / 50 })); collectMats(mdl); scene.add(mdl.root); return { e, kind: 'enderman', m: mdl };
    }
    if (e.kind === 'blaze') {
      const mat = lambert('entity_blaze', { emissive: new THREE.Color(0x6a4200) }), parts = [{ name: 'head', pivot: [0, 25, 0], boxes: [{ x0: -4, y0: 21, z0: -4, w: 8, h: 8, d: 8, u: 0, v: 0 }] }];
      for (let i = 0; i < 12; i++) parts.push({ name: 'rod' + i, pivot: [0, 0, 0], boxes: [{ x0: -1, y0: 0, z0: -1, w: 2, h: 8, d: 2, u: 0, v: 16 }] });
      const mdl = buildModel({ tw: 64, th: 32, mat, parts }); collectMats(mdl); scene.add(mdl.root); return { e, kind: 'blaze', m: mdl };
    }
    if (e.kind === 'crystal') {
      const mat = new THREE.MeshLambertMaterial({ map: texOf('entity_end_crystal_end_crystal'), transparent: true, opacity: .85, emissive: new THREE.Color(0x401040), side: THREE.DoubleSide });
      const mdl = buildModel({ tw: 64, th: 32, mat, scale: 1 / 8, parts: [
        { name: 'outer', pivot: [0, 0, 0], boxes: [{ x0: -4, y0: -4, z0: -4, w: 8, h: 8, d: 8, u: 0, v: 0 }] },
        { name: 'inner', pivot: [0, 0, 0], boxes: [{ x0: -2.6, y0: -2.6, z0: -2.6, w: 5.2, h: 5.2, d: 5.2, u: 32, v: 0 }] },
        { name: 'base', pivot: [0, 0, 0], boxes: [{ x0: -6, y0: -12, z0: -6, w: 12, h: 4, d: 12, u: 0, v: 16 }] }] });
      scene.add(mdl.root); return { e, kind: 'crystal', m: mdl };
    }
    if (e.kind === 'dragon') {
      const mat = lambert('entity_enderdragon_dragon'), eyes = new THREE.MeshBasicMaterial({ map: texOf('entity_enderdragon_dragon_eyes'), transparent: true, depthWrite: false });
      const zo = 14, parts = [
        { name: 'body', pivot: [0, 0, 0], boxes: [{ x0: -12, y0: -12, z0: -32, w: 24, h: 24, d: 64, u: 0, v: 0 }, { x0: -1, y0: 12, z0: -22, w: 2, h: 6, d: 12, u: 220, v: 53 }, { x0: -1, y0: 12, z0: -6, w: 2, h: 6, d: 12, u: 220, v: 53 }, { x0: -1, y0: 12, z0: 10, w: 2, h: 6, d: 12, u: 220, v: 53 }] },
        { name: 'wingR', pivot: [12, 8, zo], boxes: [{ x0: 12, y0: 4, z0: zo - 4, w: 56, h: 8, d: 8, u: 112, v: 88 }, { x0: 12, y0: 8, z0: zo - 58, w: 56, h: 0, d: 56, u: -56, v: 88 }] },
        { name: 'tipR', pivot: [68, 8, zo], parent: 'wingR', boxes: [{ x0: 68, y0: 6, z0: zo - 2, w: 56, h: 4, d: 4, u: 112, v: 136 }, { x0: 68, y0: 8, z0: zo - 58, w: 56, h: 0, d: 56, u: -56, v: 144 }] },
        { name: 'wingL', pivot: [-12, 8, zo], boxes: [{ x0: -68, y0: 4, z0: zo - 4, w: 56, h: 8, d: 8, u: 112, v: 88 }, { x0: -68, y0: 8, z0: zo - 58, w: 56, h: 0, d: 56, u: -56, v: 88 }] },
        { name: 'tipL', pivot: [-68, 8, zo], parent: 'wingL', boxes: [{ x0: -124, y0: 6, z0: zo - 2, w: 56, h: 4, d: 4, u: 112, v: 136 }, { x0: -124, y0: 8, z0: zo - 58, w: 56, h: 0, d: 56, u: -56, v: 144 }] },
        { name: 'legs', pivot: [0, 0, 0], boxes: [{ x0: 8, y0: -34, z0: 14, w: 8, h: 24, d: 8, u: 112, v: 104 }, { x0: -16, y0: -34, z0: 14, w: 8, h: 24, d: 8, u: 112, v: 104 }, { x0: 8, y0: -44, z0: -34, w: 16, h: 32, d: 16, u: 0, v: 0 }, { x0: -24, y0: -44, z0: -34, w: 16, h: 32, d: 16, u: 0, v: 0 }] },
      ];
      for (let k = 0; k < 5; k++) parts.push({ name: 'neck' + k, pivot: [0, 0, 0], boxes: [{ x0: -5, y0: -5, z0: -5, w: 10, h: 10, d: 10, u: 192, v: 104 }] });
      for (let k = 0; k < 8; k++) parts.push({ name: 'tail' + k, pivot: [0, 0, 0], boxes: [{ x0: -5, y0: -5, z0: -5, w: 10, h: 10, d: 10, u: 192, v: 104 }] });
      parts.push({ name: 'head', pivot: [0, 0, 0], boxes: [{ x0: -8, y0: -8, z0: -8, w: 16, h: 16, d: 16, u: 112, v: 30 }, { x0: -8, y0: -8, z0: -8, w: 16, h: 16, d: 16, u: 112, v: 30, inf: .05, mat: eyes }, { x0: -6, y0: -2, z0: 8, w: 12, h: 5, d: 16, u: 176, v: 44 }, { x0: -5, y0: 3, z0: 2, w: 2, h: 4, d: 6, u: 0, v: 0 }, { x0: 3, y0: 3, z0: 2, w: 2, h: 4, d: 6, u: 0, v: 0 }] });
      parts.push({ name: 'jaw', pivot: [0, -2, 8], parent: 'head', boxes: [{ x0: -6, y0: -6, z0: 8, w: 12, h: 4, d: 16, u: 176, v: 65 }] });
      const mdl = buildModel({ tw: 256, th: 256, mat, scale: (e.size || .85) / 16, parts }); collectMats(mdl); scene.add(mdl.root); return { e, kind: 'dragon', m: mdl };
    }
  }

  // dropped items: small cubes for blocks, spinning planes for items
  const drops = {};
  for (const e of of('drop')) {
    const d = DEF.items[e.item]; if (!d) continue; let mesh;
    if (d.block) { mesh = new THREE.Mesh(geoFor(d.block), blockMat); mesh.scale.setScalar(.26); }
    else { mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshLambertMaterial({ map: texOf(d.tex), alphaTest: .5, side: THREE.DoubleSide })); mesh.scale.setScalar((d.dropSize || .5) * .9); }
    mesh.visible = false; scene.add(mesh); drops[e.id] = { e, mesh, pick: null, d };
  }
  for (const e of of('pickup')) if (drops[e.item]) drops[e.item].pick = e;

  // ------------------------------------------------------------------ fog + background per scene
  const FOG = { sky: 0xa9d2ff, end: 0x1a0d2c, nether: 0x3a0c06, cave: 0x0c0f14 };
  scene.fog = new THREE.Fog(FOG.sky, 30, 140);

  // ------------------------------------------------------------------ per frame
  function mobPose(p, t) {
    const e = p.e, m = p.m; if (!m) return;
    const vis = t >= e.t && !(e.gone !== undefined && t >= e.gone); m.root.visible = vis; if (!vis) return;
    const st = SK.mobPos ? SK.mobPos(e.id, t) : { x: e.x, y: e.y, face: e.face || 1, moving: false };
    const acts = (SK.mobActs && SK.mobActs(e.id)) || [];
    const act = kind => { for (const q of acts) if (q.kind === kind && t >= q.t && t < q.t + q.dur) return (t - q.t) / q.dur; return -1; };
    const hurt = act('hurt'), die = act('die');
    m.root.position.set(st.x, st.y, e.z3 ?? PLANE);
    if (p.kind === 'enderman') {
      m.root.rotation.y = st.face > 0 ? Math.PI / 2 - .5 : -Math.PI / 2 + .5;
      const w = st.moving ? Math.sin(st.x * 5) * .45 : 0, up = act('armsup') >= 0 || act('scream') >= 0;
      m.g.legR.rotation.x = w; m.g.legL.rotation.x = -w; m.g.armR.rotation.x = up ? -2.4 : -w; m.g.armL.rotation.x = up ? -2.4 : w;
      m.g.head.position.y = (act('scream') >= 0 ? 2 : 0) + 12; hurtTint(m, Math.max(hurt >= 0 ? 1 - hurt : 0, die >= 0 ? 1 : 0));
      if (die >= 0) m.root.rotation.z = die * Math.PI / 2;
    } else if (p.kind === 'blaze') {
      m.root.position.y = st.y + Math.sin(t * 2.4) * .2; m.root.rotation.y = st.face > 0 ? Math.PI / 2 - .6 : -Math.PI / 2 + .6;
      const shoot = act('shoot');
      for (let i = 0; i < 12; i++) { const ring = Math.floor(i / 4), a = t * (ring === 1 ? -2.4 : 2.8) + (i % 4) * Math.PI / 2 + ring * .7, R = [9, 7, 5][ring] * (shoot >= 0 ? 1 + .4 * Math.sin(shoot * Math.PI) : 1); const g = m.g['rod' + i]; g.position.set(Math.cos(a) * R, [3, 9, 15][ring] + Math.sin(t * 3 + i) * 1.2, Math.sin(a) * R); }
      hurtTint(m, hurt >= 0 ? 1 - hurt : 0);
    } else if (p.kind === 'crystal') {
      m.root.position.y = st.y + .9 + Math.sin(t * 2 + st.x) * .12; m.g.outer.rotation.set(t * 1.2, t * 1.5, .6); m.g.inner.rotation.set(-t * 1.6, t * 2.1, .2); m.g.base.visible = false;
    } else if (p.kind === 'dragon') {
      const low = SK.mobPoseK ? SK.mobPoseK(e.id, t) : 0, flap = Math.sin(t * (low > .5 ? 2.6 : 3.4)) * (low > .5 ? .35 : .6);
      m.root.rotation.y = st.face > 0 ? Math.PI / 2 - .55 : -Math.PI / 2 + .55;
      m.g.wingR.rotation.z = .12 + flap; m.g.tipR.rotation.z = flap * .55 - .05; m.g.wingL.rotation.z = -(.12 + flap); m.g.tipL.rotation.z = -(flap * .55 - .05);
      for (let k = 0; k < 5; k++) { const y = lerp(2 + k * 5 + Math.sin(t * 2 + k * .6) * 1.2, -6 - k * 7, low), z = 32 + 9 * (k + 1); m.g['neck' + k].position.set(0, y, z); }
      const hy = lerp(27 + 2 + Math.sin(t * 2 + 3) * 1.2, -39, low), hz = 32 + 9 * 6 + 6; m.g.head.position.set(0, hy, hz); m.g.head.rotation.x = low * .35;
      m.g.jaw.rotation.x = .15 + Math.max(0, Math.sin(t * 5)) * .25 * (1 - low * .5);
      for (let k = 0; k < 8; k++) m.g['tail' + k].position.set(Math.sin(t * 1.6 + k * .5) * k * .9, -2 - 2.2 * k + Math.sin(t * 2 + k * .7) * 1.5, -32 - 9 * (k + 1));
      hurtTint(m, die >= 0 ? 0 : (hurt >= 0 ? 1 - hurt : 0));
      if (die >= 0) { for (const mt of m.allMats) if (mt.emissive) mt.emissive.setRGB(die * .9, die * .8, die * .95); m.root.position.y += die * 3; m.root.position.x += Math.sin(t * 70) * .08 * (1 - die * .5); }
    }
  }
  function render(t, P) {
    const B = P.B, vh = H / B, D = (vh / 2) / Math.tan(rad(VFOV / 2));
    const shx = (P.sx(P.cx) - W / 2) / B, shy = -(P.sy(P.cy) - H * (PORT ? .44 : .62)) / B;
    const anch = PORT ? .44 : .62;
    cam.position.set(P.cx - shx, P.cy + (anch - .5) * vh - shy, PLANE + D);
    cam.lookAt(cam.position.x, cam.position.y, PLANE - 1);
    cam.near = Math.max(.05, D * .05); cam.far = D + 220; cam.updateProjectionMatrix();
    const bgE = last(of('bg'), t), bg = bgE ? bgE.name : (S.bg || 'sky');
    scene.fog.color.setHex(FOG[bg] ?? FOG.sky); scene.fog.near = D + (bg === 'cave' ? 2 : 14); scene.fog.far = D + (bg === 'sky' ? 150 : bg === 'cave' ? 26 : 90);
    // dynamic blocks
    for (const r of dynamics) {
      const on = t >= r.t0 && t < r.t1; r.mesh.visible = on; if (r.crack) r.crack.visible = false; if (r.flash) r.flash.visible = false;
      if (!on) continue;
      const k = r.anim > 0 ? clamp((t - r.t0) / r.anim) : 1, sc = k < 1 ? .55 + .45 * ease.outBack(k) : 1;
      r.mesh.scale.setScalar(sc);
      if (r.c0 !== null && t >= r.c0) { r.crack.visible = true; r.crack.material = crackMats[Math.min(9, Math.floor(prog(t, r.c0, r.t1) * 10))]; }
      const bl = blinks[K(r.x, r.y, r.z)]; if (bl && r.flash) for (const b of bl) if (t >= b.t && t < b.t + b.dur && Math.floor((t - b.t) * 8) % 2) { r.flash.visible = true; r.mesh.scale.setScalar(1.07); }
    }
    for (const id in animMats) { const m = animMats[id], u = m.userData, fr = Math.floor(u.im.height / u.im.width), f = Math.floor(t * u.fps) % fr; if (f !== u.frame) { const g = u.c.getContext('2d'); g.clearRect(0, 0, 16, 16); g.imageSmoothingEnabled = false; g.drawImage(u.im, 0, f * u.im.width, u.im.width, u.im.width, 0, 0, 16, 16); m.map.needsUpdate = true; u.frame = f; } }
    // props
    for (const p of props) {
      if (p.kind === 'chest') { const e = p.e, vis = t >= e.t && !(e.gone !== undefined && t >= e.gone); p.m.root.visible = vis; const op = e.open !== undefined ? clamp((t - e.open) / .35) : 0, cl = e.close !== undefined && t >= e.close ? clamp((t - e.close) / .25) : 0; p.m.g.lid.rotation.x = -1.25 * ease.out(op) * (1 - ease.out(cl)); }
      else if (p.kind === 'bed') { const e = p.e; p.g.visible = t >= e.t && !(e.gone !== undefined && t >= e.gone); p.g.position.x = e.x + (e.hit !== undefined && t >= e.hit && t < e.hit + .3 ? Math.sin(t * 90) * .03 : 0); }
      else if (p.kind === 'villager') { const e = p.e; p.m.root.visible = t >= e.t; p.m.root.rotation.y = rad(e.yaw ?? -18); p.m.g.head.rotation.y = rad(14 * Math.sin(t * 1.3 + e.x)); }
      else mobPose(p, t);
    }
    for (const o of actors3d) posePlayer(o, t);
    // drops
    for (const id in drops) {
      const it = drops[id], e = it.e, m = it.mesh; if (t < e.t) { m.visible = false; continue; }
      const fly = e.fly ?? .55, k = clamp((t - e.t) / fly), picked = it.pick && t >= it.pick.t;
      let x = lerp(e.x, e.rx, k), y = lerp(e.y, e.ry, k) + 4 * (e.hop ?? 1.1) * k * (1 - k), sc = 1;
      if (picked) { const u = clamp((t - it.pick.t) / .25); if (u >= 1) { m.visible = false; continue; } const pp = SK.actorPos(SK.actors[it.pick.actor], it.pick.t + .25); x = lerp(e.rx, pp.x, ease.in(u)); y = lerp(e.ry, pp.y + .9, ease.in(u)); sc = 1 - .5 * u; }
      const settled = k >= 1 && !picked; m.visible = true;
      m.position.set(x, y + (settled ? Math.sin(t * 3.2 + e.t * 7) * .06 + .2 : .15), PLANE + .1);
      m.rotation.y = t * 2.2 + e.t * 3; const base = it.d.block ? .26 : (it.d.dropSize || .5) * .9; m.scale.setScalar(base * sc);
    }
    R.render(scene, cam);
    return canvas;
  }
  return { render, canvas, scene, cam, project };
}
window.W3 = W3;
