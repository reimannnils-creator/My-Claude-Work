import json, os, shutil, sys, tempfile, unittest, uuid
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "py"))
from packlab import bds, forms, packs  # noqa: E402

SCRIPT = '''import { system } from '@minecraft/server';
import { ActionFormData, MessageFormData, ModalFormData } from '@minecraft/server-ui';
const out = (p, kind, r) => console.warn('T ' + JSON.stringify([p.name, kind, r.canceled ? r.cancelationReason : r.selection ?? r.formValues, p.inputInfo.lastInputModeUsed, p.clientSystemInfo.platformType]));
system.afterEvents.scriptEventReceive.subscribe(async e => {
  const p = e.sourceEntity; if (!p || e.id !== 't:go') return;
  out(p, 'action', await new ActionFormData().title('A').label('x').button('eins').divider().button('zwei').show(p));
  out(p, 'message', await new MessageFormData().title('M').body('?').button1('ja').button2('nein').show(p));
  out(p, 'modal', await new ModalFormData().title('O').label('x').textField('Name', 'hier').toggle('an').slider('Zahl', 0, 10).dropdown('Wahl', ['a', 'b', 'c']).show(p));
});
'''


def pack(root):
    u = lambda n: str(uuid.uuid5(uuid.NAMESPACE_OID, "packlab-test-forms-" + n))
    (root / "scripts").mkdir(parents=True)
    (root / "scripts/main.js").write_text(SCRIPT, "utf-8")
    (root / "manifest.json").write_text(json.dumps({"format_version": 2, "header": {"name": "Formtest BP", "description": "t", "uuid": u("h"), "version": [1, 0, 0], "min_engine_version": [1, 21, 100]},
        "modules": [{"type": "script", "language": "javascript", "entry": "scripts/main.js", "uuid": u("m"), "version": [1, 0, 0]}],
        "dependencies": [{"module_name": "@minecraft/server", "version": "2.0.0"}, {"module_name": "@minecraft/server-ui", "version": "2.0.0"}]}), "utf-8")


class Check(unittest.TestCase):
    def test_players_are_checked_first(self):
        for bad in ({}, {"players": [{"name": "A", "mode": "vr"}]}, {"players": [{"name": "A", "mode": "pc"}] * 2}):
            with self.assertRaises(packs.PackError):
                forms.check(bad)


@unittest.skipUnless(bds.installed_dir() and (shutil.which("go") or Path("/usr/local/go/bin/go").is_file()), "needs the server and Go")
class Server(unittest.TestCase):
    def test_answers_reach_the_add_on(self):
        with tempfile.TemporaryDirectory() as tmp:
            pack(Path(tmp) / "bp")
            steps = lambda *answers: [{"form": a} for a in answers]
            r = forms.run(packs.find_packs(Path(tmp)), {"console": [[0.5, "execute as @a run scriptevent t:go"]], "players": [
                {"name": "Pia", "mode": "pc", "steps": steps({"button": "zwei"}, {"button": "nein"}, {"values": ["Nils", True, 7, 2]})},
                {"name": "Tom", "mode": "touch", "steps": steps({"button": 0}, {"button": True}, {"close": True})},
                {"name": "Kim", "mode": "konsole", "steps": steps({"busy": True}, {"close": True}, {"values": ["", False, 0, 0]})}]}, say=lambda *a: None)
        got = {}
        for e in r["log"]:
            if e["message"].startswith("T ") and e["raw"].startswith("["):
                name, kind, value, mode, platform = json.loads(e["message"][2:])
                got[name, kind] = (value, mode, platform)
        self.assertEqual([got["Pia", k][0] for k in ("action", "message", "modal")], [1, 1, [None, "Nils", True, 7, 2]] if got["Pia", "modal"][0][0] is None else [1, 1, ["Nils", True, 7, 2]])
        self.assertEqual([got["Tom", k][0] for k in ("action", "message", "modal")], [0, 0, "UserClosed"])
        self.assertEqual(got["Kim", "action"][0], "UserBusy")
        self.assertEqual({n: got[n, "action"][1:] for n in ("Pia", "Tom", "Kim")}, {"Pia": ("KeyboardAndMouse", "Desktop"), "Tom": ("Touch", "Mobile"), "Kim": ("Gamepad", "Console")})


if __name__ == "__main__":
    unittest.main()
