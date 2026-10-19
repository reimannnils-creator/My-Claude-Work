// Laufzeit einer Mission (und des Lagers): Level aufbauen, Begegnungen, Ziele, Beute, Abschluss.

const LORE_TEXTS = [
  ['Verwitterte Tafel', 'Als der Stern vom Himmel fiel, zerbrach er in tausend Splitter. Wer einen hält, hört ihn singen.'],
  ['Notiz eines Händlers', 'Wer durch die Schlucht reist, sollte Wasser, Pfeile und einen schnellen Esel mitnehmen. Ich hatte nur den Esel.'],
  ['Gravur am Stein', 'Lichtwacht wurde erbaut, damit das Licht nie erlischt. Solange ein Feuer brennt, gibt es Hoffnung.'],
  ['Tagebuchseite', 'Morvaine war einst Hüterin der Splitter. Dann begann sie zuzuhören, was sie flüsterten …'],
  ['Kinderreim', 'Ein Splitter rot, ein Splitter blau, der Riss geht auf, wir wissen’s genau.'],
  ['Warnschild', 'Achtung: Verderbte Käfer explodieren. Bitte nicht streicheln.'],
  ['Altes Lied', 'Über Auen, Forst und Eis, zieht der Held mit Mut und Schweiß. Wo die Asche schwelt und brennt, dort ist der Weg, der niemand kennt.'],
  ['Brief einer Mutter', 'Komm bald heim, Kleiner. Und vergiss nicht, dein Schwert zu putzen.'],
  ['Inschrift der Wächter', 'Wir bewachen den Weg. Wir bewachen die Splitter. Wir bewachen einander.'],
  ['Forscherbericht', 'Die Prismawelt ist keine andere Welt – sie ist unsere, gesehen durch einen Splitter.'],
  ['Kritzelei', 'Hier war Oskar. Schon wieder.'],
  ['Runenstein', 'Die vier Feuer im Norden, Süden, Osten und Westen halten die Risse geschlossen. Zwei sind bereits erloschen.'],
];

