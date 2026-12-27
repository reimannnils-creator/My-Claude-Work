"""Tests der Chat-Anwendung: Backends, Server (OpenAI-API, SSE, Abbruch, Kürzen), Terminal-Chat,
Kommandozeile und die Web-Oberfläche im echten Browser (Playwright + Chromium, headless).

Läuft mit ``python tests/test_app.py`` (ohne pytest) oder mit ``pytest tests/test_app.py``.
Das Testmodell hat zufällige Gewichte; geprüft wird die Technik, nicht die Qualität der Antworten.

Umgebungsvariablen:
  KERN_TEST_TOKENIZER  Pfad zu einem Kern-Tokenizer mit 4096 Token (sonst wird ein kleiner trainiert)
  KERN_TEST_SHOTS      Ordner für Screenshots der Oberfläche (Standard: temporärer Ordner)
"""
import atexit
import contextlib
import http.client
import inspect
import json
import os
import re
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
import unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

import numpy as np  # noqa: E402
import torch  # noqa: E402

from kern.config import PRESETS, ModelConfig  # noqa: E402
from kern.model_torch import KernModel, torch_to_jax_params  # noqa: E402
from kern.tokenizer import Tokenizer, train_tokenizer  # noqa: E402
from kern import chat as kchat  # noqa: E402
from kern.chat import BackendBusy, GenParams, LocalBackend, OpenAIBackend, _StopFilter  # noqa: E402
from kern import generate as kgenerate  # noqa: E402
from kern.generate import LoopGuard, generate, generate_stream  # noqa: E402
from kern.server import make_server, parse_params  # noqa: E402

DEFAULT_TOK = "/tmp/claude-0/s/766768518341/scratchpad/tok4k.json"
SHORT_SYSTEM = "Du bist Aqua 2.0, ein KI-Assistent."


# ============================================================================ Testumgebung
def _tokenizer_path(tmp: str) -> str:
    p = os.environ.get("KERN_TEST_TOKENIZER", DEFAULT_TOK)
    if os.path.exists(p):
        return p
    # Kein vorhandener Tokenizer: einen kleinen aus Quelltext und deutschen Sätzen trainieren.
    texts = []
    for name in ("chat.py", "server.py", "tokenizer.py", "config.py"):
        with open(os.path.join(ROOT, "kern", name), encoding="utf-8") as f:
            texts.append(f.read())
    texts += ["Hallo Kern, wie geht es dir heute? Erzähl mir etwas über Bäume und Jahresringe."] * 50
    tok = train_tokenizer(texts, vocab_size=1024, workers=1, verbose=False)
    out = os.path.join(tmp, "tok.json")
    tok.save(out)
    return out


def make_model_dir(path: str, tok_path: str, max_seq_len: int, seed: int = 0) -> str:
    """Zufälliges Mini-Modell (PRESETS["test"]) mit config.json, params.npz und tokenizer.json."""
    tok = Tokenizer.load(tok_path)
    cfg = ModelConfig.from_dict({**PRESETS["test"].to_dict(), "vocab_size": tok.vocab_size, "max_seq_len": max_seq_len})
    model = KernModel(cfg)
    model.init_weights(seed)
    os.makedirs(path, exist_ok=True)
    np.savez(os.path.join(path, "params.npz"), **torch_to_jax_params(model.state_dict(), cfg))
    with open(os.path.join(path, "config.json"), "w") as f:
        json.dump(cfg.to_dict(), f)
    shutil.copy(tok_path, os.path.join(path, "tokenizer.json"))
    return path


class _Env:
    pass


_ENV = None


def _start(backend, system_prompt):
    srv = make_server(backend, port=0, system_prompt=system_prompt, quiet=True)
    threading.Thread(target=srv.serve_forever, kwargs={"poll_interval": 0.1}, daemon=True).start()
    return srv


def env() -> _Env:
    """Baut die Testumgebung einmal auf: zwei Modelle (Kontext 128 und 4096) und drei Server."""
    global _ENV
    if _ENV is not None:
        return _ENV
    torch.manual_seed(0)
    e = _Env()
    e.tmp = tempfile.mkdtemp(prefix="kern-test-")
    e.tok_path = _tokenizer_path(e.tmp)
    e.dir_small = make_model_dir(os.path.join(e.tmp, "kern-klein"), e.tok_path, 128)
    e.dir_long = make_model_dir(os.path.join(e.tmp, "kern-lang"), e.tok_path, 4096, seed=1)
    e.small = LocalBackend(e.dir_small, device="cpu", lock_timeout=5)
    e.long = LocalBackend(e.dir_long, device="cpu", lock_timeout=5)
    e.srv_small = _start(e.small, SHORT_SYSTEM)
    e.srv_long = _start(e.long, kchat.DEFAULT_SYSTEM)
    e.port_small = e.srv_small.server_address[1]
    e.port_long = e.srv_long.server_address[1]

    def cleanup():
        for s in (e.srv_small, e.srv_long, getattr(e, "srv_proxy", None)):
            if s is not None:
                s.shutdown()
                s.server_close()
        shutil.rmtree(e.tmp, ignore_errors=True)

    atexit.register(cleanup)
    _ENV = e
    return e


def req(port, method, path, body=None, headers=None, raw=None, timeout=120):
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=timeout)
    data = raw if raw is not None else (json.dumps(body).encode("utf-8") if body is not None else None)
    h = {"Content-Type": "application/json"} if data is not None else {}
    h.update(headers or {})
    conn.request(method, path, body=data, headers=h)
    r = conn.getresponse()
    payload = r.read()
    conn.close()
    return r.status, {k.lower(): v for k, v in r.getheaders()}, payload


def sse_events(payload: bytes):
    """Zerlegt einen SSE-Strom in die Inhalte der data:-Zeilen."""
    out = []
    for block in payload.decode("utf-8").split("\n\n"):
        lines = [ln[6:] if ln.startswith("data: ") else ln[5:] for ln in block.split("\n") if ln.startswith("data:")]
        if lines:
            out.append("\n".join(lines))
    return out


def chat_body(text="Hallo Kern!", **kw):
    b = {"messages": [{"role": "user", "content": text}], "max_tokens": 16, "temperature": 0.8, "seed": 7}
    b.update(kw)
    return b


# ============================================================================ Server: Grundfunktionen
def test_health_and_models():
    e = env()
    st, h, p = req(e.port_small, "GET", "/health")
    assert st == 200 and h["content-type"].startswith("application/json")
    j = json.loads(p)
    assert j["status"] == "ok" and j["model"] == "kern-klein" and j["max_seq_len"] == 128
    assert j["backend"] == "local" and j["busy"] is False and j["system_prompt"] == SHORT_SYSTEM
    st, _, p = req(e.port_small, "GET", "/v1/models")
    j = json.loads(p)
    assert st == 200 and j["object"] == "list" and j["data"][0]["id"] == "kern-klein"


def test_index_is_offline_and_has_strict_csp():
    e = env()
    st, h, p = req(e.port_small, "GET", "/")
    html = p.decode("utf-8")
    assert st == 200 and h["content-type"].startswith("text/html")
    assert '<html lang="de">' in html and "Nachricht an Aqua 2.0" in html and "<title>Aqua 2.0</title>" in html
    # keine Behauptungen über die Herkunft der Gewichte in der Oberfläche
    assert not re.search(r"(?i)von grund auf|eigene gewichte|eigene architektur|kern-server", html)
    assert not re.search(r">Kern<|'Kern'|· Kern|Kern (läuft|kennt|schreibt|wählt)|an Kern|von Kern", html)
    csp = h["content-security-policy"]
    assert "connect-src 'self'" in csp and "default-src 'none'" in csp
    script_src = re.search(r"script-src ([^;]+)", csp).group(1)
    assert "unsafe-inline" not in script_src and script_src.count("sha256-") == html.count("<script>")
    # komplett offline: keine externen Skripte, Stylesheets, Schriften oder Abrufe
    assert not re.search(r"<script[^>]+src=", html)
    assert not re.search(r"<link[^>]+rel=\"stylesheet\"", html)
    assert "@import" not in html and not re.search(r"url\(\s*['\"]?https?:", html)
    assert all(u.startswith("/") for u in re.findall(r"fetch\('([^']+)'", html))
    st, _, _ = req(e.port_small, "GET", "/favicon.ico")
    assert st == 204


def test_completion_non_stream():
    e = env()
    st, _, p = req(e.port_small, "POST", "/v1/chat/completions", chat_body(max_tokens=12))
    assert st == 200, p
    j = json.loads(p)
    assert j["object"] == "chat.completion" and j["model"] == "kern-klein"
    ch = j["choices"][0]
    assert ch["message"]["role"] == "assistant" and isinstance(ch["message"]["content"], str)
    assert ch["finish_reason"] in ("stop", "length")
    u = j["usage"]
    assert u["prompt_tokens"] > 0 and 1 <= u["completion_tokens"] <= 12
    assert u["total_tokens"] == u["prompt_tokens"] + u["completion_tokens"]
    assert j["kern"]["tokens_per_second"] >= 0 and j["kern"]["trimmed_messages"] == 0


