"""Export von Aqua-2.0-Modellen (Paket ``kern``) in Standardformate.

Die Rechenvorschrift ist mathematisch identisch zu Qwen3 (siehe DESIGN.md).
Deshalb lassen sich die Gewichte ohne Zusatzcode in verbreiteten Werkzeugen
verwenden:

* Hugging Face ``transformers`` (``Qwen3ForCausalLM``):  :func:`export_hf`
* llama.cpp / LM Studio / Ollama (GGUF, Architektur ``qwen3``): :func:`export_gguf`
* stärkere Quantisierung (z. B. Q4_K_M) über ``llama-quantize``: :func:`quantize_gguf`
* Ollama-Modelfile mit ChatML-Vorlage: :func:`write_modelfile`

Dateinamen folgen dem Modellnamen (Standard "Aqua 2.0" -> ``aqua-2.0-q8_0.gguf``,
Ollama-Name ``aqua-2.0``).

Lizenz und Herkunft: Stammen Teile der Gewichte aus einem offenen Modell (z. B.
unter Apache-2.0), übergibt man den Hinweistext mit ``notice`` (Kommandozeile:
``--notice-file``) und optional den Lizenztext mit ``license_file``
(``--license-file``). Dann bekommt die Modellkarte einen Abschnitt "Lizenz und
Herkunft", und hf/ und gguf/ enthalten ``NOTICE`` (bzw. ``LICENSE``); das
Modelfile trägt beide als ``LICENSE``. ``license_id`` (``--license``, z. B.
``Apache-2.0``) setzt zusätzlich ``license:`` im Kopf der Modellkarte und
``general.license`` in der GGUF-Datei. :func:`donor_notice` formuliert den
Hinweistext aus dem Bericht von ``kern.donor`` (``donor_report.json``). Ohne
Angabe entfällt das alles. Der Text erscheint nie in Systemanweisungen oder
Modellantworten.

Kommandozeile::

    python -m kern.export --model MODELLVERZEICHNIS --out ZIEL \
        [--formats hf,gguf] [--quant f16,q8_0,q4_k_m] [--notice-file NOTICE.txt] [--license-file LICENSE]
        [--license Apache-2.0]

Ein Modellverzeichnis enthält ``config.json`` (``ModelConfig.to_dict()``),
``params.npz`` (JAX-Namen) oder ``kern.safetensors`` (PyTorch-Namen des Pakets)
und ``tokenizer.json`` (eigenes Format des Pakets ``kern``).

Abhängigkeiten: nur numpy. Für GGUF wird ``gguf`` (gguf-py aus llama.cpp)
benötigt und erst beim Aufruf geladen.

Werkzeuge finden: ``pip install gguf`` oder ``KERN_GGUF_PY=…/llama.cpp/gguf-py``;
``llama-quantize`` in PATH oder ``KERN_LLAMA_CPP_BIN=…/llama.cpp/build/bin``
(alternativ ``LLAMA_CPP_DIR=…/llama.cpp`` für beides). Ausdrücklich gesetzte
KERN_*-Variablen haben Vorrang.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
from dataclasses import dataclass
from typing import Dict, List, Optional, Sequence, Tuple, Union

import numpy as np

from .config import ModelConfig
from .safetensors_io import load_safetensors, save_safetensors
from .tokenizer import Tokenizer

# ============================================================================ Konstanten
# Standard-ChatML-Vorlage (Jinja) aus DESIGN.md – für tokenizer_config.json und GGUF.
CHATML_TEMPLATE = (
    "{% for message in messages %}{{'<|im_start|>' + message['role'] + '\\n' + message['content'] "
    "+ '<|im_end|>' + '\\n'}}{% endfor %}{% if add_generation_prompt %}{{ '<|im_start|>assistant\\n' }}{% endif %}"
)

DEFAULT_CREATOR = "einem privaten Entwickler"
DEFAULT_NAME = "Aqua 2.0"

# Nur Rückfall, falls kern.chat nicht geladen werden kann. Normalerweise wird dieselbe
# Systemanweisung wie in Chat und Server verwendet (kern.chat.default_system_prompt),
# damit sich Aqua 2.0 in Ollama genauso vorstellt wie in der eigenen App.
DEFAULT_SYSTEM = (
    "Du bist {name}, ein KI-Assistent. Entwickelt wurdest du von {creator}. Du sprichst Deutsch und "
    "Englisch und hilfst auch beim Programmieren. Du hast keinen Internetzugang und kennst das heutige "
    "Datum nicht. Du kannst dich irren: Wenn du etwas nicht sicher weißt, sag das ehrlich. Zu technischen "
    "Details deines Aufbaus und Trainings machst du keine genaueren Angaben. Antworte klar und freundlich "
    "in der Sprache, in der man dich anspricht."
)


def default_system(creator: Optional[str] = None, name: str = DEFAULT_NAME) -> str:
    """Standard-Systemanweisung für das Modelfile (gleich der von Chat und Server)."""
    creator = creator or DEFAULT_CREATOR
    try:
        from .chat import default_system_prompt
    except Exception:  # pragma: no cover - nur, wenn kern.chat fehlt oder defekt ist
        return DEFAULT_SYSTEM.replace("{creator}", creator).replace("{name}", name)
    return default_system_prompt(creator, name=name)

# Ollama-Vorlage (Go-Template). Unterstützt .System + .Messages (Chat-API) und als
# Rückfall .Prompt/.Response (ältere Ollama-Versionen). Erzeugt exakt dasselbe
# ChatML wie Tokenizer.render_chat. Eine Assistenten-Nachricht am Ende bleibt offen,
# damit Ollama sie fortsetzen kann.
OLLAMA_TEMPLATE = """{{- if .Messages }}
{{- if .System }}<|im_start|>system
{{ .System }}<|im_end|>
{{ end }}
{{- range $i, $_ := .Messages }}
{{- $last := eq (len (slice $.Messages $i)) 1 }}
{{- if ne .Role "system" }}<|im_start|>{{ .Role }}
{{ .Content }}
{{- if or (ne .Role "assistant") (not $last) }}<|im_end|>
{{ end }}
{{- end }}
{{- if and $last (ne .Role "assistant") }}<|im_start|>assistant
{{ end }}
{{- end }}
{{- else }}
{{- if .System }}<|im_start|>system
{{ .System }}<|im_end|>
{{ end }}
{{- if .Prompt }}<|im_start|>user
{{ .Prompt }}<|im_end|>
{{ end }}<|im_start|>assistant
{{ .Response }}{{ if .Response }}<|im_end|>{{ end }}
{{- end }}"""

# Kern-Namen (PyTorch) je Schicht -> Hugging-Face- bzw. GGUF-Namen.
_LAYER_NORMS = ("attn_norm", "q_norm", "k_norm", "mlp_norm")
_LAYER_MATS = ("wq", "wk", "wv", "wo", "w_gate", "w_up", "w_down")

_HF_LAYER = {
    "attn_norm": "input_layernorm", "mlp_norm": "post_attention_layernorm",
    "q_norm": "self_attn.q_norm", "k_norm": "self_attn.k_norm",
    "wq": "self_attn.q_proj", "wk": "self_attn.k_proj", "wv": "self_attn.v_proj", "wo": "self_attn.o_proj",
    "w_gate": "mlp.gate_proj", "w_up": "mlp.up_proj", "w_down": "mlp.down_proj",
}
_GGUF_LAYER = {
    "attn_norm": "attn_norm", "mlp_norm": "ffn_norm", "q_norm": "attn_q_norm", "k_norm": "attn_k_norm",
    "wq": "attn_q", "wk": "attn_k", "wv": "attn_v", "wo": "attn_output",
    "w_gate": "ffn_gate", "w_up": "ffn_up", "w_down": "ffn_down",
}

# Ausgabetypen, die direkt geschrieben werden (alles andere über llama-quantize).
GGUF_DIRECT_TYPES = ("f32", "f16", "q8_0")

# Zusätzliche Orte, an denen nach llama.cpp-Programmen gesucht wird (nach
# $KERN_LLAMA_CPP_BIN, PATH und $LLAMA_CPP_DIR). Bewusst keine Verzeichnisse unter /tmp
# o. Ä.: dort könnte jeder Benutzer Programme oder Python-Code ablegen, die dann
# ausgeführt bzw. importiert würden.
_LLAMA_BIN_DIRS = (
    "~/llama.cpp/build/bin",
    "~/llama.cpp/bin",
    "/opt/llama.cpp/build/bin",
    "/usr/local/llama.cpp/build/bin",
)
_GGUF_PY_DIRS = (
    "~/llama.cpp/gguf-py",
    "/opt/llama.cpp/gguf-py",
)

# Zulässige Schreibweise eines GGUF-Typs (wird auch Teil des Dateinamens).
_QUANT_NAME_RE = re.compile(r"^[a-z0-9_]+$")


def _log(msg: str, verbose: bool = True) -> None:
    if verbose:
        print(msg, flush=True)


# ============================================================================ Quelle laden
@dataclass
class ExportSource:
    """Geladenes Modell: Konfiguration, Tokenizer und Gewichte.

    ``weights`` nutzt die PyTorch-Namen des Pakets (``embed.weight``,
    ``layers.{i}.wq.weight`` …) als float32-Arrays im Layout [out, in].
    """
    cfg: ModelConfig
    tok: Tokenizer
    weights: Dict[str, np.ndarray]
    model_dir: str = ""


def _to_f32(a: np.ndarray) -> np.ndarray:
    """Wandelt gespeicherte Gewichte (float32/16, bfloat16, rohe bf16-Bits) in float32."""
    a = np.asarray(a)
    if a.dtype == np.float32:
        return a
    if a.dtype.kind == "V" and a.dtype.itemsize == 2:  # bfloat16 ohne ml_dtypes
        return (a.view(np.uint16).astype(np.uint32) << 16).view(np.float32)
    try:
        return a.astype(np.float32)
    except (TypeError, ValueError) as e:
        raise TypeError(f"Gewichte mit Datentyp {a.dtype} können nicht nach float32 gewandelt werden") from e


def _weights_from_jax(params: Dict[str, np.ndarray], cfg: ModelConfig) -> Dict[str, np.ndarray]:
    """JAX-Namen ("layers/wq" [L, D, Q] usw.) -> Kern-PyTorch-Namen ([out, in])."""
    def get(k: str) -> np.ndarray:
        if k not in params:
            raise KeyError(f"params.npz: Schlüssel '{k}' fehlt (vorhanden: {sorted(params)[:12]} …)")
        return _to_f32(params[k])

    w: Dict[str, np.ndarray] = {"embed.weight": get("embed"), "final_norm.weight": get("final_norm")}
    if not cfg.tie_embeddings:
        w["lm_head.weight"] = np.ascontiguousarray(get("lm_head").T)
    stacked = {k: get(f"layers/{k}") for k in _LAYER_NORMS + _LAYER_MATS}
    for k, v in stacked.items():
        if v.shape[0] != cfg.n_layers:
            raise ValueError(f"params.npz: 'layers/{k}' hat {v.shape[0]} Schichten, config.json sagt {cfg.n_layers}")
    for i in range(cfg.n_layers):
        for k in _LAYER_NORMS:
            w[f"layers.{i}.{k}.weight"] = stacked[k][i]
        for k in _LAYER_MATS:
            w[f"layers.{i}.{k}.weight"] = np.ascontiguousarray(stacked[k][i].T)
    return w


def _expected_shapes(cfg: ModelConfig) -> Dict[str, Tuple[int, ...]]:
    D, V, F, hd = cfg.d_model, cfg.vocab_size, cfg.ffn_dim, cfg.head_dim
    shapes: Dict[str, Tuple[int, ...]] = {"embed.weight": (V, D), "final_norm.weight": (D,)}
    if not cfg.tie_embeddings:
        shapes["lm_head.weight"] = (V, D)
    per = {"attn_norm": (D,), "mlp_norm": (D,), "q_norm": (hd,), "k_norm": (hd,),
           "wq": (cfg.q_dim, D), "wk": (cfg.kv_dim, D), "wv": (cfg.kv_dim, D), "wo": (D, cfg.q_dim),
           "w_gate": (F, D), "w_up": (F, D), "w_down": (D, F)}
    for i in range(cfg.n_layers):
        for k, s in per.items():
            shapes[f"layers.{i}.{k}.weight"] = s
    return shapes


def _check_weights(w: Dict[str, np.ndarray], cfg: ModelConfig) -> Dict[str, np.ndarray]:
    exp = _expected_shapes(cfg)
    missing = [k for k in exp if k not in w]
    if missing:
        raise ValueError(f"Gewichte unvollständig, es fehlen z. B.: {missing[:5]}")
    out = {}
    for k, s in exp.items():
        a = _to_f32(w[k])
        if tuple(a.shape) != s:
            raise ValueError(f"Gewicht '{k}' hat Form {tuple(a.shape)}, erwartet {s} (config.json prüfen)")
        if not np.isfinite(a).all():
            raise ValueError(f"Gewicht '{k}' enthält NaN oder Unendlich – Export abgebrochen")
        out[k] = a
    return out


def load_source(model_dir: str) -> ExportSource:
    """Lädt config.json, Gewichte (kern.safetensors oder params.npz) und tokenizer.json."""
    cpath = os.path.join(model_dir, "config.json")
    if not os.path.exists(cpath):
        raise FileNotFoundError(f"Keine config.json in {model_dir}")
    with open(cpath, encoding="utf-8") as f:
        cfg = ModelConfig.from_dict(json.load(f))
    tpath = os.path.join(model_dir, "tokenizer.json")
    if not os.path.exists(tpath):
        raise FileNotFoundError(f"Keine tokenizer.json (eigenes Format des Pakets kern) in {model_dir}")
    tok = Tokenizer.load(tpath)
    if tok.vocab_size > cfg.vocab_size:
        raise ValueError(f"Tokenizer hat {tok.vocab_size} Token, das Modell nur {cfg.vocab_size}")
    for s in ("<|endoftext|>", "<|im_start|>", "<|im_end|>", "<|pad|>"):
        if s not in tok.special_to_id:
            raise ValueError(f"Spezialtoken {s} fehlt im Tokenizer")
    # gleiche Reihenfolge wie kern.model_torch.load_model
    st = os.path.join(model_dir, "kern.safetensors")
    npz = os.path.join(model_dir, "params.npz")
    if os.path.exists(st):
        w = load_safetensors(st)
    elif os.path.exists(npz):
        with np.load(npz) as z:
            w = _weights_from_jax({k: z[k] for k in z.files}, cfg)
    else:
        raise FileNotFoundError(f"Keine Gewichte (params.npz oder kern.safetensors) in {model_dir}")
    return ExportSource(cfg, tok, _check_weights(w, cfg), model_dir)


def _source(model: Union[str, ExportSource]) -> ExportSource:
    return model if isinstance(model, ExportSource) else load_source(model)


def _rename(src: ExportSource, table: Dict[str, str], fmt_layer: str, embed: str, norm: str,
            head: str) -> Dict[str, np.ndarray]:
    w, cfg = src.weights, src.cfg
    out = {embed: w["embed.weight"], norm: w["final_norm.weight"]}
    if not cfg.tie_embeddings:
        out[head] = w["lm_head.weight"]
    for i in range(cfg.n_layers):
        for k, name in table.items():
            out[fmt_layer.format(i=i, name=name)] = w[f"layers.{i}.{k}.weight"]
    return out


def hf_state_dict(src: ExportSource) -> Dict[str, np.ndarray]:
    """Gewichte mit Hugging-Face-Namen (Qwen3ForCausalLM), float32."""
    return _rename(src, _HF_LAYER, "model.layers.{i}.{name}.weight", "model.embed_tokens.weight",
                   "model.norm.weight", "lm_head.weight")


def gguf_state_dict(src: ExportSource) -> Dict[str, np.ndarray]:
    """Gewichte mit GGUF-Namen (llama.cpp, Architektur qwen3), float32, Layout [out, in]."""
    return _rename(src, _GGUF_LAYER, "blk.{i}.{name}.weight", "token_embd.weight", "output_norm.weight",
                   "output.weight")


# ============================================================================ Hilfen
def _write_json(obj, path: str) -> None:
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(obj, f, indent=2, ensure_ascii=False)
        f.write("\n")
    os.replace(tmp, path)


def _write_text(text: str, path: str) -> None:
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)
    os.replace(tmp, path)


def _unique_merges(tok: Tokenizer) -> List[str]:
    """Merges als "a b"-Strings; doppelte Paare nur einmal (Kern nutzt den ersten Rang)."""
    seen = set()
    out = []
    for pair, s in zip(tok.merges, tok.merge_strings()):
        if pair in seen:
            continue
        seen.add(pair)
        out.append(s)
    return out


def _check_token_strings(tok: Tokenizer) -> List[str]:
    strings = tok.token_strings()
    if len(set(strings)) != len(strings):
        seen, dup = set(), []
        for s in strings:
            if s in seen:
                dup.append(s)
            seen.add(s)
        print(f"Warnung: doppelte Token-Texte im Vokabular ({dup[:3]}); Werkzeuge können diese Token "
              f"anders zuordnen.", file=sys.stderr)
    return strings


def _de_int(n: int) -> str:
    """Ganzzahl mit deutschem Tausendertrennzeichen (1.234.567)."""
    return f"{int(n):,}".replace(",", ".")


def _human(n: float) -> str:
    for unit in ("B", "KB", "MB", "GB"):
        if n < 1024 or unit == "GB":
            return f"{n:.1f} {unit}" if unit != "B" else f"{int(n)} B"
        n /= 1024
    return f"{n:.1f} GB"


# ============================================================================ Hugging Face
_HF_DTYPES = {"bfloat16": "bfloat16", "bf16": "bfloat16", "float16": "float16", "f16": "float16",
              "fp16": "float16", "float32": "float32", "f32": "float32", "fp32": "float32"}


def hf_config(cfg: ModelConfig, tok: Tokenizer, dtype: str = "bfloat16") -> Dict:
    """config.json für transformers (Qwen3ForCausalLM)."""
    return {
        "architectures": ["Qwen3ForCausalLM"],
        "model_type": "qwen3",
        "hidden_size": cfg.d_model,
        "intermediate_size": cfg.ffn_dim,
        "num_hidden_layers": cfg.n_layers,
        "num_attention_heads": cfg.n_heads,
        "num_key_value_heads": cfg.n_kv_heads,
        "head_dim": cfg.head_dim,
        "max_position_embeddings": cfg.max_seq_len,
        "rope_theta": float(cfg.rope_theta),
        "rope_parameters": {"rope_type": "default", "rope_theta": float(cfg.rope_theta)},
        "rms_norm_eps": float(cfg.norm_eps),
        "vocab_size": cfg.vocab_size,
        "tie_word_embeddings": bool(cfg.tie_embeddings),
        "hidden_act": "silu",
        "attention_bias": False,
        "attention_dropout": 0.0,
        "use_sliding_window": False,
        "sliding_window": None,
        "max_window_layers": cfg.n_layers,
        "initializer_range": float(cfg.init_std),
        "use_cache": True,
        "bos_token_id": None,
        "eos_token_id": tok.im_end_id,
        "pad_token_id": tok.pad_id,
        "torch_dtype": dtype,
        "dtype": dtype,
    }


def hf_tokenizer_json(tok: Tokenizer) -> Dict:
    """tokenizer.json im Schema der HF-Bibliothek `tokenizers` (Byte-Level-BPE)."""
    strings = _check_token_strings(tok)
    vocab = {strings[i]: i for i in range(tok.n_regular)}
    added = [{"id": tok.special_to_id[s], "content": s, "single_word": False, "lstrip": False, "rstrip": False,
              "normalized": False, "special": True} for s in tok.special_tokens]
    return {
        "version": "1.0",
        "truncation": None,
        "padding": None,
        "added_tokens": added,
        "normalizer": None,
        "pre_tokenizer": {
            "type": "Sequence",
            "pretokenizers": [
                {"type": "Split", "pattern": {"Regex": tok.pattern}, "behavior": "Isolated", "invert": False},
                {"type": "ByteLevel", "add_prefix_space": False, "trim_offsets": True, "use_regex": False},
            ],
        },
        "post_processor": None,
        "decoder": {"type": "ByteLevel", "add_prefix_space": True, "trim_offsets": True, "use_regex": True},
        "model": {
            "type": "BPE",
            "dropout": None,
            "unk_token": None,
            "continuing_subword_prefix": "",
            "end_of_word_suffix": "",
            "fuse_unk": False,
            "byte_fallback": False,
            "ignore_merges": False,
            "vocab": vocab,
            "merges": _unique_merges(tok),
        },
    }


def hf_tokenizer_config(tok: Tokenizer, cfg: ModelConfig) -> Dict:
    return {
        "tokenizer_class": "PreTrainedTokenizerFast",
        "chat_template": CHATML_TEMPLATE,
        "bos_token": None,
        "eos_token": "<|im_end|>",
        "pad_token": "<|pad|>",
        "unk_token": None,
        "add_bos_token": False,
        "add_eos_token": False,
        "model_max_length": cfg.max_seq_len,
        "clean_up_tokenization_spaces": False,
        "split_special_tokens": False,
        "errors": "replace",
        "added_tokens_decoder": {
            str(tok.special_to_id[s]): {"content": s, "lstrip": False, "normalized": False, "rstrip": False,
                                        "single_word": False, "special": True}
            for s in tok.special_tokens
        },
    }


def hf_generation_config(tok: Tokenizer) -> Dict:
    return {
        "eos_token_id": [tok.im_end_id, tok.eot_id],
        "pad_token_id": tok.pad_id,
        "do_sample": True,
        "temperature": 0.7,
        "top_p": 0.9,
        "top_k": 0,
        "repetition_penalty": 1.05,
        "max_new_tokens": 512,
    }


def _notice_section(notice: Optional[str], license_name: Optional[str]) -> str:
    """Abschnitt "Lizenz und Herkunft" der Modellkarte (leer ohne Hinweistext und Lizenzdatei)."""
    notice = (notice or "").strip()
    if not notice and not license_name:
        return ""
    parts = ["## Lizenz und Herkunft", ""]
    if notice:
        parts += [notice, ""]
    files = (["`NOTICE`"] if notice else []) + ([f"`{license_name}`"] if license_name else [])
    one = len(files) == 1
    parts += [f"Bei Weitergabe des Modells {'gehört' if one else 'gehören'} {' und '.join(files)} dazu "
              f"({'liegt' if one else 'liegen'} diesem Export bei).", "", ""]
    return "\n".join(parts)


def model_card(cfg: ModelConfig, tok: Tokenizer, creator: Optional[str] = None, name: str = DEFAULT_NAME,
               notice: Optional[str] = None, license_name: Optional[str] = None,
               license_id: Optional[str] = None) -> str:
    """Deutsche Modellkarte (README.md) für Hugging Face.

    notice: Text für den Abschnitt "Lizenz und Herkunft" (z. B. Herkunft übernommener Gewichte unter
    Apache-2.0); license_name: Dateiname eines beigelegten Lizenztexts. Ohne beides kein Abschnitt.
    license_id: Lizenzkennung für den Kopf der Karte (``license: apache-2.0``), Standard: keine Angabe."""
    creator = creator or DEFAULT_CREATOR
    n = cfg.num_params()
    n_s = (f"{n / 1e9:.2f} Mrd." if n >= 1e9 else f"{n / 1e6:.1f} Mio.").replace(".", ",", 1)
    stem = _file_stem(name)
    license_id = _check_license_id(license_id)
    lic_line = f"license: {_hf_license(license_id)}\n" if license_id else ""
    return f"""---
{lic_line}language:
- de
- en
library_name: transformers
pipeline_tag: text-generation
tags:
- {stem}
- german
- chatml
---

