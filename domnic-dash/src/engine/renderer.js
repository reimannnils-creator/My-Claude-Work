// DashGL – Renderer: Culling (mit gebogenen Hüllkugeln), Sortierung, Schatten-Pass, Szene (HDR + MSAA),
// Bloom, Composite. Keine Allokationen pro Frame (Listen/Matrizen werden wiederverwendet).
import { GLCore } from './gl.js';
import { Post } from './post.js';
import { Vector3, Vector4, Matrix4, Color, Frustum } from './math.js';
import { RenderTarget } from './texture.js';
import { disposeQueue, Geometry } from './geometry.js';
import { buildSource, prepHooks } from './material.js';
import { bend } from './bend.js';

export const QUALITY = {
  low:    { name: 'low',    pr: 0.85, post: false, shadowSize: 0,    taps: 0,  bloom: false, bloomLevels: 0, msaa: 0, tent9: false },
  medium: { name: 'medium', pr: 1.25, post: true,  shadowSize: 1024, taps: 4,  bloom: true,  bloomLevels: 5, msaa: 0, tent9: false },
  high:   { name: 'high',   pr: 1.5,  post: true,  shadowSize: 2048, taps: 8,  bloom: true,  bloomLevels: 6, msaa: 4, tent9: true },
  ultra:  { name: 'ultra',  pr: 2.0,  post: true,  shadowSize: 4096, taps: 12, bloom: true,  bloomLevels: 7, msaa: 4, tent9: true },
};

const BLEND = { none: 0, normal: 1, additive: 2, multiply: 3, premultiplied: 4 };
const SIDE = { front: 1, back: 2, double: 0 };
const tonemapJS = (x) => (x * (x + 0.1)) / (x * (x + 0.1733) + 0.2017);
const encodeJS = (x) => Math.sqrt(Math.max(0, x) / (1 + Math.max(0, x)));

// Sortierung ohne Allokation (Insertion-Sort für kleine Bereiche, sonst Quicksort in place)
function sortInPlace(a, cmp, lo = 0, hi = a.length - 1) {
  while (hi - lo > 16) {
    const mid = (lo + hi) >> 1;
    if (cmp(a[mid], a[lo]) < 0) { const t = a[mid]; a[mid] = a[lo]; a[lo] = t; }
    if (cmp(a[hi], a[lo]) < 0) { const t = a[hi]; a[hi] = a[lo]; a[lo] = t; }
    if (cmp(a[hi], a[mid]) < 0) { const t = a[hi]; a[hi] = a[mid]; a[mid] = t; }
    const pv = a[mid];
    let i = lo, j = hi;
    while (i <= j) {
      while (cmp(a[i], pv) < 0) i++;
      while (cmp(a[j], pv) > 0) j--;
      if (i <= j) { const t = a[i]; a[i] = a[j]; a[j] = t; i++; j--; }
    }
    if (j - lo < hi - i) { sortInPlace(a, cmp, lo, j); lo = i; } else { sortInPlace(a, cmp, i, hi); hi = j; }
  }
  for (let i = lo + 1; i <= hi; i++) {
    const v = a[i]; let j = i - 1;
    while (j >= lo && cmp(a[j], v) > 0) { a[j + 1] = a[j]; j--; }
    a[j + 1] = v;
  }
}
const NO_LIGHTS = [];
function sortOpaque(a, b) {
  return a.order - b.order || a.progId - b.progId || a.matId - b.matId || a.z - b.z;
}
function sortTransparent(a, b) { return a.order - b.order || b.z - a.z || a.id - b.id; }

