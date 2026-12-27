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

Große Modelle: Die Gewichte werden Tensor für Tensor gelesen und geschrieben (Speicher-Spitze etwa 8 Byte je
Gewicht des größten Tensors), nie als Ganzes in float32. Ab 1 Mrd. Parametern entsteht keine float32-Datei.
q8_0/q4_k_m macht llama-quantize aus einer f16-GGUF; wird es eng (``--max-out-gb``), ist diese nur eine
Zwischendatei in ``--tmp-dir``.

Kommandozeile::

    python -m kern.export --model MODELLVERZEICHNIS --out ZIEL \
        [--formats hf,gguf] [--quant f16,q8_0,q4_k_m] [--notice-file NOTICE.txt] [--license-file LICENSE]
        [--license Apache-2.0] [--tmp-dir VERZ] [--max-out-gb 19] [--skip-failed-quant] [--threads N]

Ein Modellverzeichnis enthält ``config.json`` (``ModelConfig.to_dict()``),
``params.npz`` (JAX-Namen; float32, float16 oder bfloat16) oder ``kern.safetensors`` (PyTorch-Namen des Pakets)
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
import struct
import subprocess
import sys
import time
from collections.abc import Mapping
from dataclasses import dataclass
from typing import Dict, List, Optional, Sequence, Tuple, Union

import numpy as np

from .config import ModelConfig
from .safetensors_io import _bf16_bits
from .tokenizer import Tokenizer
# Stückweises Lesen der Gewichte; _LAYER_* nutzt auch kern.donor über dieses Modul
from .weights import _LAYER_MATS, _LAYER_NORMS, LazyWeights, open_weights, read_config  # noqa: F401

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

# Darüber gilt ein Modell als groß: keine float32-Dateien (GGUF F32, HF float32), siehe is_large().
LARGE_MODEL_PARAMS = 1_000_000_000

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


class _Renamed(Mapping):
    """Dieselben Gewichte unter anderen Namen (ohne sie zu lesen)."""

    def __init__(self, base: Mapping, names: Dict[str, str]):
        self._base, self._names = base, names

    def __getitem__(self, name: str) -> np.ndarray:
        return self._base[self._names[name]]

    def __iter__(self):
        return iter(self._names)

    def __len__(self) -> int:
        return len(self._names)

    def __contains__(self, name) -> bool:
        return name in self._names

    def shape(self, name: str) -> Tuple[int, ...]:
        return _shape(self._base, self._names[name])


def _shape(weights: Mapping, name: str) -> Tuple[int, ...]:
    """Form eines Gewichts, möglichst ohne es zu lesen."""
    s = getattr(weights, "shape", None)
    return tuple(s(name)) if s else tuple(weights[name].shape)


@dataclass
class ExportSource:
    """Modell zum Exportieren: Konfiguration, Tokenizer und Gewichte.

    ``weights`` nutzt die PyTorch-Namen des Pakets (``embed.weight``,
    ``layers.{i}.wq.weight`` …) als float32-Arrays im Layout [out, in] und liest
    jeden Tensor erst beim Zugriff (siehe :class:`LazyWeights`).
    """
    cfg: ModelConfig
    tok: Tokenizer
    weights: Mapping
    model_dir: str = ""


def load_source(model_dir: str, tmp_dir: Optional[str] = None) -> ExportSource:
    """Lädt config.json und tokenizer.json und bereitet die Gewichte (kern.safetensors oder params.npz)
    zum stückweisen Lesen vor (Formen werden sofort geprüft, Werte beim Lesen). ``tmp_dir``: Platz für
    den seltenen Fall komprimierter .npz-Dateien."""
    cfg = read_config(model_dir)
    tpath = os.path.join(model_dir, "tokenizer.json")
    if not os.path.exists(tpath):
        raise FileNotFoundError(f"Keine tokenizer.json (eigenes Format des Pakets kern) in {model_dir}")
    tok = Tokenizer.load(tpath)
    if tok.vocab_size > cfg.vocab_size:
        raise ValueError(f"Tokenizer hat {tok.vocab_size} Token, das Modell nur {cfg.vocab_size}")
    for s in ("<|endoftext|>", "<|im_start|>", "<|im_end|>", "<|pad|>"):
        if s not in tok.special_to_id:
            raise ValueError(f"Spezialtoken {s} fehlt im Tokenizer")
    return ExportSource(cfg, tok, open_weights(model_dir, cfg, tmp_dir), model_dir)


