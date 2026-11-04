# Recherche: 3D-Endless-Runner im „Dash“-Stil (Vorbild: Sonic Dash / Sonic Dash 2)

Stand: **2026-11-04**. Grundlage für das eigene Spiel **„Domnic Dash“** (rollende Kugel, Kugel-Skins, Browser/Three.js, offline, Tastatur + Maus + Touch).

> **Wichtiger Hinweis (Rechtliches/Abgrenzung):** Sonic Dash (SEGA/Hardlight, 2013) und Sonic Dash 2: Sonic Boom (2015)
> dienen **ausschließlich als Vorlage für Genre-Mechaniken und Funktionsumfang**. Wir übernehmen **keine** Namen,
> Figuren, Grafiken, Sounds, Musik, Level-Layouts, Logos oder Texte. Originalbegriffe stehen hier nur, damit klar ist,
> welche Mechanik gemeint ist. Am Ende steht die Übersetzung in eigene Begriffe („Übersetzung für Domnic Dash“).

> **Quellenlage:** Die Fan-Wikis (Fandom, Sonic Retro, NamuWiki, TV Tropes, GameFAQs) waren aus der Arbeitsumgebung
> nicht direkt abrufbar (Bot-Schutz/403). Die Angaben stammen aus Suchergebnis-Auszügen dieser Seiten sowie aus direkt
> gelesenen Reviews/Artikeln (Pocket Gamer, Games Asylum, SEGAbits, Touch Tap Play, Wikipedia u. a.).
> Kennzeichnung: **(unsicher)** = widersprüchlich, nur schwache Quelle oder gar keine Quelle gefunden;
> **(eine Quelle)** = nur eine Fundstelle; **(Vorschlag)** = unsere eigene Design-Idee, kein Fakt über das Vorbild.
> Das Spiel wurde über 10+ Jahre stark verändert (v1.x 2013 → v10.x 2026); Zahlen gelten oft nur für bestimmte Versionen.

---

## 0. Steckbrief des Vorbilds

| Feld | Sonic Dash (1) | Sonic Dash 2: Sonic Boom (heute „Sonic Boom Dash“) |
|---|---|---|
| Entwickler / Publisher | Hardlight (SEGA Europe) / SEGA | Hardlight / SEGA |
| Release | iOS März 2013 (erst Bezahl-App, ab 29.03.2013 Free-to-play), Android 26.11.2013, Windows Phone + PC 03.12.2014, Arcade „Sonic Dash Extreme“ 2015 | Soft-Launch Juli 2015, iOS Okt. 2015 |
| Genre | 3D-Endless-Runner, 3 Spuren, Swipe-Steuerung | wie Teil 1 + Team-Play, Sprites, Enerbeam |
| Bewertung | Metacritic iOS 69/100 („mixed or average“) | Metacritic 60 (7 Kritiken) |
| Downloads | > 500 Mio. (Sept. 2021) | – |
| Varianten | Sonic Dash+ (Apple Arcade 2022, ohne Werbung/IAP), Sonic Prime Dash (Netflix 2023) | – |

---

## 1. Kern-Steuerung

### 1.1 Grundbewegung
| Aktion | Eingabe (Touch, Original) | Details |
|---|---|---|
| Spurwechsel („Quick Step“) | Wischen links/rechts | **3 Spuren**. Spurwechsel ist sprunghaft/schnell. |
| Sprung | Wischen nach oben | über kleine Hindernisse/Gegner, Voraussetzung für Homing Attack |
| Rollen („Spin Dash“/Roll) | Wischen nach unten | rollt **unter** Brücken/Hindernissen durch und **zerstört Gegner** beim Kontakt |
| Rolle verlängern | mehrfach nach unten wischen | längere Rolle → mehr Gegner in Folge → höherer Kombo-Score (Pocket Gamer) |
| Schneller Fall | in der Luft nach unten wischen | fällt sofort, rollt bei der Landung |
| Homing Attack | **Tippen**, wenn grüner Zielcursor über Gegner erscheint | nur nach einem Sprung in Zielnähe |
| Dash Boost | Dash-Button am Dash-Meter tippen | **PC-Version: Linksklick oder Leertaste**; Sonic Dash 2: **Doppeltipp** |
| Tricks | Wischen in vorgegebene Richtungen nach einer Feder | siehe 1.3 |

- Pocket-Gamer-Tipp aus dem Original: Wand direkt nach einem Baumstamm → Sequenz **runter / hoch / runter** – d. h. Hindernisse werden bewusst in Kombinations-Mustern gesetzt.
- Arcade-Fassung (Sonic Dash Extreme) nutzte klassische Bedienelemente statt Touch → Steuerung ist gut auf Tasten übertragbar.

### 1.2 Homing Attack
- Ablauf: In der Nähe eines möglichen Ziels springen → **grüner Cursor** erscheint über dem Ziel → **Tippen** löst die Homing Attack aus (Fandom-Wiki-Auszug).
- **Ketten:** In Abschnitten mit sehr großen Abgründen (meist Wasser/Schlucht) erscheinen fliegende/springende Fisch-Gegner („Chopper“); man hangelt sich per Homing Attack von Gegner zu Gegner über den Abgrund. **Die Kamera/das Tempo wird in diesen Abschnitten deutlich langsamer**, damit man reagieren kann.
- Spieler-Feedback: Das Tutorial-Prompt war missverständlich („Swipe up“ angezeigt, eigentlich Tippen nötig) → klare Eingabe-Hinweise sind wichtig (GameFAQs-Forum).
- Im Bosskampf: Tippen, wenn **zwei grüne Cursor überlappen** (Timing-Variante, siehe Abschnitt 5).

### 1.3 Federn & Tricks (Trick Action)
- Nach dem Abprallen von einer **Feder (Spring)** kann jede Figur Tricks ausführen: Der Spieler muss **in vier vorgegebene Richtungen wischen**, wenn sie angezeigt werden (Fandom „Trick Action“).
- Belohnung: In neueren Versionen gibt es für Tricks u. a. **Charakter-Karten** (Unlock-Währung). Eine schwache Quelle nennt Bonus-Ringe, Schild oder Multiplikator und „Timing am Scheitelpunkt = bester Preis“ **(unsicher, eine Quelle, widerspricht Wisch-Mechanik)**.
- Konkrete Punktwerte pro Trick: **nicht gefunden (unsicher)**.
- Rampen als Trick-Auslöser: für Sonic Dash **nicht belegt** (nur Federn).

