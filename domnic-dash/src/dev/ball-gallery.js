// Dev-Harness KUGEL: Galerie aller Skins auf Drehtellern, Lauf-Ansicht von hinten (wie im Spiel),
// Nahaufnahmen, Effekt-Toggles und Vorschaubild-Test.
//   window.__mode('gallery' | 'run' | 'close' | 'thumbs', skinId?, opts?)
//   window.__fx({ dash, shield, magnet, multiplier, invuln, hurt, trick, lean, homing, mood, shrink, airborne, speed })
//   window.__skin(id), window.__yaw(rad), window.__spin(bool), window.__t(seconds)  (Zeit vorspulen)
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { installBend, setBend, setBendReference, BEND_GLSL } from '../core/bend.js';
import { SKINS } from '../data/skins.js';
import { CAMERA, laneX } from '../core/config.js';
import { createBall, renderSkinThumbnails, ballRadius } from '../art/ball/index.js';

installBend();

const canvas = document.getElementById('game');
const uiRoot = document.getElementById('ui');
document.getElementById('boot')?.remove();
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environment = envTex;
scene.environmentIntensity = 0.75;
scene.background = new THREE.Color('#0b0f1c');
scene.backgroundBlurriness = 0;
scene.fog = new THREE.Fog('#0b0f1c', 30, 140);

const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 400);
const sun = new THREE.DirectionalLight('#fff4e6', 2.4);
sun.position.set(-6, 12, -8);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -14; sun.shadow.camera.right = 14; sun.shadow.camera.top = 14; sun.shadow.camera.bottom = -14;
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target, new THREE.HemisphereLight('#bcd6ff', '#30263a', 0.5));

// ── Galerie-Boden ──
const galleryRoot = new THREE.Group();
scene.add(galleryRoot);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ color: '#161b2b', roughness: 0.8, metalness: 0.0, envMapIntensity: 0.25 }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
galleryRoot.add(floor);

const COLS = 5, GAP_X = 2.3, GAP_Z = 2.5;
const pedestalGeo = new THREE.CylinderGeometry(0.62, 0.7, 0.16, 48);
const pedestalMat = new THREE.MeshStandardMaterial({ color: '#232a3d', roughness: 0.45, metalness: 0.6, envMapIntensity: 0.4 });
const items = SKINS.map((s, i) => {
  const row = Math.floor(i / COLS), col = i % COLS;
  const inRow = Math.min(COLS, SKINS.length - row * COLS);
  const x = (col - (inRow - 1) / 2) * GAP_X;
  const z = row * GAP_Z;
  const ped = new THREE.Mesh(pedestalGeo, pedestalMat);
  ped.position.set(x, 0.08, z); ped.receiveShadow = true; ped.castShadow = true;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.012, 6, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color(s.colors[1]).multiplyScalar(2.2) }));
  ring.rotation.x = Math.PI / 2; ring.position.set(x, 0.165, z);
  galleryRoot.add(ped, ring);
  const ball = createBall(s.id);
  ball.object3d.position.set(x, 0.16 + 0.55, z);
  galleryRoot.add(ball.object3d);
  const label = document.createElement('div');
  label.textContent = s.name;
  label.style.cssText = 'position:absolute;transform:translate(-50%,0);font:600 13px system-ui,sans-serif;letter-spacing:.08em;color:#dfe9ff;text-shadow:0 1px 3px #000;white-space:nowrap;pointer-events:none';
  uiRoot.appendChild(label);
  return { skin: s, ball, label, pos: new THREE.Vector3(x, 0, z) };
});

