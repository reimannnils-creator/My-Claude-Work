# StrawMind 2.0 – native iOS-App (SwiftUI, Liquid Glass)

## Was drin ist

| Bereich | Inhalt |
|---|---|
| App | SwiftUI für iOS/iPadOS 26, Liquid Glass, nur SF Symbols (Apple-Icons), keine Fremdbibliotheken |
| Design | ein Design: weißer Grund, animierter Pink-Gelb-Schein von oben, M-Logo, nur die Markenfarben plus Weiß/Schwarz (`Design/Design.swift` → `Brand`), kein Orange in der Oberfläche, nur Ultralight-Schrift (Fettes im Chat wird magenta statt fett) |
| Logo | `Design/BrandLogo.swift` – exakt aus `tools/Logo_deutlich_duenner.svg` erzeugt (`python3 tools/svg_logo_to_swift.py tools/Logo_deutlich_duenner.svg Sources/Design/BrandLogo.swift`) |
| Start | Start-Animation: großes M-Logo unten fließt von links nach rechts ein |
| Tabs | Chat · Agent · Apps · Einstellungen, Umriss-Symbole (iPad: Seitenleiste); Suche im Chat-Verlauf, Präsentationen/Medien in „Apps“ |
| Agent | arbeitet wie Claude: Plan → Werkzeuge → Dateien → Ergebnis, läuft im Backend weiter (auch bei geschlossener App), Rückfragen, Pause/Weiter/Stopp, Live-Protokoll |
| Backend | neue Base44-App **StrawMind Core** (`6b0efd9faf93924559f7a383`), https://straw-mind-core-59f7a383.base44.app – die alte App „Strawbyte“ ist unverändert |

## Bauen

### Mit Xcode (Mac)
1. `brew install xcodegen`
2. Im Ordner `StrawMind`: `xcodegen generate`
3. `StrawMind.xcodeproj` öffnen, Team wählen, auf iPhone/iPad starten.

### Mit Swift Playgrounds (iPad)
1. `StrawMind.swiftpm.zip` öffnen (oder selbst bauen: `sh tools/make_swiftpm.sh`).
2. In Swift Playgrounds öffnen und starten.
3. Hinweis: In Playgrounds ist das URL-Schema `strawmind://` nicht registriert. Anmeldung per Web-Login funktioniert trotzdem (ASWebAuthenticationSession), nur Links von außen (Mitteilungen, Einladungen) öffnen die App dort nicht.

### Automatisch (GitHub Actions)
- Jeder Push auf `claude/strawmind-native` baut die App (`.github/workflows/strawmind-build.yml`).
- `[shots]` in der Commit-Nachricht oder manueller Start: zusätzlich Simulator-Bildschirmfotos (Artefakt `strawmind-build`).

## Demo-Modus (für Bildschirmfotos)
Startargument: `-SMDemo <bildschirm>`
Bildschirme: `launch onboarding login chatempty chat agent agentdetail apps settings`

## Vor dem App-Store-Upload erledigen
1. **Impressum:** echte ladungsfähige Anschrift eintragen – Admin-Bereich → Prompts, Modelle, Rechtliches → Impressum (überschreibt den Platzhalter).
2. **Abos in App Store Connect** (eine Abo-Gruppe): `strawmind.plus.monthly`, `strawmind.plus.yearly`, `strawmind.pro.monthly`, `strawmind.pro.yearly`, `strawmind.business.monthly`, `strawmind.business.yearly`.
3. **Bundle-ID:** `com.nilsreimann.strawmind` (falls anders: Admin → Einstellungen `ios_bundle_id` setzen, sonst lehnt `store/verify` Käufe ab).
4. **Admin-Rolle:** dein Konto in Base44 auf Rolle `admin` setzen (dann erscheint „Admin-Bereich“ in den Einstellungen).

## Ordner

```
StrawMind/
├── project.yml              XcodeGen-Projekt (iOS 26, Info.plist-Texte)
├── Playgrounds/Package.swift   Paket für Swift Playgrounds
├── tools/svg_logo_to_swift.py   wandelt das Logo-SVG in SwiftUI-Code um
├── tools/make_swiftpm.sh    baut StrawMind.swiftpm(.zip)
└── Sources/
    ├── App/        Start, Tabs, AppModel
    ├── Core/       API (Base44-Backend), Anmeldung, Modelle, Dienste, Demo-Daten
    ├── Design/     Markenfarben, Logo, Schein, Glas-Bausteine, Markdown
    └── Features/   Chat, Agent, Studio, Apps, Suche, Einstellungen, Abo, Admin, Einführung
```

Backend-Code (Kopie aus Base44): `backend/strawmind-core/`.
