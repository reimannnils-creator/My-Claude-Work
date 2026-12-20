# Umbauplan Runde 3 · 20.12.2026

Grundlage: `apple-creator-studio-runde3.md`, `agenten-runde3.md`, `designauftrag-runde3.md`, das OpenCode-Video und die vier mitgelieferten HTML-Elemente.

## Leitlinien (aus der Recherche)
1. **Zwei Ebenen.** Der Inhalt ist flach und matt. Glas liegt nur auf der Bedienebene (Seitenleiste, Symbolleiste) und nie auf Glas. (HIG Materials; Pixelmator Pro 4.0 als einzige echte Glas-Umsetzung.)
2. **Weniger Dekor.** Kein Verlauf im Inhalt, keine Leuchteffekte, keine Emoji. Eine Akzentfarbe an wenigen Stellen (Senden, aktiver Eintrag, Fokus). Das war der KI-Look der Version 1.
3. **Eckig, wo gewünscht.** Die Chat-Eingabe hat Radius 0. Das ist eine bewusste Abweichung von Apples Konzentrizität und wird im Token-Satz als Ausnahme geführt. Alles andere folgt der konzentrischen Radiuslogik.
4. **Schrift:** System-Schrift (SF auf Apple). Body 13 pt, Sekundär 11 pt, Beschriftungen 10 pt, Titel 15/17 pt. Chat-Text 15 pt. Monospace für Code, Kürzel und Metazeilen (wie OpenCode).
5. **Kürzel sichtbar** (OpenCode, Codex): eine Hinweiszeile unter der Eingabe und ein Palette-Dialog (Strg+P).

## OpenHarness
| Bereich | Umsetzung | Quelle |
|---|---|---|
| Start | Startanimation: Das Logo setzt sich aus Silber- und Limettenpartikeln zusammen (Konzept `OpenHarness-Konzept.md`), dann blendet die Eingabe ein. Der Platzhalter wird getippt (Element „Chat inbox“) | Marke, OpenCode-Hero |
| Eingabe | Eckig, Karte `#1C1C1F`, 1-px-Rahmen mit Shader (Silber, Limette nur als Lichtkante), Plus-Knopf (Anhänge, Slash, Plugins), eckiger Senden-Knopf. Löschen löst Zeichen zu Pixelstaub auf. Unter der Karte eine Steuerzeile: Modus, Modell, Projekt, Kontext-Meter. Darunter Hinweise zu Kürzeln | Chat inbox 1, Claude Desktop, OpenCode |
| Anhänge | Dateichips über der Karte, Bilder als Miniaturen, `@datei`-Pills | Chat inbox 1, OpenCode |
| Nachrichten | Nutzer: flacher Block mit Balken links (OpenCode). Antwort: reiner Text, begrenzte Zeilenlänge (`maxProseWidth`). Tool-Zeilen grau und einzeilig („Explored: 3 reads“) | OpenCode, Claude Code |
| Aktionen | Dropdown-Leiste je Nachricht: Kopieren, Wiederholen, Zurücksetzen, Löschen | Dropdown Menu 3 |
| Diff | Flache Farbblöcke (Hinzufügen/Entfernen), Zeilennummern, Rand neutral | OpenCode (Farben abgeleitet, nicht belegt) |
| Freigabe | Eigener Block: Befehl oder Diff, „Allow once · Always (Chat) · Reject“, Zähler bei mehreren, Hinweiszeile zu Kürzeln | OpenCode, Claude Code |
| Laden | Pixelraster mit Prozentanzeige für Modell-Downloads und die Wartezeit | Loading State 3 |
| Meldungen | Eckiger Toast oben rechts mit Pixelleiste | Toast 1 |
| Statuszeile | Unten: Modus-Badge, Ordner/Branch, Tokens (Prozent), `esc interrupt`, `ctrl+p commands` | Claude Code, Codex, OpenCode |
| Seitenleiste | Schwebende Insel links (HIG): Logo, Neuer Chat, Suche, Projekte, Chats, Einstellungen. Zwei Ebenen | HIG, Claude Desktop |
| Rechte Leiste | Optional, einklappbar: Änderungen (+/−), Kontext, Hintergrundaufgaben | Claude Desktop Session rail |

## Suite-Apps (Office und Kreativ)
1. **Oberfläche nach Apple-Ordnung:** Symbolleiste in höchstens drei Gruppen mit einfarbigen Symbolen ohne Rahmen, Titel kurz, genau eine primäre Aktion rechts. Links der Seitenleisten-Schalter, rechts Inspektor-Schalter, Suche und „Mehr“.
2. **Keine Kapselreihen mehr.** Gruppen sind Container, nicht einzelne Knöpfe.
3. **Rechte Leiste als Inspektor mit Reitern** (Format · Animieren · Dokument nach Keynote/Pages, Werkzeug-Optionen nach Pixelmator).
4. **Anzeige-Option:** Symbole, Symbole und Text, nur Text (Standard Symbole).
5. **Eine Radiuslogik** (konzentrisch) und die Schriftskala 13/11/10 pt.
6. **Scroll-Edge:** weicher Ausblend-Rand unter den Leisten statt harter Linie.
7. **Fachliche Konstanten:** Zeitleiste unten (Videoschnitt), Ebenen links und Werkzeuge rechts (Bildbearbeitung), Control Bar oben (Audio).

## Reihenfolge
1. OpenHarness-Oberfläche (Start, Eingabe, Elemente, Nachrichten, Freigabe, Statuszeile).
2. Gemeinsamer Rahmen der Suite (`shared/core.css`/`core.js`).
3. Pro App die Werkzeuge in die neue Ordnung bringen, Screenshot-Prüfung, Neuveröffentlichung.

## Offen
- Hintergrundgrafik: Original fehlt.
- Maße: Apple veröffentlicht keine Pixelwerte. Radien und Abstände bleiben eigene, begründete Festlegungen.
- Grok Build: keine UI-Beschreibung lesbar.
