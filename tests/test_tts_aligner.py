"""Tests für den TTS-CTC-Aligner (Modell, Viterbi, Dauerableitung, Training, Extraktion) – ohne echte Daten."""
from __future__ import annotations

import itertools
import json
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import pytest
import torch

from stimme.tts import aligner as A
from stimme.tts import extract_durations as X
from stimme.tts import train_aligner as T

torch.set_num_threads(1)

SYN_SYMBOLS = ["<pad>", "<unk>", "<sp>", ",", "a", "aː", "p", "t", "s", "m", "n", "l"]


@pytest.fixture()
def fake_text(monkeypatch):
    """Ersetzt das Text-Frontend durch ein kleines synthetisches Symbolinventar (Unabhängigkeit vom Text-Agenten)."""
    api = SimpleNamespace(SYMBOLS=list(SYN_SYMBOLS), N_SYMBOLS=len(SYN_SYMBOLS), PAD=0, text_to_ids=None, SP_ID=2)
    monkeypatch.setattr(A, "_TEXT_API", api)
    return api


# --------------------------------------------------------------------------------------------------
# Synthetische TTS-Daten mit bekannten Grenzen
# --------------------------------------------------------------------------------------------------
def make_synthetic_dir(path: Path, n_utts: int = 40, seed: int = 0, n_val: int = 4):
    """Schreibt manifest.jsonl, mel.f16, meta.json (+ truth.json mit wahren Dauern) im Format von $STIMME_DATA/tts."""
    rng = np.random.default_rng(seed)
    phones = [4, 5, 6, 7, 8, 9, 10, 11]
    tmpl = {p: rng.normal(-4.0, 1.8, 80) for p in phones}
    tmpl[2] = np.full(80, -10.0)  # <sp>-Stille
    tmpl[3] = np.full(80, -10.0)
    mels, recs, truth = [], [], []
    offset = 0
    for u in range(n_utts):
        n_words = int(rng.integers(2, 5))
        ids, true_dur, frames = [], [], []

        def put(tok, nfr, mean):
            x = mean[None, :] + rng.normal(0, 0.35, (nfr, 80))
            frames.append(x)
            true_dur.append(nfr)

        lead = int(rng.integers(5, 14))
        put(2, lead, tmpl[2])
        for w in range(n_words):
            for _ in range(int(rng.integers(2, 5))):
                p = int(rng.choice(phones))
                ids.append(p)
                put(p, int(rng.integers(4, 13)), tmpl[p])
            if w < n_words - 1:
                ids.append(2)  # Wortgrenze
                if rng.random() < 0.4:
                    put(2, int(rng.integers(8, 20)), tmpl[2])  # echte Pause
                else:
                    true_dur.append(0)  # keine akustische Pause
        # Wrapper <sp> vorn/hinten: Dauern lead / trail (lead schon eingetragen, an den Anfang der true_dur-Liste)
        trail = int(rng.integers(5, 14))
        put(2, trail, tmpl[2])
        # true_dur-Reihenfolge: lead, [phone..., sp-dauer]..., trail -> passt zu wrap_ids(ids)
        mel = np.concatenate(frames, 0).astype(np.float16)
        split = "val" if u < n_val else "train"
        recs.append({"id": f"s{u:04d}", "text": "x", "ids": ids, "split": split, "n_samples": len(mel) * 256,
                     "wav_offset": 0, "n_frames": len(mel), "mel_offset": offset})
        truth.append({"id": recs[-1]["id"], "dur": true_dur})
        offset += len(mel)
        mels.append(mel)
    path.mkdir(parents=True, exist_ok=True)
    allm = np.concatenate(mels, 0)
    allm.tofile(path / "mel.f16")
    with open(path / "manifest.jsonl", "w") as f:
        for r in recs:
            f.write(json.dumps(r) + "\n")
    x = allm.astype(np.float32)
    json.dump({"mel_mean": x.mean(0).tolist(), "mel_std": x.std(0).tolist()}, open(path / "meta.json", "w"))
    json.dump(truth, open(path / "truth.json", "w"))
    return recs, truth


