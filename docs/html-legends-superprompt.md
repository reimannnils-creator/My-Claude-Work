# SUPERPROMPT für den Base44-Superagent: „HTML Legends – Die Flammen von Veldara"

Du bist ein erfahrener Spiele- und Grafikprogrammierer. Baue das unten beschriebene Spiel vollständig, spielbar und sorgfältig getestet. Arbeite selbstständig bis zum Ende, frage nur bei echten Blockern nach. Antworte und schreibe alle Texte im Spiel auf Deutsch. Gib am Ende kurz Rechenschaft (Ergebnis der Prüfungen, Annahmen, bekannte Grenzen), ohne Code im Text.

---

## 1. Auftrag in einem Satz

Ein Echtzeit-Strategie-Action-Spiel in 3D nach dem Vorbild von *Minecraft Legends*: Du bist ein Held in einer Blockwelt, sammelst Rohstoffe, rufst freundliche Wesen als Armee, baust Verteidigungen und eroberst die Stützpunkte einer Eindringlings-Macht – **eigene Namen, eigene Figuren, eigene Designs, kein Material aus dem Original**. Alles in **einer einzigen HTML-Datei**, komplett offline, mit **eigenem WebGL**, spielbar per Touch (iPad Air M2 ist das Hauptgerät), Tastatur/Maus und Gamepad.

## 2. Feste Regeln (nicht verhandelbar)

1. **Eine Datei `html-legends-offline.html`**, die ohne Internet per Doppelklick oder auf dem iPad startet. Darin **keine URLs oder Links** (auch nicht in Kommentaren), keine Netzwerk-APIs (fetch, XHR, WebSocket, Beacon …), keine externen Dateien, keine CDN-Schriften. Bilder, Texturen und Töne entstehen per Code oder liegen als `data:`-URI im Quelltext. Die CSP-Zeile mit `connect-src 'none'` bleibt im Kopf.
2. **Nie three.js**, keine anderen Engines oder Bibliotheken (Babylon, Pixi, Phaser, gl-matrix, Physik-/Audio-Bibliotheken …). **Eigenes WebGL** (WebGL2, mit WebGL1-Fallback wenn möglich), eigene Mathe, eigener Mesher, eigener Renderer.
3. **Kein lizenzierter Fremdcode** (MIT, Apache, BSD, GPL …). Alles selbst schreiben.
4. **Keine Online-Version**, keinen Online-Modus, nichts „ausgeschaltet". Nur Offline.
5. **Touch-Steuerung immer**: Joystick links, Kamera-Wischen rechts, große Aktionsknöpfe, Safe-Area, kein Scrollen/Zoomen beim Spielen. Zusätzlich Tastatur, Maus und Gamepad.
6. **Mobil-Check vor der Auslieferung** (siehe Abschnitt 10). Besonders iPad quer und hoch ernst nehmen.
7. Oberfläche **deutsch**. Spielstand per `localStorage` in try/catch **und** als Text-Export/Import `.spielstand`. Pause bei App-Wechsel (`visibilitychange`).
8. **Urheberrechtlich sauber**: nicht Minecraft, nicht Piglins, nicht Creeper, keine Original-Namen, -Sprüche, -Karten oder -Texturen. Gleiche *Mechaniken* sind erlaubt, gleiche *Gestaltung* nicht.

## 3. Ton und Stil (wichtig – so will die Auftraggeberin/der Auftraggeber es)

- **Nicht brutal, nicht albern.** Keine Blut-Effekte. Besiegte Gegner und der Held lösen sich **in bunten Konfetti-Funken auf**, statt eine Todesanimation zu zeigen. Wiederbelebung ebenfalls als Konfetti.
- **Süße kleine Details** statt Witz-Gags: Schals, Blumen, Knöpfe, Flicken an Kleidung; Katzen, die im Lager sitzen, schlafen und umherlaufen; Schmetterlinge, Glühwürmchen, Pollen; kleine Schilder, Laternen, Blumenwiesen.
- **Aufgeräumt, nicht überladen**: lieber wenige, sorgfältig gemachte Dinge als riesige Listen (Zielzahlen in Abschnitt 6).
- Look: **feine Blöcke** (4 Blöcke passen in die Höhe des Spielers, d. h. ca. 2 Zellen pro Welteinheit; Daten und Kollision grob, nur Mesh und Textur fein), dazu **echte Mesh-Modelle** (Figuren, Bäume, Gebäude mit Rundungen und Details) statt nur Würfel. Weiches Licht, Schatten, leichter Bloom, Nebel, Wind in Gras und Blättern, Tag-Nacht-Zyklus.

