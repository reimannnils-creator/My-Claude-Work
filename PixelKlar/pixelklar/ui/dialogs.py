"""Dialoge: Modellverwaltung, Download, Stapelverarbeitung, Einstellungen, Hilfe."""

from __future__ import annotations

from pathlib import Path

from PySide6.QtCore import Qt, QUrl
from PySide6.QtGui import QDesktopServices
from PySide6.QtWidgets import (
    QAbstractItemView,
    QCheckBox,
    QComboBox,
    QDialog,
    QDialogButtonBox,
    QFileDialog,
    QFormLayout,
    QHBoxLayout,
    QHeaderView,
    QLabel,
    QLineEdit,
    QListWidget,
    QMessageBox,
    QPlainTextEdit,
    QProgressBar,
    QPushButton,
    QSpinBox,
    QTableWidget,
    QTableWidgetItem,
    QTextBrowser,
    QVBoxLayout,
)

from .. import APP_TITLE, __version__
from ..core import models as M
from ..core.imageio import IMAGE_EXTENSIONS
from ..core.paths import models_dir
from ..core.pipeline import ProcessSettings, collect_images, process_file
from .canvas import CANVAS_BACKGROUNDS
from .widgets import combo, hint, set_combo
from .workers import run_task

KIND_LABELS = {M.SEGMENT: "Freistellen", M.SAM: "Auswahl", M.INPAINT: "Objektentfernung"}


def open_folder(path: Path) -> None:
    QDesktopServices.openUrl(QUrl.fromLocalFile(str(path)))


# --------------------------------------------------------------------------- Download

class DownloadDialog(QDialog):
    """Lädt ein oder mehrere Modelle mit Fortschrittsanzeige herunter."""

    def __init__(self, models: list[M.ModelInfo], parent=None):
        super().__init__(parent)
        self.setWindowTitle("Modelle herunterladen")
        self.setMinimumWidth(480)
        self.models = [m for m in models if not m.is_installed()]
        lay = QVBoxLayout(self)
        names = "\n".join(f"• {m.name} ({m.size_mb:.0f} MB)" for m in self.models)
        lay.addWidget(QLabel(f"Folgende Modelle werden einmalig heruntergeladen:\n{names}"))
        lay.addWidget(hint(f"Speicherort: {models_dir()}"))
        self.label = QLabel("Starte …")
        lay.addWidget(self.label)
        self.bar = QProgressBar()
        self.bar.setRange(0, 1000)
        lay.addWidget(self.bar)
        self.buttons = QDialogButtonBox(QDialogButtonBox.Cancel)
        self.buttons.rejected.connect(self._cancel)
        lay.addWidget(self.buttons)
        self.error: str | None = None
        self.task = None

    def exec(self) -> int:  # noqa: D401
        if not self.models:
            return QDialog.Accepted
        models = self.models

        def work(task):
            for i, m in enumerate(models):
                def prog(done, total, name, _i=i, _m=m):
                    task.report(done, total, f"{_m.name} ({_i + 1}/{len(models)}) – {name}")
                M.download_model(m, prog, task.cancel_event)
            return True

        self.task = run_task(work, self._done, self._failed, self._progress)
        return super().exec()

    def _progress(self, done: int, total: int, text: str) -> None:
        if total > 0:
            self.bar.setValue(int(done * 1000 / total))
            self.label.setText(f"{text}\n{done / 1048576:.1f} von {total / 1048576:.1f} MB")
        else:
            self.bar.setRange(0, 0)
            self.label.setText(f"{text}\n{done / 1048576:.1f} MB")

    def _done(self, _r) -> None:
        self.accept()

    def _failed(self, msg: str, _tb: str) -> None:
        if self.task is not None and self.task.cancelled:
            self.reject()
            return
        self.error = msg
        QMessageBox.critical(self, "Download fehlgeschlagen",
                             f"Das Modell konnte nicht geladen werden:\n{msg}\n\n"
                             "Bitte Internetverbindung prüfen. Bereits geladene Teile werden beim "
                             "nächsten Versuch fortgesetzt.")
        self.reject()

    def _cancel(self) -> None:
        if self.task is not None:
            self.task.cancel()
        self.label.setText("Wird abgebrochen …")

    def closeEvent(self, ev) -> None:  # noqa: N802
        self._cancel()
        super().closeEvent(ev)


