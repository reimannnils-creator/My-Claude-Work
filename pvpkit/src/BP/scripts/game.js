// Spielablauf: Kits vergeben, Arenen betreten, aufbauen und wiederherstellen, Verlassen.
import { system, world, GameMode, Player, ItemStack, PlayerPermissionLevel, CommandPermissionLevel, StructureSaveMode } from "@minecraft/server";
import { ARENAS, MAP_REVISION, TILE } from "./maps.js";
import { buildArena, restoreTiles } from "./builder.js";
import { kitById } from "./kits.js";
import * as kitstore from "./kitstore.js";
import * as store from "./store.js";
import { clearInventory, applyKit, applySnapshot, snapshot, addMenuItem, giveStack, hasItem, TOOL_ITEMS } from "./items.js";

export const DIM = store.DIM;
const busy = new Set();
/** Nach einem Teleport meldet das Spiel kurz noch die alte Position: so lange nicht als Absturz werten. */
export const graceUntil = new Map();

export const isAdmin = (p) =>
  p.hasTag("pvpkit_admin") ||
  p.playerPermissionLevel === PlayerPermissionLevel.Operator ||
  p.commandPermissionLevel >= CommandPermissionLevel.GameDirectors;

export const msg = (p, text) => {
  if (p.isValid) p.sendMessage("§d[PvPKit]§r " + text);
};

const get = (p, k) => p.getDynamicProperty("pvpkit:" + k);
const set = (p, k, v) => p.setDynamicProperty("pvpkit:" + k, v);
export const locationOf = (p) => get(p, "loc") || "";
/** Gibt es ein gesichertes Inventar? (liegt in der Welt, ueberlebt auch Add-on-Updates) */
export const isSaved = (p) => world.structureManager.get(store.playerStoreId(p)) !== undefined;
export const prefs = { get, set };
export const isBusy = (p) => busy.has(p.id);

/** Kits und Schmieden: Operatoren ueberall, alle anderen nur in der Arena-Welt (kein Kopieren in die Welt). */
export const mayUseKitsHere = (p) => isAdmin(p) || p.dimension.id === DIM;

/** Pro Spieler immer nur eine Aktion gleichzeitig. */
async function exclusive(player, fn) {
  if (busy.has(player.id)) {
    msg(player, "§eEinen Moment, die letzte Aktion läuft noch.");
    return false;
  }
  busy.add(player.id);
  try {
    await fn();
    return true;
  } catch (e) {
    console.warn(`[PvPKit] ${e} ${e?.stack ?? ""}`);
    msg(player, "§cFehler: " + e);
    return false;
  } finally {
    busy.delete(player.id);
  }
}

// ------------------------------------------------------------ Inventar sichern
/** Sichert Inventar, XP und Spielmodus, bevor etwas ueberschrieben wird. Nur beim ersten Mal. */
async function protectInventory(player) {
  if (isSaved(player)) return;
  await store.saveItems(store.playerStoreId(player), () => snapshot(player));
  set(player, "xp", player.getTotalXp());
  set(player, "gm", player.getGameMode());
  clearInventory(player);
  player.resetLevel();
  msg(player, "Dein Inventar ist gesichert. Zurück: PvP-Menü, dann §eVerlassen§r.");
}

/** Vor Schmieden/Werkzeugen: im Kreativmodus ist nichts zu sichern. */
export function protect(player) {
  if (player.getGameMode() === GameMode.Creative) return Promise.resolve(true);
  return exclusive(player, () => protectInventory(player));
}

function rememberReturn(player) {
  if (player.dimension.id === DIM) return;
  const l = player.location;
  set(player, "ret", JSON.stringify({ d: player.dimension.id, x: l.x, y: l.y, z: l.z }));
}

export function resetStats(player) {
  for (const e of player.getEffects()) player.removeEffect(e.typeId);
  player.getComponent("minecraft:health").resetToMaxValue();
  player.extinguishFire(false);
  player.addEffect("saturation", 40, { amplifier: 20, showParticles: false });
}

// ------------------------------------------------------------ Kits
export function kitName(ref) {
  if (!ref) return "";
  if (ref.startsWith("eigen:")) return kitstore.byId(ref.slice(6))?.name ?? "";
  return kitById(ref)?.name ?? "";
}

