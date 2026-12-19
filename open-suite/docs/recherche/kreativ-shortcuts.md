# Kreativ-Shortcuts: Verifikation gegen Herstellerseiten

Abrufdatum: **2026-12-19**. Bearbeiter: Sonnet B. Ziel: korrigierte, exakte Listen für Photoshop, Premiere Pro, Audition, Illustrator, Final Cut Pro, Logic Pro, Pixelmator Pro und Keynote. Diese Datei ersetzt die als `[M]` markierten Kürzel der ersten Rückgabe, soweit unten bestätigt.

## Statuslegende und Zugriff
- **[V]** = Wert direkt aus der offiziellen Apple-Support-Seite gelesen (Seite vollständig abgerufen und tabellarisch geparst).
- **[V-A]** = Wert direkt auf helpx.adobe.com gelesen (Direktabruf 2026-12-19, nachdem der Host freigegeben war). Gilt wie [V].
- **[S]** = nur aus einem Suchauszug einer helpx.adobe.com-Seite, Seite nicht selbst gelesen. In dieser Fassung bei Adobe nur noch dort, wo ein Abruf scheiterte oder die Seite den Wert nicht enthält.
- **[M]** = Modellwissen, nicht gegen Herstellerseite geprüft. Nur als Hinweis, nicht als Abnahmekriterium verwenden.
- Schreibweise Windows / macOS: Ctrl = Command, Alt = Option. Bei Apple-Apps nur macOS.

**Zugriff auf Adobe (Update):** helpx.adobe.com ist jetzt per Direktabruf lesbar (`curl -sL`, ohne Zusatz-Header; Umleitungen werden gefolgt). Die frühere Fassung beruhte auf Suchauszügen, weil Abrufe mit 403 scheiterten. Die Abschnitte 5 bis 8 sind deshalb neu geschrieben. Gelesene Seiten:
- Photoshop: Shortcut-PDF `https://helpx.adobe.com/content/dam/help/en/photoshop/using/default-keyboard-shortcuts/photoshop-keyboard-shortcuts.pdf` (mit `pdftotext -layout` gelesen), `.../photoshop/desktop/get-started/set-up-toolbars-panels/history-panel-overview.html`, Export-Seiten unter `.../photoshop/desktop/save-and-export/`.
- Premiere: `https://helpx.adobe.com/premiere/desktop/get-started/keyboard-shortcuts/default-keyboard-shortcuts.html` (Stand 2026-01-07), Export-Referenz `.../premiere/desktop/render-and-export/export-files/overview-of-export-settings.html` (2026-08-18), History-Seite.
- Audition: `https://helpx.adobe.com/audition/desktop/keyboard-shortcuts/default-keyboard-shortcuts.html` (2026-06-17), Save/Export, Convert Sample Type, Undo/History, Supported formats.
- Illustrator: `https://helpx.adobe.com/illustrator/desktop/get-started/preferences-and-settings/default-keyboard-shortcuts-for-illustrator.html` (2026-11-13), Undo-Seite (2026-10-25), Export-Formate-Referenz (2026-10-24).

## Korrekturen gegenüber der ersten Rückgabe (Stand nach Adobe-Direktabruf)
1. **Final Cut Pro: Cmd+E ist "Share to Default Destination"**, nicht fest "Master File" [V].
2. **Premiere:** Das Produkt heißt in der aktuellen Hilfe **"Premiere"** (Pfad `/premiere/desktop/`, Rush ist eingestellt). Ripple Delete: **Shift+Delete** (Edit-Menü) und **Alt+Backspace / Opt+Delete** (Timeline-Panel) [V-A]. Die frühere Annahme "32 Undo-Stufen" stammt aus einer alten Seite, die aktuelle Seite nennt **keine Zahl** (siehe Abschnitt 9).
3. **Illustrator:** Ungroup = **Shift+Ctrl+G**, Group = Ctrl+G [V-A]. **Shift+Ctrl+O (Create Outlines) steht auf der aktuellen Default-Seite nicht.** Meine frühere Aussage "bestätigt" war falsch und ist **[U]**. Ebenso fehlen dort **Ctrl+4** (Letzten Pathfinder-Effekt anwenden) und **Shift+Ctrl+F9**. Sie stammten aus einem Suchauszug einer älteren Seite und sind **[U]**. **Rechteck = M, Ellipse = L** [V-A] (vorher [M]). Lasso = **Q**, Magic Wand = **Y**, Pencil = **N**.
4. **Illustrator: "Ctrl+0 = Fit artboard"** ist auf der Seite nicht belegt. Belegt sind Ctrl+1 (100 %), **Ctrl+Alt+0** (alle Zeichenflächen einpassen) und Doppelklick auf das Hand-Werkzeug (Zeichenfläche einpassen) [V-A].
5. **Audition:** Es gibt auf der offiziellen Seite **kein** Split-Kürzel (Ctrl+K entfällt). Die Seite nennt ausdrücklich "partial lists" (die wichtigsten, nicht alle) [V-A].
6. **Photoshop:** Step Backward = **Ctrl+Alt+Z**, Step Forward = **Ctrl+Shift+Z** (Adobe-PDF, Abschnitt Filtergalerie, gilt als globale Schritt-Befehle) und "Undo last command" = **Ctrl+Z** [V-A]. **Standard der Protokollobjekte: 20, Maximum 1.000** [V-A], die frühere Angabe "Elements 50" gilt nicht für Photoshop. Frame-Tool = **K**, Artboard-Tool = **V** (gleiche Taste wie Move) laut Tabelle [V-A].
7. **Logic Pro:** Inspektor-Kürzel steht nicht in den abgerufenen Key-Command-Tabellen, Apples Seite "Inspector interface" nennt I [S]. Smart Controls = **Y** [V].
8. **Photoshop WebP:** Die frühere Aussage, WebP sei über "Save a Copy" speicherbar (Photoshop 23.2+), konnte ich nicht auf der Seite bestätigen (der KB-Link lieferte 404) [S].

---

## 1. Final Cut Pro (Mac) [V]
Quelle: https://support.apple.com/guide/final-cut-pro/ver90ba5929/mac (Keyboard shortcuts in Final Cut Pro for Mac, vollständig geparst, 2026-12-19). Undo/Redo: Quelle derselben Seite. Anpassen: Befehls-Editor (Option-Command-K).

