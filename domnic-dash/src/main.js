// Domnic Dash – Einstiegspunkt. Verdrahtet alle Module (siehe ARCHITECTURE.md).
import './ui/style.css';
import * as E from './engine/index.js';
import { bus } from './core/events.js';
import { save } from './core/save.js';
import { createInput } from './core/input.js';
import { createPipeline } from './render/pipeline.js';
import { createWorld } from './world/world.js';
import { createFX } from './fx/particles.js';
import { createBall, renderSkinThumbnails } from './art/ball/index.js';
import { createEntity } from './art/entities/index.js';
import { createAudio } from './audio/audio.js';
import { createGame } from './game/game.js';
import { createUI } from './ui/ui.js';

function showFatal(err) {
  console.error(err);
  const el = document.createElement('pre');
  el.style.cssText = 'position:fixed;left:12px;bottom:12px;right:12px;max-height:40vh;overflow:auto;z-index:9999;background:#200a;color:#ffb3b3;font:12px monospace;padding:10px;border:1px solid #f557;border-radius:8px;pointer-events:auto;white-space:pre-wrap';
  el.textContent = 'Fehler: ' + (err && (err.stack || err.message) || err);
  document.body.appendChild(el);
}
window.addEventListener('error', (e) => showFatal(e.error || e.message));
window.addEventListener('unhandledrejection', (e) => showFatal(e.reason));

function boot() {
  save.load();
  const canvas = document.getElementById('game');
  const uiRoot = document.getElementById('ui');

  const input = createInput(canvas);
  const pipeline = createPipeline(canvas, save.data.settings.quality);
  const world = createWorld(pipeline);
  const fx = createFX(pipeline.scene);
  const audio = createAudio(save);
  const art = { createBall, createEntity, renderSkinThumbnails, fx };
  const game = createGame({ E, pipeline, world, art, fx, audio, bus, save, input });
  const ui = createUI(uiRoot, { E, pipeline, world, art, fx, audio, bus, save, input, game });

  // Erste Nutzer-Geste entsperrt Audio (Browser-Autoplay-Regeln)
  const unlock = () => { audio.unlock(); window.removeEventListener('pointerdown', unlock, true); window.removeEventListener('keydown', unlock, true); };
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);

  // Für Tests/Debugging erreichbar
  window.__dd = { E, pipeline, world, fx, audio, art, game, ui, save, bus, input };
  // Test-Schnittstelle für die automatischen Prüfskripte (keine Netzwerkfunktion)
  window.__GAME_DEBUG__ = {
    getState() {
      const d = game.getDebugState ? game.getDebugState() : {};
      return {
        running: d.running ?? game.state === 'run',
        x: d.x ?? 0, y: d.y ?? 0, z: d.z ?? 0,
        state: game.state, score: d.score ?? 0,
        fps: pipeline.stats?.fps ?? 0,
        webgl: pipeline.webglVersion ?? (pipeline.renderer?.webglVersion ?? 2),
      };
    },
    start() { audio.unlock(); game.startRun({}); },
  };

  let last = performance.now();
  let fpsAcc = 0, fpsFrames = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000;
    last = now;
    if (!(dt > 0)) dt = 0;
    dt = Math.min(dt, 1 / 20); // Spikes abfangen
    fpsAcc += dt; fpsFrames++;
    if (fpsAcc >= 0.5) { pipeline.stats.fps = Math.round(fpsFrames / fpsAcc); fpsAcc = 0; fpsFrames = 0; }
    // Shader-Uhr (Wasser, Lava, Kugel-Muster) steht in der Pause still
    const r = pipeline.renderer;
    if (r && 'autoTime' in r) { r.autoTime = false; r.time = (r.time || 0) + (game.state === 'paused' ? 0 : dt); }
    try {
      input.update(dt);
      game.update(dt);
      audio.update(dt);
      ui.update(dt);
      pipeline.render(dt);
    } catch (e) {
      showFatal(e);
      throw e;
    }
  }
  requestAnimationFrame((t) => { last = t; frame(t); });

  const bootEl = document.getElementById('boot');
  if (bootEl) { bootEl.style.opacity = '0'; setTimeout(() => bootEl.remove(), 700); }
  bus.emit('app:ready', {});
}

try { boot(); } catch (e) { showFatal(e); }