---

## 2. Treffer-System, Ringe, Revive

### 2.1 Ringe als Lebenspuffer
| Situation | Folge |
|---|---|
| Kontakt mit Gegner (ohne Rolle/Sprung-Angriff), **Bombe** oder **Stacheln**, **≥ 1 Ring** | **Alle Ringe gehen verloren**, Lauf geht weiter |
| Gleicher Kontakt mit **0 Ringen** | Lauf endet (Crash) |
| **Abgrund**, große massive Hindernisse (Wände etc.) | **Sofortiger Tod**, Ringe schützen **nicht** |
| Schild aktiv | Schild fängt **einen** Treffer ab (eine Quelle) |
| Dash Boost aktiv | unverwundbar, Hindernisse werden durchbrochen |

- Wiedereinsammeln verlorener Ringe: In Sonic Dash 2 ausdrücklich **nicht möglich** („wegen des hohen Tempos“). Für Teil 1 nicht explizit belegt **(unsicher)**.
- **Unverwundbarkeitszeit nach Treffer:** Keine Quelle gefunden **(unsicher)**. Empfehlung siehe Übersetzungsteil.
- Ringe = gleichzeitig **Währung**. Frühe Version (2013) widersprüchlich: Pocket Gamer beschreibt ein **Ring-Checkpoint-Tor** über alle 3 Spuren – wer durch die Spur mit Ring-Symbol fährt, „bankt“ seine Ringe dauerhaft, sonst gehen sie beim Tod verloren; Games Asylum schreibt, man behalte Ringe beim Tod ohnehin **(unsicher, versionsabhängig)**. In späteren Versionen werden die gesammelten Ringe am Laufende gutgeschrieben.

### 2.2 Revive („Weiterlaufen“)
| Variante | Kosten / Details |
|---|---|
| Revive-Token (Verbrauchsgegenstand) | vorher im Shop gekauft oder gewonnen (z. B. „5 Respawns“ im Tagespreis) |
| Werbevideo | 1. Revive pro Lauf per Video (~10 s laut Softonic; Videos bis 30 s laut Review) |
| Premium-Währung (Red Star Rings) | **1. Revive 1 RSR, danach Verdopplung je weiterem Revive: 1 → 2 → 4 → 8 → … bis max. 512** (für Sonic Dash 2 im Fandom belegt; NamuWiki nennt für Sonic Dash Verdopplung bis 512) **(unsicher für Teil 1)**. Andere Quelle: „2 RSR“ pro Revive **(unsicher)** |
| Echtgeld | „Free Revive“-IAP ca. 1,99 USD (App-Store-Listing, regional unterschiedlich) |

- Missionen wie „5× wiederbeleben“ existieren → Revive ist bewusst Teil der Monetarisierung (Kritikpunkt, siehe Abschnitt 12).

---

## 3. Dash-Meter / Dash Boost

| Aspekt | Verhalten im Vorbild |
|---|---|
| Füllung | durch **gesammelte Ringe** (Sonic Dash 2: durch **blaue Orbs**, separat von Ringen) |
| Voll | Text **„Dash Ready“**, Leiste wird **gelb**, Dash-Button wird **blau** |
| Aktivierung | Dash-Button (Pfeil-Symbol am rechten Ende der Leiste) tippen; PC: Linksklick/Leertaste; Dash 2: Doppeltipp |
| Effekt | Hochgeschwindigkeits-Sprint, **unverwundbar**, **durchbricht Hindernisse/Gegner automatisch**; **manuelles Springen nicht möglich**; Abgründe werden laut NamuWiki automatisch übersprungen **(unsicher)** |
| Ringe während Dash | füllen die Leiste **nicht** nach → Dash nicht verlängerbar (NamuWiki). Dash 2: Orbs werden während des Dash in Ringe umgewandelt |
| Dauer | Leiste leert sich stetig; max. Dauer je Figur **ca. 6,5 – 9,8 s** auf Max-Stufe (Tabelle in 7.2); wurde über Updates verkürzt (NamuWiki) |
| Score-Effekt | Alt: **voller Meter verdoppelt den Basis-Multiplikator**, Auslösen des Dash **kostet diesen ×2-Bonus** (taktische Entscheidung!). Nach 2015-Patch: Punkte **während** des Dash verdoppelt **(unsicher)** |
| Bosskampf | Dash **gesperrt**, Meter ist ausgeblendet; Ringe vor dem Boss füllen ihn aber weiter |
| Upgrades | **Füllrate** (Ringe pro Füllung) und **Dauer** im Shop / pro Figur |

---

## 4. Gegner, Hindernisse, Set-Pieces

### 4.1 Hindernis-/Gegner-Kategorien
| Kategorie | Beispiele im Vorbild | Lösung | Ringe schützen? |
|---|---|---|---|
| Niedriges Hindernis | Baumstamm, kleine Barrieren | **Springen** | – (Kollision = Crash/Ringverlust je nach Typ) |
| Hohes/überhängendes Hindernis | Brücken, Balken | **Rollen** (drunter durch) | – |
| Massive Wand / Block | Wände, Felsen | **Spur wechseln** | **nein** (Crash) |
| Abgrund | bodenlose Gruben, teils sehr groß | **Springen**, bei großen: **Homing-Kette** | **nein** |
| Bombe | Bomben auf der Spur, explodieren bei Kontakt | ausweichen/springen | ja (Ringverlust) |
| Stacheln | Stachelfelder | ausweichen/springen | ja (Ringverlust) |
| Angreifbare Gegner (Badniks) | Krabben, Fisch-Gegner, weitere Roboter | **Rollen** oder **Homing Attack**; Kontakt ohne Angriff = Treffer | ja |
| Fliegende Gegner über Abgrund | Fisch-Badniks („Chopper“) | Homing-Kette | – |
| Bewegliche Hindernisse | **(unsicher)** – keine konkrete Liste gefunden | – | – |

- Muster: Hindernisse werden in kurzen Kombinationen gesetzt (z. B. Stamm → Wand). Kritik: Hindernisse **hinter** anderen Hindernissen verdeckt, „unvermeidbare Tode“ (IGN, Edge, Games Asylum). Ein frühes Update hat Hindernisse „rebalanciert, um unvermeidbare Tode zu reduzieren“.

