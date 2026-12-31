// Die Standard-Kits. Neue Kits: einfach einen Eintrag ergaenzen.
// I(id, anzahl, verzauberungen, extras)  |  P(effekt, art, anzahl) = Trank

const I = (id, n = 1, ench = null, extra = null) => ({ id, n, ench, extra });
const P = (effect, delivery = "ThrownSplash", n = 1) => ({ potion: effect, delivery, n });

/** Komplettes Ruestungs-Set. mat: leather, chainmail, copper, iron, golden, diamond, netherite */
const A = (mat, ench = null, extra = null) => ({
  head: I(mat + "_helmet", 1, ench, extra),
  chest: I(mat + "_chestplate", 1, ench, extra),
  legs: I(mat + "_leggings", 1, ench, extra),
  feet: I(mat + "_boots", 1, ench, extra),
});

const FOOD = I("cooked_beef", 16);
const RED = { color: { red: 0.69, green: 0.18, blue: 0.15 } };
const P4 = { protection: 4, unbreaking: 3, mending: 1 };

export const CATEGORIES = [
  { id: "nahkampf", name: "Nahkampf", icon: "textures/items/iron_sword" },
  { id: "fernkampf", name: "Fernkampf", icon: "textures/items/bow_standby" },
  { id: "traenke", name: "Tränke und Effekte", icon: "textures/items/potion_bottle_splash_heal" },
  { id: "explosiv", name: "Kristall, Anker, TNT, Mace", icon: "textures/items/end_crystal" },
  { id: "spezial", name: "Spezial", icon: "textures/items/ender_pearl" },
];

const W4 = { sharpness: 4, unbreaking: 3, mending: 1 };

