// Boss VEKTOR: Warnung → Auftritt → Phase A (Minen-Formationen) → Phase B (Laser-Wellen)
// → Phase C (Überhitzung, QTE-Wischfolge) → Treffer (Kamerafahrt, Zeitlupe) → … 3 Treffer = Sieg.
import { laneX, JUMP, BALL_RADIUS, BOSS_EVERY, ZONE_LENGTH } from '../core/config.js';
import { SCORE } from '../data/balance.js';
import { launch } from './player.js';

const WARN_DIST = 260;
const DIRS = ['left', 'right', 'up', 'down'];
const NAME = 'VEKTOR';
// Darstellungs-Maßstab des Boss-Modells: wirkt in 24 m Abstand sonst zu klein (Schwachpunkt-Position skaliert mit)
const VIEW_SCALE = 1.45;

/** Boss-Termin so verschieben, dass Warnung/Auftritt nicht mit einem Zonen-Banner (Zonengrenze) zusammenfallen. */
export function avoidZoneBoundary(at) {
  const warnS = at - WARN_DIST;
  const off = ((warnS % ZONE_LENGTH) + ZONE_LENGTH) % ZONE_LENGTH; // Abstand der Warnung hinter der letzten Grenze
  if (off < 260) return at + (260 - off);                          // kurz nach der Grenze → Banner abwarten
  if (off > ZONE_LENGTH - 120) return at + (ZONE_LENGTH - off) + 260; // kurz davor → hinter die Grenze legen
  return at;
}

