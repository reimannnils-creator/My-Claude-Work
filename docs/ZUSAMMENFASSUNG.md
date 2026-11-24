# better/vok · Komplette Zusammenfassung

Stand: 24.11.2026 · Besitzer: Nils Reimann · Gerät: iPad Air M2 (Touch ist Pflicht)
Werbespruch: **„Lerne *deinen* Schulstoff.“** · Maskottchen: **Piks, der Igel** (schaut nach rechts) · zweite Figur: **Flitz, der blaue Vogel**

---------------------------------------------------------------------------
## 1. Was ist better/vok?
Eine Lern-App für alles, nicht nur Vokabeln: eigene Fotos von Vokabellisten hochladen, spielerisch lernen (Aufgaben, Serie/Streak, XP, Ligen, Truhen, Aufgaben des Tages), freies KI-Gespräch (Sprachmodus), KI-Personalisierung. Eigenes Spielprinzip im Waldlicht-Stil, ausdrücklich **kein Duolingo-Klon** und ohne nachgebaute Duolingo-Grafiken.

## 2. Verlauf des Chats (Schritte)
1. **v1** · Idee, Igel-Icon als SVG (nach rechts blickend), erstes HTML-Design mit Farbschema.
2. **v2** · Igel überarbeitet (näher am Beispiel), App-Layout mit unterer Leiste statt Seitenleiste, Kurse aus Bildern, Spiele (Memory, Paare …), Streak, Rangliste, XP, Challenges.
3. **v3** · Ligen mit eigenen Symbolen, bessere Rangliste und Lektionen, ein Abschnitt pro Seite, kein schwarzer Umriss, weniger Duolingo-Look.
4. **v4** · Minimalistisch: Start ohne Scrollen mit Pfad aus 6 Plätzen und „Weiter lernen“, Streak-Blatt (herunterwischen), 7 Ligen als einfarbige Edelsteine (Bronze, Silber, Gold, Smaragd, Saphir, Obsidian, Diamant), Aufgaben-Reiter, Üben mit Sprachmodus als Vollbild (weiß) mit animiertem Igel und KI-Antwort, bei der die KI auch Aufgaben schalten kann (Auswahl, Eingabe …), besseres Profil-Icon. Upload zu Claude Hub (nur v4).
5. **v5 / v5.1** · Truhen (Wald, Selten, Episch, Mega), Flitz, Combo-Blitze (Canvas), Streak-Zündung, Glas-Knöpfe, Vollbild-Truhenöffnen, Piks in Blitz-Pose, Leiste nach der Lektion ausgeblendet.
6. **v5.2** · Neue 3D-Truhe in Schrägansicht ohne Umriss (nicht aufgeblasen), rundere Flamme ohne Weiß, Kombi-Blitz als echter gezackter Blitz von oben bis unten (dünn, mit Ästen, flackert). Duolingos exakte Truhen/Flamme/Combo wurden bewusst NICHT kopiert (Markenschutz); Nils bestätigte: „fast exakt, aber nicht wie Duolingo“.
7. **Native App (dieser Abschnitt)** · Repo `reimannnils-creator/My-Claude-Work` (privat) angeschlossen, SwiftUI-App `BetterVok/` mit Einstiegsfragen, lokalen Modellen, BYOK, Workflow für die .ipa (siehe unten). Dabei haben zwei Sonnet-Agenten parallel gearbeitet.

## 3. Feste Vorgaben von Nils (gelten weiter)
- Antworten auf Deutsch, knapp, ADHS-Ausgabemodus (nächste Aktion zuerst, nummerierte Schritte, eine konkrete Folgeaktion).
- Ergebnisse als Dateien; Web-Version als **eine** HTML-Datei, komplett offline, ohne URLs; nie three.js; Touch/iPad Pflicht.
- Grafik per Code (SVG), keine KI-Bilder; **kein schwarzer Umriss**; Waldlicht-Farben bleiben.
- Selbst testen und Testgrenzen offen nennen (Headless-Chromium, kein echtes iPad, kein Ton/Haptik/Mikrofon); Quellcode/Generator mitliefern.
- Keine erfundenen Zahlen; gewählte Deutungen nennen.

---------------------------------------------------------------------------
## 4. Die native App (SwiftUI) – Beschreibung
**Name:** better/vok · **Bundle-ID (von mir angenommen):** `com.nilsreimann.bettervok` · **Ziel:** iOS/iPadOS 17+, Swift 5-Modus

