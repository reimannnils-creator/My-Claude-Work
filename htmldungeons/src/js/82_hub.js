// Lager Lichtwacht: gebautes Dorf mit Händlern, Kartentisch, Portal.

class MapTable extends Prop {
  constructor(x, y, z, o = {}) { super('maptable', x, y, z, o); this.interact = () => UI.open('worldmap'); this.iRange = 2.8; }
  get prompt() { return 'Kartentisch: Mission wählen'; }
  draw(R) {
    R.pushCube(this.x, this.y + 0.45, this.z, 2.6, 0.12, 1.6, 0.55, 0.38, 0.22, 0, this.yaw, 1, 0, MAT.wood);
    for (const [dx, dz] of [[-1.1, -0.6], [1.1, -0.6], [-1.1, 0.6], [1.1, 0.6]]) R.pushCube(this.x + dx * Math.cos(this.yaw) + dz * Math.sin(this.yaw), this.y + 0.2, this.z - dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw), 0.14, 0.4, 0.14, 0.4, 0.28, 0.16, 0, this.yaw, 1, 0, MAT.wood);
    R.pushCube(this.x, this.y + 0.53, this.z, 2.3, 0.03, 1.35, 0.92, 0.84, 0.62, 0.05, this.yaw, 1, 0, MAT.cloth);
    // kleine Markierungen auf der Karte
    for (let i = 0; i < 8; i++) { const a = i * 0.8 + 0.3, r = 0.3 + (i % 3) * 0.25; R.pushCube(this.x + Math.cos(a) * r, this.y + 0.58, this.z + Math.sin(a) * r * 0.6, 0.08, 0.08, 0.08, i % 2 ? 0.8 : 0.3, 0.3, i % 2 ? 0.2 : 0.8, 0.4); }
    R.pushDecal(this.x, this.y + 0.04, this.z, 2.2, 4, 1, 0.85, 0.4, 0.35);
  }
}
class StashChest extends Chest {
  constructor(x, y, z, o = {}) { super(x, y, z, Object.assign({ tier: 'gold' }, o)); this.interact = () => UI.open('stash'); this.id = 'stash'; }
  get prompt() { return 'Lagertruhe öffnen'; }
  update(dt) { this.t += dt; }
}
class TrainingDummy extends Enemy {
  constructor(x, y, z) {
    super(ENEMIES.trainingspuppe, x, y, z, {});
    this.home = [x, z];
  }
  update(dt) { this.t += dt; if (this.flash > 0) this.flash -= dt; if (this.hurtT > 0) this.hurtT -= dt; this.kx = 0; this.kz = 0; this.x = this.home[0]; this.z = this.home[1]; if (this.hp < this.maxHp * 0.2) this.hp = this.maxHp; this.status = {}; this.animateE(dt, 0); }
  die() { this.hp = this.maxHp; }
}

