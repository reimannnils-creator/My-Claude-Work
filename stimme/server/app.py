"""FastAPI-Server: OpenAI-kompatible HTTP-API, WebSocket-Streaming und Web-Oberfläche.

Der Server startet ohne trainierte Gewichte (Fehlerzustand 503 mit Hinweis bzw. ``--demo``).
Engines werden injiziert oder lazy über :class:`stimme.server.engines.EngineManager` geladen.
"""
from __future__ import annotations

import asyncio
import hmac
import json
import logging
import os
import secrets
import time
from contextlib import asynccontextmanager
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, AsyncIterator

import numpy as np
from fastapi import Depends, FastAPI, Request, WebSocket
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse, PlainTextResponse, Response, StreamingResponse
from starlette.background import BackgroundTask
from starlette.concurrency import run_in_threadpool
from starlette.datastructures import UploadFile
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.middleware.cors import CORSMiddleware
from starlette.staticfiles import StaticFiles

from stimme import __version__
from stimme.server import audio_codec as codec
from stimme.server.engines import DEFAULT_VOICE, VOICES, EngineManager, EngineUnavailable, ServerBusy, voice_kind

log = logging.getLogger("stimme.server")

STATIC_DIR = Path(__file__).resolve().parent / "static"
SPEED_RANGE = (0.5, 2.0)
PITCH_RANGE = (-12.0, 12.0)
STT_SR = 16000
WS_SUBPROTOCOL = "stimme.v1"
TRANSCRIPTION_FORMATS = ("json", "text", "verbose_json")
JSON_BODY_LIMIT = 64 * 1024
UI_CSP = (
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; "
    "connect-src 'self' ws: wss:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; "
    "frame-ancestors 'none'; form-action 'self'"
)


# --------------------------------------------------------------------------- Konfiguration

def _env_bool(name: str) -> bool:
    return os.environ.get(name, "").strip().lower() in ("1", "true", "yes", "ja", "on")


def _env_num(name: str, default: float) -> float:
    try:
        return float(os.environ.get(name, "") or default)
    except ValueError:
        log.warning("%s ist keine Zahl und wird ignoriert.", name)
        return default


@dataclass
class ServerConfig:
    api_key: str = ""
    cors_origins: list[str] = field(default_factory=list)
    demo: bool = False
    preload: bool = False
    max_chars: int = 5000
    max_upload_bytes: int = 50 * 1024 * 1024
    max_audio_seconds: float = 600.0
    max_stream_seconds: float = 1800.0
    max_pending: int = 16

    @classmethod
    def from_env(cls) -> "ServerConfig":
        origins = [o.strip() for o in os.environ.get("STIMME_CORS_ORIGINS", "").split(",") if o.strip()]
        return cls(
            api_key=os.environ.get("STIMME_API_KEY", "").strip(),
            cors_origins=origins,
            demo=_env_bool("STIMME_DEMO"),
            max_upload_bytes=int(_env_num("STIMME_MAX_UPLOAD_MB", 50) * 1024 * 1024),
            max_audio_seconds=_env_num("STIMME_MAX_AUDIO_SECONDS", 600.0),
            max_stream_seconds=_env_num("STIMME_MAX_STREAM_SECONDS", 1800.0),
            max_pending=int(_env_num("STIMME_MAX_PENDING", 16)),
        )


# --------------------------------------------------------------------------- Fehlerobjekte

class APIError(Exception):
    """Wird als OpenAI-artiges ``{"error": {...}}`` mit deutscher Meldung ausgegeben."""

    def __init__(self, status: int, message: str, *, type: str = "invalid_request_error", code: str | None = None,
                 param: str | None = None, hint: str | None = None, headers: dict[str, str] | None = None):
        super().__init__(message)
        self.status, self.message, self.type, self.code = status, message, type, code
        self.param, self.hint, self.headers = param, hint, headers or {}


class BodyTooLarge(APIError):
    def __init__(self, limit: int):
        super().__init__(413, f"Die Anfrage ist zu groß (erlaubt: {_fmt_bytes(limit)}).", code="request_too_large")


def _fmt_bytes(n: int) -> str:
    return f"{n / 1024 / 1024:.0f} MB" if n >= 1024 * 1024 else f"{n / 1024:.0f} KB"


def _de(x: float) -> str:
    return f"{x:g}".replace(".", ",")


def error_response(err: APIError) -> JSONResponse:
    body: dict[str, Any] = {"message": err.message, "type": err.type, "param": err.param, "code": err.code}
    if err.hint:
        body["hint"] = err.hint
    return JSONResponse({"error": body}, status_code=err.status, headers=err.headers)


_STATUS_TYPES = {400: "invalid_request_error", 401: "authentication_error", 403: "permission_error",
                 404: "not_found_error", 405: "invalid_request_error", 413: "invalid_request_error",
                 415: "invalid_request_error", 429: "rate_limit_error"}
