"""Wiederverwendbare Bedienelemente."""

from __future__ import annotations

from PySide6.QtCore import Qt, Signal
from PySide6.QtGui import QColor
from PySide6.QtWidgets import (
    QCheckBox,
    QColorDialog,
    QComboBox,
    QDoubleSpinBox,
    QGridLayout,
    QHBoxLayout,
    QLabel,
    QPushButton,
    QSlider,
    QToolButton,
    QVBoxLayout,
    QWidget,
)

from .icons import color_swatch


class SliderSpin(QWidget):
    """Beschriftung + Schieberegler + Zahlenfeld, synchronisiert."""

    valueChanged = Signal(float)

    def __init__(self, label: str, minimum: float, maximum: float, value: float = 0.0,
                 step: float = 1.0, decimals: int = 0, suffix: str = "", tooltip: str = "",
                 parent=None):
        super().__init__(parent)
        self._scale = 10 ** decimals
        self._decimals = decimals
        lay = QGridLayout(self)
        lay.setContentsMargins(0, 0, 0, 0)
        lay.setHorizontalSpacing(6)
        lay.setVerticalSpacing(0)
        self.label = QLabel(label)
        self.slider = QSlider(Qt.Horizontal)
        self.slider.setRange(int(round(minimum * self._scale)), int(round(maximum * self._scale)))
        self.slider.setSingleStep(max(1, int(round(step * self._scale))))
        self.slider.setPageStep(max(1, int(round(step * self._scale * 10))))
        self.spin = QDoubleSpinBox()
        self.spin.setDecimals(decimals)
        self.spin.setRange(minimum, maximum)
        self.spin.setSingleStep(step)
        self.spin.setSuffix(suffix)
        self.spin.setKeyboardTracking(False)
        self.spin.setFixedWidth(84)
        self.spin.setAlignment(Qt.AlignRight)
        lay.addWidget(self.label, 0, 0, 1, 2)
        lay.addWidget(self.slider, 1, 0)
        lay.addWidget(self.spin, 1, 1)
        if tooltip:
            for w in (self.label, self.slider, self.spin):
                w.setToolTip(tooltip)
        self.slider.valueChanged.connect(self._from_slider)
        self.spin.valueChanged.connect(self._from_spin)
        self.setValue(value)

    def _from_slider(self, v: int) -> None:
        val = v / self._scale
        self.spin.blockSignals(True)
        self.spin.setValue(val)
        self.spin.blockSignals(False)
        self.valueChanged.emit(val)

    def _from_spin(self, v: float) -> None:
        self.slider.blockSignals(True)
        self.slider.setValue(int(round(v * self._scale)))
        self.slider.blockSignals(False)
        self.valueChanged.emit(v)

    def value(self) -> float:
        return round(self.spin.value(), self._decimals)

    def setValue(self, v: float) -> None:
        for w in (self.slider, self.spin):
            w.blockSignals(True)
        self.spin.setValue(float(v))
        self.slider.setValue(int(round(float(v) * self._scale)))
        for w in (self.slider, self.spin):
            w.blockSignals(False)


class ColorButton(QPushButton):
    colorChanged = Signal(tuple)

    def __init__(self, color=(255, 255, 255), title: str = "Farbe wählen", parent=None):
        super().__init__(parent)
        self._title = title
        self._color = tuple(color)
        self.clicked.connect(self._pick)
        self._refresh()

    def _refresh(self) -> None:
        c = QColor(*self._color)
        self.setIcon(color_swatch(c, 18))
        self.setText(c.name().upper())

    def color(self) -> tuple:
        return self._color

    def setColor(self, color) -> None:
        self._color = tuple(int(v) for v in color[:3])
        self._refresh()

    def _pick(self) -> None:
        c = QColorDialog.getColor(QColor(*self._color), self, self._title)
        if c.isValid():
            self.setColor((c.red(), c.green(), c.blue()))
            self.colorChanged.emit(self._color)


class Section(QWidget):
    """Einklappbarer Abschnitt mit Überschrift."""

    def __init__(self, title: str, expanded: bool = True, checkable: bool = False, parent=None):
        super().__init__(parent)
        outer = QVBoxLayout(self)
        outer.setContentsMargins(0, 2, 0, 2)
        outer.setSpacing(2)
        head = QHBoxLayout()
        head.setSpacing(4)
        self.toggle = QToolButton()
        self.toggle.setStyleSheet("QToolButton { border: none; font-weight: 600; }")
        self.toggle.setToolButtonStyle(Qt.ToolButtonTextBesideIcon)
        self.toggle.setText(title)
        self.toggle.setCheckable(True)
        self.toggle.setChecked(expanded)
        self.toggle.setArrowType(Qt.DownArrow if expanded else Qt.RightArrow)
        self.toggle.toggled.connect(self._on_toggle)
        head.addWidget(self.toggle)
        head.addStretch(1)
        self.check: QCheckBox | None = None
        if checkable:
            self.check = QCheckBox("aktiv")
            head.addWidget(self.check)
        outer.addLayout(head)
        self.body = QWidget()
        self.body_layout = QVBoxLayout(self.body)
        self.body_layout.setContentsMargins(14, 0, 2, 4)
        self.body_layout.setSpacing(6)
        outer.addWidget(self.body)
        self.body.setVisible(expanded)

    def _on_toggle(self, on: bool) -> None:
        self.toggle.setArrowType(Qt.DownArrow if on else Qt.RightArrow)
        self.body.setVisible(on)

    def add(self, w: QWidget) -> QWidget:
        self.body_layout.addWidget(w)
        return w

    def add_row(self, label: str, w: QWidget) -> QWidget:
        row = QWidget()
        lay = QHBoxLayout(row)
        lay.setContentsMargins(0, 0, 0, 0)
        lab = QLabel(label)
        lay.addWidget(lab)
        lay.addWidget(w, 1)
        self.body_layout.addWidget(row)
        return w


def combo(items: dict, current: str | None = None) -> QComboBox:
    cb = QComboBox()
    for key, text in items.items():
        cb.addItem(text, key)
    if current is not None:
        set_combo(cb, current)
    return cb


def set_combo(cb: QComboBox, key) -> None:
    idx = cb.findData(key)
    if idx >= 0:
        cb.blockSignals(True)
        cb.setCurrentIndex(idx)
        cb.blockSignals(False)


def hint(text: str) -> QLabel:
    lab = QLabel(text)
    lab.setObjectName("hint")
    lab.setWordWrap(True)
    return lab
