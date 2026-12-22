"""JSON UI: interpreter rules, the demo UI pack as pictures, and mistakes that the check has to find."""
import base64, json, shutil, subprocess, sys, tempfile, unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "py"))
from packlab import api, fonts, packs  # noqa: E402
from packlab.web import App  # noqa: E402
from PIL import Image  # noqa: E402

TMP = Path(tempfile.mkdtemp(prefix="packlab-ui-"))
DEMO, HUD, BASE = TMP / "Nebelwerk UI", TMP / "Nebelwerk HUD", TMP / "Fremdes HUD"
BRASS, FROST = (176, 132, 62), (153, 240, 219)


def setUpModule():
    subprocess.run([sys.executable, str(ROOT / "demo/make_ui_demo.py"), str(DEMO)], check=True, stdout=subprocess.DEVNULL)
    subprocess.run([sys.executable, str(ROOT / "demo/make_hud_demo.py"), str(HUD)], check=True, stdout=subprocess.DEVNULL)
    ident = lambda n: {"uuid": f"7c1c1d6e-0000-4000-8000-00000000000{n}", "version": [1, 0, 0]}
    for path, j in {  # a foreign HUD pack that swaps the whole content and only offers its hook
        "manifest.json": {"format_version": 2, "header": {"name": "Fremdes HUD", "description": "", "min_engine_version": [1, 21, 0], **ident(1)}, "modules": [{"type": "resources", **ident(2)}]},
        "ui/_ui_defs.json": {"ui_defs": ["fremd/hud.uidx"]},
        "ui/hud_screen.json": {"namespace": "hud", "hud_screen": {"$screen_content": "fremd_hud.mitte"}, "test_factory": {"type": "panel"}},
        "fremd/hud.uidx": {"namespace": "fremd_hud", "mitte": {"type": "panel", "controls": [{"kopf": {"type": "label", "text": "#gibt_es_nicht", "bindings": [{"binding_name": "#gibt_es_nicht"}]}}, {"zusatz@hud.test_factory": {}}]}},
    }.items():
        (BASE / path).parent.mkdir(parents=True, exist_ok=True)
        (BASE / path).write_text(json.dumps(j), "utf-8")


def tearDownModule():
    shutil.rmtree(TMP, ignore_errors=True)


class Rules(unittest.TestCase):
    def test_interpreter(self):
        r = subprocess.run(["node", str(ROOT / "tests/ui_unit.mjs")], input=json.dumps(packs.Stack([]).ui()), capture_output=True, text=True, timeout=120)
        self.assertEqual((r.stdout + r.stderr).strip(), "")

    @unittest.skipUnless(fonts.providers(), "Mojangs Schrift ist nicht geladen (packlab setup)")
    def test_replacement_font_is_as_wide_as_the_real_one(self):
        sheets = [{**p, "raw": base64.b64encode(fonts.sheet(p["file"])).decode()} for p in fonts.providers()]
        r = subprocess.run(["node", str(ROOT / "tests/font_unit.mjs")], input=json.dumps(sheets), capture_output=True, text=True, timeout=60)
        self.assertEqual((r.stdout + r.stderr).strip(), "")


