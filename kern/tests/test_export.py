"""Tests für kern/export.py: Hugging-Face-, GGUF- und Ollama-Export.

Ausführen:  python tests/test_export.py   (oder mit pytest)

Geprüft wird gegen die echten Werkzeuge, sofern vorhanden:
* transformers (Qwen3ForCausalLM + AutoTokenizer): Logits, Tokenisierung, Chat-Vorlage
* llama.cpp (llama-tokenize, llama-completion, llama-quantize): Token-IDs und Greedy-Generierung
* Go (text/template): die Ollama-Vorlage im Modelfile
Fehlt ein Werkzeug, wird der jeweilige Teil mit Hinweis übersprungen und die Dateien
werden nur strukturell geprüft.

Umgebungsvariablen: KERN_TEST_TOKENIZER (Pfad zu einer Kern-tokenizer.json),
KERN_TEST_TMP (Basis für temporäre Dateien), KERN_TEST_KEEP=1 (Dateien behalten).
"""
import atexit
import base64
import io
import json
import os
import random
import re
import shutil
import struct
import subprocess
import sys
import tempfile
import zipfile
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

import numpy as np  # noqa: E402
import torch  # noqa: E402

from kern import export as ex  # noqa: E402
from kern.config import PRESETS, ModelConfig, save_json  # noqa: E402
from kern.generate import generate  # noqa: E402
from kern.model_torch import KernModel, jax_to_torch_state, load_model, torch_to_jax_params  # noqa: E402
from kern.tokenizer import Tokenizer, train_tokenizer  # noqa: E402

_DEV_SCRATCH = "/tmp/claude-0/s/766768518341/scratchpad"  # Entwicklungsumgebung (nur Rückfall)

TOKENIZER_CANDIDATES = [
    os.environ.get("KERN_TEST_TOKENIZER", ""),
    os.path.join(_DEV_SCRATCH, "tok4k.json"),
]


def _own_dir(p):
    """True, wenn p ein Verzeichnis ist, das dem aktuellen Benutzer gehört (nicht fremd unter /tmp)."""
    try:
        return os.path.isdir(p) and (not hasattr(os, "getuid") or os.stat(p).st_uid == os.getuid())
    except OSError:
        return False


# llama.cpp und gguf-py der Entwicklungsumgebung nutzen, falls nichts anderes eingestellt ist.
# (kern.export selbst sucht bewusst nicht unter /tmp.) Unterprozesse erben diese Variablen.
if not os.environ.get("KERN_LLAMA_CPP_BIN") and _own_dir(os.path.join(_DEV_SCRATCH, "lcpp-src", "build", "bin")):
    os.environ["KERN_LLAMA_CPP_BIN"] = os.path.join(_DEV_SCRATCH, "lcpp-src", "build", "bin")
if not os.environ.get("KERN_GGUF_PY") and _own_dir(os.path.join(_DEV_SCRATCH, "lcpp-src", "gguf-py")):
    os.environ["KERN_GGUF_PY"] = os.path.join(_DEV_SCRATCH, "lcpp-src", "gguf-py")

_STATE = {}


def _skip(msg):
    """Überspringt einen Test (mit pytest als Skip, sonst als Hinweis)."""
    if "pytest" in sys.modules:
        import pytest
        pytest.skip(msg)
    print(f"  übersprungen: {msg}")


# ============================================================================ Testdaten
_DE = ["Straße", "Grüße", "Äpfel", "Öl", "Übermut", "schön", "größer", "Fußgängerübergänge", "Maß", "Bäckerei",
       "Küche", "Häuser", "Mädchen", "Brötchen", "Weißwurst", "Gemütlichkeit", "Ärger", "übrigens", "Schloß",
       "Donaudampfschifffahrt", "Kern", "Sprachmodell", "lernt", "heute", "Deutsch", "und", "Englisch"]
_EN = ["the", "quick", "brown", "fox", "jumps", "over", "lazy", "dog", "don't", "I'LL", "we're", "they've",
       "she'd", "it's", "Hello", "World", "tokenizer", "model", "THE", "can't", "you'd"]
_NUM = ["1234567", "3.14159", "1e-9", "0x1F", "2026-12-25", "12:30 Uhr", "€ 9,99", "100 %", "-42", "1.000.000",
        "½", "²", "Ⅻ", "٣", "①"]
_CODE = [
    "def f(x):\n    return x**2  # Quadrat",
    "for (int i = 0; i < n; ++i) { sum += a[i]; }",
    "const add = (a, b) => a + b;",
    "fn main() {\n\tprintln!(\"Hallo, Welt!\");\n}",
    "<div class=\"box\">Grüß Gott</div>",
    "{\"name\": \"Kern\", \"version\": 1, \"ok\": true}",
    "SELECT * FROM users WHERE name = 'Jürgen';",
    "if [ -f ~/.bashrc ]; then source ~/.bashrc; fi",
    "print(\"a\\nb\")  # kein echter Zeilenumbruch",
    "x = [i ** 2 for i in range(10) if i % 2 == 0]",
    "    \t  indented_with_mixed_whitespace = None",
    "#include <stdio.h>\r\nint main(void) { return 0; }\r\n",
]
_EMOJI = ["😀", "👍🏽", "👨\u200d👩\u200d👧", "🇩🇪", "❤️", "🚀✨", "🤖", "🎉🎉🎉"]
_SCRIPTS = ["日本語のテキスト", "中文句子", "한국어 문장", "Русский текст", "Ελληνικά", "العربية", "עברית",
            "हिन्दी", "ไทย", "Tiếng Việt", "Ελλάδα", "Ünïcödé"]
_MISC = ["e\u0301 Cafe\u0301", "a\u00a0b", "a\u2003\u3000b", "„Anführungszeichen“", "«Guillemets»", "—", "–",
         "...", "?!", "!!!", "(Klammer)", "[x]", "@user", "#hashtag", "https://example.org/pfad?x=1&y=ä",
         "a\u200bb", "\ufeffBOM", "x\u2028y", "\x1c\x1f", "ſ", "𝔘𝔫𝔦𝔠𝔬𝔡𝔢 𝟙𝟚"]
_SEPS = [" ", " ", " ", "", "\n", "\t", ", ", ". ", "  ", "\n\n", "\r\n", " - "]


def heldout_lines(n=1000, seed=0):
    """Erzeugt n abwechslungsreiche Testzeilen (Deutsch, Englisch, Code, Emojis, Schriften, Leerraum)."""
    rng = random.Random(seed)
    pools = [_DE, _DE, _EN, _NUM, _CODE, _EMOJI, _SCRIPTS, _MISC]
    out = []
    for _ in range(n):
        parts = []
        for _ in range(rng.randint(1, 8)):
            p = rng.choice(rng.choice(pools))
            if rng.random() < 0.15:
                p = p.upper()
            elif rng.random() < 0.1:
                p = p.capitalize()
            parts.append(p)
            parts.append(rng.choice(_SEPS))
        s = "".join(parts)
        if rng.random() < 0.2:
            s = " " * rng.randint(1, 3) + s
        if rng.random() < 0.3:
            s = s.rstrip()
        out.append(s)
    return out


SAMPLE_STRINGS = [
    "Grüße aus Köln! Die Straße ist schön.",
    "Über den Wolken muss die Freiheit wohl grenzenlos sein.",
    "Fußgängerübergänge sind größer als gedacht – oder?",
    "I'll be there, don't worry. WE'RE READY!",
    "def f(x):\n    return x**2  # Quadrat\n",
    "for (int i = 0; i < 10; ++i) {\n\tprintf(\"%d\\n\", i);\n}",
    "Emojis: 😀 👍🏽 👨\u200d👩\u200d👧 🇩🇪 ❤️",
    "日本語, 中文, 한국어, Русский, العربية",
    "Zahlen: 1234567, 3.14159, 2026-12-25, € 9,99",
    "   führende Leerzeichen und am Ende   ",
    "Zeilen\n\n\nmit\r\nWindows-Umbrüchen\r\n",
    "e\u0301 (NFD) und é (NFC)",
    "",
    " ",
    "\n",
]

CONVERSATIONS = [
    [{"role": "user", "content": "Hallo Kern, wie geht's? 😀"}],
    [{"role": "system", "content": "Du bist ein hilfreicher Assistent."},
     {"role": "user", "content": "Schreibe eine Python-Funktion, die Primzahlen prüft."}],
    [{"role": "user", "content": "Was ist 2+2?"}, {"role": "assistant", "content": "2+2 = 4."},
     {"role": "user", "content": "Und auf Englisch? Größer als drei?"}],
    [{"role": "system", "content": "Antworte kurz."}, {"role": "user", "content": "def f(x):\n    return x"},
     {"role": "assistant", "content": "Die Funktion gibt x zurück. ✅"}],
    # Inhalte, die mit Leerraum/Zeilenumbrüchen beginnen oder enden: render_chat muss den Text
    # zwischen zwei Spezialtoken am Stück kodieren wie HF, llama.cpp und Ollama.
    [{"role": "system", "content": "\nSei kurz."}, {"role": "user", "content": "\n\nHallo\n"},
     {"role": "assistant", "content": "  Hi!\n\n"}, {"role": "user", "content": "\tWie geht's?\r\n"}],
]


# ============================================================================ Aufbau
def _tmp_root():
    if "tmp" not in _STATE:
        base = os.environ.get("KERN_TEST_TMP") or None
        d = tempfile.mkdtemp(prefix="kern_export_test_", dir=base)
        _STATE["tmp"] = d
        if not os.environ.get("KERN_TEST_KEEP"):
            atexit.register(shutil.rmtree, d, True)
    return _STATE["tmp"]


def _tokenizer_path():
    if "tok_path" in _STATE:
        return _STATE["tok_path"]
    for p in TOKENIZER_CANDIDATES:
        if p and os.path.exists(p):
            _STATE["tok_path"] = p
            return p
    # Rückfall: kleinen Tokenizer selbst trainieren (Sekunden)
    texts = heldout_lines(3000, seed=123) + SAMPLE_STRINGS * 20
    tok = train_tokenizer(texts, PRESETS["test"].vocab_size, workers=1, verbose=False)
    p = os.path.join(_tmp_root(), "tok_trained.json")
    tok.save(p)
    _STATE["tok_path"] = p
    return p


def _tok():
    if "tok" not in _STATE:
        _STATE["tok"] = Tokenizer.load(_tokenizer_path())
    return _STATE["tok"]


def make_model_dir(name, tie=False, pad_vocab=0, seed=0, tok_path=None, **cfg_extra):
    """Zufälliges Modell der Größe "test" als Modellverzeichnis (config.json, params.npz, tokenizer.json).

    Die Gewichte sind bewusst "spitz" skaliert (große Logit-Abstände), damit Greedy-Vergleiche
    zwischen Implementierungen nicht an Rundungsrauschen scheitern. Normgewichte werden zufällig
    gestört, damit vertauschte Normen auffallen. tok_path: anderer Tokenizer als der Standard,
    cfg_extra: weitere Felder der Modellkonfiguration.
    """
    key = (name, tie, pad_vocab, seed, tok_path, tuple(sorted(cfg_extra.items())))
    if key in _STATE:
        return _STATE[key]
    tok = Tokenizer.load(tok_path) if tok_path else _tok()
    cfg = ModelConfig.from_dict({**PRESETS["test"].to_dict(), "vocab_size": tok.vocab_size + pad_vocab,
                                 "tie_embeddings": tie, "init_std": 0.1, "embed_std": 0.15 if tie else 0.5,
                                 "head_std": 1.0, **cfg_extra})
    m = KernModel(cfg)
    m.init_weights(seed)
    g = torch.Generator().manual_seed(seed + 99)
    with torch.no_grad():
        for n, p in m.named_parameters():
            if n.endswith("norm.weight"):
                p.mul_(1.0 + 0.2 * torch.randn(p.shape, generator=g))
        # Auffüll-Zeilen (ohne Token-Text) wie in einem trainierten Modell nie vorhersagen
        m.embed.weight[tok.vocab_size:] = 0.0
        if m.lm_head is not None:
            m.lm_head.weight[tok.vocab_size:] = 0.0
    d = os.path.join(_tmp_root(), name)
    os.makedirs(d, exist_ok=True)
    np.savez(os.path.join(d, "params.npz"), **torch_to_jax_params(m.state_dict(), cfg))
    save_json(cfg.to_dict(), os.path.join(d, "config.json"))
    shutil.copy(tok_path or _tokenizer_path(), os.path.join(d, "tokenizer.json"))
    _STATE[key] = d
    return d


def _model_variants():
    # m_wide wie Aqua 2.0: Köpfe zusammen breiter als d_model (32 x 128 bei 2560), eigene FFN-Breite, theta 1e6
    return [make_model_dir("m_untied"), make_model_dir("m_tied_pad", tie=True, pad_vocab=64, seed=1),
            make_model_dir("m_wide", seed=2, n_heads=8, n_kv_heads=2, head_dim=32, ffn_dim=224,
                           max_seq_len=4096, rope_theta=1e6)]


