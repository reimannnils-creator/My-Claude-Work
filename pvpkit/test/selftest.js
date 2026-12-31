// Nur fuer den Server-Test (nicht im Release).
import { system, world, ItemStack, GameMode, EquipmentSlot, Potions, EnchantmentTypes, Direction } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { spawnSimulatedPlayer } from "@minecraft/server-gametest";
import { ARENAS } from "./maps.js";
import { KITS } from "./kits.js";
import { ITEMS } from "./catalog.js";
import { CHECK } from "./map_check.js";
import * as store from "./store.js";
import * as kitstore from "./kitstore.js";
import * as game from "./game.js";
import { buildStacks, snapshot, inventoryOf, equipmentOf, specOf, applyKit, clearInventory } from "./items.js";
import * as tools from "./tools.js";
import * as menu from "./menu.js";
import * as editor from "./editor.js";
import { script, rest } from "./fakeui.js";

let fails = 0, passes = 0;
const ok = (cond, text) => { if (cond) passes++; else { fails++; console.error("TEST FEHLER: " + text); } };
const say = (t) => console.warn("TEST " + t);
const step = async (name, fn) => { try { await fn(); say("fertig: " + name); } catch (e) { fails++; console.error(`TEST ABBRUCH ${name}: ${e} ${e?.stack ?? ""}`); } };
const wait = (t) => system.waitTicks(t);

function desc(s) {
  if (!s) return "-";
  const e = s.getComponent("minecraft:enchantable")?.getEnchantments() ?? [];
  const p = s.getComponent("minecraft:potion");
  return `${s.typeId}x${s.amount}[${e.map((x) => x.type.id + x.level).sort().join(",")}]${p ? p.potionEffectType.id + "/" + p.potionDeliveryType.id : ""}${s.nameTag ?? ""}`;
}
const fingerprint = (list) => list.map(desc).join("|");
const has = (p, id) => [...Array(36).keys()].some((i) => inventoryOf(p).getItem(i)?.typeId === id);

async function testKits() {
  for (const kit of KITS) {
    const problems = [];
    const specs = [...Object.values(kit.armor ?? {}), ...(kit.offhand ? [kit.offhand] : []), ...kit.items, ...(kit.slots ?? [])];
    let slots = 0;
    for (const spec of specs) {
      const stacks = buildStacks(spec, problems);
      ok(stacks.length > 0, `${kit.id}: ${spec.id ?? spec.potion} leer`);
      for (const [n, lv] of Object.entries(spec.ench ?? {})) {
        const got = stacks[0]?.getComponent("minecraft:enchantable")?.getEnchantment(n)?.level;
        ok(got === lv, `${kit.id}: ${spec.id} ${n} soll ${lv} ist ${got}`);
      }
    }
    for (const spec of kit.items) slots += buildStacks(spec, []).length;
    ok(slots <= 36, `${kit.id}: ${slots} Plaetze`);
    for (const p of problems) ok(false, `${kit.id}: ${p}`);
  }
  ok(KITS.length === 32, "32 Kits, sind " + KITS.length);
}

async function testCatalog() {
  let bad = 0;
  for (const e of ITEMS) {
    try {
      let stack;
      if (e.k.startsWith("potion:")) {
        const [, potion, delivery] = e.k.split(":");
        stack = buildStacks({ potion, delivery, n: 1 }, [])[0];
        const back = specOf(stack);
        // aus dem Inventar gelesen muss wieder derselbe Katalog-Eintrag herauskommen
        if (`potion:${back.potion}:${back.delivery}` !== e.k) { bad++; console.error(`TEST Trank ${e.k} liest sich als ${back.potion}:${back.delivery}`); }
      } else stack = new ItemStack("minecraft:" + e.k, 1);
      if (!stack) throw new Error("kein Stapel");
      if (!e.k.startsWith("potion:")) editor.enchantsFor(e.k);
    } catch (err) {
      bad++;
      console.error(`TEST Katalog ${e.k}: ${err}`);
    }
  }
  ok(bad === 0, "Katalog: " + bad + " Fehler");
  const sword = editor.enchantsFor("diamond_sword").map((e) => e[0]).join(",");
  say("Schwert kann: " + sword);
  say("Bogen kann: " + editor.enchantsFor("bow").map((e) => e[0]).join(","));
  say("Streitkolben kann: " + editor.enchantsFor("mace").map((e) => e[0]).join(","));
  say("Brustplatte kann: " + editor.enchantsFor("netherite_chestplate").map((e) => e[0]).join(","));
  ok(sword.includes("sharpness") && !sword.includes("protection"), "Schwert-Verzauberungen: " + sword);
  const a = editor.withEnchant("bow", { infinity: 1 }, "mending", 1) ?? {};
  ok(a.mending === 1 && !a.infinity, "Reparatur ersetzt Unendlichkeit: " + JSON.stringify(a));
  const b = editor.withEnchant("diamond_chestplate", { protection: 4, unbreaking: 3 }, "blast_protection", 2) ?? {};
  ok(b.blast_protection === 2 && !b.protection && b.unbreaking === 3, "Explosionsschutz ersetzt Schutz: " + JSON.stringify(b));
}

