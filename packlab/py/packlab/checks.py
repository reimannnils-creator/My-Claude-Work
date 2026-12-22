"""Static checks. Every finding: {level, source, file, line, message}; level is error | warning | info."""
import csv, json, mmap, os, re, shutil, subprocess, tempfile, uuid
from pathlib import Path
from urllib.parse import unquote

from . import packs

META = packs.VANILLA / "metadata"
ENGINE = packs.HOME / "engine-index.json"
MCT = packs.HOME / "mct/node_modules/@minecraft/creator-tools/cli/index.mjs"
_ver = lambda s: tuple(int(x) for x in re.findall(r"\d+", str(s))[:3]) if re.match(r"^\d", str(s)) else None


class Report(list):
    def add(self, level, source, message, file="", line=None):
        item = {"level": level, "source": source, "file": file, "line": line, "message": message}
        if item not in self:
            self.append(item)

    def counts(self):
        return {k: sum(1 for f in self if f["level"] == k) for k in ("error", "warning", "info")}


# --- identifiers inside the user's own Minecraft.Windows.exe ---------------------------------
def index_engine(exe):
    """Collects names (components, queries) that the engine binary knows. Only names, stored locally."""
    with open(exe, "rb") as f, mmap.mmap(f.fileno(), 0, access=mmap.ACCESS_READ) as m:
        if m[:2] != b"MZ":
            raise packs.PackError("Das ist keine Windows-Programmdatei")
        names = {x.decode() for x in re.findall(rb"(?<=\0)(minecraft:[a-z][a-z0-9_.]{2,80})(?=\0)", m)}
        queries = {x.decode() for x in re.findall(rb"(?<=\0)(query\.[a-z0-9_]{2,60})(?=\0)", m)}
        i = m.find("ProductVersion".encode("utf-16le"))
        v = re.search(r"\d+(\.\d+)+", m[i + 28:i + 80].decode("utf-16le", "ignore")) if i > 0 else None
    data = {"version": v[0] if v else "?", "names": sorted(names), "queries": sorted(queries)}
    ENGINE.parent.mkdir(parents=True, exist_ok=True)
    ENGINE.write_text(json.dumps(data))
    return data


# --- Mojang's JSON schemas -------------------------------------------------------------------
SCHEMAS = [  # (pack kind, folder or file, root key, schema folder, document name)
    ("bp", "blocks/", "minecraft:block", "server/block", "Blocks.json"),
    ("bp", "items/", "minecraft:item", "server/item", "ItemDocument.json"),
    ("bp", "entities/", "minecraft:entity", "server/entity", "ActorDocument.json"),
]


class Schemas:
    def __init__(self):
        self.cache, self.ready = {}, (META / "json_schemas").exists()
        if self.ready:
            from referencing import Registry, Resource
            from referencing.jsonschema import DRAFT7
            root = META / "json_schemas"

            def get(uri):
                return Resource(contents=json.loads((root / unquote(uri).split("json_schemas/")[-1].lstrip("/")).read_text("utf-8")), specification=DRAFT7)
            self.registry = Registry(retrieve=get)

    def validator(self, folder, name, version):
        base = META / "json_schemas" / folder
        best = max((v for d in base.iterdir() if (v := _ver(d.name)) and v <= version and (d / name).exists()), default=None)
        if not best:
            return None
        key = (folder, best)
        if key not in self.cache:
            from jsonschema import Draft7Validator
            d = next(d for d in base.iterdir() if _ver(d.name) == best)
            s = json.loads((d / name).read_text("utf-8"))
            s["$id"] = f"file:///json_schemas/{folder}/{d.name}/{name}".replace(" ", "%20")
            self.cache[key] = (Draft7Validator(s, registry=self.registry), d.name)
        return self.cache[key]

    def check(self, rep, kind, rel, j):
        if not self.ready or not isinstance(j, dict):
            return
        for k, folder, root, sfolder, name in SCHEMAS:
            if k == kind and rel.startswith(folder) and root in j:
                got = self.validator(sfolder, name, _ver(j.get("format_version", "0")) or (0,))
                if not got:
                    return
                v, ver = got
                try:
                    errs = sorted(v.iter_errors(j[root]), key=lambda e: len(e.absolute_path))[:12]
                except Exception as e:  # a broken reference inside Mojang's data is not the pack's fault
                    return rep.add("info", "Mojang-Schema", f"Schema {ver} nicht auswertbar: {type(e).__name__}", rel)
                for e in errs:
                    from jsonschema.exceptions import best_match
                    e = best_match([e]) or e
                    if "is valid under each of" in e.message:
                        continue  # ambiguous oneOf in Mojang's schema, their own packs trigger it too
                    where = " > ".join(str(x) for x in e.absolute_path) or root
                    rep.add("warning", "Mojang-Schema", f"{where}: {e.message[:220]} (Schema {ver})", rel)


