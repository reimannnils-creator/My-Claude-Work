"""Tests der Vorschau für SVG und HTML in der Web-Oberfläche (Playwright + Chromium, headless).

Braucht kein Modell und kein PyTorch: Ein kleines Ersatz-Backend liefert die Antworten. Geprüft wird,
dass die Vorschau erscheint, keine Skripte laufen, nichts aus dem Netz geladen wird, Kopieren weiter
geht, die alten Voreinstellungen übernommen werden und die Ansicht in hell, dunkel und schmal passt.

Läuft mit ``python tests/test_web_preview.py`` (ohne pytest) oder mit ``pytest tests/test_web_preview.py``.
Umgebungsvariable KERN_TEST_SHOTS: Ordner für Screenshots (Standard: temporärer Ordner).
"""
import atexit
import json
import os
import re
import shutil
import sys
import tempfile
import threading
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from kern import chat as kchat  # noqa: E402
from kern.server import make_server  # noqa: E402


# ============================================================================ Beispielantwort
SVG_ICON = '<svg width="64" height="64" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#e0402f"/></svg>'
SVG_BOESE = """<?xml version="1.0" encoding="UTF-8"?>
<!-- Testbild -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" onload="parent.__xss='svg-onload'">
  <script>parent.__xss='svg-script'; fetch('https://example.org/svg-fetch')</script>
  <image href="https://example.org/svg-bild.png" width="5" height="5"/>
  <rect width="20" height="20" fill="#2f9e44"/>
  <a href="https://example.org/svg-link"><text x="1" y="8" font-size="6">Link</text></a>
</svg>"""
SVG_XLINK = ('<svg width="120" height="40"><defs><rect id="q" width="120" height="40" fill="#1c7ed6"/></defs>'
             '<use xlink:href="#q"/></svg>')
SVG_KAPUTT = '<svg width="40" height="40">\n  <rect width="10" height="10">\n</svg>'
SVG_IN_HTML = '<svg width="120" height="120"><rect width="120" height="120" rx="20" fill="#f59f00"/></svg>'
SVG_MIT_TEXT = '<svg width="30" height="30"><rect width="30" height="30"/></svg>\n<p>Beschriftung unter dem Bild</p>'
SEITE = """<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta http-equiv="Refresh" content="0;url=https://example.org/refresh">
<link rel="stylesheet" href="https://example.org/stil.css">
<link rel="preconnect" href="https://example.org">
<base href="https://example.org/">
<style>
  @import url("https://example.org/import.css");
  body { font-family: sans-serif; margin: 20px; background-image: url(https://example.org/hintergrund.png) }
  h1 { color: #c2255c }
</style>
</head>
<body onload="document.title='SCRIPT LIEF'">
  <h1>Vorschau-Testseite</h1>
  <p id="aus">Skript lief nicht</p>
  <script>document.getElementById('aus').textContent = 'SCRIPT LIEF'; parent.__xss = 'html';</script>
  <img src="https://example.org/pixel.png" alt="Pixel" onerror="parent.__xss='onerror'">
  <p><a id="ext" href="https://example.org/seite">Externer Link</a> · <a id="rel" href="andere.html">Relativ</a>
     · <a id="frag" href="#ziel">Zum Ziel</a></p>
  <form action="https://example.org/formular"><button id="send">Senden</button></form>
  <div style="height: 900px"></div>
  <h2 id="ziel">Ziel</h2>
  <div style="height: 600px"></div>
</body>
</html>"""

BLOECKE = [("svg", SVG_ICON), ("xml", SVG_BOESE), ("svg", SVG_XLINK), ("svg", SVG_KAPUTT), ("html", SVG_IN_HTML),
           ("html", SVG_MIT_TEXT), ("html", SEITE), ("", SVG_ICON), ("python", "print('<svg>')"),
           ("xml", "<notiz><an>Alle</an></notiz>"), ("js", "const s = '<svg></svg>';")]
