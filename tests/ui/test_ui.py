"""Browser-End-to-End-Tests der Web-Oberfläche (Headless-Chromium, Server im Demo-Modus). Start: ``pytest -m ui``.

Das Mikrofon kommt aus einer Datei (--use-file-for-fake-audio-capture); der Demo-Recognizer macht daraus Platzhaltertext.
Screenshots landen in $STIMME_DATA/preview/ui/.
"""
from __future__ import annotations

import base64
import io
import wave

import numpy as np
import pytest
import soundfile as sf

pytest.importorskip("playwright.sync_api")
from playwright.sync_api import expect  # noqa: E402

import os  # noqa: E402
from pathlib import Path  # noqa: E402

from stimme import config  # noqa: E402

PREVIEW_DIR = Path(os.environ.get("STIMME_DATA", config.DATA)) / "preview" / "ui"

pytestmark = pytest.mark.ui

ACTION_TIMEOUT = 20_000

TESTIDS = [
    "status-bar", "status-tts", "status-stt", "tab-speak", "tab-listen", "panel-speak", "panel-listen", "tts-text", "tts-count",
    "voice", "example-1", "example-2", "example-3", "example-4", "example-5", "speed", "speed-value", "pitch", "pitch-value", "speak-button",
    "stop-button", "replay-button", "download-button", "tts-status", "tts-metrics", "metric-duration", "metric-rtf", "metric-latency",
    "waveform", "spectrogram", "mic-button", "mic-status", "level-meter", "timestamps-toggle", "copy-button", "clear-button",
    "transcript", "final-list", "live-partial", "dropzone", "file-input", "upload-status", "theme-toggle", "error-banner",
]


def wav_bytes(seconds=2.0, sr=16000, amp=0.3) -> bytes:
    t = np.arange(int(seconds * sr)) / sr
    buf = io.BytesIO()
    sf.write(buf, (amp * np.sin(2 * np.pi * 220 * t)).astype(np.float32), sr, format="WAV", subtype="PCM_16")
    return buf.getvalue()


def set_range(page, testid: str, value: float) -> None:
    page.eval_on_selector(f"[data-testid={testid}]", "(e, v) => { e.value = v; e.dispatchEvent(new Event('input', {bubbles: true})); }", value)


def speak(s, text: str | None = None) -> None:
    if text is not None:
        s.tid("tts-text").fill(text)
    s.tid("speak-button").click()


def seconds_of(metric_text: str) -> float:
    return float(metric_text.replace("s", "").replace(",", ".").strip())


def canvas_colors(page, testid: str) -> int:
    return page.evaluate("""(id) => { const c = document.querySelector(`[data-testid=${id}]`); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        const set = new Set(); for (let i = 0; i < d.length; i += 4 * 61) set.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2] | (d[i + 3] << 24)); return set.size; }""", testid)


# --------------------------------------------------------------------------- Laden, Struktur, Barrierefreiheit

def test_page_loads_cleanly_offline_and_complete(make_session, demo_server):
    s = make_session().open(demo_server)
    assert s.page.title().startswith("Stimme")
    assert s.page.get_attribute("html", "lang") == "de"
    for tid in TESTIDS:
        assert s.tid(tid).count() >= 1, f"data-testid={tid} fehlt"
    expect(s.tid("status-tts")).to_have_attribute("data-state", "ok")
    expect(s.tid("status-stt")).to_have_attribute("data-state", "ok")
    assert "Demo" in s.text("status-tts") and s.tid("demo-banner").is_visible()
    assert s.tid("panel-speak").is_visible() and not s.tid("panel-listen").is_visible()
    assert s.errors == [], s.errors
    origin = demo_server.split("//")[1]
    foreign = [u for u in s.requests if not (u.startswith(demo_server) or u.startswith("data:") or u.startswith("blob:"))]
    assert foreign == [], f"externe Anfragen: {foreign} (Server {origin})"


