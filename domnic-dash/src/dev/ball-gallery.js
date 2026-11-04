// Dev-Harness KUGEL: Galerie aller Skins auf Drehtellern, Lauf-Ansicht von hinten (wie im Spiel),
// Nahaufnahmen, Kontaktabzug, Effekt-Toggles und Vorschaubild-Test.
//   window.__mode('gallery' | 'run' | 'close' | 'thumbs', skinId?, opts?)
//   window.__fx({ dash, shield, magnet, multiplier, invuln, hurt, trick, lean, homing, mood, shrink, airborne })
//   window.__sheet({ back, run, fx, ids, cell, cols, elev, speed })  – Raster aller Skins (Nahaufnahme/Lauf)
//   window.__skin(id), window.__yaw(rad), window.__spin(bool), window.__bloom(strength, threshold)
//   window.__pause(), window.__resume(), window.__step(n, dt)  (Einzelbilder für langsames Software-GL)
//   URL-Hash #paused startet angehalten.
import * as E from '../engine/index.js';
import { setBend, setBendReference } from '../core/bend.js';
import { SKINS } from '../data/skins.js';
import { CAMERA, laneX } from '../core/config.js';
import { createBall, renderSkinThumbnails, ballRadius } from '../art/ball/index.js';

const canvas = document.getElementById('game');
const uiRoot = document.getElementById('ui');
document.getElementById('boot')?.remove();
if (location.hash.includes('gl1')) window.__webgl1 = true;
const renderer = new E.Renderer(canvas, { quality: 'high' });
renderer.post.bloomStrength = 0.7;
renderer.post.bloomThreshold = 1.6;
renderer.post.vignette = 0.25;

const scene = new E.Scene();
scene.background = new E.Color('#0b0f1c');
scene.fog = { color: new E.Color('#0b0f1c'), near: 30, far: 140 };
scene.ambient = { sky: new E.Color('#9fc0ff'), ground: new E.Color('#2a2236'), intensity: 0.45 };
scene.env = {
  top: new E.Color('#3f63a8'), horizon: new E.Color('#e9dccd'), bottom: new E.Color('#191722'),
  sunColor: new E.Color('#fff2dc').multiplyScalar(4), sunSize: 0.04, intensity: 1,
};
const sun = new E.DirectionalLight('#fff4e6', 2.4);
sun.direction.set(-0.45, 0.8, -0.4).normalize();
sun.castShadow = true;
sun.shadow.extent = 9;
sun.shadow.center.set(0, 0, 2);
scene.sun = sun;

const camera = new E.PerspectiveCamera(40, 1, 0.1, 400);

// ── Galerie ──
const galleryRoot = new E.Group();
scene.add(galleryRoot);
const floor = new E.Mesh(E.geo.plane(80, 80, 1, 1), new E.LitMaterial({ color: '#161b2b', roughness: 0.85, envIntensity: 0.3 }));
floor.receiveShadow = true;
galleryRoot.add(floor);
const COLS = 5, GAP_X = 2.3, GAP_Z = 2.5;
const pedestalGeo = E.geo.cylinder(0.62, 0.7, 0.16, 48);
const pedestalMat = new E.LitMaterial({ color: '#232a3d', roughness: 0.45, metalness: 0.6, envIntensity: 0.5 });
const ringGeo = E.geo.torus(0.66, 0.012, 6, 64);
const items = SKINS.map((s, i) => {
  const row = Math.floor(i / COLS), col = i % COLS;
  const inRow = Math.min(COLS, SKINS.length - row * COLS);
  const x = (col - (inRow - 1) / 2) * GAP_X;
  const z = row * GAP_Z;
  const ped = new E.Mesh(pedestalGeo, pedestalMat);
  ped.position.set(x, 0.08, z); ped.receiveShadow = true; ped.castShadow = true;
  const ring = new E.Mesh(ringGeo, new E.UnlitMaterial({ color: s.colors[1], intensity: 2.2 }));
  ring.rotation.x = Math.PI / 2; ring.position.set(x, 0.165, z);
  galleryRoot.add(ped, ring);
  const ball = createBall(s.id);
  ball.object3d.position.set(x, 0.16 + 0.55, z);
  galleryRoot.add(ball.object3d);
  const label = document.createElement('div');
  label.textContent = s.name;
  label.style.cssText = 'position:absolute;transform:translate(-50%,0);font:600 13px system-ui,sans-serif;letter-spacing:.08em;color:#dfe9ff;text-shadow:0 1px 3px #000;white-space:nowrap;pointer-events:none';
  uiRoot.appendChild(label);
  return { skin: s, ball, label, pos: new E.Vector3(x, 0, z) };
});