**Ablauf beim ersten Start**
1. Willkommen mit Piks → Vorname → Nachname → Alter (6–99).
2. Frage **„Besseres Gedächtnis importieren?“**: Apple Intelligence (nur wenn das Gerät es kann), **Gemma 3 · 1B** (~0,7 GB), **Qwen3 · 0,6B** (~0,4 GB), eigener API-Schlüssel (Anthropic / OpenAI / Gemini) oder später. Downloads laufen im Hintergrund mit Fortschrittsbalken.
3. Start mit Beispielkurs „Englisch · Beispielkurs“ (12 Vokabeln, 2 Lektionen).

**Funktionen**
- **Lektionen funktionieren ohne KI**: `LocalExerciseBuilder` baut aus Vokabeln Aufgaben (Auswahl, Tippen, Paare, Satz bauen). Herzen, Combo ab 3, falsche Aufgaben kommen nochmal, XP und Serie.
- **KI als Zusatz**: Kurs aus Thema erzeugen, Foto einer Vokabelliste (Vision-Texterkennung, editierbare Vorschau), Tutor-Chat mit Piks (streamt).
- **Drei KI-Wege**: Apple Intelligence (FoundationModels, iOS 26+), lokale Modelle per MLX (Paket `mlx-swift-examples`, Download in der App aus Hugging Face), eigener Schlüssel (Keychain).
- **Icon**: Piks auf Glasplatte mit Tiefe und Schatten (`tools/make_icon.py`, 1024 px, ohne Alpha, ohne Umriss).

**Dateien (nativ, Branch `claude/bettervok-ios`)**
- `.github/workflows/bettervok-ipa.yml` (124 Zeilen)
- `BetterVok/Resources/Assets.xcassets/AccentColor.colorset/Contents.json`
- `BetterVok/Resources/Assets.xcassets/AppIcon.appiconset/Contents.json`
- `BetterVok/Resources/Assets.xcassets/AppIcon.appiconset/icon-1024.png`
- `BetterVok/Resources/Assets.xcassets/Contents.json`
- `BetterVok/Sources/AI/AI_NOTES.md` (27 Zeilen)
- `BetterVok/Sources/AI/AppleEngine.swift` (106 Zeilen)
- `BetterVok/Sources/AI/ByokEngine.swift` (265 Zeilen)
- `BetterVok/Sources/AI/EngineStore.swift` (200 Zeilen)
- `BetterVok/Sources/AI/KeychainStore.swift` (49 Zeilen)
- `BetterVok/Sources/AI/LessonAI.swift` (203 Zeilen)
- `BetterVok/Sources/AI/MLXEngine.swift` (279 Zeilen)
- `BetterVok/Sources/Core/Contract.swift` (155 Zeilen)
- `BetterVok/Sources/Features/Course/CourseCreateView.swift` (440 Zeilen)
- `BetterVok/Sources/Features/Course/CourseDetailView.swift` (152 Zeilen)
- `BetterVok/Sources/Features/Course/TextRecognizer.swift` (82 Zeilen)
- `BetterVok/Sources/Features/Home/HomeView.swift` (207 Zeilen)
- `BetterVok/Sources/Features/Lesson/AnswerMatcher.swift` (30 Zeilen)
- `BetterVok/Sources/Features/Lesson/LessonSession.swift` (100 Zeilen)
- `BetterVok/Sources/Features/Lesson/LessonView.swift` (719 Zeilen)
- `BetterVok/Sources/Features/Lesson/LocalExerciseBuilder.swift` (213 Zeilen)
- `BetterVok/Sources/Features/Onboarding/OnboardingView.swift` (386 Zeilen)
- `BetterVok/Sources/Features/Settings/SettingsView.swift` (277 Zeilen)
- `BetterVok/Sources/Features/Tutor/TutorView.swift` (347 Zeilen)
- `BetterVok/Sources/UI/AppStore.swift` (258 Zeilen)
- `BetterVok/Sources/UI/BetterVokApp.swift` (23 Zeilen)
- `BetterVok/Sources/UI/EngineViews.swift` (153 Zeilen)
- `BetterVok/Sources/UI/FlowLayout.swift` (43 Zeilen)
- `BetterVok/Sources/UI/PiksView.swift` (199 Zeilen)
- `BetterVok/Sources/UI/RootView.swift` (46 Zeilen)
- `BetterVok/Sources/UI/Theme.swift` (237 Zeilen)
- `BetterVok/project.yml` (44 Zeilen)
- `tools/make_icon.py` (387 Zeilen)

