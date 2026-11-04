// Domnic Dash – Spiel-Logik (GAMEPLAY). Zustandsmaschine, Spieler, Lauf, Punkte, Treffer, Power-ups, Dash,
// Homing, Zonen, Musik, HUD/Bus-Events. Module: player, collision, records, layout, patterns, spawner,
// entities, camera, boss, setpieces, tutorial, autopilot, fairness (Node-Test).
import * as E from '../engine/index.js'; // eigene Engine (DashGL): Spiel-Logik nutzt nur Vector3 und Group
import { bus as defaultBus } from '../core/events.js';
import { laneX, BALL_RADIUS, SPEED, JUMP, ZONE_LENGTH, FIRST_BOSS_AT, DESPAWN_BEHIND } from '../core/config.js';
import { bendVector } from '../core/bend.js';
import { ZONES } from '../data/zones.js';
import { SKIN_BY_ID } from '../data/skins.js';
import { powerupDuration, reviveCost, DASH_PER_SHARD, DASH_PER_ENEMY, SCORE } from '../data/balance.js';
import { TUNE, baseSpeedAt, R } from './tuning.js';
import { createPlayer, resetPlayer, stepPlayer, moveLane, jump, down, launch, bounceBack, BUFFER_TIME, EV_LAND, EV_JUMP, EV_SHRINK } from './player.js';
import { contact, overheadAt, sphereBox, C_HIT, C_STOMP, C_ROLL, C_BOUNCE } from './collision.js';
import { updatePos } from './records.js';
import { createEntities } from './entities.js';
import { createSpawner } from './spawner.js';
import { createCameraRig } from './camera.js';
import { createBoss } from './boss.js';
import { createSetPieces } from './setpieces.js';
import { createTutorial } from './tutorial.js';
import { createAutopilot } from './autopilot.js';

// Dur-Tonleiter (Halbtöne) für steigende Splitter-Tonhöhe
const SCALE = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23, 24];
const PU_TEXT = { magnet: 'Magnet!', shield: 'Schild!', multiplier: 'Doppelte Punkte!', dash: 'Dash voll!', megashard: '+50 Splitter!' };
const MENU_YAW = Math.PI; // Kugel schaut im Menü zur Kamera

