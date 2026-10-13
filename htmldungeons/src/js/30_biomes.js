// Biome: Farbwelten, Licht, Deko, Gegner. Eigene Welt „Aldenmark".

const BIOMES = {
  auen: {
    name: 'Grünwacht-Auen', song: 'meadow', ground: B.GRASS, ground2: B.FLOWERS, path: B.PATH, wall: B.STONE, wallTop: B.GRASS, under: B.DIRT, deep: B.STONE, liquid: B.WATER,
    pal: { [B.GRASS]: { top: '#76c043' }, [B.LEAVES]: { side: '#58a83a' }, [B.FLOWERS]: { top: '#82c84c' }, [B.BRICK]: { side: '#a8a293' }, [B.STONE]: { side: '#8f9296' }, [B.COBBLE]: { side: '#7f8186' },
      [B.MOSS]: { top: '#6aa047', side: '#7a8470' }, [B.PATH]: { top: '#b39467' }, [B.SAND]: { side: '#dcc690' }, [B.PLANKS]: { side: '#a7804f' }, [B.CLOTH2]: { side: '#3a64b8' } },
    env: { sunDir: [0.45, 0.78, 0.35], sunCol: [1.75, 1.55, 1.25], skyCol: [0.42, 0.55, 0.78], groundCol: [0.3, 0.27, 0.2], fogCol: [0.72, 0.84, 0.98], fogDen: 0.0085, zenith: [0.22, 0.48, 0.9], horizon: [0.72, 0.86, 1.0], stars: 0 },
    deco: ['tree', 'tree', 'bush', 'rock', 'flowers', 'flowers', 'tallgrass', 'tallgrass', 'fence', 'stump'], trees: 0.022, tint: [1.02, 1.0, 0.96],
    enemies: ['moderling', 'moderling', 'knochenschuetze', 'zuendkaefer', 'wildschwein', 'springspinne'], elite: 'steinbrecher',
    lights: 0, ambient: 'pollen',
  },
  nebelforst: {
    name: 'Nebelforst', song: 'forest', ground: B.DARKGRASS, ground2: B.MOSS, path: B.MUD, wall: B.STONE, wallTop: B.DARKGRASS, under: B.DIRT, deep: B.STONE, liquid: B.WATER,
    pal: { [B.LEAVES]: { side: '#2f6a3a' }, [B.WOOD]: { side: '#4a3324' }, [B.STONE]: { side: '#6a6e6a' }, [B.WATER]: { side: '#2a5a6a' }, [B.MOSS]: { top: '#4f7f3c', side: '#5f6b5a' },
      [B.COBBLE]: { side: '#62665f' }, [B.GLOWMOSS]: { top: '#5ce0b0', side: '#3f5f55', em: 0.45 }, [B.MUD]: { side: '#4d3f30' }, [B.BRICK]: { side: '#6f7268' }, [B.PLANKS]: { side: '#7d6446' } },
    env: { sunDir: [0.3, 0.6, -0.5], sunCol: [0.9, 0.95, 1.0], skyCol: [0.3, 0.4, 0.45], groundCol: [0.12, 0.14, 0.12], fogCol: [0.36, 0.44, 0.46], fogDen: 0.022, fogHeight: 6, zenith: [0.25, 0.32, 0.38], horizon: [0.4, 0.48, 0.5], stars: 0 },
    deco: ['darktree', 'darktree', 'darktree', 'mushroom', 'bigmushroom', 'rock', 'log', 'glowshroom', 'tallgrass', 'web'], trees: 0.05, tint: [0.92, 1.0, 1.02],
    enemies: ['moderling', 'springspinne', 'springspinne', 'knochenschuetze', 'nachtfalter', 'pilzling'], elite: 'waldschrat',
    lights: 1, ambient: 'fireflies',
  },
  glutschlucht: {
    name: 'Glutschlucht', song: 'canyon', ground: B.SAND, ground2: B.REDROCK, path: B.SANDSTONE, wall: B.REDROCK, wallTop: B.REDROCK, under: B.SANDSTONE, deep: B.REDROCK, liquid: B.LAVA,
    pal: { [B.WOOD]: { side: '#8a6a3a' }, [B.SAND]: { side: '#d6ae76' }, [B.SANDSTONE]: { top: '#dcbc8a', side: '#cfa56c' }, [B.REDROCK]: { top: '#c97c4c', side: '#a9532f' },
      [B.BRICK]: { side: '#c08a5a' }, [B.GOLD]: { side: '#e2b33c' }, [B.CLOTH]: { side: '#c8423a' }, [B.ROOF]: { side: '#b03a2e' }, [B.PLANKS]: { side: '#a07a4c' } },
    env: { sunDir: [0.6, 0.62, 0.2], sunCol: [1.75, 1.38, 1.0], skyCol: [0.58, 0.52, 0.48], groundCol: [0.35, 0.22, 0.14], fogCol: [0.92, 0.76, 0.6], fogDen: 0.009, zenith: [0.35, 0.55, 0.85], horizon: [1.0, 0.82, 0.6], stars: 0 },
    deco: ['cactus', 'cactus', 'rock', 'bones', 'deadbush', 'pillar', 'ruin', 'skull'], trees: 0.012, tint: [1.06, 1.0, 0.92],
    enemies: ['sandling', 'knochenschuetze', 'zuendkaefer', 'zuendkaefer', 'skorpion', 'aschenpriester'], elite: 'steinbrecher',
    lights: 0, ambient: 'dust',
  },
  frostgipfel: {
    name: 'Frostgipfel', song: 'frost', ground: B.SNOW, ground2: B.ICE, path: B.COBBLE, wall: B.STONE, wallTop: B.SNOW, under: B.STONE, deep: B.STONE, liquid: B.ICE,
    pal: { [B.LEAVES]: { side: '#e8f0f8' }, [B.WOOD]: { side: '#4a3a30' }, [B.STONE]: { side: '#8a96a8' }, [B.BRICK]: { side: '#7e8a9c' }, [B.COBBLE]: { side: '#7a8494' },
      [B.ICE]: { side: '#a8dcf4' }, [B.ROOF]: { side: '#4a5a7a' }, [B.PLANKS]: { side: '#8a6a4a' }, [B.CLOTH2]: { side: '#3a6ac8' } },
    env: { sunDir: [0.35, 0.55, 0.6], sunCol: [1.35, 1.45, 1.65], skyCol: [0.5, 0.6, 0.8], groundCol: [0.36, 0.4, 0.5], fogCol: [0.74, 0.82, 0.94], fogDen: 0.011, zenith: [0.35, 0.5, 0.85], horizon: [0.85, 0.9, 1.0], stars: 0 },
    deco: ['pine', 'pine', 'pine', 'icespike', 'rock', 'snowpile', 'crystal'], trees: 0.035, tint: [0.95, 1.0, 1.08],
    enemies: ['frostling', 'frostling', 'eisschuetze', 'wolf', 'wolf', 'nachtfalter'], elite: 'eisgolem',
    lights: 0, ambient: 'snow',
  },
  moorgrund: {
    name: 'Moorgrund', song: 'swamp', ground: B.SWAMPGRASS, ground2: B.MUD, path: B.PLANKS, wall: B.MOSS, wallTop: B.SWAMPGRASS, under: B.MUD, deep: B.STONE, liquid: B.WATER,
    pal: { [B.WATER]: { side: '#4a6a3a' }, [B.LEAVES]: { side: '#4a6a2a' }, [B.WOOD]: { side: '#3a3024' }, [B.MOSS]: { top: '#5f7a38', side: '#556049' }, [B.MUD]: { side: '#4a3e2c' },
      [B.PLANKS]: { side: '#7a6040' }, [B.STONE]: { side: '#6a6e5e' }, [B.BONE]: { side: '#d8d2b8' } },
    env: { sunDir: [-0.3, 0.55, 0.4], sunCol: [1.05, 1.1, 0.8], skyCol: [0.35, 0.42, 0.32], groundCol: [0.15, 0.18, 0.1], fogCol: [0.42, 0.5, 0.36], fogDen: 0.024, fogHeight: 5, zenith: [0.3, 0.38, 0.32], horizon: [0.48, 0.56, 0.42], stars: 0 },
    deco: ['willow', 'willow', 'reed', 'reed', 'mushroom', 'lilypad', 'log', 'glowshroom', 'hut'], trees: 0.03, tint: [0.98, 1.02, 0.9],
    enemies: ['moorleiche', 'moorleiche', 'giftspucker', 'schleim', 'schleim', 'nachtfalter'], elite: 'moorhexe_min',
    lights: 1, ambient: 'fireflies',
  },
  kristallhoehlen: {
    name: 'Kristallhöhlen', song: 'caves', ground: B.STONE, ground2: B.GLOWMOSS, path: B.COBBLE, wall: B.DARK, wallTop: B.DARK, under: B.STONE, deep: B.DARK, liquid: B.WATER, cave: true,
    pal: { [B.STONE]: { side: '#5a5a6e' }, [B.WATER]: { side: '#2a6aa0' }, [B.DARK]: { side: '#2e2a3e' }, [B.COBBLE]: { side: '#555366' }, [B.CRYSTAL]: { side: '#8fe0ff', em: 1.0 },
      [B.WOOD]: { side: '#5a3f28' }, [B.PLANKS]: { side: '#8a6a44' }, [B.METAL]: { side: '#7a7f8a' } },
    env: { sunDir: [0.2, 0.9, 0.3], sunCol: [0.25, 0.25, 0.4], skyCol: [0.12, 0.12, 0.22], groundCol: [0.05, 0.05, 0.1], fogCol: [0.05, 0.05, 0.1], fogDen: 0.03, zenith: [0.02, 0.02, 0.06], horizon: [0.06, 0.05, 0.12], stars: 0.6 },
    deco: ['crystal', 'crystal', 'crystal', 'stalagmite', 'stalagmite', 'glowshroom', 'rock', 'minecart'], trees: 0.0, tint: [0.98, 0.98, 1.06],
    enemies: ['kristallkaefer', 'hoehlenspinne', 'knochenschuetze', 'fledermaus', 'fledermaus', 'splitterling'], elite: 'kristallgolem',
    lights: 2, ambient: 'motes',
  },
  prismawelt: {
    name: 'Prismawelt', song: 'prism', ground: B.PRISMGRASS, ground2: B.PINKLEAVES, path: B.PRISMSTONE, wall: B.PRISMSTONE, wallTop: B.PRISMGRASS, under: B.PRISMSTONE, deep: B.PRISMSTONE, liquid: B.WATER,
    pal: { [B.WATER]: { side: '#c070ff', em: 0.3 }, [B.LEAVES]: { side: '#f0a0d8' }, [B.WOOD]: { side: '#5a4a9a' }, [B.CRYSTAL]: { side: '#ff90f0' },
      [B.PATH]: { top: '#c9a8e8', side: '#8a6ab0' }, [B.RUNE]: { side: '#6a5aa8', em: 0.25 }, [B.GOLD]: { side: '#ffd27a' }, [B.STONE]: { side: '#9a8ab8' }, [B.PLANKS]: { side: '#8a78c0' } },
    env: { sunDir: [0.4, 0.7, -0.3], sunCol: [1.6, 1.3, 1.7], skyCol: [0.6, 0.45, 0.8], groundCol: [0.3, 0.2, 0.4], fogCol: [0.85, 0.7, 0.95], fogDen: 0.012, zenith: [0.45, 0.3, 0.85], horizon: [1.0, 0.72, 0.9], stars: 0.3 },
    deco: ['prismtree', 'prismtree', 'crystal', 'floatrock', 'bigmushroom', 'flowers', 'spiral'], trees: 0.028, tint: [1.04, 0.98, 1.06],
    enemies: ['prismling', 'prismling', 'irrlicht', 'splitterling', 'hueter', 'springspinne'], elite: 'prismawaechter',
    lights: 1, ambient: 'sparkles',
  },
  aschenzitadelle: {
    name: 'Aschenzitadelle', song: 'citadel', ground: B.BRICK, ground2: B.ASH, path: B.COBBLE, wall: B.DARK, wallTop: B.BRICK, under: B.STONE, deep: B.DARK, liquid: B.LAVA,
    pal: { [B.BRICK]: { side: '#5a545a' }, [B.STONE]: { side: '#4a4448' }, [B.DARK]: { side: '#2a2228' }, [B.COBBLE]: { side: '#4f4a4e' }, [B.METAL]: { side: '#6f6a6a' },
      [B.ROOF]: { side: '#9a2a22' }, [B.LANTERN]: { side: '#ffb050' } },
    env: { sunDir: [-0.4, 0.5, 0.5], sunCol: [1.4, 0.7, 0.5], skyCol: [0.35, 0.18, 0.18], groundCol: [0.2, 0.08, 0.06], fogCol: [0.32, 0.14, 0.12], fogDen: 0.018, zenith: [0.18, 0.06, 0.1], horizon: [0.6, 0.22, 0.12], stars: 0.15 },
    deco: ['pillar', 'brazier', 'brazier', 'banner', 'chains', 'rock', 'bones', 'cage', 'ruin'], trees: 0.0, tint: [1.08, 0.95, 0.92],
    enemies: ['aschenritter', 'aschenpriester', 'knochenschuetze', 'zuendkaefer', 'glutling', 'aschenritter'], elite: 'hoellenhund',
    lights: 2, ambient: 'embers',
  },
  // Sonderbiome
  lager: {
    name: 'Lichtwacht', song: 'hub', ground: B.GRASS, ground2: B.FLOWERS, path: B.PATH, wall: B.STONE, wallTop: B.GRASS, under: B.DIRT, deep: B.STONE, liquid: B.WATER,
    pal: { [B.GRASS]: { top: '#7cc44a' }, [B.LEAVES]: { side: '#d98a2a' } },
    env: { sunDir: [0.5, 0.42, 0.45], sunCol: [1.9, 1.45, 1.0], skyCol: [0.45, 0.5, 0.7], groundCol: [0.3, 0.24, 0.18], fogCol: [0.95, 0.82, 0.7], fogDen: 0.009, zenith: [0.3, 0.45, 0.85], horizon: [1.0, 0.82, 0.62], stars: 0 },
    deco: ['tree', 'autumn', 'autumn', 'bush', 'flowers', 'fence', 'lamp'], trees: 0.0, tint: [1.05, 1.0, 0.94],
    enemies: [], lights: 1, ambient: 'pollen',
  },
  riss: {
    name: 'Splitterriss', song: 'rift', ground: B.PRISMSTONE, ground2: B.DARK, path: B.RUNE, wall: B.DARK, wallTop: B.PRISMSTONE, under: B.DARK, deep: B.DARK, liquid: B.LAVA,
    pal: { [B.LAVA]: { side: '#c040ff', em: 1.3 }, [B.PRISMSTONE]: { side: '#4a3a7a' }, [B.DARK]: { side: '#1a1428' }, [B.RUNE]: { side: '#3a2a5a', em: 0.25 }, [B.CRYSTAL]: { side: '#c070ff' } },
    env: { sunDir: [0.2, 0.8, 0.3], sunCol: [0.9, 0.6, 1.4], skyCol: [0.3, 0.15, 0.45], groundCol: [0.1, 0.04, 0.15], fogCol: [0.15, 0.05, 0.25], fogDen: 0.02, zenith: [0.08, 0.02, 0.18], horizon: [0.45, 0.15, 0.6], stars: 1.0 },
    deco: ['crystal', 'floatrock', 'spiral', 'pillar', 'crystal'], trees: 0, tint: [1.02, 0.95, 1.1],
    enemies: ['prismling', 'splitterling', 'aschenritter', 'irrlicht', 'hoehlenspinne', 'glutling', 'frostling', 'moderling'], elite: 'prismawaechter',
    lights: 2, ambient: 'sparkles',
  },
};
// Jedes Biom kennt seine ID (für Deko-Register, Kits usw.)
for (const k of Object.keys(BIOMES)) BIOMES[k].id = k;
const BIOME_ORDER = ['auen', 'nebelforst', 'glutschlucht', 'frostgipfel', 'moorgrund', 'kristallhoehlen', 'prismawelt', 'aschenzitadelle'];

