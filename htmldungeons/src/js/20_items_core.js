// Gegenstände – Kern: Register (DB), Seltenheit, Generator, Effektauswahl, Werteberechnung, Texte, Hook-Verteilung,
// Effekt-Laufzeit (EFX: Buffs, Blutung, Markierung, Orbitale, verzögerte Aktionen, Proc-Werkzeuge).
// Inhalte (Waffen, Rüstungssets, Artefakte, Talismane, Effekte, Verzauberungen) werden in 21_..27a_ Dateien registriert.
// Effekt-IDs: siehe Kommentarblock am Anfang von 26_data_effects.js.

const RARITY = [
  // fx: feste Anzahl zufälliger Effekte, fxMax/fxChance: Chance auf einen weiteren, tierBias: höhere Stufen, ench: Runenplätze
  { id: 0, key: 'gewoehnlich', name: 'Gewöhnlich', col: '#d8d8d8', col2: '#8a8a8a', glow: 0, fx: 0, fxMax: 1, fxChance: 0.3, tierBias: 0, ench: 1, w: 62 },
  { id: 1, key: 'selten', name: 'Selten', col: '#4fb8ff', col2: '#1f6aa8', glow: 0.3, fx: 1, fxMax: 2, fxChance: 0.35, tierBias: 0.06, ench: 1, w: 28 },
  { id: 2, key: 'episch', name: 'Episch', col: '#c27bff', col2: '#6a2fa8', glow: 0.6, fx: 2, fxMax: 3, fxChance: 0.4, tierBias: 0.14, ench: 2, w: 8.5 },
  { id: 3, key: 'einzigartig', name: 'Einzigartig', col: '#ffab2e', col2: '#a8601a', glow: 0.9, fx: 1, fxMax: 2, fxChance: 0.3, tierBias: 0.2, ench: 2, w: 1.5 },
];
const SLOT_KINDS = ['melee', 'ranged', 'helm', 'chest', 'legs', 'boots'];
const ARMOR_KINDS = ['helm', 'chest', 'legs', 'boots'];
const KIND_NAME = { melee: 'Nahkampfwaffe', ranged: 'Fernkampfwaffe', helm: 'Helm', chest: 'Brustteil', legs: 'Beinkleid', boots: 'Stiefel', artifact: 'Artefakt', talisman: 'Talisman', book: 'Runenbuch' };
const EQUIP_SLOTS = ['melee', 'ranged', 'helm', 'chest', 'legs', 'boots', 'art0', 'art1', 'art2', 'tal0', 'tal1', 'tal2'];
const ROMAN = ['I', 'II', 'III', 'IV', 'V'];

// Effekt-Kategorien (für Auswahl-Vielfalt und Oberflächen: Farbe + Symbol)
const EFFECT_CATS = {
  angriff: { name: 'Angriff', col: '#ff9a6a', sym: '⚔' },
  element: { name: 'Elementar', col: '#ffb347', sym: '✹' },
  kontrolle: { name: 'Kontrolle', col: '#8fd8ff', sym: '❄' },
  fernkampf: { name: 'Fernkampf', col: '#f0d890', sym: '➶' },
  schutz: { name: 'Schutz', col: '#a8c8ff', sym: '◈' },
  leben: { name: 'Leben', col: '#7dff8a', sym: '♥' },
  bewegung: { name: 'Bewegung', col: '#80ffd8', sym: '»' },
  artefakt: { name: 'Artefakt & Essenz', col: '#d8a0ff', sym: '✧' },
  begleiter: { name: 'Begleiter', col: '#ffd080', sym: '✿' },
  beute: { name: 'Beute', col: '#ffe060', sym: '◆' },
  einzigartig: { name: 'Einzigartig', col: '#ffab2e', sym: '★' },
};
// Themen-Tags (Waffen/Sets: tags:['feuer', …]) erhöhen die Chance passender Effekte (×2,5).
const EFFECT_THEMES = {
  feuer: ['glut', 'feuerfest', 'feuerspur', 'detonation', 'sprengpfeil', 'reliktnova', 'vergeltung'],
  frost: ['raureif', 'frostbiss', 'frostrolle', 'frostfest', 'standhaft', 'betaeubung'],
  blitz: ['funkenflug', 'donnerschlag', 'eile', 'echo', 'salve', 'windlaeufer'],
  gift: ['giftbiss', 'giftfest', 'seelenfluch', 'schwaechung', 'regeneration'],
  blut: ['aderlass', 'lebensraub', 'blutrausch', 'lebensfunke', 'raserei', 'henker'],
  schatten: ['ausweichen', 'gegenschlag', 'ansturm', 'kritisch', 'vernichtung', 'windlaeufer', 'erstschlag', 'hinrichtung'],
  krieger: ['schaerfe', 'wucht', 'schwung', 'beben', 'sprungkraft', 'eisenhaut', 'schutz', 'dornen', 'wirbelschlag', 'riesentoeter'],
  jaeger: ['praezision', 'mehrfach', 'durchschlag', 'zielsuche', 'koecher', 'schnellladen', 'adlerblick', 'weitschuss', 'scharfschuetze', 'sparsam'],
  magie: ['artefaktmacht', 'abklingen', 'essenzfluss', 'seelenspeicher', 'essenzquelle', 'reliktnova', 'reliktschild', 'seelenecho', 'seelenernte', 'reliktschwung'],
  natur: ['rudelfuehrer', 'hegemeister', 'bienenschwarm', 'irrlicht', 'gefaehrtenbund', 'regeneration', 'giftbiss', 'gravitas'],
  heilung: ['regeneration', 'heilkunde', 'trankkunde', 'lebensfunke', 'rollheilung', 'reliktheilung', 'heilschlag', 'trankschutz'],
  schutz: ['schutz', 'lebenskraft', 'eisenhaut', 'barriere', 'bollwerk', 'letztesgefecht', 'geschossschutz', 'rollschild', 'standhaft'],
  bewegung: ['flink', 'akrobat', 'windlaeufer', 'jagdfieber', 'trankeile', 'feuerspur', 'frostrolle', 'rollheilung'],
  beute: ['goldgier', 'glueck', 'weisheit', 'seelenernte'],
};
// Waffenfamilien bevorzugen passende Effekte (×2,2). Waffen können zusätzlich base.affinity:[ids] setzen (×3).
const FAMILY_AFFINITY = {
  schwert: ['schaerfe', 'kritisch', 'echo', 'wirbelschlag', 'henker', 'ansturm'],
  axt: ['aderlass', 'hinrichtung', 'wucht', 'riesentoeter', 'blutrausch'],
  hammer: ['beben', 'betaeubung', 'wucht', 'sprungkraft', 'donnerschlag'],
  keule: ['betaeubung', 'wucht', 'beben', 'schwaechung'],
  dolche: ['kritisch', 'aderlass', 'schwung', 'eile', 'giftbiss', 'erstschlag'],
  klauen: ['aderlass', 'schwung', 'lebensraub', 'blutrausch', 'eile'],
  speer: ['durchschlag', 'erstschlag', 'wucht', 'ruestungsbrecher', 'ansturm'],
  sense: ['seelenernte', 'seelenfluch', 'wirbelschlag', 'lebensraub', 'hinrichtung'],
  stab: ['funkenflug', 'raureif', 'seelenecho', 'gravitas', 'klingenwirbel'],
  faust: ['schwung', 'betaeubung', 'eile'],
  bogen: ['mehrfach', 'zielsuche', 'giftbiss', 'abprall', 'salve'],
  langbogen: ['scharfschuetze', 'weitschuss', 'durchschlag', 'adlerblick'],
  armbrust: ['sprengpfeil', 'durchschlag', 'wucht', 'ruestungsbrecher'],
};
// Rüstungsplätze bevorzugen Kategorien (Faktor)
const SLOT_CAT_WEIGHT = {
  helm: { artefakt: 1.8, kontrolle: 1.3, beute: 1.3 },
  chest: { schutz: 1.7, leben: 1.6 },
  legs: { schutz: 1.3, bewegung: 1.5, begleiter: 1.3 },
  boots: { bewegung: 2.0, leben: 1.2 },
};