def _source(model: Union[str, ExportSource]) -> ExportSource:
    return model if isinstance(model, ExportSource) else load_source(model)


def _rename(src: ExportSource, table: Dict[str, str], fmt_layer: str, embed: str, norm: str,
            head: str) -> Mapping:
    cfg = src.cfg
    names = {embed: "embed.weight", norm: "final_norm.weight"}
    if not cfg.tie_embeddings:
        names[head] = "lm_head.weight"
    for i in range(cfg.n_layers):
        for k, name in table.items():
            names[fmt_layer.format(i=i, name=name)] = f"layers.{i}.{k}.weight"
    return _Renamed(src.weights, names)


def hf_state_dict(src: ExportSource) -> Mapping:
    """Gewichte mit Hugging-Face-Namen (Qwen3ForCausalLM), float32, erst beim Zugriff gelesen."""
    return _rename(src, _HF_LAYER, "model.layers.{i}.{name}.weight", "model.embed_tokens.weight",
                   "model.norm.weight", "lm_head.weight")


def gguf_state_dict(src: ExportSource) -> Mapping:
    """Gewichte mit GGUF-Namen (llama.cpp, Architektur qwen3), float32, Layout [out, in], erst beim
    Zugriff gelesen."""
    return _rename(src, _GGUF_LAYER, "blk.{i}.{name}.weight", "token_embd.weight", "output_norm.weight",
                   "output.weight")


# ============================================================================ PyTorch
def load_model_lean(model_dir: str, device: str = "cpu", dtype=None):
    """Alter Name für kern.model_torch.load_model, das selbst speichersparend lädt."""
    from .model_torch import load_model
    return load_model(model_dir, device, dtype)


# ============================================================================ Größen
# Ungefähre Bytes je Gewicht (Matrizen); Normgewichte bleiben in GGUF immer F32.
_BYTES_PER_WEIGHT = {"f32": 4.0, "f16": 2.0, "bf16": 2.0, "q8_0": 34 / 32, "q6_k": 0.83, "q5_k_m": 0.72,
                     "q5_k_s": 0.70, "q4_k_m": 0.63, "q4_k_s": 0.60, "q4_0": 0.57, "q3_k_m": 0.50}


def is_large(cfg: ModelConfig) -> bool:
    """Große Modelle (> 1 Mrd. Parameter): keine float32-Dateien."""
    return cfg.num_params() > LARGE_MODEL_PARAMS


def estimate_sizes(cfg: ModelConfig, quants: Sequence[str] = ("f16", "q8_0", "q4_k_m"),
                   hf_dtype: Optional[str] = None) -> Dict[str, int]:
    """Ungefähre Dateigrößen in Bytes je GGUF-Typ, dazu "hf" (model.safetensors), falls ``hf_dtype``."""
    n = cfg.num_params()
    norms = cfg.d_model + cfg.n_layers * (2 * cfg.d_model + 2 * cfg.head_dim)
    meta = 64 * cfg.vocab_size  # Tokenizer und Kopfdaten in der GGUF-Datei (großzügig)
    out = {q: int((n - norms) * _BYTES_PER_WEIGHT.get(q, 2.0) + 4 * norms + meta) for q in quants}
    if hf_dtype:
        out["hf"] = int(n * (4 if _HF_DTYPES.get(str(hf_dtype).lower()) == "float32" else 2) + meta)
    return out


def _gb(n: float) -> str:
    return (f"{n / 1e9:.2f} GB" if n >= 1e9 else f"{n / 1e6:.1f} MB").replace(".", ",")