def _hf_dir(model_dir, dtype):
    key = ("hf", model_dir, dtype)
    if key not in _STATE:
        _STATE[key] = ex.export_hf(model_dir, os.path.join(model_dir + "_hf_" + dtype), dtype=dtype, verbose=False)
    return _STATE[key]


def _gguf_file(model_dir, outtype):
    key = ("gguf", model_dir, outtype)
    if key not in _STATE:
        _STATE[key] = ex.export_gguf(model_dir, os.path.join(model_dir + "_gguf", f"kern-{outtype}.gguf"), outtype,
                                     verbose=False)
    return _STATE[key]


def _transformers():
    try:
        import transformers  # noqa: F401
        return transformers
    except ImportError:
        return None


def _gguf_mod():
    try:
        return ex._import_gguf()
    except ImportError:
        return None


# ============================================================================ Hugging Face
def test_hf_files_structure():
    md = make_model_dir("m_untied")
    out = _hf_dir(md, "bfloat16")
    tok = _tok()
    for f in ("config.json", "model.safetensors", "tokenizer.json", "tokenizer_config.json",
              "generation_config.json", "README.md"):
        assert os.path.exists(os.path.join(out, f)), f
    with open(os.path.join(out, "config.json"), encoding="utf-8") as f:
        c = json.load(f)
    cfg = ModelConfig.from_dict(json.load(open(os.path.join(md, "config.json"))))
    assert c["architectures"] == ["Qwen3ForCausalLM"] and c["model_type"] == "qwen3"
    assert c["hidden_size"] == cfg.d_model and c["intermediate_size"] == cfg.ffn_dim
    assert c["num_hidden_layers"] == cfg.n_layers and c["num_attention_heads"] == cfg.n_heads
    assert c["num_key_value_heads"] == cfg.n_kv_heads and c["head_dim"] == cfg.head_dim
    assert c["max_position_embeddings"] == cfg.max_seq_len and c["rope_theta"] == cfg.rope_theta
    assert c["rms_norm_eps"] == cfg.norm_eps and c["vocab_size"] == cfg.vocab_size
    assert c["tie_word_embeddings"] is False and c["hidden_act"] == "silu" and c["attention_bias"] is False
    assert c["eos_token_id"] == tok.im_end_id and c["pad_token_id"] == tok.pad_id and c["bos_token_id"] is None
    assert c["torch_dtype"] == "bfloat16"

    tj = json.load(open(os.path.join(out, "tokenizer.json"), encoding="utf-8"))
    assert tj["model"]["type"] == "BPE" and tj["model"]["byte_fallback"] is False
    assert tj["model"]["ignore_merges"] is False and tj["normalizer"] is None
    assert len(tj["model"]["vocab"]) == tok.n_regular
    assert tj["model"]["merges"] == tok.merge_strings()  # Test-Tokenizer hat keine doppelten Paare
    pre = tj["pre_tokenizer"]["pretokenizers"]
    assert pre[0]["type"] == "Split" and pre[0]["pattern"]["Regex"] == tok.pattern
    assert pre[0]["behavior"] == "Isolated" and pre[0]["invert"] is False
    assert pre[1] == {"type": "ByteLevel", "add_prefix_space": False, "trim_offsets": True, "use_regex": False}
    assert tj["decoder"]["type"] == "ByteLevel"
    assert [a["content"] for a in tj["added_tokens"]] == tok.special_tokens
    assert all(a["special"] for a in tj["added_tokens"])
    assert [a["id"] for a in tj["added_tokens"]] == [tok.special_to_id[s] for s in tok.special_tokens]

    tc = json.load(open(os.path.join(out, "tokenizer_config.json"), encoding="utf-8"))
    assert tc["tokenizer_class"] == "PreTrainedTokenizerFast" and tc["chat_template"] == ex.CHATML_TEMPLATE
    assert tc["eos_token"] == "<|im_end|>" and tc["pad_token"] == "<|pad|>" and tc["bos_token"] is None
    assert tc["model_max_length"] == cfg.max_seq_len
    gc = json.load(open(os.path.join(out, "generation_config.json"), encoding="utf-8"))
    assert tok.im_end_id in gc["eos_token_id"] and tok.eot_id in gc["eos_token_id"]
    assert gc["repetition_penalty"] == 1.0 and gc["max_new_tokens"] == 1024

    readme = open(os.path.join(out, "README.md"), encoding="utf-8").read()
    assert readme.count("\n# Aqua 2.0\n") == 1 and "Technische Daten" in readme and "- aqua-2.0\n" in readme
    assert f"{cfg.num_params():,}".replace(",", ".") in readme
    assert "ollama create aqua-2.0 -f Modelfile" in readme and "aqua-2.0-q8_0.gguf" in readme
    # keine Behauptungen über die Herkunft der Gewichte; ohne Hinweistext kein Abschnitt "Lizenz und Herkunft"
    assert not re.search(r"(?i)von grund auf|from-scratch|komplett eigen|selbst trainiert|stammen \*\*nicht", readme)
    assert "Lizenz und Herkunft" not in readme and not os.path.exists(os.path.join(out, "NOTICE"))

    # Gewichte: HF-Namen, bf16, Werte = Original (gerundet)
    from kern.safetensors_io import load_safetensors
    st = load_safetensors(os.path.join(out, "model.safetensors"))
    names = {"model.embed_tokens.weight", "model.norm.weight", "lm_head.weight"}
    for i in range(cfg.n_layers):
        p = f"model.layers.{i}."
        names |= {p + "input_layernorm.weight", p + "post_attention_layernorm.weight",
                  p + "self_attn.q_norm.weight", p + "self_attn.k_norm.weight"}
        names |= {p + f"self_attn.{k}_proj.weight" for k in "qkvo"}
        names |= {p + f"mlp.{k}_proj.weight" for k in ("gate", "up", "down")}
    assert set(st) == names, set(st) ^ names
    with open(os.path.join(out, "model.safetensors"), "rb") as f:
        n = int.from_bytes(f.read(8), "little")
        header = json.loads(f.read(n))
    assert header["__metadata__"]["format"] == "pt"
    assert {v["dtype"] for k, v in header.items() if k != "__metadata__"} == {"BF16"}
    src = ex.load_source(md)
    q = st["model.layers.0.self_attn.q_proj.weight"]
    assert q.shape == (cfg.q_dim, cfg.d_model)
    assert np.allclose(q, src.weights["layers.0.wq.weight"], rtol=1e-2, atol=1e-3)

    # Rendering der Jinja-Vorlage (ohne transformers) = render_chat
    try:
        import jinja2
    except ImportError:
        return
    t = jinja2.Environment().from_string(ex.CHATML_TEMPLATE)
    for conv in CONVERSATIONS:
        for gp in (True, False):
            assert t.render(messages=conv, add_generation_prompt=gp) == tok.decode(tok.render_chat(conv, gp))


def test_hf_tied_has_no_lm_head():
    md = make_model_dir("m_tied_pad", tie=True, pad_vocab=64, seed=1)
    out = _hf_dir(md, "float32")
    from kern.safetensors_io import load_safetensors
    st = load_safetensors(os.path.join(out, "model.safetensors"))
    assert "lm_head.weight" not in st
    c = json.load(open(os.path.join(out, "config.json")))
    assert c["tie_word_embeddings"] is True and c["vocab_size"] == _tok().vocab_size + 64
    assert st["model.embed_tokens.weight"].shape == (_tok().vocab_size + 64, 64)


def test_hf_transformers_logits_and_generate():
    tf = _transformers()
    if tf is None:
        return _skip("transformers nicht installiert – nur strukturelle Prüfung (test_hf_files_structure)")
    from transformers import AutoModelForCausalLM
    torch.manual_seed(0)
    for md in _model_variants():
        km, cfg = load_model(md)
        hm = AutoModelForCausalLM.from_pretrained(_hf_dir(md, "float32"), dtype=torch.float32).eval()
        assert type(hm).__name__ == "Qwen3ForCausalLM"
        x = torch.randint(0, _tok().vocab_size, (2, 48), generator=torch.Generator().manual_seed(1))
        with torch.no_grad():
            a = hm(x).logits.float()
            b = km(x)[0].float()
        rel = float((a - b).abs().max() / b.abs().max())
        print(f"  {os.path.basename(md)}: HF-fp32 vs. Kern relativer Fehler {rel:.2e}")
        assert rel < 1e-4, rel
        # Greedy-Generierung identisch
        tok = _tok()
        ids = tok.render_chat(CONVERSATIONS[0])
        ours = generate(km, ids, max_new_tokens=12, temperature=0, repetition_penalty=1.0,
                        stop_ids={tok.im_end_id, tok.eot_id})
        with torch.no_grad():
            g = hm.generate(torch.tensor([ids]), max_new_tokens=len(ours), do_sample=False,
                            eos_token_id=[tok.im_end_id, tok.eot_id], pad_token_id=tok.pad_id)
        theirs = g[0, len(ids):].tolist()
        assert theirs[:len(ours)] == ours, (theirs, ours)
        # bf16-Export lädt und liegt nahe
        hb = AutoModelForCausalLM.from_pretrained(_hf_dir(md, "bfloat16"), dtype=torch.float32).eval()
        with torch.no_grad():
            c = hb(x).logits.float()
        relb = float((c - b).abs().max() / b.abs().max())
        print(f"  {os.path.basename(md)}: HF-bf16 vs. Kern relativer Fehler {relb:.2e}")
        assert relb < 5e-2, relb


def test_hf_tokenizer_parity():
    tok = _tok()
    out = _hf_dir(make_model_dir("m_untied"), "bfloat16")
    lines = heldout_lines(1000)
    # 1) tokenizers-Bibliothek direkt (Rust), unabhängig von transformers
    try:
        from tokenizers import Tokenizer as HFTok
    except ImportError:
        HFTok = None
    if HFTok is not None:
        ht = HFTok.from_file(os.path.join(out, "tokenizer.json"))
        bad = 0
        for s in SAMPLE_STRINGS + lines:
            ours = tok.encode(s)
            theirs = ht.encode(s, add_special_tokens=False).ids
            if ours != theirs:
                bad += 1
                if bad <= 3:
                    print("  Abweichung:", repr(s), ours[:20], theirs[:20])
            assert ht.decode(ours, skip_special_tokens=False) == tok.decode(ours), repr(s)
        print(f"  tokenizers: {len(SAMPLE_STRINGS) + len(lines)} Texte, {bad} Abweichungen")
        assert bad == 0
    tf = _transformers()
    if tf is None:
        return _skip("transformers nicht installiert – AutoTokenizer/apply_chat_template nicht geprüft")
    from transformers import AutoTokenizer
    at = AutoTokenizer.from_pretrained(out)
    assert at.eos_token == "<|im_end|>" and at.eos_token_id == tok.im_end_id
    assert at.pad_token_id == tok.pad_id and at.bos_token is None
    batch = at(lines, add_special_tokens=False)["input_ids"]
    assert all(list(b) == tok.encode(s) for b, s in zip(batch, lines))
    for s in SAMPLE_STRINGS:
        assert at(s, add_special_tokens=False)["input_ids"] == tok.encode(s), repr(s)
        assert at.decode(tok.encode(s)) == s, repr(s)
    for conv in CONVERSATIONS:
        for gp in (True, False):
            text = at.apply_chat_template(conv, add_generation_prompt=gp, tokenize=False)
            assert text == tok.decode(tok.render_chat(conv, gp)), repr(text)
            r = at.apply_chat_template(conv, add_generation_prompt=gp, tokenize=True)
            ids = r["input_ids"] if hasattr(r, "keys") else r
            assert list(ids) == tok.render_chat(conv, gp), conv
    # Spezialtoken werden beim Dekodieren übersprungen
    ids = tok.render_chat(CONVERSATIONS[1])
    assert "<|im_start|>" not in at.decode(ids, skip_special_tokens=True)