MIT_VORSCHAU = 8  # die ersten acht Blöcke
ANTWORT = "Hier sind ein paar Beispiele.\n\n" + "\n\n".join(f"```{lang}\n{code}\n```" for lang, code in BLOECKE)
GESTREAMT = ("Ein roter Kreis:\n\n```svg\n" + SVG_ICON + "\n```\n\n" +
             "Er lässt sich mit dem Attribut fill umfärben. " * 6)


class _Stub:
    """Ersatz-Backend ohne Modell: streamt eine feste Antwort in kleinen Stücken."""
    kind, name, max_seq_len, busy = "local", "vorschau-test", 4096, False

    def info(self):
        return {"backend": self.kind, "model": self.name, "max_seq_len": self.max_seq_len, "device": "cpu"}

    def chat(self, messages, params=None, timeout=None):
        loop = messages[-1]["content"] == "Schleife"  # so tun, als hätte der Schleifenschutz abgebrochen

        def run(g):
            for i in range(0, len(GESTREAMT), 6):
                if g.cancelled:
                    return
                g.completion_tokens += 1
                yield GESTREAMT[i:i + 6]
                time.sleep(0.03)
            if loop:
                g.finish_reason = "repetition"
        return kchat.Generation(run)

    complete = None


_ENV = None


def env():
    global _ENV
    if _ENV is None:
        srv = make_server(_Stub(), port=0, system_prompt="", quiet=True)
        threading.Thread(target=srv.serve_forever, kwargs={"poll_interval": 0.1}, daemon=True).start()
        shots = os.environ.get("KERN_TEST_SHOTS")
        if not shots:
            shots = tempfile.mkdtemp(prefix="kern-vorschau-")
            atexit.register(shutil.rmtree, shots, ignore_errors=True)
        os.makedirs(shots, exist_ok=True)
        atexit.register(lambda: (srv.shutdown(), srv.server_close()))
        _ENV = (f"http://127.0.0.1:{srv.server_address[1]}/", shots)
    return _ENV


def wait_js(pg, expr, timeout=20.0):
    """Wartet, bis ``expr`` wahr ist (wait_for_function nutzt eval, das die Richtlinie zu Recht verbietet)."""
    t0 = time.time()
    while time.time() - t0 < timeout:
        if pg.evaluate(expr):
            return
        time.sleep(0.05)
    raise AssertionError(f"Zeitüberschreitung beim Warten auf: {expr}")


class _Browser:
    """Chromium mit Protokoll: Fehler der Oberfläche und jede Anfrage, die den Rechner verlassen würde."""

    def __init__(self, p, url, **ctx_args):
        self.url, self.extern, self.fehler = url, [], []
        self.browser = p.chromium.launch()
        self.ctx = self.browser.new_context(**ctx_args)
        self.ctx.route("**/*", self._route)

    def _route(self, route):
        u = route.request.url
        if u.startswith(self.url):
            route.continue_()
        else:
            self.extern.append(u)
            route.abort()

    def _console(self, m):
        # Meldungen über Gesperrtes aus der Vorschau selbst sind erwartet (Skript, externe Bilder, Formular).
        if m.type in ("error", "warning") and not re.search(r"about:srcdoc|sandbox|https://example\.org", m.text):
            self.fehler.append(f"{m.type}: {m.text}")

    def page(self, messages=None, settings=None):
        pg = self.ctx.new_page()
        pg.on("console", self._console)
        pg.on("pageerror", lambda ex: self.fehler.append(f"pageerror: {ex}"))
        pg.goto(self.url)
        pg.wait_for_selector(".intro h2")
        if messages or settings:
            pg.evaluate("""([m, s]) => {
                localStorage.clear();
                if (m) localStorage.setItem('kern.unterhaltungen.v1', JSON.stringify({activeId: 'v', chats: [
                  {id: 'v', title: 'Vorschau', auto: false, created: Date.now(), updated: Date.now(), messages: m}]}));
                if (s) localStorage.setItem('kern.einstellungen.v1', JSON.stringify(s)); }""", [messages, settings])
            pg.reload()
            pg.wait_for_selector(".msg-kern .code" if messages else ".intro h2")
        return pg

    def close(self):
        self.ctx.close()
        self.browser.close()


