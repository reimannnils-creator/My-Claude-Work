// Referenz-Ausgaben aus dem HTML-Prototyp (core.js) für den Vergleich mit den Python-Gegenstücken der Swift-Logik.
// Aufruf: node js_reference.js /home/claude/bv/core.js ../../BetterVok/Resources/Content/content.json > ref.json
const fs = require('fs'), vm = require('vm');
const [,, corePath, contentPath] = process.argv;
const core = fs.readFileSync(corePath, 'utf8').split('\n');
const content = JSON.parse(fs.readFileSync(contentPath, 'utf8'));
const seg = (a, b) => core.slice(a - 1, b).join('\n');           // 1-basierte Zeilen
const code = [seg(6, 8), seg(131, 165), seg(246, 269), seg(271, 323), seg(325, 335)].join('\n');
// keyOf/mondayKey nicht nötig: wir übergeben Wochenschlüssel direkt.
const ctx = { console, Math: Object.create(Math), BOT_NAMES: content.BOT_NAMES, TIERS: content.TIERS,
  S: { p: { name: '' }, st: { xp: 0, streak: 0, promos: 0 }, lg: { tier: 0, week: '', xp: 0, result: null } },
  mondayKey: () => '2026-11-23', save: () => {}, canSpeak: () => true,
  findUnit: () => null, courseCards: () => [], streakNow: () => 0 };
vm.createContext(ctx);
// Pseudo-Zufall für die Lektions-Tests austauschbar machen
let seed = 1;
ctx.__setSeed = s => { seed = s >>> 0; };
ctx.Math.random = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
vm.runInContext(code + '\nglobalThis.__x = { hash, rng, leagueBots, botXp, standings, boardRows, ensureLeague, norm, fold, stripArt, alts, lev, judge, parsePairs, mcOpts, clozeOf, clozeOpts, canBuild, sentTokens, buildLesson, typable, targetOf, shuffle: null };', ctx);
const X = ctx.__x; const out = {};
const names = ['Brombeere', 'Löwenzahn', 'Glühwürmchen', 'Gänseblümchen', 'Nebelkrähe', 'x', '', 'bv|2026-11-23|0'];
out.hash = names.map(n => [n, X.hash(n)]);
out.rng = [1, 2, 123456789, 4294967295, 2166136261].map(s => { const r = X.rng(s); return [s, [...Array(12)].map(() => r())]; });
out.bots = []; for (const tier of [0, 1, 3, 6]) for (const wk of ['2026-11-23', '2026-11-16', '2027-01-04']) out.bots.push({ tier, wk, bots: X.leagueBots(tier, wk) });
out.botXp = []; for (const f of [0, 0.3, 1, 2.5, 6.99, 7]) out.botXp.push({ f, xp: X.leagueBots(2, '2026-11-23').map(b => X.botXp(b, f)) });
out.standings = []; for (const [tier, f, my] of [[0, 0, 0], [0, 3.4, 40], [2, 6.5, 400], [6, 7, 0]]) { ctx.S.p.name = 'Nils'; out.standings.push({ tier, f, my, rows: X.standings(tier, '2026-11-23', f, my).map(r => [r.name, r.xp, r.me, r.av]) }); }
out.board = ['serie', 'gesamt'].map(k => { ctx.S.st.xp = 777; ctx.S.st.last = ''; return { k, rows: X.boardRows(k).map(r => [r.name, r.xp, r.me, r.av]) }; });
// ensureLeague: Wochenwechsel mit verschiedenen Ständen
out.ensure = [];
for (const [tier, xp] of [[0, 0], [0, 500], [0, 30], [2, 0], [3, 5000], [6, 5000], [1, 90]]) {
  ctx.S.p.name = 'Nils'; ctx.S.st.promos = 0; ctx.S.lg = { tier, week: '2026-11-16', xp, result: null }; X.ensureLeague();
  out.ensure.push({ tier, xp, lg: ctx.S.lg, promos: ctx.S.st.promos });
}
const pairs = [['bread', 'bread'], ['to arrive', 'arrive'], ['to arrive', 'to arive'], ['the house', 'House!'], ['Käse', 'kase'], ['Stadtplan / Landkarte', 'landkarte'], ['Hallo', ''], ['élève', 'eleve'], ['Straße', 'strasse'], ['Gemüse', 'gemuse'], ['bus stop', 'busstop'], ['abcdef', 'abcdxf'], ['abcd', 'abcx'], ['der Hund', 'hund'], ['a; b', 'b'], ['Wie geht’s?', 'wie gehts']];
out.judge = pairs.map(([t, i]) => [t, i, X.judge(t, i), X.norm(i), X.fold(X.norm(i)), X.lev(t, i)]);
// parsePairs
const txt = ['bread - Brot', '1. cheese = Käse', '2) butter ; Butter', 'to cook\tkochen', 'vegetables → Gemüse', 'hungry | hungrig', 'Unit 4', 'thirsty: durstig', 'nur ein Wort', ''].join('\n');
out.parse = X.parsePairs(txt);
// Lektionen: gleiche Zufallsfolge wie in Python
const mk = (id, a, b, extra = {}) => Object.assign({ id, a, b, d: 'u1', co: 'c1', k: 'vocab', la: 'Englisch', lb: 'Deutsch', tts: 'en-GB' }, extra);
const cards = [mk('c1', 'to arrive', 'ankommen', { ex: ['We arrive at six o’clock.', 'Wir kommen um sechs Uhr an.'] }), mk('c2', 'luggage', 'Gepäck', { ex: ['My luggage is very heavy.', 'Mein Gepäck ist sehr schwer.'] }),
  mk('c3', 'ticket', 'Fahrkarte', { ex: ['I have bought a ticket.', 'Ich habe eine Fahrkarte gekauft.'] }), mk('c4', 'platform', 'Bahnsteig', { ex: ['The train leaves from platform four.', 'Der Zug fährt von Bahnsteig vier ab.'] }),
  mk('c5', 'delay', 'Verspätung'), mk('c6', 'journey', 'Reise', { ex: ['The journey takes three hours.', 'Die Reise dauert drei Stunden.'] }), mk('c7', 'to book', 'buchen'), mk('c8', 'cheap', 'billig'), mk('c9', 'expensive', 'teuer'), mk('c10', 'airport', 'Flughafen')];
ctx.findUnit = () => ({ co: {} }); ctx.courseCards = () => cards;
vm.runInContext('globalThis.findUnit = () => ({ co: {} }); globalThis.courseCards = () => globalThis.__cards;', ctx); ctx.__cards = cards;
out.lessons = [];
for (const [mode, sub, s] of [['lesson', 4, 7], ['lesson', 4, 99], ['test', 10, 5], ['weak', 5, 11], ['lesson', 3, 42]]) {
  ctx.__setSeed(s); const q = X.buildLesson(cards.slice(0, sub), mode);
  out.lessons.push({ mode, sub, seed: s, q: q.map(x => ({ t: x.t, id: x.c ? x.c.id : null, dir: x.dir || null, opts: x.opts ? x.opts.map(o => o.id) : null, cards: x.cards ? x.cards.map(c => c.id) : null, cz: x.cz || null })) });
}
console.log(JSON.stringify(out));