async function checkArena(map) {
  const dim = world.getDimension(game.DIM);
  const o = map.origin;
  const top = dim.heightRange.max - 1;
  const groups = new Map();
  const add = (x, y, z, fn) => {
    const key = Math.floor(x / 64) + "," + Math.floor(z / 64);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push([x, y, z, fn]);
  };
  let bad = 0, n = 0;
  const free = ["update_bit", "growing_plant_age", "age_bit", "bamboo_leaf_size", "bamboo_stalk_thickness"];
  for (const [x, y, z, name, st] of CHECK[map.id]) {
    add(x, y, z, (b) => {
      if (b.typeId !== name) return `soll ${name} ist ${b.typeId}`;
      for (const [k, v] of Object.entries(st)) {
        const got = b.permutation.getState(k);
        if (got !== undefined && got !== v && !free.includes(k)) return `${name} ${k}: soll ${v} ist ${got}`;
      }
    });
  }
  for (const [x, z] of [[0, 0], [0, 160], [319, 200], [160, 0], [17, 319], [319, 0], [0, 319]]) {
    for (const y of [0, 75, top - o.y]) add(x, y, z, (b) => (b.typeId === "minecraft:barrier" ? undefined : "keine Barriere: " + b.typeId));
  }
  add(160, top - o.y, 160, (b) => (b.isAir ? undefined : "oben nicht offen: " + b.typeId));
  for (const s of map.spawns) {
    const x = Math.floor(s.x) - o.x, y = Math.floor(s.y) - o.y, z = Math.floor(s.z) - o.z;
    add(x, y, z, (b) => (b.isAir && b.above().isAir && !b.below().isAir && !b.below().isLiquid ? undefined : `Spawn unsicher: ${b.below().typeId}/${b.typeId}/${b.above().typeId}`));
  }
  const tam = world.tickingAreaManager;
  let area = 0;
  for (const [key, list] of groups) {
    const [kx, kz] = key.split(",").map(Number);
    const from = { x: o.x + kx * 64, y: o.y, z: o.z + kz * 64 };
    const to = { x: Math.min(from.x + 63, o.x + 319), y: o.y, z: Math.min(from.z + 63, o.z + 319) };
    const id = `pvpkit_test_${map.key}_${area++}`;
    await wait(5);
    tam.createTickingArea(id, { dimension: dim, from, to }).catch((e) => console.error("TEST area " + e));
    for (const [px, py, pz, fn] of list) {
      const pos = { x: o.x + px, y: o.y + py, z: o.z + pz };
      await store.waitLoaded(dim, pos, 1200);
      const err = fn(dim.getBlock(pos));
      n++;
      if (err && ++bad < 6) console.error(`TEST ${map.id} @${px},${py},${pz}: ${err}`);
    }
    tam.removeTickingArea(id);
  }
  ok(bad === 0, `Arena ${map.id}: ${bad} von ${n} Stichproben falsch`);
  say(`${map.id}: ${n} Stichproben, ${bad} falsch`);
}

async function testArenas() {
  const limit = Number(world.getDynamicProperty("test:arenen") ?? ARENAS.length);
  for (const map of ARENAS.slice(0, limit)) {
    const t0 = Date.now(), k0 = system.currentTick;
    await game.prepareArena(map);
    say(`${map.id} gebaut in ${((Date.now() - t0) / 1000).toFixed(1)} s, ${system.currentTick - k0} Ticks`);
    ok(system.currentTick - k0 <= 200, `${map.id}: Bau braucht ${system.currentTick - k0} Ticks`);
    ok(game.arenaReady(map), map.id + " nicht als gebaut gemerkt");
    await checkArena(map);
    const t1 = system.currentTick;
    await game.prepareArena(map);
    ok(system.currentTick - t1 <= 1, "zweiter Aufruf baut neu");
  }
  ARENAS.forEach((map, i) => ok(map.spawns.length === 8, map.id + ": Spawns " + map.spawns.length));
}

