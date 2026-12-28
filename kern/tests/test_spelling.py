"""Tests für die Rechtschreib-Aufgaben (kern.spelling): Anteil fehlerfreier Sätze,
das/dass mit Komma, Verwechslungen, eingebaute Alltagssätze, Prompt-Varianten,
Antwortformat und Stimmigkeit der Änderungshinweise.

Ausführen:  python3 tests/test_spelling.py        (oder: pytest tests/test_spelling.py)
"""
import os
import random
import re
import sys
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from kern import spelling as sp
from kern.spelling import (BUILTIN_DE, BUILTIN_EN, CLEAN_ANSWER, CLEAN_P, DE_COMMON, DE_OLD, DE_PROMPTS, EN_COMMON,
                           EN_PROMPTS, builtin_sentences, corrupt_de, corrupt_en, good_sentences, make_task,
                           spelling_tasks)

_NOTE_WORD = re.compile(r"^[„\"](.+?)[“\"] → [„\"](.+?)[“\"]")


def _is_clean(task):
    return task["messages"][1]["content"] in CLEAN_ANSWER.values()


def _web_texts_de():
    """Synthetische, korrekte Webtext-Sätze (lang genug für good_sentences)."""
    subj = ["Der kleine Hund", "Die alte Nachbarin", "Ein junger Lehrer", "Die neue Kollegin", "Der freundliche Bäcker",
            "Eine große Familie", "Der müde Wanderer", "Die fleißige Studentin", "Ein erfahrener Arzt", "Der stille Junge"]
    verb = ["läuft jeden Morgen", "fährt am Wochenende", "geht nach der Arbeit", "spaziert im Sommer",
            "radelt bei schönem Wetter", "wandert im Herbst", "joggt vor dem Frühstück", "schlendert am Abend",
            "eilt nach dem Essen", "kommt oft"]
    place = ["durch den großen Park am Fluss.", "zum Markt in der Altstadt.", "an den Feldern vorbei zum See.",
             "über die Brücke in die Innenstadt.", "durch den Wald bis zum Aussichtsturm.",
             "zur Bibliothek neben dem Rathaus.", "entlang der Straße bis zum Bahnhof.",
             "in den Garten hinter dem Haus.", "zum Hafen an der Küste.", "auf den Hügel hinter dem Dorf.",
             "zur Schule am Ende der Straße.", "in das Café gegenüber der Kirche."]
    sents = [f"{s} {v} {p}" for s in subj for v in verb for p in place]
    return [" ".join(sents[i:i + 10]) for i in range(0, len(sents), 10)], set(sents)


# ============================================================================ Anteil fehlerfreier Sätze
def test_clean_p_value():
    assert CLEAN_P == 0.1, CLEAN_P


def test_clean_share_builtin():
    for lang in ("de", "en"):
        tasks = spelling_tasks([], lang, 3000, seed=7, mix_builtin=1.0)
        assert len(tasks) == 3000, (lang, len(tasks))
        share = sum(map(_is_clean, tasks)) / len(tasks)
        assert 0.07 <= share <= 0.13, (lang, share)


def test_clean_share_make_task():
    rnd = random.Random(11)
    sents = list(BUILTIN_DE)
    tasks = [t for t in (make_task(rnd.choice(sents), "de", rnd) for _ in range(5000)) if t]
    share = sum(map(_is_clean, tasks)) / len(tasks)
    assert 0.08 <= share <= 0.12, share
    assert len(tasks) >= 4900, len(tasks)  # Fehler lassen sich fast immer einbauen
    # Parameter clean_p wirkt
    tasks0 = [t for t in (make_task(rnd.choice(sents), "de", rnd, clean_p=0.0) for _ in range(500)) if t]
    assert not any(map(_is_clean, tasks0))
    tasks1 = [make_task(rnd.choice(sents), "de", rnd, clean_p=1.0) for _ in range(200)]
    assert all(map(_is_clean, tasks1))


def test_clean_share_web():
    texts, _ = _web_texts_de()
    tasks = spelling_tasks(texts, "de", 700, seed=3, mix_builtin=0.0)
    assert len(tasks) == 700, len(tasks)
    share = sum(map(_is_clean, tasks)) / len(tasks)
    assert 0.06 <= share <= 0.14, share


