"""Builds the demo resource pack "Nebelwerk UI": start screen, HUD, tooltip, armour overlay, pages. Uses the usual JSON UI patch techniques. Used by the tests."""
import json, sys, uuid
from pathlib import Path
from PIL import Image

RP = Path(sys.argv[1]); NS = uuid.UUID("0d2c5a74-52b1-4c0e-8f0b-6a7f0a4f7c11"); uid = lambda n: str(uuid.uuid5(NS, n))
def J(p, d): p = RP / p; p.parent.mkdir(parents=True, exist_ok=True); p.write_text(json.dumps(d, indent=1, ensure_ascii=False), "utf-8")
def tex(name, w, h, f, nine=None):
    im = Image.new("RGBA", (w, h)); [im.putpixel((x, y), tuple(f(x, y))) for y in range(h) for x in range(w)]
    p = RP / "textures" / f"{name}.png"; p.parent.mkdir(parents=True, exist_ok=True); im.save(p)
    if nine: J(f"textures/{name}.json", {"nineslice_size": nine, "base_size": [w, h]})

V = [0, 1, 0]
J("manifest.json", {"format_version": 2, "header": {"name": "Nebelwerk UI 0.1.0 preview", "description": "PackLab-Demo", "uuid": uid("h"), "version": V, "min_engine_version": [1, 21, 100]},
  "modules": [{"type": "resources", "uuid": uid("r"), "version": V}]})

# --- art: brass-rimmed slate buttons, a lantern logo
RIM, FILL = {"default": (176, 132, 62), "hover": (232, 190, 96), "pressed": (120, 88, 40)}, {"default": (44, 56, 72), "hover": (60, 92, 104), "pressed": (30, 40, 52)}
def plate(k):
    def f(x, y):
        e = min(x, y, 23 - x, 23 - y); cut = min(x + y, 23 - x + y, x + 23 - y, 46 - x - y)
        if cut < 4: return (0, 0, 0, 0)
        if e == 0 or cut < 6: return (*RIM[k], 255)
        return (*(c + (14 if y < 5 else -8 if y > 18 else 0) for c in FILL[k]), 255)
    return f
for k in RIM: tex(f"ui/nebelwerk/knopf_{k}", 24, 24, plate(k), 7)
def logo(x, y):
    d = ((x - 48) ** 2 + (y - 16) ** 2) ** .5
    if d < 9: return (150, 240, 220, 255)
    if 10 <= d < 13: return (176, 132, 62, 255)
    if abs(y - 16) < 2 and 8 < x < 88: return (176, 132, 62, 255)
    return (0, 0, 0, 0)
tex("ui/nebelwerk/logo", 96, 32, logo)
tex("ui/nebelwerk/kasten", 8, 8, lambda x, y: (176, 132, 62, 255) if x in (0, 7) or y in (0, 7) else (18, 24, 34, 220), 2)

img = lambda t, size=("100%", "100%"), **k: {"type": "image", "texture": f"textures/ui/{t}", "size": list(size), **k}
label = lambda text, **k: {"type": "label", "text": text, "shadow": True, **k}
view = lambda src, to, **k: {"binding_type": "view", "source_property_name": src, "target_property_name": to, **k}
row = lambda name, to=None: {"binding_name": name, "binding_type": "collection", "binding_collection_name": "$item_collection_name", **({"binding_name_override": to} if to else {})}
def count(to, src): # a property that walks towards its goal frame by frame
    return view("(" + to + "".join(f" + (({src} - {to}) > {n}) * {s} - (({to} - {src}) > {n}) * {s}" for n, s in ((0, 1), (9, 9), (99, 90), (999, 900))) + ")", to)
LEFT, TOTAL = "#item_durability_current_amount", "#item_durability_total_amount"

J("ui/_ui_defs.json", {"ui_defs": ["ui/nebelwerk/start.json", "ui/nebelwerk/hud.json", "ui/nebelwerk/kiste.json"]})
J("ui/_global_variables.json", {"$nebel_hinweis": True, "$nebel_farbe": [.6, .94, .86]})