export function createGame(ctx) {
  const { pipeline, world, art, audio, save } = ctx;
  const fx = ctx.fx || art?.fx || { burst() {}, update() {}, clear() {} };
  const bus = ctx.bus || defaultBus;
  const G = { ctx, E, pipeline, world, art, fx, audio, save, bus, scene: pipeline.scene, camera: pipeline.camera };
  G.state = 'menu';
  G.time = 0; G.realTime = 0; G.timeScale = 1;
  G.p = createPlayer(1);
  G.bs = 0;
  G.ballPos = new E.Vector3(0, R, 0);
  G.ballOverride = false;
  G.homingTarget = null;
  G.dbg = { autopilot: false, godMode: false, speed: null, timeScale: 1 };
  G.countdown = null;
  const slow = new Map();
  const tmpV = new E.Vector3();

  // ---------------- Hilfen ----------------
  G.emit = (n, p) => bus.emit(n, p);
  G.stat = (type, n = 1, value) => bus.emit('stat', value === undefined ? { type, n } : { type, n, value });
  G.sfx = (name, o) => { try { audio.sfx?.(name, o); } catch (e) { /* Audio darf Spiel nie stoppen */ } };
  G.burst = (kind, x, y, z, o) => { try { tmpV.set(x, y, z); fx.burst?.(kind, tmpV, o); } catch (e) { /* FX optional */ } };
  G.pan = (x) => Math.max(-0.8, Math.min(0.8, x / 4.8));
  G.shake = (a) => G.cam.addTrauma(a);
  G.flash = (c, a) => { try { pipeline.setFlash?.(c, a); } catch {} };
  G.slowmo = (id, scale, dur) => slow.set(id, { scale, t: dur });
  G.unslow = (id) => slow.delete(id);
  G.hitstop = (d) => slow.set('hitstop', { scale: 0.06, t: d });
  G.mood = (m, t) => { G.run.mood = m; G.run.moodT = t; };
  G.ability = (type) => (G.run.ab && G.run.ab.type === type ? G.run.ab.value : 0);
  const upg = (k) => Math.max(0, Math.min(5, save.data.upgrades?.[k] || 0));
  G.speedAt = (s) => G.dbg.speed ?? (G.tut?.active ? TUNE.tutorialSpeed : baseSpeedAt(s));
  G.zoneAt = (s) => {
    const k = Math.max(0, Math.floor(s / ZONE_LENGTH) - Math.floor(G.run.s / ZONE_LENGTH));
    return ZONES[(G.run.zoneIdx + k) % ZONES.length].id;
  };
  G.popup = (text, kind = 'info', wx, wy, wz) => {
    const pl = { text, kind };
    if (wx !== undefined) {
      try {
        tmpV.set(wx, wy, wz); bendVector(tmpV);
        const sc = G.cam.project(tmpV.x, tmpV.y, tmpV.z);
        if (sc) pl.screen = sc;
      } catch {}
    }
    bus.emit('popup', pl);
  };

  // ---------------- Module ----------------
  G.run = newRun();
  G.ents = createEntities(G);
  G.spawner = createSpawner(G);
  G.cam = createCameraRig(G);
  G.boss = createBoss(G);
  G.sets = createSetPieces(G);
  G.tut = createTutorial(G);
  G.ap = createAutopilot(G);

  // Kugel
  let ball;
  try { ball = art.createBall(save.data.equippedSkin || 'domnic'); } catch (e) { console.error('[game] createBall', e); }
  if (!ball || !ball.object3d) {
    ball = { object3d: new E.Group(), setSkin() {}, update() {}, dispose() {} };
  }
  G.scene.add(ball.object3d);
  let ballYaw = MENU_YAW;
  const st = {
    speed: 0, scroll: 0, airborne: false, shrink: 0, dash: false, shield: false, magnet: false, multiplier: false,
    invuln: false, hurt: 0, trick: null, lean: 0, homing: false, mood: 'normal', menu: true,
  };

  // Homing-Reticle
  let reticle = null;
  try { reticle = G.ents.acquire('homing_reticle', null, 0, ''); reticle.object3d.visible = false; } catch {}

  // HUD-Objekt (wiederverwendet → keine Allokation pro Frame)
  const hud = { score: 0, shards: 0, distance: 0, dash: 0, dashActive: false, dashReady: false, dashLocked: false, multiplier: 1, powerups: [], speed: 0, combo: 0, state: 'menu' };
  const puSlot = { magnet: { id: 'magnet', remaining: 0, duration: 1 }, shield: { id: 'shield', remaining: 0, duration: 1 }, multiplier: { id: 'multiplier', remaining: 0, duration: 1 }, scoreBoost: { id: 'scoreBoost', remaining: 1, duration: 1 } };
  const wctx = { s: 0, speed: 0, scroll: 0, time: 0, playerX: 0, dash: false, menu: true };
  const rctx = { s: 0, speed: 0, dist: 0, playerX: 0, dash: false, time: 0 };

  function newRun() {
    return {
      s: 0, speed: 0, dashMul: 1, padMul: 1, padT: 0, time: 0, rampT: 0, scroll: 0,
      score: 0, shards: 0, prisms: 0, enemies: 0, trickCount: 0, bosses: 0, combo: 0, maxCombo: 0, loops: 0,
      homingCount: 0, jumps: 0, shrinks: 0, dashes: 0, powerups: 0, hits: 0, nearMisses: 0,
      dash: 0, dashActive: false, dashT: 0, dashDur: 1, dashReadyShown: false, headStart: false, headStartEnd: 0, cruiseUntil: 0,
      invulnT: 0, shieldT: 0, shieldDur: 1, magnetT: 0, magnetDur: 1, x2T: 0, x2Dur: 1, scoreBoost: false,
      revives: 0, freeRevives: 0, nextBossAt: FIRST_BOSS_AT, zoneIdx: 0, nextZoneAt: ZONE_LENGTH,
      botChain: 0, botChainT: 0, homingChain: 0, nearMissCd: 0, distAcc: 0,
      mult: 1, rankMult: 1, skinScore: 1, skin: 'domnic', ab: null, boosts: {},
      hurt: 0, mood: 'normal', moodT: 0, crash: null, homing: null, reviveT: 0, ended: false,
    };
  }

  function setState(s) {
    G.state = s; game.state = s; hud.state = s;
    bus.emit('game:state', { state: s });
  }

  // ---------------- Lauf-Steuerung ----------------
  function clearScene() {
    G.ents.clear();
    try { fx.clear?.(); } catch {}
    G.boss.reset();
    G.sets.reset();
    G.tut.stop();
    slow.clear(); G.timeScale = 1;
    G.ballOverride = false;
    G.homingTarget = null;
    if (reticle) reticle.object3d.visible = false;
    try { pipeline.setSpeedEffect?.(0); pipeline.setVignette?.('#000', 0); } catch {}
  }

  function startRun(opts = {}) {
    const from = G.state;
    if (G.run && !G.run.ended && (from === 'run' || from === 'paused' || from === 'reviveOffer' || (from === 'countdown' && G.run.time > 0))) endRun(true, true);
    clearScene();
    G.run = newRun();
    const run = G.run;
    run.skin = save.data.equippedSkin || 'domnic';
    try { ball.setSkin(run.skin); } catch {}
    run.ab = SKIN_BY_ID[run.skin]?.ability || null;
    run.rankMult = Math.max(1, save.data.missions?.rank || 1);
    run.skinScore = 1 + G.ability('scoreBonus') / 100;
    run.freeRevives = G.ability('freeRevive');
    run.highAtStart = save.data.highScore || 0;

    // Vor-Lauf-Boosts (verbrauchen Verbrauchsgegenstände)
    const want = opts.boosts || {}, applied = {};
    const cons = save.data.consumables || (save.data.consumables = {});
    let used = false;
    for (const k of ['headStart', 'shield', 'scoreBoost']) {
      if (want[k] && (cons[k] || 0) > 0) { cons[k]--; applied[k] = true; used = true; }
    }
    if (used) { save.persist?.(); bus.emit('save:changed', { key: 'consumables' }); }
    run.boosts = applied;

    resetPlayer(G.p, 1);
    G.bs = 0;
    try { world.reset?.(0, ZONES[0].id); } catch (e) { console.warn('[game] world.reset', e); }

    let hs = G.ability('headStart');
    if (applied.headStart) hs += powerupDuration.headStart(upg('headStart'));
    if (hs > 0) { run.headStart = true; run.headStartEnd = hs; run.cruiseUntil = hs + 40; }
    if (applied.shield || G.ability('startShield')) giveShield(false);
    if (applied.scoreBoost) run.scoreBoost = true;
    computeMult();

    G.spawner.reset(45);
    G.spawner.stopAt = run.nextBossAt - 10;
    const tut = opts.tutorial ?? !save.data.tutorialDone;
    if (tut && !run.headStart) G.tut.start();

    G.countdown = { n: 3, t: 0, step: from === 'gameover' ? 0.42 : 0.55, resume: false };
    G.cam.setMode('run');
    setState('countdown');
    bus.emit('run:start', { skin: run.skin, boosts: applied });
    bus.emit('countdown', { n: 3 });
    G.sfx('countdown');
    const z = ZONES[0];
    bus.emit('zone', { id: z.id, name: z.name, subtitle: z.subtitle, index: 0 });
    audio.music?.(z.music);
    audio.setPaused?.(false);
    return true;
  }

  function goRun() {
    const resume = G.countdown?.resume;
    G.countdown = null;
    setState('run');
    if (!resume) { G.run.rampT = 0; G.stat('zone', 1, ZONES[0].id); }
    audio.setPaused?.(false);
  }

  function pause() {
    if (G.state !== 'run' && G.state !== 'countdown') return false;
    G.pausedFrom = G.state;
    setState('paused');
    audio.setPaused?.(true);
    return true;
  }
  function resume() {
    if (G.state !== 'paused') return false;
    audio.setPaused?.(false);
    const wasInitial = G.pausedFrom === 'countdown' && G.run.time === 0;
    G.countdown = { n: 3, t: 0, step: wasInitial ? 0.55 : 0.4, resume: !wasInitial };
    setState('countdown');
    bus.emit('countdown', { n: 3 });
    G.sfx('countdown');
    return true;
  }

  function quitToMenu() {
    if (G.run && !G.run.ended && ['run', 'paused', 'countdown', 'reviveOffer'].includes(G.state) && (G.run.time > 0 || G.run.s > 0)) endRun(true, true);
    clearScene();
    G.run = newRun();
    resetPlayer(G.p, 1);
    try { world.reset?.(0, ZONES[0].id); } catch {}
    try { ball.setSkin(save.data.equippedSkin || 'domnic'); } catch {}
    G.countdown = null;
    G.cam.setMode('menu');
    setState('menu');
    audio.setPaused?.(false);
    audio.music?.('menu');
    return true;
  }

  // ---------------- Punkte / Multiplikator ----------------
  function computeMult() {
    const run = G.run;
    run.mult = run.rankMult * (run.x2T > 0 ? 2 : 1) * (run.scoreBoost ? 2 : 1) * run.skinScore;
  }
  function addDash(x) {
    const run = G.run;
    if (run.dashActive || run.headStart) return;
    run.dash = Math.min(1, run.dash + x * (1 + G.ability('dashCharge') / 100));
    if (run.dash >= 1 && !run.dashReadyShown) {
      run.dashReadyShown = true;
      G.popup(G.boss.active ? 'Dash bereit (nach dem Boss)' : 'DASH BEREIT!', 'info');
      G.sfx('powerup', { pitch: 1.5, volume: 0.5 });
      bus.emit('dashReady', {});
    }
  }
  function addShards(n) {
    const run = G.run;
    run.shards += n;
    run.score += SCORE.shard * n * run.mult;
    addDash(DASH_PER_SHARD * n);
  }

  // ---------------- Sammeln ----------------
  function collect(e) {
    const run = G.run;
    e.alive = false;
    const z = -(e.s - run.s) + e.zOff;
    if (e.cat === 'shard') {
      run.combo++;
      if (run.combo > run.maxCombo) run.maxCombo = run.combo;
      addShards(1);
      const step = SCALE[(run.combo - 1) % SCALE.length];
      G.sfx('shard', { pitch: Math.pow(2, step / 12), volume: 0.55, pan: G.pan(e.x) });
      G.burst('shard', e.x, e.y, z, { count: 5 });
      G.stat('shard', 1);
      if (run.combo % 25 === 0) {
        const cm = 1 + G.ability('comboBonus') / 100;
        const pts = Math.round(run.combo * 4 * cm * run.mult);
        run.score += pts;
        G.popup(`Kombo ${run.combo}! +${pts}`, 'great');
        G.mood('happy', 0.8);
      }
    } else if (e.cat === 'prism') {
      run.prisms++;
      run.score += SCORE.prism * run.mult;
      G.sfx('prism', { pan: G.pan(e.x) });
      G.burst('prism', e.x, e.y, z, { count: 24 });
      G.flash('#ffd6ff', 0.25);
      G.popup('+1 Prisma', 'great', e.x, e.y + 0.6, z);
      G.stat('prism');
      G.mood('happy', 1);
    } else if (e.cat === 'pu') {
      collectPowerup(e.kind.slice(3), e, z);
    }
  }

  function giveShield(fx_ = true) {
    const run = G.run;
    run.shieldDur = powerupDuration.shield(upg('shield'));
    run.shieldT = run.shieldDur;
    if (fx_) bus.emit('powerup', { id: 'shield', duration: run.shieldDur });
  }

  function collectPowerup(id, e, z) {
    const run = G.run;
    let duration = 0;
    switch (id) {
      case 'magnet':
        run.magnetDur = powerupDuration.magnet(upg('magnet')) * (1 + G.ability('magnetDuration') / 100);
        run.magnetT = run.magnetDur; duration = run.magnetDur;
        G.sfx('magnet');
        break;
      case 'shield': giveShield(false); duration = run.shieldDur; break;
      case 'multiplier':
        run.x2Dur = powerupDuration.multiplier(upg('multiplier')); run.x2T = run.x2Dur; duration = run.x2Dur;
        computeMult();
        break;
      case 'dash':
        if (run.dashActive) run.dashT = run.dashDur; // läuft ein Dash → wieder auffüllen
        else { run.dash = 1; run.dashReadyShown = false; addDash(0.0001); }
        break;
      case 'megashard': addShards(50); G.stat('shard', 50); break;
      default: break;
    }
    run.powerups++;
    G.sfx('powerup', { pan: G.pan(e.x) });
    G.burst('powerup', e.x, e.y, z, { count: 30 });
    G.flash('#bff6ff', 0.2);
    G.popup(PU_TEXT[id] || id, 'good', e.x, e.y + 0.8, z);
    bus.emit('powerup', { id, duration });
    G.stat('powerup', 1, id);
    G.mood('happy', 0.8);
  }

  // ---------------- Bots / Hindernisse ----------------
  function destroyBot(e, how) {
    const run = G.run, p = G.p;
    if (!e.alive) return;
    e.alive = false;
    const z = -(e.s - run.s);
    const y = e.cat === 'bot' ? e.cy : 0.6;
    G.burst('explosion', e.x, y, z, { scale: 1 });
    G.sfx('enemyDestroy', { pan: G.pan(e.x), pitch: 0.95 + Math.random() * 0.15 });
    G.shake(0.18);
    G.hitstop(0.035);
    run.enemies++;
    run.botChain = run.botChainT > 0 ? run.botChain + 1 : 1;
    run.botChainT = TUNE.chainWindow;
    const em = 1 + G.ability('enemyScore') / 100;
    let pts = SCORE.enemy * em;
    if (run.botChain >= 2) pts += SCORE.homingChainBonus * (run.botChain - 1) * (1 + G.ability('comboBonus') / 100);
    pts = Math.round(pts * run.mult);
    run.score += pts;
    G.popup(run.botChain >= 2 ? `Kette x${run.botChain}  +${pts}` : `+${pts}`, run.botChain >= 3 ? 'great' : 'score', e.x, y + 0.8, z);
    addDash(DASH_PER_ENEMY);
    G.stat('enemy');
    G.tut.notify('botKill');
    if (how === 'stomp') {
      launch(p, TUNE.stompBounce, JUMP.gravity, 0);
      G.sfx('jump', { pitch: 1.3, volume: 0.6 });
    }
  }

  function smash(e, quiet) {
    if (!e.alive) return;
    if (e.cat === 'bot') { destroyBot(e, 'dash'); return; }
    e.alive = false;
    const z = -(e.s - G.run.s);
    G.burst(quiet ? 'spark' : 'explosion', e.x, Math.min(1.5, (e.y0 + e.y1) / 2), z, { scale: 0.8, count: 12 });
    if (!quiet) { G.sfx('enemyDestroy', { pitch: 0.7, volume: 0.6, pan: G.pan(e.x) }); G.shake(0.12); }
    G.run.score += 20 * G.run.mult;
  }

  /** Räumt Gefahren im Bereich [s0, s1] weg (fair: nach Dash, Wiederbelebung). */
  function clearRange(s0, s1, loud) {
    for (const e of G.ents.list) {
      if (!e.alive || (e.cat !== 'hazard' && e.cat !== 'bot')) continue;
      if (e.s + e.hd < s0 || e.s - e.hd > s1) continue;
      smash(e, !loud);
    }
  }

  function wallBounce(e) {
    const p = G.p, run = G.run;
    bounceBack(p, e.move ? e.x : null);
    run.invulnT = Math.max(run.invulnT, 0.25);
    G.sfx('hit', { volume: 0.35, pitch: 1.5, pan: G.pan(p.x) });
    G.burst('spark', (p.x + e.x) / 2, p.y, 0, { count: 10 });
    G.shake(0.22);
    G.cam.nudge(p.x < e.x ? -1 : 1);
  }

  function takeHit(e) {
    const run = G.run, p = G.p;
    if (run.shieldT > 0) {
      run.shieldT = 0;
      run.invulnT = TUNE.invulnShield;
      G.sfx('shieldBreak');
      G.burst('shieldBreak', p.x, p.y, 0, { count: 30 });
      G.flash('#9fe8ff', 0.4);
      G.shake(0.35);
      G.popup('Schild hat dich gerettet!', 'info');
      smash(e, false);
      return;
    }
    run.hits++;
    G.stat('hit');
    if (G.tut.active) {
      run.invulnT = 1.2; G.sfx('hit', { volume: 0.6 }); G.flash('#ff4060', 0.3); G.shake(0.3);
      return;
    }
    if (run.shards > 0) {
      const half = G.ability('halfLoss') > 0;
      const lost = half ? Math.ceil(run.shards / 2) : run.shards;
      run.shards -= lost;
      run.combo = 0;
      run.invulnT = TUNE.invulnHit;
      run.hurt = 1;
      G.mood('hurt', 1.2);
      G.sfx('hit', { pan: G.pan(p.x) });
      G.sfx('shardLoss');
      G.burst('scatter', p.x, p.y + 0.3, 0, { count: Math.min(40, 8 + lost) });
      G.flash('#ff3050', 0.45);
      G.shake(0.55);
      G.slowmo('hit', 0.35, 0.18);
      spawnScatter(Math.min(TUNE.scatterMax, lost));
      bus.emit('hit', { shardsLost: lost, shardsLeft: run.shards });
      G.popup(`-${lost} Splitter`, 'warn');
    } else {
      crash(e);
    }
  }

  /** Verlorene Splitter fliegen heraus und sind kurz wieder einsammelbar (fair). */
  function spawnScatter(n) {
    const run = G.run, p = G.p, v = Math.max(10, run.speed);
    for (let i = 0; i < n; i++) {
      const e = G.ents.spawn('shard', p.lane, run.s + 1.5, { x: p.x, y: p.y + 0.3 });
      e.scatter = true; e.pending = true; e.life = TUNE.scatterLife;
      const tLand = 0.45;
      const sLand = run.s + v * (0.55 + Math.random() * 0.75);
      const xLand = Math.max(-2.6, Math.min(2.6, (Math.random() * 2 - 1) * 2.8));
      e.vs = (sLand - e.s) / tLand; e.vx = (xLand - e.x) / tLand; e.vy = 7 + Math.random() * 2.5;
      e.data = { t: 0, tLand };
    }
  }

  function crash(e) {
    const run = G.run, p = G.p;
    if (run.crash) return;
    run.crash = { t: 0, v: -Math.min(9, run.speed * 0.22) };
    run.hurt = 1;
    G.mood('dizzy', 99);
    if (run.dashActive) endDash(true);
    launch(p, 6.5, JUMP.gravity, 0);
    p.shrinkT = 0;
    G.sfx('death');
    G.sfx('hit', { pitch: 0.7 });
    G.burst('spark', p.x, p.y, 0, { count: 26 });
    G.burst('dust', p.x, 0.2, 0, { count: 20 });
    G.flash('#ff1030', 0.7);
    G.shake(0.9);
    G.slowmo('crash', 0.3, 0.45);
    bus.emit('hit', { shardsLost: 0, shardsLeft: 0 });
    if (G.homingTarget) { G.homingTarget = null; bus.emit('homing', { available: false }); }
  }

  function offerRevive() {
    const run = G.run;
    const cost = reviveCost(run.revives);
    const free = run.freeRevives > 0;
    run.reviveT = 5;
    setState('reviveOffer');
    bus.emit('reviveOffer', { cost, currency: 'prisms', timeout: 5, free, canAfford: free || (save.data.prisms || 0) >= cost, count: run.revives });
    audio.setIntensity?.(0);
  }

  function revive() {
    if (G.state !== 'reviveOffer') return false;
    const run = G.run, p = G.p;
    const cost = reviveCost(run.revives);
    if (run.freeRevives > 0) run.freeRevives--;
    else if (!save.spend('prisms', cost)) { G.sfx('uiError'); return false; }
    run.revives++;
    G.stat('revive');
    run.crash = null;
    run.hurt = 0;
    G.mood('focused', 1.5);
    p.air = false; p.vy = 0; p.y = p.r; p.shrinkT = 0; p.launch = 0; p.fastFall = false;
    p.x = laneX(p.lane); p.xFrom = p.xTo = p.x; p.laneT = 1;
    clearRange(run.s - 8, run.s + Math.max(80, G.speedAt(run.s) * 2.6), true);
    for (const b of G.boss.hazards) if (b.alive && b.s < run.s + 90) b.alive = false;
    run.invulnT = TUNE.invulnRevive;
    run.rampT = 0.15;
    G.sfx('revive');
    G.burst('powerup', p.x, p.y, 0, { count: 40 });
    G.flash('#ffffff', 0.6);
    G.popup("Weiter geht's!", 'good');
    setState('run');
    audio.setPaused?.(false);
    return true;
  }

  function declineRevive() {
    if (G.state !== 'reviveOffer') return false;
    endRun(false);
    return true;
  }

  function endRun(quit = false, silent = false) {
    const run = G.run, d = save.data;
    if (run.ended) return null;
    run.ended = true;
    const distance = Math.floor(run.s);
    const score = Math.floor(run.score);
    const shardBonus = Math.floor(run.shards * G.ability('shardBonus') / 100);
    const newHigh = score > (d.highScore || 0) && score > 0;
    if (newHigh) d.highScore = score;
    if (distance > (d.bestDistance || 0)) d.bestDistance = distance;
    const s = d.stats || (d.stats = {});
    const inc = (k, n) => { s[k] = (s[k] || 0) + n; };
    inc('runs', 1); inc('distance', distance); inc('shards', run.shards + shardBonus); inc('prisms', run.prisms);
    inc('enemies', run.enemies); inc('jumps', run.jumps); inc('shrinks', run.shrinks); inc('tricks', run.trickCount);
    inc('dashes', run.dashes); inc('bosses', run.bosses); inc('powerups', run.powerups); inc('revives', run.revives);
    inc('homing', run.homingCount); inc('loops', run.loops); inc('playTime', Math.round(run.time));
    if (score > 0) {
      const lb = d.leaderboard || (d.leaderboard = []);
      lb.push({ name: d.playerName || 'Spieler', score, distance, skin: run.skin, date: Date.now() });
      lb.sort((a, b) => b.score - a.score);
      lb.length = Math.min(lb.length, 10);
    }
    d.lastPlayed = Date.now();
    if (run.shards + shardBonus > 0) save.addShards(run.shards + shardBonus);
    if (run.prisms > 0) save.addPrisms(run.prisms);
    save.persist?.(true);
    bus.emit('save:changed', { key: 'stats' });
    const payload = {
      score, distance, shards: run.shards, shardBonus, prisms: run.prisms, enemies: run.enemies, tricks: run.trickCount,
      bosses: run.bosses, maxCombo: run.maxCombo, duration: Math.round(run.time * 10) / 10, newHighScore: newHigh,
      skin: run.skin, multiplier: Math.round(run.mult * 100) / 100, quit: !!quit,
    };
    if (!silent) {
      setState('gameover');
      audio.music?.('results');
      if (newHigh) G.sfx('highscore');
      G.mood('dizzy', 99);
    }
    bus.emit('run:end', payload);
    return payload;
  }

  // ---------------- Dash ----------------
  function startDash() {
    const run = G.run;
    if (run.dash < 1 || run.dashActive || run.headStart || run.crash || G.sets.loop || run.homing || G.boss.qte || G.boss.strike) return false;
    if (G.boss.active) { G.popup('Dash im Bosskampf gesperrt', 'warn'); G.sfx('uiError'); return false; }
    run.dashActive = true;
    run.dashDur = powerupDuration.dash(upg('dash')) * (1 + G.ability('dashDuration') / 100);
    run.dashT = run.dashDur;
    G.p.shrinkT = 0;
    G.sfx('dashStart');
    G.burst('dashBurst', G.p.x, G.p.y, 0, { count: 40 });
    G.flash('#a6f4ff', 0.35);
    G.shake(0.3);
    G.cam.fovKick(1);
    run.dashes++;
    G.stat('dash');
    G.tut.notify('dashStart');
    return true;
  }
  function endDash(silent) {
    const run = G.run;
    const wasHead = run.headStart;
    run.dashActive = false; run.headStart = false;
    if (!wasHead) run.dash = 0;
    run.dashReadyShown = false;
    run.invulnT = Math.max(run.invulnT, TUNE.invulnDashEnd);
    if (!silent) {
      G.sfx('dashEnd');
      clearRange(run.s - 2, run.s + Math.max(28, G.speedAt(run.s) * 1.0), false);
      if (wasHead) G.popup("Los geht's!", 'info');
    }
  }
  G.endDash = endDash;

  // ---------------- Homing ----------------
  function canHoming() {
    const run = G.run;
    return !(run.dashActive || run.headStart || run.crash || run.homing || G.sets.loop || G.boss.qte || G.boss.strike || G.sets.canTrick());
  }
  function findHomingTarget() {
    const run = G.run, p = G.p;
    let best = null, bestSc = Infinity;
    for (const e of G.ents.list) {
      if (!e.alive || e.cat !== 'bot' || !e.info.attack) continue;
      const ds = e.s - run.s;
      if (ds < TUNE.homingMin || ds > TUNE.homingMax) continue;
      const sc = ds + Math.abs(e.x - p.x) * 1.5;
      if (sc < bestSc) { bestSc = sc; best = e; }
    }
    return best;
  }
  function startHoming() {
    const run = G.run, p = G.p, e = G.homingTarget;
    if (!e || !canHoming()) return false;
    const d = e.s - run.s;
    run.homing = { e, t: 0, dur: 0.11 + d / 115, x0: p.x, y0: p.y, s0: run.s };
    run.homingLaneBuf = 0;
    p.shrinkT = 0; p.air = true; p.vy = 0; p.launch = 0; p.fastFall = false; p.jumpBuf = 0;
    run.homingCount++;
    G.sfx('homing', { pan: G.pan(e.x), pitch: 1 + run.homingChain * 0.08 });
    G.slowmo('homing', 0.72, run.homing.dur * 1.1);
    G.homingTarget = null;
    bus.emit('homing', { available: false });
    G.tut.notify('homing');
    return true;
  }
  function homingStep(h) {
    const run = G.run, p = G.p, H = run.homing, e = H.e;
    H.t += h;
    if (!e.alive) { run.homing = null; launch(p, TUNE.homingBounce * 0.7, JUMP.gravity, 0); return; }
    updatePos(e, run.s);
    const k = Math.min(1, H.t / H.dur);
    const ke = k * k * (3 - 2 * k);
    const ts = e.s - 0.25;
    p.x = H.x0 + (e.x - H.x0) * ke; p.xFrom = p.xTo = p.x; p.laneT = 1;
    p.y = H.y0 + (e.cy - H.y0) * ke + Math.sin(Math.PI * k) * 1.4;
    const ns = H.s0 + (ts - H.s0) * ke;
    run.speed = Math.max(run.speed, (ns - run.s) / Math.max(1e-4, h));
    if (ns > run.s) run.s = ns;
    if (k >= 1) {
      run.homing = null;
      destroyBot(e, 'homing');
      run.homingChain++;
      if (run.homingChain >= 2) G.popup(`Homing-Kette x${run.homingChain}`, 'great');
      G.burst('homingHit', e.x, e.cy, -(e.s - run.s), { count: 24 });
      G.shake(0.28);
      launch(p, TUNE.homingBounce, JUMP.gravity, 0);
      let lane = Math.max(0, Math.min(2, Math.round(p.x / 2.4 + 1)));
      if (run.homingLaneBuf) { lane = Math.max(0, Math.min(2, lane + run.homingLaneBuf)); run.homingLaneBuf = 0; } // gepufferte Spur-Eingabe
      p.prevLane = p.lane; p.lane = lane; p.xFrom = p.x; p.xTo = laneX(lane); p.laneT = 0; p.laneDur = 0.12;
      run.invulnT = Math.max(run.invulnT, 0.3);
      G.mood('happy', 0.6);
    }
  }

  // ---------------- Eingabe ----------------
  function handleAction(a, src) {
    if (a === 'pause') { if (G.state === 'paused') resume(); else pause(); return; }
    if (a === 'blur') { pause(); return; }
    if (G.state !== 'run') return;
    const run = G.run, p = G.p;
    if (run.crash) return;
    if (G.boss.qte) { G.boss.qteInput(a); return; }
    if (G.boss.strike || G.sets.loop) return;
    if (run.homing) { if (a === 'left' || a === 'right') run.homingLaneBuf = a === 'left' ? -1 : 1; return; }
    if ((a === 'left' || a === 'right' || a === 'up' || a === 'down' || a === 'attack') && G.sets.canTrick()) { G.sets.trickInput(a); return; }
    switch (a) {
      case 'left': case 'right': {
        if (G.sets.laneLocked()) return;
        const dir = a === 'left' ? -1 : 1;
        if (moveLane(p, dir)) { G.sfx('lane', { pan: G.pan(laneX(p.lane)) }); G.stat('lane'); G.tut.notify(a); }
        else { G.cam.nudge(dir); G.sfx('lane', { pitch: 0.6, volume: 0.35, pan: dir * 0.7 }); }
        break;
      }
      case 'up':
        if (run.dashActive || run.headStart) return;
        if (!p.air) { jump(p); onJump(); G.tut.notify('up'); }
        else { p.jumpBuf = BUFFER_TIME; }
        break;
      case 'down': {
        if (run.dashActive || run.headStart) return;
        const r = down(p);
        if (r === 'fastfall') { G.sfx('shrink', { pitch: 0.8 }); }
        else { G.sfx('shrink', { pitch: r === 'extend' ? 1.15 : 1 }); run.shrinks++; G.stat('shrink'); }
        G.tut.notify('down');
        break;
      }
      case 'dash': startDash(); break;
      case 'attack': if (G.homingTarget) startHoming(); break;
      default: break;
    }
  }
  G.handleAction = handleAction;
  bus.on('input', (ev) => handleAction(ev?.action, ev?.source));
  window.addEventListener('keydown', (e) => {
    const tg = e.target && e.target.tagName;
    if (tg === 'INPUT' || tg === 'TEXTAREA' || tg === 'SELECT' || (e.target && e.target.isContentEditable)) return;
    if (e.code === 'KeyR' && !e.repeat && (G.state === 'gameover' || G.state === 'paused')) startRun({}); // Sofort-Neustart
  });

  function onJump() {
    const run = G.run;
    run.jumps++;
    G.sfx('jump', { pan: G.pan(G.p.x) });
    G.burst('dust', G.p.x, 0.1, 0, { count: 8 });
    G.stat('jump');
  }

  // ---------------- Simulation ----------------
  function currentSpeed(dt) {
    const run = G.run;
    // Basistempo weich nachführen (z. B. Tutorial-Ende, Debug-Tempo) – nie sprunghaft
    const target = G.speedAt(run.s);
    if (!(run.baseV > 0)) run.baseV = target;
    run.baseV += Math.max(-10 * dt, Math.min(4 * dt, target - run.baseV));
    const base = run.baseV;
    const dashT = run.dashActive || run.headStart ? SPEED.dashMult : 1;
    run.dashMul += (dashT - run.dashMul) * Math.min(1, dt * (dashT > run.dashMul ? 7 : 3));
    run.padMul = run.padT > 0 ? 1 + (TUNE.speedpadMult - 1) * Math.sqrt(run.padT / TUNE.speedpadTime) : 1;
    const r = Math.min(1, run.rampT / TUNE.startRamp);
    const ramp = r * r * (3 - 2 * r);
    return base * run.dashMul * run.padMul * Math.max(0.05, ramp);
  }

  function simStep(h) {
    const run = G.run, p = G.p;
    const prevX = p.x, prevS = run.s;
    if (run.crash) {
      run.crash.t += h;
      run.crash.v *= Math.exp(-h * 5);
      run.s += run.crash.v * h;
      run.speed = Math.abs(run.crash.v);
      stepPlayer(p, h, 0, false);
      if (run.crash.t > 1.15) offerRevive();
      return;
    }
    if (G.sets.loop) { G.sets.loopStep(h); entitiesStep(h, prevX, prevS); return; }
    if (G.boss.strike) return;
    if (run.homing) {
      homingStep(h);
    } else {
      run.speed = currentSpeed(h);
      const gh = G.sets.groundHeight(p.x, run.s);
      const over = p.shrinkT > 0 && p.shrinkT < 0.15 && overheadAt(G.ents.list, G.ents.list.length, p.x, run.s, run.speed * 0.12 + 0.6);
      const ev = stepPlayer(p, h, gh, over);
      run.s += run.speed * h;
      if (ev) playerEvents(ev);
    }
    G.bs = run.s;
    G.sets.check(prevS);
    entitiesStep(h, prevX, prevS);
    run.score += (run.s - prevS) * SCORE.perMeter * run.mult;
  }

  function playerEvents(ev) {
    const run = G.run, p = G.p;
    if (ev & EV_LAND) {
      const impact = Math.min(1, p.airTime / 0.9);
      G.sfx('land', { volume: 0.3 + impact * 0.5, pan: G.pan(p.x) });
      G.burst('landing', p.x, 0.05, 0, { count: 6 + Math.round(impact * 14) });
      G.cam.land(1 + impact * 2.5);
      if (impact > 0.7) G.shake(0.1);
      G.sets.onLand();
      if (run.homingChain > 0) { G.stat('homingChain', 1, run.homingChain); run.homingChain = 0; }
    }
    if (ev & EV_JUMP) onJump();
    if (ev & EV_SHRINK) { G.sfx('shrink'); run.shrinks++; G.stat('shrink'); }
  }

  function entitiesStep(h, prevX, prevS) {
    const run = G.run, p = G.p, list = G.ents.list;
    const dashing = run.dashActive || run.headStart;
    const magnet = run.magnetT > 0 || dashing;
    const bs = G.bs;
    const pick2 = TUNE.shardPickR * TUNE.shardPickR, pu2 = TUNE.puPickR * TUNE.puPickR;
    const safe = run.invulnT > 0 || G.dbg.godMode || !!run.homing || !!G.sets.loop;
    for (let i = list.length - 1; i >= 0; i--) {
      const e = list[i];
      if (!e.alive) { G.ents.removeAt(i); continue; }
      e.ps = e.s; e.px = e.x;
      if (e.move) updatePos(e, run.s);
      const ds = e.s - run.s;
      if (ds + e.hd < -DESPAWN_BEHIND) { G.ents.removeAt(i); continue; }
      const cat = e.cat;
      if (cat === 'shard' || cat === 'prism' || cat === 'pu') {
        if (e.scatter) {
          e.life -= h;
          if (e.pending) {
            e.data.t += h;
            e.s += e.vs * h; e.x += e.vx * h; e.vy -= 26 * h; e.y += e.vy * h;
            if (e.data.t >= e.data.tLand || (e.vy < 0 && e.y <= 0.75)) { e.pending = false; e.y = Math.max(0.75, e.y); }
            continue;
          }
          e.blink = e.life < 0.5 && ((e.life * 12) | 0) % 2 === 0;
          if (e.life <= 0) { e.alive = false; continue; }
        }
        const dx = e.x - p.x, dy = e.y + e.yOff - p.y, dz = e.s - bs;
        if (magnet && cat !== 'pu' && !e.attracted && dz > -2 && dz < TUNE.magnetAhead && Math.abs(dx) < TUNE.magnetWidth && Math.abs(dy) < 4) {
          e.attracted = true; e.move = 0;
        }
        if (e.attracted) {
          const d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-6;
          const stepL = Math.min(d, (TUNE.magnetPull + run.speed) * h);
          e.x -= dx / d * stepL; e.y -= dy / d * stepL; e.s -= dz / d * stepL;
        }
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < (cat === 'pu' ? pu2 : pick2)) { collect(e); continue; }
        if (!e.passed && dz < -1.6) {
          e.passed = true;
          if (cat === 'shard' && !e.scatter && run.combo > 0) run.combo = 0;
        }
        continue;
      }
      if (cat !== 'hazard' && cat !== 'bot') continue;
      if (e.pending) continue;
      if (Math.abs(ds) > e.hd + 2.5) {
        if (!e.passed && ds < 0) { e.passed = true; nearMissCheck(e); }
        continue;
      }
      if (dashing) {
        if (sphereBox(p.x, p.y, bs, 1.25, e)) smash(e, false);
        continue;
      }
      const c = contact(e, p, bs, prevX, prevS);
      if (!c) continue;
      if (c === C_STOMP) { destroyBot(e, 'stomp'); continue; }
      if (c === C_ROLL) { destroyBot(e, 'roll'); continue; }
      if (c === C_BOUNCE) { if (!run.homing && !G.sets.loop) wallBounce(e); continue; }
      if (safe) continue;
      takeHit(e);
      if (run.crash) return;
    }
  }

  function nearMissCheck(e) {
    const run = G.run, p = G.p;
    if (run.nearMissCd > 0 || run.crash || run.dashActive || run.headStart || G.tut.active) return;
    const now = p.time;
    let near = false;
    const inLane = Math.abs(p.x - e.x) < e.hx + p.r * 0.5;
    if (!inLane) {
      if (now - p.lastLaneT < 0.3 && Math.abs(laneX(p.prevLane) - e.x) < e.hx) near = true;
    } else if (e.cat !== 'bot') {
      if (now - p.lastJumpT < 0.32 && e.y1 < 1.4) near = true;
      if (now - p.lastShrinkT < 0.3 && e.y0 > 0.5) near = true;
    }
    if (!near) return;
    run.nearMissCd = 0.6;
    run.nearMisses++;
    const pts = Math.round(SCORE.nearMiss * run.mult);
    run.score += pts;
    G.popup(`Knapp! +${pts}`, 'good');
    G.sfx('nearMiss', { pan: G.pan(e.x) });
    G.stat('nearMiss');
  }

  // ---------------- Zonen ----------------
  function zoneCheck() {
    const run = G.run;
    if (run.s > run.nextZoneAt - 380 && run.prewarmedFor !== run.nextZoneAt) {
      run.prewarmedFor = run.nextZoneAt;
      prewarmZone(ZONES[(run.zoneIdx + 1) % ZONES.length].id);
    }
    if (run.s < run.nextZoneAt) return;
    run.nextZoneAt += ZONE_LENGTH;
    run.zoneIdx = (run.zoneIdx + 1) % ZONES.length;
    applyZone(false);
  }
  function applyZone(instant) {
    const run = G.run, z = ZONES[run.zoneIdx];
    try { world.setZone?.(z.id, { instant }); } catch (e) { console.warn('[game] setZone', e); }
    bus.emit('zone', { id: z.id, name: z.name, subtitle: z.subtitle, index: run.zoneIdx });
    if (!G.boss.active) audio.music?.(z.music);
    G.sfx('zoneChange');
    G.stat('zone', 1, z.id);
    if (instant) prewarmZone(z.id);
  }
  function prewarmZone(zone) {
    try {
      G.ents.prewarm([
        ['obstacle_low', 3], ['obstacle_arch', 3], ['obstacle_spikes', 3], ['obstacle_wall', 2, 4], ['obstacle_wall', 3, 8], ['obstacle_wall', 3, 12],
        ['obstacle_mover', 1], ['bot_crawler', 2], ['bot_flyer', 2], ['bot_spiked', 1], ['bot_roller', 1], ['spring', 1], ['ramp', 1], ['speedpad', 1],
      ], zone);
    } catch (e) { console.warn('[game] prewarm', e); }
  }

  // ---------------- Haupt-Update ----------------
  function updateTimeScale(dtReal) {
    let target = 1;
    for (const [k, r] of slow) {
      if (r.t !== Infinity) { r.t -= dtReal; if (r.t <= 0) { slow.delete(k); continue; } }
      if (r.scale < target) target = r.scale;
    }
    target *= G.dbg.timeScale;
    const rate = target < G.timeScale ? 30 : 7;
    G.timeScale += (target - G.timeScale) * Math.min(1, dtReal * rate);
    if (Math.abs(G.timeScale - target) < 0.002) G.timeScale = target;
    try { pipeline.setSlowMo?.(1 - Math.min(1, G.timeScale)); } catch {}
  }

  function timers(dt) {
    const run = G.run;
    run.time += dt;
    run.rampT += dt;
    if (run.invulnT > 0) run.invulnT -= dt;
    if (run.shieldT > 0) { run.shieldT -= dt; if (run.shieldT <= 0) G.sfx('shieldBreak', { volume: 0.3, pitch: 1.4 }); }
    if (run.magnetT > 0) run.magnetT -= dt;
    if (run.x2T > 0) { run.x2T -= dt; if (run.x2T <= 0) computeMult(); }
    if (run.padT > 0) run.padT -= dt;
    if (run.botChainT > 0) { run.botChainT -= dt; if (run.botChainT <= 0) run.botChain = 0; }
    if (run.nearMissCd > 0) run.nearMissCd -= dt;
    if (run.hurt > 0) run.hurt = Math.max(0, run.hurt - dt * 1.2);
    if (run.moodT > 0) { run.moodT -= dt; if (run.moodT <= 0) run.mood = 'normal'; }
    if (run.dashActive) {
      run.dashT -= dt;
      run.dash = Math.max(0, run.dashT / run.dashDur);
      if (run.dashT <= 0) endDash(false);
    } else if (run.headStart && run.s >= run.headStartEnd) endDash(false);
    computeMult();
    G.sets.updateTricks(dt);
  }

  function runUpdate(dt, dtReal) {
    const run = G.run;
    G.time += dt;
    if (G.dbg.autopilot) G.ap.update(dt, dtReal);
    G.tut.update(dt, dtReal);
    G.boss.update(dt, dtReal);
    G.boss.realtimeStep(dtReal);
    if (G.state !== 'run') return;
    if (!run.crash) timers(dt);
    const s0 = run.s;
    let rem = dt, guard = 0;
    while (rem > 1e-6 && guard++ < 12) {
      const h = Math.min(TUNE.substep, rem);
      simStep(h);
      rem -= h;
      if (G.state !== 'run') break;
    }
    run.scroll = run.s - s0;
    G.spawner.update();
    zoneCheck();
    // Distanz-Statistik (alle 10 m)
    run.distAcc += Math.max(0, run.scroll);
    while (run.distAcc >= 10) { run.distAcc -= 10; G.stat('distance', 10); }
    // Homing-Verfügbarkeit
    const t = canHoming() ? findHomingTarget() : null;
    if (!!t !== !!G.homingTarget) bus.emit('homing', { available: !!t });
    G.homingTarget = t;
    // Musik-Intensität
    try { audio.setIntensity?.(Math.min(1, (run.speed - 20) / 40 + (run.dashActive ? 0.3 : 0) + (G.boss.active ? 0.3 : 0))); } catch {}
  }

  function countdownUpdate(dtReal) {
    const cd = G.countdown;
    if (!cd) return;
    cd.t += dtReal;
    if (cd.t >= cd.step) {
      cd.t -= cd.step;
      cd.n--;
      bus.emit('countdown', { n: Math.max(0, cd.n) });
      if (cd.n > 0) G.sfx('countdown', { pitch: 1 + (3 - cd.n) * 0.06 });
      else { G.sfx('go'); goRun(); }
    }
  }

  // ---------------- Darstellung ----------------
  function emitHud() {
    const run = G.run;
    hud.score = Math.floor(run.score); hud.shards = run.shards; hud.distance = Math.floor(run.s);
    hud.dash = run.dashActive ? run.dash : (run.headStart ? Math.max(0, 1 - run.s / Math.max(1, run.headStartEnd)) : run.dash);
    hud.dashActive = run.dashActive || run.headStart;
    hud.dashReady = run.dash >= 1 && !run.dashActive && !G.boss.active;
    hud.dashLocked = G.boss.active;
    hud.multiplier = Math.round(run.mult * 100) / 100;
    hud.speed = Math.round(run.speed * 10) / 10;
    hud.combo = run.combo;
    hud.powerups.length = 0;
    if (run.magnetT > 0) { puSlot.magnet.remaining = run.magnetT; puSlot.magnet.duration = run.magnetDur; hud.powerups.push(puSlot.magnet); }
    if (run.shieldT > 0) { puSlot.shield.remaining = run.shieldT; puSlot.shield.duration = run.shieldDur; hud.powerups.push(puSlot.shield); }
    if (run.x2T > 0) { puSlot.multiplier.remaining = run.x2T; puSlot.multiplier.duration = run.x2Dur; hud.powerups.push(puSlot.multiplier); }
    bus.emit('hud', hud);
  }

  function visuals(dt, dtReal) {
    const run = G.run, p = G.p, stt = G.state;
    const inRun = stt === 'run' || stt === 'countdown' || stt === 'paused' || stt === 'reviveOffer' || stt === 'gameover';
    const vdt = stt === 'paused' ? 0 : dt;
    // Kugel-Position
    if (stt === 'menu') G.ballPos.set(0, R, 0);
    else if (!G.ballOverride) G.ballPos.set(p.x, p.y, 0);
    ball.object3d.position.copy(G.ballPos);
    const yawT = stt === 'menu' ? MENU_YAW : 0;
    ballYaw += (yawT - ballYaw) * Math.min(1, dtReal * (stt === 'countdown' ? 5 : 3));
    if (Math.abs(ballYaw - yawT) < 0.001) ballYaw = yawT;
    ball.object3d.rotation.y = ballYaw;

    st.speed = inRun && stt !== 'gameover' && stt !== 'reviveOffer' ? run.speed : 0;
    st.scroll = stt === 'run' ? run.scroll : 0;
    st.airborne = inRun && p.air;
    st.shrink = inRun ? p.shrinkAmt : 0;
    st.dash = run.dashActive || run.headStart;
    st.shield = run.shieldT > 0;
    st.magnet = run.magnetT > 0 || st.dash;
    st.multiplier = run.x2T > 0 || run.scoreBoost;
    st.invuln = run.invulnT > 0 && !st.dash && stt === 'run';
    st.hurt = run.hurt;
    st.trick = G.sets.trk.cur;
    st.lean = inRun ? p.lean : 0;
    st.homing = !!run.homing;
    st.menu = stt === 'menu';
    let mood = run.mood || 'normal';
    if (stt === 'gameover' || run.crash || stt === 'reviveOffer') mood = 'dizzy';
    else if (run.hurt > 0.35) mood = 'hurt';
    else if (run.moodT <= 0 && (G.boss.active || run.homing || G.tut.phase === 'prompt')) mood = 'focused';
    st.mood = mood;
    try { ball.update(vdt, st); } catch (e) { console.warn('[game] ball.update', e); }

    // Welt
    wctx.s = run.s; wctx.speed = stt === 'run' ? run.speed : 0; wctx.scroll = stt === 'run' ? run.scroll : 0;
    wctx.time = G.realTime; wctx.playerX = p.x; wctx.dash = run.dashActive || run.headStart; wctx.menu = stt === 'menu';
    if (stt === 'menu') { wctx.s = 0; wctx.playerX = 0; }
    try { world.update?.(vdt, wctx); } catch (e) { console.warn('[game] world.update', e); }
    try { fx.update?.(vdt, wctx.scroll); } catch {}

    // Objekte
    G.ents.updateViews(vdt, G.time, run.s);
    G.boss.updateView(vdt, G.time);
    if (reticle) {
      const t = G.homingTarget;
      reticle.object3d.visible = !!t && stt === 'run';
      if (t) {
        reticle.object3d.position.set(t.x, t.cy, -(t.s - run.s) + 0.4);
        rctx.s = run.s; rctx.speed = run.speed; rctx.dist = t.s - run.s; rctx.playerX = p.x;
        try { reticle.update?.(vdt, G.time, rctx); } catch {}
      }
    }
    // Kamera + Bildeffekte
    G.cam.update(vdt, dtReal);
    try {
      const sp = Math.min(1, Math.max(0, (run.dashMul - 1) / 0.7) + (run.padT > 0 ? 0.35 * run.padT / TUNE.speedpadTime : 0));
      pipeline.setSpeedEffect?.(stt === 'run' ? sp : 0);
      if (stt === 'run' && run.shards === 0 && !G.tut.active && run.time > 3) pipeline.setVignette?.('#ff1e3c', 0.22 + 0.08 * Math.sin(G.realTime * 4));
      else pipeline.setVignette?.('#ff1e3c', 0);
    } catch {}
  }

  let lastWall = 0;
  function update(dtIn) {
    const dtReal = Math.min(Math.max(0, dtIn || 0), 0.05);
    // Wanduhr-Zeit für UI-Timer (Countdown, Revive-Timeout): läuft auch bei sehr langsamen Frames zügig weiter
    const now = performance.now();
    const wallDt = lastWall ? Math.min(1.0, Math.max(dtReal, (now - lastWall) / 1000)) : dtReal;
    lastWall = now;
    G.realTime += dtReal;
    updateTimeScale(dtReal);
    const dt = dtReal * G.timeScale;
    switch (G.state) {
      case 'countdown': countdownUpdate(wallDt); break;
      case 'run': runUpdate(dt, dtReal); break;
      case 'reviveOffer':
        G.run.reviveT -= wallDt;
        if (G.run.reviveT <= 0) declineRevive();
        break;
      default: break;
    }
    if (G.state === 'run' || G.state === 'countdown') emitHud();
    visuals(G.state === 'run' ? dt : dtReal, dtReal);
  }

  // ---------------- Debug ----------------
  const debug = {
    get autopilot() { return G.dbg.autopilot; }, set autopilot(v) { G.dbg.autopilot = !!v; },
    get godMode() { return G.dbg.godMode; }, set godMode(v) { G.dbg.godMode = !!v; },
    get timeScale() { return G.dbg.timeScale; }, set timeScale(v) { G.dbg.timeScale = Math.max(0.05, +v || 1); },
    setZone(id) {
      const i = ZONES.findIndex((z) => z.id === id);
      if (i < 0) return false;
      G.run.zoneIdx = i;
      applyZone(true);
      return true;
    },
    spawnBoss() {
      const run = G.run;
      if (G.state !== 'run' && G.state !== 'countdown') return false;
      if (G.boss.active) return false;
      for (const e of G.ents.list) if (e.s > run.s + 40) e.alive = false;
      run.nextBossAt = run.s + 120;
      G.spawner.stopAt = run.nextBossAt - 10;
      G.spawner.nextS = Infinity;
      if (G.tut.active) G.tut.stop();
      G.boss.begin();
      return true;
    },
    setSpeed(v) { G.dbg.speed = v == null ? null : Math.max(1, +v); },
    teleport(s) {
      const run = G.run;
      s = Math.max(0, +s || 0);
      for (const e of G.ents.list) e.alive = false;
      run.s = s; G.bs = s;
      run.zoneIdx = Math.floor(s / ZONE_LENGTH) % ZONES.length;
      run.nextZoneAt = (Math.floor(s / ZONE_LENGTH) + 1) * ZONE_LENGTH;
      run.nextBossAt = s < FIRST_BOSS_AT ? FIRST_BOSS_AT : Math.max(s + 600, FIRST_BOSS_AT + Math.ceil((s - FIRST_BOSS_AT) / 3000) * 3000);
      G.spawner.reset(s + 50);
      G.spawner.stopAt = run.nextBossAt - 10;
      applyZone(true);
      return true;
    },
    giveDash() { G.run.dash = 1; addDash(0.0001); },
    givePowerup(id) { const e = { x: G.p.x, y: 1, s: G.run.s }; collectPowerup(id, e, 0); },
    kill() { if (G.state === 'run') { G.run.shards = 0; G.run.shieldT = 0; G.run.invulnT = 0; takeHit({ alive: false, cat: 'hazard', s: G.run.s, x: G.p.x, hd: 0.5, y0: 0, y1: 1 }); } },
    spawnPattern(id, ahead = 40) { return G.spawner.forcePattern(id, G.run.s + ahead); },
    spawn(kind, lane = 1, ahead = 40, o) { return G.ents.spawn(kind, lane, G.run.s + ahead, o); },
    get state() { return G; },
    info() {
      const run = G.run;
      return {
        state: G.state, s: Math.round(run.s), speed: +run.speed.toFixed(1), score: Math.floor(run.score), shards: run.shards,
        prisms: run.prisms, enemies: run.enemies, hits: run.hits, revives: run.revives, combo: run.combo, maxCombo: run.maxCombo,
        dash: +run.dash.toFixed(2), dashActive: run.dashActive, boss: G.boss.phase, bossHp: G.boss.hp, bosses: run.bosses,
        zone: ZONES[run.zoneIdx].id, tutorial: G.tut.active ? G.tut.idx : -1, ents: G.ents.stats(), lane: G.p.lane,
        tricks: run.trickCount, loops: run.loops, nearMisses: run.nearMisses, mult: run.mult, timeScale: +G.timeScale.toFixed(2),
        patterns: G.spawner.count, lastPattern: G.spawner.lastPattern, apDecisions: G.ap.decisions,
      };
    },
  };

  // ---------------- Öffentliche API ----------------
  const game = {
    state: 'menu',
    startRun, pause, resume, revive, declineRevive, quitToMenu,
    setSkin(id) { try { ball.setSkin(id); } catch {} },
    setMenuView(v) { G.cam.setMenuView(v); },
    update,
    debug,
    get ball() { return ball; },
    get run() { return G.run; },
    /** Kompakter Zustand für automatische Prüfskripte (window.__GAME_DEBUG__). */
    getDebugState() {
      const run = G.run, p = G.p;
      return {
        running: G.state === 'run', state: G.state,
        x: G.state === 'menu' ? 0 : G.ballPos.x, y: G.ballPos.y, z: run.s,
        lane: p.lane, speed: Math.round(run.speed * 100) / 100, score: Math.floor(run.score), shards: run.shards,
        tutorial: G.tut.active, boss: G.boss.phase,
      };
    },
  };

  // Startzustand: Menü auf dem Sonnenriff
  try { world.reset?.(0, ZONES[0].id); } catch {}
  prewarmZone(ZONES[0].id);
  try {
    G.ents.prewarm([['shard', 90], ['prism', 1], ['pu_magnet', 1], ['pu_shield', 1], ['pu_multiplier', 1], ['pu_dash', 1], ['pu_megashard', 1],
      ['boss_mine', 6], ['boss_laser', 2, 0, 'low'], ['boss_laser', 2, 0, 'high'], ['loop', 1]], null);
  } catch {}
  G.cam.setMode('menu', true);
  audio.music?.('menu');
  setTimeout(() => bus.emit('game:state', { state: G.state }), 0);
  return game;
}