def test_completion_stream_is_valid_sse_and_matches_non_stream():
    e = env()
    body = chat_body("Erzähl mir etwas.", max_tokens=20, seed=11)
    st, h, p = req(e.port_long, "POST", "/v1/chat/completions", dict(body, stream=True, stream_options={"include_usage": True}))
    assert st == 200 and h["content-type"].startswith("text/event-stream")
    events = sse_events(p)
    assert events[-1] == "[DONE]", events[-3:]
    objs = [json.loads(x) for x in events[:-1]]  # jedes Stück ist gültiges JSON
    assert objs[0]["choices"][0]["delta"].get("role") == "assistant"
    assert all(o["object"] == "chat.completion.chunk" for o in objs)
    finishes = [o["choices"][0]["finish_reason"] for o in objs if o["choices"] and o["choices"][0]["finish_reason"]]
    assert finishes and finishes[-1] in ("stop", "length")
    usage = [o for o in objs if o.get("usage")]
    assert len(usage) == 1 and usage[0]["choices"] == [] and usage[0]["usage"]["completion_tokens"] >= 1
    text = "".join(o["choices"][0]["delta"].get("content", "") for o in objs if o["choices"])
    # gleicher Seed: gestreamt und am Stück identisch
    st, _, p2 = req(e.port_long, "POST", "/v1/chat/completions", body)
    assert json.loads(p2)["choices"][0]["message"]["content"] == text


def test_text_completions_endpoint():
    e = env()
    st, _, p = req(e.port_small, "POST", "/v1/completions", {"prompt": "Es war einmal", "max_tokens": 5, "seed": 1})
    j = json.loads(p)
    assert st == 200 and j["object"] == "text_completion" and isinstance(j["choices"][0]["text"], str)
    assert j["usage"]["completion_tokens"] <= 5
    st, _, p = req(e.port_small, "POST", "/v1/completions", {"prompt": "Es war", "max_tokens": 4, "stream": True})
    ev = sse_events(p)
    assert st == 200 and ev[-1] == "[DONE]" and all("text" in json.loads(x)["choices"][0] for x in ev[:-1])
    assert req(e.port_small, "POST", "/v1/completions", {"prompt": {"x": 1}})[0] == 400


def test_request_validation_and_security():
    e = env()
    port = e.port_small
    cases = [
        (b"{kaputt", 400, "Ungültiges JSON"),
        (json.dumps({"messages": []}).encode(), 400, "messages"),
        (json.dumps({"messages": [{"role": "hacker", "content": "x"}]}).encode(), 400, "Rolle"),
        (json.dumps(chat_body(temperature="heiß")).encode(), 400, "temperature"),
        (json.dumps(chat_body(temperature=5)).encode(), 400, "temperature"),
        (json.dumps(chat_body(n=3)).encode(), 400, "n=1"),
        (json.dumps(chat_body(stop=[1, 2])).encode(), 400, "stop"),
    ]
    for raw, code, needle in cases:
        st, _, p = req(port, "POST", "/v1/chat/completions", raw=raw)
        j = json.loads(p)
        assert st == code and needle in j["error"]["message"], (st, j)
    assert req(port, "GET", "/gibtsnicht")[0] == 404
    assert req(port, "POST", "/v1/anderes", chat_body())[0] == 404
    # fremde Webseiten und DNS-Rebinding werden abgewiesen
    assert req(port, "POST", "/v1/chat/completions", chat_body(), headers={"Origin": "https://boese.example"})[0] == 403
    assert req(port, "GET", "/health", headers={"Host": "boese.example"})[0] == 403
    # CORS nur für localhost-Seiten
    st, h, _ = req(port, "OPTIONS", "/v1/chat/completions", headers={"Origin": "http://localhost:5173"})
    assert st == 204 and h.get("access-control-allow-origin") == "http://localhost:5173"
    st, h, _ = req(port, "OPTIONS", "/v1/chat/completions", headers={"Origin": "https://boese.example"})
    assert "access-control-allow-origin" not in h
    st, h, _ = req(port, "POST", "/v1/chat/completions", chat_body(max_tokens=2), headers={"Origin": "http://127.0.0.1:3000"})
    assert st == 200 and h.get("access-control-allow-origin") == "http://127.0.0.1:3000"


def test_content_parts_and_nfc():
    e = env()
    composed = unicodedata.normalize("NFC", "Grüße aus Köln, café")
    decomposed = unicodedata.normalize("NFD", composed)
    assert composed != decomposed
    a = e.small.build_prompt([{"role": "user", "content": decomposed}], 8).ids
    b = e.small.build_prompt([{"role": "user", "content": composed}], 8).ids
    assert a == b
    st, _, p = req(e.port_small, "POST", "/v1/chat/completions",
                   chat_body(max_tokens=2) | {"messages": [{"role": "user", "content": [{"type": "text", "text": "Hallo"}]}]})
    assert st == 200, p


# ============================================================================ Stopp-Texte, Abbruch, Sperre
def test_stop_filter_holds_back_only_possible_prefixes():
    f = _StopFilter(["</ende>", "###"])
    out, hit = f.push("Hallo Welt <")
    assert out == "Hallo Welt " and not hit
    out, hit = f.push("/en")
    assert out == "" and not hit
    out, hit = f.push("de> danach")
    assert out == "" and hit
    f = _StopFilter(["XYZ"])
    assert f.push("abX") == ("ab", False) and f.push("a") == ("Xa", False) and f.flush() == ""
    assert _StopFilter([]).push("frei") == ("frei", False)


def test_stop_strings_in_request():
    e = env()
    body = chat_body("Erzähl.", max_tokens=40, seed=3)
    full = json.loads(req(e.port_long, "POST", "/v1/chat/completions", body)[2])["choices"][0]["message"]["content"]
    assert len(full) > 6
    stop = full[4:7]
    j = json.loads(req(e.port_long, "POST", "/v1/chat/completions", dict(body, stop=[stop]))[2])
    got = j["choices"][0]["message"]["content"]
    assert stop not in got and full.startswith(got) and j["choices"][0]["finish_reason"] == "stop"


def test_client_disconnect_stops_generation():
    e = env()
    old = e.long.stop_ids
    e.long.stop_ids = set()  # Zufallsmodell darf nicht zufällig früh stoppen
    try:
        e.srv_long.last_finish = None
        body = json.dumps(chat_body("Schreib sehr viel.", max_tokens=3500, stream=True)).encode()
        s = socket.create_connection(("127.0.0.1", e.port_long), timeout=30)
        s.sendall(b"POST /v1/chat/completions HTTP/1.1\r\nHost: 127.0.0.1\r\nContent-Type: application/json\r\n"
                  b"Content-Length: " + str(len(body)).encode() + b"\r\n\r\n" + body)
        buf = b""
        while buf.count(b"data: ") < 8:
            chunk = s.recv(65536)
            assert chunk, "Server hat die Verbindung zu früh beendet"
            buf += chunk
        assert buf.startswith(b"HTTP/1.0 200")
        s.close()  # wie der Stopp-Knopf im Browser
        t0 = time.time()
        while e.srv_long.last_finish is None and time.time() - t0 < 10:
            time.sleep(0.05)
        fin = e.srv_long.last_finish
        assert fin is not None, "Erzeugung lief nach dem Trennen weiter"
        assert fin["finish_reason"] == "cancelled" and fin["completion_tokens"] < 3500, fin
        assert json.loads(req(e.port_long, "GET", "/health")[2])["busy"] is False
    finally:
        e.long.stop_ids = old


def test_only_one_generation_at_a_time():
    e = env()
    g = e.small.chat([{"role": "user", "content": "Hallo"}], GenParams(max_tokens=8))
    try:
        assert e.small.busy
        try:
            e.small.chat([{"role": "user", "content": "Zweite"}], GenParams(max_tokens=4), timeout=0.05)
            raise AssertionError("zweite Erzeugung hätte warten müssen")
        except BackendBusy as ex:
            assert "gerade" in str(ex)
        old = e.small.lock_timeout
        e.small.lock_timeout = 0.05
        try:
            st, _, p = req(e.port_small, "POST", "/v1/chat/completions", chat_body(max_tokens=2))
            assert st == 503 and json.loads(p)["error"]["type"] == "server_busy"
        finally:
            e.small.lock_timeout = old
    finally:
        g.close()
    assert not e.small.busy


