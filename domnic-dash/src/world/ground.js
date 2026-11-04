// Boden weit unter/neben der Bahn: Wasser, Schlucht-Grund, Stadt, Lava, Wolkenmeer, Schnee.
// Eine große, kamerafolgende Fläche mit eigenem Shader (biegt sich mit, Nebel, scrollt mit s).
// Beim Zonenwechsel werden zwei Böden an der Zonengrenze (uClipZ) räumlich getrennt.
import * as E from '../engine/index.js';
import { NOISE_GLSL, U } from './materials.js';
import { groundGrid } from './geo.js';

export const GROUND_TYPES = { water: 1, canyon: 2, city: 3, lava: 4, clouds: 5, snow: 6 };

const FRAG_BODY = /* glsl */`
#if GROUND_TYPE == 1
  // ---------- Lagune ----------
  vec2 p = vP;
  float depthN = dd_fbm(p * 0.011 + 3.0);
  float shallow = smoothstep(0.5, 0.72, depthN);
  float t = uTime;
  vec2 q1 = p * 0.16 + vec2(t * 0.05, t * 0.09);
  vec2 q2 = p * 0.29 + vec2(-t * 0.08, t * 0.05);
  float h0 = dd_noise(q1) + dd_noise(q2) * 0.7;
  float hx = dd_noise(q1 + vec2(0.07, 0.0)) + dd_noise(q2 + vec2(0.12, 0.0)) * 0.7;
  float hz = dd_noise(q1 + vec2(0.0, 0.07)) + dd_noise(q2 + vec2(0.0, 0.12)) * 0.7;
  vec3 n = normalize(vec3((h0 - hx) * 2.2, 1.0, (h0 - hz) * 2.2));
  vec3 V = normalize(cameraPosition - vW);
  float fres = pow(1.0 - max(dot(n, V), 0.0), 3.0);
  vec3 base = mix(uCol1, uCol2, shallow);
  base = mix(base, uCol4, smoothstep(0.78, 0.86, depthN));           // Sandbank
  vec2 vo = dd_voronoi(p * 0.85 + vec2(t * 0.25, -t * 0.12));
  float cau = pow(clamp(1.0 - (vo.y - vo.x) * 2.6, 0.0, 1.0), 5.0);
  base += uCol3 * cau * (0.06 + 0.3 * shallow) * smoothstep(90.0, 15.0, length(vW - cameraPosition));
  float dif = 0.75 + 0.25 * max(dot(n, uSunDir), 0.0);
  vec3 refl = mix(uHorizon, uSky, clamp(n.y * 0.5 + 0.2, 0.0, 1.0));
  vec3 col = mix(base * dif, refl, clamp(fres * 0.8, 0.0, 0.85));
  vec3 Hh = normalize(uSunDir + V);
  float spec = pow(max(dot(n, Hh), 0.0), 600.0);
  col += uSunColor * spec * 14.0;
  float foam = smoothstep(0.83, 0.84, depthN) * (0.6 + 0.4 * dd_noise(p * 0.8 + t));
  col = mix(col, vec3(1.0), foam * 0.6);
#elif GROUND_TYPE == 2
  // ---------- Schlucht-Grund mit leuchtendem Kristallfluss ----------
  vec2 p = vP;
  float n = dd_fbm(p * 0.025);
  vec3 col = mix(uCol1, uCol2, n);
  float xr = 26.0 * sin(p.y * 0.0095 + 1.0) + 10.0 * sin(p.y * 0.027);
  float dr = abs(p.x - xr);
  float river = smoothstep(11.0, 3.0, dr);
  float flow = dd_fbm(vec2(p.x * 0.08, p.y * 0.035 + uTime * 0.5));
  vec3 rc = mix(uCol3, uCol4, flow);
  col = mix(col, rc * (1.2 + flow * 1.8), river);
  col += rc * smoothstep(26.0, 6.0, dr) * 0.25;
  float vein = abs(dd_noise(p * 0.05 + 4.0) - 0.5);
  col += uCol4 * smoothstep(0.025, 0.0, vein) * (1.0 - river) * 1.4;
  vec2 vo = dd_voronoi(p * 0.09);
  col *= 0.75 + 0.25 * smoothstep(0.0, 0.25, vo.y - vo.x);
#elif GROUND_TYPE == 3
  // ---------- Stadt bei Nacht (Straßenraster, Lichter, Verkehr) ----------
  vec2 p = vP;
  vec2 cell = vec2(34.0, 46.0);
  vec2 g = mod(p, cell);
  vec2 id = floor(p / cell);
  float hb = dd_h12(id);
  float stX = smoothstep(3.2, 2.6, min(g.x, cell.x - g.x));
  float stZ = smoothstep(3.2, 2.6, min(g.y, cell.y - g.y));
  float street = max(stX, stZ);
  vec3 roof = uCol1 * (0.6 + 0.8 * hb);
  vec2 sub = fract(g / vec2(6.0, 7.0));
  vec2 sid = floor(g / vec2(6.0, 7.0));
  float lit = step(0.72, dd_h12(sid + id * 13.0));
  roof += mix(uCol3, uCol4, dd_h12(id + 4.0)) * lit * step(0.15, sub.x) * step(sub.x, 0.85) * step(0.15, sub.y) * step(sub.y, 0.85) * 0.9;
  vec3 col = mix(roof, uCol2 * 0.35, street);
  // Laternen entlang der Straßen
  float lamp = (1.0 - smoothstep(0.0, 0.5, length(vec2(fract(g.y / 8.0) - 0.5, 0.0)) )) * stX;
  float lampZ = (1.0 - smoothstep(0.0, 0.5, length(vec2(fract(g.x / 8.0) - 0.5, 0.0)))) * stZ;
  col += uCol2 * (lamp + lampZ) * 0.9;
  // Verkehr (Lichtpunkte, die entlang der Z-Straßen fahren)
  float laneSide = step(cell.x * 0.5, g.x) * 2.0 - 1.0;
  float carT = fract((p.y + uTime * 22.0 * laneSide) / 18.0 + dd_h12(vec2(id.x, 3.0)));
  float car = smoothstep(0.08, 0.0, abs(carT - 0.5)) * stX;
  col += mix(vec3(3.0, 0.35, 0.25), vec3(2.6, 2.4, 2.0), step(0.0, laneSide)) * car;
#elif GROUND_TYPE == 4
  // ---------- Lavasee ----------
  vec2 p = vP * 0.055;
  vec2 w = vec2(dd_fbm(p + vec2(uTime * 0.03, 0.0)), dd_fbm(p + 5.2 - vec2(0.0, uTime * 0.025)));
  float f = dd_fbm(p * 1.6 + w * 2.2 + vec2(0.0, uTime * 0.04));
  vec2 vor = dd_voronoi(p * 2.4 + w * 0.9);
  float edge = vor.y - vor.x;
  float crack = smoothstep(0.02, 0.16, edge);
  float crust = smoothstep(0.3, 0.52, f) * crack;
  float pulse = 0.5 + 0.5 * sin(uTime * 1.3 + f * 9.0);
  vec3 hot = mix(uCol2, uCol3, smoothstep(0.45, 0.95, f) * (1.0 - crack * 0.6)) * (1.4 + 0.9 * pulse);
  vec3 crustCol = uCol1 * (0.55 + 0.6 * f) + uCol2 * 0.18 * (1.0 - crack);
  vec3 col = mix(hot, crustCol, crust);
#elif GROUND_TYPE == 5
  // ---------- Wolkenmeer ----------
  vec2 p = vP * 0.011 + vec2(uTime * 0.006, uTime * 0.002);
  float h = dd_fbm(p);
  float h2 = dd_fbm(p + normalize(uSunDir.xz + 1e-4) * 0.04);
  float lit = clamp(0.55 + (h - h2) * 7.0, 0.0, 1.0);
  vec3 col = mix(uCol2, uCol1, smoothstep(0.25, 0.75, lit));
  col = mix(col * 0.72, col, smoothstep(0.3, 0.7, h));
  float puff = dd_fbm(p * 4.0 - uTime * 0.01);
  col = mix(col, uCol1, smoothstep(0.55, 0.8, puff) * 0.35);
  col += uSunColor * pow(lit, 3.0) * 0.12 + uCol3 * (1.0 - lit) * 0.15;
#elif GROUND_TYPE == 6
  // ---------- Schneefelder mit gefrorenen Seen ----------
  vec2 p = vP;
  float sc = 0.018;
  float h = dd_fbm(p * sc);
  float hx = dd_fbm((p + vec2(2.0, 0.0)) * sc);
  float hz = dd_fbm((p + vec2(0.0, 2.0)) * sc);
  vec3 n = normalize(vec3((h - hx) * 18.0, 1.0, (h - hz) * 18.0));
  float lam = clamp(dot(n, uSunDir) * 0.8 + 0.35, 0.0, 1.0);
  vec3 col = mix(uCol2, uCol1, lam);
  float lake = smoothstep(0.6, 0.63, dd_fbm(p * 0.006 + 9.0));
  vec2 vo = dd_voronoi(p * 0.07);
  vec3 ice = uCol3 * (0.8 + 0.2 * smoothstep(0.0, 0.08, vo.y - vo.x));
  vec3 V = normalize(cameraPosition - vW);
  ice = mix(ice, uSky, pow(1.0 - max(V.y, 0.0), 3.0) * 0.6);
  col = mix(col, ice, lake);
  vec2 sp = floor(p * 5.0);
  float sh = dd_h12(sp);
  float tw = step(0.993, sh) * (0.5 + 0.5 * sin(uTime * 3.0 + sh * 80.0));
  col += vec3(2.5, 2.8, 3.2) * tw * (1.0 - lake) * smoothstep(120.0, 20.0, length(vW - cameraPosition));
#endif
`;

