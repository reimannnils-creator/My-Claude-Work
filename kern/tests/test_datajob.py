"""Tests für die Datenjob-Bausteine (kern.datajob) - ohne Internet.

Prüft Lizenzfilter, Sprachfilter mit Abbruch am Sprachende und das Überspringen schon
verwendeter Dateianfänge, die Zeilenzerlegung, den wiederaufnehmenden HTTP-Strom gegen einen
lokalen Server (429, 503, abgerissene Verbindung, Server ohne Range), die SVG-Erzeugung aus
Iconify-Sets und OpenClipart sowie einen ganzen Planlauf (Shards, laufendes Manifest,
Zeitbudget, Obergrenzen, Prüfbericht) mit dem echten Tokenizer.

Ausführen:  cd kern && python3 tests/test_datajob.py
"""
import gzip
import http.server
import io
import json
import os
import shutil
import sys
import tempfile
import threading
import time
from collections import Counter
from xml.etree import ElementTree

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
os.environ["no_proxy"] = os.environ["NO_PROXY"] = "127.0.0.1,localhost"

import numpy as np  # noqa: E402

from kern import datajob as dj  # noqa: E402

TOK = os.path.join(ROOT, "kern", "assets", "tokenizer.json")
dj.LOG = lambda *a, **k: None  # Testausgabe ruhig halten


# ---------------------------------------------------------------------------- Lizenzen
def test_licenses():
    P = dj.PERMISSIVE
    assert dj.license_ok("MIT", P)
    assert dj.license_ok("BSD-2-Clause,MIT", P)
    assert dj.license_ok(["Apache-2.0", "MIT"], P)
    assert not dj.license_ok("MIT,GPL-3.0-only", P)  # alle erkannten Lizenzen müssen passen
    assert dj.license_ok("MIT OR GPL-2.0", P)  # Alternative genügt
    assert dj.license_ok("Apache-2.0 WITH LLVM-exception", P)
    assert not dj.license_ok("", P) and not dj.license_ok(None, P) and not dj.license_ok([], P)
    assert not dj.license_ok("LPPL-1.3c", P) and not dj.license_ok("CC-BY-NC-4.0", ["CC-BY-*"])
    se = "Creative Commons - Attribution Share-Alike - https://creativecommons.org/licenses/by-sa/3.0/"
    assert dj.license_ids(se) == [["CC-BY-SA-3.0"]]
    assert dj.license_ok(se, dj.CC_BY_SA) and not dj.license_ok(se, P)
    assert dj.license_ok("https://creativecommons.org/licenses/by/4.0/", dj.CC_BY_SA)
    assert not dj.license_ok("https://creativecommons.org/licenses/by-nc-sa/4.0/", dj.CC_BY_SA)
    assert not dj.license_ok("https://creativecommons.org/licenses/by-nd/4.0/", ["CC-BY-*"])
    assert dj.license_ids("https://creativecommons.org/publicdomain/zero/1.0/") == [["CC0-1.0"]]


# ---------------------------------------------------------------------------- JSONL-Filter
def _doc(lang, text, lic="MIT"):
    meta = {"gha_language": lang, "language": lang, "license": lic}
    return json.dumps({"id": 1, "metadata": meta, "text": text}).encode()


def test_jsonl_language_license_skip():
    lines = [_doc("Rust", "fn main() {}"), _doc("Shell", "echo 1"), _doc("Shell", "echo 22", "GPL-3.0"),
             _doc("Shell", ""), b"{kaputt", _doc("Shell", "ls -la"), _doc("SQL", "SELECT 1;"), _doc("Shell", "spät")]
    st = Counter()
    out = list(dj.jsonl_texts(lines, st, ["Shell"], True, dj.PERMISSIVE))
    assert out == ["echo 1", "ls -la"], out
    assert st["lizenz_abgelehnt"] == 1 and st["leer"] == 1 and st["json_fehler"] == 1 and st["sprachende"] == 1
    assert st["zeilen"] == 7, st  # nach SQL wird nicht weitergelesen
    # ohne stop_on_leave kommt auch das späte Dokument
    assert list(dj.jsonl_texts(lines, Counter(), ["Shell"], False, dj.PERMISSIVE))[-1] == "spät"
    # skip_chars wie der alte Job: Dokument i wird übersprungen, solange die Summe davor < Grenze ist
    texts = ["aaaa", "bbbb", "cccc", "dddd"]
    lines = [_doc("Python", t) for t in texts]
    assert list(dj.jsonl_texts(lines, Counter(), ["Python"], skip_chars=5)) == ["cccc", "dddd"]
    assert list(dj.jsonl_texts(lines, Counter(), ["Python"], skip_chars=4)) == ["bbbb", "cccc", "dddd"]
    # "language" im Text darf den Filter nicht täuschen (Anführungszeichen sind im JSON-String maskiert)
    tricky = json.dumps({"metadata": {"language": "Rust", "license": "MIT"}, "text": '"language": "Shell"'}).encode()
    assert list(dj.jsonl_texts([tricky], Counter(), ["Shell"])) == []
    # gha_language allein zählt nicht
    only_gha = json.dumps({"metadata": {"gha_language": "Shell", "language": "Rust"}, "text": "x"}).encode()
    assert list(dj.jsonl_texts([only_gha], Counter(), ["Shell"])) == []
    # Stack Exchange: Datum der Frage vor dem Stichtag; alle Beitragslizenzen müssen passen
    by_sa = "Creative Commons - Attribution Share-Alike - https://creativecommons.org/licenses/by-sa/{}/"

    def se(created, text, extra=()):
        meta = {"license": by_sa.format("3.0"), "all_licenses": [by_sa.format("2.5"), *extra]}
        return json.dumps({"created": created, "metadata": meta, "text": text}).encode()
    se_lines = [se("2015-03-01T10:00:00", "alt"), se("2022-11-30T23:59:59", "knapp"), se("2022-12-01T00:00:00", "neu"),
                se("", "ohne Datum"),
                se("2016-01-01T00:00:00", "nc", ["https://creativecommons.org/licenses/by-nc-sa/4.0/"]),
                se("2017-01-01T00:00:00", "teils ohne Angabe", ["None"])]
    st = Counter()
    assert list(dj.jsonl_texts(se_lines, st, licenses=dj.CC_BY_SA, max_created="2022-12-01")) == [
        "alt", "knapp", "teils ohne Angabe"]
    assert st["zu_neu"] == 2 and st["lizenz_abgelehnt"] == 1, st
    # eigener Dokumentfilter: Grund wird gezählt
    st = Counter()
    keep = list(dj.jsonl_texts(se_lines[:2], st, doc_filter=lambda d, t: "weg" if t == "alt" else None))
    assert keep == ["knapp"] and st["weg"] == 1