def beispiel():
    return [{"role": "user", "content": "Zeig mir SVG und HTML."}, {"role": "assistant", "content": ANTWORT}]


def block(k):
    return f".msg-kern .code >> nth={k}"


def knopf(k):
    return block(k) + " >> [data-act=code-preview]"


def pixel(pg, k, x=0.5, y=0.5):
    """Farbe eines Bildpunkts der SVG-Vorschau im Block ``k`` (relativ 0 bis 1)."""
    pg.wait_for_selector(block(k) + " >> .preview img")
    t0 = time.time()
    img = pg.query_selector(block(k) + " >> .preview img")
    while not img.evaluate("i => i.complete && i.naturalWidth > 0"):
        assert time.time() - t0 < 10, "SVG wurde nicht gezeichnet"
        time.sleep(0.05)
    return img.evaluate("""(i, [x, y]) => { const c = document.createElement('canvas');
        c.width = i.naturalWidth; c.height = i.naturalHeight; const g = c.getContext('2d'); g.drawImage(i, 0, 0);
        return Array.from(g.getImageData(Math.floor(x * (c.width - 1)), Math.floor(y * (c.height - 1)), 1, 1).data); }""",
                        [x, y])


def breite(pg, k):
    return pg.eval_on_selector(block(k) + " >> .preview img", "i => i.getBoundingClientRect().width")


def playwright_or_skip():
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        print("  übersprungen: Playwright fehlt (pip install playwright)")
        return None
    return sync_playwright


# ============================================================================ Tests
def test_csp_stays_strict():
    import http.client
    url, _ = env()
    host, port = url.split("//")[1].rstrip("/").split(":")
    conn = http.client.HTTPConnection(host, int(port), timeout=10)
    conn.request("GET", "/")
    r = conn.getresponse()
    csp = r.getheader("Content-Security-Policy")
    r.read()
    conn.close()
    script_src = re.search(r"script-src ([^;]+)", csp).group(1)
    assert all(t.startswith("'sha256-") for t in script_src.split()), script_src
    # Die Vorschau braucht keine Lockerung: nur data:-Bilder, kein frame-src
    assert "default-src 'none'" in csp and "img-src data:;" in csp and "frame-src" not in csp


