"""Tests für Conformer-CTC-Modell, WER/CER und Greedy-Dekodierung."""
from __future__ import annotations

import random

import pytest
import torch

from stimme.stt.eval import cer, edit_distance, greedy_ids, wer
from stimme.stt.model import FastDropout, build_model, count_params, ctc_loss_sum

torch.set_num_threads(1)

SMALL = dict(d_model=48, n_layers=4, n_heads=2, conv_kernel=7, vocab_size=40, dropout=0.0)


def _batch(B=3, T=240, seed=0):
    g = torch.Generator().manual_seed(seed)
    x = torch.randn(B, T, 80, generator=g)
    x_len = torch.tensor([T, T - 61, T - 133][:B])
    return x, x_len


@pytest.mark.parametrize("strides", [[2, 2, 2], [2, 3], [2, 2], [2, 2, 3]])
def test_shapes_and_lengths(strides):
    m = build_model({**SMALL, "strides": strides}).eval()
    sub = 1
    for s in strides:
        sub *= s
    assert m.subsampling == sub and m.vocab_size == 40
    x, x_len = _batch()
    logits, out_len = m(x, x_len)
    T = x.shape[1]
    for s in strides:
        T = (T - 1) // s + 1
    assert logits.shape == (3, T, 40)
    assert out_len.max().item() == T
    # out_len ~ ceil(L / sub): Frontend-Formel stufenweise
    for L, o in zip(x_len.tolist(), out_len.tolist()):
        e = L
        for s in strides:
            e = (e - 1) // s + 1
        assert o == e and abs(o - L / sub) < 1.0 + len(strides)


@pytest.mark.parametrize("conv_norm", ["layer", "batch", "none"])
@pytest.mark.parametrize("pos", ["rope", "none"])
def test_padding_invariance(conv_norm, pos):
    """Gleiche Äußerung allein vs. gepaddet im Batch -> gleiche Ausgabe (fp32)."""
    torch.manual_seed(0)
    m = build_model({**SMALL, "conv_norm": conv_norm, "pos": pos, "inter_ctc_layer": 2}).eval()
    if conv_norm == "batch":  # nicht-triviale Laufstatistik
        for mod in m.modules():
            if hasattr(mod, "running_var"):
                mod.running_mean.normal_(0, 0.3)
                mod.running_var.uniform_(0.5, 2.0)
    x, x_len = _batch()
    with torch.no_grad():
        full, ol, aux = m(x, x_len, return_aux=True)
        for i in range(3):
            L = int(x_len[i])
            one, oli, aux1 = m(x[i:i + 1, :L], x_len[i:i + 1], return_aux=True)
            n = int(oli)
            assert n == int(ol[i])
            assert (one[0, :n] - full[i, :n]).abs().max() < 1e-4
            assert (aux1["inter_logits"][0, :n] - aux["inter_logits"][i, :n]).abs().max() < 1e-4
    # Padding-Inhalt darf keinen Einfluss haben: Müll statt Nullen im Padding
    x2 = x.clone()
    for i in range(3):
        x2[i, int(x_len[i]):] = 100.0 * torch.randn(x.shape[1] - int(x_len[i]), 80)
    with torch.no_grad():
        full2, _ = m(x2, x_len)
    for i in range(3):
        n = int(ol[i])
        assert (full2[i, :n] - full[i, :n]).abs().max() < 1e-4


def test_padding_invariance_bf16_loose():
    torch.manual_seed(0)
    m = build_model(SMALL).eval()
    x, x_len = _batch()
    with torch.no_grad(), torch.autocast("cpu", dtype=torch.bfloat16):
        full, ol = m(x, x_len)
        one, oli = m(x[2:3, : int(x_len[2])], x_len[2:3])
    n = int(oli)
    assert torch.isfinite(full).all()
    assert (one[0, :n].float() - full[2, :n].float()).abs().max() < 0.25


def test_batchnorm_stats_ignore_padding():
    from stimme.stt.model import MaskedBatchNorm1d

    bn = MaskedBatchNorm1d(4)
    x = torch.randn(2, 4, 10)
    mask = torch.ones(2, 1, 10)
    mask[1, :, 6:] = 0
    y1 = bn(x, mask)
    x2 = x.clone()
    x2[1, :, 6:] = 1e3
    bn2 = MaskedBatchNorm1d(4)
    y2 = bn2(x2, mask)
    assert torch.allclose(bn.running_mean, bn2.running_mean, atol=1e-5)
    assert torch.allclose(y1[0], y2[0], atol=1e-4)


