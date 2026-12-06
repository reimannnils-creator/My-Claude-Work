# better/vok 2.1 (06.12.2026)

- Acht neue Offline-Modelle (MLX): Qwen3 0,6B/1,7B/4B/8B, Llama 3.2 1B/3B, Qwen2.5 1,5B/3B, Phi-3.5 mini. Anzeige nur, wenn der Arbeitsspeicher des Geräts reicht (`EngineKind.fitsThisDevice`).
- Widget-Erweiterung `BetterVokWidgets` (Serie, Tagesziel, fällige Wörter; Home- und Sperrbildschirm). Datenaustausch App -> Widget über die gemeinsame Schlüsselbund-Gruppe `<TEAM>.com.nilsreimann.bettervok.shared` (kein App-Group-Eintrag nötig). URL-Schema `bettervok://`.
- Signierung: zwei Profile pro Lauf (`tools/asc_sign_multi.py`), Auslöser `[ipa-upload]`.
