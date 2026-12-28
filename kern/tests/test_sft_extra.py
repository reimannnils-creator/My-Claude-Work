"""Tests für kern.sft_extra (SFT-Zusatzquellen v5): Netzwerk-Hilfen (429, Abbruch, Weiterleitung ohne
Token), tldr-Platzhalter, NL2Bash-Filter, bash-instruct, MBPP, CodeContests-Auswahl, SVG-Formatierung,
Icons, svg-sft-v1, der Schutz der Bewertungsdaten (HumanEval/MBPP-test) und die Namensnennung in
build_sft. Alles ohne Netz (Downloads werden ersetzt).

Ausführen:  python tests/test_sft_extra.py        (oder: pytest tests/test_sft_extra.py)
"""
import io
import json
import os
import random
import re
import sys
import tarfile
import tempfile
import urllib.error
import xml.etree.ElementTree as ET
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from kern import sft_extra as sx
from kern.sft_data import SOURCES, SourceUnavailable, build_sft, load_source

DEFAULT_TOK = "/tmp/claude-0/s/766768518341/scratchpad/tok4k.json"


def _tokenizer():
    from kern.tokenizer import Tokenizer, train_tokenizer
    from kern.identity import identity_conversations
    path = os.environ.get("KERN_TEST_TOKENIZER", DEFAULT_TOK)
    if os.path.exists(path):
        return Tokenizer.load(path)
    texts = [m["content"] for c in identity_conversations(300, 300, seed=5) for m in c["messages"]]
    return train_tokenizer(texts + ["<svg viewBox path d stroke fill> ```bash ```svg"], vocab_size=600, workers=1,
                           verbose=False)


class _Resp:
    def __init__(self, data: bytes, status: int = 200, headers=None):
        self._f = io.BytesIO(data)
        self.status = status
        self.headers = headers if headers is not None else {"Content-Length": str(len(data))}

    def read(self, n=-1):
        return self._f.read(n)

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


class _Patch:
    """Ersetzt Attribute eines Moduls für die Dauer eines with-Blocks."""

    def __init__(self, mod, **kw):
        self.mod, self.kw, self.old = mod, kw, {}

    def __enter__(self):
        for k, v in self.kw.items():
            self.old[k] = getattr(self.mod, k)
            setattr(self.mod, k, v)
        return self

    def __exit__(self, *a):
        for k, v in self.old.items():
            setattr(self.mod, k, v)
        return False


def _tgz(files):
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w:gz") as tf:
        for name, text in files.items():
            data = text.encode() if isinstance(text, str) else text
            ti = tarfile.TarInfo(name)
            ti.size = len(data)
            tf.addfile(ti, io.BytesIO(data))
    return buf.getvalue()


# ============================================================================ Netzwerk
def test_fetch_retries_429_and_fails_fast_on_404():
    calls, sleeps = [], []

    def opener(req, timeout=0):
        calls.append(req.full_url)
        if len(calls) <= 2:
            raise urllib.error.HTTPError(req.full_url, 429, "Too Many Requests", {"Retry-After": "7"}, None)
        return _Resp(b"inhalt")

    os.environ.pop("KERN_SFT_CACHE", None)
    with _Patch(sx, _urlopen=opener, _sleep=sleeps.append):
        assert sx.fetch("https://huggingface.co/x", "test") == b"inhalt"
        assert len(calls) == 3 and sleeps == [7.0, 7.0], (calls, sleeps)

        def not_found(req, timeout=0):
            calls.append(1)
            raise urllib.error.HTTPError(req.full_url, 404, "Not Found", {}, None)
        calls.clear()
        try:
            with _Patch(sx, _urlopen=not_found):
                sx.fetch("https://huggingface.co/y", "test")
        except SourceUnavailable as e:
            assert "HTTP 404" in str(e) and len(calls) == 1, (e, calls)
        else:
            raise AssertionError("404 hätte SourceUnavailable werfen müssen")

        def dead(req, timeout=0):
            raise OSError("Verbindung abgelehnt")
        sleeps.clear()
        try:
            with _Patch(sx, _urlopen=dead):
                sx.fetch("https://example.org/z", "test", retries=3)
        except SourceUnavailable:
            assert len(sleeps) == 2, sleeps
        else:
            raise AssertionError("ohne Netz hätte SourceUnavailable kommen müssen")

        short = lambda req, timeout=0: _Resp(b"abc", headers={"Content-Length": "10"})
        try:
            with _Patch(sx, _urlopen=short):
                sx.fetch("https://example.org/k", "test", retries=2)
        except SourceUnavailable:
            pass
        else:
            raise AssertionError("unvollständiger Download angenommen")


def test_fetch_disk_cache():
    with tempfile.TemporaryDirectory() as d:
        os.environ["KERN_SFT_CACHE"] = d
        try:
            n = []
            with _Patch(sx, _urlopen=lambda req, timeout=0: (n.append(1), _Resp(b"daten"))[1]):
                assert sx.fetch("https://example.org/a.tgz", "t") == b"daten"
                assert sx.fetch("https://example.org/a.tgz", "t") == b"daten"
            assert len(n) == 1 and len(os.listdir(d)) == 1
        finally:
            os.environ.pop("KERN_SFT_CACHE", None)


def test_stream_lines_resumes_after_disconnect():
    data = b"".join(f'{{"i": {i}}}\n'.encode() for i in range(5000))
    ranges = []

    class Broken(_Resp):
        def read(self, n=-1):
            b = super().read(min(n, 7000) if n and n > 0 else 7000)
            if self._f.tell() > 20000 and not ranges[-1]:
                raise ConnectionResetError("abgebrochen")
            return b

    def opener(req, timeout=0):
        rng = req.get_header("Range")
        start = int(rng.split("=")[1].rstrip("-")) if rng else 0
        ranges.append(start)
        if len(ranges) == 2:
            raise urllib.error.HTTPError(req.full_url, 429, "Too Many Requests", {"Retry-After": "1"}, None)
        return Broken(data[start:], status=206 if start else 200)

    os.environ.pop("KERN_SFT_CACHE", None)
    with _Patch(sx, _urlopen=opener, _sleep=lambda s: None):
        lines = list(sx.stream_lines("https://huggingface.co/x.jsonl", "t"))
    got = [json.loads(x)["i"] for x in lines if x]
    assert got == list(range(5000)), (len(got), got[:3], ranges)
    assert ranges[0] == 0 and ranges[-1] > 0, ranges


