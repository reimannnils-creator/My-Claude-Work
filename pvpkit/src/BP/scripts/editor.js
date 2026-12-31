// Kit-Editor: eigene Kits wie in einem Inventar zusammenklicken. Speichert nach jeder Aenderung.
import { system, ItemStack, EnchantmentTypes } from "@minecraft/server";
import { ModalFormData } from "@minecraft/server-ui";
import { CATEGORIES, ITEMS } from "./catalog.js";
import { KITS, kitById } from "./kits.js";
import * as kitstore from "./kitstore.js";
import * as game from "./game.js";
import { specOf, snapshot } from "./items.js";
import { page, confirm, next, show, BACK } from "./forms.js";

const BY_KEY = new Map(ITEMS.map((e) => [e.k, e]));
const keyOf = (spec) => (spec.potion ? `potion:${spec.potion}:${spec.delivery}` : spec.id);
export const iconOf = (spec) => BY_KEY.get(keyOf(spec))?.i ?? "textures/items/name_tag";
const nameOf = (spec) => BY_KEY.get(keyOf(spec))?.n ?? (spec.id ?? spec.potion).replace(/_/g, " ");
const BOOK = "textures/items/book_enchanted";

const PARTS = ["head", "chest", "legs", "feet"];
const EMPTY_ICON = {
  head: "textures/items/empty_armor_slot_helmet", chest: "textures/items/empty_armor_slot_chestplate",
  legs: "textures/items/empty_armor_slot_leggings", feet: "textures/items/empty_armor_slot_boots",
  offhand: "textures/items/empty_armor_slot_shield",
};
const PART_NAME = { head: "Helm", chest: "Brustplatte", legs: "Hose", feet: "Stiefel", offhand: "Zweithand" };

// ------------------------------------------------------------ Verzauberungen
// [id, Name, Stufen zum Durchklicken]
export const ENCHANTS = [
  ["sharpness", "Schärfe", [0, 1, 2, 3, 4, 5]], ["protection", "Schutz", [0, 1, 2, 4]],
  ["power", "Stärke", [0, 1, 2, 3, 5]], ["unbreaking", "Haltbarkeit", [0, 1, 3]], ["mending", "Reparatur", [0, 1]],
  ["fire_aspect", "Verbrennung", [0, 1, 2]], ["knockback", "Rückstoß", [0, 1, 2]], ["punch", "Schlag", [0, 1, 2]],
  ["flame", "Flamme", [0, 1]], ["infinity", "Unendlichkeit", [0, 1]], ["quick_charge", "Schnellladen", [0, 1, 3]],
  ["multishot", "Mehrfachschuss", [0, 1]], ["piercing", "Durchschuss", [0, 2, 4]], ["loyalty", "Treue", [0, 3]],
  ["impaling", "Harpune", [0, 3, 5]], ["riptide", "Sog", [0, 1, 3]], ["channeling", "Entladung", [0, 1]],
  ["density", "Wucht", [0, 2, 5]], ["breach", "Durchschlag", [0, 2, 4]], ["wind_burst", "Windstoß", [0, 1, 3]],
  ["lunge", "Ausfall", [0, 1, 3]], ["efficiency", "Effizienz", [0, 3, 5]], ["feather_falling", "Federfall", [0, 2, 4]],
  ["thorns", "Dornen", [0, 1, 3]], ["blast_protection", "Explosionsschutz", [0, 2, 4]],
  ["projectile_protection", "Schusssicher", [0, 2, 4]], ["fire_protection", "Feuerschutz", [0, 2, 4]],
  ["depth_strider", "Wasserläufer", [0, 1, 3]], ["swift_sneak", "Huschen", [0, 1, 3]],
  ["soul_speed", "Seelentempo", [0, 1, 3]], ["respiration", "Atmung", [0, 3]], ["aqua_affinity", "Wasseraffinität", [0, 1]],
];

const probe = (id) => new ItemStack(id.includes(":") ? id : "minecraft:" + id, 1);

/** Welche Verzauberungen passen auf diesen Gegenstand? (fragt das Spiel selbst) */
export function enchantsFor(id) {
  // den Stapel festhalten: ohne Referenz raeumt das Spiel ihn sofort weg und die Komponente versagt
  const stack = probe(id);
  const comp = stack.getComponent("minecraft:enchantable");
  if (!comp) return [];
  return ENCHANTS.filter(([name]) => {
    const type = EnchantmentTypes.get(name);
    try {
      return !!type && comp.canAddEnchantment({ type, level: 1 });
    } catch (e) {
      return false;
    }
  }).map(([name, label, levels]) => [name, label, levels.filter((l) => l <= EnchantmentTypes.get(name).maxLevel)]);
}

