"""Own player file, pack settings, own sky and biome, solid fills: a small pack made here, drawn and measured."""
import io, json, shutil, sys, tempfile, unittest
from contextlib import redirect_stdout
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "py"))
from packlab import api, cli  # noqa: E402
from packlab.web import App  # noqa: E402
from PIL import Image, ImageChops  # noqa: E402

TMP = Path(tempfile.mkdtemp(prefix="packlab-sicht-"))
PACK = TMP / "Nebelwerk Sicht"
HOURS = {"nacht": (40, 40, 200), "frueh": (40, 200, 200), "mittag": (220, 200, 40), "abend": (200, 40, 160)}  # one colour per quarter of query.time_of_day
HELM, BAR = (30, 160, 60), (250, 120, 20)


def cube(name, x, y, size):  # a board 16 pixels in front of the eye (height 1.62 / 0.9375 = 27.6 pixels), as the player's model sees it
    face = {"uv": [0, 0], "uv_size": [4, 4]}
    return {"description": {"identifier": f"geometry.nebel.{name}", "texture_width": 4, "texture_height": 4, "visible_bounds_width": 4, "visible_bounds_height": 4},
            "bones": [{"name": "tafel", "pivot": [0, 24, 0], "cubes": [{"origin": [x - size / 2, 27.6 + y - size / 2, 16], "size": [size, size, 1], "uv": {s: face for s in ("north", "south", "east", "west", "up", "down")}}]}]}


def write():
    ident = lambda n: {"uuid": f"5b0c2f3e-0000-4000-8000-00000000000{n}", "version": [0, 0, 1]}
    show = lambda cond, geo, tex, mat: {"geometry": geo, "materials": [{"*": mat}], "textures": tex, "ignore_lighting": True, **({"arrays": {"textures": {"Array.zeit": [f"Texture.{h}" for h in HOURS]}}} if "Array" in tex[0] else {})}
    air = lambda name, zenith: {"format_version": "1.21.40", "minecraft:atmosphere_settings": {"description": {"identifier": name}, "sky_zenith_color": zenith, "sky_horizon_color": zenith, "horizon_blend_stops": {"min": 0, "start": .2, "mie_start": .4, "max": 1}}}
    biome = {"format_version": "1.21.40", "minecraft:client_biome": {"description": {"identifier": "minecraft:desert"}, "components": {"minecraft:atmosphere_identifier": {"atmosphere_identifier": "nebel:wueste"}}}}
    files = {
        "manifest.json": {"format_version": 2, "header": {"name": "Nebelwerk Sicht", "description": "", "min_engine_version": [1, 21, 0], **ident(1)}, "modules": [{"type": "resources", **ident(2)}],
                          "settings": [{"type": "label", "text": "Anzeige"}, {"type": "toggle", "text": "Uhr", "name": "nebel:uhr", "default": True}, {"type": "toggle", "text": "Helm links", "name": "nebel:links", "default": False}]},
        "entity/player.entity.json": {"format_version": "1.10.0", "minecraft:client_entity": {"description": {
            "identifier": "minecraft:player", "materials": {"default": "entity_alphatest", "vorn": "nebel_vorn"}, "geometry": {"default": "geometry.nebel.uhr", "helm": "geometry.nebel.helm", "helm_links": "geometry.nebel.helm_links"},
            "textures": {"default": "textures/entity/steve", **{h: f"textures/nebel/{h}" for h in HOURS}, "helm": "textures/nebel/helm"},
            "animations": {"root": "controller.animation.player.base", "fehlt": "animation.nebel.gibtsnicht"}, "scripts": {"scale": "0.9375", "animate": ["root", "fehlt"]},
            "render_controllers": [{"controller.render.nebel.uhr": "variable.is_first_person && query.is_pack_setting_enabled('nebel:uhr')"},
                                   {"controller.render.nebel.helm": "variable.is_first_person && query.armor_texture_slot(0) == 2 && !query.is_pack_setting_enabled('nebel:links')"},
                                   {"controller.render.nebel.helm_links": "variable.is_first_person && query.armor_texture_slot(0) == 2 && query.is_pack_setting_enabled('nebel:links')"}]}}},
        "render_controllers/nebel.json": {"format_version": "1.8.0", "render_controllers": {
            "controller.render.nebel.uhr": show(1, "Geometry.default", ["Array.zeit[math.floor(query.time_of_day * 4)]"], "Material.default"),
            "controller.render.nebel.helm": show(1, "Geometry.helm", ["Texture.helm"], "Material.vorn"), "controller.render.nebel.helm_links": show(1, "Geometry.helm_links", ["Texture.helm"], "Material.vorn")}},
        "models/entity/nebel.geo.json": {"format_version": "1.12.0", "minecraft:geometry": [cube("uhr", 0, 5, 4), cube("helm", 7, 0, 4), cube("helm_links", -7, 0, 4)]},
        "materials/entity.material": {"materials": {"version": "1.0.0", "nebel_vorn:entity_alphatest": {"+states": ["DisableDepthTest"]}}},
        "atmospherics/luft.json": air("minecraft:default_atmospherics", {"0.0": "#7030c0", "0.25": "#d07020", "0.5": "#100818", "0.75": "#d07020"}), "atmospherics/wueste.json": air("nebel:wueste", "#20a050"),
        "biomes/desert.client_biome.json": biome,
        "ui/hud_screen.json": {"namespace": "hud", "root_panel": {"modifications": [{"array_name": "controls", "operation": "insert_back", "value": [{"nebel_strich": {"type": "image", "texture": "textures/ui/nebel_strich", "size": [100, 2], "offset": [0, 40], "layer": 9}}, {"nebel_deckel": {"type": "image", "texture": "textures/ui/nebel_strich", "size": [40, 20], "layer": 30}}]}]}},
        "textures/ui/nebel_strich.json": {"nineslice_size": 1, "base_size": [1, 1]},
    }
    for path, j in files.items():
        (PACK / path).parent.mkdir(parents=True, exist_ok=True)
        (PACK / path).write_text(json.dumps(j), "utf-8")
    for name, c in {**{f"nebel/{h}": c for h, c in HOURS.items()}, "nebel/helm": HELM}.items():
        (PACK / f"textures/{name}.png").parent.mkdir(parents=True, exist_ok=True)
        Image.new("RGBA", (4, 4), (*c, 255)).save(PACK / f"textures/{name}.png")
    Image.new("RGBA", (1, 1), (*BAR, 255)).save(PACK / "textures/ui/nebel_strich.png")


