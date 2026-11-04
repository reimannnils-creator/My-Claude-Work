// DashGL-Lasttest: ~250 Draw-Calls (gemischte Materialien, Schatten, Instanzen, Partikel).
// Misst die CPU-Zeit von render() und das Heap-Wachstum (Allokationen pro Frame).
import * as E from '../engine/index.js';

const canvas = document.getElementById('game');
const r = new E.Renderer(canvas, { quality: 'high' });
const scene = new E.Scene();
const camera = new E.PerspectiveCamera(62, 16 / 9, 0.1, 400);
camera.position.set(0, 3.4, 7.2); camera.lookAt(0, 1, -12);
scene.background = new E.Color(0x87c5ea);
scene.fog = { color: new E.Color(0x9fd8ef), near: 30, far: 250 };
scene.env = { top: new E.Color(0x4f8fd8), horizon: new E.Color(0xeef4f8), bottom: new E.Color(0x4a4036), intensity: 1 };
const sun = new E.DirectionalLight(0xfff0d8, 2.2);
sun.direction.set(-0.4, 0.8, 0.3).normalize(); sun.castShadow = true; sun.shadow.center.set(0, 0, -10);
scene.sun = sun;
scene.pointLights.push(new E.PointLight(0xff8040, 4, 8));

const geos = [E.geo.box(1, 1, 1), E.geo.sphere(0.5, 24, 12), E.geo.cylinder(0.4, 0.4, 1, 20), E.geo.roundedBox(1, 1, 1, 0.1, 2), E.geo.torus(0.4, 0.12, 12, 32), E.geo.crystal(0.3, 1, 6)];
const mats = [];
for (let i = 0; i < 30; i++) {
  const p = { color: new E.Color().setHSL(i / 30, 0.7, 0.5), roughness: (i % 5) / 4, metalness: i % 3 === 0 ? 1 : 0 };
  if (i % 7 === 0) p.rim = { color: 0x88ccff, power: 3, intensity: 1 };
  if (i % 11 === 0) p.hooks = { uniforms: { uK: { value: 1 } }, fragment: 'emissive += vec3(1.0, 0.4, 0.1) * step(0.8, fract(vObjPos.y * 4.0 + uTime)) * uK;' };
  if (i % 13 === 0) { p.transparent = true; p.opacity = 0.5; p.depthWrite = false; }
  mats.push(new E.LitMaterial(p));
}
const meshes = [];
for (let i = 0; i < 230; i++) {
  const m = new E.Mesh(geos[i % geos.length], mats[i % mats.length]);
  m.position.set(((i % 10) - 4.5) * 1.6, 0.6 + (i % 3) * 0.2, -4 - Math.floor(i / 10) * 4);
  m.castShadow = true; m.receiveShadow = true;
  scene.add(m); meshes.push(m);
}
const ground = new E.Mesh(E.geo.plane(30, 300, 4, 150), new E.LitMaterial({ color: 0x9a9384, roughness: 0.9 }));
ground.position.z = -140; ground.receiveShadow = true; scene.add(ground);
const inst = new E.InstancedMesh(E.geo.box(1, 1, 1), new E.LitMaterial({ color: 0xffffff }), 1500);
for (let i = 0; i < 1500; i++) inst.setTransformAt(i, (i % 2 ? 1 : -1) * (12 + (i % 7)), 0.5, -i * 0.2, 0, i, 0, 0.6 + (i % 5) * 0.2);
inst.computeBounds(); inst.castShadow = true; scene.add(inst);
const N = 800, pg = new E.Geometry(), pp = new Float32Array(N * 3);
for (let i = 0; i < N * 3; i++) pp[i] = (Math.random() - 0.5) * 20;
pg.setAttribute('position', pp, 3);
const pts = new E.Points(pg, new E.PointsMaterial({ size: 0.1, blending: 'additive' }));
pts.position.z = -10; scene.add(pts);

r.setSize(1280, 720, 1);
r.compile(scene, camera);
const res = { frames: 0, renderMs: 0, maxMs: 0 };
let heap0 = 0;
function frame() {
  const t = res.frames * 0.016;
  for (let i = 0; i < meshes.length; i++) meshes[i].rotation.y = t + i;
  for (let i = 0; i < 50; i++) inst.setTransformAt(i, -12, 0.5 + Math.sin(t + i) * 0.3, -i * 0.2, 0, t, 0, 0.8);
  inst.needsUpdate = true;
  E.bend.h = Math.sin(t * 0.3) * 0.002;
  const t0 = performance.now();
  r.render(scene, camera);
  const ms = performance.now() - t0;
  res.frames++;
  if (res.frames > 30) { res.renderMs += ms; res.maxMs = Math.max(res.maxMs, ms); }
  if (res.frames === 60 && performance.memory) heap0 = performance.memory.usedJSHeapSize;
  if (res.frames === 660) {
    res.avgMs = res.renderMs / (res.frames - 30);
    res.heapGrowthKB = performance.memory ? (performance.memory.usedJSHeapSize - heap0) / 1024 : null;
    res.info = { ...r.info };
    window.__perf = res;
    return;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__engine = { E, r, scene, camera, ready: true };
const boot = document.getElementById('boot'); if (boot) boot.remove();
