"""Tests für Textaufteilung und Synthesizer (Plumbing mit zufälligen Gewichten + Griffin-Lim, 1 Thread)."""
from __future__ import annotations

import numpy as np
import pytest
import torch

from stimme.tts import model as M
from stimme.tts import textsplit as TS
from stimme.tts import synth as S
from stimme.tts.vocoder import GriffinLimVocoder

torch.set_num_threads(1)


# --------------------------------------------------------------------------------------------------
# textsplit
# --------------------------------------------------------------------------------------------------
def test_basic_sentences_and_pauses():
    ch = TS.plan_text("Das ist ein Satz. Ist das der zweite? Ja, das ist er!")
    assert [c.text for c in ch] == ["Das ist ein Satz.", "Ist das der zweite?", "Ja, das ist er!"]
    assert ch[0].pause_ms == TS.PAUSE_MS["."] and ch[1].pause_ms == TS.PAUSE_MS["?"] and 300 <= ch[0].pause_ms <= 450


@pytest.mark.parametrize("text,n", [
    ("Er kam z. B. aus Berlin, d. h. aus dem Osten. Dann ging er.", 2),
    ("Dr. Müller und Prof. Dr. Schmidt kamen. Es war spät.", 2),
    ("A. Merkel sprach in Köln. Danach gab es Kaffee.", 2),
    ("Das kostet ca. 5 Euro. Wirklich.", 2),
    ("Es gab Äpfel, Birnen usw. Dann gingen alle.", 2),
])
def test_abbreviations_are_not_sentence_ends(text, n):
    assert len(TS.split_sentences(text)) == n


@pytest.mark.parametrize("text,n", [
    ("Am 3. Oktober feiern wir den Tag der Deutschen Einheit. Danach gibt es Kuchen.", 2),
    ("Der 1. Mai ist ein Feiertag. Alle haben frei.", 2),
    ("Im Jahr 1989. Dann fiel die Mauer.", 2),
    ("Es kostet 7,50 Euro. Um 14.30 Uhr geht es los.", 2),
    ("Pi ist 3.14159 und e ist 2.71828.", 1),
    ("Besuchen Sie www.beispiel.de für mehr.", 1),
])
def test_numbers_dates_and_dots(text, n):
    s = TS.split_sentences(text)
    assert len(s) == n, s


def test_quotes_stay_with_sentence():
    s = TS.split_sentences('Er sagte: "Komm her." Dann ging er. "Kommst du?" fragte sie. Wirklich!')
    assert s == ['Er sagte: "Komm her."', "Dann ging er.", '"Kommst du?" fragte sie.', "Wirklich!"]
    s2 = TS.split_sentences("Sie rief „Halt!“ Er blieb stehen.")
    assert s2 == ["Sie rief „Halt!“", "Er blieb stehen."]


def test_ellipsis_and_missing_final_punctuation():
    assert [c.text for c in TS.plan_text("Hallo... Wie geht es dir")] == ["Hallo.", "Wie geht es dir."]
    assert TS.plan_text("ohne punkt am ende")[0].text == "ohne punkt am ende."


def test_unspeakable_input_gives_no_chunks():
    for t in ["", "   ", "!!! ...", "—", "\n\n"]:
        assert TS.plan_text(t) == []


def test_long_sentence_is_split_balanced_at_commas():
    words = ["wort%d" % i for i in range(60)]
    text = " ".join(words[:30]) + ", " + " ".join(words[30:]) + "."
    ch = TS.plan_text(text, max_words=25)
    assert all(len(c.text.split()) <= 25 for c in ch) and len(ch) >= 3
    assert ch[0].kind in ("clause", "hard") and ch[-1].kind == "sentence"
    assert ch[0].pause_ms < ch[-1].pause_ms  # Klauselpause kürzer als Satzende
    # nichts geht verloren
    assert " ".join(c.text for c in ch).replace(",", "").replace(".", "").split() == words


def test_hard_split_without_punctuation_adds_comma():
    ch = TS.plan_text(" ".join("wort%d" % i for i in range(60)), max_words=25)
    assert all(len(c.text.split()) <= 25 for c in ch)
    assert ch[0].text.endswith(",") and ch[0].kind == "hard" and ch[0].pause_ms <= 120


def test_paragraph_pause_and_first_chunk_limit():
    ch = TS.plan_text("Erster Absatz endet hier.\n\nZweiter Absatz folgt.")
    assert ch[0].pause_ms == TS.PAUSE_MS["paragraph"] and ch[1].pause_ms == TS.PAUSE_MS["."]
    long = "Das ist ein sehr langer Satz mit vielen Wörtern, der sicherlich über die Grenze hinausgeht, weil wir noch mehr Wörter anhängen, damit er geteilt werden muss."
    first = TS.plan_text(long, first_max_words=10)
    assert len(first[0].text.split()) <= 10 and len(TS.plan_text(long)) <= len(first)


