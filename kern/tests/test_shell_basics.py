"""Tests für die kuratierten Shell- und Bash-Aufgaben (kern.shell_basics).

Prüft Umfang (Aufgaben, Skripte, Frage-Varianten), eindeutige Fragen, Code-Blöcke in jeder
Antwort, die Bash-Syntax JEDES ```bash-Blocks mit "bash -n", die ls-la-Aufgabe und das
Gesprächsformat von shell_conversations().

Ausführen:  cd kern && python3 tests/test_shell_basics.py
"""
import os
import re
import shutil
import subprocess
import sys
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from kern.shell_basics import SOURCE, all_tasks, shell_conversations

_BLOCK = re.compile(r"```(\w*)\n(.*?)\n```", re.S)


def _answers():
    """Alle Antworttexte: (Aufgaben-ID, Sprache, Teil, Text), Nachfragen eingeschlossen."""
    for t in all_tasks():
        for lang in ("de", "en"):
            yield t.id, lang, "antwort", t.answer(lang)
            for i, f in enumerate(t.follow):
                yield t.id, lang, f"nachfrage{i}", f.answer(lang)


def _norm(q):
    """Vergleichsform einer Frage: klein, Satzzeichen am Rand weg, Leerraum vereinheitlicht."""
    return re.sub(r"\s+", " ", q.lower()).strip(" ?!.:,–-")


def test_counts():
    tasks = all_tasks()
    scripts = [t for t in tasks if t.kind == "skript"]
    assert len(tasks) >= 160, len(tasks)
    assert len(scripts) >= 40, len(scripts)
    assert {t.kind for t in tasks} == {"befehl", "skript"}
    for t in tasks:
        assert 3 <= len(t.q_de) <= 5, (t.id, len(t.q_de))
        assert 3 <= len(t.q_en) <= 5, (t.id, len(t.q_en))
        assert all(q.strip() == q and q for q in t.q_de + t.q_en), t.id
    ids = Counter(t.id for t in tasks)
    assert max(ids.values()) == 1, [i for i, n in ids.items() if n > 1]
    print(f"  {len(tasks)} Aufgaben, davon {len(scripts)} Skripte, "
          f"{sum(1 for t in tasks if t.follow)} mit Nachfrage")


def test_unique_questions():
    seen = {}
    dups = []
    for t in all_tasks():
        for q in t.q_de + t.q_en:
            k = _norm(q)
            if k in seen:
                dups.append((q, seen[k], t.id))
            seen[k] = t.id
    assert not dups, dups[:10]


def test_every_answer_has_code_block():
    for tid, lang, part, a in _answers():
        blocks = _BLOCK.findall(a)
        assert blocks, (tid, lang, part)
        assert a.startswith("```bash\n"), (tid, lang, part)
        assert all(tag == "bash" for tag, _ in blocks), (tid, lang, part)
        assert all(code.strip() for _, code in blocks), (tid, lang, part)
        assert a.count("```") % 2 == 0, (tid, lang, part)
        expl = _BLOCK.sub("", a).strip()
        assert 20 <= len(expl) <= 600, (tid, lang, part, len(expl))
        assert not any(c in a for c in "«»§"), (tid, lang, part)   # Sprachmarker vollständig ersetzt


def test_scripts_have_shebang():
    for t in all_tasks():
        if t.kind != "skript":
            continue
        for lang in ("de", "en"):
            code = _BLOCK.findall(t.answer(lang))[0][1]
            assert code.startswith("#!/bin/bash\n"), (t.id, lang)


def test_languages_differ():
    """Deutsche und englische Antworten unterscheiden sich (Erklärung ist übersetzt)."""
    for t in all_tasks():
        assert t.answer("de") != t.answer("en"), t.id
        de = _BLOCK.sub("", t.answer("de"))
        en = _BLOCK.sub("", t.answer("en"))
        assert de != en, t.id


def test_bash_syntax():
    bash = shutil.which("bash")
    assert bash, "bash nicht gefunden"
    n = 0
    errors = []
    for tid, lang, part, a in _answers():
        for tag, code in _BLOCK.findall(a):
            if tag != "bash":
                continue
            n += 1
            p = subprocess.run([bash, "-n"], input=code, text=True, capture_output=True, timeout=30)
            if p.returncode != 0:
                errors.append((tid, lang, part, p.stderr.strip()))
    assert not errors, errors[:5]
    print(f"  {n} bash-Blöcke mit bash -n geprüft")


def test_ls_la_task():
    want = "Wie liste ich alle Dateien in einem Ordner auf (auch versteckte)?"
    hits = [t for t in all_tasks() if want in t.q_de]
    assert len(hits) == 1, len(hits)
    t = hits[0]
    code = _BLOCK.findall(t.answer("de"))[0][1]
    assert code.strip() in ("ls -la", "ls -A", "ls -lA", "ls -al"), code
    assert "ls -la" in t.answer("en")
    # die beobachtete Problemfrage landet bei derselben Aufgabe
    assert "Wie liste ich alle Dateien in einem Ordner mit Bash auf?" in t.q_de


def test_conversations():
    convs = shell_conversations(500)
    assert len(convs) == 500
    by_lang = Counter(c["lang"] for c in convs)
    assert by_lang == {"de": 275, "en": 225}, by_lang
    answers = {(t.id, lang): t.answer(lang) for t in all_tasks() for lang in ("de", "en")}
    allowed = set(answers.values())
    allowed |= {f.answer(lang) for t in all_tasks() for f in t.follow for lang in ("de", "en")}
    follow = 0
    for c in convs:
        assert set(c) == {"messages", "source", "lang"}, c.keys()
        assert c["source"] == SOURCE == "shell_basics"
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
    assert len({c["messages"][0]["content"] for c in convs}) > 250   # viele verschiedene Fragen
    # deterministisch mit festem Seed, anders mit anderem Seed
    assert shell_conversations(50, seed=3) == shell_conversations(50, seed=3)
    assert shell_conversations(50, seed=3) != shell_conversations(50, seed=4)
    assert Counter(c["lang"] for c in shell_conversations(20, de_share=1.0)) == {"de": 20}
    print(f"  500 Gespräche, {follow} mit Nachfrage")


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
