// Hauptziele, Nebenquests und Level-Ereignisse – sorgen für Abwechslung.

function roomOf(run, i) { return run.L.rooms[i]; }
function mainRooms(run) { return run.L.rooms.filter((r) => r.main); }
function sideRooms(run) { return run.L.rooms.filter((r) => !r.main); }
function spotIn(run, room, rad = 0.5, minD = 0) { return findSpot(run.L, room.x, room.z, room.r * rad, run.rng, room.r * minD, run.occupied); }

// ---------- Hauptziele ----------
const OBJECTIVES = {
  portal: {
    name: 'Erreiche das Portal',
    setup(run, o) { o.text = 'Kämpfe dich zum Portal durch'; },
    lines(run, o) { const end = run.endRoom(); return [{ text: run.roomState[end.id].cleared ? 'Betritt das Portal' : 'Finde und erreiche das Portal', done: false }]; },
    portalOpen(run) { return run.roomState[run.endRoom().id].cleared; },
    markers(run) { const e = run.endRoom(); return run.explored[Math.floor(e.z) * run.L.W + Math.floor(e.x)] ? [[e.x, e.z, '#80d0ff']] : []; },
  },
  befreien: {
    name: 'Befreie die Gefangenen',
    setup(run, o) {
      const rooms = mainRooms(run).filter((r) => r.kind === 'room');
      const n = clamp(Math.floor(rooms.length * 0.6), 2, 4);
      o.n = n; o.got = 0;
      run.rng.shuffle(rooms).slice(0, n).forEach((r, i) => { const s = spotIn(run, r, 0.45, 0.2); run.addProp(new Cage(s[0], s[1], s[2], { id: 'cage' + i })); run.occupied.push([s[0], s[2]]); run.roomState[r.id].extraGuards = 2; });
    },
    event(run, o, type) { if (type === 'rescue') { o.got++; UI.toast(`Gefangene befreit: ${o.got}/${o.n}`, 'good'); if (o.got >= o.n) { UI.toast('Alle befreit! Das Portal öffnet sich.', 'gold'); AUDIO.play('quest', 0.9); } } },
    lines(run, o) { return [{ text: `Gefangene befreien (${o.got}/${o.n})`, done: o.got >= o.n }, { text: 'Bringe sie zum Portal', done: false }]; },
    portalOpen(run, o) { return o.got >= o.n; },
    markers(run) { return run.props.filter((p) => p.kind === 'cage' && !p.done && run.isExplored(p)).map((p) => [p.x, p.z, '#ffffff']); },
  },
  kristalle: {
    name: 'Zerstöre die Verderbniskristalle',
    setup(run, o) {
      const rooms = mainRooms(run).filter((r) => r.kind !== 'start');
      const n = clamp(Math.floor(rooms.length * 0.5), 2, 4); o.n = n; o.got = 0; o.ids = [];
      run.rng.shuffle(rooms).slice(0, n).forEach((r) => { run.roomState[r.id].crystal = true; });
    },
    event(run, o, type, e) { if (type === 'kill' && e.type && e.type.id === 'verderbniskristall') { o.got++; UI.toast(`Kristall zerstört: ${o.got}/${o.n}`, 'good'); if (o.got >= o.n) { UI.toast('Die Verderbnis weicht! Das Portal öffnet sich.', 'gold'); AUDIO.play('quest', 0.9); } } },
    lines(run, o) { return [{ text: `Verderbniskristalle zerstören (${o.got}/${o.n})`, done: o.got >= o.n }]; },
    portalOpen(run, o) { return o.got >= o.n; },
    markers(run) { return run.entities.filter((e) => e.alive && e.type && e.type.id === 'verderbniskristall' && run.isExplored(e)).map((e) => [e.x, e.z, '#c060ff']); },
  },
  schalter: {
    name: 'Aktiviere die Runensäulen',
    setup(run, o) {
      const rooms = mainRooms(run).filter((r) => r.kind === 'room').concat(sideRooms(run));
      o.n = 3; o.got = 0;
      run.rng.shuffle(rooms).slice(0, 3).forEach((r, i) => { const s = spotIn(run, r, 0.4); run.addProp(new RunePillar(s[0], s[1], s[2], { id: 'pillar' + i, col: [[0.4, 0.8, 1], [1, 0.6, 0.3], [0.6, 1, 0.5]][i] })); run.occupied.push([s[0], s[2]]); });
      run.lockEndRoom = true;
    },
    event(run, o, type) { if (type === 'pillar') { o.got++; UI.toast(`Runensäule aktiviert: ${o.got}/${o.n}`, 'good'); if (o.got >= o.n) { run.unlockEnd(); UI.toast('Das Siegel am Portal bricht!', 'gold'); AUDIO.play('barrier', 0.9); } } },
    lines(run, o) { return [{ text: `Runensäulen aktivieren (${o.got}/${o.n})`, done: o.got >= o.n }, { text: 'Erreiche das Portal', done: false }]; },
    portalOpen(run, o) { return o.got >= o.n && run.roomState[run.endRoom().id].cleared; },
    markers(run) { return run.props.filter((p) => p.kind === 'pillar' && !p.on && run.isExplored(p)).map((p) => [p.x, p.z, '#80c0ff']); },
  },
  verteidigen: {
    name: 'Verteidige das Leuchtfeuer',
    setup(run, o) {
      const end = run.endRoom(); o.started = false; o.done = false; o.wave = 0; o.waves = 4 + Math.floor(run.threat / 4);
      const s = [end.x, run.L.floor[Math.floor(end.z) * run.L.W + Math.floor(end.x)], end.z];
      o.totem = new Totem(s[0], s[1], s[2], { hp: 400 + run.threat * 60 });
      run.entities.push(o.totem); run.allies.push(o.totem);
      run.roomState[end.id].noEncounter = true;
    },
    update(run, o, dt) {
      const end = run.endRoom(), p = G.player;
      if (!o.started && p && Math.hypot(p.x - end.x, p.z - end.z) < end.r * 0.7) { o.started = true; run.lockRoom(end); o.next = 2; UI.toast('Sie kommen! Halte das Leuchtfeuer!', 'warn'); AUDIO.setIntensity(1); }
      if (o.started && !o.done) {
        if (!o.totem.alive) { run.failLevel('Das Leuchtfeuer ist erloschen.'); o.done = true; return; }
        const alive = run.entities.filter((e) => e.alive && e.team === TEAM.ENEMY).length;
        o.next -= dt;
        if (o.wave < o.waves && (alive === 0 || o.next <= 0)) {
          o.wave++; o.next = 22;
          const n = 4 + o.wave * 2;
          for (let i = 0; i < n; i++) { const a = rnd() * TAU; const x = end.x + Math.cos(a) * end.r * 0.85, z = end.z + Math.sin(a) * end.r * 0.85; const e = spawnEnemy(rnd.pick(run.bio.enemies), x, z, { spawnFx: true, aggro: true, elite: i === 0 && o.wave >= 2 }); if (e) e.target = o.totem, e.preferTotem = o.totem; }
          UI.toast(`Welle ${o.wave}/${o.waves}`, 'warn');
        }
        if (o.wave >= o.waves && alive === 0) { o.done = true; run.unlockRoom(end); run.roomState[end.id].cleared = true; UI.toast('Das Leuchtfeuer hält! Das Portal öffnet sich.', 'gold'); AUDIO.play('quest', 0.9); AUDIO.setIntensity(0.2); }
      }
    },
    lines(run, o) { return o.started ? [{ text: `Leuchtfeuer verteidigen – Welle ${o.wave}/${o.waves}`, done: o.done }, { text: `Leuchtfeuer: ${Math.ceil(o.totem.hp)} LP`, done: false }] : [{ text: 'Erreiche das Leuchtfeuer', done: false }]; },
    portalOpen(run, o) { return o.done; },
    markers(run, o) { return [[o.totem.x, o.totem.z, '#ffb040']]; },
  },
  sammeln: {
    name: 'Sammle die Sternensplitter',
    setup(run, o) {
      const rooms = run.L.rooms.filter((r) => r.kind !== 'start');
      o.n = clamp(rooms.length - 2, 3, 6); o.got = 0;
      run.rng.shuffle(rooms).slice(0, o.n).forEach((r, i) => { const s = spotIn(run, r, 0.7, 0.3); run.addPickup(new Pickup('quest', s[0], s[1] + 0.2, s[2], { vx: 0, vy: 0, vz: 0, delay: 0, id: 'star' + i })); });
    },
    event(run, o, type) { if (type === 'collect') { o.got++; UI.toast(`Sternensplitter: ${o.got}/${o.n}`, 'good'); if (o.got >= o.n) { UI.toast('Alle Splitter gefunden! Das Portal öffnet sich.', 'gold'); } } },
    lines(run, o) { return [{ text: `Sternensplitter sammeln (${o.got}/${o.n})`, done: o.got >= o.n }]; },
    portalOpen(run, o) { return o.got >= o.n; },
    markers(run) { return run.pickups.filter((p) => p.kind === 'quest' && p.alive && run.isExplored(p)).map((p) => [p.x, p.z, '#ffe060']); },
  },
  jagd: {
    name: 'Jage den Anführer',
    setup(run, o) { o.killed = false; run.roomState[run.endRoom().id].leader = true; o.leaderName = rnd.pick(LEADER_NAMES); },
    event(run, o, type, e) { if (type === 'kill' && e.isLeader) { o.killed = true; UI.toast(`${o.leaderName} ist besiegt! Das Portal öffnet sich.`, 'gold'); AUDIO.play('quest', 0.9); } },
    lines(run, o) { return [{ text: `Besiege ${o.leaderName}`, done: o.killed }]; },
    portalOpen(run, o) { return o.killed; },
    markers(run) { const e = run.endRoom(); return run.isExplored(e) ? [[e.x, e.z, '#ff6040']] : []; },
  },
  flucht: {
    name: 'Flucht!',
    setup(run, o) { o.started = false; o.timer = 0; const rs = mainRooms(run); o.trigger = rs[Math.floor(rs.length / 2)]; o.limit = 100 + rs.length * 12; },
    update(run, o, dt) {
      const p = G.player; if (!p) return;
      if (!o.started && Math.hypot(p.x - o.trigger.x, p.z - o.trigger.z) < o.trigger.r) { o.started = true; o.timer = o.limit; UI.toast('Der Boden bricht! Erreiche das Portal!', 'warn'); G.shake = 0.6; AUDIO.play('thunder', 1); AUDIO.setIntensity(1); }
      if (o.started && !run.finished) {
        o.timer -= dt;
        o.met = (o.met || 0) - dt;
        if (o.met <= 0) { o.met = rnd.range(0.6, 1.4); const a = rnd() * TAU, d = rnd.range(3, 12); const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; const y = run.world.groundAt(x, z, p.y + 6); telegraph({ type: 'circle', x, z, y, r: 2.2, dur: 1.4, col: [1, 0.5, 0.1], onDone: () => { explode(x, y, z, 2.2, 10 + run.threat * 4, { notTeam: TEAM.ENEMY, col: [1, 0.5, 0.2] }); } }); FX.add({ x, y: y + 14, z, vy: -10, life: 1.4, size: 0.6, col: [1, 0.6, 0.2] }); }
        if (o.timer <= 0) { run.failLevel('Die Zeit ist abgelaufen.'); }
      }
    },
    lines(run, o) { return o.started ? [{ text: `Erreiche das Portal! ${fmtTime(o.timer)}`, done: false }] : [{ text: 'Erkunde die Ruinen', done: false }]; },
    portalOpen() { return true; },
    markers(run) { const e = run.endRoom(); return [[e.x, e.z, '#80d0ff']]; },
  },
  eskorte: {
    name: 'Geleite den Händler',
    setup(run, o) {
      const st = run.L.rooms[0]; const s = spotIn(run, st, 0.4, 0.2);
      o.v = new Villager(s[0], s[1], s[2], { look: { skin: '#e0b090', hair: '#7a4a2a', shirt: '#2a6a5a', pants: '#3a3a2a', hat: 'kappe', hatCol: '#6a3a2a', beard: '#7a4a2a', pack: '#7a5a3a' }, follow: true, name: 'Händler Tobi', targetable: true });
      o.v.maxHp = o.v.hp = 200 + run.threat * 40; o.v.untargetable = false;
      run.entities.push(o.v); run.allies.push(o.v);
      o.path = mainRooms(run).map((r) => [r.x, r.z]); o.idx = 1; o.arrived = false;
    },
    update(run, o, dt) {
      const v = o.v, p = G.player; if (!p) return;
      if (!v.alive) { run.failLevel('Der Händler wurde besiegt.'); return; }
      if (o.arrived) { v.escortTarget = null; v.follow = false; return; }
      const tgt = o.path[o.idx];
      const near = Math.hypot(p.x - v.x, p.z - v.z) < 9, enemies = enemiesNear(v.x, v.z, 8).length;
      v.escortTarget = near && enemies === 0 ? tgt : [v.x, v.z];
      if (Math.hypot(v.x - tgt[0], v.z - tgt[1]) < 2) { o.idx++; if (o.idx >= o.path.length) { o.arrived = true; UI.toast('Der Händler ist in Sicherheit! Danke!', 'gold'); AUDIO.play('quest', 0.9); v.cheer = 3; } }
      if (!near && rnd() < dt * 0.3) UI.floatText(v.x, v.y + 2.3, v.z, rnd.pick(['Warte auf mich!', 'Nicht so schnell!', 'Hallo?']), '#fff', 0.8);
    },
    lines(run, o) { return [{ text: o.arrived ? 'Händler in Sicherheit' : 'Geleite Händler Tobi zum Portal', done: o.arrived }, { text: `Händler: ${Math.ceil(o.v.hp)} LP`, done: false }]; },
    portalOpen(run, o) { return o.arrived; },
    markers(run, o) { return [[o.v.x, o.v.z, '#60ff80']]; },
  },
  arena: {
    name: 'Überstehe die Arena',
    setup(run, o) { const end = run.endRoom(); run.roomState[end.id].arena = 5 + Math.floor(run.threat / 5); o.end = end; },
    lines(run, o) { const rs = run.roomState[o.end.id]; return [{ text: rs.triggered ? `Arena – Welle ${rs.wave}/${rs.waves}` : 'Betritt die Arena', done: rs.cleared }]; },
    portalOpen(run, o) { return run.roomState[o.end.id].cleared; },
    markers(run, o) { return [[o.end.x, o.end.z, '#ff8040']]; },
  },
  boss: {
    name: 'Besiege den Boss',
    setup(run, o) { const end = run.endRoom(); run.roomState[end.id].boss = run.spec.boss; run.roomState[end.id].noEncounter = true; o.killed = false; o.end = end; },
    update(run, o) {
      const p = G.player, end = o.end, rs = run.roomState[end.id];
      if (!rs.bossSpawned && p && Math.hypot(p.x - end.x, p.z - end.z) < end.r * 0.75) { rs.bossSpawned = true; run.startBoss(end); }
    },
    event(run, o, type, e) { if (type === 'kill' && e.boss) { o.killed = true; run.unlockRoom(o.end); run.roomState[o.end.id].cleared = true; } },
    lines(run, o) { return [{ text: o.killed ? 'Der Boss ist besiegt' : 'Besiege ' + (BOSS_DEFS[run.spec.boss] ? BOSS_DEFS[run.spec.boss].name : 'den Boss'), done: o.killed }]; },
    portalOpen(run, o) { return o.killed; },
    markers(run, o) { return [[o.end.x, o.end.z, '#ff4040']]; },
  },
  erkunden: {
    name: 'Erkunde das Gebiet',
    setup(run, o) { o.n = run.L.rooms.length; },
    lines(run, o) { const v = run.L.rooms.filter((r) => run.roomState[r.id].entered).length; return [{ text: `Orte entdeckt (${v}/${o.n})`, done: v >= o.n }]; },
    portalOpen(run, o) { return run.L.rooms.every((r) => run.roomState[r.id].entered) && run.roomState[run.endRoom().id].cleared; },
    markers(run) { return run.L.rooms.filter((r) => !run.roomState[r.id].entered).slice(0, 2).map((r) => [r.x, r.z, '#ffe060']); },
  },
};
const LEADER_NAMES = ['Grimmzahn', 'Krähenkralle', 'Moderherz', 'Steinbeißer', 'Schattenfell', 'Rostklinge', 'Aschenbart', 'Eisenkiefer', 'Nachtschrei', 'Dornfaust', 'Brackwasser', 'Splittersporn'];

