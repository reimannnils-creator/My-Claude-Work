"""Tests für Server (HTTP, WebSocket, Auth, Fehlerpfade), Engines und Audio-Codec – mit Fake-Engines, ohne Gewichte."""
from __future__ import annotations

import io
import json
import threading
import time
from dataclasses import dataclass, field

import numpy as np
import pytest
import soundfile as sf
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from stimme.server import audio_codec as codec
from stimme.server import engines as eng
from stimme.server.app import ServerConfig, create_app

needs_ffmpeg = pytest.mark.skipif(codec.ffmpeg_path() is None, reason="ffmpeg nicht installiert")


# --------------------------------------------------------------------------- Fakes

@dataclass
class FakeResult:
    text: str
    words: list = field(default_factory=list)
    duration_s: float = 0.0
    segments: list = field(default_factory=list)


class FakeSynth:
    sr = 22050

    def __init__(self):
        self.calls: list[tuple] = []
        self.error: Exception | None = None
        self.stream_error: Exception | None = None

    def synthesize(self, text, speed=1.0, pitch_shift=0.0):
        self.calls.append((text, speed, pitch_shift))
        if self.error:
            raise self.error
        if not text.strip(" ."):
            return np.zeros(0, np.float32)
        n = int(0.01 * len(text) * self.sr / speed)
        t = np.arange(n) / self.sr
        return (0.3 * np.sin(2 * np.pi * 220 * t)).astype(np.float32)

    def stream(self, text, **kw):
        if self.stream_error:
            raise self.stream_error
        for sentence in [s.strip() for s in text.split(".") if s.strip()]:
            yield self.synthesize(sentence, **kw)


class _Ev:
    def __init__(self, text, is_final, start=0.0, end=0.0, words=()):
        self.text, self.is_final, self.start, self.end, self.words = text, is_final, start, end, list(words)


class FakeSession:
    """Jede feed-Antwort enthält genau ein Ereignis: Partial, nach je 16000 Samples ein Final."""

    def __init__(self, mode="events"):
        self.mode, self.total, self.last_final, self.k = mode, 0, 0, 0
        self.fed: list[tuple[int, int]] = []
        self.flushed = False

    def feed(self, chunk, sr=16000):
        self.fed.append((len(chunk), sr))
        self.total += len(chunk)
        if self.total - self.last_final >= 16000:
            self.k += 1
            self.last_final = self.total
            ev = _Ev(f"satz {self.k}", True, 0.0, self.total / sr, [("satz", 0.0, 0.4, 0.9)])
        else:
            ev = _Ev(f"teil {self.total}", False, 0.0, self.total / sr)
        return [ev] if self.mode == "events" else ev

    def flush(self):
        self.flushed = True
        if self.total > self.last_final:
            return [_Ev("rest", True, 0.0, self.total / 16000)]
        return []

    def finalize(self):
        return FakeResult("rest" if self.total > self.last_final else "", [], self.total / 16000)


class FinalizeOnlySession:
    def __init__(self):
        self.total = 0

    def feed(self, chunk, sr=16000):
        self.total += len(chunk)
        return None

    def finalize(self):
        return FakeResult("nur finalize", [("nur", 0.0, 0.2, 1.0)], self.total / 16000)


class FakeRec:
    def __init__(self, mode="events"):
        self.calls: list[tuple[int, int]] = []
        self.mode = mode
        self.sessions: list = []
        self.error: Exception | None = None

    def transcribe(self, wav, sr):
        self.calls.append((len(wav), sr))
        if self.error:
            raise self.error
        return FakeResult(f"{len(wav) / sr:.1f} Sekunden Text", [("eins", 0.0, 0.5, 0.9), ("zwei", 0.6, 1.0, 0.8)], len(wav) / sr)

    def stream(self):
        s = FinalizeOnlySession() if self.mode == "finalize_only" else FakeSession(self.mode)
        self.sessions.append(s)
        return s


def make_wav(seconds=1.0, sr=16000, channels=1, fmt="WAV", subtype="PCM_16", freq=300.0) -> bytes:
    t = np.arange(int(seconds * sr)) / sr
    x = (0.3 * np.sin(2 * np.pi * freq * t)).astype(np.float32)
    if channels > 1:
        x = np.stack([x] * channels, axis=1)
    buf = io.BytesIO()
    sf.write(buf, x, sr, format=fmt, subtype=subtype)
    return buf.getvalue()


def pcm_bytes(seconds, sr=16000, freq=300.0, amp=0.3) -> bytes:
    t = np.arange(int(seconds * sr)) / sr
    return (amp * 32767 * np.sin(2 * np.pi * freq * t)).astype("<i2").tobytes()


@pytest.fixture
def synth():
    return FakeSynth()


@pytest.fixture
def rec():
    return FakeRec()


@pytest.fixture
def client(synth, rec):
    with TestClient(create_app(rec, synth, api_key="", cors_origins=[])) as c:
        yield c


def err_of(r) -> dict:
    body = r.json()
    assert set(body) == {"error"}, body
    e = body["error"]
    assert {"message", "type"} <= set(e)
    assert "Traceback" not in e["message"] and "File \"" not in e["message"]
    return e


# --------------------------------------------------------------------------- Status, UI, Grundverhalten

def test_health_ready(client):
    h = client.get("/health").json()
    assert h["status"] == "ok" and h["ready"] is True and h["auth_required"] is False
    assert h["engines"]["tts"]["state"] == "loaded" and h["engines"]["tts"]["sample_rate"] == 22050
    assert h["engines"]["stt"]["state"] == "loaded"
    assert h["limits"]["max_chars"] == 5000 and h["limits"]["max_upload_mb"] == 50 and h["limits"]["max_audio_seconds"] == 600
    assert ("mp3" in h["formats"]) == (codec.ffmpeg_path() is not None)


def test_models_list(client):
    d = client.get("/v1/models").json()
    assert d["object"] == "list"
    ids = {m["id"]: m for m in d["data"]}
    assert set(ids) == {"stimme-tts", "stimme-stt"}
    assert ids["stimme-tts"]["voices"] == ["thorsten", "ljspeech"] and ids["stimme-tts"]["capabilities"]["pitch"] is True
    info = {v["id"]: v for v in ids["stimme-tts"]["voice_info"]}
    assert info["thorsten"]["language"] == "de" and info["ljspeech"]["language"] == "en"
    assert ids["stimme-tts"]["default_voice"] == "thorsten"
    assert ids["stimme-stt"]["sample_rate"] == 16000


def test_index_and_static(client):
    r = client.get("/")
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/html")
    assert "Stimme" in r.text and 'lang="de"' in r.text
    assert "default-src 'self'" in r.headers["content-security-policy"]
    assert "https://" not in r.text.replace("http://www.w3.org", "")  # keine externen Ressourcen
    for path, ctype in (("static/app.js", "javascript"), ("static/style.css", "text/css"), ("static/worklet.js", "javascript"), ("static/favicon.svg", "svg")):
        rr = client.get("/" + path)
        assert rr.status_code == 200 and ctype in rr.headers["content-type"], path
    assert client.get("/favicon.ico").status_code == 200