// Register – Daten-Dateien füllen diese Objekte über die reg*-Funktionen.
const DB = { melee: {}, ranged: {}, sets: {}, artifacts: {}, talismans: {}, effects: {}, enchants: {}, setBonus: {} };
function regMelee(o) { DB.melee[o.id] = Object.assign({ kind: 'melee', unique: false, speed: 1, range: 2.3, arc: 120, knock: 3, crit: 0, model: 'schwert', col: {}, combo: null, fixed: [], tags: [], weight: 1 }, o); }
function regRanged(o) { DB.ranged[o.id] = Object.assign({ kind: 'ranged', unique: false, speed: 34, charge: 0.5, reload: 0, pierce: 0, shots: 1, spread: 0, model: 'bogen', col: {}, fixed: [], tags: [], weight: 1, proj: 'arrow' }, o); }
// Rüstungsset: {id, name, unique, pieces:{helm:{name, fixed:[{e,v}]}, chest..., legs..., boots...}, look:{...}, pool:[effectIds], tags:[Themen], bonus2, bonus4, base:{red, hp, speed...}}
function regSet(o) { DB.sets[o.id] = Object.assign({ unique: false, pool: null, look: {}, base: {}, weight: 1, tags: [] }, o); }
function regArtifact(o) { DB.artifacts[o.id] = Object.assign({ cd: 8, cost: 30, tags: [], col: '#ffffff', weight: 1, use: null }, o); }
// Talisman: {id, name, icon, col, tiers, desc mit {v}, stat(S,v) | Hooks, weight}
function regTalisman(o) { DB.talismans[o.id] = Object.assign({ tiers: [1, 2, 3], tags: [], weight: 1, icon: o.id, col: '#ffd060' }, o); }
// Effekt: {id, name, desc mit {v}, tiers:[I,II,III], uniqueOnly, gear:['melee','ranged','armor'], cat (EFFECT_CATS), weight, excl (Gruppe), minPower,
//          stat:(S,v)=>{}, onHit/onKill/onHurt/onRoll/onArtifact/onPotion/onTick/onJumpAttack/onFinal/onShoot/onCrit/onDodge/onLowHp/onEnter}
function regEffect(o) { DB.effects[o.id] = Object.assign({ tiers: [1, 2, 3], gear: [], uniqueOnly: false, weight: 1, cat: o.uniqueOnly ? 'einzigartig' : 'angriff', tags: [] }, o); }
// Verzauberung: {id, name, gear:'melee'|'ranged'|'armor', tiers, desc mit {v}, cat, icon, col, stat | Hooks, weight}
function regEnchant(o) { DB.enchants[o.id] = Object.assign({ tiers: [1, 2, 3], gear: 'melee', weight: 1, cat: 'angriff' }, o); }

let ITEM_UID = 1;
function powerMult(p) { return Math.pow(1.05, Math.max(0, p - 1)); }
function itemPower(it) { return Math.max(1, (it.power || 1) + (it.upg || 0)); }

function rollRarity(rng, luck = 0, minR = 0) {
  const ws = RARITY.map((r, i) => r.w * (i === 0 ? 1 / (1 + luck) : 1 + luck * i * 0.8));
  let x = rng() * ws.reduce((a, b) => a + b, 0), r = 0;
  for (let i = 0; i < ws.length; i++) { x -= ws[i]; if (x <= 0) { r = i; break; } }
  return Math.max(r, minR);
}
// Stufenwahrscheinlichkeit wächst mit der Bedrohung (threat 1..20) und der Seltenheit (bias)
function rollTier(rng, threat = 1, bias = 0) {
  const t3 = clamp((threat - 5) / 30 + bias * 0.6, 0, 0.6), t2 = clamp((threat - 2) / 12 + bias, 0, 0.6);
  const x = rng(); return x < t3 ? 3 : x < t3 + t2 ? 2 : 1;
}
function gearOf(kind) { return kind === 'melee' ? 'melee' : kind === 'ranged' ? 'ranged' : ARMOR_KINDS.includes(kind) ? 'armor' : kind; }
// Liste möglicher (würfelbarer) Effekt-IDs für einen Gegenstandstyp (Set-Pools schränken ein)
function effectPool(kind, base) {
  const gear = gearOf(kind);
  let pool = Object.values(DB.effects).filter((e) => !e.uniqueOnly && e.gear.includes(gear));
  if (base && base.pool && base.pool.length) { const p2 = pool.filter((e) => base.pool.includes(e.id)); if (p2.length) pool = p2; }
  return pool.map((e) => e.id);
}
function pickWeighted(rng, list) { return rng.weighted(list, (x) => x.weight || 1); }
// Gewicht eines Effekts für einen bestimmten Gegenstand (Themen, Familie, Platz, Vielfalt)
function effectWeight(d, it, base, have) {
  let w = d.weight ?? 1;
  if (d.minPower && itemPower(it) < d.minPower) return 0;
  for (const h of have) {
    const o = DB.effects[h]; if (!o) continue;
    if (o.id === d.id) return 0;
    if (d.excl && o.excl === d.excl) return 0;
    if (o.cat === d.cat) w *= 0.45;
  }
  if (base) {
    if (base.affinity && base.affinity.includes(d.id)) w *= 3;
    const fam = FAMILY_AFFINITY[base.fam || base.model];
    if (fam && fam.includes(d.id)) w *= 2.2;
    for (const t of base.tags || []) if (EFFECT_THEMES[t] && EFFECT_THEMES[t].includes(d.id)) w *= 2.5;
  }
  const sw = SLOT_CAT_WEIGHT[it.kind]; if (sw && sw[d.cat]) w *= sw[d.cat];
  return w;
}
function pickEffect(rng, it, base, exclude) {
  const ids = effectPool(it.kind, base);
  const have = exclude || [];
  const cands = [];
  for (const id of ids) { const w = effectWeight(DB.effects[id], it, base, have); if (w > 0) cands.push([id, w]); }
  if (!cands.length) return null;
  return rng.weighted(cands, (c) => c[1])[0];
}