// ---------- Nebenquests ----------
const SIDEQUESTS = {
  truhen: { name: 'Schatzsucher', setup(run, s) { s.n = run.props.filter((p) => p.kind === 'chest').length; s.got = 0; }, event(run, s, t) { if (t === 'chest') s.got++; }, done: (run, s) => s.got >= s.n && s.n > 0, text: (run, s) => `Öffne alle Truhen (${s.got}/${s.n})`, reward: { gold: 80, item: 1 } },
  elite: { name: 'Verderbte jagen', setup(run, s) { s.n = 2 + Math.floor(run.threat / 6); s.got = 0; run.extraElites = (run.extraElites || 0) + s.n; }, event(run, s, t, e) { if (t === 'kill' && e.elite) s.got++; }, done: (run, s) => s.got >= s.n, text: (run, s) => `Besiege Verderbte (${s.got}/${s.n})`, reward: { shards: 2, xp: 60 } },
  geheim: { name: 'Verborgener Raum', setup(run, s) { s.got = 0; run.wantSecret = true; }, event(run, s, t) { if (t === 'secret') s.got = 1; }, done: (run, s) => s.got > 0, text: () => 'Finde den verborgenen Raum (rissige Wand)', reward: { item: 2, gold: 60 } },
  ohnetrank: { name: 'Zähe Natur', setup(run, s) { s.fail = false; }, update(run, s) { if (run.stats.potions > 0) s.fail = true; }, done: (run, s) => run.finished && !s.fail, failed: (run, s) => s.fail, text: (run, s) => s.fail ? 'Ohne Heiltrank (gescheitert)' : 'Schließe ohne Heiltrank ab', reward: { shards: 1, gold: 100 } },
  zeit: { name: 'Eilbote', setup(run, s) { s.limit = 150 + run.L.rooms.length * 25; }, done: (run, s) => run.finished && run.time <= s.limit, failed: (run, s) => run.time > s.limit, text: (run, s) => `Schließe in ${fmtTime(s.limit)} ab (${fmtTime(Math.max(0, s.limit - run.time))})`, reward: { gold: 120, xp: 50 } },
  lore: { name: 'Alte Worte', setup(run, s) { run.wantLore = (run.wantLore || 0) + 1; s.n = 1; }, done: (run) => run.stats.lore >= 1, text: () => 'Lies eine alte Inschrift', reward: { xp: 80, gold: 40 } },
  reliktkills: { name: 'Reliktmeister', setup(run, s) { s.n = 10; s.got = 0; }, event(run, s, t, e, extra) { if (t === 'kill' && extra === 'artifact') s.got++; }, done: (run, s) => s.got >= s.n, text: (run, s) => `Besiege Gegner mit Artefakten (${s.got}/${s.n})`, reward: { item: 1, shards: 1 } },
  versteckt: { name: 'Der Versteckte', setup(run, s) { const sr = sideRooms(run); if (!sr.length) { s.skip = true; return; } const r = run.rng.pick(sr); const p = spotIn(run, r, 0.3); run.addProp(new Cage(p[0], p[1], p[2], { id: 'sidecage' })); s.got = 0; }, event(run, s, t, pr) { if (t === 'rescue' && pr && pr.id === 'sidecage') s.got = 1; }, done: (run, s) => s.got > 0, text: () => 'Rette den versteckten Dorfbewohner', reward: { gold: 100, xp: 60 } },
  keintod: { name: 'Unbesiegt', setup() {}, done: (run) => run.finished && run.stats.deaths === 0, failed: (run) => run.stats.deaths > 0, text: (run) => run.stats.deaths > 0 ? 'Ohne zu fallen (gescheitert)' : 'Schließe ab, ohne zu fallen', reward: { shards: 2 } },
  nester: { name: 'Nesträuber', setup(run, s) { s.n = 3; s.got = 0; run.wantNests = 3; }, event(run, s, t, e) { if (t === 'kill' && e.type && e.type.id === 'nest') s.got++; }, done: (run, s) => s.got >= s.n, text: (run, s) => `Zerstöre Gegnernester (${s.got}/${s.n})`, reward: { item: 1, xp: 60 } },
  massen: { name: 'Sturmflut', setup(run, s) { s.n = 40 + run.threat * 3; s.got = 0; }, event(run, s, t) { if (t === 'kill') s.got++; }, done: (run, s) => s.got >= s.n, text: (run, s) => `Besiege ${s.n} Gegner (${s.got})`, reward: { gold: 90, xp: 70 } },
  goldtruhe: { name: 'Goldene Truhe', setup(run, s) { run.wantGoldChest = true; s.got = 0; }, event(run, s, t, pr) { if (t === 'chest' && pr.tier === 'gold') s.got = 1; }, done: (run, s) => s.got > 0, text: () => 'Finde die goldene Truhe', reward: { item: 1 } },
};

