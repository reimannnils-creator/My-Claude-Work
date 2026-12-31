"""Vorlagen aller Vanilla-Container, berechnet aus den originalen JSON-UI-Dateien.

Alles, was im Spiel erst zur Laufzeit entsteht (Gitterzahl beim Pferd,
Handelsliste, Tab-Inhalt, Werkzeugleisten), steht hier als eigene Regel.
"""
from jsonui import Layout

UI_TEX = "textures/ui/"

# Zeigerverfolger, Tooltips, Gamepad-Hinweise: nie Teil des Fensters
ALWAYS_SKIP = {
    "inventory_selected_icon_button", "inventory_take_progress_icon_button",
    "flying_item_renderer", "gamepad_cursor", "red_icon", "red_hold_icon",
    "selected_item_details_factory", "item_lock_notification_factory",
    "container_gamepad_helpers", "gamepad_helpers", "gamepad", "hold_icon",
}


def t(path):
    return path if path.startswith("textures/") else UI_TEX + path


def img(tex, x, y, w, h, **kw):
    return dict(t="image", tex=t(tex), x=x, y=y, w=w, h=h, **kw)


def txt(text, x, y, align="left", color="#4c4c4c", **kw):
    return dict(t="text", text=text, x=x, y=y, align=align, color=color, **kw)


def slot(x, y, size=18, tex="cell_image", **kw):
    return dict(t="slot", x=x, y=y, w=size, h=size, tex=t(tex), **kw)


def btn(x, y, w, h, tex="button_borderless_light", **kw):
    return dict(t="button", x=x, y=y, w=w, h=h, tex=t(tex), **kw)


def hexcolor(c):
    return "#%02x%02x%02x" % tuple(round(max(0, min(1, v)) * 255) for v in c[:3])


def convert(items, origin):
    """Resolver-Ausgabe -> Elemente des Baukastens, relativ zum Hauptfenster."""
    ox, oy = origin
    result = []
    for e in items:
        x, y = e["x"] - ox, e["y"] - oy
        w, h = e["w"], e["h"]
        kind = e["kind"]
        if kind == "pre":  # fertige Elemente aus Sonderregeln
            el = dict(e["el"])
            el["x"] = round(el["x"] - ox)
            el["y"] = round(el["y"] - oy)
            result.append(el)
            continue
        x, y, w, h = round(x), round(y), round(w), round(h)
        if kind == "image":
            el = img(e["tex"], x, y, w, h)
            if e.get("clip"):
                if "full" in e["tex"] or "active" in e["tex"]:
                    el.update(clip=e["clip"], value=0)
            if e.get("color"):
                el["tint"] = hexcolor(e["color"])
            if e.get("alpha") is not None:
                el["alpha"] = e["alpha"]
        elif kind == "slot":
            el = slot(x, y, w, e["tex"])
            ov = e.get("overlays")
            if ov:
                el["sil"] = ov[0]["tex"]
        elif kind == "text":
            el = txt(e["text"], x, y, e["align"], hexcolor(e["color"]))
            if e.get("shadow"):
                el["shadow"] = True
            if e.get("font"):
                el["font"] = e["font"]
        elif kind == "textbox":
            el = dict(t="button", tex=t("edit_box_indent"), x=x, y=y, w=w, h=h, label="", labelColor="#ffffff")
        else:
            continue
        result.append(el)
    return result


# ------------------------------------------------------------------ Sonderregeln
def pre(layout, el, layer):
    layout.emit("pre", (0, 0, 0, 0), layer, el=el)


def close_row(layout, right, top, layer, help_button=True):
    """Werkzeugleiste über dem Fenster (Hilfe + Schließen)."""
    buttons = ([("how_to_play_button_default_light", 15)] if help_button else []) + [("close_button_default_light", 15)]
    width = 12 + sum(b[1] for b in buttons)
    pre(layout, img("toolbar_background", right - width, top - 23, width, 28), layer - 5)
    x = right - width + 6
    for tex, size in buttons:
        pre(layout, img(tex, x, top - 18, size, size), layer + 5)
        x += size