// Erzeugt einen Gegenstand.
// o: {kind, ref (DB-ID), rarity, power, threat, luck, rift, minRarity, biome, tier (Artefakt/Talisman), gear (Runenbuch),
//     fx:[Effekt-IDs] (erzwungen), fxTier (Stufe der erzwungenen Effekte)}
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
    addRandomEffects(rng, it, base, threat, o);
    it.enchSlots = RARITY[it.rarity].ench + (it.rift ? 1 : 0);
  } else if (ARMOR_KINDS.includes(kind)) {
    let cands = Object.values(DB.sets).filter((s) => (rarity === 3 ? s.unique : !s.unique) && s.pieces[kind]);
    if (o.ref && DB.sets[o.ref]) cands = [DB.sets[o.ref]];
    if (!cands.length) { cands = Object.values(DB.sets).filter((s) => !s.unique && s.pieces[kind]); rarity = Math.min(rarity, 2); }
    const set = pickWeighted(rng, cands);
    it.ref = set.id; it.rarity = set.unique ? 3 : Math.min(rarity, 2);
    addRandomEffects(rng, it, set, threat, o);
    it.enchSlots = RARITY[it.rarity].ench + (it.rift ? 1 : 0);
  } else if (kind === 'artifact') {
    const cands = Object.values(DB.artifacts);
    const base = o.ref && DB.artifacts[o.ref] ? DB.artifacts[o.ref] : pickWeighted(rng, cands);
    it.ref = base.id; it.rarity = Math.min(rarity, 2); it.tier = 1 + (it.rarity >= 1 ? 1 : 0) * (threat > 4 ? 1 : 0) + (it.rarity >= 2 ? 1 : 0);
    it.tier = clamp(o.tier || it.tier, 1, 3);
  } else if (kind === 'talisman') {
    const cands = Object.values(DB.talismans);
    const base = o.ref && DB.talismans[o.ref] ? DB.talismans[o.ref] : pickWeighted(rng, cands);
    it.ref = base.id; it.rarity = 0; it.tier = clamp(o.tier || (1 + (threat > 6 && rng() < 0.4 ? 1 : 0) + (threat > 12 && rng() < 0.4 ? 1 : 0)), 1, 3);
  } else if (kind === 'book') {
    let cands = Object.values(DB.enchants);
    if (o.gear) { const c2 = cands.filter((e) => e.gear === o.gear); if (c2.length) cands = c2; }
    const base = o.ref && DB.enchants[o.ref] ? DB.enchants[o.ref] : pickWeighted(rng, cands);
    it.ref = base.id; it.rarity = 1;
  }
  return it;
}
function addRandomEffects(rng, it, base, threat, o = {}) {
  const R = RARITY[it.rarity] || RARITY[0];
  let n = R.fx;
  if (n < R.fxMax && rng() < R.fxChance + Math.min(0.25, threat * 0.012)) n++;
  if (it.rift) n++;
  const bias = R.tierBias + (it.rift ? 0.15 : 0);
  const have = fixedEffects(it).map((f) => f.e);
  // Erzwungene Effekte (Tests, Belohnungen)
  for (const id of o.fx || []) {
    if (!DB.effects[id] || have.includes(id)) continue;
    it.effects.push({ id, t: clamp(o.fxTier || rollTier(rng, threat, bias), 1, 3) }); have.push(id);
  }
  for (let i = it.effects.length; i < n; i++) {
    const id = pickEffect(rng, it, base, have); if (!id) break;
    it.effects.push({ id, t: rollTier(rng, threat, bias) }); have.push(id);
  }
}
// Neu würfeln einer Eigenschaft (Schmiedin)
function rerollEffect(rng, it, idx, threat) {
  const base = itemBase(it);
  const have = fixedEffects(it).map((f) => f.e).concat(it.effects.filter((e, i) => i !== idx).map((e) => e.id));
  const cur = it.effects[idx] && it.effects[idx].id;
  let id = pickEffect(rng, it, base, have.concat(cur ? [cur] : []));
  if (!id) { const pool = effectPool(it.kind, base).filter((x) => !have.includes(x) && x !== cur); if (!pool.length) return false; id = rng.pick(pool); }
  it.effects[idx] = { id, t: rollTier(rng, threat, (RARITY[it.rarity] || RARITY[0]).tierBias) };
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
function itemDesc(it) { const b = itemBase(it); return b ? (ARMOR_KINDS.includes(it.kind) ? ((b.pieces[it.kind] && b.pieces[it.kind].desc) || b.desc || '') : (b.desc || '')) : ''; }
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
function talismanValue(it) { const d = DB.talismans[it.ref]; return d ? d.tiers[clamp(it.tier || 1, 1, 3) - 1] : 0; }
function talismanText(it) { const d = DB.talismans[it.ref]; return d ? d.name + ' ' + ROMAN[clamp(it.tier || 1, 1, 3) - 1] + ': ' + d.desc.replace('{v}', fmtVal(talismanValue(it))) : '?'; }
// Ausführliche Infos zu einem Effekt (für Oberflächen): {id, name, roman, tier, val, text, full, cat, catName, col, sym, unique, fixed}
function effectInfo(e) {
  const d = DB.effects[e.id]; if (!d) return null;
  const v = effectValue(e), c = EFFECT_CATS[d.cat] || EFFECT_CATS.angriff;
  return { id: d.id, name: d.name, roman: e.v == null ? ROMAN[(e.t || 1) - 1] : '', tier: e.v == null ? (e.t || 1) : 0, val: v, text: d.desc.replace('{v}', fmtVal(v)), full: effectText(e), cat: d.cat, catName: c.name, col: c.col, sym: c.sym, unique: !!d.uniqueOnly, fixed: e.v != null };
}
// HTML-Zeile eines Effekts (nur Inline-Stile): Kategorie-Symbol, Name, Stufenpunkte, Text
function effectHTML(e) {
  const f = effectInfo(e); if (!f) return '?';
  const pips = f.tier ? ' <span style="letter-spacing:1px;color:' + f.col + '">' + '●'.repeat(f.tier) + '<span style="opacity:.3">' + '●'.repeat(3 - f.tier) + '</span></span>' : '';
  return `<span style="color:${f.col}">${f.sym}</span> <b style="color:${f.unique || f.fixed ? '#ffcf70' : '#fff'}">${f.name}${f.roman ? ' ' + f.roman : ''}</b>${pips}<br><span style="opacity:.85">${f.text}</span>`;
}
function enchantInfo(en) {
  const d = DB.enchants[en.id]; if (!d) return null;
  const c = EFFECT_CATS[d.cat] || EFFECT_CATS.artefakt;
  return { id: d.id, name: d.name, roman: ROMAN[en.t - 1], tier: en.t, val: enchantValue(en), text: d.desc.replace('{v}', fmtVal(enchantValue(en))), full: enchantText(en), gear: d.gear, col: d.col || c.col, sym: c.sym, cat: d.cat };
}
// Alle Wirkungszeilen eines Gegenstands: [{type:'fixed'|'fx'|'ench'|'tal'|'set', text, col, sym, info}]
function itemFxLines(it) {
  const out = [];
  for (const f of fixedEffects(it)) { const i = effectInfo({ id: f.e, v: f.v }); if (i) out.push({ type: 'fixed', text: i.full, col: '#ffcf70', sym: '★', info: i }); }
  for (const e of it.effects || []) { const i = effectInfo(e); if (i) out.push({ type: 'fx', text: i.full, col: i.col, sym: i.sym, info: i }); }
  for (const en of it.enchants || []) { const i = enchantInfo(en); if (i) out.push({ type: 'ench', text: i.full, col: '#d8b4ff', sym: '✧', info: i }); }
  if (it.kind === 'talisman') out.push({ type: 'tal', text: talismanText(it), col: (DB.talismans[it.ref] || {}).col || '#ffd060', sym: '❖' });
  if (ARMOR_KINDS.includes(it.kind)) { const set = DB.sets[it.ref]; if (set) for (const n of [2, 4]) { const b = set['bonus' + n]; if (b) out.push({ type: 'set', text: `(${n}) ${b.desc}`, col: '#9fdfa0', sym: '❂', need: n, set: set.id }); } }
  return out;
}
// Klartext-Zusammenfassung eines Gegenstands (Protokolle, Tests, Rückfall-Tooltip)
function itemText(it) {
  const R0 = RARITY[it.rarity] || RARITY[0], st = itemStats(it), L = [];
  L.push(itemName(it) + ' (' + R0.name + ' · ' + (KIND_NAME[it.kind] || it.kind) + (it.rift ? ' · Rissgeschmiedet' : '') + ')');
  if (it.kind === 'melee' || it.kind === 'ranged') L.push('Macht ' + itemPower(it) + ' · Schaden ' + Math.round(st.dmg) + ' · ca. ' + Math.round(st.dps) + ' Schaden/s');
  else if (ARMOR_KINDS.includes(it.kind)) L.push('Macht ' + itemPower(it) + ' · Rüstung ' + st.armor + ' · Leben +' + st.hp);
  else if (it.kind === 'artifact') L.push('Stufe ' + ROMAN[(it.tier || 1) - 1] + ' · ' + (st.cost || 0) + ' Essenz · ' + (st.cd || 0) + ' s');
  for (const l of itemFxLines(it)) L.push(l.sym + ' ' + l.text);
  return L.join('\n');
}
// Vergleichswert (Sortierung, Empfehlungen): Macht, Seltenheit, Effekt-/Runenstufen
function itemScore(it) {
  let s = itemPower(it) * 10 + (it.rarity || 0) * 12 + (it.rift ? 8 : 0);
  for (const e of it.effects || []) s += 4 + (e.t || 1) * 3;
  for (const en of it.enchants || []) s += 3 + (en.t || 1) * 3;
  s += fixedEffects(it).length * 10;
  if (it.kind === 'artifact' || it.kind === 'talisman') s += (it.tier || 1) * 8;
  return Math.round(s);
}
function itemSalvage(it) {
  const g = Math.round((10 + itemPower(it) * 2) * (1 + it.rarity * 0.9) * (it.kind === 'book' ? 0.5 : 1));
  const s = (it.rarity >= 2 ? 1 : 0) + (it.rarity === 3 ? 2 : 0) + (it.rift ? 1 : 0) + (it.enchants.length ? 1 : 0);
  return { gold: g, shards: s };
}
function itemPrice(it) { return Math.round((60 + itemPower(it) * 8) * (1 + it.rarity * 1.1) * (1 + (it.effects ? it.effects.length : 0) * 0.08)); }
function enchantCost(it, en) { // Runenpunkte für Stufe en.t
  const base = [1, 2, 3][en.t - 1];
  return base + (it.rarity >= 2 ? 1 : 0) + (it.rarity === 3 ? 1 : 0);
}

// Basiswerte (Schaden, Rüstung …). Bestehende Felder bleiben, zusätzliche Felder für Oberflächen.
function itemStats(it) {
  const pm = powerMult(itemPower(it)), b = itemBase(it) || {};
  if (it.kind === 'melee') {
    const fam = typeof MELEE_FAM !== 'undefined' ? MELEE_FAM[b.fam] : null, combo = (b.combo || (fam && fam.combo) || [{ m: 1, t: 0.4 }]);
    const dmg = (b.dmg || 10) * pm, cyc = combo.reduce((a, s) => a + (s.t || 0.4), 0) / (b.speed || 1), sum = combo.reduce((a, s) => a + (s.m || 1), 0);
    return { dmg, speed: b.speed || 1, range: b.range, arc: b.arc, crit: b.crit || 0, knock: b.knock || 0, dps: dmg * sum / Math.max(0.2, cyc), combo: combo.length };
  }
  if (it.kind === 'ranged') {
    const dmg = (b.dmg || 9) * pm, cyc = (b.charge || 0) + (b.reload || 0) + 0.2;
    return { dmg, speed: b.speed, pierce: b.pierce || 0, shots: b.shots || 1, charge: b.charge || 0, reload: b.reload || 0, dps: dmg * (b.shots || 1) / cyc };
  }
  if (ARMOR_KINDS.includes(it.kind)) {
    const share = { helm: 0.2, chest: 0.4, legs: 0.25, boots: 0.15 }[it.kind];
    const base = b.base || {};
    return { armor: Math.round((6 + itemPower(it) * 1.4) * share * (1 + (base.red || 0.15) * 3)), hp: Math.round((base.hp || 10) * share * pm), share, speed: base.speed || 0 };
  }
  if (it.kind === 'artifact') return { dmg: 16 * pm * (1 + ((it.tier || 1) - 1) * 0.3), cost: b.cost, cd: b.cd, tier: it.tier || 1 };
  if (it.kind === 'talisman') return { tier: it.tier || 1, value: talismanValue(it) };
  if (it.kind === 'book') return { gear: b.gear, tiers: b.tiers };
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
    // zusätzliche Werte (über EFX-Systemhooks wirksam): Schaden gegen Elite/Boss, allgemeiner Schaden, Heilungsbonus
    dmgElite: 0, dmgAll: 0, healMul: 0,
    hooks: Object.fromEntries(HOOK_NAMES.map((h) => [h, []])), flags: {}, sets: {},
    fx: {}, ench: {}, tal: {}, // Summen je Effekt-/Verzauberungs-/Talisman-ID (für Laufzeit-Abfragen)
  };
}
function addImplHooks(S, impl, val, src) {
  for (const h of HOOK_NAMES) if (impl[h]) S.hooks[h].push({ fn: impl[h], v: val, src, id: impl.id });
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
      S.fx[d.id] = (S.fx[d.id] || 0) + v;
      if (d.stat) d.stat(S, v);
      addImplHooks(S, d, v, itemName(it));
    }
    for (const en of it.enchants) {
      const d = DB.enchants[en.id]; if (!d) continue;
      const v = enchantValue(en);
      S.ench[d.id] = (S.ench[d.id] || 0) + v;
      if (d.stat) d.stat(S, v);
      addImplHooks(S, d, v, d.name);
    }
  }
  // Talismane
  for (let i = 0; i < 3; i++) {
    const it = eq['tal' + i]; if (!it) continue;
    const d = DB.talismans[it.ref]; if (!d) continue;
    const v = talismanValue(it);
    S.tal[d.id] = (S.tal[d.id] || 0) + v;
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
  S.statusRes = clamp(S.statusRes, 0, 0.8);
  S.potionCdMult = clamp(S.potionCdMult, 0.25, 2);
  S.rollCd = Math.max(0.25, S.rollCd);
  const pw = SLOT_KINDS.map((k) => eq[k]).filter(Boolean);
  S.gearPower = pw.length ? Math.round(pw.reduce((a, it) => a + itemPower(it), 0) / 6 + (6 - pw.length) * 0) : 1;
  // Systemhooks der Effekt-Laufzeit (Markierung, Elite-Schaden, Erfahrung, Todesschutz, Buff-Schicht)
  EFX.attach(S);
  return S;
}
function xpForLevel(l) { return Math.round(80 + l * 50 + l * l * 3); }
// Hooks auslösen: ctx wird an alle Implementierungen gereicht.
// ctx.v = Stärke, ctx.from = Quelle (Name), ctx.id = Effekt-/Verzauberungs-ID, ctx.p = Spieler (immer gesetzt).
// ctx.src bleibt unverändert (bei onHit/onKill/onHurt die angreifende Entität).
function fireHooks(S, name, ctx) {
  const L = S && S.hooks[name]; if (!L || !L.length) return ctx;
  if (!ctx.p) ctx.p = G.player;
  for (let i = 0; i < L.length; i++) { const h = L[i]; ctx.v = h.v; ctx.from = h.src; ctx.id = h.id; try { h.fn(ctx); } catch (e) { if (!fireHooks.warned) { console.warn('Hook-Fehler', name, h.src, e); fireHooks.warned = true; } } }
  return ctx;
}

