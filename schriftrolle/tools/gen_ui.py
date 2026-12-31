#!/usr/bin/env python3
"""Erzeugt die Teile der JSON-UI, die 54-mal vorkommen (Fach-Plätze), als ui/raster.json.

Plätze: 9 x 6 zu je 18 Pixeln. Platz i = Behälter-Slot i = Knopf i im Setz-Bildschirm.
"""
import json
from pathlib import Path

ZIEL = Path(__file__).resolve().parent.parent / "addon/RP/ui/raster.json"
INK = [0.23, 0.15, 0.06]
PFAD = "textures/ui/schriftrolle/"
H, OBEN = 256, 32           # Höhe der Rolle und Oberkante des Rasters in beiden Bildschirmen


def lage(i):
    return {"anchor_from": "top_left", "anchor_to": "top_left", "offset": [i % 9 * 18, i // 9 * 18]}


def feld_bild():
    def bild(textur, wert):
        return {"type": "image", "texture": textur if textur.startswith("$") else PFAD + textur, "layer": 1, "bindings": [
            {"binding_type": "collection", "binding_collection_name": "form_buttons", "binding_name": "#form_button_text"},
            {"binding_type": "view", "source_property_name": f"(#form_button_text = '{wert}')", "target_property_name": "#visible"}]}
    return {"type": "panel", "size": [18, 18], "controls": [
        {"leer": bild("feld_leer", "leer")}, {"fach": bild("$fach_textur", "fach")}, {"voll": bild("fach_gewaehlt", "voll")}]}


def klick(name, groesse, bilder):
    return {"type": "button", "size": groesse, "default_control": "default", "hover_control": "hover",
            "pressed_control": "pressed", "sound_name": "random.click",
            "button_mappings": [
                {"from_button_id": "button.menu_select", "to_button_id": "button.form_button_click", "mapping_type": "pressed"},
                {"from_button_id": "button.menu_ok", "to_button_id": "button.form_button_click", "mapping_type": "focused"}],
            "bindings": [{"binding_type": "collection_details", "binding_collection_name": "form_buttons"}],
            "controls": bilder}


def fertig_bild(textur):
    return {"type": "image", "texture": f"textures/ui/schriftrolle/{textur}", "controls": [
        {"text": {"type": "label", "text": "Fertig", "localize": False, "color": [1.0, 0.93, 0.72], "shadow": True, "layer": 3}}]}


def text(inhalt, y, **mehr):
    return {"type": "label", "text": inhalt, "localize": False, "color": INK, "layer": 6,
            "anchor_from": "top_middle", "anchor_to": "top_middle", "offset": [0, y], **mehr}


def build():
    ui = {"namespace": "schriftrolle_raster"}

    # ---------- Truhen-Bildschirm: nur Plätze, deren Marke im Namen des Fachs steht
    ui["plaetze"] = {"type": "panel", "size": [162, 108], "collection_name": "container_items", "layer": 6,
                     "anchor_from": "top_middle", "anchor_to": "top_middle", "offset": [0, OBEN],
                     "controls": [{f"platz{i}@schriftrolle.fach_truhe": {
                         "collection_index": i, **lage(i),
                         "ignored": f"(($container_title - '§l§{i % 9}§{i // 9}') = $container_title)"}} for i in range(54)]}

    # ---------- Setz-Bildschirm (ActionForm): 54 Plätze + Fertig
    ui["feld_bild"] = feld_bild()
    ui["feld"] = klick("feld", [18, 18], [
        {"default@schriftrolle_raster.feld_bild": {"$fach_textur": PFAD + "fach"}},
        {"hover@schriftrolle_raster.feld_bild": {"$fach_textur": PFAD + "fach_hover"}},
        {"pressed@schriftrolle_raster.feld_bild": {"$fach_textur": PFAD + "fach_hover"}}])
    ui["felder"] = {"type": "panel", "size": [162, 108], "collection_name": "form_buttons", "layer": 6,
                    "anchor_from": "top_middle", "anchor_to": "top_middle", "offset": [0, OBEN],
                    "controls": [{f"feld{i}@schriftrolle_raster.feld": {"collection_index": i, **lage(i)}} for i in range(54)]}
    ui["fertig"] = klick("fertig", [100, 20], [{n: fertig_bild(t)} for n, t in
                                               (("default", "knopf"), ("hover", "knopf_hover"), ("pressed", "knopf_gedrueckt"))])
    ui["fertig_platz"] = {"type": "panel", "size": [100, 20], "collection_name": "form_buttons", "layer": 8,
                          "anchor_from": "top_middle", "anchor_to": "top_middle", "offset": [0, 190],
                          "controls": [{"knopf@schriftrolle_raster.fertig": {"collection_index": 54}}]}
    ui["setzen"] = {"type": "input_panel", "size": [207, H], "layer": 2, "controls": [
        {"blatt@schriftrolle.blatt": {}},
        {"felder@schriftrolle_raster.felder": {}},
        {"anzahl": text("#form_text", 148, bindings=[{"binding_name": "#form_text"}])},
        {"hilfe1": text("Tippen: Fach setzen", 162)},
        {"hilfe2": text("oder entfernen", 174)},
        {"fertig@schriftrolle_raster.fertig_platz": {}},
        {"schliessen@schriftrolle.schliessen": {"offset": [-19, 13]}}]}

    ZIEL.write_text(json.dumps(ui, indent=1, ensure_ascii=False) + "\n", "utf-8")
    print("gebaut:", ZIEL.relative_to(ZIEL.parents[3]))


if __name__ == "__main__":
    build()
