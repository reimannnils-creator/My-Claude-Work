"""Tests für kern/evals.py.

Läuft mit `python tests/test_evals.py` (ohne pytest) oder mit pytest. Die End-to-End-Tests
laden echte Benchmark-Daten von Hugging Face (Cache: ~/.cache/kern/evals bzw. $KERN_EVALS_CACHE)
und bewerten ein zufällig initialisiertes Mini-Modell (PRESETS["test"]).
Tokenizer: $KERN_TEST_TOKENIZER (Standard: Test-Tokenizer im Scratchpad); fehlt er, wird ein
kleiner Tokenizer aus einem eingebauten Text trainiert.
"""
import json
import math
import os
import shutil
import subprocess
import sys
import tempfile
import types

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

import numpy as np
import torch
import torch.nn.functional as F

from kern import evals as ev
from kern.config import PRESETS
from kern.model_torch import KernModel, load_model
from kern.safetensors_io import save_safetensors
from kern.tokenizer import Tokenizer, train_tokenizer

TOK_PATH = os.environ.get("KERN_TEST_TOKENIZER", "/tmp/claude-0/s/766768518341/scratchpad/tok4k.json")
LIMIT = int(os.environ.get("KERN_TEST_LIMIT", "4"))

_CORPUS = [
    "Der Mann sitzt auf dem Dach und repariert die Ziegel. Die Sonne scheint, es ist ein warmer Tag.",
    "The quick brown fox jumps over the lazy dog. Questions and answers are written in English.",
    "def add(a, b):\n    return a + b\n\nprint(add(2, 3))\n",
    "Frage: Wie viele Äpfel hat Anna? Antwort: Anna hat 12 Äpfel und 3 Birnen.",
] * 50

_cache = {}


def _tok() -> Tokenizer:
    if "tok" not in _cache:
        if os.path.exists(TOK_PATH):
            _cache["tok"] = Tokenizer.load(TOK_PATH)
        else:  # Ersatz: kleiner selbst trainierter Tokenizer
            _cache["tok"] = train_tokenizer(_CORPUS, vocab_size=600, workers=1, verbose=False)
    return _cache["tok"]


def _model_dir() -> str:
    """Zufällig initialisiertes Mini-Modell als Modellverzeichnis (wie nach dem Training)."""
    if "dir" not in _cache:
        d = tempfile.mkdtemp(prefix="kern_evals_test_")
        cfg = PRESETS["test"]
        m = KernModel(cfg)
        m.init_weights(seed=0)
        save_safetensors({k: v.detach().cpu().numpy() for k, v in m.state_dict().items()},
                         os.path.join(d, "kern.safetensors"))
        with open(os.path.join(d, "config.json"), "w") as f:
            json.dump(cfg.to_dict(), f)
        _tok().save(os.path.join(d, "tokenizer.json"))
        _cache["dir"] = d
    return _cache["dir"]


def _model():
    if "model" not in _cache:
        _cache["model"] = load_model(_model_dir(), device="cpu")[0]
    return _cache["model"]


class BigramFake(torch.nn.Module):
    """Falsches Modell: Logits hängen nur vom vorigen Token ab, logp[cur, next] vorgegeben."""

    def __init__(self, logp: torch.Tensor, max_len: int = 64):
        super().__init__()
        self.V = logp.shape[0]
        self.W = torch.nn.Parameter(logp.T.contiguous().float(), requires_grad=False)  # [next, cur]
        self.cfg = types.SimpleNamespace(max_seq_len=max_len)

    def hidden(self, tokens):
        return F.one_hot(tokens, self.V).float(), None

    def output_weight(self):
        return self.W


def _bigram_from_ids(seqs, V, alpha=0.01):
    counts = np.full((V, V), alpha)
    for s in seqs:
        for a, b in zip(s[:-1], s[1:]):
            counts[a, b] += 1.0
    return torch.from_numpy(np.log(counts / counts.sum(1, keepdims=True)))


# ============================================================================ Einheitentests
def test_mc_item_scores_acc_vs_norm():
    # Kurze Antwort hat die höhere Summe, lange die höhere Log-Likelihood pro Byte.
    acc, acc_norm = ev.mc_item_scores([-10.0, -12.0], [2, 20], gold=1)
    assert acc == 0.0 and acc_norm == 1.0
    acc, acc_norm = ev.mc_item_scores([-1.0, -3.0, -2.0], [5, 5, 5], gold=0)
    assert acc == 1.0 and acc_norm == 1.0
    # Gleichstand: anteilige Wertung statt Bevorzugung von Antwort A
    acc, _ = ev.mc_item_scores([-1.0, -1.0, -5.0], [1, 1, 1], gold=0)
    assert acc == 0.5
    m, se = ev.mean_stderr([1, 0, 1, 0])
    assert m == 0.5 and abs(se - math.sqrt(0.25 * 4 / 3 / 4)) < 1e-12


