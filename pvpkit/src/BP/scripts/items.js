// ItemStacks bauen und ins Inventar legen.
import { ItemStack, Potions, EnchantmentTypes, EquipmentSlot, ItemLockMode } from "@minecraft/server";

export const ARMOR_SLOTS = [EquipmentSlot.Head, EquipmentSlot.Chest, EquipmentSlot.Legs, EquipmentSlot.Feet, EquipmentSlot.Offhand];
export const MENU_ITEM = "pvpkit:menu";
export const TOOL_ITEMS = ["pvpkit:armor_forge", "pvpkit:weapon_forge", "pvpkit:kit_book"];

const full = (id) => (id.includes(":") ? id : "minecraft:" + id);

/** Verzauberungen aufsetzen; gibt Fehler als Text in problems zurueck. */
export function enchant(stack, ench, problems) {
  if (!ench) return;
  const comp = stack.getComponent("minecraft:enchantable");
  if (!comp) {
    problems?.push(`${stack.typeId}: nicht verzauberbar`);
    return;
  }
  for (const [name, level] of Object.entries(ench)) {
    if (!level) continue;
    try {
      const type = EnchantmentTypes.get(name);
      if (!type) throw new Error("unbekannte Verzauberung");
      comp.addEnchantment({ type, level: Math.min(level, type.maxLevel) });
    } catch (e) {
      problems?.push(`${stack.typeId}: ${name} ${level} -> ${e}`);
    }
  }
}

/** Ein Kit-Eintrag -> Liste von ItemStacks (Traenke stapeln nicht). */
export function buildStacks(spec, problems) {
  const out = [];
  try {
    if (spec.potion) {
      for (let i = 0; i < spec.n; i++) out.push(Potions.resolve(full(spec.potion), spec.delivery));
      return out;
    }
    const probe = new ItemStack(full(spec.id), 1);
    let rest = spec.n;
    while (rest > 0) {
      const take = Math.min(rest, probe.maxAmount);
      const s = new ItemStack(full(spec.id), take);
      enchant(s, spec.ench, problems);
      if (spec.extra?.color) {
        const dye = s.getComponent("minecraft:dyeable");
        if (dye) dye.color = spec.extra.color;
      }
      if (spec.extra?.haltbar) {
        const d = s.getComponent("minecraft:durability");
        if (d) d.damage = d.maxDurability - spec.extra.haltbar;
      }
      out.push(s);
      rest -= take;
    }
  } catch (e) {
    problems?.push(`${spec.potion ?? spec.id}: ${e}`);
  }
  return out;
}

export const inventoryOf = (player) => player.getComponent("minecraft:inventory").container;
export const equipmentOf = (player) => player.getComponent("minecraft:equippable");

export function clearInventory(player) {
  inventoryOf(player).clearAll();
  const eq = equipmentOf(player);
  for (const slot of ARMOR_SLOTS) eq.setEquipment(slot, undefined);
}

export function menuStack() {
  const s = new ItemStack(MENU_ITEM, 1);
  s.lockMode = ItemLockMode.inventory;
  return s;
}

export function hasItem(player, typeId) {
  const inv = inventoryOf(player);
  for (let i = 0; i < inv.size; i++) if (inv.getItem(i)?.typeId === typeId) return true;
  return false;
}

/** Menue-Gegenstand in den letzten freien Platz (Hotbar rechts zuerst). */
export function addMenuItem(player) {
  if (hasItem(player, MENU_ITEM)) return;
  const inv = inventoryOf(player);
  const order = [8, 7, 6, 5, 4, 3, 2, 1, 0];
  for (let i = 9; i < inv.size; i++) order.push(i);
  const slot = order.find((i) => !inv.getItem(i));
  if (slot !== undefined) inv.setItem(slot, menuStack());
}

/** In den ersten freien Platz; ist alles voll, vor die Fuesse legen. */
export function giveStack(player, stack) {
  const rest = inventoryOf(player).addItem(stack);
  if (rest) player.dimension.spawnItem(rest, player.location);
}

/** Ruestung anlegen; vorhandene Ruestung wandert ins Inventar (nichts geht verloren). */
export function equipSafe(player, slot, stack) {
  const eq = equipmentOf(player);
  const old = eq.getEquipment(slot);
  eq.setEquipment(slot, stack);
  if (old) giveStack(player, old);
}

/** Ein Standard-Kit in das (leere) Inventar legen. Gibt Problemliste zurueck. */
export function applyKit(player, kit) {
  const problems = [];
  const inv = inventoryOf(player);
  const eq = equipmentOf(player);
  const map = { head: EquipmentSlot.Head, chest: EquipmentSlot.Chest, legs: EquipmentSlot.Legs, feet: EquipmentSlot.Feet };
  for (const [key, slot] of Object.entries(map)) {
    const spec = kit.armor?.[key];
    if (spec) eq.setEquipment(slot, buildStacks(spec, problems)[0]);
  }
  if (kit.offhand) eq.setEquipment(EquipmentSlot.Offhand, buildStacks(kit.offhand, problems)[0]);
  // selbst gebaute Kits haben feste Plaetze (0-8 Schnellleiste, 9-35 Inventar)
  (kit.slots ?? []).forEach((spec, i) => {
    if (!spec || i >= inv.size) return;
    const stack = buildStacks(spec, problems)[0];
    if (stack) inv.setItem(i, stack);
  });
  let slot = 0;
  for (const spec of kit.items ?? []) {
    for (const stack of buildStacks(spec, problems)) {
      if (slot >= inv.size) break;
      inv.setItem(slot++, stack);
    }
  }
  return problems;
}

/** Gesamtes Inventar als 41 Eintraege (36 Plaetze + Helm, Brust, Hose, Stiefel, Zweithand). */
export function snapshot(player, skipOwnItems = false) {
  const inv = inventoryOf(player);
  const eq = equipmentOf(player);
  const own = (s) => (skipOwnItems && s && s.typeId.startsWith("pvpkit:") ? undefined : s);
  const out = [];
  for (let i = 0; i < 36; i++) out.push(own(inv.getItem(i)));
  for (const slot of ARMOR_SLOTS) out.push(own(eq.getEquipment(slot)));
  return out;
}

export function applySnapshot(player, items) {
  const inv = inventoryOf(player);
  const eq = equipmentOf(player);
  clearInventory(player);
  for (let i = 0; i < 36; i++) if (items[i]) inv.setItem(i, items[i]);
  ARMOR_SLOTS.forEach((slot, i) => {
    if (items[36 + i]) eq.setEquipment(slot, items[36 + i]);
  });
}

/** Ein ItemStack als Kit-Eintrag (fuer "Aus meinem Inventar"). */
export function specOf(stack) {
  if (!stack || stack.typeId.startsWith("pvpkit:")) return null;
  const id = stack.typeId.replace(/^minecraft:/, "");
  const potion = stack.getComponent("minecraft:potion");
  if (potion) {
    return {
      potion: potion.potionEffectType.id.replace(/^minecraft:/, ""),
      delivery: potion.potionDeliveryType.id.replace(/^minecraft:/, ""),
      n: 1,
    };
  }
  const spec = { id, n: stack.amount };
  const list = stack.getComponent("minecraft:enchantable")?.getEnchantments() ?? [];
  if (list.length) spec.ench = Object.fromEntries(list.map((e) => [e.type.id.replace(/^minecraft:/, ""), e.level]));
  return spec;
}