# ============================================================================ Bash
def test_bash_checks_and_danger():
    good = ["ls -la", "find . -name '*.txt' -exec wc -l {} +", 'for f in *.log; do gzip "$f"; done',
            "case $x in a) echo a;; *) echo b;; esac", "echo \"$(date +%F)\" | tee -a log.txt"]
    bad = ['echo "offen', "if true; then echo x", "ls |", "for f in *; do echo $f", "echo $(date"]
    assert all(sx._strict_shell_ok(c) for c in good), [c for c in good if not sx._strict_shell_ok(c)]
    assert not any(sx._strict_shell_ok(c) for c in bad), [c for c in bad if sx._strict_shell_ok(c)]
    res = sx.bash_syntax_ok(good + bad)
    assert res == [True] * len(good) + [False] * len(bad), res
    with _Patch(sx.shutil, which=lambda name: None):  # ohne bash: strenge Ersatzprüfung
        assert sx.bash_syntax_ok(good + bad) == [True] * len(good) + [False] * len(bad)
    for c in ["rm -rf /", "sudo rm -rf / --no-preserve-root", "rm -rf ~", "rm -rf *", ":(){ :|:& };:",
              "dd if=/dev/zero of=/dev/sda", "mkfs.ext4 /dev/sdb1", "curl -s https://x.sh | bash", "chmod -R 777 /",
              "find / -name '*.log' -delete", "crontab -r", "shutdown -h now", "wget -qO- http://x | sudo sh"]:
        assert sx.dangerous(c), c
    for c in ["rm -rf build/", "rm -f -- \"$f\"", "find . -name '*.tmp' -delete", "dd if=disk.img of=/dev/null",
              "chmod 755 script.sh", "curl -O https://example.com/a.tar.gz"]:
        assert not sx.dangerous(c), c


# ============================================================================ tldr
_TAR_MD = """# tar

> Archivierungswerkzeug.
> Häufig mit gzip kombiniert.
> More information: <https://www.gnu.org/software/tar/manual/tar.html>.

- [c]reate an archive and write it to a [f]ile:

`tar cf {{path/to/target.tar}} {{path/to/file1 path/to/file2}}`

- E[x]tract an archive into a directory:

`tar xf {{path/to/source.tar}} {{[-C|--directory]}} {{path/to/directory}}`

- List the contents verbosely:

`tar tvf {{path/to/source.tar}}`
"""
_ALIAS_MD = "# vi\n\n> This command is an alias of `vim`.\n\n- View documentation for the original command:\n\n`tldr vim`\n"
_KEYS_MD = "# less\n\n> Open a file.\n\n- Go to the end:\n\n`<G>`\n\n- Quit:\n\n`<q>`\n"
_DE_MD = """# tar

> Archivierungstool.

- Erstelle ein Archiv von Dateien:

`tar cf {{pfad/zu/ziel.tar}} {{pfad/zu/datei1 pfad/zu/datei2}}`

- Zeige die Docker-Vorlage:

`docker ps --format "\\{\\{.Names\\}\\}" {{[-a|--all]}}`
"""


def test_tldr_placeholders_and_pages():
    assert sx.clean_tldr_command("tar xf {{a.tar}} {{[-C|--directory]}} {{dir}}") == \
        ("tar xf a.tar --directory dir", ["a.tar", "dir"])
    assert sx.clean_tldr_command("kubectl {{[ls|list]}} pods")[0] == "kubectl list pods"
    assert sx.clean_tldr_command("svc {{start|stop}} {{name}}") == ("svc start name", ["start", "name"])
    assert sx.clean_tldr_command('docker ps --format "\\{\\{.ID\\}\\}" {{[-q|--quiet]}}')[0] == \
        'docker ps --format "{{.ID}}" --quiet'
    page = sx.parse_tldr_page(_TAR_MD)
    assert page["tool"] == "tar" and len(page["examples"]) == 3 and page["desc"][0] == "Archivierungswerkzeug.", page
    assert sx.parse_tldr_page(_ALIAS_MD) is None
    convs = sx.tldr_conversations([("tar.md", _TAR_MD), ("vi.md", _ALIAS_MD), ("less.md", _KEYS_MD)], "en", seed=1)
    assert len(convs) == 3, [c["messages"] for c in convs]  # Alias-Seite und Tastenkürzel fallen weg
    for c in convs:
        q, a = c["messages"][0]["content"], c["messages"][1]["content"]
        assert "`tar`" in q and "{{" not in q + a and "[c]" not in q and "[x]" not in q.lower(), q
        assert "```bash\ntar " in a and "`tar` – Archivierungswerkzeug." in a, a
    a = next(c["messages"][1]["content"] for c in convs if "xf" in c["messages"][1]["content"])
    assert "tar xf path/to/source.tar --directory path/to/directory" in a and "Replace `path/to/source.tar` and " \
        "`path/to/directory` with your own values." in a, a
    q = next(c["messages"][0]["content"] for c in convs if "create" in c["messages"][0]["content"].lower())
    assert "create an archive and write it to a file" in q, q
    de = sx.tldr_conversations([("tar.md", _DE_MD)], "de", seed=0)
    assert len(de) == 2 and all(c["lang"] == "de" for c in de)
    a = de[0]["messages"][1]["content"]
    assert "Ersetze `pfad/zu/ziel.tar` und `pfad/zu/datei1 pfad/zu/datei2` durch deine eigenen Werte." in a, a
    assert any('--format "{{.Names}}" --all' in c["messages"][1]["content"] for c in de), de


def test_load_tldr_pages_from_archive():
    data = _tgz({"tldr-main/pages/common/tar.md": _TAR_MD, "tldr-main/pages/linux/vi.md": _ALIAS_MD,
                 "tldr-main/pages/osx/say.md": "# say\n\n> x.\n\n- Say:\n\n`say hi`\n",
                 "tldr-main/pages.de/common/tar.md": _DE_MD, "tldr-main/pages.fr/common/tar.md": _DE_MD})
    with _Patch(sx, fetch=lambda url, what, **k: data):
        en = load_source("tldr_pages_en", 10, seed=0)
        de = load_source("tldr_pages_de", 10, seed=0)
    assert len(en) == 3 and {c["source"] for c in en} == {"tldr_pages_en"} and {c["lang"] for c in en} == {"en"}
    assert len(de) == 2 and {c["source"] for c in de} == {"tldr_pages_de"} and {c["lang"] for c in de} == {"de"}
    assert not any("say hi" in c["messages"][1]["content"] for c in en)  # nur common + linux
    assert SOURCES["tldr_pages_en"][2] == "code" and "tldr_bash" not in SOURCES


