// Dev-Harness für die UI: nur core/data/meta/ui. Fake-Kontext (Spiel-, Pipeline-, Kunst-, Audio-Attrappen)
// auf einem Verlaufs-Hintergrund mit CSS-Kugel. window.__demo(name) zeigt jeden Bildschirm/Zustand.
import '../ui/style.css';
import { bus } from '../core/events.js';
import { save } from '../core/save.js';
import { createInput } from '../core/input.js';
import { createUI } from '../ui/ui.js';
import { SKIN_BY_ID } from '../data/skins.js';
import { ZONES } from '../data/zones.js';
import { dayKey } from '../meta/util.js';

save.load();
document.getElementById('boot')?.remove();

// ---------------------------------------------------------------- Fake-Szene
const scene = document.createElement('div');
scene.id = 'fake-scene';
scene.innerHTML = '<div class="fs-sky"></div><div class="fs-sun"></div><div class="fs-track"><i></i><i></i></div><div class="fs-ball"><span class="cssball"><i class="cb-band"></i><i class="cb-shine"></i></span></div>';
document.body.prepend(scene);
const st = document.createElement('style');
st.textContent = `
#fake-scene{position:fixed;inset:0;z-index:0;overflow:hidden;background:linear-gradient(180deg,#3aa6ff 0%,#8fd8ff 42%,#ffd9a0 58%,#2a6f8f 59%,#0f3a55 100%)}
#fake-scene .fs-sun{position:absolute;left:62%;top:22%;width:16vmin;height:16vmin;border-radius:50%;background:radial-gradient(circle,#fff8d0,#ffd36e 55%,rgba(255,211,110,0) 70%)}
#fake-scene .fs-track{position:absolute;left:50%;top:58.5%;width:160vmin;height:60vh;transform:translateX(-50%) perspective(40vmin) rotateX(58deg);transform-origin:50% 0;
 background:linear-gradient(90deg,#c9b98f 0,#efe3c2 6%,#efe3c2 94%,#c9b98f 100%)}
#fake-scene .fs-track i{position:absolute;top:0;bottom:0;width:1.2%;background:repeating-linear-gradient(180deg,#fff 0 6%,transparent 6% 12%)}
#fake-scene .fs-track i:first-child{left:33%}#fake-scene .fs-track i:last-child{left:66%}
#fake-scene .fs-ball{position:absolute;left:50%;top:56%;width:22vmin;transform:translate(-50%,-50%);transition:left .6s ease,top .6s ease,width .6s ease;filter:drop-shadow(0 3vmin 2vmin rgba(0,0,0,.35))}
#fake-scene .fs-ball .cssball{width:100%}
#game{z-index:1;background:transparent}
`;
document.head.appendChild(st);
const ballEl = scene.querySelector('.fs-ball');
const ballCss = scene.querySelector('.cssball');
const VIEWS = { main: [50, 55, 22], skins: [33, 44, 30], shop: [22, 50, 22], missions: [22, 50, 22], other: [50, 50, 18] };
function showBall(id) { const s = SKIN_BY_ID[id] || SKIN_BY_ID.domnic; ballCss.style.setProperty('--c1', s.colors[0]); ballCss.style.setProperty('--c2', s.colors[1]); }

// ---------------------------------------------------------------- Attrappen
const audio = {
  unlock() {}, music() {}, setIntensity() {}, setPaused() {}, update() {},
  sfx(name) { audio.log.push(name); if (audio.log.length > 50) audio.log.shift(); },
  setVolumes(m, s) { audio.vol = [m, s]; }, log: [], vol: null,
};
const pipeline = { renderer: null, quality: save.data.settings.quality, stats: { fps: 60, drawCalls: 142 }, setQuality(q) { pipeline.quality = q; }, setFlash() {}, setVignette() {}, setSpeedEffect() {} };
const art = { renderSkinThumbnails: async () => new Map(), createBall: null, createEntity: null, fx: null };
const canvas = document.getElementById('game');
const input = createInput(canvas);

let running = false;
const run = { score: 0, shards: 0, distance: 0, dash: 0, t: 0, combo: 0, powerups: [] };
const game = {
  state: 'menu',
  setState(s) { game.state = s; bus.emit('game:state', { state: s }); },
  startRun({ boosts } = {}) {
    Object.assign(run, { score: 0, shards: 0, distance: 0, dash: 0, t: 0, combo: 0, powerups: [], noShards: false });
    bus.emit('run:start', { skin: save.data.equippedSkin, boosts: boosts || {} });
    game.setState('run'); running = true;
  },
  pause() { if (game.state === 'run' || game.state === 'countdown') { game.setState('paused'); running = false; } },
  resume() { if (game.state === 'paused') { game.setState('run'); running = true; } },
  revive() { game.setState('run'); running = true; },
  declineRevive() { game.setState('gameover'); endRun(false); },
  quitToMenu() { running = false; game.setState('menu'); },
  setSkin(id) { showBall(id); },
  setMenuView(v) { const p = VIEWS[v] || VIEWS.other; ballEl.style.left = p[0] + '%'; ballEl.style.top = p[1] + '%'; ballEl.style.width = p[2] + 'vmin'; game.view = v; },
  update() {}, debug: {},
};
showBall(save.data.equippedSkin);
function endRun(record) {
  running = false;
  bus.emit('run:end', { score: Math.round(run.score) || 48210, distance: Math.round(run.distance) || 2340, shards: run.shards || 412, shardBonus: 103, prisms: 2, enemies: 23, tricks: 9, bosses: 1, maxCombo: 14, duration: 138, newHighScore: !!record, skin: save.data.equippedSkin, multiplier: save.data.missions.rank });
}

