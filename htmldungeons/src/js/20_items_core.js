// Gegenstände – Kern: Register (DB), Seltenheit, Generator, Werteberechnung, Hook-Verteilung.
// Inhalte (Waffen, Rüstungssets, Artefakte, Talismane, Effekte, Verzauberungen) werden in 21_..27_ Dateien registriert.

const RARITY = [
  { id: 0, key: 'gewoehnlich', name: 'Gewöhnlich', col: '#d8d8d8', fx: 0, w: 62 },
  { id: 1, key: 'selten', name: 'Selten', col: '#4fb8ff', fx: 1, w: 28 },
  { id: 2, key: 'episch', name: 'Episch', col: '#c27bff', fx: 2, w: 8.5 },
  { id: 3, key: 'einzigartig', name: 'Einzigartig', col: '#ffab2e', fx: 1, w: 1.5 },
];
const SLOT_KINDS = ['melee', 'ranged', 'helm', 'chest', 'legs', 'boots'];
const ARMOR_KINDS = ['helm', 'chest', 'legs', 'boots'];
const KIND_NAME = { melee: 'Nahkampfwaffe', ranged: 'Fernkampfwaffe', helm: 'Helm', chest: 'Brustteil', legs: 'Beinkleid', boots: 'Stiefel', artifact: 'Artefakt', talisman: 'Talisman', book: 'Runenbuch' };
const EQUIP_SLOTS = ['melee', 'ranged', 'helm', 'chest', 'legs', 'boots', 'art0', 'art1', 'art2', 'tal0', 'tal1', 'tal2'];
const ROMAN = ['I', 'II', 'III', 'IV', 'V'];

// Register – Daten-Dateien füllen diese Objekte über die reg*-Funktionen.
const DB = { melee: {}, ranged: {}, sets: {}, artifacts: {}, talismans: {}, effects: {}, enchants: {}, setBonus: {} };
function regMelee(o) { DB.melee[o.id] = Object.assign({ kind: 'melee', unique: false, speed: 1, range: 2.3, arc: 120, knock: 3, crit: 0, model: 'schwert', col: {}, combo: null, fixed: [], tags: [], weight: 1 }, o); }
function regRanged(o) { DB.ranged[o.id] = Object.assign({ kind: 'ranged', unique: false, speed: 34, charge: 0.5, reload: 0, pierce: 0, shots: 1, spread: 0, model: 'bogen', col: {}, fixed: [], tags: [], weight: 1, proj: 'arrow' }, o); }
// Rüstungsset: {id, name, unique, pieces:{helm:{name, fixed:[{e,v}]}, chest..., legs..., boots...}, look:{...}, pool:[effectIds], bonus2, bonus4, base:{red, hp, speed...}}
function regSet(o) { DB.sets[o.id] = Object.assign({ unique: false, pool: null, look: {}, base: {}, weight: 1, tags: [] }, o); }
function regArtifact(o) { DB.artifacts[o.id] = Object.assign({ cd: 8, cost: 30, tags: [], col: '#ffffff', weight: 1, use: null }, o); }
function regTalisman(o) { DB.talismans[o.id] = Object.assign({ tiers: [1, 2, 3], tags: [], weight: 1 }, o); }
// Effekt: {id, name, desc mit {v}, tiers:[I,II,III], uniqueOnly, gear:['melee','ranged','armor'], stat:(S,v)=>{}, onHit/onKill/onHurt/onRoll/onArtifact/onPotion/onTick/onJumpAttack}
function regEffect(o) { DB.effects[o.id] = Object.assign({ tiers: [1, 2, 3], gear: [], uniqueOnly: false }, o); }
function regEnchant(o) { DB.enchants[o.id] = Object.assign({ tiers: [1, 2, 3], gear: 'melee', weight: 1 }, o); }

let ITEM_UID = 1;
function powerMult(p) { return Math.pow(1.05, Math.max(0, p - 1)); }
function itemPower(it) { return Math.max(1, (it.power || 1) + (it.upg || 0)); }

function rollRarity(rng, luck = 0, minR = 0) {
  const ws = RARITY.map((r, i) => r.w * (i === 0 ? 1 / (1 + luck) : 1 + luck * i * 0.8));
  let x = rng() * ws.reduce((a, b) => a + b, 0), r = 0;
  for (let i = 0; i < ws.length; i++) { x -= ws[i]; if (x <= 0) { r = i; break; } }
  return Math.max(r, minR);
}
// Stufenwahrscheinlichkeit wächst mit der Bedrohung (threat 1..20)
function rollTier(rng, threat = 1) {
  const t3 = clamp((threat - 5) / 30, 0, 0.5), t2 = clamp((threat - 2) / 12, 0, 0.5);
  const x = rng(); return x < t3 ? 3 : x < t3 + t2 ? 2 : 1;
}
function gearOf(kind) { return kind === 'melee' ? 'melee' : kind === 'ranged' ? 'ranged' : ARMOR_KINDS.includes(kind) ? 'armor' : kind; }
function effectPool(kind, base) {
  const gear = gearOf(kind);
  let pool = Object.values(DB.effects).filter((e) => !e.uniqueOnly && e.gear.includes(gear));
  if (base && base.pool) pool = pool.filter((e) => base.pool.includes(e.id));
  if (base && base.tags && base.tags.length) { /* Hinweis: Tags könnten Pools weiter einschränken */ }
  return pool.map((e) => e.id);
}
function pickWeighted(rng, list) { return rng.weighted(list, (x) => x.weight || 1); }