# ---------------------------------------------------------------------------- Benchmark-Schutz, Python 3
# Aufgaben im Format von HumanEval bzw. MBPP (erfunden, damit keine Benchmark-Inhalte im Repo stehen)
_HE = [{"task_id": "X/0", "entry_point": "count_close_pairs",
        "prompt": 'from typing import List\n\n\ndef count_close_pairs(values: List[float], limit: float) -> int:\n'
                  '    """ Count the pairs of values in the list that are closer to each other than limit.\n'
                  '    >>> count_close_pairs([1.0, 2.0, 3.5], 1.2)\n    1\n    """\n',
        "test": "def check(candidate):\n    assert candidate([1.0, 1.1, 5.0, 5.05], 0.2) == 2\n"},
       {"task_id": "X/1", "entry_point": "add", "prompt": "def add(x: int, y: int):\n    \"\"\"Add.\"\"\"\n",
        "test": "def check(candidate):\n    assert candidate(2, 3) == 5\n"}]
_MBPP = [{"task_id": 9001, "text": "Write a function to swap the first and the last word of a sentence.",
          "code": "def swap_words(s):\r\n    w = s.split()\r\n    return ' '.join(w[-1:] + w[1:-1] + w[:1])",
          "test_list": ['assert swap_words("a b c") == "c b a"', 'assert swap_words("x") == "x"']}]


def test_benchmark_filter():
    marks = dj.benchmark_markers(_HE, _MBPP)
    assert set(marks) == {"count_close_pairs", "swap_words"}, marks  # "add" hat keine langen Kennzeichen
    assert "assert count_close_pairs([1.0, 1.1, 5.0, 5.05], 0.2) == 2" in marks["count_close_pairs"]
    assert "Count the pairs of values in the list that are closer to each other than limit." in marks["count_close_pairs"]
    assert "Write a function to swap the first and the last word of a sentence." in marks["swap_words"]
    f = dj.contamination_filter(marks)
    meta = {"metadata": {"repo_name": "jemand/werkzeuge", "path": "/src/util.py"}}
    copy = ('def count_close_pairs(values, limit):\n    """Count the pairs of values in the list that are closer to\n'
            '    each other than limit."""\n    return 0\n')
    assert f(meta, copy) == "benchmark_treffer"  # Zeilenumbrüche im Docstring ändern nichts
    sol = 'def swap_words(s):\n    return s\n\nassert swap_words("a b c")  ==  "c b a"\n'
    assert f(meta, sol) == "benchmark_treffer"
    assert f(meta, "def count_close_pairs(a, b):\n    return len(a)\n") is None  # nur der Name: bleibt
    assert f(meta, "def add(x, y):\n    return x + y\n") is None
    assert f({"metadata": {"repo_name": "x/code-evals", "path": "/human_eval/12.py"}}, "print(1)") == "benchmark_pfad"
    assert f({"metadata": {"repo_name": "x/MBPP-solutions", "path": "/a.py"}}, "print(1)") == "benchmark_pfad"
    assert f({"metadata": {"repo_name": "x/chat", "path": "/misc/human_evaluation.py"}}, "print(1)") is None
    lines = [json.dumps({"metadata": {"language": "Python", "license": "MIT", "path": "/a.py"}, "text": t}).encode()
             for t in ("x = 1\n", copy, "y = 2\n")]
    st = Counter()
    assert list(dj.jsonl_texts(lines, st, ["Python"], licenses=dj.PERMISSIVE, doc_filter=f)) == ["x = 1\n", "y = 2\n"]
    assert st["benchmark_treffer"] == 1, st


def test_python3_filter():
    assert dj.python3_ok("def f(x):\n    return x ** 2\n\nprint(f(3))\n")
    assert dj.python3_ok('import re\nP = re.compile("\\d+")\n')  # nur Warnung (ungültige Escape-Folge), kein Fehler
    assert not dj.python3_ok("print 'hallo'\n")
    assert not dj.python3_ok("try:\n    pass\nexcept ValueError, e:\n    pass\n")
    assert not dj.python3_ok("def f(:\n")
    assert not dj.python3_ok("x = 1\x00\n")
    from kern import data as kd
    kd._init_worker(TOK)
    arrs, bad, _ = dj._encode_checked(["x = 1\n", "print 'a'\n", "y = 2\n"], "python3")
    assert bad == 1 and len(arrs) == 2 and all(a[-1] == kd._TOK.eot_id for a in arrs)
    arrs, bad, _ = dj._encode_checked(["print 'a'\n"])  # ohne Prüfung: alles bleibt
    assert bad == 0 and len(arrs) == 1
    arrs, bad, unsafe = dj._encode_checked(["Diese Seite zeigt Pornos.", "x = 1\n"])  # Jugendschutz-Filter
    assert bad == 0 and unsafe == 1 and len(arrs) == 1
    arrs, dropped = kd._encode_safe(["Diese Seite zeigt Pornos.", "Ein Satz über Bienen."])
    assert dropped == 1 and len(arrs) == 1


