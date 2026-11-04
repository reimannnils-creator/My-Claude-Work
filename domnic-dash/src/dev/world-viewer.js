// Dev-Harness WELT: Pipeline + Welt ohne andere Module. Kamera wie im Spiel, simulierte Fahrt (30 m/s).
// URL-Hash: #zone=neon  |  #menu  |  #transition  |  #q=low|medium|high|ultra  |  #speed=40  |  #still
// Konsole/Tests: window.__setZone(id), __transition(id), __cam(x,y,z, lx,ly,lz), __info(), __speed(v), __fx(speed)
import * as THREE from 'three';
import { installBend } from '../core/bend.js';
import { createPipeline } from '../render/pipeline.js';
import { createWorld } from '../world/world.js';
import { CAMERA } from '../core/config.js';

installBend();
const hash = new URLSearchParams(location.hash.replace(/^#/, '').replace(/&/g, '&'));
const has = (k) => location.hash.includes(k);
const canvas = document.getElementById('game');
const pipeline = createPipeline(canvas, hash.get('q') || 'high');
const world = createWorld(pipeline);
const { scene, camera } = pipeline;

// Platzhalter-Kugel (verchromt, um die Umgebungsreflexion zu prüfen)
const ball = new THREE.Mesh(
  new THREE.SphereGeometry(0.55, 48, 32),
  new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: 1, roughness: 0.08 }),
);
ball.position.set(0, 0.55, 0);
ball.castShadow = true;
scene.add(ball);
const ball2 = new THREE.Mesh(new THREE.SphereGeometry(0.55, 32, 24), new THREE.MeshStandardMaterial({ color: '#2f7bff', metalness: 0.1, roughness: 0.35 }));
ball2.position.set(-2.4, 0.55, -14);
ball2.castShadow = true;
scene.add(ball2);
// Größenbezug: Block 2.2 × 4.2 (Wand) in der rechten Spur weit vorn
const wall = new THREE.Mesh(new THREE.BoxGeometry(2.2, 4.2, 3), new THREE.MeshStandardMaterial({ color: '#ff5a3a', roughness: 0.5 }));
wall.castShadow = true; wall.receiveShadow = true;
scene.add(wall);

let zone = (hash.get('zone') || 'sunreef');
let speed = +(hash.get('speed') || 30);
if (has('still')) speed = 0;
const menu = has('menu');
let s = 0, t = 0;
world.reset(0, zone);
const camOverride = { on: false, p: new THREE.Vector3(), l: new THREE.Vector3() };

if (has('transition')) {
  const ids = world.zones.map((z) => z.id);
  const next = ids[(ids.indexOf(zone) + 1) % ids.length];
  setTimeout(() => world.setZone(next, { atS: Math.ceil((s + 70) / 20) * 20 }), 300);
}

const info = document.createElement('div');
info.style.cssText = 'position:fixed;left:8px;top:8px;font:12px/1.35 monospace;color:#fff;background:#0008;padding:6px 8px;border-radius:6px;z-index:5;white-space:pre';
document.body.appendChild(info);
document.getElementById('boot')?.remove();

window.__dd = { pipeline, world, THREE };
window.__setZone = (id) => { zone = id; world.reset(s, id); return id; };
window.__transition = (id) => { world.setZone(id, { atS: Math.ceil((s + 60) / 20) * 20 }); };
window.__speed = (v) => { speed = v; };
window.__fx = (v) => pipeline.setSpeedEffect(v);
window.__cam = (x, y, z, lx, ly, lz) => { camOverride.on = true; camOverride.p.set(x, y, z); camOverride.l.set(lx, ly, lz); };
window.__camReset = () => { camOverride.on = false; };
window.__info = () => ({ ...pipeline.stats, calls: pipeline.renderer.info.render.calls, programs: pipeline.renderer.info.programs?.length, geometries: pipeline.renderer.info.memory.geometries, textures: pipeline.renderer.info.memory.textures, zone: world.zone.id, s: Math.round(s) });
window.__advance = (meters) => { s += meters; };

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  // Headless (Software-GL) ist langsam: Simulationsschritt fest 1/30 s, damit die Fahrt sichtbar ist
  const simDt = has('realtime') ? dt : 1 / 30;
  t += simDt;
  const scroll = menu ? speed * 0.25 * simDt : speed * simDt;
  s += scroll;
  world.update(simDt, { s, speed, scroll, time: t, playerX: 0, dash: false, menu });
  wall.position.set(2.4, 2.1, -(Math.ceil((s + 40) / 60) * 60 - s));
  if (wall.position.z > 8) wall.position.z -= 60;
  if (camOverride.on) {
    camera.position.copy(camOverride.p); camera.lookAt(camOverride.l);
  } else if (menu) {
    camera.position.set(3.2, 1.6, 4.2); camera.lookAt(0, 0.9, -3);
  } else {
    camera.position.set(0, CAMERA.height, CAMERA.distance); camera.lookAt(0, 1, -CAMERA.lookAhead);
  }
  ball.rotation.x -= scroll / 0.55;
  pipeline.render(simDt);
  if ((Math.floor(t * 4) % 2) === 0) {
    const st = pipeline.stats;
    info.textContent = `zone ${world.zone.id}  s=${s.toFixed(0)}  q=${pipeline.quality}\ncalls ${st.drawCalls} (scene ${st.sceneCalls})  tris ${(st.triangles / 1000).toFixed(0)}k  fps ${st.fps}`;
  }
}
requestAnimationFrame((tt) => { last = tt; frame(tt); });