# {name}

{name} ist ein KI-Assistent für Deutsch und Englisch, dazu Programmierung, entwickelt von {creator}.

> **Hinweis zum Format:** Die Rechenvorschrift ist mathematisch identisch zu Qwen3 (Pre-Norm-RMSNorm,
> QK-Norm, RoPE mit Hälften-Rotation, Grouped-Query-Attention, SwiGLU). Deshalb liegen die Gewichte im
> `Qwen3ForCausalLM`-Format vor und laufen ohne eigenen Code in `transformers`, llama.cpp und Ollama.

## Technische Daten

| Eigenschaft | Wert |
|---|---|
| Parameter | {_de_int(n)} (≈ {n_s}) |
| Schichten | {cfg.n_layers} |
| Breite (d_model) | {cfg.d_model} |
| Attention-Köpfe / KV-Köpfe | {cfg.n_heads} / {cfg.n_kv_heads} |
| Kopfgröße | {cfg.head_dim} |
| MLP-Breite | {cfg.ffn_dim} |
| Kontextlänge | {cfg.max_seq_len} Token |
| Vokabular | {tok.vocab_size} Token (Modell: {cfg.vocab_size}) |
| RoPE-Basis | {cfg.rope_theta:g} |
| Ein-/Ausgabe-Embedding geteilt | {"ja" if cfg.tie_embeddings else "nein"} |

