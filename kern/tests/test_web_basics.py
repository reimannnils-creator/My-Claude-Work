"""Tests für kern.web_basics: Anzahl und Aufbau der Aufgaben, Pflichtaufgaben, keine doppelten
Fragen, gültiges HTML (ausgeglichene Tags, vollständige Seiten mit DOCTYPE, lang und charset),
gültiges CSS (Klammern, Deklarationen, bekannte Eigenschaften), JavaScript (node --check für
jeden Block und jedes <script>), erwartete Ausgaben der reinen JS-Beispiele und web_conversations().

Ausführen:  python3 tests/test_web_basics.py        (oder: pytest tests/test_web_basics.py)
Benötigt node (v18 oder neuer) im PATH.
"""
import os
import re
import shutil
import subprocess
import sys
import tempfile
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from kern import web_basics as wb  # noqa: E402

LANGS = ("de", "en")
CODE_LANGS = {"html", "css", "javascript"}
_FENCE = re.compile(r"```([^\n`]*)\n(.*?)\n```", re.S)
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}
ALLOWED_HOSTS = {"example.com", "jsonplaceholder.typicode.com"}
NODE = shutil.which("node")

_CACHE = {}


def _tasks():
    if "tasks" not in _CACHE:
        _CACHE["tasks"] = wb.all_tasks()
    return _CACHE["tasks"]


def _messages():
    """Alle Antworttexte: (Aufgabe, Sprache, Text, ist_nachfrage)."""
    out = []
    for t in _tasks():
        for lang in LANGS:
            out.append((t, lang, t["answer"][lang], False))
            for _, a in t["followups"][lang]:
                out.append((t, lang, a, True))
    return out


def _blocks(text):
    return [(m.group(1).strip(), m.group(2)) for m in _FENCE.finditer(text)]