def test_normalize_integration_removes_quotes_and_numbers():
    from stimme.text.normalize import normalize

    ch = TS.plan_text('Am 3. Oktober sagte er: "Ich habe 25 Äpfel." Dann ging er.', normalize)
    assert len(ch) >= 2 and all(not any(q in c.text for q in '"„“') for c in ch)
    assert not any(any(d.isdigit() for d in c.text) for c in ch)


# --------------------------------------------------------------------------------------------------
# Signalverarbeitung
# --------------------------------------------------------------------------------------------------
def test_signal_helpers():
    sr = S.SR
    t = np.arange(sr) / sr
    tone = (0.5 * np.sin(2 * np.pi * 220 * t)).astype(np.float32)
    wav = np.concatenate([np.zeros(4000, np.float32), tone, np.zeros(6000, np.float32)]) + 0.05
    w = S.remove_dc(wav)
    assert abs(float(w.mean())) < 1e-3
    tr = S.trim_silence(w, -45.0)
    assert sr * 0.9 < len(tr) < sr * 1.1
    out = S.normalize_loudness(tr, -23.0, 0.95)
    assert np.abs(out).max() <= 0.95 + 1e-6
    rms = float(np.sqrt(np.mean(out ** 2)))
    assert 0.05 < rms < 0.09  # ~ -23 dBFS = 0.071
    loud = S.normalize_loudness(np.clip(tone * 9, -1, 1) * 1.0, -6.0, 0.9)
    assert np.abs(loud).max() <= 0.9 + 1e-6
    f = S.fade_edges(out, 100)
    assert abs(f[0]) < 1e-3 and abs(f[-1]) < 1e-3
    assert S.trim_silence(np.zeros(1000, np.float32)).size == 0


# --------------------------------------------------------------------------------------------------
# Synthesizer-Plumbing
# --------------------------------------------------------------------------------------------------
def _ids_fn(s: str) -> list[int]:
    return [3 + (ord(c) % 50) for c in s if c != " "] or [3]


@pytest.fixture(scope="module")
def syn():
    torch.manual_seed(0)
    am = M.build_acoustic_model(dict(n_symbols=64, d_model=48, n_heads=2, enc_layers=1, dec_layers=1, enc_ff=96, dec_ff=96,
                                      dur_hidden=32, var_hidden=32))
    am.set_stats(np.full(80, -7.0), np.full(80, 2.0), 4.8, 0.25, 1.5, 1.0)
    return S.Synthesizer.from_components(am, GriffinLimVocoder(n_iter=3), ids_fn=_ids_fn, normalize=lambda s: s)


TEXT = "Hallo Welt. Das ist ein Test, mit Komma! Und noch einer?\n\nNeuer Absatz hier."


def test_synthesize_dtype_length_finite_no_clipping(syn):
    w = syn.synthesize(TEXT)
    assert w.dtype == np.float32 and w.ndim == 1 and syn.sr == 22050
    assert np.isfinite(w).all() and 0 < np.abs(w).max() <= 0.95 + 1e-6
    assert len(w) > 0.5 * 22050
    lead = int(0.08 * 22050)
    assert np.abs(w[:lead - 2]).max() == 0 and np.abs(w[-lead + 2:]).max() == 0  # ~80 ms Stille vorn/hinten
    assert abs(float(w.mean())) < 0.01


def test_pauses_follow_punctuation(syn):
    chunks = syn.plan("Eins. Zwei, drei. Vier.\n\nFünf.")
    assert [c.pause_ms for c in chunks][0] == TS.PAUSE_MS["."] and chunks[2].pause_ms == TS.PAUSE_MS["paragraph"]
    w1 = syn.synthesize("Eins. Zwei.")
    w2 = syn.synthesize("Eins.\n\nZwei.")
    assert len(w2) > len(w1)  # Absatzpause länger als Satzpause


def test_stream_equals_concatenation(syn):
    full = syn.synthesize(TEXT)
    parts = list(syn.stream(TEXT))
    assert len(parts) == len(syn.plan(TEXT)) > 1
    assert all(p.dtype == np.float32 for p in parts)
    cat = np.concatenate(parts)
    assert cat.shape == full.shape and np.allclose(cat, full, atol=1e-6)


def test_empty_and_special_inputs_are_robust(syn):
    for t in ["", "   ", "!!!", "...", "\n", "—", "😀"]:
        w = syn.synthesize(t)
        assert w.dtype == np.float32 and np.isfinite(w).all() and len(w) > 0 and np.abs(w).max() == 0
    assert len(list(syn.stream(""))) == 1
    assert syn.synthesize("Ein Wort").size > 0


def test_speed_and_pitch_parameters(syn):
    n1 = len(syn.synthesize("Das ist ein längerer Testsatz für die Geschwindigkeit."))
    n2 = len(syn.synthesize("Das ist ein längerer Testsatz für die Geschwindigkeit.", speed=1.8))
    assert n2 < n1
    w = syn.synthesize("Ton.", pitch_shift=3.0)
    assert np.isfinite(w).all()
    # unsinnige Werte werden begrenzt, nicht abgelehnt
    assert np.isfinite(syn.synthesize("Ton.", speed=100, pitch_shift=-99)).all()


