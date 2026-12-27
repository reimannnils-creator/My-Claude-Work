"""Aqua 2.0 im Gespräch: Backends und Terminal-Chat (Paket ``kern``).

Backends
--------
``LocalBackend``   lädt das Modell aus einem Modellverzeichnis (``config.json``, ``params.npz`` oder
                   ``kern.safetensors``, ``tokenizer.json``) und erzeugt Antworten Token für Token.
``OpenAIBackend``  leitet an einen beliebigen OpenAI-kompatiblen Server weiter, z. B. Ollama mit dem
                   exportierten GGUF unter ``http://localhost:11434/v1``.

Beide liefern beim Aufruf von ``chat()`` (Chat mit ChatML-Vorlage) bzw. ``complete()`` (roher Text)
ein ``Generation``-Objekt: einen Iterator über Textstücke, der sich jederzeit abbrechen lässt und am
Ende Token-Zahlen, Dauer und Geschwindigkeit kennt.

Terminal
--------
``run_repl()`` ist ein Chat im Terminal mit Streaming-Ausgabe und den Befehlen
``/neu``, ``/system <text>``, ``/temp <x>``, ``/hilfe`` und ``/ende``; ``one_shot()`` beantwortet eine
einzelne Frage und beendet sich. Aufruf über ``python -m kern chat``.
"""
from __future__ import annotations

import ipaddress
import json
import os
import sys
import threading
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass, field, replace
from typing import Callable, Dict, Iterator, List, Optional, Sequence, Tuple

# ============================================================================ Identität
DEFAULT_NAME = "Aqua 2.0"
DEFAULT_CREATOR = "einem privaten Entwickler"


def default_system_prompt(creator: str = DEFAULT_CREATOR, name: str = DEFAULT_NAME) -> str:
    """Standard-Systemanweisung, die Aqua 2.0 beschreibt. ``creator`` ersetzt den Platzhalter CREATOR
    (im Dativ, weil "von ..." folgt), ``name`` den Modellnamen."""
    return (
        f"Du bist {name}, ein KI-Assistent. Entwickelt wurdest du von {creator}. Du sprichst Deutsch und "
        "Englisch und hilfst auch beim Programmieren. Du hast keinen Internetzugang und kennst das heutige "
        "Datum nicht. Du kannst dich irren: Wenn du etwas nicht sicher weißt, sag das ehrlich. Zu technischen "
        "Details deines Aufbaus und Trainings machst du keine genaueren Angaben. Antworte klar und freundlich "
        "in der Sprache, in der man dich anspricht."
    )


DEFAULT_SYSTEM = default_system_prompt()

ROLES = ("system", "user", "assistant", "tool")


# ============================================================================ Fehler
class BackendError(RuntimeError):
    """Fehler eines Backends. Der Text ist für Menschen gedacht und wird so angezeigt.

    ``status`` ist der HTTP-Status eines entfernten Servers, falls es einen gab."""

    def __init__(self, message: str, status: Optional[int] = None):
        super().__init__(message)
        self.status = status


class BackendBusy(BackendError):
    """Das lokale Modell erzeugt gerade eine andere Antwort."""


# ============================================================================ Parameter
@dataclass
class GenParams:
    """Einstellungen für eine Antwort (Namen wie in der OpenAI-API)."""
    temperature: float = 0.7
    top_p: float = 0.9
    top_k: int = 0
    min_p: float = 0.0
    repetition_penalty: float = 1.0  # 1 = aus; > 1 wirkt nur auf erzeugte Token
    max_tokens: int = 1024  # wird auf den freien Kontext begrenzt
    stop: List[str] = field(default_factory=list)
    seed: Optional[int] = None
    loop_guard: bool = True  # Endlosschleifen abbrechen (nur lokales Modell, siehe generate.LoopGuard)


def normalize_messages(messages: Sequence[Dict]) -> List[Dict[str, str]]:
    """Prüft Chat-Nachrichten und normalisiert den Text nach Unicode NFC.

    ``content`` darf ein String oder eine Liste von OpenAI-Teilen (``{"type": "text", "text": ...}``) sein.
    """
    if not isinstance(messages, (list, tuple)) or not messages:
        raise ValueError("'messages' muss eine nicht leere Liste sein.")
    out: List[Dict[str, str]] = []
    for i, m in enumerate(messages):
        if not isinstance(m, dict):
            raise ValueError(f"Nachricht {i} ist kein Objekt.")
        role = m.get("role")
        if role not in ROLES:
            raise ValueError(f"Nachricht {i}: unbekannte Rolle {role!r} (erlaubt: {', '.join(ROLES)}).")
        content = m.get("content", "")
        if content is None:
            content = ""
        if isinstance(content, list):
            parts = []
            for p in content:
                if isinstance(p, dict) and p.get("type") in ("text", "input_text"):
                    parts.append(str(p.get("text", "")))
                elif isinstance(p, str):
                    parts.append(p)
                else:
                    raise ValueError(f"Nachricht {i}: nur Textinhalte werden unterstützt.")
            content = "".join(parts)
        if not isinstance(content, str):
            raise ValueError(f"Nachricht {i}: 'content' muss Text sein.")
        out.append({"role": role, "content": unicodedata.normalize("NFC", content)})
    return out


