# Referenzmaterial: Minecraft Dungeons II

Anschauungsmaterial für das Design von htmldungeons (HUD, Gegner-Archetypen, Biome, Kampfgefühl). **Kein Bestandteil des Spiels.**

## Status (2026-10-13)

| Soll | Ist |
|---|---|
| 40 Bilder/Screenshots | **0** |
| ca. 20 min Video in 5–30 Clips | **0 min / 0 Clips** |

Es wurde nichts geladen. Die Cloud-Umgebung blockiert per Egress-Policy alle dafür nötigen Hosts (Shell: HTTP 403 beim Verbindungsaufbau, WebFetch: DNS-Fehler); nur GitHub, PyPI und npm sind erreichbar. Es gibt bewusst keine Platzhalter- oder Ersatzdateien.

## Voraussetzung: Netzwerkzugriff freischalten

In den Umgebungseinstellungen (Cloud-Umgebungs-Menü in der Titelleiste der Session → Edit → Network access, siehe https://code.claude.com/docs/en/cloud-environments#network-access) entweder ein breiteres Level wählen oder unter „Allowed domains“ ergänzen:

| Zweck | Hosts |
|---|---|
| Steam-Store: Screenshots und Trailer-MP4 (Store-API `appdetails?appids=1912410`) | `store.steampowered.com`, Steam-CDN `*.steamstatic.com` (Hostnamen können variieren) |
| Offizielle Seiten | `www.minecraft.net`, `news.xbox.com`, `www.xbox.com`, `store-images.s-microsoft.com`, `www.playstation.com`, `www.nintendo.com` |
| Wiki/Metadaten | `minecraft.wiki`, `en.wikipedia.org`, `upload.wikimedia.org` |
| YouTube (nur falls nötig) | `www.youtube.com`, `i.ytimg.com`, `*.googlevideo.com` |
| Review-/Guide-Texte | Hosts aus Abschnitt 14 von `docs/research/minecraft-dungeons-ii.md` |

Welche weiteren CDN-Hosts noch fehlen, zeigt `curl -sS "$HTTPS_PROXY/__agentproxy/status"` unter `recentRelayFailures`.

## Plan

### Bilder (40)
Vorgeschlagene Verteilung, ausgerichtet auf das, was htmldungeons braucht:

| Kategorie | Anzahl |
|---|---|
| Hub Brave Haven, NPCs | 5 |
| Kampf (Nah/Fern, Combos, Sprung/Rolle) | 8 |
| Gebiete/Biome (Honeycomb Fields, Howling Woods, Deep Dark, Rainy Plains, Frozen Highlands, Sift) | 8 |
| Gegner und Bosse | 6 |
| UI/HUD und Menüs (Hotbar, Seelenleiste, Mini-Inventar, Effects & Enchantments, Blacksmith/Enchantsmith, Karte) | 7 |
| Co-op, Rifts, Soul Storm | 4 |
| Key Art, Helden/Skins, Pets | 2 |

Quellenreihenfolge nach Rechteklarheit: Steam-Store (Originalauflösung), Xbox-/PlayStation-/Nintendo-Stores, Minecraft.net und Xbox Wire, Presse-Galerien mit Publisher-Material (Gematsu, AOL/IGN). Ein offizielles Presskit wurde nicht gefunden.

### Videos (ca. 20 min, 5–30 Clips)
Offizielle Quellen liefern voraussichtlich nur grob 5–15 min (Ankündigungs-Teaser, Showcase-Trailer 1:48, Gameplay-Trailer vom August, gamescom-Demo ca. 10 min; Schätzung aus Presseberichten). Für die Restzeit gibt es drei Wege, die Entscheidung ist offen:
1. Eigene Aufnahmen (z. B. Game Pass, Xbox Game Bar): rechtlich am einfachsten und exakt auf das Design zugeschnitten.
2. Gameplay-Videos Dritter (Presse, Creator): Urheberrecht liegt bei diesen; ein YouTube-Download widerspricht den YouTube-Nutzungsbedingungen.
3. Weniger als 20 min akzeptieren.

Technik: `ffmpeg`/`ffprobe` sind vorhanden. `yt-dlp` ist nicht installiert (per `pip` möglich); YouTube blockiert Cloud-IPs häufig per Bot-Prüfung. Bevorzugt die Trailer-MP4s des Steam-Stores nehmen.

## Ablage-Regeln
- `images/mdii-img-NN-<thema>.jpg|png`, NN = 01–40, unverändert in Originalauflösung.
- `videos/mdii-vid-NN-<titel>.mp4`, H.264/AAC, höchstens 720p, jede Datei unter 90 MB; Gesamtdauer per `ffprobe` mindestens 20:00.
- `manifest.json` mit je Datei: `file`, `source_url`, `page_url`, `credit` (z. B. „© Mojang Studios / Xbox Game Studios“), `retrieved`, `sha256`, bei Bildern `width`/`height`, bei Videos `duration_s`/`codec`.
- Alles Heruntergeladene ist unvertrauenswürdig: zuerst in ein leeres Arbeitsverzeichnis außerhalb des Repos laden, mit PIL (`verify`) bzw. `ffprobe` prüfen, erst dann kopieren und committen.
- GitHub lehnt Dateien über 100 MB ab und empfiehlt Repos unter 1 GB (Stand meines Wissens). Git LFS hat ein Gratis-Kontingent von 1 GiB; ob LFS genutzt wird, vor dem ersten Binär-Commit entscheiden, weil die Git-Historie nicht schrumpft.
- Das Repo bleibt privat (am 2026-10-13 ist es privat), solange hier Mojang-/Microsoft-Material liegt.
