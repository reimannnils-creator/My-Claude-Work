# StrawMind 2.0 – native iOS-App (SwiftUI, Liquid Glass)

## Was drin ist

| Bereich | Inhalt |
|---|---|
| App | SwiftUI für iOS/iPadOS 26, Liquid Glass, nur SF Symbols (Apple-Icons), keine Fremdbibliotheken |
| Design | weißer Grund, animierter Schein von oben (Hellgelb, Elfenbein, zartes Rosa), nur Markenfarben plus Weiß/Schwarz (`Design/Design.swift` → `Brand`), **kein Orange** (Gelb nur hell, Gelb und Pink nie direkt gemischt), nur Ultralight-Schrift, alles zwei Schriftstufen kleiner als das System (bleibt mit „Größerer Text“ skalierbar), Senden-Knöpfe schwarz statt pink |
| Logo | `Shared/BrandLogo.swift` – exakt aus `tools/Logo_ohne_orange.svg` erzeugt (`python3 tools/svg_logo_to_swift.py tools/Logo_ohne_orange.svg Sources/Shared/BrandLogo.swift`); App-Icon umgefärbt mit `tools/icon_ohne_orange.py` |
| Start | Start-Animation und Anmeldung im gleichen Aufbau: oben Schriftzug „StrawMind“, ganz unten das große Logo, links und rechts angeschnitten |
| Anmeldung | oben E-Mail-Feld (Passwortfelder erscheinen nach der E-Mail), „Konto erstellen“, Apple/Google als kleine runde Knöpfe, unten „Ich habe schon ein Konto“ |
| Tab-Leiste | eigene Glas-Kapsel, genau so breit wie die Eingabeleiste; Chat · Agent (Zauberstab) · Apps · Einstellungen; verschwindet bei offener Tastatur |
| Chat | über der Eingabeleiste eine Reihe kleiner runder Modus-Knöpfe (gewählter Modus wird zur Kapsel mit Namen) |
| Agent | wie Claude: ein Verlauf pro Aufgabe, Werkzeug-Schritte als kompakte Zeilen, Plan als kleine Checkliste, Datei-Karten, Stopp-Knopf, Weiterarbeiten per Nachricht; oben Verlauf · Modellwahl · Neu |
| Modelle (Agent) | alle Modelle außer Astra und Fable; Pro-Modelle (Opus, Sol, Gemini Pro) mit eigenem Tageslimit: Free 0, Plus 40, Pro 400, Business 1.500 Schritte; Standard Claude Sonnet 5 |
| HTML | Vollbild-Vorschau für HTML-Dateien des Agenten und von der KI gebaute Apps (Schließen, Neu laden, Teilen, Knöpfe ausblenden) |
| Mitteilungen | lokale Mitteilungen, wenn ein Agent fertig ist, eine Frage hat, pausiert oder stoppt; Tippen öffnet die Aufgabe; Hintergrund-Aktualisierung (`BGAppRefresh`) prüft auch bei geschlossener App; Schalter unter Einstellungen → Mitteilungen |
| Widgets | „Agent“ (klein, mittel, Sperrbildschirm rechteckig und rund) und „Frag StrawMind“ (klein, Sperrbildschirm) – nur in der Xcode-Version |
| Backend | Base44-App **StrawMind Core** (`6b0efd9faf93924559f7a383`), https://straw-mind-core-59f7a383.base44.app – die alte App „Strawbyte“ ist unverändert |

## Bauen

### Mit Xcode (Mac) – volle Version mit Widgets
1. `brew install xcodegen`
2. Im Ordner `StrawMind`: `xcodegen generate`
3. `StrawMind.xcodeproj` öffnen, Team wählen, auf iPhone/iPad starten.
4. Für Widgets mit echten Daten: unter „Signing & Capabilities“ bei App **und** Widget die App Group `group.com.nilsreimann.strawmind` anlegen (steht schon in den Entitlements, muss nur im Apple-Konto registriert werden).

### Mit Swift Playgrounds (iPad)
1. `StrawMind.swiftpm.zip` öffnen (oder selbst bauen: `sh tools/make_swiftpm.sh`).
2. In Swift Playgrounds öffnen und starten.
3. Grenzen von Playgrounds: keine Widgets (Playgrounds kann keine Erweiterungen bauen), keine Hintergrund-Aktualisierung, und das URL-Schema `strawmind://` ist nicht registriert. Mitteilungen funktionieren, solange die App offen oder kurz im Hintergrund ist.

### Automatisch (GitHub Actions)
- Manueller Start: `gh workflow run strawmind-build.yml --ref claude/strawmind-native` baut App + Widgets, prüft das Playgrounds-Paket und macht Simulator-Fotos (Artefakt `strawmind-build`).

## Demo-Modus (für Bildschirmfotos)
Startargument: `-SMDemo <bildschirm>`
Bildschirme: `launch onboarding login chatempty chat agent agentdetail htmlpreview apps settings widgets`

## Vor dem App-Store-Upload erledigen
1. **Impressum:** echte ladungsfähige Anschrift eintragen – Admin-Bereich → Prompts, Modelle, Rechtliches → Impressum (überschreibt den Platzhalter).
2. **Abos in App Store Connect** (eine Abo-Gruppe): `strawmind.plus.monthly`, `strawmind.plus.yearly`, `strawmind.pro.monthly`, `strawmind.pro.yearly`, `strawmind.business.monthly`, `strawmind.business.yearly`.
3. **Bundle-IDs:** App `com.nilsreimann.strawmind`, Widgets `com.nilsreimann.strawmind.widgets` (falls anders: Admin → Einstellungen `ios_bundle_id` setzen, sonst lehnt `store/verify` Käufe ab).
4. **App Group** `group.com.nilsreimann.strawmind` im Apple-Konto anlegen (für Widgets).
5. **Admin-Rolle:** dein Konto in Base44 auf Rolle `admin` setzen (dann erscheint „Admin-Bereich“ in den Einstellungen).

## Ordner

```
StrawMind/
├── project.yml              XcodeGen-Projekt (App + Widget-Erweiterung, Info.plist-Texte)
├── Playgrounds/Package.swift   Paket für Swift Playgrounds (ohne Widgets)
├── Widgets/                 Widget-Erweiterung (WidgetKit)
├── tools/                   Logo-SVG → SwiftUI, Icon ohne Orange, Playgrounds-Paket
└── Sources/
    ├── App/        Start, Tab-Leiste, AppModel
    ├── Core/       API (Base44-Backend), Anmeldung, Modelle, Dienste, Mitteilungen, Demo-Daten
    ├── Design/     Markenfarben, Schein, Glas-Bausteine, Markdown
    ├── Shared/     Logo, Farben und Widget-Ansichten (App und Widgets)
    └── Features/   Chat, Agent, Studio, Apps, Suche, Einstellungen, Widgets, Abo, Admin, Einführung
```

Backend-Code (Kopie aus Base44): `backend/strawmind-core/`.