// ── Lauf-Ansicht ──
const runRoot = new E.Group();
scene.add(runRoot);
const trackMat = new E.ShaderMaterial({
  uniforms: { uOff: { value: 0 } },
  vertex: `${E.glsl.bend}
  varying vec3 vW;
  void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * dd_bend(w); }`,
  fragment: `uniform float uOff; varying vec3 vW;
  void main(){
    float z = vW.z - uOff;
    float x = vW.x;
    vec3 c = vec3(0.05, 0.06, 0.1) + step(0.5, fract(z / 4.0)) * 0.015;
    float lane = 0.0;
    for (int i = 0; i < 2; i++) { float lx = -1.2 + 2.4 * float(i); lane = max(lane, (1.0 - smoothstep(0.03, 0.06, abs(x - lx))) * step(0.45, fract(z / 3.0))); }
    float edge = 1.0 - smoothstep(0.05, 0.12, abs(abs(x) - 4.1));
    c += vec3(0.5, 0.6, 0.9) * lane * 0.5 + vec3(0.2, 0.7, 1.0) * edge * 1.5;
    float fog = smoothstep(40.0, 160.0, -vW.z);
    c = mix(c, vec3(0.043, 0.06, 0.11), fog);
    gl_FragColor = vec4(c, 1.0);
  }`,
});
const track = new E.Mesh(E.geo.plane(9, 260, 1, 180), trackMat);
track.position.z = -110;
track.frustumCulled = false;
runRoot.add(track);
const postGeo = E.geo.box(0.25, 1.6, 0.25);
const postMat = new E.LitMaterial({ color: '#2a3350', emissive: '#1a4cff', emissiveIntensity: 1.2, roughness: 0.4 });
const posts = [];
for (let i = 0; i < 40; i++) {
  const m = new E.Mesh(postGeo, postMat);
  m.position.set(i % 2 ? 4.6 : -4.6, 0.8, -i * 6);
  m.castShadow = true;
  runRoot.add(m); posts.push(m);
}
const runBall = createBall('domnic');
runRoot.add(runBall.object3d);
runRoot.visible = false;

// ── Nahaufnahme ──
const closeRoot = new E.Group();
scene.add(closeRoot);
const closeFloor = new E.Mesh(E.geo.disc(4, 64), new E.LitMaterial({ color: '#141a2a', roughness: 0.8, envIntensity: 0.3 }));
closeFloor.receiveShadow = true;
closeRoot.add(closeFloor);
const closeBall = createBall('domnic');
closeBall.object3d.position.set(0, 0.55, 0);
closeRoot.add(closeBall.object3d);
closeRoot.visible = false;

function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight, Math.min(window.devicePixelRatio || 1, 2));
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

// ── Zustand ──
let mode = 'gallery';
let spin = true, yaw = 0;
const fxState = { dash: false, shield: false, magnet: false, multiplier: 1, invuln: false, hurt: 0, trick: null, lean: 0, homing: false, mood: 'normal', shrink: 0, airborne: false };
let autoRun = true;
const run = { s: 0, lane: 1, x: 0, y: 0.55, vy: 0, speed: 30, laneT: 0, jumpT: 1.2, air: false };
let overlayEl = null;
let closeOpts = { yaw: 0, back: false, dist: 2.6, menu: true };
let running = !location.hash.includes('paused');

function showLabels(v) { for (const it of items) it.label.style.display = v ? 'block' : 'none'; }
function clearOverlay() { if (overlayEl) { overlayEl.remove(); overlayEl = null; } }

