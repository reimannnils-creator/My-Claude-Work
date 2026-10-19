"""CLI-Tests: in-process (schnell) und per Subprozess (Entry-Point, serve, Exit-Codes)."""
from __future__ import annotations

import io
import json
import os
import signal
import socket
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

import numpy as np
import pytest
import soundfile as sf

from stimme import cli
from stimme.server import audio_codec as codec
from stimme.server import engines

PY = sys.executable
ENV = {**os.environ, "OMP_NUM_THREADS": "1", "PYTHONIOENCODING": "utf-8"}
needs_ffmpeg = pytest.mark.skipif(codec.ffmpeg_path() is None, reason="ffmpeg nicht installiert")


def run(*args, input=None, env=None, timeout=120):
    return subprocess.run([PY, "-m", "stimme.cli", *args], capture_output=True, input=input, env=env or ENV, timeout=timeout)


def tone_wav(path: Path, seconds=2.0, sr=16000, amp=0.3) -> Path:
    t = np.arange(int(seconds * sr)) / sr
    sf.write(str(path), (amp * np.sin(2 * np.pi * 220 * t)).astype(np.float32), sr, subtype="PCM_16")
    return path


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class ModelNotFoundError(FileNotFoundError):
    pass


# --------------------------------------------------------------------------- Allgemeines

def test_help_and_version_german():
    r = run("--help")
    out = r.stdout.decode()
    assert r.returncode == 0 and "Verwendung:" in out and "BEFEHL" in out and "tts" in out and "Exit-Codes" in out
    assert "usage:" not in out and "options:" not in out
    r = run("--version")
    assert r.returncode == 0 and r.stdout.decode().startswith("stimme 0.1.0")
    for sub in ("tts", "stt", "serve", "info"):
        r = run(sub, "--help")
        assert r.returncode == 0 and "Verwendung:" in r.stdout.decode(), sub


def test_console_script_entry_point():
    exe = Path(PY).parent / "stimme"
    if not exe.exists():
        pytest.skip("Entry-Point 'stimme' nicht installiert")
    r = subprocess.run([str(exe), "--version"], capture_output=True, env=ENV, timeout=60)
    assert r.returncode == 0 and b"stimme" in r.stdout


def test_usage_errors_exit_2(capsys):
    assert cli.main([]) == 2
    for argv in (["bogus"], ["tts"], ["tts", "x", "--speed", "abc"], ["tts", "x", "--format", "ogg"], ["stt"], ["serve", "--port", "x"]):
        assert cli.main(argv) == 2, argv
    err = capsys.readouterr().err
    assert "Fehler:" in err and "Traceback" not in err
    assert "Folgende Argumente fehlen" in err or "Ungültige" in err


# --------------------------------------------------------------------------- info

def test_info_text_without_weights(monkeypatch, tmp_path, capsys):
    monkeypatch.setattr("stimme.config.MODELS", tmp_path)
    assert cli.main(["info"]) == 0
    out = capsys.readouterr().out
    for needle in ("Stimme 0.1.0", "Pfade", "Gewichte", "FEHLT", "Merkmale", "Threads", "ffmpeg", "STIMME_DATA", "PyTorch"):
        assert needle in out, needle


def test_info_json_with_weights(monkeypatch, tmp_path, capsys):
    (tmp_path / "tts").mkdir()
    (tmp_path / "tts" / "model.pt").write_bytes(b"x" * 2048)
    monkeypatch.setattr("stimme.config.MODELS", tmp_path)
    monkeypatch.setenv("STIMME_THREADS", "3")
    monkeypatch.setenv("STIMME_API_KEY", "geheim")
    assert cli.main(["info", "--json"]) == 0
    info = json.loads(capsys.readouterr().out)
    assert info["version"] == "0.1.0" and info["weights"]["tts"]["present"] and info["weights"]["tts"]["files"] == [{"name": "model.pt", "bytes": 2048}]
    assert info["weights"]["stt"]["present"] is False and info["threads"]["STIMME_THREADS"] == 3
    assert info["api_key_set"] is True and "geheim" not in json.dumps(info)  # Schlüssel nie ausgeben
    assert isinstance(info["cpu"]["features"], list) and info["cpu"]["cores"] >= 1