// ── Lauf-Ansicht ──
const runRoot = new THREE.Group();
scene.add(runRoot);
const trackMat = new THREE.ShaderMaterial({
  uniforms: { uOff: { value: 0 } },
  vertexShader: `${BEND_GLSL}
  varying vec3 vW;
  void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; w = dd_bend(w); gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `uniform float uOff; varying vec3 vW;
  void main(){
    float z = vW.z - uOff;
    float x = vW.x;
    vec3 c = vec3(0.05, 0.06, 0.1);
    float tile = step(0.5, fract(z / 4.0)) * 0.015;
    c += tile;
    float lane = 0.0;
    for (int i = 0; i < 2; i++) { float lx = -1.2 + 2.4 * float(i); lane = max(lane, (1.0 - smoothstep(0.03, 0.06, abs(x - lx))) * step(0.45, fract(z / 3.0))); }
    float edge = 1.0 - smoothstep(0.05, 0.12, abs(abs(x) - 4.1));
    c += vec3(0.5, 0.6, 0.9) * lane * 0.5 + vec3(0.2, 0.7, 1.0) * edge * 1.5;
    float grid = 1.0 - smoothstep(0.0, 0.04, abs(fract(z / 2.0) - 0.5) - 0.47);
    c += vec3(0.04, 0.05, 0.08) * grid;
    float fog = smoothstep(40.0, 160.0, -vW.z);
    c = mix(c, vec3(0.043, 0.06, 0.11), fog);
    gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`,
});
const track = new THREE.Mesh(new THREE.PlaneGeometry(9, 260, 1, 180), trackMat);
track.rotation.x = -Math.PI / 2; track.position.z = -110;
runRoot.add(track);
// Seitenpfosten für Tempo-Gefühl
const postGeo = new THREE.BoxGeometry(0.25, 1.6, 0.25);
const postMat = new THREE.MeshStandardMaterial({ color: '#2a3350', emissive: '#1a4cff', emissiveIntensity: 0.6, roughness: 0.4 });
const posts = [];
for (let i = 0; i < 40; i++) {
  const m = new THREE.Mesh(postGeo, postMat);
  m.position.set(i % 2 ? 4.6 : -4.6, 0.8, -i * 6);
  m.castShadow = true;
  runRoot.add(m); posts.push(m);
}
const runBall = createBall('domnic');
runRoot.add(runBall.object3d);
runRoot.visible = false;

// ── Nahaufnahme ──
const closeRoot = new THREE.Group();
scene.add(closeRoot);
const closeFloor = new THREE.Mesh(new THREE.CircleGeometry(4, 64), new THREE.MeshStandardMaterial({ color: '#141a2a', roughness: 0.75, metalness: 0.0, envMapIntensity: 0.25 }));
closeFloor.rotation.x = -Math.PI / 2; closeFloor.receiveShadow = true;
closeRoot.add(closeFloor);
const closeBall = createBall('domnic');
closeBall.object3d.position.set(0, 0.55, 0);
closeRoot.add(closeBall.object3d);
closeRoot.visible = false;

// ── Composer ──
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.6, 0.45, 0.92);
composer.addPass(bloom);
composer.addPass(new OutputPass());

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  composer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

// ── Zustand ──
let mode = 'gallery';
let spin = true, yaw = 0;
const fxState = { dash: false, shield: false, magnet: false, multiplier: 1, invuln: false, hurt: 0, trick: null, lean: 0, homing: false, mood: 'normal', shrink: 0, airborne: false };
let autoRun = true;
const run = { s: 0, lane: 1, x: 0, y: 0.55, vy: 0, speed: 30, laneT: 0, jumpT: 1.2, air: false };
let thumbsEl = null;
let closeOpts = { yaw: 0, back: false, dist: 2.6, menu: true };

function showLabels(v) { for (const it of items) it.label.style.display = v ? 'block' : 'none'; }

window.__mode = async (m, skin, opts = {}) => {
  mode = m;
  galleryRoot.visible = m === 'gallery';
  runRoot.visible = m === 'run';
  closeRoot.visible = m === 'close';
  showLabels(m === 'gallery');
  if (thumbsEl) { thumbsEl.remove(); thumbsEl = null; }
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
    thumbsEl = el;
    return { count: map.size, ms: Math.round(performance.now() - t0), sizes: [...map.values()].map((u) => u.length) };
  }
  return mode;
};
window.__bloom = (strength, threshold) => { bloom.strength = strength; if (threshold !== undefined) bloom.threshold = threshold; };
// Kontaktabzug: rendert jeden Skin einzeln (Nahaufnahme) und setzt die Bilder in ein Raster.
window.__sheet = async (o = {}) => {
  const ids = o.ids || SKINS.map((s) => s.id);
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
    await window.__mode(o.run ? 'run' : 'close', ids[i], o.run ? { auto: o.auto ?? false, speed: o.speed || 30 } : { back: !!o.back, elev: o.elev, dist: o.dist || 2.6, menu: o.menu ?? !o.back, speed: o.speed || 0, orbit: o.orbit || 0, yaw: o.yaw || 0 });
    if (o.run) { run.lane = 1; run.x = 0; }
    for (let k = 0; k < (o.frames || 20); k++) step(1 / 60);
    renderView(1 / 60);
    const W = canvas.width, H = canvas.height;
    const z = o.zoom || 1;
    const sz = Math.min(W, H) / z;
    const sx = (W - sz) / 2, sy = (o.run ? H * 0.62 - sz / 2 : (H - sz) / 2);
    c2.drawImage(canvas, sx, Math.max(0, sy), sz, sz, (i % cols) * cell, Math.floor(i / cols) * cell, cell, cell);
    c2.fillStyle = '#dfe9ff'; c2.font = '600 13px system-ui'; c2.fillText(ids[i], (i % cols) * cell + 8, Math.floor(i / cols) * cell + 18);
  }
  Object.assign(fxState, saveFx);
  if (thumbsEl) thumbsEl.remove();
  sheet.style.cssText = 'position:absolute;left:0;top:0;width:' + sheet.width + 'px;height:' + sheet.height + 'px';
  uiRoot.appendChild(sheet);
  thumbsEl = sheet;
  return ids.length;
};
window.__fx = (o) => { Object.assign(fxState, o); return { ...fxState }; };
window.__skin = (id) => { runBall.setSkin(id); closeBall.setSkin(id); };
window.__yaw = (a) => { yaw = a; spin = false; };
window.__spin = (v) => { spin = v; };
window.__run = (o) => { Object.assign(run, o); autoRun = o.auto ?? autoRun; };
let simTime = 0;
window.__t = (sec) => { const steps = Math.round(sec * 60); for (let i = 0; i < steps; i++) step(1 / 60); };
window.__dd = { renderer, scene, camera, items, runBall, closeBall, pipeline: { stats: { fps: 0 } } };

const v3 = new THREE.Vector3();
const runSt = { speed: 0, scroll: 0, airborne: false, shrink: 0, dash: false, shield: false, magnet: false, multiplier: 1, invuln: false, hurt: 0, trick: null, lean: 0, homing: false, mood: 'normal', menu: false };
const menuSt = { speed: 0, scroll: 0, menu: true, mood: 'normal' };

function step(dt) {
  simTime += dt;
  if (mode === 'gallery') {
    if (spin) yaw += dt * 0.5;
    for (const it of items) {
      it.ball.object3d.rotation.y = yaw;
      it.ball.update(dt, menuSt);
    }
  } else if (mode === 'close') {
    const st = closeOpts.menu ? { ...menuSt, ...fxState, menu: true } : { ...runSt, ...fxState, speed: closeOpts.speed || 0 };
    closeBall.object3d.rotation.y = closeOpts.yaw;
    const sh = st.shrink || 0;
    closeBall.object3d.position.y = ballRadius(sh);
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
    const tx = laneX(run.lane);
    const prevX = run.x;
    run.x += (tx - run.x) * (1 - Math.exp(-16 * dt));
    const lean = Math.max(-1, Math.min(1, (run.x - prevX) / dt / 12));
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

let running = !location.hash.includes("paused");
function renderView(dt) {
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
    const ang = closeOpts.back ? Math.PI : 0;
    const el = closeOpts.elev ?? 0.35;
    camera.position.set(Math.sin(ang + (closeOpts.orbit || 0)) * d, 0.55 + el * d, -Math.cos(ang + (closeOpts.orbit || 0)) * d);
    camera.lookAt(0, 0.55, 0);
    setBendReference(camera.position.z, 100);
  }
  if (mode === 'gallery') {
    const w = window.innerWidth, h = window.innerHeight;
    for (const it of items) {
      v3.set(it.pos.x, 0.0, it.pos.z).project(camera);
      it.label.style.left = ((v3.x * 0.5 + 0.5) * w) + 'px';
      it.label.style.top = ((-v3.y * 0.5 + 0.5) * h + 6) + 'px';
    }
  }
  if (mode !== 'thumbs') composer.render(dt);
  else renderer.setClearColor('#000', 1);
}
function frame(now) {
  if (!running) return;
  requestAnimationFrame(frame);
  const dt = Math.min(1 / 20, (now - (frame.last || now)) / 1000);
  frame.last = now;
  step(dt);
  renderView(dt);
}
window.__pause = () => { running = false; };
window.__resume = () => { if (!running) { running = true; frame.last = undefined; requestAnimationFrame(frame); } };
// n Schritte simulieren und genau ein Bild rendern (für Screenshots im langsamen Software-GL)
window.__step = (n = 1, dt = 1 / 60) => { const t0 = performance.now(); for (let i = 0; i < n; i++) step(dt); renderView(dt); renderer.getContext().finish(); return Math.round(performance.now() - t0) + ' ms'; };
requestAnimationFrame(frame);