const ctx = { THREE: null, pipeline, world: null, art, fx: null, audio, bus, save, input, game };
const uiRoot = document.getElementById('ui');
const ui = createUI(uiRoot, ctx);

// ---------------------------------------------------------------- Schleife
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  input.update(dt);
  if (running && game.state === 'run') {
    run.t += dt; run.distance += 26 * dt; run.score += 26 * dt * save.data.missions.rank;
    if (!run.noShards && Math.random() < 0.12) { run.shards += 1; bus.emit('stat', { type: 'shard' }); }
    run.dash = Math.min(1, run.dash + dt * 0.05);
    for (const p of run.powerups) p.remaining = Math.max(0, p.remaining - dt);
    run.powerups = run.powerups.filter((p) => p.remaining > 0);
    bus.emit('hud', { score: run.score, shards: run.shards, distance: run.distance, dash: run.dash, dashActive: false, dashReady: run.dash >= 1, multiplier: save.data.missions.rank * (run.powerups.some((p) => p.id === 'multiplier') ? 2 : 1), powerups: run.powerups, speed: 30, combo: run.combo });
  }
  ui.update(dt);
}
requestAnimationFrame(frame);

// ---------------------------------------------------------------- Demo-Daten
function seed() {
  const d = save.data;
  d.playerName = 'Domnic-Fan';
  d.shards = 12345; d.prisms = 27;
  d.ownedSkins = ['domnic', 'magma', 'frost', 'volt', 'gridline'];
  d.equippedSkin = 'domnic';
  d.upgrades = { magnet: 3, shield: 1, multiplier: 2, dash: 5, headStart: 0 };
  d.consumables = { headStart: 2, shield: 1, scoreBoost: 0 };
  d.highScore = 48210; d.bestDistance = 3120;
  d.missions.rank = 7;
  d.missions.active = [
    { tid: 'run_shards', target: 330, best: 214, done: false },
    { tid: 'run_chain', target: 3, best: 3, done: true },
    { tid: 'tot_distance', target: 6600, start: 58000, done: false },
  ];
  const y = new Date(); y.setDate(y.getDate() - 1);
  d.daily = { ...d.daily, lastClaim: dayKey(y), streak: 3, lastSpin: null, extraSpins: 0 };
  d.leaderboard = [
    { name: 'Domnic-Fan', score: 48210, distance: 3120, skin: 'magma', date: dayKey() },
    { name: 'Domnic-Fan', score: 31800, distance: 2400, skin: 'domnic', date: dayKey(y) },
    { name: 'Domnic-Fan', score: 9100, distance: 1200, skin: 'domnic', date: dayKey(y) },
  ];
  d.stats = { ...d.stats, runs: 42, distance: 61234, shards: 18342, prisms: 21, enemies: 512, jumps: 2210, shrinks: 940, tricks: 133, dashes: 61, bosses: 3, powerups: 120, revives: 4, homing: 288, loops: 17, playTime: 5400 };
  d.meta = d.meta || {};
  d.meta.life = { ...(d.meta.life || {}), distance: 61234, shards: 18342, tricks: 133, enemies: 512, runs: 42 };
  d.meta.best = { score: 48210, distance: 3120, chain: 4, combo: 22, runShards: 512, noHit: 1400 };
  d.meta.zonesSeen = ['sunreef', 'crystal', 'neon'];
  d.meta.spins = 6;
  d.achievements = { first_run: Date.now() - 9e7, runs_25: Date.now() - 5e7, dist_1k: Date.now() - 4e7, shards_1k: Date.now() - 3e7, run_shards: Date.now() - 2e7, enemies_100: Date.now() - 1e7, tricks_50: Date.now() - 9e6, boss_1: Date.now() - 1e6 };
  d.meta.achClaimed = { first_run: 1, runs_25: 1, dist_1k: 1, shards_1k: 1, run_shards: 1, enemies_100: 1 };
  save.persist(true);
  bus.emit('save:changed', { key: '*' });
}
seed();
ui.meta.achievements.check();
document.querySelector('.toasts')?.replaceChildren();

