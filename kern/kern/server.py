"""Aqua 2.0 als lokaler Web-Server (nur Standardbibliothek, Paket ``kern``).

Endpunkte
---------
``GET  /``                     Chat-Oberfläche (``kern/web/index.html``, komplett offline)
``GET  /health``               Zustand, Modellname, Kontextlänge, Standard-Systemanweisung
``GET  /v1/models``            Modellliste im OpenAI-Format
``POST /v1/chat/completions``  OpenAI-kompatibel: ``messages``, ``temperature``, ``top_p``, ``max_tokens``,
                               ``stream``, ``stop``, ``seed`` (dazu ``top_k``, ``min_p``, ``repetition_penalty``,
                               ``loop_guard``)
``POST /v1/completions``       roher Text ohne Chat-Vorlage (``prompt`` statt ``messages``)

Mit ``stream=true`` kommt ``text/event-stream`` mit ``data: {...}``-Stücken und am Ende ``data: [DONE]``.
Trennt der Client die Verbindung (Stopp-Knopf, Tab geschlossen), wird die Erzeugung sofort beendet.
Bricht der Schleifenschutz eine Antwort ab, steht in ``choices`` der übliche Wert ``stop`` (für
OpenAI-Clients) und in ``kern.finish_reason`` der genaue Grund ``repetition``.

Sicherheit: bindet standardmäßig an 127.0.0.1, erlaubt CORS nur für localhost-Seiten, prüft bei
Bindung an localhost den Host-Header (Schutz vor DNS-Rebinding) und liefert die Oberfläche mit einer
strengen Content-Security-Policy aus (Skripte nur per Hash, Verbindungen nur zum eigenen Server).
"""
from __future__ import annotations

import base64
import hashlib
import ipaddress
import json
import os
import re
import select
import socket
import sys
import threading
import time
import uuid
import webbrowser
from dataclasses import replace
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Dict, List, Optional, Tuple
from urllib.parse import urlsplit

from .chat import DEFAULT_SYSTEM, BackendBusy, BackendError, GenParams, _is_loopback, normalize_messages, with_system

WEB_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "web")
MAX_BODY = 8 * 1024 * 1024


class RequestError(Exception):
    def __init__(self, status: int, message: str, kind: str = "invalid_request_error"):
        super().__init__(message)
        self.status, self.message, self.kind = status, message, kind


# ============================================================================ Anfrage prüfen
def _num(body: Dict, key: str, default, lo, hi, cast=float):
    v = body.get(key, None)
    if v is None:
        return default
    if isinstance(v, bool) or not isinstance(v, (int, float)):
        raise RequestError(400, f"'{key}' muss eine Zahl sein.")
    v = cast(v)
    if not lo <= v <= hi:
        raise RequestError(400, f"'{key}' muss zwischen {lo} und {hi} liegen.")
    return v


def parse_params(body: Dict, default_max_tokens: int = 1024, defaults: Optional[GenParams] = None) -> GenParams:
    """Liest die Erzeugungs-Parameter einer OpenAI-Anfrage und prüft die Wertebereiche.

    Fehlende Werte kommen aus ``defaults`` (z. B. ``--temperature`` von ``python -m kern serve``)."""
    d = defaults or GenParams(max_tokens=default_max_tokens)
    max_tokens = body.get("max_tokens")
    if max_tokens is None:
        max_tokens = body.get("max_completion_tokens")
    stop = body.get("stop")
    if stop is None:
        stop = []
    elif isinstance(stop, str):
        stop = [stop]
    elif not (isinstance(stop, list) and all(isinstance(s, str) for s in stop)):
        raise RequestError(400, "'stop' muss ein Text oder eine Liste von Texten sein.")
    if len(stop) > 8 or any(len(s) > 200 for s in stop):
        raise RequestError(400, "Höchstens 8 Stopp-Texte mit je höchstens 200 Zeichen.")
    if body.get("n") not in (None, 1):
        raise RequestError(400, "Nur n=1 wird unterstützt.")
    seed = body.get("seed")
    if seed is not None and (isinstance(seed, bool) or not isinstance(seed, int)):
        raise RequestError(400, "'seed' muss eine ganze Zahl sein.")
    if seed is None:
        seed = d.seed
    loop_guard = body.get("loop_guard")
    if loop_guard is None:
        loop_guard = d.loop_guard
    elif not isinstance(loop_guard, bool):
        raise RequestError(400, "'loop_guard' muss true oder false sein.")
    return GenParams(
        temperature=_num(body, "temperature", d.temperature, 0.0, 2.0),
        top_p=_num(body, "top_p", d.top_p, 0.0, 1.0) or 1.0,
        top_k=_num(body, "top_k", d.top_k, 0, 100000, int),
        min_p=_num(body, "min_p", d.min_p, 0.0, 1.0),
        repetition_penalty=_num(body, "repetition_penalty", d.repetition_penalty, 0.5, 2.0),
        max_tokens=_num({"max_tokens": max_tokens}, "max_tokens", d.max_tokens, 1, 1_000_000, int),
        stop=[s for s in stop if s],
        seed=seed,
        loop_guard=loop_guard,
    )


