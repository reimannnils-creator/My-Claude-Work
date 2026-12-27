"""Optimierer für Kern: AdamW oder eigenes Muon (+ AdamW für Embeddings/Normen).

Lernratenplan: Warmup -> konstant -> linearer Abfall am Ende (WSD,
"warmup-stable-decay"). Vorteil: Das Ende des Trainings kann noch
verschoben werden, solange der Abfall nicht begonnen hat.

Parametergruppen (jede mit eigenem WSD-Plan):

* AdamW: ``block`` (Matrizen der Schichten, Lernrate ``tc.lr``, einzige Gruppe mit
  Gewichtsverfall), ``norm`` (alle Normen, ``extra["norm_lr_adamw"]``, Standard ``tc.lr``)
  und ``embed`` (``embed`` + ``lm_head``, ``extra["embed_lr_adamw"]``, Standard ``tc.lr``).
* Muon: ``muon`` (Matrizen der Schichten), ``embed``, ``head``, ``norm`` (AdamW).

Einfrierphase für das "Heilen" eines aus Spendergewichten zusammengesetzten Modells:
``extra["freeze_backbone_steps"] = N`` -> in den Schritten 0..N-1 ist die Lernrate der
Schicht-Matrizen (und der Normen, außer ``extra["freeze_train_norms"]``) exakt 0; ihr
Aufwärmen beginnt erst bei Schritt N. ``embed``/``lm_head`` lernen von Anfang an.
``extra["embed_lr_after_freeze"]`` (nur AdamW): Spitzen-Lernrate von ``embed``/``lm_head`` nach der
Einfrierphase - in der Phase gilt ``embed_lr_adamw``, danach geht sie linear über ``warmup_steps``
Schritte (gleichzeitig mit dem Aufwärmen der Schichten) auf diesen Wert; die WSD-Form (Abfall am
Ende) bleibt. Ohne Angabe gilt ``embed_lr_adamw`` über den ganzen Lauf.

In der Einfrierphase sind die Gradienten der eingefrorenen Gruppen schon vor dem
Gradienten-Clipping 0 (``frozen_mask``, angewandt in ``kern.train``: dessen Schritt für die
Einfrierphase behandelt sie als Konstanten und berechnet ihre Gewichtsgradienten gar nicht): Die
Clip-Norm misst dann nur die trainierbaren Gruppen, und die Adam-Momente der eingefrorenen Gruppen
bleiben 0, bis sie ab Schritt N mit eigenem Aufwärmen loslernen.

Fortsetzen ohne Optimiererzustand (``extra["ckpt_params_only"]``): ``step_offset`` verschiebt
den internen Zähler des frisch erzeugten Optimierers auf den echten Trainingsschritt, und
``rewarm_from``/``extra["rewarm_steps"]`` legen ein lineares Wiederaufwärmen über alle
Gruppen (Multiplikator 0..1 ab dem Fortsetzungsschritt); der Plan bleibt sonst gleich.
Beide Werte gehören zum Optimiererzustand: ``kern.train`` speichert sie in meta.json
(``opt_step_offset``, ``opt_rewarm_from``) und übernimmt sie, wenn eine passende opt.npz
geladen wird.

Speicher: ``extra["adam_moments_dtype"] = "bfloat16"`` legt m und v aller AdamW-Gruppen in
bf16 ab (halber Optimiererzustand: 4 statt 8 Byte je Parameter); gerechnet wird in fp32
(``scale_by_adam_lowp``). Beim Zurückschreiben nach bf16 wird standardmäßig stochastisch
gerundet (``extra["adam_moments_rounding"] = "stochastic"``, sonst ``"nearest"``): Bei
beta2 nahe 1 ist die Änderung von v je Schritt kleiner als die bf16-Auflösung (2^-8), mit
Rundung zum Nächsten bliebe v dann stehen; stochastisch gerundet stimmt es im Mittel.
Standard (``"float32"``) ist unverändert ``optax.adamw`` - bestehende opt.npz passen weiter.
"""
from __future__ import annotations

import zlib
from typing import Any, Callable, Dict, NamedTuple, Optional, Set

import jax
import jax.numpy as jnp
import optax

from .config import TrainConfig