### 4.2 Set-Pieces / Streckenelemente
| Element | Verhalten |
|---|---|
| **Federn** | Katapult in die Luft → Trick-Sequenz, oft Ringe in der Luft |
| **Wegegabelung mit 3 Federn** | Am Abschnittsende 3 Federn (je Spur), eine mit **Looping-Symbol** → führt in automatischen **Korkenzieher-/Looping-Abschnitt** (Missionen zählen diese) |
| **Looping / Korkenzieher** | automatisch („Achterbahn-Abschnitt“), keine Hindernisse, Kamera dreht spektakulär mit; von Reviewern als Highlight gelobt |
| **Dash Panels (Speed-Pads)** | geben einen **kleinen Geschwindigkeitsschub** beim Einfahren in Looping/Korkenzieher |
| **Grind-Rails** | in Sonic Dash 1 **nur als Kulisse/Cameo**, nicht spielbar |
| **Enerbeam-Schienen** (nur Dash 2) | Figur schwingt an Energieseil, Steuerung per Neigen, sammelt Ringe/Orbs hoch in der Luft; dazu **Jump-Pads** |
| **Wasser-/Schlucht-Abschnitt** | großer Abgrund + Fisch-Gegner → Homing-Kette, Tempo verlangsamt |
| **Boss-Feder** | Feder mit Boss-Emblem startet Bosskampf; vorher zeigen Monitore am Rand das Boss-Symbol |
| **Ring-Checkpoint-Tor** (frühe Version) | Tor über 3 Spuren, Ring-Spur „bankt“ Ringe; direkt danach Hindernis = Sofort-Tod **(versionsabhängig)** |
| **Abschnittsende-Wahl** (frühe Version) | Am Ende eines Abschnitts stehen die 3 Spuren für Wahlmöglichkeiten: **Zonenwechsel / Achterbahn-Abschnitt / Ringe sichern** (Games Asylum) |
| **Weg links/rechts** (Dash 2) | „Speicherpunkte“ erscheinen als Abzweig nach links/rechts während des Laufs (Trusted Reviews) |
| **Item-Boxen / Monitore** | auf der Strecke, enthalten Power-Ups (Abschnitt 6) |

- Strecke ist aus **Abschnitten (Chunks)** zusammengesetzt, die sich in **gemischter Reihenfolge wiederholen** (Games Asylum) – prozedural kombiniert, nicht vollständig prozedural generiert.

---

## 5. Bosskämpfe

Bosse im Original: **Zazz** (ab 31.10.2013, zunächst Halloween-Event, ab v1.9 dauerhaft) und **Dr. Eggman** (ab Februar 2014). Später Event-Varianten (z. B. Film-Robotnik). Beide in fast allen Zonen und mit fast allen Figuren spielbar.

### 5.1 Ablauf (beide Bosse folgen demselben 3-Phasen-Schema)
| Phase | Ablauf | Spieler-Aktion |
|---|---|---|
| **Auslöser** | Feder mit Boss-Emblem; kurzer Streckenabschnitt mit wenigen Ringen (evtl. Item) | Ringe sammeln (Dash nicht nutzbar) |
| **1 – Verfolgung von hinten** | Boss fliegt **hinter** dem Spieler und feuert Projektile (Eggman: Raketen, Zazz: Sterne) | per **Spurwechsel oder Sprung** ausweichen; nach **9 Schüssen** → Phase 2 |
| **2 – Boss vorne** | Boss fliegt **voraus** und wirft **Bomben in Formationen**, dazu Bodenhindernisse | ausweichen wie in Phase 1; vor einem Abschnitt mit **3 Federn** verhöhnt der Boss den Spieler und fliegt davon |
| **3 – Angriff in der Luft (QTE)** | Feder katapultiert die Figur **direkt hinter den Boss** in die Luft; **grüne Zielmarkierungen** erscheinen | **Tippen, wenn zwei grüne Cursor überlappen** → Homing Attack; **3 Treffer = Sieg** |

- **Belohnung:** Punkte; bei Zazz **Boss-Bonus bis 160.000 Punkte**, abhängig vom Multiplikator (eine Quelle). Eine Quelle nennt bis zu 3 Homing-Treffer „für Extrapunkte“.
- **Fehlschlag:** Verfehlter Treffer → Boss entkommt, **keine/nur kleine** Punkte (Quellen uneinig). Touch-Tap-Play-Guide: wer nicht alle 3 Treffer landet, durchläuft Phase 1+2 erneut und bekommt eine weitere Chance **(versionsabhängig, unsicher)**.
- **Schwierigkeit skaliert mit Distanz:** Je weiter man im Lauf ist, desto schneller kommen Raketen/Bomben und desto schneller bewegen sich die Ziele in Phase 3.
- **Häufigkeit / Distanz:** Kein fester Wert gefunden. Schwache Quelle: „alle paar tausend Meter“ **(unsicher)**. Die Bossfeder erscheint als Teil der Abschnittsrotation.
- Sonic Dash 2: Dash in Bosskämpfen ebenfalls gesperrt; Details zu Bossen dort **nicht gefunden (unsicher)**.

---

## 6. Power-Ups und Vor-Lauf-Boosts

### 6.1 Im Lauf (aus Item-Boxen)
| Power-Up | Effekt | Upgrade |
|---|---|---|
| **Magnet** | zieht Ringe in der Nähe an | Dauer steigt mit Stufe (Fandom; NamuWiki widerspricht: kein Upgrade nötig) |
| **Schild** | fängt einen Treffer ab, zeitlich begrenzt | Dauer |
| **x2-Multiplikator** | verdoppelt das aktuelle Score-Level/den Multiplikator | Dauer |
| **Zufalls-Ring-Bonus** | sofort eine zufällige Menge Ringe | – |

### 6.2 Vor dem Lauf / Verbrauchsgegenstände
| Item | Effekt |
|---|---|
| **Head Start** | Lauf startet mit automatischem Sprint über eine Strecke; Upgrade = **längere Strecke** |
| **Revive-Token** | eine Wiederbelebung (siehe 2.2) |
| Verdoppelte Ringe (Dauer-IAP) | Echtgeld (£2,49 / $2,99): **jeder Ring zählt doppelt** |

