"""Gegenstands-Katalog fuer den Kit-Editor (mit geprueften Vanilla-Symbolen) -> src/BP/scripts/catalog.js"""
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEX = os.path.expanduser("~/.cache/packlab/vanilla/resource_pack/textures")


def icon(path):
    for ext in (".png", ".tga"):
        if os.path.exists(os.path.join(TEX, path + ext)):
            return "textures/" + path
    raise SystemExit("Symbol fehlt: " + path)


MATS = [("wooden", "wood", "Holz"), ("stone", "stone", "Stein"), ("copper", "copper", "Kupfer"), ("iron", "iron", "Eisen"),
        ("golden", "gold", "Gold"), ("diamond", "diamond", "Diamant"), ("netherite", "netherite", "Netherit")]
ARMOR = [("leather", "leather", "Leder"), ("chainmail", "chainmail", "Ketten"), ("copper", "copper", "Kupfer"),
         ("iron", "iron", "Eisen"), ("golden", "gold", "Gold"), ("diamond", "diamond", "Diamant"),
         ("netherite", "netherite", "Netherit")]
PARTS = [("helmet", "head", "Helm"), ("chestplate", "chest", "Brustplatte"), ("leggings", "legs", "Hose"),
         ("boots", "feet", "Stiefel")]

CATS = [
    ("waffen", "Waffen", "items/diamond_sword"),
    ("fern", "Fernkampf", "items/bow_standby"),
    ("ruestung", "Rüstung", "items/diamond_chestplate"),
    ("essen", "Essen", "items/apple_golden"),
    ("traenke", "Tränke", "items/potion_bottle_splash_heal"),
    ("bloecke", "Blöcke", "blocks/obsidian"),
    ("extras", "Extras", "items/ender_pearl"),
]

items = []


def add(cat, ident, name, tex, slot=None):
    e = {"k": ident, "n": name, "i": icon(tex), "c": cat}
    if slot:
        e["s"] = slot
    items.append(e)


for mat, t, de in MATS:
    add("waffen", f"{mat}_sword", f"{de}-Schwert", f"items/{t}_sword")
for mat, t, de in MATS:
    add("waffen", f"{mat}_axe", f"{de}-Axt", f"items/{t}_axe")
for mat, t, de in MATS:
    add("waffen", f"{mat}_spear", f"{de}-Speer", f"items/spear/{t}_spear")
add("waffen", "mace", "Streitkolben", "items/mace")

add("fern", "bow", "Bogen", "items/bow_standby")
add("fern", "crossbow", "Armbrust", "items/crossbow_standby")
add("fern", "trident", "Dreizack", "items/trident")
add("fern", "arrow", "Pfeil", "items/arrow")
add("fern", "snowball", "Schneeball", "items/snowball")
add("fern", "egg", "Ei", "items/egg")
add("fern", "wind_charge", "Windkugel", "items/wind_charge")
add("fern", "fishing_rod", "Angel", "items/fishing_rod_uncast")
add("fern", "fire_charge", "Feuerkugel", "items/fireball")
add("fern", "firework_rocket", "Feuerwerk", "items/fireworks")

for part, slot, de_part in PARTS:
    for mat, t, de in ARMOR:
        add("ruestung", f"{mat}_{part}", f"{de}-{de_part}", f"items/{t}_{part}", slot)
add("ruestung", "turtle_helmet", "Schildkrötenpanzer", "items/turtle_helmet", "head")
add("ruestung", "elytra", "Elytren", "items/elytra", "chest")
add("ruestung", "shield", "Schild", "items/empty_armor_slot_shield", "offhand")

add("essen", "golden_apple", "Goldapfel", "items/apple_golden")
add("essen", "enchanted_golden_apple", "Verzauberter Goldapfel", "items/apple_golden")
add("essen", "cooked_beef", "Steak", "items/beef_cooked")
add("essen", "golden_carrot", "Goldkarotte", "items/carrot_golden")
add("essen", "bread", "Brot", "items/bread")
add("essen", "chorus_fruit", "Chorusfrucht", "items/chorus_fruit")


def potion(effect, delivery, name, tex):
    items.append({"k": f"potion:{effect}:{delivery}", "n": name, "i": icon(tex), "c": "traenke"})


for eff, nm, tex in [("strong_healing", "Heilung II", "heal"), ("strong_harming", "Schaden II", "harm"),
                     ("strong_regeneration", "Regeneration II", "regeneration"), ("long_poison", "Gift", "poison"),
                     ("long_slowness", "Langsamkeit", "moveSlowdown"), ("long_weakness", "Schwäche", "weakness")]:
    potion(eff, "ThrownSplash", nm + " (Wurf)", f"items/potion_bottle_splash_{tex}")
