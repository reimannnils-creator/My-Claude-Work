// Inventare verlustfrei in der Welt speichern.
// Die Items wandern in eine unsichtbare Lager-Entity, die als Welt-Struktur gesichert wird.
// So bleiben Verzauberungen, Namen, Traenke, Shulker-Inhalte usw. exakt erhalten.
import { system, world, StructureSaveMode } from "@minecraft/server";

export const DIM = "pvpkit:welt";
const LOCKER = "pvpkit:locker";
const AREA = "pvpkit_lager";
const POS = { x: -2000, y: 100, z: -2000 };
const CENTER = { x: POS.x + 0.5, y: POS.y + 0.1, z: POS.z + 0.5 };
export const SLOTS = 41;

let chain = Promise.resolve();
/** Alle Lager-Zugriffe nacheinander. */
function locked(fn) {
  const run = chain.then(fn);
  chain = run.then(() => {}, () => {});
  return run;
}

export async function waitLoaded(dim, pos, maxTicks = 400) {
  for (let t = 0; t < maxTicks; t += 2) {
    try {
      if (dim.getBlock(pos)) return;
    } catch (e) { /* noch nicht geladen */ }
    await system.waitTicks(2);
  }
  throw new Error("Bereich konnte nicht geladen werden");
}

/** Wartet, bis jeder Chunk im Rechteck geladen ist. */
export async function waitAreaLoaded(dim, from, to, maxTicks = 1200) {
  const steps = (a, b) => {
    const out = [];
    for (let v = a; v < b; v += 16) out.push(v);
    out.push(b);
    return out;
  };
  for (const x of steps(from.x, to.x)) {
    for (const z of steps(from.z, to.z)) await waitLoaded(dim, { x, y: from.y, z }, maxTicks);
  }
}

async function ready() {
  const dim = world.getDimension(DIM);
  const tam = world.tickingAreaManager;
  for (let attempt = 1; ; attempt++) {
    if (!tam.hasTickingArea(AREA)) {
      // nicht auf das Versprechen warten: es kann haengen bleiben (im Servertest beobachtet)
      tam.createTickingArea(AREA, {
        dimension: dim,
        from: { x: POS.x - 1, y: POS.y - 1, z: POS.z - 1 },
        to: { x: POS.x + 1, y: POS.y + 1, z: POS.z + 1 },
      }).catch((e) => console.warn(`[PvPKit] Lager-Bereich: ${e}`));
    }
    try {
      await waitLoaded(dim, POS, attempt < 3 ? 100 : 600);
      return dim;
    } catch (e) {
      if (attempt >= 3) throw e;
      if (tam.hasTickingArea(AREA)) tam.removeTickingArea(AREA);
      await system.waitTicks(10);
    }
  }
}

function lockers(dim) {
  return dim.getEntities({ type: LOCKER, location: CENTER, maxDistance: 4 });
}

function clearLockers(dim) {
  for (const e of lockers(dim)) e.remove();
}

async function readStructure(dim, id) {
  if (!world.structureManager.get(id)) throw new Error("Speicherstand fehlt: " + id);
  clearLockers(dim);
  world.structureManager.place(id, dim, POS, { includeBlocks: false, includeEntities: true });
  let entity;
  for (let t = 0; t < 40 && !entity; t++) {
    entity = lockers(dim)[0];
    if (!entity) await system.waitTicks(1);
  }
  if (!entity) throw new Error("Lager konnte nicht gelesen werden");
  const container = entity.getComponent("minecraft:inventory").container;
  const items = [];
  for (let i = 0; i < SLOTS; i++) items.push(container.getItem(i));
  entity.remove();
  return items;
}

/**
 * Speichert die Items unter id. `collect` wird erst unmittelbar vor dem Schreiben aufgerufen.
 * Wirft, wenn der Speicherstand nicht vollstaendig zurueckgelesen werden kann.
 */
export function saveItems(id, collect) {
  return locked(async () => {
    const dim = await ready();
    clearLockers(dim);
    const entity = dim.spawnEntity(LOCKER, CENTER);
    const container = entity.getComponent("minecraft:inventory").container;
    const items = collect();
    for (let i = 0; i < SLOTS; i++) container.setItem(i, items[i]);
    if (world.structureManager.get(id)) world.structureManager.delete(id);
    world.structureManager.createFromWorld(id, dim, POS, POS, {
      includeBlocks: false,
      includeEntities: true,
      saveMode: StructureSaveMode.World,
    });
    entity.remove();
    const back = await readStructure(dim, id);
    const count = (list) => list.reduce((n, s) => n + (s ? s.amount : 0), 0);
    if (count(back) !== count(items)) {
      throw new Error(`Speichern unvollständig (${count(back)} von ${count(items)})`);
    }
    return items;
  });
}

export function loadItems(id) {
  return locked(async () => readStructure(await ready(), id));
}

export function deleteItems(id) {
  if (world.structureManager.get(id)) world.structureManager.delete(id);
}

export const playerStoreId = (player) => "pvpkit:inv_" + player.id.replace(/[^0-9a-z]/gi, "n");
