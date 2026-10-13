// Renderer: Schattenpass (Kaskaden), Hauptpass (Blockwelt, Figuren, Modelle, Himmel, Bodenmarkierungen, Wasser, Partikel),
// Umgebungsverdeckung, Lichtstrahlen, Bloom, Tiefenunschärfe und Abschluss (Tonwert, Farbgradierung, Vignette).
//
// ===== Optionale env-Felder (BIOMES[id].env bzw. run.env) – alle mit Standardwerten, alte Biome brauchen sie nicht =====
//   clouds        0..1   Wolkenbedeckung (Std.: aus Himmelshelligkeit abgeleitet, Nacht/Höhle wenig, stars>=0.9 keine)
//   cloudSpeed    Zahl   Wolkentempo (Std. 1)            cloudCol   [r,g,b] Wolkenfarbe (Std.: aus Horizont abgeleitet)
//   cloudShadow   0..1   wandernde Wolkenschatten am Boden (Std.: clouds·0.42 bei Tag)
//   sunSize       Zahl   Größe der Sonnen-/Mondscheibe (Std. 1)
//   sunVisible    0..1   Helligkeit von Sonnenscheibe/Lichthof (Std.: aus sunCol)
//   moon          0|1    Scheibe als Mond zeichnen (Std.: stars >= 0.5)
//   mountains     0..1   ferne Bergketten am Horizont (Std.: 1 bei hellem Horizont)   mountainCol [r,g,b]
//   aurora        0..1   Polarlicht (Std. 0)             auroraCol  [r,g,b] (Std. grün/türkis)
//   nebula        0..1   Sternennebel am Nachthimmel (Std.: stars·0.65 ab stars >= 0.45)
//   fogSun        Zahl   Lichtstreuung im Nebel in Sonnenrichtung (Std.: aus Sonnenhelligkeit)
//   heightFog     Zahl   Dichte des Bodennebels unterhalb fogHeight (Std.: 0.02 wenn fogHeight gesetzt, sonst 0)
//   heightFogFalloff     Abfall des Bodennebels mit der Höhe (Std. 0.3)
//   godRays       0..1   Lichtstrahlen aus dem Himmel (Std.: bei hellem Tageslicht ~0.3–0.5)
//   exposure      Zahl   Belichtung je Biom (Std. 1, multipliziert post.exposure)
//   ao            0..1   Stärke der Bildschirm-Umgebungsverdeckung (Stufe 2, Std. 1)
//   waterCol      [r,g,b] Tiefenfarbe des Wassers (sRGB, Std.: Blockfarbe)   waterClarity  Zahl (Std. 1, größer = klarer)
//   foam          Zahl   Stärke des Uferschaums (Std. 1)
//   grade         { contrast 0..1 (Std. 0.2), sat (Std. 1), vibrance (Std. 0.14), split (Teiltonung, Std. 0.05),
//                   lift [r,g,b], gain [r,g,b], shadows [r,g,b] (Tönung Schatten), highlights [r,g,b] (Tönung Lichter) }
//
// ===== R.post (zusätzlich zu bloom, exposure, sat, vignette, tint, hurt, gray, flash, paint, threshold) =====
//   dof       null | { focus: Meter, range: Meter, strength: 0..1 }  Tiefenunschärfe (z. B. Zwischensequenzen), nur wenn gesetzt
//   chroma    0..1   Farbsaum (chromatische Aberration), wird zusätzlich automatisch aus post.hurt abgeleitet
//   sharpen   Zahl   Nachschärfen (Std. automatisch: Stufe 1 0.3, Stufe 2 0.15, Stufe 0 aus)
//   grain     Zahl   Körnung/Dithering (Std. 0.012)
//   godRays   Zahl   Multiplikator für Lichtstrahlen (Std. 1)
//   ao        Zahl   Multiplikator für Umgebungsverdeckung (Std. 1, 0 = aus)
//
// Qualitätsstufen: 0 = schnell (60 % Auflösung, keine Schatten/Bloom/AO/Strahlen, Wasser ohne Refraktion),
//                  1 = Schatten 2048 (1 Kaskade, 8 Abtastungen), Bloom, Lichtstrahlen, Wasser-Refraktion, weiche Partikel,
//                  2 = volle Auflösung + MSAA, 2 Schattenkaskaden (12 Abtastungen), AO, breiterer Bloom.

const MAX_BOXES = 6000, BOX_STRIDE = 24;
const MAX_PARTS = 6000, PART_STRIDE = 12;
const MAX_DECALS = 600, DECAL_STRIDE = 12;
const MAX_LIGHTS = 16;
const MESH_INST = 24; // Floats je Mesh-Instanz: Matrix(16), tint rgb + leuchten(4), blitz, alpha, frei, frei