/** Zerstoerung und Zusatzbloecke muessen nach dem Zuruecksetzen wieder weg sein. */
async function testRestore() {
  const dim = world.getDimension(game.DIM);
  const tam = world.tickingAreaManager;
  const map = ARENAS[0];
  const [sx, sy, sz, name] = CHECK[map.id][0];
  const o = map.origin;
  const solid = { x: o.x + sx, y: o.y + sy, z: o.z + sz };
  const s = map.spawns[0];
  const extra = { x: Math.floor(s.x), y: Math.floor(s.y) + 1, z: Math.floor(s.z) };
  for (const [i, pos] of [solid, extra].entries()) {
    await wait(10);
    tam.createTickingArea("t_r" + i, { dimension: dim, from: pos, to: pos }).catch(() => {});
    await store.waitLoaded(dim, pos, 600);
  }
  dim.getBlock(solid).setType("minecraft:air");
  dim.getBlock(extra).setType("minecraft:obsidian");
  dim.spawnItem(new ItemStack("minecraft:apple", 1), { x: extra.x + 0.5, y: extra.y + 2, z: extra.z + 0.5 });
  game.markDirty(map, solid);
  game.markDirty(map, extra);
  tam.removeTickingArea("t_r0");
  tam.removeTickingArea("t_r1");
  const tiles = game.dirtyOf(map).size;
  const k0 = system.currentTick;
  await game.prepareArena(map);
  say(`Wiederherstellen: ${tiles} Kacheln in ${system.currentTick - k0} Ticks`);
  ok(game.dirtyOf(map).size === 0, "noch als benutzt gemerkt");
  for (const [i, pos] of [solid, extra].entries()) {
    await wait(10);
    tam.createTickingArea("t_s" + i, { dimension: dim, from: pos, to: pos }).catch(() => {});
    await store.waitLoaded(dim, pos, 600);
  }
  await wait(5);
  ok(dim.getBlock(solid).typeId === name, `zerstoerter Block nicht zurueck: ${dim.getBlock(solid).typeId} statt ${name}`);
  ok(dim.getBlock(extra).isAir, "Zusatzblock noch da: " + dim.getBlock(extra).typeId);
  tam.removeTickingArea("t_s0");
  tam.removeTickingArea("t_s1");
}

let p, q, before, xpBefore;

async function setupPlayers() {
  const over = world.getDimension("overworld");
  await world.tickingAreaManager.createTickingArea("t_spawn", { dimension: over, from: { x: -8, y: -64, z: -8 }, to: { x: 8, y: 0, z: 8 } });
  await store.waitLoaded(over, { x: 0, y: -60, z: 0 });
  for (let x = -4; x <= 6; x++) for (let z = -4; z <= 6; z++) over.getBlock({ x, y: -60, z }).setType("minecraft:stone");
  p = spawnSimulatedPlayer({ dimension: over, x: 0.5, y: -59, z: 0.5 }, "Tester", GameMode.Survival);
  q = spawnSimulatedPlayer({ dimension: over, x: 2.5, y: -59, z: 2.5 }, "Zweiter", GameMode.Survival);
  await wait(80);
  p.addTag("pvpkit_admin");
  say(`Rechte: p=${game.isAdmin(p)} q=${game.isAdmin(q)}`);
  const inv = inventoryOf(p);
  inv.clearAll();
  const named = new ItemStack("minecraft:diamond_pickaxe", 1);
  named.nameTag = "Meine Hacke";
  named.getComponent("minecraft:enchantable").addEnchantment({ type: EnchantmentTypes.get("fortune"), level: 3 });
  inv.setItem(0, named);
  inv.setItem(1, new ItemStack("minecraft:dirt", 64));
  inv.setItem(20, Potions.resolve("minecraft:strong_healing", "ThrownSplash"));
  inv.setItem(35, new ItemStack("minecraft:apple", 7));
  equipmentOf(p).setEquipment(EquipmentSlot.Head, new ItemStack("minecraft:iron_helmet", 1));
  equipmentOf(p).setEquipment(EquipmentSlot.Offhand, new ItemStack("minecraft:shield", 1));
  p.addExperience(100);
  before = fingerprint(snapshot(p));
  xpBefore = p.getTotalXp();
  // echte Formulare: nimmt die Script-API unsere Aufrufe an?
  const form = new ActionFormData().title("§q§k§r§1§rTest").body("").button("§r").button("Knopf", "textures/items/diamond_sword");
  // ein simulierter Spieler antwortet nie: nicht darauf warten, nur auf Ablehnung pruefen
  form.show(q).then(
    (r) => say("echtes Formular: canceled=" + r.canceled + " " + (r.cancelationReason ?? "")),
    (e) => say("FEHLER echtes Formular: " + e),
  );
  await wait(40);
}