# ============================================================================ das/dass
def test_dass_with_comma():
    s = "Ich glaube, dass er morgen kommt."
    both = 0
    dass_notes = 0
    corrupted = 0
    for seed in range(400):
        t = make_task(s, "de", random.Random(seed))
        if not t or _is_clean(t):
            continue
        corrupted += 1
        q, a = t["messages"][0]["content"], t["messages"][1]["content"]
        assert s in a, a  # korrigierter Satz mit Komma und "dass"
        if "„das“ → „dass“" in a:
            dass_notes += 1
        if "glaube das er" in q or "glaube das er" in q.lower():
            both += 1
            assert ", dass" in a and "Komma vor „dass“ ergänzt" in a and "„das“ → „dass“ (Konjunktion)" in a, a
            lines = a.split("\n")
            assert lines[1] == s, lines  # korrigierter Satz zuerst
    assert both >= 50, both
    # das/dass wird bevorzugt gewählt, wenn der Satz "dass" enthält
    assert dass_notes / corrupted >= 0.6, (dass_notes, corrupted)


def test_dass_observed_failure():
    """Genau der Fall aus dem Modelltest: "Korrigiere: Ich glaube das er morgen kommt." """
    s = "Ich glaube, dass er morgen kommt."
    assert s in BUILTIN_DE
    hits = []
    for seed in range(3000):
        rnd = random.Random(seed)
        t = make_task(s, "de", rnd)
        if t and t["messages"][0]["content"] == "Korrigiere: Ich glaube das er morgen kommt.":
            hits.append(t)
    assert hits, "Fall nie erzeugt"
    a = hits[0]["messages"][1]["content"]
    assert a.split("\n")[1] == s and "Komma vor „dass“ ergänzt" in a, a


def test_dass_variants():
    rnd = random.Random(5)
    seen = Counter()
    for _ in range(500):
        bad, notes = corrupt_de("Dass du heute Zeit hast, freut mich sehr.", rnd, 1)
        if bad.startswith("Das du"):
            seen["start"] += 1
            assert "„Das“ → „Dass“ (Konjunktion)" in notes, notes
        bad, notes = corrupt_de("Das Buch, das ich gerade lese, ist spannend.", rnd, 1)
        if ", dass ich" in bad:
            seen["rel"] += 1
            assert any(n.startswith("„dass“ → „das“") for n in notes), notes
        bad, notes = corrupt_de("Ich bin sicher, dass wir das schaffen.", rnd, 1)
        if "sicher, das wir" in bad:
            seen["only_das"] += 1
            assert notes[0] == "„das“ → „dass“ (Konjunktion)", notes
        if "sicher dass wir" in bad:
            seen["only_comma"] += 1
            assert "Komma vor „dass“ ergänzt" in notes, notes
    assert all(seen[k] > 0 for k in ("start", "rel", "only_das", "only_comma")), seen


# ============================================================================ weitere Verwechslungen
def test_confusions():
    cases = [("Seit gestern ist das Wetter schön.", "Seid gestern", "„Seid“ → „Seit“"),
             ("Ihr seid immer herzlich willkommen.", "Ihr seit", "„seit“ → „seid“"),
             ("Er kommt morgen wieder.", "morgen wider", "„wider“ → „wieder“"),
             ("Das widerspricht allem, was du gestern gesagt hast.", "wiederspricht", "„wiederspricht“ → „widerspricht“"),
             ("Die Standardeinstellung ist meistens die beste.", "Standarteinstellung", "„Standarteinstellung“ →"),
             ("Am Ende des Tages war ich sehr müde.", "Am Ente", "„Am Ente“ → „Am Ende“"),
             ("Der Film ist gleich zu Ende.", "zu Ente", "„zu Ente“ → „zu Ende“"),
             ("Vielleicht regnet es morgen.", "Vieleicht", "„Vieleicht“ → „Vielleicht“")]
    for s, bad_part, note_part in cases:
        rnd = random.Random(1)
        found = False
        for _ in range(300):
            bad, notes = corrupt_de(s, rnd, 1)
            if bad_part in bad:
                found = True
                assert any(note_part in n for n in notes), (s, bad, notes)
        assert found, s


def test_no_invented_confusions():
    """Ente wird nie zu Ende, ihr/ihm werden nie vertauscht."""
    rnd = random.Random(2)
    for s in ["Auf dem Teich schwimmt eine Ente.", "Die Ente watschelt über die Wiese.",
              "Sie hat ihm sofort widersprochen.", "Ich kann ihm nicht widersprechen.", "Ihr seid echt nett.",
              "Kommt ihr heute Abend auch?"]:
        for _ in range(300):
            bad, _ = corrupt_de(s, rnd, 3)
            assert "Ende" not in bad or "Ende" in s, bad
            for w in ("ihm", "ihr", "ihn", "ihnen"):
                pat = rf"(?i)\b{w}\b"
                assert len(re.findall(pat, bad)) == len(re.findall(pat, s)), (s, bad)


