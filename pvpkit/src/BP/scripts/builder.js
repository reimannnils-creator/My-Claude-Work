// Baut die Arenen aus den Quader-Daten (arena_*.js) und zieht die Barriere bis zur Bauhoehe.
// Mehrere Streifen werden gleichzeitig geladen, gefuellt wird mit einem festen Zeitbudget je Tick.
import { system, world, BlockPermutation, BlockVolume } from "@minecraft/server";
import { DATA, TILE } from "./maps.js";
import { waitAreaLoaded, DIM } from "./store.js";

const AREA = "pvpkit_bau";
const BUDGET_MS = 36;   // Fuellzeit je Tick (ein Tick hat 50 ms)
const LANES = 3;        // gleichzeitig geladene Streifen, je 4 x 20 Chunks (Grenze: 300)
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const VAL = new Uint8Array(128);
for (let i = 0; i < 64; i++) VAL[B64.charCodeAt(i)] = i;

const quad = (s, i) =>
  (VAL[s.charCodeAt(i)] << 18) | (VAL[s.charCodeAt(i + 1)] << 12) | (VAL[s.charCodeAt(i + 2)] << 6) | VAL[s.charCodeAt(i + 3)];

// ------------------------------------------------------------ Fuellschleife
const queue = [];
let timer;

function pump() {
  const end = Date.now() + BUDGET_MS;
  while (queue.length && Date.now() < end) {
    const job = queue[0];
    try {
      if (job.generator.next().done) {
        queue.shift();
        job.resolve();
      }
    } catch (e) {
      queue.shift();
      job.reject(e);
    }
  }
  if (!queue.length) {
    system.clearRun(timer);
    timer = undefined;
  }
}

function fill(generator) {
  return new Promise((resolve, reject) => {
    queue.push({ generator, resolve, reject });
    timer ??= system.runInterval(pump, 1);
  });
}

// ------------------------------------------------------------ geladene Bereiche
let areaNo = 0;
/**
 * Haelt das Rechteck geladen, waehrend fn laeuft. Jeder Versuch bekommt einen neuen Namen.
 * Laedt ein Bereich nicht (kommt vor, wenn dieselben Chunks gerade erst freigegeben wurden), wird neu angefordert.
 */
export async function withArea(from, to, fn) {
  const dim = world.getDimension(DIM);
  const tam = world.tickingAreaManager;
  for (let attempt = 1; ; attempt++) {
    const id = `${AREA}_${areaNo++ % 1000}`;
    const drop = () => { if (tam.hasTickingArea(id)) tam.removeTickingArea(id); };
    drop();
    // nicht auf das Versprechen warten: es kann haengen bleiben (im Servertest beobachtet)
    const made = tam.createTickingArea(id, { dimension: dim, from, to });
    try {
      await Promise.race([
        waitAreaLoaded(dim, from, to, [120, 400, 1200][attempt - 1]),
        made.then(() => new Promise(() => {})),
      ]);
    } catch (e) {
      drop();
      if (attempt >= 3) throw e;
      await system.waitTicks(10);
      continue;
    }
    try {
      return await fn(dim);
    } finally {
      drop();
    }
  }
}

// ------------------------------------------------------------ Bloecke setzen
/** Ein Kachel-Datensatz: je Quader 8 Zeichen = x6 z6 y8 (dx-1)6 (dy-1)8 (dz-1)6 palette8. */
function* place(dim, base, packed, palette, state) {
  for (let i = 0; i < packed.length; i += 8) {
    const hi = quad(packed, i);
    const lo = quad(packed, i + 4);
    const x = base.x + (hi >>> 18);
    const z = base.z + ((hi >>> 12) & 63);
    const y = base.y + ((hi >>> 4) & 255);
    const dx = (((hi & 15) << 2) | (lo >>> 22)) + 1;
    const dy = ((lo >>> 14) & 255) + 1;
    const dz = ((lo >>> 8) & 63) + 1;
    const perm = palette[lo & 255];
    if (dx === 1 && dy === 1 && dz === 1) dim.setBlockPermutation({ x, y, z }, perm);
    else dim.fillBlocks(new BlockVolume({ x, y, z }, { x: x + dx - 1, y: y + dy - 1, z: z + dz - 1 }), perm);
    state.done++;
    if ((i & 127) === 120) yield;
  }
}

/** Unsichtbare Waende am Rand, von der Unterkante bis zum Baulimit. Oben bleibt offen. */
function* walls(dim, map, x0, x1, z0 = map.origin.z, z1 = map.origin.z + map.size.z - 1) {
  const o = map.origin;
  const top = dim.heightRange.max - 1;
  const block = BlockPermutation.resolve("minecraft:barrier");
  const zEnd = o.z + map.size.z - 1;
  const xEnd = o.x + map.size.x - 1;
  for (let y = o.y; y <= top; y += 64) {
    const y2 = Math.min(top, y + 63);
    for (const z of [o.z, zEnd]) {
      if (z < z0 || z > z1) continue;
      dim.fillBlocks(new BlockVolume({ x: x0, y, z }, { x: x1, y: y2, z }), block);
      yield;
    }
    for (const x of [o.x, xEnd]) {
      if (x < x0 || x > x1) continue;
      dim.fillBlocks(new BlockVolume({ x, y, z: z0 }, { x, y: y2, z: Math.min(z1, zEnd) }), block);
      yield;
    }
  }
}