def test_accessibility_basics(make_session, demo_server):
    s = make_session().open(demo_server)
    assert s.page.locator("h1").count() == 1
    nameless = s.page.evaluate("""() => [...document.querySelectorAll('button, [role=tab], input, textarea, select, a[href]')].filter((e) => e.getClientRects().length > 0).filter((e) => {
        const name = e.getAttribute('aria-label') || (e.labels ? [...e.labels].map((l) => l.textContent).join(' ') : '') || e.textContent.trim() || e.title;
        return !(name && name.trim());
    }).map((e) => e.outerHTML.slice(0, 80))""")
    assert nameless == [], nameless
    assert s.page.get_attribute("[data-testid=tab-speak]", "aria-selected") == "true"
    assert s.page.get_attribute("[data-testid=tab-speak]", "role") == "tab"
    assert s.page.get_attribute("[data-testid=panel-speak]", "role") == "tabpanel"
    # Tastatur: erster Tab landet auf dem Sprunglink, der sichtbar wird
    s.page.keyboard.press("Tab")
    assert s.page.evaluate("document.activeElement.className") == "skip"
    assert s.page.evaluate("document.activeElement.getBoundingClientRect().top") >= 0
    for live in ("tts-status", "mic-status", "upload-status"):
        assert s.page.get_attribute(f"[data-testid={live}]", "aria-live") == "polite"
    assert s.page.get_attribute("[data-testid=error-banner]", "role") == "alert"


def test_tabs_keyboard_navigation(make_session, demo_server):
    s = make_session().open(demo_server)
    s.tid("tab-speak").focus()
    s.page.keyboard.press("ArrowRight")
    expect(s.tid("tab-listen")).to_have_attribute("aria-selected", "true")
    assert s.tid("panel-listen").is_visible() and not s.tid("panel-speak").is_visible()
    assert s.page.evaluate("document.activeElement.dataset.testid") == "tab-listen"
    s.page.keyboard.press("Home")
    expect(s.tid("tab-speak")).to_have_attribute("aria-selected", "true")
    s.tid("tab-listen").click()
    assert s.page.url.endswith("#zuhoeren")
    s.page.reload()
    s.page.wait_for_selector("html[data-ready=true]")
    assert s.tid("panel-listen").is_visible()


@pytest.mark.parametrize("width", [390, 320])
def test_responsive_no_horizontal_scroll(make_session, demo_server, width):
    s = make_session(width=width, height=800).open(demo_server)
    for tab in ("tab-speak", "tab-listen"):
        s.tid(tab).click()
        s.page.wait_for_timeout(100)
        sw, iw = s.page.evaluate("[document.documentElement.scrollWidth, window.innerWidth]")
        assert sw <= iw, f"{tab} bei {width}px: scrollWidth {sw} > {iw}"
    assert s.tid("mic-button").bounding_box()["width"] >= 44


def test_theme_follows_system_and_toggle(make_session, demo_server):
    light = make_session(scheme="light").open(demo_server)
    dark = make_session(scheme="dark").open(demo_server)
    bg = lambda s: s.page.evaluate("getComputedStyle(document.body).backgroundColor")  # noqa: E731
    assert bg(light) == "rgb(245, 239, 230)" and bg(dark) == "rgb(21, 18, 14)"
    # Umschalter: auto -> hell -> dunkel -> auto
    dark.tid("theme-toggle").click()
    assert dark.page.get_attribute("html", "data-theme") == "light" and bg(dark) == "rgb(245, 239, 230)"
    dark.tid("theme-toggle").click()
    assert dark.page.get_attribute("html", "data-theme") == "dark"
    dark.tid("theme-toggle").click()
    assert dark.page.get_attribute("html", "data-theme") is None and bg(dark) == "rgb(21, 18, 14)"


# --------------------------------------------------------------------------- Sprechen