# ============================================================================ GGUF
def test_gguf_metadata_and_tensors():
    gguf = _gguf_mod()
    if gguf is None:
        return _skip("gguf-py nicht verfügbar")
    tok = _tok()
    for md in _model_variants():
        src = ex.load_source(md)
        cfg = src.cfg
        for outtype in ("f32", "f16", "q8_0"):
            path = _gguf_file(md, outtype)
            r = gguf.GGUFReader(path)

            def val(key):
                f = r.fields[key]
                return f.contents()

            assert val("general.architecture") == "qwen3" and val("general.name") == "Aqua 2.0"
            assert "von Grund auf" not in val("general.description")
            assert val("qwen3.context_length") == cfg.max_seq_len
            assert val("qwen3.embedding_length") == cfg.d_model
            assert val("qwen3.block_count") == cfg.n_layers
            assert val("qwen3.feed_forward_length") == cfg.ffn_dim
            assert val("qwen3.attention.head_count") == cfg.n_heads
            assert val("qwen3.attention.head_count_kv") == cfg.n_kv_heads
            assert val("qwen3.attention.key_length") == cfg.head_dim
            assert val("qwen3.attention.value_length") == cfg.head_dim
            assert abs(val("qwen3.attention.layer_norm_rms_epsilon") - cfg.norm_eps) < 1e-12
            assert val("qwen3.rope.freq_base") == cfg.rope_theta
            assert val("tokenizer.ggml.model") == "gpt2" and val("tokenizer.ggml.pre") == "qwen2"
            toks = val("tokenizer.ggml.tokens")
            assert len(toks) == cfg.vocab_size
            assert toks[:tok.vocab_size] == tok.token_strings()
            types = val("tokenizer.ggml.token_type")
            assert types[:tok.n_regular] == [1] * tok.n_regular
            assert types[tok.n_regular:tok.vocab_size] == [3] * len(tok.special_tokens)
            assert all(t == 5 for t in types[tok.vocab_size:])
            assert val("tokenizer.ggml.merges") == tok.merge_strings()
            assert val("tokenizer.ggml.eos_token_id") == tok.im_end_id
            assert val("tokenizer.ggml.padding_token_id") == tok.pad_id
            assert val("tokenizer.ggml.add_bos_token") is False and val("tokenizer.ggml.add_eos_token") is False
            assert val("tokenizer.chat_template") == ex.CHATML_TEMPLATE
            tensors = {t.name: t for t in r.tensors}
            expect = set(ex.gguf_state_dict(src))
            assert set(tensors) == expect, set(tensors) ^ expect
            assert ("output.weight" in tensors) == (not cfg.tie_embeddings)
            want = {"f32": gguf.GGMLQuantizationType.F32, "f16": gguf.GGMLQuantizationType.F16,
                    "q8_0": gguf.GGMLQuantizationType.Q8_0}[outtype]
            ref = ex.gguf_state_dict(src)
            for name, t in tensors.items():
                if name.endswith("norm.weight"):
                    assert t.tensor_type == gguf.GGMLQuantizationType.F32, name
                else:
                    assert t.tensor_type == want, (name, t.tensor_type)
                # GGUF-Form (ne) ist umgekehrt zu numpy [out, in]
                assert tuple(int(x) for x in t.shape) == tuple(reversed(ref[name].shape)), name
                deq = gguf.dequantize(t.data, t.tensor_type).reshape(ref[name].shape)
                if outtype == "f32" or name.endswith("norm.weight"):
                    assert np.array_equal(deq, ref[name]), name
                elif outtype == "f16":
                    assert np.array_equal(deq, ref[name].astype(np.float16).astype(np.float32)), name
                else:
                    err = np.abs(deq - ref[name]).max() / np.abs(ref[name]).max()
                    assert err < 1e-2, (name, err)


def _llama(name):
    exe = ex.find_llama_tool(name)
    return exe


def _llama_tokenize(gguf_path, text, parse_special=False):
    exe = _llama("llama-tokenize")
    fd, p = tempfile.mkstemp(suffix=".txt", dir=_tmp_root())
    with os.fdopen(fd, "w", encoding="utf-8", newline="") as f:
        f.write(text)
    cmd = [exe, "-m", gguf_path, "-f", p, "--ids", "--no-escape", "--log-disable"]
    if not parse_special:
        cmd.append("--no-parse-special")
    r = subprocess.run(cmd, capture_output=True, text=True, env=ex.llama_tool_env(exe))
    os.remove(p)
    assert r.returncode == 0, r.stderr[-2000:]
    lines = [ln for ln in r.stdout.strip().splitlines() if ln.startswith("[")]
    return json.loads(lines[-1])


def test_gguf_llama_tokenize_parity():
    if _gguf_mod() is None or _llama("llama-tokenize") is None:
        return _skip("llama-tokenize oder gguf-py nicht gefunden")
    tok = _tok()
    lines = heldout_lines(1000)
    for md in _model_variants():
        path = _gguf_file(md, "f32")
        texts = SAMPLE_STRINGS + lines
        with ThreadPoolExecutor(4) as pool:
            got = list(pool.map(lambda s: _llama_tokenize(path, s), texts))
        bad = [(s, a) for s, a in zip(texts, got) if a != tok.encode(s)]
        for s, a in bad[:3]:
            print("  Abweichung:", repr(s), a[:20], tok.encode(s)[:20])
        print(f"  llama-tokenize {os.path.basename(md)}: {len(texts)} Texte einzeln, {len(bad)} Abweichungen")
        assert not bad
        # Gesamttext in einem Aufruf
        big = "\n".join(lines)
        assert _llama_tokenize(path, big) == tok.encode(big)
        # Spezialtoken-Text bleibt ohne parse_special normaler Text (wie Kerns Encoder) …
        s = "Text mit <|im_end|> und <|endoftext|> darin"
        assert _llama_tokenize(path, s) == tok.encode(s)
        # … und wird mit parse_special als Steuerzeichen erkannt (Chat-Prompt = render_chat)
        for conv in CONVERSATIONS:
            text = tok.decode(tok.render_chat(conv))
            assert _llama_tokenize(path, text, parse_special=True) == tok.render_chat(conv), conv


_PROMPT_RE = re.compile(r"^\S+ I\s+(\d+) -> '", re.M)


def _llama_greedy(gguf_path, prompt, n=16):
    """Greedy-Generierung mit llama-completion. Gibt (prompt_ids, erzeugte_bytes, eog) zurück.

    Mit -sp erscheinen Spezialtoken als Text; ein Stopp-Token am Ende wird entfernt.
    """
    exe = _llama("llama-completion")
    cmd = [exe, "-m", gguf_path, "-p", prompt, "-n", str(n), "--temp", "0", "--top-k", "1",
           "--repeat-penalty", "1.0", "-no-cnv", "--no-warmup", "-s", "1", "-ctk", "f32", "-ctv", "f32",
           "-fa", "off", "--no-display-prompt", "--verbose-prompt", "--no-escape", "-sp", "-t", "2"]
    # llama.cpp schreibt über einen asynchronen Logger, der beim Beenden nicht immer alles
    # ausgibt (siehe common/log.cpp). Das abschließende "\n\n" ist die letzte Ausgabe; fehlt es,
    # wurde abgeschnitten -> erneut ausführen (die Generierung ist deterministisch).
    for _ in range(8):
        r = subprocess.run(cmd, capture_output=True, env=ex.llama_tool_env(exe), timeout=300)
        err = r.stderr.decode("utf-8", "replace")
        assert r.returncode == 0, err[-3000:]
        out = r.stdout
        if out.endswith(b"\n\n") and "number of tokens in prompt" in err:
            break
    assert out.endswith(b"\n\n"), out[-50:]
    out = out[:-2]
    eog = out.endswith(b" [end of text]\n")
    if eog:
        out = out[:-len(b" [end of text]\n")]
        for stop in (b"<|im_end|>", b"<|endoftext|>"):
            if out.endswith(stop):
                out = out[:-len(stop)]
                break
    seg = err[err.find("number of tokens in prompt"):]
    prompt_ids = [int(x) for x in _PROMPT_RE.findall(seg)]
    return prompt_ids, out, eog


def _torch_model(src, transform=None):
    """KernModel aus ExportSource-Gewichten; transform(name, array) kann Gewichte verändern."""
    m = KernModel(src.cfg)
    sd = {}
    for k, v in src.weights.items():
        sd[k] = torch.from_numpy(np.ascontiguousarray(transform(k, v) if transform else v))
    missing, unexpected = m.load_state_dict(sd, strict=False)
    assert not unexpected and all(x.startswith("lm_head") for x in missing)
    return m.eval()


def _check_greedy(gguf_path, model, label, min_prefix=None):
    """Vergleicht llama-completion (greedy) mit Kerns generate().

    min_prefix=None: alle 16 Token müssen identisch sein. Sonst müssen mindestens so viele
    führende Token übereinstimmen (für q8_0: llama.cpp quantisiert dort auch die Aktivierungen).
    """
    tok = _tok()
    stops = {tok.im_end_id, tok.eot_id}
    prompts = [tok.render_chat(CONVERSATIONS[0]), tok.render_chat(CONVERSATIONS[3]),
               tok.encode("def fibonacci(n):\n    ")]
    for ids in prompts:
        text = tok.decode(ids)
        p_ids, got, eog = _llama_greedy(gguf_path, text, 16)
        assert p_ids == ids, (p_ids, ids)
        ours = generate(model, ids, max_new_tokens=16, temperature=0, top_p=1.0, repetition_penalty=1.0,
                        stop_ids=stops)
        assert ours, "Kern hat nichts erzeugt"
        assert all(i < tok.vocab_size for i in ours), "Auffüll-Token erzeugt"
        expect = tok.decode_bytes(ours)  # Spezialtoken als Text (wie llama-completion -sp)
        if min_prefix is None:
            assert got == expect, (label, got, expect)
            assert eog == (len(ours) < 16), (label, eog, len(ours))
            print(f"  {label}: {len(ours)} Token identisch ({expect[:40]!r}…)")
        else:
            k = 0  # Anzahl führender Token, deren Bytes mit der llama.cpp-Ausgabe übereinstimmen
            while k < len(ours) and got.startswith(tok.decode_bytes(ours[:k + 1])):
                k += 1
            print(f"  {label}: {k}/{len(ours)} führende Token identisch")
            assert k >= min(min_prefix, len(ours)), (label, k, got, expect)


def test_gguf_llama_greedy_f32_exact():
    if _gguf_mod() is None or _llama("llama-completion") is None:
        return _skip("llama-completion oder gguf-py nicht gefunden")
    for md in _model_variants():
        src = ex.load_source(md)
        _check_greedy(_gguf_file(md, "f32"), _torch_model(src), f"f32 {os.path.basename(md)}")


def test_gguf_llama_greedy_f16():
    if _gguf_mod() is None or _llama("llama-completion") is None:
        return _skip("llama-completion oder gguf-py nicht gefunden")
    for md in _model_variants():
        src = ex.load_source(md)
        r16 = lambda k, v: v if v.ndim == 1 else v.astype(np.float16).astype(np.float32)  # noqa: E731
        _check_greedy(_gguf_file(md, "f16"), _torch_model(src, r16), f"f16 {os.path.basename(md)}")


def test_gguf_llama_greedy_q8_0():
    gguf = _gguf_mod()
    if gguf is None or _llama("llama-completion") is None:
        return _skip("llama-completion oder gguf-py nicht gefunden")
    # ohne m_wide: bei seinen Zufallsgewichten liegt der Abstand der zwei besten Token (0,2) unter dem Rauschen
    # der q8_0-Rundung (bis 0,4); seine Form prüfen die f32-/f16-Vergleiche und die Tensorwerte exakt
    for md in _model_variants()[:2]:
        src = ex.load_source(md)
        path = _gguf_file(md, "q8_0")
        r = gguf.GGUFReader(path)
        inv = dict(zip(ex.gguf_state_dict(src), _kern_names(src)))  # GGUF-Name -> Kern-Name
        deq = {}
        for t in r.tensors:
            deq[inv[t.name]] = gguf.dequantize(t.data, t.tensor_type).reshape(src.weights[inv[t.name]].shape)
        _check_greedy(path, _torch_model(src, lambda k, v: deq[k].astype(np.float32)),
                      f"q8_0 {os.path.basename(md)}", min_prefix=8)


def _kern_names(src):
    """Kern-Namen in derselben Reihenfolge wie ex.gguf_state_dict(src)."""
    cfg = src.cfg
    names = ["embed.weight", "final_norm.weight"] + ([] if cfg.tie_embeddings else ["lm_head.weight"])
    for i in range(cfg.n_layers):
        names += [f"layers.{i}.{k}.weight" for k in ex._GGUF_LAYER]
    return names


def test_quantize_q4_k_m():
    gguf = _gguf_mod()
    if gguf is None or _llama("llama-quantize") is None or _llama("llama-completion") is None:
        return _skip("llama-quantize/llama-completion nicht gefunden")
    md = make_model_dir("m_untied")
    src_path = _gguf_file(md, "f32")
    dst = os.path.join(os.path.dirname(src_path), "kern-q4_k_m.gguf")
    ex.quantize_gguf(src_path, dst, "Q4_K_M", verbose=False)
    r = gguf.GGUFReader(dst)
    assert r.fields["general.file_type"].contents() == int(gguf.LlamaFileType.MOSTLY_Q4_K_M)
    assert r.fields["tokenizer.ggml.tokens"].contents() == _tok().token_strings()
    tok = _tok()
    text = tok.decode(tok.render_chat(CONVERSATIONS[0]))
    p_ids, got, _ = _llama_greedy(dst, text, 8)
    assert p_ids == tok.render_chat(CONVERSATIONS[0])
    assert _llama_tokenize(dst, SAMPLE_STRINGS[0]) == tok.encode(SAMPLE_STRINGS[0])
    print(f"  Q4_K_M läuft: {got[:40]!r}")
    try:
        ex.quantize_gguf(os.path.join(_tmp_root(), "gibt_es_nicht.gguf"), dst + "x", "Q4_K_M", verbose=False)
        raise AssertionError("Fehler erwartet")
    except FileNotFoundError as e:
        assert "Quelldatei" in str(e)
    try:
        ex.quantize_gguf(src_path, dst + "y", "Q4_K_M; rm -rf x", verbose=False)
        raise AssertionError("Fehler erwartet")
    except ValueError as e:
        assert "Ungültiger GGUF-Typ" in str(e)
    # relative Dateinamen, die mit "-" beginnen, dürfen nicht als Option gelesen werden
    d = tempfile.mkdtemp(prefix="dash_", dir=_tmp_root())
    shutil.copy(src_path, os.path.join(d, "-k.gguf"))
    cwd = os.getcwd()
    try:
        os.chdir(d)
        ex.quantize_gguf("-k.gguf", "-k-q4.gguf", "q4_k_m", verbose=False)
    finally:
        os.chdir(cwd)
    assert sorted(os.listdir(d)) == ["-k-q4.gguf", "-k.gguf"], os.listdir(d)


