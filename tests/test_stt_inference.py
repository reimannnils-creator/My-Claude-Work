"""Tests der STT-Inferenz: VAD/Segmentierung, Resampling, Recognizer, Streaming.

Ohne echte Gewichte: Fake-Modell/-Decoder (deterministisch, vom Audioinhalt abhängig); zusätzlich ein Plumbing-Test
mit zufällig initialisiertem echtem Modell (``stimme.stt.model.build_model``) und – nur falls vorhanden – ein
End-to-End-Test mit einem echten Zwischen-Checkpoint unter ``$STIMME_DATA/runs/*/ckpt_last.pt`` auf Dev-Äußerungen.
"""
from __future__ import annotations

import io
import json
import threading
import time
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import pytest
import torch

from stimme.config import RAW, RUNS, STT_DATA
from stimme.stt.recognizer import (
    ModelNotFoundError,
    Recognizer,
    Word,
    _Decoded,
    _FallbackDecoder,
    active_level_db,
    normalize_level,
    resample_to_16k,
    to_mono_float32,
)
from stimme.stt.streaming import IncrementalResampler, Partial
from stimme.stt.vad import SR, Segmenter, detect_speech

torch.set_num_threads(1)
pytest.importorskip("stimme.audio.stt_features")


# --------------------------------------------------------------------------------------- Signale
def speechlike(dur: float, f0: float = 120.0, level_db: float = -22.0, seed: int = 0) -> np.ndarray:
    """Harmonisches Signal mit 4-Hz-Amplitudenmodulation (Silben-Rhythmus) ~ stimmhafte Sprache."""
    rng = np.random.default_rng(seed)
    t = np.arange(int(dur * SR)) / SR
    y = np.zeros_like(t)
    for h in range(1, 30):
        if f0 * h > 4000:
            break
        y += np.sin(2 * np.pi * f0 * h * t + rng.uniform(0, 6.28)) / h**0.8
    y *= 0.55 + 0.45 * np.sin(2 * np.pi * 4.0 * t)
    y *= 10 ** (level_db / 20) / np.sqrt((y**2).mean())
    return y.astype(np.float32)


def noise(dur: float, level_db: float, seed: int = 1) -> np.ndarray:
    n = np.random.default_rng(seed).standard_normal(int(dur * SR))
    return (n * 10 ** (level_db / 20) / n.std()).astype(np.float32)


def scene(noise_db: float = -55.0) -> tuple[np.ndarray, list[tuple[float, float]]]:
    """1 s Rauschen, 2 s Sprache, 1,5 s Pause, 1,5 s Sprache, 1 s Rauschen."""
    parts = [
        noise(1.0, noise_db, 1),
        speechlike(2.0, seed=2) + noise(2.0, noise_db, 3),
        noise(1.5, noise_db, 4),
        speechlike(1.5, f0=180, seed=5) + noise(1.5, noise_db, 6),
        noise(1.0, noise_db, 7),
    ]
    return np.concatenate(parts), [(1.0, 3.0), (4.5, 6.0)]


# ---------------------------------------------------------------------------------- Fake-Komponenten
V = 30


class FakeTokenizer:
    """Wie BPETokenizer: Wortanfangs-Token tragen den Marker ▁ (hier jedes dritte)."""

    def __init__(self):
        self.id_to_token = ["<blank>"] + [("▁" if k % 3 == 1 else "") + chr(96 + k) for k in range(1, V)]
        self.word_start = [t.startswith("▁") for t in self.id_to_token]

    def __len__(self):
        return V

    def decode(self, ids):
        return "".join(self.id_to_token[int(i)] for i in ids if int(i) != 0).replace("▁", " ").strip()


class FakeModel(torch.nn.Module):
    """Deterministisch vom Audio abhängig: je geradem Encoder-Frame ein Token aus der mittleren Merkmalsenergie."""

    subsampling = 8
    vocab_size = V

    def __init__(self, delay: float = 0.0):
        super().__init__()
        self.delay = delay
        self.active = 0
        self.max_active = 0
        self.calls = 0
        self._l = threading.Lock()

    def forward(self, x, x_len):
        with self._l:
            self.active += 1
            self.calls += 1
            self.max_active = max(self.max_active, self.active)
        try:
            if self.delay:
                time.sleep(self.delay)
            B, T, _ = x.shape
            Tp = (T + 7) // 8
            m = x.mean(-1)
            m = torch.nn.functional.pad(m[:, None, :], (0, Tp * 8 - T), mode="replicate")[:, 0]
            e = m.view(B, Tp, 8).mean(-1)
            tok = 2 + (torch.floor(e.abs() * 4).long() % 25)
            tok = torch.where(torch.arange(Tp)[None, :] % 2 == 0, tok, torch.zeros_like(tok))
            logits = torch.zeros(B, Tp, V)
            logits.scatter_(2, tok[..., None], 10.0)
            return logits, (x_len + 7) // 8
        finally:
            with self._l:
                self.active -= 1


class FakeDecoder(SimpleNamespace):
    """Spy: zählt Greedy-/Beam-Aufrufe; die Beam-Search liefert dasselbe wie greedy (Text identisch)."""

    def __init__(self):
        super().__init__(n_greedy=0, beams=[], n_beam_decode=0)
        outer = self

        class CTCBeamSearch:
            def __init__(self, tokenizer, lm=None, beam_size=24, lm_weight=0.5, word_bonus=1.0, token_prune=-10.0,
                         top_k=20, oov_penalty=-5.0, oov_char_penalty=0.0):
                self.tokenizer, self.lm = tokenizer, lm
                self.params = dict(beam_size=beam_size, lm_weight=lm_weight, word_bonus=word_bonus, top_k=top_k,
                                   oov_penalty=oov_penalty, oov_char_penalty=oov_char_penalty)
                outer.beams.append(self.params)

            def decode(self, logp):
                outer.n_beam_decode += 1
                return _FallbackDecoder.greedy_decode(logp, self.tokenizer)

        self.CTCBeamSearch = CTCBeamSearch

    def greedy_decode(self, logp, tokenizer):
        self.n_greedy += 1
        return _FallbackDecoder.greedy_decode(logp, tokenizer)