def test_iter_lines():
    data = b"eins\nzwei\n" + b"x" * 50 + b"\ndrei\nvier"
    for chunk in (1, 3, 7, 1000):
        assert list(dj.iter_lines(io.BytesIO(data), chunk=chunk)) == [b"eins", b"zwei", b"x" * 50, b"drei", b"vier"]
        assert list(dj.iter_lines(io.BytesIO(data), chunk=chunk, max_line=10)) == [b"eins", b"zwei", b"drei", b"vier"]
    assert list(dj.iter_lines(io.BytesIO(b"a\n\nb\n"))) == [b"a", b"", b"b"]


# ---------------------------------------------------------------------------- HTTP mit Fehlern
class _Srv(http.server.BaseHTTPRequestHandler):
    files = {}
    plan = []  # Liste von Aktionen für die nächsten Anfragen: "429", "503", "cut", "norange"
    log = []

    def log_message(self, *a):
        pass

    def do_GET(self):
        name = self.path.lstrip("/")
        data = self.files.get(name)
        act = self.plan.pop(0) if self.plan else "ok"
        self.log.append((name, act, self.headers.get("Range")))
        if data is None:
            self.send_error(404)
            return
        if act == "slow":  # Antwort kommt erst nach 3 s
            time.sleep(3)
        if act in ("429", "503"):
            self.send_response(int(act))
            self.send_header("Retry-After", "0")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        start = 0
        rng = self.headers.get("Range")
        if rng and act != "norange":
            start = int(rng.split("=")[1].split("-")[0])
            if act == "early":  # Teilantwort beginnt früher als verlangt
                start = max(0, start - 1000)
            self.send_response(206)
            self.send_header("Content-Range", f"bytes {start}-{len(data) - 1}/{len(data)}")
        else:
            self.send_response(200)
        body = data[start:]
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if act == "cut":  # nur die Hälfte schicken, dann Verbindung kappen
            self.wfile.write(body[: len(body) // 2])
            self.wfile.flush()
            self.close_connection = True
            try:
                self.connection.shutdown(2)
            except OSError:
                pass
            return
        self.wfile.write(body)


def _server():
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), _Srv)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{srv.server_address[1]}"


def test_resumable_http():
    srv, base = _server()
    try:
        raw = os.urandom(300_000) + b"ENDE"
        _Srv.files["a.bin"] = raw
        _Srv.plan[:] = ["429", "503", "cut", "cut", "ok"]
        s = dj.ResumableHTTP(base + "/a.bin", sleep=lambda t: None)
        got = io.BufferedReader(s, 4096).read()
        assert got == raw, (len(got), len(raw))
        assert s.reconnects == 2, s.reconnects
        ranges = [r for _, _, r in _Srv.log if r]
        assert len(ranges) >= 2 and all(r.startswith("bytes=") for r in ranges), _Srv.log
        # Server ignoriert Range: Anfang wird übersprungen
        _Srv.log.clear()
        _Srv.plan[:] = ["cut", "norange"]
        s = dj.ResumableHTTP(base + "/a.bin", sleep=lambda t: None)
        assert io.BufferedReader(s, 4096).read() == raw
        # Teilantwort beginnt früher als verlangt: Überhang wird übersprungen, nichts doppelt
        _Srv.plan[:] = ["cut", "early"]
        s = dj.ResumableHTTP(base + "/a.bin", sleep=lambda t: None)
        assert io.BufferedReader(s, 4096).read() == raw
        # 404 ist kein Fall für Wiederholungen
        try:
            dj.ResumableHTTP(base + "/fehlt.bin", sleep=lambda t: None)
            raise AssertionError("404 erwartet")
        except dj.urllib.error.HTTPError as e:
            assert e.code == 404
        # gzip-Strom mit Abbruch mittendrin
        lines = [_doc("Shell", f"echo {i}") for i in range(3000)]
        _Srv.files["x.json.gz"] = gzip.compress(b"\n".join(lines) + b"\n")
        _Srv.plan[:] = ["cut", "503", "ok"]
        st = dj.open_stream(base + "/x.json.gz", sleep=lambda t: None)
        out = list(dj.iter_lines(st, chunk=1 << 12))
        st.close()
        assert out == lines
    finally:
        srv.shutdown()


# ---------------------------------------------------------------------------- SVG
_ICONS = {
    "prefix": "demo", "width": 24, "height": 24,
    "icons": {
        "house": {"body": '<g fill="none" stroke="currentColor"><path d="M3 10l9-7l9 7v10H3z"/><path d="M9 20v-6h6v6"/></g>'},
        "wide": {"body": '<path fill="currentColor" d="M0 0h32v16H0z"/>', "width": 32, "height": 16, "left": -2},
        "old": {"body": '<path d="M1 1h2"/>', "hidden": True},
        "turned": {"body": '<path d="M1 1h2"/>', "rotate": 1},
        "github": {"body": '<path d="M1 1h3"/>'},
        "logo-acme": {"body": '<path d="M1 1h4"/>'},
        "flag-germany": {"body": '<path d="M1 1h5"/>'},
        "broken": {"body": '<path d="M1 1h6">'},
        "pic": {"body": '<image href="data:image/png;base64,AAAA"/>'},
        "label": {"body": '<text x="1" y="9">A  B</text>'},
    },
    "aliases": {"home": {"parent": "house"}, "home-flip": {"parent": "house", "hFlip": True}},
}


