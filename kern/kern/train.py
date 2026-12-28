"""Trainingsschleife für Kern (Vortraining und SFT), JAX, ein Host, beliebig viele Chips.

Beispiel (lokal, winziges Modell auf der CPU):
    python -m kern.train --preset test --data data/test --out out/test --total-tokens 2e6

Weitertrainieren ("Heilen") eines aus Spendergewichten zusammengesetzten Modells:
    python -m kern.train --init-from aqua_init --data data --out out/heal --total-tokens 2e9 \
        --train-json '{"optimizer": "adamw", "lr": 3e-4, "seq_len": 2048,
                       "extra": {"embed_lr_adamw": 2e-3, "freeze_backbone_steps": 300, "ckpt_params_only": true}}'
  (Modellkonfiguration aus aqua_init/config.json, Gewichte aus aqua_init/params.npz)

Wichtige Eigenschaften
* FSDP: Gewichte + Optimiererzustand sind über alle Chips verteilt.
* Gradientenakkumulation über Mikro-Batches mit `lax.scan`.
* Zeitbudget: speichert rechtzeitig vor dem Sitzungsende (Kaggle) und kann
  mit `--resume` exakt dort weitermachen (Daten-Cursor inklusive).
* Modellkonfiguration: Checkpoint (beim Fortsetzen) > <init_from>/config.json > --preset;
  --model-json (JSON-Text oder Datei) überschreibt einzelne Felder.
* Speicherschonend für große Modelle: params.npz/opt.npz werden Blatt für Blatt geschrieben
  und beim Laden direkt aus der (unkomprimierten) ZIP-Datei je Chip-Stück gelesen.
* extra["ckpt_params_only"]: Checkpoints ohne Optimiererzustand; beim Fortsetzen wird der
  Optimierer neu angelegt und über extra["rewarm_steps"] (Standard 100) wieder aufgewärmt.
  Dessen Plan-Verschiebung (opt_step_offset, opt_rewarm_from) steht in meta.json und gilt
  weiter, wenn eine spätere Sitzung den dann gespeicherten Optimiererzustand lädt.
* extra["ckpt_tmp_dir"]: neuer Checkpoint wird dort geschrieben (z. B. /kaggle/tmp) und danach als
  checkpoint.new neben den alten gelegt - per rename, oder (anderes Dateisystem bzw. rename geht
  nicht, z. B. EXDEV über zwei Einhängepunkte) vollständig kopiert - und erst dann gegen den alten
  getauscht. Es gibt also nie einen Moment ohne gültigen Checkpoint, dafür liegen beim Tausch kurz
  zwei im Ausgabeordner (Platz: 2 x Checkpoint-Größe).
* Einfrierphase (extra["freeze_backbone_steps"]): eigener kompilierter Schritt, in dem die
  eingefrorenen Gewichte Konstanten sind (stop_gradient) - ihre Gewichtsgradienten werden gar nicht
  berechnet (mit remat "block" rund ein Viertel weniger Rechnung je Schritt); ab dem Ende der Phase
  der volle Schritt (wird dann einmal nachkompiliert).
* extra["adam_moments_dtype"] = "bfloat16": AdamW-Momente in bf16 (siehe kern/optim.py).
* extra["ckpt_dtype"] = "bfloat16": Gewichte in Checkpoints und im Modell-Ordner in bf16 (halbe
  Größe, damit beim Tausch zwei Checkpoints in Kaggles 20 GB passen). Gerechnet wird weiter
  mit float32-Gewichten; gerundet wird nur beim Speichern.
* extra["model_every_session"] = True: out/model am Ende jeder Sitzung schreiben, auch nach
  Zeitbudget-Stopp (mit ckpt_params_only ohne Mehrplatz: die Gewichte wandern vom Checkpoint
  dorthin). Für Heil-Läufe empfohlen, damit immer ein Modell für das SFT vorliegt.
* Umgebung: KERN_MEMLOG=1 schreibt zu jeder Logzeile den Gerätespeicher, KERN_NO_CKPT=1
  (Messläufe) speichert keine Checkpoints. KERN_EXPECT_PLATFORM (z. B. tpu) und KERN_EXPECT_DEVICES
  (z. B. 8): Sieht der Trainer andere Geräte als der aufrufende Job vorab abgefragt hat (etwa still auf
  die CPU zurückgefallen), bricht er mit Rückgabecode 4 ab, statt stundenlang falsch zu rechnen.
"""
from __future__ import annotations

import argparse
import errno
import json
import math
import os
import shutil
import struct
import sys
import time
import zipfile
from functools import partial
from typing import Any, Dict, Iterable, List, Optional, Tuple

import numpy as np

import jax
import jax.numpy as jnp
import optax
from jax.experimental.mesh_utils import create_device_mesh
from jax.sharding import Mesh, NamedSharding, PartitionSpec as P

from .config import PRESETS, ModelConfig, TrainConfig, save_json
from .data import MixtureLoader, RowLoader
from .model_jax import init_params, loss_fn, param_count, logits_fn
from .optim import build_optimizer, current_lrs, freeze_steps, frozen_mask

PEAK_FLOPS = {"TPU v5 lite": 197e12, "TPU v5e": 197e12, "TPU v4": 275e12, "TPU v6 lite": 918e12,
              "TPU v5": 459e12, "cpu": 1e12}


def log(msg: str) -> None:
    print(time.strftime("%H:%M:%S"), msg, flush=True)


def check_devices(devices) -> None:
    """Vergleicht die Geräte mit KERN_EXPECT_PLATFORM/KERN_EXPECT_DEVICES (vom Kaggle-Job vorab in einem eigenen
    Prozess abgefragt). Abweichung -> SystemExit(4): z. B. JAX ist nach einem gescheiterten TPU-Start still auf
    die CPU zurückgefallen, oder ein Teil der Chips fehlt."""
    want_p = os.environ.get("KERN_EXPECT_PLATFORM", "").strip().lower()
    want_n = os.environ.get("KERN_EXPECT_DEVICES", "").strip()
    got_p, got_n = devices[0].platform.lower(), len(devices)
    bad = []
    if want_p and got_p != want_p:
        bad.append(f"Plattform {got_p} statt {want_p}")
    if want_n and got_n != int(want_n):
        bad.append(f"{got_n} statt {want_n} Geräte")
    if bad:
        log(f"FEHLER: Geräte passen nicht zur Abfrage des Jobs ({', '.join(bad)}): {devices} - Abbruch")
        raise SystemExit(4)