def test_generation_cancel_and_stats():
    e = env()
    old = e.long.stop_ids
    e.long.stop_ids = set()
    try:
        g = e.long.chat([{"role": "user", "content": "Hallo"}], GenParams(max_tokens=500, seed=1))
        with g:
            for i, _ in enumerate(g):
                if i == 4:
                    g.cancel()
        assert g.finish_reason == "cancelled" and 5 <= g.completion_tokens < 500
        g = e.long.chat([{"role": "user", "content": "Hallo"}], GenParams(max_tokens=9, seed=1))
        text = g.text()
        assert g.finish_reason == "length" and g.completion_tokens == 9 and isinstance(text, str)
        assert g.tokens_per_second > 0 and g.usage()["prompt_tokens"] == g.prompt_tokens
        g = e.long.complete("Es war einmal", GenParams(max_tokens=6, seed=2))
        assert isinstance(g.text(), str) and g.completion_tokens == 6
    finally:
        e.long.stop_ids = old
    assert not e.long.busy


# ============================================================================ Antwortqualität
@contextlib.contextmanager
def scripted_forward(logits_for_step):
    """Ersetzt den Vorwärtsdurchlauf der Erzeugung: ``logits_for_step(i, vocab)`` bestimmt das i-te neue Token."""
    original, step = kgenerate._forward, {"i": 0}

    def fake(model, tokens, caches, pos):
        if pos == 0:  # neue Antwort
            step["i"] = 0
        logits = logits_for_step(step["i"], model.cfg.vocab_size)
        step["i"] += 1
        return logits.view(1, 1, -1), caches

    kgenerate._forward = fake
    try:
        yield
    finally:
        kgenerate._forward = original


def _favour(*scores):
    def logits(i, vocab):
        z = torch.zeros(vocab)
        for token, value in scores:
            z[token] = value
        return z
    return logits


def test_repetition_penalty_only_on_generated_tokens():
    """Die Strafe darf die Token der Frage nicht treffen (Korrigieren, Code reparieren, SVG/HTML)."""
    assert inspect.signature(generate_stream).parameters["repetition_penalty"].default == 1.0
    e = env()
    a, b = 5, 6
    with scripted_forward(_favour((a, 10.0), (b, 9.0))):
        # a steht dreimal in der Eingabe und bleibt trotzdem das erste Token; erst seine eigene Ausgabe zählt
        assert generate(e.small.model, [a, a, a], max_new_tokens=3, temperature=0, repetition_penalty=1.5) == [a, b, a]
        assert generate(e.small.model, [a, a, a], max_new_tokens=3, temperature=0) == [a, a, a]


def _first_loop(ids):
    guard = LoopGuard()
    for i, token in enumerate(ids, 1):
        period = guard.push(token)
        if period:
            return i, period
    return None


def test_loop_guard_thresholds():
    assert inspect.signature(generate_stream).parameters["loop_guard"].default is True
    assert _first_loop([7] * 255) is None and _first_loop([7] * 400) == (256, 1)
    assert _first_loop([1, 2, 3] * 100) == (256, 3)
    assert _first_loop(list(range(100, 130)) * 11 + list(range(100, 129))) is None  # Periode 30, 359 Token
    assert _first_loop(list(range(100, 130)) * 20) == (360, 30)  # zwölf Wiederholungen
    assert _first_loop(list(range(200, 264)) * 13) == (768, 64)
    assert _first_loop(list(range(300, 365)) * 20) is None  # längere Perioden werden nicht geprüft
    assert _first_loop(list(range(50)) + [1, 2] * 200) == (50 + 256, 2)  # der Vorlauf zählt nicht
    assert _first_loop(([1, 2, 3, 4] * 60 + [1, 2, 3, 5]) * 3) is None  # eine Abweichung setzt zurück
    assert _first_loop([1, 2, 3, 4] * 70) == (256, 4)


def test_loop_guard_keeps_legitimate_output():
    """Echte Tokenizer: Tabellen, SVG mit ähnlichen Zeilen und eingerückter Code bleiben vollständig."""
    e = env()
    legit = {
        "tabelle": "| " + " | ".join(f"S{i}" for i in range(30)) + " |\n|" + "---|" * 30 + "\n",
        "tabelle_ausgerichtet": "|" + ":------|" * 20 + "\n",
        "trennlinien": "-" * 400 + "\n" + "=" * 400 + "\n",
        "svg": "<svg>\n" + "".join(f'  <rect x="{i * 10}" y="20" width="8" height="30" fill="#4a7"/>\n'
                                  for i in range(40)) + "</svg>",
        "einrueckung": "".join("    " * d + f"if x > {d}:\n" for d in range(12)) + "    " * 12 + "pass\n" +
                       "".join(f"        werte[{i}] = {i}\n" for i in range(40)),
        "json": "[\n" + ",\n".join(f'  {{"id": {i}, "aktiv": true}}' for i in range(40)) + "\n]",
    }
    loops = {"satz": "Das ist gut. " * 200, "wort": "ja " * 600, "zeile": "    print(i)\n" * 100}
    paths = [e.tok_path, os.path.join(ROOT, "kern", "assets", "tokenizer.json")]
    for path in [p for p in paths if os.path.exists(p)]:
        tok = Tokenizer.load(path)
        for name, text in legit.items():
            assert _first_loop(tok.encode(text)) is None, (name, path)
        for name, text in loops.items():
            assert _first_loop(tok.encode(text)), (name, path)
    # Gleiche Blöcke, wie sie in fertigem Code vorkommen (mit den früheren Schwellen 4/96 abgeschnitten);
    # gemessen mit dem Tokenizer des Modells.
    karte = ('  <div class="card">\n    <h3>Titel</h3>\n    <p>Lorem ipsum dolor sit amet.</p>\n  </div>\n')
    blocks = {
        "null_matrix": "const feld = [\n" + "  [0, 0, 0, 0, 0, 0, 0, 0],\n" * 8 + "];\n",
        "leere_divs": '<div class="box"></div>\n' * 16,
        "karten": '<div class="grid">\n' + karte * 8 + "</div>\n",
        "leere_zeilen": "| Name | Alter | Ort |\n|------|-------|-----|\n" + "|      |       |     |\n" * 15,
        "nullen": "[" + ", ".join(["0"] * 64) + "]",
    }
    tok = Tokenizer.load(paths[1])
    for name, text in blocks.items():
        assert _first_loop(tok.encode(text)) is None, name


def test_loop_guard_ends_answer_in_backend_and_server():
    e = env()
    cycle = [10, 11, 12]

    def looping(i, vocab):
        return _favour((cycle[i % 3], 20.0))(i, vocab)

    old = e.long.stop_ids
    e.long.stop_ids = set()
    try:
        with scripted_forward(looping):
            periods = []
            out = generate(e.long.model, [1, 2], max_new_tokens=300, temperature=0, on_loop=periods.append)
            assert len(out) == 256 and periods == [3], (len(out), periods)
            assert len(generate(e.long.model, [1, 2], max_new_tokens=300, temperature=0, loop_guard=False)) == 300
            g = e.long.chat([{"role": "user", "content": "Hallo"}], GenParams(max_tokens=300, temperature=0))
            g.text()
            assert g.finish_reason == "repetition" and g.completion_tokens == 256, (g.finish_reason, g.completion_tokens)
            assert "wegen Wiederholung beendet" in kchat._stats_line(g)
            # Server: OpenAI-Clients sehen "stop", der genaue Grund steht in "kern"
            body = chat_body(max_tokens=300, temperature=0)
            j = json.loads(req(e.port_long, "POST", "/v1/chat/completions", body)[2])
            assert j["choices"][0]["finish_reason"] == "stop" and j["kern"]["finish_reason"] == "repetition", j
            p = req(e.port_long, "POST", "/v1/chat/completions",
                    dict(body, stream=True, stream_options={"include_usage": True}))[2]
            objs = [json.loads(x) for x in sse_events(p)[:-1]]
            finishes = [o["choices"][0]["finish_reason"] for o in objs if o["choices"] and o["choices"][0]["finish_reason"]]
            assert finishes == ["stop"] and objs[-1]["kern"]["finish_reason"] == "repetition"
            j = json.loads(req(e.port_long, "POST", "/v1/chat/completions",
                               dict(body, max_tokens=300, loop_guard=False))[2])
            assert j["usage"]["completion_tokens"] == 300 and j["choices"][0]["finish_reason"] == "length", j
            st, _, p = req(e.port_long, "POST", "/v1/chat/completions", dict(body, loop_guard="nein"))
            assert st == 400 and "loop_guard" in json.loads(p)["error"]["message"]
    finally:
        e.long.stop_ids = old
    assert not e.long.busy