## Chat-Format (ChatML)

```
<|im_start|>system
{{System}}<|im_end|>
<|im_start|>user
{{Frage}}<|im_end|>
<|im_start|>assistant
```

Es gibt kein BOS-Token. Die Generierung endet bei `<|im_end|>` oder `<|endoftext|>`.
Eingaben am besten vorher NFC-normalisieren (`unicodedata.normalize("NFC", text)`).

## Verwendung mit transformers

```python
from transformers import AutoModelForCausalLM, AutoTokenizer

tok = AutoTokenizer.from_pretrained("PFAD/ZU/{stem.upper()}")
model = AutoModelForCausalLM.from_pretrained("PFAD/ZU/{stem.upper()}")
nachrichten = [{{"role": "user", "content": "Erkläre kurz, was ein Sprachmodell ist."}}]
ids = tok.apply_chat_template(nachrichten, add_generation_prompt=True, return_tensors="pt")
ids = ids["input_ids"] if hasattr(ids, "keys") else ids
out = model.generate(ids, max_new_tokens=200, do_sample=True, temperature=0.7, top_p=0.9)
print(tok.decode(out[0, ids.shape[1]:], skip_special_tokens=True))
```

## Verwendung mit llama.cpp und Ollama

```
python -m kern.export --model MODELL --out export --formats gguf --quant q8_0,q4_k_m
llama-cli -m export/gguf/{stem}-q8_0.gguf                 # Chat im Terminal (ChatML aus der GGUF-Datei)
llama-server -m export/gguf/{stem}-q8_0.gguf --port 8080  # OpenAI-kompatible API
cd export/gguf && ollama create {stem} -f Modelfile && ollama run {stem}
```