# ============================================================================ Sharding-Helfer
def tree_specs(tree, n_shards: int, fsdp: bool = True):
    """PartitionSpec je Blatt. Gestapelte Schichtgewichte (Pfad enthält 'layers')
    werden nie entlang der Schicht-Achse geteilt."""

    def spec(path, x):
        shape = getattr(x, "shape", ())
        if not fsdp or len(shape) < 2:
            return P()
        names = [str(getattr(k, "key", getattr(k, "name", k))) for k in path]
        stacked = "layers" in names
        dims = list(range(1, len(shape))) if stacked else list(range(len(shape)))
        for d in sorted(dims, key=lambda d: -shape[d]):
            if shape[d] % n_shards == 0 and shape[d] >= n_shards:
                s = [None] * len(shape)
                s[d] = "data"
                return P(*s)
        return P()

    return jax.tree_util.tree_map_with_path(spec, tree)


def to_shardings(mesh, specs):
    return jax.tree.map(lambda s: NamedSharding(mesh, s), specs, is_leaf=lambda x: isinstance(x, P))


# ============================================================================ Checkpoints
def _key(path) -> str:
    return "/".join(str(getattr(k, "key", getattr(k, "idx", getattr(k, "name", k)))) for k in path)


def _flat(tree) -> Dict[str, np.ndarray]:
    """Ganzer Baum als {Schlüssel: numpy} (nur für kleine Modelle/Tests; große Bäume mit
    `save_npz_stream` Blatt für Blatt schreiben)."""
    leaves, _ = jax.tree_util.tree_flatten_with_path(tree)
    out = {}
    for path, x in leaves:
        out[_key(path)] = np.asarray(jax.device_get(x))
    return out


def _iter_flat(tree) -> Iterable[Tuple[str, Any]]:
    for path, x in jax.tree_util.tree_flatten_with_path(tree)[0]:
        yield _key(path), x


def _host_copy(x) -> np.ndarray:
    """Host-Kopie eines Blatts. Bei jax.Array über eine kurzlebige Gerätekopie: JAX speichert
    die Host-Kopie am Array zwischen - am langlebigen Gewichts-Array läge sonst nach dem
    Speichern der ganze Baum zusätzlich im Host-Speicher."""
    if isinstance(x, jax.Array):
        tmp = jnp.copy(x)
        a = np.asarray(jax.device_get(tmp))
        del tmp
        return a
    return np.asarray(x)


def save_npz_stream(path: str, items: Iterable[Tuple[str, Any]]) -> None:
    """Schreibt eine .npz (unkomprimiert, wie np.savez) Blatt für Blatt: Auf dem Host liegt
    immer nur ein Array gleichzeitig. Erst unter `path.part`, dann atomar umbenannt."""
    tmp = path + ".part"
    with zipfile.ZipFile(tmp, mode="w", compression=zipfile.ZIP_STORED, allowZip64=True) as zf:
        for key, x in items:
            a = _host_copy(x)
            with zf.open(key + ".npy", mode="w", force_zip64=True) as f:
                np.lib.format.write_array(f, a, allow_pickle=False)
            del a
    os.replace(tmp, path)


def _npy_dtype(dtype: np.dtype) -> np.dtype:
    """numpy speichert bfloat16 (ml_dtypes) als namenlosen 2-Byte-Typ ('|V2'); den lesen wir
    wieder als bfloat16 (z. B. Spendergewichte, bf16-Adam-Momente in opt.npz)."""
    if dtype.kind == "V" and dtype.itemsize == 2 and dtype.names is None:
        import ml_dtypes  # kommt mit JAX
        return np.dtype(ml_dtypes.bfloat16)
    return dtype


class NpzReader:
    """Liest Arrays einer .npz, ohne die ganze Datei zu laden: unkomprimierte Einträge
    (np.savez, `save_npz_stream`) werden per memmap direkt aus der ZIP-Datei gelesen,
    komprimierte erst beim Zugriff einzeln entpackt. bfloat16 ('|V2') wird als
    ml_dtypes.bfloat16 geliefert."""

    def __init__(self, path: str):
        self.path = path
        self._entries: Dict[str, Tuple] = {}
        with zipfile.ZipFile(path) as zf, open(path, "rb") as fh:
            for info in zf.infolist():
                if not info.filename.endswith(".npy"):
                    continue
                key = info.filename[:-4]
                if info.compress_type != zipfile.ZIP_STORED:
                    self._entries[key] = ("zip", info.filename, None, None, None)
                    continue
                fh.seek(info.header_offset)
                local = fh.read(30)
                if local[:4] != b"PK\x03\x04":
                    raise ValueError(f"{path}: beschädigter ZIP-Eintrag {info.filename}")
                n_name, n_extra = struct.unpack("<HH", local[26:30])
                fh.seek(info.header_offset + 30 + n_name + n_extra)
                version = np.lib.format.read_magic(fh)
                if version == (1, 0):
                    shape, fortran, dtype = np.lib.format.read_array_header_1_0(fh)
                elif version == (2, 0):
                    shape, fortran, dtype = np.lib.format.read_array_header_2_0(fh)
                else:
                    shape, fortran, dtype = np.lib.format._read_array_header(fh, version)
                if dtype.hasobject:
                    raise ValueError(f"{path}: Objekt-Array {key} wird nicht unterstützt")
                self._entries[key] = ("mm", fh.tell(), tuple(shape), _npy_dtype(dtype), fortran)

    def keys(self) -> List[str]:
        return list(self._entries)

    def shape(self, key: str) -> Tuple[int, ...]:
        e = self._entries[key]
        return e[2] if e[0] == "mm" else tuple(self.get(key).shape)

    def __contains__(self, key: str) -> bool:
        return key in self._entries

    def get(self, key: str) -> np.ndarray:
        kind, where, shape, dtype, fortran = self._entries[key]
        if kind == "zip":
            with zipfile.ZipFile(self.path) as zf, zf.open(where) as f:
                a = np.lib.format.read_array(f, allow_pickle=False)
            dt = _npy_dtype(a.dtype)
            return a.view(dt) if dt != a.dtype else a
        n = int(np.prod(shape, dtype=np.int64)) * dtype.itemsize
        if n < (1 << 20):  # klein (Normen, Zähler, Skalare): direkt lesen
            with open(self.path, "rb") as fh:
                fh.seek(where)
                buf = fh.read(n)
            return np.frombuffer(buf, dtype=dtype).reshape(shape, order="F" if fortran else "C").copy()
        return np.memmap(self.path, dtype=dtype, mode="r", offset=where, shape=shape,
                         order="F" if fortran else "C")


