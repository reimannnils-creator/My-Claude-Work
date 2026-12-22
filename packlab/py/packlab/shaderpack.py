"""Java shader packs (OptiFine/Iris format): options, includes, directives. The pack's files are read, never changed."""
import ast, math, re, shutil, zipfile
from pathlib import Path

from .packs import PackError

MC_VERSION, IRIS_VERSION = 12111, 10906
STAGES = ["NONE", "SKY", "SUNSET", "CUSTOM_SKY", "SUN", "MOON", "STARS", "VOID", "TERRAIN_SOLID", "TERRAIN_CUTOUT_MIPPED", "TERRAIN_CUTOUT", "ENTITIES", "BLOCK_ENTITIES", "DESTROY", "OUTLINE", "DEBUG", "HAND_SOLID", "TERRAIN_TRANSLUCENT", "TRIPWIRE", "PARTICLES", "CLOUDS", "RAIN_SNOW", "WORLD_BORDER", "HAND_TRANSLUCENT"]
FEATURES = ["SEPARATE_HARDWARE_SAMPLERS", "PER_BUFFER_BLENDING", "COMPUTE_SHADERS", "CUSTOM_IMAGES", "SSBO", "REVERSED_CULLING", "BLOCK_EMISSION_ATTRIBUTE", "ENTITY_TRANSLUCENT", "HIGHER_SHADOWCOLOR", "CAN_DISABLE_WEATHER"]
BIOMES = ["PLAINS", "NETHER_WASTES", "CRIMSON_FOREST", "WARPED_FOREST", "BASALT_DELTAS", "SOUL_SAND_VALLEY", "PALE_GARDEN", "SULFUR_CAVES", "ICE_CAVES"]
PRECIPITATION = ("NONE", "RAIN", "SNOW")
# next program to use when a pack does not have one
FALLBACK = {"gbuffers_terrain_solid": "gbuffers_terrain", "gbuffers_terrain_cutout": "gbuffers_terrain", "gbuffers_terrain": "gbuffers_textured_lit", "gbuffers_water": "gbuffers_terrain", "gbuffers_block": "gbuffers_terrain", "gbuffers_block_translucent": "gbuffers_block", "gbuffers_entities": "gbuffers_textured_lit", "gbuffers_entities_translucent": "gbuffers_entities",
            "gbuffers_spidereyes": "gbuffers_textured", "gbuffers_hand": "gbuffers_textured_lit", "gbuffers_hand_water": "gbuffers_hand", "gbuffers_weather": "gbuffers_textured_lit", "gbuffers_particles": "gbuffers_textured_lit", "gbuffers_lightning": "gbuffers_entities", "gbuffers_skytextured": "gbuffers_textured", "gbuffers_skybasic": "gbuffers_basic", "gbuffers_clouds": "gbuffers_textured",
            "gbuffers_textured_lit": "gbuffers_textured", "gbuffers_textured": "gbuffers_basic", "shadow_solid": "shadow", "shadow_cutout": "shadow", "shadow_water": "shadow", "shadow_entities": "shadow", "shadow_block": "shadow"}
MODERN = {"texture2D": "texture", "texture3D": "texture", "texture2DLod": "textureLod", "texture3DLod": "textureLod", "texture2DLodEXT": "textureLod", "texture2DGradARB": "textureGrad", "texture2DProj": "textureProj", "texelFetch2D": "texelFetch", "texelFetch3D": "texelFetch", "textureSize2D": "textureSize", "shadow2D(s, c)": "vec4(texture(s, c))", "shadow2DLod(s, c, l)": "vec4(textureLod(s, c, l))"}
CORE = {"vaPosition": "gl_Vertex.xyz", "vaUV0": "gl_MultiTexCoord0.xy", "vaUV2": "ivec2(gl_MultiTexCoord1.xy)", "vaColor": "gl_Color", "vaNormal": "gl_Normal", "modelViewMatrix": "gl_ModelViewMatrix", "projectionMatrix": "gl_ProjectionMatrix", "normalMatrix": "gl_NormalMatrix", "textureMatrix": "gl_TextureMatrix[0]", "chunkOffset": "vec3(0.0)"}
# Graphics cards filter with 8 bits between two texels. The processor is finer, so a texel read at its centre is off by a hair, and tests like "is it exactly 1" in the passes over the whole picture go wrong. These wrappers round like a card does.
SNAP = "vec2 pl_snap(vec2 s, vec2 p) { return floor(p * s * 256.0 + 0.5) / (256.0 * s); }\n" + "".join(
    f"{k}vec4 pl_texture({k}sampler2D s, vec2 p) {{ return texture(s, pl_snap(vec2(textureSize(s, 0)), p)); }}\n{k}vec4 pl_texture({k}sampler2D s, vec2 p, float b) {{ return texture(s, pl_snap(vec2(textureSize(s, 0)), p), b); }}\n{k}vec4 pl_lod({k}sampler2D s, vec2 p, float l) {{ return textureLod(s, pl_snap(vec2(textureSize(s, 0)), p), l); }}\n" for k in ("", "u", "i"))