# --- start screen: only the content is swapped
J("ui/start_screen.json", {"namespace": "start", "start_screen": {"$screen_content": "nebelwerk_start.inhalt"}})
state = lambda k, col: {k: {"type": "panel", "controls": [{"bg": img(f"nebelwerk/knopf_{k}")}, {"text": label("$text", color=col, layer=2)}]}}
BUTTONS = [("menu_play", "menu.play", None), ("menu_settings", "menu.settings", None), ("menu_store", "menu.store", None), ("menu_exit", "nebelwerk.ende", "(not $can_quit)")]
J("ui/nebelwerk/start.json", {"namespace": "nebelwerk_start",
  "knopf@common.button": {"$text|default": "", "size": ["100%", 24], "default_control": "default", "hover_control": "hover", "pressed_control": "pressed",
    "button_mappings": [{"from_button_id": "button.menu_select", "to_button_id": "$pressed_button_name", "mapping_type": "pressed"}],
    "controls": [state("default", [1, 1, 1]), state("hover", "$nebel_farbe"), state("pressed", [.7, .7, .7])]},
  "menue": {"type": "stack_panel", "orientation": "vertical", "size": ["100%", "100%c"], "controls": [
    x for i, (b, t, no) in enumerate(BUTTONS) for x in ({f"b{i}@nebelwerk_start.knopf": {"$pressed_button_name": f"button.{b}", "$text": t, **({"ignored": no} if no else {})}}, {f"luecke{i}": {"type": "panel", "size": [0, 3]}})]},
  "inhalt": {"type": "panel", "controls": [
    {"links": {"type": "stack_panel", "orientation": "vertical", "size": ["35%", "100%c"], "anchor_from": "left_middle", "anchor_to": "left_middle", "offset": ["6%", 0], "controls": [
      {"logo": img("nebelwerk/logo", ("100%", "33.3%x"))}, {"abstand": {"type": "panel", "size": [0, 8]}}, {"menue@nebelwerk_start.menue": {}}]}},
    {"figur": {"type": "panel", "size": ["30%", "80%"], "anchor_from": "right_middle", "anchor_to": "right_middle", "offset": ["-8%", 0], "controls": [
      {"puppe": {"type": "custom", "renderer": "paper_doll_renderer", "size": ["60%", "80%"], "layer": 3, "property_bag": {}}}]}},
    {"version": label("nebelwerk.version", anchor_from="bottom_right", anchor_to="bottom_right", offset=[-3, -2], color="$nebel_farbe", font_scale_factor=.75)}]}})

# --- HUD: a panel hooked into the original, a path key, durability of the selected item, a script channel in the title
J("ui/hud_screen.json", {"namespace": "hud",
  "root_panel": {"modifications": [{"array_name": "controls", "operation": "insert_back", "value": [{"nebelwerk@nebelwerk_hud.wurzel": {}}]}]},
  "hud_title_text/title_frame/title": {"color": "$nebel_farbe"},
  "hud_title_text": {"bindings": [{"binding_name": "#hud_title_text_string", "binding_type": "global"}, view("((#hud_title_text_string - 'nebel:') = #hud_title_text_string)", "#visible")]}})
J("ui/nebelwerk/hud.json", {"namespace": "nebelwerk_hud",
  "haltbarkeit": {"type": "panel", "size": [90, 12], "$item_collection_name": "hotbar_items", "property_bag": {"#c": 0, "#t": 0}, "controls": [
      {"text": label("#text", localize=False, anchor_from="right_middle", anchor_to="right_middle", bindings=[view("('§b' + #c + ' / ' + #t)", "#text", source_control_name="$nr")])}],
    "bindings": [{"binding_type": "collection_details", "binding_collection_name": "$item_collection_name"}, row(TOTAL), row(LEFT), row("#slot_selected"), count("#c", LEFT), count("#t", TOTAL),
      view(f"(({TOTAL} > 0) and #slot_selected)", "#visible")]},
  "slots": {"type": "collection_panel", "collection_name": "hotbar_items", "size": [90, 12], "anchor_from": "bottom_right", "anchor_to": "bottom_right", "offset": [-6, -6],
    "controls": [{f"h{i}@nebelwerk_hud.haltbarkeit": {"collection_index": i, "$nr": f"h{i}"}} for i in range(9)]},
  "kanal": {"type": "panel", "size": ["100%c + 8px", "100%c + 6px"], "anchor_from": "top_right", "anchor_to": "top_right", "offset": [-6, 6], "controls": [
      {"bg": img("nebelwerk/kasten")}, {"text": label("#text", localize=False, layer=2, bindings=[{"binding_name": "#hud_title_text_string", "binding_type": "global"}, view("(#hud_title_text_string - 'nebel:')", "#text")])}],
    "bindings": [{"binding_name": "#hud_title_text_string", "binding_type": "global"}, view("(not ((#hud_title_text_string - 'nebel:') = #hud_title_text_string))", "#visible")]},
  "wurzel": {"type": "panel", "size": ["100%", "100%"], "layer": 5, "controls": [{"slots@nebelwerk_hud.slots": {}}, {"kanal@nebelwerk_hud.kanal": {}},
    {"hinweis": {"type": "panel", "ignored": "(not $nebel_hinweis)", "size": ["100%c + 8px", "100%c + 6px"], "anchor_from": "top_left", "anchor_to": "top_left", "offset": [6, 6], "controls": [{"bg": img("nebelwerk/kasten")}, {"text": label("nebelwerk.aktiv", layer=2, color="$nebel_farbe")}]}}]}})

