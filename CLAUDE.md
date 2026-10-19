# Stimme – Projekt-Leitplanken (für alle Agenten)

Deutsches TTS+STT **komplett von Grund auf**, **ohne vortrainierte Modelle**. Verbindlich: `docs/ARCHITEKTUR.md` (Schnittstellen,
Datenformate, Trainings-Konventionen, CPU-Policy) – **zuerst lesen**.

* Python: `/home/user/.venv-stimme/bin/python` (torch CPU, numpy, scipy, soundfile, pyarrow, fastapi, numba, pytest). Paket ist editable installiert (`import stimme`).
* Daten/Läufe liegen in `$STIMME_DATA` (= `/home/user/stimme-data`), **nie** ins Repo. Rohdaten: `raw/{thorsten,mls_de,wiki_de}` (Parquet).
* Rechner: 4 Kerne, AMX-bf16, keine GPU. **Andere Agenten teilen sich die Kerne**: Smoke-Tests mit `OMP_NUM_THREADS=1`, ≤2 min. Lange Jobs nur mit `scripts/run_bg.sh`.
* Du besitzt nur die Dateien, die dir im Auftrag zugewiesen sind. Fremde Module nur lesen/importieren (Signaturen aus ARCHITEKTUR.md §5). Wenn eine fremde Datei noch fehlt: weiterarbeiten, später erneut prüfen, notfalls klar dokumentierten Platzhalter nutzen.
* Keine Git-Befehle (kein commit/push) – das macht der Orchestrator.
* Bezeichner Englisch; Docstrings, Kommentare, CLI-/UI-Texte und Doku Deutsch. Kommentare knapp und nur wo nötig.
* Tests unter `tests/` (pytest, schnell, deterministisch, ohne Netz, ohne echte Trainingsdaten als Pflichtvoraussetzung – echte Daten nur als zusätzlicher Smoke-Test mit `skipif`).
* Berichte ehrlich: Gemessenes mit Zahlen, Fehlschläge/Unsicherheiten offen benennen, nichts beschönigen.
