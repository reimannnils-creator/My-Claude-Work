// Handgebaute Muster-Bibliothek. Zeiten t in SEKUNDEN ab Musterbeginn (beim aktuellen Tempo umgerechnet),
// damit die Reaktionszeit bei steigendem Tempo gleich bleibt. Spuren 0..2 (werden zufällig gespiegelt).
// Jedes Muster wird offline mit src/game/fairness.js geprüft: von JEDER Startspur aus muss ein Weg existieren
// (ohne Homing/Stampfen, d. h. auch für Anfänger lösbar).
//
// Elemente:
//  low/arch/spikes(l,t)  wall(l,t,lenM)  wallT(l,t0,t1)  mover(t,l,l2)  crawler/spiked/roller(l,t)  flyer(l,t,l2?)
//  line(l,t,n,sp?,y?)  arc(l,t)  duck(l,t)  zig(t,lanes,per)  pu(l,t,id?)  prism(l,t,y,ch)
//  spring(l,t)  ramp(l,t)  pad(l,t)  loop(t)

const low = (l, t) => ({ k: 'low', l, t });
const arch = (l, t) => ({ k: 'arch', l, t });
const spikes = (l, t) => ({ k: 'spikes', l, t });
const wall = (l, t, len) => ({ k: 'wall', l, t, len });
const wallT = (l, t, t1) => ({ k: 'wallT', l, t, t1 });
const mover = (t, l, l2) => ({ k: 'mover', l, t, l2 });
const crawler = (l, t) => ({ k: 'crawler', l, t });
const spiked = (l, t) => ({ k: 'spiked', l, t });
const roller = (l, t) => ({ k: 'roller', l, t });
const flyer = (l, t, l2) => ({ k: 'flyer', l, t, l2 });
const line = (l, t, n, sp, y) => ({ k: 'line', l, t, n, sp, y });
const arc = (l, t) => ({ k: 'arc', l, t });
const duck = (l, t) => ({ k: 'duck', l, t });
const zig = (t, lanes, per = 3) => ({ k: 'zig', l: lanes[0], t, lanes, per });
const pu = (l, t, id) => ({ k: 'pu', l, t, id });
const prism = (l, t, y = 1.0, ch = 0.3) => ({ k: 'prism', l, t, y, ch });
const spring = (l, t) => ({ k: 'spring', l, t });
const ramp = (l, t) => ({ k: 'ramp', l, t });
const pad = (l, t) => ({ k: 'pad', l, t });
const loop = (t) => ({ k: 'loop', l: 1, t });

// min = ab Stufe, max = bis Stufe, w = Gewicht, br = Atempause (nur Sammeln)
const P = (id, min, w, items, o = {}) => ({ id, min, max: o.max ?? 9, w, items, br: !!o.br, tag: o.tag || null, cd: o.cd || 0 });

