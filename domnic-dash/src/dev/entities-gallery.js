// Dev-Harness: Galerie aller Entities + FX-Demo.
// Steuerung (Konsole / tools/shot.mjs --eval):
//   __view('pickups'|'obstacles'|'bots'|'set'|'loop'|'boss'|'zones'|'all'|'track')
//   __zone('neon')  __boss('charge')  __fx('explosion', {count, scale, color})  __cam(x,y,z, tx,ty,tz)
//   __bend(h, v)  __scroll(mPerSec)  __spring()  __laser('warn'|'fire'|'off')  __stats()  __labels(false)
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { installBend, setBend, setBendReference } from '../core/bend.js';
import { laneX, TRACK_HALF_WIDTH } from '../core/config.js';
import { ZONES } from '../data/zones.js';
import { createEntity } from '../art/entities/index.js';
import { createFX } from '../fx/particles.js';

installBend();
setBend(0, 0);

const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.info.autoReset = false;

const scene = new THREE.Scene();
{
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const g = c.getContext('2d'); const grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, '#0d1633'); grd.addColorStop(0.55, '#24345e'); grd.addColorStop(1, '#5a6d96');
  g.fillStyle = grd; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  scene.background = t;
}
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.45;

const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 500);
const sun = new THREE.DirectionalLight('#fff1dc', 2.0);
sun.position.set(8, 16, 10);
sun.castShadow = true;
sun.shadow.mapSize.set(1536, 1536);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.02;
const sc = sun.shadow.camera; sc.left = -16; sc.right = 16; sc.top = 16; sc.bottom = -16; sc.near = 1; sc.far = 80;
scene.add(sun, sun.target);
scene.add(new THREE.HemisphereLight('#bcd4ff', '#3a3028', 0.35));

// Boden mit 3 Spuren
{
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 600, 1, 60), new THREE.MeshStandardMaterial({ color: '#141821', roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2; ground.position.z = -200; ground.receiveShadow = true;
  scene.add(ground);
  const track = new THREE.Mesh(new THREE.PlaneGeometry(TRACK_HALF_WIDTH * 2, 600, 1, 300), new THREE.MeshStandardMaterial({ color: '#262b37', roughness: 0.8, metalness: 0.05 }));
  track.rotation.x = -Math.PI / 2; track.position.set(0, 0.005, -200); track.receiveShadow = true;
  scene.add(track);
  const lineMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 0.6, 0.7) });
  const dashes = [];
  for (const x of [-1.2, 1.2]) for (let z = 10; z > -400; z -= 3.2) { const d = new THREE.PlaneGeometry(0.1, 1.6); d.rotateX(-Math.PI / 2); d.translate(x, 0.012, z); dashes.push(d); }
  scene.add(new THREE.Mesh(mergeGeometries(dashes), lineMat));
  const edge = new THREE.PlaneGeometry(0.12, 600, 1, 300); edge.rotateX(-Math.PI / 2);
  for (const x of [-TRACK_HALF_WIDTH, TRACK_HALF_WIDTH]) { const m = new THREE.Mesh(edge, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.15, 0.6, 0.8) })); m.position.set(x, 0.012, -200); scene.add(m); }
}

// Composer
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1280, 720), 0.55, 0.32, 1.0);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// Labels
const labelRoot = document.createElement('div');
labelRoot.style.cssText = 'position:fixed;inset:0;pointer-events:none;font:600 12px system-ui,sans-serif;color:#fff;z-index:20';
document.body.appendChild(labelRoot);
const hud = document.createElement('div');
hud.style.cssText = 'position:fixed;left:10px;top:8px;font:600 13px system-ui,sans-serif;color:#cfe;z-index:21;text-shadow:0 1px 3px #000';
document.body.appendChild(hud);
const labels = [];
function label(text, obj, dy = 0) {
  const el = document.createElement('div');
  el.textContent = text;
  el.style.cssText = 'position:absolute;transform:translate(-50%,-50%);padding:2px 7px;border-radius:9px;background:#0009;border:1px solid #fff3;white-space:nowrap';
  labelRoot.appendChild(el);
  const L = { el, obj, dy, group: null };
  labels.push(L);
  return L;
}

// Entities
const ents = [];
const groups = {};
function add(kind, opts, x, y, z, group, text) {
  const e = createEntity(kind, opts);
  e.object3d.position.set(x, y, z);
  scene.add(e.object3d);
  ents.push(e);
  (groups[group] = groups[group] || []).push(e);
  const L = label(text || kind, e.object3d, -1);
  L.group = group;
  L.ent = e;
  return e;
}
function removeGroup(name) {
  for (const e of groups[name] || []) {
    e.dispose();
    const i = ents.indexOf(e); if (i >= 0) ents.splice(i, 1);
  }
  for (let i = labels.length - 1; i >= 0; i--) if (labels[i].group === name) { labels[i].el.remove(); labels.splice(i, 1); }
  groups[name] = [];
}

