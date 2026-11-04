// Spawner: wählt Muster nach Stufe/Gewicht, setzt sie mit Tempo-Skalierung voraus in die Welt.
import { SPAWN_AHEAD, ZONE_LENGTH } from '../core/config.js';
import { PATTERNS, CRUISE } from './patterns.js';
import { buildPattern, pickPu } from './layout.js';
import { tierAt, PATTERN_GAP } from './tuning.js';

export function createSpawner(G) {
  const sp = {
    nextS: 40, stopAt: Infinity, paused: false, recent: [], count: 0,
    cool: { air: 0, loop: 0, pad: 0 }, sinceBreather: 0, lastPattern: null, history: [],
  };
  const noop = () => null;

  sp.reset = (s0 = 40) => {
    sp.nextS = s0; sp.stopAt = Infinity; sp.paused = false; sp.recent.length = 0; sp.count = 0;
    sp.cool.air = 0; sp.cool.loop = 2; sp.cool.pad = 0; sp.sinceBreather = 0; sp.history.length = 0;
  };
  /** Ab Position s wieder normal spawnen (nach Boss/Tutorial). */
  sp.resume = (s, stopAt = Infinity) => {
    sp.paused = false; sp.stopAt = stopAt;
    if (!(sp.nextS < Infinity) || sp.nextS < s) sp.nextS = s;
  };

  function weightOf(p, tier) {
    if (p.min > tier || p.max < tier) return 0;
    if (sp.recent.includes(p.id)) return 0;
    if (p.tag && sp.cool[p.tag] > 0) return 0;
    let w = p.w * (p.min === tier ? 1.6 : 1);
    if (p.br) w *= tier >= 2 ? 0.5 : 1;
    return w;
  }

  function choose(tier) {
    // Atempause erzwingen (ab Stufe 2 alle ~7 Muster)
    if (tier >= 2 && sp.sinceBreather >= 7) {
      const br = PATTERNS.filter((p) => p.br && !sp.recent.includes(p.id));
      if (br.length) return br[(Math.random() * br.length) | 0];
    }
    let sum = 0;
    for (const p of PATTERNS) sum += weightOf(p, tier);
    let r = Math.random() * sum;
    for (const p of PATTERNS) { r -= weightOf(p, tier); if (r <= 0 && weightOf(p, tier) > 0) return p; }
    return PATTERNS[0];
  }

  function placeNext() {
    const run = G.run;
    const s0 = sp.nextS;
    const v = G.speedAt(s0);
    const tier = tierAt(s0);
    const cruise = s0 < run.cruiseUntil;
    let pat = cruise ? CRUISE[(Math.random() * CRUISE.length) | 0] : choose(tier);
    const mirror = Math.random() < 0.5;
    // Ende vorab bestimmen (ohne Objekte), Boss-Grenze respektieren
    let end = buildPattern(pat, s0, v, mirror, noop, { forCheck: true });
    if (end > sp.stopAt - 20) {
      // kürzeres Atempausen-Muster versuchen, sonst anhalten
      pat = PATTERNS.find((p) => p.id === 'line_long');
      end = buildPattern(pat, s0, v, mirror, noop, { forCheck: true });
      if (end > sp.stopAt - 20) { sp.nextS = Infinity; return false; }
    }
    // Zonen-Tor (±14 m um jede Zonengrenze) frei von Hindernissen halten
    const gateS = Math.ceil((s0 - 14) / ZONE_LENGTH) * ZONE_LENGTH;
    if (gateS > 0 && end + 4 > gateS - 14 && s0 < gateS + 14) { sp.nextS = gateS + 16; return true; }
    const prismMult = 1 + (G.ability('prismChance') || 0) / 100;
    end = buildPattern(pat, s0, v, mirror, G.ents.spawn, { prismMult });

    // Zufällige Power-up-Kapsel / Prisma in der Lücke VOR dem Muster (sicherer Bereich)
    const gap = PATTERN_GAP[tier] * v;
    if (!cruise && !G.tut.active && run.s > 60) {
      const puChance = 0.11 * (1 + (G.ability('powerupChance') || 0) / 100);
      const sGap = s0 - gap * 0.5;
      if (sGap > run.s + 30) {
        if (Math.random() < puChance) G.ents.spawn('pu_' + pickPu(Math.random), (Math.random() * 3) | 0, sGap, { y: 1.0 });
        else if (Math.random() < 0.007 * prismMult) G.ents.spawn('prism', (Math.random() * 3) | 0, sGap, { y: 1.0 });
      }
    }

    sp.recent.push(pat.id); if (sp.recent.length > 5) sp.recent.shift();
    for (const k in sp.cool) if (sp.cool[k] > 0) sp.cool[k]--;
    if (pat.tag) sp.cool[pat.tag] = pat.cd || 2;
    sp.sinceBreather = pat.br ? 0 : sp.sinceBreather + 1;
    sp.count++;
    sp.lastPattern = pat.id;
    sp.history.push({ id: pat.id, s: Math.round(s0), tier, v: +v.toFixed(1), mirror });
    if (sp.history.length > 40) sp.history.shift();
    sp.nextS = end + gap;
    return true;
  }

  sp.update = () => {
    if (sp.paused) return;
    const ahead = G.run.s + SPAWN_AHEAD;
    let guard = 0;
    while (sp.nextS < ahead && guard++ < 6) { if (!placeNext()) break; }
  };

  /** Bestimmtes Muster direkt vor den Spieler setzen (Debug). */
  sp.forcePattern = (id, s) => {
    const pat = [...PATTERNS, ...CRUISE].find((p) => p.id === id);
    if (!pat) return false;
    const v = G.speedAt(s);
    const endDry = buildPattern(pat, s, v, false, noop, { forCheck: true });
    const gap = PATTERN_GAP[tierAt(s)] * v;
    // Bereich freiräumen (Debug: nicht mit bereits gesetzten Mustern überlappen)
    for (const e of G.ents.list) if (e.s + e.hd > s - gap && e.s - e.hd < endDry + gap) e.alive = false;
    const end = buildPattern(pat, s, v, false, G.ents.spawn, {});
    sp.nextS = Math.max(sp.nextS < Infinity ? sp.nextS : s, end + gap);
    return true;
  };

  return sp;
}
