"""Part 3 (from the comments): the Santa villager and the Santa hat.

The comment: "a Santa villager that gives coal if you're bad and gives diamond if you're good and Santa hats".
Rule: bad = since your last present you hurt a villager, a wandering trader, a cat, a wolf or Santa himself.
One present per player and Minecraft day.
Shapes and colours are defined here and used by both editions (javagen.py imports this module).
"""
import json
import pathlib
import uuid

from PIL import Image

NS = "xx"
FRIENDS = ["minecraft:villager", "minecraft:villager_v2", "minecraft:wandering_trader", "minecraft:cat", "minecraft:wolf", f"{NS}:santa_villager"]

RED, RED_DARK, FUR, FUR_SHADE = (176, 32, 38), (142, 22, 30), (244, 244, 240), (208, 212, 220)
BOOT, BELT, GOLD = (38, 26, 24), (30, 22, 22), (246, 196, 52)

# (name, colour, origin, size, inflate) in model pixels, front = -z, for a head whose top is at y = 32 (player)
HAT = [("brim", "fur", (-4, 30, -4), (8, 2, 8), 0.6),
       ("cone1", "red", (-3, 32, -3), (6, 3, 6), 0),
       ("cone2", "red", (-2, 35, -1), (4, 2, 4), 0),
       ("cone3", "red", (-1, 36, 1), (2, 2, 3), 0),
       ("pompom", "fur", (-1.5, 35, 3.5), (3, 3, 3), 0)]
HAT_UV = {"brim": (0, 0), "cone1": (32, 0), "cone2": (0, 10), "cone3": (16, 10), "pompom": (28, 10)}
VILLAGER_DY = 2                      # the villager head ends at y = 34
BEARD = [("beard", "fur", (-4, 21, -4.9), (8, 5, 1), 0),
         ("mustache", "fur", (-3, 23.5, -5.2), (6, 1, 1), 0),
         ("chin", "fur", (-2.5, 19, -4.7), (5, 2, 1), 0)]
BEARD_UV = {"beard": (0, 16), "mustache": (18, 16), "chin": (32, 16)}
EXTRA_U = 64                         # hat and beard sit right of the vanilla villager layout

LANG = {
    "en": {"santa_hat": "Santa Hat", "santa": "Santa Villager", "egg": "Santa Villager Spawn Egg", "interact": "Get a present",
           "good": "§aYou were good: a diamond for you!", "naughty": "§cSomeone was naughty: coal for you!", "wait": "Santa: come back tomorrow!"},
    "de": {"santa_hat": "Weihnachtsmann-Mütze", "santa": "Weihnachtsmann-Dorfbewohner", "egg": "Weihnachtsmann-Spawn-Ei", "interact": "Geschenk abholen",
           "good": "§aDu warst brav: ein Diamant für dich!", "naughty": "§cDa war jemand unartig: Kohle für dich!", "wait": "Weihnachtsmann: Komm morgen wieder!"},
}


