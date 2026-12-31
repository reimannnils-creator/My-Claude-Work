"""Kleiner Layout-Rechner für Bedrock-JSON-UI (nur was die Containerfenster brauchen).

Liest die originalen ui/*.json aus Mojang/bedrock-samples und liefert für ein
Fenster eine flache Liste zeichenbarer Elemente mit Pixelpositionen.
"""
import glob
import json
import os
import re


def load_json(path):
    """JSON mit //- und /* */-Kommentaren und nachgestellten Kommas lesen."""
    text = open(path, encoding="utf-8-sig").read()
    out, i, n, in_str = [], 0, len(text), False
    while i < n:
        c = text[i]
        if in_str:
            out.append(c)
            if c == "\\":
                out.append(text[i + 1])
                i += 2
                continue
            if c == '"':
                in_str = False
            i += 1
        elif c == '"':
            in_str = True
            out.append(c)
            i += 1
        elif text.startswith("//", i):
            j = text.find("\n", i)
            i = n if j < 0 else j
        elif text.startswith("/*", i):
            i = text.find("*/", i + 2) + 2
        else:
            out.append(c)
            i += 1
    return json.loads(re.sub(r",(\s*[}\]])", r"\1", "".join(out)))


class UI:
    def __init__(self, ui_dir):
        self.spaces = {}
        # globale Variablen ($title_text_color usw.)
        self.globals = load_json(os.path.join(ui_dir, "_global_variables.json"))
        for path in sorted(glob.glob(os.path.join(ui_dir, "*.json"))):
            try:
                data = load_json(path)
            except ValueError:
                continue
            ns = data.get("namespace") if isinstance(data, dict) else None
            if not ns:
                continue
            space = self.spaces.setdefault(ns, {})
            for key, val in data.items():
                if key == "namespace" or not isinstance(val, dict):
                    continue
                name, _, base = key.partition("@")
                space[name] = (base, val)

    def definition(self, ns, name, seen=()):
        """Definition samt Vererbung. Liefert (props, herkunftskette)."""
        if (ns, name) in seen or name not in self.spaces.get(ns, {}):
            return {}, []
        base, val = self.spaces[ns][name]
        props, chain = {}, []
        if base:
            props, chain = self.base(ns, base, seen + ((ns, name),))
        props = dict(props)
        props.update(val)
        props.setdefault("__ns", ns)
        if "controls" in val:
            props["__ns"] = ns
        return props, chain + [ns + "." + name]

    def base(self, ns, ref, seen=()):
        if ref.startswith("$"):
            return {}, []
        if "." in ref:
            bns, bname = ref.split(".", 1)
        else:
            bns, bname = ns, ref
        return self.definition(bns, bname, seen)


# ---------------------------------------------------------------- Ausdrücke
TOKEN = re.compile(r"\s*(\(|\)|=|>|<|\+|-|\*|'[^']*'|[$#]?[A-Za-z_][A-Za-z0-9_|]*|[0-9.]+)")


def evaluate(expr, scope):
    """Sehr kleine Auswertung für 'ignored'/'requires' (not/and/or/=)."""
    if isinstance(expr, bool):
        return expr
    if not isinstance(expr, str):
        return bool(expr)
    toks = TOKEN.findall(expr)
    pos = 0

    def peek():
        return toks[pos] if pos < len(toks) else None

    def take():
        nonlocal pos
        pos += 1
        return toks[pos - 1]

    def atom():
        t = take()
        if t == "(":
            v = either()
            if peek() == ")":
                take()
            return v
        if t == "not":
            return not atom()
        if t.startswith("$"):
            v = scope.get(t, False)
            return evaluate(v, scope) if isinstance(v, str) and v[:1] in "($" else v
        if t.startswith("'"):
            return t[1:-1]
        if t in ("true", "false"):
            return t == "true"
        try:
            return float(t)
        except ValueError:
            return False

    def compare():
        v = atom()
        while peek() == "=":
            take()
            v = v == atom()
        return v

    def both():
        v = compare()
        while peek() == "and":
            take()
            r = compare()
            v = bool(v) and bool(r)
        return v

    def either():
        v = both()
        while peek() == "or":
            take()
            r = both()
            v = bool(v) or bool(r)
        return v

    return either()


ANCHORS = {
    "top_left": (0, 0), "top_middle": (0.5, 0), "top_right": (1, 0),
    "left_middle": (0, 0.5), "center": (0.5, 0.5), "right_middle": (1, 0.5),
    "bottom_left": (0, 1), "bottom_middle": (0.5, 1), "bottom_right": (1, 1),
}
TERM = re.compile(r"([+-])?\s*([0-9.]+)\s*(%cm|%c|%|px)?")