def test_info_text_shows_weight_sizes(monkeypatch, tmp_path, capsys):
    (tmp_path / "stt").mkdir()
    (tmp_path / "stt" / "model.pt").write_bytes(b"x" * (3 * 1024 * 1024))
    monkeypatch.setattr("stimme.config.MODELS", tmp_path)
    cli.main(["info"])
    out = capsys.readouterr().out
    assert "vorhanden" in out and "model.pt" in out and "3,0 MB" in out


# --------------------------------------------------------------------------- tts

def test_tts_demo_wav(tmp_path, capsys):
    out = tmp_path / "gruss.wav"
    assert cli.main(["tts", "--demo", "Guten Morgen! Wie geht es dir?", "-o", str(out)]) == 0
    wav, sr = sf.read(str(out))
    assert sr == 22050 and len(wav) / sr > 1.0
    err = capsys.readouterr().err
    assert "Gespeichert" in err and "Echtzeitfaktor" in err


def test_tts_speed_and_pitch_options(tmp_path):
    a, b = tmp_path / "a.wav", tmp_path / "b.wav"
    assert cli.main(["tts", "--demo", "-q", "Das ist ein Satz.", "-o", str(a)]) == 0
    assert cli.main(["tts", "--demo", "-q", "Das ist ein Satz.", "-o", str(b), "--speed", "2", "--pitch", "3"]) == 0
    assert sf.info(str(b)).frames < 0.7 * sf.info(str(a)).frames


@needs_ffmpeg
@pytest.mark.parametrize("name,fmt", [("a.mp3", None), ("a.flac", None), ("a.opus", None), ("a.bin", "mp3"), ("a.pcm", None)])
def test_tts_formats(tmp_path, name, fmt):
    out = tmp_path / name
    argv = ["tts", "--demo", "-q", "Hallo Welt. Noch ein Satz.", "-o", str(out)] + (["--format", fmt] if fmt else [])
    assert cli.main(argv) == 0
    data = out.read_bytes()
    if name.endswith(".pcm"):
        assert len(data) > 10000 and len(data) % 2 == 0
    else:
        wav, dur = codec.decode_audio(data, target_sr=22050)
        assert dur > 0.8