### 6.3 Upgrade-System & Dauern
- Frühe Versionen: globale, permanente Upgrades im Shop: **Dash-Füllrate, Dash-Dauer, Schild, Magnet, Head Start** (Kauf mit Ringen).
- Spätere Versionen: Upgrades **pro Figur** über 5 Werte: **Dash Boost, x2-Multiplikator, Magnet, Schild, Head Start**.
- Max-Stufen (Beispiel Sonic): Dash 12, x2 8, Magnet 10, Schild 7, Head Start 11 **(unsicher, Blog-Kopie eines Wikis)**.
- Dauern bei Max-Stufe (Sekunden, Fandom „Characters in Sonic Dash“, Auszug):

| Figur | Dash Boost | x2-Multi | Magnet | Schild | Head Start |
|---|---|---|---|---|---|
| Sonic | 9,8 | 11,0 | 14,1 | 9,4 | 9,0 |
| Shadow | 9,0 | 15,7 | 12,6 | 12,6 | 6,5 |
| Silver | 7,3 | 9,4 | 15,7 | 14,1 | 9,0 |
| Rouge | 9,0 | 15,7 | 15,7 | 9,4 | 6,5 |
| Cream | 6,5 | 14,1 | 11,0 | 9,4 | 9,0 |
| Espio | 9,0 | 12,6 | 15,7 | 12,6 | 9,8 |
| Big | 7,3 | 12,6 | 15,7 | 17,3 | 9,0 |

→ Wertebereich: **Dash 6,5–9,8 s, Power-Ups 9–17 s, Head Start 6,5–9,8 s**; Figuren unterscheiden sich durch **Stärken-Profile** (z. B. „Schild-Spezialist“, „Magnet-Spezialist“).

### 6.4 Sonic Dash 2: „Sprites“
- Bis zu **3 Sprites** pro Lauf ausrüstbar; verstärken Power-Ups/Boni; aufrüstbar und durch **Kombinieren von 3 Sprites** weiterentwickelbar.

---

## 7. Charaktere

### 7.1 Freischaltung (versionsabhängig)
| Ära | System |
|---|---|
| 2013–ca. 2019 | Kauf mit **Red Star Rings** (z. B. Amy 30, Cream 40, Tails 45, Knuckles 60, Shadow 60, Blaze 60 RSR) **(unsicher, Quellen widersprechen sich)** oder Echtgeld; Tagespreise/Global Challenges als „Star Prize“ |
| Mittlere Ära | **Character Tokens** |
| ab v7.0.0 | **Charakter-Karten** (Sammelkarten je Figur): **Common 50 Karten**, **Rare 100** (grün), **Epic 250** (gelb), **Legendary 500** (lila, nur in Events). Karten liegen auf der Strecke, kommen aus Tricks, „1-Run-Challenge“-Missionen, Glücksrad, Zone-Builder, Shop |

- Heute > 100 Figuren (inkl. Kooperationen: Angry Birds, Hello Kitty, Pac-Man u. a., zeitlich begrenzt).

### 7.2 Level-Ups & Fähigkeiten
- Level-Up mit Karten + Ringen; erhöht die 5 Werte (Tabelle 6.3) und einen **Charakter-Score-Multiplikator**.
- Echte **Sonderfähigkeiten** gab es v. a. in Ablegern:
  - *Sonic Dash S* (Japan/LINE): Tails kann **aus einem Abgrund herausfliegen**, Knuckles **übersteht Bomben und Stacheln**, Amy **erhöht die Ringe**, Shadow **mehr Ringe am Laufende** (Forum-Zusammenfassung, eine Quelle).
  - *Sonic Dash 2*: jede Figur hat eine Fähigkeit – Sonic zieht im Dash Ringe an („Limit Break“), Knuckles **Boden-Slam**, Amy **Hammer**; **Team-Play: bis zu 3 Figuren**, zwischen denen man im Lauf wechselt.

---

## 8. Meta-Systeme

### 8.1 Missionen & Multiplikator-Rang
- Es laufen **3 Missionen gleichzeitig** (ein „Set“). Abschließen eines Sets → **Level/Rang +1**, früher zusätzlich **3 Red Star Rings** pro Set.
- **Score-Multiplikator = Level**, Maximum **×49** (Fandom). NamuWiki: bis Level 20 proportional, danach anders gedeckelt **(unsicher)**.
- In neueren Versionen XP-basierte Level-Tabelle; Beispiel: Level 49 benötigt **1.330 XP**, Belohnung **100.000 Ringe + 50 RSR** (Fandom-Auszug).
- Mission **überspringen** gegen mehrere Red Star Rings.
- Missionsfortschritt sichtbar im **Pause-Menü** und auf dem **Ergebnis-Bildschirm**; seit 2013 „Mission Tracker“ im Hauptmenü.
- Beispiel-Missionen: **2 Head Starts benutzen**, **5 Gegner-Kombos in einem Lauf**, **10 Krabben per Rolle aus der Luft besiegen**, **5× wiederbeleben**, **X Meter in derselben Spur bleiben**, **Korkenzieher X-mal durchfahren**.
- Heute zusätzlich **Tägliche Missionen** (Reset täglich, Belohnung Ringe/RSR/Karten) und „1-Run-Challenges“.

### 8.2 Tägliche Belohnungen
**Daily Challenge (Update 29.03.2013):** Pro Tag **4 Puzzle-Teile** im Lauf sammeln → Tagespreis, 5-Tage-Leiter:

| Tag | Preis |
|---|---|
| 1 | 100 Ringe |
| 2 | 2 Head Starts |
| 3 | 5 Revives („Respawns“) |
| 4 | 2 Red Star Rings |
| 5 | Roulette: 5 RSR **oder** 10 Revives **oder** 200 Ringe **oder** 5 Head Starts **oder** eine Figur |

- Nach Tag 5 zurück auf Tag 1 (Reset bei Unterbrechung: **unsicher**). Kritik: Tag-5-Roulette scrollt zu schnell.
- Neuere Events: **7-Tage-Tabellen** mit Ring-/Gem-Bündeln und Karten.

### 8.3 Glücksrad / Daily Spin („Prize Wheel“)
- **1 Gratis-Dreh pro Tag**, weitere Drehs mit Red Star Rings; Preise: Power-Ups, Ringe, RSR, Figuren/Karten.

