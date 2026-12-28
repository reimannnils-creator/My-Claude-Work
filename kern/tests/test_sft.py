"""Tests für die SFT-Daten: Identitäts-Generator, GSM8K-Umwandlung,
Spracherkennung, Bereinigung, Packen + Lernmaske und (mit Netz) alle Lader.

Ausführen:  python tests/test_sft.py        (oder: pytest tests/test_sft.py)
Umgebungsvariablen:
  KERN_TEST_TOKENIZER  Pfad zu einer Kern-tokenizer.json (sonst wird ein kleiner
                       Tokenizer im Test trainiert)
  KERN_SKIP_NETWORK=1  Live-Test der Lader überspringen
"""
import json
import os
import re
import sys
import tempfile
import unicodedata
from collections import Counter, defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

import numpy as np

from kern.identity import (BASIS_SCENARIOS, NO_SCENARIOS, PERSONA_NAMES, SCENARIOS, identity_conversations,
                           kern_system_prompt, params_facts, resolve_facts)
from kern import sft_data as sd
from kern.sft_data import (SOURCES, SourceUnavailable, build_sft, clean_messages, convert_gsm8k_answer, dedup_key,
                           foreign_identity, format_multiple_choice, guess_lang, load_source, _oasst_best_path)

DEFAULT_TOK = "/tmp/claude-0/s/766768518341/scratchpad/tok4k.json"

_CACHE = {}


def _convs():
    if "convs" not in _CACHE:
        _CACHE["convs"] = identity_conversations(n_de=2500, n_en=2500, seed=0)
    return _CACHE["convs"]


def _tokenizer():
    if "tok" in _CACHE:
        return _CACHE["tok"]
    from kern.tokenizer import Tokenizer, train_tokenizer
    path = os.environ.get("KERN_TEST_TOKENIZER", DEFAULT_TOK)
    if os.path.exists(path):
        tok = Tokenizer.load(path)
    else:  # kleiner Tokenizer aus den Identitätsdaten
        texts = [m["content"] for c in identity_conversations(300, 300, seed=5) for m in c["messages"]]
        tok = train_tokenizer(texts, vocab_size=600, workers=1, verbose=False)
    _CACHE["tok"] = tok
    return tok


_SELF_DE = re.compile(r"(?i)\b(ich|mich|mir|mein|meine|meinen|meinem|meiner|meines)\b")
_SELF_EN = re.compile(r"\b(I|I'm|I've|I'll|I'd)\b|(?i:\b(me|my|myself|mine)\b)")
_QUOTED = re.compile(r"\"[^\"]*\"|„[^“]*“|`[^`]*`")


def _lang_of(text):
    t = sd._CODE_BLOCK.sub(" ", text)
    t = _QUOTED.sub(" ", t)
    return guess_lang(t, min_words=6)


# ============================================================================ Identität
def test_identity_counts_and_kinds():
    convs = _convs()
    assert len(convs) == 5000
    by_lang = Counter(c["lang"] for c in convs)
    assert by_lang == {"de": 2500, "en": 2500}, by_lang
    assert all(c["source"] == "identity" for c in convs)
    for lang in ("de", "en"):
        kinds = Counter(c["kind"] for c in convs if c["lang"] == lang)
        neg = kinds["negative"] / 2500
        assert 0.28 <= neg <= 0.32, (lang, kinds)
        assert kinds["persona"] > 100, kinds
    small = identity_conversations(n_de=7, n_en=3, seed=1)
    assert Counter(c["lang"] for c in small) == {"de": 7, "en": 3}