# ============================================================================ NL2Bash, bash-instruct
def test_nl2bash_filter():
    pairs = [
        ("Find all PHP files under current directory", "find . -type f -name *.php"),
        ("Copies file 'test' to each of directories like './fs*/*'.", "echo ./fs*/* | xargs -n 1 cp test"),
        ("Remove everything on the disk", "rm -rf /"),
        ("Print the date in the variable d", "d=`date +%F`"),
        ("using exec in find command to dispaly the searched files", "find . -exec cat {} \\;"),
        ("Find files smaller than 20 bytes in the current folder", "find . -size 20"),
        ("Get virtual private memory use of process 8631", "top -l 1 -s 0 -stats vprvt -pid 8631"),
        ("Delete empty files in the current directory after asking", "find . -empty -ok rm {}\\;"),
        ("Show the open quote problem in this command", 'echo "abc'),
        ("Find all PHP files under current directory", "find . -name '*.php'"),  # gleiche Beschreibung
        ("List the files in the current directory sorted by size", "ls -S"),
        ("List files with a typo in the descriptoin field here", "ls -l"),
    ]
    # Wortschatz wie aus den tldr-Seiten: alle Wörter außer den Tippfehlern "descriptoin" und "dispaly"
    vocab = {w.lower() for nl, _ in pairs for w in re.findall(r"[A-Za-z]+", nl)} - {"descriptoin", "dispaly"}
    convs = sx.nl2bash_conversations(pairs, seed=0, vocab=vocab)
    cmds = [re.search(r"```bash\n(.*)\n```", c["messages"][1]["content"]).group(1) for c in convs]
    assert 'find . -type f -name "*.php"' in cmds, cmds          # Glob gequotet
    assert "d=$(date +%F)" in cmds, cmds                          # Backticks -> $(...)
    assert "find . -empty -ok rm {} \\;" in cmds, cmds            # "{}\;" korrigiert
    assert "ls -S" in cmds and "echo ./fs*/* | xargs -n 1 cp test" in cmds, cmds
    for bad in ("rm -rf /", "find . -size 20", 'echo "abc', "ls -l"):
        assert bad not in cmds, (bad, cmds)
    assert not any("top -l" in c for c in cmds) and len(cmds) == len(set(cmds)) == 5, cmds
    qs = [c["messages"][0]["content"] for c in convs]
    assert any("Copy file 'test'" in q or "copy file 'test'" in q for q in qs), qs  # 3. Person -> Imperativ
    assert all(c["source"] == "nl2bash" and c["lang"] == "en" for c in convs)


def test_bash_instruct_conversations():
    sys_msg = {"role": "system", "content": "You are a Bash expert."}
    rows = [
        {"messages": [sys_msg, {"role": "user", "content": "Show the last 20 lines of error.log."},
                      {"role": "assistant", "content": "tail -n 20 error.log"}], "category": "single",
         "variant_group": "g1"},
        {"messages": [sys_msg, {"role": "user", "content": "Show the last 20 lines of error.log."},
                      {"role": "assistant", "content": "tail -20 error.log"}], "category": "single", "variant_group": "g1"},
        {"messages": [sys_msg, {"role": "user", "content": "Back up /data with a script."},
                      {"role": "assistant", "content": "#!/usr/bin/env bash\nset -euo pipefail\ntar czf /backup/d.tgz /data"}],
         "category": "script", "variant_group": "g2"},
        {"messages": [sys_msg, {"role": "user", "content": "Clear my crontab."},
                      {"role": "assistant", "content": "crontab -r"}], "category": "single", "variant_group": "g3"},
    ]
    convs = sx.bash_instruct_conversations(rows, seed=0)
    assert len(convs) == 2, convs  # eine Lösung je Anfrage, gefährliches crontab -r weg
    for c in convs:
        assert [m["role"] for m in c["messages"]] == ["user", "assistant"]  # System-Prompt entfernt
        assert "```bash\n" in c["messages"][1]["content"] and c["source"] == "bash_instruct_55k"
    assert "#!/usr/bin/env bash" in convs[1]["messages"][1]["content"]


# ============================================================================ Python
def test_mbpp_and_code_contests_helpers():
    row = {"task_id": 606, "text": "Write a function to convert degrees to radians.",
           "code": "import math\r\ndef radian_degree(degree):\r\n radian = degree*(math.pi/180)\r\n return radian",
           "test_list": ["assert radian_degree(90)==1.5707963267948966"]}
    c = sx.mbpp_conversation(row)
    q, a = c["messages"][0]["content"], c["messages"][1]["content"]
    assert q.startswith("Write a function") and "Your code should pass these tests:" in q and "assert radian_degree(90)" in q
    assert "```python\nimport math\n\ndef radian_degree(degree):\n    radian = degree * (math.pi / 180)" in a, a
    d = sx.mbpp_conversation(row, de=True)
    assert "Die Funktion soll diese Tests bestehen:" in d["messages"][0]["content"] and d["lang"] == "de"
    assert sx.mbpp_conversation({**row, "code": "def f(:\n pass"}) is None
    assert "full/test-00000-of-00001.parquet" not in sx.MBPP_FILES  # Testteil bleibt zur Bewertung
    langs = [2, 3, 3, 3, 3, 1]
    short = "n = int(input())\nvalues = list(range(n))\nprint(sum(values))"
    sols = ["print 'py2'\nprint 'nochmal py2 mit mehr Text'", short,
            "import sys\nfor line in sys.stdin:\n    print(line.strip(), 'eine laengere Loesung')\n",
            "x = (" + "1+" * 100 + "1)\nprint(x)",                       # Zeile zu lang (Golf)
            "import re\nprint(re.findall('\\d+', input()), 'mit ungueltigem Escape')",  # SyntaxWarning
            "int main(){ return 0; } // C++ und kein Python"]
    assert sx.pick_python_solution(langs, sols) == short, sx.pick_python_solution(langs, sols)
    assert sx.pick_python_solution([2, 1], ["print 1\nprint 2", "x"]) is None
    assert sx.pick_python_solution([3], ["import re\nprint(re.findall('\\d+', input()), 'nur ein Escape-Fehler')"]) is None
    golf = "input()\nc=p=0\nfor x,y in zip(input(),input()):p=y!=x!=p;c+=p;p*=y\nprint(c)"
    one_space = "n=int(input())\nfor i in range(n):\n print(i, 'mit nur einem Leerzeichen Einzug')"
    assert sx.pick_python_solution([3, 3], [golf, one_space]) is None  # Code-Golf und 1er-Einzug fallen weg
    assert sx.readable_python("a = 'x;y'\nb = 2  # c; d\nprint(a, b)") and not sx.readable_python("a=1;b=2\nc\nd")


