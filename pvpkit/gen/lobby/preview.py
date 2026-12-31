import sys, time, math, importlib
sys.path.insert(0, ".")
from common import C, FY, polar
from render import render

VIEWS = {
    "total": ((C + 190, FY + 150, C + 260), (C, FY - 5, C + 10), 58),
    "spawn": ((C + 0.5, FY + 2.6, C + 53.5), (C, FY + 24, C), 92),
    "nah": ((C + 70, FY + 46, C + 90), (C - 5, FY + 22, C - 5), 62),
    "statue": ((C - 4, FY + 24, C + 2), (C - 34, FY + 24, C - 34), 72),
}
FOG = {"himmel": (((188, 214, 255), 220, 900, 0.6), ((86, 140, 228), (205, 225, 250))),
       "sakura": (((243, 198, 218), 100, 600, 0.8), ((150, 170, 235), (250, 215, 230))),
       "nacht": (((40, 20, 66), 80, 500, 0.85), ((8, 4, 20), (52, 26, 80)))}

name = sys.argv[1]
if name == "nacht":
    VIEWS["total"] = ((C + 150, FY + 165, C + 265), (C, FY, C - 5), 60)
    VIEWS["spawn"] = ((C + 0.5, FY + 2.6, C + 57), (C, FY + 34, C), 90)
if name == "sakura":
    VIEWS["spawn"] = ((C + 0.5, FY + 2.6, C + 31), (C, FY + 26, C), 92)
views = sys.argv[2].split(",") if len(sys.argv) > 2 else list(VIEWS)
t = time.time()
v, info = importlib.import_module(name).build()
print("gebaut in %.1f s, Bloecke %d" % (time.time() - t, int((v.a != 0).sum())))
n = v.hollow()
print("innen entfernt", n, "bleiben", int((v.a != 0).sum()), "Sorten", len(v.pal))
for key in views:
    eye, target, fov = VIEWS[key]
    fog, sky = FOG[name]
    t = time.time()
    faces = render(v, eye, target, f"/home/claude/pvpkit/out/{name}_{key}.png", fov=fov, fog=fog, sky=sky)
    print(key, faces, "Flaechen %.1f s" % (time.time() - t))