def test_default_length_and_room_for_history():
    from kern.__main__ import _parser
    d = GenParams()
    assert (d.max_tokens, d.repetition_penalty, d.loop_guard) == (1024, 1.0, True)
    p = parse_params({})
    assert (p.max_tokens, p.repetition_penalty, p.loop_guard) == (1024, 1.0, True)
    a = _parser().parse_args(["chat", "x"])
    assert (a.max_tokens, a.repetition_penalty) == (1024, 1.0)
    e = env()
    assert json.loads(req(e.port_long, "GET", "/health")[2])["default_max_tokens"] == 1024
    hello = [{"role": "user", "content": "Hallo"}]
    assert e.long.build_prompt(hello, d.max_tokens).max_new == 1024
    plan = e.small.build_prompt(hello, d.max_tokens)  # Kontext 128: auf den freien Platz begrenzt
    assert 80 < plan.max_new and len(plan.ids) + plan.max_new <= e.small.max_seq_len
    # Eine große Antwortgrenze verdrängt den Verlauf nicht (höchstens ein Viertel des Kontexts freihalten)
    hist = []
    for i in range(250):
        hist += [{"role": "user", "content": f"Frage {i}: Was ist ein Baum und wie wächst er?"},
                 {"role": "assistant", "content": f"Antwort {i}: Eine Pflanze mit Holz, die Jahresringe bildet."}]
    hist.append({"role": "user", "content": "Und jetzt?"})
    short, long = e.long.build_prompt(hist, 512), e.long.build_prompt(hist, 2048)
    assert short.max_new == 512 and 4096 - 512 - 200 < len(short.ids) <= 4096 - 512
    assert 4096 - 1024 - 200 < len(long.ids) <= 4096 - 1024 and 1024 <= long.max_new <= 4096 - len(long.ids)


# ============================================================================ Kürzen des Verlaufs
def test_prompt_rendering_matches_chatml():
    e = env()
    msgs = [{"role": "system", "content": "Kurz."}, {"role": "user", "content": "Hallo"},
            {"role": "assistant", "content": "Hi!"}, {"role": "user", "content": "Wie geht's?"}]
    plan = e.small.build_prompt(msgs, 16)
    assert plan.ids == e.small.tok.render_chat(msgs) and plan.trimmed_messages == 0 and not plan.truncated
    assert plan.max_new == 16


def test_prompt_trimming_drops_oldest_but_keeps_system_and_last():
    e = env()
    b, tok = e.small, e.small.tok
    hist = [{"role": "system", "content": "Kurz."}]
    for i in range(12):
        hist += [{"role": "user", "content": f"Frage Nummer {i}: Was ist ein Baum?"},
                 {"role": "assistant", "content": f"Antwort {i}: Eine Pflanze mit Holz."}]
    hist.append({"role": "user", "content": "Letzte Frage?"})
    plan = b.build_prompt(hist, 32)
    assert len(plan.ids) + plan.max_new <= b.max_seq_len and plan.max_new == 32
    assert plan.trimmed_messages > 0 and not plan.truncated
    sys_ids = tok.render_chat(hist[:1], add_generation_prompt=False)
    assert plan.ids[:len(sys_ids)] == sys_ids  # Systemanweisung bleibt vorn
    tail = tok.render_chat(hist[-1:], add_generation_prompt=True)
    assert plan.ids[-len(tail):] == tail  # letzte Frage bleibt hinten
    after_sys = plan.ids[len(sys_ids):]
    user_head = [tok.im_start_id] + tok.encode("user")
    assert after_sys[:len(user_head)] == user_head  # keine Antwort ohne Frage am Anfang
    # Über den Server: Kürzung wird gemeldet, Kontext wird eingehalten
    st, _, p = req(e.port_small, "POST", "/v1/chat/completions",
                   {"messages": hist[1:], "max_tokens": 32, "seed": 1})
    j = json.loads(p)
    assert st == 200 and j["kern"]["trimmed_messages"] > 0
    assert j["usage"]["prompt_tokens"] + 32 <= 128


def test_prompt_trimming_cuts_overlong_message_and_huge_system():
    e = env()
    b, tok = e.small, e.small.tok
    long_text = " ".join(f"Wort{i}" for i in range(400)) + " ENDE"
    plan = b.build_prompt([{"role": "system", "content": "Kurz."}, {"role": "user", "content": long_text}], 64)
    assert plan.truncated and len(plan.ids) + plan.max_new <= b.max_seq_len
    assert plan.max_new >= 16  # Antwortlänge wird höchstens bis auf ein Achtel gesenkt
    assert tok.decode(plan.ids).rstrip().endswith("ENDE<|im_end|>\n<|im_start|>assistant")
    huge = "Regel. " * 300
    plan = b.build_prompt([{"role": "system", "content": huge}, {"role": "user", "content": "Hallo"}], 16)
    assert plan.trimmed_messages == 1 and len(plan.ids) + plan.max_new <= b.max_seq_len
    assert plan.ids == tok.render_chat([{"role": "user", "content": "Hallo"}])


# ============================================================================ OpenAI-Backend (gegen den eigenen Server)
def test_openai_backend_against_own_server_and_proxy():
    e = env()
    ob = OpenAIBackend(f"http://127.0.0.1:{e.port_long}/v1")
    assert ob.model == "kern-lang" and "kern-lang" in ob.models()
    g = ob.chat([{"role": "user", "content": "Hallo"}], GenParams(max_tokens=10, seed=5))
    text = g.text()
    assert isinstance(text, str) and g.prompt_tokens > 0 and 1 <= g.completion_tokens <= 10
    g = ob.complete("Es war einmal", GenParams(max_tokens=4))
    assert g.text() is not None
    # Ein zweiter Kern-Server leitet an den ersten weiter (wie bei Ollama)
    e.srv_proxy = _start(ob, SHORT_SYSTEM)
    port = e.srv_proxy.server_address[1]
    st, h, p = req(port, "POST", "/v1/chat/completions", chat_body(max_tokens=8, stream=True))
    assert st == 200 and sse_events(p)[-1] == "[DONE]"
    assert json.loads(req(port, "GET", "/health")[2])["backend"] == "openai"
    try:
        OpenAIBackend("http://127.0.0.1:9/v1", "x").chat([{"role": "user", "content": "x"}])
        raise AssertionError("nicht erreichbarer Server muss einen Fehler melden")
    except kchat.BackendError as ex:
        assert "nicht erreichbar" in str(ex)


# ============================================================================ Robustheit (Review)
class _FailingBackend:
    """Backend, das nach einem Stück mit einem unerwarteten Fehler abbricht (wie ein Absturz im Modell)."""
    kind, name, max_seq_len, busy = "test", "kaputt", 64, False

    def info(self):
        return {"backend": self.kind, "model": self.name, "max_seq_len": self.max_seq_len}

    def chat(self, messages, params=None, timeout=None):
        if messages[-1]["content"] == "sofort":
            raise RuntimeError("Start kaputt")

        def run(g):
            yield "Hallo"
            raise RuntimeError("Modell kaputt")
        return kchat.Generation(run)

    complete = None


def test_seed_range_and_internal_errors_are_reported():
    e = env()
    for seed in (2 ** 70, -(2 ** 70), -1, 2 ** 64 - 1):  # früher: Absturz in torch.Generator.manual_seed
        st, _, p = req(e.port_small, "POST", "/v1/chat/completions", chat_body(seed=seed, max_tokens=3), timeout=20)
        assert st == 200, (seed, p)
        st, _, p = req(e.port_small, "POST", "/v1/chat/completions", chat_body(seed=seed, max_tokens=3, stream=True))
        assert st == 200 and sse_events(p)[-1] == "[DONE]", (seed, p[-200:])
    a = req(e.port_small, "POST", "/v1/chat/completions", chat_body(seed=2 ** 70 + 5, max_tokens=6))[2]
    b = req(e.port_small, "POST", "/v1/chat/completions", chat_body(seed=5, max_tokens=6))[2]
    assert json.loads(a)["choices"][0]["message"]["content"] == json.loads(b)["choices"][0]["message"]["content"]
    assert req(e.port_small, "POST", "/v1/chat/completions", chat_body(n=None, max_tokens=2))[0] == 200
    # Unerwartete Fehler: verständliche Meldung statt abgebrochener Verbindung; Server läuft weiter
    srv = _start(_FailingBackend(), "")
    port = srv.server_address[1]
    try:
        st, _, p = req(port, "POST", "/v1/chat/completions", chat_body("x"))
        j = json.loads(p)
        assert st == 500 and "Interner Fehler" in j["error"]["message"] and "Modell kaputt" in j["error"]["message"], j
        st, _, p = req(port, "POST", "/v1/chat/completions", chat_body("x", stream=True))
        ev = sse_events(p)
        assert st == 200 and ev[-1] == "[DONE]" and json.loads(ev[1])["choices"][0]["delta"]["content"] == "Hallo"
        assert "Modell kaputt" in json.loads(ev[-2])["error"]["message"]
        st, _, p = req(port, "POST", "/v1/chat/completions", chat_body("sofort"))
        assert st == 500 and "Start kaputt" in json.loads(p)["error"]["message"]
        assert req(port, "GET", "/health")[0] == 200
    finally:
        srv.shutdown()
        srv.server_close()
    # Python-API: unsinnige Werte werden abgewiesen statt im Modell NaN zu erzeugen
    for bad in (GenParams(repetition_penalty=0), GenParams(temperature=-1)):
        try:
            e.small.chat([{"role": "user", "content": "x"}], bad)
            raise AssertionError("ungültige Parameter angenommen")
        except ValueError as ex:
            assert "muss" in str(ex) or "darf" in str(ex)
    assert not e.small.busy