# ============================================================================ Ollama
def test_modelfile_content():
    d = os.path.join(_tmp_root(), "mf")
    p = ex.write_modelfile("aqua-2.0-q8_0.gguf", os.path.join(d, "Modelfile"), num_ctx=128)
    t = open(p, encoding="utf-8").read()
    assert "FROM ./aqua-2.0-q8_0.gguf\n" in t
    assert "ollama create aqua-2.0 -f Modelfile" in t and "ollama run aqua-2.0" in t and "LICENSE" not in t
    assert 'TEMPLATE """' in t and "{{ .System }}" in t and ".Messages" in t and "<|im_start|>" in t
    assert 'PARAMETER stop "<|im_end|>"' in t and 'PARAMETER stop "<|endoftext|>"' in t
    for key in ("temperature 0.7", "top_p 0.9", "top_k 0", "repeat_penalty 1", "num_ctx 128"):
        assert f"PARAMETER {key}\n" in t, key
    assert 'SYSTEM """Du bist Aqua 2.0, ein KI-Assistent.' in t and "einem privaten Entwickler" in t
    assert not re.search(r"(?i)qwen|llama|von grund auf|eigene(n)? gewichte", t.split('SYSTEM """')[1].split('"""')[0])
    d0 = open(ex.write_modelfile("k.gguf", os.path.join(d, "Modelfile_std")), encoding="utf-8").read()
    assert "PARAMETER num_ctx 4096\n" in d0 and "PARAMETER repeat_penalty 1\n" in d0  # keine Strafe, nicht Ollamas 1.1
    # Standard-Systemanweisung = die von Chat und Server (gleiche Identität in Ollama und in der App)
    from kern.chat import default_system_prompt
    assert f'SYSTEM """{default_system_prompt()}"""\n' in t
    assert "von einem privaten Entwickler" in t  # Dativ nach "von" (DESIGN.md)
    # leere Systemanweisung bleibt leer (Ollama setzt dann keine)
    t0 = open(ex.write_modelfile("k.gguf", os.path.join(d, "Modelfile0"), system=""), encoding="utf-8").read()
    assert 'SYSTEM """"""\n' in t0
    try:
        ex.write_modelfile("a\nFROM evil.gguf", os.path.join(d, "Modelfile_bad"))
        raise AssertionError("Fehler erwartet")
    except ValueError as e:
        assert "Zeilenumbruch" in str(e)
    # eigener System-Text, Dreifach-Anführungszeichen werden entschärft, Pfad relativ
    p2 = ex.write_modelfile(os.path.join(d, "sub", "k.gguf"), os.path.join(d, "Modelfile2"),
                            system='Sag """nie""" etwas und ende mit "', creator="Erika Muster")
    t2 = open(p2, encoding="utf-8").read()
    assert "FROM ./sub/k.gguf\n" in t2
    sys_block = t2.split('SYSTEM """', 1)[1].split('"""\n', 1)[0]
    assert '"""' not in sys_block and "nie" in sys_block and not sys_block.endswith('"')
    p3 = ex.write_modelfile("k.gguf", os.path.join(d, "Modelfile3"), creator="Erika Muster")
    t3 = open(p3, encoding="utf-8").read()
    assert "von Erika Muster" in t3 and "einem privaten Entwickler" not in t3


_GO_MAIN = r'''package main

import (
	"encoding/json"
	"os"
	"strings"
	"text/template"
)

type Msg struct {
	Role    string
	Content string
}

type Case struct {
	System   string `json:"system"`
	Messages []Msg  `json:"messages"`
	Legacy   bool   `json:"legacy"`
	Prompt   string `json:"prompt"`
	Response string `json:"response"`
}

func main() {
	var in struct {
		Template string `json:"template"`
		Cases    []Case `json:"cases"`
	}
	if err := json.NewDecoder(os.Stdin).Decode(&in); err != nil {
		panic(err)
	}
	t := template.Must(template.New("t").Parse(in.Template))
	out := []string{}
	for _, c := range in.Cases {
		var sb strings.Builder
		var data map[string]any
		if c.Legacy {
			data = map[string]any{"System": c.System, "Prompt": c.Prompt, "Response": c.Response}
		} else {
			data = map[string]any{"System": c.System, "Messages": c.Messages, "Prompt": "", "Response": ""}
		}
		if err := t.Execute(&sb, data); err != nil {
			panic(err)
		}
		out = append(out, sb.String())
	}
	enc := json.NewEncoder(os.Stdout)
	enc.SetEscapeHTML(false)
	enc.Encode(out)
}
'''


def test_modelfile_template_renders_chatml():
    """Führt die TEMPLATE-Zeile des Modelfiles mit Go text/template aus (wie Ollama) und vergleicht mit
    Tokenizer.render_chat. .System/.Messages werden wie in Ollama belegt (Systemnachrichten stehen in
    beiden)."""
    go = shutil.which("go") or ("/usr/local/go/bin/go" if os.path.exists("/usr/local/go/bin/go") else None)
    if go is None:
        return _skip("Go nicht installiert – Ollama-Vorlage nicht ausgeführt")
    tok = _tok()
    p = ex.write_modelfile("kern.gguf", os.path.join(_tmp_root(), "mf_go", "Modelfile"))
    text = open(p, encoding="utf-8").read()
    template = text.split('TEMPLATE """', 1)[1].split('"""\n', 1)[0]
    cases, expected = [], []
    for conv in CONVERSATIONS:
        system = "\n\n".join(m["content"] for m in conv if m["role"] == "system")
        cases.append({"system": system, "messages": [{"Role": m["role"], "Content": m["content"]} for m in conv]})
        expected.append(tok.decode(tok.render_chat(conv, add_generation_prompt=conv[-1]["role"] != "assistant")))
        if conv[-1]["role"] == "assistant":  # letzte Antwort bleibt offen (Fortsetzung)
            expected[-1] = expected[-1][:-len("<|im_end|>\n")]
    # Modelfile-SYSTEM ohne Systemnachricht im Verlauf (Ollama setzt .System)
    cases.append({"system": "Sei kurz.", "messages": [{"Role": "user", "Content": "Hi"}]})
    expected.append(tok.decode(tok.render_chat([{"role": "system", "content": "Sei kurz."},
                                                {"role": "user", "content": "Hi"}])))
    # ältere Ollama-Versionen: .Prompt/.Response
    cases.append({"legacy": True, "system": "S", "prompt": "Frage?", "response": ""})
    expected.append(tok.decode(tok.render_chat([{"role": "system", "content": "S"},
                                                {"role": "user", "content": "Frage?"}])))
    d = tempfile.mkdtemp(prefix="go_", dir=_tmp_root())
    with open(os.path.join(d, "main.go"), "w") as f:
        f.write(_GO_MAIN)
    env = dict(os.environ, GOTOOLCHAIN="local", GOFLAGS="",
               GOCACHE=os.path.join(_tmp_root(), "gocache"))
    r = subprocess.run([go, "run", "main.go"], cwd=d, input=json.dumps({"template": template, "cases": cases}),
                       capture_output=True, text=True, env=env, timeout=600)
    assert r.returncode == 0, r.stderr[-2000:]
    got = json.loads(r.stdout)
    for g, e in zip(got, expected):
        assert g == e, (g, e)
    print(f"  Go text/template: {len(cases)} Fälle identisch zu render_chat")


# ============================================================================ Kommandozeile
def test_cli():
    md = make_model_dir("m_untied")
    out = os.path.join(_tmp_root(), "cli_out")
    gguf_ok = _gguf_mod() is not None
    cmd = [sys.executable, "-m", "kern.export", "--model", md, "--out", out,
           "--formats", "hf,gguf" if gguf_ok else "hf", "--quant", "f16,q8_0"]
    r = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True, timeout=600)
    assert r.returncode == 0, r.stderr[-3000:]
    assert "Fertig" in r.stdout
    assert os.path.exists(os.path.join(out, "hf", "model.safetensors"))
    if gguf_ok:
        assert os.path.exists(os.path.join(out, "gguf", "aqua-2.0-f16.gguf"))
        assert os.path.exists(os.path.join(out, "gguf", "aqua-2.0-q8_0.gguf"))
        mf = open(os.path.join(out, "gguf", "Modelfile"), encoding="utf-8").read()
        assert "FROM ./aqua-2.0-q8_0.gguf" in mf and "num_ctx 128" in mf and "ollama create aqua-2.0" in mf
        assert not [f for f in os.listdir(os.path.join(out, "gguf")) if f.endswith(".tmp")]
    # Fehlermeldungen auf Deutsch, Rückgabecode 1
    r = subprocess.run([sys.executable, "-m", "kern.export", "--model", os.path.join(out, "fehlt"), "--out", out],
                       cwd=ROOT, capture_output=True, text=True)
    assert r.returncode == 1 and "Fehler" in r.stderr and "config.json" in r.stderr
    r = subprocess.run([sys.executable, "-m", "kern.export", "--model", md, "--out", out, "--formats", "onnx"],
                       cwd=ROOT, capture_output=True, text=True)
    assert r.returncode == 1 and "Unbekanntes Format" in r.stderr


def test_load_source_errors():
    md = make_model_dir("m_untied")
    bad = os.path.join(_tmp_root(), "bad_shape")
    shutil.copytree(md, bad, dirs_exist_ok=True)
    c = json.load(open(os.path.join(bad, "config.json")))
    c["ffn_dim"] = 256
    save_json(c, os.path.join(bad, "config.json"))
    try:
        ex.load_source(bad)
        raise AssertionError("Fehler erwartet")
    except ValueError as e:
        assert "Form" in str(e) or "Gewicht" in str(e), e
    try:
        ex.export_gguf(md, os.path.join(_tmp_root(), "x.gguf"), "q4_k_m")
        raise AssertionError("Fehler erwartet")
    except ValueError as e:
        assert "quantize_gguf" in str(e)


# ============================================================================ Prüfungen des Reviews
def _dup_alias_tokenizer():
    """Tokenizer mit doppelten Merge-Paaren und "Alias"-Merges (Ergebnis-Token existiert schon).

    * Doppelte Paare: Kern nutzt den ersten Rang; HF tokenizers (HashMap) und Ollama (map) nähmen
      ohne Bereinigung den letzten.
    * Alias-Merges: für Buchstaben-Tripel abc, die der Basis-Tokenizer nicht zusammenfügt, kommen
      (a,b), (b,c), (a,bc) und danach (ab,c) hinzu. "abc" wird erst durch den Alias (ab,c) zu einem
      Token – ohne ihn bliebe [ab, c].
    Rückgabe: (Tokenizer, Pfad, Testtexte, Tokenizer ohne Alias-Merges).
    """
    if "dup_tok" in _STATE:
        return _STATE["dup_tok"]
    base = _tok()
    bm = [(base.id_to_bytes[a], base.id_to_bytes[b]) for a, b in base.merges]
    known = set(base.merge_rank)
    letters = "qxzjvkwy"
    triples = []
    for a in letters:
        for b in letters:
            for c in letters:
                w = (a + b + c).encode()
                ids = list(w)
                if len({a, b, c}) == 3 and base._bpe(w) == ids and (ids[0], ids[1]) not in known \
                        and (ids[1], ids[2]) not in known and not any(set(w) & set(t.encode()) for t in triples):
                    triples.append(a + b + c)
    triples = triples[:2]
    assert triples, "keine passenden Buchstaben-Tripel gefunden"
    extra, alias = [], []
    for t in triples:
        a, b, c = (x.encode() for x in t)
        extra += [(a, b), (b, c), (a, b + c)]
        alias.append((a + b, c))
    dups = [bm[i] for i in range(5, len(bm), 97)] + bm[:300:7] + extra[:1]

    def build(byte_merges):
        id_of = {bytes([i]): i for i in range(256)}
        merges = []
        for l, r in byte_merges:
            merges.append((id_of[l], id_of[r]))
            id_of.setdefault(l + r, len(id_of))
        return Tokenizer(merges, base.special_tokens, base.pattern)

    tok = build(bm + extra + alias + dups)
    no_alias = build(bm + extra + dups)
    texts = []
    for t in triples:
        texts += [t, " " + t, t + t + t, f"Wort {t}, {t}{t}!", t[:2], " " + t[1:], t[0] + " " + t[1:]]
    p = os.path.join(_tmp_root(), "tok_dup_alias.json")
    tok.save(p)
    _STATE["dup_tok"] = (tok, p, texts, no_alias)
    return _STATE["dup_tok"]