# --- the checks ------------------------------------------------------------------------------
def _pack_checks(rep, st, engine, schemas):
    parsed = {}
    for p in st.own:
        tag = f"{p.root.name}/"
        if p.error:
            rep.add("error", "Manifest", f"manifest.json ist nicht lesbar: {p.error}", tag + "manifest.json")
        _manifest(rep, p, tag)
        if len({f.lower() for f in p.files}) < len(p.files):
            rep.add("warning", "Dateien", "Dateinamen unterscheiden sich nur in Groß-/Kleinschreibung", tag)
        for f in p.files:
            if len(f) > 100:
                rep.add("warning", "Dateien", f"Pfad hat {len(f)} Zeichen (Konsolen erlauben 80)", tag + f)
            if f.endswith((".json", ".material")) and not f.startswith("."):
                notes = []
                try:
                    j = packs.load(p.root / f, notes)
                except json.JSONDecodeError as e:
                    rep.add("error", "JSON", f"{e.msg} (Spalte {e.colno})", tag + f, e.lineno)
                    continue
                except UnicodeDecodeError:
                    rep.add("error", "JSON", "Datei ist nicht UTF-8", tag + f)
                    continue
                for n in notes:
                    rep.add("warning", "JSON", n, tag + f)
                parsed[p, f] = j
                schemas.check(rep, p.kind, f, j)
                _names(rep, p, f, j, engine, tag)
            elif f.endswith((".png", ".tga", ".jpg")):
                _image(rep, p, f, tag)
            elif f.endswith(".js"):
                _script(rep, p, f, tag)
    return parsed


def _manifest(rep, p, tag):
    m, f = p.manifest, tag + "manifest.json"
    if not isinstance(m, dict) or p.error:
        return
    ids = [m.get("header", {}).get("uuid")] + [x.get("uuid") for x in m.get("modules", [])]
    for i in ids:
        try:
            uuid.UUID(str(i))
        except ValueError:
            rep.add("error", "Manifest", f"Ungültige UUID: {i}", f)
    if len(set(ids)) < len(ids):
        rep.add("error", "Manifest", "Header und Module teilen sich eine UUID", f)
    if p.kind == "?":
        rep.add("error", "Manifest", "Kein bekannter Modultyp (resources, data, script, skin_pack)", f)
    if "pack_icon.png" not in p.fileset:
        rep.add("warning", "Manifest", "pack_icon.png fehlt", f)
    for x in m.get("modules", []):
        if x.get("type") == "script" and x.get("entry") not in p.fileset:
            rep.add("error", "Manifest", f"Skript-Einstieg fehlt: {x.get('entry')}", f)
    mods = META / "script_modules/@minecraft"
    for d in m.get("dependencies", []):
        n, v = d.get("module_name"), str(d.get("version"))
        if n and n.startswith("@minecraft/") and mods.exists():
            have = [x.stem.split("_", 1)[1] for x in mods.glob(n.split("/")[1] + "_*.json")]
            if have and v != "beta" and v not in have:
                rep.add("error", "Manifest", f"{n} {v} gibt es in dieser Version nicht (neueste: {max((h for h in have if 'beta' not in h), key=_ver, default=have[0])})", f)