def ensure_models(parent, model_ids: list[str]) -> bool:
    """Stellt sicher, dass Modelle vorhanden sind (fragt ggf. nach dem Download)."""
    missing = [M.get_model(i) for i in model_ids if not M.get_model(i).is_installed()]
    if not missing:
        return True
    total = sum(m.size_mb for m in missing)
    names = ", ".join(m.name for m in missing)
    ans = QMessageBox.question(
        parent, "Modell herunterladen?",
        f"Für diese Funktion wird {names} benötigt ({total:.0f} MB).\n\n"
        "Das Modell wird einmalig heruntergeladen und danach komplett offline genutzt. Jetzt laden?",
        QMessageBox.Yes | QMessageBox.No, QMessageBox.Yes)
    if ans != QMessageBox.Yes:
        return False
    dlg = DownloadDialog(missing, parent)
    return dlg.exec() == QDialog.Accepted and all(m.is_installed() for m in missing)


# --------------------------------------------------------------------------- Modellverwaltung

class ModelManagerDialog(QDialog):
    def __init__(self, parent=None):
        super().__init__(parent)
        self.setWindowTitle("Modellverwaltung")
        self.resize(980, 520)
        lay = QVBoxLayout(self)
        lay.addWidget(QLabel(
            "Alle Modelle laufen lokal auf deinem Rechner – Bilder verlassen den Computer nicht. "
            "Nicht installierte Modelle werden bei der ersten Nutzung automatisch angeboten."))
        self.table = QTableWidget(0, 6)
        self.table.setHorizontalHeaderLabels(["Modell", "Zweck", "Größe", "Status", "Lizenz", "Beschreibung"])
        self.table.setSelectionBehavior(QAbstractItemView.SelectRows)
        self.table.setEditTriggers(QAbstractItemView.NoEditTriggers)
        self.table.verticalHeader().setVisible(False)
        hh = self.table.horizontalHeader()
        for i in range(5):
            hh.setSectionResizeMode(i, QHeaderView.ResizeToContents)
        hh.setSectionResizeMode(5, QHeaderView.Stretch)
        self.table.setWordWrap(True)
        lay.addWidget(self.table)
        self.info = hint("")
        lay.addWidget(self.info)
        row = QHBoxLayout()
        self.dl = QPushButton("Herunterladen")
        self.dl.clicked.connect(self._download)
        self.rm = QPushButton("Löschen")
        self.rm.clicked.connect(self._delete)
        folder = QPushButton("Modellordner öffnen")
        folder.clicked.connect(lambda: open_folder(models_dir()))
        row.addWidget(self.dl)
        row.addWidget(self.rm)
        row.addWidget(folder)
        row.addStretch(1)
        close = QPushButton("Schließen")
        close.clicked.connect(self.accept)
        row.addWidget(close)
        lay.addLayout(row)
        self.refresh()

    def refresh(self) -> None:
        self.table.setRowCount(0)
        total = 0.0
        for m in M.MODELS:
            r = self.table.rowCount()
            self.table.insertRow(r)
            inst = m.is_installed()
            if inst:
                total += m.size_mb
            vals = [m.name, KIND_LABELS.get(m.kind, m.kind), f"{m.size_mb:.0f} MB",
                    "✓ installiert" if inst else "–", m.license, m.description]
            for c, v in enumerate(vals):
                it = QTableWidgetItem(v)
                if c == 0:
                    it.setData(Qt.UserRole, m.id)
                self.table.setItem(r, c, it)
        self.table.resizeRowsToContents()
        self.info.setText(f"Speicherort: {models_dir()}  ·  belegt: {total / 1024:.2f} GB  ·  "
                          f"Rechengerät: {M.active_provider_name()}")

    def _selected(self) -> list[M.ModelInfo]:
        rows = {i.row() for i in self.table.selectedIndexes()}
        return [M.get_model(self.table.item(r, 0).data(Qt.UserRole)) for r in sorted(rows)]

    def _download(self) -> None:
        sel = [m for m in self._selected() if not m.is_installed()]
        if not sel:
            QMessageBox.information(self, "Herunterladen", "Bitte nicht installierte Modelle auswählen.")
            return
        DownloadDialog(sel, self).exec()
        self.refresh()

    def _delete(self) -> None:
        sel = [m for m in self._selected() if m.is_installed()]
        if not sel:
            return
        names = "\n".join(m.name for m in sel)
        if QMessageBox.question(self, "Löschen", f"Diese Modelle löschen?\n{names}") == QMessageBox.Yes:
            M.clear_sessions()
            for m in sel:
                M.delete_model(m)
            self.refresh()