_OPTION = re.compile(r"^(\s*)(//\s*)?#define\s+(\w+)(?:\s+([^\s/]+))?\s*(?://\s*(.*))?$")
_CONST = re.compile(r"^(\s*const\s+(?:int|float|bool)\s+(\w+)\s*=\s*)([^;]+)(;.*?//.*\[.*\].*)$")
_TOKEN = re.compile(r"\s*(?:(\d+\.\d*|\.\d+|0[xX][0-9a-fA-F]+|\d+)[uUlLfF]*|(\w+)|(&&|\|\||==|!=|<=|>=|<<|>>|[-+*/%()<>!&|^~]))")


def macros():
    m = {"MC_VERSION": MC_VERSION, "MC_GL_VERSION": 450, "MC_GLSL_VERSION": 450, "MC_OS_LINUX": "", "MC_GL_VENDOR_OTHER": "", "MC_GL_RENDERER_MESA": "", "MC_MIPMAP_LEVEL": 4, "MC_RENDER_QUALITY": "1.0", "MC_SHADOW_QUALITY": "1.0", "MC_HAND_DEPTH": "0.125", "IS_IRIS": "", "IRIS_VERSION": IRIS_VERSION}
    m |= {"MC_RENDER_STAGE_" + n: i for i, n in enumerate(STAGES)} | {"IRIS_FEATURE_" + n: "" for n in FEATURES}
    m |= {"BIOME_" + n: i for i, n in enumerate(BIOMES)} | {"PPT_" + n: i for i, n in enumerate(PRECIPITATION)}
    return {k: str(v) for k, v in m.items()}


def condition(expr, defs, depth=0):
    """Value of a #if expression."""
    expr = re.sub(r"/\*.*?\*/|//.*", " ", expr)
    expr = re.sub(r"defined\s*\(\s*(\w+)\s*\)|defined\s+(\w+)", lambda m: "1" if (m[1] or m[2]) in defs else "0", expr)
    out, i, seen = [], 0, 0
    text = expr
    while seen < 40 and (n := re.sub(r"\b([A-Za-z_]\w*)\b", lambda m: f"({defs[m[1]]})" if defs.get(m[1]) not in (None, "") and "(" not in m[1] else ("0" if m[1] not in defs or defs[m[1]] == "" else m[1]), text)) != text:
        text, seen = n, seen + 1
    while i < len(text):
        m = _TOKEN.match(text, i)
        if not m:
            if not text[i:].strip():
                break
            raise ValueError(expr)
        out.append(m[1] or ("0" if m[2] else {"&&": " and ", "||": " or ", "!": " not ", "/": "//"}.get(m[3], m[3])))
        i = m.end()
    tree = ast.parse("".join(out).strip() or "0", mode="eval")
    if not all(isinstance(n, (ast.Expression, ast.BoolOp, ast.BinOp, ast.UnaryOp, ast.Compare, ast.Constant, ast.operator, ast.unaryop, ast.boolop, ast.cmpop)) for n in ast.walk(tree)):
        raise ValueError(expr)
    return bool(eval(compile(tree, "#if", "eval"), {"__builtins__": {}}))


