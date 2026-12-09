# Supervok, Maxvok, App-Symbole, Widgets (v7)

## Stufen
| | Gratis | Supervok | Maxvok |
|---|---|---|---|
| Herzen | 5, laden nach | unbegrenzt | unbegrenzt |
| Winterschlaf-Vorrat | 2 | 5 | 9 |
| Pilze je Lektion | x1 | x2 | x3 |
| Chat-XP am Tag | 20 | 40 | 60 |
| App-Symbol | Piks + Flammen per Serie | + Supervok | + Maxvok |
| Widgets | Wald | Mint, Rand, Abzeichen | Gold, Rand, Abzeichen |

Alle Werte stehen in `Sources/Domain/Plan.swift` (getestet: `tools/linux_checks/logic/main.swift`, Abschnitte 23 bis 25).
KI-Funktionen sind in allen Stufen gleich (nicht gesperrt).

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
