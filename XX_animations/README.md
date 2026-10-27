# XX_animations

Animierte YouTube-Shorts (1080×1920, 30 fps, englische Stimme) in zwei Formaten:

| # | Format | Look | Ton |
|---|--------|------|-----|
| 1 | **Math Bites**: Mathe-Probleme und -Kuriositäten rund um π, Infinitesimalrechnung, `0.000…1` & Co. Später auch Mathe × Natur | schwarzer Hintergrund, Neon-Farben **gelb / hellgrün / rot / blau**, nur geometrische Grafiken und ein einfacher gelber Host-Stickman | ruhige, neugierige Erzählstimme + sanfte Glocken-Musik |
| 2 | **Minecraft Stickman**: lustige Sketche mit Stickmans, Minecraft-Blöcke und -Texturen als Requisiten | weißer Stickman mit schwarzem Outline in einer Minecraft-Welt (echte Texturen), Sprechblasen, Item-Tooltips, Scoreboard | Erzähler (`sunny`) + Stickman-Stimme (`honey`), Klötzchen-Soundeffekte, Piano-Loop |

## Fertige Episoden

| Episode | Länge | Idee | Video |
|---------|-------|------|-------|
| [`01_math_zero-point-zero-one`](episodes/01_math_zero-point-zero-one/script.md) | 41,7 s | Ist `0.000…1` (unendlich viele Nullen, dann eine 1) eine Zahl? → nein, sie ist 0. Dazu `0.999… = 1`, Infinitesimale, Teaser auf π in Flüssen | `episodes/01_math_zero-point-zero-one/out/*.mp4` |
| [`02_minecraft_dig-straight-down`](episodes/02_minecraft_dig-straight-down/script.md) | 27,6 s | *Never dig straight down.* Diamanterze (ab dem ersten Frame im Boden sichtbar), Holzspitzhacke, null Drop, Creeper fällt durch den Schacht und baut besser ab als du. Ende: „Follow for more!“ | `episodes/02_minecraft_dig-straight-down/out/*.mp4` |
| [`03_math_pi-in-rivers`](episodes/03_math_pi-in-rivers/script.md) | 51,0 s | **π in Flüssen** (ruhig, ohne Stickman): Sinuosität = Länge ÷ Luftlinie. Beispiele: Kanal 1, Halbkreise π/2, wachsende Mäander bis π bei ω ≈ 105°, Altarm. Fazit: Tendenz, kein Gesetz | `episodes/03_math_pi-in-rivers/out/*.mp4` |
| [`04_math_axioms`](episodes/04_math_axioms/script.md) | 57,9 s | **Axiome** (ruhig, ohne Stickman): Euklid, Peano, Parallelenaxiom → Dreieck 180° vs. Kugel 270° | `episodes/04_math_axioms/out/*.mp4` |
| [`05_minecraft_java-vs-bedrock`](episodes/05_minecraft_java-vs-bedrock/script.md) | 21,1 s | **POV Java vs. POV Bedrock** beim Bridgen: blauer Stickman in Panik, grüner pfeift und fastbridged | `episodes/05_minecraft_java-vs-bedrock/out/*.mp4` |

## So wird eine Episode gebaut

```bash
./make.sh 01_math_zero-point-zero-one            # Audio-Mix + Video  ->  episodes/<ep>/out/<ep>.mp4
./make.sh 02_minecraft_dig-straight-down
./make.sh 02_minecraft_dig-straight-down --stills 5.0,12.0,24.0 --out /tmp/stills   # nur Vorschau-PNGs
```

Pipeline (`pipeline/`):

1. **Stimme**: ElevenLabs über Claude Hub (`invoke_generate_speech`, Modell `eleven_multilingual_v2`). Jede Zeile ist eine eigene Datei in `episodes/<ep>/audio/voice/`, damit die Animation sekundengenau an die echten Sprechlängen hängt.
2. **`audio_lib.py` + `build_audio.py`** (pro Episode): legt Sprachclips und stumme Action-Beats auf eine Timeline (`timeline.json`), erkennt Sprechpausen, definiert alle Animations-Events und synthetisiert Soundeffekte + Musik (reines numpy, keine Samples). Musik **und Effekte** werden unter Sprache abgesenkt, und `build_audio.py` druckt einen **Masking-Check** (lauteste Effekte gegenüber der Stimme pro Sprechzeile, Ziel ≤ −9 dB). Am Ende zweistufige Lautheits-Normalisierung auf −14 LUFS.
3. **`engine.js` + `scene.js`** (pro Episode): Canvas-Animation, jeder Frame ist eine reine Funktion der Zeit. Karaoke-Untertitel snappen an die erkannten Sprechpausen. Der Stickman ist kinematisch (Gelenkwinkel → Pose).
4. **`render.js`**: steppt `scene.html` in Headless-Chromium frameweise durch, pipet in ffmpeg (H.264 + AAC, `+faststart`).

Voraussetzungen: `node` mit `playwright` (Chromium), `ffmpeg`, `python3` mit `numpy`.