export class Renderer {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    const forceGL1 = opts.webgl1 || (typeof window !== 'undefined' && !!window.__webgl1);
    this.core = new GLCore(canvas, { webgl1: forceGL1 });
    this.gl = this.core.gl;
    this.webglVersion = this.core.isGL2 ? 2 : 1;
    this.contextLost = false;
    this._postSettings = {
      exposure: 1, bloomStrength: 0.7, bloomThreshold: 1.6, bloomRadius: 0.75,
      saturation: 1.05, contrast: 1.04, vignette: 0.2, vignetteColor: new Color(0x000000),
      speed: 0, aberration: 0, flashColor: new Color(0xffffff), flashAlpha: 0,
      tint: new Color().setLinear(1, 1, 1), grain: 0,
    };
    this.info = { drawCalls: 0, triangles: 0, points: 0, programs: 0, textures: 0, geometries: 0, culled: 0, shadowCasters: 0 };
    this.time = 0;
    this.timeScale = 1;
    this.autoTime = true;
    this.maxPixelRatio = 2;
    this.dynamicResolution = false; // true: Auflösung bei < 50 FPS schrittweise senken (min. 60 %), bei Luft wieder heben
    this._dynScale = 1; this._dynT = 0; this._dynAvg = 1 / 60; this._dynLast = 0;
    this._t0 = typeof performance !== 'undefined' ? performance.now() : 0;
    this._frame = 0;
    this._pass = 0;
    this._cssW = canvas.clientWidth || canvas.width || 1;
    this._cssH = canvas.clientHeight || canvas.height || 1;
    this._reqPR = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    this.pixelRatio = 1;
    this.setQuality(opts.quality || 'high');
    this._post = new Post(this.core);
    this._sceneRT = new RenderTarget(1, 1, { float: true, msaa: 0, depth: true });
    this._shadowHolder = { _gpu: null };
    this._shadowTex = { isRenderTargetTexture: true, _rt: this._shadowHolder };
    this._items = [];
    this._opaque = [];
    this._transparent = [];
    this._casters = [];
    this._frustum = new Frustum();
    this._lightFrustum = new Frustum();
    this._pv = new Matrix4();
    this._mv = new Matrix4();
    this._nm = new Matrix4();
    this._v = new Vector3();
    this._v2 = new Vector3();
    this._lightView = new Matrix4();
    this._lightProj = new Matrix4();
    this._lightVP = new Matrix4();
    this._shadowMatrix = new Matrix4();
    this._bias = new Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    this._xform = new Vector4();
    this._tmpC = new Color();
    this._tmpV4 = new Vector4();
    this._tmp2 = [0, 0];
    // Globale Uniform-Werte (pro Pass aktualisiert)
    this._g = {
      viewMatrix: new Matrix4(), projectionMatrix: new Matrix4(), cameraPosition: new Vector3(), uTime: 0,
      uBend: new Vector4(), uFogColor: new Color(), uFogParams: new Vector4(0, 0, 0, 0), uExposure: 1,
      uSunDir: new Vector3(0, 1, 0), uSunColor: new Color(0, 0, 0), uHemiSky: new Color(), uHemiGround: new Color(),
      uEnvTop: new Color(), uEnvHor: new Color(), uEnvBot: new Color(), uEnvSun: new Color(), uEnvP: new Vector4(0.03, 1, 0, 0),
      uPLPos: new Float32Array(16), uPLCol: new Float32Array(16), uShadowMatrix: this._shadowMatrix, uShadowNormal: 0.04,
      uShadowP: new Vector4(), uShadowMap: this._shadowTex, uLightVP: this._lightVP, uPointScale: 1, uMaxPoint: this.core.maxPointSize,
      uResolution: [1, 1],
    };
    this._globalNames = Object.keys(this._g);
    this._shadowActive = false;
    this._ctx = { out: 0, taps: 0, packed: false, pl: false, derivatives: this.core.derivatives, instanced: false, depth: false };
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.contextLost = true; }, false);
    canvas.addEventListener('webglcontextrestored', () => { this.core._setup(); this.contextLost = false; this._ctx.derivatives = this.core.derivatives; }, false);
    this.setSize(this._cssW, this._cssH, this._reqPR);
  }

  // Nachbearbeitung: r.post.x = … oder r.post = { … } (wird zusammengeführt, Farben dürfen Hex/CSS sein)
  get post() { return this._postSettings; }
  set post(v) {
    const p = this._postSettings;
    for (const k in v) {
      const x = v[k];
      if (p[k] instanceof Color) { if (x instanceof Color) p[k].copy(x); else if (x !== undefined && x !== null) p[k].set(x); }
      else if (x !== undefined) p[k] = x;
    }
  }

  // ---------------------------------------------------------------- Größe & Qualität
  setSize(cssW, cssH, pixelRatio) {
    this._cssW = Math.max(1, cssW); this._cssH = Math.max(1, cssH);
    if (pixelRatio !== undefined) this._reqPR = pixelRatio;
    const pr = Math.min(this._reqPR, this.q.pr, this.maxPixelRatio) * (this.dynamicResolution ? this._dynScale : 1);
    this.pixelRatio = pr;
    const w = Math.max(1, Math.round(this._cssW * pr)), h = Math.max(1, Math.round(this._cssH * pr));
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
    return this;
  }
  setPixelRatio(pr) { return this.setSize(this._cssW, this._cssH, pr); }
  get width() { return this.canvas.width; }
  get height() { return this.canvas.height; }
  setQuality(name) {
    this.quality = QUALITY[name] ? name : 'high';
    this.q = QUALITY[this.quality];
    if (this._cssW) this.setSize(this._cssW, this._cssH);
    return this;
  }

  // ---------------------------------------------------------------- Programme
  _program(mat, variant) {
    // variant: 0 normal, 1 instanziert, 2 Tiefe, 3 Tiefe instanziert
    const core = this.core, ctx = this._ctx;
    const bits = mat._bits(ctx);
    const depth = variant >= 2;
    const skey = depth ? (ctx.packed ? 1 : 0) : ctx.out | (ctx.taps << 2) | (ctx.packed ? 64 : 0) | (ctx.pl ? 128 : 0);
    let s = mat._slots[variant];
    if (s && s.bits === bits && s.skey === skey && s.ver === mat._ver && s.prog.gen === core.gen) return s.prog;
    const c = { out: ctx.out, taps: mat.isLitMaterial ? ctx.taps : 0, packed: ctx.packed, pl: ctx.pl, derivatives: ctx.derivatives, instanced: variant === 1 || variant === 3, depth };
    const src = buildSource(mat, bits, c);
    const prog = core.getProgram(src.vs + '\u0000' + src.fs, () => src);
    if (!prog.globals) {
      prog.globals = [];
      for (const name of this._globalNames) { const r = prog.uniforms.get(name); if (r) prog.globals.push(r); }
    }
    mat._slots[variant] = { bits, skey, ver: mat._ver, prog };
    return prog;
  }

  // ---------------------------------------------------------------- Frame-Vorbereitung
  _setupScene(scene, camera, outMode, w, h) {
    const g = this._g, ctx = this._ctx;
    if (this.autoTime) this.time = ((typeof performance !== 'undefined' ? performance.now() : 0) - this._t0) / 1000 * this.timeScale;
    g.uTime = this.time;
    g.viewMatrix.copy(camera.viewMatrix);
    g.projectionMatrix.copy(camera.projectionMatrix);
    g.cameraPosition.setFromMatrixPosition(camera.matrixWorld);
    g.uBend.set(bend.h, bend.v, bend.refZ, bend.start);
    g.uExposure = this.post.exposure;
    g.uPointScale = h * camera.projectionMatrix.elements[5] * 0.5;
    g.uResolution[0] = w; g.uResolution[1] = h;
    g.uMaxPoint = Math.min(this.core.maxPointSize, Math.max(16, h * 0.25));
    // Nebel
    const f = scene.fog;
    if (f && f.color) {
      g.uFogColor.copy(f.color instanceof Color ? f.color : this._tmpC.set(f.color));
      if (f.density !== undefined) g.uFogParams.set(0, 0, f.density, 2);
      else g.uFogParams.set(f.near ?? 10, f.far ?? 100, 0, 1);
    } else g.uFogParams.set(0, 0, 0, 0);
    // Sonne
    const sun = scene.sun;
    if (sun && sun.visible !== false) {
      g.uSunDir.copy(sun.direction).normalize();
      g.uSunColor.copy(sun.color).multiplyScalar(sun.intensity);
    } else g.uSunColor.setScalar(0);
    // Hemisphäre
    const am = scene.ambient;
    if (am) { g.uHemiSky.copy(am.sky).multiplyScalar(am.intensity ?? 1); g.uHemiGround.copy(am.ground).multiplyScalar(am.intensity ?? 1); }
    else { g.uHemiSky.setScalar(0); g.uHemiGround.setScalar(0); }
    // Umgebung (Ersatz aus Hemisphäre, falls nicht gesetzt)
    const env = scene.env;
    if (env) {
      g.uEnvTop.copy(env.top); g.uEnvHor.copy(env.horizon); g.uEnvBot.copy(env.bottom);
      if (env.sunColor) g.uEnvSun.copy(env.sunColor); else if (sun) g.uEnvSun.copy(sun.color).multiplyScalar(sun.intensity * 0.5); else g.uEnvSun.setScalar(0);
      g.uEnvP.set(env.sunSize ?? 0.03, env.intensity ?? 1, 0, 0);
    } else {
      const s = am ? am.sky : this._tmpC.setScalar(0.5), gr = am ? am.ground : s;
      g.uEnvTop.copy(s); g.uEnvBot.copy(gr); g.uEnvHor.copy(s).lerp(gr, 0.5).multiplyScalar(1.3);
      if (sun) g.uEnvSun.copy(sun.color).multiplyScalar(sun.intensity * 0.5); else g.uEnvSun.setScalar(0);
      g.uEnvP.set(0.03, am ? am.intensity ?? 1 : 1, 0, 0);
    }
    // Punktlichter (Position gebogen, damit sie zur gebogenen Geometrie passen)
    const pls = scene.pointLights || NO_LIGHTS;
    let n = 0;
    for (let i = 0; i < pls.length && n < 4; i++) {
      const l = pls[i];
      if (!l || l.visible === false || l.intensity <= 0) continue;
      const v = this._v;
      if (l.parent) v.setFromMatrixPosition(l.matrixWorld); else v.copy(l.position);
      const d = Math.max(0, (bend.refZ - v.z) - bend.start);
      g.uPLPos[n * 4] = v.x + bend.h * d * d; g.uPLPos[n * 4 + 1] = v.y + bend.v * d * d; g.uPLPos[n * 4 + 2] = v.z;
      g.uPLPos[n * 4 + 3] = 1 / Math.max(0.01, l.distance || 10);
      g.uPLCol[n * 4] = l.color.r * l.intensity; g.uPLCol[n * 4 + 1] = l.color.g * l.intensity; g.uPLCol[n * 4 + 2] = l.color.b * l.intensity;
      g.uPLCol[n * 4 + 3] = 1;
      n++;
    }
    for (let i = n; i < 4; i++) g.uPLCol[i * 4 + 3] = 0;
    if (n > 0) this._hadPL = true;
    ctx.pl = !!this._hadPL;
    ctx.out = outMode;
  }

  // ---------------------------------------------------------------- Listen bauen
  _collect(scene, camera, wantShadow) {
    this._pv.multiplyMatrices(camera.projectionMatrix, camera.viewMatrix);
    this._frustum.setFromMatrix(this._pv);
    this._nItems = 0;
    this._nOp = 0; this._nTr = 0; this._nCa = 0; // Listen behalten ihren Speicher (kein length = 0)
    this.info.culled = 0;
    this._ve = camera.viewMatrix.elements;
    this._bendK = Math.sqrt(bend.h * bend.h + bend.v * bend.v);
    this._wantShadow = wantShadow;
    this._walk(scene);
  }
  _walk(node) {
    if (!node.visible) return;
    const geo = node.geometry, mat = node.material;
    if (geo && mat && mat.visible !== false && (node.isMesh || node.isPoints)) this._consider(node, geo, mat);
    const c = node.children;
    for (let i = 0; i < c.length; i++) this._walk(c[i]);
  }
  _consider(node, geo, mat) {
    if (node.isInstancedMesh && node.count <= 0) return;
    const e = node.matrixWorld.elements;
    let cx, cy, cz, r, cull = node.frustumCulled;
    const bs = node.isInstancedMesh ? node.boundingSphere : (geo.boundingSphere || (geo.attributes.position ? geo.computeBounds().boundingSphere : null));
    if (bs) {
      const c = bs.center;
      cx = e[0] * c.x + e[4] * c.y + e[8] * c.z + e[12];
      cy = e[1] * c.x + e[5] * c.y + e[9] * c.z + e[13];
      cz = e[2] * c.x + e[6] * c.y + e[10] * c.z + e[14];
      r = bs.radius * node.matrixWorld.getMaxScaleOnAxis();
    } else { cx = e[12]; cy = e[13]; cz = e[14]; r = 0; cull = false; }
    // Schattenwerfer (ungebogen, gegen das Licht-Volumen geprüft)
    if (this._wantShadow && node.castShadow && !node.isPoints && mat.colorWrite !== false && !(mat.isTransparent && mat.depthWrite === false)) {
      const it = this._item(node, geo, mat);
      it.cx = cx; it.cy = cy; it.cz = cz; it.r = bs ? r : -1;
      this._casters[this._nCa++] = it;
    }
    // gebogene Mitte + Ausdehnung durch Biegung
    let bx = cx, by = cy;
    const d = Math.max(0, (bend.refZ - cz) - bend.start);
    if (!(mat.noBend || (mat.userData && mat.userData.noBend))) {
      bx += bend.h * d * d; by += bend.v * d * d;
      r += this._bendK * (2 * d * r + r * r);
    }
    if (cull && !this._frustum.intersectsSphere(bx, by, cz, r)) { this.info.culled++; return; }
    const ve = this._ve;
    const vz = ve[2] * bx + ve[6] * by + ve[10] * cz + ve[14];
    const it = this._item(node, geo, mat);
    it.z = -vz;
    if (mat.isTransparent) this._transparent[this._nTr++] = it; else this._opaque[this._nOp++] = it;
  }
  _item(node, geo, mat) {
    let it = this._items[this._nItems];
    if (!it) it = this._items[this._nItems] = { node: null, geo: null, mat: null, prog: null, progId: 0, matId: 0, order: 0, z: 0, id: 0, cx: 0, cy: 0, cz: 0, r: 0 };
    this._nItems++;
    it.node = node; it.geo = geo; it.mat = mat; it.order = node.renderOrder; it.matId = mat.id; it.id = node.id;
    return it;
  }

  // ---------------------------------------------------------------- Zeichnen
  _bindMaterial(prog, mat, node) {
    const core = this.core, u = prog.uniforms;
    let r;
    if (prog.lastMat === mat && prog.lastPass === this._pass) {
      // gleiche Werte schon gesetzt – nur Texturen erneut binden (Einheiten werden geteilt)
      if (prog.samplers === undefined) prog.samplers = prog.recList.filter((rec) => rec.unit >= 0 && !this._globalNames.includes(rec.name));
      for (let i = 0; i < prog.samplers.length; i++) { const rec = prog.samplers[i]; core.setUniform(rec, this._matValue(mat, rec.name)); }
      return;
    }
    prog.lastMat = mat; prog.lastPass = this._pass;
    if (mat.isShaderMaterial) {
      const un = mat.uniforms, list = prog.recList;
      for (let i = 0; i < list.length; i++) {
        const rec = list[i], e = un[rec.name];
        if (e !== undefined && !this._isGlobal(rec.name)) core.setUniform(rec, e && e.value !== undefined ? e.value : e);
      }
      return;
    }
    if ((r = u.get('uColor'))) core.setUniform(r, mat.isUnlitMaterial && mat.intensity !== 1 ? this._tmpC.copy(mat.color).multiplyScalar(mat.intensity) : mat.color);
    if ((r = u.get('uOpacity'))) core.setUniform(r, mat.opacity);
    if ((r = u.get('uAlphaTest'))) core.setUniform(r, mat.alphaTest);
    if (mat.isPointsMaterial) {
      if ((r = u.get('uSize'))) core.setUniform(r, mat.size);
      if ((r = u.get('uSoft'))) core.setUniform(r, Math.max(0.01, Math.min(1, mat.softness)));
      if ((r = u.get('map'))) core.setUniform(r, mat.map);
      return;
    }
    if ((r = u.get('uEmissive'))) {
      const k = mat.isLitMaterial ? mat.emissiveIntensity : 1;
      core.setUniform(r, this._tmpC.copy(mat.emissive).multiplyScalar(k));
    }
    if ((r = u.get('uMapXform'))) {
      const t = mat.map || mat.normalMap || mat.roughnessMap || mat.emissiveMap;
      if (t) this._xform.set(t.repeat.x, t.repeat.y, t.offset.x, t.offset.y); else this._xform.set(1, 1, 0, 0);
      core.setUniform(r, this._xform);
    }
    if ((r = u.get('map'))) core.setUniform(r, mat.map);
    if (mat.isLitMaterial) {
      if ((r = u.get('uRough'))) core.setUniform(r, mat.roughness);
      if ((r = u.get('uMetal'))) core.setUniform(r, mat.metalness);
      if ((r = u.get('uEnvInt'))) core.setUniform(r, mat.envIntensity);
      if ((r = u.get('uRim')) && mat.rim) { const k = mat.rim.intensity; core.setUniform(r, this._tmpV4.set(mat.rim.color.r * k, mat.rim.color.g * k, mat.rim.color.b * k, mat.rim.power)); }
      if ((r = u.get('uCoat'))) { this._tmp2[0] = mat.clearcoat; this._tmp2[1] = mat.sheen; core.setUniform(r, this._tmp2); }
      if ((r = u.get('uNormalScale'))) core.setUniform(r, mat.normalScale);
      if ((r = u.get('emissiveMap'))) core.setUniform(r, mat.emissiveMap);
      if ((r = u.get('normalMap'))) core.setUniform(r, mat.normalMap);
      if ((r = u.get('roughnessMap'))) core.setUniform(r, mat.roughnessMap);
    }
    const h = mat.hooks;
    if (h && h.uniforms) {
      const names = prepHooks(mat).names;
      for (let i = 0; i < names.length; i++) { const e = h.uniforms[names[i]]; if (e && (r = u.get(names[i]))) core.setUniform(r, e.value); }
    }
  }
  _isGlobal(name) { return this._g[name] !== undefined || name === 'modelMatrix' || name === 'normalMatrix' || name === 'modelViewMatrix'; }
  _matValue(mat, name) {
    if (mat.isShaderMaterial) { const e = mat.uniforms[name]; return e ? e.value : null; }
    if (name === 'map' || name === 'emissiveMap' || name === 'normalMap' || name === 'roughnessMap') return mat[name];
    const h = mat.hooks; return h && h.uniforms && h.uniforms[name] ? h.uniforms[name].value : null;
  }
  _globals(prog) {
    if (prog.stamp === this._pass) return;
    prog.stamp = this._pass;
    const g = this._g, list = prog.globals;
    for (let i = 0; i < list.length; i++) this.core.setUniform(list[i], g[list[i].name]);
  }
  _state(mat, depthPass) {
    const core = this.core;
    core.setBlend(depthPass ? 0 : mat.isTransparent ? (BLEND[mat.blending] ?? 1) : 0);
    core.setDepth(mat.depthTest !== false, depthPass ? true : mat.depthWrite !== false);
    core.setCull(SIDE[mat.side] ?? 1);
    core.setPolygonOffset(!!mat.polygonOffset, mat.polygonOffsetFactor || 0, mat.polygonOffsetUnits || 0);
    core.setColorMask(depthPass ? !this._shadowDepthOnly : mat.colorWrite !== false);
  }
  _drawItem(it, prog, depthPass) {
    const core = this.core, gl = core.gl, node = it.node, mat = it.mat;
    let geo = it.geo;
    // Uint32-Indizes ohne Erweiterung: ohne Index zeichnen
    if (geo.index && geo.index.array instanceof Uint32Array && !core.uint32) geo = geo._noIdx || (geo._noIdx = geo.toNonIndexed());
    core.useProgram(prog);
    this._globals(prog);
    const u = prog.uniforms;
    let r;
    if ((r = u.get('modelMatrix'))) core.setUniform(r, node.matrixWorld);
    // gespiegelte Knoten (negative Determinante): Vorderseite im Uhrzeigersinn
    const we = node.matrixWorld.elements;
    core.setFrontFaceCW(we[0] * (we[5] * we[10] - we[6] * we[9]) - we[1] * (we[4] * we[10] - we[6] * we[8]) + we[2] * (we[4] * we[9] - we[5] * we[8]) < 0);
    if ((r = u.get('normalMatrix'))) core.setUniform(r, this._nm.makeNormalMatrix(node.matrixWorld));
    if (!depthPass) {
      if ((r = u.get('modelViewMatrix'))) core.setUniform(r, this._mv.multiplyMatrices(this._g.viewMatrix, node.matrixWorld));
      if ((r = u.get('uRecvShadow'))) core.setUniform(r, node.receiveShadow && this._shadowActive ? 1 : 0);
      this._bindMaterial(prog, mat, node);
    } else if (mat.map && mat.alphaTest > 0) {
      if ((r = u.get('map'))) core.setUniform(r, mat.map);
      if ((r = u.get('uAlphaTest'))) core.setUniform(r, mat.alphaTest);
      if ((r = u.get('uOpacity'))) core.setUniform(r, mat.opacity);
      if ((r = u.get('uMapXform'))) { const t = mat.map; core.setUniform(r, this._xform.set(t.repeat.x, t.repeat.y, t.offset.x, t.offset.y)); }
    }
    this._state(mat, depthPass);
    const im = node.isInstancedMesh ? node : null;
    core.bindGeometry(geo, prog, im);
    const mode = node.isPoints ? gl.POINTS : gl.TRIANGLES;
    const dr = geo.drawRange;
    const idx = geo.index;
    const total = idx ? idx.count : geo.vertexCount;
    const start = Math.min(dr.start, total), count = Math.min(total - start, dr.count);
    if (count <= 0) return;
    const type = idx ? (idx.array instanceof Uint32Array ? gl.UNSIGNED_INT : idx.array instanceof Uint8Array ? gl.UNSIGNED_BYTE : gl.UNSIGNED_SHORT) : 0;
    const off = idx ? start * idx.array.BYTES_PER_ELEMENT : 0;
    if (im) {
      const n = Math.min(im.count, im.maxCount);
      if (core.inst) {
        if (idx) core.inst.elements(mode, count, type, off, n); else core.inst.arrays(mode, start, count, n);
      } else {
        // ohne Instancing-Erweiterung: Instanz-Werte als konstante Attribute, einzeln zeichnen
        const a = im.instanceMatrix, c = im.instanceColor, lay = prog.layout, ias = im.instanceAttributes;
        for (let i = 0; i < n; i++) {
          const o = i * 16;
          for (let k = 0; k < 4; k++) gl.vertexAttrib4f(4 + k, a[o + k * 4], a[o + k * 4 + 1], a[o + k * 4 + 2], a[o + k * 4 + 3]);
          if (c) gl.vertexAttrib3f(8, c[i * 3], c[i * 3 + 1], c[i * 3 + 2]);
          for (let k = 0; k < lay.length; k++) {
            const ia = ias[lay[k].name];
            if (!ia || geo.attributes[lay[k].name]) continue;
            const v = ia.array, q = i * ia.itemSize, sz = ia.itemSize;
            gl.vertexAttrib4f(lay[k].loc, v[q], sz > 1 ? v[q + 1] : 0, sz > 2 ? v[q + 2] : 0, sz > 3 ? v[q + 3] : 1);
          }
          if (idx) gl.drawElements(mode, count, type, off); else gl.drawArrays(mode, start, count);
        }
        for (let k = 0; k < 4; k++) gl.vertexAttrib4f(4 + k, k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0, k === 3 ? 1 : 0);
        gl.vertexAttrib4f(8, 1, 1, 1, 1);
      }
      if (mode === gl.TRIANGLES) this.info.triangles += (count / 3) * n;
    } else {
      if (idx) gl.drawElements(mode, count, type, off); else gl.drawArrays(mode, start, count);
      if (mode === gl.TRIANGLES) this.info.triangles += count / 3; else this.info.points += count;
    }
    this.info.drawCalls++;
    if (geo._seen !== this._frame) { geo._seen = this._frame; this.info.geometries++; }
  }

  // ---------------------------------------------------------------- Schatten
  // shadow.mapSize ist die Größe bei 'high'; medium halbiert, ultra verdoppelt (Zweierpotenz, ≥ 256)
  _shadowSize(sh) {
    const base = sh.mapSize || 2048;
    const want = base * this.q.shadowSize / 2048;
    return Math.max(256, Math.min(this.core.maxTexSize, 4096, Math.pow(2, Math.round(Math.log2(want)))));
  }
  _shadowPass(scene) {
    const core = this.core, gl = core.gl, sun = scene.sun, sh = sun.shadow;
    const size = this._shadowSize(sh);
    const g = core.setupShadowRT(this._shadowHolder, size);
    this._shadowDepthOnly = !g.packed;
    this._ctx.packed = g.packed;
    // shadow.autoUpdate = false: Schattenkarte nur bei shadow.needsUpdate neu zeichnen (z. B. ruhige Menüs)
    if (sh.autoUpdate === false && !sh.needsUpdate && g.valid && this._shadowSun === sun) return;
    sh.needsUpdate = false;
    g.valid = true;
    this._shadowSun = sun;
    // Licht-Kamera: feste Drehung (nur von der Richtung abhängig), Fenster auf Texel-Raster um shadow.center
    const dir = this._v.copy(sun.direction).normalize();
    const up = Math.abs(dir.y) > 0.99 ? this._v2.set(0, 0, 1) : this._v2.set(0, 1, 0);
    const ext = sh.extent, near = sh.near ?? 0.5, far = sh.far ?? 140, dist = far * 0.5;
    const c = sh.center;
    const zero = this._zero || (this._zero = new Vector3());
    const lv = this._lightView.identity().makeLookAt(dir, zero, up).transpose();
    const ve = lv.elements;
    const lx = ve[0] * c.x + ve[4] * c.y + ve[8] * c.z, ly = ve[1] * c.x + ve[5] * c.y + ve[9] * c.z, lz = ve[2] * c.x + ve[6] * c.y + ve[10] * c.z;
    const texel = (2 * ext) / size;
    const sx = Math.round(lx / texel) * texel, sy = Math.round(ly / texel) * texel;
    const zo = lz + dist;
    this._lightProj.makeOrthographic(sx - ext, sx + ext, sy + ext, sy - ext, near - zo, far - zo);
    this._lightVP.multiplyMatrices(this._lightProj, lv);
    this._shadowMatrix.multiplyMatrices(this._bias, this._lightVP);
    this._lightFrustum.setFromMatrix(this._lightVP);
    const range = far - near;
    // radius in Texeln der Basisgröße -> gleiche Weichheit in Metern auf allen Stufen
    this._g.uShadowP.set(1 / size, (sh.bias ?? 0.02) / range, (sh.radius ?? 2) * size / (sh.mapSize || 2048), size);
    this._g.uShadowNormal = sh.normalBias ?? 0.04;
    // Zeichnen
    core.bindFramebuffer(g.fb);
    core.viewport(0, 0, size, size);
    core.setColorMask(true); core.setDepth(true, true);
    gl.clearColor(1, 1, 1, 1); gl.clearDepth(1);
    gl.clear(gl.DEPTH_BUFFER_BIT | (g.packed ? gl.COLOR_BUFFER_BIT : 0));
    this._pass++;
    let n = 0;
    const list = this._casters;
    for (let i = 0; i < this._nCa; i++) {
      const it = list[i];
      if (it.r >= 0 && !this._lightFrustum.intersectsSphere(it.cx, it.cy, it.cz, it.r)) continue;
      const prog = this._program(it.mat, it.node.isInstancedMesh ? 3 : 2);
      this._drawItem(it, prog, true);
      n++;
    }
    this.info.shadowCasters = n;
  }

  // ---------------------------------------------------------------- Hauptablauf
  _drain() {
    while (disposeQueue.length) {
      const o = disposeQueue.pop();
      if (o instanceof Geometry) this.core.deleteGeometry(o);
      else if (o.texture && o._ver !== undefined) this.core.deleteRT(o);
      else this.core.deleteTexture(o);
    }
  }

  // dynamische Auflösung anhand der Bildzeit zwischen render()-Aufrufen
  _dynamic() {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    const dt = this._dynLast ? Math.min(0.25, (now - this._dynLast) / 1000) : 1 / 60;
    this._dynLast = now;
    this._dynAvg += (dt - this._dynAvg) * 0.05;
    this._dynT += dt;
    let s = this._dynScale;
    if (this._dynAvg > 1 / 50 && this._dynT > 1.5 && s > 0.6) { s = Math.max(0.6, s * 0.9); this._dynT = 0; }
    else if (this._dynAvg < 1 / 58 && this._dynT > 3 && s < 1) { s = Math.min(1, s * 1.05); this._dynT = 0; }
    if (s !== this._dynScale) { this._dynScale = s; this.setSize(this._cssW, this._cssH); }
  }

  render(scene, camera, target = null) {
    if (this.contextLost || this.gl.isContextLost()) return;
    this._drain();
    if (this.dynamicResolution && !target && !this._outFb) this._dynamic();
    const core = this.core, gl = core.gl, q = this.q;
    this._frame++;
    this.info.drawCalls = 0; this.info.triangles = 0; this.info.points = 0; this.info.geometries = 0;
    scene.updateMatrixWorld();
    camera.updateMatrixWorld();
    const W = target ? target.width : this.canvas.width, H = target ? target.height : this.canvas.height;
    const usePost = !target && q.post;
    const outMode = target ? (target.float && core.hdr ? 0 : 2) : usePost ? (core.hdr ? 0 : 1) : 2;
    this._setupScene(scene, camera, outMode, W, H);
    // Schatten nur, wenn Stufe und Licht es wollen
    const sun = scene.sun;
    const wantShadow = q.shadowSize > 0 && sun && sun.castShadow && sun.intensity > 0 && sun.visible !== false;
    this._collect(scene, camera, wantShadow);
    this._shadowActive = false;
    this._ctx.taps = 0;
    if (wantShadow && this._nCa) {
      this._shadowPass(scene);
      this._shadowActive = true;
      this._ctx.taps = q.taps;
    }
    // Ziel
    let fbW = W, fbH = H, rtg = null;
    if (target) { rtg = core.setupRT(target); core.bindFramebuffer(rtg.drawFb); }
    else if (usePost) {
      const rt = this._outFb !== undefined && this._outFb !== null ? this._offRT : this._sceneRT;
      rt.msaa = q.msaa;
      if (rt.width !== W || rt.height !== H || rt._msaaUsed !== q.msaa) { rt.setSize(W, H); rt._ver++; rt._msaaUsed = q.msaa; }
      rtg = core.setupRT(rt);
      core.bindFramebuffer(rtg.drawFb);
    } else core.bindFramebuffer(null);
    core.viewport(0, 0, fbW, fbH);
    this._clear(scene, outMode, this._clearAlpha ?? 1);
    // Szene
    this._pass++;
    const op = this._opaque, tr = this._transparent, nOp = this._nOp, nTr = this._nTr;
    for (let i = 0; i < nOp; i++) { const it = op[i]; it.prog = this._program(it.mat, it.node.isInstancedMesh ? 1 : 0); it.progId = it.prog.id; }
    sortInPlace(op, sortOpaque, 0, nOp - 1);
    for (let i = 0; i < nOp; i++) this._drawItem(op[i], op[i].prog, false);
    if (nTr) {
      sortInPlace(tr, sortTransparent, 0, nTr - 1);
      for (let i = 0; i < nTr; i++) { const it = tr[i]; this._drawItem(it, this._program(it.mat, it.node.isInstancedMesh ? 1 : 0), false); }
    }
    core.setColorMask(true);
    core.setDepth(true, true);
    if (target) { core.resolveRT(target); this._finish(); return; }
    if (usePost) {
      const rt = this._outFb ? this._offRT : this._sceneRT;
      core.resolveRT(rt);
      let bloom = null;
      if (q.bloom && this.post.bloomStrength > 0) bloom = this._post.bloom(rt.texture, W, H, this.post, q);
      this._post.composite(rt.texture, bloom, this.post, this._outFb || null, W, H, this.time, this._clearAlpha0 ? (this._glowAlpha ? 2 : 1) : 0);
    } else this._post.overlay(this.post, W, H, this.time);
    this._finish();
  }
  _finish() {
    this.info.programs = this.core.programs.size;
    this.info.textures = this.core.stats.textures;
  }
  _clear(scene, outMode, alpha) {
    const gl = this.gl, bg = scene.background;
    let r = 0, g = 0, b = 0;
    if (bg && !this._clearAlpha0) {
      r = bg.r; g = bg.g; b = bg.b;
      if (outMode === 1) { r = encodeJS(r); g = encodeJS(g); b = encodeJS(b); }
      else if (outMode === 2) { const e = this.post.exposure, s = Color.linearToSrgb; r = s(Math.min(1, tonemapJS(r * e))); g = s(Math.min(1, tonemapJS(g * e))); b = s(Math.min(1, tonemapJS(b * e))); }
    }
    gl.clearColor(r, g, b, this._clearAlpha0 ? 0 : alpha);
    gl.clearDepth(1);
    this.core.setColorMask(true); this.core.setDepth(true, true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  }

  // Alle Programme der Szene vorab bauen (vermeidet Ruckler beim ersten Sichtbarwerden)
  // opts: { includeInvisible = true, materials: [], instanced: false }
  compile(scene, camera, opts = {}) {
    if (this.contextLost) return;
    const q = this.q, core = this.core, sun = scene.sun;
    const outMode = q.post ? (core.hdr ? 0 : 1) : 2;
    scene.updateMatrixWorld(); camera.updateMatrixWorld();
    this._setupScene(scene, camera, outMode, this.canvas.width, this.canvas.height);
    const shadows = q.shadowSize > 0 && sun && sun.castShadow;
    if (shadows) { const g = core.setupShadowRT(this._shadowHolder, this._shadowSize(sun.shadow)); this._ctx.packed = g.packed; this._ctx.taps = q.taps; }
    else this._ctx.taps = 0;
    const visit = (n) => {
      if (!n.material || !n.geometry) return;
      const inst = n.isInstancedMesh;
      this._program(n.material, inst ? 1 : 0);
      if (shadows && n.castShadow && !n.isPoints) this._program(n.material, inst ? 3 : 2);
    };
    if (opts.includeInvisible === false) scene.traverseVisible(visit); else scene.traverse(visit);
    for (const m of opts.materials || []) {
      this._program(m, opts.instanced ? 1 : 0);
      if (shadows && !m.isPointsMaterial) this._program(m, opts.instanced ? 3 : 2);
    }
    this._finish();
  }

  // Offscreen rendern und als PNG-Daten-URL liefern (z. B. Vorschaubilder)
  renderToImage(scene, camera, w, h, opts = {}) {
    if (this.contextLost) return '';
    const core = this.core, gl = core.gl;
    w = Math.max(1, w | 0); h = Math.max(1, h | 0);
    const out = this._offOut || (this._offOut = new RenderTarget(w, h, { float: false, depth: false }));
    out.setSize(w, h);
    const og = core.setupRT(out);
    this._offRT = this._offRT || new RenderTarget(w, h, { float: true, msaa: 0, depth: true });
    this._outFb = og.fb;
    this._clearAlpha0 = !!opts.transparent;
    this._glowAlpha = opts.glowAlpha !== false;
    // Bildschirm-Effekte (Speedlines, Blitz, Vignette, Körnung) gehören nicht ins Vorschaubild
    const p = this._postSettings, saved = { speed: p.speed, flashAlpha: p.flashAlpha, aberration: p.aberration, grain: p.grain, vignette: p.vignette };
    p.speed = 0; p.flashAlpha = 0; p.aberration = 0; p.grain = 0; p.vignette = 0;
    if (opts.post) this.post = opts.post;
    const real = this.canvas, q = this.q;
    this.canvas = { width: w, height: h }; // Durchlauf in Wunschgröße
    if (!q.post) this.q = QUALITY.high;
    const dyn = this.dynamicResolution; this.dynamicResolution = false;
    try { this.render(scene, camera); }
    finally {
      this.canvas = real; this.q = q; this._outFb = null; this._clearAlpha0 = false; this.dynamicResolution = dyn;
      Object.assign(p, saved);
    }
    core.bindFramebuffer(og.fb);
    const px = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    core.bindFramebuffer(null);
    const c2 = document.createElement('canvas');
    c2.width = w; c2.height = h;
    const ctx = c2.getContext('2d');
    const img = ctx.createImageData(w, h);
    const row = w * 4;
    for (let y = 0; y < h; y++) img.data.set(px.subarray((h - 1 - y) * row, (h - y) * row), y * row);
    ctx.putImageData(img, 0, 0);
    return c2.toDataURL();
  }
  get renderToDataURL() { return this.renderToImage; }

  // Kontextverlust simulieren (Tests)
  _debugLoseContext(restoreAfterMs = 300) {
    const ext = this.core.loseExt;
    if (!ext) return false;
    ext.loseContext();
    setTimeout(() => ext.restoreContext(), restoreAfterMs);
    return true;
  }

  dispose() {
    this._post.dispose();
    this.core.deleteRT(this._sceneRT);
  }
}