_STATUS_TEXT = {404: "Nicht gefunden.", 405: "Diese Methode ist für den Pfad nicht erlaubt.",
                400: "Ungültige Anfrage.", 401: "Nicht autorisiert.", 403: "Zugriff verweigert."}


# --------------------------------------------------------------------------- Middleware (reines ASGI)

class StimmeMiddleware:
    """Request-Logging, Request-ID, Sicherheits-Header, Body-Limits, keine Stacktraces nach außen."""

    def __init__(self, app: Any, cfg: ServerConfig):
        self.app, self.cfg = app, cfg

    def _limit(self, scope: dict) -> int | None:
        if scope["method"] not in ("POST", "PUT", "PATCH"):
            return None
        if scope["path"] == "/v1/audio/transcriptions":
            return self.cfg.max_upload_bytes + 1024 * 1024
        return JSON_BODY_LIMIT

    async def __call__(self, scope: dict, receive: Any, send: Any) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        rid = secrets.token_hex(4)
        t0 = time.perf_counter()
        method, path = scope["method"], scope["path"]
        info = {"status": 0, "bytes": 0, "started": False}
        limit = self._limit(scope)
        received = 0

        async def limited_receive() -> dict:
            nonlocal received
            msg = await receive()
            if limit is not None and msg["type"] == "http.request":
                received += len(msg.get("body", b""))
                if received > limit:
                    raise BodyTooLarge(limit)
            return msg

        async def wrapped_send(message: dict) -> None:
            if message["type"] == "http.response.start":
                info["status"], info["started"] = message["status"], True
                headers = list(message.get("headers", []))
                headers += [(b"x-request-id", rid.encode()), (b"x-content-type-options", b"nosniff"),
                            (b"referrer-policy", b"no-referrer"), (b"x-frame-options", b"DENY"),
                            (b"permissions-policy", b"microphone=(self), camera=(), geolocation=()")]
                message = {**message, "headers": headers}
            elif message["type"] == "http.response.body":
                info["bytes"] += len(message.get("body", b""))
            await send(message)

        declared = dict(scope["headers"]).get(b"content-length")
        try:
            if limit is not None and declared and declared.isdigit() and int(declared) > limit:
                raise BodyTooLarge(limit)
            await self.app(scope, limited_receive, wrapped_send)
        except APIError as err:  # z. B. BodyTooLarge vor/ohne Routing
            if not info["started"]:
                await error_response(err)(scope, receive, wrapped_send)
        except Exception:
            log.exception("Unbehandelter Fehler bei %s %s [%s]", method, path, rid)
            if not info["started"]:
                err = APIError(500, "Interner Serverfehler. Details stehen im Server-Log.", type="server_error", code="internal_error")
                await error_response(err)(scope, receive, wrapped_send)
            else:
                raise
        finally:
            log.info("%s %s -> %s (%.2f s, %s) [%s]", method, path, info["status"] or "-",
                     time.perf_counter() - t0, _fmt_bytes(info["bytes"]) if info["bytes"] >= 1024 else f"{info['bytes']} B", rid)


# --------------------------------------------------------------------------- Hilfsfunktionen

def _cfg(request: Request | WebSocket) -> ServerConfig:
    return request.app.state.cfg


def _manager(request: Request | WebSocket) -> EngineManager:
    return request.app.state.engines


def _extract_token(headers: Any, subprotocols: list[str] | None = None) -> str | None:
    auth = headers.get("authorization", "")
    if auth[:7].lower() == "bearer ":
        return auth[7:].strip()
    for sp in subprotocols or []:
        if sp.startswith("bearer."):
            return sp[len("bearer."):]
    return None


def _token_ok(cfg: ServerConfig, token: str | None) -> bool:
    return not cfg.api_key or (token is not None and hmac.compare_digest(token.encode(), cfg.api_key.encode()))


async def require_auth(request: Request) -> None:
    cfg = _cfg(request)
    if cfg.api_key and not _token_ok(cfg, _extract_token(request.headers)):
        raise APIError(401, "Ungültiger oder fehlender API-Schlüssel. Erwartet wird der Header „Authorization: Bearer <Schlüssel>“.",
                       type="authentication_error", code="invalid_api_key", headers={"WWW-Authenticate": "Bearer"})


async def load_engine(request: Request | WebSocket, kind: str) -> Any:
    manager = _manager(request)
    try:
        if manager.is_loaded(kind):
            return manager.get(kind)
        return await run_in_threadpool(manager.get, kind)
    except EngineUnavailable as exc:
        raise APIError(503, exc.message, type="service_unavailable", code=f"{kind}_{exc.state}", hint=exc.hint or None,
                       headers={"Retry-After": "30"} if exc.state == "error" else {}) from exc


