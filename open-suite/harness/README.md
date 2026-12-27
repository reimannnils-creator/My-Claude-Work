# OpenHarness

OpenHarness ist ein Chat- und Agentenarbeitsplatz. Er läuft auf drei Wegen:

- als Desktop-App für Windows, macOS und Linux,
- als lokaler Web-Server,
- als claude.ai-Artefakt.

Die Oberfläche in `web/` ist überall dieselbe. Der Kern in `core/` läuft in Node: im Server oder im Electron-Hauptprozess.

## Starten

```bash
cd open-suite/harness
npm install
```

Web: lokaler Server. Schlüssel liegen nur im Arbeitsspeicher und sind an die Browser-Sitzung gebunden.

```bash
npm run web
```

Danach http://127.0.0.1:8790 öffnen. Optionen: `-- --port 8790 --host 127.0.0.1 --data ~/.openharness-web`.

Desktop (Entwicklung):

```bash
npm run desktop
```

Tests: Adapter, Systemprompt, Agentenschleife, Freigaben, Prüfpunkte und Stopp.

```bash
npm test
```

## Bauen

| Ziel | Befehl | Ergebnis in `dist/` |
|---|---|---|
| Linux x64 | `npm run dist:linux` | `OpenHarness-1.0.0-linux-x86_64.AppImage`, `…-linux-x64.tar.gz` |
| Windows x64 | `npm run dist:win` | `OpenHarness-1.0.0-windows-x64.zip` |
| macOS arm64 + x64 | `npm run dist:mac` | `OpenHarness-1.0.0-macos-arm64.zip`, `…-macos-x64.zip` |

Die Builds sind nicht signiert:
- **macOS:** Beim ersten Start Rechtsklick › Öffnen, oder `xattr -dr com.apple.quarantine OpenHarness.app`.
- **Windows:** SmartScreen fragt nach einer Bestätigung.

## Aufbau

| Pfad | Inhalt |
|---|---|
| `core/providers.mjs` | BYOK-Adapter (Modelllisten kommen live vom Anbieter; die Herkunftsregel filtert xAI und Anbieter aus China):<br>• Anthropic: offizielles SDK `@anthropic-ai/sdk`, `system`-Parameter, adaptives Denken, serverseitige Ersatzmodelle bei Ablehnung<br>• OpenAI, Scaleway und lokal: OpenAI-kompatibel, `system` als erste Nachricht<br>• Google Gemini: `systemInstruction`<br>• ElevenLabs: Sprachausgabe und Spracherkennung |
| `core/systemprompt.mjs`, `prompts/openharness-system-v1.4.0.md` | Versionierter Runtime-Systemprompt. Er wird bei jedem Lauf aus den echten Werkzeugen, Modellfähigkeiten, Projektgrenzen und Freigaben gebaut. |
| `core/engine.mjs` | Sitzungen (fortsetzbar, nach jedem Schritt gespeichert), Agentenschleife, Freigaben (einmal, für diesen Chat, ablehnen), Prüfpunkte und Zurücksetzen, Stopp. |
| `core/tools.mjs` | Dateien (lesen, schreiben, bearbeiten mit Diff), glob/grep, Shell (Zeitlimit, keine Schlüssel in der Umgebung), Git (status, diff, log, commit, branch), web_fetch, Skills. |
| `core/mcp.mjs` | MCP-Client für stdio-Server (`.openharness/mcp.json`). |
| `core/local.mjs` | Lokale Modelle: Download mit Fortschritt, Abbruch, Fortsetzen, SHA-256- und Speicherprüfung; llama.cpp b13525, whisper.cpp, Piper. |
| `core/dive.mjs` | Dive für Windows und Linux: Quellen und Freigaben. Dazu die Browserwerkzeuge für alle Systeme: strukturiertes Lesen mit stabilen Referenzen, Analyse, geprüfte Skripte in einer isolierten Welt, CSV/JSON-Export mit Quellen. |
| `core/divelink.mjs` | Leitung zur Mac-App Dive (`../dive`): öffnen, schließen, Zustand, abgegebene Aufgaben. Ein Unix-Socket im Benutzerordner. |
| `server/server.mjs` | Lokaler Web-Server mit sitzungsgebundenen Schlüsseln. |
| `desktop/` | Electron-Hauptprozess (`safeStorage` für Schlüssel), Preload-Brücke. |
| `web/` | Oberfläche (für alle Hosts gleich), `local.js` (lokale Modelle), `dive.js` und `swirl.js` (Dive). |
| `catalog/models.json` | 50 geprüfte Modelle mit ID, Lizenz, Quelle, Größe, RAM/VRAM, Plattformen, Laufzeit und SHA-256. |