def test_iconify_docs():
    st = Counter()
    docs = {d.split("\n", 1)[0]: d for d in dj.iconify_svg_docs(_ICONS, {"name": "Demo Icons"}, {"Gebäude": ["house"]},
                                                                  stats=st, seen=set())}
    heads = sorted(docs)
    assert heads == sorted(["<!-- name: house set: Demo Icons category: Gebäude aliases: home -->",
                            "<!-- name: wide set: Demo Icons -->", "<!-- name: label set: Demo Icons -->"]), heads
    house = docs["<!-- name: house set: Demo Icons category: Gebäude aliases: home -->"]
    assert house.split("\n")[1:] == [
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24">',
        '  <g fill="none" stroke="currentColor">', '    <path d="M3 10l9-7l9 7v10H3z"/>', '    <path d="M9 20v-6h6v6"/>',
        "  </g>", "</svg>"], house
    assert 'viewBox="-2 0 32 16" width="32" height="16"' in docs["<!-- name: wide set: Demo Icons -->"]
    label = docs["<!-- name: label set: Demo Icons -->"]
    assert '<text x="1" y="9">A  B</text>' in label  # Text wird nicht umbrochen
    for d in docs.values():
        ElementTree.fromstring(d.split("\n", 1)[1])
    assert st["icon_dublette"] == 0 and st["icon_logo_flagge"] == 3 and st["icon_xml_fehler"] == 1, st
    assert st["icon_ausgeblendet_gedreht"] == 2 and st["icon_zu_gross_bild"] == 1, st
    # Obergrenze je Set; gleicher Inhalt in einem zweiten Set = Dublette
    assert len(list(dj.iconify_svg_docs(_ICONS, {"name": "D"}, max_icons=1))) == 1
    seen, st2 = set(), Counter()
    assert len(list(dj.iconify_svg_docs(_ICONS, {"name": "A"}, seen=seen))) == 3
    assert list(dj.iconify_svg_docs(_ICONS, {"name": "B"}, stats=st2, seen=seen)) == [] and st2["icon_dublette"] == 3


def _tgz(files):
    import tarfile
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w:gz") as t:
        for name, obj in files.items():
            data = json.dumps(obj).encode()
            info = tarfile.TarInfo("package/" + name)
            info.size = len(data)
            t.addfile(info, io.BytesIO(data))
    return buf.getvalue()


def test_iconify_cutoff():
    """Stichtag: nur npm-Versionen davor; Lizenz und Name aus genau diesem Stand."""
    srv, base = _server()
    orig = (dj.NPM, dj.JSDELIVR, dj.iconify_collections)
    try:
        dj.NPM = dj.JSDELIVR = base
        mit, cc = {"spdx": "MIT", "url": "https://x/LICENSE"}, {"spdx": "CC-BY-4.0"}

        def pkg(prefix, versions):  # versions: [(version, zeit, info)]
            doc = {"name": f"@iconify-json/{prefix}", "time": {"created": versions[0][1]}, "versions": {}}
            for v, t, info in versions:
                tar = f"{prefix}-{v}.tgz"
                _Srv.files[tar] = _tgz({"icons.json": {**_ICONS, "prefix": prefix}, "info.json": info})
                doc["versions"][v] = {"dist": {"tarball": f"{base}/{tar}"}}
                doc["time"][v] = t
            _Srv.files[f"@iconify-json%2f{prefix}"] = json.dumps(doc).encode()
        pkg("alt", [("1.0.0", "2022-03-01T10:00:00.000Z", {"name": "Alt v1", "license": mit}),
                    ("1.1.0", "2024-06-19T23:00:00.000Z", {"name": "Alt v1.1", "license": mit}),
                    ("2.0.0", "2025-05-01T00:00:00.000Z", {"name": "Alt v2", "license": mit})])
        pkg("neu", [("1.0.0", "2025-09-01T00:00:00.000Z", {"name": "Neu", "license": mit})])
        pkg("relizenz", [("1.0.0", "2023-01-01T00:00:00.000Z", {"name": "Damals CC", "license": cc}),
                         ("2.0.0", "2025-01-01T00:00:00.000Z", {"name": "Heute MIT", "license": mit})])
        assert dj.npm_version_before("@iconify-json/alt", "2024-06-20")[:2] == ("1.1.0", "2024-06-19T23:00:00.000Z")
        assert dj.npm_version_before("@iconify-json/alt", "2022-01-01") is None
        icons, info, cats, ver = dj.fetch_icon_set("alt", "2024-06-20")
        assert info["name"] == "Alt v1.1" and ver["version"] == "1.1.0" and "house" in icons["icons"]
        _Srv.files["@iconify-json%2falt/latest"] = json.dumps({"version": "2.0.0",
                                                               "dist": {"tarball": f"{base}/alt-2.0.0.tgz"}}).encode()
        _, info, _, ver = dj.fetch_icon_set("alt")  # ohne Stichtag: neuester Stand über /latest
        assert info["name"] == "Alt v2" and ver == {"version": "2.0.0", "published": ""}
        try:
            dj.fetch_icon_set("neu", "2024-06-20")
            raise AssertionError("IconSetTooNew erwartet")
        except dj.IconSetTooNew:
            pass
        # ganze Quelle: heutige Liste sagt überall MIT, der alte Stand von "relizenz" war CC BY
        dj.iconify_collections = lambda: {p: {"name": p, "license": mit, "category": "UI 24px"}
                                          for p in ("alt", "neu", "relizenz")}
        st, attr = Counter(), []
        src = {"name": "icons", "kind": "iconify", "licenses": ["MIT"], "max_published": "2024-06-20"}
        docs = list(dj.source_iconify(src, st, threading.Event(), attr))
        assert st["set_zu_neu"] == 1 and st["set_lizenz_abgelehnt"] == 1 and st["sets"] == 1, st
        assert len(docs) == 3 and all("set: Alt v1.1" in d.split("\n", 1)[0] for d in docs), docs
        assert attr == [{"set": "alt", "name": "Alt v1.1", "license": "MIT", "license_url": "https://x/LICENSE",
                         "author": None, "url": None, "version": "1.1.0", "published": "2024-06-19T23:00:00.000Z",
                         "icons": 3}], attr
        # Tarball fällt aus: dieselbe Version über jsDelivr (Pfad <paket>@<version>/...)
        del _Srv.files["alt-1.1.0.tgz"]
        _Srv.files["@iconify-json/alt@1.1.0/icons.json"] = json.dumps(_ICONS).encode()
        _Srv.files["@iconify-json/alt@1.1.0/info.json"] = json.dumps({"name": "Alt v1.1 (CDN)", "license": mit}).encode()
        _, info, _, ver = dj.fetch_icon_set("alt", "2024-06-20")
        assert info["name"] == "Alt v1.1 (CDN)" and ver["version"] == "1.1.0"
        # ohne Versionsliste kein Ersatzweg über den neuesten Stand
        del _Srv.files["@iconify-json%2fneu"]
        _Srv.files["@iconify/json/json/neu.json"] = json.dumps(_ICONS).encode()
        try:
            dj.fetch_icon_set("neu", "2024-06-20")
            raise AssertionError("Fehler erwartet")
        except dj.urllib.error.HTTPError:
            pass
    finally:
        dj.NPM, dj.JSDELIVR, dj.iconify_collections = orig
        srv.shutdown()