def amount(value, parent, content_sum=0, content_max=0):
    """Größenangabe -> Zahl. None = 'default'."""
    if isinstance(value, (int, float)):
        return float(value)
    if value in (None, "default"):
        return None
    if value == "fill":
        return "fill"
    total = 0.0
    for sign, num, unit in TERM.findall(value):
        v = float(num)
        if unit == "%":
            v = parent * v / 100
        elif unit == "%c":
            v = content_sum * v / 100
        elif unit == "%cm":
            v = content_max * v / 100
        total += -v if sign == "-" else v
    return total


def wrap(text, width, glyph=6):
    """Zeilenumbruch für Labels mit fester Breite (Näherung: 6 Pixel je Zeichen)."""
    lines = []
    for word in text.split(" "):
        if lines and (len(lines[-1]) + 1 + len(word)) * glyph <= width + 1:
            lines[-1] += " " + word
        else:
            lines.append(word)
    return "\n".join(lines)


class Node:
    def __init__(self, ui, name, props, chain, scope):
        self.name, self.chain = name, chain
        self.scope = dict(scope)
        for v in props.get("variables", []) if isinstance(props.get("variables"), list) else []:
            if evaluate(v.get("requires", False), self.scope):
                props = {**props, **{k: x for k, x in v.items() if k != "requires"}}
        for key, val in props.items():
            if key.startswith("$") and not key.endswith("|default"):
                self.scope[key] = self.value(val)
        for key, val in props.items():
            if key.startswith("$") and key.endswith("|default"):
                self.scope.setdefault(key[:-8], self.value(val))
        self.props = props
        self.ns = props.get("__ns")

    def value(self, v, depth=0):
        if isinstance(v, str) and v.startswith("$") and depth < 8:
            if v in self.scope:
                return self.value(self.scope[v], depth + 1)
            return None
        if isinstance(v, list):
            return [self.value(x, depth) for x in v]
        return v

    def get(self, key, default=None):
        v = self.value(self.props.get(key))
        return default if v is None else v

    def type(self):
        return self.get("type", "panel")