def _names(rep, p, f, j, engine, tag):
    """Component names against the official data and the engine binary; Molang queries everywhere."""
    text = json.dumps(j)
    if engine["queries"]:
        for q in sorted(set(re.findall(r"\b(?:query|q)\.([a-z_][a-z0-9_]*)", text, re.I))):
            if f"query.{q.lower()}" not in engine["queries"] and f.split("/")[0] in ("entity", "attachables", "animations", "animation_controllers", "render_controllers", "particles", "blocks", "items", "entities"):
                rep.add("error", "Molang", f"query.{q} kennt die Engine nicht", tag + f)
    root = {"blocks/": "minecraft:block", "items/": "minecraft:item", "entities/": "minecraft:entity"}
    key = next((r for d, r in root.items() if p.kind == "bp" and f.startswith(d)), None)
    if key and engine["names"] and isinstance(j, dict) and isinstance(j.get(key), dict):
        groups = [j[key].get("components") or {}] + list((j[key].get("component_groups") or {}).values()) + [x.get("components") or {} for x in j[key].get("permutations") or []]
        for c in sorted({c for g in groups for c in g if c.startswith("minecraft:")}):
            if c not in engine["names"] and not c.startswith("minecraft:tag"):
                rep.add("warning", "Engine", f"Komponente {c} kommt weder in der Engine {engine['version']} noch in Mojangs Daten vor", tag + f)


def _image(rep, p, f, tag):
    try:
        w, h, _ = packs.texture_rgba(p.root / f)
    except Exception as e:
        return rep.add("error", "Textur", f"Bild ist nicht lesbar: {e}", tag + f)
    if f.startswith("textures/blocks/") and (w & (w - 1) or h % w):
        rep.add("warning", "Textur", f"Blocktextur ist {w}×{h} (üblich: Zweierpotenz, Flipbook als Vielfaches der Breite)", tag + f)


def _script(rep, p, f, tag):
    with tempfile.TemporaryDirectory() as d:
        t = Path(d) / "x.mjs"
        shutil.copy(p.root / f, t)
        r = subprocess.run(["node", "--check", str(t)], capture_output=True, text=True, timeout=30)
    if r.returncode:
        line = re.search(r"x\.mjs:(\d+)", r.stderr)
        msg = next((x for x in r.stderr.splitlines() if "Error:" in x), "Syntaxfehler")
        rep.add("error", "Skript", msg, tag + f, int(line[1]) if line else None)


