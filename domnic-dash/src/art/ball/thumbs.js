// Vorschaubilder der Skins für Shop-Karten: eigene Offscreen-Szene (RoomEnvironment/PMREM, Studio-Licht),
// HDR-Render (2× Supersampling) → kleiner Bloom → ACES + sRGB → PNG mit Transparenz.
// Der Renderer-Zustand (RenderTarget, ClearColor/Alpha, autoClear, Tonemapping …) wird danach wiederhergestellt.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { bendUniform } from '../../core/bend.js';
import { SKINS } from '../../data/skins.js';
import { createBall } from './ball.js';
import { U } from './shell.js';
import { setFallbackEnv, isFallbackEnv } from './env.js';
import { GLSL_TONEMAP } from './glsl.js';

const FS_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const BRIGHT_FRAG = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 uTexel;
varying vec2 vUv;
void main() {
  vec4 c = texture2D(tSrc, vUv + uTexel * vec2(-1.0, -1.0)) + texture2D(tSrc, vUv + uTexel * vec2(1.0, -1.0))
         + texture2D(tSrc, vUv + uTexel * vec2(-1.0, 1.0)) + texture2D(tSrc, vUv + uTexel * vec2(1.0, 1.0));
  c *= 0.25;
  float l = max(max(c.r, c.g), c.b);
  float k = smoothstep(0.85, 1.6, l);
  gl_FragColor = vec4(c.rgb * k, 1.0);
}`;

const BLUR_FRAG = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 uDir;
varying vec2 vUv;
void main() {
  vec3 s = texture2D(tSrc, vUv).rgb * 0.2270;
  s += (texture2D(tSrc, vUv + uDir * 1.3846).rgb + texture2D(tSrc, vUv - uDir * 1.3846).rgb) * 0.3162;
  s += (texture2D(tSrc, vUv + uDir * 3.2308).rgb + texture2D(tSrc, vUv - uDir * 3.2308).rgb) * 0.0703;
  gl_FragColor = vec4(s, 1.0);
}`;

const COMP_FRAG = /* glsl */ `
${GLSL_TONEMAP}
uniform sampler2D tScene;
uniform sampler2D tBloom;
uniform vec2 uTexel;
uniform float uBloom;
varying vec2 vUv;
void main() {
  vec4 c = texture2D(tScene, vUv + uTexel * vec2(-0.5, -0.5)) + texture2D(tScene, vUv + uTexel * vec2(0.5, -0.5))
         + texture2D(tScene, vUv + uTexel * vec2(-0.5, 0.5)) + texture2D(tScene, vUv + uTexel * vec2(0.5, 0.5));
  c *= 0.25;
  vec3 bloom = texture2D(tBloom, vUv).rgb * uBloom;
  vec3 prem = c.rgb + bloom;                         // vormultipliziert
  float a = clamp(max(c.a, max(max(prem.r, prem.g), prem.b) * 1.2), 0.0, 1.0);
  vec3 col = ddACES(prem, 1.0);
  col = a > 0.001 ? col / a : vec3(0.0);
  gl_FragColor = vec4(ddToSRGB(clamp(col, 0.0, 1.0)), a);
}`;

const SHADOW_FRAG = /* glsl */ `
varying vec2 vUv;
void main() {
  float r = length(vUv * 2.0 - 1.0);
  float a = exp(-r * r * 5.0) * 0.55;
  gl_FragColor = vec4(0.0, 0.0, 0.0, a);
}`;

const ctxByRenderer = new WeakMap();

function fsMat(frag, uniforms) {
  const m = new THREE.ShaderMaterial({ uniforms, vertexShader: FS_VERT, fragmentShader: frag, depthTest: false, depthWrite: false });
  m.toneMapped = false;
  m.userData.noBend = true;
  return m;
}