def test_tts_button_produces_audio_status(make_session, demo_server):
    s = make_session().open(demo_server)
    s.tid("example-1").click()
    assert "Guten Morgen" in s.tid("tts-text").input_value()
    s.tid("speak-button").click()
    expect(s.tid("tts-status")).to_contain_text("Fertig", timeout=ACTION_TIMEOUT)
    assert s.tid("tts-status").get_attribute("data-state") == "ok"
    dur = seconds_of(s.text("metric-duration"))
    assert 2.0 < dur < 8.0
    assert float(s.text("metric-rtf").replace(",", ".")) < 1.0  # schneller als Echtzeit
    assert s.text("metric-latency").endswith("ms") or s.text("metric-latency").endswith("s")
    assert s.tid("download-button").is_enabled() and s.tid("replay-button").is_enabled() and s.tid("stop-button").is_disabled()
    assert canvas_colors(s.page, "waveform") >= 2 and canvas_colors(s.page, "spectrogram") > 20
    assert s.errors == [], s.errors


def test_voice_selector_switches_examples_and_sends_voice(make_session, demo_server):
    s = make_session().open(demo_server)
    assert s.tid("voice").input_value() == "thorsten" and s.tid("tts-text").get_attribute("lang") == "de"
    s.tid("example-1").click()
    assert "Guten Morgen" in s.tid("tts-text").input_value()
    s.tid("voice").select_option("ljspeech")
    assert s.tid("tts-text").get_attribute("lang") == "en" and "English" in s.tid("tts-text").get_attribute("placeholder")
    assert s.text("example-1") == "Greeting" and s.text("example-3") == "Numbers & dates"
    s.tid("example-2").click()
    assert "Boston" in s.tid("tts-text").input_value()
    with s.page.expect_request("**/v1/audio/speech/stream") as req:
        s.tid("speak-button").click()
    assert '"voice":"ljspeech"' in req.value.post_data.replace(" ", "")
    expect(s.tid("tts-status")).to_contain_text("Fertig", timeout=ACTION_TIMEOUT)
    # Auswahl bleibt nach dem Neuladen erhalten, zurück zu Deutsch stellt die deutschen Beispiele wieder her
    s.page.reload()
    s.page.wait_for_selector("html[data-ready=true]")
    assert s.tid("voice").input_value() == "ljspeech" and s.text("example-1") == "Greeting"
    s.tid("voice").select_option("thorsten")
    assert s.text("example-1") == "Begrüßung" and s.tid("tts-text").get_attribute("lang") == "de"
    assert s.errors == [], s.errors


def test_tts_download_wav(make_session, demo_server, tmp_path):
    s = make_session().open(demo_server)
    speak(s, "Ein kurzer Satz zum Speichern.")
    expect(s.tid("download-button")).to_be_enabled(timeout=ACTION_TIMEOUT)
    with s.page.expect_download() as dl:
        s.tid("download-button").click()
    path = tmp_path / "out.wav"
    dl.value.save_as(path)
    assert dl.value.suggested_filename.startswith("stimme-") and dl.value.suggested_filename.endswith(".wav")
    with wave.open(str(path)) as w:
        assert w.getframerate() == 22050 and w.getnchannels() == 1 and w.getsampwidth() == 2
        shown = seconds_of(s.text("metric-duration"))
        assert abs(w.getnframes() / w.getframerate() - shown) < 0.15


def test_tts_stop_button_and_replay(make_session, demo_server):
    s = make_session().open(demo_server)
    s.tid("example-5").click()
    s.tid("speak-button").click()
    expect(s.tid("tts-status")).to_contain_text("Wiedergabe", timeout=ACTION_TIMEOUT)
    expect(s.tid("stop-button")).to_be_enabled()
    s.tid("stop-button").click()
    expect(s.tid("tts-status")).to_have_text("Gestoppt.")
    expect(s.tid("stop-button")).to_be_disabled()
    expect(s.tid("speak-button")).to_be_enabled()
    assert s.tid("replay-button").is_enabled()
    s.tid("replay-button").click()
    expect(s.tid("tts-status")).to_contain_text("Wiedergabe")
    s.tid("stop-button").click()
    expect(s.tid("tts-status")).to_have_text("Gestoppt.")


def test_tts_empty_text_and_counter(make_session, demo_server):
    s = make_session().open(demo_server)
    s.tid("tts-text").fill("")
    s.tid("speak-button").click()
    expect(s.tid("tts-status")).to_contain_text("Bitte zuerst einen Text")
    assert s.tid("tts-status").get_attribute("data-state") == "err"
    s.tid("tts-text").fill("Hallo Welt")
    assert s.text("tts-count") == "10 / 5.000"