class Camera {
  constructor() {
    this.pos = [0, 10, 10]; this.target = [0, 0, 0]; this.fov = 55 * Math.PI / 180; this.near = 0.1; this.far = 260;
    this.view = M4.create(); this.proj = M4.create(); this.viewProj = M4.create(); this.invViewProj = M4.create();
    this.right = [1, 0, 0]; this.up = [0, 1, 0]; this.fwd = [0, 0, -1]; this.aspect = 1; this.roll = 0;
    this.planes = new Float32Array(24);
  }
  update(aspect) {
    this.aspect = aspect;
    const [ex, ey, ez] = this.pos, [tx, ty, tz] = this.target;
    let ux = 0, uy = 1, uz = 0;
    if (this.roll) { ux = Math.sin(this.roll); uy = Math.cos(this.roll); }
    M4.lookAt(this.view, ex, ey, ez, tx, ty, tz, ux, uy, uz);
    M4.perspective(this.proj, this.fov, aspect, this.near, this.far);
    M4.mul(this.viewProj, this.proj, this.view);
    M4.invert(this.invViewProj, this.viewProj);
    const v = this.view;
    this.right = [v[0], v[4], v[8]]; this.up = [v[1], v[5], v[9]]; this.fwd = [-v[2], -v[6], -v[10]];
    // Frustum-Ebenen
    const m = this.viewProj, p = this.planes;
    const set = (i, a, b, c, d) => { const l = Math.hypot(a, b, c) || 1; p[i * 4] = a / l; p[i * 4 + 1] = b / l; p[i * 4 + 2] = c / l; p[i * 4 + 3] = d / l; };
    set(0, m[3] + m[0], m[7] + m[4], m[11] + m[8], m[15] + m[12]);
    set(1, m[3] - m[0], m[7] - m[4], m[11] - m[8], m[15] - m[12]);
    set(2, m[3] + m[1], m[7] + m[5], m[11] + m[9], m[15] + m[13]);
    set(3, m[3] - m[1], m[7] - m[5], m[11] - m[9], m[15] - m[13]);
    set(4, m[3] + m[2], m[7] + m[6], m[11] + m[10], m[15] + m[14]);
    set(5, m[3] - m[2], m[7] - m[6], m[11] - m[10], m[15] - m[14]);
  }
  sphereVisible(x, y, z, r) {
    const p = this.planes;
    for (let i = 0; i < 6; i++) if (p[i * 4] * x + p[i * 4 + 1] * y + p[i * 4 + 2] * z + p[i * 4 + 3] < -r) return false;
    return true;
  }
  // Weltpunkt -> Bildschirmpixel (oder null wenn hinter der Kamera)
  project(x, y, z, w, h) {
    const m = this.viewProj;
    const cw = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (cw <= 0.01) return null;
    const cx = (m[0] * x + m[4] * y + m[8] * z + m[12]) / cw, cy = (m[1] * x + m[5] * y + m[9] * z + m[13]) / cw;
    return [(cx * 0.5 + 0.5) * w, (1 - (cy * 0.5 + 0.5)) * h, cw];
  }
  // Bildschirm -> Strahl
  ray(sx, sy, w, h) {
    const nx = sx / w * 2 - 1, ny = 1 - sy / h * 2;
    const a = M4.transformPoint(this.invViewProj, nx, ny, -1), b = M4.transformPoint(this.invViewProj, nx, ny, 1);
    return { o: a, d: V3.norm(V3.sub(b, a)) };
  }
}

