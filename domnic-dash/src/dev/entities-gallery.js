// Dev-Harness (DashGL): Galerie aller Entities + FX-Demo.
// Steuerung (Konsole / tools/shot.mjs --eval):
//   __view('pickups'|'pick1'|'pick2'|'pick3'|'obstacles'|'bots'|'set'|'loop'|'boss'|'zones'|'all'|'track')
//   __zone('neon')  __boss('charge')  __fx('explosion', {count, scale, color})  __cam(x,y,z, tx,ty,tz)
//   __bend(h, v)  __scroll(mPerSec)  __spring()  __laser('warn'|'fire'|'off')  __stats()  __labels(false)
//   Für Screenshots unter Software-GL: __shot(view, sekunden) = anhalten, simulieren, einmal rendern.
import * as E from '../engine/index.js';
import { setBend, setBendReference } from '../core/bend.js';
import { laneX, TRACK_HALF_WIDTH } from '../core/config.js';
import { ZONES } from '../data/zones.js';
import { createEntity } from '../art/entities/index.js';
import { createFX } from '../fx/particles.js';

setBend(0, 0);

const canvas = document.getElementById('game');
const renderer = new E.Renderer(canvas, { quality: 'high' });
renderer.post.bloomStrength = 0.6;
renderer.post.bloomThreshold = 1.4;
renderer.post.bloomRadius = 0.6;
renderer.post.vignette = 0.25;

const scene = new E.Scene();
scene.background = new E.Color('#1a2848');
scene.ambient = { sky: new E.Color('#9fb6e0'), ground: new E.Color('#3a3028'), intensity: 0.45 };
scene.env = {
  top: new E.Color('#2a3f78'), horizon: new E.Color('#c9d6ee'), bottom: new E.Color('#2a2622'),
  sunColor: new E.Color('#fff1dc').multiplyScalar(2.5), sunSize: 0.035, intensity: 0.9,
};
const sun = new E.DirectionalLight('#fff1dc', 2.1);
sun.direction.set(0.45, 0.8, 0.5).normalize();
sun.castShadow = true;
sun.shadow.extent = 16;
scene.sun = sun;

// Himmel (Verlauf, ungebogen)
{
  const sky = new E.Mesh(E.geo.sphere(400, 24, 12), new E.ShaderMaterial({
    side: 'back', depthWrite: false, noBend: true, fog: false,
    uniforms: { uTop: { value: new E.Color('#0b1430') }, uMid: { value: new E.Color('#24345e') }, uHor: { value: new E.Color('#6a7ea8') } },
    vertex: `varying vec3 vDir;
      void main() { vDir = position; gl_Position = projectionMatrix * (viewMatrix * (modelMatrix * vec4(position, 1.0))); }`,
    fragment: `uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uHor; varying vec3 vDir;
      void main() { float y = normalize(vDir).y; vec3 c = mix(uHor, uMid, smoothstep(0.0, 0.25, y)); c = mix(c, uTop, smoothstep(0.25, 0.9, y)); gl_FragColor = vec4(c, 1.0); }`,
  }));
  sky.frustumCulled = false; sky.renderOrder = -10;
  scene.add(sky);
}

// Boden mit 3 Spuren
{
  const ground = new E.Mesh(E.geo.plane(400, 600, 4, 120), new E.LitMaterial({ color: '#141821', roughness: 0.95 }));
  ground.position.z = -200; ground.receiveShadow = true;
  scene.add(ground);
  const track = new E.Mesh(E.geo.plane(TRACK_HALF_WIDTH * 2, 600, 2, 300), new E.LitMaterial({ color: '#2a303d', roughness: 0.78, metalness: 0.05 }));
  track.position.set(0, 0.005, -200); track.receiveShadow = true;
  scene.add(track);
  const track2 = new E.Mesh(track.geometry, track.material); track2.position.set(-60, 0.005, -200); track2.receiveShadow = true; scene.add(track2);
  const dashes = [];
  for (const ox of [0, -60]) for (const x of [-1.2, 1.2]) for (let z = 10; z > -300; z -= 3.2) dashes.push(E.geo.plane(0.1, 1.6).translate(ox + x, 0.012, z));
  scene.add(new E.Mesh(E.Geometry.merge(dashes), new E.UnlitMaterial({ color: new E.Color().setLinear(0.55, 0.6, 0.7) })));
  const edgeMat = new E.UnlitMaterial({ color: new E.Color().setLinear(0.15, 0.6, 0.8) });
  for (const ox of [0, -60]) for (const x of [-TRACK_HALF_WIDTH, TRACK_HALF_WIDTH]) { const m = new E.Mesh(E.geo.plane(0.12, 600, 1, 300), edgeMat); m.position.set(ox + x, 0.012, -200); scene.add(m); }
}