### Ruhige Folgen (03, 04)

Gemeinsame Helfer in `pipeline/mathkit.js` (Farben, Überblendung, Farbläufe, Follow-Button). Sprecher `river` mit speed 0.95, größere Pausen (0,6 s) zwischen den Zeilen, leise Glockenmusik (58 bpm), nur wenige Akzent-Sounds, keine Wischer. Kein Host-Stickman.

### Minecraft-Texturen

Die Minecraft-Episoden nutzen die **Original-Texturen** (Blöcke, Items, Creeper-Skin, Schrift) von [mcasset.cloud](https://mcasset.cloud) (Raw-Host `assets.mcasset.cloud`, Version `1.21.11`).

```bash
bash pipeline/download_textures.sh        # lädt nach assets/minecraft/textures/ (Version per MC_VERSION=… änderbar)
python3 pipeline/pack_textures.py episodes/02_minecraft_dig-straight-down   # bettet sie als textures.js ein
```

`assets/` und die erzeugte `textures.js` liegen bewusst **nicht in git** (Eigentum von Mojang), `./make.sh` holt sie bei Bedarf selbst. Verwendung in Videos gemäß den Mojang-Richtlinien für Fan-Inhalte.

## Style-Guide

**Math Bites**
- Hintergrund `#000`. Farben: gelb `#FFD60A` (Hauptobjekte), hellgrün `#7CFF6B` (Ergebnisse / „richtig“), rot `#FF3B30` (das Störende, das Problem), blau `#3EA6FF` (Achsen, Kurven, Struktur). Reserviert: ultramarin `#7B6BFF` als fünfter Akzent. *(„uralt“ im Briefing war mehrdeutig, ich habe es als zusätzliche Akzentfarbe gelesen.)*
- Glow auf allem, was neu erscheint; Zahlen in `DejaVu Sans Mono Bold`.
- Dramaturgie: Frage im ersten Frame → Aha-Moment nach ~6 s → neuer Twist alle 6–9 s → Teaser/Follow am Ende.
- Host: einfacher gelber Stickman unten links, reagiert (denkt, zuckt mit den Schultern, jubelt).

**Minecraft Stickman**
- 1 Block = 120 px, Stickman = 2 Blöcke hoch (wie der Spieler). Weiß + schwarzer Outline, damit er auf jedem Block lesbar bleibt.
- Stickman-Zeilen als **Sprechblasen**, Erzähler als **Karaoke-Untertitel**. Item-Tooltips, Scoreboard und Buttons in der Minecraft-Bitmap-Schrift.
- Sketch-Aufbau: Regel/Hook → Selbstüberschätzung → Fund → Fehler → Pointe mit Sound-Gag → Score → Follow.

- Kein Wasserzeichen und kein Tag im Bild. Die Diamanterze liegen von Anfang an unverändert im Boden (kein Blitz, kein Texturwechsel, nichts taucht später auf).

**Mathe-Ton**: bewusst ohne Rausch-Effekte (keine Noise-Whooshes). Nur tonale Klänge (Ticks, Pops, Glocken), damit die Stimme klar bleibt; Tick-Fluten werden auf ≥ 90 ms Abstand ausgedünnt.

**Beide**: Shorts-Safe-Zone beachten. Oben ~250 px und unten ~330 px bleiben frei von wichtigem Inhalt (YouTube-Overlays), Untertitel liegen bei y≈1110–1420.

## Ideen-Backlog

**Math Bites** (jede Folge: eine Frage, ein Aha, ≤ 45 s)
- Buffons Nadel: Zweige, die auf Dielen fallen, liefern π (Mathe × Natur, Fortsetzung von „π in Flüssen“)
- Weitere Axiom-Folgen: Auswahlaxiom (Banach-Tarski), Axiom der Vollständigkeit der reellen Zahlen
- Achilles & Schildkröte (Zenon): unendlich viele Schritte, endliche Zeit
- Hilberts Hotel: voll, und trotzdem passt ein Gast rein
- Die Küstenlinie ist unendlich lang (Koch-Schneeflocke: endliche Fläche, unendlicher Umfang)
- 1 + 1/4 + 1/9 + … = π²/6 (Basler Problem) mit Quadraten, die ein Rechteck füllen
- Archimedes quetscht π zwischen zwei Vielecken
- Fibonacci & Goldener Winkel in Sonnenblumen und Tannenzapfen
- Leibniz vs. Newton: wer hat die Infinitesimalen erfunden?
- Warum ist 1/0 nicht unendlich?

**Minecraft Stickman**
- Part 2: Rache des Creepers (der Stickman respawnt mit Eisenspitzhacke)
- Bett im Nether benutzen
- Der Dorfbewohner-Handel, bei dem der Stickman immer verliert
- Enderman-Blickduell
- TNT als Kissen
- Wassereimer-Clutch, der nicht klappt
- Boot an Land fahren
- Weitere Java-vs-Bedrock-POVs: Bett im Nether, Clutch mit Wassereimer, Elytra-Landung
