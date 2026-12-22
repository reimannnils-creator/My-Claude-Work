"""Builds the demo resource pack "Nebelwerk HUD": a HUD fed by scripts (title and action bar), restyled sidebar, own forms. Used by the tests."""
import json, sys, uuid
from pathlib import Path
from PIL import Image

RP = Path(sys.argv[1]); NS = uuid.UUID("5b8f7f0e-3d0e-4a55-9b57-1f6f1c2a9d40"); uid = lambda n: str(uuid.uuid5(NS, n))
def J(p, d): p = RP / p; p.parent.mkdir(parents=True, exist_ok=True); p.write_text(json.dumps(d, indent=1, ensure_ascii=False), "utf-8")
def tex(name, w, h, f, nine=None):
    im = Image.new("RGBA", (w, h)); [im.putpixel((x, y), tuple(f(x, y))) for y in range(h) for x in range(w)]
    p = RP / "textures/ui/nebelhud" / f"{name}.png"; p.parent.mkdir(parents=True, exist_ok=True); im.save(p)
    if nine: J(f"textures/ui/nebelhud/{name}.json", {"nineslice_size": nine, "base_size": [w, h]})

V = [0, 1, 0]
J("manifest.json", {"format_version": 2, "header": {"name": "Nebelwerk HUD 0.1.0 preview", "description": "PackLab-Demo", "uuid": uid("h"), "version": V, "min_engine_version": [1, 21, 100]},
  "modules": [{"type": "resources", "uuid": uid("r"), "version": V}],
  "subpacks": [{"folder_name": "voll", "name": "Alles", "memory_tier": 0}, {"folder_name": "ruhig", "name": "Ohne Tafel", "memory_tier": 0}]})
J("subpacks/voll/ui/_global_variables.json", {"$nebelhud_tafel": True}); J("subpacks/ruhig/ui/_global_variables.json", {"$nebelhud_tafel": False}); J("ui/_global_variables.json", {"$nebelhud_tafel": True})

# --- art
BRASS, DARK, FROST, EMBER = (176, 132, 62, 255), (18, 24, 34, 235), (120, 220, 235, 255), (222, 92, 58, 255)
rim = lambda fill, edge=BRASS, n=8: lambda x, y: edge if x in (0, n - 1) or y in (0, n - 1) else fill
tex("kasten", 8, 8, rim(DARK), 2); tex("platz", 8, 8, rim((44, 56, 72, 255), (90, 104, 122, 255)), 2); tex("platz_maus", 8, 8, rim((60, 92, 104, 255), (232, 190, 96, 255)), 2)
tex("leben", 8, 4, lambda x, y: (EMBER, (240, 130, 92, 255))[y == 0]); tex("leer", 8, 4, lambda x, y: (40, 44, 52, 255))
for n in range(11): tex(f"mana_{n:02}", 42, 6, lambda x, y: BRASS if x in (0, 41) or y in (0, 5) else FROST if x <= n * 4 else (30, 40, 52, 255))
def spark(x, y): # four frames below each other
    f, d = y // 8, abs(x - 3.5) + abs(y % 8 - 3.5); return (*FROST[:3], 255) if d <= f + 1 else (0, 0, 0, 0)
tex("funke", 8, 32, spark)

img = lambda t, size=("100%", "100%"), **k: {"type": "image", "texture": f"textures/ui/nebelhud/{t}", "size": list(size), **k}
label = lambda text, **k: {"type": "label", "text": text, "shadow": True, "localize": False, **k}
view = lambda src, to, **k: {"binding_type": "view", "source_property_name": src, "target_property_name": to, **k}
at = lambda a, *off: {"anchor_from": a, "anchor_to": a, "offset": list(off)}
def has(s, marker, no=False): return f"(({s} - '{marker}') = {s})" if no else f"(not (({s} - '{marker}') = {s}))"

J("ui/_ui_defs.json", {"ui_defs": ["ui/nebelhud/hud.json", "ui/nebelhud/form.json"]})