// ---------------------------------------------------------------- Demos
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function toMenu() { running = false; if (game.state !== 'menu') game.setState('menu'); ui.ui.goMenu('menu'); }
function startFake() {
  toMenu();
  ui.ui.startRun({});
  run.score = 18425; run.shards = 137; run.distance = 1284; run.dash = 0.62; run.combo = 0;
  run.powerups = [{ id: 'magnet', remaining: 7.2, duration: 15.2 }, { id: 'multiplier', remaining: 1.6, duration: 14.8 }, { id: 'shield', remaining: 11, duration: 15 }];
}
const demos = {
  async menu() { toMenu(); },
  async skins() { toMenu(); ui.ui.show('skins', { id: 'nebula' }); },
  async skinsOwned() { toMenu(); ui.ui.show('skins', { id: 'magma' }); },
  async shop() { toMenu(); ui.ui.show('shop', { tab: 'upgrades' }); },
  async shopBoosts() { toMenu(); ui.ui.show('shop', { tab: 'boosts' }); },
  async exchange() { toMenu(); ui.ui.show('shop', { tab: 'exchange' }); },
  async missions() { toMenu(); ui.ui.show('missions'); },
  async daily() { toMenu(); ui.ui.show('daily'); },
  async wheel() {
    toMenu(); ui.ui.show('daily');
    await wait(300);
    document.querySelector('.wheel-actions .btn')?.click();
  },
  async achievements() { toMenu(); ui.ui.show('achievements'); },
  async leaderboard() { toMenu(); ui.ui.show('leaderboard', { tab: 'board' }); },
  async stats() { toMenu(); ui.ui.show('leaderboard', { tab: 'stats' }); },
  async settings() { toMenu(); ui.ui.show('settings'); },
  async help() { toMenu(); ui.ui.show('help'); },
  async boosts() { toMenu(); ui.ui.play(); },
  async confirm() { toMenu(); ui.ui.show('settings'); await wait(100); ui.ui.confirm({ title: 'Wirklich alles zurücksetzen?', text: 'Splitter, Kugeln und Rekorde werden gelöscht.', icon: 'warn', yes: 'Alles löschen', danger: true }); },
  async hud() {
    startFake();
    await wait(200);
    run.combo = 7;
    bus.emit('popup', { text: '+250 Trick!', kind: 'great' });
    setTimeout(() => bus.emit('popup', { text: 'Perfekt!', kind: 'perfect' }), 150);
    setTimeout(() => bus.emit('popup', { text: '+100', kind: 'score' }), 300);
    bus.emit('zone', { id: 'crystal', name: ZONES[1].name, subtitle: ZONES[1].subtitle, index: 1 });
    bus.emit('homing', { available: true });
    bus.emit('mission:complete', { mission: { text: 'Springe 25-mal in einem Lauf', tid: 'x' } });
  },
  async ready() { startFake(); run.dash = 1; await wait(100); bus.emit('homing', { available: false }); },
  async zero() { startFake(); await wait(100); run.shards = 0; run.noShards = true; bus.emit('hit', { shardsLost: 137, shardsLeft: 0 }); },
  async countdown() { startFake(); running = false; game.setState('countdown'); bus.emit('countdown', { n: 3 }); },
  async go() { startFake(); bus.emit('countdown', { n: 0 }); },
  async boss() {
    startFake();
    bus.emit('boss', { phase: 'appear', hp: 3, maxHp: 3, name: 'VEKTOR' });
    bus.emit('boss', { phase: 'vulnerable', hp: 2, maxHp: 3, name: 'VEKTOR' });
    bus.emit('qte', { active: true, sequence: ['left', 'up', 'right', 'down'], index: 1, timeLeft: 1.6, timeTotal: 3 });
  },
  async bossWarn() { startFake(); bus.emit('boss', { phase: 'warning', hp: 3, maxHp: 3, name: 'VEKTOR' }); },
  async tutorial() { startFake(); bus.emit('tutorial', { id: 'jump', text: 'Wische nach oben, um über die Sperre zu springen!', gesture: 'swipe-up', keys: ['↑', 'W', 'Leertaste'] }); },
  async pause() { startFake(); await wait(100); game.pause(); },
  async revive() { startFake(); await wait(100); running = false; game.setState('reviveOffer'); bus.emit('reviveOffer', { cost: 2, currency: 'prisms', timeout: 6, free: false, canAfford: true, count: 1 }); },
  async results() { startFake(); await wait(300); run.score = 48210; game.setState('gameover'); endRun(false); },
  async highscore() {
    startFake(); await wait(300); run.score = 61740; run.distance = 3480;
    // Missionen kurz vor dem Ziel -> Rang-Aufstieg im Ergebnis
    for (let i = 0; i < 400; i++) bus.emit('stat', { type: 'shard' });
    game.setState('gameover'); endRun(true);
  },
};
window.__demo = async (name) => { const f = demos[name]; if (!f) return 'unbekannt: ' + name + ' – ' + Object.keys(demos).join(', '); await f(); return 'ok ' + name; };
window.__dd = { bus, save, ui, game, audio, input, demos };
