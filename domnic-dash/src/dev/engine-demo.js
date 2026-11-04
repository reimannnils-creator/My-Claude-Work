// DashGL-Demo: alle Engine-Features in einer Szene.
// Tasten 1–4 / window.__q('low'|'medium'|'high'|'ultra'); URL-Hash #gl1 erzwingt WebGL1.
import * as E from '../engine/index.js';

if (location.hash.includes('gl1')) window.__webgl1 = true;
// #noext: alle optionalen Erweiterungen aus (prüft die Ersatzpfade)
if (location.hash.includes('noext')) window.__dglNoExt = ['*'];
const qHash = /q=(low|medium|high|ultra)/.exec(location.hash);

const canvas = document.getElementById('game');
const r = new E.Renderer(canvas, { quality: qHash ? qHash[1] : 'high' });
const scene = new E.Scene();
const camera = new E.PerspectiveCamera(55, 1, 0.1, 400);
camera.position.set(0, 5.2, 11.5);
camera.lookAt(0, 1.4, -5);
// Kamera-Voreinstellungen zum genauen Prüfen (#cam=pbr|shapes|back|far)
const CAMS = { pbr: [[0, 1.7, 2.2], [0, 1.7, -2.2]], shapes: [[-3.5, 2.2, 5.6], [-3.5, 0.6, 2.4]], back: [[0.5, 1.9, -2.9], [0.5, 1.0, -6.3]], far: [[0, 2.2, 8], [0, 0.5, -40]] };
const camHash = /cam=(\w+)/.exec(location.hash);
if (camHash && CAMS[camHash[1]]) { const [p, t] = CAMS[camHash[1]]; camera.position.set(...p); camera.lookAt(...t); }

// ---------------------------------------------------------------- Licht, Umgebung, Nebel, Biegung
scene.background = new E.Color(0x9ccfef);
scene.fog = { color: new E.Color(0xa9d6ee), near: 25, far: 150 };
scene.ambient = { sky: new E.Color(0xbfe3ff), ground: new E.Color(0x6a5a48), intensity: 0.55 };
scene.env = {
  top: new E.Color(0x4f8fd8), horizon: new E.Color(0xf4f1ea), bottom: new E.Color(0x4a4036),
  sunColor: new E.Color(0xfff1d6).multiplyScalar(3), sunSize: 0.035, intensity: 1,
};
const sun = new E.DirectionalLight(0xfff0d8, 2.2);
sun.direction.set(-0.45, 0.8, 0.35).normalize();
sun.castShadow = true;
sun.shadow.extent = 16;
sun.shadow.center.set(0, 0, -2);
scene.sun = sun;
E.bend.h = 0.0016; E.bend.v = -0.0011; E.bend.refZ = 11.5; E.bend.start = 6;

// ---------------------------------------------------------------- Texturen (alle prozedural)
function canvasTex(size, paint, opts) { const c = document.createElement('canvas'); c.width = c.height = size; paint(c.getContext('2d'), size); return E.Texture.fromCanvas(c, opts); }
const groundTex = canvasTex(512, (g, s) => {
  g.fillStyle = '#b4ad9f'; g.fillRect(0, 0, s, s);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { if ((x + y) % 2) { g.fillStyle = '#a9a191'; g.fillRect(x * s / 8, y * s / 8, s / 8, s / 8); } }
  g.strokeStyle = '#6f675a'; g.lineWidth = 3; for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * s / 8, 0); g.lineTo(i * s / 8, s); g.stroke(); g.beginPath(); g.moveTo(0, i * s / 8); g.lineTo(s, i * s / 8); g.stroke(); }
}, { anisotropy: 8 });
groundTex.repeat.set(5, 25);
// Normal-Map: Noppen aus einer Höhenfunktion
const normalTex = (() => {
  const s = 128, data = new Uint8Array(s * s * 4), H = (x, y) => { const u = (x % 32) - 16, v = (y % 32) - 16; return Math.max(0, 1 - Math.hypot(u, v) / 12); };
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const dx = H(x + 1, y) - H(x - 1 + s, y), dy = H(x, y + 1) - H(x, y - 1 + s), n = [-dx * 3, -dy * 3, 1], l = Math.hypot(...n), o = (y * s + x) * 4;
    data[o] = (n[0] / l * 0.5 + 0.5) * 255; data[o + 1] = (n[1] / l * 0.5 + 0.5) * 255; data[o + 2] = (n[2] / l * 0.5 + 0.5) * 255; data[o + 3] = 255;
  }
  return E.Texture.fromData(data, s, s, { wrap: 'repeat', mipmaps: true });
})();
const roughTex = canvasTex(128, (g, s) => { for (let y = 0; y < s; y += 8) for (let x = 0; x < s; x += 8) { const v = 90 + ((x * 7 + y * 13) % 140); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, y, 8, 8); } }, { srgb: false });

