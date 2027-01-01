#!/usr/bin/env python3
"""Baut index.html: python3 build.py /pfad/zu/bedrock-samples [ausgabe.html]

Alle Texturen stammen unverändert aus dem angegebenen Ordner
(github.com/Mojang/bedrock-samples). Das Ergebnis enthält Mojang-Dateien und
gehört deshalb nicht in ein öffentliches Repository.
"""
import base64
import json
import os
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from jsonui import UI, load_json  # noqa: E402
from templates import Builder  # noqa: E402

U, I = "textures/ui/", "textures/items/"

GALLERY = [
    ("Pfeile & Anzeigen", "arrow arrow_large arrow_inactive arrow_active arrow_dark_right_stretch arrow_dark_left_stretch "
     "flame_empty_image flame_full_image bubbles_empty bubbles_full brewing_arrow_empty brewing_arrow_full "
     "brewing_fuel_bar_empty brewing_fuel_bar_full brewing_pipes brewing_fuel_pipes anvil-plus smithing-table-plus "
     "crossout redstone_arrow_unpowered redstone_arrow_powered chevron_left chevron_right "
     "experience_bar_empty_blue experience_bar_full_blue experience_bar_full_white lock red_slash"),
    ("Symbole", "anvil_icon smithing_icon magnifyingGlass creative_icon recipe_book_icon inventory_icon "
     "icon_recipe_construction icon_recipe_equipment icon_recipe_item icon_recipe_nature icon_armor confirm cancel "
     "speed_effect haste_effect resistance_effect jump_boost_effect strength_effect regeneration_effect "
     "dust_selectable_1 dust_selectable_2 dust_selectable_3 dust_unselectable_1 dust_unselectable_2 dust_unselectable_3 "
     "pyramid_level_1 pyramid_level_2 pyramid_level_3 pyramid_level_4 item_seperator crafter_item_border "
     "cartography_table_empty cartography_table_map cartography_table_zoom cartography_table_copy cartography_table_glass"),
    ("Knöpfe", "button_borderless_light button_borderless_lighthover button_borderless_lightpressed button_borderless_dark "
     "button_trade_red button_trade_red_pressed button_purple button_red beacon_button_default beacon_button_hover "
     "beacon_button_pressed beacon_button_locked close_button_default close_button_hover close_button_pressed "
     "close_button_default_light close_button_default_compact how_to_play_button_default_light craft_toggle_off craft_toggle_on"),
    ("Flächen", "dialog_background_opaque dialog_background_opaque_overlap_bottom recipe_back_panel cell_image "
     "cell_image_invert cell_image_normal cell_image_darkgrey cell_image_red recipe_book_item_bg recipe_book_pane_bg "
     "background_with_border purpleBorder effect_background toolbar_background Black highlight_slot slot_enabled slot_disabled "
     "Banners edit_box_indent enchanting_dark_background enchanting_active_background player_preview_border "
     "TabTopBack TabTopFront TabTopFrontLeftMost TabTopBackRightMost TabRightBackTopMost ScrollRail ScrollHandle "
     "pocket_button_pressed selected_hotbar_slot"),
]

SILHOUETTES = [
    ("empty_armor_slot_helmet", "Helm"), ("empty_armor_slot_chestplate", "Brustpanzer"),
    ("empty_armor_slot_leggings", "Beinschutz"), ("empty_armor_slot_boots", "Stiefel"),
    ("empty_armor_slot_shield", "Schild"), ("ingot_image", "Barren"), ("lapis_image", "Lapislazuli"),
    ("bottle_empty", "Trank / Flasche"), ("brewing_fuel_empty", "Brennstoff (Lohenstaub)"),
    ("templates_slot_overlay", "Schmiedevorlage"), ("armors_slot_overlay", "Rüstung"),
    ("armors_and_tools_slot_overlay", "Rüstung & Werkzeug"), ("smithing_material_slot_overlay", "Besatzmaterial"),
    ("loom_banner_empty", "Banner"), ("loom_dye_empty", "Farbstoff"), ("loom_pattern_item_empty", "Bannervorlage"),
    ("empty_horse_slot_saddle", "Sattel"), ("empty_horse_slot_armor", "Pferderüstung"),
    ("empty_llama_slot_carpet", "Teppich"), ("empty_nautilus_slot_armor", "Nautilusrüstung"),
]
FRAMES = {"templates_slot_overlay": 2, "armors_slot_overlay": 4, "armors_and_tools_slot_overlay": 12,
          "smithing_material_slot_overlay": 7}