def wsd_schedule(peak: float, warmup: int, total: int, decay_frac: float, min_frac: float = 0.0,
                 start: int = 0) -> Callable:
    """WSD-Plan. Mit ``start > 0`` ist die Lernrate vor ``start`` exakt 0 und das Aufwärmen
    beginnt erst bei ``start`` (Einfrierphase); der Abfall bleibt am absoluten Ende."""
    decay_start = int(total * (1.0 - decay_frac))
    decay_len = max(1, total - decay_start)

    def f(step):
        step = jnp.asarray(step, jnp.float32)
        warm = peak * jnp.clip((step - start + 1.0) / max(1, warmup), 0.0, 1.0)
        frac = jnp.clip((step - decay_start) / decay_len, 0.0, 1.0)
        dec = peak * (1.0 - frac * (1.0 - min_frac))
        lr = jnp.where(step < decay_start, warm, jnp.minimum(warm, dec))
        if start > 0:
            lr = jnp.where(step < start, 0.0, lr)
        return lr

    return f


def switch_peak(before: Callable, after: Callable, start: int, ramp: int) -> Callable:
    """Plan `before` bis Schritt start-1, ab `start` linear über `ramp` Schritte zu `after` (Faktor wie beim
    Aufwärmen: (Schritt - start + 1) / ramp). Beide Pläne haben dieselbe WSD-Form, nur ihre Spitze unterscheidet
    sich (z. B. Embeddings: hohe Lernrate in der Einfrierphase, danach niedriger)."""

    def f(step):
        step = jnp.asarray(step, jnp.float32)
        t = jnp.clip((step - float(start) + 1.0) / float(max(1, ramp)), 0.0, 1.0)
        return (1.0 - t) * before(step) + t * after(step)

    return f


def with_offset_and_rewarm(sched: Callable, step_offset: int = 0, rewarm_from: Optional[int] = None,
                           rewarm_steps: int = 0) -> Callable:
    """Plan über den Optimierer-Zähler: Schritt = Zähler + step_offset; optional lineares
    Wiederaufwärmen (Faktor (Schritt - rewarm_from + 1) / rewarm_steps, gedeckelt bei 1)."""

    def f(count):
        step = jnp.asarray(count, jnp.float32) + float(step_offset)
        lr = sched(step)
        if rewarm_from is not None and rewarm_steps > 0:
            lr = lr * jnp.clip((step - float(rewarm_from) + 1.0) / float(rewarm_steps), 0.0, 1.0)
        return lr

    return f


def _is_hidden_matrix(path) -> bool:
    name = "/".join(str(getattr(k, "key", k)) for k in path)
    return name.startswith("layers/") and name.split("/")[-1] in (
        "wq", "wk", "wv", "wo", "w_gate", "w_up", "w_down")


def _is_norm(path) -> bool:
    name = "/".join(str(getattr(k, "key", k)) for k in path)
    return name.endswith("norm")


# ---------------------------------------------------------------------------- Muon (eigene Implementierung)
NS_COEFFS = (3.4445, -4.7750, 2.0315)


def newton_schulz(G: jax.Array, steps: int = 5, eps: float = 1e-7) -> jax.Array:
    """Näherungsweise Orthogonalisierung (U V^T aus der SVD) für [..., m, n]."""
    a, b, c = NS_COEFFS
    X = G.astype(jnp.bfloat16)
    m, n = X.shape[-2], X.shape[-1]
    transposed = m > n
    if transposed:
        X = jnp.swapaxes(X, -1, -2)
    norm = jnp.sqrt(jnp.sum(jnp.square(X.astype(jnp.float32)), axis=(-2, -1), keepdims=True))
    X = (X.astype(jnp.float32) / (norm + eps)).astype(jnp.bfloat16)
    for _ in range(steps):
        A = X @ jnp.swapaxes(X, -1, -2)
        B = b * A + c * (A @ A)
        X = a * X + B @ X
    if transposed:
        X = jnp.swapaxes(X, -1, -2)
    return X


class MuonState(NamedTuple):
    mu: Any
    count: Any