# ============================================================================ eingebaute Sätze
def test_builtin_lists():
    de, en = builtin_sentences("de"), builtin_sentences("en")
    assert len(de) >= 150 and len(en) >= 60, (len(de), len(en))
    for lst in (de, en):
        assert len(set(lst)) == len(lst), [s for s, c in Counter(lst).items() if c > 1]
        norm = [re.sub(r"\W+", " ", s.lower()).strip() for s in lst]
        assert len(set(norm)) == len(norm), "Duplikate bis auf Satzzeichen/Groß-Klein"
        for s in lst:
            assert s == s.strip() and "  " not in s, repr(s)
            assert s[-1] in ".!?", s
            assert s[0].isupper(), s
            assert " ," not in s and " ." not in s and ",," not in s, s
    # Rückgabe ist eine Kopie
    de.append("x")
    assert len(builtin_sentences("de")) == len(BUILTIN_DE)
    try:
        builtin_sentences("fr")
        raise AssertionError("ValueError erwartet")
    except ValueError:
        pass


def test_builtin_de_rules():
    """Einfache Rechtschreibregeln, die alle eingebauten deutschen Sätze erfüllen müssen."""
    wrong = set(DE_COMMON.values()) | set(DE_OLD.values()) | {"Standart", "daß", "garnicht"}
    for s in BUILTIN_DE:
        words = set(re.findall(r"[\wäöüÄÖÜß]+", s))
        assert not (words & wrong), (s, words & wrong)
        assert not re.search(r"\b(Strasse|gross|heiss|Fuss|Spass|weiss|Grüsse)", s), s
        # vor "dass" steht ein Komma (oder es steht am Satzanfang)
        for m in re.finditer(r"\b[Dd]ass\b", s):
            assert m.start() == 0 or s[m.start() - 2:m.start()] == ", ", s
        # vor Nebensatz-Konjunktionen steht ein Komma (außer am Satzanfang)
        for c in ("weil", "obwohl", "sobald", "nachdem", "falls"):
            for m in re.finditer(rf"\b{c}\b", s):
                assert m.start() == 0 or s[m.start() - 2:m.start()] == ", ", (c, s)
        assert not re.search(r"\b(ihr|ihm)\s+(ihr|ihm)\b", s), s
    # seit/seid: "seid" nur mit "ihr" oder als Imperativ am Satzanfang ("Seid bitte leise")
    for s in BUILTIN_DE:
        if re.search(r"\b[Ss]eid\b", s):
            assert re.search(r"(?i)\bihr\b", s) or s.startswith("Seid "), s


def test_builtin_en_rules():
    wrong = set(EN_COMMON.values()) | {"dont", "cant", "wont", "doesnt", "didnt", "isnt", "alot"}
    for s in BUILTIN_EN:
        words = set(re.findall(r"[\w']+", s))
        assert not (words & wrong), (s, words & wrong)
        assert " i " not in s, s


def test_builtin_all_corruptible():
    """Jeder eingebaute Satz lässt sich verfälschen (sonst würde der Anteil korrekter Sätze steigen)."""
    for lang, lst, fn in (("de", BUILTIN_DE, corrupt_de), ("en", BUILTIN_EN, corrupt_en)):
        for i, s in enumerate(lst):
            ok = 0
            rnd = random.Random(i)
            for _ in range(20):
                bad, notes = fn(s, rnd, 1)
                ok += bool(notes) and bad != s
            assert ok >= 19, (lang, s, ok)


# ============================================================================ Mischung Web + eingebaut
def test_mix_builtin():
    texts, web_set = _web_texts_de()
    builtin = set(BUILTIN_DE)
    for mix in (0.3, 0.5):
        tasks = spelling_tasks(texts, "de", 600, seed=4, mix_builtin=mix)
        assert len(tasks) == 600, len(tasks)
        n_b = 0
        for t in tasks:
            q, a = t["messages"][0]["content"], t["messages"][1]["content"]
            if _is_clean(t):
                orig = next((s for s in builtin | web_set if s in q), None)
            else:
                orig = a.split("\n")[1]
            assert orig in builtin or orig in web_set, (q, a)
            n_b += orig in builtin
        assert abs(n_b / len(tasks) - mix) < 0.01, (mix, n_b)
    # Standardwert 0.3
    tasks = spelling_tasks(texts, "de", 400, seed=9)
    n_b = sum(1 for t in tasks if not _is_clean(t) and t["messages"][1]["content"].split("\n")[1] in builtin)
    n_b += sum(1 for t in tasks if _is_clean(t) and any(s in t["messages"][0]["content"] for s in builtin))
    assert abs(n_b / len(tasks) - 0.3) < 0.01, n_b
    # ohne Webtexte: Anteil bleibt erhalten (keine Aufgaben), mit 1.0 nur eingebaute
    assert spelling_tasks([], "de", 100, mix_builtin=0.3) == []
    assert len(spelling_tasks([], "en", 100, mix_builtin=1.0)) == 100
    # zu wenig Webtext: eingebaute Aufgaben werden anteilig gekürzt
    few = spelling_tasks(texts[:3], "de", 600, seed=1, mix_builtin=0.3)
    n_web = sum(1 for t in few if not _is_clean(t) and t["messages"][1]["content"].split("\n")[1] in web_set)
    assert 0 < len(few) < 600 and n_web < len(few), (len(few), n_web)
    for bad in (-0.1, 1.5):
        try:
            spelling_tasks([], "de", 10, mix_builtin=bad)
            raise AssertionError("ValueError erwartet")
        except ValueError:
            pass


