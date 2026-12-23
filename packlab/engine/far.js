// The land beyond the recorded part: faces cut out of the world of Mojang's server (py/packlab/far.py), drawn as instances with one small picture per block side.

const SIDE = ['east', 'west', 'up', 'down', 'south', 'north'], KINDS = ['grass', 'foliage', 'birch', 'evergreen', 'dry_foliage', 'water'], TEX = 16;
export const FLAG = { leaf: 1, plant: 2 };
/** Picture of a block side in 16 x 16; alpha says how much of the biome's colour a pixel takes (plants: whether it is there). */
function tile(t, { mask, plant, tint }) {
  const out = new Uint8Array(TEX * TEX * 4), W = t.w, H = Math.min(t.w, t.h), mean = [0, 0, 0]; let n = 0; for (let i = 0; i < W * H; i++) if (t.data[i * 4 + 3] > 127) { for (let k = 0; k < 3; k++) mean[k] += t.data[i * 4 + k]; n++; } for (let k = 0; k < 3; k++) mean[k] /= n || 1;
  for (let y = 0; y < TEX; y++) for (let x = 0; x < TEX; x++) { // mean of the pixels that fall together
    const x0 = Math.floor(x * W / TEX), x1 = Math.max(x0 + 1, Math.floor((x + 1) * W / TEX)), y0 = Math.floor(y * H / TEX), y1 = Math.max(y0 + 1, Math.floor((y + 1) * H / TEX)), c = [0, 0, 0, 0]; let m = 0, k = 0;
    for (let b = y0; b < y1; b++) for (let a = x0; a < x1; a++) { const i = (b * W + a) * 4, w = mask ? 1 : +(t.data[i + 3] > 127); m += w; k++; for (let j = 0; j < 3; j++) c[j] += t.data[i + j] * w; c[3] += t.data[i + 3]; }
    const full = m / k, o = (y * TEX + x) * 4; for (let j = 0; j < 3; j++) out[o + j] = Math.min(255, ((m ? c[j] / m : 0) * full + mean[j] * (plant ? 1 : .42) * (1 - full)) * (mask ? 1 : tint?.[j] ?? 1)); out[o + 3] = mask || plant ? c[3] / k : 255; // through the holes of leaves one looks at more leaves in the shade
  }
  return out;
}
export class Far {
  static async load(stack, blocks, url, r, d, dye) {
    const f = new Far(), b = await (await fetch(url)).arrayBuffer(), n = new DataView(b).getUint32(0, true), h = f.head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), at = 4 + n, g = r.g; Object.assign(f, { r, d, side: h.reach * 2, off: [h.mid[0] + d[0], d[1], h.mid[1] + d[2]] }); // d: from the world to the scene
    const part = k => { const p = h.parts[k]; return new Uint8Array(b, at + p.start, p.count * 12); }, ids = Object.keys(h.blocks).map(Number), last = Math.max(0, ...ids), info = new Uint16Array((last + 1) * 8 * 4), layers = [], known = new Map();
    for (const id of ids) {
      const e = h.blocks[id], v = await blocks.resolve(e.id, e.states), name = e.id.replace('minecraft:', ''), leaf = /leaves/.test(name); if (!v.quads.length) continue;
      for (let s = 0; s < 7; s++) {
        const plant = s === 6, q = plant ? v.quads[0] : v.quads.find(q => q.face === SIDE[s]) || v.quads.find(q => q.n?.[1] > .5 === (s === 2)) || v.quads[0], m = q.mat, t = m.tex && await stack.rgba(m.tex), key = `${m.tex}|${m.mask}|${plant}|${m.dye ? '' : m.tint}`; let l = known.get(key);
        if (l === undefined) { known.set(key, l = layers.length); layers.push(t ? tile(t, { mask: m.mask, plant, tint: m.dye ? null : m.tint }) : new Uint8Array(TEX * TEX * 4).fill(160)); } const o = ((last + 1) * s + id) * 4; info[o] = l; info[o + 1] = m.dye ? KINDS.indexOf(m.dye) + 1 : 0; info[o + 2] = (leaf ? FLAG.leaf : 0) | (plant ? FLAG.plant : 0); info[o + 3] = v.light || 0;
      }
    }
    const tex = (kind, set) => { const t = g.createTexture(); g.bindTexture(kind, t); g.pixelStorei(g.UNPACK_ALIGNMENT, 1); set(); return t; }, P = (k, ...o) => { for (let i = 0; i < o.length; i += 2) g.texParameteri(k, o[i], o[i + 1]); };
    f.info = tex(g.TEXTURE_2D, () => { g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA16UI, last + 1, 8); g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, last + 1, 8, g.RGBA_INTEGER, g.UNSIGNED_SHORT, info); P(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.NEAREST, g.TEXTURE_MAG_FILTER, g.NEAREST); });
    f.tex = tex(g.TEXTURE_2D_ARRAY, () => { const A = g.TEXTURE_2D_ARRAY; g.texStorage3D(A, 5, g.RGBA8, TEX, TEX, Math.max(1, layers.length)); layers.forEach((l, i) => g.texSubImage3D(A, 0, 0, 0, i, TEX, TEX, 1, g.RGBA, g.UNSIGNED_BYTE, l)); g.generateMipmap(A); P(A, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR, g.TEXTURE_MAG_FILTER, g.NEAREST); });
    const B = h.parts.biome, cells = new Uint8Array(b, at + B.start, B.side * B.side), look = await dye(h.biomes); // colours of the biomes, blended by the texture filter
    f.dye = tex(g.TEXTURE_2D_ARRAY, () => { const A = g.TEXTURE_2D_ARRAY, n = B.side; g.texStorage3D(A, 1, g.RGBA8, n, n, KINDS.length); KINDS.forEach((k, i) => { const c = look.map(l => (l[k] || [1, 1, 1]).map(v => v * 255 + .5)), px = new Uint8Array(n * n * 4); for (let x = 0; x < n; x++) for (let z = 0; z < n; z++) { const v = c[cells[x * n + z]], o = (z * n + x) * 4; px[o] = v[0]; px[o + 1] = v[1]; px[o + 2] = v[2]; px[o + 3] = 255; } g.texSubImage3D(A, 0, 0, 0, i, n, n, 1, g.RGBA, g.UNSIGNED_BYTE, px); }); P(A, g.TEXTURE_MIN_FILTER, g.LINEAR, g.TEXTURE_MAG_FILTER, g.LINEAR, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); });
    const T = h.parts.heights, hs = new Int16Array(b.slice(at + T.start, at + T.start + T.side * T.side * 2)), fl = new Float32Array(T.side * T.side); for (let x = 0; x < T.side; x++) for (let z = 0; z < T.side; z++) fl[z * T.side + x] = hs[x * T.side + z] + d[1];
    f.tall = tex(g.TEXTURE_2D, () => { g.texImage2D(g.TEXTURE_2D, 0, g.R16F, T.side, T.side, 0, g.RED, g.FLOAT, fl); P(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR, g.TEXTURE_MAG_FILTER, g.LINEAR, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); }); f.tallSide = T.side;
    f.vbo = {}; f.vao = {}; f.groups = {}; for (const k of ['faces', 'sea', 'plants']) { f.vbo[k] = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, f.vbo[k]); g.bufferData(g.ARRAY_BUFFER, part(k), g.STATIC_DRAW); f.vao[k] = g.createVertexArray(); g.bindVertexArray(f.vao[k]); for (let i = 0; i < 3; i++) { g.enableVertexAttribArray(i); g.vertexAttribDivisor(i, 1); }
      f.groups[k] = h.parts[k].groups.map(([s, tx, tz, dir, start, count, y0, y1]) => { const w = 32 * s, x = tx * w + f.off[0], z = tz * w + f.off[2]; return { s, dir, start, count, lo: [x, y0 + d[1], z], hi: [x + w, y1 + d[1], z + w] }; }); }
    g.bindVertexArray(null); return f;
  }
  /** Groups in sight: inside the planes of the camera, sides that look towards it. */
  seen(kind, VP, eye, reach = 1e9) {
    const P = []; for (let i = 0; i < 3; i++) for (const s of [1, -1]) P.push([0, 1, 2, 3].map(c => VP[c * 4 + 3] + s * VP[c * 4 + i]));
    return this.groups[kind].filter(g => { const { lo, hi, dir } = g; if (eye && (dir === 0 && eye[0] < lo[0] || dir === 1 && eye[0] > hi[0] || dir === 2 && eye[1] < lo[1] || dir === 3 && eye[1] > hi[1] || dir === 4 && eye[2] < lo[2] || dir === 5 && eye[2] > hi[2])) return false;
      if (reach < 1e9) { const dx = Math.max(lo[0] - eye[0], 0, eye[0] - hi[0]), dz = Math.max(lo[2] - eye[2], 0, eye[2] - hi[2]); if (dx * dx + dz * dz > reach * reach) return false; } return P.every(p => (p[0] > 0 ? hi : lo)[0] * p[0] + (p[1] > 0 ? hi : lo)[1] * p[1] + (p[2] > 0 ? hi : lo)[2] * p[2] + p[3] > 0); });
  }
  /** u: locations of uCell and uOff of the program in use. */
  draw(kind, list, u, corners = 6) {
    const g = this.r.g; g.bindVertexArray(this.vao[kind]); g.bindBuffer(g.ARRAY_BUFFER, this.vbo[kind]); g.uniform3fv(u.uOff, this.off); let cell = 0;
    for (const { s, start, count } of list) { if (s !== cell) g.uniform1f(u.uCell, cell = s); const o = start * 12; g.vertexAttribIPointer(0, 3, g.SHORT, 12, o); g.vertexAttribIPointer(1, 1, g.UNSIGNED_SHORT, 12, o + 6); g.vertexAttribIPointer(2, 4, g.UNSIGNED_BYTE, 12, o + 8); g.drawArraysInstanced(g.TRIANGLES, 0, corners, count); } g.bindVertexArray(null);
  }
  /** Height below which the land lies in shadow, by steps that double: one texture per place of the sun. */
  horizon(prog, dir) {
    const g = this.r.g, n = this.tallSide, h = Math.hypot(dir[0], dir[2]), key = [dir[0], dir[1], dir[2]].map(v => v.toFixed(3)).join(); if (this.shade?.key === key) return this.shade.t; if (!this.pair) this.pair = [0, 1].map(() => { const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.texStorage2D(g.TEXTURE_2D, 1, g.R16F, n, n); for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v); const f = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0); return { t, f }; });
    const u = prog.u, fall = 2 * Math.max(dir[1], .01) / Math.max(h, 1e-3), dx = h > 1e-3 ? dir[0] / h : 0, dz = h > 1e-3 ? dir[2] / h : 0; g.useProgram(prog.p); g.uniform1i(u.uH, 0); g.activeTexture(g.TEXTURE0); g.disable(g.DEPTH_TEST); g.disable(g.BLEND); g.disable(g.CULL_FACE); g.viewport(0, 0, n, n); g.bindVertexArray(this.r.empty); let from = this.tall, k = 0;
    for (let i = -1, s = 1; s < n && s * fall < 400; i++, s *= i > 0 ? 2 : 1) { const to = this.pair[k]; g.bindFramebuffer(g.FRAMEBUFFER, to.f); g.bindTexture(g.TEXTURE_2D, from); g.uniform3f(u.uStep, dx * s / n, dz * s / n, s * fall); g.uniform1f(u.uKeep, i < 0 ? 0 : 1); g.drawArrays(g.TRIANGLES, 0, 3); from = to.t; k = 1 - k; } g.enable(g.DEPTH_TEST); this.shade = { key, t: from }; return from;
  }
  free() { const g = this.r.g; for (const t of [this.info, this.tex, this.dye, this.tall, ...(this.pair || []).map(p => p.t)]) g.deleteTexture(t); for (const p of this.pair || []) g.deleteFramebuffer(p.f); for (const k of ['faces', 'sea', 'plants']) { g.deleteBuffer(this.vbo[k]); g.deleteVertexArray(this.vao[k]); } }
}
export const FAR_VS = `#version 300 es
precision highp float; precision highp usampler2D; layout(location=0) in ivec3 aI; layout(location=1) in uint aB; layout(location=2) in uvec4 aE; uniform mat4 uVP; uniform vec3 uOff; uniform float uCell; uniform usampler2D uInfo; out vec3 vP; flat out vec3 vN; out vec2 vU; flat out uvec4 vI; flat out float vS;
void main(){ int d=int(aE.z),k=gl_VertexID%6; vec2 c=vec2(k==1||k==2||k==4?1.:0.,k==2||k==4||k==5?1.:0.),e=c*vec2(aE.xy)*uCell; vec3 p=vec3(aI); vI=texelFetch(uInfo,ivec2(int(aB),d),0); vS=float(aE.w)/15.; vN=vec3(0.,1.,0.);
  if(d==6){ float h=fract(sin(dot(vec2(aI.xz),vec2(12.9898,78.233)))*43758.5453),q=fract(h*57.31); vec2 a=gl_VertexID<6?c.xx:vec2(c.x,1.-c.x); p+=vec3(a.x+h*.5-.25,c.y,a.y+q*.5-.25); vU=vec2(c.x,1.-c.y); }
  else if(d<2){ p+=vec3(d==0?uCell:0.,e.y,e.x); vN=vec3(d==0?1.:-1.,0.,0.); vU=vec2(float(aI.z)+e.x,-float(aI.y)-e.y); }
  else if(d<4){ p+=vec3(e.x,d==2?uCell:0.,e.y); vN=vec3(0.,d==2?1.:-1.,0.); vU=vec2(aI.xz)+e; }
  else { p+=vec3(e.x,e.y,d==4?uCell:0.); vN=vec3(0.,0.,d==4?1.:-1.); vU=vec2(float(aI.x)+e.x,-float(aI.y)-e.y); }
  vP=p+uOff; gl_Position=uVP*vec4(vP,1.); }`;
