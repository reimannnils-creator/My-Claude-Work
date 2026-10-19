"""Einstellungsbereiche der rechten Seitenleiste."""

from __future__ import annotations

from dataclasses import fields

from PySide6.QtCore import Qt, Signal
from PySide6.QtWidgets import (
    QCheckBox,
    QComboBox,
    QFileDialog,
    QGridLayout,
    QHBoxLayout,
    QLabel,
    QLineEdit,
    QPushButton,
    QScrollArea,
    QSpinBox,
    QStackedWidget,
    QVBoxLayout,
    QWidget,
)

from ..core import models as M
from ..core.compose import ASPECTS, BG_MODES, IMAGE_FITS, BackgroundParams, CropParams
from ..core.imageio import SAVE_FORMATS
from ..core.inpaint import INPAINT_METHODS, InpaintParams
from ..core.pipeline import ExportParams
from ..core.refine import MaskParams
from .icons import icon
from .widgets import ColorButton, Section, SliderSpin, combo, hint, set_combo


class Binder:
    """Verbindet Bedienelemente mit Attributen eines Parameter-Objekts."""

    def __init__(self, params, on_change):
        self.params = params
        self.on_change = on_change
        self.items: dict[str, list[tuple[object, str]]] = {}

    def widget(self, attr: str):
        return self.items[attr][0][0]

    def _register(self, attr: str, w, kind: str) -> None:
        self.items.setdefault(attr, []).append((w, kind))

    def _set(self, attr: str, value) -> None:
        cur = getattr(self.params, attr)
        if isinstance(cur, bool):
            value = bool(value)
        elif isinstance(cur, int):
            value = int(round(value))
        elif isinstance(cur, float):
            value = float(value)
        if value != cur:
            setattr(self.params, attr, value)
            if len(self.items.get(attr, ())) > 1:
                self._load_attr(attr)
            self.on_change(attr)

    def slider(self, attr, label, mn, mx, step=1.0, dec=0, suffix="", tip="") -> SliderSpin:
        w = SliderSpin(label, mn, mx, getattr(self.params, attr), step, dec, suffix, tip)
        w.valueChanged.connect(lambda v, a=attr: self._set(a, v))
        self._register(attr, w, "slider")
        return w

    def check(self, attr, label, tip="") -> QCheckBox:
        w = QCheckBox(label)
        if tip:
            w.setToolTip(tip)
        return self.attach_check(attr, w)

    def attach_check(self, attr, w: QCheckBox) -> QCheckBox:
        w.setChecked(bool(getattr(self.params, attr)))
        w.toggled.connect(lambda v, a=attr: self._set(a, v))
        self._register(attr, w, "check")
        return w

    def combo(self, attr, items: dict, tip="") -> QComboBox:
        w = combo(items, getattr(self.params, attr))
        if tip:
            w.setToolTip(tip)
        w.currentIndexChanged.connect(lambda _i, a=attr, cb=w: self._set(a, cb.currentData()))
        self._register(attr, w, "combo")
        return w

    def color(self, attr, title="Farbe") -> ColorButton:
        w = ColorButton(getattr(self.params, attr), title)
        w.colorChanged.connect(lambda c, a=attr: self._set(a, tuple(c)))
        self._register(attr, w, "color")
        return w

    def _load_attr(self, attr: str) -> None:
        v = getattr(self.params, attr)
        for w, kind in self.items[attr]:
            w.blockSignals(True)
            if kind == "slider":
                w.setValue(v)
            elif kind == "check":
                w.setChecked(bool(v))
            elif kind == "combo":
                set_combo(w, v)
            elif kind == "color":
                w.setColor(v)
            w.blockSignals(False)

    def load(self, params=None) -> None:
        if params is not None:
            self.params = params
        for attr in self.items:
            self._load_attr(attr)

    def set_enabled(self, attr: str, on: bool) -> None:
        for w, _k in self.items[attr]:
            w.setEnabled(on)


def copy_into(dst, src) -> None:
    for f in fields(dst):
        setattr(dst, f.name, getattr(src, f.name))


