// DashGL – Materialien und Shader-Zusammenbau (Varianten über #define, Programme werden im Renderer gecacht).
import { Color, Vector2, Vector3, Vector4, Matrix4 } from './math.js';
import { Texture } from './texture.js';
import { PRELUDE, COMMON, OUTPUT, SURFACE_VS, SURFACE_FS, POINTS_VS, POINTS_FS, DEPTH_VS, DEPTH_FS } from './glsl.js';

let matId = 1;
const DERIV_USE = /\b(dFdx|dFdy|fwidth)\s*\(/;
const DERIV_EXT = '#ifdef GL_OES_standard_derivatives\n#extension GL_OES_standard_derivatives : enable\n#endif\n';
const toColor = (v, def) => (v === undefined || v === null ? new Color(def) : v instanceof Color ? v.clone() : new Color(v));

export class Material {
  constructor() {
    this.id = matId++;
    this.name = '';
    this.opacity = 1;
    this.transparent = false;
    this.blending = 'normal';   // 'normal' | 'additive' | 'multiply' | 'none'
    this.side = 'front';        // 'front' | 'back' | 'double'
    this.depthWrite = true;
    this.depthTest = true;
    this.colorWrite = true;
    this.fog = true;
    this.noBend = false;
    this.vertexColors = false;
    this.visible = true;
    this.polygonOffset = false;
    this.polygonOffsetFactor = 0;
    this.polygonOffsetUnits = 0;
    this.alphaTest = 0;
    this.userData = {};
    this._ver = 0;
    this._slots = [null, null, null, null]; // Programm-Cache je Variante (normal, instanziert, Tiefe, Tiefe-inst.)
    this._hookPrep = null;
  }
  setValues(p) {
    if (!p) return this;
    for (const k in p) {
      const v = p[k];
      if (v === undefined) continue;
      if (k === 'polygonOffset' && typeof v === 'object') {
        this.polygonOffset = true;
        this.polygonOffsetFactor = Array.isArray(v) ? v[0] : v.factor || 0;
        this.polygonOffsetUnits = Array.isArray(v) ? v[1] : v.units || 0;
      } else if (this[k] instanceof Color) this[k] = toColor(v);
      else if (this[k] instanceof Vector2 && typeof v === 'number') this[k].set(v, v);
      else this[k] = v;
    }
    return this;
  }
  get isTransparent() { return this.transparent || this.blending === 'additive' || this.blending === 'multiply'; }
  set needsUpdate(v) { if (v) { this._ver++; this._hookPrep = null; } }
  clone() {
    const m = new this.constructor();
    for (const k of Object.keys(this)) {
      if (k === 'id' || k === '_slots' || k === '_hookPrep') continue;
      const v = this[k];
      m[k] = v instanceof Color || v instanceof Vector2 ? v.clone() : k === 'rim' && v ? { ...v, color: v.color.clone() } : k === 'userData' ? { ...v } : v;
    }
    return m;
  }
  dispose() {}
}

// Gemeinsame Merkmal-Bits (Lit/Unlit)
const B = { MAP: 1, EMAP: 2, NMAP: 4, RMAP: 8, FLAT: 16, VCOL: 32, ATEST: 64, FOG: 128, NOBEND: 256, DOUBLE: 512, COAT: 1024, SHEEN: 2048, RIM: 4096, MSRGB: 8192, ESRGB: 16384, ADD: 32768, TRANS: 65536 };

function commonBits(m) {
  let b = 0;
  if (m.map) { b |= B.MAP; if (m.map.srgb) b |= B.MSRGB; }
  if (m.vertexColors) b |= B.VCOL;
  if (m.alphaTest > 0) b |= B.ATEST;
  if (m.fog) b |= B.FOG;
  if (m.noBend || (m.userData && m.userData.noBend)) b |= B.NOBEND;
  if (m.side === 'double') b |= B.DOUBLE;
  if (m.blending === 'additive') b |= B.ADD;
  if (m.isTransparent) b |= B.TRANS;
  return b;
}

export class LitMaterial extends Material {
  constructor(p = {}) {
    super();
    this.color = new Color(0xffffff);
    this.emissive = new Color(0x000000);
    this.emissiveIntensity = 1;
    this.roughness = 0.5;
    this.metalness = 0;
    this.map = null;
    this.emissiveMap = null;
    this.normalMap = null;
    this.normalScale = new Vector2(1, 1);
    this.roughnessMap = null;
    this.envIntensity = 1;
    this.flatShading = false;
    this.rim = null;           // { color, power, intensity }
    this.clearcoat = 0;
    this.sheen = 0;
    this.hooks = null;
    this.setValues(p);
    if (p.emissive === undefined) this.emissive.setScalar(0);
    if (this.rim) this.rim = { color: toColor(this.rim.color, 0xffffff), power: this.rim.power ?? 3, intensity: this.rim.intensity ?? 1 };
  }
  get isLitMaterial() { return true; }
  _bits(caps) {
    let b = commonBits(this);
    if (this.emissiveMap) { b |= B.EMAP; if (this.emissiveMap.srgb) b |= B.ESRGB; }
    if (this.normalMap && caps.derivatives) b |= B.NMAP;
    if (this.roughnessMap) b |= B.RMAP;
    if (this.flatShading && caps.derivatives) b |= B.FLAT;
    if (this.clearcoat > 0) b |= B.COAT;
    if (this.sheen > 0) b |= B.SHEEN;
    if (this.rim && this.rim.intensity > 0) b |= B.RIM;
    return b;
  }
}

export class UnlitMaterial extends Material {
  constructor(p = {}) {
    super();
    this.color = new Color(0xffffff);
    this.emissive = new Color(0x000000);
    this.intensity = 1;   // Helligkeits-Faktor (> 1 -> Bloom)
    this.map = null;
    this.hooks = null;
    this.setValues(p);
    if (p.emissive === undefined) this.emissive.setScalar(0);
  }
  get isUnlitMaterial() { return true; }
  _bits() { return commonBits(this); }
}

export class PointsMaterial extends Material {
  constructor(p = {}) {
    super();
    this.color = new Color(0xffffff);
    this.size = 0.2;            // Welt-Einheiten (mit sizeAttenuation) bzw. Pixel
    this.sizeAttenuation = true;
    this.map = null;
    this.softness = 0.6;
    this.transparent = true;
    this.depthWrite = false;
    this.setValues(p);
  }
  get isPointsMaterial() { return true; }
  _bits() {
    let b = commonBits(this);
    if (this.sizeAttenuation) b |= B.FLAT; // Bit wiederverwendet: ATTEN
    return b;
  }
}

export class ShaderMaterial extends Material {
  constructor(p = {}) {
    super();
    this.vertex = '';
    this.fragment = '';
    this.uniforms = {};
    this.defines = {};
    this.rawOutput = false; // true: gl_FragColor wird unverändert geschrieben (kein Tonemapping/Kodieren)
    this.lights = false;
    if (p.vertexShader !== undefined && p.vertex === undefined) p = { ...p, vertex: p.vertexShader };
    if (p.fragmentShader !== undefined && p.fragment === undefined) p = { ...p, fragment: p.fragmentShader };
    delete p.vertexShader; delete p.fragmentShader;
    this.setValues(p);
  }
  get isShaderMaterial() { return true; }
  get vertexShader() { return this.vertex; }
  set vertexShader(v) { this.vertex = v; }
  get fragmentShader() { return this.fragment; }
  set fragmentShader(v) { this.fragment = v; }
  _bits() {
    let b = 0;
    if (this.noBend || (this.userData && this.userData.noBend)) b |= B.NOBEND;
    if (this.isTransparent) b |= B.TRANS;
    if (this.blending === 'additive') b |= B.ADD;
    return b;
  }
}

// ---------------------------------------------------------------- Hooks vorbereiten
function glslType(v) {
  if (typeof v === 'number' || typeof v === 'boolean') return 'float';
  if (v instanceof Texture) return 'sampler2D';
  if (v instanceof Color || v instanceof Vector3) return 'vec3';
  if (v instanceof Vector2) return 'vec2';
  if (v instanceof Vector4) return 'vec4';
  if (v instanceof Matrix4) return 'mat4';
  if (v === null) return 'sampler2D';
  if (Array.isArray(v) || ArrayBuffer.isView(v)) {
    const f = v[0];
    if (typeof f === 'number') return 'float[' + v.length + ']';
    if (f instanceof Vector2) return 'vec2[' + v.length + ']';
    if (f instanceof Vector3 || f instanceof Color) return 'vec3[' + v.length + ']';
    if (f instanceof Vector4) return 'vec4[' + v.length + ']';
  }
  return 'float';
}
function declared(src, name) { return new RegExp('\\b(uniform|attribute|varying)\\s+\\w+\\s+\\w*\\s*' + name + '\\b').test(src) || new RegExp('\\buniform\\s+\\w+\\s+' + name + '\\b').test(src); }
function uniformDecls(uniforms, src) {
  let out = '';
  for (const name in uniforms || {}) {
    if (declared(src, name)) continue;
    const t = glslType(uniforms[name] && uniforms[name].value);
    const m = /^(\w+)\[(\d+)\]$/.exec(t);
    out += m ? `uniform ${m[1]} ${name}[${m[2]}];\n` : `uniform ${t} ${name};\n`;
  }
  return out;
}
let hookIds = new Map();
export function prepHooks(mat) {
  if (mat._hookPrep) return mat._hookPrep;
  const h = mat.hooks;
  if (!h) return (mat._hookPrep = { id: 0, vh: '', v: '', fh: '', f: '', fe: '', world: false, obj: false, names: [] });
  const vh = h.vertexHead || '', v = h.vertex || '', fh = h.fragmentHead || '', f = h.fragment || '', fe = h.fragmentEnd || '';
  const all = vh + v + fh + f + fe;
  const decl = uniformDecls(h.uniforms, all);
  const key = decl + '\u0001' + all;
  let id = hookIds.get(key);
  if (!id) { id = hookIds.size + 1; hookIds.set(key, id); }
  return (mat._hookPrep = {
    id, vh: decl + vh, v, fh: decl + fh, f, fe,
    world: /\bvWorldPos\b/.test(all), obj: /\bvObj(Pos|Normal)\b/.test(all), names: Object.keys(h.uniforms || {}),
  });
}

// ---------------------------------------------------------------- Quelltext-Zusammenbau
function defs(list) { return list.filter(Boolean).map((d) => '#define ' + d + '\n').join(''); }

/**
 * Baut Vertex-/Fragment-Quelltext für ein Material.
 * ctx = { out (0|1|2), taps, packed, pl, derivatives, instanced, depth }
 */
export function buildSource(mat, bits, ctx) {
  const inst = ctx.instanced ? 'INSTANCED' : null;
  if (ctx.depth) {
    const hk = mat.hooks && (mat.isLitMaterial || mat.isUnlitMaterial) ? prepHooks(mat) : null;
    const alphaMap = mat.map && mat.alphaTest > 0 && !mat.isShaderMaterial;
    // Standard-Matrizen nur deklarieren, wenn die Hooks sie nicht selbst deklarieren (keine Doppeldeklaration)
    const head = hk ? hk.vh : '';
    let std = '';
    for (const n of ['viewMatrix', 'projectionMatrix', 'normalMatrix']) if (!declared(head, n)) std += 'uniform mat4 ' + n + ';\n';
    const d = defs([inst, alphaMap && 'USE_ALPHAMAP', ctx.packed && 'SHADOW_PACKED', 'DASHGL_DEPTH 1', /projectionMatrix/.test(std) && 'DASHGL_HAS_PROJ 1']);
    let vs = d + PRELUDE + DEPTH_VS, fs = d + PRELUDE + DEPTH_FS;
    vs = vs.replace('/*DEPTH_STD*/', std).replace('/*HOOK_VERTEX_HEAD*/', head).replace('/*HOOK_VERTEX*/', hk ? hk.v : '');
    return { vs, fs };
  }
  if (mat.isShaderMaterial) return buildShaderMaterial(mat, bits, ctx);
  if (mat.isPointsMaterial) {
    const d = defs([
      'DD_OUT ' + ctx.out, bits & B.MAP && 'USE_MAP', bits & B.MSRGB && 'MAP_SRGB', bits & B.FOG && 'USE_FOG',
      bits & B.NOBEND && 'NO_BEND', bits & B.ADD && 'ADDITIVE', bits & B.FLAT && 'ATTEN',
    ]);
    return { vs: d + PRELUDE + POINTS_VS, fs: d + PRELUDE + POINTS_FS };
  }
  const lit = !!mat.isLitMaterial;
  const hk = prepHooks(mat);
  const hookDeriv = ctx.derivatives && DERIV_USE.test(hk.fh + hk.f + hk.fe);
  const d = defs([
    'DD_OUT ' + ctx.out, lit && 'LIT', inst, 'DASHGL_HAS_PROJ 1', ctx.derivatives && 'DASHGL_DERIVATIVES 1',
    bits & B.MAP && 'USE_MAP', bits & B.MSRGB && 'MAP_SRGB', bits & B.EMAP && 'USE_EMISSIVEMAP', bits & B.ESRGB && 'EMAP_SRGB',
    bits & B.NMAP && 'USE_NORMALMAP', bits & B.RMAP && 'USE_ROUGHMAP', bits & B.FLAT && 'USE_FLAT',
    bits & B.VCOL && 'USE_VCOLOR', bits & B.ATEST && 'USE_ALPHATEST', bits & B.FOG && 'USE_FOG', bits & B.NOBEND && 'NO_BEND',
    bits & B.DOUBLE && 'DOUBLE_SIDED', bits & B.COAT && 'USE_CLEARCOAT', bits & B.SHEEN && 'USE_SHEEN', bits & B.RIM && 'USE_RIM',
    bits & B.ADD && 'ADDITIVE', bits & B.TRANS && 'TRANSPARENT',
    lit && ctx.taps > 0 && 'USE_SHADOW', lit && ctx.taps > 0 && 'SHADOW_TAPS ' + ctx.taps, lit && ctx.packed && 'SHADOW_PACKED',
    lit && ctx.pl && 'USE_POINTLIGHTS', hk.world && 'NEED_WORLDPOS', hk.obj && 'NEED_OBJ',
  ]);
  const vs = d + PRELUDE + SURFACE_VS.replace('/*HOOK_VERTEX_HEAD*/', hk.vh).replace('/*HOOK_VERTEX*/', hk.v);
  const fs = (ctx.derivatives ? DERIV_EXT : '') + d + PRELUDE +
    SURFACE_FS.replace('/*HOOK_FRAGMENT_HEAD*/', hk.fh).replace('/*HOOK_FRAGMENT*/', hk.f).replace('/*HOOK_FRAGMENT_END*/', hk.fe);
  return { vs, fs, es3: !!(bits & (B.NMAP | B.FLAT)) || hookDeriv };
}

// Eigene Shader: Standard-Attribute/Uniforms ergänzen (sofern nicht selbst deklariert), Ausgabe einhüllen
const AUTO_VS = [
  ['attribute', 'vec3', 'position'], ['attribute', 'vec3', 'normal'], ['attribute', 'vec2', 'uv'], ['attribute', 'vec3', 'color'],
  ['uniform', 'mat4', 'modelMatrix'], ['uniform', 'mat4', 'viewMatrix'], ['uniform', 'mat4', 'projectionMatrix'],
  ['uniform', 'mat4', 'modelViewMatrix'], ['uniform', 'mat4', 'normalMatrix'], ['uniform', 'vec3', 'cameraPosition'], ['uniform', 'float', 'uTime'],
];
const AUTO_FS = [['uniform', 'vec3', 'cameraPosition'], ['uniform', 'float', 'uTime']];
function autoDecl(list, src) {
  let out = '';
  for (const [q, t, n] of list) if (!new RegExp('\\b' + q + '\\s+(?:(?:highp|mediump|lowp)\\s+)?\\w+\\s+' + n + '\\b').test(src)) out += `${q} ${t} ${n};\n`;
  return out;
}
const stripPrecision = (s) => s.replace(/^\s*precision\s+\w+\s+(float|int)\s*;\s*$/gm, '');

function buildShaderMaterial(mat, bits, ctx) {
  const userDefs = Object.entries(mat.defines || {}).map(([k, v]) => (v === true || v === '' ? k : v === false ? null : k + ' ' + v));
  const d = defs(['DD_OUT ' + ctx.out, ctx.instanced && 'INSTANCED', bits & B.NOBEND && 'NO_BEND', bits & B.ADD && 'ADDITIVE', ctx.derivatives && 'DASHGL_DERIVATIVES 1', ...userDefs]);
  let v = stripPrecision(mat.vertex), f = stripPrecision(mat.fragment);
  let vInst = '';
  if (ctx.instanced) {
    if (!/attribute\s+mat4\s+instanceMatrix/.test(v)) vInst += 'attribute mat4 instanceMatrix;\n';
    if (!/attribute\s+vec3\s+instanceColor/.test(v)) vInst += 'attribute vec3 instanceColor;\n';
  }
  const vs = d + PRELUDE + autoDecl(AUTO_VS, v) + vInst + v;
  let fs;
  if (mat.rawOutput) fs = (ctx.derivatives ? DERIV_EXT : '') + d + PRELUDE + autoDecl(AUTO_FS, f) + f;
  else {
    let body = f.replace(/\bgl_FragColor\b/g, 'dd_FragColor').replace(/\bvoid\s+main\s*\(\s*(void)?\s*\)/, 'void dd_user_main()');
    fs = (ctx.derivatives ? DERIV_EXT : '') + d + PRELUDE + autoDecl(AUTO_FS, f) + COMMON + OUTPUT +
      'vec4 dd_FragColor;\n' + body + '\nvoid main() { dd_FragColor = vec4(0.0, 0.0, 0.0, 1.0); dd_user_main(); gl_FragColor = dd_output(dd_FragColor); }\n';
  }
  return { vs, fs, es3: /\b(dFdx|dFdy|fwidth)\s*\(/.test(f) };
}

export const MATERIAL_BITS = B;