export const KITS = [
  // ---------------- Nach Screenshot vom 29.12.: feste Plaetze (0-8 Schnellleiste, 9-12 Inventar)
  { id: "crystal_dreizack", name: "Crystal Dreizack", cat: "explosiv", icon: "textures/items/trident",
    armor: A("netherite", P4),
    offhand: I("shield"),
    items: [],
    slots: [I("netherite_sword", 1, W4), I("netherite_axe", 1, W4), I("enchanted_golden_apple", 16), I("golden_apple", 64),
      I("bamboo_planks", 64), I("trident", 1, { impaling: 5, unbreaking: 3, loyalty: 3, mending: 1 }),
      I("obsidian", 16), I("end_crystal", 16), I("ender_pearl", 8),
      I("experience_bottle", 64), I("totem_of_undying"), I("totem_of_undying"), I("bamboo_planks", 64), I("totem_of_undying"),
      I("bow", 1, { unbreaking: 2, power: 5, mending: 1 }), I("arrow", 64), I("arrow", 64)] },

  // ---------------- Nahkampf
  { id: "standard", name: "Standard", cat: "nahkampf", icon: "textures/items/iron_sword",
    armor: A("iron"),
    items: [I("iron_sword"), I("bow"), I("arrow", 16), I("cooked_beef", 8)] },

  { id: "diamant", name: "Diamant", cat: "nahkampf", icon: "textures/items/diamond_sword",
    armor: A("diamond", { protection: 2, unbreaking: 1 }),
    offhand: I("shield"),
    items: [I("diamond_sword", 1, { sharpness: 2 }), I("diamond_axe", 1, { sharpness: 1 }), I("bow", 1, { power: 2 }),
      I("golden_apple", 4), I("arrow", 32), FOOD] },

  { id: "netherit", name: "Netherit Pro", cat: "nahkampf", icon: "textures/items/netherite_sword",
    armor: A("netherite", P4),
    offhand: I("totem_of_undying"),
    items: [I("netherite_sword", 1, { sharpness: 5, unbreaking: 3, mending: 1 }),
      I("netherite_axe", 1, { sharpness: 5, unbreaking: 3, mending: 1 }),
      I("golden_apple", 16), I("shield"), I("totem_of_undying"), I("ender_pearl", 8), FOOD] },

  { id: "axt_schild", name: "Axt und Schild", cat: "nahkampf", icon: "textures/items/diamond_axe",
    armor: A("diamond", { protection: 1 }),
    offhand: I("shield"),
    items: [I("diamond_axe", 1, { sharpness: 3 }), I("diamond_sword", 1, { sharpness: 2 }), I("crossbow"),
      I("arrow", 8), I("golden_apple", 2), FOOD] },

  { id: "kupfer", name: "Kupfer-Krieger", cat: "nahkampf", icon: "textures/items/copper_sword",
    armor: A("copper", { protection: 2, unbreaking: 3 }),
    items: [I("copper_sword", 1, { sharpness: 3 }), I("copper_axe", 1, { sharpness: 2 }), I("bow"),
      I("arrow", 16), I("golden_apple", 3), I("bread", 16)] },

  { id: "gold", name: "Goldrausch", cat: "nahkampf", icon: "textures/items/gold_sword",
    armor: A("golden", P4),
    items: [I("golden_sword", 1, { sharpness: 5, unbreaking: 3 }), I("golden_axe", 1, { sharpness: 4, unbreaking: 3 }),
      I("golden_apple", 8), I("golden_carrot", 16)] },

  { id: "ritter", name: "Ritter", cat: "nahkampf", icon: "textures/items/iron_chestplate",
    armor: A("iron", { protection: 3, unbreaking: 1 }),
    offhand: I("shield"),
    items: [I("iron_sword", 1, { sharpness: 2, knockback: 1 }), I("iron_axe", 1, { sharpness: 1 }),
      I("golden_apple", 4), FOOD] },

  { id: "speer", name: "Speerkämpfer", cat: "nahkampf", icon: "textures/items/trident",
    armor: A("iron", { protection: 2 }),
    items: [I("netherite_spear", 1, { sharpness: 3, lunge: 2, unbreaking: 3 }), I("diamond_sword", 1, { sharpness: 1 }),
      I("golden_apple", 4), FOOD] },

  // ---------------- Fernkampf
  { id: "bogen", name: "Bogenschütze", cat: "fernkampf", icon: "textures/items/bow_standby",
    armor: A("leather", { protection: 4, unbreaking: 3 }),
    items: [I("bow", 1, { power: 4, punch: 1, infinity: 1, unbreaking: 3 }), I("wooden_sword", 1, { sharpness: 2 }),
      I("golden_apple", 3), I("arrow", 1), FOOD],
    effects: [["speed", 0]] },

  { id: "armbrust", name: "Armbrustschütze", cat: "fernkampf", icon: "textures/items/crossbow_standby",
    armor: A("chainmail", { protection: 3, unbreaking: 3 }),
    items: [I("crossbow", 1, { quick_charge: 3, multishot: 1, unbreaking: 3 }),
      I("crossbow", 1, { piercing: 4, quick_charge: 2, unbreaking: 3 }),
      I("stone_sword", 1, { sharpness: 2 }), I("arrow", 64), I("golden_apple", 3), FOOD] },

  { id: "dreizack", name: "Poseidon", cat: "fernkampf", icon: "textures/items/trident",
    armor: { head: I("turtle_helmet", 1, { protection: 4, respiration: 3 }), chest: I("diamond_chestplate", 1, { protection: 2 }),
      legs: I("diamond_leggings", 1, { protection: 2 }), feet: I("diamond_boots", 1, { protection: 2, depth_strider: 3 }) },
    items: [I("trident", 1, { loyalty: 3, impaling: 5, unbreaking: 3 }), I("diamond_sword", 1, { sharpness: 1 }),
      I("water_bucket"), I("golden_apple", 4), FOOD] },

  { id: "flammen", name: "Flammenschütze", cat: "fernkampf", icon: "textures/items/blaze_powder",
    armor: A("chainmail", { fire_protection: 4, unbreaking: 3 }),
    items: [I("bow", 1, { power: 2, flame: 1 }), I("iron_sword", 1, { fire_aspect: 2 }), I("flint_and_steel"),
      I("arrow", 48), P("minecraft:long_fire_resistance", "Consume", 2), I("golden_apple", 3), FOOD] },

  { id: "schnee", name: "Schneeballschlacht", cat: "fernkampf", icon: "textures/items/snowball",
    armor: A("leather", { protection: 1 }),
    items: [I("snowball", 16), I("snowball", 16), I("snowball", 16), I("snowball", 16), I("egg", 16),
      I("wooden_sword", 1, { knockback: 2 }), I("powder_snow_bucket"), FOOD] },

  { id: "elytra", name: "Himmelsjäger", cat: "fernkampf", icon: "textures/items/elytra",
    armor: { head: I("diamond_helmet", 1, { protection: 3 }), chest: I("elytra", 1, { unbreaking: 3, mending: 1 }),
      legs: I("diamond_leggings", 1, { protection: 3 }), feet: I("diamond_boots", 1, { protection: 3, feather_falling: 4 }) },
    items: [I("bow", 1, { power: 3, unbreaking: 3 }), I("diamond_sword", 1, { sharpness: 2 }), I("firework_rocket", 64),
      I("arrow", 64), I("golden_apple", 6), FOOD] },

  // ---------------- Traenke und Effekte
  { id: "nodebuff", name: "Pot-PvP", cat: "traenke", icon: "textures/items/potion_bottle_splash_heal",
    armor: A("diamond", P4),
    items: [I("diamond_sword", 1, { sharpness: 5, fire_aspect: 1, unbreaking: 3 }), I("ender_pearl", 16), FOOD,
      P("minecraft:long_swiftness", "Consume", 2), P("minecraft:long_strength", "Consume", 1), P("minecraft:strong_healing", "ThrownSplash", 26)] },

  { id: "debuff", name: "Debuff", cat: "traenke", icon: "textures/items/potion_bottle_splash_poison",
    armor: A("iron", { protection: 2, unbreaking: 1 }),
    items: [I("iron_sword", 1, { sharpness: 2 }), I("golden_apple", 6), FOOD,
      P("minecraft:long_poison", "ThrownSplash", 4), P("minecraft:long_slowness", "ThrownSplash", 4), P("minecraft:long_weakness", "ThrownSplash", 3),
      P("minecraft:strong_harming", "ThrownSplash", 5), P("minecraft:strong_healing", "ThrownSplash", 6)] },

  { id: "assassine", name: "Assassine", cat: "traenke", icon: "textures/items/netherite_sword",
    armor: A("leather", { protection: 4, unbreaking: 3 }),
    items: [I("netherite_sword", 1, { sharpness: 4 }), I("ender_pearl", 8), I("golden_apple", 4), FOOD,
      P("minecraft:long_invisibility", "Consume", 2), P("minecraft:strong_swiftness", "Consume", 2), P("minecraft:strong_harming", "ThrownSplash", 3)],
    effects: [["speed", 0]] },

  { id: "tank", name: "Tank", cat: "traenke", icon: "textures/items/netherite_chestplate",
    armor: A("netherite", P4),
    offhand: I("shield"),
    items: [I("iron_sword", 1, { sharpness: 2 }), I("golden_apple", 8), I("enchanted_golden_apple", 1), FOOD,
      P("minecraft:long_regeneration", "Consume", 2)],
    effects: [["slowness", 0]] },

  { id: "hexer", name: "Hexer", cat: "traenke", icon: "textures/items/potion_bottle_lingering_poison",
    armor: A("chainmail", { projectile_protection: 4, unbreaking: 3 }),
    items: [I("stone_sword", 1, { sharpness: 3 }), I("golden_apple", 4), FOOD,
      P("minecraft:long_poison", "ThrownLingering", 3), P("minecraft:strong_harming", "ThrownLingering", 3), P("minecraft:strong_harming", "ThrownSplash", 4),
      P("minecraft:strong_regeneration", "ThrownSplash", 3), P("minecraft:strong_healing", "ThrownSplash", 6)] },

  // ---------------- Kristall, Anker, TNT, Mace
  { id: "crystal", name: "Crystal PvP", cat: "explosiv", icon: "textures/items/end_crystal",
    armor: { head: I("netherite_helmet", 1, P4), chest: I("netherite_chestplate", 1, P4),
      legs: I("netherite_leggings", 1, { blast_protection: 4, unbreaking: 3, mending: 1 }), feet: I("netherite_boots", 1, P4) },
    offhand: I("totem_of_undying"),
    items: [I("netherite_sword", 1, { sharpness: 5, knockback: 1, unbreaking: 3 }), I("end_crystal", 64), I("obsidian", 64),
      I("netherite_pickaxe", 1, { efficiency: 5, unbreaking: 3 }), I("golden_apple", 64), I("ender_pearl", 16),
      I("experience_bottle", 64), I("totem_of_undying"), I("totem_of_undying"), I("totem_of_undying"),
      I("totem_of_undying"), I("totem_of_undying"), I("totem_of_undying"), I("totem_of_undying")] },

  { id: "anker", name: "Anker PvP", cat: "explosiv", icon: "textures/items/netherite_pickaxe",
    armor: A("netherite", { blast_protection: 4, unbreaking: 3, mending: 1 }),
    offhand: I("totem_of_undying"),
    items: [I("netherite_sword", 1, { sharpness: 5, unbreaking: 3 }), I("respawn_anchor", 64), I("glowstone", 64),
      I("netherite_pickaxe", 1, { efficiency: 5 }), I("golden_apple", 32), I("ender_pearl", 16),
      I("totem_of_undying"), I("totem_of_undying"), I("totem_of_undying"), I("totem_of_undying")] },

  { id: "tnt", name: "TNT-Meister", cat: "explosiv", icon: "textures/items/flint_and_steel",
    armor: A("diamond", { blast_protection: 4, unbreaking: 3 }),
    items: [I("iron_sword", 1, { sharpness: 2 }), I("tnt", 64), I("flint_and_steel"), I("water_bucket"),
      I("cobblestone", 64), I("golden_apple", 6), FOOD] },

  { id: "mace", name: "Mace PvP", cat: "explosiv", icon: "textures/items/mace",
    armor: { head: I("netherite_helmet", 1, P4), chest: I("netherite_chestplate", 1, P4),
      legs: I("netherite_leggings", 1, P4), feet: I("netherite_boots", 1, { protection: 4, feather_falling: 4, unbreaking: 3 }) },
    offhand: I("totem_of_undying"),
    items: [I("mace", 1, { density: 5, wind_burst: 1, unbreaking: 3 }), I("netherite_sword", 1, { sharpness: 4 }),
      I("netherite_axe", 1, { sharpness: 3 }), I("wind_charge", 64), I("golden_apple", 16), I("ender_pearl", 8),
      I("totem_of_undying"), FOOD] },

  // ---------------- Spezial
  { id: "windreiter", name: "Windreiter", cat: "spezial", icon: "textures/items/wind_charge",
    armor: { head: I("diamond_helmet", 1, { protection: 2 }), chest: I("diamond_chestplate", 1, { protection: 2 }),
      legs: I("diamond_leggings", 1, { protection: 2 }), feet: I("diamond_boots", 1, { protection: 2, feather_falling: 4 }) },
    items: [I("mace", 1, { wind_burst: 3, unbreaking: 3 }), I("wind_charge", 64), I("wind_charge", 64),
      I("bow", 1, { power: 1 }), I("arrow", 16), I("golden_apple", 6), FOOD] },

  { id: "uhc", name: "UHC", cat: "spezial", icon: "textures/items/apple_golden",
    armor: { head: I("diamond_helmet", 1, { protection: 2 }), chest: I("diamond_chestplate", 1, { protection: 1 }),
      legs: I("diamond_leggings", 1, { protection: 2 }), feet: I("diamond_boots", 1, { protection: 1 }) },
    offhand: I("shield"),
    items: [I("diamond_sword", 1, { sharpness: 3 }), I("diamond_axe"), I("bow", 1, { power: 1 }), I("arrow", 24),
      I("golden_apple", 6), I("lava_bucket"), I("water_bucket"), I("web", 16), I("oak_planks", 64),
      I("diamond_pickaxe", 1, { efficiency: 3 }), FOOD] },

  { id: "skywars", name: "SkyWars", cat: "spezial", icon: "textures/items/egg",
    armor: { head: I("iron_helmet"), chest: I("diamond_chestplate"), legs: I("iron_leggings"), feet: I("iron_boots") },
    items: [I("stone_sword", 1, { sharpness: 1 }), I("cobblestone", 64), I("snowball", 16), I("egg", 16), I("bow"),
      I("arrow", 8), I("ender_pearl", 2), I("water_bucket"), I("iron_pickaxe"), FOOD] },

  { id: "bedwars", name: "BedWars", cat: "spezial", icon: "textures/items/shears",
    armor: A("leather", null, RED),
    items: [I("stone_sword"), I("red_wool", 64), I("red_wool", 64), I("shears"), I("wooden_pickaxe", 1, { efficiency: 2 }),
      I("tnt", 4), I("fire_charge", 4), I("golden_apple", 4), FOOD] },

  { id: "perlen", name: "Enderläufer", cat: "spezial", icon: "textures/items/ender_pearl",
    armor: A("diamond", { protection: 2 }),
    items: [I("diamond_sword", 1, { sharpness: 3 }), I("ender_pearl", 16), I("ender_pearl", 16), I("chorus_fruit", 32),
      I("golden_apple", 4), FOOD] },

  { id: "angler", name: "Angler", cat: "spezial", icon: "textures/items/fishing_rod_uncast",
    armor: A("iron", { protection: 2 }),
    items: [I("diamond_sword", 1, { sharpness: 2 }), I("fishing_rod", 1, { unbreaking: 3 }), I("snowball", 16),
      I("bow"), I("arrow", 16), I("golden_apple", 4), FOOD] },

  { id: "falle", name: "Fallensteller", cat: "spezial", icon: "textures/items/bucket_lava",
    armor: A("iron", { protection: 2, unbreaking: 3 }),
    items: [I("iron_sword", 1, { sharpness: 2 }), I("web", 32), I("lava_bucket"), I("lava_bucket"), I("water_bucket"),
      I("flint_and_steel"), I("crossbow"), I("arrow", 16), I("golden_apple", 4), FOOD] },
  // haltbar = so viele Haltbarkeitspunkte sind noch uebrig
  { id: "trash", name: "Trash", cat: "spezial", icon: "textures/items/rotten_flesh",
    armor: { head: I("turtle_helmet"), chest: I("copper_chestplate", 1, null, { haltbar: 32 }),
      legs: I("golden_leggings"), feet: I("iron_boots", 1, null, { haltbar: 32 }) },
    items: [I("netherite_sword", 1, { sharpness: 5, unbreaking: 3, mending: 1, fire_aspect: 2, knockback: 2, looting: 3 }, { haltbar: 1 }),
      I("golden_sword", 1, { sharpness: 1 }), I("netherite_spear", 1, { sharpness: 5 }, { haltbar: 2 }), I("trident"),
      I("fishing_rod", 1, { luck_of_the_sea: 2, lure: 2, unbreaking: 2 }), I("water_bucket"), I("golden_apple", 1),
      I("web", 2), I("oak_planks", 64), I("ice", 15), I("rotten_flesh", 64), I("rotten_flesh", 64)] },
];

export function kitById(id) {
  return KITS.find((k) => k.id === id);
}
