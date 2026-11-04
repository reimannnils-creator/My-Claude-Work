// Autopilot (für automatische Tests): vorausschauender Planer.
// Simuliert für jede Ziel-Spur × (nichts | Sprung | Schrumpfen zu verschiedenen Zeitpunkten) ~1 s voraus
// mit derselben Physik/Kollision wie das Spiel und wählt den Plan mit längstem Überleben + meisten Splittern.
import { createPlayer, copyPlayer, stepPlayer, moveLane, jump, down } from './player.js';
import { contact, C_HIT, C_BOUNCE } from './collision.js';
import { updatePos } from './records.js';
import { TUNE } from './tuning.js';

const TAUS = [0, 0.05, 0.1, 0.15, 0.2, 0.26, 0.32, 0.4, 0.5, 0.62];
const H = 1.05, DT = 1 / 60;

export function createAutopilot(G) {
  const sim = createPlayer();
  const haz = [], shards = [], movers = [];
  const saved = [];
  let stamp = 1;
  const ap = { planT: 0, lastTarget: 1, trickT: 0, qteT: 0, decisions: 0, lastPlan: null };

  function gather(run, horizon) {
    haz.length = 0; shards.length = 0; movers.length = 0;
    const list = G.ents.list;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e.alive) continue;
      const ds = e.s - run.s;
      if (e.cat === 'hazard' || e.cat === 'bot') {
        if (ds < -3 || ds > horizon + 10 + (e.move === 2 ? horizon * 0.5 : 0)) continue;
        haz.push(e);
        if (e.move) movers.push(e);
      } else if (e.cat === 'shard' || e.cat === 'prism' || e.cat === 'pu') {
        if (ds < -1 || ds > horizon + 2) continue;
        shards.push(e);
      }
    }
  }

  function rollout(run, speed, target, act, tau) {
    copyPlayer(sim, G.p);
    let s = run.s;
    while (sim.lane < target) if (!moveLane(sim, 1)) break;
    while (sim.lane > target) if (!moveLane(sim, -1)) break;
    let done = act === 0, tDead = Infinity, got = 0;
    const id = ++stamp;
    const N = Math.ceil(H / DT);
    for (let k = 0; k < N; k++) {
      const t = k * DT;
      if (!done && t >= tau) {
        done = true;
        if (act === 1) { if (!jump(sim)) return { tDead: -1, got: 0 }; }
        else if (act === 2) { if (sim.air) return { tDead: -1, got: 0 }; down(sim); }
      }
      const px = sim.x, ps = s;
      stepPlayer(sim, DT, 0, false);
      s += speed * DT;
      for (let i = 0; i < movers.length; i++) { const e = movers[i]; updatePos(e, ps); e.ps = e.s; e.px = e.x; updatePos(e, s); }
      for (let i = 0; i < haz.length; i++) {
        const e = haz[i];
        if (Math.abs(e.s - s) > e.hd + 1.5) continue;
        const c = contact(e, sim, s, px, ps);
        if (c === C_HIT || c === C_BOUNCE) { tDead = t; break; }
      }
      if (tDead !== Infinity) break;
      for (let i = 0; i < shards.length; i++) {
        const e = shards[i];
        if (e._ap === id) continue;
        const dx = e.x - sim.x, dy = e.y - sim.y, dz = e.s - s;
        if (dx * dx + dy * dy + dz * dz < TUNE.shardPickR * TUNE.shardPickR) { e._ap = id; got += e.cat === 'shard' ? 1 : 4; }
      }
    }
    return { tDead, got };
  }

  function plan() {
    const run = G.run, p = G.p;
    const speed = Math.max(5, run.speed);
    gather(run, speed * H);
    // bewegte Objekte sichern (Rollouts verändern ihre Position)
    saved.length = 0;
    for (const e of movers) saved.push(e.s, e.x, e.ps, e.px);
    let best = null, bestScore = -Infinity;
    let springLane = -1;
    for (const e of G.ents.list) if (e.kind === 'spring' && !e.used && e.s > run.s && e.s - run.s < speed * 1.2) { springLane = e.lane; break; }
    const lanes = G.sets.laneLocked() ? [p.lane] : [0, 1, 2];
    for (const target of lanes) {
      for (let act = 0; act < 3; act++) {
        const taus = act === 0 ? [0] : TAUS;
        if (act === 1 && (run.dashActive || run.headStart)) continue;
        for (const tau of taus) {
          const r = rollout(run, speed, target, act, tau);
          if (r.tDead === -1) continue;
          let sc = (r.tDead === Infinity ? 1000 : r.tDead * 600) + r.got * 3;
          sc -= Math.abs(target - p.lane) * 1.2 + (act ? 0.8 + tau * 0.5 : 0);
          if (target === ap.lastTarget) sc += 1.5;
          if (target === 1) sc += 0.3;
          if (springLane === target) sc += 40; // Federn nehmen (Rollout simuliert Abheben nicht)
          if (sc > bestScore) { bestScore = sc; best = { target, act, tau, tDead: r.tDead, got: r.got }; }
        }
      }
    }
    for (let i = 0; i < movers.length; i++) { const e = movers[i]; e.s = saved[i * 4]; e.x = saved[i * 4 + 1]; e.ps = saved[i * 4 + 2]; e.px = saved[i * 4 + 3]; }
    return best;
  }

  ap.update = (dt, dtReal) => {
    const run = G.run, p = G.p, boss = G.boss;
    if (G.state !== 'run' || run.crash) return;
    // QTE
    if (boss.qte) {
      ap.qteT += dtReal;
      if (ap.qteT > 0.22) { ap.qteT = 0; G.handleAction(boss.qte.seq[boss.qte.idx], 'auto'); }
      return;
    }
    ap.qteT = 0;
    if (boss.strike || G.sets.loop || run.homing) return;
    // Tricks in der Luft
    if (G.sets.canTrick()) {
      ap.trickT -= dt;
      const tLand = p.vy > 0 ? (p.vy / p.g) + Math.sqrt(2 * Math.max(0, p.y) / p.g) : Math.sqrt(2 * Math.max(0, p.y - p.r) / p.g);
      if (ap.trickT <= 0 && tLand > TUNE.trickTime + 0.15 && !G.sets.trk.cur) {
        ap.trickT = 0.15;
        G.handleAction(['up', 'down', 'left', 'right', 'attack'][(Math.random() * 5) | 0], 'auto');
      }
      return;
    }
    // Dash, sobald bereit
    if (run.dash >= 1 && !run.dashActive && !boss.active) { G.handleAction('dash', 'auto'); return; }
    // Homing, wenn Ziel da und Landung danach nicht direkt in eine Wand führt
    if (G.homingTarget && !p.air && G.homingTarget.s - run.s > 7) { G.handleAction('attack', 'auto'); return; }
    if (G.homingTarget && p.air && run.homingChain > 0) { G.handleAction('attack', 'auto'); return; }

    ap.planT -= dtReal;
    if (ap.planT > 0) return;
    ap.planT = 1 / 40;
    const b = plan();
    ap.lastPlan = b;
    if (!b) return;
    ap.decisions++;
    if (b.target !== p.lane && p.laneT > 0.6) {
      G.handleAction(b.target < p.lane ? 'left' : 'right', 'auto');
      ap.lastTarget = b.target;
    }
    if (b.act && b.tau === 0) G.handleAction(b.act === 1 ? 'up' : 'down', 'auto');
  };

  return ap;
}
