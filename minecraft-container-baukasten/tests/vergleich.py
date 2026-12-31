"""Vergleich der eingebauten Vorlagen mit den Originaldaten.

Aufruf: python3 -I vergleich.py index.html /pfad/bedrock-samples

Geprüft wird, was sich ohne laufendes Spiel prüfen lässt:
  1. jede eingebettete Textur ist bytegleich mit der Datei aus dem Paket,
  2. jede Vorlage hat die Slot-Anzahl des Vanilla-Containers,
  3. Spielerinventar und Schnellleiste liegen im 18er-Raster an derselben Stelle.
"""
import base64
import json
import os
import sys

# Slots ohne Spielerinventar (27) und Schnellleiste (9)
SLOTS = {
    "inventar": 4 + 1 + 4 + 1, "werkbank": 9 + 1, "rezeptbuch": 4 + 1 + 4 + 1 + 7 * 6,
    "truhe": 27, "fass": 27, "endertruhe": 27, "shulkerkiste": 27, "kupfertruhe": 27, "lore": 27,
    "doppelkiste": 54, "doppelkupfer": 54, "ofen": 3, "schmelzofen": 3, "raeucherofen": 3,
    "braustand": 5, "amboss": 3, "schleifstein": 3, "schmiedetisch": 4, "schmiedetisch_alt": 3,
    "verzauberungstisch": 2, "verzauberungstisch_aktiv": 2, "steinsaege": 2, "webstuhl": 4,
    "kartentisch": 3, "trichter": 5, "werfer": 9, "spender": 9, "werker": 9, "leuchtfeuer": 1,
    "haendler": 3, "haendler_alt": 3, "pferd": 2, "esel": 1 + 15, "lama": 1 + 9, "nautilus": 2,
}


def main(html, pack):
    text = open(html, encoding="utf-8").read()
    data = json.JSONDecoder().raw_decode(text, text.index("{", text.index("DATA = {")))[0]
    pack = os.path.join(pack, "resource_pack")
    errors = []

    for key, tex in data["tex"].items():
        with open(os.path.join(pack, key + ".png"), "rb") as f:
            if base64.b64decode(tex["u"].split(",", 1)[1]) != f.read():
                errors.append("Textur weicht ab: " + key)
    print("Texturen bytegleich geprüft:", len(data["tex"]))

    print("\n%-26s %9s %6s %s" % ("Vorlage", "Fenster", "Slots", "Inventar-Raster"))
    for t in data["templates"]:
        slots = [(e["x"], e["y"]) for e in t["els"] if e["t"] == "slot"]
        w, h = t["w"], t["h"]
        if t["id"] == "kreativ":
            book = sum(1 for e in t["els"] if e.get("tex", "").endswith("recipe_book_item_bg"))
            ok = len(slots) == 17 * 7 + 9 and book == 17 * 7
            grid = "entfällt (nur Schnellleiste)"
        else:
            own = 27 + 9
            ok = len(slots) == SLOTS[t["id"]] + own
            # Beacon zentriert das Inventar, alle anderen Fenster beginnen links bei 7
            left = min(x for x, y in slots if y == h - 23)
            rows = sorted({y for x, y in slots if h - 90 < y < h - 23 and x >= left})
            top = rows[0] if rows else -1
            want = {(left + 18 * c, h - 23) for c in range(9)}
            want |= {(left + 18 * c, top + 18 * r) for r in range(3) for c in range(9)}
            missing = want - set(slots)
            grid = "links %d, oben %d, Leiste %d" % (left, h - top, 23) if not missing else "FEHLT %d" % len(missing)
            ok = ok and not missing
        if not ok:
            errors.append("%s: %d Slots, erwartet %s; %s" % (t["id"], len(slots), SLOTS.get(t["id"], "?"), grid))
        print("%-26s %4dx%-4d %6d %s%s" % (t["id"], w, h, len(slots), grid, "" if ok else "   <-- FEHLER"))

    missing = set(SLOTS) | {"kreativ"}
    missing -= {t["id"] for t in data["templates"]}
    if missing:
        errors.append("Vorlagen fehlen: " + ", ".join(sorted(missing)))
    print("\nVorlagen:", len(data["templates"]), "  Abweichungen:", len(errors))
    for e in errors:
        print("FEHLER ", e)
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1], sys.argv[2]))