// ---------- Ereignisse ----------
const LEVEL_EVENTS = {
  blutmond: { name: 'Blutmond', desc: 'Gegner sind stärker – die Beute ist besser.', setup(run) { run.enemyHp *= 1.35; run.enemyDmg *= 1.2; run.lootLuck += 0.6; run.envTint = [1.15, 0.8, 0.8]; } },
  goldregen: { name: 'Goldregen', desc: 'Gegner lassen viel mehr Gold fallen.', setup(run) { run.goldMul *= 2.5; } },
  nebel: { name: 'Nebelbank', desc: 'Dichter Nebel – Hinterhalte sind wahrscheinlicher.', setup(run) { run.env.fogDen *= 2.1; run.ambushChance = 0.5; } },
  splitterflut: { name: 'Splitterflut', desc: 'Risse öffnen sich und spucken Verderbte aus – sie lassen Splitter fallen.', setup(run) { run.riftTimer = 25; }, update(run, dt) { run.riftTimer -= dt; if (run.riftTimer <= 0 && G.player) { run.riftTimer = rnd.range(30, 45); const p = G.player, a = rnd() * TAU; const x = p.x + Math.cos(a) * 8, z = p.z + Math.sin(a) * 8; if (run.L.walk[Math.floor(z) * run.L.W + Math.floor(x)] === 1) { FXK.spawn(x, run.world.groundAt(x, z, p.y + 3), z, [1, 0.3, 0.9]); AUDIO.play('portal', 0.8); for (let i = 0; i < 2; i++) { const e = spawnEnemy(rnd.pick(run.bio.enemies), x + rnd.range(-1, 1), z + rnd.range(-1, 1), { spawnFx: true, aggro: true, elite: true }); if (e) e.dropShards = 2; } } } } },
  gewitter: { name: 'Gewittersturm', desc: 'Blitze schlagen ein – auch in Gegner.', setup(run) { run.env.sunCol = V3.scale(run.env.sunCol, 0.6); run.stormT = 4; }, update(run, dt) { run.stormT -= dt; if (run.stormT <= 0 && G.player) { run.stormT = rnd.range(2, 5); const p = G.player, a = rnd() * TAU, d = rnd.range(2, 14); const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; const y = run.world.groundAt(x, z, p.y + 8); telegraph({ type: 'circle', x, z, y, r: 1.8, dur: 1.2, col: [0.7, 0.85, 1], onDone: () => { FXK.lightning(x, y + 14, z, x, y, z); AUDIO.play('thunder', 0.8); G.R.post.flash = 0.25; for (const e of entitiesNear(x, z, 1.8)) dealDamage(e, 12 + run.threat * 5, { kind: 'env', status: [['shock', 2, 1]], color: '#c8e0ff' }); } }); } } },
  wanderhaendler: { name: 'Wandernder Händler', desc: 'Ein Händler hat sich in dieses Gebiet verirrt.', setup(run) { run.wantMerchant = true; } },
  schatzjagd: { name: 'Schatzfieber', desc: 'Mehr Truhen sind versteckt.', setup(run) { run.extraChests = 3; } },
  ruhe: { name: 'Trügerische Ruhe', desc: 'Weniger Gegner – dafür sind sie verderbt.', setup(run) { run.enemyCountMul = 0.6; run.extraElites = (run.extraElites || 0) + 4; } },
};