const ZA = 0, ZB = -14, ZC = -28, ZD = -42, ZL = -64, ZE = -92;
const pick = ['shard', 'prism', 'pu_magnet', 'pu_shield', 'pu_multiplier', 'pu_dash', 'pu_megashard', 'homing_reticle'];
pick.forEach((k, i) => add(k, {}, -5.6 + i * 1.6, 1.1, ZA, 'pickups'));

let zone = 'sunreef';
function buildObstacles() {
  removeGroup('obstacles');
  add('obstacle_low', { zone }, -6.4, 0, ZB, 'obstacles');
  add('obstacle_arch', { zone }, -3.2, 0, ZB, 'obstacles');
  add('obstacle_wall', { zone, length: 6 }, 0, 0, ZB - 2, 'obstacles', 'obstacle_wall (6 m)');
  add('obstacle_spikes', { zone }, 3.2, 0, ZB, 'obstacles');
  add('obstacle_mover', { zone }, 6.4, 0, ZB, 'obstacles');
}
buildObstacles();

add('bot_crawler', {}, -4.8, 0, ZC, 'bots');
add('bot_flyer', {}, -1.6, 1.5, ZC, 'bots');
add('bot_spiked', {}, 1.6, 0, ZC, 'bots');
add('bot_roller', {}, 4.8, 0, ZC, 'bots');

add('speedpad', {}, laneX(0), 0, ZD, 'set');
const spring = add('spring', {}, laneX(1), 0, ZD, 'set');
add('ramp', {}, laneX(2), 0, ZD - 2, 'set');
add('loop', {}, 0, 0, ZL, 'loop');

const boss = add('boss_vektor', {}, 0, 3.4, ZE, 'boss');
add('boss_mine', {}, -4.2, 0, ZE + 5, 'boss');
add('boss_mine', {}, 4.2, 0, ZE + 6, 'boss');
const laserL = add('boss_laser', { height: 'low' }, 0, 0, ZE + 9, 'boss', 'boss_laser low');
const laserH = add('boss_laser', { height: 'high' }, 0, 0, ZE + 12, 'boss', 'boss_laser high');

// Zonen-Raster (alle 6 Zonen × 5 Hindernisse) bei x = 60
const ZX = 60;
ZONES.forEach((zn, r) => {
  const z = -r * 9;
  add('obstacle_low', { zone: zn.id }, ZX - 7, 0, z, 'zones', zn.id + ' low');
  add('obstacle_arch', { zone: zn.id }, ZX - 3.6, 0, z, 'zones', zn.id + ' arch');
  add('obstacle_wall', { zone: zn.id, length: 4 }, ZX, 0, z, 'zones', zn.id + ' wall');
  add('obstacle_spikes', { zone: zn.id }, ZX + 3.6, 0, z, 'zones', zn.id + ' spikes');
  add('obstacle_mover', { zone: zn.id }, ZX + 7, 0, z, 'zones', zn.id + ' mover');
});

// Strecken-Szene (wie im Spiel: Kamera hinter der Kugel) bei x = -60
const TX = -60;
function buildTrack() {
  removeGroup('track');
  const k = [['obstacle_low', 0, -14], ['shard', 1, -10], ['shard', 1, -12], ['shard', 1, -14], ['bot_crawler', 2, -22], ['obstacle_arch', 1, -30],
    ['obstacle_wall', 0, -40, { length: 10 }], ['bot_flyer', 2, -38], ['pu_magnet', 1, -46], ['obstacle_spikes', 2, -54], ['bot_spiked', 1, -62], ['obstacle_mover', 0, -70], ['speedpad', 2, -76], ['bot_roller', 1, -88], ['prism', 0, -96]];
  for (const [kind, lane, z, o] of k) {
    const fly = kind === 'bot_flyer' ? 1.5 : (kind.startsWith('pu_') || kind === 'shard' || kind === 'prism') ? 1.0 : 0;
    add(kind, { zone, ...(o || {}) }, TX + laneX(lane), fly, z, 'track', '');
  }
}
buildTrack();

const fx = createFX(scene);
let fxPos = new THREE.Vector3(0, 1.2, ZC + 4);
let scrollSpeed = 0;

