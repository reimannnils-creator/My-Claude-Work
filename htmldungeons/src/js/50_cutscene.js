// Cutscene-Engine: skriptbare In-Engine-Filme (async), Kamera, Schauspieler, Untertitel, Titelkarten.

class CineActor extends Entity {
  constructor(def, o = {}) {
    super({ x: o.x || 0, y: o.y || 0, z: o.z || 0, team: TEAM.NEUTRAL, hp: 9999, radius: 0.4, height: def.height || 1.8 });
    this.rig = mkRig(def); this.yaw = o.yaw || 0; this.scale = o.scale || 1; this.state = {}; this.walk = null; this.alpha = o.alpha ?? 1;
    this.emBoost = o.emBoost || 0; this.ground = o.ground !== false; this.solid = false; this.isActor = true; this.fly = !!o.fly;
    if (o.weapon) this.rig.attach.weapon = { bone: 'handR', boxes: weaponBoxes(o.weapon, o.weaponCol || {}), off: [0, -0.04, 0.02] };
    if (o.offhand) this.rig.attach.off = { bone: 'handL', boxes: weaponBoxes(o.offhand, o.weaponCol || {}), off: [0, -0.04, 0.02] };
    this.aura = o.aura || null; this.label = o.label || null;
  }
  update(dt) {
    this.t += dt;
    let wk = 0;
    if (this.walk) {
      const W = this.walk, dx = W.x - this.x, dz = W.z - this.z, d = Math.hypot(dx, dz);
      if (d < 0.08) { this.walk = null; W.res(); }
      else { const s = Math.min(d, W.speed * dt); this.x += dx / d * s; this.z += dz / d * s; this.yaw = approachAngle(this.yaw, Math.atan2(dx, dz), dt * 10); wk = Math.min(1, W.speed / 4); }
    }
    if (this.ground && G.run && !this.fly) { const g = G.run.world.groundAt(this.x, this.z, this.y + 1.2); if (g > -15) this.y = lerp(this.y, g, Math.min(1, dt * 12)); }
    if (this.turnTo !== undefined) { this.yaw = approachAngle(this.yaw, this.turnTo, dt * 5); }
    this.walkAmt = lerp(this.walkAmt, wk, dt * 8); this.walkPh += dt * (6 + 6 * this.walkAmt) * (this.walkAmt > 0.05 ? 1 : 0);
    const s = this.state;
    let atk = null;
    if (s.atk) { s.atk.t += dt; const p = s.atk.t / s.atk.dur; if (p > 1) s.atk = null; else atk = { kind: s.atk.kind, p, combo: 0 }; }
    animate(this.rig, Object.assign({ t: this.t, walk: this.walkAmt, phase: this.walkPh, atk, roll: -1 }, s.flags || {}));
    if (this.aura && rnd() < 0.5) FX.add({ x: this.x + rnd.range(-0.5, 0.5) * this.scale, y: this.y + rnd.range(0, this.height * this.scale), z: this.z + rnd.range(-0.5, 0.5) * this.scale, vy: 1, life: 0.8, size: 0.15, col: this.aura, shape: 1 });
  }
  walkTo(x, z, speed = 3) { return new Promise((res) => { this.walk = { x, z, speed, res }; }); }
  face(x, z) { this.turnTo = Math.atan2(x - this.x, z - this.z); }
  faceNow(x, z) { this.yaw = Math.atan2(x - this.x, z - this.z); this.turnTo = this.yaw; }
  pose(flags) { this.state.flags = flags; }
  act(kind, dur = 0.6) { this.state.atk = { kind, t: 0, dur }; }
  draw(R) {
    if (this.hidden) return;
    drawRig(R, this.rig, this.rootMatrix(_rootM), { alpha: this.alpha, emBoost: this.emBoost });
    if (this.ground && !this.fly) R.pushDecal(this.x, this.y + 0.03, this.z, 0.55 * this.scale, 0, 0, 0, 0, 0.45);
    if (this.aura) G.run.dynLights.push([this.x, this.y + 1.5 * this.scale, this.z, 5 * this.scale, this.aura[0] * 1.5, this.aura[1] * 1.5, this.aura[2] * 1.5]);
  }
}