def test_round_svg_numbers():
    t = '<path d="M1.04.5 1.5.5 2.5e-3 -.4713-.4713 3-.2" id="p1.5" transform="scale(.12345)"/>'
    assert dj.round_svg_numbers(t, 1) == '<path d="M1 0.5 1.5 0.5 0 -0.5-0.5 3-0.2" id="p1.5" transform="scale(.12345)"/>'
    assert dj.round_svg_numbers(t, 0).startswith('<path d="M1 0 2 0 0 0 0 3 0"')  # Trennung bleibt erhalten
    assert dj._num("500.00001") == "500" and dj._num(-53.887) == "-53.887" and dj._num(24) == "24"
    # Verläufe/Filter/Muster in Anteilen der Objektbox und Effekt-Koeffizienten bleiben genau
    g = ('<linearGradient id="g1.5" x1="0.25" x2="0.75"><stop offset="0.5"/></linearGradient>'
         '<filter id="f" x="-0.05" width="1.1"><feGaussianBlur stdDeviation="0.6"/>'
         '<feColorMatrix values="0.2125 0.7154 0.0721 0 0"/></filter><pattern id="p" width="0.1" height="0.1"/>'
         '<rect x="10.26" style="fill:url(#g1.5);opacity:0.555" filter="url(#f)" width="3.33"/>')
    r = dj.round_svg_numbers(g, 0)
    assert r.split("<rect")[0] == g.split("<rect")[0], r
    assert '<rect x="10" style="fill:url(#g1.5);opacity:0.56" filter="url(#f)" width="3"/>' in r, r
    assert dj.round_svg_numbers(' stroke-width="1.26" fill="#1e2e3e"', 1) == ' stroke-width="1.3" fill="#1e2e3e"'
    # Verweisprüfung
    ok = '<svg xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="a"><stop offset="0"/></linearGradient>' \
         '<radialGradient id="b" href="#a"/></defs><path fill="url(#b)" d="M0 0h1"/><use href="#a"/></svg>'
    assert dj.svg_reference_problem(ok) is None
    assert dj.svg_reference_problem(ok.replace(' href="#a"/></defs>', '/></defs>')) == "verlauf_ohne_stops"
    assert dj.svg_reference_problem(ok.replace('url(#b)', 'url(#fehlt)')) == "verweis_fehlt"
    assert dj.svg_reference_problem(ok.replace('<use href="#a"/>', '<use x="1"/>')) == "use_ohne_href"


def test_select_icon_sets():
    coll = {
        "lucide": {"name": "Lucide", "license": {"spdx": "ISC"}, "category": "UI 24px"},
        "ri": {"name": "Remix Icon", "license": {"spdx": "Apache-2.0"}, "category": "UI 24px"},
        "logos": {"name": "SVG Logos", "license": {"spdx": "CC0-1.0"}, "category": "Logos"},
        "circle-flags": {"name": "Circle Flags", "license": {"spdx": "MIT"}, "category": "Flags"},
        "devicon": {"name": "Devicon", "license": {"spdx": "MIT"}, "category": "Programming"},
        "openmoji": {"name": "OpenMoji", "license": {"spdx": "CC-BY-SA-4.0"}, "category": "Emoji"},
        "twemoji": {"name": "Twitter Emoji", "license": {"spdx": "CC-BY-4.0"}, "category": "Emoji"},
        "feather": {"name": "Feather Icons", "license": {"spdx": "MIT"}, "hidden": True},
        "noto": {"name": "Noto Emoji", "license": {"spdx": "Apache-2.0"}, "category": "Emoji"},
        "maki": {"name": "Maki", "license": {"spdx": "CC0-1.0"}, "category": "Location"},
    }
    assert dj.select_icon_sets(coll) == ["lucide", "maki", "noto"]