/** ref = Standard-Kit-ID oder "eigen:<id>". Laeuft innerhalb von exclusive(). */
async function applyRef(player, ref) {
  const kit = ref.startsWith("eigen:") ? kitstore.asKit(ref.slice(6)) : kitById(ref);
  if (!kit) throw new Error("Dieses Kit gibt es nicht mehr");
  await protectInventory(player);
  clearInventory(player);
  resetStats(player);
  const problems = applyKit(player, kit);
  if (problems.length) console.warn("[PvPKit] Kit " + ref + ": " + problems.join(" | "));
  for (const [effect, amplifier] of kit.effects ?? []) {
    player.addEffect(effect, 20 * 60 * 60, { amplifier, showParticles: false });
  }
  addMenuItem(player);
  set(player, "lastKit", ref);
  msg(player, `Kit §b${kitName(ref)}§r erhalten.`);
}

/** force: ein Operator vergibt das Kit, dann bleibt der Spieler wo er ist. */
export function giveKit(player, ref, force = false) {
  if (!force && !mayUseKitsHere(player)) return joinArena(player, get(player, "lastArena") ?? 0, ref);
  return exclusive(player, () => applyRef(player, ref));
}

// ------------------------------------------------------------ Arenen aufbauen und wiederherstellen
const builtKey = (map) => "pvpkit:built_" + map.id;
const marker = (map) => `pvpkit:platz_${map.id}`; // Welt-Struktur: hier wurde schon einmal gebaut
export const arenaReady = (map) => world.getDynamicProperty(builtKey(map)) === MAP_REVISION;

const dirty = new Map();
export function dirtyOf(map) {
  let tiles = dirty.get(map.id);
  if (!tiles) {
    tiles = new Set(JSON.parse(world.getDynamicProperty("pvpkit:dirty_" + map.id) ?? "[]"));
    dirty.set(map.id, tiles);
  }
  return tiles;
}
const saveDirty = (map) => world.setDynamicProperty("pvpkit:dirty_" + map.id, JSON.stringify([...dirtyOf(map)]));

/** Arena, in deren Flaeche die Position liegt. */
export function arenaAt(dimension, pos) {
  if (dimension.id !== DIM) return undefined;
  return ARENAS.find(({ origin: o, size: s }) => pos.x >= o.x && pos.x < o.x + s.x && pos.z >= o.z && pos.z < o.z + s.z);
}

/** Diese Kachel (und bei Randnaehe die Nachbarn) spaeter wiederherstellen. */
export function markDirty(map, pos) {
  const tiles = dirtyOf(map);
  const before = tiles.size;
  for (const dx of [-8, 0, 8]) {
    for (const dz of [-8, 0, 8]) {
      const tx = Math.floor((pos.x + dx - map.origin.x) / TILE);
      const tz = Math.floor((pos.z + dz - map.origin.z) / TILE);
      if (tx >= 0 && tz >= 0 && tx < 5 && tz < 5) tiles.add(tz * 5 + tx);
    }
  }
  if (tiles.size !== before) saveDirty(map);
}

/** Von Spielern gesetzte Bloecke: nur die duerfen wieder abgebaut werden. */
export const placed = new Map();
export const placedOf = (map) => placed.get(map.id) ?? placed.set(map.id, new Set()).get(map.id);

export function playersIn(loc) {
  return world.getAllPlayers().filter((p) => p.dimension.id === DIM && locationOf(p) === loc);
}
const playersOfArena = (map) => playersIn("arena:" + ARENAS.indexOf(map));

const jobs = new Map(); // Karte -> laufender Auftrag
const retryAt = new Map(); // Karte -> fruehester Tick fuer den naechsten Versuch
let buildChain = Promise.resolve();

