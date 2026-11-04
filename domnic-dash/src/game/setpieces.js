// Set-Pieces: Feder/Launchpad, Schanze, Speed-Pad, Looping + Luft-Tricks.
import { laneX, BALL_RADIUS } from '../core/config.js';
import { SCORE } from '../data/balance.js';
import { TUNE } from './tuning.js';
import { launch, moveLane } from './player.js';

const TRICK_BY_INPUT = { up: 'flipB', down: 'flipF', left: 'spinL', right: 'spinR', attack: 'twirl' };

export function createSetPieces(G) {
  const S = { loop: null, laneLock: false };
  const trk = { active: false, count: 0, cur: null, t: 0, queue: null, points: 0 };
  S.trk = trk;

  S.reset = () => { S.loop = null; S.laneLock = false; trk.active = false; trk.cur = null; trk.queue = null; trk.count = 0; };

  /** Bodenhöhe (Schanze) unter Position x/s. */
  S.groundHeight = (x, s) => {
    const list = G.ents.list;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e.kind !== 'ramp' || !e.alive) continue;
      const s0 = e.s - TUNE.rampLen / 2;
      if (s < s0 || s > e.s + TUNE.rampLen / 2) continue;
      if (Math.abs(x - e.x) > 1.2) continue;
      return TUNE.rampH * (s - s0) / TUNE.rampLen;
    }
    return 0;
  };

  S.laneLocked = () => S.laneLock || !!S.loop;

  /** Prüft Kontakte mit Set-Pieces (pro Teilschritt). */
  S.check = (prevS) => {
    const run = G.run, p = G.p, list = G.ents.list;
    S.laneLock = false;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e.cat !== 'set' || !e.alive || e.used) continue;
      const ds = e.s - run.s;
      if (ds > 60) continue;
      switch (e.kind) {
        case 'spring':
          if (Math.abs(p.x - e.x) < 1.05 && p.y < p.r + 0.7 && prevS < e.s && run.s >= e.s - 0.3) fireSpring(e);
          break;
        case 'ramp': {
          const end = e.s + TUNE.rampLen / 2;
          if (prevS < end && run.s >= end && Math.abs(p.x - e.x) < 1.2 && !p.air && p.y > TUNE.rampH * 0.6) fireRamp(e);
          break;
        }
        case 'speedpad':
          if (Math.abs(p.x - e.x) < 1.15 && p.y < 1.3 && Math.abs(ds) < e.hd + 0.4) firePad(e);
          break;
        case 'loop':
          if (ds < run.speed * 0.6 && ds > 0) {
            S.laneLock = true;
            if (p.lane !== 1 && p.laneT >= 1) moveLane(p, p.lane < 1 ? 1 : -1);
          }
          if (run.s >= e.s && prevS < e.s + 0.5) startLoop(e);
          break;
        default: break;
      }
    }
  };

  function fireSpring(e) {
    e.used = true;
    const p = G.p;
    launch(p, TUNE.springV, TUNE.springG, 1);
    try { e.view?.setState?.('fire'); } catch {}
    G.sfx('spring', { pan: G.pan(p.x) });
    G.burst('speedpad', e.x, 0.3, -(e.s - G.run.s), { count: 18 });
    G.shake(0.12);
    G.cam.fovKick(0.5);
    G.stat('spring');
    beginTricks();
  }
  function fireRamp(e) {
    e.used = true;
    const p = G.p;
    p.y = TUNE.rampH + p.r;
    launch(p, TUNE.rampV, TUNE.rampG, 2);
    G.sfx('jump', { pitch: 1.25, pan: G.pan(p.x) });
    G.burst('dust', p.x, 0.2, 0, { count: 10 });
    G.cam.fovKick(0.35);
    beginTricks();
  }
  function firePad(e) {
    e.used = true;
    const run = G.run;
    run.padT = TUNE.speedpadTime;
    try { e.view?.setState?.('fire'); } catch {}
    G.sfx('speedpad', { pan: G.pan(G.p.x) });
    G.burst('speedpad', e.x, 0.2, -(e.s - run.s), { count: 22 });
    G.cam.fovKick(0.8);
    G.flash('#7dffcf', 0.18);
    G.stat('speedpad');
  }

  // ---------- Looping ----------
  function startLoop(e) {
    e.used = true;
    const run = G.run, p = G.p;
    const rr = TUNE.loopR - BALL_RADIUS;
    const v = Math.max(26, run.speed);
    S.loop = { e, t: 0, dur: (Math.PI * 2 * rr) / v, rr, s0: e.s, v };
    run.s = e.s;
    p.lane = 1; p.x = laneX(1); p.xFrom = p.xTo = p.x; p.laneT = 1; p.air = false; p.shrinkT = 0; p.vy = 0;
    G.ballOverride = true;
    G.sfx('loop');
    G.cam.fovKick(0.4);
  }
  /** Ein Teilschritt im Looping: Welt steht, Kugel fährt die Kreisbahn. */
  S.loopStep = (h) => {
    const L = S.loop, run = G.run, p = G.p;
    L.t += h;
    const k = Math.min(1, L.t / L.dur);
    const th = k * Math.PI * 2;
    const y = TUNE.loopR - L.rr * Math.cos(th);
    const zrel = L.rr * Math.sin(th);
    G.ballPos.set(0, y, -zrel);
    p.y = y; p.x = 0;
    G.bs = run.s + zrel;
    run.speed = L.v;
    if (k >= 1) {
      S.loop = null; G.ballOverride = false; G.bs = run.s;
      p.y = p.r;
      run.loops++;
      const pts = Math.round(SCORE.loop * run.mult);
      run.score += pts;
      G.popup(`Looping! +${pts}`, 'great');
      G.stat('loop');
      G.sfx('trickLand', { pitch: 1.1 });
      G.mood('happy', 1);
    }
  };

  // ---------- Tricks ----------
  function beginTricks() { trk.active = true; trk.count = 0; trk.cur = null; trk.queue = null; trk.t = 0; }
  S.canTrick = () => trk.active && G.p.air && G.p.launch > 0 && G.p.launch < 3;
  S.trickInput = (a) => {
    const name = TRICK_BY_INPUT[a];
    if (!name) return false;
    if (trk.cur && trk.t < TUNE.trickTime * 0.65) { trk.queue = name; return true; }
    startTrick(name);
    return true;
  };
  function startTrick(name) {
    const run = G.run;
    trk.cur = name; trk.t = 0; trk.count++;
    const comboMult = 1 + (G.ability('comboBonus') || 0) / 100;
    const pts = Math.round(SCORE.trick * comboMult * (1 + (trk.count - 1) * 0.25) * run.mult);
    run.score += pts; run.trickCount++;
    G.sfx('trick', { pitch: 1 + (trk.count - 1) * 0.1, pan: G.pan(G.p.x) });
    G.burst('trick', G.ballPos.x, G.ballPos.y, G.ballPos.z, { count: 14 });
    G.popup(`${TUNE.trickNames[name]} +${pts}`, 'good');
    G.emit('trick', { name, points: pts, perfect: false });
    G.stat('trick');
  }
  S.updateTricks = (dt) => {
    if (!trk.cur) return;
    trk.t += dt;
    if (trk.t >= TUNE.trickTime) {
      trk.cur = null;
      if (trk.queue) { const q = trk.queue; trk.queue = null; if (G.p.air) startTrick(q); }
    }
  };
  /** Landung nach Luftabschnitt bewerten. */
  S.onLand = () => {
    if (!trk.active) return;
    trk.active = false;
    if (trk.count > 0) {
      const run = G.run;
      const clean = !trk.cur || trk.t > TUNE.trickTime * 0.8;
      if (clean) {
        const comboMult = 1 + (G.ability('comboBonus') || 0) / 100;
        const pts = Math.round(SCORE.perfectTrickLanding * comboMult * run.mult);
        run.score += pts;
        G.popup(`Perfekte Landung! +${pts}`, 'perfect');
        G.emit('trick', { name: 'landing', points: pts, perfect: true });
        G.sfx('trickLand');
        G.burst('confetti', G.ballPos.x, G.ballPos.y + 0.5, 0, { count: 30 });
        G.mood('happy', 1.2);
      } else {
        G.popup('Wackelige Landung', 'info');
      }
    }
    trk.cur = null; trk.queue = null;
  };

  return S;
}