async function testPlayers() {
  await game.giveKit(p, "diamant");
  ok(game.isSaved(p), "Inventar nicht als gesichert markiert");
  ok(inventoryOf(p).getItem(0)?.typeId === "minecraft:diamond_sword", "Kit diamant: " + desc(inventoryOf(p).getItem(0)));
  ok(p.dimension.id === "minecraft:overworld", "Operator soll bleiben wo er ist");

  // ohne Operator-Rechte: Kit nur in der Arena
  clearInventory(q);
  inventoryOf(q).setItem(3, new ItemStack("minecraft:bread", 5));
  await game.giveKit(q, "standard");
  await wait(20);
  ok(q.dimension.id === game.DIM && game.locationOf(q) === "arena:0", `Spieler nicht in Arena: ${q.dimension.id} ${game.locationOf(q)}`);
  ok(has(q, "minecraft:iron_sword"), "Kit standard fehlt");

  await game.joinArena(p, 0, "netherit");
  await wait(20);
  ok(p.dimension.id === game.DIM && game.locationOf(p) === "arena:0", "p nicht in Arena 0");
  ok(Math.abs(p.location.y - ARENAS[0].spawns[0].y) < 4, "Hoehe " + p.location.y);
  ok(Math.hypot(p.location.x - q.location.x, p.location.z - q.location.z) > 10, "Spawns zu nah");

  for (const kit of KITS) ok(await game.giveKit(q, kit.id), "giveKit " + kit.id);
  await game.giveKit(q, "crystal_dreizack");
  const soll = ["netherite_sword:1", "netherite_axe:1", "enchanted_golden_apple:16", "golden_apple:64", "bamboo_planks:64",
    "trident:1", "obsidian:16", "end_crystal:16", "ender_pearl:8", "experience_bottle:64", "totem_of_undying:1",
    "totem_of_undying:1", "bamboo_planks:64", "totem_of_undying:1", "bow:1", "arrow:64", "arrow:64"];
  soll.forEach((want, i) => {
    const s = inventoryOf(q).getItem(i);
    const got = s ? s.typeId.replace("minecraft:", "") + ":" + s.amount : "leer";
    ok(got === want, `Screenshot-Kit Platz ${i}: soll ${want} ist ${got}`);
  });
  const lv = (i, n) => inventoryOf(q).getItem(i)?.getComponent("minecraft:enchantable")?.getEnchantment(n)?.level;
  ok(lv(0, "sharpness") === 4 && lv(1, "sharpness") === 4 && lv(5, "impaling") === 5 && lv(5, "loyalty") === 3 && lv(5, "mending") === 1,
    "Screenshot-Kit Verzauberungen");
  ok(lv(14, "power") === 5 && lv(14, "unbreaking") === 2 && lv(14, "mending") === 1, "Bogen");
  say("Screenshot-Kit geprueft");
  await game.giveKit(q, "trash");
  const left = (s) => { const d = s?.getComponent("minecraft:durability"); return d && d.maxDurability - d.damage; };
  const eqq = q.getComponent("minecraft:equippable");
  const sw = inventoryOf(q).getItem(0);
  ok(left(sw) === 1, "Trash Schwert Rest " + left(sw));
  ok(left(eqq.getEquipment("Chest")) === 32, "Trash Brust Rest " + left(eqq.getEquipment("Chest")));
  ok(left(eqq.getEquipment("Feet")) === 32, "Trash Schuhe Rest " + left(eqq.getEquipment("Feet")));
  ok(eqq.getEquipment("Head")?.typeId === "minecraft:turtle_helmet" && eqq.getEquipment("Legs")?.typeId === "minecraft:golden_leggings", "Trash Helm/Hose");
  for (const [id, n] of [["rotten_flesh", 128], ["ice", 15], ["web", 2], ["golden_apple", 1], ["water_bucket", 1], ["oak_planks", 64]]) {
    let sum = 0;
    for (let i = 0; i < 36; i++) { const s = inventoryOf(q).getItem(i); if (s?.typeId === "minecraft:" + id) sum += s.amount; }
    ok(sum === n, `Trash ${id}: ${sum} statt ${n}`);
  }
  const sp = inventoryOf(q).getItem(2);
  ok(sp?.typeId === "minecraft:netherite_spear" && left(sp) === 2, "Trash Speer Rest " + left(sp));
  say("Trash-Kit geprueft");
  await game.giveKit(q, "standard");

  say("Tod");
  p.kill();
  await wait(30);
  p.respawn();
  await wait(80);
  ok(p.dimension.id === game.DIM && game.locationOf(p) === "arena:0", `nach Tod: ${p.dimension.id} ${game.locationOf(p)}`);
  ok(has(p, "minecraft:netherite_sword"), "nach Tod ohne dasselbe Kit: " + desc(inventoryOf(p).getItem(0)));
}