def _scroll(widget: QWidget) -> QScrollArea:
    sa = QScrollArea()
    sa.setWidgetResizable(True)
    sa.setWidget(widget)
    sa.setHorizontalScrollBarPolicy(Qt.ScrollBarAlwaysOff)
    return sa


def _button_row(*buttons: QPushButton) -> QWidget:
    w = QWidget()
    lay = QHBoxLayout(w)
    lay.setContentsMargins(0, 0, 0, 0)
    for b in buttons:
        lay.addWidget(b)
    return w


class Panel(QWidget):
    changed = Signal(str)

    def __init__(self, params, parent=None):
        super().__init__(parent)
        self.params = params
        self.binder = Binder(params, self.changed.emit)
        self.inner = QWidget()
        self.lay = QVBoxLayout(self.inner)
        self.lay.setContentsMargins(10, 10, 10, 10)
        self.lay.setSpacing(8)
        outer = QVBoxLayout(self)
        outer.setContentsMargins(0, 0, 0, 0)
        outer.addWidget(_scroll(self.inner))

    def finish(self) -> None:
        self.lay.addStretch(1)

    def load(self, params=None) -> None:
        if params is not None:
            copy_into(self.params, params)
        self.binder.load()
        self.update_visibility()

    def update_visibility(self) -> None:
        pass


# --------------------------------------------------------------------------- Freistellen