// Erzeugt einen Gegenstand.
// o: {kind, ref (DB-ID), rarity, power, threat, luck, rift, minRarity, biome}
function genItem(rng, o = {}) {
  const kind = o.kind || rng.weighted(['melee', 'ranged', 'helm', 'chest', 'legs', 'boots', 'artifact', 'talisman', 'book'], (k) => ({ melee: 22, ranged: 14, helm: 9, chest: 9, legs: 9, boots: 9, artifact: 15, talisman: 8, book: 5 })[k]);
  const power = Math.max(1, Math.round(o.power || 1));
  const threat = o.threat || 1;
  let rarity = o.rarity ?? rollRarity(rng, o.luck || 0, o.minRarity || 0);
  const it = { uid: ITEM_UID++, kind, power, rarity, effects: [], enchants: [], upg: 0, rift: !!o.rift, isNew: true, rerolls: 0 };
  if (kind === 'melee' || kind === 'ranged') {
    const reg = DB[kind];
    let cands = Object.values(reg).filter((w) => (rarity === 3 ? w.unique : !w.unique));
    if (o.ref && reg[o.ref]) cands = [reg[o.ref]];
    if (!cands.length) { cands = Object.values(reg).filter((w) => !w.unique); rarity = Math.min(rarity, 2); }
    const base = pickWeighted(rng, cands);
    it.ref = base.id; it.rarity = base.unique ? 3 : Math.min(rarity, 2);
    addRandomEffects(rng, it, base, threat);
    it.enchSlots = it.rarity >= 2 ? 2 : 1;
  } else if (ARMOR_KINDS.includes(kind)) {
    let cands = Object.values(DB.sets).filter((s) => (rarity === 3 ? s.unique : !s.unique) && s.pieces[kind]);
    if (o.ref && DB.sets[o.ref]) cands = [DB.sets[o.ref]];
    if (!cands.length) { cands = Object.values(DB.sets).filter((s) => !s.unique && s.pieces[kind]); rarity = Math.min(rarity, 2); }
    const set = pickWeighted(rng, cands);
    it.ref = set.id; it.rarity = set.unique ? 3 : Math.min(rarity, 2);
    addRandomEffects(rng, it, set, threat);
    it.enchSlots = it.rarity >= 2 ? 2 : 1;
  } else if (kind === 'artifact') {
    const cands = Object.values(DB.artifacts);
    const base = o.ref && DB.artifacts[o.ref] ? DB.artifacts[o.ref] : pickWeighted(rng, cands);
    it.ref = base.id; it.rarity = Math.min(rarity, 2); it.tier = 1 + (it.rarity >= 1 ? 1 : 0) * (threat > 4 ? 1 : 0) + (it.rarity >= 2 ? 1 : 0);
    it.tier = clamp(it.tier, 1, 3);
  } else if (kind === 'talisman') {
    const cands = Object.values(DB.talismans);
    const base = o.ref && DB.talismans[o.ref] ? DB.talismans[o.ref] : pickWeighted(rng, cands);
    it.ref = base.id; it.rarity = 0; it.tier = clamp(1 + (threat > 6 && rng() < 0.4 ? 1 : 0) + (threat > 12 && rng() < 0.4 ? 1 : 0), 1, 3);
  } else if (kind === 'book') {
    const cands = Object.values(DB.enchants);
    const base = o.ref && DB.enchants[o.ref] ? DB.enchants[o.ref] : pickWeighted(rng, cands);
    it.ref = base.id; it.rarity = 1;
  }
  return it;
}
function addRandomEffects(rng, it, base, threat) {
  const n = RARITY[it.rarity].fx + (it.rift ? 1 : 0);
  const pool = effectPool(it.kind, base);
  for (let i = 0; i < n && pool.length; i++) {
    const id = pool.splice(Math.floor(rng() * pool.length), 1)[0];
    it.effects.push({ id, t: rollTier(rng, threat) });
  }
}
// Neu würfeln einer Eigenschaft (Schmiedin)
function rerollEffect(rng, it, idx, threat) {
  const base = itemBase(it);
  const pool = effectPool(it.kind, base).filter((id) => !it.effects.some((e) => e.id === id));
  if (!pool.length) return false;
  it.effects[idx] = { id: rng.pick(pool), t: rollTier(rng, threat) };
  it.rerolls = (it.rerolls || 0) + 1;
  return true;
}
function rerollCost(it) { return Math.min(20, 1 + (it.rerolls || 0) * 2); }
function upgradeCost(it) { return Math.round(30 + itemPower(it) * 9 * (1 + it.rarity * 0.35)); }