def scale_by_muon(beta: float = 0.95, nesterov: bool = True, ns_steps: int = 5, warmup_steps: int = 0,
                  beta0: float = 0.85) -> optax.GradientTransformation:
    """Momentum + Orthogonalisierung. Unsere Matrizen sind [.., fan_in, fan_out]
    (x @ W); skaliert wird mit sqrt(max(1, fan_out / fan_in)) wie in der ursprünglichen Muon-Veröffentlichung.
    Mit warmup_steps > 0 steigt das Momentum linear von beta0 auf beta (wie im PyTorch-Trainer)."""

    def init(params):
        return MuonState(mu=jax.tree.map(lambda p: jnp.zeros_like(p, dtype=jnp.float32), params),
                         count=jnp.zeros([], jnp.int32))

    def update(updates, state, params=None):
        if warmup_steps > 0:
            frac = jnp.minimum(1.0, state.count.astype(jnp.float32) / float(warmup_steps))
            b = beta0 + (beta - beta0) * frac
        else:
            b = beta
        mu = jax.tree.map(lambda m, g: b * m + (1 - b) * g.astype(jnp.float32), state.mu, updates)
        if nesterov:
            u = jax.tree.map(lambda m, g: b * m + (1 - b) * g.astype(jnp.float32), mu, updates)
        else:
            u = mu

        def orth(x):
            o = newton_schulz(x, ns_steps).astype(jnp.float32)
            fan_in, fan_out = x.shape[-2], x.shape[-1]
            return o * max(1.0, fan_out / fan_in) ** 0.5

        return jax.tree.map(orth, u), MuonState(mu=mu, count=state.count + 1)

    return optax.GradientTransformation(init, update)


# ---------------------------------------------------------------------------- AdamW mit bf16-Momenten
class ScaleByAdamLowpState(NamedTuple):
    count: Any
    mu: Any
    nu: Any


def round_to_bf16(x: jax.Array, key: Optional[jax.Array]) -> jax.Array:
    """fp32 -> bf16. Mit ``key`` stochastisch (erwartungstreu): 16 Zufallsbits auf die unteren
    Mantissenbits addieren und abschneiden (wirkt auf den Betrag, also für beide Vorzeichen)."""
    x = x.astype(jnp.float32)
    if key is None:
        return x.astype(jnp.bfloat16)
    bits = jax.lax.bitcast_convert_type(x, jnp.uint32)
    r = jax.random.bits(key, x.shape, jnp.uint32) & jnp.uint32(0xFFFF)
    bits = (bits + r) & jnp.uint32(0xFFFF0000)
    return jax.lax.bitcast_convert_type(bits, jnp.float32).astype(jnp.bfloat16)


def scale_by_adam_lowp(b1: float = 0.9, b2: float = 0.999, eps: float = 1e-8, eps_root: float = 0.0,
                       moments_dtype=jnp.bfloat16, stochastic: bool = True,
                       seed: int = 0) -> optax.GradientTransformation:
    """Wie ``optax.scale_by_adam``, aber m und v werden in ``moments_dtype`` gespeichert.

    Je Schritt: m, v in fp32 hochholen, wie Adam aktualisieren, das Update aus den fp32-Werten
    berechnen und erst dann m, v zurück nach ``moments_dtype`` runden (bei bf16 optional
    stochastisch, Zufall aus ``seed``, Zähler und Blattnummer - reproduzierbar). Mit
    ``moments_dtype=float32`` rechnet die Funktion wie ``optax.scale_by_adam``."""
    moments_dtype = jnp.dtype(moments_dtype)
    use_sr = stochastic and moments_dtype == jnp.dtype(jnp.bfloat16)

    def init(params):
        z = lambda p: jnp.zeros(p.shape, moments_dtype)  # noqa: E731
        return ScaleByAdamLowpState(count=jnp.zeros([], jnp.int32), mu=jax.tree.map(z, params),
                                    nu=jax.tree.map(z, params))

    def update(updates, state, params=None):
        del params
        count_inc = jnp.where(state.count < jnp.iinfo(jnp.int32).max, state.count + 1, state.count)
        t = count_inc.astype(jnp.float32)
        bc1 = 1.0 - jnp.float32(b1) ** t
        bc2 = 1.0 - jnp.float32(b2) ** t
        g_leaves, treedef = jax.tree.flatten(updates)
        m_leaves = treedef.flatten_up_to(state.mu)
        v_leaves = treedef.flatten_up_to(state.nu)
        if use_sr:
            keys = jax.random.split(jax.random.fold_in(jax.random.PRNGKey(seed), state.count), 2 * len(g_leaves))
        out_u, out_m, out_v = [], [], []
        for i, (g, m, v) in enumerate(zip(g_leaves, m_leaves, v_leaves)):
            g32 = g.astype(jnp.float32)
            m32 = b1 * m.astype(jnp.float32) + (1.0 - b1) * g32
            v32 = b2 * v.astype(jnp.float32) + (1.0 - b2) * jnp.square(g32)
            out_u.append(((m32 / bc1) / (jnp.sqrt(v32 / bc2 + eps_root) + eps)).astype(g.dtype))
            if moments_dtype == jnp.dtype(jnp.bfloat16):
                out_m.append(round_to_bf16(m32, keys[2 * i] if use_sr else None))
                out_v.append(round_to_bf16(v32, keys[2 * i + 1] if use_sr else None))
            else:
                out_m.append(m32.astype(moments_dtype))
                out_v.append(v32.astype(moments_dtype))
        unf = lambda xs: jax.tree.unflatten(treedef, xs)  # noqa: E731
        return unf(out_u), ScaleByAdamLowpState(count=count_inc, mu=unf(out_m), nu=unf(out_v))

    return optax.GradientTransformation(init, update)