def test_tts_speed_changes_duration_and_ctrl_enter(make_session, demo_server):
    s = make_session().open(demo_server)
    text = "Dies ist ein Satz, der etwas länger dauert."
    s.tid("tts-text").fill(text)
    s.tid("tts-text").press("Control+Enter")
    expect(s.tid("tts-status")).to_contain_text("Fertig", timeout=ACTION_TIMEOUT)
    normal = seconds_of(s.text("metric-duration"))
    set_range(s.page, "speed", 2.0)
    assert s.text("speed-value") == "2,00×"
    s.tid("speak-button").click()
    expect(s.tid("tts-status")).not_to_contain_text("Fertig")
    expect(s.tid("tts-status")).to_contain_text("Fertig", timeout=ACTION_TIMEOUT)
    fast = seconds_of(s.text("metric-duration"))
    assert fast < 0.7 * normal, (normal, fast)
    set_range(s.page, "pitch", 3)
    assert s.text("pitch-value") == "+3 Halbtöne"
    set_range(s.page, "pitch", -1)
    assert s.text("pitch-value") == "−1 Halbton"


# --------------------------------------------------------------------------- Zuhören

def test_mic_live_text_with_fake_device(make_session, demo_server):
    s = make_session().open(demo_server, "/#zuhoeren")
    s.tid("mic-button").click()
    expect(s.tid("mic-status")).to_contain_text("höre zu", timeout=ACTION_TIMEOUT)
    assert s.tid("mic-button").get_attribute("aria-pressed") == "true"
    saw_level = False
    partial_seen = ""
    for _ in range(40):
        s.page.wait_for_timeout(300)
        saw_level = saw_level or int(s.tid("level-meter").get_attribute("aria-valuenow")) > 5
        partial_seen = partial_seen or s.text("live-partial")
        if s.tid("final-line").count() >= 1 and saw_level and partial_seen:
            break
    assert saw_level, "Pegelanzeige hat sich nie bewegt"
    assert partial_seen.startswith("Dies") or partial_seen.startswith("Hier") or partial_seen, "kein Live-Teiltext"
    assert s.tid("final-line").count() >= 1
    assert "Platzhalter" in s.text("final-list") or "Demo" in s.text("final-list") or "Erkennung" in s.text("final-list")
    # Teiltext ist grau (gedämpfte Farbe), Finals nicht
    s.tid("mic-button").click()
    expect(s.tid("mic-status")).to_contain_text("beendet", timeout=ACTION_TIMEOUT)
    assert s.tid("mic-button").get_attribute("aria-pressed") == "false"
    assert s.tid("copy-button").is_enabled() and s.tid("clear-button").is_enabled()
    assert s.text("live-partial") == ""
    n = s.tid("final-line").count()
    assert n >= 1
    s.tid("clear-button").click()
    expect(s.tid("final-line")).to_have_count(0)
    assert s.tid("copy-button").is_disabled() and s.tid("transcript-empty").is_visible()
    assert not [e for e in s.errors if "pageerror" in e], s.errors


def test_partial_is_grey_and_finals_are_not(make_session, demo_server):
    s = make_session().open(demo_server, "/#zuhoeren")
    s.tid("mic-button").click()
    expect(s.tid("final-line").first).to_be_visible(timeout=ACTION_TIMEOUT)
    s.tid("timestamps-toggle").check(force=True)
    expect(s.tid("word").first).to_be_visible()  # live-Finals haben Wortzeiten
    s.tid("mic-button").click()
    expect(s.tid("mic-status")).to_contain_text("beendet", timeout=ACTION_TIMEOUT)
    muted = s.page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--muted').trim()")
    assert muted
    final_color = s.page.evaluate("getComputedStyle(document.querySelector('[data-testid=final-line]')).color")
    partial_color = s.page.evaluate("getComputedStyle(document.querySelector('[data-testid=live-partial]')).color")
    assert final_color != partial_color