# ============================================================================ Server
class KernHTTPServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True

    def __init__(self, addr, backend, system_prompt: Optional[str] = DEFAULT_SYSTEM, quiet: bool = False,
                 default_max_tokens: int = 1024, defaults: Optional[GenParams] = None):
        host = addr[0]
        if ":" in host:
            self.address_family = socket.AF_INET6
        super().__init__(addr, KernHandler)
        self.backend = backend
        self.system_prompt = system_prompt or ""
        self.quiet = quiet
        self.defaults = replace(defaults) if defaults else GenParams(max_tokens=default_max_tokens)
        self.default_max_tokens = self.defaults.max_tokens
        self.loopback_only = _is_loopback(host)
        # Eigene Namen dieses Rechners: bei Bindung ans Netzwerk als Host-Header erlaubt (siehe host_allowed).
        names = {"localhost"}
        for fn in (socket.gethostname, socket.getfqdn):
            try:
                n = (fn() or "").strip().lower().rstrip(".")
            except OSError:
                n = ""
            if n:
                names.add(n)
        self.own_names = names
        self.last_finish: Optional[Dict] = None  # Angaben zur zuletzt beendeten Antwort (Protokoll, Tests)
        self.started_at = int(time.time())

    @property
    def url(self) -> str:
        host, port = self.server_address[:2]
        if host == "0.0.0.0":
            host = "127.0.0.1"
        elif host == "::":
            host = "::1"
        if ":" in host:
            host = f"[{host}]"
        return f"http://{host}:{port}"


# Namen, die sich ein Angreifer nicht im öffentlichen DNS registrieren kann (nur lokal auflösbar).
_LOCAL_SUFFIXES = (".local", ".lan", ".internal", ".home.arpa", ".localdomain", ".localhost")


def host_allowed(host_header: str, loopback_only: bool, own_names=()) -> bool:
    """Prüft den Host-Header gegen DNS-Rebinding.

    Bei Bindung an localhost sind nur localhost-Namen erlaubt. Bei Bindung ans Netzwerk zusätzlich
    IP-Adressen, die eigenen Rechnernamen und nur lokal auflösbare Namen (z. B. ``rechner.local``).
    Ein fremder DNS-Name (``boese.example``), den ein Angreifer auf diesen Rechner umbiegt, wird
    abgewiesen."""
    if not host_header:  # sehr alte Clients ohne Host-Header
        return True
    try:
        name = (urlsplit("//" + host_header).hostname or "").rstrip(".")
    except ValueError:
        return False
    if not name:
        return False
    if _is_loopback(name):
        return True
    if loopback_only:
        return False
    try:
        ipaddress.ip_address(name)
        return True
    except ValueError:
        pass
    name = name.lower()
    return name in {n.lower() for n in own_names} or name.endswith(_LOCAL_SUFFIXES)


def _origin_allowed(origin: str, host_header: str) -> bool:
    """CORS nur für Seiten auf localhost (beliebiger Port) oder für die eigene Adresse."""
    try:
        o = urlsplit(origin)
    except ValueError:
        return False
    if o.scheme not in ("http", "https") or not o.hostname:
        return False
    if _is_loopback(o.hostname):
        return True
    return bool(host_header) and o.netloc.lower() == host_header.lower()


def _csp_for(html: str) -> str:
    hashes = []
    for m in re.finditer(r"<script(?![^>]*\bsrc=)[^>]*>(.*?)</script>", html, re.S | re.I):
        digest = base64.b64encode(hashlib.sha256(m.group(1).encode("utf-8")).digest()).decode()
        hashes.append(f"'sha256-{digest}'")
    return ("default-src 'none'; script-src " + (" ".join(hashes) or "'none'") +
            "; style-src 'unsafe-inline'; font-src data:; img-src data:; connect-src 'self'; "
            "base-uri 'none'; form-action 'none'; frame-ancestors 'none'")