def test_static_has_no_external_urls():
    from stimme.server.app import STATIC_DIR

    for f in STATIC_DIR.iterdir():
        text = f.read_text(encoding="utf-8")
        stripped = text.replace("http://www.w3.org/2000/svg", "")
        assert "http://" not in stripped and "https://" not in stripped and "//cdn" not in stripped, f.name


def test_security_headers_and_request_id(client):
    r = client.get("/health")
    assert r.headers["x-content-type-options"] == "nosniff"
    assert len(r.headers["x-request-id"]) >= 6
    assert client.get("/health").headers["x-request-id"] != r.headers["x-request-id"]


def test_unknown_route_and_method_return_json_errors(client):
    r = client.get("/gibt-es-nicht")
    assert r.status_code == 404 and err_of(r)["type"] == "not_found_error" and "Nicht gefunden" in err_of(r)["message"]
    r = client.get("/v1/audio/speech")
    assert r.status_code == 405 and err_of(r)["type"] == "invalid_request_error"


# --------------------------------------------------------------------------- TTS

def test_speech_wav_default(client, synth):
    r = client.post("/v1/audio/speech", json={"input": "Hallo Welt", "voice": "thorsten"})
    assert r.status_code == 200 and r.headers["content-type"] == "audio/wav"
    wav, sr = sf.read(io.BytesIO(r.content), dtype="float32")
    assert sr == 22050 and abs(len(wav) / sr - 0.1) < 0.01
    assert r.headers["x-audio-sample-rate"] == "22050"
    assert float(r.headers["x-rtf"]) >= 0 and float(r.headers["x-audio-duration"]) == pytest.approx(len(wav) / sr, abs=1e-3)
    assert synth.calls == [("Hallo Welt", 1.0, 0.0)]


def test_speech_speed_pitch(client, synth):
    r = client.post("/v1/audio/speech", json={"input": "abcdefghij", "speed": 2.0, "pitch": 3.5, "voice": "thorsten", "model": "tts-1"})
    assert r.status_code == 200 and r.headers["x-voice"] == "thorsten"
    assert synth.calls[-1] == ("abcdefghij", 2.0, 3.5)
    wav, sr = sf.read(io.BytesIO(r.content))
    assert abs(len(wav) / sr - 0.05) < 0.01  # doppelt so schnell


def test_speech_unknown_voice_is_400_with_clear_message(client, synth):
    r = client.post("/v1/audio/speech", json={"input": "Hello", "voice": "alloy"})
    e = err_of(r)
    assert r.status_code == 400 and e["code"] == "unknown_voice" and e["param"] == "voice"
    assert "alloy" in e["message"] and "thorsten" in e["message"] and "ljspeech" in e["message"]
    assert synth.calls == []
    r = client.post("/v1/audio/speech/stream", json={"input": "Hello", "voice": "nobody"})
    assert r.status_code == 400 and err_of(r)["code"] == "unknown_voice"


def test_speech_english_voice_uses_its_own_engine(synth, rec):
    en = FakeSynth()
    mgr = eng.EngineManager(rec, synth, tts_en_loader=lambda: en)
    with TestClient(create_app(engines=mgr, api_key="")) as c:
        r = c.post("/v1/audio/speech", json={"input": "Good morning", "voice": "ljspeech"})
        assert r.status_code == 200 and r.headers["x-voice"] == "ljspeech"
        assert en.calls == [("Good morning", 1.0, 0.0)] and synth.calls == []
        r = c.post("/v1/audio/speech", json={"input": "Guten Morgen"})  # Standard bleibt Deutsch
        assert r.status_code == 200 and r.headers["x-voice"] == "thorsten" and synth.calls == [("Guten Morgen", 1.0, 0.0)]
        with c.stream("POST", "/v1/audio/speech/stream", json={"input": "Hello there", "voice": "ljspeech"}) as rs:
            assert rs.status_code == 200 and rs.headers["x-voice"] == "ljspeech"
            rs.read()
        h = c.get("/health").json()
        assert set(h["voices"]) == {"thorsten", "ljspeech"}


def test_english_voice_missing_weights_is_503(synth, rec, tmp_path):
    mgr = eng.EngineManager(rec, synth, model_root=tmp_path)  # kein models/tts_en
    with TestClient(create_app(engines=mgr, api_key="")) as c:
        r = c.post("/v1/audio/speech", json={"input": "Hello", "voice": "ljspeech"})
        assert r.status_code == 503 and err_of(r)["code"] == "tts_en_missing"
        assert c.post("/v1/audio/speech", json={"input": "Hallo"}).status_code == 200  # Deutsch unberührt
        info = {v["id"]: v for v in c.get("/v1/models").json()["data"][0]["voice_info"]}
        assert info["ljspeech"]["state"] == "missing" and info["thorsten"]["ready"] is True


def test_speech_accepts_json_without_content_type(client):
    r = client.post("/v1/audio/speech", content=json.dumps({"input": "Hallo"}))
    assert r.status_code == 200


def test_speech_pcm(client):
    r = client.post("/v1/audio/speech", json={"input": "Hallo Welt", "response_format": "pcm"})
    assert r.status_code == 200 and r.headers["content-type"].startswith("audio/pcm")
    assert len(r.content) % 2 == 0 and abs(len(r.content) / 2 / 22050 - 0.1) < 0.01
    assert max(abs(np.frombuffer(r.content, "<i2"))) > 5000


@needs_ffmpeg
@pytest.mark.parametrize("fmt,ctype", [("mp3", "audio/mpeg"), ("flac", "audio/flac"), ("opus", "audio/ogg")])
def test_speech_ffmpeg_formats(client, fmt, ctype):
    r = client.post("/v1/audio/speech", json={"input": "Dies ist ein längerer Testsatz für den Encoder.", "response_format": fmt})
    assert r.status_code == 200 and r.headers["content-type"].startswith(ctype)
    wav, dur = codec.decode_audio(r.content, target_sr=22050)
    assert abs(dur - 0.46) < 0.1
    assert float(np.abs(wav).max()) > 0.1


@needs_ffmpeg
def test_speech_sample_rate_param(client):
    r = client.post("/v1/audio/speech", json={"input": "Hallo Welt", "sample_rate": 16000})
    wav, sr = sf.read(io.BytesIO(r.content))
    assert sr == 16000 and abs(len(wav) / sr - 0.1) < 0.01 and r.headers["x-audio-sample-rate"] == "16000"


@pytest.mark.parametrize("payload,needle", [
    ({}, "input"),
    ({"input": ""}, "input"),
    ({"input": "   "}, "input"),
    ({"input": 5}, "input"),
    ({"input": "x" * 5001}, "5000"),
    ({"input": "x", "response_format": "ogg"}, "response_format"),
    ({"input": "x", "response_format": 3}, "response_format"),
    ({"input": "x", "speed": 0.1}, "speed"),
    ({"input": "x", "speed": 9}, "speed"),
    ({"input": "x", "speed": "schnell"}, "speed"),
    ({"input": "x", "speed": True}, "speed"),
    ({"input": "x", "pitch": 99}, "pitch"),
    ({"input": "x", "sample_rate": 12}, "sample_rate"),
])
def test_speech_validation_errors(client, payload, needle):
    r = client.post("/v1/audio/speech", json=payload)
    assert r.status_code == 400
    e = err_of(r)
    assert e["type"] == "invalid_request_error" and needle in (e["message"] + str(e.get("param")))