def _busy_error() -> APIError:
    return APIError(429, "Der Server ist gerade ausgelastet. Bitte in ein paar Sekunden erneut versuchen.",
                    type="rate_limit_error", code="server_busy", headers={"Retry-After": "3"})


async def read_json_body(request: Request) -> dict:
    raw = await request.body()
    if not raw.strip():
        raise APIError(400, 'Die Anfrage ist leer. Erwartet wird ein JSON-Objekt, z. B. {"input": "Hallo Welt"}.', code="empty_body")
    try:
        data = json.loads(raw)
    except (ValueError, UnicodeDecodeError) as exc:
        raise APIError(400, "Die Anfrage enthält kein gültiges JSON.", code="invalid_json") from exc
    if not isinstance(data, dict):
        raise APIError(400, "Die Anfrage muss ein JSON-Objekt sein.", code="invalid_json")
    return data


@dataclass
class SpeechParams:
    text: str
    voice: str
    fmt: str
    speed: float
    pitch: float
    sample_rate: int | None


def _number(data: dict, key: str, default: float, lo: float, hi: float) -> float:
    v = data.get(key, default)
    if v is None:
        return default
    if isinstance(v, bool) or not isinstance(v, (int, float)) or not np.isfinite(v) or not lo <= v <= hi:
        raise APIError(400, f"Der Wert „{key}“ muss eine Zahl zwischen {_de(lo)} und {_de(hi)} sein.", param=key, code="invalid_value")
    return float(v)


def parse_speech(data: dict, cfg: ServerConfig, *, stream: bool = False) -> SpeechParams:
    text = data.get("input")
    if not isinstance(text, str) or not text.strip():
        raise APIError(400, "Das Feld „input“ fehlt oder ist leer. Bitte den zu sprechenden Text angeben.", param="input", code="missing_input")
    if len(text) > cfg.max_chars:
        raise APIError(400, f"Der Text ist zu lang ({len(text)} Zeichen). Erlaubt sind höchstens {cfg.max_chars} Zeichen.", param="input", code="input_too_long")
    fmt = data.get("response_format", "pcm" if stream else "wav")
    if stream:
        fmt = "pcm"
    if not isinstance(fmt, str) or fmt.lower() not in codec.FORMATS:
        raise APIError(400, f"Ungültiges response_format. Erlaubt: {', '.join(codec.FORMATS)}.", param="response_format", code="invalid_format")
    voice = data.get("voice", DEFAULT_VOICE)
    voice = voice if isinstance(voice, str) and voice else DEFAULT_VOICE
    if voice not in VOICES:
        raise APIError(400, f"Unknown voice \"{voice[:40]}\". Available voices: "
                            + ", ".join(f"{k} ({v['lang']})" for k, v in VOICES.items()) + ".", param="voice", code="unknown_voice")
    sample_rate = data.get("sample_rate")
    if sample_rate is not None:
        if isinstance(sample_rate, bool) or not isinstance(sample_rate, int) or not 8000 <= sample_rate <= 48000:
            raise APIError(400, "Der Wert „sample_rate“ muss eine ganze Zahl zwischen 8000 und 48000 sein.", param="sample_rate", code="invalid_value")
    return SpeechParams(
        text=text, voice=voice, fmt=fmt.lower(),
        speed=_number(data, "speed", 1.0, *SPEED_RANGE),
        pitch=_number(data, "pitch", 0.0, *PITCH_RANGE),
        sample_rate=sample_rate,
    )


def _as_float_audio(wav: Any) -> np.ndarray:
    arr = np.asarray(wav)
    if arr.dtype == np.int16:
        arr = arr.astype(np.float32) / 32768.0
    return np.nan_to_num(arr.astype(np.float32, copy=False).reshape(-1))


def _word_tuple(w: Any) -> tuple[str, float, float, float | None]:
    if isinstance(w, dict):
        return str(w.get("word", "")), float(w.get("start", 0.0)), float(w.get("end", 0.0)), w.get("probability", w.get("confidence"))
    if hasattr(w, "word"):
        return str(w.word), float(w.start), float(w.end), getattr(w, "confidence", None)
    word, start, end, *rest = w
    return str(word), float(start), float(end), (rest[0] if rest else None)


def words_json(words: Any) -> list[dict[str, Any]]:
    out = []
    for w in words or []:
        word, start, end, prob = _word_tuple(w)
        item: dict[str, Any] = {"word": word, "start": round(start, 3), "end": round(end, 3)}
        if prob is not None:
            item["probability"] = round(float(prob), 3)
        out.append(item)
    return out


def _segments_from_result(result: Any) -> list[dict[str, Any]]:
    out = []
    for i, seg in enumerate(getattr(result, "segments", None) or []):
        text = (getattr(seg, "text", "") or "").strip()
        if text:
            out.append({"id": i, "start": round(float(getattr(seg, "start_s", getattr(seg, "start", 0.0))), 3),
                        "end": round(float(getattr(seg, "end_s", getattr(seg, "end", 0.0))), 3), "text": text})
    return out