def _existing(path: str) -> str:
    """``path`` bzw. der nächste vorhandene Ordner darüber."""
    p = os.path.abspath(path)
    while not os.path.exists(p):
        p = os.path.dirname(p)
    return p


def _free_bytes(path: str) -> int:
    """Freier Platz auf dem Dateisystem von ``path`` (auch wenn der Ordner noch nicht existiert)."""
    return shutil.disk_usage(_existing(path)).free


def _same_filesystem(a: str, b: str) -> bool:
    return os.stat(_existing(a)).st_dev == os.stat(_existing(b)).st_dev


# Reserve auf der Zielplatte (Kopfdaten, Modellkarte, Tokenizer …)
_DISK_MARGIN = 100 * 10 ** 6


def _plan_disk(cfg: ModelConfig, quants: Sequence[str], hf_dtype: Optional[str], out_dir: str, tmp_dir: str,
               max_out_bytes: Optional[int], needs_base: bool) -> bool:
    """Prüft vorab, ob die Ausgaben in ``out_dir`` passen (freier Platz und ``max_out_bytes``), und gibt zurück,
    ob die f16-GGUF dort bleibt. Wird es knapp, entsteht sie nur als Zwischendatei in ``tmp_dir``."""
    sizes = estimate_sizes(cfg, quants, hf_dtype)
    limit = _free_bytes(out_dir) - _DISK_MARGIN
    if max_out_bytes:
        limit = min(limit, max_out_bytes)
    keep_f16 = "f16" in quants
    if sum(sizes.values()) > limit and keep_f16 and len([q for q in quants if q != "f16"]) > 0:
        keep_f16 = False
        print(f"Warnung: Platz knapp ({_gb(sum(sizes.values()))} Ausgaben, {_gb(limit)} verfügbar) - die f16-GGUF "
              f"wird nicht behalten.", file=sys.stderr)
    total = sum(v for k, v in sizes.items() if k != "f16" or keep_f16)
    if total > limit:
        raise OSError(f"Zu wenig Platz in {out_dir}: etwa {_gb(total)} nötig, {_gb(limit)} verfügbar "
                      f"(weniger --quant/--formats wählen)")
    if needs_base and not keep_f16:
        need = estimate_sizes(cfg, ["f16"])["f16"]
        free = _free_bytes(tmp_dir) - _DISK_MARGIN
        if _same_filesystem(tmp_dir, out_dir):  # Ausgaben und Zwischendatei brauchen gleichzeitig Platz
            free -= total
        if need > free:
            raise OSError(f"Zu wenig Platz für die Zwischendatei in {tmp_dir}: {_gb(need)} nötig, "
                          f"{_gb(free)} frei (--tmp-dir setzen)")
    return keep_f16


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
        "repetition_penalty": 1.0,
        "max_new_tokens": 1024,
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

> **Hinweis zum Format:** Die Gewichte liegen in einem verbreiteten Transformer-Format vor (Pre-Norm-RMSNorm,
> QK-Norm, RoPE mit Hälften-Rotation, Grouped-Query-Attention, SwiGLU) und laufen ohne eigenen Code in
> `transformers`, llama.cpp und Ollama.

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

Für `transformers` wird Version 4.51 oder neuer benötigt.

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