// Kamera-Ansichten
const VIEWS = {
  pickups: [0, 1.6, ZA + 7.5, 0, 1.1, ZA],
  pick1: [-4.0, 1.4, ZA + 3.2, -4.0, 1.1, ZA],
  pick2: [0.0, 1.4, ZA + 3.2, 0.0, 1.1, ZA],
  pick3: [4.0, 1.4, ZA + 3.2, 4.0, 1.1, ZA],
  obstacles: [0, 4.2, ZB + 12, 0, 1.6, ZB - 1],
  bots: [0, 2.6, ZC + 8, 0, 0.8, ZC],
  set: [1, 4.5, ZD + 9, 0, 0.6, ZD - 2],
  loop: [9, 6, ZL + 16, 0, 5, ZL],
  boss: [0, 3.5, ZE + 18, 0, 2.2, ZE + 3],
  zones: [ZX, 22, 20, ZX, 0, -22],
  all: [24, 26, 28, 0, 0, -45],
  track: [TX, 3.4, 7.2, TX, 1.0, -12],
};
let fxView = { pickups: ZA, obstacles: ZB + 3, bots: ZC + 3, set: ZD + 3, boss: ZE + 6, loop: ZL + 4 };
const camTarget = new THREE.Vector3();
function setCam(x, y, z, tx, ty, tz) {
  camera.position.set(x, y, z); camTarget.set(tx, ty, tz); camera.lookAt(camTarget);
  sun.position.set(tx + 8, 16, tz + 10); sun.target.position.copy(camTarget);
}
const VIEW_GROUPS = {
  pickups: ['pickups'], pick1: ['pickups'], pick2: ['pickups'], pick3: ['pickups'], obstacles: ['obstacles'], bots: ['bots'], set: ['set'], loop: ['loop'], boss: ['boss'],
  zones: ['zones'], track: ['track'], all: ['pickups', 'obstacles', 'bots', 'set', 'loop', 'boss'],
};
let curView = 'pickups';
function applyVisibility() {
  const vis = new Set(VIEW_GROUPS[curView] || []);
  for (const [g, list] of Object.entries(groups)) for (const e of list) e.object3d.visible = vis.has(g);
  for (const L of labels) L.hidden = !vis.has(L.group);
}
function view(name) {
  const v = VIEWS[name]; if (!v) return Object.keys(VIEWS);
  curView = name; applyVisibility();
  setCam(...v);
  if (fxView[name] !== undefined) fxPos.set(v[3], 1.2, fxView[name]);
  if (name === 'track') fxPos.set(TX, 1.0, -6);
  return name;
}
view('overview' in VIEWS ? 'overview' : 'pickups');

let showLabels = true;
window.__view = view;
window.__cam = (x, y, z, tx = 0, ty = 0, tz = 0) => setCam(x, y, z, tx, ty, tz);
window.__zone = (id) => {
  zone = id; buildObstacles(); buildTrack(); applyVisibility();
  return id;
};
window.__boss = (s) => { boss.setState(s); return s; };
window.__fx = (kind, opts = {}, x, y, z) => { const p = x !== undefined ? new THREE.Vector3(x, y, z) : fxPos; fx.burst(kind, p, opts); return kind; };
window.__bend = (h, v) => { setBend(h, v); return [h, v]; };
window.__scroll = (v) => { scrollSpeed = v; };
window.__spring = () => { spring.setState('fire'); };
window.__laser = (s) => { laserL.setState(s); laserH.setState(s); };
window.__labels = (v) => { showLabels = v; labelRoot.style.display = v ? '' : 'none'; };
window.__stats = () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, geos: renderer.info.memory.geometries, tex: renderer.info.memory.textures, fx: fx.count });
window.__step = (sec = 1) => { for (let i = 0; i < sec * 60; i++) tick(1 / 60); };
window.__ents = ents;
window.__fxapi = fx;

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); composer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

const _v = new THREE.Vector3();
let t = 0;
const ctx = {};
function tick(dt) {
  t += dt;
  for (const e of ents) e.update(dt, t, ctx);
  fx.update(dt, scrollSpeed * dt);
}
let last = performance.now();
let frozen = false;
function renderOnce() {
  setBendReference(camera.position.z, 5);
  renderer.info.reset();
  composer.render();
  if (showLabels) {
    const w = innerWidth, h = innerHeight;
    for (const L of labels) {
      if (!L.el.textContent || L.hidden) { L.el.style.display = 'none'; continue; }
      L.obj.getWorldPosition(_v); _v.y += L.dy;
      if (L.obj.position.y === 0) _v.y = -0.35;
      _v.project(camera);
      const vis = _v.z < 1 && Math.abs(_v.x) < 1.1 && Math.abs(_v.y) < 1.1;
      L.el.style.display = vis ? '' : 'none';
      if (vis) { L.el.style.left = ((_v.x * 0.5 + 0.5) * w) + 'px'; L.el.style.top = ((-_v.y * 0.5 + 0.5) * h) + 'px'; }
    }
  }
  hud.textContent = `Zone: ${zone} | Boss: ${boss.state} | Draw-Calls ${renderer.info.render.calls} | Tris ${(renderer.info.render.triangles / 1000).toFixed(0)}k`;
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (frozen) return;
  tick(dt);
  renderOnce();
}
// Für Screenshots unter Software-GL: Schleife anhalten, simulieren, einmal rendern.
window.__freeze = (v = true) => { frozen = v; };
window.__render = () => { renderOnce(); return window.__stats(); };
window.__shot = (viewName, sec = 1.5) => { frozen = true; if (viewName) view(viewName); window.__step(sec); return window.__render(); };
requestAnimationFrame((n) => { last = n; frame(n); });
const bootEl = document.getElementById('boot'); if (bootEl) bootEl.remove();