def segments_json(words: list[dict[str, Any]], text: str, gap: float = 0.8) -> list[dict[str, Any]]:
    """Gruppiert Wörter an Sprechpausen zu Segmenten (OpenAI-verbose_json-Stil)."""
    if not words:
        return [{"id": 0, "start": 0.0, "end": 0.0, "text": text}] if text else []
    groups: list[list[dict[str, Any]]] = [[words[0]]]
    for w in words[1:]:
        if w["start"] - groups[-1][-1]["end"] > gap:
            groups.append([])
        groups[-1].append(w)
    return [{"id": i, "start": g[0]["start"], "end": g[-1]["end"], "text": " ".join(x["word"] for x in g)} for i, g in enumerate(groups)]


# --------------------------------------------------------------------------- App-Fabrik

def create_app(recognizer: Any = None, synthesizer: Any = None, *, demo: bool | None = None, api_key: str | None = None,
               cors_origins: list[str] | None = None, engines: EngineManager | None = None,
               config: ServerConfig | None = None, **engine_kwargs: Any) -> FastAPI:
    """Baut die Anwendung. Engines (auch Fakes) werden injiziert; ohne sie wird lazy geladen.

    ``api_key``/``cors_origins``/``demo`` überschreiben die Umgebung (STIMME_API_KEY, STIMME_CORS_ORIGINS, STIMME_DEMO);
    ``api_key=""`` schaltet die Authentifizierung explizit aus.
    """
    cfg = config or ServerConfig.from_env()
    if demo is not None:
        cfg.demo = demo
    if api_key is not None:
        cfg.api_key = api_key
    if cors_origins is not None:
        cfg.cors_origins = cors_origins
    manager = engines or EngineManager(recognizer, synthesizer, demo=cfg.demo, max_pending=cfg.max_pending, **engine_kwargs)

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        if cfg.preload and not cfg.demo:
            asyncio.get_running_loop().run_in_executor(None, manager.preload)
        yield

    app = FastAPI(title="Stimme", version=__version__, docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)
    app.state.cfg = cfg
    app.state.engines = manager
    app.state.started = time.monotonic()

    if cfg.cors_origins:
        app.add_middleware(CORSMiddleware, allow_origins=cfg.cors_origins, allow_methods=["GET", "POST", "OPTIONS"],
                           allow_headers=["Authorization", "Content-Type"], expose_headers=["X-Audio-Sample-Rate", "X-Sample-Rate", "X-RTF", "X-Audio-Duration", "X-Request-ID"])
    app.add_middleware(StimmeMiddleware, cfg=cfg)

    # ---- Fehlerbehandlung
    @app.exception_handler(APIError)
    async def _api_error(_: Request, exc: APIError) -> JSONResponse:
        return error_response(exc)

    @app.exception_handler(StarletteHTTPException)
    async def _http_error(request: Request, exc: StarletteHTTPException) -> JSONResponse:
        detail = exc.detail if isinstance(exc.detail, str) else ""
        message = _STATUS_TEXT.get(exc.status_code) or detail or "Fehler bei der Anfrage."
        if exc.status_code == 404:
            message = f"Nicht gefunden: {request.url.path}"
        elif exc.status_code == 400 and detail:
            message = f"Ungültige Anfrage: {detail}"
        return error_response(APIError(exc.status_code, message, type=_STATUS_TYPES.get(exc.status_code, "server_error"),
                                       headers=dict(exc.headers or {})))

    @app.exception_handler(RequestValidationError)
    async def _validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
        return error_response(APIError(400, "Die Anfrage ist ungültig.", code="invalid_request"))

    # ---- UI & Status
    @app.get("/", include_in_schema=False)
    async def index() -> Response:
        page = STATIC_DIR / "index.html"
        if not page.is_file():
            raise APIError(404, "Die Web-Oberfläche ist nicht installiert (static/index.html fehlt).", type="not_found_error")
        return FileResponse(page, media_type="text/html; charset=utf-8",
                            headers={"Content-Security-Policy": UI_CSP, "Cache-Control": "no-cache"})

    @app.get("/favicon.ico", include_in_schema=False)
    async def favicon() -> Response:
        icon = STATIC_DIR / "favicon.svg"
        if icon.is_file():
            return FileResponse(icon, media_type="image/svg+xml", headers={"Cache-Control": "max-age=86400"})
        return Response(status_code=204)

    @app.get("/health")
    async def health(request: Request) -> JSONResponse:
        st = manager.status()
        for kind in ("tts", "stt"):
            st[kind].update(manager.engine_features(kind))
        formats = list(codec.FORMATS) if codec.ffmpeg_path() else ["wav", "pcm"]
        return JSONResponse({
            "status": "ok",
            "version": __version__,
            "demo": cfg.demo,
            "ready": all(v["ready"] for v in st.values()),
            "uptime_s": round(time.monotonic() - app.state.started, 1),
            "auth_required": bool(cfg.api_key),
            "engines": st,
            "voices": manager.voice_status(),
            "ffmpeg": codec.ffmpeg_path() is not None,
            "formats": formats,
            "threads": manager.threads,
            "pending": manager.pending,
            "limits": {"max_chars": cfg.max_chars, "max_upload_mb": round(cfg.max_upload_bytes / 1024 / 1024),
                       "max_audio_seconds": cfg.max_audio_seconds, "speed": list(SPEED_RANGE), "pitch": list(PITCH_RANGE)},
        }, headers={"Cache-Control": "no-store"})

    app.mount("/static", StaticFiles(directory=str(STATIC_DIR), check_dir=False), name="static")

    api = Depends(require_auth)

    @app.get("/v1/models", dependencies=[api])
    async def models() -> dict:
        st = manager.status()
        tts_f = manager.engine_features("tts")
        return {"object": "list", "data": [
            {"id": "stimme-tts", "object": "model", "created": 0, "owned_by": "stimme", "type": "tts", "voices": list(VOICES),
             "voice_info": [{"id": k, **v} for k, v in manager.voice_status().items()], "default_voice": DEFAULT_VOICE,
             "sample_rate": tts_f["sample_rate"], "capabilities": {"speed": True, "pitch": tts_f["pitch"], "streaming": True},
             "status": {"state": st["tts"]["state"], "ready": st["tts"]["ready"]}},
            {"id": "stimme-stt", "object": "model", "created": 0, "owned_by": "stimme", "type": "stt", "language": "de",
             "sample_rate": STT_SR, "capabilities": {"word_timestamps": True, "streaming": True},
             "status": {"state": st["stt"]["state"], "ready": st["stt"]["ready"]}},
        ]}

    # ---- TTS
    @app.post("/v1/audio/speech", dependencies=[api])
    async def speech(request: Request) -> Response:
        p = parse_speech(await read_json_body(request), cfg)
        if p.fmt in codec.FFMPEG_FORMATS and codec.ffmpeg_path() is None:
            raise APIError(503, f"Für das Format „{p.fmt}“ wird ffmpeg benötigt, das auf dem Server nicht installiert ist. "
                                "wav und pcm funktionieren ohne ffmpeg.", type="service_unavailable", code="ffmpeg_missing")
        synth = await load_engine(request, voice_kind(p.voice))
        try:
            with manager.request_slot():
                t0 = time.perf_counter()
                wav = await run_in_threadpool(_synthesize, manager, synth, p)
                elapsed = time.perf_counter() - t0
        except ServerBusy:
            raise _busy_error() from None
        sr = int(getattr(synth, "sr", 22050))
        if wav.size == 0:
            raise APIError(400, "Der Text enthält nichts Sprechbares. Bitte Wörter eingeben.", param="input", code="empty_audio")
        duration = wav.size / sr
        if p.sample_rate and p.sample_rate != sr:
            wav, sr = codec.resample(wav, sr, p.sample_rate), p.sample_rate
        try:
            body, media = await run_in_threadpool(codec.encode_audio, wav, sr, p.fmt)
        except codec.FFmpegMissing as exc:
            raise APIError(503, str(exc), type="service_unavailable", code="ffmpeg_missing") from exc
        except codec.CodecError as exc:
            log.error("Kodierung %s fehlgeschlagen: %s", p.fmt, exc)
            raise APIError(500, "Die Audiodaten konnten nicht kodiert werden.", type="server_error", code="encode_failed") from exc
        headers = {"X-Audio-Sample-Rate": str(sr), "X-Audio-Duration": f"{duration:.3f}", "X-RTF": f"{elapsed / duration:.4f}",
                   "X-Voice": p.voice, "Content-Disposition": f'inline; filename="stimme.{p.fmt}"', "Cache-Control": "no-store"}
        log.info("TTS %d Zeichen -> %.2f s Audio in %.2f s (RTF %.3f, %s)", len(p.text), duration, elapsed, elapsed / duration, p.fmt)
        return Response(body, media_type=media, headers=headers)

    @app.post("/v1/audio/speech/stream", dependencies=[api])
    async def speech_stream(request: Request) -> Response:
        p = parse_speech(await read_json_body(request), cfg, stream=True)
        synth = await load_engine(request, voice_kind(p.voice))
        sr = int(getattr(synth, "sr", 22050))
        out_sr = p.sample_rate or sr
        resampler = codec.StreamResampler(sr, out_sr) if out_sr != sr else None
        try:
            ctx = manager.request_slot()
            ctx.__enter__()
        except ServerBusy:
            raise _busy_error() from None
        it: Any = None
        released = False

        def release() -> None:  # idempotent: Slot frei, Generator schließen (auch wenn der Client früh geht)
            nonlocal released
            if released:
                return
            released = True
            ctx.__exit__(None, None, None)
            if it is not None and hasattr(it, "close"):
                try:
                    it.close()
                except Exception:  # noqa: BLE001
                    log.debug("Generator konnte nicht geschlossen werden", exc_info=True)

        try:
            it = iter(synth.stream(p.text, speed=p.speed, pitch_shift=p.pitch))

            def _next() -> np.ndarray | None:
                with manager.inference(synth):
                    chunk = next(it, None)
                return None if chunk is None else _as_float_audio(chunk)

            first = await run_in_threadpool(_next)  # Fehler vor dem Header-Versand -> korrekter Statuscode
            while first is not None and first.size == 0:
                first = await run_in_threadpool(_next)
            if first is None:
                raise APIError(400, "Der Text enthält nichts Sprechbares. Bitte Wörter eingeben.", param="input", code="empty_audio")
        except BaseException:
            release()
            raise

        async def body() -> AsyncIterator[bytes]:
            chunk: np.ndarray | None = first
            n_samples = 0
            t0 = time.perf_counter()
            try:
                while chunk is not None:
                    data = resampler.process(chunk) if resampler else chunk
                    if data.size:
                        n_samples += data.size
                        yield codec.to_pcm16(data).astype("<i2").tobytes()
                    chunk = await run_in_threadpool(_next)
            except Exception:
                log.exception("Streaming-Synthese abgebrochen")
            finally:
                release()
                log.info("TTS-Stream %d Zeichen -> %.2f s Audio in %.2f s", len(p.text), n_samples / out_sr, time.perf_counter() - t0)

        return StreamingResponse(body(), media_type="audio/pcm", background=BackgroundTask(release), headers={
            "X-Sample-Rate": str(out_sr), "X-Audio-Sample-Rate": str(out_sr), "X-Audio-Format": "pcm_s16le",
            "Cache-Control": "no-store", "X-Accel-Buffering": "no", "X-Voice": p.voice})

    # ---- STT
    @app.post("/v1/audio/transcriptions", dependencies=[api])
    async def transcriptions(request: Request) -> Response:
        if "multipart/form-data" not in request.headers.get("content-type", "").lower():
            raise APIError(400, "Erwartet wird multipart/form-data mit dem Feld „file“, z. B. curl -F file=@aufnahme.wav.", param="file", code="invalid_content_type")
        form = await request.form(max_files=1, max_fields=20)
        try:
            upload = form.get("file")
            fmt = str(form.get("response_format") or "json").lower()
            if not isinstance(upload, UploadFile):
                raise APIError(400, "Das Feld „file“ fehlt. Bitte eine Audiodatei hochladen.", param="file", code="missing_file")
            if fmt not in TRANSCRIPTION_FORMATS:
                raise APIError(400, f"Ungültiges response_format. Erlaubt: {', '.join(TRANSCRIPTION_FORMATS)}.", param="response_format", code="invalid_format")
            data = await upload.read()
            punctuate = _form_bool(form.get("punctuate"))
            if form.get("punctuate") not in (None, "") and punctuate is None:
                raise APIError(400, "Ungültiger Wert für „punctuate“ (erlaubt: true oder false).", param="punctuate", code="invalid_punctuate")
        finally:
            await form.close()
        if len(data) > cfg.max_upload_bytes:
            raise BodyTooLarge(cfg.max_upload_bytes)
        recognizer_ = await load_engine(request, "stt")
        try:
            wav, duration = await run_in_threadpool(codec.decode_audio, data, target_sr=STT_SR, max_seconds=cfg.max_audio_seconds)
        except codec.AudioTooLong as exc:
            raise APIError(413, str(exc), param="file", code="audio_too_long") from exc
        except codec.CodecError as exc:
            raise APIError(400, str(exc), param="file", code="invalid_audio") from exc
        del data
        try:
            with manager.request_slot():
                t0 = time.perf_counter()
                result = await run_in_threadpool(_transcribe, manager, recognizer_, wav, punctuate)
                elapsed = time.perf_counter() - t0
        except ServerBusy:
            raise _busy_error() from None
        text = (getattr(result, "text", "") or "").strip()
        headers = {"X-Audio-Duration": f"{duration:.3f}", "X-RTF": f"{elapsed / max(duration, 1e-6):.4f}", "Cache-Control": "no-store"}
        log.info("STT %.1f s Audio in %.2f s (RTF %.3f), %d Zeichen", duration, elapsed, elapsed / max(duration, 1e-6), len(text))
        if fmt == "text":
            return PlainTextResponse(text + "\n", headers=headers)
        if fmt == "json":
            return JSONResponse({"text": text}, headers=headers)
        words = words_json(getattr(result, "words", None))
        segments = _segments_from_result(result)
        body = {"task": "transcribe", "language": "de", "duration": round(duration, 3), "text": text,
                "segments": segments if segments else segments_json(words, text), "words": words}
        raw_text = (getattr(result, "text_raw", "") or "").strip()
        if raw_text and raw_text != text:
            body["text_raw"] = raw_text
        return JSONResponse(body, headers=headers)

    # ---- WebSocket
    @app.websocket("/v1/realtime/stt")
    async def realtime_stt(ws: WebSocket) -> None:
        await _realtime_stt(ws)

    return app


