# Referenzmaterial: Minecraft Dungeons II

Anschauungsmaterial für das Design von htmldungeons (HUD, Gegner-Archetypen, Biome, Kampfgefühl). **Kein Bestandteil des Spiels.**

Einzelnachweise je Datei (Quelle, Seite, Credit, Rechteklasse, Hashes): [`MANIFEST.md`](MANIFEST.md) und maschinenlesbar `manifest.json`.
Prüfen: `python3 htmldungeons/reference/verify_media.py` (SHA-256, Maße, Dauern; Pillow und ffprobe sind optional).

## Status (2026-10-13)

| Soll | Ist |
|---|---|
| 40 Bilder/Screenshots | **40**, aus 7 Quellen |
| ca. 20 min Video in 5–30 Clips | **20:58 min in 13 Clips**, davon 17:58 min offizielles Material (12 Clips) und 3:00 min Drittinhalt (1 Clip) |

Umfang: Bilder ca. 16 MB (`images/`), Videos ca. 165 MB (`videos/`).

## Quellen

| Quelle | Bilder | Videos |
|---|---|---|
| minecraft.net (Artikel „Gameplay Systems“, „Co-op“, Spielseite) | 9 | 4 Showcase-Schleifen (zusammen 24 s) |
| Minecraft Wiki (In-Game-Screenshots von Nutzern) | 14 | – |
| Xbox Store (Microsoft-CDN) | 4 | 1 |
| PlayStation Store | 4 | 1 |
| Steam Store | 3 | 2 |
| Gematsu (Publisher-Screenshots) | 4 | – |
| Nintendo eShop | 2 | – |
| IGN, Publisher-Videos von IGN gehostet | – | 4 |
| IGN, Redaktionsvideo (Drittinhalt) | – | 1 |

Steam, Xbox, PlayStation, Nintendo und Gematsu verwenden dieselben Publisher-Screenshots und -Trailer. Jedes Motiv bzw. jeder Clip liegt nur einmal vor; das Manifest nennt, wo derselbe Inhalt noch zu finden ist.

## Inhalt

**Bilder** (`images/mdii-img-NN-<kategorie>-<motiv>.jpg`):

| Nr | Kategorie | Anzahl |
|---|---|---|
| 01–12 | UI/HUD und Menüs: Inventar, Blacksmith, Verzauberung, Quest-Log, Karte, Lobby, Party, Schnellmenü, HUD mit 4-Spieler-Leiste | 12 |
| 13–20 | Kampf: Nahkampf, Telegraphen, Schadenszahlen, Co-op | 8 |
| 21–28 | Gebiete: Sift, Dörfer, Canyon, Deep Dark | 8 |
| 29–33 | Gegner und Bosse mit Boss-Lebensleiste | 5 |
| 34–36 | Hub: Stände von Schmied, Händler, Verzauberer | 3 |
| 37–39 | Co-op und Charaktere | 3 |
| 40 | Key Art | 1 |

**Videos** (`videos/mdii-vid-NN-<quelle>-<titel>.mp4`): Announce, Reveal, Gameplay, Launch, Opening Cinematic, Developer Gameplay Overview, Minecraft-Live-Segment „Get Ready“ (6:21), Accolades und vier Showcase-Schleifen der Spielstil-Archetypen.

**Drittinhalt** (`videos/third-party/`): Nr. 13, ein 3-Minuten-Ausschnitt (2:00–5:00) aus IGNs Redaktionsvideo „First 15 Minutes of Minecraft Dungeons 2“. Er zeigt echtes Tutorial-Gameplay mit HUD, Sprung-/Angriffs-Hinweisen und Inventar und bringt die Gesamtdauer über 20 min. Er gehört nicht dem Spiele-Rechteinhaber und liegt in einem eigenen Commit, damit er sich ohne Folgen entfernen lässt (dann bleiben 17:58 min offizielles Material).

## Lücken

- **YouTube** sperrt Downloads aus der Cloud-Umgebung per Bot-Prüfung („Sign in to confirm you're not a bot“). Das wurde nicht umgangen. Deshalb fehlen die längsten offiziellen Gameplay-Videos. Empfohlene lokale Ergänzung auf dem eigenen Rechner (mit `yt-dlp`):
  - `Pa2wDvumUoQ`: Minecraft Live „Exploring the Sift in Minecraft Dungeons II“ (10:17)
  - `DE7Z6uIz8Pg`: XBOX ON „Minecraft Dungeons II Exploration Gameplay“ (13:24)

  Beispiel: `yt-dlp -f "bv*[height<=720]+ba" --merge-output-format mp4 "https://www.youtube.com/watch?v=Pa2wDvumUoQ"`
- Einen offiziellen Presskit-Download gibt es nach Suche nicht.
- Die Lizenz der einzelnen Wiki-Datei-Seiten wurde nicht geprüft; Uploader und Spielinhalt-Credit stehen im Manifest.

## Regeln

- Alles Heruntergeladene ist unvertrauenswürdig: erst in leere Arbeitsverzeichnisse außerhalb des Repos laden, mit PIL (`verify`) bzw. `ffprobe` prüfen, dann kopieren und committen (so geschehen).
- Bilder: JPEG Q93, Breiten über 2560 px verkleinert. Videos: H.264 (CRF 29), höchstens 720p und 30 fps, AAC 96 kbps, jede Datei unter 100 MB (GitHub-Limit).
- Neue Dateien nur mit Eintrag im Manifest ablegen und `verify_media.py` laufen lassen.
- Das Repo bleibt privat (am 2026-10-13 ist es privat), solange hier Mojang-/Microsoft-Material liegt. Nichts davon gehört ins Spiel.
- Git LFS wird nicht verwendet. Die Medien belegen ca. 181 MB und machen jeden frischen Klon entsprechend größer; vor einem Merge nach `main` entscheiden, ob LFS oder ein eigenes Medien-Repo besser passt.