const CUTSCENE = {
  scripts: {}, active: null, waits: [], skipHold: 0, actors: [], seen: {},
  reg(id, fn, o = {}) { this.scripts[id] = { fn, o }; },
  isPlaying() { return !!this.active; },
  async play(id, params = {}) {
    const S = this.scripts[id]; if (!S) { console.warn('Cutscene fehlt', id); return; }
    if (G.noCutscenes && !params.force) return; // Testmodus (tools/shot.cjs)
    if (this.active) await this.active.promise;
    const C = this.makeCtx(id, params);
    this.active = C; G.cutscene = true; UI.syncBlock(); INPUT.exitLock();
    $('#skiphint').classList.remove('hidden'); HUD.show(false); UI.setPrompt(null);
    const prevSong = AUDIO.song ? AUDIO.song.name : null;
    C.promise = (async () => {
      try { await S.fn(C, params); } catch (e) { if (e !== CUT_SKIP) console.error('Cutscene-Fehler', id, e); }
      await this.cleanup(C, prevSong, S.o);
    })();
    await C.promise;
    if (G.profile) G.profile.flags['cut_' + id] = true;
  },
  async cleanup(C, prevSong, o) {
    for (const a of C.actors) { a.remove = true; if (G.run) G.run.entities = G.run.entities.filter((e) => e !== a); }
    UI.subtitle(null); UI.titleCard(null); UI.letterbox(false);
    G.camCtl.endCine(); G.timeScale = 1;
    $('#skiphint').classList.add('hidden');
    if (C.skipped) { UI.fadeSet(1); await UI.fadeTo(0, 0.4); } else if (C.fadedOut) await UI.fadeTo(0, 0.6);
    this.active = null; this.waits = []; G.cutscene = false;
    if (G.mode === 'level' || G.mode === 'hub') HUD.show(true);
    if (o.restoreSong !== false && prevSong && C.changedSong) AUDIO.setSong(prevSong);
    UI.syncBlock();
  },
  update(dt) {
    if (!this.active) return;
    const C = this.active;
    // Überspringen (Halten)
    if (INPUT.down('skip') || INPUT.keys.has('Mouse0')) { this.skipHold += dt; if (this.skipHold > 0.6 && !C.skipped && C.skippable !== false) this.skip(); } else this.skipHold = 0;
    if (INPUT.hit('confirm') && C.sayRes) { const r = C.sayRes; C.sayRes = null; r(); }
    for (const w of this.waits) { w.t -= dt; if (w.t <= 0) { w.done = true; w.res(); } }
    this.waits = this.waits.filter((w) => !w.done);
    if (C.camAnim) C.camAnim(dt);
  },
  skip() {
    const C = this.active; if (!C) return;
    C.skipped = true; UI.fadeSet(1);
    for (const w of this.waits) w.res();
    this.waits = [];
    for (const a of C.actors) if (a.walk) { a.x = a.walk.x; a.z = a.walk.z; const r = a.walk.res; a.walk = null; r(); }
    if (C.sayRes) { const r = C.sayRes; C.sayRes = null; r(); }
    if (C.camRes) { const r = C.camRes; C.camRes = null; r(); }
  },
  makeCtx(id, params) {
    const self = this;
    const C = {
      id, params, actors: [], skipped: false, camAnim: null,
      check() { if (C.skipped) throw CUT_SKIP; },
      wait(s) { if (C.skipped) return Promise.reject(CUT_SKIP); return new Promise((res) => self.waits.push({ t: s, res })).then(() => C.check()); },
      // --- Kamera ---
      cam(pos, target, fov = 50) { G.camCtl.startCine({ pos: pos.slice(), target: target.slice(), fov }); C.camAnim = null; },
      move(pos, target, dur, o = {}) {
        if (C.skipped) return Promise.reject(CUT_SKIP);
        const c0 = G.camCtl.cine || { pos: G.cam.pos.slice(), target: G.cam.target.slice(), fov: 50 };
        const p0 = c0.pos.slice(), t0 = c0.target.slice(), f0 = c0.fov || 50, f1 = o.fov ?? f0;
        let t = 0; const ease = o.ease || easeInOut;
        return new Promise((res) => { C.camRes = res; C.camAnim = (dt) => { t += dt; const k = ease(clamp(t / dur, 0, 1)); G.camCtl.startCine({ pos: V3.lerp(p0, pos, k), target: V3.lerp(t0, target, k), fov: lerp(f0, f1, k), roll: (o.roll || 0) * k }); if (t >= dur) { C.camAnim = null; C.camRes = null; res(); } }; }).then(() => C.check());
      },
      path(points, targets, dur, o = {}) {
        if (C.skipped) return Promise.reject(CUT_SKIP);
        let t = 0; const ease = o.ease || ((x) => x);
        return new Promise((res) => { C.camRes = res; C.camAnim = (dt) => { t += dt; const k = ease(clamp(t / dur, 0, 1)); G.camCtl.startCine({ pos: splinePoint(points, k), target: Array.isArray(targets[0]) ? splinePoint(targets, k) : targets, fov: o.fov || 50 }); if (t >= dur) { C.camAnim = null; C.camRes = null; res(); } }; }).then(() => C.check());
      },
      orbit(center, radius, height, a0, a1, dur, o = {}) {
        if (C.skipped) return Promise.reject(CUT_SKIP);
        let t = 0;
        return new Promise((res) => { C.camRes = res; C.camAnim = (dt) => { t += dt; const k = (o.ease || easeInOut)(clamp(t / dur, 0, 1)); const a = lerp(a0, a1, k); const c = typeof center === 'function' ? center() : center; G.camCtl.startCine({ pos: [c[0] + Math.sin(a) * radius, c[1] + height, c[2] + Math.cos(a) * radius], target: [c[0], c[1] + (o.lookY || 1.2), c[2]], fov: o.fov || 50 }); if (t >= dur) { C.camAnim = null; C.camRes = null; res(); } }; }).then(() => C.check());
      },
      follow(actor, off, lookOff, dur, fov = 50) {
        if (C.skipped) return Promise.reject(CUT_SKIP);
        let t = 0;
        return new Promise((res) => { C.camRes = res; C.camAnim = (dt) => { t += dt; G.camCtl.startCine({ pos: [actor.x + off[0], actor.y + off[1], actor.z + off[2]], target: [actor.x + lookOff[0], actor.y + lookOff[1], actor.z + lookOff[2]], fov }); if (t >= dur) { C.camAnim = null; C.camRes = null; res(); } }; }).then(() => C.check());
      },
      shake(v) { G.shake = Math.max(G.shake, v); },
      slowmo(s) { G.timeScale = s; },
      // --- Text ---
      async say(who, text, dur) { if (C.skipped) throw CUT_SKIP; UI.subtitle(who, text); const d = dur || clamp(text.length * 0.055 + 1.2, 2, 8); await new Promise((res) => { C.sayRes = res; self.waits.push({ t: d, res }); }); C.sayRes = null; C.check(); UI.subtitle(null); },
      sayNoWait(who, text) { UI.subtitle(who, text); },
      async title(k, n, s, dur = 3.2) { UI.titleCard(k, n, s); await C.wait(dur); UI.titleCard(null); await C.wait(0.6); },
      letterbox(on) { UI.letterbox(on); },
      async fade(to, dur = 0.8) { if (C.skipped) throw CUT_SKIP; await UI.fadeTo(to, dur); C.fadedOut = to > 0.5; C.check(); },
      music(name) { AUDIO.setSong(name); C.changedSong = true; },
      sfx(name, v = 1) { if (!C.skipped) AUDIO.play(name, v); },
      // --- Schauspieler ---
      actor(def, o = {}) {
        const a = new CineActor(typeof def === 'function' ? def() : def, o);
        if (G.run) { if (o.y === undefined) a.y = G.run.world.groundAt(a.x, a.z, 40); G.run.entities.push(a); }
        C.actors.push(a); return a;
      },
      hero(o = {}) { const p = G.player; const a = C.actor(heroDef(p ? p.hero : HEROES[0], G.profile ? G.profile.equip : {}), Object.assign({ x: p ? p.x : 0, z: p ? p.z : 0, yaw: p ? p.yaw : 0 }, o)); if (G.profile && G.profile.equip.melee) a.rig.attach.weapon = weaponAttach(G.profile.equip.melee, 'R'); return a; },
      hidePlayer(h = true) { if (G.player) G.player.hiddenCine = h; },
      remove(a) { a.remove = true; if (G.run) G.run.entities = G.run.entities.filter((e) => e !== a); },
      ground(x, z, y = 40) { return G.run ? G.run.world.groundAt(x, z, y) : 0; },
    };
    return C;
  },
};
const CUT_SKIP = { skip: true };

