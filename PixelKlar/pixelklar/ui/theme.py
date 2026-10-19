"""Farbschemata (dunkel/hell) auf Basis des Fusion-Stils."""

from __future__ import annotations

from PySide6.QtGui import QColor, QPalette
from PySide6.QtWidgets import QApplication

ACCENT = QColor(64, 156, 255)

_STYLE = """
QToolTip { padding: 4px; }
QGroupBox { font-weight: 600; border: 1px solid palette(mid); border-radius: 6px;
            margin-top: 10px; padding-top: 6px; }
QGroupBox::title { subcontrol-origin: margin; left: 8px; padding: 0 4px; }
QPushButton { padding: 5px 10px; border-radius: 4px; background: palette(button);
              border: 1px solid palette(mid); }
QPushButton:hover { border-color: %(accent)s; }
QPushButton:pressed { background: palette(mid); }
QPushButton:disabled { color: palette(dark); }
QPushButton#primary { background: %(accent)s; color: white; font-weight: 600; padding: 8px 12px;
                      border: none; }
QPushButton#primary:hover { background: %(accent_hover)s; }
QPushButton#primary:disabled { background: palette(mid); color: palette(dark); }
QPushButton#danger { background: #d9534f; color: white; font-weight: 600; padding: 8px 12px; border: none; }
QPushButton#danger:hover { background: #e2625e; }
QPushButton#danger:disabled { background: palette(mid); color: palette(dark); }
QToolBar { spacing: 3px; padding: 3px; }
QToolButton { padding: 4px; border-radius: 4px; }
QToolButton:checked { background: %(accent)s; color: white; }
QTabWidget::pane { border: none; }
QTabBar::tab { padding: 6px 10px; }
QLabel#hint { color: palette(placeholder-text); font-size: 11px; }
QLabel#title { font-size: 14px; font-weight: 600; }
QScrollArea { border: none; }
"""


def apply_theme(app: QApplication, dark: bool = True) -> None:
    app.setStyle("Fusion")
    pal = QPalette()
    if dark:
        base, window, text = QColor(30, 31, 34), QColor(43, 45, 48), QColor(223, 225, 229)
        pal.setColor(QPalette.Window, window)
        pal.setColor(QPalette.WindowText, text)
        pal.setColor(QPalette.Base, base)
        pal.setColor(QPalette.AlternateBase, QColor(50, 52, 56))
        pal.setColor(QPalette.ToolTipBase, QColor(60, 63, 66))
        pal.setColor(QPalette.ToolTipText, text)
        pal.setColor(QPalette.Text, text)
        pal.setColor(QPalette.Button, QColor(56, 58, 62))
        pal.setColor(QPalette.ButtonText, text)
        pal.setColor(QPalette.BrightText, QColor(255, 80, 80))
        pal.setColor(QPalette.Mid, QColor(70, 72, 76))
        pal.setColor(QPalette.Dark, QColor(110, 112, 116))
        pal.setColor(QPalette.Light, QColor(80, 82, 86))
        pal.setColor(QPalette.PlaceholderText, QColor(150, 152, 156))
        for role in (QPalette.Text, QPalette.ButtonText, QPalette.WindowText):
            pal.setColor(QPalette.Disabled, role, QColor(120, 122, 126))
    else:
        pal = app.style().standardPalette()
        pal.setColor(QPalette.PlaceholderText, QColor(110, 110, 110))
    pal.setColor(QPalette.Highlight, ACCENT)
    pal.setColor(QPalette.HighlightedText, QColor(255, 255, 255))
    pal.setColor(QPalette.Link, ACCENT)
    app.setPalette(pal)
    app.setStyleSheet(_STYLE % {"accent": ACCENT.name(), "accent_hover": ACCENT.lighter(115).name()})
