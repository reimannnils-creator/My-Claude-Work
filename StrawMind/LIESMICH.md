# StrawMind 2.0 – native iOS-App (SwiftUI, Liquid Glass)

## Was drin ist

| Bereich | Inhalt |
|---|---|
| App | SwiftUI für iOS/iPadOS 26, Liquid Glass, nur SF Symbols (Apple-Icons), keine Fremdbibliotheken. In der Web-Version eigene Linien-Symbole im gleichen Stil: Apple erlaubt SF Symbols nur in Apps für Apple-Geräte |
| Design | weißer Grund, animierter Schein von oben (Hellgelb, Elfenbein, zartes Rosa), nur Markenfarben plus Weiß/Schwarz (`Design/Design.swift` → `Brand`), **kein Orange** (Gelb nur hell, Gelb und Pink nie direkt gemischt), nur dünne Schrift (Thin), auf dem iPhone eine Schriftstufe kleiner als das System, auf dem iPad eine Stufe größer (bleibt mit „Größerer Text“ skalierbar), Senden-Knöpfe schwarz statt pink |
| iPad | **feste Seitenleiste als eigener Bereich** (hellgrau mit Trennlinie, keine schwebende Glasinsel): oben Logo, Schriftzug, Neuer Chat und Ausblenden; darunter Chat · Agent · Apps · Einstellungen · Sprachmodus, Verlauf mit Suche, Projekten und Rechtsklick-Menü, unten Konto mit Einheiten; keine Tab-Leiste. Knöpfe, Logo und feste Schriftgrößen ×1,2 (`Pad.s`), größere App-Kacheln, Zeiger-Effekte. Tastatur: ⌘N neuer Chat, ⌘1–3 Bereiche, ⌘, Einstellungen, ⌃⌘S Seitenleiste, ⇧⌘V Sprachmodus |
| Sprachmodus | Vollbild: leuchtender Kreis (atmet mit der Stimme), Live-Untertitel, Mikrofon aus, Beenden, Text-Ansicht; erkennt Sprechpausen (1,3 s) selbst, Antwort im Stil „gesprochen“ (kurz, ohne Markdown), wird Satz für Satz vorgelesen, während sie noch entsteht (beste deutsche Stimme auf dem Gerät, kostenlos); unterbrechen durch Tippen auf den Kreis, mit Kopfhörern auch durch Dazwischenreden. Start: Knopf neben dem Mikrofon, iPad-Seitenleiste, Kurzbefehl „Mit StrawMind sprechen“, Schnellaktion am App-Symbol. Fragen und Antworten landen im Chat und kosten normale Chat-Einheiten |
| Abo | „Mehr StrawMind“: Pro mit **„Empfohlen“-Umrandung** im Logo-Verlauf und Abzeichen auf der Kante; der aktive Plan zeigt „Aktiv“ |
| Logo | `Shared/BrandLogo.swift` – exakt aus `tools/Logo_ohne_orange.svg` erzeugt (`python3 tools/svg_logo_to_swift.py tools/Logo_ohne_orange.svg Sources/Shared/BrandLogo.swift`); App-Icon umgefärbt mit `tools/icon_ohne_orange.py` |
| Start | Start-Animation und Anmeldung im gleichen Aufbau: oben Schriftzug „StrawMind“, ganz unten das große Logo, links und rechts angeschnitten |
| Anmeldung | oben E-Mail-Feld (Passwortfelder erscheinen nach der E-Mail), „Konto erstellen“, Apple/Google als kleine runde Knöpfe, unten „Ich habe schon ein Konto“ |
| Tab-Leiste | eigene Glas-Kapsel, genau so breit wie die Eingabeleiste; Chat · Agent (Zauberstab) · Apps · Einstellungen; verschwindet bei offener Tastatur |
| Chat | über der Eingabeleiste drei Mini-Knöpfe mit Text: **Chat · Bild · Video** (Chat ist Standard), rechts daneben die Modellstufe; Antworten mit kleinem Logo, Modellstufe und verbrauchten Einheiten; KI-Karten (Datei, Timer, Diagramm …) als weiße Karten mit Symbol-Plättchen |
| Modellstufen | **StrawMind Mini** (Gemini 3.8 Flash, 2 E) · **Go** (GPT-6 Luna, 3 E) · **StrawMind** (GPT-6.1 Sol, 8 E) · **Pro** (Claude Sonnet 5, 20 E, ab Plus) · **Ultra** (Claude Opus 5.5, 35 E, ab Pro) – kein Fable, kein Astra; Modelle im Admin-Bereich änderbar (`tier.<stufe>.model`) |
| Einheiten | jede Aktion kostet Einheiten nach API-Kosten (1 E ≈ 0,1 Cent); Tageslimit, Wochenlimit = 4 Tageslimits; Anzeige unter Einstellungen → Einheiten → „Was kostet was“ |
| WidgetGen | die KI baut echte Widgets für Home- und Sperrbildschirm von iPhone und iPad – im Chat („Bau mir ein Widget …“, Werkzeug `create_widget`), im Agenten und in der App WidgetGen im Apps-Tab (beschreiben, Größe wählen, bauen; danach mit KI ändern). Aussehen als HTML (als Bild ins Widget gerendert), Live-Ebenen bleiben aktuell: Uhrzeit, Datum, Wochentag, Kalenderwoche, Akku, Countdown, Begrüßung, Text. Größen: klein, mittel, groß, extragroß (iPad), Sperrbildschirm rechteckig und rund. In WidgetGen stehen nur deine eigenen Widgets. 10 E pro Widget; Anzahl nach Plan (Free 1, Plus 5, Pro 20, Business 100). Auf den Bildschirm: Widget „Eigenes Widget“ hinzufügen und dein Widget auswählen |
| Kurzbefehle und Siri | „Frag StrawMind“ (mit Modellstufe, gibt die Antwort zurück), „Öffne StrawMind“ (Chat, Agent, Apps, WidgetGen, Einstellungen, StrawNotes …), „Neuer Chat“, „Agent starten“, „Bild erstellen“ (gibt die Bilddatei zurück), „Einheiten abfragen“ – alles zählt auf die Einheiten |
| Systemfunktionen | Live-Aktivität für laufende Agenten (Sperrbildschirm und Dynamic Island), drei Knöpfe fürs Kontrollzentrum (Frag StrawMind, Agent, WidgetGen), Schnellaktionen auf dem App-Symbol |
| Agent | wie Claude: ein Verlauf pro Aufgabe, Werkzeug-Schritte als kompakte Zeilen, Plan als kleine Checkliste, Datei-Karten, Stopp-Knopf, Weiterarbeiten per Nachricht; oben Verlauf · Modellwahl · Neu |
| Modelle (Agent) | alle Modelle außer Astra und Fable; jeder Schritt kostet Einheiten je nach Modell (Luna 5, Flash 6, GLM 10, Sol 25, Sonnet 55, Opus 90); Pro-Modelle ab Plus; Standard GPT-6 Luna; bei erreichtem Tageslimit arbeitet der Agent am nächsten Morgen automatisch weiter |
| HTML | Vollbild-Vorschau für HTML-Dateien des Agenten und von der KI gebaute Apps (Schließen, Neu laden, Teilen, Knöpfe ausblenden) |
| Mitteilungen | lokale Mitteilungen, wenn ein Agent fertig ist, eine Frage hat, pausiert oder stoppt; Tippen öffnet die Aufgabe; Hintergrund-Aktualisierung (`BGAppRefresh`) prüft auch bei geschlossener App; Schalter unter Einstellungen → Mitteilungen |
| Widgets | „Eigenes Widget“ (aus WidgetGen, alle Größen), „Agent“ (klein, mittel, Sperrbildschirm) und „Frag StrawMind“ – nur in der Xcode-Version |
| Web-Version | **https://straw-mind-core-59f7a383.base44.app/app** (Anmeldung) und **/demo** (ohne Anmeldung, Beispieldaten) – sieht aus wie die App, für Handy, iPad, Laptop und PC; gleiche Konten und Daten (dieselbe API `/api/v1`). Handy: Leiste unten; ab 760 px Breite feste Seitenleiste. Drin: Chat mit Streaming, Modi, Modellstufen, Anhängen, Diktieren und Sprachmodus, KI-Karten, Agent (starten, live verfolgen, Rückfragen beantworten, pausieren), Apps (WidgetGen mit Live-Vorschau, StrawNotes, StrawDate, StrawCloud, Medien, Meine Apps, Präsentationen, Umfragen, StrawQR; die übrigen öffnen die App oder den Chat), Einstellungen, Abo mit „Empfohlen“. Abos werden in der App abgeschlossen (Apple), gelten aber auch im Browser. Code: `backend/strawmind-core/src/components/sm/`, Routen `src/routes/_authed/app.jsx` und `src/routes/demo.jsx` |
| Backend | Base44-App **StrawMind Core** (`6b0efd9faf93924559f7a383`), https://straw-mind-core-59f7a383.base44.app – die alte App „Strawbyte“ ist unverändert |