### 8.4 Events, Ranglisten, Erfolge
- **Global Challenge** (2013/14): Community-Ziel, „Star Prize“-Figur (Shadow, Blaze, Rouge …); Menü in v2.0 entfernt.
- Spätere Events: Event-Figuren, **Card-Boost-Events**, **Daily-Collectible-Events**, Event-Tickets (Dash 2).
- **Score Chase** (v10.0.0, Juni 2026): Ranglisten-Wettbewerb um Preise (Wiki-Datum, unsicher).
- **Ranglisten:** Game Center / Google Play / Facebook-Freunde. Kritik: Ranglisten „pay-to-win“.
- **Erfolge** (Game Center/Google Play), z. B. „Friends Master“ (Facebook-Login).
- **Zone Builder:** Mit im Lauf gesammelten **Gems** werden Zonen/Bereiche ausgebaut; Belohnungen inkl. Figuren.

### 8.5 Shop & Währungen
| Währung | Rolle |
|---|---|
| **Ringe** (Soft-Währung) | im Lauf gesammelt; Upgrades, Verbrauchsitems, Level-Ups |
| **Red Star Rings** (Premium) | selten (Missionen, Tagespreise, Events, ~1/Tag laut Review), sonst Echtgeld; Figuren, Revives, Missions-Skip, Extra-Drehs |
| Gems (neuer) | Zone Builder |
| Karten | Figuren-Unlock/-Upgrade |

- IAP-Spanne heute 0,99–99,99 USD; jeder Kauf entfernt laut 2024-Review die Pflichtwerbung.
- Offline: Standardläufe offline spielbar, Events/Ranglisten online.

### 8.6 Statistiken, Tutorial
- Statistik-Seite: **keine Quelle gefunden (unsicher)**; Ergebnis-Bildschirm zeigt Score, Ringe, Missionsfortschritt.
- Tutorial: **keine genaue Quelle (unsicher)**; es gab kontextuelle Eingabe-Prompts im Lauf (z. B. Homing-Attack-Hinweis).

---

## 9. Welten / Zonen

| Zone (Original) | Hinweise |
|---|---|
| Seaside Hill | Startzone; Strand/Meeres-Thema |
| Beach Zone | ursprünglich Teil von „Seaside Hill“, später eigene Zone |
| Temple Zone | ursprünglich Teil von „Seaside Hill“ (Ocean-Palace-Stil) |
| Snow Mountain | 3. Zone |
| Green Hill | 4. Zone |
| Sky Sanctuary, Mushroom Hill | später ergänzt |
| Golden Bay, Emerald City, Metro City, Lake Zone, New Yoke City | spätere/Event-/Prime-Zonen (teils ohne Bosse) |
| Sonic Dash 2 | Junction (Verbindungs-Hub), Village, Eggman's Lair, Mountain |

- Anfangs **wechselte die Szenerie mit dem Fortschritt im Lauf** (Strand → Tempel). Frühe Version: Zonenwechsel als **Spurwahl am Abschnittsende**. Kritik: Zonenwechsel „rein oberflächlich“.
- Zonen haben **kein Ziel**; ein Lauf endet nur durch Game Over oder Zonenwechsel.
- Später: Zonenwahl im Menü/über Zone Builder (Details **unsicher**).
- **Tag/Nacht-Wechsel:** keine Quelle **(unsicher, vermutlich nicht vorhanden)**.

---

## 10. Punkte-System & Tempo

- Punkte aus: **Distanz**, **zerstörte Gegner** (Kombos bei mehreren Gegnern in einer Rolle), **Bosssiege**, **Tricks**.
- Multiplikatoren (multiplikativ gestapelt, genaue Formel **unsicher**): **Level/Rang (max. ×49)** × **x2-Power-Up** × **Dash-Bonus (×2 bei vollem Meter bzw. während Dash)** × **Charakter-Score-Multiplikator**.
- Ringe zählen als Währung, nicht (direkt) als Punkte **(unsicher)**.
- **Tempo:** Steigt mit der Distanz; Pocket Gamer nennt das hohe Tempo als Grund, warum es schwerer ist als andere Runner. Konkrete Geschwindigkeiten/Kurve: **nicht gefunden (unsicher)**. Belegt: Boss-Angriffe werden mit Distanz schneller; Sonic Dash 2 wird „schneller schwer“ als Teil 1.

---

## 11. Kamera & Präsentation

- Third-Person-Kamera hinter/leicht über der Figur; Strecke mit **langen, gewundenen Kurven**, Loopings und Korkenziehern – Eurogamer lobte die **Kameraführung** dabei.
- In Homing-Ketten-Abschnitten wird das Tempo/die Kamera **langsamer**.
- **60 FPS** in Sonic Dash 1 gelobt; Sonic Dash 2 lief laut Review nur mit 30 FPS (Kritik).
- **HUD:**
  - **Dash-Meter:** horizontale Leiste **unten**, Beschriftung „DASH METER“, **Pfeil-Dash-Button am rechten Ende** (andere Quelle: unten rechts); voll → gelb + blauer Button + „Dash Ready“.
  - **Pause-Button** (Pause-Menü zeigt Missionen + Multiplikator).
  - Score, Ringzähler, Distanz: Position **nicht belegt (unsicher)**; genre-üblich oben.
  - Boss-Vorwarnung: Monitore am Streckenrand zeigen Boss-Symbol.
- Dash-Effekte im Detail (Speedlines, FOV etc.): **nicht belegt (unsicher)**.
- Präsentationskritik: langsamer Neustart, schwacher Ladebildschirm, IAP-Angebote nach jedem Lauf.

---

## 12. Was Spieler loben / kritisieren

| Gelobt | Kritisiert |
|---|---|
| Schnelle, **responsive Wisch-Steuerung** (besser als Neigungssteuerung) | **Aggressive In-App-Käufe**, „Gier“, „pay-to-win“-Ranglisten |
| Flüssige **60 FPS**, gute Grafik | **Pflicht-Werbung nach jedem Lauf** (Videos bis 30 s), Werbung zum Weiterspielen |
| **Hohes Tempo** als Herausforderung | **Revive als Geldfalle**, Leveldesign wirkt auf bezahlte Continues ausgelegt (Edge) |
| Looping-/Achterbahn-Abschnitte, Kamerafahrten | **Unfaire Gegnerplatzierung**, verdeckte Hindernisse, „unvermeidbare Tode“ |
| Gutes Audio-Feedback (Ring-Sound) | **Repetitiv**, Zonen nur kosmetisch verschieden, wenige Umgebungen |
| Viele Figuren, schnelles Freischalten | **Premium-Währung als Tropf** (ca. 1 RSR/Tag), Figuren hinter Paywall |
| Klare Menüs, verständliche Ziele | **Doppelte Karten** für maximierte Figuren nutzlos; Karten **verdecken Hindernisse** |
| Bosskämpfe als Abwechslung | **Langsamer Neustart**, Ladezeiten; Homing-Hinweis zeigte „Swipe up“ statt „Tap“ (verwirrend) |