## 5. Bauen der .ipa (wichtig, ehrlich)
Ich habe hier **keinen Mac, kein Xcode und keinen Swift-Compiler**. Deshalb gibt es **keine fertige .ipa von mir**, und der Code wurde **nicht kompiliert**. Geprüft habe ich nur die Syntax (tree-sitter-swift: 0 Fehler) und mehrfaches Gegenlesen. Die .ipa entsteht auf GitHub:
1. Repo → Actions → „better/vok · .ipa bauen“ → Run workflow (Branch `claude/bettervok-ios`; läuft auch bei jedem Push).
2. Der Workflow nutzt deine Secrets (.p8, Key-ID, Issuer-ID, Team-ID), signiert automatisch und legt `better-vok.ipa` als Artefakt und als Pre-Release ab. Optional: Haken „TestFlight“.
3. **Secret-Namen**: Ich konnte die Secrets nicht sehen (Actions-Zugriff blockiert). Der Workflow liest: `ASC_KEY_P8` / `ASC_KEY_ID` / `ASC_ISSUER_ID` / `APPLE_TEAM_ID` (und die Alternativen im Kopf der Datei). Heißen deine anders, Namen oben in `bettervok-ipa.yml` anpassen.
4. Installieren: Exportart `app-store-connect` → über TestFlight. Direkt aufs iPad nur mit Exportart `release-testing`/`debugging` und registriertem Gerät.

**Wahrscheinlichste Build-Fehler (Reihenfolge)**
1. `MLXEngine.swift` · `MLXBridge` (Paket-API aus dem Gedächtnis, Version 2.29.x ungeprüft).
2. `AppleEngine.swift` · `streamResponse`/`availability` (FoundationModels).
3. SwiftUI-Generik: `FlowLayout`, `MemoryOptionCard`, Isolation bei `@StateObject`-Initialisierern.
4. `runs-on: macos-26` muss für dein Konto verfügbar sein, sonst `macos-15` mit installiertem Xcode 26 nehmen.
5. Automatische Signierung muss die App-ID `com.nilsreimann.bettervok` anlegen dürfen (API-Schlüssel mit Rolle Admin/App-Manager).
Schickst du mir den Fehlerlog (Artefakt `build-log`), behebe ich das gezielt.

## 6. Web-Prototyp (better-vok.html, Version 5.2) – Dateien
- `LIESMICH.txt`
- `app.css`
- `art.js`
- `bauen.py`
- `chev.svg`
- `core.js`
- `data.js`
- `fredoka.css`
- `fx-lite.js`
- `glanz.css`
- `hub.js`
- `icons-gen`
- `icons.js`
- `igel-app-icon.svg`
- `igel-app-markup.txt`
- `igel.svg`
- `karo.svg`
- `learn.js`
- `lesson.js`
- `main.js`
- `nunito.css`
- `onboarding.js`
- `reward.js`
- `social.js`
- `src.html`
- `viewbox.txt`
Zusätzlich: `better-vok.html` (eine Datei, offline), Vorschau-PNGs, `better-vok-quellcode.zip`.
Tests (Headless-Chromium, 390×844 @2x): alle Abläufe grün, Konsolenfehler 0, Netzwerk 0. Bekannt: Piks-Knopf 55×37 und bei 320 px zwei Pfad-Knoten unter 44 px; Streak-Kontrast-Treffer nur während der Einblendung; Vibescan 9 (Verläufe gewollt).
Hub-Upload nur von v4.

## 7. Entscheidungen / Deutungen
- „Echte App“ = native iOS-Version von better/vok (nicht die frühere AI/Lotse-App), da „Lektionen“ und Einstiegsfragen genannt wurden.
- MLX-Paket (MIT) ist Pflicht für lokale Modelle; ohne Fremdpaket ist ein Offline-LLM auf iOS nicht machbar.
- Modelle: `mlx-community/gemma-3-1b-it-qat-4bit`, `mlx-community/Qwen3-0.6B-4bit`.
- Zwei Sonnet-Agenten: A = KI-Schicht (`Sources/AI`), B = UI, Lektionen, Icon; ich: Vertrag (`Contract.swift`), Projekt, Workflow, Doku.

## 8. Offen / nächste Schritte
1. Workflow starten, Log schicken.
2. Echte Secret-Namen bestätigen.
3. Auf dem iPad prüfen: Download der Modelle, Apple Intelligence, BYOK.
4. Truhen, Flamme, Kombi-Blitz aus dem Web-Prototyp nativ nachbauen (noch nicht enthalten).