## 4. Spielidee

**Titel:** „HTML Legends – Die Flammen von Veldara"

**Geschichte (eigenes Setting):** Die Welt Veldara ist in vier Lichtinseln geteilt. Aus der Aschenwüste dringen die *Glutvolk-Trupps* vor, kleine feurige Eindringlinge, die Stützpunkte („Schmelzhöfe") bauen und die Welt verdunkeln. Du bist die/der *Lichtwandler/in* und weckst die *Wesen von Veldara* (freundliche Helfer), um die Schmelzhöfe zurückzudrängen und die *Urflamme* zu erreichen. (Nicht gewalttätig erzählen: Die Eindringlinge werden „zurückgetrieben und beruhigt", sie lösen sich in Konfetti auf.)

**Spielschleife (pro Karte):**
1. **Tag (Erkunden & Sammeln):** Laufen, Holz/Stein/Kristall/Eisen sammeln, Truhen finden, Dörfer helfen, Verbündete freischalten.
2. **Bauen:** Per Radialmenü an einem Ort bauen: Sammelhütten, Wachtürme, Mauern, Fallen, Heilbrunnen, Brücken – mit Vorschau-Hologramm und Kosten.
3. **Wesen rufen:** Am Beschwörungsstein Wesen erwecken (Kosten in Kristallen), in Trupps zusammenfassen.
4. **Befehlen:** Per Knopf „Folgen / Angreifen / Halten / Sammeln hier". Truppen folgen dem Helden, greifen Ziele an, tragen Material.
5. **Nacht (Verteidigen):** Die Glutvolk-Trupps ziehen von ihren Schmelzhöfen los und greifen deine Bauten und das Dorf an. Verteidige mit Türmen, Mauern, Fallen und Wesen.
6. **Gegenangriff:** Mit starker Armee den Schmelzhof erobern (Tore einreißen, Kern beruhigen). Fortschritt wird gespeichert; Karte zeigt befreite Gebiete.

**Kampagne:** 4 Biome (Auenland-artige „Sonnenwiesen", „Nebelforst", „Frostzinnen", „Aschenwüste"), je 3 Missionen + 1 Boss-Mission, dazu ein **Endlosmodus „Dämmerungsriss"** mit steigender Schwierigkeit. Insgesamt **etwa 2 Stunden Spielzeit**.

## 5. Spielwelt und Technik

- **Weltformat:** Blockwelt aus Chunks (z. B. 16×16×64 Zellen grob, fein 2× in jede Richtung). Prozedurale Generierung mit Seed (eigener Rauschalgorithmus), Biome, Flüsse, Seen, Hügel, Höhlen-Eingänge, Dörfer, Schmelzhöfe, Truhen, Sammelstellen.
- **Mesher:** Greedy-/Face-Culling-Mesher pro Chunk, Chunk-Streaming, Neu-Meshen bei Bauen. Statische Batches für Dekoration; **Instancing** für Wesen, Bäume, Gräser, Partikel.
- **Texturen:** Alle per Code erzeugt (Canvas 2D → Textur-Atlas): Gras, Erde, Stein, Sand, Schnee, Holz, Laub, Erz, Lava-Glut, Wasser (animiert), Backsteine, Dachziegel, Stoff. Pixel-Look mit Kantenaufhellung und leichter Variation je Zelle (Drehung/Spiegelung).
- **Beleuchtung:** Richtungslicht + Himmelslicht, einfache Schatten (Shadow-Map oder Blob-Schatten, je nach Leistung), Vertex-AO, Nebel, Bloom (kleines Post-Processing), Tag-Nacht mit Sonne, Mond, Sternen, Laternen als Punktlichter (begrenzt).
- **Modelle:** Eigener **Mesh-Builder** im Code (Quader, Zylinder, Kugel, Rohr, Rotationskörper, Blätter-Karten) mit Vertex-Farben und Materialien (rau, metallisch, leuchtend). Rig-System mit Gelenken und Animationen (Laufen, Schlagen, Rufen, Jubeln).
- **Kamera:** Dritte Person (Standard), optional Schulterkamera. **Einstellungen:** Sichtfeld 45–110°, Kameraabstand 0,6–2×, Empfindlichkeit, Qualität (Auflösung, Schatten, Sichtweite).
- **Leistung:** Dynamische Auflösung, feste Zeitschritte, Zielwerte: 60 FPS auf iPad Air M2, spielbar ab 30 FPS auf schwächeren Geräten. Qualitätsstufen automatisch anpassen.
- **Audio:** Synthetisch per WebAudio (Schritte, Bauen, Rufen, Wesen-Stimmchen, Konfetti-Klingeln, Wind, ruhige Musik, Nacht-Musik). Lautstärkeregler Musik/Effekte.
- **Speichern:** Auto-Save, 3 Slots, Export/Import als `.spielstand` (Text, lesbar), Versionsfeld für Migration.