def test_speech_max_length_boundary(client):
    assert client.post("/v1/audio/speech", json={"input": "a" * 5000, "response_format": "pcm"}).status_code == 200


@pytest.mark.parametrize("body", [b"", b"kein json", b"[1,2]", b'"text"'])
def test_speech_bad_bodies(client, body):
    r = client.post("/v1/audio/speech", content=body)
    assert r.status_code == 400 and "Anfrage" in err_of(r)["message"]


def test_speech_body_limit(client):
    r = client.post("/v1/audio/speech", content=b'{"input": "' + b"a" * 100_000 + b'"}')
    assert r.status_code == 413 and err_of(r)["code"] == "request_too_large"


def test_speech_nothing_speakable(client):
    r = client.post("/v1/audio/speech", json={"input": "..."})
    assert r.status_code == 400 and err_of(r)["code"] == "empty_audio"


def test_speech_engine_exception_is_not_leaked(client, synth):
    synth.error = RuntimeError("GEHEIM /pfad/zum/modell.pt")
    r = client.post("/v1/audio/speech", json={"input": "Hallo"})
    assert r.status_code == 500
    e = err_of(r)
    assert e["type"] == "server_error" and "GEHEIM" not in r.text and "modell.pt" not in r.text and "Server-Log" in e["message"]


def test_speech_ffmpeg_missing_gives_503(client, monkeypatch):
    monkeypatch.setattr(codec, "ffmpeg_path", lambda: None)
    r = client.post("/v1/audio/speech", json={"input": "Hallo", "response_format": "mp3"})
    assert r.status_code == 503 and err_of(r)["code"] == "ffmpeg_missing"
    assert client.post("/v1/audio/speech", json={"input": "Hallo", "response_format": "wav"}).status_code == 200


# --------------------------------------------------------------------------- TTS-Stream

def test_speech_stream_chunks(client, synth):
    text = "Erster Satz. Zweiter Satz hier. Dritter."
    with client.stream("POST", "/v1/audio/speech/stream", json={"input": text, "speed": 1.0}) as r:
        assert r.status_code == 200 and r.headers["x-sample-rate"] == "22050"
        assert r.headers["content-type"].startswith("audio/pcm") and r.headers["x-audio-format"] == "pcm_s16le"
        body = b"".join(r.iter_bytes())
    expected = np.concatenate([FakeSynth().synthesize(s) for s in ("Erster Satz", "Zweiter Satz hier", "Dritter")])
    got = np.frombuffer(body, "<i2")
    assert len(got) == len(expected)
    assert np.max(np.abs(got / 32768.0 - expected)) < 1e-3


def test_speech_stream_client_abort_releases_slot(client):
    with client.stream("POST", "/v1/audio/speech/stream", json={"input": "Satz eins. " * 40}) as r:
        assert next(r.iter_bytes())
    for _ in range(40):
        if client.get("/health").json()["pending"] == 0:
            break
        time.sleep(0.05)
    assert client.get("/health").json()["pending"] == 0
    assert client.post("/v1/audio/speech", json={"input": "Hallo"}).status_code == 200


def test_speech_stream_validation_and_empty(client):
    assert client.post("/v1/audio/speech/stream", json={"input": ""}).status_code == 400
    r = client.post("/v1/audio/speech/stream", json={"input": "..."})
    assert r.status_code == 400 and err_of(r)["code"] == "empty_audio"


def test_speech_stream_error_before_headers(client, synth):
    synth.stream_error = RuntimeError("kaputt")
    r = client.post("/v1/audio/speech/stream", json={"input": "Hallo."})
    assert r.status_code == 500 and err_of(r)["type"] == "server_error"


@needs_ffmpeg
def test_speech_stream_sample_rate_param(client):
    r = client.post("/v1/audio/speech/stream", json={"input": "Hallo Welt. Noch ein Satz hier.", "sample_rate": 16000})
    assert r.headers["x-sample-rate"] == "16000"
    n = len(r.content) // 2
    assert abs(n / 16000 - 0.27) < 0.03


# --------------------------------------------------------------------------- STT

def post_file(client, data, name="a.wav", ctype="audio/wav", **form):
    return client.post("/v1/audio/transcriptions", files={"file": (name, data, ctype)}, data=form)


def test_transcribe_json_text_verbose(client, rec):
    wav = make_wav(1.5)
    r = post_file(client, wav)
    assert r.status_code == 200 and r.json() == {"text": "1.5 Sekunden Text"}
    assert rec.calls[-1] == (24000, 16000)
    r = post_file(client, wav, response_format="text")
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/plain") and r.text.strip() == "1.5 Sekunden Text"
    r = post_file(client, wav, response_format="verbose_json")
    j = r.json()
    assert j["task"] == "transcribe" and j["language"] == "de" and j["duration"] == pytest.approx(1.5)
    assert j["words"][0] == {"word": "eins", "start": 0.0, "end": 0.5, "probability": 0.9}
    assert j["segments"][0]["text"] == "eins zwei" and float(r.headers["x-rtf"]) >= 0


def test_transcribe_resamples_stereo_44k(client, rec):
    r = post_file(client, make_wav(2.0, sr=44100, channels=2))
    assert r.status_code == 200
    n, sr = rec.calls[-1]
    assert sr == 16000 and abs(n - 32000) <= 2


def test_transcribe_language_and_model_fields_ignored(client):
    assert post_file(client, make_wav(0.5), language="en", model="whisper-1", prompt="x", temperature="0").status_code == 200


@needs_ffmpeg
@pytest.mark.parametrize("fmt", ["mp3", "flac", "opus"])
def test_transcribe_other_formats(client, rec, fmt):
    data, _ = codec.encode_audio(np.sin(2 * np.pi * 300 * np.arange(22050) / 22050).astype(np.float32) * 0.3, 22050, fmt)
    r = post_file(client, data, name=f"a.{fmt}")
    assert r.status_code == 200, r.text
    assert abs(rec.calls[-1][0] / 16000 - 1.0) < 0.15


@needs_ffmpeg
def test_transcribe_ffmpeg_fallback_container(client, rec, tmp_path):
    """WebM/Opus (Browser-Aufnahme) kann libsndfile nicht lesen -> ffmpeg-Fallback."""
    import subprocess

    src = tmp_path / "in.wav"
    src.write_bytes(make_wav(1.0))
    out = tmp_path / "out.webm"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(src), "-c:a", "libopus", str(out)], check=True)
    r = post_file(client, out.read_bytes(), name="a.webm", ctype="audio/webm")
    assert r.status_code == 200, r.text
    assert abs(rec.calls[-1][0] / 16000 - 1.0) < 0.15