def _put_sharded(arr: np.ndarray, sharding, dtype) -> jax.Array:
    """Legt ein (gemapptes) Host-Array auf die Chips; bei verteilten Blättern liest jeder
    Chip nur sein Stück, replizierte Blätter (Normen, Zähler) werden einmal gelesen."""
    if sharding.is_fully_replicated:
        return jax.device_put(np.array(arr, dtype=dtype, order="C"), sharding)
    return jax.make_array_from_callback(tuple(arr.shape), sharding,
                                        lambda index: np.array(arr[index], dtype=dtype, order="C"))


def load_params_sharded(path: str, like, shardings) -> Dict:
    """Lädt params.npz Blatt für Blatt direkt verteilt in die Struktur von `like`
    (abstrakte Formen; gleiche Schlüssel). Gewichte werden als float32 abgelegt."""
    r = NpzReader(path)
    leaves, treedef = jax.tree_util.tree_flatten_with_path(like)
    shs = jax.tree.leaves(shardings, is_leaf=lambda x: isinstance(x, jax.sharding.Sharding))
    assert len(shs) == len(leaves)
    want = [_key(p) for p, _ in leaves]
    missing = [k for k in want if k not in r]
    if missing:
        raise KeyError(f"{path}: Schlüssel fehlen: {missing} (vorhanden: {sorted(r.keys())[:16]})")
    extra = sorted(set(r.keys()) - set(want))
    if extra:
        log(f"Hinweis: {path} enthält unbenutzte Schlüssel {extra}")
    out = []
    for (p, x), sh, key in zip(leaves, shs, want):
        a = r.get(key)
        if tuple(a.shape) != tuple(x.shape):
            raise ValueError(f"Form passt nicht für {key}: {tuple(a.shape)} vs {tuple(x.shape)}")
        out.append(_put_sharded(a, sh, np.float32))
        del a
    return jax.tree_util.tree_unflatten(treedef, out)


def load_params_npz(path: str, like) -> Dict:
    """Lädt params.npz in die Struktur von `like` (gleiche Schlüssel) als numpy (Host)."""
    r = NpzReader(path)
    leaves, treedef = jax.tree_util.tree_flatten_with_path(like)
    out = []
    for p, x in leaves:
        key = _key(p)
        a = r.get(key)
        if a.shape != x.shape:
            raise ValueError(f"Form passt nicht für {key}: {a.shape} vs {x.shape}")
        out.append(np.array(a, dtype=np.float32))
    return jax.tree_util.tree_unflatten(treedef, out)


def load_opt_sharded(path: str, like, shardings):
    """Lädt opt.npz (arr_0, arr_1, ... in Blatt-Reihenfolge) direkt verteilt.
    Gibt None zurück, wenn der Zustand nicht zur aktuellen Optimierer-Struktur passt."""
    r = NpzReader(path)
    leaves, treedef = jax.tree_util.tree_flatten(like)
    shs = jax.tree.leaves(shardings, is_leaf=lambda x: isinstance(x, jax.sharding.Sharding))
    if len(r.keys()) != len(leaves) or any(f"arr_{i}" not in r for i in range(len(leaves))):
        return None
    if any(tuple(r.shape(f"arr_{i}")) != tuple(x.shape) for i, x in enumerate(leaves)):
        return None
    out = [_put_sharded(r.get(f"arr_{i}"), sh, x.dtype) for i, (x, sh) in enumerate(zip(leaves, shs))]
    return jax.tree_util.tree_unflatten(treedef, out)


def load_opt_npz(path: str, like):
    z = np.load(path)
    leaves, treedef = jax.tree_util.tree_flatten(like)
    arrs = [z[f"arr_{i}"] for i in range(len(leaves))]
    for a, x in zip(arrs, leaves):
        if tuple(a.shape) != tuple(x.shape):
            raise ValueError("Optimiererzustand passt nicht zur Konfiguration")
    return jax.tree_util.tree_unflatten(treedef, arrs)


def _same_fs(a: str, b: str) -> bool:
    return os.stat(a).st_dev == os.stat(b).st_dev


def _swap_in(src: str, ckpt_dir: str) -> None:
    """Fertigen Checkpoint-Ordner `src` (im selben Ordner wie `ckpt_dir`) an dessen Stelle setzen:
    alter Ordner -> .old, neuer -> ckpt_dir (beides rename im selben Ordner), dann .old löschen.
    Scheitert das zweite rename, kommt der alte Stand zurück an seinen Platz."""
    old = ckpt_dir + ".old"
    if os.path.exists(old):
        shutil.rmtree(old)
    if os.path.exists(ckpt_dir):
        os.replace(ckpt_dir, old)
    try:
        os.replace(src, ckpt_dir)
    except OSError:
        if os.path.exists(old) and not os.path.exists(ckpt_dir):
            os.replace(old, ckpt_dir)
        raise
    if os.path.exists(old):
        shutil.rmtree(old, ignore_errors=True)


def _copy_checkpoint(src: str, new: str, files: List[str], parent: str) -> None:
    """Fertigen Checkpoint `src` vollständig nach `new` kopieren (meta.json zuletzt: ohne sie gilt ein Ordner als
    unvollständig). Zu wenig Platz oder ein Fehler beim Kopieren: `new` wird entfernt, der Fehler geworfen."""
    need = sum(os.path.getsize(os.path.join(src, f)) for f in files + ["meta.json"])
    free = shutil.disk_usage(parent).free
    if free < need:
        raise OSError(f"Checkpoint: zu wenig Platz in {parent} ({free / 2**30:.2f} GiB frei, "
                      f"{need / 2**30:.2f} GiB nötig) - alter Checkpoint bleibt, neuer liegt in {src}")
    try:
        os.makedirs(new)
        for f in files + ["meta.json"]:
            shutil.copyfile(os.path.join(src, f), os.path.join(new, f))
    except BaseException:
        shutil.rmtree(new, ignore_errors=True)
        raise


CKPT_DTYPES = ("float32", "bfloat16")


def _as_dtype(items: Iterable[Tuple[str, Any]], dtype: str) -> Iterable[Tuple[str, Any]]:
    """Gleitkomma-Blätter zum Speichern auf `dtype` runden ("float32": unverändert)."""
    for key, x in items:
        if dtype == "bfloat16" and jnp.issubdtype(x.dtype, jnp.floating):
            x = x.astype(jnp.bfloat16)
        yield key, x


