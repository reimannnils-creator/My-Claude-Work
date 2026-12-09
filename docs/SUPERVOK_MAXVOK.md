# Supervok, Maxvok, App-Symbole, Widgets (v7)

## Stufen
| | Gratis | Supervok | Maxvok |
|---|---|---|---|
| Herzen | 5, laden nach | unbegrenzt | unbegrenzt |
| Winterschlaf-Vorrat | 2 | 5 | 9 |
| Pilze je Lektion | x1 | x2 | x3 |
| Chat-XP am Tag | 20 | 40 | 60 |
| App-Symbol | Piks + Flammen per Serie | + Supervok | + Maxvok (schwarz, 3D-Piks) |
| Widgets | Wald | Mint, Rand, Abzeichen | Gold, Rand, Abzeichen |
| KI-Guthaben von uns (Claude, ChatGPT, ElevenLabs-Stimme, Spracherkennung) | nein | nein | ja (Server nötig) |
| Claude-Skill „Kursbauer“ | nein | nein | ja |
| Kurs-ZIP importieren und ausgeben | nein | nein | ja |

Alle Werte stehen in `Sources/Domain/Plan.swift` (getestet: `tools/linux_checks/logic/main.swift`, Abschnitte 23 bis 25).
Die KI-Funktionen mit eigenem Schlüssel sind in allen Stufen gleich (nicht gesperrt). Nur das Guthaben von uns ist Max.

## Abos (StoreKit 2) einrichten
In App Store Connect eine Abo-Gruppe anlegen, Maxvok höher einstufen als Supervok:
- `com.nilsreimann.bettervok.super.monthly`, `com.nilsreimann.bettervok.super.yearly`
- `com.nilsreimann.bettervok.max.monthly`, `com.nilsreimann.bettervok.max.yearly`

Die Kennungen stehen in `Sources/Services/PlanService.swift` (`catalog`). Preise kommen vom App Store, nicht aus dem Code.
Für die App-Store-Prüfung fehlen noch Links zu Datenschutz und Nutzungsbedingungen im Upgrade-Bildschirm.

Solange der App Store die Produkte nicht kennt, zeigt der Bildschirm den 7-Tage-Testzugang (`AppStore.startTrial`, rein lokal,
je Stufe einmal). Vor der Veröffentlichung entscheiden: lassen, durch ein Einführungsangebot im App Store ersetzen oder entfernen.

## App-Symbole
Sieben Symbole: Piks (Standard), Supervok, Maxvok, Glut (30 Tage Serie), Rotglut (100), Zauberfeuer (200), Jahresfeuer (365).
Die Serien-Symbole zählen die beste Serie, die man je hatte. Supervok- und Maxvok-Symbol gehen zurück auf Piks, wenn die Stufe endet.
Asset-Sätze: `Resources/Assets.xcassets/Icon*.appiconset`, Vorschauen: `IconPreviews`, Namen: `project.yml` (`ASSETCATALOG_COMPILER_ALTERNATE_APPICON_NAMES`).
Neu erzeugen: `python3 tools/art/icons_v11.py` (Playwright, Quellen in `tools/art/icons_v11/`).
Das Standard-Symbol (`AppIcon.appiconset`) wurde nicht verändert.

## Widgets
Zwei Widgets: „Serie & Tagesziel“ (klein, mittel, groß, Sperrbildschirm) und „Wörter üben“ (klein, mittel, Sperrbildschirm).
Daten: `Shared/WidgetSnapshot.swift` (alte Snapshots bleiben lesbar), geschrieben von `Sources/Core/WidgetBridge.swift`.
Bilder: `Widgets/Assets.xcassets` (aus `icons_v11.py`, Funktion `build_widgets`). Ansichten: `Widgets/WidgetViews.swift`.
Screenshots: Workflow `bettervok-shots` bindet die Widget-Ansichten für `-BVShot crop-widgets-free|super|max` in die App ein.


## Maxvok (v8): schwarz, 3D, mit KI-Guthaben
**Aussehen** (nach den Vorlagen von Duolingo Max und Super): `Sources/UI/MaxStage.swift`.
- Max: schwarz, Piks als glänzende 3D-Figur (13 Drehbilder, `Assets.xcassets/MaxPiks`), Spiegelung auf dem Boden, Glow, der dem Finger folgt (im Leerlauf kreist er), Schriftzug „MAX“ grün zu cyan mit Rand, Startbild für Max-Nutzer, 3D-Werbekarten (`PlanAdCard`, `PlanOwnCard`), schließbare Werbung auf „Üben“ (kommt nach 7 Tagen wieder).
- Super: dunkelblau, Piks als Komet, pinker Knopf. Verwalten-Seite `PlanManageView` mit Schalter für das App-Symbol.
- Die 3D-Bilder sind kein KI-Bild: `tools/art/max3d.py` ist ein eigener Raymarcher (numpy). Drehbilder: `max3d.py --frames 13 --size 480 --ss 2 --span 36`, dann `max_frames_to_assets.py`. Symbol: `max_icon.py` (ca. 10 Minuten bei `--ss 2`; `--from-png` schreibt ein fertiges Bild in den Katalog).

**KI-Guthaben**: Die App schickt ihren StoreKit-Beleg an einen Server (`server/max-proxy`), der ihn gegen Apple prüft und dann mit **Nils' eigenen Schlüsseln** Claude, ChatGPT, ElevenLabs und Scribe anspricht. In der App steckt kein Schlüssel. Einrichtung: `server/max-proxy/README.md` (ca. 20 Minuten), danach die Adresse in `project.yml` bei `BV_MAX_CLOUD_URL` eintragen. Ohne Adresse bleibt alles beim eigenen Schlüssel. Monatsgrenzen je Abo: 1,5 Mio. Chat-Tokens, 150 000 Zeichen Stimme, 3600 s Spracherkennung (im Server einstellbar).

**Claude-Skill „Kursbauer“** (`skills/kursbauer`, als `Resources/Kursbauer.skill` in der App, Knopf unter „Kurse austauschen“): Claude baut Kurse als ZIP. Jede Aufgabe trägt `words` (die Karten, die sie lehrt), damit Schwächen Aufgaben vorziehen; die Figur je Aufgabe (`character`) und Sprachdateien (ElevenLabs über `make_audio.py` oder das ElevenLabs-Werkzeug in Claude). Prüfen: `validate_course.py`, packen: `pack_course.py`. Der Beispielkurs `beispiel/latein12` wird im Linux-Test in die App-Logik gelesen.

**Sprechen (STT)**: Sprech-Aufgaben nehmen die Aufnahme zusätzlich als WAV auf; mit Maxvok verfeinert ElevenLabs Scribe das Ergebnis (ohne Netz zählt die Geräteerkennung).

**Nicht getestet** (nur auf Mac/mit echten Konten möglich): echter StoreKit-Kauf, Prüfung einer echten Apple-Signatur, echte Aufrufe an Anthropic/OpenAI/ElevenLabs, Server im Betrieb. Der Server ist lokal mit selbstgebauten Zertifikatsketten und gespielten Antworten getestet (`node server/max-proxy/test/run.mjs`).