def toolbar_rule(help_button):
    def rule(layout, node, rect, layer):
        x, y, w, h = rect
        # das Ankerfeld sitzt rechts neben dem Hauptfenster
        close_row(layout, x, y, layer, help_button)
    return rule


def scroll_box(layout, x, y, w, h, layer, bg="recipe_book_pane_bg"):
    pre(layout, img(bg, x, y, w, h), layer)
    pre(layout, img("ScrollRail", x + w - 6, y + 1, 4, h - 2), layer + 1)
    pre(layout, img("ScrollHandle", x + w - 6, y + 1, 4, 24), layer + 2)


def book_scroll(layout, node, rect, layer):
    x, y, w, h = rect
    scroll_box(layout, x, y, w, h, layer + 4)


def equip_rule(count):
    def rule(layout, node, rect, layer):
        x, y = rect[0], rect[1]
        for i in range(count):
            pre(layout, slot(x, y + 18 * i), layer + 2)
    return rule


def inv_rule(cols):
    def rule(layout, node, rect, layer):
        x, y = rect[0], rect[1]
        for r in range(3):
            for c in range(cols):
                pre(layout, slot(x + 18 * c, y + 18 * r), layer + 3)
    return rule


def preview_rule(kind, dx=0, dy=0, w=None, h=None):
    def rule(layout, node, rect, layer):
        pre(layout, dict(t="preview", kind=kind, x=rect[0] + dx, y=rect[1] + dy,
                         w=w or rect[2], h=h or rect[3]), layer + (node.get("layer", 0) or 0) + 1)
    return rule


def item_rule(tex, size=16):
    def rule(layout, node, rect, layer):
        pre(layout, img(tex, rect[0], rect[1], size, size), layer + 6)
    return rule


def trade_list(layout, node, rect, layer):
    x, y, w, h = rect
    scroll_box(layout, x, y, w, h, layer + 3, "background_with_border")
    inner = w - 8
    pre(layout, txt("Neuling", x + 4, y + 3, color="#ffffff"), layer + 8)
    offers = [("textures/items/wheat", 20, "textures/items/emerald", 1),
              ("textures/items/emerald", 1, "textures/items/bread", 6),
              ("textures/items/emerald", 3, "textures/items/apple", 4)]
    for i, (a, na, b, nb) in enumerate(offers):
        ty = y + 14 + 23 * i
        pre(layout, btn(x + 2, ty, inner, 24), layer + 6)
        pre(layout, img(a, x + 8, ty + 4, 16, 16), layer + 7)
        pre(layout, txt(str(na), x + 25, ty + 11, "right", "#ffffff", shadow=True), layer + 9)
        pre(layout, img("arrow_dark_right_stretch", x + 62, ty + 6, 16, 13), layer + 7)
        pre(layout, img(b, x + 88, ty + 4, 16, 16), layer + 7)
        if nb > 1:
            pre(layout, txt(str(nb), x + 105, ty + 11, "right", "#ffffff", shadow=True), layer + 9)


def trade_exp(layout, node, rect, layer):
    x, y, w, h = rect
    pre(layout, img("experience_bar_empty_blue", x, y, w, h), layer + 1)
    pre(layout, img("experience_bar_full_white", x, y, w, h, clip="left", value=0), layer + 2)
    pre(layout, img("experience_bar_full_blue", x, y, w, h, clip="left", value=0), layer + 3)


def beacon_button(icon=None, state="default", iw=18, ih=18):
    def rule(layout, node, rect, layer):
        x, y = rect[0], rect[1]
        tex = "beacon_button_" + state
        el = btn(x, y, 22, 22, tex)
        if icon:
            el.update(icon=t(icon), iw=iw, ih=ih)
        pre(layout, el, layer + 5)
    return rule