def test_mic_copy_transcript(make_session, demo_server):
    s = make_session(permissions=("microphone", "clipboard-read", "clipboard-write")).open(demo_server, "/#zuhoeren")
    s.tid("mic-button").click()
    expect(s.tid("final-line").first).to_be_visible(timeout=ACTION_TIMEOUT)
    s.tid("mic-button").click()
    expect(s.tid("mic-status")).to_contain_text("beendet", timeout=ACTION_TIMEOUT)
    s.tid("copy-button").click()
    expect(s.tid("toast")).to_contain_text("kopiert")
    assert s.page.evaluate("navigator.clipboard.readText()").strip().startswith(("Dies", "Hier", "Im", "Die"))


def test_mic_permission_denied_message(make_session, demo_server):
    s = make_session()
    s.page.add_init_script("navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('Permission denied', 'NotAllowedError'));")
    s.open(demo_server, "/#zuhoeren")
    s.tid("mic-button").click()
    expect(s.tid("error-banner")).to_be_visible()
    assert "verweigert" in s.text("error-text") and "Schloss" in s.text("error-text")
    assert s.tid("mic-status").inner_text().startswith("Der Zugriff auf das Mikrofon wurde verweigert")
    assert s.tid("mic-button").get_attribute("aria-pressed") == "false"
    s.tid("error-close").click()
    expect(s.tid("error-banner")).to_be_hidden()


def test_no_microphone_found_message(make_session, demo_server):
    s = make_session()
    s.page.add_init_script("navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('x', 'NotFoundError'));")
    s.open(demo_server, "/#zuhoeren")
    s.tid("mic-button").click()
    expect(s.tid("error-text")).to_contain_text("kein Mikrofon gefunden")


def test_connection_lost_shows_message_and_reconnect(make_session, demo_server):
    s = make_session()
    sockets = []

    def handler(ws):
        ws.connect_to_server()
        sockets.append(ws)

    s.page.route_web_socket("**/v1/realtime/stt", handler)
    s.open(demo_server, "/#zuhoeren")
    s.tid("mic-button").click()
    expect(s.tid("mic-status")).to_contain_text("höre zu", timeout=ACTION_TIMEOUT)
    sockets[0].close(code=1011, reason="Test")
    expect(s.tid("error-banner")).to_be_visible(timeout=ACTION_TIMEOUT)
    assert "getrennt" in s.text("error-text") and s.tid("mic-status").inner_text() == "Verbindung getrennt."
    assert s.tid("mic-button").get_attribute("aria-pressed") == "false"
    expect(s.tid("error-action")).to_have_text("Erneut verbinden")
    s.tid("error-action").click()
    expect(s.tid("mic-status")).to_contain_text("höre zu", timeout=ACTION_TIMEOUT)
    s.tid("mic-button").click()
    expect(s.tid("mic-status")).to_contain_text("beendet", timeout=ACTION_TIMEOUT)


def test_upload_file_transcription_and_timestamps(make_session, demo_server, tmp_path):
    f = tmp_path / "aufnahme.wav"
    f.write_bytes(wav_bytes(2.0))
    s = make_session().open(demo_server, "/#zuhoeren")
    s.tid("file-input").set_input_files(str(f))
    expect(s.tid("upload-status")).to_contain_text("erkannt", timeout=ACTION_TIMEOUT)
    assert s.tid("upload-status").get_attribute("data-state") == "ok" and "aufnahme.wav" in s.text("upload-status")
    assert "aufnahme.wav" in s.text("file-head")
    assert s.text("final-line").startswith("Dies ist ein Platzhaltertext")
    assert s.tid("word").count() == 0
    s.tid("timestamps-toggle").check(force=True)
    assert s.tid("word").count() == 5 and "0:00,0" in s.text("final-line")
    s.tid("timestamps-toggle").uncheck(force=True)
    assert s.tid("word").count() == 0