def test_inter_ctc_and_feedback_and_layerdrop():
    cfg = {**SMALL, "inter_ctc_layer": 2, "inter_ctc_feedback": True, "stochastic_depth": 0.5}
    m = build_model(cfg).train()
    x, x_len = _batch()
    logits, ol, aux = m(x, x_len, return_aux=True)
    assert aux["inter_logits"].shape == logits.shape
    y = torch.randint(1, 40, (3 * 6,))
    loss = ctc_loss_sum(logits, ol, y, torch.full((3,), 6)) + ctc_loss_sum(aux["inter_logits"], ol, y, torch.full((3,), 6))
    loss.backward()
    assert torch.isfinite(loss)
    assert all(p.grad is not None for n_, p in m.named_parameters() if n_.startswith(("head", "inter_head", "frontend.convs.0")))


def test_bf16_forward_backward_finite():
    m = build_model(SMALL).train()
    x, x_len = _batch()
    with torch.autocast("cpu", dtype=torch.bfloat16):
        logits, ol = m(x, x_len)
    loss = ctc_loss_sum(logits, ol, torch.randint(1, 40, (18,)), torch.full((3,), 6))
    loss.backward()
    assert torch.isfinite(loss) and all(torch.isfinite(p.grad).all() for p in m.parameters() if p.grad is not None)


def test_build_model_accepts_full_config_and_param_count():
    a = build_model({"model": SMALL})
    b = build_model(SMALL)
    assert count_params(a) == count_params(b) > 10_000


def test_fast_dropout_statistics():
    d = FastDropout(0.2).train()
    x = torch.ones(200, 500)
    y = d(x)
    frac = (y == 0).float().mean().item()
    assert abs(frac - 0.2) < 0.02
    assert abs(y.mean().item() - 1.0) < 0.03
    assert torch.equal(d.eval()(x), x)


# ---- WER / CER ------------------------------------------------------------------------------
def _dp(a, b):
    prev = list(range(len(b) + 1))
    for i in range(1, len(a) + 1):
        cur = [i] + [0] * len(b)
        for j in range(1, len(b) + 1):
            cur[j] = min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] != b[j - 1]))
        prev = cur
    return prev[-1]


def test_edit_distance_matches_dp():
    rnd = random.Random(0)
    for _ in range(300):
        a = "".join(rnd.choice("abc ") for _ in range(rnd.randint(0, 40)))
        b = "".join(rnd.choice("abc ") for _ in range(rnd.randint(0, 40)))
        assert edit_distance(a, b) == _dp(a, b)
    big_a, big_b = "ab" * 200, "ba" * 190
    assert edit_distance(big_a, big_b) == _dp(big_a, big_b)  # > 64 Zeichen (Mehrwort-Bitvektor)


def test_wer_cer_values():
    assert wer(["a b c d"], ["a b c d"]) == 0.0
    assert wer(["a b c d"], ["a x c"]) == pytest.approx(2 / 4)       # 1 Substitution + 1 Löschung
    assert wer(["a b", "c d e"], ["a b", "c d"]) == pytest.approx(1 / 5)  # Korpus-Rate
    assert wer(["hallo welt"], [""]) == 1.0
    assert cer(["haus"], ["hans"]) == pytest.approx(1 / 4)
    assert cer(["abc", "de"], ["abd", "de"]) == pytest.approx(1 / 5)
    assert wer([""], [""]) == 0.0
    assert wer([""], ["x"]) == float("inf")
    assert edit_distance(["a", "b"], ["b", "a"]) == 2  # Token-Listen


def test_greedy_ids_collapse():
    V = 5
    path = [1, 1, 0, 1, 2, 2, 0, 0, 3]
    logits = torch.full((1, len(path) + 3, V), -5.0)
    for t, k in enumerate(path):
        logits[0, t, k] = 5.0
    logits[0, len(path):, 4] = 5.0  # Padding-Bereich darf nicht zählen
    assert greedy_ids(logits, torch.tensor([len(path)])) == [[1, 1, 2, 3]]