def moments_dtype(tc: TrainConfig):
    """None = Standard (optax.adamw, fp32-Momente) oder jnp.bfloat16."""
    v = str(_extra(tc).get("adam_moments_dtype", "float32")).lower()
    if v in ("float32", "fp32", "f32", ""):
        return None
    if v in ("bfloat16", "bf16"):
        return jnp.bfloat16
    raise ValueError(f"adam_moments_dtype {v!r}: erlaubt sind float32 oder bfloat16")


def _adamw(tc: TrainConfig, sched, weight_decay: float, group: str) -> optax.GradientTransformation:
    mdt = moments_dtype(tc)
    if mdt is None:
        return optax.adamw(sched, b1=tc.beta1, b2=tc.beta2, eps=1e-8, weight_decay=weight_decay)
    rounding = str(_extra(tc).get("adam_moments_rounding", "stochastic")).lower()
    if rounding not in ("stochastic", "nearest"):
        raise ValueError(f"adam_moments_rounding {rounding!r}: erlaubt sind stochastic oder nearest")
    seed = (int(tc.seed) * 1000003 + zlib.crc32(group.encode())) % (2 ** 31)
    return optax.chain(
        scale_by_adam_lowp(tc.beta1, tc.beta2, eps=1e-8, moments_dtype=mdt, stochastic=rounding == "stochastic",
                           seed=seed),
        optax.add_decayed_weights(weight_decay),
        optax.scale_by_learning_rate(sched),
    )


# ---------------------------------------------------------------------------- Aufbau
def _extra(tc: TrainConfig) -> Dict:
    return getattr(tc, "extra", None) or {}


def freeze_steps(tc: TrainConfig) -> int:
    return max(0, int(_extra(tc).get("freeze_backbone_steps", 0)))


def frozen_groups(tc: TrainConfig) -> Set[str]:
    """Gruppen, die in der Einfrierphase (Schritte 0..N-1) nicht lernen."""
    if not freeze_steps(tc):
        return set()
    groups = {"muon" if tc.optimizer == "muon" else "block"}
    if not _extra(tc).get("freeze_train_norms", False):
        groups.add("norm")
    return groups


def frozen_mask(tc: TrainConfig, params):
    """Baum aus bool (True = Blatt ist in der Einfrierphase eingefroren) oder None ohne Einfrierphase.
    `params` darf jeder Baum mit der Struktur der Gewichte sein (auch Formen/Shardings)."""
    groups = frozen_groups(tc)
    if not groups:
        return None
    label = muon_label if tc.optimizer == "muon" else adamw_label
    return jax.tree_util.tree_map_with_path(lambda p, x: label(p) in groups, params)


def _name(path) -> str:
    return "/".join(str(getattr(k, "key", k)) for k in path)


def adamw_label(path, x=None) -> str:
    """Gruppe eines Parameters im AdamW-Pfad: block | norm | embed (embed + lm_head)."""
    if _is_hidden_matrix(path):
        return "block"
    if _is_norm(path):
        return "norm"
    return "embed"


def muon_label(path, x=None) -> str:
    if _is_hidden_matrix(path):
        return "muon"
    if _is_norm(path):
        return "norm"
    return "head" if _name(path).startswith("lm_head") else "embed"