# Steuerzeichen im Protokoll sichtbar machen (sonst könnte eine Anfrage Terminal-Escape-Folgen einschleusen).
_CONTROL = str.maketrans({c: f"\\x{c:02x}" for c in list(range(0x20)) + list(range(0x7f, 0xa0))})


class KernHandler(BaseHTTPRequestHandler):
    server_version = "Aqua/2.0"
    sys_version = ""
    protocol_version = "HTTP/1.0"
    # Sekunden ohne Fortschritt beim Lesen der Anfrage oder beim Schreiben (Client liest nicht mehr):
    # danach wird die Verbindung getrennt und das Modell freigegeben.
    timeout = 120
    server: KernHTTPServer

    # -------------------------------------------------------------- Hilfen
    def log_message(self, fmt, *args):
        if not self.server.quiet:
            msg = (fmt % args).translate(_CONTROL)
            sys.stderr.write(f"[{time.strftime('%H:%M:%S')}] {self.address_string()} {msg}\n")

    def _note(self, text: str) -> None:
        if not self.server.quiet:
            sys.stderr.write(f"[{time.strftime('%H:%M:%S')}] {text.translate(_CONTROL)}\n")

    def _cors(self) -> None:
        origin = self.headers.get("Origin")
        if origin and _origin_allowed(origin, self.headers.get("Host", "")):
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
            self.send_header("Access-Control-Max-Age", "600")

    def _send(self, status: int, body: bytes, ctype: str, extra: Optional[Dict[str, str]] = None) -> None:
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self._cors()
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def _json(self, status: int, obj) -> None:
        self._send(status, json.dumps(obj, ensure_ascii=False).encode("utf-8"), "application/json; charset=utf-8")

    def _error(self, status: int, message: str, kind: str = "invalid_request_error") -> None:
        self._json(status, {"error": {"message": message, "type": kind, "code": status}})

    def _host_ok(self) -> bool:
        """Host-Header prüfen (Schutz vor DNS-Rebinding), siehe ``host_allowed``."""
        return host_allowed(self.headers.get("Host", ""), self.server.loopback_only, self.server.own_names)

    def _guard(self) -> bool:
        if not self._host_ok():
            self._error(403, "Unbekannter Host. Bitte Aqua 2.0 über http://127.0.0.1, http://localhost oder die "
                        "IP-Adresse dieses Rechners öffnen.", "forbidden")
            return False
        return True

    # -------------------------------------------------------------- GET
    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        if not self._guard():
            return
        path = urlsplit(self.path).path
        if path in ("/", "/index.html"):
            self._index()
        elif path == "/health":
            b = self.server.backend
            info = dict(b.info())
            info.update(status="ok", busy=bool(getattr(b, "busy", False)),
                        system_prompt=self.server.system_prompt,
                        default_max_tokens=self.server.default_max_tokens)
            self._json(200, info)
        elif path in ("/v1/models", "/models"):
            b = self.server.backend
            self._json(200, {"object": "list", "data": [
                {"id": b.name, "object": "model", "created": self.server.started_at, "owned_by": "aqua-2.0",
                 "max_seq_len": getattr(b, "max_seq_len", None)}]})
        elif path == "/favicon.ico":
            self._send(204, b"", "image/x-icon")
        else:
            self._error(404, f"Nicht gefunden: {path}", "not_found")

    def _index(self) -> None:
        try:
            with open(os.path.join(WEB_DIR, "index.html"), encoding="utf-8") as f:
                html = f.read()
        except OSError:
            self._error(500, "Die Oberfläche (kern/web/index.html) fehlt.", "server_error")
            return
        self._send(200, html.encode("utf-8"), "text/html; charset=utf-8",
                   {"Content-Security-Policy": _csp_for(html), "X-Frame-Options": "DENY"})

    # -------------------------------------------------------------- OPTIONS / POST
    def do_OPTIONS(self):
        if not self._guard():
            return
        self.send_response(204)
        self.send_header("Content-Length", "0")
        self._cors()
        self.end_headers()

    def _read_json(self) -> Dict:
        if self.headers.get("Transfer-Encoding", "").lower() == "chunked":
            raise RequestError(411, "Bitte mit Content-Length senden (chunked wird nicht unterstützt).")
        try:
            n = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            raise RequestError(400, "Ungültige Content-Length.")
        if n <= 0:
            raise RequestError(400, "Leere Anfrage: JSON-Inhalt fehlt.")
        if n > MAX_BODY:
            raise RequestError(413, f"Anfrage zu groß (höchstens {MAX_BODY // (1024 * 1024)} MB).")
        raw = self.rfile.read(n)
        try:
            body = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, ValueError):
            raise RequestError(400, "Ungültiges JSON.")
        if not isinstance(body, dict):
            raise RequestError(400, "Die Anfrage muss ein JSON-Objekt sein.")
        return body

    def do_POST(self):
        if not self._guard():
            return
        origin = self.headers.get("Origin")
        if origin and not _origin_allowed(origin, self.headers.get("Host", "")):
            self._error(403, "Anfragen von fremden Webseiten sind nicht erlaubt.", "forbidden")
            return
        path = urlsplit(self.path).path
        raw = path in ("/v1/completions", "/completions")  # roher Text ohne Chat-Vorlage
        if not raw and path not in ("/v1/chat/completions", "/chat/completions"):
            self._error(404, f"Nicht gefunden: {path}", "not_found")
            return
        try:
            body = self._read_json()
            params = parse_params(body, defaults=self.server.defaults)
            stream = bool(body.get("stream", False))
            opts = body.get("stream_options") or {}
            include_usage = bool(opts.get("include_usage", False)) if isinstance(opts, dict) else False
            if raw:
                prompt = body.get("prompt", "")
                if isinstance(prompt, list) and len(prompt) == 1:
                    prompt = prompt[0]
                if not isinstance(prompt, str):
                    raise RequestError(400, "'prompt' muss ein Text sein.")
            else:
                try:
                    messages = with_system(normalize_messages(body.get("messages")), self.server.system_prompt)
                except ValueError as e:
                    raise RequestError(400, str(e))
            try:
                gen = (self.server.backend.complete(prompt, params) if raw
                       else self.server.backend.chat(messages, params))
            except BackendBusy as e:
                raise RequestError(503, str(e), "server_busy")
            except ValueError as e:
                raise RequestError(400, str(e))
            except BackendError as e:
                raise RequestError(502, str(e), "backend_error")
            except Exception as e:  # unerwarteter Fehler: verständlich melden statt die Verbindung abzubrechen
                self._note(f"Interner Fehler beim Start der Antwort: {type(e).__name__}: {e}")
                raise RequestError(500, _internal_message(e), "server_error")
        except RequestError as e:
            self._error(e.status, e.message, e.kind)
            return
        with gen:
            done = threading.Event()
            watcher = threading.Thread(target=_watch_disconnect, args=(self.connection, gen, done), daemon=True)
            watcher.start()
            try:
                if stream:
                    self._stream(gen, include_usage, raw)
                else:
                    self._complete(gen, raw)
            finally:
                done.set()
        self.server.last_finish = {"finish_reason": gen.finish_reason, **gen.usage(), **gen.stats()}
        if gen.finish_reason == "cancelled":
            self._note(f"Antwort abgebrochen (Verbindung getrennt) nach {gen.completion_tokens} Token.")

    # -------------------------------------------------------------- Antworten
    def _base(self, obj: str, cid: str, created: int) -> Dict:
        return {"id": cid, "object": obj, "created": created, "model": self.server.backend.name}

    def _complete(self, gen, raw: bool = False) -> None:
        cid, created = ("cmpl-" if raw else "chatcmpl-") + uuid.uuid4().hex[:24], int(time.time())
        try:
            text = "".join(gen)
        except BackendError as e:
            self._error(502, str(e), "backend_error")
            return
        except Exception as e:  # z. B. ein Fehler im Modell: als JSON melden, Server läuft weiter
            self._note(f"Interner Fehler beim Erzeugen: {type(e).__name__}: {e}")
            self._error(500, _internal_message(e), "server_error")
            return
        if gen.cancelled:
            return  # Client ist weg
        out = self._base("text_completion" if raw else "chat.completion", cid, created)
        choice = {"index": 0, "text": text} if raw else {"index": 0, "message": {"role": "assistant", "content": text}}
        choice["finish_reason"] = _openai_finish(gen.finish_reason)
        out.update(choices=[choice], usage=gen.usage(), kern=gen.stats())
        try:
            self._json(200, out)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def _stream(self, gen, include_usage: bool, raw: bool = False) -> None:
        cid, created = ("cmpl-" if raw else "chatcmpl-") + uuid.uuid4().hex[:24], int(time.time())
        kind = "text_completion" if raw else "chat.completion.chunk"

        def chunk(delta: Dict, finish=None) -> Dict:
            c = self._base(kind, cid, created)
            if raw:
                c["choices"] = [{"index": 0, "text": delta.get("content", ""), "finish_reason": finish}]
            else:
                c["choices"] = [{"index": 0, "delta": delta, "finish_reason": finish}]
            return c

        def send(obj) -> None:
            data = obj if isinstance(obj, str) else json.dumps(obj, ensure_ascii=False)
            self.wfile.write(f"data: {data}\n\n".encode("utf-8"))
            self.wfile.flush()

        try:
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Accel-Buffering", "no")
            self.send_header("X-Content-Type-Options", "nosniff")
            self._cors()
            self.end_headers()
            if not raw:
                send(chunk({"role": "assistant", "content": ""}))
            try:
                for piece in gen:
                    send(chunk({"content": piece}))
            except BackendError as e:
                send({"error": {"message": str(e), "type": "backend_error"}})
                send("[DONE]")
                return
            except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, socket.timeout):
                raise
            except Exception as e:  # Fehler mitten im Strom: als Fehler-Ereignis melden
                self._note(f"Interner Fehler beim Erzeugen: {type(e).__name__}: {e}")
                send({"error": {"message": _internal_message(e), "type": "server_error"}})
                send("[DONE]")
                return
            if gen.cancelled:
                return
            send(chunk({}, _openai_finish(gen.finish_reason)))
            if include_usage:
                u = self._base(kind, cid, created)
                u.update(choices=[], usage=gen.usage(), kern=gen.stats())
                send(u)
            send("[DONE]")
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, socket.timeout):
            gen.cancel()