def tab_content(creative):
    """Inhalt von Kreativ-Inventar (Reiter Bau) bzw. Rezeptbuch (Reiter Suche).

    Die Suchzeile gehört laut Layout nur zum Suchreiter; im Kreativmodus gibt
    es dort auch keinen Herstellbar-Schalter.
    """
    def rule(layout, node, rect, layer):
        x, y, w, h = rect
        label = "Bau" if creative else "Alle Anleitungen"
        right = x + (w - 7 if creative else 110)
        pre(layout, txt(label, right, y + 8, "right"), layer + 10)
        if creative:
            sy, cols, rows = y + 23, 17, 7
        else:
            sy, cols, rows = y + 39, 7, 6
            pre(layout, btn(x + 6, y + 19, 104, 16, "edit_box_indent",
                            label="", icon=UI_TEX + "magnifyingGlass", iw=10, ih=10, iconAlign="left"), layer + 10)
            pre(layout, img("craft_toggle_off", x + 112, y + 19, 27, 15), layer + 10)
        scroll_box(layout, x + 6, sy, w - 12, y + 160 - sy, layer + 10)
        for r in range(rows):
            for c in range(cols):
                pre(layout, slot(x + 7 + 18 * c, sy + 1 + 18 * r, 18, "recipe_book_item_bg"), layer + 13)
    return rule


def tab_row(creative):
    """Vier Kategorie-Reiter und der Suchreiter über den linken 146 Pixeln."""
    def rule(layout, node, rect, layer):
        x, y, w, h = rect
        icons = ["icon_recipe_construction", "icon_recipe_equipment", "icon_recipe_item", "icon_recipe_nature"]
        for i, icon in enumerate(icons):
            front = creative and i == 0
            tex = ("TabTopFront" if front else "TabTopBack") + ("LeftMost" if i == 0 else "")
            pre(layout, img(tex, x + 25 * i, y, 25, 27), layer + (6 if front else 0))
            pre(layout, img(icon, x + 25 * i + 4, y + 4, 17, 17, alpha=1 if front else 0.55), layer + 9)
        sx = x + w - 25
        # im Kreativ-Layout ist der Suchreiter nicht der rechteste Reiter
        tex = "TabTopBack" if creative else "TabTopFrontRightMost"
        pre(layout, img(tex, sx, y, 25, 27), layer + (0 if creative else 6))
        pre(layout, img("magnifyingGlass", sx + 4, y + 4, 16, 16), layer + 9)
    return rule


def inventory_toolbar(pressed, creative_button=False):
    """Leiste rechts oben am Inventar; Kreativ-Knopf nur im Kreativmodus."""
    def rule(layout, node, rect, layer):
        x, y = rect[0], rect[1]  # rechte obere Ecke der gesamten Anordnung
        names = (["creative"] if creative_button else []) + ["recipe_book", "inventory"]
        width = 8 + 26 * len(names) + (1 if creative_button else 0) + 3 + 15 + 15 + 6
        left = x - width
        pre(layout, img("toolbar_background", left, y - 23, width, 28), layer - 5)
        cx = left + 8
        for name in names:
            tex = "button_borderless_lightpressed" if name == pressed else "button_borderless_light"
            pre(layout, btn(cx, y - 19, 25, 18, tex, icon=UI_TEX + name + "_icon", iw=19, ih=13), layer + 5)
            cx += 27 if name == "creative" else 26
        cx += 3
        pre(layout, img("how_to_play_button_default_light", cx, y - 18, 15, 15), layer + 5)
        pre(layout, img("close_button_default_light", cx + 15, y - 18, 15, 15), layer + 5)
    return rule


def cartography_side(layout, node, rect, layer):
    x, y = rect[0], rect[1]
    right = x  # Anker: rechte obere Fensterecke
    pre(layout, img("TabRightBackTopMost", right - 4, y, 26, 43), layer - 4)
    pre(layout, img("close_button_default_light", right + 1, y + 4, 15, 15), layer + 5)
    pre(layout, img("how_to_play_button_default_light", right + 1, y + 22, 15, 15), layer + 5)