# --------------------------------------------------------------------------- Stapelverarbeitung

class BatchDialog(QDialog):
    def __init__(self, settings: ProcessSettings, parent=None, last_out: str = ""):
        super().__init__(parent)
        self.setWindowTitle("Stapelverarbeitung – viele Bilder auf einmal freistellen")
        self.resize(760, 600)
        self.settings = settings
        self.task = None
        lay = QVBoxLayout(self)

        lay.addWidget(QLabel("<b>1. Bilder auswählen</b> (Dateien oder Ordner, auch per Drag & Drop)"))
        self.list = QListWidget()
        self.list.setAcceptDrops(True)
        self.list.setDragDropMode(QAbstractItemView.DropOnly)
        self.list.dragEnterEvent = self._drag_enter
        self.list.dragMoveEvent = self._drag_enter
        self.list.dropEvent = self._drop
        lay.addWidget(self.list, 1)
        row = QHBoxLayout()
        for text, fn in (("Dateien hinzufügen …", self._add_files), ("Ordner hinzufügen …", self._add_folder),
                         ("Entfernen", self._remove), ("Liste leeren", self.list.clear)):
            b = QPushButton(text)
            b.clicked.connect(fn)
            row.addWidget(b)
        self.recursive = QCheckBox("Unterordner einbeziehen")
        self.recursive.setChecked(True)
        row.addWidget(self.recursive)
        lay.addLayout(row)

        lay.addWidget(QLabel("<b>2. Ausgabe</b>"))
        form = QFormLayout()
        out_row = QHBoxLayout()
        self.out = QLineEdit(last_out)
        self.out.setPlaceholderText("Zielordner wählen")
        ob = QPushButton("…")
        ob.clicked.connect(self._choose_out)
        out_row.addWidget(self.out, 1)
        out_row.addWidget(ob)
        form.addRow("Zielordner:", out_row)
        self.model = QComboBox()
        for m in M.models_of_kind(M.SEGMENT):
            self.model.addItem(("✓ " if m.is_installed() else "⬇ ") + m.name, m.id)
        set_combo(self.model, settings.model_id)
        form.addRow("Modell:", self.model)
        self.tta = QCheckBox("Doppelte Analyse (genauer, langsamer)")
        self.tta.setChecked(settings.tta)
        form.addRow("", self.tta)
        lay.addLayout(form)
        e = settings.export
        bgm = settings.bg.mode
        crop = "ja" if settings.crop.enabled else "nein"
        lay.addWidget(hint(
            f"Es werden die aktuellen Einstellungen aus dem Hauptfenster verwendet: Maske, Hintergrund "
            f"({bgm}), Zuschnitt ({crop}), Format {e.format}, Anhang „{e.suffix}“"
            f"{', Maske wird mitgespeichert' if e.save_mask else ''}."))

        lay.addWidget(QLabel("<b>3. Verarbeiten</b>"))
        self.bar = QProgressBar()
        lay.addWidget(self.bar)
        self.log = QPlainTextEdit()
        self.log.setReadOnly(True)
        self.log.setMaximumBlockCount(5000)
        lay.addWidget(self.log, 1)
        row = QHBoxLayout()
        self.start = QPushButton("Start")
        self.start.setObjectName("primary")
        self.start.clicked.connect(self._start)
        self.stop = QPushButton("Abbrechen")
        self.stop.setEnabled(False)
        self.stop.clicked.connect(self._stop)
        self.open_out = QPushButton("Zielordner öffnen")
        self.open_out.clicked.connect(lambda: self.out.text() and open_folder(Path(self.out.text())))
        close = QPushButton("Schließen")
        close.clicked.connect(self.close)
        row.addWidget(self.start)
        row.addWidget(self.stop)
        row.addStretch(1)
        row.addWidget(self.open_out)
        row.addWidget(close)
        lay.addLayout(row)

    def add_paths(self, paths) -> None:
        existing = {self.list.item(i).text() for i in range(self.list.count())}
        for p in paths:
            if p and p not in existing:
                self.list.addItem(p)

    def _drag_enter(self, ev) -> None:
        if ev.mimeData().hasUrls():
            ev.acceptProposedAction()

    def _drop(self, ev) -> None:
        self.add_paths([u.toLocalFile() for u in ev.mimeData().urls() if u.isLocalFile()])
        ev.acceptProposedAction()

    def _add_files(self) -> None:
        pat = " ".join("*" + e for e in IMAGE_EXTENSIONS)
        files, _ = QFileDialog.getOpenFileNames(self, "Bilder wählen", "", f"Bilder ({pat})")
        self.add_paths(files)

    def _add_folder(self) -> None:
        d = QFileDialog.getExistingDirectory(self, "Ordner wählen")
        if d:
            self.add_paths([d])

    def _remove(self) -> None:
        for it in self.list.selectedItems():
            self.list.takeItem(self.list.row(it))

    def _choose_out(self) -> None:
        d = QFileDialog.getExistingDirectory(self, "Zielordner wählen", self.out.text())
        if d:
            self.out.setText(d)

    def _start(self) -> None:
        inputs = [self.list.item(i).text() for i in range(self.list.count())]
        files = collect_images(inputs, self.recursive.isChecked())
        if not files:
            QMessageBox.warning(self, "Stapelverarbeitung", "Keine Bilder in der Liste gefunden.")
            return
        out = self.out.text().strip()
        if not out:
            QMessageBox.warning(self, "Stapelverarbeitung", "Bitte einen Zielordner wählen.")
            return
        s = ProcessSettings.from_dict(self.settings.to_dict())
        s.model_id = self.model.currentData()
        s.tta = self.tta.isChecked()
        if not ensure_models(self, [s.model_id]):
            return
        out_dir = Path(out)
        self.bar.setRange(0, len(files))
        self.bar.setValue(0)
        self.log.appendPlainText(f"Starte: {len(files)} Bilder → {out_dir}")
        self.start.setEnabled(False)
        self.stop.setEnabled(True)

        def work(task):
            ok = err = 0
            for i, (f, rel) in enumerate(files, 1):
                if task.cancelled:
                    break
                try:
                    target = process_file(f, out_dir, s, rel)
                    ok += 1
                    task.report(i, len(files), f"✓ {f.name} → {target.name}")
                except Exception as exc:  # noqa: BLE001
                    err += 1
                    task.report(i, len(files), f"✗ {f.name}: {exc}")
            return ok, err

        self.task = run_task(work, self._finished, self._failed, self._progress)

    def _progress(self, done: int, total: int, text: str) -> None:
        self.bar.setValue(done)
        self.log.appendPlainText(f"[{done}/{total}] {text}")

    def _finished(self, res) -> None:
        ok, err = res
        cancelled = self.task is not None and self.task.cancelled
        self.log.appendPlainText(("Abgebrochen. " if cancelled else "Fertig. ") +
                                 f"{ok} erfolgreich, {err} Fehler.")
        self.start.setEnabled(True)
        self.stop.setEnabled(False)
        self.task = None

    def _failed(self, msg: str, _tb: str) -> None:
        self.log.appendPlainText(f"Fehler: {msg}")
        self.start.setEnabled(True)
        self.stop.setEnabled(False)
        self.task = None

    def _stop(self) -> None:
        if self.task:
            self.task.cancel()
            self.log.appendPlainText("Wird nach dem aktuellen Bild abgebrochen …")

    def closeEvent(self, ev) -> None:  # noqa: N802
        if self.task is not None:
            if QMessageBox.question(self, "Abbrechen?", "Die Verarbeitung läuft noch. Abbrechen?") != QMessageBox.Yes:
                ev.ignore()
                return
            self.task.cancel()
        super().closeEvent(ev)

    def output_dir(self) -> str:
        return self.out.text().strip()


