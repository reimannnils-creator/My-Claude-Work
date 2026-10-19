"""Tests für Groß-/Kleinschreibung + Interpunktion (``stimme.stt.punct``) und die Recognizer-Integration.

Ohne Gewichte: kleines zufälliges Modell (Plumbing, Invarianten wie Wortzahl, Schlusszeichen); Etikettierung der
Trainingsdaten (reine Regeln); Export/Laden. Echtes Modell (``models/stt/punct.pt``) nur als zusätzlicher Smoke-Test mit skipif.
"""
from __future__ import annotations

import numpy as np
import pytest
import torch

from stimme.stt import punct as P
from stimme.stt.recognizer import Recognizer, SegmentResult, TranscribeResult, Word, punctuate_result

torch.set_num_threads(1)

TINY = {"n_words": 101, "n_buckets": 500, "d_emb": 16, "d_model": 24, "layers": 1, "heads": 2, "ff": 32, "max_len": 96}
VOCAB = ["das", "ist", "ein", "haus", "der", "die", "und", "wie", "spät", "es"]


def tiny_punctuator(seed: int = 0) -> P.Punctuator:
    torch.manual_seed(seed)
    return P.Punctuator(P.build_model(TINY), VOCAB, TINY)


def flat(text: str, keep_case: bool = True):
    return [w for s in P.label_paragraph(text, keep_case) for w in s]


# ------------------------------------------------------------------------------------------ Etikettierung
def test_label_basic_case_and_punct():
    (s,) = P.label_paragraph("Der Hund bellt laut, aber die Katze schläft.")
    assert [w for w, _, _ in s] == "der hund bellt laut aber die katze schläft".split()
    assert [c for _, c, _ in s] == [1, 1, 0, 0, 0, 0, 1, 0]
    assert [p for _, _, p in s] == [0, 0, 0, 1, 0, 0, 0, 2]


def test_label_question_exclamation_and_multiple_sentences():
    ss = P.label_paragraph("Wer kommt mit? Alle kommen! Es regnet.")
    assert [s[-1][2] for s in ss] == [P.P_QUESTION, P.P_EXCL, P.P_PERIOD]
    assert [s[0][1] for s in ss] == [1, 1, 1]


def test_label_numbers_become_words_lowercase():
    ws = flat("Er hatte 20 Euro dabei.")
    assert [w for w, _, _ in ws][:3] == ["er", "hatte", "zwanzig"]
    assert ws[2][1] == P.CASE_LOWER


def test_label_ordinal_dot_is_no_sentence_end():
    ss = P.label_paragraph("Am 3. Mai war es kalt.")
    assert len(ss) == 1 and ss[0][-1][2] == P.P_PERIOD and ss[0][3][2] == P.P_NONE


def test_label_abbreviation_expanded_without_period():
    ss = P.label_paragraph("Dr. Müller wohnt hier.")
    assert len(ss) == 1
    assert [w for w, _, _ in ss[0]] == ["doktor", "müller", "wohnt", "hier"]


def test_label_hyphen_acronym_quotes_parens():
    ws = flat("Die NATO in Baden-Württemberg (siehe unten) sagte „Hallo“, dann ging sie.")
    words = [w for w, _, _ in ws]
    assert words == "die nato in baden württemberg sagte hallo dann ging sie".split()
    cases = {w: c for w, c, _ in ws}
    assert cases["nato"] == P.CASE_UPPER and cases["baden"] == P.CASE_TITLE and cases["württemberg"] == P.CASE_TITLE
    assert ws[words.index("hallo")][2] == P.P_COMMA


def test_label_drops_headings_gaps_and_initials():
    assert P.label_paragraph("Geografie und Geschichte") == []  # kein Schlusszeichen
    assert P.label_paragraph("Die Stadt  hat Einwohner.") == []  # Lücke (entfernte Vorlage)
    assert P.label_paragraph("J. R. R. Tolkien schrieb es.") == []  # Initialen


def test_label_mask_case_for_lowercase_sources():
    ws = flat("hallo, rief sie.", keep_case=False)
    assert [c for _, c, _ in ws] == [P.IGNORE] * 3
    assert [p for _, _, p in ws] == [1, 0, 2]


# ---------------------------------------------------------------------------------------------- Merkmale
def test_word_features_deterministic_and_bounded():
    f = P.word_features("kindergartenplatz")
    assert f == P.word_features("kindergartenplatz")
    assert 0 < len(f) <= P.N_FEATS and all(1 <= i <= P.N_BUCKETS for i in f)
    assert P.word_features("a", 500) and max(P.word_features("überfahrt", 500)) <= 500
    assert P.word_features("x" * 500)  # lange Wörter werden begrenzt
    m = P.feature_matrix(["haus", "häuser"])
    assert m.shape == (2, P.N_FEATS) and (m[:, 0] > 0).all()