def test_upload_drag_and_drop(make_session, demo_server):
    s = make_session().open(demo_server, "/#zuhoeren")
    b64 = base64.b64encode(wav_bytes(1.5)).decode()
    dt = s.page.evaluate_handle("""(b64) => { const u8 = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); const dt = new DataTransfer();
        dt.items.add(new File([u8], 'ziehen.wav', {type: 'audio/wav'})); return dt; }""", b64)
    s.page.dispatch_event("[data-testid=dropzone]", "dragenter", {"dataTransfer": dt})
    assert "drag" in s.tid("dropzone").get_attribute("class")
    s.page.dispatch_event("[data-testid=dropzone]", "drop", {"dataTransfer": dt})
    expect(s.tid("upload-status")).to_contain_text("ziehen.wav", timeout=ACTION_TIMEOUT)
    expect(s.tid("final-line").first).to_be_visible(timeout=ACTION_TIMEOUT)
    assert "drag" not in s.tid("dropzone").get_attribute("class")


def test_upload_garbage_shows_error(make_session, demo_server, tmp_path):
    f = tmp_path / "kaputt.wav"
    f.write_bytes(b"das ist kein audio" * 50)
    s = make_session().open(demo_server, "/#zuhoeren")
    s.tid("file-input").set_input_files(str(f))
    expect(s.tid("upload-status")).to_contain_text("nicht gelesen", timeout=ACTION_TIMEOUT)
    assert s.tid("upload-status").get_attribute("data-state") == "err"
    assert s.tid("final-line").count() == 0


# --------------------------------------------------------------------------- Fehlerzustände

def test_missing_weights_state(make_session, empty_server):
    s = make_session().open(empty_server)
    expect(s.tid("status-tts")).to_have_attribute("data-state", "warn")
    assert "Gewichte fehlen" in s.text("status-tts") and "Gewichte fehlen" in s.text("status-stt")
    detail = s.text("status-detail")
    assert "models/tts" in detail and "models/stt" in detail and "--demo" in detail
    assert not s.tid("demo-banner").is_visible()
    speak(s, "Hallo Welt, das braucht Gewichte.")
    expect(s.tid("tts-status")).to_contain_text("Gewichte", timeout=ACTION_TIMEOUT)
    assert s.tid("tts-status").get_attribute("data-state") == "err" and s.tid("speak-button").is_enabled()
    s.tid("tab-listen").click()
    s.tid("mic-button").click()
    expect(s.tid("error-banner")).to_be_visible(timeout=ACTION_TIMEOUT)
    assert "Gewichte" in s.text("error-text") and "siehe Statusleiste" in s.text("mic-status")
    assert s.tid("error-banner").bounding_box()["height"] < 200  # Text bricht nicht in eine schmale Spalte
    expect(s.tid("mic-button")).to_have_attribute("aria-pressed", "false")
    assert not [e for e in s.errors if e.startswith("pageerror")], s.errors


def test_api_key_flow(make_session, keyed_server):
    s = make_session().open(keyed_server)
    expect(s.tid("key-button")).to_be_visible()
    speak(s, "Ein geschützter Server.")
    expect(s.tid("key-dialog")).to_be_visible(timeout=ACTION_TIMEOUT)
    expect(s.tid("tts-status")).to_contain_text("API-Schlüssel")
    s.tid("key-input").fill("falsch")
    s.tid("key-save").click()
    s.tid("speak-button").click()
    expect(s.tid("tts-status")).to_contain_text("API-Schlüssel", timeout=ACTION_TIMEOUT)
    expect(s.tid("key-dialog")).to_be_visible()
    s.tid("key-input").fill("s3cret-schluessel")
    s.tid("key-save").click()
    s.tid("speak-button").click()
    expect(s.tid("tts-status")).to_contain_text("Fertig", timeout=ACTION_TIMEOUT)
    # WebSocket mit Schlüssel (Subprotokoll)
    s.tid("tab-listen").click()
    s.tid("mic-button").click()
    expect(s.tid("mic-status")).to_contain_text("höre zu", timeout=ACTION_TIMEOUT)
    s.tid("mic-button").click()
    expect(s.tid("mic-status")).to_contain_text("beendet", timeout=ACTION_TIMEOUT)


