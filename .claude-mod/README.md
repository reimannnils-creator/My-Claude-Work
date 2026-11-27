# jelly-design-mod

Claude-Code-Mod im Jelly-Look für dieses Projekt (Jelly Design: `jelly.html` + `templates/*.js`).

## Was er macht
- **Theme:** neutrales Weiß/Dunkelgrau, Grün (`#5C9422`, Körper `#96CE40`) nur als Akzent.
- **Banner über dem Prompt:** `🪼 Jelly · Branch · geänderte Dateien`, dazu die laufende Tool-Aktion mit pulsierenden Punkten (nur während ein Turn läuft).
- **Klare Tool-Zeilen:** Statuszeile zeigt „liest …“, „ändert …“, „führt aus: …“, „sucht …“.
- **Toasts:** bereit, Fehler eines Tools, „N Datei(en) geändert“ am Turn-Ende.
- **Quick-Actions:** Buttons *Check*, *Diff*, *×* (Banner ausblenden) und Slash-Befehle
  `/jelly-check` (Syntax von `jelly.html` und `templates/*.js`), `/jelly-diff` (`git diff --stat`), `/jelly-status`.

## Aktivieren
```bash
CLAUDE_CODE_PLUGIN_DIRS=./.claude-mod claude        # oder
claude --plugin-dir ./.claude-mod
```
In einer laufenden Sitzung nach Änderungen: `/reload-plugins`.

## Prüfen
```bash
claude plugin validate ./.claude-mod
```

## Anpassen (`hooks/register.tsx`, Kopf der Datei)
- `NAME`, `FRAMES`, `TICK_MS`: Name und Animation (Punkte-Pulsieren, Tempo).
- `makeColors({...})`: Palette für Hell/Dunkel.
- `CHECK_CMD`: Befehl für `/jelly-check`.
- Weitere Befehle: `$.command.register` in `session.start` plus Zweig in `command.run`.