def test_deterministic_and_unique():
    texts, _ = _web_texts_de()
    a = spelling_tasks(texts, "de", 300, seed=5)
    b = spelling_tasks(texts, "de", 300, seed=5)
    assert a == b
    tasks = spelling_tasks([], "de", 2000, seed=2, mix_builtin=1.0)
    qs = [t["messages"][0]["content"] for t in tasks]
    assert len(set(qs)) == len(qs), "doppelte Fragen"


# ============================================================================ Prompts und Antwortformat
def test_prompts():
    for p in ["Korrigiere: {x}", "korrigiere: {x}", "Ist das richtig so? {x}", "Bitte Rechtschreibung prüfen: {x}",
              "Stimmt die Rechtschreibung? {x}"]:
        assert p in DE_PROMPTS, p
    for p in ["Correct: {x}", "Is this right? {x}", "Check the spelling: {x}", "Is the spelling correct? {x}"]:
        assert p in EN_PROMPTS, p
    for p in DE_PROMPTS + EN_PROMPTS:
        assert p.count("{x}") == 1, p
    assert len(set(DE_PROMPTS)) == len(DE_PROMPTS) and len(set(EN_PROMPTS)) == len(EN_PROMPTS)
    # alle Varianten kommen tatsächlich vor
    tasks = spelling_tasks([], "de", 3000, seed=1, mix_builtin=1.0)
    used = Counter()
    for t in tasks:
        q = t["messages"][0]["content"]
        for p in DE_PROMPTS:
            pre, post = p.split("{x}")
            if q.startswith(pre) and q.endswith(post):
                used[p] += 1
    assert all(used[p] > 0 for p in DE_PROMPTS), [p for p in DE_PROMPTS if not used[p]]


def test_answer_format():
    for lang, lst, head_list, changes in (("de", BUILTIN_DE, sp.DE_HEADS, "Änderungen:"),
                                          ("en", BUILTIN_EN, sp.EN_HEADS, "Changes:")):
        rnd = random.Random(8)
        n_corr = 0
        for _ in range(600):
            s = rnd.choice(lst)
            t = make_task(s, lang, rnd)
            if t is None:
                continue
            assert t["source"] == f"spelling_{lang}" and t["lang"] == lang
            assert [m["role"] for m in t["messages"]] == ["user", "assistant"]
            q, a = t["messages"][0]["content"], t["messages"][1]["content"]
            if _is_clean(t):
                assert s in q and a == CLEAN_ANSWER[lang]
                continue
            n_corr += 1
            lines = a.split("\n")
            assert lines[0] in head_list, lines
            assert lines[1] == s, lines  # korrigierter Satz zuerst
            assert lines[2] == "" and lines[3] == changes, lines
            assert len(lines) >= 5 and all(l.startswith("- ") for l in lines[4:]), lines
            assert s not in q, (s, q)  # die Frage enthält den fehlerhaften Satz
        assert n_corr > 400


def test_notes_consistent():
    """Jeder Hinweis "falsch → richtig" stimmt: "falsch" steht im fehlerhaften, "richtig" im
    korrekten Satz (auch wenn mehrere Fehler im selben Satz stecken)."""
    for lang, lst, fn in (("de", BUILTIN_DE, corrupt_de), ("en", BUILTIN_EN, corrupt_en)):
        rnd = random.Random(13)
        for s in lst:
            for _ in range(15):
                bad, notes = fn(s, rnd, 3)
                assert bad != s and notes, (s, bad)
                assert len(notes) == len(set(notes)), notes
                for n in notes:
                    m = _NOTE_WORD.match(n)
                    if m:
                        wrong, right = m.group(1), m.group(2)
                        assert wrong in bad and right in s, (s, bad, n)
                        assert wrong != right, n
                    elif n.startswith("Komma vor „"):
                        c = n[len("Komma vor „"):n.index("“")]
                        assert s.count(f", {c}") > bad.count(f", {c}"), (s, bad, n)
                    elif n.startswith("Satzanfang groß: „") or n.startswith('capital letter at the start: "'):
                        w = re.search(r"[„\"](.+?)[“\"]", n).group(1)
                        assert s.startswith(w) and bad.startswith(w[0].lower() + w[1:]), (s, bad, n)
                    elif n == '"i" → "I"':
                        assert " i " in bad or " i'" in bad, (s, bad)
                    else:
                        raise AssertionError(f"unbekannter Hinweis: {n}")