# ------------------------------------------------------------------ Vorlagen
class Builder:
    def __init__(self, ui, lang):
        self.ui, self.lang = ui, lang
        self.templates = []
        self.used_sources = {}

    def name(self, key, fallback):
        return self.lang.get(key, fallback)

    def layout(self, ref, scope=None, skip=(), custom=None, override=None, screen=(0, 0, 640, 400)):
        layout = Layout(self.ui, self.lang, None, ALWAYS_SKIP | set(skip), custom)
        return layout.run(ref, scope or {}, screen, override)

    def add(self, tid, name, group, source, items, extra=(), window=None):
        """window: (x,y,w,h) des Hauptfensters in Resolver-Koordinaten."""
        if window is None:
            # das rechte/größte Grundfenster ist das Hauptfenster
            panels = [e for e in items if e["kind"] == "image" and "dialog_background_opaque" in e.get("tex", "")
                      and "overlap" not in e.get("tex", "")]
            main = max(panels, key=lambda e: (e["x"], e["w"] * e["h"]))
            window = (main["x"], main["y"], main["w"], main["h"])
        wx, wy, ww, wh = window
        els = convert(items, (wx, wy)) + [dict(e) for e in extra]
        ww, wh = round(ww), round(wh)
        has_inv = any(e["t"] == "text" and e["text"] == "Inventar" for e in els)
        hotbar = any(e["t"] == "slot" and e["y"] == wh - 23 for e in els)
        for e in els:
            if (has_inv or hotbar) and 0 <= e["x"] < ww and e["y"] >= wh - 93 and (
                    e["t"] == "slot" and e["x"] in range(7, ww) or e.get("text") == "Inventar"):
                e["g"] = "inv"
            if e["t"] == "image" and e["x"] == 0 and e["y"] == 0 and e["w"] == ww and e["h"] == wh \
                    and "dialog_background" in e["tex"]:
                e["role"] = "window"
            if e["t"] == "image" and "close_button" in e["tex"] and e["x"] > ww - 40 and 0 <= e["y"] < 20:
                e["a"] = "right"
        self.templates.append(dict(id=tid, name=name, group=group, source=source, w=ww, h=wh, els=els))

    @staticmethod
    def main_panel(items):
        return [e for e in items if e["kind"] == "image" and "dialog_background" in e.get("tex", "")][0]

    def rule_items(self, rule, rect, layer=0):
        """Sonderregel alleine ausführen und als fertige Elemente zurückgeben."""
        tmp = Layout(self.ui, self.lang, None)
        rule(tmp, None, rect, layer)
        tmp.out.sort(key=lambda e: (e["_l"], e["_o"]))
        return convert(tmp.out, (0, 0))

    # -------------------------------------------------- alle Fenster
    def build(self):
        n = self.name

        # --- Inventar & Werkbank
        hide = {"$hide_armor_visible": True}
        for tid, title, variant in (("inventar", "Inventar (Überleben)", "crafting.survival_panel_top_half"),
                                    ("werkbank", n("tile.crafting_table.name", "Werkbank"), "crafting.crafting_panel_top_half")):
            custom = {
                "player_renderer_panel": lambda *a: None,
                "player_bg": self.player_bg,
            }
            # "crafting_table": Symbol des Werkbank-Knopfs, liegt im Spiel nur per Bindung
            # anstelle des Pfeils sichtbar und bleibt in der Vorlage weg
            items = self.layout("crafting.player_inventory", {**hide, "$top_half_variant": variant},
                                skip={"crafting_table"}, custom=custom)
            main = self.main_panel(items)
            bar = self.rule_items(inventory_toolbar("inventory"), (176, 0, 0, 166))
            self.add(tid, title, "Inventar", "ui/inventory_screen.json", items, extra=bar,
                     window=(main["x"], main["y"], 176, 166))

        # --- Rezeptbuch: 146 breit + 4 Falz links neben dem Inventar (recipe_inventory_screen_content)
        items = self.layout("crafting.player_inventory",
                            {"$top_half_variant": "crafting.survival_panel_top_half"},
                            skip={"crafting_table"},
                            custom={"player_renderer_panel": lambda *a: None, "player_bg": self.player_bg})
        main = self.main_panel(items)
        book = [img("dialog_background_opaque", -150, 0, 146, 166)]
        tabs = self.rule_items(tab_row(False), (-150, -23, 146, 23))
        content = self.rule_items(tab_content(False), (-150, 0, 146, 166), 10)
        fold = [img("recipe_back_panel", -8, 3, 12, 160)]
        behind = [p for p in tabs if p["tex"].endswith(("TabTopBack", "TabTopBackLeftMost"))]
        front = [p for p in tabs if p not in behind]
        els = behind + self.rule_items(inventory_toolbar("recipe_book"), (176, 0, 0, 166)) + fold + book + front + content
        self.add("rezeptbuch", "Inventar mit Rezeptbuch", "Inventar", "ui/inventory_screen.json", items,
                 extra=els, window=(main["x"], main["y"], 176, 166))

        # --- Kreativ-Inventar: ein 326 breites Buch ohne Überlebens-Inventar
        hot = [img("dialog_background_opaque_overlap_bottom", 76, 161, 174, 28)]
        hot += [slot(82 + 18 * i, 165) for i in range(9)]
        tabs = self.rule_items(tab_row(True), (0, -23, 146, 23))
        behind = [p for p in tabs if p["tex"].endswith(("TabTopBack", "TabTopBackLeftMost"))]
        front = [p for p in tabs if p not in behind]
        window = [img("dialog_background_opaque", 0, 0, 326, 166, role="window")]
        content = self.rule_items(tab_content(True), (0, 0, 326, 166), 10)
        bar = self.rule_items(inventory_toolbar("creative", True), (326, 0, 0, 166))
        self.templates.append(dict(id="kreativ", name="Kreativ-Inventar", group="Inventar",
                                   source="ui/inventory_screen.json", w=326, h=166,
                                   els=hot + behind + bar + window + front + content))

        # --- Kisten
        chest_like = [("truhe", "container.chest", "Truhe"),
                      ("fass", "container.barrel", "Fass"),
                      ("endertruhe", "container.enderchest", "Endertruhe"),
                      ("shulkerkiste", "container.shulkerbox", "Shulker-Kiste"),
                      ("kupfertruhe", "container.chestCopper", "Kupfertruhe"),
                      ("lore", "container.minecart", "Lore mit Truhe")]
        for tid, key, fb in chest_like:
            title = "Lore mit Truhe" if tid == "lore" else n(key, fb)
            items = self.layout("chest.small_chest_panel", {"$container_title": title, "$localize_title": False})
            self.add(tid, title, "Lager", "ui/chest_screen.json", items)
        for tid, key, fb in (("doppelkiste", "container.chestDouble", "Große Truhe"),
                             ("doppelkupfer", "container.chestDoubleCopper", "Große Kupfertruhe")):
            items = self.layout("chest.large_chest_panel", {"$container_title": n(key, fb)})
            self.add(tid, n(key, fb), "Lager", "ui/chest_screen.json", items)

        # --- Öfen
        for tid, key, fb, file in (("ofen", "tile.furnace.name", "Ofen", "furnace_screen.json"),
                                   ("schmelzofen", "tile.blast_furnace.name", "Schmelzofen", "blast_furnace_screen.json"),
                                   ("raeucherofen", "tile.smoker.name", "Räucherofen", "smoker_screen.json")):
            items = self.layout("furnace.right_panel", {"$container_title": n(key, fb)})
            self.add(tid, n(key, fb), "Verarbeiten", " + ".join(dict.fromkeys(["ui/" + file, "ui/furnace_screen.json"])), items,
                     extra=self.rule_items(inventory_toolbar("inventory"), (176, 0, 0, 166)))

        # --- Brauen, Amboss, Schleifstein
        items = self.layout("brewing_stand.brewing_stand_panel", {"$container_title": n("container.brewing", "Braustand")})
        self.add("braustand", n("container.brewing", "Braustand"), "Verarbeiten", "ui/brewing_stand_screen.json", items)

        items = self.layout("anvil.anvil_panel", skip={"cost_label_0", "cost_label_1", "cross_out_icon"})
        self.add("amboss", "Amboss", "Werkzeug", "ui/anvil_screen.json", items)

        items = self.layout("grindstone.grindstone_panel", skip={"cross_out_icon"})
        self.add("schleifstein", "Schleifstein", "Werkzeug", "ui/grindstone_screen.json", items)

        # --- Schmiedetisch (neu + alt)
        items = self.layout("smithing_table_2.smithing_table_panel",
                            skip={"cross_out_icon", "armors", "ingot", "result_item_preview"},
                            custom={"toolbar_anchor": self.smith_toolbar})
        self.add("schmiedetisch", "Schmiedetisch", "Werkzeug", "ui/smithing_table_2_screen.json", items)
        items = self.layout("smithing_table.smithing_table_panel", skip={"cross_out_icon"})
        self.add("schmiedetisch_alt", "Schmiedetisch (alt)", "Werkzeug", "ui/smithing_table_screen.json", items)

        # --- Verzauberungstisch: leer und mit Angeboten
        for tid, title, active in (("verzauberungstisch", "Verzauberungstisch", False),
                                   ("verzauberungstisch_aktiv", "Verzauberungstisch (Angebote)", True)):
            skip = {"dust_panel", "unselectable_button", "selectable_button"}
            items = self.layout("enchanting.enchanting_panel",
                                {"$container_title": n("container.enchant", "Verzaubern")}, skip=skip,
                                custom={"enchanting_book_panel": lambda *a: None})
            extra = []
            if active:
                els = convert(items, (0, 0))
                back = sorted([e for e in els if e.get("tex", "").endswith("enchanting_dark_background")], key=lambda e: e["y"])
                base = [e for e in items if e["kind"] == "image" and "dialog_background" in e["tex"]][0]
                for i, b in enumerate(back):
                    x, y = b["x"] - round(base["x"]), b["y"] - round(base["y"])
                    on = i < 2
                    if on:
                        extra.append(img("enchanting_active_background", x, y, b["w"], b["h"]))
                    extra.append(img("dust_%sselectable_%d" % ("" if on else "un", i + 1), x + 3, y + (b["h"] - 11) // 2, 13, 11))
                    runes = ["klaatu berata", "nikto fiolum", "xyzzy lumen"][i]
                    extra.append(txt(runes, x + 18, y + 4, "left", "#8a5f5c" if on else "#685e4a", font="rune"))
                    extra.append(txt(str([3, 9, 30][i]), x + b["w"] - 2, y + b["h"] - 10, "right",
                                     "#80ff20" if on else "#8a5f5c", shadow=True))
            self.add(tid, title, "Werkzeug", "ui/enchanting_screen.json", items, extra=extra)

        # --- Steinsäge & Webstuhl (Liste links, Fenster rechts)
        for tid, ns, title, src, hb in (("steinsaege", "stonecutter", "Steinsäge", "stonecutter_screen.json", False),
                                        ("webstuhl", "loom", "Webstuhl", "loom_screen.json", True)):
            items = self.layout(ns + "." + ns + "_panel", skip={"result_banner_renderer", "result_banner_outline"},
                                custom={"scroll_panel": book_scroll, "toolbar_anchor": toolbar_rule(hb)})
            self.add(tid, title, "Werkzeug", "ui/" + src, items)

        # --- Kartentisch
        items = self.layout("cartography.cartography_panel",
                            skip={"copy_map", "rename_map", "map", "locator_map", "zoom_map", "lock_map",
                                  "output_description_label", "tab_close_and_help_button"})
        main = [e for e in items if e["kind"] == "image" and "dialog_background" in e["tex"]][0]
        tmp = Layout(self.ui, self.lang, None)
        cartography_side(tmp, None, (main["w"], 0, 0, 0), 0)
        side = convert(tmp.out, (0, 0))
        self.add("kartentisch", "Kartentisch", "Werkzeug", "ui/cartography_screen.json", items, extra=side)

        # --- Redstone
        for tid, screen, key, fb in (("trichter", "hopper", "container.hopper", "Gegenstandstrichter"),
                                     ("werfer", "dispenser", "container.dispenser", "Werfer"),
                                     ("spender", "dropper", "container.dropper", "Spender"),
                                     ("werker", "crafter", "container.crafter", "Werker")):
            props, _ = self.ui.definition("redstone", screen + "_screen")
            scope = dict(props["variables"][0])
            scope.pop("requires")
            scope["$container_title"] = n(key, fb)
            panel = scope.pop("$screen_content")
            skip = {"disabled_slot_%d_button" % i for i in range(9)}
            items = self.layout(panel, scope, skip=skip, custom={"crafter_output": self.crafter_output,
                                                                 "redstone_wire_line": self.wire})
            self.add(tid, n(key, fb), "Redstone", "ui/redstone_screen.json", items)

        # --- Leuchtfeuer
        custom = {
            "speed_panel": beacon_button("speed_effect"), "haste_panel": beacon_button("haste_effect"),
            "resist_panel": beacon_button("resistance_effect"), "jump_panel": beacon_button("jump_boost_effect"),
            "strength_panel": beacon_button("strength_effect"),
            "regen_panel": beacon_button("regeneration_effect", "locked"),
            "extra_panel": beacon_button("speed_effect", "locked"),
            "confirm_panel": beacon_button("confirm", "locked", 14, 12),
            "cancel_panel": beacon_button("cancel", "default", 13, 13),
        }
        for tag, tex in (("netherite", "netherite_ingot"), ("emerald", "emerald"), ("diamond", "diamond"),
                         ("gold", "gold_ingot"), ("iron", "iron_ingot")):
            custom[tag] = item_rule("textures/items/" + tex)
        items = self.layout("beacon.beacon_panel", custom=custom)
        self.add("leuchtfeuer", n("container.beacon", "Leuchtfeuer"), "Sonstiges", "ui/beacon_screen.json", items)

        # --- Händler
        items = self.layout("trade2.screen_panel", {"$second_item_slot_ignored": False},
                            skip={"trade_details_1_button", "trade_details_2_button", "trade_details_1_factory_holder"},
                            custom={"trade_scroll_panel": trade_list, "exp_progress_bar": trade_exp,
                                    "toolbar_anchor": toolbar_rule(False),
                                    "trade_button_holder": lambda *a: None,
                                    "how_to_play_button_holder": lambda *a: None,
                                    "villager_name_label": self.villager_name})
        main = max((e for e in items if e["kind"] == "image" and "dialog_background" in e["tex"]), key=lambda e: e["x"])
        mx, my = round(main["x"]), round(main["y"])
        extra = [btn(176 - 7 - 17 - 48 - 1, 45, 48, 18, label="Handeln", labelColor="#4c4c4c"),
                 btn(176 - 7 - 18, 45, 18, 18, label="?", labelColor="#4c4c4c")]
        self.add("haendler", "Händler", "Sonstiges", "ui/trade_2_screen.json", items, extra=extra)

        items = self.layout("trade.trade_panel", {"$villager_name": "Dorfbewohner"}, custom={"purchase_grid": self.old_trade})
        self.add("haendler_alt", "Händler (alt)", "Sonstiges", "ui/trade_screen.json", items)

        # --- Reittiere
        overlays = {"saddle", "horse_armor_0", "horse_armor_1", "carpet_0", "carpet_1",
                    "nautilus_armor_0", "nautilus_armor_1"}
        for tid, title, equip, cols, keep in (
                ("pferd", "Pferd", 2, 0, {"saddle", "horse_armor_1"}),
                ("esel", "Esel mit Truhe", 1, 5, {"saddle"}),
                ("lama", "Lama mit Truhe", 1, 3, {"carpet_0"}),
                ("nautilus", "Nautilus", 2, 0, {"saddle", "nautilus_armor_1"})):
            custom = {"equip_grid": equip_rule(equip), "inv_grid": inv_rule(cols),
                      "horse_renderer": self.horse_box}
            # inv_bg_panel ist an #is_chested gebunden; bei schmaleren Gittern unten nachgebaut
            skip = (overlays - keep) | {"inv_bg_panel"}
            items = self.layout("horse.horse_panel", {"$container_title": title, "$localize_title": False},
                                skip=skip, custom=custom)
            if cols:  # freies Feld hinter einem schmaleren Gitter
                main = [e for e in items if e["kind"] == "image" and "dialog_background" in e["tex"]][0]
                if cols < 5:
                    tmp = Layout(self.ui, self.lang, None)
                    pre(tmp, img("cell_image", main["x"] + 79 + 18 * cols, main["y"] + 18, 90 - 18 * cols, 54), 1)
                    items = items + tmp.out
                    items.sort(key=lambda e: e["_l"])
            self.add(tid, title, "Reittiere", "ui/horse_screen.json", items)
        return self.templates

    # -------------------------------------------------- Regeln mit Bezug auf self
    def player_bg(self, layout, node, rect, layer):
        layer += node.get("layer", 0) or 0
        layout.image(node, rect, layer)
        pre(layout, dict(t="preview", kind="player", x=rect[0] + 10, y=rect[1] + 3, w=32, h=64), layer + 8)
        for c in layout.children(node):
            if c.name == "hide_armor_control":
                pre(layout, img("icon_armor", rect[0] + 2, rect[1] + rect[3] - 14, 9, 13), layer + 9)

    def smith_toolbar(self, layout, node, rect, layer):
        x, y, w, h = rect
        close_row(layout, x + w, y - 2, layer, True)

    def crafter_output(self, layout, node, rect, layer):
        x, y = rect[0], rect[1]
        pre(layout, img("crafter_item_border", x - 4, y - 4, 26, 26), layer + 1)

    def wire(self, layout, node, rect, layer):
        pre(layout, img("redstone_arrow_unpowered", rect[0], rect[1], 16, 16), layer + 3)

    def villager_name(self, layout, node, rect, layer):
        pre(layout, txt("Dorfbewohner", rect[0] + rect[2] / 2, rect[1], "center"), layer + 2)

    def old_trade(self, layout, node, rect, layer):
        """purchase_grid: 4 Spalten, je 26er-Feld, 8 Abstand, 26er-Feld."""
        x, y, w, h = rect
        cell = w / 4
        for i in range(4):
            cx = x + cell * i + (cell - 26) / 2
            if i == 2:  # Pfeilspalte oben und unten
                for row in (0, 34):
                    pre(layout, img("arrow_large", cx + 2, y + row + 5.5, 22, 15, tint="#808080"), layer + 2)
                continue
            # obere Zeile: Vorschau des Angebots (nur Item, kein Feld)
            item = ("wheat", "book_normal", None, "emerald")[i]
            pre(layout, img("textures/items/" + item, cx + 5, y + 5, 16, 16), layer + 2)
            if i == 3:
                pre(layout, slot(cx, y + 34, 26), layer + 2)
            else:
                pre(layout, slot(cx + 4, y + 38, 18), layer + 2)

    def horse_box(self, layout, node, rect, layer):
        x, y, w, h = rect
        pre(layout, img("pocket_button_pressed", x, y, w, h), layer + 3)
