# Tools, Musik und Effekte für die nächsten Shorts (Recherche 21.11.2026)

Auslöser: die Referenz-Shorts im Alan-Becker-Stil (Stickman 2D auf Minecraft 3D, Hotbar, Timer, Tempo-Rampen, Comic-Explosionen). Die Musik der Referenzen ist nicht bekannt (kein Zugriff auf den Ton, keine Musik-Metadaten).
Lizenzaussagen stammen aus Suchergebnissen; vor dem Einsatz immer die Seite des einzelnen Tracks prüfen.

## Musik (nach Sicherheit sortiert)
| Quelle | Lizenz / Bedingung | Passt für |
|---|---|---|
| YouTube Audio Library (Filter "Attribution not required") | von YouTube selbst als Copyright-sicher geführt; Tracks aus der Shorts-Bibliothek nur für Shorts-Nutzung, nicht für Longform | sicherster Weg auf YouTube |
| Offizielle Minecraft-Musik (Kanal "Minecraft", Spotify-Playlist "Creator Safe Music") | laut Mojang in nichtkommerziellen und in kommerziellen Inhalten erlaubt, die die Usage Guidelines erfüllen; Hinweis "Music courtesy of Mojang Studios", wenn die Plattform kein Tagging bietet; lizenzierte Fremdmusik ist ausgenommen | Minecraft-Gefühl |
| Kevin MacLeod (incompetech.com) | CC BY 4.0: Credit in der Beschreibung im Format der Seite (Titel, Kevin MacLeod (incompetech.com), Lizenzname + Link); Monetarisierung erlaubt | Action, Spannung, Orchester |
| OpenGameArt, CC0 (z. B. Juhani Junkala "5 Chiptunes (Action)", Sudocolon "Actiony chiptune loop", "CC0 - Retro Music") | CC0, kein Credit nötig; pro Track prüfen | Pixel-/Chiptune-Look, nahtlose Loops |
| Pixabay Music | frei nutzbar ohne Credit, aber Content-ID-Ansprüche trotzdem möglich (Lizenztext aufbewahren) | Zusatzquelle |
Hinweis: "No copyright"-Labels auf YouTube sind unzuverlässig.
Klang-Filter (dumpf + Hall, getestet auf der Mischung von Folge 69, danach -14.2 LUFS / -1.5 dBFS):
`ffmpeg -i in.flac -af "highpass=f=60,lowpass=f=2800,aecho=0.8:0.6:60|120:0.25|0.15,acompressor=threshold=-18dB:ratio=3,loudnorm=I=-14:TP=-1.5" out.wav`
(lowpass tiefer = dumpfer, z. B. 1200 Hz für "unter Wasser"/Rückblende; aecho = Raum.)

## Effekte und Sounds
* Rauch-/Explosions-Sprites: Kenney "Smoke Particles" (70 Sprites, CC0) und "Particle Pack" (80 Sprites, 512 px, CC0), kenney.nl; OpenGameArt "Smoke particle assets" (5 Stile: schwarzer Rauch, Explosion, Blitz, weißer Puff).
* Explosions-SFX: OpenGameArt (CC0 "synthesized explosion"), BigSoundBank (CC0), Freesound nur Clips mit CC0 (Lizenz pro Clip prüfen), Pixabay Sound Effects.
* Eigene Töne bleiben tonal (Regel aus EPISODE_GUIDE: kein Rauschen).

## Software
* Blockbench (kostenlos): Modelle und Animationen, Export u. a. als glTF (Haken "Export Animations"), Pivot-Punkte müssen oft von Hand korrigiert werden.
* Mine-imator (kostenlos): Minecraft-Animation, rendert Video, eigenes Keyframe-System (Blockbench-Animationen lassen sich nicht importieren, Modelle schon).
* Unsere Pipeline (Canvas + Playwright + ffmpeg) bleibt der schnellste Weg, weil Skript, Stimme, Ton und Bild aus einer `timeline.json` kommen. Ausbau statt neuer Software:
  1. Enderdrache als Boxmodell mit der Originaltextur (`entity/enderdragon` ist schon in `assets/`), Flügel mit zwei Segmenten, Hals/Schwanz mit Gelenken (wie der Creeper in `mc3d.js`).
  2. Parallax-Hintergründe je Biom (Vordergrund-Stämme, Hänge, Nebel, Wolken) mit der Kamera.
  3. Items, die sich leicht drehen und schweben; Hotbar mit Auswahl-Kopplung; Timer mit Tempo-Rampen.
  4. Partikel aus Sprites (Kenney) und Comic-Explosionen; Screen-Shake, Weißblitz, Entsättigung beim Tod, Schwarzblende.
  5. Bild-Filter am Ende mit ffmpeg (vorhanden: vignette, noise, rgbashift, gblur, tblend, lut3d).
* Die Mojang-Modelldateien (`bedrock-samples` auf GitHub: Geometrie/Animationen) fallen unter das Minecraft-EULA, alle Rechte vorbehalten: nicht in unser Repo kopieren; Boxmaße lieber selbst nachbauen.
* Minecraft-Material in Videos: Fan-Videos und Monetarisierung sind laut Mojang erlaubt, "Minecraft" soll nicht allein der Titel sein; aktuelle Fassung unter minecraft.net/usage-guidelines prüfen.