def test_notes_in_reading_order():
    """Die Änderungen stehen in der Reihenfolge, in der sie im Satz vorkommen."""
    checked = 0
    for lang, lst, fn in (("de", BUILTIN_DE, corrupt_de), ("en", BUILTIN_EN, corrupt_en)):
        rnd = random.Random(21)
        for s in lst:
            for _ in range(10):
                _, notes = fn(s, rnd, 3)
                pos = []
                for n in notes:
                    m = _NOTE_WORD.match(n)
                    if m:
                        right = m.group(2)
                        if len(re.findall(rf"(?<!\w){re.escape(right)}(?!\w)", s)) != 1:
                            break
                        pos.append(re.search(rf"(?<!\w){re.escape(right)}(?!\w)", s).start())
                    elif n.startswith("Komma vor „"):
                        c = n[len("Komma vor „"):n.index("“")]
                        if s.count(f", {c} ") != 1:
                            break
                        pos.append(s.index(f", {c} ") + 2)
                    elif n.startswith("Satzanfang") or n.startswith("capital letter"):
                        pos.append(0)
                    else:
                        break
                else:
                    assert pos == sorted(pos), (s, notes, pos)
                    checked += 1
    assert checked > 1500, checked


def test_tables_sane():
    for table in (DE_COMMON, DE_OLD, EN_COMMON, sp.EN_APOSTROPHE):
        for good, bad in table.items():
            assert good != bad, good
    for good, bad in sp.EN_HOMOPHONES:
        assert good != bad


def test_good_sentences_unchanged():
    text = ("Das ist ein ausreichend langer Beispielsatz für den Test der Funktion. Kurz. "
            "Hier steht ein Link http://example.org im Satz, der wird verworfen. "
            "Noch ein langer Satz ohne Probleme, der am Ende einen Punkt hat.")
    out = good_sentences(text)
    assert out == ["Das ist ein ausreichend langer Beispielsatz für den Test der Funktion.",
                   "Noch ein langer Satz ohne Probleme, der am Ende einen Punkt hat."], out
    # Aufruf wie in sft_data.load_spelling (drei Positionsargumente)
    assert make_task(out[0], "de", random.Random(0)) is None or "messages" in make_task(out[0], "de", random.Random(0))