---

## 13. Technik: Three.js-Best-Practices für 60 FPS (PC)

| # | Technik | Umsetzung / Hinweis |
|---|---|---|
| 1 | **Curved-World-Vertex-Shader** | Strecke wird **gerade** gebaut, der Shader biegt sie: `material.onBeforeCompile` → Chunk `#include <project_vertex>` ersetzen und im View-Space `mvPosition.y -= k * mvPosition.z²` (Horizont-Krümmung) bzw. `mvPosition.x += kx * mvPosition.z²` (Links/Rechts-Kurve) setzen; `k`/`kx` als Uniforms animieren → „Kurven“ ohne echte Kurvengeometrie. Gleiche Biegung auch für Schatten-/Tiefenmaterial (`customDepthMaterial`) nötig, sonst stimmen Schatten nicht. Weit entfernte gebogene Objekte können fälschlich gecullt werden → `boundingSphere` großzügig oder `frustumCulled=false` für große Chunks. (Prinzip aus Unity/Subway-Surfers-Diskussionen und Three.js `CurveModifier`; Formel = Erfahrungswert, testen.) |
| 2 | **Laufband-Prinzip / Floating Origin** | Spieler bleibt nahe am Ursprung, Welt-Chunks bewegen sich (oder periodisches Zurücksetzen aller Positionen) → keine Float-Präzisionsprobleme bei langen Läufen. |
| 3 | **Chunk-System + Object-Pooling** | Vorab erzeugte Pools für Streckenabschnitte, Splitter, Bots, Hindernisse, Partikel; beim Recycling nur Position/Sichtbarkeit setzen – **kein `new`/`dispose` während des Laufs**; temporäre `Vector3`/`Matrix4` wiederverwenden (GC-Ruckler vermeiden). Zustand in flachen Arrays statt auf Three.js-Objekten. |
| 4 | **InstancedMesh / BatchedMesh** | Ein `InstancedMesh` je Geometrie+Material (Splitter, Zaunelemente, Deko) → wenige Draw Calls; Rotations-Animation der Splitter im Vertex-Shader (Zeit-Uniform) statt pro Instanz in JS. `BatchedMesh` (ab r159/r160) für statische, unterschiedliche Deko mit gleichem Material. Zielwert **< 100 Draw Calls**, Kontrolle über `renderer.info`. |
| 5 | **Schatten nur in Spielernähe** | Eine `DirectionalLight` mit **kleinem Schatten-Frustum** (z. B. ±15–25 Einheiten), Licht + `target` folgen dem Spieler (`target.updateMatrixWorld()`), `shadow.mapSize` 1024–2048 (nicht höher); nur Kugel, Bots und nahe Hindernisse `castShadow`; ferne Deko ohne Schatten. Alternativ/zusätzlich Fake-„Blob“-Schatten unter der Kugel. |
| 6 | **Bloom sparsam** | `UnrealBloomPass` mit **halber Auflösung**, hoher `threshold`, sodass nur emissive Elemente (Splitter, Turbo-Spur, Bot-Augen) leuchten; alternativ selektiver Bloom über Layers. Wenige Post-Passes (jeder Pass = Vollbild-Render); FXAA/SMAA statt MSAA bei Post-Processing; `OutputPass` für Tonemapping/sRGB am Ende. |
| 7 | **Pixel-Ratio deckeln & dynamische Auflösung** | `renderer.setPixelRatio(Math.min(devicePixelRatio, 2))`; bei Frame-Zeit > 16,7 ms Auflösung/Bloom/Schatten stufenweise reduzieren (Qualitätsstufen im Menü). |
| 8 | **Nebel + kurze Sichtweite** | `scene.fog` + Curved-World-Horizont verdecken das Aufpoppen neuer Chunks; `camera.far` klein halten (z. B. 250–400). |
| 9 | **Shader vorkompilieren & Pools aufwärmen** | `renderer.compile(scene, camera)` (bzw. `compileAsync`) im Ladebildschirm, alle Pool-Objekte einmal sichtbar rendern → keine Shader-Compile-Ruckler beim ersten Auftauchen eines Bots/Bosses. |
| 10 | **Fester Logik-Takt** | Spiel-Logik/Kollision mit festem Timestep (z. B. 120 Hz Substeps, `dt` gedeckelt), Rendering mit `requestAnimationFrame` → gleiches Spielgefühl bei 60/144 Hz und robust gegen Tab-Wechsel-Spikes. |
| 11 | **Speed-Gefühl billig erzeugen** | FOV beim Turbo von ~60° auf ~75° animieren, Kamera leicht absenken, Speedline-Partikel (instanziert), Radial-Blur nur während Turbo. |

---

## 14. Übersetzung für Domnic Dash

> Alle Namen unten sind **eigene Begriffe**. Spalte „Unsere Umsetzung“ enthält **(Vorschläge)**, keine Fakten über das Vorbild.