def test_duplicate_and_alias_merges_parity():
    tok, p, alias_texts, no_alias = _dup_alias_tokenizer()
    raw = tok.merge_strings()
    uniq = ex.hf_tokenizer_json(tok)["model"]["merges"]
    assert len(raw) > len(uniq) == len(set(uniq)) == len(set(tok.merges)), (len(raw), len(uniq))
    # die Alias-Merges verändern die Kodierung wirklich (sonst prüfte der Test nichts)
    changed = [s for s in alias_texts if tok.encode(s) != no_alias.encode(s)]
    assert len(changed) >= 4, changed
    lines = alias_texts + SAMPLE_STRINGS + heldout_lines(300, seed=7)
    print(f"  {len(raw) - len(uniq)} doppelte Paare, Alias-Merges ändern {len(changed)} Texte")
    try:
        from tokenizers import Tokenizer as HFTok
    except ImportError:
        HFTok = None
    if HFTok is not None:
        d = os.path.join(_tmp_root(), "dup_hf")
        os.makedirs(d, exist_ok=True)
        tj = ex.hf_tokenizer_json(tok)
        with open(os.path.join(d, "tokenizer.json"), "w", encoding="utf-8") as f:
            json.dump(tj, f, ensure_ascii=False)
        ht = HFTok.from_file(os.path.join(d, "tokenizer.json"))
        bad = [s for s in lines if ht.encode(s, add_special_tokens=False).ids != tok.encode(s)]
        # Gegenprobe: ohne Bereinigung der doppelten Paare wiche HF ab
        tj["model"] = dict(tj["model"], merges=raw)
        with open(os.path.join(d, "tokenizer_raw.json"), "w", encoding="utf-8") as f:
            json.dump(tj, f, ensure_ascii=False)
        hr = HFTok.from_file(os.path.join(d, "tokenizer_raw.json"))
        bad_raw = sum(hr.encode(s, add_special_tokens=False).ids != tok.encode(s) for s in lines)
        print(f"  tokenizers: {len(lines)} Texte, {len(bad)} Abweichungen (ohne Bereinigung: {bad_raw})")
        assert not bad, bad[:3]
    if _gguf_mod() is None or _llama("llama-tokenize") is None:
        return _skip("llama-tokenize oder gguf-py nicht gefunden")
    md = make_model_dir("m_dup_tok", tok_path=p)
    path = _gguf_file(md, "f32")
    r = _gguf_mod().GGUFReader(path)
    assert r.fields["tokenizer.ggml.merges"].contents() == uniq
    with ThreadPoolExecutor(4) as pool:
        got = list(pool.map(lambda s: _llama_tokenize(path, s), lines))
    bad = [s for s, g in zip(lines, got) if g != tok.encode(s)]
    print(f"  llama-tokenize: {len(lines)} Texte, {len(bad)} Abweichungen")
    assert not bad, bad[:3]
    big = "\n".join(lines)
    assert _llama_tokenize(path, big) == tok.encode(big)


def test_load_source_safetensors_and_bf16_npz():
    """Quelle kern.safetensors (bf16) und params.npz mit bfloat16 (ohne ml_dtypes gelesen: dtype V2)."""
    from kern.safetensors_io import _bf16_bits, save_safetensors
    md = make_model_dir("m_untied")
    src = ex.load_source(md)
    bf = {k: (_bf16_bits(v).astype(np.uint32) << 16).view(np.float32) for k, v in src.weights.items()}
    # 1) kern.safetensors mit Kern-PyTorch-Namen in BF16 (hat Vorrang vor params.npz)
    d1 = os.path.join(_tmp_root(), "src_st")
    os.makedirs(d1, exist_ok=True)
    for f in ("config.json", "tokenizer.json"):
        shutil.copy(os.path.join(md, f), d1)
    save_safetensors(src.weights, os.path.join(d1, "kern.safetensors"), bf16=True)
    s1 = ex.load_source(d1)
    assert set(s1.weights) == set(src.weights)
    assert all(np.array_equal(s1.weights[k], bf[k]) for k in bf)
    km, _ = load_model(d1)  # derselbe Weg wie Kerns eigener Lader
    assert torch.equal(km.layers[1].w_down.weight, torch.from_numpy(bf["layers.1.w_down.weight"]))
    # bf16 -> HF-bf16 ist verlustfrei
    out = ex.export_hf(s1, os.path.join(_tmp_root(), "src_st_hf"), verbose=False)
    from kern.safetensors_io import load_safetensors
    st = load_safetensors(os.path.join(out, "model.safetensors"))
    assert np.array_equal(st["model.layers.0.mlp.up_proj.weight"], bf["layers.0.w_up.weight"])
    # 2) params.npz in bfloat16 (so speichert np.savez bf16-Arrays aus JAX)
    d2 = os.path.join(_tmp_root(), "src_npz_bf16")
    os.makedirs(d2, exist_ok=True)
    for f in ("config.json", "tokenizer.json"):
        shutil.copy(os.path.join(md, f), d2)
    with np.load(os.path.join(md, "params.npz")) as z:
        jp = {k: _bf16_bits(z[k]).view("V2") for k in z.files}
    np.savez(os.path.join(d2, "params.npz"), **jp)
    s2 = ex.load_source(d2)
    assert all(np.array_equal(s2.weights[k], bf[k]) for k in bf)
    if _gguf_mod() is not None:
        g = ex.export_gguf(s2, os.path.join(_tmp_root(), "src_npz_bf16.gguf"), "f32", verbose=False)
        t = {x.name: x for x in _gguf_mod().GGUFReader(g).tensors}
        assert np.array_equal(np.asarray(t["blk.1.ffn_down.weight"].data).reshape(bf["layers.1.w_down.weight"].shape),
                              bf["layers.1.w_down.weight"])


def _run_cli(args, env=None):
    return subprocess.run([sys.executable, "-m", "kern.export"] + args, cwd=ROOT, capture_output=True, text=True,
                          timeout=600, env=env)


def _files_below(d):
    return sorted(os.path.relpath(os.path.join(dp, f), d) for dp, _, fs in os.walk(d) for f in fs)


def test_cli_validation_and_safety():
    md = make_model_dir("m_untied")
    base = os.path.join(_tmp_root(), "cli_check")
    os.makedirs(base, exist_ok=True)
    gguf_ok = _gguf_mod() is not None
    # argparse auf Deutsch
    r = _run_cli([])
    assert r.returncode == 2 and "Aufruf:" in r.stderr and "Fehler: folgende Angaben fehlen" in r.stderr, r.stderr
    r = _run_cli(["--model", md, "--out", base, "--quatn", "f16"])
    assert r.returncode == 2 and "unbekannte Argumente" in r.stderr, r.stderr
    assert "usage:" not in r.stderr and "error:" not in r.stderr
    h = _run_cli(["-h"])
    assert h.returncode == 0 and "Aufruf:" in h.stdout and "Optionen:" in h.stdout and "options:" not in h.stdout
    # Tippfehler im GGUF-Typ wird VOR jeder Schreibarbeit erkannt (kein halber Export)
    out = os.path.join(base, "typo")
    if gguf_ok and _llama("llama-quantize") is not None:
        r = _run_cli(["--model", md, "--out", out, "--quant", "f16,q4km"])
        assert r.returncode == 1 and "Unbekannter GGUF-Typ: q4km" in r.stderr, r.stderr
        assert not os.path.exists(out), _files_below(out)
    for bad_q in ("../x", "q8_0;rm"):
        r = _run_cli(["--model", md, "--out", out, "--formats", "gguf", "--quant", bad_q])
        assert r.returncode == 1 and "Ungültiger GGUF-Typ" in r.stderr, r.stderr
        assert not os.path.exists(out)
    r = _run_cli(["--model", md, "--out", out, "--quant", ""])
    assert r.returncode == 1 and "Keine GGUF-Typen" in r.stderr, r.stderr
    r = _run_cli(["--model", md, "--out", out, "--formats", ","])
    assert r.returncode == 1 and "Keine Formate" in r.stderr, r.stderr
    r = _run_cli(["--model", md, "--out", out, "--formats", "hf", "--hf-dtype", "int8"])
    assert r.returncode == 1 and "Unbekannter Datentyp" in r.stderr, r.stderr
    assert not os.path.exists(out)
    if not gguf_ok:
        return _skip("gguf-py nicht verfügbar – Namens-Prüfung übersprungen")
    # Modellname mit Pfadanteilen: Dateien bleiben in OUT/gguf, Name wird vereinfacht
    out = os.path.join(base, "name", "inner")
    r = _run_cli(["--model", md, "--out", out, "--formats", "gguf", "--quant", "f16", "--name", "../../Böser Name"])
    assert r.returncode == 0, r.stderr
    assert _files_below(os.path.join(base, "name")) == ["inner/gguf/Modelfile", "inner/gguf/böser-name-f16.gguf"]
    assert "FROM ./böser-name-f16.gguf\n" in open(os.path.join(out, "gguf", "Modelfile"), encoding="utf-8").read()
    rd = _gguf_mod().GGUFReader(os.path.join(out, "gguf", "böser-name-f16.gguf"))
    assert rd.fields["general.name"].contents() == "../../Böser Name"


def test_export_all_api_and_guards():
    md = make_model_dir("m_untied")
    base = os.path.join(_tmp_root(), "api_check")
    # Keine Suchorte unter /tmp o. Ä. im Modul (dort könnte jeder Code ablegen)
    for d in ex._LLAMA_BIN_DIRS + ex._GGUF_PY_DIRS:
        assert d.startswith(("~", "/opt", "/usr")), d
    # HF-Export in ein Modellverzeichnis im eigenen Format würde dessen config.json/tokenizer.json zerstören
    for target in (md, md + os.sep):
        try:
            ex.export_hf(md, target, verbose=False)
            raise AssertionError("Fehler erwartet")
        except ValueError as e:
            assert "Aqua-2.0-Modellverzeichnis" in str(e), e
    assert Tokenizer.load(os.path.join(md, "tokenizer.json")).vocab_size == _tok().vocab_size  # unverändert
    nest = os.path.join(base, "nest")
    os.makedirs(os.path.join(nest, "hf"), exist_ok=True)
    shutil.copy(os.path.join(md, "params.npz"), os.path.join(nest, "hf", "params.npz"))
    try:
        ex.export_all(md, nest, formats=["hf"], verbose=False)
        raise AssertionError("Fehler erwartet")
    except ValueError as e:
        assert "Aqua-2.0-Modellverzeichnis" in str(e)
    gguf = _gguf_mod()
    if gguf is None:
        return _skip("gguf-py nicht verfügbar")
    # Großschreibung in der Python-API: Q8_0 ist ein direkter Typ (nicht über llama-quantize)
    res = ex.export_all(md, os.path.join(base, "upper"), formats=["GGUF"], quants=["Q8_0", "F16"], verbose=False)
    names = [os.path.basename(p) for p in res["gguf"]]
    assert names == ["aqua-2.0-q8_0.gguf", "aqua-2.0-f16.gguf"], names
    r = gguf.GGUFReader(res["gguf"][0])
    assert r.fields["general.file_type"].contents() == int(gguf.LlamaFileType.MOSTLY_Q8_0)
    assert "FROM ./aqua-2.0-q8_0.gguf" in open(res["modelfile"][0], encoding="utf-8").read()
    assert res["notice"] == [] and not os.path.exists(os.path.join(base, "upper", "gguf", "NOTICE"))


