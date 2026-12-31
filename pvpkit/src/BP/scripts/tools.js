// Schmieden: ein Ruestungsteil oder eine Waffe mit Verzauberungen sofort herstellen.
import { ItemStack, EquipmentSlot } from "@minecraft/server";
import { enchant, equipSafe, giveStack } from "./items.js";
import * as game from "./game.js";
import { openEditorHome, iconOf } from "./editor.js";
import { page, next, BACK } from "./forms.js";

export const MATERIALS = {
  armor: [["Leder", "leather"], ["Ketten", "chainmail"], ["Kupfer", "copper"], ["Eisen", "iron"],
    ["Gold", "golden"], ["Diamant", "diamond"], ["Netherit", "netherite"]],
  weapon: [["Holz", "wooden"], ["Stein", "stone"], ["Kupfer", "copper"], ["Eisen", "iron"],
    ["Gold", "golden"], ["Diamant", "diamond"], ["Netherit", "netherite"]],
};
const PIECES = [["Ganzes Set", "all"], ["Helm", "helmet"], ["Brustplatte", "chestplate"], ["Hose", "leggings"], ["Stiefel", "boots"]];
const WEAPONS = [["Schwert und Axt", "both"], ["Nur Schwert", "sword"], ["Nur Axt", "axe"]];
const SLOT = { helmet: EquipmentSlot.Head, chestplate: EquipmentSlot.Chest, leggings: EquipmentSlot.Legs, boots: EquipmentSlot.Feet };
export const DEF_ARMOR = { mat: 5, piece: 0, prot: 2, unb: 3, mend: 0, wear: 1 };
export const DEF_WEAPON = { mat: 5, what: 0, sharp: 2, unb: 3, mend: 0 };
const DIMENSION_HINT = "§eOhne Operator-Rechte geht die Schmiede nur in einer Arena.";

function last(player, key, def) {
  try {
    return { ...def, ...JSON.parse(game.prefs.get(player, key) ?? "{}") };
  } catch (e) {
    return { ...def };
  }
}

/** Darf hier geschmiedet werden? Sichert ausserdem das echte Inventar. */
async function ready(player) {
  if (!game.mayUseKitsHere(player)) {
    game.msg(player, DIMENSION_HINT);
    return false;
  }
  return game.protect(player);
}

export async function forgeArmor(player, c) {
  if (!(await ready(player))) return false;
  const mat = MATERIALS.armor[c.mat][1];
  const piece = PIECES[c.piece][1];
  for (const part of piece === "all" ? Object.keys(SLOT) : [piece]) {
    const stack = new ItemStack(`minecraft:${mat}_${part}`, 1);
    enchant(stack, { protection: c.prot, unbreaking: c.unb, mending: c.mend });
    if (c.wear) equipSafe(player, SLOT[part], stack);
    else giveStack(player, stack);
  }
  player.playSound("random.anvil_use", { volume: 0.5 });
  game.msg(player, `${MATERIALS.armor[c.mat][0]}: ${PIECES[c.piece][0]} hergestellt.`);
  return true;
}

export async function forgeWeapon(player, c) {
  if (!(await ready(player))) return false;
  const mat = MATERIALS.weapon[c.mat][1];
  const what = WEAPONS[c.what][1];
  for (const kind of what === "both" ? ["sword", "axe"] : [what]) {
    const stack = new ItemStack(`minecraft:${mat}_${kind}`, 1);
    enchant(stack, { sharpness: c.sharp, unbreaking: c.unb, mending: c.mend });
    giveStack(player, stack);
  }
  player.playSound("random.anvil_use", { volume: 0.5 });
  game.msg(player, `${MATERIALS.weapon[c.mat][0]}: ${WEAPONS[c.what][0]} hergestellt.`);
  return true;
}

const level = (v) => (v ? "§a" + v : "§7aus");
const BOOK = "textures/items/book_enchanted";

