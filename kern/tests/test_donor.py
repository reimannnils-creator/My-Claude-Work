"""Tests für kern/donor.py: Spender-Gewichte (Qwen3) übernehmen.

Ausführen:  python3 tests/test_donor.py   (oder mit pytest)

Schnelle Tests (ohne Netz): Namensabbildung und Transponieren mit Zufallstensoren
(bf16/f16/f32-Shards), Gleichheit mit einem winzigen transformers-Qwen3, Block
Influence, Schichtauswahl, Kalibrier-Stücke, Spender-Tokenizer (Sondertoken-Text),
Erkennung untrainierter Zeilen, Transplantation (Mittelwert und OMP gegen eine
Referenz-Implementierung und in einer "linearen Welt", in der OMP exakt sein muss),
Hilfsmodell laden, Download und Lizenz-API mit lokalem Testserver (429/503,
Abbruch + Fortsetzen), Kommandozeile.

Teure Tests (laden Qwen/Qwen3-0.6B-Base, ~1,2 GB, und einen englischen Text von
huggingface.co):
1) Logits unseres torch-Modells gegen transformers (float32) auf DE/EN/Code.
2) Bits pro Byte (DE/EN/Code, je 4-kB-Stück mit <|endoftext|> davor): (a) Original,
   (b) Mittelwert-Transplantation, (b-omp) OMP-Transplantation mit Hilfsmodell,
   (d) OMP + 4 Schichten (zusammenhängender Block) entfernt, (d-mean) dasselbe mit
   Mittelwert, (e) OMP + 2 Schichten entfernt; Greedy-Fortsetzungen. Dazu die Prüfung,
   dass die untrainierten Sondertoken des Base-Modells erkannt und ersetzt werden.
3) Kompletter Kommandozeilen-Lauf (--method omp --select block --keep 24); das
   Ergebnis wird mit kern.model_torch.load_model geladen und erzeugt Text.

Umgebungsvariablen: KERN_DONOR_DIR (Ordner für Downloads und Ergebnisse, Standard:
<tempfile.gettempdir()>/kern_donor), KERN_DONOR_TEST_REPO (Standard Qwen/Qwen3-0.6B-Base),
KERN_DONOR_HELPER (Hilfsmodell für OMP: eigenes Modell mit unserem Tokenizer, Ordner mit
config.json/params.npz/tokenizer.json; Standard <KERN_DONOR_DIR>/helper, fehlt es, werden
die OMP-Zeilen übersprungen), KERN_DONOR_SKIP_NET=1 (teure Tests überspringen),
KERN_DONOR_EVAL_CHARS (Zeichen je Auswertungstext, Standard 20000), KERN_DONOR_OMP_GRAM_GB
(Speicher für die OMP-Gram-Matrix, Standard 3 -> float16; 8 -> float32 wie auf Kaggle),
KERN_TEST_TMP (Basis für temporäre Dateien), KERN_TEST_KEEP=1 (Dateien behalten).
Ergebnisse landen in <KERN_DONOR_DIR>/ergebnisse_test_donor.json (zusammengeführt mit
früheren Läufen).
"""
import atexit
import dataclasses
import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

import numpy as np  # noqa: E402
import torch  # noqa: E402

from kern import donor as dn  # noqa: E402
from kern.config import ModelConfig, save_json  # noqa: E402
from kern.export import hf_tokenizer_json  # noqa: E402
from kern.generate import generate  # noqa: E402
from kern.model_torch import KernModel, load_model, torch_to_jax_params  # noqa: E402
from kern.safetensors_io import save_safetensors  # noqa: E402
from kern.tokenizer import Tokenizer, train_tokenizer  # noqa: E402

DONOR_BASE = os.environ.get("KERN_DONOR_DIR") or os.path.join(tempfile.gettempdir(), "kern_donor")
DONOR_REPO = os.environ.get("KERN_DONOR_TEST_REPO", "Qwen/Qwen3-0.6B-Base")
HELPER_DIR = os.environ.get("KERN_DONOR_HELPER") or os.path.join(DONOR_BASE, "helper")
EVAL_CHARS = int(os.environ.get("KERN_DONOR_EVAL_CHARS", "20000"))
OMP_GRAM_GB = os.environ.get("KERN_DONOR_OMP_GRAM_GB", "3")  # 3 GB: Gram-Matrix (33k²) in float16
OUR_TOKENIZER = os.path.join(ROOT, "kern", "assets", "tokenizer.json")
EN_URL = "https://huggingface.co/datasets/karpathy/fineweb-edu-100b-shuffle/resolve/main/shard_00001.parquet"

_STATE = {}
_TMP = []


def _skip(msg):
    """Überspringt einen Test (mit pytest als Skip, sonst als Hinweis)."""
    if "pytest" in sys.modules:
        import pytest
        pytest.skip(msg)
    print(f"  übersprungen: {msg}")


def _tmpdir(name):
    d = tempfile.mkdtemp(prefix=f"donor_{name}_", dir=os.environ.get("KERN_TEST_TMP") or None)
    _TMP.append(d)
    return d


def _cleanup():
    if os.environ.get("KERN_TEST_KEEP") == "1":
        return
    while _TMP:
        shutil.rmtree(_TMP.pop(), ignore_errors=True)


atexit.register(_cleanup)


def _bf16(a):
    """Rundet float32 wie save_safetensors(bf16=True) und liest zurück."""
    u = a.astype(np.float32).view(np.uint32)
    r = ((u + (((u >> 16) & 1) + 0x7FFF)) >> 16).astype(np.uint32) << 16
    return r.view(np.float32)


# ============================================================================ Synthetische Daten
TINY_HF = {"model_type": "qwen3", "architectures": ["Qwen3ForCausalLM"], "vocab_size": 50, "hidden_size": 16,
           "intermediate_size": 24, "num_hidden_layers": 3, "num_attention_heads": 4, "num_key_value_heads": 2,
           "head_dim": 8, "max_position_embeddings": 64, "rope_theta": 1e6, "rms_norm_eps": 1e-6,
           "tie_word_embeddings": True, "hidden_act": "silu", "attention_bias": False}


