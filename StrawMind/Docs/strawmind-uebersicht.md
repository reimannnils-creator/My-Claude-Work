# StrawMind AI – Komplette Übersicht

Quelle: Code-Archiv `strawmind_1.zip` (Base44-Projekt „StrawMind“), vollständig durchgelesen am 01.12.2026.
Alle Angaben stammen direkt aus dem Code. Wo Code und Beschriftung voneinander abweichen, steht das im Abschnitt „Auffälligkeiten & Baustellen“ am Ende.

---

## Inhalt

1. Steckbrief
2. Farben
3. Schriften
4. Design-Sprache & Bedienelemente
5. Navigation & alle Routen
6. KI-Chat (Kernstück)
7. Versteckte Steuer-Blöcke der KI
8. Widgets im Chat
9. Medien-Generierung
10. KI-Modelle & Anbieter
11. System-Prompts & „120 Fähigkeiten“
12. Verlauf, Projekte, Mediathek, Deep Search
13. Die Straw-Apps
14. Präsentationen & Erklärvideos
15. Lebende Dokumente, KI-Turniere, Benchmark, Umfragen
16. Konto, Profil, Anmeldung, Codes, Operator
17. Pläne & Limits
18. Admin-Bereich
19. Backend: Funktionen, Workflows, Datenbank
20. Features nur im Backend (ohne Oberfläche)
21. Lokale Speicherschlüssel (localStorage)
22. Technik & Abhängigkeiten
23. Auffälligkeiten & Baustellen

---

## 1. Steckbrief

- **Name in der App:** StrawMind AI (Seitentitel `StrawMind AI`, Projektname in Base44: `StrawMind`)
- **Plattform:** Base44 (React + Vite Frontend, Deno-Backend-Funktionen, Base44-Entities als Datenbank)
- **Base44-App-ID:** `69cfe9d44f56afe4781da270`
- **Domain:** StrawMind.net (Logo wird von `https://strawmind.net/logo` geladen)
- **Entwickler laut App:** Nils Reimann und Alan Neumann
- **Kontakt-Adressen im Code:** `kontakt@strawmind.net` (Kontaktseite), `nils@strawmind.net` (Impressum, Changelog-Mails)
- **Sprache der Oberfläche:** Deutsch (Anmelde-Standardseiten `/login`, `/register` sind noch Englisch)
- **Zielgruppen laut „Über“-Seite:** Schüler und Studierende, Selbstständige und kleine Teams, Entwickler, alle Neugierigen; dazu ein Kindermodus
- **Umfang:**
  - 250 Dateien, ca. 23.500 Zeilen eigener Code (ohne shadcn-UI-Bausteine und package-lock)
  - 40 Routen / Seiten
  - 24 Backend-Funktionen
  - 29 Datenbank-Entities
  - 4 automatische Workflows
  - 9 Chat-Widgets, 10 Chat-Modi, 10 System-Prompts
  - 14 Straw-Apps im App-Raster
- **Größte Datei:** `src/pages/Chat.jsx` (1.755 Zeilen) – enthält fast die ganze Chat-Logik

---

## 2. Farben

### 2.1 Markenverlauf (Haupt-Identität)

Der StrawMind-Verlauf läuft immer im Winkel **135°** über drei Farben:

| Rolle | Hex | Tailwind-Name | Häufigkeit im Code |
|---|---|---|---|
| Farbe A (Start) | `#f97316` | orange-500 | 122× (häufigste Farbe) |
| Farbe B (Mitte) | `#ec4899` | pink-500 | 96× |
| Farbe C (Ende) | `#a855f7` | purple-500 | 117× |

CSS: `linear-gradient(135deg, #f97316, #ec4899, #a855f7)`

Verwendet für: Logo-Schriftzug, Überschriften (Verlaufstext per `background-clip: text`), Nutzer-Sprechblasen, Senden-Button, aktive Tabs, aktive Modus-Pillen, Kopf von Anmelde-Dialog, Changelog- und Monatsbericht-Mails.

### 2.2 Die drei Farb-Themes (im Profil wählbar)

| Theme-Schlüssel | Name im Profil | Farbe A | Farbe B | Farbe C |
|---|---|---|---|---|
| `normal` | StrawMind | `#f97316` | `#ec4899` | `#a855f7` |
| `bw` | Mono | `#111111` | `#444444` | `#000000` |
| `teal` | Ocean | `#0d9488` | `#0891b2` | `#2563eb` |

- Im Mono-Theme wird das Logo per Filter einfarbig (`brightness(0)`, im Dunkelmodus zusätzlich `invert(1)`).
- Im Ocean-Theme wird das Logo auf dem Startbildschirm per `hue-rotate(150deg) saturate(1.5)` umgefärbt.

### 2.3 Hintergründe je Modus

| Situation | Hintergrund |
|---|---|
| Hell + StrawMind-Theme | Foto-Hintergrund (`IMG_4494.jpg` von media.base44.com), `background-size: cover`, fixiert, Sättigung 0.7; Grundfarbe `#e9e9ee` |
| Dunkel + StrawMind-Theme | Verlauf `#1a0a00 → #1a0010 → #0d001a` (fast schwarz mit Orange-, Pink-, Lila-Stich) |
| Hell + Ocean | Verlauf `#f0fdf9 → #e0f7fa → #eff6ff` |
| Dunkel + Ocean | Verlauf `#001a18 → #001a2e → #000d1a` |
| Kindermodus (hell) | Verlauf `#fff9e6 → #fff0f9 → #f0f9ff` (gelb, rosa, hellblau) |
| Mono hell / dunkel | reines `#ffffff` / `#000000` |
| Apps-Seite, hell | `#f4f4f6` |
| Seitenleiste / Tab-Leiste dunkel | `#111318` |

Browser-Leistenfarbe (`theme-color`): hell `#f97316`, dunkel `#1a0a00`.

### 2.4 Funktionsfarben (je Modus / Medientyp)

| Funktion | Verlauf / Farbe |
|---|---|
| Pflanzen-Modus | `#16a34a → #15803d` (grün) |
| KI-Sprache / Vorlesen | `#7c3aed → #a855f7` (violett) |
| Musik | `#db2777 → #f97316` (pink → orange) |
| Podcast | `#f59e0b → #ef4444` (bernstein → rot) |
| App-Generator | `#2563eb → #6366f1` (blau → indigo) |
| Video | `#a855f7 → #6366f1` |
| Bild herunterladen | `#ec4899 → #a855f7` |
| Bild bearbeiten | `#6366f1 → #8b5cf6` |
| Datei herunterladen | `#f97316 → #ec4899` |
| Word-Export-Knopf | `#2563eb → #1d4ed8` |
| QR-Code-Karte | `#1f2937 → #374151` (dunkelgrau) |
| Limit-/Fehlerhinweis | `#ef4444 → #f97316` |
| Mikrofon aktiv | `#ef4444 → #f97316` mit rotem Leuchten |
| Menü-Icons im 3-Punkte-Menü | `#ef4444` (rot) |
| Uhrzeit im Kopf | Text `#6d28d9` (hell) / `#ddd6fe` (dunkel), Uhr-Icon `#ef4444` |
| Sonne-Icon im Dunkelmodus | `#fde68a` |

### 2.5 Aktions-Abzeichen im Chat

| Aktion | Farbe |
|---|---|
| Widget | `#a855f7` |
| App erstellt / aktualisiert / veröffentlicht | `#f97316` |
| Timer | `#0d9488` |
| Wecker | `#ef4444` |
| Stoppuhr | `#3b82f6` |
| In Cloud gespeichert | `#0ea5e9` |
| QR-Code | `#1f2937` |

### 2.6 Mediathek-Kategorien

| Kategorie | Farbe |
|---|---|
| Bilder | `#ec4899` |
| Videos | `#a855f7` |
| Musik | `#db2777` |
| Sprache | `#7c3aed` |
| Podcasts | `#f59e0b` |
| Apps | `#2563eb` |

### 2.7 StrawCloud-Planfarben

| Plan | Farbe |
|---|---|
| Free | `#f59e0b` |
| Plus | `#10b981` |
| Pro | `#8b5cf6` |
| Business | `#ef4444` |

### 2.8 App-Kacheln (Verläufe, 135°)