META = dict(feat_mean=[0.0] * 80, feat_std=[1.0] * 80, q_min=-14.0, q_step=0.1)


def make_rec(use_lm: bool = True, delay: float = 0.0, **kw) -> tuple[Recognizer, FakeModel, FakeDecoder]:
    model, dec = FakeModel(delay), FakeDecoder()
    rec = Recognizer(model, FakeTokenizer(), dict(META), lm=object() if use_lm else None, decoder_module=dec, **kw)
    return rec, model, dec


@pytest.fixture(scope="module")
def rec_fake():
    return make_rec()[0]


# ----------------------------------------------------------------------------------------------- VAD
def test_vad_silence_and_noise_yield_no_segments():
    assert detect_speech(np.zeros(5 * SR, np.float32)) == []
    assert detect_speech(noise(10, -50)) == []
    assert detect_speech(noise(10, -70)) == []
    assert detect_speech(np.zeros(100, np.float32)) == []  # kürzer als ein Rahmen
    assert detect_speech(np.zeros(0, np.float32)) == []


@pytest.mark.parametrize("noise_db", [-70.0, -55.0, -45.0])
def test_vad_finds_speech_boundaries(noise_db):
    x, truth = scene(noise_db)
    segs = detect_speech(x)
    assert len(segs) == 2, segs
    for (a, b), (ta, tb) in zip(segs, truth):
        assert abs(a - ta) < 0.25 and abs(b - tb) < 0.25, (segs, truth)


def test_vad_ignores_short_click_and_detects_quiet_speech():
    x = np.concatenate([noise(1, -70, 1), noise(0.05, -20, 2), noise(1, -70, 3)])
    assert detect_speech(x) == []
    quiet = np.concatenate([noise(1, -75, 4), speechlike(2, level_db=-48) + noise(2, -75, 5), noise(1, -75, 6)])
    segs = detect_speech(quiet)
    assert len(segs) == 1 and abs(segs[0][0] - 1.0) < 0.3 and abs(segs[0][1] - 3.0) < 0.3


def test_vad_speech_from_first_sample():
    x = np.concatenate([speechlike(2, seed=1) + noise(2, -55, 1), noise(1.5, -55, 2), speechlike(1, seed=3) + noise(1, -55, 3)])
    segs = detect_speech(x)
    assert len(segs) == 2 and segs[0][0] < 0.2


def test_vad_noise_floor_adapts_to_louder_noise():
    # Rauschen springt von -65 auf -50 dB: nach der Eingewöhnung (~5 s) darf nichts mehr als Sprache gelten
    x = np.concatenate([noise(3, -65, 1), noise(12, -50, 2)])
    segs = detect_speech(x)
    assert all(b < 3 + 6.5 for _, b in segs), segs


def test_segmenter_is_chunk_size_independent():
    x = np.concatenate([noise(1, -55, 1), speechlike(2) + noise(2, -55, 2), noise(1.5, -55, 3),
                        speechlike(22, seed=4) + noise(22, -55, 5), noise(2, -55, 6), speechlike(3, seed=7) + noise(3, -55, 8)])
    ref = Segmenter()
    want = [(s.start, s.end, s.reason) for s in ref.push(x) + ref.flush()]
    assert len(want) >= 4
    rng = np.random.default_rng(0)
    for _ in range(4):
        sg, got, i = Segmenter(), [], 0
        while i < len(x):
            n = int(rng.integers(1, 9000))
            got += sg.push(x[i : i + n])
            i += n
        got += sg.flush()
        assert [(s.start, s.end, s.reason) for s in got] == want


def test_segmenter_forced_cut_contiguous_and_bounded():
    x = speechlike(50, seed=9) + noise(50, -55, 9)  # 50 s ohne Pause
    sg = Segmenter()
    segs = sg.push(x) + sg.flush()
    assert len(segs) >= 3
    for a, b in zip(segs[:-1], segs[1:]):
        assert b.start >= a.end  # keine Überlappung
        assert b.start - a.end <= 1  # nahtlos (Schnitt)
    for s in segs:
        assert 0 <= s.start < s.end <= len(x)
        assert s.duration_s <= 16.0 + 0.3
    assert segs[-1].end > len(x) - SR // 2


def test_segmenter_endpoint_latency():
    """Segment schließt ~0,7 s nach Sprachende (+ Rahmenverzug), nicht früher."""
    x, _ = scene(-55)
    sg = Segmenter()
    closed_at = None
    pos = 0
    while pos < len(x) and closed_at is None:
        pos += 160
        if sg.push(x[pos - 160 : pos]):
            closed_at = pos / SR
    assert closed_at is not None and 3.0 + 0.65 < closed_at < 3.0 + 1.1, closed_at


# --------------------------------------------------------------------------------- Audio-Helfer
def test_to_mono_float32_variants():
    i16 = (np.sin(np.arange(1000) / 10) * 16384).astype(np.int16)
    f = to_mono_float32(i16)
    assert f.dtype == np.float32 and abs(f).max() <= 0.5 + 1e-3
    st = np.stack([i16, i16], axis=1)
    assert np.allclose(to_mono_float32(st), f) and np.allclose(to_mono_float32(st.T), f)
    bad = np.array([0.1, np.nan, np.inf, -np.inf], np.float64)
    assert np.isfinite(to_mono_float32(bad)).all()
    with pytest.raises(ValueError):
        to_mono_float32(np.zeros((2, 2, 2)))