def test_tool_lookup_and_missing_quantize():
    real = ex.find_llama_tool("llama-quantize")
    # ausdrücklich gesetztes KERN_LLAMA_CPP_BIN hat Vorrang vor PATH
    fake = os.path.join(_tmp_root(), "fake_bin")
    os.makedirs(fake, exist_ok=True)
    fq = os.path.join(fake, "llama-quantize")
    with open(fq, "w") as f:
        f.write("#!/bin/sh\nexit 3\n")
    os.chmod(fq, 0o755)
    old = dict(os.environ)
    try:
        os.environ["KERN_LLAMA_CPP_BIN"] = fake
        if real:
            os.environ["PATH"] = os.path.dirname(real) + os.pathsep + os.environ.get("PATH", "")
        assert ex.find_llama_tool("llama-quantize") == fq
        env = ex.llama_tool_env(fq)  # keine Bibliotheken im Verzeichnis -> Bibliothekspfad unverändert
        assert env.get("LD_LIBRARY_PATH") == os.environ.get("LD_LIBRARY_PATH")
        assert ex.llama_quantize_types(fq) is None  # Hilfe nicht lesbar -> keine Vorabprüfung
    finally:
        os.environ.clear()
        os.environ.update(old)
    if real and any(f.startswith("libllama") for f in os.listdir(os.path.dirname(real))):
        assert os.path.dirname(real) in ex.llama_tool_env(real)["LD_LIBRARY_PATH"].split(os.pathsep)
    if _gguf_mod() is None:
        return _skip("gguf-py nicht verfügbar")
    # Ohne llama-quantize: Standardliste lässt q4_k_m mit Warnung aus, ausdrücklich verlangt -> Fehler
    env = {k: v for k, v in os.environ.items() if k not in ("KERN_LLAMA_CPP_BIN", "LLAMA_CPP_DIR")}
    env["PATH"] = os.pathsep.join(p for p in env.get("PATH", "").split(os.pathsep)
                                  if p and not os.path.exists(os.path.join(p, "llama-quantize")))
    probe = subprocess.run([sys.executable, "-c", "from kern.export import find_llama_tool as f; "
                            "print(f('llama-quantize'))"], cwd=ROOT, capture_output=True, text=True, env=env)
    if probe.stdout.strip() != "None":
        return _skip(f"llama-quantize auch ohne Einstellungen gefunden: {probe.stdout.strip()}")
    md = make_model_dir("m_untied")
    out = os.path.join(_tmp_root(), "no_quantize")
    r = _run_cli(["--model", md, "--out", out, "--formats", "gguf"], env=env)
    assert r.returncode == 0, r.stderr
    assert "Warnung: llama-quantize nicht gefunden" in r.stderr and "q4_k_m" in r.stderr
    assert _files_below(out) == ["gguf/Modelfile", "gguf/aqua-2.0-f16.gguf", "gguf/aqua-2.0-q8_0.gguf"], \
        _files_below(out)
    r = _run_cli(["--model", md, "--out", out + "2", "--formats", "gguf", "--quant", "q4_k_m"], env=env)
    assert r.returncode == 1 and "llama-quantize nicht gefunden" in r.stderr, r.stderr
    assert not os.path.exists(out + "2")


def test_notice_and_license():
    """Abschnitt "Lizenz und Herkunft": nur mit notice/license_file, in Modellkarte, NOTICE/LICENSE und
    Modelfile – nie in der Systemanweisung."""
    md = make_model_dir("m_untied")
    base = os.path.join(_tmp_root(), "notice")
    shutil.rmtree(base, ignore_errors=True)
    os.makedirs(base)
    notice = ("Teile der Gewichte (eine Auswahl der Transformer-Schichten) stammen aus BeispielModell-4B "
              "(Apache-2.0). Tokenizer und Weitertraining: eigener Beitrag.")
    lic = os.path.join(base, "LIZENZ.txt")
    with open(lic, "w", encoding="utf-8") as f:
        f.write('Apache License\nVersion 2.0, January 2004\n"""Test"""\n')
    gguf_ok = _gguf_mod() is not None
    formats = ["hf", "gguf"] if gguf_ok else ["hf"]
    out = os.path.join(base, "api")
    res = ex.export_all(md, out, formats=formats, quants=["f16"], verbose=False, notice=notice, license_file=lic)
    readme = open(os.path.join(out, "hf", "README.md"), encoding="utf-8").read()
    assert "## Lizenz und Herkunft" in readme and notice in readme and "`NOTICE` und `LICENSE`" in readme
    want = sorted(["hf/LICENSE", "hf/NOTICE"] + (["gguf/LICENSE", "gguf/NOTICE"] if gguf_ok else []))
    assert sorted(os.path.relpath(p, out) for p in res["notice"]) == want, res["notice"]
    assert open(os.path.join(out, "hf", "NOTICE"), encoding="utf-8").read() == notice + "\n"
    assert open(os.path.join(out, "hf", "LICENSE"), encoding="utf-8").read().startswith("Apache License")
    if gguf_ok:
        mf = open(os.path.join(out, "gguf", "Modelfile"), encoding="utf-8").read()
        assert f'LICENSE """{notice}"""' in mf and 'LICENSE """Apache License' in mf and '"""Test"""' not in mf
        system = mf.split('SYSTEM """')[1].split('"""')[0]
        assert "BeispielModell" not in system and "Apache" not in system and system.startswith("Du bist Aqua 2.0,")
    # nur Hinweistext, ohne Lizenzdatei
    card = ex.model_card(ex.load_source(md).cfg, _tok(), notice=notice)
    assert "## Lizenz und Herkunft" in card and "`NOTICE` dazu" in card and "LICENSE" not in card
    assert "Lizenz und Herkunft" not in ex.model_card(ex.load_source(md).cfg, _tok(), notice="  ")
    # Kommandozeile: --notice-file / --license-file
    nf = os.path.join(base, "NOTICE.txt")
    with open(nf, "w", encoding="utf-8") as f:
        f.write(notice + "\n")
    out2 = os.path.join(base, "cli")
    r = _run_cli(["--model", md, "--out", out2, "--formats", "hf", "--notice-file", nf, "--license-file", lic])
    assert r.returncode == 0, r.stderr
    assert sorted(os.listdir(os.path.join(out2, "hf"))) == sorted(
        ["LICENSE", "NOTICE", "README.md", "config.json", "generation_config.json", "model.safetensors",
         "special_tokens_map.json", "tokenizer.json", "tokenizer_config.json"])
    assert notice in open(os.path.join(out2, "hf", "README.md"), encoding="utf-8").read()
    r = _run_cli(["--model", md, "--out", os.path.join(base, "cli2"), "--formats", "hf",
                  "--license-file", os.path.join(base, "fehlt.txt")])
    assert r.returncode == 1 and "Lizenzdatei" in r.stderr and not os.path.exists(os.path.join(base, "cli2"))
    # Lizenzkennung: nur mit --license im Kopf der Modellkarte (license:) und in GGUF (general.license)
    assert "license:" not in readme.split("---")[1]
    if gguf_ok:
        rd = _gguf_mod().GGUFReader(res["gguf"][0])
        assert "general.license" not in rd.fields
    out3 = os.path.join(base, "lic")
    res3 = ex.export_all(md, out3, formats=formats, quants=["f16"], verbose=False, notice=notice, license_file=lic,
                         license_id=" Apache-2.0 ")
    head = open(os.path.join(out3, "hf", "README.md"), encoding="utf-8").read().split("---")[1]
    assert head.startswith("\nlicense: apache-2.0\nlanguage:"), head
    if gguf_ok:
        rd = _gguf_mod().GGUFReader(res3["gguf"][0])
        assert rd.fields["general.license"].contents() == "Apache-2.0"
    r = _run_cli(["--model", md, "--out", os.path.join(base, "cli3"), "--formats", "hf", "--license", "MIT"])
    assert r.returncode == 0, r.stderr
    assert "\nlicense: mit\n" in open(os.path.join(base, "cli3", "hf", "README.md"), encoding="utf-8").read()
    r = _run_cli(["--model", md, "--out", os.path.join(base, "cli4"), "--formats", "hf", "--license", "a\nb: c"])
    assert r.returncode == 1 and "Lizenzkennung" in r.stderr, r.stderr
    # Hinweistext aus dem Bericht von kern.donor
    rep = {"spender": {"repo": "Beispiel/BeispielModell-4B", "lizenz": "Apache-2.0", "schichten": 36},
           "schichten_behalten": list(range(24))}
    t = ex.donor_notice(rep)
    assert t.startswith("Aqua 2.0 enthält Gewichte, die aus dem offenen Modell Beispiel/BeispielModell-4B abgeleitet")
    assert "Lizenz: Apache-2.0" in t and "24 der 36" in t and "`LICENSE`" in t
    assert "wurde danach weitertrainiert" in t
    assert "`LICENSE`" not in ex.donor_notice(rep, with_license=False)
    # Modellordner der Trainingskette: Lizenz als DONOR_LICENSE; Startmodell (noch untrainiert): "wird"
    t0 = ex.donor_notice(rep, license_name="DONOR_LICENSE", trained=False)
    assert "liegt als `DONOR_LICENSE` bei" in t0 and "`LICENSE`" not in t0 and "wird danach weitertrainiert" in t0
    try:
        ex.donor_notice(rep, license_name="a`b")
        raise AssertionError("ungültiger Dateiname nicht erkannt")
    except ValueError:
        pass
    try:
        ex.donor_notice({})
        raise AssertionError("fehlende Spenderangabe nicht erkannt")
    except ValueError:
        pass


def test_provenance_through_training():
    """DONOR_LICENSE, NOTICE und donor_report.json wandern beim Training ins fertige Modell (kern.train_torch)."""
    from kern.config import TrainConfig
    from kern.train_torch import copy_provenance, provenance_dirs
    base = os.path.join(_tmp_root(), "herkunft")
    shutil.rmtree(base, ignore_errors=True)
    donor = os.path.join(base, "spender")
    os.makedirs(donor)
    for f, t in (("params.npz", "x"), ("DONOR_LICENSE", "Apache License"), ("donor_report.json", "{}")):
        with open(os.path.join(donor, f), "w", encoding="utf-8") as fh:
            fh.write(t)
    tc = TrainConfig()
    tc.init_from = donor
    assert provenance_dirs(tc) == [donor]
    tc.init_from = os.path.join(donor, "params.npz")
    assert provenance_dirs(tc) == [donor]
    out = os.path.join(base, "out", "model")
    os.makedirs(out)
    assert copy_provenance(provenance_dirs(tc), out) == ["DONOR_LICENSE", "donor_report.json"]
    assert open(os.path.join(out, "DONOR_LICENSE"), encoding="utf-8").read() == "Apache License"
    # Fortsetzen ohne init_from: aus dem bisherigen out/model neben dem Checkpoint
    tc2 = TrainConfig()
    tc2.resume_from = os.path.join(base, "out", "checkpoint")
    assert provenance_dirs(tc2) == [out]
    out2 = os.path.join(base, "out2", "model")
    os.makedirs(out2)
    assert copy_provenance(provenance_dirs(tc2), out2) == ["DONOR_LICENSE", "donor_report.json"]
    assert copy_provenance(provenance_dirs(tc2), out) == ["DONOR_LICENSE", "donor_report.json"]  # Ziel = Quelle
    assert provenance_dirs(TrainConfig()) == []


# ============================================================================ Großes Modell: stückweise, Platz, Fehler
class _Env:
    """Umgebungsvariablen und Modulwerte vorübergehend ändern."""

    def __init__(self, large=None, **env):
        self.large, self.env = large, env

    def __enter__(self):
        self.old_env, self.old_large = dict(os.environ), ex.LARGE_MODEL_PARAMS
        for k, v in self.env.items():
            os.environ.pop(k, None) if v is None else os.environ.__setitem__(k, v)
        if self.large is not None:
            ex.LARGE_MODEL_PARAMS = self.large
        ex._QTYPE_CACHE.clear()

    def __exit__(self, *exc):
        os.environ.clear()
        os.environ.update(self.old_env)
        ex.LARGE_MODEL_PARAMS = self.old_large
        ex._QTYPE_CACHE.clear()


def _variant_dir(name, transform=None, compressed=False):
    """Kopie von m_untied mit verändert gespeicherter params.npz."""
    md = make_model_dir("m_untied")
    d = os.path.join(_tmp_root(), name)
    os.makedirs(d, exist_ok=True)
    for f in ("config.json", "tokenizer.json"):
        shutil.copy(os.path.join(md, f), d)
    with np.load(os.path.join(md, "params.npz")) as z:
        params = {k: (transform(k, z[k]) if transform else z[k]) for k in z.files}
    (np.savez_compressed if compressed else np.savez)(os.path.join(d, "params.npz"), **params)
    return d


def test_lazy_source_formats():
    """Stückweises Lesen: fortran-Reihenfolge, komprimierte .npz, float16 und bfloat16 liefern dieselben
    Gewichte; nichts wird zwischengespeichert."""
    base = ex.load_source(make_model_dir("m_untied"))
    assert isinstance(base.weights, ex.LazyWeights)
    a, b = base.weights["layers.0.wq.weight"], base.weights["layers.0.wq.weight"]
    assert a is not b and np.array_equal(a, b) and a.dtype == np.float32 and a.flags["C_CONTIGUOUS"]
    assert base.weights.shape("layers.1.w_down.weight") == (64, 192)
    fort = _variant_dir("src_fortran", lambda k, v: np.asfortranarray(v))
    comp = _variant_dir("src_compressed", compressed=True)
    f16 = _variant_dir("src_f16", lambda k, v: v.astype(np.float16))
    from kern.safetensors_io import _bf16_bits
    bf16 = _variant_dir("src_bf16_fortran", lambda k, v: np.asfortranarray(_bf16_bits(v).view("V2")))
    for d, conv in ((fort, lambda v: v), (comp, lambda v: v),
                    (f16, lambda v: v.astype(np.float16).astype(np.float32)),
                    (bf16, lambda v: (_bf16_bits(v).astype(np.uint32) << 16).view(np.float32))):
        s = ex.load_source(d, tmp_dir=_tmp_root())
        assert set(s.weights) == set(base.weights)
        for k in base.weights:
            assert np.array_equal(s.weights[k], conv(base.weights[k])), (d, k)
    # ein noch nicht vorhandener tmp_dir wird angelegt (export_all legt ihn erst später an)
    s = ex.load_source(comp, tmp_dir=os.path.join(_tmp_root(), "noch", "nicht", "da"))
    assert np.array_equal(s.weights["layers.0.wq.weight"], base.weights["layers.0.wq.weight"])


