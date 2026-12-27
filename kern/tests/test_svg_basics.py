"""Tests für die kuratierten SVG-Aufgaben (kern.svg_basics).

Statisch (ohne Browser):
- Umfang (mindestens 170 Aufgaben, alle Pflichtkategorien und Pflichtmotive), Frage-Varianten,
  eindeutige IDs und Fragen, Antwortformat (Code-Block mit Sprachangabe, Erklärung, Reihenfolge
  bei Erklär- und Fehlerfragen), Sprachmarker vollständig aufgelöst, DE/EN unterschiedlich,
- JEDER ```svg-Block: wohlgeformtes XML (xml.etree), Wurzel <svg> im SVG-Namensraum, beginnt mit
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="...">, gültige viewBox, nur bekannte Elemente und
  Attribute (fängt Tippfehler wie "radius" oder "stroke-widht"), eindeutige IDs, jeder Verweis
  url(#…)/href="#…" zeigt auf eine vorhandene ID, Pfaddaten mit korrekter Anzahl Zahlen je Befehl,
  gültige points-Listen, keine externen Adressen, saubere Zeilen (keine Tabs, max. 120 Zeichen),
  verzögerte <animate> (begin > 0) starten beim Grundwert des Elements (kein Aufblitzen beim Laden),
- Inline-SVGs in ```html-Blöcken genauso, dazu ausgeglichene HTML-Tags und vollständige Seiten mit
  DOCTYPE, lang, charset, viewport und title; ```css-Blöcke (Klammern, Data-URI-SVGs), ```javascript
  (node --check), ```bash (bash -n),
- Fehlersuche: Der Fehler im Code der Frage ist echt (kein XML, kein SVG-Namensraum, ...).

Im Browser (Playwright/Chromium):
- JEDES SVG wird als eigenständige .svg-Datei geladen und als PNG gerendert (längere Seite 256 Pixel,
  Seitenverhältnis der viewBox):
  echtes SVG-Dokument, keine Konsolenfehler, nicht leer (Anteil Farbpixel und Varianz), Inhalt
  überwiegend innerhalb der viewBox (getBBox der Wurzel) und jede sichtbare Form innerhalb der
  Zeichenfläche; Text auf einem <textPath> passt vollständig auf den Pfad; Animationen verändern sich über
  die Zeit; SVGs mit currentColor sind im hellen und dunklen Farbschema erkennbar und übernehmen die
  Textfarbe,
- Fehlersuche: Der fehlerhafte Code zeigt wirklich nichts ("leer") bzw. etwas anderes als die Lösung,
- jeder ```html-Block wird als Seite geöffnet (keine Konsolenfehler, Bilder geladen, SVGs sichtbar,
  :hover verändert die Darstellung), jeder ```javascript-Block läuft und erzeugt ein sichtbares SVG,
- ein Kontaktbogen mit allen Renderings wird als PNG gespeichert (Pfad: Umgebungsvariable
  AQUA_SVG_SHEET, sonst im Temp-Ordner).

Ausführen:  cd kern && python3 tests/test_svg_basics.py
Benötigt: node, bash, Pillow und Playwright mit Chromium.
"""
import base64
import io
import os
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.parse
import xml.etree.ElementTree as ET
from collections import Counter
from html.parser import HTMLParser

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from kern.svg_basics import SOURCE, all_tasks, svg_conversations, task_counts  # noqa: E402

SVG_NS = "http://www.w3.org/2000/svg"
LANGS = ("de", "en")
CODE_TAGS = {"svg", "html", "css", "javascript", "bash"}
_BLOCK = re.compile(r"```(\w*)\n(.*?)\n```", re.S)
SHEET = os.environ.get("AQUA_SVG_SHEET") or os.path.join(tempfile.gettempdir(), "svg_basics_kontaktbogen.png")
SIZE = 256
MAIN_T = 1.6                   # Zeitpunkt (s) für die Hauptaufnahme; Animationen sind dann sichtbar
ANIM_T = (0.35, 1.0, 1.6)      # Zeitpunkte für den Bewegungstest

PFLICHT_KATEGORIEN = {
    "icons": 40, "grundformen": 12, "pfade": 10, "verlaeufe": 4, "muster": 3, "clip_mask": 4, "text": 5,
    "transform": 5, "wiederverwendung": 4, "filter": 3, "illustrationen": 12, "logos": 4, "diagramme": 5,
    "animation": 6, "einbettung": 6, "barrierefreiheit": 3, "erklaerung": 8, "fehlersuche": 8,
}
PFLICHT_IDS = [
    # Icons
    "haus", "lupe", "menue", "schliessen", "haken", "pfeil_rechts", "pfeil_links", "pfeil_oben", "pfeil_unten",
    "herz", "stern", "person", "zahnrad", "glocke", "brief", "papierkorb", "plus", "minus", "play", "pause",
    "stopp", "download", "upload", "wolke", "sonne", "mond", "akku", "wlan", "schloss", "kalender", "ordner",
    "datei", "warenkorb", "info", "warnung", "lautsprecher", "kamera", "teilen", "stift", "uhr", "pin", "telefon",
    # Grundformen und Pfade
    "form_kreis", "form_rechteck_rund", "form_ellipse", "form_linie", "form_zickzack", "form_dreieck",
    "form_sechseck", "form_stern", "form_blockpfeil", "pfad_m_l", "pfad_h_v", "pfad_z", "pfad_c", "pfad_q",
    "pfad_a", "pfad_herz", "pfad_welle", "pfad_kreisbogen",
    # Verläufe, Muster, Clip/Mask, Text, Transform, Wiederverwendung, Filter
    "verlauf_linear", "verlauf_radial", "muster_punkte", "clip_kreis", "mask_ausblenden", "text_einfach",
    "text_pfad", "gruppe_g", "transform_translate", "transform_rotate", "transform_scale", "use_wiederholen",
    "symbol_groessen", "defs_verlauf_mehrfach", "filter_schatten", "filter_unschaerfe",
    # Illustrationen und Logos
    "ill_haus", "ill_baum", "ill_berge", "ill_sonnenuntergang", "ill_smiley", "ill_regenwolke", "ill_blume",
    "ill_rakete", "ill_katze", "ill_auto", "ill_fisch", "ill_schneemann", "logo_badge_rund", "logo_monogramm",
    "logo_schild", "logo_banner",
    # Diagramme und Animationen
    "diag_balken", "diag_kreis", "diag_linie", "diag_fortschritt", "diag_ring", "anim_spinner", "anim_puls",
    "anim_zeichnen", "anim_css_drehen",
    # Einbettung, Barrierefreiheit, Erklärungen, Fehlersuche
    "einb_hover", "einb_button", "einb_img", "einb_hintergrund", "einb_responsive", "a11y_titel",
    "erkl_viewbox", "erkl_fill_stroke", "erkl_skalieren", "erkl_svg_png", "fehler_xmlns", "fehler_viewbox",
    "fehler_fill_none", "fehler_pfad_befehl",
]