class SegmentPanel(Panel):
    runRequested = Signal()
    modelChanged = Signal(str)
    ttaChanged = Signal(bool)
    clearMaskRequested = Signal()
    clearBrushRequested = Signal()
    loadMaskRequested = Signal()
    manageModelsRequested = Signal()

    def __init__(self, params: MaskParams, parent=None):
        super().__init__(params, parent)
        b = self.binder

        title = QLabel("KI-Hintergrundentfernung")
        title.setObjectName("title")
        self.lay.addWidget(title)

        self.model_combo = QComboBox()
        self.model_combo.setToolTip("Welches KI-Modell die Maske berechnet")
        self.model_combo.currentIndexChanged.connect(self._model_changed)
        row = QHBoxLayout()
        row.addWidget(self.model_combo, 1)
        mbtn = QPushButton()
        mbtn.setIcon(icon("models"))
        mbtn.setToolTip("Modellverwaltung öffnen")
        mbtn.clicked.connect(self.manageModelsRequested)
        row.addWidget(mbtn)
        self.lay.addLayout(row)
        self.model_info = hint("")
        self.lay.addWidget(self.model_info)

        self.tta = QCheckBox("Doppelte Analyse (gespiegelt) – genauer, halb so schnell")
        self.tta.toggled.connect(self.ttaChanged)
        self.lay.addWidget(self.tta)

        self.run_btn = QPushButton("  Hintergrund entfernen")
        self.run_btn.setObjectName("primary")
        self.run_btn.setIcon(icon("magic"))
        self.run_btn.setToolTip("KI-Freistellung starten (Strg+R)")
        self.run_btn.clicked.connect(self.runRequested)
        self.lay.addWidget(self.run_btn)

        clear_mask = QPushButton("Maske zurücksetzen")
        clear_mask.setToolTip("KI-Maske und Korrekturen verwerfen – das ganze Bild ist wieder sichtbar")
        clear_mask.clicked.connect(self.clearMaskRequested)
        clear_brush = QPushButton("Korrekturen löschen")
        clear_brush.setToolTip("Nur die Pinselkorrekturen (Behalten/Entfernen) verwerfen")
        clear_brush.clicked.connect(self.clearBrushRequested)
        self.lay.addWidget(_button_row(clear_mask, clear_brush))
        load_mask = QPushButton("Maske aus Datei laden …")
        load_mask.clicked.connect(self.loadMaskRequested)
        self.lay.addWidget(load_mask)
        self.lay.addWidget(hint(
            "Korrigieren: Pinsel „Behalten“ (B) und „Entfernen“ (E), rechte Maustaste kehrt um. "
            "Mit der KI-Auswahl (S) lassen sich ganze Objekte per Klick hinzufügen oder abziehen."))

        s = Section("Kanten")
        s.add(b.check("edge_refine", "Kanten am Originalbild verfeinern (Haare, Fell)",
                      "Geführter Filter: passt die Maskenkante an echte Bildkanten an"))
        s.add(b.slider("edge_radius", "Verfeinerungsradius", 1, 60, 1, 0, " px",
                       "Wie weit um die Kante herum verfeinert wird"))
        s.add(b.slider("edge_eps", "Detailtreue (kleiner = feiner)", 0.00001, 0.02, 0.0001, 5, "",
                       "Regularisierung des Filters – kleine Werte folgen feinen Strukturen stärker"))
        self.lay.addWidget(s)

        s = Section("Tonwerte & Deckkraft")
        s.add(b.slider("black_point", "Schwarzpunkt (darunter transparent)", 0, 0.95, 0.01, 2))
        s.add(b.slider("white_point", "Weißpunkt (darüber deckend)", 0.05, 1.0, 0.01, 2))
        s.add(b.slider("gamma", "Gamma (Halbtransparenz anheben/absenken)", 0.2, 5.0, 0.05, 2))
        s.add(b.check("binarize", "Harte Kanten (keine Halbtransparenz)"))
        s.add(b.slider("threshold", "Schwelle für harte Kanten", 0.01, 0.99, 0.01, 2))
        s.add(b.check("invert", "Maske umkehren (Hintergrund behalten)"))
        self.lay.addWidget(s)

        s = Section("Bereinigung", expanded=False)
        s.add(b.slider("remove_islands", "Kleine Inseln entfernen (bis % der Bildfläche)", 0, 10, 0.05, 2, " %"))
        s.add(b.slider("fill_holes", "Kleine Löcher füllen (bis % der Bildfläche)", 0, 10, 0.05, 2, " %"))
        s.add(b.check("keep_largest", "Nur das größte Objekt behalten"))
        s.add(b.slider("smooth_contour", "Kontur glätten", 0, 30, 1, 0, " px"))
        self.lay.addWidget(s)

        s = Section("Form")
        s.add(b.slider("shift", "Kante verschieben (− schrumpfen / + erweitern)", -50, 50, 1, 0, " px"))
        s.add(b.slider("feather", "Weiche Kante", 0, 50, 0.5, 1, " px"))
        self.lay.addWidget(s)

        reset = QPushButton("Maskeneinstellungen zurücksetzen")
        reset.clicked.connect(lambda: (self.load(MaskParams()), self.changed.emit("reset")))
        self.lay.addWidget(reset)
        self.finish()
        self.changed.connect(lambda a: a in ("edge_refine", "binarize", "reset") and self.update_visibility())
        self.update_visibility()

    def update_visibility(self) -> None:
        for a in ("edge_radius", "edge_eps"):
            self.binder.set_enabled(a, self.params.edge_refine)
        self.binder.set_enabled("threshold", self.params.binarize)

    def populate_models(self, current: str) -> None:
        self.model_combo.blockSignals(True)
        self.model_combo.clear()
        for m in M.models_of_kind(M.SEGMENT):
            mark = "✓ " if m.is_installed() else "⬇ "
            self.model_combo.addItem(f"{mark}{m.name}", m.id)
        set_combo(self.model_combo, current)
        self.model_combo.blockSignals(False)
        self._update_info()

    def current_model(self) -> str:
        return self.model_combo.currentData() or "birefnet-general-lite"

    def _model_changed(self, _i: int) -> None:
        self._update_info()
        self.modelChanged.emit(self.current_model())

    def _update_info(self) -> None:
        mid = self.model_combo.currentData()
        if not mid:
            return
        m = M.get_model(mid)
        status = "installiert" if m.is_installed() else f"wird bei Bedarf geladen ({m.size_mb:.0f} MB)"
        self.model_info.setText(f"{m.description}\nGeschwindigkeit: {m.speed} · Qualität: {m.quality} · "
                                f"Lizenz: {m.license} · {status}")


# --------------------------------------------------------------------------- Hintergrund