export function createGroundMaterial(type) {
  const uniforms = {
    uSunDir: { value: new E.Vector3(0, 1, 0) },
    uSunColor: { value: new E.Color(1, 1, 1) },
    uSky: { value: new E.Color(0.4, 0.6, 1) },
    uHorizon: { value: new E.Color(0.8, 0.9, 1) },
    uCol1: { value: new E.Color() }, uCol2: { value: new E.Color() },
    uCol3: { value: new E.Color() }, uCol4: { value: new E.Color() },
    uClipZ: { value: 0 }, uClipSide: { value: 0 }, uGFog: { value: 0.62 },
    uScroll: U.uScroll,
  };
  return new E.ShaderMaterial({
    uniforms,
    defines: { GROUND_TYPE: GROUND_TYPES[type] || 1 },
    noBend: true, // Biegung im eigenen Vertex-Shader
    vertex: /* glsl */`
      ${E.glsl.bend}
      uniform float uScroll;
      varying vec3 vW;
      varying vec2 vP;
      varying float vFogDepth;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vW = wp.xyz;
        vP = vec2(wp.x, wp.z - uScroll);
        wp = dd_bend(wp);
        vec4 mv = viewMatrix * wp;
        vFogDepth = length(mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragment: /* glsl */`
      ${NOISE_GLSL}
      ${E.glsl.fog}
      uniform float uScroll, uClipZ, uClipSide, uGFog;
      uniform vec3 uSunDir, uSunColor, uSky, uHorizon, uCol1, uCol2, uCol3, uCol4;
      varying vec3 vW;
      varying vec2 vP;
      varying float vFogDepth;
      void main() {
        if (uClipSide != 0.0) {
          float dz = (vW.z - uClipZ) * uClipSide;
          if (dz < 0.0) discard;
        }
        ${FRAG_BODY}
        float gf = max(fogAmount(vFogDepth), smoothstep(uFogParams.x * 0.8, uFogParams.y * uGFog, vFogDepth));
        gl_FragColor = vec4(mix(max(col, vec3(0.0)), uFogColor, gf), 1.0);
      }
    `,
  });
}

let sharedGeo = null;
export function createGroundMesh(type) {
  if (!sharedGeo) sharedGeo = groundGrid(1100, 60, -520, 48, 2.5, 14);
  const mesh = new E.Mesh(sharedGeo, createGroundMaterial(type));
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  mesh.name = 'ground-' + type;
  return mesh;
}