SVG_ELEMENTS = {
    "svg", "g", "defs", "symbol", "use", "path", "rect", "circle", "ellipse", "line", "polyline", "polygon",
    "text", "tspan", "textPath", "title", "desc", "linearGradient", "radialGradient", "stop", "pattern",
    "clipPath", "mask", "marker", "image", "filter", "feDropShadow", "feGaussianBlur", "feOffset", "feMerge",
    "feMergeNode", "feColorMatrix", "feComponentTransfer", "feFuncA", "feFlood", "feComposite", "feBlend",
    "animate", "animateTransform", "animateMotion", "mpath", "set", "style",
}
SVG_ATTRS = {
    "id", "class", "style", "role", "lang", "tabindex", "xmlns", "href", "transform", "viewBox", "width", "height",
    "x", "y", "preserveAspectRatio", "cx", "cy", "r", "rx", "ry", "x1", "y1", "x2", "y2", "points", "d",
    "pathLength", "fill", "fill-opacity", "fill-rule", "stroke", "stroke-width", "stroke-linecap",
    "stroke-linejoin", "stroke-dasharray", "stroke-dashoffset", "stroke-opacity", "stroke-miterlimit", "opacity",
    "clip-path", "clip-rule", "mask", "filter", "font-family", "font-size", "font-weight", "font-style",
    "letter-spacing", "text-anchor", "dominant-baseline", "paint-order", "offset", "stop-color", "stop-opacity",
    "gradientUnits", "gradientTransform", "fx", "fy", "fr", "spreadMethod", "patternUnits", "patternContentUnits",
    "patternTransform", "maskUnits", "maskContentUnits", "clipPathUnits", "markerWidth", "markerHeight", "refX",
    "refY", "orient", "markerUnits", "marker-start", "marker-mid", "marker-end", "filterUnits", "primitiveUnits",
    "in", "in2", "result", "stdDeviation", "dx", "dy", "flood-color", "flood-opacity", "type", "values", "slope",
    "intercept", "attributeName", "from", "to", "by", "dur", "begin", "end", "repeatCount", "keyTimes",
    "keySplines", "calcMode", "additive", "accumulate", "path", "rotate", "startOffset", "textLength",
    "lengthAdjust", "visibility", "display",
    "color", "vector-effect", "aria-label", "aria-labelledby", "aria-describedby", "aria-hidden",
}
_ARITY = {"M": 2, "L": 2, "H": 1, "V": 1, "C": 6, "S": 4, "Q": 4, "T": 2, "A": 7, "Z": 0}
_NUM = r"[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?"
_PATH_TOKEN = re.compile(r"[MmLlHhVvCcSsQqTtAaZz]|" + _NUM)
_REF = re.compile(r"url\(#([^)]+)\)")

_CACHE = {}


# ============================================================================ Hilfen
def _tasks():
    if "tasks" not in _CACHE:
        _CACHE["tasks"] = all_tasks()
    return _CACHE["tasks"]


def _answers():
    """Alle Antworttexte: (Aufgabe, Sprache, Teil, Text), Nachfragen eingeschlossen."""
    for t in _tasks():
        for lang in LANGS:
            yield t, lang, "antwort", t.answer(lang)
            for i, f in enumerate(t.follow):
                yield t, lang, f"nachfrage{i}", f.answer(lang)


def _code_blocks(tag):
    """Alle Code-Blöcke einer Sprache: (Aufgabe, Sprache, Teil, Code)."""
    out = []
    for t, lang, part, a in _answers():
        for btag, code in _BLOCK.findall(a):
            if btag == tag:
                out.append((t, lang, part, code))
    return out


def _norm(q):
    """Vergleichsform einer Frage: klein, Satzzeichen am Rand weg, Leerraum vereinheitlicht."""
    return re.sub(r"\s+", " ", q.lower()).strip(" ?!.:,–-")


def _local(tag):
    return tag.split("}", 1)[1] if tag.startswith("{") else tag