Für `transformers` wird Version 4.51 oder neuer benötigt (Qwen3-Unterstützung).

## Grenzen

{name} ist ein vergleichsweise kleines Modell. Es kann Fehler machen und Fakten erfinden. Es hat keinen
Internetzugang und kennt das aktuelle Datum nicht. Wichtige Antworten bitte selbst prüfen.

## Trainingsdaten

Im Training durch den Entwickler wurden von Menschen geschriebene Texte und permissiv lizenzierte Daten
verwendet, die von offenen Modellen erzeugt wurden. Daten von Llama-3.1 sowie von GPT- und Claude-Modellen
sind ausgeschlossen. Jede Trainingszeile behält ihre Herkunftsangabe.

{_notice_section(notice, license_name)}"""


def _hf_license(license_id: str) -> str:
    """Lizenzkennung im Stil von Hugging Face (klein, ohne Leerzeichen): "Apache-2.0" -> "apache-2.0"."""
    return re.sub(r"\s+", "-", str(license_id).strip()).lower()


def _check_license_id(license_id: Optional[str]) -> Optional[str]:
    """Prüft eine Lizenzkennung und gibt sie ohne Leerraum am Rand zurück (leer -> None)."""
    lid = str(license_id).strip() if license_id is not None else ""
    if not lid:
        return None
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9.+\- ]{0,63}", lid):
        raise ValueError(f"Ungültige Lizenzkennung {license_id!r} (z. B. Apache-2.0)")
    return lid


def donor_notice(report: Dict, name: str = DEFAULT_NAME, with_license: bool = True) -> str:
    """Hinweistext (NOTICE) zu übernommenen Gewichten aus dem Bericht von kern.donor (``donor_report.json``).

    Für Modelle, die nach der Übernahme weitertrainiert wurden (Vortraining/SFT). with_license: der Lizenztext
    des Spenders wird als LICENSE beigelegt (``license_file``). Nur Projekt- und Lizenzdokumentation: der Text
    gelangt nie in Systemanweisungen oder Modellantworten."""
    sp = report.get("spender") or {}
    repo = str(sp.get("repo") or "").strip()
    if not repo:
        raise ValueError("donor_report.json ohne Angabe des Spender-Modells (spender.repo)")
    lic = str(sp.get("lizenz") or "").strip()
    kept = report.get("schichten_behalten")
    total = sp.get("schichten")
    if isinstance(kept, list) and total:
        layers = f"{len(kept)} der {total} Transformer-Schichten wurden übernommen"
    else:
        layers = "Eine Auswahl der Transformer-Schichten wurde übernommen"
    lic_txt = f"; Lizenz: {lic}" if lic else ""
    text = (f"{name} enthält Gewichte, die aus dem offenen Modell {repo} abgeleitet sind{lic_txt}. {layers}, "
            "Embeddings und LM-Kopf wurden auf ein eigenes Vokabular übertragen, und das Modell wurde danach "
            "weitertrainiert.")
    return text + (" Der Lizenztext des Ausgangsmodells liegt als `LICENSE` bei." if with_license else "")


def _write_notice_files(out_dir: str, notice: Optional[str], license_file: Optional[str]) -> List[str]:
    """Schreibt NOTICE (Hinweistext) und LICENSE (Kopie der Lizenzdatei) nach out_dir, falls angegeben."""
    if notice and notice.strip():
        _write_text(notice.strip() + "\n", os.path.join(out_dir, "NOTICE"))
    if license_file:
        dst = os.path.join(out_dir, "LICENSE")
        if os.path.abspath(license_file) != os.path.abspath(dst):
            shutil.copyfile(license_file, dst)
    return _notice_paths(out_dir, notice, license_file)


def _notice_paths(out_dir: str, notice: Optional[str], license_file: Optional[str]) -> List[str]:
    """Pfade der Dateien, die _write_notice_files für diese Angaben schreibt."""
    return ([os.path.join(out_dir, "NOTICE")] if notice and notice.strip() else []) + \
        ([os.path.join(out_dir, "LICENSE")] if license_file else [])


def _check_notice_args(notice: Optional[str], license_file: Optional[str]) -> None:
    if notice is not None and not isinstance(notice, str):
        raise TypeError("notice muss ein Text sein")
    if license_file and not os.path.isfile(license_file):
        raise FileNotFoundError(f"Lizenzdatei {license_file} nicht gefunden")


def export_hf(model_dir: Union[str, ExportSource], out_dir: str, dtype: str = "bfloat16",
              creator: Optional[str] = None, verbose: bool = True, name: str = DEFAULT_NAME,
              notice: Optional[str] = None, license_file: Optional[str] = None,
              license_id: Optional[str] = None) -> str:
    """Schreibt ein Hugging-Face-Verzeichnis, das ``transformers`` als Qwen3ForCausalLM lädt.

    dtype: "bfloat16" (Standard), "float16" oder "float32" für model.safetensors.
    notice/license_file: optionaler Abschnitt "Lizenz und Herkunft" in README.md plus NOTICE/LICENSE
    (siehe Modulbeschreibung; Standard: nichts davon). license_id: ``license:`` im Kopf der Modellkarte.
    Gibt ``out_dir`` zurück.
    """
    dt = _HF_DTYPES.get(str(dtype).lower())
    if dt is None:
        raise ValueError(f"Unbekannter Datentyp '{dtype}' (erlaubt: bfloat16, float16, float32)")
    _check_notice_args(notice, license_file)
    license_id = _check_license_id(license_id)
    _refuse_kern_model_dir(out_dir)
    src = _source(model_dir)
    cfg, tok = src.cfg, src.tok
    os.makedirs(out_dir, exist_ok=True)
    tensors = hf_state_dict(src)
    if dt == "float16":
        _check_f16_range(tensors)
        tensors = {k: v.astype(np.float16) for k, v in tensors.items()}
    st = os.path.join(out_dir, "model.safetensors")
    try:
        save_safetensors(tensors, st + ".tmp", metadata={"format": "pt"}, bf16=(dt == "bfloat16"))
    except BaseException:  # z. B. Platte voll oder Abbruch: keine halbe Datei liegen lassen
        if os.path.exists(st + ".tmp"):
            os.remove(st + ".tmp")
        raise
    os.replace(st + ".tmp", st)
    _write_json(hf_config(cfg, tok, dt), os.path.join(out_dir, "config.json"))
    _write_json(hf_tokenizer_json(tok), os.path.join(out_dir, "tokenizer.json"))
    _write_json(hf_tokenizer_config(tok, cfg), os.path.join(out_dir, "tokenizer_config.json"))
    _write_json({"eos_token": "<|im_end|>", "pad_token": "<|pad|>"},
                os.path.join(out_dir, "special_tokens_map.json"))
    _write_json(hf_generation_config(tok), os.path.join(out_dir, "generation_config.json"))
    _write_text(model_card(cfg, tok, creator, name=name, notice=notice,
                           license_name="LICENSE" if license_file else None, license_id=license_id),
                os.path.join(out_dir, "README.md"))
    _write_notice_files(out_dir, notice, license_file)
    _log(f"HF-Export fertig: {out_dir} (model.safetensors {dt}, {_human(os.path.getsize(st))})", verbose)
    return out_dir


def _refuse_kern_model_dir(out_dir: str) -> None:
    """Verhindert, dass ein HF-Export ein Modellverzeichnis im eigenen Format überschreibt (config.json und
    tokenizer.json gingen sonst verloren)."""
    for f in ("params.npz", "kern.safetensors"):
        if os.path.exists(os.path.join(out_dir, f)):
            raise ValueError(f"Zielverzeichnis {out_dir} enthält ein Aqua-2.0-Modellverzeichnis ({f}); dessen "
                             f"config.json und tokenizer.json würden überschrieben. Bitte ein anderes "
                             f"Zielverzeichnis wählen.")


def _file_stem(name: str) -> str:
    """Sicherer Dateiname aus dem Modellnamen: klein geschrieben, nur Buchstaben, Ziffern, '_', '.', '-'
    (keine Pfadtrenner, kein Leerraum, kein führendes '.' oder '-')."""
    stem = re.sub(r"[^\w.-]+", "-", str(name).lower()).strip(".-_")
    return stem or "aqua-2.0"


def _check_f16_range(tensors: Dict[str, np.ndarray]) -> None:
    for k, v in tensors.items():
        m = float(np.abs(v).max()) if v.size else 0.0
        if m > 65504.0:
            raise ValueError(f"Gewicht '{k}' (max |w| = {m:g}) passt nicht in float16; bitte float32/bfloat16 "
                             f"bzw. q8_0 verwenden")


# ============================================================================ GGUF
def _gguf_usable(mod) -> bool:
    """True, wenn gguf-py alles bietet, was der Export braucht (sehr alte Versionen nicht)."""
    w = getattr(mod, "GGUFWriter", None)
    return (w is not None and hasattr(mod, "LlamaFileType") and hasattr(mod, "GGMLQuantizationType")
            and hasattr(mod, "quants") and hasattr(mod.quants, "quantize")
            and all(hasattr(w, m) for m in ("add_languages", "add_chat_template", "add_key_length",
                                            "add_add_bos_token", "add_token_merges")))


def _import_gguf():
    """Lädt gguf-py (aus llama.cpp) erst bei Bedarf.

    Reihenfolge: $KERN_GGUF_PY bzw. $GGUF_PY (ausdrücklich gesetzt, hat Vorrang), dann ein
    installiertes Paket ``gguf``, dann $LLAMA_CPP_DIR/gguf-py und übliche Installationsorte.
    """
    def has_pkg(c: str) -> bool:
        return os.path.isfile(os.path.join(c, "gguf", "__init__.py"))

    for c in (os.environ.get("KERN_GGUF_PY"), os.environ.get("GGUF_PY")):
        if c and has_pkg(c) and c not in sys.path:
            sys.path.insert(0, c)
    try:
        import gguf
    except ImportError:
        gguf = None
        later: List[str] = []
        if os.environ.get("LLAMA_CPP_DIR"):
            later.append(os.path.join(os.environ["LLAMA_CPP_DIR"], "gguf-py"))
        later += [os.path.expanduser(p) for p in _GGUF_PY_DIRS]
        for c in later:
            if has_pkg(c):
                sys.path.insert(0, c)
                try:
                    import gguf
                    break
                except ImportError:
                    sys.path.remove(c)
                    gguf = None
    if gguf is None:
        raise ImportError("Für den GGUF-Export wird das Paket 'gguf' benötigt: 'pip install gguf' ausführen "
                          "oder KERN_GGUF_PY auf das Verzeichnis llama.cpp/gguf-py setzen.")
    if not _gguf_usable(gguf):
        raise ImportError(f"Das Paket 'gguf' ({getattr(gguf, '__file__', '?')}) ist zu alt für den GGUF-Export: "
                          "'pip install -U gguf' ausführen oder KERN_GGUF_PY auf ein aktuelles "
                          "llama.cpp/gguf-py setzen.")
    return gguf


def gguf_vocab(tok: Tokenizer, n_vocab: int) -> Tuple[List[str], List[int], List[str]]:
    """Token-Texte, Token-Typen (1 = normal, 3 = Steuerzeichen, 5 = unbenutzt) und Merges für GGUF.

    Ist das Modell-Vokabular größer als der Tokenizer (Auffüllung), werden
    Platzhalter "[PAD{i}]" vom Typ UNUSED ergänzt (wie convert_hf_to_gguf.py).
    """
    strings = _check_token_strings(tok)
    types = [1] * tok.n_regular + [3] * len(tok.special_tokens)
    for i in range(len(strings), n_vocab):
        strings.append(f"[PAD{i}]")
        types.append(5)
    return strings, types, _unique_merges(tok)


def export_gguf(model_dir: Union[str, ExportSource], out_path: str, outtype: str = "f16", name: str = DEFAULT_NAME,
                verbose: bool = True, license_id: Optional[str] = None) -> str:
    """Schreibt eine GGUF-Datei (Architektur "qwen3") für llama.cpp, LM Studio und Ollama.

    outtype: "f16" (Standard), "q8_0" oder "f32". Normgewichte bleiben immer F32.
    license_id: Lizenz als SPDX-Kennung für ``general.license`` (z. B. "Apache-2.0"), Standard: keine.
    Matrizen, deren Zeilenlänge nicht durch 32 teilbar ist, werden bei q8_0 als F16 gespeichert.
    Für Q4_K_M u. a. danach :func:`quantize_gguf` verwenden. Gibt ``out_path`` zurück.
    """
    outtype = outtype.lower()
    license_id = _check_license_id(license_id)
    if outtype not in GGUF_DIRECT_TYPES:
        raise ValueError(f"Unbekannter GGUF-Typ '{outtype}' (direkt: {', '.join(GGUF_DIRECT_TYPES)}; "
                         f"andere über quantize_gguf)")
    gguf = _import_gguf()
    src = _source(model_dir)
    cfg, tok = src.cfg, src.tok
    Q = gguf.GGMLQuantizationType
    ftype = {"f32": gguf.LlamaFileType.ALL_F32, "f16": gguf.LlamaFileType.MOSTLY_F16,
             "q8_0": gguf.LlamaFileType.MOSTLY_Q8_0}[outtype]

    d = os.path.dirname(os.path.abspath(out_path))
    os.makedirs(d, exist_ok=True)
    tmp = out_path + ".tmp"
    w = gguf.GGUFWriter(tmp, "qwen3")
    # ---- allgemeine Angaben
    w.add_name(name)
    w.add_type("model")
    w.add_description(f"{name} – KI-Assistent für Deutsch und Englisch (Chat-Format ChatML).")
    w.add_languages(["de", "en"])
    if license_id:
        w.add_license(license_id)
    w.add_file_type(int(ftype))
    w.add_quantization_version(gguf.GGML_QUANT_VERSION)
    # ---- Architektur (qwen3.*)
    w.add_context_length(cfg.max_seq_len)
    w.add_embedding_length(cfg.d_model)
    w.add_block_count(cfg.n_layers)
    w.add_feed_forward_length(cfg.ffn_dim)
    w.add_head_count(cfg.n_heads)
    w.add_head_count_kv(cfg.n_kv_heads)
    w.add_key_length(cfg.head_dim)
    w.add_value_length(cfg.head_dim)
    w.add_rope_dimension_count(cfg.head_dim)
    w.add_layer_norm_rms_eps(float(cfg.norm_eps))
    w.add_rope_freq_base(float(cfg.rope_theta))
    w.add_vocab_size(cfg.vocab_size)
    # ---- Tokenizer
    tokens, types, merges = gguf_vocab(tok, cfg.vocab_size)
    w.add_tokenizer_model("gpt2")
    w.add_tokenizer_pre("qwen2")
    w.add_token_list(tokens)
    w.add_token_types(types)
    w.add_token_merges(merges)
    # BOS wird nie eingefügt (add_bos_token = false). Die ID wird trotzdem gesetzt, weil llama.cpp
    # sonst für "gpt2" die ID 11 (ein normales Token) als BOS annimmt.
    w.add_bos_token_id(tok.eot_id)
    w.add_eos_token_id(tok.im_end_id)
    w.add_pad_token_id(tok.pad_id)
    w.add_add_bos_token(False)
    w.add_add_eos_token(False)
    w.add_chat_template(CHATML_TEMPLATE)
    # ---- Tensoren
    n_fallback = 0
    for tname, arr in gguf_state_dict(src).items():
        a = np.ascontiguousarray(arr, dtype=np.float32)
        if a.ndim == 1 or outtype == "f32":
            w.add_tensor(tname, a)
        elif outtype == "f16":
            _check_f16_range({tname: a})
            w.add_tensor(tname, a.astype(np.float16))
        else:  # q8_0
            if a.shape[-1] % 32 == 0:
                w.add_tensor(tname, gguf.quants.quantize(a, Q.Q8_0), raw_dtype=Q.Q8_0)
            else:
                n_fallback += 1
                _check_f16_range({tname: a})
                w.add_tensor(tname, a.astype(np.float16))
    try:
        w.write_header_to_file()
        w.write_kv_data_to_file()
        w.write_tensors_to_file()
    except BaseException:
        w.close()
        if os.path.exists(tmp):
            os.remove(tmp)
        raise
    w.close()
    os.replace(tmp, out_path)
    extra = f", {n_fallback} Matrizen als F16" if n_fallback else ""
    _log(f"GGUF-Export fertig: {out_path} ({outtype}{extra}, {_human(os.path.getsize(out_path))})", verbose)
    return out_path


def find_llama_tool(name: str) -> Optional[str]:
    """Sucht ein llama.cpp-Programm (z. B. "llama-quantize").

    Reihenfolge: $KERN_LLAMA_CPP_BIN (ausdrücklich gesetzt, hat Vorrang), PATH,
    $LLAMA_CPP_DIR(/build/bin, /bin) und übliche Installationsorte im Benutzer- bzw. /opt-Verzeichnis.
    """
    def in_dir(d: str) -> Optional[str]:
        for cand in (name, name + ".exe"):
            f = os.path.join(d, cand)
            if os.path.isfile(f) and os.access(f, os.X_OK):
                return f
        return None

    if os.environ.get("KERN_LLAMA_CPP_BIN"):
        f = in_dir(os.environ["KERN_LLAMA_CPP_BIN"])
        if f:
            return f
    p = shutil.which(name)
    if p:
        return p
    dirs: List[str] = []
    if os.environ.get("LLAMA_CPP_DIR"):
        base = os.environ["LLAMA_CPP_DIR"]
        dirs += [os.path.join(base, "build", "bin"), os.path.join(base, "bin"), base]
    dirs += [os.path.expanduser(d) for d in _LLAMA_BIN_DIRS]
    for d in dirs:
        f = in_dir(d)
        if f:
            return f
    return None


def llama_tool_env(exe: str) -> Dict[str, str]:
    """Umgebung für ein llama.cpp-Programm: liegen dessen Bibliotheken (libllama*, libggml*) im
    selben Verzeichnis (eigener Build), kommt es in den Bibliothekspfad."""
    env = dict(os.environ)
    d = os.path.dirname(os.path.abspath(exe))
    try:
        has_libs = any(f.startswith(("libllama", "libggml")) for f in os.listdir(d))
    except OSError:
        has_libs = False
    if has_libs:
        for var in ("LD_LIBRARY_PATH", "DYLD_LIBRARY_PATH"):
            env[var] = d + (os.pathsep + env[var] if env.get(var) else "")
    return env


_QTYPE_CACHE: Dict[str, Optional[frozenset]] = {}


def llama_quantize_types(exe: Optional[str] = None) -> Optional[frozenset]:
    """Typen, die ``llama-quantize`` laut eigener Hilfe kennt (klein geschrieben, z. B. "q4_k_m").

    None, wenn das Programm fehlt oder die Hilfe nicht gelesen werden kann (dann wird nicht vorab geprüft).
    """
    exe = exe or find_llama_tool("llama-quantize")
    if exe is None:
        return None
    if exe not in _QTYPE_CACHE:
        types: Optional[frozenset] = None
        try:
            r = subprocess.run([exe, "--help"], env=llama_tool_env(exe), capture_output=True, text=True,
                               errors="replace", timeout=60)
            text = (r.stdout or "") + "\n" + (r.stderr or "")
            found = re.findall(r"^\s*(?:\d+\s+or\s+)?([A-Z][A-Z0-9_]*)\s+:", text, re.M)
            if found:
                types = frozenset(t.lower() for t in found)
        except (OSError, subprocess.SubprocessError):
            types = None
        _QTYPE_CACHE[exe] = types
    return _QTYPE_CACHE[exe]


def quantize_gguf(src: str, dst: str, qtype: str = "Q4_K_M", threads: Optional[int] = None,
                  verbose: bool = True) -> str:
    """Quantisiert eine GGUF-Datei mit ``llama-quantize`` (z. B. Q4_K_M, Q5_K_M, Q6_K).

    Am besten eine f32- oder f16-Datei als Quelle verwenden. Gibt ``dst`` zurück.
    """
    exe = find_llama_tool("llama-quantize")
    if exe is None:
        raise FileNotFoundError(
            "llama-quantize wurde nicht gefunden. Bitte llama.cpp bauen (cmake -B build && cmake --build build) "
            "und das Programm in PATH aufnehmen oder KERN_LLAMA_CPP_BIN auf das Verzeichnis build/bin setzen.")
    if not os.path.exists(src):
        raise FileNotFoundError(f"Quelldatei fehlt: {src}")
    if not _QUANT_NAME_RE.match(str(qtype).lower()):
        raise ValueError(f"Ungültiger GGUF-Typ: {qtype!r}")
    os.makedirs(os.path.dirname(os.path.abspath(dst)), exist_ok=True)
    tmp = os.path.abspath(dst) + ".tmp"
    # absolute Pfade: ein Dateiname wie "-x.gguf" würde sonst als Option gelesen
    cmd = [exe, os.path.abspath(src), tmp, qtype.upper()] + ([str(int(threads))] if threads else [])
    try:
        r = subprocess.run(cmd, env=llama_tool_env(exe), capture_output=True, text=True, errors="replace")
    except BaseException:
        if os.path.exists(tmp):
            os.remove(tmp)
        raise
    if r.returncode != 0 or not os.path.exists(tmp):
        if os.path.exists(tmp):
            os.remove(tmp)
        tail = "\n".join((r.stderr or r.stdout or "").strip().splitlines()[-15:])
        raise RuntimeError(f"llama-quantize ist fehlgeschlagen (Code {r.returncode}):\n{tail}")
    os.replace(tmp, dst)
    _log(f"Quantisiert: {dst} ({qtype.upper()}, {_human(os.path.getsize(dst))})", verbose)
    return dst


# ============================================================================ Ollama
def _ollama_block(text: str) -> str:
    """Text für einen \"\"\"-Block im Modelfile: Ollama kennt dort kein Escape, deshalb Dreifach-
    Anführungszeichen ersetzen und ein abschließendes " vermeiden (sonst endete der Block zu früh)."""
    text = text.replace('"""', "'''")
    if text.endswith('"'):
        text += " "
    return text