// --- Darstellung / Texte ---
function itemBase(it) {
  if (it.kind === 'melee') return DB.melee[it.ref];
  if (it.kind === 'ranged') return DB.ranged[it.ref];
  if (ARMOR_KINDS.includes(it.kind)) return DB.sets[it.ref];
  if (it.kind === 'artifact') return DB.artifacts[it.ref];
  if (it.kind === 'talisman') return DB.talismans[it.ref];
  if (it.kind === 'book') return DB.enchants[it.ref];
  return null;
}
function itemName(it) {
  const b = itemBase(it); if (!b) return '???';
  if (ARMOR_KINDS.includes(it.kind)) return (b.pieces[it.kind] && b.pieces[it.kind].name) || b.name;
  if (it.kind === 'book') return 'Runenbuch: ' + b.name;
  return b.name;
}
function itemDesc(it) { const b = itemBase(it); return b ? (ARMOR_KINDS.includes(it.kind) ? (b.pieces[it.kind].desc || b.desc || '') : (b.desc || '')) : ''; }
function fixedEffects(it) {
  const b = itemBase(it); if (!b) return [];
  if (ARMOR_KINDS.includes(it.kind)) return (b.pieces[it.kind] && b.pieces[it.kind].fixed) || [];
  return b.fixed || [];
}
function effectValue(e) { const d = DB.effects[e.id]; if (!d) return 0; if (e.v != null) return e.v; return d.tiers[clamp(e.t || 1, 1, d.tiers.length) - 1]; }
function fmtVal(v) { return Number.isInteger(v) ? String(v) : String(Math.round(v * 10) / 10).replace('.', ','); }
function effectText(e) { const d = DB.effects[e.id]; if (!d) return '?'; const v = effectValue(e); return (d.name + (e.v == null ? ' ' + ROMAN[(e.t || 1) - 1] : '') + ': ' + d.desc.replace('{v}', fmtVal(v))); }
function enchantValue(en) { const d = DB.enchants[en.id]; return d ? d.tiers[clamp(en.t, 1, d.tiers.length) - 1] : 0; }
function enchantText(en) { const d = DB.enchants[en.id]; if (!d) return '?'; return d.name + ' ' + ROMAN[en.t - 1] + ': ' + d.desc.replace('{v}', fmtVal(enchantValue(en))); }
function talismanValue(it) { const d = DB.talismans[it.ref]; return d ? d.tiers[clamp(it.tier, 1, 3) - 1] : 0; }
function itemSalvage(it) {
  const g = Math.round((10 + itemPower(it) * 2) * (1 + it.rarity * 0.9) * (it.kind === 'book' ? 0.5 : 1));
  const s = (it.rarity >= 2 ? 1 : 0) + (it.rarity === 3 ? 2 : 0) + (it.rift ? 1 : 0) + (it.enchants.length ? 1 : 0);
  return { gold: g, shards: s };
}
function itemPrice(it) { return Math.round((60 + itemPower(it) * 8) * (1 + it.rarity * 1.1)); }
function enchantCost(it, en) { // Runenpunkte für Stufe en.t
  const base = [1, 2, 3][en.t - 1];
  return base + (it.rarity >= 2 ? 1 : 0) + (it.rarity === 3 ? 1 : 0);
}

// Basiswerte (Schaden, Rüstung)
function itemStats(it) {
  const pm = powerMult(itemPower(it)), b = itemBase(it) || {};
  if (it.kind === 'melee') return { dmg: (b.dmg || 10) * pm, speed: b.speed || 1, range: b.range, arc: b.arc };
  if (it.kind === 'ranged') return { dmg: (b.dmg || 9) * pm, speed: b.speed };
  if (ARMOR_KINDS.includes(it.kind)) {
    const share = { helm: 0.2, chest: 0.4, legs: 0.25, boots: 0.15 }[it.kind];
    const base = b.base || {};
    return { armor: Math.round((6 + itemPower(it) * 1.4) * share * (1 + (base.red || 0.15) * 3)), hp: Math.round((base.hp || 10) * share * pm) };
  }
  if (it.kind === 'artifact') return { dmg: 16 * pm * (1 + (it.tier - 1) * 0.3), cost: b.cost, cd: b.cd };
  return {};
}