def test_openclipart():
    svg = ('<svg xmlns="http://www.w3.org/2000/svg" xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" '
           'xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" id="svg1" width="200" height="100" '
           'version="1.1" fill-rule="evenodd"><metadata><rdf:RDF><rdf:Description>Urheber</rdf:Description></rdf:RDF>'
           '</metadata><defs><linearGradient id="lg1"><stop offset="0"/></linearGradient></defs>'
           '<g id="layer1" inkscape:label="Ebene"><rect id="rect5" width="10" height="10" fill="url(#lg1)" '
           'style="font-family:Serif;-inkscape-font-specification:\'Serif Bold\';fill-opacity:1"/>'
           '<path id="path623" d="M0 0L5 5"/></g></svg>')
    rec = {"title": "Rotes  Auto", "tags": ["car", "red", "car"], "license": "CC0", "svg_content": svg,
           "artist_name": "jemand", "description": "von jemandem"}
    st = Counter()
    doc = dj.openclipart_doc(rec, stats=st)
    assert doc is not None, st
    head, body = doc.split("\n", 1)
    assert head == "<!-- title: Rotes Auto tags: car, red -->", head
    root = ElementTree.fromstring(body)
    assert root.get("viewBox") == "0 0 200 100" and root.get("fill-rule") == "evenodd"
    assert 'style="font-family:Serif;fill-opacity:1"' in doc, doc
    for bad in ("metadata", "rdf:", "inkscape", "jemand", "Urheber", 'id="path623"', 'id="layer1"', "version="):
        assert bad not in doc, (bad, doc)
    assert 'id="lg1"' in doc  # referenzierte ID bleibt
    assert body.startswith('<svg xmlns="http://www.w3.org/2000/svg" fill-rule="evenodd" viewBox="0 0 200 100"'), body
    assert "\n  <defs>" in body and "\n    <rect " in body
    # Genauigkeit passend zur viewBox (500 breit -> 1 Nachkommastelle), Transformationen bleiben genau
    big = ('<svg xmlns="http://www.w3.org/2000/svg" width="500" height="500" viewBox="0 0 500.00001 500.00001">'
           '<g transform="translate(0,-552.36216)"><path style="stroke-width:4.39720392;opacity:.97222" '
           'd="m137.87412 933.24628 40.43333 61.74041-38.18704 6.71091z"/></g></svg>')
    d2 = dj.openclipart_doc({**rec, "svg_content": big, "tags": ["fish", "remix 211413"]})
    assert 'viewBox="0 0 500 500" width="500" height="500"' in d2, d2
    assert 'd="m137.9 933.2 40.4 61.7-38.2 6.7z"' in d2 and "stroke-width:4.4;opacity:0.97" in d2, d2
    assert 'transform="translate(0,-552.36216)"' in d2 and "211413" not in d2
    # Datum (vor dem Stichtag, ohne Datum = weg) und Hinweise auf KI-Bilder
    st = Counter()
    assert dj.openclipart_doc({**rec, "date_created": "2016-03-01 10:00:00+00"}, max_created="2022-07-01") is not None
    assert dj.openclipart_doc({**rec, "date_created": "2022-07-01 00:00:00+00"}, stats=st, max_created="2022-07-01") is None
    assert dj.openclipart_doc(rec, stats=st, max_created="2022-07-01") is None and st["clip_zu_neu"] == 2, st
    for hint in ({"description": "Created with AI."}, {"tags": ["woman", "Midjourney"]}, {"title": "Cat (AI generated)"},
                 {"description": "made by an ai"}):
        st = Counter()
        assert dj.openclipart_doc({**rec, **hint}, stats=st) is None and st["clip_ki"] == 1, (hint, st)
    assert dj.openclipart_doc({**rec, "title": "Firefly on a leaf", "tags": ["insect", "thai art"]}) is not None
    # Ablehnungen
    assert dj.openclipart_doc({**rec, "license": "CC-BY"}) is None
    assert dj.openclipart_doc({**rec, "svg_content": svg[:-6] + "<path d='" + "1" * 30000 + "'/></svg>"}) is None
    assert dj.openclipart_doc({**rec, "tags": ["bitmap_issue"]}) is None
    assert dj.openclipart_doc({**rec, "svg_content": '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1">'
                                                     '<image href="a.png"/></svg>'}) is None
    assert dj.openclipart_doc({**rec, "svg_content": '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>'}) is None
    # Wie im Datensatz: xlink:href entfernt -> Verlauf ohne Stopps bzw. <use> ohne Ziel -> verworfen
    head = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">'
    broken = (head + '<defs><linearGradient id="l1"><stop offset="0" style="stop-color:#fff"/></linearGradient>'
              '<radialGradient id="r1" cx="5" cy="5" r="4" gradientUnits="userSpaceOnUse"/></defs>'
              '<circle fill="url(#r1)" cx="5" cy="5" r="4"/></svg>')
    st = Counter()
    assert dj.openclipart_doc({**rec, "svg_content": broken}, stats=st) is None and st["clip_verlauf_ohne_stops"] == 1
    st = Counter()
    assert dj.openclipart_doc({**rec, "svg_content": head + '<path id="p" d="M0 0h9"/><use x="3"/></svg>'},
                              stats=st) is None and st["clip_use_ohne_href"] == 1, st
    # erhaltene Verweise (auch url('#a')), leere defs fallen weg, Objektbox-Inhalte mit 3 Stellen
    good = (head + '<defs><linearGradient id="l1" x2="0.3333"><stop offset="0"/></linearGradient></defs><defs/>'
            "<clipPath id=\"c\" clipPathUnits=\"objectBoundingBox\"><path d=\"M0.12345 0.5h0.25z\"/></clipPath>"
            "<path style=\"fill:url('#l1')\" clip-path=\"url(#c)\" d=\"M10.26 20.5h30.44z\"/></svg>")
    d3 = dj.openclipart_doc({**rec, "svg_content": good})
    assert d3 is not None and 'id="l1"' in d3 and "<defs/>" not in d3 and 'x2="0.3333"' in d3, d3
    assert 'd="M0.123 0.5h0.25z"' in d3 and 'd="M10.26 20.5h30.44z"' in d3, d3