def test_transcribe_errors(client):
    r = client.post("/v1/audio/transcriptions", json={"file": "x"})
    assert r.status_code == 400 and "multipart" in err_of(r)["message"]
    r = client.post("/v1/audio/transcriptions", data={"response_format": "json"}, files={"x": ("a", b"1")})
    assert r.status_code == 400 and err_of(r)["code"] == "missing_file"
    r = post_file(client, make_wav(), response_format="srt")
    assert r.status_code == 400 and err_of(r)["code"] == "invalid_format"
    r = post_file(client, b"")
    assert r.status_code == 400 and "leer" in err_of(r)["message"]
    r = post_file(client, b"das ist keine audiodatei" * 100)
    assert r.status_code == 400 and err_of(r)["code"] == "invalid_audio"
    r = post_file(client, b"#EXTM3U\n#EXT-X-VERSION:3\nfile:///etc/passwd\n", name="x.m3u8")
    assert r.status_code == 400 and err_of(r)["code"] == "invalid_audio"  # Playlists gehen nie an ffmpeg


def test_transcribe_audio_too_long():
    cfg = ServerConfig(max_audio_seconds=2.0)
    with TestClient(create_app(FakeRec(), FakeSynth(), api_key="", config=cfg)) as c:
        assert post_file(c, make_wav(1.9)).status_code == 200
        r = post_file(c, make_wav(3.0))
        assert r.status_code == 413 and err_of(r)["code"] == "audio_too_long" and "Minuten" in err_of(r)["message"]


def test_transcribe_upload_too_large():
    cfg = ServerConfig(max_upload_bytes=20_000)
    with TestClient(create_app(FakeRec(), FakeSynth(), api_key="", config=cfg)) as c:
        r = post_file(c, make_wav(2.0))  # 64 KB
        assert r.status_code == 413 and err_of(r)["code"] == "request_too_large"
        assert post_file(c, make_wav(0.3)).status_code == 200


def test_transcribe_too_large_without_content_length():
    """Chunked-Upload ohne Content-Length wird beim Lesen abgebrochen."""
    cfg = ServerConfig(max_upload_bytes=10_000)
    with TestClient(create_app(FakeRec(), FakeSynth(), api_key="", config=cfg)) as c:
        boundary = "xBOUNDARYx"
        head = (f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="a.wav"\r\n'
                "Content-Type: audio/wav\r\n\r\n").encode()
        tail = f"\r\n--{boundary}--\r\n".encode()

        def gen():
            yield head
            for _ in range(60):
                yield b"\0" * 1024 * 64
            yield tail

        r = c.post("/v1/audio/transcriptions", content=gen(), headers={"content-type": f"multipart/form-data; boundary={boundary}"})
        assert r.status_code == 413 and err_of(r)["code"] == "request_too_large"


def test_transcribe_engine_exception_is_not_leaked(client, rec):
    rec.error = ValueError("INTERN /home/x/model.pt")
    r = post_file(client, make_wav(0.5))
    assert r.status_code == 500 and "INTERN" not in r.text


# --------------------------------------------------------------------------- WebSocket

def drain(ws, until_types=("final",), limit=20):
    out = []
    for _ in range(limit):
        m = ws.receive_json()
        out.append(m)
        if m["type"] in until_types:
            break
    return out


def test_ws_partial_final_and_end(client, rec):
    with client.websocket_connect("/v1/realtime/stt") as ws:
        assert ws.receive_json() == {"type": "ready", "sample_rate": 16000}
        ws.send_text(json.dumps({"sample_rate": 16000}))
        ws.send_bytes(pcm_bytes(0.5))
        m = ws.receive_json()
        assert m["type"] == "partial" and m["text"] == "teil 8000" and m["start"] == 0.0 and m["end"] == pytest.approx(0.5)
        ws.send_bytes(pcm_bytes(0.5))
        m = ws.receive_json()
        assert m["type"] == "final" and m["text"] == "satz 1" and m["end"] == pytest.approx(1.0)
        assert m["words"] == [{"word": "satz", "start": 0.0, "end": 0.4, "probability": 0.9}]
        ws.send_bytes(pcm_bytes(0.25))
        assert ws.receive_json()["type"] == "partial"
        ws.send_text(json.dumps({"type": "end"}))
        m = ws.receive_json()
        assert m["type"] == "final" and m["text"] == "rest"
        with pytest.raises(WebSocketDisconnect) as ei:
            ws.receive_json()
        assert ei.value.code == 1000
    sess = rec.sessions[0]
    assert sess.flushed and sum(n for n, _ in sess.fed) == 20000 and all(sr == 16000 for _, sr in sess.fed)


def test_ws_first_message_binary_and_single_partial_api(synth):
    """Ohne Konfigurationsnachricht gilt 16 kHz; ein feed-Ergebnis darf auch ein einzelnes Partial statt einer Liste sein."""
    rec = FakeRec(mode="single")
    with TestClient(create_app(rec, synth, api_key="")) as c, c.websocket_connect("/v1/realtime/stt") as ws:
        ws.receive_json()
        ws.send_bytes(pcm_bytes(1.0))
        assert ws.receive_json()["type"] == "final"


def test_ws_finalize_only_session(synth):
    rec = FakeRec(mode="finalize_only")
    with TestClient(create_app(rec, synth, api_key="")) as c, c.websocket_connect("/v1/realtime/stt") as ws:
        ws.receive_json()
        ws.send_bytes(pcm_bytes(0.3))
        ws.send_text('{"type": "end"}')
        m = ws.receive_json()
        assert m["type"] == "final" and m["text"] == "nur finalize" and m["words"][0]["word"] == "nur"


def test_ws_resamples_other_rates(client, rec):
    with client.websocket_connect("/v1/realtime/stt") as ws:
        ws.receive_json()
        ws.send_text(json.dumps({"type": "config", "sample_rate": 48000}))
        for _ in range(4):
            ws.send_bytes(pcm_bytes(0.5, sr=48000))
            ws.receive_json()
        ws.send_text('{"type": "end"}')
        drain(ws)
    fed = sum(n for n, _ in rec.sessions[0].fed)
    assert all(sr == 16000 for _, sr in rec.sessions[0].fed)
    assert abs(fed - 32000) < 200  # 2 s @ 16 kHz abzüglich Filterverzögerung


def test_ws_odd_byte_chunks_are_reassembled(client, rec):
    data = pcm_bytes(1.0)
    with client.websocket_connect("/v1/realtime/stt") as ws:
        ws.receive_json()
        ws.send_bytes(data[:8001])
        ws.receive_json()
        ws.send_bytes(data[8001:])
        assert ws.receive_json()["type"] == "final"
    assert sum(n for n, _ in rec.sessions[0].fed) == 16000


def test_ws_bad_control_messages_do_not_kill_session(client):
    with client.websocket_connect("/v1/realtime/stt") as ws:
        ws.receive_json()
        ws.send_text("kein json")
        assert ws.receive_json()["code"] == "invalid_json"
        ws.send_text(json.dumps({"sample_rate": 5}))
        assert ws.receive_json()["code"] == "invalid_sample_rate"
        ws.send_bytes(pcm_bytes(1.0))
        assert ws.receive_json()["type"] == "final"