def preprocess(text, defs, comments=True):
    """Drop inactive branches like cpp does; #define lines stay for the compiler. Returns (text, final defines)."""
    defs, out, stack, wait = dict(defs), [], [], ""
    in_block = False
    for line in text.split("\n"):
        if wait:
            line, wait = wait + line, ""
        s = line.strip()
        if in_block or not s.startswith("#"):
            if not in_block and "/*" in line and "*/" not in line[line.rfind("/*"):]:
                in_block = True
            elif in_block and "*/" in line:
                in_block = "/*" in line[line.rfind("*/"):]
            out.append(line if all(a for a, _ in stack) else "")
            continue
        if s.endswith("\\"):
            wait = line.rstrip()[:-1] + " "
            continue
        m = re.match(r"#\s*(\w+)\s*(.*)$", s)
        word, rest = (m[1], m[2]) if m else ("", "")
        live = all(a for a, _ in stack)
        if word in ("if", "ifdef", "ifndef"):
            name = rest.split()[0].split("/")[0] if rest.split() else ""
            v = live and (name in defs if word == "ifdef" else name not in defs if word == "ifndef" else condition(rest, defs))
            stack.append((v, v or not live))
        elif word == "elif" and stack:
            _, done = stack.pop()
            v = not done and condition(rest, defs)
            stack.append((v, done or v))
        elif word == "else" and stack:
            _, done = stack.pop()
            stack.append((not done, True))
        elif word == "endif" and stack:
            stack.pop()
        elif live:
            if word == "define" and (d := re.match(r"(\w+)(\([^)]*\))?\s*(.*)$", rest)):
                defs[d[1]] = "" if d[2] else re.sub(r"\s*(//.*|/\*.*?\*/)\s*", "", d[3]).strip()
            elif word == "undef":
                defs.pop(rest.split()[0], None)
            out.append(line)
            continue
        out.append("")
    return "\n".join(out), defs


