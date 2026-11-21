# Tools, Musik und Effekte für die nächsten Shorts (gründliche Recherche, 21.11.2026)

Auslöser: Referenz-Shorts im Alan-Becker-Stil (2D-Stickman auf Minecraft-3D, Hotbar, Timer, Tempo-Rampen, Comic-Explosionen).
Kennzeichnung: **[gelesen]** = Originalseite gelesen und zitiert, **[getestet]** = selbst heruntergeladen/ausgeführt, **[nicht lesbar]** = Seite war nicht erreichbar, **[Erinnerung]** = nicht belegt.
Die Musik der Referenz-Shorts ist unbekannt (kein Ton, keine Musik-Metadaten bei YouTube).

## 1. Musik

| Quelle | Bedingung (belegt) | Status |
|---|---|---|
| **Scott Buckley** (scottbuckley.com.au/library) | CC BY 4.0, auch kommerziell/monetarisiert. Credit **in der YouTube-Beschreibung**, mindestens "Scott Buckley"; ideal: `[Titel] by Scott Buckley – released under CC-BY 4.0. www.scottbuckley.com.au`. Ohne Credit setzt sein "Smart Content ID" automatisch einen Claim (Freigabe per Formular, binnen 1 Werktag). Remixe/Orchester-Remixe nicht frei. Er hat laut seinem Blog (25.10.2020) einen Alan-Becker-Animationsfilm vertont. | gelesen (Licensing, Using this music, Claims-Release, FAQ, Track "Aphelion") |
| **YouTube Audio Library** (nur in YouTube Studio) | "copyright-safe", kein Content-ID-Claim, Monetarisierung im Partnerprogramm erlaubt; Filter "Attribution not required". Tipp-Seite: Musik, die in einem Short < 60 s sicher ist, kann in längeren Videos unsicher sein; für Longform Audio Library oder Creator Music. "Free"-Label allein schützt nicht vor Content ID. | gelesen (support.google.com/youtube/answer/3376882 und /15577610) |
| **Juhani Junkala "5 Chiptunes (Action)"** (OpenGameArt, Autor SubspaceAudio) | CC0, "You can do anything you want with these tunes" (INFO.txt). 5 nahtlose Loops: Title Screen 11 s, Level 1 74 s, Level 2 73 s, Level 3 82 s, Ending 45 s. Grob geschätzt 86–113 BPM. **Sehr laut (-7 bis -12 LUFS)**: unter der Stimme stark absenken. | gelesen + getestet (heruntergeladen, Dauer/Lautheit gemessen) |
| **Kevin MacLeod** (incompetech) | CC BY 4.0, Monetarisierung erlaubt; Credit in der Beschreibung: `Titel Kevin MacLeod (incompetech.com)` / `Licensed under Creative Commons: By Attribution 4.0` / `https://creativecommons.org/licenses/by/4.0/`. Bei Claim: erst Credit eintragen, dann disputen. Seine Musik ist "copyrighted", nicht "copyright free". | gelesen (FAQ, YouTube-Content-ID-Seite) |
| **Pixabay Music** | Lizenz-Zusammenfassung: frei nutzbar ohne Credit, kein Standalone-Weiterverkauf. Weder Lizenztext noch AGB erwähnen YouTube/Content ID; Claims sind also nicht ausgeschlossen. Pixabay-AGB (Stand 20.10.2026) gelesen. | gelesen |
| **Offizielle Minecraft-Musik** | Laut Suchtreffern (Mojang-Hilfeartikel) in nichtkommerziellen und in regelkonformen kommerziellen Inhalten erlaubt, Hinweis "Music courtesy of Mojang Studios", Spotify-Playlist "Creator Safe Music". Die Seiten selbst waren **nicht lesbar** (503 / Cloudflare-Sperre): vor Einsatz auf minecraft.net nachlesen. | Wortlaut nicht lesbar |
| **Mixkit, Uppbeat, Free Music Archive** | Mixkit: Lizenztext steckt in einem JS-Fenster, nicht lesbar. Uppbeat: 429. FMA: nur der Satz "Safe to use in all kinds of media like YouTube"; CC-Varianten pro Track prüfen (NC/ND sind für monetarisierte Videos problematisch). | nicht belegt |

