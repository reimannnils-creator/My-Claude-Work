"""Manifeste, Item-/Entity-Definitionen, Texturen (aus Vanilla-Formen), Icon und Sprachdateien."""
import json, os, uuid
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BP, RP = ROOT + "/src/BP", ROOT + "/src/RP"
VAN = os.path.expanduser("~/.cache/packlab/vanilla/resource_pack/textures/items/")


def write(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        if isinstance(data, str):
            f.write(data)
        else:
            json.dump(data, f, ensure_ascii=False, indent=2)


def van(name):
    return Image.open(VAN + name + ".png").convert("RGBA").crop((0, 0, 16, 16))


def recolor(im, ramp, keep=lambda r, g, b: False):
    """Helligkeit auf eine neue Farbrampe abbilden (Licht und Schatten bleiben)."""
    out = im.copy()
    px = out.load()
    lum = [0.3 * r + 0.59 * g + 0.11 * b for r, g, b, a in im.getdata() if a and not keep(r, g, b)]
    lo, hi = min(lum), max(lum)
    for y in range(16):
        for x in range(16):
            r, g, b, a = px[x, y]
            if not a or keep(r, g, b):
                continue
            t = (0.3 * r + 0.59 * g + 0.11 * b - lo) / max(1, hi - lo)
            i = min(len(ramp) - 1, int(t * len(ramp)))
            px[x, y] = ramp[i] + (255,)
    return out


def rows(im, art, colors, ox=0, oy=0):
    px = im.load()
    for y, line in enumerate(art):
        for x, c in enumerate(line):
            if c in colors and 0 <= ox + x < 16 and 0 <= oy + y < 16:
                px[ox + x, oy + y] = colors[c] + (255,)


PLUS = [".ooo.", "ooyoo", "oyyyo", "ooyoo", ".ooo."]
PLUS_C = {"o": (58, 34, 4), "y": (255, 214, 64)}
RED = [(48, 8, 14), (92, 16, 24), (140, 28, 34), (186, 44, 44), (224, 78, 62), (246, 130, 100)]
PURPLE = [(36, 14, 58), (66, 28, 104), (104, 48, 156), (146, 80, 204), (184, 122, 236), (222, 180, 255)]
STEEL = [(40, 44, 54), (70, 78, 92), (110, 122, 138), (156, 170, 184), (206, 218, 228), (244, 250, 255)]
GOLD = [(74, 42, 4), (128, 80, 8), (186, 126, 14), (232, 176, 30), (250, 214, 74), (255, 242, 160)]


def is_handle(r, g, b):
    return r > b + 18 and g > b and r < 180  # Holzgriff behalten


def t_menu():
    a = recolor(van("diamond_sword"), STEEL, is_handle)
    b = recolor(van("diamond_sword"), RED, is_handle).transpose(Image.FLIP_LEFT_RIGHT)
    a.alpha_composite(b)
    return a


def t_armor():
    im = recolor(van("diamond_chestplate"), PURPLE)
    rows(im, PLUS, PLUS_C, 11, 10)
    return im


def t_weapon():
    im = recolor(van("diamond_axe"), RED, is_handle)
    rows(im, PLUS, PLUS_C, 11, 10)
    return im


def t_book():
    im = recolor(van("book_normal"), RED, lambda r, g, b: r > 190 and g > 180 and b > 150)
    rows(im, ["y...y", ".y.y.", "..y..", ".o.o.", "o...o"], {"y": GOLD[4], "o": GOLD[2]}, 5, 4)
    return im


ITEMS = {
    "menu": ("PvP-Menü", "PvP Menu", t_menu),
    "armor_forge": ("Rüstungs-Schmiede", "Armor Forge", t_armor),
    "weapon_forge": ("Waffen-Schmiede", "Weapon Forge", t_weapon),
    "kit_book": ("Kit-Buch", "Kit Book", t_book),
}

FONT = {"P": ["###", "#.#", "###", "#..", "#.."], "V": ["#.#", "#.#", "#.#", ".#.", ".#."],
        "K": ["#.#", "##.", "#..", "##.", "#.#"], "I": ["###", ".#.", ".#.", ".#.", "###"],
        "T": ["###", ".#.", ".#.", ".#.", ".#."]}


def icon():
    base = Image.new("RGBA", (64, 64), (34, 12, 20, 255))
    px = base.load()
    for y in range(64):
        for x in range(64):
            d = max(abs(x - 31.5), abs(y - 31.5))
            if d > 29:
                px[x, y] = (232, 176, 30, 255)
            elif d > 27:
                px[x, y] = (128, 80, 8, 255)
            elif (x - 32) ** 2 + (y - 27) ** 2 < 22 ** 2:
                px[x, y] = (92, 16, 24, 255)
    swords = t_menu().resize((48, 48), Image.NEAREST)
    base.alpha_composite(swords, (8, 3))
    text, x = "PVPKIT", 9
    for ch in text:
        for ry, line in enumerate(FONT[ch]):
            for rx, c in enumerate(line):
                if c == "#":
                    for dx, dy, col in ((1, 1, (60, 30, 0, 255)), (0, 0, (255, 232, 120, 255))):
                        px[x + rx + dx, 52 + ry + dy] = col
        x += 8 if ch != "P" or x > 20 else 8
        if ch == "P" and x == 25:
            x += 0
    return base.resize((256, 256), Image.NEAREST)


def build():
    ids = {k: str(uuid.uuid4()) for k in ("bph", "bpd", "bps", "rph", "rpm")}
    ver = [0, 1, 0]
    head = lambda u: {"name": "PvPKit 0.1.0 preview", "uuid": u, "version": ver, "min_engine_version": [1, 26, 50],
                      "description": "30 PvP-Kits, 10 grosse Arenen, eigener Kit-Editor mit eigener Oberflaeche"}
    write(BP + "/manifest.json", {"format_version": 2, "header": head(ids["bph"]), "modules": [
        {"type": "data", "uuid": ids["bpd"], "version": ver},
        {"type": "script", "language": "javascript", "entry": "scripts/main.js", "uuid": ids["bps"], "version": ver}],
        "dependencies": [{"uuid": ids["rph"], "version": ver},
                         {"module_name": "@minecraft/server", "version": "2.10.0"},
                         {"module_name": "@minecraft/server-ui", "version": "2.2.0"}]})
    write(RP + "/manifest.json", {"format_version": 2, "header": head(ids["rph"]), "modules": [
        {"type": "resources", "uuid": ids["rpm"], "version": ver}],
        "dependencies": [{"uuid": ids["bph"], "version": ver}]})

    tex = {}
    for key, (de, en, fn) in ITEMS.items():
        comps = {"minecraft:icon": "pvpkit_" + key, "minecraft:max_stack_size": 1}
        if key != "menu":
            comps["minecraft:hand_equipped"] = True
        write(f"{BP}/items/{key}.json", {"format_version": "1.21.90", "minecraft:item": {
            "description": {"identifier": "pvpkit:" + key, "menu_category": {"category": "equipment"}},
            "components": comps}})
        os.makedirs(RP + "/textures/items", exist_ok=True)
        fn().save(f"{RP}/textures/items/pvpkit_{key}.png")
        tex["pvpkit_" + key] = {"textures": "textures/items/pvpkit_" + key}
    write(RP + "/textures/item_texture.json", {"resource_pack_name": "pvpkit", "texture_name": "atlas.items", "texture_data": tex})

    # Survival: das PvP-Menue laesst sich aus Stock + Erde herstellen
    write(BP + "/recipes/menu.json", {"format_version": "1.21.0", "minecraft:recipe_shapeless": {
        "description": {"identifier": "pvpkit:menu"}, "tags": ["crafting_table"],
        "ingredients": [{"item": "minecraft:stick"}, {"item": "minecraft:dirt"}],
        "unlock": [{"item": "minecraft:stick"}],
        "result": {"item": "pvpkit:menu", "count": 1}}})
    write(BP + "/entities/locker.json", {"format_version": "1.21.90", "minecraft:entity": {
        "description": {"identifier": "pvpkit:locker", "is_spawnable": False, "is_summonable": True},
        "components": {
            "minecraft:type_family": {"family": ["pvpkit_locker", "inanimate"]},
            "minecraft:inventory": {"container_type": "inventory", "inventory_size": 54, "private": True},
            "minecraft:persistent": {},
            "minecraft:health": {"value": 1, "max": 1},
            "minecraft:collision_box": {"width": 0.1, "height": 0.1},
            "minecraft:physics": {"has_gravity": False, "has_collision": False},
            "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": False},
            "minecraft:damage_sensor": {"triggers": [{"deals_damage": "no"}]}}}})
    # Lager-Entity ist unsichtbar
    write(RP + "/entity/locker.entity.json", {"format_version": "1.10.0", "minecraft:client_entity": {"description": {
        "identifier": "pvpkit:locker", "materials": {"default": "entity_alphatest"},
        "textures": {"default": "textures/entity/pvpkit_locker"},
        "geometry": {"default": "geometry.pvpkit_locker"},
        "render_controllers": ["controller.render.pvpkit_locker"]}}})
    write(RP + "/models/entity/locker.geo.json", {"format_version": "1.12.0", "minecraft:geometry": [{
        "description": {"identifier": "geometry.pvpkit_locker", "texture_width": 16, "texture_height": 16},
        "bones": [{"name": "root", "pivot": [0, 0, 0]}]}]})
    write(RP + "/render_controllers/locker.render_controllers.json", {"format_version": "1.10.0", "render_controllers": {
        "controller.render.pvpkit_locker": {"geometry": "Geometry.default", "materials": [{"*": "Material.default"}],
                                            "textures": ["Texture.default"]}}})
    os.makedirs(RP + "/textures/entity", exist_ok=True)
    Image.new("RGBA", (16, 16), (0, 0, 0, 0)).save(RP + "/textures/entity/pvpkit_locker.png")

    for lang, idx in (("de_DE", 0), ("en_US", 1)):
        lines = [f"item.pvpkit:{k}={v[idx]}" for k, v in ITEMS.items()]
        lines.append("entity.pvpkit:locker.name=" + ("Kit-Lager" if idx == 0 else "Kit Storage"))
        for root in (RP, BP):
            write(f"{root}/texts/{lang}.lang", "\n".join(lines) + "\n")
    for root in (RP, BP):
        write(root + "/texts/languages.json", ["en_US", "de_DE"])
        icon().save(root + "/pack_icon.png")
    icon().save(ROOT + "/gen/icon.png")


build()
