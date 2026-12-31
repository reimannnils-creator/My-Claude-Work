"""Eigene Menue-Oberflaeche (JSON UI) fuer die PvPKit-Formulare + Texturen. Schreibt nach src/RP."""
import json
import os

from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RP = os.path.join(ROOT, "src/RP")
TEX = os.path.join(RP, "textures/ui/pvpkit")
MARK = "§q§k§r"
CODES = {"tiles": "§1§r", "cards": "§2§r", "icons": "§3§r", "editor": "§4§r", "list": "§5§r"}

PINK = (255, 79, 216)
LILA = (123, 47, 255)


# ------------------------------------------------------------ Texturen
def mix(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def octagon(size, cut, fill, edge_top, edge_bottom, width=1, alpha=255, shine=None):
    """Achteck-Flaeche mit Rand (Farbverlauf von oben nach unten), harte Pixelkanten."""
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    px = img.load()

    def inside(x, y, inset):
        lo, hi = inset, size - 1 - inset
        if not (lo <= x <= hi and lo <= y <= hi):
            return False
        c = max(cut - inset // 2, 0)
        for dx, dy in ((x - lo, y - lo), (hi - x, y - lo), (x - lo, hi - y), (hi - x, hi - y)):
            if dx + dy < c:
                return False
        return True

    for y in range(size):
        for x in range(size):
            if not inside(x, y, 0):
                continue
            if not inside(x, y, width):
                px[x, y] = mix(edge_top, edge_bottom, y / (size - 1)) + (255,)
            else:
                color = fill
                if shine and y == width:
                    color = shine
                px[x, y] = color + (alpha,)
    return img


def save(img, name, slice_px=None):
    img.save(os.path.join(TEX, name + ".png"))
    if slice_px:
        with open(os.path.join(TEX, name + ".json"), "w") as f:
            json.dump({"nineslice_size": slice_px, "base_size": list(img.size)}, f)


def textures():
    os.makedirs(TEX, exist_ok=True)
    save(octagon(32, 8, (18, 12, 32), PINK, LILA, width=2, alpha=244), "panel", 10)
    save(octagon(24, 5, (84, 34, 150), PINK, LILA, width=1, shine=(150, 80, 220)), "head", 7)
    save(octagon(24, 4, (38, 27, 66), (92, 68, 150), (66, 46, 112), shine=(56, 41, 94)), "btn", 6)
    save(octagon(24, 4, (62, 40, 106), PINK, LILA, width=2, shine=(96, 64, 150)), "btn_hover", 6)
    save(octagon(24, 4, (150, 44, 140), (255, 210, 245), PINK, width=2), "btn_pressed", 6)
    save(octagon(24, 3, (12, 8, 24), (72, 52, 120), (72, 52, 120)), "slot", 5)
    save(octagon(24, 3, (44, 28, 76), PINK, LILA, width=2), "slot_hover", 5)
    save(octagon(24, 4, (20, 104, 84), (110, 255, 200), (30, 160, 120), shine=(40, 140, 110)), "go", 6)
    for name, color in (("close", (220, 200, 245)), ("close_hover", (255, 120, 225))):
        img = Image.new("RGBA", (12, 12), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        for off in (0, 1):
            d.line((2 + off, 2, 9 + off - 1, 8), fill=color + (255,))
            d.line((9 - off, 2, 3 - off, 8), fill=color + (255,))
        save(img, name)


# ------------------------------------------------------------ JSON UI
COLL = "form_buttons"


def img(texture, **kw):
    return {"type": "image", "texture": "textures/ui/pvpkit/" + texture, **kw}


def label(text, **kw):
    return {"type": "label", "text": text, "shadow": True, "color": [1, 1, 1], **kw}


def icon(size, **kw):
    """Bild aus dem Knopf (Symbol oder Vorschaubild)."""
    return {
        "type": "image", "size": size, "layer": 4, **kw,
        "bindings": [
            {"binding_name": "#form_button_texture", "binding_name_override": "#texture",
             "binding_type": "collection", "binding_collection_name": COLL},
            {"binding_name": "#form_button_texture_file_system", "binding_name_override": "#texture_file_system",
             "binding_type": "collection", "binding_collection_name": COLL},
            {"binding_type": "view", "source_property_name": "(not ((#texture = '') or (#texture = 'loading')))",
             "target_property_name": "#visible"},
        ],
    }


def button_text(**kw):
    return label("#form_button_text", layer=6, **kw) | {
        "bindings": [{"binding_name": "#form_button_text", "binding_type": "collection", "binding_collection_name": COLL}]}


def button(size, states, content, **kw):
    """Formular-Knopf. states = (normal, hover, gedrueckt) als Texturnamen, content = Kinder."""
    normal, hover, pressed = states
    return {
        "type": "button", "size": size, **kw,
        "$pressed_button_name": "button.form_button_click",
        "default_control": "default", "hover_control": "hover", "pressed_control": "pressed",
        "button_mappings": [
            {"from_button_id": "button.menu_select", "to_button_id": "button.form_button_click", "mapping_type": "pressed"},
            {"from_button_id": "button.menu_ok", "to_button_id": "button.form_button_click", "mapping_type": "focused"},
        ],
        "sound_name": "random.click",
        "bindings": [{"binding_type": "collection_details", "binding_collection_name": COLL}],
        # die Zustaende sind nur Hintergruende; Bild und Text gibt es einmal (weniger Elemente = fluessiger)
        "controls": [{name: img(tex, size=["100%", "100%"], layer=2)}
                     for name, tex in (("default", normal), ("hover", hover), ("pressed", pressed))] + content,
    }


NORMAL = ("btn", "btn_hover", "btn_pressed")
SLOTS = ("slot", "slot_hover", "btn_pressed")


def cell(size, inner):
    return {"type": "panel", "size": size, "controls": [{"knopf@pvpui." + inner: {}}]}


def grid(template):
    return {
        "type": "panel", "size": ["100%", "100%c"], "anchor_from": "top_left", "anchor_to": "top_left",
        "controls": [{"grid": {
            "type": "grid", "size": ["100%", "default"], "anchor_from": "top_left", "anchor_to": "top_left",
            "grid_rescaling_type": "horizontal", "grid_item_template": "pvpui." + template, "collection_name": COLL,
            # Raster brauchen die Anzahl als Zahl; #form_button_contents (nur fuer Fabriken) bleibt im Spiel leer
            "bindings": [{"binding_name": "#form_button_length", "binding_name_override": "#maximum_grid_items"}],
        }}],
    }


def scroller(content, size):
    return {
        "scroll@common.scrolling_panel": {
            "size": size, "anchor_from": "top_left", "anchor_to": "top_left",
            "$show_background": False,
            "$scrolling_content": "pvpui." + content,
            "$scroll_size": [5, "100% - 4px"],
            "$scrolling_pane_size": ["100% - 2px", "100%"],
            "$scrolling_pane_offset": [2, 0],
            "$scroll_bar_right_padding_size": [0, 0],
        }
    }


def screen(code, content):
    """Fenster mit Kopfzeile, Hinweistext, Schliessen-Knopf und scrollbarem Inhalt."""
    mark = MARK + code
    title_binding = {"binding_name": "#title_text"}
    close = {
        "type": "button", "size": [16, 16], "anchor_from": "right_middle", "anchor_to": "right_middle",
        "offset": [-4, 0], "layer": 8,
        "$pressed_button_name": "button.menu_exit",
        "default_control": "default", "hover_control": "hover", "pressed_control": "hover",
        "button_mappings": [
            {"from_button_id": "button.menu_select", "to_button_id": "button.menu_exit", "mapping_type": "pressed"},
            {"from_button_id": "button.menu_ok", "to_button_id": "button.menu_exit", "mapping_type": "focused"},
        ],
        "sound_name": "random.click",
        "controls": [{"default": img("close", size=[12, 12], layer=8)},
                     {"hover": img("close_hover", size=[12, 12], layer=8)}],
    }
    return {
        "type": "panel", "size": ["100%", "100%"],
        "bindings": [
            title_binding,
            {"binding_type": "view", "source_property_name": f"(not ((#title_text - '{mark}') = #title_text))",
             "target_property_name": "#visible"},
        ],
        "controls": [
            {"dim": {"type": "image", "texture": "textures/ui/Black", "alpha": 0.45, "size": ["100%", "100%"]}},
            {"window": img("panel", size=[356, 232], max_size=["100% - 6px", "100% - 6px"], layer=2, controls=[
                {"head": img("head", size=["100% - 12px", 22], offset=[0, 6], anchor_from="top_middle",
                             anchor_to="top_middle", layer=3, controls=[
                                 {"title": label("#t", layer=6, font_scale_factor=1.2, anchor_from="left_middle",
                                                 anchor_to="left_middle", offset=[10, 0]) | {
                                     "bindings": [title_binding,
                                                  {"binding_type": "view",
                                                   "source_property_name": f"(#title_text - '{mark}')",
                                                   "target_property_name": "#t"}]}},
                                 {"close": close},
                             ])},
                {"hint": label("#form_text", size=["100% - 24px", 10], offset=[0, 31], anchor_from="top_middle",
                               anchor_to="top_middle", layer=5, font_scale_factor=0.8,
                               text_alignment="center") | {
                    "color": [0.8, 0.72, 0.95], "bindings": [{"binding_name": "#form_text"}]}},
                {"body": {"type": "panel", "size": ["100% - 14px", "100% - 50px"], "offset": [0, 43],
                          "anchor_from": "top_middle", "anchor_to": "top_middle", "layer": 4,
                          "controls": [scroller(content, ["100%", "100%"])]}},
            ])},
        ],
    }


def editor_content():
    """Fester Aufbau wie ein Inventar: links Ruestung, Mitte 27 + 9 Plaetze, rechts Aktionen."""
    def at(name, template, index, x, y):
        return {f"{name}@pvpui.{template}": {"collection_index": index, "offset": [x, y],
                                             "anchor_from": "top_left", "anchor_to": "top_left"}}

    controls = []
    for i in range(5):                      # Helm, Brust, Hose, Stiefel, Zweithand
        controls.append(at(f"a{i}", "slot", i, 4, i * 24 + (3 if i == 4 else 0)))
    for i in range(27):                     # Inventar (Plaetze 9-35) = Knoepfe 14-40
        controls.append(at(f"i{i}", "slot", 14 + i, 34 + (i % 9) * 24, (i // 9) * 24))
    for i in range(9):                      # Schnellleiste (Plaetze 0-8) = Knoepfe 5-13
        controls.append(at(f"h{i}", "slot", 5 + i, 34 + i * 24, 78))
    for i in range(6):                      # Fertig, Name, Inventar, Set, Testen, Loeschen
        controls.append(at(f"x{i}", "action_go" if i == 0 else "action", 41 + i, 256, i * 21))
    return {
        "type": "collection_panel", "collection_name": COLL, "size": [328, 126],
        "anchor_from": "top_left", "anchor_to": "top_left", "controls": controls,
    }


def ui():
    ns = {"namespace": "pvpui"}

    # Hauptmenue: grosse Kacheln
    ns["tile"] = button([106, 58], NORMAL, [
        {"bild": icon([24, 24], anchor_from="top_middle", anchor_to="top_middle", offset=[0, 7])},
        {"text": button_text(anchor_from="bottom_middle", anchor_to="bottom_middle", offset=[0, -5],
                             size=["100% - 6px", "default"], text_alignment="center")},
    ])
    ns["tile_cell"] = cell([110, 62], "tile")

    # Arenen: Vorschaubild + Name
    ns["card"] = button([106, 84], NORMAL, [
        {"bild": icon([100, 56], anchor_from="top_middle", anchor_to="top_middle", offset=[0, 3])},
        {"text": button_text(anchor_from="bottom_middle", anchor_to="bottom_middle", offset=[0, -3],
                             size=["100% - 6px", "default"], text_alignment="center", font_scale_factor=0.9)},
    ])
    ns["card_cell"] = cell([110, 88], "card")

    # Kits und Gegenstaende: Symbolraster
    ns["ico"] = button([63, 48], NORMAL, [
        {"bild": icon([22, 22], anchor_from="top_middle", anchor_to="top_middle", offset=[0, 4])},
        {"text": button_text(anchor_from="bottom_middle", anchor_to="bottom_middle", offset=[0, -3],
                             size=["100% - 4px", "default"], text_alignment="center", font_scale_factor=0.7)},
    ])
    ns["ico_cell"] = cell([66, 51], "ico")

    # Editor: Inventarplatz und Aktionsknoepfe
    ns["slot"] = button([23, 23], SLOTS, [
        {"bild": icon([17, 17])},
        {"text": button_text(anchor_from="bottom_right", anchor_to="bottom_right", offset=[-1, -1],
                             font_scale_factor=0.8)},
    ])
    text = {"text": button_text(size=["100% - 4px", "default"], text_alignment="center", font_scale_factor=0.8)}
    ns["action"] = button([70, 19], NORMAL, [text])
    ns["action_go"] = button([70, 19], ("go", "btn_hover", "btn_pressed"), [text])

    # Liste (Optionen, Spieler, Bestaetigen): eine Spalte
    ns["row"] = button(["100% - 8px", 23], NORMAL, [
        {"bild": icon([17, 17], anchor_from="left_middle", anchor_to="left_middle", offset=[6, 0])},
        {"text": button_text(anchor_from="left_middle", anchor_to="left_middle", offset=[30, 0])},
    ], anchor_from="top_middle", anchor_to="top_middle")

    ns["tiles_content"] = grid("tile_cell")
    ns["cards_content"] = grid("card_cell")
    ns["icons_content"] = grid("ico_cell")
    ns["editor_content"] = editor_content()
    ns["list_content"] = {
        "type": "stack_panel", "orientation": "vertical", "size": ["100%", "100%c"],
        "anchor_from": "top_left", "anchor_to": "top_left",
        "factory": {"name": "buttons", "control_ids": {"button": "@pvpui.list_row"}},
        "collection_name": COLL,
        "bindings": [{"binding_name": "#form_button_contents", "binding_name_override": "#collection_length"}],
    }
    ns["list_row"] = {"type": "panel", "size": ["100%", 26], "controls": [{"knopf@pvpui.row": {}}]}

    for name, code in CODES.items():
        ns["screen_" + name] = screen(code, name + "_content")

    # Weiche: Formulare ohne unsere Markierung sehen aus wie immer
    ns["router"] = {
        "type": "panel", "size": ["100%", "100%"],
        "controls": [{"andere": {
            "type": "panel", "size": ["100%", "100%"],
            "bindings": [{"binding_name": "#title_text"},
                         {"binding_type": "view", "target_property_name": "#visible",
                          "source_property_name": f"((#title_text - '{MARK}') = #title_text)"}],
            "controls": [{"vanilla@server_form.long_form": {}}],
        }}] + [{f"{n}@pvpui.screen_{n}": {}} for n in CODES],
    }

    # Notausgang: fest im Bildschirm, unabhaengig von Titel und Knoepfen. Bleibt ein Fenster
    # unsichtbar, schliesst dieses X in der Ecke trotzdem und man kann sich wieder bewegen.
    ns["ausweg"] = {
        "type": "button", "size": [22, 22], "anchor_from": "top_right", "anchor_to": "top_right",
        "offset": [-6, 6], "layer": 1,
        "$pressed_button_name": "button.menu_exit",
        "default_control": "default", "hover_control": "hover", "pressed_control": "hover",
        "button_mappings": [
            {"from_button_id": "button.menu_select", "to_button_id": "button.menu_exit", "mapping_type": "pressed"},
            {"from_button_id": "button.menu_ok", "to_button_id": "button.menu_exit", "mapping_type": "focused"},
        ],
        "sound_name": "random.click",
        "controls": [{name: img(tex, size=["100%", "100%"], layer=1)}
                     for name, tex in (("default", "btn"), ("hover", "btn_hover"))]
                    + [{"x": img("close", size=[10, 10], layer=3)}],
    }

    server_form = {
        "namespace": "server_form",
        "main_screen_content": {
            "size": ["100%", "100%"],
            "modifications": [{
                "array_name": "controls", "operation": "replace", "control_name": "server_form_factory",
                "value": [{"server_form_factory": {"type": "factory", "control_ids": {
                    "long_form": "@pvpui.router", "custom_form": "@server_form.custom_form"}}}],
            }, {
                "array_name": "controls", "operation": "insert_back", "value": [{"ausweg@pvpui.ausweg": {}}],
            }],
        },
    }
    os.makedirs(os.path.join(RP, "ui/pvpui"), exist_ok=True)
    for path, data in (("ui/pvpui/forms.json", ns), ("ui/server_form.json", server_form),
                       ("ui/_ui_defs.json", {"ui_defs": ["ui/pvpui/forms.json"]})):
        with open(os.path.join(RP, path), "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    textures()
    ui()
    print("UI geschrieben")
