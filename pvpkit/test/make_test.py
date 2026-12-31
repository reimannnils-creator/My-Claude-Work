"""Baut aus src/ eine Testkopie mit Selbsttest, Fake-UI und simulierten Spielern und startet den Server."""
import json, shutil, pathlib, re, sys
root = pathlib.Path("/home/claude/pvpkit")
t = root / "test/build"
shutil.rmtree(t, ignore_errors=True)
shutil.copytree(root / "src", t)
s = t / "BP/scripts"
for name in ("forms.js", "editor.js"):
    p = s / name
    text = p.read_text()
    assert '"@minecraft/server-ui"' in text
    p.write_text(text.replace('"@minecraft/server-ui"', '"./fakeui.js"'))
shutil.copy(root / "test/selftest.js", s)
shutil.copy(root / "test/fakeui.js", s)
(s / "map_check.js").write_text("export const CHECK = " + (root / "gen/map_check.json").read_text() + ";\n")
m = s / "main.js"
m.write_text('import "./selftest.js";\n' + m.read_text())
mf = t / "BP/manifest.json"
d = json.loads(mf.read_text())
for dep in d["dependencies"]:
    if dep.get("module_name") in ("@minecraft/server", "@minecraft/server-ui"):
        dep["version"] = "beta"
d["dependencies"].append({"module_name": "@minecraft/server-gametest", "version": "beta"})
mf.write_text(json.dumps(d))
sys.path.insert(0, "/root/.claude/skills/synced/4141f472-1f7a-436b-9ee3-469013178551_143e9773-284c-4847-8a15-396eb3b4575d/minecraft-building/scripts/packlab/py")
from packlab import bds
arenas = sys.argv[1] if len(sys.argv) > 1 else "10"
log = open(root / "test/server.log", "w")
r = bds.run([str(t / "BP")], [str(t / "RP")],
            commands=[f"scriptevent pvpkit:selftest {arenas}"], seconds=1500, until="TEST ENDE", command_delay=3,
            log_cb=lambda l: (log.write(l + "\n"), log.flush()))
lines = [l for l in r["raw_stdout"].splitlines() if re.search(r"TEST|ERROR|WARN", l)]
for l in lines[:120]:
    print(l[25:330])
print("Dauer", r["duration"], r["summary"]["levels"])