# --------------------------------------------------------------------------------------------------
# wrap_ids / Konvention
# --------------------------------------------------------------------------------------------------
def test_wrap_ids_hangt_sp_an_beiden_enden_an(fake_text):
    assert A.wrap_ids([5, 6, 7]) == [2, 5, 6, 7, 2]
    assert A.wrap_ids([]) == [2, 2]
    assert A.wrap_ids([4], sp=9) == [9, 4, 9]
    assert A.sp_id() == 2


def test_symbol_kinds_betonungszeichen_sind_marker():
    syms = SYN_SYMBOLS + ["ˈ", "ˌ", ".", "ʔ"]
    k = A.symbol_kinds(syms, len(syms))
    assert k[2] == A.KIND_PAUSE and k[3] == A.KIND_PAUSE and k[-2] == A.KIND_PAUSE
    assert k[len(SYN_SYMBOLS)] == A.KIND_MARKER and k[len(SYN_SYMBOLS) + 1] == A.KIND_MARKER
    assert k[-1] == A.KIND_NORMAL and k[0] == A.KIND_NORMAL and k[1] == A.KIND_NORMAL


def test_marker_bekommen_genau_1_frame():
    t_n = 60
    mel = np.full((t_n, 80), -2.0, dtype=np.float32)
    mel[:5] = mel[-5:] = -10.0
    # <sp> ˈ a ˈ b <sp>: Marker haben Spitzen dicht an ihrem Phonem
    first = np.array([2, 12, 14, 30, 32, 56])
    kinds = np.array([A.KIND_PAUSE, A.KIND_MARKER, A.KIND_NORMAL, A.KIND_MARKER, A.KIND_NORMAL, A.KIND_PAUSE])
    d = X.derive_durations(first, first, t_n, kinds, mel, X.DeriveConfig(method="mid"))
    assert d[1] == 1 and d[3] == 1 and d.sum() == t_n and d.min() >= 1
    d2 = X.derive_durations(first, first, t_n, kinds, mel, X.DeriveConfig(method="mid", collapse_markers=False))
    assert d2[1] > 1 and d2[3] > 1
    assert d[2] > d2[2] or d[0] != d2[0]  # freie Frames gingen an die Nachbarn


def test_pause_symbol_mask(fake_text):
    m = A.pause_symbol_mask(SYN_SYMBOLS + [".", "-"], len(SYN_SYMBOLS) + 2)
    assert m[2] and m[3] and m[-1] and m[-2]
    assert not m[0] and not m[1] and not m[4] and not m[5]  # <pad>, <unk>, Phoneme sind keine Pausen


# --------------------------------------------------------------------------------------------------
# CTC-Viterbi gegen Brute-Force
# --------------------------------------------------------------------------------------------------
def _collapse(seq):
    out, prev = [], None
    for s in seq:
        if s != prev and s != 0:
            out.append(s)
        prev = s
    return out