export const PATTERNS = [
  // ---------------- Stufe 0: Einstieg ----------------
  P('solo_low', 0, 3, [low(1, 0.7), arc(1, 0.7), line(0, 0.3, 5), line(2, 0.3, 5)], { max: 2 }),
  P('solo_wall', 0, 3, [wall(1, 0.6, 8), line(0, 0.35, 7)], { max: 2 }),
  P('solo_arch', 0, 3, [arch(1, 0.7), duck(1, 0.7), line(1, 0.15, 3)], { max: 2 }),
  P('line_long', 0, 2, [line(1, 0.1, 12)], { br: true }),
  P('zigzag', 0, 2, [zig(0.1, [0, 1, 2, 1, 0], 3)], { br: true }),
  P('solo_crawler', 0, 2, [crawler(1, 0.8), line(1, 0.1, 4), line(0, 0.5, 6)], { max: 2 }),
  P('solo_flyer', 0, 2, [flyer(1, 0.8), duck(1, 0.8), line(2, 0.3, 6)], { max: 2 }),
  P('gate_walls', 0, 3, [wall(0, 0.6, 8), wall(2, 0.6, 8), line(1, 0.35, 8)]),
  P('solo_spikes', 0, 2, [spikes(1, 0.7), arc(1, 0.7), line(0, 0.2, 5)], { max: 2 }),
  P('pu_gift', 0, 1, [pu(1, 0.5), line(0, 0.3, 5), line(2, 0.3, 5)]),
  P('side_lows', 0, 2, [low(0, 0.7), low(2, 0.7), arc(0, 0.7), arc(2, 0.7), line(1, 0.3, 6)]),
  P('wave_lines', 0, 1, [line(0, 0.1, 5), line(1, 0.55, 5), line(2, 1.0, 5)], { br: true }),

  // ---------------- Stufe 1 ----------------
  P('row_low', 1, 3, [low(0, 0.7), low(1, 0.7), low(2, 0.7), arc(1, 0.7), line(0, 0.15, 3), line(2, 0.15, 3)]),
  P('row_arch', 1, 3, [arch(0, 0.7), arch(1, 0.7), arch(2, 0.7), duck(1, 0.7), duck(0, 0.7)]),
  P('wall_pair_gap', 1, 2, [wallT(0, 0.55, 1.05), wallT(1, 0.55, 1.05), line(2, 0.35, 8)]),
  P('low_then_wall', 1, 2, [low(1, 0.6), arc(1, 0.6), wall(1, 1.35, 8), wall(0, 1.35, 8), line(2, 1.0, 6)]),
  P('slalom', 1, 2, [wallT(0, 0.5, 0.9), wallT(1, 0.5, 0.9), line(2, 0.3, 5), zig(0.95, [2, 1, 0], 2), wallT(1, 1.55, 1.95), wallT(2, 1.55, 1.95), line(0, 1.45, 5)]),
  P('bot_trio', 1, 2, [crawler(0, 0.7), crawler(1, 1.1), crawler(2, 1.5), line(1, 0.2, 3)]),
  P('flyer_pair', 1, 2, [flyer(0, 0.8), flyer(2, 0.8), line(1, 0.35, 7)]),
  P('roller_one', 1, 2, [roller(1, 0.9), line(0, 0.4, 6), line(2, 0.4, 6)]),
  P('mover_one', 1, 1, [mover(1.0, 0, 2), line(1, 0.15, 3)]),
  P('spring_mid', 1, 2, [spring(1, 0.6), line(1, 0.15, 3), line(0, 0.9, 7), line(2, 0.9, 7)], { tag: 'air', cd: 2 }),
  P('speedpad_run', 1, 1.5, [pad(1, 0.5), line(1, 0.85, 12, 3.4)], { tag: 'pad' }),
  P('ramp_mid', 1, 2, [ramp(1, 0.6), line(1, 0.15, 3), line(0, 0.5, 5), line(2, 0.5, 5)], { tag: 'air', cd: 2 }),
  P('spike_pair', 1, 2, [spikes(0, 0.7), spikes(1, 0.7), arc(1, 0.7), line(2, 0.3, 6)]),
  P('duck_jump', 1, 2, [wallT(0, 0.4, 1.0), wallT(2, 0.4, 1.0), arch(1, 0.65), duck(1, 0.65), low(1, 1.45), arc(1, 1.45)]),
  P('prism_hop', 1, 1, [low(0, 0.8), low(1, 0.8), low(2, 0.8), arc(0, 0.8), arc(2, 0.8), prism(1, 0.8, 2.3, 0.35)]),
  P('pu_corridor', 1, 1, [wallT(0, 0.45, 1.15), wallT(2, 0.45, 1.15), pu(1, 0.8), line(1, 0.3, 4)]),
  P('crawler_arch', 1, 2, [crawler(0, 0.7), arch(1, 0.7), duck(1, 0.7), wall(2, 0.6, 8), line(0, 0.25, 3)]),

  // ---------------- Stufe 2 ----------------
  P('convoy', 2, 2, [wallT(0, 0.5, 1.75), wallT(2, 0.5, 1.75), low(1, 0.8), arc(1, 0.8), arch(1, 1.65), duck(1, 1.65)]),
  P('gates', 2, 2, [arch(0, 0.6), arch(1, 0.6), arch(2, 0.6), duck(1, 0.6), low(0, 1.45), low(1, 1.45), low(2, 1.45), arc(1, 1.45)]),
  P('bot_wave', 2, 2, [crawler(0, 0.6), flyer(1, 0.85), crawler(2, 1.1), spiked(1, 1.65), line(2, 0.2, 3)]),
  P('zig_walls', 2, 2, [wallT(0, 0.5, 0.9), wallT(1, 0.5, 0.9), line(2, 0.3, 5), wallT(1, 1.45, 1.85), wallT(2, 1.45, 1.85), line(0, 1.35, 5), wallT(0, 2.4, 2.8), wallT(1, 2.4, 2.8), line(2, 2.3, 5)]),
  P('spike_field', 2, 2, [spikes(0, 0.5), spikes(1, 0.8), spikes(2, 1.1), spikes(0, 1.4), spikes(1, 1.7), arc(2, 1.1), line(2, 0.3, 4)]),
  P('mover_duo', 2, 1, [mover(0.9, 0, 2), mover(1.9, 2, 0), line(1, 0.2, 3)]),
  P('spring_fork', 2, 2, [spring(0, 0.6), spring(1, 0.6), spring(2, 0.6), line(1, 0.15, 3)], { tag: 'air', cd: 3 }),
  P('loop_ride', 2, 2.6, [pad(1, 0.3), line(1, 0.05, 2), loop(1.05)], { tag: 'loop', cd: 5 }),
  P('rollers', 2, 2, [roller(0, 0.8), roller(2, 0.8), crawler(1, 1.3), line(1, 0.3, 4)]),
  P('flyer_gate', 2, 2, [flyer(0, 0.7, 1), wall(2, 0.6, 8), arch(1, 1.4), arch(0, 1.4), duck(1, 1.4), line(2, 1.2, 4)]),
  P('ramp_fork', 2, 1, [ramp(0, 0.6), ramp(2, 0.6), low(1, 0.9), arc(1, 0.9)], { tag: 'air', cd: 2 }),
  P('crawler_row', 2, 2, [crawler(0, 0.7), crawler(1, 0.7), crawler(2, 0.7), line(1, 0.2, 3), spikes(1, 1.5), arc(1, 1.5)]),

  // ---------------- Stufe 3 ----------------
  P('gauntlet', 3, 2, [low(0, 0.5), arch(1, 0.5), wall(2, 0.45, 8), duck(1, 0.5), arc(0, 0.5),
    wall(0, 1.2, 8), spikes(1, 1.3), low(2, 1.3), arc(1, 1.3), arc(2, 1.3)]),
  P('flyer_chain', 3, 2, [flyer(0, 0.6), flyer(1, 0.85), flyer(2, 1.1), flyer(1, 1.35), line(2, 1.3, 4)]),
  P('double_convoy', 3, 2, [wallT(0, 0.4, 1.2), wallT(1, 0.4, 0.85), line(2, 0.3, 6), wallT(2, 1.6, 2.4), wallT(1, 1.6, 2.4), line(0, 1.45, 6)]),
  P('tri_mix', 3, 2, [arch(0, 0.6), spikes(1, 0.6), low(2, 0.6), duck(0, 0.6), arc(1, 0.6), arc(2, 0.6),
    arch(1, 1.45), low(0, 1.45), wall(2, 1.4, 8), duck(1, 1.45), arc(0, 1.45)]),
  P('mover_bots', 3, 1, [mover(0.8, 0, 1), crawler(2, 0.8), flyer(1, 1.6), line(2, 0.3, 5)]),
  P('spike_arch_rows', 3, 2, [spikes(0, 0.6), spikes(2, 0.6), arch(1, 0.6), duck(1, 0.6), arch(0, 1.4), arch(2, 1.4), spikes(1, 1.4), arc(1, 1.4)]),
  P('wall_arch_flyer', 3, 1, [wallT(0, 0.45, 1.0), wallT(2, 0.45, 1.0), arch(1, 0.75), duck(1, 0.75), flyer(1, 1.45), line(0, 1.1, 3)]),
  P('roller_rush', 3, 1, [roller(0, 0.7), roller(1, 1.1), roller(2, 1.5), line(2, 0.2, 4)]),

  // ---------------- Stufe 4 ----------------
  P('maze', 4, 2, [wallT(0, 0.4, 1.0), wallT(2, 0.4, 1.0), low(1, 0.65), arc(1, 0.65), wallT(0, 1.3, 1.9), wallT(1, 1.3, 1.9), low(2, 1.6), arc(2, 1.6)]),
  P('rush_bots', 4, 2, [crawler(0, 0.5), crawler(1, 0.5), flyer(2, 0.5), spiked(0, 1.05), roller(2, 1.2), crawler(1, 1.5)]),
  P('stair', 4, 1, [low(0, 0.5), low(1, 0.85), low(2, 1.2), arch(0, 1.2), arch(1, 1.55), arc(0, 0.5), arc(1, 0.85), arc(2, 1.2)]),
  P('chaos_rows', 4, 1, [arch(0, 0.5), low(1, 0.5), spiked(2, 0.5), duck(0, 0.5), arc(1, 0.5), low(0, 1.25), arch(1, 1.25), wall(2, 1.2, 8), arc(0, 1.25), duck(1, 1.25)]),
];

export const PATTERN_BY_ID = Object.fromEntries(PATTERNS.map((p) => [p.id, p]));

// Muster, die während Turbostart/Dash eingesetzt werden (nur Sammeln)
export const CRUISE = [
  P('cruise_lines', 0, 1, [line(0, 0.1, 6, 3), line(1, 0.25, 6, 3), line(2, 0.4, 6, 3)], { br: true }),
  P('cruise_zig', 0, 1, [zig(0.1, [0, 2, 0], 4)], { br: true }),
  P('cruise_mid', 0, 1, [line(1, 0.1, 14, 3)], { br: true }),
];