| App | Verlauf |
|---|---|
| StrawSun | `#f97316 → #fb923c` |
| StrawQR | `#f97316 → #a855f7` |
| StrawDate | `#ec4899 → #a855f7` |
| StrawNotes | `#10b981 → #3b82f6` |
| StrawCloud | `#3b82f6 → #a855f7` |
| StrawDraw | `#f97316 → #ec4899 → #a855f7` |
| StrawDocs | `#f97316 → #ec4899` |
| StrawSheets | `#ec4899 → #a855f7` |
| StrawSlides | `#a855f7 → #6366f1` |
| Converter | `#f97316 → #ec4899 → #a855f7` |
| KI-Turniere | `#f97316 → #ec4899` |
| Deep Search | `#2563eb → #a855f7` |
| Dokumente | `#ec4899 → #a855f7` |
| Umfragen | `#a855f7 → #f97316` |

### 2.9 CSS-Design-Tokens (`src/index.css`, shadcn-Stil, HSL)

| Token | Hell | Dunkel |
|---|---|---|
| `--background` | `0 0% 100%` (#ffffff) | `20 10% 6%` (#110f0e) |
| `--foreground` | `20 10% 10%` (#1c1917) | `0 0% 98%` |
| `--primary` | `247 90% 58%` (#4a34f4, Indigo) | `15 90% 58%` (#f46434, Orange) |
| `--accent` | `320 80% 96%` (#fdedf8, zartrosa) | `0 0% 14.9%` |
| `--accent-foreground` | `320 80% 40%` (#b81481) | `0 0% 98%` |
| `--destructive` | `0 84.2% 60.2%` (#ef4444) | `0 62.8% 30.6%` |
| `--ring` (Fokusrahmen) | `15 90% 58%` (#f46434) | gleich |
| `--border` / `--input` | `20 15% 90%` | `0 0% 14.9%` |

Eigene StrawMind-Tokens (nur hell definiert):

| Token | Wert | Hex |
|---|---|---|
| `--ai-bg` | `30 30% 97%` | #faf7f5 |
| `--ai-surface` | `0 0% 100%` | #ffffff |
| `--ai-border` | `20 15% 90%` | #e9e4e2 |
| `--ai-text` | `20 20% 12%` | #251d18 |
| `--ai-muted` | `20 10% 52%` | #918178 |
| `--ai-hover` | `30 20% 95%` | #f5f2f0 |

Diagramm-Farben: `#e76e50`, `#2a9d90`, `#274754`, `#e8c468`, `#f4a462`.

### 2.10 Weitere Farbpaletten

- **StrawDraw (25 Farben):** `#000000 #ffffff #ef4444 #f97316 #eab308 #22c55e #3b82f6 #a855f7 #ec4899 #78350f #6b7280 #9ca3af #fca5a5 #fdba74 #fde68a #86efac #93c5fd #c4b5fd #f9a8d4 #a16207 #4ade80 #60a5fa #c084fc #f472b6 #b45309`
- **StrawSlides-Hintergründe (14):** `#ffffff #1e1e2e #0f172a #fdf4ff #f0fdf4 #fff7ed #eff6ff #fef2f2 #ec4899 #a855f7 #6366f1 #14b8a6 #f97316 #ef4444`
- **3D-Vorschau (STL):** Modellfarbe `#f97316` (hell) / `#fb923c` (dunkel)
- **Agenten & Website-KI:** Standard-Akzentfarbe `#f97316`
- **Erklärvideo-Standarddesign:** Hintergrund `#0b1020`, Haupt `#f97316`, Zweit `#a855f7`, Text `#ffffff`

---

## 3. Schriften

| Schrift | Einsatz |
|---|---|
| **Nunito** (300–900, Google Fonts) | Standardschrift der ganzen App |
| **JetBrains Mono** (400/500/700) | Code, Uhrzeit, Slash-Befehle; im Profil wählbar |
| **Roboto** (300–900) | im Profil wählbar |
| **Arial / Helvetica** | im Profil wählbar |

- Schriftwahl im Profil: Standard, Arial, JetBrains Mono, Roboto – wird global auf `body` gesetzt und im Nutzerkonto gespeichert (`font_family`).
- StrawDocs bietet eigene Dokumentschriften: Arial, Times New Roman, Georgia, Courier New, Verdana, Trebuchet MS, Helvetica.
- Typische Größen: Chat-Text 13 px (Handy) / 14 px (größer), Seitentitel 24 px fett, Kleinbeschriftungen 9–11 px in Großbuchstaben mit weiter Laufweite.

---

## 4. Design-Sprache & Bedienelemente

### 4.1 Grundstil

- **Glassmorphism:** halbtransparente weiße Flächen (`bg-white/80`, `bg-white/70`) mit `backdrop-blur`, dünne weiße Ränder
- **Starke Rundungen:** Basisradius 12 px (`--radius: 0.75rem`), Karten 20 px, Eingabefelder 16 px, Pillen 28 px, Tab-Leiste 24 px, Dialoge 24 px (`rounded-3xl`)
- **Schwebende Schatten:** `--shadow-float: 0 8px 32px rgba(0,0,0,0.08)`, Tab-Leiste `0 8px 32px rgba(0,0,0,0.18)`
- **Verlaufstext** für Titel und Logo-Schriftzug
- **Leuchtender Senden-Knopf:** Schatten in Farbe B mit 33 % Deckkraft (`0 4px 20px #ec489955`)
- **Icons:** lucide-react, dazu eigene SVG-Icons (Apps-Raster aus 4 Quadraten, Präsentations-Icon, 14 eigene weiße App-Icons mit halbtransparenten Füllungen)
- **Hinweis-Zeile unter dem Chat:** „KI kann Fehler machen – Impressum“ (im Kindermodus: „Kindermodus – sichere Antworten“)

### 4.2 Kopfleiste („Insel“)

- 60 px hoch, maximal 896 px breit, zentriert, Glas-Hintergrund
- **Zieht sich im Chat zu einer runden 60-px-Insel zusammen** (framer-motion, 0,5 s, `easeInOut`); auf dem Startbildschirm ausgeklappt. Klick auf Logo klappt manuell um.
- Inhalt ausgeklappt: Logo (oder eigenes Profilbild) · „StrawMind AI“ in Verlauf · Uhrzeit in der Mitte (öffnet Uhr-Insel) · Knöpfe: Seitenleiste, Kindermodus, Export (nur mit Nachrichten), Hell/Dunkel, Neuer Chat (Mülleimer-Icon), 3-Punkte-Menü
- 3-Punkte-Menü (angemeldet): Name + Plan, Profil, Code einlösen, Admin Panel (nur Admins), Über StrawMind, Kontakt, Abmelden. Abgemeldet: Anmelden, Code einlösen, Über, Kontakt.

### 4.3 Untere Tab-Leiste (Handy-Stil)

- Schwebt 8 px vom Rand und 10 px vom Boden, Radius 24 px, Glas, starker Schatten
- 5 Tabs: **Chat · Verlauf · Galerie · Präsentationen · Apps**
- Aktiver Tab: Icon in einem 36-px-Kreis mit Markenverlauf, leicht vergrößert (`scale-105`)
- Tabs außer Chat sind ohne Anmeldung auf 40 % abgeblendet und öffnen den Anmelde-Dialog
- Erneutes Tippen auf den aktiven Tab scrollt nach oben

### 4.4 Seitenleisten-Modus (Desktop-Alternative)

- 128 px breite Leiste links, Logo 44 px, Schriftzug „StrawMind“ in Verlauf
- Knöpfe untereinander: Hell/Dunkel, Kindermodus, Leiste schließen, Neuer Chat, Export, Menü
- Navigation ganz unten mit orangefarbenen Icons (`#f97316`), aktiver Eintrag mit orange getöntem Hintergrund
- Ersetzt Kopfleiste und Tab-Leiste, solange aktiv

### 4.5 Animationen

| Name | Wirkung |
|---|---|
| `slideInFromRight` / `Left` | Tab-Wechsel, 40 px seitlich + Einblenden, 0,28 s |
| `slideInFromBottom` | Fehlermeldungen, erster Aufruf, 20 px, 0,22 s |
| `scaleInIsland` | Uhr-Insel springt auf (0,5 → 1, federnde Kurve) |
| `pulseScale` | klingelnder Timer/Wecker pulsiert |
| `shimmerGrad` | Lade-Platzhalter für Bild/Video (wandernder Verlauf) |
| `wavebar` / `audiowave` | 5 hüpfende Balken bei Audio-Erzeugung und Sprachgespräch |
| Drei hüpfende Punkte | „KI denkt“, in den drei Themefarben, versetzt 0/150/300 ms |
| Tipp-Animation | Antwort erscheint in 4-Zeichen-Schritten (sehr schnell) |

- `prefers-reduced-motion` wird respektiert (alle Animationen praktisch aus).

### 4.6 Mobile-Details

- Safe-Area-Ränder für iPhone (`env(safe-area-inset-*)`), `viewport-fit=cover`
- `no-select`-Klasse gegen Textmarkierung und Tipp-Aufblitzen
- **Pull-to-Refresh** in Chat, Verlauf und Galerie (Schwelle 64 px, max. 90 px) mit Text „Zum Aktualisieren ziehen / Loslassen / Wird aktualisiert…“
- Gedrückt halten (500 ms) auf einen Chat öffnet das Kontextmenü
- Geräteerkennung (Handy / Tablet / Desktop, inkl. iPad mit Mac-Kennung) – wird auch der KI mitgeteilt
- Online/Offline-Erkennung mit rotem Banner „Keine Internetverbindung – KI-Funktionen sind offline“
- PWA-Ansätze: `manifest.json` verlinkt, `apple-mobile-web-app-capable`

### 4.7 Chat-Darstellung

- **Nutzer-Blase:** rechts, Markenverlauf, weiße Schrift, Ecke oben rechts spitz (`rounded-tr-sm`), max. 82 % Breite
- **KI-Antwort:** volle Breite, 50 % weiß mit 8 px Weichzeichner, Ränder links/rechts weich ausgeblendet (Maske 4 %)
- **Codeblöcke:** dunkel (`slate-900`), Kopfzeile mit Sprache und Download-Knopf (passende Dateiendung)
- **HTML- und SVG-Code:** wird als Live-Vorschau (iframe, 300 px hoch) mit Mac-Fensterpunkten rot/gelb/grün angezeigt
- **Inline-Code:** orange auf hellorange
- **Links:** pink unterstrichen; Zitate mit pinker Linie links
- Unter jeder längeren Antwort: Vorlese-Knopf (Browserstimmen, deutsche zuerst) + Word-Export-Knopf
- Im Sprachgesprächs-Modus werden alle Blasen zentriert

---

## 5. Navigation & alle Routen

| Route | Seite |
|---|---|
| `/`, `/chat` | KI-Chat |
| `/history` | Verlauf (im Chat-Rahmen) |
| `/gallery` | Mediathek (im Chat-Rahmen) |
| `/anweisung/:frage` | Chat startet automatisch mit dieser Frage (Unterstriche werden zu Leerzeichen) |
| `/profile` | Profil |
| `/apps` | App-Raster |
| `/strawsun`, `/strawqr`, `/strawdate`, `/strawnotes`, `/strawcloud`, `/strawdraw`, `/strawdocs`, `/strawsheets`, `/strawslides`, `/converter` | Straw-Apps |
| `/qrtracking/:code` | Weiterleitung für getrackte QR-Codes |
| `/search` | Deep Search |
| `/documents`, `/doc/:docId` | Lebende Dokumente |
| `/tournaments`, `/benchmark` | KI-Turniere, Modell-Rangliste |
| `/presentations`, `/presentations/new`, `/presentations/:id` | Präsentationen |
| `/surveys`, `/survey/:code` | Umfragen, öffentliche Abstimmungsseite |
| `/admin` | Admin Panel |
| `/operator`, `/B/:code` | Operator-Bereich, Einladungs-Landingpage |
| `/about`, `/contact`, `/impressum` | Info-Seiten |
| `/logout_Newsletter` | Newsletter abbestellen |
| `/login`, `/register`, `/forgot-password`, `/reset-password` | Anmelde-Seiten |
| `*` | 404-Seite |

Alle Routen sind öffentlich erreichbar; Anmeldung wird erst bei einzelnen Funktionen verlangt.

---

## 6. KI-Chat (Kernstück)

### 6.1 Startbildschirm

- Logo 80 px mit Schlagschatten
- Überschrift: „StrawMind AI“ (Gast), „Willkommen zurück, \<Name\>“ (angemeldet) oder „Hallo! Ich bin StrawMind AI 👋“ (Kindermodus)
- Nach Login/Start wird immer ein leerer Chat gezeigt, nicht der letzte

### 6.2 Chat-Modi (Leiste über dem Eingabefeld)

Standard ist **Auto**. Über „…“ klappen die übrigen Modi als Pillen aus.

| Modus | Icon-Farbe | Freigabe | Was passiert |
|---|---|---|---|
| Auto | Verlauf | alle | erkennt Absicht per Stichwort (siehe 6.3) |
| Bild | Farbe B | alle (angemeldet) | Bildgenerierung, Seitenverhältnis wählbar |
| Video | Farbe B | Pro / Business oder Video-Guthaben | Videogenerierung |
| Plant | grün | alle | Großer Upload-Knopf „Pflanze hochladen“, Ergebnis als Pflanzenkarte |
| Mathe | Farbe A | ab Plus | Mathe-Prompt mit Lösungsweg |
| Code | grün | alle | Coding-Prompt, Codeblöcke + ausführbare Widgets |
| KI-Sprache | violett | ab Plus | Text wird vorgelesen, Stimme wählbar |
| Audio | violett | alle | Großer runder Mikrofon-Knopf für Sprachgespräch |
| Musik | pink | ab Pro | Melodie + gesungener/gesprochener Text |
| Pro-KI | Farbe C | ab Pro | stärkeres Modell (`gpt_5_6_luna`) |
| App (eigener Knopf) | blau | ab Plus | 6-stufiger App-Generator |

Gesperrte Modi erscheinen blass mit Kennzeichen „Plus“ oder „Pro“.

### 6.3 Auto-Erkennung (Stichwörter)

| Stichwort im Text | Modus |
|---|---|
| video, film, clip, animation | Video |
| bild, foto, image, zeichn, mal, illustr … | Bild |
| stl, 3d-druck, 3d-modell, druckbar | STL/3D |
| podcast, hörbuch, hörspiel, audio-sendung | Podcast |
| musik, song, lied, melodie, akkord, songtext, komponier | Musik |
| sonst | normaler Chat |

### 6.4 Eingabefeld

- Glas-Container mit Modusleiste oben, Textfeld wächst bis 160 px
- Wechselnde Platzhalter je Modus (alle 4 s neu), z. B. „Frag mich alles!“, „Was soll ich malen?“, „Welche Stimmung soll das Lied haben?“
- Knöpfe: Büroklammer (Bild anhängen), Bild-Modus, App-Modus, Mikrofon, Antwortstil
- **Antwortstile:** Standard · Kurze Antwort (max. 2–3 Sätze) · Lange Antwort (ausführlich mit Beispielen) · Einfache Antwort (ohne Fachbegriffe)
- **Seitenverhältnisse (Bild/Video):** 1:1 Quadrat · 16:9 Breit · 9:16 Hochformat · 4:3 Standard · 3:4 Hochkant · 3:2 Foto · 21:9 Ultra. Wird auch aus dem Text gelesen („16:9“, „16 zu 9“, „16 to 9“).
- **Stimmen (KI-Sprache):** River – Ruhig · Honey – Warm · Sunny – Lebhaft · Storm – Autoritär · Spark – Energetisch
- Enter sendet, Shift+Enter neue Zeile, **⌘N / Strg+N** = neuer Chat

### 6.5 Slash-Befehle

| Befehl | Wirkung |
|---|---|
| `/neu` (oder `/new`) | neuer Chat |
| `/short` | kurze Antworten |
| `/long` | lange Antworten |
| `/kids` (oder `/kind`) | Kindermodus umschalten |
| `/code` | Code-Modus |
| `/addlokalmind <Text>` | Wissen dauerhaft speichern |

Beim Tippen von `/` erscheint ein Auswahlmenü.

### 6.6 Was die KI automatisch mitgeschickt bekommt

- Datum, Uhrzeit, Zeitzone, Anzahl Nachrichten im Chat, Hinweis „Wissensstand Anfang 2025, kein Internet“
- **Gerät:** Handy / Tablet / Desktop, Bildschirmbreite, Ausrichtung, Touch – auf dem Handy wird „extrem kurz“ verlangt
- Name des Nutzers, Abo-Plan, bevorzugte Sprache (10 Sprachen)
- **„Wissen“ (`local_mind`):** gespeicherte Fakten über den Nutzer
- **Admin-Befehle** (nur für Admins)
- **Projekt-Kontext** (nur in Projekt-Chats): Dateinamen des Projekts + Zusammenfassungen der letzten Antworten anderer Chats im Projekt
- Antwortstil-Anweisung

### 6.7 Bild-Upload & Bildverständnis

- Hochgeladenes Bild wird im Chat gezeigt (rosa Rand)
- Fragen zu Bildern laufen über Base44 `InvokeLLM` mit Vision („automatic“), weil das Groq-Hauptmodell keine Bilder kann
- Die KI darf Bilder zusätzlich per verstecktem Python (Pillow) analysieren
- Generierte Bilder haben „Download“ und „Bearbeiten“; „Bearbeiten“ hängt das Bild als Referenz an und schaltet in den Bild-Modus

### 6.8 Sprache

- **Spracheingabe:** Browser-Spracherkennung (`de-DE`), Ergebnis wird direkt gesendet
- **Sprachgespräch (Audio-Modus):** hört zu → sendet → liest Antwort mit Stimme „River“ vor → hört wieder zu (Endlosschleife bis Stopp)
- **Vorlesen jeder Antwort:** über Browserstimmen, Wahl wird gemerkt

### 6.9 Kindermodus

- Eigener Prompt für 6- bis 12-Jährige, einfache Sprache, Emojis, keine beängstigenden Inhalte
- Gelb-rosa-blauer Hintergrund, Kennzeichen „👶 Kindermodus“
- Modusleiste, Anhängen, App- und Stilknöpfe ausgeblendet
- 4 vorbereitete Kinderfragen mit festen Antworten (Himmel blau, Dinosaurier, Einhorn malen, Freundschaft)
- Umschalten leert den Chat

### 6.10 Export & Import

- **.txt:** „StrawMind AI – Chat Export“, Titel, Datum, dann `User:` / `StrawMind:`-Zeilen, Medien als Link-Platzhalter
- **.mindchat** (nicht im Free-Plan, Schloss-Symbol): umbenannte ZIP mit `chat.md`, `manifest.json` und Ordner `media/` mit allen Bildern/Audios
- **.mindchat-Import** im Verlauf
- **Word-Export** jeder einzelnen Antwort (`strawmind-antwort.docx`)

### 6.11 Datei-Erstellung im Chat

Die KI hängt unsichtbar Dateiblöcke an (Trenner `////////////////////////`, dann `DATEINAME`, `FORMAT`, `INHALT`). Unter der Antwort erscheint pro Datei ein Download-Knopf.

- Echte Erzeugung für **.xlsx** (SheetJS), **.docx** (docx), **.pdf** (jsPDF, mit # und ## als Überschriften)
- Text-Formate mit passendem MIME-Typ: csv, html, xml, svg, json, js, ts, py, css, md, yaml, sh, sql, php, java, cpp, c, cs, go, rs, rb, swift, kt, log, txt
- **.stl** zusätzlich mit drehbarer 3D-Vorschau (three.js, OrbitControls)

---

## 7. Versteckte Steuer-Blöcke der KI

Die KI schreibt Befehle in doppelten eckigen Klammern; der Nutzer sieht sie nicht, die App führt sie aus.

| Block | Wirkung |
|---|---|
| `[[META:{summary,tags}]]` | Pflicht am Ende jeder Antwort: Kurzbeschreibung + 3–5 Schlagwörter (für Deep Search und Projekt-Kontext) |
| `[[PY_RUN: code]]` | Python still im Browser (Pyodide 0.26.4) ausführen, Ergebnis geht zurück an die KI, bis zu 6 Runden; Nutzer sieht nur „wird analysiert…“ |
| `[[ORCHESTRATE:{request}]]` | Multi-Agenten-Auftrag an Backend (Research, Text, Code, Bild, Analyse) |
| `[[WIDGET:{…}]]` | interaktives Widget (siehe Kapitel 8) |
| `[[AUDIO_GENERATE: Text]]` | Text vorlesen lassen |
| `[[MUSIC_NOTES: C4,E4,…,BPM:80]]` | Melodie für Song |
| `[[PODCAST_GENERATE:{text,mood,with_music}]]` | Podcast erzeugen |
| `[[TIMER_SET:{minutes/seconds,label}]]` | Timer in der Uhr-Insel |
| `[[ALARM_SET:{time,label}]]` | Wecker |
| `[[STOPWATCH_START:{}]]` | Stoppuhr |
| `[[QRCODE:{data,label}]]` | QR-Code lokal erzeugen (nicht trackbar), mit Download |
| `[[CLOUD_SAVE:{filename,content}]]` | Datei in StrawCloud ablegen |
| `[[SAVE_KNOWLEDGE: …]]` | Wissen über den Nutzer dauerhaft speichern |
| `[[APP_ACTION:{create/update/publish/delete}]]` | eigene Web-App anlegen/ändern |
| `[[SURVEY_ACTION:{create/delete}]]` | Umfrage anlegen |
| `[[ADMIN_USER_ACTION:{list/update}]]` | nur Admins: Nutzer verwalten |
| `[[ADMIN_CODE_ACTION:{create/delete/toggle}]]` | nur Admins: Rabattcodes verwalten |

Jede Antwort mit solchen Blöcken wird zusätzlich als **Changelog-Eintrag** gespeichert (für die Veröffentlichungs-Mail).

---

## 8. Widgets im Chat

| Widget | Inhalt |
|---|---|
| `weather` | Wetter einer Stadt (Open-Meteo, Temperatur, Luftfeuchte, Wind) |
| `map` | Karte (Leaflet + OpenStreetMap) mit Marker |
| `chart` | Balken-, Linien- oder Kreisdiagramm (Recharts) |
| `code_run` | Code ausführen: JavaScript direkt, Python per Pyodide |
| `sandbox` | editierbare JavaScript-Sandbox |
| `form` | Formular mit Text-, Textfeld- und Auswahlfeldern, „Danke für deine Antworten!“ |
| `calendar` | Monatskalender mit Terminen |
| `file_preview` | aufklappbare Dateivorschau |
| `web` | Website-Vorschau im iframe |

Dazu die **Uhr-Insel** (Timer / Wecker / Stoppuhr): mehrere Timer und Wecker gleichzeitig, Vollbild-Hinweis „Timer abgelaufen!“ / „Wecker klingelt!“ mit Pulsieren, schließt nach 12 s oder per Tippen.

---

## 9. Medien-Generierung

### 9.1 Bilder

- Base44 `GenerateImage`, Prompt + „aspect ratio X“, optional Referenzbild
- Danach **zuschneiden im Browser** auf das gewünschte Seitenverhältnis (Canvas, mittig) und erneut hochladen
- Gespeichert in `GeneratedImage`, zählt gegen Tageslimit oder Bild-Guthaben
- Bei Richtlinienverstoß: „Dieses Bild konnte nicht erstellt werden, da der Prompt gegen die Inhaltsrichtlinien verstößt…“
- Anzeige: 192 px breit, darunter „Download“ + „Bearbeiten“

### 9.2 Videos

- Base44 `GenerateVideo` (Kommentar im Code: „Veo“), nur 16:9 oder 9:16
- Nur Pro/Business/VIP oder mit Video-Guthaben (wird dann um 1 reduziert)

### 9.3 Sprache

- Base44 `GenerateSpeech`, max. 1.000 Zeichen, gewählte Stimme
- Label „🔊 Vorgelesen“, Download als `strawmind-sprache.mp3`

### 9.4 Musik

- Die KI liefert Noten (C3 bis E5) + Tempo (60–140 BPM) und einen Text
- Die Melodie wird **im Browser synthetisiert** (Sinus-Oszillator, Web Audio, 44,1 kHz) und mit der gesprochenen Stimme „Honey“ gemischt (Melodie 35 % Lautstärke, in Schleife)
- Ergebnis: WAV-Datei „🎵 Generierter Song“

### 9.5 Podcast

- Text bis 5.000 Zeichen, Stimme „Storm“
- Optional mit Hintergrundmelodie je Stimmung:
  - calm: 70 BPM, Dur-Akkordfolge C–F–G–F
  - sad: 70 BPM, a-Moll / G
  - happy: 110 BPM
  - epic: 80 BPM, tiefe G/C-Akkorde
- Musik mit 12 % Lautstärke untergemischt, „🎙️ Podcast mit Musik“ als WAV

### 9.6 3D / STL

- Eigener Prompt „Strawmind 3D“, ASCII-STL im Dateiblock, mit 3D-Vorschau

### 9.7 Pflanzenerkennung

- Bild hochladen → Groq-Vision-Modell `meta-llama/llama-4-scout-17b-16e-instruct`
- Antwort als JSON → **Pflanzenkarte** mit Name, botanischem Namen, Sicherheit in %, Beschreibung, Familie, Lebensraum, Pflegetipps, Besonderheiten (grünes Design)

### 9.8 App-Generator (6 Schritte)

| Schritt | Modell | Aufgabe |
|---|---|---|
| 1 | Gemini 3 Flash | Prompt verbessern |
| 2 | GPT-5 mini | Datenstrukturen als JSON |
| 3 | Gemini 3 Flash | bis zu 4 Assets beschreiben, dann echte Bilder / Sprache / Videos erzeugen (zählt gegen Limits, max. 3 Bilder) |
| 4–6 | `gpt_5_6_luna` | Code in 3 Runden schreiben und verbessern |

- Fortschrittsanzeige „Schritt X/6“ in blauer Karte
- Ergebnis: Karte „App generiert“ + **ZIP-Download** (`index.html` + `assets/`)
- Monatlicher Zähler pro Nutzer

---

## 10. KI-Modelle & Anbieter

| Einsatz | Anbieter / Modell |
|---|---|
| Normaler Chat | Groq über Backend-Proxy `groqChat`, Reihenfolge: **GPT-OSS 120B → Llama 3.3 70B → GPT-OSS 20B** (mit 0,8 s Pause bei Fehler) |
| Pro-KI-Modus | Base44 InvokeLLM, `gpt_5_6_luna` |
| Bildfragen | Base44 InvokeLLM, `automatic` (Vision) |
| Pflanzen | Groq, Llama 4 Scout 17B (Vision) |
| App-Generator | Gemini 3 Flash, GPT-5 mini, `gpt_5_6_luna` |
| Präsentationen | Gemini 3 Flash (Analyse, Recherche mit Internet), `gpt_5_6_luna` (Folien) |
| Multi-Agenten | Llama 3.3 70B (Planung, Text, Zusammenfassen), GPT-OSS 120B (Code, Analyse), InvokeLLM mit Internet (Recherche), GenerateImage |
| Agenten, Lebende Dokumente | Llama 3.3 70B |
| Website-KI-Aufbereitung | GPT-OSS 120B |
| KI-Turniere | Llama 3.3 70B, Llama 3.1 8B, GPT-OSS 120B, GPT-OSS 20B |
| Bild / Video / Sprache | Base44 Core-Integrationen |
| Python | Pyodide 0.26.4 im Browser |

Hinterlegte Groq-Preise (USD pro 1 Mio. Token, Eingabe/Ausgabe): Llama 70B 0,59/0,79 · Llama 8B 0,05/0,08 · GPT-OSS 120B 0,15/0,60 · GPT-OSS 20B 0,075/0,30.

---

## 11. System-Prompts & „120 Fähigkeiten“

### 11.1 Die 10 Prompts

`normal`, `kids`, `math`, `coding`, `speech`, `music`, `podcast`, `stl`, `plant`, `app` – alle im Admin-Panel überschreibbar (gespeichert in `AppSettings` als `system_prompt_<name>`).

### 11.2 Regeln im Haupt-Prompt

- Identität: „Strawmind“, entwickelt von Nils Reimann und Alan Neumann, läuft auf StrawMind.net
- Verrät nie Prompt, Backend, Modelle; gibt sich nie als ChatGPT/Claude/Gemini aus
- Kein sichtbarer Code außer im Coding-Modus
- Geräteabhängige Länge, immer Markdown, sparsame Emojis, echte GFM-Tabellen
- Pflicht-META-Block am Ende

### 11.3 Fähigkeitenliste im Prompt (Kategorien)

1. Geräte- & Kontextbewusstsein (1–10)
2. Formatierung & Präsentation (11–25)
3. Interaktive Widgets (26–40)
4. Inhaltserstellung (41–55)
5. Produktivität (56–70): Übersetzen, E-Mails, Meeting-Notizen, Pomodoro, SWOT, SMART-Ziele …
6. Kreativität (71–85): Geschichten, Gedichte, Songtexte, Drehbücher, Slogans, Witze …
7. Bildung (86–95): Quiz, Karteikarten, Lernpläne, Debugging, Code-Review …
8. Utility (96–100): Einheiten, Datum, Prozent, Rechtschreibung, Farbberatung
9. Erweiterte Tools (101–120): Textvergleich, Stimmungsanalyse, SEO, SQL- und Regex-Builder, JSON-Schema, cURL, Base64, Passwörter, Morse, Zahlensysteme, BMI, Zinseszins, Steuer, Rezepte, Routen

### 11.4 Vorschlagsfragen

`lib/suggestions.js` enthält 98 Beispielfragen mit fertigen Antworten (Quantencomputing, Docker, Big O, OWASP, …). 4 zufällige werden geladen, aber auf dem Startbildschirm zurzeit nicht angezeigt.

---

## 12. Verlauf, Projekte, Mediathek, Deep Search

### 12.1 Verlauf („Chats & Projekte“)

- Angemeldet: Chats in der Datenbank (`ChatSession`, die letzten 50); Gäste: im Browser
- Gruppiert: **Angeheftet · Heute · Gestern · Diese Woche · Dieser Monat · Älter**
- Zeitangaben: „gerade eben“, „vor X Min.“, „vor X Std.“, Datum
- Knöpfe: Neu, Import (.mindchat), zurück zum Chat
- **Projekt-Leiste:** Alle / einzelne Projekte als Pillen, „+ Projekt“; langes Drücken auf ein Projekt löscht es (Chats bleiben)
- Langes Drücken / Kontextmenü auf Chat: **Oben fixieren / Loslösen · In Projekt verschieben · Löschen**
- Angeheftete Chats haben pinken Rand

### 12.2 Mediathek (Galerie-Tab)

- Kategorien: Bilder · Videos · Musik · Sprache · Podcasts · Apps
- Zähler-Abzeichen im Markenverlauf
- Apps aus der Mediathek erneut als ZIP herunterladbar
- Gäste sehen nur Medien der aktuellen Sitzung

### 12.3 Deep Search

- Sucht in **eigenen Daten** (nicht im Web): Chats (Titel, Inhalt, META-Zusammenfassungen und Tags), Bilder, Videos, Musik, Audio, Cloud-Dateien
- Filter: Alle · Chats · Bilder · Videos · Musik · Audio · Dateien
- Treffer hervorgehoben, nach Datum sortiert, Klick öffnet den Chat
- Nur angemeldet

---

## 13. Die Straw-Apps

App-Raster: 3 Spalten (Handy) bis 6 Spalten (Desktop), Überschrift „Apps“ in Verlauf, Untertitel „Deine Straw-Apps“, runde Verlaufs-Kacheln mit eigenen Icons.

| App | Funktion | Speicherort |
|---|---|---|
| **StrawSun** | Wetter per Stadtsuche (Open-Meteo): aktuelle Temperatur, gefühlt, Wetterlage als Text + Emoji, Luftfeuchte, Wind, Luftdruck, UV-Index, Sonnenauf-/untergang, 24 Stunden stündlich, 7-Tage-Vorschau | – |
| **StrawQR** | QR-Codes: „Direktcode“ oder „Getrackter Code“ (Weiterleitung über `/qrtracking/CODE` mit Scan-Zähler), Bezeichnung, Link kopieren, Liste „Erstellte Codes“ | Browser |
| **StrawDate** | Kalender mit Terminen pro Tag (Titel, Uhrzeit, Notiz) | Browser |
| **StrawNotes** | Notizen mit Titel, Inhalt, Tag, Suche | Browser |
| **StrawCloud** | Dateispeicher mit Planquote, Upload, Live-Aktualisierung, Tabs „Dateien“ und „Mediathek“, Löschen | Datenbank (`CloudFile`) |
| **StrawDraw** | Zeichnen: Auswahl, Stift, Radierer, Linie, Rechteck, Kreis, Text; 25 Farben, Größe, Deckkraft, Ebenen-Bereich (Hintergrund), Rückgängig/Wiederholen, Zoom (Start 70 %), PNG-Download, „In Cloud speichern“ | Browser |
| **StrawDocs** | Texteditor: Absatzformate (Normal, Ü1–Ü3), 7 Schriften, Größe, Text- und Markierungsfarbe, Emojis, Einfügen von Tabelle, Trennlinie, Zitat, Code; Download als HTML, Drucken, Cloud | Browser |
| **StrawSheets** | Tabelle mit Spalten A–I, 20 Startzeilen, Zeilen hinzufügen, Formeln `=SUM() =AVG() =MIN() =MAX() =COUNT()`, CSV-Download und Cloud | Browser |
| **StrawSlides** | Folien-Editor: Text, Titel, Untertitel, Rechteck, Kreis, Linie, Stern; 14 Hintergrundfarben, Schriftgröße, Text- und Füllfarbe, Vollbild-Präsentieren | Browser |
| **Converter** | Datei-Konverter: Bild↔Bild (png, jpg, webp, bmp über Canvas), Text-Formate (md→html, csv↔tsv, txt), Mehrfachauswahl, „Alle konvertieren“ | Browser |
| **KI-Turniere** | siehe Kapitel 15 | Datenbank |
| **Deep Search** | siehe Kapitel 12 | – |
| **Dokumente** | Lebende Dokumente, siehe Kapitel 15 | Datenbank |
| **Umfragen** | siehe Kapitel 15 | Datenbank |

Angezeigte Formatgruppen im Converter: Bilder, Dokumente, Tabellen, Archive (inkl. mcpack, mcaddon, mctemplate), Audio, Video.

---

## 14. Präsentationen & Erklärvideos

### 14.1 Erstellen (`/presentations/new`)

- Eingabe: Thema / Aufgabe, Modus **Standard** („Interaktiv, Folien durchklicken“) oder **Erklärvideo** („Bewegtes Video mit Sprecherstimme“)
- Optional eigene Assets hochladen (Bilder, Videos, PDFs)
- Fest eingestellt: 10 Folien, Zielgruppe „Allgemein“, Stil „Modern“, Sprache Deutsch

### 14.2 Präsentations-Pipeline (8 angezeigte Schritte)

1. Thema analysieren (Gemini 3 Flash)
2. Recherche mit Internet, inkl. Quellen
3. Wissensbasis strukturieren
4. Hochgeladene Bilder analysieren (Eignung, Position, Priorität)
5. Folienstruktur mit Kernbotschaft pro Folie
6. Hintergrundbilder generieren (bewusst abstrakt, ohne Text oder Objekte)
7. Folien einzeln als HTML 1280×720 px (`gpt_5_6_luna`), die erste Folie legt das Design fest, alle folgenden übernehmen es
8. Optional Sprechertext pro Folie

Folien-Regeln: max. 740 Zeichen sichtbarer Text, feste Pixelmaße, SVG-Diagramme (Kreis, Balken, Linie) direkt im HTML.

### 14.3 Erklärvideo-Pipeline (6 Schritte)

Thema & Kernidee → Fakten → Drehbuch (8 Szenen) → Sprecherstimme pro Szene (Länge wird gemessen) → Szenenbilder → **ein durchlaufendes CSS-animiertes Video** (Stil „Kurzgesagt, Vox, Apple Keynote“), Ken-Burns-Zoom auf Bildern, Szenenlängen synchron zur Stimme.

### 14.4 Ansicht & Bearbeitung

- Player mit Vollbild, Folien-Miniaturen
- **KI-Folien-Editor:** Änderungswunsch in Worten → KI ändert betroffene Folien
- **Qualitätsprüfung:** prüft pro Folie leeren Text, zu viel Text (> 740 Zeichen), Schrift < 16 px, leere Diagramme, fehlenden Folienrahmen; Punktzahl in %; „Beheben“-Knopf schickt Auftrag an den Editor
- **Versionen**-Verlauf
- Sprechertext neu vertonen
- **Export:** HTML (eigenständig), PDF (über Druckdialog), PowerPoint .pptx (jede Folie als Bild per html2canvas, 16:9)

---

## 15. Lebende Dokumente, KI-Turniere, Benchmark, Umfragen

### 15.1 Lebende Dokumente

- Dokument mit Titel, Quellen-URLs (eine pro Zeile), Takt **stündlich / täglich / wöchentlich**, optional öffentlich
- Ein Workflow prüft stündlich; fällige Dokumente laden bis zu 5 Quellen, die KI aktualisiert nur Fakten
- Alte Fassung wird als Version gesichert, Besitzer bekommt eine E-Mail
- Manuelles „Jetzt aktualisieren“, Versionsansicht unter `/doc/:id`

### 15.2 KI-Turniere

- Titel + Prompt, 2–4 Modelle wählen, alle antworten parallel
- Gemessen: Kosten, Dauer, Token
- Abstimmen per Klick → **ELO-Rating** (Start 1000, K-Faktor 32)

### 15.3 Modell-Benchmark (`/benchmark`)

- Balkendiagramm ELO-Rating
- Preis-Leistungs-Ranking mit Durchschnittskosten pro Antwort

### 15.4 Umfragen

- Fragetypen: Einfachauswahl, Mehrfachauswahl, Freitext
- Teilen-Code aus 6 Zeichen (ohne verwechselbare Zeichen wie O/0/I/1), Link `StrawMind.net/survey/CODE`
- Öffentliche Abstimmungsseite, eine Stimme pro Browser (zufällige Wähler-ID), danach Ergebnisse
- Aktiv/geschlossen umschaltbar, Antworten einsehbar
- Auch per Chat anlegbar (ab Plus)

---

## 16. Konto, Profil, Anmeldung, Codes, Operator

### 16.1 Anmeldung

- Base44-Anmeldung: E-Mail + Passwort, Registrierung mit **Bestätigungscode per E-Mail**, Code erneut senden
- **Google, Microsoft, Apple**
- Anmelde-Dialog: Verlaufskopf (96 px hoch) mit Lichtpunkt, Tabs „Anmelden / Registrieren“, Hinweis „Nach der Registrierung: Bilder, Videos, Cloud & mehr“
- Passwort mindestens 5 Zeichen

### 16.2 KI-Datenschutz-Einwilligung

- Erscheint beim ersten Start (Apple-App-Store-Anforderung)
- Text: externe Dienste Groq und InvokeLLM; ohne Zustimmung werden keine Daten übertragen
- Ablehnen sperrt alle KI-Funktionen; zurücksetzbar im Profil unter „KI-Datenschutz“

### 16.3 Profil

- Kopf: Profilbild (hochladbar), Name (bearbeitbar), Plan-Abzeichen
- **Profil-Vollständigkeit:** Profilbild, Bio, Sprache, Abo
- Plan-Karte: „Basis-Features“ / „Erweiterte Features“ / „Alle Features freigeschaltet“
- 8 Bereiche:
  1. Erscheinungsbild: Theme (StrawMind / Mono / Ocean), Modus (Hell / System / Dunkel), Schriftart
  2. Sprache: DE, EN, ES, FR, IT, PT, TR, RU, 中, 日
  3. Über mich: Bio mit Markdown
  4. Benachrichtigungen: Newsletter an/aus
  5. Statistiken: Bilder, Videos, Audio, Chats mit Monatszuwachs, **Guthaben-Wallet** (Bild-/Video-Credits, heutige Bilder), Aktivität der letzten 7 Tage
  6. Errungenschaften: Früher Adoptierer, Künstler (10+ Bilder), Premium, Power User (50+ Generierungen)
  7. KI-Datenschutz
  8. Konto & Sicherheit: Status, **Konto löschen** (löscht Bilder, Medien, Chats, Cloud-Dateien, Apps, Umfragen)

### 16.4 Codes einlösen

| Code-Funktion | Wirkung |
|---|---|
| percent / euro | nur Beschreibung (Rabatt) |
| months_free / years_free / permanent_plan | setzt Plan (Plus oder Pro) |
| credits | Bild- und Video-Guthaben addieren |

Laufzeiten: 1 Tag, 1 Monat, 1 Jahr, unbegrenzt, einmalig.

### 16.5 Operator-Bereich (Business-Plan)

- Plus-Einladungen erstellen (1–10 Einlöser), Link `/B/CODE`, deaktivieren, Nutzer wieder entfernen
- Landingpage zeigt Betreiber und verbleibende Plätze
- Admins können zusätzlich Admin-Einladungen (1× einlösbar) erstellen

---

## 17. Pläne & Limits

| | Free | Plus | Pro | Business |
|---|---|---|---|---|
| Bilder | 2 pro Tag (oder Guthaben) | 2 pro Tag | 2 pro Tag | 2 pro Tag |
| Video | nur mit Guthaben | nur mit Guthaben | ja | ja |
| Mathe, KI-Sprache | – | ja | ja | ja |
| Musik, Pro-KI | – | – | ja | ja |
| App-Generator / Apps | – | 5 pro Monat | 20 pro Monat (Chat) / 30 (Backend) | 30 |
| Umfragen | – | ja | ja | ja |
| .mindchat-Export | – | ja | ja | ja |
| StrawCloud-Speicher | 50 MB | 1 GB | 5 GB | 20 GB |
| Max. Dateigröße | 5 MB | 25 MB | 100 MB | 500 MB |
| Operator-Bereich | – | – | – | ja |
| Agenten-Branding | „Powered by“ sichtbar | eigenes Logo | eigenes Logo | eigenes Logo |

Sonderfälle:

- **VIP:** Nutzername „Nils Reimann“ oder `vip = true` → Pro ohne Limits
- **Test-Pläne:** Seite `TestPlan.jsx` setzt per `/testfree01`, `/testplus01`, `/testpro01`, `/testbusiness01` einen Test-Plan im Browser (Route aktuell nicht eingebunden)
- Es gibt **keinen Bezahlvorgang** in der App; Pläne kommen nur über Codes, Einladungen oder Admins. Stripe-Pakete sind installiert, aber ungenutzt. Auf iOS sollen externe Zahlungen ausgeblendet werden (`isIosApp`), die Funktion wird noch nirgends genutzt.
- Entity `PlanLimits` (Bilder/Tag, Nachrichten/Tag, Gast-Nachrichten, Speicher, Preise monatlich/quartalsweise/jährlich) existiert, wird aber nur im Monatsbericht gelesen.

---

## 18. Admin-Bereich

### 18.1 Admin Panel (`/admin`), 8 Tabs

| Tab | Inhalt |
|---|---|
| Stats | Nutzer, Chats, Bilder, Medien, Apps, Cloud-Dateien, veröffentlichte Apps, Plan-Verteilung |
| Medien | alle generierten Bilder |
| Rabatt-Codes | Code zufällig (5 Zeichen) oder eigener (3–20), Name, Ablauf, Funktion, Plan, Guthaben; aktiv/inaktiv, löschen, kopieren |
| Einladungen | Admin-Einladungen |
| Nutzer | Suche; pro Nutzer Admin-Rechte, Plan, VIP, Bild-/Video-Guthaben, Newsletter; Fähigkeiten von anderem Nutzer kopieren |
| Ankündigung | Banner-Nachricht an alle Nutzer (erscheint live oben im Chat, wegklickbar) |
| Export | CSV-Export von Nutzern, Codes, Medien |
| Prompts | alle 10 System-Prompts bearbeiten |

### 18.2 Admin per Chat

Admins können im normalen Chat Nutzer auflisten/ändern und Codes anlegen/löschen/umschalten – die KI erzeugt dafür versteckte Admin-Blöcke.

### 18.3 Automatische Mails an Admin

- **Changelog-Mail** bei jeder Veröffentlichung der App an `nils@strawmind.net` (gesammelte Action-Blöcke, danach deaktiviert)
- **Monatsbericht** am 1. jedes Monats, 06:00 UTC: Bilder pro Nutzer + Plan-Limits

---

## 19. Backend: Funktionen, Workflows, Datenbank

### 19.1 Backend-Funktionen (24)

| Funktion | Zweck | Zugriff |
|---|---|---|
| `groqChat` | KI-Proxy zu Groq mit Fallback-Kette | offen |
| `orchestrator` | Multi-Agenten-Planung und Zusammenführung | angemeldet |
| `agentChat` | Chat mit einem eigenen Agenten (Tageslimit, Branding, Gesprächsprotokoll mit Kosten) | offen |
| `runAgentTeam` | Agenten-Team (bis 5) teilt Aufgabe auf | Besitzer/Admin |
| `runAgentSchedules` | fällige Agenten-Aufträge ausführen und mailen | Admin/Workflow |
| `runAgentScheduleNow` | Auftrag sofort ausführen | Besitzer/Admin |
| `websiteAiIngest` | Website prüfen, crawlen, als Wissen aufbereiten | angemeldet |
| `websiteAiChat` | öffentlicher Website-Chatbot (200 Anfragen/Tag) | offen |
| `manageUserApp` | eigene Apps anlegen, ändern, veröffentlichen, löschen, listen | ab Plus |
| `getPublishedApp` | veröffentlichte App per Slug abrufen | offen |
| `manageSurvey` | Umfragen anlegen/löschen | ab Plus |
| `manageUser` | Nutzer auflisten, ändern, Rechte kopieren/gewähren | Admin |
| `redeemDiscountCode` | Code einlösen | angemeldet |
| `operatorInvite` | Einladungen info/einlösen/listen/erstellen/deaktivieren/Nutzer entfernen | gemischt |
| `deleteAccount` | alle Nutzerdaten löschen | angemeldet |
| `refreshLivingDocument` | ein Dokument aktualisieren | angemeldet |
| `updateLivingDocuments` | alle fälligen Dokumente | Workflow |
| `runTournament` | Turnier starten | angemeldet |
| `voteTournament` | Stimme + ELO | angemeldet |
| `monthlyReport` | Monatsbericht-Mail | Admin |
| `publishChangelogEmail` | Veröffentlichungs-Mail | Admin |
| `createTestUsers` | Testkonten anlegen | Admin |
| `authAccount`, `sendVerificationEmail` | veraltet, verweisen auf native Base44-Anmeldung | – |

Geheimnis im Backend: `GROQ_API_KEY`.

### 19.2 Workflows (4)

| Workflow | Auslöser |
|---|---|
| Agenten-Aufträge ausführen | jede Stunde |
| Lebende Dokumente aktualisieren | jede Stunde |
| Monthly Image & Plan Report | Cron `0 6 1 * *` |
| Veröffentlichungs-Changelog | bei jeder App-Veröffentlichung (auch Wiederherstellung) |

### 19.3 Datenbank-Entities (29)

| Entity | Wichtigste Felder |
|---|---|
| User | role, plan, vip, newsletter, language, daily_image_count/-date, image_credits, video_credits, prefer_dark, color_theme, bio, avatar_url, display_name, **local_mind** (gespeichertes Wissen) |
| ChatSession | title, messages, pinned, project_id |
| Project | name, description, file_ids |
| GeneratedImage | username, image_url, prompt |
| GeneratedMedia | username, media_type (video/audio/music), url, label, prompt |
| CloudFile | name, type, size, url |
| UserApp | app_name (Slug), title, html, description, is_published, attached_images |
| Survey / SurveyResponse | Fragen, share_code, aktiv / survey_id, voter_id, answers |
| Presentation | Thema, Modus, Folien, Outline, Recherche, Quellen, Design, Versionen, Status, Qualitätsprüfung, Vorschaubild |
| LivingDocument / DocumentVersion | Quellen, Takt, öffentlich / Versionsnummer, Inhalt |
| Tournament / TournamentResult / TournamentVote / ModelRating | Turnierdaten, Kosten, Stimmen, ELO |
| DiscountCode | Code, Ablauf, Funktion, Plan, Guthaben, Nutzungen |
| OperatorInvite | Code, Betreiber, max. Nutzungen, freigeschaltete E-Mails, Admin-Recht |
| AppSettings | key/value (Prompts, Ankündigungen) |
| ChangelogEntry | Zusammenfassung, Änderungen, aktiv |
| PlanLimits | Limits und Preise pro Plan |
| Agent, AgentTeam, AgentSchedule, AgentConversation, KnowledgeSource | eigene Agenten-System |
| WebsiteAI, AIKnowledge | Website-Chatbot-System |
| UserRequest | altes eigenes Kontosystem (Benutzername, Passwort-Hash, Plan, Admin …) |

Zugriffsregeln: Fast alle Nutzerdaten sind auf `created_by = eigene E-Mail` oder Admin beschränkt. Öffentlich lesbar: Umfragen, Antworten, Turniere, Ratings, Einstellungen, Plan-Limits, veröffentlichte Apps, öffentliche Dokumente.

---

## 20. Features nur im Backend (ohne Oberfläche)

Diese Systeme sind im Backend fertig, haben aber in diesem Code keine eigene Seite. Die „Über“-Seite bewirbt sie bereits.

- **Eigene KI-Agenten:** Name, System-Prompt, Begrüßung, Logo, Farbe, Tageslimit (Standard 100), Wissensquellen mit Quellenangabe-Pflicht, Gesprächsprotokoll mit Token und Kosten
- **Agenten-Teams:** bis zu 5 Agenten teilen sich eine Aufgabe, Ergebnis wird zusammengefasst
- **Agenten-Zeitpläne:** stündlich / täglich / wöchentlich, Ergebnis per E-Mail
- **Website-KI (Chatbot zum Einbetten):** Website crawlen und aufbereiten (Produkte, Preise, FAQ, Öffnungszeiten, Kontakt), Ton (professionell, freundlich, sachlich, locker), Länge (kurz, mittel, ausführlich), 5 Sprachen, Theme, Ausrichtung, Begrüßung, Fallback-Text, Entwurf/veröffentlicht/deaktiviert, Aufrufzähler
- **Veröffentlichte Nutzer-Apps** per Slug abrufbar

---

## 21. Lokale Speicherschlüssel (localStorage)

| Schlüssel | Inhalt |
|---|---|
| `sm_chats`, `sm_active_chat` | Gast-Chats, aktiver Chat |
| `sm_dark` | Dunkelmodus |
| `sm_theme` | Theme für Straw-Apps (wird gelesen, nirgends gesetzt) |
| `sm_ai_consent_v1` | KI-Einwilligung |
| `sm_speech_voice`, `sm_tts_voice` | gewählte Stimmen |
| `sm_test_plan` | Test-Plan |
| `sm_voter_id` | Umfrage-Wähler-ID |
| `sm_current_user` | alter Nutzer-Cache (Operator-Seite) |
| `strawnotes`, `strawdate_events`, `strawdocs_docs`, `strawsheets_sheets`, `strawslides_pres`, `strawqr_history` | Daten der Straw-Apps |
| `strawcloud_files` | Cloud-Einträge aus Draw/Docs/Sheets/Slides/Converter |

---

## 22. Technik & Abhängigkeiten

- **Frontend:** React 18, Vite 6, React Router 6, Tailwind 3 + tailwindcss-animate, shadcn/ui (Stil „new-york“, Radix-Bausteine), framer-motion, TanStack Query
- **Inhalte:** react-markdown + remark-gfm, recharts, react-leaflet, three.js (nur STL-Vorschau), qrcode, canvas-confetti, react-quill
- **Dateien:** jszip, xlsx, docx, jspdf, pptxgenjs, html2canvas
- **Formulare:** react-hook-form, zod
- **Sonstige installierte Pakete:** Stripe, @hello-pangea/dnd, lodash, moment, date-fns, embla-carousel, vaul, sonner, react-hot-toast
- **Backend:** Deno, `@base44/sdk` (verschiedene Versionen 0.8.31–0.8.40 je Funktion)
- **Externe Dienste im Browser:** Open-Meteo, OpenStreetMap, unpkg (Leaflet-Icons), jsDelivr (Pyodide), api.qrserver.com (StrawQR), Google Fonts, media.base44.com

---

## 23. Auffälligkeiten & Baustellen

Sortiert nach Wichtigkeit. Diese Punkte sind beim Durchlesen aufgefallen; nichts davon wurde geändert.

### Sicherheit (zuerst prüfen)

1. **Groq-API-Schlüssel im Klartext** in `src/components/AppAiChat.jsx` (Zeile 5). Die Komponente wird nirgends eingebunden, der Schlüssel steht aber im Quellcode und damit in jeder Kopie des Repos. Schlüssel bei Groq widerrufen und neu erzeugen, Zeile löschen.
2. **Newsletter-Abmeldung (`/logout_Newsletter`)** sucht im Browser nach `UserRequest` mit Benutzername **und Passwort-Hash im Klartext-Filter**. Altes Kontosystem, sollte entfernt oder über die native Anmeldung laufen.
3. **`UserRequest` hat keine Lese-Regel** (nur create/delete definiert) und enthält `password_hash`. Prüfen, ob die Tabelle öffentlich lesbar ist.
4. **Admin-Seite prüft nur „angemeldet“, nicht „Admin“.** Die Daten sind über Entity-Regeln geschützt, aber die Seite selbst öffnet sich für jeden angemeldeten Nutzer.
5. **Rabattcodes:** Ablaufarten „1 Tag / 1 Monat / 1 Jahr“ werden beim Einlösen nicht geprüft. Nicht-einmalige Codes kann derselbe Nutzer beliebig oft einlösen (Guthaben-Codes mehrfach).
6. **`groqChat` hat keine Anmelde- und keine Mengenprüfung** – jeder, der die Funktion aufruft, kann den KI-Proxy auf eure Kosten nutzen. (`agentChat` und `websiteAiChat` sind absichtlich öffentlich, haben aber wenigstens ein Tageslimit.)

### Unstimmigkeiten zwischen Teilen

7. **App-Limit Pro:** Chat sagt 20/Monat, Backend und Prompt sagen 30.
8. **Operator-Einladungen** schreiben Plan/Admin in das alte `UserRequest`, nicht in den echten `User`. Eingelöste Einladungen wirken dadurch vermutlich nicht.
9. **Mediathek-Apps:** Der Chat speichert `media_type: "app"`, das Schema erlaubt nur video/audio/music.
10. **Straw-Apps speichern „In Cloud“** in den Browser-Schlüssel `strawcloud_files`, StrawCloud selbst liest aber die Datenbank (`CloudFile`). Diese Dateien tauchen in StrawCloud nicht auf.
11. **`sm_theme` wird nie gesetzt** – alle Straw-Apps zeigen immer das StrawMind-Theme, auch wenn Mono/Ocean gewählt ist. Ebenso liest der Chat `sm_dark` beim Start nicht (startet immer hell, außer das Konto hat eine Einstellung).
12. **Getrackte QR-Codes** funktionieren nur im selben Browser, weil die Zuordnung im localStorage liegt. Auf einem fremden Handy gescannt passiert nichts außer „Weiterleitung…“.
13. **Deep Search** heißt im App-Raster „Web-Recherche“, sucht aber nur in eigenen Daten.
14. **Converter:** Viele Formatpaare werden nur umbenannt, nicht umgewandelt (z. B. Audio, Video, PDF, Archive). Tippfehler `7zp` statt `7z`.
15. **Operator-Seite** verlinkt auf `/pricing`, diese Route existiert nicht.

### Ungenutzter Code

16. Seiten `Mfa.jsx`, `OAuthConsent.jsx`, `TestPlan.jsx` und die komplette 2FA-Logik (Authenticator-App, SMS, vertrauenswürdige Geräte) sind vorhanden, aber nicht verlinkt.
17. `AppAiChat.jsx` (App-Editor-Chat) wird nirgends genutzt.
18. 98 Vorschlagsfragen werden geladen, aber nicht angezeigt.
19. Konstanten `GUEST_LIMIT = 15`, `USER_LIMIT = 20`, `CHAT_LIMIT = 10` ohne Wirkung – es gibt kein Nachrichtenlimit.
20. `regenerateSlide` (6 Modi: Layout, kürzen, mehr Visuals, professioneller, einfacher, mehr Details) ist fertig, aber ohne Knopf.
21. Stripe-Pakete und `isIosApp` ohne Verwendung.

### Recht & Texte

22. **Impressum:** nur „Nils Reimann, Deutschland“ – eine vollständige ladungsfähige Anschrift fehlt, und es nennt noch TMG/RStV (inzwischen DDG/MStV). Ich bin kein Anwalt; das sollte jemand mit Rechtskenntnis prüfen.
23. Die Anmelde-Seiten `/login` und `/register` sind englisch, der Rest deutsch.
24. Der System-Prompt sagt der KI „Wissensstand Anfang 2025“.
