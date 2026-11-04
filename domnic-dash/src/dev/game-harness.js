// Gameplay-Testbett (nur Entwicklung): Spiel-Logik mit schlichten Platzhaltern auf der eigenen Engine –
// unabhängig vom Stand von Welt/Kugel/Entities/FX/Audio/UI.
// Bauen:  node build.mjs --entry src/dev/game-harness.js --out <SCRATCH>/harness.html
// Im Browser: Leertaste/Pfeile/Wischen wie im Spiel, Taste B = Boss, O = Autopilot, G = Unverwundbar.
import * as E from '../engine/index.js';
import { bus } from '../core/events.js';
import { save } from '../core/save.js';
import { createInput } from '../core/input.js';
import { HEIGHTS, TRACK_HALF_WIDTH, LANE_WIDTH } from '../core/config.js';
import { ZONES } from '../data/zones.js';
import { createGame } from '../game/game.js';

const COL = {
  shard: '#3ff0ff', prism: '#ff7af5', pu_magnet: '#ff4fd8', pu_shield: '#4fb3ff', pu_multiplier: '#ffd34d', pu_dash: '#7dff6b', pu_megashard: '#39e6ff',
  obstacle_low: '#ff6a3d', obstacle_arch: '#ffb03a', obstacle_wall: '#8a7cff', obstacle_spikes: '#ff3d6a', obstacle_mover: '#c86bff',
  bot_crawler: '#ff4d4d', bot_flyer: '#ff8c1a', bot_spiked: '#d61f5a', bot_roller: '#ff5f1f', boss_mine: '#ff2020', boss_laser: '#ff2a6a',
  speedpad: '#3dffb0', spring: '#ffe53d', ramp: '#3db8ff', loop: '#7dd3ff', homing_reticle: '#7dff6b', boss_vektor: '#55607a',
};
const ZONE_TINT = { sunreef: '#8fd3ff', crystal: '#9b7cff', neon: '#2a1a4a', ember: '#ff8a5a', cloud: '#cfe9ff', frost: '#bfe6ff' };
const mats = new Map();
const mat = (c, glow = 0.15) => { const k = c + glow; if (!mats.has(k)) mats.set(k, new E.LitMaterial({ color: c, emissive: c, emissiveIntensity: glow, roughness: 0.5 })); return mats.get(k); };
const meshAt = (geo, c, x, y, z, glow) => { const m = new E.Mesh(geo, mat(c, glow)); m.position.set(x, y, z); m.castShadow = true; return m; };