function buildHubRun(titleMode) {
  const spec = { id: 'hub', name: 'Lichtwacht', biome: 'lager', seed: 4242, chapter: 0, baseLevel: 1 };
  const run = new Run(spec, { kind: titleMode ? 'title' : 'hub' });
  const bio = BIOMES.lager, r = RNG(4242);
  const W = 84, D = 84, H = 34, base = 6;
  const world = new VoxelWorld(W, H, D, bio.pal); world.seed = 4242;
  const N = W * D, floor = new Int16Array(N).fill(-1), walk = new Uint8Array(N), hmap = new Int16Array(N), region = new Int16Array(N).fill(-1), isCorr = new Uint8Array(N);
  const cx = W / 2, cz = D / 2, R0 = 30;
  const lights = [], fires = [], props = [];
  // Gelände: flaches Dorf, Hügelring
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    const d = Math.hypot(x + 0.5 - cx, z + 0.5 - cz);
    const wob = R0 + (valueNoise2(Math.atan2(z - cz, x - cx) * 3, 0, 9) - 0.5) * 6;
    const i = z * W + x;
    if (d < wob) {
      const h = base + (d > wob - 6 && valueNoise2(x * 0.2, z * 0.2, 4) > 0.65 ? 1 : 0);
      for (let y = 0; y < h; y++) world.set(x, y, z, y === h - 1 ? (valueNoise2(x * 0.15, z * 0.15, 2) > 0.7 ? B.FLOWERS : B.GRASS) : y > h - 4 ? B.DIRT : B.STONE);
      floor[i] = h; region[i] = 0;
    } else {
      const hh = base + 3 + Math.round((d - wob) * 0.8 + valueNoise2(x * 0.12, z * 0.12, 5) * 5);
      for (let y = 0; y < Math.min(hh, H - 2); y++) world.set(x, y, z, y >= hh - 1 ? B.GRASS : y > hh - 4 ? B.DIRT : B.STONE);
      hmap[i] = hh;
    }
  }
  // Bach mit Brücke (Ost-West, südlich)
  const rz = Math.floor(cz + 14);
  for (let x = 0; x < W; x++) {
    const zz = rz + Math.round(Math.sin(x * 0.18) * 1.5);
    for (let dz = 0; dz < 3; dz++) {
      const z = zz + dz, i = z * W + x; if (z < 0 || z >= D) continue;
      const fh = floor[i] >= 0 ? floor[i] : hmap[i];
      for (let y = base - 2; y < fh; y++) world.set(x, y, z, 0);
      world.set(x, base - 3, z, B.SAND); world.set(x, base - 2, z, B.WATER);
      if (floor[i] >= 0) { floor[i] = base - 1; }
    }
  }
  // Brücke
  for (let z = rz - 2; z < rz + 6; z++) for (let x = Math.floor(cx) - 2; x <= Math.floor(cx) + 2; x++) { world.set(x, base - 1, z, B.PLANKS); for (let y = base; y < base + 3; y++) world.set(x, y, z, 0); floor[z * W + x] = base; region[z * W + x] = 0; if (x === Math.floor(cx) - 2 || x === Math.floor(cx) + 2) world.set(x, base, z, B.WOOD); }
  // Wege (Kreis um den Platz + Achsen)
  const path = (x, z) => { const i = z * W + x; if (floor[i] >= base && world.get(x, floor[i] - 1, z) !== B.PLANKS) world.set(x, floor[i] - 1, z, B.PATH); isCorr[i] = 1; };
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    const d = Math.hypot(x + 0.5 - cx, z + 0.5 - cz);
    if ((d > 7 && d < 10) || (Math.abs(x + 0.5 - cx) < 2 && d < R0) || (Math.abs(z + 0.5 - cz) < 2 && d < R0)) { if (floor[z * W + x] >= 0) path(x, z); }
    if (d < 7 && floor[z * W + x] >= 0) { world.set(x, floor[z * W + x] - 1, z, B.COBBLE); isCorr[z * W + x] = 1; }
  }
  // Großes Leuchtfeuer in der Mitte
  const icx = Math.floor(cx), icz = Math.floor(cz);
  for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) { world.set(icx + dx, base, icz + dz, B.BRICK); if (Math.abs(dx) < 2 && Math.abs(dz) < 2) world.set(icx + dx, base + 1, icz + dz, B.BRICK); }
  world.set(icx, base + 2, icz, B.BRICK); world.set(icx, base + 3, icz, B.LANTERN);
  lights.push([icx + 0.5, base + 5, icz + 0.5, 16, 2.6, 1.6, 0.7]);
  fires.push([icx + 0.5, base + 4.2, icz + 0.5], [icx + 0.2, base + 4.1, icz + 0.8], [icx + 0.8, base + 4.1, icz + 0.3]);
  // Häuser (Fachwerk) im Kreis
  const house = (hx, hz, w, d2, rot) => {
    const h = floor[hz * W + hx] >= 0 ? floor[hz * W + hx] : base;
    for (let x = hx; x < hx + w; x++) for (let z = hz; z < hz + d2; z++) {
      world.set(x, h - 1, z, B.PLANKS);
      const edge = x === hx || x === hx + w - 1 || z === hz || z === hz + d2 - 1;
      for (let y = h; y < h + 4; y++) if (edge) { const corner = (x === hx || x === hx + w - 1) && (z === hz || z === hz + d2 - 1); world.set(x, y, z, corner || y === h + 3 ? B.WOOD : (y === h + 1 && (x + z) % 3 === 0 ? B.LANTERN : B.CLOTH)); }
      if (floor[z * W + x] >= 0) { floor[z * W + x] = -2; }
    }
    // Tür
    const doorX = hx + Math.floor(w / 2), doorZ = rot ? hz + d2 - 1 : hz;
    for (let y = h; y < h + 2; y++) world.set(doorX, y, doorZ, B.PLANKS);
    // Dach
    for (let k = 0; k <= Math.ceil(d2 / 2); k++) for (let x = hx - 1; x <= hx + w; x++) { world.set(x, h + 4 + k, hz - 1 + k, B.ROOF); world.set(x, h + 4 + k, hz + d2 - k, B.ROOF); }
    for (let k = 0; k <= Math.ceil(d2 / 2); k++) for (let z = hz + k; z < hz + d2 - k; z++) { world.set(hx, h + 4 + k, z, B.PLANKS); world.set(hx + w - 1, h + 4 + k, z, B.PLANKS); }
    // Schornstein
    world.set(hx + 1, h + 4 + Math.ceil(d2 / 2) + 1, hz + 1, B.BRICK); world.set(hx + 1, h + 5 + Math.ceil(d2 / 2) + 1, hz + 1, B.BRICK);
    lights.push([doorX + 0.5, h + 2.5, doorZ + (rot ? 1.5 : -0.5), 6, 1.6, 1.1, 0.5]);
  };
  const houses = [[cx - 22, cz - 16, 7, 6, 1], [cx + 13, cz - 20, 8, 6, 1], [cx - 24, cz + 3, 6, 7, 0], [cx + 17, cz + 2, 7, 6, 0], [cx - 10, cz - 26, 6, 5, 1], [cx + 4, cz - 27, 6, 5, 1]];
  for (const h of houses) house(Math.floor(h[0]), Math.floor(h[1]), h[2], h[3], h[4]);
  // Brunnen
  const fx = icx + 11, fz = icz + 8;
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { if (dx || dz) world.set(fx + dx, base, fz + dz, B.COBBLE); else { world.set(fx, base - 1, fz, B.WATER); } }
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { world.set(fx + dx, base + 1, fz + dz, B.WOOD); world.set(fx + dx, base + 2, fz + dz, B.WOOD); }
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) world.set(fx + dx, base + 3, fz + dz, B.ROOF);
  // Stände: Schmiede (West), Runenschmiede (Ost), Markt (Nord-Ost)
  const stall = (sx, sz, colA, colB) => {
    for (let x = sx; x < sx + 5; x++) for (let z = sz; z < sz + 3; z++) { world.set(x, base - 1, z, B.PLANKS); if ((x === sx || x === sx + 4) && (z === sz || z === sz + 2)) for (let y = base; y < base + 3; y++) world.set(x, y, z, B.WOOD); world.set(x, base + 3, z, (x + z) % 2 ? colA : colB); }
    for (let x = sx + 1; x < sx + 4; x++) world.set(x, base, sz, B.PLANKS);
  };
  stall(icx - 17, icz - 3, B.ROOF, B.CLOTH); // Schmiede
  world.set(icx - 16, base, icz + 1, B.METAL); world.set(icx - 14, base, icz + 1, B.BRICK); world.set(icx - 14, base + 1, icz + 1, B.LANTERN);
  fires.push([icx - 13.5, base + 2.1, icz + 1.5]); lights.push([icx - 13.5, base + 2.5, icz + 1.5, 7, 2.2, 1, 0.4]);
  stall(icx + 12, icz - 3, B.CLOTH2, B.CLOTH); // Runenschmiede
  for (let y = base; y < base + 2; y++) world.set(icx + 16, y, icz + 1, B.PLANKS);
  world.set(icx + 13, base, icz + 1, B.RUNE); lights.push([icx + 14, base + 2, icz + 1, 6, 1.2, 0.8, 1.8]);
  stall(icx + 4, icz - 15, B.ROOF, B.CLOTH2); // Markt
  for (const [dx, dz] of [[0, 2], [1, 2], [3, 2]]) world.set(icx + 4 + dx, base, icz - 15 + dz, B.PLANKS);
  // Zaun um den Dorfrand und Laternen
  for (let a = 0; a < TAU; a += 0.06) { const x = Math.floor(cx + Math.cos(a) * (R0 - 3)), z = Math.floor(cz + Math.sin(a) * (R0 - 3)); const i = z * W + x; if (floor[i] === base && !isCorr[i] && valueNoise2(a * 5, 0, 7) > 0.35) world.set(x, base, z, B.PLANKS); }
  for (let k = 0; k < 10; k++) { const a = k / 10 * TAU + 0.2; const x = Math.floor(cx + Math.cos(a) * 11.5), z = Math.floor(cz + Math.sin(a) * 11.5); if (floor[z * W + x] >= 0) { const res = DECO.lamp(world, x, floor[z * W + x], z); lights.push(res.light); } }
  // Bäume außerhalb und vereinzelt im Dorf
  for (let z = 1; z < D - 1; z++) for (let x = 1; x < W - 1; x++) {
    const i = z * W + x, d = Math.hypot(x - cx, z - cz);
    if (floor[i] < 0 && hmap[i] > 0 && r() < 0.05) (r() < 0.5 ? DECO.autumn : DECO.tree)(world, x, hmap[i], z, r, bio);
    else if (floor[i] === base && !isCorr[i] && d > 18 && d < R0 - 4 && r() < 0.012) DECO.autumn(world, x, base, z, r, bio);
    else if (floor[i] === base && !isCorr[i] && r() < 0.08) props.push({ k: r() < 0.6 ? 'grass' : 'flower', x: x + r(), y: base, z: z + r(), s: r.range(0.7, 1.2), c: r.int(0, 3) });
  }
  // Begehbarkeit
  for (let i = 0; i < N; i++) {
    const x = i % W, z = (i / W) | 0;
    if (floor[i] === -2) { floor[i] = -1; hmap[i] = base + 6; continue; }
    if (floor[i] < 0) continue;
    hmap[i] = floor[i];
    walk[i] = world.clearAt(x + 0.5, z + 0.5, floor[i], 1.8) ? 1 : 0;
  }
  const L = { spec, bio, world, W, D, H, rooms: [{ id: 0, x: cx, z: cz, r: R0, h: base, main: true, kind: 'start' }], corr: [], floor, region, isCorr, walk, hmap, lights, fires, props, pools: [], rng: r };
  run.L = L; run.bio = bio; run.world = world;
  run.env = JSON.parse(JSON.stringify(bio.env)); run.env.sunDir = V3.norm(run.env.sunDir);
  run.explored = new Uint8Array(N).fill(1);
  run.roomState = [{ id: 0, cleared: true, entered: true }];
  run.flow = new FlowField(L); run.flowT = 0; run.fires = fires; run.staticLights = lights;
  run.objDef = { name: 'Lichtwacht', lines: () => [], portalOpen: () => true };
  run.hubCenter = [cx, base, cz];
  run.title = 'Lichtwacht – Lager';
  run.start = [cx + 0.5, base, cz + 13.5]; run.startYaw = Math.PI;
  run.checkpoint = { x: cx + 3, y: base, z: cz + 3 };
  if (titleMode) return run;
  // --- Requisiten & NPCs ---
  run.addProp(new MapTable(icx + 0.5, base, icz - 9.5, { id: 'maptable', yaw: 0 }));
  const portal = run.addProp(new Portal(icx + 0.5, base, icz - 24, { id: 'hubportal', yaw: 0, color: [1, 0.8, 0.4], label: 'Abenteuerportal: Mission wählen' }));
  portal.onEnter = () => UI.open('worldmap');
  run.addProp(new StashChest(icx - 6.5, base, icz + 5.5, { yaw: 0.6 }));
  const dummy = new TrainingDummy(icx - 9.5, base, icz - 9.5); run.entities.push(dummy);
  const npc = (o) => { const n = new NPC(o.x, base, o.z, o); run.entities.push(n); return n; };
  run.npcs = {
    smith: npc({ x: icx - 15, z: icz - 1.5, yaw: 0, name: 'Hilde', title: 'Schmiedin', role: 'smith', look: { skin: '#d8a07a', hair: '#8a3a1a', shirt: '#6a4a3a', pants: '#3a3030', belt: '#3a2a1a', armor: '#5a4a3a', longHair: true, nose: '#c08a6a' }, onTalk: () => UI.open('smith') }),
    enchanter: npc({ x: icx + 14, z: icz - 1.5, yaw: 0, name: 'Oswin', title: 'Runenschmied', role: 'enchanter', look: { skin: '#e8c0a0', hair: '#c8c8d8', beard: '#d8d8e8', shirt: '#4a3a8a', pants: '#2a2050', robe: '#4a3a8a', hat: 'spitz', hatCol: '#3a2a6a', nose: '#d8a888' }, onTalk: () => UI.open('enchanter') }),
    merchant: npc({ x: icx + 6, z: icz - 13, yaw: 0, name: 'Mara', title: 'Händlerin', role: 'merchant', look: { skin: '#a06a48', hair: '#2a1810', shirt: '#c08a3a', pants: '#4a3a2a', longHair: true, nose: '#8a5a3a', belt: '#7a4a2a' }, onTalk: () => UI.open('shop', { kind: 'hub' }) }),
    elder: npc({ x: icx + 3.5, z: icz + 3.5, yaw: -2.4, name: 'Älteste Ida', title: 'Aufträge', role: 'quests', look: { skin: '#e0b896', hair: '#e8e8e8', shirt: '#6a2a3a', robe: '#5a2030', pants: '#3a2a2a', nose: '#d0a080', longHair: true }, onTalk: () => UI.open('quests') }),
    cart: npc({ x: icx + 3, z: icz - 11, yaw: 3.1, name: 'Wenna', title: 'Kartografin', role: 'map', look: { skin: '#f0c8a8', hair: '#c4552a', shirt: '#3a6a8a', pants: '#3a3a2a', hat: 'kappe', hatCol: '#2a4a6a', nose: '#e0b090' }, onTalk: () => UI.open('worldmap') }),
  };
  // Dorfbewohner (Atmosphäre)
  for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + 0.4, d = 16 + (k % 2) * 4; const v = new NPC(cx + Math.cos(a) * d, base, cz + Math.sin(a) * d, { name: rnd.pick(['Bauer Gerd', 'Kind Lotte', 'Wache Bernd', 'Fischerin Ulla', 'Müller Jost', 'Bäckerin Frieda']), look: rnd.pick(VILLAGER_LOOKS), yaw: a + Math.PI }); v.interact = (p) => { UI.floatText(v.x, v.y + 2.3, v.z, rnd.pick(HUB_CHATTER), '#ffffff', 0.85); AUDIO.play('uiClick', 0.4); }; run.entities.push(v); }
  run.questLines = () => {
    const out = [{ title: 'Lichtwacht' }];
    out.push({ text: 'Kartentisch oder Portal: Mission wählen', done: false });
    if (typeof hubQuestLines === 'function') for (const l of hubQuestLines()) out.push(l);
    return out;
  };
  run.questMarkers = () => [[icx + 0.5, icz - 9.5, '#ffe060']];
  return run;
}
const HUB_CHATTER = ['Schönes Wetter heute!', 'Pass auf dich auf da draußen.', 'Hast du die Schmiedin schon besucht?', 'Das Leuchtfeuer brennt seit hundert Jahren.', 'Mein Huhn ist weggelaufen …', 'Oswin redet mit seinen Büchern.', 'Ich hab gehört, im Nebelforst gibt es Irrlichter.', 'Bring mir was Schönes mit!', 'Die Älteste hat Aufträge für dich.', 'Wenna kennt jeden Weg in Aldenmark.'];