def donor_notice(report: Dict, name: str = DEFAULT_NAME, with_license: bool = True, license_name: str = "LICENSE",
                 trained: bool = True) -> str:
    """Hinweistext (NOTICE) zu übernommenen Gewichten aus dem Bericht von kern.donor (``donor_report.json``).

    with_license: der Lizenztext des Spenders liegt bei, und zwar unter ``license_name`` - im Export ``LICENSE``
    (``license_file``), in den Modellordnern der Trainingskette ``DONOR_LICENSE``. trained: Das Modell wurde
    nach der Übernahme schon weitertrainiert (Heilen/Vortraining/SFT); ``False`` für das Startmodell direkt aus
    kern.donor ("wird danach weitertrainiert"). Nur Projekt- und Lizenzdokumentation: der Text gelangt nie in
    Systemanweisungen oder Modellantworten."""
    sp = report.get("spender") or {}
    repo = str(sp.get("repo") or "").strip()
    if not repo:
        raise ValueError("donor_report.json ohne Angabe des Spender-Modells (spender.repo)")
    license_name = str(license_name or "").strip() or "LICENSE"
    if "`" in license_name or "\n" in license_name:
        raise ValueError(f"Ungültiger Dateiname der Lizenz: {license_name!r}")
    lic = str(sp.get("lizenz") or "").strip()
    kept = report.get("schichten_behalten")
    total = sp.get("schichten")
    if isinstance(kept, list) and total:
        layers = f"{len(kept)} der {total} Transformer-Schichten wurden übernommen"
    else:
        layers = "Eine Auswahl der Transformer-Schichten wurde übernommen"
    lic_txt = f"; Lizenz: {lic}" if lic else ""
    text = (f"{name} enthält Gewichte, die aus dem offenen Modell {repo} abgeleitet sind{lic_txt}. {layers}, "
            "Embeddings und LM-Kopf wurden auf ein eigenes Vokabular übertragen, und das Modell "
            + ("wurde danach weitertrainiert." if trained else "wird danach weitertrainiert."))
    return text + (f" Der Lizenztext des Ausgangsmodells liegt als `{license_name}` bei." if with_license else "")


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


def _write_safetensors_stream(path: str, tensors: Mapping, dtype: str, metadata: Dict[str, str]) -> None:
    """Schreibt dieselbe Datei wie safetensors_io.save_safetensors, liest und schreibt aber Tensor für
    Tensor. dtype: "BF16", "F16" oder "F32" (tensors liefert float32)."""
    names = sorted(tensors)
    size = 4 if dtype == "F32" else 2
    header: Dict = {"__metadata__": {k: str(v) for k, v in metadata.items()}}
    off = 0
    for name in names:
        shape = _shape(tensors, name)
        nbytes = int(np.prod(shape, dtype=np.int64)) * size
        header[name] = {"dtype": dtype, "shape": list(shape), "data_offsets": [off, off + nbytes]}
        off += nbytes
    hj = json.dumps(header, separators=(",", ":")).encode("utf-8")
    hj += b" " * ((8 - len(hj) % 8) % 8)
    with open(path, "wb") as f:
        f.write(struct.pack("<Q", len(hj)))
        f.write(hj)
        for name in names:
            a = tensors[name]
            if dtype == "BF16":
                a = _bf16_bits(a)
            elif dtype == "F16":
                _check_f16_range({name: a})
                a = a.astype(np.float16)
            f.write(memoryview(np.ascontiguousarray(a)).cast("B"))
            del a