def test_score_rows_forced_order():
    """Handgebautes Beispiel: die Log-Likelihood muss exakt der Bigramm-Summe entsprechen und
    die erzwungene richtige Antwort gewinnen (Mehr-Token- und Ein-Token-Pfad)."""
    V = 10
    logp = torch.full((V, V), -8.0)
    logp[1, 2] = -0.1
    logp[2, 3] = -0.2
    logp[1, 4] = -1.0
    logp = torch.log_softmax(logp, dim=-1)
    fake = BigramFake(logp)
    ctx = [0, 1]
    conts = [[5, 6], [2, 3], [2, 7]]
    rows, tr = ev.build_mc_rows(ctx, conts, 0, max_len=64)
    assert not tr and len(rows) == 3
    ll = ev.score_rows(fake, rows, 3, batch_size=2)
    expect = [logp[1, 5] + logp[5, 6], logp[1, 2] + logp[2, 3], logp[1, 2] + logp[2, 7]]
    assert np.allclose(ll, [float(e) for e in expect], atol=1e-5), (ll, expect)
    assert int(np.argmax(ll)) == 1
    # Ein-Token-Antworten: nur ein Durchlauf, Ziele an derselben Position
    rows, _ = ev.build_mc_rows(ctx, [[3], [4], [2]], 10, max_len=64)
    assert len(rows) == 1 and rows[0].targets[0][1] == 1
    ll = ev.score_rows(fake, rows, 13)
    assert np.allclose(ll[10:], [float(logp[1, 3]), float(logp[1, 4]), float(logp[1, 2])], atol=1e-5)
    assert int(np.argmax(ll[10:])) == 2


def test_evaluate_mc_with_fake_model_and_tokenizer():
    """Ganzer MC-Pfad mit echtem Tokenizer: ein Bigramm-Modell aus dem richtigen Satz bevorzugt
    die richtige Fortsetzung, unabhängig davon, an welcher Stelle sie steht."""
    tok = _tok()
    ctx = "The cat sat on the"
    right = " mat and purred happily"
    wrong = [" quantum chromodynamics", " xylophone zebra yacht", " seventeen"]
    ids = [tok.eot_id] + tok.encode(ctx + right)
    fake = BigramFake(_bigram_from_ids([ids], tok.vocab_size), max_len=64)
    items = []
    for gold in range(4):
        ch = list(wrong)
        ch.insert(gold, right)
        items.append(ev.MCItem(choices=ch, gold=gold, context=ctx))
    res = ev.evaluate_mc(fake, tok, items, batch_size=3, quiet=True)
    assert res["metriken"]["acc"] == 1.0 and res["metriken"]["acc_norm"] == 1.0, res["metriken"]
    assert abs(res["zufall"] - 0.25) < 1e-12


def test_batched_scoring_matches_direct():
    """Gebatchte, sortierte, aufgefüllte und gekürzte Bewertung == direkte Rechnung."""
    model = _model()
    L = model.cfg.max_seq_len
    rng = np.random.default_rng(0)
    V = model.cfg.vocab_size
    reqs = [(list(rng.integers(0, V, n)), list(rng.integers(0, V, m)))
            for n, m in [(5, 3), (40, 1), (150, 4), (10, 7), (126, 3), (3, 2)]]
    rows, n_req = [], 0
    for ctx, cont in reqs:
        r, _ = ev.build_mc_rows(ctx, [cont], n_req, L)
        rows += r
        n_req += 1
    ll = ev.score_rows(model, rows, n_req, batch_size=4, max_batch_tokens=300, pad_id=0)
    with torch.no_grad():
        for i, (ctx, cont) in enumerate(reqs):
            seq = (ctx + cont)[-(L + 1):]
            lp = torch.log_softmax(model(torch.tensor([seq[:-1]]))[0][0].float(), -1)
            k = len(cont)
            pos = range(len(seq) - 1 - k, len(seq) - 1)
            direct = sum(float(lp[p, seq[p + 1]]) for p in pos)
            assert abs(direct - ll[i]) < 1e-3, (i, direct, ll[i])