class ShaderPack:
    """One pack with chosen profile and options."""

    def __init__(self, path, profile=None, options=None, dimension=0):
        path = Path(path)
        self.root = next((d for d in (path, path / "shaders") if (d / "shaders.properties").exists() or list(d.glob("**/final.fsh"))[:1] and d.name == "shaders"), None)
        if self.root and (self.root / "shaders").is_dir():
            self.root = self.root / "shaders"
        if not self.root:
            raise PackError(f"{path.name} ist kein Java-Shaderpack (Ordner shaders/ fehlt)")
        self.notes, self._raw = [], {}
        self.world = f"world{dimension}" if (self.root / f"world{dimension}").is_dir() else ""
        self.values = self._scan()
        props = self._read_props("shaders.properties")
        self.profiles = {m[1]: m[2].split() for l in props.split("\n") if (m := re.match(r"\s*profile\.(\w+)\s*=\s*(.*)$", l))}
        self.set = {}
        if profile:
            if profile.upper() not in self.profiles:
                raise PackError(f"Profil {profile} gibt es nicht (möglich: {', '.join(self.profiles) or 'keine'})")
            self._profile(profile.upper())
        for k, v in (options or {}).items():
            if k not in self.values:
                raise PackError(f"Einstellung {k} gibt es im Shaderpack nicht")
            self.set[k] = str(v).lower() if isinstance(v, bool) else str(v)
        self.defs = macros()
        self.options = {}
        for k, (kind, v) in self.values.items():
            v = self.set.get(k, v)
            if kind == "flag":
                if v == "true":
                    self.options[k] = ""
            elif kind == "value":
                self.options[k] = v
        self.properties = {}
        for l in preprocess(props, self.defs | self.options)[0].split("\n"):
            if not l.strip().startswith("#") and "=" in l:
                k, v = l.split("=", 1)
                self.properties[k.strip()] = v.strip()
        self.name = path.stem

    def _profile(self, name):
        for x in self.profiles[name]:
            if x.startswith("profile."):
                self._profile(x[8:])
            elif "=" in x:
                k, v = x.split("=", 1)
                self.set[k] = v
            else:
                self.set[x.lstrip("!")] = "false" if x.startswith("!") else "true"

    def _read_props(self, name):
        f = self.root / name
        return re.sub(r"\\\r?\n\s*", "", f.read_text("utf-8", "replace")).replace("\r", "") if f.exists() else ""

    def raw(self, rel):
        if rel not in self._raw:
            f = (self.root / rel).resolve()
            if not f.is_relative_to(self.root.resolve()) or not f.is_file():
                raise PackError(f"Shaderpack: Datei {rel} fehlt")
            self._raw[rel] = f.read_text("utf-8", "replace").replace("\r", "")
        return self._raw[rel]

    def _scan(self):
        """Every option with its default: {name: (kind, value)}."""
        out, used = {}, set()
        files = [f.relative_to(self.root).as_posix() for e in ("glsl", "fsh", "vsh", "gsh", "csh", "properties") for f in self.root.rglob("*." + e)]
        lines = [(f, l) for f in files if not f.endswith(".properties") for l in self.raw(f).split("\n")]
        for _, l in lines:
            used.update(re.findall(r"#\s*if(?:n?def)\s+(\w+)", l) + (re.findall(r"defined\s*\(?\s*(\w+)", l) if "defined" in l else []))
        for f in files:
            if f.endswith(".properties"):
                used.update(re.findall(r"#\s*if(?:n?def)\s+(\w+)|defined\s+(\w+)", self.raw(f)) and [a or b for a, b in re.findall(r"#\s*if(?:n?def)\s+(\w+)|defined\s+(\w+)", self.raw(f))])
        for _, l in lines:
            if m := _OPTION.match(l):
                if m[4] is None and m[3] in used:
                    out.setdefault(m[3], ("flag", "false" if m[2] else "true"))
                elif m[4] is not None and not m[2] and m[5] and "[" in m[5]:
                    out.setdefault(m[3], ("value", m[4]))
            elif m := _CONST.match(l):
                out.setdefault(m[2], ("const", m[3].strip()))
        return out

    def _option_line(self, l):
        if (m := _OPTION.match(l)) and m[3] in self.set:
            v = self.set[m[3]]
            if self.values.get(m[3], ("",))[0] == "flag":
                return f"{m[1]}#define {m[3]}" if v == "true" else f"{m[1]}//#define {m[3]}"
            if m[4] is not None and not m[2]:
                return f"{m[1]}#define {m[3]} {v}"
        elif (m := _CONST.match(l)) and m[2] in self.set:
            return m[1] + self.set[m[2]] + m[4]
        return l

    def expand(self, rel, depth=0):
        """Text of a file with options applied and #include resolved."""
        if depth > 40:
            raise PackError(f"Shaderpack: #include im Kreis bei {rel}")
        out = []
        for l in self.raw(rel).split("\n"):
            if m := re.match(r'\s*#\s*include\s+"([^"]+)"', l):
                p = m[1].lstrip("/") if m[1].startswith("/") else (Path(rel).parent / m[1]).as_posix()
                out.append(self.expand(p, depth + 1))
            else:
                out.append(self._option_line(l))
        return "\n".join(out)

    def path(self, name, ext):
        for p in ((f"{self.world}/{name}.{ext}",) if self.world else ()) + (f"{name}.{ext}",):
            if (self.root / p).is_file():
                return p
        return None

    def enabled(self, name):
        for k in (f"program.{self.world}/{name}.enabled", f"program.{name}.enabled"):
            v = self.properties.get(k)
            if v is not None:
                try:
                    return condition(re.sub(r"\b(\w+)\b", lambda m: {"true": "1", "false": "0"}.get(m[1], "1" if m[1] in self.options else m[1]), v), self.defs | self.options)
                except ValueError:
                    return True
        return True

    def program(self, name):
        """{stage: source, targets, consts, mipmaps, name} or None; falls back like the game does."""
        n = name
        while n and not ((self.path(n, "fsh") or self.path(n, "csh")) and self.enabled(n)):
            n = FALLBACK.get(n)
        if not n:
            return None
        out = {"name": n, "targets": [0], "consts": {}, "stages": {}}
        for ext in ("vsh", "gsh", "fsh", "csh"):
            p = self.path(n, ext)
            if not p:
                continue
            src, defs = preprocess(self._head(self.expand(p), ext, n.startswith(("deferred", "composite", "final", "prepare"))), self.defs)
            out["stages"][ext] = src
            c = {m[2]: self._const(m[3], defs) for m in re.finditer(r"const\s+(int|float|bool|vec[234]|ivec3|vec2)\s+(\w+)\s*=\s*([^;]+);", re.sub(r"/\*[^*]*?\*/", lambda m: m[0] if "Format" in m[0] else " ", src))}
            c |= {m[1]: m[2] for m in re.finditer(r"const\s+int\s+(\w+Format)\s*=\s*(\w+)\s*;", src)}
            out["consts"] |= c
            if ext == "fsh":
                found = [(m.start(), m) for m in re.finditer(r"/\*\s*(DRAWBUFFERS|RENDERTARGETS)\s*:\s*([\d,\s]+?)\s*\*/", src)]
                if found:
                    m = max(found)[1]
                    out["targets"] = [int(x) for x in (m[2] if m[1] == "DRAWBUFFERS" else m[2].split(",")) if str(x).strip()]
            if ext == "csh" and (m := re.search(r"layout\s*\(\s*local_size_x\s*=\s*(\w+)\s*,\s*local_size_y\s*=\s*(\w+)(?:\s*,\s*local_size_z\s*=\s*(\w+))?", src)):
                out["local"] = [int(self._const(v or "1", defs)) for v in m.groups()]
        return out

    def _const(self, v, defs):
        v = v.strip()
        for _ in range(8):
            v = re.sub(r"\b([A-Za-z_]\w*)\b", lambda m: defs[m[1]] if defs.get(m[1]) else m[1], v)
        if v in ("true", "false"):
            return v == "true"
        if m := re.match(r"i?vec[234]\((.*)\)$", v):
            return [self._const(x, defs) for x in m[1].split(",")]
        try:
            return arithmetic(re.sub(r"(?<=[\d.])[fF]\b", "", v))
        except (ValueError, SyntaxError):
            return v

    def _head(self, src, ext_="", screen=False):
        """Standard macros behind #version; extensions move to the top, where the language wants them. Old texture functions get their modern names, as Iris does it."""
        m = re.search(r"^[ \t]*#[ \t]*version[ \t]+(\d+)[ \t]*(\w*)", src, re.M)
        ver = max(450, int(m[1])) if m else 450
        rest = src[m.end():] if m else src
        ext = "\n".join(dict.fromkeys(re.findall(r"^\s*#\s*extension[^\n]*", rest, re.M)))
        rest = re.sub(r"^\s*#\s*extension[^\n]*", "", rest, flags=re.M)
        rest = re.sub(r"\btexture\b(?!\s*\()", "gtexture", rest)
        words, own = dict(MODERN), ""
        if screen and ext_ == "fsh":
            own, words["texture2D"], words["texture2DLod"] = SNAP, "pl_texture", "pl_lod"
        if ext_ == "vsh" and re.search(r"\b(va(Position|UV\d|Color|Normal)|modelViewMatrix|projectionMatrix)\b", rest):
            rest = re.sub(rf"^\s*(in|attribute|uniform)\s+\w+\s+({'|'.join(CORE)})\s*(=[^;]*)?;", "", rest, flags=re.M)
            words |= CORE
        return f"#version {ver} compatibility\n{ext}\n{own}" + "\n".join(f"#define {k} {v}" for k, v in (self.defs | words).items()) + "\n" + rest

    def ids(self, name):
        """block/entity/item.properties -> {game name: [(states, id)]}."""
        out = {}
        for l in preprocess(self._read_props(name + ".properties"), self.defs | self.options)[0].split("\n"):
            if (m := re.match(r"\s*(?:block|entity|item)\.(\d+)\s*=\s*(.*)$", l)):
                for x in m[2].split():
                    p = x.split(":")
                    if len(p) > 1 and "=" not in p[1]:
                        p = [p[0] + ":" + p[1]] + p[2:]
                    else:
                        p = ["minecraft:" + p[0]] + p[1:]
                    if "%" in x or p[0].startswith("tags_"):
                        continue
                    out.setdefault(p[0], []).append((dict(q.split("=", 1) for q in p[1:] if "=" in q), int(m[1])))
        return out