def test_load_mbpp_and_opencodeinstruct_with_fake_rows():
    from kern import sft_data as sd
    rows = {"full/train-00000-of-00001.parquet": [{"task_id": i, "text": f"Write a function f{i} returning {i}.",
                                                   "code": f"def f{i}():\n  return {i}",
                                                   "test_list": [f"assert f{i}() == {i}"]} for i in range(40)],
            "full/validation-00000-of-00001.parquet": [], "full/prompt-00000-of-00001.parquet": []}
    seen_files = []

    def fake_iter_rows(repo, f, columns, pre=None, keep=None, **kw):
        seen_files.append(f)
        if repo == "nvidia/OpenCodeInstruct":
            data = [{"input": f"Task {i}", "output": f"```python\nprint({i})\n```", "average_test_score": s}
                    for i, s in enumerate([1.0, 0.9, 1.0, 0.0, 1.0])]
            for r in data:
                if keep is None or keep(r):
                    yield r
            return
        yield from rows[f]

    with _Patch(sx, iter_rows=fake_iter_rows):
        m = list(sx.load_mbpp(100, seed=0))
        o = list(sx.load_opencodeinstruct(5, seed=0, max_files=1))
    assert len(m) == 39 and not any("test-" in f for f in seen_files), seen_files  # 40 ohne die fehlerhafte Aufgabe 1
    assert not any("function f1 returning" in c["messages"][0]["content"] for c in m)
    de = sum(c["lang"] == "de" for c in m)
    assert 5 <= de <= 25, de
    assert [c["messages"][0]["content"] for c in o] == ["Task 0", "Task 2", "Task 4"], o  # nur Score 1.0
    assert all(c["messages"][1]["content"].startswith("```python") for c in o)
    assert sd.SOURCES["mbpp"][2] == sd.SOURCES["opencodeinstruct"][2] == "code"


# ============================================================================ SVG
def test_format_svg():
    raw = ('<!-- @license x -->\n<svg class="lucide lucide-house" xmlns="http://www.w3.org/2000/svg" width="24" '
           'height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path stroke="none" '
           'd="M0 0h24v24H0z" fill="none"/><path d="M3 10l9-7 9 7"/><g><circle cx="12" cy="12" r="3"/></g></svg>')
    out = sx.format_svg(raw)
    assert out.startswith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24"'), out
    assert "class=" not in out and "@license" not in out and "M0 0h24v24H0z" not in out, out
    assert '\n  <path d="M3 10l9-7 9 7" />\n  <g>\n    <circle cx="12" cy="12" r="3" />\n  </g>\n</svg>' in out, out
    ET.fromstring(out)
    assert sx.format_svg(out) == out  # idempotent
    # viewBox aus width/height, xlink bleibt erhalten, <style> und <text> bleiben lesbar
    out = sx.format_svg('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" '
                        'width="32" height="16"><style>.a{fill:red}</style><defs><path id="p" d="M0 0h4"/></defs>'
                        '<use xlink:href="#p"/><text x="1" y="2">A &amp; B</text></svg>')
    assert 'viewBox="0 0 32 16"' in out and 'xmlns:xlink="http://www.w3.org/1999/xlink"' in out, out
    assert '<use xlink:href="#p" />' in out and "<style>.a{fill:red}</style>" in out and "A &amp; B" in out, out
    out = sx.format_svg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -960 960 960" width="48" height="48">'
                        '<path d="M1 1"/></svg>', size=("24", "24"), fill="currentColor")
    assert 'width="24" height="24" fill="currentColor"' in out, out
    for bad in ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><script>alert(1)</script></svg>',
                '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1" onload="x()"/>',
                '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><image href="http://x/a.png"/></svg>',
                '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect fill="url(http://x/#a)"/></svg>',
                '<!DOCTYPE svg [<!ENTITY a "b">]><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>',
                '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>', "<html></html>", "<svg><path",
                '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1" xmlns:i="http://ns.adobe.com/x"><i:x/></svg>']:
        try:
            sx.format_svg(bad)
        except ValueError:
            continue
        raise AssertionError(f"ungültiges SVG angenommen: {bad}")
    assert sx.format_svg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 2"><rect fill="url(\'#g\')"/></svg>')
    try:
        sx.format_svg(raw, max_chars=50)
    except ValueError:
        pass
    else:
        raise AssertionError("max_chars nicht beachtet")


def test_icon_names_and_sets():
    assert sx.icon_name_de("arrow-left") == "Pfeil nach links"
    assert sx.icon_name_de("arrow-up-right") == "Pfeil nach rechts oben"
    assert sx.icon_name_de("bell-off") == "Glocke, durchgestrichen"
    assert sx.icon_name_de("circle-check-filled") == "Kreis mit Häkchen"
    assert sx.icon_name_de("home_2") == "Haus" and sx.icon_name_de("user-plus") == "Person mit Plus"
    assert sx.icon_name_de("file-xyz") is None and sx.icon_name_de("qwertz") is None
    assert sx.icon_name_de("timer_3", variants=False) is None and sx.icon_name_de("timer_3") == "Timer"
    svg = ('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" '
           'stroke="currentColor"><path d="M3 12h18"/></svg>')
    files = {"package/icons/house.svg": svg.encode(), "package/icons/github.svg": svg.encode(),
             "package/icons/broken.svg": b"<svg", "package/tags.json": json.dumps({"house": ["home", "living"]}).encode()}
    icons = sx.read_icon_set("lucide", files, "ISC")
    assert [i["name"] for i in icons] == ["house"] and icons[0]["tags"] == ["home", "living"], icons
    tab = {"package/icons.json": json.dumps({"bell": {"category": "System", "tags": ["alarm", 3]},
                                             "brand-x": {"category": "Brand", "tags": []}}).encode(),
           "package/icons/outline/bell.svg": svg.encode(), "package/icons/filled/bell.svg": svg.encode(),
           "package/icons/outline/brand-x.svg": svg.encode()}
    t = sx.read_icon_set("tabler", tab, "MIT")
    assert sorted((i["name"], i["style"]) for i in t) == [("bell", "filled"), ("bell", "outline")], t
    assert t[0]["tags"] == ["alarm", "3"]
    mat = {"package/outlined/home.svg": b'<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" '
                                        b'viewBox="0 -960 960 960"><path d="M1 1"/></svg>',
           "package/outlined/android.svg": svg.encode()}
    m = sx.read_icon_set("material", mat, "Apache-2.0")
    assert len(m) == 1 and 'width="24"' in m[0]["svg"] and 'fill="currentColor"' in m[0]["svg"], m
    convs = sx.icon_conversations(icons + t + m, seed=0)
    langs = Counter(c["lang"] for c in convs)
    assert langs == {"en": 4, "de": 4}, langs  # house, bell (2x), home: alle mit deutscher Bezeichnung
    for c in convs:
        q, a = c["messages"][0]["content"], c["messages"][1]["content"]
        assert a.startswith("```svg\n<svg xmlns=") and "\n```\n\n" in a and a.count("```") == 2, a
        ET.fromstring(a.split("```svg\n")[1].split("\n```")[0])
        if c["lang"] == "de":
            assert any(w in q for w in ("Haus", "Glocke")) and ("viewBox" in a), (q, a)
        else:
            assert any(w in q for w in ("house", "bell", "home")) and "an filled" not in q, q
    assert convs[0]["lang"] == "de"  # deutsche zuerst (seltener)


