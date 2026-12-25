"""Modell- und Trainingskonfiguration für Kern."""
from __future__ import annotations

import dataclasses
import json
from dataclasses import dataclass, field
from typing import Dict, Optional


@dataclass
class ModelConfig:
    """Decoder-only-Transformer (Bauweise kompatibel zu Qwen3 für GGUF/HF-Export).

    Pre-Norm-RMSNorm, RoPE (Hälften-Rotation), QK-Norm, Grouped-Query-Attention,
    SwiGLU-MLP, keine Biases, Ein- und Ausgabe-Embedding getrennt.
    """
    vocab_size: int = 49152
    d_model: int = 1280
    n_layers: int = 24
    n_heads: int = 20
    n_kv_heads: int = 10
    head_dim: int = 64
    ffn_dim: int = 3456
    max_seq_len: int = 2048
    rope_theta: float = 100000.0
    norm_eps: float = 1e-6
    tie_embeddings: bool = False
    init_std: float = 0.02
    embed_std: float = 0.02
    head_std: float = 0.02
    zero_out_proj: bool = False

    def __post_init__(self):
        assert self.n_heads % self.n_kv_heads == 0, "n_heads muss Vielfaches von n_kv_heads sein"
        assert self.head_dim % 2 == 0

    @property
    def q_dim(self) -> int:
        return self.n_heads * self.head_dim

    @property
    def kv_dim(self) -> int:
        return self.n_kv_heads * self.head_dim

    def num_params(self, include_embeddings: bool = True) -> int:
        d = self.d_model
        per_layer = (d * self.q_dim + 2 * d * self.kv_dim + self.q_dim * d  # Attention
                     + 3 * d * self.ffn_dim  # SwiGLU
                     + 2 * d + 2 * self.head_dim)  # Norms
        n = self.n_layers * per_layer + d
        if include_embeddings:
            n += self.vocab_size * d * (1 if self.tie_embeddings else 2)
        return n

    def flops_per_token(self, seq_len: Optional[int] = None) -> float:
        """Trainings-FLOPs pro Token (Vorwärts + Rückwärts), inkl. Attention."""
        T = seq_len or self.max_seq_len
        n_matmul = self.num_params(include_embeddings=False) + self.vocab_size * self.d_model  # lm_head zählt
        attn = 2 * self.n_layers * T * self.q_dim  # QK^T und AV, kausal gemittelt ~T/2 * 2 Matmuls * 2 FLOPs
        return 6 * n_matmul + 6 * attn

    def to_dict(self) -> Dict:
        return dataclasses.asdict(self)

    @classmethod
    def from_dict(cls, d: Dict) -> "ModelConfig":
        names = {f.name for f in dataclasses.fields(cls)}
        return cls(**{k: v for k, v in d.items() if k in names})


# Vordefinierte Größen ("dN" = N Schichten, Breite 64*N, Köpfe der Größe 128, wie nanochat).
# Alle Breiten/MLP-Größen sind Vielfache von 256 (saubere Q4_K-Quantisierung in GGUF).
def _d(n_layers: int, d_model: int, ffn: int, kv_ratio: int = 1, seq: int = 2048) -> ModelConfig:
    heads = d_model // 128
    return ModelConfig(vocab_size=49152, d_model=d_model, n_layers=n_layers, n_heads=heads,
                       n_kv_heads=max(1, heads // kv_ratio), head_dim=128, ffn_dim=ffn, max_seq_len=seq)


PRESETS: Dict[str, ModelConfig] = {
    # winzig: Tests auf der CPU (Sekunden)
    "test": ModelConfig(vocab_size=4096, d_model=64, n_layers=2, n_heads=4, n_kv_heads=2, head_dim=16,
                        ffn_dim=192, max_seq_len=128),
    # klein: Lernraten-Suche / CPU-Proben
    "d8": _d(8, 512, 1536, seq=1024),
    "d12": _d(12, 768, 2048),       # ~85M Block-Parameter
    "d16": _d(16, 1024, 2816),      # ~200M Block-Parameter (GPU-Hauptmodell)
    "d20": _d(20, 1280, 3584),      # ~375M Block-Parameter (TPU-Hauptmodell)
    "d24": _d(24, 1536, 4096),      # ~680M Block-Parameter (mehr Rechenzeit)
}
# alte Namen weiter erlauben
PRESETS["small"] = PRESETS["d12"]
PRESETS["base"] = PRESETS["d20"]
PRESETS["large"] = PRESETS["d24"]


@dataclass
class TrainConfig:
    preset: str = "base"
    # Daten
    data_dir: str = "data"  # enthält *.bin-Shards (uint16) + manifest.json
    seq_len: int = 2048
    global_batch_seqs: int = 256  # Sequenzen pro Optimierungsschritt
    micro_batch_seqs: int = 64  # Sequenzen pro Vorwärtsdurchlauf (über alle Chips)
    total_tokens: float = 10e9
    # Optimierer
    optimizer: str = "adamw"  # "adamw" oder "muon"
    lr: float = 2e-3  # Spitzen-Lernrate für Matrizen (AdamW)
    embed_lr: float = 2e-3
    min_lr_frac: float = 0.0
    warmup_steps: int = 500
    decay_frac: float = 0.2  # WSD: letzter Anteil linear auf min_lr
    weight_decay: float = 0.1
    beta1: float = 0.9
    beta2: float = 0.95
    grad_clip: float = 1.0
    z_loss: float = 1e-4
    muon_lr: float = 0.02
    muon_momentum: float = 0.95
    # Ablauf
    seed: int = 1234
    time_budget_s: float = 8.5 * 3600  # danach sauber speichern und beenden
    ckpt_every_s: float = 45 * 60
    eval_every: int = 250
    log_every: int = 10
    out_dir: str = "out"
    resume_from: str = ""  # Verzeichnis mit checkpoint/
    remat: str = "block"  # "none" | "block"
    fsdp: bool = True
    loss_mask: bool = False  # True für SFT (Masken-Shards)
    init_from: str = ""  # nur Gewichte laden (z. B. SFT nach Vortraining)
    extra: Dict = field(default_factory=dict)

    def to_dict(self) -> Dict:
        return dataclasses.asdict(self)

    @classmethod
    def from_dict(cls, d: Dict) -> "TrainConfig":
        names = {f.name for f in dataclasses.fields(cls)}
        return cls(**{k: v for k, v in d.items() if k in names})


def save_json(obj, path: str) -> None:
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, indent=1, ensure_ascii=False)