def _check_path(d, where):
    rest = _PATH_TOKEN.sub(" ", d)
    assert not rest.replace(",", " ").strip(), (where, "unerlaubte Zeichen in d", rest.strip())
    toks = _PATH_TOKEN.findall(d)
    assert toks and toks[0] in "Mm", (where, "Pfad beginnt nicht mit M", d[:40])
    i = 0
    while i < len(toks):
        cmd = toks[i]
        assert cmd.isalpha(), (where, "Zahl ohne Befehl", d[:60])
        j = i + 1
        while j < len(toks) and not toks[j].isalpha():
            j += 1
        nums = toks[i + 1:j]
        arity = _ARITY[cmd.upper()]
        if arity == 0:
            assert not nums, (where, f"{cmd} ohne Zahlen erwartet", d[:60])
        else:
            assert nums and len(nums) % arity == 0, (where, f"{cmd} braucht Vielfache von {arity} Zahlen", d[:80])
            if cmd.upper() == "A":
                for k in range(0, len(nums), 7):
                    assert nums[k + 3] in ("0", "1") and nums[k + 4] in ("0", "1"), (where, "Bogen-Flags", d[:80])
                    assert float(nums[k]) > 0 and float(nums[k + 1]) > 0, (where, "Bogenradius 0", d[:80])
        i = j


def _check_svg_tree(root, where, extra_ids=()):
    """Prüft ein geparstes SVG (Elemente, Attribute, IDs, Verweise, Pfade, Punkte, viewBox)."""
    assert root.tag == f"{{{SVG_NS}}}svg", (where, "Wurzel ist kein svg im SVG-Namensraum", root.tag)
    vb = root.get("viewBox")
    assert vb, (where, "viewBox fehlt")
    nums = [float(v) for v in re.split(r"[\s,]+", vb.strip())]
    assert len(nums) == 4 and nums[2] > 0 and nums[3] > 0, (where, "viewBox ungültig", vb)
    for dim in ("width", "height"):
        if root.get(dim) is not None:
            assert float(root.get(dim)) > 0, (where, dim)
    ids, refs = [], []
    for el in root.iter():
        name = _local(el.tag)
        assert el.tag.startswith(f"{{{SVG_NS}}}"), (where, "Element außerhalb des SVG-Namensraums", el.tag)
        assert name in SVG_ELEMENTS, (where, "unbekanntes Element", name)
        for k, v in el.attrib.items():
            assert not k.startswith("{"), (where, "Attribut mit Namensraum", k)
            assert k in SVG_ATTRS or k.startswith("data-"), (where, f"unbekanntes Attribut {k} an <{name}>")
            if k == "id":
                ids.append(v)
            refs += _REF.findall(v)
            if k == "href":
                assert not re.match(r"(?i)(https?:)?//", v), (where, "externe Adresse", v)
                if v.startswith("#"):
                    refs.append(v[1:])
        if name == "path":
            assert el.get("d"), (where, "path ohne d")
            _check_path(el.get("d"), where)
        if name in ("polyline", "polygon"):
            pts = re.findall(_NUM, el.get("points", ""))
            assert len(pts) % 2 == 0 and len(pts) >= (4 if name == "polyline" else 6), (where, name, "points")
        if name == "circle" and el.get("r") is not None:
            assert float(el.get("r")) > 0, (where, "Kreis mit r 0")
        if name == "style":
            refs += _REF.findall(el.text or "")
    dup = [k for k, n in Counter(ids).items() if n > 1]
    assert not dup, (where, "doppelte IDs", dup)
    missing = sorted(set(refs) - set(ids) - set(extra_ids))
    assert not missing, (where, "Verweis auf fehlende ID", missing)


def _check_smil_start(root, where):
    """Eine <animate> mit späterem begin zeigt bis zum Start den Grundwert des Elements. Ist der nicht gleich dem
    ersten Animationswert, blitzt die Form beim Laden kurz falsch auf (z. B. volle statt geringer Deckkraft)."""
    parents = {c: p for p in root.iter() for c in p}
    for el in root.iter(f"{{{SVG_NS}}}animate"):
        begin = (el.get("begin") or "0s").strip()
        if re.fullmatch(r"0(\.0*)?m?s?", begin):
            continue
        name = el.get("attributeName")
        first = (el.get("values") or el.get("from") or "").split(";")[0].strip()
        if not name or not first:
            continue
        base = parents[el].get(name)
        assert base is not None and base.strip() == first, (
            where, f"<animate {name}> mit begin={begin}: Grundwert {base!r} ungleich erstem Wert {first!r}")


def _check_lines(code, where, limit=120):
    for line in code.split("\n"):
        assert "\t" not in line, (where, "Tab im Code")
        assert line == line.rstrip(), (where, "Leerzeichen am Zeilenende", line)
        assert len(line) <= limit, (where, f"Zeile länger als {limit} Zeichen", line[:60])


def _check_svg_block(code, where):
    assert code.startswith(f'<svg xmlns="{SVG_NS}" viewBox="'), (where, "Beginn muss <svg xmlns=… viewBox=… sein")
    assert code.rstrip().endswith("</svg>"), (where, "Ende muss </svg> sein")
    try:
        root = ET.fromstring(code)
    except ET.ParseError as e:
        raise AssertionError((where, "kein wohlgeformtes XML", str(e)))
    _check_svg_tree(root, where)
    _check_smil_start(root, where)
    _check_lines(code, where)
    return root


_INLINE_SVG = re.compile(r"<svg\b.*?</svg>", re.S)


def _inline_svgs(html):
    return _INLINE_SVG.findall(html)


def _parse_inline(svg):
    """Inline-SVG aus HTML als XML parsen (dort ist xmlns optional)."""
    if "xmlns=" not in svg.split(">", 1)[0]:
        svg = svg.replace("<svg", f'<svg xmlns="{SVG_NS}"', 1)
    return ET.fromstring(svg)


