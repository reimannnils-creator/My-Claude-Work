// Render-Pipeline: WebGLRenderer + EffectComposer
//   RenderPass → UnrealBloom (halbe Auflösung, hoher Threshold) → Kombi-Pass (Speed/CA/Vignette/Flash/Grading)
//   → OutputPass (ACES + sRGB) → FXAA / SMAA (je nach Qualität). MSAA über Render-Target-Samples (high/ultra).
// API: siehe ARCHITECTURE.md (+ Erweiterungen: hemi, fill, settings, onQuality, setGrade, setBloom, setExposure).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { ComboShader } from './post.js';

/** Qualitätsstufen. deco/particles = Dichte-Faktoren für die Welt. */
export const QUALITY = {
  low:    { name: 'low',    pixelRatio: 1.0,  shadows: false, shadowSize: 1024, bloom: false, bloomScale: 0.5, msaa: 0, aa: 'fxaa', deco: 0.5,  particles: 0.45, blurTaps: 5,  anisotropy: 2 },
  medium: { name: 'medium', pixelRatio: 1.25, shadows: true,  shadowSize: 1024, bloom: true,  bloomScale: 0.5, msaa: 0, aa: 'fxaa', deco: 0.75, particles: 0.7,  blurTaps: 6,  anisotropy: 4 },
  high:   { name: 'high',   pixelRatio: 1.5,  shadows: true,  shadowSize: 2048, bloom: true,  bloomScale: 1.0, msaa: 4, aa: 'none', deco: 1.0,  particles: 1.0,  blurTaps: 8,  anisotropy: 8 },
  ultra:  { name: 'ultra',  pixelRatio: 2.0,  shadows: true,  shadowSize: 4096, bloom: true,  bloomScale: 1.0, msaa: 4, aa: 'smaa', deco: 1.3,  particles: 1.3,  blurTaps: 10, anisotropy: 16 },
};