def test_svg_preview():
    sync_playwright = playwright_or_skip()
    if not sync_playwright:
        return
    url, shots = env()
    with sync_playwright() as p:
        b = _Browser(p, url, viewport={"width": 1280, "height": 900}, color_scheme="light")
        # Gegenprobe: Die Überwachung bemerkt eine externe Anfrage (auf einer Seite ohne Richtlinie).
        ohne = b.ctx.new_page()
        ohne.set_content('<img src="https://example.org/kontrolle.png">')
        t0 = time.time()
        while not b.extern and time.time() - t0 < 5:
            ohne.wait_for_timeout(50)
        assert b.extern == ["https://example.org/kontrolle.png"], b.extern
        b.extern.clear()
        ohne.close()

        pg = b.page(beispiel())
        knoepfe = pg.eval_on_selector_all(".msg-kern .code", """els => els.map(e => {
            const k = e.querySelector('[data-act=code-preview]'); return k ? k.dataset.kind : ''; })""")
        assert knoepfe == ["svg", "svg", "svg", "svg", "auto", "auto", "html", "auto", "", "", ""], knoepfe
        assert [k for k in knoepfe if k] == knoepfe[:MIT_VORSCHAU]
        assert pg.inner_text(block(0) + " >> .code-lang") == "SVG"
        assert pg.eval_on_selector_all(".msg-kern .preview", "els => els.length") == 0  # erst auf Klick

        # SVG ohne xmlns wird gezeichnet (rot), kleine Icons vergrößert
        pg.click(knopf(0))
        r, g, b_, a = pixel(pg, 0)
        assert r > 200 and g < 90 and b_ < 70 and a == 255, (r, g, b_, a)
        assert abs(breite(pg, 0) - 128) < 2, breite(pg, 0)
        assert pg.get_attribute(knopf(0), "aria-expanded") == "true"
        assert pg.inner_text(knopf(0)) == "Vorschau schließen"
        src = pg.get_attribute(block(0) + " >> .preview img", "src")
        assert src.startswith("data:image/svg+xml;charset=utf-8,")
        # SVG mit Skript, onload und externem Bild: gezeichnet, aber nichts läuft und nichts wird geladen
        pg.click(knopf(1))
        r, g, b_, _ = pixel(pg, 1, 0.8, 0.8)
        assert g > 130 and r < 90, (r, g, b_)
        assert breite(pg, 1) == 360  # nur viewBox: feste Vorschaubreite
        # xlink ohne Namensraum-Angabe
        pg.click(knopf(2))
        r, g, b_, _ = pixel(pg, 2)
        assert b_ > 180 and r < 60, (r, g, b_)
        # kaputtes SVG: Hinweis statt leerem Bild
        pg.click(knopf(3))
        hinweis = pg.inner_text(block(3) + " >> .preview")
        assert "fehlerhaft" in hinweis and "Zeile 3" in hinweis, hinweis
        assert pg.eval_on_selector(block(3), "e => !e.querySelector('.preview img')")
        # html-Block, der nur aus einem SVG besteht, wird als Bild gezeigt; mit Text dahinter als Seite
        pg.click(knopf(4))
        r, g, b_, _ = pixel(pg, 4)
        assert r > 220 and 130 < g < 180, (r, g, b_)
        pg.click(knopf(5))
        frame = pg.wait_for_selector(block(5) + " >> .preview iframe").content_frame()
        frame.wait_for_selector("p")
        assert frame.inner_text("p") == "Beschriftung unter dem Bild"
        pg.click(knopf(7))  # ohne Sprachangabe
        pixel(pg, 7)
        # Es landet nie fremdes Markup direkt in der Seite
        assert pg.evaluate("document.querySelectorAll('.msg-kern .preview svg, .msg-kern .preview script').length") == 0
        pg.wait_for_timeout(500)
        assert pg.evaluate("window.__xss === undefined")
        assert b.extern == [], b.extern
        pg.locator(block(0)).scroll_into_view_if_needed()
        pg.screenshot(path=os.path.join(shots, "vorschau-svg-hell.png"))
        # Zuklappen und erneut öffnen
        pg.click(knopf(0))
        assert pg.eval_on_selector(block(0), "e => !e.querySelector('.preview')")
        assert pg.get_attribute(knopf(0), "aria-expanded") == "false" and pg.inner_text(knopf(0)) == "Vorschau"
        pg.click(knopf(0))
        pixel(pg, 0)
        b.close()
    assert not b.fehler, b.fehler