class _Html(HTMLParser):
    VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack, self.errors, self.ids = [], [], []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if "id" in a:
            self.ids.append(a["id"])
        if tag == "img":
            if "alt" not in a or not a.get("src"):
                self.errors.append("img ohne alt oder src")
        if tag not in self.VOID:
            self.stack.append(tag)

    def handle_startendtag(self, tag, attrs):
        a = dict(attrs)
        if "id" in a:
            self.ids.append(a["id"])

    def handle_endtag(self, tag):
        if tag in self.VOID:
            self.errors.append(f"schließendes Tag für void-Element </{tag}>")
        elif not self.stack or self.stack[-1] != tag:
            self.errors.append(f"</{tag}> passt nicht zu {self.stack[-1:]}")
        else:
            self.stack.pop()


def _check_html(code, lang, where):
    p = _Html()
    p.feed(code)
    p.close()
    if p.stack:
        p.errors.append(f"nicht geschlossen: {p.stack}")
    assert not p.errors, (where, p.errors)
    dup = [k for k, n in Counter(p.ids).items() if n > 1]
    assert not dup, (where, "doppelte IDs", dup)
    if "<html" in code:
        assert code.startswith("<!DOCTYPE html>"), (where, "DOCTYPE fehlt")
        assert f'<html lang="{lang}">' in code, (where, "lang fehlt oder falsch")
        assert '<meta charset="utf-8">' in code, (where, "charset fehlt")
        assert '<meta name="viewport" content="width=device-width, initial-scale=1">' in code, (where, "viewport")
        assert re.search(r"<title>[^<]+</title>", code), (where, "title fehlt")
    svgs = _inline_svgs(code)
    page_ids = set(re.findall(r'\bid="([^"]+)"', "".join(svgs)))   # <use> darf auf andere SVGs der Seite zeigen
    for svg in svgs:
        start = svg.split(">", 1)[0]
        if "display: none" not in start:
            assert "viewBox=" in start, (where, "Inline-SVG ohne viewBox", start[:80])
        try:
            root = _parse_inline(svg)
        except ET.ParseError as e:
            raise AssertionError((where, "Inline-SVG kein wohlgeformtes XML", str(e)))
        if "viewBox=" not in start:
            root.set("viewBox", "0 0 1 1")   # verstecktes Sprite-SVG: nur Inhalt prüfen
        _check_svg_tree(root, where, page_ids)
    _check_lines(code, where)


_DATA_URI = re.compile(r"url\(\"data:image/svg\+xml,([^\"]+)\"\)")


def _css_data_svgs(css, raw=False):
    """SVGs aus Data-URIs im CSS (dekodiert, mit raw=True so wie im CSS)."""
    return [m if raw else urllib.parse.unquote(m) for m in _DATA_URI.findall(css)]


# ============================================================================ statische Tests
def test_anzahl_und_aufbau():
    tasks = _tasks()
    assert len(tasks) >= 170, len(tasks)
    counts = task_counts()
    for cat, minimum in PFLICHT_KATEGORIEN.items():
        assert counts.get(cat, 0) >= minimum, (cat, counts.get(cat, 0), minimum)
    assert set(counts) == set(PFLICHT_KATEGORIEN), set(counts) ^ set(PFLICHT_KATEGORIEN)
    assert {t.kind for t in tasks} == {"icon", "grafik", "einbettung", "erklaerung", "fehler"}
    for t in tasks:
        assert 3 <= len(t.q_de) <= 5, (t.id, len(t.q_de))
        assert 3 <= len(t.q_en) <= 5, (t.id, len(t.q_en))
        assert all(q.strip() == q and q for q in t.q_de + t.q_en), t.id
    ids = Counter(t.id for t in tasks)
    assert max(ids.values()) == 1, [i for i, n in ids.items() if n > 1]
    print(f"  {len(tasks)} Aufgaben: " + ", ".join(f"{k} {v}" for k, v in counts.items()))
    print(f"  {sum(1 for t in tasks if t.follow)} mit Nachfrage, "
          f"{sum(len(t.follow) for t in tasks)} Nachfragen insgesamt")


def test_pflichtaufgaben():
    ids = {t.id for t in _tasks()}
    missing = [i for i in PFLICHT_IDS if i not in ids]
    assert not missing, missing


def test_keine_doppelten_fragen():
    seen = {}
    dups = []
    for t in _tasks():
        for q in t.q_de + t.q_en:
            k = _norm(q)
            if k in seen and seen[k] != t.id:
                dups.append((q, seen[k], t.id))
            seen[k] = t.id
    assert not dups, dups[:10]


def test_antwortformat():
    for t, lang, part, a in _answers():
        where = (t.id, lang, part)
        blocks = _BLOCK.findall(a)
        assert blocks, where
        assert all(tag in CODE_TAGS for tag, _ in blocks), (where, [tag for tag, _ in blocks])
        assert all(code.strip() for _, code in blocks), where
        assert a.count("```") % 2 == 0, where
        assert not any(c in a for c in "«»§"), (where, "Sprachmarker nicht aufgelöst")
        text = _BLOCK.sub("", a).strip()
        assert 20 <= len(text) <= 700, (where, len(text))
        if part == "antwort" and t.kind in ("erklaerung", "fehler"):
            assert not a.startswith("```"), (where, "Erklärung bzw. Ursache muss vor dem Code stehen")
            assert len(a.split("```", 1)[0].strip()) >= 40, where
        else:
            assert a.startswith("```"), (where, "Antwort muss mit dem Code beginnen")
        if part == "antwort" and t.kind in ("icon", "grafik"):
            assert blocks[0][0] == "svg", where
    for t in _tasks():
        for q in t.q_de + t.q_en:
            assert not any(c in q for c in "«»§"), (t.id, q)