class Pictures(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.app = App().start()
        s = cls.app.add(DEMO)
        out, bg = TMP / "bilder", {"background": "#405060", "tree": True}
        out.mkdir()
        job = lambda name, screen, state=None, device="desktop", **k: {**api.ui_jobs(s, out, [screen], (device,), None, state, **{**bg, **k})[0], "name": name, "out": str(out / f"{name}.png")}
        jobs = [job("start", "start"), job("maus", "start", {"hover": "b0", "pressed": "b1"}), job("ipad", "start", device="ipad"), job("hud", "hud", {"title": "nebel:Pegel 73 %"}), job("titel", "hud", {"title": "Willkommen"}),
                job("kiste", "inventar", {"hover": "hotbar_items[0]", "toggles": {"nebel_seiten": 1}}), job("welt", "hud", background=None)]
        cls.r = {x["name"]: x for x in api.render(cls.app, s, jobs)}
        cls.px = {n: Image.open(x["out"]).convert("RGB") for n, x in cls.r.items() if x["ok"]}

    @classmethod
    def tearDownClass(cls):
        cls.app.stop()

    def rect(self, pic, end):
        for path, kind, rect, z, what in self.r[pic]["tree"]:
            if path.endswith(end):
                k = self.r[pic]["ui"]["scale"]
                return [round(v * k) for v in rect]
        return None

    def texts(self, pic):
        return [t[4] for t in self.r[pic]["tree"] if t[1] in ("label", "custom") and t[4]]

    def test_all_drawn_without_faults(self):
        for n, x in self.r.items():
            self.assertTrue(x["ok"], (n, x.get("error")))
            self.assertEqual([w for w in x["warnings"] if "Splash" not in w], [], n)
            self.assertEqual([m["name"] for m in x["ui"]["missing"] if m.get("own")], [], n)

    def test_button_art_is_pixel_exact(self):  # nine-slice: a corner keeps its size, the border keeps its colour
        x, y, w, h = self.rect("start", "b0/default/bg")
        p = self.px["start"]
        self.assertEqual(p.getpixel((x + w // 2, y + 1)), BRASS)
        self.assertEqual(p.getpixel((x + 1, y + h // 2)), BRASS)
        self.assertNotEqual(p.getpixel((x, y)), BRASS)  # cut corner lets the background through
        self.assertEqual(p.getpixel((x + 5 * 4 + 1, y + 1 * 4 + 1)), (58, 70, 86))

    def test_mouse_states(self):
        x, y, w, h = self.rect("maus", "b0/hover/bg")
        self.assertEqual(self.px["maus"].getpixel((x + w // 2, y + 1)), (232, 190, 96))
        x, y, w, h = self.rect("maus", "b1/pressed/bg")
        self.assertEqual(self.px["maus"].getpixel((x + w // 2, y + 1)), (120, 88, 40))

    def test_quit_button_only_where_the_game_has_one(self):
        self.assertIn("Beenden", self.texts("start"))
        self.assertNotIn("Beenden", self.texts("ipad"))
        self.assertEqual(self.r["ipad"]["ui"]["scale"], 6)

    def test_hud_patches(self):
        t = self.texts("hud")
        self.assertIn("Nebelwerk-UI aktiv", t)
        self.assertIn("§b1141 / 1561", t)  # counted up from the durability bindings
        self.assertIn("Pegel 73 %", t)
        self.assertNotIn("nebel:Pegel 73 %", t)  # the original title stays hidden
        self.assertIn("Willkommen", self.texts("titel"))
        self.assertNotIn("Pegel 73 %", self.texts("titel"))

    def test_container_patches(self):
        t = self.texts("kiste")
        self.assertIn("Seite zwei", t)
        self.assertNotIn("Seite eins", t)
        self.assertTrue(any("§7Haltbarkeit: 1141 / 1561" in x for x in t), t)

    def test_stack_count_ends_inside_its_slot(self):  # the gap after the last digit keeps it off the slot's border
        counts = [e[2][2] for e in self.r["kiste"]["tree"] if e[0].endswith("item/stack_count_label") and e[4] == "64"]
        self.assertEqual(set(counts), {12}, counts)

    def test_world_behind_the_hud(self):
        self.assertGreater(self.px["welt"].getpixel((960, 60))[2], 200)  # sky
        r, g, b = self.px["welt"].resize((1, 1), Image.BOX, (300, 850, 560, 1000)).getpixel((0, 0))
        self.assertTrue(g > r and g > b, (r, g, b))


class ScriptHud(unittest.TestCase):
    """HUD values sent by scripts, own forms, subpacks and a patch laid over a foreign HUD pack."""

    @classmethod
    def setUpClass(cls):
        cls.app, cls.r = App().start(), {}
        shop = {"title": "laden:Hafenladen", "body": "Was darf es sein?", "buttons": [{"text": "Brot", "icon": "textures/items/bread"}, {"text": "Schwert", "icon": f"aux:{packs.item_ids()['minecraft:diamond_sword'] * 65536}"}, {"text": "Tasche"}]}
        data, bg = "nebelhud:073012Nebelhafen", {"background": "#405060", "tree": True}
        plan = {(None, ()): [("werte", "hud", {"title": data, "actionbar": "mana:07Kraft 7", "scoreboard": {"title": "Ort", "rows": [["Runde: 2", 77]]}}), ("danach", "hud", {"before": data, "title": "Willkommen", "actionbar": "Tür auf"}), ("leer", "hud", {}),
                               ("laden", "formular", {"form": shop, "hover": "form_buttons[1]"}), ("reise", "formular", None)],
                ("ruhig", ()): [("ruhig", "hud", {"title": data})], (None, (BASE,)): [("fremd", "hud", {"title": data})]}
        cls.sessions = {k: cls.app.add(HUD, subpack=k[0], under=k[1]) for k in plan}
        for k, todo in plan.items():
            jobs = [{**api.ui_jobs(cls.sessions[k], TMP, [screen], ("desktop",), None, state, **bg)[0], "name": n, "out": str(TMP / f"hud-{n}.png")} for n, screen, state in todo]
            cls.r.update({x["name"]: x for x in api.render(cls.app, cls.sessions[k], jobs)})

    @classmethod
    def tearDownClass(cls):
        cls.app.stop()

    def seen(self, pic):
        return {t[4] for t in self.r[pic]["tree"] if t[1] == "label" and t[4]}

    def test_no_faults(self):
        for n, x in self.r.items():
            self.assertTrue(x["ok"], x)
            self.assertEqual(x["ui"]["problems"], [], n)
        self.assertEqual(api.ui_check(self.sessions[None, ()])["findings"], [])

    def test_title_channel(self):
        self.assertTrue({"Nebelhafen", "73 %", "Stufe 12"} <= self.seen("werte"))
        self.assertFalse(any("nebelhud:" in t for t in self.seen("werte")))
        px = Image.open(self.r["werte"]["out"]).convert("RGB")  # bar 432 px wide from x = 48, 73 % = 315 px
        bar = [x for x in range(48, 480) if px.getpixel((x, 150))[0] > 180]
        self.assertEqual((bar[0], len(bar)), (48, 315))

    def test_values_stay_when_another_title_is_shown(self):
        self.assertTrue({"Nebelhafen", "Willkommen", "Tür auf"} <= self.seen("danach"))
        self.assertNotIn("Willkommen", self.seen("leer"))
        self.assertFalse(any("Stufe" in t for t in self.seen("leer")))

    def test_action_bar_channel(self):
        self.assertIn("§bKraft 7", self.seen("werte"))
        self.assertTrue(any(t[4] == "textures/ui/nebelhud/mana_07" for t in self.r["werte"]["tree"]))
        self.assertFalse(any("mana_" in str(t[4]) for t in self.r["danach"]["tree"]))

    def test_sidebar_without_numbers(self):
        self.assertIn("Runde: 2", self.seen("werte"))
        self.assertNotIn("77", self.seen("werte"))

    def test_form_marker(self):
        self.assertTrue({"Hafenladen", "Brot", "Tasche"} <= self.seen("laden"))
        self.assertNotIn("Startinsel", self.seen("laden"))
        self.assertIn("Startinsel", self.seen("reise"))
        self.assertEqual(sum(t[4] == "textures/ui/nebelhud/platz_maus" for t in self.r["laden"]["tree"]), 1)

    def test_item_from_a_number(self):
        slot = [t[2] for t in self.r["laden"]["tree"] if t[0].endswith("ding/item")]
        self.assertEqual(len(slot), 1)
        x, y, w, h = (round(v * 4) for v in slot[0])
        px = Image.open(self.r["laden"]["out"]).convert("RGB").crop((x, y, x + w, y + h))
        self.assertGreater(sum(b > 150 and g > 150 and r < 120 for r, g, b in zip(*[iter(px.tobytes())] * 3)), 200)  # diamond blue

    def test_subpack_switch(self):
        self.assertNotIn("Nebelhafen", self.seen("ruhig"))

    def test_patch_over_a_foreign_pack(self):
        self.assertIn("Nebelhafen", self.seen("fremd"))
        self.assertFalse(any("desktop_hotbar" in t[0] for t in self.r["fremd"]["tree"]))
        self.assertEqual(api.ui_check(self.sessions[None, (BASE,)])["findings"], [])  # faults of the foreign pack are not ours


class Faults(unittest.TestCase):
    def report(self, change):
        d = Path(tempfile.mkdtemp(dir=TMP)) / "pack"
        shutil.copytree(DEMO, d)
        change(d)
        app = App()
        try:
            return api.ui_check(app.add(d))
        finally:
            app.httpd.server_close()

    @staticmethod
    def edit(p, f):
        j = json.loads(p.read_text("utf-8"))
        f(j)
        p.write_text(json.dumps(j), "utf-8")

    def test_clean_pack(self):
        r = self.report(lambda d: None)
        self.assertEqual(r["findings"], [])
        self.assertTrue({"start", "hud", "inventar", "truhe"} <= set(r["screens"]))

    def test_only_touched_screens_are_named(self):
        def only_start(d):
            for f in ("hud_screen", "ui_common", "inventory_screen", "_global_variables"):
                (d / f"ui/{f}.json").unlink()
            self.edit(d / "ui/_ui_defs.json", lambda j: j.update(ui_defs=["ui/nebelwerk/start.json"]))
            shutil.rmtree(d / "ui/nebelwerk/x", ignore_errors=True)
        self.assertEqual(self.report(only_start)["screens"], ["start"])

    def test_seeded_mistakes(self):
        def broken(d):
            def start(j):
                j["knopf@common.button"]["button_mappings"][0]["to_button_id"] = "button.gibtsnicht"
                j["menue"]["controls"].append({"weg@nebelwerk_start.fehlt": {}})
                j["inhalt"]["controls"].append({"bild": {"type": "image", "texture": "textures/ui/nebelwerk/fehlt", "size": [4, 4]}})
            self.edit(d / "ui/nebelwerk/start.json", start)
            self.edit(d / "ui/nebelwerk/hud.json", lambda j: j["kanal"]["bindings"].extend([{"binding_name": "#gibtsnicht_im_spiel"}, {"binding_type": "view", "source_property_name": "(#a + )", "target_property_name": "#b"}]))
            self.edit(d / "ui/hud_screen.json", lambda j: j["root_panel"]["modifications"].append({"array_name": "controls", "operation": "insert_after", "control_name": "gibtsnicht", "value": [{"x": {"type": "panel"}}]}))
            self.edit(d / "ui/_ui_defs.json", lambda j: j["ui_defs"].append("ui/nebelwerk/weg.json"))
            (d / "ui/nebelwerk/vergessen.json").write_text('{"namespace": "v"}')
        f = self.report(broken)["findings"]
        for level, text in (("warning", "button.gibtsnicht"), ("error", "nebelwerk_start.fehlt"), ("error", "textures/ui/nebelwerk/fehlt"), ("warning", "#gibtsnicht_im_spiel"), ("error", "(#a + )"), ("error", 'Ziel "gibtsnicht" nicht gefunden'), ("error", "ui/nebelwerk/weg.json"), ("error", "vergessen.json")):
            self.assertTrue(any(text in x["message"] and x["level"] == level for x in f), f"{text!r} fehlt in {[(x['level'], x['message']) for x in f]}")

    def test_flat_texture_that_becomes_a_dot(self):
        def lines(d):
            Image.new("RGBA", (4, 4), (255, 255, 255, 255)).save(d / "textures/ui/nebelwerk/flach.png")
            Image.new("RGBA", (4, 4), (255, 255, 255, 255)).save(d / "textures/ui/nebelwerk/flach_gut.png")
            Image.new("RGBA", (4, 4)).save(d / "textures/ui/nebelwerk/durchsichtig.png")
            (d / "textures/ui/nebelwerk/flach_gut.json").write_text('{"nineslice_size": 1, "base_size": [4, 4]}')
            pic = lambda t, size, **k: {"type": "image", "texture": f"textures/ui/nebelwerk/{t}", "size": size, **k}
            self.edit(d / "ui/nebelwerk/start.json", lambda j: j["inhalt"]["controls"].extend([{"strich": pic("flach", [100, 1])}, {"quadrat": pic("flach", [9, 9])}, {"gestreckt": pic("flach", [90, 2], keep_ratio=False)}, {"neunteilig": pic("flach_gut", [80, 1])}, {"nichts": pic("durchsichtig", [70, 1])}]))
        f = [x for x in self.report(lines)["findings"] if "keep_ratio" in x["message"]]
        self.assertEqual([x["file"] for x in f], ["textures/ui/nebelwerk/flach.png"])
        self.assertIn("(Elemente: strich)", f[0]["message"])


class Texts(unittest.TestCase):
    def test_line_breaks_and_icons_of_a_language_file(self):
        d = TMP / "Texte"
        shutil.copytree(DEMO, d)
        (d / "texts").mkdir(exist_ok=True)
        with open(d / "texts/de_DE.lang", "a", encoding="utf-8") as f:
            f.write("\nnebel.zwei=oben\\nunten~LINEBREAK~ende\t# Notiz\nnebel.icon=\ue5a3 x\n")
        (d / "font").mkdir(exist_ok=True)
        page = Image.new("RGBA", (256, 256))  # 16 x 16 icons; e5a3 is column 3, row 10
        page.paste((250, 120, 20, 255), (48, 160, 64, 176))
        page.save(d / "font/glyph_E5.png")
        Faults.edit(d / "ui/nebelwerk/start.json", lambda j: j["inhalt"]["controls"].append({"zeichen": {"type": "label", "text": "nebel.icon", "localize": True, "anchor_from": "top_left", "anchor_to": "top_left", "offset": [8, 8], "layer": 90}}))
        app = App().start()
        try:
            s = app.add(d)
            self.assertEqual(s.stack.lang("de_DE")["nebel.zwei"], "oben\nunten\nende")
            r = api.render(app, s, api.ui_jobs(s, TMP / "Texte", ["start"], ("desktop",), None, None, background="#405060"))[0]
            self.assertTrue(r["ok"], r)
            px = Image.open(r["out"]).convert("RGB").crop((32, 28, 80, 80))
            self.assertGreater(sum(c == (250, 120, 20) for c in zip(*[iter(px.tobytes())] * 3)), 500)
        finally:
            app.stop()


if __name__ == "__main__":
    unittest.main()
