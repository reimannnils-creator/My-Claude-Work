# Linux-Prüfungen (ohne Mac)

Nur Hilfen, um beim Entwickeln ohne Xcode Fehler zu finden. Sie ersetzen **keinen** Build auf einem Mac.
Voraussetzung: Swift 6.x für Linux (Pfad `/opt/swift/usr/bin`), für den SVG-Test zusätzlich Python mit `playwright`, `pillow`, `numpy`.

1. `./build_stubs.sh`   Attrappen der Apple-Frameworks bauen (Signaturen aus dem Gedächtnis nachgebaut, daher Fehlerquelle: falsche Attrappe).
2. `./check.sh`         Typprüfung von Core, Domain, AI, Services (44 Dateien). Leere Ausgabe = keine Fehler.
3. `./run_svgtest.sh`   Echter SVG-Parser der App gegen Chromium: alle 107 Grafiken, Pixelvergleich.
4. `./run_logic.sh`     Führt die echte Logik aus (Serie, Winterschlaf, Pilze, Lichtstrahl, alter Spielstand, Erinnerungen; v3: zwei Lesungen, vier Analysen, Info-Tabelle, Lektionsplaner mit 20 Arten, KI-Aufgaben-Prüfung, Zahlen und Erklärungen; v4: Laden, Figuren je Fach): 118 Einzelprüfungen. Braucht vorher `build_stubs.sh`.

Nicht abgedeckt: alle SwiftUI-Dateien (UI, Features, Art/SVGRenderer, Art/SVGView, Mascot/Chest/Flame), echte Frameworks (Speech, AVFoundation, Vision), MLX-Paket.