def test_sprachen():
    de_words = re.compile(r"(?i)\b(der|die|das|und|ist|mit|nicht|wird|den|dem|sich|eine?|zur|zum|du|für|auch|nur"
                          r"|wie|oder|als|im|von|bei)\b")
    en_words = re.compile(r"(?i)\b(the|and|is|with|not|to|of|it|you)\b")
    for t, lang, part, a in _answers():
        text = _BLOCK.sub("", a)
        text = re.sub(r"`[^`]*`", "", text)
        if lang == "de":
            assert de_words.search(text), (t.id, part, "Deutsch erwartet", text[:80])
        else:
            assert en_words.search(text) and not re.search(r"\b(und|nicht|wird|ist)\b", text), (t.id, part, text[:80])
    for t in _tasks():
        assert t.answer("de") != t.answer("en"), t.id


def test_svg_bloecke():
    blocks = _code_blocks("svg")
    for t, lang, part, code in blocks:
        _check_svg_block(code, (t.id, lang, part))
    print(f"  {len(blocks)} svg-Blöcke statisch geprüft ({len({c for *_, c in blocks})} verschiedene)")


def test_icons_einheitlich():
    for t in _tasks():
        if t.kind != "icon":
            continue
        code = _BLOCK.findall(t.answer("de"))[0][1]
        root = ET.fromstring(code)
        assert root.get("viewBox") == "0 0 24 24", t.id
        assert root.get("stroke") == "currentColor" and root.get("fill") == "none", t.id
        assert "#" not in code, (t.id, "Icons nutzen nur currentColor")


def test_html_bloecke():
    blocks = _code_blocks("html")
    for t, lang, part, code in blocks:
        _check_html(code, lang, (t.id, lang, part))
    print(f"  {len(blocks)} html-Blöcke geprüft")


def test_css_bloecke():
    blocks = _code_blocks("css")
    n_data = 0
    for t, lang, part, code in blocks:
        where = (t.id, lang, part)
        assert code.count("{") == code.count("}") and code.count("{") > 0, where
        for decl in re.findall(r"\{([^{}]*)\}", code):
            for line in decl.strip().split("\n"):
                line = line.strip()
                assert not line or line.endswith(";"), (where, "Deklaration ohne ;", line[:60])
        for svg, raw in zip(_css_data_svgs(code), _css_data_svgs(code, raw=True)):
            n_data += 1
            root = ET.fromstring(svg)
            assert root.tag == f"{{{SVG_NS}}}svg" and root.get("viewBox"), where
            _check_svg_tree(root, where)
            assert "#" not in raw and "<" not in raw and '"' not in raw, (where, "Data-URI nicht kodiert")
    print(f"  {len(blocks)} css-Blöcke geprüft, {n_data} SVG-Data-URIs")


def test_js_bloecke():
    node = shutil.which("node")
    assert node, "node nicht gefunden"
    blocks = _code_blocks("javascript")
    with tempfile.TemporaryDirectory() as tmp:
        for i, (t, lang, part, code) in enumerate(blocks):
            p = os.path.join(tmp, f"b{i}.js")
            with open(p, "w", encoding="utf-8") as f:
                f.write(code)
            r = subprocess.run([node, "--check", p], capture_output=True, text=True, timeout=30)
            assert r.returncode == 0, (t.id, lang, r.stderr[-300:])
    print(f"  {len(blocks)} javascript-Blöcke mit node --check geprüft")


def test_bash_bloecke():
    bash = shutil.which("bash")
    assert bash, "bash nicht gefunden"
    blocks = _code_blocks("bash")
    for t, lang, part, code in blocks:
        p = subprocess.run([bash, "-n"], input=code, text=True, capture_output=True, timeout=30)
        assert p.returncode == 0, (t.id, lang, part, p.stderr)
    print(f"  {len(blocks)} bash-Blöcke mit bash -n geprüft")


def test_fehler_im_fragecode():
    n = 0
    for t in _tasks():
        if t.kind != "fehler":
            assert not t.bug and t.bug_code == ("", ""), t.id
            continue
        n += 1
        assert t.bug in ("leer", "xml", "ns", "anders"), (t.id, t.bug)
        for lang, code in zip(LANGS, t.bug_code):
            assert code and all(code in q for q in t.questions(lang)), (t.id, lang)
            fixed = [c for tag, c in _BLOCK.findall(t.answer(lang))]
            assert code not in fixed, (t.id, "Lösung entspricht dem fehlerhaften Code")
            if t.bug == "xml":
                try:
                    ET.fromstring(code)
                except ET.ParseError:
                    pass
                else:
                    raise AssertionError((t.id, "Fragecode sollte ungültiges XML sein"))
            elif t.bug == "ns":
                assert ET.fromstring(code).tag == "svg", (t.id, "Fragecode sollte ohne Namensraum sein")
            elif code.startswith("<svg"):
                ET.fromstring(code)      # die übrigen Fehler sind wohlgeformt
    print(f"  {n} Fehlersuche-Aufgaben: Fehler im Fragecode bestätigt")


