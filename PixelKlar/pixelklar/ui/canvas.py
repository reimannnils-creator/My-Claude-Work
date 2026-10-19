"""Arbeitsfläche: Anzeige, Zoom/Verschieben, Vergleichsansicht und Werkzeugeingaben."""

from __future__ import annotations

import cv2
import numpy as np
from PySide6.QtCore import QPointF, QRect, QRectF, QSize, Qt, Signal
from PySide6.QtGui import (
    QBrush,
    QColor,
    QCursor,
    QImage,
    QPainter,
    QPainterPath,
    QPen,
    QPixmap,
    QTransform,
)
from PySide6.QtWidgets import QWidget

BRUSH_TOOLS = ("keep", "drop", "restore", "obj", "obj_erase")
VIEW_MODES = {
    "result": "Ergebnis",
    "original": "Original",
    "compare": "Vergleich",
    "mask": "Maske",
    "overlay": "Überlagerung",
}
CANVAS_BACKGROUNDS = {
    "checker": "Schachbrett",
    "checker_dark": "Schachbrett dunkel",
    "white": "Weiß",
    "black": "Schwarz",
    "gray": "Grau",
    "green": "Grün (Kontrolle)",
}


def _qimage(buf: np.ndarray, fmt: QImage.Format) -> QImage:
    h, w = buf.shape[:2]
    img = QImage(buf.data, w, h, buf.strides[0], fmt)
    img._buf = buf  # Speicher am Leben halten
    return img


