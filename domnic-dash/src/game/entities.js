// Entity-Manager: aktive Datensätze + Object-Pooling der Views (art.createEntity).
// Positionierung: mesh.position = (e.x, e.y + e.yOff, -(e.s - run.s) + e.zOff)
import { makeRec } from './records.js';
import { KINDS } from './collision.js';

export function createEntities(G) {
  const { E, art, scene } = G;
  const pools = new Map();
  const list = [];
  const recFree = [];
  let uid = 1;
  const uctx = { s: 0, speed: 0, dist: 0, playerX: 0, playerY: 0, dash: false, time: 0 };
  /** Platzhalter, falls art.createEntity fehlschlägt: leere Gruppe (keine eigene Geometrie in der Spiel-Logik). */
  function fallbackView(kind) {
    return { kind, object3d: new E.Group(), update() {}, reset() {}, dispose() {}, __fallback: true };
  }

  function key(kind, zone, len, height) { return kind + '|' + (zone || '') + '|' + (len || '') + '|' + (height || ''); }

  function createView(kind, zone, len, height) {
    const opts = {};
    if (zone) opts.zone = zone;
    if (len) opts.length = len;
    if (height) opts.height = height;
    let v = null;
    try { v = art.createEntity(kind, opts); } catch (e) { console.warn('[game] createEntity fehlgeschlagen:', kind, e); }
    if (!v || !v.object3d) v = fallbackView(kind);
    v.object3d.visible = false;
    scene.add(v.object3d);
    return v;
  }

  function acquire(kind, zone, len, height) {
    const k = key(kind, zone, len, height);
    const arr = pools.get(k);
    let v = arr && arr.pop();
    if (!v) { v = createView(kind, zone, len, height); v.__key = k; }
    try { v.reset?.(); } catch {}
    v.object3d.visible = true;
    const o = v.object3d;
    o.rotation.x = 0; o.rotation.y = 0; o.rotation.z = 0;
    o.scale.x = 1; o.scale.y = 1; o.scale.z = 1;
    return v;
  }

  function release(v) {
    if (!v) return;
    v.object3d.visible = false;
    let arr = pools.get(v.__key);
    if (!arr) { arr = []; pools.set(v.__key, arr); }
    arr.push(v);
  }

  /** Neues Objekt (Datensatz + View). */
  function spawn(kind, lane, s, o) {
    const rec = makeRec(kind, lane, s, o, recFree.pop() || {});
    rec.uid = uid++;
    const info = rec.info;
    rec.zone = info.zoned ? G.zoneAt(s) : null;
    rec.view = acquire(kind, rec.zone, rec.len || 0, rec.height || '');
    list.push(rec);
    return rec;
  }

  function removeAt(i) {
    const e = list[i];
    release(e.view); e.view = null; e.alive = false;
    const last = list.pop();
    if (i < list.length) list[i] = last;
    recFree.push(e);
  }

  function clear() { for (let i = list.length - 1; i >= 0; i--) removeAt(i); }

  /** Vor-Erzeugen (gegen Ruckler beim ersten Auftauchen). spec = [[kind, n, len?, height?], ...] */
  function prewarm(spec, zone) {
    const tmp = [];
    for (const [kind, n, len, height] of spec) {
      const z = KINDS[kind]?.zoned ? zone : null;
      const k = key(kind, z, len || 0, height || '');
      const have = pools.get(k)?.length || 0;
      for (let i = have; i < n; i++) tmp.push(acquire(kind, z, len || 0, height || ''));
    }
    // einmal sichtbar kompilieren
    try {
      for (const v of tmp) { v.object3d.position.set(0, -60, -20); v.object3d.visible = true; }
      // Shader vorkompilieren, falls die Render-Pipeline das anbietet (optional)
      if (G.pipeline.precompile) G.pipeline.precompile(); else G.pipeline.renderer?.compile?.(scene, G.camera);
    } catch {}
    for (const v of tmp) release(v);
    return tmp.length;
  }

  function updateViews(dt, time, runS) {
    uctx.s = runS; uctx.speed = G.run.speed; uctx.playerX = G.p.x; uctx.playerY = G.p.y;
    uctx.dash = G.run.dashActive || G.run.headStart; uctx.time = time;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      const v = e.view;
      if (!v) continue;
      const o = v.object3d;
      // Krabbel-Bots machen kleine Hüpfer (nur Optik; Hitbox bleibt gleich → nie unfair)
      if (e.kind === 'bot_crawler') { const ph = (time * 0.85 + e.uid * 0.37) % 1; e.yOff = ph < 0.28 ? Math.sin((ph / 0.28) * Math.PI) * 0.28 : 0; }
      o.position.set(e.x, e.y + e.yOff, -(e.s - runS) + e.zOff);
      o.visible = e.alive && !e.blink;
      uctx.dist = e.s - runS;
      if (v.update) { try { v.update(dt, time, uctx); } catch (err) { v.update = null; console.warn('[game] view.update', e.kind, err); } }
    }
  }

  function stats() { let n = 0; for (const a of pools.values()) n += a.length; return { active: list.length, pooled: n, pools: pools.size }; }

  return { list, spawn, removeAt, clear, acquire, release, prewarm, updateViews, stats };
}
