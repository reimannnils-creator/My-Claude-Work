# Referenzmaterial: Minecraft Dungeons II

Anschauungsmaterial für das Design von htmldungeons (HUD, Gegner-Archetypen, Biome, Kampfgefühl). **Kein Bestandteil des Spiels.**

Einzelnachweise je Datei (Quelle, Seite, Credit, Rechteklasse, Hashes): [`MANIFEST.md`](MANIFEST.md) und maschinenlesbar `manifest.json`.
Prüfen: `python3 htmldungeons/reference/verify_media.py` (SHA-256, Maße, Dauern; Pillow und ffprobe sind optional).

## Status (2026-10-13)

| Soll | Ist |
|---|---|
| mindestens 40 Bilder/Screenshots (später: „alle guten Bilder“, 10 mehr UI, 10 mehr Ladescreens/Cutscenes) | **290 Bilder** aus 8 Quellen, davon 33 UI, 6 Ladescreens, 20 Cutscenes |
| ca. 20 min Video in 5–30 Clips | **20:58 min in 13 Clips**, davon 17:58 min offizielles Material (12 Clips) und 3:00 min Drittinhalt (1 Clip) |

Umfang: Bilder ca. 66 MB (`images/`), Videos ca. 165 MB (`videos/`), zusammen ca. 230 MB.

## Quellen

| Quelle | Bilder | Videos |
|---|---|---|
| Minecraft Wiki (Nutzer-Uploads: In-Game, Konzeptkunst, Credits-Artwork, Ladescreens, UI) | 235 | – |
| minecraft.net (Artikel „Gameplay Systems“, „Co-op“, Spielseite) | 24 | 4 Showcase-Schleifen (zusammen 24 s) |
| IGN, Einzelbilder aus dem Publisher-Video „Opening Cinematic“ | 11 | – |
| Gematsu (Publisher-Screenshots) | 7 | – |
| Xbox Store (Microsoft-CDN) | 4 | 1 |
| PlayStation Store | 4 | 1 |
| Steam Store | 3 | 2 |
| Nintendo eShop | 2 | – |
| IGN, Publisher-Videos von IGN gehostet | – | 4 |
| IGN, Redaktionsvideo (Drittinhalt) | – | 1 |

Rechteklassen (Spalte `rights_class` im Manifest): `wiki-upload` 235, `official-publisher` 24, `official-store` 13, `official-video-frame` 11, `press-publisher-supplied` 7.

Steam, Xbox, PlayStation, Nintendo und Gematsu verwenden dieselben Publisher-Screenshots und -Trailer. Jedes Motiv bzw. jeder Clip liegt nur einmal vor (Abgleich per Bildähnlichkeit, Hamming-Abstand der 16×16-dHash ≤ 24); das Manifest nennt, wo derselbe Inhalt noch zu finden ist.

## Inhalt

**Bilder** (`images/mdii-img-<Nr>-<kategorie>-<motiv>.jpg`, Nr. 01–40 zweistellig, ab 041 dreistellig):

| Kategorie | Anzahl | Beispiel-Nummern |
|---|---|---|
| `ingame` – Spielszenen aller Gebiete | 82 | verteilt (Dateinamen) |
| `gebiet` – Gebiete (Sift, Dörfer, Canyon, Deep Dark, Frozen Highlands …) | 55 | 21–28 u. a. |
| `design` – Konzeptkunst, Credits-Artwork, Key Art, Tutorial-Montagen | 38 | 088–125 |
| `gegner` – Gegner und Bosse (mit Boss-Lebensleiste) | 35 | 29–33 u. a. |
| `ui` – Inventar, Blacksmith, Verzauberung, Quest-Log, Karte, Lobby, Party, Schnellmenü, HUD, Schwierigkeit, DLC-Screen, Controls | 33 | 01–12, 041–061 |
| `cutscene` – Frames und Screenshots des Opening Cinematic, Reveal-Trailer, Sift-Reveal | 20 | 068–087 |
| `hub` – Brave Haven, Stände von Schmied, Händler, Verzauberer | 9 | 34–36 u. a. |
| `kampf` – Nahkampf, Telegraphen, Schadenszahlen | 8 | 13–20 |
| `ladescreen` – Loading Screens 1–4, SplashScreen, Verzauberer-Ladebild | 6 | 062–067 |
| `coop` – Co-op und Charaktere | 3 | 37–39 |
| `keyart` | 1 | 40 |