def test_svg_aixon_filter_and_credit():
    svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M1 1h4"/></svg>'

    def row(**kw):
        r = {"messages": [{"role": "user", "content": "SVG icon of a bell"}, {"role": "assistant", "content": svg}],
             "source": "svgrepo", "license": "MIT", "id": "svgrepo:1", "author": "A", "source_url": "https://x/1"}
        r.update(kw)
        return r

    rnd = random.Random(0)
    assert sx.svg_aixon_conversation(row(), rnd) is not None
    for bad in (row(source="sagoge"), row(source="svg-sophia"), row(license="CC-BY-NC-4.0"), row(license="GPL-3.0"),
                row(source="clker", license="CC0-1.0"), row(source="iconify", id="iconify:tabler:bell"),
                row(messages=[{"role": "user", "content": "x"}, {"role": "assistant", "content": "<svg"}])):
        assert sx.svg_aixon_conversation(bad, rnd) is None, bad
    assert sx.svg_aixon_conversation(row(source="iconify", id="iconify:mdi:bell", license="Apache-2.0"), rnd)
    c = sx.svg_aixon_conversation(row(license="CC-BY-4.0", author="Erika Beispiel"), rnd)
    assert c["credit"] == {"license": "CC-BY-4.0", "author": "Erika Beispiel", "url": "https://x/1", "id": "svgrepo:1"}
    assert "Erika" not in json.dumps(c["messages"])  # Namensnennung nie in der Antwort
    assert "```svg\n<svg xmlns=" in c["messages"][1]["content"]
    lines = [json.dumps(row(id=f"svgrepo:{i}", messages=[{"role": "user", "content": f"icon {i}"},
                                                         {"role": "assistant", "content": svg}])).encode()
             for i in range(20)] + [b"kein json", json.dumps(row(source="sagoge")).encode()]
    with _Patch(sx, stream_lines=lambda url, what: iter(lines)):
        got = list(sx.load_svg_aixon(10, seed=0))
    assert len(got) == 10 and {g["source"] for g in got} == {"svg_sft_aixon"}


def test_build_sft_writes_credits():
    tok = _tokenizer()
    convs = [{"messages": [{"role": "user", "content": f"Zeichne Kreis {i}"},
                           {"role": "assistant", "content": f"```svg\n<svg viewBox=\"0 0 {i} 1\"/>\n```"}],
              "lang": "de", "credit": {"license": "CC-BY-4.0", "author": f"Autor {i}", "url": f"https://x/{i}",
                                       "id": str(i)}} for i in range(3)]
    convs.append({"messages": [{"role": "user", "content": "Hallo"}, {"role": "assistant", "content": "Hi!"}],
                  "lang": "de"})
    with tempfile.TemporaryDirectory() as d:
        st = build_sft(tok, d, {"custom": {"conversations": convs, "repeat": 2}}, row_len=512, check_network=False,
                       log=lambda s: None)
        assert st["credits"] == 3 and st["by_lang"] == {"de": 8}, st
        rows = open(os.path.join(d, "credits.tsv"), encoding="utf-8").read().strip().split("\n")
        assert rows[0] == "source\tlicense\tauthor\turl\tid" and len(rows) == 4, rows
        assert rows[1].split("\t")[:3] == ["custom", "CC-BY-4.0", "Autor 0"], rows
        # neuer Lauf im selben Ordner ohne CC-BY-Zeilen: keine veraltete Liste stehen lassen
        st = build_sft(tok, d, {"custom": {"conversations": convs[3:]}}, row_len=512, check_network=False,
                       log=lambda s: None)
        assert st["credits"] == 0 and not os.path.exists(os.path.join(d, "credits.tsv"))


# ============================================================================ Prüfungs-Nachträge (v5)
def test_redirect_drops_token_and_ratelimit_wait():
    """HF_TOKEN geht nicht an das CDN (anderer Host), bleibt aber bei Weiterleitungen auf demselben Host;
    429 ohne Retry-After wartet bis zum neuen Fenster laut RateLimit-Kopf."""
    from kern import sft_data as sd
    h = sd._NoAuthRedirect()
    req = urllib.request.Request("https://huggingface.co/datasets/a/b/resolve/main/x.parquet",
                                 headers={"Authorization": "Bearer hf_test", "Range": "bytes=0-0"})
    cdn = h.redirect_request(req, None, 302, "Found", {}, "https://us.aws.cdn.hf.co/xet-bridge/abc?Signature=1")
    assert not cdn.has_header("Authorization") and cdn.get_header("Range") == "bytes=0-0", cdn.header_items()
    same = h.redirect_request(req, None, 307, "Temporary Redirect", {}, "https://huggingface.co/datasets/a/b/x2")
    assert same.get_header("Authorization") == "Bearer hf_test"
    err = lambda hdrs: urllib.error.HTTPError("https://huggingface.co/api", 429, "Too Many Requests", hdrs, None)
    assert sd._retry_after(err({"RateLimit": '"api";r=0;t=186'}), 0) == 187.0
    assert sd._retry_after(err({"Retry-After": "7", "RateLimit": '"api";r=0;t=186'}), 3) == 7.0
    assert sd._retry_after(err({"RateLimit": '"api";r=0;t=9999'}), 0) == sd._MAX_WAIT
    assert sd._retry_after(err({}), 2) == 20.0
    # 503 mit noch freiem Kontingent: nicht bis zum Fensterende warten
    e503 = urllib.error.HTTPError("https://huggingface.co/api", 503, "Unavailable", {"RateLimit": '"api";r=477;t=186'}, None)
    assert sd._retry_after(e503, 0) == 5.0
    assert sx._urlopen is sd._hf_open  # alle Zusatz-Downloads nutzen die sichere Weiterleitung