// ---------------------------------------------------------------- Himmel (eigener Shader, ungebogen)
const sky = new E.Mesh(E.geo.sphere(300, 32, 16), new E.ShaderMaterial({
  side: 'back', depthWrite: false, noBend: true, fog: false,
  uniforms: { uTop: { value: new E.Color(0x3d7fd0) }, uHor: { value: new E.Color(0xdff0fb) } },
  vertex: `varying vec3 vDir;
    void main() { vDir = position; vec4 wp = modelMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * viewMatrix * wp; }`,
  fragment: `uniform vec3 uTop; uniform vec3 uHor; varying vec3 vDir;
    void main() { float y = normalize(vDir).y; gl_FragColor = vec4(mix(uHor, uTop, pow(max(y, 0.0), 0.6)), 1.0); }`,
}));
sky.frustumCulled = false; sky.renderOrder = -10;
scene.add(sky);

// ---------------------------------------------------------------- Boden (fein unterteilt für die Biegung)
const ground = new E.Mesh(E.geo.plane(40, 240, 8, 120), new E.LitMaterial({ map: groundTex, roughness: 0.85 }));
ground.position.set(0, 0, -100);
ground.receiveShadow = true;
scene.add(ground);

// ---------------------------------------------------------------- Reihe aller Generatoren
const shapes = [];
const starWithHole = (() => {
  const s = new E.Shape();
  for (let i = 0; i <= 10; i++) { const a = Math.PI / 2 + (i / 10) * Math.PI * 2, rr = i % 2 ? 0.28 : 0.6; i ? s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  const hole = new E.Shape(); hole.arc(0, 0, 0.16, 0, Math.PI * 2, false);
  s.holes.push(hole);
  return E.geo.extrude(s, { depth: 0.18, bevel: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3 });
})();
const gens = [
  ['box', E.geo.box(0.8, 0.8, 0.8), 0xe8574a],
  ['roundedBox', E.geo.roundedBox(0.85, 0.85, 0.85, 0.18, 4), 0xf09a3c],
  ['sphere', E.geo.sphere(0.5, 32, 16), 0xf2d04b],
  ['icosphere', E.geo.icosphere(0.52, 1, true), 0x9fd357],
  ['cylinder', E.geo.cylinder(0.35, 0.45, 0.9, 28), 0x48c48b],
  ['cone', E.geo.cone(0.45, 0.95, 28), 0x37b7c9],
  ['torus', E.geo.torus(0.36, 0.13, 16, 40), 0x3d8ee8],
  ['capsule', E.geo.capsule(0.28, 0.5, 8, 20), 0x6f6bf0],
  ['lathe', E.geo.lathe([[0.001, -0.45], [0.32, -0.42], [0.42, -0.2], [0.25, 0.1], [0.18, 0.3], [0.3, 0.46]], 32), 0xa65de8],
  ['octahedron', E.geo.octahedron(0.5), 0xe35bc2],
  ['crystal', E.geo.crystal(0.35, 1.0, 6), 0x7fe4ff],
  ['tube', E.geo.tube((t) => new E.Vector3(Math.cos(t * Math.PI * 4) * 0.35, t - 0.5, Math.sin(t * Math.PI * 4) * 0.35), 80, 0.08, 10), 0xffb0a0],
  ['extrude', starWithHole, 0xffd34d],
  ['ring', E.geo.ring(0.2, 0.5, 40), 0xd0d0d0],
  ['disc', E.geo.disc(0.45, 40), 0x8c8c8c],
];
gens.forEach(([name, g, col], i) => {
  const m = new E.Mesh(g, new E.LitMaterial({ color: col, roughness: 0.35, metalness: 0.0, side: name === 'ring' || name === 'disc' ? 'double' : 'front' }));
  const x = -8.4 + i * 1.2;
  m.position.set(x, 0.75, 2.6);
  if (name === 'ring' || name === 'disc') { m.position.y = 0.6; m.rotation.x = 0.9; }
  if (name === 'extrude') m.rotation.y = 0.5;
  m.castShadow = true; m.receiveShadow = true; m.name = name;
  shapes.push(m);
  scene.add(m);
});
// Sockel (Normal-Map + Rauheits-Map)
const plinth = new E.Mesh(E.geo.roundedBox(18.6, 0.3, 1.3, 0.08, 2), new E.LitMaterial({ color: 0x8b8f99, roughness: 0.7, metalness: 0.2, normalMap: normalTex, roughnessMap: roughTex, normalScale: 1.2 }));
normalTex.repeat.set(12, 1);
plinth.position.set(0, 0.15, 2.6);
plinth.castShadow = plinth.receiveShadow = true;
scene.add(plinth);

// ---------------------------------------------------------------- PBR-Raster: Rauheit (x) × Metall (y)
const ballGeo = E.geo.sphere(0.48, 48, 24);
const grid = new E.Group();
for (let row = 0; row < 3; row++) for (let col = 0; col < 7; col++) {
  const metal = row / 2, rough = 0.06 + col / 6 * 0.94;
  const m = new E.Mesh(ballGeo, new E.LitMaterial({ color: row === 2 ? 0xe6c37a : 0xc8352e, roughness: rough, metalness: metal }));
  m.position.set(-3.3 + col * 1.1, 0.6 + row * 1.1, -2.2);
  m.castShadow = true; m.receiveShadow = true;
  grid.add(m);
}
scene.add(grid);

// ---------------------------------------------------------------- Lava-Risse (Hook-Beispiel)
const lavaMat = new E.LitMaterial({
  color: 0x2a2220, roughness: 0.9,
  hooks: {
    uniforms: { uHeat: { value: 1.0 }, uLava: { value: new E.Color(0xff5a12) } },
    fragment: `
      float n = fbm3(vObjPos * 2.2 + vec3(0.0, uTime * 0.15, 0.0));
      float crack = 1.0 - smoothstep(0.02, 0.07, abs(n - 0.5));
      float pulse = 0.75 + 0.25 * sin(uTime * 2.0 + n * 12.0);
      emissive += uLava * crack * pulse * 6.0 * uHeat;
      albedo *= 1.0 - crack * 0.8;
      rough = mix(rough, 0.35, crack);
    `,
  },
});
const lava = new E.Mesh(E.geo.roundedBox(2.4, 1.6, 1.6, 0.15, 3), lavaMat);
lava.position.set(-6.2, 0.8, -6);
lava.castShadow = lava.receiveShadow = true;
scene.add(lava);

// ---------------------------------------------------------------- Leuchtende Dinge (Bloom)
const neonMat = new E.UnlitMaterial({ color: 0x38e8ff, intensity: 4 });
const ringsG = new E.Group();
for (let i = 0; i < 3; i++) {
  const t = new E.Mesh(E.geo.torus(1.0 - i * 0.2, 0.05, 10, 64), i === 1 ? new E.UnlitMaterial({ color: 0xff3fd0, intensity: 4 }) : neonMat);
  t.rotation.y = i * 0.6;
  ringsG.add(t);
}
ringsG.position.set(6.3, 2.0, -6.5);
scene.add(ringsG);
const emissiveCube = new E.Mesh(E.geo.roundedBox(0.9, 0.9, 0.9, 0.12, 3), new E.LitMaterial({ color: 0x222222, emissive: 0xffb43a, emissiveIntensity: 3, roughness: 0.4 }));
emissiveCube.position.set(6.3, 2.0, -6.5);
emissiveCube.castShadow = true;
scene.add(emissiveCube);

// Glas (transparent) + Rim-Kugel + Klarlack + Samt
const glass = new E.Mesh(E.geo.sphere(0.75, 48, 24), new E.LitMaterial({ color: 0x9fe0ff, roughness: 0.05, transparent: true, opacity: 0.35, depthWrite: false, envIntensity: 1.5 }));
glass.position.set(3.6, 0.85, -5.4);
scene.add(glass);
const rimBall = new E.Mesh(E.geo.sphere(0.75, 48, 24), new E.LitMaterial({ color: 0x3a2b7a, roughness: 0.45, rim: { color: 0x7fd4ff, power: 2.5, intensity: 2.5 } }));
rimBall.position.set(1.6, 0.85, -6.3);
rimBall.castShadow = true;
scene.add(rimBall);
const coatBall = new E.Mesh(E.geo.sphere(0.75, 48, 24), new E.LitMaterial({ color: 0x0e7a3a, roughness: 0.6, clearcoat: 1 }));
coatBall.position.set(-1.6, 0.85, -6.3);
coatBall.castShadow = true;
scene.add(coatBall);
const sheenBall = new E.Mesh(E.geo.sphere(0.75, 48, 24), new E.LitMaterial({ color: 0x9c2a5a, roughness: 0.9, sheen: 1 }));
sheenBall.position.set(-3.6, 0.85, -6.3);
sheenBall.castShadow = true;
scene.add(sheenBall);
// Additiver Lichtstrahl
const beam = new E.Mesh(E.geo.cylinder(0.25, 0.6, 6, 24, 1, true), new E.UnlitMaterial({ color: 0xffd27a, intensity: 1, blending: 'additive', transparent: true, opacity: 0.18, depthWrite: false, side: 'double' }));
beam.position.set(6.3, 3, -6.5);
scene.add(beam);

// Leuchtschild (emissiveMap aus Canvas-Text)
const signTex = canvasTex(256, (g, s) => {
  g.fillStyle = '#000'; g.fillRect(0, 0, s, s);
  g.strokeStyle = '#ff3fa8'; g.lineWidth = 10; g.strokeRect(14, 70, s - 28, s - 140);
  g.fillStyle = '#5ff2ff'; g.font = 'bold 64px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('DASH', s / 2, s / 2);
});
const sign = new E.Mesh(E.geo.planeXY(2.2, 2.2), new E.LitMaterial({ color: 0x111111, roughness: 0.3, emissive: 0xffffff, emissiveMap: signTex, emissiveIntensity: 3, side: 'double' }));
sign.position.set(0, 3.7, -7.2);
scene.add(sign);

// Punktlichter
const pl1 = new E.PointLight(0xff4a20, 6, 6); pl1.position.set(-6.2, 1.8, -4.4);
const pl2 = new E.PointLight(0x30c8ff, 8, 7); pl2.position.set(6.3, 1.2, -5);
scene.pointLights.push(pl1, pl2);

// ---------------------------------------------------------------- 2000 Instanzen bis in die Ferne (zeigt Biegung + Nebel)
const inst = new E.InstancedMesh(E.geo.roundedBox(1, 1, 1, 0.12, 1), new E.LitMaterial({ color: 0xffffff, roughness: 0.5 }), 2000);
const col = new E.Color();
for (let i = 0; i < 2000; i++) {
  const side = i % 2 ? 1 : -1, k = i >> 1;
  const z = -8 - k * 0.22, x = side * (9 + E.MathUtils.hash(i) * 8);
  const s = 0.3 + E.MathUtils.hash(i + 7) * 1.1;
  inst.setTransformAt(i, x, s / 2, z, 0, E.MathUtils.hash(i + 3) * 6, 0, s, s * (0.8 + E.MathUtils.hash(i + 9) * 2), s);
  inst.setColorAt(i, col.setHSL(0.55 + E.MathUtils.hash(i + 11) * 0.35, 0.65, 0.55));
}
inst.computeBounds();
inst.castShadow = true; inst.receiveShadow = true;
scene.add(inst);
// Straßen-Begrenzung (lange Streifen, zeigen die Krümmung)
for (const x of [-4.2, 4.2]) {
  const m = new E.Mesh(E.geo.box(0.25, 0.25, 220, 1, 1, 110), new E.UnlitMaterial({ color: 0xffffff, intensity: 2.2 }));
  m.position.set(x, 0.13, -112);
  scene.add(m);
}

// ---------------------------------------------------------------- Partikel
const PN = 1500;
const pg = new E.Geometry();
const ppos = new Float32Array(PN * 3), pcol = new Float32Array(PN * 3), psize = new Float32Array(PN), palpha = new Float32Array(PN), pvel = new Float32Array(PN);
for (let i = 0; i < PN; i++) {
  ppos[i * 3] = -8 + Math.random() * 16; ppos[i * 3 + 1] = Math.random() * 6; ppos[i * 3 + 2] = -9 + Math.random() * 7;
  const c = new E.Color().setHSL(0.05 + Math.random() * 0.12, 1, 0.6); pcol[i * 3] = c.r * 3; pcol[i * 3 + 1] = c.g * 3; pcol[i * 3 + 2] = c.b * 3;
  psize[i] = 0.5 + Math.random(); palpha[i] = 0.4 + Math.random() * 0.6; pvel[i] = 0.3 + Math.random() * 0.9;
}
pg.setAttribute('position', ppos, 3); pg.setAttribute('color', pcol, 3); pg.setAttribute('size', psize, 1); pg.setAttribute('alpha', palpha, 1);
pg.getAttribute('position').setUsage('dynamic');
const points = new E.Points(pg, new E.PointsMaterial({ size: 0.12, blending: 'additive', transparent: true, depthWrite: false, softness: 0.9 }));
scene.add(points);

// ---------------------------------------------------------------- Info-Anzeige + Vorschaubild (renderToImage)
const hud = document.createElement('div');
hud.style.cssText = 'position:fixed;left:10px;top:10px;font:12px monospace;color:#fff;background:#0008;padding:6px 8px;border-radius:6px;z-index:5;white-space:pre';
document.body.appendChild(hud);
const thumb = document.createElement('img');
thumb.style.cssText = 'position:fixed;right:10px;top:10px;width:128px;height:128px;border-radius:12px;background:repeating-conic-gradient(#556 0 25%,#334 0 50%) 0 0/16px 16px;z-index:5';
document.body.appendChild(thumb);
function makeThumb() {
  const ts = new E.Scene();
  ts.background = null;
  ts.ambient = scene.ambient; ts.env = scene.env;
  const tl = new E.DirectionalLight(0xffffff, 3); tl.direction.set(0.5, 0.8, 0.6).normalize(); ts.sun = tl;
  const b = new E.Mesh(E.geo.sphere(1, 48, 24), new E.LitMaterial({ color: 0xd94f2b, roughness: 0.3, metalness: 0.0, rim: { color: 0xffe0a0, power: 3, intensity: 1.5 }, emissive: 0x000000 }));
  ts.add(b);
  const tc = new E.PerspectiveCamera(35, 1, 0.1, 50); tc.position.set(0, 0.4, 4); tc.lookAt(0, 0, 0);
  const prev = E.bend.v; E.bend.v = 0; const prevH = E.bend.h; E.bend.h = 0;
  thumb.src = r.renderToImage(ts, tc, 256, 256, { transparent: true });
  E.bend.v = prev; E.bend.h = prevH;
}

// ---------------------------------------------------------------- Größe, Qualität, Schleife
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  r.setSize(w, h, Math.min(window.devicePixelRatio || 1, 2));
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
canvas.addEventListener('pointerdown', () => { r.post.speed = r.post.speed ? 0 : 1; });
resize();
window.__q = (q) => { r.setQuality(q); resize(); };
window.addEventListener('keydown', (e) => { const q = { 1: 'low', 2: 'medium', 3: 'high', 4: 'ultra' }[e.key]; if (q) window.__q(q); if (e.key === 's') r.post.speed = r.post.speed ? 0 : 1; if (e.key === 'f') r.post.flashAlpha = 0.8; });
window.__engine = { E, r, scene, camera, makeThumb, ready: false };
// #still: nach einigen Bildern anhalten (für Screenshots auf ausgelasteten Rechnern)
const still = location.hash.includes('still');
let frameNo = 0;
window.__dd = { pipeline: { stats: { fps: 0 } } };
window.__lose = () => r._debugLoseContext(400);
document.addEventListener('visibilitychange', () => { paused = document.hidden; });
let paused = false;

r.compile(scene, camera);
makeThumb();
let last = performance.now(), acc = 0, frames = 0, fps = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  acc += dt; frames++; if (acc > 0.5) { fps = Math.round(frames / acc); acc = 0; frames = 0; window.__dd.pipeline.stats.fps = fps; }
  if (paused) return;
  if (still && frameNo > 6) { window.__engine.ready = true; return; }
  frameNo++;
  if (!still && frameNo > 6) window.__engine.ready = true;
  if (still) { r.autoTime = false; r.time = 2.5 + frameNo * 0.016; }
  const t = r.time;
  shapes.forEach((m, i) => { if (m.name !== 'ring' && m.name !== 'disc') m.rotation.y = t * 0.5 + i; });
  ringsG.rotation.x = t * 0.7; ringsG.rotation.z = t * 0.4;
  emissiveCube.rotation.set(t * 0.6, t * 0.9, 0);
  for (let i = 0; i < PN; i++) {
    ppos[i * 3 + 1] += pvel[i] * dt;
    ppos[i * 3] += Math.sin(t * 1.3 + i) * dt * 0.2;
    if (ppos[i * 3 + 1] > 6) ppos[i * 3 + 1] = 0;
  }
  pg.getAttribute('position').needsUpdate = true;
  r.post.flashAlpha = Math.max(0, r.post.flashAlpha - dt * 2);
  r.render(scene, camera);
  const i = r.info;
  hud.textContent = `DashGL  WebGL${r.webglVersion}  ${r.quality}  ${canvas.width}×${canvas.height}  hdr:${r.core.hdr ? 'float' : 'rgba8'}  deriv:${r.core.derivatives}\n` +
    `draws ${i.drawCalls}  tris ${Math.round(i.triangles)}  pts ${i.points}  culled ${i.culled}  shadow ${i.shadowCasters}  progs ${i.programs}  tex ${i.textures}  geos ${i.geometries}  fps ${fps}`;
}
requestAnimationFrame((t) => { last = t; frame(t); });
const boot = document.getElementById('boot'); if (boot) boot.remove();