def _openai_finish(reason: Optional[str]) -> Optional[str]:
    """``finish_reason`` für OpenAI-Clients: ein Abbruch durch den Schleifenschutz zählt als ``stop``."""
    return "stop" if reason == "repetition" else reason


def _internal_message(e: BaseException) -> str:
    return f"Interner Fehler beim Erzeugen der Antwort ({type(e).__name__}: {e})."


def _watch_disconnect(conn: socket.socket, gen, done: threading.Event) -> None:
    """Merkt, wenn der Client die Verbindung schließt, und bricht dann die Erzeugung ab."""
    while not done.wait(0.15):
        try:
            readable, _, _ = select.select([conn], [], [], 0)
            if readable:
                # Bei HTTP/1.0 wird nach der Antwort nichts mehr gelesen: weitere Bytes (z. B. ein
                # überzähliges CRLF) verwerfen, sonst würde das Schließen der Verbindung nie bemerkt.
                if not conn.recv(4096):
                    gen.cancel()
                    return
        except socket.timeout:
            continue
        except (OSError, ValueError):
            gen.cancel()
            return


# ============================================================================ Start
def make_server(backend, host: str = "127.0.0.1", port: int = 8000, system_prompt: Optional[str] = DEFAULT_SYSTEM,
                quiet: bool = False, default_max_tokens: int = 1024,
                defaults: Optional[GenParams] = None) -> KernHTTPServer:
    """Erzeugt den Server (noch nicht gestartet). ``port=0`` wählt einen freien Port.

    ``defaults`` gilt für Anfragen, die Temperatur, Top-p usw. nicht selbst angeben."""
    return KernHTTPServer((host, port), backend, system_prompt=system_prompt, quiet=quiet,
                          default_max_tokens=default_max_tokens, defaults=defaults)