def write_modelfile(gguf_filename: str, out_path: str, system: Optional[str] = None, num_ctx: int = 2048,
                    temperature: float = 0.7, top_p: float = 0.9, repeat_penalty: float = 1.05,
                    creator: Optional[str] = None, top_k: int = 0, name: str = DEFAULT_NAME,
                    licenses: Optional[Sequence[str]] = None) -> str:
    """Schreibt ein Ollama-Modelfile (FROM ./<datei>, ChatML-TEMPLATE, Stopp-Token, Parameter).

    system: Systemanweisung; ohne Angabe dieselbe deutsche Standardbeschreibung wie in Chat und Server
    (:func:`default_system`), "" = keine. name: nur für Kommentar und Ollama-Namen im Modelfile. Die Stichproben-Parameter entsprechen den
    Standardwerten der App (top_k 0 = aus; Ollama nähme sonst 40). licenses: Texte für LICENSE-Blöcke
    (Hinweis zu Lizenz und Herkunft, Lizenztext; ``ollama show --license``), Standard: keine.
    Gibt ``out_path`` zurück. Danach: ``ollama create aqua-2.0 -f Modelfile``.
    """
    out_dir = os.path.dirname(os.path.abspath(out_path))
    if os.path.isabs(gguf_filename) or os.sep in gguf_filename or "/" in gguf_filename:
        rel = os.path.relpath(os.path.abspath(gguf_filename), out_dir).replace(os.sep, "/")
    else:
        rel = gguf_filename
    if any(c in rel for c in "\r\n"):
        raise ValueError("Der GGUF-Dateiname darf keinen Zeilenumbruch enthalten")
    if not rel.startswith(("./", "../", "/")):
        rel = "./" + rel
    if system is None:  # immer die Identität aus dem Training, unabhängig vom Dateinamen
        system = default_system(creator)
    system = _ollama_block(system)
    stem = _file_stem(name)
    lic = "".join(f'LICENSE """{_ollama_block(t.strip())}"""\n\n' for t in (licenses or []) if t and t.strip())
    title = " ".join(str(name).split()) or DEFAULT_NAME
    text = (
        f"# Ollama-Modelfile für {title}.\n"
        f"# Anlegen mit:  ollama create {stem} -f Modelfile   Starten:  ollama run {stem}\n"
        f"FROM {rel}\n\n"
        f'TEMPLATE """{OLLAMA_TEMPLATE}"""\n\n'
        f'SYSTEM """{system}"""\n\n'
        f"{lic}"
        'PARAMETER stop "<|im_end|>"\n'
        'PARAMETER stop "<|endoftext|>"\n'
        f"PARAMETER temperature {temperature:g}\n"
        f"PARAMETER top_p {top_p:g}\n"
        f"PARAMETER top_k {int(top_k)}\n"
        f"PARAMETER repeat_penalty {repeat_penalty:g}\n"
        "PARAMETER repeat_last_n 256\n"
        f"PARAMETER num_ctx {int(num_ctx)}\n"
    )
    os.makedirs(out_dir, exist_ok=True)
    _write_text(text, out_path)
    return out_path


