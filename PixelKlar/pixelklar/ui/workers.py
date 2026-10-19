"""Hintergrundaufgaben über QThreadPool mit Signalen in den GUI-Thread."""

from __future__ import annotations

import threading
import traceback
from typing import Any, Callable

from PySide6.QtCore import QObject, QRunnable, QThreadPool, Signal


class _Signals(QObject):
    done = Signal(object)
    failed = Signal(str, str)        # Meldung, Traceback
    progress = Signal(int, int, str)


class Task(QRunnable):
    """Führt fn(task) in einem Pool-Thread aus. fn kann task.report() und task.cancelled nutzen."""

    _alive: set["Task"] = set()

    def __init__(self, fn: Callable[["Task"], Any]):
        super().__init__()
        self.fn = fn
        self.signals = _Signals()
        self.cancel_event = threading.Event()
        self.setAutoDelete(False)

    @property
    def cancelled(self) -> bool:
        return self.cancel_event.is_set()

    def cancel(self) -> None:
        self.cancel_event.set()

    def report(self, done: int, total: int, text: str = "") -> None:
        try:
            self.signals.progress.emit(int(done), int(total), text)
        except RuntimeError:
            pass

    def run(self) -> None:  # noqa: D401 – Qt-API
        try:
            try:
                result = self.fn(self)
            except Exception as exc:  # noqa: BLE001
                self.signals.failed.emit(str(exc) or exc.__class__.__name__, traceback.format_exc())
            else:
                self.signals.done.emit(result)
        except RuntimeError:
            pass  # Programm wird gerade beendet – Empfänger existiert nicht mehr
        finally:
            Task._alive.discard(self)


def run_task(
    fn: Callable[[Task], Any],
    on_done: Callable[[Any], None] | None = None,
    on_error: Callable[[str, str], None] | None = None,
    on_progress: Callable[[int, int, str], None] | None = None,
    pool: QThreadPool | None = None,
) -> Task:
    task = Task(fn)
    if on_done:
        task.signals.done.connect(on_done)
    if on_error:
        task.signals.failed.connect(on_error)
    if on_progress:
        task.signals.progress.connect(on_progress)
    Task._alive.add(task)
    (pool or QThreadPool.globalInstance()).start(task)
    return task


_render_pool: QThreadPool | None = None


def render_pool() -> QThreadPool:
    """Eigener Pool (1 Thread) für Vorschauberechnungen, damit KI-Aufgaben ihn nicht blockieren."""
    global _render_pool
    if _render_pool is None:
        _render_pool = QThreadPool()
        _render_pool.setMaxThreadCount(1)
    return _render_pool