def test_hf_stream_matches_save_safetensors():
    """Der stückweise Schreiber erzeugt Byte für Byte dieselbe Datei wie save_safetensors."""
    from kern.safetensors_io import save_safetensors
    src = ex.load_source(make_model_dir("m_tied_pad", tie=True, pad_vocab=64, seed=1))
    full = {k: v for k, v in ex.hf_state_dict(src).items()}
    for dtype, st_dtype, ref in (("float32", "F32", full), ("bfloat16", "BF16", full),
                                 ("float16", "F16", {k: v.astype(np.float16) for k, v in full.items()})):
        a, b = os.path.join(_tmp_root(), f"a_{dtype}.st"), os.path.join(_tmp_root(), f"b_{dtype}.st")
        ex._write_safetensors_stream(a, ex.hf_state_dict(src), st_dtype, {"format": "pt"})
        save_safetensors(ref, b, metadata={"format": "pt"}, bf16=(dtype == "bfloat16"))
        assert open(a, "rb").read() == open(b, "rb").read(), dtype


def _eager_model(model_dir):
    """Vergleichsmodell auf dem einfachen Weg: alles lesen, umordnen, load_state_dict (ohne "meta")."""
    with open(os.path.join(model_dir, "config.json")) as f:
        cfg = ModelConfig.from_dict(json.load(f))
    with np.load(os.path.join(model_dir, "params.npz")) as z:
        sd = jax_to_torch_state({k: z[k] for k in z.files}, cfg)
    model = KernModel(cfg)
    model.load_state_dict(sd, strict=not cfg.tie_embeddings)
    return model.eval()


def test_load_model_lean():
    """load_model lädt speichersparend (Modell auf "meta", Tensor für Tensor) und rechnet bit-genau wie das
    einfache Laden - mit geteilten Embeddings, aus bf16-params.npz, mit anderem Datentyp, ohne Tokenizer."""
    x = torch.randint(0, _tok().vocab_size, (2, 20), generator=torch.Generator().manual_seed(3))
    from kern.safetensors_io import _bf16_bits
    bf16 = _variant_dir("lean_bf16", lambda k, v: _bf16_bits(v).view("V2"))
    for md in _model_variants() + [bf16]:
        a = _eager_model(md)
        for load in (load_model, ex.load_model_lean):
            b, cfg = load(md)
            assert not any(p.is_meta for p in b.parameters()) and not b.training and cfg == a.cfg
            assert all(p.dtype == torch.float32 for p in b.parameters())
            with torch.no_grad():
                assert torch.equal(a(x)[0], b(x)[0]), md
    b16, _ = load_model(make_model_dir("m_untied"), dtype=torch.bfloat16)
    assert all(p.dtype == torch.bfloat16 for p in b16.parameters())
    a_w = _eager_model(make_model_dir("m_untied")).layers[0].wq.weight
    assert torch.equal(b16.layers[0].wq.weight, a_w.to(torch.bfloat16))
    notok = os.path.join(_tmp_root(), "lean_ohne_tokenizer")
    os.makedirs(notok, exist_ok=True)
    for f in ("config.json", "params.npz"):
        shutil.copy(os.path.join(bf16, f), notok)
    assert load_model(notok)[1].n_layers == 2
    assert load_model(notok, device=torch.device("cpu"))[0].embed.weight.dtype == torch.float32


def test_default_dtype():
    """CPU float32; GPU bfloat16 nur mit echter Hardware (ab Capability 8, also Ampere), sonst fp16 - auch
    wenn torch bf16 nur nachbilden kann (T4/P100). kern.evals (--dtype auto) wählt genauso."""
    from unittest import mock
    from kern.evals import _resolve_dtype
    from kern.model_torch import default_dtype
    assert default_dtype("cpu") == torch.float32 and _resolve_dtype("auto", "cpu") == torch.float32
    for cap, want in (((6, 0), torch.float16), ((7, 5), torch.float16), ((8, 0), torch.bfloat16),
                      ((9, 0), torch.bfloat16)):
        with mock.patch.object(torch.cuda, "is_available", return_value=True), \
                mock.patch.object(torch.cuda, "get_device_capability", return_value=cap), \
                mock.patch.object(torch.cuda, "is_bf16_supported", return_value=True):
            assert default_dtype("cuda") == want, cap
            assert default_dtype(torch.device("cuda:1")) == want, cap
            assert _resolve_dtype("auto", "cuda") == want, cap
    with mock.patch.object(torch.cuda, "is_available", return_value=False):
        assert default_dtype("cuda") == torch.float16  # Laden scheitert dann ohnehin mit klarer Meldung
    # Gerätenummer, die es nicht gibt (--device cuda:5): kein Abbruch mit Stacktrace schon bei der Wahl des
    # Datentyps, sondern die übliche Meldung beim Laden
    from kern.chat import BackendError, LocalBackend
    with mock.patch.object(torch.cuda, "is_available", return_value=True), \
            mock.patch.object(torch.cuda, "get_device_capability", side_effect=AssertionError("Invalid device id")):
        assert default_dtype("cuda:5") == torch.float16 and _resolve_dtype("auto", "cuda:5") == torch.float16
        try:
            LocalBackend(make_model_dir("m_untied"), device="cuda:5")
            raise AssertionError("BackendError erwartet")
        except BackendError as e:
            assert "Modell konnte nicht geladen werden" in str(e), e
    assert _resolve_dtype("bf16", "cuda") == torch.bfloat16  # ausdrückliche Wahl gilt


def test_load_model_errors():
    """Passen Gewichte und config.json nicht zusammen oder ist die Datei kaputt, gibt es klare Fehler."""
    from kern.safetensors_io import save_safetensors
    md = make_model_dir("m_untied")
    src = ex.load_source(md)

    def expect(d, needle, exc=ValueError):
        try:
            load_model(d)
        except exc as e:
            assert needle in str(e), str(e)
            return
        raise AssertionError(f"{d}: Fehler erwartet")

    def variant(name, cfg_change=None, files=("config.json",)):
        d = os.path.join(_tmp_root(), name)
        os.makedirs(d, exist_ok=True)
        for f in files:
            shutil.copy(os.path.join(md, f), d)
        if cfg_change:
            c = json.load(open(os.path.join(d, "config.json")))
            c.update(cfg_change)
            save_json(c, os.path.join(d, "config.json"))
        return d

    expect(variant("err_dim", {"d_model": 128}, ("config.json", "params.npz")), "passen nicht zu config.json")
    expect(variant("err_layers", {"n_layers": 1}, ("config.json", "params.npz")), "Schichten")
    # Datentyp im Kopf passt nicht zur Datenlänge: nie still die Nachbardaten mitlesen
    d = variant("err_st_len")
    st = os.path.join(d, "kern.safetensors")
    save_safetensors(src.weights, st, bf16=True)
    with open(st, "rb") as f:
        raw = f.read()
    n = struct.unpack("<Q", raw[:8])[0]
    head = json.loads(raw[8:8 + n])
    head["layers.0.wq.weight"]["dtype"] = "F32"
    hj = json.dumps(head, separators=(",", ":")).encode("utf-8")
    hj += b" " * ((8 - len(hj) % 8) % 8)
    with open(st, "wb") as f:
        f.write(struct.pack("<Q", len(hj)) + hj + raw[8 + n:])
    expect(d, "Datenlänge passt nicht")
    d = variant("err_st", {"n_layers": 1})  # mehr Schichten in den Gewichten als in config.json
    save_safetensors(src.weights, os.path.join(d, "kern.safetensors"))
    expect(d, "unerwartet")
    d = variant("err_npz")
    with open(os.path.join(d, "params.npz"), "wb") as f:
        f.write(b"kaputt")
    expect(d, "keine gültige .npz-Datei")
    d = variant("err_stk")
    with open(os.path.join(d, "kern.safetensors"), "wb") as f:
        f.write(b"kaputt" * 3)
    expect(d, "keine gültige safetensors-Datei")
    expect(variant("err_leer"), "Keine Gewichte", FileNotFoundError)


def test_large_model_guards_and_disk_plan():
    """Große Modelle: nie float32 auf Platte; bei knappem Platz bleibt f16 nur Zwischendatei."""
    if _gguf_mod() is None:
        return _skip("gguf-py nicht verfügbar")
    md = make_model_dir("m_untied")
    base = os.path.join(_tmp_root(), "large")
    with _Env(large=1000):
        assert ex.is_large(ex.load_source(md).cfg)
        for kw in (dict(formats=["hf"], hf_dtype="float32"), dict(formats=["gguf"], quants=["f32"])):
            try:
                ex.export_all(md, os.path.join(base, "no"), verbose=False, **kw)
                raise AssertionError("Fehler erwartet")
            except ValueError as e:
                assert "float32" in str(e) or "F32" in str(e), e
        for fn in (lambda: ex.export_gguf(md, os.path.join(base, "x.gguf"), "f32", verbose=False),
                   lambda: ex.export_hf(md, os.path.join(base, "xhf"), dtype="float32", verbose=False)):
            try:
                fn()
                raise AssertionError("Fehler erwartet")
            except ValueError as e:
                assert "nicht" in str(e), e
        assert not os.path.exists(os.path.join(base, "no", "gguf")) and not os.path.exists(os.path.join(base, "xhf"))
    cfg = ex.load_source(md).cfg
    sizes = ex.estimate_sizes(cfg, ["f16", "q8_0"])
    # Grenze knapp unter f16 + q8_0: f16 entsteht nur in tmp_dir und wird gelöscht
    have_q = _llama("llama-quantize") is not None
    out, tmp = os.path.join(base, "tight"), os.path.join(base, "tight_tmp")
    res = ex.export_all(md, out, formats=["gguf"], quants=["f16", "q8_0"], verbose=False, tmp_dir=tmp,
                        max_out_bytes=sizes["q8_0"] + sizes["f16"] - 1)
    assert [os.path.basename(p) for p in res["gguf"]] == ["aqua-2.0-q8_0.gguf"], res
    assert _files_below(out) == ["gguf/Modelfile", "gguf/aqua-2.0-q8_0.gguf"], _files_below(out)
    if have_q:
        assert os.path.isdir(tmp) and os.listdir(tmp) == []
    r = _gguf_mod().GGUFReader(res["gguf"][0])
    assert r.fields["general.file_type"].contents() == int(_gguf_mod().LlamaFileType.MOSTLY_Q8_0)
    # passt gar nicht: Fehler vor jedem Schreiben
    out = os.path.join(base, "full")
    try:
        ex.export_all(md, out, formats=["hf", "gguf"], quants=["q8_0"], verbose=False, max_out_bytes=1000)
        raise AssertionError("Fehler erwartet")
    except OSError as e:
        assert "Zu wenig Platz" in str(e)
    assert _files_below(out) == []
    # gleiches Dateisystem: Ausgaben und Zwischendatei müssen gleichzeitig passen
    cfg = ex.load_source(md).cfg
    need = ex.estimate_sizes(cfg, ["f16"])["f16"] + ex.estimate_sizes(cfg, ["q8_0"])["q8_0"]
    free_orig = ex._free_bytes
    try:
        ex._free_bytes = lambda path: need + ex._DISK_MARGIN - 10
        try:
            ex._plan_disk(cfg, ["q8_0"], None, base, base, None, True)
            raise AssertionError("Fehler erwartet")
        except OSError as e:
            assert "Zwischendatei" in str(e)
        ex._free_bytes = lambda path: need + ex._DISK_MARGIN + 10
        assert ex._plan_disk(cfg, ["q8_0"], None, base, base, None, True) is False
    finally:
        ex._free_bytes = free_orig
    # Schätzung für das geplante Modell (~3,5 Mrd.): Grenzen der Größenordnungen
    big = ModelConfig(vocab_size=49152, d_model=2560, n_layers=32, n_heads=32, n_kv_heads=8, head_dim=128,
                      ffn_dim=9728, max_seq_len=4096)
    e = ex.estimate_sizes(big, ["f16", "q8_0", "q4_k_m"], "bfloat16")
    assert 3.4e9 < big.num_params() < 3.6e9 and ex.is_large(big)
    assert 6.8e9 < e["f16"] < 7.1e9 and 3.6e9 < e["q8_0"] < 3.8e9 and 2.0e9 < e["q4_k_m"] < 2.4e9
    assert 6.8e9 < e["hf"] < 7.1e9 and e["f16"] + e["q8_0"] + e["q4_k_m"] < 19e9