window.__mode = async (m, skin, opts = {}) => {
  mode = m;
  galleryRoot.visible = m === 'gallery';
  runRoot.visible = m === 'run';
  closeRoot.visible = m === 'close';
  showLabels(m === 'gallery');
  clearOverlay();
  if (m === 'run') {
    if (skin) runBall.setSkin(skin);
    autoRun = opts.auto !== false;
    if (opts.speed) run.speed = opts.speed;
    setBend(opts.bendH ?? 0.0012, opts.bendV ?? -0.0011);
  } else setBend(0, 0);
  if (m === 'close') {
    if (skin) closeBall.setSkin(skin);
    closeOpts = { yaw: 0, back: false, dist: 2.6, menu: true, ...opts };
  }
  if (m === 'thumbs') {
    const ids = opts.ids || SKINS.map((s) => s.id);
    const t0 = performance.now();
    const map = await renderSkinThumbnails(renderer, ids, opts.size || 256);
    const el = document.createElement('div');
    el.style.cssText = 'position:absolute;inset:0;display:flex;flex-wrap:wrap;gap:10px;padding:16px;align-content:flex-start;background:repeating-conic-gradient(#2a3048 0 25%,#1c2134 0 50%) 0 0/24px 24px';
    for (const [id, url] of map) {
      const card = document.createElement('div');
      card.style.cssText = 'display:flex;flex-direction:column;align-items:center;font:600 12px system-ui;color:#fff;background:linear-gradient(#35407055,#10142255);border-radius:12px;padding:6px';
      const img = new Image(); img.src = url; img.width = opts.show || 170; img.height = opts.show || 170;
      card.append(img, document.createTextNode(id));
      el.appendChild(card);
    }
    uiRoot.appendChild(el);
    overlayEl = el;
    return { count: map.size, ms: Math.round(performance.now() - t0), sizes: [...map.values()].map((u) => u.length) };
  }
  return mode;
};
window.__bloom = (strength, threshold) => { renderer.post.bloomStrength = strength; if (threshold !== undefined) renderer.post.bloomThreshold = threshold; };
window.__fx = (o) => { Object.assign(fxState, o); return { ...fxState }; };
window.__skin = (id) => { runBall.setSkin(id); closeBall.setSkin(id); };
window.__yaw = (a) => { yaw = a; spin = false; };
window.__spin = (v) => { spin = v; };
window.__run = (o) => { Object.assign(run, o); autoRun = o.auto ?? autoRun; };
window.__env = (o) => { Object.assign(scene.env, o); };
window.__dd = { renderer, scene, camera, items, runBall, closeBall, pipeline: { stats: { fps: 0 } } };

const v3 = new E.Vector3();
const runSt = { speed: 0, scroll: 0, airborne: false, shrink: 0, dash: false, shield: false, magnet: false, multiplier: 1, invuln: false, hurt: 0, trick: null, lean: 0, homing: false, mood: 'normal', menu: false };
const menuSt = { speed: 0, scroll: 0, menu: true, mood: 'normal' };

function step(dt) {
  if (mode === 'gallery') {
    if (spin) yaw += dt * 0.5;
    for (const it of items) { it.ball.object3d.rotation.y = yaw; it.ball.update(dt, menuSt); }
  } else if (mode === 'close') {
    const st = closeOpts.menu ? { ...menuSt, ...fxState, menu: true } : { ...runSt, ...fxState, speed: closeOpts.speed || 0, scroll: (closeOpts.speed || 0) * dt };
    closeBall.object3d.rotation.y = closeOpts.yaw;
    closeBall.object3d.position.y = ballRadius(st.shrink || 0);
    closeBall.update(dt, st);
  } else if (mode === 'run') {
    const sp = run.speed * (fxState.dash ? 1.7 : 1);
    const scroll = sp * dt;
    run.s += scroll;
    if (autoRun) {
      run.laneT -= dt;
      if (run.laneT <= 0) { run.laneT = 0.9 + Math.random() * 0.8; run.lane = Math.max(0, Math.min(2, run.lane + (Math.random() < 0.5 ? -1 : 1))); }
      run.jumpT -= dt;
      if (run.jumpT <= 0 && !run.air) { run.jumpT = 1.6 + Math.random() * 1.5; run.vy = 13.5; run.air = true; }
    }
    const prevX = run.x;
    run.x += (laneX(run.lane) - run.x) * (1 - Math.exp(-16 * dt));
    const lean = Math.max(-1, Math.min(1, (run.x - prevX) / Math.max(dt, 1e-4) / 12));
    const r = ballRadius(fxState.shrink || 0);
    if (run.air) { run.vy -= 40 * dt; run.y += run.vy * dt; if (run.y <= r) { run.y = r; run.air = false; run.vy = 0; } } else run.y = r;
    Object.assign(runSt, fxState);
    runSt.speed = sp; runSt.scroll = scroll; runSt.airborne = run.air; runSt.lean = fxState.lean || lean;
    runBall.object3d.position.set(run.x, run.y, 0);
    runBall.update(dt, runSt);
    trackMat.uniforms.uOff.value = -run.s;
    for (const p of posts) { p.position.z += scroll; if (p.position.z > 10) p.position.z -= 240; }
  }
}