// ---------- Alte Block-Deko (nur noch fürs Lager 82_hub.js) ----------
// Der Levelgenerator setzt KEINE Block-Vegetation mehr: Pflanzen, Felsen und Kristalle streuen die Mesh-Kits (35_dress.js).
// Rückgabe: optionale Lichtquellen/Partikelpunkte
const DECO = {
  tree(w, x, y, z, r) { const h = r.int(3, 5); for (let i = 0; i < h; i++) w.set(x, y + i, z, B.WOOD); blob(w, x, y + h, z, r.int(2, 3), B.LEAVES, r, 0.25); },
  autumn(w, x, y, z, r) { const h = r.int(3, 5); for (let i = 0; i < h; i++) w.set(x, y + i, z, B.WOOD); blob(w, x, y + h, z, r.int(2, 3), r.chance(0.5) ? B.LEAVES2 : B.ROOF, r, 0.25); },
  darktree(w, x, y, z, r) { const h = r.int(5, 8); for (let i = 0; i < h; i++) { w.set(x, y + i, z, B.WOOD); if (i < 2) { w.set(x + 1, y + i, z, B.WOOD); } } blob(w, x, y + h, z, r.int(2, 3), B.LEAVES, r, 0.35); blob(w, x + r.int(-1, 1), y + h - 2, z + r.int(-1, 1), 2, B.LEAVES, r, 0.5); },
  pine(w, x, y, z, r) { const h = r.int(5, 8); for (let i = 0; i < h; i++) w.set(x, y + i, z, B.WOOD); for (let i = 2; i < h + 1; i++) { const rad = Math.max(0, Math.floor((h + 1 - i) / 2)); for (let dx = -rad; dx <= rad; dx++) for (let dz = -rad; dz <= rad; dz++) if (Math.abs(dx) + Math.abs(dz) <= rad + 0.5 && (dx || dz || i >= h)) if (!w.get(x + dx, y + i, z + dz)) w.set(x + dx, y + i, z + dz, i % 2 ? B.LEAVES : B.SNOW); } w.set(x, y + h, z, B.SNOW); },
  willow(w, x, y, z, r) { const h = r.int(4, 6); for (let i = 0; i < h; i++) w.set(x, y + i, z, B.WOOD); blob(w, x, y + h, z, 3, B.LEAVES, r, 0.4); for (let k = 0; k < 8; k++) { const dx = r.int(-3, 3), dz = r.int(-3, 3); for (let i = 1; i < r.int(2, 4); i++) if (!w.get(x + dx, y + h - i, z + dz)) w.set(x + dx, y + h - i, z + dz, B.LEAVES); } },
  prismtree(w, x, y, z, r) { const h = r.int(4, 7); for (let i = 0; i < h; i++) w.set(x, y + i, z, B.WOOD); blob(w, x, y + h, z, r.int(2, 3), r.chance(0.5) ? B.PINKLEAVES : B.LEAVES, r, 0.3); if (r.chance(0.5)) w.set(x, y + h + 2, z, B.CRYSTAL); },
  bush(w, x, y, z, r) { blob(w, x, y, z, 1, B.LEAVES, r, 0.3); },
  rock(w, x, y, z, r, bio) { const s = r.int(1, 2); for (let dx = 0; dx < s; dx++) for (let dz = 0; dz < s; dz++) { w.set(x + dx, y, z + dz, bio.wall === B.DARK ? B.STONE : bio.wall); if (r.chance(0.5)) w.set(x + dx, y + 1, z + dz, B.COBBLE); } },
  stump(w, x, y, z) { w.set(x, y, z, B.WOOD); },
  log(w, x, y, z, r) { const dir = r.chance(0.5); for (let i = 0; i < 3; i++) w.set(x + (dir ? i : 0), y, z + (dir ? 0 : i), B.WOOD); },
  fence(w, x, y, z, r) { const dir = r.chance(0.5); for (let i = 0; i < 4; i++) w.set(x + (dir ? i : 0), y, z + (dir ? 0 : i), B.PLANKS); },
  cactus(w, x, y, z, r) { const h = r.int(2, 4); for (let i = 0; i < h; i++) w.set(x, y + i, z, B.LEAVES); if (h > 2) { w.set(x + 1, y + 1, z, B.LEAVES); w.set(x + 1, y + 2, z, B.LEAVES); } },
  pillar(w, x, y, z, r, bio) { const h = r.int(3, 6); for (let i = 0; i < h; i++) w.set(x, y + i, z, bio.path === B.SANDSTONE ? B.SANDSTONE : B.BRICK); if (r.chance(0.4)) w.set(x, y + h, z, B.COBBLE); },
  ruin(w, x, y, z, r, bio) { const m = bio.path === B.SANDSTONE ? B.SANDSTONE : B.BRICK; for (let i = 0; i < 4; i++) { const hh = r.int(1, 3); for (let k = 0; k < hh; k++) w.set(x + i, y + k, z, m); } for (let i = 1; i < 3; i++) { const hh = r.int(0, 2); for (let k = 0; k < hh; k++) w.set(x, y + k, z + i, m); } },
  bones(w, x, y, z, r) { w.set(x, y, z, B.BONE); if (r.chance(0.5)) w.set(x + 1, y, z, B.BONE); },
  skull(w, x, y, z) { w.set(x, y, z, B.BONE); w.set(x, y + 1, z, B.BONE); },
  deadbush(w, x, y, z) { w.set(x, y, z, B.WOOD); },
  icespike(w, x, y, z, r) { const h = r.int(2, 5); for (let i = 0; i < h; i++) w.set(x, y + i, z, B.ICE); },
  snowpile(w, x, y, z) { w.set(x, y, z, B.SNOW); },
  crystal(w, x, y, z, r) { const h = r.int(1, 4); for (let i = 0; i < h; i++) w.set(x, y + i, z, B.CRYSTAL); if (h > 2 && r.chance(0.6)) w.set(x + 1, y, z, B.CRYSTAL); return { light: [x + 0.5, y + h * 0.6, z + 0.5, 7, 0.5, 1.1, 1.6] }; },
  stalagmite(w, x, y, z, r, bio) { const h = r.int(2, 4); for (let i = 0; i < h; i++) w.set(x, y + i, z, B.STONE); },
  mushroom(w, x, y, z) { w.set(x, y, z, B.CLOTH); w.set(x, y + 1, z, B.ROOF); },
  bigmushroom(w, x, y, z, r) { const h = r.int(3, 5); for (let i = 0; i < h; i++) w.set(x, y + i, z, B.CLOTH); const c = r.chance(0.5) ? B.ROOF : B.CLOTH2; for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) if (Math.abs(dx) + Math.abs(dz) < 4) w.set(x + dx, y + h, z + dz, c); },
  glowshroom(w, x, y, z) { w.set(x, y, z, B.CLOTH); w.set(x, y + 1, z, B.GLOWMOSS); return { light: [x + 0.5, y + 1.5, z + 0.5, 5, 0.3, 1.0, 0.7] }; },
  tallgrass() { /* als Requisite gezeichnet */ return { prop: 'grass' }; },
  flowers() { return { prop: 'flower' }; },
  reed() { return { prop: 'reed' }; },
  lilypad() { return { prop: 'lily' }; },
  web() { return { prop: 'web' }; },
  minecart(w, x, y, z, r) { for (let i = 0; i < 5; i++) w.set(x + i, y, z, B.PLANKS); },
  floatrock(w, x, y, z, r) { const yy = y + r.int(4, 7); blob(w, x, yy, z, r.int(1, 2), B.PRISMSTONE, r, 0.3); w.set(x, yy + 1, z, B.PRISMGRASS); },
  spiral(w, x, y, z, r) { for (let i = 0; i < 5; i++) { const a = i * 1.3; w.set(x + Math.round(Math.cos(a) * 1.2), y + i, z + Math.round(Math.sin(a) * 1.2), B.CRYSTAL); } return { light: [x + 0.5, y + 3, z + 0.5, 6, 1.4, 0.6, 1.5] }; },
  brazier(w, x, y, z) { w.set(x, y, z, B.METAL); w.set(x, y + 1, z, B.LANTERN); return { light: [x + 0.5, y + 2, z + 0.5, 8, 2.0, 0.9, 0.35], fire: [x + 0.5, y + 2.1, z + 0.5] }; },
  banner(w, x, y, z) { for (let i = 0; i < 4; i++) w.set(x, y + i, z, B.METAL); w.set(x + 1, y + 3, z, B.ROOF); w.set(x + 1, y + 2, z, B.ROOF); },
  chains(w, x, y, z) { w.set(x, y, z, B.METAL); },
  cage(w, x, y, z) { for (const [dx, dz] of [[0, 0], [2, 0], [0, 2], [2, 2]]) for (let i = 0; i < 3; i++) w.set(x + dx, y + i, z + dz, B.METAL); for (let dx = 0; dx < 3; dx++) for (let dz = 0; dz < 3; dz++) w.set(x + dx, y + 3, z + dz, B.METAL); },
  lamp(w, x, y, z) { w.set(x, y, z, B.WOOD); w.set(x, y + 1, z, B.WOOD); w.set(x, y + 2, z, B.LANTERN); return { light: [x + 0.5, y + 2.6, z + 0.5, 8, 1.8, 1.2, 0.6] }; },
  hut(w, x, y, z, r) { for (let dx = 0; dx < 4; dx++) for (let dz = 0; dz < 4; dz++) { w.set(x + dx, y, z + dz, B.PLANKS); if (dx === 0 || dx === 3 || dz === 0 || dz === 3) for (let i = 1; i < 3; i++) if (!(dz === 0 && dx === 1)) w.set(x + dx, y + i, z + dz, B.WOOD); w.set(x + dx, y + 3, z + dz, B.MOSS); } },
};
function blob(w, cx, cy, cz, rad, b, r, holes = 0.2) {
  for (let dx = -rad; dx <= rad; dx++) for (let dy = -rad; dy <= rad; dy++) for (let dz = -rad; dz <= rad; dz++) {
    const d = Math.hypot(dx, dy * 1.2, dz);
    if (d <= rad + 0.3 && !(d > rad - 0.7 && r() < holes)) if (!w.get(cx + dx, cy + dy, cz + dz)) w.set(cx + dx, cy + dy, cz + dz, b);
  }
}