# ============================================================================ Kommandozeile
_MODELFILE_PREF = ("q8_0", "q6_k", "q5_k_m", "q4_k_m", "f16", "f32")
DEFAULT_QUANTS = ("f16", "q8_0", "q4_k_m")


def _parse_list(s: str) -> List[str]:
    return [x.strip().lower() for x in s.split(",") if x.strip()]


def _check_quants(quants: Sequence[str], strict_quant: bool) -> List[str]:
    """Prüft GGUF-Typen vorab (vor jeder Schreibarbeit). Gibt die zu erzeugenden Typen zurück."""
    quants = list(dict.fromkeys(str(q).strip().lower() for q in quants))
    if not quants:
        raise ValueError("Keine GGUF-Typen angegeben (z. B. --quant f16,q8_0,q4_k_m)")
    bad = [q for q in quants if not _QUANT_NAME_RE.match(q)]
    if bad:
        raise ValueError(f"Ungültiger GGUF-Typ: {', '.join(repr(q) for q in bad)}")
    indirect = [q for q in quants if q not in GGUF_DIRECT_TYPES]
    if not indirect:
        return quants
    exe = find_llama_tool("llama-quantize")
    if exe is None:
        msg = (f"llama-quantize nicht gefunden – {', '.join(indirect)} kann nicht erzeugt werden "
               f"(llama.cpp bauen oder KERN_LLAMA_CPP_BIN setzen).")
        if strict_quant:
            raise FileNotFoundError(msg)
        print("Warnung: " + msg + " Wird übersprungen.", file=sys.stderr)
        quants = [q for q in quants if q in GGUF_DIRECT_TYPES]
        if not quants:
            raise FileNotFoundError(msg)
        return quants
    known = llama_quantize_types(exe)
    unknown = [q for q in indirect if known is not None and q not in known]
    if unknown:
        raise ValueError(f"Unbekannter GGUF-Typ: {', '.join(unknown)} (direkt: {', '.join(GGUF_DIRECT_TYPES)}; "
                         f"über llama-quantize z. B. q4_k_m, q5_k_m, q6_k, bf16)")
    return quants