function renderView() {
  if (mode === 'gallery') {
    camera.fov = 40; camera.updateProjectionMatrix();
    camera.position.set(0, 4.2, -9.6);
    camera.lookAt(0, 0.2, 2.2);
    setBendReference(camera.position.z);
  } else if (mode === 'run') {
    camera.fov = fxState.dash ? CAMERA.dashFov : CAMERA.fov; camera.updateProjectionMatrix();
    camera.position.set(run.x * 0.6, CAMERA.height, CAMERA.distance);
    camera.lookAt(run.x * 0.4, 1.0, -CAMERA.lookAhead);
    setBendReference(camera.position.z);
  } else if (mode === 'close') {
    camera.fov = 30; camera.updateProjectionMatrix();
    const d = closeOpts.dist;
    const ang = (closeOpts.back ? Math.PI : 0) + (closeOpts.orbit || 0);
    const el = closeOpts.elev ?? 0.35;
    camera.position.set(Math.sin(ang) * d, 0.55 + el * d, -Math.cos(ang) * d);
    camera.lookAt(0, 0.55, 0);
    setBendReference(camera.position.z, 100);
  }
  if (mode === 'gallery') {
    camera.updateMatrixWorld();
    const w = window.innerWidth, h = window.innerHeight;
    for (const it of items) {
      v3.set(it.pos.x, 0.0, it.pos.z);
      camera.project(v3);
      it.label.style.left = ((v3.x * 0.5 + 0.5) * w) + 'px';
      it.label.style.top = ((-v3.y * 0.5 + 0.5) * h + 6) + 'px';
    }
  }
  if (mode !== 'thumbs') renderer.render(scene, camera);
}

// Kontaktabzug: rendert jeden Skin einzeln und setzt die Bilder in ein Raster.
window.__sheet = async (o = {}) => {
  const ids = o.ids || (o.fxList ? o.fxList.map(() => o.skin || 'domnic') : SKINS.map((s) => s.id));
  const cell = o.cell || 256, cols = o.cols || 5;
  const rows = Math.ceil(ids.length / cols);
  const sheet = document.createElement('canvas');
  sheet.width = cols * cell; sheet.height = rows * cell;
  const c2 = sheet.getContext('2d');
  c2.fillStyle = '#0b0f1c'; c2.fillRect(0, 0, sheet.width, sheet.height);
  running = false;
  const saveFx = { ...fxState };
  if (o.fx) Object.assign(fxState, o.fx);
  for (let i = 0; i < ids.length; i++) {
    if (o.fxList) { Object.assign(fxState, saveFx, o.fx || {}, o.fxList[i] || {}); }
    await window.__mode(o.run ? 'run' : 'close', ids[i], o.run
      ? { auto: o.auto ?? false, speed: o.speed || 30 }
      : { back: !!o.back, elev: o.elev, dist: o.dist || 2.6, menu: o.menu ?? !o.back, speed: o.speed || 0, orbit: o.orbit || 0, yaw: o.yaw || 0 });
    if (o.run) { run.lane = o.lane ?? 1; run.x = laneX(run.lane); }
    for (let k = 0; k < (o.frames || 20); k++) step(1 / 60);
    renderView();
    gpuSync();
    const W = canvas.width, H = canvas.height;
    const sz = Math.min(W, H) / (o.zoom || 1);
    const sx = (W - sz) / 2, sy = o.run ? Math.min(H - sz, Math.max(0, H * 0.62 - sz / 2)) : (H - sz) / 2;
    c2.drawImage(canvas, sx, sy, sz, sz, (i % cols) * cell, Math.floor(i / cols) * cell, cell, cell);
    c2.fillStyle = '#dfe9ff'; c2.font = '600 13px system-ui'; c2.fillText((o.labels && o.labels[i]) || ids[i], (i % cols) * cell + 8, Math.floor(i / cols) * cell + 18);
  }
  Object.assign(fxState, saveFx);
  clearOverlay();
  sheet.style.cssText = 'position:absolute;left:0;top:0;width:' + sheet.width + 'px;height:' + sheet.height + 'px';
  uiRoot.appendChild(sheet);
  overlayEl = sheet;
  return ids.length;
};

const syncPx = new Uint8Array(4);
function gpuSync() { const gl = renderer.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, syncPx); }
function frame(now) {
  if (!running) return;
  requestAnimationFrame(frame);
  const dt = Math.min(1 / 20, (now - (frame.last || now)) / 1000);
  frame.last = now;
  step(dt);
  renderView();
}
window.__pause = () => { running = false; };
window.__resume = () => { if (!running) { running = true; frame.last = undefined; requestAnimationFrame(frame); } };
window.__step = (n = 1, dt = 1 / 60) => { const t0 = performance.now(); for (let i = 0; i < n; i++) step(dt); renderView(); gpuSync(); return Math.round(performance.now() - t0) + ' ms'; };
requestAnimationFrame(frame);