def _synthesize(manager: EngineManager, synth: Any, p: SpeechParams) -> np.ndarray:
    with manager.inference(synth):
        wav = synth.synthesize(p.text, speed=p.speed, pitch_shift=p.pitch)
    return _as_float_audio(wav)


def _form_bool(v: Any) -> bool | None:
    """Formularfeld -> bool; ``None`` = nicht angegeben/ungültig."""
    if not isinstance(v, str):
        return None
    t = v.strip().lower()
    return True if t in ("1", "true", "yes", "on", "ja") else False if t in ("0", "false", "no", "off", "nein") else None


def _transcribe(manager: EngineManager, rec: Any, wav: np.ndarray, punctuate: bool | None = None) -> Any:
    with manager.inference(rec):
        if punctuate is None:  # Standard der Engine (Recognizer: an, sobald punct.pt vorhanden)
            return rec.transcribe(wav, STT_SR)
        try:
            return rec.transcribe(wav, STT_SR, punctuate=punctuate)
        except TypeError as exc:  # Engine ohne Interpunktions-Unterstützung (z. B. Demo-Erkenner)
            if "punctuate" not in str(exc):
                raise
            return rec.transcribe(wav, STT_SR)


# --------------------------------------------------------------------------- WebSocket-STT

MAX_PENDING_SECONDS = 60