export function createBoss(G) {
  const { E } = G;
  const B = {
    active: false, phase: 'idle', hp: 3, maxHp: 3, count: 0, view: null,
    d: 150, x: 0, y: 6, t: 0, cyc: 0, n: 0, timer: 0, lastFree: 1, qte: null, strike: null, outroT: 0,
    hazards: [],
  };
  const wp = new E.Vector3(), tmp = new E.Vector3();
  const qteEv = { active: false, sequence: [], index: 0, timeLeft: 0, timeTotal: 0 };
  let qteEmitT = 0;

  const emit = (phase) => G.emit('boss', { phase, hp: B.hp, maxHp: B.maxHp, name: NAME });
  const setView = (s) => { try { B.view?.setState?.(s); } catch {} };
  const lvl = () => B.count + B.cyc * 0.5 + Math.max(0, (G.run.s - 2200) / 6000);

  B.reset = () => {
    if (B.view) { B.view.object3d.visible = false; }
    B.active = false; B.phase = 'idle'; B.qte = null; B.strike = null; B.hazards.length = 0; B.count = 0;
    G.unslow('qte'); G.unslow('strike');
  };

  B.worldPos = (out) => out.set(B.x, B.y, -B.d);
  B.qteActive = () => !!B.qte;
  B.blocksDash = () => B.active;

  function ensureView() {
    if (!B.view) {
      B.view = G.ents.acquire('boss_vektor', null, 0, '');
    }
    B.view.object3d.visible = true;
  }

  /** Startet die Warnphase (normal per Distanz, oder Debug). */
  B.begin = () => {
    const run = G.run;
    B.active = true; B.phase = 'warning'; B.hp = B.maxHp = 3; B.cyc = 0; B.t = 0; B.qte = null; B.strike = null; B.lastRowS = 0;
    try { B.view?.setDamage?.(0); } catch {}
    G.spawner.stopAt = run.nextBossAt - 10;
    if (run.dashActive) G.endDash();
    G.audio.music?.('boss');
    G.sfx('bossWarning');
    G.popup('ACHTUNG: VEKTOR nähert sich!', 'warn');
    emit('warning');
  };

  function startAppear() {
    ensureView();
    B.phase = 'appear'; B.t = 0; B.d = 160; B.y = 10; B.x = 0;
    G.spawner.paused = true;
    setView('idle');
    G.sfx('bossAppear');
    G.shake(0.3);
    emit('appear');
  }

  function startMines() {
    B.phase = 'mines'; B.t = 0; B.n = (B.cyc === 0 ? 4 : 2) + Math.min(1, B.count); B.timer = 0.6;
    setView('attack');
    if (B.cyc === 0) emit('fight');
  }
  function startLasers() {
    B.phase = 'lasers'; B.t = 0; B.n = (B.cyc === 0 ? 3 : 2) + Math.min(1, B.count); B.timer = 0.9;
    setView('charge');
  }
  function startOverheat() {
    B.phase = 'overheat'; B.t = 0; setView('overheat');
    G.sfx('bossWarning', { pitch: 1.4, volume: 0.6 });
    G.popup('VEKTOR überhitzt!', 'info');
  }

  // ---------- Phase A: Minen ----------
  function throwMine(lane, sLand) {
    const run = G.run;
    const e = G.ents.spawn('boss_mine', lane, sLand);
    e.pending = true;
    e.data = { t: 0, dur: 0.55, s0: run.s + B.d, y0: B.y - 0.8, x0: B.x };
    B.hazards.push(e);
  }
  function volley() {
    const run = G.run, v = G.speedAt(run.s);
    const L = lvl();
    let free = (Math.random() * 3) | 0;
    if (free === B.lastFree && Math.random() < 0.7) free = (free + 1 + ((Math.random() * 2) | 0)) % 3;
    // Fairness: jede Reihe mindestens 0.6 s nach der vorigen (Zeit für Spurwechsel)
    const sLand = Math.max(run.s + v * 1.45, (B.lastRowS || 0) + v * 0.6);
    const type = L >= 2 && Math.random() < 0.3 ? 2 : (L >= 1 && Math.random() < 0.45 ? 1 : 0);
    if (type === 2) {
      // alle drei Spuren – springen!
      for (let l = 0; l < 3; l++) throwMine(l, sLand);
      for (let i = 0; i < 5; i++) G.ents.spawn('shard', 1, sLand + (i - 2) * 1.6, { y: 0.55 + 2.3 * Math.sin(((i + 0.5) / 5) * Math.PI) });
    } else {
      for (let l = 0; l < 3; l++) if (l !== free) throwMine(l, sLand);
      for (let i = -1; i <= 1; i++) G.ents.spawn('shard', free, sLand + i * 2.6);
      if (type === 1) {
        const f2 = free === 1 ? (Math.random() < 0.5 ? 0 : 2) : 1;
        const s2 = sLand + v * 0.62;
        for (let l = 0; l < 3; l++) if (l !== f2) throwMine(l, s2);
        for (let i = -1; i <= 1; i++) G.ents.spawn('shard', f2, s2 + i * 2.6);
        free = f2;
      }
    }
    B.lastFree = free;
    B.lastRowS = type === 1 ? sLand + v * 0.62 : sLand;
    G.sfx('bossMine', { pan: B.x / 5 });
    setView('attack');
  }

  // ---------- Phase B: Laser ----------
  function fireLaser() {
    const run = G.run, v = G.speedAt(run.s);
    const height = Math.random() < 0.5 ? 'low' : 'high';
    const e = G.ents.spawn('boss_laser', 1, run.s + v * 1.6, { height, x: 0 });
    e.pending = true; e.data = { t: 0, warn: 0.7 };
    try { e.view?.setState?.('warn'); } catch {}
    B.hazards.push(e);
    // Hinweis-Splitter: Sprungbogen (low) bzw. flache Linie (high)
    for (let i = -2; i <= 2; i++) G.ents.spawn('shard', 1, e.s + i * 2.2, { y: height === 'low' ? 1.9 - Math.abs(i) * 0.35 : 0.42 });
    setView('charge');
  }

  // ---------- Phase C: QTE ----------
  function startQTE() {
    const run = G.run;
    // Restliche Gefahren entfernen
    for (const e of B.hazards) if (e.alive) e.alive = false;
    B.hazards.length = 0;
    const len = Math.min(5, 3 + Math.floor((3 - B.hp + B.count * 2) / 2));
    const seq = [];
    for (let i = 0; i < len; i++) {
      let d = DIRS[(Math.random() * 4) | 0];
      if (i >= 2 && d === seq[i - 1] && d === seq[i - 2]) d = DIRS[(DIRS.indexOf(d) + 1) % 4];
      seq.push(d);
    }
    const per = Math.max(0.55, 1.05 * Math.pow(0.92, B.count));
    B.qte = { seq, idx: 0, tLeft: per * len, tTotal: per * len, inputT: 0 };
    B.phase = 'qte';
    setView('overheat');
    G.slowmo('qte', 0.22, Infinity);
    const p = G.p;
    launch(p, 7.5, 9, 3);
    G.sfx('homing', { pitch: 0.8 });
    emit('vulnerable');
    sendQte();
  }
  function sendQte(result) {
    const q = B.qte;
    qteEv.active = !!q && !result;
    qteEv.sequence = q ? q.seq : [];
    qteEv.index = q ? q.idx : 0;
    qteEv.timeLeft = q ? Math.max(0, q.tLeft) : 0;
    qteEv.timeTotal = q ? q.tTotal : 0;
    if (result) qteEv.result = result; else delete qteEv.result;
    G.emit('qte', qteEv);
  }
  B.qteInput = (dir) => {
    const q = B.qte;
    if (!q || !DIRS.includes(dir)) return false;
    if (dir === q.seq[q.idx]) {
      q.idx++;
      G.sfx('qteOk', { pitch: 1 + q.idx * 0.08 });
      if (q.idx >= q.seq.length) qteSuccess(); else sendQte();
    } else qteFail();
    return true;
  };
  function qteSuccess() {
    sendQte('ok');
    B.qte = null;
    G.unslow('qte');
    G.slowmo('strike', 0.45, Infinity);
    B.phase = 'strike';
    const bp = G.ballPos;
    B.strike = { t: 0, dur: 0.42, x0: bp.x, y0: bp.y, z0: bp.z, ret: false, rt: 0 };
    G.sfx('homing', { pitch: 1.2 });
    G.ballOverride = true;
  }
  function qteFail() {
    sendQte('fail');
    B.qte = null;
    G.unslow('qte');
    G.sfx('qteFail');
    G.popup('Daneben! VEKTOR weicht aus', 'warn');
    setView('idle');
    B.phase = 'dodge'; B.t = 0;
    B.dodgeX = B.x > 0 ? -3.2 : 3.2;
    G.p.g = JUMP.gravity; G.p.launch = 0;
  }

  /** Welt-Position des Schwachpunkts: Boss-Position + lokale Positionen der Eltern-Kette (Rotation ist klein → ignoriert). */
  function weakPointPos(out) {
    B.worldPos(out);
    const root = B.view?.object3d;
    let n = B.view?.weakPoint;
    if (!n) return out.add(tmp.set(0, -0.6, 1.4));
    let guard = 0;
    tmp.set(0, 0, 0);
    while (n && n !== root && guard++ < 8) { tmp.add(n.position); n = n.parent; }
    const sc = root ? root.scale.x : 1;
    return out.addScaledVector(tmp, sc);
  }
  B.weakPointPos = weakPointPos;

  function strikeStep(dtReal) {
    const S = B.strike;
    const bp = G.ballPos;
    if (!S.ret) {
      S.t += dtReal;
      const k = Math.min(1, S.t / S.dur);
      const e = k * k;
      weakPointPos(wp);
      bp.set(S.x0 + (wp.x - S.x0) * e, S.y0 + (wp.y - S.y0) * e + Math.sin(Math.PI * k) * 1.2, S.z0 + (wp.z - S.z0) * e);
      if (k >= 1) impact();
    } else {
      S.rt += dtReal;
      const k = Math.min(1, S.rt / 0.55);
      const e = 1 - (1 - k) * (1 - k);
      bp.set(S.x1 + (G.p.x - S.x1) * e, S.y1 + (3.2 - S.y1) * e, S.z1 * (1 - e));
      if (k >= 1) {
        B.strike = null; G.ballOverride = false; G.unslow('strike');
        const p = G.p; p.y = 3.2; launch(p, 1.5, JUMP.gravity, 0);
        if (B.hp <= 0) startDefeat(); else { B.phase = 'recover'; B.t = 0; }
      }
    }
  }
  function impact() {
    const run = G.run, S = B.strike;
    B.hp--;
    S.ret = true; S.rt = 0; S.x1 = G.ballPos.x; S.y1 = G.ballPos.y; S.z1 = G.ballPos.z;
    setView('hurt');
    try { B.view?.setDamage?.((B.maxHp - B.hp) / B.maxHp); } catch {}
    G.sfx('bossHit');
    G.burst('homingHit', wp.x, wp.y, wp.z, { scale: 2 });
    G.burst('explosion', wp.x, wp.y, wp.z, { scale: 1.6 });
    G.flash('#ffffff', 0.7);
    G.shake(0.75);
    G.hitstop(0.09);
    const pts = Math.round(SCORE.bossHit * run.mult);
    run.score += pts;
    G.popup(`Treffer! +${pts}`, 'great', wp.x, wp.y, wp.z);
    G.mood('happy', 1.2);
    emit('hit');
  }

  function startDefeat() {
    const run = G.run;
    B.phase = 'defeated'; B.t = 0;
    setView('defeated');
    B.worldPos(wp);
    G.burst('bigExplosion', wp.x, wp.y, wp.z, { scale: 2 });
    G.sfx('bossDefeat');
    G.flash('#fff3c0', 0.9);
    G.shake(1);
    G.slowmo('defeat', 0.3, 0.7);
    const shards = 100 + 50 * B.count, prisms = 2 + Math.min(3, B.count);
    run.shards += shards; run.prisms += prisms; run.bosses++;
    const pts = Math.round(SCORE.bossDefeat * run.mult);
    run.score += pts;
    G.popup(`VEKTOR besiegt! +${pts}`, 'perfect');
    G.popup(`+${shards} Splitter  +${prisms} Prismen`, 'great');
    G.stat('bossDefeat');
    G.mood('happy', 3);
    emit('defeated');
    B.count++;
    // nächster Boss: BOSS_EVERY Meter normales Laufen NACH diesem Kampf
    run.nextBossAt = avoidZoneBoundary(run.s + BOSS_EVERY);
    G.audio.music?.(G.world.zone?.music || 'sunreef');
  }

  function finish() {
    B.active = false; B.phase = 'idle';
    if (B.view) B.view.object3d.visible = false;
    G.spawner.resume(G.run.s + 70, G.run.nextBossAt - 10);
  }

  // ---------- Aktualisierung ----------
  B.update = (dt, dtReal) => {
    const run = G.run;
    if (!B.active) {
      if (G.state === 'run' && !run.crash && !G.tut.active && run.s >= run.nextBossAt - WARN_DIST) B.begin();
      return;
    }
    B.t += dt;
    // fliegende Minen / Laser
    for (let i = B.hazards.length - 1; i >= 0; i--) {
      const e = B.hazards[i];
      if (!e.alive || e.s < run.s - 30) { B.hazards.splice(i, 1); continue; }
      if (!e.pending) continue;
      const D = e.data;
      D.t += dt;
      if (e.kind === 'boss_mine') {
        const k = Math.min(1, D.t / D.dur);
        const sv = D.s0 + (e.s - D.s0) * k;
        e.zOff = e.s - sv;
        e.yOff = (D.y0 - e.y) * (1 - k) + Math.sin(Math.PI * k) * 2.2;
        e.x = D.x0 + (laneX(e.lane) - D.x0) * k;
        if (k >= 1) { e.pending = false; e.zOff = 0; e.yOff = 0; e.x = laneX(e.lane); G.burst('spark', e.x, 0.3, -(e.s - run.s), { count: 10 }); }
      } else if (D.t >= D.warn) {
        e.pending = false; try { e.view?.setState?.('fire'); } catch {}
        G.sfx('bossLaser', { volume: 0.8 });
        setView('attack');
      }
    }

    // Schwebeposition
    const ph = B.phase;
    if (ph !== 'appear' && ph !== 'defeated') {
      const tgtD = ph === 'qte' || ph === 'strike' ? 20 : 24;
      B.d += (tgtD - B.d) * Math.min(1, dt * 2);
      let tx = Math.sin(B.t * 0.9) * 2.6;
      if (ph === 'dodge') tx = B.dodgeX;
      B.x += (tx - B.x) * Math.min(1, dt * (ph === 'dodge' ? 6 : 1.8));
      B.y += (5.6 + Math.sin(B.t * 2.1) * 0.35 - B.y) * Math.min(1, dt * 3);
    }

    switch (ph) {
      case 'warning':
        if (run.s >= run.nextBossAt) startAppear();
        break;
      case 'appear': {
        const k = Math.min(1, B.t / 2.2), e = 1 - Math.pow(1 - k, 3);
        B.d = 160 + (24 - 160) * e; B.y = 10 + (5.6 - 10) * e; B.x = Math.sin(B.t * 2) * 3 * (1 - e);
        if (k >= 1) startMines();
        break;
      }
      case 'mines':
        B.timer -= dt;
        if (B.timer <= 0 && B.n > 0) { volley(); B.n--; B.timer = Math.max(0.75, 1.2 - 0.1 * lvl()); }
        if (B.n <= 0 && B.timer <= 0) startLasers();
        break;
      case 'lasers':
        B.timer -= dt;
        if (B.timer <= 0 && B.n > 0) { fireLaser(); B.n--; B.timer = Math.max(0.85, 1.15 - 0.08 * lvl()); }
        if (B.n <= 0 && B.timer <= -0.6) startOverheat();
        break;
      case 'overheat': {
        const clear = B.hazards.every((e) => !e.alive || e.s < run.s - 2);
        if (B.t > 0.9 && clear) startQTE();
        break;
      }
      case 'qte': {
        const q = B.qte;
        q.tLeft -= dtReal;
        qteEmitT -= dtReal;
        // Kugel schwebt im Zeitlupen-Sprung
        if (G.p.vy < 0 && G.p.y < 3.4) { G.p.vy = 0; G.p.g = 0.6; }
        if (q.tLeft <= 0) qteFail();
        else if (qteEmitT <= 0) { qteEmitT = 1 / 30; sendQte(); }
        break;
      }
      case 'strike': break; // läuft in Echtzeit über B.realtimeStep
      case 'recover':
        if (B.t > 0.8) { B.cyc++; setView('idle'); startMines(); }
        break;
      case 'dodge':
        if (B.t > 1.1) { B.cyc++; startMines(); }
        break;
      case 'defeated': {
        const k = Math.min(1, B.t / 2.8);
        B.y -= dt * (2 + k * 14); B.d += dt * 10; B.x += dt * 1.5;
        if (B.view) B.view.object3d.rotation.z += dt * 1.6;
        if (k >= 1) finish();
        break;
      }
      default: break;
    }
  };

  /** Strike-Schritt läuft in Echtzeit (unabhängig von Zeitlupe). */
  B.realtimeStep = (dtReal) => { if (B.phase === 'strike' && B.strike) strikeStep(dtReal); };

  const vctx = { s: 0, speed: 0, dist: 0, playerX: 0, boss: true, phase: 'idle', hp: 3 };
  B.updateView = (dt, time) => {
    if (!B.view || !B.view.object3d.visible) return;
    B.view.object3d.position.set(B.x, B.y, -B.d);
    B.view.object3d.scale.setScalar(VIEW_SCALE);
    if (B.phase !== 'defeated') { const r = B.view.object3d.rotation; r.x = 0; r.y = 0; r.z = Math.sin(B.t * 0.9) * -0.08; }
    vctx.s = G.run.s; vctx.speed = G.run.speed; vctx.dist = B.d; vctx.playerX = G.p.x; vctx.phase = B.phase; vctx.hp = B.hp;
    if (B.view.update) { try { B.view.update(dt, time, vctx); } catch (e) { B.view.update = null; console.warn('[game] boss view', e); } }
  };

  return B;
}