async function work(map, job, force) {
  const bar = system.runInterval(() => {
    const pct = Math.min(99, Math.floor((job.state.done / (job.state.total || 1)) * 100));
    for (const p of job.waiting) if (p.isValid) p.onScreenDisplay.setActionBar(`§d${map.name}§f: §e${pct} %`);
  }, 5);
  const start = system.currentTick;
  try {
    if (!arenaReady(map)) {
      // schon einmal gebaut (z. B. vor einem Update)? Dann vorher leeren
      const again = world.structureManager.get(marker(map)) !== undefined;
      await buildArena(map, job.state, again);
      if (!again) world.structureManager.createEmpty(marker(map), { x: 1, y: 1, z: 1 }, StructureSaveMode.World);
      world.setDynamicProperty(builtKey(map), MAP_REVISION);
    } else {
      job.state.done = 0;
      try {
        await restoreTiles(map, [...dirtyOf(map)], job.state, force ? () => playersOfArena(map).forEach(park) : undefined);
      } catch (e) {
        // Die Arena steht ja: Spieler duerfen rein, der Rest wird in einer Minute nachgeholt
        console.warn(`[PvPKit] Wiederherstellen ${map.id}: ${e}`);
        retryAt.set(map.id, system.currentTick + 1200);
        return;
      }
    }
    dirtyOf(map).clear();
    saveDirty(map);
    placedOf(map).clear();
    job.ticks = system.currentTick - start;
  } finally {
    system.clearRun(bar);
    for (const p of job.waiting) if (p.isValid) p.onScreenDisplay.setActionBar("");
  }
}

/** Sorgt dafuer, dass die Arena steht; leere Arenen werden dabei wiederhergestellt. */
export function prepareArena(map, player, force = false) {
  let job = jobs.get(map.id);
  if (!job) {
    const others = playersOfArena(map).filter((p) => p.id !== player?.id);
    if (arenaReady(map) && !(dirtyOf(map).size && (force || !others.length))) return Promise.resolve();
    job = { state: { done: 0, total: 1 }, waiting: new Set() };
    jobs.set(map.id, job);
    const mine = job;
    job.run = buildChain.then(() => work(map, mine, force));
    buildChain = job.run.then(() => {}, () => {});
    const done = () => jobs.delete(map.id);
    job.run.then(done, done);
  }
  if (player) job.waiting.add(player);
  return job.run;
}

/** Leere, benutzte Arenen im Hintergrund wiederherstellen, damit der naechste Start sofort geht. */
export function restoreEmptyArenas() {
  for (const map of ARENAS) {
    if (jobs.size) return;
    if (arenaReady(map) && dirtyOf(map).size && !playersOfArena(map).length && system.currentTick >= (retryAt.get(map.id) ?? 0)) {
      prepareArena(map).catch((e) => console.warn(`[PvPKit] Wiederherstellen ${map.id}: ${e}`));
    }
  }
}

/** Waehrend des Zuruecksetzens zuschauen: sonst faellt man durch die geleerten Kacheln in den Tod. */
function park(player) {
  if (get(player, "parked") || player.getGameMode() === GameMode.Spectator) return;
  set(player, "parked", player.getGameMode());
  player.setGameMode(GameMode.Spectator);
}

export function unpark(player) {
  const mode = get(player, "parked");
  if (!mode) return;
  player.setGameMode(mode);
  set(player, "parked", undefined);
}

export function resetArena(index, by) {
  const map = ARENAS[index];
  if (!map) return Promise.resolve();
  for (let i = 0; i < 25; i++) dirtyOf(map).add(i);
  saveDirty(map);
  playersOfArena(map).forEach(park);
  const release = () => {
    for (const p of playersOfArena(map)) {
      teleportTo(p, pickSpawn(map, []));
      unpark(p);
    }
  };
  return prepareArena(map, by, true).then(() => {
    release();
    if (by) msg(by, `§b${map.name}§r zurückgesetzt.`);
  }).catch((e) => {
    release();
    if (by) msg(by, "§c" + e);
  });
}

// ------------------------------------------------------------ Betreten und Verlassen
/** Spawnpunkt, der am weitesten von anderen Spielern der Arena entfernt ist. */
export function pickSpawn(map, others) {
  if (!others.length) return map.spawns[Math.floor(Math.random() * map.spawns.length)];
  let best = map.spawns[0];
  let bestDist = -1;
  for (const s of map.spawns) {
    const d = Math.min(...others.map((p) => Math.hypot(p.location.x - s.x, p.location.y - s.y, p.location.z - s.z)));
    if (d > bestDist) {
      best = s;
      bestDist = d;
    }
  }
  return best;
}