def _references(rep, st, parsed):
    cat = st.catalog
    has = lambda key, i: i in cat.get(key, {})
    inside = lambda name: has("inside", name)  # Mojang's own files name it as well, only the game has it

    terrain, items = {}, {}
    for d, f in ((terrain, "textures/terrain_texture.json"), (items, "textures/item_texture.json")):
        for _, j in st.merged(f):
            d.update(j.get("texture_data") or {})
    paths = lambda v: [v] if isinstance(v, str) else [x for i in v for x in paths(i)] if isinstance(v, list) else paths(v.get("path") or v.get("variations") or []) if isinstance(v, dict) else []

    def tex(t, file, who):
        if t and not st.texture(t):
            near = next((x for p in st.own for x in p.files if x.lower().startswith(t.lower() + ".")), None)
            rep.add("error", "Verweis", f"{who}: Textur fehlt: {t}" + (f" (gemeint ist wohl {near}, Groß-/Kleinschreibung)" if near else ""), file)

    known = None
    for (p, f), j in parsed.items():
        file, get = f"{p.root.name}/{f}", (lambda *k: _dig(j, *k))
        if f in ("textures/terrain_texture.json", "textures/item_texture.json"):
            for n, v in (j.get("texture_data") or {}).items():
                for t in paths(v.get("textures") if isinstance(v, dict) else v):
                    tex(t, file, n)
        elif f == "textures/flipbook_textures.json":
            for x in j if isinstance(j, list) else []:
                tex(x.get("flipbook_texture"), file, "Flipbook")
                if x.get("atlas_tile") not in terrain:
                    rep.add("error", "Verweis", f"atlas_tile {x.get('atlas_tile')} fehlt in terrain_texture.json", file)
        elif f.endswith(".texture_set.json"):
            for k, v in (get("minecraft:texture_set") or {}).items():
                if isinstance(v, str) and not v.startswith("#"):
                    tex(f"{f.rpartition('/')[0]}/{v}", file, k)
            s = get("minecraft:texture_set") or {}
            if "normal" in s and "heightmap" in s:
                rep.add("error", "PBR", "normal und heightmap schließen sich aus", file)
        elif f.startswith(("entity/", "attachables/")) and p.kind == "rp":
            d = get("minecraft:client_entity", "description") or get("minecraft:attachable", "description") or {}
            for t in (d.get("textures") or {}).values():
                tex(t, file, "Entity")
            for g in (d.get("geometry") or {}).values():
                has("geometry", g) or inside(g) or rep.add("error", "Verweis", f"Geometrie fehlt: {g}", file)
            short = d.get("animations") or {}
            for a in short.values():
                has("animation", a) or has("animation_controller", a) or inside(a) or rep.add("error", "Verweis", f"Animation fehlt: {a}", file)
            for r in d.get("render_controllers") or []:
                r = r if isinstance(r, str) else next(iter(r))
                has("render_controller", r) or inside(r) or rep.add("error", "Verweis", f"Render-Controller fehlt: {r}", file)
            for a in (d.get("scripts") or {}).get("animate") or []:
                a = a if isinstance(a, str) else next(iter(a))
                a in short or rep.add("error", "Verweis", f"scripts.animate nutzt unbekannten Kurznamen: {a}", file)
        elif f.startswith("blocks/") and p.kind == "bp":
            b = get("minecraft:block") or {}
            for c in [b.get("components") or {}] + [x.get("components") or {} for x in b.get("permutations") or []]:
                g = c.get("minecraft:geometry")
                g = g.get("identifier") if isinstance(g, dict) else g
                if g and not g.startswith("minecraft:geometry.") and not has("geometry", g):
                    rep.add("error", "Verweis", f"Geometrie fehlt: {g}", file)
                for m in (c.get("minecraft:material_instances") or {}).values():
                    if isinstance(m, dict) and m.get("texture") and m["texture"] not in terrain:
                        rep.add("error", "Verweis", f"Textur-Kurzname fehlt in terrain_texture.json: {m['texture']}", file)
        elif f.startswith("items/") and p.kind == "bp":
            ic = _dig(j, "minecraft:item", "components", "minecraft:icon")
            for n in [ic] if isinstance(ic, str) else [ic["texture"]] if isinstance(ic, dict) and isinstance(ic.get("texture"), str) else (ic.get("textures") or {}).values() if isinstance(ic, dict) else []:
                n in items or rep.add("error", "Verweis", f"Icon fehlt in item_texture.json: {n}", file)
        elif f == "sounds/sound_definitions.json":
            if known is None:  # Mojang's samples only hold some sound files, the definitions name all of them
                known = {x for l in st.layers["rp"] if l.vanilla and "sounds/sound_definitions.json" in l.fileset for x in _sounds(packs.load(l.root / "sounds/sound_definitions.json"))}
            files = {q.rsplit(".", 1)[0] for l in st.layers["rp"] for q in l.files if q.startswith("sounds/")}
            for x in sorted(_sounds(j) - known - files):
                rep.add("error", "Verweis", f"Sound-Datei fehlt: {x}", file)
    for i in cat.get("bp_entity", {}):
        n, f = cat["bp_entity"][i]
        if not st.layers["bp"][n].vanilla and not has("entity", i):
            rep.add("warning", "Verweis", f"Entity {i} hat keine Client-Datei und bleibt unsichtbar", f"{st.layers['bp'][n].root.name}/{f}")


def _sounds(j):
    return {x.get("name") if isinstance(x, dict) else x for s in (j.get("sound_definitions") or j).values() if isinstance(s, dict) for x in s.get("sounds") or []} - {None}


def _dig(j, *keys):
    for k in keys:
        j = j.get(k) if isinstance(j, dict) else None
    return j


# Creator Tools complains about forms that Mojang's own files use as well
HARMLESS = [("warning", "a array is required", "texture_data"), ("warning", "metalness_emissive_roughness", "is of type number array"), ("warning", "max_distance': null", "sound_definitions")]


def creator_tools(rep, folder, sounds=""):
    """Mojang's own validator (@minecraft/creator-tools)."""
    if not MCT.exists():
        return rep.add("info", "Creator Tools", "nicht installiert (packlab setup)")
    try:
        named = [s for s in packs.load(Path(folder) / "manifest.json").get("settings") or [] if isinstance(s, dict) and "name" in s]
    except (OSError, ValueError, AttributeError):
        named = []
    with tempfile.TemporaryDirectory() as d:
        env = {**os.environ, "NO_COLOR": "1"}
        r = subprocess.run(["node", str(MCT), "validate", "-i", str(folder), "-o", d, "--single", "--offline", "-q"], capture_output=True, text=True, timeout=300, env=env)
        files = list(Path(d).rglob("*.csv"))
        if not files:
            return rep.add("warning", "Creator Tools", "Prüfung brach ab: " + (r.stderr or r.stdout)[-200:].strip())
        for f in files:
            for row in csv.DictReader(f.read_text("utf-8").splitlines()):
                t = (row.get("Type") or "").lower()
                level = "error" if "error" in t else "warning" if "warn" in t else "info" if "recommend" in t else None
                msg = " ".join(x for x in (row.get("Message"), row.get("Data")) if x)
                if any(level == lv and all(w in msg for w in words) for lv, *words in HARMLESS):
                    continue
                if "manifest settings is missing or undefined default" in msg and named and all("default" in s for s in named):
                    continue  # the tool takes "default": false or 0 for a missing one
                if "Link to audio is not found" in msg and (m := re.search(r"to `([^`]+)`", msg)) and f'"{m[1]}"' in sounds:
                    continue  # one of the game's own sounds
                if level:
                    rep.add(level, "Creator Tools", msg[:400], (row.get("Path") or "").lstrip("/"))