def arithmetic(text, names=None, calls=None):
    """Numbers, names and a few functions; nothing else is evaluated."""
    tree = ast.parse(text.strip(), mode="eval")
    ops = {ast.Add: lambda a, b: a + b, ast.Sub: lambda a, b: a - b, ast.Mult: lambda a, b: a * b, ast.Div: lambda a, b: a / b if b else 0.0, ast.Mod: lambda a, b: math.fmod(a, b) if b else 0.0}
    cmp = {ast.Lt: lambda a, b: a < b, ast.Gt: lambda a, b: a > b, ast.LtE: lambda a, b: a <= b, ast.GtE: lambda a, b: a >= b, ast.Eq: lambda a, b: a == b, ast.NotEq: lambda a, b: a != b}

    def ev(n):
        if isinstance(n, ast.Expression):
            return ev(n.body)
        if isinstance(n, ast.Constant) and isinstance(n.value, (int, float, bool)):
            return n.value
        if isinstance(n, ast.BinOp) and type(n.op) in ops:
            return ops[type(n.op)](ev(n.left), ev(n.right))
        if isinstance(n, ast.UnaryOp):
            v = ev(n.operand)
            return -v if isinstance(n.op, ast.USub) else (not v) if isinstance(n.op, ast.Not) else v
        if isinstance(n, ast.BoolOp):
            v = [ev(x) for x in n.values]
            return all(v) if isinstance(n.op, ast.And) else any(v)
        if isinstance(n, ast.Compare) and len(n.ops) == 1:
            return cmp[type(n.ops[0])](ev(n.left), ev(n.comparators[0]))
        if isinstance(n, ast.Name) and names is not None and n.id in names:
            v = names[n.id]
            return v() if callable(v) else v
        if isinstance(n, ast.Attribute) and isinstance(n.value, ast.Name) and names is not None and n.value.id in names:
            return names[n.value.id]["xyzw".index(n.attr)] if n.attr in "xyzw" else names[n.value.id]["rgba".index(n.attr)]
        if isinstance(n, ast.Call) and isinstance(n.func, ast.Name) and calls and n.func.id in calls:
            return calls[n.func.id](*[ev(a) for a in n.args])
        raise ValueError(text)
    return ev(tree)