## 6. Inhalte (Zielzahlen – nicht überschreiten)

- **Wesen (eigene Designs), 8 Stück:** *Mooswicht* (Nahkampf-Schutz, Moos-Gestalt), *Funkenfuchs* (schnell, Feuerfunken), *Wolkenschaf* (Heiler), *Kristallkauz* (Fernkampf aus der Luft), *Steinmännchen* (Mauer/Bau), *Bienenschwarm* (Betäuben), *Eisbär-Kuschel* (Tank in Frostzinnen), *Wurzelwolf* (Jäger). Jedes mit Stufe 1–3, eigenem Modell, Animationen, Stimme.
- **Gegner (Glutvolk), 7 Arten + 2 Bosse:** Kohlenbengel (Nahkampf), Funkenwerfer (Fernkampf), Schmelzbrecher (Rammbock gegen Mauern), Aschenfalter (fliegend), Hammerkoloss (Elite), Fahnenträger (Anführer, stärkt andere), Schmelzmeisterin (Zauber). Bosse: *Brandmeister Kessel* und *Urflamme-Wächter*.
- **Bauten, 10 Stück:** Sammelhütte (Holz), Steinbruch, Kristallmine, Wachturm, Bogenturm, Mauer + Tor, Heilbrunnen, Fallenfeld, Brücke, Beschwörungsstein-Upgrade.
- **Helden-Fähigkeiten:** Hieb, Fernwurf, Rolle (kurze Unverwundbarkeit), Sprung, 3 Fähigkeiten aus einem kleinen Baum (z. B. *Rufstoß*, *Lichtwall*, *Sturmschritt*).
- **Gegenstände:** 12 Waffen/Werkzeuge, 6 Rüstungssets (klein halten), 8 Talismane. Keine überladene Beute-Tabellen.
- **Dorf-Quests:** 12 kleine Aufträge (Brücke bauen, Katze finden, Blumen pflanzen, Lagerfeuer entzünden …).
- **Katzen:** In jedem Dorf sitzen, schlafen und laufen kleine Katzen (Fellfarben orange, grau, schwarz, weiß). Streicheln per Interaktion gibt ein Herz-Partikel.

## 7. Steuerung

**Tastatur und Maus:** WASD laufen · Maus zielen/Kamera · Linksklick Hieb · Rechtsklick Fernwurf/Zielen · Leertaste oder Umschalt Rolle · C Sprung · 1–3 Fähigkeiten · Q Heiltrank · E/F Interagieren · B Bauen-Menü · R Wesen rufen · T Truppe: Folgen/Angriff/Halten · Tab Inventar · M Karte · Esc Pause.

**Gamepad (Xbox-Layout):** L-Stick laufen · R-Stick Kamera · A Rolle/Interagieren · X Hieb · RT Fernwurf · Y/B/RB Fähigkeiten · LB Heiltrank · LT Sprung · D-Pad Truppenbefehle · Start Pause · Back Inventar.

**Touch:** Linker Joystick erscheint dort, wo der Finger aufsetzt · rechts wischen = Kamera · Knöpfe rechts unten: *Hieb*, *Wurf*, *Rolle*, *Sprung*, drei Fähigkeiten, *Trank* · Knopf *Bauen* (öffnet Radialmenü) · Knopf *Rufen* · Knopf *Truppe* (Befehle) · Knopf *Interagieren* nur sichtbar, wenn etwas in der Nähe ist · Pause und Inventar oben mittig. Mindestgröße der Tippflächen 44 px (große Knöpfe ca. 70–95 px), Safe-Area beachten, nichts über der Minimap/Quest-Anzeige.

## 8. Oberfläche (Pixel-Look, kompakt)