def test_no_false_errors():
    """Fachprüfung: keine "Fehler", die in Wahrheit zulässig sind (freigestelltes Komma, Zahlen,
    optionale Großschreibung, Schreibvarianten, Abkürzungen), und saubere Satzgrenzen."""
    cases_de = {
        "Im Garten wachsen viele Obstsorten, wie Äpfel und Birnen.": lambda n, b: any("„wie“" in x for x in n),
        "Das Projekt ist leider noch nicht fertig, wie gesagt.": lambda n, b: any("Komma" in x for x in n),
        "Wir treffen uns morgen früh am Bahnhof, wenn möglich.": lambda n, b: any("Komma" in x for x in n),
        "Ich bringe den Schlüssel morgen vorbei, falls nötig.": lambda n, b: any("Komma" in x for x in n),
        "In den 1990er Jahren lebten hier etwa 125000 Menschen.": lambda n, b: any(ch.isdigit() for x in n for ch in x),
        "Da hast du wirklich Recht, das war bei Weitem nicht klug.":
            lambda n, b: any("„recht“" in x or "„weitem“" in x for x in n),
        "Ich habe mich sehr über Deine Nachricht gefreut.": lambda n, b: "„deine“" in " ".join(n),
        "Die NATO wurde nach dem Krieg gegründet.": lambda n, b: "nATO" in b,
        "Zum Mittagessen gab es Spaghetti mit Thunfisch.":
            lambda n, b: bool(re.search(r"\b(?:Spagetti|Tunfisch)\b", b)),
    }
    cases_en = {
        "The colour of the travelled road was grey.": lambda n, b: bool(re.search(r"\b(?:color|traveled)\b", b)),
        "The theatre in the centre of town is closed.": lambda n, b: bool(re.search(r"\b(?:theater|center)\b", b)),
        "NASA launched a new rocket last week.": lambda n, b: "nASA" in b,
    }
    for cases, fn in ((cases_de, corrupt_de), (cases_en, corrupt_en)):
        rnd = random.Random(3)
        for s, bad_if in cases.items():
            for _ in range(400):
                b, n = fn(s, rnd, 3)
                assert not bad_if(n, b), (s, b, n)
    # eingebaute Sätze: "wie" leitet eine indirekte Frage ein, das Komma ist Pflicht
    rnd = random.Random(4)
    assert any("Komma vor „wie“ ergänzt" in corrupt_de("Ich weiß nicht, wie das funktioniert.", rnd, 1)[1]
               for _ in range(400))
    # Satzanfang mit Apostroph: der Hinweis nennt das ganze Wort
    rnd = random.Random(5)
    notes = [x for _ in range(300) for x in corrupt_en("Don't lose your ticket on the train.", rnd, 3)[1]]
    assert 'capital letter at the start: "Don\'t"' in notes and 'capital letter at the start: "Don"' not in notes
    # ", das ist": Demonstrativpronomen, kein Relativpronomen
    rnd = random.Random(6)
    notes = [x for _ in range(300) for x in corrupt_de("Er hat mir lange zugehört, das ist wirklich nett.", rnd, 2)[1]]
    assert "„dass“ → „das“ (Pronomen oder Artikel, keine Konjunktion)" in notes
    assert not any("Relativpronomen)" in x for x in notes)
    # Satzgrenzen: keine Bruchstücke nach Abkürzungen und Ordnungszahlen
    text = ("In vielen Regionen gibt es typische Gerichte, z. B. Eintopf mit Kartoffeln und Speck. "
            "Die Praxis von Dr. Becker liegt direkt neben dem Bahnhof der kleinen Stadt. "
            "Die Wiedervereinigung Deutschlands fand am 3. Oktober 1990 in Berlin statt. "
            "Im 19. Jahrhundert wuchs die Bevölkerung der Stadt sehr schnell an.")
    assert good_sentences(text) == [
        "In vielen Regionen gibt es typische Gerichte, z. B. Eintopf mit Kartoffeln und Speck.",
        "Die Praxis von Dr. Becker liegt direkt neben dem Bahnhof der kleinen Stadt.",
        "Die Wiedervereinigung Deutschlands fand am 3. Oktober 1990 in Berlin statt.",
        "Im 19. Jahrhundert wuchs die Bevölkerung der Stadt sehr schnell an."], good_sentences(text)
    assert not any(s.endswith("U.S.") for s in good_sentences(
        "Many families moved from Europe all the way to the U.S. Most of them travelled by ship."))
    # falsch dekodiertes UTF-8 aus Webtexten wird nicht als korrekter Satz übernommen
    assert good_sentences("Die Firma ist seit 2017 monatlich um etwa 6,5 ââ% gewachsen, sagt der Bericht. "
                          "Der Bericht ist fÃ¼r alle Mitarbeiter der Firma gedacht und frei lesbar.") == []
    # Schweizer ss-Schreibung wird für Deutsch nicht als korrekter Satz verwendet
    swiss = ["Die grosse Strasse führt direkt zum Bahnhof und weiter in die Altstadt hinein."] * 50
    tasks = spelling_tasks(swiss, "de", 20, seed=0, mix_builtin=0.0)
    assert not any("Strasse" in t["messages"][1]["content"] for t in tasks), tasks[:1]

# ============================================================================ Webtext-Sätze und Satzanfang
_ALT = ["Er sagte, daß er kommt.", "Das muß man wissen.", "Er mußte lange warten.", "Ein bißchen Salz fehlt.",
        "Der Schluß war gut.", "Der Fluß ist breit.", "Ihr Einfluß wuchs.", "Er wußte es schon.",
        "Der Prozeß begann.", "Sie läßt ihn warten.", "Das Schloß steht am See.", "Er ißt gern Brot.",
        "Die Schiffahrt ruht.", "Das ist rauh.", "Er kam heute abend zurück.", "Im übrigen war es still.",
        "Irgend etwas stimmt nicht.", "Sie gab ihm einen Tip."]
_NEU = ["Die Straße ist groß und breit.", "Er grüßt mit einem Gruß.", "Sie aß und saß draußen.", "Das Maß ist voll.",
        "Es macht Spaß, die Füße im Wasser zu kühlen.", "Die Fluten fließen schließlich in den See.",
        "Er ließ sie außer Acht, weil er weiß, dass es heiß ist.", "Am Gefäß stieß sie sich den Fuß.",
        "Die Schifffahrt ruht heute Abend.", "Im folgenden Abschnitt geht es um Muße und Buße.",
        "Ein süßer Kloß liegt auf dem Floß.", "Ein Strauß Rosen steht im Schoß der Preußin."]