def test_ws_audio_arriving_during_slow_feed_is_not_lost(synth):
    """Rechnet die Erkennung langsamer als Echtzeit, werden Frames gebündelt – und beim Ende restlos verarbeitet."""
    class SlowSession(FakeSession):
        def feed(self, chunk, sr=16000):
            time.sleep(0.05)
            return super().feed(chunk, sr)

    class SlowRec(FakeRec):
        def stream(self):
            s = SlowSession()
            self.sessions.append(s)
            return s

    rec = SlowRec()
    with TestClient(create_app(rec, synth, api_key="")) as c, c.websocket_connect("/v1/realtime/stt") as ws:
        ws.receive_json()
        for _ in range(40):  # 4 s Audio in 100-ms-Frames, ohne auf Antworten zu warten
            ws.send_bytes(pcm_bytes(0.1))
        ws.send_text('{"type": "end"}')
        msgs = []
        with pytest.raises(WebSocketDisconnect):
            while True:
                msgs.append(ws.receive_json())
    sess = rec.sessions[0]
    assert sum(n for n, _ in sess.fed) == 64000 and len(sess.fed) < 40  # gebündelt, aber vollständig
    assert msgs[-1]["type"] == "final"


def test_ws_client_disconnect_is_clean(client, rec):
    with client.websocket_connect("/v1/realtime/stt") as ws:
        ws.receive_json()
        ws.send_bytes(pcm_bytes(0.5))
        ws.receive_json()
    time.sleep(0.2)
    assert client.get("/health").status_code == 200  # Server lebt weiter


def test_ws_max_session_duration(synth):
    cfg = ServerConfig(max_stream_seconds=1.0)
    with TestClient(create_app(FakeRec(), synth, api_key="", config=cfg)) as c, c.websocket_connect("/v1/realtime/stt") as ws:
        ws.receive_json()
        ws.send_bytes(pcm_bytes(1.5))
        msgs = []
        with pytest.raises(WebSocketDisconnect):
            while True:
                msgs.append(ws.receive_json())
        assert any(m.get("code") == "session_too_long" for m in msgs)


def test_ws_two_sessions_in_parallel(client, rec):
    with client.websocket_connect("/v1/realtime/stt") as a, client.websocket_connect("/v1/realtime/stt") as b:
        a.receive_json(), b.receive_json()
        a.send_bytes(pcm_bytes(0.5)), b.send_bytes(pcm_bytes(1.0))
        assert a.receive_json()["type"] == "partial" and b.receive_json()["type"] == "final"


# --------------------------------------------------------------------------- Authentifizierung

@pytest.fixture
def secured(synth, rec):
    with TestClient(create_app(rec, synth, api_key="geheim123")) as c:
        yield c


def test_auth_http(secured):
    assert secured.get("/health").status_code == 200  # offen (Probes)
    assert secured.get("/health").json()["auth_required"] is True
    assert secured.get("/").status_code == 200 and secured.get("/static/app.js").status_code == 200
    for method, url, kw in (("get", "/v1/models", {}), ("post", "/v1/audio/speech", {"json": {"input": "x"}}),
                            ("post", "/v1/audio/speech/stream", {"json": {"input": "x"}}),
                            ("post", "/v1/audio/transcriptions", {"files": {"file": ("a.wav", make_wav(0.2))}})):
        r = getattr(secured, method)(url, **kw)
        assert r.status_code == 401, url
        e = err_of(r)
        assert e["type"] == "authentication_error" and r.headers["www-authenticate"] == "Bearer"
        r = getattr(secured, method)(url, headers={"Authorization": "Bearer falsch"}, **kw)
        assert r.status_code == 401
        r = getattr(secured, method)(url, headers={"Authorization": "Bearer geheim123"}, **kw)
        assert r.status_code == 200, (url, r.text)


def test_auth_ws(secured):
    with pytest.raises(WebSocketDisconnect):
        with secured.websocket_connect("/v1/realtime/stt"):
            pass
    with pytest.raises(WebSocketDisconnect):
        with secured.websocket_connect("/v1/realtime/stt", subprotocols=["stimme.v1", "bearer.falsch"]):
            pass
    with secured.websocket_connect("/v1/realtime/stt", subprotocols=["stimme.v1", "bearer.geheim123"]) as ws:
        assert ws.accepted_subprotocol == "stimme.v1" and ws.receive_json()["type"] == "ready"
    with secured.websocket_connect("/v1/realtime/stt", headers={"Authorization": "Bearer geheim123"}) as ws:
        assert ws.receive_json()["type"] == "ready"


def test_auth_from_environment(monkeypatch, synth, rec):
    monkeypatch.setenv("STIMME_API_KEY", "envkey")
    with TestClient(create_app(rec, synth)) as c:
        assert c.get("/v1/models").status_code == 401
        assert c.get("/v1/models", headers={"Authorization": "Bearer envkey"}).status_code == 200
    with TestClient(create_app(rec, synth, api_key="")) as c:  # explizit aus
        assert c.get("/v1/models").status_code == 200


# --------------------------------------------------------------------------- CORS

def test_cors_off_by_default(client):
    r = client.get("/health", headers={"Origin": "http://evil.example"})
    assert "access-control-allow-origin" not in r.headers
    r = client.options("/v1/audio/speech", headers={"Origin": "http://evil.example", "Access-Control-Request-Method": "POST"})
    assert "access-control-allow-origin" not in r.headers


def test_cors_option(synth, rec):
    with TestClient(create_app(rec, synth, api_key="", cors_origins=["http://app.example"])) as c:
        r = c.get("/health", headers={"Origin": "http://app.example"})
        assert r.headers["access-control-allow-origin"] == "http://app.example"
        assert "x-rtf" in r.headers["access-control-expose-headers"].lower()
        r = c.options("/v1/audio/speech", headers={"Origin": "http://app.example", "Access-Control-Request-Method": "POST",
                                                    "Access-Control-Request-Headers": "authorization,content-type"})
        assert r.status_code == 200 and r.headers["access-control-allow-origin"] == "http://app.example"
        assert "access-control-allow-origin" not in c.get("/health", headers={"Origin": "http://other.example"}).headers


def test_cors_from_environment(monkeypatch, synth, rec):
    monkeypatch.setenv("STIMME_CORS_ORIGINS", "http://a.example, http://b.example")
    with TestClient(create_app(rec, synth, api_key="")) as c:
        assert c.get("/health", headers={"Origin": "http://b.example"}).headers["access-control-allow-origin"] == "http://b.example"


# --------------------------------------------------------------------------- 503: Gewichte fehlen

class ModelNotFoundError(FileNotFoundError):
    """Gleicher Name wie die echte Klasse (die Engine-Verwaltung erkennt sie am Namen)."""


@pytest.fixture
def missing_app(tmp_path):
    def loader():
        raise ModelNotFoundError("keine Gewichte")

    mgr = eng.EngineManager(model_root=tmp_path, stt_loader=loader, tts_loader=loader)
    with TestClient(create_app(engines=mgr, api_key="")) as c:
        yield c, mgr


