"""Kuratierte SVG-Aufgaben (Deutsch + Englisch) für das Chat-Training.

Inhalt: Icons, Grundformen, Pfade, Verläufe, Muster, clipPath/mask, Text, Gruppen und
Transformationen, use/symbol/defs, Filter, Illustrationen, Logos, Diagramme, Animationen,
Einbettung in HTML, Barrierefreiheit, Erklärfragen und Fehlersuche.

Aufbau einer Aufgabe (wie in kern.shell_basics):
- 3-5 deutsche und 3-5 englische Fragen, die das gewünschte Ergebnis eindeutig nennen,
- genau eine Antwort pro Sprache: Code im ```svg-Block (Einbettung: ```html, ```css oder
  ```javascript), danach 1-3 Sätze Erklärung; bei Erklärfragen steht die kurze Erklärung
  vor dem Beispiel, bei der Fehlersuche erst die Ursache, dann der korrigierte Code,
- optional Nachfragen mit eigener, ebenfalls korrekter Antwort.

Jedes vollständige SVG beginnt mit <svg xmlns="http://www.w3.org/2000/svg" viewBox="...">.
Sprachabhängige Stellen im Code (sichtbarer Text, <title>, Dateinamen) stehen als
«deutsch§englisch» und werden pro Sprache aufgelöst; IDs und Klassen sind englisch.

Geprüft wird alles in tests/test_svg_basics.py: wohlgeformtes XML, gültige Pfaddaten und
Verweise, Darstellung jedes SVG in Chromium (nicht leer, Inhalt innerhalb der viewBox,
currentColor in hellem und dunklem Farbschema, Animationen bewegen sich).
"""
from __future__ import annotations

import random
import re
import textwrap
from dataclasses import dataclass
from typing import Dict, List, Sequence, Tuple

SOURCE = "svg_basics"
FOLLOW_SHARE = 0.10    # Anteil der Gespräche mit einer Nachfrage als zweitem Nutzerzug

_MARK = re.compile(r"«([^«»§]*)§([^«»§]*)»")

Block = Tuple[str, str]   # (Sprache des Code-Blocks, Code)


def _lang(text: str, lang: str) -> str:
    """Ersetzt «deutsch§englisch» durch die Seite der gewünschten Sprache."""
    return _MARK.sub(lambda m: m.group(1 if lang == "de" else 2), text)


def _code(s: str) -> str:
    return textwrap.dedent(s).strip("\n")


def S(code: str) -> Block:
    """```svg-Block."""
    return ("svg", _code(code))


def HT(code: str) -> Block:
    """```html-Block."""
    return ("html", _code(code))


def CS(code: str) -> Block:
    """```css-Block."""
    return ("css", _code(code))


def JS(code: str) -> Block:
    """```javascript-Block."""
    return ("javascript", _code(code))


def SH(code: str) -> Block:
    """```bash-Block."""
    return ("bash", _code(code))


def _blocks(b) -> List[Block]:
    if isinstance(b, tuple) and len(b) == 2 and isinstance(b[0], str):
        return [b]
    return list(b)


def _answer(blocks: Sequence[Block], expl: str, lang: str, pre: str = "") -> str:
    parts: List[str] = []
    if pre:
        parts.append(pre.strip())
    for tag, code in blocks:
        parts.append(f"```{tag}\n{_lang(code, lang)}\n```")
    if expl:
        parts.append(expl.strip())
    return "\n\n".join(parts)


@dataclass(frozen=True)
class FollowUp:
    """Nachfrage zu einer Aufgabe ("Und wie ändere ich die Farbe?") mit fertiger Antwort je Sprache."""
    q_de: str
    q_en: str
    a_de: str
    a_en: str

    def question(self, lang: str) -> str:
        return self.q_de if lang == "de" else self.q_en

    def answer(self, lang: str) -> str:
        return self.a_de if lang == "de" else self.a_en


@dataclass(frozen=True)
class Task:
    """Eine SVG-Aufgabe: Frage-Varianten und je eine korrekte Antwort pro Sprache.

    kind: "icon", "grafik", "einbettung", "erklaerung" oder "fehler".
    bug/bug_code: nur bei der Fehlersuche; wie sich der Fehler im Code der Frage zeigt
    ("leer" = nichts sichtbar, "xml" = kein gültiges XML, "ns" = kein SVG-Namensraum,
    "anders" = sichtbar, aber falsch) und dieser Code je Sprache."""
    id: str
    kind: str
    category: str
    q_de: Tuple[str, ...]
    q_en: Tuple[str, ...]
    a_de: str
    a_en: str
    follow: Tuple[FollowUp, ...] = ()
    bug: str = ""
    bug_code: Tuple[str, str] = ("", "")

    def questions(self, lang: str) -> Tuple[str, ...]:
        return self.q_de if lang == "de" else self.q_en

    def answer(self, lang: str) -> str:
        return self.a_de if lang == "de" else self.a_en


_TASKS: List[Task] = []
_CAT = ["allgemein"]


def _kat(name: str) -> None:
    """Setzt die Kategorie für die folgenden Aufgaben."""
    _CAT[0] = name


def _add(kind: str, tid: str, q_de: Sequence[str], q_en: Sequence[str], blocks, de: str, en: str, *,
         pre: Tuple[str, str] = ("", ""), follow: Sequence[Tuple] = (), bug: str = "",
         bug_code: Tuple[str, str] = ("", "")) -> None:
    blocks = _blocks(blocks)
    fus = tuple(FollowUp(fq_de, fq_en, _answer(_blocks(fb), fde, "de"), _answer(_blocks(fb), fen, "en"))
                for fq_de, fq_en, fb, fde, fen in follow)
    _TASKS.append(Task(tid, kind, _CAT[0], tuple(q_de), tuple(q_en),
                       _answer(blocks, de, "de", pre[0]), _answer(blocks, en, "en", pre[1]), fus, bug, bug_code))


# ---------------------------------------------------------------------------- allgemeine Nachfragen
# Passen zu jeder Aufgabe der jeweiligen Art und sind deshalb immer korrekt.
F_ICON = (
    ("Wie ändere ich die Farbe des Icons?", "How do I change the icon's color?",
     CS("""
        .icon {
          color: #2563eb;
        }
        """),
     "Das Icon zeichnet mit `currentColor` und übernimmt deshalb die Textfarbe (`color`) seiner Umgebung. Gib dem "
     "`<svg>` die Klasse `icon` oder setze `color` auf den Button oder Link, in dem es steckt; das wirkt, wenn das "
     "SVG direkt im HTML steht.",
     "The icon draws with `currentColor`, so it takes on the text color (`color`) of its surroundings. Give the "
     "`<svg>` the class `icon` or set `color` on the button or link that contains it; this works when the SVG is "
     "placed directly in the HTML."),
    ("Wie mache ich das Icon größer?", "How do I make the icon bigger?",
     CS("""
        .icon {
          width: 48px;
          height: 48px;
        }
        """),
     "CSS-Breite und -Höhe überschreiben die Attribute `width` und `height`, und dank `viewBox=\"0 0 24 24\"` wird "
     "die Zeichnung verlustfrei mitskaliert. Die Strichstärke wächst dabei im gleichen Verhältnis mit.",
     "CSS width and height override the `width` and `height` attributes, and thanks to `viewBox=\"0 0 24 24\"` the "
     "drawing scales without any loss of quality. The stroke width grows in the same proportion."),
)

F_EINBINDEN = (
    "Wie binde ich die Grafik in meine Webseite ein?", "How do I put this graphic on my web page?",
    HT('<img src="«grafik§graphic».svg" alt="«Kurze Beschreibung der Grafik§Short description of the graphic»">'),
    "Speichere den Code als Datei, z. B. `grafik.svg`, und binde sie wie ein Foto mit `<img>` ein; der `alt`-Text "
    "beschreibt die Grafik für Screenreader. Alternativ fügst du das `<svg>`-Element direkt in den HTML-Code ein, "
    "dann kannst du es auch mit CSS gestalten.",
    "Save the code as a file, e.g. `graphic.svg`, and include it like a photo with `<img>`; the `alt` text "
    "describes the graphic for screen readers. Alternatively, paste the `<svg>` element straight into your HTML, "
    "which also lets you style it with CSS.")

F_PNG = (
    "Wie wandle ich die SVG in ein PNG um?", "How do I convert the SVG to a PNG?",
    SH("rsvg-convert -z 4 -o «grafik§graphic».png «grafik§graphic».svg"),
    "`rsvg-convert` gehört zu librsvg (unter Debian und Ubuntu im Paket `librsvg2-bin`); `-z 4` rendert die Grafik "
    "viermal so groß wie ihre `width` und `height`, `-o` legt die Ausgabedatei fest. Mit Inkscape geht es ebenso: "
    "`inkscape grafik.svg --export-type=png --export-width=800`.",
    "`rsvg-convert` is part of librsvg (on Debian and Ubuntu in the package `librsvg2-bin`); `-z 4` renders the "
    "graphic at four times its `width` and `height`, and `-o` sets the output file. Inkscape works too: "
    "`inkscape graphic.svg --export-type=png --export-width=800`.")

F_ANIM = (
    ("Läuft die Animation auch, wenn ich die SVG mit <img> einbinde?",
     "Does the animation still run if I embed the SVG with <img>?",
     HT('<img src="«animation§animation».svg" alt="«Animierte Grafik§Animated graphic»">'),
     "Ja, SMIL- und CSS-Animationen innerhalb der SVG-Datei laufen auch in einem `<img>`. Nur Interaktion wie "
     "`:hover` und JavaScript im SVG funktionieren dort nicht; dafür musst du das SVG direkt ins HTML einfügen.",
     "Yes, SMIL and CSS animations inside the SVG file also run in an `<img>`. Only interaction such as `:hover` "
     "and JavaScript inside the SVG don't work there; for that you have to paste the SVG directly into the HTML."),
)
F_GRAFIK = (F_EINBINDEN, F_PNG)

_ICON_OPEN = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24"\n'
              '     fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">')


def _ico(inner: str) -> str:
    """Vollständiges Icon im einheitlichen Stil: 24 × 24, Strich 2, currentColor, runde Enden."""
    return f"{_ICON_OPEN}\n{textwrap.indent(_code(inner), '  ')}\n</svg>"


def _icon(tid, q_de, q_en, inner, de, en, follow=()):
    """Icon-Aufgabe (bekommt automatisch die Nachfragen zu Farbe und Größe)."""
    _add("icon", tid, q_de, q_en, S(_ico(inner)), de, en, follow=tuple(follow) + F_ICON)


def _g(tid, q_de, q_en, code, de, en, follow=(), generic=True):
    """Vollständige SVG-Grafik; generic=False lässt die allgemeinen Nachfragen weg (z. B. bei externen Bildern)."""
    gen: Tuple = ()
    if generic:
        gen = F_ANIM if _CAT[0] == "animation" else F_GRAFIK
    _add("grafik", tid, q_de, q_en, S(code), de, en, follow=tuple(follow) + gen)


def _e(tid, q_de, q_en, blocks, de, en, follow=()):
    """Einbettung in HTML, CSS oder JavaScript."""
    _add("einbettung", tid, q_de, q_en, blocks, de, en, follow=follow)


def _x(tid, q_de, q_en, pre_de, pre_en, blocks, de="", en=""):
    """Erklärfrage: kurze Erklärung, dann ein Beispiel, optional ein Satz danach."""
    _add("erklaerung", tid, q_de, q_en, blocks, de, en, pre=(pre_de, pre_en))


def _bugq(de: Sequence[str], en: Sequence[str], code: str, tag: str = "svg"):
    """Fragen mit fehlerhaftem Code: jede Formulierung, danach der Code im Block."""
    code = _code(code)
    c_de, c_en = _lang(code, "de"), _lang(code, "en")
    return (tuple(f"{q}\n\n```{tag}\n{c_de}\n```" for q in de),
            tuple(f"{q}\n\n```{tag}\n{c_en}\n```" for q in en), (c_de, c_en))


def _f(tid, qs, pre_de, pre_en, blocks, de="", en="", bug="anders"):
    """Fehlersuche: erst die Ursache (pre), dann der korrigierte Code, optional ein Satz danach."""
    q_de, q_en, codes = qs
    _add("fehler", tid, q_de, q_en, blocks, de, en, pre=(pre_de, pre_en), bug=bug, bug_code=codes)


# ============================================================================ Icons
_kat("icons")

_icon("haus",
      ["Erstelle ein Haus-Icon als SVG.", "Wie zeichne ich ein einfaches Home-Icon in SVG?", "svg icon haus 24x24",
       "Ich brauche ein Startseiten-Symbol (Haus) als SVG für meine Navigation."],
      ["Create a house icon as an SVG.", "How do I draw a simple home icon in SVG?", "svg home icon 24x24",
       "I need a home symbol (a house) as an SVG for my navigation."],
      """
      <path d="M3 11 12 3l9 8"/>
      <path d="M5 9.5V21h14V9.5"/>
      <path d="M10 21v-6h4v6"/>
      """,
      "Der erste Pfad zeichnet das Dach, der zweite die Wände und der dritte die Tür. Weil `stroke=\"currentColor\"` "
      "gesetzt ist, übernimmt das Icon die Textfarbe der Umgebung, und durch `viewBox=\"0 0 24 24\"` bleibt es in "
      "jeder Größe scharf.",
      "The first path draws the roof, the second the walls and the third the door. Because of "
      "`stroke=\"currentColor\"` the icon takes on the surrounding text color, and `viewBox=\"0 0 24 24\"` keeps it "
      "sharp at any size.")

_icon("lupe",
      ["Erstelle ein Such-Icon (Lupe) als SVG.", "Wie zeichne ich eine Lupe als SVG-Icon?", "svg lupe icon für suchfeld",
       "Gib mir ein Lupensymbol in SVG für die Suche."],
      ["Create a search icon (magnifying glass) as an SVG.", "How do I draw a magnifying glass icon in SVG?",
       "svg search icon for a search field", "Give me a magnifier symbol in SVG for search."],
      """
      <circle cx="11" cy="11" r="7"/>
      <path d="M16 16l5 5"/>
      """,
      "Der Kreis ist das Glas, der kurze Pfad von (16, 16) nach (21, 21) der Griff. `fill=\"none\"` hält den Kreis "
      "innen leer, und `stroke-linecap=\"round\"` rundet das Ende des Griffs ab.",
      "The circle is the lens and the short path from (16, 16) to (21, 21) is the handle. `fill=\"none\"` keeps the "
      "circle empty inside, and `stroke-linecap=\"round\"` rounds the end of the handle.")

_icon("menue",
      ["Erstelle ein Hamburger-Menü-Icon als SVG.", "Wie zeichne ich das Menü-Symbol mit drei Strichen in SVG?",
       "svg burger menu icon", "Ich brauche ein Icon mit drei waagerechten Linien für das Handy-Menü."],
      ["Create a hamburger menu icon as an SVG.", "How do I draw the three-line menu symbol in SVG?",
       "svg burger menu icon please", "I need an icon with three horizontal lines for the mobile menu."],
      """
      <path d="M4 6h16M4 12h16M4 18h16"/>
      """,
      "Ein einziger Pfad zeichnet drei waagerechte Linien: `M` springt jeweils an den Zeilenanfang, `h16` zieht eine "
      "16 Einheiten lange Linie nach rechts.",
      "A single path draws three horizontal lines: `M` jumps to the start of each line and `h16` draws a line "
      "16 units to the right.")

_icon("schliessen",
      ["Erstelle ein Schließen-Icon (X) als SVG.", "Wie zeichne ich ein X zum Schließen eines Dialogs in SVG?",
       "svg close icon kreuz", "Ich brauche ein Kreuz-Symbol in SVG, um ein Fenster zu schließen."],
      ["Create a close icon (X) as an SVG.", "How do I draw an X for closing a dialog in SVG?", "svg close icon cross",
       "I need a cross symbol in SVG to close a window."],
      """
      <path d="M6 6l12 12M18 6 6 18"/>
      """,
      "Zwei Diagonalen bilden das X: `M6 6l12 12` läuft von oben links nach unten rechts, `M18 6 6 18` von oben "
      "rechts nach unten links. Die runden Linienenden lassen das Kreuz weich wirken.",
      "Two diagonals form the X: `M6 6l12 12` runs from top left to bottom right and `M18 6 6 18` from top right to "
      "bottom left. The round line caps give the cross a soft look.")

_icon("haken",
      ["Erstelle ein Haken-Icon (Häkchen) als SVG.", "Wie zeichne ich ein Häkchen in SVG?",
       "svg check icon für erledigt", "Gib mir ein Bestätigungs-Häkchen als SVG-Icon."],
      ["Create a check mark icon as an SVG.", "How do I draw a tick in SVG?", "svg check icon for done",
       "Give me a confirmation check mark as an SVG icon."],
      """
      <path d="M4 12.5l5 5L20 6.5"/>
      """,
      "Der Haken ist ein Pfad aus zwei Strecken: kurz nach rechts unten, dann lang nach rechts oben. "
      "`stroke-linejoin=\"round\"` rundet den Knick ab.",
      "The check mark is one path with two segments: a short one down to the right, then a long one up to the "
      "right. `stroke-linejoin=\"round\"` rounds the corner.",
      follow=[("Und wie setze ich den Haken in einen Kreis?", "And how do I put the check mark inside a circle?",
               S(_ico("""
                      <circle cx="12" cy="12" r="10"/>
                      <path d="M7.5 12.5l3 3 6-6.5"/>
                      """)),
               "Der Kreis mit Radius 10 bildet den Rahmen, der Haken ist kleiner gezeichnet, damit er mit Abstand "
               "hineinpasst.",
               "The circle with radius 10 forms the frame, and the check mark is drawn smaller so that it fits "
               "inside with some space.")])

_icon("pfeil_rechts",
      ["Erstelle ein Pfeil-nach-rechts-Icon als SVG.", "Wie zeichne ich einen Pfeil nach rechts in SVG?",
       "svg icon pfeil rechts für weiter-button", "Ich brauche einen nach rechts zeigenden Pfeil als SVG."],
      ["Create an arrow-right icon as an SVG.", "How do I draw a right arrow in SVG?",
       "svg arrow right icon for a next button", "I need an arrow pointing right as an SVG."],
      """
      <path d="M5 12h14M13 6l6 6-6 6"/>
      """,
      "`M5 12h14` zeichnet den Schaft, `M13 6l6 6-6 6` die Spitze aus zwei Strecken. Für andere Richtungen kannst "
      "du das ganze Icon auch mit CSS drehen, z. B. `transform: rotate(180deg)`.",
      "`M5 12h14` draws the shaft and `M13 6l6 6-6 6` the arrowhead made of two segments. For other directions you "
      "can also rotate the whole icon with CSS, e.g. `transform: rotate(180deg)`.")

_icon("pfeil_links",
      ["Erstelle ein Pfeil-nach-links-Icon als SVG.", "Wie zeichne ich einen Pfeil nach links in SVG?",
       "svg zurück pfeil icon", "Ich brauche einen nach links zeigenden Pfeil als SVG für den Zurück-Button."],
      ["Create an arrow-left icon as an SVG.", "How do I draw a left arrow in SVG?", "svg back arrow icon",
       "I need an arrow pointing left as an SVG for the back button."],
      """
      <path d="M19 12H5M11 6l-6 6 6 6"/>
      """,
      "Der Schaft läuft von rechts nach links (`M19 12H5`), die Spitze `M11 6l-6 6 6 6` zeigt nach links. Es ist "
      "das gespiegelte Gegenstück zum Pfeil nach rechts.",
      "The shaft runs from right to left (`M19 12H5`) and the head `M11 6l-6 6 6 6` points left. It is the mirror "
      "image of the right arrow.")

_icon("pfeil_oben",
      ["Erstelle ein Pfeil-nach-oben-Icon als SVG.", "Wie zeichne ich einen Pfeil nach oben in SVG?",
       "svg pfeil hoch icon für nach-oben-button", "Ich brauche einen nach oben zeigenden Pfeil als SVG."],
      ["Create an arrow-up icon as an SVG.", "How do I draw an up arrow in SVG?",
       "svg arrow up icon for a back-to-top button", "I need an arrow pointing up as an SVG."],
      """
      <path d="M12 19V5M6 11l6-6 6 6"/>
      """,
      "`M12 19V5` ist der senkrechte Schaft, `M6 11l6-6 6 6` die Spitze oben. Da die y-Achse in SVG nach unten "
      "zeigt, bedeutet ein negativer y-Wert „nach oben“.",
      "`M12 19V5` is the vertical shaft and `M6 11l6-6 6 6` the head at the top. Since the y-axis points down in "
      "SVG, a negative y value means \"up\".")

_icon("pfeil_unten",
      ["Erstelle ein Pfeil-nach-unten-Icon als SVG.", "Wie zeichne ich einen Pfeil nach unten in SVG?",
       "svg pfeil runter icon", "Ich brauche einen nach unten zeigenden Pfeil als SVG, z. B. zum Weiterscrollen."],
      ["Create an arrow-down icon as an SVG.", "How do I draw a down arrow in SVG?", "svg arrow down icon",
       "I need an arrow pointing down as an SVG, e.g. for scrolling down."],
      """
      <path d="M12 5v14M6 13l6 6 6-6"/>
      """,
      "Der Schaft geht mit `M12 5v14` nach unten, die Spitze `M6 13l6 6 6-6` endet bei y = 19. Positive y-Werte "
      "zeigen in SVG nach unten.",
      "The shaft goes down with `M12 5v14`, and the head `M6 13l6 6 6-6` ends at y = 19. Positive y values point "
      "down in SVG.")

_icon("herz",
      ["Erstelle ein Herz-Icon als SVG (nur Umriss).", "Wie zeichne ich ein Herz-Symbol für „Gefällt mir“ in SVG?",
       "svg herz icon outline", "Gib mir ein Favoriten-Icon in Herzform als SVG."],
      ["Create a heart icon as an SVG (outline only).", "How do I draw a heart symbol for \"like\" in SVG?",
       "svg heart icon outline", "Give me a favorites icon shaped like a heart as an SVG."],
      """
      <path d="M12 20C12 20 3 14.5 3 8.8C3 6 5.2 4 7.7 4C9.6 4 11.2 5.1 12 6.7
               C12.8 5.1 14.4 4 16.3 4C18.8 4 21 6 21 8.8C21 14.5 12 20 12 20Z"/>
      """,
      "Das Herz besteht aus sechs kubischen Bézierkurven (`C`), die von der Spitze unten über die linke Rundung zur "
      "Mulde oben und spiegelbildlich zurück laufen. Für ein gefülltes Herz setzt du zusätzlich "
      "`fill=\"currentColor\"` auf den Pfad.",
      "The heart is made of six cubic Bézier curves (`C`) running from the bottom tip over the left lobe to the dip "
      "at the top and back in mirror image. For a filled heart, also set `fill=\"currentColor\"` on the path.")

_icon("stern",
      ["Erstelle ein Stern-Icon als SVG.", "Wie zeichne ich einen fünfzackigen Stern als Icon in SVG?",
       "svg stern icon für bewertung", "Gib mir ein Stern-Symbol für Favoriten als SVG."],
      ["Create a star icon as an SVG.", "How do I draw a five-pointed star icon in SVG?", "svg star icon for ratings",
       "Give me a star symbol for favorites as an SVG."],
      """
      <polygon points="12 2.6 14.5 9.2 21.5 9.5 16 13.9 17.9 20.7 12 16.8 6.1 20.7 8 13.9 2.5 9.5 9.5 9.2"/>
      """,
      "Das `<polygon>` hat zehn Eckpunkte, abwechselnd auf einem äußeren (Radius 10) und einem inneren Kreis "
      "(Radius 4,2) um den Mittelpunkt (12, 12,6). `stroke-linejoin=\"round\"` rundet die Zacken leicht ab.",
      "The `<polygon>` has ten points, alternating between an outer circle (radius 10) and an inner one "
      "(radius 4.2) around the center (12, 12.6). `stroke-linejoin=\"round\"` slightly rounds the tips.")

_icon("person",
      ["Erstelle ein Personen-Icon (Benutzer) als SVG.", "Wie zeichne ich ein Benutzer-Symbol für das Profil in SVG?",
       "svg user icon person", "Gib mir ein Konto-Icon mit Kopf und Schultern als SVG."],
      ["Create a person icon (user) as an SVG.", "How do I draw a user symbol for the profile in SVG?",
       "svg user icon person outline", "Give me an account icon with head and shoulders as an SVG."],
      """
      <circle cx="12" cy="8" r="4"/>
      <path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"/>
      """,
      "Der Kreis ist der Kopf, der Pfad darunter bildet mit zwei Viertelkreisen (`a6 6 0 0 1`) die Schultern. Das "
      "Icon passt gut zu Profil- oder Konto-Links.",
      "The circle is the head, and the path below forms the shoulders with two quarter circles (`a6 6 0 0 1`). The "
      "icon works well for profile or account links.")

_icon("zahnrad",
      ["Erstelle ein Zahnrad-Icon für Einstellungen als SVG.", "Wie zeichne ich ein Zahnrad in SVG?",
       "svg einstellungen icon zahnrad", "Gib mir ein Settings-Symbol mit Zahnrad als SVG."],
      ["Create a gear icon for settings as an SVG.", "How do I draw a cog wheel in SVG?",
       "svg settings icon gear", "Give me a settings symbol with a gear as an SVG."],
      """
      <polygon points="10.2 4.7 10.7 2.1 13.3 2.1 13.8 4.7 15.9 5.6 18.1 4.1 19.9 5.9 18.4 8.1
                       19.3 10.2 21.9 10.7 21.9 13.3 19.3 13.8 18.4 15.9 19.9 18.1 18.1 19.9 15.9 18.4
                       13.8 19.3 13.3 21.9 10.7 21.9 10.2 19.3 8.1 18.4 5.9 19.9 4.1 18.1 5.6 15.9
                       4.7 13.8 2.1 13.3 2.1 10.7 4.7 10.2 5.6 8.1 4.1 5.9 5.9 4.1 8.1 5.6"/>
      <circle cx="12" cy="12" r="3"/>
      """,
      "Das `<polygon>` beschreibt die acht Zähne mit abwechselnd äußeren (Radius 10) und inneren Punkten "
      "(Radius 7,5), der Kreis in der Mitte ist die Achse. Lange Punktlisten darfst du auf mehrere Zeilen verteilen.",
      "The `<polygon>` describes the eight teeth with points alternating between an outer radius of 10 and an "
      "inner radius of 7.5, and the circle in the middle is the axle. You may spread long point lists over "
      "several lines.")

_icon("glocke",
      ["Erstelle ein Glocken-Icon für Benachrichtigungen als SVG.", "Wie zeichne ich eine Glocke in SVG?",
       "svg notification icon glocke", "Gib mir ein Benachrichtigungssymbol (Glocke) als SVG."],
      ["Create a bell icon for notifications as an SVG.", "How do I draw a bell in SVG?",
       "svg notification bell icon", "Give me a notification symbol (bell) as an SVG."],
      """
      <path d="M6 15v-5a6 6 0 0 1 12 0v5l2 2H4z"/>
      <path d="M10 20a2 2 0 0 0 4 0"/>
      <path d="M12 2v2"/>
      """,
      "Der erste Pfad zeichnet den Glockenkörper mit einem Halbkreis oben (`a6 6 0 0 1 12 0`) und ausgestelltem "
      "Rand, der zweite den Klöppel als kleinen Bogen. Die kurze Linie oben ist die Aufhängung.",
      "The first path draws the body of the bell with a half circle at the top (`a6 6 0 0 1 12 0`) and a flared "
      "rim, the second the clapper as a small arc. The short line at the top is the hanger.")

_icon("brief",
      ["Erstelle ein Brief-Icon (E-Mail) als SVG.", "Wie zeichne ich einen Briefumschlag in SVG?",
       "svg mail icon umschlag", "Gib mir ein E-Mail-Symbol als SVG für den Kontakt-Link."],
      ["Create a letter icon (email) as an SVG.", "How do I draw an envelope in SVG?", "svg mail icon envelope",
       "Give me an email symbol as an SVG for the contact link."],
      """
      <rect x="3" y="5" width="18" height="14" rx="2"/>
      <path d="M3 7l9 6 9-6"/>
      """,
      "Das `<rect>` mit `rx=\"2\"` ist der Umschlag, der Pfad `M3 7l9 6 9-6` zeichnet die Lasche als V.",
      "The `<rect>` with `rx=\"2\"` is the envelope, and the path `M3 7l9 6 9-6` draws the flap as a V.")

_icon("papierkorb",
      ["Erstelle ein Papierkorb-Icon (Löschen) als SVG.", "Wie zeichne ich einen Mülleimer als SVG-Icon?",
       "svg löschen icon mülleimer", "Gib mir ein Symbol zum Löschen in Form eines Papierkorbs als SVG."],
      ["Create a trash can icon (delete) as an SVG.", "How do I draw a bin as an SVG icon?",
       "svg delete icon trash", "Give me a delete symbol shaped like a waste basket as an SVG."],
      """
      <path d="M4 7h16"/>
      <path d="M10 7V4h4v3"/>
      <path d="M6 7l1 13h10l1-13"/>
      <path d="M10 11v6M14 11v6"/>
      """,
      "Die obere Linie ist der Deckelrand, darüber sitzt der Griff, darunter der Eimer, der sich nach unten leicht "
      "verjüngt. Die zwei senkrechten Linien sind die Rillen.",
      "The top line is the rim of the lid with the handle above it, and below it the bin, which narrows slightly "
      "towards the bottom. The two vertical lines are the grooves.")

_icon("plus",
      ["Erstelle ein Plus-Icon als SVG.", "Wie zeichne ich ein Pluszeichen als SVG-Icon?",
       "svg plus icon hinzufügen", "Gib mir ein Hinzufügen-Symbol (+) als SVG."],
      ["Create a plus icon as an SVG.", "How do I draw a plus sign as an SVG icon?", "svg plus icon add",
       "Give me an add symbol (+) as an SVG."],
      """
      <path d="M12 5v14M5 12h14"/>
      """,
      "Zwei gleich lange Linien kreuzen sich in der Mitte (12, 12): `M12 5v14` senkrecht und `M5 12h14` waagerecht.",
      "Two lines of equal length cross in the middle (12, 12): `M12 5v14` vertically and `M5 12h14` horizontally.")

_icon("minus",
      ["Erstelle ein Minus-Icon als SVG.", "Wie zeichne ich ein Minuszeichen als SVG-Icon?",
       "svg minus icon entfernen", "Gib mir ein Symbol zum Verringern (−) als SVG."],
      ["Create a minus icon as an SVG.", "How do I draw a minus sign as an SVG icon?", "svg minus icon remove",
       "Give me a decrease symbol (−) as an SVG."],
      """
      <path d="M5 12h14"/>
      """,
      "Eine einzige waagerechte Linie durch die Mitte genügt. Sie ist so lang wie die Linien eines passenden "
      "Plus-Icons (`M12 5v14M5 12h14`), damit beide nebeneinander zusammenpassen.",
      "A single horizontal line through the middle is enough. It is as long as the lines of a matching plus icon "
      "(`M12 5v14M5 12h14`), so the two look consistent side by side.")

_icon("play",
      ["Erstelle ein Play-Icon als SVG.", "Wie zeichne ich den Abspielen-Knopf (Dreieck) in SVG?",
       "svg play button icon", "Gib mir ein Wiedergabe-Symbol für meinen Videoplayer als SVG."],
      ["Create a play icon as an SVG.", "How do I draw the play button (triangle) in SVG?", "svg play button icon",
       "Give me a playback symbol for my video player as an SVG."],
      """
      <path d="M7 4v16l13-8z"/>
      """,
      "Der Pfad zeichnet ein Dreieck: von (7, 4) senkrecht nach unten, dann zur Spitze bei (20, 12) und mit `z` "
      "zurück. Für eine gefüllte Variante setzt du `fill=\"currentColor\"` auf den Pfad.",
      "The path draws a triangle: from (7, 4) straight down, then to the tip at (20, 12) and back with `z`. For a "
      "filled version, set `fill=\"currentColor\"` on the path.")

_icon("pause",
      ["Erstelle ein Pause-Icon als SVG.", "Wie zeichne ich das Pause-Symbol mit zwei Balken in SVG?",
       "svg pause icon", "Gib mir einen Pause-Knopf für meinen Audioplayer als SVG."],
      ["Create a pause icon as an SVG.", "How do I draw the pause symbol with two bars in SVG?", "svg pause icon",
       "Give me a pause button for my audio player as an SVG."],
      """
      <rect x="6" y="4" width="4" height="16" rx="1"/>
      <rect x="14" y="4" width="4" height="16" rx="1"/>
      """,
      "Zwei schmale Rechtecke mit leicht abgerundeten Ecken (`rx=\"1\"`) bilden das Pause-Symbol.",
      "Two narrow rectangles with slightly rounded corners (`rx=\"1\"`) form the pause symbol.")

_icon("stopp",
      ["Erstelle ein Stopp-Icon für einen Mediaplayer als SVG.", "Wie zeichne ich das Stopp-Symbol (Quadrat) in SVG?",
       "svg stop icon player", "Gib mir einen Stopp-Knopf als SVG-Icon."],
      ["Create a stop icon for a media player as an SVG.", "How do I draw the stop symbol (square) in SVG?",
       "svg stop icon player", "Give me a stop button as an SVG icon."],
      """
      <rect x="5" y="5" width="14" height="14" rx="2"/>
      """,
      "Ein Quadrat mit abgerundeten Ecken ist das übliche Stopp-Symbol in Mediaplayern. Es ist zentriert, weil "
      "links und rechts sowie oben und unten je 5 Einheiten Abstand bleiben.",
      "A square with rounded corners is the usual stop symbol in media players. It is centered because there are "
      "5 units of space on every side.")

_icon("download",
      ["Erstelle ein Download-Icon als SVG.", "Wie zeichne ich ein Herunterladen-Symbol in SVG?",
       "svg download icon pfeil nach unten in schale", "Gib mir ein Icon für einen Download-Button als SVG."],
      ["Create a download icon as an SVG.", "How do I draw a download symbol in SVG?",
       "svg download icon arrow into tray", "Give me an icon for a download button as an SVG."],
      """
      <path d="M12 3v12M7 10l5 5 5-5"/>
      <path d="M4 17v3h16v-3"/>
      """,
      "Der senkrechte Pfeil zeigt nach unten in eine offene Schale (`M4 17v3h16v-3`). Beim Upload-Icon zeigt der "
      "Pfeil stattdessen nach oben.",
      "The vertical arrow points down into an open tray (`M4 17v3h16v-3`). In an upload icon, the arrow points up "
      "instead.")