@dataclass
class _FinalEvent:
    text: str
    start: float
    end: float
    words: Any = None
    is_final: bool = True


async def _realtime_stt(ws: WebSocket) -> None:
    cfg, manager = _cfg(ws), _manager(ws)
    offered = list(ws.scope.get("subprotocols", []))
    t_open = time.perf_counter()
    if not _token_ok(cfg, _extract_token(ws.headers, offered)):
        log.info("WS /v1/realtime/stt abgelehnt (API-Schlüssel)")
        await ws.close(code=4401, reason="API-Schlüssel fehlt oder ist falsch")
        return
    await ws.accept(subprotocol=WS_SUBPROTOCOL if WS_SUBPROTOCOL in offered else None)

    async def send(obj: dict[str, Any]) -> bool:
        try:
            await ws.send_json(obj)
            return True
        except Exception:
            return False

    try:
        rec = await load_engine(ws, "stt")
        session = await run_in_threadpool(rec.stream)
    except APIError as exc:
        await send({"type": "error", "code": exc.code, "message": exc.message})
        await _safe_close(ws, 1011, "Spracherkennung nicht verfügbar")
        return
    except Exception:
        log.exception("WS: Sitzung konnte nicht gestartet werden")
        await send({"type": "error", "code": "session_failed", "message": "Die Erkennungssitzung konnte nicht gestartet werden."})
        await _safe_close(ws, 1011, "Interner Fehler")
        return

    state: dict[str, Any] = {"rate": STT_SR, "end": False, "closed": False, "buf": bytearray(), "carry": b""}
    wake = asyncio.Event()
    await send({"type": "ready", "sample_rate": STT_SR})

    async def reader() -> None:
        try:
            while True:
                msg = await ws.receive()
                if msg["type"] == "websocket.disconnect":
                    state["disconnected"] = True
                    break
                if msg.get("bytes") is not None:
                    state["buf"] += msg["bytes"]
                    if len(state["buf"]) > MAX_PENDING_SECONDS * state["rate"] * 2:
                        await send({"type": "error", "code": "too_slow", "message": "Der Server kommt mit der Audiodatenrate nicht mit."})
                        state["error"] = True
                        break
                elif msg.get("text") is not None:
                    try:
                        ctrl = json.loads(msg["text"])
                    except ValueError:
                        await send({"type": "error", "code": "invalid_json", "message": "Textnachrichten müssen JSON sein."})
                        continue
                    if not isinstance(ctrl, dict):
                        continue
                    sr = ctrl.get("sample_rate")
                    if isinstance(sr, int) and not isinstance(sr, bool) and 8000 <= sr <= 96000:
                        state["rate"] = sr
                    elif sr is not None:
                        await send({"type": "error", "code": "invalid_sample_rate", "message": "sample_rate muss zwischen 8000 und 96000 liegen."})
                    if ctrl.get("type") in ("end", "flush", "stop"):
                        state["end"] = True
                wake.set()
                if state["end"]:
                    break
        except Exception:
            log.debug("WS-Leser beendet", exc_info=True)
        finally:
            state["closed"] = True
            wake.set()

    fed = 0  # Samples @16 kHz
    last = {"text": "", "start": 0.0}
    resamplers: dict[int, codec.StreamResampler] = {}

    def feed(samples: np.ndarray) -> Any:
        with manager.inference(session):
            return session.feed(samples, STT_SR)

    def flush_session() -> Any:
        with manager.inference(session):
            if callable(getattr(session, "flush", None)):
                return session.flush()
            return session.finalize()

    async def emit(events: Any) -> None:
        """Ereignisse einer feed-/flush-Antwort senden: Liste von Partials, ein einzelnes Partial oder ``None``."""
        if events is None:
            return
        for part in (list(events) if isinstance(events, (list, tuple)) else [events]):
            text = (getattr(part, "text", "") or "").strip()
            now = fed / STT_SR
            start = getattr(part, "start", None)
            end = getattr(part, "end", None)
            if text and not last["text"]:
                last["start"] = max(0.0, start if start is not None else now - 0.1)
            if bool(getattr(part, "is_final", False)):
                if text:
                    msg = {"type": "final", "text": text, "start": round(start if start is not None else last["start"], 3),
                           "end": round(end if end is not None else now, 3)}
                    words = words_json(getattr(part, "words", None))
                    if words:
                        msg["words"] = words
                    await send(msg)
                last["text"] = ""
            elif text and text != last["text"]:
                last["text"] = text
                await send({"type": "partial", "text": text, "start": round(last["start"], 3), "end": round(now, 3)})

    reader_task = asyncio.create_task(reader())
    try:
        while True:
            await wake.wait()
            wake.clear()
            raw = state["carry"] + bytes(state["buf"])
            state["buf"].clear()
            if len(raw) % 2:
                state["carry"], raw = raw[-1:], raw[:-1]
            else:
                state["carry"] = b""
            if raw:
                samples = np.frombuffer(raw, dtype="<i2").astype(np.float32) / 32768.0
                rate = state["rate"]
                if rate != STT_SR:
                    rs = resamplers.setdefault(rate, codec.StreamResampler(rate, STT_SR))
                    samples = rs.process(samples)
                if samples.size:
                    part = await run_in_threadpool(feed, samples)
                    fed += samples.size
                    await emit(part)
                    if fed / STT_SR > cfg.max_stream_seconds:
                        state["end"] = True
                        await send({"type": "error", "code": "session_too_long", "message": "Die maximale Sitzungsdauer wurde erreicht."})
            if (state["end"] or state["closed"]) and not state["buf"]:  # erst den Rest verarbeiten, der während feed() ankam
                break
        if not state.get("disconnected"):
            if state.get("error"):
                await _safe_close(ws, 1011, "Server überlastet")
            else:
                rest = await run_in_threadpool(flush_session)
                if not callable(getattr(session, "flush", None)):  # nur finalize(): Ergebnis ist der Rest der Sitzung
                    text = (getattr(rest, "text", "") or "").strip()
                    rest = [_FinalEvent(text, last["start"], fed / STT_SR, getattr(rest, "words", None))] if text else []
                await emit(rest)
                await _safe_close(ws, 1000, "Sitzung beendet")
    except Exception:
        log.exception("WS-STT-Sitzung fehlgeschlagen")
        await send({"type": "error", "code": "internal_error", "message": "Interner Fehler in der Erkennung."})
        await _safe_close(ws, 1011, "Interner Fehler")
    finally:
        reader_task.cancel()
        log.info("WS /v1/realtime/stt beendet (%.1f s Audio, %.1f s Dauer)", fed / STT_SR, time.perf_counter() - t_open)