def test_quantize_failure_falls_back():
    """Scheitert llama-quantize, entsteht q8_0 mit gguf-py; andere Typen werden (ohne strict_quant) ausgelassen."""
    if _gguf_mod() is None:
        return _skip("gguf-py nicht verfügbar")
    md = make_model_dir("m_untied")
    fake = os.path.join(_tmp_root(), "broken_bin")
    os.makedirs(fake, exist_ok=True)
    with open(os.path.join(fake, "llama-quantize"), "w") as f:
        f.write("#!/bin/sh\necho kaputt >&2\nexit 1\n")
    os.chmod(os.path.join(fake, "llama-quantize"), 0o755)
    with _Env(KERN_LLAMA_CPP_BIN=fake):
        out = os.path.join(_tmp_root(), "broken_q")
        res = ex.export_all(md, out, formats=["gguf"], quants=["f16", "q8_0", "q4_k_m"], strict_quant=False,
                            verbose=False)
        assert [os.path.basename(p) for p in res["gguf"]] == ["aqua-2.0-f16.gguf", "aqua-2.0-q8_0.gguf"], res
        assert _files_below(out) == ["gguf/Modelfile", "gguf/aqua-2.0-f16.gguf", "gguf/aqua-2.0-q8_0.gguf"]
        r = _run_cli(["--model", md, "--out", out + "2", "--formats", "gguf", "--quant", "q4_k_m,q8_0",
                      "--skip-failed-quant"])
        assert r.returncode == 0 and "kaputt" in r.stderr and "q4_k_m wird übersprungen" in r.stderr, r.stderr
        assert _files_below(out + "2") == ["gguf/Modelfile", "gguf/aqua-2.0-q8_0.gguf"]
        r = _run_cli(["--model", md, "--out", out + "3", "--formats", "gguf", "--quant", "q4_k_m"])
        assert r.returncode == 1 and "llama-quantize ist fehlgeschlagen" in r.stderr, r.stderr
        assert _files_below(out + "3") == []
        r = _run_cli(["--model", md, "--out", out + "4", "--max-out-gb", "viel"])
        assert r.returncode == 2 and "ungültiger Wert" in r.stderr, r.stderr


def test_nan_aborts_without_partial_files():
    """NaN in einer späteren Schicht wird beim Lesen erkannt; es bleibt keine halbe Datei zurück."""
    def poison(k, v):
        if k == "layers/w_up":
            v = v.copy()
            v[1, 3, 5] = np.nan
        return v
    d = _variant_dir("src_nan", poison)
    ex.load_source(d)  # Formen stimmen, Werte werden erst beim Lesen geprüft
    for formats in (["hf"], ["gguf"]):
        if formats == ["gguf"] and _gguf_mod() is None:
            continue
        out = os.path.join(_tmp_root(), "nan_" + formats[0])
        try:
            ex.export_all(d, out, formats=formats, quants=["f16"], verbose=False)
            raise AssertionError("Fehler erwartet")
        except ValueError as e:
            assert "NaN" in str(e) and "layers.1.w_up.weight" in str(e), e
        assert not [f for f in _files_below(out) if f.endswith((".gguf", ".safetensors", ".tmp"))], _files_below(out)


# ============================================================================ Vorführung und Export-Job
def _showcase():
    import importlib.util
    spec = importlib.util.spec_from_file_location("kern_showcase", os.path.join(ROOT, "scripts", "showcase.py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_showcase_questions():
    sc = _showcase()
    areas = {a: (kind, qs) for a, kind, qs in sc.AREAS}
    for a in ("Smalltalk", "Identität", "Wissen", "Rechtschreibung", "Python", "HTML", "CSS", "JavaScript",
              "Bash und Skripte", "SVG"):
        assert a in areas and len(areas[a][1]) >= 2, a
    assert 2 <= len(areas["SVG"][1]) <= 3 and areas["SVG"][0] == "code"
    assert sc.fenced("<svg><circle/></svg>", "code").startswith("```svg\n<svg>")
    assert sc.fenced("```python\nx = 1\n```", "code") == "```python\nx = 1\n```"
    assert sc.fenced("Paris ist die Hauptstadt.", "text") == "Paris ist die Hauptstadt."
    assert sc.fenced("def f(x):\n    return x", "code").startswith("```\ndef f")
    assert sc.fenced("", "text") == "_(keine Antwort)_"
    # abgeschnittene Codeblöcke und HTML-Kommentare dürfen den Rest der Datei nicht verschlucken
    assert sc.fenced("```python\ndef f():\n    pass", "code").endswith("pass\n```")
    assert sc.fenced("````\n```\ninnen", "code").endswith("innen\n````")
    assert sc.fenced("Er sagte <!-- und", "text").startswith("```html")
    assert sc.visible("a\x1b[31mb\r\nc\td") == "a\\x1b[31mb\nc\td"
    assert sc.endpoint_urls("http://h:1/v1/") == ("http://h:1/v1/chat/completions", "http://h:1/health")


def _modelfile_system():
    """Systemanweisung, die Ollama aus dem exportierten Modelfile voranstellt."""
    p = ex.write_modelfile("k.gguf", os.path.join(_tmp_root(), "mf_system", "Modelfile"))
    with open(p, encoding="utf-8") as f:
        return f.read().split('SYSTEM """', 1)[1].split('"""\n', 1)[0]


def test_showcase_endpoint():
    """--endpoint gegen eine nachgebaute OpenAI-API: Warten auf /health, Anfrage mit der Systemanweisung des
    Modelfiles und ohne Wiederholungsstrafe; --no-system und --note."""
    import threading
    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
    seen, health = [], []

    class H(BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def _send(self, code, obj):
            data = json.dumps(obj).encode()
            self.send_response(code)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self):
            health.append(self.path)
            self._send(503 if len(health) == 1 else 200, {})

        def do_POST(self):
            body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            seen.append((self.path, body))
            q = body["messages"][-1]["content"]
            if q in ("Bist du ChatGPT?", "Auf welchem Modell basierst du?"):  # kaputte Antworten
                self.send_response(200)
                self.send_header("Content-Length", "100" if q.startswith("Bist") else "7")
                self.end_headers()
                self.wfile.write(b"kaputt!")
                return
            text = "<svg xmlns='http://www.w3.org/2000/svg'><path/></svg>" if "SVG" in q else "Ich bin Aqua 2.0."
            self._send(200, {"choices": [{"message": {"content": text}, "finish_reason": "length"}],
                             "usage": {"completion_tokens": 7}, "timings": {"predicted_per_second": 12.5}})

    srv = ThreadingHTTPServer(("127.0.0.1", 0), H)
    th = threading.Thread(target=srv.serve_forever, daemon=True)
    th.start()
    try:
        out = os.path.join(_tmp_root(), "showcase_api.md")
        url = f"http://127.0.0.1:{srv.server_address[1]}"
        r = subprocess.run([sys.executable, os.path.join(ROOT, "scripts", "showcase.py"), "--endpoint", url + "/v1",
                            "--out", out, "--areas", "SVG,Identität", "--max-tokens", "50", "--wait", "30"],
                           capture_output=True, text=True, timeout=300, env=dict(os.environ, no_proxy="127.0.0.1"))
        assert r.returncode == 0, r.stderr[-3000:]
        n_default = len(seen)
        out2 = os.path.join(_tmp_root(), "showcase_api_ohne.md")
        r = subprocess.run([sys.executable, os.path.join(ROOT, "scripts", "showcase.py"), "--endpoint", url,
                            "--out", out2, "--areas", "Mathe", "--no-system", "--note", "Nur ein Zwischenstand"],
                           capture_output=True, text=True, timeout=300, env=dict(os.environ, no_proxy="127.0.0.1"))
        assert r.returncode == 0, r.stderr[-3000:]
    finally:
        srv.shutdown()
        srv.server_close()
    sc = _showcase()
    n = sum(len(qs) for a, _, qs in sc.AREAS if a in ("SVG", "Identität"))
    assert n_default == n and len(health) >= 2, (n_default, health)
    path, body = seen[0]
    assert path == "/v1/chat/completions"
    assert body["repeat_penalty"] == 1.0 and body["repetition_penalty"] == 1.0 and body["max_tokens"] == 50
    assert body["temperature"] == 0.0
    # Standard: jede Frage mit genau der Systemanweisung, die auch Ollama aus dem Modelfile voranstellt
    system = {"role": "system", "content": _modelfile_system()}
    for _, b in seen[:n]:
        assert [m["role"] for m in b["messages"]] == ["system", "user"] and b["messages"][0] == system, b
    for _, b in seen[n:]:  # --no-system
        assert [m["role"] for m in b["messages"]] == ["user"], b
    assert len(seen) == n + 2
    md = open(out, encoding="utf-8").read()
    assert md.count("**Frage:**") == n and "Wiederholungsstrafe 1" in md
    assert "mit Standard-Systemanweisung" in md and "ohne Systemanweisung" not in md and "Zwischenstand" not in md
    other = open(out2, encoding="utf-8").read()
    assert other.splitlines()[2] == "**Nur ein Zwischenstand**", other[:500]
    assert "ohne Systemanweisung in der Anfrage" in other and "mit Standard-Systemanweisung" not in other
    assert "```svg\n<svg" in md and "Ich bin Aqua 2.0." in md
    assert "7 Token in" in md and "12.5 Token/s" in md and "an der Höchstlänge abgeschnitten" in md
    # abgebrochene bzw. unlesbare Antworten werden vermerkt, die übrigen Fragen trotzdem gestellt
    assert md.count("Antwort nicht lesbar") == 2 and "IncompleteRead" in md and "JSONDecodeError" in md, md[-2000:]


def test_showcase_model_system_prompt():
    """--model: dieselben Token wie in Ollama (Modelfile) und python -m kern chat; --no-system ohne sie."""
    import argparse
    import kern.generate as kg
    from kern.__main__ import _system
    sc = _showcase()
    md = make_model_dir("m_untied")
    tok = Tokenizer.load(os.path.join(md, "tokenizer.json"))
    system = _modelfile_system()
    assert system == _system(argparse.Namespace(system=None, creator=None))  # python -m kern chat ohne --system
    seen, texts, orig = [], [], kg.generate
    kg.generate = lambda model, ids, **kw: seen.append(list(ids)) or []
    try:
        for extra in ([], ["--no-system"]):
            out = os.path.join(_tmp_root(), "showcase_system.md")
            sc.main(["--model", md, "--out", out, "--areas", "Mathe"] + extra)
            texts.append(open(out, encoding="utf-8").read())
    finally:
        kg.generate = orig
    user = {"role": "user", "content": dict((a, qs) for a, _, qs in sc.AREAS)["Mathe"][0]}
    assert len(seen) == 4
    assert seen[0] == tok.render_chat([{"role": "system", "content": system}, user])
    assert seen[2] == tok.render_chat([user])
    assert "mit Standard-Systemanweisung" in texts[0]
    assert "ohne Systemanweisung" in texts[1] and "mit Standard-Systemanweisung" not in texts[1]


def test_showcase_model_and_job_builds():
    """showcase.py --model mit dem Testmodell; export_job.py lässt sich mit allen Platzhaltern bauen."""
    md = make_model_dir("m_untied")
    out = os.path.join(_tmp_root(), "showcase_model.md")
    r = subprocess.run([sys.executable, os.path.join(ROOT, "scripts", "showcase.py"), "--model", md, "--out", out,
                        "--areas", "Mathe,SVG", "--max-tokens", "3"], capture_output=True, text=True, timeout=600)
    assert r.returncode == 0, r.stderr[-3000:]
    text = open(out, encoding="utf-8").read()
    assert text.count("**Frage:**") == 5 and "Mio. Parameter" in text and "mit Standard-Systemanweisung" in text
    built = os.path.join(_tmp_root(), "export_kernel.py")
    sets = ["FORMATS=auto", "QUANTS=f16,q8_0,q4_k_m", "EVAL_TASKS=hellaswag", "EVAL_LIMIT=10", "GEN_TASKS=",
            "GEN_LIMIT=0"]
    r = subprocess.run([sys.executable, os.path.join(ROOT, "kaggle", "build_kernel.py"),
                        os.path.join(ROOT, "kaggle", "jobs", "export_job.py"), "-o", built]
                       + [a for s in sets for a in ("--set", s)], capture_output=True, text=True)
    assert r.returncode == 0, r.stderr
    code = open(built, encoding="utf-8").read()
    compile(code, built, "exec")
    # die Vorführung im Kernel braucht showcase.py und kern.chat (Systemanweisung)
    blob = base64.b64decode(code.split('_KERN_ZIP = "', 1)[1].split('"', 1)[0])
    names = set(zipfile.ZipFile(io.BytesIO(blob)).namelist())
    assert {"kern/chat.py", "kern/export.py", "scripts/showcase.py"} <= names, sorted(names)


if __name__ == "__main__":
    t0 = __import__("time").time()
    failed = 0
    for name, fn in list(globals().items()):
        if name.startswith("test_") and callable(fn):
            print(f"[{name}]", flush=True)
            try:
                fn()
                print(f"ok {name}", flush=True)
            except Exception:  # alle Tests laufen lassen, Fehler am Ende zählen
                failed += 1
                import traceback
                traceback.print_exc()
                print(f"FEHLER {name}", flush=True)
    print(f"{'Alle Tests bestanden' if not failed else f'{failed} Test(s) fehlgeschlagen'} "
          f"({__import__('time').time() - t0:.0f} s)")
    sys.exit(1 if failed else 0)
