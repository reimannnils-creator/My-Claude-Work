import hashlib
import io
import os
import shutil
import sys
import tempfile
import unittest
import zipfile
from contextlib import redirect_stderr
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "py"))
from packlab import bds, contentlog, nbt  # noqa: E402

FAKE = Path(__file__).with_name("fake_bds.py")


class ContentLogTest(unittest.TestCase):
    TEXT = ("free text\n"
            "[2026-12-22 10:00:00:123 ERROR] [Json] some/path.json | bad | value\r\n"
            "10:00:00[Item][warning]-Some Pack | items/a.json | odd\n"
            "[2026-12-22 10:00:01:000 ERROR] [Scripting] Error: boom\n"
            "    at f (main.js:1)\n"
            "\n"
            "[2026-12-22 10:00:02:000 INFO] Server started.\n"
            "Quit correctly\n")

    def test_formats_and_multiline(self):
        e = contentlog.parse(self.TEXT)
        self.assertEqual([x["category"] for x in e],
                         ["Server", "Json", "Item", "Scripting", "Server", "Server"])
        self.assertEqual((e[1]["level"], e[1]["file"], e[1]["message"]),
                         ("error", "some/path.json", "bad | value"))
        self.assertEqual((e[2]["level"], e[2]["pack"], e[2]["file"], e[2]["message"]),
                         ("warning", "Some Pack", "items/a.json", "odd"))
        self.assertIn("at f (main.js:1)", e[3]["message"])
        self.assertEqual([x["line_no"] for x in e], [1, 2, 3, 4, 7, 8])

    def test_nothing_dropped(self):
        for text in (self.TEXT, "\n\n  indented\n\nx", ""):
            joined = "\n".join(x["raw"] for x in contentlog.parse(text))
            self.assertEqual(joined, text.removesuffix("\n"))

    def test_summary_and_dedupe(self):
        e = contentlog.parse(self.TEXT + self.TEXT)
        self.assertEqual(contentlog.summary(e)["levels"]["error"], 4)
        self.assertEqual(contentlog.summary(e)["categories"]["Json"], 2)
        self.assertEqual({x["count"] for x in contentlog.dedupe(e)}, {2})


class NbtTest(unittest.TestCase):
    def test_round_trip(self):
        root = {"b": nbt.Byte(-1), "s": nbt.Short(300), "i": nbt.Int(-5), "l": nbt.Long(1 << 40),
                "f": nbt.Float(1.5), "d": nbt.Double(0.1), "ba": nbt.ByteArray(b"\x00\xff"),
                "str": "Ümlaut", "list": nbt.List([nbt.Int(1), nbt.Int(2)], 3),
                "empty": nbt.List(), "c": {"x": {}}, "ia": nbt.IntArray([1, -2]),
                "la": nbt.LongArray([1 << 50])}
        data = nbt.dumps(root, "r")
        name, back = nbt.loads(data)
        self.assertEqual((name, back), ("r", root))
        self.assertEqual(nbt.dumps(back, name), data)

    def test_level_dat_header(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp, "level.dat")
            nbt.write_level_dat(path, "W", ["gametest"])
            data = path.read_bytes()
        self.assertEqual(int.from_bytes(data[:4], "little"), nbt.STORAGE_VERSION)
        self.assertEqual(int.from_bytes(data[4:8], "little"), len(data) - 8)
        root = nbt.loads(data[8:])[1]
        self.assertEqual(root["LevelName"], "W")
        self.assertEqual(set(root["experiments"]),
                         {"gametest", "experiments_ever_used", "saved_with_toggled_experiments"})


def snapshot(root):
    return {str(p.relative_to(root)): hashlib.sha256(p.read_bytes()).hexdigest()
            if p.is_file() else "dir" for p in Path(root).rglob("*")}


class RunTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.tmp)
        self.server = self.tmp / "server"
        for name in ("behavior_packs/vanilla", "resource_packs/vanilla", "definitions/x",
                     "config/default"):
            (self.server / name).mkdir(parents=True)
            (self.server / name / "file.json").write_text("{}")
        (self.server / "server.properties").write_text("# c\ndifficulty=easy\n")
        code = FAKE.read_text().split("\n", 1)[1]
        binary = self.server / "bedrock_server"
        binary.write_text(f"#!{sys.executable}\n{code}")
        binary.chmod(0o755)

    def pack(self, name, mode=None):
        path = self.tmp / name
        path.mkdir()
        (path / "manifest.json").write_text(
            '{"header": {"uuid": "u-%s", "version": [1,0,0]}} // comment' % name)
        if mode:
            (path / "fake_mode.txt").write_text(mode)
        return path

    def run_fake(self, mode=None, **kwargs):
        options = {"seconds": 0.2, "command_delay": 0.05, "server_dir": self.server}
        return bds.run([self.pack("bp", mode)], [self.pack("rp")], **{**options, **kwargs})

    def messages(self, result):
        return "\n".join(e["message"] for e in result["entries"])

    def test_full_run_leaves_install_unchanged(self):
        before, seen = snapshot(self.server), []
        with mock.patch.dict(os.environ, {"SECRET_TOKEN": "x", "HTTPS_PROXY": "y"}):
            result = self.run_fake(commands=["/say hi"], log_cb=seen.append)
        self.assertEqual(snapshot(self.server), before)
        self.assertEqual((result["started"], result["ok"], result["exit_code"]), (True, False, 0))
        self.assertEqual(result["version"], "1.99.0.1")
        text = self.messages(result)
        self.assertIn("Command: say hi", text)
        self.assertIn("bp=1 rp=1 level.dat=True", text)
        self.assertNotIn("SECRET_TOKEN", text)
        self.assertNotIn("PROXY", text)
        if result["isolated"]:
            self.assertIn("Interfaces: lo", text.splitlines())
        # Json error appears on console and in the file: counted once; warning only in file.
        self.assertEqual(result["summary"]["levels"]["error"], 2)
        self.assertEqual(result["summary"]["levels"]["warning"], 1)
        self.assertIn("at <anonymous>", text)
        self.assertIn("missing texture", result["raw_content_log"])
        self.assertTrue(seen and result["raw_stdout"])

    def test_clean_run_is_ok(self):
        result = self.run_fake("clean")
        self.assertTrue(result["ok"], result["raw_stdout"])

    def test_without_isolation(self):
        with mock.patch.object(bds, "_isolation", False):
            result = self.run_fake("clean")
        self.assertEqual((result["ok"], result["isolated"]), (True, False))

    def test_hang_on_stop_is_killed(self):
        result = self.run_fake("hang", stop_timeout=0.5)
        self.assertEqual(result["exit_code"], -9)
        self.assertIn("reagierte nicht", self.messages(result))
        self.assertLess(result["duration"], 8)

    def test_hang_on_start_is_killed(self):
        result = self.run_fake("nostart", startup_timeout=1)
        self.assertEqual((result["started"], result["ok"], result["exit_code"]),
                         (False, False, -9))

    def test_crash(self):
        result = self.run_fake("crash", seconds=5)
        self.assertEqual((result["ok"], result["exit_code"]), (False, 139))
        self.assertIn("unerwartet", self.messages(result))


class InstallTest(unittest.TestCase):
    def test_eula_refusal(self):
        with mock.patch.object(bds, "_open") as opened:
            with self.assertRaisesRegex(PermissionError, "EULA"):
                bds.install()
            with redirect_stderr(io.StringIO()):
                self.assertEqual(bds.main(["install"]), 2)
        opened.assert_not_called()

    def test_zip_traversal_and_symlink_rejected(self):
        link = zipfile.ZipInfo("link")
        link.external_attr = 0o120777 << 16
        for member in ("../evil", "/abs", "a/../../evil", link):
            with tempfile.TemporaryDirectory() as tmp:
                archive = Path(tmp, "a.zip")
                with zipfile.ZipFile(archive, "w") as zf:
                    zf.writestr("bedrock_server", "x")
                    zf.writestr(member, "x")
                with self.assertRaises(ValueError):
                    bds._extract(archive, Path(tmp, "out"))
                self.assertFalse(Path(tmp, "out").exists())

    def test_install_from_fake_download(self):
        data = io.BytesIO()
        with zipfile.ZipFile(data, "w") as zf:
            zf.writestr("bedrock_server", "x")
        with tempfile.TemporaryDirectory() as tmp, \
                mock.patch.dict(os.environ, {"PACKLAB_HOME": tmp}), \
                mock.patch.object(bds, "_open", return_value=io.BytesIO(data.getvalue())):
            target = bds.install("1.2.3.4", accept_eula=True)
            self.assertEqual(target, Path(tmp, "bds", "1.2.3.4"))
            self.assertTrue(os.access(target / "bedrock_server", os.X_OK))
            self.assertEqual(bds.installed_dir(), target)


if __name__ == "__main__":
    unittest.main()