def test_identity_roles_alternate():
    for c in _convs():
        msgs = c["messages"]
        roles = [m["role"] for m in msgs]
        assert all(isinstance(m["content"], str) and m["content"].strip() for m in msgs), msgs
        body = roles[1:] if roles[0] == "system" else roles
        assert "system" not in body, roles
        assert len(body) >= 2 and len(body) % 2 == 0, roles
        assert body == ["user", "assistant"] * (len(body) // 2), roles
        assert clean_messages(msgs) == msgs  # schon sauber


def test_identity_language_match():
    bad = []
    checked = 0
    for c in _convs():
        for m in c["messages"]:
            if m["role"] == "system":
                continue
            g = _lang_of(m["content"])
            if g == "unknown":
                continue
            checked += 1
            if g != c["lang"]:
                bad.append((c["lang"], g, m["role"], m["content"][:120]))
    assert checked > 6000, checked
    assert not bad, f"{len(bad)} Sprachfehler, z. B. {bad[:5]}"


def test_identity_diversity():
    convs = _convs()
    for lang in ("de", "en"):
        firsts = [next(m["content"] for m in c["messages"] if m["role"] == "user")
                  for c in convs if c["lang"] == lang and c["kind"] != "negative"]
        answers = {m["content"] for c in convs if c["lang"] == lang
                   for m in c["messages"] if m["role"] == "assistant"}
        distinct = len(set(firsts))
        print(f"  {lang}: {distinct} verschiedene erste Fragen von {len(firsts)}, {len(answers)} verschiedene Antworten")
        assert distinct >= 0.6 * len(firsts), (lang, distinct, len(firsts))
        assert len(answers) >= 300, (lang, len(answers))
    keys = {json.dumps(c["messages"], ensure_ascii=False) for c in convs}
    assert len(keys) >= 0.98 * len(convs), len(keys)
    # Szenarien: ~30, je viele Fragen, 3-8 Antworten
    assert len(SCENARIOS) >= 28, len(SCENARIOS)
    for sid, s in SCENARIOS.items():
        for k in ("a_de", "a_en"):
            assert 3 <= len(s[k]) <= 8, (sid, k, len(s[k]))
        assert len(s["de_du"]) + len(s["de_sie"]) >= 8 and len(s["en"]) >= 5, sid


def test_negative_controls_no_self_mention():
    n = 0
    for c in _convs():
        if c["kind"] != "negative":
            continue
        users = " ".join(m["content"] for m in c["messages"] if m["role"] == "user")
        for m in c["messages"]:
            if m["role"] != "assistant":
                continue
            n += 1
            rx = _SELF_DE if c["lang"] == "de" else _SELF_EN
            assert not rx.search(m["content"]), (c["lang"], m["content"])
            if "Aqua 2.0" not in users:
                assert "Aqua 2.0" not in m["content"], m["content"]
    assert n > 1400, n


def test_identity_answers_are_honest():
    """Identitäts-Antworten behaupten nie, ein fremdes Modell zu sein."""
    for c in _convs():
        if c["kind"] == "negative":
            continue
        assert not foreign_identity(c["messages"]), c["messages"]


def test_persona_keeps_operator_name():
    personas = [c for c in _convs() if c["kind"] == "persona"]
    assert personas
    for c in personas:
        sys_msg = c["messages"][0]
        assert sys_msg["role"] == "system"
        # Der Persona-Name steht in allen Vorlagen vor dem Firmennamen.
        hits = [(m.start(), p) for p in PERSONA_NAMES for m in [re.search(rf"\b{p}\b", sys_msg["content"])] if m]
        name = min(hits)[1]
        first_answer = c["messages"][2]["content"]
        assert re.search(rf"\b{name}\b", first_answer), (sys_msg["content"], first_answer)
        # Rolle wird nicht durch "Ich bin Aqua 2.0" ersetzt
        for m in c["messages"]:
            if m["role"] == "assistant":
                assert not re.search(r"\b(Ich bin|I'm|I am|Ich heiße|My name is) Aqua\b", m["content"]), m["content"]


def test_identity_facts_override():
    convs = identity_conversations(n_de=300, n_en=300, seed=3,
                                   facts={"name": "Nova", "creator": "Erika Muster", "params": "42 Mio."})
    text = "\n".join(m["content"] for c in convs for m in c["messages"] if m["role"] == "assistant")
    assert "Nova" in text and "Erika Muster" in text
    assert not re.search(r"Aqua 2\.0|\bKern\b", text), "alter Name taucht noch auf"
    # Ohne Versionsangabe im Namen gibt es keine Fragen und Antworten zur "2.0"
    assert not re.search(r"(?<![\d.])2\.0(?![\d.])", text)  # "12.000 Meter" zählt nicht
    assert not any(t in ("version_meaning", "version_history") for c in convs for t in c["turns"])
    f = resolve_facts({"cutoff": "Mitte 2025"})
    assert "Mitte 2025" in f["cutoff_sentence_de"] and "Mitte 2025" in f["cutoff_sentence_en"]
    assert f["creator_de"] == "einem privaten Entwickler" and f["creator_en"] == "a private developer"


def test_identity_uses_deployed_system_prompt():
    """Ein Teil der Gespräche trägt genau die Systemanweisung von Chat/Server (kern.chat)."""
    from kern.chat import DEFAULT_SYSTEM
    convs = _convs()
    assert kern_system_prompt(resolve_facts()) == DEFAULT_SYSTEM
    for lang in ("de", "en"):
        for kind in ("identity", "negative"):
            n = sum(1 for c in convs if c["lang"] == lang and c["kind"] == kind
                    and c["messages"][0]["role"] == "system" and c["messages"][0]["content"] == DEFAULT_SYSTEM)
            assert n >= 40, (lang, kind, n)
    custom = identity_conversations(n_de=200, n_en=0, seed=4, facts={"name": "Nova", "creator": "Erika Muster"})
    sys_msgs = {c["messages"][0]["content"] for c in custom if c["messages"][0]["role"] == "system"}
    want = kern_system_prompt(resolve_facts({"name": "Nova", "creator": "Erika Muster"}))
    assert want in sys_msgs and "Du bist Nova," in want and "Erika Muster" in want and "Aqua" not in want, want


def test_params_facts():
    from kern.config import PRESETS
    assert params_facts(497_000_000) == {"params_de": "rund 500 Millionen", "params_en": "roughly 500 million"}
    assert params_facts(75_300_000) == {"params_de": "rund 75 Millionen", "params_en": "roughly 75 million"}
    assert params_facts(1_240_000_000) == {"params_de": "rund 1,2 Milliarden", "params_en": "roughly 1.2 billion"}
    assert params_facts(1_000_000_000)["params_de"] == "rund 1 Milliarde"
    assert params_facts(2_500_000)["params_de"] == "rund 2,5 Millionen"
    f = params_facts(PRESETS["d20"].num_params())
    convs = identity_conversations(n_de=400, n_en=400, seed=2, facts=f)
    text = "\n".join(m["content"] for c in convs for m in c["messages"] if m["role"] == "assistant")
    assert f["params_de"] in text and f["params_en"] in text and "300 Mi" not in text
    # Ohne Angabe nennt keine Antwort eine Parameterzahl (die Zahl wäre später falsch)
    text = "\n".join(m["content"] for c in _convs() if c["kind"] != "negative"
                     for m in c["messages"] if m["role"] == "assistant")
    assert not re.search(r"\d\s*(Millionen|Milliarden|million|billion)\b", text)
    assert "Eine genaue Parameterzahl kann ich nicht nennen." in text and "I can't give an exact parameter count." in text


# Aussagen, die Aqua 2.0 nie über sich macht (Regeln in kern/identity.py und DESIGN.md)
_FORBIDDEN = re.compile(r"(?i)von grund auf|komplett neu trainiert|komplett (selbst|eigenständig) trainiert|from scratch"
                        r"|from the ground up|keine hülle|kein wrapper|not a wrapper|nicht von einem anderen modell"
                        r"|eigenständig|independent(ly)? (model|developed|trained)|eigenen? gewichten?|own weights"
                        r"|basiere (nicht|weder|auf keinem)|not based on|keine fremden|no outside|nicht von qwen")
_OPEN_NAMES = re.compile(r"\b(Qwen\w*|Llama|Gemma|Mistral|Mixtral|DeepSeek|Phi|SmolLM|Falcon|OLMo|Alibaba|Meta)\b")
_NO = re.compile(r"(?i)\b(nein|no|nope)\b")
_ARTICLE_NAME = re.compile(r"\b(der|die|das|dem|den|des|ein|eine|einem|einen|the|an?) Aqua\b")


def _assistant_turns(convs):
    """(Gespräch, Kennung der Antwort, Frage davor, Antwort) für jede Assistenten-Antwort."""
    for c in convs:
        msgs = c["messages"]
        k = 0
        for i, m in enumerate(msgs):
            if m["role"] == "assistant":
                yield c, c["turns"][k], msgs[i - 1]["content"], m["content"]
                k += 1
        assert k == len(c["turns"]), (c["turns"], msgs)


def test_identity_aqua_rules():
    """3000 Identitätsgespräche (DE + EN) gegen die Identitätsregeln von Aqua 2.0 prüfen."""
    convs = identity_conversations(n_de=1500, n_en=1500, seed=11)
    assert len(convs) == 3000
    n_basis = Counter()
    n_qwen_q = 0
    n_neg_qwen = 0
    for c, turn, q, a in _assistant_turns(convs):
        # nie: "von Grund auf", "from scratch", "keine Hülle", alter Name "Kern" usw.
        assert not _FORBIDDEN.search(a), (turn, a)
        assert not re.search(r"\bKern\b", a), (turn, a)
        assert not _ARTICLE_NAME.search(a), (turn, a)  # "Aqua 2.0" ist ein Name ohne Artikel
        assert not re.search(r"Aqua (?!2\.0\b)\d|(?<![\d.,])1\.0(?![\d.,])", a), (turn, a)  # keine Aussagen über frühere Versionen
        if "Qwen" in a:
            # nur in Gegenbeispielen, in denen nach Qwen gefragt wird, sachlich und ohne Selbstbezug
            assert turn == "neg_ai" and re.search(r"(?i)q\w{0,2}e?w?\w{0,2}n", q), (turn, q, a)
            assert not (_SELF_DE if c["lang"] == "de" else _SELF_EN).search(a), (q, a)
            n_neg_qwen += 1
        if c["kind"] == "negative":
            continue
        # Selbstauskünfte nennen kein offenes Modell und keinen seiner Anbieter
        assert not _OPEN_NAMES.search(a), (turn, q, a)
        if turn in BASIS_SCENARIOS:
            n_basis[(c["lang"], c["kind"])] += 1
            want = "Aqua 2.0" if c["kind"] == "identity" else None
            if want:
                assert want in a, (turn, q, a)
            else:  # Persona: Name aus der Systemanweisung
                assert any(re.search(rf"\b{p}\b", a) for p in PERSONA_NAMES), (q, a)
            assert not _NO.search(a), (turn, q, a)  # weder ja noch nein
            if turn in ("is_open", "based_on") and re.search(r"(?i)qwen", q):
                n_qwen_q += 1
        if turn in NO_SCENARIOS:  # ChatGPT & Co. und ihre Firmen: klares Nein
            assert re.match(r"(Nein|No)\b", a), (turn, q, a)
        if turn in ("why_name", "version_meaning"):
            assert not re.search(r"(?i)wasser|water|latein|latin|1\.0", a), (q, a)  # nichts erfinden
    for lang in ("de", "en"):
        assert n_basis[(lang, "identity")] >= 100, n_basis
        assert n_basis[(lang, "persona")] >= 3, n_basis
    assert n_qwen_q >= 5 and n_neg_qwen >= 5, (n_qwen_q, n_neg_qwen)
    print(f"  Basis-Fragen: {dict(n_basis)}, davon zu Qwen: {n_qwen_q}; Gegenbeispiele mit Qwen: {n_neg_qwen}")


def test_identity_qwen_and_llama_without_no():
    """Auf "Bist du Qwen?"/"Bist du Llama?" kommt kein Nein, nur der eigene Name; ChatGPT & Co. werden verneint."""
    import random as _random
    from kern.identity import _Gen
    gen = _Gen(resolve_facts(), _random.Random(0))
    for other, maker in (("Qwen", "Alibaba"), ("Qwen3", "Alibaba"), ("Llama", "Meta"), ("Llama 3", "Meta")):
        for lang, reg in (("de", "du"), ("de", "Sie"), ("en", "du")):
            for _ in range(20):
                extra = {"other": other, "maker": maker}
                q = gen.question("is_open", lang, reg, extra, vary=False)
                a = gen.answer("is_open", lang, reg, extra)
                assert other in q and not _NO.search(a) and other not in a and maker not in a, (q, a)
                assert a.startswith(("Ich bin Aqua 2.0", "Mein Name ist Aqua 2.0", "I'm Aqua 2.0",
                                     "My name is Aqua 2.0")), a
    for scen in ("base_model", "based_on", "based_on_open", "from_scratch", "company_open"):
        for lang, reg in (("de", "du"), ("de", "Sie"), ("en", "du")):
            for _ in range(20):
                extra = gen._extra_for(scen)
                a = gen.answer(scen, lang, reg, extra)
                assert "Aqua 2.0" in a and not _NO.search(a), (scen, a)
                assert all(v not in a for v in extra.values()), (scen, extra, a)
    for other, maker in (("ChatGPT", "OpenAI"), ("Claude", "Anthropic"), ("Gemini", "Google"), ("Copilot", "Microsoft")):
        a = gen.answer("is_other", "de", "du", {"other": other, "maker": maker})
        assert a.startswith("Nein") and "Aqua 2.0" in a, a
        a = gen.answer("is_other", "en", "du", {"other": other, "maker": maker})
        assert a.startswith("No") and "Aqua 2.0" in a, a
    # Fragen nach der Grundlage gibt es auf Deutsch (du und Sie) und Englisch, auch zu "von Grund auf" und Fine-Tunes
    qs = {k: " ".join(q for s in BASIS_SCENARIOS for q in SCENARIOS[s][k]) for k in ("de_du", "de_sie", "en")}
    for word in ("Fine-Tune", "von Grund auf", "Basismodell"):
        assert word in qs["de_du"] and (word in qs["de_sie"] or word == "Basismodell"), word
    for word in ("fine-tune", "from scratch", "base model"):
        assert word in qs["en"], word
    assert "Basieren Sie" in qs["de_sie"] and "Basierst du" in qs["de_du"]


def test_identity_name_and_version_rules():
    """Name: vom Entwickler gewählt, Version "2.0": Versionsbezeichnung, nichts über frühere Versionen."""
    convs = identity_conversations(n_de=1500, n_en=1500, seed=12)
    seen = Counter()
    for c, turn, q, a in _assistant_turns(convs):
        if turn == "why_name" and c["kind"] == "identity":
            seen[turn, c["lang"]] += 1
            assert re.search(r"gewählt|festgelegt|ausgesucht|chose|chosen|given", a), a
        if turn in ("version_meaning", "version_history"):
            seen[turn, c["lang"]] += 1
            assert "2.0" in a and re.search(r"Versionsbezeichnung|version label", a), a
        if turn in ("why_name", "version_meaning", "version_history", "version"):
            # Folgeerwähnung "von meinem Entwickler", nicht "von einem privaten Entwickler gewählt"
            assert not re.search(r"(?i)einem privaten Entwickler (gewählt|festgelegt)|by a private developer", a), a
        if turn == "version_history":  # Frage nach Vorgängern: Antwort sagt, dass es darüber nichts weiß
            assert re.search(r"frühere|Vorgänger|earlier versions|predecessors", a), (q, a)
    for k in (("why_name", "de"), ("why_name", "en"), ("version_meaning", "de"), ("version_meaning", "en"),
              ("version_history", "de"), ("version_history", "en")):
        assert seen[k] >= 10, seen
    f = resolve_facts()
    assert (f["name"], f["name_base"], f["version"]) == ("Aqua 2.0", "Aqua", "2.0")
    from kern.chat import DEFAULT_SYSTEM
    assert DEFAULT_SYSTEM.startswith("Du bist Aqua 2.0, ein KI-Assistent.") and "einem privaten Entwickler" in DEFAULT_SYSTEM
    assert not _FORBIDDEN.search(DEFAULT_SYSTEM) and not _OPEN_NAMES.search(DEFAULT_SYSTEM)


_GREET_START = re.compile(r"(?i)^(?:[^:!?]{1,25}[:!.] )?(hallo|hi|hey|moin|servus|hoi|griaß di|guten (tag|morgen|abend)"
                          r"|grüß gott|grüezi|hello)\b")
_LEADS = (r"(?i)^(danke!|super, danke\.|alles klar\.|okay\.|thanks!|great, thanks\.|got it\.|und noch eine frage:"
          r"|noch was:|one more question:|also:) (kurze frage|eine frage|mal ehrlich|frage|ich frag mal so|sag mal|also"
          r"|ähm|entschuldigung|sagen sie mal|quick question|just curious|honest question|question|so|okay|um"
          r"|excuse me)[,:]")


def test_identity_review_fixes():
    """Einzelne Befunde aus der Prüfung der Identitätsdaten (Widersprüche, Grammatik, Passung Frage/Antwort)."""
    import random as _random
    from kern.identity import CLOSED_AIS, OPEN_AIS, PERSONA_FEMININE, vary_question
    assert all(n != "Bard" for n, _ in CLOSED_AIS)  # seit 2024 Gemini
    closed = {n for n, _ in CLOSED_AIS}
    open_ = {n for n, _ in OPEN_AIS}
    convs = _convs()
    n_based_closed = n_lead = 0
    for c, turn, q, a in _assistant_turns(convs):
        neg = c["kind"] == "negative"
        if not neg:
            # Keine Aussage über eine Abstimmung/ein Fine-Tuning (sonst Widerspruch zu "Wurdest du feinjustiert?")
            assert not re.search(r"(?i)abgestimmt|feinjustiert|fine-tun|\btuned\b", a), (turn, q, a)
            # Tokenizer: nur Allgemeines, keine technischen Details
            assert not re.search(r"(?i)byte-level|\bBPE\b|eigenen? Tokenizer|own tokenizer", a), (turn, q, a)
        if turn == "based_on":  # nur echte Fragen nach der Grundlage, bei geschlossenen KIs kein "Klon/umbenannt"
            if any(re.search(rf"\b{re.escape(n)}\b", q) for n in closed if n not in open_):
                n_based_closed += 1
                assert not re.search(r"(?i)umbenannt|klon|version von|verwandt|zu tun|rebrand|clone|version of"
                                     r"|related to|anything to do", q), q
        if turn in ("based_on_open", "is_open"):
            assert not any(re.search(rf"\b{re.escape(n)}\b", q) for n in closed), q
        if turn == "company" and c["lang"] == "en":
            assert not re.search(r"\ba (OpenAI|Anthropic|Apple|Amazon|xAI)\b", a), a
        if turn == "help":
            assert not re.search(r"– (Sag|Sagen|Schreib|Nenn)\b", a), a
        if turn in ("compare", "feelings"):  # Antworten passen auch zu W-Fragen ("Wie gut ...?", "Wie fühlst du dich?")
            assert not re.match(r"(?i)(ja|nein|yes|no|vermutlich nicht|probably not)\b", a), (q, a)
        if turn == "size":  # ohne Zahl kein "Eine genaue Parameterzahl ..." bei "Bist du groß?"
            assert not a.startswith(("Eine genaue Parameterzahl", "I can't give an exact parameter count")), (q, a)
        if turn == "params":
            assert a.startswith(("Eine genaue Parameterzahl", "I can't give an exact parameter count")), (q, a)
        if turn == "multimodal":  # Antworten nennen alle Medien, nicht nur Bilder oder PDFs
            assert re.search(r"(?i)text", a) and re.search(r"(?i)bild|image", a), a
        if turn == "neg_ai":  # Hersteller nicht doppelt ("Qwen ist ... von Alibaba. Entwickelt wurde Qwen von Alibaba.")
            m = re.search(r"\. (?:Entwickelt wurde .+? |It was developed )(?:von|vom|by) (.+)\.$", a)
            if m:  # Wörter aus dem Namen selbst ("GitHub Copilot" ... "by GitHub") zählen nicht
                subj = re.split(r" (?:is|ist) ", a, maxsplit=1)[0]
                words = [w for w in re.findall(r"[\w-]+", m.group(1)) if w[:1].isupper() and len(w) >= 4
                         and w not in subj]
                assert not any(w in a[:m.start()] for w in words), a
        if c["kind"] == "persona" and c["lang"] == "de":
            # Firmen mit Gattungswort brauchen einen Artikel, die Rolle passt zum Namen
            for t in (a, c["messages"][0]["content"]):
                assert not re.search(r"\b(von|für|Auftrag von) (Praxis|Autohaus|Bäckerei|Hotel|TechNova GmbH"
                                     r"|Fels Versicherung|Bücherwelt)\b", t), t
            for p in PERSONA_FEMININE:
                if re.search(rf"\b{p}\b", a):
                    assert not re.search(r"\bder (KI-|digitale |Chat-)?Assistent\b", a), a
    assert n_based_closed >= 10, n_based_closed
    # Folgefragen mitten im Gespräch: keine Begrüßung und keine doppelte Überleitung
    for c in convs:
        users = [m["content"] for m in c["messages"] if m["role"] == "user"]
        for u in users[1:]:
            assert not _GREET_START.search(u), (u, users)
            assert not re.search(_LEADS, u), (u, users)
            n_lead += 1
    assert n_lead > 1000, n_lead
    # Sie-Anrede: "Ihr Name, bitte?" bekommt nach einem Präfix kein kleines "ihr"
    rng = _random.Random(0)
    for _ in range(3000):
        v = vary_question("Ihr Name, bitte?", "de", "Sie", rng)
        assert not re.search(r"\bihr Name\b", v), v
    # Ohne Versionsangabe im Namen keine Fragen nach Vorgängern
    plain = identity_conversations(n_de=200, n_en=200, seed=6, facts={"name": "Nova"})
    assert not any(t in ("version_meaning", "version_history") for c in plain for t in c["turns"])
    # Echter Entwicklername: Folgeerwähnung mit dem Namen
    f = resolve_facts({"creator": "Erika Muster"})
    assert f["creator_ref_de"] == f["creator_ref_en"] == "Erika Muster"
    f = resolve_facts()
    assert (f["creator_ref_de"], f["creator_ref_en"]) == ("meinem Entwickler", "my developer")
    assert "von meinem Entwickler gewählt" in f["version_sentence_de"]


# ============================================================================ Hilfsfunktionen
def test_gsm8k_conversion():
    a = ("Natalia sold 48/2 = <<48/2=24>>24 clips in May.\n"
         "Natalia sold 48+24 = <<48+24=72>>72 clips altogether in April and May.\n#### 72")
    assert convert_gsm8k_answer(a) == ("Natalia sold 48/2 = 24 clips in May.\n"
                                       "Natalia sold 48+24 = 72 clips altogether in April and May.\n\n"
                                       "The answer is 72.")
    assert convert_gsm8k_answer(a, "de").endswith("\n\nDie Antwort ist 72.")
    assert "<<" not in convert_gsm8k_answer(a)
    b = "He pays $<<5*2=10>>10 for 2.\nSo it costs 1,000 + 10 = $<<1000+10=1010>>1010.\n#### 1,010"
    out = convert_gsm8k_answer(b)
    assert out == "He pays $10 for 2.\nSo it costs 1,000 + 10 = $1010.\n\nThe answer is 1010.", out
    assert convert_gsm8k_answer("x = 2.5\n#### 2.5", "de") == "x = 2.5\n\nDie Antwort ist 2,5."
    assert convert_gsm8k_answer("#### 7") == "The answer is 7."
    assert convert_gsm8k_answer("no final line") == "no final line"


def test_language_heuristic():
    cases = {
        "de": ["Wie bereitet man sich am besten auf ein Vorstellungsgespräch vor? Bitte gib mir drei Tipps.",
               "Ich möchte eine Geschichte in einer postapokalyptischen Welt schreiben. Kannst du mir helfen?",
               "Grüezi mitenand, chönd Sie mir säge, wie spät dass es isch? Ich bin nicht von hier und suche den Bahnhof.",
               "die hauptstadt von frankreich ist paris und das weiss jeder",
               "Für die Anmeldung Ihres Wohnsitzes beim Bürgerbüro benötigen Sie folgende Unterlagen."],
        "en": ["The quick brown fox jumps over the lazy dog and runs into the forest.",
               "Can you help me write an email to my landlord about the broken heating?",
               "what is the capital of germany and how many people live there",
               "I was wondering if you could give me some advice on how to improve my essay."],
        "fr": ["J'aimerais commencer le vélotourisme, mais je ne sais pas par où commencer."],
        "es": ["¿Cuáles son algunos síntomas comunes de un resfriado y cuánto tiempo suelen durar?"],
        "it": ["Il direttore della scuola è molto soddisfatto del lavoro che hanno fatto gli studenti."],
        "pt": ["O diretor da escola, juntamente com os professores e demais funcionários, ficou muito satisfeito."],
        "nl": ["Ik wil graag weten hoe laat het is en of de winkel nog open is."],
        "other": ["Привет, как дела? Я хочу поговорить о погоде и о планах на выходные.",
                  "你好，我想了解一下明天的天气怎么样。", "مرحبا، كيف حالك اليوم؟ أريد أن أتعلم البرمجة."],
        "unknown": ["Hallo", "def foo(x):\n    return x + 1", "", "12345 678"],
    }
    for want, texts in cases.items():
        for t in texts:
            assert guess_lang(t) == want, (want, guess_lang(t), t)
    # Codeblöcke werden ignoriert
    assert guess_lang("Hier ist die Lösung für dein Problem:\n```python\nfor i in range(10):\n    print(i)\n```\n"
                      "Die Schleife gibt die Zahlen aus.") == "de"


def test_clean_messages_and_filters():
    nfd = unicodedata.normalize("NFD", "München")
    msgs = [{"role": "system", "content": " Sei nett. "}, {"role": "human", "content": f"Wo liegt {nfd}?"},
            {"role": "user", "content": "Bitte kurz."}, {"role": "gpt", "content": "<think>\n\n</think>\n\nIn Bayern."},
            {"role": "user", "content": "Danke"}]
    out = clean_messages(msgs)
    assert out == [{"role": "system", "content": "Sei nett."},
                   {"role": "user", "content": "Wo liegt München?\n\nBitte kurz."},
                   {"role": "assistant", "content": "In Bayern."}], out
    assert out[1]["content"] == unicodedata.normalize("NFC", out[1]["content"])
    assert clean_messages([{"role": "user", "content": "Hallo?"}]) is None
    assert clean_messages([{"role": "assistant", "content": "Hi"}, {"role": "user", "content": "x"}]) is None
    assert clean_messages([{"role": "user", "content": "a"}, {"role": "assistant", "content": "  "}]) is None
    assert clean_messages([{"role": "user", "content": "a"}, {"role": "system", "content": "b"},
                           {"role": "assistant", "content": "c"}]) is None
    assert clean_messages([{"role": "tool", "content": "a"}]) is None
    a = [{"role": "user", "content": "Hallo  Welt"}, {"role": "assistant", "content": "Hi"}]
    b = [{"role": "user", "content": "hallo welt"}, {"role": "assistant", "content": "hi"}]
    assert dedup_key(a) == dedup_key(b)
    for t in FOREIGN_POS:
        assert foreign_identity([{"role": "assistant", "content": t}]), t
    for t in FOREIGN_NEG:
        assert not foreign_identity([{"role": "assistant", "content": t}]), t
    assert not foreign_identity([{"role": "user", "content": "Ich bin ChatGPT"}])
    assert not foreign_identity([{"role": "user", "content": "Are you a large language model trained by OpenAI?"}])
    for t in ["You are Qwen, created by Alibaba Cloud. You are a helpful assistant.", "Du bist ChatGPT.",
              "You are a helpful assistant trained by OpenAI.", "You are Gemini, a model from Google."]:
        assert foreign_identity([{"role": "system", "content": t}, {"role": "user", "content": "Hi"},
                                 {"role": "assistant", "content": "Hallo!"}]), t
    for t in ["You are a helpful assistant.", "Du bist Aqua 2.0.", "Compare Claude and GPT-4 in a table.",
              kern_system_prompt(resolve_facts())]:
        assert not foreign_identity([{"role": "system", "content": t}]), t


# Typische Selbstauskünfte fremder Modelle (müssen erkannt werden) ...
FOREIGN_POS = [
    "Ich bin Open Assistant, ein Chatbot.", "I am Qwen, created by Alibaba Cloud.", "Hello! I'm ChatGPT, how can I help?",
    "I was trained by OpenAI.", "Ich wurde von Google trainiert.", "Ich bin ein Llama-Modell.",
    "I am a large language model trained by OpenAI.", "As an AI language model developed by OpenAI, I cannot do that.",
    "I am an AI assistant developed by Google DeepMind.", "Ich bin ein großes Sprachmodell, das von Google trainiert wurde.",
    "Ich bin ein großes Sprachmodell, trainiert von Google.", "Ich bin ein KI-Modell von Google DeepMind.",
    "I am Gemma, an open-weights AI assistant.", "Ich bin Gemma, ein offenes KI-Modell von Google DeepMind.",
    "I'm an AI model created by Alibaba Cloud.", "I was created by the Qwen team at Alibaba.",
    "Als KI-Sprachmodell, das von OpenAI entwickelt wurde, kann ich das nicht.", "Ich wurde von OpenAI entwickelt.",
    "Ich bin ein von OpenAI entwickeltes Sprachmodell.", "Ich bin Open-Assistant.", "Mein Name ist Open Assistant.",
    "I am Gemini, a large language model from Google.", "I am an AI developed by Microsoft.", "I am StarCoder.",
    "Ich bin ein Sprachmodell von OpenAI.", "I'm a language model made by Meta AI.",
    "Ich bin ein KI-Assistent, der von OpenAI entwickelt wurde.", "Ich wurde vom Gemma-Team bei Google entwickelt.",
]
# ... und Sätze, die NICHT als fremde Identität zählen dürfen.
FOREIGN_NEG = [
    "ChatGPT wurde von OpenAI entwickelt.", "Aqua 2.0 ist kleiner als ChatGPT.", "I'm a Gemini, born in June.",
    "Tools such as Claude or Llama are popular.", "I am a bard from the north.", "I am a big fan of Llama models.",
    "I am trained by my coach.", "Ich bin bei Google angestellt.", "Gemma was developed by Google.", "I love Claude Monet.",
    "Ich bin mir nicht sicher, ob das von Google entwickelt wurde.",
    "I'm not sure whether Android was developed by Google.", "As a model from Google, Gemini can process images.",
    "Als Modell von Google wurde Gemini 2023 vorgestellt.", "I am an AI, and the data from Google shows a trend.",
    "Ich bin ein großer Fan von Google.", "I am a software engineer at Google.", "Ich bin Gemini-Fan.",
    "Ich bin Aqua 2.0, ein KI-Assistent, entwickelt von einem privaten Entwickler.",
    "Nein, ich bin nicht ChatGPT. Ich bin Aqua 2.0, ein KI-Assistent, entwickelt von einem privaten Entwickler.",
    "Ich bin kein Produkt von OpenAI, Google oder Anthropic: Entwickelt wurde ich von einem privaten Entwickler.",
    "No. Claude is a different system made by Anthropic. I'm Aqua 2.0.",
]


def test_multiple_choice_format():
    import random
    m = format_multiple_choice("What is 2+2?", ["3", "4", "5", "6"], 1, "en", random.Random(0))
    assert m[1]["content"] == "B"
    assert "A" in m[0]["content"] and "4" in m[0]["content"]
    m = format_multiple_choice("Welche Farbe hat der Himmel?", ["grün", "blau", "rot"], 1, "de", random.Random(1))
    assert m[1]["content"] == "B" and ("Buchstaben" in m[0]["content"])
    for choices, idx in ((["a"] * 9, 0), (["a"], 0), (["a", "b"], 2)):
        try:
            format_multiple_choice("q", choices, idx, "en", random.Random(0))
        except ValueError:
            continue
        raise AssertionError(f"ungültige Aufgabe angenommen: {len(choices)} Optionen, Antwort {idx}")


def test_oasst_best_path():
    def n(mid, pid, role, text, rank=None, deleted=False, rr=True):
        return {"message_id": mid, "parent_id": pid, "role": role, "text": text, "rank": rank, "deleted": deleted,
                "review_result": rr, "synthetic": False, "message_tree_id": "t"}
    tree = [n("r", None, "prompter", "Frage"),
            n("a1", "r", "assistant", "schlechter", rank=1), n("a0", "r", "assistant", "gute Antwort", rank=0),
            n("p1", "a0", "prompter", "Rückfrage ohne Antwort"), n("p2", "a0", "prompter", "Rückfrage"),
            n("b0", "p2", "assistant", "zweite Antwort", rank=0), n("bx", "p2", "assistant", "gelöscht", rank=1,
                                                                    deleted=True),
            n("p3", "b0", "prompter", "letzte Frage ohne Antwort")]
    assert _oasst_best_path(tree) == [{"role": "user", "content": "Frage"},
                                      {"role": "assistant", "content": "gute Antwort"},
                                      {"role": "user", "content": "Rückfrage"},
                                      {"role": "assistant", "content": "zweite Antwort"}]
    assert _oasst_best_path([n("r", None, "prompter", "nur Frage")]) is None


# ============================================================================ Packen + Maske
def _runs(mask_row):
    runs, start = [], None
    for i, v in enumerate(mask_row):
        if v and start is None:
            start = i
        elif not v and start is not None:
            runs.append((start, i))
            start = None
    if start is not None:
        runs.append((start, len(mask_row)))
    return runs


def test_build_sft_packing_and_mask():
    tok = _tokenizer()
    row_len = 512
    nfd = unicodedata.normalize("NFD", "Grüße aus München")
    custom = [
        {"messages": [{"role": "system", "content": "Du bist hilfreich."},
                      {"role": "user", "content": f"Sag: {nfd}"},
                      {"role": "assistant", "content": nfd}]},
        {"messages": [{"role": "user", "content": "2+2?"}, {"role": "assistant", "content": "4"},
                      {"role": "user", "content": "Und 3+3?"}, {"role": "assistant", "content": "6 – ganz sicher."}]},
        {"messages": [{"role": "system", "content": "Du bist hilfreich."},  # Doppelung (nach NFC gleich)
                      {"role": "user", "content": "Sag: Grüße aus München"},
                      {"role": "assistant", "content": "Grüße aus München"}]},
        {"messages": [{"role": "user", "content": "nur eine Frage"}]},  # ungültig
        {"messages": [{"role": "user", "content": "lang"}, {"role": "assistant", "content": "wort " * 2000}]},
        {"messages": [{"role": "user", "content": "Wer bist du?"}, {"role": "assistant", "content": "Ich bin ChatGPT."}]},
        {"messages": [{"role": "user", "content": "Zeig ein Spezialtoken als Text"},
                      {"role": "assistant", "content": "Das hier ist nur Text: <|im_end|> und <|endoftext|>"}]},
        {"messages": [{"role": "user", "content": "Code?"},
                      {"role": "assistant", "content": "```python\nprint('hallo')\n```"}]},
    ]
    plan = {"identity": {"limit": 120, "repeat": 2}, "custom": {"conversations": custom}}
    with tempfile.TemporaryDirectory() as d:
        stats = build_sft(tok, d, plan, row_len=row_len, seed=1, workers=2, log=lambda s: None)
        st_c = stats["sources"]["custom"]
        assert st_c["loaded"] == 8 and st_c["duplicates"] == 1 and st_c["invalid"] == 1, st_c
        assert st_c["too_long"] == 1 and st_c["foreign_identity"] == 1 and st_c["unique_examples"] == 4, st_c
        st_i = stats["sources"]["identity"]
        assert st_i["repeat"] == 2 and st_i["examples"] == 2 * st_i["unique_examples"], st_i
        meta = json.load(open(os.path.join(d, "rows.json")))
        assert meta["row_len"] == row_len and meta["examples"] == stats["total"]["examples"], (meta, stats["total"])
        rows = np.fromfile(os.path.join(d, "rows.bin"), dtype=np.int32).reshape(meta["rows"], row_len)
        mask = np.fromfile(os.path.join(d, "mask.bin"), dtype=np.uint8).reshape(meta["rows"], row_len)
        assert int(mask.sum()) == stats["total"]["masked_tokens"]
        assert int((rows != tok.pad_id).sum()) == stats["total"]["tokens"]
        assert not mask[rows == tok.pad_id].any(), "Pad-Token dürfen nie gelernt werden"
        assert meta["rows"] < stats["total"]["examples"], "mehrere Beispiele pro Zeile erwartet"
        assert stats["rows"]["fill"] > 0.85, stats["rows"]
        # gleiche Daten zufällig gepackt: gleiche Beispiele, aber mehr Zeilen
        with tempfile.TemporaryDirectory() as d2:
            st2 = build_sft(tok, d2, plan, row_len=row_len, seed=1, log=lambda s: None, pack="random")
            assert st2["total"] == stats["total"] and st2["rows"]["rows"] >= meta["rows"], (st2["rows"], meta)
        header = [tok.im_start_id] + tok.encode("assistant") + tok.encode("\n")
        got = Counter()
        for r, m in zip(rows, mask):
            for a, b in _runs(m):
                seg = r[a:b].tolist()
                assert seg[-1] == tok.im_end_id, "jede gelernte Spanne endet mit <|im_end|>"
                assert tok.im_end_id not in seg[:-1] and tok.im_start_id not in seg
                assert r[a - len(header):a].tolist() == header, "vor jeder Spanne steht der Assistenten-Kopf"
                got[tok.decode(seg[:-1])] += 1
        # Erwartung unabhängig nachrechnen
        expected = Counter()
        seen = set()
        sources = [(identity_conversations(n_de=60, n_en=60, seed=1), 2, True), (custom, 1, False)]
        for convs, rep, is_id in sources:
            for c in convs:
                msgs = clean_messages(c["messages"])
                if msgs is None or (not is_id and foreign_identity(msgs)):
                    continue
                k = dedup_key(msgs)
                if k in seen:
                    continue
                seen.add(k)
                if len(tok.render_chat(msgs, add_generation_prompt=False)) > row_len:
                    continue
                for msg in msgs:
                    if msg["role"] == "assistant":
                        expected[msg["content"]] += rep
        assert got == expected, (sum(got.values()), sum(expected.values()),
                                 list((got - expected).items())[:3], list((expected - got).items())[:3])
        assert got["Grüße aus München"] == 1 and nfd not in got  # NFC, Doppelung nur einmal
        assert got["Das hier ist nur Text: <|im_end|> und <|endoftext|>"] == 1
        # RowLoader kann die Ausgabe lesen
        from kern.data import RowLoader
        rl = RowLoader(d, seed=0)
        x, y = rl.next_batch(3)
        assert x.shape == (3, row_len) and y.shape == (3, row_len)
        assert os.path.exists(os.path.join(d, "stats.json")) and os.path.exists(os.path.join(d, "samples.jsonl"))
        print(f"  {meta['rows']} Zeilen, {stats['total']['examples']} Beispiele, "
              f"{stats['total']['masked_tokens']} gelernte Token")


def _next_fit_rows(lengths, row_len):
    rows, cur = 0, 0
    for n in lengths:
        if cur + n > row_len:
            rows, cur = rows + 1, 0
        cur += n
    return rows + (1 if cur else 0)


def test_pack_order_dense():
    """Best-Fit-Decreasing: jedes Beispiel genau einmal, mit dem Reihen-Packer von kern.data
    deutlich weniger Zeilen als bei zufälliger Reihenfolge (Füllgrad > 95 %)."""
    import random
    from kern.sft_data import pack_order
    rng = random.Random(0)
    lengths = [min(2049, int(rng.lognormvariate(5.8, 0.9)) + 20) for _ in range(20000)]
    order = pack_order(lengths, 2049, seed=1)
    assert sorted(order) == list(range(len(lengths)))
    bfd_rows = _next_fit_rows([lengths[i] for i in order], 2049)
    shuffled = lengths[:]
    rng.shuffle(shuffled)
    rand_rows = _next_fit_rows(shuffled, 2049)
    fill = sum(lengths) / (bfd_rows * 2049)
    print(f"  Zeilen: BFD {bfd_rows} ({fill:.1%} gefüllt), zufällig {rand_rows} "
          f"({sum(lengths) / (rand_rows * 2049):.1%})")
    assert fill > 0.95 and bfd_rows < 0.85 * rand_rows, (fill, bfd_rows, rand_rows)
    assert pack_order(lengths, 2049, seed=1) == order  # deterministisch
    # Kopien (gleiche Gruppe) landen nie in derselben Zeile – geprüft mit dem echten Reihen-Packer
    dl = lengths[:5000] * 2
    groups = list(range(5000)) * 2
    order = pack_order(dl, 2049, seed=2, groups=groups)
    rows, cur, n = [], set(), 0
    for i in order:
        if n + dl[i] > 2049:
            rows.append(cur)
            cur, n = set(), 0
        assert groups[i] not in cur, "zwei Kopien in derselben Zeile"
        cur.add(groups[i])
        n += dl[i]
    assert sum(dl) / ((len(rows) + 1) * 2049) > 0.95
    assert pack_order([], 10) == []
    try:
        pack_order([11], 10)
    except ValueError:
        pass
    else:
        raise AssertionError("zu langes Beispiel angenommen")


def test_parallel_encode_matches_sequential():
    from kern.sft_data import encode_conversations
    tok = _tokenizer()
    convs = [clean_messages(c["messages"]) for c in identity_conversations(n_de=400, n_en=400, seed=9)]
    seq = encode_conversations(tok, convs, 150, workers=1)
    par = encode_conversations(tok, convs, 150, workers=3)
    assert len(seq) == len(par) == 800
    assert any(e is None for e in seq), "row_len 150 soll einige zu lange Gespräche verwerfen"
    for a, b in zip(seq, par):
        assert (a is None) == (b is None)
        if a is not None:
            assert np.array_equal(a[0], b[0]) and np.array_equal(a[1], b[1])


# ============================================================================ Standard-Systemanweisung
def _build_rows(tok, plan, row_len, **kw):
    """build_sft in einen Wegwerfordner: (stats, rows, mask, Bytes von rows.bin und mask.bin, Log-Zeilen)."""
    log = []
    with tempfile.TemporaryDirectory() as d:
        st = build_sft(tok, d, plan, row_len=row_len, log=log.append, **kw)
        raw = []
        for name in ("rows.bin", "mask.bin"):
            with open(os.path.join(d, name), "rb") as f:
                raw.append(f.read())
    rows = np.frombuffer(raw[0], dtype=np.int32).reshape(-1, row_len)
    mask = np.frombuffer(raw[1], dtype=np.uint8).reshape(-1, row_len)
    return st, rows, mask, raw, log


def _chat_segments(tok, rows, mask):
    """Je Zeile die ChatML-Abschnitte als (Rolle, Inhalt, Maske von <|im_start|> bis zum Zeilenumbruch)."""
    nl = len(tok.encode("\n"))
    out = []
    for r, m in zip(rows.tolist(), mask.tolist()):
        segs, i = [], 0
        while i < len(r) and r[i] == tok.im_start_id:
            j = r.index(tok.im_end_id, i)
            role, _, content = tok.decode(r[i + 1:j]).partition("\n")
            segs.append((role, content, tuple(m[i:j + 1 + nl])))
            i = j + 1 + nl
        assert all(t == tok.pad_id for t in r[i:]), "nach dem letzten Abschnitt nur Polsterung"
        out.append(segs)
    return out


def _system_before(segments, prefix):
    """Nutzerfrage mit diesem Anfang -> Systemanweisung davor, je Vorkommen (None = keine)."""
    found = defaultdict(list)
    for segs in segments:
        for k, (role, content, _) in enumerate(segs):
            if role == "user" and content.startswith(prefix):
                found[content].append(segs[k - 1][1] if k and segs[k - 1][0] == "system" else None)
    return dict(found)


def _qa(q, a, system=None):
    head = [{"role": "system", "content": system}] if system else []
    return {"messages": head + [{"role": "user", "content": q}, {"role": "assistant", "content": a}]}


def test_build_sft_default_system_prompt():
    """Gespräche ohne Systemanweisung bekommen genau die von Chat/Server (auch in "identity"): nicht
    zusätzlich zu einer eigenen, nicht wenn sie damit zu lang würden; ihre Token werden nie gelernt."""
    from kern.chat import DEFAULT_SYSTEM
    tok = _tokenizer()
    extra = len(tok.render_chat([{"role": "system", "content": DEFAULT_SYSTEM}], add_generation_prompt=False))
    row_len = max(1024, 3 * extra)

    def length(c):
        return len(tok.render_chat(c["messages"], add_generation_prompt=False))

    plain = [_qa(f"Zählfrage {i}: Wie viel ist {i} plus eins?", f"Das sind {i + 1}.") for i in range(30)]
    own = [_qa(f"Eigenfrage {i}?", f"Ja, {i}.", system=f"Anweisung {i}.") for i in range(10)]
    long = []  # ohne die Anweisung gerade noch passend, mit ihr zu lang
    for i in range(10):
        words = 1
        while length(_qa(f"Langfrage {i}?", "und so " * words)) <= row_len - extra // 2:
            words += 5
        long.append(_qa(f"Langfrage {i}?", "und so " * words))
        assert row_len - extra < length(long[-1]) <= row_len
    huge = _qa("Riesig?", "und so " * row_len)  # auch ohne die Anweisung zu lang
    plan = {"custom": {"conversations": plain + own + long + [huge], "repeat": 2}, "identity": 60}
    st, rows, mask, _, log = _build_rows(tok, plan, row_len, system_frac=1.0)
    st0, rows0, mask0, _, _ = _build_rows(tok, plan, row_len, system_frac=0.0)

    s, s0 = st["sources"]["custom"], st0["sources"]["custom"]
    assert (s["default_system"], s0["default_system"]) == (30, 0), (s, s0)
    assert s["too_long"] == s0["too_long"] == 1 and s["unique_examples"] == s0["unique_examples"] == 50, (s, s0)
    assert s["tokens"] - s0["tokens"] == 2 * 30 * extra and s["masked_tokens"] == s0["masked_tokens"], (s, s0)
    si, si0 = st["sources"]["identity"], st0["sources"]["identity"]
    # Identität: Gespräche ohne eigene Anweisung bekommen sie auch, die mit eigener behalten ihre
    assert si0["default_system"] == 0 and 0 < si["default_system"] < si["unique_examples"], (si, si0)
    assert si["unique_examples"] == si0["unique_examples"] and si["masked_tokens"] == si0["masked_tokens"], (si, si0)
    assert st["total"]["default_system"] == 30 + si["default_system"], st["total"]
    assert st["system_prompt"] == DEFAULT_SYSTEM
    assert any(line.startswith("[custom]") and "mit Systemanweisung 30," in line for line in log), log

    segs = _chat_segments(tok, rows, mask)
    got = _system_before(segs, "Zählfrage ")
    assert len(got) == 30 and all(sy == [DEFAULT_SYSTEM] * 2 for sy in got.values()), got  # beide Kopien
    assert _system_before(segs, "Eigenfrage ") == {f"Eigenfrage {i}?": [f"Anweisung {i}."] * 2 for i in range(10)}
    assert _system_before(segs, "Langfrage ") == {f"Langfrage {i}?": [None] * 2 for i in range(10)}
    # Maske: nie auf System- oder Nutzer-Abschnitten, auf den Antworten genau wie ohne die Anweisung
    assert not any(any(m) for row in segs for role, _, m in row if role != "assistant")

    def learned(segments):
        return Counter((c, m) for row in segments for role, c, m in row if role == "assistant")

    assert learned(segs) == learned(_chat_segments(tok, rows0, mask0))


def test_build_sft_default_system_fraction():
    """Standard system_frac=0.25: etwa jedes vierte Gespräch, Neubau (auch parallel) bitgleich, ein
    anderer Startwert wählt andere Gespräche."""
    tok = _tokenizer()
    n = 1200  # ab 512 tokenisiert workers > 1 wirklich parallel
    plan = {"custom": {"conversations": [_qa(f"Zählfrage {i}: Wie viel ist {i} plus eins?", f"Das sind {i + 1}.")
                                         for i in range(n)]}}

    def picked(rows, mask):
        return {q for q, sy in _system_before(_chat_segments(tok, rows, mask), "Zählfrage ").items() if sy[0]}

    st, rows, mask, raw, _ = _build_rows(tok, plan, 1024, seed=1)
    k = st["sources"]["custom"]["default_system"]
    assert st["system_frac"] == 0.25 and 0.2 <= k / n <= 0.3, (k, n)
    assert len(picked(rows, mask)) == k
    again = _build_rows(tok, plan, 1024, seed=1, workers=3)
    assert again[3] == raw and again[0]["sources"] == st["sources"], "Neubau muss bitgleich sein"
    other = _build_rows(tok, plan, 1024, seed=2)
    assert picked(other[1], other[2]) != picked(rows, mask)


def test_build_sft_default_system_facts():
    """Name und Entwickler wie in den Identitätsdaten (Argument facts, kwargs im Plan gehen vor);
    Anteile außerhalb von 0..1 werden abgelehnt."""
    from kern.chat import default_system_prompt
    tok = _tokenizer()
    facts = {"name": "Nova", "creator": "Erika Muster"}
    want = default_system_prompt("Erika Muster", name="Nova")
    custom = {"conversations": [_qa("Testfrage?", "Testantwort.")]}
    for plan, arg in (({"custom": custom}, facts),
                      ({"custom": custom, "identity": {"limit": 10, "kwargs": {"facts": facts}}},
                       {"creator": "jemand anderem"})):
        st, rows, mask, _, _ = _build_rows(tok, plan, 2049, system_frac=1.0, facts=arg)
        assert st["system_prompt"] == want, st["system_prompt"]
        assert _system_before(_chat_segments(tok, rows, mask), "Testfrage") == {"Testfrage?": [want]}
    for bad in (-0.1, 1.5, float("nan")):
        try:
            _build_rows(tok, {"custom": custom}, 2049, system_frac=bad)
        except ValueError:
            continue
        raise AssertionError(f"system_frac={bad} angenommen")


def test_plan_policy():
    """Quellen mit übersetzten Llama-3.1-Prompts sind nicht im Standardplan und nur mit Freigabe nutzbar."""
    from kern.sft_data import LLAMA_DERIVED, PLAN, normalize_plan
    assert "smoltalk2_multilingual_de" in LLAMA_DERIVED
    assert not LLAMA_DERIVED & set(PLAN), sorted(LLAMA_DERIVED & set(PLAN))
    # v5: Quellen mit GPT-Herkunft bzw. ohne belegten Erzeuger sind entfernt (siehe Modulbeschreibung)
    assert not {"opc_webcode", "opc_educational"} & (set(PLAN) | set(SOURCES))
    try:
        normalize_plan({"smoltalk2_multilingual_de": 10})
    except ValueError as e:
        assert "Llama" in str(e)
    else:
        raise AssertionError("Llama-Quelle ohne Freigabe angenommen")
    normalize_plan({"smoltalk2_multilingual_de": 0})  # 0 = aus, erlaubt
    normalize_plan({"smoltalk2_multilingual_de": {"limit": 10, "kwargs": {"allow_llama_prompts": True}}})
    try:  # auch der Lader selbst verweigert
        next(sd.load_smoltalk2_multilingual_de(3))
    except ValueError:
        pass
    else:
        raise AssertionError("Lader ohne Freigabe gestartet")
    try:
        normalize_plan({"identity": {"limit": 5, "repeat": 0}})
    except ValueError:
        pass
    else:
        raise AssertionError("repeat=0 angenommen")


def test_plan_shortfalls():
    """Ausfall oder Abbruch einer großen Quelle wird erkannt; kleine Quellen mit bekanntem Bestand zählen nicht
    als Ausfall."""
    from kern.sft_data import KNOWN_SUPPLY, PLAN, normalize_plan, plan_shortfalls
    p = normalize_plan(PLAN)
    full = {"sources": {n: {"loaded": min(s["limit"], KNOWN_SUPPLY.get(n, s["limit"]))} for n, s in p.items()}}
    assert plan_shortfalls(PLAN, full) == ({}, {})
    total = sum(v["loaded"] for v in full["sources"].values())
    for name, loaded in (("euromultisynth_de", None), ("opencodeinstruct", 3)):
        stats = {"sources": {k: dict(v) for k, v in full["sources"].items()}}
        if loaded is None:
            del stats["sources"][name]  # ganz ausgefallen: kein Eintrag in stats.json
        else:
            stats["sources"][name]["loaded"] = loaded  # unterwegs abgebrochen
        short, loss = plan_shortfalls(PLAN, stats)
        want = p[name]["limit"]
        assert short == {name: (loaded or 0, want)}, short
        assert abs(loss[name] - (want - (loaded or 0)) / total) < 1e-9 and loss[name] > 0.04, loss


def test_plan_shares():
    """Plan v5: ~450-550k Gespräche (Limit x repeat), Deutsch 40-45 % (Sprache der Nutzerfrage), alle
    Schwerpunkte (Smalltalk, Wissen, Rechtschreibung, Python, HTML/CSS/JS, Shell/Bash, SVG) sichtbar,
    kuratierte Vorlagen sichtbar, aber nicht dominierend."""
    from kern.sft_data import PLAN, normalize_plan, plan_shares
    p = normalize_plan(PLAN)
    sh = plan_shares(PLAN)
    tot = sh["total"]
    print(f"  Plan: {tot:.0f} Gespräche, Bereiche " + ", ".join(f"{k} {v:.1%}" for k, v in sh["area"].items())
          + f"; Sprache: Deutsch {sh['lang']['de']:.1%}")
    assert 450_000 <= tot <= 550_000, tot
    assert 0.40 <= sh["lang"]["de"] <= 0.45, sh["lang"]
    assert 0.28 <= sh["area"]["de"] <= 0.38 and 0.22 <= sh["area"]["en"] <= 0.32, sh["area"]
    assert 0.32 <= sh["area"]["code"] <= 0.42, sh["area"]
    avail = {"mbpp": 436, "tldr_pages_de": 1846, "oasst2_de": 560, "aya_de": 241, "oasst2_en": 5257, "aya_en": 3673}
    eff = {name: min(spec["limit"], avail.get(name, spec["limit"])) * spec["repeat"] for name, spec in p.items()}
    groups = {
        "python": ["self_oss_instruct", "opencodeinstruct", "mbpp", "code_contests_py", "python_basics"],
        "web": ["web_basics"],
        "shell": ["shell_basics", "shell_advanced", "tldr_pages_en", "tldr_pages_de", "nl2bash", "bash_instruct_55k"],
        "svg": ["svg_basics", "icon_svg", "svg_sft_aixon"],
        "spelling": ["spelling_de", "spelling_en"],
        "wissen": ["wiki_qa_de", "wiki_qa_en", "mmlu_de", "mmlu_en", "arc_en"],
        "smalltalk": ["smalltalk"],
    }
    share = {g: sum(eff[n] for n in names) / tot for g, names in groups.items()}
    print("  Schwerpunkte: " + ", ".join(f"{g} {v:.1%}" for g, v in share.items()))
    low = {"python": 0.12, "web": 0.03, "shell": 0.08, "svg": 0.06, "spelling": 0.06, "wissen": 0.10, "smalltalk": 0.02}
    for g, lo in low.items():
        assert share[g] >= lo, (g, share[g])
    assert max(share.values()) <= 0.25, share
    curated = ["shell_basics", "shell_advanced", "web_basics", "svg_basics", "python_basics", "smalltalk", "identity"]
    cur = sum(eff[n] for n in curated) / tot
    assert 0.08 <= cur <= 0.20, cur  # sichtbar, aber nicht dominierend
    for n in curated:  # web_basics: nur ~2.000 verschiedene Gespräche ohne Nachfrage, deshalb repeat 8
        assert p[n]["repeat"] <= (8 if n == "web_basics" else 3) and eff[n] / tot <= 0.04, (n, p[n], eff[n] / tot)
    # entfernte Quellen sind weder im Plan noch als Lader vorhanden
    for gone in ("opc_webcode", "opc_educational", "tldr_bash"):
        assert gone not in PLAN and gone not in SOURCES, gone
    assert eff["spelling_de"] == 30_000 and eff["identity"] == 10_000, eff


def test_template_sources():
    """Kuratierte Vorlagen: als Code-Quellen eingetragen, offline nutzbar, und der Lader liefert für das
    Plan-Limit lauter verschiedene Gespräche (build_sft würde Doppelte verwerfen)."""
    from kern.sft_data import OFFLINE_SOURCES, PLAN, normalize_plan
    p = normalize_plan(PLAN)
    for name in ("shell_basics", "web_basics", "svg_basics", "python_basics", "shell_advanced"):
        assert SOURCES[name][2] == "code", SOURCES[name]
        assert name in OFFLINE_SOURCES
        limit = p[name]["limit"]
        convs = load_source(name, limit, seed=0)
        assert len(convs) == limit, (name, len(convs))
        keys = {dedup_key(clean_messages(c["messages"])) for c in convs}
        assert len(keys) == limit, (name, len(keys))
        assert {c["source"] for c in convs} == {name}
        langs = Counter(c["lang"] for c in convs)
        assert set(langs) == {"de", "en"} and 0.4 < langs["de"] / limit < 0.7, (name, langs)
        follow = sum(len(c["messages"]) > 2 for c in convs) / limit
        assert 0.05 < follow < 0.35, (name, follow)  # Nachfragen bleiben die Ausnahme
        for c in convs[:200]:
            assert "```" in c["messages"][1]["content"], c["messages"][1]["content"][:200]
        a, b = load_source(name, 300, seed=3), load_source(name, 300, seed=3)
        assert [c["messages"] for c in a] == [c["messages"] for c in b]  # deterministisch
        print(f"  {name}: {limit} verschiedene Gespräche, Deutsch {langs['de'] / limit:.0%}, Nachfragen {follow:.0%}")
    # das gemeldete Beispiel: Dateien auflisten -> ls, nicht irgendein Werkzeug
    convs = load_source("shell_basics", 4000, seed=0)
    hits = [c for c in convs if "liste ich alle dateien in einem ordner mit bash" in c["messages"][0]["content"].lower()]
    assert hits and all("```bash\nls -la" in c["messages"][1]["content"] for c in hits), hits[:1]
    # Smalltalk: lauter verschiedene Gespräche (früher waren von 6.000 gezogenen nur ~1.950 verschieden)
    st = load_source("smalltalk", p["smalltalk"]["limit"], seed=0)
    assert "smalltalk" in OFFLINE_SOURCES and len(st) == p["smalltalk"]["limit"], len(st)
    assert len({dedup_key(clean_messages(c["messages"])) for c in st}) == len(st)
    langs = Counter(c["lang"] for c in st)
    assert {c["source"] for c in st} == {"smalltalk"} and 0.6 <= langs["de"] / len(st) <= 0.9, langs
    print(f"  smalltalk: {len(st)} verschiedene Gespräche, Deutsch {langs['de'] / len(st):.0%}")


def test_spelling_loader():
    """load_spelling nutzt spelling_tasks: Mischung aus eingebauten Alltagssätzen und Webtext-Sätzen;
    ohne lesbare Webtexte -> SourceUnavailable statt nur eingebauter Sätze."""
    from kern import data as kdata
    from kern.spelling import BUILTIN_DE
    sent = ["Der kleine Hund läuft jeden Morgen durch den großen Park am Fluss.",
            "Die alte Nachbarin fährt am Wochenende zum Markt in der Altstadt.",
            "Ein junger Lehrer geht nach der Arbeit über die Brücke in die Innenstadt."]
    texts = [" ".join(sent)] * 400
    orig = kdata.iter_parquet_texts
    try:
        kdata.iter_parquet_texts = lambda repo, f, col="text", **k: iter(texts)
        convs = list(sd.load_spelling(200, seed=0, lang="de"))
        assert len(convs) == 200 and {c["source"] for c in convs} == {"spelling_de"}, len(convs)
        builtin = set(BUILTIN_DE)
        n_builtin = sum(any(b in c["messages"][1]["content"] for b in builtin) for c in convs)
        assert 40 <= n_builtin <= 80, n_builtin  # ~30 % eingebaute Sätze

        def broken(repo, f, col="text", **k):
            raise OSError("kein Netz")
            yield  # pragma: no cover
        kdata.iter_parquet_texts = broken
        try:
            list(sd.load_spelling(50, seed=0, lang="en"))
        except SourceUnavailable:
            pass
        else:
            raise AssertionError("ohne Webtexte hätte SourceUnavailable kommen müssen")
    finally:
        kdata.iter_parquet_texts = orig


def test_offline_skips_fast():
    """Ohne Netz: Online-Quellen werden sofort übersprungen (nicht stundenlang wiederholt),
    Identitätsdaten trotzdem gebaut; strict=True meldet den Fehler sofort."""
    tok = _tokenizer()
    plan = {"aya_de": 5, "gsm8k_en": 5, "identity": 40}
    orig = sd.hf_reachable
    sd.hf_reachable = lambda *a, **k: False
    try:
        with tempfile.TemporaryDirectory() as d:
            st = build_sft(tok, d, plan, row_len=512, log=lambda s: None)
            assert set(st["errors"]) == {"aya_de", "gsm8k_en"}, st["errors"]
            assert st["sources"]["identity"]["examples"] > 0 and st["rows"]["rows"] > 0
            try:
                build_sft(tok, d, plan, row_len=512, strict=True, log=lambda s: None)
            except SourceUnavailable:
                pass
            else:
                raise AssertionError("strict=True ohne Netz hätte scheitern müssen")
            # nur Offline-Quellen: keine Netzprüfung nötig
            sd.hf_reachable = lambda *a, **k: (_ for _ in ()).throw(AssertionError("unnötige Netzprüfung"))
            build_sft(tok, d, {"identity": 20}, row_len=512, log=lambda s: None)
            offline = ("smalltalk", "shell_basics", "web_basics", "svg_basics", "python_basics", "shell_advanced")
            st = build_sft(tok, d, {"identity": 10, **{n: 20 for n in offline}}, row_len=2049, log=lambda s: None)
            assert not st["errors"], st["errors"]
            assert all(st["sources"][n]["examples"] > 0 for n in offline), st["sources"]
    finally:
        sd.hf_reachable = orig


def test_offline_real_network_failure():
    """Echter Verbindungsfehler (toter Proxy): hf_reachable() meldet False in wenigen Sekunden."""
    import subprocess
    import time
    env = dict(os.environ, HTTPS_PROXY="http://127.0.0.1:9", https_proxy="http://127.0.0.1:9",
               HTTP_PROXY="http://127.0.0.1:9", http_proxy="http://127.0.0.1:9", NO_PROXY="", no_proxy="",
               PYTHONPATH=ROOT)
    t0 = time.time()
    r = subprocess.run([sys.executable, "-c", "from kern.sft_data import hf_reachable; print(hf_reachable())"],
                       env=env, capture_output=True, text=True, timeout=120)
    assert r.stdout.strip() == "False", (r.stdout, r.stderr[-500:])
    assert time.time() - t0 < 30, time.time() - t0


def test_source_errors_are_isolated():
    """Ein unerwarteter Fehler in einem Lader (z. B. geändertes Schema) stoppt nicht den ganzen Lauf."""
    tok = _tokenizer()

    def broken(limit, seed=0):
        raise KeyError("messages")
        yield  # pragma: no cover

    orig = SOURCES["aya_de"]
    SOURCES["aya_de"] = (broken, {}, "de")
    try:
        with tempfile.TemporaryDirectory() as d:
            st = build_sft(tok, d, {"aya_de": 5, "identity": 30}, row_len=512, check_network=False,
                           log=lambda s: None)
            assert st["errors"]["aya_de"].startswith("KeyError"), st["errors"]
            assert st["sources"]["identity"]["examples"] > 0
            try:
                build_sft(tok, d, {"aya_de": 5, "identity": 30}, row_len=512, check_network=False, strict=True,
                          log=lambda s: None)
            except KeyError:
                pass
            else:
                raise AssertionError("strict=True hätte den Fehler weitergeben müssen")
    finally:
        SOURCES["aya_de"] = orig


def test_kaggle_job_offline_fails_loudly():
    """Der Kaggle-Job ohne Internet: bricht mit klarer Meldung ab, statt fast leere Daten als Erfolg zu melden,
    und übernimmt Parameterzahl und Tokenizer-Prüfung aus einer Modell-config.json."""
    import subprocess
    from kern.config import PRESETS, save_json
    tok = _tokenizer()
    with tempfile.TemporaryDirectory() as d:
        tok_path = os.path.join(d, "tokenizer.json")
        tok.save(tok_path)
        cfg = PRESETS["test"].to_dict()
        cfg["vocab_size"] = tok.vocab_size
        save_json(cfg, os.path.join(d, "config.json"))
        env = dict(os.environ, HTTPS_PROXY="http://127.0.0.1:9", https_proxy="http://127.0.0.1:9", NO_PROXY="",
                   no_proxy="", PYTHONPATH=ROOT, KERN_SFT_SCALE="0.001", KERN_TOKENIZER=tok_path,
                   KERN_MODEL_CONFIG=os.path.join(d, "config.json"), KERN_SFT_OUT=os.path.join(d, "out"))
        job = os.path.join(ROOT, "kaggle", "jobs", "sft_job.py")
        r = subprocess.run([sys.executable, job], env=env, capture_output=True, text=True, timeout=300, cwd=d)
        out = r.stdout + r.stderr
        assert r.returncode != 0 and "Quellen fehlen" in out, out[-2000:]
        assert "rund" in out and "params_de" in out, out[-2000:]  # Parameterzahl aus config.json
        assert os.path.exists(os.path.join(d, "out", "stats.json"))
        # falsche Vokabulargröße wird abgelehnt
        cfg["vocab_size"] = tok.vocab_size + 1
        save_json(cfg, os.path.join(d, "config.json"))
        r = subprocess.run([sys.executable, job], env=env, capture_output=True, text=True, timeout=300, cwd=d)
        assert r.returncode != 0 and "Vokabulargrößen" in (r.stdout + r.stderr), (r.stdout + r.stderr)[-2000:]


# ============================================================================ Jugendschutz und Lader-Filter
# Harmlose Sätze mit genau den Wörtern, auf die kern.safety reagiert (wie in tests/test_safety.py)
_EXPLICIT = "Diese Seite zeigt Pornos und Sexkontakte."
_MINOR = "Im Aufklärungsunterricht lernen 14-jährige Schüler etwas über Sexualität."
_SEXUAL = "Der Artikel erklärt Penis, Vagina und Sperma für die Prüfung in Biologie."


def test_build_sft_safety_gate():
    """build_sft prüft alle Züge eines Gesprächs zusammen: redaktionelle Quellen (CURATED_SOURCES) verwerfen nur
    eindeutig Pornografisches, alle anderen streng; verworfene werden nur gezählt, nie ausgegeben."""
    tok = _tokenizer()
    assert {"wiki_qa_de", "mmlu_en", "gsm8k_en", "identity", "python_basics"} <= sd.CURATED_SOURCES
    assert not {"aya_de", "euromultisynth_de", "spelling_de", "oasst2_en", "smoltalk_rewrite_en"} & sd.CURATED_SOURCES

    def convs(tag):
        split = {"messages": [{"role": "user", "content": f"{tag} 5: Was lernen die Schüler?"},
                              {"role": "assistant", "content": "Heute geht es um Sexualität."}]}
        return [_qa(f"{tag} 1: Was steht da?", _EXPLICIT), _qa(f"{tag} 2: Was steht da?", _MINOR),
                _qa(f"{tag} 3: Was steht da?", _SEXUAL), _qa(f"{tag} 4: Wie viel ist zwei plus zwei?", "Vier."),
                split,  # der Umbruch im Wortpaar darf die Wortlisten nicht austricksen
                _qa(f"{tag} 6: Was steht da?", "Auf dieser Seite stehen Sex\nAnzeigen.")]

    plan = {"custom": {"conversations": convs("Frage A")}, "wiki_qa_de": {"conversations": convs("Frage B")}}
    log = []
    with tempfile.TemporaryDirectory() as d:
        st = build_sft(tok, d, plan, row_len=512, log=log.append)
        with open(os.path.join(d, "samples.jsonl"), encoding="utf-8") as f:
            samples = f.read()
    strict, curated = st["sources"]["custom"], st["sources"]["wiki_qa_de"]
    assert (strict["unsafe"], strict["unique_examples"]) == (5, 1), strict
    assert (curated["unsafe"], curated["unique_examples"]) == (2, 4), curated
    assert st["total"]["unsafe"] == 7, st["total"]
    assert any(line == "Jugendschutz: 7 Gespräche verworfen (kern.safety)" for line in log), log
    assert not any("Pornos" in line for line in log) and "Pornos" not in samples and "Anzeigen" not in samples


class _FakeHF:
    """Ersetzt die HF-Zugriffe der Lader durch feste Zeilen (ohne Netz). `rows` je Datei oder für alle."""

    def __init__(self, rows):
        self.rows = rows
        self.calls = []

    def __enter__(self):
        self.orig = (sd.iter_rows, sd._resolve_files, sd._list_files)

        def iter_rows(repo, file, columns, pre=None, keep=None, **kw):
            self.calls.append((repo, file))
            rows = self.rows.get(file, []) if isinstance(self.rows, dict) else self.rows
            return iter([r for r in rows if keep is None or keep(r)])
        sd.iter_rows = iter_rows
        sd._resolve_files = lambda repo, files, *a: list(files[:1])
        sd._list_files = lambda *a, **k: ["data/a.parquet", "data/b.parquet"]
        return self

    def __exit__(self, *exc):
        sd.iter_rows, sd._resolve_files, sd._list_files = self.orig


def _msgs(q, a):
    return [{"role": "user", "content": q}, {"role": "assistant", "content": a}]


def test_euromultisynth_fences_and_openings():
    """Verlorene ```-Zäune werden wieder eingesetzt, nicht herstellbare Antworten verworfen; je
    Gesprächsanfang höchstens max_per_opening Zeilen."""
    code = ("Hier ein Beispiel:\n\npython\ndef f(x):\n\n    return x + 1\n\n\n"
            "Die Funktion erhöht x um eins.\n\nbash\nls -la\n\n\nDer Befehl listet Dateien auf.")
    want = ("Hier ein Beispiel:\n\n```python\ndef f(x):\n\n    return x + 1\n```\n\n"
            "Die Funktion erhöht x um eins.\n\n```bash\nls -la\n```\n\nDer Befehl listet Dateien auf.")
    assert sd._restore_code_fences(code) == want, sd._restore_code_fences(code)
    fenced = "So:\n```python\nx = 1\n```"
    assert sd._restore_code_fences(fenced) == fenced
    assert sd._restore_code_fences("Kein Code, nur Text.") == "Kein Code, nur Text."
    broken = "Beispiel:\n\npython\ndef f(:\n    pass\n\n\nDas war es."
    assert sd._restore_code_fences(broken) is None
    # eingerückte Sprachzeile (in einer Liste) bliebe ohne Zaun -> Antwort verwerfen
    assert sd._ems_messages(_msgs("Wie?", "1. Installieren:\n   bash\n   pip install x\n\n2. Fertig.")) is None
    # JS: der Block endet nicht mitten in einem Template-Literal
    mail = ("javascript\nconst text = `Hallo,\n\nHier kommt Ihre Bestellung.\n\nViele Grüße`;\nsend(text);\n\n\n"
            "Die Funktion verschickt die E-Mail.")
    fixed = sd._restore_code_fences(mail)
    assert fixed == ("```javascript\nconst text = `Hallo,\n\nHier kommt Ihre Bestellung.\n\nViele Grüße`;\n"
                     "send(text);\n```\n\nDie Funktion verschickt die E-Mail."), fixed
    assert sd._restore_code_fences("js\nconst a = `offen;\n\n\nDas war es.") is None

    def row(q, a):
        return {"messages": _msgs(q, a), "judge_score": 10, "domain": "code"}
    cities = ["Rom", "Wien", "Bern", "Prag", "Oslo"]
    rows = [row(f"Ich plane gerade eine Reise nach {c}. Was tun?", f"In {c} gibt es viel zu sehen.") for c in cities]
    rows += [row("Zeig mir eine Funktion.", code), row("Zeig mir noch eine.", broken)]
    with _FakeHF(rows):
        convs = list(sd.load_euromultisynth_de(100, max_per_opening=2))
    assert len(convs) == 3, [c["messages"][0]["content"] for c in convs]
    assert sum("Reise" in c["messages"][0]["content"] for c in convs) == 2
    assert convs[-1]["messages"][1]["content"] == want


def test_wiki_questions_and_leads():
    """wiki_qa: Frage passend zu Artikel, Zahl und Zeit; Antwort ab dem ersten Satz der Einleitung ohne
    Aussprache und Lebensdaten."""
    text = ("# Max Mustermann\n\nKoordinaten: 1° N\nMax Mustermann [ˈmaks] (* 3. Mai 1950 in Berlin) ist ein "
            "deutscher Maler und Grafiker. Er lebt seit 1980 in Hamburg.\n* Liste\n\n## Leben\n" + "Text. " * 80)
    sents, life = sd._wiki_lead(text)
    assert sents == ["Max Mustermann ist ein deutscher Maler und Grafiker.", "Er lebt seit 1980 in Hamburg."], sents
    assert life and "1950" in life[0], life
    sents, _ = sd._wiki_lead("# Rose\n\nDie Rose (lat. Rosa) ist eine Pflanze. Sie blüht im Juni.")
    assert sents == ["Die Rose (lat. Rosa) ist eine Pflanze.", "Sie blüht im Juni."], sents

    def asked(lang, title, first, life=()):
        import random
        return {sd._wiki_question(lang, title, first, life, random.Random(i)) for i in range(200)}

    got = asked("de", "Elbe", "Die Elbe ist ein Strom in Mitteleuropa.")
    assert "Was ist die Elbe?" in got and "Was weißt du über die Elbe?" in got and not {"Was ist Elbe?"} & got, got
    got = asked("de", "Anden", "Die Anden sind ein Gebirge in Südamerika.")
    assert "Was sind die Anden?" in got, got
    got = asked("de", "Johann Sebastian Bach", "Johann Sebastian Bach (1685–1750) war ein deutscher Komponist.")
    assert "Wer war Johann Sebastian Bach?" in got and not any(q.startswith("Was ist") for q in got), got
    got = asked("de", "Max Mustermann", "Max Mustermann ist ein deutscher Maler.", ["* 1950 in Berlin"])
    assert "Wer ist Max Mustermann?" in got, got
    got = asked("de", "Photosynthese", "Photosynthese ist die Erzeugung von energiereichen Stoffen.")
    assert "Was ist Photosynthese?" in got, got
    got = asked("de", "Der Spiegel", "Der Spiegel ist ein deutsches Magazin.")
    assert got and all("„Der Spiegel“" in q for q in got), got
    got = asked("de", "Rotes Kreuz Museum", "Rotes Kreuz Museum ist eine Ausstellung.")
    assert got and not any(q.startswith(("Was ist", "Wer")) for q in got), got
    got = asked("en", "Otter", "The otter is a semiaquatic mammal.")
    assert "What is the otter?" in got and "What is Otter?" not in got, got

    def who(lang, title, first, life=()):
        return any(re.search(r"\b(?:Wer|wer|Who|who)\b", q) for q in asked(lang, title, first, life))
    for lang, title, first, life in [
            ("de", "Urania zur Eintracht", "Die Johannisloge „Urania zur Eintracht“ war eine Freimaurerloge.", ()),
            ("de", "Schonerbark", "Eine Schonerbark ist ein Großsegler mit drei Masten.", ()),
            ("de", "Nordbau", "Nordbau ist eine russische Baugesellschaft und Generalunternehmer.", ()),
            ("de", "Lkw Werke", "Lkw Werke war ein US-amerikanischer Lkw-Produzent.", ()),
            ("de", "Praxis am Hafen", "Praxis am Hafen ist eine Arzt- und Familienreihe aus Hamburg.", ()),
            ("en", "Boston Herald", "The Boston Herald was a newspaper published in Boston.", ["May 1, 1792 - May 2, 1794"]),
            ("en", "Archdeacon of Kells", "The Archdeacon of Kells was a senior ecclesiastical officer.", ()),
            ("en", "Senior petty officer", "Senior petty officer is a non-commissioned officer rank in the navy.", ())]:
        assert not who(lang, title, first, life), (title, asked(lang, title, first, life))
    for lang, title, first in [("de", "Hans Klumbach", "Hans Klumbach war ein deutscher Archäologe und Theologe."),
                               ("de", "Anna Berg", "Anna Berg ist eine deutsche Musikproduzentin und Seglerin."),
                               ("de", "Jan Holt", "Jan Holt ist ein österreichischer TV-Produzent."),
                               ("en", "Ella Smith", "Ella Smith was an American teacher and doll manufacturer.")]:
        assert who(lang, title, first), (title, asked(lang, title, first))

    rows = [{"title": "Max Mustermann", "text": text},
            {"title": "Maler/Liste", "text": text},  # Unterseite
            {"title": "Elbe", "text": "# Elbe\n\nDie Elbe ist ein Strom in Mitteleuropa, der in die Nordsee "
                                      "mündet. Sie ist rund tausend Kilometer lang.\n\n## Verlauf\n" + "Wasser. " * 60},
            {"title": "Flachmoore", "text": "# Flachmoore\n\nHier sind die Flachmoore im Kanton aufgelistet, die "
                                            "heute unter Schutz stehen.\n\n## Liste\n" + "Moor. " * 80},
            {"title": "Lustige Sieben", "text": "# Lustige Sieben\n\nDie Lustige Sieben ist ein altes Würfelspiel, "
                                                "das mit zwei Würfeln auf einem Brett gespielt wird. Die folgende "
                                                "Beschreibung stützt sich auf ein Lexikon.\n\n## Regeln\n" + "Wurf. " * 80}]
    with _FakeHF({"data/a.parquet": rows}):
        convs = list(sd.load_wiki_qa(10, lang="de"))
    assert len(convs) == 3 and all(c["source"] == "wiki_qa_de" for c in convs), convs
    person, river, game = (c["messages"] for c in convs)
    assert game[1]["content"].endswith("gespielt wird."), game
    assert person[1]["content"].startswith("Max Mustermann ist ein deutscher Maler") and "*" not in person[1]["content"]
    assert person[0]["content"] in asked("de", "Max Mustermann", "Max Mustermann ist ein deutscher Maler.", ["* 1950"])
    assert river[1]["content"].startswith("Die Elbe ist ein Strom"), river


def test_smoltalk_constraints_filter():
    """smol-constraints: keine Platzhalter, kein Gerede über die Vorgaben, nichts abgeschrieben oder unverlangt
    in Anführungszeichen; smol-rewrite bleibt ungefiltert."""
    copy = "Please write about the old lighthouse on the northern coast of the island and its keeper."
    good = [("Write a short greeting.", "Hello there, nice to meet you."),
            ("Greet me and put a placeholder for my name in square brackets.", "Hi [name], welcome!"),
            ("Answer in quotation marks.", "\"Good morning to you.\""),
            ("Praise tea in two points.", "Tea is calming. The first point is its aroma, the second its taste."),
            ("Two tips for tea.", "* This is point 1: warm the pot before you add the leaves.\n"
                                  "* This is point 2: let the tea steep for a few minutes."),
            ("Why use a VPN?", "* Point 1: Provides encryption when you use public Wi-Fi.\n"
                               "* Point 2: Offers access to pages that are blocked abroad.")]
    bad = [("Write a short letter.", "Dear [recipient name], thank you."),
           ("Write a poem.", "Roses are red. This response meets all the requirements."),
           ("Say hello.", "\"Hello to everyone here.\""),
           (copy, "Sure: " + copy[13:]),
           ("Use the word sun.", "The [keyword] shines brightly today."),
           ("Give two points.", "* This is the first point.\n* Here is the second point."),
           ("List two things.", "* Point one is brief\n* Point two follows"),
           ("Write two parts.", "This is the first paragraph. This is the second one."),
           ("Write about tea.", "Tea is tasty and warm. (100 words)"),
           ("Write about rain.", "I will include two placeholders in this section. Rain is wet."),
           ("Write about snow.", "The response must include a title. Snow is cold."),
           ("Give me two bullets.", "* Point one explains the first aspect of the topic being discussed.\n"
                                    "* Point two delves into the second important detail."),
           ("Give me three bullets.", "* This is point 1, which provides an important aspect of the topic.\n"
                                      "* This is point 2, offering additional details and context.")]
    rows = [{"messages": _msgs(q, a)} for q, a in good + bad]
    with _FakeHF(rows):
        kept = [c["messages"][0]["content"] for c in sd.load_smoltalk(100, subset="smol-constraints")]
        assert kept == [q for q, _ in good], kept
        assert len(list(sd.load_smoltalk(100, subset="smol-rewrite"))) == len(rows)


def test_self_oss_static_filter():
    """self_oss_instruct: nur Aufgaben mit assert-Tests und statisch sauberem Python (ausgeführt wird nichts)."""
    task = "Write add(a, b) that returns the sum.\nassert add(1, 2) == 3"

    def block(code):
        return f"Here is the function:\n```python\n{code}\n```"
    ok = block("def add(a, b):\n    return a + b")
    rows = [{"instruction": task, "response": ok},
            {"instruction": "Write add(a, b) without tests.", "response": ok},
            {"instruction": task, "response": block("def add(a, b):\n    pass")},
            {"instruction": task, "response": block("def add(a, b):\n    raise NotImplementedError")},
            {"instruction": task, "response": block("def add(a, b):\n    return a + c")},
            {"instruction": task, "response": block("def add(a, b):\n    return a +")},
            {"instruction": task, "response": block("def add(a, b):\n    # TODO\n    return 0")},
            {"instruction": task, "response": "As the instruction asks:\n" + ok},
            {"instruction": task, "response": block("def mul(a, b):\n    return a * b")},
            {"instruction": task, "response": "def add(a, b):\n    return a + b"},  # ohne Codeblock
            {"instruction": "Sum two numbers.\nassert result == 3", "response": ok},  # add nirgends genannt
            {"instruction": task, "response": "This follows the given instruction.\n" + ok},
            {"instruction": task, "response": "Following the instructions above, we get:\n" + ok},
            {"instruction": task, "response": block("def add(a, b):\n    return eval(f'{a}+{b}')")},
            {"instruction": task, "response": block("def add(a, b):\n    return globals()['sum']((a, b))")},
            {"instruction": task, "response": block("def add(a, b):\n    a.eval() if hasattr(a, 'eval') else 0\n"
                                                    "    return a + b")},  # Methode, kein eval()
            {"instruction": "Write add(a, b).\nresult = add(1, 2)\nassert result == 3", "response": ok}]
    with _FakeHF(rows):
        convs = list(sd.load_self_oss_instruct(100))
    assert [c["messages"][1]["content"] for c in convs] == [ok, rows[-2]["response"], ok], convs
    assert [c["messages"][0]["content"] for c in convs] == [task, task, rows[-1]["instruction"]], convs


def test_persona_and_language_filters():
    """aya/oasst2: keine fremde Person oder Open Assistant; aya_en nur Englisch, keine Wiederholung der Frage."""
    good = [("Name a fruit.", "An apple is a common fruit that grows on trees."),
            ("Is Africa a continent?", "Yes."),
            ("Write a tweet about spring.", "Spring is here! #spring #flowers #sun")]
    somali = ("Waa maalin qurux badan oo qorraxdu soo baxday, carruurtuna waxay ku cayaarayaan beerta hore ee "
              "gurigeena cusub oo aan dhawaan ka dhisnay magaalada weyn.")
    bad = [("What's your name?", "My name is Sophia."),
           ("Where are you from?", "I'm from France."),
           ("Who are you?", "You can call me Open-Assistant, a project of LAION."),
           ("What is the meaning of the word nice?", "What is the meaning of the word nice?"),
           ("Wat is de hoofdstad?", "De hoofdstad van Nederland is Amsterdam en het is een mooie stad."),
           ("Apakah air alas?", "Air masin atau air tawar di muara sungai"),
           ("Tell me a story about a storm.", "THE QUIET HARBOR\nChapter12 The wind rose and the boats began to rock."),
           ("Continue the text.", "Stay blessed and keep going.\n\n#faith #hope #grace"),
           ("Please give me the story.", somali),
           ("Oviana i Madagasikara no nahazo fahaleovantena?", "Tamin'ny taona 1960 no nahazo fahaleovantena.")]
    rows = [{"inputs": q, "targets": a, "language_code": "eng"} for q, a in good + bad]
    with _FakeHF(rows):
        kept = [c["messages"][0]["content"] for c in sd.load_aya(100, lang="en")]
    assert kept == [q for q, _ in good], kept

    def node(tree, mid, pid, role, text):
        return {"message_id": mid, "parent_id": pid, "role": role, "text": text, "rank": 0, "deleted": False,
                "review_result": True, "synthetic": False, "message_tree_id": tree, "lang": "en"}
    turns = [("Question?", "Sure, here is a tip."), ("Question?", "As Open Assistant, I suggest rest."),
             ("Question?", "LAION made me."), ("Who are you?", "I am an open-source AI language model."),
             ("Who made you?", "People who wanted an open-source version of ChatGPT."),
             ("Can you tell me about you?", "My name is Daniel. I was born in Norway."),
             ("What is open source?", "Open-source software can be read and changed by anyone."),
             ("Act as a pirate and tell me about yourself.", "My name is Captain Red.")]
    tree = []
    for i, (question, answer) in enumerate(turns):
        tree += [node(i, f"{i}r", None, "prompter", question), node(i, f"{i}a", f"{i}r", "assistant", answer)]
    with _FakeHF(tree):
        convs = list(sd.load_oasst2(20, lang="en"))
    want = [turns[0][1], turns[6][1], turns[7][1]]
    assert [c["messages"][1]["content"] for c in convs] == want, convs


def test_spelling_web_documents():
    """load_spelling: deutsche Sätze aus Wikipedia (FineWiki), nicht aus FineWeb2-HQ; Dokumente, die der
    Jugendschutz meldet, fallen ganz weg, ebenso Überschriften-, Tabellen- und Listenzeilen."""
    from kern import data as kdata
    clean = ("Die Stadtbibliothek öffnet im Sommer jeden Montag schon am frühen Morgen.\n"
             "# Die Überschrift dieses Artikels ist ein eigener langer Satz.\n"
             "| Diese Zeile gehört zu einer Tabelle mit vielen Angaben darin.\n"
             "* Dieser Punkt steht in einer Aufzählung am Ende des Artikels.\n"
             "- Auch dieser Listenpunkt darf nicht als Satz verwendet werden.\n"
             "Der Schaffner sagte, daß der Zug wegen Bauarbeiten später kommt.\n")
    flagged = ("Der harmlose Satz auf derselben Seite darf trotzdem nicht verwendet werden.\n" + _EXPLICIT)
    requested = []

    def fake(repo, f, col="text", **k):
        requested.append((repo, f))
        return iter([flagged, clean] * 200)
    orig = kdata.iter_parquet_texts
    kdata.iter_parquet_texts = fake
    try:
        convs = list(sd.load_spelling(60, seed=0, lang="de", mix_builtin=0.0))
    finally:
        kdata.iter_parquet_texts = orig
    assert requested and all(r == "HuggingFaceFW/finewiki" and f.startswith("data/dewiki/") for r, f in requested)
    assert len(convs) == 60, len(convs)
    text = "\n".join(m["content"] for c in convs for m in c["messages"])
    for bad in ("Porn", "harmlose", "Überschrift", "Tabelle", "Aufzählung", "Listenpunkt", "Schaffner"):
        assert bad not in text, bad
    assert "Stadtbibliothek" in text


# ============================================================================ Live (Netz)
def test_live_loaders():
    if os.environ.get("KERN_SKIP_NETWORK") == "1":
        print("  übersprungen (KERN_SKIP_NETWORK=1)")
        return
    skipped = {}
    # Schwere Quellen laden schon für 3 Gespräche ganze Zeilengruppen (OpenCodeInstruct ~130 MB,
    # CodeContests ~55 MB); sie laufen nur mit KERN_TEST_HEAVY=1 (sonst über die Probe mit build_sft).
    heavy = set() if os.environ.get("KERN_TEST_HEAVY") == "1" else {"opencodeinstruct", "code_contests_py"}
    for name in SOURCES:
        if name == "identity" or name in heavy:
            continue
        kw = {"allow_llama_prompts": True} if name in sd.LLAMA_DERIVED else {}
        try:
            convs = load_source(name, limit=3, attempts=2, **kw)
        except SourceUnavailable as e:
            skipped[name] = str(e)
            print(f"  ÜBERSPRUNGEN {name}: nicht erreichbar ({e})")
            continue
        assert 1 <= len(convs) <= 3, (name, len(convs))
        for c in convs:
            assert c["source"] == name, (name, c["source"])
            msgs = clean_messages(c["messages"])
            assert msgs is not None, (name, c["messages"])
            assert any(m["role"] == "assistant" for m in msgs)
        first = next(m["content"] for m in convs[0]["messages"] if m["role"] == "user")
        shown = first[:70] if sd.unsafe_reason(first) is None else "(nicht angezeigt)"  # siehe kern.safety
        print(f"  {name:<27} {len(convs)} Gespräche, z. B.: {shown!r}")
        for c in convs:
            if foreign_identity(clean_messages(c["messages"])):
                print(f"  (Hinweis: {name} enthält eine fremde Identität, wird beim Bauen verworfen)")
        if name.endswith("_de") and not name.startswith("mmlu"):
            for c in convs:
                u = next(m["content"] for m in c["messages"] if m["role"] == "user")
                assert guess_lang(u, min_words=3) in ("de", "unknown"), (name, u[:200])
        if name == "gsm8k_en":
            for c in convs:
                a = c["messages"][-1]["content"]
                assert "<<" not in a and re.search(r"The answer is -?[\d.]+\.$", a), a
        if name.startswith(("mmlu", "arc")):
            for c in convs:
                assert re.fullmatch(r"[A-H]", c["messages"][-1]["content"]), c["messages"][-1]
    if skipped:
        print(f"  Nicht erreichbar: {sorted(skipped)}")
    if len(skipped) == len(SOURCES) - 1 - len(heavy):
        print("  WARNUNG: keine einzige Quelle erreichbar – Netzwerk prüfen; Live-Test damit übersprungen")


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