@pytest.mark.parametrize("target", [[1], [1, 2], [2, 2], [1, 2, 1], [3, 3, 1]])
@pytest.mark.parametrize("t_n", [4, 6, 7])
def test_viterbi_entspricht_brute_force(target, t_n):
    rng = np.random.default_rng(len(target) * 10 + t_n)
    v = 4
    lp = np.log(rng.dirichlet(np.ones(v), size=t_n))
    best, best_seq = -np.inf, None
    for seq in itertools.product(range(v), repeat=t_n):
        if _collapse(seq) == target:
            sc = sum(lp[t, s] for t, s in enumerate(seq))
            if sc > best:
                best, best_seq = sc, seq
    need = len(target) + sum(1 for a, b in zip(target[:-1], target[1:]) if a == b)
    path, score = X.ctc_viterbi(lp, target)
    if t_n < need:
        assert best_seq is None and score < -1e29 and (path == -1).all()
        return
    assert score == pytest.approx(best, abs=1e-9)
    # Zustandspfad -> Label-Folge: gerade = Blank, 2i+1 = target[i]
    labels = [0 if s % 2 == 0 else target[(s - 1) // 2] for s in path]
    assert _collapse(labels) == target
    assert sum(lp[t, l] for t, l in enumerate(labels)) == pytest.approx(best, abs=1e-9)
    # Zustände monoton und mit Schrittweite <= 2
    assert (np.diff(path) >= 0).all() and (np.diff(path) <= 2).all()
    first, last = X.token_spans(path, len(target))
    assert (first >= 0).all() and (last >= first).all() and (first[1:] > last[:-1]).all()


@pytest.mark.parametrize("target", [[1], [1, 2], [2, 2, 3], [1, 2, 1, 3]])
@pytest.mark.parametrize("t_n", [4, 7])
def test_seq_viterbi_entspricht_brute_force(target, t_n):
    rng = np.random.default_rng(len(target) + 100 * t_n)
    lp = np.log(rng.dirichlet(np.ones(4), size=t_n))
    best = -np.inf
    # alle monotonen Segmentierungen: Token-Index je Frame, nicht fallend, Schritt <= 1, Start 0, Ende L-1, alle besucht
    for steps in itertools.product([0, 1], repeat=t_n - 1):
        idx = np.concatenate([[0], np.cumsum(steps)])
        if idx[-1] != len(target) - 1:
            continue
        best = max(best, sum(lp[t, target[i]] for t, i in enumerate(idx)))
    path, score = X.seq_viterbi(lp, target)
    if t_n < len(target):
        assert score < -1e29
        return
    assert score == pytest.approx(best, abs=1e-9)
    assert path[0] == 0 and path[-1] == len(target) - 1 and (np.diff(path) >= 0).all() and (np.diff(path) <= 1).all()


def test_viterbi_nicht_ausrichtbar():
    lp = np.log(np.full((2, 3), 1 / 3))
    path, score = X.ctc_viterbi(lp, [1, 1])  # braucht 3 Frames (Blank zwischen gleichen Token)
    assert score < -1e29 and (path == -1).all()


# --------------------------------------------------------------------------------------------------
# Dauerableitung
# --------------------------------------------------------------------------------------------------
def _rand_spans(rng, n, t_n):
    pos = np.sort(rng.choice(np.arange(1, t_n - 1), size=n, replace=False))
    first = pos.copy()
    last = pos + (rng.random(n) < 0.3) * (np.diff(np.append(pos, t_n)) > 2).astype(int)
    return first, last


@pytest.mark.parametrize("method", ["mid", "flux"])
def test_dauern_summe_mindestdauer_monotonie(method):
    rng = np.random.default_rng(3)
    for _ in range(60):
        n = int(rng.integers(1, 30))
        t_n = int(rng.integers(n + 3, 300))
        first, last = _rand_spans(rng, n, t_n)
        mel = rng.normal(-5, 1, (t_n, 80)).astype(np.float32)
        pause = rng.random(n) < 0.3
        cfg = X.DeriveConfig(method=method)
        d = X.derive_durations(first, last, t_n, pause, mel, cfg)
        assert d.sum() == t_n and d.min() >= 1 and len(d) == n
        b = np.concatenate([[0], np.cumsum(d)])
        # jede Spitze liegt im eigenen Token (Monotonie/Treue zum Alignment), außer gestauchten Pausen
        for i in range(n):
            if not pause[i] or i in (0, n - 1):
                assert b[i] <= first[i] and last[i] < b[i + 1], (i, b[i], first[i], last[i], b[i + 1])


def test_flux_findet_spektralen_sprung():
    mel = np.concatenate([np.full((20, 80), -3.0), np.full((20, 80), -8.0)]).astype(np.float32)
    mel += np.random.default_rng(0).normal(0, 0.05, mel.shape).astype(np.float32)
    # zwei Token, Spitzen weit auseinander; wahre Grenze bei 20, Spitzen bei 5 und 33
    d = X.derive_durations(np.array([5, 33]), np.array([5, 33]), 40, None, mel, X.DeriveConfig(method="flux"))
    assert d[0] == 20 and d[1] == 20
    d_mid = X.derive_durations(np.array([5, 33]), np.array([5, 33]), 40, None, mel, X.DeriveConfig(method="mid"))
    assert d_mid[0] == 20  # Lückenmitte (5..33 -> 19/20) – nahe der wahren Grenze, hier zufällig gleich oder +-1
    assert abs(int(d_mid[0]) - 20) <= 1


def test_pause_ohne_stille_wird_auf_1_frame_gestaucht():
    t_n = 60
    mel = np.full((t_n, 80), -2.0, dtype=np.float32)  # durchgehend "Sprache"
    mel[:5] = -10.0
    mel[-5:] = -10.0
    first = np.array([2, 10, 25, 40, 56])  # <sp> a <sp>(Wortgrenze) b <sp>
    d = X.derive_durations(first, first, t_n, np.array([1, 0, 1, 0, 1], dtype=bool), mel, X.DeriveConfig(method="mid"))
    assert d[2] == 1 and d.sum() == t_n and d.min() >= 1
    d2 = X.derive_durations(first, first, t_n, np.array([1, 0, 1, 0, 1], dtype=bool), mel,
                            X.DeriveConfig(method="mid", collapse_pauses=False))
    assert d2[2] > 1


def test_pause_mit_stille_bleibt_erhalten():
    t_n = 80
    mel = np.full((t_n, 80), -2.0, dtype=np.float32)
    mel[30:50] = -10.0  # echte Pause
    mel[:4] = mel[-4:] = -10.0
    first = np.array([2, 20, 40, 65, 77])
    d = X.derive_durations(first, first, t_n, np.array([1, 0, 1, 0, 1], dtype=bool), mel, X.DeriveConfig(method="flux"))
    assert d[2] >= 15  # die 20 stillen Frames bleiben dem Pausen-Token


def test_fallback_durations():
    d = X.fallback_durations(7, 50)
    assert d.sum() == 50 and d.min() >= 7
    d = X.fallback_durations(10, 6)
    assert d.sum() == 6


def test_ableitung_trifft_wahre_dauern_bei_mittigen_spitzen():
    """Synthetische Äußerungen mit bekannten Grenzen; CTC-Spitzen jeweils in der Token-Mitte (+-1 Frame Jitter)."""
    import tempfile

    rng = np.random.default_rng(5)
    with tempfile.TemporaryDirectory() as tmp:
        recs, truth = make_synthetic_dir(Path(tmp), n_utts=25, seed=4, n_val=0)
        mel_all = np.fromfile(Path(tmp) / "mel.f16", dtype=np.float16).reshape(-1, 80)
        kinds_tab = np.zeros(12, dtype=np.int8)
        kinds_tab[2] = A.KIND_PAUSE
        errs = {"mid": [], "flux": []}
        for r, tr in zip(recs, truth):
            mel = mel_all[r["mel_offset"] : r["mel_offset"] + r["n_frames"]].astype(np.float32)
            ids = np.asarray(A.wrap_ids(r["ids"], 2))
            td = np.asarray(tr["dur"])
            b = np.concatenate([[0], np.cumsum(td)])
            keep = td > 0  # Wortgrenz-<sp> ohne Akustik bekommt keine Spitze im Alignment der echten Stille; sie liegt am Rand
            mid = np.where(keep, (b[:-1] + b[1:] - 1) // 2, b[:-1])
            mid = np.maximum.accumulate(mid + rng.integers(-1, 2, len(mid)).clip(-1, 1) * keep)
            mid = np.maximum(mid, np.arange(len(mid)) * 0)  # nicht negativ
            # strikt aufsteigend machen
            for i in range(1, len(mid)):
                mid[i] = max(mid[i], mid[i - 1] + 1)
            if mid[-1] >= r["n_frames"]:
                continue
            for method in ("mid", "flux"):
                d = X.derive_durations(mid, mid, r["n_frames"], kinds_tab[ids], mel, X.DeriveConfig(method=method))
                assert d.sum() == r["n_frames"] and d.min() >= 1
                errs[method].extend(np.abs(np.cumsum(td) - np.cumsum(d))[keep].tolist())
        assert np.mean(errs["flux"]) < 3.0, np.mean(errs["flux"])
        assert np.mean(errs["flux"]) <= np.mean(errs["mid"]) + 0.5


def test_dp_segmentierung_verteilt_spitzen_buendel_und_bleibt_genau():
    """CTC-Spitzenbündel (mehrere Token auf 3 Frames) werden über die Lücke zwischen den Ankern verteilt."""
    t_n = 80
    rng = np.random.default_rng(0)
    mel = np.concatenate([np.full((20, 80), -2.0), np.full((20, 80), -5.0), np.full((20, 80), -3.0), np.full((20, 80), -6.0)])
    mel = (mel + rng.normal(0, 0.05, mel.shape)).astype(np.float32)
    # 6 Phoneme: Anker bei 10 und 70, dazwischen ein Bündel aus 4 Token auf Frames 38..41 (echte Grenzen bei 20/40/60)
    first = np.array([10, 38, 39, 40, 41, 70])
    last = first.copy()
    kinds = np.zeros(6, dtype=np.int8)
    mu = np.full(6, 8 * 1000.0 * 256 / 22050)
    clo = np.zeros(6, dtype=bool)
    d = X.derive_durations(first, last, t_n, kinds, mel, X.DeriveConfig(method="dp"), (mu, clo))
    assert d.sum() == t_n and d.min() >= 2, d  # Mindestdauer 2 Frames statt 1-Frame-Bündel
    d_flux = X.derive_durations(first, last, t_n, kinds, mel, X.DeriveConfig(method="flux"), (mu, clo))
    assert d.min() > d_flux.min()
    # Marker und Pausen im DP: Marker genau 1 Frame, stille Anfangs-/Endstille gehört dem <sp>
    mel2 = np.full((60, 80), -2.0, dtype=np.float32)
    mel2[:10] = mel2[-10:] = -10.0
    first2 = np.array([4, 12, 14, 30, 55])
    kinds2 = np.array([A.KIND_PAUSE, A.KIND_MARKER, A.KIND_NORMAL, A.KIND_NORMAL, A.KIND_PAUSE])
    d2 = X.derive_durations(first2, first2, 60, kinds2, mel2, X.DeriveConfig(method="dp"), (np.full(5, 70.0), np.zeros(5, bool)))
    assert d2[1] == 1 and d2.sum() == 60 and d2[0] >= 8 and d2[-1] >= 8, d2


def test_dp_ableitung_trifft_wahre_dauern():
    import tempfile

    rng = np.random.default_rng(6)
    with tempfile.TemporaryDirectory() as tmp:
        recs, truth = make_synthetic_dir(Path(tmp), n_utts=25, seed=7, n_val=0)
        mel_all = np.fromfile(Path(tmp) / "mel.f16", dtype=np.float16).reshape(-1, 80)
        kinds_tab = np.zeros(12, dtype=np.int8)
        kinds_tab[2] = A.KIND_PAUSE
        mu = np.full(12, 8 * 1000.0 * 256 / 22050)
        clo = np.zeros(12, dtype=bool)
        errs = {"flux": [], "dp": []}
        for r, tr in zip(recs, truth):
            mel = mel_all[r["mel_offset"] : r["mel_offset"] + r["n_frames"]].astype(np.float32)
            ids = np.asarray(A.wrap_ids(r["ids"], 2))
            td = np.asarray(tr["dur"])
            b = np.concatenate([[0], np.cumsum(td)])
            keep = td > 0
            c = np.where(keep, (b[:-1] + b[1:] - 1) // 2, b[:-1]).astype(int)
            c = c + rng.integers(-2, 3, len(c)) * keep  # Spitzen-Jitter +-2 Frames
            for i in range(1, len(c)):
                c[i] = max(c[i], c[i - 1] + 1)
            if c[-1] >= r["n_frames"]:
                continue
            for method in ("flux", "dp"):
                d = X.derive_durations(c, c, r["n_frames"], kinds_tab[ids], mel, X.DeriveConfig(method=method), (mu[ids], clo[ids]))
                assert d.sum() == r["n_frames"] and d.min() >= 1
                errs[method].extend(np.abs(np.cumsum(td) - np.cumsum(d))[keep].tolist())
        assert np.mean(errs["dp"]) < 3.0, np.mean(errs["dp"])


# --------------------------------------------------------------------------------------------------
# Modell
# --------------------------------------------------------------------------------------------------
def test_standardmodell_hat_2_bis_4_mio_parameter():
    m = A.build_aligner(dict(A.DEFAULT_CONFIG, n_symbols=64))
    n = A.count_parameters(m)
    assert 2.0e6 <= n <= 4.5e6, n


@pytest.mark.parametrize("stride", [1, 2])
def test_modellform_und_padding_invarianz(stride):
    cfg = dict(n_symbols=20, d_model=32, n_layers=2, n_heads=2, c_front=16, stride=stride, dropout=0.0, conv_kernel=5)
    m = A.build_aligner(cfg).eval()
    m.set_stats(np.zeros(80), np.ones(80))
    x1 = torch.randn(1, 37, 80)  # ungerade Länge
    x2 = torch.randn(1, 50, 80)
    xb = torch.zeros(2, 50, 80)
    xb[0, :37] = x1[0]
    xb[1] = x2[0]
    with torch.no_grad():
        yb = m(xb, torch.tensor([37, 50]))
        y1 = m(x1, torch.tensor([37]))
    assert yb.shape == (2, 50, 20)
    torch.testing.assert_close(yb[0, :37], y1[0], atol=2e-4, rtol=2e-4)  # Padding ändert gültige Frames nicht


def test_aux_kopf_und_dichte_ziele():
    from stimme.tts.train_aligner import dense_labels

    cfg = dict(n_symbols=12, d_model=32, n_layers=1, n_heads=2, c_front=16, stride=2, dropout=0.0, conv_kernel=5, aux_head=True)
    m = A.build_aligner(cfg).eval()
    x = torch.randn(2, 41, 80)
    lg, ax = m(x, torch.tensor([41, 30]), return_aux=True)
    assert lg.shape == ax.shape == (2, 41, 12)
    assert A.build_aligner({**cfg, "aux_head": False})(x, torch.tensor([41, 30]), return_aux=True)[1] is None
    # peaky Logits: Token 5 bei Frame 3, Token 6 bei Frame 9 (n=12 Frames, Ziel [5, 6])
    logits = torch.full((1, 12, 12), -20.0)
    logits[0, :, 0] = 10.0
    logits[0, 3, 5], logits[0, 3, 0] = 12.0, -20.0
    logits[0, 9, 6], logits[0, 9, 0] = 12.0, -20.0
    kinds = np.zeros(12, dtype=np.int8)
    lab = dense_labels(logits, torch.tensor([12]), [[5, 6]], kinds)
    assert lab.shape == (1, 12) and set(lab[0].tolist()) == {5, 6} and lab[0, 3] == 5 and lab[0, 9] == 6
    assert (lab[0, :6] == 5).all() and (lab[0, 6:] == 6).all() or lab[0, 0] == 5  # Grenze in der Lücke


def test_checkpoint_roundtrip(tmp_path):
    cfg = dict(n_symbols=20, d_model=32, n_layers=1, n_heads=2, c_front=16, stride=2, dropout=0.0, conv_kernel=5)
    m = A.build_aligner(cfg)
    m.set_stats(np.arange(80) * 0.1, np.full(80, 2.0))
    p = tmp_path / "ck.pt"
    torch.save({"config": {"model": cfg, "features": {}}, "state_dict": m.state_dict(), "meta": {"n_symbols": 20}}, p)
    m2, meta = A.load_aligner(p)
    x = torch.randn(1, 30, 80)
    with torch.no_grad():
        torch.testing.assert_close(m.eval()(x, torch.tensor([30])), m2(x, torch.tensor([30])))
    assert meta["n_symbols"] == 20


def test_edit_distance_und_greedy():
    assert A.edit_distance([1, 2, 3], [1, 3]) == 1
    assert A.edit_distance([], [1, 2]) == 2
    assert A.edit_distance([1, 2], [2, 1]) == 2
    assert A.greedy_collapse(np.array([0, 1, 1, 0, 1, 2, 2, 0])) == [1, 1, 2]


def test_mel_stats_suche():
    meta = {"mel": {"mean": [0.0] * 80, "std": [1.0] * 80}, "x": 1}
    mean, std = A.load_mel_stats(meta)
    assert mean.shape == (80,) and std.shape == (80,)
    assert A.load_mel_stats({"a": 1}) is None


# --------------------------------------------------------------------------------------------------
# Training + Extraktion auf synthetischen Daten (Overfit/Ende-zu-Ende)
# --------------------------------------------------------------------------------------------------
def test_ende_zu_ende_training_extraktion(tmp_path, fake_text):
    data = tmp_path / "tts"
    recs, truth = make_synthetic_dir(data, n_utts=10, seed=1, n_val=0)
    runs = tmp_path / "runs"
    rc = T.main(["--run", "t", "--threads", "1", "--data-dir", str(data), "--runs-dir", str(runs),
                 "--max-hours", "1.0", "--max-steps", "260", "--batch-frames", "6000", "--lr", "4e-3",
                 "--warmup-steps", "20", "--n-symbols", str(len(SYN_SYMBOLS)), "--d-model", "64", "--layers", "2",
                 "--c-front", "48", "--heads", "2", "--eval-every-s", "9999", "--log-every-s", "9999"])
    assert rc == 0
    ck = runs / "t" / "ckpt_best.pt"
    assert ck.exists() and (runs / "t" / "ckpt_last.pt").exists() and (runs / "t" / "metrics.jsonl").exists()
    last = [json.loads(l) for l in open(runs / "t" / "metrics.jsonl")][-1]
    assert last["val_per"] < 0.30, last  # Overfit/Lernen auf einfachen synthetischen Daten

    out = tmp_path / "out"
    opts = X.ExtractOpts(derive=X.DeriveConfig(method="flux"))
    summ = X.extract_all(ck, data, out, opts, log=lambda *_: None)
    assert summ["n_utts"] == len(recs)
    idx, dur = X.load_durations(out)
    for r, e in zip(recs, idx):
        ids = A.wrap_ids(r["ids"], 2)
        assert e["n"] == len(ids)
        d = np.asarray(dur[e["offset"] : e["offset"] + e["n"]], dtype=np.int64)
        assert d.sum() == r["n_frames"] and d.min() >= 1
    # Validierung läuft und liefert Konsistenz ohne Fehler
    rep = X.validate(data, out, ck, log=lambda *_: None)
    k = rep["konsistenz"]
    assert k["summe_ungleich_n_frames"] == 0 and k["dauer_<1"] == 0 and k["n_ungleich_len_wrap_ids"] == 0
    e = rep["energie"]
    assert e["sprach_token_mean"] > e["pause_anfang_ende_mean"] + 1.0  # Anfangs-/Endstille deutlich leiser
    paths = X.make_plots(ck, data, out, n_plots=2)
    assert all(p.exists() and p.stat().st_size > 1000 for p in paths)


def test_resume_setzt_fort(tmp_path, fake_text):
    data = tmp_path / "tts"
    make_synthetic_dir(data, n_utts=16, seed=2, n_val=2)
    runs = tmp_path / "runs"
    common = ["--run", "r", "--threads", "1", "--data-dir", str(data), "--runs-dir", str(runs), "--batch-frames", "1500",
              "--n-symbols", str(len(SYN_SYMBOLS)), "--d-model", "32", "--layers", "1", "--c-front", "16", "--heads", "2",
              "--eval-every-s", "9999", "--log-every-s", "9999"]
    T.main(common + ["--max-steps", "5", "--max-hours", "0.05"])
    s1 = torch.load(runs / "r" / "ckpt_last.pt", weights_only=False)["train_state"]["step"]
    T.main(common + ["--max-steps", "9", "--max-hours", "0.05", "--resume"])
    s2 = torch.load(runs / "r" / "ckpt_last.pt", weights_only=False)["train_state"]["step"]
    assert s1 == 5 and s2 == 9


# --------------------------------------------------------------------------------------------------
# Echte Daten (nur falls vorhanden)
# --------------------------------------------------------------------------------------------------
REAL = Path("/home/user/stimme-data/tts")


@pytest.mark.skipif(not (REAL / "dur.u16").exists(), reason="echte Dauerdateien fehlen")
def test_echte_dauern_konsistent():
    from stimme import config as C

    recs = [json.loads(l) for l in open(C.TTS_DATA / "manifest.jsonl")]
    idx, dur = X.load_durations(C.TTS_DATA)
    assert len(idx) == len(recs)
    for r, e in list(zip(recs, idx))[::50]:
        d = np.asarray(dur[e["offset"] : e["offset"] + e["n"]], dtype=np.int64)
        assert d.sum() == r["n_frames"] and d.min() >= 1