# ============================================================================ HTML-Prüfung
class _Html(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack, self.errors, self.ids, self.label_for = [], [], [], set()
        self.fields, self.scripts, self.styles, self.imgs = [], [], [], []
        self._raw = None

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if "id" in a:
            self.ids.append(a["id"])
        if tag == "label" and a.get("for"):
            self.label_for.add(a["for"])
        if tag == "img":
            self.imgs.append(a)
        if tag in ("input", "select", "textarea"):
            typ = (a.get("type") or "text").lower()
            if typ not in ("hidden", "submit", "button", "reset", "image"):
                self.fields.append((tag, a, "label" in self.stack))
        if tag in ("script", "style"):
            self._raw = (tag, a, [])
        if tag not in VOID:
            self.stack.append(tag)

    def handle_startendtag(self, tag, attrs):
        a = dict(attrs)
        if "id" in a:
            self.ids.append(a["id"])
        if tag == "img":
            self.imgs.append(a)
        if tag in ("input", "select", "textarea"):
            typ = (a.get("type") or "text").lower()
            if typ not in ("hidden", "submit", "button", "reset", "image"):
                self.fields.append((tag, a, "label" in self.stack))

    def handle_data(self, data):
        if self._raw is not None:
            self._raw[2].append(data)

    def handle_endtag(self, tag):
        if tag in VOID:
            self.errors.append(f"schließendes Tag für void-Element </{tag}>")
            return
        if self._raw is not None and tag == self._raw[0]:
            kind, attrs, parts = self._raw
            (self.scripts if kind == "script" else self.styles).append((attrs, "".join(parts)))
            self._raw = None
        if not self.stack:
            self.errors.append(f"</{tag}> ohne öffnendes Tag")
        elif self.stack[-1] != tag:
            self.errors.append(f"</{tag}> schließt <{self.stack[-1]}>")
            if tag in self.stack:
                while self.stack and self.stack.pop() != tag:
                    pass
        else:
            self.stack.pop()


def _parse_html(code):
    p = _Html()
    p.feed(code)
    p.close()
    if p.stack:
        p.errors.append(f"nicht geschlossen: {p.stack}")
    return p


def _check_html(code, lang, where):
    p = _parse_html(code)
    assert not p.errors, (where, p.errors, code[:300])
    if "<html" in code:  # vollständige Seite
        assert code.startswith("<!DOCTYPE html>"), (where, "DOCTYPE fehlt")
        assert f'<html lang="{lang}">' in code, (where, "lang fehlt oder falsch")
        assert '<meta charset="utf-8">' in code, (where, "meta charset fehlt")
        assert '<meta name="viewport" content="width=device-width, initial-scale=1">' in code, (where, "viewport fehlt")
        assert re.search(r"<title>[^<]+</title>", code), (where, "title fehlt")
        assert "<body>" in code and "<head>" in code, where
    dup = [k for k, v in Counter(p.ids).items() if v > 1]
    assert not dup, (where, "doppelte ids", dup)
    for a in p.imgs:
        assert "alt" in a, (where, "img ohne alt", a)
        assert a.get("src"), (where, "img ohne src", a)
    for tag, a, wrapped in p.fields:
        ok = wrapped or a.get("aria-label") or a.get("aria-labelledby") or (a.get("id") in p.label_for)
        assert ok, (where, f"<{tag}> ohne Label", a)
    return p


# ============================================================================ CSS-Prüfung
CSS_PROPS = set("""
align-content align-items align-self animation animation-delay animation-direction animation-duration
animation-fill-mode animation-iteration-count animation-name animation-timing-function aspect-ratio background
background-color background-image background-position background-repeat background-size border border-bottom
border-bottom-color border-collapse border-color border-left border-radius border-right border-spacing border-style
border-top border-top-color border-width bottom box-shadow box-sizing clip-path color color-scheme column-count
column-gap column-rule columns content cursor display flex flex-basis flex-direction flex-grow flex-shrink flex-wrap
font font-display font-family font-size font-style font-weight gap grid-area grid-column grid-row
grid-template-areas grid-template-columns grid-template-rows height inset justify-content justify-items left
letter-spacing line-height list-style margin margin-bottom margin-inline margin-left margin-right margin-top
max-height max-width min-height min-width object-fit opacity outline outline-offset overflow overflow-x overflow-y
padding padding-bottom padding-inline padding-left padding-right padding-top place-items pointer-events position
right row-gap scroll-behavior scroll-margin-top scroll-snap-align scroll-snap-type src text-align text-decoration
text-decoration-thickness text-overflow text-transform text-underline-offset top transform transform-origin
transition transition-duration user-select vertical-align visibility white-space width z-index
-webkit-box-orient -webkit-line-clamp
""".split())
_CSS_COMMENT = re.compile(r"/\*.*?\*/", re.S)
_CSS_STRING = re.compile(r"\"[^\"\n]*\"|'[^'\n]*'")
_HEX = re.compile(r"#([0-9a-zA-Z]+)\b")


def _check_css(code, where):
    assert "//" not in _CSS_STRING.sub('""', _CSS_COMMENT.sub("", code)), (where, "// ist kein CSS-Kommentar")
    src = _CSS_STRING.sub('""', _CSS_COMMENT.sub(" ", code))
    assert "/*" not in src and "*/" not in src, (where, "Kommentar nicht geschlossen")
    depth, stack = 0, []  # stack: [start, hat_kinder]
    top_level = []
    last = 0
    for i, ch in enumerate(src):
        if ch == "{":
            if stack:
                stack[-1][1] = True
            else:
                top_level.append(src[last:i])
            stack.append([i, False])
            depth += 1
        elif ch == "}":
            assert stack, (where, "} ohne {")
            start, has_children = stack.pop()
            depth -= 1
            if not stack:
                last = i + 1
            if not has_children:
                body = src[start + 1:i]
                for decl in body.split(";"):
                    decl = decl.strip()
                    if not decl:
                        continue
                    m = re.fullmatch(r"(--[\w-]+|-?[a-z][a-z-]*)\s*:\s*(\S.*)", decl, re.S)
                    assert m, (where, "ungültige Deklaration", decl)
                    prop, value = m.group(1), m.group(2)
                    assert prop.startswith("--") or prop in CSS_PROPS, (where, "unbekannte Eigenschaft", prop)
                    assert value.count("(") == value.count(")"), (where, "Klammern", decl)
                    for h in _HEX.findall(value):
                        assert re.fullmatch(r"[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8}", h), (
                            where, "ungültige Farbe", h)
    assert depth == 0 and not stack, (where, "Klammern nicht ausgeglichen")
    assert not src[last:].strip(), (where, "Text nach der letzten Regel", src[last:][:80])
    for sel in top_level:
        assert sel.strip(), (where, "Regel ohne Selektor")


# ============================================================================ JavaScript-Prüfung
_IS_MODULE = re.compile(r"^\s*(import|export)\s", re.M)
_PRELUDE = (
    'const __inspect = require("node:util").inspect;\n'
    'const __fmt = (a) => (typeof a === "string" ? a : __inspect(a, { breakLength: Infinity, depth: 6 }));\n'
    'console.log = (...args) => process.stdout.write(args.map(__fmt).join(" ") + "\\n");\n'
    "console.error = console.log;\n"
)
_LOG_COMMENT = re.compile(r"console\.(?:log|error)\(.*\);\s*//\s?(.*)$")


def _node(args, code, suffix, tmp):
    fd, path = tempfile.mkstemp(suffix=suffix, dir=tmp)
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        f.write(code)
    try:
        r = subprocess.run([NODE, *args, path], capture_output=True, text=True, timeout=20)
        return r.returncode, r.stdout, r.stderr
    finally:
        os.unlink(path)


def _all_js():
    """Alle JS-Codes (Blöcke + <script>-Inhalte) mit Herkunft; doppelte Codes nur einmal."""
    seen = {}
    for t, lang, text, _ in _messages():
        for code_lang, code in _blocks(text):
            if code_lang == "javascript":
                seen.setdefault(code, (f"{t['id']}/{lang}", bool(_IS_MODULE.search(code))))
            elif code_lang == "html":
                for attrs, script in _parse_html(code).scripts:
                    if attrs.get("src"):
                        assert not script.strip(), (t["id"], "script mit src und Inhalt")
                        continue
                    seen.setdefault(script, (f"{t['id']}/{lang} <script>", attrs.get("type") == "module"))
    return seen


def _norm(s):
    return re.sub(r"\s+", "", s).replace("'", '"')


# ============================================================================ Tests
def test_anzahl_und_aufbau():
    tasks = _tasks()
    counts = wb.task_counts()
    print(f"  Aufgaben: {len(tasks)}  {counts}")
    assert len(tasks) >= 150, len(tasks)
    assert counts["html"] >= 45 and counts["css"] >= 45 and counts["js"] >= 45 and counts["combo"] >= 8, counts
    ids = [t["id"] for t in tasks]
    assert len(set(ids)) == len(ids), [k for k, v in Counter(ids).items() if v > 1]
    for t in tasks:
        assert t["kind"] in wb.KINDS, t["id"]
        for lang in LANGS:
            qs = t["questions"][lang]
            assert 3 <= len(qs) <= 5, (t["id"], lang, len(qs))
            assert all(q.strip() == q and len(q) >= 8 for q in qs), (t["id"], qs)
            assert t["answer"][lang].strip(), t["id"]
        if t["kind"] == "combo":
            langs = {b[0] for b in t["blocks"]["de"]}
            assert langs == {"html"}, t["id"]
            page = t["blocks"]["de"][0][1]
            assert "<style>" in page and "<script>" in page, (t["id"], "kombinierte Seite braucht style und script")


def test_keine_doppelten_fragen():
    seen = {}
    for t in _tasks():
        for lang in LANGS:
            for q in t["questions"][lang]:
                key = re.sub(r"[\W_]+", " ", q.lower()).strip()
                assert key not in seen, (q, t["id"], seen.get(key))
                seen[key] = t["id"]
    print(f"  {len(seen)} verschiedene Fragen")


def test_platzhalter_aufgeloest():
    for t, lang, text, _ in _messages():
        assert "⟦" not in text and "⟧" not in text, (t["id"], lang)
    for t in _tasks():
        for lang in LANGS:
            for q in t["questions"][lang]:
                assert "⟦" not in q and "⟧" not in q, (t["id"], q)
            for qs, _ in t["followups"][lang]:
                assert all("⟦" not in q for q in qs), t["id"]


def test_antwortformat():
    for t, lang, text, is_follow in _messages():
        fences = text.count("```")
        assert fences % 2 == 0, (t["id"], lang, "ungerade Anzahl ```")
        blocks = _blocks(text)
        assert len(blocks) * 2 == fences, (t["id"], lang, "Codeblock ohne Sprachangabe oder falsch geschlossen")
        for code_lang, code in blocks:
            assert code_lang in CODE_LANGS, (t["id"], code_lang)
            assert code.strip() and "\t" not in code, (t["id"], "leerer Block oder Tabulator")
        if is_follow:
            continue
        assert blocks, (t["id"], lang, "Antwort ohne Code")
        assert text.startswith("```") or re.match(r"[^\n]+:\n\n```", text), (t["id"], "Antwort beginnt nicht mit Code")
        tail = text[text.rindex("```") + 3:].strip()
        prose = re.sub(r"`[^`]*`", "X", tail)
        sentences = len(re.findall(r"(?<!\d)[.!?](?=\s|$)", prose))
        assert 1 <= sentences <= 3, (t["id"], lang, sentences, tail)
        assert not re.search(r"\b(z\. ?B\.|bzw\.|usw\.|e\.g\.|i\.e\.)", prose), (t["id"], "Abkürzung")


def test_sprache_der_texte():
    try:
        from kern.sft_data import guess_lang
    except Exception as e:  # noqa: BLE001
        print(f"  übersprungen (kern.sft_data nicht importierbar: {e})")
        return
    for t in _tasks():
        for lang in LANGS:
            for q in t["questions"][lang]:
                g = guess_lang(q, min_words=3)
                assert g in (lang, "unknown"), (t["id"], lang, q, g)
            tail = t["answer"][lang][t["answer"][lang].rindex("```") + 3:]
            g = guess_lang(re.sub(r"`[^`]*`", " ", tail), min_words=3)
            assert g in (lang, "unknown"), (t["id"], lang, g, tail)


def test_html_bloecke():
    n = 0
    for t, lang, text, is_follow in _messages():
        main_ids = set()
        if is_follow:
            for code_lang, code in _blocks(t["answer"][lang]):
                if code_lang == "html":
                    main_ids |= set(_parse_html(code).ids)
        html_ids, js_codes = set(), []
        for i, (code_lang, code) in enumerate(_blocks(text)):
            where = f"{t['id']}/{lang}{'/nachfrage' if is_follow else ''}#{i}"
            if code_lang == "html":
                p = _check_html(code, lang, where)
                html_ids |= set(p.ids)
                for _, css in p.styles:
                    _check_css(css, where + " <style>")
                js_codes += [s for a, s in p.scripts if not a.get("src")]
                n += 1
            elif code_lang == "javascript":
                js_codes.append(code)
        if html_ids:  # Selektoren im JS müssen zu den ids im HTML passen
            known = html_ids | main_ids
            for js in js_codes:
                refs = re.findall(r"querySelector(?:All)?\(\s*[\"'`]#([\w-]+)[\"'`]\s*\)", js)
                refs += re.findall(r"getElementById\(\s*[\"'`]([\w-]+)[\"'`]\s*\)", js)
                missing = [r for r in refs if r not in known]
                assert not missing, (t["id"], lang, "ids fehlen im HTML", missing)
    print(f"  {n} HTML-Blöcke geprüft")


def test_css_bloecke():
    n = 0
    for t, lang, text, is_follow in _messages():
        for i, (code_lang, code) in enumerate(_blocks(text)):
            if code_lang == "css":
                _check_css(code, f"{t['id']}/{lang}#{i}")
                n += 1
    print(f"  {n} CSS-Blöcke geprüft")


def test_keine_externen_ressourcen():
    for t, lang, text, _ in _messages():
        for code_lang, code in _blocks(text):
            assert "cdn" not in code.lower(), (t["id"], "CDN")
            for host in re.findall(r"https?://([\w.-]+)", code):
                assert host in ALLOWED_HOSTS, (t["id"], host)
            assert not re.search(r"<(script|link)[^>]+(src|href)=\"https?:", code), (t["id"], "externe Datei")


def test_js_node_check():
    assert NODE, "node nicht gefunden"
    codes = _all_js()
    with tempfile.TemporaryDirectory() as tmp, ThreadPoolExecutor(8) as ex:
        results = list(ex.map(lambda item: (item, _node(["--check"], item[0], ".mjs" if item[1][1] else ".js", tmp)),
                              codes.items()))
    bad = [(where, err.strip()[:500]) for (code, (where, _)), (rc, _, err) in results if rc != 0]
    assert not bad, bad
    print(f"  {len(codes)} JavaScript-Codes mit node --check geprüft")


def test_js_ausgaben():
    assert NODE, "node nicht gefunden"
    jobs = []
    for t in _tasks():
        if t["ctx"] != "node":
            continue
        for lang in LANGS:
            js = [c for cl, c in t["blocks"][lang] if cl == "javascript"]
            assert len(js) == 1, (t["id"], "reine JS-Aufgabe braucht genau einen Block")
            jobs.append((t, lang, js[0]))
    assert len(jobs) >= 40, len(jobs)

    with tempfile.TemporaryDirectory() as tmp, ThreadPoolExecutor(8) as ex:
        results = list(ex.map(lambda j: _node([], _PRELUDE + j[2], ".js", tmp), jobs))
    checked = 0
    for (t, lang, code), (rc, out, err) in zip(jobs, results):
        where = f"{t['id']}/{lang}"
        assert rc == 0 and not err.strip(), (where, rc, err[:500])
        run = t["run"][lang]
        lines = out.rstrip("\n").split("\n") if out.strip() else []
        if run is True:
            expected = [m.group(1) for ln in code.split("\n") if (m := _LOG_COMMENT.search(ln))]
            assert expected, (where, "keine Ausgabe-Kommentare")
            assert len(expected) == len(lines), (where, expected, lines)
            for e, got in zip(expected, lines):
                assert _norm(e) == _norm(got), (where, "Kommentar", e, "Ausgabe", got)
            checked += 1
        elif isinstance(run, str):
            assert _norm(run) == _norm(out), (where, run, out)
            checked += 1
    print(f"  {len(jobs)} JS-Beispiele ausgeführt, {checked} Ausgaben verglichen")


REQUIRED = {
    "html_page_h1": ("Erstelle eine einfache HTML-Seite mit einer Überschrift.", ["<h1>", "<!DOCTYPE html>"]),
    "html_page_h1_p": ("Erstelle eine einfache HTML-Seite mit Überschrift und Absatz.", ["<h1>", "<p>"]),
    "css_button_blue": ("Erstelle einen Button mit blauem Hintergrund und runden Ecken.",
                        ["<button", "background-color: #2563eb", "border-radius"]),
    "css_center": ("Wie zentriere ich ein Element horizontal und vertikal?",
                   ["display: flex", "justify-content: center", "align-items: center", "display: grid",
                    "place-items: center"]),
    "js_reverse_array": ("Wie drehe ich ein Array in JavaScript um?", ["[...numbers].reverse()", "toReversed"]),
    "html_form_contact": (None, ["<form", "<label for=", "<input", "<button type=\"submit\""]),
    "html_table": (None, ["<table>", "<th scope=\"col\">", "<td>"]),
    "html_ul": (None, ["<ul>", "<li>"]),
    "html_ol": (None, ["<ol>"]),
    "html_link": (None, ["<a href="]),
    "html_img": (None, ["<img", "alt="]),
    "html_nav": (None, ["<nav", "aria-current"]),
    "css_navbar": (None, ["display: flex", "list-style: none"]),
    "css_responsive_grid": (None, ["auto-fit", "minmax("]),
    "css_media_query": (None, ["@media (min-width:"]),
    "css_dark_mode": (None, ["prefers-color-scheme: dark", "var(--bg)"]),
    "js_counter": (None, ["addEventListener(\"click\"", "count++"]),
    "combo_todo": (None, ["localStorage", "<style>", "<script>", "<form"]),
    "js_fetch_json": (None, ["async function", "await fetch(", "response.ok", "catch (error)"]),
    "js_validation": (None, ["validity", "preventDefault"]),
    "js_debounce": (None, ["clearTimeout", "setTimeout"]),
    "js_countdown": (None, ["setInterval", "clearInterval"]),
    "js_clock": (None, ["toLocaleTimeString", "setInterval"]),
    "js_click": (None, ["addEventListener(\"click\"", "querySelector"]),
    "js_toggle_class": (None, ["classList.toggle"]),
}


def test_pflichtaufgaben():
    by_id = {t["id"]: t for t in _tasks()}
    for tid, (question, needles) in REQUIRED.items():
        assert tid in by_id, tid
        t = by_id[tid]
        if question:
            assert question in t["questions"]["de"], (tid, question)
        for lang in LANGS:
            for needle in needles:
                assert needle in t["answer"][lang], (tid, lang, needle)
    # kurze, saubere Seite ohne Abschweifen
    for lang in LANGS:
        a = by_id["html_page_h1"]["answer"][lang]
        code = _blocks(a)[0][1]
        assert code.count("\n") + 1 <= 12 and code.count("<h1>") == 1, a
        assert not re.search(r"(?i)behinderung|disabilit|barriere|accessib", a), a
    de = by_id["js_reverse_array"]["answer"]["de"]
    en = by_id["js_reverse_array"]["answer"]["en"]
    assert "ändert das Original" in de and "changes the original" in en
    assert "Mit Flexbox:" in by_id["css_center"]["answer"]["de"] and "With Grid:" in by_id["css_center"]["answer"]["en"]


def test_web_conversations():
    convs = wb.web_conversations(500, seed=0)
    assert len(convs) == 500
    assert convs == wb.web_conversations(500, seed=0), "nicht deterministisch"
    assert convs != wb.web_conversations(500, seed=1)
    answers = {t["answer"][lang] for t in _tasks() for lang in LANGS}
    follow = {a for t in _tasks() for lang in LANGS for _, a in t["followups"][lang]}
    try:
        from kern.sft_data import clean_messages
    except Exception:  # noqa: BLE001
        clean_messages = None
    n_de = n_follow = 0
    used = set()
    for c in convs:
        assert set(c) == {"messages", "source", "lang"} and c["source"] == "web_basics", c.keys()
        assert c["lang"] in LANGS
        msgs = c["messages"]
        assert len(msgs) in (2, 4), len(msgs)
        for i, m in enumerate(msgs):
            assert set(m) == {"role", "content"} and m["role"] == ("user" if i % 2 == 0 else "assistant"), m
            assert isinstance(m["content"], str) and m["content"].strip(), m
        assert msgs[1]["content"] in answers
        used.add(msgs[1]["content"])
        if len(msgs) == 4:
            n_follow += 1
            assert msgs[3]["content"] in follow, msgs[3]["content"][:200]
        n_de += c["lang"] == "de"
        if clean_messages is not None:
            assert clean_messages(msgs) == msgs
    print(f"  Deutsch: {n_de / 5:.1f} %, mit Nachfrage: {n_follow / 5:.1f} %, {len(used)} verschiedene Antworten")
    assert 0.45 <= n_de / 500 <= 0.65, n_de
    assert 0.04 <= n_follow / 500 <= 0.18, n_follow
    assert len({c["messages"][1]["content"] for c in convs}) >= 0.8 * len(_tasks())
    assert not wb.web_conversations(0)
    assert all(c["lang"] == "en" for c in wb.web_conversations(50, seed=3, de_share=0.0))


if __name__ == "__main__":
    import time
    names = [k for k in sorted(globals()) if k.startswith("test_")]
    if len(sys.argv) > 1:
        names = [n for n in names if any(a in n for a in sys.argv[1:])]
    failed = 0
    for n in names:
        t0 = time.time()
        try:
            globals()[n]()
            print(f"OK    {n} ({time.time() - t0:.1f}s)", flush=True)
        except Exception as e:  # noqa: BLE001
            failed += 1
            import traceback
            traceback.print_exc()
            print(f"FEHLER {n}: {e!r}"[:2000], flush=True)
    print(f"\n{len(names) - failed}/{len(names)} Tests bestanden")
    sys.exit(1 if failed else 0)
