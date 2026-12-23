"""Local HTTP server: pack stack for the engine, plus the API of the web surface. Binds to 127.0.0.1 only."""
import json, re, secrets, shutil, struct, tempfile, threading, urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from . import fonts, packs

ROOT = Path(__file__).resolve().parents[2]
MIME = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".png": "image/png", ".mp4": "video/mp4", ".svg": "image/svg+xml"}


def _color(v):
    if isinstance(v, str):
        h = v.lstrip("#")
        n = [int(h[i:i + 2], 16) for i in range(0, len(h), 2)]
        return n[1:] + n[:1] if len(n) == 4 else n
    return [int(x) for x in v] if isinstance(v, list) else [int(v)] * 3


def texture_set(stack, rel):
    """PBR layers for a colour texture. A set below the pack that supplies the colour does not apply."""
    base = re.sub(r"\.(png|tga|jpe?g)$", "", rel)
    for p in reversed(stack.layers["rp"]):
        f = base + ".texture_set.json"
        if f in p.fileset:
            try:
                s = packs.load(p.root / f)["minecraft:texture_set"]
            except Exception:
                return None
            folder = base.rpartition("/")[0]
            out = {}
            for key, sss in (("metalness_emissive_roughness_subsurface", True), ("metalness_emissive_roughness", False)):
                v = s.get(key)
                if isinstance(v, str) and not re.fullmatch(r"#[0-9a-fA-F]{6,8}", v):
                    out.update(mers=f"{folder}/{v}", sss=sss)
                elif v is not None:
                    c = [x / 255 for x in _color(v)]
                    out.update(mersColor=(c + [0, 0, 0, 0])[:4] if sss else c[:3] + [0], sss=sss)
                if v is not None:
                    break
            for key in ("normal", "heightmap"):
                if isinstance(s.get(key), str) and not s[key].startswith("#"):
                    out[key] = f"{folder}/{s[key]}"
            if isinstance(s.get("color"), list) or str(s.get("color", "")).startswith("#"):
                out["colorValue"] = (_color(s["color"]) + [255])[:4]
            return out
        if any(base + e in p.fileset for e in packs.TEX_EXT):
            return None
    return None


class Session:
    def __init__(self, source, subpack=None, name=None, under=()):
        self.id, self.source = secrets.token_hex(6), Path(source)
        self.name = name or self.source.name
        self.dir = packs.unpack(source)
        self.packs = packs.find_packs(self.dir)
        if not self.packs:
            shutil.rmtree(self.dir, ignore_errors=True)
            raise packs.PackError("Kein Pack gefunden (manifest.json fehlt)")
        self.below = [packs.unpack(u) for u in under]  # foreign packs the tested one is laid over
        self.base = base = [p for d in self.below for p in packs.find_packs(d)]
        for p in base:
            p.under = True
        self.stack = packs.Stack(base + self.packs, subpack=subpack)
        self.out = Path(tempfile.mkdtemp(prefix="packlab-out-"))

    def close(self):
        for d in (self.dir, *self.below):
            shutil.rmtree(d, ignore_errors=True)
        shutil.rmtree(self.out, ignore_errors=True)