Empfehlung: Spannung/Epik = Scott Buckley (Credit-Zeile in die Beschreibung, siehe unten) und Audio Library; Pixel-Look = Junkala-Loops (CC0). Alan Beckers Serie nennt laut Wikipedia-Infobox Scott Buckley und AaronGrooves als Komponisten (Dritte Quelle; AaronGrooves' Lizenz nicht gefunden).

Vorlage für die Beschreibung (bei Scott-Buckley-Tracks): `Aphelion by Scott Buckley – released under CC-BY 4.0. www.scottbuckley.com.au` (Titel anpassen).

### Klang-Filter
Dumpfer Klang mit Raum, getestet auf der Mischung von Folge 69 (danach -14.2 LUFS, -1.5 dBFS Peak):
`ffmpeg -i in.flac -af "highpass=f=60,lowpass=f=2800,aecho=0.8:0.6:60|120:0.25|0.15,acompressor=threshold=-18dB:ratio=3,loudnorm=I=-14:TP=-1.5" out.wav`
(lowpass tiefer = dumpfer, 1200 Hz = "unter Wasser"/Rückblende.) Bild-Filter in ffmpeg vorhanden **[getestet]**: vignette, noise, rgbashift, gblur, tblend, lut3d.

## 2. Wie der Becker-Look entsteht (was belegt ist)
* Becker (Interview 2014): Stickmen in **Flash** ("amazing program called 'Flash'"); sein Minecraft-Projekt davor waren Bauten aus Screenshots (Spirited Away). [gelesen: ctrlgeekpod.com]
* Wikipedia (Dritte): fast jede Folge in Adobe Animate oder Blender; Komponisten Scott Buckley, AaronGrooves. [gelesen]
* **Nicht belegt** (keine Quelle gefunden): wie genau Minecraft-Hintergründe, Mobs und HUD entstanden, Bildrate, Compositing. Der Look in den Referenz-Frames (2D-Linie über 3D-Rendering, Hotbar, Partikel) ist aus Standbildern abgeleitet, nicht aus einer Becker-Aussage.

## 3. Enderdrache: Maße gegen die Textur geprüft [getestet]
Quelle: Bedrock-Geometrie `ender_dragon.geo.json` (Mojang/bedrock-samples, Lizenz: Minecraft-EULA, "All rights reserved": **nicht ins Repo kopieren**). Test: alle 33 Boxen mit ihrem UV-Feld (Box-UV-Layout) über `dragon.png` (256 × 256) gelegt: **keine Box liegt auf leerer Textur**, Abdeckung 52–95 % (Kopf 1536/2048, Rumpf 12856/15488, Flügel 1920/2048 …), die Maße passen also zur Vanilla-Textur.
Haupteinheiten (1 Einheit = 1/16 Block, W×H×D, UV links oben): Kopf 16×16×16 (112,30), Oberlippe 12×5×16 (176,44), Kiefer 12×4×16 (176,65), Hals 10×10×10 (192,104), Rumpf 24×24×64 (0,0), Flügel 56×8×8 (112,88) + Membran 56×0×56, Flügelspitze 56×4×4 (112,136) + Membran, Hinterbein 16×32×16 (0,0) / 12×32×12 (196,0) / Fuß 18×6×24 (112,0), Vorderbein 8×24×8 (112,104) / 6×24×6 (226,138) / Fuß 8×4×16 (144,104), Rückenzacken 2×6×12 (220,53). Hitbox laut Wiki: 16 Blöcke breit, 8 hoch.
Offen: Java-Quellcode des Modells und die **Flügelschlag-/Hals-/Schwanz-Formeln** waren nicht erreichbar [nicht lesbar]. Neck/Tail-Segmente: Bedrock-Datei hat 1 Hals-Knochen und keine Schwanzknochen. Animation muss deshalb nach Referenzbildern eigener Entwurf werden (Flügel zwei Segmente, Hals folgt einer Bahn-Historie).
Todesbild laut Wiki: 10 s, Modell wird zerfetzt, löst sich in Lichtstrahlen auf (Textur `dragon_exploding.png` vorhanden).

## 4. Vanilla-Texturen für Effekte [getestet, in `pipeline/download_textures.sh` aufgenommen]
`particle/explosion_0..15` (32×32, Graustufen mit Alpha: die Original-Explosionsfolge), `particle/flash`, `particle/generic_0..7` (8×8), `particle/big_smoke_0..11` (16×16 RGBA), `particle/spark_0`, `particle/flame`, `entity/enderdragon/dragon|dragon_eyes|dragon_exploding|dragon_fireball`, `entity/end_crystal/end_crystal_beam` (16×256), `gui/sprites/hud/hotbar` (182×22) und `hotbar_selection` (24×23). Nicht vorhanden: `particle/poof`, `smoke`, `explosion` (404).
Nutzung wie bisher unter den Mojang-Richtlinien für Fan-Videos.

## 5. Zusatz-Assets
* **Kenney** (CC0, "Attribution is not required"): Smoke Particles 70 Sprites, Particle Pack 80 Sprites (512 px), Sci-Fi Sounds 70 OGG. Seiten waren für mich teils per Browser-Schutz gesperrt (403); Download-Link nur im Browser. [gelesen über Dritte/Agent]
* **SFX CC0** (Freesound, Login zum Download): "Experimental_Explosion_8" (SignatureSoundsOrg, 6,2 s), "Explosion 2.wav" (Deganoth, 7,8 s), "Astronomical Explosion" (SamsterBirdies, 12,3 s): jeweils auf der Seite als CC0 bestätigt. BigSoundBank: "Royalty-Free Sound License (CC0-like)".
* OpenGameArt-Suchseiten und itch.io blockten automatische Abrufe (403): nicht bewertet.

## 6. Software
| Tool | Lizenz / Preis (belegt) | Nutzen für uns |
|---|---|---|
| **Blockbench** | Quellcode GPL-3.0, "All assets created with Blockbench ... are your own!"; Export glTF/DAE mit Hierarchie und Animationen, OBJ ohne Animationen | Modelle/Animationen vorbereiten; Export automatisieren nicht belegt |
| **Mine-imator** | 3D-Movie-Maker für Minecraft, Windows/Mac/Linux, ">10 Millionen Downloads" (README); keine Lizenzdatei im Repo gefunden, mineimator.com nicht lesbar (503) | Desktop-GUI, kein Headless-Weg belegt |
| **Replay Mod** | GPL-3.0, Fabric ab 1.14, Ausgabe MP4/WEBM/MKV/PNG-/EXR-Folge, Kamerapfade mit Keyframes | echtes Minecraft-Rendering, aber braucht Minecraft-Client (nicht headless) |
| **prismarine-viewer** | MIT, dokumentierter Headless-Modus (schreibt MP4), rendert Welten, nicht beliebige Mobs | Welt-Hintergrund möglich |
| deepslate / skinview3d | MIT, nur Browser/WebGL | Strukturen bzw. Spieler-Skins, keine Mobs |
| **Rive** | MIT-Runtime; Free: unbegrenzte lokale CLI-Builds, 50 Publish/Monat, Splash; Cadet 9 $/Monat | Figuren-Rigging, CLI lokal |
| **Stick Nodes** | nur mobil; Pro: einmalig, MP4-Export | schnelle Handanimation, nicht automatisierbar |
| **Spine** | Essential 69 $, Professional 379 $ (Preisseite) | Bone-Animation, kostenpflichtig |
| Synfig, Pencil2D, Krita, OpenToonz | frei/Open Source | Handanimation, Automatisierung nicht belegt |
| **GSAP** | seit 30.04.2025 "No Charge" für alle (auch kommerziell); Timeline per `totalTime(t)` auf jede Zeit setzbar | passt zu unserem frameweisen Rendern (`draw(t)`), falls wir Easing-Timelines wollen |
| Matter.js | MIT; Physik ist zustandsbehaftet (kein Seek, von t=0 simulieren) | Ragdoll möglich, aber deterministisch vorberechnen |
| lottie-web | MIT; `goToAndStop` frameweise | nur für vorgebaute Animationen |

**Empfehlung:** In unserer Pipeline bleiben (Skript, Stimme, Ton und Bild aus einer `timeline.json`, jedes Bild eine reine Funktion von `t`). Ausbau in dieser Reihenfolge: (1) Drachen-Boxmodell mit `dragon.png` und Flügel-/Hals-Gelenken, (2) Partikel aus `explosion_0..15`, `flash`, `big_smoke` mit Weißblitz und Screen-Shake, (3) Parallax-Hintergründe pro Biom, (4) sich drehende/schwebende Items, Hotbar mit Auswahl-Kopplung, Timer mit Tempo-Rampen, (5) Tod-Grade (Entsättigung, dünnere Linie, Timer einfrieren), (6) Musik-Filter und Bild-Filter am Ende per ffmpeg.
Squash/Stretch und Smear-Frames sind im Wikipedia-Eintrag belegt (Smear: verzerrtes Zwischenbild über 1–2 Frames, Tex Avery/Chuck Jones); Zahlen für Hit-Stop, Shake und Comic-Explosionen (Frames) fanden sich in lesbaren Quellen nicht: sie werden nach den Referenz-Frames eingestellt.