function createEntity(kind, opts = {}) {
  const g = new E.Group();
  const c = COL[kind] || '#ff4444';
  const ent = { kind, object3d: g, update() {}, reset() {}, dispose() {} };
  switch (kind) {
    case 'shard': g.add(meshAt(E.geo.octahedron(0.26), c, 0, 0, 0, 1.2)); ent.update = (dt) => { g.rotation.y += dt * 3; }; break;
    case 'prism': g.add(meshAt(E.geo.octahedron(0.4), c, 0, 0, 0, 1.5)); break;
    case 'obstacle_low': g.add(meshAt(E.geo.box(2.0, HEIGHTS.lowBarrier, 0.7), c, 0, HEIGHTS.lowBarrier / 2, 0)); break;
    case 'obstacle_arch': g.add(meshAt(E.geo.box(2.2, HEIGHTS.highBarTop - HEIGHTS.highBarBottom, 0.6), c, 0, (HEIGHTS.highBarTop + HEIGHTS.highBarBottom) / 2, 0)); break;
    case 'obstacle_wall': g.add(meshAt(E.geo.box(2.2, HEIGHTS.wall, opts.length || 8), c, 0, HEIGHTS.wall / 2, 0)); break;
    case 'obstacle_spikes': g.add(meshAt(E.geo.box(2.0, HEIGHTS.spikes, 1.1), c, 0, HEIGHTS.spikes / 2, 0)); break;
    case 'obstacle_mover': g.add(meshAt(E.geo.box(2.0, 2.2, 1.0), c, 0, 1.1, 0)); break;
    case 'bot_crawler': g.add(meshAt(E.geo.box(1.4, 0.9, 1.1), c, 0, 0.45, 0, 0.4)); break;
    case 'bot_flyer': g.add(meshAt(E.geo.box(1.4, 1.1, 1.1), c, 0, 0, 0, 0.4)); break;
    case 'bot_spiked': g.add(meshAt(E.geo.cone(0.7, 1.3, 8), c, 0, 0.65, 0, 0.4)); break;
    case 'bot_roller': g.add(meshAt(E.geo.cylinder(0.6, 0.6, 1.0, 16).rotateZ(Math.PI / 2), c, 0, 0.6, 0, 0.4)); break;
    case 'boss_mine': g.add(meshAt(E.geo.sphere(0.5, 16, 10), c, 0, 0.5, 0, 1.2)); break;
    case 'boss_laser': {
      const y = opts.height === 'high' ? [HEIGHTS.highBarBottom, 1.35] : [0, 0.6];
      const beam = meshAt(E.geo.box(TRACK_HALF_WIDTH * 2, y[1] - y[0], 0.3), c, 0, (y[0] + y[1]) / 2, 0, 2);
      g.add(beam);
      ent.setState = (s) => { beam.scale.y = s === 'warn' ? 0.25 : 1; };
      break;
    }
    case 'speedpad': g.add(meshAt(E.geo.box(2.0, 0.08, 2.4), c, 0, 0.04, 0, 1)); break;
    case 'spring': g.add(meshAt(E.geo.box(1.8, 0.5, 1.8), c, 0, 0.25, 0, 0.6)); break;
    case 'ramp': { const m = meshAt(E.geo.box(2.2, 0.3, 6.2), c, 0, 0.8, 0); m.rotation.x = Math.atan2(1.6, 6); g.add(m); break; }
    case 'loop': { const m = meshAt(E.geo.torus(6.2, 0.35, 10, 48), c, 0, 6, 0, 0.5); m.rotation.y = Math.PI / 2; g.add(m); break; }
    case 'homing_reticle': { const m = meshAt(E.geo.torus(0.9, 0.06, 6, 24), c, 0, 0, 0, 2); g.add(m); ent.update = (dt) => { m.rotation.z += dt * 4; }; break; }
    case 'boss_vektor': {
      g.add(meshAt(E.geo.box(6, 2.2, 2.2), c, 0, 0, 0, 0.2));
      const wp = new E.Group(); wp.position.set(0, -0.6, 1.3); g.add(wp);
      wp.add(meshAt(E.geo.sphere(0.5, 12, 8), '#ff3030', 0, 0, 0, 2));
      ent.weakPoint = wp;
      ent.setState = (s) => { g.children[0].scale.y = s === 'overheat' ? 1.15 : 1; };
      break;
    }
    default: g.add(meshAt(E.geo.icosphere(0.45, 1), c, 0, 0, 0, 0.8)); break;
  }
  return ent;
}

function createBall() {
  const g = new E.Group();
  const body = meshAt(E.geo.sphere(0.55, 24, 16), '#1f6bff', 0, 0, 0, 0.1);
  const eye = meshAt(E.geo.box(0.5, 0.14, 0.1), '#39e6ff', 0, 0.12, -0.52, 2);
  g.add(body, eye);
  return {
    object3d: g, setSkin() {},
    update(dt, st) {
      const s = 1 - (st.shrink || 0) * 0.45;
      body.scale.set(s, s, s); eye.position.y = 0.12 * s; eye.position.z = -0.52 * s;
      body.rotation.x -= (st.speed || 0) * dt / 0.55;
      g.visible = !(st.invuln && Math.floor(performance.now() / 70) % 2);
    },
    dispose() {},
  };
}

function createTestPipeline(canvas) {
  const renderer = new E.Renderer(canvas, { quality: 'medium' });
  const scene = new E.Scene();
  scene.background = new E.Color('#8fd3ff');
  scene.fog = { color: new E.Color('#8fd3ff'), near: 70, far: 260 };
  const sun = new E.DirectionalLight('#ffffff', 2.2); sun.castShadow = true; scene.sun = sun;
  const camera = new E.PerspectiveCamera(62, 1, 0.1, 600);
  let flash = 0;
  const api = {
    renderer, scene, camera, sun, quality: 'medium', stats: { fps: 60, drawCalls: 0 },
    resize() { const w = window.innerWidth, h = window.innerHeight; renderer.setSize(w, h, Math.min(1.5, window.devicePixelRatio || 1)); camera.aspect = w / h; camera.updateProjectionMatrix(); },
    setQuality(q) { api.quality = q; renderer.setQuality?.(q); },
    setSpeedEffect(a) { renderer.post.speed = a; },
    setFlash(c, a) { renderer.post.flashColor.set(c); flash = Math.max(flash, a); },
    setVignette(c, a) { if (a > 0) renderer.post.vignetteColor.set(c); else renderer.post.vignetteColor.set('#000000'); renderer.post.vignette = 0.2 + a; },
    render(dt) { flash = Math.max(0, flash - dt * 3); renderer.post.flashAlpha = flash; renderer.render(scene, camera); api.stats.drawCalls = renderer.info?.drawCalls || 0; },
  };
  window.addEventListener('resize', api.resize); api.resize();
  return api;
}