/** Stufe setzen; was sich damit nicht vertraegt, faellt weg. */
export function withEnchant(id, ench, name, level) {
  const stack = probe(id);
  const comp = stack.getComponent("minecraft:enchantable");
  const out = {};
  const add = (n, l) => {
    const type = EnchantmentTypes.get(n);
    try {
      if (l && type && comp.canAddEnchantment({ type, level: l })) {
        comp.addEnchantment({ type, level: l });
        out[n] = l;
      }
    } catch (e) { /* vertraegt sich nicht mit dem schon Gesetzten: weglassen */ }
  };
  add(name, level);
  for (const [n, l] of Object.entries(ench ?? {})) if (n !== name) add(n, l);
  return stack && Object.keys(out).length ? out : null;
}

// ------------------------------------------------------------ Gegenstand waehlen
/** Gibt einen Kit-Eintrag, null (leeren) oder undefined (abgebrochen) zurueck. */
async function pickItem(player, part) {
  const toSpec = (entry) => {
    if (entry.k.startsWith("potion:")) {
      const [, potion, delivery] = entry.k.split(":");
      return { potion, delivery, n: 1 };
    }
    return { id: entry.k, n: probe(entry.k).maxAmount > 1 ? Math.min(16, probe(entry.k).maxAmount) : 1 };
  };
  const asEntry = (e) => ({ text: e.n, icon: e.i, value: e });
  const clear = { text: "Leer", icon: "textures/items/bucket_empty", value: "empty" };

  if (part && part !== "offhand") {
    const list = ITEMS.filter((e) => e.s === part);
    const r = await page(player, "icons", PART_NAME[part] + " wählen", [BACK, clear, ...list.map(asEntry)]);
    if (r === undefined || r === "back") return undefined;
    return r === "empty" ? null : toSpec(r);
  }
  for (;;) {
    const cat = await page(player, "icons", "Gegenstand wählen",
      [BACK, clear, ...CATEGORIES.map((c) => ({ text: c.name, icon: c.icon, value: c.id }))]);
    if (cat === undefined || cat === "back") return undefined;
    if (cat === "empty") return null;
    const r = await page(player, "icons", CATEGORIES.find((c) => c.id === cat).name,
      [BACK, ...ITEMS.filter((e) => e.c === cat).map(asEntry)]);
    if (r === undefined) return undefined;
    if (r !== "back") return toSpec(r);
  }
}

// ------------------------------------------------------------ ein Platz
const COUNTS = [1, 2, 3, 4, 6, 8, 12, 16, 32, 64];
const access = (data, ref) => {
  const [kind, key] = ref.split(":");
  if (kind === "s") return { part: null, get: () => data.slots[+key], set: (v) => (data.slots[+key] = v) };
  if (key === "offhand") return { part: "offhand", get: () => data.offhand, set: (v) => (data.offhand = v) };
  return { part: key, get: () => data.armor[key], set: (v) => (v ? (data.armor[key] = v) : delete data.armor[key]) };
};

async function editSlot(player, draft, ref, persist) {
  const slot = access(draft.data, ref);
  if (!slot.get()) {
    const picked = await pickItem(player, slot.part);
    if (!picked) return;
    slot.set(picked);
    persist();
  }
  for (;;) {
    const spec = slot.get();
    if (!spec) return;
    const entries = [{ text: "§aFertig", icon: iconOf(spec), value: "done" }];
    let enchants = [];
    if (!spec.potion) {
      const max = probe(spec.id).maxAmount;
      if (max > 1) entries.push({ text: `Anzahl: §e${spec.n}`, value: "count" });
      enchants = enchantsFor(spec.id);
      for (const [name, label] of enchants) {
        const level = spec.ench?.[name] ?? 0;
        const value = !level ? "§7aus" : name === "mending" || name === "infinity" ? "§aan" : "§a" + level;
        entries.push({ text: `${label}: ${value}`, icon: level ? BOOK : "textures/items/book_normal", value: "e:" + name });
      }
    }
    if (ref.startsWith("s:")) entries.push({ text: "Noch einmal in den nächsten freien Platz", icon: "textures/items/name_tag", value: "copy" });
    entries.push({ text: "Anderer Gegenstand", icon: "textures/items/compass_item", value: "other" });
    entries.push({ text: "§cPlatz leeren", icon: "textures/items/bucket_empty", value: "empty" });

    const what = await page(player, "list", nameOf(spec), entries, "Antippen = nächste Stufe");
    if (what === undefined || what === "done") return;
    if (what === "count") {
      const max = probe(spec.id).maxAmount;
      const list = [...new Set([...COUNTS.filter((n) => n <= max), max])];
      spec.n = next(list, spec.n);
    } else if (what.startsWith("e:")) {
      const name = what.slice(2);
      const levels = enchants.find((e) => e[0] === name)[2];
      spec.ench = withEnchant(spec.id, spec.ench, name, next(levels, spec.ench?.[name] ?? 0));
    } else if (what === "copy") {
      const free = draft.data.slots.findIndex((s) => !s);
      if (free >= 0) draft.data.slots[free] = JSON.parse(JSON.stringify(spec));
      else game.msg(player, "§cKein freier Platz mehr.");
    } else if (what === "other") {
      const picked = await pickItem(player, slot.part);
      if (picked !== undefined) slot.set(picked);
    } else if (what === "empty") {
      slot.set(null);
      persist();
      return;
    }
    persist();
  }
}

