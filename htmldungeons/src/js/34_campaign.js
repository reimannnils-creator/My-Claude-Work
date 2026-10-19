// Kampagne: 8 Kapitel à 6 Level (letztes: Boss), Geheimlevel, endloser Splitterriss.

const CHAPTERS = [
  { n: 1, biome: 'auen', name: 'Grünwacht-Auen', sub: 'Wo alles begann', boss: 'dornenwaechter',
    levels: [['Der alte Mühlweg', 'portal', 5, 'Ein ruhiger Weg – bis die ersten Verderbten auftauchen.'], ['Bienenhain', 'befreien', 6, 'Die Imker wurden verschleppt.'], ['Wachturm am Fluss', 'schalter', 7, 'Die Runensäulen halten das Siegel des Turms.'], ['Die Steinkreise', 'sammeln', 7, 'Sternensplitter liegen zwischen uralten Steinen.'], ['Lichtung der Wölfe', 'jagd', 7, 'Ein verderbter Rudelführer terrorisiert die Höfe.'], ['Dornenhain', 'boss', 6, 'Der Hain ist erwacht – und er ist wütend.']] },
  { n: 2, biome: 'nebelforst', name: 'Nebelforst', sub: 'Wo das Licht sich verirrt', boss: 'spinnerin',
    levels: [['Pfad der Irrlichter', 'portal', 7, 'Folge niemals den Lichtern.'], ['Moosgrund', 'kristalle', 7, 'Verderbniskristalle wuchern zwischen den Wurzeln.'], ['Die Spinnenhöhle', 'arena', 6, 'Im Netz zappelt etwas – und es ist groß.'], ['Kräuterhütte', 'befreien', 7, 'Die Kräuterkundigen sitzen in Käfigen.'], ['Der Wurzeltempel', 'verteidigen', 6, 'Halte das Leuchtfeuer im Tempel am Brennen.'], ['Netz der Schatten', 'boss', 6, 'Die Spinnerin wartet in ihrem Netz.']] },
  { n: 3, biome: 'glutschlucht', name: 'Glutschlucht', sub: 'Wo die Sonne brennt', boss: 'sandkoloss',
    levels: [['Staubige Pässe', 'eskorte', 7, 'Ein Händler muss durch die Schlucht.'], ['Die brennende Mine', 'flucht', 8, 'Die Mine stürzt ein!'], ['Knochental', 'kristalle', 7, 'Uralte Knochen und frische Verderbnis.'], ['Sonnentempel', 'schalter', 8, 'Drei Säulen öffnen das Tor der Sonne.'], ['Glutfeld', 'arena', 6, 'Überlebe die Hitze und die Horden.'], ['Herz der Dünen', 'boss', 6, 'Der Sand selbst erhebt sich.']] },
  { n: 4, biome: 'frostgipfel', name: 'Frostgipfel', sub: 'Wo der Atem gefriert', boss: 'eisherold',
    levels: [['Die Eiskante', 'portal', 8, 'Ein schmaler Weg über dem Abgrund.'], ['Verschneites Dorf', 'befreien', 7, 'Das Dorf ist eingefroren – samt Bewohnern.'], ['Gletscherspalten', 'sammeln', 8, 'Sternensplitter im ewigen Eis.'], ['Die Frostfeste', 'verteidigen', 7, 'Die letzte Feste darf nicht fallen.'], ['Heulendes Joch', 'jagd', 7, 'Ein Wolfsfürst führt das Rudel.'], ['Thron aus Eis', 'boss', 6, 'Der Eisherold verkündet das Ende.']] },
  { n: 5, biome: 'moorgrund', name: 'Moorgrund', sub: 'Wo der Boden flüstert', boss: 'moorhexe',
    levels: [['Brackwasserweg', 'eskorte', 7, 'Der Fährmann braucht Begleitschutz.'], ['Pilzhain', 'kristalle', 7, 'Die Pilze glühen – zu hell.'], ['Versunkenes Dorf', 'erkunden', 8, 'Was liegt unter dem Moor?'], ['Hexenmoor', 'schalter', 8, 'Runen im Sumpf halten ein Siegel.'], ['Krötenhügel', 'arena', 6, 'Etwas quakt sehr laut.'], ['Die Moorhexe', 'boss', 6, 'Ihr Kessel brodelt.']] },
  { n: 6, biome: 'kristallhoehlen', name: 'Kristallhöhlen', sub: 'Wo die Steine singen', boss: 'echofresser',
    levels: [['Leuchtende Stollen', 'sammeln', 8, 'Die Splitter leuchten den Weg.'], ['Echohalle', 'flucht', 8, 'Die Halle bricht unter dem Echo zusammen.'], ['Kristallsee', 'befreien', 7, 'Bergleute in Kristallkäfigen.'], ['Die tiefe Mine', 'verteidigen', 7, 'Verteidige das Grubenlicht.'], ['Splitterkammer', 'kristalle', 7, 'Die Quelle der Verderbnis ist nah.'], ['Schlund des Echos', 'boss', 6, 'Der Echofresser hat Hunger.']] },
  { n: 7, biome: 'prismawelt', name: 'Prismawelt', sub: 'Wo alle Farben singen', boss: 'prismadrache',
    levels: [['Ankunft im Prisma', 'erkunden', 8, 'Eine fremde, farbenfrohe Welt.'], ['Schwebende Gärten', 'sammeln', 8, 'Inseln schweben über dem Nichts.'], ['Singende Wiesen', 'schalter', 8, 'Jede Säule singt einen anderen Ton.'], ['Regenbogenbrücken', 'eskorte', 8, 'Ein Prismawesen sucht den Heimweg.'], ['Herz des Lichts', 'verteidigen', 7, 'Das Licht darf nicht erlöschen.'], ['Hort des Prismadrachen', 'boss', 6, 'Er sammelt Licht – und Helden.']] },
  { n: 8, biome: 'aschenzitadelle', name: 'Aschenzitadelle', sub: 'Wo die Königin wartet', boss: 'morvaine',
    levels: [['Vor den Toren', 'arena', 6, 'Das Heer der Asche erwartet dich.'], ['Der Kerkerflügel', 'befreien', 8, 'Hier hält sie die Gefangenen.'], ['Die Feuerschmiede', 'kristalle', 8, 'Hier werden Verderbniskristalle geschmiedet.'], ['Der Thronweg', 'flucht', 8, 'Die Zitadelle stürzt ein!'], ['Zitadellenspitze', 'jagd', 7, 'Ihr General stellt sich dir.'], ['Splitterthron', 'boss', 6, 'Morvaine, die Splitterkönigin.']] },
];
const SECRET_LEVELS = [
  { id: 's1', name: 'Der Pilzkönig', biome: 'nebelforst', obj: 'jagd', rooms: 6, desc: 'Gerüchte über einen riesigen Pilz.', unlock: 'c2l3', boss: null },
  { id: 's2', name: 'Goldgrube', biome: 'glutschlucht', obj: 'sammeln', rooms: 7, desc: 'Eine verlassene Mine voller Gold.', unlock: 'c3l4', event: 'goldregen' },
  { id: 's3', name: 'Arena der Champions', biome: 'aschenzitadelle', obj: 'arena', rooms: 4, desc: 'Nur die Stärksten bestehen.', unlock: 'c4l6' },
  { id: 's4', name: 'Eisiges Labyrinth', biome: 'frostgipfel', obj: 'erkunden', rooms: 10, desc: 'Viele Wege, ein Ausgang.', unlock: 'c5l2' },
  { id: 's5', name: 'Der Sternenschacht', biome: 'kristallhoehlen', obj: 'sammeln', rooms: 8, desc: 'Ein Schacht voller Sternensplitter.', unlock: 'c6l5' },
  { id: 's6', name: 'Der Regenbogenwald', biome: 'prismawelt', obj: 'befreien', rooms: 8, desc: 'Prismawesen in Not.', unlock: 'c7l3' },
];