async def _safe_close(ws: WebSocket, code: int, reason: str) -> None:
    try:
        await ws.close(code=code, reason=reason)
    except Exception:
        pass


# --------------------------------------------------------------------------- Start

def run_server(host: str = "127.0.0.1", port: int = 8000, *, demo: bool = False, api_key: str | None = None,
               cors_origins: list[str] | None = None, preload: bool = False, log_level: str = "info",
               **engine_kwargs: Any) -> None:
    """Startet uvicorn (blockierend)."""
    import uvicorn

    logging.basicConfig(level=getattr(logging, log_level.upper(), logging.INFO),
                        format="%(asctime)s %(levelname)-7s %(name)s: %(message)s", datefmt="%H:%M:%S")
    cfg = ServerConfig.from_env()
    cfg.preload = preload
    app = create_app(demo=demo or cfg.demo, api_key=api_key, cors_origins=cors_origins, config=cfg, **engine_kwargs)
    uvicorn.run(app, host=host, port=port, log_level=log_level.lower(), access_log=False, ws_ping_interval=20, ws_ping_timeout=20)


def __getattr__(name: str) -> Any:  # ``uvicorn stimme.server.app:app`` (Konfiguration aus der Umgebung)
    if name == "app":
        return create_app()
    raise AttributeError(name)
