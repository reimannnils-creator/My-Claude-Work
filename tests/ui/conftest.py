"""Fixtures für die Browser-Tests (Playwright + vorinstalliertes Chromium). Laufen nur mit ``pytest -m ui``.

Chromium wird NICHT heruntergeladen: ``PLAYWRIGHT_BROWSERS_PATH`` (/opt/pw-browsers) liefert es; bei
Versionskonflikt wird eine ``chrome``-Binärdatei unter /opt/pw-browsers gesucht.
"""
from __future__ import annotations

import glob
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

from stimme import config as stimme_config

PY = sys.executable
PREVIEW_DIR = Path(os.environ.get("STIMME_DATA", stimme_config.DATA)) / "preview" / "ui"


def pytest_configure(config):
    config.addinivalue_line("markers", "ui: Browser-End-to-End-Tests (Playwright/Chromium); nur mit `pytest -m ui` oder `pytest tests/ui`")


def pytest_collection_modifyitems(config, items):
    """Ohne ausdrückliche Anforderung bleiben die (langsameren) UI-Tests draußen, damit der normale Lauf schnell bleibt."""
    if "ui" in (config.getoption("markexpr", "") or "") or os.environ.get("STIMME_UI_TESTS"):
        return
    if any(str(a).replace("\\", "/").rstrip("/").endswith(("tests/ui", "test_ui.py")) or "tests/ui/" in str(a) for a in config.args):
        return
    deselected = [i for i in items if i.get_closest_marker("ui")]
    if deselected:
        config.hook.pytest_deselected(items=deselected)
        items[:] = [i for i in items if i not in deselected]


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def start_server(extra_env: dict[str, str], *args: str) -> tuple[subprocess.Popen, str]:
    port = free_port()
    env = {**os.environ, "OMP_NUM_THREADS": "1", "STIMME_API_KEY": "", **extra_env}
    proc = subprocess.Popen([PY, "-m", "stimme.cli", "serve", "--port", str(port), "--log-level", "warning", *args],
                            env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    base = f"http://127.0.0.1:{port}"
    t0 = time.time()
    while time.time() - t0 < 40:
        try:
            urllib.request.urlopen(base + "/health", timeout=2).read()
            return proc, base
        except OSError:
            if proc.poll() is not None:
                raise RuntimeError("Server ist beendet worden") from None
            time.sleep(0.2)
    proc.kill()
    raise RuntimeError("Server wurde nicht erreichbar")


def stop_server(proc: subprocess.Popen) -> None:
    proc.send_signal(signal.SIGINT)
    try:
        proc.wait(timeout=10)
    except subprocess.TimeoutExpired:
        proc.kill()


@pytest.fixture(scope="session")
def demo_server():
    proc, base = start_server({}, "--demo")
    yield base
    stop_server(proc)


@pytest.fixture(scope="session")
def empty_server(tmp_path_factory):
    """Ohne Demo und ohne Gewichte: Fehlerzustände der Oberfläche."""
    proc, base = start_server({"STIMME_MODELS": str(tmp_path_factory.mktemp("leere_modelle"))})
    yield base
    stop_server(proc)


@pytest.fixture(scope="session")
def keyed_server():
    proc, base = start_server({"STIMME_API_KEY": "s3cret-schluessel"}, "--demo")
    yield base
    stop_server(proc)


@pytest.fixture(scope="session")
def fake_mic_wav(tmp_path_factory) -> Path:
    """Sprachähnliches Demo-Signal mit Pausen (48 kHz), wird als Mikrofoneingang eingespeist."""
    from stimme.server.audio_codec import resample
    from stimme.server.engines import DemoSynthesizer

    s = DemoSynthesizer()
    parts = []
    for t in ("Guten Morgen liebe Zuhörer.", "Heute testen wir die Spracherkennung im Browser.", "Das ist der dritte Satz."):
        parts += [s.synthesize(t), np.zeros(int(22050 * 1.0), np.float32)]
    path = tmp_path_factory.mktemp("mic") / "fake_mic.wav"
    sf.write(str(path), resample(np.concatenate(parts), 22050, 48000), 48000, subtype="PCM_16")
    return path


def _chromium_args(fake_mic_wav: Path) -> list[str]:
    return ["--autoplay-policy=no-user-gesture-required", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream",
            f"--use-file-for-fake-audio-capture={fake_mic_wav}"]


@pytest.fixture(scope="session")
def browser(fake_mic_wav):
    sync_api = pytest.importorskip("playwright.sync_api")
    pw = sync_api.sync_playwright().start()
    args = _chromium_args(fake_mic_wav)
    try:
        try:
            b = pw.chromium.launch(headless=True, args=args)
        except Exception:
            cands = sorted(glob.glob(os.path.join(os.environ.get("PLAYWRIGHT_BROWSERS_PATH", "/opt/pw-browsers"), "chromium*", "chrome-linux*", "*")))
            exe = next((c for c in cands if os.path.basename(c) in ("chrome", "headless_shell")), None)
            if exe is None:
                pytest.skip("Chromium nicht startbar (kein Browser unter PLAYWRIGHT_BROWSERS_PATH)")
            b = pw.chromium.launch(headless=True, executable_path=exe, args=args)
    except Exception as exc:  # noqa: BLE001
        pw.stop()
        pytest.skip(f"Chromium nicht startbar: {exc}")
    yield b
    b.close()
    pw.stop()


class Session:
    """Eine Browserseite samt gesammelten Konsolenfehlern und Netzwerkzielen."""

    def __init__(self, ctx, page):
        self.ctx, self.page = ctx, page
        self.errors: list[str] = []
        self.requests: list[str] = []
        page.on("console", lambda m: self.errors.append(f"console.{m.type}: {m.text}") if m.type in ("error", "assert") else None)
        page.on("pageerror", lambda e: self.errors.append(f"pageerror: {e}"))
        page.on("request", lambda r: self.requests.append(r.url))

    def open(self, base: str, path: str = "/") -> "Session":
        self.page.goto(base + path)
        self.page.wait_for_selector("html[data-ready=true]")
        return self

    def text(self, testid: str) -> str:
        return self.page.inner_text(f"[data-testid={testid}]")

    def tid(self, testid: str):
        return self.page.locator(f"[data-testid={testid}]")


@pytest.fixture
def make_session(browser):
    contexts = []

    def make(*, scheme: str = "light", width: int = 1280, height: int = 860, permissions=("microphone",), dpr: float = 1.0, **kw) -> Session:
        ctx = browser.new_context(viewport={"width": width, "height": height}, color_scheme=scheme, permissions=list(permissions),
                                  device_scale_factor=dpr, locale="de-DE", accept_downloads=True, **kw)
        contexts.append(ctx)
        return Session(ctx, ctx.new_page())

    yield make
    for c in contexts:
        c.close()
