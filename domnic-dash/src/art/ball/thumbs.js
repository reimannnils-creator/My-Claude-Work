// Vorschaubilder der Skins für Shop-Karten: eigene kleine E.Scene (Studio-Umgebung, Key-/Rim-Licht,
// weicher Bodenschatten), Kugel leicht schräg von vorn mit Gesicht. Gerendert über
// renderer.renderToDataURL(…, { transparent: true }) → PNG mit Transparenz.
// Danach werden Nachbearbeitungs-Werte, Biegung und die geteilten Kugel-Uniforms wiederhergestellt.
import * as E from '../../engine/index.js';
import { SKINS } from '../../data/skins.js';
import { createBall } from './ball.js';
import { U } from './shell.js';

const SHADOW_VERT = /* glsl */ `
varying vec2 vQ;
void main() { vQ = uv * 2.0 - 1.0; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }`;
const SHADOW_FRAG = /* glsl */ `
varying vec2 vQ;
void main() { float r = length(vQ); gl_FragColor = vec4(0.0, 0.0, 0.0, exp(-r * r * 5.0) * 0.55); }`;

const ctxByRenderer = new WeakMap();

function getCtx(renderer) {
  let ctx = ctxByRenderer.get(renderer);
  if (ctx) return ctx;
  const scene = new E.Scene();
  scene.background = null;
  scene.fog = null;
  scene.ambient = { sky: new E.Color('#cfe2ff'), ground: new E.Color('#2a2230'), intensity: 0.5 };
  scene.env = {
    top: new E.Color('#8796b8'), horizon: new E.Color('#f6efe4'), bottom: new E.Color('#221e26'),
    sunColor: new E.Color('#fff4e0').multiplyScalar(4), sunSize: 0.04, intensity: 1,
  };
  const sun = new E.DirectionalLight('#fff1e0', 2.6);
  sun.direction.set(-0.55, 0.75, -0.5).normalize();
  sun.castShadow = false;
  scene.sun = sun;
  const rim = new E.PointLight('#bcd8ff', 9, 8);
  rim.position.set(1.7, 1.2, 1.9);
  scene.pointLights = [rim];
  const camera = new E.PerspectiveCamera(25, 1, 0.1, 50);
  camera.position.set(-1.0, 0.62, -3.1);
  camera.lookAt(0, -0.03, 0);
  const shadow = new E.Mesh(E.geo.planeXY(1.9, 1.9), new E.ShaderMaterial({
    vertex: SHADOW_VERT, fragment: SHADOW_FRAG, transparent: true, depthWrite: false, noBend: true,
  }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -0.56;
  shadow.frustumCulled = false;
  scene.add(shadow);
  const ball = createBall('domnic');
  ball.object3d.rotation.y = 0.2;   // Gesicht leicht zur Kamera gedreht (Dreiviertel-Ansicht)
  scene.add(ball.object3d);
  ctx = { scene, camera, ball };
  ctxByRenderer.set(renderer, ctx);
  return ctx;
}

const POST_KEYS = ['speed', 'aberration', 'flashAlpha', 'vignette', 'grain', 'exposure', 'bloomStrength', 'bloomThreshold', 'saturation', 'contrast'];

function saveState(renderer) {
  const post = {};
  for (const k of POST_KEYS) post[k] = renderer.post[k];
  return {
    post,
    bend: [E.bend.h, E.bend.v, E.bend.refZ, E.bend.start],
    u: [U.time.value, U.blur.value, U.blurN.value, U.hurt.value, U.glow.value],
  };
}
function restoreState(renderer, s) {
  for (const k of POST_KEYS) renderer.post[k] = s.post[k];
  [E.bend.h, E.bend.v, E.bend.refZ, E.bend.start] = s.bend;
  [U.time.value, U.blur.value, U.blurN.value, U.hurt.value, U.glow.value] = s.u;
}
function prepare(renderer) {
  const p = renderer.post;
  p.speed = 0; p.aberration = 0; p.flashAlpha = 0; p.vignette = 0; p.grain = 0;
  p.exposure = 1; p.bloomStrength = 0.55; p.bloomThreshold = 1.6; p.saturation = 1.05; p.contrast = 1.04;
  E.bend.h = 0; E.bend.v = 0;
}
function poseBall(ctx, id) {
  const b = ctx.ball;
  b.setSkin(id);
  const st = { speed: 0, scroll: 0, menu: false, mood: 'normal', lookX: -0.55, lookY: 0.15, blink: 0, lean: 0, noClock: true };
  for (let i = 0; i < 40; i++) b.update(0.1, st);
  U.time.value = 7.3; U.blur.value = 0; U.blurN.value = 1; U.hurt.value = 0; U.glow.value = 1;
}

// zwischen zwei Bildern einen Frame Luft lassen (Menü bleibt flüssig); Fallback, falls rAF ruht
const nextFrame = () => new Promise((r) => {
  let done = false;
  const go = () => { if (!done) { done = true; r(); } };
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => setTimeout(go, 0));
  setTimeout(go, 120);
});
const cache = new Map();   // 'id|size' -> dataURL

/**
 * Rendert Vorschaubilder der Skins (PNG-dataURLs mit Transparenz).
 * @param {E.Renderer} renderer  der Spiel-Renderer (Nachbearbeitung/Biegung bleiben unverändert)
 * @param {string[]} ids         Skin-Ids (Standard: alle)
 * @param {number} size          Kantenlänge in Pixeln
 * @param {{force?: boolean}} opts force = Zwischenspeicher ignorieren
 */
export async function renderSkinThumbnails(renderer, ids = SKINS.map((s) => s.id), size = 256, opts = {}) {
  const out = new Map();
  if (!renderer || !renderer.renderToDataURL) return out;
  size = Math.max(16, Math.round(size || 256));
  const ctx = getCtx(renderer);
  for (const id of ids) {
    const key = id + '|' + size;
    if (!opts.force && cache.has(key)) { out.set(id, cache.get(key)); continue; }
    const s = saveState(renderer);
    try {
      prepare(renderer);
      poseBall(ctx, id);
      const url = renderer.renderToDataURL(ctx.scene, ctx.camera, size, size, { transparent: true });
      if (url) { out.set(id, url); cache.set(key, url); }
    } catch (e) {
      console.warn('[ball] Vorschaubild fehlgeschlagen:', id, e);
    } finally {
      restoreState(renderer, s);
    }
    await nextFrame();
  }
  return out;
}
