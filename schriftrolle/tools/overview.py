#!/usr/bin/env python3
"""Übersichts-PNG. Aufruf: overview.py <browser-bilder> <packlab-ordner> <ziel.png>
<packlab-ordner> enthält ui_form/, ui_truhe/ und shot/ aus PackLab."""
import sys
from pathlib import Path
from PIL import Image

sys.path.insert(0, str(Path(__file__).parent))
import pixelfont as pf

WURZEL = Path(__file__).resolve().parent.parent
TEX = WURZEL / "texturen"
WEB, LAB, ZIEL = (Path(a) for a in sys.argv[1:4])

B, RAND = 1760, 36
HG, PANEL = (30, 23, 17), (48, 37, 27)
HELL, MATT = (253, 241, 204), (203, 174, 116)


def lade(p):
    return Image.open(p).convert("RGBA")


def mal(b, n):
    return b.resize((b.width * n, b.height * n), Image.NEAREST)


def breite(b, w):
    return b.resize((w, round(b.height * w / b.width)), Image.LANCZOS)


blatt = Image.new("RGBA", (B, 5200), HG + (255,))


def text(x, y, t, farbe=HELL, s=2):
    assert x + pf.width(t) * s <= B, t
    pf.draw(blatt, x, y, t, farbe, s)


def kopf(y, t, unter=""):
    blatt.paste(PANEL + (255,), (0, y, B, y + 58))
    text(RAND, y + 17, t, HELL, 3)
    if unter:
        text(RAND + pf.width(t) * 3 + 30, y + 24, unter, MATT, 2)
    return y + 82


def reihe(y, teile, abstand=40, x=RAND):
    """teile = [(bild, beschriftung)] nebeneinander, unten beschriftet."""
    h = max(b.height for b, _ in teile)
    for b, name in teile:
        blatt.alpha_composite(b, (x, y))
        text(x, y + h + 10, name, MATT)
        x += max(b.width, pf.width(name) * 2) + abstand
        assert x - abstand <= B, name
    return y + h + 52


text(RAND, 26, "Schriftrolle 0.0.6 preview", HELL, 6)
text(RAND, 96, "Item: deine Vorlage. Alles andere per Code gezeichnet. Im Spiel ungetestet.", MATT, 3)
y = 150

# 1 Item
y = kopf(y, "1  Item (neu)", "deine 16x16-Vorlage, unverändert übernommen")
item = lade(TEX / "item/schriftrolle.png")
y = reihe(y, [(breite(lade(TEX / "item/schriftrolle_vorschau.png"), 420), "groß und 1- bis 4-fach"),
              (breite(lade(TEX / "item/pack_icon.png"), 256), "Pack-Icon 256x256"),
              (breite(lade(LAB / "shot/item-schriftrolle.png"), 440), "in der Hand (PackLab)")])

# 2 große Rolle + UI-Teile
y = kopf(y, "2  Große Rolle und Bedienteile", "207x320 (Hochformat), ohne Zeilenlinien")
oben = y
gross = mal(lade(TEX / "rolle/schriftrolle_gross.png"), 2)
blatt.alpha_composite(gross, (RAND, y))
text(RAND, y + gross.height + 10, "schriftrolle_gross.png, 2-fach", MATT)
x0 = RAND + gross.width + 60


def ui(n):
    return mal(lade(TEX / f"ui/{n}.png"), 6)


uy = reihe(oben, [(ui("fach"), "Fach"), (ui("fach_hover"), "Zeiger"), (ui("fach_gewaehlt"), "gewählt/belegt"),
                  (ui("feld_leer"), "freier Platz")], 60, x0)
uy = reihe(uy + 10, [(ui("knopf"), "Knopf"), (ui("knopf_hover"), "Zeiger"), (ui("knopf_gedrueckt"), "gedrückt"),
                     (ui("schliessen"), "Schließen"), (ui("schliessen_hover"), "Zeiger"),
                     (ui("schliessen_gedrueckt"), "gedrückt")], 36, x0)
uy = reihe(uy + 10, [(ui("haken_aus"), "Haken aus"), (ui("haken_an"), "Haken an"),
                     (ui("leiste_bahn"), "Leiste"), (ui("leiste_griff"), "Griff")], 46, x0)
uy = reihe(uy + 10, [(lade(TEX / f"rolle/rolle_{n}.png"), f"rolle_{n}") for n in ("oben", "mitte", "unten")], 40, x0)
y = max(oben + gross.height + 52, uy) + 10

y = reihe(y, [(breite(lade(LAB / "shot/entity-rollenfach.png"), 440), "schwebendes Rollenfach (PackLab), Band jetzt braun")])

# 3 Animation
y = kopf(y, "3  Ausrollen", "16 Einzelbilder, dazu Streifen, 4x4-Sheet, GIF und Flipbook-JSON")
for zeile in range(2):
    y = reihe(y, [(lade(TEX / f"animation/frame_{i:02d}.png"), f"Bild {i}")
                  for i in range(zeile * 8, zeile * 8 + 8)], 6, (B - 8 * 207 - 7 * 6) // 2)

# 4 Vorschau
y = kopf(y, "4  Offline-Vorschau index.html: Fächer einzeln setzen", "echte Browser-Bilder (Chromium, Touch nachgestellt)")
w = (B - 2 * RAND - 3 * 24) // 4
for bilder in ((("1-text", "schreiben, Blatt ohne Linien"), ("2-setzen", "Fächer einzeln setzen"),
                ("3-faecher", "Gegenstände hinein"), ("3b-umfluss", "Text weicht den Fächern aus")),):
    y = reihe(y, [(breite(lade(WEB / f"ipad-hoch-{n}.png"), w), t) for n, t in bilder], 24)
y = reihe(y, [(breite(lade(WEB / f"ipad-hoch-{n}.png"), w), t) for n, t in
              (("0-rollt", "rollt aus"), ("5-viele", "beliebig viele (hier 72)"), ("4-zu", "eingerollt"))], 24)

# 5 Spiel-UI
y = kopf(y, "5  Spiel-Oberfläche (JSON-UI)", "PackLab-Nachbau des Spiels, NICHT im echten Spiel getestet")
w = (B - 2 * RAND - 24) // 2
y = reihe(y, [(breite(lade(LAB / "ui_form/ui-formular.png"), w), "Benutzen: schreiben und speichern"),
              (breite(lade(LAB / "ui_setzen/ui-formular.png"), w), "Fächer setzen: Platz antippen (54 Plätze)")], 24)
y = reihe(y, [(breite(lade(LAB / "ui_truhe/ui-doppeltruhe.png"), w), "Schleichen + Benutzen, Rolle antippen: nur gesetzte Fächer"),
              (breite(lade(LAB / "ui_truhe/ui-truhe-handy.png"), w), "Handy-Maße")], 24)

blatt.crop((0, 0, B, y + 10)).convert("RGB").save(ZIEL, optimize=True)
print("gebaut:", ZIEL, B, y + 10)