# --------------------------------------------------------------------------- Einstellungen

class SettingsDialog(QDialog):
    def __init__(self, prefs: dict, parent=None):
        super().__init__(parent)
        self.setWindowTitle("Einstellungen")
        self.setMinimumWidth(520)
        lay = QVBoxLayout(self)
        form = QFormLayout()

        self.device = QComboBox()
        for d in M.available_devices():
            self.device.addItem(M.DEVICE_LABELS[d], d)
        set_combo(self.device, prefs.get("device", "auto"))
        form.addRow("Rechengerät:", self.device)
        provs = ", ".join(p.replace("ExecutionProvider", "") for p in M.available_providers())
        form.addRow("", hint(f"Verfügbar: {provs}. Für NVIDIA-GPUs „onnxruntime-gpu“ installieren, "
                             "unter Windows „onnxruntime-directml“."))
        self.threads = QSpinBox()
        self.threads.setRange(0, 256)
        self.threads.setSpecialValueText("automatisch")
        self.threads.setValue(int(prefs.get("threads", 0)))
        form.addRow("CPU-Threads:", self.threads)

        mrow = QHBoxLayout()
        self.models_dir = QLineEdit(prefs.get("models_dir", ""))
        self.models_dir.setPlaceholderText(f"Standard: {models_dir()}")
        mb = QPushButton("…")
        mb.clicked.connect(self._choose_models)
        mrow.addWidget(self.models_dir, 1)
        mrow.addWidget(mb)
        form.addRow("Modellordner:", mrow)

        self.history = QSpinBox()
        self.history.setRange(5, 200)
        self.history.setValue(int(prefs.get("history", 40)))
        form.addRow("Rückgängig-Schritte:", self.history)

        self.canvas_bg = combo(CANVAS_BACKGROUNDS, prefs.get("canvas_bg", "checker"))
        form.addRow("Transparenz anzeigen als:", self.canvas_bg)
        self.theme = combo({"dark": "Dunkel", "light": "Hell"}, prefs.get("theme", "dark"))
        form.addRow("Farbschema:", self.theme)
        self.auto_run = QCheckBox("Nach dem Öffnen automatisch freistellen")
        self.auto_run.setChecked(bool(prefs.get("auto_run", False)))
        form.addRow("", self.auto_run)
        self.auto_sam = QCheckBox("KI-Auswahl nach dem Öffnen im Hintergrund vorbereiten")
        self.auto_sam.setToolTip("Nur wenn das SAM-Modell bereits installiert ist")
        self.auto_sam.setChecked(bool(prefs.get("auto_sam", True)))
        form.addRow("", self.auto_sam)
        lay.addLayout(form)
        bb = QDialogButtonBox(QDialogButtonBox.Ok | QDialogButtonBox.Cancel)
        bb.accepted.connect(self.accept)
        bb.rejected.connect(self.reject)
        lay.addWidget(bb)

    def _choose_models(self) -> None:
        d = QFileDialog.getExistingDirectory(self, "Modellordner wählen", self.models_dir.text())
        if d:
            self.models_dir.setText(d)

    def values(self) -> dict:
        return {
            "device": self.device.currentData(),
            "threads": self.threads.value(),
            "models_dir": self.models_dir.text().strip(),
            "history": self.history.value(),
            "canvas_bg": self.canvas_bg.currentData(),
            "theme": self.theme.currentData(),
            "auto_run": self.auto_run.isChecked(),
            "auto_sam": self.auto_sam.isChecked(),
        }