// ------------------------------------------------------------ Ruestungs-Set
const MATERIALS = [["leather", "Leder"], ["chainmail", "Ketten"], ["copper", "Kupfer"], ["iron", "Eisen"], ["golden", "Gold"],
  ["diamond", "Diamant"], ["netherite", "Netherit"]];

async function armorSet(player, draft) {
  const c = { mat: "diamond", prot: 2, unb: 3, mend: 0 };
  for (;;) {
    const mat = MATERIALS.find((m) => m[0] === c.mat)[1];
    const what = await page(player, "list", "Rüstungs-Set", [
      { text: "§aAnlegen", icon: iconOf({ id: c.mat + "_chestplate" }), value: "ok" },
      { text: `Material: §e${mat}`, icon: iconOf({ id: c.mat + "_helmet" }), value: "mat" },
      { text: `Schutz: ${c.prot ? "§a" + c.prot : "§7aus"}`, icon: BOOK, value: "prot" },
      { text: `Haltbarkeit: ${c.unb ? "§a" + c.unb : "§7aus"}`, icon: BOOK, value: "unb" },
      { text: `Reparatur: ${c.mend ? "§aan" : "§7aus"}`, icon: BOOK, value: "mend" },
      BACK,
    ], "Alle vier Teile auf einmal");
    if (what === undefined || what === "back") return false;
    if (what === "mat") c.mat = next(MATERIALS.map((m) => m[0]), c.mat);
    if (what === "prot") c.prot = next([0, 1, 2, 4], c.prot);
    if (what === "unb") c.unb = next([0, 1, 3], c.unb);
    if (what === "mend") c.mend = next([0, 1], c.mend);
    if (what === "ok") {
      const names = { head: "helmet", chest: "chestplate", legs: "leggings", feet: "boots" };
      for (const part of PARTS) {
        const ench = { protection: c.prot, unbreaking: c.unb, mending: c.mend };
        for (const k of Object.keys(ench)) if (!ench[k]) delete ench[k];
        draft.data.armor[part] = { id: `${c.mat}_${names[part]}`, n: 1, ench };
      }
      return true;
    }
  }
}

// ------------------------------------------------------------ Editor
function slotButton(spec, value, emptyIcon) {
  if (!spec) return { text: "§r", icon: emptyIcon, value };
  const enchanted = spec.ench && Object.keys(spec.ench).length ? "§d*§r" : "";
  return { text: enchanted + (spec.n > 1 ? String(spec.n) : "") || "§r", icon: iconOf(spec), value };
}

/** Reihenfolge ist fest mit dem Layout im Resource Pack verbunden (0-4, 5-13, 14-40, 41-46). */
export function editorButtons(data) {
  const out = PARTS.map((p) => slotButton(data.armor[p], "eq:" + p, EMPTY_ICON[p]));
  out.push(slotButton(data.offhand, "eq:offhand", EMPTY_ICON.offhand));
  for (let i = 0; i < 36; i++) out.push(slotButton(data.slots[i], "s:" + i));
  out.push({ text: "Fertig", value: "done" }, { text: "Name", value: "name" }, { text: "Aus Inventar", value: "inv" },
    { text: "Rüstungs-Set", value: "set" }, { text: "Testen", value: "test" }, { text: "§cLöschen", value: "delete" });
  return out;
}

export function fromInventory(player) {
  const items = snapshot(player, true);
  const data = kitstore.emptyData();
  for (let i = 0; i < 36; i++) data.slots[i] = specOf(items[i]);
  [...PARTS].forEach((part, n) => {
    const spec = specOf(items[36 + n]);
    if (spec) data.armor[part] = spec;
  });
  data.offhand = specOf(items[40]);
  return data;
}

async function askName(player, current) {
  const form = new ModalFormData().title("Name des Kits")
    .textField("Name", current, { defaultValue: current })
    .submitButton("Übernehmen");
  const r = await show(form, player, true); // X: zurueck in den Editor
  const name = r.canceled ? "" : String(r.formValues?.[0] ?? "").replace(/§./g, "").trim().slice(0, 24);
  return name || current;
}