class OwnView(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        write()
        cls.app = App().start()
        cls.s = s = cls.app.add(PACK)
        cls.scenes = api.auto_objects(s)
        view, hud = cls.scenes["ich-sicht"], lambda name, **k: {**api.ui_jobs(s, TMP, ["hud"], ("desktop",), None, k.pop("state", None), **k)[0], "name": name, "out": str(TMP / f"{name}.png")}
        shot = lambda name, spec: {"name": name, "spec": {"mode": "classic", "time": 0, **spec}, "w": 640, "h": 360, "out": str(TMP / f"{name}.png")}
        jobs = [shot(h, {**view, "time": t}) for h, t in (("mittag", .05), ("abend", .3), ("nacht", .55), ("frueh", .8))] + [
            shot("ohne", {**view, "settings": {"nebel:uhr": False, "nebel:links": True}}), shot("nackt", {**view, "armor": []}),
            shot("tag", cls.scenes["himmel-tag"]), shot("sonne", cls.scenes["himmel-abend"]), shot("wueste", {**cls.scenes["himmel-tag"], "biome": "desert"}),
            hud("hud"), hud("hud-aus", settings={"nebel:uhr": False})]
        cls.r = {x["name"]: x for x in api.render(cls.app, s, jobs)}
        cls.px = {n: Image.open(x["out"]).convert("RGB") for n, x in cls.r.items() if x["ok"]}

    @classmethod
    def tearDownClass(cls):
        cls.app.stop()
        shutil.rmtree(TMP, ignore_errors=True)

    def near(self, pic, want, x, y, tol=6):
        got = self.px[pic].getpixel((x, y))
        self.assertTrue(all(abs(a - b) <= tol for a, b in zip(got, want)), f"{pic} {x},{y}: {got} statt {want}")

    def spot(self, dx, dy, h=360, w=640):  # field of view 66 (standing), everything 16 model pixels away; the meadow's camera looks down a little, the boards are wide enough for that
        k = h / 2 / .64941 / 16
        return round(w / 2 + dx * k), round(h / 2 - dy * k)

    def test_all_drawn(self):
        for n, x in self.r.items():
            self.assertTrue(x["ok"], (n, x.get("error")))

    def test_clock_counts_from_midnight(self):
        for h, c in HOURS.items():
            self.near(h, c, *self.spot(0, 5))

    def test_right_side_of_the_model_is_right_on_the_picture(self):
        self.near("mittag", HELM, *self.spot(7, 0))

    def test_settings_switch(self):
        self.assertEqual(self.s.stack.index()["settings"], {"nebel:uhr": True, "nebel:links": False})
        self.near("ohne", HELM, *self.spot(-7, 0))
        for pic, at, c in (("ohne", (0, 5), HOURS["mittag"]), ("ohne", (7, 0), HELM), ("nackt", (7, 0), HELM)):
            self.assertNotEqual(self.px[pic].getpixel(self.spot(*at)), c)

    def test_only_unknown_names_are_reported(self):
        w = " ".join(self.r["mittag"].get("warnings", []))
        self.assertIn("animation.nebel.gibtsnicht", w)
        self.assertNotIn("controller.animation.player.base", w)
        self.assertIn("controller.animation.player.base", self.s.stack.catalog["inside"])

    def test_own_sky_and_biome(self):
        r, g, b = self.px["tag"].getpixel((320, 20))
        self.assertTrue(b > r > g, (r, g, b))
        r, g, b = self.px["wueste"].getpixel((320, 20))
        self.assertTrue(g > r and g > b, (r, g, b))
        r, g, b = self.px["sonne"].getpixel((40, 20))
        self.assertTrue(r > g > b, (r, g, b))

    def test_view_behind_the_hud(self):
        at = self.spot(0, 5, 1080, 1920)
        self.near("hud", HOURS["mittag"], *at)
        self.assertNotEqual(self.px["hud-aus"].getpixel(at), HOURS["mittag"])

    def test_one_pixel_with_a_slice_is_a_solid_fill(self):
        for x in (762, 860, 960, 1060, 1157):  # 100 x 2 at gui scale 4, 40 below the middle
            self.near("hud", BAR, x, 700, 2)

    def test_crosshair_lies_below_windows(self):
        self.near("hud", BAR, 960, 540, 2)

    def test_check(self):
        f = api.check(self.s)["findings"]
        text = [x["message"] for x in f if x["level"] == "error"]
        self.assertTrue(any("animation.nebel.gibtsnicht" in t for t in text), text)
        self.assertFalse(any("player.base" in t or "manifest settings" in t for t in text), text)


class Measured(unittest.TestCase):
    """Sizes read off real screenshots (docs/groessen.md), drawn with Mojang's files alone."""
    @classmethod
    def setUpClass(cls):
        empty = TMP / "leer"
        empty.mkdir(parents=True, exist_ok=True)
        (empty / "manifest.json").write_text(json.dumps({"format_version": 2, "header": {"name": "Nebelwerk leer", "description": "", "uuid": "5b0c2f3e-0000-4000-8000-0000000000a1", "version": [0, 0, 1], "min_engine_version": [1, 21, 0]}, "modules": [{"type": "resources", "uuid": "5b0c2f3e-0000-4000-8000-0000000000a2", "version": [0, 0, 1]}]}), "utf-8")
        cls.app = App().start()
        s = cls.app.add(empty)
        base = {"hotbar": [], "gamemode": "creative"}
        job = lambda name, size=(1000, 1000), **state: {**api.ui_jobs(s, TMP, ["hud"], ("desktop",), size, {**base, **state}, tree=True, background="#405060" if name in ("figur", "chat") else None)[0], "name": name, "out": str(TMP / f"m-{name}.png")}
        cls.r = {x["name"]: x for x in api.render(cls.app, s, [
            job("arm"), job("apfel", hotbar=[{"item": "minecraft:apple"}]), job("block", hotbar=[{"item": "minecraft:command_block"}]),
            job("figur", (1486, 1091), paper_doll=True), job("chat", (2560, 1400), chat=["eins", "zwei"])])}
        cls.px = {n: Image.open(x["out"]).convert("RGB") for n, x in cls.r.items() if x["ok"]}

    @classmethod
    def tearDownClass(cls):
        cls.app.stop()

    def test_nothing_is_blamed_on_the_pack(self):
        for n, x in self.r.items():
            self.assertTrue(x["ok"], (n, x.get("error")))
            self.assertEqual(x["ui"]["problems"], [], n)

    def differs(self, a, b, box):
        return ImageChops.difference(self.px[a].crop(box), self.px[b].crop(box)).convert("L").point(lambda v: 255 * (v > 12)).getbbox()

    def test_what_the_hand_holds_is_seen(self):  # arm, item and block reach in from the lower right and leave the rest of the view alone
        for other in ("apfel", "block"):
            x0, y0, x1, y1 = self.differs("arm", other, (0, 0, 1000, 880))
            self.assertTrue(x0 > 560 and y0 > 380 and x1 > 990 and y1 > 870, (other, x0, y0, x1, y1))

    def test_figure_in_the_corner(self):  # 15 units per block: 28 high; top left corner of its field at 15, 15; real picture: head 43, feet 129 at scale 3
        im = self.px["figur"].crop((0, 0, 300, 149))
        x0, y0, x1, y1 = ImageChops.difference(im, Image.new("RGB", im.size, (0x40, 0x50, 0x60))).getbbox()
        self.assertTrue(abs(y0 - 45) <= 3 and abs(y1 - 129) <= 3 and abs((x0 + x1) / 2 - 67) <= 4, (x0, y0, x1, y1))

    def test_chat_lines(self):  # starts 50 below the top, 11 per line
        y = sorted({t[2][1] for t in self.r["chat"]["tree"] if t[0].endswith("chat_background")})
        self.assertEqual(y, [50, 61])


class Output(unittest.TestCase):
    def test_similar_hints_are_one_line(self):
        f = [{"level": "info", "source": "x", "message": f"Link to sounds/a{i}", "file": "s.json", "line": None} for i in range(9)] + [{"level": "error", "source": "x", "message": f"weg: textures/{i}", "file": "", "line": None} for i in range(2)]
        out = io.StringIO()
        with redirect_stdout(out):
            cli.show(f)
        self.assertEqual(len(out.getvalue().splitlines()), 3)
        self.assertIn("und 8 weitere", out.getvalue())


if __name__ == "__main__":
    unittest.main()