def save_checkpoint(ckpt_dir: str, params, opt_state, meta: Dict, tmp_root: str = "",
                    params_dtype: str = "float32") -> None:
    """Schreibt params.npz (+ opt.npz, wenn opt_state nicht None) + meta.json (zuletzt).

    Es gibt nie einen Moment ohne gültigen Checkpoint: Der neue entsteht vollständig in einem
    eigenen Ordner und wird dann per rename gegen den alten getauscht.
    Ohne tmp_root: schreiben in ``<ckpt_dir>.tmp``, dann Tausch. Mit tmp_root (z. B. /kaggle/tmp):
    schreiben dort, dann als ``<ckpt_dir>.new`` neben den alten legen - auf demselben Dateisystem
    per rename; auf einem anderen, oder wenn rename mit EXDEV scheitert (gleiches Gerät, aber
    anderer Einhängepunkt, z. B. zwei Bind-Mounts), vollständig kopiert (meta.json zuletzt) -,
    dann Tausch. Schlägt das Kopieren fehl (z. B. Platz), wird ``.new`` entfernt und der Fehler
    geworfen - der alte Checkpoint bleibt unberührt.
    """
    ckpt_dir = os.path.normpath(ckpt_dir)
    parent = os.path.dirname(os.path.abspath(ckpt_dir))
    os.makedirs(parent, exist_ok=True)
    name = os.path.basename(ckpt_dir)
    if tmp_root:
        os.makedirs(tmp_root, exist_ok=True)
    tmp = os.path.join(tmp_root, name + ".tmp") if tmp_root else ckpt_dir + ".tmp"
    if os.path.exists(tmp):
        shutil.rmtree(tmp)
    os.makedirs(tmp)
    files = []
    if params is not None:
        save_npz_stream(os.path.join(tmp, "params.npz"), _as_dtype(_iter_flat(params), params_dtype))
        files.append("params.npz")
    if opt_state is not None:
        save_npz_stream(os.path.join(tmp, "opt.npz"),
                        ((f"arr_{i}", x) for i, x in enumerate(jax.tree.leaves(opt_state))))
        files.append("opt.npz")
    save_json(meta, os.path.join(tmp, "meta.json"))
    if not tmp_root:
        _swap_in(tmp, ckpt_dir)
        return
    new = ckpt_dir + ".new"
    if os.path.exists(new):
        shutil.rmtree(new)
    moved = False
    if _same_fs(tmp, parent):
        try:
            os.replace(tmp, new)  # schlägt das fehl, ist noch nichts verändert
            moved = True
        except OSError as e:
            if e.errno != errno.EXDEV:
                raise
            log(f"Hinweis: {tmp} lässt sich nicht nach {new} umbenennen (anderer Einhängepunkt) - wird kopiert")
    if not moved:
        _copy_checkpoint(tmp, new, files, parent)
    _swap_in(new, ckpt_dir)
    if not moved:
        shutil.rmtree(tmp, ignore_errors=True)


def checkpoint_params_path(rdir: str, meta: Dict) -> str:
    """params.npz eines Checkpoints (liegt im Ordner oder - nach Trainingsende mit
    ckpt_params_only - als Verweis "params_file" relativ zum Ordner, z. B. ../model/params.npz)."""
    p = os.path.join(rdir, "params.npz")
    if os.path.exists(p):
        return p
    if meta.get("params_file"):
        p = os.path.normpath(os.path.join(rdir, meta["params_file"]))
        if os.path.exists(p):
            return p
    raise FileNotFoundError(f"Keine params.npz zum Checkpoint {rdir}")


# ============================================================================ Modellkonfiguration
def _json_arg(s: str) -> Dict:
    """JSON-Text oder Pfad zu einer JSON-Datei."""
    if not s:
        return {}
    t = s.strip()
    if t.startswith("{"):
        return json.loads(t)
    with open(t, encoding="utf-8") as f:
        return json.load(f)


def find_model_config(src: str) -> Tuple[Optional[Dict], str]:
    """Modellkonfiguration zu einem init_from-/Checkpoint-Pfad (Verzeichnis oder .npz):
    config.json, model/config.json oder "model" aus meta.json."""
    if not src:
        return None, ""
    d = src if os.path.isdir(src) else os.path.dirname(os.path.abspath(src))
    for c in (os.path.join(d, "config.json"), os.path.join(d, "model", "config.json")):
        if os.path.exists(c):
            with open(c, encoding="utf-8") as f:
                return json.load(f), c
    for c in (os.path.join(d, "meta.json"), os.path.join(d, "checkpoint", "meta.json")):
        if os.path.exists(c):
            with open(c, encoding="utf-8") as f:
                m = json.load(f)
            if isinstance(m.get("model"), dict):
                return m["model"], c
    return None, ""


def resume_dir(resume_from: str) -> str:
    """Checkpoint-Ordner zu --resume: der Ordner selbst, wenn er meta.json enthält oder auf
    "checkpoint" endet (auch checkpoint.new/.old nach einem unterbrochenen Tausch), sonst
    <resume_from>/checkpoint."""
    r = resume_from.rstrip("/")
    if os.path.exists(os.path.join(r, "meta.json")) or r.endswith("checkpoint"):
        return r
    return os.path.join(r, "checkpoint")


def resolve_model_config(preset: Optional[str], overrides: Optional[Dict] = None, init_from: str = "",
                         resume_from: str = "") -> Tuple[ModelConfig, str]:
    """Vorrang: Checkpoint (Fortsetzen) > init_from (config.json) > Preset; `overrides`
    (--model-json) ersetzt danach einzelne Felder."""
    base, src = None, ""
    if resume_from:
        base, src = find_model_config(resume_dir(resume_from))
    if base is None and init_from:
        base, src = find_model_config(init_from)
    if base is None:
        name = preset or "base"
        base, src = PRESETS[name].to_dict(), f"Preset {name}"
    elif preset:
        src += f" (--preset {preset} ignoriert)"
    return ModelConfig.from_dict({**base, **(overrides or {})}), src


# ============================================================================ Training
def time_up(elapsed: float, budget_s: float, step: int, total_steps: int, log_every: int, step_s: float) -> bool:
    """Nach Schritt ``step`` wegen des Zeitbudgets stoppen? Die Schritte laufen asynchron voraus, echt gemessen ist die
    Zeit nur an den Log-Punkten: Dort wird schon gestoppt, wenn der nächste Log-Abstand das Budget reißen würde (sonst
    käme das Speichern zu spät) - nicht aber kurz vor dem Ziel, dafür lohnt keine zusätzliche Sitzung."""
    if step >= total_steps:
        return False
    if step % log_every == 0 and total_steps - step > log_every:
        elapsed += log_every * step_s
    return elapsed > budget_s