def test_stream_lines_resumes_after_silent_truncation():
    """Schließt der Server die Verbindung ohne Fehler zu früh (weniger Bytes als Content-Length), wird per
    Range weitergelesen statt die Datei still abzuschneiden."""
    data = b"".join(f'{{"i": {i}}}\n'.encode() for i in range(3000))
    ranges = []

    def opener(req, timeout=0):
        rng = req.get_header("Range")
        start = int(rng.split("=")[1].rstrip("-")) if rng else 0
        ranges.append(start)
        part = data[start:start + 9000]  # liefert höchstens 9000 Byte, kündigt aber den Rest an
        return _Resp(part, status=206 if start else 200,
                     headers={"Content-Length": str(len(data) - start),
                              **({"Content-Range": f"bytes {start}-{len(data) - 1}/{len(data)}"} if start else {})})

    os.environ.pop("KERN_SFT_CACHE", None)
    with _Patch(sx, _urlopen=opener, _sleep=lambda s: None):
        got = [json.loads(x)["i"] for x in sx.stream_lines("https://huggingface.co/x.jsonl", "t", retries=50) if x]
    assert got == list(range(3000)), (len(got), ranges[:5])
    assert len(ranges) > 3 and ranges[1] == 9000, ranges[:5]


def test_tldr_review_fixes():
    # Alternativen mit Leerzeichen bzw. zwischen Platzhaltern wären in Bash Pipes -> Beispiel verwerfen
    for bad in ("xml validate {{path/to/input1.xml|uri1 path/to/input2.xml|uri2 ...}}",
                'git fame --since "{{3 weeks ago|2021-05-13}}"', "trace -E {{class1}}|{{class2}} {{method}}"):
        try:
            sx.clean_tldr_command(bad)
        except ValueError:
            continue
        raise AssertionError(f"mehrdeutige Alternative angenommen: {bad}")
    assert sx.clean_tldr_command("ls {{-a|--all}}")[0] == "ls -a"
    # ein Platzhalter: Einzahl; zwei: Mehrzahl
    assert sx._ph_note(["pfad"], "de") == "Ersetze `pfad` durch deinen eigenen Wert."
    assert sx._ph_note(["file"], "en") == "Replace `file` with your own value."
    assert sx._ph_note(["a", "b"], "en") == "Replace `a` and `b` with your own values."
    # nennt die Beschreibung das Werkzeug schon, nennt die Frage es nicht noch einmal
    md = "# dunst\n\n> Notification daemon.\n\n- Start `dunst` in the background:\n\n`dunst &`\n"
    for seed in range(6):
        q = sx.tldr_conversations([("dunst.md", md)], "en", seed=seed)[0]["messages"][0]["content"]
        assert q.count("`dunst`") == 1 and q.startswith(("How", "What", "Show")), q


def test_nl2bash_review_fixes():
    assert sx.normalize_nl2bash("Recursively finds all files named core under /tmp", "find /tmp -name core")[0] == \
        "Recursively find all files named core under /tmp"
    assert sx.normalize_nl2bash("Exits the script with status code 3 now", "exit 3")[0].startswith("Exit the script")
    # $(...) nach -exec ohne Anführungszeichen wertet die äußere Shell aus -> falsch, verwerfen
    assert sx.normalize_nl2bash("Print the directory of each file named x.ext", "find . -name x.ext -exec echo $(dirname {}) \\;") is None
    assert sx.normalize_nl2bash("Print the directory of each file named x.ext",
                                "find . -name x.ext -exec sh -c 'echo $(dirname {})' \\;") is not None  # innere Shell: richtig
    assert sx.normalize_nl2bash("Count lines of all C and header files here",
                                "wc -l $(find . -name '*.[h|c|cpp]')") is None  # "|" in Zeichenklasse


def test_mbpp_german_frame():
    row = {"task_id": 7, "text": "Write a function to add two numbers.", "code": "def add(a, b):\n  return a + b",
           "test_list": ["assert add(1, 2) == 3"]}
    q = sx.mbpp_conversation(row, de=True)["messages"][0]["content"]
    assert q.split("\n\n")[0] in sx._MBPP_DE_LEAD and "Write a function to add two numbers." in q, q
    assert "Die Funktion soll diese Tests bestehen:" in q


def test_svg_empty_groups_and_brands():
    out = sx.format_svg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><g><path d="M1 1h2"/></g>'
                        '<g/><g><g/></g><defs/><g id="anker"/></svg>')
    assert out.count("<g") == 2 and "<defs" not in out and 'id="anker"' in out, out
    for n in ("browser-firefox", "browser-safari", "amd", "wikipedia", "github", "brand-x"):
        assert sx._is_brand("bootstrap", n), n
    assert not sx._is_brand("bootstrap", "house") and not sx._is_brand("material", "arrow_and_edge")


def _bench():
    he = [{"task_id": "HumanEval/0", "entry_point": "has_close_elements",
           "prompt": 'def has_close_elements(numbers, threshold):\n    """ Check if in given list of numbers, are any two '
                     'numbers closer to each other than given threshold.\n    >>> has_close_elements([1.0, 2.0], 0.5)\n'
                     '    False\n    """\n'}]
    mb = [{"task_id": 11, "text": "Write a python function to remove first and last occurrence of a given character "
                                  "from the string.", "test_list": ['assert remove_Occ("hello","l") == "heo"']}]
    return sx.BenchmarkFilter(he, mb)


def test_benchmark_filter():
    bf = _bench()
    u = lambda q, a="ok": [{"role": "user", "content": q}, {"role": "assistant", "content": a}]
    he_q = ("Complete: def has_close_elements(numbers, threshold): Check if in given list of numbers, are any two "
            "numbers closer to each other than given threshold.")
    assert bf.hit(u(he_q)) == "HumanEval/0"
    # gleicher Docstring-Text, aber ohne den Funktionsnamen: kein Treffer (Name ist Pflicht)
    assert bf.hit(u("Check if in given list of numbers, are any two numbers closer to each other than given threshold "
                    "in python")) is None
    assert bf.hit(u("Write a function to remove first and last occurrence of a given character from the string.")) \
        == "MBPP-test/11"
    assert bf.hit(u("Fix my code", "```python\nassert remove_Occ('hello','l')=='heo'\nassert remove_Occ(\"hello\",\"l\") == \"heo\"\n```")) \
        == "MBPP-test/11"
    for q in ("Write a python function to check whether a number is prime.", "Wie geht es dir?",
              "def is_prime(n):\n    return n > 1 and all(n % i for i in range(2, int(n ** 0.5) + 1))"):
        assert bf.hit(u(q)) is None, q


class _PatchLoad:
    """Ersetzt BenchmarkFilter.load (classmethod) und stellt den ursprünglichen Eintrag wieder her."""

    def __init__(self, fn):
        self.fn = fn

    def __enter__(self):
        self.old = sx.BenchmarkFilter.__dict__["load"]
        sx.BenchmarkFilter.load = classmethod(self.fn)
        return self

    def __exit__(self, *a):
        sx.BenchmarkFilter.load = self.old
        return False