const palettes = new Map();
function paletteOf(map) {
  let list = palettes.get(map.id);
  if (!list) {
    list = DATA[map.key].PALETTE.map(([name, states]) => BlockPermutation.resolve(name, states));
    palettes.set(map.id, list);
  }
  return list;
}

function* tiles(dim, map, list, state) {
  const o = map.origin;
  const palette = paletteOf(map);
  for (const [tx, tz, packed] of list) {
    yield* place(dim, { x: o.x + tx * TILE, y: o.y, z: o.z + tz * TILE }, packed, palette, state);
  }
}

/** Leert einen Bereich (32768 Bloecke je Aufruf, die Grenze von fillBlocks). */
function* clear(dim, map, x0, x1, z0, z1) {
  const air = BlockPermutation.resolve("minecraft:air");
  const top = map.origin.y + map.size.y;
  for (let z = z0; z <= z1; z += TILE) {
    for (let y = map.origin.y; y < top; y += 8) {
      dim.fillBlocks(new BlockVolume({ x: x0, y, z }, { x: x1, y: Math.min(top, y + 8) - 1, z: Math.min(z1, z + TILE - 1) }), air);
      yield;
    }
  }
}

/** Baut die ganze Arena. state.done / state.total zeigt den Fortschritt. again: vorher leeren. */
export async function buildArena(map, state, again = false) {
  const data = DATA[map.key];
  const boxes = (list) => list.reduce((n, t) => n + t[2].length / 8, 0);
  state.done = 0;
  state.total = boxes(data.SOLID) + boxes(data.FRAGILE);
  const o = map.origin;
  // Mitte zuerst
  const order = [2, 1, 3, 0, 4];
  let next = 0;
  const lane = async () => {
    while (next < order.length) {
      const tx = order[next++];
      const x0 = o.x + tx * TILE;
      const x1 = x0 + TILE - 1;
      await withArea({ x: x0, y: o.y, z: o.z }, { x: x1, y: o.y, z: o.z + map.size.z - 1 }, (dim) =>
        fill((function* () {
          if (again) yield* clear(dim, map, x0, x1, o.z, o.z + map.size.z - 1);
          yield* tiles(dim, map, data.SOLID.filter((t) => t[0] === tx), state);
          yield* walls(dim, map, x0, x1);
          yield* tiles(dim, map, data.FRAGILE.filter((t) => t[0] === tx), state);
        })()));
    }
  };
  await Promise.all(Array.from({ length: LANES }, lane));
}

/**
 * Nach dem Kampf: einzelne 64x64-Kacheln ganz leeren und neu setzen (auch Wasser, Lava, Feuer weg),
 * Gegenstaende und Geschosse entfernen. state zeigt den Fortschritt.
 */
export async function restoreTiles(map, indices, state, onTile) {
  const data = DATA[map.key];
  const o = map.origin;
  state.done = 0;
  state.total = indices.reduce((n, i) => n + [...data.SOLID, ...data.FRAGILE]
    .filter((t) => t[0] === i % 5 && t[1] === Math.floor(i / 5)).reduce((m, t) => m + t[2].length / 8, 0), 0);
  for (const index of indices) {
    const tx = index % 5;
    const tz = Math.floor(index / 5);
    const from = { x: o.x + tx * TILE, y: o.y, z: o.z + tz * TILE };
    const to = { x: from.x + TILE - 1, y: o.y, z: from.z + TILE - 1 };
    const mine = (t) => t[0] === tx && t[1] === tz;
    // Spieler, die bei einem erzwungenen Zuruecksetzen in der Arena sind, sanft fallen lassen
    for (const p of onTile?.() ?? []) p.addEffect("slow_falling", 100, { showParticles: false });
    await withArea(from, to, async (dim) => {
      for (const e of dim.getEntities({ location: from, volume: { x: TILE - 1, y: map.size.y, z: TILE - 1 } })) {
        if (e.isValid && e.typeId !== "minecraft:player" && e.typeId !== "pvpkit:locker") e.remove();
      }
      await fill((function* () {
        yield* clear(dim, map, from.x, to.x, from.z, to.z);
        yield* tiles(dim, map, data.SOLID.filter(mine), state);
        yield* walls(dim, map, from.x, to.x, from.z, to.z);
        yield* tiles(dim, map, data.FRAGILE.filter(mine), state);
      })());
    });
  }
}