export function createPipeline(canvas, quality = 'high') {
  if (!QUALITY[quality]) quality = 'high';
  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: false, powerPreference: 'high-performance', stencil: false, alpha: false,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  // PCFSoftShadowMap wurde in r18x entfernt – PCF mit weichem Vogel-Disk-Radius (shadow.radius) ist der Ersatz.
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false;
  renderer.setClearColor(0x000000, 1);

  const scene = new THREE.Scene();
  scene.background = null;
  scene.fog = new THREE.Fog(0x9fd8ef, 30, 280);

  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 420);
  camera.position.set(0, 3.4, 7.2);
  camera.lookAt(0, 1, -12);

  // ---- Licht ----
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
  sun.position.set(18, 42, -30);
  sun.target.position.set(0, 0, -12);
  sun.castShadow = true;
  const sc = sun.shadow.camera;
  sc.left = -22; sc.right = 22; sc.top = 26; sc.bottom = -26; sc.near = 1; sc.far = 160;
  sun.shadow.bias = -0.00035;
  sun.shadow.normalBias = 0.035;
  sun.shadow.radius = 3;
  sun.shadow.mapSize.set(2048, 2048);
  scene.add(sun, sun.target);

  const hemi = new THREE.HemisphereLight(0xbfe6ff, 0x5a4a3a, 1.1);
  scene.add(hemi);
  // Gegenlicht/Fülllicht (ohne Schatten) für Kanten-Lichter auf Kugel & Hindernissen
  const fill = new THREE.DirectionalLight(0x88aaff, 0.5);
  fill.position.set(-20, 12, 30);
  scene.add(fill);

  // ---- Post-Processing ----
  const size = new THREE.Vector2();
  function makeRT(samples) {
    renderer.getDrawingBufferSize(size);
    return new THREE.WebGLRenderTarget(Math.max(1, size.x), Math.max(1, size.y), {
      type: THREE.HalfFloatType, samples, depthBuffer: true, stencilBuffer: false,
    });
  }
  const composer = new EffectComposer(renderer, makeRT(0));
  const renderPass = new RenderPass(scene, camera);
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.55, 0.92);
  const bloomSetSize = bloomPass.setSize.bind(bloomPass);
  let bloomScale = 1;
  bloomPass.setSize = (w, h) => bloomSetSize(Math.max(2, Math.round(w * bloomScale)), Math.max(2, Math.round(h * bloomScale)));
  const comboPass = new ShaderPass(ComboShader);
  const outputPass = new OutputPass();
  const fxaaPass = new FXAAPass();
  const smaaPass = new SMAAPass();
  composer.addPass(renderPass);
  composer.addPass(bloomPass);
  composer.addPass(comboPass);
  composer.addPass(outputPass);
  composer.addPass(fxaaPass);
  composer.addPass(smaaPass);

  const cu = comboPass.uniforms;
  const stats = { fps: 60, drawCalls: 0, triangles: 0, sceneCalls: 0, frameMs: 16.7 };
  // Szene-Draw-Calls (ohne Post) messen
  const rpRender = renderPass.render.bind(renderPass);
  renderPass.render = (...a) => { rpRender(...a); stats.sceneCalls = renderer.info.render.calls; stats.triangles = renderer.info.render.triangles; };

  // Effekt-Zustand
  const fx = {
    speed: 0, speedTarget: 0,
    flash: 0, flashColor: new THREE.Color(1, 1, 1),
    vig: 0, vigTarget: 0, vigColor: new THREE.Color(1, 0, 0), vigColorTarget: new THREE.Color(1, 0, 0),
    slowMo: 0,
  };
  const qualityListeners = [];
  let time = 0, fpsAcc = 0, fpsN = 0;

  const api = {
    renderer, scene, camera, sun, hemi, fill, composer,
    quality, settings: QUALITY[quality],
    passes: { renderPass, bloomPass, comboPass, outputPass, fxaaPass, smaaPass },
    stats,

    resize() {
      const w = Math.max(1, canvas.clientWidth || window.innerWidth);
      const h = Math.max(1, canvas.clientHeight || window.innerHeight);
      renderer.setSize(w, h, false);
      composer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.getDrawingBufferSize(size);
      cu.uRes.value.set(size.x, size.y);
    },

    setQuality(q) {
      if (!QUALITY[q]) return;
      const prev = api.settings;
      const s = QUALITY[q];
      api.quality = q; api.settings = s;
      const pr = Math.min(window.devicePixelRatio || 1, s.pixelRatio);
      renderer.setPixelRatio(pr);
      composer.setPixelRatio(pr);
      if (!prev || prev.msaa !== s.msaa || composer.renderTarget1.samples !== s.msaa) {
        composer.reset(makeRT(s.msaa));
      }
      // Schatten
      sun.castShadow = s.shadows;
      if (sun.shadow.mapSize.x !== s.shadowSize) {
        sun.shadow.mapSize.set(s.shadowSize, s.shadowSize);
        if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
      }
      sun.shadow.radius = s.shadowSize >= 2048 ? 3.5 : 2;
      // Bloom
      bloomScale = s.bloomScale;
      bloomPass.enabled = s.bloom;
      // AA
      fxaaPass.enabled = s.aa === 'fxaa';
      smaaPass.enabled = s.aa === 'smaa';
      cu.uBlurTaps.value = s.blurTaps;
      api.resize();
      for (const fn of qualityListeners) { try { fn(s, q); } catch (e) { console.error(e); } }
    },
    /** Callback bei Qualitätswechsel (Welt passt Deko-Dichte an) */
    onQuality(fn) { qualityListeners.push(fn); return () => { const i = qualityListeners.indexOf(fn); if (i >= 0) qualityListeners.splice(i, 1); }; },

    setSpeedEffect(a) { fx.speedTarget = THREE.MathUtils.clamp(+a || 0, 0, 1); },
    setFlash(color, a = 0.6) {
      fx.flashColor.set(color ?? '#ffffff');
      fx.flash = Math.max(fx.flash, THREE.MathUtils.clamp(+a || 0, 0, 1));
    },
    setVignette(color, a = 0) {
      if (color) fx.vigColorTarget.set(color);
      fx.vigTarget = THREE.MathUtils.clamp(+a || 0, 0, 1);
    },
    setSlowMo(v) { fx.slowMo = THREE.MathUtils.clamp(+v || 0, 0, 1); },

    /** Farbkorrektur (Welt setzt pro Zone): { saturation, contrast, tint, lift, vignette } */
    setGrade({ saturation, contrast, tint, lift, vignette, ca } = {}) {
      if (saturation !== undefined) cu.uSat.value = saturation;
      if (contrast !== undefined) cu.uContrast.value = contrast;
      if (tint) cu.uTint.value.copy(tint);
      if (lift) cu.uLift.value.copy(lift);
      if (vignette !== undefined) cu.uBaseVig.value = vignette;
      if (ca !== undefined) cu.uCA.value = ca;
    },
    setBloom({ strength, radius, threshold } = {}) {
      if (strength !== undefined) bloomPass.strength = strength;
      if (radius !== undefined) bloomPass.radius = radius;
      if (threshold !== undefined) bloomPass.threshold = threshold;
    },
    setExposure(v) { renderer.toneMappingExposure = v; },

    render(dt = 1 / 60) {
      dt = Math.min(Math.max(dt, 0), 0.1);
      time += dt;
      fpsAcc += dt; fpsN++;
      if (fpsAcc >= 0.5) { stats.fps = Math.round(fpsN / fpsAcc); stats.frameMs = (fpsAcc / fpsN) * 1000; fpsAcc = 0; fpsN = 0; }
      // Effekte glätten
      fx.speed += (fx.speedTarget - fx.speed) * (1 - Math.exp(-dt * 7));
      if (fx.speed < 0.002 && fx.speedTarget === 0) fx.speed = 0;
      fx.flash = Math.max(0, fx.flash - dt * (1.6 + fx.flash * 2.2));
      fx.vig += (fx.vigTarget - fx.vig) * (1 - Math.exp(-dt * 5));
      fx.vigColor.lerp(fx.vigColorTarget, 1 - Math.exp(-dt * 6));
      cu.uTime.value = time;
      cu.uSpeed.value = fx.speed;
      cu.uFlash.value = fx.flash;
      cu.uFlashColor.value.copy(fx.flashColor);
      cu.uVig.value = fx.vig;
      cu.uVigColor.value.copy(fx.vigColor);

      renderer.info.reset();
      composer.render(dt);
      stats.drawCalls = renderer.info.render.calls;
    },

    /** Shader vorkompilieren (z. B. nach dem Laden) */
    compile() { try { renderer.compile(scene, camera); } catch (e) { console.warn(e); } },
  };

  window.addEventListener('resize', () => api.resize());
  api.settings = null;
  api.setQuality(quality);
  return api;
}
