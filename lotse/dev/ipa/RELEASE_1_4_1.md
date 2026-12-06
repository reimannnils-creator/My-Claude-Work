# Lotse 1.4.1 (06.12.2026)

Korrektur zu 1.4: Beim Start stürzte die App ab (weißer Bildschirm, Ende nach etwa einer Sekunde).
Ursache: Das Paket enthielt kein llama.framework und keinen Suchpfad dafür (dyld: „Library not loaded: @rpath/llama.framework/llama“).

- `dev/ipa/embed_llama.sh` bettet das Framework ein, signiert es und prüft alle dyld-Abhängigkeiten (IPA, Simulator-Build, Diagnose).
- `Package.swift`: Version 1.4.1, Suchpfad `@executable_path/Frameworks` über linkerSettings.
- Neu: Kurzbefehle-Bausteine „Modell fragen“ und „Bild erzeugen“ (`App/ShortcutsIntents.swift`), Auswahl zwischen Offline-Modell und API-Modell im Baustein.
- Prüfung vor dem Einreichen: Diagnose-Lauf (`lotse-diag.yml`, Auslöser `[diag]`): normaler Start im Simulator ohne Absturz, Paketprüfung des Geräte-Archivs.