def build_step_fns(mcfg: ModelConfig, tc: TrainConfig, tx, mesh, param_sh, opt_sh, accum: int):
    act_spec = NamedSharding(mesh, P("data", None, None)) if mesh.size > 1 else None
    batch_sh = NamedSharding(mesh, P(None, "data", None))

    def micro_loss(params, tok, msk):
        inp, tgt, m = tok[:, :-1], tok[:, 1:], msk[:, 1:]
        total, (nll, ntok) = loss_fn(params, inp, tgt, m, mcfg, z_loss=tc.z_loss, remat=tc.remat,
                                     act_spec=act_spec)
        return total * ntok, (nll * ntok, ntok)

    n_freeze = freeze_steps(tc)
    fmask = frozen_mask(tc, param_sh)  # None ohne Einfrierphase

    def make_train_step(freeze_phase: bool):
        """Ein Optimiererschritt mit Akkumulation über die Mikro-Batches. freeze_phase=True: Schritt der
        Einfrierphase - die eingefrorenen Blätter gehen als Konstanten (stop_gradient) in den Verlust, ihre
        Gewichtsgradienten (dW = x^T dy) werden also gar nicht berechnet; der Gradient der Aktivierungen läuft
        weiter durch alle Schichten bis zu den Embeddings."""
        def loss_of(params, tok, msk):
            if freeze_phase:
                params = jax.tree.map(lambda p, f: jax.lax.stop_gradient(p) if f else p, params, fmask)
            return micro_loss(params, tok, msk)

        grad_fn = jax.value_and_grad(loss_of, has_aux=True)

        def train_step(params, opt_state, tokens, masks, step):
            def body(carry, xs):
                g_acc, nll_acc, n_acc = carry
                tok, msk = xs
                (_, (nll_sum, ntok)), g = grad_fn(params, tok, msk)
                if freeze_phase:  # eingefrorene Blätter: Gradient ist 0, nichts aufaddieren
                    g_acc = jax.tree.map(lambda a, b, f: a if f else a + b.astype(jnp.float32), g_acc, g, fmask)
                else:
                    g_acc = jax.tree.map(lambda a, b: a + b.astype(jnp.float32), g_acc, g)
                return (g_acc, nll_acc + nll_sum, n_acc + ntok), None

            g0 = jax.tree.map(lambda p: jnp.zeros(p.shape, jnp.float32), params)
            g0 = jax.lax.with_sharding_constraint(g0, param_sh)
            (g, nll_sum, ntok), _ = jax.lax.scan(body, (g0, jnp.float32(0), jnp.float32(0)), (tokens, masks))
            g = jax.tree.map(lambda x: x / ntok, g)
            if fmask is not None and not freeze_phase:
                # Voller Schritt, aber noch in der Einfrierphase aufgerufen: Gradienten eingefrorener Gruppen vor
                # dem Clip auf 0, damit die Clip-Norm (und |g| im Log) nur die trainierbaren Gruppen misst (im
                # Schritt der Einfrierphase sind sie ohnehin 0)
                frozen_now = step < n_freeze
                g = jax.tree.map(lambda x, f: jnp.where(frozen_now, jnp.zeros_like(x), x) if f else x, g, fmask)
            gnorm = optax.global_norm(g)
            updates, opt_state = tx.update(g, opt_state, params)
            # Update exakt 0 (Einfrierphase, Lernrate 0) -> Gewicht bit-genau unverändert (auch -0.0)
            params = jax.tree.map(lambda p, u: jnp.where(u == 0, p, p + u.astype(p.dtype)), params, updates)
            return params, opt_state, {"loss": nll_sum / ntok, "gnorm": gnorm, "ntok": ntok}

        return jax.jit(train_step, in_shardings=(param_sh, opt_sh, batch_sh, batch_sh, NamedSharding(mesh, P())),
                       out_shardings=(param_sh, opt_sh, None), donate_argnums=(0, 1))

    full_step = make_train_step(False)
    if fmask is None:
        train_step = full_step
    else:
        frozen_step = make_train_step(True)

        def train_step(params, opt_state, tokens, masks, step):
            """Schritte 0..n_freeze-1: Schritt der Einfrierphase, danach der volle (jeder wird beim ersten
            Aufruf kompiliert; spätere Sitzungen ab Schritt n_freeze kompilieren nur den vollen)."""
            fn = frozen_step if int(step) < n_freeze else full_step
            return fn(params, opt_state, tokens, masks, step)

        train_step.frozen, train_step.full = frozen_step, full_step

    eval_sh = NamedSharding(mesh, P("data", None))

    def eval_step(params, tok, msk):
        inp, tgt, m = tok[:, :-1], tok[:, 1:], msk[:, 1:]
        _, (nll, ntok) = loss_fn(params, inp, tgt, m, mcfg, z_loss=0.0, remat="none", act_spec=act_spec)
        return nll, ntok

    eval_step = jax.jit(eval_step, in_shardings=(param_sh, eval_sh, eval_sh))
    return train_step, eval_step, batch_sh, eval_sh


