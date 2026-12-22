"""End-to-end tests on the generated demo add-on. Run: python3 -m unittest discover -s packlab/tests"""
import hashlib, io, json, shutil, stat, subprocess, sys, tempfile, unittest, zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "py"))
from packlab import api, checks, packs  # noqa: E402
from packlab.web import App  # noqa: E402
from PIL import Image  # noqa: E402

TMP = Path(tempfile.mkdtemp(prefix="packlab-test-"))
DEMO = TMP / "demo"
RP, BP = "Nebelwerk RP", "Nebelwerk BP"


def setUpModule():
    subprocess.run([sys.executable, str(ROOT / "demo/make_demo.py"), str(DEMO)], check=True)


def tearDownModule():
    shutil.rmtree(TMP, ignore_errors=True)


class Render(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.app = App().start()
        cls.s = cls.app.add(DEMO)
        top = lambda b, d=2.0: {"objects": [{"block": b}], "ground": False, "freeCamera": {"pos": [.5, 1 + d, .5], "at": [.5, 0, .5], "fov": 28.072486935852957}}
        side = {"objects": [{"block": "nebelwerk:nebelplatte"}], "ground": False, "freeCamera": {"pos": [.5, .5, -2], "at": [.5, .5, 0], "fov": 28.072486935852957}}
        walk = {"objects": [{"entity": "nebelwerk:schlurf", "state": "walk"}], "camera": {"move": "orbit"}, "duration": 1}
        j = lambda n, spec, w=160, h=160, **k: {"name": n, "spec": spec, "w": w, "h": h, "out": str(TMP / f"{n}.{'mp4' if k.get('duration') else 'png'}"), **k}
        jobs = [j("top", top("nebelwerk:nebelplatte")), j("side", side), j("gras", {**side, "objects": [{"block": "minecraft:grass_block"}]}), j("flip", top("nebelwerk:stroemung"), t=.4), j("a", walk, 320, 180, t=.5), j("b", walk, 320, 180, t=.5), j("c", walk, 320, 180, t=.9),
                j("vv", {**walk, "mode": "vv"}, 320, 180), j("night", {**walk, "mode": "vv", "time": .5}, 320, 180), j("film", walk, 320, 180, duration=1, fps=10)]
        cls.r = {x["name"]: x for x in api.render(cls.app, cls.s, jobs)}

    @classmethod
    def tearDownClass(cls):
        cls.app.stop()

    def test_all_jobs_ok_without_warnings(self):
        for n, x in self.r.items():
            self.assertTrue(x["ok"], f"{n}: {x.get('error')}")
            self.assertEqual(x["warnings"], [], n)
            self.assertIn("SwiftShader", x["gpu"])

    def texels(self, name, tex, shade=1.0, frame=0):
        shot, t = Image.open(TMP / f"{name}.png").convert("RGB"), Image.open(DEMO / RP / f"textures/blocks/{tex}.png").convert("RGB")
        worst = 0
        for y in range(16):
            for x in range(16):
                want = [round(v * shade) for v in t.getpixel((x, y + 16 * frame))]
                for px, py in ((2, 2), (5, 5), (8, 8)):
                    worst = max(worst, *(abs(a - b) for a, b in zip(shot.getpixel((x * 10 + px, y * 10 + py)), want)))
        return worst

    def test_top_face_is_pixel_exact(self):
        self.assertEqual(self.texels("top", "nebelplatte"), 0)

    def test_side_face_has_exact_texels_times_face_shade(self):
        self.assertLessEqual(self.texels("side", "nebelplatte", .8), 1)

    def test_grass_side_tints_only_the_grass(self):  # the texture's alpha marks what the biome colours
        p = Image.open(TMP / "gras.png").convert("RGB")
        r, g, _ = p.getpixel((80, 5))
        self.assertGreater(g, r)
        r, g, b = p.crop((0, 60, 160, 150)).resize((1, 1), Image.BOX).getpixel((0, 0))
        self.assertTrue(r > g > b and r > 1.2 * g, (r, g, b))

    def test_flipbook_shows_the_right_frame(self):  # 4 ticks per frame, 0.4 s = 8 ticks = frame 2
        self.assertLessEqual(self.texels("flip", "stroemung", frame=2), 1)

    def test_deterministic_and_animated(self):
        h = lambda n: hashlib.sha1((TMP / f"{n}.png").read_bytes()).hexdigest()
        self.assertEqual(h("a"), h("b"))
        self.assertNotEqual(h("a"), h("c"))

    def test_time_of_day_changes_vibrant_visuals(self):
        mean = lambda n: sum(Image.open(TMP / f"{n}.png").convert("RGB").tobytes()) / (320 * 180 * 3)
        self.assertGreater(mean("vv"), mean("night") * 1.5)

    def test_film_has_all_frames(self):
        n = subprocess.run(["ffprobe", "-v", "error", "-count_frames", "-show_entries", "stream=nb_read_frames", "-of", "csv=p=0", str(TMP / "film.mp4")], capture_output=True, text=True).stdout.strip()
        self.assertEqual(n, "10")


class Checks(unittest.TestCase):
    def report(self, change):
        d = Path(tempfile.mkdtemp(dir=TMP))
        shutil.copytree(DEMO, d, dirs_exist_ok=True)
        change(d)
        return checks.run(packs.Stack(packs.find_packs(d)), d, external=False)

    def has(self, rep, text, level="error"):
        self.assertTrue(any(text in f["message"] and f["level"] == level for f in rep), f"{text!r} fehlt in {[f['message'] for f in rep]}")

    @staticmethod
    def edit(p, f):
        j = json.loads(p.read_text("utf-8"))
        f(j)
        p.write_text(json.dumps(j), "utf-8")

    def test_clean_pack_is_clean(self):
        self.assertEqual(self.report(lambda d: None).counts()["error"], 0)

    def test_missing_sound_is_found(self):
        def add(d):
            (d / RP / "sounds").mkdir(exist_ok=True)
            (d / RP / "sounds/da.ogg").write_bytes(b"OggS")
            (d / RP / "sounds/sound_definitions.json").write_text(json.dumps({"format_version": "1.14.0", "sound_definitions": {"nw.a": {"sounds": ["sounds/da", {"name": "sounds/weg"}]}}}))
        found = [f["message"] for f in self.report(add) if "Sound-Datei" in f["message"]]
        self.assertEqual(found, ["Sound-Datei fehlt: sounds/weg"])

    def test_seeded_mistakes_are_found(self):
        def broken(d):
            (d / RP / "textures/entity/schlurf.png").rename(d / RP / "textures/entity/Schlurf.png")
            (d / BP / "items/nebelkern.json").write_text('{\n "a": 1\n "b": 2 }')
            (d / BP / "scripts/main.js").write_text("import { world } from '@minecraft/server';\nworld.(;\n")
            self.edit(d / BP / "blocks/nebelplatte.json", lambda j: j["minecraft:block"]["components"]["minecraft:material_instances"]["*"].update(texture="gibtsnicht"))
            self.edit(d / BP / "blocks/dunstlampe.json", lambda j: j["minecraft:block"]["components"].update({"minecraft:geometry": "geometry.weg"}))
            self.edit(d / RP / "animation_controllers/schlurf.ac.json", lambda j: j["animation_controllers"]["controller.animation.nw_schlurf.bewegung"]["states"]["ruhe"].update(transitions=[{"gehen": "query.quatsch_abfrage > 1"}]))
            self.edit(d / RP / "entity/schlurf.entity.json", lambda j: j["minecraft:client_entity"]["description"].update(render_controllers=["controller.render.weg"]))
            self.edit(d / BP / "manifest.json", lambda j: j["dependencies"][1].update(version="9.9.9"))
        r = self.report(broken)
        for t in ("Groß-/Kleinschreibung", "delimiter", "SyntaxError", "gibtsnicht", "geometry.weg", "quatsch_abfrage", "controller.render.weg", "9.9.9"):
            self.has(r, t)
        self.assertEqual(next(f["line"] for f in r if "SyntaxError" in f["message"]), 2)


class Unpacking(unittest.TestCase):
    def archive(self, *entries):
        b = io.BytesIO()
        with zipfile.ZipFile(b, "w", zipfile.ZIP_DEFLATED) as z:
            for n, d in entries:
                z.writestr(n, d)
        p = TMP / f"{hashlib.sha1(b.getvalue()).hexdigest()}.mcpack"
        p.write_bytes(b.getvalue())
        return p

    def test_rejects_dangerous_archives(self):
        link = zipfile.ZipInfo("a")
        link.external_attr = (stat.S_IFLNK | 0o777) << 16
        for e in (("../boese.txt", "x"), ("/etc/x", "x"), ("C:\\x", "x"), (link, "/etc/passwd"), ("bombe.bin", b"\0" * 30_000_000)):
            with self.assertRaises(packs.PackError, msg=str(e[0])):
                packs.unpack(self.archive(e))

    def test_nested_mcpack(self):
        inner = self.archive(("manifest.json", (DEMO / RP / "manifest.json").read_text()))
        d = packs.unpack(self.archive(("rp.mcpack", inner.read_bytes())))
        self.assertEqual([p.kind for p in packs.find_packs(d)], ["rp"])
        shutil.rmtree(d)

    def test_png_with_broken_extra_chunk_is_read_like_in_the_game(self):
        src = DEMO / RP / "textures/entity/schlurf.png"
        d = src.read_bytes()
        (TMP / "p.png").write_bytes(d[:33] + b"\0\0\0\4iCCPabcd\0\0\0\0" + d[33:])
        self.assertEqual(packs.texture_rgba(TMP / "p.png"), packs.texture_rgba(src))

    def test_shape_rules(self):
        r = subprocess.run(["node", str(ROOT / "tests/shapes_unit.mjs")], text=True, capture_output=True)
        self.assertEqual((r.stdout, r.stderr), ("", ""))

    def test_tga_matches_reference(self):
        im = Image.open(DEMO / RP / "textures/entity/schlurf.png")
        for comp in (None, "tga_rle"):
            im.save(TMP / "t.tga", compression=comp)
            self.assertEqual(packs.texture_rgba(TMP / "t.tga")[2], im.tobytes())


if __name__ == "__main__":
    unittest.main()
