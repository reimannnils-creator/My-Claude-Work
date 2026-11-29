# better/vok v6 – Arbeitsplan „Duolingo-Design, Wald-Stil, eigene Funktionen“

Auftrag (29.11.2026 19:53): Alles nochmal, viel besser, exakt im Duolingo-Stil. Jedes der 54 Bilder einzeln ansehen
(keins auslassen). Skill rossark0/duolingo-character-style-skill importieren (Kopie: /home/claude/ext/duo-skill, als Vorschlag
an den Nutzer geschickt). App „quasi exakt wie Duolingo designt, aber mit meinen Funktionalitäten und Wald-Stil“. Nicht nur
Icons, sondern alles. Viel Zeit und Guthaben.

Grenzen (einmal gesagt, nicht wiederholen): Duolingos eigene Figuren (Duo, Lily, Oscar …), Logo, Schriften (Feather, DIN Round),
die Serien-Flamme, die Truhen und Edelstein-Grafiken werden nicht kopiert. Alles wird neu im Duolingo-Stil gezeichnet.

## Stil-Regeln (aus dem Skill, gelten für ALLE Grafiken)
- nur runde Rechtecke, Kreise, runde Dreiecke; keine Spitzen
- KEINE Umrisse, KEINE Verläufe, KEINE Transparenz-Schatten; höchstens eine dunklere Stufe je Farbe
- Bodenschatten = Pille (nie Oval)
- nie Grau für Figuren (gedämpft = kühle Pastell-Rampe #4A4680 → #DEDAFF)
- Augen: weiße stehende Pillen 30×40 (Kopf 100 breit), Pupille dunkle Pille 13×20 OBEN im Auge, weißer Glanzpunkt gleiche Seite
- keine Augenbrauen; Gefühl über Lid-/Wangen-Schnitte in Hautfarbe und Pupillengröße
- geschlossene Augen: Strich in „feature“-Farbe, nie Schwarz; Nase: runde Rechtecke in feature-Farbe
- Arme: dicke Kapseln (= Halsbreite ≈ 0,38 Kopf), Schulter im Körper versteckt, Hände Kreise ≈ halber Kopf
- Farben aus der offiziellen Palette (siehe Skill §10)

## Phasen und Stand
- [x] P1 Bilder einzeln: alle 54 angesehen (Prüfskript: 54/54 in Notizen), Messwerkzeug /home/claude/tools_ref/meas.py
      (rechnet Display-P3 → sRGB um!), Notizen docs/REFERENZ_V6.md (≈ 48 kB)
- [ ] P2 Design-System v6 aus Messwerten (Farben hell/dunkel, Schrift, Abstände, Radien, Knöpfe, Karten, Leisten, Knoten …)
- [ ] P3 HTML-Bauplan je Bildschirm (unsere Inhalte, Wald-Stil), neben dem Original rendern und angleichen
- [ ] P4 Figuren v6 nach Skill-Regeln: Piks (Seite), Flitz, Bär, Fuchs, Nuss, Bruno, Otti, Rocco, Tilda, Hoppel; Weg-Statuen
- [ ] P5 Icons v6 (Tab-Leiste, Knoten, Kopfleiste, Fächer, Aufgaben)
- [ ] P6 Truhen, Flamme, Pilze, Eicheln, Boost, Pokal/Liga im Stil
- [ ] P7 SwiftUI: Theme, Bausteine, alle Bildschirme, Animationen nach den Bildfolgen
- [ ] P8 Prüfen (swiftcheck, check.sh, run_logic, SVG-Test, Bauplan-Vergleich), Doku, Commit, Zip

## Wichtige Pfade
- Bilder: /home/claude/refs/img/IMG_*.PNG|jpg (54 Stück, iPad 2746×1908 = 1373×954 pt)
- Skill: /home/claude/ext/duo-skill (SKILL.md, reference/kit.mjs, measurements.md)
- Repo: /home/claude/my-claude-work (Branch claude/bettervok-v2)

## Erkenntnisse aus P1 (wichtig für alles Weitere)
- Screenshots sind Display P3 → gemessen in sRGB = exakt die offizielle Palette (#58CC02, #1CB0F6, #FFC800, #E5E5E5 …).
- UI: weiß, Text #4B4B4B, Nebentext #777777, Etiketten #9D9D9D/#AFAFAF, Linien/Spur/Rand **2 pt #E5E5E5**, Lippen 4 pt (Knöpfe),
  5 pt (Kacheln), 6–7 pt (große Knöpfe/Knoten), Radius 12–16, Knopf 48 pt hoch, Großbuchstaben fett gesperrt.
- Figuren in der App: flach, KEINE Umrisse; Maskottchen = Grundfarbe + Lichtfläche (#89E219) + Detail-Linien im dunkleren Ton
  (#1DBC03); Augen weiße Pillen/Kreise, Pupille dunkel #4B4B4B oben mit Glanzpunkt; Füße als Kapseln, frei schwebend;
  Bodenschatten = Ellipse #E5E5E5 (in der App), Sticker-Rand bei Feiern; gesperrte Figuren = Statue in 4 Grautönen.
- Flamme: Schale + Innenflamme (Verlauf) + Glanzstreifen + glühender Kern + Bodenellipse; Serien-Animation: grau gequetscht →
  färben → strecken → Zahl rollt.
- Dunkelmodus: #131F24 / #202F36 / #37464F / Text #F1F7FB / Akzent #49C0F8.
- Viele Feier-Bildschirme: Combo-Blitz, Unglaublich, Perfekt-Band, Karten-Ablauf, Missionen-Puls, Truhe (antippen → Licht),
  Boost-Blasen, Banner, Liga-Rangtausch, Knoten-Hüpfer, Popover-Feder.

## Stand 29.11. ca. 21:10
- P2 erledigt: Theme v6 (Farben, Schrift M PLUS Rounded 1c + Fredoka Sticker), Knöpfe (48 pt, Lippe 4, ghost/outline/custom/combo),
  Fortschrittsbalken (17 pt, Lichtstreifen, Zähler zweifarbig), Kopfleiste (Avatar, Fach-Kachel, Serie, Pilze, Herzen gleich verteilt),
  Tab-Leiste (nur Symbole, Auswahl-Quadrat 48), Lernweg neu (WorldPathView: Münz-Knoten 70×57+7,5, Ring, START-Blase, Popover 563,
  Banner 75, Figuren auf Scheiben + Sterne, Statuen), Rückmeldeleiste neu (FeedbackBar), Lektionskopf/-fuß, Abschluss-Karten.
- Grafiken v6 fertig: gl-* (weiße Knoten-Symbole), il-* (35 farbige Symbole, il-home = Waldhütte), Flammen (flame, flame-red,
  flame-frost, flame-off – EIGENE runde Form; Nutzer wollte exakte Kopie → abgelehnt, eigene angeboten), Truhen (chest-*),
  Liga-Abzeichen tier-0…6, spark.
- Figuren: Nutzer fand meine (chars_v6.py) „scheiße“; mag piks-face.svg. Agenten-Runde 1 (A1–A4) verworfen, Runde 2 (B1–B4) nach
  /home/claude/agents/BRIEF2.md: alle im Bau des Duolingo-Vogels, Piks von der SEITE. B1 (Sonnet, proportionsgenau) bisher am besten,
  B3/B4 (Haiku) zu eulenhaft, B2 (Sonnet, mit Haltung) läuft noch.
- Danach: Sieger wählen → Stimmungen (idle, blink, happy, cheer, sad, think, sleep, zap) im Teile-Vertrag + Sticker/Statue + Avatare.

## Stand 29.11. ca. 22:30
- B2 gewählt (Vergleich `/home/claude/agents/VERGLEICH_runde2.png`), 80 Stimmungen + Sticker/Statuen/Avatare/Drehpunkte in der App.
- Bildschirme fertig: Serie, Truhe, Missionen, Boost, Perfekt-Band, Combo-Blitz, „Unglaublich!“, Liga, Profil, Kurs-Umschalter,
  Startbild, Sprech-Knopf, Hereinschauen, Knoten-Feier am Weg.
- Offen (nächste Runde): Karteikarten-Stapel (7368), Freundes-/Partner-Missionen (7509, nur mit echten Daten), Truhen-Upgrade-Spiel (7514),
  Morph-Übergänge (7378/7479), Dunkelmodus auf dem Gerät prüfen.