Die Kategorie steht im Dateinamen. Zur Einordnung von UI, Ladescreens und Cutscenes siehe [`docs/research/minecraft-dungeons-ii-design.md`](../../docs/research/minecraft-dungeons-ii-design.md).

**Videos** (`videos/mdii-vid-NN-<quelle>-<titel>.mp4`): Announce, Reveal, Gameplay, Launch, Opening Cinematic, Developer Gameplay Overview, Minecraft-Live-Segment „Get Ready“ (6:21), Accolades und vier Showcase-Schleifen der Spielstil-Archetypen.

**Drittinhalt** (`videos/third-party/`): Nr. 13, ein 3-Minuten-Ausschnitt (2:00–5:00) aus IGNs Redaktionsvideo „First 15 Minutes of Minecraft Dungeons 2“. Er zeigt echtes Tutorial-Gameplay mit HUD, Sprung-/Angriffs-Hinweisen und Inventar und bringt die Gesamtdauer über 20 min. Er gehört nicht dem Spiele-Rechteinhaber und liegt in einem eigenen Commit (09941a7), damit er sich ohne Folgen entfernen lässt (dann bleiben 17:58 min offizielles Material).

## Lücken

- **YouTube** sperrt Downloads aus der Cloud-Umgebung per Bot-Prüfung („Sign in to confirm you're not a bot“). Das wurde nicht umgangen. Deshalb fehlen die längsten offiziellen Gameplay-Videos. Empfohlene lokale Ergänzung auf dem eigenen Rechner (mit `yt-dlp`):
  - `Pa2wDvumUoQ`: Minecraft Live „Exploring the Sift in Minecraft Dungeons II“ (10:17)
  - `DE7Z6uIz8Pg`: XBOX ON „Minecraft Dungeons II Exploration Gameplay“ (13:24)

  Beispiel: `yt-dlp -f "bv*[height<=720]+ba" --merge-output-format mp4 "https://www.youtube.com/watch?v=Pa2wDvumUoQ"`
- Einen offiziellen Presskit-Download gibt es nach Suche nicht.
- Die Lizenz der einzelnen Wiki-Datei-Seiten wurde nicht geprüft; Uploader und Spielinhalt-Credit stehen im Manifest.

## Regeln

- Alles Heruntergeladene ist unvertrauenswürdig: erst in leere Arbeitsverzeichnisse außerhalb des Repos laden, mit PIL (`verify`) bzw. `ffprobe` prüfen, dann kopieren und committen (so geschehen).
- Bilder: JPEG, Nr. 01–40 mit Q93 (Breiten über 2560 px verkleinert), ab Nr. 041 mit Q88 und höchstens 2048 px Breite. Videos: H.264 (CRF 29), höchstens 720p und 30 fps, AAC 96 kbps, jede Datei unter 100 MB (GitHub-Limit).
- Neue Dateien nur mit Eintrag im Manifest ablegen und `verify_media.py` laufen lassen.
- Das Repo bleibt privat (am 2026-10-13 ist es privat), solange hier Mojang-/Microsoft-Material liegt. Nichts davon gehört ins Spiel.
- Git LFS wird nicht verwendet. Die Medien belegen ca. 230 MB und machen jeden frischen Klon entsprechend größer; vor einem Merge nach `main` entscheiden, ob LFS oder ein eigenes Medien-Repo besser passt.
