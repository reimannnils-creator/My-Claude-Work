"""Gemeinsame Basis für serialisierbare Einstellungs-Datenklassen."""

from __future__ import annotations

from dataclasses import asdict, fields


class Params:
    """Mixin für Dataclasses: Umwandlung von/nach dict (JSON, QSettings, Presets)."""

    def to_dict(self) -> dict:
        return asdict(self)  # type: ignore[arg-type]

    @classmethod
    def from_dict(cls, data: dict | None):
        obj = cls()  # type: ignore[call-arg]
        if not data:
            return obj
        for f in fields(obj):  # type: ignore[arg-type]
            if f.name not in data:
                continue
            default = getattr(obj, f.name)
            value = data[f.name]
            try:
                if isinstance(default, bool):
                    value = value in (True, "true", "True", 1, "1")
                elif isinstance(default, tuple):
                    value = tuple(type(d)(v) for d, v in zip(default, value, strict=False))
                    if len(value) != len(default):
                        continue
                elif isinstance(default, (int, float, str)):
                    value = type(default)(value)
                setattr(obj, f.name, value)
            except (TypeError, ValueError):
                pass
        return obj

    def key(self) -> tuple:
        return tuple(repr(v) for v in asdict(self).values())  # type: ignore[arg-type]