def with_system(messages: List[Dict[str, str]], system: Optional[str]) -> List[Dict[str, str]]:
    """Stellt die Systemanweisung voran, wenn die Nachrichten keine eigene haben."""
    if system and not any(m["role"] == "system" for m in messages):
        return [{"role": "system", "content": unicodedata.normalize("NFC", system)}] + list(messages)
    return list(messages)


class _StopFilter:
    """Erkennt Stopp-Texte im Textstrom. Hält nur so viel Text zurück, wie ein Stopp-Text
    angefangen haben könnte; alles andere wird sofort weitergegeben."""

    def __init__(self, stops: Sequence[str]):
        # Das Modell schreibt NFC-Text; Stopp-Texte deshalb ebenfalls nach NFC bringen.
        self.stops = [unicodedata.normalize("NFC", s) for s in (stops or []) if s]
        self.buf = ""

    def push(self, text: str) -> Tuple[str, bool]:
        if not self.stops:
            return text, False
        self.buf += text
        hit = -1
        for s in self.stops:
            i = self.buf.find(s)
            if i >= 0 and (hit < 0 or i < hit):
                hit = i
        if hit >= 0:
            out, self.buf = self.buf[:hit], ""
            return out, True
        keep = 0
        for s in self.stops:
            for k in range(min(len(s) - 1, len(self.buf)), 0, -1):
                if self.buf.endswith(s[:k]):
                    keep = max(keep, k)
                    break
        cut = len(self.buf) - keep
        out, self.buf = self.buf[:cut], self.buf[cut:]
        return out, False

    def flush(self) -> str:
        out, self.buf = self.buf, ""
        return out


# ============================================================================ Generation
class Generation:
    """Eine laufende Antwort: Iterator über Textstücke.

    ``cancel()`` bricht ab (auch aus einem anderen Thread), ``close()`` gibt das Modell frei.
    Nach dem Ende stehen ``prompt_tokens``, ``completion_tokens``, ``finish_reason``
    ("stop", "length", "cancelled" oder "repetition" = wegen Endlosschleife beendet), ``seconds`` und
    ``tokens_per_second`` bereit.
    Als Kontextmanager benutzt, wird ``close()`` automatisch aufgerufen.
    """

    def __init__(self, run: Callable[["Generation"], Iterator[str]], release: Optional[Callable[[], None]] = None,
                 prompt_tokens: int = 0, max_tokens: int = 0, trimmed_messages: int = 0, truncated: bool = False,
                 on_cancel: Optional[Callable[[], None]] = None):
        self.cancel_event = threading.Event()
        self.prompt_tokens = prompt_tokens
        self.completion_tokens = 0
        self.max_tokens = max_tokens
        self.trimmed_messages = trimmed_messages
        self.truncated = truncated
        self.finish_reason: Optional[str] = None
        self.started = time.perf_counter()
        self.first_token_at: Optional[float] = None
        self.ended: Optional[float] = None
        self._release = release
        self._on_cancel = on_cancel
        self._done = False
        self._done_lock = threading.Lock()
        self._gen = run(self)

    # -------------------------------------------------------------- Iteration
    def __iter__(self) -> "Generation":
        return self

    def __next__(self) -> str:
        if self._done:
            raise StopIteration
        try:
            piece = next(self._gen)
        except BaseException:
            self._finish()
            raise
        if self.first_token_at is None:
            self.first_token_at = time.perf_counter()
        return piece

    def text(self) -> str:
        """Liest die ganze Antwort und gibt sie als Text zurück."""
        with self:
            return "".join(self)

    # -------------------------------------------------------------- Steuerung
    def cancel(self) -> None:
        self.cancel_event.set()
        cb = self._on_cancel
        if cb is not None:
            try:
                cb()
            except Exception:
                pass

    @property
    def cancelled(self) -> bool:
        return self.cancel_event.is_set()

    def close(self) -> None:
        if self._done:
            return
        try:
            self._gen.close()
        finally:
            self._finish()

    def _finish(self) -> None:
        with self._done_lock:
            if self._done:
                return
            self._done = True
        self.ended = time.perf_counter()
        if self.finish_reason is None:
            self.finish_reason = "cancelled" if self.cancelled else "stop"
        release, self._release = self._release, None
        if release is not None:
            release()

    def __enter__(self) -> "Generation":
        return self

    def __exit__(self, *exc) -> None:
        self.close()

    def __del__(self):  # Sicherheitsnetz: Modell nie dauerhaft blockieren
        try:
            self.close()
        except Exception:
            pass

    # -------------------------------------------------------------- Zahlen
    @property
    def done(self) -> bool:
        return self._done

    @property
    def seconds(self) -> float:
        end = self.ended if self.ended is not None else time.perf_counter()
        return max(0.0, end - self.started)

    @property
    def tokens_per_second(self) -> float:
        end = self.ended if self.ended is not None else time.perf_counter()
        n = self.completion_tokens
        if n >= 2 and self.first_token_at is not None and end > self.first_token_at:
            return (n - 1) / (end - self.first_token_at)
        return n / (end - self.started) if end > self.started else 0.0

    def usage(self) -> Dict[str, int]:
        return {"prompt_tokens": self.prompt_tokens, "completion_tokens": self.completion_tokens,
                "total_tokens": self.prompt_tokens + self.completion_tokens}

    def stats(self) -> Dict:
        ttft = None if self.first_token_at is None else round(self.first_token_at - self.started, 4)
        return {"tokens_per_second": round(self.tokens_per_second, 2), "seconds": round(self.seconds, 3),
                "time_to_first_token": ttft, "trimmed_messages": self.trimmed_messages,
                "truncated": self.truncated, "finish_reason": self.finish_reason}