### 14.1 Begriffe & Elemente
| Original-Mechanik | Domnic-Dash-Name | Unsere Umsetzung (Vorschlag) |
|---|---|---|
| Ringe | **Splitter** | kleine, leuchtende, rotierende Kristalle (InstancedMesh, emissiv/Bloom); Lebenspuffer + Soft-Währung |
| Red Star Rings | **Prismen** | seltene Regenbogen-Kristalle; **nur erspielbar** (Aufträge, Tagesbonus, Bosse, seltene Spawns) – **kein Echtgeld** |
| Badniks (Gegner) | **Bots** | eigene Roboter-Drohnen: *Krabbel-Bot* (Boden, rollt auf Spur), *Schwebe-Bot* (in Sprunghöhe), *Sprung-Bot* (springt über Schluchten = Ziel für Zielsprung-Ketten) |
| Bomben / Stacheln | **Funkenminen / Dornenplatten** | kosten Splitter, nicht sofort Leben |
| Homing Attack | **Zielsprung** | im Sprung erscheint ein Zielring über dem nächsten Bot; **Klick/Leertaste/Tap** = Zielsprung; Ketten über Schluchten |
| Roll / Spin Dash | **Tiefrollen** | Kugel wird kompakt + kurz schneller, rollt unter Balken durch, zerstört Bots; mehrfach drücken = verlängern |
| Quick Step (3 Spuren) | **Spurwechsel** | 3 Spuren; **A/D bzw. ←/→**, Wischen links/rechts |
| Dash-Meter / Dash Boost | **Flux-Leiste / Flux-Sprint** | füllt sich mit Splittern; voll = „FLUX BEREIT“; aktivieren mit **Shift / Rechtsklick / Doppeltipp**; ~6–9 s unverwundbar, durchbricht Hindernisse, überspringt Schluchten automatisch, Splitter werden angezogen |
| Federn + Trick Action | **Sprungpads + Luft-Kunststücke** | Pfeil-Sequenz (3–4 Richtungen) per Pfeiltasten/Wischen; jede richtige Eingabe = Punkte + Flux |
| Dash Panels | **Schubplatten** | kurzer Tempo-Boost, vor Looping/Spirale |
| Looping / Korkenzieher | **Looping / Spiralbahn** | automatischer Achterbahn-Abschnitt, Kamera-Fahrt, Splitter-Regen |
| Wegegabelung mit 3 Federn | **Weichen-Tor** | 3 Spuren am Abschnittsende: *Welt wechseln* / *Bonusbahn (Spirale)* / *Splitter sichern* |
| Grind-Rails / Enerbeam (Dash 2) | **Magnetschiene** | Kugel haftet magnetisch an einer Schiene, Spurwechsel zwischen Schienen, Splitter in der Höhe |
| Chopper-Abschnitt über Wasser | **Schlucht-Kette** | große Schlucht, Sprung-Bots als Zielsprung-Kette, Tempo wird verlangsamt |
| Item-Box / Monitor | **Power-Kapsel** | schwebende Kapsel mit Symbol (kein Zufall-Gacha, Inhalt sichtbar) |
| Magnet | **Sog** | zieht Splitter an (Radius + Dauer upgradebar) |
| Schild | **Schutzblase** | fängt 1 Treffer ab |
| x2-Multiplikator | **Doppler** | Punkte ×2 für X s |
| Zufalls-Ring-Bonus | **Splitter-Regen** | sofort +N Splitter |
| Head Start | **Startschub** | Raketenstart über X m, upgradebar |
| Revive-Token | **Zweite Chance** | siehe 14.3 |
| Boss (Eggman/Zazz) | **Boss-Roboter „Brecher“** (und später **„Funkenkoloss“**) | eigener schwebender Abriss-Roboter; Vorwarnung: Warnlichter am Streckenrand + rot markiertes Boss-Pad |
| Charaktere | **Kugel-Skins** | jede Kugel mit eigenem Look **und** Fähigkeit (14.2) |
| Character Cards / Tokens | **Skin-Fragmente** | feste, sichtbare Fortschrittsbalken statt Zufallskarten; keine Duplikat-Frust |
| Missionen (3er-Sets) | **Aufträge** | 3 gleichzeitig; Set fertig → **Rang +1** (= Score-Multiplikator), Prismen-Belohnung |
| Daily Challenge (Puzzle-Teile) | **Tagesfunde** | 4 „Funken-Teile“ pro Tag im Lauf finden → 5-/7-Tage-Belohnungsleiter |
| Prize Wheel / Daily Spin | **Glücksrad** | 1 Gratis-Dreh/Tag, nur Spielwährungen/Items, keine Käufe |
| Global Challenge / Events | **Wochen-Herausforderung** | offline, lokal generiert (Datum als Seed) |
| Ranglisten | **Bestenliste** | lokal (Top 10, Namenseingabe), optional Export |
| Erfolge | **Abzeichen** | lokal gespeichert (localStorage) |
| Zonen | **Welten** | z. B. *Kristallküste*, *Neon-Canyon*, *Frostgipfel*, *Wolkenruinen*, *Glutwerk*; Wechsel im Lauf über Weichen-Tor (mit Übergangs-Tunnel/Farbüberblendung) |

### 14.2 Kugel-Skins mit Fähigkeiten (Vorschlag, angelehnt an Stärken-Profile)
| Skin | Freischaltung | Fähigkeit / Bonus |
|---|---|---|
| **Domnic Classic** | Start | ausgewogen; Flux-Sprint +1 s |
| **Glutkern** (Feuer) | X Splitter | Flux-Leiste füllt sich 15 % schneller |
| **Frostperle** (Eis) | Rang 5 | Schutzblase hält 50 % länger |
| **Volt** (Elektro) | X Splitter | Sog-Radius +50 % |
| **Wolkenkugel** | Prismen | **1× pro Lauf** aus einer Schlucht zurück auf die Strecke schweben |
| **Stahlkern** | Rang 10 | übersteht **1×** Dornen/Mine ohne Splitter-Verlust |
| **Schattenkugel** | Auftragsreihe | +10 % Splitter am Laufende |

