// Welt: Fahrbahn, Deko, Himmel, Boden, Kulisse, Wetter, Licht/Nebel/Umgebung, Zonen-Übergänge, Curved-World-Krümmung.
// API (ARCHITECTURE.md): createWorld(pipeline) → { zones, zone, reset, setZone, update, bendAt, zoneAt, zoneGateAt, … }
import * as E from '../engine/index.js';
import { ZONES, ZONE_BY_ID } from '../data/zones.js';
import { SEGMENT_LENGTH, SPAWN_AHEAD, DESPAWN_BEHIND, ZONE_LENGTH } from '../core/config.js';
import { setBend } from '../core/bend.js';
import { U } from './materials.js';
import { createSkyMaterial, createSkyMesh, skyParams, lerpSkyParams, cloneSkyParams, applySky, dirFromAzEl } from './sky.js';
import { createGroundMesh } from './ground.js';
import { createTrack } from './track.js';
import { createDecor } from './decor.js';
import { createBackdrop } from './backdrop.js';
import { createAmbient } from './particles.js';
import { createGate } from './gate.js';
import { ZONE_DEFS } from './zones/index.js';
import { makeKit } from './kit.js';
import { setMaxAnisotropy } from './tex.js';
import { smoothstep, smootherstep, hash1, damp } from './util.js';

const ZIDX = Object.fromEntries(ZONES.map((z, i) => [z.id, i]));
const TRACK_AHEAD = SPAWN_AHEAD + 20;
const TRACK_BEHIND = DESPAWN_BEHIND + 10;
const LOOKAHEAD = 400;          // so weit voraus werden Zonengrenzen geplant (> Deko-Sichtweite)
const TRANSITION_TIME = 2.6;    // s – Himmel/Nebel/Licht-Überblendung
const MENU_BEND = { h: 0.0011, v: -0.0009 };

const defOf = (id) => ZONE_DEFS[id] || ZONE_DEFS.sunreef;
const C = (v, d) => new E.Color(v ?? d);

// ---------- Visuelle Parameter (alles interpolierbar) ----------
function visualOf(id) {
  const th = defOf(id).theme;
  const L = th.light, G = th.grade || {}, B = th.bloom || {}, S = th.sky, V = th.env || {};
  const sky = skyParams(S);
  const fog = C(th.fog?.color, S.horizon);
  return {
    sky,
    fogColor: fog, fogNear: th.fog?.near ?? 40, fogFar: th.fog?.far ?? 290,
    sunColor: C(L.sun), sunInt: L.sunInt, sunDir: dirFromAzEl(...L.sunDir),
    hemiSky: C(L.hemiSky), hemiGround: C(L.hemiGround), hemiInt: L.hemiInt,
    envTop: C(V.top, S.mid), envHor: V.horizon ? C(V.horizon) : fog.clone(), envBot: C(V.bottom, th.ground.colors[0]),
    envSun: C(V.sun ?? S.sunColor).multiplyScalar(V.sunInt ?? 2.5), envSunSize: V.sunSize ?? 0.04, envInt: L.env ?? 1,
    exposure: L.exposure ?? 1, glowMul: L.glowMul ?? 1,
    sat: G.saturation ?? 1.1, contrast: G.contrast ?? 1.04, tint: C(G.tint, '#ffffff'), vignette: G.vignette ?? 0.25, ca: G.ca ?? 0.1,
    bloomStrength: B.strength ?? 0.6, bloomRadius: B.radius ?? 0.7, bloomThreshold: B.threshold ?? 1.4,
  };
}
const COLS = ['fogColor', 'sunColor', 'hemiSky', 'hemiGround', 'envTop', 'envHor', 'envBot', 'envSun', 'tint'];
const NUMS = ['fogNear', 'fogFar', 'sunInt', 'hemiInt', 'envSunSize', 'envInt', 'exposure', 'glowMul', 'sat', 'contrast', 'vignette', 'ca', 'bloomStrength', 'bloomRadius', 'bloomThreshold'];
const VECS = ['sunDir'];
function cloneVisual(v) {
  const o = { sky: cloneSkyParams(v.sky) };
  for (const k of COLS) o[k] = v[k].clone();
  for (const k of VECS) o[k] = v[k].clone();
  for (const k of NUMS) o[k] = v[k];
  return o;
}
function lerpVisual(out, a, b, t) {
  lerpSkyParams(out.sky, a.sky, b.sky, t);
  for (const k of COLS) out[k].copy(a[k]).lerp(b[k], t);
  for (const k of VECS) out[k].copy(a[k]).lerp(b[k], t).normalize();
  for (const k of NUMS) out[k] = a[k] + (b[k] - a[k]) * t;
}