// ---- Spielerwerte ----
const HOOK_NAMES = ['onHit', 'onKill', 'onHurt', 'onRoll', 'onArtifact', 'onPotion', 'onTick', 'onJumpAttack', 'onFinal', 'onShoot', 'onCrit', 'onDodge', 'onLowHp', 'onEnter'];
function baseStats(prof) {
  return {
    maxHp: 100 + (prof.level - 1) * 9, armor: 0, red: 0, speed: 5.4, melee: 0, ranged: 0, artifact: 0, crit: 0.05, critMult: 2.0,
    atkSpeed: 0, cd: 0, rollCd: 1.1, rollCharges: 1, potionCd: 22, potionHeal: 0.55, essMax: 100, essGain: 0, essRegen: 0.6, gold: 0, loot: 0,
    regen: 0, thorns: 0, ammoMax: 20, ammoRegen: 1, knock: 0, fireRes: 0, frostRes: 0, poisonRes: 0, statusRes: 0, lifesteal: 0, evade: 0,
    projRes: 0, companionDmg: 0, companionHp: 0, statusDur: 0, potionCdMult: 1, jumpDmg: 0, rangedCrit: 0, meleeCrit: 0, xp: 0,
    hooks: Object.fromEntries(HOOK_NAMES.map((h) => [h, []])), flags: {}, sets: {},
  };
}
function addImplHooks(S, impl, val, src) {
  for (const h of HOOK_NAMES) if (impl[h]) S.hooks[h].push({ fn: impl[h], v: val, src });
}
function computeStats(prof) {
  const S = baseStats(prof), eq = prof.equip;
  const items = [];
  for (const slot of SLOT_KINDS) if (eq[slot]) items.push(eq[slot]);
  // Rüstung & Sets
  for (const k of ARMOR_KINDS) {
    const it = eq[k]; if (!it) continue;
    const st = itemStats(it); S.armor += st.armor; S.maxHp += st.hp;
    const set = DB.sets[it.ref]; if (set) { S.sets[set.id] = (S.sets[set.id] || 0) + 1; const bs = set.base || {}; if (bs.speed) S.speed *= 1 + bs.speed / 4; }
  }
  for (const [sid, n] of Object.entries(S.sets)) {
    const set = DB.sets[sid];
    for (const need of [2, 4]) {
      const bon = set && set['bonus' + need];
      if (bon && n >= need) { if (bon.stat) bon.stat(S, bon.v); addImplHooks(S, bon, bon.v, set.name + ' (' + need + ' Teile)'); }
    }
  }
  // Effekte (fest + zufällig)
  for (const it of items) {
    for (const e of fixedEffects(it).map((f) => ({ id: f.e, v: f.v, fixed: true })).concat(it.effects)) {
      const d = DB.effects[e.id]; if (!d) continue;
      const v = effectValue(e);
      if (d.stat) d.stat(S, v);
      addImplHooks(S, d, v, itemName(it));
    }
    for (const en of it.enchants) {
      const d = DB.enchants[en.id]; if (!d) continue;
      const v = enchantValue(en);
      if (d.stat) d.stat(S, v);
      addImplHooks(S, d, v, d.name);
    }
  }
  // Talismane
  for (let i = 0; i < 3; i++) {
    const it = eq['tal' + i]; if (!it) continue;
    const d = DB.talismans[it.ref]; if (!d) continue;
    const v = talismanValue(it);
    if (d.stat) d.stat(S, v);
    addImplHooks(S, d, v, d.name);
  }
  // Waffenwerte
  const mw = eq.melee ? DB.melee[eq.melee.ref] : null;
  if (mw && mw.crit) S.crit += mw.crit;
  // Rüstung -> Schadensreduktion (abnehmender Ertrag)
  S.red = clamp(S.red + S.armor / (S.armor + 60 + prof.level * 4), 0, 0.8);
  S.cd = clamp(S.cd, 0, 0.65);
  S.crit = clamp(S.crit, 0, 0.9);
  S.evade = clamp(S.evade, 0, 0.6);
  const pw = SLOT_KINDS.map((k) => eq[k]).filter(Boolean);
  S.gearPower = pw.length ? Math.round(pw.reduce((a, it) => a + itemPower(it), 0) / 6 + (6 - pw.length) * 0) : 1;
  return S;
}
function xpForLevel(l) { return Math.round(80 + l * 50 + l * l * 3); }
// Hooks auslösen: ctx wird an alle Implementierungen gereicht (ctx.v = Stärke)
function fireHooks(S, name, ctx) {
  const L = S && S.hooks[name]; if (!L || !L.length) return ctx;
  for (const h of L) { ctx.v = h.v; ctx.src = h.src; try { h.fn(ctx); } catch (e) { if (!fireHooks.warned) { console.warn('Hook-Fehler', name, h.src, e); fireHooks.warned = true; } } }
  return ctx;
}