def test_gespraeche():
    convs = svg_conversations(500)
    assert len(convs) == 500
    by_lang = Counter(c["lang"] for c in convs)
    assert by_lang == {"de": 275, "en": 225}, by_lang
    allowed = {t.answer(lang) for t in _tasks() for lang in LANGS}
    allowed |= {f.answer(lang) for t in _tasks() for f in t.follow for lang in LANGS}
    follow = 0
    for c in convs:
        assert set(c) == {"messages", "source", "lang"}, c.keys()
        assert c["source"] == SOURCE == "svg_basics"
        msgs = c["messages"]
        assert len(msgs) in (2, 4), len(msgs)
        follow += len(msgs) == 4
        for i, m in enumerate(msgs):
            assert set(m) == {"role", "content"}, m.keys()
            assert m["role"] == ("user" if i % 2 == 0 else "assistant"), (i, m["role"])
            assert isinstance(m["content"], str) and m["content"].strip(), m
        for m in msgs[1::2]:
            assert m["content"] in allowed, m["content"][:80]
    assert 20 <= follow <= 85, follow          # etwa 10 % mit Nachfrage
    assert len({c["messages"][0]["content"] for c in convs}) > 250
    assert svg_conversations(50, seed=3) == svg_conversations(50, seed=3)
    assert svg_conversations(50, seed=3) != svg_conversations(50, seed=4)
    assert Counter(c["lang"] for c in svg_conversations(20, de_share=1.0)) == {"de": 20}
    print(f"  500 Gespräche, {follow} mit Nachfrage")


# ============================================================================ Browser-Tests
_SAMPLE_SVG = (f'<svg xmlns="{SVG_NS}" viewBox="0 0 100 100" width="100" height="100">'
               '<rect x="10" y="10" width="80" height="80" rx="16" fill="#2563eb"/></svg>')

_SCHEME_PAGE = """<!DOCTYPE html><html><head><meta charset="utf-8"><style>
html, body { margin: 0; background: #ffffff; color: #1f2937; }
@media (prefers-color-scheme: dark) { html, body { background: #111827; color: #f3f4f6; } }
#box > svg { display: block; width: %dpx; height: %dpx; }
</style></head><body><div id="box">%s</div></body></html>"""

_JS_INSPECT = """(t) => {
  const s = document.documentElement;
  const isSvg = s.namespaceURI === "http://www.w3.org/2000/svg" && s.localName === "svg";
  if (!isSvg) return {isSvg};
  const vb0 = s.viewBox.baseVal, k = %d / Math.max(vb0.width, vb0.height);
  s.setAttribute("width", vb0.width * k); s.setAttribute("height", vb0.height * k);
  if (s.pauseAnimations) { s.pauseAnimations(); s.setCurrentTime(t); }
  for (const a of document.getAnimations()) { a.pause(); a.currentTime = t * 1000; }
  const b = s.getBBox(), v = s.viewBox.baseVal, R = s.getBoundingClientRect();
  const tol = R.width * 0.02, outside = [];
  const skip = "defs, clipPath, mask, pattern, marker, symbol";
  for (const el of s.querySelectorAll("path, rect, circle, ellipse, line, polyline, polygon, text, use, image")) {
    if (el.closest(skip)) continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) continue;
    if (r.left < R.left - tol || r.top < R.top - tol || r.right > R.right + tol || r.bottom > R.bottom + tol)
      outside.push(el.outerHTML.slice(0, 70));
  }
  const overflow = [];
  for (const tp of s.querySelectorAll("textPath")) {
    const path = s.querySelector(tp.getAttribute("href"));
    const total = path.getTotalLength();
    const len = tp.hasAttribute("textLength") ? parseFloat(tp.getAttribute("textLength"))
                                              : tp.getComputedTextLength();
    const so = tp.getAttribute("startOffset") || "0";
    const off = so.endsWith("%%") ? total * parseFloat(so) / 100 : parseFloat(so);
    const anchor = getComputedStyle(tp).textAnchor;
    const start = anchor === "middle" ? off - len / 2 : anchor === "end" ? off - len : off;
    if (start < -0.5 || start + len > total + 0.5)
      overflow.push(`${tp.textContent.slice(0, 30)}: ${start.toFixed(1)}..${(start + len).toFixed(1)}`
                    + ` / ${total.toFixed(1)}`);
  }
  return {isSvg, bbox: [b.x, b.y, b.width, b.height], vb: [v.x, v.y, v.width, v.height], outside, overflow};
}""" % SIZE