def test_old_spelling_not_used():
    """Alte Rechtschreibung ist keine korrekte Vorlage; heutige Schreibungen mit ß bleiben."""
    for s in _ALT:
        assert sp._web_sentence(s, "de") is None, s
    for s in _NEU:
        assert sp._web_sentence(s, "de") == s, s
    assert not [s for s in BUILTIN_DE if sp._OLD_DE.search(s)]


def test_web_sentence_filters():
    for s, lang in (("und so ging es weiter bis zum Abend in der Stadt.", "de"),  # Bruchstück
                    ("Er kam (wie immer zu spät in die kleine Stadt.", "de"), ("Er sagte „Ja und ging davon.", "de"),
                    ("Er kam , sah und siegte in der großen Stadt.", "de"), ("Der Dichter († 1832) lebte hier.", "de"),
                    ("Die Stadt heißt auf Russisch Москва und liegt weit.", "de"),
                    ("the rest of a sentence that starts in the middle.", "en")):
        assert sp._web_sentence(s, lang) is None, (lang, s)
    assert sp._web_sentence("Er kam\u00a0spät\u00ad zurück.", "de") == "Er kam spät zurück."
    tasks = spelling_tasks([" ".join(_ALT)] * 20, "de", 30, seed=0, mix_builtin=0.0)
    assert tasks == [], tasks[:1]


# Fehlerhafte Originale, wie sie in Webtexten stehen (nachgebaut)
_KAPUTT_DE = [
    "Die Formel lautet , wobei die zweite Größe die Masse des Körpers angibt.",        # entfernte Formel
    "Der Wert ist gleich der Summe und ergibt sich direkt aus der Messung .",          # Leerzeichen vor Punkt
    "Die Fläche des Kreises ist damit proportional zu .",
    "Der Fluss ( ) entspringt in den Bergen und mündet später in den See.",            # leere Klammer
    "Die Gruppe spielte zunächst in Berlin.Danach löste sie sich leider auf.",          # Leerzeichen fehlt
    "Die Gemeinde hat heute etwa 500 Einwohner und und liegt direkt am Fluss.",
    "MEYER, H.: Die Geschichte der kleinen Stadt und ihrer Bewohner.",
    "Es war einfach Schicksal.“ Im selben Jahr sagte er: „Ich habe alles gegeben.",    # Zitat beginnt früher
]
_KAPUTT_EN = [
    "The value of the constant is set to , which is used again later on.",
    "Researchers have carefully compared all of the new results to .",
    "The sample was heated to a temperature of ( ) before it was tested.",
    "Open the folder with the settings.Click the button to continue the setup.",
    "Introduction to Operational Amplifiers An op amp is a voltage amplifying device.",  # Überschrift
    "HOW IT WORKS The researchers collected samples from many different places.",
    "Writer – Finishes a product that can be shown to other people or entered.",
    "Chipmunks are very curious, they can often be seen searching for food in parks.",  # Komma-Splice
    "The project was funded by a grant, however it is unclear how long it will last.",
    "This was a experiment that showed how people learn a new language.",
    "Its a common problem that many students face during their first year.",
    "He was born on the 34st day of the year in a small town near the coast.",
    "The committee has finally approved the. plan for the new school building.",
    "The Girl From Ipanema” became very popular, just like the song “Yesterday.",
    "Step 1: Make noise Make noise while you are walking in the woods.",              # doppelte Überschrift
    "Everybody knows that water is wet, that is why we dry our hands.",
    "Veterinary Significance When the flies approach the cattle become nervous.",     # Überschrift + Nebensatz
    "THE rising cost of fertiliser has made some farmers reduce production.",         # Initiale / Vorspann
    "Masonry masonry is carried out in three different ways in this region.",
    "12On that day the army marched down to the river and crossed it at once.",       # Versnummer
]
_GUT_DE = [
    "Der Wechsel von Brand- zu Körperbestattungen wurde in der Antike oft diskutiert.",
    "Die Ein- und Ausgänge des Gebäudes wurden im Jahr 2005 neu gestaltet.",
    "Am 12. Mai 1990 fand in der kleinen Stadt die erste freie Wahl statt.",
    "Sie rief „Komm sofort her!“ und lief dann schnell zum Haus zurück.",
    "Das Buch, das er mir geliehen hat, ist spannender als der Film.",
]
_GUT_EN = [
    "When the pump stops, the pressure in the pipe drops very quickly.",
    "The U.S. government announced new rules for air travel in 2019.",
    'She said, "We will come back tomorrow," and then she left the room.',
    "He works for LinkedIn and lives with his family in a small town.",
    "Another example: the first version of the program was written in two weeks.",
    "It is a small, quiet town, and the people who live there are friendly.",
    "“Seeing things helps,” says the engineer who leads the project.",
    "We had to try again and again and again until it finally worked.",
    "In fact, that is why we are here today to talk about it.",
]


