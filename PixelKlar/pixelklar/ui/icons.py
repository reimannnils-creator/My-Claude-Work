"""Programmgezeichnete Vektor-Icons (keine externen Dateien nötig)."""

from __future__ import annotations

import math
from functools import lru_cache

from PySide6.QtCore import QPointF, QRectF, Qt
from PySide6.QtGui import QBrush, QColor, QIcon, QPainter, QPainterPath, QPen, QPixmap, QPolygonF

FG = QColor(160, 166, 178)
GREEN = QColor(76, 195, 120)
RED = QColor(232, 86, 86)
BLUE = QColor(64, 156, 255)
YELLOW = QColor(245, 196, 66)


def _pen(color: QColor, w: float = 4.0) -> QPen:
    p = QPen(color, w)
    p.setCapStyle(Qt.RoundCap)
    p.setJoinStyle(Qt.RoundJoin)
    return p


def _badge(p: QPainter, color: QColor, sign: str) -> None:
    p.setPen(Qt.NoPen)
    p.setBrush(color)
    p.drawEllipse(QRectF(38, 38, 24, 24))
    p.setPen(_pen(QColor(255, 255, 255), 4))
    p.drawLine(QPointF(44, 50), QPointF(56, 50))
    if sign == "+":
        p.drawLine(QPointF(50, 44), QPointF(50, 56))


def _brush(p: QPainter, color: QColor) -> None:
    p.setPen(_pen(color, 4))
    p.setBrush(Qt.NoBrush)
    p.drawLine(QPointF(44, 8), QPointF(24, 32))
    path = QPainterPath()
    path.moveTo(24, 30)
    path.cubicTo(14, 30, 12, 40, 8, 48)
    path.cubicTo(18, 48, 30, 44, 30, 36)
    path.closeSubpath()
    p.setBrush(color)
    p.drawPath(path)