// =====================================================================================================
// Effekt-Laufzeit (EFX) – gemeinsame Werkzeuge für Effekte, Verzauberungen, Talismane, Set-Boni, Artefakte.
// Wird über einen unsichtbaren Host (Entität im Run) aktualisiert und gezeichnet. Alles läuft in Spielzeit.
//   EFX.chance(pct)                       Zufall in Prozent
//   EFX.atk(c)                            true, wenn ctx ein direkter Nah-/Fernkampftreffer ist (keine Procs → keine Endlosschleifen)
//   EFX.cd(key, s)                        Abklingzeit: true, wenn bereit (setzt dann s Sekunden)
//   EFX.every(key, n)                     Zähler: true bei jedem n-ten Aufruf
//   EFX.wait(t, fn)                       verzögerte Aktion (Spielzeit, run-gebunden)
//   EFX.buff(id, dur, mods, o)            zeitlicher Spielerbonus: mods {speed, atkSpeed, melee, ranged, artifact, crit, critMult, red, evade, lifesteal, regen, essRegen, thorns, knock, dmgAll}
//                                         o: {name, icon, col, stack:max, add:true}; erscheint als Zustand im HUD
//   EFX.status(e, name, t, v)             Zustand mit Spieler-Dauerbonus (S.statusDur)
//   EFX.heal(n) / EFX.healPct(f)          Heilung (S.healMul) mit Leuchtpartikeln
//   EFX.shield(f, t)                      Schild = f × max. Leben
//   EFX.wdmg(kind)                        aktueller Waffenschaden ('melee'|'ranged'|'artifact')
//   EFX.area(x, z, r, dmg, o)             Schaden an Gegnern im Umkreis (kind 'proc'), liefert Liste
//   EFX.nova(x, y, z, r, dmg, o)          Ring-Explosion mit Partikeln + Licht
//   EFX.strike(x, y, z, dmg, o)           Blitzeinschlag vom Himmel
//   EFX.beam(x, y, z, dmg, o)             Lichtsäule
//   EFX.pull(x, z, r, k)                  Sog: zieht Gegner zum Punkt
//   EFX.orbit(o)                          Orbitale um den Spieler (Klingen, Seelen …)
//   EFX.mesh(id, x, y, z, o)              kurzlebiges Modell (Totenkopf, Eisdorn, Ranken …)
//   EFX.bolt(x, y, z, target, dmg, o)     zielsuchendes Geschoss (optional mit Modell)
//   EFX.spikes(x, z, ang, n, dmg, o)      Reihe aus Eisdornen/Erdspitzen
//   EFX.root(e, t, kind)                  Gegner festhalten (Ranken/Ketten/Eis-Optik)
// =====================================================================================================
const BUFF_KEYS = ['speed', 'atkSpeed', 'melee', 'ranged', 'artifact', 'crit', 'critMult', 'red', 'evade', 'lifesteal', 'regen', 'essRegen', 'thorns', 'knock', 'dmgAll'];
class EffectHost extends Entity {
  constructor() { super({ team: TEAM.NEUTRAL, hp: 1e9, radius: 0.01, height: 8 }); this.invuln = 1e12; this.targetable = false; this.solid = false; this.isFxHost = true; this.noGrav = true; }
  update(dt) { const p = G.player; if (p) { this.x = p.x; this.y = p.y - 2; this.z = p.z; } EFX.update(dt); }
  draw(R) { EFX.draw(R); }
}
const EFX = {
  run: null, host: null, S: null, base: {}, add: {}, buffs: {}, later: [], orbs: [], vis: [], roots: [], bolts: [], cds: {}, counts: {}, used: {}, budget: 60, t: 0,
  _sys: null,
  // ---- Verwaltung ----
  attach(S) {
    if (!this._sys) this._sys = {
      tick: { fn: (c) => EFX.sysTick(c), v: 0, src: 'System', id: '_sys' },
      hit: { fn: (c) => EFX.sysHit(c), v: 0, src: 'System', id: '_sys' },
      kill: { fn: (c) => EFX.sysKill(c), v: 0, src: 'System', id: '_sys' },
      hurt: { fn: (c) => EFX.sysHurt(c), v: 0, src: 'System', id: '_sys' },
    };
    S.hooks.onTick.unshift(this._sys.tick);
    S.hooks.onHit.unshift(this._sys.hit);
    S.hooks.onKill.unshift(this._sys.kill);
    S.hooks.onHurt.push(this._sys.hurt); // zuletzt: Todesschutz nach allen Reduktionen
  },
  ensure() {
    const run = G.run; if (!run || !G.player) return false;
    if (this.run !== run) {
      this.run = run; this.reset();
      this.host = new EffectHost(); run.entities.push(this.host);
      const S = G.stats; if (S) fireHooks(S, 'onEnter', { G, p: G.player, run });
    } else if (!this.host || this.host.remove || !run.entities.includes(this.host)) { this.host = new EffectHost(); run.entities.push(this.host); }
    return true;
  },
  reset() { this.buffs = {}; this.later = []; this.orbs = []; this.vis = []; this.roots = []; this.bolts = []; this.cds = {}; this.counts = {}; this.used = {}; this.S = null; },
  // ---- Systemhooks ----
  sysTick(c) { this.ensure(); },
  sysHit(c) {
    const S = G.stats, t = c.target; if (!S || !t) return;
    let m = 1 + S.dmgAll;
    if (S.dmgElite && (t.elite || t.boss || t.isLeader)) m *= 1 + S.dmgElite;
    const mk = t.status && t.status.mark; if (mk && mk.t > 0) m *= 1 + mk.v;
    c.dmg *= m;
  },
  sysKill(c) {
    const S = G.stats, t = c.target; if (!S || !t) return;
    if (S.xp > 0 && G.run && G.run.addXP && t.type && !t.noDrops) G.run.addXP(Math.round((t.type.xp || 0) * S.xp * (t.elite ? 3 : 1)));
    this.counts._kills = (this.counts._kills || 0) + 1;
  },
  sysHurt(c) {
    const S = G.stats, p = c.target; if (!S || !p || !p.isPlayer || c.dmg < p.hp) return;
    const L = S.flags.cheatDeath; if (!L || !L.length) return;
    for (const cd of L) {
      if (this.used[cd.id]) continue;
      this.used[cd.id] = true; c.dmg = Math.max(0, p.hp - 1);
      p.invuln = Math.max(p.invuln, 1.5); this.healPct(cd.heal || 0.3);
      FXK.explosion(p.x, p.y + 0.5, p.z, 2.5, cd.col || [1, 0.7, 0.3]); FXK.levelUp(p.x, p.y, p.z);
      UI.toast((cd.name || 'Todesschutz') + ': Du trotzt dem Tod!', 'gold'); AUDIO.play('levelUp', 0.8);
      for (const e of enemiesNear(p.x, p.z, 4)) { const d = Math.hypot(e.x - p.x, e.z - p.z) || 1; e.kx += (e.x - p.x) / d * 10; e.kz += (e.z - p.z) / d * 10; }
      break;
    }
  },
  // ---- Hilfen ----
  chance(pct) { return rnd() < pct / 100; },
  atk(c) { return c.kind === 'melee' || c.kind === 'ranged'; },
  cd(key, s) { const t = G.time; if ((this.cds[key] ?? -1e9) > t) return false; this.cds[key] = t + s; return true; },
  ready(key) { return (this.cds[key] ?? -1e9) <= G.time; },
  every(key, n) { const k = (this.counts[key] = (this.counts[key] || 0) + 1); if (k >= n) { this.counts[key] = 0; return true; } return false; },
  wait(t, fn) { this.later.push({ t, fn }); },
  spend() { if (this.budget <= 0) return false; this.budget--; return true; },
  wdmg(kind = 'melee') {
    const prof = G.profile, S = G.stats || {}; if (!prof) return 10;
    const it = prof.equip[kind === 'ranged' ? 'ranged' : 'melee'];
    const base = it ? itemStats(it).dmg : 6;
    return base * (1 + (kind === 'ranged' ? S.ranged || 0 : kind === 'artifact' ? S.artifact || 0 : S.melee || 0));
  },
  buff(id, dur, mods, o = {}) {
    const key = 'fx_' + id;
    if (!STATUS[key]) STATUS[key] = { name: o.name || id, col: o.col || [1, 0.85, 0.4], bad: false, icon: o.icon || '✦' };
    const b = this.buffs[id];
    if (b) { b.t = Math.max(b.t, dur); if (o.stack) b.stacks = Math.min(o.stack, b.stacks + 1); else b.mods = mods; }
    else this.buffs[id] = { t: dur, mods, stacks: 1 };
    return this.buffs[id];
  },
  hasBuff(id) { return !!this.buffs[id]; },
  stacks(id) { return this.buffs[id] ? this.buffs[id].stacks : 0; },
  status(e, name, t, v = 1) { const S = G.stats; if (!e || !e.alive) return; e.addStatus(name, t * (1 + (S ? S.statusDur || 0 : 0)), v, G.player); },
  heal(n, quiet) {
    const p = G.player; if (!p || !p.alive || n <= 0) return 0;
    const S = G.stats; const d = p.heal(n * (1 + (S ? S.healMul || 0 : 0)));
    if (d > 0 && !quiet) FX.burst(p.x, p.y + 1, p.z, Math.min(10, 3 + d / 8), { speed: 1.2, life: 0.8, size: 0.14, col: [0.5, 1, 0.55], col2: [1, 1, 1], grav: -2, drag: 1.5, shape: 0, up: 1, spread: 0.3 });
    return d;
  },
  healPct(f, quiet) { const p = G.player; return p ? this.heal(p.maxHp * f, quiet) : 0; },
  shield(f, t = 4) { const p = G.player; if (!p || !p.alive) return; p.addStatus('shield', t, p.maxHp * f); AUDIO.play('shield', 0.5); this.shieldFlash = 0.5; },
  area(x, z, r, dmg, o = {}) {
    const out = []; if (!G.run || !this.spend()) return out;
    for (const e of enemiesNear(x, z, r)) {
      if (o.skip && o.skip.includes(e)) continue;
      const d = Math.hypot(e.x - x, e.z - z) || 1;
      dealDamage(e, dmg, { src: G.player, kind: o.kind || 'proc', knock: o.knock || 0, kx: (e.x - x) / d, kz: (e.z - z) / d, status: o.status, color: o.color, crit: o.crit, noHooks: !!o.noHooks });
      out.push(e);
    }
    return out;
  },
  nova(x, y, z, r, dmg, o = {}) {
    const c = o.col || [1, 0.7, 0.3], c2 = o.col2 || [c[0] * 0.6, c[1] * 0.4, c[2] * 0.4];
    FX.ring(x, y + 0.25, z, 0.4, 28, { out: r * 3.2, life: 0.42, size: 0.3, col: c, col2: c2, drag: 2.5 });
    FX.ring(x, y + 0.6, z, 0.3, 16, { out: r * 2.2, vy: 1.5, life: 0.55, size: 0.2, col: [1, 1, 1], col2: c, drag: 2 });
    FX.add({ x, y: y + 0.4, z, life: 0.22, size: r * 1.3, size2: r * 0.3, col: c, a: 0.9 });
    if (G.run) G.run.dynLights.push([x, y + 1, z, r * 2.5, c[0] * 2.5, c[1] * 2.5, c[2] * 2.5]);
    this.decal(x, y, z, r, c, 0.45, 4);
    if (o.sound !== false) AUDIO.play(o.sound || 'magic', 0.55);
    return dmg > 0 ? this.area(x, z, r, dmg, o) : [];
  },
  strike(x, y, z, dmg, o = {}) {
    const c = o.col || [0.75, 0.88, 1];
    FXK.lightning(x + rnd.range(-0.6, 0.6), y + 9, z + rnd.range(-0.6, 0.6), x, y + 0.2, z, c);
    FXK.lightning(x + rnd.range(-1, 1), y + 7, z + rnd.range(-1, 1), x, y + 0.2, z, [1, 1, 1]);
    FX.burst(x, y + 0.3, z, 16, { speed: 5, life: 0.4, size: 0.16, col: [1, 1, 1], col2: c, grav: 6, drag: 2, shape: 0, up: 0.7 });
    FX.ring(x, y + 0.2, z, 0.3, 18, { out: (o.r || 2) * 3, life: 0.35, size: 0.22, col: c });
    if (G.run) G.run.dynLights.push([x, y + 2, z, 9, c[0] * 4, c[1] * 4, c[2] * 4.5]);
    if (G.R && G.R.post) G.R.post.flash = Math.max(G.R.post.flash || 0, 0.15);
    this.decal(x, y, z, o.r || 2, c, 0.6, 1);
    AUDIO.play('thunder', 0.45); AUDIO.play('zap', 0.6);
    return this.area(x, z, o.r || 2, dmg, Object.assign({ status: [['shock', 2.5, 1]], color: '#c8e0ff' }, o));
  },
  beam(x, y, z, dmg, o = {}) {
    const c = o.col || [1, 0.9, 0.5];
    this.mesh('fx_lichtsaeule', x, y, z, { life: 0.7, s0: [1.2, 1, 1.2], s1: [0.05, 1.1, 0.05], col: c, em: 2.2, ease: 1 });
    FX.burst(x, y + 0.3, z, 20, { speed: 3, life: 0.8, size: 0.2, col: [1, 1, 0.9], col2: c, grav: -3, drag: 1.5, shape: 0, up: 1 });
    if (G.run) G.run.dynLights.push([x, y + 3, z, 10, c[0] * 4, c[1] * 4, c[2] * 4]);
    this.decal(x, y, z, o.r || 2.2, c, 0.7, 5);
    AUDIO.play('bell', 0.5); AUDIO.play('magic', 0.5);
    return this.area(x, z, o.r || 2.2, dmg, o);
  },
  pull(x, z, r, k = 10) {
    for (const e of enemiesNear(x, z, r)) { if (e.boss) continue; const dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz) || 1; if (d < 0.6) continue; const f = k * (1 - (e.knockRes || 0)) * Math.min(1, d / 2); e.kx += dx / d * f; e.kz += dz / d * f; }
  },
  decal(x, y, z, r, c, a = 0.6, type = 4, life = 0.5) { this.vis.push({ decal: true, x, y, z, r, c, a, type, t: 0, life }); },
  // Kurzlebiges Modell. o: {life, s0, s1 (Skalierung Anfang/Ende), ry, spin, rise, col, em, alpha, follow (Entität), yOff, rx, rz, pop}
  mesh(id, x, y, z, o = {}) {
    if (this.vis.length > 160) this.vis.shift();
    const v = Object.assign({ id, x, y, z, t: 0, life: 1, s0: 1, s1: 1, ry: rnd() * TAU, spin: 0, rise: 0, col: [1, 1, 1], em: 0, alpha: 1, rx: 0, rz: 0, pop: 0.12 }, o);
    this.vis.push(v); return v;
  },
  // Orbitale um den Spieler. o: {id, mesh, n, r, h, speed, life, dmg, hitR, tick, col, em, scale, onHit(e), trail}
  orbit(o) {
    const old = this.orbs.find((q) => q.id === o.id);
    if (old) { old.life = Math.max(old.life - old.t, o.life || 4); old.t = 0; old.dmg = o.dmg ?? old.dmg; return old; }
    const q = Object.assign({ n: 3, r: 1.6, h: 1.0, speed: 4, life: 4, t: 0, dmg: 0, hitR: 0.7, tick: 0.45, col: [0.7, 0.9, 1], em: 1.2, scale: 1, hits: new Map(), a0: rnd() * TAU }, o);
    this.orbs.push(q); return q;
  },
  // Zielsuchendes Geschoss mit Spur (optional eigenes Modell statt Kugel)
  bolt(x, y, z, target, dmg, o = {}) {
    if (!G.run || !target) return null;
    const dx = target.x - x, dy = target.y + (target.height || 1) * 0.5 - y, dz = target.z - z, L = Math.hypot(dx, dy, dz) || 1, sp = o.speed || 14;
    const pr = spawnProjectile({ x, y, z, vx: dx / L * sp, vy: dy / L * sp, vz: dz / L * sp, team: TEAM.HERO, dmg, src: G.player, kind: 'orb', dmgKind: o.kind || 'proc', homing: o.homing ?? 4, life: o.life || 2.5, trail: o.col || [0.6, 0.9, 1], size: o.size || 0.22, scale: o.mesh ? 0.0001 : 1, pierce: o.pierce || 0, status: o.status, knock: o.knock || 1, light: o.light, onHit: o.onHit, onEnd: o.onEnd });
    if (o.mesh) this.bolts.push({ p: pr, mesh: o.mesh, col: o.mcol || [1, 1, 1], em: o.em ?? 1.2, s: o.ms || 1, spin: o.spin || 0 });
    return pr;
  },
  spikes(x, z, ang, n, dmg, o = {}) {
    const p = G.player; if (!p || !G.run) return;
    const fx = Math.sin(ang), fz = Math.cos(ang), hit = new Set(), w = G.run.world;
    for (let i = 1; i <= n; i++) {
      this.wait(i * 0.05, () => {
        if (!G.run || G.run.world !== w) return;
        const px = x + fx * i * (o.step || 1.1) + rnd.range(-0.25, 0.25), pz = z + fz * i * (o.step || 1.1) + rnd.range(-0.25, 0.25);
        const gy = w.groundAt(px, pz, p.y + 3);
        if (Math.abs(gy - p.y) > 3) return;
        this.mesh(o.mesh || 'fx_eisdorn', px, gy - 0.1, pz, { life: o.life || 1.1, s0: 0.2, s1: (o.size || 1) * rnd.range(0.85, 1.15), pop: 0.1, sink: 0.3, col: o.col || [1, 1, 1], em: o.em ?? 0.35 });
        FX.burst(px, gy + 0.2, pz, 5, { speed: 2.5, life: 0.5, size: 0.12, col: o.pcol || [0.8, 0.95, 1], grav: 8, drag: 1, shape: 0, up: 1 });
        for (const e of enemiesNear(px, pz, 1.0)) { if (hit.has(e.id)) continue; hit.add(e.id); dealDamage(e, dmg, { src: p, kind: 'proc', knock: 2, kx: fx, kz: fz, status: o.status, color: o.color }); if (o.onHit) o.onHit(e); }
      });
    }
    AUDIO.play(o.sound || 'ice', 0.6);
  },
  // Gegner festhalten (Zustand 'chained') mit Optik: kind 'ranke' | 'kette' | 'eis'
  root(e, t, kind = 'ranke') {
    if (!e || !e.alive) return;
    const S = G.stats; t *= 1 + (S ? S.statusDur || 0 : 0);
    e.addStatus(kind === 'eis' ? 'freeze' : 'chained', t, 1, G.player);
    const old = this.roots.find((r) => r.e === e && r.kind === kind);
    if (old) { old.life = Math.max(old.life, old.t + t); return; }
    this.roots.push({ e, kind, t: 0, life: t, ry: rnd() * TAU });
  },
  // ---- Laufzeit ----
  update(dt) {
    const p = G.player, run = G.run; if (!p || !run) return;
    this.budget = 60; this.t += dt;
    // Verzögerte Aktionen
    if (this.later.length) {
      const L = this.later; this.later = [];
      for (const a of L) { a.t -= dt; if (a.t <= 0) { try { a.fn(); } catch (e) { console.warn('EFX', e); } } else this.later.push(a); }
    }
    // Buffs (inkl. HUD-Spiegel als Zustand)
    for (const k in this.buffs) {
      const b = this.buffs[k]; b.t -= dt;
      const key = 'fx_' + k;
      if (b.t <= 0) { delete this.buffs[k]; delete p.status[key]; continue; }
      const s = p.status[key]; if (s) { s.t = b.t; s.v = b.stacks; } else p.status[key] = { t: b.t, v: b.stacks, src: null, tick: 0 };
    }
    this.applyBuffs();
    const S = G.stats;
    // Frost-Widerstand: Verlangsamung/Einfrieren schneller abschütteln
    if (S && S.frostRes > 0) for (const k of ['slow', 'freeze']) { const s = p.status[k]; if (s) s.t -= dt * S.frostRes * 1.5; }
    // Blutung (Schaden über Zeit) und Markierungs-Funken
    for (const e of run.entities) {
      if (!e.alive || !e.status) continue;
      const b = e.status.bleed;
      if (b && b.t > 0) {
        b.acc = (b.acc || 0) + dt;
        if (b.acc >= 0.5) { b.acc -= 0.5; dealDamage(e, b.v * 0.5, { src: b.src && b.src.alive !== undefined ? b.src : null, kind: 'bleed', noKnock: true, noHooks: true, color: '#ff5060' }); }
        if (rnd() < dt * 9) FX.add({ x: e.x + rnd.range(-0.25, 0.25), y: e.y + rnd.range(0.4, e.height * 0.9), z: e.z + rnd.range(-0.25, 0.25), vy: -1, life: 0.6, size: 0.09, col: [0.75, 0.05, 0.1], add: false, a: 0.9, grav: 9, shape: 0 });
      }
    }
    // Orbitale
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const q = this.orbs[i]; q.t += dt;
      if (q.t >= q.life) { this.orbs.splice(i, 1); for (let k = 0; k < q.n; k++) { const a = q.a0 + q.t * q.speed + k / q.n * TAU; FXK.sparkle(p.x + Math.cos(a) * q.r, p.y + q.h, p.z + Math.sin(a) * q.r, q.col, 4); } continue; }
      if (q.dmg > 0) {
        for (let k = 0; k < q.n; k++) {
          const a = q.a0 + q.t * q.speed + k / q.n * TAU, ox = p.x + Math.cos(a) * q.r, oz = p.z + Math.sin(a) * q.r;
          for (const e of enemiesNear(ox, oz, q.hitR)) {
            const last = q.hits.get(e.id) || -9; if (q.t - last < q.tick) continue;
            q.hits.set(e.id, q.t);
            dealDamage(e, q.dmg, { src: p, kind: 'proc', knock: 1.5, kx: Math.cos(a + Math.PI / 2), kz: Math.sin(a + Math.PI / 2), color: q.color });
            FXK.hit(e.x, e.y + e.height * 0.6, e.z, q.col);
            if (q.onHit) q.onHit(e);
          }
          if (q.trail && rnd() < dt * 30) FX.add({ x: ox, y: p.y + q.h, z: oz, life: 0.3, size: 0.16, size2: 0.02, col: q.col, a: 0.8, shape: 1 });
        }
      }
    }
    // Kurzlebige Modelle / Bodenmarken
    if (this.vis.length) { let j = 0; for (const v of this.vis) { v.t += dt; if (v.follow && v.follow.alive) { v.x = v.follow.x; v.z = v.follow.z; v.y = v.follow.y + (v.yOff || 0); } if (v.t < v.life) this.vis[j++] = v; } this.vis.length = j; }
    // Festhalten
    if (this.roots.length) { let j = 0; for (const r of this.roots) { r.t += dt; if (r.t < r.life && r.e.alive) this.roots[j++] = r; else if (r.e.alive) FX.burst(r.e.x, r.e.y + 0.4, r.e.z, 8, { speed: 2, life: 0.5, size: 0.12, col: r.kind === 'eis' ? [0.8, 0.95, 1] : r.kind === 'kette' ? [0.7, 0.7, 0.75] : [0.4, 0.6, 0.25], grav: 8, shape: 0, add: r.kind === 'eis' }); } this.roots.length = j; }
    if (this.bolts.length) this.bolts = this.bolts.filter((b) => b.p.alive);
    if (this.shieldFlash > 0) this.shieldFlash -= dt;
  },
  applyBuffs() {
    const S = G.stats; if (!S) return;
    if (S !== this.S) { this.S = S; this.base = {}; for (const k of BUFF_KEYS) this.base[k] = S[k] || 0; }
    const add = this.add; for (const k of BUFF_KEYS) add[k] = 0;
    for (const id in this.buffs) { const b = this.buffs[id]; for (const m in b.mods) if (m in add) add[m] += b.mods[m] * b.stacks; }
    const B = this.base;
    for (const k of BUFF_KEYS) S[k] = k === 'speed' ? B.speed * (1 + add.speed) : B[k] + add[k];
    S.red = clamp(S.red, 0, 0.85); S.evade = clamp(S.evade, 0, 0.75); S.crit = clamp(S.crit, 0, 0.95);
  },
  draw(R) {
    const p = G.player; if (!p) return;
    const t = G.time, m = R.tmpM;
    // Orbitale
    for (const q of this.orbs) {
      const fade = Math.min(1, q.t / 0.25, (q.life - q.t) / 0.35);
      for (let k = 0; k < q.n; k++) {
        const a = q.a0 + q.t * q.speed + k / q.n * TAU, x = p.x + Math.cos(a) * q.r, z = p.z + Math.sin(a) * q.r, y = p.y + q.h + Math.sin(t * 3 + k) * 0.12;
        if (q.mesh) {
          M4.identity(m); M4.translate(m, x, y, z); M4.rotateY(m, -a + (q.face || 0)); if (q.tilt) M4.rotateZ(m, q.tilt); if (q.spinSelf) M4.rotateX(m, t * q.spinSelf);
          const s = q.scale * fade; M4.scale(m, s, s, s);
          R.pushMesh(q.mesh, m, q.col[0] * 1.2 + 0.2, q.col[1] * 1.2 + 0.2, q.col[2] * 1.2 + 0.2, q.em, 0, 1);
        }
        R.pushParticle(x, y, z, 0.5 * q.scale * fade, q.col[0], q.col[1], q.col[2], 0.35, true, 1);
      }
      if (q.dmg > 0) R.pushDecal(p.x, p.y + 0.05, p.z, q.r + 0.3, 4, q.col[0], q.col[1], q.col[2], 0.25 * fade);
    }
    // Kurzlebige Modelle und Bodenmarken
    for (const v of this.vis) {
      const k = v.t / v.life;
      if (v.decal) { R.pushDecal(v.x, v.y + 0.05, v.z, v.r * (0.6 + 0.4 * easeOut(Math.min(1, k * 3))), v.type, v.c[0], v.c[1], v.c[2], v.a * (1 - k), v.type === 1 ? 1 : 0); continue; }
      const pop = v.pop > 0 ? easeOut(Math.min(1, v.t / v.pop)) : 1;
      const sk = v.ease ? easeOut(k) : k;
      const s0 = v.s0, s1 = v.s1;
      const sx = (Array.isArray(s0) ? lerp(s0[0], s1[0], sk) : lerp(s0, s1, sk)) * pop, sy = (Array.isArray(s0) ? lerp(s0[1], s1[1], sk) : lerp(s0, s1, sk)) * pop, sz = (Array.isArray(s0) ? lerp(s0[2], s1[2], sk) : lerp(s0, s1, sk)) * pop;
      const sink = v.sink && k > 0.7 ? (k - 0.7) / 0.3 * v.sink * 3 : 0;
      M4.identity(m); M4.translate(m, v.x, v.y + v.rise * v.t - sink, v.z); M4.rotateY(m, v.ry + v.spin * v.t); if (v.rx) M4.rotateX(m, v.rx); if (v.rz) M4.rotateZ(m, v.rz); M4.scale(m, sx, sy, sz);
      const a = v.fade === false ? v.alpha : v.alpha * (k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1);
      R.pushMesh(v.id, m, v.col[0], v.col[1], v.col[2], v.em, 0, Math.max(0.02, a));
    }
    // Festgehaltene Gegner (Ranken, Ketten, Eis)
    for (const r of this.roots) {
      const e = r.e, k = r.t / r.life, grow = easeOut(Math.min(1, r.t / 0.25)), sc = Math.max(0.7, e.radius * 1.8) * grow * (k > 0.85 ? 1 - (k - 0.85) / 0.15 * 0.6 : 1);
      const id = r.kind === 'eis' ? 'fx_eisblock' : r.kind === 'kette' ? 'fx_kette' : 'fx_ranke';
      M4.identity(m); M4.translate(m, e.x, e.y + (r.kind === 'kette' ? e.height * 0.45 : 0), e.z); M4.rotateY(m, r.ry + (r.kind === 'kette' ? t * 0.8 : 0)); M4.scale(m, sc, r.kind === 'kette' ? sc : sc * Math.max(0.8, e.height / 1.8), sc);
      R.pushMesh(id, m, 1, 1, 1, r.kind === 'eis' ? 0.25 : 0, 0, 1);
      if (r.kind === 'kette') { M4.identity(m); M4.translate(m, e.x, e.y + e.height * 0.2, e.z); M4.rotateY(m, -r.ry - t * 0.6); M4.scale(m, sc * 1.1, sc, sc * 1.1); R.pushMesh(id, m, 1, 1, 1, 0, 0, 1); }
    }
    // Eigene Geschoss-Modelle
    for (const b of this.bolts) {
      const pr = b.p; if (!pr.alive) continue;
      const yaw = Math.atan2(pr.vx, pr.vz), pitch = -Math.atan2(pr.vy, Math.hypot(pr.vx, pr.vz));
      M4.identity(m); M4.translate(m, pr.x, pr.y, pr.z); M4.rotateY(m, yaw); M4.rotateX(m, pitch); if (b.spin) M4.rotateZ(m, t * b.spin); M4.scale(m, b.s, b.s, b.s);
      R.pushMesh(b.mesh, m, b.col[0], b.col[1], b.col[2], b.em, 0, 1);
      R.pushParticle(pr.x, pr.y, pr.z, 0.6 * b.s, pr.trail[0], pr.trail[1], pr.trail[2], 0.5, true, 1);
    }
    // Schild-Platten um den Spieler, solange ein Schild aktiv ist
    const sh = p.status && p.status.shield;
    if (sh && sh.t > 0 && p.alive) {
      const f = Math.min(1, sh.t / 0.4) * (0.75 + 0.25 * Math.sin(t * 4)) + (this.shieldFlash > 0 ? this.shieldFlash : 0);
      for (let k = 0; k < 6; k++) {
        const a = t * 1.3 + k / 6 * TAU, x = p.x + Math.cos(a) * 0.95, z = p.z + Math.sin(a) * 0.95, y = p.y + 0.9 + Math.sin(t * 2 + k * 1.7) * 0.25;
        M4.identity(m); M4.translate(m, x, y, z); M4.rotateY(m, -a + Math.PI / 2); M4.scale(m, 0.85, 0.85, 0.85);
        R.pushMesh('fx_schildplatte', m, 1, 1, 1, 0.6 * f, 0, 1);
      }
      R.pushDecal(p.x, p.y + 0.05, p.z, 1.25, 4, 1, 0.85, 0.4, 0.35 * f);
    }
    // Markierte Gegner: schwebendes Zeichen über dem Kopf
    if (G.run) for (const e of G.run.entities) {
      if (!e.alive || e.team !== TEAM.ENEMY || !e.status) continue;
      const mk = e.status.mark; if (!mk || mk.t <= 0) continue;
      M4.identity(m); M4.translate(m, e.x, e.y + e.height + 0.45 + Math.sin(t * 3 + e.id) * 0.06, e.z); M4.rotateY(m, t * 2); M4.scale(m, 0.5, 0.5, 0.5);
      R.pushMesh('fx_marke', m, 1, 1, 1, 1.0, 0, Math.min(1, mk.t * 2));
    }
  },
};
