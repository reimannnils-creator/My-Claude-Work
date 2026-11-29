/*
 * ThisTown engine - core (WebGL2, no external libraries).
 * Scene graph, procedural meshes (rounded boxes, cylinders, spheres), lighting,
 * sun shadow map, procedural sky, fog and tone mapping.
 *
 * Coordinates: Y is up, ground is the XZ plane, 1 unit = 1 Roblox stud.
 * Colours are given as hex strings (sRGB) or [r,g,b] in 0..1 (sRGB).
 */
(function (global) {
  'use strict';
  const TT = (global.TT = global.TT || {});

  // ------------------------------------------------------------------ math
  const M = (TT.M = {
    ident() { return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); },
    mul(a, b) {
      const o = new Float32Array(16);
      for (let c = 0; c < 4; c++)
        for (let r = 0; r < 4; r++) {
          let s = 0;
          for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
          o[c * 4 + r] = s;
        }
      return o;
    },
    translate(x, y, z) { const m = M.ident(); m[12] = x; m[13] = y; m[14] = z; return m; },
    scale(s) { const m = M.ident(); m[0] = s; m[5] = s; m[10] = s; return m; },
    rotX(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); },
    rotY(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); },
    rotZ(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); },
    // T * Ry(yaw) * Rx(pitch) * Rz(roll) * S
    trs(p, yaw, pitch, roll, s) {
      let m = M.mul(M.rotY(yaw || 0), M.mul(M.rotX(pitch || 0), M.rotZ(roll || 0)));
      if (Array.isArray(s)) { for (let i = 0; i < 3; i++) { m[i] *= s[0]; m[4 + i] *= s[1]; m[8 + i] *= s[2]; } }
      else if (s !== undefined && s !== 1) m = M.mul(m, M.scale(s));
      m[12] = p[0]; m[13] = p[1]; m[14] = p[2];
      return m;
    },
    // inverse-transpose of the upper 3x3 (correct normals under non-uniform scale)
    normalMat(m) {
      const a = m[0], b = m[1], c = m[2], d = m[4], e = m[5], f = m[6], g = m[8], h = m[9], i = m[10];
      const A = e * i - f * h, B = f * g - d * i, C = d * h - e * g;
      let det = a * A + b * B + c * C; det = det ? 1 / det : 1;
      return new Float32Array([A * det, (c * h - b * i) * det, (b * f - c * e) * det,
        B * det, (a * i - c * g) * det, (c * d - a * f) * det,
        C * det, (b * g - a * h) * det, (a * e - b * d) * det]);
    },
    persp(fovy, aspect, n, f) {
      const t = 1 / Math.tan(fovy / 2);
      return new Float32Array([t / aspect, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0]);
    },
    ortho(l, r, b, t, n, f) {
      return new Float32Array([2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, 0, 0, -2 / (f - n), 0, -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1]);
    },
    lookAt(e, c, up) {
      let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2];
      let l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
      let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
      l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
      const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
      return new Float32Array([xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0,
        -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1]);
    },
    invert(m) {
      const a = m, o = new Float32Array(16);
      const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3], a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
      const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11], a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
      const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10;
      const b03 = a01 * a12 - a02 * a11, b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12;
      const b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30, b08 = a20 * a33 - a23 * a30;
      const b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
      let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
      if (!det) return M.ident();
      det = 1 / det;
      o[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det; o[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
      o[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det; o[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
      o[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det; o[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
      o[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det; o[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
      o[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det; o[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
      o[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det; o[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
      o[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det; o[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
      o[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det; o[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
      return o;
    },
  });

  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  TT.clamp = clamp;
  TT.lerp = lerp;

  function hex(c) {
    if (Array.isArray(c)) return c;
    let h = String(c).replace('#', '');
    if (h.length === 3) h = h.split('').map((x) => x + x).join('');
    return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255];
  }
  TT.hex = hex;

  // deterministic RNG (so every render of a story looks identical)
  TT.rng = function (seed) {
    let s = (seed >>> 0) || 1;
    return function () {
      s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
      return (s >>> 0) / 4294967296;
    };
  };

  // ------------------------------------------------------------------ meshes
  // Breakpoints along one axis of half size h with rounding radius r.
  function breakpoints(h, r, K) {
    if (r <= 1e-6) return [-h, h];
    const pts = [];
    for (let i = 0; i <= K; i++) pts.push(-h + (r * i) / K);
    const rest = [];
    for (let i = 0; i <= K; i++) rest.push(h - r + (r * i) / K);
    return pts.concat(rest);
  }

  const FACES = [
    { n: [0, 0, 1], r: [1, 0, 0], u: [0, 1, 0], name: 'front' },
    { n: [0, 0, -1], r: [-1, 0, 0], u: [0, 1, 0], name: 'back' },
    { n: [1, 0, 0], r: [0, 0, -1], u: [0, 1, 0], name: 'right' },
    { n: [-1, 0, 0], r: [0, 0, 1], u: [0, 1, 0], name: 'left' },
    { n: [0, 1, 0], r: [1, 0, 0], u: [0, 0, -1], name: 'top' },
    { n: [0, -1, 0], r: [1, 0, 0], u: [0, 0, 1], name: 'bottom' },
  ];
  TT.FACE_NAMES = FACES.map((f) => f.name);

  function buildRBox(hx, hy, hz, R) {
    const hv = [hx, hy, hz];
    const maxR = Math.min(hx, hy, hz) - 1e-4;
    R = Math.min(R, maxR);
    const K = TT.RBOX_K || 6;
    const pos = [], nor = [], uv = [], idx = [], faces = [];
    FACES.forEach((f) => {
      const ar = f.r.findIndex((v) => v !== 0), au = f.u.findIndex((v) => v !== 0);
      const bpR = breakpoints(hv[ar], R, K), bpU = breakpoints(hv[au], R, K);
      const base = pos.length / 3;
      const start = idx.length;
      for (let j = 0; j < bpU.length; j++)
        for (let i = 0; i < bpR.length; i++) {
          const a = bpR[i] * f.r[ar], b = bpU[j] * f.u[au];
          const p = [0, 1, 2].map((k) => f.n[k] * hv[k] + (k === ar ? a : 0) + (k === au ? b : 0));
          let q = p, nn = f.n;
          if (R > 0) {
            const c = p.map((v, k) => clamp(v, -(hv[k] - R), hv[k] - R));
            const d = p.map((v, k) => v - c[k]);
            const len = Math.hypot(d[0], d[1], d[2]);
            nn = d.map((v) => v / len);
            q = c.map((v, k) => v + nn[k] * R);
          }
          pos.push(q[0], q[1], q[2]); nor.push(nn[0], nn[1], nn[2]);
          uv.push((bpR[i] + hv[ar]) / (2 * hv[ar]), 1 - (bpU[j] + hv[au]) / (2 * hv[au]));
        }
      const nr = bpR.length;
      for (let j = 0; j < bpU.length - 1; j++)
        for (let i = 0; i < nr - 1; i++) {
          const k0 = base + j * nr + i, k1 = k0 + 1, k2 = k0 + nr, k3 = k2 + 1;
          idx.push(k0, k1, k3, k0, k3, k2);
        }
      faces.push({ name: f.name, start, count: idx.length - start, su: 2 * hv[ar], sv: 2 * hv[au] });
    });
    return { pos, nor, uv, idx, faces };
  }

  function buildCylinder(r, h, seg) {
    const pos = [], nor = [], uv = [], idx = [];
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      pos.push(r * c, -h / 2, r * s); nor.push(c, 0, s); uv.push(i / seg, 1);
      pos.push(r * c, h / 2, r * s); nor.push(c, 0, s); uv.push(i / seg, 0);
    }
    for (let i = 0; i < seg; i++) { const k = i * 2; idx.push(k, k + 1, k + 3, k, k + 3, k + 2); }
    [[1, h / 2], [-1, -h / 2]].forEach(([ny, y]) => {
      const base = pos.length / 3;
      pos.push(0, y, 0); nor.push(0, ny, 0); uv.push(0.5, 0.5);
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        pos.push(r * Math.cos(a), y, r * Math.sin(a)); nor.push(0, ny, 0);
        uv.push(0.5 + 0.5 * Math.cos(a), 0.5 + 0.5 * Math.sin(a));
      }
      for (let i = 0; i < seg; i++) { if (ny > 0) idx.push(base, base + i + 2, base + i + 1); else idx.push(base, base + i + 1, base + i + 2); }
    });
    return { pos, nor, uv, idx, faces: null };
  }

  function buildSphere(r, seg) {
    const pos = [], nor = [], uv = [], idx = [];
    const rings = Math.max(6, seg >> 1);
    for (let j = 0; j <= rings; j++) {
      const v = (j / rings) * Math.PI;
      for (let i = 0; i <= seg; i++) {
        const u = (i / seg) * Math.PI * 2;
        const x = Math.sin(v) * Math.cos(u), y = Math.cos(v), z = Math.sin(v) * Math.sin(u);
        pos.push(r * x, r * y, r * z); nor.push(x, y, z); uv.push(i / seg, j / rings);
      }
    }
    for (let j = 0; j < rings; j++)
      for (let i = 0; i < seg; i++) {
        const k0 = j * (seg + 1) + i, k1 = k0 + 1, k2 = k0 + seg + 1, k3 = k2 + 1;
        idx.push(k0, k2, k3, k0, k3, k1);
      }
    return { pos, nor, uv, idx, faces: null };
  }

  // dome: sphere cap from the pole down to latDeg (90 = hemisphere); unit radius, +Y up
  function buildDome(seg, latDeg) {
    const pos = [], nor = [], uv = [], idx = [];
    const rings = Math.max(6, Math.round(seg * latDeg / 360 * 1.4)), vmax = latDeg * Math.PI / 180;
    for (let j = 0; j <= rings; j++) {
      const v = (j / rings) * vmax;
      for (let i = 0; i <= seg; i++) {
        const u = (i / seg) * Math.PI * 2, x = Math.sin(v) * Math.cos(u), y = Math.cos(v), z = Math.sin(v) * Math.sin(u);
        pos.push(x, y, z); nor.push(x, y, z); uv.push(i / seg, j / rings);
      }
    }
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const k0 = j * (seg + 1) + i, k1 = k0 + 1, k2 = k0 + seg + 1, k3 = k2 + 1; idx.push(k0, k2, k3, k0, k3, k1); }
    return { pos, nor, uv, idx, faces: null };
  }
  function buildCone(r, h, seg) { // base at y=0, tip at y=h
    const pos = [], nor = [], uv = [], idx = [], sl = r / Math.hypot(r, h), cl = h / Math.hypot(r, h);
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      pos.push(r * c, 0, r * s); nor.push(c * cl, sl, s * cl); uv.push(i / seg, 1);
      pos.push(0, h, 0); nor.push(c * cl, sl, s * cl); uv.push(i / seg, 0);
    }
    for (let i = 0; i < seg; i++) { const k = i * 2; idx.push(k, k + 1, k + 3, k, k + 3, k + 2); }
    const base = pos.length / 3; pos.push(0, 0, 0); nor.push(0, -1, 0); uv.push(0.5, 0.5);
    for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2; pos.push(r * Math.cos(a), 0, r * Math.sin(a)); nor.push(0, -1, 0); uv.push(0.5, 0.5); }
    for (let i = 0; i < seg; i++) idx.push(base, base + i + 1, base + i + 2);
    return { pos, nor, uv, idx, faces: null };
  }

  // ------------------------------------------------------------------ shaders
  const MAIN_VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec2 aUv;
uniform mat4 uModel, uVP, uLightVP; uniform mat3 uNormalMat; uniform vec2 uUvScale;
out vec3 vWorld; out vec3 vN; out vec2 vUv; out vec4 vLight;
void main(){
  vec4 w = uModel * vec4(aPos, 1.0);
  vWorld = w.xyz; vN = normalize(uNormalMat * aNor); vUv = aUv * uUvScale; vLight = uLightVP * w;
  gl_Position = uVP * w;
}`;

  const MAIN_FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vWorld; in vec3 vN; in vec2 vUv; in vec4 vLight;
uniform sampler2D uTex; uniform sampler2DShadow uShadow;
uniform vec3 uColor; uniform float uSpec, uShin, uAlpha, uUseTex, uExposure;
uniform vec3 uEmissive;
uniform vec3 uSunDir, uSunColor, uSkyAmb, uGroundAmb, uCamPos, uFogColor; uniform float uFogDen;
uniform vec4 uPL[6]; uniform vec3 uPLc[6]; uniform int uPLn;
uniform float uShadowOn, uShadowTexel, uFlat;
out vec4 outColor;
vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0); }
void main(){
  vec3 N = normalize(vN);
  if (!gl_FrontFacing) N = -N;
  vec3 albedo = pow(uColor, vec3(2.2));
  if (uUseTex > 0.5) albedo *= pow(texture(uTex, vUv).rgb, vec3(2.2));
  vec3 V = normalize(uCamPos - vWorld);
  float ndl = max(dot(N, uSunDir), 0.0);
  float sh = 1.0;
  if (uShadowOn > 0.5) {
    vec3 sp = vLight.xyz / vLight.w * 0.5 + 0.5;
    if (sp.x > 0.0 && sp.x < 1.0 && sp.y > 0.0 && sp.y < 1.0 && sp.z < 1.0) {
      float bias = 0.0012 + 0.003 * (1.0 - ndl);
      float s = 0.0;
      for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++)
        s += texture(uShadow, vec3(sp.xy + vec2(float(x), float(y)) * uShadowTexel * 1.3, sp.z - bias));
      sh = s / 9.0;
    }
  }
  vec3 amb = mix(uGroundAmb, uSkyAmb, N.y * 0.5 + 0.5);
  vec3 light = amb + uSunColor * ndl * sh;
  for (int i = 0; i < 6; i++) {
    if (i >= uPLn) break;
    vec3 d = uPL[i].xyz - vWorld; float dist = length(d); d /= dist;
    float att = clamp(1.0 - dist / uPL[i].w, 0.0, 1.0); att *= att;
    light += uPLc[i] * att * max(dot(N, d), 0.0);
  }
  vec3 col = albedo * light;
  vec3 H = normalize(uSunDir + V);
  col += uSunColor * uSpec * pow(max(dot(N, H), 0.0), uShin) * sh * step(0.001, ndl);
  col += pow(uEmissive, vec3(2.2));
  float dist = length(uCamPos - vWorld);
  float fog = 1.0 - exp(-uFogDen * uFogDen * dist * dist);
  col = mix(col, pow(uFogColor, vec3(2.2)), clamp(fog, 0.0, 1.0));
  col = aces(col * uExposure);
  outColor = vec4(pow(col, vec3(1.0 / 2.2)), uAlpha);
}`;

  const DEPTH_VS = `#version 300 es
layout(location=0) in vec3 aPos;
uniform mat4 uModel, uLightVP;
void main(){ gl_Position = uLightVP * uModel * vec4(aPos, 1.0); }`;
  const DEPTH_FS = `#version 300 es
precision mediump float; out vec4 o; void main(){ o = vec4(1.0); }`;

  const SKY_VS = `#version 300 es
out vec2 vP;
void main(){
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vP = p * 2.0 - 1.0; gl_Position = vec4(vP, 0.9999, 1.0);
}`;
  const SKY_FS = `#version 300 es
precision highp float;
in vec2 vP; uniform mat4 uInvVP; uniform vec3 uCamPos, uSunDir, uTop, uHorizon, uSunColor; uniform float uTime, uStars, uCloud, uSunGlow;
out vec4 outColor;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++){ s += a * noise(p); p *= 2.03; a *= 0.5; } return s; }
void main(){
  vec4 w = uInvVP * vec4(vP, 1.0, 1.0);
  vec3 d = normalize(w.xyz / w.w - uCamPos);
  float h = clamp(d.y, -0.2, 1.0);
  vec3 col = mix(uHorizon, uTop, pow(clamp(h, 0.0, 1.0), 0.55));
  col = pow(col, vec3(2.2));
  float sd = max(dot(d, uSunDir), 0.0);
  col += pow(uSunColor, vec3(2.2)) * (pow(sd, 900.0) * 6.0 + pow(sd, 18.0) * 0.35 * uSunGlow + pow(sd, 4.0) * 0.12 * uSunGlow);
  if (d.y > 0.01) {
    vec2 cp = d.xz / (d.y + 0.25) * 1.4 + vec2(uTime * 0.01, 0.0);
    float c = smoothstep(0.52, 0.85, fbm(cp * 1.6));
    vec3 cc = mix(vec3(1.0), pow(uHorizon, vec3(2.2)) * 1.3, 0.35) * (0.55 + 0.6 * max(uSunDir.y, 0.05));
    col = mix(col, cc, c * uCloud * smoothstep(0.0, 0.25, d.y));
    vec2 sp = d.xz / (d.y + 0.2) * 55.0;
    float st = step(0.985, hash(floor(sp))) * (0.5 + 0.5 * hash(floor(sp) + 7.0));
    col += vec3(st) * uStars * smoothstep(0.05, 0.4, d.y);
  }
  col = col / (col + 0.95) * 1.75;
  outColor = vec4(pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
}`;

  // ------------------------------------------------------------------ renderer
  class Renderer {
    constructor(canvas, opts) {
      opts = opts || {};
      this.canvas = canvas;
      const gl = (this.gl = canvas.getContext('webgl2', { antialias: opts.antialias !== false, preserveDrawingBuffer: true, alpha: false }));
      if (!gl) throw new Error('WebGL2 not available');
      this.meshCache = new Map();
      this.texCache = new Map();
      this.shadowSize = opts.shadowSize || 2048;
      this.mainProg = this._prog(MAIN_VS, MAIN_FS);
      this.depthProg = this._prog(DEPTH_VS, DEPTH_FS);
      this.skyProg = this._prog(SKY_VS, SKY_FS);
      this.skyVAO = gl.createVertexArray();
      this._uni = new Map();
      this._initShadow();
      this.whiteTex = this._solidTex([255, 255, 255, 255]);
      this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
      this.stats = { draws: 0 };
    }
    _compile(type, src) {
      const gl = this.gl, s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) + '\n' + src.split('\n').map((l, i) => i + 1 + ': ' + l).join('\n'));
      return s;
    }
    _prog(vs, fs) {
      const gl = this.gl, p = gl.createProgram();
      gl.attachShader(p, this._compile(gl.VERTEX_SHADER, vs));
      gl.attachShader(p, this._compile(gl.FRAGMENT_SHADER, fs));
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      p._u = {};
      return p;
    }
    U(prog, name) {
      if (!(name in prog._u)) prog._u[name] = this.gl.getUniformLocation(prog, name);
      return prog._u[name];
    }
    _solidTex(rgba) {
      const gl = this.gl, t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(rgba));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      return t;
    }
    _initShadow() {
      const gl = this.gl, S = this.shadowSize;
      this.shadowTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, S, S, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
      this.shadowFBO = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFBO);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowTex, 0);
      gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    // ---- meshes
    _upload(data) {
      const gl = this.gl, vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const mk = (arr, loc, size) => {
        const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
      };
      mk(data.pos, 0, 3); mk(data.nor, 1, 3); mk(data.uv, 2, 2);
      const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(data.idx), gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      return { vao, count: data.idx.length, faces: data.faces };
    }
    rbox(hx, hy, hz, r) {
      const key = ['b', hx, hy, hz, r || 0].join(',');
      if (!this.meshCache.has(key)) this.meshCache.set(key, this._upload(buildRBox(hx, hy, hz, r || 0)));
      return this.meshCache.get(key);
    }
    cylinder(r, h, seg) {
      const key = ['c', r, h, seg || 20].join(',');
      if (!this.meshCache.has(key)) this.meshCache.set(key, this._upload(buildCylinder(r, h, seg || 20)));
      return this.meshCache.get(key);
    }
    dome(seg, latDeg) {
      const key = ['d', seg, latDeg].join(',');
      if (!this.meshCache.has(key)) this.meshCache.set(key, this._upload(buildDome(seg || 24, latDeg || 90)));
      return this.meshCache.get(key);
    }
    cone(r, h, seg) {
      const key = ['n', r, h, seg || 14].join(',');
      if (!this.meshCache.has(key)) this.meshCache.set(key, this._upload(buildCone(r, h, seg || 14)));
      return this.meshCache.get(key);
    }
    sphere(r, seg) {
      const key = ['s', r, seg || 18].join(',');
      if (!this.meshCache.has(key)) this.meshCache.set(key, this._upload(buildSphere(r, seg || 18)));
      return this.meshCache.get(key);
    }

    // ---- textures from an image element (generated photo textures)
    textureFromImage(key, img, opts) {
      if (this.texCache.has(key)) return this.texCache.get(key);
      const gl = this.gl, t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      const wrap = opts && opts.clamp ? gl.CLAMP_TO_EDGE : gl.REPEAT;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
      if (this.aniso) gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 16);
      this.texCache.set(key, t);
      return t;
    }

    // ---- textures from canvas
    texture(name, size, painter, opts) {
      if (this.texCache.has(name)) return this.texCache.get(name);
      const gl = this.gl;
      const c = document.createElement('canvas'); c.width = c.height = size;
      const ctx = c.getContext('2d');
      painter(ctx, size);
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
      const wrap = opts && opts.clamp ? gl.CLAMP_TO_EDGE : gl.REPEAT;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
      if (this.aniso) gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
      this.texCache.set(name, t);
      return t;
    }
  }
  TT.Renderer = Renderer;

  // ------------------------------------------------------------------ scene graph
  class Node {
    constructor(name) {
      this.name = name || '';
      this.pos = [0, 0, 0];
      this.rot = [0, 0, 0]; // yaw (Y), pitch (X), roll (Z)
      this.scale = 1;
      this.children = [];
      this.parent = null;
      this.mesh = null;
      this.mat = null;
      this.visible = true;
      this.cast = true;
      this.world = M.ident();
    }
    add(c) { c.parent = this; this.children.push(c); return c; }
    remove(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parent = null; }
    update(parentWorld) {
      let local = M.trs(this.pos, this.rot[0], this.rot[1], this.rot[2], this.scale);
      this.world = parentWorld ? M.mul(parentWorld, local) : local;
      this.nmat = M.normalMat(this.world);
      for (const c of this.children) c.update(this.world);
    }
  }
  TT.Node = Node;

  // part helper: a mesh node with a material
  TT.mat = function (o) {
    o = o || {};
    return {
      color: hex(o.color || '#cccccc'),
      tex: o.tex || null,
      tile: o.tile || null, // [studsU, studsV] per texture repeat; null = stretch
      spec: o.spec === undefined ? 0.15 : o.spec,
      shin: o.shin || 24,
      emissive: o.emissive ? hex(o.emissive) : [0, 0, 0],
      alpha: o.alpha === undefined ? 1 : o.alpha,
      faceTex: o.faceTex || null,
      uv: o.uv || null,
    };
  };

  // ------------------------------------------------------------------ drawing
  Renderer.prototype._collect = function (root, out) {
    if (!root.visible) return;
    if (root.mesh && root.mat) out.push(root);
    for (const c of root.children) this._collect(c, out);
  };

  Renderer.prototype._drawNode = function (node, prog, shadowPass) {
    const gl = this.gl, mesh = node.mesh, mat = node.mat;
    gl.bindVertexArray(mesh.vao);
    gl.uniformMatrix4fv(this.U(prog, 'uModel'), false, node.world);
    if (!shadowPass) gl.uniformMatrix3fv(this.U(prog, 'uNormalMat'), false, node.nmat);
    if (shadowPass) {
      gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0);
      this.stats.draws++;
      return;
    }
    const setCommon = (tex, su, sv, color) => {
      gl.uniform3fv(this.U(prog, 'uColor'), color || mat.color);
      gl.uniform2f(this.U(prog, 'uUvScale'), su, sv);
      gl.uniform1f(this.U(prog, 'uUseTex'), tex ? 1 : 0);
      gl.bindTexture(gl.TEXTURE_2D, tex || this.whiteTex);
    };
    gl.uniform1f(this.U(prog, 'uSpec'), mat.spec);
    gl.uniform1f(this.U(prog, 'uShin'), mat.shin);
    gl.uniform3fv(this.U(prog, 'uEmissive'), mat.emissive);
    gl.uniform1f(this.U(prog, 'uAlpha'), mat.alpha);
    if (mesh.faces && (mat.tile || mat.faceTex)) {
      for (const f of mesh.faces) {
        const ft = mat.faceTex && mat.faceTex[f.name];
        const tex = ft || mat.tex;
        let su = 1, sv = 1;
        if (!ft && mat.tile) { su = f.su / mat.tile[0]; sv = f.sv / mat.tile[1]; }
        setCommon(tex, su, sv, ft ? [1, 1, 1] : mat.color);
        gl.drawElements(gl.TRIANGLES, f.count, gl.UNSIGNED_INT, f.start * 4);
        this.stats.draws++;
      }
    } else {
      setCommon(mat.tex, mat.uv ? mat.uv[0] : 1, mat.uv ? mat.uv[1] : 1);
      gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0);
      this.stats.draws++;
    }
  };

  /*
   * env: { sunDir, sunColor, skyAmb, groundAmb, fogColor, fogDen, skyTop, skyHorizon,
   *        stars, cloud, sunGlow, exposure, pointLights:[{pos,color,range}], shadows }
   * cam: { pos, target, fov, up? }
   */
  Renderer.prototype.render = function (root, cam, env, time) {
    const gl = this.gl, W = this.canvas.width, H = this.canvas.height;
    this.stats.draws = 0;
    root.update(null);
    const list = []; this._collect(root, list);

    const sun = (function (v) { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; })(env.sunDir);
    const shadowsOn = env.shadows !== false && sun[1] > 0.08;

    // light matrix, centred on the focus point of the camera
    const focus = cam.focus || cam.target;
    const ext = env.shadowExtent || 26;
    const lpos = [focus[0] + sun[0] * 60, focus[1] + sun[1] * 60, focus[2] + sun[2] * 60];
    const lview = M.lookAt(lpos, focus, Math.abs(sun[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0]);
    const lproj = M.ortho(-ext, ext, -ext, ext, 1, 140);
    let lvp = M.mul(lproj, lview);
    // snap to shadow texels to avoid shimmering while the camera moves
    {
      const t = lvp[12] * this.shadowSize * 0.5, t2 = lvp[13] * this.shadowSize * 0.5;
      lvp[12] += (Math.round(t) - t) * 2 / this.shadowSize;
      lvp[13] += (Math.round(t2) - t2) * 2 / this.shadowSize;
    }

    if (shadowsOn) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFBO);
      gl.viewport(0, 0, this.shadowSize, this.shadowSize);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.colorMask(false, false, false, false);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 4);
      gl.useProgram(this.depthProg);
      gl.uniformMatrix4fv(this.U(this.depthProg, 'uLightVP'), false, lvp);
      for (const n of list) if (n.cast && n.mat.alpha >= 0.99) this._drawNode(n, this.depthProg, true);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.colorMask(true, true, true, true);
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    const bg = env.skyHorizon ? hex(env.skyHorizon) : [0.5, 0.6, 0.8];
    gl.clearColor(bg[0], bg[1], bg[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const view = M.lookAt(cam.pos, cam.target, cam.up || [0, 1, 0]);
    const proj = M.persp(cam.fov, W / H, 0.2, 500);
    const vp = M.mul(proj, view);
    if (cam.roll) { /* roll applied by caller through cam.up */ }

    // sky
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
    gl.useProgram(this.skyProg);
    gl.uniformMatrix4fv(this.U(this.skyProg, 'uInvVP'), false, M.invert(vp));
    gl.uniform3fv(this.U(this.skyProg, 'uCamPos'), cam.pos);
    gl.uniform3fv(this.U(this.skyProg, 'uSunDir'), sun);
    gl.uniform3fv(this.U(this.skyProg, 'uTop'), hex(env.skyTop || '#4a90e2'));
    gl.uniform3fv(this.U(this.skyProg, 'uHorizon'), hex(env.skyHorizon || '#bfe0ff'));
    gl.uniform3fv(this.U(this.skyProg, 'uSunColor'), hex(env.sunColor || '#fff2cf'));
    gl.uniform1f(this.U(this.skyProg, 'uTime'), time || 0);
    gl.uniform1f(this.U(this.skyProg, 'uStars'), env.stars || 0);
    gl.uniform1f(this.U(this.skyProg, 'uCloud'), env.cloud === undefined ? 0.7 : env.cloud);
    gl.uniform1f(this.U(this.skyProg, 'uSunGlow'), env.sunGlow === undefined ? 1 : env.sunGlow);
    gl.bindVertexArray(this.skyVAO);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // main pass
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    const p = this.mainProg;
    gl.useProgram(p);
    gl.uniformMatrix4fv(this.U(p, 'uVP'), false, vp);
    gl.uniformMatrix4fv(this.U(p, 'uLightVP'), false, lvp);
    gl.uniform3fv(this.U(p, 'uSunDir'), sun);
    const sunC = hex(env.sunColor || '#fff2cf'), si = env.sunIntensity === undefined ? 2.4 : env.sunIntensity;
    gl.uniform3f(this.U(p, 'uSunColor'), sunC[0] * si, sunC[1] * si, sunC[2] * si);
    const sa = hex(env.skyAmb || '#8fb8ff'), ga = hex(env.groundAmb || '#6b5d4a'), ai = env.ambIntensity === undefined ? 0.7 : env.ambIntensity;
    gl.uniform3f(this.U(p, 'uSkyAmb'), Math.pow(sa[0], 2.2) * ai, Math.pow(sa[1], 2.2) * ai, Math.pow(sa[2], 2.2) * ai);
    gl.uniform3f(this.U(p, 'uGroundAmb'), Math.pow(ga[0], 2.2) * ai, Math.pow(ga[1], 2.2) * ai, Math.pow(ga[2], 2.2) * ai);
    gl.uniform3fv(this.U(p, 'uCamPos'), cam.pos);
    gl.uniform3fv(this.U(p, 'uFogColor'), hex(env.fogColor || env.skyHorizon || '#bfe0ff'));
    gl.uniform1f(this.U(p, 'uFogDen'), env.fogDen === undefined ? 0.004 : env.fogDen);
    gl.uniform1f(this.U(p, 'uExposure'), env.exposure === undefined ? 1.0 : env.exposure);
    gl.uniform1f(this.U(p, 'uShadowOn'), shadowsOn ? 1 : 0);
    gl.uniform1f(this.U(p, 'uShadowTexel'), 1 / this.shadowSize);
    const pls = (env.pointLights || []).slice(0, 6);
    const plA = new Float32Array(24), plC = new Float32Array(18);
    pls.forEach((l, i) => {
      plA.set([l.pos[0], l.pos[1], l.pos[2], l.range || 14], i * 4);
      const c = hex(l.color || '#ffd9a0'), k = l.intensity || 2;
      plC.set([Math.pow(c[0], 2.2) * k, Math.pow(c[1], 2.2) * k, Math.pow(c[2], 2.2) * k], i * 3);
    });
    gl.uniform4fv(this.U(p, 'uPL'), plA);
    gl.uniform3fv(this.U(p, 'uPLc'), plC);
    gl.uniform1i(this.U(p, 'uPLn'), pls.length);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.uniform1i(this.U(p, 'uShadow'), 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(this.U(p, 'uTex'), 0);

    const opaque = list.filter((n) => n.mat.alpha >= 0.99);
    const trans = list.filter((n) => n.mat.alpha < 0.99);
    for (const n of opaque) this._drawNode(n, p, false);
    if (trans.length) {
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      const cp = cam.pos;
      trans.sort((a, b) => {
        const da = (a.world[12] - cp[0]) ** 2 + (a.world[13] - cp[1]) ** 2 + (a.world[14] - cp[2]) ** 2;
        const db = (b.world[12] - cp[0]) ** 2 + (b.world[13] - cp[1]) ** 2 + (b.world[14] - cp[2]) ** 2;
        return db - da;
      });
      for (const n of trans) this._drawNode(n, p, false);
      gl.disable(gl.BLEND); gl.depthMask(true);
    }
    gl.bindVertexArray(null);
  };
})(typeof window !== 'undefined' ? window : globalThis);