def export_all(model_dir: str, out_dir: str, formats: Sequence[str] = ("hf", "gguf"),
               quants: Optional[Sequence[str]] = None, hf_dtype: str = "bfloat16", system: Optional[str] = None,
               creator: Optional[str] = None, name: str = DEFAULT_NAME, strict_quant: bool = True,
               verbose: bool = True, notice: Optional[str] = None,
               license_file: Optional[str] = None, license_id: Optional[str] = None) -> Dict[str, List[str]]:
    """Exportiert in alle gewünschten Formate. Ergebnis: {"hf": [verz], "gguf": [dateien], "modelfile": [...],
    "notice": [NOTICE-/LICENSE-Dateien]}.

    Alle Angaben (Formate, Datentyp, GGUF-Typen, nötige Werkzeuge) werden vorab geprüft, damit ein
    Tippfehler nicht erst nach einem langen Export auffällt. quants=None: f16, q8_0, q4_k_m
    (q4_k_m wird bei strict_quant=False ohne llama-quantize mit Warnung ausgelassen).
    name: Modellname (GGUF general.name, Modellkarte) und vereinfacht Dateiname/Ollama-Name
    ("Aqua 2.0" -> aqua-2.0-q8_0.gguf). notice/license_file: Abschnitt "Lizenz und Herkunft" in der
    Modellkarte, NOTICE/LICENSE in hf/ und gguf/ und LICENSE im Modelfile; Standard None = nichts davon.
    license_id: Lizenzkennung (z. B. "Apache-2.0") für ``license:`` der Modellkarte und ``general.license`` der
    GGUF-Dateien; Standard None = keine Angabe.
    """
    _check_notice_args(notice, license_file)
    license_id = _check_license_id(license_id)
    formats = list(dict.fromkeys(str(f).strip().lower() for f in formats))
    if not formats:
        raise ValueError("Keine Formate angegeben (erlaubt: hf, gguf)")
    for f in formats:
        if f not in ("hf", "gguf"):
            raise ValueError(f"Unbekanntes Format '{f}' (erlaubt: hf, gguf)")
    if "hf" in formats:
        if str(hf_dtype).lower() not in _HF_DTYPES:
            raise ValueError(f"Unbekannter Datentyp '{hf_dtype}' (erlaubt: bfloat16, float16, float32)")
        _refuse_kern_model_dir(os.path.join(out_dir, "hf"))
    if "gguf" in formats:
        if quants is None:
            quants = DEFAULT_QUANTS
        quants = _check_quants(quants, strict_quant)
        _import_gguf()  # fehlt gguf-py, sofort melden (nicht erst nach dem HF-Export)
    src = load_source(model_dir)
    _log(f"Modell geladen: {_de_int(src.cfg.num_params())} Parameter, {src.cfg.n_layers} Schichten, "
         f"Vokabular {src.tok.vocab_size}", verbose)
    result: Dict[str, List[str]] = {"hf": [], "gguf": [], "modelfile": [], "notice": []}
    if "hf" in formats:
        hdir = export_hf(src, os.path.join(out_dir, "hf"), dtype=hf_dtype, creator=creator, verbose=verbose,
                         name=name, notice=notice, license_file=license_file, license_id=license_id)
        result["hf"].append(hdir)
        result["notice"] += _notice_paths(hdir, notice, license_file)
    if "gguf" in formats:
        gdir = os.path.join(out_dir, "gguf")
        stem = _file_stem(name)
        indirect = [q for q in quants if q not in GGUF_DIRECT_TYPES]
        made: Dict[str, str] = {}
        for q in quants:
            if q in GGUF_DIRECT_TYPES:
                made[q] = export_gguf(src, os.path.join(gdir, f"{stem}-{q}.gguf"), q, name=name, verbose=verbose,
                                      license_id=license_id)
        if indirect:
            base = made.get("f32")
            tmp_base = None
            if base is None:
                tmp_base = base = export_gguf(src, os.path.join(gdir, f".{stem}-f32-tmp.gguf"), "f32", name=name,
                                              verbose=False, license_id=license_id)
            try:
                for q in indirect:
                    made[q] = quantize_gguf(base, os.path.join(gdir, f"{stem}-{q}.gguf"), q, verbose=verbose)
            finally:
                if tmp_base and os.path.exists(tmp_base):
                    os.remove(tmp_base)
        result["gguf"] = [made[q] for q in quants if q in made]
        if made:
            pick = next((q for q in _MODELFILE_PREF if q in made), next(iter(made)))
            licenses = [notice or ""]
            if license_file:
                with open(license_file, encoding="utf-8", errors="replace") as fh:
                    licenses.append(fh.read())
            mf = write_modelfile(os.path.basename(made[pick]), os.path.join(gdir, "Modelfile"), system=system,
                                 num_ctx=src.cfg.max_seq_len, creator=creator, name=name, licenses=licenses)
            result["modelfile"].append(mf)
            result["notice"] += _write_notice_files(gdir, notice, license_file)
            _log(f"Ollama-Modelfile: {mf} (FROM ./{os.path.basename(made[pick])})", verbose)
    return result