/** Eine Seite zum Durchklicken. rows: [Feld, Text, Werte, Symbol] */
async function forgePage(player, key, def, title, rows, craft) {
  const c = last(player, key, def);
  for (;;) {
    const what = await page(player, "list", title, [
      { text: "§aHerstellen", icon: "textures/items/diamond_pickaxe", value: "craft" },
      ...rows.map(([field, text, , icon]) => ({ text: text(c), icon: icon?.(c) ?? BOOK, value: field })),
      BACK,
    ], "Antippen = nächster Wert. Schleichen + Benutzen wiederholt die letzte Auswahl.");
    if (what === undefined) return;
    if (what === "back") return "back";
    if (what === "craft") {
      await craft(player, c);
      return;
    }
    c[what] = next(rows.find((r) => r[0] === what)[2], c[what]);
    game.prefs.set(player, key, JSON.stringify(c));
  }
}

const index = (list) => list.map((_, i) => i);

export function openArmorForge(player, repeat = false) {
  if (repeat) return forgeArmor(player, last(player, "forgeA", DEF_ARMOR));
  return forgePage(player, "forgeA", DEF_ARMOR, "Rüstungs-Schmiede", [
    ["mat", (c) => "Material: §e" + MATERIALS.armor[c.mat][0], index(MATERIALS.armor),
      (c) => iconOf({ id: MATERIALS.armor[c.mat][1] + "_chestplate" })],
    ["piece", (c) => "Teil: §e" + PIECES[c.piece][0], index(PIECES),
      (c) => iconOf({ id: MATERIALS.armor[c.mat][1] + "_helmet" })],
    ["prot", (c) => "Schutz: " + level(c.prot), [0, 1, 2, 4]],
    ["unb", (c) => "Haltbarkeit: " + level(c.unb), [0, 1, 3]],
    ["mend", (c) => "Reparatur: " + (c.mend ? "§aan" : "§7aus"), [0, 1]],
    ["wear", (c) => "Direkt anziehen: " + (c.wear ? "§aja" : "§7nein"), [1, 0], () => "textures/items/iron_chestplate"],
  ], forgeArmor);
}

export function openWeaponForge(player, repeat = false) {
  if (repeat) return forgeWeapon(player, last(player, "forgeW", DEF_WEAPON));
  return forgePage(player, "forgeW", DEF_WEAPON, "Waffen-Schmiede", [
    ["mat", (c) => "Material: §e" + MATERIALS.weapon[c.mat][0], index(MATERIALS.weapon),
      (c) => iconOf({ id: MATERIALS.weapon[c.mat][1] + "_sword" })],
    ["what", (c) => "Waffe: §e" + WEAPONS[c.what][0], index(WEAPONS), (c) => iconOf({ id: MATERIALS.weapon[c.mat][1] + "_axe" })],
    ["sharp", (c) => "Schärfe: " + level(c.sharp), [0, 1, 2, 3, 4, 5]],
    ["unb", (c) => "Haltbarkeit: " + level(c.unb), [0, 1, 3]],
    ["mend", (c) => "Reparatur: " + (c.mend ? "§aan" : "§7aus"), [0, 1]],
  ], forgeWeapon);
}

export async function openForges(player) {
  const what = await page(player, "tiles", "Schmieden", [
    BACK,
    { text: "Rüstungs-\nSchmiede", icon: "textures/items/diamond_chestplate", value: "armor" },
    { text: "Waffen-\nSchmiede", icon: "textures/items/diamond_axe", value: "weapon" },
    { text: "Kit-Editor", icon: "textures/items/book_writable", value: "book" },
    { text: "Werkzeuge\nins Inventar", icon: "textures/items/name_tag", value: "items" },
  ], "Sofort verzaubert, ohne Zaubertisch");
  if (what === undefined) return;
  if (what === "back") return "back";
  if (what === "armor") return openArmorForge(player);
  if (what === "weapon") return openWeaponForge(player);
  if (what === "book") return openEditorHome(player);
  if (what === "items" && (await ready(player))) game.giveTools(player);
}