class Httpd(ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 512  # a render opens many connections at once; a short queue drops them and costs seconds


class App:
    """Shared by the CLI (temporary server for rendering) and the web surface."""

    def __init__(self, port=0):
        self.sessions = {}
        app = self

        class H(Handler):
            pass
        H.app = app
        self.httpd = Httpd(("127.0.0.1", port), H)
        self.port = self.httpd.server_address[1]
        self.url = f"http://127.0.0.1:{self.port}"

    def start(self):
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()
        return self

    def add(self, *a, **k):
        s = Session(*a, **k)
        self.sessions[s.id] = s
        return s

    def stop(self):
        self.httpd.shutdown()
        self.httpd.server_close()
        for s in self.sessions.values():
            s.close()


class Handler(BaseHTTPRequestHandler):
    app = None
    protocol_version = "HTTP/1.1"
    disable_nagle_algorithm = True  # small answers would wait 40 ms each otherwise
    wbufsize = -1

    def log_message(self, *a):
        pass

    def send(self, body, mime="application/json", code=200):
        if not isinstance(body, bytes):
            body = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(body)

    def local(self):  # blocks DNS rebinding and cross-site requests from other web pages
        host = (self.headers.get("Host") or "").rsplit(":", 1)[0]
        origin = self.headers.get("Origin")
        return host in ("127.0.0.1", "localhost") and (not origin or urllib.parse.urlparse(origin).hostname in ("127.0.0.1", "localhost"))

    def handle_any(self, method):
        try:
            if not self.local():
                return self.send({"error": "Nur lokal erreichbar"}, code=403)
            u = urllib.parse.urlparse(self.path)
            parts = [urllib.parse.unquote(x) for x in u.path.split("/")[1:]]
            query = {k: v[0] for k, v in urllib.parse.parse_qs(u.query).items()}
            if parts[0] == "s" and method == "GET":
                return self.stack(parts[1:])
            if parts[0] == "far" and method == "GET" and re.fullmatch(r"[0-9a-f]{16}\.bin", parts[-1]):  # the wide landscape of a take
                from . import far
                f = far.CACHE / parts[-1]
                return self.send(f.read_bytes(), "application/octet-stream") if f.is_file() else self.send({"error": "Nicht gefunden"}, code=404)
            if parts[0] == "api":
                from . import api
                return api.handle(self, method, parts[1:], query)
            return self.static(parts)
        except packs.PackError as e:
            self.send({"error": str(e)}, code=400)
        except (BrokenPipeError, ConnectionResetError):
            pass
        except Exception as e:
            self.send({"error": f"{type(e).__name__}: {e}"}, code=500)

    def do_GET(self):
        self.handle_any("GET")

    def do_POST(self):
        self.handle_any("POST")

    def static(self, parts):
        if parts == ["favicon.ico"]:
            return self.send(b"", "image/x-icon")
        if parts in ([""], ["index.html"]):
            parts = ["web", "index.html"]
        if parts[0] not in ("web", "engine") or ".." in parts:
            return self.send({"error": "Nicht gefunden"}, code=404)
        p = ROOT.joinpath(*parts)
        if not p.is_file():
            return self.send({"error": "Nicht gefunden"}, code=404)
        self.send(p.read_bytes(), MIME.get(p.suffix, "application/octet-stream"))

    def stack(self, parts):
        s = self.app.sessions.get(parts[0])
        if not s:
            return self.send({"error": "Sitzung unbekannt"}, code=404)
        what, rel, st = parts[1], "/".join(parts[2:]), s.stack
        if what == "index":
            return self.send(st.index())
        if what == "ui":
            return self.send(st.ui())
        if what == "lang":
            return self.send(st.lang(re.sub(r"\W", "", rel) or "en_US"))
        if what == "slice":  # nine-slice data beside a texture
            return self.send(st.slice(rel))
        if what == "ids":
            return self.send(packs.item_ids())
        if what == "font":
            return self.send(fonts.sheet(rel), "application/octet-stream") if rel else self.send(fonts.providers())
        if what == "merged":
            return self.send(st.merged(rel))
        if what == "texset":
            return self.send(texture_set(st, rel) or {})
        if what == "tex":
            p = st.picture(rel)
            if not p:
                return self.send({"error": "fehlt"}, code=404)
            w, h, px = p
            return self.send(struct.pack("<II", w, h) + px, "application/octet-stream")
        if what == "file" and parts[2] in ("rp", "bp"):
            p = st.path(parts[2], "/".join(parts[4:]), int(parts[3]))
            return self.send(p.read_bytes(), "application/octet-stream") if p else self.send({"error": "fehlt"}, code=404)
        self.send({"error": "Nicht gefunden"}, code=404)