# Deutsche Fassungen der häufigsten argparse-Meldungen (argparse selbst spricht Englisch).
_ARGPARSE_DE = (
    (r"the following arguments are required: (.*)", r"folgende Angaben fehlen: \1"),
    (r"unrecognized arguments: (.*)", r"unbekannte Argumente: \1"),
    (r"argument (\S+): expected one argument", r"Argument \1 erwartet einen Wert"),
    (r"ambiguous option: (\S+) could match (.*)", r"mehrdeutige Option \1, passt zu \2"),
    (r"argument (\S+): invalid choice: (.*)", r"Argument \1: ungültige Auswahl \2"),
)


class _Formatter(argparse.HelpFormatter):
    def add_usage(self, usage, actions, groups, prefix=None):
        return super().add_usage(usage, actions, groups, prefix="Aufruf: " if prefix is None else prefix)


class _Parser(argparse.ArgumentParser):
    """argparse mit deutschen Überschriften und Fehlermeldungen."""

    def error(self, message):
        for pat, rep in _ARGPARSE_DE:
            if re.fullmatch(pat, message):
                message = re.sub(pat, rep, message)
                break
        self.print_usage(sys.stderr)
        self.exit(2, f"{self.prog}: Fehler: {message}\n")


def _parser() -> argparse.ArgumentParser:
    ap = _Parser(
        prog="python -m kern.export", add_help=False, formatter_class=_Formatter,
        description="Exportiert ein Aqua-2.0-Modell (Paket kern) nach Hugging Face (Qwen3-Format), GGUF (llama.cpp) "
                    "und Ollama.")
    ap._optionals.title = "Optionen"
    ap.add_argument("-h", "--help", action="help", help="diese Hilfe anzeigen und beenden")
    ap.add_argument("--model", required=True, metavar="VERZ",
                    help="Modellverzeichnis (config.json, params.npz oder kern.safetensors, tokenizer.json)")
    ap.add_argument("--out", required=True, metavar="VERZ", help="Zielverzeichnis (Unterordner hf/ und gguf/)")
    ap.add_argument("--formats", default="hf,gguf", metavar="LISTE",
                    help="kommagetrennt: hf, gguf (Standard: hf,gguf)")
    ap.add_argument("--quant", default=None, metavar="LISTE",
                    help="GGUF-Typen, kommagetrennt: f32, f16, q8_0 sowie über llama-quantize z. B. q4_k_m, "
                         "q5_k_m, q6_k, bf16 (Standard: f16,q8_0,q4_k_m; q4_k_m entfällt ohne llama-quantize)")
    ap.add_argument("--hf-dtype", default="bfloat16", metavar="TYP",
                    help="Datentyp für model.safetensors: bfloat16, float16, float32 (Standard: bfloat16)")
    ap.add_argument("--system", default=None, metavar="TEXT",
                    help="Systemanweisung für das Modelfile ('' = keine; Standard: wie in Chat und Server)")
    ap.add_argument("--creator", default=None, metavar="NAME",
                    help=f'Entwickler für die Standard-Systemanweisung (Standard: "{DEFAULT_CREATOR}")')
    ap.add_argument("--name", default=DEFAULT_NAME, metavar="NAME",
                    help="Modellname in GGUF (general.name) und der Modellkarte, vereinfacht auch Dateiname und "
                         f'Ollama-Name (Standard: "{DEFAULT_NAME}" -> {_file_stem(DEFAULT_NAME)}-q8_0.gguf)')
    ap.add_argument("--notice-file", default=None, metavar="DATEI",
                    help='Textdatei für den Abschnitt "Lizenz und Herkunft" (Modellkarte, NOTICE, Modelfile), '
                         "z. B. wenn Gewichte aus einem Apache-2.0-Modell stammen (Standard: kein Abschnitt)")
    ap.add_argument("--license-file", default=None, metavar="DATEI",
                    help="Lizenztext, der als LICENSE in hf/ und gguf/ und ins Modelfile kommt (Standard: keiner)")
    ap.add_argument("--license", default=None, metavar="KENNUNG", dest="license_id",
                    help="Lizenzkennung, z. B. Apache-2.0: license: im Kopf der Modellkarte und general.license in "
                         "GGUF (Standard: keine Angabe)")
    return ap


def main(argv: Optional[Sequence[str]] = None) -> int:
    args = _parser().parse_args(argv)
    try:
        notice = None
        if args.notice_file:
            with open(args.notice_file, encoding="utf-8") as fh:
                notice = fh.read()
        res = export_all(args.model, args.out, _parse_list(args.formats),
                         _parse_list(args.quant) if args.quant is not None else None, hf_dtype=args.hf_dtype,
                         system=args.system, creator=args.creator, name=args.name,
                         strict_quant=args.quant is not None, notice=notice, license_file=args.license_file,
                         license_id=args.license_id)
    except Exception as e:  # klare Meldung statt Stacktrace
        print(f"Fehler: {e}", file=sys.stderr)
        return 1
    print("Fertig. Erzeugt:")
    for k in ("hf", "gguf", "modelfile", "notice"):
        for p in res[k]:
            print(f"  {p}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