### 14.3 Fairere Regeln (bewusst besser als das Vorbild) – Vorschläge
- **Kein Echtgeld, keine Werbung, keine Paywall** – alles erspielbar, offline.
- **Treffer mit Splittern:** Verlust **aller** Splitter wie im Vorbild, aber ein Teil (z. B. max. 10) **springt sichtbar heraus und ist 1,5 s wieder einsammelbar**; danach **1,5 s Unverwundbarkeit** (Blinken).
- **Zweite Chance:** max. **3 pro Lauf**, Kosten **1 / 2 / 3 Prismen** (linear statt Verdopplung bis 512); dazu 1 Gratis-„Zweite Chance“ pro Tag.
- **Keine unvermeidbaren Tode:** Generator-Regel – jede Hindernis-Gruppe hat **mindestens eine freie Spur oder eine lösbare Aktion**; Mindestabstand zwischen Hindernissen skaliert mit Tempo (Reaktionszeit ≥ ~0,35 s); keine Hindernisse direkt hinter Kuppen/Kurven ohne Vorwarnung.
- **Sofort-Neustart** (Taste R / ein Klick), kurze Ladezeiten, kein Angebots-Popup.
- **Flux-Taktik** aus dem Vorbild übernehmen: Volle Leiste = Punkte-Bonus ×2, Auslösen verbraucht ihn → echte Entscheidung.
- **Boss:** 3 Phasen wie im Genre (Beschuss von hinten → Boss vorne mit Bomben-Formationen → Luft-Phase mit 3 Zielsprung-QTEs); Fehlschlag = Boss flieht, kleiner Bonus, kein Tod. Erstes Erscheinen nach ~1.500 m, dann alle ~2.500–3.000 m; Angriffstempo skaliert mit Distanz.
- **Tempo-Kurve (Vorschlag):** Start ~18 m/s, asymptotisch bis ~45 m/s (z. B. `v = vmax - (vmax - v0) * exp(-d / 4000)`), kurze Plateaus nach Bosskampf.
- **Klare Eingabe-Prompts:** Tasten-/Gesten-Symbol passend zum Eingabegerät (Tastatur vs. Touch automatisch erkannt).

### 14.4 Steuerung PC/Touch (Vorschlag)
| Aktion | Tastatur | Maus | Touch |
|---|---|---|---|
| Spur links/rechts | A/D, ←/→ | – (optional Maus-Wisch-Geste) | Wischen links/rechts |
| Sprung | W, ↑, Leertaste | – | Wischen hoch |
| Tiefrollen | S, ↓ | – | Wischen runter |
| Zielsprung | Leertaste/E im Sprung | Linksklick | Tippen |
| Flux-Sprint | Shift | Rechtsklick | Doppeltipp / Button unten rechts |
| Pause | Esc, P | Pause-Button | Pause-Button |

---

## Quellen
- [Wikipedia – Sonic Dash](https://en.wikipedia.org/wiki/Sonic_Dash)
- [Pocket Gamer – How to always keep on running in Sonic Dash](https://www.pocketgamer.com/sonic-dash/how-to-always-keep-on-running-in-sonic-dash-hints-tips-and-tricks/)
- [Games Asylum – Sonic Dash Review](https://www.gamesasylum.com/?p=16645)
- [SEGAbits – Sonic Dash now free and massively updated (29.03.2013)](https://segabits.com/blog/2013/03/29/sonic-dash-now-free-and-massively-updated/)
- [Touch Tap Play – How Do You Beat Zazz in Sonic Dash](https://www.touchtapplay.com/how-do-you-beat-zazz-in-sonic-dash-endless-running/)
- [dreager1 – Sonic Dash Review (2024)](https://dreager1.com/2024/10/20/sonic-dash-review/)
- [iPhoneAppsArena – Sonic Dash Tips](https://iphoneappsarena.com/sonic-dash/)
- Fandom-Wiki-Seiten (nur über Suchauszüge): [Sonic Dash](https://sonic.fandom.com/wiki/Sonic_Dash), [Dash Meter](https://sonic.fandom.com/wiki/Dash_Meter), [Dash Boost](https://sonic.fandom.com/wiki/Dash_Boost), [Eggman (Sonic Dash)](https://sonic.fandom.com/wiki/Eggman_(Sonic_Dash)), [Zazz (Sonic Dash)](https://sonic.fandom.com/wiki/Zazz_(Sonic_Dash)), [Homing Attack](https://sonic.fandom.com/wiki/Homing_Attack), [Trick Action](https://sonic.fandom.com/wiki/Trick_Action), [Characters in Sonic Dash](https://sonic.fandom.com/wiki/Characters_in_Sonic_Dash), [Character Card](https://sonic.fandom.com/wiki/Character_Card_(Sonic_Dash)), [Corkscrew](https://sonic.fandom.com/wiki/Corkscrew), [Dash Panel](https://sonic.fandom.com/wiki/Dash_Panel), [Sonic Dash/Events](https://sonic.fandom.com/wiki/Sonic_Dash/Events), [Sonic Dash/Update history](https://sonic.fandom.com/wiki/Sonic_Dash/Update_history), [Sonic Boom Dash](https://sonic.fandom.com/wiki/Sonic_Dash_2:_Sonic_Boom), [Red Star Ring (Sonic Boom)](https://sonic.fandom.com/wiki/Red_Star_Ring_(Sonic_Boom))
- [NamuWiki – Sonic Dash](https://en.namu.wiki/w/%EC%86%8C%EB%8B%89%20%EB%8C%80%EC%8B%9C) (Suchauszüge)
- [TV Tropes – Sonic Dash](https://tvtropes.org/pmwiki/pmwiki.php/VideoGame/SonicDash) (Suchauszüge)
- [Softonic – Sonic Dash: 8 tips](https://en.softonic.com/articles/sonic-dash-8-tips-to-collect-more-rings), [Yahoo – Sonic Dash Cheats and Tips (2013)](https://finance.yahoo.com/news/2013-03-07-sonic-dash-cheats-and-tips.html)
- [Engadget – Zazz](https://www.engadget.com/tag/zazz), [iClarified – Eggman/Global Challenge Update](https://www.iclarified.com/38385/sonic-dash-update-brings-dr-eggman-new-global-challenge-more)
- Sonic Dash 2: [Pocket Gamer Review](https://www.pocketgamer.com/sonic-dash-2-sonic-boom/review/), [Trusted Reviews](https://www.trustedreviews.com/reviews/sonic-dash-2-sonic-boom), [Metacritic](https://www.metacritic.com/game/sonic-dash-2-sonic-boom/)
- Three.js: [CurveModifier (three examples)](https://app.unpkg.com/three@0.144.0/files/examples/jsm/modifiers/CurveModifier.js), [three.js Forum – World bending](https://discourse.threejs.org/t/how-to-create-world-bending-effect/53716), [UnrealBloomPass Docs](https://threejs.org/docs/pages/UnrealBloomPass.html), [Forum – Selective UnrealBloomPass](https://discourse.threejs.org/t/selective-unrealbloompass-issues/9331), [Forum – Directional Light Shadow](https://discourse.threejs.org/t/directional-light-shadow/17488), [threejs-performance Skill (Draw-Call-Budgets)](https://tessl.io/registry/skills/github/CloudAI-X/threejs-skills/threejs-performance)
