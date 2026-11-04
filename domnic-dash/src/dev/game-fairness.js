// Node-Test: Fairness aller Muster + Kollisions-Grundtests.
// Aufruf:  node src/dev/game-fairness.js [--speeds 22,34,46,54] [--only id]
import { PATTERNS, CRUISE } from '../game/patterns.js';
import { checkPattern, checkVisibility } from '../game/fairness.js';
import { createPlayer, stepPlayer, jump, down, moveLane } from '../game/player.js';
import { makeRec } from '../game/records.js';
import { contact, C_NONE, C_HIT, C_STOMP, C_ROLL, C_BOUNCE } from '../game/collision.js';
import { tierAt, baseSpeedAt } from '../game/tuning.js';

const args = process.argv.slice(2);
const arg = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const only = arg('--only', null);

let failed = 0;
const assert = (cond, msg) => { if (!cond) { failed++; console.log('  ✗', msg); } else console.log('  ✓', msg); };

// ---------- Kollision / Physik ----------
console.log('Kollision & Physik');
{
  const p = createPlayer(1);
  const low = makeRec('obstacle_low', 1, 10);
  assert(contact(low, p, 10, p.x, 9.8) === C_HIT, 'Kugel am Boden trifft Sperre frontal');
  p.y = 1.6; p.air = true;
  assert(contact(low, p, 10, p.x, 9.8) === C_NONE, 'Kugel in 1.6 m Höhe fliegt über Sperre');
  const arch = makeRec('obstacle_arch', 1, 10);
  const q = createPlayer(1);
  assert(contact(arch, q, 10, q.x, 9.8) === C_HIT, 'normale Kugel trifft Torbogen');
  down(q); for (let i = 0; i < 12; i++) stepPlayer(q, 1 / 120);
  assert(contact(arch, q, 10, q.x, 9.8) === C_NONE, 'geschrumpfte Kugel passt unter Torbogen');
  const wall = makeRec('obstacle_wall', 0, 20, { len: 12 });
  const w = createPlayer(1); moveLane(w, -1); for (let i = 0; i < 8; i++) stepPlayer(w, 1 / 120);
  assert(contact(wall, w, 20, 0, 19.8) === C_BOUNCE, 'Spurwechsel gegen Wandseite = Abprallen');
  const cr = makeRec('bot_crawler', 1, 10);
  const j = createPlayer(1); j.air = true; j.y = 1.0; j.vy = -3;
  assert(contact(cr, j, 10, j.x, 9.8) === C_STOMP, 'Landung auf Krabbel-Bot = zerstören');
  const r = createPlayer(1); down(r); for (let i = 0; i < 12; i++) stepPlayer(r, 1 / 120);
  assert(contact(cr, r, 10, r.x, 9.8) === C_ROLL, 'Schrumpf-Roll gegen Boden-Bot = zerstören');
  const sp = makeRec('bot_spiked', 1, 10);
  assert(contact(sp, j, 10, j.x, 9.8) !== C_STOMP, 'Stachel-Bot ist nicht angreifbar');
  const fl = makeRec('bot_flyer', 1, 10);
  assert(contact(fl, r, 10, r.x, 9.8) === C_NONE, 'geschrumpft unter Schwebe-Bot durch');
  // Sprungpuffer
  const b = createPlayer(1); jump(b); let landed = 0, rejumped = false;
  for (let i = 0; i < 200; i++) { if (b.air && b.vy < 0 && b.y < 0.75 && !landed) { jump(b); landed = 1; } const ev = stepPlayer(b, 1 / 120); if (ev & 2) rejumped = true; }
  assert(rejumped, 'Sprung-Eingabe kurz vor Landung wird gepuffert');
}

// ---------- Prüfer erkennt unfaire Muster ----------
console.log('\nNegativ-Tests (Prüfer muss diese als unfair erkennen)');
{
  const P = (items) => ({ id: 'neg', min: 0, max: 9, items });
  const neg = {
    'Wände auf allen Spuren': P([0, 1, 2].map((l) => ({ k: 'wall', l, t: 0.6, len: 8 }))),
    'Sprung+Schrumpfen in 0.15 s': P([0, 1, 2].flatMap((l) => [{ k: 'low', l, t: 0.7 }, { k: 'arch', l, t: 0.85 }])),
    'Sperre+Bogen gleichzeitig': P([0, 1, 2].flatMap((l) => [{ k: 'low', l, t: 0.7 }, { k: 'arch', l, t: 0.7 }])),
    'Wandwechsel ohne Lücke': P([{ k: 'wallT', l: 0, t: 0.4, t1: 1.2 }, { k: 'wallT', l: 1, t: 0.4, t1: 1.2 }, { k: 'wallT', l: 1, t: 1.25, t1: 2 }, { k: 'wallT', l: 2, t: 1.25, t1: 2 }]),
  };
  for (const [name, pat] of Object.entries(neg)) assert(!checkPattern(pat, 30).ok, `unfair erkannt: ${name}`);
}

// ---------- Muster-Fairness ----------
const speeds = (arg('--speeds', '22,30,40,54')).split(',').map(Number);
console.log(`\nMuster-Fairness (${PATTERNS.length + CRUISE.length} Muster, Tempi ${speeds.join('/')})`);
const all = [...PATTERNS, ...CRUISE].filter((p) => !only || p.id === only);
const t0 = Date.now();
for (const pat of all) {
  const probs = [];
  for (const v of speeds) {
    // nur Tempi prüfen, die in den Stufen des Musters vorkommen können (+ Tutorial-/Starttempo)
    const vMin = baseSpeedAt([0, 350, 1100, 2400, 4500][pat.min] || 0) - 0.5;
    const vMax = pat.max >= 4 ? 99 : baseSpeedAt([350, 1100, 2400, 4500, 1e9][pat.max]) + 0.5;
    if (v < vMin - 3 || v > vMax + 3) continue;
    for (const mirror of [false, true]) {
      const r = checkPattern(pat, v, mirror);
      if (!r.ok) probs.push(`v=${v}${mirror ? ' gespiegelt' : ''}: unlösbar ab Spur ${r.fails[0].lane} bei t=${r.fails[0].t}s`);
    }
    const vis = checkVisibility(pat, v);
    for (const s of vis) probs.push(`v=${v}: Sicht: ${s}`);
  }
  if (probs.length) { failed++; console.log(`  ✗ ${pat.id}`); for (const s of probs) console.log('      ' + s); }
  else console.log(`  ✓ ${pat.id}`);
}
console.log(`\n${failed ? failed + ' FEHLER' : 'Alles fair.'}  (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
console.log('Tempo-Kurve:', [0, 500, 1000, 2200, 3000, 5000, 8000, 12000].map((s) => `${s}m=${baseSpeedAt(s).toFixed(1)} (T${tierAt(s)})`).join('  '));
process.exit(failed ? 1 : 0);