function createTestWorld(pipeline) {
  const scene = pipeline.scene;
  const ground = new E.Mesh(E.geo.box(TRACK_HALF_WIDTH * 2, 0.2, 420), mat('#d9c8a0', 0)); ground.position.set(0, -0.1, -190); ground.receiveShadow = true;
  scene.add(ground);
  const marks = [];
  for (let i = 0; i < 44; i++) for (const x of [-LANE_WIDTH / 2, LANE_WIDTH / 2]) { const m = meshAt(E.geo.box(0.12, 0.02, 3), '#ffffff', x, 0.01, 0, 0.4); m.castShadow = false; scene.add(m); marks.push(m); }
  let zone = ZONES[0];
  return {
    zones: ZONES, get zone() { return zone; },
    reset(_s, id) { this.setZone(id || 'sunreef'); },
    setZone(id) { zone = ZONES.find((z) => z.id === id) || zone; const c = ZONE_TINT[zone.id] || '#8fd3ff'; scene.background.set(c); scene.fog.color.set(c); },
    update(_dt, ctx) {
      const s = ctx.s || 0;
      for (let i = 0; i < marks.length; i++) { const k = i >> 1; marks[i].position.z = -(((k * 10 - s) % 440 + 440) % 440) + 20; }
      pipeline.sun.shadow.center.set(0, 0, -10);
    },
  };
}

function hudOverlay(game) {
  const el = document.createElement('pre');
  el.style.cssText = 'position:fixed;left:8px;top:8px;margin:0;z-index:20;font:12px/1.35 monospace;color:#fff;background:#0008;padding:8px 10px;border-radius:8px;pointer-events:none;white-space:pre-wrap;max-width:46vw';
  document.body.appendChild(el);
  const pops = [];
  let tut = '', qte = '';
  bus.on('popup', (p) => { pops.unshift(p.text); pops.length = Math.min(pops.length, 6); });
  bus.on('tutorial', (p) => { tut = p.id ? `${p.text}  [${p.keys || ''}]` : ''; });
  bus.on('qte', (p) => { qte = p.active ? `QTE ${p.sequence.map((d, i) => (i < p.index ? '·' : d)).join(' ')}  ${p.timeLeft.toFixed(1)}s` : ''; });
  bus.on('hud', (h) => {
    el.textContent = `${game.state}  ${h.distance} m  ${h.speed.toFixed(1)} m/s\nPunkte ${h.score}  x${h.multiplier}  Splitter ${h.shards}  Kombo ${h.combo}\nDash ${(h.dash * 100) | 0}%${h.dashReady ? ' BEREIT' : ''}${h.dashActive ? ' AKTIV' : ''}  ${h.powerups.map((p) => p.id + ' ' + p.remaining.toFixed(1)).join('  ')}\n${tut}\n${qte}\n${pops.join('\n')}`;
  });
  bus.on('game:state', (p) => { if (p.state !== 'run' && p.state !== 'countdown') el.textContent = p.state + (p.state === 'menu' ? '  – Klick/Taste: Start' : ''); });
}

function boot() {
  save.load();
  const canvas = document.getElementById('game');
  const input = createInput(canvas);
  const pipeline = createTestPipeline(canvas);
  const world = createTestWorld(pipeline);
  const fx = { burst() {}, update() {}, clear() {} };
  const audio = { unlock() {}, sfx() {}, music() {}, setVolumes() {}, setIntensity() {}, setPaused() {}, update() {} };
  const art = { createBall, createEntity, renderSkinThumbnails: async () => new Map(), fx };
  const game = createGame({ E, pipeline, world, art, fx, audio, bus, save, input });
  hudOverlay(game);
  window.__dd = { E, pipeline, world, fx, audio, art, game, save, bus, input, ui: { update() {} } };
  window.__GAME_DEBUG__ = { getState: () => game.getDebugState(), start: () => game.startRun({}) };
  const startIfMenu = () => { if (game.state === 'menu' || game.state === 'gameover') game.startRun({}); };
  canvas.addEventListener('pointerdown', startIfMenu);
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyB') game.debug.spawnBoss();
    else if (e.code === 'KeyO') game.debug.autopilot = !game.debug.autopilot;
    else if (e.code === 'KeyG') game.debug.godMode = !game.debug.godMode;
    else if (e.code === 'Escape' && game.state === 'reviveOffer') game.declineRevive();
    else if (game.state === 'menu') startIfMenu();
  });
  bus.on('reviveOffer', () => setTimeout(() => game.state === 'reviveOffer' && game.revive(), 600));
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(Math.max(0, (now - last) / 1000), 1 / 20);
    last = now;
    input.update(dt); game.update(dt); pipeline.render(dt);
  }
  requestAnimationFrame((t) => { last = t; frame(t); });
  document.getElementById('boot')?.remove();
}
boot();