def group_schedules(tc: TrainConfig, total_steps: int) -> Dict[str, Callable]:
    """WSD-Pläne je Gruppe über den absoluten Trainingsschritt (ohne Wiederaufwärmen)."""
    extra = _extra(tc)
    n_freeze = freeze_steps(tc)
    norm_start = 0 if extra.get("freeze_train_norms", False) else n_freeze

    def wsd(peak, start=0):
        return wsd_schedule(peak, tc.warmup_steps, total_steps, tc.decay_frac, tc.min_lr_frac, start=start)

    if tc.optimizer == "adamw":
        embed = wsd(float(extra.get("embed_lr_adamw", tc.lr)))
        after = extra.get("embed_lr_after_freeze")
        if after is not None and n_freeze > 0:
            embed = switch_peak(embed, wsd(float(after)), n_freeze, tc.warmup_steps)
        return {"block": wsd(tc.lr, n_freeze),
                "norm": wsd(float(extra.get("norm_lr_adamw", tc.lr)), norm_start),
                "embed": embed}
    if tc.optimizer == "muon":
        return {"muon": wsd(tc.muon_lr, n_freeze),
                "embed": wsd(tc.embed_lr),
                "head": wsd(float(extra.get("head_lr", tc.embed_lr))),
                "norm": wsd(float(extra.get("norm_lr", tc.embed_lr)), norm_start)}
    raise ValueError(f"Unbekannter Optimierer: {tc.optimizer}")


def build_optimizer(tc: TrainConfig, total_steps: int, params, step_offset: int = 0,
                    rewarm_from: Optional[int] = None) -> optax.GradientTransformation:
    """Optimierer mit eigenen Plänen je Gruppe.

    step_offset: echter Trainingsschritt beim (frischen) Initialisieren, wenn der
    Optimiererzustand nicht mitgeladen wurde. rewarm_from: Schritt, ab dem linear über
    ``extra["rewarm_steps"]`` (Standard 100) wieder aufgewärmt wird.
    """
    extra = _extra(tc)
    rewarm_steps = int(extra.get("rewarm_steps", 100))
    scheds = {g: with_offset_and_rewarm(f, step_offset, rewarm_from, rewarm_steps)
              for g, f in group_schedules(tc, total_steps).items()}
    clip = optax.clip_by_global_norm(tc.grad_clip) if tc.grad_clip > 0 else optax.identity()
    if tc.optimizer == "adamw":
        labels = jax.tree_util.tree_map_with_path(adamw_label, params)
        txs = {"block": _adamw(tc, scheds["block"], tc.weight_decay, "block"),
               "norm": _adamw(tc, scheds["norm"], 0.0, "norm"),
               "embed": _adamw(tc, scheds["embed"], 0.0, "embed")}
        used = set(jax.tree.leaves(labels))
        txs = {k: v for k, v in txs.items() if k in used}
        return optax.chain(clip, optax.multi_transform(txs, labels))
    if tc.optimizer == "muon":
        labels = jax.tree_util.tree_map_with_path(muon_label, params)
        muon_tx = optax.chain(
            scale_by_muon(tc.muon_momentum, warmup_steps=int(extra.get("muon_momentum_warmup", 0))),
            optax.add_decayed_weights(tc.weight_decay),
            optax.scale_by_learning_rate(scheds["muon"]),
        )
        txs = {"muon": muon_tx}
        for g in ("embed", "head", "norm"):
            txs[g] = _adamw(tc, scheds[g], 0.0, g)
        used = set(jax.tree.leaves(labels))
        txs = {k: v for k, v in txs.items() if k in used}
        return optax.chain(clip, optax.multi_transform(txs, labels))
    raise ValueError(f"Unbekannter Optimierer: {tc.optimizer}")


def current_lrs(tc: TrainConfig, total_steps: int, step: int, rewarm_from: Optional[int] = None) -> Dict[str, float]:
    """Lernrate je Gruppe beim absoluten Schritt `step` (für Logs/Tests)."""
    rewarm_steps = int(_extra(tc).get("rewarm_steps", 100))
    return {g: float(with_offset_and_rewarm(f, 0, rewarm_from, rewarm_steps)(step))
            for g, f in group_schedules(tc, total_steps).items()}


def current_lr(tc: TrainConfig, total_steps: int, step: int, rewarm_from: Optional[int] = None) -> float:
    """Lernrate der Hauptgruppe (Schicht-Matrizen)."""
    lrs = current_lrs(tc, total_steps, step, rewarm_from)
    return lrs["muon" if tc.optimizer == "muon" else "block"]
