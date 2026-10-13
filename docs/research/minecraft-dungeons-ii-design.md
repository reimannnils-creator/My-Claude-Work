# Minecraft Dungeons II – Design, UI, Ladescreens, Cutscenes, Musik

Stand: 2026-10-13. Ergänzung zu [`minecraft-dungeons-ii.md`](minecraft-dungeons-ii.md) (Fakten, Reviews, Guides) und zum Wiki-Korpus in [`dungeons-ii/`](dungeons-ii/README.md).
Bildverweise („Bild 062“ usw.) meinen die Dateien in [`htmldungeons/reference/images/`](../../htmldungeons/reference/images/); Einzelnachweise je Bild stehen in [`MANIFEST.md`](../../htmldungeons/reference/MANIFEST.md).

> **Quellenlage, ehrlich vorweg.** Ein Entwicklerinterview oder „Art of“-Buch zu Dungeons II mit Aussagen zu UI, Ladescreens oder Cutscenes habe ich nicht gefunden (zwei Websuchen am 2026-10-13 lieferten nur Material zum ersten Spiel von 2020). Die Aussagen unten stützen sich auf (a) offizielle Artikel von minecraft.net und Xbox Wire, (b) Hands-on-Previews, (c) das Minecraft Wiki (Freiwillige, CC BY-NC-SA 3.0) und (d) eigene Sichtung der abgelegten Bilder. Was aus (d) stammt, ist als **„Beobachtung“** markiert und keine Entwickleraussage. Namen von Art Directors für Dungeons II habe ich nicht belegt gefunden und nenne deshalb keinen.
>
> **Zu „Uli“:** Ich habe das als „UI“ gelesen und 21 weitere UI-Bilder abgelegt (Nr. 041–061; zusammen mit Nr. 01–12 jetzt 33 UI-Bilder). Falls eine Person gemeint war: bitte Namen nennen.

## 1. Design-Eckpunkte auf einen Blick