def serve(backend, host: str = "127.0.0.1", port: int = 8000, system_prompt: Optional[str] = DEFAULT_SYSTEM,
          open_browser: bool = False, quiet: bool = False, default_max_tokens: int = 1024,
          defaults: Optional[GenParams] = None) -> int:
    """Startet den Server und läuft bis Strg+C."""
    try:
        srv = make_server(backend, host, port, system_prompt, quiet, default_max_tokens, defaults)
    except OSError as e:
        print(f"Server konnte nicht starten ({host}:{port}): {e.strerror or e}. "
              "Ist der Port schon belegt? Anderen Port mit --port wählen.", file=sys.stderr)
        return 1
    print(f"Aqua 2.0 läuft unter {srv.url}  (Modell {backend.name}, Strg+C beendet)", flush=True)
    print(f"OpenAI-kompatible API: {srv.url}/v1", flush=True)
    if not srv.loopback_only:
        print("Achtung: Der Server ist im Netzwerk erreichbar und hat keine Anmeldung.", file=sys.stderr)
    if open_browser:
        threading.Timer(0.4, lambda: webbrowser.open(srv.url)).start()
    try:
        srv.serve_forever(poll_interval=0.25)
    except KeyboardInterrupt:
        print("\nAqua 2.0 wird beendet.", flush=True)
    finally:
        srv.server_close()
    return 0