ITEMS = """book_normal:Buch book_enchanted:Verzaubertes_Buch book_writable:Buch_und_Feder paper:Papier map_empty:Leere_Karte
potion_bottle_drinkable:Trank potion_bottle_empty:Glasflasche potion_bottle_splash:Wurftrank iron_ingot:Eisenbarren gold_ingot:Goldbarren
copper_ingot:Kupferbarren netherite_ingot:Netheritbarren diamond:Diamant emerald:Smaragd coal:Kohle stick:Stock string:Faden
redstone_dust:Redstone glowstone_dust:Glowstonestaub blaze_powder:Lohenstaub blaze_rod:Lohenrute nether_wart:Netherwarze
netherite_upgrade_smithing_template:Netherit-Vorlage sentry_armor_trim_smithing_template:Besatzvorlage
iron_helmet:Eisenhelm iron_chestplate:Eisenbrustpanzer iron_leggings:Eisenbeinschutz iron_boots:Eisenstiefel
diamond_sword:Diamantschwert diamond_pickaxe:Diamantspitzhacke iron_axe:Eisenaxt iron_shovel:Eisenschaufel
bow_standby:Bogen arrow:Pfeil saddle:Sattel bucket_empty:Eimer bucket_water:Wassereimer bucket_lava:Lavaeimer
apple:Apfel apple_golden:Goldener_Apfel bread:Brot wheat:Weizen carrot:Karotte potato:Kartoffel
beef_cooked:Steak porkchop_raw:Schweinefleisch fish_raw:Kabeljau egg:Ei bone:Knochen feather:Feder
ender_pearl:Enderperle ender_eye:Enderauge ghast_tear:Ghastträne slimeball:Schleimball nether_star:Netherstern
dye_powder_red:Roter_Farbstoff dye_powder_blue:Blauer_Farbstoff dye_powder_white:Weißer_Farbstoff
creeper_banner_pattern:Bannervorlage compass_item:Kompass clock_item:Uhr name_tag:Namensschild elytra:Elytren
experience_bottle:Erfahrungsfläschchen totem:Totem shears:Schere flint_and_steel:Feuerzeug
mace:Streitkolben breeze_rod:Böenrute amethyst_shard:Amethystscherbe echo_shard:Echoscherbe
flow_pottery_sherd:Fluss-Keramikscherbe guster_pottery_sherd:Windstoßer-Keramikscherbe"""

# ohne Ninslice-Datei: sinnvolle Standardgröße beim Einfügen
SIZES = {"dialog_background_opaque": (96, 64), "dialog_background_opaque_overlap_bottom": (96, 40),
         "recipe_back_panel": (12, 64), "cell_image": (36, 36), "cell_image_invert": (36, 36),
         "cell_image_normal": (36, 36), "cell_image_darkgrey": (36, 36), "cell_image_red": (28, 28),
         "recipe_book_item_bg": (18, 18), "recipe_book_pane_bg": (60, 40), "background_with_border": (60, 40),
         "purpleBorder": (60, 30), "effect_background": (120, 40), "toolbar_background": (48, 24), "Black": (32, 32),
         "highlight_slot": (16, 16), "Banners": (22, 42), "edit_box_indent": (80, 18),
         "button_borderless_light": (48, 18), "button_borderless_lighthover": (48, 18),
         "button_borderless_lightpressed": (48, 18), "button_borderless_dark": (48, 18),
         "button_trade_red": (48, 18), "button_trade_red_pressed": (48, 18), "button_purple": (28, 18),
         "button_red": (48, 18), "enchanting_dark_background": (108, 19), "enchanting_active_background": (108, 19),
         "TabTopBack": (25, 27), "TabTopFront": (25, 27), "TabTopFrontLeftMost": (25, 27),
         "TabTopBackRightMost": (25, 27), "TabRightBackTopMost": (26, 43), "ScrollRail": (4, 60),
         "ScrollHandle": (4, 24), "pocket_button_pressed": (54, 54), "player_preview_border": (54, 72),
         "beacon_button_default": (22, 22), "beacon_button_hover": (22, 22), "beacon_button_pressed": (22, 22),
         "beacon_button_locked": (22, 22), "experience_bar_empty_blue": (100, 5), "experience_bar_full_blue": (100, 5),
         "experience_bar_full_white": (100, 5), "cartography_table_empty": (66, 66), "cartography_table_map": (66, 66),
         "cartography_table_zoom": (66, 66), "cartography_table_copy": (66, 66), "cartography_table_glass": (66, 66)}