def test_shared_suffix_features():
    a, b = set(P.word_features("zeitung")), set(P.word_features("meinung"))
    assert len(a & b) >= 3  # gemeinsame Suffix-n-Gramme („ung>“ ...)


# ---------------------------------------------------------------------------------------------- Inferenz
def test_apply_case():
    assert P.apply_case("haus", 0) == "haus" and P.apply_case("haus", 1) == "Haus" and P.apply_case("nato", 2) == "NATO"
    assert P.apply_case("", 1) == ""


def test_restore_invariants_random_model():
    pz = tiny_punctuator()
    text = "das ist ein haus und der hund wie spät ist es"
    out = pz.restore(text)
    words = out.split()
    assert len(words) == len(text.split())
    assert [w.rstrip(".,?!").lower() for w in words] == text.split()  # nur Schreibung/Satzzeichen ändern sich
    assert words[0][0].isupper()
    assert out[-1] in ".?!"


def test_restore_capitalizes_after_sentence_end():
    pz = tiny_punctuator()
    case, punct = pz.tag("das ist ein haus der hund bellt laut und viel".split())
    for i in range(1, len(case)):
        if punct[i - 1] >= P.P_PERIOD:
            assert case[i] >= P.CASE_TITLE
    assert punct[-1] >= P.P_PERIOD and case[0] >= P.CASE_TITLE


def test_restore_edge_cases():
    pz = tiny_punctuator()
    assert pz.restore("") == "" and pz.restore("   ") == ""
    assert len(pz.restore("haus").split()) == 1 and pz.restore("haus")[-1] in ".?!"
    long = ("das ist ein haus " * 60).strip()  # 240 Wörter: überlappende Fenster
    out = pz.restore(long)
    assert len(out.split()) == 240 and out[-1] in ".?!"
    pc, pp = pz.predict_proba(long.split())
    assert pc.shape == (240, 3) and pp.shape == (240, 5)
    assert np.allclose(pc.sum(1), 1, atol=1e-4) and np.allclose(pp.sum(1), 1, atol=1e-4)


def test_unknown_and_odd_words_do_not_fail():
    pz = tiny_punctuator()
    out = pz.restore("xyzzy äöüß 123 zwanzigtausendsiebenhundert a")
    assert len(out.split()) == 5


def test_window_prediction_consistent_between_batch_and_single():
    pz = tiny_punctuator(1)
    w = ("das ist ein haus der hund " * 5).split()[:20]
    a = pz.predict_proba(w)
    b = pz.predict_proba(w)
    assert np.allclose(a[1], b[1])


def test_bias_changes_decision():
    pz = tiny_punctuator(2)
    w = "das ist ein haus der hund wie spät".split()
    pz.punct_bias = torch.tensor([0.0, 50.0, 0.0, 0.0, 0.0])
    _, punct = pz.tag(w)
    assert all(p == P.P_COMMA for p in punct[:-1])
    assert punct[-1] >= P.P_PERIOD  # Schlusszeichen wird erzwungen


def test_save_load_roundtrip_fp16(tmp_path):
    pz = tiny_punctuator(3)
    sd = {k: v.half() for k, v in pz.model.state_dict().items()}
    path = tmp_path / "punct.pt"
    torch.save({"config": TINY, "state_dict": sd, "vocab": VOCAB, "meta": {"punct_bias": [0, 0.1, 0, 0, 0]}}, path)
    assert P.Punctuator.available(path)
    q = P.Punctuator.load(path)
    assert q.vocab == VOCAB and q.punct_bias[1] == pytest.approx(0.1)
    t = "das ist ein haus"
    a, b = pz.predict_proba(t.split())[1], q.predict_proba(t.split())[1]
    assert np.abs(a - b).max() < 0.05  # fp16-Rundung


def test_load_missing_file(tmp_path):
    assert not P.Punctuator.available(tmp_path / "nein.pt")
    with pytest.raises(FileNotFoundError):
        P.Punctuator.load(tmp_path / "nein.pt")


def test_punct_scores():
    g = [0, 1, 2, 3, 0, 1]
    s = P.punct_scores(g, [0, 1, 2, 0, 1, 0])
    assert s["komma"]["n"] == 2 and s["komma"]["p"] == pytest.approx(0.5) and s["komma"]["r"] == pytest.approx(0.5)
    assert s["punkt"]["f1"] == 1.0 and s["frage"]["f1"] == 0.0