async function testProtection() {
  const dim = world.getDimension(game.DIM);
  const map = ARENAS[0];
  await wait(60);
  const s = map.spawns[0];
  q.teleport({ x: s.x, y: s.y, z: s.z });
  await wait(30);
  const under = { x: Math.floor(s.x), y: Math.floor(s.y) - 1, z: Math.floor(s.z) };
  for (let t = 0; t < 400 && !dim.getBlock(under); t++) await wait(1);
  ok(!!dim.getBlock(under), "Arena um den Testspieler nicht geladen");
  const floor = dim.getBlock(under).typeId;
  q.breakBlock(under);
  await wait(120);
  q.stopBreakingBlock();
  ok(dim.getBlock(under).typeId === floor, `Arenaboden abbaubar: ${floor} -> ${dim.getBlock(under).typeId}`);
  // eigenen Block setzen und wieder abbauen
  const spot = { x: under.x + 1, y: under.y, z: under.z };
  dim.getBlock(spot).above().setType("minecraft:air");
  const above = { x: spot.x, y: spot.y + 1, z: spot.z };
  inventoryOf(q).setItem(0, new ItemStack("minecraft:dirt", 4));
  const used = q.useItemInSlotOnBlock(0, spot, Direction.Up);
  await wait(20);
  const set = dim.getBlock(above).typeId;
  say(`setzen: ${used} ${set}`);
  if (set === "minecraft:dirt") {
    ok(game.placedOf(map).size === 1, "gesetzter Block nicht gemerkt");
    ok(game.dirtyOf(map).size > 0, "Arena nicht als benutzt gemerkt");
    q.breakBlock(above);
    await wait(80);
    q.stopBreakingBlock();
    say("eigener Block nach Abbauen: " + dim.getBlock(above).typeId);
    ok(dim.getBlock(above).isAir, "eigener Block nicht abbaubar");
  } else say("Setzen mit Testspieler ging nicht - nicht geprueft");
  // Explosion zerstoert die Arena nicht
  dim.createExplosion({ x: under.x + 0.5, y: under.y + 1.5, z: under.z + 0.5 }, 5, { breaksBlocks: true });
  await wait(10);
  ok(dim.getBlock(under).typeId === floor, "Explosion zerstoert die Arena");
  q.getComponent("minecraft:health").resetToMaxValue();
  await wait(20);
}