class _Layer:
    """Bildebene: Speicherpuffer + QImage + verkleinerte Stufen (Mipmaps).

    Die Mipmaps sorgen dafür, dass große Bilder in verkleinerter Ansicht sauber
    (ohne Treppen/Moiré) und schnell gezeichnet werden.
    """

    def __init__(self, buf: np.ndarray, fmt: QImage.Format):
        self.buf = buf
        self.fmt = fmt
        self.img = _qimage(buf, fmt)
        self._mips: dict[int, tuple[np.ndarray, QImage, float, float]] = {}

    @property
    def shape(self):
        return self.buf.shape

    def invalidate(self, region=None) -> None:
        if region is None or not self._mips:
            self._mips.clear()
            return
        x0, y0, x1, y1 = region
        h, w = self.buf.shape[:2]
        for mb, _img, sx, sy in self._mips.values():
            mh, mw = mb.shape[:2]
            mx0, my0 = max(0, int(x0 * sx) - 1), max(0, int(y0 * sy) - 1)
            mx1, my1 = min(mw, int(np.ceil(x1 * sx)) + 1), min(mh, int(np.ceil(y1 * sy)) + 1)
            if mx1 <= mx0 or my1 <= my0:
                continue
            fx0, fy0 = int(mx0 / sx), int(my0 / sy)
            fx1, fy1 = min(w, int(np.ceil(mx1 / sx))), min(h, int(np.ceil(my1 / sy)))
            src = self.buf[fy0:fy1, fx0:fx1]
            if src.size == 0:
                continue
            mb[my0:my1, mx0:mx1] = cv2.resize(src, (mx1 - mx0, my1 - my0), interpolation=cv2.INTER_AREA)

    def get(self, zoom: float) -> tuple[QImage, float, float]:
        f = 1
        while f < 16 and zoom * f * 2 <= 1.0 + 1e-9:
            f *= 2
        if f == 1:
            return self.img, 1.0, 1.0
        mip = self._mips.get(f)
        if mip is None:
            h, w = self.buf.shape[:2]
            mw, mh = max(1, -(-w // f)), max(1, -(-h // f))
            mb = np.ascontiguousarray(cv2.resize(self.buf, (mw, mh), interpolation=cv2.INTER_AREA))
            mip = (mb, _qimage(mb, self.fmt), mw / w, mh / h)
            self._mips[f] = mip
        return mip[1], mip[2], mip[3]


class Canvas(QWidget):
    strokeBegin = Signal(str, QPointF)
    strokeMove = Signal(QPointF, QPointF)
    strokeEnd = Signal()
    lassoDone = Signal(list, object)
    wandClick = Signal(float, float, object)
    samClick = Signal(float, float, int)
    samBox = Signal(QRectF)
    cursorInfo = Signal(int, int)
    zoomChanged = Signal(float)
    filesDropped = Signal(list)
    brushResize = Signal(int)
    viewModeChanged = Signal(str)

    def __init__(self, parent=None):
        super().__init__(parent)
        self.setMouseTracking(True)
        self.setFocusPolicy(Qt.StrongFocus)
        self.setAcceptDrops(True)
        self.setMinimumSize(QSize(320, 240))
        self.setAttribute(Qt.WA_OpaquePaintEvent)

        self.tool = "pan"
        self.view_mode = "result"
        self.brush_radius = 30
        self.split = 0.5
        self.zoom = 1.0
        self.offset = QPointF(0, 0)
        self.bg_style = "checker"
        self.show_obj = True
        self.crop_rect: QRectF | None = None

        self._w = self._h = 0
        self._result: _Layer | None = None
        self._orig: _Layer | None = None
        self._mask: _Layer | None = None
        self._overlay: _Layer | None = None
        self._obj: _Layer | None = None
        self._sel: _Layer | None = None
        self.sam_points: list[tuple[float, float, int]] = []
        self.sam_box: QRectF | None = None
        self.busy_text = ""

        self._panning = False
        self._space = False
        self._pan_start = QPointF()
        self._pan_offset = QPointF()
        self._painting = False
        self._last_img_pos = QPointF()
        self._paint_tool = ""
        self._lasso: list[QPointF] = []
        self._drag_start: QPointF | None = None
        self._drag_button = Qt.LeftButton
        self._drag_mods = Qt.NoModifier
        self._drag_rect: QRectF | None = None
        self._drag_split = False
        self._mouse = QPointF(-1, -1)
        self._checker = self._make_checker(False)
        self._checker_dark = self._make_checker(True)
        self._fitted = False

    # ------------------------------------------------------------------ Daten setzen
    def clear(self) -> None:
        self._w = self._h = 0
        self._result = self._orig = self._mask = self._overlay = self._obj = self._sel = None
        self.sam_points = []
        self.sam_box = None
        self.update()

    def has_image(self) -> bool:
        return self._orig is not None

    def set_original(self, rgb: np.ndarray) -> None:
        h, w = rgb.shape[:2]
        new_size = (w, h) != (self._w, self._h)
        self._w, self._h = w, h
        self._orig = _Layer(np.ascontiguousarray(rgb), QImage.Format_RGB888)
        if new_size:
            buf = np.zeros((h, w, 4), np.uint8)
            buf[..., :3] = (235, 50, 60)
            self._obj = _Layer(buf, QImage.Format_RGBA8888)
            self._sel = None
            self._result = self._mask = self._overlay = None
            self._fitted = False
        self.update()

    def set_result(self, rgba: np.ndarray, alpha_u8: np.ndarray) -> None:
        self._result = _Layer(np.ascontiguousarray(rgba), QImage.Format_RGBA8888)
        self._mask = _Layer(np.ascontiguousarray(alpha_u8), QImage.Format_Grayscale8)
        h, w = alpha_u8.shape
        buf = np.empty((h, w, 4), np.uint8)
        buf[..., :3] = (255, 40, 40)
        buf[..., 3] = ((255 - alpha_u8.astype(np.uint16)) * 150 // 255).astype(np.uint8)
        self._overlay = _Layer(buf, QImage.Format_RGBA8888)
        if not self._fitted and self.isVisible():
            self.fit()
        self.update()

    def reset_result(self) -> None:
        """Verwirft das angezeigte Ergebnis (bis zur nächsten Berechnung wird das Original gezeigt)."""
        self._result = self._mask = self._overlay = None
        self.update()

    def alpha_at(self, x: int, y: int) -> int | None:
        if self._mask is None or not (0 <= y < self._mask.shape[0] and 0 <= x < self._mask.shape[1]):
            return None
        return int(self._mask.buf[y, x])

    def update_result_region(self, x0: int, y0: int, rgba: np.ndarray, alpha_u8: np.ndarray) -> None:
        """Schnelle Teilaktualisierung (z. B. während eines Pinselstrichs)."""
        if self._result is None or self._result.shape[:2] != (self._h, self._w):
            return
        h, w = alpha_u8.shape
        region = (x0, y0, x0 + w, y0 + h)
        self._result.buf[y0:y0 + h, x0:x0 + w] = rgba
        self._result.invalidate(region)
        if self._mask is not None:
            self._mask.buf[y0:y0 + h, x0:x0 + w] = alpha_u8
            self._mask.invalidate(region)
            self._overlay.buf[y0:y0 + h, x0:x0 + w, 3] = (
                (255 - alpha_u8.astype(np.uint16)) * 150 // 255).astype(np.uint8)
            self._overlay.invalidate(region)
        self.update(self._widget_rect(QRectF(x0, y0, w, h)).adjusted(-2, -2, 2, 2))

    def set_obj_mask(self, obj: np.ndarray, region=None) -> None:
        if self._obj is None or self._obj.shape[:2] != obj.shape:
            return
        buf = self._obj.buf
        if region is None:
            buf[..., 3] = obj // 2 + (obj > 0) * 30
            self._obj.invalidate()
            self.update()
        else:
            x0, y0, x1, y1 = region
            o = obj[y0:y1, x0:x1]
            buf[y0:y1, x0:x1, 3] = o // 2 + (o > 0) * 30
            self._obj.invalidate(region)
            self.update(self._widget_rect(QRectF(x0, y0, x1 - x0, y1 - y0)).adjusted(-2, -2, 2, 2))

    def set_selection(self, sel: np.ndarray | None) -> None:
        if sel is None:
            self._sel = None
        else:
            h, w = sel.shape
            buf = np.empty((h, w, 4), np.uint8)
            buf[..., :3] = (40, 200, 255)
            buf[..., 3] = (sel.astype(np.uint16) * 120 // 255).astype(np.uint8)
            # Kontur hervorheben
            edge = (sel > 127).astype(np.uint8)
            border = cv2.morphologyEx(edge, cv2.MORPH_GRADIENT, np.ones((3, 3), np.uint8)) > 0
            buf[border] = (255, 255, 255, 255)
            self._sel = _Layer(buf, QImage.Format_RGBA8888)
        self.update()

    def set_busy(self, text: str) -> None:
        self.busy_text = text
        self.update()

    # ------------------------------------------------------------------ Ansicht
    def set_view_mode(self, mode: str) -> None:
        if mode in VIEW_MODES and mode != self.view_mode:
            self.view_mode = mode
            self.viewModeChanged.emit(mode)
            self.update()

    def set_tool(self, tool: str) -> None:
        self.tool = tool
        self._lasso = []
        self._update_cursor()
        self.update()

    def set_background_style(self, style: str) -> None:
        self.bg_style = style
        self.update()

    def fit(self) -> None:
        if not self._w:
            return
        margin = 20
        avail_w, avail_h = max(1, self.width() - 2 * margin), max(1, self.height() - 2 * margin)
        self.zoom = min(avail_w / self._w, avail_h / self._h, 4.0)
        self._center()
        self._fitted = True
        self.zoomChanged.emit(self.zoom)
        self.update()

    def set_zoom(self, z: float, anchor: QPointF | None = None) -> None:
        z = float(np.clip(z, 0.02, 32.0))
        if anchor is None:
            anchor = QPointF(self.width() / 2, self.height() / 2)
        img_pt = self.to_image(anchor)
        self.zoom = z
        self.offset = QPointF(anchor.x() - img_pt.x() * z, anchor.y() - img_pt.y() * z)
        self.zoomChanged.emit(self.zoom)
        self.update()

    def zoom_by(self, factor: float, anchor: QPointF | None = None) -> None:
        self.set_zoom(self.zoom * factor, anchor)

    def _center(self) -> None:
        self.offset = QPointF((self.width() - self._w * self.zoom) / 2, (self.height() - self._h * self.zoom) / 2)

    def to_image(self, p: QPointF) -> QPointF:
        return QPointF((p.x() - self.offset.x()) / self.zoom, (p.y() - self.offset.y()) / self.zoom)

    def _widget_rect(self, r: QRectF) -> QRect:
        return QRectF(self.offset.x() + r.x() * self.zoom, self.offset.y() + r.y() * self.zoom,
                      r.width() * self.zoom, r.height() * self.zoom).toAlignedRect()

    def _image_rect_widget(self) -> QRectF:
        return QRectF(self.offset.x(), self.offset.y(), self._w * self.zoom, self._h * self.zoom)

    # ------------------------------------------------------------------ Zeichnen
    @staticmethod
    def _make_checker(dark: bool) -> QBrush:
        pm = QPixmap(16, 16)
        a, b = (QColor(58, 58, 58), QColor(78, 78, 78)) if dark else (QColor(255, 255, 255), QColor(204, 204, 204))
        pm.fill(a)
        p = QPainter(pm)
        p.fillRect(0, 0, 8, 8, b)
        p.fillRect(8, 8, 8, 8, b)
        p.end()
        return QBrush(pm)

    def _bg_brush(self) -> QBrush:
        return {
            "checker": self._checker,
            "checker_dark": self._checker_dark,
            "white": QBrush(QColor(255, 255, 255)),
            "black": QBrush(QColor(0, 0, 0)),
            "gray": QBrush(QColor(128, 128, 128)),
            "green": QBrush(QColor(0, 200, 70)),
        }.get(self.bg_style, self._checker)

    def paintEvent(self, ev) -> None:  # noqa: N802
        p = QPainter(self)
        p.fillRect(self.rect(), self.palette().window().color().darker(125))
        if not self._orig:
            self._paint_placeholder(p)
            p.end()
            return
        img_rect = self._image_rect_widget()
        visible = img_rect.intersected(QRectF(self.rect()))
        smooth = self.zoom < 2.0
        p.setRenderHint(QPainter.SmoothPixmapTransform, smooth)
        tr = QTransform(self.zoom, 0, 0, self.zoom, self.offset.x(), self.offset.y())

        def draw_layer(layer: _Layer | None, clip: QRectF | None = None):
            if layer is None:
                return
            img, sx, sy = layer.get(self.zoom)
            p.save()
            if clip is not None:
                p.setClipRect(clip)
            # nur den sichtbaren Ausschnitt zeichnen
            src = QRectF(self.to_image(visible.topLeft()), self.to_image(visible.bottomRight()))
            src = src.adjusted(-2, -2, 2, 2).intersected(QRectF(0, 0, self._w, self._h))
            p.setTransform(tr)
            p.drawImage(src, img, QRectF(src.x() * sx, src.y() * sy, src.width() * sx, src.height() * sy))
            p.restore()

        mode = self.view_mode
        result = self._result
        if mode in ("result", "compare") and result is not None:
            if mode == "compare":
                split_x = img_rect.left() + img_rect.width() * self.split
                left = QRectF(img_rect.left(), img_rect.top(), split_x - img_rect.left(), img_rect.height())
                right = QRectF(split_x, img_rect.top(), img_rect.right() - split_x, img_rect.height())
                draw_layer(self._orig, left)
                p.save()
                p.setClipRect(right)
                p.fillRect(visible, self._bg_brush())
                p.restore()
                draw_layer(result, right)
            else:
                p.fillRect(visible, self._bg_brush())
                draw_layer(result)
        elif mode == "mask" and self._mask is not None:
            draw_layer(self._mask)
        elif mode == "overlay" and self._overlay is not None:
            draw_layer(self._orig)
            draw_layer(self._overlay)
        else:
            draw_layer(self._orig)

        if self.show_obj and self._obj is not None and mode != "mask":
            draw_layer(self._obj)
        if self._sel is not None:
            draw_layer(self._sel)

        # Rahmen
        p.setPen(QPen(QColor(0, 0, 0, 90), 1))
        p.setBrush(Qt.NoBrush)
        p.drawRect(img_rect.adjusted(-0.5, -0.5, 0.5, 0.5))

        if mode == "compare":
            self._paint_split(p, img_rect)
        if self.crop_rect is not None and mode in ("result", "compare"):
            self._paint_crop(p)
        self._paint_tool_overlays(p)
        if self.busy_text:
            self._paint_busy(p)
        p.end()

    def _paint_placeholder(self, p: QPainter) -> None:
        r = self.rect().adjusted(40, 40, -40, -40)
        pen = QPen(self.palette().text().color(), 2, Qt.DashLine)
        pen.setColor(QColor(140, 145, 155))
        p.setPen(pen)
        p.setBrush(Qt.NoBrush)
        p.drawRoundedRect(r, 16, 16)
        f = p.font()
        f.setPointSize(f.pointSize() + 5)
        f.setBold(True)
        p.setFont(f)
        p.setPen(QColor(170, 175, 185))
        p.drawText(r.adjusted(0, -40, 0, -40), Qt.AlignCenter, "Bild hierher ziehen")
        f.setPointSize(f.pointSize() - 5)
        f.setBold(False)
        p.setFont(f)
        p.drawText(r.adjusted(0, 30, 0, 30), Qt.AlignCenter,
                   "oder Strg+O zum Öffnen  ·  Strg+V zum Einfügen aus der Zwischenablage")

    def _paint_split(self, p: QPainter, img_rect: QRectF) -> None:
        x = img_rect.left() + img_rect.width() * self.split
        p.setPen(QPen(QColor(255, 255, 255, 230), 2))
        p.drawLine(QPointF(x, img_rect.top()), QPointF(x, img_rect.bottom()))
        cy = min(max(img_rect.center().y(), 30), self.height() - 30)
        p.setBrush(QColor(64, 156, 255))
        p.setPen(QPen(QColor(255, 255, 255), 2))
        p.drawEllipse(QPointF(x, cy), 14, 14)
        p.setPen(QPen(QColor(255, 255, 255), 2))
        p.drawLine(QPointF(x - 6, cy), QPointF(x - 2, cy - 4))
        p.drawLine(QPointF(x - 6, cy), QPointF(x - 2, cy + 4))
        p.drawLine(QPointF(x + 6, cy), QPointF(x + 2, cy - 4))
        p.drawLine(QPointF(x + 6, cy), QPointF(x + 2, cy + 4))
        f = p.font()
        f.setBold(True)
        p.setFont(f)
        for text, align_x in (("Original", img_rect.left() + 10), ("Ergebnis", img_rect.right() - 80)):
            p.setPen(QColor(0, 0, 0, 160))
            p.drawText(QPointF(align_x + 1, img_rect.top() + 23), text)
            p.setPen(QColor(255, 255, 255))
            p.drawText(QPointF(align_x, img_rect.top() + 22), text)

    def _paint_crop(self, p: QPainter) -> None:
        r = QRectF(self._widget_rect(self.crop_rect))
        outer = QPainterPath()
        outer.addRect(QRectF(self.rect()))
        inner = QPainterPath()
        inner.addRect(r)
        p.setPen(Qt.NoPen)
        p.setBrush(QColor(0, 0, 0, 90))
        p.drawPath(outer.subtracted(inner))
        pen = QPen(QColor(255, 210, 60), 1.5, Qt.DashLine)
        p.setPen(pen)
        p.setBrush(Qt.NoBrush)
        p.drawRect(r)

    def _paint_tool_overlays(self, p: QPainter) -> None:
        p.setRenderHint(QPainter.Antialiasing, True)
        tr = QTransform(self.zoom, 0, 0, self.zoom, self.offset.x(), self.offset.y())
        # Lasso
        if self._lasso:
            pts = [tr.map(pt) for pt in self._lasso]
            path = QPainterPath(pts[0])
            for pt in pts[1:]:
                path.lineTo(pt)
            p.setPen(QPen(QColor(0, 0, 0), 3))
            p.setBrush(Qt.NoBrush)
            p.drawPath(path)
            p.setPen(QPen(QColor(255, 255, 255), 1.5, Qt.DashLine))
            p.drawPath(path)
        # Rechteck (KI-Auswahl)
        rect = self._drag_rect or self.sam_box
        if rect is not None:
            wr = QRectF(tr.map(rect.topLeft()), tr.map(rect.bottomRight()))
            p.setPen(QPen(QColor(0, 0, 0), 3))
            p.setBrush(Qt.NoBrush)
            p.drawRect(wr)
            p.setPen(QPen(QColor(64, 200, 255), 1.5, Qt.DashLine))
            p.drawRect(wr)
        # SAM-Punkte
        for x, y, lab in self.sam_points:
            c = tr.map(QPointF(x, y))
            p.setPen(QPen(QColor(255, 255, 255), 2))
            p.setBrush(QColor(60, 200, 110) if lab else QColor(230, 70, 70))
            p.drawEllipse(c, 7, 7)
            p.setPen(QPen(QColor(255, 255, 255), 2))
            p.drawLine(QPointF(c.x() - 3.5, c.y()), QPointF(c.x() + 3.5, c.y()))
            if lab:
                p.drawLine(QPointF(c.x(), c.y() - 3.5), QPointF(c.x(), c.y() + 3.5))
        # Pinselvorschau
        if self.tool in BRUSH_TOOLS and self._mouse.x() >= 0 and not self._panning and not self._space:
            r = self.brush_radius * self.zoom
            color = {"keep": QColor(80, 220, 120), "drop": QColor(240, 80, 80), "obj": QColor(255, 90, 90),
                     "restore": QColor(255, 255, 255), "obj_erase": QColor(255, 255, 255)}[self.tool]
            p.setBrush(Qt.NoBrush)
            p.setPen(QPen(QColor(0, 0, 0, 160), 3))
            p.drawEllipse(self._mouse, r, r)
            p.setPen(QPen(color, 1.5))
            p.drawEllipse(self._mouse, r, r)

    def _paint_busy(self, p: QPainter) -> None:
        f = p.font()
        f.setBold(True)
        p.setFont(f)
        fm = p.fontMetrics()
        w = fm.horizontalAdvance(self.busy_text) + 40
        r = QRectF((self.width() - w) / 2, 16, w, 36)
        p.setPen(Qt.NoPen)
        p.setBrush(QColor(20, 22, 26, 210))
        p.drawRoundedRect(r, 18, 18)
        p.setPen(QColor(255, 255, 255))
        p.drawText(r, Qt.AlignCenter, self.busy_text)

    # ------------------------------------------------------------------ Eingaben
    def _update_cursor(self) -> None:
        if self._panning:
            self.setCursor(Qt.ClosedHandCursor)
        elif self.tool == "pan" or self._space:
            self.setCursor(Qt.OpenHandCursor)
        elif self.tool in BRUSH_TOOLS:
            self.setCursor(Qt.CrossCursor)
        elif self.tool == "wand":
            self.setCursor(Qt.PointingHandCursor)
        else:
            self.setCursor(Qt.CrossCursor)

    def _near_split(self, pos: QPointF) -> bool:
        if self.view_mode != "compare" or not self._w:
            return False
        r = self._image_rect_widget()
        x = r.left() + r.width() * self.split
        return abs(pos.x() - x) < 10 and r.top() <= pos.y() <= r.bottom()

    def mousePressEvent(self, ev) -> None:  # noqa: N802
        pos = ev.position()
        if not self._w:
            return
        if ev.button() == Qt.MiddleButton or (ev.button() == Qt.LeftButton and (self.tool == "pan" or self._space)):
            self._panning = True
            self._pan_start = pos
            self._pan_offset = QPointF(self.offset)
            self._update_cursor()
            return
        if ev.button() == Qt.LeftButton and self._near_split(pos):
            self._drag_split = True
            return
        ip = self.to_image(pos)
        if self.tool in BRUSH_TOOLS and ev.button() in (Qt.LeftButton, Qt.RightButton):
            tool = self.tool
            if ev.button() == Qt.RightButton:
                tool = {"keep": "drop", "drop": "keep", "obj": "obj_erase", "obj_erase": "obj"}.get(tool, tool)
            self._painting = True
            self._paint_tool = tool
            self._last_img_pos = ip
            self.strokeBegin.emit(tool, ip)
            self.strokeMove.emit(ip, ip)
        elif self.tool == "lasso" and ev.button() == Qt.LeftButton:
            self._lasso = [ip]
        elif self.tool == "wand" and ev.button() == Qt.LeftButton:
            self.wandClick.emit(ip.x(), ip.y(), ev.modifiers())
        elif self.tool == "sam" and ev.button() in (Qt.LeftButton, Qt.RightButton):
            self._drag_start = ip
            self._drag_button = ev.button()
            self._drag_mods = ev.modifiers()

    def mouseMoveEvent(self, ev) -> None:  # noqa: N802
        pos = ev.position()
        self._mouse = pos
        if self._panning:
            d = pos - self._pan_start
            self.offset = self._pan_offset + d
            self.update()
            return
        if self._drag_split:
            r = self._image_rect_widget()
            self.split = float(np.clip((pos.x() - r.left()) / max(1.0, r.width()), 0.0, 1.0))
            self.update()
            return
        ip = self.to_image(pos)
        if self._w:
            x, y = int(ip.x()), int(ip.y())
            if 0 <= x < self._w and 0 <= y < self._h:
                self.cursorInfo.emit(x, y)
            else:
                self.cursorInfo.emit(-1, -1)
        if self._painting:
            self.strokeMove.emit(self._last_img_pos, ip)
            self._last_img_pos = ip
        elif self._lasso:
            if (ip - self._lasso[-1]).manhattanLength() * self.zoom > 2:
                self._lasso.append(ip)
            self.update()
        elif self._drag_start is not None:
            if (ip - self._drag_start).manhattanLength() * self.zoom > 6:
                self._drag_rect = QRectF(self._drag_start, ip).normalized()
            self.update()
        if self.tool in BRUSH_TOOLS:
            self.update()
        elif self._near_split(pos):
            self.setCursor(Qt.SplitHCursor)
        else:
            self._update_cursor()

    def mouseReleaseEvent(self, ev) -> None:  # noqa: N802
        if self._panning and ev.button() in (Qt.MiddleButton, Qt.LeftButton):
            self._panning = False
            self._update_cursor()
            return
        if self._drag_split:
            self._drag_split = False
            return
        if self._painting:
            self._painting = False
            self.strokeEnd.emit()
        elif self._lasso:
            pts = [(p.x(), p.y()) for p in self._lasso]
            self._lasso = []
            self.update()
            if len(pts) >= 3:
                self.lassoDone.emit(pts, ev.modifiers())
        elif self._drag_start is not None:
            start, rect = self._drag_start, self._drag_rect
            self._drag_start = None
            self._drag_rect = None
            if rect is not None and rect.width() > 2 and rect.height() > 2:
                self.samBox.emit(rect)
            else:
                negative = self._drag_button == Qt.RightButton or bool(self._drag_mods & Qt.AltModifier)
                self.samClick.emit(start.x(), start.y(), 0 if negative else 1)
            self.update()

    def leaveEvent(self, ev) -> None:  # noqa: N802
        self._mouse = QPointF(-1, -1)
        self.cursorInfo.emit(-1, -1)
        self.update()

    def wheelEvent(self, ev) -> None:  # noqa: N802
        if not self._w:
            return
        delta = ev.angleDelta().y() or ev.angleDelta().x()
        if ev.modifiers() & (Qt.ShiftModifier | Qt.AltModifier):
            self.brushResize.emit(1 if delta > 0 else -1)
            self.update()
            return
        factor = 1.15 ** (delta / 120.0)
        self.zoom_by(factor, ev.position())

    def keyPressEvent(self, ev) -> None:  # noqa: N802
        if ev.key() == Qt.Key_Space and not ev.isAutoRepeat():
            self._space = True
            self._update_cursor()
            self.update()
            return
        super().keyPressEvent(ev)

    def keyReleaseEvent(self, ev) -> None:  # noqa: N802
        if ev.key() == Qt.Key_Space and not ev.isAutoRepeat():
            self._space = False
            self._update_cursor()
            self.update()
            return
        super().keyReleaseEvent(ev)

    def resizeEvent(self, ev) -> None:  # noqa: N802
        if self._w and not self._fitted:
            self.fit()
        super().resizeEvent(ev)

    def enterEvent(self, ev) -> None:  # noqa: N802
        self.setFocus(Qt.MouseFocusReason)
        self._update_cursor()

    # Drag & Drop
    def dragEnterEvent(self, ev) -> None:  # noqa: N802
        if ev.mimeData().hasUrls() or ev.mimeData().hasImage():
            ev.acceptProposedAction()

    def dropEvent(self, ev) -> None:  # noqa: N802
        paths = [u.toLocalFile() for u in ev.mimeData().urls() if u.isLocalFile()]
        if paths:
            self.filesDropped.emit(paths)
            ev.acceptProposedAction()

    def cursor_pos_image(self) -> QPointF:
        return self.to_image(QPointF(self.mapFromGlobal(QCursor.pos())))