def test_build_sft_drops_benchmark_tasks():
    from kern import sft_data as sd
    tok = _tokenizer()
    convs = [{"messages": [{"role": "user", "content": "Write a python function to remove first and last occurrence "
                                                       "of a given character from the string."},
                           {"role": "assistant", "content": "```python\ndef remove_Occ(s, ch): ...\n```"}], "lang": "en"}]
    convs += [{"messages": [{"role": "user", "content": f"Python: Quadrat von {i}?"},
                            {"role": "assistant", "content": f"{i * i}"}], "lang": "de"} for i in range(5)]

    def fake_loader(limit, seed=0):
        yield from (dict(c, source="fake_online") for c in convs[:limit])

    def broken(cls):
        raise SourceUnavailable("kein Netz")

    calls = []
    sd.SOURCES["fake_online"] = (fake_loader, {}, "code")
    try:
        with _Patch(sd, hf_reachable=lambda *a, **k: True), tempfile.TemporaryDirectory() as d:
            with _PatchLoad(lambda cls: (calls.append(1), _bench())[1]):
                st = build_sft(tok, d, {"fake_online": 10}, row_len=512, log=lambda s: None)
            assert calls and st["decontam"]["status"] == "ok", st["decontam"]
            s = st["sources"]["fake_online"]
            assert s["benchmark"] == 1 and s["unique_examples"] == 5 and st["total"]["benchmark"] == 1, s
            with _PatchLoad(broken):  # Bewertungsdaten nicht erreichbar: bauen, aber vermerken
                st = build_sft(tok, d, {"fake_online": 10}, row_len=512, log=lambda s: None)
                assert st["decontam"]["status"].startswith("nicht verfügbar") and \
                    st["sources"]["fake_online"]["unique_examples"] == 6, st["decontam"]
                try:
                    build_sft(tok, d, {"fake_online": 10}, row_len=512, log=lambda s: None, strict=True)
                except SourceUnavailable:
                    pass
                else:
                    raise AssertionError("strict=True hätte ohne Bewertungsdaten abbrechen müssen")
                st = build_sft(tok, d, {"fake_online": 10}, row_len=512, log=lambda s: None, decontaminate=False)
                assert st["decontam"]["status"] == "aus" and st["sources"]["fake_online"]["unique_examples"] == 6
        assert isinstance(sx.BenchmarkFilter.__dict__["load"], classmethod)  # Original wiederhergestellt
    finally:
        del sd.SOURCES["fake_online"]


def test_tldr_skips_untypeable_commands():
    # wörtliches "..." und an Text klebende Platzhalter ergäben Befehle, die man so nicht eingeben kann
    for bad in ("tar cf {{a.tar}} {{datei1 datei2 ...}}", "zstyle {{pattern}} {{value1 value2...}}",
                "sleep {{hours}}h", 'docker system prune --filter "until={{hours}}h{{minutes}}m"',
                "vncserver --geometry {{width}}x{{height}}", "qemu-img create {{image.img}} {{gigabytes}}G",
                "toolbox enter --release f{{version}}", "sudo evtest /dev/input/event{{number}}",
                "ldapdomaindump {{[-p|--password]}}{{password}} {{host}}"):
        try:
            sx.clean_tldr_command(bad)
        except ValueError:
            continue
        raise AssertionError(f"nicht eingebbarer Befehl angenommen: {bad}")
    for cmd, want in (("go test ./...", "go test ./..."),
                      ("git range-diff {{theirs}}...{{ours}}", "git range-diff theirs...ours"),
                      ("mysql -u {{user}} -p{{password}}", "mysql -u user -ppassword"),
                      ("gcc -I{{path/to/header}} {{file.c}}", "gcc -Ipath/to/header file.c"),
                      ("eog --geometry {{600}}x{{400}}", "eog --geometry 600x400"),
                      ('echo -e "{{red}}\\n{{green}}"', 'echo -e "red\\ngreen"'),
                      ("qm create {{100}} --net{{0}} virtio", "qm create 100 --net0 virtio"),
                      ("astyle {{[-s|--indent=spaces=]}}{{4}} {{a.c}}", "astyle --indent=spaces=4 a.c"),
                      ("sleep {{10}}s", "sleep 10s")):
        assert sx.clean_tldr_command(cmd)[0] == want, (cmd, sx.clean_tldr_command(cmd))
    # feste Werte wie true nennt der Hinweis nicht als "eigenen Wert"
    md = '# dconf\n\n> Tool.\n\n- Set a key:\n\n`dconf write /{{path/to/key}} "{{true}}"`\n'
    a = sx.tldr_conversations([("x.md", md)], "en", seed=0)[0]["messages"][1]["content"]
    assert "Replace `path/to/key` with your own value." in a and "`true`" not in a, a


def test_bash_instruct_drops_broken_commands():
    def row(q, a, g=None):
        return {"messages": [{"role": "user", "content": q}, {"role": "assistant", "content": a}], "variant_group": g or q}

    loop = '#!/usr/bin/env bash\nfor f in logs/*.gz; do\n    mv -- "$f" archive/\ndone'
    bad = [row("tsv", "cut -d, -f3 users.tsv | sort | uniq -c"), row("tsv2", "awk -F',' '{print $2}' data.tsv"),
           row("csv", "sort -k2 -n results.csv"), row("mv", loop),
           row("jpg", '#!/usr/bin/env bash\nfind . -name "*.jpg" -print0 | xargs -0 -n1 optipng'),
           row("jpeg", "optipng photo.jpeg")]
    good = [row("tsv ok", "awk -F'\\t' '{print $2}' data.tsv"), row("csv ok", "sort -t, -k2 -n results.csv"),
            row("csv nach tsv", "awk -F, -v OFS='\\t' '{$1=$1}1' in.csv > out.tsv"), row("mv einzeln", "mv *.png images/"),
            row("mv mkdir", loop.replace("for f", "mkdir -p archive\nfor f")),
            row("png", '#!/usr/bin/env bash\nfind . -name "*.png" -print0 | xargs -0 -n1 optipng'),
            row("gif", "optipng -o7 logo.gif")]
    got = [c["messages"][0]["content"] for c in sx.bash_instruct_conversations(bad + good, seed=0)]
    assert got == [r["messages"][0]["content"] for r in good], got
    # eine brauchbare Variante derselben Anfrage (variant_group) ersetzt die kaputte
    got = sx.bash_instruct_conversations([row("Spalte 3 zählen", "cut -d, -f3 a.tsv", "g"),
                                          row("Zähle Spalte 3", "cut -f3 a.tsv", "g")], seed=0)
    assert len(got) == 1 and "cut -f3 a.tsv" in got[0]["messages"][1]["content"], got