const camera = new E.PerspectiveCamera(50, 1, 0.1, 900);

// Labels
const labelRoot = document.createElement('div');
labelRoot.style.cssText = 'position:fixed;inset:0;pointer-events:none;font:600 12px system-ui,sans-serif;color:#fff;z-index:20';
document.body.appendChild(labelRoot);
const hud = document.createElement('div');
hud.style.cssText = 'position:fixed;left:10px;top:8px;font:600 13px system-ui,sans-serif;color:#cfe;z-index:21;text-shadow:0 1px 3px #000';
document.body.appendChild(hud);
const labels = [];
function label(text, obj, group) {
  const el = document.createElement('div');
  el.textContent = text;
  el.style.cssText = 'position:absolute;transform:translate(-50%,-50%);padding:2px 7px;border-radius:9px;background:#0009;border:1px solid #fff3;white-space:nowrap';
  labelRoot.appendChild(el);
  const L = { el, obj, group, hidden: false };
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
  label(text === undefined ? kind : text, e.object3d, group);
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
  const g = 'zr_' + zn.id;
  add('obstacle_low', { zone: zn.id }, ZX - 7, 0, z, g, zn.id + ' low');
  add('obstacle_arch', { zone: zn.id }, ZX - 3.6, 0, z, g, zn.id + ' arch');
  add('obstacle_wall', { zone: zn.id, length: 4 }, ZX, 0, z, g, zn.id + ' wall');
  add('obstacle_spikes', { zone: zn.id }, ZX + 3.6, 0, z, g, zn.id + ' spikes');
  add('obstacle_mover', { zone: zn.id }, ZX + 7, 0, z, g, zn.id + ' mover');
});

// Strecken-Szene (Spiel-Kamera hinter der Kugel) bei x = -60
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
const fxPos = new E.Vector3(0, 1.2, ZC + 4);
let scrollSpeed = 0;

// Kamera-Ansichten [x,y,z, tx,ty,tz]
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
  bot1: [-3.2, 1.7, ZC + 4.2, -3.2, 0.8, ZC],
  loopIn: [0, 3.4, ZL + 13, 0, 3.5, ZL - 2],
  bot2: [3.2, 1.5, ZC + 4.2, 3.2, 0.7, ZC],
  bossc: [0, 3.6, ZE + 8.5, 0, 3.3, ZE],
  lasers: [-2.5, 1.6, ZE + 15.5, 0, 0.6, ZE + 10],
  fx: [0, 2.2, ZC + 11, 0, 1.2, ZC + 4],
};
ZONES.forEach((zn, r) => { VIEWS['z_' + zn.id] = [ZX, 3.6, -r * 9 + 10.5, ZX, 1.6, -r * 9 - 1]; });
const VIEW_GROUPS = {
  pickups: ['pickups'], pick1: ['pickups'], pick2: ['pickups'], pick3: ['pickups'], obstacles: ['obstacles'], bots: ['bots'], set: ['set'], loop: ['loop'], boss: ['boss'],
  zones: ZONES.map((z) => 'zr_' + z.id), track: ['track'], all: ['pickups', 'obstacles', 'bots', 'set', 'loop', 'boss'],
  bot1: ['bots'], bot2: ['bots'], loopIn: ['loop'], fx: [], bossc: ['boss'], lasers: ['boss'],
};
ZONES.forEach((zn) => { VIEW_GROUPS['z_' + zn.id] = ['zr_' + zn.id]; });
const FX_Z = { fx: ZC + 4, pickups: ZA, obstacles: ZB + 3, bots: ZC + 3, set: ZD + 3, boss: ZE + 6, loop: ZL + 4 };
let curView = 'pickups';
function applyVisibility() {
  const vis = new Set(VIEW_GROUPS[curView] || []);
  for (const [g, list] of Object.entries(groups)) for (const e of list) e.object3d.visible = vis.has(g);
  for (const L of labels) L.hidden = !vis.has(L.group);
}
function setCam(x, y, z, tx, ty, tz) {
  camera.position.set(x, y, z); camera.lookAt(tx, ty, tz);
  sun.shadow.center.set(tx, 0, tz);
}
function view(name) {
  const v = VIEWS[name]; if (!v) return Object.keys(VIEWS);
  curView = name; applyVisibility();
  setCam(...v);
  if (FX_Z[name] !== undefined) fxPos.set(v[3], 1.2, FX_Z[name]);
  if (name === 'track') fxPos.set(TX, 1.0, -6);
  return name;
}
view('pickups');