def _png_for_route():
    from PIL import Image
    im = Image.new("RGB", (200, 200))
    px = im.load()
    for y in range(200):
        for x in range(200):
            px[x, y] = (40 + x // 2, 90 + y // 3, 160)
    buf = io.BytesIO()
    im.save(buf, "PNG")
    return buf.getvalue()


def _ink(png, bg=(255, 255, 255)):
    """(Anteil der Pixel, die sich deutlich vom Hintergrund unterscheiden; Standardabweichung der Helligkeit;
    mittlere Helligkeit der Farbpixel)."""
    from PIL import Image, ImageChops, ImageStat
    im = Image.open(io.BytesIO(png)).convert("RGB")
    diff = ImageChops.difference(im, Image.new("RGB", im.size, bg)).convert("L")
    mask = diff.point(lambda v: 255 if v > 24 else 0)
    n = mask.histogram()[255]
    gray = im.convert("L")
    lum = ImageStat.Stat(gray, mask).mean[0] if n else 0.0
    return n / (im.size[0] * im.size[1]), ImageStat.Stat(gray).stddev[0], lum


def _diff_pixels(a, b):
    from PIL import Image, ImageChops
    ia, ib = Image.open(io.BytesIO(a)).convert("RGB"), Image.open(io.BytesIO(b)).convert("RGB")
    d = ImageChops.difference(ia, ib).convert("L").point(lambda v: 255 if v > 16 else 0)
    return d.histogram()[255]


class _Browser:
    """Eine Chromium-Instanz mit einer Seite; alle Adressen unter http://aqua.test/ kommen aus served."""

    def __init__(self, pw):
        self.browser = pw.chromium.launch()
        self.page = self.browser.new_page(viewport={"width": SIZE, "height": SIZE})
        self.served = {}
        self.errors = []
        self.png = _png_for_route()
        self.page.on("console", lambda m: self.errors.append(m.text) if m.type == "error" else None)
        self.page.on("pageerror", lambda e: self.errors.append(str(e)))
        self.page.on("requestfailed", lambda r: self.errors.append(f"Anfrage fehlgeschlagen: {r.url}"))
        self.page.route("http://aqua.test/**", self._serve)

    def _serve(self, route):
        path = urllib.parse.urlparse(route.request.url).path
        if path in self.served:
            ctype, body = self.served[path]
        elif path.endswith(".svg"):
            ctype, body = "image/svg+xml", _SAMPLE_SVG
        elif path.endswith((".jpg", ".png")):
            ctype, body = "image/png", self.png
        elif path.endswith(".css"):
            ctype, body = "text/css", ""
        elif path.endswith(".js"):
            ctype, body = "text/javascript", ""
        elif path == "/favicon.ico":
            route.fulfill(status=204, body="")
            return
        else:
            route.fulfill(status=404, body="nicht gefunden")
            return
        route.fulfill(status=200, content_type=ctype, body=body)

    def open(self, path, ctype, body, size=(SIZE, SIZE), scheme="light"):
        self.served[path] = (ctype, body)
        self.errors = []
        self.page.set_viewport_size({"width": size[0], "height": size[1]})
        self.page.emulate_media(color_scheme=scheme)
        self.page.goto("http://aqua.test" + path)

    def svg_file(self, code, t=MAIN_T):
        """Lädt das SVG als eigenständige Datei; liefert (Infos, PNG, Fehler)."""
        self.open("/test.svg", "image/svg+xml", code)
        info = self.page.evaluate(_JS_INSPECT, t)
        return info, self.page.screenshot(), list(self.errors)

    def svg_inline(self, code, scheme):
        self.open("/inline.html", "text/html", _SCHEME_PAGE % (SIZE, SIZE, code), scheme=scheme)
        return self.page.screenshot(), list(self.errors)

    def close(self):
        self.browser.close()


def _contact_sheet(items, path, cell=112):
    from PIL import Image, ImageDraw
    cols = 16
    rows = (len(items) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * (cell + 6) + 6, rows * (cell + 20) + 6), "#d4d4d8")
    draw = ImageDraw.Draw(sheet)
    for i, (label, png) in enumerate(items):
        im = Image.open(io.BytesIO(png)).convert("RGB")
        im.thumbnail((cell, cell))
        x, y = 6 + (i % cols) * (cell + 6), 6 + (i // cols) * (cell + 20)
        draw.rectangle([x, y, x + cell - 1, y + cell - 1], fill="#ffffff")
        sheet.paste(im, (x + (cell - im.size[0]) // 2, y + (cell - im.size[1]) // 2))
        draw.text((x, y + cell + 3), label[:20], fill="#111111")
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    sheet.save(path)


def test_darstellung_im_browser():
    try:
        from playwright.sync_api import sync_playwright
        import PIL  # noqa: F401
    except ImportError as e:
        raise AssertionError(f"Playwright und Pillow werden für den Darstellungstest benötigt: {e}")

    svg_items = {}                       # Code -> erste Fundstelle (für Kontaktbogen nur Deutsch)
    for t, lang, part, code in _code_blocks("svg"):
        svg_items.setdefault(code, (t, lang, part))
    for t, lang, part, code in _code_blocks("css"):
        for svg in _css_data_svgs(code):
            svg_items.setdefault(svg, (t, lang, part + "-datauri"))
    sheet = []
    n_anim = n_scheme = n_html = n_js = n_bug = 0
    with sync_playwright() as pw:
        b = _Browser(pw)
        try:
            # ---------------------------------------------------------------- jedes SVG als eigene Datei
            for code, (t, lang, part) in svg_items.items():
                where = (t.id, lang, part)
                info, png, errors = b.svg_file(code)
                assert info["isSvg"], (where, "kein SVG-Dokument")
                assert not errors, (where, errors)
                ink, std, _ = _ink(png)
                assert ink >= 0.004 and std > 2, (where, "Darstellung leer", round(ink, 4), round(std, 2))
                assert ink <= 0.999 or std > 8, (where, "Fläche einfarbig")
                bx, by, bw, bh = info["bbox"]
                vx, vy, vw, vh = info["vb"]
                fx = (min(bx + bw, vx + vw) - max(bx, vx)) / bw if bw else float(vx <= bx <= vx + vw)
                fy = (min(by + bh, vy + vh) - max(by, vy)) / bh if bh else float(vy <= by <= vy + vh)
                assert max(fx, 0) * max(fy, 0) >= 0.9, (where, "Inhalt außerhalb der viewBox", info["bbox"], info["vb"])
                assert max(bw / vw, bh / vh) >= 0.25, (where, "Inhalt winzig im Verhältnis zur viewBox")
                animated = "<animate" in code or "@keyframes" in code
                if animated:    # gedrehte Begrenzungsboxen wären zu groß: Lage der Formen ohne Animation prüfen
                    info = b.svg_file(code, 0)[0]
                assert not info["outside"], (where, "Form außerhalb der Zeichenfläche", info["outside"][:3])
                assert not info["overflow"], (where, "Text passt nicht auf seinen textPath", info["overflow"])
                if lang == "de" or code.replace("«", "") not in svg_items:
                    sheet.append((t.id + ("" if part == "antwort" else "+"), png))
                # Animationen müssen sich bewegen
                if animated:
                    n_anim += 1
                    frames = [b.svg_file(code, tt)[1] for tt in ANIM_T]
                    moved = max(_diff_pixels(frames[i], frames[j]) for i in range(3) for j in range(i + 1, 3))
                    assert moved > 50, (where, "Animation verändert sich nicht", moved)
                # currentColor: in hellem und dunklem Schema erkennbar, folgt der Textfarbe
                if "currentColor" in code:
                    n_scheme += 1
                    light, e1 = b.svg_inline(code, "light")
                    dark, e2 = b.svg_inline(code, "dark")
                    assert not e1 and not e2, (where, e1 + e2)
                    ink_l, _, lum_l = _ink(light, (255, 255, 255))
                    ink_d, _, lum_d = _ink(dark, (17, 24, 39))
                    assert ink_l >= 0.004 and ink_d >= 0.004, (where, "im Farbschema nicht erkennbar", ink_l, ink_d)
                    assert lum_d > lum_l + 80, (where, "currentColor folgt der Textfarbe nicht", lum_l, lum_d)
            # ---------------------------------------------------------------- Fehlersuche: Fehler ist echt
            for t in _tasks():
                if t.kind != "fehler" or t.bug not in ("leer", "anders") or not t.bug_code[0].startswith("<svg"):
                    continue
                n_bug += 1
                info, png, _ = b.svg_file(t.bug_code[0])
                assert info["isSvg"], t.id
                ink, _, _ = _ink(png)
                if t.bug == "leer":
                    assert ink < 0.0005, (t.id, "fehlerhafter Code zeigt doch etwas", ink)
                else:
                    fixed = _BLOCK.findall(t.answer("de"))[0][1]
                    assert _diff_pixels(png, b.svg_file(fixed)[1]) > 100, (t.id, "Fehler sieht aus wie Lösung")
            # ---------------------------------------------------------------- HTML-Blöcke als Seiten
            seen = set()
            html_items = []
            for t, lang, part, a in _answers():
                blocks = _BLOCK.findall(a)
                css = "\n".join(c for tag, c in blocks if tag == "css")   # CSS derselben Antwort gehört dazu
                html_items += [(t, lang, part, c, css) for tag, c in blocks if tag == "html"]
            for t, lang, part, code, css in html_items:
                if code in seen:
                    continue
                seen.add(code)
                where = (t.id, lang, part)
                page = code if code.startswith("<!DOCTYPE html>") else (
                    f'<!DOCTYPE html><html lang="{lang}"><head><meta charset="utf-8"><title>Test</title>'
                    f'<style>{css}</style></head><body>{code}</body></html>')
                b.open("/page.html", "text/html", page, size=(480, 360))
                state = b.page.evaluate("""() => ({
                  imgs: [...document.images].map(i => i.complete && i.naturalWidth > 0),
                  svgs: [...document.querySelectorAll("svg")].filter(s => getComputedStyle(s).display !== "none")
                         .map(s => { const r = s.getBoundingClientRect(); return r.width > 0 && r.height > 0; }),
                })""")
                assert not b.errors, (where, b.errors)
                assert all(state["imgs"]), (where, "Bild nicht geladen")
                assert all(state["svgs"]), (where, "SVG ohne Größe")
                png = b.page.screenshot()
                assert _ink(png)[0] * 480 * 360 >= 30, (where, "Seite leer")
                hover = re.search(r"([.#]?[A-Za-z][\w-]*(?:\.[\w-]+)*):hover", code)
                if hover:
                    b.page.hover(hover.group(1))
                    b.page.wait_for_timeout(400)
                    assert _diff_pixels(png, b.page.screenshot()) > 20, (where, ":hover ohne sichtbare Wirkung")
                if lang == "de":
                    sheet.append((t.id + " (html)", png))
                n_html += 1
            # ---------------------------------------------------------------- JavaScript im Browser
            for t, lang, part, code in _code_blocks("javascript"):
                page = f'<!DOCTYPE html><html><head><meta charset="utf-8"></head><body><script>{code}</script></body></html>'
                b.open("/script.html", "text/html", page, size=(480, 360))
                assert not b.errors, (t.id, b.errors)
                ok = b.page.evaluate("""() => [...document.querySelectorAll("svg")].some(s =>
                    s.namespaceURI === "http://www.w3.org/2000/svg" && s.children.length > 0 &&
                    s.getBoundingClientRect().width > 0 && s.firstElementChild.getBBox().width > 0)""")
                assert ok, (t.id, "JavaScript erzeugt kein sichtbares SVG")
                if lang == "de":
                    sheet.append((t.id + " (js)", b.page.screenshot()))
                n_js += 1
        finally:
            b.close()
    _contact_sheet(sheet, SHEET)
    print(f"  {len(svg_items)} verschiedene SVGs gerendert (längere Seite {SIZE} px), {n_anim} Animationen bewegt, "
          f"{n_scheme} mit currentColor in hell/dunkel geprüft, {n_bug} Fehlerbeispiele bestätigt, "
          f"{n_html} HTML-Seiten, {n_js} JavaScript-Blöcke")
    print(f"  Kontaktbogen: {SHEET}")


if __name__ == "__main__":
    failed = 0
    for name, fn in list(globals().items()):
        if name.startswith("test_") and callable(fn):
            try:
                fn()
                print("ok", name, flush=True)
            except Exception as e:  # noqa: BLE001
                failed += 1
                import traceback
                traceback.print_exc()
                print("FEHLER", name, e, flush=True)
    print("alle Tests bestanden" if not failed else f"{failed} Test(s) fehlgeschlagen")
    sys.exit(1 if failed else 0)
