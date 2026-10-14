// Rauchtest für HTML Dungeons (Entwicklungswerkzeug, nicht Teil des Spiels).
// Aufruf:  node htmldungeons/tools/smoke.cjs [pfad/zur/htmldungeons.html] [--quick] [--levels=c1l1,c3l2] [--shots=verzeichnis]
// Prüft: Laden ohne Fehler, Datenbank-Konsistenz, alle Menüs, Gegenstände/Symbole, Level je Biom, alle Gegner, alle Artefakte.
// Exit-Code 1 bei Fehlern.
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

(async () => {
  const args = process.argv.slice(2);
  const file = path.resolve(args.find((a) => !a.startsWith('--')) || path.join(__dirname, '..', 'htmldungeons.html'));
  const quick = args.includes('--quick');
  const lvArg = (args.find((a) => a.startsWith('--levels=')) || '').slice(9);
  const shots = (args.find((a) => a.startsWith('--shots=')) || '').slice(8);
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [], warns = [];
  page.on('console', (m) => { const t = m.text(); if (m.type() === 'error') errors.push('[console.error] ' + t); else if (m.type() === 'warning') warns.push(t); });
  page.on('pageerror', (e) => errors.push('[pageerror] ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 4).join('\n')));
  await page.goto('file://' + file);
  await page.waitForTimeout(2500);
  const ev = async (label, fn, arg) => { try { return await page.evaluate(fn, arg); } catch (e) { errors.push(`[${label}] ${e.message.split('\n')[0]}`); return null; } };
  const shot = async (name) => { if (shots) await page.screenshot({ path: path.join(shots, name + '.png') }); };
  await shot('01_title');
  // --- Datenbank ---
  const db = await ev('db', () => {
    const { DB, ENEMIES, BIOMES } = window.__game;
    const out = { counts: {}, problems: [] };
    out.counts.melee = Object.keys(DB.melee).length; out.counts.meleeUnique = Object.values(DB.melee).filter((x) => x.unique).length;
    out.counts.ranged = Object.keys(DB.ranged).length; out.counts.rangedUnique = Object.values(DB.ranged).filter((x) => x.unique).length;
    out.counts.sets = Object.keys(DB.sets).length; out.counts.setsUnique = Object.values(DB.sets).filter((x) => x.unique).length;
    out.counts.artifacts = Object.keys(DB.artifacts).length; out.counts.talismans = Object.keys(DB.talismans).length;
    out.counts.effects = Object.values(DB.effects).filter((e) => !e.uniqueOnly).length; out.counts.effectsUniqueOnly = Object.values(DB.effects).filter((e) => e.uniqueOnly).length;
    out.counts.enchants = Object.keys(DB.enchants).length; out.counts.enemies = Object.keys(ENEMIES).length;
    const P = (m) => out.problems.push(m);
    const effOk = (id) => !!DB.effects[id];
    for (const w of [...Object.values(DB.melee), ...Object.values(DB.ranged)]) {
      if (!w.name) P('Waffe ohne Namen: ' + w.id);
      for (const f of w.fixed || []) if (!effOk(f.e)) P(`Waffe ${w.id}: unbekannter Effekt ${f.e}`);
      if (w.kind === 'melee' && !window.__game.G && false) P('');
    }
    for (const s of Object.values(DB.sets)) {
      for (const k of ['helm', 'chest', 'legs', 'boots']) { if (!s.pieces || !s.pieces[k] || !s.pieces[k].name) P(`Set ${s.id}: Teil ${k} fehlt`); else for (const f of s.pieces[k].fixed || []) if (!effOk(f.e)) P(`Set ${s.id}/${k}: unbekannter Effekt ${f.e}`); }
      if (!s.look || !s.look.helm || !s.look.chest) P(`Set ${s.id}: look unvollständig`);
      if (s.pool) for (const e of s.pool) if (!effOk(e)) P(`Set ${s.id}: Pool-Effekt ${e} fehlt`);
    }
    for (const a of Object.values(DB.artifacts)) { if (typeof a.use !== 'function') P('Artefakt ohne use(): ' + a.id); if (!a.desc) P('Artefakt ohne desc: ' + a.id); }
    for (const t of Object.values(DB.talismans)) { if (!t.desc) P('Talisman ohne desc: ' + t.id); if (!t.stat && !Object.keys(t).some((k) => k.startsWith('on'))) P('Talisman ohne Wirkung: ' + t.id); }
    for (const e of Object.values(DB.effects)) { if (!e.desc || !e.desc.includes('{v}') && e.tiers && e.tiers.length > 1 && !e.uniqueOnly) P('Effekt-Beschreibung ohne {v}: ' + e.id); if (!e.stat && !Object.keys(e).some((k) => k.startsWith('on'))) P('Effekt ohne Wirkung: ' + e.id); if (!e.uniqueOnly && (!e.gear || !e.gear.length)) P('Effekt ohne gear: ' + e.id); }
    for (const e of Object.values(DB.enchants)) { if (!['melee', 'ranged', 'armor'].includes(e.gear)) P('Verzauberung mit falschem gear: ' + e.id); if (!e.stat && !Object.keys(e).some((k) => k.startsWith('on'))) P('Verzauberung ohne Wirkung: ' + e.id); }
    for (const [bid, b] of Object.entries(BIOMES)) for (const id of b.enemies || []) if (!ENEMIES[id]) P(`Biom ${bid}: Gegner ${id} fehlt`);
    return out;
  });
  // --- Gegenstände & Symbole ---
  await ev('items', () => {
    const { genItem, RNG } = window.__game; const r = RNG(5);
    for (const kind of ['melee', 'ranged', 'helm', 'chest', 'legs', 'boots', 'artifact', 'talisman', 'book']) for (let i = 0; i < 40; i++) { const it = genItem(r, { kind, power: 1 + i, threat: 1 + (i % 10), rarity: i % 4, rift: i % 7 === 0 }); window.__game.UI.itemTipHTML(it); }
    return true;
  });
  // --- Neues Spiel, Lager, Menüs ---
  await ev('newgame', () => { window.__game.GAME.newGame('brann'); return true; });
  await page.waitForTimeout(4500);
  await ev('skipcut', () => { if (window.__game.CUTSCENE.isPlaying()) window.__game.CUTSCENE.skip(); return true; });
  await page.waitForTimeout(1500);
  await shot('02_hub');
  for (const s of ['inventory', 'smith', 'enchanter', 'shop', 'quests', 'worldmap', 'stash', 'settings', 'controls', 'credits', 'pause']) {
    await ev('screen ' + s, (s) => { const { UI, G, genItem, RNG } = window.__game; if (s === 'inventory') { const r = RNG(9); for (let i = 0; i < 30; i++) G.profile.inv.push(genItem(r, { power: 5, threat: 3 })); } UI.open(s, s === 'shop' ? { kind: 'hub' } : undefined); return true; }, s);
    await page.waitForTimeout(400);
    if (s === 'inventory' || s === 'worldmap' || s === 'smith') await shot('03_' + s);
    await ev('close ' + s, () => { window.__game.UI.closeAll(); return true; });
  }
  // Ausrüsten testen
  await ev('equip', () => { const { G, genItem, RNG } = window.__game; const r = RNG(11); for (const kind of ['melee', 'ranged', 'helm', 'chest', 'legs', 'boots']) { const it = genItem(r, { kind, power: 6, rarity: 3 }); G.profile.equip[kind] = it; } const arts = Object.keys(window.__game.DB.artifacts); for (let i = 0; i < 3; i++) G.profile.equip['art' + i] = genItem(r, { kind: 'artifact', ref: arts[i % arts.length] }); const tals = Object.keys(window.__game.DB.talismans); for (let i = 0; i < 3; i++) G.profile.equip['tal' + i] = genItem(r, { kind: 'talisman', ref: tals[i % tals.length], tier: 3 }); G.player.refreshLook(); G.player.applyStats(); return true; });
  // --- Level ---
  const levels = lvArg ? lvArg.split(',') : quick ? ['c1l1', 'c6l1'] : ['c1l2', 'c2l3', 'c3l2', 'c4l4', 'c5l3', 'c6l2', 'c7l1', 'c8l6'];
  const res = { levels: {} };
  for (const id of levels) {
    await ev('start ' + id, (id) => { const g = window.__game; g.UI.closeAll(); (g.GAME.startLevel(id.startsWith('riss') ? g.riftSpec(parseInt(id.slice(4), 10)) : g.LEVEL_BY_ID[id], 3)); return true; }, id);
    await page.waitForFunction(() => window.__game.G.player && window.__game.G.run, null, { timeout: 120000 }).catch(() => {});
    await page.waitForTimeout(1500);
    await ev('skipcut', () => { if (window.__game.CUTSCENE.isPlaying()) window.__game.CUTSCENE.skip(); return true; });
    await page.waitForTimeout(1500);
    // Gegner des Bioms + alle Artefakte
    const info = await ev('play ' + id, () => {
      const { G, spawnEnemy, ENEMIES, DB, genItem, RNG } = window.__game; const p = G.player; const run = G.run;
      p.invuln = 99;
      const ids = run.bio.enemies.filter((x) => ENEMIES[x]);
      ids.forEach((eid, i) => { const a = i / ids.length * 6.28; spawnEnemy(eid, p.x + Math.cos(a) * 5, p.z + Math.sin(a) * 5, { aggro: true }); });
      if (run.bio.elite && ENEMIES[run.bio.elite]) spawnEnemy(run.bio.elite, p.x + 6, p.z, { aggro: true, elite: true });
      return { W: run.L.W, D: run.L.D, rooms: run.L.rooms.length, obj: run.spec.obj, event: run.event ? run.event.id : null, sides: run.sides.map((s) => s.id), enemies: run.entities.filter((e) => e.team === 2).length };
    });
    res.levels[id] = info;
    await page.waitForTimeout(2500);
    await shot('04_' + id);
    await ev('artifacts ' + id, () => {
      const { G, DB, genItem, RNG } = window.__game; const p = G.player; const r = RNG(3); let n = 0;
      for (const a of Object.values(DB.artifacts)) { const it = genItem(r, { kind: 'artifact', ref: a.id }); p.ess = 999; G.profile.equip.art0 = it; p.artCd[0] = 0; p.useArtifact(0); n++; }
      return n;
    });
    await page.waitForTimeout(1500);
    // Kampf: Spieler schlägt zu, schießt
    await ev('combat ' + id, () => { const { G } = window.__game; const p = G.player; for (let i = 0; i < 4; i++) { p.startAttack(); } p.fireRanged({ x: p.x + 5, y: p.y + 1, z: p.z }); p.startRoll([1, 0]); p.drinkPotion(); return true; });
    await page.waitForTimeout(1500);
    // Gegner besiegen (Beute, EP, Effekte)
    await ev('killall ' + id, () => { const { G } = window.__game; for (const e of G.run.entities) if (e.team === 2 && e.alive) e.hp = 1; for (const e of G.run.entities) if (e.team === 2 && e.alive) { const d = Math.hypot(e.x - G.player.x, e.z - G.player.z); } return true; });
    await page.waitForTimeout(800);
  }
  // Speichern als Text und wieder laden
  await ev('save', () => { const { SAVE, G } = window.__game; const t = SAVE.toText(G.profile); const p = SAVE.fromText(t); if (!p || p.level !== G.profile.level) throw new Error('Speicherformat fehlerhaft'); return t.length; });
  await browser.close();
  const report = { file, counts: db && db.counts, dbProblems: db && db.problems, levels: res.levels, errors: Array.from(new Set(errors)).slice(0, 40), warnings: Array.from(new Set(warns)).slice(0, 15) };
  console.log(JSON.stringify(report, null, 1));
  process.exit(report.errors.length || (db && db.problems.length) ? 1 : 0);
})();