def test_level_normalization_limits():
    x = speechlike(2, level_db=-40) + noise(2, -80, 1)
    y, g = normalize_level(x, -25.0)
    assert abs(active_level_db(y) - (-25.0)) < 1.0 and abs(g - 15.0) < 1.0
    quiet, g2 = normalize_level(noise(2, -90, 1), -25.0)
    assert g2 <= 30.0 + 1e-6  # Verstärkung begrenzt (MAX_GAIN_DB)
    loud, g3 = normalize_level(np.clip(speechlike(2, level_db=-3) * 5, -1, 1), -25.0)
    assert np.abs(loud).max() <= 0.98 + 1e-6 and g3 < 0


@pytest.mark.parametrize("sr", [8000, 11025, 22050, 32000, 44100, 48000])
def test_incremental_resampler_matches_offline(sr):
    n = int(sr * 3.3)
    x = (np.random.default_rng(sr).standard_normal(n) * 0.1).astype(np.float32)
    ref = resample_to_16k(x, sr)
    rs = IncrementalResampler(sr)
    rng = np.random.default_rng(1)
    out, i = [], 0
    while i < n:
        k = int(rng.integers(1, 5000))
        out.append(rs.process(x[i : i + k]))
        i += k
    out.append(rs.flush())
    y = np.concatenate(out)
    assert len(y) == len(ref) == -(-n * 16000 // sr)
    assert np.max(np.abs(y - ref)) < 2e-6


# ------------------------------------------------------------------------------ Laden / Fehlerfälle
def test_load_without_weights_raises_german_error(tmp_path):
    with pytest.raises(ModelNotFoundError) as ei:
        Recognizer.load(tmp_path)
    msg = str(ei.value)
    assert "trainiert" in msg and "model.pt" in msg and str(tmp_path) in msg
    assert isinstance(ei.value, FileNotFoundError)
    with pytest.raises(ModelNotFoundError):
        Recognizer.load(tmp_path / "gibt_es_nicht")


def test_load_default_dir_message_mentions_models_stt(monkeypatch, tmp_path):
    monkeypatch.setenv("STIMME_MODELS", str(tmp_path))
    import stimme.stt.recognizer as R

    monkeypatch.setattr(R, "MODELS", tmp_path)
    with pytest.raises(ModelNotFoundError) as ei:
        Recognizer.load()
    assert str(tmp_path / "stt") in str(ei.value)


# ------------------------------------------------------------------------------------- Recognizer
def test_transcribe_basic_structure(rec_fake):
    x, truth = scene()
    r = rec_fake.transcribe(x, SR)
    assert abs(r.duration_s - len(x) / SR) < 1e-9
    assert len(r.segments) == 2
    assert r.text == " ".join(s.text for s in r.segments) and r.text
    assert r.rtf > 0 and r.compute_s > 0
    for s, (ta, tb) in zip(r.segments, truth):
        assert abs(s.start_s - ta) < 0.3 and abs(s.end_s - tb) < 0.3
    assert r.words and all(isinstance(w, Word) for w in r.words)
    assert " ".join(w.text for w in r.words) == r.text
    for w, w2 in zip(r.words[:-1], r.words[1:]):
        assert w.start <= w.end and w.end <= w2.start + 1e-9
    assert all(0.0 <= w.confidence <= 1.0 for w in r.words)
    assert r.words[0].start >= r.segments[0].start_s - 1e-6 and r.words[-1].end <= r.duration_s + 0.1
    a, b, c, d = r.words[0]  # NamedTuple: (wort, start, ende, konfidenz)
    assert r.words[0].word == r.words[0].text
    assert (a, b, c, d) == tuple(r.words[0]) and isinstance(a, str) and b <= c and 0 <= d <= 1
    json.dumps(r.to_dict())


def test_transcribe_silence_noise_and_empty(rec_fake):
    for x in (np.zeros(3 * SR, np.float32), noise(5, -50), np.zeros(0, np.float32), np.zeros(10, np.float32)):
        r = rec_fake.transcribe(x, SR)
        assert r.text == "" and r.words == []
    # sehr leises, aber vorhandenes Signal unterhalb der Stille-Schwelle: nicht dekodieren
    assert rec_fake.transcribe(noise(3, -90), SR).text == ""


def test_transcribe_input_variants_agree(rec_fake):
    x, _ = scene()
    base = rec_fake.transcribe(x, SR).text
    i16 = np.clip(np.rint(x * 32768), -32768, 32767).astype(np.int16)
    assert rec_fake.transcribe(i16, SR).text == base  # int16 skaliert
    assert rec_fake.transcribe(np.stack([x, x], 1), SR).text == base  # Stereo
    assert rec_fake.transcribe(x.astype(np.float64), SR).text == base
    x44 = np.asarray(__import__("scipy.signal", fromlist=["x"]).resample_poly(x, 441, 160), np.float32)
    r44 = rec_fake.transcribe(x44, 44100)
    assert len(r44.segments) == 2 and abs(r44.duration_s - len(x) / SR) < 0.01
    with pytest.raises(ValueError):
        rec_fake.transcribe(x, 0)


def test_level_invariance(rec_fake):
    """Pegelnormierung: dasselbe Segment 20 dB leiser wird auf denselben Pegel/dieselbe Wellenform normiert."""
    seg = speechlike(3, seed=3) + noise(3, -55, 4)
    a = rec_fake.prepare_segment(seg)
    b = rec_fake.prepare_segment(seg * 0.1)
    assert np.allclose(a, b, atol=2e-3 * np.abs(a).max())
    assert abs(active_level_db(a) - rec_fake.target_dbfs) < 1.0
    assert rec_fake.prepare_segment(noise(3, -80, 1)) is None  # praktisch still: nicht dekodieren
    short = rec_fake.prepare_segment(speechlike(0.2))
    assert len(short) >= int(0.5 * SR)  # Mindestlänge per Auffüllen


def test_long_audio_is_split_into_short_segments(rec_fake):
    parts = []
    for k in range(7):
        parts += [speechlike(8, seed=k) + noise(8, -55, k), noise(0.9, -55, 50 + k)]
    x = np.concatenate(parts)  # ~62 s
    r = rec_fake.transcribe(x, SR)
    assert len(r.segments) >= 7
    for s in r.segments:
        assert s.end_s - s.start_s <= 20.0
    starts = [s.start_s for s in r.segments]
    assert starts == sorted(starts)
    for a, b in zip(r.segments[:-1], r.segments[1:]):
        assert b.start_s >= a.end_s - 1e-6  # keine Überlappung


def test_vad_disabled_uses_fixed_chunks(rec_fake):
    x = np.concatenate([speechlike(30, seed=1) + noise(30, -55, 1)])
    r = rec_fake.transcribe(x, SR, vad=False)
    assert len(r.segments) == 2 and all(s.end_s - s.start_s <= 16.0 + 1e-6 for s in r.segments)
    bounds = rec_fake._fixed_chunks(x)
    assert bounds[0][0] == 0 and bounds[-1][1] == len(x) and bounds[0][1] == bounds[1][0]


def test_words_timestamps_and_confidence():
    rec, _, _ = make_rec()
    tok = rec.tokenizer
    # Token: 1='▁a', 2='b', 4='▁d', 5='e'
    assert tok.word_start[1] and not tok.word_start[2] and tok.word_start[4]
    T = 14
    p = np.full((T, V), 0.001)
    p[:, 0] = 0.9
    emis = {2: (1, 0.8), 3: (2, 0.6), 8: (4, 0.9), 10: (5, 0.5)}
    for f, (t, pr) in emis.items():
        p[f, :] = (1 - pr) / (V - 1)
        p[f, t] = pr
    logp = np.log(p).astype(np.float32)
    res = _Decoded("ab de", [1, 2, 4, 5], [2, 3, 8, 10])
    w = rec._words(res, logp, offset_s=10.0)
    st = rec.stride_s
    assert abs(st - 0.08) < 1e-9
    assert [x.text for x in w] == ["ab", "de"]
    assert abs(w[0].start - (10.0 + 2 * st)) < 1e-9 and abs(w[0].end - (10.0 + 4 * st)) < 1e-9
    assert abs(w[1].start - (10.0 + 8 * st)) < 1e-9 and abs(w[1].end - (10.0 + 11 * st)) < 1e-9
    assert abs(w[0].confidence - np.sqrt(0.8 * 0.6)) < 1e-4
    assert abs(w[1].confidence - np.sqrt(0.9 * 0.5)) < 1e-4
    # Rückfall bei inkonsistenten Daten (Wortzahl passt nicht zu den Token-Gruppen): proportionale Verteilung
    w2 = rec._words(_Decoded("ab de fg", [1, 2, 4, 5], [2, 3, 8, 10]), logp, 0.0)
    assert [x.text for x in w2] == ["ab", "de", "fg"] and w2[0].start <= w2[1].start <= w2[2].start
    assert rec._words(_Decoded("", [], []), logp, 0.0) == []


def test_decode_parameters_and_overrides():
    rec, _, dec = make_rec(decode_params={"beam_size": 8})
    assert rec.decode_params["beam_size"] == 8 and rec.decode_params["lm_weight"] == 0.5
    x, _ = scene()
    rec.transcribe(x, SR)
    rec.transcribe(x, SR, lm_weight=0.9, word_bonus=2.0)
    rec.transcribe(x, SR, lm_weight=0.9, word_bonus=2.0)  # gleicher Satz -> Decoder wiederverwendet
    assert [b["beam_size"] for b in dec.beams] == [8, 8] and dec.beams[1]["lm_weight"] == 0.9
    assert dec.n_beam_decode == 6 and dec.n_greedy == 0
    rec.transcribe(x, SR, use_lm=False)  # greedy
    assert dec.n_greedy == 2
    rec2, _, dec2 = make_rec(use_lm=False)  # ohne LM: greedy
    rec2.transcribe(x, SR)
    assert dec2.n_greedy == 2 and not dec2.beams and not rec2.has_lm
    rec3 = Recognizer(FakeModel(), FakeTokenizer(), {**META, "decode": {"beam_size": 5, "lm_weight": 0.1}},
                      lm=object(), decoder_module=FakeDecoder())
    assert rec3.decode_params["beam_size"] == 5 and rec3.decode_params["lm_weight"] == 0.1


def test_thread_safety_serializes_forward_and_agrees():
    rec, model, _ = make_rec(delay=0.01)
    x, _ = scene()
    want = rec.transcribe(x, SR)
    results, errors = [], []

    def work():
        try:
            results.append(rec.transcribe(x, SR))
        except Exception as e:  # noqa: BLE001
            errors.append(e)

    ths = [threading.Thread(target=work) for _ in range(5)]
    [t.start() for t in ths]
    [t.join() for t in ths]
    assert not errors and len(results) == 5
    assert model.max_active == 1  # Modell-Forward nie parallel
    assert all(r.text == want.text and [tuple(w) for w in r.words] == [tuple(w) for w in want.words] for r in results)


def test_transcribe_file_roundtrip(tmp_path, rec_fake):
    import soundfile as sf

    x, _ = scene()
    p = tmp_path / "a.wav"
    sf.write(str(p), x, SR, subtype="PCM_16")
    r = rec_fake.transcribe_file(p)
    assert len(r.segments) == 2 and r.text


# ------------------------------------------------------------------------------------- Streaming
def _chunks(x, rng, lo=1, hi=6000):
    i = 0
    while i < len(x):
        n = int(rng.integers(lo, hi))
        yield x[i : i + n]
        i += n


def _stream(rec, x, sr, rng, **kw):
    s = rec.stream(**kw)
    events = []
    for c in _chunks(x, rng):
        events += s.feed(c, sr)
    events += s.flush()
    return s, events


@pytest.mark.parametrize("sr", [16000, 44100])
def test_streaming_equals_offline_with_random_chunks(sr):
    rec, _, _ = make_rec()
    x16 = np.concatenate([noise(1, -55, 1), speechlike(2.5, seed=1) + noise(2.5, -55, 2), noise(1.2, -55, 3),
                          speechlike(21, seed=4) + noise(21, -55, 5), noise(1.5, -55, 6),
                          speechlike(1.5, f0=170, seed=7) + noise(1.5, -55, 8), noise(1, -55, 9)])
    x = x16 if sr == 16000 else np.asarray(__import__("scipy.signal", fromlist=["x"]).resample_poly(x16, 441, 160), np.float32)
    off = rec.transcribe(x, sr)
    assert len(off.segments) >= 4  # inkl. harter 16-s-Grenze
    for seed in (0, 1, 2):
        s, events = _stream(rec, x, sr, np.random.default_rng(seed))
        res = s.finalize()
        assert [(round(a.start_s, 6), round(a.end_s, 6), a.text) for a in res.segments] == \
               [(round(a.start_s, 6), round(a.end_s, 6), a.text) for a in off.segments]
        assert res.text == off.text
        finals = [e for e in events if e.is_final]
        assert [e.text for e in finals] == [a.text for a in off.segments]
        assert [tuple(w) for w in res.words] == pytest.approx([tuple(w) for w in off.words], abs=1e-6) or \
               [w.text for w in res.words] == [w.text for w in off.words]
        assert abs(res.duration_s - off.duration_s) < 1e-3


def test_streaming_partials_then_final_and_decoder_usage():
    rec, _, dec = make_rec()
    x, _ = scene()
    x = np.concatenate([x[: 3 * SR], speechlike(6, seed=11) + noise(6, -55, 11), noise(1.5, -55, 12)])
    s, events = _stream(rec, x, SR, np.random.default_rng(3))
    parts = [e for e in events if not e.is_final]
    finals = [e for e in events if e.is_final]
    assert parts and finals
    assert all(isinstance(e, Partial) for e in events)
    # jedes Final steht nach den zugehörigen Zwischenergebnissen
    assert events.index(finals[0]) > events.index(parts[0])
    assert all(p.end_s > p.start_s for p in parts)
    assert s.stats["partial_calls"] >= len(parts) >= 3
    assert dec.n_greedy == s.stats["partial_calls"] and dec.n_beam_decode == s.stats["final_calls"]
    # Zwischenergebnisse etwa alle 0,5 s Audio: Mindestabstand
    ends = [p.end_s for p in parts if p.segment == parts[0].segment]
    assert all(b - a >= 0.45 for a, b in zip(ends[:-1], ends[1:]))
    # Duplikate werden unterdrückt
    texts = [p.text for p in parts if p.segment == parts[0].segment]
    assert all(a != b for a, b in zip(texts[:-1], texts[1:]))
    json.dumps([e.to_dict() for e in events])


def test_streaming_bytes_int16_input_and_odd_splits():
    rec, _, _ = make_rec()
    x, _ = scene()
    i16 = np.clip(np.rint(x * 32768), -32768, 32767).astype(np.int16)
    off = rec.transcribe(i16, SR)
    s = rec.stream()
    raw = i16.tobytes()
    rng = np.random.default_rng(5)
    i = 0
    while i < len(raw):  # beliebige Bytegrenzen, auch mitten im Sample
        n = int(rng.integers(1, 4001))
        s.feed(raw[i : i + n], SR)
        i += n
    assert s.finalize().text == off.text
    s2 = rec.stream()
    s2.feed(x.astype(np.float32).tobytes(), SR, dtype="float32")
    assert s2.finalize().text == rec.transcribe(x, SR).text


def test_streaming_lifecycle():
    rec, _, _ = make_rec()
    x, _ = scene()
    s = rec.stream()
    assert s.feed(np.zeros(0, np.float32), SR) == []
    s.feed(x[: SR * 2], SR)
    assert s.in_speech and abs(s.audio_seconds - 2.0) < 0.01
    with pytest.raises(ValueError):
        s.feed(x[:100], 8000)  # Abtastrate wechselt
    r1 = s.finalize()
    assert s.finalize().text == r1.text  # idempotent
    assert s.flush() == []
    with pytest.raises(RuntimeError):
        s.feed(x[:100], SR)
    s.reset()  # Zustand zurücksetzbar
    for c in _chunks(x, np.random.default_rng(0)):
        s.feed(c, SR)
    assert s.finalize().text == rec.transcribe(x, SR).text
    # leere Sitzung
    e = rec.stream().finalize()
    assert e.text == "" and e.duration_s == 0.0 and e.words == []


def test_streaming_silence_only_emits_nothing():
    rec, model, _ = make_rec()
    s = rec.stream()
    ev = []
    for c in _chunks(noise(8, -60, 1), np.random.default_rng(0)):
        ev += s.feed(c, SR)
    ev += s.flush()
    assert ev == [] and model.calls == 0  # keine Rechenzeit für Stille


def test_streaming_buffer_stays_bounded():
    rec, _, _ = make_rec()
    s = rec.stream()
    x = np.concatenate([speechlike(3, seed=k) + noise(3, -55, k) if k % 2 == 0 else noise(2, -55, k) for k in range(20)])
    worst = 0
    for c in _chunks(x, np.random.default_rng(0), 100, 3000):
        s.feed(c, SR)
        worst = max(worst, len(s._buf))
    assert worst < SR * 18  # offenes Segment (<= 16 s) + Vorlauf


def test_events_behave_like_list_and_single_partial():
    rec, _, _ = make_rec()
    x, _ = scene()
    s = rec.stream()
    seen_single = []
    for c in _chunks(x, np.random.default_rng(2), 800, 2400):
        ev = s.feed(c, SR)
        assert isinstance(ev, list)
        seen_single.append((ev.text, ev.is_final, ev.start, ev.end))  # wie ein einzelnes Partial benutzbar
        if not ev:
            assert ev.text == "" and ev.is_final is False and ev.start is None
        else:
            assert ev[-1].start == ev[-1].start_s and ev[-1].end == ev[-1].end_s
    last = s.flush()
    assert isinstance(last, list) and (not last or last.is_final)
    assert any(t for t, *_ in seen_single)


def test_streaming_sessions_in_parallel_threads_share_model():
    rec, model, _ = make_rec(delay=0.002)
    x, _ = scene()
    want = rec.transcribe(x, SR).text
    out, errs = {}, []

    def work(k):
        try:
            s = rec.stream()
            for c in _chunks(x, np.random.default_rng(k), 500, 3000):
                s.feed(c, SR)
            out[k] = s.finalize().text
        except Exception as e:  # noqa: BLE001
            errs.append(e)

    ths = [threading.Thread(target=work, args=(k,)) for k in range(4)]
    [t.start() for t in ths]
    [t.join() for t in ths]
    assert not errs and set(out.values()) == {want}
    assert model.max_active == 1


def test_partial_failure_does_not_break_session(monkeypatch):
    rec, _, _ = make_rec()
    x, _ = scene()
    want = rec.transcribe(x, SR).text
    orig = rec.transcribe_segment

    def flaky(wav, offset_s=0.0, *, final=True, **kw):
        if not final:
            raise RuntimeError("Zwischenergebnis kaputt")
        return orig(wav, offset_s, final=final, **kw)

    monkeypatch.setattr(rec, "transcribe_segment", flaky)
    s = rec.stream()
    for c in _chunks(x, np.random.default_rng(0)):
        s.feed(c, SR)
    assert s.finalize().text == want


def test_segmenter_long_single_push_equals_chunked():
    """> 60 s in einem Push (interne Blockverarbeitung) == kleine Chunks."""
    parts = []
    for k in range(9):
        parts += [speechlike(11, seed=k) + noise(11, -55, k), noise(1.3, -55, 40 + k)]
    x = np.concatenate(parts)  # ~110 s
    a = Segmenter()
    want = [(s.start, s.end, s.reason) for s in a.push(x) + a.flush()]
    assert len(want) >= 9
    b, got, i = Segmenter(), [], 0
    rng = np.random.default_rng(3)
    while i < len(x):
        n = int(rng.integers(1000, 200000))
        got += b.push(x[i : i + n])
        i += n
    got += b.flush()
    assert [(s.start, s.end, s.reason) for s in got] == want


def test_blockwise_resampling_equals_direct():
    x = (np.random.default_rng(0).standard_normal(44100 * 7) * 0.1).astype(np.float32)
    a = resample_to_16k(x, 44100, blockwise=False)
    b = resample_to_16k(x, 44100, blockwise=True)
    assert len(a) == len(b) and np.max(np.abs(a - b)) < 2e-6
    assert abs(float(a.std()) - 0.1 * (16 / 44.1) ** 0.5) < 0.003  # Pegel bleibt erhalten (kein Verstärkungsfehler)


def test_quiet_speech_is_normalized_and_decoded():
    rec, model, _ = make_rec()
    x = np.concatenate([noise(1, -90, 1), speechlike(2, level_db=-52) + noise(2, -90, 2), noise(1, -90, 3)])
    r = rec.transcribe(x, SR)
    assert r.text and model.calls >= 1  # -52 dBFS wird auf Zielpegel angehoben


# --------------------------------------------------------------- echtes (zufälliges) Modell: Plumbing
def _random_real_model(tmp_path: Path, **ckpt_extra):
    model_mod = pytest.importorskip("stimme.stt.model")
    bpe_mod = pytest.importorskip("stimme.text.bpe")
    tok = bpe_mod.CharTokenizer()
    torch.manual_seed(0)
    cfg = {"model": dict(d_model=64, n_layers=2, n_heads=2, conv_kernel=7, vocab_size=len(tok), dropout=0.0)}
    m = model_mod.build_model(cfg)
    meta = dict(META, vocab_size=len(tok), subsampling=m.subsampling, bpe_file="bpe.json", **ckpt_extra)
    torch.save({"config": cfg, "state_dict": m.state_dict(), "meta": meta}, tmp_path / "model.pt")
    tok.save(tmp_path / "bpe.json")
    return tok


def test_random_real_model_plumbing(tmp_path):
    _random_real_model(tmp_path)
    rec = Recognizer.load(tmp_path, use_lm=True)  # lm.bin fehlt -> greedy, kein Fehler
    assert not rec.has_lm and rec.subsampling == 8 and abs(rec.stride_s - 0.08) < 1e-12
    x, _ = scene()
    r = rec.transcribe(x, SR)
    assert isinstance(r.text, str) and r.duration_s > 0 and r.rtf > 0
    lp = rec.log_probs(speechlike(3.2).astype(np.float32))
    assert lp.shape == (-(-(int(3.2 * SR) // 160 + 1) // 8), len(rec.tokenizer))
    assert np.allclose(np.exp(lp).sum(-1), 1.0, atol=1e-4)
    s = rec.stream()
    for c in _chunks(x, np.random.default_rng(0)):
        s.feed(c, SR)
    assert s.finalize().text == r.text
    assert isinstance(rec.info(), dict)
    # bf16-Autocast läuft ebenfalls
    rec_bf = Recognizer.load(tmp_path, use_lm=False, bf16=True)
    assert rec_bf.log_probs(speechlike(1.0)).shape[1] == len(rec.tokenizer)


def test_load_rejects_vocab_mismatch(tmp_path):
    _random_real_model(tmp_path)
    (tmp_path / "bpe.json").unlink()
    pytest.importorskip("stimme.text.bpe").BPETokenizer.train(["ein kleiner test satz"] * 4, 40).save(tmp_path / "bpe.json")
    from stimme.stt.recognizer import ModelLoadError

    with pytest.raises(ModelLoadError):
        Recognizer.load(tmp_path)


def test_load_missing_bpe_gives_clear_error(tmp_path, monkeypatch):
    import stimme.stt.recognizer as R

    monkeypatch.setattr(R, "STT_DATA", tmp_path / "leer")  # hermetisch: kein bpe.json aus $STIMME_DATA/stt
    _random_real_model(tmp_path)
    (tmp_path / "bpe.json").unlink()
    with pytest.raises(ModelNotFoundError) as ei:
        Recognizer.load(tmp_path)
    assert "bpe.json" in str(ei.value)


def test_load_corrupt_checkpoint(tmp_path):
    (tmp_path / "model.pt").write_bytes(b"kein checkpoint")
    from stimme.stt.recognizer import ModelLoadError

    with pytest.raises(ModelLoadError):
        Recognizer.load(tmp_path)


# ---------------------------------------------------------- echter Decoder + echtes LM (sobald vorhanden)
def _tiny_lm(tmp_path: Path):
    lm_mod = pytest.importorskip("stimme.stt.lm")
    corpus = tmp_path / "c.txt"
    corpus.write_text("\n".join(["ein kleines haus", "ein großes haus", "das kleine haus steht hier", "ein haus"] * 5) + "\n",
                      encoding="utf-8")
    lm = lm_mod.NGramLM.train([str(corpus)], vocab_size=50, order=3)
    lm.save(tmp_path / "lm.bin")
    return lm


def _clean_logp(tok, text: str, every: int = 3, p: float = 0.95, pad: int = 4) -> tuple[np.ndarray, list[int]]:
    ids = tok.encode(text)
    T = pad + every * len(ids) + pad
    lp = np.full((T, len(tok)), np.log((1 - p) / (len(tok) - 1)), np.float32)
    lp[:, 0] = np.log(0.9)
    frames = []
    for k, t in enumerate(ids):
        f = pad + k * every
        lp[f, :] = np.log((1 - p) / (len(tok) - 1))
        lp[f, t] = np.log(p)
        frames.append(f)
    return lp, frames


def test_real_decoder_words_on_clean_posteriors(tmp_path):
    pytest.importorskip("stimme.stt.decoder")
    bpe = pytest.importorskip("stimme.text.bpe")
    tok = bpe.CharTokenizer()
    lm = _tiny_lm(tmp_path)
    rec = Recognizer(FakeModel(), tok, dict(META), lm=lm)  # echter Decoder + echtes LM
    assert rec.has_lm
    lp, frames = _clean_logp(tok, "ein kleines haus")
    for final in (False, True):  # greedy bzw. Beam-Search + LM
        res = rec.decode_logp(lp, final=final)
        assert res.text == "ein kleines haus" and res.frames == frames
        ws = rec._words(res, lp, offset_s=2.0)
        assert [w.text for w in ws] == ["ein", "kleines", "haus"]
        assert all(w.confidence > 0.9 for w in ws)
        assert abs(ws[0].start - (2.0 + frames[0] * 0.08)) < 1e-9  # Wortbeginn = Frame des Wortmarkers ▁
        assert ws[0].start < ws[1].start < ws[2].start and all(w.start < w.end for w in ws)


def test_real_decoder_and_lm_loaded_from_directory(tmp_path):
    pytest.importorskip("stimme.stt.decoder")
    _random_real_model(tmp_path)
    _tiny_lm(tmp_path)
    rec = Recognizer.load(tmp_path, use_lm=True, beam_size=6, lm_weight=0.3)
    assert rec.has_lm and rec.decode_params["beam_size"] == 6 and rec.decode_params["lm_weight"] == 0.3
    x, _ = scene()
    r = rec.transcribe(x, SR)  # Beam-Search über Zufallsmodell: nur Fehlerfreiheit/Struktur
    assert isinstance(r.text, str) and r.duration_s > 0
    s = rec.stream()
    for c in _chunks(x, np.random.default_rng(0)):
        s.feed(c, SR)
    assert s.finalize().text == r.text
    assert not Recognizer.load(tmp_path, use_lm=False).has_lm
    (tmp_path / "decode.json").write_text(json.dumps({"beam_size": 11, "word_bonus": 2.5}))
    rec2 = Recognizer.load(tmp_path)
    assert rec2.decode_params["beam_size"] == 11 and rec2.decode_params["word_bonus"] == 2.5


# ------------------------------------------------------------------------- echte Daten (skipif)
DEV = RAW / "mls_de" / "dev.parquet"


def _dev_utts(n: int):
    import pyarrow.parquet as pq
    import soundfile as sf

    pf = pq.ParquetFile(DEV)
    tb = pf.read_row_group(0, columns=["audio", "transcript"]).slice(0, n).to_pylist()
    return [(sf.read(io.BytesIO(r["audio"]["bytes"]), dtype="float32")[0], r["transcript"]) for r in tb]


@pytest.mark.skipif(not DEV.exists(), reason="MLS-Dev-Daten fehlen")
def test_vad_on_real_dev_audio_and_streaming_consistency():
    utts = _dev_utts(4)
    for w, _ in utts:
        sg = Segmenter()
        segs = sg.push(w) + sg.flush()
        assert segs and sum(s.duration_s for s in segs) / (len(w) / SR) > 0.6
        assert all(0 <= s.start < s.end <= len(w) for s in segs)
        sg2, got, i = Segmenter(), [], 0
        rng = np.random.default_rng(0)
        while i < len(w):
            n = int(rng.integers(1, 7000))
            got += sg2.push(w[i : i + n])
            i += n
        got += sg2.flush()
        assert [(s.start, s.end) for s in got] == [(s.start, s.end) for s in segs]


@pytest.mark.skipif(not DEV.exists() or not (STT_DATA / "fbank.u8").exists() or not (STT_DATA / "dev.jsonl").exists(),
                    reason="STT-Datensatz ($STIMME_DATA/stt) fehlt")
def test_inference_features_equal_training_features():
    """Merkmalspfad des Recognizers (stt_fbank -> Quantisierungs-Roundtrip -> feat_mean/std) == fbank.u8 des Trainings."""
    import pyarrow.parquet as pq
    import soundfile as sf

    meta = json.loads((STT_DATA / "meta.json").read_text())
    rows = [json.loads(line) for line in (STT_DATA / "dev.jsonl").open()][:2]
    want = {r["id"]: r for r in rows}
    fb = np.memmap(STT_DATA / "fbank.u8", dtype=np.uint8, mode="r").reshape(-1, 80)
    pf = pq.ParquetFile(DEV)
    audio = {}
    for rg in range(min(4, pf.metadata.num_row_groups)):
        for x in pf.read_row_group(rg, columns=["id", "audio"]).to_pylist():
            if x["id"] in want:
                audio[x["id"]] = x["audio"]["bytes"]
    if not audio:
        pytest.skip("Dev-Äußerungen nicht in den ersten Row-Groups")
    q = meta["quant"]
    rec = Recognizer(FakeModel(), FakeTokenizer(), dict(feat_mean=meta["feat_mean"], feat_std=meta["feat_std"],
                                                        q_min=q["q_min"], q_step=q["q_step"]), decoder_module=FakeDecoder())
    std = np.maximum(np.asarray(meta["feat_std"], np.float32), 1e-3)
    for uid, data in audio.items():
        r = want[uid]
        wav, sr = sf.read(io.BytesIO(data), dtype="float32")
        assert sr == SR
        ref = (fb[r["offset"] : r["offset"] + r["n_frames"]].astype(np.float32) * q["q_step"] + q["q_min"]
               - np.asarray(meta["feat_mean"], np.float32)) / std
        got = rec._features(wav).numpy()
        assert got.shape == ref.shape and np.max(np.abs(got - ref)) < 1e-4


def _latest_ckpt():
    c = sorted(RUNS.glob("*/ckpt_last.pt"), key=lambda p: p.stat().st_mtime)
    for p in reversed(c):
        try:
            ck = torch.load(p, map_location="cpu", weights_only=False)
            m = ck.get("meta", {})
            if "feat_mean" in m and ("bpe_src" in m or "bpe_file" in m) and m.get("arch", "conformer-ctc") == "conformer-ctc":
                return p  # echter STT-Lauf (nicht z. B. der TTS-Aligner, der ebenfalls feat_mean führt)
        except Exception:  # noqa: BLE001
            continue
    return None


@pytest.mark.skipif(not DEV.exists() or _latest_ckpt() is None, reason="kein echter Zwischen-Checkpoint unter $STIMME_DATA/runs/*/")
def test_real_checkpoint_end_to_end_on_dev():
    ev = pytest.importorskip("stimme.stt.eval")
    ckpt = _latest_ckpt()
    rec = Recognizer.load(ckpt.parent, use_lm=True)
    utts = _dev_utts(20)
    refs, hyps = [], []
    t_audio = t_comp = 0.0
    for w, ref in utts:
        r = rec.transcribe(w, SR)
        refs.append(ref)
        hyps.append(r.text)
        t_audio += r.duration_s
        t_comp += r.compute_s
    wer, cer = ev.wer(refs, hyps), ev.cer(refs, hyps)
    print(f"\n[real ckpt {ckpt}] WER {wer:.3f} CER {cer:.3f} RTF {t_comp / t_audio:.3f} (20 Dev-Äußerungen)")
    assert 0.0 <= cer <= 1.5
    # Streaming == offline auch mit echtem Modell
    w, _ = utts[0]
    s = rec.stream()
    for c in _chunks(w, np.random.default_rng(0)):
        s.feed(c, SR)
    assert s.finalize().text == rec.transcribe(w, SR).text
