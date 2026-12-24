"""HTTP-Schnittstelle mit Schlüssel. Lauscht nur lokal; HTTPS übernimmt ein vorgeschalteter Webserver (Caddy).

Umgebung: SPRACHKI_KEY_SHA256 (Pflicht), SPRACHKI_MODELL, SPRACHKI_HOST (127.0.0.1), SPRACHKI_PORT (8801), SPRACHKI_MAX_ZEICHEN (3000)
GET /health und /v1/health (ohne Schlüssel), GET /v1/voices, POST /v1/audio/speech (Aufbau wie bei OpenAI)"""
import hashlib
import hmac
import io
import json
import os
import re
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import numpy as np

from . import audio
from .runtime import DEFAULT_MODEL, SprachKI

KEY = os.environ.get("SPRACHKI_KEY_SHA256", "").strip().lower()
MAX_ZEICHEN = int(os.environ.get("SPRACHKI_MAX_ZEICHEN", "3000"))
FORMATE = {"wav": ("WAV", "PCM_16", "audio/wav"), "mp3": ("MP3", "MPEG_LAYER_III", "audio/mpeg"), "flac": ("FLAC", "PCM_16", "audio/flac")}
KI = None
RECHNEN = threading.Lock()             # eine Berechnung zur Zeit, sie nutzt alle Kerne
WARTEN = threading.BoundedSemaphore(8)  # höchstens 8 Anfragen in der Schlange


class Fehler(Exception):
    def __init__(self, code, text):
        super().__init__(text)
        self.code = code


def zahl(d, name, vorgabe, lo, hi):
    v = d.get(name, vorgabe)
    if isinstance(v, bool) or not isinstance(v, (int, float)) or not lo <= v <= hi:
        raise Fehler(400, "%s muss eine Zahl von %s bis %s sein" % (name, lo, hi))
    return v


def sprechen(d):
    import soundfile as sf
    txt = d.get("input")
    if not isinstance(txt, str) or not txt.strip():
        raise Fehler(400, "input (Text) fehlt")
    if len(txt) > MAX_ZEICHEN:
        raise Fehler(413, "Text zu lang (höchstens %d Zeichen)" % MAX_ZEICHEN)
    fmt = d.get("response_format", "mp3")
    if not isinstance(fmt, str) or fmt not in FORMATE:
        raise Fehler(400, "response_format muss wav, mp3 oder flac sein")
    args = dict(stimme=str(d.get("voice", "Max")), emotion=str(d.get("emotion", "neutral")), sprache=str(d.get("language", "en")),
                staerke=zahl(d, "emotion_strength", 1.0, 0, 1.5), tempo=zahl(d, "speed", 1.0, 0.5, 2.0),
                tonhoehe=zahl(d, "pitch", 0.0, -6, 6), schritte=int(zahl(d, "steps", 32, 4, 64)), seed=int(zahl(d, "seed", 1, 0, 2**31)))
    if not WARTEN.acquire(blocking=False):
        raise Fehler(503, "Gerade zu viele Anfragen, bitte gleich noch einmal versuchen")
    try:
        with RECHNEN:
            wav = KI.sprich(txt, **args)
    except (ValueError, KeyError) as e:
        raise Fehler(400, str(e.args[0] if e.args else e))
    finally:
        WARTEN.release()
    if not len(wav):
        raise Fehler(400, "kein sprechbarer Text")
    art, sub, mime = FORMATE[fmt]
    b = io.BytesIO()
    sf.write(b, np.clip(wav, -1, 1), audio.SR, format=art, subtype=sub)
    return b.getvalue(), mime


class Anfrage(BaseHTTPRequestHandler):
    server_version, sys_version, protocol_version, timeout = "SprachKI", "", "HTTP/1.1", 60

    def antwort(self, code, daten, mime="application/json"):
        if not isinstance(daten, bytes):
            daten = json.dumps(daten, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(daten)))
        if code >= 400:  # ein evtl. ungelesener Rumpf darf nicht als nächste Anfrage gelten
            self.send_header("Connection", "close")
            self.close_connection = True
        if code == 401:
            self.send_header("WWW-Authenticate", "Bearer")
        self.end_headers()
        self.wfile.write(daten)

    def pruefen(self):
        m = re.fullmatch(r"Bearer\s+(\S+)", self.headers.get("Authorization", ""), re.I)
        k = m[1] if m else self.headers.get("X-Api-Key", "")
        if not hmac.compare_digest(hashlib.sha256(k.encode("utf8", "replace")).hexdigest(), KEY):
            raise Fehler(401, "Schlüssel fehlt oder ist falsch")

    def ausfuehren(self, f):
        try:
            f()
        except Fehler as e:
            self.antwort(e.code, {"error": {"message": str(e)}})
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            self.close_connection = True
        except Exception as e:
            print("Interner Fehler:", repr(e), flush=True)
            self.antwort(500, {"error": {"message": "Interner Fehler"}})

    def do_GET(self):
        def f():
            if self.path in ("/health", "/v1/health"):
                return self.antwort(200, {"status": "ok"})
            self.pruefen()
            if self.path != "/v1/voices":
                raise Fehler(404, "Nicht gefunden")
            self.antwort(200, {"voices": KI.stimmen(), "emotions": KI.emotionen()})
        self.ausfuehren(f)

    def do_POST(self):
        def f():
            self.pruefen()
            if self.path != "/v1/audio/speech":
                raise Fehler(404, "Nicht gefunden")
            n = self.headers.get("Content-Length", "")
            if not n.isdecimal():
                raise Fehler(411, "Content-Length fehlt")
            if int(n) > 65536:
                raise Fehler(413, "Anfrage zu groß")
            try:
                d = json.loads(self.rfile.read(int(n)))
            except ValueError:
                raise Fehler(400, "Kein gültiges JSON")
            if not isinstance(d, dict):
                raise Fehler(400, "JSON-Objekt erwartet")
            self.antwort(200, *sprechen(d))
        self.ausfuehren(f)


def main():
    global KI
    if not re.fullmatch(r"[0-9a-f]{64}", KEY):
        raise SystemExit("SPRACHKI_KEY_SHA256 fehlt")
    import onnxruntime
    onnxruntime.disable_telemetry_events()
    KI = SprachKI(os.environ.get("SPRACHKI_MODELL", DEFAULT_MODEL))
    KI.sprich("Ready.", stimme="Max", schritte=4, sprache="en")
    port = int(os.environ.get("SPRACHKI_PORT", "8801"))
    host = os.environ.get("SPRACHKI_HOST", "127.0.0.1")
    print("bereit auf %s:%d" % (host, port), flush=True)
    ThreadingHTTPServer((host, port), Anfrage).serve_forever()


if __name__ == "__main__":
    main()
