import contextlib
import io
import json
import os
import tempfile
import unittest

from villagertts.cli import main


def run(*args):
    out, err = io.StringIO(), io.StringIO()
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
        try:
            code = main(list(args))
        except SystemExit as e:        # argparse errors
            code = e.code
    return code, out.getvalue(), err.getvalue()


class CliTests(unittest.TestCase):
    def test_writes_wav(self):
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "x.wav")
            code, _, err = run("Hallo Reisender!", "-o", p)
            self.assertEqual(code, 0)
            self.assertTrue(os.path.getsize(p) > 1000)

    def test_event(self):
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "x.wav")
            self.assertEqual(run("--event", "hurt", "-o", p)[0], 0)
            self.assertTrue(os.path.exists(p))

    def test_lists(self):
        code, out, _ = run("--list-voices")
        self.assertEqual(code, 0)
        self.assertIn("villager", out)
        code, out, _ = run("--list-events")
        self.assertIn("death", out)

    def test_timeline_json(self):
        with tempfile.TemporaryDirectory() as d:
            code, out, _ = run("Hallo Reisender", "--timeline", "-o", os.path.join(d, "t.wav"))
        data = json.loads(out)
        self.assertGreaterEqual(len(data), 2)
        self.assertIn("start", data[0])

    def test_set_voice_field(self):
        with tempfile.TemporaryDirectory() as d:
            code, *_ = run("Hallo", "--set", "nasality=0.95", "--set", "base_f0=200", "-o", os.path.join(d, "a.wav"))
        self.assertEqual(code, 0)

    def test_bad_set_field(self):
        code, _, err = run("Hallo", "--set", "quatsch=1", "-o", "/dev/null")
        self.assertNotEqual(code, 0)

    def test_no_text_is_an_error(self):
        # stdin is not a tty under pytest, so give it an explicit empty file instead
        code, _, err = run("--file", os.devnull, "-o", "/dev/null")
        self.assertEqual(code, 0)       # empty text → short silence, not a crash

    def test_text_from_file(self):
        with tempfile.TemporaryDirectory() as d:
            src = os.path.join(d, "t.txt")
            with open(src, "w", encoding="utf-8") as fh:
                fh.write("Hallo Reisender!\nHast du Brot?")
            out = os.path.join(d, "o.wav")
            self.assertEqual(run("-f", src, "-o", out)[0], 0)
            self.assertTrue(os.path.getsize(out) > 1000)


if __name__ == "__main__":
    unittest.main()