class Run {
  constructor(spec, o = {}) {
    this.spec = spec; this.kind = o.kind || 'level'; this.threat = o.threat || 1;
    this.entities = []; this.projectiles = []; this.zones = []; this.telegraphs = []; this.pickups = []; this.props = []; this.allies = [];
    this.stuck = []; this.domes = []; this.waves = []; this.beams = []; this.dynLights = []; this.staticLights = [];
    this.done = new Set(o.done || []); this.time = 0; this.finished = false; this.failed = false;
    this.stats = { kills: 0, elites: 0, chests: 0, deaths: 0, potions: 0, artifacts: 0, gold: 0, items: [], lore: 0, secrets: 0, xp: 0 };
    this.enemyHp = 1; this.enemyDmg = 1; this.goldMul = 1; this.lootLuck = 0; this.enemyCountMul = 1; this.revives = 3;
    this.title = spec.name; this.occupied = []; this.sides = []; this.objective = {};
  }
  get rng() { return this.L.rng; }
  // ---------- Aufbau ----------
  build() {
    const spec = this.spec;
    const sc = levelScaling(spec, this.threat);
    this.enemyLevel = sc.enemyLevel; this.enemyHp = sc.enemyHp; this.enemyDmg = sc.enemyDmg; this.lootPower = sc.lootPower; this.threatTier = sc.threatTier;
    this.L = generateLevel({ seed: spec.seed + this.threat * 7, biome: spec.biome, rooms: spec.rooms, boss: !!spec.boss, arena: spec.obj === 'arena' || spec.obj === 'verteidigen', bigEnd: spec.obj === 'jagd', sideRooms: spec.sideRooms });
    this.bio = this.L.bio; this.world = this.L.world;
    this.env = JSON.parse(JSON.stringify(this.bio.env)); this.env.sunDir = V3.norm(this.env.sunDir);
    this.explored = new Uint8Array(this.L.W * this.L.D);
    this.roomState = this.L.rooms.map((r) => ({ id: r.id, entered: false, triggered: false, cleared: r.kind === 'start', wave: 0, waves: 0 }));
    // Ereignis
    const er = RNG(spec.seed * 3 + this.threat);
    if (spec.event) this.event = Object.assign({ id: spec.event }, LEVEL_EVENTS[spec.event]);
    else if (!spec.boss && spec.idx !== 1 && er() < 0.38) { const k = er.pick(Object.keys(LEVEL_EVENTS)); this.event = Object.assign({ id: k }, LEVEL_EVENTS[k]); }
    if (this.event) this.event.setup(this);
    // Ziel
    this.objective = Object.assign({ type: spec.obj }, {});
    this.objDef = OBJECTIVES[spec.obj] || OBJECTIVES.portal;
    // Nebenquests (1–2)
    const sq = Object.keys(SIDEQUESTS);
    this.sides = [];
    const nSide = spec.idx === 1 && spec.chapter === 1 ? 1 : er() < 0.5 ? 2 : 1;
    const pick = er.shuffle(sq.slice());
    for (const k of pick) { if (this.sides.length >= nSide) break; if (spec.obj === 'boss' && (k === 'zeit' || k === 'geheim' || k === 'versteckt')) continue; this.sides.push({ id: k, def: SIDEQUESTS[k], st: {} }); }
    this.placeKeyProps();
    this.objDef.setup(this, this.objective);
    for (const s of this.sides) { s.def.setup(this, s.st); if (s.st.skip) s.dead = true; }
    this.sides = this.sides.filter((s) => !s.dead);
    this.placeExtras();
    this.planEncounters();
    this.flow = new FlowField(this.L); this.flowT = 0;
    // Lichter aus der Generierung
    this.staticLights = this.L.lights.slice();
    for (const f of this.L.fires) this.fires = (this.fires || []).concat([f]);
    this.fires = this.fires || [];
    // Modell-Deko (35_dress.js, Biom-Kits) in statische Batches backen
    if (typeof dressLevel === 'function') this.dressInfo = dressLevel(this);
    // Umgebungsleben (Vögel, Falter, Fische …), falls definiert
    if (typeof spawnWildlife === 'function') { try { spawnWildlife(this); } catch (e) { console.error('Wildlife: ' + e.message); } }
  }
  endRoom() { return this.L.rooms.find((r) => r.kind === 'end') || this.L.rooms[this.L.rooms.length - 1]; }
  isExplored(o) { const k = Math.floor(o.z) * this.L.W + Math.floor(o.x); return k >= 0 && k < this.explored.length && this.explored[k]; }
  addProp(p) { if (this.done.has(p.id)) { p.done = true; if (p instanceof Shrine) p.lit = true; if (p instanceof RunePillar) p.on = true; if (p instanceof Chest) p.open = 1; } this.props.push(p); return p; }
  addPickup(p) { if (p.id && this.done.has(p.id)) return null; this.pickups.push(p); return p; }
  markDone(id) { if (id) this.done.add(id); }
  placeKeyProps() {
    const L = this.L, r = this.rng;
    // Start
    const st = L.rooms[0];
    this.start = findSpot(L, st.x, st.z, 2, r);
    this.addProp(new Shrine(st.x + 2.5, L.floor[Math.floor(st.z) * L.W + Math.floor(st.x + 2.5)], st.z, { id: 'shrine_start', lit: true }));
    this.checkpoint = this.props[this.props.length - 1];
    this.occupied.push([st.x + 2.5, st.z], [this.start[0], this.start[2]]);
    // Portal im Endraum
    const end = this.endRoom();
    const ep = findSpot(L, end.x, end.z, 1, r);
    const behind = this.spec.obj === 'boss' || this.spec.obj === 'arena' || this.spec.obj === 'verteidigen' ? end.r * 0.55 : 0;
    const pa = Math.atan2(end.x - L.rooms[Math.max(0, end.id - 1)].x, end.z - L.rooms[Math.max(0, end.id - 1)].z);
    const px = end.x + Math.sin(pa) * behind, pz = end.z + Math.cos(pa) * behind;
    const pk = Math.floor(pz) * L.W + Math.floor(px);
    this.portal = this.addProp(new Portal(px, L.floor[pk] >= 0 ? L.floor[pk] : ep[1], pz, { id: 'portal', yaw: pa }));
    this.occupied.push([px, pz]);
    // Leuchtfeuer unterwegs
    L.rooms.filter((ro) => ro.main && ro.kind === 'room').forEach((ro, i) => { if (i % 2 === 1) { const s = findSpot(L, ro.x, ro.z, ro.r * 0.5, r, ro.r * 0.2, this.occupied); this.addProp(new Shrine(s[0], s[1], s[2], { id: 'shrine' + ro.id })); this.occupied.push([s[0], s[2]]); } });
    // Truhen
    const chestRooms = L.rooms.filter((ro) => ro.kind === 'side' || (ro.kind === 'room' && r() < 0.4));
    for (const ro of chestRooms) { const s = findSpot(L, ro.x, ro.z, ro.r * 0.6, r, ro.r * 0.2, this.occupied); this.addProp(new Chest(s[0], s[1], s[2], { id: 'chest' + ro.id, yaw: r.range(0, TAU), tier: ro.kind === 'side' && r() < 0.35 ? 'gold' : r() < 0.12 ? 'cursed' : 'normal' })); this.occupied.push([s[0], s[2]]); }
  }
  placeExtras() {
    const L = this.L, r = this.rng;
    const rooms = L.rooms.filter((ro) => ro.kind !== 'start');
    const extraChests = (this.extraChests || 0) + (this.wantGoldChest ? 1 : 0);
    for (let i = 0; i < extraChests; i++) { const ro = r.pick(rooms); const s = findSpot(L, ro.x, ro.z, ro.r * 0.8, r, ro.r * 0.3, this.occupied); this.addProp(new Chest(s[0], s[1], s[2], { id: 'xchest' + i, tier: i === 0 && this.wantGoldChest ? 'gold' : 'normal', yaw: r.range(0, TAU) })); this.occupied.push([s[0], s[2]]); }
    // Lore-Steine
    const nl = (this.wantLore || 0) + (r() < 0.6 ? 1 : 0);
    for (let i = 0; i < nl; i++) { const ro = r.pick(rooms); const s = findSpot(L, ro.x, ro.z, ro.r * 0.7, r, ro.r * 0.3, this.occupied); const t = r.pick(LORE_TEXTS); this.addProp(new LoreStone(s[0], s[1], s[2], { id: 'lore' + i, title: t[0], text: t[1], yaw: r.range(0, TAU) })); this.occupied.push([s[0], s[2]]); }
    // Geheimraum hinter rissiger Wand
    if (this.wantSecret || r() < 0.35) this.makeSecret();
    // Nester
    for (let i = 0; i < (this.wantNests || 0); i++) { const ro = r.pick(rooms); this.roomState[ro.id].nest = (this.roomState[ro.id].nest || 0) + 1; }
    // Händler
    if (this.wantMerchant) { const ro = r.pick(rooms.filter((x) => x.kind === 'room') || rooms); const s = findSpot(L, ro.x, ro.z, ro.r * 0.5, r, 0, this.occupied); const npc = new NPC(s[0], s[1], s[2], { name: 'Wanderhändlerin Ylva', title: 'Händlerin', role: 'merchant', look: { skin: '#e8b48e', hair: '#5a3a1a', shirt: '#8a5a2a', pants: '#3a2a1a', pack: '#6a4a2a', hat: 'kappe', hatCol: '#3a6a5a', longHair: true }, onTalk: () => UI.open('shop', { kind: 'wander' }) }); this.entities.push(npc); this.occupied.push([s[0], s[2]]); }
  }
  makeSecret() {
    const L = this.L, r = this.rng, W = L.W;
    // Suche eine Wandstelle neben einem Raum, hinter der Platz ist
    for (let tries = 0; tries < 80; tries++) {
      const ro = r.pick(L.rooms.filter((x) => x.kind !== 'end'));
      const a = r.range(0, TAU);
      let x = ro.x, z = ro.z, prevFloor = null;
      for (let d = 0; d < ro.r + 6; d += 0.5) {
        x = ro.x + Math.cos(a) * d; z = ro.z + Math.sin(a) * d;
        const k = Math.floor(z) * W + Math.floor(x);
        if (L.floor[k] >= 0 && L.walk[k] === 1) prevFloor = [Math.floor(x), Math.floor(z), L.floor[k]];
        else if (prevFloor) break;
      }
      if (!prevFloor) continue;
      const [fx, fz, fh] = prevFloor;
      const dx = Math.round(Math.cos(a)), dz = Math.round(Math.sin(a));
      if (!dx && !dz) continue;
      // Kammer 5x5 hinter 2 Blöcken Wand
      const cx = fx + dx * 5, cz = fz + dz * 5;
      if (cx < 4 || cz < 4 || cx >= W - 4 || cz >= L.D - 4) continue;
      let ok = true;
      for (let zz = cz - 2; zz <= cz + 2 && ok; zz++) for (let xx = cx - 2; xx <= cx + 2; xx++) if (L.floor[zz * W + xx] >= 0) ok = false;
      if (!ok) continue;
      // Kammer und Gang ausheben
      const blocks = [];
      for (let zz = cz - 2; zz <= cz + 2; zz++) for (let xx = cx - 2; xx <= cx + 2; xx++) { for (let y = fh; y < fh + 4; y++) this.world.set(xx, y, zz, 0); this.world.set(xx, fh - 1, zz, B.PLANKS); L.floor[zz * W + xx] = fh; L.walk[zz * W + xx] = 1; L.hmap[zz * W + xx] = fh; }
      for (let s = 1; s <= 3; s++) { const xx = fx + dx * s, zz = fz + dz * s; for (const o of [-1, 0, 1]) { const ax = xx + (dz ? o : 0), az = zz + (dx ? o : 0); for (let y = fh; y < fh + 3; y++) { if (this.world.get(ax, y, az)) { if (s <= 2) blocks.push([ax, y, az]); else this.world.set(ax, y, az, 0); } } this.world.set(ax, fh - 1, az, B.COBBLE); } }
      // Riss-Markierung: Wand bleibt bis zum Zerschlagen
      const wx = fx + dx * 1 + 0.5, wz = fz + dz * 1 + 0.5;
      for (const b of blocks) if (b[1] === fh || b[1] === fh + 1) this.world.set(b[0], b[1], b[2], B.COBBLE);
      this.addProp(new CrackedWall(wx, fh, wz, { id: 'secretwall', blocks }));
      const chest = this.addProp(new Chest(cx + 0.5, fh, cz + 0.5, { id: 'secretchest', tier: 'gold', yaw: Math.atan2(-dx, -dz) }));
      this.staticLights = this.staticLights || [];
      this.L.lights.push([cx + 0.5, fh + 2.5, cz + 0.5, 6, 1.4, 1.1, 0.5]);
      if (this.done.has('secretwall')) { for (const b of blocks) this.world.set(b[0], b[1], b[2], 0); }
      return true;
    }
    return false;
  }
  rebuildWalk() {
    const L = this.L;
    for (let i = 0; i < L.W * L.D; i++) {
      const xx = i % L.W, zz = (i / L.W) | 0;
      if (L.floor[i] < 0) continue;
      L.walk[i] = this.world.clearAt(xx + 0.5, zz + 0.5, L.floor[i], 1.8) ? (this.world.get(xx, L.floor[i] - 1, zz) === B.LAVA ? 2 : 1) : 0;
    }
  }
  // Begegnungen je Raum planen
  planEncounters() {
    const r = this.rng, pool = this.bio.enemies.filter((id) => ENEMIES[id]);
    if (!pool.length) return;
    const rooms = this.L.rooms;
    let elites = this.extraElites || 0;
    for (const ro of rooms) {
      const rs = this.roomState[ro.id];
      if (ro.kind === 'start' || rs.noEncounter) continue;
      const big = ro.r / 8;
      const base = Math.round((3 + this.threat * 0.35 + this.spec.chapter * 0.3) * big * this.enemyCountMul * (ro.kind === 'side' ? 0.7 : 1));
      let waves = 1;
      if (rs.arena) waves = rs.arena;
      else if (ro.kind === 'end' && !this.spec.boss) waves = 2;
      else if (r() < 0.3) waves = 2;
      rs.waves = waves; rs.plan = [];
      for (let w = 0; w < waves; w++) {
        const list = [];
        const n = Math.max(2, Math.round(base * (rs.arena ? 0.8 + w * 0.15 : 1)));
        // Gruppen aus 1–3 Gegnertypen
        const types = r.shuffle(pool.slice()).slice(0, r.int(1, 3));
        for (let i = 0; i < n; i++) list.push({ id: r.pick(types) });
        if ((rs.extraGuards || 0) > 0 && w === 0) for (let i = 0; i < rs.extraGuards; i++) list.push({ id: r.pick(types) });
        if (elites > 0 && (w === waves - 1)) { list[0].elite = true; elites--; }
        else if (r() < 0.12 + this.threat * 0.02) list[0].elite = true;
        if (this.bio.elite && ENEMIES[this.bio.elite] && (rs.arena ? w === waves - 1 : r() < 0.2)) list.push({ id: this.bio.elite });
        rs.plan.push(list);
      }
      if (rs.crystal) rs.plan[0].push({ id: 'verderbniskristall', center: true });
      if (rs.leader) rs.plan[rs.plan.length - 1].push({ id: this.bio.elite && ENEMIES[this.bio.elite] ? this.bio.elite : pool[0], leader: true });
      for (let i = 0; i < (rs.nest || 0); i++) rs.plan[0].push({ id: 'nest' });
      rs.lock = !!rs.arena || (ro.kind === 'end' && waves > 1) || r() < 0.15;
      rs.ambush = r() < (this.ambushChance || 0.25);
      // Wachen schon vorhanden (nicht alle Räume per Auslöser)
      rs.preplaced = !rs.lock && !rs.ambush && r() < 0.55;
    }
    // Vorplatzierte Gruppen gleich erzeugen (schlafend)
    for (const ro of rooms) { const rs = this.roomState[ro.id]; if (rs.preplaced && rs.plan) { this.spawnWave(ro, rs.plan[0], false); rs.wave = 1; rs.triggered = true; rs.preWave = true; } }
  }
  spawnWave(ro, list, fx = true) {
    const r = this.rng;
    const spawned = [];
    for (const e of list) {
      if (e.center) { const s = findSpot(this.L, ro.x, ro.z, ro.r * 0.3, r, 0, this.occupied); const x = spawnEnemy(e.id, s[0], s[2], { spawnFx: fx, aggro: false }); if (x) { x.roomId = ro.id; spawned.push(x); } continue; }
      const s = findSpot(this.L, ro.x, ro.z, ro.r * 0.85, r, ro.r * 0.2, []);
      const en = spawnEnemy(e.id, s[0], s[2], { spawnFx: fx, aggro: fx, elite: e.elite });
      if (!en) continue;
      en.roomId = ro.id;
      if (e.leader) { en.isLeader = true; en.maxHp *= 4; en.hp = en.maxHp; en.dmg *= 1.3; en.scale *= 1.35; en.radius *= 1.3; en.height *= 1.35; en.elite = true; en.affixes = en.affixes || []; en.auraCol = [1, 0.4, 0.2]; en.bossName = this.objective.leaderName + ' (' + en.type.name + ')'; this.bossBar = en; en.boss = false; }
      spawned.push(en);
    }
    return spawned;
  }
  lockRoom(ro) {
    if (this.roomState[ro.id].barriers) return;
    const L = this.L, W = L.W, bars = [];
    for (let zz = Math.floor(ro.z - ro.r - 3); zz <= ro.z + ro.r + 3; zz++) for (let xx = Math.floor(ro.x - ro.r - 3); xx <= ro.x + ro.r + 3; xx++) {
      if (xx < 0 || zz < 0 || xx >= W || zz >= L.D) continue;
      const k = zz * W + xx; if (L.region[k] < 1000) continue;
      const d = Math.hypot(xx + 0.5 - ro.x, zz + 0.5 - ro.z);
      if (d < ro.r * 0.95 || d > ro.r * 0.95 + 1.6) continue;
      for (let y = L.floor[k]; y < L.floor[k] + 3; y++) if (!this.world.get(xx, y, zz)) { this.world.set(xx, y, zz, B.BARRIER); bars.push([xx, y, zz]); }
    }
    this.roomState[ro.id].barriers = bars;
    if (bars.length) { AUDIO.play('barrier', 0.9); UI.toast('Der Weg ist versiegelt!', 'warn'); }
    this.world.remesh(G.R, 99);
  }
  unlockRoom(ro) {
    const rs = this.roomState[ro.id]; if (!rs.barriers) return;
    for (const b of rs.barriers) { this.world.set(b[0], b[1], b[2], 0); FX.add({ x: b[0] + 0.5, y: b[1] + 0.5, z: b[2] + 0.5, vy: 2, life: 0.6, size: 0.3, col: [0.8, 0.4, 1] }); }
    rs.barriers = null; this.world.remesh(G.R, 99); AUDIO.play('barrier', 0.7);
  }
  unlockEnd() { this.endLocked = false; const end = this.endRoom(); this.unlockRoom(end); }
  portalOpen() { if (this.kind !== 'level') return true; return this.objDef.portalOpen ? this.objDef.portalOpen(this, this.objective) : true; }
  objectiveEvent(type, payload, extra) {
    if (this.objDef.event) this.objDef.event(this, this.objective, type, payload, extra);
    for (const s of this.sides) if (s.def.event && !s.complete) s.def.event(this, s.st, type, payload, extra);
    if (type === 'chest') for (const s of this.sides) if (s.def.event && !s.complete) { /* bereits oben */ }
  }
  onChest(c) { this.objectiveEvent('chest', c); }
  questLines() {
    const out = [{ title: this.objDef.name }];
    for (const l of this.objDef.lines(this, this.objective)) out.push(l);
    for (const s of this.sides) out.push({ text: s.def.text(this, s.st), done: !!s.complete, side: true });
    return out;
  }
  questMarkers() { return this.objDef.markers ? this.objDef.markers(this, this.objective) : []; }
  // ---------- Beute ----------
  dropLoot(x, y, z, o = {}) {
    const r = RNG((Math.random() * 1e9) | 0);
    const gold = Math.round((o.gold || 0) * this.goldMul * (1 + (G.stats ? G.stats.gold : 0)));
    for (let i = 0; i < Math.min(12, Math.ceil(gold / 5)); i++) this.pickups.push(new Pickup('gold', x, y, z, { amount: Math.ceil(gold / Math.ceil(gold / 5)) }));
    for (let i = 0; i < (o.items || 0); i++) {
      const it = genItem(r, { power: this.lootPower + r.int(-1, 2), threat: this.threatTier, luck: this.lootLuck + (G.stats ? G.stats.loot : 0), minRarity: o.minRarity || 0, rift: this.spec.rift && r() < 0.15 });
      this.pickups.push(new Pickup('item', x, y, z, { item: it }));
    }
    if (o.food) this.pickups.push(new Pickup('food', x, y, z));
    if (o.arrows) this.pickups.push(new Pickup('arrows', x, y, z));
    if (o.shards) this.pickups.push(new Pickup('shards', x, y, z, { amount: o.shards }));
  }
  addGold(n) { G.profile.gold += n; this.stats.gold += n; }
  addShards(n) { G.profile.shards += n; }
  collectItem(it) {
    const prof = G.profile;
    if (prof.inv.length >= INV_MAX) { UI.toast('Inventar voll! Zerlege Gegenstände.', 'warn'); this.pickups.push(new Pickup('item', G.player.x, G.player.y + 1, G.player.z, { item: it, delay: 3 })); return; }
    prof.inv.unshift(it); this.stats.items.push(it);
    UI.lootFeed(it); AUDIO.play(it.rarity >= 2 ? 'magic' : 'pickup', 0.7);
    if (it.rarity === 3) UI.toast('Einzigartig: ' + itemName(it), 'gold');
  }
  addXP(n) {
    const prof = G.profile; if (prof.level >= MAX_LEVEL) return;
    prof.xp += n; this.stats.xp += n;
    while (prof.xp >= xpForLevel(prof.level) && prof.level < MAX_LEVEL) {
      prof.xp -= xpForLevel(prof.level); prof.level++; prof.runePoints++;
      G.player.applyStats(); G.player.hp = G.player.maxHp;
      FXK.levelUp(G.player.x, G.player.y, G.player.z); AUDIO.play('levelUp', 1);
      UI.toast(`Stufe ${prof.level}! +1 Runenpunkt`, 'gold');
    }
  }
  onEnemyKilled(e, src) {
    this.stats.kills++; if (e.elite) this.stats.elites++;
    G.profile.stats.kills = (G.profile.stats.kills || 0) + 1;
    const extra = src && src.isPlayer ? (this._lastKind || null) : null;
    this.objectiveEvent('kill', e, extra);
    if (typeof HUBQ !== 'undefined') HUBQ.onKill(e, this);
    if (e.noDrops || e.summoner) { this.addXP(Math.round(e.type.xp * 0.3)); return; }
    const t = e.type;
    this.addXP(Math.round(t.xp * (e.elite ? 3 : 1) * (1 + this.threat * 0.08)));
    const ess = Math.round((t.ess || 1) * (e.elite ? 4 : 1));
    for (let i = 0; i < ess; i++) this.pickups.push(new Pickup('essence', e.x, e.y + 1, e.z, { amount: 4, delay: 0.1 }));
    const r = rnd();
    const lootP = (t.loot || 0.05) * (e.elite ? 6 : 1) * (1 + this.lootLuck) + (G.stats ? G.stats.loot * 0.05 : 0);
    this.dropLoot(e.x, e.y + 1, e.z, { gold: (t.gold || 1) * rnd.range(1, 3) * (e.elite ? 4 : 1), items: rnd() < lootP ? 1 : 0, minRarity: e.elite ? 1 : 0, food: rnd() < 0.04 ? 1 : 0, arrows: rnd() < 0.06 ? 1 : 0, shards: e.dropShards || (e.elite && rnd() < 0.3 ? 1 : 0) });
    if (e.boss) this.dropLoot(e.x, e.y + 1, e.z, { gold: 200, items: 3, minRarity: 2, shards: 3 });
  }
  // ---------- Aktualisierung ----------
  update(dt) {
    const p = G.player;
    if (!G.cutscene && !this.finished) this.time += dt;
    this.dynLights.length = 0;
    // erkundete Felder
    if (p) {
      const L = this.L, R0 = 9, px = Math.floor(p.x), pz = Math.floor(p.z);
      for (let dz = -R0; dz <= R0; dz++) for (let dx = -R0; dx <= R0; dx++) { if (dx * dx + dz * dz > R0 * R0) continue; const x = px + dx, z = pz + dz; if (x >= 0 && z >= 0 && x < L.W && z < L.D) this.explored[z * L.W + x] = 1; }
    }
    // Flussfeld
    this.flowT -= dt;
    if (this.flowT <= 0 && p) { this.flowT = 0.35; this.flow.compute(p.x, p.z, 46); }
    // Räume betreten / Begegnungen
    if (p && p.alive && this.kind === 'level') this.updateRooms(dt);
    // Ziel & Nebenquests
    if (this.objDef && this.objDef.update) this.objDef.update(this, this.objective, dt);
    for (const s of this.sides) { if (s.def.update && !s.complete) s.def.update(this, s.st, dt); if (!s.complete && s.def.done(this, s.st)) this.completeSide(s); }
    if (this.event && this.event.update) this.event.update(this, dt);
    // Entitäten
    for (const e of this.entities) e.update(dt);
    if (this.entities.some((e) => e.remove)) { this.entities = this.entities.filter((e) => !e.remove); this.allies = this.allies.filter((e) => !e.remove); }
    updateProjectiles(dt); updateZones(dt); updateTelegraphs(dt); updateBossFx(dt);
    for (const pr of this.props) pr.update(dt);
    for (const pk of this.pickups) pk.update(dt);
    this.pickups = this.pickups.filter((pk) => pk.alive);
    for (const s of this.stuck) s.t += dt;
    this.stuck = this.stuck.filter((s) => s.t < 10);
    for (const d of this.domes) d.t -= dt;
    this.domes = this.domes.filter((d) => d.t > 0);
    // Begleiter aus Talismanen (dauerhaft)
    this.syncPermanentCompanions(dt);
    // Musik-Intensität
    const fighting = this.entities.some((e) => e.alive && e.team === TEAM.ENEMY && e.aggro && p && e.dist(p) < 18);
    if (!this.bossActive) AUDIO.setIntensity(fighting ? 0.85 : 0.15);
    // Interaktions-Hinweis
    UI.setPrompt(p && p.alive && p.interactTgt && !G.cutscene ? p.interactTgt.prompt : null);
    // Umgebungspartikel
    this.ambient(dt);
    // Feuerstellen
    for (const f of this.fires) if (p && Math.hypot(f[0] - p.x, f[2] - p.z) < 30 && rnd() < 0.5) FX.add({ x: f[0] + rnd.range(-0.2, 0.2), y: f[1], z: f[2] + rnd.range(-0.2, 0.2), vy: 1.8, life: 0.6, size: 0.22, size2: 0.03, col: [1, 0.75, 0.3], col2: [1, 0.25, 0.05] });
    // Nester (falls vorhanden) und Kristalle werden über Gegnerlogik aktualisiert
  }
  updateRooms(dt) {
    const p = G.player;
    for (const ro of this.L.rooms) {
      const rs = this.roomState[ro.id];
      const d = Math.hypot(p.x - ro.x, p.z - ro.z);
      if (!rs.entered && d < ro.r * 0.8) { rs.entered = true; this.onEnterRoom(ro, rs); }
      if (rs.triggered && !rs.cleared) {
        const alive = this.entities.some((e) => e.alive && e.team === TEAM.ENEMY && e.roomId === ro.id && !e.isStructureEnemy);
        if (!alive) {
          if (rs.wave < rs.waves) {
            rs.nextT = (rs.nextT ?? 1.2) - dt;
            if (rs.nextT <= 0) { rs.nextT = 1.2; const list = rs.plan[rs.wave]; rs.wave++; this.spawnWave(ro, list, true); if (rs.waves > 1) UI.toast(`Welle ${rs.wave}/${rs.waves}`, 'warn'); }
          } else {
            rs.cleared = true; this.unlockRoom(ro);
            if (rs.lock || rs.waves > 1) { AUDIO.play('quest', 0.6); this.dropLoot(ro.x, this.L.floor[Math.floor(ro.z) * this.L.W + Math.floor(ro.x)] + 1, ro.z, { gold: 20 + this.threat * 4, items: rs.arena ? 2 : 1, food: 1 }); }
          }
        }
      }
    }
  }
  onEnterRoom(ro, rs) {
    if (ro.kind === 'start' || rs.noEncounter) { rs.cleared = rs.cleared || ro.kind === 'start'; return; }
    if (rs.preWave) { for (const e of this.entities) if (e.roomId === ro.id && e.alive) e.aggro = true; return; }
    if (rs.triggered || !rs.plan) return;
    rs.triggered = true;
    if (rs.lock) this.lockRoom(ro);
    rs.wave = 1; this.spawnWave(ro, rs.plan[0], true);
    if (rs.ambush) UI.toast('Hinterhalt!', 'warn');
  }
  completeSide(s) {
    s.complete = true;
    const rw = s.def.reward || {};
    UI.toast('Nebenquest erfüllt: ' + s.def.name, 'gold'); AUDIO.play('quest', 0.9);
    const p = G.player;
    if (rw.gold) this.addGold(rw.gold);
    if (rw.shards) this.addShards(rw.shards);
    if (rw.xp) this.addXP(rw.xp);
    if (rw.item && p) this.dropLoot(p.x, p.y + 1.5, p.z, { items: rw.item, minRarity: 1 });
    G.profile.stats.sides = (G.profile.stats.sides || 0) + 1;
  }
  syncPermanentCompanions(dt) {
    const S = G.stats; if (!S || !G.player) return;
    const want = S.flags.companions || [];
    for (const w of want) {
      const have = this.allies.find((a) => a.isCompanion && a.permanent && a.slot === w.slot && a.kind === w.kind);
      if (!have) { if ((w._cool = (w._cool || 0) - dt) <= 0) { summonCompanion(w.kind, { permanent: true, slot: w.slot, power: w.power || 1 }); w._cool = 12; } }
    }
  }
  ambient(dt) {
    const p = G.player; if (!p) return;
    const a = this.bio.ambient;
    // Eigene Ambient-Effekte je Biom (AMBIENT_FX in 35_dress.js), z. B. AMBIENT_FX.blaetter = (run, p, dt) => {...}
    if (AMBIENT_FX[a]) { AMBIENT_FX[a](this, p, dt); return; }
    const n = rnd() < dt * 20 ? 1 : 0;
    for (let i = 0; i < n; i++) {
      const x = p.x + rnd.range(-14, 14), z = p.z + rnd.range(-14, 14), y = p.y + rnd.range(0, 6);
      if (a === 'snow') FX.add({ x, y: y + 6, z, vx: rnd.range(-0.5, 0.5), vy: -1.5, life: 4, size: 0.08, col: [1, 1, 1], add: false, a: 0.8, shape: 0, drag: 0 });
      else if (a === 'fireflies') FX.add({ x, y: p.y + rnd.range(0.5, 3), z, vx: rnd.range(-0.3, 0.3), vy: rnd.range(-0.2, 0.2), life: 3, size: 0.09, col: [0.9, 1, 0.4], shape: 1, drag: 0 });
      else if (a === 'embers') FX.add({ x, y: p.y, z, vx: rnd.range(-0.4, 0.4), vy: rnd.range(0.8, 2), life: 3, size: 0.07, col: [1, 0.5, 0.1], shape: 0, drag: 0 });
      else if (a === 'sparkles') FX.add({ x, y, z, vy: 0.3, life: 2, size: 0.08, col: hsl(rnd(), 0.8, 0.7), shape: 1, drag: 0 });
      else if (a === 'motes') FX.add({ x, y, z, vy: 0.2, life: 3, size: 0.06, col: [0.6, 0.8, 1], shape: 1, drag: 0 });
      else if (a === 'dust') FX.add({ x, y: p.y + rnd.range(0.2, 2), z, vx: rnd.range(0.5, 1.5), life: 3, size: 0.25, col: [0.9, 0.75, 0.5], add: false, a: 0.2, shape: 1, drag: 0 });
      else if (a === 'pollen') FX.add({ x, y: p.y + rnd.range(0.5, 3), z, vx: rnd.range(-0.3, 0.3), vy: 0.1, life: 4, size: 0.05, col: [1, 1, 0.8], shape: 1, drag: 0 });
    }
  }
  // ---------- Zeichnen ----------
  draw(R) {
    const p = G.player;
    for (const l of this.L.lights) if (!p || Math.hypot(l[0] - p.x, l[2] - p.z) < 40) R.addLight(l[0], l[1], l[2], l[3], l[4], l[5], l[6]);
    for (const l of this.dynLights) R.addLight(l[0], l[1], l[2], l[3], l[4], l[5], l[6]);
    UI.beginLabels();
    for (const e of this.entities) {
      if (G.cam && !G.cam.sphereVisible(e.x, e.y + e.height / 2, e.z, Math.max(e.height, 2))) continue;
      e.draw(R);
      if (e.team === TEAM.ENEMY && e.alive && !e.boss && !G.cutscene && (e.hp < e.maxHp || e.elite) && e !== this.bossBar) UI.enemyBar(e);
    }
    for (const pr of this.props) { if (G.cam && !G.cam.sphereVisible(pr.x, pr.y + 1, pr.z, 4)) continue; pr.draw(R); }
    for (const pk of this.pickups) pk.draw(R);
    drawProjectiles(R); drawZones(R); drawTelegraphs(R);
    for (const d of this.domes) { R.pushDecal(d.x, d.y + 0.05, d.z, d.r, 4, 1, 0.9, 0.4, 0.8); for (let i = 0; i < 3; i++) { const a = rnd() * TAU, h = rnd() * Math.PI / 2; FX.add({ x: d.x + Math.cos(a) * Math.cos(h) * d.r, y: d.y + Math.sin(h) * d.r, z: d.z + Math.sin(a) * Math.cos(h) * d.r, life: 0.3, size: 0.12, col: [1, 0.9, 0.5], shape: 0 }); } }
    // Requisiten (Gras, Blumen)
    this.drawProps(R);
    if (this.kind === 'hub' && this.drawHubExtras) this.drawHubExtras(R);
    UI.endLabels();
  }
  drawProps(R) {
    const p = G.player, cam = G.cam; if (!p) return;
    const t = G.time;
    for (const pr of this.L.props) {
      const dx = pr.x - cam.target[0], dz = pr.z - cam.target[2];
      if (dx * dx + dz * dz > 900) continue;
      const sway = Math.sin(t * 2 + pr.x * 0.7 + pr.z) * 0.12;
      if (pr.k === 'grass') { R.pushCube(pr.x, pr.y + 0.18 * pr.s, pr.z, 0.06, 0.36 * pr.s, 0.06, 0.4, 0.7, 0.25, 0, pr.c, 1, sway); R.pushCube(pr.x + 0.12, pr.y + 0.14 * pr.s, pr.z + 0.05, 0.05, 0.28 * pr.s, 0.05, 0.45, 0.75, 0.3, 0, pr.c + 1, 1, -sway); }
      else if (pr.k === 'flower') { const fc = [[1, 0.85, 0.2], [0.95, 0.35, 0.4], [0.6, 0.6, 1], [1, 1, 1]][pr.c]; R.pushCube(pr.x, pr.y + 0.2 * pr.s, pr.z, 0.04, 0.4 * pr.s, 0.04, 0.35, 0.65, 0.25, 0, 0, 1, sway); R.pushCube(pr.x + sway * 0.4, pr.y + 0.42 * pr.s, pr.z, 0.16, 0.12, 0.16, fc[0], fc[1], fc[2], 0.1); }
      else if (pr.k === 'reed') { R.pushCube(pr.x, pr.y + 0.5 * pr.s, pr.z, 0.06, 1.0 * pr.s, 0.06, 0.45, 0.55, 0.3, 0, 0, 1, sway); R.pushCube(pr.x + sway * 0.8, pr.y + 1.05 * pr.s, pr.z, 0.1, 0.25, 0.1, 0.4, 0.28, 0.15); }
      else if (pr.k === 'lily') R.pushCube(pr.x, pr.y - 0.15, pr.z, 0.5, 0.04, 0.5, 0.3, 0.6, 0.25);
      else if (pr.k === 'web') { R.pushCube(pr.x, pr.y + 0.8, pr.z, 1.2, 1.2, 0.02, 0.9, 0.9, 0.95, 0.1, pr.c, 0.6); }
    }
  }
  // ---------- Abschluss ----------
  onPlayerDeath() {
    if (G.stats && G.stats.flags.phoenix && !this.phoenixUsed) { this.phoenixUsed = true; setTimeout(() => { const p = G.player; p.revive(p.x, p.y, p.z); p.hp = p.maxHp * 0.3; UI.toast('Aus der Asche erhoben!', 'gold'); for (const c of [[1,.4,.5],[1,.85,.3],[.4,.8,1],[.6,1,.5],[.8,.5,1]]) FXK.explosion(p.x, p.y + 1, p.z, 1.6, c); }, 900); return; }
    this.stats.deaths++; G.profile.stats.deaths = (G.profile.stats.deaths || 0) + 1;
    if (this.kind !== 'level') { setTimeout(() => { const c = this.checkpoint; G.player.revive(c.x + 1.5, c.y, c.z); }, 1500); return; }
    if (this.revives > 0) {
      this.revives--;
      UI.toast(`Gefallen! Noch ${this.revives} Wiederbelebung(en)`, 'warn');
      setTimeout(() => { if (!G.run || G.run !== this) return; const c = this.checkpoint; G.player.revive(c.x + 1.5, this.world.groundAt(c.x + 1.5, c.z, c.y + 3), c.z); for (const e of this.entities) if (e.team === TEAM.ENEMY && e.alive && e.dist(G.player) < 8) { e.kx += (e.x - G.player.x) * 2; e.kz += (e.z - G.player.z) * 2; } }, 2600);
    } else setTimeout(() => this.failLevel('Alle Wiederbelebungen verbraucht.'), 2200);
  }
  failLevel(reason) { if (this.finished) return; this.finished = true; this.failed = true; GAME.onLevelFailed(this, reason); }
  completeLevel() { if (this.finished) return; this.finished = true; for (const s of this.sides) if (!s.complete && s.def.done(this, s.st)) this.completeSide(s); GAME.onLevelComplete(this); }
  startBoss(room) {
    const B = BOSS_DEFS[this.spec.boss]; if (!B) return;
    this.lockRoom(room); this.bossRoom = room;
    const e = spawnEnemy(B.enemy, room.x, room.z, { aggro: true });
    e.bossName = B.name; this.bossBar = e; this.bossActive = true; e.roomId = room.id;
    e.maxHp *= 1 + this.threat * 0.05; e.hp = e.maxHp;
    AUDIO.setSong(B.song || 'boss'); AUDIO.setIntensity(1);
    // Boss-spezifische Szene 'boss_<bossId>' falls registriert, sonst die allgemeine
    const bi = CUTSCENE.scripts['boss_' + this.spec.boss] ? 'boss_' + this.spec.boss : 'bossIntro';
    CUTSCENE.play(bi, { boss: e, def: B, run: this, room });
  }
  // ---------- Spielstand ----------
  snapshot() {
    const p = G.player;
    return {
      levelId: this.spec.id, rift: this.spec.rift ? this.spec.depth : 0, threat: this.threat, time: this.time, revives: this.revives,
      player: p ? { x: p.x, y: p.y, z: p.z, hp: p.hp, ess: p.ess, ammo: p.ammo, yaw: p.yaw } : null,
      done: Array.from(this.done), rooms: this.roomState.map((r) => (r.cleared ? 1 : 0)), checkpoint: this.checkpoint ? this.checkpoint.id : null,
      objective: { got: this.objective.got, killed: this.objective.killed, arrived: this.objective.arrived }, stats: Object.assign({}, this.stats, { items: [] }),
    };
  }
  restore(s) {
    this.time = s.time || 0; this.revives = s.revives ?? 3;
    if (s.stats) Object.assign(this.stats, s.stats, { items: [] });
    if (s.rooms) s.rooms.forEach((c, i) => { if (c && this.roomState[i]) { this.roomState[i].cleared = true; this.roomState[i].triggered = true; this.roomState[i].entered = true; this.roomState[i].wave = this.roomState[i].waves; } });
    // vorplatzierte Gegner in geräumten Räumen entfernen
    this.entities = this.entities.filter((e) => !(e.team === TEAM.ENEMY && e.roomId !== undefined && this.roomState[e.roomId] && this.roomState[e.roomId].cleared));
    if (s.objective) { if (s.objective.got !== undefined && this.objective.got !== undefined) this.objective.got = s.objective.got; if (s.objective.killed) this.objective.killed = true; }
    const cp = this.props.find((p) => p.id === s.checkpoint); if (cp) this.checkpoint = cp;
    if (s.done && s.done.includes('secretwall')) { const w = this.props.find((p) => p.id === 'secretwall'); if (w) { for (const b of w.blocks) this.world.set(b[0], b[1], b[2], 0); w.done = true; } }
  }
}
const INV_MAX = 150, MAX_LEVEL = 60;