export const FAR_DEPTH_FS = `#version 300 es
precision highp float; void main(){}`;
export const FAR_FS = `in vec3 vP; flat in vec3 vN; in vec2 vU; flat in uvec4 vI; flat in float vS; out vec4 o; uniform highp sampler2DArray uArr,uDye; uniform vec4 uLand; uniform vec3 uAmb,uSeaA; uniform float uSea,uGlow;
void main(){ vec4 t=texture(uArr,vec3(vU,float(vI.x))); bool plant=(vI.z&2u)>0u,leaf=(vI.z&1u)>0u; if(plant&&t.a<.4) discard; vec3 tint=vI.y>0u?texture(uDye,vec3((vP.xz-uLand.xy)*uLand.z,float(vI.y)-1.)).rgb:vec3(1.),alb=lin(t.rgb*mix(vec3(1.),tint,plant?1.:t.a));
  vec3 L=uDir,V=normalize(uEye-vP); float nl=max(dot(vN,L),0.),open=vS>.01?1.:0.,sh=open*shadow(vP,vN),up=max(pow(vS,1.4),.015); vec3 sun=uSun; if(vP.y<uSea){ float d=(uSea-vP.y)/max(L.y,.2); sun*=exp(-uSeaA*d); up*=exp(-.06*(uSea-vP.y)); }
  vec3 c=alb/PI*nl*sun*sh; if(leaf||plant) c+=alb*(leaf?.75:.5)*sun/PI*sh*(.35*max(dot(-vN,L),0.)+.22+.5*pow(max(dot(-V,L),0.),6.)); float nv=max(dot(vN,V),1e-3); vec3 R=reflect(-V,vN); c+=alb*(irr(vN)*1.02*up+uAmb)*.86+(.04+.14*pow(1.-nv,5.))*mix(R.y<0.?uIrD:skyCol(R),irr(vN),.62)*.62*up; c+=alb*float(vI.w)/15.*5.; o=vec4(haze(c,vP),1.); }`;
export const HORIZON_FS = `#version 300 es
precision highp float; in vec2 u; out vec4 o; uniform sampler2D uH; uniform vec3 uStep; uniform float uKeep; void main(){ vec2 q=u+uStep.xy; float a=texture(uH,u).r,b=any(lessThan(q,vec2(0.)))||any(greaterThan(q,vec2(1.)))?-1e4:texture(uH,q).r-uStep.z; o=vec4(uKeep>0.?max(a,b):b,0.,0.,1.); }`;