async function testEditor() {
  clearInventory(p);
  // Kit von Grund auf zusammenklicken
  script(["Neues Kit",
    5, "^Waffen$", "^Diamant-Schwert$", "Schärfe", "Schärfe", "Schärfe", "Haltbarkeit", "Fertig",
    0, "^Netherit-Helm$", "Schutz", "Schutz", "Reparatur", "Fertig",
    6, "^Tränke$", "Heilung II", "Noch einmal", "Fertig",
    8, "^Essen$", "^Goldapfel$", "Anzahl", "Fertig",
    4, "^Extras$", "^Totem$", "Fertig",
    42, ["Testkit"],
    41, "Zurück"]);
  const res = await editor.openEditorHome(p);
  ok(res === "back" && rest() === 0, `Editor-Ablauf: ${res}, offen ${rest()}`);
  const kits = kitstore.list();
  ok(kits.length === 1 && kits[0].name === "Testkit", "Kit nicht gespeichert: " + JSON.stringify(kits));
  if (!kits.length) return;
  const data = kitstore.load(kits[0].id);
  const d = JSON.stringify(data);
  ok(data.slots[0]?.id === "diamond_sword" && data.slots[0].ench?.sharpness === 3 && data.slots[0].ench?.unbreaking === 1, "Schwert: " + JSON.stringify(data.slots[0]));
  ok(data.armor.head?.ench?.protection === 2 && data.armor.head.ench.mending === 1, "Helm: " + JSON.stringify(data.armor.head));
  ok(data.slots[1]?.potion === "strong_healing" && data.slots[2]?.potion === "strong_healing", "Traenke: " + d);
  ok(data.slots[3]?.id === "golden_apple" && data.slots[3].n === 32, "Goldapfel: " + JSON.stringify(data.slots[3]));
  ok(data.offhand?.id === "totem_of_undying", "Zweithand: " + JSON.stringify(data.offhand));

  // das Kit benutzen: genau an diesen Plaetzen
  ok(await game.giveKit(p, "eigen:" + kits[0].id), "eigenes Kit geben");
  ok(desc(inventoryOf(p).getItem(0)) === "minecraft:diamond_swordx1[sharpness3,unbreaking1]", "Platz 0: " + desc(inventoryOf(p).getItem(0)));
  ok(inventoryOf(p).getItem(3)?.amount === 32, "Platz 3: " + desc(inventoryOf(p).getItem(3)));
  ok(equipmentOf(p).getEquipment(EquipmentSlot.Offhand)?.typeId === "minecraft:totem_of_undying", "Totem fehlt");

  // Ruestungs-Set, aus Inventar, Testen, Vorlage, Loeschen
  script(["Testkit", "Rüstungs-Set", "Material", "Anlegen", 45]);
  await editor.openEditorHome(p);
  ok(equipmentOf(p).getEquipment(EquipmentSlot.Chest)?.typeId === "minecraft:netherite_chestplate", "Set + Testen: " + desc(equipmentOf(p).getEquipment(EquipmentSlot.Chest)));

  clearInventory(p);
  const custom = new ItemStack("minecraft:netherite_sword", 1);
  inventoryOf(p).setItem(4, custom);
  inventoryOf(p).setItem(12, Potions.resolve("minecraft:long_swiftness", "Consume"));
  inventoryOf(p).setItem(13, new ItemStack("minecraft:cooked_beef", 9));
  const print = fingerprint(snapshot(p, true));
  script(["Testkit", "Aus Inventar", "Ja", 41, "Zurück"]);
  await editor.openEditorHome(p);
  clearInventory(p);
  await game.giveKit(p, "eigen:" + kits[0].id);
  ok(fingerprint(snapshot(p, true)) === print, `Aus Inventar anders:\n ${fingerprint(snapshot(p, true))}\n ${print}`);

  script(["Aus Vorlage", "^Netherit Pro$", 41, "Zurück"]);
  await editor.openEditorHome(p);
  ok(kitstore.list().length === 2, "Vorlage nicht gespeichert: " + kitstore.list().length);
  script(["Netherit Pro \\(eigen\\)", 46, "Ja", "Zurück"]);
  await editor.openEditorHome(p);
  ok(kitstore.list().length === 1, "Kit nicht geloescht");

  // fremdes Kit: nur als Kopie bearbeiten
  script(["Testkit", "Kopie", 41, "Zurück"]);
  await editor.openEditorHome(q);
  const all = kitstore.list();
  ok(all.length === 2 && all[1].owner === q.id && all[0].owner === p.id, "Kopie: " + JSON.stringify(all));

  // viele Kits und ein grosses Kit (Grenzen)
  const big = kitstore.emptyData();
  for (let i = 0; i < 36; i++) big.slots[i] = { id: "netherite_sword", n: 1, ench: { sharpness: 5, unbreaking: 3, mending: 1, fire_aspect: 2, knockback: 2 } };
  big.armor = { head: big.slots[0], chest: big.slots[0], legs: big.slots[0], feet: big.slots[0] };
  const entry = kitstore.save(null, "Gross", big, p);
  ok(JSON.stringify(kitstore.load(entry.id)) === JSON.stringify(big), "grosses Kit nicht vollstaendig gespeichert");
  kitstore.save(entry.id, "Gross 2", big, p);
  ok(kitstore.list().filter((k) => k.id === entry.id).length === 1 && kitstore.byId(entry.id).name === "Gross 2", "Umbenennen");
  kitstore.remove(entry.id);
}