# ---------------------------------------------------------------------------- ganzer Planlauf
def test_run_plan():
    srv, base = _server()
    out = tempfile.mkdtemp(prefix="kern_datajob_")
    orig = (dj.iconify_collections, dj.fetch_icon_set)
    try:
        lines = [_doc("Rust", "fn main() { println!(\"hallo\"); }")] * 50
        lines += [_doc("Shell", f"#!/bin/sh\n# Skript {i}\nfor f in *.txt; do echo \"$f\" {i}; done\n",
                       "MIT" if i % 10 else "") for i in range(400)]
        lines += [_doc("SQL", "SELECT 1;")] * 20
        _Srv.files["e1.json.gz"] = gzip.compress(b"\n".join(lines) + b"\n")
        _Srv.files["e2.json.gz"] = gzip.compress(b"\n".join(lines[:60]) + b"\n")
        dj.iconify_collections = lambda: {"demo": {"name": "Demo Icons", "license": {"spdx": "MIT"},
                                                   "category": "UI 24px"},
                                          "logos": {"name": "Logos", "license": {"spdx": "CC0-1.0"}, "category": "Logos"}}
        dj.fetch_icon_set = lambda p, before=None: (_ICONS, {"name": "Demo Icons", "license": {"spdx": "MIT"}}, {},
                                                    {"version": "1.0.0", "published": "2023-01-01T00:00:00.000Z"})
        plan = [
            {"name": "icons", "domain": "svg", "kind": "iconify", "budget_tokens": 1e6},
            {"name": "shell", "domain": "shell", "kind": "jsonl", "base_url": base, "files": ["e1.json.gz", "e2.json.gz"],
             "languages": ["Shell"], "stop_on_leave": True, "licenses": sorted(dj.PERMISSIVE),
             "skip_chars": {"e1.json.gz": 100}, "budget_tokens": 1e6},
            {"name": "kappe", "domain": "shell2", "kind": "jsonl", "base_url": base, "files": ["e1.json.gz"],
             "languages": ["Shell"], "budget_tokens": 3000},
        ]
        summ = dj.run_plan(plan, out, TOK, workers=2, shard_tokens=2000, prefix="t_", log_every_s=0.0,
                           extra_manifest={"kernel": "test"})
        man = json.load(open(os.path.join(out, "manifest.json")))
        assert man["kernel"] == "test"
        assert all(s["file"].startswith("t_") for s in man["shards"]), man["shards"][:3]
        sh = summ["shell"]
        st = sh["stats"]
        # e1: 400 Shell, die ersten 2 schon verwendet, jede zehnte ohne Lizenz, dann SQL -> Ende;
        # e2: 10 Shell (eine ohne Lizenz)
        assert st["lizenz_abgelehnt"] == 40 and st["sprachende"] == 1 and st["schon_verwendet"] == 2, st
        assert st["behalten"] == 359 + 9 and sh["docs"] == 368 and sh["shards"] > 3, (st, sh)
        assert summ["icons"]["docs"] == 3 and summ["icons"]["domain"] == "svg"
        kap = summ["kappe"]
        assert kap["reason"] == "Obergrenze erreicht" and 3000 <= kap["tokens"] < 3000 + 8000, kap
        # Statistik der mitten in der Datei abgebrochenen Quelle ist trotzdem vollständig verbucht
        assert kap["stats"]["dateien"] == 1 and kap["stats"]["behalten"] >= kap["docs"] > 0, kap
        assert man["domains"]["shell"] == sh["tokens"] and man["domains"]["svg"] == summ["icons"]["tokens"]
        from kern.tokenizer import Tokenizer
        eot = Tokenizer.load(TOK).eot_id
        for s in man["shards"]:
            a = np.fromfile(os.path.join(out, s["file"]), dtype=np.uint16)
            assert a.size == s["tokens"] and a[-1] == eot, s
        src = json.load(open(os.path.join(out, "sources.json")))
        assert src["icon_sets"][0]["set"] == "demo" and src["icon_sets"][0]["license"] == "MIT"
        rep = dj.inspect_output(out, TOK, n=2, chars=200)
        assert "Domäne shell" in rep and "Domäne svg" in rep and "Stichprobe 2" in rep and "#!/bin/sh" in rep, rep
        assert "<!-- name: " in rep
        # Zeitbudget: abgelaufen -> Quellen werden sauber als nicht gestartet vermerkt
        out2 = tempfile.mkdtemp(prefix="kern_datajob_")
        summ2 = dj.run_plan(plan[1:2], out2, TOK, workers=1, time_budget_s=1e-9)
        assert summ2["shell"]["tokens"] == 0 and "nicht gestartet" in summ2["shell"]["reason"]
        assert json.load(open(os.path.join(out2, "manifest.json")))["shards"] == []
        shutil.rmtree(out2)
        # Gesamtgrenze senkt die Obergrenze der späteren Quellen
        out3 = tempfile.mkdtemp(prefix="kern_datajob_")
        summ3 = dj.run_plan(plan[1:3], out3, TOK, workers=1, max_total_tokens=sh["tokens"] - 1)
        assert summ3["kappe"]["tokens"] == 0 and summ3["kappe"]["reason"] == "Obergrenze 0", summ3["kappe"]
        shutil.rmtree(out3)
    finally:
        dj.iconify_collections, dj.fetch_icon_set = orig
        srv.shutdown()
        shutil.rmtree(out, ignore_errors=True)


def test_sigterm_process_group():
    """SIGTERM an die ganze Prozessgruppe (timeout, Container-Stopp): Job endet sauber, statt in
    Pool.terminate() zu hängen (früher starb ein Arbeitsprozess mit gehaltener Warteschlangen-Sperre)."""
    import signal
    import subprocess
    srv, base = _server()
    out = tempfile.mkdtemp(prefix="kern_datajob_sig_")
    try:
        lines = [_doc("Shell", f"echo {i}") for i in range(2000)]
        _Srv.files["slow.json.gz"] = gzip.compress(b"\n".join(lines) + b"\n")
        _Srv.log.clear()
        _Srv.plan[:] = ["slow"]
        plan = [{"name": "langsam", "domain": "shell", "kind": "jsonl", "base_url": base, "files": ["slow.json.gz"],
                 "languages": ["Shell"], "budget_tokens": 1e9},
                {"name": "danach", "domain": "shell2", "kind": "jsonl", "base_url": base, "files": ["slow.json.gz"],
                 "budget_tokens": 1e9}]
        code = ("import json, sys; sys.path.insert(0, %r)\n"
                "from kern import datajob as dj\n"
                "dj.LOG = lambda *a, **k: None\n"
                "s = dj.run_plan(json.loads(%r), %r, %r, workers=2)\n"
                "print('FERTIG', s['langsam']['reason'], '|', s['danach']['reason'], flush=True)\n"
                % (ROOT, json.dumps(plan), out, TOK))
        env = dict(os.environ, no_proxy="127.0.0.1,localhost", NO_PROXY="127.0.0.1,localhost")
        p = subprocess.Popen([sys.executable, "-c", code], start_new_session=True, stdout=subprocess.PIPE,
                             stderr=subprocess.PIPE, env=env)
        t0 = time.time()
        while not any(n == "slow.json.gz" for n, _, _ in _Srv.log) and time.time() - t0 < 30:
            time.sleep(0.05)
        time.sleep(0.3)
        os.killpg(p.pid, signal.SIGTERM)  # an alle Prozesse der Gruppe, auch die Tokenizer-Prozesse
        try:
            so, se = p.communicate(timeout=40)
        except subprocess.TimeoutExpired:
            os.killpg(p.pid, signal.SIGKILL)
            raise AssertionError("Job hängt nach SIGTERM an die Prozessgruppe")
        assert p.returncode == 0 and b"FERTIG Abbruchsignal | nicht gestartet" in so, (p.returncode, so, se[-2000:])
        assert os.path.exists(os.path.join(out, "summary.json")) and os.path.exists(os.path.join(out, "manifest.json"))
    finally:
        srv.shutdown()
        shutil.rmtree(out, ignore_errors=True)


