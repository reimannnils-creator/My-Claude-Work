"""Runs original Java shader packs on the CPU: the passes, buffers, uniforms and vertex data that Iris hands to a pack,
on Mesa's software OpenGL. The pack's programs are compiled as they are."""
import ctypes, json, math, os, re, time
from pathlib import Path

import numpy as np

from . import atlas, javamap, packs
from .shaderpack import STAGES, CustomUniforms, ShaderPack, condition

HELP = "Mesa fehlt. Installieren mit: apt-get install -y libegl1 libegl-mesa0 libgl1 && pip install PyOpenGL numpy"
FORMATS = {"R8": 1, "RG8": 2, "RGB8": 3, "RGBA8": 4, "R16F": 1, "RG16F": 2, "RGB16F": 3, "RGBA16F": 4, "R32F": 1, "RG32F": 2, "RGB32F": 3, "RGBA32F": 4, "R16": 1, "RG16": 2, "RGB16": 3, "RGBA16": 4, "R11F_G11F_B10F": 3, "RGB10_A2": 4, "R8_SNORM": 1, "RG8_SNORM": 2, "RGB8_SNORM": 3, "RGBA8_SNORM": 4, "R16_SNORM": 1, "RG16_SNORM": 2, "RGB16_SNORM": 3, "RGBA16_SNORM": 4, "RGB5_A1": 4, "RGB9_E5": 3}
OLD_NAMES = {"gcolor": 0, "gdepth": 1, "gnormal": 2, "composite": 3, "gaux1": 4, "gaux2": 5, "gaux3": 6, "gaux4": 7}
ATTR = {"mc_Entity": 10, "mc_midTexCoord": 11, "at_tangent": 12, "at_midBlock": 13, "mc_chunkFade": 14}
VERTEX = np.dtype([("pos", "f4", 3), ("uv", "f4", 2), ("light", "f4", 2), ("color", "u1", 4), ("normal", "f4", 3), ("mid", "f4", 2), ("tangent", "f4", 4), ("ent", "f4", 2), ("block", "f4", 4)])
QUAD = np.array([3, 2, 1, 3, 1, 0], np.uint32)
CHUNK = 8  # blocks; smaller than the game's, so the far edge is round
WARM = 16  # frames before the first picture, so that everything the pack gathers over time has settled
gl = None


def context():
    """One surfaceless OpenGL context per process."""
    global gl
    if gl:
        return gl
    os.environ.update(PYOPENGL_PLATFORM="egl", EGL_PLATFORM="surfaceless", LIBGL_ALWAYS_SOFTWARE="1")
    try:
        import OpenGL
        OpenGL.ERROR_CHECKING = OpenGL.ERROR_LOGGING = False
        from OpenGL import EGL as E, GL
        d = E.eglGetDisplay(E.EGL_DEFAULT_DISPLAY)
        if not E.eglInitialize(d, ctypes.c_int(), ctypes.c_int()):
            raise RuntimeError("EGL")
        E.eglBindAPI(E.EGL_OPENGL_API)
        cfg, n = (E.EGLConfig * 1)(), ctypes.c_int()
        E.eglChooseConfig(d, [E.EGL_SURFACE_TYPE, E.EGL_PBUFFER_BIT, E.EGL_RENDERABLE_TYPE, E.EGL_OPENGL_BIT, E.EGL_NONE], cfg, 1, n)
        c = E.eglCreateContext(d, cfg[0], E.EGL_NO_CONTEXT, [0x3098, 4, 0x30FB, 5, 0x30FD, 2, E.EGL_NONE])
        if not c or not E.eglMakeCurrent(d, E.EGL_NO_SURFACE, E.EGL_NO_SURFACE, c):
            raise RuntimeError("Kontext")
    except Exception as e:
        raise packs.PackError(f"{HELP} ({type(e).__name__}: {e})")
    gl = GL
    gl.glPixelStorei(gl.GL_UNPACK_ALIGNMENT, 1)
    gl.glPixelStorei(gl.GL_PACK_ALIGNMENT, 1)
    return gl


# ---- small matrix helpers; [row, column], handed over transposed ----
def translate(x, y, z):
    m = np.eye(4)
    m[:3, 3] = x, y, z
    return m


def rotate(axis, deg):
    c, s, m = math.cos(math.radians(deg)), math.sin(math.radians(deg)), np.eye(4)
    a, b = {"x": (1, 2), "y": (2, 0), "z": (0, 1)}[axis]
    m[a, a] = m[b, b] = c
    m[a, b], m[b, a] = -s, s
    return m


def perspective(fov, aspect, near, far):
    f = 1 / math.tan(math.radians(fov) / 2)
    return np.array([[f / aspect, 0, 0, 0], [0, f, 0, 0], [0, 0, (far + near) / (near - far), 2 * far * near / (near - far)], [0, 0, -1, 0]])


def look(pos, at, roll=0):
    """View rotation without the translation, plus yaw and pitch like the game counts them."""
    z = np.subtract(pos, at)
    z = z / (np.linalg.norm(z) or 1)
    x = np.cross([0, 1, 0], z)
    x = x / np.linalg.norm(x) if np.linalg.norm(x) > 1e-6 else np.array([1.0, 0, 0])
    m = np.eye(4)
    m[0, :3], m[1, :3], m[2, :3] = x, np.cross(z, x), z
    return rotate("z", roll) @ m if roll else m


def sun_angle(ticks):
    d = (ticks / 24000 - .25) % 1
    sky = (2 * d + .5 - math.cos(d * math.pi) / 2) / 3
    return sky, (sky + .25 if sky < .75 else sky - .75)


# ---- geometry ----
def tangents(pos, uv, normal):
    """at_tangent of faces; pos [n, 4, 3], uv [n, 4, 2], normal [n, 3]."""
    e1, e2 = pos[:, 1] - pos[:, 0], pos[:, 2] - pos[:, 0]
    d1, d2 = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]
    det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]
    f = np.where(np.abs(det) > 1e-12, 1 / np.where(det == 0, 1, det), 1)[:, None]
    t = f * (d2[:, 1:] * e1 - d1[:, 1:] * e2)
    b = f * (-d2[:, :1] * e1 + d1[:, :1] * e2)
    t = t / np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-9)
    w = np.where((np.cross(t, normal) * b).sum(1) < 0, -1, 1)[:, None]
    return np.concatenate([t, w], 1).astype(np.float32)


def vertices(pos, uv, normal, color, light, ent, block=None):
    """Faces -> the vertex layout of the pipeline."""
    n = len(pos)
    v = np.zeros((n, 4), VERTEX)
    v["pos"], v["uv"], v["normal"], v["color"], v["light"] = pos, uv, normal[:, None], color, light
    v["mid"] = uv.mean(1)[:, None]
    v["tangent"] = tangents(pos, uv, normal)[:, None]
    v["ent"] = ent[:, None] if np.ndim(ent) == 2 else ent
    if block is not None:
        v["block"] = block
    return v.reshape(-1)