def test_server_uses_cli_defaults():
    """--temperature, --top-k usw. von 'python -m kern serve' gelten für Anfragen ohne eigene Werte."""
    e = env()
    srv = make_server(e.small, port=0, system_prompt="", quiet=True,
                      defaults=GenParams(temperature=0.0, max_tokens=5, repetition_penalty=1.0))
    threading.Thread(target=srv.serve_forever, kwargs={"poll_interval": 0.1}, daemon=True).start()
    port = srv.server_address[1]
    try:
        body = {"messages": [{"role": "user", "content": "Hallo"}]}
        outs = {json.loads(req(port, "POST", "/v1/chat/completions", dict(body, seed=s))[2])["choices"][0]["message"]["content"]
                for s in (1, 2, 3)}
        assert len(outs) == 1, outs  # Temperatur 0 aus den Vorgaben: immer dieselbe Antwort
        j = json.loads(req(port, "POST", "/v1/chat/completions", body)[2])
        assert j["usage"]["completion_tokens"] <= 5
        assert json.loads(req(port, "GET", "/health")[2])["default_max_tokens"] == 5
        greedy = json.loads(req(port, "POST", "/v1/chat/completions",
                                dict(body, temperature=0, repetition_penalty=1.0, max_tokens=5))[2])
        assert greedy["choices"][0]["message"]["content"] in outs
    finally:
        srv.shutdown()
        srv.server_close()


def test_host_check_against_dns_rebinding():
    from kern.server import host_allowed
    own = {"localhost", "meinpc", "meinpc.fritz.box"}
    for h in ("127.0.0.1:8000", "localhost", "LOCALHOST:1", "[::1]:8000", "app.localhost", ""):
        assert host_allowed(h, True, own), h
    for h in ("boese.example", "localhost.boese.example", "127.0.0.1@boese.example", "192.168.1.5:8000", "meinpc"):
        assert not host_allowed(h, True, own), h
    # Bindung ans Netzwerk (--host 0.0.0.0): IP-Adressen, eigene und lokale Namen ja, fremde DNS-Namen nein
    for h in ("192.168.1.5:8000", "[fe80::1]:8000", "10.0.0.2", "meinpc:8000", "MeinPC.fritz.box", "drucker.local", "localhost"):
        assert host_allowed(h, False, own), h
    for h in ("boese.example:8000", "localhost.boese.example", "127.0.0.1.nip.io", "x@boese.example"):
        assert not host_allowed(h, False, own), h


def test_log_escapes_control_characters():
    e = env()
    import io
    buf, old_err, old_q = io.StringIO(), sys.stderr, e.srv_small.quiet
    sys.stderr, e.srv_small.quiet = buf, False
    try:
        s = socket.create_connection(("127.0.0.1", e.port_small), timeout=10)
        s.sendall(b"GET /\x1b[2J\x1b]0;boese\x07 HTTP/1.0\r\nHost: 127.0.0.1\r\n\r\n")
        while s.recv(65536):
            pass
        s.close()
        time.sleep(0.2)
    finally:
        sys.stderr, e.srv_small.quiet = old_err, old_q
    log = buf.getvalue()
    assert "\\x1b[2J" in log and "\x1b" not in log and "\x07" not in log, repr(log)