class CustomUniforms:
    """uniform.*/variable.* lines of shaders.properties, evaluated once per frame."""

    def __init__(self, pack):
        self.items, self.fade, self.dt = [], {}, 0.0
        for k, v in pack.properties.items():
            if m := re.match(r"(uniform|variable)\.(\w+)\.(\w+)$", k):
                v = re.sub(r"\bif\s*\(", "_if(", v)
                v = re.sub(r"\bin\s*\(", "_in(", v)
                v = v.replace("&&", " and ").replace("||", " or ")
                v = re.sub(r"!(?!=)", " not ", v)
                v = re.sub(r"\b(BIOME|PPT)_(\w+)\b", lambda x: str(pack.defs.get(x[0], -1)), v)
                self.items.append((m[1], m[2], m[3], v))
        self.notes = pack.notes
        self.calls = {"_if": lambda *a: next((a[i + 1] for i in range(0, len(a) - 1, 2) if a[i]), a[-1]), "_in": lambda x, *a: x in a, "smooth": self._smooth, "min": min, "max": max, "abs": abs, "sqrt": lambda x: math.sqrt(max(0, x)), "sin": math.sin, "cos": math.cos, "tan": math.tan, "floor": math.floor, "ceil": math.ceil, "frac": lambda x: x - math.floor(x), "pow": lambda a, b: a ** b, "exp": math.exp, "log": lambda x: math.log(max(x, 1e-30)),
                      "clamp": lambda x, a, b: max(a, min(b, x)), "signum": lambda x: (x > 0) - (x < 0), "round": round, "between": lambda x, a, b: a <= x <= b, "equals": lambda a, b, e: abs(a - b) <= e, "torad": math.radians, "todeg": math.degrees, "fmod": math.fmod, "atan": math.atan, "atan2": math.atan2, "vec2": lambda *a: list(a), "vec3": lambda *a: list(a), "vec4": lambda *a: list(a)}

    def _smooth(self, i, target, up=1.0, down=None):
        down = up if down is None else down
        target, cur = float(target), self.fade.get(i)
        if cur is None:
            self.fade[i] = target
            return target
        half = up if target > cur else down
        k = 1.0 if half <= 0 else 1 - math.exp(-math.log(2) / (half * .1) * self.dt)
        self.fade[i] = cur + (target - cur) * min(1, k)
        return self.fade[i]

    def update(self, base, dt):
        """Adds the pack's own uniforms to base; variables see each other in order."""
        self.dt, names, out = dt, dict(base), {}
        for kind, _, n, expr in self.items:
            try:
                names[n] = arithmetic(expr, names, self.calls)
            except (ValueError, SyntaxError, KeyError, IndexError, OverflowError, ZeroDivisionError, TypeError):
                if (msg := f"Shaderpack: Formel für {n} ist nicht berechenbar") not in self.notes:
                    self.notes.append(msg)
                names[n] = 0.0
            if kind == "uniform":
                out[n] = names[n]
        return out


def unpack(path, into):
    """A downloaded .zip -> folder with shaders/; only plain relative paths are written."""
    path, into = Path(path), Path(into)
    if path.is_dir():
        return path
    if not zipfile.is_zipfile(path):
        raise PackError(f"{path.name} ist weder Ordner noch Zip")
    dst = into / re.sub(r"[^\w.+-]", "_", path.stem)
    shutil.rmtree(dst, ignore_errors=True)
    with zipfile.ZipFile(path) as z:
        if sum(i.file_size for i in z.infolist()) > 400 << 20:
            raise PackError(f"{path.name} ist entpackt zu groß")
        for i in z.infolist():
            p = Path(i.filename)
            if i.is_dir() or p.is_absolute() or ".." in p.parts:
                continue
            (dst / p).parent.mkdir(parents=True, exist_ok=True)
            (dst / p).write_bytes(z.read(i))
    sub = [d for d in dst.iterdir() if d.is_dir()]
    return dst if (dst / "shaders").is_dir() else next((d for d in sub if (d / "shaders").is_dir()), dst)