_icon("upload",
      ["Erstelle ein Upload-Icon als SVG.", "Wie zeichne ich ein Hochladen-Symbol in SVG?",
       "svg upload icon pfeil nach oben", "Gib mir ein Icon für einen Datei-hochladen-Button als SVG."],
      ["Create an upload icon as an SVG.", "How do I draw an upload symbol in SVG?", "svg upload icon arrow up",
       "Give me an icon for a file upload button as an SVG."],
      """
      <path d="M12 15V3M7 8l5-5 5 5"/>
      <path d="M4 17v3h16v-3"/>
      """,
      "Der Pfeil startet über der Schale und zeigt mit der Spitze `M7 8l5-5 5 5` nach oben. Die Schale ist "
      "dieselbe wie beim Download-Icon, so passen beide zusammen.",
      "The arrow starts above the tray and points up with the head `M7 8l5-5 5 5`. The tray is the same as in the "
      "download icon, so both look consistent.")

_icon("wolke",
      ["Erstelle ein Wolken-Icon als SVG.", "Wie zeichne ich eine Wolke als SVG-Icon?",
       "svg cloud icon für wetter oder speicher", "Gib mir ein Wolkensymbol (Umriss) als SVG."],
      ["Create a cloud icon as an SVG.", "How do I draw a cloud as an SVG icon?",
       "svg cloud icon for weather or storage", "Give me a cloud symbol (outline) as an SVG."],
      """
      <path d="M7 19h10a4.5 4.5 0 0 0 .5-9a5.5 5.5 0 0 0-11 1a4 4 0 0 0 .5 8z"/>
      """,
      "Der Pfad startet unten links, zieht die gerade Unterkante und setzt die Wolke aus drei Kreisbögen (`a`) "
      "zusammen: rechts klein, oben groß, links klein.",
      "The path starts at the bottom left, draws the straight bottom edge and builds the cloud from three arcs "
      "(`a`): small on the right, large on top, small on the left.")

_icon("sonne",
      ["Erstelle ein Sonnen-Icon als SVG.", "Wie zeichne ich eine Sonne mit Strahlen als SVG-Icon?",
       "svg sonne icon für hellen modus", "Gib mir ein Symbol für den Hell-Modus (Sonne) als SVG."],
      ["Create a sun icon as an SVG.", "How do I draw a sun with rays as an SVG icon?", "svg sun icon for light mode",
       "Give me a light mode symbol (sun) as an SVG."],
      """
      <circle cx="12" cy="12" r="4"/>
      <path d="M12 2v2M12 20v2M2 12h2M20 12h2
               M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>
      """,
      "Der Kreis ist die Sonne, der Pfad zeichnet acht Strahlen: vier gerade und vier diagonale. Jeder Strahl "
      "beginnt 8 Einheiten vom Mittelpunkt entfernt und endet bei 10.",
      "The circle is the sun, and the path draws eight rays: four straight and four diagonal. Each ray starts 8 "
      "units from the center and ends at 10.")

_icon("mond",
      ["Erstelle ein Mond-Icon (Mondsichel) als SVG.", "Wie zeichne ich eine Mondsichel als SVG-Icon?",
       "svg mond icon für dark mode", "Gib mir ein Symbol für den Dunkelmodus (Mond) als SVG."],
      ["Create a moon icon (crescent) as an SVG.", "How do I draw a crescent moon as an SVG icon?",
       "svg moon icon for dark mode", "Give me a dark mode symbol (moon) as an SVG."],
      """
      <path d="M20 14.5A8 8 0 1 1 9.5 4a7.5 7.5 0 0 0 10.5 10.5z"/>
      """,
      "Der Mond ist ein Pfad aus zwei Kreisbögen: Der große Bogen (`A8 8 0 1 1`) bildet die Außenkante, der kleinere "
      "Bogen zurück zum Startpunkt schneidet die Sichel heraus.",
      "The moon is a path made of two arcs: the large arc (`A8 8 0 1 1`) forms the outer edge, and the smaller arc "
      "back to the starting point cuts out the crescent.")

_icon("akku",
      ["Erstelle ein Akku-Icon (Batterie) als SVG.", "Wie zeichne ich eine Batterieanzeige als SVG-Icon?",
       "svg akku icon mit ladestand", "Gib mir ein Batterie-Symbol, das halb voll ist, als SVG."],
      ["Create a battery icon as an SVG.", "How do I draw a battery indicator as an SVG icon?",
       "svg battery icon with charge level", "Give me a battery symbol that is half full as an SVG."],
      """
      <rect x="2" y="7" width="17" height="10" rx="2"/>
      <path d="M22 11v2"/>
      <rect x="5" y="10" width="5.5" height="4" fill="currentColor" stroke="none"/>
      """,
      "Das große Rechteck ist das Gehäuse, die kurze Linie rechts der Pluspol. Das gefüllte innere Rechteck zeigt "
      "den Ladestand: Voll wäre es 11 Einheiten breit, mit 5,5 ist der Akku also halb voll.",
      "The large rectangle is the casing and the short line on the right is the terminal. The filled inner "
      "rectangle shows the charge level: fully charged it would be 11 units wide, so 5.5 means half full.")

_icon("wlan",
      ["Erstelle ein WLAN-Icon als SVG.", "Wie zeichne ich das WLAN-Symbol mit Bögen in SVG?",
       "svg wifi icon", "Gib mir ein Funk-Symbol für die WLAN-Verbindung als SVG."],
      ["Create a Wi-Fi icon as an SVG.", "How do I draw the Wi-Fi symbol with arcs in SVG?", "svg wifi icon",
       "Give me a wireless symbol for the Wi-Fi connection as an SVG."],
      """
      <path d="M2.5 8.5a13.5 13.5 0 0 1 19 0"/>
      <path d="M5.6 11.6a9 9 0 0 1 12.8 0"/>
      <path d="M8.8 14.8a4.5 4.5 0 0 1 6.4 0"/>
      <circle cx="12" cy="18" r="1" fill="currentColor"/>
      """,
      "Drei Kreisbögen mit dem gemeinsamen Mittelpunkt (12, 18) und den Radien 13,5, 9 und 4,5 bilden die "
      "Funkwellen, der gefüllte Punkt sitzt genau in diesem Mittelpunkt.",
      "Three arcs sharing the center (12, 18) with radii of 13.5, 9 and 4.5 form the radio waves, and the filled "
      "dot sits exactly at that center.")

_icon("schloss",
      ["Erstelle ein Schloss-Icon als SVG.", "Wie zeichne ich ein Vorhängeschloss als SVG-Icon?",
       "svg lock icon für passwort", "Gib mir ein Symbol für „gesperrt“ (Schloss) als SVG."],
      ["Create a lock icon as an SVG.", "How do I draw a padlock as an SVG icon?", "svg lock icon for password",
       "Give me a \"locked\" symbol (padlock) as an SVG."],
      """
      <rect x="5" y="11" width="14" height="10" rx="2"/>
      <path d="M8 11V7a4 4 0 0 1 8 0v4"/>
      """,
      "Das Rechteck ist der Schlosskörper, der Pfad darüber der Bügel aus zwei senkrechten Linien und einem "
      "Halbkreis (`a4 4 0 0 1 8 0`).",
      "The rectangle is the body of the lock, and the path above it is the shackle made of two vertical lines and "
      "a half circle (`a4 4 0 0 1 8 0`).")

_icon("kalender",
      ["Erstelle ein Kalender-Icon als SVG.", "Wie zeichne ich ein Kalendersymbol in SVG?",
       "svg kalender icon für datum", "Gib mir ein Datums-Icon (Kalenderblatt) als SVG."],
      ["Create a calendar icon as an SVG.", "How do I draw a calendar symbol in SVG?", "svg calendar icon for dates",
       "Give me a date icon (calendar page) as an SVG."],
      """
      <rect x="3" y="5" width="18" height="16" rx="2"/>
      <path d="M3 10h18M8 3v4M16 3v4"/>
      """,
      "Das Rechteck mit runden Ecken ist das Kalenderblatt, die waagerechte Linie trennt die Kopfzeile ab, und die "
      "zwei kurzen Striche oben sind die Ringe.",
      "The rounded rectangle is the calendar page, the horizontal line separates the header, and the two short "
      "strokes at the top are the rings.")

_icon("ordner",
      ["Erstelle ein Ordner-Icon als SVG.", "Wie zeichne ich einen Dateiordner als SVG-Icon?",
       "svg folder icon", "Gib mir ein Ordnersymbol mit Lasche als SVG."],
      ["Create a folder icon as an SVG.", "How do I draw a file folder as an SVG icon?", "svg folder icon outline",
       "Give me a folder symbol with a tab as an SVG."],
      """
      <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
      """,
      "Ein einziger Pfad zeichnet den Ordner: Die Lasche oben links entsteht durch `h4l2 2`, die runden Ecken durch "
      "Viertelkreise (`a2 2 0 0 1`).",
      "A single path draws the folder: the tab at the top left comes from `h4l2 2`, and the rounded corners are "
      "quarter circles (`a2 2 0 0 1`).")

_icon("datei",
      ["Erstelle ein Datei-Icon (Dokument) als SVG.", "Wie zeichne ich ein Dokument mit Eselsohr als SVG-Icon?",
       "svg file icon", "Gib mir ein Symbol für eine Datei als SVG."],
      ["Create a file icon (document) as an SVG.", "How do I draw a document with a folded corner as an SVG icon?",
       "svg file icon outline", "Give me a symbol for a file as an SVG."],
      """
      <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/>
      <path d="M14 3v6h6"/>
      """,
      "Der erste Pfad zeichnet das Blatt mit abgeschrägter Ecke oben rechts, der zweite das umgeknickte Eselsohr "
      "(`M14 3v6h6`).",
      "The first path draws the page with a cut-off top right corner, and the second the folded corner "
      "(`M14 3v6h6`).")

_icon("warenkorb",
      ["Erstelle ein Warenkorb-Icon als SVG.", "Wie zeichne ich einen Einkaufswagen als SVG-Icon?",
       "svg shopping cart icon", "Gib mir ein Warenkorb-Symbol für meinen Onlineshop als SVG."],
      ["Create a shopping cart icon as an SVG.", "How do I draw a shopping trolley as an SVG icon?",
       "svg shopping cart icon outline", "Give me a cart symbol for my online shop as an SVG."],
      """
      <path d="M2 3h3l2.5 12h11l2-8H5.8"/>
      <circle cx="9" cy="19.5" r="1.5"/>
      <circle cx="17" cy="19.5" r="1.5"/>
      """,
      "Der Pfad beginnt am Griff oben links, läuft schräg hinunter zum Korbboden und über die rechte Kante zurück "
      "zur Oberkante des Korbs; die zwei Kreise sind die Räder.",
      "The path starts at the handle at the top left, runs diagonally down to the bottom of the basket and back "
      "along the right side to its top edge; the two circles are the wheels.")

_icon("info",
      ["Erstelle ein Info-Icon (i im Kreis) als SVG.", "Wie zeichne ich ein Informationssymbol in SVG?",
       "svg info icon", "Gib mir ein Hinweis-Icon mit einem i als SVG."],
      ["Create an info icon (i in a circle) as an SVG.", "How do I draw an information symbol in SVG?",
       "svg info icon outline", "Give me a hint icon with an i as an SVG."],
      """
      <circle cx="12" cy="12" r="9"/>
      <path d="M12 11v5"/>
      <path d="M12 8h.01"/>
      """,
      "Der Kreis bildet den Rahmen, darin stehen ein senkrechter Strich und ein Punkt. Der Punkt ist ein Trick: Eine "
      "fast nulllange Linie (`h.01`) wird mit `stroke-linecap=\"round\"` als runder Punkt gezeichnet.",
      "The circle forms the frame with a vertical stroke and a dot inside. The dot is a trick: an almost "
      "zero-length line (`h.01`) is drawn as a round dot thanks to `stroke-linecap=\"round\"`.")

_icon("warnung",
      ["Erstelle ein Warn-Icon (Dreieck mit Ausrufezeichen) als SVG.", "Wie zeichne ich ein Warnsymbol in SVG?",
       "svg warning icon", "Gib mir ein Achtung-Zeichen als SVG-Icon."],
      ["Create a warning icon (triangle with exclamation mark) as an SVG.", "How do I draw a warning sign in SVG?",
       "svg warning icon outline", "Give me an alert triangle as an SVG icon."],
      """
      <path d="M12 3 2 20h20z"/>
      <path d="M12 10v4M12 17h.01"/>
      """,
      "Das Dreieck ist ein geschlossener Pfad, `stroke-linejoin=\"round\"` rundet seine Ecken ab. Das Ausrufezeichen "
      "besteht aus einem Strich und einem Punkt, der als winzige Linie mit runden Enden gezeichnet wird.",
      "The triangle is a closed path, and `stroke-linejoin=\"round\"` rounds its corners. The exclamation mark is a "
      "stroke plus a dot, drawn as a tiny line with round caps.")

_icon("lautsprecher",
      ["Erstelle ein Lautsprecher-Icon (Lautstärke) als SVG.", "Wie zeichne ich ein Lautstärke-Symbol in SVG?",
       "svg volume icon lautsprecher", "Gib mir ein Ton-an-Icon mit Schallwellen als SVG."],
      ["Create a speaker icon (volume) as an SVG.", "How do I draw a volume symbol in SVG?", "svg volume icon speaker",
       "Give me a sound-on icon with sound waves as an SVG."],
      """
      <path d="M4 9h4l5-4v14l-5-4H4z"/>
      <path d="M16.5 8.5a5 5 0 0 1 0 7"/>
      <path d="M19 6a8.5 8.5 0 0 1 0 12"/>
      """,
      "Der erste Pfad zeichnet den Lautsprecher, die zwei Kreisbögen rechts davon sind Schallwellen. Für ein "
      "Stumm-Symbol ersetzt du die Bögen durch ein kleines X.",
      "The first path draws the speaker, and the two arcs to its right are sound waves. For a mute symbol, replace "
      "the arcs with a small X.")

_icon("kamera",
      ["Erstelle ein Kamera-Icon als SVG.", "Wie zeichne ich einen Fotoapparat als SVG-Icon?",
       "svg camera icon", "Gib mir ein Foto-Symbol (Kamera) als SVG."],
      ["Create a camera icon as an SVG.", "How do I draw a photo camera as an SVG icon?", "svg camera icon outline",
       "Give me a photo symbol (camera) as an SVG."],
      """
      <path d="M3 8a2 2 0 0 1 2-2h2.5L9 4h6l1.5 2H19a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
      <circle cx="12" cy="13" r="4"/>
      """,
      "Der Pfad zeichnet das Gehäuse mit dem Aufsatz oben (`L9 4h6l1.5 2`), der Kreis ist das Objektiv.",
      "The path draws the body with the raised part on top (`L9 4h6l1.5 2`), and the circle is the lens.")

_icon("teilen",
      ["Erstelle ein Teilen-Icon (drei verbundene Punkte) als SVG.", "Wie zeichne ich ein Share-Symbol in SVG?",
       "svg share icon", "Gib mir ein Symbol zum Teilen als SVG."],
      ["Create a share icon (three connected dots) as an SVG.", "How do I draw a share symbol in SVG?",
       "svg share icon outline", "Give me a symbol for sharing as an SVG."],
      """
      <circle cx="18" cy="5" r="3"/>
      <circle cx="6" cy="12" r="3"/>
      <circle cx="18" cy="19" r="3"/>
      <path d="M8.6 10.5l6.8-4M8.6 13.5l6.8 4"/>
      """,
      "Drei Kreise sind die Knoten, die zwei Linien verbinden den linken Kreis mit den beiden rechten. Die Linien "
      "beginnen und enden genau auf den Kreisrändern, damit sie nicht in die Kreise hineinragen.",
      "Three circles are the nodes, and two lines connect the left circle to the two on the right. The lines start "
      "and end exactly on the circle edges so they don't poke into the circles.")

_icon("stift",
      ["Erstelle ein Bearbeiten-Icon (Stift) als SVG.", "Wie zeichne ich einen Bleistift als SVG-Icon?",
       "svg edit icon stift", "Gib mir ein Symbol zum Bearbeiten in Form eines Stifts als SVG."],
      ["Create an edit icon (pencil) as an SVG.", "How do I draw a pencil as an SVG icon?", "svg edit icon pencil",
       "Give me an edit symbol shaped like a pen as an SVG."],
      """
      <path d="M4 20l1-4L16 5l3 3L8 19z"/>
      <path d="M14 7l3 3"/>
      """,
      "Der Stift ist ein schräges Fünfeck mit der Spitze unten links bei (4, 20), die kurze Linie trennt oben das "
      "Ende ab. Das Symbol steht meist für „Bearbeiten“.",
      "The pencil is a slanted pentagon with its tip at the bottom left (4, 20), and the short line separates the "
      "end at the top. The symbol usually stands for \"edit\".")

_icon("uhr",
      ["Erstelle ein Uhr-Icon als SVG.", "Wie zeichne ich eine Uhr mit Zeigern als SVG-Icon?",
       "svg clock icon für uhrzeit", "Gib mir ein Zeit-Symbol (Uhr) als SVG."],
      ["Create a clock icon as an SVG.", "How do I draw a clock with hands as an SVG icon?", "svg clock icon for time",
       "Give me a time symbol (clock) as an SVG."],
      """
      <circle cx="12" cy="12" r="9"/>
      <path d="M12 7v5l3 2"/>
      """,
      "Der Kreis ist das Zifferblatt, der Pfad zeichnet beide Zeiger in einem Zug: erst von oben zur Mitte, dann "
      "kurz schräg nach rechts unten.",
      "The circle is the clock face, and the path draws both hands in one go: first from the top to the center, "
      "then a short stroke down to the right.")

_icon("pin",
      ["Erstelle ein Standort-Icon (Karten-Pin) als SVG.", "Wie zeichne ich eine Ortsmarkierung als SVG-Icon?",
       "svg location pin icon", "Gib mir ein Symbol für die Adresse (Stecknadel auf der Karte) als SVG."],
      ["Create a location icon (map pin) as an SVG.", "How do I draw a location marker as an SVG icon?",
       "svg location pin icon outline", "Give me a symbol for an address (map pin) as an SVG."],
      """
      <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/>
      <circle cx="12" cy="9.5" r="2.5"/>
      """,
      "Der Pfad formt den Tropfen: zwei Kurven von der Spitze unten nach oben und ein Halbkreis (`a7 7 0 0 1 14 0`) "
      "als Kopf. Der kleine Kreis markiert die Mitte.",
      "The path forms the teardrop: two curves from the tip at the bottom upwards and a half circle "
      "(`a7 7 0 0 1 14 0`) as the head. The small circle marks the center.")

_icon("telefon",
      ["Erstelle ein Telefon-Icon (Hörer) als SVG.", "Wie zeichne ich einen Telefonhörer als SVG-Icon?",
       "svg phone icon hörer", "Gib mir ein Anruf-Symbol als SVG."],
      ["Create a phone icon (handset) as an SVG.", "How do I draw a telephone handset as an SVG icon?",
       "svg phone icon handset", "Give me a call symbol as an SVG."],
      """
      <path d="M5 4h3l2 5-2.5 1.5a11 11 0 0 0 6 6L15 14l5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>
      """,
      "Der Pfad zeichnet einen klassischen Telefonhörer: Hörmuschel oben links, Sprechmuschel unten rechts und "
      "dazwischen den gebogenen Griff aus zwei Kreisbögen.",
      "The path draws a classic telephone handset: earpiece at the top left, mouthpiece at the bottom right and the "
      "curved handle between them, made of two arcs.")

_icon("auge",
      ["Erstelle ein Auge-Icon (Passwort anzeigen) als SVG.", "Wie zeichne ich ein Auge als SVG-Icon?",
       "svg eye icon sichtbar", "Gib mir ein Symbol für „anzeigen“ in Form eines Auges als SVG."],
      ["Create an eye icon (show password) as an SVG.", "How do I draw an eye as an SVG icon?",
       "svg eye icon visible", "Give me a \"show\" symbol shaped like an eye as an SVG."],
      """
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/>
      <circle cx="12" cy="12" r="3"/>
      """,
      "Der äußere Pfad bildet die Augenform aus vier Bézierkurven; die Kurzbefehle `s` und `S` spiegeln dabei die "
      "Kontrollpunkte, sodass die Form symmetrisch wird. Der Kreis in der Mitte ist die Pupille.",
      "The outer path forms the eye shape from four Bézier curves; the shorthand commands `s` and `S` mirror the "
      "control points so the shape is symmetrical. The circle in the middle is the pupil.")

_icon("lesezeichen",
      ["Erstelle ein Lesezeichen-Icon als SVG.", "Wie zeichne ich ein Bookmark-Symbol in SVG?",
       "svg bookmark icon merken", "Gib mir ein Symbol zum Merken (Lesezeichen) als SVG."],
      ["Create a bookmark icon as an SVG.", "How do I draw a bookmark symbol in SVG?", "svg bookmark icon save",
       "Give me a save-for-later symbol (bookmark) as an SVG."],
      """
      <path d="M6 3h12v18l-6-4-6 4z"/>
      """,
      "Ein einziger geschlossener Pfad: oben die Kante, die Seiten nach unten und die Kerbe mit `l-6-4-6 4`.",
      "A single closed path: the top edge, the sides going down and the notch made with `l-6-4-6 4`.")

_icon("bild",
      ["Erstelle ein Bild-Icon (Foto mit Berg und Sonne) als SVG.", "Wie zeichne ich ein Galerie-Symbol in SVG?",
       "svg image icon platzhalter", "Gib mir ein Icon für Bilder als SVG."],
      ["Create an image icon (photo with mountain and sun) as an SVG.", "How do I draw a gallery symbol in SVG?",
       "svg image icon placeholder", "Give me an icon for pictures as an SVG."],
      """
      <rect x="3" y="4" width="18" height="16" rx="2"/>
      <circle cx="8.5" cy="9.5" r="1.5"/>
      <path d="M21 16l-5-5-9 9"/>
      """,
      "Das Rechteck ist der Rahmen, der kleine Kreis die Sonne und der Pfad die Berglinie, die unten am Rahmen "
      "endet. Das Symbol eignet sich als Platzhalter für Bilder oder als Galerie-Icon.",
      "The rectangle is the frame, the small circle is the sun and the path is the mountain line ending at the "
      "bottom of the frame. The symbol works as an image placeholder or a gallery icon.")

_icon("mikrofon",
      ["Erstelle ein Mikrofon-Icon als SVG.", "Wie zeichne ich ein Mikrofon für Spracheingabe als SVG-Icon?",
       "svg microphone icon", "Gib mir ein Symbol für Sprachaufnahme als SVG."],
      ["Create a microphone icon as an SVG.", "How do I draw a microphone for voice input as an SVG icon?",
       "svg microphone icon outline", "Give me a symbol for voice recording as an SVG."],
      """
      <rect x="9" y="3" width="6" height="11" rx="3"/>
      <path d="M5 11a7 7 0 0 0 14 0"/>
      <path d="M12 18v3M9 21h6"/>
      """,
      "Das Rechteck mit `rx=\"3\"` ist die Mikrofonkapsel, der Bogen darunter der Halter und die Linien unten "
      "Ständer und Fuß.",
      "The rectangle with `rx=\"3\"` is the microphone capsule, the arc below it the holder and the lines at the "
      "bottom the stand and base.")

_icon("globus",
      ["Erstelle ein Globus-Icon (Sprache oder Web) als SVG.", "Wie zeichne ich eine Weltkugel als SVG-Icon?",
       "svg globe icon", "Gib mir ein Symbol für die Sprachauswahl (Globus) als SVG."],
      ["Create a globe icon (language or web) as an SVG.", "How do I draw a globe as an SVG icon?",
       "svg globe icon outline", "Give me a symbol for the language switcher (globe) as an SVG."],
      """
      <circle cx="12" cy="12" r="9"/>
      <ellipse cx="12" cy="12" rx="4" ry="9"/>
      <path d="M3 12h18"/>
      """,
      "Der Kreis ist die Erdkugel, die schmale Ellipse ein Längengrad und die waagerechte Linie der Äquator.",
      "The circle is the globe, the narrow ellipse a line of longitude and the horizontal line the equator.")


# ============================================================================ Grundformen
_kat("grundformen")