# --- HUD: "nebelhud:" + 3 digits life + 3 digits level + place; a small data panel keeps the last value when another title is shown
TITLE, MARK = "#hud_title_text_string", "nebelhud:"
from_data = lambda src, to: view(src, to, source_control_name="daten")
REST = f"(#behalten - '{MARK}')"; AFTER = lambda n: f"(#behalten - ('%.{len(MARK) + n}s' * #behalten))"
J("ui/hud_screen.json", {"namespace": "hud",
  "root_panel": {"modifications": [{"array_name": "controls", "operation": "insert_back", "value": [{"nebelhud@nebelhud.haken": {}}]}]},
  "test_factory": {"type": "panel", "size": ["100%", "100%"], "controls": [{"nebelhud@nebelhud.haken": {}}]},  # hook of HUD packs that replace root_panel
  "root_panel/sidebar": {"offset": [-6, 0]},
  "centered_gui_elements_at_bottom_middle/heart_rend": {"ignored": True}, "centered_gui_elements_at_bottom_middle_touch/heart_rend": {"ignored": True},
  "hud_title_text": {"bindings": [{"binding_name": TITLE}, view(has(TITLE, MARK, True), "#visible")]},
  "hud_actionbar_text": {"type": "panel", "size": ["100%", "100%"], "offset": [0, 0], "alpha": 1, "$mana": has("$actionbar_text", "mana:"), "controls": [
    {"sonst": {"type": "image", "ignored": "$mana", "size": ["100%c + 12px", "100%c + 5px"], "offset": [0, "50% - 68px"], "texture": "textures/ui/hud_tip_text_background", "alpha": .6, "controls": [{"t": label("$actionbar_text", layer=3)}]}},
    {"mana": {"type": "panel", "ignored": "(not $mana)", "size": [42, 6], "offset": [0, "50% - 62px"], "$stufe": "('%.2s' * ($actionbar_text - 'mana:'))", "controls": [
      {"balken": {"type": "image", "texture": "('textures/ui/nebelhud/mana_' + $stufe)"}}, {"t": label("('§b' + ($actionbar_text - ('mana:' + $stufe)))", offset=[0, -10], layer=2)}]}}]}})
J("ui/scoreboards.json", {"namespace": "scoreboard", "scoreboard_sidebar/main": {"texture": "textures/ui/nebelhud/kasten", "size": ["100%cm + 10px", "100%c + 6px"], "alpha": 1, "bindings": []},
  "scoreboard_sidebar/main/displayed_objective": {"offset": [0, 3]}, "scoreboard_sidebar/main/lists": {"offset": [0, 13]}, "scoreboard_sidebar/main/lists/scores": {"ignored": True}, "scoreboard_sidebar/displayed_objective_background": {"ignored": True}})
J("ui/nebelhud/hud.json", {"namespace": "nebelhud",
  "haken": {"type": "panel", "size": ["100%", "100%"], "controls": [
    {"daten": {"type": "panel", "size": [0, 0], "property_bag": {"#behalten": ""}, "bindings": [{"binding_name": TITLE}, {"binding_name": TITLE, "binding_name_override": "#behalten", "binding_condition": "visibility_changed"},
      view(f"(not ({TITLE} = #behalten) and {has(TITLE, MARK)})", "#visible")]}},
    {"tafel": img("kasten", (120, 38), ignored="(not $nebelhud_tafel)", **at("top_left", 6, 6), bindings=[from_data("(not (#behalten = ''))", "#visible")], controls=[
      {"ort": label("#ort", **at("top_left", 18, 4), layer=2, bindings=[from_data(AFTER(6), "#ort")])},
      {"funke": img("funke", (8, 8), **at("top_left", 6, 5), layer=2, uv="@nebelhud.funkeln", uv_size=[8, 8])},
      {"leer": img("leer", (108, 6), keep_ratio=False, **at("bottom_middle", 0, -5), layer=1)},
      {"leben": img("leben", (108, 6), keep_ratio=False, **at("bottom_middle", 0, -5), layer=2, clip_direction="left", clip_ratio="#rest", clip_pixelperfect=False, bindings=[from_data(f"(1 - ('%.3s' * {REST}) * 0.01)", "#rest")])},
      {"zahl": label("#zahl", **at("bottom_left", 6, -13), layer=3, color=[1, .7, .6], bindings=[from_data(f"(('%.3s' * {REST}) * 1 + ' %')", "#zahl")])},
      {"stufe": label("#stufe", **at("bottom_right", -6, -13), layer=3, color=[.6, .94, .86], bindings=[from_data(f"('Stufe ' + (('%.3s' * {AFTER(3)}) * 1))", "#stufe")])}])}]},
  "funkeln": {"anim_type": "flip_book", "initial_uv": [0, 0], "frame_count": 4, "frame_step": 8, "fps": 4, "reversible": True}})