class BackgroundPanel(Panel):
    def __init__(self, params: BackgroundParams, parent=None):
        super().__init__(params, parent)
        b = self.binder
        title = QLabel("Hintergrund & Effekte")
        title.setObjectName("title")
        self.lay.addWidget(title)

        s = Section("Neuer Hintergrund")
        self.mode = s.add_row("Art:", b.combo("mode", BG_MODES))
        self.stack = QStackedWidget()
        self.pages: dict[str, int] = {}

        def page(name: str, *widgets) -> None:
            w = QWidget()
            lay = QVBoxLayout(w)
            lay.setContentsMargins(0, 0, 0, 0)
            for x in widgets:
                lay.addWidget(x)
            lay.addStretch(1)
            self.pages[name] = self.stack.addWidget(w)

        page("transparent", hint("Der Hintergrund wird durchsichtig (PNG/WebP/TIFF)."))
        page("color", self._labeled("Farbe:", b.color("color", "Hintergrundfarbe")), self._presets())
        page("gradient",
             self._labeled("Farbe 1:", b.color("color", "Verlaufsfarbe 1")),
             self._labeled("Farbe 2:", b.color("color2", "Verlaufsfarbe 2")),
             self._labeled("Typ:", b.combo("gradient_type", {"linear": "Linear", "radial": "Radial"})),
             b.slider("gradient_angle", "Winkel", 0, 360, 1, 0, "°"))
        page("blur", b.slider("blur_radius", "Unschärfe", 1, 150, 1, 0, " px"))
        page("grayscale", hint("Hintergrund schwarz-weiß, Motiv bleibt farbig (Color-Key-Effekt)."))
        page("original", hint("Originalhintergrund bleibt erhalten – nutzbar für Schatten, Kontur "
                              "oder um den Hintergrund abzudunkeln."))
        img_btn = QPushButton("Bild wählen …")
        img_btn.clicked.connect(self._choose_image)
        self.img_label = hint("Kein Bild gewählt")
        page("image", img_btn, self.img_label, self._labeled("Einpassung:", b.combo("image_fit", IMAGE_FITS)))
        s.add(self.stack)
        self.bg_adjust = QWidget()
        la = QVBoxLayout(self.bg_adjust)
        la.setContentsMargins(0, 0, 0, 0)
        la.addWidget(b.slider("bg_brightness", "Hintergrund Helligkeit", -100, 100, 1))
        la.addWidget(b.slider("bg_saturation", "Hintergrund Sättigung", 0, 200, 1, 0, " %"))
        s.add(self.bg_adjust)
        self.lay.addWidget(s)

        s = Section("Motiv")
        s.add(b.check("decontaminate", "Farbsäume an Kanten entfernen (empfohlen)",
                      "Schätzt die echte Motivfarbe in halbtransparenten Bereichen (z. B. Haare)"))
        s.add(b.slider("decontam_radius", "Radius der Farbschätzung (0 = automatisch)", 0, 300, 1, 0, " px"))
        s.add(b.slider("fg_brightness", "Helligkeit", -100, 100, 1))
        s.add(b.slider("fg_contrast", "Kontrast", -100, 100, 1))
        s.add(b.slider("fg_saturation", "Sättigung", -100, 100, 1))
        self.lay.addWidget(s)

        s = Section("Schatten", expanded=False, checkable=True)
        b.attach_check("shadow", s.check)
        s.add(self._labeled("Art:", b.combo("shadow_type", {"drop": "Schlagschatten", "floor": "Bodenschatten"})))
        s.add(self._labeled("Farbe:", b.color("shadow_color", "Schattenfarbe")))
        s.add(b.slider("shadow_opacity", "Deckkraft", 0, 100, 1, 0, " %"))
        s.add(b.slider("shadow_blur", "Weichheit", 0, 200, 1, 0, " px"))
        s.add(b.slider("shadow_x", "Versatz X / Neigung", -300, 300, 1, 0, " px"))
        s.add(b.slider("shadow_y", "Versatz Y", -300, 300, 1, 0, " px"))
        s.add(b.slider("shadow_squash", "Höhe des Bodenschattens", 2, 100, 1, 0, " %"))
        self.lay.addWidget(s)

        s = Section("Kontur (Sticker-Effekt)", expanded=False, checkable=True)
        b.attach_check("outline", s.check)
        s.add(self._labeled("Farbe:", b.color("outline_color", "Konturfarbe")))
        s.add(b.slider("outline_width", "Breite", 1, 150, 1, 0, " px"))
        s.add(b.slider("outline_opacity", "Deckkraft", 0, 100, 1, 0, " %"))
        s.add(b.slider("outline_soft", "Kantenglättung", 0, 20, 1, 0, " px"))
        self.lay.addWidget(s)

        reset = QPushButton("Hintergrund-Einstellungen zurücksetzen")
        reset.clicked.connect(lambda: (self.load(BackgroundParams()), self.changed.emit("reset")))
        self.lay.addWidget(reset)
        self.finish()
        self.changed.connect(lambda a: a in ("mode", "image_path", "gradient_type", "reset")
                             and self.update_visibility())
        self.update_visibility()

    @staticmethod
    def _labeled(text: str, w: QWidget) -> QWidget:
        row = QWidget()
        lay = QHBoxLayout(row)
        lay.setContentsMargins(0, 0, 0, 0)
        lab = QLabel(text)
        lab.setMinimumWidth(70)
        lay.addWidget(lab)
        lay.addWidget(w, 1)
        return row

    def _presets(self) -> QWidget:
        w = QWidget()
        grid = QGridLayout(w)
        grid.setContentsMargins(0, 0, 0, 0)
        grid.setSpacing(4)
        colors = [(255, 255, 255), (0, 0, 0), (242, 242, 242), (128, 128, 128), (220, 40, 50),
                  (0, 120, 215), (0, 170, 90), (255, 200, 0), (255, 140, 180), (90, 60, 160),
                  (0, 177, 64), (0, 71, 187)]
        for i, c in enumerate(colors):
            btn = QPushButton()
            btn.setFixedSize(28, 22)
            btn.setStyleSheet(f"background: rgb{c}; border: 1px solid #555; border-radius: 3px;")
            btn.setToolTip("Grün-/Bluescreen" if c in ((0, 177, 64), (0, 71, 187)) else f"RGB {c}")
            btn.clicked.connect(lambda _c=False, col=c: self._set_color(col))
            grid.addWidget(btn, i // 6, i % 6)
        return w

    def _set_color(self, c) -> None:
        self.params.color = tuple(c)
        self.binder.load()
        self.changed.emit("color")

    def _choose_image(self) -> None:
        path, _ = QFileDialog.getOpenFileName(self, "Hintergrundbild wählen", "",
                                              "Bilder (*.png *.jpg *.jpeg *.webp *.bmp *.tif *.tiff)")
        if path:
            self.params.image_path = path
            self.changed.emit("image_path")

    def update_visibility(self) -> None:
        self.stack.setCurrentIndex(self.pages.get(self.params.mode, 0))
        self.binder.set_enabled("gradient_angle", self.params.gradient_type == "linear")
        self.bg_adjust.setVisible(self.params.mode in ("blur", "grayscale", "original", "image"))
        if self.params.image_path:
            from pathlib import Path

            self.img_label.setText(Path(self.params.image_path).name)
        else:
            self.img_label.setText("Kein Bild gewählt")


# --------------------------------------------------------------------------- Objekte

class ObjectPanel(Panel):
    removeRequested = Signal()
    clearRequested = Signal()

    def __init__(self, params: InpaintParams, parent=None):
        super().__init__(params, parent)
        b = self.binder
        title = QLabel("Objekte entfernen")
        title.setObjectName("title")
        self.lay.addWidget(title)
        self.lay.addWidget(hint(
            "1. Störende Objekte markieren: Objekt-Pinsel (O), Lasso (L), Zauberstab (W) oder "
            "KI-Auswahl (S) mit Ziel „Zum Entfernen markieren“.\n"
            "2. Auf „Markierte Bereiche entfernen“ klicken – die KI füllt die Stellen passend auf.\n"
            "Tipp: Schatten des Objekts mitmarkieren. Rechte Maustaste radiert die Markierung."))

        self.remove_btn = QPushButton("  Markierte Bereiche entfernen")
        self.remove_btn.setObjectName("danger")
        self.remove_btn.setIcon(icon("remove_obj"))
        self.remove_btn.setToolTip("Inpainting starten (Strg+E)")
        self.remove_btn.clicked.connect(self.removeRequested)
        self.lay.addWidget(self.remove_btn)
        clear = QPushButton("Markierung löschen")
        clear.clicked.connect(self.clearRequested)
        self.lay.addWidget(clear)
        self.recompute = QCheckBox("Danach Freistellung neu berechnen")
        self.recompute.setToolTip("Sinnvoll, wenn das entfernte Objekt Teil des freigestellten Motivs war")
        self.lay.addWidget(self.recompute)

        s = Section("Verfahren")
        s.add_row("Methode:", b.combo("method", INPAINT_METHODS))
        self.method_info = hint("")
        s.add(self.method_info)
        self.lay.addWidget(s)

        s = Section("Feineinstellungen")
        s.add(b.slider("grow", "Markierung erweitern", 0, 60, 1, 0, " px",
                       "Fängt Kanten, Säume und Schatten des Objekts mit ab"))
        s.add(b.slider("feather", "Weicher Übergang", 0, 60, 1, 0, " px"))
        s.add(b.slider("context", "Umgebung einbeziehen (× Objektgröße)", 0.2, 4.0, 0.1, 1, "",
                       "Mehr Umgebung = besseres Verständnis der Szene, aber geringere Detailauflösung"))
        s.add(b.slider("min_crop", "Mindestgröße des Ausschnitts", 128, 2048, 32, 0, " px",
                       "Kleine Objekte werden in diesem Ausschnitt in voller Auflösung bearbeitet"))
        s.add(b.check("separate_regions", "Getrennte Bereiche einzeln bearbeiten (schärfer)"))
        s.add(b.slider("classic_radius", "Radius (klassische Verfahren)", 1, 30, 1, 0, " px"))
        self.lay.addWidget(s)

        reset = QPushButton("Einstellungen zurücksetzen")
        reset.clicked.connect(lambda: (self.load(InpaintParams()), self.changed.emit("reset")))
        self.lay.addWidget(reset)
        self.finish()
        self.changed.connect(lambda _a: self.update_visibility())
        self.update_visibility()

    def update_visibility(self) -> None:
        m = self.params.method
        classic = m in ("telea", "ns")
        self.binder.set_enabled("classic_radius", classic)
        for a in ("context", "min_crop", "feather"):
            self.binder.set_enabled(a, not classic)
        if classic:
            self.method_info.setText("Kein Download nötig. Gut für Kratzer, Staub, dünne Linien und kleine Flecken.")
        else:
            info = M.get_model(m)
            st = "installiert" if info.is_installed() else f"Download {info.size_mb:.0f} MB beim ersten Einsatz"
            self.method_info.setText(f"{info.description} ({st})")


# --------------------------------------------------------------------------- Auswahl

SELECTION_TARGETS = {
    "remove": "Zum Entfernen markieren (Objekt löschen)",
    "fg_add": "Zum Vordergrund hinzufügen",
    "fg_sub": "Vom Vordergrund abziehen",
    "fg_set": "Als Vordergrund setzen (nur Auswahl behalten)",
}

SELECTION_ENGINES = {
    "sam-vit-b": "KI: Segment Anything ViT-B (schnell)",
    "sam-vit-l": "KI: Segment Anything ViT-L (genauer)",
    "grabcut": "Klassisch: GrabCut (nur Rechteck, ohne Download)",
}


class SelectionSettings:
    def __init__(self):
        self.target = "remove"
        self.engine = "sam-vit-b"
        self.tolerance = 32
        self.contiguous = True
        self.lasso_feather = 1.0
        self.grow = 0


class SelectionPanel(QWidget):
    changed = Signal(str)
    applyRequested = Signal()
    discardRequested = Signal()
    invertRequested = Signal()

    def __init__(self, s: SelectionSettings, parent=None):
        super().__init__(parent)
        self.s = s
        inner = QWidget()
        lay = QVBoxLayout(inner)
        lay.setContentsMargins(10, 10, 10, 10)
        lay.setSpacing(8)
        outer = QVBoxLayout(self)
        outer.setContentsMargins(0, 0, 0, 0)
        outer.addWidget(_scroll(inner))

        title = QLabel("Auswahl")
        title.setObjectName("title")
        lay.addWidget(title)
        lay.addWidget(hint(
            "KI-Auswahl (S): Linksklick = gehört dazu, Rechtsklick/Alt+Klick = gehört nicht dazu, "
            "Rechteck aufziehen = Objekt im Rahmen. Lasso (L) und Zauberstab (W): Umschalt = hinzufügen, "
            "Alt = abziehen. Enter übernimmt, Esc verwirft."))

        lay.addWidget(QLabel("Was soll mit der Auswahl passieren?"))
        self.target = combo(SELECTION_TARGETS, s.target)
        self.target.currentIndexChanged.connect(lambda _i: self._set("target", self.target.currentData()))
        lay.addWidget(self.target)

        btns = QHBoxLayout()
        self.apply_btn = QPushButton("Übernehmen (Enter)")
        self.apply_btn.setObjectName("primary")
        self.apply_btn.clicked.connect(self.applyRequested)
        self.discard_btn = QPushButton("Verwerfen (Esc)")
        self.discard_btn.clicked.connect(self.discardRequested)
        btns.addWidget(self.apply_btn)
        btns.addWidget(self.discard_btn)
        lay.addLayout(btns)
        inv = QPushButton("Auswahl umkehren")
        inv.clicked.connect(self.invertRequested)
        lay.addWidget(inv)
        self.status = hint("Keine Auswahl.")
        lay.addWidget(self.status)

        sec = Section("KI-Auswahl")
        self.engine = combo(SELECTION_ENGINES, s.engine)
        self.engine.currentIndexChanged.connect(lambda _i: self._set("engine", self.engine.currentData()))
        sec.add(self.engine)
        self.grow = SliderSpin("Auswahl erweitern / schrumpfen", -30, 30, s.grow, 1, 0, " px")
        self.grow.valueChanged.connect(lambda v: self._set("grow", int(v)))
        sec.add(self.grow)
        lay.addWidget(sec)

        sec = Section("Zauberstab")
        self.tol = SliderSpin("Toleranz", 0, 255, s.tolerance, 1, 0)
        self.tol.valueChanged.connect(lambda v: self._set("tolerance", int(v)))
        sec.add(self.tol)
        self.contig = QCheckBox("Nur zusammenhängende Bereiche")
        self.contig.setChecked(s.contiguous)
        self.contig.toggled.connect(lambda v: self._set("contiguous", bool(v)))
        sec.add(self.contig)
        lay.addWidget(sec)

        sec = Section("Lasso")
        self.feather = SliderSpin("Kantenweichheit", 0, 30, s.lasso_feather, 0.5, 1, " px")
        self.feather.valueChanged.connect(lambda v: self._set("lasso_feather", float(v)))
        sec.add(self.feather)
        lay.addWidget(sec)
        lay.addStretch(1)
        self.set_has_selection(False)

    def _set(self, attr, v) -> None:
        setattr(self.s, attr, v)
        self.changed.emit(attr)

    def set_has_selection(self, has: bool, text: str = "") -> None:
        self.apply_btn.setEnabled(has)
        self.discard_btn.setEnabled(has)
        self.status.setText(text or ("Auswahl aktiv." if has else "Keine Auswahl."))

    def load(self) -> None:
        set_combo(self.target, self.s.target)
        set_combo(self.engine, self.s.engine)
        for w, v in ((self.tol, self.s.tolerance), (self.feather, self.s.lasso_feather), (self.grow, self.s.grow)):
            w.setValue(v)
        self.contig.blockSignals(True)
        self.contig.setChecked(self.s.contiguous)
        self.contig.blockSignals(False)


# --------------------------------------------------------------------------- Export

RESIZE_MODES = {
    "none": "Originalgröße",
    "long": "Längste Seite (px)",
    "width": "Breite (px)",
    "height": "Höhe (px)",
    "scale": "Skalierung (%)",
}


class ExportPanel(Panel):
    saveRequested = Signal()
    quickSaveRequested = Signal()
    copyRequested = Signal()
    saveMaskRequested = Signal()

    def __init__(self, export: ExportParams, crop: CropParams, parent=None):
        super().__init__(export, parent)
        self.crop = crop
        self.crop_binder = Binder(crop, lambda a: self.changed.emit("crop_" + a))
        b, cb = self.binder, self.crop_binder

        title = QLabel("Speichern & Export")
        title.setObjectName("title")
        self.lay.addWidget(title)

        save = QPushButton("  Speichern unter …")
        save.setObjectName("primary")
        save.setIcon(icon("save"))
        save.setToolTip("Strg+Umschalt+S")
        save.clicked.connect(self.saveRequested)
        self.lay.addWidget(save)
        quick = QPushButton("Schnell speichern (neben Original)")
        quick.setToolTip("Strg+S – speichert mit Dateinamen-Anhang im Ordner des Originals")
        quick.clicked.connect(self.quickSaveRequested)
        copy = QPushButton("In Zwischenablage")
        copy.setIcon(icon("copy"))
        copy.clicked.connect(self.copyRequested)
        self.lay.addWidget(_button_row(quick, copy))
        mask_btn = QPushButton("Nur Maske speichern …")
        mask_btn.clicked.connect(self.saveMaskRequested)
        self.lay.addWidget(mask_btn)

        s = Section("Dateiformat")
        s.add_row("Format:", b.combo("format", {k: k for k in SAVE_FORMATS}))
        s.add(b.slider("quality", "Qualität (JPEG/WebP, 100 = verlustfrei bei WebP)", 1, 100, 1))
        row = QWidget()
        rl = QHBoxLayout(row)
        rl.setContentsMargins(0, 0, 0, 0)
        rl.addWidget(QLabel("Füllfarbe ohne Transparenz:"))
        rl.addWidget(b.color("fill_color", "Füllfarbe für JPEG/BMP"), 1)
        s.add(row)
        self.suffix = QLineEdit(export.suffix)
        self.suffix.setPlaceholderText("_freigestellt")
        self.suffix.editingFinished.connect(lambda: self.binder._set("suffix", self.suffix.text()))
        s.add_row("Dateinamen-Anhang:", self.suffix)
        s.add(b.check("save_mask", "Maske zusätzlich als Datei speichern"))
        self.lay.addWidget(s)

        s = Section("Auf Motiv zuschneiden", checkable=True)
        cb.attach_check("enabled", s.check)
        s.add_row("Seitenverhältnis:", cb.combo("aspect", ASPECTS))
        s.add(cb.slider("padding", "Rand (% der Motivgröße)", 0, 100, 0.5, 1, " %"))
        s.add(cb.slider("padding_px", "Zusätzlicher Rand", 0, 1000, 1, 0, " px"))
        s.add(cb.check("align_bottom", "Motiv unten ausrichten"))
        s.add(cb.slider("alpha_threshold", "Ab welcher Deckkraft zählt ein Pixel zum Motiv", 1, 254, 1))
        self.lay.addWidget(s)

        s = Section("Größe ändern")
        s.add_row("Modus:", b.combo("resize_mode", RESIZE_MODES))
        self.resize_value = QSpinBox()
        self.resize_value.setRange(1, 20000)
        self.resize_value.setValue(export.resize_value)
        self.resize_value.valueChanged.connect(lambda v: self.binder._set("resize_value", v))
        s.add_row("Wert:", self.resize_value)
        self.lay.addWidget(s)
        self.finish()
        self.changed.connect(lambda _a: self.update_visibility())
        self.update_visibility()

    def load(self, export=None, crop=None) -> None:  # type: ignore[override]
        if export is not None:
            copy_into(self.params, export)
        if crop is not None:
            copy_into(self.crop, crop)
        self.binder.load()
        self.crop_binder.load()
        self.suffix.setText(self.params.suffix)
        self.resize_value.blockSignals(True)
        self.resize_value.setValue(self.params.resize_value)
        self.resize_value.blockSignals(False)
        self.update_visibility()

    def update_visibility(self) -> None:
        self.binder.set_enabled("quality", self.params.format in ("JPEG", "WebP"))
        self.binder.set_enabled("fill_color", self.params.format in ("JPEG", "BMP"))
        self.resize_value.setEnabled(self.params.resize_mode != "none")
        for a in self.crop_binder.items:
            if a != "enabled":
                self.crop_binder.set_enabled(a, self.crop.enabled)