def run(tc: TrainConfig, mcfg: ModelConfig, mixture: Dict[str, float], tok_path: str = "",
        sample_prompts: Optional[list] = None, anneal_mixture: Optional[Dict[str, float]] = None) -> str:
    t_start = time.time()
    os.makedirs(tc.out_dir, exist_ok=True)
    devices = jax.devices()
    n_dev = len(devices)
    kind = devices[0].device_kind
    log(f"Geräte: {n_dev} x {kind}  (JAX {jax.__version__})")
    check_devices(devices)
    # Ringordnung: so liegen Nachbarn im Mesh auch auf dem TPU-Netz nebeneinander (auf CPU/GPU ändert sich nichts)
    mesh = Mesh(create_device_mesh((n_dev,), devices), ("data",))
    peak = PEAK_FLOPS.get(kind, PEAK_FLOPS.get(devices[0].platform, 1e12))

    assert tc.global_batch_seqs % tc.micro_batch_seqs == 0
    assert tc.micro_batch_seqs % n_dev == 0, "micro_batch_seqs muss durch Gerätezahl teilbar sein"
    accum = tc.global_batch_seqs // tc.micro_batch_seqs
    tokens_per_step = tc.global_batch_seqs * tc.seq_len
    total_steps = max(1, int(math.ceil(tc.total_tokens / tokens_per_step)))

    # ---------------- Daten
    sft = tc.loss_mask
    if sft:
        loader = RowLoader(tc.data_dir, seed=tc.seed)
        assert loader.T1 == tc.seq_len + 1, f"SFT-Zeilenlänge {loader.T1} != seq_len+1"
    else:
        loader = MixtureLoader(tc.data_dir, tc.seq_len, mixture, seed=tc.seed)
        log(f"Mischung: { {k: round(v, 3) for k, v in loader.weights.items()} }")

    # ---------------- Parameter + Optimierer (direkt verteilt erzeugen bzw. laden)
    extra = tc.extra or {}
    params_only = bool(extra.get("ckpt_params_only", False))
    ckpt_tmp = str(extra.get("ckpt_tmp_dir", "") or "")
    ckpt_dtype = str(extra.get("ckpt_dtype", "float32") or "float32")
    if ckpt_dtype not in CKPT_DTYPES:
        raise ValueError(f"extra['ckpt_dtype'] muss eines von {CKPT_DTYPES} sein, nicht {ckpt_dtype!r}")
    key = jax.random.PRNGKey(tc.seed)
    abstract = jax.eval_shape(lambda k: init_params(mcfg, k), key)
    p_specs = tree_specs(abstract, n_dev, tc.fsdp)
    param_sh = to_shardings(mesh, p_specs)
    tx0 = build_optimizer(tc, total_steps, abstract)  # nur für die Struktur des Zustands
    opt_abstract = jax.eval_shape(tx0.init, abstract)
    opt_sh = to_shardings(mesh, tree_specs(opt_abstract, n_dev, tc.fsdp))
    opt_init = jax.jit(tx0.init, out_shardings=opt_sh)

    step = 0
    tokens_seen = 0
    resume_meta = None
    step_offset, rewarm_from = 0, None  # Plan-Verschiebung des Optimierers (neu angelegt oder aus meta.json)
    ckpt_dir = os.path.join(tc.out_dir, "checkpoint")
    t_load = time.time()
    if tc.resume_from:
        rdir = resume_dir(tc.resume_from)
        with open(os.path.join(rdir, "meta.json")) as f:
            resume_meta = json.load(f)
        src = checkpoint_params_path(rdir, resume_meta)
        params = load_params_sharded(src, abstract, param_sh)
        step = int(resume_meta["step"])
        tokens_seen = int(resume_meta["tokens_seen"])
        loader.load_state_dict(resume_meta["loader"])
        opt_state = None
        opt_file = os.path.join(rdir, "opt.npz")
        if os.path.exists(opt_file) and not extra.get("reset_optimizer", False):
            opt_state = load_opt_sharded(opt_file, opt_abstract, opt_sh)
            if opt_state is None:
                log("Optimiererzustand im Checkpoint passt nicht zum Optimierer - wird neu angelegt")
            else:
                # Der geladene Zustand zählt ab dem Schritt, an dem er angelegt wurde: dessen Verschiebung
                # und Wiederaufwärmen gelten weiter (sonst verschöbe sich der Lernratenplan)
                step_offset = int(resume_meta.get("opt_step_offset", 0) or 0)
                rf = resume_meta.get("opt_rewarm_from")
                rewarm_from = None if rf is None else int(rf)
                if step_offset or rewarm_from is not None:
                    log(f"Optimiererzustand geladen (angelegt bei Schritt {step_offset}"
                        + (f", Wiederaufwärmen ab {rewarm_from}" if rewarm_from is not None else "") + ")")
        if opt_state is None:
            opt_state = opt_init(params)
            step_offset = step
            rw = int(extra.get("rewarm_steps", 100))
            rewarm_from = step if rw > 0 else None
            log(f"Optimierer neu initialisiert (Checkpoint ohne Optimiererzustand); "
                f"Wiederaufwärmen über {rw} Schritte ab Schritt {step}")
        log(f"Fortsetzen ab Schritt {step} ({tokens_seen / 1e9:.2f} Mrd. Token), Gewichte aus {src} "
            f"in {time.time() - t_load:.0f}s")
    else:
        if tc.init_from:
            src = tc.init_from
            if src.endswith(".json"):  # config.json des Startmodells genannt: dessen Ordner nehmen
                src = os.path.dirname(src)
            if os.path.isdir(src):
                cand = [os.path.join(src, "checkpoint", "params.npz"), os.path.join(src, "params.npz"),
                        os.path.join(src, "model", "params.npz")]
                src = next((c for c in cand if os.path.exists(c)), None)
                if src is None:
                    raise FileNotFoundError(f"Keine params.npz in {tc.init_from}")
            params = load_params_sharded(src, abstract, param_sh)
            log(f"Gewichte geladen aus {src} in {time.time() - t_load:.0f}s")
        else:
            params = jax.jit(lambda k: init_params(mcfg, k), out_shardings=param_sh)(key)
        opt_state = opt_init(params)
    tx = build_optimizer(tc, total_steps, abstract, step_offset=step_offset, rewarm_from=rewarm_from)
    n_freeze = freeze_steps(tc)
    if n_freeze > step:
        log(f"Einfrierphase: Schritte {step}..{n_freeze - 1} trainieren nur embed/lm_head"
            + (" und Normen" if extra.get("freeze_train_norms", False) else "")
            + "; Schichten erst danach (mit eigenem Aufwärmen)")

    n_params = param_count(abstract)
    fpt = mcfg.flops_per_token(tc.seq_len)
    log(f"Modell: {n_params / 1e6:.1f}M Parameter ({mcfg.num_params(False) / 1e6:.1f}M ohne Embeddings), "
        f"{fpt / 1e9:.2f} GFLOP/Token")
    log(f"Batch: {tc.global_batch_seqs} x {tc.seq_len} = {tokens_per_step / 1e6:.2f}M Token/Schritt, "
        f"Akkumulation {accum}, Schritte gesamt {total_steps}")

    train_step, eval_step, batch_sh, eval_sh = build_step_fns(mcfg, tc, tx, mesh, param_sh, opt_sh, accum)

    # ---------------- Validierung
    if sft:
        vb = loader.val_batch()
        val_sets = {"sft": vb} if vb is not None else {}
    else:
        val_sets = {k: (v, np.ones_like(v, dtype=np.uint8)) for k, v in loader.val_batches(n_dev * 4).items()}

    def run_eval() -> Dict[str, float]:
        res = {}
        for name, (vt, vm) in val_sets.items():
            n = (vt.shape[0] // n_dev) * n_dev
            if n == 0:
                continue
            tot, cnt = 0.0, 0.0
            for i in range(0, n, n_dev * 4):
                sl = slice(i, min(n, i + n_dev * 4))
                k = ((sl.stop - sl.start) // n_dev) * n_dev
                if k == 0:
                    continue
                t = jax.device_put(vt[sl.start:sl.start + k].astype(np.int32), eval_sh)
                m = jax.device_put(vm[sl.start:sl.start + k].astype(np.int32), eval_sh)
                nll, nt = eval_step(params, t, m)
                tot += float(nll) * float(nt)
                cnt += float(nt)
            res[name] = tot / max(cnt, 1)
        return res

    # ---------------- Proben-Generierung (Plausibilitätscheck)
    tok = None
    if tok_path and os.path.exists(tok_path):
        from .tokenizer import Tokenizer
        tok = Tokenizer.load(tok_path)
    sample_prompts = sample_prompts or []
    samp_len = 96
    rep_sh = NamedSharding(mesh, P())
    samp_fn = jax.jit(lambda p, t: logits_fn(p, t, mcfg), in_shardings=(param_sh, rep_sh))

    def run_samples(n_new: int = 40):
        if tok is None or not sample_prompts:
            return []
        outs = []
        for pr in sample_prompts:
            ids = tok.encode(pr) if isinstance(pr, str) else list(pr)
            ids = ids[-(samp_len - n_new):]
            L = len(ids)
            buf = np.full((1, samp_len), tok.pad_id, dtype=np.int32)
            buf[0, :L] = ids
            for j in range(n_new):
                lg = samp_fn(params, jax.device_put(buf, rep_sh))
                nxt = int(jnp.argmax(lg[0, L + j - 1]))
                buf[0, L + j] = nxt
                if nxt in (tok.eot_id, tok.im_end_id):
                    break
            outs.append(tok.decode(buf[0, L:L + n_new].tolist()))
        return outs

    tokens0 = tokens_seen  # Stand zu Beginn dieser Sitzung (für Durchsatzschätzung bei Fortsetzung)
    meta_base = {"model": mcfg.to_dict(), "train": tc.to_dict(), "mixture": mixture, "total_steps": total_steps}
    save_json(meta_base, os.path.join(tc.out_dir, "run_config.json"))
    metrics_f = open(os.path.join(tc.out_dir, "metrics.jsonl"), "a")

    def checkpoint(reason: str):
        if os.environ.get("KERN_NO_CKPT"):  # Messläufe: nichts speichern
            return
        t0 = time.time()
        meta = dict(meta_base, step=step, tokens_seen=tokens_seen, loader=loader.state_dict(),
                    elapsed_s=time.time() - t_start, session_tokens=tokens_seen - tokens0, reason=reason,
                    opt_saved=not params_only, opt_step_offset=step_offset, opt_rewarm_from=rewarm_from,
                    params_dtype=ckpt_dtype)
        save_checkpoint(ckpt_dir, params, None if params_only else opt_state, meta, tmp_root=ckpt_tmp,
                        params_dtype=ckpt_dtype)
        log(f"Checkpoint gespeichert (Schritt {step}, {reason}{', nur Gewichte' if params_only else ''}) "
            f"in {time.time() - t0:.0f}s")

    def require_finite(m):
        """Nicht endlicher Gradient = Gewichte verdorben: den letzten guten Stand nicht überschreiben."""
        if m is not None and not math.isfinite(float(m["gnorm"])):
            log("Gradient ist NaN/Inf - Abbruch ohne Speichern (der letzte Checkpoint bleibt)")
            metrics_f.close()
            raise SystemExit(3)

    if anneal_mixture and not sft:
        decay_start = int(total_steps * (1 - float(tc.extra.get("anneal_frac", tc.decay_frac))))
    else:
        decay_start = None
    annealed = False

    last_ckpt = time.time()
    t_log = time.time()
    tok_log = 0
    step_s = 0.0  # gemessene Sekunden je Schritt (letzter Log-Abstand)
    compiled = set()  # kompilierte Schritt-Arten: "einfrier" (Einfrierphase), "voll"
    stop_reason = "fertig"
    m = None
    while step < total_steps:
        if decay_start is not None and not annealed and step >= decay_start:
            loader.set_weights(anneal_mixture)
            annealed = True
            log(f"Abkühlphase: Mischung jetzt { {k: round(v, 3) for k, v in loader.weights.items()} }")
        if sft:
            toks, msks = loader.next_batch(tc.global_batch_seqs)
        else:
            toks = loader.next_batch(tc.global_batch_seqs)
            msks = np.ones_like(toks, dtype=np.int32)
        toks = toks.reshape(accum, tc.micro_batch_seqs, tc.seq_len + 1)
        msks = msks.reshape(accum, tc.micro_batch_seqs, tc.seq_len + 1).astype(np.int32)
        tb = jax.device_put(toks, batch_sh)
        mb = jax.device_put(msks, batch_sh)
        variant = "einfrier" if step < n_freeze else "voll"
        new_variant = variant not in compiled
        if new_variant:
            log("Kompiliere Trainingsschritt"
                + (" der Einfrierphase (ohne Gewichtsgradienten der eingefrorenen Gruppen)" if variant == "einfrier"
                   else (" für alle Gewichte" if compiled else "")) + " ...")
            tc0 = time.time()
        params, opt_state, m = train_step(params, opt_state, tb, mb, np.int32(step))
        step += 1
        if new_variant:  # Kompilieren zählt nicht in den Durchsatz
            jax.block_until_ready(m["loss"])
            log(f"Kompiliert in {time.time() - tc0:.0f}s")
            compiled.add(variant)
            t_log = time.time()
            tok_log = 0
        else:
            tok_log += tokens_per_step
        tokens_seen += tokens_per_step

        if n_freeze and step == n_freeze:
            log(f"Einfrierphase beendet nach Schritt {step} - ab jetzt trainieren alle Gewichte")
        if step % tc.log_every == 0 or step == total_steps:
            loss = float(m["loss"])
            gn = float(m["gnorm"])
            dt = time.time() - t_log
            tps = tok_log / dt if dt > 0 and tok_log else 0.0
            if tok_log:
                step_s = dt * tokens_per_step / tok_log
            mfu = tps * fpt / (peak * n_dev) if tps else 0.0
            lrs = current_lrs(tc, total_steps, step - 1, rewarm_from)  # Lernrate des eben gemachten Schritts
            lr = lrs["muon" if tc.optimizer == "muon" else "block"]
            eta = (total_steps - step) * tokens_per_step / tps / 3600 if tps else 0
            log(f"Schritt {step}/{total_steps}  Verlust {loss:.4f}  |g| {gn:.3f}  lr {lr:.2e} "
                f"(emb {lrs['embed']:.2e})  {tps / 1e3:.1f}k Tok/s  MFU {mfu * 100:.1f}%  "
                f"{tokens_seen / 1e9:.3f} Mrd. Token  Rest {eta:.2f} h")
            if os.environ.get("KERN_MEMLOG"):
                try:
                    ms = jax.local_devices()[0].memory_stats() or {}
                    log(f"Speicher Gerät 0: Spitze {ms.get('peak_bytes_in_use', 0) / 2**30:.2f} GiB, "
                        f"jetzt {ms.get('bytes_in_use', 0) / 2**30:.2f} GiB, Grenze {ms.get('bytes_limit', 0) / 2**30:.2f} GiB")
                except Exception as e:  # nicht jedes Backend liefert Werte
                    log(f"Speicher: keine Angabe ({e})")
            metrics_f.write(json.dumps({"step": step, "loss": loss, "gnorm": gn, "lr": lr, "lrs": lrs, "tps": tps,
                                        "mfu": mfu, "tokens": tokens_seen, "t": time.time() - t_start}) + "\n")
            metrics_f.flush()
            t_log = time.time()
            tok_log = 0
            if not math.isfinite(loss):
                stop_reason = "NaN"
                log("Verlust ist NaN/Inf - Abbruch ohne Speichern")
                metrics_f.close()
                raise SystemExit(3)

        if step % tc.eval_every == 0 or step == total_steps:
            ev = run_eval()
            smp = run_samples()
            log("Validierung: " + "  ".join(f"{k} {v:.4f}" for k, v in sorted(ev.items())))
            for pr, s in zip(sample_prompts, smp):
                log(f"  Probe: {pr[:40]!r} -> {s[:160]!r}")
            metrics_f.write(json.dumps({"step": step, "val": ev, "samples": smp}) + "\n")
            metrics_f.flush()
            t_log = time.time()
            tok_log = 0

        elapsed = time.time() - t_start
        if time_up(elapsed, tc.time_budget_s, step, total_steps, tc.log_every, step_s):
            stop_reason = "zeitbudget"
            log(f"Zeitbudget erreicht ({elapsed / 3600:.2f} h)")
            break
        if time.time() - last_ckpt > tc.ckpt_every_s:
            require_finite(m)
            checkpoint("periodisch")
            last_ckpt = time.time()
            t_log = time.time()
            tok_log = 0

    require_finite(m)
    checkpoint(stop_reason)
    every_session = bool(extra.get("model_every_session", False)) and not os.environ.get("KERN_NO_CKPT")
    if step >= total_steps or every_session:
        # Endgültige Gewichte zusätzlich separat (für Export/SFT); mit model_every_session auch
        # als Zwischenstand nach einem Zeitbudget-Stopp
        mdir = os.path.join(tc.out_dir, "model")
        os.makedirs(mdir, exist_ok=True)
        ck_params = os.path.join(ckpt_dir, "params.npz")
        if params_only and os.path.exists(ck_params) and not os.environ.get("KERN_NO_CKPT"):
            # Nicht doppelt speichern (Platz): params.npz wandert vom Checkpoint ins Modell,
            # meta.json des Checkpoints verweist darauf (Fortsetzen bleibt möglich). Erst der
            # Verweis (atomar), dann die Datei - der Checkpoint ist in keinem Moment ohne Gewichte.
            mp = os.path.join(ckpt_dir, "meta.json")
            with open(mp, encoding="utf-8") as f:
                meta = json.load(f)
            meta["params_file"] = os.path.join("..", "model", "params.npz")
            save_json(meta, mp + ".part")
            os.replace(mp + ".part", mp)
            os.replace(ck_params, os.path.join(mdir, "params.npz"))
        else:
            save_npz_stream(os.path.join(mdir, "params.npz"), _as_dtype(_iter_flat(params), ckpt_dtype))
        save_json(mcfg.to_dict(), os.path.join(mdir, "config.json"))
        if tok_path and os.path.exists(tok_path):
            shutil.copy(tok_path, os.path.join(mdir, "tokenizer.json"))
        log(f"{'Fertiges Modell' if step >= total_steps else f'Zwischenstand (Schritt {step})'} "
            f"gespeichert in {mdir}")
    metrics_f.close()
    return stop_reason


def main(argv=None):
    ap = argparse.ArgumentParser(description="Kern trainieren")
    ap.add_argument("--preset", default=None, choices=sorted(PRESETS),
                    help="Modellgröße (Standard base); ignoriert, wenn Checkpoint/init_from eine config.json hat")
    ap.add_argument("--model-json", default="",
                    help="ModelConfig als JSON-Text oder Pfad zu einer JSON-Datei (überschreibt Felder)")
    ap.add_argument("--train-json", default="", help="TrainConfig als JSON-Text oder Datei (überschreibt Felder)")
    ap.add_argument("--init-from", default="", help="Startgewichte (Verzeichnis mit config.json + params.npz)")
    ap.add_argument("--data", default="data")
    ap.add_argument("--out", default="out")
    ap.add_argument("--tokenizer", default="")
    ap.add_argument("--mixture", default='{"en": 1.0}')
    ap.add_argument("--anneal-mixture", default="")
    ap.add_argument("--total-tokens", type=float, default=None)
    ap.add_argument("--resume", default="")
    ap.add_argument("--sft", action="store_true")
    ap.add_argument("--prompts", default="[]")
    a = ap.parse_args(argv)
    tj = _json_arg(a.train_json)
    init_from = a.init_from or tj.get("init_from", "")
    resume = a.resume or tj.get("resume_from", "")
    mcfg, src = resolve_model_config(a.preset, _json_arg(a.model_json), init_from, resume)
    log(f"Modellkonfiguration aus {src}")
    # seq_len nicht angegeben: 2048 (höchstens max_seq_len des Modells) - nicht die volle
    # Kontextlänge eines Spendermodells (Qwen3: 32768), die den Speicher sprengen würde
    seq = min(2048, mcfg.max_seq_len)
    if "seq_len" not in tj and seq != mcfg.max_seq_len:
        log(f"seq_len nicht angegeben, max_seq_len={mcfg.max_seq_len} -> trainiere mit seq_len={seq}")
    tc = TrainConfig(preset=a.preset or ("base" if src.startswith("Preset") else "custom"),
                     data_dir=a.data, out_dir=a.out, seq_len=seq)
    tc = TrainConfig.from_dict({**tc.to_dict(), **tj})
    if init_from:
        tc.init_from = init_from
    if a.total_tokens is not None:
        tc.total_tokens = a.total_tokens
    if a.resume:
        tc.resume_from = a.resume
    if a.sft:
        tc.loss_mask = True
    anneal = json.loads(a.anneal_mixture) if a.anneal_mixture else None
    run(tc, mcfg, json.loads(a.mixture), a.tokenizer, json.loads(a.prompts), anneal)


if __name__ == "__main__":
    main()