def test_tts_default_output_name_and_creates_dirs(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    assert cli.main(["tts", "--demo", "-q", "Hallo"]) == 0
    assert (tmp_path / "stimme.wav").exists()
    assert cli.main(["tts", "--demo", "-q", "Hallo", "-o", str(tmp_path / "neu" / "ordner" / "x.wav")]) == 0


def test_tts_text_from_file_and_stdin(tmp_path, monkeypatch):
    txt = tmp_path / "t.txt"
    txt.write_text("Text aus einer Datei. Mit zwei Sätzen.", encoding="utf-8")
    out = tmp_path / "f.wav"
    assert cli.main(["tts", "--demo", "-q", "--file", str(txt), "-o", str(out)]) == 0 and out.exists()
    monkeypatch.setattr("sys.stdin", io.StringIO("Text von der Standardeingabe."))
    out2 = tmp_path / "s.wav"
    assert cli.main(["tts", "--demo", "-q", "-", "-o", str(out2)]) == 0 and out2.exists()
    assert cli.main(["tts", "--demo", "-q", "--file", str(tmp_path / "gibtsnicht.txt")]) == 4


def test_tts_stdout_binary():
    r = run("tts", "--demo", "-q", "Hallo Welt", "-o", "-")
    assert r.returncode == 0 and r.stdout[:4] == b"RIFF" and len(r.stdout) > 5000


def test_tts_bad_input(tmp_path, capsys):
    assert cli.main(["tts", "--demo", "   ", "-o", str(tmp_path / "x.wav")]) == 2
    assert cli.main(["tts", "--demo", "x", "--speed", "3"]) == 2
    assert cli.main(["tts", "--demo", "...", "-o", str(tmp_path / "x.wav")]) == 4
    assert not (tmp_path / "x.wav").exists()
    assert "Traceback" not in capsys.readouterr().err


def test_tts_missing_weights_exit_3(monkeypatch, tmp_path, capsys):
    def boom(*a, **k):
        raise ModelNotFoundError("keine Gewichte")

    monkeypatch.setattr(engines, "load_synthesizer", boom)
    assert cli.main(["tts", "Hallo", "-o", str(tmp_path / "x.wav")]) == 3
    err = capsys.readouterr().err
    assert "Gewichte" in err and "models/tts" in err and "Traceback" not in err
    assert "Detail: keine Gewichte" in err  # Originalmeldung der Engine bleibt sichtbar (lokale Bedienung)
    assert not (tmp_path / "x.wav").exists()


def test_tts_unexpected_error_hides_traceback_unless_debug(monkeypatch, tmp_path, capsys):
    class Broken:
        sr = 22050

        def synthesize(self, *a, **k):
            raise RuntimeError("kaputtes Modell")

    monkeypatch.setattr(engines, "load_synthesizer", lambda *a, **k: Broken())
    assert cli.main(["tts", "Hallo", "-o", str(tmp_path / "x.wav")]) == 1
    err = capsys.readouterr().err
    assert "kaputtes Modell" in err and "Traceback" not in err
    with pytest.raises(RuntimeError):
        cli.main(["--debug", "tts", "Hallo", "-o", str(tmp_path / "x.wav")])
    with pytest.raises(RuntimeError):
        cli.main(["tts", "Hallo", "-o", str(tmp_path / "x.wav"), "--debug"])  # --debug auch hinter dem Befehl


def test_tts_real_class_without_weights_subprocess(tmp_path):
    env = {**ENV, "STIMME_MODELS": str(tmp_path)}
    r = run("tts", "Hallo", "-o", str(tmp_path / "x.wav"), env=env)
    try:
        import stimme.tts.synth  # noqa: F401

        expected = 3
    except ImportError:
        expected = 1
    assert r.returncode == expected, r.stderr.decode()
    err = r.stderr.decode()
    assert err.startswith("Fehler:") and "Traceback" not in err


# --------------------------------------------------------------------------- stt

def test_stt_demo_text_json_timestamps(tmp_path, capsys):
    f = tone_wav(tmp_path / "a.wav", 2.0)
    assert cli.main(["stt", "--demo", "-q", str(f)]) == 0
    assert capsys.readouterr().out.strip().startswith("Dies ist ein")
    assert cli.main(["stt", "--demo", "-q", "--json", str(f)]) == 0
    j = json.loads(capsys.readouterr().out)
    assert j["file"] == str(f) and j["duration"] == pytest.approx(2.0) and j["text"] and j["words"][0] == {"word": "Dies", "start": 0.0, "end": 0.35, "probability": 0.5}
    assert cli.main(["stt", "--demo", "-q", "--timestamps", str(f)]) == 0
    lines = capsys.readouterr().out.strip().splitlines()
    assert lines[0] == "[00:00,00 – 00:00,35] Dies" and len(lines) == 5


def test_stt_multiple_files_and_stdin(tmp_path, capsys):
    a, b = tone_wav(tmp_path / "a.wav", 1.0), tone_wav(tmp_path / "b.wav", 2.0)
    assert cli.main(["stt", "--demo", "-q", str(a), str(b)]) == 0
    out = capsys.readouterr().out
    assert f"== {a} ==" in out and f"== {b} ==" in out
    assert cli.main(["stt", "--demo", "-q", "--json", str(a), str(b)]) == 0
    assert len(json.loads(capsys.readouterr().out)) == 2
    r = subprocess.run([PY, "-m", "stimme.cli", "stt", "--demo", "-q", "-"], input=a.read_bytes(), capture_output=True, env=ENV, timeout=60)
    assert r.returncode == 0 and r.stdout.decode().strip()


def test_stt_input_errors_exit_4(tmp_path, capsys):
    assert cli.main(["stt", "--demo", str(tmp_path / "nope.wav")]) == 4
    bad = tmp_path / "bad.wav"
    bad.write_bytes(b"das ist kein audio" * 20)
    assert cli.main(["stt", "--demo", str(bad)]) == 4
    empty = tmp_path / "empty.wav"
    empty.write_bytes(b"")
    assert cli.main(["stt", "--demo", str(empty)]) == 4
    err = capsys.readouterr().err
    assert "nicht gefunden" in err and "Traceback" not in err


def test_stt_missing_weights_exit_3(monkeypatch, tmp_path, capsys):
    def boom(*a, **k):
        raise ModelNotFoundError("keine Gewichte")

    monkeypatch.setattr(engines, "load_recognizer", boom)
    f = tone_wav(tmp_path / "a.wav")
    assert cli.main(["stt", str(f)]) == 3
    err = capsys.readouterr().err
    assert "Gewichte" in err and "models/stt" in err and "Traceback" not in err


def test_stt_options_reach_the_loader(monkeypatch, tmp_path):
    seen = {}

    class R:
        def transcribe(self, wav, sr):
            return type("T", (), {"text": "ok", "words": []})()

    def fake_load(model_dir, use_lm=True):
        seen.update(model_dir=model_dir, use_lm=use_lm)
        return R()

    monkeypatch.setattr(engines, "load_recognizer", fake_load)
    f = tone_wav(tmp_path / "a.wav")
    assert cli.main(["stt", "-q", "--no-lm", "--model-dir", str(tmp_path), str(f)]) == 0
    assert seen == {"model_dir": tmp_path, "use_lm": False}


def test_stt_real_class_without_weights_subprocess(tmp_path):
    f = tone_wav(tmp_path / "a.wav")
    r = run("stt", str(f), env={**ENV, "STIMME_MODELS": str(tmp_path)})
    assert r.returncode == 3, r.stderr.decode()
    err = r.stderr.decode()
    assert err.startswith("Fehler:") and "Gewichte" in err and "Traceback" not in err


# --------------------------------------------------------------------------- serve

def test_serve_argument_errors():
    assert cli.main(["serve", "--port", "0"]) == 2
    assert cli.main(["serve", "--threads", "0"]) == 2


def _wait_health(port: int, timeout=30.0) -> dict:
    t0 = time.time()
    while time.time() - t0 < timeout:
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{port}/health", timeout=2) as r:
                return json.loads(r.read())
        except OSError:
            time.sleep(0.2)
    raise AssertionError("Server wurde nicht erreichbar")


def test_serve_demo_subprocess():
    port = free_port()
    proc = subprocess.Popen([PY, "-m", "stimme.cli", "serve", "--demo", "--port", str(port), "--log-level", "warning"],
                            env={**ENV, "STIMME_API_KEY": ""}, stderr=subprocess.PIPE, stdout=subprocess.PIPE)
    try:
        h = _wait_health(port)
        assert h["demo"] is True and h["ready"] is True
        html = urllib.request.urlopen(f"http://127.0.0.1:{port}/", timeout=5).read().decode()
        assert "Stimme" in html
        req = urllib.request.Request(f"http://127.0.0.1:{port}/v1/audio/speech", data=json.dumps({"input": "Hallo Welt"}).encode(),
                                     headers={"Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=10) as r:
            assert r.read()[:4] == b"RIFF" and r.headers["X-Audio-Sample-Rate"] == "22050"
    finally:
        proc.send_signal(signal.SIGINT)
        try:
            proc.wait(timeout=15)
        except subprocess.TimeoutExpired:
            proc.kill()
    err = proc.stderr.read().decode()
    assert "Stimme-Server (Demo-Modus" in err and f"http://127.0.0.1:{port}" in err
    assert proc.returncode in (0, 130, -2), err


def test_serve_without_weights_starts_and_reports_missing(tmp_path):
    """Der Server muss ohne Gewichte starten (Fehlerzustand statt Absturz)."""
    port = free_port()
    proc = subprocess.Popen([PY, "-m", "stimme.cli", "serve", "--port", str(port), "--log-level", "warning"],
                            env={**ENV, "STIMME_MODELS": str(tmp_path), "STIMME_API_KEY": ""}, stderr=subprocess.PIPE, stdout=subprocess.PIPE)
    try:
        h = _wait_health(port)
        assert h["ready"] is False and h["engines"]["stt"]["state"] == "missing"
        req = urllib.request.Request(f"http://127.0.0.1:{port}/v1/audio/speech", data=b'{"input": "Hallo"}')
        with pytest.raises(urllib.error.HTTPError) as ei:
            urllib.request.urlopen(req, timeout=10)
        assert ei.value.code == 503
        body = json.loads(ei.value.read())
        assert "error" in body and "Traceback" not in json.dumps(body)
    finally:
        proc.send_signal(signal.SIGINT)
        try:
            proc.wait(timeout=15)
        except subprocess.TimeoutExpired:
            proc.kill()


def test_serve_port_in_use_is_readable_error():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        s.listen(1)
        port = s.getsockname()[1]
        r = run("serve", "--demo", "--port", str(port), "--log-level", "error", timeout=60)
    assert r.returncode != 0
    assert b"Traceback" not in r.stderr