export function teleportTo(player, spawn) {
  graceUntil.set(player.id, system.currentTick + 60);
  player.teleport({ x: spawn.x, y: spawn.y, z: spawn.z }, {
    dimension: world.getDimension(DIM),
    rotation: { x: 0, y: spawn.yaw },
  });
  player.addEffect("slow_falling", 60, { showParticles: false }); // bis die Chunks da sind
}

function fade(player) {
  player.camera.fade({
    fadeTime: { fadeInTime: 0.15, holdTime: 0.35, fadeOutTime: 0.45 },
    fadeColor: { red: 0.07, green: 0.02, blue: 0.14 },
  });
}

function setMode(player, mode) {
  if (player.getGameMode() !== GameMode.Creative && player.getGameMode() !== GameMode.Spectator) player.setGameMode(mode);
}

/** Wohin der Spieler zuletzt wollte: wer waehrend eines Baus etwas anderes waehlt, wird nicht mehr geholt. */
const wish = new Map();
const want = (player) => {
  const n = (wish.get(player.id) ?? 0) + 1;
  wish.set(player.id, n);
  return n;
};

/** kitRef: Kit-Referenz oder null (aktuelles Inventar behalten). */
export async function joinArena(player, index, kitRef) {
  const map = ARENAS[index];
  if (!map) return false;
  const mine = want(player);
  try {
    await prepareArena(map, player);
  } catch (e) {
    console.warn(`[PvPKit] Arena ${map.id}: ${e} ${e?.stack ?? ""}`);
    msg(player, "§cDie Arena konnte nicht gebaut werden: " + e);
    return false;
  }
  if (!player.isValid || wish.get(player.id) !== mine) return false;
  return exclusive(player, async () => {
    rememberReturn(player);
    await protectInventory(player);
    const loc = "arena:" + index;
    const others = playersIn(loc).filter((p) => p.id !== player.id);
    fade(player);
    set(player, "loc", loc);
    set(player, "lastArena", index);
    teleportTo(player, pickSpawn(map, others));
    setMode(player, GameMode.Survival);
    if (kitRef) await applyRef(player, kitRef);
    else {
      addMenuItem(player);
    }
    player.addEffect("slow_falling", 60, { showParticles: false });
    player.onScreenDisplay.setTitle("§d" + map.name, { fadeInDuration: 5, stayDuration: 25, fadeOutDuration: 10, subtitle: kitName(kitRef) });
  });
}

export function giveTools(player) {
  for (const id of TOOL_ITEMS) if (!hasItem(player, id)) giveStack(player, new ItemStack(id, 1));
}

/** Zurueck in die normale Welt: Inventar, XP, Spielmodus und Position wiederherstellen. */
export function leave(player) {
  want(player);
  return exclusive(player, async () => {
    if (!isSaved(player)) {
      msg(player, "Du bist nicht im PvP-Modus.");
      return;
    }
    const items = await store.loadItems(store.playerStoreId(player));
    for (const e of player.getEffects()) player.removeEffect(e.typeId);
    applySnapshot(player, items);
    player.resetLevel();
    const xp = get(player, "xp") ?? 0;
    if (xp > 0) player.addExperience(xp);
    const gm = get(player, "gm");
    if (gm) player.setGameMode(gm);
    set(player, "loc", "");
    set(player, "parked", undefined);
    if (player.dimension.id === DIM) {
      const ret = get(player, "ret");
      let target;
      if (ret) target = JSON.parse(ret);
      else {
        const s = world.getDefaultSpawnLocation();
        target = { d: "minecraft:overworld", x: s.x, y: s.y > 320 ? 100 : s.y, z: s.z };
      }
      fade(player);
      player.teleport({ x: target.x, y: target.y, z: target.z }, { dimension: world.getDimension(target.d) });
    }
    store.deleteItems(store.playerStoreId(player));
    set(player, "ret", undefined);
    msg(player, "Inventar wiederhergestellt.");
  });
}