# --------------------------------------------------------------------------- Hilfe

SHORTCUTS = [
    ("Datei", [
        ("Strg+O", "Bild öffnen"), ("Strg+V", "Bild aus Zwischenablage einfügen"),
        ("Strg+S", "Schnell speichern (neben Original)"), ("Strg+Umschalt+S", "Speichern unter …"),
        ("Strg+Umschalt+C", "Ergebnis kopieren"), ("Strg+B", "Stapelverarbeitung"),
    ]),
    ("Bearbeiten", [
        ("Strg+Z", "Rückgängig"), ("Strg+Y / Strg+Umschalt+Z", "Wiederholen"),
        ("Strg+R", "Hintergrund entfernen (KI)"), ("Strg+E", "Markierte Objekte entfernen"),
        ("Enter", "Auswahl übernehmen"), ("Esc", "Auswahl verwerfen"),
    ]),
    ("Werkzeuge", [
        ("H", "Hand (verschieben)"), ("B", "Pinsel: Behalten"), ("E", "Pinsel: Entfernen"),
        ("R", "Pinsel: KI-Maske wiederherstellen"), ("O", "Objekt-Pinsel (zum Entfernen markieren)"),
        ("Umschalt+O", "Objekt-Markierung radieren"),
        ("S", "KI-Auswahl (Klick/Rechteck)"), ("L", "Lasso"), ("W", "Zauberstab"),
        ("[ / ]", "Pinsel kleiner / größer"), ("Umschalt+[ / ]", "Pinsel weicher / härter"),
        ("Rechte Maustaste", "Pinsel umkehren (Behalten ↔ Entfernen)"),
        ("Leertaste halten", "Vorübergehend verschieben"),
    ]),
    ("Ansicht", [
        ("1 – 5", "Ergebnis / Original / Vergleich / Maske / Überlagerung"),
        ("Strg+0", "Einpassen"), ("Strg+1", "100 %"), ("Strg++ / Strg+−", "Zoomen"),
        ("Mausrad", "Zoomen"), ("Umschalt+Mausrad", "Pinselgröße"), ("Mittlere Maustaste", "Verschieben"),
    ]),
]