def test_server_unreachable_marks_status(make_session, demo_server):
    s = make_session().open(demo_server)
    s.page.route("**/health", lambda r: r.abort())
    s.page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    expect(s.tid("status-tts")).to_contain_text("Server nicht erreichbar", timeout=ACTION_TIMEOUT)
    assert s.tid("status-tts").get_attribute("data-state") == "err"


# --------------------------------------------------------------------------- Screenshots

SHOTS = [("light", "desktop", 1280, 860, 1.0), ("dark", "desktop", 1280, 860, 1.0), ("light", "mobil", 390, 844, 2.0), ("dark", "mobil", 390, 844, 2.0)]


@pytest.mark.parametrize("scheme,name,w,h,dpr", SHOTS)
def test_screenshots_speak(make_session, demo_server, scheme, name, w, h, dpr):
    PREVIEW_DIR.mkdir(parents=True, exist_ok=True)
    s = make_session(scheme=scheme, width=w, height=h, dpr=dpr).open(demo_server)
    s.page.screenshot(path=str(PREVIEW_DIR / f"sprechen_leer_{scheme}_{name}.png"), full_page=True)
    s.tid("example-5").click()
    s.tid("speak-button").click()
    expect(s.tid("metric-rtf")).not_to_have_text("–", timeout=ACTION_TIMEOUT)
    s.page.wait_for_timeout(1200)
    s.page.screenshot(path=str(PREVIEW_DIR / f"sprechen_{scheme}_{name}.png"), full_page=True)
    assert (PREVIEW_DIR / f"sprechen_{scheme}_{name}.png").stat().st_size > 5000


@pytest.mark.parametrize("scheme,name,w,h,dpr", [SHOTS[0], SHOTS[3]])
def test_screenshots_listen(make_session, demo_server, scheme, name, w, h, dpr, tmp_path):
    PREVIEW_DIR.mkdir(parents=True, exist_ok=True)
    s = make_session(scheme=scheme, width=w, height=h, dpr=dpr).open(demo_server, "/#zuhoeren")
    s.page.screenshot(path=str(PREVIEW_DIR / f"zuhoeren_leer_{scheme}_{name}.png"), full_page=True)
    f = tmp_path / "interview.wav"
    f.write_bytes(wav_bytes(3.0))
    s.tid("file-input").set_input_files(str(f))
    expect(s.tid("upload-status")).to_contain_text("erkannt", timeout=ACTION_TIMEOUT)
    s.tid("mic-button").click()
    expect(s.tid("mic-status")).to_contain_text("höre zu", timeout=ACTION_TIMEOUT)
    for _ in range(60):
        s.page.wait_for_timeout(300)
        if s.tid("final-line").count() >= 3 and s.text("live-partial"):
            break
    s.page.screenshot(path=str(PREVIEW_DIR / f"zuhoeren_{scheme}_{name}.png"), full_page=True)
    s.tid("mic-button").click()
    expect(s.tid("mic-status")).to_contain_text("beendet", timeout=ACTION_TIMEOUT)


@pytest.mark.parametrize("scheme,name,w,h,dpr", [SHOTS[0], SHOTS[1], SHOTS[3]])
def test_screenshots_error_state(make_session, empty_server, scheme, name, w, h, dpr):
    PREVIEW_DIR.mkdir(parents=True, exist_ok=True)
    s = make_session(scheme=scheme, width=w, height=h, dpr=dpr).open(empty_server)
    s.tid("example-1").click()
    s.tid("speak-button").click()
    expect(s.tid("tts-status")).to_contain_text("Gewichte", timeout=ACTION_TIMEOUT)
    s.page.screenshot(path=str(PREVIEW_DIR / f"fehler_gewichte_{scheme}_{name}.png"), full_page=True)
    s.tid("tab-listen").click()
    s.tid("mic-button").click()
    expect(s.tid("error-banner")).to_be_visible(timeout=ACTION_TIMEOUT)
    s.page.screenshot(path=str(PREVIEW_DIR / f"fehler_mikrofon_{scheme}_{name}.png"), full_page=True)