def test_load_without_weights_raises_german_error(tmp_path):
    with pytest.raises(S.ModelNotFoundError) as e:
        S.Synthesizer.load(tmp_path)
    assert "Akustikmodell" in str(e.value) and isinstance(e.value, FileNotFoundError)


def test_load_roundtrip_griffinlim_and_missing_vocoder(tmp_path):
    am = M.build_acoustic_model(dict(n_symbols=64, d_model=32, n_heads=2, enc_layers=1, dec_layers=1, enc_ff=64, dec_ff=64,
                                      dur_hidden=16, var_hidden=16))
    meta = dict(mel_mean=[-7.0] * 80, mel_std=[2.0] * 80, f0_mean=4.8, f0_std=0.25, energy_mean=1.5, energy_std=1.0)
    M.export_inference({"config": {"model": am.cfg}, "state_dict": am.state_dict(), "meta": meta}, tmp_path / "am.pt")
    with pytest.raises(S.ModelNotFoundError) as e:
        S.Synthesizer.load(tmp_path, vocoder="neural")
    assert "Vokoder" in str(e.value)
    s = S.Synthesizer.load(tmp_path, vocoder="griffinlim")
    s._ids_fn, s._normalize = _ids_fn, (lambda x: x)
    assert np.isfinite(s.synthesize("Hallo.")).all()


def _have_frontend() -> bool:
    try:
        from stimme.text import g2p  # noqa: F401

        return True
    except Exception:  # noqa: BLE001
        return False


@pytest.mark.skipif(not _have_frontend(), reason="stimme.text.g2p nicht verfügbar")
def test_real_text_frontend_plumbing():
    torch.manual_seed(0)
    from stimme.text import phonemes

    am = M.build_acoustic_model(dict(n_symbols=phonemes.N_SYMBOLS, d_model=32, n_heads=2, enc_layers=1, dec_layers=1, enc_ff=64,
                                      dec_ff=64, dur_hidden=16, var_hidden=16))
    s = S.Synthesizer.from_components(am, GriffinLimVocoder(n_iter=2))
    w = s.synthesize("Am 3. Oktober feiern wir den Tag der Deutschen Einheit. Die Konferenz beginnt um 14:30 Uhr.")
    assert w.dtype == np.float32 and np.isfinite(w).all() and len(w) > 22050 * 0.5
    ids = S._wrap(s.ids_fn("hallo, welt."))
    assert ids[0] == ids[-1] == phonemes.SP


def test_bf16_inference_option_and_prosody_noise(syn):
    s = S.Synthesizer.from_components(syn.am, syn.vocoder, ids_fn=_ids_fn, normalize=lambda x: x, am_bf16=True,
                                      dur_noise=0.05, pitch_noise=0.1, energy_noise=0.1)
    w = s.synthesize("Hallo Welt, das ist ein Test.")
    assert w.dtype == np.float32 and np.isfinite(w).all() and np.abs(w).max() <= 0.95 + 1e-6


def test_sf_vocoder_gets_f0_from_acoustic_model_including_pitch_changes(syn):
    """Quelle-Filter-Vokoder: ``mel_to_wav`` bekommt ``aux['f0_hz']`` des Akustikmodells (inkl. pitch_shift/pitch_scale)."""
    seen = []

    class FakeSF:
        needs_f0 = True
        sr = S.SR
        hop = S.HOP

        def mel_to_wav(self, mel, f0=None):
            assert f0 is not None, "SF-Vokoder ohne F0 aufgerufen"
            seen.append(np.asarray(f0, dtype=np.float32))
            assert len(f0) == mel.shape[0]
            t = np.arange((mel.shape[0] - 1) * S.HOP) / S.SR
            return (0.1 * np.sin(2 * np.pi * 150 * t)).astype(np.float32)

    sy = S.Synthesizer.from_components(syn.am, FakeSF(), ids_fn=_ids_fn, normalize=lambda s: s)
    w = sy.synthesize("Hallo Welt.")
    assert len(w) > 0 and seen
    base = np.concatenate(seen)
    seen.clear()
    sy.synthesize("Hallo Welt.", pitch_shift=12.0)
    up = np.concatenate(seen)
    assert up.shape == base.shape
    v = (base > 0) & (up > 0)
    if v.any():  # Oktave höher -> F0 verdoppelt (aux['f0_hz'] enthält die Verschiebung)
        assert np.allclose(up[v] / base[v], 2.0, rtol=2e-2)
    # Vokoder ohne F0-Bedarf wird weiter ohne f0 gerufen (Rückwärtskompatibilität)
    assert not getattr(GriffinLimVocoder(), "needs_f0", True)