def _random_hf_tensors(hc, seed=0, with_lm_head=False):
    rng = np.random.default_rng(seed)
    D, F, hd = hc["hidden_size"], hc["intermediate_size"], hc["head_dim"]
    Q, KV, V = hc["num_attention_heads"] * hd, hc["num_key_value_heads"] * hd, hc["vocab_size"]
    r = lambda *s: rng.standard_normal(s).astype(np.float32)
    t = {"model.embed_tokens.weight": r(V, D), "model.norm.weight": 1 + 0.1 * r(D)}
    if with_lm_head:
        t["lm_head.weight"] = r(V, D)
    for i in range(hc["num_hidden_layers"]):
        p = f"model.layers.{i}."
        t[p + "input_layernorm.weight"] = 1 + 0.1 * r(D)
        t[p + "post_attention_layernorm.weight"] = 1 + 0.1 * r(D)
        t[p + "self_attn.q_norm.weight"] = 1 + 0.1 * r(hd)
        t[p + "self_attn.k_norm.weight"] = 1 + 0.1 * r(hd)
        t[p + "self_attn.q_proj.weight"] = r(Q, D)
        t[p + "self_attn.k_proj.weight"] = r(KV, D)
        t[p + "self_attn.v_proj.weight"] = r(KV, D)
        t[p + "self_attn.o_proj.weight"] = r(D, Q)
        t[p + "mlp.gate_proj.weight"] = r(F, D)
        t[p + "mlp.up_proj.weight"] = r(F, D)
        t[p + "mlp.down_proj.weight"] = r(D, F)
        t[p + "self_attn.rotary_emb.inv_freq"] = r(hd // 2)  # Puffer, wird ignoriert
    return t


def _write_sharded(d, hc, tensors, dtype="bf16"):
    """Schreibt tensors als zwei Shards (+ Index) im gewünschten Datentyp."""
    os.makedirs(d, exist_ok=True)
    with open(os.path.join(d, "config.json"), "w") as f:
        json.dump(hc, f)
    names = sorted(tensors)
    half = len(names) // 2
    wm = {}
    for k, part in enumerate((names[:half], names[half:])):
        fn = f"model-0000{k + 1}-of-00002.safetensors"
        sub = {n: (tensors[n].astype(np.float16) if dtype == "f16" else tensors[n]) for n in part}
        save_safetensors(sub, os.path.join(d, fn), bf16=(dtype == "bf16"))
        wm.update({n: fn for n in part})
    with open(os.path.join(d, "model.safetensors.index.json"), "w") as f:
        json.dump({"metadata": {}, "weight_map": wm}, f)


def _small_tokenizers():
    """Zwei verschiedene kleine Kern-Tokenizer: Spender (Englisch-lastig) und unserer (Deutsch-lastig)."""
    if "toks" in _STATE:
        return _STATE["toks"]
    en = ["the quick brown fox jumps over the lazy dog. " * 3, "def main():\n    return the_value + 1\n",
          "Hello world, this is a tokenizer test with some English words and numbers 12345.",
          "Wissenschaft and science are words; möglich is German."] * 20
    de = ["Die Wissenschaft ist möglich, sagt der Fuchs über den faulen Hund. " * 2,
          "Grüße aus Köln! Die Straße ist schön und die Bäckerei hat Brötchen.",
          "def haupt():\n    return der_wert + 1\n", "Hallo Welt, das ist ein Test mit Zahlen 12345."] * 20
    donor = train_tokenizer(en, 420, verbose=False)
    ours = train_tokenizer(de, 400, verbose=False)
    _STATE["toks"] = (donor, ours)
    return donor, ours


def _write_donor_tokenizer(tok, path):
    with open(path, "w", encoding="utf-8") as f:
        json.dump(hf_tokenizer_json(tok), f, ensure_ascii=False)


# ============================================================================ 3) Synthetische Tests
def test_decode_dtypes():
    a = np.random.default_rng(1).standard_normal((3, 5)).astype(np.float32)
    raw16 = a.astype(np.float16).view(np.uint8).reshape(-1)
    assert np.array_equal(dn._decode(raw16, "F16", (3, 5)), a.astype(np.float16).astype(np.float32))
    raw32 = a.view(np.uint8).reshape(-1)
    out = dn._decode(raw32, "F32", (3, 5))
    assert np.array_equal(out, a) and out.dtype == np.float32 and not np.shares_memory(out, a)
    bits = ((a.view(np.uint32) + 0x8000) >> 16).astype(np.uint16)  # beliebige bf16-Bits
    got = dn._decode(bits.view(np.uint8).reshape(-1), "BF16", (3, 5))
    assert np.array_equal(got.view(np.uint32), bits.astype(np.uint32) << 16)
    try:
        dn._decode(raw32, "I32", (3, 5))
        raise AssertionError("I32 hätte abgelehnt werden müssen")
    except TypeError:
        pass


def test_name_mapping_random_tensors():
    """Namensabbildung und Transponieren mit Zufallstensoren, geshardet in bf16/f16/f32."""
    for dtype in ("bf16", "f16", "f32"):
        for tied in (True, False):
            hc = dict(TINY_HF, tie_word_embeddings=tied)
            hf = _random_hf_tensors(hc, seed=3, with_lm_head=not tied)
            d = _tmpdir(f"map_{dtype}")
            _write_sharded(d, hc, hf, dtype)
            hc2, ts = dn.read_hf_checkpoint(d)
            assert isinstance(ts, dn.LazyTensors) and len(ts) == len(hf)
            conv = {"bf16": _bf16, "f16": lambda x: x.astype(np.float16).astype(np.float32), "f32": lambda x: x}[dtype]
            ref = {k: conv(v) for k, v in hf.items()}
            for k in list(hf)[:5]:
                assert np.array_equal(ts[k], ref[k]), k
            ts.close()  # Abbildungen freigeben; späterer Zugriff liest neu
            assert np.array_equal(ts[k], ref[k]) and ts.shape(k) == ref[k].shape
            keep = [2, 0]  # Reihenfolge muss erhalten bleiben
            cfg, p = dn.hf_qwen3_to_params(hc2, ts, layers=keep)
            assert cfg.n_layers == 2 and cfg.vocab_size == 50 and cfg.d_model == 16 and cfg.head_dim == 8
            assert cfg.n_heads == 4 and cfg.n_kv_heads == 2 and cfg.ffn_dim == 24 and not cfg.tie_embeddings
            assert cfg.rope_theta == 1e6 and cfg.norm_eps == 1e-6
            assert p["embed"].dtype == np.float32 and p["embed"].shape == (50, 16)
            assert np.array_equal(p["embed"], ref["model.embed_tokens.weight"])
            assert p["lm_head"].shape == (16, 50)
            if tied:
                assert np.array_equal(p["lm_head"], p["embed"].T) and not np.shares_memory(p["lm_head"], p["embed"])
            else:
                assert np.array_equal(p["lm_head"], ref["lm_head.weight"].T)
            assert np.array_equal(p["final_norm"], ref["model.norm.weight"])
            for j, i in enumerate(keep):
                pre = f"model.layers.{i}."
                assert np.array_equal(p["layers/attn_norm"][j], ref[pre + "input_layernorm.weight"])
                assert np.array_equal(p["layers/mlp_norm"][j], ref[pre + "post_attention_layernorm.weight"])
                assert np.array_equal(p["layers/q_norm"][j], ref[pre + "self_attn.q_norm.weight"])
                assert np.array_equal(p["layers/k_norm"][j], ref[pre + "self_attn.k_norm.weight"])
                for ours, theirs in (("wq", "self_attn.q_proj"), ("wk", "self_attn.k_proj"),
                                     ("wv", "self_attn.v_proj"), ("wo", "self_attn.o_proj"),
                                     ("w_gate", "mlp.gate_proj"), ("w_up", "mlp.up_proj"),
                                     ("w_down", "mlp.down_proj")):
                    assert np.array_equal(p[f"layers/{ours}"][j], ref[pre + theirs + ".weight"].T), (ours, i)
            assert p["layers/wq"].shape == (2, 16, 32) and p["layers/wk"].shape == (2, 16, 16)
            assert p["layers/wo"].shape == (2, 32, 16) and p["layers/w_down"].shape == (2, 24, 16)
            # Umkehrung ergibt wieder die HF-Tensoren der behaltenen Schichten
            back = dn.params_to_hf_tensors(cfg, p)
            assert np.array_equal(back["model.layers.0.self_attn.q_proj.weight"],
                                  ref["model.layers.2.self_attn.q_proj.weight"])
    # nicht-lazy liefert ein dict; Fehlerfälle
    hc2, ts = dn.read_hf_checkpoint(d, lazy=False)
    assert isinstance(ts, dict)
    for bad in ([], [0, 0], [3], [-1]):
        try:
            dn.hf_qwen3_to_params(hc2, ts, layers=bad)
            raise AssertionError(f"Auswahl {bad} hätte abgelehnt werden müssen")
        except ValueError:
            pass
    for key, val in (("model_type", "llama"), ("attention_bias", True), ("rope_scaling", {"rope_type": "yarn"}),
                     ("hidden_act", "gelu")):
        try:
            dn.hf_qwen3_config(dict(hc2, **{key: val}))
            raise AssertionError(f"{key}={val} hätte abgelehnt werden müssen")
        except ValueError:
            pass
    bad_ts = dict(ts)
    bad_ts["model.layers.0.self_attn.q_proj.bias"] = np.zeros(32, np.float32)
    try:
        dn.hf_qwen3_to_params(hc2, bad_ts)
        raise AssertionError("Biases hätten abgelehnt werden müssen")
    except ValueError:
        pass
    # ungebunden, aber ohne lm_head.weight -> Fehler (statt still embed.T zu nehmen)
    hc_u = dict(TINY_HF, tie_word_embeddings=False)
    no_head = _random_hf_tensors(hc_u, seed=4, with_lm_head=False)
    try:
        dn.hf_qwen3_to_params(hc_u, no_head)
        raise AssertionError("ungebunden ohne lm_head hätte abgelehnt werden müssen")
    except ValueError as e:
        assert "lm_head" in str(e), e
    # Eingaben in float16 (dict statt LazyTensors): alles kommt als float32 heraus
    half = {k: v.astype(np.float16) for k, v in _random_hf_tensors(hc_u, seed=5, with_lm_head=True).items()}
    cfg_h, p_h = dn.hf_qwen3_to_params(hc_u, half)
    assert all(v.dtype == np.float32 for v in p_h.values()), {k: v.dtype for k, v in p_h.items()}
    assert np.array_equal(p_h["lm_head"], half["lm_head.weight"].astype(np.float32).T)
    hc_t = dict(TINY_HF, tie_word_embeddings=True)
    cfg_t, p_t = dn.hf_qwen3_to_params(hc_t, half)  # gebunden: lm_head = embed.T (eigene Kopie, float32)
    assert p_t["lm_head"].dtype == np.float32 and np.array_equal(p_t["lm_head"], p_t["embed"].T)


def _tiny_hf_model(tied, seed=0, vocab=97, n_layers=3):
    from transformers import Qwen3Config, Qwen3ForCausalLM
    hc = Qwen3Config(vocab_size=vocab, hidden_size=32, intermediate_size=48, num_hidden_layers=n_layers,
                     num_attention_heads=4, num_key_value_heads=2, head_dim=8, max_position_embeddings=128,
                     rope_theta=5e5, rms_norm_eps=1e-6, tie_word_embeddings=tied)
    torch.manual_seed(seed)
    m = Qwen3ForCausalLM(hc).eval()
    with torch.no_grad():
        for n, p in m.named_parameters():
            if n.endswith("norm.weight"):
                p.copy_(1 + 0.3 * torch.randn_like(p))  # Normgewichte != 1, sonst fällt Vertauschen nicht auf
            else:
                p.normal_(0, 0.15)
    return m


def test_tiny_transformers_logits():
    """Winziger transformers-Qwen3 (Zufallsgewichte) == unser torch-Modell, auch mit Schichtauswahl."""
    try:
        import transformers  # noqa: F401
    except ImportError:
        return _skip("transformers fehlt")
    for tied in (True, False):
        m = _tiny_hf_model(tied)
        d = _tmpdir("tiny_hf")
        m.save_pretrained(d)
        hc, ts = dn.read_hf_checkpoint(d)
        x = torch.randint(0, 97, (2, 40), generator=torch.Generator().manual_seed(1))
        with torch.no_grad():
            ref = m(x, use_cache=False).logits
            cfg, p = dn.hf_qwen3_to_params(hc, ts)
            ours = dn.to_torch_model(cfg, p)(x)[0]
            err = (ours - ref).abs().max().item()
            assert err < 1e-4 * max(1.0, ref.abs().max().item()), (tied, err)
            # Teilmodell: Schicht 1 entfernt
            cfg2, p2 = dn.hf_qwen3_to_params(hc, ts, layers=[0, 2])
            m.model.layers = torch.nn.ModuleList([m.model.layers[0], m.model.layers[2]])
            m.config.num_hidden_layers = 2
            m.config.layer_types = m.config.layer_types[:2]
            ref2 = m(x, use_cache=False).logits
            ours2 = dn.to_torch_model(cfg2, p2)(x)[0]
            err2 = (ours2 - ref2).abs().max().item()
            assert err2 < 1e-4 * max(1.0, ref2.abs().max().item()), (tied, err2)
        print(f"  gebunden={tied}: max. Abweichung {err:.2e} (alle Schichten), {err2:.2e} (Schichten 0,2)")


def test_choose_layers():
    bi = [0.5, 0.01, 0.3, 0.02, 0.2, 0.9]
    assert dn.choose_layers(bi, 4) == [0, 2, 4, 5]
    assert dn.choose_layers(bi, 6) == list(range(6)) and dn.choose_layers(bi, 10) == list(range(6))
    assert dn.choose_layers([0.0, 0.5, 0.6, 0.0], 2) == [0, 3]  # erste/letzte auch bei kleinster BI
    assert dn.choose_layers([0.0, 0.5, 0.6, 0.0], 3) == [0, 2, 3]
    rng = np.random.default_rng(0)
    for _ in range(50):
        L = int(rng.integers(3, 40))
        b = rng.random(L).tolist()
        n = int(rng.integers(2, L + 1))
        k = dn.choose_layers(b, n)
        assert len(k) == n and k == sorted(set(k)) and k[0] == 0 and k[-1] == L - 1
        dropped = [i for i in range(L) if i not in k]
        if dropped and n > 2:
            assert max(b[i] for i in dropped) <= min(b[i] for i in k[1:-1])
    try:
        dn.choose_layers(bi, 1)
        raise AssertionError("n_keep=1 hätte abgelehnt werden müssen")
    except ValueError:
        pass
    assert dn.parse_keep("auto", 36) == 27 and dn.parse_keep("auto", 28) == 21
    assert dn.parse_keep("0.75", 28) == 21 and dn.parse_keep("0,5", 10) == 5 and dn.parse_keep("20", 28) == 20
    assert dn.parse_keep("99", 28) == 28 and dn.parse_keep(1, 28) == 2


def _tiny_cfg():
    return ModelConfig(vocab_size=64, d_model=32, n_layers=4, n_heads=4, n_kv_heads=2, head_dim=8, ffn_dim=48,
                       max_seq_len=64, rope_theta=1e4)


def test_block_influence_synthetic():
    cfg = _tiny_cfg()
    torch.manual_seed(0)
    m = KernModel(cfg)
    m.init_weights(3)
    with torch.no_grad():
        for n, p in m.named_parameters():
            if "norm" in n:
                p.copy_(1 + 0.2 * torch.randn_like(p))
            elif n.endswith("wo.weight") or n.endswith("w_down.weight"):
                p.normal_(0, 0.3)
    params = torch_to_jax_params(m.state_dict(), cfg)
    batches = [np.random.default_rng(1).integers(0, 64, (2, 24)), np.random.default_rng(2).integers(0, 64, 17)]
    bi = dn.block_influence(cfg, params, batches)
    assert len(bi) == cfg.n_layers and all(0.0 <= b <= 2.0 for b in bi), bi
    # Referenz: Residualstrom mit dem ganzen Modell Schicht für Schicht
    from kern.model_torch import rope_cos_sin
    sims = [[] for _ in range(cfg.n_layers)]
    with torch.no_grad():
        for b in batches:
            t = torch.from_numpy(np.asarray(b).reshape(-1, np.asarray(b).shape[-1])).long()
            x = m.embed(t)
            cos, sin = rope_cos_sin(t.shape[1], cfg.head_dim, cfg.rope_theta, 0, "cpu")
            for i, layer in enumerate(m.layers):
                y, _ = layer(x, cos, sin)
                xn, yn = x.numpy().reshape(-1, cfg.d_model), y.numpy().reshape(-1, cfg.d_model)
                sims[i] += list((xn * yn).sum(-1) / np.linalg.norm(xn, axis=-1) / np.linalg.norm(yn, axis=-1))
                x = y
    ref = [1 - float(np.mean(s)) for s in sims]
    assert np.allclose(bi, ref, atol=1e-5), (bi, ref)
    # Winkelabstände d(h_l, h_{l+n}) gegen Referenz aus allen Grenzen (alle Positionen: max_rows groß)
    hs = []
    with torch.no_grad():
        for b in batches:
            t = torch.from_numpy(np.asarray(b).reshape(-1, np.asarray(b).shape[-1])).long()
            x = m.embed(t)
            cos, sin = rope_cos_sin(t.shape[1], cfg.head_dim, cfg.rope_theta, 0, "cpu")
            row = [x.reshape(-1, cfg.d_model).numpy()]
            for layer in m.layers:
                x, _ = layer(x, cos, sin)
                row.append(x.reshape(-1, cfg.d_model).numpy())
            hs.append(row)
    hb = [np.concatenate([h[l] for h in hs]) for l in range(cfg.n_layers + 1)]
    bi2, dists = dn.layer_stats(cfg, params, batches, block_sizes=(1, 2, 3), max_rows=10_000)
    assert np.allclose(bi2, bi, atol=1e-9)
    for n in (1, 2, 3):
        refd = []
        for l in range(cfg.n_layers - n + 1):
            a, c = hb[l], hb[l + n]
            cs = (a * c).sum(-1) / np.linalg.norm(a, axis=-1) / np.linalg.norm(c, axis=-1)
            refd.append(float(np.mean(np.arccos(np.clip(cs, -1, 1)))) / np.pi)
        assert np.allclose(dists[n], refd, atol=1e-5), (n, dists[n], refd)
    _, dsub = dn.layer_stats(cfg, params, batches, block_sizes=(2,), max_rows=8)  # Stichprobe
    assert len(dsub[2]) == cfg.n_layers - 1 and all(0 <= v <= 1 for v in dsub[2])
    # gleiche Werte direkt aus HF-Tensoren
    hc = {"model_type": "qwen3", "vocab_size": 64, "hidden_size": 32, "intermediate_size": 48,
          "num_hidden_layers": 4, "num_attention_heads": 4, "num_key_value_heads": 2, "head_dim": 8,
          "rope_theta": 1e4, "rms_norm_eps": cfg.norm_eps, "tie_word_embeddings": False}
    bi_hf = dn.block_influence_hf(hc, dn.params_to_hf_tensors(cfg, params), batches)
    assert np.allclose(bi, bi_hf, atol=1e-6)
    # Schicht ohne Ausgabe (wo = w_down = 0) verändert den Residualstrom nicht -> BI = 0
    p0 = {k: v.copy() for k, v in params.items()}
    p0["layers/wo"][1] = 0
    p0["layers/w_down"][1] = 0
    bi0 = dn.block_influence(cfg, p0, batches)
    assert abs(bi0[1]) < 1e-6 and bi0[1] < min(bi0[0], bi0[2], bi0[3]), bi0
    assert dn.choose_layers(bi0, 3) == [0, 2, 3] or bi0[2] < bi0[1]
    # zwei Nullschichten (1, 2) hintereinander: Block 1-2 hat Winkelabstand 0 und wird gewählt
    p0["layers/wo"][2] = 0
    p0["layers/w_down"][2] = 0
    _, d0 = dn.layer_stats(cfg, p0, batches, block_sizes=(2,))
    assert abs(d0[2][1]) < 1e-3 and dn.choose_block(d0[2], cfg.n_layers, 2) == [0, 3], d0
    print(f"  BI={np.round(bi, 4).tolist()}, mit Nullschicht={np.round(bi0, 4).tolist()}, "
          f"Winkel n=2 mit Nullblock={np.round(d0[2], 4).tolist()}")


def test_choose_block():
    # dist[l] = Abstand zwischen h_l und h_{l+n}; l=0 und Blöcke mit der letzten Schicht sind tabu
    assert dn.choose_block([0.0, 0.5, 0.2, 0.3, 0.0], 6, 2) == [0, 1, 4, 5]
    assert dn.choose_block([0.9, 0.1, 0.9], 4, 2) == [0, 3]
    assert dn.choose_block([0.1] * 7, 7, 1) == [0, 2, 3, 4, 5, 6]  # Gleichstand: frühester Block
    assert dn.choose_block([], 5, 0) == list(range(5))
    for bad in (([0.1] * 3, 4, 3), ([0.1] * 2, 5, 2)):
        try:
            dn.choose_block(*bad)
            raise AssertionError(f"{bad} hätte abgelehnt werden müssen")
        except ValueError:
            pass


def test_select_layers_and_segments():
    cfg = _tiny_cfg()
    p = torch_to_jax_params(KernModel(cfg).state_dict(), cfg)
    p2, c2 = dn.select_layers(p, cfg, [0, 3])
    assert c2.n_layers == 2 and np.array_equal(p2["layers/wq"][1], p["layers/wq"][3])
    assert p2["embed"] is p["embed"]
    text = "Zeile eins\n" * 50 + "x" * 9000 + "\nEnde ohne Umbruch"
    segs = dn.text_segments(text, 1000)
    assert "".join(segs) == text and max(map(len, segs)) <= 1000
    b = dn.calib_batches([list(range(1100)), list(range(40)), list(range(10))], seq_len=512, max_tokens=1000)
    assert sum(x.size for x in b) == 1000 and all(x.ndim == 2 for x in b)


def test_calib_batches_limits():
    """Grenzfälle: nie Stücke < 32 Token (auch nicht durch Kürzen auf den Rest), Abbruch am Budget."""
    sizes = lambda b: sorted(int(x.shape[1]) for x in b for _ in range(x.shape[0]))
    # Rest des Budgets (20) < 32: kein 20-Token-Stück
    b = dn.calib_batches([list(range(1100))], seq_len=512, max_tokens=512 + 20)
    assert sizes(b) == [512], sizes(b)
    # Rest genau 32: wird noch genommen
    b = dn.calib_batches([list(range(1100))], seq_len=512, max_tokens=512 + 32)
    assert sizes(b) == [32, 512], sizes(b)
    # Endstück eines Texts < 32 (530 = 512 + 18) wird verworfen, nächster Text weiter benutzt
    b = dn.calib_batches([list(range(530)), list(range(100))], seq_len=512, max_tokens=10_000)
    assert sizes(b) == [100, 512], sizes(b)
    # Budget erreicht: weitere Texte werden gar nicht mehr gelesen
    seen = []

    def gen():
        for i in range(3):
            seen.append(i)
            yield list(range(600))

    b = dn.calib_batches(gen(), seq_len=512, max_tokens=512)
    assert sizes(b) == [512] and seen == [0], (sizes(b), seen)
    b = dn.calib_batches([list(range(600))] * 3, seq_len=512, max_tokens=1100, batch_size=2)
    assert sum(x.size for x in b) == 1100 and min(sizes(b)) >= 32, sizes(b)
    assert dn.calib_batches([list(range(31))], seq_len=512) == []


def _donor_setup(D=12, seed=5, filler=0):
    """Kleiner Spender: Tokenizer-Datei, Zufalls-Embeddings/Kopf (optional mit Füllzeilen)."""
    donor_tok, ours = _small_tokenizers()
    d = _tmpdir("transplant")
    path = os.path.join(d, "tokenizer.json")
    _write_donor_tokenizer(donor_tok, path)
    Vd = donor_tok.vocab_size + filler
    rng = np.random.default_rng(seed)
    params = {"embed": rng.standard_normal((Vd, D)).astype(np.float32),
              "lm_head": rng.standard_normal((D, Vd)).astype(np.float32),
              "layers/wq": np.zeros((1, D, D), np.float32)}
    cfg = ModelConfig(vocab_size=Vd, d_model=D, n_layers=1, n_heads=2, n_kv_heads=1, head_dim=6, ffn_dim=16)
    return donor_tok, ours, path, params, cfg


def _kind_total(st):
    return sum(st[k] for k in ("exakt", "gemittelt", "omp", "rueckfall_bytes", "rueckfall_mittel", "sonder",
                               "sonder_text", "sonder_gemittelt"))


def _all_distinct(rows):
    rows = np.asarray(rows, dtype=np.float64)
    return all(not np.array_equal(rows[a], rows[b]) for a in range(len(rows)) for b in range(a + 1, len(rows)))


def test_donor_tokenizer_special_text():
    """Sondertoken-Zeichenketten im Text: beide Backends kodieren sie gleich, als normalen Text."""
    donor_tok, ours, path, _, _ = _donor_setup()
    texts = ["Ende <|endoftext|> und <|im_start|>user\nHallo<|im_end|>", "x = '<|pad|>' + \"<tool_call>\""]
    res = {}
    for use_lib in (True, False):
        dt = dn.DonorTokenizer(path, use_library=use_lib)
        res[dt.backend] = [dt.encode(t) for t in texts]
        for t, ids in zip(texts, res[dt.backend]):
            assert ids == donor_tok.encode(t), (dt.backend, t)  # Kern-Tokenizer: nie Sondertoken aus Text
            assert max(ids) < donor_tok.n_regular, (dt.backend, ids)
            assert dt.decode(ids) == t
        assert dt.n_tokens == donor_tok.vocab_size
    assert len(set(json.dumps(v) for v in res.values())) == 1, res
    if len(res) < 2:
        print("  Hinweis: Bibliothek tokenizers fehlt, nur der eingebaute BPE wurde geprüft")


def test_untrained_rows():
    rng = np.random.default_rng(0)
    E = rng.standard_normal((500, 64)).astype(np.float32)
    assert not dn.untrained_rows(E, 500).any()  # Modell ohne untrainierte Zeilen: nichts markiert
    v = rng.standard_normal(64).astype(np.float32)
    v *= 0.3 * np.median(np.linalg.norm(E, axis=1)) / np.linalg.norm(v)
    E2 = np.concatenate([E, np.repeat(v[None], 20, 0) + 1e-5 * rng.standard_normal((20, 64)).astype(np.float32)])
    E2[7] = v * 1.0001  # wie die Sondertoken von Qwen3-Base: praktisch eine Füllzeile
    E2[9] = v * 3.0  # gleiche Richtung, normale Norm: Kosinus > 0,999 -> untrainiert
    E2[11] *= 0.01  # winzige Norm (unter 1-%-Quantil und halber Mediannorm)
    m = dn.untrained_rows(E2, 500)
    assert m.shape == (520,) and m[500:].all()
    assert sorted(np.nonzero(m[:500])[0].tolist()) == [7, 9, 11], np.nonzero(m[:500])
    # ohne Füllzeilen bleibt nur die Norm-Regel
    m2 = dn.untrained_rows(E2[:500], 500)
    assert np.nonzero(m2)[0].tolist() == [7, 11], np.nonzero(m2)


def test_transplant_synthetic():
    """Exakte Treffer werden kopiert, Rest = Mittel der Spender-Teiltoken, Sondertoken abgebildet."""
    donor_tok, ours, path, params, cfg = _donor_setup()
    D = cfg.d_model
    backends = []
    for use_lib in (True, False):
        dt = dn.DonorTokenizer(path, use_library=use_lib)
        backends.append(dt.backend)
        for text in ("Die Wissenschaft ist möglich! the quick brown fox 12345", "def main():\n  x = 1\n"):
            assert dt.encode(text) == donor_tok.encode(text), (dt.backend, text)
        for i in range(ours.n_regular):
            b = ours.id_to_bytes[i]
            assert dt.tokenize_bytes(b) == donor_tok._bpe(b), (dt.backend, b)
    if "tokenizers" not in backends:
        print("  Hinweis: Bibliothek tokenizers fehlt, nur der eingebaute BPE wurde geprüft")
    new, ncfg, st = dn.transplant_vocab(params, cfg, path, ours)
    assert ncfg.vocab_size == ours.vocab_size and not ncfg.tie_embeddings
    assert new["embed"].shape == (ours.vocab_size, D) and new["lm_head"].shape == (D, ours.vocab_size)
    assert new["layers/wq"] is params["layers/wq"]  # Schichten werden geteilt, nicht kopiert
    assert st["untrainiert"]["spender_zeilen"] == 0 and st["verfahren"] == "mean"
    dvocab = {s: i for i, s in enumerate(donor_tok.token_strings()[:donor_tok.n_regular])}
    our_str = ours.token_strings()
    n_exact = n_mean = 0
    for i in range(ours.n_regular):
        j = dvocab.get(our_str[i])
        if j is not None:
            n_exact += 1
            assert np.array_equal(new["embed"][i], params["embed"][j])
            assert np.array_equal(new["lm_head"][:, i], params["lm_head"][:, j])
        else:
            n_mean += 1
            ids = donor_tok._bpe(ours.id_to_bytes[i])
            assert donor_tok.decode_bytes(ids) == ours.id_to_bytes[i]
            assert np.allclose(new["embed"][i], params["embed"][ids].mean(0), atol=1e-6)
            assert np.allclose(new["lm_head"][:, i], params["lm_head"][:, ids].mean(1), atol=1e-6)
    assert n_exact >= 256 and n_mean > 10, (n_exact, n_mean)
    assert st["exakt"] == n_exact and st["gemittelt"] == n_mean and st["rueckfall_bytes"] == 0
    assert _kind_total(st) == ours.vocab_size, st
    # Sondertoken: gleichnamige des Spenders kopiert
    for name in ("<|endoftext|>", "<|im_start|>", "<|im_end|>"):
        assert np.array_equal(new["embed"][ours.special(name)], params["embed"][donor_tok.special(name)])
        assert np.array_equal(new["lm_head"][:, ours.special(name)], params["lm_head"][:, donor_tok.special(name)])
    # <|tool_call|> -> "<tool_call>" fehlt im Spender: Mittel der Text-Zerlegung + Störung (Norm 5 % der Mediannorm)
    med_e = np.median(np.linalg.norm(params["embed"][:donor_tok.n_regular], axis=1))
    parts = donor_tok.encode("<tool_call>")
    dev = new["embed"][ours.special("<|tool_call|>")] - params["embed"][parts].mean(0)
    assert abs(np.linalg.norm(dev) - 0.05 * med_e) < 1e-3 * med_e, (np.linalg.norm(dev), med_e)
    # nicht abgebildete (<|pad|>, <|reserved_i|>): Mittel der regulären Zeilen + Störung
    mean_e = params["embed"][:donor_tok.n_regular].mean(0)
    dev = new["embed"][ours.special("<|pad|>")] - mean_e
    assert abs(np.linalg.norm(dev) - 0.05 * med_e) < 1e-3 * med_e
    mean_h = params["lm_head"][:, :donor_tok.n_regular].mean(1)
    med_h = np.median(np.linalg.norm(params["lm_head"][:, :donor_tok.n_regular], axis=0))
    dev = new["lm_head"][:, ours.special("<|reserved_3|>")] - mean_h
    assert abs(np.linalg.norm(dev) - 0.05 * med_h) < 1e-3 * med_h
    assert st["sonder"] == 3 and st["sonder_text"] + st["sonder_gemittelt"] == len(ours.special_tokens) - 3
    sp = [ours.special(n) for n in ours.special_tokens]
    assert _all_distinct(new["embed"][sp]) and _all_distinct(new["lm_head"][:, sp].T)  # keine zwei gleich
    new_again, _, _ = dn.transplant_vocab(params, cfg, path, ours)  # deterministisch
    assert np.array_equal(new_again["embed"], new["embed"]) and np.array_equal(new_again["lm_head"], new["lm_head"])
    # eigene Abbildung: <|tool_call|> -> gleichnamiges Spender-Token
    new2, _, st2 = dn.transplant_vocab(params, cfg, path, ours, special_map={"<|tool_call|>": "<|tool_call|>"},
                                       head_mode="first")
    assert np.array_equal(new2["embed"][ours.special("<|tool_call|>")], params["embed"][donor_tok.special("<|tool_call|>")])
    assert st2["sonder"] == 1
    i = next(i for i in range(ours.n_regular) if our_str[i] not in dvocab)
    ids = donor_tok._bpe(ours.id_to_bytes[i])
    assert np.array_equal(new2["lm_head"][:, i], params["lm_head"][:, ids[0]])  # Kopf: erster Teil
    assert np.allclose(new2["embed"][i], params["embed"][ids].mean(0), atol=1e-6)  # Embedding weiter Mittel
    for bad in ({"method": "xyz"}, {"method": "omp"}, {"head_mode": "last"}):
        try:
            dn.transplant_vocab(params, cfg, path, ours, **bad)
            raise AssertionError(f"{bad} hätte abgelehnt werden müssen")
        except ValueError:
            pass
    print(f"  {n_exact} exakt, {n_mean} gemittelt (Spender-Tokenizer: {', '.join(backends)})")


def test_transplant_untrained_special():
    """Untrainierte Spender-Zeilen (wie bei Qwen3-Base) werden nicht kopiert, sondern ersetzt."""
    donor_tok, ours, path, params, cfg = _donor_setup(filler=30)
    D, Vd = cfg.d_model, cfg.vocab_size
    rng = np.random.default_rng(9)
    E, Hd = params["embed"], params["lm_head"]
    v = rng.standard_normal(D).astype(np.float32)
    v *= 0.3 * np.median(np.linalg.norm(E, axis=1)) / np.linalg.norm(v)
    n_tok = donor_tok.vocab_size
    E[n_tok:] = v + 1e-6 * rng.standard_normal((Vd - n_tok, D)).astype(np.float32)  # Füllzeilen
    Hd[:, n_tok:] = v[:, None]
    for name in ("<|im_start|>", "<|im_end|>"):
        E[donor_tok.special(name)] = v  # wie Qwen3-Base: identisch mit den Füllzeilen
        Hd[:, donor_tok.special(name)] = v
    dvocab = {s: i for i, s in enumerate(donor_tok.token_strings()[:donor_tok.n_regular])}
    our_str = ours.token_strings()
    # ein reguläres Token mit exaktem Treffer, dessen Spender-Zeile untrainiert ist ("Magikarp")
    i_bad = next(i for i in range(ours.n_regular) if len(ours.id_to_bytes[i]) >= 3 and our_str[i] in dvocab)
    j_bad = dvocab[our_str[i_bad]]
    E[j_bad] = v
    mask = dn.untrained_rows(E, n_tok)
    assert mask[donor_tok.special("<|im_start|>")] and mask[donor_tok.special("<|im_end|>")] and mask[j_bad]
    assert not mask[donor_tok.special("<|endoftext|>")] and mask[n_tok:].all()
    assert mask[:n_tok].sum() == 3, np.nonzero(mask[:n_tok])
    new, _, st = dn.transplant_vocab(params, cfg, path, ours)
    assert set(st["untrainiert"]["sondertoken_untrainiert"]) == {"<|im_start|>", "<|im_end|>"}, st["untrainiert"]
    assert st["untrainiert"]["anzahl_exakte_treffer_untrainiert"] == 1 and st["untrainiert"]["fuellzeilen"] == 30
    assert np.array_equal(new["embed"][ours.special("<|endoftext|>")], E[donor_tok.special("<|endoftext|>")])
    med_e = np.median(np.linalg.norm(E[:donor_tok.n_regular][~mask[:donor_tok.n_regular]], axis=1))
    for name in ("<|im_start|>", "<|im_end|>"):
        parts = donor_tok.encode(name)  # als normaler Text zerlegt
        assert len(parts) > 1 and all(not mask[x] for x in parts)
        e = new["embed"][ours.special(name)]
        assert not np.allclose(e, v, atol=1e-3)
        assert abs(np.linalg.norm(e - E[parts].mean(0)) - 0.05 * med_e) < 1e-3 * med_e
        assert np.linalg.norm(new["lm_head"][:, ours.special(name)] - Hd[:, parts].mean(1)) > 0
    # untrainierter exakter Treffer: Zerlegung liefert nur ihn selbst -> trainierte Byte-Token + Störung
    parts = list(ours.id_to_bytes[i_bad])  # Byte-Token des Kern-Spenders: ID = Bytewert
    assert np.linalg.norm(new["embed"][i_bad] - E[parts].mean(0)) < 0.06 * med_e
    assert st["rueckfall_bytes"] == 1 and _kind_total(st) == ours.vocab_size
    sp = [ours.special(n) for n in ours.special_tokens]
    assert _all_distinct(new["embed"][sp]) and _all_distinct(new["lm_head"][:, sp].T)
    # ohne Erkennung (alter Stand) würden die Füllzeilen kopiert
    old, _, _ = dn.transplant_vocab(params, cfg, path, ours, detect_untrained=False)
    assert np.array_equal(old["embed"][ours.special("<|im_start|>")], v)
    assert np.array_equal(old["embed"][ours.special("<|im_start|>")], old["embed"][ours.special("<|im_end|>")])


def _ref_omp(A, y, k, tol=1e-5, cand=None):
    """Einfache Referenz: gierige Auswahl + np.linalg.lstsq in jedem Schritt."""
    an = np.linalg.norm(A, axis=1)
    An = A / an[:, None]
    pool = np.arange(len(A)) if cand is None else np.asarray(cand)
    S, r, g = [], y.astype(np.float64), np.zeros(0)
    for _ in range(k):
        c = np.abs(An[pool] @ r)
        c[np.isin(pool, S)] = -1
        jj = int(np.argmax(c))
        if c[jj] <= tol * np.linalg.norm(y):
            break
        S.append(int(pool[jj]))
        g, *_ = np.linalg.lstsq(An[S].T.astype(np.float64), y.astype(np.float64), rcond=None)
        r = y - An[S].T @ g
    return S, (g / an[S]) if S else g, np.linalg.norm(r) / np.linalg.norm(y)


def test_omp_reference():
    """Gebatchtes OMP == einfache Referenz (Auswahl, Koeffizienten, Rest); Sonderfälle."""
    rng = np.random.default_rng(0)
    N, d, T, k = 300, 40, 25, 12
    A = (rng.standard_normal((N, d)) * rng.uniform(0.5, 2, (N, 1))).astype(np.float32)
    Y = rng.standard_normal((T, d)).astype(np.float32)
    an = np.linalg.norm(A, axis=1)
    for cands, gram in ((0, 8.0), (0, 0.0), (64, 8.0), (64, 0.0)):  # gram 0.0: Spalten je Schritt neu berechnet
        idx, coef, rest = dn.omp_sparse_codes(A, Y, k=k, candidates=cands, batch=7, gram_max_gb=gram)
        for t in range(T):
            cand = np.argsort(-np.abs((A / an[:, None]) @ Y[t]))[:cands] if cands else None
            S, c, r = _ref_omp(A, Y[t], k, cand=cand)
            got = [int(x) for x in idx[t] if x >= 0]
            assert got == S, (cands, gram, t, got, S)
            assert np.allclose(coef[t][idx[t] >= 0], c, atol=1e-5), (cands, t)
            assert abs(rest[t] - r) < 1e-4, (rest[t], r)
    # Gram-Matrix in float16 (wenig Speicher): Auswahl fast gleich, Koeffizienten exakt für die gewählten Atome
    idx16, coef16, rest16 = dn.omp_sparse_codes(A, Y, k=k, gram_max_gb=N * N * 2.5 / 1e9)
    idx32, _, rest32 = dn.omp_sparse_codes(A, Y, k=k)
    same = np.mean([set(a[a >= 0]) == set(b[b >= 0]) for a, b in zip(idx16, idx32)])
    assert same > 0.8 and np.abs(rest16 - rest32).max() < 0.02, (same, np.abs(rest16 - rest32).max())
    for t in range(T):
        S = idx16[t][idx16[t] >= 0]
        c, *_ = np.linalg.lstsq(A[S].T.astype(np.float64), Y[t].astype(np.float64), rcond=None)
        assert np.allclose(coef16[t][idx16[t] >= 0], c, atol=1e-5), t
    # exakt dünn besetzt: genau diese Atome, Rest ~0
    true = [3, 50, 77, 120, 299]
    Y2 = np.stack([A[true].T @ rng.standard_normal(5) for _ in range(6)]).astype(np.float32)
    idx, coef, rest = dn.omp_sparse_codes(A, Y2, k=k)
    assert rest.max() < 1e-5 and all(sorted(int(x) for x in r if x >= 0) == true for r in idx), idx
    # d < k: nach d Atomen ist der Rest 0, weitere werden nicht gewählt
    A3 = rng.standard_normal((200, 8)).astype(np.float32)
    idx, coef, rest = dn.omp_sparse_codes(A3, rng.standard_normal((20, 8)).astype(np.float32), k=16)
    assert rest.max() < 1e-4 and ((idx >= 0).sum(1) == 8).all(), (rest.max(), (idx >= 0).sum(1))
    # Null-Ziel, nicht endliches Ziel, Ziel = Atom; Atome mit Norm 0 werden nie gewählt
    Y4 = np.zeros((3, d), np.float32)
    Y4[1, 0] = np.nan
    Y4[2] = A[5]
    A4 = A.copy()
    A4[0] = 0
    idx, coef, rest = dn.omp_sparse_codes(A4, Y4, k=k)
    assert rest[0] == 1.0 and (idx[0] < 0).all() and np.isinf(rest[1]) and (idx[1] < 0).all()
    assert idx[2][0] == 5 and (idx[2][1:] < 0).all() and abs(coef[2][0] - 1) < 1e-5 and rest[2] < 1e-5
    assert not (idx == 0).any()
    try:
        dn.omp_sparse_codes(A, Y[:, :10])
        raise AssertionError("falsche Formen hätten abgelehnt werden müssen")
    except ValueError:
        pass


def test_transplant_omp_linear():
    """"Affine Welt": Spender-Zeilen der gemeinsamen Token = Hilfszeilen · W + b. Dann muss (zentriertes)
    OMP jedes fehlende Token exakt treffen (e_h(t) · W + b), der Mittelwert dagegen nicht. Ohne Zentrieren
    wird der gemeinsame Anteil b mit Σ α_i skaliert (bei Qwen3 ~30 % der Zeilennorm) -> falsch."""
    donor_tok, ours, path, params, cfg = _donor_setup(D=12)
    D, V = cfg.d_model, ours.vocab_size
    rng = np.random.default_rng(3)
    dh = 6
    E_h = rng.standard_normal((V, dh)).astype(np.float32)
    H_h = rng.standard_normal((dh, V)).astype(np.float32)
    W, W2 = rng.standard_normal((dh, D)).astype(np.float32), rng.standard_normal((dh, D)).astype(np.float32)
    b, b2 = 3 * rng.standard_normal(D).astype(np.float32), 3 * rng.standard_normal(D).astype(np.float32)
    dvocab = {s: i for i, s in enumerate(donor_tok.token_strings()[:donor_tok.n_regular])}
    our_str = ours.token_strings()
    exact = {i: dvocab[our_str[i]] for i in range(ours.n_regular) if our_str[i] in dvocab}
    for i, j in exact.items():
        params["embed"][j] = E_h[i] @ W + b
        params["lm_head"][:, j] = H_h[:, i] @ W2 + b2
    missing = [i for i in range(ours.n_regular) if i not in exact]
    # Hilfszeile eines fehlenden Tokens untrainiert -> Rückfall auf Mittelwert
    i_untr = missing[0]
    E_h[i_untr] *= 1e-3
    new, _, st = dn.transplant_vocab(params, cfg, path, ours, method="omp", helper=(E_h, H_h), k=8,
                                     verbose=True)
    info = st["omp_info"]
    assert st["verfahren"] == "omp" and st["omp"] == len(missing) - 1 and info["hilfszeile_untrainiert"] == 1, st
    assert info["gemeinsam"] == len(exact) and info["embed"]["rest_relativ"]["max"] < 1e-4, info
    assert info["zentriert"]
    for i in missing[1:]:
        assert np.allclose(new["embed"][i], E_h[i] @ W + b, atol=1e-3), i
        assert np.allclose(new["lm_head"][:, i], H_h[:, i] @ W2 + b2, atol=1e-3), i
    unc, _, st_u = dn.transplant_vocab(params, cfg, path, ours, method="omp", helper=(E_h, H_h), k=8,
                                       omp_center=False)
    err_unc = np.mean([np.linalg.norm(unc["embed"][i] - (E_h[i] @ W + b)) for i in missing[1:]])
    assert err_unc > 0.5, err_unc  # ohne Zentrieren falsch (Σ α_i ≠ 1)
    for i, j in exact.items():  # exakte Treffer unverändert kopiert
        assert np.array_equal(new["embed"][i], params["embed"][j])
    mean_new, _, _ = dn.transplant_vocab(params, cfg, path, ours)
    assert np.array_equal(new["embed"][i_untr], mean_new["embed"][i_untr])  # Rückfall = Mittelwert
    err_mean = np.mean([np.linalg.norm(mean_new["embed"][i] - (E_h[i] @ W + b)) for i in missing[1:]])
    assert err_mean > 0.1, err_mean  # Mittelwert ist hier deutlich schlechter
    sp = [ours.special(n) for n in ours.special_tokens]  # Sondertoken wie bei mean
    assert np.array_equal(new["embed"][sp], mean_new["embed"][sp])
    # gebundenes Hilfsmodell: Kopf mit den Koeffizienten der Embeddings
    for i, j in exact.items():
        params["lm_head"][:, j] = E_h[i] @ W2 + b2
    new_t, _, st_t = dn.transplant_vocab(params, cfg, path, ours, method="omp", helper=(E_h, None), k=8)
    assert "Koeffizienten der Embeddings" in st_t["omp_info"]["kopf"]
    for i in missing[1:]:
        assert np.allclose(new_t["lm_head"][:, i], E_h[i] @ W2 + b2, atol=1e-3), i
    try:
        dn.transplant_vocab(params, cfg, path, ours, method="omp", helper=(E_h[:-1], None))
        raise AssertionError("Hilfsmodell mit falschem Vokabular hätte abgelehnt werden müssen")
    except ValueError:
        pass
    print(f"  OMP: {st['omp']} Token exakt rekonstruiert; Fehler ohne Zentrieren {err_unc:.3f}, "
          f"Mittelwert {err_mean:.3f}")


def _write_helper(d, tok, d_model=8, seed=0, tied=False):
    """Mini-Hilfsmodell (nur Embeddings/Kopf zählen) mit Tokenizer ``tok``."""
    os.makedirs(d, exist_ok=True)
    cfg = ModelConfig(vocab_size=tok.vocab_size, d_model=d_model, n_layers=1, n_heads=2, n_kv_heads=1, head_dim=4,
                      ffn_dim=16, tie_embeddings=tied)
    rng = np.random.default_rng(seed)
    save_json(cfg.to_dict(), os.path.join(d, "config.json"))
    arrays = {"embed": rng.standard_normal((tok.vocab_size, d_model)).astype(np.float32)}
    if not tied:
        arrays["lm_head"] = rng.standard_normal((d_model, tok.vocab_size)).astype(np.float32)
    np.savez(os.path.join(d, "params.npz"), **arrays)
    tok.save(os.path.join(d, "tokenizer.json"))
    return arrays


def test_load_helper():
    donor_tok, ours = _small_tokenizers()
    base = _tmpdir("helper")
    arr = _write_helper(os.path.join(base, "a", "out", "model"), ours)
    E_h, H_h, info = dn.load_helper(os.path.join(base, "a", "out", "model"), ours)
    assert np.array_equal(E_h, arr["embed"]) and np.array_equal(H_h, arr["lm_head"]) and info["d_model"] == 8
    E2, H2, info2 = dn.load_helper(os.path.join(base, "**", "out", "model"), ours)  # Muster wie auf Kaggle
    assert info2["ordner"] == os.path.join(base, "a", "out", "model") and np.array_equal(E2, E_h)
    bf = os.path.join(base, "bf16")  # Gewichte in bfloat16 wie die Checkpoints großer Modelle ('|V2')
    _write_helper(bf, ours)
    z = dict(np.load(os.path.join(bf, "params.npz")))
    z = {k: (z[k].astype(np.float32).view(np.uint32) >> 16).astype(np.uint16).view("V2") for k in z}
    np.savez(os.path.join(bf, "params.npz"), **z)
    Eb, Hb, _ = dn.load_helper(bf, ours)
    assert Eb.dtype == np.float32 and np.allclose(Eb, arr["embed"], rtol=1e-2, atol=1e-6)
    assert np.allclose(Hb, arr["lm_head"], rtol=1e-2, atol=1e-6)
    _write_helper(os.path.join(base, "t"), ours, tied=True)
    assert dn.load_helper(os.path.join(base, "t"), ours)[1] is None
    _write_helper(os.path.join(base, "fremd"), donor_tok)  # anderer Tokenizer
    os.remove(os.path.join(base, "t", "tokenizer.json"))
    for bad, err in ((os.path.join(base, "fremd"), ValueError), (os.path.join(base, "t"), FileNotFoundError),
                     (os.path.join(base, "nix*"), FileNotFoundError)):
        try:
            dn.load_helper(bad, ours)
            raise AssertionError(f"{bad} hätte abgelehnt werden müssen")
        except err:
            pass


# ---------------------------------------------------------------------------- Download (lokaler Server)
class _Handler(BaseHTTPRequestHandler):
    files = {}
    fail = {}  # Pfad -> Liste von Statuscodes, die zuerst geliefert werden
    cut = set()  # Pfade, deren erste Antwort mittendrin abbricht
    log = []

    def log_message(self, *a):
        pass

    def do_GET(self):
        name = self.path.split("/resolve/main/", 1)[-1]
        self.log.append((name, self.headers.get("Range")))
        if self.fail.get(name):
            code = self.fail[name].pop(0)
            self.send_response(code)
            if code == 429:
                self.send_header("Retry-After", "0")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        if name not in self.files:
            self.send_response(404)
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        data = self.files[name]
        start = 0
        rng = self.headers.get("Range")
        if rng and rng.startswith("bytes="):
            start = int(rng[6:].split("-")[0])
            if start >= len(data):
                self.send_response(416)
                self.send_header("Content-Range", f"bytes */{len(data)}")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
            self.send_response(206)
            self.send_header("Content-Range", f"bytes {start}-{len(data) - 1}/{len(data)}")
        else:
            self.send_response(200)
        body = data[start:]
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if name in self.cut:
            self.cut.discard(name)
            self.wfile.write(body[:len(body) // 3])
            self.wfile.flush()
            self.close_connection = True
            return
        self.wfile.write(body)


def test_download_local_server():
    srv = ThreadingHTTPServer(("127.0.0.1", 0), _Handler)
    th = threading.Thread(target=srv.serve_forever, daemon=True)
    th.start()
    try:
        weights = os.urandom(3 << 20)
        _Handler.files = {"config.json": b'{"model_type": "qwen3"}', "tokenizer.json": b"{}",
                          "model.safetensors": weights, "LICENSE": b"Apache License"}
        _Handler.fail = {"config.json": [429, 503], "tokenizer.json": [502]}
        _Handler.cut = {"model.safetensors"}
        _Handler.log = []
        base = f"http://127.0.0.1:{srv.server_address[1]}"
        d = _tmpdir("dl")
        paths = dn.download_hf("org/modell", d, base_url=base, backoff=0.01, verbose=False)
        names = sorted(os.path.basename(p) for p in paths)
        assert names == ["LICENSE", "config.json", "model.safetensors", "tokenizer.json"], names
        with open(os.path.join(d, "model.safetensors"), "rb") as f:
            assert f.read() == weights
        assert any(n == "model.safetensors" and r and r.startswith("bytes=") for n, r in _Handler.log), _Handler.log
        assert not any(f.endswith(".part") for f in os.listdir(d))
        # zweiter Aufruf: nichts mehr laden
        n_before = len(_Handler.log)
        dn.download_hf("org/modell", d, base_url=base, verbose=False)
        again = {n for n, _ in _Handler.log[n_before:]}  # nur fehlende optionale Dateien werden erneut gefragt
        assert again <= {"generation_config.json", "tokenizer_config.json", "model.safetensors.index.json"}, again
        # vollständige .part-Datei (416) und geshardeter Index
        _Handler.files["model.safetensors.index.json"] = json.dumps(
            {"weight_map": {"a": "model-00001-of-00002.safetensors", "b": "model-00002-of-00002.safetensors"}}).encode()
        _Handler.files["model-00001-of-00002.safetensors"] = b"x" * 1000
        _Handler.files["model-00002-of-00002.safetensors"] = b"y" * 500
        d2 = _tmpdir("dl2")
        with open(os.path.join(d2, "model-00001-of-00002.safetensors.part"), "wb") as f:
            f.write(b"x" * 1000)
        dn.download_hf("org/modell", d2, base_url=base, backoff=0.01, verbose=False)
        assert open(os.path.join(d2, "model-00001-of-00002.safetensors"), "rb").read() == b"x" * 1000
        assert open(os.path.join(d2, "model-00002-of-00002.safetensors"), "rb").read() == b"y" * 500
        # dauerhaft 404 bei Pflichtdatei -> Fehler; zu viele 503 -> Fehler
        try:
            dn.download_hf("org/modell", _tmpdir("dl3"), files=["fehlt.json"], base_url=base, verbose=False)
            raise AssertionError("404 hätte einen Fehler geben müssen")
        except Exception as e:
            assert getattr(e, "code", None) == 404, e
        _Handler.fail = {"config.json": [503] * 5}
        try:
            dn.download_hf("org/modell", _tmpdir("dl4"), files=["config.json"], base_url=base, retries=2,
                           backoff=0.01, verbose=False)
            raise AssertionError("503 hätte nach den Wiederholungen einen Fehler geben müssen")
        except Exception as e:
            assert getattr(e, "code", None) == 503, e
        # gefährliche Namen
        for repo, files in (("../x", None), ("a/b/c", None), ("org/m", ["../evil"]), ("org/m", ["/abs"]),
                            ("org/m", [".hidden"])):
            try:
                dn.download_hf(repo, _tmpdir("dl5"), files=files, base_url=base, verbose=False)
                raise AssertionError(f"{repo} {files} hätte abgelehnt werden müssen")
            except ValueError:
                pass
        _Handler.files["model.safetensors.index.json"] = json.dumps({"weight_map": {"a": "../boese.safetensors"}}).encode()
        try:
            dn.download_hf("org/modell", _tmpdir("dl6"), base_url=base, backoff=0.01, verbose=False)
            raise AssertionError("Shard-Name mit .. hätte abgelehnt werden müssen")
        except ValueError:
            pass
        # Lizenz laut Modellkarte (HF-API): cardData.license, sonst Schlagwort license:...
        _Handler.files["/api/models/org/modell"] = json.dumps({"cardData": {"license": "Apache-2.0"}}).encode()
        _Handler.files["/api/models/org/tags"] = json.dumps({"tags": ["text", "license:mit"]}).encode()
        _Handler.files["/api/models/org/ohne"] = json.dumps({"cardData": {}}).encode()
        _Handler.fail = {"/api/models/org/modell": [429]}
        assert dn.hf_model_license("org/modell", base_url=base, backoff=0.01, verbose=False) == "apache-2.0"
        assert dn.hf_model_license("org/tags", base_url=base, verbose=False) == "mit"
        assert dn.hf_model_license("org/ohne", base_url=base, verbose=False) is None
        assert dn._same_license("apache-2.0", "Apache-2.0") and dn._same_license("Apache 2.0", "apache-2.0")
        assert not dn._same_license("mit", "Apache-2.0") and not dn._same_license(None, "Apache-2.0")
        try:
            dn.hf_model_license("org/gibtsnicht", base_url=base, verbose=False)
            raise AssertionError("404 hätte einen Fehler geben müssen")
        except Exception as e:
            assert getattr(e, "code", None) == 404, e
    finally:
        srv.shutdown()
        srv.server_close()


def _serve(files):
    """Lokaler Testserver mit den Dateien ``files`` (Pfad -> Bytes)."""
    _Handler.files, _Handler.fail, _Handler.cut, _Handler.log = dict(files), {}, set(), []
    srv = ThreadingHTTPServer(("127.0.0.1", 0), _Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{srv.server_address[1]}"


def test_cli_synthetic():
    """Ganzer Ablauf der Kommandozeile mit einem winzigen Spender (ohne Netz; Download über lokalen Server)."""
    try:
        import transformers  # noqa: F401
    except ImportError:
        return _skip("transformers fehlt")
    donor_tok, ours = _small_tokenizers()
    d = _tmpdir("cli_donor")
    m = _tiny_hf_model(True, seed=4, vocab=donor_tok.vocab_size, n_layers=5)
    m.save_pretrained(d)
    _write_donor_tokenizer(donor_tok, os.path.join(d, "tokenizer.json"))
    with open(os.path.join(d, "LICENSE"), "w") as f:
        f.write("Apache License 2.0 (Test)")
    ours_path = os.path.join(_tmpdir("cli_tok"), "ours.json")
    ours.save(ours_path)
    calib = os.path.join(d, "calib.txt")
    with open(calib, "w", encoding="utf-8") as f:
        f.write("the quick brown fox jumps over the lazy dog. Die Wissenschaft ist möglich.\n" * 30)
    out = os.path.join(_tmpdir("cli_out"), "modell")
    rc = dn.main(["--repo", "test/winzig", "--download", d, "--no-download", "--keep", "3", "--calib-texts", calib,
                  "--tokenizer", ours_path, "--out", out, "--calib-seq", "64"])
    assert rc == 0
    assert sorted(os.listdir(out)) == ["DONOR_LICENSE", "config.json", "donor_report.json", "params.npz",
                                       "tokenizer.json"], os.listdir(out)
    rep = json.load(open(os.path.join(out, "donor_report.json"), encoding="utf-8"))
    assert rep["lizenzhinweis"] == "Teile der Gewichte aus winzig, Apache-2.0"
    assert rep["spender"]["lizenzdatei"] == "DONOR_LICENSE" and rep["warnungen"] == []
    assert rep["spender"]["lizenz_pruefung"] == "nicht geprüft"  # --no-download: offline
    assert len(rep["block_influence"]) == 5 and len(rep["schichten_behalten"]) == 3
    assert rep["schichten_behalten"][0] == 0 and rep["schichten_behalten"][-1] == 4
    assert rep["transplantation"]["exakt"] >= 256 and rep["transplantation"]["verfahren"] == "mean"
    assert rep["winkelabstand"]["blockgroesse"] == 2 and len(rep["winkelabstand"]["je_startschicht"]) == 4
    # Kontextlänge: unsere config.json bekommt --max-seq-len (Standard 4096), der Spenderwert steht im Bericht
    assert json.load(open(os.path.join(out, "config.json")))["max_seq_len"] == 4096
    assert rep["spender"]["max_position_embeddings"] == 128 and rep["ergebnis"]["max_seq_len"] == 4096
    out_b = os.path.join(_tmpdir("cli_out_b"), "modell")
    assert dn.main(["--repo", "test/winzig", "--download", d, "--no-download", "--keep", "3", "--select", "block",
                    "--calib-texts", calib, "--tokenizer", ours_path, "--out", out_b, "--calib-seq", "64"]) == 0
    rep_b = json.load(open(os.path.join(out_b, "donor_report.json"), encoding="utf-8"))
    kb = rep_b["schichten_behalten"]
    gone = rep_b["schichten_entfernt"]
    assert len(kb) == 3 and kb[0] == 0 and kb[-1] == 4 and gone == list(range(gone[0], gone[0] + 2)), rep_b
    assert rep_b["block_influence"] == rep["block_influence"]
    model, cfg = load_model(out)
    assert cfg.n_layers == 3 and cfg.vocab_size == ours.vocab_size and not cfg.tie_embeddings
    z = np.load(os.path.join(out, "params.npz"))
    assert all(z[k].dtype == np.float32 for k in z.files) and z["lm_head"].shape == (32, ours.vocab_size)
    with torch.no_grad():
        lg = model(torch.tensor([ours.encode("Die Wissenschaft")]))[0]
    assert torch.isfinite(lg).all()
    # gleiches Ergebnis wie die einzelnen Bausteine
    hc, ts = dn.read_hf_checkpoint(d)
    cfg2, p2 = dn.hf_qwen3_to_params(hc, ts, rep["schichten_behalten"])
    p2, _, _ = dn.transplant_vocab(p2, cfg2, os.path.join(d, "tokenizer.json"), ours)
    for k in p2:
        assert np.array_equal(z[k], p2[k]), k

    # OMP mit Hilfsmodell (als Muster angegeben), eigene Kontextlänge, Kalibrierdateien per Muster
    hroot = _tmpdir("cli_helper")
    hdir = os.path.join(hroot, "kern-pretrain-2", "out", "model")
    _write_helper(hdir, ours, d_model=8, seed=2)
    out_o = os.path.join(_tmpdir("cli_out_o"), "modell")
    assert dn.main(["--repo", "test/winzig", "--download", d, "--no-download", "--keep", "3", "--select", "block",
                    "--method", "omp", "--omp-helper", os.path.join(hroot, "**", "out", "model"), "--omp-k", "4",
                    "--max-seq-len", "512", "--calib-texts", os.path.join(d, "*.txt"), "--tokenizer", ours_path,
                    "--out", out_o, "--calib-seq", "64"]) == 0
    rep_o = json.load(open(os.path.join(out_o, "donor_report.json"), encoding="utf-8"))
    st_o = rep_o["transplantation"]
    assert st_o["verfahren"] == "omp" and st_o["omp"] > 0 and st_o["omp_info"]["k"] == 4, st_o
    assert rep_o["hilfsmodell"]["ordner"] == hdir and rep_o["kalibrierung"]["dateien"] == ["calib.txt"]
    assert json.load(open(os.path.join(out_o, "config.json")))["max_seq_len"] == 512
    assert rep_o["schichten_behalten"] == kb
    zo = np.load(os.path.join(out_o, "params.npz"))
    cfg3, p3 = dn.hf_qwen3_to_params(hc, ts, kb)
    E_h, H_h, _ = dn.load_helper(hdir, ours)
    p3, _, _ = dn.transplant_vocab(p3, cfg3, os.path.join(d, "tokenizer.json"), ours, method="omp", helper=(E_h, H_h),
                                   k=4)
    for k in p3:
        assert np.array_equal(zo[k], p3[k]), k
    assert not np.array_equal(zo["embed"], np.load(os.path.join(out_b, "params.npz"))["embed"])
    assert load_model(out_o)[1].max_seq_len == 512

    # Spender ohne LICENSE: deutliche Warnung, im Bericht markiert, keine DONOR_LICENSE
    d_nolic = _tmpdir("cli_nolic")
    for f in os.listdir(d):
        if f != "LICENSE":
            shutil.copy(os.path.join(d, f), d_nolic)
    out_n = os.path.join(_tmpdir("cli_out_n"), "modell")
    rep_n = dn.build_from_donor("test/winzig", d_nolic, 3, [calib], ours_path, out_n, calib_seq=64, download=False,
                                verbose=False)
    assert rep_n["spender"]["lizenzdatei"] is None and "DONOR_LICENSE" not in os.listdir(out_n)
    assert any("LICENSE" in w for w in rep_n["warnungen"]), rep_n["warnungen"]

    # Laden über einen lokalen Server: Lizenz der Modellkarte wird mit --license verglichen
    files = {f: open(os.path.join(d, f), "rb").read() for f in ("config.json", "model.safetensors", "tokenizer.json",
                                                              "LICENSE")}
    for card, want in (("mit", "WEICHT AB"), ("apache-2.0", "stimmt überein")):
        files["/api/models/org/winzig"] = json.dumps({"cardData": {"license": card}}).encode()
        srv, base = _serve(files)
        try:
            out_s = os.path.join(_tmpdir("cli_out_s"), "modell")
            rep_s = dn.build_from_donor("org/winzig", os.path.join(_tmpdir("cli_dl"), "spender"), 3, [calib],
                                        ours_path, out_s, calib_seq=64, base_url=base, verbose=False)
        finally:
            srv.shutdown()
            srv.server_close()
        assert rep_s["spender"]["lizenz_modellkarte"] == card and rep_s["spender"]["lizenz_pruefung"] == want, rep_s
        assert (len(rep_s["warnungen"]) > 0) == (want != "stimmt überein"), rep_s["warnungen"]
        assert np.array_equal(np.load(os.path.join(out_s, "params.npz"))["embed"], z["embed"])
    # Fehler (rc 1): Zielordner mit params.npz, fehlende Dateien, omp ohne Hilfsmodell, falsches Hilfsmodell.
    # Im Log stehen Stacktrace und eine Schlusszeile mit dem Typ (bei MemoryError ist der Text leer).
    import contextlib
    import io
    err = io.StringIO()
    with contextlib.redirect_stderr(err):
        assert dn.main(["--download", d, "--no-download", "--calib-texts", calib, "--tokenizer", ours_path,
                        "--out", out]) == 1
    assert "Traceback" in err.getvalue() and err.getvalue().rstrip().splitlines()[-1].startswith(
        "Fehler: FileExistsError: "), err.getvalue()[-500:]
    assert dn.main(["--download", _tmpdir("leer"), "--no-download", "--calib-texts", calib, "--out",
                    os.path.join(_tmpdir("x"), "y")]) == 1
    assert dn.main(["--download", d, "--no-download", "--calib-texts", calib, "--tokenizer", ours_path,
                    "--method", "omp", "--out", os.path.join(_tmpdir("x"), "y")]) == 1
    fremd = os.path.join(_tmpdir("fremd"), "m")
    _write_helper(fremd, donor_tok)
    assert dn.main(["--download", d, "--no-download", "--calib-texts", calib, "--tokenizer", ours_path,
                    "--method", "omp", "--omp-helper", fremd, "--out", os.path.join(_tmpdir("x"), "y")]) == 1


# ============================================================================ Teure Tests (Qwen3-0.6B)
def _donor_dir():
    if os.environ.get("KERN_DONOR_SKIP_NET") == "1":
        return None
    if "donor_dir" in _STATE:
        return _STATE["donor_dir"]
    d = os.path.join(DONOR_BASE, DONOR_REPO.split("/")[-1].lower())
    t = time.time()
    try:
        if not dn._is_complete(d):  # schon geladen: kein Netzzugriff
            dn.download_hf(DONOR_REPO, d, verbose=True)
    except Exception as e:  # kein Netz o. Ä.
        print(f"  Download von {DONOR_REPO} fehlgeschlagen: {e}")
        _STATE["donor_dir"] = None
        return None
    _STATE.setdefault("zeiten", {})["download"] = time.time() - t
    _STATE["donor_dir"] = d
    return d


_TEXTS = {
    "DE": "Die Hauptstadt von Deutschland ist Berlin. Im Winter ist es dort oft kalt, und viele Menschen "
          "fahren mit der U-Bahn zur Arbeit. Die Rechtschreibung der Wörter „Straße“ und „Fußgänger“ ist "
          "nicht schwierig.",
    "EN": "The quick brown fox jumps over the lazy dog. Machine learning models learn patterns from data, "
          "and their quality depends heavily on what they were trained on.",
    "Code": "def fibonacci(n: int) -> int:\n    \"\"\"Return the n-th Fibonacci number.\"\"\"\n    a, b = 0, 1\n"
            "    for _ in range(n):\n        a, b = b, a + b\n    return a\n\nprint(fibonacci(10))\n",
}


def test_qwen3_06b_logits():
    """1) Import ohne Transplantation: Logits gleich transformers (float32)."""
    d = _donor_dir()
    if d is None:
        return _skip("Spender nicht verfügbar")
    from transformers import AutoModelForCausalLM, AutoTokenizer
    t = time.time()
    hc, ts = dn.read_hf_checkpoint(d)
    cfg, params = dn.hf_qwen3_to_params(hc, ts)
    ours = dn.to_torch_model(cfg, params, consume=True)
    del params
    t_conv = time.time() - t
    tok = dn.DonorTokenizer(os.path.join(d, "tokenizer.json"))
    at = AutoTokenizer.from_pretrained(d)
    ids_all, ours_logits = {}, {}
    for name, text in _TEXTS.items():
        ids_all[name] = tok.encode(text)
        assert ids_all[name] == at(text, add_special_tokens=False)["input_ids"], name
        with torch.no_grad():
            ours_logits[name] = ours(torch.tensor([ids_all[name]]))[0][0]
    del ours  # erst danach transformers laden: nur ein Modell gleichzeitig im Speicher
    hf = AutoModelForCausalLM.from_pretrained(d, dtype=torch.float32, attn_implementation="eager").eval()
    res = {}
    for name, text in _TEXTS.items():
        ids = ids_all[name]
        with torch.no_grad():
            a = ours_logits[name]
            b = hf(torch.tensor([ids]), use_cache=False).logits[0]
        diff = (a - b).abs()
        rel = diff.max().item() / b.abs().max().item()
        top1 = (a.argmax(-1) == b.argmax(-1)).float().mean().item()
        res[name] = {"token": len(ids), "max_abs": diff.max().item(), "mittel_abs": diff.mean().item(),
                     "max_rel": rel, "top1_gleich": top1}
        print(f"  {name:4s}: {len(ids):3d} Token, max |Δ| = {diff.max().item():.2e}, mittel |Δ| = "
              f"{diff.mean().item():.2e}, relativ {rel:.2e}, Top-1 gleich {100 * top1:.0f} %")
        assert rel < 1e-3 and top1 == 1.0, res[name]
    _STATE["logits"] = res
    _save_results()
    _STATE.setdefault("zeiten", {})["umwandeln_0.6b"] = t_conv
    del hf


def _repo_text(paths, limit):
    parts = []
    for p in paths:
        if os.path.exists(p):
            with open(p, encoding="utf-8") as f:
                parts.append(f.read())
    text = "\n\n".join(parts)
    if len(text) <= limit:
        return text
    cut = text.rfind("\n", 0, limit)
    return text[:cut + 1 if cut > limit // 2 else limit]


def _english_text(limit):
    """Englischer Text: fineweb-edu (Dokumente aus shard_00001; nicht im Tokenizer-Training)."""
    cache = os.path.join(DONOR_BASE, "texte", "en_fineweb_edu.txt")
    if not os.path.exists(cache):
        os.makedirs(os.path.dirname(cache), exist_ok=True)
        pq_dir = os.path.join(DONOR_BASE, "fineweb-edu")
        os.makedirs(pq_dir, exist_ok=True)
        pq_path = os.path.join(pq_dir, "shard_00001.parquet")
        try:
            if not os.path.exists(pq_path):
                dn._download_file(EN_URL, pq_path)
            import pyarrow.parquet as pq
            col = pq.ParquetFile(pq_path).read_row_group(0, columns=["text"]).column("text").to_pylist()
        except Exception as e:
            print(f"  englischer Text nicht ladbar ({e}); nehme LICENSE des Spenders")
            return _repo_text([os.path.join(_donor_dir(), "LICENSE")], limit), "LICENSE (Apache-2.0)"
        docs, n = [], 0
        for doc in col:
            if n > 3 * limit:
                break
            docs.append(doc.strip())
            n += len(docs[-1])
        with open(cache, "w", encoding="utf-8") as f:
            f.write("\n\n".join(docs))
    with open(cache, encoding="utf-8") as f:
        full = f.read()
    return full, "fineweb-edu shard_00001"


def _eval_texts():
    if "texte" in _STATE:
        return _STATE["texte"]
    kern = os.path.join(ROOT, "kern")
    de = _repo_text([os.path.join(ROOT, "README.md"), os.path.join(ROOT, "DESIGN.md"),
                     os.path.join(os.path.dirname(ROOT), "docs", "research", "lego-friends-heartlake-rush.md")],
                    EVAL_CHARS)
    code = _repo_text([os.path.join(kern, f) for f in ("model_torch.py", "config.py", "generate.py", "optim.py")],
                      EVAL_CHARS)
    en_full, en_src = _english_text(EVAL_CHARS)
    cut = en_full.rfind("\n", 0, EVAL_CHARS)
    en = en_full[:cut + 1 if cut > EVAL_CHARS // 2 else EVAL_CHARS]
    calib = {"EN": en_full[len(en):len(en) + 16000],
             "DE": _repo_text([os.path.join(kern, "identity.py")], 12000),
             "Code": _repo_text([os.path.join(kern, "export.py")], 12000)}
    _STATE["texte"] = ({"DE": de, "EN": en, "Code": code}, calib, en_src)
    return _STATE["texte"]


def _bpb_all(model, texts, encode, prefix_id):
    out = {}
    for name, text in texts.items():
        segs = dn.text_segments(text, 4000)
        toks = [encode(s) for s in segs]
        out[name] = dn.bits_per_byte(model, toks, sum(len(s.encode("utf-8")) for s in segs), prefix_id)
    return out


def _greedy(model, encode, decode, prompts, n=24):
    res = {}
    for name, p in prompts.items():
        ids = generate(model, encode(p), max_new_tokens=n, temperature=0.0, repetition_penalty=1.0)
        res[name] = (decode(ids), ids)
    return res


_PROMPTS = {"DE": "Die Hauptstadt von Deutschland ist", "EN": "The capital of France is",
            "Code": "def fibonacci(n):\n    \"\"\"Return the n-th Fibonacci number.\"\"\"\n"}


def _sensible(text, ids):
    """Grobe Prüfung: überwiegend Buchstaben/Leerraum/Zeichen, nicht nur ein Token wiederholt."""
    if not text.strip() or len(set(ids)) < 3:
        return False
    ok = sum(ch.isalnum() or ch.isspace() or ch in ".,;:!?()[]{}'\"-_=+*/<>#%&|`~\\" for ch in text)
    return ok / len(text) > 0.8 and "\ufffd" not in text


def _variant(base, cfg, keep=None, embed=None, head=None):
    """KernModel, das Schichten (und ohne embed/head auch Embedding/Kopf) mit ``base`` teilt.
    Spart Speicher: keine Kopien der Schichtgewichte je Variante."""
    import dataclasses
    keep = list(range(cfg.n_layers)) if keep is None else list(keep)
    vocab = cfg.vocab_size if embed is None else embed.shape[0]
    vcfg = dataclasses.replace(cfg, n_layers=len(keep), vocab_size=vocab, tie_embeddings=False)
    with torch.device("meta"):
        m = KernModel(vcfg)
    m.layers = torch.nn.ModuleList([base.layers[i] for i in keep])
    m.final_norm = base.final_norm
    if embed is None:
        m.embed, m.lm_head = base.embed, base.lm_head
    else:
        m.embed = torch.nn.Embedding.from_pretrained(torch.from_numpy(embed), freeze=True)
        m.lm_head = torch.nn.Linear(cfg.d_model, vocab, bias=False, device="meta")
        m.lm_head.weight = torch.nn.Parameter(torch.from_numpy(np.ascontiguousarray(head.T)), requires_grad=False)
    return m.eval()


def _helper_dir():
    """Hilfsmodell für OMP (eigenes Modell mit unserem Tokenizer) oder None."""
    ok = all(os.path.exists(os.path.join(HELPER_DIR, f)) for f in ("config.json", "params.npz", "tokenizer.json"))
    return HELPER_DIR if ok else None


def _save_results():
    """Zwischenergebnisse sichern (falls ein späterer Schritt abbricht). Die Datei wird mit
    früheren Läufen zusammengeführt (je Spender-Repo und Schlüssel), nicht überschrieben."""
    keys = ("logits", "auswahl", "transplant", "bpb", "greedy", "cli", "zeiten")
    path = os.path.join(DONOR_BASE, "ergebnisse_test_donor.json")
    try:
        os.makedirs(DONOR_BASE, exist_ok=True)
        data = {}
        if os.path.exists(path):
            try:
                with open(path, encoding="utf-8") as f:
                    data = json.load(f)
            except (OSError, ValueError):
                data = {}
            if not isinstance(data, dict):
                data = {}
        mine = data.setdefault(DONOR_REPO, {})
        for k in keys:
            if k not in _STATE:
                continue
            v = json.loads(json.dumps(_STATE[k], ensure_ascii=False, default=str))
            if isinstance(v, dict) and isinstance(mine.get(k), dict):
                mine[k].update(v)
            else:
                mine[k] = v
        mine["stand"] = time.strftime("%Y-%m-%d %H:%M:%S")
        tmp = path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=1)
        os.replace(tmp, path)
    except OSError:
        pass


def test_save_results_merge():
    """Die Ergebnisdatei wird zusammengeführt, nicht überschrieben."""
    global DONOR_BASE
    old_base, old_state = DONOR_BASE, dict(_STATE)
    DONOR_BASE = _tmpdir("ergebnisse")
    try:
        path = os.path.join(DONOR_BASE, "ergebnisse_test_donor.json")
        with open(path, "w", encoding="utf-8") as f:
            json.dump({"anderes/repo": {"bpb": {"x": 1}}, DONOR_REPO: {"bpb": {"alt": {"DE": 1.0}}, "logits": 5}}, f)
        _STATE.clear()
        _STATE.update({"bpb": {"neu": {"DE": 2.0}}, "zeiten": {"a": 1.0}})
        _save_results()
        data = json.load(open(path, encoding="utf-8"))
        assert data["anderes/repo"] == {"bpb": {"x": 1}}, data
        mine = data[DONOR_REPO]
        assert mine["bpb"] == {"alt": {"DE": 1.0}, "neu": {"DE": 2.0}} and mine["logits"] == 5 and "stand" in mine
        with open(path, "w") as f:
            f.write("{kaputt")
        _save_results()  # kaputte Datei: neu anlegen statt abbrechen
        assert json.load(open(path, encoding="utf-8"))[DONOR_REPO]["zeiten"] == {"a": 1.0}
    finally:
        DONOR_BASE = old_base
        _STATE.clear()
        _STATE.update(old_state)


_LABELS = {"a": "(a) original (Qwen-Tokenizer)", "b": "(b) Mittelwert-Transplantation",
           "b-omp": "(b-omp) OMP-Transplantation", "d": "(d) OMP + 4 Schichten entfernt (Block)",
           "d-mean": "(d-mean) Mittelwert + 4 entfernt (Block)", "e": "(e) OMP + 2 Schichten entfernt (Block)"}


def test_qwen3_06b_cli_omp():
    """3) Kompletter CLI-Lauf (--method omp --select block --keep 24); Ergebnis mit load_model laden, Text erzeugen."""
    d, helper = _donor_dir(), _helper_dir()
    if d is None or helper is None:
        return _skip("Spender oder Hilfsmodell (KERN_DONOR_HELPER) nicht verfügbar")
    times = _STATE.setdefault("zeiten", {})
    _, calib, _ = _eval_texts()
    cdir = _tmpdir("cli06b_calib")
    files = []
    for name, text in calib.items():
        files.append(os.path.join(cdir, f"calib_{name}.txt"))
        with open(files[-1], "w", encoding="utf-8", newline="") as f:
            f.write(text)
    out = os.path.join(_tmpdir("cli06b_out"), "model")
    t = time.time()
    # eigener Prozess (wie auf Kaggle: python -m kern.donor ...); hält den Speicher dieses Tests heraus
    cmd = [sys.executable, "-m", "kern.donor", "--repo", DONOR_REPO, "--download", d, "--no-download",
           "--keep", "24", "--select", "block", "--method", "omp", "--omp-helper", helper, "--omp-k", "64",
           "--omp-gram-gb", OMP_GRAM_GB, "--calib-texts", *files, "--calib-max-tokens", "12000",
           "--tokenizer", OUR_TOKENIZER, "--out", out]
    print("  " + " ".join(cmd[1:]), flush=True)
    rc = subprocess.run(cmd, cwd=ROOT).returncode
    times["cli_0.6b"] = time.time() - t
    assert rc == 0, rc
    rep = json.load(open(os.path.join(out, "donor_report.json"), encoding="utf-8"))
    gone = rep["schichten_entfernt"]
    assert rep["ergebnis"]["n_layers"] == 24 and gone == list(range(gone[0], gone[0] + 4)), rep["schichten_entfernt"]
    st = rep["transplantation"]
    assert st["verfahren"] == "omp" and st["omp"] > 10000, st
    assert sorted(os.listdir(out)) == ["DONOR_LICENSE", "config.json", "donor_report.json", "params.npz",
                                       "tokenizer.json"], os.listdir(out)
    _STATE["cli_out"] = (out, gone)  # der bpb-Test vergleicht Auswahl und Transplantation damit
    if "Base" in DONOR_REPO:
        assert "<|im_start|>" in st["untrainiert"]["sondertoken_untrainiert"], st["untrainiert"]
    t = time.time()
    model, cfg = load_model(out)
    times["laden_0.6b"] = time.time() - t
    ours = Tokenizer.load(OUR_TOKENIZER)
    assert cfg.n_layers == 24 and cfg.max_seq_len == 4096 and cfg.vocab_size == ours.vocab_size
    assert not cfg.tie_embeddings
    t = time.time()
    g = _greedy(model, ours.encode, ours.decode, _PROMPTS, n=32)
    times["greedy_cli"] = time.time() - t
    print(f"  CLI-Lauf: {times['cli_0.6b']:.0f} s (Bericht: {rep['sekunden']}), entfernt {gone}, "
          f"{cfg.num_params() / 1e6:.0f} Mio. Parameter")
    for name in _PROMPTS:
        print(f"   {name:4s}: {_PROMPTS[name][-30:]!r} -> {g[name][0]!r}")
    _STATE["cli"] = {"entfernt": gone, "sekunden": rep["sekunden"], "greedy": {n: g[n][0] for n in g},
                     "parameter": cfg.num_params(), "omp_info": st.get("omp_info")}
    _save_results()
    assert len([n for n in _PROMPTS if _sensible(*g[n])]) >= 2, g


def test_qwen3_06b_transplant_bpb():
    """2) Bits pro Byte: Original, Mittelwert, OMP, OMP mit 4 bzw. 2 entfernten Schichten (Block)."""
    d = _donor_dir()
    if d is None:
        return _skip("Spender nicht verfügbar")
    times = _STATE.setdefault("zeiten", {})
    texts, calib, en_src = _eval_texts()
    print(f"  Texte: DE {len(texts['DE'].encode())} B (README/DESIGN/Recherche), EN {len(texts['EN'].encode())} B "
          f"({en_src}), Code {len(texts['Code'].encode())} B (kern/*.py)")
    dtok = dn.DonorTokenizer(os.path.join(d, "tokenizer.json"))
    ours = Tokenizer.load(OUR_TOKENIZER)
    q_eot, o_eot = dtok.added["<|endoftext|>"], ours.eot_id
    hc, ts = dn.read_hf_checkpoint(d)
    L = dn.hf_qwen3_config(hc).n_layers
    rows = _STATE["bpb"] = {}
    greedy = {}

    def run(key, model, encode, decode, prefix):
        label = _LABELS[key]
        t1 = time.time()
        rows[label] = _bpb_all(model, texts, encode, prefix)
        times[f"bpb {key}"] = time.time() - t1
        r = rows[label]
        print(f"   {label}: " + ", ".join(f"{n} {r[n]['bpb']:.3f}" for n in texts) + f" ({time.time() - t1:.0f} s)",
              flush=True)
        greedy[key] = _greedy(model, encode, decode, _PROMPTS)
        _STATE["greedy"] = {n: {k: g[n][0] for k, g in greedy.items()} for n in _PROMPTS}
        _save_results()

    # Schichtauswahl in einem Durchlauf direkt aus dem Checkpoint: Blöcke mit 4 und 2 Schichten
    t = time.time()
    batches = dn.calib_batches([dtok.encode(v) for v in calib.values()], seq_len=512, max_tokens=12000)
    bi, dists = dn.layer_stats_hf(hc, ts, batches, block_sizes=(4, 2))
    times["schichtauswahl"] = time.time() - t
    keep4, keep2 = dn.choose_block(dists[4], L, 4), dn.choose_block(dists[2], L, 2)
    gone = lambda keep: [i for i in range(L) if i not in keep]
    if "cli_out" in _STATE:  # gleiche Kalibriertexte -> gleiche Auswahl wie im CLI-Lauf (--keep 24)
        assert gone(keep4) == _STATE["cli_out"][1], (gone(keep4), _STATE["cli_out"][1])
    _STATE["auswahl"] = {"bi": bi, "winkel_4": dists[4], "winkel_2": dists[2], "entfernt_4": gone(keep4),
                         "entfernt_2": gone(keep2), "kalibrier_token": int(sum(b.size for b in batches))}
    print(f"  Schichtauswahl ({_STATE['auswahl']['kalibrier_token']} Kalibrier-Token, {times['schichtauswahl']:.0f} s): "
          f"Block 4 -> entfernt {gone(keep4)}, Block 2 -> entfernt {gone(keep2)}")
    print("   Winkel h_l -> h_l+4: " + " ".join(f"{i}:{v:.3f}" for i, v in enumerate(dists[4])), flush=True)

    # Transplantationen zuerst (OMP braucht kurz Platz für die Gram-Matrix), dann das torch-Modell
    full = dn.hf_qwen3_config(hc)
    E_d, H_d = dn.hf_qwen3_embeddings(hc, ts)  # gebunden: H_d ist eine Ansicht von E_d
    donor = {"embed": E_d, "lm_head": H_d}
    tok_path = os.path.join(d, "tokenizer.json")
    t = time.time()
    pb, _, st_mean = dn.transplant_vocab(donor, full, tok_path, ours, verbose=True)
    times["transplantation mean"] = time.time() - t
    _STATE["transplant"] = {"mean": {k: v for k, v in st_mean.items() if k != "beispiele"}}
    print("  Beispiele gemittelt: " + "; ".join(f"{e['token']!r}={'+'.join(e['teile'])}"
                                                for e in st_mean["beispiele"][:8]))
    # Sondertoken des Base-Modells: außer <|endoftext|> untrainiert (wie Qwen3-4B-Base) -> ersetzt, alle verschieden
    un = st_mean["untrainiert"]["sondertoken_untrainiert"]
    print(f"  untrainierte Sondertoken im Spender ({len(un)}): {', '.join(un)}")
    print("  Sondertoken: " + "; ".join(f"{k}: {v}" for k, v in st_mean["sonder_abbildung"].items()
                                         if not k.startswith("<|reserved")))
    if "Base" in DONOR_REPO:
        for name in ("<|im_start|>", "<|im_end|>", "<tool_call>", "</tool_call>"):
            assert name in un, (name, un)
        assert "<|endoftext|>" not in un and st_mean["sonder"] == 1, st_mean["sonder_abbildung"]
    sp = [ours.special(n) for n in ours.special_tokens]
    assert _all_distinct(pb["embed"][sp]) and _all_distinct(pb["lm_head"][:, sp].T)
    assert np.array_equal(pb["embed"][ours.eot_id], E_d[q_eot])
    for name in ("<|im_start|>", "<|im_end|>"):
        j = dtok.added[name]
        if j in [dtok.added[x] for x in un]:
            assert not np.allclose(pb["embed"][ours.special(name)], E_d[j], atol=1e-3)
    helper = _helper_dir()
    po = None
    if helper:
        E_h, H_h, hinfo = dn.load_helper(helper, ours)
        t = time.time()
        po, _, st_omp = dn.transplant_vocab(donor, full, tok_path, ours, method="omp", helper=(E_h, H_h),
                                            omp_gram_gb=float(OMP_GRAM_GB), verbose=True)
        times["transplantation omp"] = time.time() - t
        del E_h, H_h
        _STATE["transplant"]["omp"] = {k: v for k, v in st_omp.items() if k != "beispiele"}
        _STATE["transplant"]["hilfsmodell"] = hinfo
        assert np.array_equal(po["embed"][sp], pb["embed"][sp])  # Sondertoken wie bei mean
        if "cli_out" in _STATE:  # der CLI-Lauf (eigener Prozess) hat genau dieselbe Transplantation erzeugt
            z = np.load(os.path.join(_STATE["cli_out"][0], "params.npz"))
            assert np.array_equal(z["embed"], po["embed"]) and np.array_equal(z["lm_head"], po["lm_head"])
            del z
        assert st_omp["omp"] > 0.9 * st_mean["gemittelt"], (st_omp["omp"], st_mean["gemittelt"])
    else:
        print(f"  Hinweis: kein Hilfsmodell in {HELPER_DIR} (KERN_DONOR_HELPER) – OMP-Zeilen übersprungen")
    _save_results()
    del donor, H_d

    # Ein torch-Modell mit allen Schichten; alle Varianten teilen dessen Schichten (gebundener Spender:
    # Kopf = Embeddings, keine zweite Kopie).
    t = time.time()
    cfg, params = dn.hf_qwen3_to_params(hc, ts, embeddings=False)
    params["embed"] = E_d
    tied = bool(hc.get("tie_word_embeddings", False))
    if not tied:
        params["lm_head"] = dn.hf_qwen3_embeddings(hc, ts)[1]
    base = dn.to_torch_model(dataclasses.replace(cfg, tie_embeddings=tied), params, consume=True)
    del params, E_d
    times["umwandeln_0.6b"] = time.time() - t
    run("a", base, dtok.encode, dtok.decode, q_eot)
    run("b", _variant(base, cfg, embed=pb["embed"], head=pb["lm_head"]), ours.encode, ours.decode, o_eot)
    if po is not None:
        run("b-omp", _variant(base, cfg, embed=po["embed"], head=po["lm_head"]), ours.encode, ours.decode, o_eot)
        run("d", _variant(base, cfg, keep4, embed=po["embed"], head=po["lm_head"]), ours.encode, ours.decode, o_eot)
    run("d-mean", _variant(base, cfg, keep4, embed=pb["embed"], head=pb["lm_head"]), ours.encode, ours.decode, o_eot)
    if po is not None:
        run("e", _variant(base, cfg, keep2, embed=po["embed"], head=po["lm_head"]), ours.encode, ours.decode, o_eot)
    del base

    _print_table(rows)
    print("  Greedy-Fortsetzungen:")
    for name in _PROMPTS:
        for key, g in greedy.items():
            print(f"   {name:4s} ({key}): {_PROMPTS[name][-30:]!r} -> {g[name][0]!r}")
    _save_results()

    # Prüfungen (Gleichverteilung über das Vokabular entspräche ~4-5 bpb)
    mean = lambda key: float(np.mean([rows[_LABELS[key]][n]["bpb"] for n in texts]))
    a, b = rows[_LABELS["a"]], rows[_LABELS["b"]]
    for name in texts:
        assert a[name]["bpb"] < 2.0, (name, a[name])  # Original ist ein gutes Modell
        assert b[name]["bpb"] < a[name]["bpb"] + 1.0, (name, a[name], b[name])  # Transplantation kostet < 1 bpb
    assert mean("b") < 2.0, b
    assert mean("d-mean") < 4.0
    sensible = [n for n in _PROMPTS if _sensible(*greedy["b"][n])]
    assert len(sensible) >= 2, greedy["b"]
    assert "Berlin" in greedy["b"]["DE"][0] or "Paris" in greedy["b"]["EN"][0], greedy["b"]
    assert st_mean["exakt"] / st_mean["regulaer"] > 0.5, st_mean
    if po is not None:
        print(f"  Mittel bpb: Mittelwert {mean('b'):.3f} -> OMP {mean('b-omp'):.3f}; 4 entfernt: Mittelwert "
              f"{mean('d-mean'):.3f} -> OMP {mean('d'):.3f}; OMP mit 2 entfernt {mean('e'):.3f}")
        assert mean("b-omp") < mean("b"), (mean("b-omp"), mean("b"))  # OMP ist besser als der Mittelwert
        assert mean("d") < mean("d-mean") + 0.05 and mean("e") < mean("d"), (mean("d"), mean("d-mean"), mean("e"))
        assert len([n for n in _PROMPTS if _sensible(*greedy["b-omp"][n])]) >= 2, greedy["b-omp"]


def _print_table(rows):
    names = ["DE", "EN", "Code"]
    print("  Bits pro Byte (kleiner = besser):")
    print(f"   {'Variante':46s} " + " ".join(f"{n:>7s}" for n in names) + "   Mittel   Byte/Token (DE/EN/Code)")
    for label, r in rows.items():
        vals = [r[n]["bpb"] for n in names]
        bpt = "/".join(f"{r[n]['bytes_je_token']:.2f}" for n in names)
        print(f"   {label:46s} " + " ".join(f"{v:7.3f}" for v in vals) + f"  {np.mean(vals):7.3f}   {bpt}")


if __name__ == "__main__":
    t0 = time.time()
    failed = 0
    try:
        for name, fn in list(globals().items()):
            if name.startswith("test_") and callable(fn):
                print(f"[{name}]", flush=True)
                t1 = time.time()
                try:
                    fn()
                    print(f"ok {name} ({time.time() - t1:.1f} s)", flush=True)
                except Exception:  # alle Tests laufen lassen, Fehler am Ende zählen
                    failed += 1
                    import traceback
                    traceback.print_exc()
                    print(f"FEHLER {name}", flush=True)
    finally:
        _cleanup()
    if "bpb" in _STATE:
        print("\nZusammenfassung")
        _print_table(_STATE["bpb"])
    if _STATE.get("zeiten"):
        print("  Laufzeiten: " + ", ".join(f"{k} {v:.0f} s" for k, v in _STATE["zeiten"].items()))
    print(f"{'Alle Tests bestanden' if not failed else f'{failed} Test(s) fehlgeschlagen'} "
          f"({time.time() - t0:.0f} s)")
    sys.exit(1 if failed else 0)