| Aspekt | Befund | Beleg |
|---|---|---|
| Engine | Unreal Engine 5 („now powered by Unreal Engine 5“); der Vorgänger lief ebenfalls auf Unreal | Hands-on-Preview (28.09.2026), vgl. [Epic-Spotlight zum ersten Spiel](https://www.unrealengine.com/spotlights/how-a-small-team-at-mojang-studios-made-minecraft-dungeons-in-unreal-engine) |
| Look | Klassische Blockoptik, „nie besser ausgesehen“ durch Beleuchtung und detailliertere Charaktere; der Sift mit eigenen Farbtönen und Pastell-Anteilen, „bunte neue Optik“ | Hands-on, Xbox Wire „Sift“ |
| Welt | Verbundene Regionen statt Missionsauswahl; **keine Ladescreens** beim Reisen durch Howling Woods, Frozen Highlands, Rainy Plains | Hands-on (a6), minecraft.net „Gameplay Systems“ |
| Schnellreise | Minecart-Stationen und Teleport-Statuen; Respawn-Schreine nahe Dungeon-Eingängen und Boss-Totems; Tod = Rückkehr nach Brave Haven, dann Statue zum letzten Schrein | Hands-on (a6) |
| Instanzen | Höhlen und Ruinen mit zwischen Besuchen wechselndem Layout; Rifts und Dungeons als Abstecher | minecraft.net „Gameplay Systems“, Hands-on |
| UI-Neuerungen | Mini-Inventar per gehaltener D-Pad-Taste (Schnelltausch), Menü „Effects and Enchantments“ als Gesamtliste aller Effekte | gamescom-Preview (a7) |
| Inventar | 12 Slots: 6 Ausrüstung (Nahkampf, Rüstung, Fernkampf), 3 Artefakte, 3 Talismane; Anzeige von Echo Shards, Emeralds, Verzauberungspunkten, Level, Gear-Power | Wiki „Inventory“ und Bild 001 |
| Musik | Peter Hont; Soundtrack-Album, am Release-Tag veröffentlicht, Tageszeit-Varianten je Gebiet (Sunrise/Day/Sunset/Night) | Wiki „Original Game Soundtrack“ |
| Cutscenes | Opening Cinematic (2:12), In-Game-Szenen in Squid Coast und Honeycomb Fields | Wiki „Cinematic“, „Opening Cinematic“ |

## 2. Wer hat es gemacht (soweit belegt)

- **Mojang Studios**, Publisher Xbox Game Studios; Entwicklung mit Double Eleven (siehe Hauptdokument, Abschnitt 1).
- **Laura de Llorens**, Design Director (Xbox Wire, Minecraft-Live-Recap), zugleich Host der Dev-Diaries-Folge „A New Threat Approaching…“ (10.06.2026, mit Carlos Lidon und Kevin Grace).
- **Måns** (Creative Director) und **Marie** (Senior Producer) stellten laut Wiki-Promo-Liste im Bonus-Minecraft-Live am 30.05.2026 den Deep-Dark-Gegner vor.
- **Peter Hont**: Komponist des Game-Soundtracks. **Ben Hudson**: Reveal-Trailer-Score (Album vom 27.07.2026).
- Nachnamen von Måns und Marie sowie weitere Rollen (Art, UI, Cinematics) sind hier nicht belegt.

## 3. Art Direction

### 3.1 Was belegt ist
- Blockästhetik als Markenkern, aber mit moderner Beleuchtung (UE5) und detaillierteren Figuren (Hands-on a6).
- **Zwei Welten, zwei Paletten:** Overworld (gemäßigte Biome, Herbstfarben, Wald, Eis, Regen) und **Sift** als „völlig neue, farbenfrohe Optik“ (Xbox Wire). Der Sift ist laut Xbox Wire die erste neue Minecraft-Dimension seit über 14 Jahren und soll 2027 auch ins Hauptspiel kommen.
- **Sift-Gezeiten** (Flow → Endure → Thrive, dann von vorn) sind Mechanik *und* Stimmungswechsel: Thrive = schnellere Seelen-Regeneration und Artefakt-Cooldowns, Endure = stärkere Mobs und keine passive Seelen-Regeneration, Flow = wie die Overworld ([Wiki „Sift Tides“](https://minecraft.wiki/w/Dungeons_II:Sift_Tides)).
- Musik reagiert auf Tageszeit: je Gebiet vier Fassungen (Sunrise, Day, Sunset, Night), z. B. Brave Haven, Honeycomb Fields, Howling Woods, Little Howl Hamlet; für den Sift drei Fassungen *Thrive/Flow/Endure* („Wild Meadows“) – deckt sich mit den Gezeiten.

### 3.2 Beobachtungen aus den abgelegten Bildern
- **Bild 066 (SplashScreen):** vier Helden von hinten auf einem Felsabsatz, vor ihnen ein kaltes, blaues Schlachtfeld mit Zombies und Skeletten und einem hellen Fokuspunkt. Kontrast: dunkle Silhouetten im Vordergrund, leuchtende Mitte, Bildtiefe durch Nebel und wenige Lichtpartikel.
- **Bild 062 (Loading Screen 1):** Konzeptmalerei einer überwucherten Steinbrücke zwischen riesigen Blockbäumen; warmes Licht auf Brücke und Weg, kühle blaugrüne Kronen, zwei winzige Helden unten im Bild. Die Kamera schaut wie im Spiel schräg von oben.
- **Bild 121 (Tutorial-UI Dungeon):** Vorher/Nachher-Montage eines Dungeon-Eingangs; das Objekt ist weiß umrandet, im aktivierten Zustand glühen Runen und ein Creeper-Gesicht, dazu Kerzen. Die Aufmerksamkeitslenkung läuft über **Glühen und Umriss**, nicht über Pfeile.
- **Bilder 089–102 („Credits artwork“)** und **105–122 (Konzeptkunst: Minecraft-Live-Serie, Portal, Turm, Dorf, Howling Woods, Valorie/Singer):** gemalte Stimmungsbilder; Gebäude und Landschaft sind blockig, aber mit weichen Pinsel-Übergängen und starkem Licht-Dunkel-Kontrast.
- **Bilder 123–125 (Key Art):** der Käufer-Fokus liegt auf dem 4er-Trupp in Bewegung (Sprint/Sprung), nicht auf Statik.

### 3.3 Ableitung für htmldungeons
- Eigene Palette-Paare definieren (z. B. warm/erdig für „Oberwelt“, kühl-neon für das „Andere“); Wechsel über CSS-Variablen bzw. Shader-Uniform.
- Licht als Gestaltungsmittel: Vignette, Lichtkegel, Partikel statt Texturdetail. Das funktioniert auch mit Canvas 2D.
- Tageszeit/Gezeiten als reiner Parameter (Farbton, Musikstem), nicht als separate Assets.

## 4. UI-Design

Referenzbilder: **001–012** (offiziell bzw. Wiki), **041–061** (Wiki-Nutzer-Screenshots), **120–121** (Tutorial-Montagen).

### 4.1 Bildschirme und ihre Funktion

| Bereich | Bilder | Beobachtung / Beleg |
|---|---|---|
| Inventar | 001, 002, 003, 048, 042, 045, 051, 052, 055 | Figur in der Mitte, Ausrüstung oben, Artefakte unten (Wiki: „6 Slots über dem Helden, 3 Artefakt-Slots darunter“), Detailkarte des gewählten Items mit Rarität und Effekten; Gear-Power als Summe (Bild 001: Level 21, Gear-Power 29) |
| Blacksmith | 004, 005, 059, 060 | Upgrade und Re-Roll (Effekt neu würfeln) mit Kosten in Echo Shards |
| Verzauberung | 006, 057, 041 | Auswahl und Vorschau; Verzauberungspunkte (lila Symbol) |
| Quest-Log | 007 | Beschreibung links, Belohnung sichtbar |
| Weltkarte | 008 | Regionen, Quests und entdeckte Orte als Marker |
| Camp-/Hauptmenü | 009, 044 | Play, Join a Party, Heroes, DLC |
| Party/Matchmaking | 010 | Code eingeben oder Matchmaking |
| Schnellmenü | 011 | Radial; laut gamescom-Preview zusätzlich Mini-Inventar per gehaltener D-Pad-Taste |
| HUD | 012 | Vierspieler-Leiste (Herz, Items, Level), Minimap, Quest-Tracker |
| Schwierigkeit | 043 | Auswahl der Schwierigkeitsstufen |
| Steuerung | 056 | Xbox-Controller-Belegung; Wiki nennt außerdem Joy-Con, Pro Controller, PS5, Tastatur/Maus (Windows, Xbox) |
| Kosmetik/Capes | 047, 049 | Claim-Screen für Heldencapes, Mojang-Cape-Ankündigung |

### 4.2 Gestaltungsprinzipien (Beobachtung)
1. **Lesbarkeit zuerst:** große Piktogramme für Slots, Raritätsfarben, wenig Fließtext im Kampf.
2. **Ein Bildschirm, alles Wichtige:** Inventar zeigt Währungen, Level, Gesamt-Gear-Power und die 12 Slots zugleich.
3. **Build-Transparenz:** „Effects and Enchantments“ listet jede Wirkung aller ausgerüsteten Teile an einem Ort (gamescom-Preview), damit Spieler Synergien sehen.
4. **Co-op im HUD:** bis zu vier Leisten gleichzeitig (Bild 012).
5. **Weltgebundene Elemente:** Schmied, Händler und Verzauberer sind Stände im Hub, keine abstrakten Menüs (Bilder 034–036 und 067).

### 4.3 Ableitung für htmldungeons
- DOM/CSS-Overlay für Menüs, Canvas nur für die Welt; Radialmenü und Mini-Inventar als eigene Komponenten.
- Datenmodell: 12 Slots (6/3/3) plus abgeleitete „Gear-Power“; Effekte als Liste, daraus die Übersicht „alle Effekte“ automatisch erzeugen.
- Eigene Piktogramme und Namen (keine Mojang-Assets).

## 5. Ladescreens

Referenzbilder: **062–065** (Loading Screen 1–4), **066** (SplashScreen), **067** (Verzauberungs-Ladebild aus einem Video).

### 5.1 Was belegt ist
- Reisen innerhalb der Regionen geschieht **ohne Ladescreens** (Hands-on a6). Ladebildschirme gehören also zu Spielstart, Instanzwechsel und Dungeon-Betreten.
- Laut [Wiki „Concept art“](https://minecraft.wiki/w/Dungeons_II:Concept_art) werden einige Konzeptzeichnungen **als Ladescreens** im Spiel verwendet; die Wiki-Dateien „Loading Screen 1–4“ zeigen das.
- Die Konzeptkunst ist nach Gebieten gelistet (Frozen Fortress, Rainy Plains, Little Howl Hamlet, Honeycomb Fields, Howling Woods mit Deep-Dark-Eingang, Squid Coast mit Twisted Warden, Frozen Highlands, Woodcutter's Outpost, Brave Haven, Turm des Supreme Evoker, Deep-Dark-Portal; im Sift: Singer's Meadow, Singer's Portal mit Valorie).

### 5.2 Beobachtungen
- **Aufbau (Bild 062):** Vollbild-Malerei im Spiel-Blickwinkel, unten rechts das Wort „LOADING.“ (Pixelschrift) mit Creeper-Piktogramm; unten links eine dünne Zierrahmen-Linie mit Eckornament. Keine Balken, keine Prozentzahl.
- **Bild 067** zeigt ein Ladebild mit dem Enchantsmith-Stand (violette Banner mit Spiralmotiv, Bücherregal, Held vor dem Verkäufer); Bildqualität niedrig, da aus einem Video entnommen.
- **Bild 066 (SplashScreen)** ist ein Titel-/Einstiegsmotiv (Vierertrupp, Sift-Blau).
- Mehrere Loading-Screen-Motive entsprechen Konzeptbildern ohne Overlay (z. B. Howling Woods, im Manifest vermerkt).

### 5.3 Ableitung für htmldungeons
- Ladebild = gemaltes Gebietsmotiv + schlichter Text + kleines Maskottchen-Icon. Eine Reihe von 4–8 eigenen Bildern genügt; zufällige Auswahl je Region.
- Da Regionswechsel nahtlos sein sollen: Chunk-Streaming im Hintergrund, Ladebild nur für Dungeons/Instanzen und Erststart.
- Ladezeit nutzen für Tipps (kurze Textzeile), das Original zeigt in den abgelegten Bildern keine.

## 6. Cutscenes und Trailer-Dramaturgie

Referenzbilder: **068–078** (Frames aus dem Opening-Cinematic-Video), **079–087** (Wiki-Screenshots: Ravager-Szene, Valorie, Opening Cinematic, Reveal-Trailer, animierter Sift-Reveal). Video: `mdii-vid-*` Opening Cinematic im Ordner `videos/`.

### 6.1 Inventar der Cutscenes (laut Wiki „Cinematic“)

| Ort | Inhalt |
|---|---|
| Squid Coast | Opening Cinematic: drei Illager finden ein Portal, Aufstieg des High Council |
| Squid Coast | Ein Held sieht einen brennenden Händlerstand; Illager greifen ein Ferkel an |
| Squid Coast | Dorfbewohner und Held fahren per Boot nach Brave Haven |
| Honeycomb Fields | Grand Illusioner und Prime Enchanter treten aus einem Riss; der Enchanter will angreifen, wird vom Illusioner gestoppt; beide verschwinden |

Der **Grand Illusioner** tritt außerhalb von Cutscenes nicht im Spiel auf; im Spielcode liegen laut Wiki ungenutzte Boss-Assets für ihn ([Unused features](https://minecraft.wiki/w/Dungeons_II:Unused_features)).

### 6.2 Opening Cinematic (2:12/2:13, erschien am 21.09.2026 auf YouTube, läuft beim ersten Start)
Ablauf nach Wiki-Zusammenfassung:
1. **Friedenszeit:** Valorie bringt eine Kiste Karotten durch Squid Coast, Erzähler beschreibt Frieden und Wohlstand; ein Ferkel gibt ihr ein Schwert.
2. **Rückblende:** Ein Enchanter, ein Illusioner und ein Evoker finden ein Portal in den Sift. Dort will ein Echo-Golem seine Seelenkraft „allem Leben“ schenken.
3. **Verrat:** Die Illager werden gierig, verwandeln sich mit Seelenkraft in **Prime Enchanter, Grand Illusioner und Supreme Evoker** und gründen den Illager High Council.
4. **Eskalation:** Armee verderbter Kreaturen, koordinierte Angriffe durch Dimensionsrisse; der Erzähler sagt den Untergang voraus, wenn sich kein Held erhebt.
5. **Schluss:** Kamera zurück zu Valorie, die aufsteht und zu einer brennenden Ruine geht.

Die Frames 068–078 (aus dem Publisher-Video) bestätigen die Bausteine: Illager am Rift-Portal (068), der Council (069), Kristall-Totem (070), Rift-Kämpfe (071–073), Anführer vor einem Heer (074–075), brennendes Dorf (076), Explosion (077), Valorie im Wald (078).

### 6.3 Trailer- und Marketing-Dramaturgie (Wiki „Promotional content“ / „Cinematic“)
- **Rätselkampagne (ARG) 2026:** kryptische Videos („TJG KIF RDE LSRD“ am 13.03., „BGUQJ MTVU VKORZY“ am 20.05.), Notenfolgen auf Noteblocks, die das Portal im Launcher öffnen, „JUNE7“ in Glitch-Runen. Das Wiki führt dazu eine eigene Seite (141 KB im Korpus, Datei 13).
- **Announce Trailer** 21.03.2026, **Reveal Trailer** (Score: Ben Hudson), **Launch Trailer** zum Release mit den Eckpunkten „Sift, Couch/Online/Mixed-Co-op, Matchmaking“.
- Humor-Kurzclips (z. B. „Stop the Foul Fowl“, Harvest-Fest-Huhn, das vom Grand Illusioner zum „Twisted Chicken“ wird) für Social Media.
- Gamescom 2026: Xbox-Auftritt vom 25. bis 30.08. (Köln), Corrupted-Creeper-Cape für Vor-Ort-Besucher.

### 6.4 Gestaltungsprinzipien (Beobachtung)
- **Erzähler + wenige Figuren** statt Dialogszenen; die Geschichte passt in gut zwei Minuten.
- **Ortswiederholung:** Das Dorf aus der Friedenszeit ist dasselbe, das später brennt (Squid Coast als Startgebiet).
- **Cutscenes sind selten und kurz** (vier im Spiel laut Wiki-Liste); alles andere läuft über Quests und Umgebungserzählung.
- **Wiedererkennung:** Valorie ist Identifikationsfigur der Trailer und des Openings (Bilder 078, 081).

### 6.5 Ableitung für htmldungeons
- Intro als Bildsequenz (4–6 Standbilder, Ken-Burns-Effekt, Textzeilen/Erzähler), Skip-Taste, nur beim ersten Start.
- In-Game-Cutscenes als „Kamera-Skript“: Kamera fährt zu Ziel, Figuren laufen Pfad ab, Dialogbox; Spielereingabe gesperrt.
- Kein Video einbetten: spart Speicher und lässt Lokalisierung zu.

## 7. Musik und Audio

- **Komponist:** Peter Hont. **Album:** „Minecraft Dungeons II (Original Game Soundtrack)“, Label Mojang Studios, veröffentlicht 29.09.2026, digital (Spotify, Apple Music, YouTube Music). Laut Wiki-Infobox Laufzeit 10:51:00; laut Fließtext **135 Titel auf Disc 1 und 75 auf Disc 2** (Wiki, Zahlen nicht gegengeprüft; Hauptdokument nennt „200+ Tracks“ aus anderer Quelle).
- **Struktur:** Titel wie „Press Any Key“ (0:17), „Main Menu“, „Camp“, „Brave Haven (Sunrise/Day/Sunset/Night)“, „Wild Meadows (Thrive/Flow/Endure)“, „At the Rifts“, „Song of Healing“, „Sweet Rest“. Das ist ein **Stem-/Zustands-Konzept**: Gebiet × Tageszeit bzw. Gezeit.
- **Main Menu:** Ambient, Klavier durchgehend, oft Violine, nur zwei bis drei Instrumente gleichzeitig, Dur- und Moll-Abschnitte (Wiki; die Wiki-Seite widerspricht sich bei Länge 5:12 vs. 10:13 und beim Urheber – Johan Johnson in der Infobox, Peter Hont im Text).
- **Portal-Melodie:** Das ARG verwendet eine Notenfolge (A E C# D G# G D# B♭) und die Portal-Öffnungssequenz auf acht Noteblocks; die Notenfolge ist damit auch Marken-Audio.
- **Sound-Identifier** (z. B. `sfx_mob_babyZombieIdle`, `…Hurt`, `…Death`) pro Mob zeigen eine konsequente Dreiteilung Idle/Hurt/Death (Wiki-Mobseiten, Datei 09).
- **Sound-Effekt-Packs** wurden im Minecraft-Live-Recap für den Marketplace angekündigt (Minecraft-Live-Recap vom 26.09.2026).
- **Ableitung:** WebAudio mit Stems je Gebiet; Tageszeit/Gezeit blendet Ebenen ein/aus (Crossfade 2–4 s); Mob-Sounds immer als Idle/Hurt/Death-Trio.

## 8. Bildindex für diesen Themenblock

| Nr | Inhalt | Quelle |
|---|---|---|
| 001–012 | UI/HUD und Menüs (Auswahl, siehe oben) | minecraft.net, Gematsu, Xbox, Wiki |
| 041–061 | weitere UI-Screens (Inventare, Schwierigkeit, DLC, Controls, Blacksmith) | Minecraft Wiki |
| 062–065 | Loading Screens 1–4 | Minecraft Wiki |
| 066 | SplashScreen | Minecraft Wiki |
| 067 | Ladebild Verzauberer (Videoframe) | Minecraft Wiki |
| 068–078 | Frames Opening Cinematic | IGN-gehostetes Publisher-Video |
| 079–087 | Cutscene-/Trailer-Screenshots | Minecraft Wiki |
| 088–125 | Design: Credits-Artwork, Konzeptkunst, Key Art, Tutorial-UI | Wiki, Gematsu, minecraft.net |

Rechteklassen je Datei: siehe Manifest. Wiki-Uploads sind Nutzer-Screenshots bzw. von Mojang freigegebene Kunst; das Repo bleibt privat.

## 9. Offene Punkte
- Keine belegte Aussage der Entwickler zur UI-Philosophie oder zum Cutscene-Budget; falls später ein Interview erscheint (Xbox Wire, Minecraft.net, Gamescom-Panels), hier ergänzen.
- Ladescreen-Anzahl im Spiel unbekannt; das Wiki führt vier gesicherte Dateien.
- Die längeren YouTube-Gameplayvideos (siehe `htmldungeons/reference/README.md`) würden HUD und Ladebildschirm im Fluss zeigen; sie fehlen wegen der Bot-Sperre.

## 10. Quellen
- Xbox Wire / minecraft.net-Artikel (abgerufen 2026-10-13): [Gameplay Systems](https://www.minecraft.net/en-us/article/minecraft-dungeons-ii-gameplay-systems), [Minecraft Live Recap, 26.09.2026](https://www.minecraft.net/en-us/article/mclive_sept2026_recap), [Sift-Artikel](https://news.xbox.com/en-us/2026/09/26/minecraft-new-dimension-sift-dungeons-2/), Hands-on-Preview („launches tomorrow“, also 28.09.2026) und gamescom-Preview (30-Minuten-Demo); beide als Volltext abgerufen, die Herkunftsseiten sind im Hauptdokument (Abschnitt 14: Xbox Wire gamescom, Beebom, Press Start) gelistet, die genaue Zuordnung der beiden Texte zu einer URL habe ich nicht festgehalten.
- Minecraft Wiki (CC BY-NC-SA 3.0): [Cinematic](https://minecraft.wiki/w/Dungeons_II:Cinematic), [Opening Cinematic](https://minecraft.wiki/w/Dungeons_II:Opening_Cinematic), [Concept art](https://minecraft.wiki/w/Dungeons_II:Concept_art), [Inventory](https://minecraft.wiki/w/Dungeons_II:Inventory), [Controls](https://minecraft.wiki/w/Dungeons_II:Controls), [Original Game Soundtrack](https://minecraft.wiki/w/Dungeons_II:Original_Game_Soundtrack), [Main Menu (song)](https://minecraft.wiki/w/Dungeons_II:Main_Menu_(song)), [Promotional content](https://minecraft.wiki/w/Dungeons_II:Promotional_content), [Dev Diaries](https://minecraft.wiki/w/Dungeons_II:Dev_Diaries), [Sift Tides](https://minecraft.wiki/w/Dungeons_II:Sift_Tides), [Unused features](https://minecraft.wiki/w/Dungeons_II:Unused_features), [Gamescom 2026](https://minecraft.wiki/w/Dungeons_II:Gamescom_2026).
- Hintergrund zum Vorgänger: [Epic-Spotlight „Minecraft Dungeons in Unreal Engine“](https://www.unrealengine.com/spotlights/how-a-small-team-at-mojang-studios-made-minecraft-dungeons-in-unreal-engine), [Press Start: Interview Måns Olson / Daniel Björkefors (2020)](https://press-start.com.au/features/2020/05/05/taking-minecraft-into-new-genres-an-interview-with-minecraft-dungeons-mans-olson-and-daniel-bjorkefors/) – dort Art Director des ersten Spiels, Tiefenwirkung durch Nebel und kaum sichtbare Ferne bei Draufsicht.