// Verteidigungs-Totem (verbündetes Bauwerk)
class Totem extends Entity {
  constructor(x, y, z, o = {}) { super({ x, y, z, team: TEAM.HERO, hp: o.hp || 400, radius: 0.9, height: 3 }); this.isStructure = true; this.noGrav = true; this.knockRes = 1; }
  update(dt) { this.t += dt; if (this.flash > 0) this.flash -= dt; if (this.alive) G.run.dynLights.push([this.x, this.y + 3, this.z, 10, 2, 1.3, 0.5]); }
  physics() { }
  onDeath() { explode(this.x, this.y + 1, this.z, 3, 0, { col: [1, 0.6, 0.2] }); }
  draw(R) {
    if (!this.alive) return;
    const fl = this.flash > 0 ? 0.6 : 0;
    const m = M4.create(); M4.identity(m); M4.translate(m, this.x, this.y + 0.4, this.z); M4.scale(m, 1.6, 0.8, 1.6); R.pushBox(m, 0.5, 0.5, 0.55, 0, fl, 1, MAT.stone);
    M4.identity(m); M4.translate(m, this.x, this.y + 1.8, this.z); M4.scale(m, 0.7, 2.2, 0.7); R.pushBox(m, 0.55, 0.45, 0.35, 0, fl, 1, MAT.wood);
    M4.identity(m); M4.translate(m, this.x, this.y + 3.2, this.z); M4.rotateY(m, this.t); M4.scale(m, 0.6, 0.6, 0.6); R.pushBox(m, 1, 0.75, 0.3, 2, fl, 1, MAT.crystal);
    R.pushDecal(this.x, this.y + 0.05, this.z, 3, 5, 1, 0.7, 0.3, 0.6);
    UI.enemyBar(this);
  }
}