function campaignLevels() {
  const out = [];
  for (const ch of CHAPTERS) ch.levels.forEach((l, i) => {
    const id = `c${ch.n}l${i + 1}`;
    out.push({ id, chapter: ch.n, idx: i + 1, name: l[0], obj: l[1], rooms: l[2], desc: l[3], biome: ch.biome, boss: l[1] === 'boss' ? ch.boss : null, seed: 1000 + ch.n * 97 + i * 13, baseLevel: (ch.n - 1) * 6 + i + 1 });
  });
  for (const s of SECRET_LEVELS) out.push(Object.assign({ secret: true, chapter: 0, seed: 5000 + s.id.charCodeAt(1) * 17, baseLevel: 8 + parseInt(s.id.slice(1), 10) * 6 }, s));
  return out;
}
const LEVELS = campaignLevels();
const LEVEL_BY_ID = Object.fromEntries(LEVELS.map((l) => [l.id, l]));
function riftSpec(depth) {
  const biomes = BIOME_ORDER.concat(['riss', 'riss']);
  const objs = ['portal', 'kristalle', 'arena', 'sammeln', 'jagd', 'befreien', 'schalter', 'flucht'];
  const r = RNG(77777 + depth * 131);
  const boss = depth % 5 === 0 ? r.pick(Object.keys(BOSS_DEFS).filter((b) => b !== 'morvaine')) : null;
  return { id: 'riss' + depth, rift: true, depth, chapter: Math.min(8, 3 + Math.floor(depth / 2)), name: `Splitterriss – Tiefe ${depth}`, biome: depth % 3 === 0 ? 'riss' : r.pick(biomes), obj: boss ? 'boss' : r.pick(objs), rooms: 5 + Math.min(4, Math.floor(depth / 3)), boss, seed: 90000 + depth * 977, baseLevel: 6 + depth * 3, desc: 'Je tiefer, desto gefährlicher – und lohnender.' };
}
function levelUnlocked(prof, lv) {
  if (lv.rift) return !!prof.progress.done.c1l6;
  if (lv.secret) return !!prof.progress.done[lv.unlock] && !!prof.progress.secrets[lv.id];
  if (lv.id === 'c1l1') return true;
  const i = LEVELS.indexOf(lv), prev = LEVELS[i - 1];
  return !!(prev && prof.progress.done[prev.id]);
}
// Gegnerstufe/Skalierung für eine Mission
function levelScaling(lv, threat) {
  const base = lv.baseLevel + (threat - 1) * 2.2;
  // Schwierigkeit aus den Einstellungen (Entspannt / Normal / Hart)
  const dif = G.settings && G.settings.difficulty === 'easy' ? [0.75, 0.7] : G.settings && G.settings.difficulty === 'hard' ? [1.3, 1.3] : [1, 1];
  return { enemyLevel: base, enemyHp: powerMult(base * 1.25) * (0.95 + threat * 0.06) * dif[0], enemyDmg: Math.pow(1.045, base) * (0.9 + threat * 0.05) * dif[1], lootPower: Math.max(1, Math.round(base * 1.25 + rnd.range(-1, 2))), threatTier: Math.min(20, Math.ceil(threat + lv.baseLevel / 6)) };
}