// ---------- Krümmungs-Profil ----------
const BEND_VALUES = [-1, -0.7, -0.35, 0, 0, 0.35, 0.7, 1];
function prof(s, len, seed) {
  const x = s / len, k = Math.floor(x), f = x - k;
  const a = BEND_VALUES[Math.floor(hash1(k * 7 + seed) * 8)];
  const b = BEND_VALUES[Math.floor(hash1((k + 1) * 7 + seed) * 8)];
  return a + (b - a) * smootherstep(f);
}

export function createWorld(pipeline) {
  const { scene, camera } = pipeline;
  setMaxAnisotropy(8);

  const root = new E.Group();
  root.name = 'world-root';
  scene.add(root);

  const skyMat = createSkyMaterial();
  const sky = createSkyMesh(skyMat);
  scene.add(sky);

  const track = createTrack(root, { ahead: TRACK_AHEAD, behind: TRACK_BEHIND });
  const decor = createDecor(root);
  const backdrop = createBackdrop();
  scene.add(backdrop.group);
  const gate = createGate();
  root.add(gate.group);
  const kit = makeKit();
  const built = new Map();

  // Licht/Umgebung der Szene vorbereiten
  if (!scene.sun) scene.sun = pipeline.sun || new E.DirectionalLight(0xffffff, 2.5);
  scene.sun.castShadow = true;
  scene.sun.shadow.center.set(0, 0, -12);
  scene.sun.shadow.extent = 24;
  scene.fog = scene.fog || { color: new E.Color(0x9fd8ef), near: 40, far: 290 };
  if (!(scene.fog.color instanceof E.Color)) scene.fog.color = new E.Color(scene.fog.color);
  scene.ambient = scene.ambient || { sky: new E.Color(), ground: new E.Color(), intensity: 1 };
  scene.env = { top: new E.Color(), horizon: new E.Color(), bottom: new E.Color(), sunColor: new E.Color(), sunSize: 0.04, intensity: 1 };
  scene.background = new E.Color(0x000000);

  let density = pipeline.settings?.deco ?? 1;
  let partDensity = pipeline.settings?.particles ?? 1;
  decor.setDensity(density);

  let schedule = [{ s: -Infinity, zone: 'sunreef' }];
  let logical = 'sunreef';
  let origin = 0;
  let lastS = 0;
  let started = false;
  let yaw = 0;
  let bendH = MENU_BEND.h, bendV = MENU_BEND.v;
  const debug = typeof window !== 'undefined' && window.__ddWorldDebug;

  // ---------- Zonen-Assets ----------
  function ensureZone(id) {
    if (built.has(id)) return built.get(id);
    const def = defOf(id);
    const th = def.theme;
    const t0 = performance.now();
    const parts = def.build(kit);
    track.register(id, parts.track);
    decor.register(id, parts.decor, (ZIDX[id] ?? 0) + 1);
    decor.seek(id, lastS - 60);
    const ground = createGroundMesh(th.ground.type);
    const gu = ground.material.uniforms;
    th.ground.colors.forEach((c, i) => gu['uCol' + (i + 1)].value.set(c));
    if (th.ground.fogK) gu.uGFog.value = th.ground.fogK;
    ground.position.y = th.ground.y;
    ground.visible = false;
    scene.add(ground);
    backdrop.build(id, th.backdrop || []);
    const amb = th.ambient ? createAmbient(th.ambient) : null;
    if (amb) { scene.add(amb.points); amb.setPixelRatio(pointScale()); }
    const entry = { id, theme: th, ground, amb, visual: visualOf(id) };
    built.set(id, entry);
    if (debug) console.log(`[world] Zone ${id} gebaut: ${(performance.now() - t0).toFixed(0)} ms`);
    return entry;
  }
  const pointScale = () => Math.max(0.5, (pipeline.renderer?.height || 720) / 720);

  // ---------- Zeitplan der Zonen entlang s ----------
  function styleAt(s) {
    let z = schedule[0].zone;
    for (let i = 1; i < schedule.length; i++) { if (schedule[i].s <= s) z = schedule[i].zone; else break; }
    return z;
  }
  function trimSchedule(s) {
    while (schedule.length > 1 && schedule[1].s < s - 700) { schedule.shift(); schedule[0] = { s: -Infinity, zone: schedule[0].zone }; }
  }
  function addBoundary(sB, id) {
    schedule = schedule.filter((e, i) => i === 0 || e.s < sB);
    schedule.push({ s: sB, zone: id });
    ensureZone(id);
    track.restyleFrom(sB, id);
    decor.cullFrom(sB, id);
    decor.seek(id, sB);
  }
  function autoSchedule(s) {
    const nb = (Math.floor(s / ZONE_LENGTH) + 1) * ZONE_LENGTH;
    const last = schedule[schedule.length - 1];
    if (last.s >= nb - 1) return;
    if (nb - s > LOOKAHEAD) return;
    const next = ZONES[((ZIDX[last.zone] ?? 0) + 1) % ZONES.length].id;
    addBoundary(nb, next);
  }

  // ---------- Visuelle Überblendung ----------
  const vis = { cur: null, from: null, to: null, toId: null, t: 1 };
  const weights = new Map();
  const weightsFrom = new Map();
  const weightKeys = [];

  function applyVisual(c) {
    scene.fog.color.copy(c.fogColor);
    scene.fog.near = c.fogNear; scene.fog.far = c.fogFar;
    applySky(skyMat, c.sky);
    const sun = scene.sun;
    sun.color.copy(c.sunColor); sun.intensity = c.sunInt;
    sun.direction.copy(c.sunDir);
    scene.ambient.sky.copy(c.hemiSky); scene.ambient.ground.copy(c.hemiGround); scene.ambient.intensity = c.hemiInt;
    const env = scene.env;
    env.top.copy(c.envTop); env.horizon.copy(c.envHor); env.bottom.copy(c.envBot); env.sunColor.copy(c.envSun);
    env.sunSize = c.envSunSize; env.intensity = c.envInt;
    pipeline.setExposure?.(c.exposure);
    pipeline.setGrade?.({ saturation: c.sat, contrast: c.contrast, tint: c.tint, vignette: c.vignette, ca: c.ca });
    pipeline.setBloom?.({ strength: c.bloomStrength, radius: c.bloomRadius, threshold: c.bloomThreshold });
    U.uGlowMul.value = c.glowMul;
  }
  function jumpVisual(id) {
    const e = ensureZone(id);
    vis.cur = cloneVisual(e.visual);
    vis.toId = id; vis.t = 1;
    weights.clear(); weights.set(id, 1);
    applyVisual(vis.cur);
  }
  function startTransition(id) {
    const e = ensureZone(id);
    if (!vis.cur) { jumpVisual(id); return; }
    vis.from = cloneVisual(vis.cur);
    vis.to = e.visual; vis.toId = id; vis.t = 0;
    weightsFrom.clear();
    for (const [z, w] of weights) weightsFrom.set(z, w);
    weightKeys.length = 0;
    for (const z of weightsFrom.keys()) weightKeys.push(z);
    if (!weightsFrom.has(id)) weightKeys.push(id);
  }
  function stepVisual(dt) {
    if (vis.t >= 1) return;
    vis.t = Math.min(1, vis.t + dt / TRANSITION_TIME);
    const k = smoothstep(0, 1, vis.t);
    lerpVisual(vis.cur, vis.from, vis.to, k);
    for (let i = 0; i < weightKeys.length; i++) { const z = weightKeys[i]; weights.set(z, (weightsFrom.get(z) || 0) * (1 - k) + (z === vis.toId ? k : 0)); }
    applyVisual(vis.cur);
  }

  // ---------- Böden & Tor ----------
  function nextBoundaryIn(s, lo, hi) {
    for (let i = 1; i < schedule.length; i++) { const e = schedule[i]; if (e.s > s + lo && e.s < s + hi) return e; }
    return null;
  }
  function showGround(e, clipZ, side) {
    const g = e.ground, u = g.material.uniforms;
    g.visible = true;
    u.uClipZ.value = clipZ; u.uClipSide.value = side;
    u.uSunDir.value.copy(vis.cur.sky.sunDir);
    u.uSunColor.value.copy(vis.cur.sky.sunColor).multiplyScalar(vis.cur.sky.sunInt);
    u.uSky.value.copy(vis.cur.sky.mid);
    u.uHorizon.value.copy(vis.cur.fogColor);
  }
  function updateGrounds(s) {
    for (const e of built.values()) e.ground.visible = false;
    const b = nextBoundaryIn(s, -60, 560);
    if (b) {
      const prev = styleAt(b.s - 0.01);
      if (prev !== b.zone) {
        showGround(ensureZone(prev), -(b.s - s), 1);
        showGround(ensureZone(b.zone), -(b.s - s), -1);
        return;
      }
    }
    showGround(ensureZone(styleAt(s)), 0, 0);
  }
  function updateGate(s, prevS) {
    const b = nextBoundaryIn(s, -40, LOOKAHEAD);
    if (b && styleAt(b.s - 0.01) !== b.zone) {
      if (gate.s !== b.s) gate.show(b.s, ZONE_BY_ID[b.zone]?.ui || ['#ffffff', '#88ccff']);
      if (prevS < b.s && s >= b.s) pipeline.setFlash?.(ZONE_BY_ID[b.zone]?.ui?.[0] || '#ffffff', 0.35);
    } else if (gate.s !== null) gate.hide();
    gate.update(s);
  }
  function setOrigin(o) {
    origin = o;
    track.setOrigin(o);
    decor.setOrigin(o);
    gate.setOrigin(o);
  }

  // ---------- Krümmung ----------
  const bp = { h: 0, vMin: 0, vMax: 0, len: 380 };
  function bendParamsAt(s) {
    const b = nextBoundaryIn(s, -220, 220);
    if (b) {
      const pa = defOf(styleAt(b.s - 0.01)).theme.bend, pb = defOf(b.zone).theme.bend;
      const t = smoothstep(b.s - 220, b.s + 220, s);
      bp.h = pa.h + (pb.h - pa.h) * t; bp.vMin = pa.vMin + (pb.vMin - pa.vMin) * t;
      bp.vMax = pa.vMax + (pb.vMax - pa.vMax) * t; bp.len = pa.len + (pb.len - pa.len) * t;
      return bp;
    }
    return defOf(styleAt(s)).theme.bend;
  }
  const bendOut = { h: 0, v: 0 };
  function bendAt(s, out = bendOut) {
    const p = bendParamsAt(s);
    const len = p.len || 380;
    out.h = p.h * prof(s, len, 13);
    const vv = prof(s, len * 1.37, 71) * 0.5 + 0.5;
    out.v = p.vMin + (p.vMax - p.vMin) * vv;
    return out;
  }

  // ---------- Qualität ----------
  pipeline.onQuality?.((st) => {
    density = st.deco ?? 1;
    partDensity = st.particles ?? 1;
    decor.setDensity(density);
    if (started) decor.reset(lastS);
    for (const e of built.values()) e.amb?.setPixelRatio(pointScale());
  });

  // ---------- Hintergrund-Vorbereitung weiterer Zonen ----------
  const idle = (fn) => (typeof window !== 'undefined' && window.requestIdleCallback ? window.requestIdleCallback(fn, { timeout: 2000 }) : setTimeout(fn, 150));
  function scheduleWarmup(fromId) {
    const i0 = ZIDX[fromId] ?? 0;
    const queue = [];
    for (let i = 1; i < ZONES.length; i++) queue.push(ZONES[(i0 + i) % ZONES.length].id);
    const step = () => {
      const id = queue.shift();
      if (!id) return;
      if (!built.has(id)) ensureZone(id);
      if (queue.length) idle(step);
    };
    idle(step);
  }

  // ---------- öffentliche API ----------
  const api = {
    zones: ZONES,
    get zone() { return ZONE_BY_ID[logical] || ZONES[0]; },
    /** Zonengrenzen automatisch alle ZONE_LENGTH m planen (Tor + Stilwechsel genau an der Grenze) */
    autoZones: true,
    root, sky, track, decor, gate, backdrop,
    get yaw() { return yaw; },

    reset(s0 = 0, zoneId = 'sunreef') {
      if (!ZONE_BY_ID[zoneId]) zoneId = 'sunreef';
      const first = !started;
      started = true;
      lastS = s0; logical = zoneId;
      schedule = [{ s: -Infinity, zone: zoneId }];
      ensureZone(zoneId);
      setOrigin(Math.floor(s0 / 500) * 500);
      root.position.z = s0 - origin;
      track.clear();
      decor.reset(s0);
      gate.hide();
      jumpVisual(zoneId);
      track.update(s0, styleAt);
      decor.update(s0, styleAt);
      updateGrounds(s0);
      if (first) scheduleWarmup(zoneId);
    },

    setZone(id, opts = {}) {
      if (!ZONE_BY_ID[id]) return;
      logical = id;
      if (!started) { api.reset(lastS, id); return; }
      if (opts.instant) {
        schedule = [{ s: -Infinity, zone: id }];
        ensureZone(id);
        track.restyleFrom(-Infinity, id);
        decor.cullFrom(-Infinity, id);
        decor.seek(id, lastS - 40);
        gate.hide();
        jumpVisual(id);
        return;
      }
      const s = lastS;
      for (let i = 1; i < schedule.length; i++) {
        const e = schedule[i];
        if (e.zone === id && e.s > s - 200 && e.s < s + LOOKAHEAD + 100) return; // bereits geplant
      }
      if (styleAt(s) === id && schedule[schedule.length - 1].zone === id) return;
      const sB = opts.atS ?? Math.ceil((s + 90) / SEGMENT_LENGTH) * SEGMENT_LENGTH;
      addBoundary(sB, id);
    },

    update(dt, ctx = {}) {
      const s = ctx.s ?? lastS;
      const menu = !!ctx.menu;
      const scroll = ctx.scroll ?? Math.max(0, s - lastS);
      if (!started) api.reset(s, logical);
      U.uScroll.value = s;
      if (Math.abs(s - origin) > 1500) setOrigin(Math.floor(s / 500) * 500);
      root.position.z = s - origin;

      if (!menu && api.autoZones) autoSchedule(s);
      trimSchedule(s);
      track.update(s, styleAt);
      decor.update(s, styleAt);

      const here = styleAt(s);
      if (here !== vis.toId) { startTransition(here); logical = here; }
      stepVisual(dt);
      updateGate(s, lastS);

      // Krümmung (weich nachgeführt)
      const b = menu ? MENU_BEND : bendAt(s);
      bendH = damp(bendH, b.h, menu ? 1.5 : 2.5, dt);
      bendV = damp(bendV, b.v, menu ? 1.5 : 2.5, dt);
      setBend(bendH, bendV);
      yaw += 2 * bendH * scroll;
      skyMat.uniforms.uYaw.value = yaw;

      updateGrounds(s);
      backdrop.update(camera, yaw, vis.cur.fogColor, weights);
      for (const e of built.values()) e.amb?.setWeight(weights.get(e.id) || 0, partDensity);
      lastS = s;
    },

    bendAt(s) { return { ...bendAt(s, { h: 0, v: 0 }) }; },
    /** Zonen-Objekt am Streckenpunkt s (für thematische Entities) */
    zoneAt(s) { return ZONE_BY_ID[styleAt(s)] || ZONES[0]; },
    styleAt,
    /** Liegt ein Zonen-Tor im Bereich s ± range? Gibt dessen s zurück (Spawner: dort freihalten) */
    zoneGateAt(s, range = 14) {
      for (let i = 1; i < schedule.length; i++) if (Math.abs(schedule[i].s - s) <= range) return schedule[i].s;
      return null;
    },
    get nextGate() { const b = nextBoundaryIn(lastS, -1, 1e9); return b ? { s: b.s, zone: b.zone } : null; },
    /** alle Zonen sofort vorbereiten (Ladebildschirm) */
    prepareAll() { for (const z of ZONES) ensureZone(z.id); },
    get schedule() { return schedule.map((e) => ({ ...e })); },
  };
  return api;
}
