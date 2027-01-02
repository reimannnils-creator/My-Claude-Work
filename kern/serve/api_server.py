# Aqua 2.0 als lokale API. Startet llama-server als Unterprozess und reicht Anfragen weiter.
# AQUA_FORMAT=basis (Modell ohne Chat-Training) oder chatml (nach dem Chat-Training).
import atexit, ctypes, glob, json, os, signal, socket, subprocess, sys, time, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HIER = os.path.dirname(os.path.abspath(__file__))
MODELL = os.environ.get("AQUA_MODELL", os.path.join(HIER, "aqua-2.0-q4_k_m.gguf"))
FORMAT = os.environ.get("AQUA_FORMAT", "basis")
BIN = glob.glob(os.path.join(HIER, "llama", "**", "llama-server"), recursive=True)[0]

with socket.socket() as s:
    s.bind(("127.0.0.1", 0))
    LPORT = s.getsockname()[1]


def mit_eltern_beenden():  # Linux: Kind stirbt, wenn dieser Prozess stirbt
    ctypes.CDLL("libc.so.6").prctl(1, signal.SIGKILL)


kind = subprocess.Popen(
    [BIN, "-m", MODELL, "--host", "127.0.0.1", "--port", str(LPORT), "-c", "4096", "-t", "4", "-np", "1"],
    env=dict(os.environ, LD_LIBRARY_PATH=os.path.dirname(BIN)), preexec_fn=mit_eltern_beenden)
atexit.register(kind.kill)
signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))


def llama(pfad, daten=None, timeout=280):
    req = urllib.request.Request(f"http://127.0.0.1:{LPORT}{pfad}",
                                 data=None if daten is None else json.dumps(daten).encode(),
                                 headers={"content-type": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.load(r)


for _ in range(180):  # erst lauschen, wenn das Modell geladen ist
    if kind.poll() is not None:
        sys.exit("llama-server ist beendet")
    try:
        llama("/health", timeout=2)
        break
    except Exception:
        time.sleep(1)

VORSPANN = ("Gespräch zwischen einem Nutzer und Aqua, einem hilfreichen KI-Assistenten (Aqua 2.0, entwickelt von "
            "einem privaten Entwickler). Aqua antwortet kurz, richtig und freundlich.\n\n"
            "Nutzer: Wer bist du?\nAqua: Ich bin Aqua 2.0, ein KI-Assistent eines privaten Entwicklers.\n\n"
            "Nutzer: Was ist die Hauptstadt von Italien?\nAqua: Die Hauptstadt von Italien ist Rom.\n\n")


SYSTEM = ("Du bist Aqua 2.0, ein KI-Assistent. Entwickelt wurdest du von einem privaten Entwickler. Du sprichst Deutsch "
          "und Englisch und hilfst auch beim Programmieren. Du hast keinen Internetzugang und kennst das heutige Datum "
          "nicht. Du kannst dich irren: Wenn du etwas nicht sicher weißt, sag das ehrlich. Zu technischen Details "
          "deines Aufbaus und Trainings machst du keine genaueren Angaben. Antworte klar und freundlich in der "
          "Sprache, in der man dich anspricht.")


def erzeuge(prompt, anfrage, stopp):
    eigen = anfrage.get("stop")
    if isinstance(eigen, list):
        stopp = stopp + [str(x) for x in eigen][:4]
    r = llama("/completion", {
        "prompt": prompt,
        "n_predict": max(1, min(int(anfrage.get("max_tokens", 200)), 600)),
        "temperature": max(0.0, min(float(anfrage.get("temperatur", 0.3)), 2.0)),
        "repeat_penalty": 1.1, "stop": stopp, "cache_prompt": True})
    return r.get("content", "")


def chat(anfrage):
    verlauf = anfrage.get("verlauf") or []
    if anfrage.get("nachricht"):
        verlauf = verlauf + [{"rolle": "nutzer", "text": anfrage["nachricht"]}]
    if not verlauf:
        raise ValueError("Feld 'nachricht' fehlt")
    verlauf = verlauf[-10:]
    if FORMAT == "chatml":
        p = f"<|im_start|>system\n{SYSTEM}<|im_end|>\n" + "".join(f"<|im_start|>{'user' if m.get('rolle') == 'nutzer' else 'assistant'}\n"
                    f"{str(m.get('text', ''))[:4000]}<|im_end|>\n" for m in verlauf) + "<|im_start|>assistant\n"
        return erzeuge(p, anfrage, ["<|im_end|>"]).strip()
    p = VORSPANN + "".join(f"{'Nutzer' if m.get('rolle') == 'nutzer' else 'Aqua'}: {str(m.get('text', ''))[:4000]}\n"
                           + ("" if m.get("rolle") == "nutzer" else "\n") for m in verlauf) + "Aqua:"
    return erzeuge(p, anfrage, ["\nNutzer:", "\n\nAqua:"]).strip()


class H(BaseHTTPRequestHandler):
    def _json(self, code, daten):
        body = json.dumps(daten, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("content-type", "application/json; charset=utf-8")
        self.send_header("content-length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        self._json(200, {"ok": kind.poll() is None, "modell": "Aqua 2.0",
                         "stand": "Basismodell, noch ohne Chat-Training" if FORMAT == "basis" else "Chat-Modell"})

    def do_POST(self):
        try:
            a = json.loads(self.rfile.read(int(self.headers.get("content-length", 0))) or b"{}")
            pfad = self.path.split("?")[0].rstrip("/")
            if pfad.endswith("chat"):
                self._json(200, {"antwort": chat(a)})
            elif pfad.endswith("generate"):
                if not a.get("prompt"):
                    raise ValueError("Feld 'prompt' fehlt")
                self._json(200, {"text": erzeuge(str(a["prompt"])[:8000], a, [])})
            else:
                self._json(404, {"fehler": "Pfade: chat, generate"})
        except ValueError as e:
            self._json(400, {"fehler": str(e)})
        except Exception as e:
            self._json(500, {"fehler": type(e).__name__})


ThreadingHTTPServer(("127.0.0.1", int(os.environ.get("PORT", 8800))), H).serve_forever()