def skill_checks(rep, folder):
    """validate_pack.py and lint_pitfalls.py of the user's own building skill, when installed."""
    base = next(iter(sorted(Path.home().glob(".claude/**/minecraft-building/scripts/addon"))), None)
    for name in ("validate_pack.py", "lint_pitfalls.py") if base else ():
        r = subprocess.run(["python3", "-I", "-c", f"import sys,runpy;sys.path.insert(0,{str(base)!r});sys.argv=sys.argv[1:];runpy.run_path(sys.argv[0],run_name='__main__')", str(base / name), str(folder), "--json"], capture_output=True, text=True, timeout=120)
        try:
            data = json.loads(r.stdout)
        except ValueError:
            rep.add("info", "Building-Skill", f"{name} lieferte kein JSON: {(r.stderr or r.stdout)[-160:].strip()}")
            continue
        for x in _flat(data):
            rep.add(x[0], "Building-Skill", x[1][:400], x[2])


def _flat(d, level=None):
    lv = lambda s: "error" if re.search(r"error|fehler", s, re.I) else "warning" if re.search(r"warn", s, re.I) else "info"
    if isinstance(d, dict):
        msg = d.get("message") or d.get("msg") or d.get("text")
        if isinstance(msg, str):
            yield lv(str(d.get("level") or d.get("severity") or level or "")), msg, str(d.get("file") or d.get("path") or "")
        else:
            for k, v in d.items():
                yield from _flat(v, k)
    elif isinstance(d, list):
        for v in d:
            yield from _flat(v, level)
    elif isinstance(d, str) and level:
        yield lv(level), d, ""


def engine_index():
    e = json.loads(ENGINE.read_text()) if ENGINE.exists() else {"version": "?", "names": [], "queries": []}
    q = META / "molang_modules/mojang-molang-queries.json"
    if q.exists():
        e["queries"] = sorted({*e["queries"], *(x["name"].lower() for x in json.loads(q.read_text("utf-8"))["queries"])})
    known = packs.HOME / f"official-names-{packs.load(packs.VANILLA / 'version.json')['latest']['version']}.json" if (packs.VANILLA / "version.json").exists() else None
    if known and not known.exists():
        found = set()
        for d in ("metadata/doc_modules", "metadata/json_schemas/server", "behavior_pack"):
            for f in (packs.VANILLA / d).rglob("*.json"):
                found.update(re.findall(r"minecraft:[a-z][a-z0-9_.]+", f.read_text("utf-8", "ignore")))
        known.write_text(json.dumps(sorted(found)))
    official = json.loads(known.read_text()) if known else []
    return {"version": e["version"], "names": {*e["names"], *official}, "queries": set(e["queries"])}


def run(stack, folder, external=True):
    from concurrent.futures import ThreadPoolExecutor
    rep, extra = Report(), [Report(), Report()]
    with ThreadPoolExecutor(2) as ex:
        own = next((x.read_text("utf-8-sig", "replace") for p in stack.layers["rp"] if p.vanilla and (x := p.root / "sounds/sound_definitions.json").exists()), "")
        jobs = [ex.submit(creator_tools, extra[0], folder, own), ex.submit(skill_checks, extra[1], folder)] if external else []
        parsed = _pack_checks(rep, stack, engine_index(), Schemas())
        _references(rep, stack, parsed)
        for j in jobs:
            j.result()
    for e in extra:
        for x in e:
            rep.add(x["level"], x["source"], x["message"], x["file"], x["line"])
    rep.sort(key=lambda x: ("error", "warning", "info").index(x["level"]))
    return rep