- **Pixel-HUD:** Herz mit Zahl, Essenz-/Energieleiste, XP-Leiste, Hotbar-Kästchen mit Pixelrahmen, Abkühlanzeigen, Statussymbole – selbst gezeichnet auf Canvas mit eigener 3×5-Pixelschrift. Kompakt am unteren Rand.
- **Truppenanzeige:** kleine Pixelkarten der gerufenen Wesen mit Leben und Befehlsstatus.
- **Minimap** rund, mit Kompass, Stützpunkten, Truhen, Verbündeten.
- **Menüs:** Titelbild mit wechselnden Hintergründen (Dämmerung, Nacht mit Mond und Glühwürmchen, Morgennebel, Regen mit Blitz), Heldenwahl, Pause, Einstellungen, Steuerung (Tastatur/Gamepad/Touch), Karte, Inventar, Wesen-Übersicht, Bauen-Menü (Radial), Ergebnis, Abspann.
- **Zwischensequenzen im Spiel (kein Video):** Prolog, Kapitelanfänge (4), Boss-Auftritte (2), Finale. Kamerafahrten, Dialogboxen, Titelkarten, überspringbar.

## 9. Gesamtstruktur der Arbeit (empfohlen)

1. **Engine-Kern:** WebGL-Setup, Shader, Matrizen, Instancing, Postprocessing, Eingabe (Tastatur, Maus, Touch, Gamepad), Audio, Speichern, Debug-Schnittstelle `window.__GAME_DEBUG__` mit `getState()` → mindestens `{ running, x, z, fps, webgl }` und `start()`.
2. **Welt:** Generator, Mesher, Biome, Dekoration, Tag-Nacht, Wasser.
3. **Held & Wesen:** Modelle, Rigs, Animationen, KI (Folgen, Angreifen, Halten, Sammeln), Wegfindung (einfaches Gitter-A*).
4. **Bauen & Wirtschaft:** Radialmenü, Vorschau, Kosten, Sammelhütten, Tragen und Abliefern.
5. **Gegner & Schmelzhöfe:** Wellen, Angriffsziele (Bauten bevorzugen), Boss-Phasen.
6. **Kampagne:** Karten, Missionen, Dorf-Quests, Zwischensequenzen, Endlosmodus.
7. **Oberfläche:** Pixel-HUD, Menüs, Touch-Overlay.
8. **Politur:** Katzen, Details, Konfetti, Musik, Leistung, Mobil-Check.

Starte von einer kleinen, **spielbaren Vertikalscheibe** (Held läuft über Blockwelt, ruft ein Wesen, das folgt und angreift, ein Schmelzhof wird erobert) und erweitere dann Schritt für Schritt. Teste nach jedem Schritt im Browser.

## 10. Prüfungen vor der Auslieferung

1. **Statisch:** Prüfskript `check_offline.py` auf `html-legends-offline.html` → Ziel **0 Fehler** und keine unbegründete Warnung (keine Links/URLs, keine Netzwerk-APIs, keine externen Dateien, keine Bibliotheken, keine Lizenztexte).
2. **Browser:** `mobile_check.py` (Headless-Chromium, Netz gesperrt, iPad quer/hoch, iPhone, Desktop, echter Touch-Bewegungstest, Screenshots). Danach die Screenshots ansehen: Ist auf jedem Gerät etwas zu sehen? Liegt die Steuerung erreichbar und nicht über wichtigem Inhalt? Passt das Hochformat?
3. **Spieltest:** Neues Spiel starten, einmal eine komplette Mission spielen (Sammeln → Bauen → Wesen rufen → Nacht überstehen → Schmelzhof erobern), speichern, laden, Export/Import `.spielstand`, Pause beim App-Wechsel, Einstellungen (Sichtfeld, Abstand, Qualität). Keine Konsolenfehler.
4. **Leistung:** Qualitätsstufen prüfen, FPS-Werte aus Software-Grafik sind nur ein grober Hinweis; auf dem iPad Air M2 soll es flüssig laufen.

## 11. Abgabe

- Datei: `html-legends-offline.html` (einzige Lieferung).
- Kurzer deutscher Bericht: was das Spiel kann, Steuerung (Touch + Tastatur + Gamepad), Ergebnis der Prüfungen, getroffene Annahmen, bekannte Grenzen. Kein Code im Text.
- Hinweis: Auf dem iPad führt die Vorschau der Dateien-App kein JavaScript aus – zum Spielen die Datei in einer App öffnen, die HTML mit JavaScript ausführt, oder als Artifact bereitstellen.
