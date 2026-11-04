// Render-Pipeline auf Basis der eigenen Engine (DashGL):
//   Schatten-Pass → Szene (HDR, MSAA je Stufe) → Bloom → Composite (Belichtung, Filmkurve, Sättigung/Kontrast/Tönung,
//   Vignette, Speedlines + radiale Unschärfe, chromatische Aberration, Blitz) → Canvas.
// API: siehe ARCHITECTURE.md (+ Erweiterungen: settings, onQuality, setGrade, setBloom, setExposure, webglVersion, compile).
import * as E from '../engine/index.js';

/** Qualitätsstufen der Welt (Dichte-Faktoren); Grafik-Details (Schatten, Bloom, MSAA, Pixeldichte) regelt die Engine. */
export const QUALITY = {
  low:    { name: 'low',    deco: 0.5,  particles: 0.45 },
  medium: { name: 'medium', deco: 0.75, particles: 0.7 },
  high:   { name: 'high',   deco: 1.0,  particles: 1.0 },
  ultra:  { name: 'ultra',  deco: 1.3,  particles: 1.3 },
};

export function createPipeline(canvas, quality = 'high') {
  if (!QUALITY[quality]) quality = 'high';
  const renderer = new E.Renderer(canvas, { quality });
  const scene = new E.Scene();
  scene.background = new E.Color(0x000000);
  scene.fog = { color: new E.Color(0x9fd8ef), near: 40, far: 290 };
  scene.ambient = { sky: new E.Color(0xbfe6ff), ground: new E.Color(0x5a4a3a), intensity: 0.9 };

  const camera = new E.PerspectiveCamera(62, 1, 0.1, 420);
  camera.position.set(0, 3.4, 7.2);
  camera.lookAt(0, 1, -12);

  const sun = new E.DirectionalLight(0xfff1dc, 2.6);
  sun.direction.set(0.45, 0.8, 0.4).normalize();
  sun.castShadow = true;
  sun.shadow.center.set(0, 0, -12);
  sun.shadow.extent = 24;
  sun.shadow.far = 160;
  scene.sun = sun;

  const post = renderer.post;
  const stats = { fps: 60, drawCalls: 0, triangles: 0, frameMs: 16.7 };
  const fx = {
    speed: 0, speedTarget: 0, flash: 0,
    vig: 0, vigTarget: 0, vigColor: new E.Color(0, 0, 0), vigColorTarget: new E.Color(1, 0, 0),
    baseVig: 0.25,
  };
  const black = new E.Color(0, 0, 0);
  const qualityListeners = [];
  let fpsAcc = 0, fpsN = 0;

  const api = {
    renderer, scene, camera, sun,
    quality, settings: QUALITY[quality],
    stats,
    get webglVersion() { return renderer.webglVersion; },

    resize() {
      const w = Math.max(1, canvas.clientWidth || window.innerWidth);
      const h = Math.max(1, canvas.clientHeight || window.innerHeight);
      renderer.setSize(w, h, Math.min(window.devicePixelRatio || 1, 2));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },

    setQuality(q) {
      if (!QUALITY[q]) return;
      api.quality = q; api.settings = QUALITY[q];
      renderer.setQuality(q);
      api.resize();
      for (const fn of qualityListeners) { try { fn(api.settings, q); } catch (e) { console.error(e); } }
    },
    /** Callback bei Qualitätswechsel (Welt passt Deko-Dichte an) */
    onQuality(fn) { qualityListeners.push(fn); return () => { const i = qualityListeners.indexOf(fn); if (i >= 0) qualityListeners.splice(i, 1); }; },

    setSpeedEffect(a) { fx.speedTarget = Math.min(1, Math.max(0, +a || 0)); },
    setFlash(color, a = 0.6) {
      post.flashColor.set(color ?? '#ffffff');
      fx.flash = Math.max(fx.flash, Math.min(1, Math.max(0, +a || 0)));
    },
    setVignette(color, a = 0) {
      if (color) fx.vigColorTarget.set(color);
      fx.vigTarget = Math.min(1, Math.max(0, +a || 0));
    },
    setSlowMo() {},

    /** Farbkorrektur (setzt die Welt pro Zone): { saturation, contrast, tint (Color), vignette, ca } */
    setGrade({ saturation, contrast, tint, vignette, ca } = {}) {
      if (saturation !== undefined) post.saturation = saturation;
      if (contrast !== undefined) post.contrast = contrast;
      if (tint) post.tint.copy(tint);
      if (vignette !== undefined) fx.baseVig = vignette;
      if (ca !== undefined) post.aberration = ca;
    },
    setBloom({ strength, radius, threshold } = {}) {
      if (strength !== undefined) post.bloomStrength = strength;
      if (radius !== undefined) post.bloomRadius = radius;
      if (threshold !== undefined) post.bloomThreshold = threshold;
    },
    setExposure(v) { post.exposure = v; },

    render(dt = 1 / 60) {
      dt = Math.min(Math.max(dt, 0), 0.1);
      fpsAcc += dt; fpsN++;
      if (fpsAcc >= 0.5) { stats.fps = Math.round(fpsN / fpsAcc); stats.frameMs = (fpsAcc / fpsN) * 1000; fpsAcc = 0; fpsN = 0; }
      fx.speed += (fx.speedTarget - fx.speed) * (1 - Math.exp(-dt * 7));
      if (fx.speed < 0.002 && fx.speedTarget === 0) fx.speed = 0;
      fx.flash = Math.max(0, fx.flash - dt * (1.6 + fx.flash * 2.2));
      fx.vig += (fx.vigTarget - fx.vig) * (1 - Math.exp(-dt * 5));
      fx.vigColor.lerp(fx.vigColorTarget, 1 - Math.exp(-dt * 6));
      post.speed = fx.speed;
      post.flashAlpha = fx.flash * 0.75;
      post.vignette = Math.min(1, fx.baseVig + fx.vig * 0.85);
      post.vignetteColor.copy(black).lerp(fx.vigColor, fx.vig / Math.max(1e-3, fx.baseVig * 0.6 + fx.vig));
      renderer.render(scene, camera);
      stats.drawCalls = renderer.info.drawCalls;
      stats.triangles = renderer.info.triangles;
    },

    /** Shader vorab bauen (z. B. im Ladebildschirm) */
    compile() { try { renderer.compile(scene, camera); } catch (e) { console.warn(e); } },
    precompile() { api.compile(); },
  };

  window.addEventListener('resize', () => api.resize());
  api.setQuality(quality);
  return api;
}