def test_missing_weights_health_and_503(missing_app):
    c, _ = missing_app
    h = c.get("/health").json()
    assert h["ready"] is False
    for kind in ("tts", "stt"):
        e = h["engines"][kind]
        assert e["state"] == "missing" and kind in e["message"] and "--demo" in e["message"] and e["hint"]
    r = c.post("/v1/audio/speech", json={"input": "Hallo"})
    e = err_of(r)
    assert r.status_code == 503 and e["type"] == "service_unavailable" and e["code"] == "tts_missing"
    assert "Gewichte" in e["message"] and "models/tts" in e["message"] and e["hint"]
    assert c.post("/v1/audio/speech/stream", json={"input": "Hallo"}).status_code == 503
    r = post_file(c, make_wav(0.5))
    assert r.status_code == 503 and err_of(r)["code"] == "stt_missing" and "models/stt" in err_of(r)["message"]
    # nach dem Laden-Versuch bleibt der Status „fehlt“ (nicht „Fehler“)
    assert c.get("/health").json()["engines"]["tts"]["state"] == "missing"
    # Validierung geht vor Engine: kaputte Eingabe bleibt 400
    assert c.post("/v1/audio/speech", json={"input": ""}).status_code == 400


def test_missing_weights_ws(missing_app):
    c, _ = missing_app
    with c.websocket_connect("/v1/realtime/stt") as ws:
        m = ws.receive_json()
        assert m["type"] == "error" and m["code"] == "stt_missing" and "Gewichte" in m["message"]
        with pytest.raises(WebSocketDisconnect) as ei:
            ws.receive_json()
        assert ei.value.code == 1011


def test_weights_appear_later_are_picked_up(tmp_path, synth):
    (tmp_path / "tts").mkdir()
    calls = []

    def loader():
        calls.append(1)
        if not any((tmp_path / "tts").glob("*.pt")):
            raise ModelNotFoundError("fehlt")
        return synth

    mgr = eng.EngineManager(model_root=tmp_path, tts_loader=loader, stt_loader=lambda: FakeRec())
    with TestClient(create_app(engines=mgr, api_key="")) as c:
        assert c.post("/v1/audio/speech", json={"input": "Hallo"}).status_code == 503
        assert c.post("/v1/audio/speech", json={"input": "Hallo"}).status_code == 503
        assert len(calls) == 1  # unverändertes Verzeichnis: kein erneuter Ladeversuch
        (tmp_path / "tts" / "model.pt").write_bytes(b"x" * 10)
        assert c.get("/health").json()["engines"]["tts"]["state"] == "available"
        assert c.post("/v1/audio/speech", json={"input": "Hallo"}).status_code == 200
        assert c.get("/health").json()["engines"]["tts"]["state"] == "loaded"


def test_loader_crash_is_reported_as_error_without_details(tmp_path):
    def loader():
        raise RuntimeError("GEHEIMER PFAD /x/y")

    mgr = eng.EngineManager(model_root=tmp_path, tts_loader=loader, stt_loader=loader)
    with TestClient(create_app(engines=mgr, api_key="")) as c:
        r = c.post("/v1/audio/speech", json={"input": "Hallo"})
        assert r.status_code == 503 and err_of(r)["code"] == "tts_error" and "GEHEIMER" not in r.text
        assert r.headers["retry-after"]
        assert c.get("/health").json()["engines"]["tts"]["state"] == "error"


def test_busy_returns_429(client, rec):
    mgr = client.app.state.engines
    mgr.max_pending = 1
    with mgr.request_slot():
        r = client.post("/v1/audio/speech", json={"input": "Hallo"})
        assert r.status_code == 429 and err_of(r)["code"] == "server_busy" and r.headers["retry-after"]
        assert post_file(client, make_wav(0.3)).status_code == 429
    assert client.post("/v1/audio/speech", json={"input": "Hallo"}).status_code == 200


# --------------------------------------------------------------------------- Demo-Modus über HTTP

def test_demo_mode_end_to_end():
    with TestClient(create_app(demo=True, api_key="")) as c:
        h = c.get("/health").json()
        assert h["demo"] is True and h["ready"] and h["engines"]["tts"]["state"] == "demo"
        r = c.post("/v1/audio/speech", json={"input": "Das ist ein Demotext."})
        wav, sr = sf.read(io.BytesIO(r.content))
        assert r.status_code == 200 and len(wav) / sr > 1.0
        r = post_file(c, make_wav(2.0, sr=16000))
        assert r.status_code == 200 and r.json()["text"].startswith("Dies ist")
        r = post_file(c, make_wav(2.0, freq=0.0))  # Stille -> kein Text
        assert r.json()["text"] == ""


# --------------------------------------------------------------------------- Echte Klassen (sofern vorhanden), ohne Gewichte

def _importable(mod: str) -> bool:
    try:
        __import__(mod)
        return True
    except ImportError:
        return False


@pytest.mark.skipif(not _importable("stimme.stt.recognizer"), reason="stimme.stt.recognizer fehlt")
def test_real_recognizer_without_weights_gives_clean_503(tmp_path):
    mgr = eng.EngineManager(model_root=tmp_path)
    with TestClient(create_app(engines=mgr, api_key="")) as c:
        r = post_file(c, make_wav(0.5))
        assert r.status_code == 503 and err_of(r)["code"] == "stt_missing"
        assert c.get("/health").json()["engines"]["stt"]["state"] == "missing"
        with c.websocket_connect("/v1/realtime/stt") as ws:
            assert ws.receive_json()["code"] == "stt_missing"


@pytest.mark.skipif(not _importable("stimme.tts.synth"), reason="stimme.tts.synth fehlt")
def test_real_synthesizer_without_weights_gives_clean_503(tmp_path):
    mgr = eng.EngineManager(model_root=tmp_path)
    with TestClient(create_app(engines=mgr, api_key="")) as c:
        r = c.post("/v1/audio/speech", json={"input": "Hallo"})
        assert r.status_code == 503 and err_of(r)["code"] == "tts_missing"


def test_missing_module_is_reported_as_error(tmp_path, monkeypatch):
    """Fehlt das Engine-Modul ganz (Entwicklungsstand), startet der Server trotzdem und meldet es lesbar."""
    def loader():
        raise ImportError("kein Modul", name="stimme.tts.synth")

    mgr = eng.EngineManager(model_root=tmp_path, tts_loader=loader, stt_loader=loader)
    with TestClient(create_app(engines=mgr, api_key="")) as c:
        r = c.post("/v1/audio/speech", json={"input": "Hallo"})
        e = err_of(r)
        assert r.status_code == 503 and e["code"] == "tts_error" and "stimme.tts.synth" in e["message"]


def test_real_recognizer_class_with_fake_model_plumbing():
    """Echte Recognizer-/StreamingSession-Klassen (Fake-Modell aus den STT-Tests): Events-Listen, flush, Segmente, Wörter."""
    helpers = pytest.importorskip("test_stt_inference", reason="STT-Testhelfer nicht verfügbar")
    real, _, _ = helpers.make_rec()
    x, _ = helpers.scene()
    mgr = eng.EngineManager(recognizer=real)
    with TestClient(create_app(engines=mgr, api_key="")) as c:
        wav16 = make_wav_from(x)
        x, _sr = sf.read(io.BytesIO(wav16), dtype="float32")  # exakt dieselben Samples wie der Server nach dem Dekodieren
        r = post_file(c, wav16, response_format="verbose_json")
        j = r.json()
        assert r.status_code == 200 and len(j["segments"]) == 2 and j["words"] and j["segments"][0]["start"] < 1.2
        assert j["text"] == " ".join(s["text"] for s in j["segments"])
        pcm = np.rint(x * 32768).astype("<i2").tobytes()
        with c.websocket_connect("/v1/realtime/stt") as ws:
            assert ws.receive_json()["type"] == "ready"
            for i in range(0, len(pcm), 3200):
                ws.send_bytes(pcm[i:i + 3200])
            ws.send_text('{"type": "end"}')
            msgs = []
            with pytest.raises(WebSocketDisconnect):
                while True:
                    msgs.append(ws.receive_json())
        finals = [m for m in msgs if m["type"] == "final"]
        assert [f["text"] for f in finals] == [s["text"] for s in j["segments"]]  # Streaming == Offline
        assert all(f["words"] and f["start"] < f["end"] for f in finals)
        assert finals[1]["start"] > finals[0]["end"]