async function testMenus() {
  script(["Arenen", "Feuerschlund", "^Mace PvP$"]);
  const k0 = system.currentTick;
  await menu.openMain(p);
  await wait(20);
  ok(game.locationOf(p) === "arena:3", "Arena-Menue: " + game.locationOf(p) + " offen " + rest());
  ok(has(p, "minecraft:mace"), "Mace-Kit fehlt");
  say(`Menue -> Feuerschlund ${system.currentTick - k0} Ticks`);

  // Operator gibt allen ein Kit, sie bleiben wo sie sind
  script(["Verwaltung", "Kit an", "^Goldrausch$", "Alle Spieler"]);
  await menu.openMain(p);
  await wait(20);
  ok(equipmentOf(q).getEquipment(EquipmentSlot.Head)?.typeId === "minecraft:golden_helmet", "Kit an alle: " + desc(equipmentOf(q).getEquipment(EquipmentSlot.Head)));
  ok(game.locationOf(p) === "arena:3", "Vergabe verschiebt Spieler");

  const modusVor = p.getGameMode();
  script(["Verwaltung", "zurücksetzen", "Feuerschlund", "Ja"]);
  await menu.openMain(p);
  await wait(10);
  say(`Zuruecksetzen mit Spieler drin, offen ${rest()}`);
  await game.prepareArena(ARENAS[3]);
  await wait(20);
  ok(p.getComponent("minecraft:health").currentValue > 0, "beim Zuruecksetzen gestorben");
  ok(p.getGameMode() === modusVor, "Spielmodus nach dem Zuruecksetzen: " + p.getGameMode());

  script(["Nochmal"]);
  await menu.openMain(p);
  await wait(20);
  ok(game.locationOf(p) === "arena:3", "Nochmal: " + game.locationOf(p));

  // Schmieden
  script(["Schmieden", "Rüstungs", "Herstellen"]);
  await menu.openMain(p);
  await wait(10);
  ok(desc(equipmentOf(p).getEquipment(EquipmentSlot.Legs)) === "minecraft:diamond_leggingsx1[protection2,unbreaking3]", "Schmiede: " + desc(equipmentOf(p).getEquipment(EquipmentSlot.Legs)));
  script(["Material", "Herstellen"]);
  await tools.openArmorForge(p);
  ok(equipmentOf(p).getEquipment(EquipmentSlot.Legs)?.typeId === "minecraft:netherite_leggings", "Material-Wechsel: " + desc(equipmentOf(p).getEquipment(EquipmentSlot.Legs)));
  await tools.openArmorForge(p, true);
  for (let mat = 0; mat < 7; mat++) {
    for (const prot of [0, 1, 2, 4]) for (const unb of [0, 1, 3]) {
      clearInventory(p);
      await tools.forgeArmor(p, { mat, piece: 0, prot, unb, mend: 1, wear: 0 });
    }
    const c = desc(inventoryOf(p).getItem(1));
    ok(c.includes("protection4") && c.includes("unbreaking3") && c.includes("mending1"), "Schmiede Ruestung: " + c);
    for (let sharp = 0; sharp < 6; sharp++) {
      clearInventory(p);
      await tools.forgeWeapon(p, { mat, what: 0, sharp, unb: 3, mend: 0 });
    }
    ok(desc(inventoryOf(p).getItem(1)).includes("_axe") && desc(inventoryOf(p).getItem(1)).includes("sharpness5"), "Schmiede Axt: " + desc(inventoryOf(p).getItem(1)));
  }
  await game.protect(p);
  game.giveTools(p);
  ok(has(p, "pvpkit:kit_book") && has(p, "pvpkit:armor_forge"), "Werkzeuge fehlen");
}