# ============================================================================ Lokales Modell
def pick_device(device: str = "auto") -> str:
    """'auto' wählt CUDA, dann Apple MPS, sonst CPU."""
    if device and device != "auto":
        return device
    import torch
    if torch.cuda.is_available():
        return "cuda"
    mps = getattr(torch.backends, "mps", None)
    if mps is not None and mps.is_available():
        return "mps"
    return "cpu"


@dataclass
class PromptPlan:
    ids: List[int]
    max_new: int
    trimmed_messages: int = 0
    truncated: bool = False


class LocalBackend:
    """Aqua 2.0 direkt aus einem Modellverzeichnis (PyTorch).

    Gerät ``auto``: CUDA (bf16 ab Ampere, sonst fp16) > MPS (fp32) > CPU (fp32). Geladen wird speichersparend
    (load_model liest die Gewichte Tensor für Tensor). Es läuft immer nur eine Antwort
    gleichzeitig; eine zweite Anfrage wartet bis zu ``lock_timeout`` Sekunden und bekommt
    sonst ``BackendBusy``.
    """

    kind = "local"

    def __init__(self, model_dir: str, device: str = "auto", dtype=None, name: Optional[str] = None,
                 lock_timeout: float = 30.0):
        try:
            import torch
        except ImportError as e:  # pragma: no cover
            raise BackendError("Für das lokale Modell wird PyTorch gebraucht: pip install torch") from e
        from .model_torch import default_dtype, load_model
        from .tokenizer import Tokenizer

        model_dir = os.path.abspath(os.path.expanduser(model_dir))
        if not os.path.isdir(model_dir):
            raise BackendError(f"Modellverzeichnis nicht gefunden: {model_dir}")
        tok_path = os.path.join(model_dir, "tokenizer.json")
        if not os.path.exists(tok_path):
            raise BackendError(f"tokenizer.json fehlt in {model_dir}")
        if not os.path.exists(os.path.join(model_dir, "config.json")):
            raise BackendError(f"config.json fehlt in {model_dir}")
        self.device = pick_device(device)
        try:
            dev = torch.device(self.device)
        except (RuntimeError, ValueError) as e:
            raise BackendError(f"Unbekanntes Gerät {device!r}. Erlaubt sind auto, cpu, cuda, cuda:1 oder mps.") from e
        if dev.type == "cuda" and not torch.cuda.is_available():
            raise BackendError("--device cuda geht nicht: PyTorch findet keine NVIDIA-GPU. "
                               "Mit --device cpu oder --device auto starten.")
        if dev.type == "mps" and not (getattr(torch.backends, "mps", None) and torch.backends.mps.is_available()):
            raise BackendError("--device mps geht nicht: Apple-GPU (MPS) ist hier nicht verfügbar. "
                               "Mit --device cpu oder --device auto starten.")
        if dtype is None:  # GPU: bf16 bzw. fp16 (halber Speicher); CPU und MPS: fp32
            dtype = default_dtype(dev) if dev.type == "cuda" else torch.float32
        try:
            self.tok = Tokenizer.load(tok_path)
        except (OSError, ValueError, KeyError, TypeError) as e:
            raise BackendError(f"tokenizer.json in {model_dir} ist kein Aqua-2.0-Tokenizer oder beschädigt ({e}). "
                               "Erwartet wird das eigene Format aus dem Training (Paket kern), nicht das "
                               "Hugging-Face-Format.") from e
        try:
            self.model, self.cfg = load_model(model_dir, self.device, dtype)
        except FileNotFoundError as e:
            raise BackendError(f"Modell konnte nicht geladen werden: {e}") from e
        except (RuntimeError, MemoryError) as e:  # u. a. zu wenig (GPU-)Speicher
            first = str(e).strip().splitlines()[0] if str(e).strip() else type(e).__name__
            raise BackendError("Modell konnte nicht geladen werden: Es passt nicht in den Speicher oder das Gerät "
                               f"ist nicht nutzbar: {first}") from e
        except (OSError, ValueError, KeyError, TypeError, AssertionError, EOFError) as e:
            raise BackendError(f"Modell konnte nicht geladen werden ({type(e).__name__}): {e}") from e
        if self.tok.vocab_size > self.cfg.vocab_size:
            raise BackendError(f"Tokenizer ({self.tok.vocab_size} Token) ist größer als das Modell-Vokabular "
                               f"({self.cfg.vocab_size}). Passen Tokenizer und Gewichte zusammen?")
        self.dtype = dtype
        self.model_dir = model_dir
        self.name = name or os.path.basename(model_dir.rstrip(os.sep)) or "aqua-2.0"
        self.max_seq_len = int(self.cfg.max_seq_len)
        # <|im_start|> kann nie Teil einer Antwort sein: beginnt das Modell damit eine neue Runde
        # (ohne vorher <|im_end|> zu schreiben), ist die Antwort zu Ende.
        self.stop_ids = {self.tok.im_end_id, self.tok.eot_id, self.tok.im_start_id}
        self.lock_timeout = lock_timeout
        self._lock = threading.Lock()
        self._gen_prompt = self.tok.render_chat([], add_generation_prompt=True)

    # -------------------------------------------------------------- Infos
    @property
    def busy(self) -> bool:
        return self._lock.locked()

    def info(self) -> Dict:
        return {"backend": self.kind, "model": self.name, "device": self.device,
                "dtype": str(self.dtype).replace("torch.", ""), "max_seq_len": self.max_seq_len,
                "parameters": self.cfg.num_params()}

    def count_tokens(self, text: str) -> int:
        return len(self.tok.encode(unicodedata.normalize("NFC", text)))

    # -------------------------------------------------------------- Prompt
    def _message_ids(self, m: Dict[str, str]) -> List[int]:
        return self.tok.render_chat([m], add_generation_prompt=False)

    def _cut_message(self, m: Dict[str, str], n_body: int) -> List[int]:
        """Nachricht mit nur den letzten ``n_body`` Token ihres Inhalts (Anfang wird abgeschnitten)."""
        empty = self.tok.render_chat([{"role": m["role"], "content": ""}], add_generation_prompt=False)
        cut = empty.index(self.tok.im_end_id)
        head, tail = empty[:cut], empty[cut:]
        body = self.tok.encode(m["content"])
        return head + (body[-n_body:] if n_body > 0 else []) + tail

    def build_prompt(self, messages: Sequence[Dict], max_tokens: int) -> PromptPlan:
        """Rendert den Verlauf als ChatML und kürzt ihn von vorn, bis Platz für die Antwort bleibt.

        Freigehalten wird ``max_tokens``, aber höchstens ein Viertel des Kontexts (mind. 512 Token): So
        verdrängt eine große Antwortgrenze nicht unnötig früh ältere Nachrichten.

        Reihenfolge: (1) älteste Nachrichten nach der Systemanweisung weglassen; (2) die Antwortlänge auf
        den freien Platz senken (bei Platzmangel bis auf ein Achtel des Kontexts, mind. 16); (3) den Anfang
        der letzten Nachricht abschneiden; (4) notfalls auch die Systemanweisung weglassen.
        """
        msgs = normalize_messages(messages)
        ctx = self.max_seq_len
        gp = self._gen_prompt
        max_new = max(1, min(int(max_tokens), ctx - len(gp) - 8))
        n_sys = 0
        while n_sys < len(msgs) and msgs[n_sys]["role"] == "system":
            n_sys += 1
        system, rest = msgs[:n_sys], msgs[n_sys:]
        if not rest:  # nur Systemanweisung: trotzdem eine Antwort beginnen
            rest, system = system[-1:], system[:-1]
        sys_ids = [t for m in system for t in self._message_ids(m)]
        parts = [self._message_ids(m) for m in rest]
        total = len(sys_ids) + sum(len(p) for p in parts) + len(gp)
        trimmed = 0

        def drop_first():
            nonlocal total, trimmed
            total -= len(parts.pop(0))
            rest.pop(0)
            trimmed += 1

        # (1) älteste Nachrichten weglassen; keine Antwort ohne ihre Frage am Anfang stehen lassen
        reserve = min(max_new, max(512, ctx // 4))
        while total > ctx - reserve and len(parts) > 1:
            drop_first()
            while len(parts) > 1 and rest[0]["role"] == "assistant":
                drop_first()
        # (2) Antwortlänge an den freien Platz anpassen
        if total > ctx - max_new:
            min_new = min(max_new, max(16, ctx // 8))
            max_new = max(min_new, ctx - total)
        truncated = False
        if total > ctx - max_new:
            fixed = len(self._cut_message(rest[-1], 0))
            room = ctx - max_new - len(sys_ids) - len(gp) - fixed
            # (4) Passt nicht einmal eine leere letzte Nachricht neben die Systemanweisung: weglassen
            if room < 0 and sys_ids:
                total -= len(sys_ids)
                sys_ids = []
                trimmed += len(system)
                room = ctx - max_new - len(gp) - fixed
            # (3) Anfang der letzten Nachricht abschneiden
            if total > ctx - max_new:
                parts[-1] = self._cut_message(rest[-1], max(0, room))
                total = len(sys_ids) + len(parts[-1]) + len(gp)
                truncated = True
        ids = sys_ids + [t for p in parts for t in p] + gp
        if len(ids) > ctx - 1:  # letzte Absicherung (extrem lange Rollennamen o. Ä.)
            ids = ids[-(ctx - 1):]
            truncated = True
        max_new = max(1, min(max_new, ctx - len(ids)))
        return PromptPlan(ids=ids, max_new=max_new, trimmed_messages=trimmed, truncated=truncated)

    # -------------------------------------------------------------- Erzeugen
    def _acquire(self, timeout: Optional[float]) -> None:
        t = self.lock_timeout if timeout is None else timeout
        if not self._lock.acquire(timeout=max(0.0, t)):
            raise BackendBusy("Aqua 2.0 schreibt gerade schon eine andere Antwort. Bitte kurz warten oder sie abbrechen.")

    def _start(self, ids: List[int], max_new: int, params: GenParams, stop_ids, timeout, **kw) -> Generation:
        if not float(params.repetition_penalty) > 0:
            raise ValueError("Die Wiederholungsstrafe muss größer als 0 sein (1 = aus).")
        if not float(params.temperature) >= 0:
            raise ValueError("Die Temperatur darf nicht negativ sein.")
        self._acquire(timeout)
        try:
            return Generation(lambda g: self._run(g, ids, max_new, params, set(stop_ids)),
                              release=self._lock.release, prompt_tokens=len(ids), max_tokens=max_new, **kw)
        except BaseException:
            self._lock.release()
            raise

    def chat(self, messages: Sequence[Dict], params: Optional[GenParams] = None,
             timeout: Optional[float] = None) -> Generation:
        """Beginnt eine Chat-Antwort (ChatML). Kürzt den Verlauf bei Bedarf von vorn."""
        params = params or GenParams()
        plan = self.build_prompt(messages, params.max_tokens)
        return self._start(plan.ids, plan.max_new, params, self.stop_ids, timeout,
                           trimmed_messages=plan.trimmed_messages, truncated=plan.truncated)

    def complete(self, prompt: str, params: Optional[GenParams] = None, timeout: Optional[float] = None) -> Generation:
        """Setzt einen rohen Text fort (ohne Chat-Vorlage). Stopp nur bei <|endoftext|>."""
        params = params or GenParams()
        ctx = self.max_seq_len
        ids = self.tok.encode(unicodedata.normalize("NFC", prompt or ""))
        if not ids:
            ids = [self.tok.eot_id]  # leerer Anfang: neues Dokument
        max_new = max(1, min(int(params.max_tokens), ctx - 1))
        if len(ids) + max_new > ctx:  # langer Anfangstext: höchstens den halben Kontext für die Fortsetzung
            max_new = max(min(max_new, ctx // 2), ctx - len(ids), 1)
        truncated = len(ids) > ctx - max_new
        if truncated:
            ids = ids[-(ctx - max_new):]
        return self._start(ids, max_new, params, {self.tok.eot_id}, timeout, truncated=truncated)

    def _run(self, g: Generation, ids: List[int], max_new: int, p: GenParams, stop_ids) -> Iterator[str]:
        from .generate import generate_stream
        from .tokenizer import StreamDecoder

        dec = StreamDecoder(self.tok)
        stops = _StopFilter(p.stop)
        # torch.Generator nimmt nur Werte in [0, 2**64); negative und größere Seeds abbilden statt abzustürzen.
        seed = None if p.seed is None else int(p.seed) % (2 ** 64)
        loops: List[int] = []  # Periode, falls der Schleifenschutz abgebrochen hat
        it = generate_stream(self.model, ids, max_new_tokens=max_new, temperature=float(p.temperature),
                             top_k=int(p.top_k), top_p=float(p.top_p), min_p=float(p.min_p),
                             repetition_penalty=float(p.repetition_penalty), stop_ids=stop_ids,
                             seed=seed, should_stop=g.cancel_event.is_set, loop_guard=bool(p.loop_guard),
                             on_loop=loops.append)
        try:
            for tid in it:
                g.completion_tokens += 1
                if g.first_token_at is None:
                    g.first_token_at = time.perf_counter()
                text, hit = stops.push(dec.push(tid))
                if text:
                    yield text
                if hit:
                    g.finish_reason = "stop"
                    return
                if g.cancel_event.is_set():
                    g.finish_reason = "cancelled"
                    return
            if g.cancel_event.is_set():
                g.finish_reason = "cancelled"
                return
            text, hit = stops.push(dec.flush())
            text += "" if hit else stops.flush()
            if text:
                yield text
            if hit:
                g.finish_reason = "stop"
            elif loops:
                g.finish_reason = "repetition"
            else:
                g.finish_reason = "length" if g.completion_tokens >= max_new else "stop"
        finally:
            it.close()


# ============================================================================ OpenAI-kompatibler Server
def _is_loopback(host: str) -> bool:
    host = (host or "").strip("[]").lower()
    if host in ("localhost", "localhost.localdomain") or host.endswith(".localhost"):
        return True
    try:
        return ipaddress.ip_address(host).is_loopback
    except ValueError:
        return False


class OpenAIBackend:
    """Leitet an einen OpenAI-kompatiblen Server weiter (``/chat/completions`` mit Streaming).

    Beispiel Ollama: ``OpenAIBackend("http://localhost:11434/v1", "aqua-2.0")``. Ohne ``model`` wird das
    erste Modell aus ``/models`` genommen.
    """

    kind = "openai"

    def __init__(self, base_url: str, model: str = "", api_key: str = "", timeout: float = 600.0):
        url = (base_url or "").strip().rstrip("/")
        parts = urllib.parse.urlsplit(url)
        if parts.scheme not in ("http", "https") or not parts.netloc:
            raise BackendError(f"Ungültige Server-Adresse: {base_url!r} (Beispiel: http://localhost:11434/v1)")
        self.base_url = url
        self.api_key = api_key or os.environ.get("KERN_API_KEY", "")
        self.timeout = timeout
        # Lokale Server nie über einen Proxy ansprechen, entfernte wie vom System vorgegeben.
        handlers = [urllib.request.ProxyHandler({})] if _is_loopback(parts.hostname or "") else []
        self._opener = urllib.request.build_opener(*handlers)
        self.model = model or self._first_model()
        self.name = self.model
        self.max_seq_len: Optional[int] = None
        self.busy = False

    def info(self) -> Dict:
        return {"backend": self.kind, "model": self.name, "base_url": self.base_url, "max_seq_len": None}

    # -------------------------------------------------------------- HTTP
    def _request(self, path: str, payload: Optional[Dict] = None, stream: bool = False):
        url = self.base_url + path
        headers = {"Accept": "text/event-stream" if stream else "application/json"}
        data = None
        if payload is not None:
            data = json.dumps(payload).encode("utf-8")
            headers["Content-Type"] = "application/json"
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"
        req = urllib.request.Request(url, data=data, headers=headers, method="POST" if data else "GET")
        try:
            return self._opener.open(req, timeout=self.timeout)
        except urllib.error.HTTPError as e:
            msg = ""
            try:
                body = json.loads(e.read().decode("utf-8", "replace"))
                err = body.get("error", body)
                msg = err.get("message", "") if isinstance(err, dict) else str(err)
            except Exception:
                pass
            raise BackendError(f"Der Server unter {self.base_url} antwortet mit Fehler {e.code}"
                               + (f": {msg}" if msg else "."), status=e.code) from e
        except (urllib.error.URLError, OSError) as e:
            reason = getattr(e, "reason", e)
            raise BackendError(f"Server unter {self.base_url} nicht erreichbar ({reason}). "
                               "Läuft er, z. B. mit 'ollama serve'?") from e

    def models(self) -> List[str]:
        with self._request("/models") as r:
            try:
                body = json.loads(r.read().decode("utf-8"))
            except (ValueError, OSError) as e:
                raise BackendError(f"Der Server unter {self.base_url} liefert unter /models kein gültiges JSON.") from e
        data = body.get("data", []) if isinstance(body, dict) else []
        return [str(m.get("id", "")) for m in data if isinstance(m, dict)] if isinstance(data, list) else []

    def _first_model(self) -> str:
        names = [n for n in self.models() if n]
        if not names:
            raise BackendError(f"Der Server unter {self.base_url} bietet kein Modell an. Bitte --remote-model angeben.")
        return names[0]

    @staticmethod
    def _events(resp, cancel: threading.Event) -> Iterator[str]:
        data: List[str] = []
        for raw in resp:
            if cancel.is_set():
                return
            line = raw.decode("utf-8", "replace").rstrip("\r\n")
            if not line:
                if data:
                    yield "\n".join(data)
                    data = []
                continue
            if line.startswith(":"):
                continue
            if line.startswith("data:"):
                v = line[5:]
                data.append(v[1:] if v.startswith(" ") else v)
        if data:
            yield "\n".join(data)

    def _payload(self, params: GenParams) -> Dict:
        p = {"model": self.model, "stream": True, "stream_options": {"include_usage": True},
             "temperature": params.temperature, "top_p": params.top_p, "max_tokens": params.max_tokens}
        if params.stop:
            p["stop"] = list(params.stop)
        if params.seed is not None:
            p["seed"] = params.seed
        return p

    def _stream(self, path: str, payload: Dict, pick: Callable[[Dict], str]) -> Generation:
        try:
            resp = self._request(path, payload, stream=True)
        except BackendError as e:
            # Ältere OpenAI-kompatible Server kennen stream_options nicht: einmal ohne versuchen.
            if e.status in (400, 422) and "stream_options" in payload:
                payload = {k: v for k, v in payload.items() if k != "stream_options"}
                resp = self._request(path, payload, stream=True)
            else:
                raise

        def run(g: Generation) -> Iterator[str]:
            usage = None
            try:
                for ev in self._events(resp, g.cancel_event):
                    if ev.strip() == "[DONE]":
                        break
                    try:
                        obj = json.loads(ev)
                    except ValueError:
                        continue
                    if not isinstance(obj, dict):
                        continue
                    if obj.get("error"):
                        err = obj["error"]
                        raise BackendError(str(err.get("message", err)) if isinstance(err, dict) else str(err))
                    if isinstance(obj.get("usage"), dict):
                        usage = obj["usage"]
                    choices = obj.get("choices")
                    for ch in choices if isinstance(choices, list) else []:
                        if not isinstance(ch, dict):
                            continue
                        piece = pick(ch)
                        if not isinstance(piece, str):
                            piece = ""
                        if piece:
                            g.completion_tokens += 1
                            if g.first_token_at is None:
                                g.first_token_at = time.perf_counter()
                            yield piece
                        if ch.get("finish_reason"):
                            g.finish_reason = "length" if ch["finish_reason"] == "length" else "stop"
                if g.cancel_event.is_set():
                    g.finish_reason = "cancelled"
                if usage:
                    try:
                        g.prompt_tokens = int(usage.get("prompt_tokens") or 0)
                        g.completion_tokens = int(usage.get("completion_tokens") or g.completion_tokens)
                    except (TypeError, ValueError):
                        pass
            except (OSError, ValueError) as e:
                if not g.cancel_event.is_set():
                    raise BackendError(f"Verbindung zum Server unter {self.base_url} abgebrochen: {e}") from e
                g.finish_reason = "cancelled"
            finally:
                resp.close()

        # release schließt die Verbindung auch dann, wenn die Antwort nie gelesen wird.
        return Generation(run, release=resp.close, max_tokens=payload.get("max_tokens", 0))

    # -------------------------------------------------------------- Erzeugen
    def chat(self, messages: Sequence[Dict], params: Optional[GenParams] = None,
             timeout: Optional[float] = None) -> Generation:
        params = params or GenParams()
        payload = self._payload(params)
        payload["messages"] = normalize_messages(messages)
        return self._stream("/chat/completions", payload, _delta_content)

    def complete(self, prompt: str, params: Optional[GenParams] = None,
                 timeout: Optional[float] = None) -> Generation:
        params = params or GenParams()
        payload = self._payload(params)
        payload["prompt"] = unicodedata.normalize("NFC", prompt or "")
        return self._stream("/completions", payload, lambda ch: ch.get("text") or "")


def _delta_content(choice: Dict) -> str:
    """Text eines Streaming-Stücks der Chat-API (fehlertolerant gegenüber fremden Servern)."""
    delta = choice.get("delta")
    return (delta.get("content") or "") if isinstance(delta, dict) else ""


# ============================================================================ Terminal-Chat
HILFE = """Befehle:
  /neu             Gespräch von vorn beginnen
  /system <text>   Systemanweisung setzen (ohne Text: aktuelle anzeigen, /system - entfernt sie)
  /temp <x>        Temperatur setzen, z. B. /temp 0.3 (0 = immer das wahrscheinlichste Token)
  /hilfe           diese Hilfe
  /ende            beenden (auch Strg+D)
Endet eine Zeile mit \\, geht die Eingabe in der nächsten Zeile weiter.
Strg+C während einer Antwort bricht nur die Antwort ab."""


def _fmt(x: float, digits: int = 1) -> str:
    return f"{x:.{digits}f}".replace(".", ",")


class _Style:
    def __init__(self, stream):
        on = hasattr(stream, "isatty") and stream.isatty() and not os.environ.get("NO_COLOR")
        self.kern = "\033[1;33m" if on else ""
        self.dim = "\033[2m" if on else ""
        self.err = "\033[31m" if on else ""
        self.reset = "\033[0m" if on else ""


def stream_answer(backend, messages: List[Dict], params: GenParams, out=None) -> Tuple[str, Optional[Generation]]:
    """Gibt eine Antwort Stück für Stück aus. Strg+C bricht nur diese Antwort ab."""
    out = out or sys.stdout
    parts: List[str] = []
    gen = backend.chat(messages, params)
    try:
        for piece in gen:
            parts.append(piece)
            out.write(piece)
            out.flush()
    except KeyboardInterrupt:
        gen.cancel()
        gen.close()
        out.write(" [abgebrochen]")
    finally:
        gen.close()
    out.write("\n")
    out.flush()
    return "".join(parts), gen


def _stats_line(gen: Generation) -> str:
    s = f"{gen.completion_tokens} Token, {_fmt(gen.tokens_per_second)} Token/s, {_fmt(gen.seconds)} s"
    if gen.trimmed_messages:
        s += f", {gen.trimmed_messages} ältere Nachricht(en) ausgelassen"
    if gen.truncated:
        s += ", Eingabe gekürzt"
    if gen.finish_reason == "length":
        s += ", Längengrenze erreicht"
    elif gen.finish_reason == "repetition":
        s += ", wegen Wiederholung beendet"
    return s


def _read_input(prompt: str) -> str:
    lines = []
    while True:
        line = input(prompt if not lines else "  … ")
        if line.endswith("\\"):
            lines.append(line[:-1])
            continue
        lines.append(line)
        return "\n".join(lines)


def run_repl(backend, system: Optional[str] = DEFAULT_SYSTEM, params: Optional[GenParams] = None,
             show_stats: bool = True) -> int:
    """Interaktiver Chat im Terminal. Gibt den Exit-Code zurück."""
    params = replace(params) if params else GenParams()
    st = _Style(sys.stdout)
    try:
        import readline  # noqa: F401  (Zeilen bearbeiten und Verlauf, falls vorhanden)
    except ImportError:
        pass
    history: List[Dict[str, str]] = []
    where = "Modellordner" if getattr(backend, "kind", "") == "local" else "Modell"  # Ordnername, nicht der Name
    print(f"Aqua 2.0 im Terminal ({where}: {backend.name}). /hilfe zeigt die Befehle, /ende beendet.")
    while True:
        try:
            text = _read_input("Du › ")
        except EOFError:
            print()
            return 0
        except KeyboardInterrupt:
            print("\nZum Beenden /ende eingeben oder Strg+D drücken.")
            continue
        text = text.strip()
        if not text:
            continue
        if text.startswith("/"):
            cmd, _, arg = text.partition(" ")
            cmd, arg = cmd.lower(), arg.strip()
            if cmd in ("/ende", "/exit", "/quit", "/q"):
                return 0
            if cmd in ("/hilfe", "/help", "/?"):
                print(HILFE)
            elif cmd in ("/neu", "/reset"):
                history.clear()
                print("Neues Gespräch. Der bisherige Verlauf ist vergessen.")
            elif cmd == "/system":
                if not arg:
                    print("Systemanweisung: " + (system or "(keine)"))
                elif arg == "-":
                    system = None
                    print("Systemanweisung entfernt.")
                else:
                    system = arg
                    print("Systemanweisung gesetzt.")
            elif cmd == "/temp":
                try:
                    t = float(arg.replace(",", "."))
                    if not 0 <= t <= 2:
                        raise ValueError
                except ValueError:
                    print("Bitte eine Zahl zwischen 0 und 2 angeben, z. B. /temp 0.7")
                    continue
                params.temperature = t
                print(f"Temperatur ist jetzt {_fmt(t, 2)}.")
            else:
                print(f"Unbekannter Befehl {cmd}. /hilfe zeigt alle Befehle.")
            continue
        history.append({"role": "user", "content": text})
        sys.stdout.write(f"{st.kern}Aqua 2.0 ›{st.reset} ")
        sys.stdout.flush()
        try:
            answer, gen = stream_answer(backend, with_system(history, system), params)
        except BackendError as e:
            history.pop()
            print(f"{st.err}Fehler: {e}{st.reset}")
            continue
        if answer:
            history.append({"role": "assistant", "content": answer})
        else:
            history.pop()
        if show_stats and gen is not None:
            print(f"{st.dim}  {_stats_line(gen)}{st.reset}")


def one_shot(backend, prompt: str, system: Optional[str] = DEFAULT_SYSTEM, params: Optional[GenParams] = None,
             show_stats: bool = False) -> int:
    """Beantwortet eine einzelne Frage und gibt den Exit-Code zurück."""
    params = params or GenParams()
    try:
        _, gen = stream_answer(backend, with_system([{"role": "user", "content": prompt}], system), params)
    except BackendError as e:
        print(f"Fehler: {e}", file=sys.stderr)
        return 1
    if show_stats and gen is not None:
        print(_stats_line(gen), file=sys.stderr)
    return 0