_g("form_kreis",
   ["Wie zeichne ich einen Kreis in SVG?", "Erstelle einen blauen Kreis als SVG.", "svg kreis zeichnen",
    "Wie sieht der Code für einen einfachen gefüllten Kreis in SVG aus?"],
   ["How do I draw a circle in SVG?", "Create a blue circle as an SVG.", "svg draw circle",
    "What does the code for a simple filled circle in SVG look like?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
     <circle cx="50" cy="50" r="40" fill="#3b82f6"/>
   </svg>
   """,
   "`cx` und `cy` legen den Mittelpunkt fest, `r` den Radius. Ohne `fill`-Angabe wäre der Kreis schwarz.",
   "`cx` and `cy` set the center and `r` the radius. Without a `fill`, the circle would be black.",
   follow=[("Und wie bekommt der Kreis einen roten Rand?", "And how do I give the circle a red border?",
            S("""
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
                <circle cx="50" cy="50" r="40" fill="#3b82f6" stroke="#dc2626" stroke-width="6"/>
              </svg>
              """),
            "`stroke` legt die Randfarbe fest und `stroke-width` die Breite. Der Rand liegt je zur Hälfte innerhalb "
            "und außerhalb der Kreislinie, bei `r=\"40\"` bleibt also genug Platz bis zum Rand der viewBox.",
            "`stroke` sets the border color and `stroke-width` its width. The border lies half inside and half "
            "outside the circle's edge, so with `r=\"40\"` there is enough room before the edge of the viewBox.")])

_g("form_ring",
   ["Wie zeichne ich nur den Umriss eines Kreises in SVG?", "Erstelle einen Kreisring ohne Füllung als SVG.",
    "svg kreis nur rand", "Wie mache ich einen hohlen Kreis mit grünem Rand in SVG?"],
   ["How do I draw only the outline of a circle in SVG?", "Create a circle ring without fill as an SVG.",
    "svg circle outline only", "How do I make a hollow circle with a green border in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
     <circle cx="50" cy="50" r="40" fill="none" stroke="#16a34a" stroke-width="8"/>
   </svg>
   """,
   "`fill=\"none\"` lässt das Innere durchsichtig, sodass nur der 8 Einheiten breite Rand gezeichnet wird. Radius 40 "
   "plus halbe Strichbreite ergibt 44, damit bleiben bis zum Rand der viewBox 6 Einheiten Abstand.",
   "`fill=\"none\"` keeps the inside transparent, so only the 8-unit border is drawn. Radius 40 plus half the "
   "stroke width gives 44, which leaves 6 units of space to the edge of the viewBox.")

_g("form_rechteck",
   ["Wie zeichne ich ein Rechteck in SVG?", "Erstelle ein orangefarbenes Rechteck als SVG.", "svg rechteck rect",
    "Wie funktioniert das rect-Element in SVG?"],
   ["How do I draw a rectangle in SVG?", "Create an orange rectangle as an SVG.", "svg rectangle rect",
    "How does the rect element work in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100" width="200" height="100">
     <rect x="20" y="20" width="160" height="60" fill="#f97316"/>
   </svg>
   """,
   "`x` und `y` sind die linke obere Ecke, `width` und `height` die Größe. Der Ursprung (0, 0) liegt in SVG oben "
   "links.",
   "`x` and `y` are the top left corner, `width` and `height` the size. In SVG the origin (0, 0) is at the top "
   "left.")

_g("form_rechteck_rund",
   ["Wie zeichne ich ein Rechteck mit abgerundeten Ecken in SVG?", "Erstelle ein abgerundetes Rechteck als SVG.",
    "svg rect runde ecken rx", "Wie runde ich die Ecken eines Rechtecks in SVG ab?"],
   ["How do I draw a rectangle with rounded corners in SVG?", "Create a rounded rectangle as an SVG.",
    "svg rect rounded corners rx", "How do I round the corners of a rectangle in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100" width="200" height="100">
     <rect x="20" y="20" width="160" height="60" rx="12" fill="#0ea5e9"/>
   </svg>
   """,
   "`rx` rundet alle vier Ecken mit einem Radius von 12 ab. Gibst du nur `rx` an, übernimmt `ry` denselben Wert; "
   "mit `rx=\"30\"`, also der halben Höhe, entsteht eine Pillenform.",
   "`rx` rounds all four corners with a radius of 12. If you only set `rx`, `ry` uses the same value; with "
   "`rx=\"30\"`, half the height, you get a pill shape.")

_g("form_ellipse",
   ["Wie zeichne ich eine Ellipse in SVG?", "Erstelle ein lila Oval als SVG.", "svg ellipse rx ry",
    "Wie mache ich einen gestreckten Kreis (Oval) in SVG?"],
   ["How do I draw an ellipse in SVG?", "Create a purple oval as an SVG.", "svg ellipse rx ry",
    "How do I make a stretched circle (oval) in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100" width="200" height="100">
     <ellipse cx="100" cy="50" rx="80" ry="35" fill="#a855f7"/>
   </svg>
   """,
   "`rx` ist der waagerechte und `ry` der senkrechte Radius um den Mittelpunkt (`cx`, `cy`). Sind beide gleich, "
   "entsteht ein Kreis.",
   "`rx` is the horizontal and `ry` the vertical radius around the center (`cx`, `cy`). If both are equal, you get "
   "a circle.")

_g("form_linie",
   ["Wie zeichne ich eine Linie in SVG?", "Erstelle eine schräge Linie als SVG.", "svg line element",
    "Wie verbinde ich zwei Punkte mit einer geraden Linie in SVG?"],
   ["How do I draw a line in SVG?", "Create a diagonal line as an SVG.", "svg line element example",
    "How do I connect two points with a straight line in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
     <line x1="10" y1="90" x2="90" y2="10" stroke="#111827" stroke-width="4" stroke-linecap="round"/>
   </svg>
   """,
   "Die Linie führt von (`x1`, `y1`) nach (`x2`, `y2`). Sie hat keine Fläche, deshalb braucht sie unbedingt "
   "`stroke`, sonst bleibt sie unsichtbar.",
   "The line runs from (`x1`, `y1`) to (`x2`, `y2`). It has no area, so it absolutely needs a `stroke`, otherwise "
   "it stays invisible.")

_g("form_gestrichelt",
   ["Wie zeichne ich eine gestrichelte Linie in SVG?", "Erstelle eine gestrichelte Linie als SVG.",
    "svg stroke-dasharray", "Wie mache ich eine Strichlinie in SVG?"],
   ["How do I draw a dashed line in SVG?", "Create a dashed line as an SVG.", "svg stroke-dasharray example",
    "How do I make a broken line in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 40" width="200" height="40">
     <line x1="10" y1="20" x2="190" y2="20" stroke="#64748b" stroke-width="4" stroke-dasharray="12 8"/>
   </svg>
   """,
   "`stroke-dasharray=\"12 8\"` wiederholt 12 Einheiten Strich und 8 Einheiten Lücke. Für eine gepunktete Linie "
   "nimmst du `stroke-dasharray=\"0 10\"` zusammen mit `stroke-linecap=\"round\"`.",
   "`stroke-dasharray=\"12 8\"` repeats 12 units of dash and 8 units of gap. For a dotted line, use "
   "`stroke-dasharray=\"0 10\"` together with `stroke-linecap=\"round\"`.")

_g("form_zickzack",
   ["Wie zeichne ich eine Zickzacklinie in SVG?", "Erstelle eine Zickzack-Linie mit polyline als SVG.",
    "svg polyline beispiel", "Wie verbinde ich mehrere Punkte zu einem offenen Linienzug in SVG?"],
   ["How do I draw a zigzag line in SVG?", "Create a zigzag line with polyline as an SVG.",
    "svg polyline example", "How do I connect several points into an open line in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 100" width="180" height="100">
     <polyline points="10,80 50,20 90,80 130,20 170,80" fill="none" stroke="#0ea5e9" stroke-width="6"
               stroke-linejoin="round" stroke-linecap="round"/>
   </svg>
   """,
   "Eine `<polyline>` verbindet die Punkte der Reihe nach, schließt die Form aber nicht. `fill=\"none\"` ist "
   "wichtig, weil SVG die Fläche zwischen den Punkten sonst schwarz füllen würde.",
   "A `<polyline>` connects the points in order but doesn't close the shape. `fill=\"none\"` matters because SVG "
   "would otherwise fill the area between the points in black.")

_g("form_dreieck",
   ["Wie zeichne ich ein Dreieck in SVG?", "Erstelle ein gelbes Dreieck als SVG.", "svg dreieck polygon",
    "Wie mache ich mit polygon ein Dreieck in SVG?"],
   ["How do I draw a triangle in SVG?", "Create a yellow triangle as an SVG.", "svg triangle polygon",
    "How do I make a triangle with polygon in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
     <polygon points="50,10 90,85 10,85" fill="#eab308"/>
   </svg>
   """,
   "`<polygon>` verbindet die drei Eckpunkte und schließt die Form automatisch. Jeder Punkt ist ein x,y-Paar, die "
   "Paare trennst du mit Leerzeichen.",
   "`<polygon>` connects the three corner points and closes the shape automatically. Each point is an x,y pair, "
   "and the pairs are separated by spaces.")

_g("form_sechseck",
   ["Wie zeichne ich ein Sechseck in SVG?", "Erstelle ein regelmäßiges Sechseck als SVG.", "svg hexagon polygon",
    "Wie berechne ich die Punkte für ein Sechseck in SVG?"],
   ["How do I draw a hexagon in SVG?", "Create a regular hexagon as an SVG.", "svg hexagon polygon example",
    "How do I calculate the points for a hexagon in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
     <polygon points="50,5 89,27.5 89,72.5 50,95 11,72.5 11,27.5" fill="#14b8a6"/>
   </svg>
   """,
   "Die sechs Ecken liegen auf einem Kreis mit Radius 45 um (50, 50), jeweils 60° voneinander entfernt "
   "(x = 50 + 45 · cos α, y = 50 + 45 · sin α). Die erste Ecke zeigt nach oben; für eine flache Oberkante drehst du "
   "die Form mit `transform=\"rotate(30 50 50)\"`.",
   "The six corners lie on a circle with radius 45 around (50, 50), 60° apart from each other "
   "(x = 50 + 45 · cos α, y = 50 + 45 · sin α). The first corner points up; for a flat top edge, rotate the shape "
   "with `transform=\"rotate(30 50 50)\"`.")

_g("form_stern",
   ["Wie zeichne ich einen gefüllten Stern in SVG?", "Erstelle einen goldenen fünfzackigen Stern mit polygon als SVG.",
    "svg stern polygon gefüllt", "Wie berechne ich die Punkte für einen Stern in SVG?"],
   ["How do I draw a filled star in SVG?", "Create a golden five-pointed star with polygon as an SVG.",
    "svg star polygon filled", "How do I calculate the points for a star in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
     <polygon points="50,8 61.2,37.6 92.8,39.1 68.1,58.9 76.5,89.4 50,72 23.5,89.4 31.9,58.9 7.2,39.1 38.8,37.6"
              fill="#facc15" stroke="#ca8a04" stroke-width="2" stroke-linejoin="round"/>
   </svg>
   """,
   "Die zehn Punkte wechseln zwischen einem äußeren Radius von 45 und einem inneren von 19 um den Mittelpunkt "
   "(50, 53), im Abstand von je 36°. So entstehen fünf gleichmäßige Zacken.",
   "The ten points alternate between an outer radius of 45 and an inner radius of 19 around the center (50, 53), "
   "36° apart. That gives five even points.")

_g("form_blockpfeil",
   ["Wie zeichne ich einen Blockpfeil als Fläche in SVG?", "Erstelle einen dicken blauen Pfeil nach rechts mit polygon.",
    "svg pfeil form polygon", "Wie mache ich einen gefüllten Pfeil aus einem einzigen Polygon in SVG?"],
   ["How do I draw a block arrow as a shape in SVG?", "Create a thick blue arrow pointing right with polygon.",
    "svg arrow shape polygon", "How do I make a filled arrow from a single polygon in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
     <polygon points="10,40 60,40 60,20 90,50 60,80 60,60 10,60" fill="#2563eb"/>
   </svg>
   """,
   "Der Pfeil ist ein `<polygon>` mit sieben Ecken: Schaft und Spitze in einem einzigen Umriss. Für einen Pfeil nach "
   "links spiegelst du ihn mit `transform=\"translate(100 0) scale(-1 1)\"`.",
   "The arrow is a `<polygon>` with seven corners: shaft and head in a single outline. For an arrow pointing left, "
   "mirror it with `transform=\"translate(100 0) scale(-1 1)\"`.")

_g("form_stoppschild",
   ["Wie zeichne ich ein Stoppschild (Achteck mit Text) in SVG?", "Erstelle ein rotes Achteck mit STOP als SVG.",
    "svg achteck polygon", "Wie berechne ich ein regelmäßiges Achteck in SVG?"],
   ["How do I draw a stop sign (octagon with text) in SVG?", "Create a red octagon with STOP as an SVG.",
    "svg octagon polygon", "How do I calculate a regular octagon in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
     <polygon points="32.8,8.4 67.2,8.4 91.6,32.8 91.6,67.2 67.2,91.6 32.8,91.6 8.4,67.2 8.4,32.8"
              fill="#dc2626" stroke="#ffffff" stroke-width="3"/>
     <text x="50" y="50" text-anchor="middle" dominant-baseline="central"
           font-family="Arial, Helvetica, sans-serif" font-size="24" font-weight="bold" fill="#ffffff">STOP</text>
   </svg>
   """,
   "Die acht Ecken liegen auf einem Kreis mit Radius 45 und sind um 22,5° versetzt, damit oben eine waagerechte "
   "Kante entsteht. `text-anchor=\"middle\"` und `dominant-baseline=\"central\"` setzen den Text genau in die Mitte.",
   "The eight corners lie on a circle with radius 45 and are offset by 22.5° so that there is a horizontal edge "
   "at the top. `text-anchor=\"middle\"` and `dominant-baseline=\"central\"` put the text exactly in the middle.")

_g("form_drei_formen",
   ["Wie zeichne ich Kreis, Quadrat und Dreieck nebeneinander in einem SVG?",
    "Erstelle ein SVG mit drei Grundformen in einer Reihe.", "svg mehrere formen nebeneinander",
    "Zeig mir ein SVG mit einem roten Kreis, einem grünen Quadrat und einem blauen Dreieck."],
   ["How do I draw a circle, a square and a triangle side by side in one SVG?",
    "Create an SVG with three basic shapes in a row.", "svg several shapes side by side",
    "Show me an SVG with a red circle, a green square and a blue triangle."],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 100" width="300" height="100">
     <circle cx="50" cy="50" r="35" fill="#ef4444"/>
     <rect x="115" y="15" width="70" height="70" fill="#22c55e"/>
     <polygon points="250,15 285,85 215,85" fill="#3b82f6"/>
   </svg>
   """,
   "Jede Form steht in ihrem eigenen Drittel der 300 Einheiten breiten viewBox und ist darin zentriert. Würden sich "
   "Formen überlappen, läge die später im Code stehende oben.",
   "Each shape sits centered in its own third of the 300-unit-wide viewBox. If shapes overlapped, the one that "
   "comes later in the code would be on top.")

_g("form_transparenz",
   ["Wie mache ich überlappende halbtransparente Kreise in SVG?", "Erstelle ein Venn-Diagramm mit drei Kreisen als SVG.",
    "svg fill-opacity überlappung", "Wie mischen sich die Farben überlappender Formen in SVG?"],
   ["How do I make overlapping semi-transparent circles in SVG?", "Create a Venn diagram with three circles as an SVG.",
    "svg fill-opacity overlap", "How do the colors of overlapping shapes blend in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 160" width="200" height="160">
     <circle cx="75" cy="60" r="45" fill="#ef4444" fill-opacity="0.6"/>
     <circle cx="125" cy="60" r="45" fill="#3b82f6" fill-opacity="0.6"/>
     <circle cx="100" cy="100" r="45" fill="#22c55e" fill-opacity="0.6"/>
   </svg>
   """,
   "`fill-opacity=\"0.6\"` macht nur die Füllung zu 60 % deckend, sodass sich die Farben in den Überschneidungen "
   "mischen. `opacity` würde dagegen das ganze Element einschließlich Rand durchsichtig machen.",
   "`fill-opacity=\"0.6\"` makes only the fill 60% opaque, so the colors blend where the circles overlap. "
   "`opacity`, on the other hand, would make the whole element including its border transparent.")


# ============================================================================ Pfade
_kat("pfade")

_g("pfad_m_l",
   ["Was bedeuten M und L im d-Attribut eines SVG-Pfads?", "Erkläre die Pfadbefehle M und L an einem Beispiel.",
    "svg path M L erklärt", "Wie zeichne ich mit path zwei getrennte Linienzüge?"],
   ["What do M and L mean in the d attribute of an SVG path?", "Explain the path commands M and L with an example.",
    "svg path M L explained", "How do I draw two separate line segments with one path?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100" width="200" height="100">
     <path d="M20 80 L60 20 L100 80 M120 50 L180 50" fill="none" stroke="#2563eb" stroke-width="4"/>
   </svg>
   """,
   "`M` (moveto) setzt den Stift ab, ohne zu zeichnen, `L` (lineto) zieht eine gerade Linie zum angegebenen Punkt. "
   "Das zweite `M` beginnt deshalb ein neues Teilstück, ohne es mit dem ersten zu verbinden.",
   "`M` (moveto) lifts the pen and moves it without drawing, and `L` (lineto) draws a straight line to the given "
   "point. The second `M` therefore starts a new segment without connecting it to the first.")

_g("pfad_h_v",
   ["Was machen H und V in einem SVG-Pfad?", "Zeichne eine Treppe mit den Pfadbefehlen H und V.",
    "svg path H V treppe", "Wie zeichne ich waagerechte und senkrechte Linien kurz im path?"],
   ["What do H and V do in an SVG path?", "Draw a staircase with the path commands H and V.",
    "svg path H V staircase", "How do I write horizontal and vertical lines briefly in a path?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
     <path d="M10 90 H35 V65 H60 V40 H85 V15" fill="none" stroke="#7c3aed" stroke-width="4" stroke-linejoin="round"/>
   </svg>
   """,
   "`H` zieht eine waagerechte Linie zur angegebenen x-Koordinate, `V` eine senkrechte zur y-Koordinate. So "
   "brauchst du pro Stufe nur eine Zahl statt eines Punktpaars.",
   "`H` draws a horizontal line to the given x coordinate and `V` a vertical line to the given y coordinate. That "
   "way each step needs only one number instead of a pair of coordinates.")

_g("pfad_z",
   ["Wofür steht Z in einem SVG-Pfad?", "Wie schließe ich einen Pfad in SVG?", "svg path Z closepath",
    "Zeichne ein geschlossenes Dreieck mit path und Z."],
   ["What does Z stand for in an SVG path?", "How do I close a path in SVG?", "svg path Z closepath",
    "Draw a closed triangle with path and Z."],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
     <path d="M50 10 L90 90 L10 90 Z" fill="#f59e0b" stroke="#92400e" stroke-width="4" stroke-linejoin="round"/>
   </svg>
   """,
   "`Z` schließt den Pfad mit einer geraden Linie zurück zum Startpunkt. Ohne `Z` würde die Füllung zwar trotzdem "
   "geschlossen, der Rand an der linken Seite aber fehlen.",
   "`Z` closes the path with a straight line back to the starting point. Without `Z` the fill would still be "
   "closed, but the border on the left side would be missing.")

_g("pfad_c",
   ["Wie funktioniert der C-Befehl (kubische Bézierkurve) in SVG?", "Zeichne eine kubische Bézierkurve mit sichtbaren Kontrollpunkten.",
    "svg path C bezier erklärt", "Wie zeichne ich eine geschwungene Kurve mit C in SVG?"],
   ["How does the C command (cubic Bézier curve) work in SVG?", "Draw a cubic Bézier curve with visible control points.",
    "svg path C bezier explained", "How do I draw a smooth curve with C in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 120" width="200" height="120">
     <path d="M20 100 L50 20 M150 20 L180 100" fill="none" stroke="#94a3b8" stroke-dasharray="4 4"/>
     <path d="M20 100 C50 20, 150 20, 180 100" fill="none" stroke="#2563eb" stroke-width="4"/>
     <circle cx="50" cy="20" r="4" fill="#ef4444"/>
     <circle cx="150" cy="20" r="4" fill="#ef4444"/>
   </svg>
   """,
   "`C` erwartet zwei Kontrollpunkte und einen Endpunkt: `C50 20, 150 20, 180 100`. Die Kurve startet in Richtung "
   "des ersten Kontrollpunkts und kommt aus Richtung des zweiten am Ziel an; die roten Punkte und gestrichelten "
   "Linien machen die Kontrollpunkte sichtbar.",
   "`C` takes two control points and an end point: `C50 20, 150 20, 180 100`. The curve leaves in the direction of "
   "the first control point and arrives from the direction of the second; the red dots and dashed lines show the "
   "control points.")

_g("pfad_q",
   ["Wie funktioniert der Q-Befehl (quadratische Bézierkurve) in SVG?", "Zeichne eine quadratische Kurve mit Q und markiertem Kontrollpunkt.",
    "svg path Q erklärt", "Was ist der Unterschied zwischen Q und C bei SVG-Pfaden?"],
   ["How does the Q command (quadratic Bézier curve) work in SVG?", "Draw a quadratic curve with Q and a marked control point.",
    "svg path Q explained", "What is the difference between Q and C in SVG paths?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 120" width="200" height="120">
     <path d="M20 100 L100 10 L180 100" fill="none" stroke="#94a3b8" stroke-dasharray="4 4"/>
     <path d="M20 100 Q100 10 180 100" fill="none" stroke="#16a34a" stroke-width="4"/>
     <circle cx="100" cy="10" r="4" fill="#ef4444"/>
   </svg>
   """,
   "`Q` hat nur einen Kontrollpunkt (rot markiert), auf den die Kurve von beiden Enden aus zuläuft; `C` hat dagegen "
   "zwei und erlaubt dadurch S-Formen. Die Kurve erreicht den Kontrollpunkt nicht, ihr höchster Punkt liegt auf "
   "halbem Weg zwischen Grundlinie und Kontrollpunkt.",
   "`Q` has only one control point (marked in red) that the curve heads towards from both ends; `C` has two, which "
   "allows S shapes. The curve never reaches the control point; its highest point lies halfway between the baseline "
   "and the control point.")

_g("pfad_s",
   ["Was macht der S-Befehl in einem SVG-Pfad?", "Zeichne eine glatte S-Kurve mit C und S.",
    "svg path S smooth curve", "Wie setze ich eine Bézierkurve in SVG ohne Knick fort?"],
   ["What does the S command do in an SVG path?", "Draw a smooth S curve with C and S.",
    "svg path S smooth curve example", "How do I continue a Bézier curve in SVG without a kink?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 120" width="220" height="120">
     <path d="M10 60 C40 0, 80 0, 110 60 S180 120, 210 60" fill="none" stroke="#db2777" stroke-width="4"/>
   </svg>
   """,
   "`S` setzt eine Bézierkurve glatt fort: Der erste Kontrollpunkt wird automatisch am Endpunkt der vorherigen Kurve "
   "gespiegelt, sodass du nur den zweiten Kontrollpunkt und das Ziel angibst. So entsteht eine S-förmige Welle ohne "
   "Knick.",
   "`S` continues a Bézier curve smoothly: the first control point is mirrored automatically at the end point of "
   "the previous curve, so you only give the second control point and the target. The result is an S-shaped wave "
   "without a kink.")

_g("pfad_a",
   ["Wie funktioniert der A-Befehl (Bogen) in einem SVG-Pfad?", "Erkläre die sieben Werte des Arc-Befehls in SVG.",
    "svg path A arc erklärt", "Wie zeichne ich einen Halbkreis mit dem Bogenbefehl in SVG?"],
   ["How does the A command (arc) work in an SVG path?", "Explain the seven values of the arc command in SVG.",
    "svg path A arc explained", "How do I draw a half circle with the arc command in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 120" width="200" height="120">
     <path d="M20 100 A80 80 0 0 1 180 100" fill="none" stroke="#ea580c" stroke-width="4"/>
   </svg>
   """,
   "`A80 80 0 0 1 180 100` bedeutet: Radien 80 und 80, keine Drehung, kleiner Bogen (`0`), im Uhrzeigersinn (`1`) "
   "bis zum Punkt (180, 100). Mit `0` als fünftem Wert würde der Bogen gegen den Uhrzeigersinn nach unten statt "
   "nach oben laufen.",
   "`A80 80 0 0 1 180 100` means: radii 80 and 80, no rotation, small arc (`0`), clockwise (`1`) to the point "
   "(180, 100). With `0` as the fifth value, the arc would run counterclockwise downwards instead of upwards.")

_g("pfad_kreisbogen",
   ["Wie zeichne ich einen Dreiviertelkreis als Bogen in SVG?", "Erstelle einen offenen Kreisbogen über 270 Grad als SVG.",
    "svg kreisbogen large-arc-flag", "Wann muss ich beim SVG-Bogen das large-arc-Flag auf 1 setzen?"],
   ["How do I draw a three-quarter circle arc in SVG?", "Create an open circular arc spanning 270 degrees as an SVG.",
    "svg circular arc large-arc-flag", "When do I need to set the large-arc flag to 1 in an SVG arc?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
     <path d="M50 10 A40 40 0 1 1 10 50" fill="none" stroke="#0891b2" stroke-width="8" stroke-linecap="round"/>
   </svg>
   """,
   "Der Bogen beginnt oben bei (50, 10) und läuft im Uhrzeigersinn um den Mittelpunkt (50, 50) bis nach links zu "
   "(10, 50). Weil er mehr als einen Halbkreis umfasst, muss das large-arc-Flag (der vierte Wert) auf `1` stehen.",
   "The arc starts at the top at (50, 10) and runs clockwise around the center (50, 50) to the left at (10, 50). "
   "Because it covers more than half a circle, the large-arc flag (the fourth value) must be `1`.")

_g("pfad_tortenstueck",
   ["Wie zeichne ich ein Tortenstück (Kreissegment) in SVG?", "Erstelle ein Viertel-Tortenstück auf einem grauen Kreis als SVG.",
    "svg pie slice path", "Wie mache ich einen Kreisausschnitt mit path und A?"],
   ["How do I draw a pie slice (circle sector) in SVG?", "Create a quarter pie slice on a gray circle as an SVG.",
    "svg pie slice path example", "How do I make a circle sector with path and A?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
     <circle cx="50" cy="50" r="40" fill="#e5e7eb"/>
     <path d="M50 50 L50 10 A40 40 0 0 1 90 50 Z" fill="#8b5cf6"/>
   </svg>
   """,
   "Der Pfad geht vom Mittelpunkt (50, 50) nach oben, zieht mit `A` einen Viertelkreis bis (90, 50) und kehrt mit "
   "`Z` zum Mittelpunkt zurück. Der graue Kreis darunter zeigt die restliche Torte.",
   "The path goes from the center (50, 50) upwards, draws a quarter circle to (90, 50) with `A` and returns to the "
   "center with `Z`. The gray circle underneath shows the rest of the pie.")

_g("pfad_herz",
   ["Wie zeichne ich ein gefülltes rotes Herz mit einem SVG-Pfad?", "Erstelle ein Herz aus Bézierkurven als SVG.",
    "svg herz path gefüllt", "Wie sieht der path-Code für eine symmetrische Herzform aus?"],
   ["How do I draw a filled red heart with an SVG path?", "Create a heart from Bézier curves as an SVG.",
    "svg heart path filled", "What does the path code for a symmetrical heart shape look like?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
     <path d="M50 88 C50 88 10 63 10 37 C10 22 21 12 34 12 C42 12 47 17 50 23
              C53 17 58 12 66 12 C79 12 90 22 90 37 C90 63 50 88 50 88 Z" fill="#e11d48"/>
   </svg>
   """,
   "Das Herz besteht aus sechs kubischen Bézierkurven, die von der Spitze unten über die linke Rundung zur Mulde in "
   "der Mitte und spiegelbildlich zurück führen. Die x-Werte der rechten Hälfte sind jeweils 100 minus die der "
   "linken, deshalb ist das Herz exakt symmetrisch.",
   "The heart consists of six cubic Bézier curves running from the bottom tip over the left lobe to the dip in the "
   "middle and back in mirror image. Every x value on the right half is 100 minus the one on the left, so the "
   "heart is exactly symmetrical.")

_g("pfad_welle",
   ["Wie zeichne ich eine Wellenlinie in SVG?", "Erstelle eine Welle mit den Pfadbefehlen Q und T.",
    "svg wave path", "Wie mache ich eine gleichmäßige Wellenlinie mit path?"],
   ["How do I draw a wavy line in SVG?", "Create a wave with the path commands Q and T.", "svg wave path example",
    "How do I make an even wavy line with path?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100" width="200" height="100">
     <path d="M0 50 Q25 20 50 50 T100 50 T150 50 T200 50" fill="none" stroke="#0284c7" stroke-width="4"/>
   </svg>
   """,
   "`Q25 20 50 50` zeichnet den ersten Wellenberg, jedes `T` setzt die Kurve mit automatisch gespiegeltem "
   "Kontrollpunkt fort. So wechseln sich Berg und Tal ab, und du gibst nur noch die Endpunkte an.",
   "`Q25 20 50 50` draws the first crest, and each `T` continues the curve with an automatically mirrored control "
   "point. That way crests and troughs alternate and you only give the end points.")

_g("pfad_relativ",
   ["Was ist der Unterschied zwischen Groß- und Kleinbuchstaben in SVG-Pfaden?", "Zeichne ein Quadrat mit relativen Pfadbefehlen.",
    "svg path relative befehle h v", "Wann nehme ich l statt L im path?"],
   ["What is the difference between uppercase and lowercase letters in SVG paths?", "Draw a square with relative path commands.",
    "svg path relative commands h v", "When do I use l instead of L in a path?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
     <path d="M20 20 h60 v60 h-60 z" fill="#fde68a" stroke="#b45309" stroke-width="4"/>
   </svg>
   """,
   "Kleinbuchstaben wie `h`, `v` und `l` sind relativ: `h60` heißt „60 Einheiten nach rechts vom aktuellen Punkt“, "
   "`h-60` wieder zurück nach links. Großbuchstaben (`H60`) meinen dagegen absolute Koordinaten in der viewBox.",
   "Lowercase letters such as `h`, `v` and `l` are relative: `h60` means \"60 units to the right of the current "
   "point\" and `h-60` goes back to the left. Uppercase letters (`H60`) mean absolute coordinates in the viewBox.")

_g("pfad_sprechblase",
   ["Wie zeichne ich eine Sprechblase in SVG?", "Erstelle eine Sprechblase mit runden Ecken und Zipfel als SVG-Pfad.",
    "svg speech bubble path", "Wie mache ich eine Comic-Sprechblase in SVG?"],
   ["How do I draw a speech bubble in SVG?", "Create a speech bubble with rounded corners and a tail as an SVG path.",
    "svg speech bubble path example", "How do I make a comic speech bubble in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
     <path d="M20 10 H80 A10 10 0 0 1 90 20 V55 A10 10 0 0 1 80 65 H45 L30 85 L32 65 H20
              A10 10 0 0 1 10 55 V20 A10 10 0 0 1 20 10 Z"
           fill="#e0f2fe" stroke="#334155" stroke-width="3" stroke-linejoin="round"/>
   </svg>
   """,
   "Der Pfad läuft im Uhrzeigersinn um die Blase; jede Ecke ist ein Viertelkreis mit `A10 10 0 0 1`. Unten links "
   "knickt er mit `L30 85 L32 65` zum Zipfel aus, bevor er die Unterkante fortsetzt.",
   "The path runs clockwise around the bubble; each corner is a quarter circle with `A10 10 0 0 1`. At the bottom "
   "left it branches out to the tail with `L30 85 L32 65` before continuing along the bottom edge.")

_g("pfad_tropfen",
   ["Wie zeichne ich einen Wassertropfen in SVG?", "Erstelle eine Tropfenform mit Bézierkurven und Bogen als SVG.",
    "svg tropfen path", "Wie verbinde ich Kurven und Bögen ohne Knick in einem SVG-Pfad?"],
   ["How do I draw a water drop in SVG?", "Create a drop shape with Bézier curves and an arc as an SVG.",
    "svg drop path", "How do I join curves and arcs without a kink in an SVG path?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
     <path d="M50 5 C50 5 20 40 20 65 A30 30 0 0 0 80 65 C80 40 50 5 50 5 Z" fill="#38bdf8"/>
   </svg>
   """,
   "Zwei Bézierkurven bilden die Spitze oben, der Bogen `A30 30 0 0 0 80 65` den runden Boden. Weil die "
   "Kontrollpunkte `20 40` und `80 40` senkrecht über den Bogenenden liegen, gehen Kurven und Bogen ohne Knick "
   "ineinander über.",
   "Two Bézier curves form the tip at the top, and the arc `A30 30 0 0 0 80 65` the round bottom. Because the "
   "control points `20 40` and `80 40` sit directly above the ends of the arc, curves and arc join without a "
   "kink.")


# ============================================================================ Farbverläufe
_kat("verlaeufe")

_g("verlauf_linear",
   ["Wie mache ich einen linearen Farbverlauf in SVG?", "Erstelle ein Rechteck mit Verlauf von Blau nach Lila als SVG.",
    "svg linearGradient beispiel", "Wie fülle ich eine Form in SVG mit einem Farbverlauf von links nach rechts?"],
   ["How do I make a linear gradient in SVG?", "Create a rectangle with a gradient from blue to purple as an SVG.",
    "svg linearGradient example", "How do I fill a shape in SVG with a left-to-right gradient?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100" width="200" height="100">
     <defs>
       <linearGradient id="blue-purple" x1="0" y1="0" x2="1" y2="0">
         <stop offset="0" stop-color="#3b82f6"/>
         <stop offset="1" stop-color="#9333ea"/>
       </linearGradient>
     </defs>
     <rect x="10" y="10" width="180" height="80" rx="12" fill="url(#blue-purple)"/>
   </svg>
   """,
   "Der Verlauf steht in `<defs>` und wird über seine `id` mit `fill=\"url(#blue-purple)\"` benutzt. `x1=\"0\" "
   "x2=\"1\"` lässt ihn von links nach rechts laufen, die `<stop>`-Elemente legen die Farben an Anfang und Ende fest.",
   "The gradient lives in `<defs>` and is used via its `id` with `fill=\"url(#blue-purple)\"`. `x1=\"0\" x2=\"1\"` "
   "makes it run from left to right, and the `<stop>` elements set the colors at the start and the end.",
   follow=[("Und wie läuft der Verlauf diagonal?", "And how do I make the gradient run diagonally?",
            S("""
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100" width="200" height="100">
                <defs>
                  <linearGradient id="blue-purple" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stop-color="#3b82f6"/>
                    <stop offset="1" stop-color="#9333ea"/>
                  </linearGradient>
                </defs>
                <rect x="10" y="10" width="180" height="80" rx="12" fill="url(#blue-purple)"/>
              </svg>
              """),
            "Mit `x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"` läuft der Verlauf von der linken oberen zur rechten unteren "
            "Ecke der Form.",
            "With `x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"` the gradient runs from the top left to the bottom right "
            "corner of the shape.")])

_g("verlauf_vertikal",
   ["Wie mache ich einen senkrechten Farbverlauf in SVG?", "Erstelle einen Himmel mit Verlauf von oben nach unten als SVG.",
    "svg gradient von oben nach unten", "Wie drehe ich einen linearGradient auf vertikal?"],
   ["How do I make a vertical gradient in SVG?", "Create a sky with a top-to-bottom gradient as an SVG.",
    "svg gradient top to bottom", "How do I make a linearGradient vertical?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
     <defs>
       <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
         <stop offset="0" stop-color="#1e3a8a"/>
         <stop offset="1" stop-color="#93c5fd"/>
       </linearGradient>
     </defs>
     <rect width="200" height="200" fill="url(#sky)"/>
     <path d="M0 160 Q100 110 200 160 V200 H0 Z" fill="#15803d"/>
   </svg>
   """,
   "Mit `x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"` läuft der Verlauf von oben nach unten, hier von Dunkelblau zu "
   "Hellblau. Die Werte beziehen sich standardmäßig auf die Größe der gefüllten Form, 0 ist oben und 1 unten.",
   "With `x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"` the gradient runs from top to bottom, here from dark blue to light "
   "blue. By default the values refer to the size of the filled shape, with 0 at the top and 1 at the bottom.")

_g("verlauf_radial",
   ["Wie mache ich einen radialen Farbverlauf in SVG?", "Erstelle eine Kugel mit Glanzlicht per radialGradient als SVG.",
    "svg radialGradient kugel", "Wie verschiebe ich den hellen Punkt eines radialen Verlaufs in SVG?"],
   ["How do I make a radial gradient in SVG?", "Create a sphere with a highlight using radialGradient as an SVG.",
    "svg radialGradient sphere", "How do I move the bright spot of a radial gradient in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
     <defs>
       <radialGradient id="ball" cx="0.5" cy="0.5" r="0.5" fx="0.35" fy="0.3">
         <stop offset="0" stop-color="#ffffff"/>
         <stop offset="0.3" stop-color="#60a5fa"/>
         <stop offset="1" stop-color="#1e3a8a"/>
       </radialGradient>
     </defs>
     <circle cx="100" cy="100" r="80" fill="url(#ball)"/>
   </svg>
   """,
   "`cx`, `cy` und `r` legen den äußeren Kreis des Verlaufs fest, `fx` und `fy` verschieben den Brennpunkt nach "
   "oben links. Dadurch sitzt das helle Glanzlicht nicht in der Mitte, und der Kreis wirkt wie eine Kugel.",
   "`cx`, `cy` and `r` define the outer circle of the gradient, and `fx` and `fy` move the focal point to the top "
   "left. That puts the bright highlight off-center and makes the circle look like a sphere.")

_g("verlauf_regenbogen",
   ["Wie mache ich einen Farbverlauf mit mehreren Farben in SVG?", "Erstelle einen Regenbogen-Verlauf als SVG.",
    "svg gradient mehrere stops", "Wie viele stop-Elemente darf ein SVG-Verlauf haben?"],
   ["How do I make a gradient with several colors in SVG?", "Create a rainbow gradient as an SVG.",
    "svg gradient multiple stops", "How many stop elements can an SVG gradient have?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 60" width="300" height="60">
     <defs>
       <linearGradient id="rainbow">
         <stop offset="0" stop-color="#ef4444"/>
         <stop offset="0.2" stop-color="#f97316"/>
         <stop offset="0.4" stop-color="#eab308"/>
         <stop offset="0.6" stop-color="#22c55e"/>
         <stop offset="0.8" stop-color="#3b82f6"/>
         <stop offset="1" stop-color="#8b5cf6"/>
       </linearGradient>
     </defs>
     <rect x="10" y="10" width="280" height="40" rx="20" fill="url(#rainbow)"/>
   </svg>
   """,
   "Ein Verlauf kann beliebig viele `<stop>`-Elemente haben; `offset` gibt die Position von 0 bis 1 an. Ohne "
   "`x1` und `x2` läuft ein `linearGradient` standardmäßig von links nach rechts.",
   "A gradient can have any number of `<stop>` elements; `offset` sets the position from 0 to 1. Without `x1` and "
   "`x2` a `linearGradient` runs from left to right by default.")

_g("verlauf_transparenz",
   ["Wie mache ich einen Verlauf, der ins Transparente übergeht, in SVG?", "Erstelle einen Ausblende-Effekt mit stop-opacity als SVG.",
    "svg gradient transparent stop-opacity", "Wie blende ich Inhalte in SVG nach unten weich aus?"],
   ["How do I make a gradient that fades to transparent in SVG?", "Create a fade-out effect with stop-opacity as an SVG.",
    "svg gradient transparent stop-opacity", "How do I softly fade content out towards the bottom in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 120" width="200" height="120">
     <defs>
       <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
         <stop offset="0" stop-color="#ffffff" stop-opacity="0"/>
         <stop offset="1" stop-color="#ffffff" stop-opacity="1"/>
       </linearGradient>
     </defs>
     <rect width="70" height="120" fill="#ef4444"/>
     <rect x="70" width="60" height="120" fill="#22c55e"/>
     <rect x="130" width="70" height="120" fill="#3b82f6"/>
     <rect width="200" height="120" fill="url(#fade)"/>
   </svg>
   """,
   "`stop-opacity` legt die Deckkraft einer Verlaufsfarbe fest: Oben ist das Weiß unsichtbar (0), unten deckend "
   "(1). Das oberste Rechteck liegt über den drei Farbstreifen und blendet sie so nach unten weich aus.",
   "`stop-opacity` sets the opacity of a gradient color: at the top the white is invisible (0), at the bottom it is "
   "opaque (1). The top rectangle lies over the three color stripes and fades them out softly towards the bottom.")

_g("verlauf_rand",
   ["Wie gebe ich dem Rand einer Form einen Farbverlauf in SVG?", "Erstelle einen Ring mit Verlauf im stroke als SVG.",
    "svg stroke gradient", "Kann man in SVG einen Verlauf für stroke statt fill verwenden?"],
   ["How do I give the outline of a shape a gradient in SVG?", "Create a ring with a gradient stroke as an SVG.",
    "svg stroke gradient example", "Can I use a gradient for stroke instead of fill in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">
     <defs>
       <linearGradient id="ring" x1="0" y1="0" x2="1" y2="1">
         <stop offset="0" stop-color="#f472b6"/>
         <stop offset="1" stop-color="#6366f1"/>
       </linearGradient>
     </defs>
     <circle cx="60" cy="60" r="45" fill="none" stroke="url(#ring)" stroke-width="12"/>
   </svg>
   """,
   "Ein Verlauf funktioniert auch als Randfarbe: `stroke=\"url(#ring)\"` statt `fill`. Mit `x1=\"0\" y1=\"0\" "
   "x2=\"1\" y2=\"1\"` läuft er diagonal von oben links nach unten rechts.",
   "A gradient also works as a stroke color: `stroke=\"url(#ring)\"` instead of `fill`. With `x1=\"0\" "
   "y1=\"0\" x2=\"1\" y2=\"1\"` it runs diagonally from top left to bottom right.")


# ============================================================================ Muster
_kat("muster")

_g("muster_punkte",
   ["Wie mache ich ein Punktmuster in SVG?", "Erstelle eine Fläche mit gepunktetem Muster (pattern) als SVG.",
    "svg pattern punkte", "Wie funktioniert das pattern-Element in SVG?"],
   ["How do I make a dot pattern in SVG?", "Create an area filled with a polka dot pattern as an SVG.",
    "svg pattern dots", "How does the pattern element work in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
     <defs>
       <pattern id="dots" width="20" height="20" patternUnits="userSpaceOnUse">
         <circle cx="10" cy="10" r="4" fill="#2563eb"/>
       </pattern>
     </defs>
     <rect width="200" height="200" fill="url(#dots)"/>
   </svg>
   """,
   "Das `<pattern>` ist eine 20 × 20 große Kachel mit einem Punkt, die sich über die ganze Fläche wiederholt. "
   "`patternUnits=\"userSpaceOnUse\"` sorgt dafür, dass `width` und `height` in viewBox-Einheiten gelten und nicht "
   "relativ zur Form.",
   "The `<pattern>` is a 20 × 20 tile with one dot that repeats across the whole area. "
   "`patternUnits=\"userSpaceOnUse\"` makes `width` and `height` count in viewBox units instead of relative to "
   "the shape.")

_g("muster_streifen",
   ["Wie mache ich ein diagonales Streifenmuster in SVG?", "Erstelle schräge Streifen mit pattern als SVG.",
    "svg pattern streifen patternTransform", "Wie drehe ich ein Muster in SVG um 45 Grad?"],
   ["How do I make a diagonal stripe pattern in SVG?", "Create slanted stripes with pattern as an SVG.",
    "svg pattern stripes patternTransform", "How do I rotate a pattern by 45 degrees in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
     <defs>
       <pattern id="stripes" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
         <rect width="16" height="16" fill="#fef3c7"/>
         <rect width="8" height="16" fill="#f59e0b"/>
       </pattern>
     </defs>
     <rect width="200" height="200" fill="url(#stripes)"/>
   </svg>
   """,
   "Die Kachel ist zur Hälfte kräftig gelb und zur Hälfte blassgelb, so entstehen senkrechte Streifen. "
   "`patternTransform=\"rotate(45)\"` dreht das ganze Muster um 45°, ohne die gefüllte Form selbst zu drehen.",
   "The tile is half amber and half pale yellow, which creates vertical stripes. `patternTransform=\"rotate(45)\"` "
   "rotates the whole pattern by 45° without rotating the filled shape itself.")

_g("muster_schachbrett",
   ["Wie mache ich ein Schachbrettmuster in SVG?", "Erstelle ein schwarz-weißes Karomuster mit pattern als SVG.",
    "svg schachbrett pattern", "Wie baue ich die Kachel für ein Schachbrett in SVG?"],
   ["How do I make a checkerboard pattern in SVG?", "Create a black and white checker pattern with pattern as an SVG.",
    "svg checkerboard pattern", "How do I build the tile for a checkerboard in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
     <defs>
       <pattern id="checker" width="40" height="40" patternUnits="userSpaceOnUse">
         <rect width="40" height="40" fill="#ffffff"/>
         <rect width="20" height="20" fill="#111827"/>
         <rect x="20" y="20" width="20" height="20" fill="#111827"/>
       </pattern>
     </defs>
     <rect width="200" height="200" fill="url(#checker)"/>
   </svg>
   """,
   "Eine 40 × 40 große Kachel enthält zwei schwarze Felder diagonal gegenüber auf weißem Grund. Aneinandergereiht "
   "ergibt das ein Schachbrett mit 20 × 20 großen Feldern.",
   "A 40 × 40 tile contains two black squares diagonally opposite each other on a white background. Repeated, this "
   "gives a checkerboard with 20 × 20 squares.")

_g("muster_raster",
   ["Wie zeichne ich ein Gitter wie auf Karopapier in SVG?", "Erstelle ein Rasterlinien-Muster mit pattern als SVG.",
    "svg grid pattern linien", "Wie mache ich ein Hintergrundraster in SVG?"],
   ["How do I draw a grid like on graph paper in SVG?", "Create a grid line pattern with pattern as an SVG.",
    "svg grid pattern lines", "How do I make a background grid in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
     <defs>
       <pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse">
         <path d="M0 19.5 H19.5 V0" fill="none" stroke="#94a3b8"/>
       </pattern>
     </defs>
     <rect width="200" height="200" fill="url(#grid)"/>
     <rect x="0.5" y="0.5" width="199" height="199" fill="none" stroke="#94a3b8"/>
   </svg>
   """,
   "Jede 20 × 20 große Kachel zeichnet nur ihre untere und rechte Kante; aneinandergereiht ergibt das ein Raster. Die "
   "Linien liegen um 0,5 nach innen versetzt, damit der 1 Einheit breite Strich nicht am Kachelrand abgeschnitten "
   "wird, und der Rahmen ergänzt die obere und linke Außenkante.",
   "Each 20 × 20 tile draws only its bottom and right edge; repeated, this gives a grid. The lines are offset 0.5 "
   "inwards so the 1-unit stroke isn't cut off at the tile edge, and the frame adds the top and left outer edge.")


# ============================================================================ clipPath und mask
_kat("clip_mask")

_g("clip_kreis",
   ["Wie schneide ich Inhalte in SVG kreisförmig zu?", "Wie funktioniert clipPath in SVG?",
    "svg clipPath kreis beispiel", "Zeig mir, wie ich drei Farbstreifen mit clipPath in einen Kreis zuschneide."],
   ["How do I crop content to a circle in SVG?", "How does clipPath work in SVG?", "svg clipPath circle example",
    "Show me how to crop three color stripes into a circle with clipPath."],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
     <defs>
       <clipPath id="circle-clip">
         <circle cx="100" cy="100" r="80"/>
       </clipPath>
     </defs>
     <g clip-path="url(#circle-clip)">
       <rect width="200" height="70" fill="#0ea5e9"/>
       <rect y="70" width="200" height="60" fill="#facc15"/>
       <rect y="130" width="200" height="70" fill="#16a34a"/>
     </g>
   </svg>
   """,
   "Der Kreis im `<clipPath>` wird nicht gezeichnet, sondern dient als Schablone: Von der Gruppe bleibt nur sichtbar, "
   "was innerhalb des Kreises liegt. Ein Clip-Pfad schneidet hart ab; für weiche Übergänge brauchst du eine `<mask>`.",
   "The circle inside the `<clipPath>` isn't drawn but acts as a stencil: only the part of the group that lies "
   "inside the circle stays visible. A clip path cuts hard edges; for soft transitions you need a `<mask>`.")

_g("clip_bild_rund",
   ["Wie zeige ich ein Profilbild in SVG rund an?", "Wie schneide ich ein Foto in SVG kreisförmig zu?",
    "svg image rund clipPath avatar", "Erstelle ein rundes Avatar-Bild mit Rahmen als SVG."],
   ["How do I display a profile picture as a circle in SVG?", "How do I crop a photo into a circle in SVG?",
    "svg image round clipPath avatar", "Create a round avatar image with a frame as an SVG."],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
     <defs>
       <clipPath id="avatar">
         <circle cx="100" cy="100" r="90"/>
       </clipPath>
     </defs>
     <image href="«profilbild§profile».jpg" width="200" height="200" preserveAspectRatio="xMidYMid slice"
            clip-path="url(#avatar)"/>
     <circle cx="100" cy="100" r="90" fill="none" stroke="#cbd5e1" stroke-width="6"/>
   </svg>
   """,
   "`preserveAspectRatio=\"xMidYMid slice\"` füllt das Quadrat wie `object-fit: cover`, und der `clipPath` schneidet "
   "alles außerhalb des Kreises ab. Der zusätzliche Kreis mit `stroke` zeichnet einen Rahmen um das runde Bild.",
   "`preserveAspectRatio=\"xMidYMid slice\"` fills the square like `object-fit: cover`, and the `clipPath` cuts off "
   "everything outside the circle. The extra circle with a `stroke` draws a frame around the round image.",
   follow=[("Warum wird das Bild nicht angezeigt, wenn ich die SVG mit <img> einbinde?",
            "Why doesn't the photo show up when I embed the SVG with <img>?",
            HT("""
               <div class="avatar">
                 <svg viewBox="0 0 200 200" width="200" height="200" role="img" aria-label="«Profilbild§Profile picture»">
                   <defs>
                     <clipPath id="avatar">
                       <circle cx="100" cy="100" r="90"/>
                     </clipPath>
                   </defs>
                   <image href="«profilbild§profile».jpg" width="200" height="200"
                          preserveAspectRatio="xMidYMid slice" clip-path="url(#avatar)"/>
                 </svg>
               </div>
               """),
            "Ein SVG, das als `<img>` eingebunden ist, darf aus Sicherheitsgründen keine externen Dateien nachladen, "
            "also auch kein Foto. Füge das SVG deshalb direkt in den HTML-Code ein, dann lädt das `<image>` normal.",
            "An SVG embedded as an `<img>` is not allowed to load external files for security reasons, and that "
            "includes the photo. Paste the SVG directly into the HTML instead, and the `<image>` loads normally.")],
   generic=False)

_g("clip_text",
   ["Wie benutze ich Text als Schablone (clipPath) in SVG?", "Erstelle gestreiften Text mit clipPath als SVG.",
    "svg clipPath text muster", "Wie fülle ich Buchstaben in SVG mit einem Muster aus Streifen?"],
   ["How do I use text as a stencil (clipPath) in SVG?", "Create striped text with clipPath as an SVG.",
    "svg clipPath text pattern", "How do I fill letters in SVG with a stripe pattern?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 100" width="300" height="100">
     <defs>
       <clipPath id="text-clip">
         <text x="150" y="72" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="60"
               font-weight="bold">«SOMMER§SUMMER»</text>
       </clipPath>
     </defs>
     <g clip-path="url(#text-clip)">
       <rect width="300" height="34" fill="#f97316"/>
       <rect y="34" width="300" height="16" fill="#facc15"/>
       <rect y="50" width="300" height="50" fill="#ec4899"/>
     </g>
   </svg>
   """,
   "Der Text im `<clipPath>` ist unsichtbar und bestimmt nur die Form: Die drei Farbstreifen dahinter erscheinen "
   "ausschließlich innerhalb der Buchstaben. Die Streifen müssen die ganze Textfläche abdecken, sonst fehlen Teile "
   "der Schrift.",
   "The text in the `<clipPath>` is invisible and only defines the shape: the three color stripes behind it appear "
   "only inside the letters. The stripes must cover the whole text area, otherwise parts of the letters are "
   "missing.")

_g("mask_ausblenden",
   ["Wie blende ich eine Form in SVG mit einer Maske weich aus?", "Wie funktioniert mask in SVG?",
    "svg mask gradient fade", "Erstelle einen Kreis, der nach unten durch eine Maske verschwindet."],
   ["How do I fade a shape out softly with a mask in SVG?", "How does mask work in SVG?",
    "svg mask gradient fade", "Create a circle that disappears towards the bottom through a mask."],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
     <defs>
       <linearGradient id="fade-gradient" x1="0" y1="0" x2="0" y2="1">
         <stop offset="0" stop-color="#ffffff"/>
         <stop offset="1" stop-color="#000000"/>
       </linearGradient>
       <mask id="fade">
         <rect width="200" height="200" fill="url(#fade-gradient)"/>
       </mask>
     </defs>
     <circle cx="100" cy="100" r="80" fill="#7c3aed" mask="url(#fade)"/>
   </svg>
   """,
   "In einer Maske bestimmt die Helligkeit die Sichtbarkeit: Weiß zeigt den Inhalt voll, Schwarz blendet ihn aus. "
   "Der Verlauf von Weiß nach Schwarz lässt den Kreis daher nach unten hin verschwinden.",
   "In a mask, brightness controls visibility: white shows the content fully and black hides it. The white-to-black "
   "gradient therefore makes the circle disappear towards the bottom.")

_g("mask_loch",
   ["Wie stanze ich in SVG ein Loch in eine Form?", "Erstelle ein Rechteck mit kreisrundem Loch per mask als SVG.",
    "svg mask loch ausschneiden", "Wie mache ich ein echtes durchsichtiges Loch in einer SVG-Form?"],
   ["How do I punch a hole into a shape in SVG?", "Create a rectangle with a round hole using a mask as an SVG.",
    "svg mask cut out hole", "How do I make a truly transparent hole in an SVG shape?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
     <defs>
       <mask id="hole">
         <rect width="200" height="200" fill="#ffffff"/>
         <circle cx="100" cy="100" r="40" fill="#000000"/>
       </mask>
     </defs>
     <rect x="20" y="20" width="160" height="160" rx="24" fill="#0f766e" mask="url(#hole)"/>
   </svg>
   """,
   "Das weiße Rechteck in der Maske lässt alles sichtbar, der schwarze Kreis stanzt ein Loch, durch das der "
   "Hintergrund scheint. Anders als ein weiß gemalter Kreis ist das Loch wirklich durchsichtig.",
   "The white rectangle in the mask keeps everything visible, and the black circle punches a hole that lets the "
   "background show through. Unlike a circle painted white, the hole is truly transparent.")

_g("clip_halber_stern",
   ["Wie zeichne ich einen halb gefüllten Stern für eine Bewertung in SVG?", "Erstelle einen Stern, der nur zur Hälfte gelb ist, als SVG.",
    "svg halber stern rating", "Wie fülle ich eine Form in SVG nur zur Hälfte?"],
   ["How do I draw a half-filled star for a rating in SVG?", "Create a star that is only half yellow as an SVG.",
    "svg half star rating", "How do I fill a shape only halfway in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
     <defs>
       <polygon id="star"
                points="50,8 61.2,37.6 92.8,39.1 68.1,58.9 76.5,89.4 50,72 23.5,89.4 31.9,58.9 7.2,39.1 38.8,37.6"/>
       <clipPath id="left-half">
         <rect width="50" height="100"/>
       </clipPath>
     </defs>
     <use href="#star" fill="#e5e7eb"/>
     <use href="#star" fill="#facc15" clip-path="url(#left-half)"/>
   </svg>
   """,
   "Der Stern wird einmal in `<defs>` definiert und zweimal mit `<use>` gezeichnet: grau als ganze Form und gelb "
   "darüber, aber auf die linke Hälfte (`<rect width=\"50\">`) zugeschnitten. Für andere Werte änderst du nur die "
   "Breite des Rechtecks im `<clipPath>`.",
   "The star is defined once in `<defs>` and drawn twice with `<use>`: gray as the full shape and yellow on top, "
   "but clipped to the left half (`<rect width=\"50\">`). For other values you only change the width of the "
   "rectangle in the `<clipPath>`.")


# ============================================================================ Text
_kat("text")

_g("text_einfach",
   ["Wie schreibe ich Text in ein SVG?", "Erstelle ein SVG mit dem Text „Hallo SVG!“.", "svg text element",
    "Wie funktionieren x und y beim text-Element in SVG?"],
   ["How do I put text into an SVG?", "Create an SVG with the text \"Hello SVG!\".", "svg text element example",
    "How do x and y work on the text element in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 100" width="300" height="100">
     <text x="20" y="62" font-family="Arial, Helvetica, sans-serif" font-size="36" fill="#111827">«Hallo SVG!§Hello SVG!»</text>
   </svg>
   """,
   "`x` und `y` legen den Anfang der Grundlinie fest, also die Unterkante der Buchstaben ohne Unterlängen. Schrift, "
   "Größe und Farbe setzt du mit `font-family`, `font-size` und `fill`.",
   "`x` and `y` set the start of the baseline, i.e. the bottom edge of the letters without descenders. Font, size "
   "and color are set with `font-family`, `font-size` and `fill`.")

_g("text_zentriert",
   ["Wie zentriere ich Text in SVG waagerecht und senkrecht?", "Erstelle einen SVG-Button mit zentrierter Beschriftung.",
    "svg text zentrieren text-anchor", "Wie setze ich Text genau in die Mitte eines Rechtecks in SVG?"],
   ["How do I center text horizontally and vertically in SVG?", "Create an SVG button with a centered label.",
    "svg center text text-anchor", "How do I place text exactly in the middle of a rectangle in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 60" width="200" height="60">
     <rect x="2" y="2" width="196" height="56" rx="28" fill="#2563eb"/>
     <text x="100" y="30" text-anchor="middle" dominant-baseline="central"
           font-family="Arial, Helvetica, sans-serif" font-size="22" fill="#ffffff">«Jetzt starten§Get started»</text>
   </svg>
   """,
   "`text-anchor=\"middle\"` zentriert den Text waagerecht um `x`, `dominant-baseline=\"central\"` senkrecht um `y`. "
   "Mit `x` und `y` in der Mitte des Rechtecks sitzt die Beschriftung genau im Button.",
   "`text-anchor=\"middle\"` centers the text horizontally around `x`, and `dominant-baseline=\"central\"` "
   "vertically around `y`. With `x` and `y` in the middle of the rectangle, the label sits exactly inside the "
   "button.")

_g("text_kontur",
   ["Wie gebe ich Text in SVG eine Kontur?", "Erstelle gelben Text mit dunklem Umriss als SVG.",
    "svg text outline stroke", "Wie verhindere ich, dass der Rand die Buchstaben in SVG dünner macht?"],
   ["How do I give text an outline in SVG?", "Create yellow text with a dark outline as an SVG.",
    "svg text outline stroke example", "How do I stop the outline from making the letters thinner in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 100" width="300" height="100">
     <text x="150" y="68" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="48"
           font-weight="bold" fill="#facc15" stroke="#1f2937" stroke-width="4" stroke-linejoin="round"
           paint-order="stroke">«KONTUR§OUTLINE»</text>
   </svg>
   """,
   "`stroke` zeichnet einen Umriss um jeden Buchstaben. Mit `paint-order=\"stroke\"` wird der Rand zuerst und die "
   "Füllung darüber gemalt, sodass die Kontur die Buchstaben nicht dünner macht.",
   "`stroke` draws an outline around every letter. With `paint-order=\"stroke\"` the outline is painted first and "
   "the fill on top, so the outline doesn't make the letters thinner.")

_g("text_pfad",
   ["Wie schreibe ich Text entlang einer Kurve in SVG?", "Wie funktioniert textPath in SVG?",
    "svg text auf pfad", "Erstelle einen gebogenen Schriftzug mit textPath als SVG."],
   ["How do I write text along a curve in SVG?", "How does textPath work in SVG?", "svg text on a path",
    "Create a curved lettering with textPath as an SVG."],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 150" width="300" height="150">
     <defs>
       <path id="curve" d="M20 130 Q150 10 280 130"/>
     </defs>
     <use href="#curve" fill="none" stroke="#cbd5e1" stroke-dasharray="4 4"/>
     <text font-family="Arial, Helvetica, sans-serif" font-size="20" fill="#0f172a">
       <textPath href="#curve" startOffset="50%" text-anchor="middle">«Text entlang einer Kurve§Text along a curve»</textPath>
     </text>
   </svg>
   """,
   "`<textPath>` setzt den Text auf den Pfad mit der `id` `curve`. `startOffset=\"50%\"` zusammen mit "
   "`text-anchor=\"middle\"` zentriert ihn auf der Kurve; das gestrichelte `<use>` macht den Pfad zusätzlich "
   "sichtbar.",
   "`<textPath>` places the text on the path with the `id` `curve`. `startOffset=\"50%\"` together with "
   "`text-anchor=\"middle\"` centers it on the curve; the dashed `<use>` makes the path visible as well.")

_g("text_mehrzeilig",
   ["Wie mache ich mehrzeiligen Text in SVG?", "Wie breche ich Text in SVG um?", "svg tspan zeilenumbruch",
    "Erstelle ein SVG mit drei Textzeilen untereinander."],
   ["How do I make multi-line text in SVG?", "How do I wrap text in SVG?", "svg tspan line break",
    "Create an SVG with three lines of text below each other."],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 140" width="300" height="140">
     <text x="20" y="40" font-family="Arial, Helvetica, sans-serif" font-size="24" fill="#1f2937">
       <tspan x="20">«Erste Zeile§First line»</tspan>
       <tspan x="20" dy="1.4em">«Zweite Zeile§Second line»</tspan>
       <tspan x="20" dy="1.4em" font-weight="bold" fill="#dc2626">«Dritte Zeile, fett§Third line, bold»</tspan>
     </text>
   </svg>
   """,
   "SVG bricht Text nicht automatisch um, deshalb setzt du jede Zeile in ein eigenes `<tspan>`. `x=\"20\"` springt an "
   "den Zeilenanfang zurück, `dy=\"1.4em\"` rückt um das 1,4-Fache der Schriftgröße nach unten.",
   "SVG doesn't wrap text automatically, so you put each line into its own `<tspan>`. `x=\"20\"` jumps back to the "
   "start of the line, and `dy=\"1.4em\"` moves down by 1.4 times the font size.")

_g("text_kreis",
   ["Wie schreibe ich Text im Kreis rund um eine Form in SVG?", "Erstelle runden Text um einen Kreis als SVG.",
    "svg text im kreis textPath", "Wie lasse ich Text in SVG kreisförmig verlaufen?"],
   ["How do I write text in a circle around a shape in SVG?", "Create round text around a circle as an SVG.",
    "svg text in a circle textPath", "How do I make text run in a circle in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
     <defs>
       <path id="circle-path" d="M30 100 A70 70 0 1 1 170 100 A70 70 0 1 1 30 100"/>
     </defs>
     <circle cx="100" cy="100" r="50" fill="#fde047"/>
     <text font-family="Arial, Helvetica, sans-serif" font-size="16" fill="#1f2937">
       <textPath href="#circle-path" textLength="430" lengthAdjust="spacing">«RUNDER TEXT • RUNDER TEXT •§ROUND TEXT • ROUND TEXT •»</textPath>
     </text>
   </svg>
   """,
   "Der Pfad besteht aus zwei Halbkreisbögen mit Radius 70, beginnt links bei (30, 100) und läuft im Uhrzeigersinn, "
   "sodass der Text über die Oberseite läuft und den gelben Kreis (Radius 50) mit Abstand umrahmt. "
   "`textLength=\"430\"` verteilt die Buchstaben gleichmäßig auf fast den ganzen Umfang von 2 · π · 70 ≈ 440.",
   "The path consists of two half-circle arcs with radius 70; it starts on the left at (30, 100) and runs clockwise, "
   "so the text goes over the top and frames the yellow circle (radius 50) with some space. `textLength=\"430\"` "
   "spreads the letters evenly over almost the whole circumference of 2 · π · 70 ≈ 440.")

_g("text_verlauf",
   ["Wie fülle ich Text in SVG mit einem Farbverlauf?", "Erstelle eine Überschrift mit Farbverlauf als SVG.",
    "svg text gradient", "Kann ich in SVG einen Verlauf auf Text anwenden?"],
   ["How do I fill text with a gradient in SVG?", "Create a heading with a color gradient as an SVG.",
    "svg text gradient example", "Can I apply a gradient to text in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 100" width="300" height="100">
     <defs>
       <linearGradient id="text-gradient" x1="0" y1="0" x2="1" y2="0">
         <stop offset="0" stop-color="#ec4899"/>
         <stop offset="1" stop-color="#8b5cf6"/>
       </linearGradient>
     </defs>
     <text x="150" y="68" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="52"
           font-weight="bold" fill="url(#text-gradient)">«Verlauf§Gradient»</text>
   </svg>
   """,
   "Text lässt sich wie jede Form mit einem Verlauf füllen: `fill=\"url(#text-gradient)\"`. Der Verlauf bezieht "
   "sich auf die Breite des Textes und reicht deshalb immer vom ersten bis zum letzten Buchstaben.",
   "Text can be filled with a gradient like any other shape: `fill=\"url(#text-gradient)\"`. The gradient is "
   "relative to the width of the text, so it always spans from the first to the last letter.")


# ============================================================================ Gruppen und Transformationen
_kat("transform")

_g("gruppe_g",
   ["Wofür ist das g-Element in SVG?", "Wie gruppiere ich Formen in SVG und gebe ihnen gemeinsame Attribute?",
    "svg g gruppe attribute", "Wie setze ich Füllung und Rand für mehrere Formen auf einmal in SVG?"],
   ["What is the g element for in SVG?", "How do I group shapes in SVG and give them shared attributes?",
    "svg g group attributes", "How do I set fill and stroke for several shapes at once in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 100" width="300" height="100">
     <g fill="#fbbf24" stroke="#92400e" stroke-width="4">
       <circle cx="50" cy="50" r="30"/>
       <circle cx="150" cy="50" r="30"/>
       <circle cx="250" cy="50" r="30" fill="#f87171"/>
     </g>
   </svg>
   """,
   "Attribute an einem `<g>` gelten für alle Kinder, hier Füllung und Rand. Ein Kind kann sie einzeln überschreiben, "
   "wie der dritte Kreis mit seinem eigenen `fill`.",
   "Attributes on a `<g>` apply to all its children, here fill and stroke. A child can override them individually, "
   "like the third circle with its own `fill`.")

_g("transform_translate",
   ["Wie verschiebe ich eine Gruppe in SVG mit translate?", "Wie funktioniert transform=\"translate()\" in SVG?",
    "svg translate beispiel", "Zeig mir, wie ich dieselbe Form an zwei Stellen mit translate platziere."],
   ["How do I move a group in SVG with translate?", "How does transform=\"translate()\" work in SVG?",
    "svg translate example", "Show me how to place the same shape in two spots with translate."],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100" width="200" height="100">
     <g transform="translate(20 20)">
       <rect width="60" height="60" rx="8" fill="#60a5fa"/>
       <circle cx="30" cy="30" r="12" fill="#ffffff"/>
     </g>
     <g transform="translate(120 20)">
       <rect width="60" height="60" rx="8" fill="#1d4ed8"/>
       <circle cx="30" cy="30" r="12" fill="#ffffff"/>
     </g>
   </svg>
   """,
   "`translate(120 20)` verschiebt die ganze Gruppe um 120 Einheiten nach rechts und 20 nach unten. Die Formen darin "
   "kannst du so bequem ab dem Ursprung (0, 0) zeichnen.",
   "`translate(120 20)` moves the whole group 120 units to the right and 20 down. That way you can conveniently "
   "draw the shapes inside starting from the origin (0, 0).")

_g("transform_rotate",
   ["Wie drehe ich eine Form in SVG um ihren Mittelpunkt?", "Wie funktioniert rotate in SVG?",
    "svg rotate um mittelpunkt", "Erstelle eine Raute, indem du ein Quadrat um 45 Grad drehst."],
   ["How do I rotate a shape around its center in SVG?", "How does rotate work in SVG?",
    "svg rotate around center", "Create a diamond by rotating a square by 45 degrees."],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
     <rect x="25" y="25" width="50" height="50" fill="#f43f5e" transform="rotate(45 50 50)"/>
   </svg>
   """,
   "`rotate(45 50 50)` dreht das Quadrat um 45° um den Punkt (50, 50), seinen Mittelpunkt; so entsteht eine Raute. "
   "Ohne die beiden Koordinaten würde um den Ursprung oben links gedreht, und die Form wanderte aus dem Bild.",
   "`rotate(45 50 50)` rotates the square by 45° around the point (50, 50), its center, which turns it into a "
   "diamond. Without the two coordinates it would rotate around the origin at the top left, and the shape would "
   "move out of view.")

_g("transform_scale",
   ["Wie skaliere ich eine Form in SVG mit scale?", "Wie vergrößere ich ein Element mit transform=\"scale()\" in SVG?",
    "svg scale transform", "Warum verschiebt sich meine Form beim Skalieren in SVG, und wie verhindere ich das?"],
   ["How do I scale a shape in SVG with scale?", "How do I enlarge an element with transform=\"scale()\" in SVG?",
    "svg scale transform example", "Why does my shape move when I scale it in SVG, and how do I prevent that?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100" width="200" height="100">
     <circle cx="30" cy="50" r="20" fill="#34d399"/>
     <g transform="translate(130 50) scale(2)">
       <circle r="20" fill="#059669"/>
     </g>
   </svg>
   """,
   "`scale(2)` verdoppelt alles, auch Koordinaten und Strichbreiten, deshalb würde eine Form außerhalb des Ursprungs "
   "mitwandern. Der zweite Kreis ist daher um (0, 0) gezeichnet und wird nach dem Skalieren mit `translate` an "
   "seinen Platz geschoben; die Transformationen wirken von rechts nach links.",
   "`scale(2)` doubles everything, including coordinates and stroke widths, so a shape away from the origin would "
   "move as well. That's why the second circle is drawn around (0, 0) and moved into place with `translate` after "
   "scaling; the transforms apply from right to left.")

_g("transform_reihenfolge",
   ["Spielt die Reihenfolge von translate und rotate in SVG eine Rolle?", "Wie kombiniere ich mehrere Transformationen in SVG?",
    "svg transform reihenfolge", "Warum landet meine gedrehte Form in SVG an einer anderen Stelle als erwartet?"],
   ["Does the order of translate and rotate matter in SVG?", "How do I combine several transforms in SVG?",
    "svg transform order", "Why does my rotated shape end up in a different spot than expected in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
     <rect x="-20" y="-20" width="40" height="40" fill="#3b82f6" transform="translate(100 50) rotate(45)"/>
     <rect x="-20" y="-20" width="40" height="40" fill="#f97316" transform="rotate(45) translate(100 50)"/>
   </svg>
   """,
   "Die Reihenfolge zählt, denn Transformationen wirken von rechts nach links: Das blaue Quadrat wird erst gedreht "
   "und dann nach (100, 50) verschoben. Beim orangen wird erst verschoben und dann die verschobene Position um den "
   "Ursprung gedreht, deshalb landet es bei etwa (35, 106).",
   "The order matters, because transforms apply from right to left: the blue square is rotated first and then moved "
   "to (100, 50). The orange one is moved first and then its new position is rotated around the origin, which is why "
   "it ends up at about (35, 106).")

_g("transform_spiegeln",
   ["Wie spiegele ich eine Form in SVG?", "Wie mache ich ein Spiegelbild mit scale(-1 1) in SVG?",
    "svg form horizontal spiegeln", "Erstelle zwei Pfeile, von denen einer das Spiegelbild des anderen ist."],
   ["How do I mirror a shape in SVG?", "How do I make a mirror image with scale(-1 1) in SVG?",
    "svg flip shape horizontally", "Create two arrows where one is the mirror image of the other."],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100" width="200" height="100">
     <path d="M20 50 L60 20 V40 H90 V60 H60 V80 Z" fill="#8b5cf6"/>
     <path d="M20 50 L60 20 V40 H90 V60 H60 V80 Z" fill="#c4b5fd" transform="translate(200 0) scale(-1 1)"/>
   </svg>
   """,
   "`scale(-1 1)` spiegelt an der senkrechten Achse durch den Ursprung, wodurch die Form nach links aus dem Bild "
   "fallen würde. `translate(200 0)` schiebt sie anschließend um die Breite der viewBox zurück, so entsteht das "
   "Spiegelbild auf der rechten Seite.",
   "`scale(-1 1)` mirrors across the vertical axis through the origin, which would push the shape out of view to "
   "the left. `translate(200 0)` then moves it back by the width of the viewBox, so the mirror image appears on "
   "the right.")

_g("transform_skew",
   ["Wie neige ich eine Form in SVG mit skewX?", "Wie mache ich aus einem Rechteck ein Parallelogramm in SVG?",
    "svg skewX beispiel", "Wie funktioniert eine Scherung (skew) in SVG?"],
   ["How do I slant a shape in SVG with skewX?", "How do I turn a rectangle into a parallelogram in SVG?",
    "svg skewX example", "How does a skew transform work in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100" width="200" height="100">
     <rect x="60" y="20" width="100" height="60" fill="#14b8a6" transform="skewX(-20)"/>
   </svg>
   """,
   "`skewX(-20)` neigt die Form um 20°, wobei sich Punkte umso weiter verschieben, je größer ihr y-Wert ist. Aus dem "
   "Rechteck wird so ein Parallelogramm, dessen Unterkante weiter links liegt als die Oberkante.",
   "`skewX(-20)` slants the shape by 20°, and the larger a point's y value, the further it moves. The rectangle "
   "becomes a parallelogram whose bottom edge sits further left than its top edge.")


# ============================================================================ use, symbol und defs
_kat("wiederverwendung")

_g("use_wiederholen",
   ["Wie verwende ich eine Form in SVG mehrfach?", "Wie funktioniert das use-Element in SVG?",
    "svg use href kopie", "Zeig mir, wie ich einen Kreis definiere und dreimal in verschiedenen Farben einsetze."],
   ["How do I reuse a shape several times in SVG?", "How does the use element work in SVG?",
    "svg use href copy", "Show me how to define a circle once and place it three times in different colors."],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 80" width="240" height="80">
     <defs>
       <circle id="dot" cx="40" cy="40" r="25"/>
     </defs>
     <use href="#dot" fill="#ef4444"/>
     <use href="#dot" x="80" fill="#f59e0b"/>
     <use href="#dot" x="160" fill="#22c55e"/>
   </svg>
   """,
   "Der Kreis wird einmal in `<defs>` definiert und dreimal mit `<use>` eingesetzt; `x=\"80\"` verschiebt eine "
   "Kopie um 80 Einheiten. Weil der Kreis selbst kein `fill` hat, kann jede Kopie ihre eigene Farbe bekommen.",
   "The circle is defined once in `<defs>` and placed three times with `<use>`; `x=\"80\"` shifts a copy by "
   "80 units. Because the circle itself has no `fill`, every copy can get its own color.")

_g("symbol_groessen",
   ["Wie funktioniert symbol in SVG?", "Wie zeige ich dasselbe Icon in verschiedenen Größen mit symbol und use?",
    "svg symbol viewBox use width height", "Was ist der Unterschied zwischen symbol und g in SVG?"],
   ["How does symbol work in SVG?", "How do I show the same icon at different sizes with symbol and use?",
    "svg symbol viewBox use width height", "What is the difference between symbol and g in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 80" width="200" height="80">
     <defs>
       <symbol id="icon-heart" viewBox="0 0 24 24">
         <path d="M12 20C12 20 3 14.5 3 8.8C3 6 5.2 4 7.7 4C9.6 4 11.2 5.1 12 6.7
                  C12.8 5.1 14.4 4 16.3 4C18.8 4 21 6 21 8.8C21 14.5 12 20 12 20Z"/>
       </symbol>
     </defs>
     <use href="#icon-heart" x="10" y="28" width="24" height="24" fill="#e11d48"/>
     <use href="#icon-heart" x="50" y="20" width="40" height="40" fill="#e11d48"/>
     <use href="#icon-heart" x="110" y="5" width="70" height="70" fill="#e11d48"/>
   </svg>
   """,
   "Ein `<symbol>` hat anders als `<g>` eine eigene `viewBox` und wird erst durch `<use>` sichtbar. Mit `width` und "
   "`height` am `<use>` zeigst du dasselbe Symbol in beliebigen Größen, hier mit 24, 40 und 70 Einheiten.",
   "Unlike `<g>`, a `<symbol>` has its own `viewBox` and only becomes visible through `<use>`. With `width` and "
   "`height` on the `<use>` you show the same symbol at any size, here at 24, 40 and 70 units.")

_g("defs_verlauf_mehrfach",
   ["Wofür ist defs in SVG?", "Wie benutze ich einen Farbverlauf für mehrere Formen in SVG?",
    "svg defs gradient wiederverwenden", "Muss ich einen SVG-Verlauf für jede Form neu definieren?"],
   ["What is defs for in SVG?", "How do I use one gradient for several shapes in SVG?",
    "svg defs reuse gradient", "Do I have to define an SVG gradient again for every shape?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 100" width="300" height="100">
     <defs>
       <linearGradient id="warm" x1="0" y1="0" x2="0" y2="1">
         <stop offset="0" stop-color="#fde047"/>
         <stop offset="1" stop-color="#f97316"/>
       </linearGradient>
     </defs>
     <circle cx="50" cy="50" r="35" fill="url(#warm)"/>
     <rect x="115" y="15" width="70" height="70" rx="10" fill="url(#warm)"/>
     <polygon points="250,15 285,85 215,85" fill="url(#warm)"/>
   </svg>
   """,
   "Was in `<defs>` steht, wird nicht gezeichnet, sondern nur über seine `id` benutzt, und zwar beliebig oft. "
   "Weil sich der Verlauf auf die jeweilige Form bezieht, läuft er in jeder der drei Formen von oben nach unten.",
   "Whatever is inside `<defs>` isn't drawn but only used via its `id`, as often as you like. Because the "
   "gradient is relative to each shape, it runs from top to bottom in each of the three shapes.")

_g("marker_pfeil",
   ["Wie setze ich eine Pfeilspitze an eine Linie in SVG?", "Wie funktioniert marker in SVG?",
    "svg marker-end pfeil", "Erstelle eine Linie mit Pfeilspitze am Ende als SVG."],
   ["How do I add an arrowhead to a line in SVG?", "How does marker work in SVG?", "svg marker-end arrow",
    "Create a line with an arrowhead at the end as an SVG."],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100" width="200" height="100">
     <defs>
       <marker id="arrowhead" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6"
               orient="auto-start-reverse">
         <path d="M0 0 L10 5 L0 10 Z" fill="#1f2937"/>
       </marker>
     </defs>
     <line x1="20" y1="80" x2="170" y2="25" stroke="#1f2937" stroke-width="3" marker-end="url(#arrowhead)"/>
   </svg>
   """,
   "Der `<marker>` enthält die Pfeilspitze und wird mit `marker-end` am Linienende angesetzt; `orient` dreht ihn "
   "passend zur Linienrichtung, mit `auto-start-reverse` zeigt er auch bei `marker-start` richtig herum. Weil "
   "`markerWidth` standardmäßig in Strichbreiten zählt, wächst die Spitze mit `stroke-width` mit.",
   "The `<marker>` holds the arrowhead and is attached to the end of the line with `marker-end`; `orient` turns it "
   "to follow the line, and with `auto-start-reverse` it also points the right way when used with `marker-start`. "
   "Because `markerWidth` counts in stroke widths by default, the head grows with `stroke-width`.")

_g("use_zifferblatt",
   ["Wie zeichne ich ein Zifferblatt mit 12 Strichen in SVG, ohne alles zwölfmal zu schreiben?",
    "Erstelle eine Uhr mit Stundenstrichen per use und rotate als SVG.", "svg uhr zifferblatt use rotate",
    "Wie wiederhole ich eine Form kreisförmig in SVG?"],
   ["How do I draw a clock face with 12 ticks in SVG without writing everything twelve times?",
    "Create a clock with hour marks using use and rotate as an SVG.", "svg clock face use rotate",
    "How do I repeat a shape in a circle in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
     <defs>
       <rect id="tick" x="97" y="15" width="6" height="20" rx="2"/>
     </defs>
     <circle cx="100" cy="100" r="95" fill="#f8fafc" stroke="#334155" stroke-width="4"/>
     <g fill="#334155">
       <use href="#tick"/>
       <use href="#tick" transform="rotate(30 100 100)"/>
       <use href="#tick" transform="rotate(60 100 100)"/>
       <use href="#tick" transform="rotate(90 100 100)"/>
       <use href="#tick" transform="rotate(120 100 100)"/>
       <use href="#tick" transform="rotate(150 100 100)"/>
       <use href="#tick" transform="rotate(180 100 100)"/>
       <use href="#tick" transform="rotate(210 100 100)"/>
       <use href="#tick" transform="rotate(240 100 100)"/>
       <use href="#tick" transform="rotate(270 100 100)"/>
       <use href="#tick" transform="rotate(300 100 100)"/>
       <use href="#tick" transform="rotate(330 100 100)"/>
     </g>
     <path d="M100 100 V45 M100 100 L140 120" fill="none" stroke="#0f172a" stroke-width="6" stroke-linecap="round"/>
     <circle cx="100" cy="100" r="6" fill="#0f172a"/>
   </svg>
   """,
   "Der Strich wird einmal bei 12 Uhr definiert und mit `<use>` und `rotate(… 100 100)` um die Mitte gedreht, "
   "jeweils 30° weiter. Die beiden Zeiger sind ein einziger Pfad mit zwei Teilstücken.",
   "The tick is defined once at 12 o'clock and rotated around the center with `<use>` and `rotate(… 100 100)`, "
   "30° further each time. The two hands are a single path with two segments.")


# ============================================================================ Filter
_kat("filter")

_g("filter_schatten",
   ["Wie mache ich einen Schlagschatten in SVG?", "Erstelle eine Karte mit weichem Schatten (feDropShadow) als SVG.",
    "svg drop shadow filter", "Wie gebe ich einer SVG-Form einen Schatten?"],
   ["How do I make a drop shadow in SVG?", "Create a card with a soft shadow (feDropShadow) as an SVG.",
    "svg drop shadow filter example", "How do I give an SVG shape a shadow?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 150" width="200" height="150">
     <defs>
       <filter id="shadow" x="-20%" y="-20%" width="140%" height="150%">
         <feDropShadow dx="0" dy="6" stdDeviation="6" flood-color="#000000" flood-opacity="0.3"/>
       </filter>
     </defs>
     <rect x="30" y="25" width="140" height="90" rx="12" fill="#ffffff" filter="url(#shadow)"/>
   </svg>
   """,
   "`feDropShadow` erzeugt in einem Schritt einen weichen Schatten: `dx`/`dy` verschieben ihn, `stdDeviation` "
   "bestimmt die Unschärfe und `flood-opacity` die Deckkraft. Der vergrößerte Filterbereich (`x`, `y`, `width`, "
   "`height`) verhindert, dass der Schatten am Rand abgeschnitten wird.",
   "`feDropShadow` creates a soft shadow in one step: `dx`/`dy` offset it, `stdDeviation` sets the blur and "
   "`flood-opacity` the opacity. The enlarged filter region (`x`, `y`, `width`, `height`) keeps the shadow from "
   "being cut off at the edges.")

_g("filter_unschaerfe",
   ["Wie zeichne ich eine Form in SVG weich (Blur)?", "Wie funktioniert feGaussianBlur in SVG?",
    "svg blur filter", "Erstelle einen unscharfen lila Kreis als SVG."],
   ["How do I blur a shape in SVG?", "How does feGaussianBlur work in SVG?", "svg blur filter example",
    "Create a blurred purple circle as an SVG."],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
     <defs>
       <filter id="blur" x="-30%" y="-30%" width="160%" height="160%">
         <feGaussianBlur stdDeviation="8"/>
       </filter>
     </defs>
     <circle cx="100" cy="100" r="60" fill="#8b5cf6" filter="url(#blur)"/>
   </svg>
   """,
   "`feGaussianBlur` zeichnet die Form weich, `stdDeviation=\"8\"` legt die Stärke fest. Der Filterbereich ist auf "
   "160 % vergrößert, weil die Unschärfe sonst am Standardbereich von 10 % um die Form hart abgeschnitten würde.",
   "`feGaussianBlur` blurs the shape, and `stdDeviation=\"8\"` sets the strength. The filter region is enlarged to "
   "160% because the blur would otherwise be cut off hard at the default region of 10% around the shape.")

_g("filter_leuchten",
   ["Wie mache ich einen Leuchteffekt (Glow) in SVG?", "Erstelle einen leuchtenden Neon-Ring auf dunklem Grund als SVG.",
    "svg glow filter feMerge", "Wie lege ich eine scharfe Form über ihre unscharfe Kopie in SVG?"],
   ["How do I make a glow effect in SVG?", "Create a glowing neon ring on a dark background as an SVG.",
    "svg glow filter feMerge", "How do I put a sharp shape on top of its blurred copy in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
     <defs>
       <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
         <feGaussianBlur in="SourceGraphic" stdDeviation="6" result="blur"/>
         <feMerge>
           <feMergeNode in="blur"/>
           <feMergeNode in="SourceGraphic"/>
         </feMerge>
       </filter>
     </defs>
     <rect width="200" height="200" fill="#0f172a"/>
     <circle cx="100" cy="100" r="50" fill="none" stroke="#22d3ee" stroke-width="6" filter="url(#glow)"/>
   </svg>
   """,
   "Der Filter erzeugt eine unscharfe Kopie (`result=\"blur\"`) und legt mit `feMerge` die scharfe Originalform "
   "(`SourceGraphic`) darüber. Auf dunklem Hintergrund wirkt das wie ein Leuchten.",
   "The filter creates a blurred copy (`result=\"blur\"`) and uses `feMerge` to put the sharp original shape "
   "(`SourceGraphic`) on top of it. On a dark background this looks like a glow.")

_g("filter_schatten_klassisch",
   ["Wie baue ich einen Schatten in SVG ohne feDropShadow?", "Erstelle einen Schatten mit feGaussianBlur, feOffset und feMerge.",
    "svg schatten feOffset feGaussianBlur", "Wie funktioniert SourceAlpha in einem SVG-Filter?"],
   ["How do I build a shadow in SVG without feDropShadow?", "Create a shadow with feGaussianBlur, feOffset and feMerge.",
    "svg shadow feOffset feGaussianBlur", "How does SourceAlpha work in an SVG filter?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
     <defs>
       <filter id="soft-shadow" x="-30%" y="-30%" width="160%" height="160%">
         <feGaussianBlur in="SourceAlpha" stdDeviation="4"/>
         <feOffset dx="4" dy="6"/>
         <feComponentTransfer result="shadow">
           <feFuncA type="linear" slope="0.4"/>
         </feComponentTransfer>
         <feMerge>
           <feMergeNode in="shadow"/>
           <feMergeNode in="SourceGraphic"/>
         </feMerge>
       </filter>
     </defs>
     <circle cx="95" cy="95" r="60" fill="#f59e0b" filter="url(#soft-shadow)"/>
   </svg>
   """,
   "`SourceAlpha` ist die schwarze Silhouette der Form; sie wird weichgezeichnet, mit `feOffset` verschoben und mit "
   "`feFuncA` auf 40 % Deckkraft gesetzt. `feMerge` legt danach die Originalform über den Schatten; dieser Aufbau "
   "funktioniert auch in Programmen, die `feDropShadow` nicht kennen.",
   "`SourceAlpha` is the black silhouette of the shape; it is blurred, offset with `feOffset` and reduced to 40% "
   "opacity with `feFuncA`. `feMerge` then puts the original shape on top of the shadow; this setup also works in "
   "programs that don't know `feDropShadow`.")

_g("filter_graustufen",
   ["Wie mache ich eine SVG-Grafik schwarz-weiß?", "Wie funktioniert feColorMatrix mit saturate in SVG?",
    "svg graustufen filter", "Zeig mir farbige Kreise und daneben dieselben in Graustufen als SVG."],
   ["How do I make an SVG graphic black and white?", "How does feColorMatrix with saturate work in SVG?",
    "svg grayscale filter", "Show me colored circles and the same circles in grayscale next to them as an SVG."],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 100" width="300" height="100">
     <defs>
       <filter id="grayscale">
         <feColorMatrix type="saturate" values="0"/>
       </filter>
       <g id="dots">
         <circle cx="30" cy="50" r="22" fill="#ef4444"/>
         <circle cx="75" cy="50" r="22" fill="#22c55e"/>
         <circle cx="120" cy="50" r="22" fill="#3b82f6"/>
       </g>
     </defs>
     <use href="#dots"/>
     <use href="#dots" x="150" filter="url(#grayscale)"/>
   </svg>
   """,
   "`feColorMatrix` mit `type=\"saturate\"` und `values=\"0\"` entfernt die Sättigung vollständig. Rechts steht "
   "dieselbe Gruppe noch einmal per `<use>`, nur mit dem Filter.",
   "`feColorMatrix` with `type=\"saturate\"` and `values=\"0\"` removes the saturation completely. On the right, "
   "the same group appears again via `<use>`, just with the filter applied.")


# ============================================================================ Illustrationen
_kat("illustrationen")

_g("ill_haus",
   ["Zeichne ein Haus mit Dach als SVG-Illustration.", "Erstelle ein einfaches Haus mit Tür, Fenstern und Schornstein in SVG.",
    "svg haus zeichnen mit dach", "Wie male ich ein Kinderbild-Haus aus Grundformen in SVG?"],
   ["Draw a house with a roof as an SVG illustration.", "Create a simple house with a door, windows and a chimney in SVG.",
    "svg draw a house with a roof", "How do I paint a simple house from basic shapes in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
     <rect width="200" height="200" fill="#e0f2fe"/>
     <rect y="160" width="200" height="40" fill="#86efac"/>
     <rect x="130" y="45" width="18" height="40" fill="#7f1d1d"/>
     <polygon points="30,95 100,40 170,95" fill="#b91c1c"/>
     <rect x="45" y="95" width="110" height="70" fill="#fde68a"/>
     <rect x="88" y="120" width="26" height="45" fill="#92400e"/>
     <rect x="58" y="108" width="22" height="22" fill="#bfdbfe"/>
     <rect x="122" y="108" width="22" height="22" fill="#bfdbfe"/>
     <path d="M69 108 V130 M58 119 H80 M133 108 V130 M122 119 H144" stroke="#ffffff" stroke-width="3"/>
   </svg>
   """,
   "Die Reihenfolge im Code bestimmt die Ebenen: zuerst Himmel und Wiese, dann der Schornstein, darüber das Dach als "
   "Dreieck, danach Wände, Tür und Fenster. Der Schornstein liegt hinter dem Dach, deshalb sieht man nur sein oberes "
   "Stück; die weißen Linien sind die Fensterkreuze.",
   "The order in the code decides the layers: sky and lawn first, then the chimney, the roof triangle on top of it, "
   "then walls, door and windows. The chimney is behind the roof, so only its upper part shows; the white lines are "
   "the window bars.")

_g("ill_baum",
   ["Zeichne einen Baum als SVG.", "Erstelle einen Laubbaum mit Stamm und runder Krone in SVG.",
    "svg baum illustration", "Wie zeichne ich einen einfachen Baum aus Kreisen in SVG?"],
   ["Draw a tree as an SVG.", "Create a deciduous tree with a trunk and a round crown in SVG.",
    "svg tree illustration", "How do I draw a simple tree from circles in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
     <ellipse cx="100" cy="182" rx="60" ry="8" fill="#bbf7d0"/>
     <rect x="88" y="110" width="24" height="72" rx="4" fill="#92400e"/>
     <circle cx="65" cy="100" r="32" fill="#15803d"/>
     <circle cx="135" cy="100" r="32" fill="#15803d"/>
     <circle cx="100" cy="80" r="45" fill="#16a34a"/>
     <circle cx="100" cy="55" r="30" fill="#22c55e"/>
   </svg>
   """,
   "Der Stamm ist ein abgerundetes Rechteck, die Krone setzt sich aus vier überlappenden Kreisen in verschiedenen "
   "Grüntönen zusammen. Weil die Krone nach dem Stamm kommt, verdeckt sie dessen oberes Ende; die helle Ellipse "
   "darunter ist der Boden.",
   "The trunk is a rounded rectangle, and the crown is made of four overlapping circles in different shades of "
   "green. Because the crown comes after the trunk, it covers its upper end; the light ellipse underneath is the "
   "ground.")

_g("ill_berge",
   ["Zeichne Berge mit Sonne als SVG.", "Erstelle eine Berglandschaft mit Schneekappen und Sonne in SVG.",
    "svg berge sonne illustration", "Wie zeichne ich zwei Berge mit Schnee auf den Gipfeln in SVG?"],
   ["Draw mountains with a sun as an SVG.", "Create a mountain landscape with snowcaps and a sun in SVG.",
    "svg mountains sun illustration", "How do I draw two mountains with snow on the peaks in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
     <rect width="200" height="200" fill="#bae6fd"/>
     <circle cx="150" cy="55" r="25" fill="#facc15"/>
     <polygon points="0,180 70,60 140,180" fill="#64748b"/>
     <polygon points="70,60 85.8,87 78,82 70,90 62,82 54.2,87" fill="#ffffff"/>
     <polygon points="80,180 145,85 200,180" fill="#475569"/>
     <polygon points="145,85 157.7,107 151,102 145,110 139,102 129.9,107" fill="#ffffff"/>
     <rect y="175" width="200" height="25" fill="#4ade80"/>
   </svg>
   """,
   "Die Berge sind Dreiecke, die Schneekappen kleinere Polygone mit gezackter Unterkante, deren äußere Ecken genau auf "
   "den Bergflanken liegen. Der linke Berg steht im Code zuerst und wird vom rechten teilweise verdeckt.",
   "The mountains are triangles, and the snowcaps are smaller polygons with a jagged lower edge whose outer corners "
   "lie exactly on the mountain slopes. The left mountain comes first in the code and is partly covered by the "
   "right one.")

_g("ill_sonnenuntergang",
   ["Zeichne einen Sonnenuntergang am Meer als SVG.", "Erstelle einen Sonnenuntergang mit Farbverlauf-Himmel in SVG.",
    "svg sonnenuntergang illustration", "Wie male ich eine halbe Sonne am Horizont mit Spiegelung in SVG?"],
   ["Draw a sunset over the sea as an SVG.", "Create a sunset with a gradient sky in SVG.",
    "svg sunset illustration", "How do I paint half a sun on the horizon with a reflection in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
     <defs>
       <linearGradient id="sunset-sky" x1="0" y1="0" x2="0" y2="1">
         <stop offset="0" stop-color="#4c1d95"/>
         <stop offset="0.6" stop-color="#f43f5e"/>
         <stop offset="1" stop-color="#fb923c"/>
       </linearGradient>
       <linearGradient id="sea" x1="0" y1="0" x2="0" y2="1">
         <stop offset="0" stop-color="#1e3a8a"/>
         <stop offset="1" stop-color="#0f172a"/>
       </linearGradient>
     </defs>
     <rect width="200" height="130" fill="url(#sunset-sky)"/>
     <circle cx="100" cy="130" r="45" fill="#fde047"/>
     <rect y="130" width="200" height="70" fill="url(#sea)"/>
     <path d="M70 145 h60 M80 160 h40 M90 175 h20" stroke="#fde047" stroke-width="4" stroke-linecap="round"
           opacity="0.8"/>
   </svg>
   """,
   "Der Himmel ist ein senkrechter Verlauf von Violett über Rot zu Orange. Die Sonne ist ein voller Kreis auf dem "
   "Horizont, dessen untere Hälfte vom danach gezeichneten Meer verdeckt wird; drei kürzer werdende Linien bilden "
   "die Spiegelung.",
   "The sky is a vertical gradient from purple through red to orange. The sun is a full circle on the horizon whose "
   "lower half is covered by the sea drawn after it; three shrinking lines form the reflection.")

_g("ill_smiley",
   ["Zeichne einen Smiley als SVG.", "Erstelle ein lachendes Gesicht in SVG.", "svg smiley emoji gesicht",
    "Wie zeichne ich ein gelbes Smiley-Gesicht mit Lächeln in SVG?"],
   ["Draw a smiley as an SVG.", "Create a smiling face in SVG.", "svg smiley emoji face",
    "How do I draw a yellow smiley face with a smile in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
     <circle cx="100" cy="100" r="90" fill="#facc15" stroke="#ca8a04" stroke-width="4"/>
     <ellipse cx="70" cy="80" rx="10" ry="15" fill="#422006"/>
     <ellipse cx="130" cy="80" rx="10" ry="15" fill="#422006"/>
     <path d="M55 120 Q100 165 145 120" fill="none" stroke="#422006" stroke-width="8" stroke-linecap="round"/>
   </svg>
   """,
   "Das Gesicht ist ein großer Kreis, die Augen sind zwei Ellipsen. Der Mund ist eine quadratische Bézierkurve "
   "(`Q`), deren Kontrollpunkt unterhalb der Endpunkte liegt; dadurch biegt sie sich zu einem Lächeln.",
   "The face is a large circle and the eyes are two ellipses. The mouth is a quadratic Bézier curve (`Q`) whose "
   "control point lies below the end points, so it bends into a smile.",
   follow=[("Und wie mache ich daraus ein trauriges Gesicht?", "And how do I turn it into a sad face?",
            S("""
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
                <circle cx="100" cy="100" r="90" fill="#facc15" stroke="#ca8a04" stroke-width="4"/>
                <ellipse cx="70" cy="80" rx="10" ry="15" fill="#422006"/>
                <ellipse cx="130" cy="80" rx="10" ry="15" fill="#422006"/>
                <path d="M60 150 Q100 110 140 150" fill="none" stroke="#422006" stroke-width="8" stroke-linecap="round"/>
              </svg>
              """),
            "Der Kontrollpunkt des Munds liegt jetzt oberhalb der Endpunkte (`Q100 110`), deshalb biegt sich die "
            "Kurve nach oben, und die Mundwinkel zeigen nach unten.",
            "The mouth's control point now lies above the end points (`Q100 110`), so the curve bends upwards and the "
            "corners of the mouth point down.")])

_g("ill_regenwolke",
   ["Zeichne eine Wolke mit Regen als SVG.", "Erstelle eine graue Regenwolke mit Tropfen in SVG.",
    "svg regen wolke wetter", "Wie zeichne ich ein Regenwetter-Symbol aus Kreisen und Linien in SVG?"],
   ["Draw a cloud with rain as an SVG.", "Create a gray rain cloud with drops in SVG.", "svg rain cloud weather",
    "How do I draw a rainy weather symbol from circles and lines in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
     <g fill="#94a3b8">
       <circle cx="70" cy="90" r="30"/>
       <circle cx="105" cy="70" r="38"/>
       <circle cx="140" cy="92" r="28"/>
       <rect x="70" y="90" width="70" height="30"/>
     </g>
     <path d="M70 135 l-6 18 M100 135 l-6 18 M130 135 l-6 18 M85 160 l-6 18 M115 160 l-6 18"
           stroke="#3b82f6" stroke-width="5" stroke-linecap="round"/>
   </svg>
   """,
   "Die Wolke besteht aus drei überlappenden Kreisen und einem Rechteck für die gerade Unterkante; alle übernehmen die "
   "Füllfarbe der Gruppe. Die Regentropfen sind kurze schräge Linien in einem einzigen Pfad.",
   "The cloud is made of three overlapping circles plus a rectangle for the straight bottom edge, all taking the "
   "group's fill color. The raindrops are short slanted lines in a single path.")

_g("ill_blume",
   ["Zeichne eine Blume als SVG.", "Erstelle eine Blume mit fünf Blütenblättern, Stiel und Blatt in SVG.",
    "svg blume illustration", "Wie ordne ich Blütenblätter in SVG gleichmäßig um eine Mitte an?"],
   ["Draw a flower as an SVG.", "Create a flower with five petals, a stem and a leaf in SVG.",
    "svg flower illustration", "How do I arrange petals evenly around a center in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
     <path d="M100 110 V190" stroke="#16a34a" stroke-width="6" stroke-linecap="round"/>
     <path d="M100 165 Q130 135 155 148 Q130 172 100 165 Z" fill="#22c55e"/>
     <g fill="#f472b6">
       <circle cx="100" cy="54" r="20"/>
       <circle cx="124.7" cy="72" r="20"/>
       <circle cx="115.3" cy="101" r="20"/>
       <circle cx="84.7" cy="101" r="20"/>
       <circle cx="75.3" cy="72" r="20"/>
     </g>
     <circle cx="100" cy="80" r="16" fill="#facc15"/>
   </svg>
   """,
   "Die fünf rosa Kreise liegen im Abstand von 72° auf einem Kreis mit Radius 26 um die Blütenmitte (100, 80), der "
   "gelbe Kreis darüber bildet das Zentrum. Stiel und Blatt entstehen aus einer Linie und zwei quadratischen Kurven.",
   "The five pink circles sit 72° apart on a circle with radius 26 around the center of the flower (100, 80), and "
   "the yellow circle on top forms the middle. Stem and leaf are made of a line and two quadratic curves.")

_g("ill_rakete",
   ["Zeichne eine Rakete als SVG.", "Erstelle eine Rakete mit Fenster, Flossen und Flamme in SVG.",
    "svg rakete illustration", "Wie zeichne ich eine Weltraumrakete aus Pfaden und Grundformen in SVG?"],
   ["Draw a rocket as an SVG.", "Create a rocket with a window, fins and a flame in SVG.",
    "svg rocket illustration", "How do I draw a space rocket from paths and basic shapes in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
     <polygon points="78,115 55,170 82,158" fill="#dc2626"/>
     <polygon points="122,115 145,170 118,158" fill="#dc2626"/>
     <path d="M88 160 Q100 200 112 160 Z" fill="#f97316"/>
     <path d="M100 20 C130 45 132 100 120 160 H80 C68 100 70 45 100 20 Z" fill="#e5e7eb" stroke="#475569"
           stroke-width="3"/>
     <circle cx="100" cy="85" r="14" fill="#38bdf8" stroke="#475569" stroke-width="4"/>
   </svg>
   """,
   "Der Rumpf ist ein geschlossener Pfad aus zwei kubischen Kurven, die oben in einer Spitze zusammenlaufen. Flossen "
   "und Flamme stehen im Code vor dem Rumpf und liegen deshalb dahinter; das runde Fenster kommt zuletzt.",
   "The body is a closed path made of two cubic curves that meet in a point at the top. Fins and flame come before "
   "the body in the code, so they sit behind it; the round window comes last.")

_g("ill_katze",
   ["Zeichne eine Katze aus Grundformen als SVG.", "Erstelle ein Katzengesicht mit Ohren und Schnurrhaaren in SVG.",
    "svg katze zeichnen", "Wie zeichne ich einen Katzenkopf aus Kreis, Ellipsen und Dreiecken in SVG?"],
   ["Draw a cat from basic shapes as an SVG.", "Create a cat face with ears and whiskers in SVG.", "svg draw a cat",
    "How do I draw a cat's head from a circle, ellipses and triangles in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
     <polygon points="48,80 55,20 90,55" fill="#f97316"/>
     <polygon points="152,80 145,20 110,55" fill="#f97316"/>
     <polygon points="58,66 60,36 80,56" fill="#fdba74"/>
     <polygon points="142,66 140,36 120,56" fill="#fdba74"/>
     <circle cx="100" cy="110" r="65" fill="#f97316"/>
     <ellipse cx="75" cy="100" rx="9" ry="13" fill="#1f2937"/>
     <ellipse cx="125" cy="100" rx="9" ry="13" fill="#1f2937"/>
     <polygon points="92,124 108,124 100,134" fill="#db2777"/>
     <path d="M100 134 Q100 146 88 146 M100 134 Q100 146 112 146" fill="none" stroke="#1f2937" stroke-width="3"
           stroke-linecap="round"/>
     <path d="M25 118 L75 126 M25 140 L75 133 M175 118 L125 126 M175 140 L125 133" stroke="#1f2937"
           stroke-width="2" stroke-linecap="round"/>
   </svg>
   """,
   "Die Katze besteht nur aus Grundformen: Ohren aus Dreiecken, Kopf als Kreis, Augen als Ellipsen und eine "
   "dreieckige Nase. Die Ohren stehen im Code vor dem Kopf, damit ihre Unterkante vom Kreis verdeckt wird; Mund und "
   "Schnurrhaare sind Pfade.",
   "The cat is made only of basic shapes: triangles for the ears, a circle for the head, ellipses for the eyes and "
   "a triangular nose. The ears come before the head in the code so the circle hides their lower edge; mouth and "
   "whiskers are paths.")

_g("ill_auto",
   ["Zeichne ein Auto aus Grundformen als SVG.", "Erstelle ein einfaches blaues Auto mit Rädern und Fenstern in SVG.",
    "svg auto zeichnen", "Wie zeichne ich ein Auto von der Seite in SVG?"],
   ["Draw a car from basic shapes as an SVG.", "Create a simple blue car with wheels and windows in SVG.",
    "svg draw a car", "How do I draw a car from the side in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 120" width="220" height="120">
     <polygon points="55,60 75,28 145,28 170,60" fill="#60a5fa"/>
     <polygon points="82,58 92,36 112,36 112,58" fill="#dbeafe"/>
     <polygon points="120,58 120,36 140,36 156,58" fill="#dbeafe"/>
     <rect x="20" y="58" width="180" height="35" rx="10" fill="#2563eb"/>
     <rect x="188" y="66" width="10" height="8" rx="2" fill="#fde047"/>
     <circle cx="60" cy="95" r="16" fill="#1f2937"/>
     <circle cx="60" cy="95" r="7" fill="#d1d5db"/>
     <circle cx="160" cy="95" r="16" fill="#1f2937"/>
     <circle cx="160" cy="95" r="7" fill="#d1d5db"/>
   </svg>
   """,
   "Das Auto setzt sich aus Grundformen zusammen: ein Trapez als Kabine, zwei Polygone als Fenster, ein abgerundetes "
   "Rechteck als Karosserie mit gelbem Scheinwerfer und je zwei Kreise pro Rad. Die Räder kommen zuletzt, damit sie "
   "über der Karosserie liegen.",
   "The car is built from basic shapes: a trapezoid for the cabin, two polygons for the windows, a rounded rectangle "
   "for the body with a yellow headlight and two circles per wheel. The wheels come last so they sit on top of the "
   "body.")

_g("ill_fisch",
   ["Zeichne einen Fisch als SVG.", "Erstelle einen orangefarbenen Fisch mit Schwanzflosse und Auge in SVG.",
    "svg fisch illustration", "Wie zeichne ich einen einfachen Fisch aus Ellipse und Dreieck in SVG?"],
   ["Draw a fish as an SVG.", "Create an orange fish with a tail fin and an eye in SVG.", "svg fish illustration",
    "How do I draw a simple fish from an ellipse and a triangle in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 140" width="200" height="140">
     <polygon points="150,70 190,35 190,105" fill="#f97316"/>
     <path d="M78 40 Q98 5 125 40 Z" fill="#f97316"/>
     <ellipse cx="95" cy="70" rx="65" ry="40" fill="#fb923c"/>
     <path d="M78 48 Q90 70 78 92" fill="none" stroke="#ea580c" stroke-width="4" stroke-linecap="round"/>
     <circle cx="58" cy="60" r="9" fill="#ffffff"/>
     <circle cx="56" cy="60" r="4.5" fill="#1f2937"/>
     <path d="M33 78 Q40 82 47 78" fill="none" stroke="#9a3412" stroke-width="3" stroke-linecap="round"/>
   </svg>
   """,
   "Der Körper ist eine Ellipse, die Schwanzflosse ein Dreieck und die Rückenflosse eine quadratische Kurve; beide "
   "Flossen stehen im Code vor dem Körper, damit ihre Ansätze verdeckt werden. Das Auge besteht aus zwei Kreisen, "
   "der Bogen dahinter deutet die Kiemen an.",
   "The body is an ellipse, the tail fin a triangle and the dorsal fin a quadratic curve; both fins come before the "
   "body in the code so their bases are hidden. The eye is made of two circles, and the arc behind it suggests the "
   "gills.")

_g("ill_schneemann",
   ["Zeichne einen Schneemann als SVG.", "Erstelle einen Schneemann mit Hut, Karottennase und Armen in SVG.",
    "svg schneemann winter", "Wie zeichne ich einen Schneemann aus drei Kreisen in SVG?"],
   ["Draw a snowman as an SVG.", "Create a snowman with a hat, a carrot nose and arms in SVG.",
    "svg snowman winter", "How do I draw a snowman from three circles in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 230" width="200" height="230">
     <rect width="200" height="230" fill="#dbeafe"/>
     <ellipse cx="100" cy="214" rx="90" ry="12" fill="#ffffff"/>
     <g fill="#ffffff" stroke="#cbd5e1" stroke-width="2">
       <circle cx="100" cy="172" r="44"/>
       <circle cx="100" cy="108" r="32"/>
       <circle cx="100" cy="58" r="24"/>
     </g>
     <path d="M70 102 L35 78 M130 102 L165 78" stroke="#78350f" stroke-width="4" stroke-linecap="round"/>
     <rect x="72" y="30" width="56" height="6" fill="#1f2937"/>
     <rect x="82" y="6" width="36" height="26" fill="#1f2937"/>
     <circle cx="92" cy="54" r="3" fill="#1f2937"/>
     <circle cx="108" cy="54" r="3" fill="#1f2937"/>
     <polygon points="100,60 124,64 100,68" fill="#f97316"/>
     <g fill="#1f2937">
       <circle cx="100" cy="96" r="3.5"/>
       <circle cx="100" cy="110" r="3.5"/>
       <circle cx="100" cy="124" r="3.5"/>
     </g>
   </svg>
   """,
   "Drei weiße Kreise mit hellgrauem Rand werden von unten nach oben kleiner; der hellblaue Hintergrund macht das "
   "Weiß sichtbar. Hut aus zwei Rechtecken, Karottennase als Dreieck, Knöpfe und braune Linien als Arme "
   "vervollständigen die Figur.",
   "Three white circles with a light gray outline get smaller from bottom to top; the light blue background makes "
   "the white visible. A hat made of two rectangles, a triangular carrot nose, buttons and brown lines as arms "
   "complete the figure.")

_g("ill_ballon",
   ["Zeichne einen Luftballon als SVG.", "Erstelle einen roten Luftballon mit Schnur in SVG.",
    "svg luftballon illustration", "Wie zeichne ich einen Ballon mit Glanzpunkt und geschwungener Schnur in SVG?"],
   ["Draw a balloon as an SVG.", "Create a red balloon with a string in SVG.", "svg balloon illustration",
    "How do I draw a balloon with a highlight and a curvy string in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 220" width="200" height="220">
     <path d="M100 160 Q90 180 102 195 T100 215" fill="none" stroke="#64748b" stroke-width="2"/>
     <ellipse cx="100" cy="85" rx="55" ry="65" fill="#ef4444"/>
     <polygon points="100,148 92,160 108,160" fill="#dc2626"/>
     <ellipse cx="80" cy="60" rx="10" ry="18" fill="#ffffff" opacity="0.5" transform="rotate(-25 80 60)"/>
   </svg>
   """,
   "Der Ballon ist eine Ellipse mit einem kleinen Dreieck als Knoten, der Glanzpunkt eine halbtransparente, gedrehte "
   "Ellipse. Die Schnur ist eine Kurve aus `Q` und `T`, damit sie leicht geschwungen herunterhängt.",
   "The balloon is an ellipse with a small triangle as the knot, and the highlight is a semi-transparent, rotated "
   "ellipse. The string is a curve made of `Q` and `T` so it hangs down in a gentle wave.")

_g("ill_nachthimmel",
   ["Zeichne einen Nachthimmel mit Mond und Sternen als SVG.", "Erstelle eine Mondsichel mit Sternen auf dunklem Grund in SVG.",
    "svg nachthimmel mond sterne", "Wie zeichne ich eine Mondsichel mit einer Maske in SVG?"],
   ["Draw a night sky with a moon and stars as an SVG.", "Create a crescent moon with stars on a dark background in SVG.",
    "svg night sky moon stars", "How do I draw a crescent moon with a mask in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
     <defs>
       <mask id="crescent">
         <rect width="200" height="200" fill="#ffffff"/>
         <circle cx="128" cy="78" r="45" fill="#000000"/>
       </mask>
     </defs>
     <rect width="200" height="200" rx="16" fill="#0f172a"/>
     <circle cx="105" cy="95" r="50" fill="#fde68a" mask="url(#crescent)"/>
     <g fill="#ffffff">
       <circle cx="30" cy="40" r="2"/>
       <circle cx="70" cy="25" r="1.5"/>
       <circle cx="170" cy="30" r="2"/>
       <circle cx="180" cy="95" r="1.5"/>
       <circle cx="25" cy="105" r="1.5"/>
       <circle cx="120" cy="180" r="2"/>
       <polygon points="50,140 53,147 60,150 53,153 50,160 47,153 40,150 47,147"/>
       <polygon points="165,155 167,160 172,162 167,164 165,169 163,164 158,162 163,160"/>
     </g>
   </svg>
   """,
   "Die Mondsichel entsteht mit einer Maske: Der schwarze Kreis in der Maske stanzt einen Teil des gelben Kreises aus. "
   "Die Sterne sind kleine Kreise und zwei vierzackige Polygone.",
   "The crescent comes from a mask: the black circle in the mask cuts a piece out of the yellow circle. The stars are "
   "small circles and two four-pointed polygons.")

_g("ill_pilz",
   ["Zeichne einen Fliegenpilz als SVG.", "Erstelle einen roten Pilz mit weißen Punkten in SVG.",
    "svg pilz illustration", "Wie zeichne ich einen Pilzhut als Halbkreis in SVG?"],
   ["Draw a toadstool as an SVG.", "Create a red mushroom with white spots in SVG.", "svg mushroom illustration",
    "How do I draw a mushroom cap as a half circle in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
     <ellipse cx="100" cy="185" rx="70" ry="8" fill="#bbf7d0"/>
     <path d="M80 110 Q75 160 70 182 H130 Q125 160 120 110 Z" fill="#fef3c7" stroke="#d6d3d1" stroke-width="2"/>
     <path d="M20 115 A80 80 0 0 1 180 115 Z" fill="#dc2626"/>
     <g fill="#ffffff">
       <circle cx="70" cy="80" r="10"/>
       <circle cx="115" cy="60" r="12"/>
       <circle cx="145" cy="95" r="8"/>
       <circle cx="45" cy="105" r="6"/>
       <circle cx="100" cy="100" r="7"/>
     </g>
   </svg>
   """,
   "Der Hut ist ein Halbkreis aus einem einzigen Bogen (`A80 80 0 0 1 180 115`) mit `Z` als gerader Unterkante; die "
   "weißen Punkte liegen alle innerhalb dieses Halbkreises. Der Stiel steht im Code davor, sodass der Hut sein "
   "oberes Ende verdeckt.",
   "The cap is a half circle made of a single arc (`A80 80 0 0 1 180 115`) with `Z` as the straight bottom edge; the "
   "white spots all lie inside that half circle. The stem comes before it in the code, so the cap hides its upper "
   "end.")


# ============================================================================ Logos und Abzeichen
_kat("logos")

_g("logo_badge_rund",
   ["Erstelle ein rundes Badge mit Text als SVG.", "Wie zeichne ich ein rundes Qualitätssiegel in SVG?",
    "svg rundes abzeichen logo", "Gib mir ein kreisförmiges Logo mit Innenring und zwei Textzeilen als SVG."],
   ["Create a round badge with text as an SVG.", "How do I draw a round quality seal in SVG?",
    "svg round badge logo", "Give me a circular logo with an inner ring and two lines of text as an SVG."],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
     <circle cx="100" cy="100" r="92" fill="#1e3a8a"/>
     <circle cx="100" cy="100" r="80" fill="none" stroke="#fbbf24" stroke-width="3"/>
     <text x="100" y="94" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="40"
           font-weight="bold" fill="#ffffff">TOP</text>
     <text x="100" y="126" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="18"
           letter-spacing="3" fill="#fbbf24">«QUALITÄT§QUALITY»</text>
   </svg>
   """,
   "Zwei Kreise bilden Grundfläche und goldenen Innenring, zwei zentrierte Texte (`text-anchor=\"middle\"`) die "
   "Beschriftung. `letter-spacing` sperrt die untere Zeile etwas, wie es bei Abzeichen üblich ist.",
   "Two circles form the base and the golden inner ring, and two centered texts (`text-anchor=\"middle\"`) the "
   "label. `letter-spacing` spaces out the lower line a little, as is common on badges.")

_g("logo_monogramm",
   ["Erstelle ein Monogramm-Logo mit zwei Initialen als SVG.", "Wie mache ich ein Logo aus Initialen in SVG?",
    "svg monogramm logo", "Gib mir ein quadratisches Logo mit den Buchstaben MK als SVG."],
   ["Create a monogram logo with two initials as an SVG.", "How do I make a logo from initials in SVG?",
    "svg monogram logo", "Give me a square logo with the letters MK as an SVG."],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">
     <rect x="4" y="4" width="112" height="112" rx="24" fill="#111827"/>
     <text x="60" y="60" text-anchor="middle" dominant-baseline="central" font-family="Georgia, 'Times New Roman', serif"
           font-size="52" font-weight="bold" fill="#f9fafb">MK</text>
   </svg>
   """,
   "Das Monogramm ist ein abgerundetes Quadrat mit zwei zentrierten Initialen. Für ein Logo, das überall gleich "
   "aussieht, wandelst du den Text später in Pfade um (in Inkscape mit Pfad > Objekt in Pfad umwandeln), sonst wird "
   "die Schrift des Betrachters verwendet.",
   "The monogram is a rounded square with two centered initials. For a logo that looks the same everywhere, convert "
   "the text to paths later (in Inkscape with Path > Object to Path), otherwise the viewer's fonts are used.")

_g("logo_schild",
   ["Erstelle ein Schild-Logo (Wappenform) als SVG.", "Wie zeichne ich ein Sicherheits-Schild mit Haken in SVG?",
    "svg shield logo", "Gib mir ein Wappenschild mit Häkchen als SVG."],
   ["Create a shield logo as an SVG.", "How do I draw a security shield with a check mark in SVG?",
    "svg shield logo example", "Give me a crest-shaped shield with a check mark as an SVG."],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 220" width="200" height="220">
     <path d="M100 10 L180 40 V105 C180 155 145 190 100 210 C55 190 20 155 20 105 V40 Z"
           fill="#1d4ed8" stroke="#1e3a8a" stroke-width="6" stroke-linejoin="round"/>
     <path d="M65 110 L90 135 L140 80" fill="none" stroke="#ffffff" stroke-width="14" stroke-linecap="round"
           stroke-linejoin="round"/>
   </svg>
   """,
   "Der Schildumriss ist ein Pfad: schräge Oberkanten mit Spitze, senkrechte Seiten und zwei kubische Kurven, die "
   "unten in einer Spitze zusammenlaufen. Darauf liegt ein dicker weißer Haken aus zwei Strecken.",
   "The shield outline is a path: slanted top edges meeting in a point, vertical sides and two cubic curves that "
   "meet in a point at the bottom. On top sits a thick white check mark made of two segments.")

_g("logo_banner",
   ["Erstelle ein Banner (Schriftband) mit Text als SVG.", "Wie zeichne ich ein Band mit eingekerbten Enden in SVG?",
    "svg ribbon banner", "Gib mir ein rotes Spruchband mit „Willkommen“ als SVG."],
   ["Create a banner (ribbon) with text as an SVG.", "How do I draw a ribbon with notched ends in SVG?",
    "svg ribbon banner example", "Give me a red ribbon banner saying \"Welcome\" as an SVG."],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 120" width="300" height="120">
     <polygon points="10,45 60,45 60,100 10,100 25,72.5" fill="#b91c1c"/>
     <polygon points="290,45 240,45 240,100 290,100 275,72.5" fill="#b91c1c"/>
     <polygon points="40,85 60,85 60,100" fill="#7f1d1d"/>
     <polygon points="260,85 240,85 240,100" fill="#7f1d1d"/>
     <rect x="40" y="25" width="220" height="60" fill="#dc2626"/>
     <text x="150" y="55" text-anchor="middle" dominant-baseline="central" font-family="Arial, Helvetica, sans-serif"
           font-size="24" font-weight="bold" letter-spacing="2" fill="#ffffff">«WILLKOMMEN§WELCOME»</text>
   </svg>
   """,
   "Das Band ist ein Rechteck, die beiden Enden liegen tiefer dahinter und haben eine dreieckige Kerbe (fünfter "
   "Punkt des Polygons). Die kleinen dunklen Dreiecke an den Ecken wirken wie die Falte, an der das Band nach hinten "
   "umknickt.",
   "The band is a rectangle, and the two ends sit lower behind it with a triangular notch (the fifth point of each "
   "polygon). The small dark triangles at the corners look like the fold where the ribbon bends backwards.")

_g("logo_stoerer",
   ["Erstelle einen Zacken-Störer mit „NEU“ als SVG.", "Wie zeichne ich einen Starburst-Aufkleber für Angebote in SVG?",
    "svg starburst badge sale", "Gib mir ein gezacktes Rund-Abzeichen mit Text als SVG."],
   ["Create a starburst sticker saying \"NEW\" as an SVG.", "How do I draw a starburst badge for offers in SVG?",
    "svg starburst badge sale", "Give me a jagged round badge with text as an SVG."],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
     <polygon points="100,10 114.8,25.5 134.4,16.9 142.2,36.8 163.6,36.4 163.2,57.8 183.1,65.6 174.5,85.2
                      190,100 174.5,114.8 183.1,134.4 163.2,142.2 163.6,163.6 142.2,163.2 134.4,183.1 114.8,174.5
                      100,190 85.2,174.5 65.6,183.1 57.8,163.2 36.4,163.6 36.8,142.2 16.9,134.4 25.5,114.8
                      10,100 25.5,85.2 16.9,65.6 36.8,57.8 36.4,36.4 57.8,36.8 65.6,16.9 85.2,25.5"
              fill="#f43f5e"/>
     <circle cx="100" cy="100" r="64" fill="none" stroke="#ffffff" stroke-width="3" stroke-dasharray="6 5"/>
     <text x="100" y="100" text-anchor="middle" dominant-baseline="central" font-family="Arial, Helvetica, sans-serif"
           font-size="48" font-weight="bold" fill="#ffffff">«NEU§NEW»</text>
   </svg>
   """,
   "Der Zackenrand ist ein Polygon mit 32 Punkten, die abwechselnd auf den Radien 90 und 76 um die Mitte liegen. Ein "
   "gestrichelter weißer Ring und der zentrierte Text machen daraus einen typischen Störer für Angebote.",
   "The jagged edge is a polygon with 32 points alternating between radii of 90 and 76 around the center. A dashed "
   "white ring and the centered text turn it into a typical sticker for special offers.")

_g("logo_sechseck",
   ["Erstelle ein Sechseck-Logo mit Blitz als SVG.", "Wie zeichne ich ein Logo in Sechseckform mit Innenrahmen in SVG?",
    "svg hexagon logo", "Gib mir ein türkises Hexagon-Logo als SVG."],
   ["Create a hexagon logo with a lightning bolt as an SVG.", "How do I draw a hexagon-shaped logo with an inner frame in SVG?",
    "svg hexagon logo example", "Give me a teal hexagon logo as an SVG."],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
     <polygon points="100,10 177.9,55 177.9,145 100,190 22.1,145 22.1,55" fill="#0d9488"/>
     <polygon points="100,35 156.3,67.5 156.3,132.5 100,165 43.7,132.5 43.7,67.5" fill="none" stroke="#99f6e4"
              stroke-width="4"/>
     <polygon points="110,50 70,108 98,108 88,150 130,88 102,88" fill="#fef08a"/>
   </svg>
   """,
   "Die beiden Sechsecke haben ihre Ecken auf Kreisen mit Radius 90 und 65 um den Mittelpunkt; das innere ist nur "
   "als Rahmen gezeichnet. Der Blitz in der Mitte ist ein Polygon mit sechs Punkten.",
   "The two hexagons have their corners on circles with radius 90 and 65 around the center; the inner one is drawn "
   "only as a frame. The lightning bolt in the middle is a polygon with six points.")

_g("logo_medaille",
   ["Erstelle eine Medaille mit Stern und Bändern als SVG.", "Wie zeichne ich ein Gewinner-Abzeichen in SVG?",
    "svg medaille award", "Gib mir eine goldene Auszeichnung mit Schleifenbändern als SVG."],
   ["Create a medal with a star and ribbons as an SVG.", "How do I draw a winner's badge in SVG?",
    "svg medal award", "Give me a golden award with ribbon tails as an SVG."],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 220" width="200" height="220">
     <polygon points="70,130 50,205 72,195 88,212 100,140" fill="#2563eb"/>
     <polygon points="130,130 150,205 128,195 112,212 100,140" fill="#1d4ed8"/>
     <circle cx="100" cy="92" r="70" fill="#facc15" stroke="#ca8a04" stroke-width="6"/>
     <polygon points="100,52 110,78.2 138,79.6 116.2,97.3 123.5,124.4 100,109 76.5,124.4 83.8,97.3 62,79.6 90,78.2"
              fill="#ca8a04"/>
   </svg>
   """,
   "Zwei Polygone mit Kerbe am Ende bilden die Bänder und liegen hinter der goldenen Medaille. Der Stern in der Mitte "
   "hat wie jeder fünfzackige Stern zehn Eckpunkte, hier abwechselnd auf den Radien 40 und 17.",
   "Two polygons with a notch at the end form the ribbons and sit behind the golden medal. Like any five-pointed "
   "star, the one in the middle has ten corner points, here alternating between radii of 40 and 17.")


# ============================================================================ Diagramme
_kat("diagramme")

_g("diag_balken",
   ["Erstelle ein Balkendiagramm mit Achsen als SVG.", "Wie zeichne ich ein Säulendiagramm mit Beschriftung in SVG?",
    "svg bar chart mit achsen", "Wie rechne ich Werte in die Höhe von SVG-Balken um?"],
   ["Create a bar chart with axes as an SVG.", "How do I draw a column chart with labels in SVG?",
    "svg bar chart with axes", "How do I convert values into the height of SVG bars?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 220" width="320" height="220">
     <path d="M50 20 H300 M50 60 H300 M50 100 H300 M50 140 H300" stroke="#e5e7eb"/>
     <g fill="#3b82f6">
       <rect x="70" y="116" width="36" height="64"/>
       <rect x="130" y="76" width="36" height="104"/>
       <rect x="190" y="44" width="36" height="136"/>
       <rect x="250" y="92" width="36" height="88"/>
     </g>
     <path d="M50 20 V180 H300" fill="none" stroke="#374151" stroke-width="2"/>
     <g font-family="Arial, Helvetica, sans-serif" font-size="12" fill="#374151">
       <g text-anchor="end">
         <text x="42" y="184">0</text>
         <text x="42" y="144">25</text>
         <text x="42" y="104">50</text>
         <text x="42" y="64">75</text>
         <text x="42" y="24">100</text>
       </g>
       <g text-anchor="middle">
         <text x="88" y="198">Jan</text>
         <text x="148" y="198">Feb</text>
         <text x="208" y="198">«Mär§Mar»</text>
         <text x="268" y="198">Apr</text>
       </g>
     </g>
   </svg>
   """,
   "Die y-Achse reicht von 0 bis 100 auf 160 Einheiten Höhe, also 1,6 Einheiten pro Wert: Der Februar-Balken mit dem "
   "Wert 65 ist 104 hoch und beginnt bei y = 180 − 104 = 76. Weil die y-Achse in SVG nach unten zeigt, rechnest du "
   "`y` immer von der Grundlinie aus.",
   "The y-axis spans 0 to 100 over 160 units of height, i.e. 1.6 units per value: the February bar with the value 65 "
   "is 104 tall and starts at y = 180 − 104 = 76. Because the y-axis points down in SVG, you always compute `y` from "
   "the baseline.")

_g("diag_balken_horizontal",
   ["Erstelle ein horizontales Balkendiagramm als SVG.", "Wie zeichne ich waagerechte Balken mit Beschriftung links in SVG?",
    "svg horizontal bar chart", "Gib mir ein Balkendiagramm mit liegenden Balken und Werten als SVG."],
   ["Create a horizontal bar chart as an SVG.", "How do I draw horizontal bars with labels on the left in SVG?",
    "svg horizontal bar chart example", "Give me a bar chart with horizontal bars and values as an SVG."],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 150" width="300" height="150">
     <g font-family="Arial, Helvetica, sans-serif" font-size="14" fill="#374151">
       <g text-anchor="end">
         <text x="80" y="37">«Äpfel§Apples»</text>
         <text x="80" y="81">«Birnen§Pears»</text>
         <text x="80" y="125">«Kirschen§Cherries»</text>
       </g>
       <text x="256" y="37">80</text>
       <text x="206" y="81">55</text>
       <text x="166" y="125">35</text>
     </g>
     <g fill="#10b981">
       <rect x="90" y="20" width="160" height="24" rx="4"/>
       <rect x="90" y="64" width="110" height="24" rx="4"/>
       <rect x="90" y="108" width="70" height="24" rx="4"/>
     </g>
   </svg>
   """,
   "Jede Zeile besteht aus einer rechtsbündigen Beschriftung (`text-anchor=\"end\"` bei x = 80), einem Balken ab "
   "x = 90 und dem Wert dahinter. Die Breite ist der Wert mal 2, sodass 100 genau 200 Einheiten entsprächen.",
   "Each row consists of a right-aligned label (`text-anchor=\"end\"` at x = 80), a bar starting at x = 90 and the "
   "value after it. The width is the value times 2, so 100 would be exactly 200 units.")

_g("diag_kreis",
   ["Erstelle ein Kreisdiagramm (Tortendiagramm) als SVG.", "Wie zeichne ich ein Tortendiagramm mit stroke-dasharray in SVG?",
    "svg pie chart dasharray", "Gib mir ein Kreisdiagramm mit drei Anteilen und Legende als SVG."],
   ["Create a pie chart as an SVG.", "How do I draw a pie chart with stroke-dasharray in SVG?",
    "svg pie chart dasharray", "Give me a pie chart with three shares and a legend as an SVG."],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 64" width="280" height="128">
     <g fill="none" stroke-width="31.831" transform="rotate(-90 32 32)">
       <circle cx="32" cy="32" r="15.9155" stroke="#3b82f6" stroke-dasharray="45 55"/>
       <circle cx="32" cy="32" r="15.9155" stroke="#f59e0b" stroke-dasharray="30 70" stroke-dashoffset="-45"/>
       <circle cx="32" cy="32" r="15.9155" stroke="#10b981" stroke-dasharray="25 75" stroke-dashoffset="-75"/>
     </g>
     <g font-family="Arial, Helvetica, sans-serif" font-size="7" fill="#374151">
       <rect x="76" y="14" width="7" height="7" fill="#3b82f6"/>
       <text x="87" y="20">«Miete 45 %§Rent 45%»</text>
       <rect x="76" y="28" width="7" height="7" fill="#f59e0b"/>
       <text x="87" y="34">«Essen 30 %§Food 30%»</text>
       <rect x="76" y="42" width="7" height="7" fill="#10b981"/>
       <text x="87" y="48">«Sonstiges 25 %§Other 25%»</text>
     </g>
   </svg>
   """,
   "Der Radius 15,9155 ergibt einen Umfang von genau 100, deshalb entsprechen die Werte in `stroke-dasharray` direkt "
   "Prozent. Jedes Segment ist ein eigener Kreis, dessen Strich so lang ist wie sein Anteil; `stroke-dashoffset` "
   "schiebt ihn hinter die vorherigen Segmente, und `rotate(-90 32 32)` lässt das Diagramm oben beginnen. Weil der "
   "Strich doppelt so breit ist wie der Radius, füllt er den Kreis bis zur Mitte.",
   "A radius of 15.9155 gives a circumference of exactly 100, so the values in `stroke-dasharray` are percentages. "
   "Each segment is its own circle with a dash as long as its share; `stroke-dashoffset` moves it behind the "
   "previous segments, and `rotate(-90 32 32)` makes the chart start at the top. Because the stroke is twice as "
   "wide as the radius, it fills the circle all the way to the center.")

_g("diag_donut",
   ["Erstelle ein Donut-Diagramm mit Prozentzahl in der Mitte als SVG.", "Wie zeichne ich ein Ringdiagramm in SVG?",
    "svg donut chart", "Gib mir ein Donut-Chart mit zwei Segmenten und grauem Rest als SVG."],
   ["Create a donut chart with a percentage in the middle as an SVG.", "How do I draw a ring chart in SVG?",
    "svg donut chart example", "Give me a donut chart with two segments and a gray remainder as an SVG."],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 42 42" width="200" height="200">
     <circle cx="21" cy="21" r="15.9155" fill="none" stroke="#e5e7eb" stroke-width="5"/>
     <g fill="none" stroke-width="5" transform="rotate(-90 21 21)">
       <circle cx="21" cy="21" r="15.9155" stroke="#6366f1" stroke-dasharray="50 50"/>
       <circle cx="21" cy="21" r="15.9155" stroke="#ec4899" stroke-dasharray="30 70" stroke-dashoffset="-50"/>
     </g>
     <text x="21" y="21" text-anchor="middle" dominant-baseline="central" font-family="Arial, Helvetica, sans-serif"
           font-size="7" font-weight="bold" fill="#111827">«80 %§80%»</text>
   </svg>
   """,
   "Der Radius 15,9155 ergibt einen Umfang von 100, sodass `stroke-dasharray=\"50 50\"` genau 50 % des Rings färbt und "
   "das zweite Segment mit `stroke-dashoffset=\"-50\"` direkt danach beginnt. Der graue Kreis darunter zeigt den "
   "freien Rest, der Text in der Mitte die Summe.",
   "A radius of 15.9155 gives a circumference of 100, so `stroke-dasharray=\"50 50\"` colors exactly 50% of the ring "
   "and the second segment starts right after it thanks to `stroke-dashoffset=\"-50\"`. The gray circle underneath "
   "shows the free remainder, and the text in the middle the total.")

_g("diag_linie",
   ["Erstelle ein Liniendiagramm als SVG.", "Wie zeichne ich einen Kurvenverlauf mit Datenpunkten und Achsen in SVG?",
    "svg line chart", "Gib mir ein Liniendiagramm für sechs Monate als SVG."],
   ["Create a line chart as an SVG.", "How do I draw a line graph with data points and axes in SVG?",
    "svg line chart example", "Give me a line chart for six months as an SVG."],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200" width="320" height="200">
     <path d="M40 20 H300 M40 90 H300" stroke="#e5e7eb"/>
     <path d="M40 20 V160 H300" fill="none" stroke="#9ca3af" stroke-width="1.5"/>
     <polyline points="60,132 106,97 152,111 198,62 244,76 290,34" fill="none" stroke="#2563eb" stroke-width="3"
               stroke-linejoin="round"/>
     <g fill="#ffffff" stroke="#2563eb" stroke-width="2">
       <circle cx="60" cy="132" r="4"/>
       <circle cx="106" cy="97" r="4"/>
       <circle cx="152" cy="111" r="4"/>
       <circle cx="198" cy="62" r="4"/>
       <circle cx="244" cy="76" r="4"/>
       <circle cx="290" cy="34" r="4"/>
     </g>
     <g font-family="Arial, Helvetica, sans-serif" font-size="12" fill="#6b7280">
       <g text-anchor="end">
         <text x="32" y="164">0</text>
         <text x="32" y="94">50</text>
         <text x="32" y="24">100</text>
       </g>
       <g text-anchor="middle">
         <text x="60" y="180">Jan</text>
         <text x="106" y="180">Feb</text>
         <text x="152" y="180">«Mär§Mar»</text>
         <text x="198" y="180">Apr</text>
         <text x="244" y="180">«Mai§May»</text>
         <text x="290" y="180">Jun</text>
       </g>
     </g>
   </svg>
   """,
   "Die Datenpunkte sind als `<polyline>` verbunden, die Kreise markieren die einzelnen Werte und stehen im Code "
   "danach, damit sie über der Linie liegen. Jeder Wert wird mit y = 160 − Wert · 1,4 umgerechnet, weil 0 unten auf "
   "der Achse und 100 oben bei y = 20 liegt.",
   "The data points are connected as a `<polyline>`, and the circles marking each value come after it in the code "
   "so they sit on top of the line. Each value is converted with y = 160 − value · 1.4, because 0 is at the bottom "
   "on the axis and 100 is at the top at y = 20.")

_g("diag_fortschritt",
   ["Erstelle einen Fortschrittsbalken als SVG.", "Wie zeichne ich eine Fortschrittsanzeige mit 65 Prozent in SVG?",
    "svg progress bar", "Gib mir einen runden Ladebalken mit Prozentangabe als SVG."],
   ["Create a progress bar as an SVG.", "How do I draw a progress indicator at 65 percent in SVG?",
    "svg progress bar example", "Give me a rounded loading bar with a percentage as an SVG."],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 40" width="300" height="40">
     <rect x="0" y="10" width="300" height="20" rx="10" fill="#e5e7eb"/>
     <rect x="0" y="10" width="195" height="20" rx="10" fill="#22c55e"/>
     <text x="150" y="20" text-anchor="middle" dominant-baseline="central" font-family="Arial, Helvetica, sans-serif"
           font-size="13" font-weight="bold" fill="#111827">«65 %§65%»</text>
   </svg>
   """,
   "Der graue Balken ist die volle Länge (300 = 100 %), der grüne zeigt den Fortschritt: 65 % von 300 sind 195. Beide "
   "haben `rx=\"10\"`, also die halbe Höhe, damit die Enden rund sind.",
   "The gray bar is the full length (300 = 100%), and the green one shows the progress: 65% of 300 is 195. Both have "
   "`rx=\"10\"`, half the height, so the ends are round.")

_g("diag_ring",
   ["Erstelle einen Fortschrittsring als SVG.", "Wie zeichne ich einen kreisförmigen Fortschritt mit stroke-dashoffset in SVG?",
    "svg progress ring circle", "Gib mir einen Ring, der zu 70 Prozent gefüllt ist, als SVG."],
   ["Create a progress ring as an SVG.", "How do I draw circular progress with stroke-dashoffset in SVG?",
    "svg progress ring circle", "Give me a ring that is 70 percent full as an SVG."],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">
     <circle cx="60" cy="60" r="50" fill="none" stroke="#e5e7eb" stroke-width="12"/>
     <circle cx="60" cy="60" r="50" fill="none" stroke="#3b82f6" stroke-width="12" stroke-linecap="round"
             stroke-dasharray="314.16" stroke-dashoffset="94.25" transform="rotate(-90 60 60)"/>
     <text x="60" y="60" text-anchor="middle" dominant-baseline="central" font-family="Arial, Helvetica, sans-serif"
           font-size="22" font-weight="bold" fill="#1f2937">«70 %§70%»</text>
   </svg>
   """,
   "Der Umfang des Kreises ist 2 · π · 50 ≈ 314,16. `stroke-dasharray=\"314.16\"` erzeugt einen einzigen Strich in "
   "voller Länge, `stroke-dashoffset` verschiebt ihn um die fehlenden 30 % (94,25), sodass 70 % sichtbar bleiben, und "
   "`rotate(-90 60 60)` lässt den Ring oben beginnen.",
   "The circumference of the circle is 2 · π · 50 ≈ 314.16. `stroke-dasharray=\"314.16\"` creates a single dash of "
   "full length, `stroke-dashoffset` shifts it by the missing 30% (94.25) so that 70% stays visible, and "
   "`rotate(-90 60 60)` makes the ring start at the top.")

_g("diag_flaeche",
   ["Erstelle ein Flächendiagramm mit Verlauf als SVG.", "Wie fülle ich die Fläche unter einer Kurve in SVG?",
    "svg area chart gradient", "Gib mir ein Liniendiagramm mit farbiger Fläche darunter als SVG."],
   ["Create an area chart with a gradient as an SVG.", "How do I fill the area under a curve in SVG?",
    "svg area chart gradient", "Give me a line chart with a colored area underneath as an SVG."],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 160" width="300" height="160">
     <defs>
       <linearGradient id="area-fill" x1="0" y1="0" x2="0" y2="1">
         <stop offset="0" stop-color="#8b5cf6" stop-opacity="0.6"/>
         <stop offset="1" stop-color="#8b5cf6" stop-opacity="0"/>
       </linearGradient>
     </defs>
     <path d="M20 120 L70 90 L120 100 L170 60 L220 70 L280 30 V140 H20 Z" fill="url(#area-fill)"/>
     <path d="M20 120 L70 90 L120 100 L170 60 L220 70 L280 30" fill="none" stroke="#7c3aed" stroke-width="3"
           stroke-linejoin="round"/>
     <path d="M20 140 H280" stroke="#9ca3af"/>
   </svg>
   """,
   "Die Fläche ist derselbe Linienzug wie die Kurve, nur mit `V140 H20 Z` bis zur Grundlinie heruntergezogen und "
   "geschlossen. Ihr Verlauf wird nach unten durchsichtig (`stop-opacity`), die Linie darüber ist ein eigener Pfad "
   "mit `fill=\"none\"`.",
   "The area is the same line as the curve, just extended down to the baseline with `V140 H20 Z` and closed. Its "
   "gradient becomes transparent towards the bottom (`stop-opacity`), and the line on top is a separate path with "
   "`fill=\"none\"`.")

_g("diag_sparkline",
   ["Erstelle eine Sparkline (Mini-Liniendiagramm) als SVG.", "Wie zeichne ich ein winziges Trenddiagramm ohne Achsen in SVG?",
    "svg sparkline", "Gib mir ein kleines Liniendiagramm für eine Tabellenzelle als SVG."],
   ["Create a sparkline (mini line chart) as an SVG.", "How do I draw a tiny trend chart without axes in SVG?",
    "svg sparkline example", "Give me a small line chart for a table cell as an SVG."],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 30" width="120" height="30">
     <polyline points="2,22 14,18 26,20 38,12 50,15 62,8 74,11 86,6 98,9 110,4" fill="none" stroke="#16a34a"
               stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
     <circle cx="110" cy="4" r="2.5" fill="#16a34a"/>
   </svg>
   """,
   "Eine Sparkline ist ein winziges Liniendiagramm ohne Achsen, das z. B. in einer Tabellenzelle oder neben einer Zahl "
   "steht. Die `<polyline>` verbindet die Werte, der Kreis hebt den letzten hervor.",
   "A sparkline is a tiny line chart without axes that sits, for example, in a table cell or next to a number. The "
   "`<polyline>` connects the values, and the circle highlights the latest one.")


# ============================================================================ Animationen
_kat("animation")

_g("anim_spinner",
   ["Erstelle einen Lade-Spinner als SVG.", "Wie animiere ich eine Drehung mit animateTransform in SVG?",
    "svg loading spinner animiert", "Gib mir eine drehende Ladeanimation als SVG ohne CSS."],
   ["Create a loading spinner as an SVG.", "How do I animate a rotation with animateTransform in SVG?",
    "svg loading spinner animated", "Give me a spinning loading animation as an SVG without CSS."],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 50 50" width="50" height="50">
     <circle cx="25" cy="25" r="20" fill="none" stroke="#e5e7eb" stroke-width="5"/>
     <path d="M25 5 A20 20 0 0 1 45 25" fill="none" stroke="#2563eb" stroke-width="5" stroke-linecap="round">
       <animateTransform attributeName="transform" type="rotate" from="0 25 25" to="360 25 25" dur="1s"
                         repeatCount="indefinite"/>
     </path>
   </svg>
   """,
   "`<animateTransform>` dreht den Viertelbogen mit `type=\"rotate\"` von 0 auf 360° um den Mittelpunkt (25, 25); "
   "`dur=\"1s\"` ist eine Umdrehung, `repeatCount=\"indefinite\"` lässt ihn endlos laufen. Der hellgraue Kreis "
   "darunter bildet die Spur.",
   "`<animateTransform>` rotates the quarter arc with `type=\"rotate\"` from 0 to 360° around the center (25, 25); "
   "`dur=\"1s\"` is one full turn and `repeatCount=\"indefinite\"` keeps it running forever. The light gray circle "
   "underneath forms the track.")

_g("anim_puls",
   ["Erstelle einen pulsierenden Kreis als SVG.", "Wie animiere ich Radius und Deckkraft eines Kreises in SVG?",
    "svg animate pulsieren", "Gib mir einen Kreis, der größer und kleiner wird, als animiertes SVG."],
   ["Create a pulsing circle as an SVG.", "How do I animate the radius and opacity of a circle in SVG?",
    "svg animate pulse", "Give me a circle that grows and shrinks as an animated SVG."],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
     <circle cx="50" cy="50" r="20" fill="#ef4444">
       <animate attributeName="r" values="20;30;20" dur="1.5s" repeatCount="indefinite"/>
       <animate attributeName="opacity" values="1;0.5;1" dur="1.5s" repeatCount="indefinite"/>
     </circle>
   </svg>
   """,
   "Zwei `<animate>`-Elemente verändern gleichzeitig den Radius und die Deckkraft. `values=\"20;30;20\"` läuft vom "
   "Startwert zum größten Wert und zurück, deshalb wiederholt sich die Schleife ohne Sprung.",
   "Two `<animate>` elements change the radius and the opacity at the same time. `values=\"20;30;20\"` goes from the "
   "start value to the largest value and back, so the loop repeats without a jump.")

_g("anim_zeichnen",
   ["Wie lasse ich eine Linie in SVG wie von Hand zeichnen?", "Erstelle eine Strich-Zeichnen-Animation mit stroke-dashoffset in SVG.",
    "svg line drawing animation", "Wie animiere ich, dass ein Pfad sich in SVG nach und nach aufbaut?"],
   ["How do I make a line in SVG look like it's being drawn by hand?", "Create a line-drawing animation with stroke-dashoffset in SVG.",
    "svg line drawing animation", "How do I animate a path so it builds up gradually in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100" width="200" height="100">
     <path d="M10 80 C40 10, 70 10, 100 50 S160 90, 190 20" fill="none" stroke="#0ea5e9" stroke-width="4"
           stroke-linecap="round" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100">
       <animate attributeName="stroke-dashoffset" from="100" to="0" dur="2s" fill="freeze"/>
     </path>
   </svg>
   """,
   "`pathLength=\"100\"` legt die Länge des Pfads rechnerisch auf 100 fest, sodass ein Strich der Länge 100 mit einem "
   "Versatz von 100 genau unsichtbar ist. Die Animation zieht `stroke-dashoffset` in 2 Sekunden auf 0, und "
   "`fill=\"freeze\"` hält am Ende den fertig gezeichneten Zustand fest.",
   "`pathLength=\"100\"` sets the path's length to 100 for calculations, so a dash of length 100 with an offset of "
   "100 is exactly invisible. The animation brings `stroke-dashoffset` down to 0 in 2 seconds, and "
   "`fill=\"freeze\"` keeps the finished drawing at the end.")

_g("anim_css_drehen",
   ["Wie animiere ich ein SVG mit CSS im style-Element?", "Erstelle ein drehendes Quadrat mit CSS-Keyframes in SVG.",
    "svg css animation keyframes", "Wie drehe ich eine Form in SVG per CSS um ihre eigene Mitte?"],
   ["How do I animate an SVG with CSS in a style element?", "Create a rotating square with CSS keyframes in SVG.",
    "svg css animation keyframes", "How do I rotate a shape around its own center with CSS in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
     <style>
       .spinner {
         transform-box: fill-box;
         transform-origin: center;
         animation: spin 1.2s linear infinite;
       }
       @keyframes spin {
         to { transform: rotate(360deg); }
       }
     </style>
     <rect class="spinner" x="30" y="30" width="40" height="40" rx="6" fill="#8b5cf6"/>
   </svg>
   """,
   "Das `<style>`-Element im SVG enthält normales CSS mit `@keyframes`. `transform-box: fill-box` zusammen mit "
   "`transform-origin: center` dreht das Quadrat um seine eigene Mitte statt um die linke obere Ecke der viewBox.",
   "The `<style>` element inside the SVG holds normal CSS with `@keyframes`. `transform-box: fill-box` together with "
   "`transform-origin: center` rotates the square around its own center instead of the top left corner of the "
   "viewBox.")

_g("anim_haken",
   ["Erstelle einen animierten Haken, der sich selbst zeichnet, mit CSS in SVG.", "Wie animiere ich ein Erfolgs-Häkchen in SVG?",
    "svg checkmark animation css", "Gib mir einen grünen Haken im Kreis, der beim Laden gezeichnet wird, als SVG."],
   ["Create an animated check mark that draws itself with CSS in SVG.", "How do I animate a success check mark in SVG?",
    "svg checkmark animation css", "Give me a green check mark in a circle that gets drawn on load as an SVG."],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
     <style>
       .check {
         stroke-dasharray: 100;
         stroke-dashoffset: 100;
         animation: draw 1s ease-out forwards;
       }
       @keyframes draw {
         to { stroke-dashoffset: 0; }
       }
     </style>
     <circle cx="50" cy="50" r="44" fill="#dcfce7"/>
     <path class="check" d="M28 52 L44 68 L74 36" pathLength="100" fill="none" stroke="#16a34a" stroke-width="8"
           stroke-linecap="round" stroke-linejoin="round"/>
   </svg>
   """,
   "`stroke-dashoffset: 100` versteckt den Strich zunächst vollständig, die Animation zieht den Versatz in einer "
   "Sekunde auf 0 und zeichnet so den Haken. `forwards` behält den Endzustand bei, und dank `pathLength=\"100\"` "
   "musst du die echte Pfadlänge nicht ausrechnen.",
   "`stroke-dashoffset: 100` hides the stroke completely at first, and the animation brings the offset down to 0 in "
   "one second, drawing the check mark. `forwards` keeps the final state, and thanks to `pathLength=\"100\"` you "
   "don't need to calculate the real path length.")

_g("anim_punkte",
   ["Erstelle eine Ladeanzeige mit drei Punkten als SVG.", "Wie animiere ich drei Punkte nacheinander in SVG?",
    "svg loading dots animation", "Gib mir eine Tipp-Anzeige mit drei blinkenden Punkten als SVG."],
   ["Create a loading indicator with three dots as an SVG.", "How do I animate three dots one after another in SVG?",
    "svg loading dots animation", "Give me a typing indicator with three blinking dots as an SVG."],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 40" width="120" height="40">
     <g fill="#6366f1">
       <circle cx="20" cy="20" r="10" opacity="0.2">
         <animate attributeName="opacity" values="0.2;1;0.2" dur="1.2s" begin="0s" repeatCount="indefinite"/>
       </circle>
       <circle cx="60" cy="20" r="10" opacity="0.2">
         <animate attributeName="opacity" values="0.2;1;0.2" dur="1.2s" begin="0.2s" repeatCount="indefinite"/>
       </circle>
       <circle cx="100" cy="20" r="10" opacity="0.2">
         <animate attributeName="opacity" values="0.2;1;0.2" dur="1.2s" begin="0.4s" repeatCount="indefinite"/>
       </circle>
     </g>
   </svg>
   """,
   "Alle drei Punkte haben dieselbe Animation der Deckkraft, starten aber mit `begin` jeweils 0,2 Sekunden später. "
   "Dadurch scheint ein Lichtpunkt von links nach rechts zu wandern; `opacity=\"0.2\"` an den Kreisen sorgt dafür, "
   "dass die verzögerten Punkte vor ihrem Start nicht kurz voll aufleuchten.",
   "All three dots share the same opacity animation but start 0.2 seconds later each thanks to `begin`. That makes "
   "a highlight appear to travel from left to right; `opacity=\"0.2\"` on the circles keeps the delayed dots from "
   "flashing at full opacity before they start.")

_g("anim_farbe",
   ["Wie lasse ich eine Form in SVG die Farbe wechseln?", "Erstelle ein Quadrat mit animiertem Farbwechsel als SVG.",
    "svg animate fill farbe", "Wie animiere ich fill zwischen mehreren Farben in SVG?"],
   ["How do I make a shape change color in SVG?", "Create a square with an animated color change as an SVG.",
    "svg animate fill color", "How do I animate fill between several colors in SVG?"],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
     <rect x="10" y="10" width="80" height="80" rx="16" fill="#3b82f6">
       <animate attributeName="fill" values="#3b82f6;#ec4899;#f59e0b;#3b82f6" dur="4s" repeatCount="indefinite"/>
     </rect>
   </svg>
   """,
   "`<animate>` kann auch Farben überblenden: Die Werte in `values` werden nacheinander angesteuert, und weil der "
   "letzte Wert dem ersten entspricht, schließt sich der Kreislauf nahtlos.",
   "`<animate>` can also blend colors: the values in `values` are reached one after another, and because the last "
   "value equals the first, the cycle loops seamlessly.")

_g("anim_bewegung",
   ["Wie bewege ich eine Form in SVG entlang eines Pfads?", "Wie funktioniert animateMotion in SVG?",
    "svg animateMotion mpath", "Erstelle einen Kreis, der immer wieder eine Kurve entlangfährt, als SVG."],
   ["How do I move a shape along a path in SVG?", "How does animateMotion work in SVG?", "svg animateMotion mpath",
    "Create a circle that travels along a curve as an SVG."],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100" width="200" height="100">
     <path id="track" d="M20 70 Q100 -10 180 70" fill="none" stroke="#cbd5e1" stroke-width="2" stroke-dasharray="4 4"/>
     <circle r="8" fill="#f97316">
       <animateMotion dur="3s" repeatCount="indefinite">
         <mpath href="#track"/>
       </animateMotion>
     </circle>
   </svg>
   """,
   "`<animateMotion>` bewegt den Kreis entlang des Pfads, auf den `<mpath href=\"#track\">` verweist; derselbe Pfad "
   "ist gestrichelt sichtbar. Der Kreis hat deshalb kein `cx` und `cy`, seine Position kommt allein aus der "
   "Bewegung.",
   "`<animateMotion>` moves the circle along the path referenced by `<mpath href=\"#track\">`, and the same path is "
   "visible as a dashed line. That's why the circle has no `cx` and `cy`: its position comes entirely from the "
   "motion.")

_g("anim_herzschlag",
   ["Erstelle ein schlagendes Herz mit CSS-Animation als SVG.", "Wie lasse ich ein Herz in SVG pulsieren?",
    "svg herz animation css scale", "Gib mir ein Herz, das wie ein Herzschlag größer wird, als SVG."],
   ["Create a beating heart with CSS animation as an SVG.", "How do I make a heart pulse in SVG?",
    "svg heart animation css scale", "Give me a heart that grows like a heartbeat as an SVG."],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
     <style>
       .heart {
         transform-box: fill-box;
         transform-origin: center;
         animation: beat 1s ease-in-out infinite;
       }
       @keyframes beat {
         0%, 100% { transform: scale(1); }
         50% { transform: scale(1.15); }
       }
     </style>
     <path class="heart" d="M50 88 C50 88 10 63 10 37 C10 22 21 12 34 12 C42 12 47 17 50 23
                            C53 17 58 12 66 12 C79 12 90 22 90 37 C90 63 50 88 50 88 Z" fill="#e11d48"/>
   </svg>
   """,
   "Die Keyframes vergrößern das Herz in der Mitte jeder Sekunde auf 115 % und wieder zurück. `transform-box: "
   "fill-box` und `transform-origin: center` sorgen dafür, dass es aus seiner eigenen Mitte heraus wächst.",
   "The keyframes scale the heart up to 115% in the middle of every second and back again. `transform-box: "
   "fill-box` and `transform-origin: center` make it grow from its own center.")


# ============================================================================ Einbettung in HTML, CSS und JavaScript
_kat("einbettung")

_e("einb_hover",
   ["Wie ändere ich die Farbe eines Inline-SVG-Icons beim Hover?", "Wie reagiert ein SVG-Icon in HTML auf :hover?",
    "inline svg hover farbe ändern", "Erstelle einen Like-Button mit SVG-Herz, das beim Überfahren rot wird."],
   ["How do I change the color of an inline SVG icon on hover?", "How does an SVG icon in HTML react to :hover?",
    "inline svg change color on hover", "Create a like button with an SVG heart that turns red on hover."],
   HT("""
      <!DOCTYPE html>
      <html lang="«de§en»">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title>«Icon mit Hover§Icon with hover»</title>
        <style>
          .like {
            padding: 0;
            border: 0;
            background: none;
            color: #6b7280;
            cursor: pointer;
            transition: color 0.2s, transform 0.2s;
          }
          .like:hover {
            color: #e11d48;
            transform: scale(1.1);
          }
        </style>
      </head>
      <body>
        <button class="like" type="button" aria-label="«Gefällt mir§Like»">
          <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="currentColor" stroke-width="2"
               stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M12 20C12 20 3 14.5 3 8.8C3 6 5.2 4 7.7 4C9.6 4 11.2 5.1 12 6.7
                     C12.8 5.1 14.4 4 16.3 4C18.8 4 21 6 21 8.8C21 14.5 12 20 12 20Z"/>
          </svg>
        </button>
      </body>
      </html>
      """),
   "Das Herz zeichnet mit `stroke=\"currentColor\"` und übernimmt so die Textfarbe des Buttons; `:hover` ändert diese "
   "Farbe und vergrößert den Button leicht. Weil das SVG direkt im HTML steht, wirkt das CSS der Seite auch auf seine "
   "Formen; `xmlns` ist dort nicht nötig.",
   "The heart draws with `stroke=\"currentColor\"` and therefore takes on the button's text color; `:hover` changes "
   "that color and scales the button up slightly. Because the SVG sits directly in the HTML, the page's CSS also "
   "reaches its shapes; `xmlns` isn't needed there.")

_e("einb_button",
   ["Wie setze ich ein SVG-Icon neben den Text in einem Button?", "Erstelle einen Download-Button mit SVG-Icon, das sich der Schriftgröße anpasst.",
    "button mit svg icon und text", "Wie bekommt ein SVG-Icon im Button automatisch die Textfarbe?"],
   ["How do I put an SVG icon next to the text in a button?", "Create a download button with an SVG icon that adapts to the font size.",
    "button with svg icon and text", "How does an SVG icon in a button get the text color automatically?"],
   HT("""
      <!DOCTYPE html>
      <html lang="«de§en»">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title>«Button mit Icon§Button with icon»</title>
        <style>
          .btn {
            display: inline-flex;
            align-items: center;
            gap: 0.5em;
            padding: 0.6em 1.2em;
            font: 16px/1.2 system-ui, sans-serif;
            color: #ffffff;
            background: #2563eb;
            border: 0;
            border-radius: 8px;
            cursor: pointer;
          }
          .btn svg {
            width: 1.25em;
            height: 1.25em;
          }
        </style>
      </head>
      <body>
        <button class="btn" type="button">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"
               stroke-linejoin="round" aria-hidden="true">
            <path d="M12 3v12M7 10l5 5 5-5"/>
            <path d="M4 17v3h16v-3"/>
          </svg>
          «Herunterladen§Download»
        </button>
      </body>
      </html>
      """),
   "Weil das Icon `currentColor` nutzt, ist es automatisch so weiß wie der Button-Text. Die Größe in `em` lässt es mit "
   "der Schrift mitwachsen, und `aria-hidden=\"true\"` blendet das rein dekorative Icon für Screenreader aus, da der "
   "Text den Button schon beschreibt.",
   "Because the icon uses `currentColor`, it is automatically as white as the button text. Sizing it in `em` makes it "
   "grow with the font, and `aria-hidden=\"true\"` hides the purely decorative icon from screen readers, since the "
   "text already describes the button.")

_e("einb_img",
   ["Wie binde ich eine SVG-Datei mit dem img-Tag ein?", "Wie zeige ich mein Logo als SVG-Datei auf einer Webseite an?",
    "svg als img einbinden", "Was muss ich beachten, wenn ich SVG per <img> einbinde?"],
   ["How do I embed an SVG file with the img tag?", "How do I show my logo as an SVG file on a web page?",
    "embed svg as img", "What do I need to keep in mind when embedding SVG with <img>?"],
   HT('<img src="logo.svg" alt="«Firmenlogo§Company logo»" width="160" height="160">'),
   "Die SVG-Datei wird wie ein Foto eingebunden und vom Browser zwischengespeichert. CSS der Seite und `currentColor` "
   "wirken dann aber nicht ins Innere der Grafik, und die Datei muss `xmlns=\"http://www.w3.org/2000/svg\"` "
   "enthalten, sonst zeigt `<img>` nichts an.",
   "The SVG file is embedded like a photo and cached by the browser. The page's CSS and `currentColor` don't reach "
   "inside the graphic, though, and the file must contain `xmlns=\"http://www.w3.org/2000/svg\"`, otherwise `<img>` "
   "shows nothing.")

_e("einb_hintergrund",
   ["Wie verwende ich eine SVG-Datei als CSS-Hintergrundbild?", "Wie setze ich ein SVG als background-image ein?",
    "svg als css hintergrund", "Wie strecke ich eine Wellen-SVG im Hintergrund auf die volle Breite?"],
   ["How do I use an SVG file as a CSS background image?", "How do I set an SVG as background-image?",
    "svg as css background", "How do I stretch a wave SVG in the background to the full width?"],
   CS("""
      .hero {
        min-height: 300px;
        background-color: #0f172a;
        background-image: url("wave.svg");
        background-repeat: no-repeat;
        background-position: bottom center;
        background-size: 100% auto;
      }
      """),
   "`background-image` lädt die SVG-Datei wie ein normales Hintergrundbild; `background-size: 100% auto` streckt sie "
   "auf die volle Breite und behält das Seitenverhältnis bei. Damit der Inhalt dabei mitskaliert, braucht die Datei "
   "eine `viewBox`.",
   "`background-image` loads the SVG file like any background image; `background-size: 100% auto` stretches it to "
   "the full width and keeps the aspect ratio. For the content to scale along, the file needs a `viewBox`.")

_e("einb_datauri",
   ["Wie binde ich ein SVG direkt als Data-URI in CSS ein?", "Wie ersetze ich den Pfeil eines select-Felds durch ein SVG in CSS?",
    "svg data uri css url", "Wie kodiere ich ein SVG für background-image ohne extra Datei?"],
   ["How do I embed an SVG directly as a data URI in CSS?", "How do I replace the arrow of a select box with an SVG in CSS?",
    "svg data uri css url", "How do I encode an SVG for background-image without an extra file?"],
   CS("""
      select {
        appearance: none;
        padding: 0.5em 2.5em 0.5em 0.75em;
        background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23374151' stroke-width='2'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E");
        background-repeat: no-repeat;
        background-position: right 0.75em center;
        background-size: 1em;
      }
      """),
   "Das SVG steckt direkt als Data-URI im CSS, eine eigene Datei ist nicht nötig. Doppelte Anführungszeichen im SVG "
   "werden zu einfachen, `<` und `>` zu `%3C` und `%3E` und das `#` der Farbe zu `%23`, weil `#` in einer URL sonst "
   "den Fragmentteil einleiten würde.",
   "The SVG sits directly in the CSS as a data URI, so no separate file is needed. Double quotes inside the SVG "
   "become single quotes, `<` and `>` become `%3C` and `%3E`, and the `#` of the color becomes `%23`, because `#` "
   "would otherwise start the fragment part of the URL.")

_e("einb_responsive",
   ["Wie mache ich ein SVG responsive?", "Wie passt sich ein SVG automatisch an die Breite des Containers an?",
    "svg responsive viewbox ohne width height", "Wie skaliert ein Inline-SVG mit der Bildschirmgröße?"],
   ["How do I make an SVG responsive?", "How does an SVG adapt to the width of its container automatically?",
    "svg responsive viewbox without width height", "How does an inline SVG scale with the screen size?"],
   HT("""
      <!DOCTYPE html>
      <html lang="«de§en»">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title>«Responsives SVG§Responsive SVG»</title>
        <style>
          .chart {
            max-width: 600px;
          }
          .chart svg {
            display: block;
            width: 100%;
            height: auto;
          }
        </style>
      </head>
      <body>
        <div class="chart">
          <svg viewBox="0 0 300 150" role="img" aria-label="«Blauer Kreis auf hellblauem Grund§Blue circle on a light blue background»">
            <rect width="300" height="150" rx="12" fill="#e0f2fe"/>
            <circle cx="150" cy="75" r="50" fill="#0284c7"/>
          </svg>
        </div>
      </body>
      </html>
      """),
   "Ohne `width` und `height` am `<svg>` richtet sich die Größe nach dem Container, und die `viewBox` legt das "
   "Seitenverhältnis von 2 : 1 fest. `width: 100%` mit `height: auto` lässt die Grafik bis höchstens 600 Pixel "
   "mitwachsen; `display: block` entfernt die kleine Lücke unter Inline-Elementen.",
   "Without `width` and `height` on the `<svg>`, its size follows the container, and the `viewBox` sets the aspect "
   "ratio of 2:1. `width: 100%` with `height: auto` lets the graphic grow up to 600 pixels; `display: block` removes "
   "the small gap below inline elements.")

_e("einb_sprite",
   ["Wie baue ich einen SVG-Icon-Sprite für meine Webseite?", "Wie verwende ich symbol und use für mehrere Icons in HTML?",
    "svg sprite html use href", "Wie definiere ich Icons einmal und nutze sie mehrfach auf einer Seite?"],
   ["How do I build an SVG icon sprite for my website?", "How do I use symbol and use for several icons in HTML?",
    "svg sprite html use href", "How do I define icons once and use them several times on a page?"],
   HT("""
      <!DOCTYPE html>
      <html lang="«de§en»">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title>«Icon-Sprite§Icon sprite»</title>
        <style>
          .icon {
            width: 24px;
            height: 24px;
            fill: none;
            stroke: currentColor;
            stroke-width: 2;
            stroke-linecap: round;
            stroke-linejoin: round;
          }
        </style>
      </head>
      <body>
        <svg style="display: none;">
          <symbol id="icon-check" viewBox="0 0 24 24">
            <path d="M4 12.5l5 5L20 6.5"/>
          </symbol>
          <symbol id="icon-close" viewBox="0 0 24 24">
            <path d="M6 6l12 12M18 6 6 18"/>
          </symbol>
        </svg>

        <p>
          <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><use href="#icon-check"/></svg>
          «Gespeichert§Saved»
        </p>
        <p>
          <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><use href="#icon-close"/></svg>
          «Abgebrochen§Cancelled»
        </p>
      </body>
      </html>
      """),
   "Das versteckte SVG am Anfang enthält alle Icons als `<symbol>`, jedes Icon auf der Seite holt sich mit "
   "`<use href=\"#icon-check\">` nur noch seine Form. Strichfarbe und -breite kommen per CSS über `currentColor`, "
   "sodass jedes Icon die Textfarbe seiner Umgebung übernimmt.",
   "The hidden SVG at the top contains all icons as `<symbol>` elements, and each icon on the page just pulls in its "
   "shape with `<use href=\"#icon-check\">`. Stroke color and width come from CSS via `currentColor`, so every icon "
   "takes on the text color around it.")

_e("einb_javascript",
   ["Wie erzeuge ich ein SVG mit JavaScript?", "Wie füge ich per JavaScript einen SVG-Kreis in die Seite ein?",
    "svg createElementNS javascript", "Warum funktioniert document.createElement(\"circle\") für SVG nicht?"],
   ["How do I create an SVG with JavaScript?", "How do I add an SVG circle to the page with JavaScript?",
    "svg createElementNS javascript", "Why doesn't document.createElement(\"circle\") work for SVG?"],
   JS("""
      const SVG_NS = "http://www.w3.org/2000/svg";

      const svg = document.createElementNS(SVG_NS, "svg");
      svg.setAttribute("viewBox", "0 0 100 100");
      svg.setAttribute("width", "100");
      svg.setAttribute("height", "100");

      const circle = document.createElementNS(SVG_NS, "circle");
      circle.setAttribute("cx", "50");
      circle.setAttribute("cy", "50");
      circle.setAttribute("r", "40");
      circle.setAttribute("fill", "#3b82f6");

      svg.append(circle);
      document.body.append(svg);
      """),
   "SVG-Elemente musst du mit `document.createElementNS` und dem SVG-Namensraum erzeugen; `createElement(\"circle\")` "
   "liefert nur ein unbekanntes HTML-Element, das nichts anzeigt. Die Attribute setzt du mit `setAttribute`, danach "
   "hängst du das SVG in die Seite ein.",
   "SVG elements must be created with `document.createElementNS` and the SVG namespace; `createElement(\"circle\")` "
   "only produces an unknown HTML element that shows nothing. Set the attributes with `setAttribute`, then append "
   "the SVG to the page.")

_e("einb_css_klassen",
   ["Wie style ich Formen in einem Inline-SVG mit CSS-Klassen?", "Kann ich die Farbe von SVG-Formen per CSS ändern?",
    "svg fill per css klasse", "Wie hebe ich einen Balken in einem SVG-Diagramm per CSS hervor?"],
   ["How do I style shapes in an inline SVG with CSS classes?", "Can I change the color of SVG shapes with CSS?",
    "svg fill via css class", "How do I highlight a bar in an SVG chart with CSS?"],
   HT("""
      <!DOCTYPE html>
      <html lang="«de§en»">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title>«SVG mit CSS§SVG with CSS»</title>
        <style>
          .bar {
            fill: #94a3b8;
          }
          .bar.is-active {
            fill: #2563eb;
          }
          .bar:hover {
            fill: #1d4ed8;
          }
        </style>
      </head>
      <body>
        <svg viewBox="0 0 200 100" width="400" height="200">
          <rect class="bar" x="20" y="40" width="40" height="60"/>
          <rect class="bar is-active" x="80" y="20" width="40" height="80"/>
          <rect class="bar" x="140" y="50" width="40" height="50"/>
        </svg>
      </body>
      </html>
      """),
   "Formen in einem Inline-SVG lassen sich wie HTML-Elemente über Klassen ansprechen; statt `color` und "
   "`background` nutzt du die SVG-Eigenschaften `fill` und `stroke`. CSS-Regeln haben Vorrang vor Attributen wie "
   "`fill=\"…\"`, deshalb kannst du auch vorhandene Farben überschreiben.",
   "Shapes in an inline SVG can be targeted with classes just like HTML elements; instead of `color` and "
   "`background` you use the SVG properties `fill` and `stroke`. CSS rules take precedence over attributes like "
   "`fill=\"…\"`, so you can also override existing colors.")


# ============================================================================ Barrierefreiheit
_kat("barrierefreiheit")

_g("a11y_titel",
   ["Wie mache ich ein SVG barrierefrei?", "Wie gebe ich einem SVG einen Namen für Screenreader?",
    "svg role img title aria-labelledby", "Erstelle ein barrierefreies Warn-Symbol mit title als SVG."],
   ["How do I make an SVG accessible?", "How do I give an SVG a name for screen readers?",
    "svg role img title aria-labelledby", "Create an accessible warning symbol with a title as an SVG."],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="48" height="48" role="img"
        aria-labelledby="warning-title">
     <title id="warning-title">«Achtung: Speicher fast voll§Warning: storage almost full»</title>
     <path d="M12 3 2 20h20z" fill="#facc15" stroke="#a16207" stroke-width="1.5" stroke-linejoin="round"/>
     <path d="M12 9.5v5M12 17.2v.01" stroke="#422006" stroke-width="2" stroke-linecap="round"/>
   </svg>
   """,
   "`role=\"img\"` sorgt dafür, dass Screenreader das SVG als ein einziges Bild behandeln, statt die einzelnen Formen "
   "vorzulesen. `<title>` sollte das erste Kind sein und liefert den Namen; `aria-labelledby` verweist zusätzlich "
   "darauf, weil das von Screenreadern am zuverlässigsten erkannt wird.",
   "`role=\"img\"` makes screen readers treat the SVG as a single image instead of reading out the individual shapes. "
   "`<title>` should be the first child and provides the name; `aria-labelledby` points to it as well, because "
   "screen readers pick that up most reliably.")

_g("a11y_beschreibung",
   ["Wie beschreibe ich ein SVG-Diagramm für Screenreader?", "Wofür sind title und desc in SVG?",
    "svg desc aria-describedby diagramm", "Erstelle ein barrierefreies Balkendiagramm mit Beschreibung als SVG."],
   ["How do I describe an SVG chart for screen readers?", "What are title and desc for in SVG?",
    "svg desc aria-describedby chart", "Create an accessible bar chart with a description as an SVG."],
   """
   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 120" width="200" height="120" role="img"
        aria-labelledby="chart-title" aria-describedby="chart-desc">
     <title id="chart-title">«Besucher pro Tag§Visitors per day»</title>
     <desc id="chart-desc">«Montag 40, Dienstag 70, Mittwoch 55 Besucher.§Monday 40, Tuesday 70, Wednesday 55 visitors.»</desc>
     <g fill="#0ea5e9">
       <rect x="20" y="70" width="40" height="40"/>
       <rect x="80" y="40" width="40" height="70"/>
       <rect x="140" y="55" width="40" height="55"/>
     </g>
     <path d="M10 110 H190" stroke="#334155" stroke-width="2"/>
   </svg>
   """,
   "`<title>` liefert den kurzen Namen, `<desc>` die ausführliche Beschreibung mit den eigentlichen Werten. Über "
   "`aria-labelledby` und `aria-describedby` verknüpfst du beide, damit Screenreader-Nutzer die Daten auch ohne das "
   "Bild erfahren.",
   "`<title>` provides the short name and `<desc>` the detailed description with the actual values. Linking both "
   "via `aria-labelledby` and `aria-describedby` lets screen reader users get the data without seeing the image.")

_e("a11y_dekorativ",
   ["Wie verstecke ich ein dekoratives SVG-Icon vor Screenreadern?", "Wann setze ich aria-hidden auf ein SVG?",
    "svg aria-hidden dekorativ", "Ein Icon steht neben Text, der schon alles sagt. Wie binde ich es barrierefrei ein?"],
   ["How do I hide a decorative SVG icon from screen readers?", "When do I set aria-hidden on an SVG?",
    "svg aria-hidden decorative", "An icon sits next to text that already says everything. How do I add it accessibly?"],
   HT("""
      <p>
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"
             stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9"/>
          <path d="M12 7v5l3 2"/>
        </svg>
        «Lesezeit: 5 Minuten§Reading time: 5 minutes»
      </p>
      """),
   "Das Uhr-Icon ist reine Dekoration, weil der Text daneben schon alles sagt. `aria-hidden=\"true\"` blendet es für "
   "Screenreader aus, sodass sie nur den Text vorlesen.",
   "The clock icon is pure decoration because the text next to it already says everything. `aria-hidden=\"true\"` "
   "hides it from screen readers so they only read the text.")

_e("a11y_iconbutton",
   ["Wie mache ich einen Button, der nur ein SVG-Icon enthält, barrierefrei?", "Welchen Namen bekommt ein Icon-Button für Screenreader?",
    "icon button svg aria-label", "Mein Menü-Button zeigt nur ein Hamburger-SVG. Was muss ich ergänzen?"],
   ["How do I make a button that only contains an SVG icon accessible?", "What name does an icon button get for screen readers?",
    "icon button svg aria-label", "My menu button only shows a hamburger SVG. What do I need to add?"],
   HT("""
      <button type="button" class="menu-button" aria-label="«Menü öffnen§Open menu»">
        <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2"
             stroke-linecap="round" aria-hidden="true">
          <path d="M4 6h16M4 12h16M4 18h16"/>
        </svg>
      </button>
      """),
   "Ein Button ohne sichtbaren Text braucht einen zugänglichen Namen, den hier `aria-label` liefert. Das SVG selbst ist "
   "mit `aria-hidden=\"true\"` ausgeblendet, damit nichts doppelt vorgelesen wird.",
   "A button without visible text needs an accessible name, which `aria-label` provides here. The SVG itself is "
   "hidden with `aria-hidden=\"true\"` so nothing is read out twice.")


# ============================================================================ Erklärfragen
_kat("erklaerung")

_x("erkl_viewbox",
   ["Was ist die viewBox in SVG?", "Was macht das viewBox-Attribut?", "viewbox einfach erklärt",
    "Wofür stehen die vier Zahlen in viewBox=\"0 0 100 100\"?"],
   ["What is the viewBox in SVG?", "What does the viewBox attribute do?", "viewbox explained simply",
    "What do the four numbers in viewBox=\"0 0 100 100\" mean?"],
   "Die `viewBox` legt das innere Koordinatensystem der Grafik fest: `min-x`, `min-y`, Breite und Höhe. Alles darin "
   "wird auf die tatsächliche Größe des `<svg>` skaliert, egal wie groß es angezeigt wird.",
   "The `viewBox` defines the graphic's internal coordinate system: `min-x`, `min-y`, width and height. Everything "
   "inside is scaled to the actual size of the `<svg>`, no matter how large it is displayed.",
   S("""
     <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="300" height="300">
       <circle cx="50" cy="50" r="40" fill="#22c55e"/>
     </svg>
     """),
   "Hier ist die Zeichenfläche 100 × 100 Einheiten groß, wird aber mit 300 × 300 Pixeln dargestellt; der Kreis mit "
   "`r=\"40\"` ist deshalb 240 Pixel breit.",
   "Here the drawing area is 100 × 100 units but is displayed at 300 × 300 pixels, so the circle with `r=\"40\"` is "
   "240 pixels wide.")

_x("erkl_fill_stroke",
   ["Was ist der Unterschied zwischen fill und stroke in SVG?", "fill vs stroke svg", "Wann nehme ich fill und wann stroke?",
    "Was bedeuten fill, stroke und stroke-width?"],
   ["What is the difference between fill and stroke in SVG?", "fill vs stroke svg", "When do I use fill and when stroke?",
    "What do fill, stroke and stroke-width mean?"],
   "`fill` ist die Farbe der Fläche, `stroke` die Farbe der Umrisslinie, deren Breite `stroke-width` festlegt. Fehlt "
   "`fill`, ist die Fläche schwarz; fehlt `stroke`, gibt es keinen Rand.",
   "`fill` is the color of the area and `stroke` the color of the outline, whose width is set by `stroke-width`. "
   "Without `fill` the area is black; without `stroke` there is no outline.",
   S("""
     <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 100" width="220" height="100">
       <rect x="10" y="20" width="60" height="60" fill="#3b82f6"/>
       <rect x="80" y="20" width="60" height="60" fill="none" stroke="#3b82f6" stroke-width="6"/>
       <rect x="150" y="20" width="60" height="60" fill="#bfdbfe" stroke="#1d4ed8" stroke-width="6"/>
     </svg>
     """),
   "Links nur Füllung, in der Mitte nur Rand, rechts beides. Der Rand liegt je zur Hälfte innerhalb und außerhalb der "
   "Formkante.",
   "On the left only fill, in the middle only stroke, on the right both. The stroke lies half inside and half "
   "outside the edge of the shape.")

_x("erkl_skalieren",
   ["Wie skaliere ich ein SVG?", "Wie ändere ich die Größe eines SVG, ohne dass es unscharf wird?",
    "svg größer machen", "Muss ich zum Vergrößern eines SVG alle Koordinaten ändern?"],
   ["How do I scale an SVG?", "How do I resize an SVG without it getting blurry?", "make svg bigger",
    "Do I have to change all coordinates to enlarge an SVG?"],
   "Mit vorhandener `viewBox` änderst du nur `width` und `height` (oder die Größe per CSS), der Inhalt wird "
   "verlustfrei mitskaliert. Die Koordinaten im Inneren bleiben unverändert.",
   "With a `viewBox` in place you only change `width` and `height` (or the size via CSS), and the content scales "
   "without loss. The coordinates inside stay the same.",
   S("""
     <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="96" height="96"
          fill="none" stroke="#111827" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
       <path d="M5 12h14M13 6l6 6-6 6"/>
     </svg>
     """),
   "Das Icon ist für 24 × 24 gezeichnet und erscheint hier viermal so groß. Ohne `viewBox` würde ein größeres "
   "`width` nur die Zeichenfläche vergrößern, nicht die Formen.",
   "The icon is drawn for 24 × 24 and appears four times as large here. Without a `viewBox`, a larger `width` would "
   "only enlarge the canvas, not the shapes.")

_x("erkl_svg_png",
   ["Was ist der Unterschied zwischen SVG und PNG?", "Wann nehme ich SVG und wann PNG?", "svg oder png für logo",
    "Warum sind SVGs in jeder Größe scharf?"],
   ["What is the difference between SVG and PNG?", "When do I use SVG and when PNG?", "svg or png for a logo",
    "Why are SVGs sharp at any size?"],
   "SVG ist eine Vektorgrafik: Sie beschreibt Formen mit Koordinaten als Text und bleibt in jeder Größe scharf. PNG ist "
   "eine Rastergrafik aus festen Pixeln, die beim Vergrößern unscharf wird, dafür aber Fotos und detailreiche Bilder "
   "gut speichert.",
   "SVG is a vector format: it describes shapes with coordinates as text and stays sharp at any size. PNG is a "
   "raster format made of fixed pixels that gets blurry when enlarged, but it stores photos and detailed images "
   "well.",
   S("""
     <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
       <circle cx="32" cy="32" r="30" fill="#16a34a"/>
       <path d="M19 33 L28 42 L46 23" fill="none" stroke="#ffffff" stroke-width="6" stroke-linecap="round"
             stroke-linejoin="round"/>
     </svg>
     """),
   "Dieses Logo ist nur wenige hundert Bytes groß und auf jedem Bildschirm scharf; für Fotos sind dagegen JPEG, PNG "
   "oder WebP die bessere Wahl.",
   "This logo is only a few hundred bytes and sharp on every screen; for photos, JPEG, PNG or WebP are the better "
   "choice.")

_x("erkl_koordinaten",
   ["Wie funktioniert das Koordinatensystem in SVG?", "Wo liegt der Nullpunkt in SVG?",
    "svg koordinaten y nach unten", "Warum zeigt die y-Achse in SVG nach unten?"],
   ["How does the coordinate system work in SVG?", "Where is the origin in SVG?", "svg coordinates y points down",
    "Why does the y-axis point down in SVG?"],
   "Der Ursprung (0, 0) liegt oben links, x wächst nach rechts und y nach unten, anders als im Matheunterricht. So "
   "folgt SVG der Leserichtung des Bildschirms, ein größerer y-Wert bedeutet also „weiter unten“.",
   "The origin (0, 0) is at the top left, x grows to the right and y grows downwards, unlike in math class. SVG "
   "follows the screen's reading direction, so a larger y value means \"further down\".",
   S("""
     <svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -10 210 210" width="210" height="210">
       <path d="M0 0 H190 M0 0 V190" fill="none" stroke="#64748b" stroke-width="2"/>
       <path d="M182 -5 L190 0 L182 5 M-5 182 L0 190 L5 182" fill="none" stroke="#64748b" stroke-width="2"/>
       <circle cx="40" cy="40" r="5" fill="#ef4444"/>
       <circle cx="160" cy="120" r="5" fill="#ef4444"/>
       <g font-family="Arial, Helvetica, sans-serif" font-size="12" fill="#334155">
         <text x="180" y="20">x</text>
         <text x="10" y="190">y</text>
         <text x="6" y="16">(0, 0)</text>
         <text x="50" y="44">(40, 40)</text>
         <text x="104" y="140">(160, 120)</text>
       </g>
     </svg>
     """),
   "Die `viewBox` beginnt hier bei −10, damit die Achsen bei 0 nicht am Rand abgeschnitten werden.",
   "The `viewBox` starts at −10 here so the axes at 0 aren't cut off at the edge.")

_x("erkl_reihenfolge",
   ["Gibt es in SVG einen z-index?", "Wie lege ich eine SVG-Form über eine andere?", "svg reihenfolge ebenen",
    "Warum verdeckt eine Form in meinem SVG eine andere?"],
   ["Is there a z-index in SVG?", "How do I put one SVG shape on top of another?", "svg drawing order layers",
    "Why does one shape in my SVG cover another?"],
   "SVG hat keinen `z-index`: Was später im Code steht, wird über das Frühere gemalt. Um eine Form nach vorne zu "
   "holen, verschiebst du sie im Code weiter nach unten.",
   "SVG has no `z-index`: whatever comes later in the code is painted over what came before. To bring a shape to "
   "the front, move it further down in the code.",
   S("""
     <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 150" width="200" height="150">
       <rect x="20" y="20" width="90" height="90" fill="#3b82f6"/>
       <rect x="60" y="40" width="90" height="90" fill="#f59e0b"/>
       <circle cx="130" cy="60" r="45" fill="#22c55e"/>
     </svg>
     """),
   "Der grüne Kreis steht zuletzt im Code und liegt deshalb ganz oben.",
   "The green circle comes last in the code, so it ends up on top.")

_x("erkl_linecap",
   ["Was machen stroke-linecap und stroke-linejoin in SVG?", "Wie bekomme ich runde Linienenden in SVG?",
    "svg linecap linejoin unterschied", "Was ist der Unterschied zwischen butt, round und square bei Linien?"],
   ["What do stroke-linecap and stroke-linejoin do in SVG?", "How do I get round line ends in SVG?",
    "svg linecap linejoin difference", "What is the difference between butt, round and square for lines?"],
   "`stroke-linecap` bestimmt die Linienenden: `butt` (Standard) endet genau am Endpunkt, `round` setzt einen "
   "Halbkreis an, `square` verlängert um die halbe Strichbreite. `stroke-linejoin` regelt entsprechend die Ecken "
   "mit `miter`, `round` oder `bevel`.",
   "`stroke-linecap` controls the line ends: `butt` (the default) stops exactly at the end point, `round` adds a half "
   "circle and `square` extends by half the stroke width. `stroke-linejoin` does the same for corners with `miter`, "
   "`round` or `bevel`.",
   S("""
     <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160" width="240" height="160">
       <g fill="none" stroke="#0f172a" stroke-width="14">
         <line x1="30" y1="25" x2="210" y2="25" stroke-linecap="butt"/>
         <line x1="30" y1="55" x2="210" y2="55" stroke-linecap="round"/>
         <line x1="30" y1="85" x2="210" y2="85" stroke-linecap="square"/>
         <polyline points="20,145 50,110 80,145" stroke-linejoin="miter"/>
         <polyline points="95,145 125,110 155,145" stroke-linejoin="round"/>
         <polyline points="170,145 200,110 230,145" stroke-linejoin="bevel"/>
       </g>
     </svg>
     """),
   "Oben siehst du die drei Linienenden, unten die drei Eckformen.",
   "At the top you see the three line ends, at the bottom the three corner styles.")

_x("erkl_aspect",
   ["Was macht preserveAspectRatio in SVG?", "Warum wird mein SVG nicht verzerrt, obwohl width und height nicht passen?",
    "svg preserveAspectRatio meet slice none", "Wie strecke ich ein SVG absichtlich auf eine andere Form?"],
   ["What does preserveAspectRatio do in SVG?", "Why isn't my SVG distorted even though width and height don't match?",
    "svg preserveAspectRatio meet slice none", "How do I deliberately stretch an SVG to a different shape?"],
   "Passen die Seitenverhältnisse von `viewBox` und `width`/`height` nicht zusammen, entscheidet `preserveAspectRatio`, "
   "wie skaliert wird. Der Standard `xMidYMid meet` zeigt alles vollständig und zentriert, `slice` füllt die Fläche "
   "und schneidet Überstehendes ab, `none` verzerrt.",
   "If the aspect ratios of the `viewBox` and `width`/`height` don't match, `preserveAspectRatio` decides how to "
   "scale. The default `xMidYMid meet` shows everything, centered; `slice` fills the area and crops the overflow; "
   "`none` distorts.",
   S("""
     <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="300" height="100"
          preserveAspectRatio="xMidYMid meet">
       <rect width="100" height="100" fill="#fde68a"/>
       <circle cx="50" cy="50" r="40" fill="#d97706"/>
     </svg>
     """),
   "Hier wird das Quadrat in die Mitte der 300 × 100 Pixel großen Fläche gesetzt; mit `preserveAspectRatio=\"none\"` "
   "würde der Kreis zu einer breiten Ellipse.",
   "Here the square is placed in the middle of the 300 × 100 pixel area; with `preserveAspectRatio=\"none\"` the "
   "circle would become a wide ellipse.")

_x("erkl_xmlns",
   ["Wozu brauche ich xmlns in SVG?", "Was bedeutet xmlns=\"http://www.w3.org/2000/svg\"?", "svg xmlns pflicht",
    "Muss xmlns auch bei SVG im HTML-Code stehen?"],
   ["Why do I need xmlns in SVG?", "What does xmlns=\"http://www.w3.org/2000/svg\" mean?", "svg xmlns required",
    "Does xmlns also have to be there for SVG inside HTML?"],
   "`xmlns=\"http://www.w3.org/2000/svg\"` sagt dem Browser, dass die Elemente zum SVG-Namensraum gehören. In einer "
   "eigenständigen `.svg`-Datei und bei `<img src=\"….svg\">` ist es Pflicht, sonst wird nichts gezeichnet; direkt im "
   "HTML-Code eingefügte SVGs funktionieren auch ohne.",
   "`xmlns=\"http://www.w3.org/2000/svg\"` tells the browser that the elements belong to the SVG namespace. In a "
   "standalone `.svg` file and with `<img src=\"….svg\">` it is required, otherwise nothing is drawn; SVGs pasted "
   "directly into HTML work without it.",
   S("""
     <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
       <rect x="10" y="10" width="80" height="80" rx="10" fill="#6366f1"/>
     </svg>
     """),
   "Die Adresse wird nie aufgerufen, sie dient nur als eindeutiger Name.",
   "The address is never loaded; it only serves as a unique name.")

_x("erkl_fillrule",
   ["Was ist der Unterschied zwischen fill-rule nonzero und evenodd?", "Warum hat meine SVG-Form kein Loch in der Mitte?",
    "svg fill-rule evenodd", "Wie mache ich aus zwei Kreisen in einem Pfad einen Ring?"],
   ["What is the difference between fill-rule nonzero and evenodd?", "Why doesn't my SVG shape have a hole in the middle?",
    "svg fill-rule evenodd", "How do I turn two circles in one path into a ring?"],
   "`fill-rule` entscheidet, welche Bereiche eines Pfads mit inneren Teilpfaden als innen gelten. Bei `nonzero` "
   "(Standard) bleibt ein in derselben Richtung gezeichneter Innenkreis gefüllt, bei `evenodd` wird jede zweite Ebene "
   "zum Loch.",
   "`fill-rule` decides which areas of a path with inner subpaths count as inside. With `nonzero` (the default) an "
   "inner circle drawn in the same direction stays filled; with `evenodd` every second level becomes a hole.",
   S("""
     <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 110" width="220" height="110">
       <path d="M55 10 A45 45 0 1 1 55 100 A45 45 0 1 1 55 10 Z M55 30 A25 25 0 1 1 55 80 A25 25 0 1 1 55 30 Z"
             fill="#7c3aed" fill-rule="nonzero"/>
       <path d="M165 10 A45 45 0 1 1 165 100 A45 45 0 1 1 165 10 Z M165 30 A25 25 0 1 1 165 80 A25 25 0 1 1 165 30 Z"
             fill="#7c3aed" fill-rule="evenodd"/>
     </svg>
     """),
   "Beide Pfade sind gleich aufgebaut: Links ist der Ring voll, rechts hat er ein Loch.",
   "Both paths are built the same way: on the left the ring is solid, on the right it has a hole.")

_x("erkl_einbinden",
   ["Welche Möglichkeiten gibt es, SVG in eine Webseite einzubinden?", "img, inline oder CSS: Wie binde ich SVG am besten ein?",
    "svg einbinden html möglichkeiten", "Was ist der Unterschied zwischen SVG als img und Inline-SVG?"],
   ["What are the ways to put SVG on a web page?", "img, inline or CSS: what's the best way to embed SVG?",
    "embed svg in html options", "What is the difference between SVG as img and inline SVG?"],
   "Es gibt drei übliche Wege: als Datei mit `<img>`, direkt als `<svg>` im HTML oder als CSS-Hintergrund. Nur das "
   "Inline-SVG lässt sich von außen mit CSS und JavaScript ansprechen, dafür werden Dateien vom Browser "
   "zwischengespeichert.",
   "There are three common ways: as a file with `<img>`, directly as `<svg>` in the HTML, or as a CSS background. "
   "Only inline SVG can be styled and scripted from outside with CSS and JavaScript, but files get cached by the "
   "browser.",
   HT("""
      <!-- «1. Als Datei, wie ein Foto§1. As a file, like a photo» -->
      <img src="logo.svg" alt="Logo" width="120" height="120">

      <!-- «2. Direkt im HTML, mit CSS und JavaScript ansprechbar§2. Directly in the HTML, reachable by CSS and JavaScript» -->
      <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2"
           aria-hidden="true">
        <path d="M5 12h14M13 6l6 6-6 6"/>
      </svg>

      <!-- «3. Als CSS-Hintergrund§3. As a CSS background» -->
      <div style="height: 120px; background: url('«muster§pattern».svg') repeat;"></div>
      """),
   "Für Logos und Illustrationen reicht meist `<img>`; Icons, die ihre Farbe ändern sollen, bindest du inline ein.",
   "For logos and illustrations `<img>` is usually enough; icons that should change color go inline.")

_x("erkl_optimieren",
   ["Wie mache ich SVG-Dateien kleiner?", "Wie optimiere ich ein aus Illustrator oder Inkscape exportiertes SVG?",
    "svg optimieren svgo", "Meine exportierte SVG-Datei ist voller unnötiger Angaben. Wie räume ich sie auf?"],
   ["How do I make SVG files smaller?", "How do I optimize an SVG exported from Illustrator or Inkscape?",
    "optimize svg svgo", "My exported SVG file is full of unnecessary data. How do I clean it up?"],
   "Exportierte SVGs enthalten oft Metadaten, Editor-Attribute und übergenaue Zahlen. Das Werkzeug SVGO entfernt das "
   "automatisch:",
   "Exported SVGs often contain metadata, editor attributes and overly precise numbers. The SVGO tool removes them "
   "automatically:",
   SH("npx svgo logo.svg -o logo.min.svg"),
   "`npx` lädt SVGO bei Bedarf herunter, `-o` legt die Ausgabedatei fest. Prüfe das Ergebnis im Browser, bevor du die "
   "Originaldatei ersetzt.",
   "`npx` downloads SVGO if needed, and `-o` sets the output file. Check the result in the browser before you "
   "replace the original file.")


# ============================================================================ Fehlersuche
_kat("fehlersuche")

_f("fehler_xmlns",
   _bugq(["Ich öffne meine SVG-Datei im Browser, sehe aber keinen Kreis, sondern nur den Code als Baum. Was ist falsch?",
          "Warum zeigt <img src=\"kreis.svg\"> bei dieser Datei nichts an?",
          "svg datei wird nicht als grafik angezeigt, wo ist der fehler?"],
         ["I open my SVG file in the browser but see the code as a tree instead of a circle. What's wrong?",
          "Why does <img src=\"circle.svg\"> show nothing with this file?",
          "svg file not shown as a graphic, where is the error?"],
         """
         <svg viewBox="0 0 100 100" width="100" height="100">
           <circle cx="50" cy="50" r="40" fill="#ef4444"/>
         </svg>
         """),
   "Dem `<svg>`-Element fehlt der Namensraum `xmlns=\"http://www.w3.org/2000/svg\"`. Ohne ihn erkennt der Browser eine "
   "eigenständige Datei nicht als SVG und zeigt sie als gewöhnliches XML an:",
   "The `<svg>` element is missing the namespace `xmlns=\"http://www.w3.org/2000/svg\"`. Without it, the browser "
   "doesn't recognize a standalone file as SVG and displays it as plain XML:",
   S("""
     <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
       <circle cx="50" cy="50" r="40" fill="#ef4444"/>
     </svg>
     """),
   "Direkt im HTML eingefügt funktioniert das SVG auch ohne `xmlns`, als Datei oder in `<img>` aber nicht.",
   "Pasted directly into HTML the SVG works without `xmlns`, but not as a file or inside `<img>`.",
   bug="ns")

_f("fehler_viewbox",
   _bugq(["Mein SVG bleibt leer, obwohl ein Kreis drin ist. Warum?", "Warum sehe ich diesen Kreis nicht?",
          "svg kreis unsichtbar viewbox"],
         ["My SVG stays empty even though there is a circle in it. Why?", "Why can't I see this circle?",
          "svg circle invisible viewbox"],
         """
         <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="200" height="200">
           <circle cx="150" cy="150" r="40" fill="#3b82f6"/>
         </svg>
         """),
   "Der Kreis liegt mit seinem Mittelpunkt (150, 150) komplett außerhalb der `viewBox`, die nur von 0 bis 100 reicht. "
   "Vergrößere die `viewBox`, sodass sie den Inhalt umfasst:",
   "With its center at (150, 150) the circle lies completely outside the `viewBox`, which only spans 0 to 100. "
   "Enlarge the `viewBox` so that it contains the content:",
   S("""
     <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
       <circle cx="150" cy="150" r="40" fill="#3b82f6"/>
     </svg>
     """),
   "Alternativ verschiebst du den Kreis mit `cx=\"50\" cy=\"50\"` in den bisherigen Bereich.",
   "Alternatively, move the circle into the existing area with `cx=\"50\" cy=\"50\"`.",
   bug="leer")

_f("fehler_fill_none",
   _bugq(["Warum ist meine Kurve unsichtbar?", "Mein SVG-Pfad wird nicht angezeigt, was fehlt?",
          "svg path fill none nichts zu sehen"],
         ["Why is my curve invisible?", "My SVG path doesn't show up, what's missing?", "svg path fill none nothing visible"],
         """
         <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
           <path d="M10 80 Q50 10 90 80" fill="none"/>
         </svg>
         """),
   "Mit `fill=\"none\"` hat der Pfad keine Füllung und ohne `stroke` auch keinen Rand, also ist nichts zu sehen. Gib "
   "ihm eine Strichfarbe und -breite:",
   "With `fill=\"none\"` the path has no fill, and without `stroke` it has no outline either, so there is nothing to "
   "see. Give it a stroke color and width:",
   S("""
     <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
       <path d="M10 80 Q50 10 90 80" fill="none" stroke="#2563eb" stroke-width="4"/>
     </svg>
     """),
   bug="leer")

_f("fehler_pfad_befehl",
   _bugq(["Warum zeichnet mein Pfad nichts? Die Konsole meldet „Expected number“.", "Was ist an diesem path falsch?",
          "svg path kurve wird nicht gezeichnet"],
         ["Why doesn't my path draw anything? The console says \"Expected number\".", "What's wrong with this path?",
          "svg path curve not drawn"],
         """
         <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
           <path d="M10 80 C40 10 90 80" fill="none" stroke="#16a34a" stroke-width="4"/>
         </svg>
         """),
   "`C` braucht sechs Zahlen: zwei Kontrollpunkte und einen Endpunkt. Mit nur vier Zahlen ist die Pfadangabe ungültig, "
   "und der Browser zeichnet ab dieser Stelle nichts mehr. Für eine Kurve mit nur einem Kontrollpunkt nimmst du `Q`:",
   "`C` needs six numbers: two control points and an end point. With only four numbers the path data is invalid, "
   "and the browser stops drawing at that point. For a curve with a single control point, use `Q`:",
   S("""
     <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
       <path d="M10 80 Q40 10 90 80" fill="none" stroke="#16a34a" stroke-width="4"/>
     </svg>
     """),
   "Mit zwei Kontrollpunkten wäre es z. B. `C30 10, 70 10, 90 80`.",
   "With two control points it would be, for example, `C30 10, 70 10, 90 80`.",
   bug="leer")

_f("fehler_text_y",
   _bugq(["Mein Text im SVG ist unsichtbar. Warum?", "Warum sehe ich den Text in diesem SVG nicht?",
          "svg text wird nicht angezeigt"],
         ["My text in the SVG is invisible. Why?", "Why can't I see the text in this SVG?", "svg text not showing"],
         """
         <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 50" width="200" height="50">
           <text x="10" y="0" font-family="Arial, Helvetica, sans-serif" font-size="24">«Hallo§Hello»</text>
         </svg>
         """),
   "`y` ist bei Text die Grundlinie, also die Unterkante der Buchstaben. Mit `y=\"0\"` liegt der Text komplett oberhalb "
   "der viewBox; setze die Grundlinie mindestens um die Schriftgröße nach unten:",
   "For text, `y` is the baseline, i.e. the bottom edge of the letters. With `y=\"0\"` the text sits entirely above "
   "the viewBox; move the baseline down by at least the font size:",
   S("""
     <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 50" width="200" height="50">
       <text x="10" y="32" font-family="Arial, Helvetica, sans-serif" font-size="24">«Hallo§Hello»</text>
     </svg>
     """),
   bug="leer")

_f("fehler_verlauf_id",
   _bugq(["Mein Rechteck mit Farbverlauf wird nicht angezeigt. Was stimmt nicht?",
          "Warum funktioniert mein linearGradient nicht?", "svg gradient url wird ignoriert"],
         ["My rectangle with a gradient doesn't show up. What's wrong?", "Why doesn't my linearGradient work?",
          "svg gradient url ignored"],
         """
         <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100" width="200" height="100">
           <defs>
             <linearGradient id="Sunset">
               <stop offset="0" stop-color="#f97316"/>
               <stop offset="1" stop-color="#db2777"/>
             </linearGradient>
           </defs>
           <rect x="10" y="10" width="180" height="80" fill="url(#sunset)"/>
         </svg>
         """),
   "IDs unterscheiden Groß- und Kleinschreibung: Der Verlauf heißt `Sunset`, verwendet wird aber `url(#sunset)`. Weil "
   "der Verweis ins Leere geht, bleibt das Rechteck unsichtbar; schreibe beide gleich:",
   "IDs are case-sensitive: the gradient is called `Sunset`, but `url(#sunset)` is used. Because the reference points "
   "nowhere, the rectangle stays invisible; spell both the same way:",
   S("""
     <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100" width="200" height="100">
       <defs>
         <linearGradient id="sunset">
           <stop offset="0" stop-color="#f97316"/>
           <stop offset="1" stop-color="#db2777"/>
         </linearGradient>
       </defs>
       <rect x="10" y="10" width="180" height="80" fill="url(#sunset)"/>
     </svg>
     """),
   bug="leer")

_f("fehler_verlauf_linie",
   _bugq(["Warum ist meine waagerechte Linie mit Farbverlauf unsichtbar?",
          "Mit einer Farbe wird die Linie angezeigt, mit Verlauf nicht. Warum?", "svg line gradient unsichtbar"],
         ["Why is my horizontal line with a gradient invisible?",
          "The line shows up with a solid color but not with a gradient. Why?", "svg line gradient invisible"],
         """
         <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100" width="200" height="100">
           <defs>
             <linearGradient id="fade" x1="0" y1="0" x2="1" y2="0">
               <stop offset="0" stop-color="#0ea5e9"/>
               <stop offset="1" stop-color="#a855f7"/>
             </linearGradient>
           </defs>
           <line x1="10" y1="50" x2="190" y2="50" stroke="url(#fade)" stroke-width="8"/>
         </svg>
         """),
   "Der Verlauf nutzt standardmäßig `gradientUnits=\"objectBoundingBox\"`, also die Begrenzungsbox der Form. Eine "
   "waagerechte Linie hat die Höhe 0, damit ist diese Box ungültig, und der Strich wird nicht gezeichnet. Gib die "
   "Koordinaten des Verlaufs deshalb in viewBox-Einheiten an:",
   "By default the gradient uses `gradientUnits=\"objectBoundingBox\"`, i.e. the bounding box of the shape. A "
   "horizontal line has a height of 0, so that box is invalid and the stroke isn't drawn. Give the gradient's "
   "coordinates in viewBox units instead:",
   S("""
     <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100" width="200" height="100">
       <defs>
         <linearGradient id="fade" gradientUnits="userSpaceOnUse" x1="10" y1="0" x2="190" y2="0">
           <stop offset="0" stop-color="#0ea5e9"/>
           <stop offset="1" stop-color="#a855f7"/>
         </linearGradient>
       </defs>
       <line x1="10" y1="50" x2="190" y2="50" stroke="url(#fade)" stroke-width="8"/>
     </svg>
     """),
   bug="leer")

_f("fehler_img_farbe",
   _bugq(["Ich binde mein Icon mit <img> ein und setze color: red, aber es bleibt schwarz. Warum?",
          "Warum wirkt currentColor bei meinem SVG-Icon nicht?", "svg icon in img nimmt css farbe nicht an"],
         ["I embed my icon with <img> and set color: red, but it stays black. Why?",
          "Why doesn't currentColor work for my SVG icon?", "svg icon in img ignores css color"],
         """
         <img class="icon" src="check.svg" alt="">

         <style>
           .icon { color: red; }
         </style>
         """, tag="html"),
   "Ein `<img>` ist für die Seite ein abgeschlossenes Bild: CSS wie `color` wirkt nicht in die SVG-Datei hinein, und "
   "`currentColor` fällt dort auf Schwarz zurück. Füge das SVG direkt ins HTML ein, dann erbt es die Farbe:",
   "To the page, an `<img>` is a closed-off image: CSS such as `color` doesn't reach into the SVG file, and "
   "`currentColor` falls back to black there. Paste the SVG directly into the HTML so it inherits the color:",
   [HT("""
       <span class="icon">
         <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2"
              stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
           <path d="M4 12.5l5 5L20 6.5"/>
         </svg>
       </span>
       """),
    CS("""
       .icon {
         color: red;
       }
       """)],
   "Soll es bei `<img>` bleiben, trägst du die Farbe direkt in die Datei ein, z. B. `stroke=\"#dc2626\"`.",
   "If you want to keep the `<img>`, put the color directly into the file, e.g. `stroke=\"#dc2626\"`.",
   bug="anders")

_f("fehler_abgeschnitten",
   _bugq(["Der Rand meines Kreises ist an den Seiten abgeschnitten. Wie behebe ich das?",
          "Warum ist der Rand dieses SVG-Kreises oben, unten und an den Seiten dünner als eingestellt?",
          "svg stroke am rand abgeschnitten"],
         ["The outline of my circle is cut off at the sides. How do I fix that?",
          "Why is the outline of this SVG circle thinner than set at the top, bottom and sides?",
          "svg stroke cut off at the edge"],
         """
         <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
           <circle cx="50" cy="50" r="50" fill="none" stroke="#0f172a" stroke-width="10"/>
         </svg>
         """),
   "Der Rand liegt zur Hälfte außerhalb der Kreislinie: Bei `r=\"50\"` und `stroke-width=\"10\"` ragt er dort, wo der "
   "Kreis die viewBox berührt, 5 Einheiten hinaus und wird abgeschnitten. Verkleinere den Radius um die halbe "
   "Strichbreite:",
   "The stroke lies half outside the circle's edge: with `r=\"50\"` and `stroke-width=\"10\"`, it sticks out 5 units "
   "wherever the circle touches the viewBox and gets cut off there. Reduce the radius by half the stroke width:",
   S("""
     <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
       <circle cx="50" cy="50" r="45" fill="none" stroke="#0f172a" stroke-width="10"/>
     </svg>
     """),
   bug="anders")

_f("fehler_xlink",
   _bugq(["Seit ich use eingebaut habe, zeigt der Browser gar nichts mehr an. Warum?",
          "Warum ist diese SVG-Datei kaputt?", "svg xlink:href fehler"],
         ["Since I added use, the browser shows nothing at all. Why?", "Why is this SVG file broken?",
          "svg xlink:href error"],
         """
         <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
           <defs>
             <circle id="dot" cx="20" cy="50" r="15"/>
           </defs>
           <use xlink:href="#dot" fill="#f59e0b"/>
           <use xlink:href="#dot" x="30" fill="#f59e0b"/>
           <use xlink:href="#dot" x="60" fill="#f59e0b"/>
         </svg>
         """),
   "Das Präfix `xlink:` ist nicht deklariert, deshalb ist die Datei kein gültiges XML und wird gar nicht angezeigt. In "
   "modernem SVG reicht einfach `href`:",
   "The `xlink:` prefix isn't declared, so the file isn't valid XML and doesn't display at all. In modern SVG, plain "
   "`href` is enough:",
   S("""
     <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
       <defs>
         <circle id="dot" cx="20" cy="50" r="15"/>
       </defs>
       <use href="#dot" fill="#f59e0b"/>
       <use href="#dot" x="30" fill="#f59e0b"/>
       <use href="#dot" x="60" fill="#f59e0b"/>
     </svg>
     """),
   "Ältere Programme verlangen noch `xlink:href`; dann gibst du zusätzlich "
   "`xmlns:xlink=\"http://www.w3.org/1999/xlink\"` am `<svg>` an.",
   "Older programs still require `xlink:href`; in that case also add `xmlns:xlink=\"http://www.w3.org/1999/xlink\"` "
   "to the `<svg>`.",
   bug="xml")

_f("fehler_radius",
   _bugq(["Warum wird mein Kreis nicht angezeigt?", "Was ist an diesem circle-Element falsch?",
          "svg circle unsichtbar radius"],
         ["Why doesn't my circle show up?", "What's wrong with this circle element?", "svg circle invisible radius"],
         """
         <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
           <circle cx="50" cy="50" radius="40" fill="#10b981"/>
         </svg>
         """),
   "Das Attribut heißt `r`, nicht `radius`. Unbekannte Attribute werden ignoriert, und ohne `r` ist der Radius 0, also "
   "unsichtbar:",
   "The attribute is called `r`, not `radius`. Unknown attributes are ignored, and without `r` the radius is 0, so "
   "the circle is invisible:",
   S("""
     <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
       <circle cx="50" cy="50" r="40" fill="#10b981"/>
     </svg>
     """),
   bug="leer")

_f("fehler_drehpunkt",
   _bugq(["Mein Quadrat soll sich per CSS um sich selbst drehen, kreist aber um die linke obere Ecke. Warum?",
          "Warum dreht sich meine SVG-Form mit CSS um den falschen Punkt?", "svg css rotate falscher drehpunkt"],
         ["My square should spin around itself with CSS, but it circles around the top left corner. Why?",
          "Why does my SVG shape rotate around the wrong point with CSS?", "svg css rotate wrong origin"],
         """
         <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
           <style>
             .wheel {
               animation: spin 2s linear infinite;
             }
             @keyframes spin {
               to { transform: rotate(360deg); }
             }
           </style>
           <rect class="wheel" x="30" y="30" width="40" height="40" fill="#6366f1"/>
         </svg>
         """),
   "Bei SVG-Elementen liegt der Drehpunkt für CSS-Transformationen standardmäßig im Ursprung (0, 0) der viewBox, also "
   "oben links. `transform-box: fill-box` mit `transform-origin: center` legt ihn in die Mitte der Form:",
   "For SVG elements, the origin of CSS transforms defaults to (0, 0) of the viewBox, i.e. the top left. "
   "`transform-box: fill-box` with `transform-origin: center` moves it to the middle of the shape:",
   S("""
     <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
       <style>
         .wheel {
           transform-box: fill-box;
           transform-origin: center;
           animation: spin 2s linear infinite;
         }
         @keyframes spin {
           to { transform: rotate(360deg); }
         }
       </style>
       <rect class="wheel" x="30" y="30" width="40" height="40" fill="#6366f1"/>
     </svg>
     """),
   bug="anders")

_f("fehler_ampersand",
   _bugq(["Seit ich diesen Text eingefügt habe, wird mein SVG nicht mehr angezeigt. Warum?",
          "Warum meldet der Browser bei diesem SVG einen XML-Fehler?", "svg text mit & geht nicht"],
         ["Since I added this text, my SVG no longer displays. Why?",
          "Why does the browser report an XML error for this SVG?", "svg text with & doesn't work"],
         """
         <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 60" width="240" height="60">
           <text x="10" y="38" font-family="Arial, Helvetica, sans-serif" font-size="24">«Kaffee & Kuchen§Salt & Pepper»</text>
         </svg>
         """),
   "Ein einzelnes `&` ist in XML nicht erlaubt, weil es den Beginn einer Entität wie `&amp;` markiert; die Datei ist "
   "dadurch ungültig. Schreibe stattdessen `&amp;`:",
   "A bare `&` isn't allowed in XML because it marks the start of an entity such as `&amp;`, so the file is invalid. "
   "Write `&amp;` instead:",
   S("""
     <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 60" width="240" height="60">
       <text x="10" y="38" font-family="Arial, Helvetica, sans-serif" font-size="24">«Kaffee &amp; Kuchen§Salt &amp; Pepper»</text>
     </svg>
     """),
   "Genauso musst du `<` im Text als `&lt;` schreiben.",
   "In the same way, `<` in text must be written as `&lt;`.",
   bug="xml")

_f("fehler_polyline_schwarz",
   _bugq(["Meine Zickzacklinie hat plötzlich eine schwarze Fläche. Warum?",
          "Warum füllt sich meine polyline schwarz?", "svg polyline schwarz gefüllt"],
         ["My zigzag line suddenly has a black area. Why?", "Why does my polyline fill with black?",
          "svg polyline filled black"],
         """
         <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 100" width="180" height="100">
           <polyline points="10,80 50,20 90,80 130,20 170,80" stroke="#2563eb" stroke-width="4"/>
         </svg>
         """),
   "Auch eine offene `<polyline>` wird gefüllt, und der Standardwert von `fill` ist Schwarz. Schalte die Füllung mit "
   "`fill=\"none\"` aus:",
   "An open `<polyline>` is filled too, and the default value of `fill` is black. Turn the fill off with "
   "`fill=\"none\"`:",
   S("""
     <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 100" width="180" height="100">
       <polyline points="10,80 50,20 90,80 130,20 170,80" fill="none" stroke="#2563eb" stroke-width="4"/>
     </svg>
     """),
   bug="anders")


# ============================================================================ API
def all_tasks() -> List[Task]:
    """Alle Aufgaben (Kopie der Liste, für Tests und Statistiken)."""
    return list(_TASKS)


def task_counts() -> Dict[str, int]:
    """Anzahl der Aufgaben je Kategorie, in der Reihenfolge der Definition."""
    counts: Dict[str, int] = {}
    for t in _TASKS:
        counts[t.category] = counts.get(t.category, 0) + 1
    return counts


_PREFIX = {"de": ["Kurze Frage: ", "Hey, ", "SVG-Frage: ", "Moin, "],
           "en": ["Quick question: ", "Hey, ", "SVG question: ", "Hi, "]}


def _lower_first(q: str) -> str:
    """Schreibt nur ein großgeschriebenes erstes Wort klein ("Wie" -> "wie"); Abkürzungen wie SVG bleiben."""
    if len(q) > 1 and q[0].isupper() and q[1].islower():
        return q[0].lower() + q[1:]
    return q


def _variant(rnd: random.Random, q: str, lang: str) -> str:
    """Leichte Abwandlung der Frage: Einleitung davor, kleiner Anfang oder ohne Fragezeichen."""
    r = rnd.random()
    if r < 0.08:
        q = rnd.choice(_PREFIX[lang]) + _lower_first(q)
    elif r < 0.20:
        q = _lower_first(q)
    if rnd.random() < 0.10 and q.endswith("?"):
        q = q[:-1]
    return q


def svg_conversations(n: int, seed: int = 0, de_share: float = 0.55) -> List[Dict]:
    """n Gespräche (round(n * de_share) deutsch, der Rest englisch) im Format von smalltalk.

    Zieht zufällig Aufgabe und Frage-Variante; Aufgaben dürfen sich wiederholen. Etwa
    FOLLOW_SHARE der Gespräche bekommen einen zweiten Nutzerzug mit einer Nachfrage."""
    rnd = random.Random(seed)
    tasks = all_tasks()
    with_follow = [t for t in tasks if t.follow]
    n_de = round(n * de_share)
    langs = ["de"] * n_de + ["en"] * (n - n_de)
    rnd.shuffle(langs)
    out: List[Dict] = []
    for lang in langs:
        follow = rnd.random() < FOLLOW_SHARE
        task = rnd.choice(with_follow if follow else tasks)
        q = _variant(rnd, rnd.choice(task.questions(lang)), lang)
        msgs = [{"role": "user", "content": q}, {"role": "assistant", "content": task.answer(lang)}]
        if follow:
            fu = rnd.choice(task.follow)
            msgs += [{"role": "user", "content": fu.question(lang)}, {"role": "assistant", "content": fu.answer(lang)}]
        out.append({"messages": msgs, "source": SOURCE, "lang": lang})
    return out