def test_html_preview_is_sandboxed():
    sync_playwright = playwright_or_skip()
    if not sync_playwright:
        return
    url, shots = env()
    with sync_playwright() as p:
        b = _Browser(p, url, viewport={"width": 1280, "height": 900}, color_scheme="light")
        try:
            b.ctx.grant_permissions(["clipboard-read", "clipboard-write"], origin=url[:-1])
        except Exception:
            pass
        pg = b.page(beispiel())
        pg.click(knopf(6))
        el = pg.wait_for_selector(block(6) + " >> .preview iframe")
        assert el.get_attribute("sandbox") == ""  # keine einzige Erlaubnis
        assert el.get_attribute("src") is None and "Vorschau-Testseite" in el.get_attribute("srcdoc")
        assert "ohne Skripte" in pg.inner_text(block(6) + " >> .preview-note")
        frame = el.content_frame()
        frame.wait_for_selector("h1")
        pg.wait_for_timeout(700)  # Zeit für Weiterleitung, Bilder, Skripte
        assert frame.url == "about:srcdoc"
        assert frame.inner_text("#aus") == "Skript lief nicht"
        assert frame.evaluate("document.title") != "SCRIPT LIEF"
        assert frame.evaluate("getComputedStyle(document.querySelector('h1')).color") == "rgb(194, 37, 92)"
        assert frame.evaluate("document.compatMode") == "CSS1Compat"  # Doctype bleibt erhalten
        assert frame.evaluate("document.querySelectorAll('link, base').length") == 0
        # Links und Formular: die Vorschau bleibt stehen, nichts wird geladen
        for sel in ("#ext", "#rel", "#send"):
            frame.click(sel)
            pg.wait_for_timeout(300)
            assert el.content_frame().url == "about:srcdoc", (sel, el.content_frame().url)
            assert el.content_frame().inner_text("h1") == "Vorschau-Testseite", sel
        frame = el.content_frame()
        frame.click("#frag")  # Sprungmarke innerhalb der Vorschau
        pg.wait_for_timeout(300)
        frame = el.content_frame()
        assert frame.evaluate("scrollY") > 500, frame.evaluate("scrollY")
        assert frame.inner_text("h2") == "Ziel"
        assert pg.url == url and pg.evaluate("window.__xss === undefined")
        assert b.extern == [], b.extern
        frame.evaluate("scrollTo(0, 0)")
        pg.locator(block(6)).scroll_into_view_if_needed()
        pg.screenshot(path=os.path.join(shots, "vorschau-html-hell.png"))
        # Kopieren geht weiter und liefert den Code, nicht die Vorschau
        for k in (6, 0):
            if k == 0:
                pg.click(knopf(0))
            pg.click(block(k) + " >> [data-act=code-copy]")
            wait_js(pg, "document.querySelectorAll('[data-act=code-copy]')[%d].textContent === 'Kopiert'" % k)
            clip = pg.evaluate("navigator.clipboard.readText()")
            assert clip == BLOECKE[k][1], clip[:200]
        b.close()
    assert not b.fehler, b.fehler


def test_preview_waits_until_streaming_ends():
    sync_playwright = playwright_or_skip()
    if not sync_playwright:
        return
    url, _ = env()
    with sync_playwright() as p:
        b = _Browser(p, url, viewport={"width": 1100, "height": 800})
        pg = b.page()
        pg.fill("#eingabe", "Male einen roten Kreis als SVG.")
        pg.keyboard.press("Enter")
        wait_js(pg, "!!document.querySelector('.msg-kern.streaming [data-act=code-preview]')")
        assert not pg.is_visible(".msg-kern.streaming [data-act=code-preview]")
        pg.wait_for_selector(".msg-kern:not(.streaming) .stats", timeout=30000)
        assert pg.is_visible(knopf(0))
        pg.click(knopf(0))
        assert pixel(pg, 0)[0] > 200
        assert "Wiederholung" not in pg.inner_text(".msg-kern .stats")
        pg.fill("#eingabe", "Schleife")
        pg.keyboard.press("Enter")
        pg.wait_for_selector(".msg-kern:not(.streaming) .stats >> nth=1", timeout=30000)
        assert "wegen Wiederholung beendet" in pg.locator(".msg-kern .stats").nth(1).inner_text()
        assert b.extern == []
        b.close()
    assert not b.fehler, b.fehler