@pytest.mark.skipif(not _importable("stimme.tts.synth"), reason="stimme.tts.synth fehlt")
def test_real_synthesizer_class_with_random_weights_plumbing():
    """Echte Synthesizer-Klasse (zufälliges Mini-Akustikmodell + Griffin-Lim): HTTP-Pfad, Streaming == synthesize, Tempo."""
    import torch

    from stimme.tts import model as M
    from stimme.tts import synth as S
    from stimme.tts.vocoder import GriffinLimVocoder

    torch.manual_seed(0)
    am = M.build_acoustic_model(dict(n_symbols=64, d_model=32, n_heads=2, enc_layers=1, dec_layers=1, enc_ff=64, dec_ff=64,
                                      dur_hidden=16, var_hidden=16))
    am.set_stats(np.full(80, -7.0), np.full(80, 2.0), 4.8, 0.25, 1.5, 1.0)
    real = S.Synthesizer.from_components(am, GriffinLimVocoder(n_iter=2), ids_fn=lambda t: [3 + ord(c) % 50 for c in t if c != " "] or [3],
                                         normalize=lambda t: t)
    text = "Hallo Welt. Das ist ein Test, mit Komma! Und noch einer?"
    with TestClient(create_app(synthesizer=real, api_key="")) as c:
        r = c.post("/v1/audio/speech", json={"input": text, "response_format": "pcm"})
        assert r.status_code == 200 and r.headers["x-audio-sample-rate"] == "22050"
        full = np.frombuffer(r.content, "<i2")
        assert len(full) > 22050 and np.abs(full).max() > 1000
        with c.stream("POST", "/v1/audio/speech/stream", json={"input": text}) as rs:
            streamed = np.frombuffer(b"".join(rs.iter_bytes()), "<i2")
        assert len(streamed) == len(full) and np.max(np.abs(streamed.astype(int) - full.astype(int))) <= 2
        fast = c.post("/v1/audio/speech", json={"input": text, "response_format": "pcm", "speed": 2.0}).content
        assert len(fast) / 2 < 0.75 * len(full)
        assert c.post("/v1/audio/speech", json={"input": text, "pitch": 4.0, "response_format": "pcm"}).status_code == 200
        wavr = c.post("/v1/audio/speech", json={"input": text})
        assert sf.read(io.BytesIO(wavr.content))[1] == 22050 and float(wavr.headers["x-rtf"]) > 0


def make_wav_from(x: np.ndarray, sr: int = 16000) -> bytes:
    buf = io.BytesIO()
    sf.write(buf, x, sr, format="WAV", subtype="PCM_16")
    return buf.getvalue()


# --------------------------------------------------------------------------- Engine-Verwaltung