let showLabels = true;
window.__view = view;
window.__cam = (x, y, z, tx = 0, ty = 0, tz = 0) => setCam(x, y, z, tx, ty, tz);
window.__zone = (id) => { zone = id; buildObstacles(); buildTrack(); applyVisibility(); return id; };
window.__boss = (s) => { boss.setState(s); return s; };
// Mehrere FX nebeneinander: __fxRow(['explosion','shard',…], abstand)
window.__fxRow = (kinds, gap = 2.6) => { kinds.forEach((k, i) => fx.burst(k, new E.Vector3(fxPos.x + (i - (kinds.length - 1) / 2) * gap, fxPos.y, fxPos.z), {})); return kinds; };
window.__fx = (kind, opts = {}, x, y, z) => { const p = x !== undefined ? new E.Vector3(x, y, z) : fxPos; fx.burst(kind, p, opts); return kind; };
window.__bend = (h, v) => { setBend(h, v); return [h, v]; };
window.__scroll = (v) => { scrollSpeed = v; };
window.__spring = () => { spring.setState('fire'); };
window.__laser = (s) => { laserL.setState(s); laserH.setState(s); };
window.__labels = (v) => { showLabels = v; labelRoot.style.display = v ? '' : 'none'; };
window.__stats = () => ({ calls: renderer.info.drawCalls, tris: renderer.info.triangles, points: renderer.info.points, programs: renderer.info.programs, fx: fx.count, gl: renderer.webglVersion });
window.__ents = ents;
window.__fxapi = fx;
window.__q = (q) => renderer.setQuality(q);

function resize() { renderer.setSize(innerWidth, innerHeight, devicePixelRatio || 1); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

const _v = new E.Vector3();
let t = 0;
const ctx = { speed: 0 };
function tick(dt) {
  t += dt;
  for (const e of ents) if (e.object3d.visible) e.update(dt, t, ctx);
  fx.update(dt, scrollSpeed * dt);
}
window.__step = (sec = 1) => { for (let i = 0; i < sec * 60; i++) tick(1 / 60); };

function renderOnce() {
  setBendReference(camera.position.z, 5);
  renderer.render(scene, camera);
  if (showLabels) {
    const w = innerWidth, h = innerHeight;
    for (const L of labels) {
      if (!L.el.textContent || L.hidden) { L.el.style.display = 'none'; continue; }
      L.obj.getWorldPosition(_v);
      _v.y = L.obj.position.y === 0 ? -0.35 : _v.y - 0.95;
      E.bendPoint(_v);
      camera.project(_v);
      const vis = _v.z < 1 && Math.abs(_v.x) < 1.1 && Math.abs(_v.y) < 1.1;
      L.el.style.display = vis ? '' : 'none';
      if (vis) { L.el.style.left = ((_v.x * 0.5 + 0.5) * w) + 'px'; L.el.style.top = ((-_v.y * 0.5 + 0.5) * h) + 'px'; }
    }
  }
  hud.textContent = `DashGL ${renderer.webglVersion} | Zone: ${zone} | Boss: ${boss.state} | Draw-Calls ${renderer.info.drawCalls} | Tris ${(renderer.info.triangles / 1000).toFixed(0)}k`;
}
let last = performance.now();
let frozen = false;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (frozen) return;
  tick(dt);
  renderOnce();
}
window.__freeze = (v = true) => { frozen = v; };
window.__render = () => { renderOnce(); renderOnce(); return window.__stats(); };
// zweimal rendern: der erste Durchlauf lädt neue Texturen hoch (Engine bindet dabei Einheit 0 um)
window.__shot = (viewName, sec = 1.5) => { frozen = true; if (viewName) view(viewName); window.__step(sec); renderOnce(); renderOnce(); return window.__stats(); };
requestAnimationFrame((n) => { last = n; frame(n); });
const bootEl = document.getElementById('boot'); if (bootEl) bootEl.remove();