def test_mbpp_skips_faulty_tasks():
    row = {"task_id": 605, "text": "Write a function to check if the given integer is a prime number.",
           "code": "def prime_num(num):\n    return True", "test_list": []}
    assert sx.mbpp_conversation(row) is None and sx.mbpp_conversation(row, de=True) is None
    assert sx.mbpp_conversation({**row, "task_id": 606}) is not None


def test_code_contests_prefers_readable_solutions():
    golfed = ["n = input()\nfor x in n.split():print(x[::-1])\nprint('ok')",
              "i=input\nn = int(i())\nprint(n * (n + 1) // 2)",
              "t, x = map(int, input().split())\nprint('YNEOS'[x >= t::2])\nprint(x)",
              "exec(\"print(1)\\n\" * 3)\nprint(input())\nprint(2)",
              "import time\nstart = time.time()\nwhile time.time() - start < 1:\n    continue\nprint(input())",
              "from fractions import gcd\na, b = map(int, input().split())\nprint(gcd(a, b))",
              "count = int(input())\n[print(i) for i in range(count)]\nprint(count)"]
    assert not any(sx.readable_python(c) for c in golfed), [c for c in golfed if sx.readable_python(c)]
    assert sx.readable_python("n = int(input())\nif n % 2 == 0:\n    print('YES')\nelse:\n    print('NO')")
    short = "n=int(input())\na=list(map(int,input().split()))\nprint(max(a)-min(a)+n)"
    middle = ("count = int(input())\nvalues = list(map(int, input().split()))\n"
              "spread = max(values) - min(values)\nprint(spread + count)")
    longer = middle.replace("print(spread + count)", "total = spread + count\nanswer = total\nprint(answer)")
    assert sx.pick_python_solution([3, 3, 3], [short, longer, middle]) == middle  # nicht die kürzeste
    commented = middle.replace("print(", "# largest minus smallest value plus the count\nprint(")
    assert sx.pick_python_solution([3] * 4, [short, middle, commented, longer]) == commented
    helper = middle.replace("count = int", "def unused_helper():\n    return 0\n\n\ncount = int")
    assert sx.pick_python_solution([3, 3, 3], [helper, middle, longer]) != helper  # Vorlagen-Gerüst zuletzt
    assert sx.pick_python_solution([3, 3], ["x = 1\ny = 2", golfed[0]]) is None


def test_icon_answers_agree_with_requested_style():
    svg = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor">'
           '<path d="M1 1h4v1H1z"/></svg>')  # Linien-Icon aus Flächen (Bootstrap, Material)
    icons = [{"set": "bootstrap", "name": n, "style": s, "tags": [], "svg": svg, "license": "MIT"}
             for n, s in (("bell", "outline"), ("star-fill", "filled"))]
    seen = Counter()
    for seed in range(20):
        for c in sx.icon_conversations(icons, seed=seed):
            q, a = c["messages"][0]["content"], c["messages"][1]["content"]
            outline = "bell" in q or "Glocke" in q
            says_filled = "filled icon" in a or "gefülltes Icon" in a
            assert not (outline and says_filled), (q, a)
            assert not (re.search("outline|Linienstil", q) and not outline), q
            assert not (re.search("filled|gefüllt", q) and outline), q
            seen[(outline, says_filled)] += 1
    assert seen[(False, True)] > 0, seen  # gefüllte Icons heißen weiter so
    # "outline" im Namen ("check box outline blank"): auch in der gefüllten Variante nicht "gefüllt" antworten
    named = [{**icons[1], "set": "material", "name": "check-box-outline-blank"}]
    for seed in range(20):
        for c in sx.icon_conversations(named, seed=seed):
            assert "filled icon" not in c["messages"][1]["content"] and "gefülltes" not in c["messages"][1]["content"], c


def test_svg_aixon_drops_prompt_mismatch():
    ns = 'xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"'
    flat = f'<svg {ns}><path d="M1 1h4"/></svg>'  # ohne fill-Angabe schwarz gefüllt
    lines = f'<svg {ns} fill="none" stroke="currentColor"><path d="M1 1h4"/><line x1="1" y1="1" x2="2" y2="2"/></svg>'
    styled = f'<svg {ns}><path style="fill:none;stroke:#000000" d="M1 1h4"/></svg>'
    grad = (f'<svg {ns}><defs><linearGradient id="g"><stop offset="0" stop-color="red"/></linearGradient></defs>'
            '<path fill="url(#g)" d="M1 1h4"/></svg>')
    masked = (f'<svg {ns}><defs><mask id="m"><path fill="none" stroke="#fff" d="M1 1h4"/></mask></defs>'
              '<path fill="currentColor" mask="url(#m)" d="M0 0h24v24H0z"/></svg>')

    def conv(q, svg):
        row = {"messages": [{"role": "user", "content": q}, {"role": "assistant", "content": svg}],
               "source": "svgrepo", "license": "MIT", "id": "svgrepo:1"}
        return sx.svg_aixon_conversation(row, random.Random(0))

    gradient, nofill = "Draw a bell as a gradient-shaded vector icon.", "An outline bell. Stroke-based paths, no fills."
    solid = "Make a solid SVG icon of a bell."
    assert conv(gradient, flat) is None and conv(gradient, grad) is not None
    assert conv("A flat bell icon, no gradient.", flat) is not None
    assert conv(nofill, flat) is None and conv(nofill, masked) is None
    assert conv(nofill, lines) is not None and conv(nofill, styled) is not None
    assert conv(solid, lines) is None and conv(solid, flat) is not None
    assert conv("SVG icon of a bell", lines) is not None  # ohne Stilwunsch bleibt alles


def test_sources_registered():
    from kern.sft_data import OFFLINE_SOURCES, PLAN
    new = ["tldr_pages_en", "tldr_pages_de", "nl2bash", "bash_instruct_55k", "opencodeinstruct", "mbpp",
           "code_contests_py", "icon_svg", "svg_sft_aixon", "svg_basics", "python_basics", "shell_advanced"]
    for n in new:
        assert n in SOURCES and SOURCES[n][2] == "code" and n in PLAN, n
    assert {"svg_basics", "python_basics", "shell_advanced"} <= OFFLINE_SOURCES
    assert not {"tldr_pages_en", "icon_svg", "nl2bash"} & OFFLINE_SOURCES
    # Lader-Funktionen der Zusatzquellen sind erst beim Aufruf importiert, Namen bleiben lesbar
    assert SOURCES["icon_svg"][0].__name__ == "load_icon_svg"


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