def put(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    if isinstance(data, str):
        path.write_text(data, encoding="utf-8")
    else:
        path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def lang(code):
    t = LANG[code]
    return (f"item.{NS}:santa_hat={t['santa_hat']}\nentity.{NS}:santa_villager.name={t['santa']}\n"
            f"item.spawn_egg.entity.{NS}:santa_villager.name={t['egg']}\naction.interact.{NS}_santa={t['interact']}\n"
            f"{NS}.santa.good={t['good']}\n{NS}.santa.naughty={t['naughty']}\n{NS}.santa.wait={t['wait']}\n")


# ---------------------------------------------------------------- painting

def shade(colour, x, y):
    if colour == "fur":
        return FUR_SHADE if (x * 5 + y * 3) % 7 == 0 else FUR
    return RED_DARK if (x * 3 + y * 7) % 11 < 2 else RED


def faces(u, v, w, h, d):
    """Box-UV layout: face -> (x, y, width, height)."""
    return {"top": (u + d, v, w, d), "bottom": (u + d + w, v, w, d), "east": (u, v + d, d, h),
            "north": (u + d, v + d, w, h), "west": (u + d + w, v + d, d, h), "south": (u + d + w + d, v + d, w, h)}


def fill(img, rect, colour):
    x0, y0, w, h = rect
    for x in range(x0, x0 + w):
        for y in range(y0, y0 + h):
            c = shade(colour, x, y) if isinstance(colour, str) else colour
            img.putpixel((x, y), (*c, 255))


def paint_box(img, uv, size, colour):
    for rect in faces(*uv, *size).values():
        fill(img, rect, colour)


def santa_texture(van, robe_h):
    """Vanilla villager skin with a red coat, fur trim, black belt and boots, plus hat and beard. 128x64.
    robe_h: the robe is 18 px tall in Bedrock and 20 px in Java."""
    base = Image.open(van / "entity_villager2_villager.png").convert("RGBA")
    skin = base.getpixel((12, 10))[:3]
    img = Image.new("RGBA", (128, 64), (0, 0, 0, 0))
    img.paste(base, (0, 0))
    for box in ((32, 0, 64, 18), (30, 47, 64, 64), (30, 38, 40, 47)):                  # no hat overlay, no hat rim
        img.paste((0, 0, 0, 0), box)

    paint_box(img, (16, 20), (8, 12, 6), "red")
    paint_box(img, (0, 38), (8, robe_h, 6), "red")
    robe = faces(0, 38, 8, robe_h, 6)
    for side in ("east", "north", "west", "south"):
        x, y, w, _ = robe[side]
        fill(img, (x, y + robe_h - 3, w, 3), "fur")                                     # hem
        fill(img, (x, y + 7, w, 2), BELT)
    x, y, _, _ = robe["north"]
    fill(img, (x + 3, y, 2, 7), "fur")                                                  # button stripe
    fill(img, (x + 3, y + 9, 2, robe_h - 12), "fur")
    fill(img, (x + 3, y + 7, 2, 2), GOLD)                                               # buckle

    paint_box(img, (0, 22), (4, 12, 4), "red")                                          # legs
    legs = faces(0, 22, 4, 12, 4)
    for side in ("east", "north", "west", "south"):
        x, y, w, _ = legs[side]
        fill(img, (x, y + 8, w, 4), BOOT)
    fill(img, legs["bottom"], BOOT)

    paint_box(img, (44, 22), (4, 8, 4), "red")                                          # sleeves
    sleeve = faces(44, 22, 4, 8, 4)
    for side in ("east", "north", "west", "south"):
        x, y, w, _ = sleeve[side]
        fill(img, (x, y + 6, w, 2), "fur")
    paint_box(img, (40, 38), (8, 4, 4), "red")                                          # crossed hands
    for side in ("north", "top", "bottom"):
        x, y, w, h = faces(40, 38, 8, 4, 4)[side]
        fill(img, (x, y, 2, h), "fur")
        fill(img, (x + 6, y, 2, h), "fur")
        fill(img, (x + 2, y, 4, h), skin)

    head = faces(0, 0, 8, 10, 8)
    x, y, w, _ = head["north"]                                                          # white brows and beard
    fill(img, (x + 1, y + 5, w - 2, 1), "fur")
    fill(img, (x, y + 8, w, 2), "fur")
    for side, top in (("east", 6), ("west", 6), ("south", 3)):
        x, y, w, h = head[side]
        fill(img, (x, y + top, w, h - top), "fur")

    for name, colour, _, size, _ in HAT:
        paint_box(img, (EXTRA_U + HAT_UV[name][0], HAT_UV[name][1]), size, colour)
    for name, colour, _, size, _ in BEARD:
        paint_box(img, (EXTRA_U + BEARD_UV[name][0], BEARD_UV[name][1]), size, colour)
    return img


def hat_texture():
    img = Image.new("RGBA", (64, 32), (0, 0, 0, 0))
    for name, colour, _, size, _ in HAT:
        paint_box(img, HAT_UV[name], size, colour)
    return img


ICON = ["................",
        ".........oooo...",
        "........owwwwo..",
        ".......orrwwwo..",
        "......orrrrwwo..",
        ".....odrrrroo...",
        ".....odrrrro....",
        "....odrrrrro....",
        "....odrrrrrro...",
        "...odrrrrrrro...",
        "...odrrrrrrrro..",
        "..odrrrrrrrrro..",
        ".owwwwwwwwwwwwo.",
        ".owswwwswwwswwo.",
        "..oooooooooooo..",
        "................"]


def hat_icon():
    colours = {"o": (58, 16, 20), "r": RED, "d": RED_DARK, "w": FUR, "s": FUR_SHADE}
    img = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    for y, row in enumerate(ICON):
        for x, ch in enumerate(row):
            if ch != ".":
                img.putpixel((x, y), (*colours[ch], 255))
    return img


def egg_icon(van):
    """The vanilla villager egg in Santa colours: red shell, fur band, white spots."""
    egg = Image.open(van / "items_egg_villager.png").convert("RGBA")
    out = Image.new("RGBA", egg.size, (0, 0, 0, 0))
    for x in range(egg.width):
        for y in range(egg.height):
            r, g, b, a = egg.getpixel((x, y))
            if not a:
                continue
            k = max(.35, min(1.15, (r * .3 + g * .59 + b * .11) / 120))
            c = tuple(min(255, int(v * k)) for v in RED)
            if y in (8, 9):
                c = tuple(int(v * min(1, max(.86, k + .3))) for v in FUR)
            elif (x, y) in ((6, 4), (10, 6), (5, 11), (9, 12)):
                c = FUR
            out.putpixel((x, y), (*c, a))
    return out


# ---------------------------------------------------------------- Bedrock

def cube(origin, size, uv, inflate=0, mirror=False):
    c = {"origin": list(origin), "size": list(size), "uv": list(uv)}
    if inflate:
        c["inflate"] = inflate
    if mirror:
        c["mirror"] = True
    return c


def hat_cubes(u=0, dy=0):
    return [cube((x, y + dy, z), size, (u + HAT_UV[name][0], HAT_UV[name][1]), inflate) for name, _, (x, y, z), size, inflate in HAT]


def geo(ident, width, bones, height):
    return {"format_version": "1.12.0", "minecraft:geometry": [{"description": {
        "identifier": f"geometry.{ident}", "texture_width": width[0], "texture_height": width[1],
        "visible_bounds_width": 2, "visible_bounds_height": height, "visible_bounds_offset": [0, height / 2, 0]}, "bones": bones}]}


def santa_geo():
    beard = [cube(o, s, (EXTRA_U + BEARD_UV[n][0], BEARD_UV[n][1]), i) for n, _, o, s, i in BEARD]
    return geo(f"{NS}_santa_villager", (128, 64), [
        {"name": "body", "pivot": [0, 0, 0], "cubes": [cube((-4, 12, -3), (8, 12, 6), (16, 20)), cube((-4, 6, -3), (8, 18, 6), (0, 38), 0.5)]},
        {"name": "head", "parent": "body", "pivot": [0, 24, 0],
         "cubes": [cube((-4, 24, -4), (8, 10, 8), (0, 0))] + hat_cubes(EXTRA_U, VILLAGER_DY) + beard},
        {"name": "nose", "parent": "head", "pivot": [0, 26, 0], "cubes": [cube((-1, 23, -6), (2, 4, 2), (24, 0))]},
        {"name": "arms", "parent": "body", "pivot": [0, 22, 0],
         "cubes": [cube((-4, 16, -2), (8, 4, 4), (40, 38)), cube((-8, 16, -2), (4, 8, 4), (44, 22)), cube((4, 16, -2), (4, 8, 4), (44, 22), mirror=True)]},
        {"name": "leg0", "parent": "body", "pivot": [-2, 12, 0], "cubes": [cube((-4, 0, -2), (4, 12, 4), (0, 22))]},
        {"name": "leg1", "parent": "body", "pivot": [2, 12, 0], "cubes": [cube((0, 0, -2), (4, 12, 4), (0, 22), mirror=True)]},
    ], 3)


def script():
    friends = ", ".join(f'"{f}"' for f in FRIENDS)
    return """
// part 3: the Santa villager. Good: a diamond. Hurt a villager, trader, cat, wolf or Santa: coal. Once per day.
const FRIENDS = new Set([""" + friends + """]);

function markNaughty(victim, source) {
  const by = source?.damagingEntity;
  if (by?.typeId === "minecraft:player" && FRIENDS.has(victim.typeId)) by.setDynamicProperty("xx:naughty", true);
}
world.afterEvents.entityHurt.subscribe((event) => markNaughty(event.hurtEntity, event.damageSource));
world.afterEvents.entityDie.subscribe((event) => markNaughty(event.deadEntity, event.damageSource));

world.afterEvents.playerInteractWithEntity.subscribe(({ player, target }) => {
  if (target.typeId !== "xx:santa_villager") return;
  const dimension = target.dimension;
  const say = (key) => player.onScreenDisplay.setActionBar({ translate: key });
  const day = world.getDay();
  if (player.getDynamicProperty("xx:santa_day") === day) {
    say("xx.santa.wait");
    dimension.playSound("mob.villager.no", target.location);
    return;
  }
  const naughty = player.getDynamicProperty("xx:naughty") === true;
  player.setDynamicProperty("xx:santa_day", day);
  player.setDynamicProperty("xx:naughty", false);
  dimension.spawnItem(new ItemStack(naughty ? "minecraft:coal" : "minecraft:diamond", 1), target.location);
  dimension.playSound(naughty ? "mob.villager.no" : "mob.villager.yes", target.location);
  say(naughty ? "xx.santa.naughty" : "xx.santa.good");
});
"""


def recipe(name, ingredients, result):
    return {"format_version": "1.20.10", "minecraft:recipe_shapeless": {
        "description": {"identifier": f"{NS}:{name}"}, "tags": ["crafting_table"],
        "ingredients": [{"item": i} for i in ingredients], "unlock": [{"item": ingredients[0]}],
        "result": {"item": result, "count": 1}}}


def bedrock(van, src):
    bp, rp = src / "BP", src / "RP"
    for folder in ("entity", "items", "models/armor"):
        (rp / "textures" / folder).mkdir(parents=True, exist_ok=True)
    santa_texture(van, 18).save(rp / "textures" / "entity" / f"{NS}_santa_villager.png")
    hat_texture().save(rp / "textures" / "models" / "armor" / f"{NS}_santa_hat.png")
    hat_icon().save(rp / "textures" / "items" / f"{NS}_santa_hat.png")
    egg_icon(van).save(rp / "textures" / "items" / f"{NS}_santa_egg.png")
    put(rp / "textures" / "item_texture.json", {"resource_pack_name": NS, "texture_name": "atlas.items", "texture_data": {
        f"{NS}_santa_hat": {"textures": f"textures/items/{NS}_santa_hat"}, f"{NS}_santa_egg": {"textures": f"textures/items/{NS}_santa_egg"}}})

    put(rp / "models" / "entity" / "santa_villager.geo.json", santa_geo())
    put(rp / "models" / "entity" / "santa_hat.geo.json", geo(f"{NS}_santa_hat", (64, 32), [{"name": "head", "pivot": [0, 24, 0], "cubes": hat_cubes()}], 2.5))

    put(rp / "entity" / "santa_villager.entity.json", {"format_version": "1.10.0", "minecraft:client_entity": {"description": {
        "identifier": f"{NS}:santa_villager",
        "materials": {"default": "entity_alphatest"},
        "textures": {"default": f"textures/entity/{NS}_santa_villager"},
        "geometry": {"default": f"geometry.{NS}_santa_villager"},
        "animations": {"general": "animation.villager.general", "look": "animation.common.look_at_target", "move": "animation.villager.move"},
        "scripts": {"animate": ["general", "look", {"move": "query.modified_move_speed"}]},
        "render_controllers": ["controller.render.default"],
        "spawn_egg": {"texture": f"{NS}_santa_egg", "texture_index": 0}}}})

    put(bp / "entities" / "santa_villager.json", {"format_version": "1.21.90", "minecraft:entity": {
        "description": {"identifier": f"{NS}:santa_villager", "is_spawnable": True, "is_summonable": True},
        "components": {
            "minecraft:type_family": {"family": ["santa_villager", "mob"]},
            "minecraft:health": {"value": 20, "max": 20},
            "minecraft:collision_box": {"width": 0.6, "height": 1.9},
            "minecraft:physics": {},
            "minecraft:pushable": {"is_pushable": True, "is_pushable_by_piston": True},
            "minecraft:persistent": {},
            "minecraft:nameable": {},
            "minecraft:movement": {"value": 0.25},
            "minecraft:movement.basic": {},
            "minecraft:navigation.walk": {"avoid_water": True},
            "minecraft:jump.static": {},
            "minecraft:behavior.float": {"priority": 0},
            "minecraft:behavior.panic": {"priority": 1, "speed_multiplier": 1.25},
            "minecraft:behavior.look_at_player": {"priority": 6, "look_distance": 8},
            "minecraft:behavior.random_stroll": {"priority": 7, "speed_multiplier": 0.6},
            "minecraft:behavior.random_look_around": {"priority": 8},
            "minecraft:interact": {"interactions": [{
                "on_interact": {"filters": {"test": "is_family", "subject": "other", "value": "player"}},
                "interact_text": f"action.interact.{NS}_santa", "swing": True}]}}}})

    put(bp / "items" / "santa_hat.json", {"format_version": "1.21.90", "minecraft:item": {
        "description": {"identifier": f"{NS}:santa_hat", "menu_category": {"category": "equipment"}},
        "components": {"minecraft:icon": f"{NS}_santa_hat", "minecraft:max_stack_size": 1,
                       "minecraft:wearable": {"slot": "slot.armor.head", "protection": 1}}}})
    put(rp / "attachables" / "santa_hat.json", {"format_version": "1.10.0", "minecraft:attachable": {"description": {
        "identifier": f"{NS}:santa_hat",
        "materials": {"default": "armor", "enchanted": "armor_enchanted"},
        "textures": {"default": f"textures/models/armor/{NS}_santa_hat", "enchanted": "textures/misc/enchanted_actor_glint"},
        "geometry": {"default": f"geometry.{NS}_santa_hat"},
        "scripts": {"parent_setup": "variable.helmet_layer_visible = 0.0;"},
        "render_controllers": ["controller.render.armor"]}}})

    wool, snow = "minecraft:red_wool", "minecraft:snowball"
    put(bp / "recipes" / "santa_hat.json", recipe("santa_hat", [wool, wool, wool, snow], f"{NS}:santa_hat"))
    put(bp / "recipes" / "santa_villager_spawn_egg.json", recipe("santa_villager_spawn_egg", ["minecraft:cookie", "minecraft:emerald", wool], f"{NS}:santa_villager_spawn_egg"))