# --- containers: durability line in the tooltip, armour and pages next to the inventory
PRE = f"(#pre + ((({TOTAL} = 0) + #zeile) - ('true' + #zeile) - 'false') + {LEFT})"
J("ui/ui_common.json", {"namespace": "common", "highlight_slot_panel/highlight/hover_text": {"property_bag": {"#c": 0, "#t": 0}, "bindings": [
    row("$hover_text_binding_name", "#pre"), row(TOTAL), row(LEFT), count("#c", LEFT), count("#t", TOTAL),
    view("('\\n§7Haltbarkeit: ' + #c + ' / ' + #t + '§0')".replace("\\n", "\n"), "#zeile"), view(PRE, "#hover_text"), view("(not (#pre = ''))", "#visible")]}})
J("ui/inventory_screen.json", {"namespace": "crafting", "inventory_screen": {"$additional_screen_content": "nebelwerk_kiste.zusatz"}, "crafting_screen": {"$additional_screen_content": "nebelwerk_kiste.zusatz"}})
page = lambda n, text: {f"seite_{n}": {"type": "panel", "size": ["100%", 12], "controls": [{"text": label(text)}], "bindings": [view("#toggle_state", "#visible", source_control_name=f"knopf_{n}")]}}
def tab(n, i, text): return {f"reiter_{n}": {"type": "panel", "size": ["50%", 16], "controls": [{f"knopf_{n}@common.toggle": {"$toggle_name": "nebel_seiten", "$radio_toggle_group": True, "$toggle_group_forced_index": i, "$toggle_group_default_selected": 0,
    "size": ["100%", "100%"], "checked_control": "an", "unchecked_control": "aus", "checked_hover_control": "an", "unchecked_hover_control": "aus",
    "controls": [{"an": {**img("nebelwerk/knopf_hover"), "controls": [{"t": label(text, layer=1, color="$nebel_farbe")}]}}, {"aus": {**img("nebelwerk/knopf_default"), "controls": [{"t": label(text, layer=1)}]}}]}}]}}
SLOTS = ["helmet", "chestplate", "leggings", "boots"]
J("ui/nebelwerk/kiste.json", {"namespace": "nebelwerk_kiste",
  "zeile": {"type": "panel", "size": [18, 18], "$item_collection_name": "armor_items", "controls": [{"zelle": img("cell_image")},
      {"leer": img("$leer", (16, 16), layer=1, bindings=[{"binding_type": "collection_details", "binding_collection_name": "armor_items"}, row("#item_id_aux"), view("(#item_id_aux = -1)", "#visible")]) | {"texture": "$leer"}},
      {"bild@common.item_renderer": {"size": [16, 16], "layer": 2}}],
    "bindings": [{"binding_type": "collection_details", "binding_collection_name": "armor_items"}]},
  "ruestung": {"type": "stack_panel", "orientation": "vertical", "size": [18, 72], "collection_name": "armor_items",
    "controls": [{f"r{i}@nebelwerk_kiste.zeile": {"collection_index": i, "$leer": f"textures/ui/empty_armor_slot_{s}"}} for i, s in enumerate(SLOTS)]},
  "seiten": {"type": "stack_panel", "orientation": "vertical", "size": ["100%", "100%c"], "controls": [
    {"reiter": {"type": "stack_panel", "orientation": "horizontal", "size": ["100%", 16], "controls": [tab("a", 0, "Eins"), tab("b", 1, "Zwei")]}}, page("a", "Seite eins"), page("b", "Seite zwei")]},
  "tafel": {"type": "panel", "size": [84, 126], "anchor_from": "left_middle", "anchor_to": "left_middle", "offset": [8, 0], "layer": 6, "controls": [{"bg": img("nebelwerk/kasten")},
    {"stapel": {"type": "stack_panel", "orientation": "vertical", "size": ["100% - 12px", "100%c"], "layer": 1, "controls": [{"halter": {"type": "panel", "size": ["100%", 76], "controls": [{"ruestung@nebelwerk_kiste.ruestung": {}}]}}, {"seiten@nebelwerk_kiste.seiten": {}}]}}]},
  "zusatz": {"type": "panel", "controls": [{"stack_splitting_overlay@common.stack_splitting_overlay": {}}, {"tafel@nebelwerk_kiste.tafel": {}}]}})

J("texts/languages.json", ["en_US", "de_DE"])
for code, t in {"en_US": ("Quit", "Mistworks UI active"), "de_DE": ("Beenden", "Nebelwerk-UI aktiv")}.items():
    (RP / f"texts/{code}.lang").write_text(f"nebelwerk.ende={t[0]}\nnebelwerk.aktiv={t[1]}\nnebelwerk.version=Nebelwerk UI 0.1.0\n", "utf-8")
print(RP)
