"""Hauptfenster: verbindet Arbeitsfläche, Werkzeuge, Einstellungen und KI-Aufgaben."""

from __future__ import annotations

import copy
import io
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from PySide6.QtCore import QByteArray, QMimeData, QPointF, QRectF, QSettings, QSize, Qt, QTimer
from PySide6.QtGui import QAction, QActionGroup, QGuiApplication, QImage, QKeySequence, QShortcut
from PySide6.QtWidgets import (
    QApplication,
    QDockWidget,
    QFileDialog,
    QLabel,
    QMainWindow,
    QMessageBox,
    QProgressBar,
    QSlider,
    QSpinBox,
    QTabWidget,
    QToolBar,
    QToolButton,
)

from .. import APP_NAME, APP_TITLE
from ..core import models as M
from ..core.compose import (
    BackgroundParams,
    CropParams,
    composite,
    crop_rect,
    render_foreground,
    render_under,
)
from ..core.document import Document, apply_overrides
from ..core.imageio import IMAGE_EXTENSIONS, SAVE_FORMATS, is_image_file, load_image, load_mask, save_image, save_mask
from ..core.inpaint import InpaintParams, inpaint
from ..core.paths import set_models_dir
from ..core.pipeline import ExportParams, ProcessSettings, finalize
from ..core.refine import MaskParams
from ..core.sam import SamPredictor
from ..core.segment import predict_alpha
from ..core.selection import grabcut, magic_wand, polygon_mask, stroke
from . import dialogs
from .canvas import VIEW_MODES, Canvas
from .icons import icon
from .panels import (
    BackgroundPanel,
    ExportPanel,
    ObjectPanel,
    SegmentPanel,
    SelectionPanel,
    SelectionSettings,
)
from .theme import apply_theme
from .workers import render_pool, run_task

TOOLS = [
    # id, Name, Icon, Tastenkürzel, Hinweis
    ("pan", "Hand", "hand", "H", "Ansicht verschieben (auch Leertaste halten oder mittlere Maustaste)"),
    ("keep", "Behalten", "keep", "B", "Pinsel: Bereiche sicher zum Motiv hinzufügen · Rechtsklick = Entfernen"),
    ("drop", "Entfernen", "drop", "E", "Pinsel: Bereiche sicher transparent machen · Rechtsklick = Behalten"),
    ("restore", "Wiederherstellen", "restore", "R", "Pinsel: Korrekturen löschen, KI-Maske wiederherstellen"),
    ("obj", "Objekt markieren", "obj", "O", "Pinsel: Bereiche zum Entfernen markieren · Rechtsklick = radieren"),
    ("obj_erase", "Markierung radieren", "eraser", "Shift+O", "Pinsel: Objekt-Markierung wieder entfernen"),
    ("sam", "KI-Auswahl", "sam", "S", "Klick = Objekt wählen, Rechtsklick = ausschließen, Rechteck aufziehen"),
    ("lasso", "Lasso", "lasso", "L", "Freihand-Auswahl · Umschalt = hinzufügen, Alt = abziehen"),
    ("wand", "Zauberstab", "wand", "W", "Farbähnliche Bereiche wählen · Umschalt = hinzufügen, Alt = abziehen"),
]
TOOL_TAB = {"keep": 0, "drop": 0, "restore": 0, "obj": 2, "obj_erase": 2, "sam": 3, "lasso": 3, "wand": 3}
BRUSH_LABELS = {"keep": "Pinsel Behalten", "drop": "Pinsel Entfernen", "restore": "Wiederherstellen",
                "obj": "Objekt markiert", "obj_erase": "Markierung radiert"}


def _u8(a: np.ndarray) -> np.ndarray:
    return np.clip(a * 255.0 + 0.5, 0, 255).astype(np.uint8)