for eff, nm, tex in [("strong_harming", "Schaden II", "harm"), ("long_poison", "Gift", "poison")]:
    items.append({"k": f"potion:{eff}:ThrownLingering", "n": nm + " (Verweil)",
                  "i": icon("items/potion_bottle_lingering_" + ("harm" if tex == "harm" else tex)), "c": "traenke"})
for eff, nm, tex in [("long_strength", "Stärke", "items/potion_bottle_damageBoost"),
                     ("strong_swiftness", "Schnelligkeit II", "items/potion_bottle_moveSpeed"),
                     ("long_swiftness", "Schnelligkeit", "items/potion_bottle_moveSpeed"),
                     ("long_fire_resistance", "Feuerschutz", "items/potion_bottle_fireResistance"),
                     ("long_regeneration", "Regeneration", "items/potion_bottle_splash_regeneration"),
                     ("long_invisibility", "Unsichtbarkeit", "items/potion_bottle_splash_invisibility")]:
    potion(eff, "Consume", nm + " (Trinken)", tex)

for ident, name, tex in [("cobblestone", "Bruchstein", "cobblestone"), ("oak_planks", "Eichenbretter", "planks_oak"),
                         ("bamboo_planks", "Bambusbretter", "bamboo_planks"),
                         ("end_stone", "Endstein", "end_stone"), ("obsidian", "Obsidian", "obsidian"),
                         ("crying_obsidian", "Weinender Obsidian", "crying_obsidian"),
                         ("red_wool", "Rote Wolle", "wool_colored_red"), ("blue_wool", "Blaue Wolle", "wool_colored_blue"),
                         ("white_wool", "Weiße Wolle", "wool_colored_white"), ("web", "Spinnennetz", "web"),
                         ("ladder", "Leiter", "ladder"), ("slime", "Schleimblock", "slime"), ("tnt", "TNT", "tnt_side"),
                         ("respawn_anchor", "Seelenanker", "respawn_anchor_side4"), ("glowstone", "Glowstone", "glowstone")]:
    add("bloecke", ident, name, "blocks/" + tex)

add("extras", "totem_of_undying", "Totem", "items/totem")
add("extras", "ender_pearl", "Enderperle", "items/ender_pearl")
add("extras", "end_crystal", "Enderkristall", "items/end_crystal")
add("extras", "water_bucket", "Wassereimer", "items/bucket_water")
add("extras", "lava_bucket", "Lavaeimer", "items/bucket_lava")
add("extras", "powder_snow_bucket", "Pulverschnee", "items/bucket_powder_snow")
add("extras", "flint_and_steel", "Feuerzeug", "items/flint_and_steel")
add("extras", "experience_bottle", "Erfahrungsfläschchen", "items/experience_bottle")
add("extras", "shears", "Schere", "items/shears")
add("bloecke", "ice", "Eis", "blocks/ice")
add("extras", "rotten_flesh", "Verrottetes Fleisch", "items/rotten_flesh")
for mat, t, de in MATS:
    if mat in ("wooden", "iron", "diamond", "netherite"):
        add("extras", f"{mat}_pickaxe", f"{de}-Spitzhacke", f"items/{t}_pickaxe")

# jeder Gegenstand aus den 30 Standard-Kits muss im Katalog stehen
src = open(os.path.join(ROOT, "src/BP/scripts/kits.js"), encoding="utf-8").read()
have = {e["k"] for e in items}
missing = {m for m in re.findall(r'I\("([a-z_]+)"', src) if "_" != m[0]} - have
missing |= {f"potion:{a}:{b or 'ThrownSplash'}" for a, b in
            re.findall(r'P\("minecraft:([a-z_]+)"(?:, "([A-Za-z]+)")?', src)} - have
if missing:
    raise SystemExit("Im Katalog fehlt: " + ", ".join(sorted(missing)))

out = ["// Automatisch erzeugt von gen/gen_catalog.py"]
out.append("export const CATEGORIES = " + json.dumps([{"id": a, "name": b, "icon": icon(c)} for a, b, c in CATS],
                                                     ensure_ascii=False) + ";")
out.append("export const ITEMS = [")
out += ["  " + json.dumps(e, ensure_ascii=False) + "," for e in items]
out.append("];")
with open(os.path.join(ROOT, "src/BP/scripts/catalog.js"), "w", encoding="utf-8") as f:
    f.write("\n".join(out) + "\n")
print(len(items), "Gegenstaende")