def test_openai_backend_tolerates_odd_servers():
    """Fremde Server: kaputte Stücke werden übersprungen, stream_options wird bei 400 weggelassen."""
    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
    seen = []

    class Fake(BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def do_GET(self):
            body = b"kein json" if self.path.endswith("/kaputt/models") else b'{"data": [{"id": "fremd"}]}'
            self.send_response(200)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_POST(self):
            payload = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            seen.append(payload)
            if "stream_options" in payload:
                msg = b'{"error": {"message": "unknown field stream_options"}}'
                self.send_response(400)
                self.send_header("Content-Length", str(len(msg)))
                self.end_headers()
                self.wfile.write(msg)
                return
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream")
            self.end_headers()
            for ev in ("5", "[]", '"text"', '{"choices": 7}', '{"choices": [1, {"delta": "x"}, {"delta": {"content": "Hal"}}]}',
                       '{"choices": [{"delta": {"content": "lo"}, "finish_reason": "length"}]}', '{"usage": {"prompt_tokens": "viel"}}',
                       "[DONE]"):
                self.wfile.write(f"data: {ev}\n\n".encode())
            self.wfile.flush()

    srv = ThreadingHTTPServer(("127.0.0.1", 0), Fake)
    srv.handle_error = lambda request, addr: None  # Client schließt absichtlich früh (g.close() ohne Lesen)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_address[1]}/v1"
    try:
        ob = OpenAIBackend(base)
        assert ob.model == "fremd"
        g = ob.chat([{"role": "user", "content": "x"}], GenParams(max_tokens=5))
        assert g.text() == "Hallo" and g.finish_reason == "length"
        assert "stream_options" in seen[0] and "stream_options" not in seen[1]
        g = ob.chat([{"role": "user", "content": "x"}])
        g.close()  # nie gelesen: Verbindung wird trotzdem geschlossen
        try:
            OpenAIBackend(base + "/kaputt")
            raise AssertionError("ungültiges JSON muss gemeldet werden")
        except kchat.BackendError as ex:
            assert "kein gültiges JSON" in str(ex)
    finally:
        srv.shutdown()
        srv.server_close()


def test_local_backend_errors_are_german():
    e = env()
    bad = os.path.join(e.tmp, "kaputt")

    def variant(name, change):
        d = os.path.join(bad, name)
        shutil.copytree(e.dir_small, d)
        change(d)
        return d

    def expect(d, needle, **kw):
        try:
            LocalBackend(d, **kw)
            raise AssertionError(f"{d} hätte nicht laden dürfen")
        except kchat.BackendError as ex:
            assert needle in str(ex), str(ex)

    def hf_tokenizer(d):
        with open(os.path.join(d, "tokenizer.json"), "w") as f:
            f.write('{"version": "1.0", "model": {"type": "BPE"}}')

    def wrong_shape(d):
        with open(os.path.join(d, "config.json")) as f:
            cfg = json.load(f)
        cfg["d_model"] = 128
        with open(os.path.join(d, "config.json"), "w") as f:
            json.dump(cfg, f)

    def broken_npz(d):
        with open(os.path.join(d, "params.npz"), "wb") as f:
            f.write(b"kaputt")

    expect(variant("hf", hf_tokenizer), "kein Aqua-2.0-Tokenizer")
    expect(variant("form", wrong_shape), "passen nicht zu config.json")
    expect(variant("npz", broken_npz), "konnte nicht geladen werden")
    expect(e.dir_small, "Unbekanntes Gerät", device="quatsch")
    if not torch.cuda.is_available():
        expect(e.dir_small, "keine NVIDIA-GPU", device="cuda")


def test_stop_texts_nfc_and_chat_stop_tokens():
    nfd = unicodedata.normalize("NFD", "Köln")
    f = _StopFilter([nfd])
    out, hit = f.push(unicodedata.normalize("NFC", "Gruß aus Köln!"))
    assert hit and out == "Gruß aus "
    e = env()
    tok = e.small.tok
    assert {tok.im_end_id, tok.eot_id, tok.im_start_id} <= e.small.stop_ids  # neue Runde = Ende der Antwort


def test_cli_messages_are_german():
    import argparse
    import contextlib
    import io
    from kern.__main__ import main
    before = argparse._
    for args, needle in ((["chat", "--temperature", "heiß"], "ungültiger Wert 'heiß' (erwartet: Zahl)"),
                         (["chat", "--quatsch"], "unbekannte Argumente: --quatsch"),
                         (["machwas"], "ungültige Auswahl: 'machwas'"),
                         (["chat", "--seed"], "erwartet einen Wert"),
                         (["chat", "--repetition-penalty", "0", "--model", "x"], "--repetition-penalty muss größer als 0"),
                         (["chat", "--top-k", "-1", "--model", "x"], "--top-k darf nicht negativ")):
        err = io.StringIO()
        with contextlib.redirect_stderr(err):
            try:
                main(args)
                raise AssertionError(f"{args} hätte scheitern müssen")
            except SystemExit as ex:
                text = err.getvalue() + (ex.code if isinstance(ex.code, str) else "")
        assert needle in text and "error" not in text and "invalid" not in text, (args, text)
    assert argparse._ is before  # Übersetzung gilt nur während main()
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        try:
            main(["serve", "--help"])
        except SystemExit:
            pass
    assert "Aufruf:" in out.getvalue() and "--temperature T" in out.getvalue() and "usage" not in out.getvalue()


# ============================================================================ Terminal und Kommandozeile
def _run(args, stdin=None, timeout=180):
    envv = dict(os.environ, PYTHONPATH=ROOT, NO_COLOR="1")
    return subprocess.run([sys.executable, "-m", "kern"] + args, input=stdin, capture_output=True, text=True,
                          cwd=ROOT, env=envv, timeout=timeout)


def test_cli_one_shot_repl_and_generate():
    e = env()
    r = _run(["chat", "--model", e.dir_small, "--max-tokens", "8", "--stats", "Hallo Kern"])
    assert r.returncode == 0, r.stderr
    assert "Token" in r.stderr and "Token/s" in r.stderr
    script = "/hilfe\n/temp 0,3\n/temp heiß\n/system Sei knapp.\n/system\nHallo\n/neu\n/unbekannt\n/ende\n"
    r = _run(["chat", "--model", e.dir_small, "--max-tokens", "6"], stdin=script)
    out = r.stdout
    assert r.returncode == 0, r.stderr
    for needle in ("/neu", "Temperatur ist jetzt 0,30.", "Bitte eine Zahl zwischen 0 und 2", "Systemanweisung gesetzt.",
                   "Systemanweisung: Sei knapp.", "Aqua 2.0 ›", "Neues Gespräch.", "Unbekannter Befehl /unbekannt"):
        assert needle in out, (needle, out)
    r = _run(["generate", "--model", e.dir_small, "--max-tokens", "5", "Es war einmal"])
    assert r.returncode == 0, r.stderr
    r = _run(["--help"])
    assert "Aufruf:" in r.stdout and "serve" in r.stdout
    r = _run(["chat"])
    assert r.returncode != 0 and "--model" in (r.stderr + r.stdout)
    r = _run(["chat", "--model", os.path.join(e.tmp, "fehlt"), "x"])
    assert r.returncode == 1 and "nicht gefunden" in r.stderr


# ============================================================================ Oberfläche im Browser
DEMO_MD = """Hier ist **fett**, *kursiv*, `inline` und ~~weg~~.

### Überschrift

1. eins
2. zwei
   - verschachtelt

> Zitat

| Spalte | Zahl |
|:--|--:|
| a | 1 |

```python
def hallo(name: str) -> str:
    # Gruß
    return f"Hallo {name}" if name else None
```

```js
const x = 42; // Antwort
```

<img src=x onerror="window.__xss=1"> [böse](javascript:window.__xss=2) [gut](https://example.org/pfad)
<script>window.__xss=3</script>"""


def wait_js(pg, expr, timeout=30.0):
    """Wartet, bis ``expr`` im Browser wahr ist. (Playwrights wait_for_function nutzt eval, das die strenge
    Content-Security-Policy der Oberfläche zu Recht verbietet; evaluate läuft über das DevTools-Protokoll.)"""
    t0 = time.time()
    while time.time() - t0 < timeout:
        if pg.evaluate(expr):
            return
        time.sleep(0.05)
    raise AssertionError(f"Zeitüberschreitung beim Warten auf: {expr}")


def _shots_dir():
    d = os.environ.get("KERN_TEST_SHOTS") or os.path.join(env().tmp, "shots")
    os.makedirs(d, exist_ok=True)
    return d


def test_web_ui_in_browser():
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        print("  übersprungen: Playwright fehlt (pip install playwright)")
        return
    e = env()
    url = f"http://127.0.0.1:{e.port_long}/"
    shots = _shots_dir()
    errors = []
    with sync_playwright() as p:
        try:
            browser = p.chromium.launch()
        except Exception as ex:  # pragma: no cover
            print(f"  übersprungen: Chromium startet nicht ({ex})")
            return
        ctx = browser.new_context(viewport={"width": 1440, "height": 900}, color_scheme="light")
        try:
            ctx.grant_permissions(["clipboard-read", "clipboard-write"], origin=url[:-1])
        except Exception:
            pass
        pg = ctx.new_page()
        pg.on("console", lambda m: errors.append(f"{m.type}: {m.text}") if m.type in ("error", "warning") else None)
        pg.on("pageerror", lambda ex: errors.append(f"pageerror: {ex}"))
        pg.goto(url)
        pg.wait_for_selector(".intro h2")
        wait_js(pg, "document.querySelector('#fakten').textContent.includes('kern-lang')")
        assert pg.title() == "Aqua 2.0"
        assert pg.inner_text(".intro h2") == "Aqua 2.0" and pg.inner_text(".brand") == "Aqua 2.0"
        assert pg.get_attribute("#eingabe", "placeholder") == "Nachricht an Aqua 2.0"

        # 1) Nachricht senden, gestreamte Antwort erscheint
        pg.fill("#eingabe", "Hallo Kern, wer bist du?")
        with pg.expect_request("**/v1/chat/completions") as sent:
            pg.keyboard.press("Enter")
        body = sent.value.post_data_json
        assert body["max_tokens"] == 1024 and body["repetition_penalty"] == 1.0, body
        pg.wait_for_selector(".msg-user .text")
        pg.wait_for_selector(".msg-kern:not(.streaming) .stats", timeout=30000)
        assert pg.inner_text(".msg-user .text") == "Hallo Kern, wer bist du?"
        assert "Token" in pg.inner_text(".msg-kern .stats")
        assert pg.eval_on_selector(".msg-kern .text", "e => e.textContent.length") > 0
        assert pg.eval_on_selector("#liste", "e => e.querySelectorAll('.conv').length") == 1
        saved = pg.evaluate("JSON.parse(localStorage.getItem('kern.unterhaltungen.v1'))")
        assert len(saved["chats"]) == 1 and len(saved["chats"][0]["messages"]) == 2

        # 2) Umschalt+Enter macht eine neue Zeile statt zu senden
        pg.fill("#eingabe", "Zeile 1")
        pg.keyboard.press("Shift+Enter")
        pg.keyboard.type("Zeile 2")
        assert pg.input_value("#eingabe") == "Zeile 1\nZeile 2"
        pg.fill("#eingabe", "")

        # 3) Stopp mit Esc während des Streamens
        old = e.long.stop_ids
        e.long.stop_ids = set()
        try:
            pg.evaluate("""() => { const s = JSON.parse(localStorage.getItem('kern.einstellungen.v1') || '{}');
                s.max_tokens = 4000; localStorage.setItem('kern.einstellungen.v1', JSON.stringify(s)); }""")
            pg.reload()
            pg.wait_for_selector(".msg-kern .stats")
            e.srv_long.last_finish = None
            pg.fill("#eingabe", "Schreib bitte sehr lange.")
            pg.keyboard.press("Enter")
            pg.wait_for_selector(".msg-kern.streaming")
            wait_js(pg, "document.querySelectorAll('.msg-kern')[1].textContent.length > 40")
            assert pg.is_visible("#stopp") and not pg.is_visible("#senden")
            pg.screenshot(path=os.path.join(shots, "ui-streaming.png"))
            pg.keyboard.press("Escape")
            pg.wait_for_selector(".msg-kern:not(.streaming) >> nth=1")
            wait_js(pg, "document.querySelectorAll('.msg-kern .stats')[1].textContent.includes('abgebrochen')")
            t0 = time.time()
            while e.srv_long.last_finish is None and time.time() - t0 < 10:
                time.sleep(0.05)
            assert e.srv_long.last_finish and e.srv_long.last_finish["finish_reason"] == "cancelled"
        finally:
            e.long.stop_ids = old
        assert pg.is_visible("#senden")

        # 4) Neu erzeugen und Bearbeiten
        before = pg.eval_on_selector_all(".msg", "els => els.length")
        pg.click(".msg-kern:last-child [data-act=regen]")
        wait_js(pg, "!document.querySelector('.streaming') && document.querySelectorAll('.msg').length === %d" % before)
        pg.click(".msg-user >> nth=0 >> [data-act=edit]")
        pg.fill(".editor textarea", "Bearbeitete Frage")
        pg.click("[data-act=edit-send]")
        wait_js(pg, "document.querySelectorAll('.msg').length === 2 && !document.querySelector('.streaming')")
        assert pg.inner_text(".msg-user .text") == "Bearbeitete Frage"

        # 5) Markdown sicher darstellen (Nachricht wird eingespeist)
        pg.evaluate("""md => { const s = JSON.parse(localStorage.getItem('kern.unterhaltungen.v1'));
            s.chats.unshift({id: 'md1', title: 'Markdown-Test', auto: false, created: Date.now(), updated: Date.now() + 1000,
              messages: [{role: 'user', content: 'Zeig Markdown'}, {role: 'assistant', content: md,
                stats: {tokens: 321, tps: 20, seconds: 16, finish: 'stop'}}]});
            s.activeId = 'md1'; localStorage.setItem('kern.unterhaltungen.v1', JSON.stringify(s)); }""", DEMO_MD)
        pg.reload()
        pg.wait_for_selector(".code")
        md = ".msg-kern .md"
        assert pg.eval_on_selector_all(md + " .code", "els => els.length") == 2
        assert pg.inner_text(md + " .code-lang >> nth=0") == "Python"
        assert pg.inner_text(md + " .code-lang >> nth=1") == "JavaScript"
        kws = pg.eval_on_selector_all(md + " .code >> nth=0 >> .t-kw", "els => els.map(e => e.textContent)")
        assert {"def", "return", "if", "else"} <= set(kws), kws
        assert pg.eval_on_selector_all(md + " .t-com", "els => els.map(e => e.textContent)") == ["# Gruß", "// Antwort"]
        assert pg.eval_on_selector(md, "e => !!e.querySelector('strong') && !!e.querySelector('em') && !!e.querySelector('del')")
        assert pg.eval_on_selector(md, "e => e.querySelector('h5').textContent") == "Überschrift"  # ### -> h5 (Seite hat h1/h2)
        assert pg.eval_on_selector(md, "e => e.querySelector('ol li ul li').textContent") == "verschachtelt"
        assert pg.eval_on_selector(md, "e => e.querySelector('blockquote').textContent.trim()") == "Zitat"
        assert pg.eval_on_selector(md, "e => e.querySelector('table td.a-r').textContent") == "1"
        # kein eingeschleustes HTML, keine javascript:-Links, sichtbare Zieladresse
        assert pg.eval_on_selector(md, "e => e.querySelectorAll('img, script, [onerror]').length") == 0
        assert pg.evaluate("window.__xss === undefined")
        assert pg.eval_on_selector(md, "e => e.textContent.includes('<img src=x onerror=')")
        hrefs = pg.eval_on_selector_all(md + " a", "els => els.map(a => a.getAttribute('href'))")
        assert hrefs == ["https://example.org/pfad"], hrefs
        assert pg.eval_on_selector(md, "e => e.querySelector('.link-host').textContent") == "(example.org)"
        assert pg.get_attribute(".msg-kern .mark", "data-ringe") == "3"  # Jahresringe nach Länge
        # Code kopieren
        pg.click(md + " .code >> nth=0 >> [data-act=code-copy]")
        wait_js(pg, "document.querySelector('[data-act=code-copy]').textContent === 'Kopiert'")
        try:
            clip = pg.evaluate("navigator.clipboard.readText()")
            assert clip.startswith("def hallo(name: str)"), clip
        except Exception as ex:
            if "assert" in type(ex).__name__.lower():
                raise
        pg.screenshot(path=os.path.join(shots, "ui-markdown-desktop.png"), full_page=False)

        # 6) Suche, Umbenennen, Löschen mit Rückgängig
        pg.fill("#suche", "Markdown")
        assert pg.eval_on_selector_all(".conv", "els => els.length") == 1
        pg.fill("#suche", "gibtesnicht")
        assert "Keine Unterhaltung" in pg.inner_text("#liste")
        pg.click("[data-act=suche-leeren]")
        assert pg.eval_on_selector_all(".conv", "els => els.length") == 2
        pg.click("#titel")
        pg.fill("#titel-feld", "Umbenannt")
        pg.keyboard.press("Enter")
        assert pg.inner_text("#titel") == "Umbenannt" and "Umbenannt" in pg.inner_text("#liste")
        pg.click(".conv[aria-current=true] [data-act=delete]")
        assert pg.eval_on_selector_all(".conv", "els => els.length") == 1
        assert "gelöscht" in pg.inner_text("#toast")
        pg.click("#toast button")
        assert pg.eval_on_selector_all(".conv", "els => els.length") == 2

        # 7) Einstellungen und Design
        pg.click("#einst-auf")
        pg.wait_for_selector("#einst[open]")
        pg.click("#einst label:has(input[value=code])")  # wartet, bis das Panel eingefahren ist
        assert pg.inner_text("#temp-wert") == "0,20"
        assert pg.eval_on_selector("#laenge", "e => +e.max") == 4096
        pg.screenshot(path=os.path.join(shots, "ui-einstellungen.png"))
        pg.keyboard.press("Escape")
        wait_js(pg, "!document.getElementById('einst').open")
        assert json.loads(pg.evaluate("localStorage.getItem('kern.einstellungen.v1')"))["temperature"] == 0.2
        theme = pg.evaluate("document.documentElement.dataset.theme")
        pg.click("#thema")
        assert pg.evaluate("document.documentElement.dataset.theme") != theme
        pg.screenshot(path=os.path.join(shots, "ui-dunkel.png"))
        pg.click("#thema")
        ctx.close()

        # 8) Handy: eigenes Layout, Verlauf als Schublade
        ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        pg = ctx.new_page()
        pg.on("console", lambda m: errors.append(f"{m.type}: {m.text}") if m.type in ("error", "warning") else None)
        pg.on("pageerror", lambda ex: errors.append(f"pageerror: {ex}"))
        pg.goto(url)
        pg.wait_for_selector(".intro")
        assert pg.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert not pg.is_visible("#seite .btn-new")
        pg.screenshot(path=os.path.join(shots, "ui-handy-start.png"))
        pg.click("#seite-auf")
        pg.wait_for_selector("#seite.offen")
        assert pg.is_visible("#seite .btn-new")
        pg.click("#seite-zu")
        pg.fill("#eingabe", "Hallo vom Handy")
        pg.click("#senden")
        pg.wait_for_selector(".msg-kern:not(.streaming) .stats", timeout=30000)
        pg.screenshot(path=os.path.join(shots, "ui-handy-chat.png"))
        ctx.close()
        browser.close()
    assert not errors, errors
    print(f"  Screenshots: {shots}")


def test_web_ui_robustness():
    """Fehlerfälle der Oberfläche: tief verschachteltes Markdown legt die Seite nicht lahm, Umbenennen und
    Rückgängig während des Streamens unterbrechen die Anzeige nicht, zwei Tabs überschreiben sich nicht."""
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        print("  übersprungen: Playwright fehlt (pip install playwright)")
        return
    e = env()
    url = f"http://127.0.0.1:{e.port_long}/"
    errors = []
    with sync_playwright() as p:
        try:
            browser = p.chromium.launch()
        except Exception as ex:  # pragma: no cover
            print(f"  übersprungen: Chromium startet nicht ({ex})")
            return
        ctx = browser.new_context(viewport={"width": 1280, "height": 860})

        def page():
            pg = ctx.new_page()
            pg.on("console", lambda m: errors.append(f"{m.type}: {m.text}") if m.type in ("error", "warning") else None)
            pg.on("pageerror", lambda ex: errors.append(f"pageerror: {ex}"))
            return pg

        pg = page()
        pg.goto(url)
        pg.wait_for_selector(".intro h2")
        # 1) Markdown: tiefe Verschachtelung ohne Stapelüberlauf, in vertretbarer Zeit, ohne eingeschleustes HTML
        r = pg.evaluate("""() => { const out = {}; const cases = {
              quote: '>'.repeat(20000) + ' x', list: '- '.repeat(6000) + 'x',
              indent: Array.from({length: 3000}, (_, i) => ' '.repeat(2 * i) + '- x').join('\\n'),
              bold: '**a '.repeat(8000) };
            for (const [k, v] of Object.entries(cases)) { const t0 = performance.now(); let ok = true;
              try { window.Kern.markdown(v); } catch (err) { ok = String(err); }
              out[k] = {ok, ms: performance.now() - t0}; }
            return out; }""")
        for k, v in r.items():
            assert v["ok"] is True, (k, v)
            assert v["ms"] < 3000, (k, v)
        # Eine gespeicherte Antwort mit solchem Inhalt darf den Start der Seite nicht verhindern
        pg.evaluate("""() => { localStorage.setItem('kern.unterhaltungen.v1', JSON.stringify({activeId: 'tief', chats: [
            {id: 'tief', title: 'Tief', auto: false, created: Date.now(), updated: Date.now(), messages: [
              {role: 'user', content: 'x'}, {role: 'assistant', content: '>'.repeat(30000) + ' <img src=x onerror=window.__xss=1>',
               stats: {tokens: 5, tps: 1, seconds: 1, finish: 'stop'}}]}]})); }""")
        pg.reload()
        pg.wait_for_selector(".msg-kern .stats")
        wait_js(pg, "document.querySelector('#fakten').textContent.includes('kern-lang')")  # Start lief ganz durch
        assert pg.evaluate("window.__xss === undefined")
        assert pg.eval_on_selector(".msg-kern .md", "e => e.querySelectorAll('img').length") == 0

        # 2) Umbenennen und Rückgängig während des Streamens
        old = e.long.stop_ids
        e.long.stop_ids = set()
        try:
            pg.evaluate("""() => { localStorage.setItem('kern.unterhaltungen.v1', JSON.stringify({activeId: null, chats: [
                {id: 'andere', title: 'Andere', auto: false, created: 1, updated: 1, messages: [{role: 'user', content: 'hi'}]}]}));
                localStorage.setItem('kern.einstellungen.v1', JSON.stringify({max_tokens: 4000})); }""")
            pg.reload()
            pg.wait_for_selector(".intro h2")
            pg.fill("#eingabe", "Schreib lange.")
            pg.keyboard.press("Enter")
            pg.wait_for_selector(".msg-kern.streaming")
            wait_js(pg, "document.querySelector('.msg-kern .text').textContent.length > 20")
            pg.click("#titel")
            pg.fill("#titel-feld", "Neuer Titel")
            pg.keyboard.press("Enter")
            n1 = pg.evaluate("document.querySelector('.msg-kern .text').textContent.length")
            wait_js(pg, "document.querySelector('.msg-kern .text').textContent.length > %d + 40" % n1)  # Anzeige läuft weiter
            pg.click(".conv:not([aria-current=true]) [data-act=delete]")
            pg.click("#toast button")  # Rückgängig zeichnet den Verlauf neu
            n2 = pg.evaluate("document.querySelector('.msg-kern .text').textContent.length")
            wait_js(pg, "document.querySelector('.msg-kern .text').textContent.length > %d + 40" % n2)
            assert pg.is_visible(".msg-kern.streaming") and pg.inner_text("#titel") == "Neuer Titel"
            pg.keyboard.press("Escape")
            wait_js(pg, "!!document.querySelector('.msg-kern:not(.streaming) .stats') && "
                        "document.querySelector('.msg-kern .stats').textContent.includes('abgebrochen')")
            assert pg.eval_on_selector_all(".conv", "els => els.length") == 2

            # 3) Zwei Tabs: Tab 1 schreibt, Tab 2 legt eine Unterhaltung an; danach fehlt keine von beiden
            pg.click("#neu")
            pg.fill("#eingabe", "Tab eins, bitte lang.")
            pg.keyboard.press("Enter")
            wait_js(pg, "!!document.querySelector('.msg-kern.streaming') && "
                        "document.querySelector('.msg-kern .text').textContent.length > 20")
            pg2 = page()
            pg2.goto(url)
            pg2.wait_for_selector("#eingabe")
            pg2.click("#neu")
            pg2.fill("#eingabe", "Tab zwei")
            pg2.keyboard.press("Enter")
            wait_js(pg2, "JSON.parse(localStorage.getItem('kern.unterhaltungen.v1')).chats.some(c => c.title === 'Tab zwei')")
            pg.keyboard.press("Escape")  # Tab 1 hört auf und speichert
            wait_js(pg, "!document.querySelector('.streaming')")
            wait_js(pg2, "!document.querySelector('.streaming')", timeout=60)  # Tab 2 bekommt das Modell danach
            pg.wait_for_timeout(300)
            chats = pg.evaluate("JSON.parse(localStorage.getItem('kern.unterhaltungen.v1')).chats")
            titles = {c["title"]: c for c in chats}
            assert {"Tab eins, bitte lang.", "Tab zwei", "Neuer Titel", "Andere"} <= set(titles), list(titles)
            one = titles["Tab eins, bitte lang."]["messages"]
            assert len(one) == 2 and one[1].get("stopped") and len(one[1]["content"]) > 20, one  # Antwort von Tab 1 blieb
            assert len(titles["Tab zwei"]["messages"]) == 2
        finally:
            e.long.stop_ids = old
        ctx.close()

        # 4) Lange Titel verbreitern das Layout nicht (früher: Handy zoomte heraus, Knöpfe rutschten aus dem Bild)
        long_title = "Ein wirklich sehr langer Titel für eine Unterhaltung über Bäume, Jahresringe und Kernholz " * 2
        for vp, mobile in (({"width": 390, "height": 844}, True), ({"width": 1280, "height": 800}, False)):
            c2 = browser.new_context(viewport=vp, is_mobile=mobile, has_touch=mobile)
            pg = c2.new_page()
            pg.goto(url)
            pg.wait_for_selector(".intro h2")
            pg.evaluate("""t => localStorage.setItem('kern.unterhaltungen.v1', JSON.stringify({activeId: 'l', chats: [
                {id: 'l', title: t, auto: false, created: Date.now(), updated: Date.now(), messages: [
                  {role: 'user', content: 'x'}, {role: 'assistant', content: 'y', stats: {tokens: 1, tps: 0, seconds: 1}}]}]}))""",
                        long_title[:120])
            pg.reload()
            pg.wait_for_selector(".msg-kern .stats")
            assert pg.evaluate("innerWidth") == vp["width"], pg.evaluate("innerWidth")
            assert pg.evaluate("document.documentElement.scrollWidth <= innerWidth")
            assert pg.evaluate("document.querySelector('#einst-auf').getBoundingClientRect().right <= innerWidth")
            assert pg.evaluate("(e => e.scrollWidth > e.clientWidth)(document.querySelector('#titel'))")  # gekürzt mit …
            c2.close()
        browser.close()
    assert not errors, errors


def test_html_preview_opens_no_connections():
    """HTML-Vorschau: Die Richtlinie sperrt das Laden, aber nicht das Vorab-Verbinden. Weder <link>, Links (auch
    in SVG), Rahmen, deklarativer Shadow DOM noch Text, der erst beim zweiten Einlesen zum Element wird, darf den
    Browser irgendwohin verbinden."""
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        print("  übersprungen: Playwright fehlt (pip install playwright)")
        return
    e = env()
    url = f"http://127.0.0.1:{e.port_small}/"
    hits = []
    sock = socket.socket()
    sock.bind(("127.0.0.1", 0))
    sock.listen(64)

    def accept():
        while True:
            try:
                conn, _ = sock.accept()
            except OSError:
                return
            hits.append(1)
            conn.close()

    threading.Thread(target=accept, daemon=True).start()
    host = f"http://127.0.0.1:{sock.getsockname()[1]}"
    page = "\n".join([
        f'<link rel="preconnect" href="{host}">',
        f'<iframe srcdoc=\'<link rel="preconnect" href="{host}">\'></iframe>',
        f'<iframe src="{host}/rahmen" width="50" height="20"></iframe>',
        f'<div><template shadowrootmode="open"><link rel="preconnect" href="{host}"></template></div>',
        f'<p><a id="ext" href="{host}/link">Link</a> <a id="sprung" href="#ende">Sprung</a></p>',
        f'<svg width="200" height="40"><a xlink:href="{host}/svg"><rect id="xl" width="200" height="40"/></a></svg>',
        '<p id="ende">Ende</p>',
        f'<form><math><mtext></form><form><mglyph><style></math><link rel=preconnect href={host}>',
    ])

    def wait_hit(seconds):
        t0 = time.time()
        while not hits and time.time() - t0 < seconds:
            time.sleep(0.05)
        return bool(hits)

    try:
        with sync_playwright() as p:
            try:  # nur das volle Chromium mit eigenem Profil verbindet vorab wie ein normaler Browser
                ctx = p.chromium.launch_persistent_context(tempfile.mkdtemp(dir=e.tmp), channel="chromium")
            except Exception as ex:  # pragma: no cover
                print(f"  übersprungen: Chromium startet nicht ({ex})")
                return
            pg = ctx.new_page()
            pg.set_content(f'<link rel="preconnect" href="{host}">')
            if not wait_hit(5):
                print("  übersprungen: dieser Browser verbindet nicht vorab (Gegenprobe ohne Treffer)")
                ctx.close()
                return
            hits.clear()
            pg.close()
            pg = ctx.new_page()
            pg.goto(url)
            pg.evaluate("""a => { localStorage.clear(); localStorage.setItem('kern.unterhaltungen.v1', JSON.stringify(
                {activeId: 'n', chats: [{id: 'n', title: 'Netz', auto: false, created: Date.now(), updated: Date.now(),
                messages: [{role: 'user', content: 'x'}, {role: 'assistant', content: a}]}]})); }""",
                        "```html\n" + page + "\n```")
            pg.reload()
            pg.click(".msg-kern [data-act=code-preview]")
            frame = pg.wait_for_selector(".msg-kern .preview iframe").content_frame()
            frame.wait_for_selector("#ext")
            for sel in ("#ext", "#xl"):  # Überfahren und Klicken verbinden sonst vorab
                frame.hover(sel)
                pg.wait_for_timeout(200)
                frame.click(sel)
                pg.wait_for_timeout(200)
            assert not wait_hit(2), "Die Vorschau hat eine Verbindung aufgebaut"
            assert frame.evaluate("location.href") == "about:srcdoc"  # nichts öffnet sich, die Vorschau bleibt stehen
            assert frame.evaluate("document.compatMode") == "CSS1Compat"
            frame.click("#sprung")  # Sprungmarken gehen weiter
            pg.wait_for_timeout(300)
            assert frame.evaluate("location.hash") == "#ende", frame.url
            ctx.close()
    finally:
        sock.close()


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
    sys.exit(1 if failed else 0)