def test_lazy_load_once_under_concurrency():
    calls = []

    def loader():
        calls.append(threading.get_ident())
        time.sleep(0.15)
        return FakeSynth()

    mgr = eng.EngineManager(tts_loader=loader)
    assert not mgr.is_loaded("tts") and calls == []
    results = []
    threads = [threading.Thread(target=lambda: results.append(mgr.get("tts"))) for _ in range(8)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert len(calls) == 1 and len({id(r) for r in results}) == 1 and mgr.is_loaded("tts")


def test_status_states(tmp_path):
    mgr = eng.EngineManager(model_root=tmp_path, tts_loader=lambda: FakeSynth(), stt_loader=lambda: FakeRec())
    st = mgr.status()
    assert st["tts"]["state"] == "missing" and not st["tts"]["ready"]
    (tmp_path / "tts").mkdir()
    (tmp_path / "tts" / "model.pt").write_bytes(b"123")
    st = mgr.status()
    assert st["tts"]["state"] == "available" and st["tts"]["ready"] and st["tts"]["weights"] == [{"name": "model.pt", "bytes": 3}]
    mgr.get("tts")
    assert mgr.status()["tts"]["state"] == "loaded" and "load_seconds" in mgr.status()["tts"]
    demo = eng.EngineManager(demo=True)
    assert demo.status()["stt"]["state"] == "demo" and demo.status()["stt"]["ready"]


def test_inference_lock_serializes_and_self_locking_engines_bypass():
    mgr = eng.EngineManager(tts_loader=lambda: FakeSynth())
    active, peak = [0], [0]
    guard = threading.Lock()

    def work():
        with mgr.inference(FakeSynth()):
            with guard:
                active[0] += 1
                peak[0] = max(peak[0], active[0])
            time.sleep(0.03)
            with guard:
                active[0] -= 1

    ts = [threading.Thread(target=work) for _ in range(6)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    assert peak[0] == 1

    class SelfLocking:
        thread_safe = True

    with mgr.inference(None):  # global gehalten ...
        with mgr.inference(SelfLocking()):  # ... eine selbstsperrende Engine blockiert nicht
            pass


def test_threads_from_environment(monkeypatch):
    import torch

    monkeypatch.delenv("STIMME_THREADS", raising=False)
    assert eng.configured_threads() is None
    for bad in ("abc", "0", "-2", ""):
        monkeypatch.setenv("STIMME_THREADS", bad)
        assert eng.configured_threads() is None
    old = torch.get_num_threads()
    try:
        monkeypatch.setenv("STIMME_THREADS", "2")
        assert eng.configured_threads() == 2 and eng.apply_threads() == 2 and torch.get_num_threads() == 2
    finally:
        torch.set_num_threads(old)


def test_find_weights_ignores_other_files(tmp_path):
    d = tmp_path / "stt"
    d.mkdir()
    (d / "bpe.json").write_text("{}")
    (d / "README.md").write_text("x")
    assert eng.find_weights("stt", tmp_path) == []
    (d / "model.pt").write_bytes(b"1")
    assert [w[0] for w in eng.find_weights("stt", tmp_path)] == ["model.pt"]


# --------------------------------------------------------------------------- Demo-Engines

def test_demo_synth_scales_with_text_and_speed():
    s = eng.DemoSynthesizer()
    short = s.synthesize("Hallo.")
    long = s.synthesize("Hallo. " * 5 + "Dies ist ein deutlich längerer Satz mit vielen Wörtern.")
    assert len(long) > 3 * len(short) > 0
    assert s.synthesize("Dies ist ein Satz.", speed=2.0).size < 0.7 * s.synthesize("Dies ist ein Satz.", speed=1.0).size
    assert np.array_equal(s.synthesize("Hallo Welt"), s.synthesize("Hallo Welt"))  # deterministisch
    a, b = s.synthesize("Hallo Welt", pitch_shift=0.0), s.synthesize("Hallo Welt", pitch_shift=6.0)
    assert not np.allclose(a[:2000], b[:2000]) and float(np.abs(a).max()) <= 1.0
    assert [len(c) > 0 for c in s.stream("Eins. Zwei. Drei!")] == [True, True, True]
    assert s.synthesize("").size == 0 and s.sr == 22050


def test_demo_recognizer_offline_and_streaming():
    r = eng.DemoRecognizer()
    speech = np.tile(np.sin(2 * np.pi * 200 * np.arange(1600) / 16000), 20).astype(np.float32) * 0.3  # 2 s
    res = r.transcribe(speech, 16000)
    assert len(res.words) == 5 and res.duration_s == pytest.approx(2.0) and res.text.startswith("Dies ist")
    assert r.transcribe(np.zeros(16000, np.float32), 16000).text == ""
    sess = r.stream()
    events = []
    for _ in range(30):
        events += sess.feed(speech[:800], 16000)
    events += sess.feed(np.zeros(16000, np.float32), 16000)
    kinds = [e.is_final for e in events]
    assert kinds.count(True) == 1 and kinds[-1] is True and events[0].text
    assert all(len(events[i].text) <= len(events[i + 1].text) for i in range(len(events) - 2))
    assert sess.finalize().text == events[-1].text


# --------------------------------------------------------------------------- AudioWorklet (Resampler der Oberfläche) in Node

_WORKLET_RUNNER = r"""
const fs = require('fs'), vm = require('vm');
const [path, srStr, freqStr] = process.argv.slice(1);
const SR = Number(srStr), F = Number(freqStr), out = [];
global.sampleRate = SR;
global.AudioWorkletProcessor = class { constructor() { this.port = { postMessage: (m) => { if (m.type === 'pcm') out.push(Buffer.from(m.buffer)); } }; } };
let Cls; global.registerProcessor = (n, c) => { Cls = c; };
vm.runInThisContext(fs.readFileSync(path, 'utf8'));
const p = new Cls({ processorOptions: { targetRate: 16000 } });
const n = SR * 2;
for (let i = 0; i < n; i += 128) {
  const q = new Float32Array(128);
  for (let j = 0; j < 128; j++) q[j] = 0.5 * Math.sin(2 * Math.PI * F * (i + j) / SR);
  p.process([[q]], [[]], {});
}
p.flush();
process.stdout.write(Buffer.concat(out));
"""


@pytest.mark.skipif(__import__("shutil").which("node") is None, reason="node nicht installiert")
@pytest.mark.parametrize("sr", [48000, 44100, 16000])
def test_worklet_resamples_to_16k_without_aliasing(sr, tmp_path):
    import subprocess

    from stimme.server.app import STATIC_DIR

    def run_tone(freq):
        r = subprocess.run(["node", "-e", _WORKLET_RUNNER, "--", str(STATIC_DIR / "worklet.js"), str(sr), str(freq)], capture_output=True, timeout=60)
        assert r.returncode == 0, r.stderr.decode()
        return np.frombuffer(r.stdout, "<i2").astype(np.float64) / 32768

    y = run_tone(440)
    assert abs(len(y) - 32000) < 1200  # 2 s, minus Filterverzögerung am Ende
    seg = y[2000:2000 + 8192]
    spec = np.abs(np.fft.rfft(seg * np.hanning(len(seg))))
    assert abs(np.argmax(spec) * 16000 / len(seg) - 440) < 5
    assert 0.47 < np.abs(y[2000:-2000]).max() < 0.53  # Pegel bleibt erhalten (0,5)
    if sr > 16000:
        alias = run_tone(12000 if sr == 48000 else 11000)  # oberhalb der neuen Nyquist-Frequenz: muss verschwinden
        assert np.abs(alias[2000:-2000]).max() < 0.02


# --------------------------------------------------------------------------- Audio-Codec

def test_codec_wav_and_pcm_without_ffmpeg(monkeypatch):
    monkeypatch.setattr(codec, "ffmpeg_path", lambda: None)
    x = (0.5 * np.sin(2 * np.pi * 440 * np.arange(22050) / 22050)).astype(np.float32)
    data, ctype = codec.encode_audio(x, 22050, "wav")
    assert ctype == "audio/wav"
    y, sr = sf.read(io.BytesIO(data), dtype="float32")
    assert sr == 22050 and np.max(np.abs(x - y)) < 1e-3
    raw, _ = codec.encode_audio(x, 22050, "pcm")
    assert len(raw) == 2 * len(x)
    with pytest.raises(codec.FFmpegMissing):
        codec.encode_audio(x, 22050, "mp3")
    with pytest.raises(codec.CodecError):
        codec.encode_audio(x, 22050, "aac")


def test_codec_clips_and_handles_nan():
    p = codec.to_pcm16(np.array([2.0, -2.0, np.nan, 0.5], np.float32))
    assert p.tolist() == [32767, -32768, 0, 16384]


@needs_ffmpeg
@pytest.mark.parametrize("fmt", ["mp3", "opus", "flac"])
def test_codec_roundtrip_ffmpeg(fmt):
    x = (0.4 * np.sin(2 * np.pi * 440 * np.arange(22050 * 2) / 22050)).astype(np.float32)
    data, _ = codec.encode_audio(x, 22050, fmt)
    assert len(data) > 500
    y, dur = codec.decode_audio(data, target_sr=22050)
    assert abs(dur - 2.0) < 0.15
    spec = np.abs(np.fft.rfft(y[:8192] * np.hanning(8192)))
    assert abs(np.argmax(spec) * 22050 / 8192 - 440) < 20


def test_codec_decode_limits_and_garbage():
    wav = make_wav(3.0)
    y, dur = codec.decode_audio(wav, target_sr=16000, max_seconds=5)
    assert abs(len(y) - 48000) <= 1 and dur == pytest.approx(3.0)
    with pytest.raises(codec.AudioTooLong) as ei:
        codec.decode_audio(wav, max_seconds=2)
    assert ei.value.limit == 2 and "zu lang" in str(ei.value)
    with pytest.raises(codec.AudioDecodeError):
        codec.decode_audio(b"")
    with pytest.raises(codec.AudioDecodeError):
        codec.decode_audio(b"nur text " * 50)
    with pytest.raises(codec.AudioDecodeError):
        codec.decode_audio(make_wav(0.0))


def test_stream_resampler_matches_offline():
    rng = np.random.default_rng(1)
    for sr in (48000, 44100, 8000):
        x = (0.4 * np.sin(2 * np.pi * 440 * np.arange(sr * 2) / sr) + 0.2 * np.sin(2 * np.pi * 1500 * np.arange(sr * 2) / sr)).astype(np.float32)
        full = codec.resample(x, sr, 16000)
        rs = codec.StreamResampler(sr, 16000)
        parts, i = [], 0
        while i < len(x):
            n = int(rng.integers(50, 4000))
            parts.append(rs.process(x[i:i + n]))
            i += n
        out = np.concatenate(parts)
        m = min(len(out), len(full))
        assert len(full) - len(out) < 100 and np.max(np.abs(out[:m] - full[:m])) < 1e-4