class MainWindow(QMainWindow):
    def __init__(self):
        super().__init__()
        self.qs = QSettings(APP_NAME, APP_NAME)
        self.prefs = self._load_prefs()
        self._apply_runtime_prefs()

        state = self._load_state()
        self.model_id: str = state.model_id
        self.tta: bool = state.tta
        self.mask_params: MaskParams = state.mask
        self.bg_params: BackgroundParams = state.bg
        self.crop_params: CropParams = state.crop
        self.export_params: ExportParams = state.export
        self.inpaint_params = InpaintParams.from_dict(self._json("inpaint"))
        self.sel = SelectionSettings()
        for k, v in (self._json("selection") or {}).items():
            if hasattr(self.sel, k):
                setattr(self.sel, k, type(getattr(self.sel, k))(v))

        self.doc: Document | None = None
        self.selection: np.ndarray | None = None
        self.sam_points: list[tuple[float, float, int]] = []
        self.sam_box: tuple[float, float, float, float] | None = None
        self.predictor: SamPredictor | None = None
        self._sam_key = None
        self._sam_task = None
        self._sam_waiting: list = []
        self._cache: dict | None = None
        self._render_gen = 0
        self._busy = 0
        self._stroke_tool = ""
        self.brush_hardness = 0.8
        self.brush_strength = 1.0

        self.setWindowTitle(APP_TITLE)
        self.setWindowIcon(icon("magic"))
        self.resize(1440, 900)
        self.setAcceptDrops(True)

        self._render_timer = QTimer(self)
        self._render_timer.setSingleShot(True)
        self._render_timer.timeout.connect(self._start_render)

        self._build_ui()
        self._build_actions()
        self._restore_window()
        self._update_actions()
        self.set_tool("pan")

    # ================================================================== Einstellungen
    def _json(self, key: str):
        raw = self.qs.value(key)
        if not raw:
            return None
        try:
            return json.loads(raw)
        except (TypeError, ValueError):
            return None

    def _load_prefs(self) -> dict:
        defaults = {"device": "auto", "threads": 0, "models_dir": "", "history": 40, "canvas_bg": "checker",
                    "theme": "dark", "auto_run": False, "auto_sam": True, "last_dir": "", "last_out": "",
                    "recent": []}
        defaults.update(self._json("prefs") or {})
        return defaults

    def _apply_runtime_prefs(self) -> None:
        set_models_dir(self.prefs.get("models_dir") or None)
        M.configure_runtime(self.prefs.get("device", "auto"), int(self.prefs.get("threads", 0)))

    def _load_state(self) -> ProcessSettings:
        s = ProcessSettings.from_dict(self._json("process"))
        if s.model_id not in M.MODELS_BY_ID or M.get_model(s.model_id).kind != M.SEGMENT:
            s.model_id = ProcessSettings.model_id
        return s

    def current_settings(self) -> ProcessSettings:
        return ProcessSettings(self.model_id, self.tta, copy.copy(self.mask_params), copy.copy(self.bg_params),
                               copy.copy(self.crop_params), copy.copy(self.export_params))

    def _save_state(self) -> None:
        self.qs.setValue("prefs", json.dumps(self.prefs))
        self.qs.setValue("process", json.dumps(self.current_settings().to_dict()))
        self.qs.setValue("inpaint", json.dumps(self.inpaint_params.to_dict()))
        self.qs.setValue("selection", json.dumps(vars(self.sel)))
        self.qs.setValue("geometry", self.saveGeometry())
        self.qs.setValue("windowState", self.saveState())

    def _restore_window(self) -> None:
        g = self.qs.value("geometry")
        if g:
            self.restoreGeometry(g)
        st = self.qs.value("windowState")
        if st:
            self.restoreState(st)

    # ================================================================== Oberfläche
    def _build_ui(self) -> None:
        self.canvas = Canvas(self)
        self.canvas.set_background_style(self.prefs.get("canvas_bg", "checker"))
        self.setCentralWidget(self.canvas)
        c = self.canvas
        c.strokeBegin.connect(self._stroke_begin)
        c.strokeMove.connect(self._stroke_move)
        c.strokeEnd.connect(self._stroke_end)
        c.lassoDone.connect(self._lasso_done)
        c.wandClick.connect(self._wand_click)
        c.samClick.connect(self._sam_click)
        c.samBox.connect(self._sam_box)
        c.cursorInfo.connect(self._cursor_info)
        c.zoomChanged.connect(lambda z: self.zoom_label.setText(f"{z * 100:.0f} %"))
        c.filesDropped.connect(self._files_dropped)
        c.brushResize.connect(lambda d: self._resize_brush(d))
        c.viewModeChanged.connect(self._sync_view_buttons)

        # Rechte Seitenleiste
        self.tabs = QTabWidget()
        self.tabs.setDocumentMode(True)
        self.seg_panel = SegmentPanel(self.mask_params)
        self.seg_panel.populate_models(self.model_id)
        self.seg_panel.tta.setChecked(self.tta)
        self.seg_panel.changed.connect(lambda _a: self.schedule_render())
        self.seg_panel.runRequested.connect(self.run_segmentation)
        self.seg_panel.modelChanged.connect(self._model_changed)
        self.seg_panel.ttaChanged.connect(lambda v: setattr(self, "tta", bool(v)))
        self.seg_panel.clearMaskRequested.connect(self.clear_mask)
        self.seg_panel.clearBrushRequested.connect(self.clear_brush)
        self.seg_panel.loadMaskRequested.connect(self.load_mask_file)
        self.seg_panel.manageModelsRequested.connect(self.show_models)

        self.bg_panel = BackgroundPanel(self.bg_params)
        self.bg_panel.changed.connect(lambda _a: self.schedule_render())
        self.obj_panel = ObjectPanel(self.inpaint_params)
        self.obj_panel.removeRequested.connect(self.remove_objects)
        self.obj_panel.clearRequested.connect(self.clear_obj)
        self.sel_panel = SelectionPanel(self.sel)
        self.sel_panel.applyRequested.connect(self.apply_selection)
        self.sel_panel.discardRequested.connect(self.discard_selection)
        self.sel_panel.invertRequested.connect(self.invert_selection)
        self.sel_panel.changed.connect(self._selection_setting_changed)
        self.exp_panel = ExportPanel(self.export_params, self.crop_params)
        self.exp_panel.changed.connect(self._export_changed)
        self.exp_panel.saveRequested.connect(self.save_as)
        self.exp_panel.quickSaveRequested.connect(self.quick_save)
        self.exp_panel.copyRequested.connect(self.copy_result)
        self.exp_panel.saveMaskRequested.connect(self.save_mask_file)

        self.tabs.addTab(self.seg_panel, icon("magic"), "Freistellen")
        self.tabs.addTab(self.bg_panel, icon("compare"), "Hintergrund")
        self.tabs.addTab(self.obj_panel, icon("remove_obj"), "Objekte")
        self.tabs.addTab(self.sel_panel, icon("sam"), "Auswahl")
        self.tabs.addTab(self.exp_panel, icon("save"), "Export")
        self.tabs.setIconSize(QSize(18, 18))
        dock = QDockWidget("Einstellungen", self)
        dock.setObjectName("settingsDock")
        dock.setFeatures(QDockWidget.DockWidgetMovable | QDockWidget.DockWidgetFloatable)
        dock.setWidget(self.tabs)
        dock.setMinimumWidth(360)
        self.addDockWidget(Qt.RightDockWidgetArea, dock)

        # Statusleiste
        sb = self.statusBar()
        self.progress = QProgressBar()
        self.progress.setMaximumWidth(220)
        self.progress.setTextVisible(False)
        self.progress.setRange(0, 0)
        self.progress.hide()
        self.info_label = QLabel("")
        self.pos_label = QLabel("")
        self.zoom_label = QLabel("100 %")
        self.device_label = QLabel(f"Gerät: {M.active_provider_name()}")
        sb.addPermanentWidget(self.progress)
        sb.addPermanentWidget(self.pos_label)
        sb.addPermanentWidget(self.info_label)
        sb.addPermanentWidget(self.zoom_label)
        sb.addPermanentWidget(self.device_label)

    def _act(self, text: str, slot, shortcut=None, icon_name: str | None = None, tip: str = "") -> QAction:
        a = QAction(text, self)
        if icon_name:
            a.setIcon(icon(icon_name))
        if shortcut:
            if isinstance(shortcut, (list, tuple)):
                a.setShortcuts([QKeySequence(s) for s in shortcut])
            else:
                a.setShortcut(QKeySequence(shortcut))
        if tip:
            a.setStatusTip(tip)
            a.setToolTip(f"{text} ({a.shortcut().toString(QKeySequence.NativeText)})" if shortcut else text)
        a.triggered.connect(slot)
        self.addAction(a)
        return a

    def _build_actions(self) -> None:
        A = self._act
        self.a_open = A("Öffnen …", self.open_dialog, QKeySequence.Open, "open", "Bild öffnen")
        self.a_paste = A("Aus Zwischenablage einfügen", self.paste, QKeySequence.Paste, None,
                         "Bild aus der Zwischenablage öffnen")
        self.a_save = A("Schnell speichern", self.quick_save, QKeySequence.Save, "save",
                        "Neben dem Original mit Dateinamen-Anhang speichern")
        self.a_save_as = A("Speichern unter …", self.save_as, "Ctrl+Shift+S", "save", "Ergebnis speichern")
        self.a_save_mask = A("Maske speichern …", self.save_mask_file)
        self.a_load_mask = A("Maske laden …", self.load_mask_file)
        self.a_copy = A("Ergebnis kopieren", self.copy_result, "Ctrl+Shift+C", "copy",
                        "Ergebnis mit Transparenz in die Zwischenablage")
        self.a_batch = A("Stapelverarbeitung …", self.show_batch, "Ctrl+B", "batch", "Viele Bilder auf einmal")
        self.a_preset_save = A("Voreinstellung speichern …", self.save_preset)
        self.a_preset_load = A("Voreinstellung laden …", self.load_preset)
        self.a_quit = A("Beenden", self.close, QKeySequence.Quit)
        self.a_undo = A("Rückgängig", self.undo, QKeySequence.Undo, "undo", "Letzten Schritt rückgängig machen")
        self.a_redo = A("Wiederholen", self.redo, ["Ctrl+Y", "Ctrl+Shift+Z"], "redo", "Schritt wiederholen")
        self.a_run = A("Hintergrund entfernen (KI)", self.run_segmentation, "Ctrl+R", "magic",
                       "Hintergrund per KI entfernen")
        self.a_remove = A("Markierte Objekte entfernen", self.remove_objects, "Ctrl+E", "remove_obj",
                          "Markierte Bereiche per KI auffüllen")
        self.a_clear_mask = A("Maske zurücksetzen", self.clear_mask)
        self.a_clear_brush = A("Pinselkorrekturen löschen", self.clear_brush)
        self.a_clear_obj = A("Objekt-Markierung löschen", self.clear_obj)
        self.a_revert = A("Zum Original zurückkehren", self.revert_to_original)
        self.a_fit = A("Einpassen", self.canvas.fit, "Ctrl+0", "fit", "Ganzes Bild anzeigen")
        self.a_100 = A("Originalgröße (100 %)", lambda: self.canvas.set_zoom(1.0), "Ctrl+1")
        self.a_zin = A("Vergrößern", lambda: self.canvas.zoom_by(1.25), ["Ctrl++", "Ctrl+="], "zoom_in")
        self.a_zout = A("Verkleinern", lambda: self.canvas.zoom_by(0.8), "Ctrl+-", "zoom_out")
        self.a_models = A("Modellverwaltung …", self.show_models, None, "models")
        self.a_settings = A("Einstellungen …", self.show_settings, QKeySequence.Preferences)
        self.a_guide = A("Kurzanleitung", lambda: dialogs.HelpDialog(self).exec(), "F1")
        self.a_keys = A("Tastenkürzel", lambda: dialogs.HelpDialog(self, True).exec())
        self.a_about = A("Über PixelKlar", lambda: QMessageBox.about(self, "Über", dialogs.about_text()))

        # Ansichtsmodi
        self.view_group = QActionGroup(self)
        self.view_actions: dict[str, QAction] = {}
        for i, (mode, label) in enumerate(VIEW_MODES.items(), 1):
            a = A(label, lambda _c=False, m=mode: self.canvas.set_view_mode(m), str(i), None,
                  f"Ansicht: {label}")
            a.setCheckable(True)
            a.setChecked(mode == "result")
            self.view_group.addAction(a)
            self.view_actions[mode] = a

        # Werkzeuge
        self.tool_group = QActionGroup(self)
        self.tool_actions: dict[str, QAction] = {}
        for tid, name, ic, key, tip in TOOLS:
            a = A(name, lambda _c=False, t=tid: self.set_tool(t), key, ic, tip)
            a.setCheckable(True)
            self.tool_group.addAction(a)
            self.tool_actions[tid] = a

        # Pinselgröße/-härte
        A("Pinsel kleiner", lambda: self._resize_brush(-1), "[")
        A("Pinsel größer", lambda: self._resize_brush(1), "]")
        A("Pinsel weicher", lambda: self._set_hardness(self.brush_hardness - 0.1), "Shift+[")
        A("Pinsel härter", lambda: self._set_hardness(self.brush_hardness + 0.1), "Shift+]")
        for key in (Qt.Key_Return, Qt.Key_Enter):
            sc = QShortcut(QKeySequence(key), self.canvas)
            sc.setContext(Qt.WidgetShortcut)
            sc.activated.connect(self.apply_selection)
        sc = QShortcut(QKeySequence(Qt.Key_Escape), self.canvas)
        sc.setContext(Qt.WidgetShortcut)
        sc.activated.connect(self.discard_selection)

        # Menüs
        mb = self.menuBar()
        m = mb.addMenu("&Datei")
        m.addAction(self.a_open)
        self.recent_menu = m.addMenu("Zuletzt geöffnet")
        self._rebuild_recent()
        m.addAction(self.a_paste)
        m.addSeparator()
        for a in (self.a_save, self.a_save_as, self.a_copy):
            m.addAction(a)
        m.addSeparator()
        m.addAction(self.a_load_mask)
        m.addAction(self.a_save_mask)
        m.addSeparator()
        m.addAction(self.a_batch)
        m.addAction(self.a_preset_save)
        m.addAction(self.a_preset_load)
        m.addSeparator()
        m.addAction(self.a_quit)
        m = mb.addMenu("&Bearbeiten")
        for a in (self.a_undo, self.a_redo):
            m.addAction(a)
        m.addSeparator()
        for a in (self.a_run, self.a_remove):
            m.addAction(a)
        m.addSeparator()
        for a in (self.a_clear_mask, self.a_clear_brush, self.a_clear_obj, self.a_revert):
            m.addAction(a)
        m = mb.addMenu("&Ansicht")
        for a in self.view_actions.values():
            m.addAction(a)
        m.addSeparator()
        for a in (self.a_fit, self.a_100, self.a_zin, self.a_zout):
            m.addAction(a)
        m.addSeparator()
        self.a_show_obj = QAction("Objekt-Markierung anzeigen", self, checkable=True, checked=True)
        self.a_show_obj.toggled.connect(self._toggle_obj_overlay)
        m.addAction(self.a_show_obj)
        m = mb.addMenu("&Werkzeuge")
        for a in self.tool_actions.values():
            m.addAction(a)
        m = mb.addMenu("E&xtras")
        m.addAction(self.a_models)
        m.addAction(self.a_settings)
        m = mb.addMenu("&Hilfe")
        for a in (self.a_guide, self.a_keys, self.a_about):
            m.addAction(a)

        # Obere Werkzeugleiste
        tb = QToolBar("Datei")
        tb.setObjectName("fileToolbar")
        tb.setIconSize(QSize(22, 22))
        tb.setToolButtonStyle(Qt.ToolButtonTextBesideIcon)
        for a in (self.a_open, self.a_save_as):
            tb.addAction(a)
        tb.addSeparator()
        tb.addAction(self.a_undo)
        tb.addAction(self.a_redo)
        tb.addSeparator()
        tb.addAction(self.a_run)
        tb.addAction(self.a_remove)
        tb.addSeparator()
        for a in self.view_actions.values():
            btn = QToolButton()
            btn.setDefaultAction(a)
            btn.setToolButtonStyle(Qt.ToolButtonTextOnly)
            tb.addWidget(btn)
        tb.addSeparator()
        tb.setToolButtonStyle(Qt.ToolButtonIconOnly)
        for a in (self.a_fit, self.a_zin, self.a_zout):
            tb.addAction(a)
        self.addToolBar(Qt.TopToolBarArea, tb)
        self.addToolBarBreak()

        # Pinseloptionen
        ob = QToolBar("Werkzeugoptionen")
        ob.setObjectName("optionsToolbar")
        self.tool_hint = QLabel("")
        self.tool_hint.setMinimumWidth(200)
        ob.addWidget(QLabel(" Pinselgröße "))
        self.size_slider = QSlider(Qt.Horizontal)
        self.size_slider.setRange(1, 500)
        self.size_slider.setFixedWidth(160)
        self.size_spin = QSpinBox()
        self.size_spin.setRange(1, 500)
        self.size_spin.setSuffix(" px")
        self.size_slider.valueChanged.connect(self._set_brush_size)
        self.size_spin.valueChanged.connect(self._set_brush_size)
        ob.addWidget(self.size_slider)
        ob.addWidget(self.size_spin)
        ob.addWidget(QLabel("  Härte "))
        self.hard_spin = QSpinBox()
        self.hard_spin.setRange(0, 100)
        self.hard_spin.setSuffix(" %")
        self.hard_spin.setValue(int(self.brush_hardness * 100))
        self.hard_spin.valueChanged.connect(lambda v: self._set_hardness(v / 100.0))
        ob.addWidget(self.hard_spin)
        ob.addWidget(QLabel("  Stärke "))
        self.strength_spin = QSpinBox()
        self.strength_spin.setRange(1, 100)
        self.strength_spin.setSuffix(" %")
        self.strength_spin.setValue(100)
        self.strength_spin.valueChanged.connect(lambda v: setattr(self, "brush_strength", v / 100.0))
        ob.addWidget(self.strength_spin)
        ob.addSeparator()
        ob.addWidget(self.tool_hint)
        self.addToolBar(Qt.TopToolBarArea, ob)
        self._set_brush_size(30)

        # Werkzeugleiste links
        lt = QToolBar("Werkzeuge")
        lt.setObjectName("toolsToolbar")
        lt.setIconSize(QSize(28, 28))
        lt.setMovable(False)
        for i, a in enumerate(self.tool_actions.values()):
            lt.addAction(a)
            if i in (0, 3, 5):
                lt.addSeparator()
        self.addToolBar(Qt.LeftToolBarArea, lt)

    # ================================================================== Hilfsfunktionen
    def _sync_view_buttons(self, mode: str) -> None:
        a = self.view_actions.get(mode)
        if a:
            a.setChecked(True)

    def _toggle_obj_overlay(self, on: bool) -> None:
        self.canvas.show_obj = on
        self.canvas.update()

    def set_tool(self, tool: str) -> None:
        self.canvas.set_tool(tool)
        a = self.tool_actions.get(tool)
        if a:
            a.setChecked(True)
        hint = next((t[4] for t in TOOLS if t[0] == tool), "")
        self.tool_hint.setText("  " + hint)
        if tool in TOOL_TAB:
            self.tabs.setCurrentIndex(TOOL_TAB[tool])
        if tool == "sam" and self.doc is not None and self.sel.engine != "grabcut":
            self._ensure_sam(None, ask=True)
        if tool in ("obj", "obj_erase") and self.canvas.view_mode == "mask":
            self.canvas.set_view_mode("result")

    def _set_brush_size(self, v: int) -> None:
        v = int(max(1, min(500, v)))
        for w in (self.size_slider, self.size_spin):
            w.blockSignals(True)
            w.setValue(v)
            w.blockSignals(False)
        self.canvas.brush_radius = v
        self.canvas.update()

    def _resize_brush(self, direction: int) -> None:
        r = self.canvas.brush_radius
        step = max(1, int(r * 0.15))
        self._set_brush_size(r + step * direction)

    def _set_hardness(self, h: float) -> None:
        self.brush_hardness = float(np.clip(h, 0.0, 1.0))
        self.hard_spin.blockSignals(True)
        self.hard_spin.setValue(int(round(self.brush_hardness * 100)))
        self.hard_spin.blockSignals(False)

    def status(self, text: str, ms: int = 6000) -> None:
        self.statusBar().showMessage(text, ms)

    def busy(self, text: str | None) -> None:
        if text:
            self._busy += 1
            self.canvas.set_busy(text)
            self.progress.show()
        else:
            self._busy = max(0, self._busy - 1)
            if self._busy == 0:
                self.canvas.set_busy("")
                self.progress.hide()
        enabled = self._busy == 0
        self.seg_panel.run_btn.setEnabled(enabled)
        self.obj_panel.remove_btn.setEnabled(enabled)
        self.a_run.setEnabled(enabled and self.doc is not None)
        self.a_remove.setEnabled(enabled and self.doc is not None)

    def error(self, title: str, msg: str, tb: str = "") -> None:
        box = QMessageBox(QMessageBox.Critical, title, msg, QMessageBox.Ok, self)
        if tb:
            box.setDetailedText(tb)
        box.exec()

    def _update_actions(self) -> None:
        has = self.doc is not None
        for a in (self.a_save, self.a_save_as, self.a_copy, self.a_save_mask, self.a_load_mask, self.a_run,
                  self.a_remove, self.a_clear_mask, self.a_clear_brush, self.a_clear_obj, self.a_revert):
            a.setEnabled(has and (self._busy == 0 or a not in (self.a_run, self.a_remove)))
        self.a_undo.setEnabled(has and self.doc.can_undo())
        self.a_redo.setEnabled(has and self.doc.can_redo())
        self.a_undo.setText(f"Rückgängig: {self.doc.undo_label()}" if has and self.doc.can_undo() else "Rückgängig")
        self.a_redo.setText(f"Wiederholen: {self.doc.redo_label()}" if has and self.doc.can_redo() else "Wiederholen")
        title = APP_TITLE
        if has:
            title = f"{self.doc.name}{' •' if self.doc.dirty else ''} – {APP_NAME}"
        self.setWindowTitle(title)

    def _cursor_info(self, x: int, y: int) -> None:
        if x < 0 or self.doc is None:
            self.pos_label.setText("")
            return
        v = self.canvas.alpha_at(x, y)
        a = f"  Deckkraft {v * 100 // 255} %" if v is not None else ""
        self.pos_label.setText(f"x {x}  y {y}{a}")

    # ================================================================== Öffnen
    def _confirm_discard(self) -> bool:
        if self.doc is None or not self.doc.dirty:
            return True
        ans = QMessageBox.question(self, "Ungespeicherte Änderungen",
                                   f"„{self.doc.name}“ wurde verändert. Änderungen verwerfen?",
                                   QMessageBox.Discard | QMessageBox.Cancel, QMessageBox.Cancel)
        return ans == QMessageBox.Discard

    def open_dialog(self) -> None:
        if not self._confirm_discard():
            return
        pat = " ".join("*" + e for e in IMAGE_EXTENSIONS)
        path, _ = QFileDialog.getOpenFileName(self, "Bild öffnen", self.prefs.get("last_dir", ""),
                                              f"Bilder ({pat});;Alle Dateien (*)")
        if path:
            self.open_path(path, confirm=False)

    def open_path(self, path: str, confirm: bool = True) -> None:
        if confirm and not self._confirm_discard():
            return
        try:
            QApplication.setOverrideCursor(Qt.WaitCursor)
            rgb, alpha = load_image(path)
        except Exception as exc:  # noqa: BLE001
            QApplication.restoreOverrideCursor()
            self.error("Öffnen fehlgeschlagen", f"Die Datei konnte nicht geöffnet werden:\n{path}\n\n{exc}")
            return
        QApplication.restoreOverrideCursor()
        self.prefs["last_dir"] = str(Path(path).parent)
        recent = [p for p in self.prefs.get("recent", []) if p != str(path)]
        self.prefs["recent"] = [str(path)] + recent[:9]
        self._rebuild_recent()
        self.set_document(Document(rgb, alpha, path, int(self.prefs.get("history", 40))))

    def _rebuild_recent(self) -> None:
        self.recent_menu.clear()
        recent = [p for p in self.prefs.get("recent", []) if Path(p).exists()]
        for p in recent:
            a = self.recent_menu.addAction(Path(p).name)
            a.setToolTip(p)
            a.triggered.connect(lambda _c=False, path=p: self.open_path(path))
        self.recent_menu.setEnabled(bool(recent))

    def _files_dropped(self, paths: list) -> None:
        imgs = [p for p in paths if is_image_file(p)]
        dirs = [p for p in paths if Path(p).is_dir()]
        if len(imgs) == 1 and not dirs:
            self.open_path(imgs[0])
        elif imgs or dirs:
            dlg = dialogs.BatchDialog(self.current_settings(), self, self.prefs.get("last_out", ""))
            dlg.add_paths(imgs + dirs)
            dlg.exec()
            self.prefs["last_out"] = dlg.output_dir()

    def dragEnterEvent(self, ev) -> None:  # noqa: N802
        if ev.mimeData().hasUrls():
            ev.acceptProposedAction()

    def dropEvent(self, ev) -> None:  # noqa: N802
        self._files_dropped([u.toLocalFile() for u in ev.mimeData().urls() if u.isLocalFile()])

    def paste(self) -> None:
        cb = QGuiApplication.clipboard()
        md = cb.mimeData()
        if md.hasUrls():
            paths = [u.toLocalFile() for u in md.urls() if u.isLocalFile() and is_image_file(u.toLocalFile())]
            if paths:
                self.open_path(paths[0])
                return
        rgb = alpha = None
        if md.hasFormat("image/png"):
            try:
                with Image.open(io.BytesIO(bytes(md.data("image/png")))) as im:
                    from ..core.imageio import pil_to_rgba_arrays

                    rgb, alpha = pil_to_rgba_arrays(im)
            except Exception:  # noqa: BLE001
                rgb = None
        if rgb is None:
            img = cb.image()
            if img.isNull():
                self.status("Die Zwischenablage enthält kein Bild.")
                return
            img = img.convertToFormat(QImage.Format_RGBA8888)
            w, h = img.width(), img.height()
            arr = np.frombuffer(img.constBits(), np.uint8, count=img.sizeInBytes()).reshape(h, img.bytesPerLine())
            arr = arr[:, :w * 4].reshape(h, w, 4).copy()
            rgb = np.ascontiguousarray(arr[..., :3])
            alpha = arr[..., 3].copy() if arr[..., 3].min() < 255 else None
        if not self._confirm_discard():
            return
        self.set_document(Document(rgb, alpha, None, int(self.prefs.get("history", 40))))
        self.status("Bild aus der Zwischenablage eingefügt.")

    def set_document(self, doc: Document) -> None:
        self.doc = doc
        self._cache = None
        self._render_gen += 1
        self.selection = None
        self.sam_points = []
        self.sam_box = None
        self._sam_key = None
        self.canvas.sam_points = []
        self.canvas.sam_box = None
        self.canvas.set_selection(None)
        self.canvas.reset_result()
        self.canvas.set_original(doc.work)
        self.canvas.set_obj_mask(doc.obj)
        self.canvas.fit()
        self.sel_panel.set_has_selection(False)
        w, h = doc.size
        self.info_label.setText(f"{w} × {h} px")
        self.schedule_render(0)
        self._update_actions()
        if self.prefs.get("auto_run"):
            QTimer.singleShot(50, self.run_segmentation)
        elif self.prefs.get("auto_sam", True) and self.sel.engine in M.MODELS_BY_ID \
                and M.get_model(self.sel.engine).is_installed():
            QTimer.singleShot(200, lambda: self._ensure_sam(None, ask=False, quiet=True))

    # ================================================================== Rendering
    def schedule_render(self, delay: int = 30) -> None:
        if self.doc is not None:
            self._render_timer.start(delay)

    def _start_render(self) -> None:
        doc = self.doc
        if doc is None:
            return
        self._render_gen += 1
        gen = self._render_gen
        mp = copy.copy(self.mask_params)
        bp = copy.copy(self.bg_params)
        keep, drop, work = doc.keep, doc.drop, doc.work
        if self._busy == 0 and self._cache is None:
            self.canvas.set_busy("Vorschau wird berechnet …")

        def job(task):
            if gen != self._render_gen:
                return None
            refined = doc.refined(mp)
            alpha = apply_overrides(refined, keep, drop)
            if gen != self._render_gen:
                return None
            under_rgb, under_a = render_under(work, alpha, bp)
            fg = render_foreground(work, alpha, bp)
            rgba = composite(fg, alpha, under_rgb, under_a)
            return {"gen": gen, "doc": doc, "refined": refined, "fg": fg, "under_rgb": under_rgb,
                    "under_a": under_a, "alpha_u8": _u8(alpha), "rgba": rgba}

        run_task(job, self._render_done, self._render_failed, pool=render_pool())

    def _render_done(self, res) -> None:
        if res is None or res["gen"] != self._render_gen or res["doc"] is not self.doc:
            return
        self._cache = res
        if self._busy == 0:
            self.canvas.set_busy("")
        self.canvas.set_result(res["rgba"], res["alpha_u8"])
        self._update_crop_overlay()

    def _render_failed(self, msg: str, tb: str) -> None:
        if self._busy == 0:
            self.canvas.set_busy("")
        self.status(f"Vorschau fehlgeschlagen: {msg}")
        print(tb)

    def _update_crop_overlay(self) -> None:
        if self.doc is None or self._cache is None or not self.crop_params.enabled:
            self.canvas.crop_rect = None
        else:
            x0, y0, x1, y1 = crop_rect(self._cache["alpha_u8"], self.crop_params, self.doc.size)
            self.canvas.crop_rect = QRectF(x0, y0, x1 - x0, y1 - y0)
        self.canvas.update()

    def _export_changed(self, attr: str) -> None:
        if attr.startswith("crop_"):
            self._update_crop_overlay()

    def _update_region(self, rect) -> None:
        c = self._cache
        doc = self.doc
        if c is None or doc is None or c["doc"] is not doc or c["refined"].shape != doc.shape:
            return
        x0, y0, x1, y1 = rect
        alpha = apply_overrides(c["refined"], doc.keep, doc.drop, rect)
        rgba = composite(c["fg"][y0:y1, x0:x1], alpha, c["under_rgb"][y0:y1, x0:x1], c["under_a"][y0:y1, x0:x1])
        self.canvas.update_result_region(x0, y0, rgba, _u8(alpha))

    # ================================================================== Pinsel
    def _stroke_begin(self, tool: str, _pos: QPointF) -> None:
        if self.doc is None:
            return
        layers = ("obj",) if tool in ("obj", "obj_erase") else ("keep", "drop")
        self.doc.begin(BRUSH_LABELS.get(tool, "Pinsel"), *layers)
        self._stroke_tool = tool
        if tool in ("keep", "drop", "restore") and self.canvas.view_mode == "original":
            self.canvas.set_view_mode("result")

    def _stroke_move(self, p0: QPointF, p1: QPointF) -> None:
        doc = self.doc
        if doc is None or not self._stroke_tool:
            return
        a, b = (p0.x(), p0.y()), (p1.x(), p1.y())
        r, h, s = self.canvas.brush_radius, self.brush_hardness, self.brush_strength
        t = self._stroke_tool
        rect = None
        if t == "keep":
            rect = stroke(doc.keep, a, b, r, h, s)
            stroke(doc.drop, a, b, r, h, s, erase=True)
        elif t == "drop":
            rect = stroke(doc.drop, a, b, r, h, s)
            stroke(doc.keep, a, b, r, h, s, erase=True)
        elif t == "restore":
            rect = stroke(doc.keep, a, b, r, h, s, erase=True)
            stroke(doc.drop, a, b, r, h, s, erase=True)
        elif t == "obj":
            rect = stroke(doc.obj, a, b, r, h, s)
        elif t == "obj_erase":
            rect = stroke(doc.obj, a, b, r, h, s, erase=True)
        if rect is None:
            return
        if t in ("obj", "obj_erase"):
            self.canvas.set_obj_mask(doc.obj, rect)
        else:
            self._update_region(rect)

    def _stroke_end(self) -> None:
        t = self._stroke_tool
        self._stroke_tool = ""
        if t in ("keep", "drop", "restore"):
            self.schedule_render(10)
        self._update_actions()

    # ================================================================== Auswahl
    def _postprocess_selection(self, m: np.ndarray) -> np.ndarray:
        g = int(self.sel.grow)
        if g:
            k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * abs(g) + 1,) * 2)
            m = cv2.dilate(m, k) if g > 0 else cv2.erode(m, k)
        return m

    def _combine(self, new: np.ndarray, mods) -> np.ndarray:
        cur = self.selection
        if cur is not None and mods & Qt.ShiftModifier:
            return np.maximum(cur, new)
        if cur is not None and mods & Qt.AltModifier:
            return np.minimum(cur, 255 - new)
        return new

    def _set_selection(self, m: np.ndarray | None, text: str = "") -> None:
        if m is not None and not m.any():
            m = None
        self.selection = m
        self.canvas.set_selection(m)
        if m is None:
            self.sel_panel.set_has_selection(False, text)
        else:
            pct = np.count_nonzero(m > 127) * 100.0 / m.size
            target = self.sel_panel.target.currentText()
            self.sel_panel.set_has_selection(True, text or f"Auswahl: {pct:.1f} % des Bildes. Enter → {target}")
            self.status(f"Auswahl bereit – Enter: {target}, Esc: verwerfen", 8000)

    def _lasso_done(self, pts: list, mods) -> None:
        if self.doc is None:
            return
        m = polygon_mask(self.doc.shape, pts, float(self.sel.lasso_feather))
        self._clear_sam_prompts()
        self._set_selection(self._combine(self._postprocess_selection(m), mods))

    def _wand_click(self, x: float, y: float, mods) -> None:
        if self.doc is None:
            return
        m = magic_wand(self.doc.work, int(x), int(y), int(self.sel.tolerance), bool(self.sel.contiguous))
        self._clear_sam_prompts()
        self._set_selection(self._combine(self._postprocess_selection(m), mods))

    def _clear_sam_prompts(self) -> None:
        self.sam_points = []
        self.sam_box = None
        self.canvas.sam_points = []
        self.canvas.sam_box = None

    def _selection_setting_changed(self, attr: str) -> None:
        if attr == "engine":
            self._sam_key = None
            self.predictor = None
            if self.canvas.tool == "sam" and self.doc is not None and self.sel.engine != "grabcut":
                self._ensure_sam(None, ask=True)
        elif attr == "grow" and (self.sam_points or self.sam_box):
            self._sam_predict()
        elif attr == "target" and self.selection is not None:
            self._set_selection(self.selection)

    def _ensure_sam(self, then, ask: bool = True, quiet: bool = False) -> None:
        """Bereitet die KI-Auswahl vor (Modell laden + Bild-Embedding) und ruft dann `then` auf."""
        doc = self.doc
        engine = self.sel.engine
        if doc is None or engine == "grabcut":
            return
        model = M.get_model(engine)
        if not model.is_installed():
            if not ask or not dialogs.ensure_models(self, [engine]):
                return
        key = (id(doc), doc.work_revision, engine)
        if self._sam_key == key and self.predictor is not None:
            if then:
                then()
            return
        if then:
            self._sam_waiting.append(then)
        if self._sam_task is not None and getattr(self._sam_task, "key", None) == key:
            return
        work = doc.work
        if not quiet:
            self.busy("KI analysiert das Bild für die Auswahl …")

        def job(task):
            # Immer ein neues Objekt: der bisherige Prädiktor bleibt bis zum Ende nutzbar
            # (die ONNX-Sitzungen selbst sind zwischengespeichert, das kostet nichts).
            pred = SamPredictor(model)
            pred.set_image(work, key)
            return key, pred

        def done(res):
            k, pred = res
            if not quiet:
                self.busy(None)
            self._sam_task = None
            if self.doc is None or k != (id(self.doc), self.doc.work_revision, self.sel.engine):
                self._sam_waiting.clear()
                return
            self.predictor = pred
            self._sam_key = k
            waiting, self._sam_waiting = self._sam_waiting, []
            for fn in waiting:
                fn()
            if not quiet:
                self.status("KI-Auswahl bereit: Objekt anklicken oder Rechteck aufziehen.")

        def failed(msg, tb):
            if not quiet:
                self.busy(None)
            self._sam_task = None
            self._sam_waiting.clear()
            if not quiet:
                self.error("KI-Auswahl", f"Die KI-Auswahl konnte nicht vorbereitet werden:\n{msg}", tb)

        self._sam_task = run_task(job, done, failed)
        self._sam_task.key = key

    def _sam_click(self, x: float, y: float, label: int) -> None:
        if self.doc is None:
            return
        if self.sel.engine == "grabcut":
            self.status("GrabCut: Bitte ein Rechteck um das Objekt aufziehen.")
            return
        h, w = self.doc.shape
        if not (0 <= x < w and 0 <= y < h):
            return
        if not self.sam_points and not self.sam_box and label == 1:
            # Neue Auswahl beginnen (vorherige Lasso/Zauberstab-Auswahl ersetzen)
            self.selection = None
        self.sam_points.append((x, y, label))
        self.canvas.sam_points = list(self.sam_points)
        self.canvas.update()
        self._ensure_sam(self._sam_predict)

    def _sam_box(self, rect: QRectF) -> None:
        if self.doc is None:
            return
        box = (rect.left(), rect.top(), rect.right(), rect.bottom())
        if self.sel.engine == "grabcut":
            self._run_grabcut(box)
            return
        self.sam_box = box
        self.canvas.sam_box = QRectF(rect)
        self.canvas.update()
        self._ensure_sam(self._sam_predict)

    def _sam_predict(self) -> None:
        if self.predictor is None or self.doc is None or (not self.sam_points and not self.sam_box):
            return
        try:
            prob = self.predictor.predict(self.sam_points, self.sam_box)
        except Exception as exc:  # noqa: BLE001
            self.error("KI-Auswahl", f"Auswahl fehlgeschlagen: {exc}")
            return
        m = self._postprocess_selection(_u8(prob))
        n_pos = sum(1 for p in self.sam_points if p[2])
        n_neg = len(self.sam_points) - n_pos
        info = f"{n_pos} Plus-, {n_neg} Minuspunkte{', Rechteck' if self.sam_box else ''}."
        self._set_selection(m)
        if self.selection is not None:
            pct = np.count_nonzero(self.selection > 127) * 100.0 / self.selection.size
            self.sel_panel.set_has_selection(True, f"{info} Auswahl: {pct:.1f} % des Bildes.\n"
                                                   f"Enter → {self.sel_panel.target.currentText()}")
        else:
            self.sel_panel.set_has_selection(False, f"{info} Nichts erkannt – anders klicken oder Rechteck ziehen.")

    def _run_grabcut(self, box) -> None:
        work = self.doc.work
        self.busy("GrabCut berechnet die Auswahl …")

        def job(_t):
            return grabcut(work, tuple(int(v) for v in box))

        def done(m):
            self.busy(None)
            self._set_selection(self._postprocess_selection(m))

        def failed(msg, tb):
            self.busy(None)
            self.error("GrabCut", msg, tb)

        run_task(job, done, failed)

    def apply_selection(self) -> None:
        doc, sel = self.doc, self.selection
        if doc is None or sel is None:
            return
        target = self.sel.target
        if target == "remove":
            doc.begin("Objekt markiert", "obj")
            np.maximum(doc.obj, sel, out=doc.obj)
            self.canvas.set_obj_mask(doc.obj)
            self.status("Zum Entfernen markiert. Weitere Objekte markieren oder Strg+E zum Entfernen.")
        elif target == "fg_add":
            doc.begin("Zum Vordergrund hinzugefügt", "keep", "drop")
            np.maximum(doc.keep, sel, out=doc.keep)
            np.minimum(doc.drop, 255 - sel, out=doc.drop)
        elif target == "fg_sub":
            doc.begin("Vom Vordergrund abgezogen", "keep", "drop")
            np.maximum(doc.drop, sel, out=doc.drop)
            np.minimum(doc.keep, 255 - sel, out=doc.keep)
        elif target == "fg_set":
            doc.begin("Auswahl als Vordergrund", "keep", "drop")
            doc.raw = sel.astype(np.float32) / 255.0
            doc.keep[:] = 0
            doc.drop[:] = 0
            doc.clear_cache()
        self.discard_selection()
        if target != "remove":
            self.schedule_render(0)
        self._update_actions()

    def discard_selection(self) -> None:
        had = self.selection is not None or bool(self.sam_points) or self.sam_box is not None
        self._clear_sam_prompts()
        self._set_selection(None)
        if had:
            self.statusBar().clearMessage()
        self.canvas.update()

    def invert_selection(self) -> None:
        if self.selection is not None:
            self._clear_sam_prompts()
            self._set_selection(255 - self.selection)

    # ================================================================== KI-Freistellung
    def _model_changed(self, mid: str) -> None:
        self.model_id = mid

    def run_segmentation(self) -> None:
        doc = self.doc
        if doc is None or self._busy:
            return
        mid = self.seg_panel.current_model()
        self.model_id = mid
        if not dialogs.ensure_models(self, [mid]):
            return
        self.seg_panel.populate_models(mid)
        model = M.get_model(mid)
        work, tta = doc.work, self.tta
        self.busy(f"KI stellt frei ({model.name}) …")

        def job(_t):
            return predict_alpha(work, model, tta=tta)

        def done(raw):
            self.busy(None)
            if self.doc is not doc:
                return
            doc.set_raw(raw, f"KI-Freistellung ({model.name})", mid)
            if self.canvas.view_mode == "original":
                self.canvas.set_view_mode("result")
            self.schedule_render(0)
            self._update_actions()
            self.status("Freistellung fertig. Kanten im Reiter „Freistellen“ feinjustieren oder mit dem "
                        "Pinsel korrigieren.", 10000)

        def failed(msg, tb):
            self.busy(None)
            self.error("Freistellen fehlgeschlagen", f"Die KI-Freistellung ist fehlgeschlagen:\n{msg}\n\n"
                       "Tipp: Bei Speichermangel ein kleineres Modell wählen.", tb)

        run_task(job, done, failed)

    def clear_mask(self) -> None:
        doc = self.doc
        if doc is None:
            return
        doc.begin("Maske zurückgesetzt", "keep", "drop")
        doc.raw = None
        doc.keep[:] = 0
        doc.drop[:] = 0
        doc.clear_cache()
        self.schedule_render(0)
        self._update_actions()

    def clear_brush(self) -> None:
        doc = self.doc
        if doc is None or (not doc.keep.any() and not doc.drop.any()):
            return
        doc.begin("Korrekturen gelöscht", "keep", "drop")
        doc.keep[:] = 0
        doc.drop[:] = 0
        self.schedule_render(0)
        self._update_actions()

    def load_mask_file(self) -> None:
        if self.doc is None:
            return
        path, _ = QFileDialog.getOpenFileName(self, "Maske laden", self.prefs.get("last_dir", ""),
                                              "Bilder (*.png *.jpg *.jpeg *.webp *.bmp *.tif *.tiff)")
        if not path:
            return
        try:
            m = load_mask(path, self.doc.size)
        except Exception as exc:  # noqa: BLE001
            self.error("Maske laden", str(exc))
            return
        self.doc.set_raw(m.astype(np.float32) / 255.0, "Maske geladen")
        self.schedule_render(0)
        self._update_actions()

    # ================================================================== Objektentfernung
    def clear_obj(self) -> None:
        doc = self.doc
        if doc is None or not doc.obj.any():
            return
        doc.begin("Markierung gelöscht", "obj")
        doc.obj[:] = 0
        self.canvas.set_obj_mask(doc.obj)
        self._update_actions()

    def remove_objects(self) -> None:
        doc = self.doc
        if doc is None or self._busy:
            return
        if self.selection is not None and self.sel.target == "remove":
            self.apply_selection()
        if not doc.obj.any():
            QMessageBox.information(self, "Objekte entfernen",
                                    "Bitte zuerst die zu entfernenden Bereiche markieren – mit dem "
                                    "Objekt-Pinsel (O) oder der KI-Auswahl (S).")
            self.set_tool("obj")
            return
        p = copy.copy(self.inpaint_params)
        if p.method in M.MODELS_BY_ID and not dialogs.ensure_models(self, [p.method]):
            return
        self.obj_panel.update_visibility()
        work, obj = doc.work, doc.obj
        self.busy("Objekte werden entfernt …")

        def job(task):
            return inpaint(work, obj, p, lambda d, t: task.report(d, t, ""))

        def progress(d, t, _txt):
            self.canvas.set_busy(f"Objekte werden entfernt … ({d}/{t})")

        def done(result):
            self.busy(None)
            if self.doc is not doc:
                return
            doc.begin("Objekte entfernt")
            doc.work = result
            doc.obj = np.zeros_like(doc.obj)
            doc.touch(work_changed=True)
            doc.clear_cache()
            self._sam_key = None
            self.canvas.set_original(doc.work)
            self.canvas.set_obj_mask(doc.obj)
            self.schedule_render(0)
            self._update_actions()
            self.status("Objekte entfernt. Rückgängig mit Strg+Z.")
            if self.obj_panel.recompute.isChecked() and doc.raw is not None:
                QTimer.singleShot(0, self.run_segmentation)

        def failed(msg, tb):
            self.busy(None)
            self.error("Objekte entfernen", f"Das Entfernen ist fehlgeschlagen:\n{msg}", tb)

        run_task(job, done, failed, progress)

    def revert_to_original(self) -> None:
        doc = self.doc
        if doc is None:
            return
        if QMessageBox.question(self, "Zum Original", "Alle Änderungen (Maske, Korrekturen, entfernte Objekte) "
                                "verwerfen? Dies kann rückgängig gemacht werden.") != QMessageBox.Yes:
            return
        doc.begin("Zum Original zurückgekehrt", "keep", "drop", "obj")
        doc.work = doc.original
        doc.raw = doc.input_alpha.astype(np.float32) / 255.0 if doc.input_alpha is not None else None
        doc.keep[:] = 0
        doc.drop[:] = 0
        doc.obj[:] = 0
        doc.touch(work_changed=True)
        doc.clear_cache()
        self._after_history_change()

    # ================================================================== Verlauf
    def undo(self) -> None:
        if self.doc is not None and self.doc.undo() is not None:
            self._after_history_change()

    def redo(self) -> None:
        if self.doc is not None and self.doc.redo() is not None:
            self._after_history_change()

    def _after_history_change(self) -> None:
        doc = self.doc
        self.canvas.set_original(doc.work)
        self.canvas.set_obj_mask(doc.obj)
        self.discard_selection()
        self._cache = None if self._cache is None or self._cache["refined"].shape != doc.shape else self._cache
        self.schedule_render(0)
        self._update_actions()

    # ================================================================== Speichern
    def _final_output(self):
        doc = self.doc
        QApplication.setOverrideCursor(Qt.WaitCursor)
        try:
            alpha = doc.final_alpha(self.mask_params)
            return finalize(doc.work, alpha, self.bg_params, self.crop_params, self.export_params)
        finally:
            QApplication.restoreOverrideCursor()

    def _default_name(self) -> str:
        stem = self.doc.path.stem if self.doc and self.doc.path else "bild"
        return f"{stem}{self.export_params.suffix}{SAVE_FORMATS.get(self.export_params.format, '.png')}"

    def save_as(self) -> None:
        if self.doc is None:
            return
        filters = {"PNG": "PNG (*.png)", "WebP": "WebP (*.webp)", "TIFF": "TIFF (*.tif *.tiff)",
                   "JPEG": "JPEG (*.jpg *.jpeg)", "BMP": "BMP (*.bmp)"}
        start_dir = self.prefs.get("last_save_dir") or (str(self.doc.path.parent) if self.doc.path else "")
        path, flt = QFileDialog.getSaveFileName(
            self, "Ergebnis speichern", str(Path(start_dir) / self._default_name()),
            ";;".join(filters.values()), filters.get(self.export_params.format, filters["PNG"]))
        if not path:
            return
        fmt = next((k for k, v in filters.items() if v == flt), self.export_params.format)
        ext = Path(path).suffix.lower()
        by_ext = {".png": "PNG", ".webp": "WebP", ".tif": "TIFF", ".tiff": "TIFF", ".jpg": "JPEG",
                  ".jpeg": "JPEG", ".bmp": "BMP"}
        if ext in by_ext:
            fmt = by_ext[ext]
        else:
            path += SAVE_FORMATS[fmt]
        self._write(Path(path), fmt)
        self.prefs["last_save_dir"] = str(Path(path).parent)

    def quick_save(self) -> None:
        if self.doc is None:
            return
        if self.doc.path is None:
            self.save_as()
            return
        target = self.doc.path.parent / self._default_name()
        if target.exists() and QMessageBox.question(
                self, "Überschreiben?", f"„{target.name}“ existiert bereits. Überschreiben?") != QMessageBox.Yes:
            return
        self._write(target, self.export_params.format)

    def _write(self, path: Path, fmt: str) -> None:
        try:
            rgba, mask = self._final_output()
            save_image(path, rgba, fmt, self.export_params.quality, self.export_params.fill_color)
            if self.export_params.save_mask:
                save_mask(path.with_name(path.stem + "_maske.png"), mask)
        except Exception as exc:  # noqa: BLE001
            self.error("Speichern fehlgeschlagen", f"{path}\n\n{exc}")
            return
        if fmt in ("JPEG", "BMP") and self.bg_params.mode == "transparent":
            self.status(f"Gespeichert: {path} (ohne Transparenz – Füllfarbe verwendet)", 10000)
        else:
            self.status(f"Gespeichert: {path}", 10000)
        self.doc.dirty = False
        self._update_actions()

    def copy_result(self) -> None:
        if self.doc is None:
            return
        rgba, _ = self._final_output()
        h, w = rgba.shape[:2]
        img = QImage(rgba.data, w, h, rgba.strides[0], QImage.Format_RGBA8888).copy()
        md = QMimeData()
        md.setImageData(img)
        buf = io.BytesIO()
        Image.fromarray(rgba, "RGBA").save(buf, format="PNG")
        md.setData("image/png", QByteArray(buf.getvalue()))
        QGuiApplication.clipboard().setMimeData(md)
        self.status("Ergebnis (mit Transparenz) in die Zwischenablage kopiert.")

    def save_mask_file(self) -> None:
        if self.doc is None:
            return
        stem = self.doc.path.stem if self.doc.path else "bild"
        path, _ = QFileDialog.getSaveFileName(self, "Maske speichern",
                                              str(Path(self.prefs.get("last_save_dir", "")) / f"{stem}_maske.png"),
                                              "PNG (*.png)")
        if path:
            alpha = self.doc.final_alpha(self.mask_params)
            save_mask(path if path.lower().endswith(".png") else path + ".png", _u8(alpha))
            self.status(f"Maske gespeichert: {path}")

    # ================================================================== Voreinstellungen
    def save_preset(self) -> None:
        path, _ = QFileDialog.getSaveFileName(self, "Voreinstellung speichern", "pixelklar_preset.json", "JSON (*.json)")
        if path:
            d = self.current_settings().to_dict()
            d["inpaint"] = self.inpaint_params.to_dict()
            Path(path).write_text(json.dumps(d, indent=2, ensure_ascii=False), encoding="utf-8")
            self.status(f"Voreinstellung gespeichert: {path}")

    def load_preset(self) -> None:
        path, _ = QFileDialog.getOpenFileName(self, "Voreinstellung laden", "", "JSON (*.json)")
        if not path:
            return
        try:
            d = json.loads(Path(path).read_text(encoding="utf-8"))
        except (OSError, ValueError) as exc:
            self.error("Voreinstellung", str(exc))
            return
        s = ProcessSettings.from_dict(d)
        if s.model_id in M.MODELS_BY_ID:
            self.model_id = s.model_id
            self.seg_panel.populate_models(s.model_id)
        self.tta = s.tta
        self.seg_panel.tta.setChecked(s.tta)
        self.seg_panel.load(s.mask)
        self.bg_panel.load(s.bg)
        self.exp_panel.load(s.export, s.crop)
        self.obj_panel.load(InpaintParams.from_dict(d.get("inpaint")))
        self.schedule_render(0)
        self._update_crop_overlay()
        self.status(f"Voreinstellung geladen: {Path(path).name}")

    # ================================================================== Dialoge
    def show_models(self) -> None:
        dialogs.ModelManagerDialog(self).exec()
        self.seg_panel.populate_models(self.seg_panel.current_model())
        self.obj_panel.update_visibility()

    def show_batch(self) -> None:
        dlg = dialogs.BatchDialog(self.current_settings(), self, self.prefs.get("last_out", ""))
        dlg.exec()
        self.prefs["last_out"] = dlg.output_dir()
        self.seg_panel.populate_models(self.seg_panel.current_model())

    def show_settings(self) -> None:
        dlg = dialogs.SettingsDialog(self.prefs, self)
        if dlg.exec() != dialogs.QDialog.Accepted:
            return
        vals = dlg.values()
        theme_changed = vals["theme"] != self.prefs.get("theme")
        self.prefs.update(vals)
        self._apply_runtime_prefs()
        self.predictor = None
        self._sam_key = None
        self.device_label.setText(f"Gerät: {M.active_provider_name()}")
        self.canvas.set_background_style(vals["canvas_bg"])
        if self.doc is not None:
            self.doc.history_limit = int(vals["history"])
        if theme_changed:
            apply_theme(QApplication.instance(), vals["theme"] == "dark")
        self.seg_panel.populate_models(self.seg_panel.current_model())

    def closeEvent(self, ev) -> None:  # noqa: N802
        if not self._confirm_discard():
            ev.ignore()
            return
        self._save_state()
        super().closeEvent(ev)

    def showEvent(self, ev) -> None:  # noqa: N802
        super().showEvent(ev)
        if self.doc is not None:
            QTimer.singleShot(0, self.canvas.fit)