class Layout:
    def __init__(self, ui, lang, texture_size, skip=(), custom=None):
        self.ui, self.lang, self.texture_size = ui, lang, texture_size
        self.skip = set(skip)
        self.custom = custom or {}
        self.out = []
        self.order = 0

    # ------------------------------------------------ Kinder auflösen
    def child(self, parent_ns, entry_key, override, scope):
        name, _, base = entry_key.partition("@")
        props, chain = {}, []
        ns = parent_ns
        if base:
            if base.startswith("$"):
                base = scope.get(base) or ""
                base = base.lstrip("@")
            if base:
                props, chain = self.ui.base(parent_ns, base)
        props = dict(props)
        props.update(override)
        if "controls" in override or "__ns" not in props:
            props["__ns"] = ns
        return Node(self.ui, name, props, chain, scope)

    def children(self, node):
        result = []
        controls = node.props.get("controls")
        if isinstance(controls, str):
            controls = node.value(controls)
        for entry in controls or []:
            (key, override), = entry.items()
            c = self.child(node.ns, key, override, node.scope)
            if self.hidden(c):
                continue
            result.append(c)
        return result

    def hidden(self, node):
        if node.name in self.skip:
            return True
        if evaluate(node.props.get("ignored", False), node.scope):
            return True
        vis = node.value(node.props.get("visible", True))
        return vis is False

    # ------------------------------------------------ Größe
    def natural(self, node, pw, ph):
        """Größe eines Elements bei gegebenem Elternmaß."""
        size = node.get("size", ["default", "default"])
        if not isinstance(size, list):
            size = ["default", "default"]
        size = [node.value(s) for s in size]
        t = node.type()
        need_content = any(isinstance(s, str) and "%c" in s for s in size)
        sums, maxs = [0, 0], [0, 0]
        if need_content or (t == "stack_panel"):
            for c in self.children(node):
                cw, ch = self.natural(c, pw, ph)
                for i, v in enumerate((cw, ch)):
                    if v != "fill" and v is not None:
                        sums[i] += v
                        maxs[i] = max(maxs[i], v)
            if t == "stack_panel":
                cross = 1 if node.get("orientation") == "horizontal" else 0
                sums[cross] = maxs[cross]
        result = []
        for i, parent in enumerate((pw, ph)):
            v = amount(size[i], parent, sums[i], maxs[i])
            if v is None:
                if t == "label":
                    v = 10.0 if i == 1 else 0.0
                elif t == "stack_panel" and i == (0 if node.get("orientation") == "horizontal" else 1) and sums[i]:
                    v = float(sums[i])  # Stapel ohne Maß: so lang wie sein Inhalt
                elif t == "grid" and node.get("grid_dimensions"):
                    v = node.get("grid_dimensions")[i] * 18.0
                else:
                    v = float(parent)
            result.append(v)
        mx = node.get("max_size")
        if mx:
            for i, parent in enumerate((pw, ph)):
                m = amount(node.value(mx[i]), parent, sums[i], maxs[i])
                if m is not None and m != "fill" and result[i] != "fill":
                    result[i] = min(result[i], m)
        return result

    def place(self, node, rect, size):
        px, py, pw, ph = rect
        w, h = size
        af = ANCHORS[node.get("anchor_from", "center")]
        at = ANCHORS[node.get("anchor_to", "center")]
        off = node.get("offset", [0, 0])
        ox = amount(node.value(off[0]), pw) or 0
        oy = amount(node.value(off[1]), ph) or 0
        return (px + pw * af[0] - w * at[0] + ox, py + ph * af[1] - h * at[1] + oy, w, h)

    # ------------------------------------------------ Ausgabe
    def emit(self, kind, rect, layer, **extra):
        x, y, w, h = rect
        self.order += 1
        item = {"kind": kind, "x": x, "y": y, "w": w, "h": h, "_l": layer, "_o": self.order}
        item.update({k: v for k, v in extra.items() if v is not None})
        self.out.append(item)
        return item

    def walk(self, node, rect, layer):
        layer = layer + (node.get("layer", 0) or 0)
        t = node.type()
        chain = node.chain

        if node.name in self.custom:
            self.custom[node.name](self, node, rect, layer)
            return
        if "common.container_item" in chain:
            self.slot(node, rect, layer)
            return
        if "common.container_scroll_panel" in chain or "common.scrolling_panel" in chain:
            self.emit("scroll", rect, layer, name=node.name)
            return
        if "common.text_edit_box" in chain or t == "edit_box":
            self.emit("textbox", rect, layer, name=node.name)
            return
        if t == "image":
            self.image(node, rect, layer)
        elif t == "label":
            self.label(node, rect, layer)
            return
        elif t in ("button", "toggle"):
            self.button(node, rect, layer)
            return
        elif t == "custom":
            self.emit("custom", rect, layer, name=node.name, renderer=node.get("renderer"))
            return
        elif t in ("factory", "edit_box", "dropdown", "slider"):
            return
        if t == "grid":
            self.grid(node, rect, layer)
        elif t == "stack_panel":
            self.stack(node, rect, layer)
        else:
            for c in self.children(node):
                self.walk(c, self.place(c, rect, self.fixed(c, rect)), layer)

    def fixed(self, c, rect):
        w, h = self.natural(c, rect[2], rect[3])
        if w == "fill":
            w = rect[2]
        if h == "fill":
            h = rect[3]
        return (w, h)

    def stack(self, node, rect, layer):
        axis = 0 if node.get("orientation") == "horizontal" else 1
        kids = self.children(node)
        sizes = [list(self.natural(c, rect[2], rect[3])) for c in kids]
        used = sum(s[axis] for s in sizes if s[axis] != "fill")
        fills = sum(1 for s in sizes if s[axis] == "fill")
        rest = max(0, rect[2 + axis] - used) / fills if fills else 0
        cross = 1 - axis
        cmax = max([s[cross] for c, s in zip(kids, sizes)
                    if s[cross] != "fill" and not c.get("inherit_max_sibling_height")] or [rect[2 + cross]])
        cursor = rect[axis]
        for c, s in zip(kids, sizes):
            if s[axis] == "fill":
                s[axis] = rest
            if s[cross] == "fill" or (c.get("inherit_max_sibling_height") and cross == 1):
                s[cross] = cmax
            box = list(rect)
            box[axis], box[2 + axis] = cursor, s[axis]
            self.walk(c, self.place(c, box, s), layer)
            cursor += s[axis]

    def grid(self, node, rect, layer):
        x, y, w, h = rect
        dims = node.get("grid_dimensions")
        if not dims:
            return
        cols, rows = dims
        template = node.get("grid_item_template")
        if template:
            tname = template.lstrip("@")
            for r in range(rows):
                for col in range(cols):
                    c = self.child(node.ns, "cell@" + tname, {}, node.scope)
                    # Prozentangaben im Gitterelement beziehen sich auf das ganze Gitter
                    relative = any("%" in str(c.value(v)) for v in (c.get("size") or []))
                    cw, ch = self.fixed(c, (x, y, w, h) if relative else (x, y, 18, 18))
                    self.walk(c, (x + col * cw, y + r * ch, cw, ch), layer)
            return
        cw, ch = w / cols, h / rows
        for c in self.children(node):
            gx, gy = c.get("grid_position", [0, 0])
            cell = (x + gx * cw, y + gy * ch, cw, ch)
            self.walk(c, self.place(c, cell, self.fixed(c, cell)), layer)

    def image(self, node, rect, layer):
        tex = node.get("texture")
        if not isinstance(tex, str) or not tex.startswith("textures/"):
            return
        color = node.get("color")
        uv = node.get("uv")
        self.emit("image", rect, layer, name=node.name, tex=tex,
                  clip=node.get("clip_direction"),
                  alpha=node.get("alpha") if isinstance(node.get("alpha"), (int, float)) else None,
                  color=color if isinstance(color, list) else None,
                  anim=uv if isinstance(uv, str) else None)

    def label(self, node, rect, layer):
        text = node.get("text", "")
        if not isinstance(text, str) or text == "":
            return
        key = text
        text = self.lang.get(text, text)
        align = node.get("text_alignment")
        x, y, w, h = rect
        if not isinstance(align, str):
            ax = ANCHORS[node.get("anchor_to", "center")][0]
            # Ein Label mit fester Breite setzt den Text im Spiel linksbündig
            align = "left" if w else {0: "left", 0.5: "center", 1: "right"}[ax]
        if w:
            text = wrap(text, w)
            x += {"left": 0, "center": w / 2, "right": w}[align]
        color = node.get("color", [1, 1, 1])
        if not isinstance(color, list):
            color = [0.3, 0.3, 0.3]
        self.emit("text", (x, y, 0, 10), layer, name=node.name, text=text, key=key, align=align,
                  color=color, shadow=bool(node.get("shadow", False)),
                  font="rune" if node.get("font_type") == "rune" else None)

    def button(self, node, rect, layer):
        t = node.type()
        ctrls = {c.name: c for c in self.children(node)}
        if t == "toggle":
            ref = node.get("$unchecked_control")
            if ref:
                c = self.child(node.ns, "default@" + ref, {}, node.scope)
                self.walk(c, self.place(c, rect, self.fixed(c, rect)), layer)
            return
        c = ctrls.get("default")
        if c is not None:
            self.walk(c, self.place(c, rect, self.fixed(c, rect)), layer)
        for name, extra in ctrls.items():
            if name not in ("default", "hover", "pressed", "locked"):
                self.walk(extra, self.place(extra, rect, self.fixed(extra, rect)), layer)

    def slot(self, node, rect, layer):
        cell = node.get("$cell_image_size", [18, 18])
        x, y, w, h = rect
        cx, cy = x + (w - cell[0]) / 2, y + (h - cell[1]) / 2
        bg = node.get("$background_images", "common.cell_image_panel")
        tex = "textures/ui/slot_enabled" if bg == "redstone.cell_image" else "textures/ui/cell_image"
        overlays = []
        ref = node.get("$cell_overlay_ref")
        if ref and ref != "common.cell_overlay":
            sub = Layout(self.ui, self.lang, self.texture_size, self.skip)
            c = sub.child(node.ns, "overlay@" + ref, {}, node.scope)
            sub.walk(c, sub.place(c, rect, sub.fixed(c, rect)), 0)
            overlays = sub.out
        self.emit("slot", (cx, cy, cell[0], cell[1]), layer, name=node.name, tex=tex,
                  overlays=[{"tex": o["tex"], "anim": o.get("anim"), "name": o.get("name")}
                            for o in overlays if o["kind"] == "image"] or None)

    # ------------------------------------------------ Einstieg
    def run(self, ref, scope, screen=(0, 0, 640, 360), override=None):
        ns, name = ref.split(".", 1)
        base = {k: v for k, v in self.ui.globals.items() if k.startswith("$")}
        base.update({"$desktop_screen": True, "$pocket_screen": False, "$is_pocket": False})
        base.update(scope)
        props, chain = self.ui.definition(ns, name)
        props = dict(props)
        props.update(override or {})
        node = Node(self.ui, name, props, chain, base)
        self.walk(node, self.place(node, screen, self.fixed(node, screen)), 0)
        self.out.sort(key=lambda e: (e["_l"], e["_o"]))
        return self.out