class World:
    """Exported scene -> vertex buffers, atlas and draw lists for one shader pack."""

    def __init__(self, folder, stack, pack):
        self.dir, self.stack, self.pack = Path(folder), stack, pack
        self.j = json.loads((self.dir / "scene.json").read_text())
        self.pics, self.baked = {}, {}
        self.shift, self.center = np.array(self.j["shift"], float), np.array(self.j["center"], float)
        self.ids = {k: pack.ids(k) for k in ("block", "entity", "item")}
        self.terrain()

    def col(self, name):
        i = self.j["files"]["t_" + name]
        return np.fromfile(self.dir / f"t_{name}.bin", {"Float32Array": "f4", "Uint8Array": "u1", "Uint16Array": "u2", "Int16Array": "i2"}[i["type"]])

    def picture(self, rel):
        """RGBA of a texture, checkerboard if it is missing."""
        if rel not in self.pics:
            f = rel and self.stack.texture(rel)
            if f:
                w, h, b = packs.texture_rgba(f)
                self.pics[rel] = np.frombuffer(b, np.uint8).reshape(h, w, 4)
            else:
                p = np.full((16, 16, 4), (30, 26, 34, 255), np.uint8)
                p[:8, 8:] = p[8:, :8] = (255, 40, 90, 255)
                self.pics[rel] = p
        return self.pics[rel]

    def frames(self, m):
        p = self.picture(m["tex"])
        if m["flip"] and p.shape[0] > p.shape[1]:
            n = p.shape[0] // p.shape[1]
            return p[:n * p.shape[1]].reshape(n, p.shape[1], p.shape[1], 4)
        return p[None]

    def terrain(self):
        n, M = self.j["quads"], self.j["mats"]
        pos, uv, normal = self.col("pos").reshape(n, 4, 3), self.col("uv").reshape(n, 4, 2), self.col("normal").reshape(n, 3)
        color, light = self.col("color").reshape(n, 4, 4), self.col("light").reshape(n, 4, 2).astype(np.float32)
        mat, pal, cell, flag = self.col("mat"), self.col("pal"), self.col("cell").reshape(n, 3), self.col("flag")
        lamp = dict(map(tuple, self.j["light"]))
        java, number, glow, comp = [], [], [], "complementary" in self.pack.name.lower() or "complementary" in str(self.pack.root).lower()
        for i, p in enumerate(self.j["palette"]):
            name, st = javamap.block(p["id"], p["states"], p.get("wet", 0))
            k = javamap.find(self.ids["block"], name, st)
            glow.append(lamp.get(i, 0))
            if k < 0 and not p["id"].startswith("minecraft:") and glow[-1] > 6 and comp:
                k = 10028  # the pack's own slot for light sources it does not know
            java.append((name, st))
            number.append(k)
        self.java, number, glow = java, np.array(number + [-1], np.float32), np.array(glow + [0], np.float32)
        snowy = [i for i, m in enumerate(M) if "snow" in (m["tex"] or "") and "grass" in (m["tex"] or "")]
        ent = np.stack([number[pal], np.where(flag & 2, 1, -1)], 1).astype(np.float32)
        if snowy:
            k = javamap.find(self.ids["block"], "minecraft:grass_block", {"snowy": True})
            ent[np.isin(mat, snowy), 0] = k
        # atlas: tinted-by-mask textures become an untinted face plus a tinted one on top, as in the Java edition
        sprites, cut = [], []
        for i, m in enumerate(M):
            fr = self.frames(m)
            if m["actor"]:
                continue
            c = m["method"] in ("alpha_test", "double_sided", "alpha_test_ss", "emissive_alpha", "mask_color")
            if m["mask"]:
                solid = fr.copy()
                solid[..., 3] = 255
                sprites += [((i, 0), solid, False), ((i, 1), fr, True)]
            else:
                fr = fr.copy()
                if m["method"] in ("opaque", "emissive"):
                    fr[..., 3] = 255
                sprites.append(((i, 0), fr, c))
        self.atlas = A = atlas.Atlas(sprites or [((0, 0), np.full((1, 16, 16, 4), 255, np.uint8), False)])
        self.flips = {k: M[k[0]]["flip"] for k in A.moving}
        box = np.zeros((len(M), 2, 4), np.float32)
        for (i, k), s in A.keys.items():
            h, w = sprites[s][1].shape[1:3]
            box[i, k] = np.array([*A.place[s], w, h], np.float32) / A.size
        actor = np.array([m["actor"] for m in M], bool)[mat] if n else np.zeros(0, bool)
        mask = np.array([m["mask"] for m in M], bool)[mat] if n else np.zeros(0, bool)
        blend = np.array([m["method"] == "blend" for m in M], bool)[mat] if n else np.zeros(0, bool)
        plain = np.array([m["method"] in ("opaque", "emissive") or m["mask"] for m in M], bool)[mat] if n else np.zeros(0, bool)
        centre = cell[:, None] + .5
        block = np.concatenate([np.clip((centre - pos) * 64, -127, 127), np.broadcast_to(glow[pal][:, None, None], (n, 4, 1))], 2).astype(np.float32)
        if self.pack.properties.get("separateAo") != "true":
            color = color.copy()
            color[..., :3] = (color[..., :3].astype(np.uint16) * color[..., 3:] // 255).astype(np.uint8)
            color[..., 3] = 255
        if self.pack.properties.get("oldLighting") == "true":
            a = np.abs(normal)
            s = np.where(a[:, 1] >= a.max(1), np.where(normal[:, 1] > 0, 1, .5), np.where(a[:, 2] >= a.max(1), .8, .6)) * 1.0
            s[(flag & 4) == 0] = 1
            color = color.copy()
            color[..., :3] = (color[..., :3] * s[:, None, None]).astype(np.uint8)

        def make(sel, layer=0, back=False, white=False, raw=False):
            u, p, nrm, c, l, b = uv[sel], pos[sel], normal[sel], color[sel], light[sel], block[sel]
            if not raw:
                x = box[mat[sel], layer][:, None]
                u = x[..., :2] + u * x[..., 2:]
                u += (u.mean(1, keepdims=True) - u) * (4 / A.size)  # like the Java edition: corners stay a hair inside of their sprite, else single pixels read the neighbour and vanish
            if white:
                c = c.copy()
                c[..., :3] = 255
            if back:
                p, u, c, l, b, nrm = p[:, ::-1], u[:, ::-1], c[:, ::-1], l[:, ::-1], b[:, ::-1], -nrm
            return vertices(p, u, nrm, c, l, ent[sel], b)
        two = (flag & 1).astype(bool)
        parts, self.layers, self.chunks, at = [], {}, {}, 0
        for key, sels in (("solid", [(plain & ~blend & ~actor & ~mask, 0, False), (mask & ~actor, 0, True)]), ("cutout", [(mask & ~actor, 1, False), (~plain & ~blend & ~actor, 0, False)]), ("water", [(blend & ~actor, 0, False)])):
            start, own, where = at, [], []
            for sel, layer, white in sels:
                for back in (False, True):
                    s = np.nonzero(sel & two if back else sel)[0]
                    if len(s):
                        own.append(make(s, layer, back, white))
                        where.append(cell[s][:, [0, 2]] // CHUNK)
                        at += len(s)
            self.layers[key] = (start, at - start)
            if own:  # chunk after chunk, so that only what the camera can see has to be drawn
                w = np.concatenate(where)
                ids, back, n_ = np.unique(w, axis=0, return_inverse=True, return_counts=True)
                parts.append(np.concatenate(own).reshape(-1, 4)[np.argsort(back.ravel(), kind="stable")].ravel())
                self.chunks[key] = (ids * CHUNK, start + np.cumsum(n_) - n_, n_)
        self.things = []  # chests, beds and so on: own textures, own program
        for m in np.unique(mat[actor]) if actor.any() else []:
            for p in np.unique(pal[actor & (mat == m)]):
                s = np.nonzero(actor & (mat == m) & (pal == p))[0]
                k = int(number[p])
                q = make(s, raw=True)
                parts.append(q)
                extra = len(s)
                if two[s].any():
                    parts.append(make(s[two[s]], raw=True, back=True))
                    extra += int(two[s].sum())
                self.things.append({"tex": M[m]["tex"], "method": M[m]["method"], "first": at, "count": extra, "id": k})
                at += extra
        self.vertex = np.concatenate(parts) if parts else np.zeros(0, VERTEX)
        self.quads = at
        w0, wn = self.layers["water"]
        self.water_at = self.vertex["pos"][w0 * 4:(w0 + wn) * 4].reshape(-1, 4, 3).mean(1) if wn else np.zeros((0, 3))

    # ---- mobs ----
    def bake(self, tex, method, color):
        """Entity texture for the Java pipeline: (base, eyes or None); alpha as colour mask or glow is resolved here."""
        k = (tex, method, tuple(np.round(color, 3)) if method == "mask_color" else None)
        if k not in self.baked:
            p, eyes = self.picture(tex), None
            a = p[..., 3]
            if method == "mask_color":
                f = a[..., None] / 255
                rgb = p[..., :3] * (1 - f + f * np.array(color[:3]))
                p = np.dstack([rgb, np.where(a > 0, 255, 0)]).round().astype(np.uint8)
            elif method == "emissive_alpha":
                low = (a > 0) & (a < 128)
                if low.any():
                    eyes = np.where(low[..., None], np.dstack([p[..., :3], np.full(a.shape, 255)]), 0).astype(np.uint8)
                p = np.dstack([p[..., :3], np.where(a > 0, 255, 0)]).astype(np.uint8)
            elif method == "opaque":
                p = np.dstack([p[..., :3], np.full(a.shape, 255)]).astype(np.uint8)
            self.baked[k] = (k, p, eyes)
        return self.baked[k]

    def actors(self, i):
        """Vertices and draws of the mobs in frame i."""
        f = self.j["frames"][i]
        n = f["n"]
        if not n:
            return np.zeros(0, VERTEX), []
        a = np.fromfile(self.dir / "actors.bin", "f4", n * 23, offset=f["at"])
        pos, uv, normal = a[:n * 12].reshape(n, 4, 3) - self.shift.astype("f4"), a[n * 12:n * 20].reshape(n, 4, 2), a[n * 20:].reshape(n, 3)
        color, light = np.full((n, 4, 4), 255, np.uint8), np.zeros((n, 4, 2), np.float32)
        out = []
        for d in f["draws"]:
            s = slice(d["first"], d["first"] + d["count"])
            c = d["color"]
            light[s] = d["light"]
            if d["method"] != "mask_color":
                color[s, :, :3] = np.clip(np.array(c[:3]) * 255, 0, 255).round()
            color[s, :, 3] = int(255 * (c[3] if len(c) > 3 else 1))
            if d.get("uvAnim"):
                uv = uv.copy()
                uv[s] = uv[s] * np.array(d["uvAnim"]["scale"], "f4") + np.array(d["uvAnim"]["offset"], "f4")
            name = javamap.mob(d["id"])
            out.append({**d, "entity": javamap.find(self.ids["entity"], name), "name": name})
        # both sides: mobs are drawn without culling, their faces point outwards on their own
        return vertices(pos, uv, normal, color, light, np.array([-1, -1], np.float32)), out


# ---- the pipeline ----
class Program:
    def __init__(self, p, notes):
        g, self.name = gl, p["name"]
        self.targets, self.consts = p["targets"], p["consts"]
        self.id = g.glCreateProgram()
        for ext, kind in (("vsh", g.GL_VERTEX_SHADER), ("gsh", g.GL_GEOMETRY_SHADER), ("fsh", g.GL_FRAGMENT_SHADER), ("csh", g.GL_COMPUTE_SHADER)):
            if ext in p["stages"]:
                s = g.glCreateShader(kind)
                g.glShaderSource(s, p["stages"][ext])
                g.glCompileShader(s)
                if not g.glGetShaderiv(s, g.GL_COMPILE_STATUS):
                    raise packs.PackError(f"Shaderpack: {self.name}.{ext} lässt sich nicht übersetzen: {_text(g.glGetShaderInfoLog(s))[:600]}")
                g.glAttachShader(self.id, s)
        for n, i in ATTR.items():
            g.glBindAttribLocation(self.id, i, n)
        g.glLinkProgram(self.id)
        if not g.glGetProgramiv(self.id, g.GL_LINK_STATUS):
            raise packs.PackError(f"Shaderpack: {self.name} lässt sich nicht verbinden: {_text(g.glGetProgramInfoLog(self.id))[:600]}")
        self.uniforms, self.samplers, self.images = {}, [], []
        g.glUseProgram(self.id)
        for i in range(g.glGetProgramiv(self.id, g.GL_ACTIVE_UNIFORMS)):
            n, _, t = g.glGetActiveUniform(self.id, i)
            n = _text(n)
            loc = g.glGetUniformLocation(self.id, n)
            if loc < 0 or n.startswith("gl_"):
                continue
            t = int(t)
            if t in SAMPLERS():
                g.glUniform1i(loc, len(self.samplers))
                self.samplers.append((n, SAMPLERS()[t]))
            elif 0x904C <= t <= 0x906C:
                g.glUniform1i(loc, len(self.images))
                self.images.append((n, t))
            else:
                self.uniforms[n.split("[")[0]] = (loc, t)
        self.seen = -1


def _text(v):
    return v.decode("utf-8", "replace") if isinstance(v, bytes) else str(v)


def SAMPLERS():
    g = gl
    if not hasattr(SAMPLERS, "t"):
        SAMPLERS.t = {int(g.GL_SAMPLER_2D): "2d", int(g.GL_SAMPLER_2D_SHADOW): "shadow", int(g.GL_SAMPLER_3D): "3d", int(g.GL_UNSIGNED_INT_SAMPLER_3D): "3d", int(g.GL_UNSIGNED_INT_SAMPLER_2D): "2d", int(g.GL_INT_SAMPLER_2D): "2d"}
    return SAMPLERS.t


def falling(atlas, snow):
    """Bedrock keeps single drops and flakes (weather.png: eight of each, 4 pixels wide); the Java edition lets a picture of 64x256 pixels fall. Built from the drops of the pack."""
    k = max(1, atlas.shape[1] // 32)
    out, rnd = np.zeros((256 * k, 64 * k, 4), np.uint8), np.random.default_rng(7)
    kinds = [atlas[(0 if snow else 5) * k:(3 if snow else 20) * k, i * 4 * k:(i * 4 + 4) * k] for i in range(8)]
    kinds = [p for p in kinds if p.size and p[..., 3].any()]
    for x in range(16) if kinds else ():
        y = int(rnd.integers(0, 40))
        end = y + 250
        while y < end:
            p = kinds[int(rnd.integers(len(kinds)))]
            rows = (y * k + np.arange(p.shape[0])) % out.shape[0]
            shift = int(rnd.integers(0, 2 if snow else 4))
            old = out[rows, x * 4 * k:(x * 4 + 4) * k]
            new = np.roll(p, shift * k, 1)
            out[rows, x * 4 * k:(x * 4 + 4) * k] = np.where(new[..., 3:] >= old[..., 3:], new, old)
            y += int(rnd.integers(5, 26)) if snow else int(rnd.integers(24, 90))
    return out


class Pipeline:
    def __init__(self, pack, world, w, h, spec=None):
        context()
        self.p, self.world, self.w, self.h, self.spec, self.notes = pack, world, w, h, spec or {}, pack.notes
        self.custom, self.count, self.elapsed, self.last, self.stage = CustomUniforms(pack), 0, 0.0, None, 0
        self.made, self.falling = {}, {}
        self.prog = {}
        names = [n for n in ("shadow", "gbuffers_skybasic", "gbuffers_skytextured", "gbuffers_terrain", "gbuffers_water", "gbuffers_block", "gbuffers_entities", "gbuffers_entities_translucent", "gbuffers_spidereyes", "gbuffers_lightning", "gbuffers_weather", "gbuffers_textured")]
        for n in names:
            if q := pack.program(n):
                self.prog[n] = self._compile(q)
        self.before = self._passes("deferred")
        self.after = self._passes("composite")
        self.shadowcomp = self._passes("shadowcomp")
        self.final = self._compile(pack.program("final")) if pack.program("final") else None
        self.consts = {}
        for q in (*self.prog.values(), *(x for x, _ in (*self.before, *self.after, *self.shadowcomp)), self.final):
            if q:
                self.consts |= {k: v for k, v in q.consts.items() if k not in self.consts or q.name in ("final",) or "Format" in k or "Clear" in k}
        self.shadow_size = int(self.consts.get("shadowMapResolution", 1024))
        self.shadow_far = float(self.consts.get("shadowDistance", 160))
        self.path = float(self.consts.get("sunPathRotation", 0))
        self._samplers()
        self._textures()
        self._targets()
        self._geometry()

    def new(self, what):
        n = int(getattr(gl, "glGen" + what)(1))
        self.made.setdefault(what, []).append(n)
        return n

    def close(self):
        """Gives buffers and pictures back; the pack keeps its programs for the next scene."""
        gl.glBindVertexArray(0)
        gl.glBindFramebuffer(gl.GL_FRAMEBUFFER, 0)
        for what, n in self.made.items():
            getattr(gl, "glDelete" + what)(len(n), np.array(n, np.uint32))
        self.made, self.falling = {}, {}

    def _compile(self, q):
        c = self.p.__dict__.setdefault("compiled", {})
        if q["name"] not in c:
            c[q["name"]] = Program(q, self.notes)
        c[q["name"]].seen = -1
        return c[q["name"]]

    def _passes(self, base):
        out = []
        for i in range(100):
            n = base + (str(i) if i else "")
            q = self.p.program(n)
            if q and q["name"] == n:
                k = self.p.properties.get(f"scale.{n}")
                out.append((self._compile(q), float(k.split()[0]) if k else 1.0))
                if "csh" in q["stages"]:
                    out[-1][0].groups = q["consts"].get("workGroups")
                    out[-1][0].local = q.get("local")
        return out

    # ---- objects ----
    def _samplers(self):
        g = gl
        def make(mn, mg, wrap, compare=False, aniso=0):
            s = self.new("Samplers")
            for k, v in ((g.GL_TEXTURE_MIN_FILTER, mn), (g.GL_TEXTURE_MAG_FILTER, mg), (g.GL_TEXTURE_WRAP_S, wrap), (g.GL_TEXTURE_WRAP_T, wrap), (g.GL_TEXTURE_WRAP_R, wrap)):
                g.glSamplerParameteri(s, k, v)
            if compare:
                g.glSamplerParameteri(s, g.GL_TEXTURE_COMPARE_MODE, g.GL_COMPARE_REF_TO_TEXTURE)
                g.glSamplerParameteri(s, g.GL_TEXTURE_COMPARE_FUNC, g.GL_LEQUAL)
            return s
        L, N, C, R = g.GL_LINEAR, g.GL_NEAREST, g.GL_CLAMP_TO_EDGE, g.GL_REPEAT
        self.smp = {"linear": make(L, L, C), "mip": make(g.GL_LINEAR_MIPMAP_LINEAR, L, C), "nearest": make(N, N, C), "noise": make(L, L, R), "shadow": make(L, L, C, True), "atlas": make(g.GL_NEAREST_MIPMAP_LINEAR, N, C), "entity": make(N, N, R)}

    def texture(self, px, mips=None):
        g = gl
        t = self.new("Textures")
        g.glActiveTexture(g.GL_TEXTURE0)
        g.glBindTexture(g.GL_TEXTURE_2D, t)
        for l, p in enumerate(mips or [px]):
            g.glTexImage2D(g.GL_TEXTURE_2D, l, g.GL_RGBA8, p.shape[1], p.shape[0], 0, g.GL_RGBA, g.GL_UNSIGNED_BYTE, np.ascontiguousarray(p))
        g.glTexParameteri(g.GL_TEXTURE_2D, g.GL_TEXTURE_MAX_LEVEL, len(mips or [px]) - 1)
        return t

    def _textures(self):
        g, A = gl, self.world.atlas
        self.atlas = self.texture(None, A.levels)
        self.white = self.texture(np.full((1, 1, 4), 255, np.uint8))
        self.flat = self.texture(np.array([[[127, 127, 255, 255]]], np.uint8))
        self.none = self.texture(np.zeros((1, 1, 4), np.uint8))
        self.moving, self.own, self.skins = {}, {}, {}
        from PIL import Image
        def load(rel):
            f = (self.p.root / rel.split()[0].lstrip("/")).resolve()
            if f.is_relative_to(self.p.root.resolve()) and f.suffix.lower() == ".png" and f.is_file():
                with Image.open(f) as im:
                    return self.texture(np.array(im.convert("RGBA")))
            return None
        size = int(self.p.options.get("noiseTextureResolution", self.consts.get("noiseTextureResolution", 256)) or 256)
        noise = load(self.p.properties["texture.noise"]) if "texture.noise" in self.p.properties else None
        self.noise = noise or self.texture(np.random.default_rng(0).integers(0, 256, (size, size, 4), np.uint8))
        for k, v in self.p.properties.items():
            if m := re.match(r"texture\.(gbuffers|deferred|composite|shadow|prepare|begin|shadowcomp)\.(\w+)$", k):
                if len(v.split()) == 1 and (t := load(v)):
                    n = OLD_NAMES.get(m[2])
                    self.own[(m[1], f"colortex{n}" if n is not None else m[2])] = t
                elif len(v.split()) > 1:
                    self.notes.append(f"Shaderpack: Rohdaten-Textur {k} wird nicht unterstützt")
        y, x = np.mgrid[0:16, 0:16] / 15  # simple light map for packs that still use one
        lum = np.clip(np.stack([np.maximum(x ** 1.5, y ** 1.5), np.maximum(x ** 1.5 * .9, y ** 1.5), np.maximum(x ** 1.5 * .75, y ** 1.5), np.ones_like(x)], -1) * 255, 8, 255).astype(np.uint8)
        self.lightmap = self.texture(lum)
        self.volumes = {}
        for k, v in self.p.properties.items():  # image.name = sampler format internal type clear relative size...
            if k.startswith("image.") and len(q := v.split()) >= 9 and all(x.isdigit() or x in self.p.options for x in q[6:]):
                dims = [int(self.p.options.get(x, x)) for x in q[6:9]]
                inner = getattr(g, "GL_" + q[2].upper(), None)
                if inner is None or len(q) != 9:
                    self.notes.append(f"Shaderpack: Bild {k} wird nicht unterstützt")
                    continue
                t = self.new("Textures")
                g.glBindTexture(g.GL_TEXTURE_3D, t)
                g.glTexStorage3D(g.GL_TEXTURE_3D, 1, inner, *dims)
                whole = q[1].lower().endswith("integer")
                for a, b in ((g.GL_TEXTURE_MIN_FILTER, g.GL_NEAREST if whole else g.GL_LINEAR), (g.GL_TEXTURE_MAG_FILTER, g.GL_NEAREST if whole else g.GL_LINEAR), (g.GL_TEXTURE_WRAP_S, g.GL_CLAMP_TO_EDGE), (g.GL_TEXTURE_WRAP_T, g.GL_CLAMP_TO_EDGE), (g.GL_TEXTURE_WRAP_R, g.GL_CLAMP_TO_EDGE)):
                    g.glTexParameteri(g.GL_TEXTURE_3D, a, b)
                self.volumes[k[6:]] = {"tex": t, "inner": inner, "sampler": q[0], "clear": q[4] == "true", "whole": whole}
                g.glClearTexImage(t, 0, g.GL_RED_INTEGER if whole else g.GL_RGBA, g.GL_UNSIGNED_INT if whole else g.GL_FLOAT, None)

    def _targets(self):
        g, need = gl, {0}
        for q in (*self.prog.values(), *(x for x, _ in (*self.before, *self.after)), *([self.final] if self.final else [])):
            if q.name != "shadow":
                need |= set(q.targets)
            need |= {int(n[8:]) for n, _ in q.samplers if re.fullmatch(r"colortex\d+", n)} | {OLD_NAMES[n] for n, _ in q.samplers if n in OLD_NAMES}
        self.col, self.dims, self.clear = {}, {}, {}
        for i in sorted(need):
            f = self.consts.get(f"colortex{i}Format") or next((self.consts[k + "Format"] for k, n in OLD_NAMES.items() if n == i and k + "Format" in self.consts), "RGBA8")
            if f not in FORMATS:
                self.notes.append(f"Shaderpack: Format {f} von colortex{i} ist unbekannt")
                f = "RGBA8"
            s = self.p.properties.get(f"size.buffer.colortex{i}")
            dims = (self.w, self.h)
            if s:
                x = [float(self.p.options.get(v, v)) for v in s.split()[:2]]
                dims = tuple(max(1, int(round(v * d) if "." in str(self.p.options.get(t, t)) or v <= 1 else v)) for v, d, t in zip(x, dims, s.split()))
            self.dims[i] = dims
            self.col[i] = [self._plane(getattr(g, "GL_" + f), dims, True) for _ in range(2)]
            self.clear[i] = self.consts.get(f"colortex{i}Clear", True) is not False
        self.depth = [self._plane(g.GL_DEPTH_COMPONENT32F, (self.w, self.h), False) for _ in range(3)]
        n = self.shadow_size
        self.shadow_depth = [self._plane(g.GL_DEPTH_COMPONENT32F, (n, n), False) for _ in range(2)]
        self.shadow_color = [self._plane(getattr(g, "GL_" + str(self.consts.get(f"shadowcolor{i}Format", "RGBA8"))), (n, n), False) for i in range(2)]
        self.out = self._plane(g.GL_RGBA8, (self.w, self.h), False)
        self.flip, self.fbos = {i: 0 for i in self.col}, {}

    def _plane(self, inner, dims, mips):
        g = gl
        t = self.new("Textures")
        g.glActiveTexture(g.GL_TEXTURE0)
        g.glBindTexture(g.GL_TEXTURE_2D, t)
        g.glTexStorage2D(g.GL_TEXTURE_2D, int(math.log2(max(dims))) + 1 if mips else 1, inner, *dims)
        return t

    def _geometry(self):
        g, v = gl, self.world.vertex
        self.vbo, self.ibo, self.wibo, self.avbo = (self.new("Buffers") for _ in range(4))
        g.glBindBuffer(g.GL_ARRAY_BUFFER, self.vbo)
        g.glBufferData(g.GL_ARRAY_BUFFER, max(v.nbytes, 4), v if len(v) else None, g.GL_STATIC_DRAW)
        most = max(self.world.quads, max([f["n"] for f in self.world.j["frames"]] or [0]), 4096)
        ix = (np.arange(most, dtype=np.uint32)[:, None] * 4 + QUAD).ravel()
        g.glBindBuffer(g.GL_ELEMENT_ARRAY_BUFFER, self.ibo)
        g.glBufferData(g.GL_ELEMENT_ARRAY_BUFFER, ix.nbytes, ix, g.GL_STATIC_DRAW)
        self.full = np.array([[0, 0], [1, 0], [1, 1], [0, 1]], np.float32)
        self.vao, self.avao, self.fvao, self.svao = (self.new("VertexArrays") for _ in range(4))
        self._layout(self.vao, self.vbo)
        self._layout(self.avao, self.avbo)
        g.glBindVertexArray(self.fvao)
        fb = self.new("Buffers")
        g.glBindBuffer(g.GL_ARRAY_BUFFER, fb)
        g.glBufferData(g.GL_ARRAY_BUFFER, self.full.nbytes, self.full, g.GL_STATIC_DRAW)
        g.glEnableClientState(g.GL_VERTEX_ARRAY)
        g.glVertexPointer(2, g.GL_FLOAT, 0, None)
        g.glClientActiveTexture(g.GL_TEXTURE0)
        g.glEnableClientState(g.GL_TEXTURE_COORD_ARRAY)
        g.glTexCoordPointer(2, g.GL_FLOAT, 0, None)
        self.sbo = self.new("Buffers")
        self._layout(self.svao, self.sbo)
        g.glBindVertexArray(0)

    def _layout(self, vao, vbo):
        g, s, f = gl, VERTEX.itemsize, {k: ctypes.c_void_p(VERTEX.fields[k][1]) for k in VERTEX.names}
        g.glBindVertexArray(vao)
        g.glBindBuffer(g.GL_ARRAY_BUFFER, vbo)
        g.glEnableClientState(g.GL_VERTEX_ARRAY)
        g.glVertexPointer(3, g.GL_FLOAT, s, f["pos"])
        g.glEnableClientState(g.GL_NORMAL_ARRAY)
        g.glNormalPointer(g.GL_FLOAT, s, f["normal"])
        g.glEnableClientState(g.GL_COLOR_ARRAY)
        g.glColorPointer(4, g.GL_UNSIGNED_BYTE, s, f["color"])
        for unit, k in ((g.GL_TEXTURE0, "uv"), (g.GL_TEXTURE1, "light"), (g.GL_TEXTURE2, "light")):
            g.glClientActiveTexture(unit)
            g.glEnableClientState(g.GL_TEXTURE_COORD_ARRAY)
            g.glTexCoordPointer(2, g.GL_FLOAT, s, f[k])
        for k, n, a in (("ent", 2, "mc_Entity"), ("mid", 2, "mc_midTexCoord"), ("tangent", 4, "at_tangent"), ("block", 4, "at_midBlock")):
            g.glEnableVertexAttribArray(ATTR[a])
            g.glVertexAttribPointer(ATTR[a], n, g.GL_FLOAT, False, s, f[k])
        g.glBindBuffer(g.GL_ELEMENT_ARRAY_BUFFER, self.ibo)

    # ---- state ----
    def fbo(self, colors, depth, dims):
        g, k = gl, (tuple(colors), depth)
        if k not in self.fbos:
            f = self.new("Framebuffers")
            g.glBindFramebuffer(g.GL_FRAMEBUFFER, f)
            for i, t in enumerate(colors):
                g.glFramebufferTexture2D(g.GL_FRAMEBUFFER, g.GL_COLOR_ATTACHMENT0 + i, g.GL_TEXTURE_2D, t, 0)
            if depth:
                g.glFramebufferTexture2D(g.GL_FRAMEBUFFER, g.GL_DEPTH_ATTACHMENT, g.GL_TEXTURE_2D, depth, 0)
            g.glDrawBuffers(max(1, len(colors)), [g.GL_COLOR_ATTACHMENT0 + i for i in range(len(colors))] or [g.GL_NONE])
            if (s := g.glCheckFramebufferStatus(g.GL_FRAMEBUFFER)) != g.GL_FRAMEBUFFER_COMPLETE:
                raise packs.PackError(f"Shaderpack: Bildspeicher unvollständig ({int(s):x})")
            self.fbos[k] = f
        g.glBindFramebuffer(g.GL_FRAMEBUFFER, self.fbos[k])
        g.glViewport(0, 0, *dims)

    def matrices(self, mv, pr):
        g = gl
        g.glMatrixMode(g.GL_PROJECTION)
        g.glLoadMatrixf(pr.T.astype(np.float32))
        g.glMatrixMode(g.GL_MODELVIEW)
        g.glLoadMatrixf(mv.T.astype(np.float32))

    def light_matrix(self):
        g = gl
        for u in (g.GL_TEXTURE1, g.GL_TEXTURE2):
            g.glActiveTexture(u)
            g.glMatrixMode(g.GL_TEXTURE)
            m = np.eye(4, dtype=np.float32)
            m[0, 0] = m[1, 1] = m[2, 2] = 1 / 256
            m[0, 3] = m[1, 3] = m[2, 3] = 8 / 256
            g.glLoadMatrixf(m.T)
        g.glActiveTexture(g.GL_TEXTURE0)
        g.glMatrixMode(g.GL_TEXTURE)
        g.glLoadIdentity()

    def use(self, q, phase, tex=None, kind="atlas", mip=()):
        """Program with its uniforms of this frame and its textures."""
        g = gl
        g.glUseProgram(q.id)
        if q.seen != self.count:
            q.seen = self.count
            for n, (loc, t) in q.uniforms.items():
                if n in self.values:
                    self.put(loc, t, self.values[n])
        self.now = q
        self.set("renderStage", self.stage)
        for i, (n, how) in enumerate(q.samplers):
            t, s = self.lookup(n, how, phase, tex, kind, mip)
            g.glActiveTexture(g.GL_TEXTURE0 + i)
            g.glBindTexture(g.GL_TEXTURE_3D if how == "3d" else g.GL_TEXTURE_2D, t)
            g.glBindSampler(i, 0 if how == "3d" else self.smp[s])
        for i, (n, _) in enumerate(q.images):
            if v := self.volumes.get(n):
                g.glBindImageTexture(i, v["tex"], 0, True, 0, g.GL_READ_WRITE, v["inner"])

    def lookup(self, n, how, phase, tex, kind, mip):
        if how == "3d":
            return next((v["tex"] for v in self.volumes.values() if v["sampler"] == n), 0), None
        if n in OLD_NAMES:
            n = f"colortex{OLD_NAMES[n]}"
        if (phase, n) in self.own:
            return self.own[phase, n], "noise"
        if n in ("tex", "texture", "gtexture", "textureAtlas") or (n == "colortex0" and phase in ("gbuffers", "shadow")):
            return tex or self.atlas, kind
        if m := re.fullmatch(r"colortex(\d+)", n):
            i = int(m[1])
            return (self.col[i][self.flip[i]], "mip" if i in mip else "linear") if i in self.col else (self.none, "linear")
        if n in ("depthtex0", "gdepthtex"):
            return self.depth[0], "nearest"
        if n in ("depthtex1", "depthtex2"):
            return self.depth[int(n[-1])], "nearest"
        if n in ("shadowtex0", "shadow", "watershadow", "shadowtex0HW"):
            return self.shadow_depth[1 if n == "shadow" and "watershadow" in [s for s, _ in self.now.samplers] else 0], "shadow" if how == "shadow" else "linear"
        if n in ("shadowtex1", "shadowtex1HW"):
            return self.shadow_depth[1], "shadow" if how == "shadow" else "linear"
        if n in ("shadowcolor0", "shadowcolor", "shadowcolor1"):
            return self.shadow_color[n == "shadowcolor1"], "linear"
        if n == "noisetex":
            return self.noise, "noise"
        if n == "lightmap":
            return self.lightmap, "linear"
        return (self.flat if n == "normals" else self.none), "nearest"

    def put(self, loc, t, v):
        g = gl
        if t == g.GL_FLOAT_MAT4:
            g.glUniformMatrix4fv(loc, 1, False, np.asarray(v, np.float32).T.copy())
        elif t == g.GL_FLOAT_MAT3:
            g.glUniformMatrix3fv(loc, 1, False, np.asarray(v, np.float32)[:3, :3].T.copy())
        elif t == g.GL_FLOAT:
            g.glUniform1f(loc, float(v))
        elif t in (g.GL_INT, g.GL_BOOL):
            g.glUniform1i(loc, int(v))
        elif t == g.GL_UNSIGNED_INT:
            g.glUniform1ui(loc, int(v))
        elif t in (g.GL_FLOAT_VEC2, g.GL_FLOAT_VEC3, g.GL_FLOAT_VEC4):
            v = [float(x) for x in v]
            {2: g.glUniform2f, 3: g.glUniform3f, 4: g.glUniform4f}[len(v)](loc, *v)
        elif t in (g.GL_INT_VEC2, g.GL_INT_VEC3, g.GL_INT_VEC4):
            v = [int(x) for x in v]
            {2: g.glUniform2i, 3: g.glUniform3i, 4: g.glUniform4i}[len(v)](loc, *v)

    def set(self, name, v):
        if u := self.now.uniforms.get(name):
            self.put(*u, v)

    def blending(self, name, on, q, func=None):
        """Blend and alpha state of a program, with the pack's own wishes from shaders.properties."""
        g, P = gl, self.p.properties
        want = P.get(f"blend.{name}")
        if want == "off":
            on = False
        elif want and len(want.split()) == 4:
            on, func = True, want.split()
        (g.glEnable if on else g.glDisable)(g.GL_BLEND)
        if on:
            g.glBlendFuncSeparate(*[getattr(g, "GL_" + x) for x in (func or ("SRC_ALPHA", "ONE_MINUS_SRC_ALPHA", "ONE", "ONE_MINUS_SRC_ALPHA"))])
        for i, t in enumerate(q.targets):
            w = P.get(f"blend.{name}.colortex{t}")
            if w == "off":
                g.glDisablei(g.GL_BLEND, i)
            elif w and len(w.split()) == 4:
                g.glEnablei(g.GL_BLEND, i)
                g.glBlendFuncSeparatei(i, *[getattr(g, "GL_" + x) for x in w.split()])

    def alpha(self, name, ref):
        g, w = gl, self.p.properties.get(f"alphaTest.{name}")
        if w and w.split()[0] in ("off", "false"):
            ref = None
        elif w and len(w.split()) == 2:
            ref = float(w.split()[1])
        if ref is None:
            g.glDisable(g.GL_ALPHA_TEST)
        else:
            g.glEnable(g.GL_ALPHA_TEST)
            g.glAlphaFunc(g.GL_GREATER, ref)

    def draw(self, first, count):
        gl.glDrawElements(gl.GL_TRIANGLES, count * 6, gl.GL_UNSIGNED_INT, ctypes.c_void_p(first * 24))

    def seen(self, key):
        """Draw a layer of the terrain: the chunks in front of the camera up to the end of the fog."""
        at, first, count = self.world.chunks[key]
        d = np.maximum(np.maximum(at - self.cam[[0, 2]], self.cam[[0, 2]] - at - CHUNK), 0)
        ok = np.hypot(d[:, 0], d[:, 1]) <= self.values["far"]
        c = np.concatenate([np.stack([at[:, 0] + a * CHUNK, np.full(len(at), y), at[:, 1] + b * CHUNK, np.ones(len(at))], 1)[:, None] for a in (0, 1) for b in (0, 1) for y in (-1, self.world.j["size"][1] + 1)], 1)
        p = c @ (self.values["gbufferProjection"] @ self.view @ translate(*-self.cam)).T
        for k in (0, 1):
            ok &= ~((p[..., k] > p[..., 3]).all(1) | (p[..., k] < -p[..., 3]).all(1))
        ok &= ~(p[..., 3] < 0).all(1)
        first, count = first[ok], count[ok]
        if len(first):
            gl.glMultiDrawElements(gl.GL_TRIANGLES, (count * 6).astype(np.int32), gl.GL_UNSIGNED_INT, (first * 24).astype(np.uint64), len(first))

    # ---- one frame ----
    def frame(self, i, dt, still=False):
        """Render exported frame i; dt = seconds since the last one. Returns nothing, see picture()."""
        g, W = gl, self.world
        f = W.j["frames"][i]
        self.prepare(f, dt)
        av, draws = W.actors(i)
        if len(av):
            g.glBindBuffer(g.GL_ARRAY_BUFFER, self.avbo)
            g.glBufferData(g.GL_ARRAY_BUFFER, av.nbytes, av, g.GL_STREAM_DRAW)
        self.flipbooks(f["t"])
        self.light_matrix()
        g.glEnable(g.GL_DEPTH_TEST)
        g.glDepthFunc(g.GL_LEQUAL)
        if "shadow" in self.prog:
            self.shadows(draws)
        # clear
        for t in self.col:
            self.flip[t] = 0
            if self.clear[t]:
                self.fbo([self.col[t][0]], None, self.dims[t])
                own = self.consts.get(f"colortex{t}ClearColor")
                g.glClearBufferfv(g.GL_COLOR, 0, np.array(own if own else [*self.values["fogColor"], 1] if t == 0 else [1] * 4 if t == 1 else [0] * 4, np.float32))
        self.fbo([], self.depth[0], (self.w, self.h))
        g.glDepthMask(True)
        g.glClearBufferfv(g.GL_DEPTH, 0, np.array([1], np.float32))
        self.sky(f)
        mv, pr = self.view @ translate(*-self.cam), self.values["gbufferProjection"]
        self.matrices(mv, pr)
        g.glEnable(g.GL_CULL_FACE)
        g.glCullFace(g.GL_BACK)
        g.glDepthMask(True)
        g.glBindVertexArray(self.vao)
        for key, stage, ref in (("solid", "TERRAIN_SOLID", None), ("cutout", "TERRAIN_CUTOUT_MIPPED", .5)):
            if W.layers[key][1]:
                self.gbuffer("gbuffers_terrain", stage, ref)
                self.seen(key)
        self.mobs(draws, "solid")
        self.blocks()
        self.copy_depth(1)
        self.copy_depth(2)
        g.glDisable(g.GL_CULL_FACE)
        for q, k in self.before:
            self.fullscreen(q, k, "deferred")
        self.light_matrix()
        self.matrices(mv, pr)
        g.glEnable(g.GL_DEPTH_TEST)
        g.glEnable(g.GL_CULL_FACE)
        self.mobs(draws, "clear")
        if W.layers["water"][1]:
            g.glBindVertexArray(self.vao)
            self.gbuffer("gbuffers_water", "TERRAIN_TRANSLUCENT", .1, True)
            order = np.argsort(-((W.water_at - self.cam) ** 2).sum(1)).astype(np.uint32) + W.layers["water"][0]
            ix = (order[:, None] * 4 + QUAD).ravel()
            g.glBindBuffer(g.GL_ELEMENT_ARRAY_BUFFER, self.wibo)
            g.glBufferData(g.GL_ELEMENT_ARRAY_BUFFER, ix.nbytes, ix, g.GL_STREAM_DRAW)
            g.glDrawElements(g.GL_TRIANGLES, len(ix), g.GL_UNSIGNED_INT, None)
            g.glBindBuffer(g.GL_ELEMENT_ARRAY_BUFFER, self.ibo)
        self.weather(f)
        g.glDisable(g.GL_CULL_FACE)
        for q, k in self.after:
            self.fullscreen(q, k, "composite")
        self.finish()
        for t, s in self.flip.items():  # what was written last is where the next frame starts
            if s:
                g.glCopyImageSubData(self.col[t][1], g.GL_TEXTURE_2D, 0, 0, 0, 0, self.col[t][0], g.GL_TEXTURE_2D, 0, 0, 0, 0, *self.dims[t], 1)
                self.flip[t] = 0
        self.last = {k: self.values[k] for k in ("gbufferModelView", "gbufferProjection", "cameraPosition", "cameraPositionInt", "cameraPositionFract")}
        if e := g.glGetError():
            self.notes.append(f"OpenGL-Fehler {int(e):x}") if f"OpenGL-Fehler {int(e):x}" not in self.notes else None

    def prepare(self, f, dt):
        """Every value the pack may ask for in this frame."""
        W, S, c = self.world, self.spec, f["cam"]
        self.count += 1
        self.elapsed += dt
        self.cam = np.array(c["pos"], float) - W.shift
        self.view = look(c["pos"], c["at"], c.get("roll", 0))
        time_ = f["time"] if "time" in f else S.get("time", .1)
        ticks = (time_ * 24000 + 6000 + (f["t"] * 20 if S.get("run_time", True) else 0)) % 24000
        sky, sun = sun_angle(ticks)
        shadow = sun if sun <= .5 else sun - .5
        far = float(W.j["far"])
        P = perspective(c.get("fov") or 60, self.w / self.h, .05, far * 4)
        pos = np.array(c["pos"], float) + W.center
        snap = float(self.consts.get("shadowIntervalSize", 2.0))
        a = shadow + .75 if shadow < .25 else shadow - .25
        SM = translate(0, 0, -100) @ rotate("x", 90) @ rotate("z", a * -360) @ rotate("x", self.path)
        if snap:
            SM = SM @ translate(*(np.fmod(pos, snap) - snap / 2))
        d = self.shadow_far
        SP = np.diag([1 / d, 1 / d, 2 / (.05 - 256), 1.0])
        SP[2, 3] = -(256 + .05) / (256 - .05)
        inv = np.linalg.inv
        up = self.view[:3, 1]
        turn = self.view @ rotate("y", -90) @ rotate("z", self.path) @ rotate("x", sky * 360)
        sunpos, moonpos = (turn @ [0, 100, 0, 0])[:3], (turn @ [0, -100, 0, 0])[:3]
        rain = float(S.get("rain", 1 if S.get("weather") in ("rain", "thunder") else 0))
        day = min(1, max(0, math.cos(sky * 2 * math.pi) * 2 + .5))
        t = f.get("temperature")
        t = .8 if t is None else t
        k = min(1, max(-1, t / 3))
        import colorsys
        blue = np.array(colorsys.hsv_to_rgb(.62222224 - k * .05, .5 + k * .1, 1)) * day
        fog = np.array([192, 216, 255]) / 255 * [day * .94 + .06, day * .94 + .06, day * .91 + .09]
        prev = self.last or {}
        eye = f["eye"]
        whole = np.floor(pos)
        look_ = -self.view[2, :3]
        dry = 0 if f.get("downfall") else 1
        v = {
            "frameCounter": self.count % 720720, "frameTime": dt, "frameTimeCounter": (S.get("clock", 100.0) + self.elapsed) % 3600, "worldTime": int(ticks), "worldDay": int(S.get("day", 0)), "moonPhase": int(S.get("moon", S.get("day", 0))) % 8, "sunAngle": sun, "shadowAngle": shadow,
            "viewWidth": self.w, "viewHeight": self.h, "aspectRatio": self.w / self.h, "near": .05, "far": far, "fov": c.get("fov") or 60, "atlasSize": (W.atlas.size, W.atlas.size), "screenBrightness": S.get("brightness", .5), "hideGUI": 1, "centerDepthSmooth": .999, "pixelSizeX": 1 / self.w, "pixelSizeY": 1 / self.h,
            "eyeBrightness": (eye[0] * 16, eye[1] * 16), "eyeBrightnessSmooth": (eye[0] * 16, eye[1] * 16), "eyeAltitude": pos[1], "isEyeInWater": f.get("fluid", 0), "rainStrength": rain, "wetness": rain, "thunderStrength": float(S.get("weather") == "thunder"),
            "blindness": 0, "darknessFactor": 0, "darknessLightFactor": 0, "nightVision": 0, "playerMood": 0, "constantMood": 0, "heldItemId": -1, "heldItemId2": -1, "heldBlockLightValue": 0, "heldBlockLightValue2": 0, "currentPlayerHealth": 1, "maxPlayerHealth": 20, "currentPlayerHunger": 1, "maxPlayerHunger": 20, "currentPlayerAir": 1, "maxPlayerAir": 300, "currentPlayerArmor": 0, "maxPlayerArmor": 20,
            "is_sneaking": 0, "is_sprinting": 0, "is_hurt": 0, "is_invisible": 0, "is_burning": 0, "is_on_ground": 1, "firstPersonCamera": 1, "isSpectator": 0, "heavyFog": 0, "logicalHeightLimit": 384, "bedrockLevel": -64, "cloudHeight": 192.0, "heightLimit": 384, "hasCeiling": 0, "hasSkylight": 1, "ambientLight": 0.0,
            "biome": {"cherry_grove": 0}.get(f.get("biome"), 0), "biome_category": 0, "biome_precipitation": 0 if dry else 2 if t < .15 else 1, "rainfall": f.get("downfall") or .4, "temperature": t,
            "cameraPosition": pos, "cameraPositionInt": whole, "cameraPositionFract": pos - whole, "eyePosition": pos, "relativeEyePosition": (0, 0, 0), "playerLookVector": look_, "playerBodyVector": look_, "fogColor": fog, "skyColor": blue, "entityColor": (0, 0, 0, 0), "lightningBoltPosition": (0, 0, 0, 0), "sunPosition": sunpos, "moonPosition": moonpos, "shadowLightPosition": sunpos if sun <= .5 else moonpos, "upPosition": up * 100,
            "fogMode": 9729, "fogStart": far * .9, "fogEnd": far, "fogDensity": 0, "fogShape": 1, "entityId": -1, "blockEntityId": -1, "currentRenderedItemId": -1, "instanceId": 0, "alphaTestRef": .1, "textureMatrix": np.eye(4), "blendFunc": (0, 0, 0, 0), "endFlashIntensityM": 0, "endFlashPosition": (0, 100, 0), "endFlashIntensity": 0,
            "gbufferModelView": self.view, "gbufferModelViewInverse": inv(self.view), "gbufferProjection": P, "gbufferProjectionInverse": inv(P), "shadowModelView": SM, "shadowModelViewInverse": inv(SM), "shadowProjection": SP, "shadowProjectionInverse": inv(SP),
            "gbufferPreviousModelView": prev.get("gbufferModelView", self.view), "gbufferPreviousProjection": prev.get("gbufferProjection", P), "previousCameraPosition": prev.get("cameraPosition", pos), "previousCameraPositionInt": prev.get("cameraPositionInt", whole), "previousCameraPositionFract": prev.get("cameraPositionFract", pos - whole),
        }
        bolt = next((d for d in f["draws"] if d["id"] == "minecraft:lightning_bolt"), None)
        if bolt:
            v["lightningBoltPosition"] = (*(np.array(bolt["pos"]) - np.array(c["pos"])), 1.0)
        self.values = v
        base = {k: x for k, x in v.items()}
        base["cameraPosition"], base["previousCameraPosition"] = [list(map(float, v[k])) for k in ("cameraPosition", "previousCameraPosition")]
        base.update(pi=math.pi, true=True, false=False)
        v.update(self.custom.update(base, dt))
        if self.count == 1:
            self.custom.dt = 1e9  # nothing fades in: the picture shows a world that has been there all along
            v.update(self.custom.update(base, 1e9))
            if "starter" in v:
                v["starter"] = 1.0

    def flipbooks(self, t):
        g, A = gl, self.world.atlas
        for key, (at, frames) in A.moving.items():
            f = self.world.flips[key] or {}
            order = f.get("frames") or range(len(frames))
            order = [x for x in order if isinstance(x, int) and x < len(frames)] or list(range(len(frames)))
            x = t * 20 / (f.get("ticks_per_frame") or 1)
            a, b, k = order[int(x) % len(order)], order[(int(x) + 1) % len(order)], round((x % 1) * 4) / 4 if f.get("blend_frames", True) else 0
            if self.moving.get(key) == (a, b, k):
                continue
            self.moving[key] = (a, b, k)
            g.glActiveTexture(g.GL_TEXTURE0)
            g.glBindTexture(g.GL_TEXTURE_2D, self.atlas)
            for l, p in enumerate(frames[a]):
                if k:
                    p = (p * (1 - k) + frames[b][l] * k).astype(np.uint8)
                g.glTexSubImage2D(g.GL_TEXTURE_2D, l, at[0] >> l, at[1] >> l, p.shape[1], p.shape[0], g.GL_RGBA, g.GL_UNSIGNED_BYTE, np.ascontiguousarray(p))

    def gbuffer(self, name, stage, ref, blend=False, tex=None, kind="atlas", func=None):
        q = self.prog[name]
        self.stage = STAGES.index(stage)
        dims = [self.dims[t] for t in q.targets]
        self.fbo([self.col[t][self.flip[t]] for t in q.targets], self.depth[0], min(dims))
        self.use(q, "gbuffers", tex, kind)
        self.blending(name, blend, q, func)
        self.alpha(name, ref)
        return q

    def skin(self, key, px):
        if key not in self.skins:
            self.skins[key] = self.texture(px)
        return self.skins[key]

    def shadows(self, draws):
        g, q, W, n = gl, self.prog["shadow"], self.world, self.shadow_size
        for v in self.volumes.values():
            if v["clear"]:
                g.glClearTexImage(v["tex"], 0, g.GL_RED_INTEGER if v["whole"] else g.GL_RGBA, g.GL_UNSIGNED_INT if v["whole"] else g.GL_FLOAT, None)
        self.fbo([self.shadow_color[t] for t in q.targets if t < 2], self.shadow_depth[0], (n, n))
        g.glDepthMask(True)
        g.glClearBufferfv(g.GL_DEPTH, 0, np.array([1], np.float32))
        for k in range(len([t for t in q.targets if t < 2])):
            g.glClearBufferfv(g.GL_COLOR, k, np.array([1, 1, 1, 1], np.float32))
        self.matrices(self.values["shadowModelView"] @ translate(*-self.cam), self.values["shadowProjection"])
        g.glDisable(g.GL_CULL_FACE)
        g.glDisable(g.GL_BLEND)
        P = self.p.properties

        def layer(stage, ref, blend=False, tex=None, kind="atlas"):
            self.stage = STAGES.index(stage)
            self.use(q, "shadow", tex, kind)
            self.blending("shadow", blend, q)
            self.alpha("shadow", ref)
        g.glBindVertexArray(self.vao)
        if P.get("shadowTerrain") != "false":
            for key, stage, ref in (("solid", "TERRAIN_SOLID", None), ("cutout", "TERRAIN_CUTOUT_MIPPED", .1)):
                if W.layers[key][1]:
                    layer(stage, ref)
                    self.draw(*W.layers[key])
        if P.get("shadowBlockEntities") != "false":
            for d in W.things:
                layer("BLOCK_ENTITIES", .1, tex=self.skin(*W.bake(d["tex"], d["method"], [1, 1, 1])[:2]), kind="entity")
                self.set("blockEntityId", d["id"])
                self.draw(d["first"], d["count"])
        if P.get("shadowEntities") != "false" and draws:
            g.glBindVertexArray(self.avao)
            for d in draws:
                if d.get("glow") or not d["tex"]:
                    continue
                layer("ENTITIES", .1, tex=self.skin(*W.bake(d["tex"], d["method"], d["color"])[:2]), kind="entity")
                self.set("entityId", d["entity"])
                self.draw(d["first"], d["count"])
            self.set("entityId", -1)
            g.glBindVertexArray(self.vao)
        g.glCopyImageSubData(self.shadow_depth[0], g.GL_TEXTURE_2D, 0, 0, 0, 0, self.shadow_depth[1], g.GL_TEXTURE_2D, 0, 0, 0, 0, n, n, 1)
        if W.layers["water"][1] and P.get("shadowTranslucent") != "false":
            layer("TERRAIN_TRANSLUCENT", .0001)
            self.draw(*W.layers["water"])
        for c, _ in self.shadowcomp:
            self.use(c, "shadowcomp")
            g.glDispatchCompute(*[int(x) for x in (getattr(c, "groups", None) or [1, 1, 1])])
            g.glMemoryBarrier(g.GL_ALL_BARRIER_BITS)
        g.glDisable(g.GL_ALPHA_TEST)

    def sky(self, f):
        """Sky disc and horizon; sun and moon with the pictures of the active packs."""
        g, r = gl, 256.0
        if "gbuffers_skybasic" not in self.prog:
            return
        ring = [(math.cos(a * math.pi / 8) * r, math.sin(a * math.pi / 8) * r) for a in range(17)]
        fog, blue = [(np.clip(self.values[k], 0, 1) * 255).astype(int).tolist() + [255] for k in ("fogColor", "skyColor")]
        P, C = [], []
        for (a, b), (c, d) in zip(ring, ring[1:]):
            P += [[(a, -16, b), (c, -16, d), (c, 16, d), (a, 16, b)], [(0, -16, 0), (c, -16, d), (a, -16, b), (0, -16, 0)], [(0, 16, 0), (a, 16, b), (c, 16, d), (0, 16, 0)]]
            C += [fog, fog, blue]
        P = np.array(P, np.float32)
        v = vertices(P, np.zeros((len(P), 4, 2), np.float32), np.tile(np.float32([0, 1, 0]), (len(P), 1)), np.array(C, np.uint8)[:, None], 240, np.array([-1, -1], np.float32))
        g.glBindBuffer(g.GL_ARRAY_BUFFER, self.sbo)
        g.glBufferData(g.GL_ARRAY_BUFFER, v.nbytes, v, g.GL_STREAM_DRAW)
        g.glBindVertexArray(self.svao)
        self.matrices(self.view, self.values["gbufferProjection"])
        g.glDisable(g.GL_CULL_FACE)
        g.glDepthMask(False)
        g.glEnable(g.GL_DEPTH_CLAMP)
        self.gbuffer("gbuffers_skybasic", "SKY", None)
        self.draw(0, len(P))
        bodies = [(n, s, y, m) for n, s, y, m in (("sun", 30, 100, "SUN"), ("moon", 20, -100, "MOON")) if self.p.properties.get(n) != "false"]
        if bodies and "gbuffers_skytextured" in self.prog:
            turn = self.view @ rotate("y", -90) @ rotate("z", self.path) @ rotate("x", sun_angle((self.values["worldTime"]) % 24000)[0] * 360)
            self.matrices(turn, self.values["gbufferProjection"])
            k = 1 - self.values["rainStrength"]
            for n, s, y, m in bodies:
                tex = "textures/environment/" + ("sun" if n == "sun" else "moon_phases")
                if not self.world.stack.texture(tex):
                    continue
                ph = self.values["moonPhase"]
                u = np.float32([[0, 0], [1, 0], [1, 1], [0, 1]]) if n == "sun" else np.float32([[ph % 4 + 1, ph // 4 + 1], [ph % 4, ph // 4 + 1], [ph % 4, ph // 4], [ph % 4 + 1, ph // 4]]) / [4, 2]
                p = np.float32([[[-s, y, -s], [s, y, -s], [s, y, s], [-s, y, s]]] if n == "sun" else [[[-s, y, s], [s, y, s], [s, y, -s], [-s, y, -s]]])
                v = vertices(p, u.astype(np.float32)[None], np.float32([[0, -1, 0]]), np.array([255, 255, 255, int(255 * k)], np.uint8), 240, np.array([-1, -1], np.float32))
                g.glBufferData(g.GL_ARRAY_BUFFER, v.nbytes, v, g.GL_STREAM_DRAW)
                self.gbuffer("gbuffers_skytextured", m, .0001, True, self.skin(tex, self.world.picture(tex)), "nearest", ("SRC_ALPHA", "ONE", "ONE", "ZERO"))
                self.draw(0, 1)
        g.glDisable(g.GL_DEPTH_CLAMP)
        g.glDepthMask(True)

    def mobs(self, draws, part):
        g, W = gl, self.world
        if not draws:
            return
        g.glBindVertexArray(self.avao)
        g.glDisable(g.GL_CULL_FACE)
        for d in draws:
            clear = d["method"] == "blend"
            if d.get("glow") == "bolt":
                if part == "clear" and "gbuffers_lightning" in self.prog:
                    self.gbuffer("gbuffers_lightning", "ENTITIES", .1, True, self.white, "nearest", ("SRC_ALPHA", "ONE", "SRC_ALPHA", "ONE"))
                    self.set("entityId", d["entity"])
                    self.draw(d["first"], d["count"])
                continue
            if clear != (part == "clear") or not d["tex"]:
                continue
            k, px, eyes = W.bake(d["tex"], d["method"], d["color"])
            self.gbuffer("gbuffers_entities_translucent" if clear and "gbuffers_entities_translucent" in self.prog else "gbuffers_entities", "ENTITIES", .1, clear, self.skin(k, px), "entity")
            o = d.get("overlay")
            self.set("entityId", d["entity"])
            self.set("entityColor", (*o[:3], .3 if o[1] == 0 else o[3]) if o else (0, 0, 0, 0))
            self.draw(d["first"], d["count"])
            if eyes is not None and "gbuffers_spidereyes" in self.prog:
                self.gbuffer("gbuffers_spidereyes", "ENTITIES", .1, True, self.skin((k, "eyes"), eyes), "entity")
                self.set("entityId", d["entity"])
                g.glDepthMask(False)
                self.draw(d["first"], d["count"])
                g.glDepthMask(True)
        for q in (self.prog.get("gbuffers_entities"), self.prog.get("gbuffers_entities_translucent"), self.prog.get("gbuffers_spidereyes")):
            if q:
                g.glUseProgram(q.id)
                self.now = q
                self.set("entityId", -1)
                self.set("entityColor", (0, 0, 0, 0))
        g.glEnable(g.GL_CULL_FACE)
        g.glBindVertexArray(self.vao)

    def blocks(self):
        g, W = gl, self.world
        g.glDisable(g.GL_CULL_FACE)
        for d in W.things:
            k, px, _ = W.bake(d["tex"], d["method"], [1, 1, 1])
            self.gbuffer("gbuffers_block", "BLOCK_ENTITIES", .1, d["method"] == "blend", self.skin(k, px), "entity")
            self.set("blockEntityId", d["id"])
            self.draw(d["first"], d["count"])
        g.glEnable(g.GL_CULL_FACE)

    def weather(self, f):
        """Falling rain or snow in a circle of ten blocks, as the game draws it."""
        g, W, rain = gl, self.world, self.values["rainStrength"]
        if rain <= 0 or "gbuffers_weather" not in self.prog or not W.vertex.size:
            return
        snow = self.values["biome_precipitation"] == 2
        if not f.get("downfall"):
            return
        tex = "textures/environment/" + ("snow" if snow else "rain")
        if tex not in self.falling:
            self.falling[tex] = W.picture(tex) if W.stack.texture(tex) else falling(W.picture("textures/environment/weather"), snow) if W.stack.texture("textures/environment/weather") else None
        if self.falling[tex] is None:
            return
        tops = self.__dict__.setdefault("tops", self._tops())
        cx, cy, cz = np.floor(self.cam).astype(int)
        T, P, U, A = f["t"] * 20 + 1000, [], [], []
        for dz in range(-10, 11):
            for dx in range(-10, 11):
                x, z, r = cx + dx, cz + dz, math.hypot(dx, dz)
                if r > 10 or not (dx or dz):
                    continue
                top = tops[x, z] if 0 <= x < tops.shape[0] and 0 <= z < tops.shape[1] else -999
                lo, hi = max(cy - 10, top), max(cy + 10, top)
                if lo >= hi:
                    continue
                seed = (x * x * 3121 + x * 45238971 ^ z * z * 418711 + z * 13761) & 0x7FFFFFFF
                sx, sz = -dz / r / 2, dx / r / 2
                if snow:
                    v, u = -(T % 512) / 512 + (seed % 97) / 97, (seed % 89) / 89 + T * .01 * ((seed >> 7) % 100 / 50 - 1)
                else:
                    v, u = -((T + seed) % 32) / 32 * (3 + (seed >> 5) % 100 / 100), 0
                a = ((1 - (r / 10) ** 2) * (.3 if snow else .5) + .5) * rain
                P.append([(x + .5 - sx, hi, z + .5 - sz), (x + .5 + sx, hi, z + .5 + sz), (x + .5 + sx, lo, z + .5 + sz), (x + .5 - sx, lo, z + .5 - sz)])
                U.append([(u, lo * .25 + v), (1 + u, lo * .25 + v), (1 + u, hi * .25 + v), (u, hi * .25 + v)])
                A.append([255, 255, 255, int(255 * min(1, a))])
        if not P:
            return
        n = len(P)
        v = vertices(np.float32(P), np.float32(U), np.tile(np.float32([0, 1, 0]), (n, 1)), np.uint8(A)[:, None], np.float32([0, 240]), np.array([-1, -1], np.float32))
        g.glBindBuffer(g.GL_ARRAY_BUFFER, self.sbo)
        g.glBufferData(g.GL_ARRAY_BUFFER, v.nbytes, v, g.GL_STREAM_DRAW)
        g.glBindVertexArray(self.svao)
        g.glDisable(g.GL_CULL_FACE)
        self.gbuffer("gbuffers_weather", "RAIN_SNOW", .0001, True, self.skin(tex, self.falling[tex]), "entity")
        g.glDepthMask(self.p.properties.get("rain.depth") == "true")
        self.draw(0, n)
        g.glDepthMask(True)

    def _tops(self):
        """Highest point of every column that stops the rain."""
        X, _, Z = self.world.j["size"]
        out = np.full((X, Z), -999)
        p = self.world.vertex["pos"]
        q = np.clip(np.floor(p[:, [0, 2]] - 1e-3).astype(int), 0, [X - 1, Z - 1])
        np.maximum.at(out, (q[:, 0], q[:, 1]), np.ceil(p[:, 1] - 1e-3).astype(int))
        return out

    def copy_depth(self, i):
        gl.glCopyImageSubData(self.depth[0], gl.GL_TEXTURE_2D, 0, 0, 0, 0, self.depth[i], gl.GL_TEXTURE_2D, 0, 0, 0, 0, self.w, self.h, 1)

    def fullscreen(self, q, scale, phase, out=None):
        g = gl
        mip = {int(m[1]) for k, v in q.consts.items() if v is True and (m := re.fullmatch(r"colortex(\d+)MipmapEnabled", k))} | {OLD_NAMES[k[:-13]] for k, v in q.consts.items() if v is True and k.endswith("MipmapEnabled") and k[:-13] in OLD_NAMES}
        for t in mip & set(self.col):
            g.glActiveTexture(g.GL_TEXTURE0)
            g.glBindTexture(g.GL_TEXTURE_2D, self.col[t][self.flip[t]])
            g.glGenerateMipmap(g.GL_TEXTURE_2D)
        g.glDisable(g.GL_DEPTH_TEST)
        g.glDisable(g.GL_BLEND)
        g.glDisable(g.GL_ALPHA_TEST)
        if out:
            self.fbo([out], None, (self.w, self.h))
        else:
            dims = min(self.dims[t] for t in q.targets)
            self.fbo([self.col[t][1 - self.flip[t]] for t in q.targets], None, dims)
            if scale != 1:
                g.glViewport(0, 0, int(dims[0] * scale), int(dims[1] * scale))
        self.stage = 0
        self.use(q, phase, mip=mip)
        for u in range(3):
            g.glActiveTexture(g.GL_TEXTURE0 + u)
            g.glMatrixMode(g.GL_TEXTURE)
            g.glLoadIdentity()
        self.matrices(np.eye(4), np.array([[2, 0, 0, -1], [0, 2, 0, -1], [0, 0, 0, 0], [0, 0, 0, 1.0]]))
        g.glBindVertexArray(self.fvao)
        g.glDrawArrays(g.GL_QUADS, 0, 4)
        if not out:
            for t in q.targets:
                self.flip[t] ^= 1

    def finish(self):
        if self.final:
            return self.fullscreen(self.final, 1, "composite", self.out)
        g = gl
        self.fbo([self.out], None, (self.w, self.h))
        r = g.glGenFramebuffers(1)
        g.glBindFramebuffer(g.GL_READ_FRAMEBUFFER, r)
        g.glFramebufferTexture2D(g.GL_READ_FRAMEBUFFER, g.GL_COLOR_ATTACHMENT0, g.GL_TEXTURE_2D, self.col[0][self.flip[0]], 0)
        g.glBlitFramebuffer(0, 0, self.w, self.h, 0, 0, self.w, self.h, g.GL_COLOR_BUFFER_BIT, g.GL_NEAREST)
        g.glDeleteFramebuffers(1, [r])

    def picture(self):
        """The finished frame as RGB array, top row first."""
        g = gl
        self.fbo([self.out], None, (self.w, self.h))
        b = g.glReadPixels(0, 0, self.w, self.h, g.GL_RGB, g.GL_UNSIGNED_BYTE)
        return np.frombuffer(b, np.uint8).reshape(self.h, self.w, 3)[::-1]