def test_web_sentence_broken_originals():
    """Lücken, angeklebte Überschriften, Maschinentext und Komma-Splices sind keine korrekte Vorlage;
    ähnlich aussehende gute Sätze bleiben unverändert."""
    for lang, broken, good in (("de", _KAPUTT_DE, _GUT_DE), ("en", _KAPUTT_EN, _GUT_EN)):
        for s in broken:
            assert sp._web_sentence(s, lang) is None, (lang, s)
        for s in good:
            assert sp._web_sentence(s, lang) == s, (lang, s)


def test_web_sentence_open_quote():
    """Nur ein führendes Anführungszeichen ohne jedes Gegenstück entfällt (erster Satz eines längeren Zitats)."""
    for lang, s in (("en", '"The whole experience was amazing for all of us.'),
                    ("en", "“The whole experience was amazing for all of us."),
                    ("de", "„Das war für uns alle ein wirklich schöner Tag.")):
        assert sp._web_sentence(s, lang) == s[1:], s
    # hier gehört das führende Zeichen zum ersten Zitat; das zweite bleibt offen
    s = "“Seeing things helps,” he says. “A lot of the time it is hard to see."
    assert sp._web_sentence(s, "en") is None, sp._web_sentence(s, "en")


def test_good_sentences_line_breaks():
    """Überschriften-Zeilen kleben nicht am Satz, hart umgebrochene Sätze bleiben ganz, Listenzeichen fallen weg."""
    text = ("Our Mission For The Future\n"
            "We want every child to learn how to read before the age of eight.\n"
            "- Provide free books to all of the schools in the district.\n"
            "The results of the\nstudy show that reading every day improves the vocabulary of children.")
    assert good_sentences(text) == [
        "We want every child to learn how to read before the age of eight.",
        "Provide free books to all of the schools in the district.",
        "The results of the study show that reading every day improves the vocabulary of children."
    ], good_sentences(text)
    # nach einer langen Zeile ohne Satzzeichen ist der nächste Satzanfang unsicher
    text = ("This very long line has no punctuation at all and we cannot know where it really Ends\n"
            "Without that line this first sentence might be only a fragment. The second sentence of the same paragraph is kept.")
    assert good_sentences(text) == ["The second sentence of the same paragraph is kept."], good_sentences(text)


def test_clean_only_short_and_from_flawless_texts():
    """"Keine Fehler" nur für kürzere Sätze aus Texten, in denen nichts verworfen wurde."""
    _, sents = _web_texts_de()
    sents = sorted(sents)
    good, mixed = sents[::2], sents[1::2]
    long_tail = " während die anderen Leute aus dem Dorf noch lange in ihren warmen Betten liegen und von den nächsten Ferien am Meer träumen."
    long = [s[:-1] + "," + long_tail for s in good[:200]]
    assert all(sp.CLEAN_MAX_LEN < len(s) <= 220 for s in long), (min(map(len, long)), max(map(len, long)))
    texts = [" ".join(good[i:i + 10]) for i in range(0, len(good), 10)]
    texts += [" ".join(mixed[i:i + 9] + [_KAPUTT_DE[0]]) for i in range(0, len(mixed), 9)]
    texts += [" ".join(long[i:i + 10]) for i in range(0, len(long), 10)]
    random.Random(0).shuffle(texts)
    tasks = spelling_tasks(texts, "de", 700, seed=2, mix_builtin=0.0)
    assert len(tasks) == 700, len(tasks)
    clean = [t["messages"][0]["content"] for t in tasks if _is_clean(t)]
    assert 0.06 <= len(clean) / len(tasks) <= 0.14, len(clean)
    assert not any(long_tail in q for q in clean), "langer Satz als fehlerfrei"
    assert not any(s in q for q in clean for s in mixed), "Satz aus einem fehlerhaften Text als fehlerfrei"


def test_case_start_moderate():
    """Ein klein geschriebener Satzanfang passt fast immer; er darf trotzdem nur in wenigen Aufgaben stehen."""
    for lang, lst, fn in (("de", BUILTIN_DE, corrupt_de), ("en", BUILTIN_EN, corrupt_en)):
        rnd = random.Random(31)
        n = case = only = 0
        for s in lst:
            for _ in range(20):
                _, notes = fn(s, rnd, rnd.choice([1, 2, 3]))
                if notes:
                    hits = [x for x in notes if x.startswith(("Satzanfang", "capital letter"))]
                    n, case, only = n + 1, case + bool(hits), only + (bool(hits) and len(notes) == 1)
        assert 0.03 <= case / n <= 0.25 and only / n <= 0.1, (lang, case / n, only / n)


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