# ------------------------------------------------------------------------------------ Recognizer-Integration
class _FakePunct:
    """Deterministischer Ersatz: erstes Wort groß, Komma nach jedem 3. Wort, Punkt am Ende."""

    def restore_words(self, words):
        out = []
        for i, w in enumerate(words):
            t = P.apply_case(w, 1 if i == 0 else 0)
            out.append(t + ("." if i == len(words) - 1 else "," if i % 3 == 2 else ""))
        return out


def _result():
    segs = [SegmentResult(0.0, 1.0, "das ist ein haus", [Word("das", 0, .2, .9), Word("ist", .2, .4, .9),
                                                            Word("ein", .4, .6, .9), Word("haus", .6, .9, .9)]),
            SegmentResult(1.5, 2.5, "wie spät", [Word("wie", 1.5, 1.8, .8), Word("spät", 1.8, 2.2, .8)])]
    return Recognizer._assemble(segs, 3.0, 0.3)


def test_punctuate_result_keeps_raw_words_and_timestamps():
    r = _result()
    words_before = list(r.words)
    assert r.text_raw == r.text == "das ist ein haus wie spät" and not r.punctuated
    punctuate_result(r, _FakePunct())
    assert r.punctuated and r.text_raw == "das ist ein haus wie spät"
    assert r.text == "Das ist ein, haus wie spät."
    assert r.words == words_before  # Zeitstempel und Originalwörter unverändert
    assert [s.text for s in r.segments] == ["Das ist ein, haus", "wie spät."]
    assert [s.text_raw for s in r.segments] == ["das ist ein haus", "wie spät"]
    d = r.to_dict()
    assert d["text"] == r.text and d["text_raw"] == "das ist ein haus wie spät"


def test_punctuate_result_empty_text_untouched():
    r = Recognizer._assemble([], 1.0, 0.1)
    punctuate_result(r, _FakePunct())
    assert r.text == "" and not r.punctuated


def test_recognizer_transcribe_flag(monkeypatch):
    """``punctuate=True/False`` am echten Recognizer (Fake-Modell aus den Inferenz-Tests, Stimme-Erkennung ersetzt)."""
    rec = Recognizer.__new__(Recognizer)
    rec.punctuator = _FakePunct()
    rec.segment = lambda x, vad=True: [(0, len(x))]
    rec.transcribe_segment = lambda x, off, **kw: SegmentResult(off, off + len(x) / 16000, "das ist ein haus",
                                                                [Word("das", 0, .1, 1.0)] * 4)
    wav = np.zeros(16000, np.float32)
    on = rec.transcribe(wav, 16000)
    off = rec.transcribe(wav, 16000, punctuate=False)
    assert on.text == "Das ist ein, haus." and on.text_raw == "das ist ein haus"
    assert off.text == "das ist ein haus" and off.text_raw == off.text
    rec.punctuator = None  # ohne Modell: unverändert, auch mit punctuate=True
    assert rec.transcribe(wav, 16000).text == "das ist ein haus"


# --------------------------------------------------------------------------------- Echtes Modell (optional)
REAL = P.default_path()


@pytest.mark.skipif(not REAL.is_file(), reason="models/stt/punct.pt nicht vorhanden")
def test_real_model_smoke():
    import time

    pz = P.Punctuator.load(REAL)
    out = pz.restore("das ist ein kleines haus am see wie spät ist es")
    assert out[0].isupper() and out[-1] in ".?!"
    assert "Haus" in out and "See" in out
    text = ("der bundeskanzler hat gestern in berlin eine rede gehalten und dabei die wirtschaftspolitik der "
            "regierung verteidigt ") * 12
    pz.restore(text)  # Aufwärmen
    t = time.perf_counter()
    n = len(pz.restore(text).split())
    wps = n / (time.perf_counter() - t)
    print(f"Punctuator: {wps:.0f} Wörter/s")
    assert wps > 200


# ------------------------------------------------------------------------------------------- Server-Parameter
def test_server_form_bool_and_transcribe_fallback():
    from contextlib import nullcontext

    from stimme.server.app import _form_bool, _transcribe

    assert [_form_bool(v) for v in ("true", "1", "FALSE", "off", "vielleicht", None)] == [True, True, False, False, None, None]

    class Mgr:
        def inference(self, rec):
            return nullcontext()

    class WithFlag:
        def transcribe(self, wav, sr, punctuate=True):
            return f"flag={punctuate}"

    class NoFlag:
        def transcribe(self, wav, sr):
            return "plain"

    w = np.zeros(10, np.float32)
    assert _transcribe(Mgr(), WithFlag(), w) == "flag=True"  # ohne Angabe: Standard der Engine
    assert _transcribe(Mgr(), WithFlag(), w, False) == "flag=False"
    assert _transcribe(Mgr(), NoFlag(), w, False) == "plain"  # Engine ohne Parameter