function getCtx(renderer, size) {
  let ctx = ctxByRenderer.get(renderer);
  if (ctx && ctx.size === size) return ctx;
  if (ctx) ctx.disposeTargets();
  if (!ctx) {
    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const envRT = pmrem.fromScene(room, 0.04);
    pmrem.dispose();
    room.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.9;
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
    camera.position.set(-1.0, 0.62, -3.1);
    camera.lookAt(0, -0.03, 0);
    const key = new THREE.DirectionalLight('#fff1e0', 2.6); key.position.set(-2.5, 3.2, -2.6);
    const rim = new THREE.DirectionalLight('#bcd8ff', 2.2); rim.position.set(2.6, 1.6, 2.2);
    const fill = new THREE.HemisphereLight('#cfe2ff', '#2a2230', 0.45);
    scene.add(key, rim, fill);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: SHADOW_FRAG, transparent: true, depthWrite: false,
    }));
    shadow.material.userData.noBend = true;
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = -0.56;
    scene.add(shadow);
    const ball = createBall('domnic');
    ball.object3d.rotation.y = -0.38;   // Gesicht leicht zur Kamera drehen
    scene.add(ball.object3d);
    const fsScene = new THREE.Scene();
    const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    quad.frustumCulled = false;
    fsScene.add(quad);
    const brightMat = fsMat(BRIGHT_FRAG, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } });
    const blurMat = fsMat(BLUR_FRAG, { tSrc: { value: null }, uDir: { value: new THREE.Vector2() } });
    const compMat = fsMat(COMP_FRAG, { tScene: { value: null }, tBloom: { value: null }, uTexel: { value: new THREE.Vector2() }, uBloom: { value: 0.9 } });
    ctx = { scene, camera, ball, envRT, fsScene, fsCam, quad, brightMat, blurMat, compMat };
    ctxByRenderer.set(renderer, ctx);
  }
  ctx.size = size;
  const hdr = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: true, colorSpace: THREE.LinearSRGBColorSpace };
  ctx.rtScene = new THREE.WebGLRenderTarget(size * 2, size * 2, hdr);
  const half = Math.max(8, size >> 1);
  const lin = { type: THREE.HalfFloatType, depthBuffer: false };
  ctx.rtA = new THREE.WebGLRenderTarget(half, half, lin);
  ctx.rtB = new THREE.WebGLRenderTarget(half, half, lin);
  ctx.rtOut = new THREE.WebGLRenderTarget(size, size, { type: THREE.UnsignedByteType, depthBuffer: false });
  ctx.pixels = new Uint8Array(size * size * 4);
  ctx.disposeTargets = () => { ctx.rtScene.dispose(); ctx.rtA.dispose(); ctx.rtB.dispose(); ctx.rtOut.dispose(); };
  return ctx;
}

function saveState(renderer) {
  return {
    rt: renderer.getRenderTarget(),
    cube: renderer.getActiveCubeFace(),
    mip: renderer.getActiveMipmapLevel(),
    clearColor: renderer.getClearColor(new THREE.Color()),
    clearAlpha: renderer.getClearAlpha(),
    autoClear: renderer.autoClear,
    toneMapping: renderer.toneMapping,
    exposure: renderer.toneMappingExposure,
    xr: renderer.xr ? renderer.xr.enabled : false,
    bend: bendUniform.value.clone(),
    time: U.time.value, blur: U.blur.value, blurN: U.blurN.value, hurt: U.hurt.value, glow: U.glow.value,
    fallback: isFallbackEnv(),
  };
}
function restoreState(renderer, s) {
  renderer.setRenderTarget(s.rt, s.cube, s.mip);
  renderer.setClearColor(s.clearColor, s.clearAlpha);
  renderer.autoClear = s.autoClear;
  renderer.toneMapping = s.toneMapping;
  renderer.toneMappingExposure = s.exposure;
  if (renderer.xr) renderer.xr.enabled = s.xr;
  bendUniform.value.copy(s.bend);
  U.time.value = s.time; U.blur.value = s.blur; U.blurN.value = s.blurN; U.hurt.value = s.hurt; U.glow.value = s.glow;
  setFallbackEnv(s.fallback);
}

function poseBall(ctx, id) {
  const b = ctx.ball;
  b.setSkin(id);
  const st = { speed: 0, scroll: 0, menu: false, mood: 'normal', lookX: -0.55, lookY: 0.15, blink: 0, lean: 0 };
  for (let i = 0; i < 40; i++) b.update(0.1, st);
}