def test_preview_dark_and_narrow():
    sync_playwright = playwright_or_skip()
    if not sync_playwright:
        return
    url, shots = env()
    with sync_playwright() as p:
        views = (("dunkel", {"viewport": {"width": 1280, "height": 900}, "color_scheme": "dark"}),
                 ("handy-hell", {"viewport": {"width": 390, "height": 844}, "device_scale_factor": 2,
                                 "is_mobile": True, "has_touch": True, "color_scheme": "light"}),
                 ("handy-dunkel", {"viewport": {"width": 360, "height": 740}, "device_scale_factor": 2,
                                   "is_mobile": True, "has_touch": True, "color_scheme": "dark"}))
        for name, args in views:
            b = _Browser(p, url, **args)
            pg = b.page(beispiel())
            assert pg.evaluate("document.documentElement.dataset.theme") == args["color_scheme"]
            for k in (0, 1, 3, 6):
                pg.click(knopf(k))
            pixel(pg, 0)
            pixel(pg, 1)
            el = pg.query_selector(block(6) + " >> .preview iframe")
            el.content_frame().wait_for_selector("h1")
            vw = args["viewport"]["width"]
            assert pg.evaluate("innerWidth") == vw and pg.evaluate("document.documentElement.scrollWidth <= innerWidth")
            rechts = pg.evaluate("Math.max(...Array.from(document.querySelectorAll('.preview, .preview img, "
                                 ".preview iframe, .code-head .act'), e => e.getBoundingClientRect().right))")
            assert rechts <= vw, (name, rechts)
            for k, datei in ((0, "svg"), (3, "fehler"), (6, "html")):
                pg.eval_on_selector(block(k), "e => e.scrollIntoView({block: 'start'})")
                pg.wait_for_timeout(250)
                pg.screenshot(path=os.path.join(shots, f"vorschau-{datei}-{name}.png"))
            assert b.extern == [], b.extern
            b.close()
            assert not b.fehler, (name, b.fehler)


def test_old_preset_settings_are_migrated():
    sync_playwright = playwright_or_skip()
    if not sync_playwright:
        return
    url, _ = env()
    with sync_playwright() as p:
        b = _Browser(p, url)
        for settings, laenge in (({"preset": "chat", "max_tokens": 512, "temperature": 0.7}, "1.024"),
                                 ({"theme": "dark", "preset": "code", "max_tokens": 1024}, "2.048"),
                                 ({"preset": "eigen", "max_tokens": 512}, "512"),
                                 ({"preset": "chat", "max_tokens": 4000}, "4.000"),
                                 ({"preset": "chat", "max_tokens": 512, "version": 2}, "512")):
            pg = b.page(settings=settings)
            pg.click("#einst-auf")
            pg.wait_for_selector("#einst[open]")
            assert pg.inner_text("#laenge-wert") == laenge, (settings, pg.inner_text("#laenge-wert"))
            pg.close()
        # Voreinstellungen heute: Chat 1024, Code 2048, beide ohne Wiederholungsstrafe
        pg = b.page(settings={"preset": "chat"})
        pg.click("#einst-auf")
        for value, laenge in (("code", "2.048"), ("chat", "1.024")):
            pg.click(f"#einst label:has(input[value={value}])")
            assert pg.inner_text("#laenge-wert") == laenge
        saved = json.loads(pg.evaluate("localStorage.getItem('kern.einstellungen.v1')"))
        assert saved["max_tokens"] == 1024 and saved["repetition_penalty"] == 1.0 and saved["version"] == 2, saved
        pg.keyboard.press("Escape")
        pg.fill("#eingabe", "Hallo")
        with pg.expect_request("**/v1/chat/completions", timeout=60000) as info:  # großzügig: Test unter Last
            pg.press("#eingabe", "Enter")  # ans Feld, egal wo der Fokus nach dem Dialog steht
        body = info.value.post_data_json
        assert body["max_tokens"] == 1024 and body["repetition_penalty"] == 1.0, body
        pg.wait_for_selector(".msg-kern:not(.streaming) .stats", timeout=30000)
        b.close()
    assert not b.fehler, b.fehler


# ============================================================================ Direkt ausführen
if __name__ == "__main__":
    failed = 0
    names = [n for n in list(globals()) if n.startswith("test_") and callable(globals()[n])]
    t_all = time.time()
    for name in names:
        t0 = time.time()
        try:
            globals()[name]()
            print(f"ok    {name}  ({time.time() - t0:.1f} s)", flush=True)
        except Exception:
            failed += 1
            import traceback
            print(f"FEHLER {name}", flush=True)
            traceback.print_exc()
    print(f"\n{len(names) - failed} von {len(names)} Tests bestanden ({time.time() - t_all:.1f} s).")
    print(f"Screenshots: {env()[1]}")
    sys.exit(1 if failed else 0)