def export_hf(model_dir: Union[str, ExportSource], out_dir: str, dtype: str = "bfloat16",
              creator: Optional[str] = None, verbose: bool = True, name: str = DEFAULT_NAME,
              notice: Optional[str] = None, license_file: Optional[str] = None,
              license_id: Optional[str] = None) -> str:
    """Schreibt ein Hugging-Face-Verzeichnis, das ``transformers`` als Qwen3ForCausalLM lädt.

    dtype: "bfloat16" (Standard), "float16" oder "float32" für model.safetensors (float32 nicht bei großen
    Modellen). Die Gewichte werden Tensor für Tensor geschrieben.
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
    if dt == "float32" and is_large(cfg):
        raise ValueError(f"float32 wird bei großen Modellen ({_de_int(cfg.num_params())} Parameter) nicht "
                         f"geschrieben; bitte bfloat16 oder float16")
    os.makedirs(out_dir, exist_ok=True)
    t0 = time.time()
    st = os.path.join(out_dir, "model.safetensors")
    try:
        _write_safetensors_stream(st + ".tmp", hf_state_dict(src),
                                  {"bfloat16": "BF16", "float16": "F16", "float32": "F32"}[dt], {"format": "pt"})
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
    _log(f"HF-Export fertig: {out_dir} (model.safetensors {dt}, {_human(os.path.getsize(st))}, "
         f"{time.time() - t0:.0f} s)", verbose)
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
                                            "add_add_bos_token", "add_token_merges", "add_tensor_info",
                                            "write_ti_data_to_file", "write_tensor_data")))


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

    outtype: "f16" (Standard), "q8_0" oder "f32" (nicht bei großen Modellen). Normgewichte bleiben immer
    F32. Die Gewichte werden Tensor für Tensor gelesen, umgewandelt und geschrieben.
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
    if outtype == "f32" and is_large(cfg):
        raise ValueError(f"GGUF F32 wird bei großen Modellen ({_de_int(cfg.num_params())} Parameter) nicht "
                         f"geschrieben; bitte f16 verwenden")
    Q = gguf.GGMLQuantizationType
    ftype = {"f32": gguf.LlamaFileType.ALL_F32, "f16": gguf.LlamaFileType.MOSTLY_F16,
             "q8_0": gguf.LlamaFileType.MOSTLY_Q8_0}[outtype]

    d = os.path.dirname(os.path.abspath(out_path))
    os.makedirs(d, exist_ok=True)
    t0 = time.time()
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
    # ---- Tensoren: erst alle Angaben (nur Formen), dann die Daten einzeln
    tensors = gguf_state_dict(src)
    plan: List[Tuple[str, str]] = []
    n_fallback = 0
    for tname in tensors:
        shape = _shape(tensors, tname)
        n = int(np.prod(shape, dtype=np.int64))
        kind = "f32" if len(shape) == 1 else outtype
        if kind == "q8_0" and shape[-1] % 32:
            kind = "f16"
            n_fallback += 1
        if kind == "f32":
            w.add_tensor_info(tname, shape, np.dtype(np.float32), 4 * n)
        elif kind == "f16":
            w.add_tensor_info(tname, shape, np.dtype(np.float16), 2 * n)
        else:  # Q8_0: je 32 Werte 34 Byte
            bshape = (*shape[:-1], shape[-1] // 32 * 34)
            w.add_tensor_info(tname, bshape, np.dtype(np.uint8), int(np.prod(bshape, dtype=np.int64)), raw_dtype=Q.Q8_0)
        plan.append((tname, kind))
    try:
        w.write_header_to_file()
        w.write_kv_data_to_file()
        w.write_ti_data_to_file()
        for tname, kind in plan:
            a = tensors[tname]
            if kind == "f16":
                _check_f16_range({tname: a})
                a = a.astype(np.float16)
            elif kind == "q8_0":
                a = gguf.quants.quantize(a, Q.Q8_0)
            w.write_tensor_data(a)
            del a
        w.close()
    except BaseException:
        w.close()
        if os.path.exists(tmp):
            os.remove(tmp)
        raise
    os.replace(tmp, out_path)
    extra = f", {n_fallback} Matrizen als F16" if n_fallback else ""
    _log(f"GGUF-Export fertig: {out_path} ({outtype}{extra}, {_human(os.path.getsize(out_path))}, "
         f"{time.time() - t0:.0f} s)", verbose)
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


def write_modelfile(gguf_filename: str, out_path: str, system: Optional[str] = None, num_ctx: int = 4096,
                    temperature: float = 0.7, top_p: float = 0.9, repeat_penalty: float = 1.0,
                    creator: Optional[str] = None, top_k: int = 0, name: str = DEFAULT_NAME,
                    licenses: Optional[Sequence[str]] = None) -> str:
    """Schreibt ein Ollama-Modelfile (FROM ./<datei>, ChatML-TEMPLATE, Stopp-Token, Parameter).

    system: Systemanweisung; ohne Angabe dieselbe deutsche Standardbeschreibung wie in Chat und Server
    (:func:`default_system`), "" = keine. name: nur für Kommentar und Ollama-Namen im Modelfile.
    Stichproben: top_k 0 = aus (Ollama nähme sonst 40), repeat_penalty 1.0 = aus (Ollama nähme sonst 1.1, das
    stört Code, SVG und Rechtschreibaufgaben). num_ctx: Kontextlänge des Modells. licenses: Texte für LICENSE-Blöcke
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
               license_file: Optional[str] = None, license_id: Optional[str] = None,
               tmp_dir: Optional[str] = None, max_out_bytes: Optional[int] = None,
               threads: Optional[int] = None) -> Dict[str, List[str]]:
    """Exportiert in alle gewünschten Formate. Ergebnis: {"hf": [verz], "gguf": [dateien], "modelfile": [...],
    "notice": [NOTICE-/LICENSE-Dateien]}.

    Alle Angaben (Formate, Datentyp, GGUF-Typen, nötige Werkzeuge, Platz) werden vorab geprüft, damit ein
    Fehler nicht erst nach einem langen Export auffällt. quants=None: f16, q8_0, q4_k_m.
    Ist llama-quantize vorhanden, entstehen q8_0, q4_k_m usw. aus einer f16-GGUF (bzw. f32, falls
    verlangt); ist f16 nicht verlangt oder der Platz knapp, ist sie nur eine Zwischendatei in ``tmp_dir``
    (Standard: Zielordner). Ohne llama-quantize entsteht q8_0 direkt (gguf-py). strict_quant=False:
    Typen, die llama-quantize braucht, werden bei fehlendem oder fehlschlagendem Werkzeug mit Warnung
    ausgelassen. max_out_bytes: Obergrenze für die Ausgabe (z. B. 20-GB-Grenze auf Kaggle).
    name: Modellname (GGUF general.name, Modellkarte) und vereinfacht Dateiname/Ollama-Name
    ("Aqua 2.0" -> aqua-2.0-q8_0.gguf). notice/license_file: Abschnitt "Lizenz und Herkunft" in der
    Modellkarte, NOTICE/LICENSE in hf/ und gguf/ und LICENSE im Modelfile; Standard None = nichts davon.
    license_id: Lizenzkennung (z. B. "Apache-2.0") für ``license:`` der Modellkarte und ``general.license`` der
    GGUF-Dateien; Standard None = keine Angabe. Große Modelle (> 1 Mrd. Parameter): kein float32.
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
    else:
        quants = []
    src = load_source(model_dir, tmp_dir)
    cfg = src.cfg
    _log(f"Modell geladen: {_de_int(cfg.num_params())} Parameter, {cfg.n_layers} Schichten, "
         f"Vokabular {src.tok.vocab_size}", verbose)
    if is_large(cfg):
        if "hf" in formats and _HF_DTYPES[str(hf_dtype).lower()] == "float32":
            raise ValueError("Großes Modell: kein float32 für Hugging Face (bfloat16 oder float16 wählen)")
        if "f32" in quants:
            raise ValueError("Großes Modell: keine GGUF F32 (f16 wählen)")
    gdir = os.path.join(out_dir, "gguf")
    wdir = tmp_dir or gdir
    exe = find_llama_tool("llama-quantize") if quants else None
    via = [q for q in quants if q not in ("f32", "f16") and (exe or q not in GGUF_DIRECT_TYPES)]
    os.makedirs(out_dir, exist_ok=True)
    keep_f16 = _plan_disk(cfg, quants, hf_dtype if "hf" in formats else None, out_dir, wdir, max_out_bytes,
                          needs_base=bool(via) and "f32" not in quants)
    sizes = estimate_sizes(cfg, quants, hf_dtype if "hf" in formats else None)
    _log("Geschätzte Größen: " + ", ".join(f"{k} {_gb(v)}" for k, v in sizes.items())
         + ("" if keep_f16 or "f16" not in quants else " (f16 nur Zwischendatei)"), verbose)
    result: Dict[str, List[str]] = {"hf": [], "gguf": [], "modelfile": [], "notice": []}
    if "hf" in formats:
        hdir = export_hf(src, os.path.join(out_dir, "hf"), dtype=hf_dtype, creator=creator, verbose=verbose,
                         name=name, notice=notice, license_file=license_file, license_id=license_id)
        result["hf"].append(hdir)
        result["notice"] += _notice_paths(hdir, notice, license_file)
    if "gguf" in formats:
        stem = _file_stem(name)
        made: Dict[str, str] = {}
        for q in quants:
            if q not in via and (q != "f16" or keep_f16):
                made[q] = export_gguf(src, os.path.join(gdir, f"{stem}-{q}.gguf"), q, name=name, verbose=verbose,
                                      license_id=license_id)
        if via:
            base = made.get("f32") or made.get("f16")
            tmp_base = None
            try:
                if base is None:
                    tmp_base = os.path.join(wdir, f".{stem}-f16-tmp.gguf")
                    base = export_gguf(src, tmp_base, "f16", name=name, verbose=verbose, license_id=license_id)
                for q in via:
                    dst = os.path.join(gdir, f"{stem}-{q}.gguf")
                    try:
                        made[q] = quantize_gguf(base, dst, q, threads=threads, verbose=verbose)
                    except (OSError, RuntimeError) as e:
                        if q == "q8_0":  # gleiches Format, direkt mit gguf-py
                            print(f"Warnung: {e}\nq8_0 wird stattdessen mit gguf-py geschrieben.", file=sys.stderr)
                            made[q] = export_gguf(src, dst, q, name=name, verbose=verbose, license_id=license_id)
                        elif strict_quant:
                            raise
                        else:
                            print(f"Warnung: {e}\n{q} wird übersprungen.", file=sys.stderr)
            finally:
                if tmp_base and os.path.exists(tmp_base):
                    os.remove(tmp_base)
        result["gguf"] = [made[q] for q in quants if q in made]
        if not made:
            raise RuntimeError("Keine GGUF-Datei erzeugt")
        pick = next((q for q in _MODELFILE_PREF if q in made), next(iter(made)))
        licenses = [notice or ""]
        if license_file:
            with open(license_file, encoding="utf-8", errors="replace") as fh:
                licenses.append(fh.read())
        mf = write_modelfile(os.path.basename(made[pick]), os.path.join(gdir, "Modelfile"), system=system,
                             num_ctx=cfg.max_seq_len, creator=creator, name=name, licenses=licenses)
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
    (r"argument (\S+): invalid \w+ value: (.*)", r"Argument \1: ungültiger Wert \2"),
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
    ap.add_argument("--tmp-dir", default=None, metavar="VERZ",
                    help="Ordner für Zwischendateien (f16-GGUF für llama-quantize; Standard: Zielordner)")
    ap.add_argument("--max-out-gb", type=float, default=None, metavar="GB",
                    help="Obergrenze der Ausgabe in GB; wird sie knapp, bleibt die f16-GGUF nicht liegen")
    ap.add_argument("--threads", type=int, default=None, metavar="N",
                    help="Fäden für llama-quantize (Standard: alle)")
    ap.add_argument("--skip-failed-quant", action="store_true",
                    help="Typen auslassen, wenn llama-quantize fehlt oder scheitert (q8_0 dann mit gguf-py)")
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
                         strict_quant=args.quant is not None and not args.skip_failed_quant, notice=notice,
                         license_file=args.license_file, license_id=args.license_id, tmp_dir=args.tmp_dir,
                         max_out_bytes=int(args.max_out_gb * 1e9) if args.max_out_gb else None,
                         threads=args.threads)
    except Exception as e:  # klare Meldung statt Stacktrace
        print(f"Fehler: {e}", file=sys.stderr)
        return 1
    print("Fertig. Erzeugt:")
    for k in ("hf", "gguf", "modelfile", "notice"):
        for p in res[k]:
            print(f"  {p}")
    peak = _peak_rss()
    if peak:
        print(f"Speicher-Spitze: {_gb(peak)}")
    return 0


def _peak_rss() -> int:
    """Höchster Arbeitsspeicher (RSS) dieses Prozesses in Bytes (0, wenn nicht messbar, z. B. unter Windows)."""
    try:
        import resource
    except ImportError:
        return 0
    n = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
    return int(n if sys.platform == "darwin" else n * 1024)


if __name__ == "__main__":
    sys.exit(main())