class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: true, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) throw new Error('WebGL2 wird von diesem Browser nicht unterstützt.');
    this.gl = gl;
    this.floatOK = !!gl.getExtension('EXT_color_buffer_float');
    gl.getExtension('OES_texture_float_linear');
    this.progs = {};
    for (const [k, s] of Object.entries(SHADERS)) this.progs[k] = new GLProgram(gl, s.vs || FULLSCREEN_VS, s.fs, k);
    this.initGeometry();
    this.boxData = new Float32Array(MAX_BOXES * BOX_STRIDE); this.boxN = 0;
    this.partAdd = new Float32Array(MAX_PARTS * PART_STRIDE); this.partAddN = 0;
    this.partAlpha = new Float32Array(MAX_PARTS * PART_STRIDE); this.partAlphaN = 0;
    this.decalData = new Float32Array(MAX_DECALS * DECAL_STRIDE); this.decalN = 0;
    this.lightPos = new Float32Array(MAX_LIGHTS * 4); this.lightCol = new Float32Array(MAX_LIGHTS * 4); this.lights = [];
    // Schatten: bis zu 2 Kaskaden (Matrizen hintereinander), Kaskade 0 = nah/scharf, 1 = weit
    this.shadowMats = new Float32Array(32); this.shadowMat = this.shadowMats.subarray(0, 16);
    this.shadowMatC = [this.shadowMats.subarray(0, 16), this.shadowMats.subarray(16, 32)];
    this.tmpM = M4.create(); this.shadowView = M4.create(); this.shadowProj = M4.create();
    this.cascadeN = 1; this.cascadeExt = [34, 34]; this.shadowFBs = []; this.shadowTex = null;
    this.quality = 2; this.renderScale = 1; this.targets = null; this.shadowSize = -1;
    this.post = { bloom: 0.9, exposure: 1.0, sat: 1.1, vignette: 0.9, tint: [1, 1, 1], hurt: 0, gray: 0, flash: 0, paint: 0, threshold: 1.0,
      dof: null, chroma: 0, godRays: 1, ao: 1 };
    this.time = 0;
    this.ex = RENV.create();
    this.layerTex = null; this.layerKey = '';
    this.sunUV = [0.5, 0.5];
    buildTextures(gl, new VoxelWorld(16, 4, 16, {}).pal, 1);
    this.stats = { draws: 0, boxes: 0, chunks: 0, meshes: 0, tris: 0 };
    // Echte Modelle: GPU-Register, Instanz-Warteschlangen je Mesh, gemeinsamer Instanzpuffer
    this.meshGPU = {}; this.meshQ = {}; this.meshOrder = [];
    this.meshAll = new Float32Array(8192 * MESH_INST); this.meshInstBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.meshInstBuf); gl.bufferData(gl.ARRAY_BUFFER, this.meshAll.byteLength, gl.DYNAMIC_DRAW);
    this.meshInstCap = this.meshAll.length;
    this.wind = 1;
  }

  initGeometry() {
    const gl = this.gl;
    // Würfel (Positionen, Normalen) – 36 Ecken
    const P = [], N = [];
    const faces = [
      [[1, 0, 0], [[.5, -.5, -.5], [.5, .5, -.5], [.5, .5, .5], [.5, -.5, .5]]],
      [[-1, 0, 0], [[-.5, -.5, .5], [-.5, .5, .5], [-.5, .5, -.5], [-.5, -.5, -.5]]],
      [[0, 1, 0], [[-.5, .5, -.5], [-.5, .5, .5], [.5, .5, .5], [.5, .5, -.5]]],
      [[0, -1, 0], [[-.5, -.5, .5], [-.5, -.5, -.5], [.5, -.5, -.5], [.5, -.5, .5]]],
      [[0, 0, 1], [[.5, -.5, .5], [.5, .5, .5], [-.5, .5, .5], [-.5, -.5, .5]]],
      [[0, 0, -1], [[-.5, -.5, -.5], [-.5, .5, -.5], [.5, .5, -.5], [.5, -.5, -.5]]],
    ];
    for (const [n, v] of faces) for (const i of [0, 1, 2, 0, 2, 3]) { P.push(...v[i]); N.push(...n); }
    this.cubeVAO = gl.createVertexArray();
    gl.bindVertexArray(this.cubeVAO);
    const pb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(P), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    const nb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, nb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(N), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
    this.boxInst = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.boxInst); gl.bufferData(gl.ARRAY_BUFFER, MAX_BOXES * BOX_STRIDE * 4, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 6; i++) {
      gl.enableVertexAttribArray(2 + i); gl.vertexAttribPointer(2 + i, 4, gl.FLOAT, false, BOX_STRIDE * 4, i * 16); gl.vertexAttribDivisor(2 + i, 1);
    }
    // Quads für Partikel/Decals
    const quad = new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]);
    const mkQuadVAO = (stride, maxN) => {
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      const qb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, qb); gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      const ib = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, ib); gl.bufferData(gl.ARRAY_BUFFER, maxN * stride * 4, gl.DYNAMIC_DRAW);
      for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(1 + i); gl.vertexAttribPointer(1 + i, 4, gl.FLOAT, false, stride * 4, i * 16); gl.vertexAttribDivisor(1 + i, 1); }
      return { vao, ib };
    };
    this.partVAO = mkQuadVAO(PART_STRIDE, MAX_PARTS);
    this.decalVAO = mkQuadVAO(DECAL_STRIDE, MAX_DECALS);
    // Vollbild-Dreieck
    this.fsVAO = gl.createVertexArray(); gl.bindVertexArray(this.fsVAO);
    const fb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, fb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
  }

  // Mesh aus gepackten Vertexdaten (Stride 24 Byte: pos f32x3, normal i8x4, color u8x4, extra u8x4)
  createMesh(buf, count) {
    const gl = this.gl;
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 24, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 24, 16);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, 24, 20);
    gl.bindVertexArray(null);
    return { vao, vb, count };
  }
  freeMesh(m) { if (!m) return; const gl = this.gl; gl.deleteVertexArray(m.vao); gl.deleteBuffer(m.vb); }

  // ---- Echte Modelle (11_mesh.js) ----
  // GPU-Mesh aus MB.pack() (Stride 32). instanced: Instanzattribute 5..10 aus dem gemeinsamen Puffer, sonst konstante Attribute.
  createMesh32(buf, count, instanced = false) {
    const gl = this.gl;
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 32, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 32, 16);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, 32, 24);
    gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 4, gl.UNSIGNED_BYTE, true, 32, 28);
    if (instanced) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.meshInstBuf);
      for (let i = 0; i < 6; i++) { gl.enableVertexAttribArray(5 + i); gl.vertexAttribPointer(5 + i, 4, gl.FLOAT, false, MESH_INST * 4, i * 16); gl.vertexAttribDivisor(5 + i, 1); }
    }
    gl.bindVertexArray(null);
    return { vao, vb, count };
  }
  // Registriertes Mesh (regMesh) holen, beim ersten Mal bauen und hochladen. null wenn unbekannt/leer.
  getMesh(id) {
    let g = this.meshGPU[id];
    if (g !== undefined) return g;
    g = null;
    try {
      const mb = buildMesh(id);
      if (mb && mb.count) { const { buf, count } = mb.pack(); g = this.createMesh32(buf, count, true); g.info = MESH_INFO[id]; }
    } catch (e) { console.error('Mesh ' + id + ': ' + e.message); }
    this.meshGPU[id] = g;
    return g;
  }
  // Mesh neu bauen lassen (z. B. nach Änderung der Baufunktion)
  dropMesh(id) { const g = this.meshGPU[id]; if (g) this.freeMesh(g); delete this.meshGPU[id]; delete this.meshQ[id]; if (typeof bakeInto !== 'undefined') delete bakeInto.cache[id]; }
  // Eine Instanz eines Modells zeichnen. m: Weltmatrix (Float32Array 16). tint multipliziert die Vertexfarben.
  pushMesh(id, m, r = 1, g = 1, b = 1, emis = 0, flash = 0, alpha = 1) {
    let q = this.meshQ[id];
    if (!q) { const gpu = this.getMesh(id); if (!gpu) return false; q = this.meshQ[id] = { id, gpu, data: new Float32Array(32 * MESH_INST), n: 0, start: 0 }; }
    if (q.n === 0) this.meshOrder.push(q);
    if ((q.n + 1) * MESH_INST > q.data.length) { const nd = new Float32Array(q.data.length * 2); nd.set(q.data); q.data = nd; }
    const o = q.n++ * MESH_INST, d = q.data;
    d.set(m, o);
    d[o + 16] = r; d[o + 17] = g; d[o + 18] = b; d[o + 19] = emis;
    d[o + 20] = flash; d[o + 21] = alpha; d[o + 22] = 0; d[o + 23] = 0;
    return true;
  }
  // Bequem: Position, Drehung um Y, Skalierung (Zahl oder [x,y,z])
  pushMeshAt(id, x, y, z, ry = 0, sc = 1, r = 1, g = 1, b = 1, emis = 0, flash = 0, alpha = 1, rx = 0, rz = 0) {
    const m = this.tmpM; M4.identity(m); M4.translate(m, x, y, z); if (ry) M4.rotateY(m, ry); if (rx) M4.rotateX(m, rx); if (rz) M4.rotateZ(m, rz);
    if (Array.isArray(sc)) M4.scale(m, sc[0], sc[1], sc[2]); else if (sc !== 1) M4.scale(m, sc, sc, sc);
    return this.pushMesh(id, m, r, g, b, emis, flash, alpha);
  }
  // Statischer Batch (gebackene Deko) aus einem MB: { vao, vb, count, cx, cy, cz, r }. In world.statics eintragen.
  createStatic(mb) {
    if (!mb || !mb.count) return null;
    const { buf, count } = mb.pack(); const g = this.createMesh32(buf, count, false); const bb = mb.bounds();
    g.cx = bb.c[0]; g.cy = bb.c[1]; g.cz = bb.c[2]; g.r = bb.r + 1;
    return g;
  }
  setStaticAttribs() {
    const gl = this.gl;
    gl.vertexAttrib4f(5, 1, 0, 0, 0); gl.vertexAttrib4f(6, 0, 1, 0, 0); gl.vertexAttrib4f(7, 0, 0, 1, 0); gl.vertexAttrib4f(8, 0, 0, 0, 1);
    gl.vertexAttrib4f(9, 1, 1, 1, 0); gl.vertexAttrib4f(10, 0, 1, 0, 0);
  }
  // Alle Mesh-Instanzen in einen Puffer packen und hochladen
  uploadMeshInstances() {
    let total = 0; for (const q of this.meshOrder) total += q.n;
    if (!total) return 0;
    if (total * MESH_INST > this.meshAll.length) {
      let cap = this.meshAll.length; while (cap < total * MESH_INST) cap *= 2;
      this.meshAll = new Float32Array(cap);
    }
    let o = 0;
    for (const q of this.meshOrder) { q.start = o; this.meshAll.set(q.data.subarray(0, q.n * MESH_INST), o * MESH_INST); o += q.n; }
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.meshInstBuf);
    if (this.meshAll.length > this.meshInstCap) { gl.bufferData(gl.ARRAY_BUFFER, this.meshAll.byteLength, gl.DYNAMIC_DRAW); this.meshInstCap = this.meshAll.length; }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.meshAll, 0, total * MESH_INST);
    return total;
  }
  drawMeshInstances(countTris = true) {
    const gl = this.gl;
    for (const q of this.meshOrder) {
      gl.bindVertexArray(q.gpu.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.meshInstBuf);
      for (let i = 0; i < 6; i++) gl.vertexAttribPointer(5 + i, 4, gl.FLOAT, false, MESH_INST * 4, q.start * MESH_INST * 4 + i * 16);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, q.gpu.count, q.n); this.stats.draws++; if (countTris) this.stats.tris += q.gpu.count / 3 * q.n;
    }
  }

  setQuality(q) {
    this.quality = q;
    this.renderScale = q === 0 ? 0.6 : q === 1 ? 0.8 : 1;
    const ss = q === 0 ? 0 : 2048, nc = q >= 2 ? 2 : 1;
    if (ss !== this.shadowSize || nc !== this.cascadeN || !this.shadowTex) this.makeShadow(ss, nc);
    this.targets && this.freeTargets();
    this.targets = null;
  }
  // Schattenkarte als Tiefen-Texture-Array (eine Ebene je Kaskade); Stufe 0: 1×1-Platzhalter
  makeShadow(size, nc = 1) {
    const gl = this.gl;
    if (this.shadowTex) { gl.deleteTexture(this.shadowTex); for (const fb of this.shadowFBs) gl.deleteFramebuffer(fb); }
    this.shadowSize = size; this.cascadeN = nc; this.shadowFBs = [];
    const s = Math.max(size, 1), layers = size > 1 ? nc : 1;
    this.shadowTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.shadowTex);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.DEPTH_COMPONENT24, s, s, layers);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    if (size > 1) {
      for (let i = 0; i < layers; i++) {
        const fb = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, this.shadowTex, 0, i);
        gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
        this.shadowFBs.push(fb);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    this.shadowFB = this.shadowFBs[0] || null;
  }
  // Parameter-Textur (Glanz/Transluzenz/Metall je Texturebene) bei Bedarf neu aufbauen
  ensureLayerTex() {
    const key = TEX.matBase + ':' + TEX.layers;
    if (this.layerTex && key === this.layerKey) return;
    const gl = this.gl;
    if (!this.layerTex) {
      this.layerTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.layerTex);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 256, 2);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    gl.bindTexture(gl.TEXTURE_2D, this.layerTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 2, gl.RGBA, gl.UNSIGNED_BYTE, RENV.buildLayerData());
    this.layerKey = key;
  }

  freeTargets() {
    const gl = this.gl, t = this.targets;
    for (const k of Object.keys(t)) if (t[k] && t[k].tex) freeTarget(gl, t[k]);
  }
  ensureTargets(w, h) {
    if (this.targets && this.targets.w === w && this.targets.h === h) return;
    const gl = this.gl;
    if (this.targets) this.freeTargets();
    const fl = this.floatOK;
    const t = { w, h };
    t.scene = makeTarget(gl, w, h, { float: fl, depth: true });
    if (!t.scene.ok && fl) { this.floatOK = false; freeTarget(gl, t.scene); t.scene = makeTarget(gl, w, h, { depth: true }); }
    // MSAA
    t.ms = false;
    if (this.quality >= 2) {
      try {
        const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
        const msfb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, msfb);
        const msrb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, msrb);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, this.floatOK ? gl.RGBA16F : gl.RGBA8, w, h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, msrb);
        const msdb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, msdb);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, msdb);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) { t.scene.msfb = msfb; t.scene.msrb = msrb; t.scene.msdb = msdb; t.ms = true; }
        else { gl.deleteFramebuffer(msfb); gl.deleteRenderbuffer(msrb); gl.deleteRenderbuffer(msdb); }
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      } catch (e) { t.ms = false; }
    }
    t.depth = makeDepthTarget(gl, w, h);
    const fl2 = this.floatOK;
    const mk = (d, f = fl2) => makeTarget(gl, Math.max(1, w >> d), Math.max(1, h >> d), { float: f });
    t.b1 = mk(1); t.b1t = mk(1); t.b2 = mk(2); t.b2t = mk(2); t.b3 = mk(3); t.b3t = mk(3);
    if (this.quality >= 2) { t.b4 = mk(4); t.b4t = mk(4); t.ao = mk(1); t.aot = mk(1); }
    if (this.quality >= 1) t.rays = mk(2, false);
    t.refr = null; t.dof = null; t.doft = null;
    this.targets = t;
  }

  beginFrame() { this.boxN = 0; this.partAddN = 0; this.partAlphaN = 0; this.decalN = 0; this.lights.length = 0; for (const q of this.meshOrder) q.n = 0; this.meshOrder.length = 0; }

  pushBox(m, r, g, b, emis = 0, flash = 0, alpha = 1, mat = -1) {
    if (this.boxN >= MAX_BOXES) return;
    const o = this.boxN++ * BOX_STRIDE, d = this.boxData;
    d.set(m, o);
    d[o + 16] = r; d[o + 17] = g; d[o + 18] = b; d[o + 19] = emis;
    d[o + 20] = flash; d[o + 21] = alpha; d[o + 22] = mat >= 0 ? TEX.matBase + mat : -1; d[o + 23] = 0;
  }
  // Einfache Box ohne Rotation (für Partikel-Würfel und Requisiten)
  pushCube(x, y, z, sx, sy, sz, r, g, b, emis = 0, rotY = 0, alpha = 1, rotX = 0, mat = -1) {
    const m = this.tmpM; M4.identity(m); M4.translate(m, x, y, z); if (rotY) M4.rotateY(m, rotY); if (rotX) M4.rotateX(m, rotX); M4.scale(m, sx, sy, sz);
    this.pushBox(m, r, g, b, emis, 0, alpha, mat);
  }
  pushParticle(x, y, z, size, r, g, b, a, additive = true, shape = 1, rot = 0) {
    if (additive) {
      if (this.partAddN >= MAX_PARTS) return;
      const o = this.partAddN++ * PART_STRIDE, d = this.partAdd;
      d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = size; d[o + 4] = r; d[o + 5] = g; d[o + 6] = b; d[o + 7] = a; d[o + 8] = shape; d[o + 9] = rot; d[o + 10] = 0; d[o + 11] = 0;
    } else {
      if (this.partAlphaN >= MAX_PARTS) return;
      const o = this.partAlphaN++ * PART_STRIDE, d = this.partAlpha;
      d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = size; d[o + 4] = r; d[o + 5] = g; d[o + 6] = b; d[o + 7] = a; d[o + 8] = shape; d[o + 9] = rot; d[o + 10] = 0; d[o + 11] = 0;
    }
  }
  // type: 0 Schatten, 1 Kreis, 2 Kegel, 3 Linie, 4 Ring, 5 Runenkreis
  pushDecal(x, y, z, radius, type, r, g, b, a, progress = 0, angle = 0, arcOrLen = 0) {
    if (this.decalN >= MAX_DECALS) return;
    const o = this.decalN++ * DECAL_STRIDE, d = this.decalData;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = radius; d[o + 4] = r; d[o + 5] = g; d[o + 6] = b; d[o + 7] = a;
    d[o + 8] = type; d[o + 9] = progress; d[o + 10] = angle; d[o + 11] = arcOrLen;
  }
  addLight(x, y, z, radius, r, g, b) { this.lights.push([x, y, z, radius, r, g, b]); }

  setLightUniforms(p, env, cam) {
    const X = this.ex, q = this.quality;
    p.v3('uSunDir', env.sunDir); p.v3('uSunCol', env.sunCol); p.v3('uSkyCol', env.skyCol); p.v3('uGroundCol', env.groundCol);
    p.v3('uFogCol', env.fogCol); p.f1('uFogDen', env.fogDen); p.f1('uFogHeight', env.fogHeight ?? -100); p.v3('uCamPos', cam.pos);
    p.v4('uFogP', X.heightFog, X.fogSun, X.heightFall, q > 0 ? X.cloudShadow : 0);
    p.v4('uCloudP', this.cloudT * 0.9, this.cloudT * 0.35, X.clouds, 0);
    p.m4('uShadowMat', this.shadowMats); p.f1('uShadowOn', this.shadowSize > 1 ? 1 : 0); p.f1('uTime', this.time); p.f1('uQ', q);
    const sz = Math.max(this.shadowSize, 1), e0 = this.cascadeExt[0], e1 = this.cascadeExt[1], nc = this.cascadeN;
    const soft0 = nc > 1 ? 0.055 : 0.075, soft1 = 0.09;
    p.v4('uShadowP', nc, soft0 / (2 * e0), soft1 / (2 * e1), q >= 2 ? 12 : 8);
    const t0 = 2 * e0 / sz, t1 = 2 * e1 / sz;
    p.v4('uShadowB', t0 * 1.6, t1 * 1.6, Math.max(0.00022, t0 * 0.9 / 180), Math.max(0.00022, t1 * 0.9 / 180));
    p.i1('uShadow', 4); p.i1('uTex', 5); p.i1('uLayerP', 6);
    p.i1('uLightN', this.lightN);
    p.v4a('uLightPos', this.lightPos); p.v4a('uLightCol', this.lightCol);
  }

  selectLights(fx, fy, fz) {
    const L = this.lights;
    L.sort((a, b) => dist2(a[0], a[2], fx, fz) - dist2(b[0], b[2], fx, fz));
    const n = Math.min(L.length, MAX_LIGHTS);
    this.lightPos.fill(0); this.lightCol.fill(0);
    for (let i = 0; i < n; i++) {
      const l = L[i];
      this.lightPos[i * 4] = l[0]; this.lightPos[i * 4 + 1] = l[1]; this.lightPos[i * 4 + 2] = l[2]; this.lightPos[i * 4 + 3] = l[3];
      this.lightCol[i * 4] = l[4]; this.lightCol[i * 4 + 1] = l[5]; this.lightCol[i * 4 + 2] = l[6];
    }
    this.lightN = n;
  }

  // ---- Schattenpass: je Kaskade orthografische Karte, nach vorn (Blickrichtung) verschoben, auf Texelraster eingerastet ----
  renderShadows(world, env, cam, focus, statics) {
    const gl = this.gl, P = this.progs;
    const sd = env.sunDir, ext = env.shadowExtent || 34, nc = this.cascadeN, size = this.shadowSize;
    const fx = cam.fwd[0], fz = cam.fwd[2], fl = Math.hypot(fx, fz) || 1;
    const V = this.shadowView;
    if (Math.abs(sd[1]) > 0.995) M4.lookAt(V, sd[0] * 80, sd[1] * 80, sd[2] * 80, 0, 0, 0, 0, 0, 1);
    else M4.lookAt(V, sd[0] * 80, sd[1] * 80, sd[2] * 80, 0, 0, 0, 0, 1, 0);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND);
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 4);
    gl.viewport(0, 0, size, size);
    for (let c = 0; c < nc; c++) {
      const e = nc === 1 ? ext : (c === 0 ? Math.min(ext * 0.4, 15) : ext * 1.35);
      const shift = nc === 1 ? 0.3 : (c === 0 ? 0.38 : 0.45);
      const cx = focus[0] + fx / fl * e * shift, cy = focus[1], cz = focus[2] + fz / fl * e * shift;
      const texel = (e * 2) / size;
      const fpt = M4.transformPoint(V, cx, cy, cz);
      fpt[0] = Math.round(fpt[0] / texel) * texel; fpt[1] = Math.round(fpt[1] / texel) * texel;
      M4.ortho(this.shadowProj, fpt[0] - e, fpt[0] + e, fpt[1] - e, fpt[1] + e, -fpt[2] - 90, -fpt[2] + 90);
      M4.mul(this.shadowMatC[c], this.shadowProj, V);
      this.cascadeExt[c] = e;
      const SM = this.shadowMatC[c];
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFBs[c]);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
      P.shadowVoxel.use().m4('uViewProj', SM);
      for (const ch of world.chunks) {
        if (!ch.mesh || !ch.mesh.count) continue;
        const dx = ch.cx - cx, dz = ch.cz - cz, rr = e + ch.r + 10;
        if (dx * dx + dz * dz > rr * rr) continue;
        gl.bindVertexArray(ch.mesh.vao); gl.drawArrays(gl.TRIANGLES, 0, ch.mesh.count); this.stats.draws++;
      }
      if (this.boxN) { const pb = P.shadowBox.use(); pb.m4('uViewProj', SM); gl.bindVertexArray(this.cubeVAO); gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, this.boxN); this.stats.draws++; }
      if (this.meshOrder.length || statics.length) {
        gl.disable(gl.CULL_FACE);
        const pm = P.shadowMesh.use(); pm.m4('uViewProj', SM); pm.f1('uTime', this.time); pm.f1('uWind', this.wind * (env.wind ?? 1));
        if (statics.length) {
          this.setStaticAttribs();
          for (const st of statics) {
            if (!st || !st.count) continue;
            const dx = st.cx - cx, dz = st.cz - cz, rr = e + st.r + 10;
            if (dx * dx + dz * dz > rr * rr) continue;
            gl.bindVertexArray(st.vao); gl.drawArrays(gl.TRIANGLES, 0, st.count); this.stats.draws++;
          }
        }
        this.drawMeshInstances(false);
      }
    }
    gl.enable(gl.CULL_FACE);
    gl.disable(gl.POLYGON_OFFSET_FILL);
  }

  // world: { chunks:[{mesh, cx,cy,cz, r}], water: mesh|null, statics?: [createStatic(...)] }
  render(world, cam, env, focus) {
    const gl = this.gl, P = this.progs, q = this.quality, po = this.post;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = Math.max(1, Math.floor(this.canvas.clientWidth * dpr)), ch = Math.max(1, Math.floor(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== cw || this.canvas.height !== ch) { this.canvas.width = cw; this.canvas.height = ch; }
    const w = Math.max(1, Math.floor(cw * this.renderScale)), h = Math.max(1, Math.floor(ch * this.renderScale));
    this.ensureTargets(w, h);
    this.ensureLayerTex();
    cam.update(cw / ch);
    const X = RENV.derive(env, this.ex);
    this.cloudT = this.time * 0.012 * X.cloudSpeed;
    this.selectLights(focus[0], focus[1], focus[2]);
    this.stats.draws = 0; this.stats.boxes = this.boxN; this.stats.chunks = 0; this.stats.tris = 0;
    const statics = world.statics || [];
    const water = world.water && world.water.count ? world.water : null;
    const dof = po.dof && (po.dof.strength ?? 1) > 0 ? po.dof : null;

    // Instanzdaten hochladen
    gl.bindBuffer(gl.ARRAY_BUFFER, this.boxInst);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.boxData, 0, this.boxN * BOX_STRIDE);
    this.stats.meshes = this.uploadMeshInstances();

    // ---- Schattenpass ----
    if (this.shadowSize > 1) this.renderShadows(world, env, cam, focus, statics);

    // ---- Hauptpass: undurchsichtige Geometrie ----
    const T = this.targets;
    const sceneFB = T.ms ? T.scene.msfb : T.scene.fb;
    gl.bindFramebuffer(gl.FRAMEBUFFER, sceneFB);
    gl.viewport(0, 0, w, h);
    gl.clearColor(env.fogCol[0], env.fogCol[1], env.fogCol[2], 1);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.shadowTex);
    gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D_ARRAY, TEX.tex);
    gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, this.layerTex);
    gl.activeTexture(gl.TEXTURE0);

    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.disable(gl.BLEND);
    // Blockwelt
    const pv = P.voxel.use(); pv.m4('uViewProj', cam.viewProj); this.setLightUniforms(pv, env, cam);
    for (const c of world.chunks) {
      if (!c.mesh || !c.mesh.count) continue;
      if (!cam.sphereVisible(c.cx, c.cy, c.cz, c.r)) continue;
      gl.bindVertexArray(c.mesh.vao); gl.drawArrays(gl.TRIANGLES, 0, c.mesh.count); this.stats.draws++; this.stats.chunks++;
    }
    // Figuren / Requisiten (alte Boxen)
    if (this.boxN) {
      const pb = P.box.use(); pb.m4('uViewProj', cam.viewProj); this.setLightUniforms(pb, env, cam);
      gl.bindVertexArray(this.cubeVAO); gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, this.boxN); this.stats.draws++;
    }
    // Echte Modelle: statische Batches und Instanzen (beidseitig)
    if (this.meshOrder.length || statics.length) {
      gl.disable(gl.CULL_FACE);
      const pm = P.mesh.use(); pm.m4('uViewProj', cam.viewProj); this.setLightUniforms(pm, env, cam);
      pm.f1('uWind', this.wind * (env.wind ?? 1)); pm.f1('uMatBase', TEX.matBase);
      if (statics.length) {
        this.setStaticAttribs();
        for (const st of statics) {
          if (!st || !st.count) continue;
          if (!cam.sphereVisible(st.cx, st.cy, st.cz, st.r)) continue;
          gl.bindVertexArray(st.vao); gl.drawArrays(gl.TRIANGLES, 0, st.count); this.stats.draws++; this.stats.tris += st.count / 3;
        }
      }
      this.drawMeshInstances();
    }
    // Himmel (nur freie Pixel dank Tiefentest)
    gl.disable(gl.CULL_FACE); gl.depthMask(false);
    const sk = P.sky.use();
    sk.m4('uInvViewProj', cam.invViewProj); sk.v3('uSunDir', env.sunDir); sk.v3('uSunCol', env.sunCol);
    sk.v3('uZenith', X.zenith); sk.v3('uHorizon', X.horizon); sk.v3('uFogCol', env.fogCol); sk.f1('uStars', env.stars || 0); sk.f1('uTime', this.time);
    sk.f1('uQ', q); sk.v4('uSkyP', X.clouds, this.cloudT, X.sunSize, X.moon); sk.v4('uSkyP2', X.mountains, X.aurora, X.nebula, X.sunVis);
    sk.v3('uCloudCol', X.cloudCol); sk.v3('uAuroraCol', X.auroraCol); sk.v3('uMtnCol', X.mtnCol);
    gl.bindVertexArray(this.fsVAO); gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Tiefenkopie (für Wasser, weiche Partikel, AO, Lichtstrahlen, Tiefenunschärfe)
    const raysOn = q >= 1 && T.rays && X.godRays * (po.godRays ?? 1) > 0.001 && this.computeSunUV(cam, env);
    const aoOn = q >= 2 && T.ao && X.ao * (po.ao ?? 1) > 0.001;
    const needDepth = !!(water || q >= 1 || dof);
    if (needDepth && T.depth.ok) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, sceneFB); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.depth.fb);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, sceneFB);
    }
    const depthOK = needDepth && T.depth.ok;
    gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, depthOK ? T.depth.tex : null);
    gl.activeTexture(gl.TEXTURE0);
    // Umgebungsverdeckung (Stufe 2): halbe Auflösung, auf die undurchsichtige Szene multipliziert
    if (aoOn && depthOK) this.aoPass(T, cam, sceneFB, w, h, X.ao * (po.ao ?? 1));

    // Bodenmarkierungen
    gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    if (this.decalN) {
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-2, -4);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const pd = P.decal.use(); pd.m4('uViewProj', cam.viewProj); pd.f1('uTime', this.time);
      gl.bindVertexArray(this.decalVAO.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.decalVAO.ib); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.decalData, 0, this.decalN * DECAL_STRIDE);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.decalN); this.stats.draws++;
      gl.disable(gl.POLYGON_OFFSET_FILL);
    }
    // Wasser: Refraktion (Kopie der Szene), Tiefe aus Tiefenkopie, Himmelsspiegelung, Uferschaum
    if (water) {
      let refrOn = 0;
      if (q >= 1 && depthOK) {
        if (!T.refr) T.refr = makeTarget(gl, w, h, { float: this.floatOK });
        if (T.refr.ok) {
          gl.bindFramebuffer(gl.READ_FRAMEBUFFER, sceneFB); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.refr.fb);
          gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
          gl.bindFramebuffer(gl.FRAMEBUFFER, sceneFB);
          refrOn = 1;
        }
      }
      gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, refrOn ? T.refr.tex : null); gl.activeTexture(gl.TEXTURE0);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      const pw = P.water.use(); pw.m4('uViewProj', cam.viewProj); this.setLightUniforms(pw, env, cam);
      pw.i1('uDepthTex', 7); pw.i1('uRefr', 8);
      pw.v4('uWaterP', X.waterClarity, X.foam, refrOn, depthOK ? 1 : 0);
      pw.v2('uCamNF', cam.near, cam.far); pw.v2('uInvRes', 1 / w, 1 / h);
      pw.v3('uZenith', X.zenith); pw.v3('uHorizon', X.horizon);
      pw.v4('uWaterDeep', X.waterDeep[0], X.waterDeep[1], X.waterDeep[2], X.waterDeep[3]);
      gl.bindVertexArray(water.vao); gl.drawArrays(gl.TRIANGLES, 0, water.count); this.stats.draws++;
    }
    // Partikel (weich an Schnittkanten, wenn Tiefe vorhanden)
    const pp = P.particle.use(); pp.m4('uViewProj', cam.viewProj); pp.v3('uCamRight', cam.right); pp.v3('uCamUp', cam.up);
    pp.i1('uDepthTex', 7); pp.v4('uSoftP', depthOK && q >= 1 ? 1 : 0, cam.near, cam.far, 0);
    gl.bindVertexArray(this.partVAO.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.partVAO.ib);
    if (this.partAlphaN) {
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.partAlpha, 0, this.partAlphaN * PART_STRIDE);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.partAlphaN); this.stats.draws++;
    }
    if (this.partAddN) {
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.partAdd, 0, this.partAddN * PART_STRIDE);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.partAddN); this.stats.draws++;
    }
    gl.disable(gl.BLEND); gl.depthMask(true);
    gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE0);

    // MSAA auflösen
    if (T.ms) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.scene.msfb);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.scene.fb);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    }

    // ---- Nachbearbeitung ----
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(this.fsVAO);
    const pass = (prog, target, setup) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fb : null);
      gl.viewport(0, 0, target ? target.w : cw, target ? target.h : ch);
      prog.use(); setup(prog); gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const blur = (src, tmp, s = 1) => {
      gl.bindTexture(gl.TEXTURE_2D, src.tex); pass(P.blur, tmp, (p) => { p.i1('uTex', 0); p.v2('uDir', s, 0); });
      gl.bindTexture(gl.TEXTURE_2D, tmp.tex); pass(P.blur, src, (p) => { p.i1('uTex', 0); p.v2('uDir', 0, s); });
    };
    gl.activeTexture(gl.TEXTURE0);
    // Bloom
    const bloomOn = q > 0 && po.bloom > 0;
    if (bloomOn) {
      gl.bindTexture(gl.TEXTURE_2D, T.scene.tex);
      pass(P.bright, T.b1, (p) => { p.i1('uTex', 0); p.f1('uThreshold', po.threshold); });
      blur(T.b1, T.b1t);
      gl.bindTexture(gl.TEXTURE_2D, T.b1.tex); pass(P.copy, T.b2, (p) => p.i1('uTex', 0));
      blur(T.b2, T.b2t);
      gl.bindTexture(gl.TEXTURE_2D, T.b2.tex); pass(P.copy, T.b3, (p) => p.i1('uTex', 0));
      blur(T.b3, T.b3t);
      blur(T.b3, T.b3t);
      if (T.b4) {
        gl.bindTexture(gl.TEXTURE_2D, T.b3.tex); pass(P.copy, T.b4, (p) => p.i1('uTex', 0));
        blur(T.b4, T.b4t); blur(T.b4, T.b4t, 1.5);
      }
    }
    // Lichtstrahlen (Viertelauflösung)
    const raysStr = raysOn && depthOK ? X.godRays * (po.godRays ?? 1) * this.sunFade : 0;
    if (raysStr > 0.001) {
      gl.bindTexture(gl.TEXTURE_2D, T.depth.tex);
      pass(P.rays, T.rays, (p) => { p.i1('uDepthTex', 0); p.v2('uSunUV', this.sunUV[0], this.sunUV[1]); p.v4('uRayP', 1, 0.965, 0.85, w / h); });
    }
    // Tiefenunschärfe: halbe Auflösung, zweifach weichgezeichnet
    if (dof && depthOK) {
      if (!T.dof) { const mk = () => makeTarget(gl, Math.max(1, w >> 1), Math.max(1, h >> 1), { float: this.floatOK }); T.dof = mk(); T.doft = mk(); }
      gl.bindTexture(gl.TEXTURE_2D, T.scene.tex); pass(P.copy, T.dof, (p) => p.i1('uTex', 0));
      blur(T.dof, T.doft, 1); blur(T.dof, T.doft, 2.2);
    }
    // ---- Abschluss ----
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.scene.tex);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, T.b1.tex);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, T.b2.tex);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, T.b3.tex);
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D_ARRAY, null); gl.bindTexture(gl.TEXTURE_2D, (T.b4 || T.b3).tex);
    gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D_ARRAY, null); gl.bindTexture(gl.TEXTURE_2D, raysStr > 0.001 ? T.rays.tex : T.b2.tex);
    gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, dof && T.dof ? T.dof.tex : T.b1.tex);
    gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, T.depth.tex);
    const sharp = po.sharpen ?? (q === 1 ? 0.3 : q === 2 ? 0.15 : 0);
    const chroma = clamp((po.chroma || 0) + (po.hurt || 0) * 0.55, 0, 1.5);
    const sc = env.sunCol;
    pass(P.composite, null, (p) => {
      p.i1('uScene', 0); p.i1('uB1', 1); p.i1('uB2', 2); p.i1('uB3', 3); p.i1('uB4', 4); p.i1('uRays', 5); p.i1('uDof', 6); p.i1('uDepthTex', 7);
      p.f1('uBloom', bloomOn ? po.bloom : 0); p.f1('uExposure', po.exposure * X.exposure); p.f1('uSat', po.sat); p.f1('uVignette', po.vignette);
      p.v3('uTint', po.tint); p.f1('uHurt', po.hurt); p.f1('uGray', po.gray); p.f1('uFlash', po.flash); p.f1('uPaint', po.paint);
      p.f1('uTime', this.time); p.f1('uHdr', this.floatOK ? 1 : 0);
      p.v4('uFx', sharp, chroma, po.grain ?? 0.012, raysStr > 0.001 ? 1 : 0);
      p.v3('uRayCol', [sc[0] * raysStr, sc[1] * raysStr, sc[2] * raysStr]);
      if (dof && depthOK) p.v4('uDofP', 1, dof.focus ?? 8, dof.range ?? 6, clamp(dof.strength ?? 1, 0, 1)); else p.v4('uDofP', 0, 0, 1, 0);
      p.v2('uCamNF', cam.near, cam.far);
      if (T.b4) p.v4('uBloomW', 0.45, 0.7, 0.85, 0.6); else p.v4('uBloomW', 0.5, 0.8, 1.1, 0);
      p.v4('uGrade', X.contrast, X.gsat, X.split, X.vibrance);
      p.v3('uLift', X.lift); p.v3('uGain', X.gain); p.v3('uShTint', X.shTint); p.v3('uHiTint', X.hiTint);
    });
    for (let u = 7; u >= 1; u--) { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, null); }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindVertexArray(null);
  }

  // Bildschirmposition der Sonne (für Lichtstrahlen); false, wenn sie weit außerhalb oder hinter der Kamera liegt
  computeSunUV(cam, env) {
    const m = cam.viewProj, s = env.sunDir;
    const x = cam.pos[0] + s[0] * 1000, y = cam.pos[1] + s[1] * 1000, z = cam.pos[2] + s[2] * 1000;
    const cw = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (cw <= 0.01) return false;
    const u = ((m[0] * x + m[4] * y + m[8] * z + m[12]) / cw) * 0.5 + 0.5, v = ((m[1] * x + m[5] * y + m[9] * z + m[13]) / cw) * 0.5 + 0.5;
    const off = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5));
    this.sunFade = clamp((1.15 - off) / 0.5, 0, 1);
    this.sunUV[0] = u; this.sunUV[1] = v;
    return this.sunFade > 0.001;
  }

  // Umgebungsverdeckung: SSAO -> zwei tiefenbewusste Weichzeichner -> multiplikativ auf die Szene
  aoPass(T, cam, sceneFB, w, h, strength) {
    const gl = this.gl, P = this.progs;
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(this.fsVAO);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.depth.tex);
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.ao.fb); gl.viewport(0, 0, T.ao.w, T.ao.h);
    const ps = P.ssao.use(); ps.i1('uDepthTex', 0);
    ps.v4('uProjP', 1 / cam.proj[0], 1 / cam.proj[5], cam.near, cam.far);
    ps.v4('uAoP', 0.55, 0.85 * strength, 10, 70);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const pb = P.aoBlur.use(); pb.i1('uTex', 0);
    gl.bindTexture(gl.TEXTURE_2D, T.ao.tex); gl.bindFramebuffer(gl.FRAMEBUFFER, T.aot.fb); pb.v2('uDir', 1, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindTexture(gl.TEXTURE_2D, T.aot.tex); gl.bindFramebuffer(gl.FRAMEBUFFER, T.ao.fb); pb.v2('uDir', 0, 1); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, sceneFB); gl.viewport(0, 0, w, h);
    gl.enable(gl.BLEND); gl.blendFunc(gl.DST_COLOR, gl.ZERO); gl.depthMask(false);
    gl.bindTexture(gl.TEXTURE_2D, T.ao.tex);
    P.aoApply.use().i1('uTex', 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST);
    gl.bindTexture(gl.TEXTURE_2D, null);
  }
}