def _draw(name: str, p: QPainter) -> None:
    fg = FG
    if name == "hand":
        p.setPen(_pen(fg, 4))
        for x, top in ((20, 18), (28, 10), (36, 12), (44, 20)):
            p.drawLine(QPointF(x, top), QPointF(x, 36))
        path = QPainterPath()
        path.moveTo(14, 34)
        path.lineTo(20, 46)
        path.cubicTo(24, 56, 30, 58, 36, 58)
        path.cubicTo(46, 58, 48, 50, 48, 40)
        path.lineTo(48, 26)
        p.drawPath(path)
        p.drawLine(QPointF(14, 34), QPointF(20, 30))
    elif name == "keep":
        _brush(p, fg)
        _badge(p, GREEN, "+")
    elif name == "drop":
        _brush(p, fg)
        _badge(p, RED, "-")
    elif name == "restore":
        p.setPen(_pen(fg, 4))
        p.setBrush(Qt.NoBrush)
        p.drawArc(QRectF(12, 12, 40, 40), 30 * 16, 280 * 16)
        p.setBrush(fg)
        p.drawPolygon(QPolygonF([QPointF(46, 6), QPointF(54, 22), QPointF(38, 20)]))
    elif name == "obj":
        _brush(p, fg)
        p.setPen(Qt.NoPen)
        p.setBrush(QColor(RED.red(), RED.green(), RED.blue(), 200))
        p.drawEllipse(QRectF(36, 36, 26, 26))
        p.setPen(_pen(QColor(255, 255, 255), 3.5))
        p.drawLine(QPointF(43, 43), QPointF(55, 55))
        p.drawLine(QPointF(55, 43), QPointF(43, 55))
    elif name == "eraser":
        p.setPen(_pen(fg, 3.5))
        p.setBrush(Qt.NoBrush)
        poly = QPolygonF([QPointF(10, 40), QPointF(34, 14), QPointF(54, 30), QPointF(32, 54), QPointF(20, 54)])
        p.drawPolygon(poly)
        p.drawLine(QPointF(22, 28), QPointF(42, 46))
        p.drawLine(QPointF(32, 54), QPointF(56, 54))
    elif name == "lasso":
        p.setPen(_pen(fg, 4))
        p.setBrush(Qt.NoBrush)
        p.drawEllipse(QRectF(8, 8, 48, 30))
        path = QPainterPath()
        path.moveTo(22, 36)
        path.cubicTo(18, 46, 28, 48, 24, 58)
        p.drawPath(path)
    elif name == "wand":
        p.setPen(_pen(fg, 5))
        p.drawLine(QPointF(10, 54), QPointF(38, 26))
        p.setPen(_pen(YELLOW, 3))
        cx, cy = 46, 18
        for i in range(8):
            a = i * math.pi / 4
            r1, r2 = 4, 11 if i % 2 == 0 else 8
            p.drawLine(QPointF(cx + r1 * math.cos(a), cy + r1 * math.sin(a)),
                       QPointF(cx + r2 * math.cos(a), cy + r2 * math.sin(a)))
    elif name == "sam":
        p.setPen(_pen(fg, 3.5))
        p.setBrush(Qt.NoBrush)
        p.drawRoundedRect(QRectF(8, 8, 48, 48), 6, 6)
        p.setPen(_pen(BLUE, 4))
        p.drawLine(QPointF(32, 16), QPointF(32, 26))
        p.drawLine(QPointF(32, 38), QPointF(32, 48))
        p.drawLine(QPointF(16, 32), QPointF(26, 32))
        p.drawLine(QPointF(38, 32), QPointF(48, 32))
        p.setPen(Qt.NoPen)
        p.setBrush(BLUE)
        p.drawEllipse(QPointF(32, 32), 3.5, 3.5)
    elif name == "magic":
        # Person mit Funkeln: Hintergrund entfernen
        p.setPen(Qt.NoPen)
        p.setBrush(fg)
        p.drawEllipse(QRectF(16, 8, 20, 20))
        path = QPainterPath()
        path.moveTo(6, 58)
        path.cubicTo(6, 36, 46, 36, 46, 58)
        path.closeSubpath()
        p.drawPath(path)
        p.setBrush(YELLOW)
        star = QPainterPath()
        cx, cy, r = 50, 16, 12
        for i in range(8):
            a = i * math.pi / 4 - math.pi / 2
            rr = r if i % 2 == 0 else r * 0.35
            pt = QPointF(cx + rr * math.cos(a), cy + rr * math.sin(a))
            star.moveTo(pt) if i == 0 else star.lineTo(pt)
        star.closeSubpath()
        p.drawPath(star)
    elif name == "open":
        p.setPen(_pen(fg, 3.5))
        p.setBrush(Qt.NoBrush)
        path = QPainterPath()
        path.moveTo(6, 16)
        path.lineTo(24, 16)
        path.lineTo(28, 22)
        path.lineTo(56, 22)
        path.lineTo(56, 52)
        path.lineTo(6, 52)
        path.closeSubpath()
        p.drawPath(path)
    elif name == "save":
        p.setPen(_pen(fg, 3.5))
        p.setBrush(Qt.NoBrush)
        p.drawRoundedRect(QRectF(8, 8, 48, 48), 4, 4)
        p.drawRect(QRectF(18, 8, 26, 14))
        p.drawRect(QRectF(16, 34, 32, 22))
    elif name == "undo" or name == "redo":
        p.save()
        if name == "redo":
            p.translate(64, 0)
            p.scale(-1, 1)
        p.setPen(_pen(fg, 4.5))
        p.setBrush(Qt.NoBrush)
        path = QPainterPath()
        path.moveTo(14, 26)
        path.lineTo(40, 26)
        path.cubicTo(58, 26, 58, 52, 40, 52)
        path.lineTo(24, 52)
        p.drawPath(path)
        p.setBrush(fg)
        p.drawPolygon(QPolygonF([QPointF(8, 26), QPointF(20, 16), QPointF(20, 36)]))
        p.restore()
    elif name == "compare":
        p.setPen(_pen(fg, 3.5))
        p.setBrush(Qt.NoBrush)
        p.drawRect(QRectF(8, 12, 48, 40))
        p.setBrush(fg)
        p.drawRect(QRectF(8, 12, 24, 40))
        p.setPen(_pen(BLUE, 4))
        p.drawLine(QPointF(32, 6), QPointF(32, 58))
    elif name == "fit":
        p.setPen(_pen(fg, 4))
        for (x, y, dx, dy) in ((8, 8, 1, 1), (56, 8, -1, 1), (8, 56, 1, -1), (56, 56, -1, -1)):
            p.drawLine(QPointF(x, y), QPointF(x + 14 * dx, y))
            p.drawLine(QPointF(x, y), QPointF(x, y + 14 * dy))
    elif name in ("zoom_in", "zoom_out"):
        p.setPen(_pen(fg, 4))
        p.setBrush(Qt.NoBrush)
        p.drawEllipse(QRectF(8, 8, 36, 36))
        p.drawLine(QPointF(40, 40), QPointF(56, 56))
        p.drawLine(QPointF(18, 26), QPointF(34, 26))
        if name == "zoom_in":
            p.drawLine(QPointF(26, 18), QPointF(26, 34))
    elif name == "batch":
        p.setPen(_pen(fg, 3.5))
        p.setBrush(Qt.NoBrush)
        for off in (16, 8, 0):
            p.drawRect(QRectF(8 + off, 24 - off, 32, 32))
    elif name == "models":
        p.setPen(_pen(fg, 3.5))
        p.setBrush(Qt.NoBrush)
        pts = [QPointF(14, 14), QPointF(50, 14), QPointF(32, 32), QPointF(14, 50), QPointF(50, 50)]
        for a, b in ((0, 2), (1, 2), (2, 3), (2, 4), (0, 3), (1, 4)):
            p.drawLine(pts[a], pts[b])
        p.setBrush(BLUE)
        p.setPen(Qt.NoPen)
        for pt in pts:
            p.drawEllipse(pt, 6, 6)
    elif name == "copy":
        p.setPen(_pen(fg, 3.5))
        p.setBrush(Qt.NoBrush)
        p.drawRoundedRect(QRectF(20, 20, 34, 38), 4, 4)
        p.drawRoundedRect(QRectF(10, 6, 34, 38), 4, 4)
    elif name == "remove_obj":
        p.setPen(_pen(fg, 3.5))
        p.setBrush(Qt.NoBrush)
        p.drawRect(QRectF(6, 10, 52, 44))
        p.setPen(Qt.NoPen)
        p.setBrush(QColor(RED.red(), RED.green(), RED.blue(), 220))
        p.drawEllipse(QRectF(20, 20, 24, 24))
        p.setBrush(YELLOW)
        p.drawEllipse(QRectF(44, 4, 14, 14))
    else:
        p.setPen(_pen(fg, 4))
        p.drawRect(QRectF(10, 10, 44, 44))


@lru_cache(maxsize=None)
def icon(name: str) -> QIcon:
    pm = QPixmap(64, 64)
    pm.fill(Qt.transparent)
    p = QPainter(pm)
    p.setRenderHint(QPainter.Antialiasing)
    _draw(name, p)
    p.end()
    return QIcon(pm)


def color_swatch(color: QColor, size: int = 16) -> QIcon:
    pm = QPixmap(size, size)
    pm.fill(color)
    p = QPainter(pm)
    p.setPen(QColor(0, 0, 0, 120))
    p.setBrush(QBrush(Qt.NoBrush))
    p.drawRect(0, 0, size - 1, size - 1)
    p.end()
    return QIcon(pm)