def read_lang(path):
    out = {}
    for line in open(path, encoding="utf-8-sig"):
        if "=" in line and not line.startswith("#"):
            key, value = line.rstrip("\n").split("=", 1)
            out[key] = value.split("\t")[0].rstrip()
    out["#crafting_label_text"] = "Handwerk"
    return out


def texture(pack, key, used):
    """Eine Textur samt Ninslice-Angaben laden (Datei unverändert, nur Base64)."""
    path = os.path.join(pack, key + ".png")
    if not os.path.isfile(path):
        return None
    raw = open(path, "rb").read()
    w, h = struct.unpack(">II", raw[16:24])
    used[key] = path
    short = key.rsplit("/", 1)[-1]
    entry = {"u": "data:image/png;base64," + base64.b64encode(raw).decode()}
    size = [w, h]
    meta_path = os.path.join(pack, key + ".json")
    if os.path.isfile(meta_path):
        meta = load_json(meta_path)
        nine = meta.get("nineslice_size")
        if nine is not None:
            entry["nine"] = nine if isinstance(nine, list) else [nine] * 4
            entry["base"] = meta.get("base_size", [w, h])
            size = entry["base"]
    if short in FRAMES:
        entry["frames"] = FRAMES[short]
        size = [w // FRAMES[short], h]
    if key.startswith(I):
        size = [16, 16]
        if h > w:  # animiertes Item: erstes Bild
            entry["frames"] = 1
    entry["size"] = list(SIZES.get(short, size))
    return entry


def build(samples, out_path):
    pack = os.path.join(samples, "resource_pack")
    ui = UI(os.path.join(pack, "ui"))
    lang = read_lang(os.path.join(pack, "texts", "de_DE.lang"))
    templates = Builder(ui, lang).build()

    used, tex, missing = {}, {}, []

    def need(key):
        if key in tex:
            return True
        entry = texture(pack, key, used)
        if entry is None:
            missing.append(key)
            return False
        tex[key] = entry
        return True

    for t in templates:
        for e in t["els"]:
            for k in ("tex", "sil", "icon", "item", "ghost"):
                if e.get(k):
                    need(e[k])
    gallery = [[title, [U + n for n in names.split() if need(U + n)]] for title, names in GALLERY]
    silhouettes = [[U + n, label] for n, label in SILHOUETTES if need(U + n)]
    items = []
    for pair in ITEMS.split():
        name, label = pair.split(":")
        if need(I + name):
            items.append([I + name, label.replace("_", " ")])
    for key in ("textures/entity/steve", "textures/blocks/crafting_table_top",
                "textures/blocks/crafting_table_front", "textures/blocks/crafting_table_side"):
        need(key)
    # Knopfvarianten, die der Editor selbst anlegt
    for n in ("button_borderless_dark", "beacon_button_default", "confirm", "edit_box_indent", "slot_disabled"):
        need(U + n)

    broken = sorted({e[k] for t in templates for e in t["els"] for k in ("tex", "sil", "icon") if e.get(k) and e[k] not in tex})
    if broken:
        raise SystemExit("Vorlagen verweisen auf fehlende Texturen: %s" % broken)

    version = json.load(open(os.path.join(samples, "version.json")))["latest"]["version"]
    data = {"version": version, "tex": tex, "templates": templates, "gallery": gallery,
            "silhouettes": silhouettes, "items": items}

    src = os.path.join(HERE, "src")
    read = lambda n: open(os.path.join(src, n), encoding="utf-8").read()
    script = "\n".join(read(n) for n in ("font.js", "render.js", "lib.js", "app.js", "features.js", "chat.js"))
    payload = "const DATA = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/") + ";"
    html = read("template.html").replace("/*STYLE*/", read("style.css")).replace("/*DATA*/", payload).replace("/*SCRIPT*/", script)
    with open(out_path, "w", encoding="utf-8") as f:
        f.write(html)
    print("%s: %d KB, %d Vorlagen, %d Texturen, Version %s" % (out_path, len(html.encode()) // 1024, len(templates), len(tex), version))
    if missing:
        print("nicht vorhanden (ausgelassen):", ", ".join(sorted(set(missing))))


if __name__ == "__main__":
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    build(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, "..", "index.html"))
