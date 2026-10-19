"""Start der grafischen Oberfläche."""

from __future__ import annotations

import sys
from pathlib import Path

from PySide6.QtCore import QLibraryInfo, QLocale, Qt, QTimer, QTranslator
from PySide6.QtWidgets import QApplication

from .. import APP_NAME, __version__
from .theme import apply_theme


def run(argv: list[str] | None = None) -> int:
    argv = list(argv if argv is not None else sys.argv)
    QApplication.setHighDpiScaleFactorRoundingPolicy(Qt.HighDpiScaleFactorRoundingPolicy.PassThrough)
    app = QApplication.instance() or QApplication(argv)
    app.setApplicationName(APP_NAME)
    app.setOrganizationName(APP_NAME)
    app.setApplicationVersion(__version__)

    # Deutsche Texte für Qt-Standarddialoge (OK/Abbrechen, Dateidialoge, Farbwähler …)
    QLocale.setDefault(QLocale(QLocale.German, QLocale.Germany))
    tr = QTranslator(app)
    if tr.load(QLocale(QLocale.German), "qtbase", "_", QLibraryInfo.path(QLibraryInfo.TranslationsPath)):
        app.installTranslator(tr)

    from .main_window import MainWindow

    win = MainWindow()
    apply_theme(app, win.prefs.get("theme", "dark") == "dark")
    win.show()
    files = [a for a in argv[1:] if not a.startswith("-") and Path(a).is_file()]
    if files:
        QTimer.singleShot(0, lambda: win.open_path(files[0], confirm=False))
    return app.exec()