GUIDE = """
<h2>Kurzanleitung</h2>
<h3>Hintergrund entfernen</h3>
<ol>
<li>Bild öffnen (Strg+O), hineinziehen oder einfügen (Strg+V).</li>
<li>Rechts im Reiter <b>Freistellen</b> ein Modell wählen und <b>Hintergrund entfernen</b> klicken.
    Das Modell wird beim ersten Mal heruntergeladen.</li>
<li>Kanten feinjustieren: Verfeinerung, Tonwerte, Kante verschieben, weiche Kante.</li>
<li>Fehler korrigieren: Pinsel <b>Behalten</b> (B) und <b>Entfernen</b> (E) oder die
    <b>KI-Auswahl</b> (S) mit Ziel „Zum Vordergrund hinzufügen/abziehen“.</li>
<li>Im Reiter <b>Hintergrund</b> Farbe, Verlauf, Unschärfe, eigenes Bild, Schatten oder Kontur wählen.</li>
<li>Im Reiter <b>Export</b> Format, Zuschnitt und Größe einstellen und speichern.</li>
</ol>
<h3>Objekte entfernen</h3>
<ol>
<li>Objekt markieren: Objekt-Pinsel (O), oder KI-Auswahl (S) mit Ziel „Zum Entfernen markieren“
    – ein Klick auf das Objekt genügt meist, dann Enter.</li>
<li>Reiter <b>Objekte</b> → <b>Markierte Bereiche entfernen</b> (Strg+E).</li>
<li>Bei Bedarf wiederholen. Jeder Schritt lässt sich rückgängig machen.</li>
</ol>
<h3>Tipps</h3>
<ul>
<li><b>Vergleich</b> (Taste 3) zeigt Original und Ergebnis mit verschiebbarer Trennlinie.</li>
<li><b>Überlagerung</b> (Taste 5) zeigt entfernte Bereiche rot – ideal zum Prüfen.</li>
<li>Einstellungen lassen sich als Voreinstellung speichern (Datei → Voreinstellung speichern) und
    in der Stapelverarbeitung oder auf der Kommandozeile nutzen.</li>
<li>BiRefNet-Modelle liefern die besten Kanten, U²-Net Mini ist am schnellsten.</li>
</ul>
"""


class HelpDialog(QDialog):
    def __init__(self, parent=None, shortcuts: bool = False):
        super().__init__(parent)
        self.setWindowTitle("Tastenkürzel" if shortcuts else "Kurzanleitung")
        self.resize(640, 640)
        lay = QVBoxLayout(self)
        tb = QTextBrowser()
        tb.setOpenExternalLinks(True)
        if shortcuts:
            html = "<h2>Tastenkürzel</h2>"
            for group, items in SHORTCUTS:
                html += f"<h3>{group}</h3><table cellspacing='4'>"
                for k, v in items:
                    html += f"<tr><td width='210'><b>{k}</b></td><td>{v}</td></tr>"
                html += "</table>"
        else:
            html = GUIDE
        tb.setHtml(html)
        lay.addWidget(tb)
        bb = QDialogButtonBox(QDialogButtonBox.Close)
        bb.rejected.connect(self.reject)
        lay.addWidget(bb)


def about_text() -> str:
    return (f"<h2>{APP_TITLE}</h2><p>Version {__version__}</p>"
            "<p>KI-gestützter Hintergrundentferner und Objektentferner. Alle Berechnungen laufen lokal.</p>"
            "<p><b>Verwendete Modelle:</b> BiRefNet (MIT), ISNet/DIS (Apache-2.0), U²-Net (Apache-2.0), "
            "BRIA RMBG 2.0 (CC BY-NC 4.0), Segment Anything (Apache-2.0), LaMa (Apache-2.0), "
            "MI-GAN (MIT). ONNX-Exporte über das rembg-Projekt bzw. Hugging Face.</p>"
            "<p><b>Bibliotheken:</b> PySide6 (Qt), ONNX Runtime, OpenCV, NumPy, Pillow.</p>")