def test_code2_plan():
    plan = dj.code2_plan(shell=1, py2=2, se=3, svg=4, clipart=5)
    by = {s["name"]: s for s in plan}
    assert [s["name"] for s in plan] == ["icons", "clipart", "se_tech", "shell", "py2"]
    assert [by[n]["budget_tokens"] for n in ("shell", "py2", "se_tech", "icons", "clipart")] == [1, 2, 3, 4, 5]
    assert {s["domain"] for s in plan} == {"svg", "se_tech", "shell", "code_py2"}
    sh, py, se = by["shell"], by["py2"], by["se_tech"]
    assert sh["files"] == ["stack-edu-0086.json.gz", "stack-edu-0087.json.gz", "stack-edu-0088.json.gz"]
    assert py["files"][0] == "stack-edu-0072.json.gz" and py["files"][-1] == "stack-edu-0084.json.gz" and len(py["files"]) == 13
    assert sh["stop_on_leave"] and py["stop_on_leave"] and sh["languages"] == ["Shell"] and py["languages"] == ["Python"]
    assert set(sh["skip_chars"]) <= set(sh["files"]) and set(py["skip_chars"]) <= set(py["files"])
    assert len(se["files"]) == 11 and se["files"][:4] == [f"{s}/documents/00000_se.jsonl.gz" for s in dj.SE_FILES]
    assert all(dj.license_ok("MIT", s["licenses"]) for s in (sh, py)) and not dj.license_ok("", sh["licenses"])
    assert dj.license_ok("https://creativecommons.org/licenses/by-sa/4.0/", se["licenses"])
    assert "ri" in by["icons"]["exclude_prefixes"] and set(by["icons"]["licenses"]) == set(dj.ICON_LICENSES)
    # Schutz vor Modell-Ausgaben und Benchmark-Kopien
    assert by["icons"]["max_published"] == dj.ICON_CUTOFF == "2024-06-20"
    assert se["max_created"] == dj.SE_MAX_CREATED == "2022-12-01"
    assert by["clipart"]["max_created"] == dj.CLIPART_MAX_CREATED == "2022-07-01"
    assert py["decontaminate"] == ["humaneval", "mbpp"] and py["python3_only"] and not sh.get("python3_only")
    assert set(py["decontaminate"]) <= set(dj.BENCHMARKS) and "test" in dj.BENCHMARKS["mbpp"][1]
    assert not any(dj._NC_ND.search(l) or "GPL" in l or l.startswith("CC-BY") for l in dj.ICON_LICENSES | dj.PERMISSIVE)
    assert dj.license_ok("NCSA", dj.PERMISSIVE)  # University of Illinois/NCSA, permissiv (kein "NC")


def test_job_builds():
    """Der Kaggle-Job lässt sich mit allen Platzhaltern bauen und ist gültiges Python."""
    import subprocess
    out = os.path.join(tempfile.mkdtemp(prefix="kern_job_"), "job.py")
    sets = ["SHELL_TOKENS=1e6", "PY2_TOKENS=1e6", "SE_TOKENS=1e6", "SVG_TOKENS=1e6", "CLIPART_TOKENS=1e5",
            "MAX_TOTAL_TOKENS=8.5e9", "TIME_BUDGET_S=36000", "TOK_SHA256="]
    subprocess.run([sys.executable, os.path.join(ROOT, "kaggle", "build_kernel.py"),
                    os.path.join(ROOT, "kaggle", "jobs", "data_code2_job.py"), "-o", out]
                   + sum([["--set", s] for s in sets], []), check=True, capture_output=True)
    src = open(out, encoding="utf-8").read()
    compile(src, out, "exec")
    assert "{{" not in src.split("# ---------------------------------------------------------------- Job", 1)[1]
    r = subprocess.run([sys.executable, os.path.join(ROOT, "kaggle", "build_kernel.py"),
                        os.path.join(ROOT, "kaggle", "jobs", "data_code2_job.py"), "-o", out], capture_output=True)
    assert r.returncode != 0 and b"Unersetzte Platzhalter" in r.stderr + r.stdout
    # eigener Bauweg: nur die nötigen Module, Vorgaben für den echten Lauf, Tokenizer-Prüfsumme gesetzt
    sys.path.insert(0, os.path.join(ROOT, "kaggle"))
    import build_data_code2 as b
    assert b.needed_modules() == ["__init__", "data", "datajob", "safety", "tokenizer"], b.needed_modules()
    b.build(out)
    src = open(out, encoding="utf-8").read()
    compile(src, out, "exec")
    assert os.path.getsize(out) < 200_000 and b.tokenizer_sha256() in src and 'budget("2000000000.0")' in src
    try:
        b.main(["-o", out, "--max-total", "9.5e9"])
        raise AssertionError("über 18 GB muss abgelehnt werden")
    except SystemExit as e:
        assert e.code == 2
    shutil.rmtree(os.path.dirname(out))


if __name__ == "__main__":
    t0 = time.time()
    for name, fn in list(globals().items()):
        if name.startswith("test_") and callable(fn):
            t = time.time()
            fn()
            print(f"ok  {name} ({time.time() - t:.1f} s)")
    print(f"alle Tests grün ({time.time() - t0:.1f} s)")