/** draft = {id|null, name, data}. */
export async function editKit(player, draft) {
  const persist = () => {
    if (!draft.id && kitstore.isEmpty(draft.data)) return;
    try {
      draft.id = kitstore.save(draft.id, draft.name, draft.data, player).id;
    } catch (e) {
      game.msg(player, "§c" + e.message);
    }
  };
  persist();
  for (;;) {
    const what = await page(player, "editor", "Kit-Editor: " + draft.name, editorButtons(draft.data),
      "Platz antippen = bearbeiten. Wird automatisch gespeichert.");
    if (what === undefined) return;
    if (what === "done") return "back";
    if (what.startsWith("s:") || what.startsWith("eq:")) await editSlot(player, draft, what, persist);
    else if (what === "name") {
      draft.name = await askName(player, draft.name);
      persist();
    } else if (what === "inv") {
      if (kitstore.isEmpty(draft.data) || (await confirm(player, "Aus Inventar", "Das Kit durch dein jetziges Inventar ersetzen?"))) {
        const data = fromInventory(player);
        if (kitstore.isEmpty(data)) game.msg(player, "§cDein Inventar ist leer.");
        else {
          draft.data = data;
          persist();
        }
      }
    } else if (what === "set") {
      if (await armorSet(player, draft)) persist();
    } else if (what === "test") {
      if (draft.id) return game.giveKit(player, "eigen:" + draft.id);
      game.msg(player, "§cDas Kit ist noch leer.");
    } else if (what === "delete") {
      if (await confirm(player, "Löschen", `Kit "${draft.name}" wirklich löschen?`)) {
        if (draft.id) kitstore.remove(draft.id);
        return "back";
      }
    }
  }
}

const kitIcon = (id) => {
  const data = kitstore.load(id);
  const spec = data && (data.slots.find(Boolean) ?? data.armor.chest ?? data.offhand);
  return spec ? iconOf(spec) : "textures/items/book_writable";
};
export { kitIcon };

const newName = (player) => `Kit von ${player.name}`.slice(0, 24);

async function fromTemplate(player) {
  const id = await page(player, "icons", "Vorlage wählen",
    [BACK, ...KITS.map((k) => ({ text: k.name, icon: k.icon, value: k.id }))]);
  if (id === undefined || id === "back") return "back";
  const kit = kitById(id);
  return editKit(player, { id: null, name: (kit.name + " (eigen)").slice(0, 24), data: kitstore.fromStandard(kit) });
}

/** Startseite des Editors. Gibt "back" zurueck, wenn es ins Hauptmenue gehen soll. */
export async function openEditorHome(player) {
  for (;;) {
    const kits = kitstore.list();
    const admin = game.isAdmin(player);
    const what = await page(player, "icons", "Kit-Editor", [
      BACK,
      { text: "§aNeues Kit", icon: "textures/items/book_writable", value: "new" },
      { text: "Aus Vorlage", icon: "textures/items/book_enchanted", value: "template" },
      ...kits.map((k) => ({ text: k.owner === player.id ? k.name : `${k.name}\n§7${k.ownerName}`, icon: kitIcon(k.id), value: k.id })),
    ], "Deine Kits antippen zum Bearbeiten");
    if (what === undefined) return;
    if (what === "back") return "back";
    let result;
    if (what === "new") result = await editKit(player, { id: null, name: newName(player), data: kitstore.emptyData() });
    else if (what === "template") result = await fromTemplate(player);
    else {
      const kit = kitstore.byId(what);
      if (!kit) continue;
      if (kit.owner === player.id) result = await editKit(player, { id: kit.id, name: kit.name, data: kitstore.load(kit.id) });
      else {
        const choice = await page(player, "list", kit.name, [
          { text: "Benutzen", icon: kitIcon(kit.id), value: "use" },
          { text: "Als eigene Kopie bearbeiten", icon: "textures/items/book_writable", value: "copy" },
          ...(admin ? [{ text: "Original bearbeiten", icon: "textures/items/book_enchanted", value: "edit" }] : []),
          BACK,
        ], "Kit von " + kit.ownerName);
        if (choice === undefined) return;
        if (choice === "use") return game.giveKit(player, "eigen:" + kit.id);
        const data = kitstore.load(kit.id);
        if (choice === "copy") result = await editKit(player, { id: null, name: kit.name, data });
        else if (choice === "edit") result = await editKit(player, { id: kit.id, name: kit.name, data });
        else result = "back";
      }
    }
    if (result !== "back") return;
    await system.waitTicks(1);
  }
}