## Einheiten – Rechnung

| Plan | Preis (Annahme) | Netto nach MwSt. und Apple (15 %) | Tag | Woche (4 × Tag) | höchstens pro Monat* | max. API-Kosten |
|---|---|---|---|---|---|---|
| Free | 0 € | 0 € | 30 E | 120 E | 520 E | 0,52 € |
| Plus | 3,49 € | 2,49 € | 85 E | 340 E | 1.473 E | 1,47 € (59 %) |
| Pro | 6,99 € | 4,99 € | 170 E | 680 E | 2.947 E | 2,95 € (59 %) |
| Business | 19,99 € | 14,28 € | 490 E | 1.960 E | 8.493 E | 8,49 € (59 %) |

\* nur wer **jede** Woche alles ausschöpft; normale Nutzung liegt weit darunter. 1 E ≈ 0,1 Cent API-Kosten (Schätzung nach Listenpreisen).
Ändern: Admin-Bereich → Einstellungen → `plans` (z. B. `{"plus":{"units_day":100}}`) und `units.costs` (z. B. `{"tiers":{"ultra":40},"actions":{"image":50},"agent":{"claude-sonnet-5":60}}`).

## Bauen

### Mit Xcode (Mac) – volle Version mit Widgets
1. `brew install xcodegen`
2. Im Ordner `StrawMind`: `xcodegen generate`
3. `StrawMind.xcodeproj` öffnen, Team wählen, auf iPhone/iPad starten.
4. Für Widgets mit echten Daten: unter „Signing & Capabilities“ bei App **und** Widget die App Group `group.com.nilsreimann.strawmind` anlegen (steht schon in den Entitlements, muss nur im Apple-Konto registriert werden).

