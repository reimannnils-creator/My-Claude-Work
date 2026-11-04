// Fairness-Prüfer: Breitensuche über Spielerzustände (gleiche Physik + Kollision wie im Spiel).
// Ein Muster ist fair, wenn von JEDER Startspur aus ein Weg ohne Treffer existiert – ohne Homing, ohne
// Stampfen-Rückstoß, ohne Schnellfall, mit Entscheidungen höchstens alle `decide` Frames (menschlich).
import { createPlayer, copyPlayer, stepPlayer, moveLane, jump, down } from './player.js';
import { contact, C_HIT, C_BOUNCE } from './collision.js';
import { makeRec, updatePos } from './records.js';
import { buildPattern } from './layout.js';

const ACTS = [0, 1, 2, 3, 4]; // nichts, links, rechts, springen, runter

function keyOf(p) {
  // grob quantisiert (schnell); feinere Unterschiede ändern die Lösbarkeit praktisch nicht
  return p.lane * 1e9 + Math.round((p.x + 3) * 4) * 1e7 + (p.air ? 1e6 : 0) + Math.round(p.y * 6) * 1e4
    + (Math.round(p.vy * 0.5) + 60) * 1e2 + Math.round(p.shrinkT * 12) + Math.round(p.shrinkAmt * 2) * 0.1;
}

export function layoutForCheck(pat, speed, mirror) {
  const ents = [];
  const end = buildPattern(pat, 0, speed, mirror, (kind, lane, s, o) => {
    const r = makeRec(kind, lane, s, o);
    if (r.cat === 'hazard' || r.cat === 'bot') ents.push(r);
    return r;
  }, { forCheck: true, rng: () => 0.5 });
  return { ents, end };
}

/** Prüft ein Muster. Rückgabe { ok, fails:[{lane, t}] } */
export function checkPattern(pat, speed, mirror = false, o = {}) {
  const dt = o.dt || 1 / 60, decide = o.decide || 3, lead = o.lead ?? 0.35, react = o.react ?? 0.15;
  const { ents, end } = layoutForCheck(pat, speed, mirror);
  const tEnd = end / speed + 0.25;
  const fails = [];
  for (let start = 0; start < 3; start++) {
    let frontier = [createPlayer(start)];
    let t = -lead, step = 0, ok = true;
    while (t < tEnd) {
      const s0 = t * speed, s1 = (t + dt) * speed;
      for (const e of ents) { updatePos(e, s0); e.ps = e.s; e.px = e.x; updatePos(e, s1); }
      const next = new Map();
      const canDecide = step % decide === 0 && t > -lead + react;
      for (const p of frontier) {
        for (const a of (canDecide ? ACTS : [0])) {
          const q = copyPlayer({}, p);
          if (a === 1 && !moveLane(q, -1)) continue;
          if (a === 2 && !moveLane(q, 1)) continue;
          if (a === 3 && (q.air || !jump(q))) continue;
          if (a === 4) { if (q.air) continue; down(q); }
          const px = q.x;
          stepPlayer(q, dt, 0, false);
          let dead = false;
          for (const e of ents) {
            const c = contact(e, q, s1, px, s0);
            if (c === C_HIT || c === C_BOUNCE) { dead = true; break; }
          }
          if (!dead) { const k = keyOf(q); if (!next.has(k)) next.set(k, q); }
        }
      }
      frontier = [...next.values()];
      if (!frontier.length) { ok = false; fails.push({ lane: start, t: +t.toFixed(2) }); break; }
      t += dt; step++;
    }
    if (!ok && !o.all) break;
  }
  return { ok: fails.length === 0, fails };
}

/** Sichtbarkeits-Regel: hinter hohen Hindernissen (Bogen/Wand/Mover) in derselben Spur kein weiteres
 *  Hindernis innerhalb von 0.35 s, das eine ANDERE Reaktion verlangt. */
export function checkVisibility(pat, speed, mirror = false) {
  const { ents } = layoutForCheck(pat, speed, mirror);
  const issues = [];
  for (const a of ents) {
    if (!a.info.tall) continue;
    const far = a.s + a.hd;
    for (const b of ents) {
      if (b === a || b.lane !== a.lane || b.kind === a.kind) continue;
      if (b.kind === 'obstacle_wall' && a.kind === 'obstacle_wall') continue;
      const near = b.s - b.hd;
      if (near > far - 0.01 && near < far + 0.35 * speed) issues.push(`${a.kind}@${a.s.toFixed(1)} verdeckt ${b.kind}@${b.s.toFixed(1)} (Spur ${a.lane})`);
    }
  }
  return issues;
}