async function testLeave() {
  script(["Verlassen"]);
  await menu.openMain(p);
  await wait(40);
  ok(p.dimension.id === "minecraft:overworld", "nach Verlassen in " + p.dimension.id);
  const after = fingerprint(snapshot(p));
  ok(after === before, `Inventar nach Verlassen anders:\n  vorher ${before}\n  nachher ${after}`);
  ok(p.getTotalXp() === xpBefore, `XP ${p.getTotalXp()} != ${xpBefore}`);
  ok(!game.isSaved(p) && game.locationOf(p) === "", "Marker nicht geloescht");
  ok(Math.abs(p.location.x - 0.5) < 3, "Rueckkehrort " + p.location.x);

  for (const e of world.getDimension(game.DIM).getEntities({ type: "pvpkit:locker" })) e.remove();
  ok(await game.leave(q), "Zweiter verlassen");
  await wait(20);
  ok(inventoryOf(q).getItem(3)?.typeId === "minecraft:bread" && inventoryOf(q).getItem(3).amount === 5, "q Inventar: " + desc(inventoryOf(q).getItem(3)));

  // ohne Operator-Rechte geht ausserhalb der Arena keine Schmiede
  clearInventory(q);
  await tools.forgeWeapon(q, { mat: 6, what: 1, sharp: 5, unb: 3, mend: 0 });
  ok(![...Array(36).keys()].some((i) => inventoryOf(q).getItem(i)), "Schmiede ausserhalb ohne Rechte moeglich");

  say("Befehle");
  p.runCommand("pvpkit:kit uhc");
  await wait(30);
  ok(has(p, "minecraft:web"), "Befehl /pvpkit:kit");
  p.runCommand("pvpkit:arena vulkan mace");
  await wait(60);
  ok(game.locationOf(p) === "arena:3", "Befehl /pvpkit:arena " + game.locationOf(p));
  // in die Leere -> tot -> wieder in die Arena
  await wait(60);
  p.teleport({ x: ARENAS[3].origin.x + 30, y: ARENAS[3].origin.y + 5, z: ARENAS[3].origin.z + 30 });
  await wait(30);
  p.respawn();
  await wait(80);
  ok(game.locationOf(p) === "arena:3" && p.location.y > ARENAS[3].killY, `nach Absturz ${game.locationOf(p)} ${p.location.y}`);

  // aus der Arena-Welt geraten ohne Rechte: eigenes Inventar zurueck
  clearInventory(q);
  inventoryOf(q).setItem(7, new ItemStack("minecraft:diamond", 3));
  await game.joinArena(q, 0, "standard");
  await wait(80);
  q.teleport({ x: 2.5, y: -59, z: 2.5 }, { dimension: world.getDimension("overworld") });
  await wait(60);
  ok(!game.isSaved(q) && inventoryOf(q).getItem(7)?.typeId === "minecraft:diamond", "Inventar nicht automatisch zurueck: " + desc(inventoryOf(q).getItem(7)));

  p.runCommand("pvpkit:leave");
  await wait(40);
  ok(fingerprint(snapshot(p)) === before, "zweites Verlassen: Inventar anders " + fingerprint(snapshot(p)));
  for (const map of ARENAS) {
    ok(p.runCommand(`fog @s push pvpkit:fog_${map.key} pvpkit_arena`).successCount === 1, "fog push " + map.key);
    p.runCommand("fog @s remove pvpkit_arena");
  }
}

world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => say(`playerSpawn ${player.name} initial=${initialSpawn}`));
system.afterEvents.scriptEventReceive.subscribe(async (ev) => {
  if (ev.id !== "pvpkit:selftest") return;
  if (ev.message === "kurz") {
    await step("Katalog", testCatalog);
    say(`ENDE ok=${passes} fehler=${fails}`);
    return;
  }
  if (ev.message) world.setDynamicProperty("test:arenen", Number(ev.message));
  await step("Kits", testKits);
  await step("Katalog", testCatalog);
  await step("Arenen", testArenas);
  await step("Wiederherstellen", testRestore);
  await step("Testspieler", setupPlayers);
  await step("Spieler", testPlayers);
  await step("Schutz", testProtection);
  await step("Editor", testEditor);
  await step("Menues", testMenus);
  await step("Verlassen", testLeave);
  say(`ENDE ok=${passes} fehler=${fails}`);
});