// ---- Allgemeine Cutscenes ----
CUTSCENE.reg('bossIntro', async (C, p) => {
  const e = p.boss, B = p.def;
  C.letterbox(true);
  const pl = G.player;
  const mid = [(e.x + pl.x) / 2, e.y, (e.z + pl.z) / 2];
  C.cam([pl.x - Math.sin(pl.yaw) * 4, pl.y + 2.5, pl.z - Math.cos(pl.yaw) * 4], [e.x, e.y + e.height * 0.6, e.z], 55);
  e.invuln = 99;
  await C.move([e.x + Math.sin(e.yaw) * (6 + e.height), e.y + e.height * 0.5, e.z + Math.cos(e.yaw) * (6 + e.height)], [e.x, e.y + e.height * 0.7, e.z], 2.2, { fov: 42 });
  e.atkInfo = { kind: 'roar', t: 0, dur: 2 }; C.sfx('roar'); C.shake(0.8);
  UI.titleCard(B.title, B.name, '');
  await C.wait(2.4);
  UI.titleCard(null);
  await C.move([mid[0] + 4, mid[1] + 7, mid[2] + 6], [mid[0], mid[1] + 1, mid[2]], 1.0);
  e.invuln = 0;
}, { restoreSong: false });

CUTSCENE.reg('levelIntro', async (C, p) => {
  const run = G.run, L = run.L, pl = G.player;
  C.letterbox(true);
  const end = run.endRoom(), st = L.rooms[0];
  const mid = L.rooms[Math.floor(L.rooms.length / 2)];
  const hy = Math.max(st.h, mid.h, end.h) + 14;
  await C.fade(0, 0.01);
  C.cam([end.x + 8, end.h + 10, end.z + 8], [end.x, end.h + 1, end.z], 52);
  UI.titleCard(p.kicker || '', p.name, p.sub || '');
  await C.path([[end.x + 8, end.h + 10, end.z + 8], [mid.x + 6, hy, mid.z + 10], [st.x + 6, st.h + 8, st.z + 8], [pl.x - Math.sin(pl.yaw) * 6, pl.y + 3, pl.z - Math.cos(pl.yaw) * 6]], [[end.x, end.h + 1, end.z], [mid.x, mid.h + 1, mid.z], [st.x, st.h + 1, st.z], [pl.x, pl.y + 1.5, pl.z]], 6.5, { ease: easeInOut, fov: 52 });
  UI.titleCard(null);
  await C.wait(0.3);
});