| Aktion | Shortcut |
|---|---|
| Undo | Command-Z |
| Redo | Shift-Command-Z |
| Befehls-Editor öffnen | Option-Command-K |
| Bibliothek öffnen | Command-O |
| Neues Projekt | Command-N |
| Neues Event | Option-N |
| Medien importieren | Command-I |
| Share auf Standardziel | Command-E |
| Blade (an Skimmer/Playhead schneiden) | Command-B |
| Blade All | Shift-Command-B |
| Auswahl-Werkzeug | A |
| Blade-Werkzeug | B |
| Trim-Werkzeug | T |
| Position-Werkzeug | P |
| Range-Selection-Werkzeug | R |
| Zoom-Werkzeug | Z |
| Hand-Werkzeug | H |
| Transform-Werkzeug | Shift-T |
| Crop-Werkzeug | Shift-C |
| Append to Storyline | E |
| Insert (an Skimmer/Playhead) | W |
| Overwrite | D |
| Connect to Primary Storyline | Q |
| Zeitleiste: Play/Pause | Space |
| Play vorwärts (mehrfach = schneller) | L |
| Play rückwärts (mehrfach = schneller) | J |
| Stop | K |
| Nächster Frame / vorheriger Frame | Pfeil rechts / Pfeil links |
| 10 Frames vor / zurück | Shift-Pfeil rechts / Shift-Pfeil links |
| Nächster / vorheriger Schnittpunkt | ' (Apostroph) / ; (Semikolon) |
| Zum Anfang / Ende | Home / End |
| Skimming ein/aus | S |
| Audio-Skimming ein/aus | Shift-S |
| Snapping ein/aus | N |
| Marker setzen | M |
| Range Start / Ende setzen | I / O |
| Zu Range-Start / Range-Ende | Shift-I / Shift-O |
| Favorit | F |
| Löschen (Auswahl) | Delete |
| Standardübergang hinzufügen | Command-T |
| Zoom in / aus | Command-Plus / Command-Minus |
| Zoom to Fit | Shift-Z |
| Browser / Zeitleiste / Viewer aktivieren | Command-1 / Command-2 / Command-3 |
| Inspektor ein/aus | Command-4 |
| Effekt-Browser ein/aus | Command-5 |
| Videoscopes ein/aus | Command-7 |
| Hintergrundaufgaben | Command-9 |
| Sidebar ein/aus | Command-Gravis (`) |
Hinweis: Das L/J/K-Verhalten entspricht dem Modell "Play vorwärts: mehrmals L erhöht die Geschwindigkeit" laut Tabelle.

**Undo-Verhalten:** Die Schrittzahl ist in den abgerufenen Seiten nicht angegeben [U].

---

## 2. Logic Pro (Mac, Guide Version 13.0) [V]
Quellen (alle 2026-12-19, "U.S. default preset"):
- https://support.apple.com/guide/logicpro/global-commands-lgcp02bf31b6/mac
- https://support.apple.com/guide/logicpro/main-window-tracks-and-various-editors-lgcpe8314fe2/mac
- https://support.apple.com/guide/logicpro/various-windows-lgcp665bbccc/mac
- https://support.apple.com/guide/logicpro/tool-menu-lgcp0182c4e5/mac
Hinweis: "𝍖" in Apples Tabellen bedeutet Ziffernblock-Taste. Die Zahlenpad-Befehle sind hier weggelassen.

| Aktion | Shortcut |
|---|---|
| Undo | Command-Z |
| Redo | Shift-Command-Z |
| Undo History (Fenster) | Control-Option-Command-Z |
| Neues leeres Projekt | Shift-Command-N |
| Neues Projekt aus Vorlage | Command-N |
| Projekt öffnen | Command-O |
| Sichern | Command-S |
| Sichern als | Shift-Command-S |
| Import | Command-I |
| Bounce | Command-B |
| Einstellungen | Command-Komma (,) |
| Wiedergabe oder Stopp | Space |
| Aufnahme | R |
| Zurück / Vorwärts | Komma (,) / Punkt (.) |
| Schnell zurück / schnell vorwärts | Shift-Komma / Shift-Punkt |
| Zum Anfang | Return |
| Zum Ende der letzten Region | Option-Return |
| Zur linken / rechten Locator-Position | Control-Shift-Komma / Control-Shift-Punkt |
| Cycle-Modus umschalten | C |
| Metronom umschalten | K |
| Count-in umschalten | Shift-K |
| Marker erstellen | Option-Apostroph (') |
| Locators/Loop aus Region setzen und Cycle aktivieren | Command-U |
| Hauptfenster öffnen | Command-1 |
| Mixer öffnen | Command-2 |
| Step Sequencer öffnen | Command-3 |
| Piano Roll öffnen | Command-4 |
| Score-Editor öffnen | Command-5 |
| Audio-File-Editor öffnen | Command-6 |
| Mixer ein/aus | X |
| Smart Controls ein/aus | Y |
| Piano Roll ein/aus | P |
| Browser ein/aus | B |
| Quick Help ein/aus | Shift-Fragezeichen (?) (Shift-Slash) |
| Key-Command-Zuweisungen öffnen | Option-K |
| Vollbild | Control-Command-F |
| Neue Spur | Option-Command-N |
| Neue Audiospur | Option-Command-A |
| Neue Software-Instrument-Spur | Option-Command-S |
| Spur mit Duplikat-Einstellungen | Command-D |
| Spur löschen | Command-Delete |
| Regionen/Events am Playhead teilen | Command-T |
| Regionen/Noten verbinden (Join) | Command-J |
| Quantisieren | Q |
| Snap to Grid umschalten | Command-G |
| Cut / Copy / Paste | Command-X / Command-C / Command-V |
| Alles auswählen | Command-A |
| Zoom horizontal aus / ein | Command-Pfeil links / Command-Pfeil rechts |
| Zoom vertikal aus / ein | Command-Pfeil oben / Command-Pfeil unten |
| Zoom auf Auswahl oder alles | Z |
| Werkzeugmenü anzeigen | T |
| Werkzeuge (nur bei offenem Werkzeugmenü): Pencil P, Eraser E, Scissors I, Join J, Finger F, Text Shift-T, Zoom Y, Solo S, Mute M, Quantize Q, Velocity V, Automation Select U, Automation Curve W, Fade A, Marquee R, Flex X, Brush B, Layout L, Resize Z, Camera C, Crosshair H, MIDI Thru Shift-M, Gain G | siehe Zelle |
| Inspektor ein/aus [S] | I |

**Undo-Verhalten:** Es gibt ein eigenes Undo-History-Fenster (Control-Option-Command-Z). Anzahl der Schritte nicht aus den Seiten abgeleitet [U].

---

## 3. Pixelmator Pro (Mac) [V]
Quelle: https://support.apple.com/guide/pixelmator-pro/keyboard-shortcuts-and-gestures-pix71a3304c4/mac (vollständig gelesen, 2026-12-19).

| Aktion | Shortcut |
|---|---|
| Undo / Redo | Command-Z / Shift-Command-Z |
| Neues Bild oder Vorlage | Command-N |
| Öffnen | Command-O |
| Sichern | Command-S |
| Dokument als neuen Tab duplizieren | Shift-Command-S |
| Exportieren | Command-E |
| Für Web exportieren | Shift-Command-E (auch K als Werkzeug) |
| Zoom ein / aus | Command-Plus / Command-Minus |
| Zoom to Fit | Command-0 |
| Originalgröße | Command-1 oder Option-Command-0 |
| Hand-Werkzeug temporär | Space gedrückt halten |
| Zeichenfläche (Bildgröße ändern) | Option-Command-C (Canvas), Option-Command-I (Bildgröße) |
| Tools: Style | S |
| Arrange | V |
| Color Picker | I |
| Free Selection | L (Shift-L wechselt Free/Polygonal/Magnetic) |
| Rectangular Selection | M |
| Oval Selection | Y |
| Color Selection | W |
| Quick Selection | Q |
| Paint | B |
| Erase | E |
| Color Fill | N |
| Gradient Fill | G |
| Repair | R |
| Clone | O |
| Shape | U (Shift-U wechselt) |
| Pen | P (Shift-P wechselt) |
| Type | T (Shift-T wechselt) |
| Color Adjustments | A |
| Effects | F |
| Crop | C |
| Zoom | Z |
| Hand | H |
| Ebene oder Auswahl duplizieren | Command-J oder Shift-Command-D |
| Neue leere Ebene | Shift-Command-N |
| Ebenen gruppieren / Gruppe auflösen | Command-G / Shift-Command-G |
| Ebenen zusammenführen / alle zusammenführen | Option-Command-E / Option-Shift-Command-E |
| Ebene sperren | Schrägstrich (/) |
| Ebenen-Sichtbarkeit | Option-Command-Komma (,) |
| Clipping-Maske | Option-Command-G |
| Ebene nach vorne / hinten (eine Stufe) | Command-] / Command-[ |
| Alles auswählen / aufheben / umkehren | Command-A / Command-D / Shift-Command-I |
| Select Subject | Control-S |
| Auswahl und Maske | Option-Command-R |
| Hintergrund entfernen | Shift-Delete |
| Super Resolution | Option-Command-U |
| Pinselgröße größer / kleiner | ] / [ |
| Pinsel härter / weicher | Shift-] / Shift-[ |
| Vorder-/Hintergrundfarbe auf Schwarz/Weiß | D |
| Farben tauschen | X |
| Opazität setzen (Style-Werkzeug) | Zifferntaste, 0 einmal = 100 %, zweimal = 0 % |
Hinweis: Mehrere Einzeleinträge sind Modifier-Gesten (Shift-Ziehen usw.) und nicht aufgeführt.

**Undo-Verhalten:** Der Guide führt "Restore an earlier document version" (Versionen). Schrittzahl bei Undo nicht belegt [U].

---

## 4. Keynote (Mac) [V]
Quelle: https://support.apple.com/guide/keynote/keyboard-shortcuts-tanfde4a3e6d/mac (2026-12-19; Seite selbst nennt: "Some keyboard shortcuts can be changed in System Settings").

| Aktion | Shortcut |
|---|---|
| Themenauswahl öffnen (Neu) | Command-N |
| Öffnen | Command-O |
| Sichern | Command-S |
| Sichern als | Option-Shift-Command-S |
| Präsentation duplizieren | Shift-Command-S |
| Drucken | Command-P |
| Undo / Redo | Command-Z / Shift-Command-Z |
| Alles auswählen / Auswahl aufheben | Command-A / Shift-Command-A |
| Ausschneiden / Kopieren / Einfügen | Command-X / Command-C / Command-V |
| Einfügen und Stil anpassen | Option-Shift-Command-V |
| Zoom ein / aus | Shift-Command-> / Shift-Command-< |
| Originalgröße | Command-0 |
| Folie ins Fenster einpassen | Option-Command-0 |
| Zoom auf Auswahl | Shift-Command-0 |
| Vollbild | Control-Command-F |
| Lineale | Command-R |
| Toolbar ein/aus | Option-Command-T |
| Inspektor-Seitenleisten ein/aus | Option-Command-I |
| Objektliste ein/aus | Shift-Command-L |
| Folienlayouts bearbeiten (Ansicht) | Shift-Command-E |
| Neues Folienlayout (in dieser Ansicht) | Shift-Command-N |
| Nächste / vorherige Folie | Pfeil unten / Pfeil oben |
| Zu Folie gehen | Control-Command-G |
| Folie duplizieren | Command-D |
| Folie überspringen / einblenden | Shift-Command-H |
| Fette / kursive / unterstrichene Schrift | Command-B / Command-I / Command-U |
| Schriftgröße größer / kleiner | Command-Plus / Command-Minus |
| Schriften-Fenster / Farben-Fenster | Command-T / Shift-Command-C |
| Link einfügen | Command-K |
| Text linksbündig / zentriert / rechtsbündig | Command-{ / Command-| / Command-} |
| Objekt duplizieren | Command-D |
| Objekte gruppieren | Option-Command-G |
| Objekte sperren | Command-L |
| Nach vorn / nach hinten | Shift-Command-F / Shift-Command-B |
| Präsentation abspielen | Option-Command-P |
| Vortragsnotizen ein/aus | Shift-Command-P |
| Pause / Pause mit Schwarz / Pause mit Weiß (Wiedergabe) | F / B / W |
| Zeiger ein/ausblenden (Wiedergabe) | C |
| Tastaturkürzel anzeigen (Wiedergabe) | ? oder / |
| Video abspielen/pausieren (Wiedergabe) | Space (Play) / K (Pause oder fortsetzen) |

---

## 5. Photoshop (Desktop) [V-A]
Quelle: Adobe-PDF "Keyboard shortcuts | Photoshop" (`https://helpx.adobe.com/content/dam/help/en/photoshop/using/default-keyboard-shortcuts/photoshop-keyboard-shortcuts.pdf`, gelesen mit pdftotext, 2026-12-19). Die Übersichtsseite `https://helpx.adobe.com/photoshop/using/default-keyboard-shortcuts.html` leitet auf `.../photoshop/desktop/get-started/settings-and-preferences/view-keyboard-shortcuts.html` um und verweist auf dieses PDF. Dialog für alle Kürzel: Alt+Shift+Ctrl+K / Option+Shift+Command+K [V-A, Seite "View keyboard shortcuts"; die Taste steht auch in der Suchauskunft]. Hinweis: Im PDF ist der Abschnitt "Use the History panel" mit einem Textblock des Abschnitts "Commonly used" gefüllt (Fehler im Adobe-Dokument). Eigene History-Panel-Kürzel gibt es dort nicht.

### Werkzeuge (Windows = macOS)
| Werkzeug | Taste |
|---|---|
| Verschieben (Move) | V |
| Zeichenfläche (Artboard) | V (gleiche Gruppe wie Move) |
| Auswahlrechteck, Auswahlellipse | M |
| Lasso, Polygon-Lasso, Magnetisches Lasso | L |
| Zauberstab, Schnellauswahl, Objektauswahl | W |
| Zuschneiden, Slice, Perspektivisch zuschneiden | C |
| Pipette, Farbaufnahme, Lineal, Notiz | I |
| Rahmen (Frame) | K |
| Bereichsreparatur-, Reparaturpinsel, Patch, Rote Augen | J |
| Pinsel, Buntstift, Farbe ersetzen, Mischpinsel | B |
| Kopierstempel, Musterstempel | S |
| Protokollpinsel, Kunstprotokollpinsel | Y |
| Radiergummi, Hintergrund-Radiergummi, Magischer Radiergummi | E |
| Verlauf, Füllwerkzeug | G |
| Abwedler, Nachbelichter, Schwamm | O |
| Zeichenstift, Freiform-, Kurvenzeichenstift | P |
| Text (horizontal, vertikal, Maske) | T |
| Pfadauswahl, Direktauswahl | A |
| Rechteck, Ellipse, Polygon, Linie, Eigene Form | U |
| Hand (mit Leertaste temporär) | H |
| Ansicht drehen | R |
| Zoom | Z |
| Standard- / Schnellmaskenmodus | Q |
| Standardfarben Vorder-/Hintergrund | D |
| Vorder-/Hintergrundfarbe tauschen | X |
| Pinselgröße kleiner / größer | [ / ] |
| Pinselhärte weicher / härter | { / } |
| Vorheriger / nächster Pinsel | , / . |
| Werkzeuge in Gruppe durchschalten | Shift + Taste (wenn Voreinstellung "Umschalttaste für Werkzeugwechsel" aktiv) oder Alt/Option-Klick auf das Werkzeug |

### Bearbeiten und Auswahl
| Aktion | Windows | macOS |
|---|---|---|
| Letzten Befehl rückgängig | Ctrl + Z | Command + Z |
| Schritt zurück | Ctrl + Alt + Z | Command + Option + Z |
| Schritt vor | Ctrl + Shift + Z | Command + Shift + Z |
| Frei transformieren | Ctrl + T | Command + T |
| Auswahl aufheben | Ctrl + D | Command + D |
| Auswahl hinzufügen / abziehen / schneiden | Shift-Ziehen / Alt-Ziehen / Shift+Alt-Ziehen | Shift-Ziehen / Option-Ziehen / Shift+Option-Ziehen |
| Füllen-Dialog | Shift + F5 | Shift + F5 |
| Mit Vordergrundfarbe füllen | Alt + Backspace | Option + Delete |
| Mit Hintergrundfarbe füllen | Ctrl + Backspace | Command + Delete |
| Aus Protokoll füllen | Ctrl + Alt + Backspace | Command + Option + Delete |
| Auswahl weichzeichnen (Feather) | Shift + F6 | Shift + F6 |
| Auswahl umkehren | Shift + F7 | Shift + F7 |
| Zurücksetzen (Revert) | F12 | F12 |
| Alle anderen Dokumente schließen | Ctrl + Alt + P | Command + Option + P |
| Auswahl 1 Pixel / 10 Pixel verschieben | Pfeiltaste / Shift + Pfeiltaste | Pfeiltaste / Shift + Pfeiltaste |
| Zuschnitt bestätigen / abbrechen | Enter / Esc | Return / Esc |
| Zuschnittsabdeckung umschalten | / | / |
| Typografie: Schrift größer / kleiner | Ctrl + Shift + > / < | Command + Shift + > / < |

### Ansicht
| Aktion | Windows | macOS |
|---|---|---|
| Bildschirmmodus wechseln | F (rückwärts Shift + F) | F (Shift + F) |
| Ansicht auf 100 % | Ctrl + 1 oder Doppelklick auf Zoom | Command + 1 oder Doppelklick auf Zoom |
| Bild ins Fenster einpassen | Doppelklick auf Hand | Doppelklick auf Hand |
| Zwischen Dokumenten wechseln | Ctrl + Tab | Control + Tab |
| Zum vorherigen Dokument | Shift + Ctrl + Tab | Shift + Command + ` |
| Hand temporär | Leertaste | Leertaste |
| Zoomrahmen verschieben | Leertaste-Ziehen | Leertaste-Ziehen |
| Hilfe | F1 | Hilfe-Taste |

### Ebenen (Layers-Panel)
| Aktion | Windows | macOS |
|---|---|---|
| Neue Ebene | Ctrl + Shift + N | Command + Shift + N |
| Ebene durch Kopie | Ctrl + J | Command + J |
| Ebene durch Ausschneiden | Shift + Ctrl + J | Shift + Command + J |
| Ebenen gruppieren / Gruppierung aufheben | Ctrl + G / Ctrl + Shift + G | Command + G / Command + Shift + G |
| Schnittmaske erstellen/lösen | Ctrl + Alt + G | Command + Option + G |
| Alle Ebenen auswählen | Ctrl + Alt + A | Command + Option + A |
| Sichtbare Ebenen vereinen | Ctrl + Shift + E | Command + Shift + E |
| Ausgewählte Ebenen vereinen | Ctrl + E | Command + E |
| Sichtbares in neue Ebene stempeln | Ctrl + Shift + Alt + E | Command + Shift + Option + E |
| Ebene nach oben/unten verschieben | Ctrl + ] / Ctrl + [ | Command + ] / Command + [ |
| Ebene ganz nach oben/unten | Ctrl + Shift + ] / [ | Command + Shift + ] / [ |
| Nächste Ebene oben/unten wählen | Alt + ] / Alt + [ | Option + ] / Option + [ |
| Oberste / unterste Ebene wählen | Alt + . / Alt + , | Option + . / Option + , |
| Transparenz sperren (Umschalten) | / | / |
| Ebenenmaske ein/aus | Shift-Klick auf Maske | Shift-Klick auf Maske |
| Ebenentransparenz als Auswahl laden | Ctrl-Klick auf Miniatur | Command-Klick auf Miniatur |
| Alle anderen Ebenen aus-/einblenden | Alt-Klick auf Auge | Option-Klick auf Auge |
| Ebene ins Bild einpassen | Alt-Klick Ebene | Option-Klick Ebene |

### Export
Im Shortcut-PDF gibt es **kein** Kürzel für "Export As". Für die Web-Version ist Alt+Shift+Ctrl+W / Opt+Shift+Cmd+W belegt [S, Web-Seite nicht selbst gelesen]. Siehe Abschnitt 10.

---

## 6. Premiere (Premiere Pro, aktuelle Hilfe: "Premiere") [V-A]
Quelle: https://helpx.adobe.com/premiere/desktop/get-started/keyboard-shortcuts/default-keyboard-shortcuts.html (Stand 2026-01-07, Abruf 2026-12-19, vollständig geparst). Weitere: Tools-Panel (`.../tour-the-workspace/tools-panel-and-options-panel.html`), Ripple-Edits, Cut-Clips, J-K-L-Trimming. Dialog: Edit > Keyboard Shortcuts = **Ctrl+Alt+K / Cmd+Opt+K**.

### Werkzeuge
| Werkzeug | Taste | Quelle |
|---|---|---|
| Auswahl (Selection) | V | [S] (die Tools-Seite listet keine Tasten, sie sind nur im Tooltip) |
| Ripple Edit | B | [V-A] |
| Razor | C | [V-A] (Seite "Edit video in Premiere") |
| Track Select, Slip, Pen, Shape, Hand, Text, Generative Extend | in der Hilfe nicht gelistet | Tooltips im Programm, [U] |

### Datei und Bearbeiten
| Aktion | Windows | macOS |
|---|---|---|
| Neues Projekt | Ctrl + Alt + N | Opt + Cmd + N |
| Neue Sequenz | Ctrl + N | Cmd + N |
| Projekt öffnen | Ctrl + O | Cmd + O |
| Sichern / Sichern unter / Kopie sichern | Ctrl + S / Ctrl + Shift + S / Ctrl + Alt + S | Cmd + S / Shift + Cmd + S / Opt + Cmd + S |
| Importieren | Ctrl + I | Cmd + I |
| Aus Media Browser importieren | Ctrl + Alt + I | Opt + Cmd + I |
| **Medien exportieren** | **Ctrl + M** | **Cmd + M** |
| An Media Encoder senden | Alt + Shift + M | Opt + Shift + M |
| Rückgängig / Wiederholen | Ctrl + Z / Ctrl + Shift + Z | Cmd + Z / Shift + Cmd + Z |
| Ausschneiden / Kopieren / Einfügen | Ctrl + X / C / V | Cmd + X / C / V |
| Attribute einfügen | Ctrl + Alt + V | Opt + Cmd + V |
| Löschen (Clear) | Delete | Forward Delete |
| **Ripple Delete** (Edit-Menü) | Shift + Delete | Shift + Forward Delete |
| Duplizieren | Ctrl + Shift + / | Shift + Cmd + / |
| Alles / nichts auswählen | Ctrl + A / Ctrl + Shift + A | Cmd + A / Shift + Cmd + A |
| Suchen | Ctrl + F | Cmd + F |
| Original bearbeiten | Ctrl + E | Cmd + E |
| Untergeordneten Clip erstellen | Ctrl + U | Cmd + U |
| Audio-Gain | G | G |
| Geschwindigkeit/Dauer | Ctrl + R | Cmd + R |
| Clip einfügen (Insert) / überschreiben | , / . | , / . |
| Clip aktivieren/deaktivieren | Shift + E | Shift + Cmd + E |
| Verknüpfen | Ctrl + L | Cmd + L |
| Gruppieren / Gruppe lösen | Ctrl + G / Ctrl + Shift + G | Cmd + G / Shift + Cmd + G |

### Sequenz, Marken, Wiedergabe
| Aktion | Windows | macOS |
|---|---|---|
| Schnitt hinzufügen (Add Edit) | Ctrl + K | Cmd + K |
| Schnitt auf allen Spuren | Ctrl + Shift + K | Shift + Cmd + K |
| Match Frame / Reverse Match Frame | F / Shift + R | F / Shift + R |
| Schnittpunkt auf Playhead erweitern | E | E |
| Videoübergang anwenden | Ctrl + D | Cmd + D |
| Audioübergang anwenden | Ctrl + Shift + D | Shift + Cmd + D |
| Standardübergänge auf Auswahl | Shift + D | Shift + D |
| Lift / Extract | ; / ' | ; / ' |
| Zoom ein / aus (Sequenz) | = / - | = / - |
| Snap in Timeline | S | S |
| Effekte rendern In bis Out | Enter | Enter |
| Mark In / Mark Out | I / O | I / O |
| Mark Clip / Mark Selection | X / / | X / / |
| Gehe zu In / Out | Shift + I / Shift + O | Shift + I / Shift + O |
| In/Out löschen | Ctrl + Shift + X | Opt + X |
| Marker setzen | M | M |
| Nächster / vorheriger Marker | Shift + M / Ctrl + Shift + M | Shift + M / Shift + Cmd + M |
| Wiedergabe | Space (laut Panel Metadata/Projects) | Space |
| J-K-L (rückwärts / Pause / vorwärts, mehrfach = schneller) | J / K / L | J / K / L |
| Frame vor / zurück | Pfeil rechts / links | Pfeil rechts / links |

### Panels und Zeitleiste
| Aktion | Windows | macOS |
|---|---|---|
| Panel Projects / Source / Timeline / Program | Shift + 1 / 2 / 3 / 4 | Shift + 1 / 2 / 3 / 4 |
| Panel Effect Controls / Audio Track Mixer / Effects / Media Browser / Audio Clip Mixer | Shift + 5 / 6 / 7 / 8 / 9 | Shift + 5 / 6 / 7 / 8 / 9 |
| Workspaces: All Panels, Assembly, Audio, Captions and Graphics, Color, Editing, Effects, Essential, Learning | Alt + Shift + 1 bis 9 | Opt + Shift + 1 bis 9 |
| Workspace auf gespeichertes Layout | Alt + Shift + 0 | Opt + Shift + 0 |
| Spurhöhe Video ± | Ctrl + = / Ctrl + - | Cmd + = / Cmd + - |
| Spurhöhe Audio ± | Alt + = / Alt + - | Opt + = / Opt + - |
| **Ripple Delete** (Timeline-Panel) | Alt + Backspace | Opt + Delete |
| Clip 1 / 5 Frames nach links nudgen | Alt + Left / Alt + Shift + Left | Cmd + Left / Shift + Cmd + Left |
| Clip 1 / 5 Frames nach rechts nudgen | Alt + Right / Alt + Shift + Right | Cmd + Right / Shift + Cmd + Right |
| Slip 1 / 5 Frames links | Ctrl + Alt + Left / + Shift | Opt + Cmd + Left / + Shift |
| Slide 1 / 5 Frames links | Alt + , / Alt + Shift + , | Opt + , / Opt + Shift + , |
| Work Area In / Out | Alt + [ / Alt + ] | Opt + [ / Opt + ] |
| Neue Bin (Projects) | Ctrl + B | Cmd + B |
| Hover Scrub | Shift + H | Shift + H |
| Liste / Icon-Ansicht (Projects) | Ctrl + Page Up / Page Down | Cmd + Page Up / Page Down |
| Lineale / Hilfslinien (Programmmonitor) | Ctrl + R / Ctrl + ; | Cmd + R / Cmd + ; |
| History: Schritt zurück / vor | Left / Right (im History-Panel) | Left / Right |
| Untertitelspur / Untertitel am Playhead | Ctrl + Alt + A / Ctrl + Alt + C | Opt + Cmd + A / Opt + Cmd + C |

---

## 7. Audition [V-A, Seite listet "partial lists"]
Quelle: https://helpx.adobe.com/audition/desktop/keyboard-shortcuts/default-keyboard-shortcuts.html (Stand 2026-06-17). Die Seite nennt selbst nur "partial lists" der nützlichsten Kürzel und verweist für das Vollständige auf **Edit > Keyboard Shortcuts**. Mehr als die unten gelisteten Kürzel (also nicht die gewünschten 40 bis 80) sind auf Adobes Seite nicht dokumentiert. Fehlendes (Undo, Speichern, Zoom auf Auswahl, Mixdown-Export) nicht ergänzt [U].

| Aktion | Windows | macOS |
|---|---|---|
| Zwischen Waveform- und Multitrack-Editor wechseln | 1 | 1 |
| Wiedergabe start/stopp | Leertaste | Leertaste |
| Cursor an Anfang / Ende der Timeline | Home / End | Home / End |
| Zum vorherigen / nächsten Marker, Clip- oder Auswahlrand | Ctrl + Left / Ctrl + Right | Command + Left / Command + Right |
| "Return CTI to Start Position on Stop" umschalten | Shift + X | Shift + X |
| Horizontal zoomen ein / aus | = / - | = / - |
| Vertikal zoomen ein / aus | Alt + = / Alt + - | Option + = / Option + - |
| Marker setzen | M oder * | M oder * |
| Zum vorherigen / nächsten Marker | Ctrl + Alt + Left / Right | Cmd + Option + Left / Right |
| (Waveform) Letzten Befehl wiederholen mit Dialog und OK | Shift + R | Shift + R |
| (Waveform) Letzten Befehl wiederholen, Dialog ohne OK | Ctrl + R | Command + R |
| (Waveform) Convert Sample Type öffnen | Shift + T | Shift + T |
| (Waveform) Rauschprofil für Noise Reduction erfassen | Shift + P | Shift + P |
| (Waveform) Linken / rechten Kanal aktivieren | Pfeil oben / Pfeil unten | Pfeil oben / Pfeil unten |
| (Waveform) Spektralanzeige logarithmischer/linearer | Ctrl + Alt + Pfeil oben/unten | Option + Command + Pfeil oben/unten |
| (Waveform) Spektralauflösung erhöhen/senken | Shift + Ctrl + Pfeil oben/unten | Shift + Command + Pfeil oben/unten |
| (Multitrack) Mute/Solo/Arm/Monitor auf allen Spuren | Ctrl + Shift + Klick | Command + Shift + Klick |
| (Multitrack) Gleichen Ein-/Ausgang für alle Spuren | Ctrl + Shift + Auswahl | Command + Shift + Auswahl |
| (Multitrack) Regler grob / fein | Shift-Ziehen / Ctrl-Ziehen | Shift-Ziehen / Command-Ziehen |
| (Multitrack) Clip nudgen links / rechts | Alt + Komma / Alt + Punkt | Option + Komma / Alt + Punkt |
| (Multitrack) Clip nudgen hoch / runter | Alt + Pfeil hoch / runter | Option + Pfeil hoch / runter |
| Punch and Roll | Shift + Alt + Leertaste | Shift + Option + Leertaste [S, Suchauszug früherer Seite] |

---

## 8. Illustrator [V-A]
Quelle: https://helpx.adobe.com/illustrator/desktop/get-started/preferences-and-settings/default-keyboard-shortcuts-for-illustrator.html (Stand 2026-11-13, Abruf 2026-12-19, vollständig gelesen). Für macOS gilt dieselbe Tabelle, Ctrl wird Command, Alt wird Option. Abweichungen sind gesondert genannt.

### Werkzeuge (gleich auf Windows und macOS)
| Werkzeug | Taste |
|---|---|
| Auswahl (Selection) | V |
| Direktauswahl | A |
| Zauberstab | Y |
| Lasso | Q |
| Zeichenstift | P |
| Kurvenwerkzeug | Shift + ` |
| Tropfenpinsel | Shift + B |
| Ankerpunkt hinzufügen / löschen | + / - |
| Ankerpunkt umwandeln | Shift + C |
| Text | T |
| Touch-Type | Shift + T |
| Liniensegment | \ |
| **Rechteck** | **M** |
| **Ellipse** | **L** |
| Pinsel | B |
| Buntstift | N |
| Shaper | Shift + N |
| Drehen | R |
| Spiegeln | O |
| Skalieren | S |
| Verkrümmen (Warp) | Shift + R |
| Breite | Shift + W |
| Frei transformieren | E |
| **Formerstellung (Shape Builder)** | **Shift + M** |
| Perspektivenraster / Perspektivenauswahl | Shift + P / Shift + V |
| Symbol-Sprüher | Shift + S |
| Säulendiagramm | J |
| Gitter (Mesh) | U |
| Verlauf | G |
| Pipette | I |
| Angleichen (Blend) | W |
| Interaktiv-Malen-Eimer / -Auswahl | K / Shift + L |
| Slice | Shift + K |
| Radiergummi | Shift + E |
| Schere | C |
| Hand | H |
| Zoom | Z |
| Zeichenfläche | Shift + O |

### Bearbeiten, Auswahl, Anordnen
| Aktion | Windows | macOS |
|---|---|---|
| Rückgängig / Wiederholen | Ctrl + Z / Shift + Ctrl + Z | Command + Z / Shift + Command + Z |
| Ausschneiden / Kopieren / Einfügen | Ctrl + X / C / V | Command + X / C / V |
| Davor / dahinter einfügen | Ctrl + F / Ctrl + B | Command + F / Command + B |
| An Ort und Stelle einfügen | Shift + Ctrl + V | Shift + Command + V |
| Auf allen Zeichenflächen einfügen | Alt + Shift + Ctrl + V | Option + Shift + Command + V |
| Alles auswählen / Auswahl aufheben | Ctrl + A / Shift + Ctrl + A | Command + A / Shift + Command + A |
| Aktuelle Zeichenfläche auswählen | Ctrl + Alt + A | Command + Option + A |
| Erneut auswählen | Ctrl + 6 | Command + 6 |
| Objekt darüber / darunter auswählen | Alt + Ctrl + ] / [ | Option + Command + ] / [ |
| Gruppieren | Ctrl + G | Command + G |
| Gruppierung aufheben | Shift + Ctrl + G | Shift + Command + G |
| Sperren / alle entsperren | Ctrl + 2 / Alt + Ctrl + 2 | Command + 2 / Option + Command + 2 |
| Ausblenden / alle einblenden | Ctrl + 3 / Alt + Ctrl + 3 | Command + 3 / Option + Command + 3 |
| Nicht ausgewählte ausblenden | Ctrl + Alt + Shift + 3 | Command + Option + Shift + 3 |
| In den Vordergrund / nach vorn | Shift + Ctrl + ] / Ctrl + ] | Shift + Command + ] / Command + ] |
| In den Hintergrund / nach hinten | Shift + Ctrl + [ / Ctrl + [ | Shift + Command + [ / Command + [ |
| Zusammengesetzten Pfad erstellen / lösen | Ctrl + 8 / Alt + Shift + Ctrl + 8 | Command + 8 / Option + Shift + Command + 8 |
| Pfade verbinden (Join) | Ctrl + J | Command + J |
| Pfade mitteln (Average) | Alt + Ctrl + J | Option + Command + J |
| Transformation wiederholen | Ctrl + D | Command + D |
| Auswahl bewegen / 10-fach | Pfeiltasten / Shift + Pfeiltasten | Pfeiltasten / Shift + Pfeiltasten |
| Voreinstellungen / Kürzel-Dialog | Ctrl + K / Alt + Shift + Ctrl + K | Command + K / Option + Shift + Command + K |
| Rechtschreibung | Ctrl + I | Command + I |
| Farbeinstellungen | Shift + Ctrl + K | Shift + Command + K |

### Ansicht
| Aktion | Windows | macOS |
|---|---|---|
| Bildschirmmodi | F | F |
| 100 % | Ctrl + 1 | Command + 1 |
| Zoom ein / aus | Ctrl + + / Ctrl + - | Command + + / Command + - |
| Alle Zeichenflächen einpassen | Ctrl + Alt + 0 | Command + Option + 0 |
| Zeichenfläche einpassen | Doppelklick Hand-Werkzeug | Doppelklick Hand-Werkzeug |
| Zeichenflächen ein-/ausblenden | Ctrl + Shift + H | Command + Shift + H |
| Zeichenflächen-Lineale | Ctrl + R | Command + Option + R |
| Begrenzungsrahmen ein/aus | Shift + Ctrl + B | Shift + Command + B |
| Transparenzraster | Shift + Ctrl + D | Shift + Command + D |
| Umriss- / GPU-Vorschau | Ctrl + Y | Command + Y |
| GPU- / CPU-Vorschau | Ctrl + E | Command + E |
| Pixelvorschau | Alt + Ctrl + Y | Option + Command + Y |
| Überdruckenvorschau | Alt + Shift + Ctrl + Y | Option + Shift + Command + Y |
| Hilfslinien ein/aus; sperren | Ctrl + ; / Alt + Ctrl + ; | Command + ; / Option + Command + ; |
| Hilfslinien erstellen / lösen | Ctrl + 5 / Alt + Ctrl + 5 | Command + 5 / Option + Ctrl + 5 (laut Seite) |
| Intelligente Hilfslinien | Ctrl + U | Command + U |
| Raster ein / Am Raster ausrichten | Ctrl + ' / Shift + Ctrl + ' | Command + ' / Shift + Command + ' |
| Am Punkt ausrichten | Alt + Ctrl + ' | Option + Command + ' |
| Nächstes / vorheriges Dokument | Ctrl + F6 / Ctrl + Shift + F6 | Command + F6 / Command + Shift + F6 |
| Hand temporär | Leertaste | Leertaste |

### Datei und Export
| Aktion | Windows | macOS |
|---|---|---|
| Neu / aus Vorlage / ohne Dialog | Ctrl + N / Shift + Ctrl + N / Alt + Ctrl + N | Command + N / Shift + Command + N / Option + Command + N |
| Öffnen | Ctrl + O | Command + O |
| Platzieren | Shift + Ctrl + P | Shift + Command + P |
| Sichern / Sichern unter / Kopie | Ctrl + S / Shift + Ctrl + S / Alt + Ctrl + S | Command + S / Shift + Command + S / Option + Command + S |
| **Export für Bildschirme** | **Alt + Ctrl + E** | **Option + Command + E** |
| **Für Web speichern (Legacy)** | **Alt + Shift + Ctrl + S** | **Option + Shift + Command + S** |
| Dokument einrichten | Alt + Ctrl + P | Option + Command + P |
| Paket | Alt + Shift + Ctrl + P | Option + Shift + Command + P |
| Drucken | Ctrl + P | Command + P |
| Dateiinformationen | Alt + Shift + Ctrl + I | Option + Shift + Command + I |
| Schließen / Beenden | Ctrl + W / Ctrl + Q | Command + W / Command + Q |

**Nicht belegt / nicht auf der Seite:** "Create Outlines" (früher von mir als Shift+Ctrl+O genannt), "Pathfinder-Effekt wiederholen" (Ctrl+4), "Fit Artboard in Window" (Ctrl+0). Zuschneidemarken erstellen steht als Alt+C+O (Menü-Sequenz).

---

## 9. Undo und Protokoll (alle [V-A] direkt gelesen)

| App | Befund | Quelle |
|---|---|---|
| **Photoshop** | History-Panel listet **standardmäßig 20 Zustände**, **Maximum 1.000** (Voreinstellungen > Leistung). Schließen des Dokuments löscht alle Zustände und Snapshots. Automatischer Snapshot bei jedem Speichern: standardmäßig **aus**. "Initial state" erscheint zuerst. Ausgegraut = Änderungen, die bei Fortsetzung verloren gehen. Optionen im History-Panel-Menü ("History Options"). Undo: Ctrl+Z, Schritt zurück/vor: Ctrl+Alt+Z / Ctrl+Shift+Z. | https://helpx.adobe.com/photoshop/desktop/get-started/set-up-toolbars-panels/history-panel-overview.html (Abruf 2026-12-19) |
| **Premiere** | **History-Panel** (Window > History): listet Aktionen der laufenden Sitzung, älteste oben. Auswählen = Rückgängig (spätere Zustände abgedunkelt), abgedunkelten Eintrag wählen = Wiederholen. "Delete Redoable Actions", "Clear History". Programmweite Änderungen (Panels, Fenster, Voreinstellungen) werden nicht protokolliert. Nach Schließen und Öffnen des Projekts ist die History leer. Trim-Anpassungen werden einzeln erfasst. **Eine Zahlenobergrenze nennt die aktuelle Seite nicht.** Die ältere Angabe "bis zu 32 Undo-Schritte" aus einer alten Premiere-Pro-Seite ist nicht mehr abrufbar und gilt als **[S] nicht bestätigt**. | https://helpx.adobe.com/premiere/desktop/edit-projects/correct-mistakes/view-or-make-changes-in-the-history-panel.html |
| **Audition** | "**Unlimited undo and redo**": Änderungen werden erst beim Speichern und Schließen endgültig angewendet. Edit > Undo/Redo [Name], Repeat Last Command (Ctrl+R / Cmd+R ohne Dialog). **History-Panel** (Waveform) springt zu jedem Zustand, Pfeil hoch/runter geht schrittweise, Zustände verschwinden beim Schließen der Datei. "Clear History" und Papierkorb löschen Zustände und die zugehörigen Undo-Schritte. Seitenstand 2021-04-27 (älter). | https://helpx.adobe.com/audition/desktop/editing-audio-files/undo-redo-history.html |
| **Illustrator** | Undo/Redo, Revert, **History-Panel** (Window > History). **Standard: 100 Zustände** (Voreinstellungen > Leistung > History States, auch "Set History Limit" im Panel-Menü). Älteste Zustände werden bei Erreichen der Grenze verworfen. Nach Auswahl eines früheren Zustands und Bearbeitung werden spätere Zustände endgültig gelöscht. Beim Schließen/Wieder-Öffnen wird das Panel geleert. Ein Maximum wird nicht genannt. | https://helpx.adobe.com/illustrator/desktop/get-started/learn-the-basics/undo-edits-and-manage-design-history.html (Stand 2026-10-25) |

**Folge für Open** (abgeleitet [U]): Standard 100 Zustände (Illustrator-Wert), einstellbar bis 1.000 (Photoshop-Maximum). History-Panel mit Klick-zum-Springen, Löschen der Redo-Zweige beim Weiterarbeiten und leerer History nach Neuladen, außer sie wird mit dem Projekt gespeichert.

---

## 10. Exportoptionen mit Werten (alle [V-A])

### Photoshop
Quellen: `.../photoshop/desktop/save-and-export/export-files-to-different-formats/export-settings-and-export-location-preferences.html` und `.../fine-tune-your-export-settings-using-the-export-as-option.html` (beide Stand 2026-02-23), `.../save-files/save-in-jpeg-format.html` (2026-10-10).
- **Datei > Exportieren > Exportieren als**: Formate **PNG, JPG, GIF, SVG**.
  - **PNG**: Transparenz (32 Bit), "Smaller File" (8 Bit). Beides aus = 24 Bit.
  - **JPG**: Qualitätsregler **1 % bis 100 %**.
  - **GIF**: standardmäßig transparent. **SVG**: vektorbasiert.
  - **Bildgröße**: Breite/Höhe (gekoppelt), Skalierung (z. B. 1,25x mit Suffix @1.25x), **Resample**: Bilinear, Bicubic, Bicubic Smoother (Vergrößern), Bicubic Sharper (Verkleinern), Bicubic Automatic, Nearest Neighbor, Preserve Details.
  - **Canvas-Größe** (fester Zielrahmen), **Metadaten** (nur Urheber/Kontakt; die **physische Auflösung DPI/PPI ist immer enthalten**), **Farbraum**: Umwandlung in sRGB mit optionalem Profileinbettung.
- **Speichern unter > JPEG**: Qualitätsregler **0 bis 12**, Format-Optionen Baseline (Standard), Baseline Optimized, Progressive. **JPEG nur 8 Bit** (16-Bit-Dokumente werden automatisch auf 8 Bit gesenkt), nur RGB, CMYK, Graustufen. Matte-Farbe für Transparenz.
- WebP: nicht auf den Export-Seiten gelistet (die Hilfe nennt dort PNG, JPG, GIF, SVG). Frühere Aussage zu "Save a Copy" nicht bestätigt [S].

### Premiere
Quellen: `.../premiere/desktop/render-and-export/export-files/overview-of-export-settings.html` (2026-08-18), `.../export-video.html` (2026-12-02), Media-Encoder-Formatliste (2026-03-27).
- Export-Dialog: **Ctrl+M / Cmd+M**, Ziele (YouTube, Vimeo, lokale Datei usw.), "Send to Media Encoder".
- **H.264** wird für die meisten Online-Videos empfohlen. Voreinstellung **"Match Source – Adaptive High Bitrate"** (übernimmt Bildgröße und Bildrate der Sequenz).
- Video-Basisoptionen: Match Source, Frame Size, Frame Rate, Field Order, Aspect, **Render at Maximum Depth** (32 Bit Float), Use Maximum Render Quality, Time Interpolation.
- Encoding (H.264 und HEVC): **Performance: Hardware Accelerated (Standard)**, Profile, Level, **Export Color Space** (Standard Rec. 709), HDR-Optionen (HDR Graphics White in Nits, Include HDR10 Metadata, Mastering Display Color Volume, Content Light Levels).
- Bitrate: **CBR**, **VBR 1 Pass**, **VBR 2 Pass**, Target Bitrate [Mbps], Maximum Bitrate. **Key Frame Distance** (optional).
- Audio: Codec, **Sample Rate** (Export in der Aufnahme-Rate empfohlen), Channels (Mono, Stereo, 5.1), Bitrate [kbps], Multiplexer, Stream Compatibility (nur H.264).
- Untertitel: None, Sidecar (.scc, .mcc, .xml, .stl, .srt), Burn In, Embed (nur z. B. QuickTime, MXF OP1a). Effekte: Tone Mapping HDR zu SDR (drei Methoden).
- Media Encoder: **HEVC (H.265) bis 8K**. **Apple ProRes MXF OP1a**: 422 Proxy, 422 LT, 422, 422 HQ, 4444, 4444 XQ (**4444 XQ nur Windows**). DNxHD/DNxHR MXF, XDCAM, AVC-Intra u. a.
- **Konkrete Bitraten-Zahlen für H.264/HEVC-Voreinstellungen stehen in der Hilfe nicht.** Die Zielbitrate kommt aus dem gewählten Preset im Programm [U].

### Audition
Quellen: `.../audition/desktop/saving-and-exporting/saving-exporting-files1.html` (2026-06-17), `.../editing-audio-files/converting-sample-types.html` (2021-12-16), `.../supported-file-formats.html` (2021-12-16).
- **Import**: AAC/HE-AAC, AIF/AIFF/AIFC (bis 32 Kanäle), AC-3, APE, AU, BWF, CAF, FLAC, M4A, MP2, MP3, OGA/OGG, RAW, RF64, W64, **WAV (bis 32 Kanäle)** u. a.
- **Speichern/Export Waveform**: Sample Type (Rate und Bittiefe, "Change"), Format Settings, "Include Markers and Other Metadata". **Wave PCM (.wav, .bwf)**: Sample Type nur bei 32-Bit, 4GB-Plus-Unterstützung per **RF64** oder Multiple Data Chunks (RF64 für Dateien über 4 GB empfohlen). **MP3**: Typ Constant (Bitrate) oder Variable (Qualität). **OGG**: VBR-Qualität. FLAC: komprimiert, verlustfrei. Audio-only QuickTime: immer unkomprimiertes PCM.
- **Samplerate**: **6.000 bis 192.000 Hz** (Soundkarte kann einschränken). Konvertierung: Edit > **Convert Sample Type**, Quality-Regler, "Pre/Post Filter" gegen Aliasing.
- **Bittiefe**: bis **32 Bit**. **Dithering** an/aus, **Dither Type**: Triangular (4,8 dB SNR-Verlust, keine Rauschmodulation, meist beste Wahl), Gaussian (6,0 dB, vernachlässigbar). **Noise Shaping**: High Pass (Crossover 7,3 kHz), Light Slope (11 kHz), Neutral, U-Shaped (Shallow/Medium/Deep), Weighted (Light/Heavy), Crossover, Strength; für Raten unter 32 kHz deaktiviert.
- **Multitrack**: Export per File > Export > **Export with Adobe Media Encoder** (standardmäßig nur die Mix-Spur, Routing über "Change", Bereich Zeitauswahl oder Videoclip), File > Export > **Session**; **OMF** (Encapsulated bis 2 GB oder Referenced), **FCP XML Interchange** (Stereo wird zu Mono, überlappende Clips und Effekte entfallen). CD-Authoring ab Audition 26.3 nicht mehr unterstützt.

### Illustrator
Quelle: `.../illustrator/desktop/save-and-export/export-files-to-different-formats/export-file-format-options-in-illustrator.html` (Stand 2026-10-24).
- Formate: DWG, DXF, BMP, EMF, JPEG, PICT, PSD, PNG, **SVG**, TGA, TXT, TIFF, WMF, **WebP**, PDF. Mehrere Zeichenflächen nur nach SWF, JPEG, PSD, PNG, TIFF.
- **SVG-Optionen**: **Styling** (Internal CSS = kleiner; Inline Style = Attribute je Tag; Presentation Attributes = separate XML-Attribute, für Android Studio nötig), **Font** (Outlines = maximale Kompatibilität), **Images** (eingebettet oder verlinkt), **Object IDs** (Layer Names, Minimal, Unique), **Decimal** (Koordinatenpräzision, höher = genauer und größer), **Minify** (entfernt leere Gruppen und Leerräume, weniger lesbar), **Responsive** (skaliert im Browser ohne absolute Größen), Show Code, Show in Browser. Der Wertebereich "1 bis 7" für Decimal steht auf dieser Seite nicht, er stammt aus Community-Aussagen [S].
- **TIFF**: Farbmodell, Auflösung, Antialiasing, LZW-Kompression, ICC-Profile einbetten. **WebP**: Lossless/Lossy, Quality (bei Lossy), Auflösung, Antialiasing, Hintergrundfarbe, ICC einbetten.
- Zusätzliche Dialoge: Export für Bildschirme (Alt+Ctrl+E), Für Web speichern (Legacy, Alt+Shift+Ctrl+S).

---

## 11. Offene Lücken
1. **Photoshop**: Im Adobe-PDF fehlt ein History-Panel-Abschnitt (Dokumentfehler). WebP-Export und "Export As"-Kürzel nicht auf Desktop-Seiten belegt.
2. **Premiere**: Tastenkürzel der Werkzeuge außer B und C nur in Tooltips. Keine Bitraten-Standardwerte für H.264/HEVC in der Hilfe. Konkrete Undo-Schrittzahl unbekannt.
3. **Audition**: Adobes Seite ist ausdrücklich eine Teilliste, Standards wie Undo, Speichern, Mixdown nicht dokumentiert. Zwei der drei Audition-Seiten (Undo, Formate) tragen den Stand 2021.
4. **Illustrator**: Create Outlines, Fit-Artboard und Pathfinder-Kürzel nicht auf der aktuellen Seite. Wertebereich von Decimal ungeklärt.
5. Nicht ausgewertet: Final Cut Pro iPad, Logic iPad, Pixelmator iPad, Motion, Compressor, MainStage, Pages, Numbers, Freeform.
