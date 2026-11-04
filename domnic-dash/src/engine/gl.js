// DashGL – GL-Kern: Kontext (WebGL2 mit WebGL1-Ersatz), Erweiterungen, Zustands-Cache,
// Puffer/Texturen/Render-Ziele/Programme. Alle GPU-Objekte tragen die Kontext-Generation `gen`
// und werden nach einem Kontextverlust lazy aus den CPU-Daten neu angelegt.

export const ATTR = { position: 0, normal: 1, uv: 2, color: 3, instanceMatrix: 4, instanceColor: 8, size: 9, alpha: 10 };
const CUSTOM_BASE = 11;
const ATTR_DEFAULTS = { 1: [0, 0, 1, 0], 2: [0, 0, 0, 0], 3: [1, 1, 1, 1], 8: [1, 1, 1, 1], 9: [1, 1, 1, 1], 10: [1, 1, 1, 1] };

// GL-Konstanten (unabhängig vom Kontext-Objekt)
const C = {
  FLOAT: 0x1406, FLOAT_VEC2: 0x8B50, FLOAT_VEC3: 0x8B51, FLOAT_VEC4: 0x8B52, INT: 0x1404, BOOL: 0x8B56,
  FLOAT_MAT3: 0x8B5B, FLOAT_MAT4: 0x8B5C, SAMPLER_2D: 0x8B5E, INT_VEC2: 0x8B53, INT_VEC3: 0x8B54, INT_VEC4: 0x8B55,
};
const isPOT = (n) => (n & (n - 1)) === 0 && n > 0;
const DERIV_RE = /\b(dFdx|dFdy|fwidth)\s*\(/;

// WebGL2 kennt Ableitungen nur in GLSL ES 3.00: Quelltext (geschrieben in 1.00) automatisch übersetzen
export function toES3(src, frag) {
  let s = src.replace(/^[ \t]*#extension[^\n]*$/gm, '');
  s = s.replace(/\battribute\b/g, 'in').replace(/\bvarying\b/g, frag ? 'in' : 'out');
  s = s.replace(/\btexture2DLod\s*\(/g, 'textureLod(').replace(/\btexture2D\s*\(/g, 'texture(').replace(/\btextureCube\s*\(/g, 'texture(');
  if (frag) s = 'out highp vec4 dd_fragOut;\n' + s.replace(/\bgl_FragColor\b/g, 'dd_fragOut');
  return '#version 300 es\n' + s;
}

export class GLCore {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.opts = opts;
    this.gen = 0;
    this.lost = false;
    this.programs = new Map();
    this.programCount = 0;
    this.stats = { textures: 0, buffers: 0 };
    this._createContext();
    this._setup();
  }

  _createContext() {
    const attrs = { alpha: false, antialias: false, depth: true, stencil: false, premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' };
    let gl = null;
    if (!this.opts.webgl1) gl = this.canvas.getContext('webgl2', attrs);
    if (!gl) gl = this.canvas.getContext('webgl', attrs) || this.canvas.getContext('experimental-webgl', attrs);
    if (!gl) throw new Error('DashGL: WebGL ist nicht verfügbar');
    this.gl = gl;
    this.isGL2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
  }

  // Erweiterungen + Fähigkeiten (auch nach Wiederherstellung erneut)
  _setup() {
    const gl = this.gl;
    this.gen++;
    this.programs.clear();
    this.stats = { textures: 0, buffers: 0 };
    const off = this.opts.disableExtensions || (typeof window !== 'undefined' && window.__dglNoExt) || [];
    const ext = (n) => (off.includes(n) || off.includes('*') ? null : gl.getExtension(n));
    if (this.isGL2) {
      this.vaoApi = { create: () => gl.createVertexArray(), bind: (v) => gl.bindVertexArray(v), del: (v) => gl.deleteVertexArray(v) };
      this.inst = {
        divisor: (l, d) => gl.vertexAttribDivisor(l, d),
        elements: (m, c, t, o, n) => gl.drawElementsInstanced(m, c, t, o, n),
        arrays: (m, f, c, n) => gl.drawArraysInstanced(m, f, c, n),
      };
      this.uint32 = true;
      this.depthTex = true;
      this.colorFloat = !!ext('EXT_color_buffer_float');
      this.colorHalf = this.colorFloat || !!ext('EXT_color_buffer_half_float');
      ext('OES_texture_float_linear');
      this.maxSamples = gl.getParameter(gl.MAX_SAMPLES) || 0;
    } else {
      const v = ext('OES_vertex_array_object');
      this.vaoApi = v ? { create: () => v.createVertexArrayOES(), bind: (x) => v.bindVertexArrayOES(x), del: (x) => v.deleteVertexArrayOES(x) } : null;
      const ia = ext('ANGLE_instanced_arrays');
      this.inst = ia ? {
        divisor: (l, d) => ia.vertexAttribDivisorANGLE(l, d),
        elements: (m, c, t, o, n) => ia.drawElementsInstancedANGLE(m, c, t, o, n),
        arrays: (m, f, c, n) => ia.drawArraysInstancedANGLE(m, f, c, n),
      } : null;
      this.uint32 = !!ext('OES_element_index_uint');
      ext('OES_standard_derivatives');
      this.depthTex = !!ext('WEBGL_depth_texture');
      this.halfExt = ext('OES_texture_half_float');
      ext('OES_texture_half_float_linear');
      this.colorHalf = !!(this.halfExt && ext('EXT_color_buffer_half_float'));
      this.floatTex = !!ext('OES_texture_float');
      ext('OES_texture_float_linear');
      this.colorFloat = !!(this.floatTex && ext('WEBGL_color_buffer_float'));
      this.maxSamples = 0;
    }
    this.aniso = ext('EXT_texture_filter_anisotropic') || ext('WEBKIT_EXT_texture_filter_anisotropic');
    this.maxAniso = this.aniso ? gl.getParameter(this.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) : 1;
    this.maxAttribs = gl.getParameter(gl.MAX_VERTEX_ATTRIBS);
    // Uploads/Neuanlagen laufen auf einer eigenen Einheit, damit Sampler-Bindungen nicht überschrieben werden
    this.uploadUnit = Math.min(16, gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS)) - 1;
    this.maxTexSize = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    const ps = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE);
    this.maxPointSize = ps ? ps[1] : 64;
    this.loseExt = ext('WEBGL_lose_context');
    this._resetState();
    this.hdr = this._detectHDR();
    this.derivatives = this.isGL2 || this._testDerivatives();
    // Weiße 1×1-Ersatztextur
    this.white = this._makeTex1(255, 255, 255, 255);
    this.black = this._makeTex1(0, 0, 0, 0);
  }

  _resetState() {
    const gl = this.gl;
    this.st = { prog: null, fb: undefined, vp: [0, 0, 0, 0], blend: -1, dt: -1, dw: -1, cull: -1, po: -1, cm: -1, vao: undefined, unit: -1, cw: false };
    this.boundTex = new Array(16).fill(null);
    this.enabledAttr = new Uint8Array(32);
    this.divisors = new Uint8Array(32);
    gl.disable(gl.DITHER);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    gl.frontFace(gl.CCW);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    for (const k in ATTR_DEFAULTS) { const d = ATTR_DEFAULTS[k]; if (+k < this.maxAttribs) gl.vertexAttrib4f(+k, d[0], d[1], d[2], d[3]); }
    // Spalten der Instanz-Matrix: Einheitsmatrix als Ersatzwert
    for (let i = 0; i < 4; i++) gl.vertexAttrib4f(4 + i, i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0, i === 3 ? 1 : 0);
  }

  _detectHDR() {
    const gl = this.gl;
    const test = (internal, format, type) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, internal, 4, 4, 0, format, type, null);
      const fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.deleteTexture(t);
      gl.bindTexture(gl.TEXTURE_2D, null);
      while (gl.getError()) { /* Fehler leeren */ }
      return ok;
    };
    if (this.forceLDR) return null;
    if (this.isGL2 && this.colorHalf && test(gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT)) return { internal: gl.RGBA16F, format: gl.RGBA, type: gl.HALF_FLOAT, rb: gl.RGBA16F };
    if (!this.isGL2 && this.colorHalf && test(gl.RGBA, gl.RGBA, this.halfExt.HALF_FLOAT_OES)) return { internal: gl.RGBA, format: gl.RGBA, type: this.halfExt.HALF_FLOAT_OES, rb: 0 };
    if (!this.isGL2 && this.colorFloat && test(gl.RGBA, gl.RGBA, gl.FLOAT)) return { internal: gl.RGBA, format: gl.RGBA, type: gl.FLOAT, rb: 0 };
    return null;
  }

  _testDerivatives() {
    const gl = this.gl;
    const src = '#ifdef GL_OES_standard_derivatives\n#extension GL_OES_standard_derivatives : enable\n#endif\nprecision mediump float;\nvarying vec2 v;\nvoid main(){ gl_FragColor = vec4(dFdx(v), dFdy(v)); }';
    const s = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(s, src); gl.compileShader(s);
    const ok = !!gl.getShaderParameter(s, gl.COMPILE_STATUS);
    gl.deleteShader(s);
    return ok;
  }

  _makeTex1(r, g, b, a) {
    const gl = this.gl, t = gl.createTexture();
    this._scratchBind(t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([r, g, b, a]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    return t;
  }

  // ---------------------------------------------------------------- Zustand
  useProgram(p) { if (this.st.prog !== p) { this.gl.useProgram(p ? p.handle : null); this.st.prog = p; } }
  bindFramebuffer(fb) { if (this.st.fb !== fb) { this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, fb); this.st.fb = fb; } }
  viewport(x, y, w, h) {
    const v = this.st.vp;
    if (v[0] !== x || v[1] !== y || v[2] !== w || v[3] !== h) { this.gl.viewport(x, y, w, h); v[0] = x; v[1] = y; v[2] = w; v[3] = h; }
  }
  // 0 aus, 1 normal (Alpha), 2 additiv, 3 multiplikativ, 4 vormultipliert
  setBlend(m) {
    if (this.st.blend === m) return;
    const gl = this.gl;
    if (m === 0) gl.disable(gl.BLEND);
    else {
      if (this.st.blend <= 0) gl.enable(gl.BLEND);
      gl.blendEquation(gl.FUNC_ADD);
      if (m === 1) gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      else if (m === 2) gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE, gl.ZERO, gl.ONE);
      else if (m === 3) gl.blendFuncSeparate(gl.ZERO, gl.SRC_COLOR, gl.ZERO, gl.ONE);
      else if (m === 4) gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      else if (m === 5) gl.blendFunc(gl.ONE, gl.ONE);
    }
    this.st.blend = m;
  }
  setDepth(test, write) {
    const gl = this.gl;
    if (this.st.dt !== test) { test ? gl.enable(gl.DEPTH_TEST) : gl.disable(gl.DEPTH_TEST); this.st.dt = test; }
    if (this.st.dw !== write) { gl.depthMask(write); this.st.dw = write; }
  }
  // 0 keine, 1 Rückseiten weg, 2 Vorderseiten weg
  setCull(c) {
    if (this.st.cull === c) return;
    const gl = this.gl;
    if (c === 0) gl.disable(gl.CULL_FACE);
    else { if (this.st.cull <= 0) gl.enable(gl.CULL_FACE); gl.cullFace(c === 1 ? gl.BACK : gl.FRONT); }
    this.st.cull = c;
  }
  setPolygonOffset(on, f, u) {
    const gl = this.gl, k = on ? f * 1000 + u + 0.5 : 0;
    if (this.st.po === k) return;
    if (on) { gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(f, u); } else gl.disable(gl.POLYGON_OFFSET_FILL);
    this.st.po = k;
  }
  setColorMask(on) { if (this.st.cm !== on) { this.gl.colorMask(on, on, on, on); this.st.cm = on; } }
  bindVAO(v) { if (this.vaoApi && this.st.vao !== v) { this.vaoApi.bind(v); this.st.vao = v; } }
  activeUnit(u) { if (this.st.unit !== u) { this.gl.activeTexture(this.gl.TEXTURE0 + u); this.st.unit = u; } }
  _scratchBind(h) {
    const u = this.uploadUnit;
    this.activeUnit(u);
    this.gl.bindTexture(this.gl.TEXTURE_2D, h);
    this.boundTex[u] = h;
  }
  // Spiegelung (negative Determinante): Umlaufsinn der Vorderseite drehen
  setFrontFaceCW(cw) { if (this.st.cw !== cw) { this.gl.frontFace(cw ? this.gl.CW : this.gl.CCW); this.st.cw = cw; } }
  bindTexHandle(unit, h) {
    if (this.boundTex[unit] === h) return;
    this.activeUnit(unit);
    this.gl.bindTexture(this.gl.TEXTURE_2D, h);
    this.boundTex[unit] = h;
  }

  // ---------------------------------------------------------------- Texturen
  texHandle(tex) {
    if (!tex) return this.white;
    if (tex.isRenderTargetTexture) {
      const rt = tex._rt;
      return rt && rt._gpu && rt._gpu.gen === this.gen ? rt._gpu.tex : this.black;
    }
    let g = tex._gpu;
    if (!g || g.gen !== this.gen) { g = tex._gpu = { gen: this.gen, h: this.gl.createTexture(), ver: 0 }; this.stats.textures++; }
    if (g.ver !== tex.version && tex.source) this._uploadTex(tex, g);
    return g.h;
  }
  _uploadTex(tex, g) {
    const gl = this.gl, src = tex.source;
    this._scratchBind(g.h);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, !!tex.flipY);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!tex.premultiplyAlpha);
    const w = src.width, h = src.height;
    const fmtMap = { rgba: gl.RGBA, rgb: gl.RGB, luminance: gl.LUMINANCE, alpha: gl.ALPHA };
    let format = fmtMap[tex.format] || gl.RGBA, internal = format, type = gl.UNSIGNED_BYTE;
    if (tex.type === 'float') {
      type = gl.FLOAT;
      if (this.isGL2) {
        if (tex.format === 'luminance') { format = gl.RED; internal = gl.R32F; }
        else internal = tex.format === 'rgb' ? gl.RGB32F : gl.RGBA32F;
      }
    } else if (tex.type === 'half') {
      type = this.isGL2 ? gl.HALF_FLOAT : this.halfExt ? this.halfExt.HALF_FLOAT_OES : gl.UNSIGNED_BYTE;
      if (this.isGL2) { if (tex.format === 'luminance') { format = gl.RED; internal = gl.R16F; } else internal = tex.format === 'rgb' ? gl.RGB16F : gl.RGBA16F; }
    }
    if (src.data !== undefined) gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, src.data);
    else gl.texImage2D(gl.TEXTURE_2D, 0, internal, format, type, src);
    const pot = isPOT(w) && isPOT(h);
    const canMip = tex.mipmaps && (this.isGL2 || pot) && tex.type !== 'float';
    const wrapMap = { repeat: gl.REPEAT, clamp: gl.CLAMP_TO_EDGE, mirror: gl.MIRRORED_REPEAT };
    const wr = (m) => (!this.isGL2 && !pot ? gl.CLAMP_TO_EDGE : wrapMap[m] || gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wr(tex.wrapS));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wr(tex.wrapT));
    const near = tex.filter === 'nearest';
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, near ? gl.NEAREST : gl.LINEAR);
    if (canMip) {
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, near ? gl.NEAREST_MIPMAP_LINEAR : gl.LINEAR_MIPMAP_LINEAR);
    } else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, near ? gl.NEAREST : gl.LINEAR);
    if (this.aniso && canMip && tex.anisotropy > 1) gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(this.maxAniso, tex.anisotropy));
    g.ver = tex.version;
  }
  deleteTexture(tex) {
    if (tex._gpu && tex._gpu.gen === this.gen) { this.gl.deleteTexture(tex._gpu.h); this.stats.textures--; this.boundTex.fill(null); }
    tex._gpu = null;
  }

  // ---------------------------------------------------------------- Render-Ziele
  setupRT(rt) {
    let g = rt._gpu;
    if (g && g.gen === this.gen && g.ver === rt._ver) return g;
    const gl = this.gl;
    if (g && g.gen === this.gen) this._freeRT(g);
    g = rt._gpu = { gen: this.gen, ver: rt._ver, w: rt.width, h: rt.height };
    const hdr = rt.float ? this.hdr : null;
    g.tex = gl.createTexture();
    this._scratchBind(g.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, hdr ? hdr.internal : gl.RGBA, rt.width, rt.height, 0, gl.RGBA, hdr ? hdr.type : gl.UNSIGNED_BYTE, null);
    const lin = rt.filter !== 'nearest';
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, lin ? gl.LINEAR : gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, lin ? gl.LINEAR : gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    g.fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, g.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, g.tex, 0);
    const samples = this.isGL2 ? Math.min(rt.msaa | 0, this.maxSamples) : 0;
    if (rt.depth && samples < 2) {
      g.depth = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, g.depth);
      gl.renderbufferStorage(gl.RENDERBUFFER, this.isGL2 ? gl.DEPTH_COMPONENT24 : gl.DEPTH_COMPONENT16, rt.width, rt.height);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, g.depth);
    }
    if (samples >= 2) { // MSAA: eigener Framebuffer mit Renderbuffern, Auflösung per blitFramebuffer
      g.msfb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, g.msfb);
      g.mscol = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, g.mscol);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, hdr ? hdr.rb || gl.RGBA8 : gl.RGBA8, rt.width, rt.height);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, g.mscol);
      if (rt.depth) {
        g.msdepth = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, g.msdepth);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, rt.width, rt.height);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, g.msdepth);
      }
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        gl.deleteFramebuffer(g.msfb); gl.deleteRenderbuffer(g.mscol); if (g.msdepth) gl.deleteRenderbuffer(g.msdepth);
        g.msfb = null;
        gl.bindFramebuffer(gl.FRAMEBUFFER, g.fb);
        if (rt.depth) {
          g.depth = gl.createRenderbuffer();
          gl.bindRenderbuffer(gl.RENDERBUFFER, g.depth);
          gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, rt.width, rt.height);
          gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, g.depth);
        }
      }
    }
    g.drawFb = g.msfb || g.fb;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.st.fb = null;
    return g;
  }
  _freeRT(g) {
    const gl = this.gl;
    if (g.tex) gl.deleteTexture(g.tex);
    if (g.fb) gl.deleteFramebuffer(g.fb);
    if (g.depth) gl.deleteRenderbuffer(g.depth);
    if (g.msfb) { gl.deleteFramebuffer(g.msfb); gl.deleteRenderbuffer(g.mscol); if (g.msdepth) gl.deleteRenderbuffer(g.msdepth); }
    if (g.dtex) gl.deleteTexture(g.dtex);
    this.boundTex.fill(null);
  }
  deleteRT(rt) { if (rt._gpu && rt._gpu.gen === this.gen) this._freeRT(rt._gpu); rt._gpu = null; }
  // MSAA-Puffer in die Textur auflösen
  resolveRT(rt) {
    const g = rt._gpu;
    if (!g || !g.msfb) return;
    const gl = this.gl;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, g.msfb);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, g.fb);
    gl.blitFramebuffer(0, 0, g.w, g.h, 0, 0, g.w, g.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.st.fb = null;
  }
  // Schatten-Ziel: Tiefentextur (wo möglich) sonst RGBA8 mit gepackter Tiefe
  setupShadowRT(sh, size) {
    let g = sh._gpu;
    if (g && g.gen === this.gen && g.size === size) return g;
    const gl = this.gl;
    if (g && g.gen === this.gen) this._freeRT(g);
    g = sh._gpu = { gen: this.gen, size, packed: false };
    const mk = () => { const t = gl.createTexture(); this._scratchBind(t); return t; };
    const params = () => {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    };
    let ok = false;
    if (this.depthTex && !this.forcePackedShadow) {
      g.dtex = mk();
      if (this.isGL2) gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, size, size, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT, size, size, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
      params();
      g.fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, g.fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, g.dtex, 0);
      if (this.isGL2) { gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); }
      ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      if (!ok) { gl.deleteFramebuffer(g.fb); gl.deleteTexture(g.dtex); g.dtex = null; }
      else g.tex = g.dtex;
    }
    if (!ok) {
      g.packed = true;
      g.tex = mk();
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      params();
      g.fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, g.fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, g.tex, 0);
      g.depth = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, g.depth);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, size, size);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, g.depth);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.st.fb = null;
    return g;
  }

  // ---------------------------------------------------------------- Puffer
  uploadAttr(attr, isIndex) {
    const gl = this.gl;
    let g = attr._gpu;
    if (!g || g.gen !== this.gen) { g = attr._gpu = { gen: this.gen, buf: gl.createBuffer(), ver: -1, len: -1 }; this.stats.buffers++; }
    if (g.ver === attr.version) return g;
    const target = isIndex ? gl.ELEMENT_ARRAY_BUFFER : gl.ARRAY_BUFFER;
    if (isIndex) this.bindVAO(null);
    gl.bindBuffer(target, g.buf);
    const a = attr.array, usage = attr.usage === 'dynamic' ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW;
    const r = attr.updateRange;
    if (g.len !== a.byteLength) { gl.bufferData(target, a, usage); g.len = a.byteLength; }
    else if (r && r.count > 0) {
      if (this.isGL2) gl.bufferSubData(target, r.offset * a.BYTES_PER_ELEMENT, a, r.offset, r.count);
      else gl.bufferSubData(target, r.offset * a.BYTES_PER_ELEMENT, a.subarray(r.offset, r.offset + r.count));
    } else gl.bufferSubData(target, 0, a);
    if (r) r.count = -1;
    g.ver = attr.version;
    return g;
  }
  // Instanz-Puffer (nur geänderte Bereiche)
  uploadInstances(mesh) {
    const gl = this.gl;
    let g = mesh._gpuInst;
    if (!g || g.gen !== this.gen) { g = mesh._gpuInst = { gen: this.gen, mbuf: gl.createBuffer(), cbuf: null, ver: -1, mlen: 0, clen: 0 }; this.stats.buffers++; mesh._dirtyMin = 0; mesh._dirtyMax = mesh.maxCount - 1; mesh._cDirtyMin = 0; mesh._cDirtyMax = mesh.maxCount - 1; }
    if (g.ver === mesh._ver && !(mesh.instanceColor && !g.cbuf) && g.ia === mesh._iaStruct) return g;
    g.ia = mesh._iaStruct;
    const m = mesh.instanceMatrix;
    gl.bindBuffer(gl.ARRAY_BUFFER, g.mbuf);
    if (g.mlen !== m.byteLength) { gl.bufferData(gl.ARRAY_BUFFER, m, gl.DYNAMIC_DRAW); g.mlen = m.byteLength; }
    else {
      let lo = mesh._dirtyMin, hi = mesh._dirtyMax;
      if (hi < lo) { lo = 0; hi = mesh.count - 1; }
      if (hi >= lo) this._sub(m, lo * 16, (hi - lo + 1) * 16);
    }
    mesh._dirtyMin = Infinity; mesh._dirtyMax = -1;
    const c = mesh.instanceColor;
    if (c) {
      if (!g.cbuf) { g.cbuf = gl.createBuffer(); this.stats.buffers++; }
      gl.bindBuffer(gl.ARRAY_BUFFER, g.cbuf);
      if (g.clen !== c.byteLength) { gl.bufferData(gl.ARRAY_BUFFER, c, gl.DYNAMIC_DRAW); g.clen = c.byteLength; }
      else {
        let lo = mesh._cDirtyMin, hi = mesh._cDirtyMax;
        if (hi >= lo) this._sub(c, lo * 3, (hi - lo + 1) * 3);
      }
      mesh._cDirtyMin = Infinity; mesh._cDirtyMax = -1;
    }
    const ia = mesh.instanceAttributes;
    for (const name in ia) {
      const a = ia[name], arr = a.array;
      if (!a._gpu || a._gpu.gen !== this.gen) { a._gpu = { gen: this.gen, buf: gl.createBuffer(), len: 0 }; this.stats.buffers++; }
      gl.bindBuffer(gl.ARRAY_BUFFER, a._gpu.buf);
      if (a._gpu.len !== arr.byteLength) { gl.bufferData(gl.ARRAY_BUFFER, arr, gl.DYNAMIC_DRAW); a._gpu.len = arr.byteLength; }
      else {
        let lo = a.lo, hi = a.hi;
        if (hi < lo) { lo = 0; hi = mesh.count - 1; }
        if (hi >= lo) this._sub(arr, lo * a.itemSize, (hi - lo + 1) * a.itemSize);
      }
      a.lo = Infinity; a.hi = -1;
    }
    g.ver = mesh._ver;
    return g;
  }
  _sub(a, off, n) {
    const gl = this.gl;
    if (this.isGL2) gl.bufferSubData(gl.ARRAY_BUFFER, off * 4, a, off, n);
    else gl.bufferSubData(gl.ARRAY_BUFFER, off * 4, a.subarray(off, off + n));
  }
  deleteGeometry(geo) {
    const gl = this.gl;
    for (const k in geo.attributes) { const g = geo.attributes[k]._gpu; if (g && g.gen === this.gen) { gl.deleteBuffer(g.buf); this.stats.buffers--; } geo.attributes[k]._gpu = null; }
    if (geo.index && geo.index._gpu) { if (geo.index._gpu.gen === this.gen) { gl.deleteBuffer(geo.index._gpu.buf); this.stats.buffers--; } geo.index._gpu = null; }
    if (geo._vaos && this.vaoApi) { this.bindVAO(null); for (const v of geo._vaos.values()) if (v.gen === this.gen) this.vaoApi.del(v.vao); }
    geo._vaos = null;
  }

  // Attribute binden (VAO wenn vorhanden). holder = Geometrie oder InstancedMesh
  bindGeometry(geo, prog, imesh) {
    const gl = this.gl;
    const layout = prog.layout;
    // Puffer aktuell halten
    for (let i = 0; i < layout.length; i++) { const a = geo.attributes[layout[i].name]; if (a) this.uploadAttr(a, false); }
    if (geo.index) this.uploadAttr(geo.index, true);
    let ig = null;
    if (imesh) ig = this.uploadInstances(imesh);
    if (this.vaoApi) {
      const holder = imesh || geo;
      const cache = holder._vaos || (holder._vaos = new Map());
      let e = cache.get(prog.layoutKey);
      if (!e || e.gen !== this.gen || e.struct !== geo._struct || e.geo !== geo || (imesh && (e.hasCol !== !!ig.cbuf || e.ia !== imesh._iaStruct))) {
        if (e && e.gen === this.gen) { this.bindVAO(null); this.vaoApi.del(e.vao); }
        e = { gen: this.gen, struct: geo._struct, geo, vao: this.vaoApi.create(), hasCol: imesh ? !!ig.cbuf : false, ia: imesh ? imesh._iaStruct : 0 };
        cache.set(prog.layoutKey, e);
        this.bindVAO(e.vao);
        this._pointers(geo, layout, ig, true, imesh);
        if (geo.index) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, geo.index._gpu.buf);
      } else this.bindVAO(e.vao);
    } else {
      this._pointers(geo, layout, ig, false, imesh);
      if (geo.index) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, geo.index._gpu.buf);
    }
    return ig;
  }
  _pointers(geo, layout, ig, fresh, imesh) {
    const gl = this.gl, en = this.enabledAttr;
    const want = this._want || (this._want = new Uint8Array(32));
    want.fill(0);
    for (let i = 0; i < layout.length; i++) {
      const { name, loc } = layout[i];
      if (name === 'instanceMatrix') {
        if (!ig || !this.inst) continue;
        gl.bindBuffer(gl.ARRAY_BUFFER, ig.mbuf);
        for (let k = 0; k < 4; k++) {
          gl.enableVertexAttribArray(loc + k); want[loc + k] = 1;
          gl.vertexAttribPointer(loc + k, 4, gl.FLOAT, false, 64, k * 16);
          this.inst.divisor(loc + k, 1); this.divisors[loc + k] = 1;
        }
        continue;
      }
      if (name === 'instanceColor') {
        if (!ig || !ig.cbuf || !this.inst) continue;
        gl.bindBuffer(gl.ARRAY_BUFFER, ig.cbuf);
        gl.enableVertexAttribArray(loc); want[loc] = 1;
        gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 12, 0);
        this.inst.divisor(loc, 1); this.divisors[loc] = 1;
        continue;
      }
      const a = geo.attributes[name];
      if (!a) {
        // eigenes Instanz-Attribut (InstancedMesh.setInstanceAttribute)
        const ia = imesh && this.inst ? imesh.instanceAttributes[name] : null;
        if (!ia || !ia._gpu) continue;
        gl.bindBuffer(gl.ARRAY_BUFFER, ia._gpu.buf);
        gl.enableVertexAttribArray(loc); want[loc] = 1;
        gl.vertexAttribPointer(loc, ia.itemSize, gl.FLOAT, false, 0, 0);
        this.inst.divisor(loc, 1); this.divisors[loc] = 1;
        continue;
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, a._gpu.buf);
      const arr = a.array;
      const type = arr instanceof Float32Array ? gl.FLOAT : arr instanceof Uint8Array ? gl.UNSIGNED_BYTE : arr instanceof Int8Array ? gl.BYTE :
        arr instanceof Uint16Array ? gl.UNSIGNED_SHORT : arr instanceof Int16Array ? gl.SHORT : gl.FLOAT;
      gl.enableVertexAttribArray(loc); want[loc] = 1;
      gl.vertexAttribPointer(loc, a.itemSize, type, !!a.normalized, 0, 0);
      if (this.inst && this.divisors[loc]) { this.inst.divisor(loc, 0); this.divisors[loc] = 0; }
    }
    if (fresh) return; // neues VAO: alles startet deaktiviert
    for (let l = 0; l < 32; l++) {
      if (want[l] !== en[l]) { if (want[l]) gl.enableVertexAttribArray(l); else if (l < this.maxAttribs) gl.disableVertexAttribArray(l); en[l] = want[l]; }
      if (!want[l] && this.inst && this.divisors[l]) { this.inst.divisor(l, 0); this.divisors[l] = 0; }
    }
  }

  // ---------------------------------------------------------------- Programme
  getProgram(key, build) {
    let p = this.programs.get(key);
    if (p && p.gen === this.gen) return p;
    const src = build();
    p = this.createProgram(src.vs, src.fs, key, src.es3);
    this.programs.set(key, p);
    return p;
  }
  createProgram(vs, fs, key = '', es3 = false) {
    const gl = this.gl;
    const compile = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) {
        const log = gl.getShaderInfoLog(s);
        const lines = src.split('\n').map((l, i) => (i + 1) + ': ' + l).join('\n');
        console.error('DashGL Shader-Fehler (' + (type === gl.VERTEX_SHADER ? 'Vertex' : 'Fragment') + '):\n' + log + '\n' + lines);
        throw new Error('DashGL: Shader kompiliert nicht: ' + log);
      }
      return s;
    };
    const h = gl.createProgram();
    if (this.isGL2 && es3) { vs = toES3(vs, false); fs = toES3(fs, true); }
    const v = compile(gl.VERTEX_SHADER, vs), f = compile(gl.FRAGMENT_SHADER, fs);
    gl.attachShader(h, v); gl.attachShader(h, f);
    // Attribute fest binden (Standard-Namen fest, eigene ab CUSTOM_BASE)
    const names = [];
    const re = /\b(?:attribute|in)\s+(?:(?:highp|mediump|lowp)\s+)?(\w+)\s+(\w+)\s*;/g;
    let m;
    while ((m = re.exec(vs))) names.push([m[2], m[1]]);
    let next = CUSTOM_BASE;
    const layout = [];
    for (const [n, t] of names) {
      let loc = ATTR[n];
      if (loc === undefined) {
        const need = t === 'mat4' ? 4 : t === 'mat3' ? 3 : 1;
        if (next + need <= this.maxAttribs) { loc = next; next += need; } else loc = -1;
      }
      if (loc >= 0) gl.bindAttribLocation(h, loc, n);
      layout.push({ name: n, loc, type: t });
    }
    gl.linkProgram(h);
    if (!gl.getProgramParameter(h, gl.LINK_STATUS) && !gl.isContextLost()) {
      const log = gl.getProgramInfoLog(h);
      console.error('DashGL Link-Fehler: ' + log);
      throw new Error('DashGL: Programm linkt nicht: ' + log);
    }
    gl.deleteShader(v); gl.deleteShader(f);
    // nicht fest gebundene Attribute nachschlagen, inaktive entfernen
    const finalLayout = [];
    for (const a of layout) {
      const loc = gl.getAttribLocation(h, a.name);
      if (loc < 0) continue;
      finalLayout.push({ name: a.name, loc });
    }
    const p = { handle: h, gen: this.gen, id: ++this.programCount, key, uniforms: new Map(), layout: finalLayout, stamp: -1, matStamp: null };
    p.layoutKey = finalLayout.map((a) => a.name + ':' + a.loc).join(',');
    // Uniforms reflektieren
    this.useProgram(p);
    const n = gl.getProgramParameter(h, gl.ACTIVE_UNIFORMS);
    let unit = 0;
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(h, i);
      const name = info.name.replace(/\[0\]$/, '');
      const loc = gl.getUniformLocation(h, info.name);
      const rec = { name, loc, type: info.type, size: info.size, unit: -1, c: null };
      if (info.type === C.SAMPLER_2D) { rec.unit = unit++; gl.uniform1i(loc, rec.unit); }
      p.uniforms.set(name, rec);
    }
    p.recList = [...p.uniforms.values()];
    return p;
  }

  // Uniform setzen mit Wert-Cache (keine GL-Aufrufe bei gleichen Werten)
  setUniform(rec, v) {
    const gl = this.gl;
    switch (rec.type) {
      case C.FLOAT: {
        if (rec.size > 1) return this._setArray(rec, v, 1);
        const x = typeof v === 'number' ? v : v ? 1 : 0;
        if (rec.c !== x) { gl.uniform1f(rec.loc, x); rec.c = x; }
        return;
      }
      case C.FLOAT_VEC2: {
        if (rec.size > 1) return this._setArray(rec, v, 2);
        const x = v.x !== undefined ? v.x : v[0], y = v.y !== undefined ? v.y : v[1];
        const c = rec.c || (rec.c = new Float32Array([NaN, NaN]));
        if (c[0] !== x || c[1] !== y) { gl.uniform2f(rec.loc, x, y); c[0] = x; c[1] = y; }
        return;
      }
      case C.FLOAT_VEC3: {
        if (rec.size > 1) return this._setArray(rec, v, 3);
        let x, y, z;
        if (v.r !== undefined) { x = v.r; y = v.g; z = v.b; } else if (v.x !== undefined) { x = v.x; y = v.y; z = v.z; } else { x = v[0]; y = v[1]; z = v[2]; }
        const c = rec.c || (rec.c = new Float32Array([NaN, NaN, NaN]));
        if (c[0] !== x || c[1] !== y || c[2] !== z) { gl.uniform3f(rec.loc, x, y, z); c[0] = x; c[1] = y; c[2] = z; }
        return;
      }
      case C.FLOAT_VEC4: {
        if (rec.size > 1) return this._setArray(rec, v, 4);
        let x, y, z, w;
        if (v.x !== undefined) { x = v.x; y = v.y; z = v.z; w = v.w; } else if (v.r !== undefined) { x = v.r; y = v.g; z = v.b; w = v.a !== undefined ? v.a : 1; } else { x = v[0]; y = v[1]; z = v[2]; w = v[3]; }
        const c = rec.c || (rec.c = new Float32Array([NaN, NaN, NaN, NaN]));
        if (c[0] !== x || c[1] !== y || c[2] !== z || c[3] !== w) { gl.uniform4f(rec.loc, x, y, z, w); c[0] = x; c[1] = y; c[2] = z; c[3] = w; }
        return;
      }
      case C.FLOAT_MAT4: gl.uniformMatrix4fv(rec.loc, false, v.elements || v); return;
      case C.FLOAT_MAT3: gl.uniformMatrix3fv(rec.loc, false, v.elements || v); return;
      case C.INT: case C.BOOL: {
        const x = typeof v === 'number' ? v | 0 : v ? 1 : 0;
        if (rec.c !== x) { gl.uniform1i(rec.loc, x); rec.c = x; }
        return;
      }
      case C.SAMPLER_2D: this.bindTexHandle(rec.unit, this.texHandle(v)); return;
      default: return;
    }
  }
  _setArray(rec, v, comp) {
    const gl = this.gl;
    let arr = v;
    if (!(v instanceof Float32Array)) {
      const s = rec.scratch || (rec.scratch = new Float32Array(rec.size * comp));
      for (let i = 0; i < rec.size && i < v.length; i++) {
        const e = v[i];
        if (typeof e === 'number') s[i] = e;
        else if (comp === 2) { s[i * 2] = e.x; s[i * 2 + 1] = e.y; }
        else if (comp === 3) { s[i * 3] = e.r !== undefined ? e.r : e.x; s[i * 3 + 1] = e.r !== undefined ? e.g : e.y; s[i * 3 + 2] = e.r !== undefined ? e.b : e.z; }
        else { s[i * 4] = e.x; s[i * 4 + 1] = e.y; s[i * 4 + 2] = e.z; s[i * 4 + 3] = e.w; }
      }
      arr = s;
    }
    if (comp === 1) gl.uniform1fv(rec.loc, arr); else if (comp === 2) gl.uniform2fv(rec.loc, arr);
    else if (comp === 3) gl.uniform3fv(rec.loc, arr); else gl.uniform4fv(rec.loc, arr);
  }
}