### Mit Swift Playgrounds (iPad)
1. `StrawMind.swiftpm.zip` öffnen (oder selbst bauen: `sh tools/make_swiftpm.sh`).
2. In Swift Playgrounds öffnen und starten.
3. Grenzen von Playgrounds: keine Widgets, keine Live-Aktivität und kein Kontrollzentrum (Playgrounds kann keine Erweiterungen bauen), keine Hintergrund-Aktualisierung, das URL-Schema `strawmind://` ist nicht registriert, und Kurzbefehle erscheinen evtl. nicht in der Kurzbefehle-App. WidgetGen-Editor und Vorschau funktionieren. Mitteilungen funktionieren, solange die App offen oder kurz im Hintergrund ist.

### Automatisch (GitHub Actions)
- Manueller Start: `gh workflow run strawmind-build.yml --ref claude/strawmind-native` baut App + Widgets, prüft das Playgrounds-Paket und macht Simulator-Fotos (Artefakt `strawmind-build`).

## Demo-Modus (für Bildschirmfotos)
Startargument: `-SMDemo <bildschirm>`
Bildschirme: `launch onboarding login chatempty chatimage chat chat2 chatwidget agent agentdetail htmlpreview apps widgetgen widgetdetail widgets units shortcuts settings paywall voicedemo`
Web: `/demo#/chat/c1`, `/demo#/agent/t1`, `/demo#/apps/widgetgen`, `/demo?voice=speaking#/chat/ad`, `/demo?paywall=1` – Fotos aller Größen: Workflow `strawmind-web-shots.yml` (WebKit auf macOS, Apple-Systemschrift).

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
├── Widgets/                 Widget-Erweiterung: Widgets, eigenes Widget (WidgetGen), Live-Aktivität, Kontrollzentrum
├── tools/                   Logo-SVG → SwiftUI, Icon ohne Orange, Playgrounds-Paket
└── Sources/
    ├── App/        Start, Tab-Leiste, AppModel
    ├── Core/       API (Base44-Backend), Anmeldung, Modelle, Dienste, Mitteilungen, Demo-Daten
    ├── Design/     Markenfarben, Schein, Glas-Bausteine, Markdown
    ├── Shared/     Logo, Farben, Widget-Ansichten, WidgetGen-Daten, „Öffne StrawMind“ (App und Erweiterung)
    └── Features/   Chat, Agent, WidgetGen, Studio, Apps, Suche, Einstellungen, Widgets, Abo, Admin, Einführung
```

Backend-Code (Kopie aus Base44): `backend/strawmind-core/`.