# --- forms: a title marker picks the shop, every other form stays as it is
J("ui/server_form.json", {"namespace": "server_form", "main_screen_content/server_form_factory": {"control_ids": {"long_form": "@nebelhud_form.wahl", "custom_form": "@server_form.custom_form"}}})
row = lambda name, to: {"binding_name": name, "binding_name_override": to, "binding_type": "collection", "binding_collection_name": "form_buttons"}
slot = lambda k, t: {k: {"type": "panel", "controls": [{"bg": img(t)}]}}
J("ui/nebelhud/form.json", {"namespace": "nebelhud_form",
  "wahl": {"type": "panel", "size": ["100%", "100%"], "controls": [
    {"normal": {"type": "panel", "bindings": [{"binding_name": "#title_text"}, view(has("#title_text", "laden:", True), "#visible")], "controls": [{"form@server_form.long_form": {}}]}},
    {"laden": {"type": "panel", "bindings": [{"binding_name": "#title_text"}, view(has("#title_text", "laden:"), "#visible")], "controls": [{"fenster@nebelhud_form.laden": {}}]}}]},
  "laden": img("kasten", (212, 150), layer=2, controls=[
    {"titel": label("#titel", **at("top_middle", 0, 7), layer=2, color=[.91, .75, .38], bindings=[{"binding_name": "#title_text"}, view("(#title_text - 'laden:')", "#titel")])},
    {"text": label("#form_text", **at("top_middle", 0, 19), layer=2, size=["90%", "default"], text_alignment="center")},
    {"waren": {"type": "grid", "size": ["100% - 12px", "100% - 60px"], **at("top_middle", 0, 34), "layer": 2, "grid_item_template": "nebelhud_form.ware", "collection_name": "form_buttons", "grid_rescaling_type": "horizontal", "grid_fill_direction": "horizontal", "maximum_grid_items": 6,
      "bindings": [{"binding_name": "#form_button_contents", "binding_name_override": "#maximum_grid_items"}]}},
    {"zu@common.close_button": {"$close_button_offset": [-3, 3], "layer": 4}}]),
  "ware": {"type": "panel", "size": [50, 44], "controls": [{"knopf@common.button": {"size": ["100% - 4px", "100% - 4px"], "$pressed_button_name": "button.form_button_click", "default_control": "default", "hover_control": "hover", "pressed_control": "pressed",
    "bindings": [{"binding_type": "collection_details", "binding_collection_name": "form_buttons"}], "button_mappings": [{"from_button_id": "button.menu_select", "to_button_id": "$pressed_button_name", "mapping_type": "pressed"}],
    "controls": [slot("default", "platz"), slot("hover", "platz_maus"), slot("pressed", "platz")]}},
    {"bild": {"type": "image", "size": [16, 16], "offset": [0, -6], "layer": 4, "bindings": [row("#form_button_texture", "#texture"), row("#form_button_texture_file_system", "#texture_file_system"), view("(not (#texture = '') and ((#texture - 'aux:') = #texture))", "#visible")]}},
    {"ding": {"type": "panel", "size": [16, 16], "offset": [0, -6], "layer": 4, "bindings": [row("#form_button_texture", "#quelle"), view("(not ((#quelle - 'aux:') = #quelle))", "#visible")], "controls": [
      {"item@common.item_renderer": {"size": [16, 16], "property_bag": {"#item_id_aux": 0}, "bindings": [row("#form_button_texture", "#quelle"), view("((#quelle - 'aux:') * 1)", "#item_id_aux")]}}]}},
    {"name": label("#name", **at("bottom_middle", 0, -5), layer=4, font_size="small", bindings=[row("#form_button_text", "#name")])}]}})