function prepare(renderer, ctx) {
  if (renderer.xr) renderer.xr.enabled = false;
  bendUniform.value.x = 0; bendUniform.value.y = 0;
  U.time.value = 7.3; U.blur.value = 0; U.blurN.value = 1; U.hurt.value = 0; U.glow.value = 1;
  setFallbackEnv(false);
  renderer.autoClear = true;
  renderer.setClearColor(0x000000, 0);
  void ctx;
}

function renderOne(renderer, ctx, size) {
  const { rtScene, rtA, rtB, rtOut, quad, fsScene, fsCam } = ctx;
  renderer.setRenderTarget(rtScene);
  renderer.clear(true, true, true);
  renderer.render(ctx.scene, ctx.camera);
  // Bloom
  quad.material = ctx.brightMat;
  ctx.brightMat.uniforms.tSrc.value = rtScene.texture;
  ctx.brightMat.uniforms.uTexel.value.set(1 / (size * 2), 1 / (size * 2));
  renderer.setRenderTarget(rtA); renderer.render(fsScene, fsCam);
  const h = rtA.width;
  quad.material = ctx.blurMat;
  for (let i = 0; i < 2; i++) {
    ctx.blurMat.uniforms.tSrc.value = rtA.texture; ctx.blurMat.uniforms.uDir.value.set((1 + i) / h, 0);
    renderer.setRenderTarget(rtB); renderer.render(fsScene, fsCam);
    ctx.blurMat.uniforms.tSrc.value = rtB.texture; ctx.blurMat.uniforms.uDir.value.set(0, (1 + i) / h);
    renderer.setRenderTarget(rtA); renderer.render(fsScene, fsCam);
  }
  quad.material = ctx.compMat;
  ctx.compMat.uniforms.tScene.value = rtScene.texture;
  ctx.compMat.uniforms.tBloom.value = rtA.texture;
  ctx.compMat.uniforms.uTexel.value.set(1 / (size * 2), 1 / (size * 2));
  renderer.setRenderTarget(rtOut); renderer.render(fsScene, fsCam);
  renderer.readRenderTargetPixels(rtOut, 0, 0, size, size, ctx.pixels);
}

function pixelsToDataURL(pixels, size) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c2d = canvas.getContext('2d');
  const img = c2d.createImageData(size, size);
  const row = size * 4;
  for (let y = 0; y < size; y++) img.data.set(pixels.subarray((size - 1 - y) * row, (size - y) * row), y * row);
  c2d.putImageData(img, 0, 0);
  return canvas.toDataURL('image/png');
}

const nextTick = () => new Promise((r) => setTimeout(r, 0));

/**
 * Rendert Vorschaubilder der Skins (PNG-dataURLs mit Transparenz).
 * @param {THREE.WebGLRenderer} renderer  der Spiel-Renderer (Zustand bleibt unverändert)
 * @param {string[]} ids                  Skin-Ids (Standard: alle)
 * @param {number} size                   Kantenlänge in Pixeln
 */
export async function renderSkinThumbnails(renderer, ids = SKINS.map((s) => s.id), size = 256) {
  const out = new Map();
  if (!renderer) return out;
  size = Math.max(16, Math.round(size || 256));
  const ctx = getCtx(renderer, size);
  for (const id of ids) {
    let s = saveState(renderer);
    try {
      prepare(renderer, ctx);
      poseBall(ctx, id);
      if (renderer.compileAsync) {
        renderer.setRenderTarget(ctx.rtScene);
        const p = renderer.compileAsync(ctx.scene, ctx.camera);
        restoreState(renderer, s);
        await p.catch(() => {});
        s = saveState(renderer);
        prepare(renderer, ctx);
        poseBall(ctx, id);
      }
      renderOne(renderer, ctx, size);
      out.set(id, pixelsToDataURL(ctx.pixels, size));
    } catch (e) {
      console.warn('[ball] Vorschaubild fehlgeschlagen:', id, e);
    } finally {
      restoreState(renderer, s);
    }
    await nextTick();
  }
  return out;
}