def test_text_bpb_windows():
    tok = _tok()
    text = ("Kern ist ein eigenes Sprachmodell. Es wird auf Deutsch und Englisch trainiert. " * 12 +
            "Größe, Übung und Äpfel – Umlaute zählen als zwei Bytes.")
    ids = [tok.eot_id] + tok.encode(ev.nfc(text))
    n_bytes = len(ev.nfc(text).encode("utf-8"))
    V = tok.vocab_size
    # Gleichverteilung: bpb = (n-1) * ln V / (ln 2 * Bytes)
    uni = BigramFake(torch.zeros(V, V), max_len=32)
    r = ev.evaluate_text(uni, tok, text, quiet=True)
    assert r["n_token"] == len(ids) - 1
    assert abs(r["metriken"]["bpb"] - (len(ids) - 1) * math.log(V) / (math.log(2) * n_bytes)) < 1e-6
    # Bigramm: jedes Token genau einmal bewertet, unabhängig von der Schrittweite
    logp = _bigram_from_ids([ids[: len(ids) // 2]], V)
    fake = BigramFake(logp, max_len=32)
    direct = -sum(float(logp[a, b]) for a, b in zip(ids[:-1], ids[1:]))
    for stride in (None, 16, 7, 1):
        r = ev.evaluate_text(fake, tok, text, stride=stride, quiet=True)
        nll = r["metriken"]["nll_pro_token"] * r["n_token"]
        assert abs(nll - direct) < 1e-3, (stride, nll, direct)
    # echtes Zufallsmodell: endlich und nahe log2(V) pro Token
    r = ev.evaluate_text(_model(), tok, text, quiet=True)
    assert math.isfinite(r["metriken"]["bpb"]) and r["metriken"]["ppl"] > 1


def test_hellaswag_preprocessing():
    row = {"activity_label": "Roof shingle removal", "ctx_a": "A man is sitting on a roof.", "ctx_b": "he",
           "endings": ["is using wrap [title] to wrap.", "is ripping  level tiles off."], "label": "1"}
    q, ch, g = ev.hellaswag_doc(row, "en")
    assert q == "Roof shingle removal: A man is sitting on a roof. He"
    assert ch == ["is using wrap. to wrap.", "is ripping level tiles off."] and g == 1
    row_de = {"activity_label": "Kochen", "ctx_a": "Eine Frau steht in der Küche.", "ctx_b": "die Frau Müller",
              "endings": ["rührt.", "schläft."], "label": "0"}
    q, _, _ = ev.hellaswag_doc(row_de, "de")
    assert q.endswith("Die Frau Müller")  # nicht "Die frau müller"
    assert ev.hellaswag_doc({**row, "label": ""}, "en") is None


def test_mmlu_prompt_format():
    it = ev.mmlu_item("high_school_physics", "What is 2+2?", ["1", "2", "3", "4"], 3,
                      [("What is 1+1?", ["2", "3", "4", "5"], 0)], "en", chat=False)
    assert it.context.startswith("The following are multiple choice questions (with answers) about high school physics.")
    assert "What is 1+1?\nA. 2\nB. 3\nC. 4\nD. 5\nAnswer: A\n\n" in it.context
    assert it.context.endswith("D. 4\nAnswer:") and it.choices == [" A", " B", " C", " D"]
    it = ev.mmlu_item("virology", "Frage?", ["a", "b", "c", "d"], 1, [], "de", chat=True)
    assert it.messages[-1]["content"].startswith("Es folgen Multiple-Choice-Fragen (mit Antworten) zum Thema Virologie.")
    assert it.messages[-1]["content"].endswith("Antwort:") and it.choices == list("ABCD")
    assert len(ev.MMLU_DE_SUBJECTS) == 57


def test_gsm8k_parser():
    x = ev.extract_gsm8k_answer
    assert x("She makes 9 * 2 = $18 every day.\n#### 18") == "18"
    assert x("#### 1,234") == "1234"
    assert x("So the answer is 42.") == "42"
    assert x("Die Antwort lautet 12 Birnen.") == "12"
    assert x("Erst 3 Äpfel, dann 4, zusammen 7 Stück") == "7"
    assert x("We get 5 apples and 7.5 pears") == "7.5"
    assert x("#### -3") == "-3"
    assert x("The total is $1,000.00.") == "1000"
    assert x("no number here") is None
    assert x("I think 5 then 6", strict=True) is None
    assert x("Step 1: 3+4=7\n#### 7\nQuestion: 99") == "7"
    assert ev.gsm8k_gold("Natalia sold 48/2 = <<48/2=24>>24 clips.\n#### 72") == "72"
    assert ev.numbers_equal("72", "72.0") and not ev.numbers_equal("71", "72") and not ev.numbers_equal(None, "1")
    assert ev._gsm8k_clean_solution("48/2 = <<48/2=24>>24 clips") == "48/2 = 24 clips"
    assert ev._find_stop("\n\n 18\n\nQuestion: x", ev.GSM8K_STOPS_PLAIN) == 5


_PROBLEM = {
    "task_id": "Test/0",
    "prompt": "from typing import List\n\n\ndef total(xs: List[int]) -> int:\n    \"\"\" Summe.\n    >>> total([1, 2])\n    3\n    \"\"\"\n",
    "test": "\n\ndef check(candidate):\n    assert candidate([1, 2]) == 3\n    assert candidate([]) == 0\n",
    "entry_point": "total",
}


def test_humaneval_sandbox():
    good = ev.humaneval_program(_PROBLEM, "    return sum(xs)\n")
    r = ev.run_sandboxed(good, timeout=10)
    assert r["status"] == "passed", r
    wrong = ev.humaneval_program(_PROBLEM, "    return len(xs)\n")
    r = ev.run_sandboxed(wrong, timeout=10)
    assert r["status"] == "failed" and "AssertionError" in r["fehler"], r
    loop = ev.humaneval_program(_PROBLEM, "    while True:\n        pass\n")
    r = ev.run_sandboxed(loop, timeout=2)
    assert r["status"] == "timeout" and r["sekunden"] < 6, r
    r = ev.run_sandboxed(ev.humaneval_program(_PROBLEM, "    return (((\n"), timeout=10)
    assert r["status"] == "failed", r
    # abgeschaltete Systemfunktionen
    r = ev.run_sandboxed("import os\nos.system('echo hallo')\n", timeout=10)
    assert r["status"] == "failed" and "NoneType" in r["fehler"], r
    # Chat-Antwort mit Codeblock (ganze Funktion) und ohne Codeblock (nur Rumpf)
    chat = "Hier ist die Lösung:\n```python\ndef total(xs):\n    return sum(xs)\n```\nFertig."
    assert ev.run_sandboxed(ev.humaneval_program(_PROBLEM, chat, chat=True))["status"] == "passed"
    assert ev.run_sandboxed(ev.humaneval_program(_PROBLEM, "    return sum(xs)\n", chat=True))["status"] == "passed"


def test_select_indices_and_settings():
    assert ev.select_indices(10, None, 0) == list(range(10))
    a = ev.select_indices(100, 5, 1234)
    assert a == ev.select_indices(100, 5, 1234) and len(set(a)) == 5 and a == sorted(a)
    assert ev.select_indices(100, 3, 0, "first") == [0, 1, 2]
    st = ev.EvalSettings(shots={"mmlu": 0}, num_fewshot=2)
    assert st.shots_for(ev.TASKS["mmlu"]) == 0 and st.shots_for(ev.TASKS["gsm8k"]) == 2
    try:
        ev._check_shots(ev.TASKS["hellaswag_de"], 1)
        raise AssertionError("Fehler erwartet")
    except ValueError:
        pass
    assert ev.parse_tasks("default") == ev.DEFAULT_TASKS and ev.parse_tasks("none") == []


def test_download_retry_on_429():
    """Lokaler HTTP-Server: erst zweimal 429 (Retry-After), dann die Datei. Außerdem 404 und Offline-Modus."""
    import http.server
    import threading

    hits = {"n": 0}

    class H(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            if "fehlt" in self.path:
                self.send_response(404)
                self.end_headers()
                return
            hits["n"] += 1
            if hits["n"] <= 2:
                self.send_response(429)
                self.send_header("Retry-After", "1")
                self.end_headers()
                return
            body = b'{"question": "q", "choices": ["a", "b", "c", "d"], "answer": 2}\n'
            self.send_response(200)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *a):
            pass

    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H)
    th = threading.Thread(target=srv.serve_forever, daemon=True)
    th.start()
    old_ep, old_np = ev.HF_ENDPOINT, os.environ.get("no_proxy")
    ev.HF_ENDPOINT = f"http://127.0.0.1:{srv.server_address[1]}"
    os.environ["no_proxy"] = "127.0.0.1,localhost"
    cache = tempfile.mkdtemp(prefix="kern_evals_dl_")
    try:
        p = ev.hf_download("x/y", "sub/datei.jsonl", cache_dir=cache, retries=4)
        assert hits["n"] == 3 and ev.read_jsonl(p)[0]["answer"] == 2
        assert ev.hf_download("x/y", "sub/datei.jsonl", cache_dir=cache) == p and hits["n"] == 3  # aus dem Cache
        try:
            ev.hf_download("x/y", "fehlt.parquet", cache_dir=cache, retries=2)
            raise AssertionError("404 muss sofort fehlschlagen")
        except ev.DownloadError as e:
            assert "404" in str(e)
        try:
            ev.hf_download("x/y", "neu.parquet", cache_dir=cache, offline=True)
            raise AssertionError("Offline-Modus darf nichts laden")
        except ev.DownloadError as e:
            assert "Offline" in str(e)
    finally:
        ev.HF_ENDPOINT = old_ep
        if old_np is None:
            os.environ.pop("no_proxy", None)
        else:
            os.environ["no_proxy"] = old_np
        srv.shutdown()
        shutil.rmtree(cache, ignore_errors=True)


def test_cache_path_rejects_traversal():
    """Pfade aus Daten (z. B. MMLU-Fachnamen) dürfen den Cache nicht verlassen."""
    cache = tempfile.mkdtemp(prefix="kern_evals_tr_")
    try:
        ok = ev.cache_path("a/b", "x/y.parquet", "refs/convert/parquet", cache)
        assert ok.startswith(os.path.abspath(cache) + os.sep) and ok.endswith(os.path.join("x", "y.parquet"))
        for repo, path, rev in [("a/b", "../../etc/passwd", "main"), ("a/b", "/abs.txt", "main"),
                                ("a/b", "x/../../y", "main"), ("a/b", "C:evil", "main"), ("a/b", "x\\..\\y", "main"),
                                ("../b", "x", "main"), ("a/b/c", "x", "main"), ("a/b", "x", ".."),
                                ("a/b", "x", "refs/../.."), ("a/b", "", "main")]:
            try:
                ev.cache_path(repo, path, rev, cache)
                raise AssertionError(f"nicht abgelehnt: {repo} {path} {rev}")
            except ev.DownloadError:
                pass
        # Fachname aus manipulierten Daten -> klarer Fehler statt Dateizugriff
        class Store:
            def rows(self, src):
                if "mmlux" in src.repo:
                    raise AssertionError("darf nicht geladen werden")
                return [{"Question": "q", "A": "1", "B": "2", "C": "3", "D": "4", "Answer": "A",
                         "Subject": "../../x"}]
        try:
            ev.build_mmlu_items(ev.TASKS["mmlu_de"], Store(), ev.EvalSettings(), 1)
            raise AssertionError("Fehler erwartet")
        except ValueError as e:
            assert "Fachname" in str(e)
    finally:
        shutil.rmtree(cache, ignore_errors=True)


class _LocalServer:
    """Kleiner HTTP-Server für Download-Tests (nur 127.0.0.1)."""

    def __init__(self, handler):
        import http.server
        import threading
        self.srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
        self.port = self.srv.server_address[1]
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()

    def close(self):
        self.srv.shutdown()
        self.srv.server_close()


def test_download_redirect_incomplete_and_corrupt_cache():
    """HF_TOKEN geht nicht an fremde Hosts; abgebrochene Übertragungen werden wiederholt;
    eine beschädigte Datei im Cache wird einmal neu geladen; Namensauflösungsfehler enden schnell."""
    import http.server
    seen = {"auth_a": [], "auth_b": [], "n_trunc": 0}
    body = b'{"question": "q", "choices": ["a", "b", "c", "d"], "answer": 1}\n'
    ports = {}

    class B(http.server.BaseHTTPRequestHandler):  # "fremder" Host (localhost statt 127.0.0.1)
        def do_GET(self):
            seen["auth_b"].append(self.headers.get("Authorization"))
            self.send_response(200)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *a):
            pass

    class A(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            seen["auth_a"].append(self.headers.get("Authorization"))
            if "weiter" in self.path:
                self.send_response(302)
                self.send_header("Location", f"http://localhost:{ports['b']}/datei")
                self.end_headers()
            elif "kurz" in self.path and seen["n_trunc"] == 0:
                seen["n_trunc"] += 1
                self.send_response(200)
                self.send_header("Content-Length", str(len(body) + 50))  # Verbindung bricht ab
                self.end_headers()
                self.wfile.write(body[:10])
            else:
                self.send_response(200)
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)

        def log_message(self, *a):
            pass

    sb, sa = _LocalServer(B), _LocalServer(A)
    ports["b"] = sb.port
    old = (ev.HF_ENDPOINT, os.environ.get("no_proxy"), os.environ.get("HF_TOKEN"), ev._DNS_ATTEMPTS)
    ev.HF_ENDPOINT = f"http://127.0.0.1:{sa.port}"
    os.environ["no_proxy"] = "127.0.0.1,localhost,.invalid"
    os.environ["HF_TOKEN"] = "hf_geheim"
    cache = tempfile.mkdtemp(prefix="kern_evals_dl2_")
    try:
        p = ev.hf_download("x/y", "weiter.jsonl", cache_dir=cache, retries=2)
        assert ev.read_jsonl(p)[0]["answer"] == 1
        assert seen["auth_a"] == ["Bearer hf_geheim"] and seen["auth_b"] == [None], seen
        p = ev.hf_download("x/y", "kurz.jsonl", cache_dir=cache, retries=3)
        assert seen["n_trunc"] == 1 and ev.read_jsonl(p)[0]["answer"] == 1
        # beschädigter Cache
        store = ev.DataStore(cache)
        bad = ev.cache_path("x/y", "kaputt.jsonl", "main", cache)
        os.makedirs(os.path.dirname(bad), exist_ok=True)
        with open(bad, "wb") as f:
            f.write(b"\x00{kein json")
        assert store.rows(ev.Source("x/y", "kaputt.jsonl"))[0]["answer"] == 1
        with open(bad, "wb") as f:
            f.write(b"{kaputt")
        try:
            ev.DataStore(cache, offline=True).rows(ev.Source("x/y", "kaputt.jsonl"))
            raise AssertionError("Offline: beschädigte Datei muss gemeldet werden")
        except ev.DownloadError as e:
            assert "beschädigt" in str(e)
        # Namensauflösung schlägt fehl -> sofort klare Meldung statt minutenlanger Wiederholungen
        ev.HF_ENDPOINT, ev._DNS_ATTEMPTS = "http://gibt-es-nicht.invalid", 1
        try:
            ev.hf_download("x/y", "z.jsonl", cache_dir=cache, retries=8)
            raise AssertionError("Fehler erwartet")
        except ev.DownloadError as e:
            assert "Namensauflösung" in str(e) and "--offline" in str(e), e
        # Retry-After/RateLimit-Kopfzeilen
        import email.message
        h = email.message.Message()
        h["RateLimit"] = '"api";r=0;t=42'
        assert ev._retry_after(urllib_error(h)) == 42.0
        h = email.message.Message()
        h["Retry-After"] = "99999"
        assert ev._retry_after(urllib_error(h)) == ev._MAX_RETRY_AFTER
    finally:
        ev.HF_ENDPOINT, np_old, tok_old, ev._DNS_ATTEMPTS = old
        for k, v in (("no_proxy", np_old), ("HF_TOKEN", tok_old)):
            if v is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = v
        sa.close()
        sb.close()
        shutil.rmtree(cache, ignore_errors=True)


def urllib_error(headers):
    import urllib.error
    return urllib.error.HTTPError("http://x", 429, "Too Many Requests", headers, None)


def test_sandbox_blocks_process_escape():
    """Ein neu gestarteter Prozess in eigener Prozessgruppe würde das Zeitlimit überleben."""
    prog = ("import os, sys\n"
            "os.posix_spawn(sys.executable, [sys.executable, '-c', 'import time; time.sleep(30)'], {}, setpgroup=0)\n")
    r = ev.run_sandboxed(prog, timeout=5)
    assert r["status"] == "failed" and "NoneType" in r["fehler"], r
    for name in ("setsid", "setpgid"):
        r = ev.run_sandboxed(f"import os\nos.{name}()\n" if name == "setsid" else "import os\nos.setpgid(0, 0)\n",
                             timeout=5)
        assert r["status"] == "failed" and "NoneType" in r["fehler"], (name, r)


def test_evaluate_errors_validation_and_texts():
    """Fehler einer Aufgabe beenden nicht den ganzen Lauf; Einstellungen werden vorab geprüft;
    Textdateien: gleiche Namen, abgeschnittene UTF-8-Zeichen, Perplexitäts-Überlauf, JSON ohne NaN."""
    tok = _tok()
    V = tok.vocab_size
    uni = BigramFake(torch.zeros(V, V), max_len=32)
    tmp = tempfile.mkdtemp(prefix="kern_evals_err_")
    try:
        d1, d2 = os.path.join(tmp, "a"), os.path.join(tmp, "b")
        os.makedirs(d1)
        os.makedirs(d2)
        for d in (d1, d2):
            with open(os.path.join(d, "t.txt"), "w", encoding="utf-8") as f:
                f.write("Größe und Übung. " * 10)
        texts = [os.path.join(d1, "t.txt"), os.path.join(d2, "t.txt")]
        offline = ev.DataStore(os.path.join(tmp, "leer"), offline=True)
        seen = []
        res = ev.evaluate(uni, tok, ["arc_easy"], ev.EvalSettings(quiet=True), texts=texts, store=offline,
                          continue_on_error=True, on_result=lambda k, r, alle: seen.append((k, len(alle))))
        assert "Offline" in res["arc_easy"]["fehler"], res["arc_easy"]
        assert set(res) == {"arc_easy", "bpb:t.txt", "bpb:t.txt#2"}, set(res)
        assert seen == [("arc_easy", 1), ("bpb:t.txt", 2), ("bpb:t.txt#2", 3)]
        table = ev.format_table(res)
        assert "FEHLER" in table and "Fehlgeschlagen" in table and "bits/Byte" in table
        try:
            ev.evaluate(uni, tok, ["arc_easy"], ev.EvalSettings(quiet=True), store=offline)
            raise AssertionError("ohne continue_on_error muss der Fehler durchgereicht werden")
        except ev.DownloadError:
            pass

        class NoStore:
            def rows(self, src):
                raise AssertionError("Validierung muss vor jedem Datenzugriff scheitern")

        for tasks, st, txt in [(["arc_easy", "hellaswag_de"], ev.EvalSettings(num_fewshot=1), []),
                               (["mmlu"], ev.EvalSettings(shots={"mmlu": 6}), []),
                               (["arc_easy"], ev.EvalSettings(limit=0), []),
                               (["gibtsnicht"], ev.EvalSettings(), []),
                               (["arc_easy"], ev.EvalSettings(), [os.path.join(tmp, "fehlt.txt")])]:
            try:
                ev.evaluate(uni, tok, tasks, st, texts=txt, store=NoStore())
                raise AssertionError(f"Fehler erwartet: {tasks} {st}")
            except (ValueError, FileNotFoundError):
                pass
        # UTF-8-Zeichen am Schnitt
        p = os.path.join(tmp, "umlaut.txt")
        with open(p, "wb") as f:
            f.write("ä".encode("utf-8") * 10)
        assert ev.read_text_file(p, 5) == "ää" and ev.read_text_file(p, 6) == "äää"
        assert ev.read_text_file(p) == "ä" * 10 and ev.read_text_file(p, 100) == "ä" * 10
        # Perplexität läuft über -> inf statt OverflowError, JSON ohne NaN/Infinity
        text = "Größe und Übung. " * 10
        ids = [tok.eot_id] + tok.encode(text)
        logp = torch.zeros(V, V)
        for a, b in zip(ids[:-1], ids[1:]):
            logp[a, b] = -5000.0
        r = ev.evaluate_text(BigramFake(logp, max_len=32), tok, text, quiet=True)
        assert r["metriken"]["ppl"] == float("inf") and math.isfinite(r["metriken"]["bpb"])
        out = os.path.join(tmp, "r.json")
        ev.write_json({"x": r, "nan": float("nan"), "np": np.float32(0.5), "arr": [np.int64(3)]}, out)
        back = json.load(open(out, encoding="utf-8"))
        assert back["x"]["metriken"]["ppl"] is None and back["nan"] is None and back["np"] == 0.5
        assert back["arr"] == [3]
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


# ============================================================================ End-to-End (lädt echte Daten)
def _check_result(name, r):
    for k, v in r["metriken"].items():
        if v is None or k.endswith("stderr") or k in ("bpb", "ppl", "nll_pro_token"):
            continue
        assert 0.0 <= v <= 1.0, (name, k, v)
    assert r.get("n", r.get("n_token", 0)) > 0, name


def test_end_to_end_all_tasks():
    """Jede Aufgabe mit LIMIT Beispielen gegen ein Zufallsmodell: Werte in [0, 1], Generierung ~0."""
    model, tok = _model(), _tok()
    st = ev.EvalSettings(limit=LIMIT, quiet=True, timeout=5)
    tmp = tempfile.mkdtemp(prefix="kern_evals_text_")
    try:
        txt = os.path.join(tmp, "heldout.txt")
        with open(txt, "w", encoding="utf-8") as f:
            f.write("Zurückgehaltener Text für bits pro Byte. Held-out text for bits per byte.\n" * 20)
        res = ev.evaluate(model, tok, list(ev.TASKS), st, texts=[txt])
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    assert set(ev.TASKS) <= set(res)
    for name, r in res.items():
        print(f"    {name:<14} {json.dumps(r['metriken'], ensure_ascii=False)}  n={r.get('n', r.get('n_token'))}")
        _check_result(name, r)
    for name in ("gsm8k",):
        assert res[name]["metriken"]["exact_match"] <= 0.25
    assert res["humaneval"]["metriken"]["pass@1"] == 0.0
    assert sum(res["humaneval"]["status"].values()) == res["humaneval"]["n"]
    assert res["mmlu"]["shots"] == 5 and res["mmlu_de"]["shots"] == 5
    assert res["bpb:heldout.txt"]["metriken"]["bpb"] > 0
    table = ev.format_table(res)
    assert "Claude 3 Haiku" in table and "Zufall" in table and "†" in table
    print(table)


def test_end_to_end_chat_mode():
    """ChatML-Pfade (MMLU mit Few-Shot als Dialog, GSM8K, HumanEval) mit dem Zufallsmodell."""
    model, tok = _model(), _tok()
    st = ev.EvalSettings(limit=2, chat=True, quiet=True, timeout=5, max_new_tokens=24, keep_samples=True)
    res = ev.evaluate(model, tok, ["mmlu", "mmlu_de", "gsm8k", "humaneval"], st)
    for name, r in res.items():
        _check_result(name, r)
        assert r["format"] == "chat", name
    assert res["mmlu"]["shots"] == 5 and len(res["mmlu"]["beispiele"]) == 2
    assert res["humaneval"]["metriken"]["pass@1"] == 0.0


def test_real_data_reference_solutions():
    """Echte Daten: kanonische HumanEval-Lösungen bestehen (Rohtext und Chat-Codeblock), falsche
    nicht; der GSM8K-Parser findet in Musterlösungen die Goldzahl."""
    store = ev.DataStore()
    rows = store.rows(ev.TASKS["humaneval"].source)
    for i in ev.select_indices(len(rows), 6, seed=3):
        p = rows[i]
        assert ev.run_sandboxed(ev.humaneval_program(p, p["canonical_solution"]))["status"] == "passed", p["task_id"]
        chat = "```python\n" + p["prompt"] + p["canonical_solution"] + "```"
        assert ev.run_sandboxed(ev.humaneval_program(p, chat, chat=True))["status"] == "passed", p["task_id"]
        assert ev.run_sandboxed(ev.humaneval_program(p, "    return None\n"))["status"] == "failed", p["task_id"]
    for r in store.rows(ev.TASKS["gsm8k"].source)[:200]:
        assert ev.numbers_equal(ev.extract_gsm8k_answer(r["answer"], strict=True), ev.gsm8k_gold(r["answer"]))


def test_random_model_near_chance():
    """Größere Stichprobe auf zwei schnellen Aufgaben: Zufallsmodell liegt nahe am Zufallsniveau."""
    model, tok = _model(), _tok()
    st = ev.EvalSettings(limit=80, quiet=True, shots={"mmlu": 0})
    res = ev.evaluate(model, tok, ["arc_easy", "mmlu"], st)
    for name, r in res.items():
        for met in ("acc", "acc_norm"):
            v = r["metriken"][met]
            assert abs(v - r["zufall"]) < 0.2, (name, met, v, r["zufall"])


def test_cli():
    d = _model_dir()
    tmp = tempfile.mkdtemp(prefix="kern_evals_cli_")
    out = os.path.join(tmp, "results.json")
    try:
        cmd = [sys.executable, "-m", "kern.evals", "--model", d, "--tasks", "arc_challenge,gsm8k", "--limit", "2",
               "--out", out, "--quiet", "--samples", "--max-new-tokens", "16"]
        p = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True, timeout=600)
        assert p.returncode == 0, p.stderr
        assert "Aufgabe" in p.stdout and "Zufall" in p.stdout and "89.2 (25-shot) †" in p.stdout, p.stdout
        rep = json.load(open(out, encoding="utf-8"))
        assert set(rep["ergebnisse"]) == {"arc_challenge", "gsm8k"}
        assert len(rep["ergebnisse"]["gsm8k"]["beispiele"]) == 2
        assert rep["einstellungen"]["shots"] == {"arc_challenge": 0, "gsm8k": 5}
        p = subprocess.run([sys.executable, "-m", "kern.evals", "--list-tasks"], cwd=ROOT, capture_output=True,
                           text=True, timeout=60)
        assert p.returncode == 0 and "mmlu_de" in p.stdout
        p = subprocess.run([sys.executable, "-m", "kern.evals", "--model", d, "--tasks", "gibtsnicht"], cwd=ROOT,
                           capture_output=True, text=True, timeout=60)
        assert p.returncode != 0 and "Unbekannte Aufgabe" in p.stderr and "Fehler:" in p.stderr
        p = subprocess.run([sys.executable, "-m", "kern.evals", "--model", d, "--limit", "0"], cwd=ROOT,
                           capture_output=True, text=True, timeout=60)
        assert p.returncode == 2 and "größer als 0" in p.stderr, p.stderr
        # Offline mit leerem Cache: Aufgabe scheitert, Text wird trotzdem bewertet, JSON bleibt gültig
        txt = os.path.join(tmp, "text.txt")
        with open(txt, "w", encoding="utf-8") as f:
            f.write("Ein kurzer Text für bits pro Byte. " * 5)
        out2 = os.path.join(tmp, "teil.json")
        p = subprocess.run([sys.executable, "-m", "kern.evals", "--model", d, "--tasks", "arc_easy", "--offline",
                            "--cache-dir", os.path.join(tmp, "leer"), "--texts", txt, "--out", out2, "--quiet"],
                           cwd=ROOT, capture_output=True, text=True, timeout=300)
        assert p.returncode == 1, (p.returncode, p.stderr)
        assert "FEHLER" in p.stdout and "fehlgeschlagen" in p.stderr, (p.stdout, p.stderr)
        rep = json.load(open(out2, encoding="utf-8"))
        assert rep["vollstaendig"] is True and "fehler" in rep["ergebnisse"]["arc_easy"]
        assert rep["ergebnisse"]["bpb:text.txt"]["metriken"]["bpb"] > 0
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    failed = 0
    for name, fn in list(globals().items()):
        if name.startswith("test_") and callable(fn):
            try:
                fn()
                print("ok", name, flush=True)
            except Exception as e:  # noqa: BLE001
                failed += 1
                import traceback
                traceback.print_exc()
                print("FEHLER", name, e, flush=True)
    if "dir" in _cache:
        shutil.rmtree(_cache["dir"], ignore_errors=True)
    print("alle Tests bestanden" if not failed else f"{failed} Test(s) fehlgeschlagen")
    sys.exit(1 if failed else 0)
