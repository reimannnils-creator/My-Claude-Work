# Animationen fürs Video

`packlab anim` baut Minecraft-Animationen im YouTube-Stil: Intros, Einblendungen, Übergänge, erklärende Tafeln und ganze Kurzfilme. Jede Animation ist eine kleine JavaScript-Szene mit echten Mojang-Texturen, -Modellen und -Tönen. Daraus wird wahlweise

- **eine HTML-Datei**, die ohne Internet im Browser läuft, mit Textfeldern für eigene Wörter und dem Knopf „Video speichern“,
- **ein MP4 mit Ton**, Bild für Bild gerechnet,
- **ein durchsichtiges MOV** (ProRes 4444) zum Drüberlegen im Schnittprogramm.

```bash
packlab/packlab anim                                             # Liste aller Szenen
packlab/packlab anim alle -o out                                 # eine HTML-Seite mit allen
packlab/packlab anim intro --text "name=Dein Kanal" -o out       # eigene Wörter
packlab/packlab anim intro --film -o out                         # MP4
packlab/packlab anim levelup --film --clear -o out               # durchsichtiges MOV
packlab/packlab anim intro --at 0.5,2.1,4 --size 640x360 --samples 4 -o out   # Einzelbilder zum Prüfen
packlab/packlab anim chestloot --pack MeinPack.mcpack -o out     # Texturen aus dem eigenen Pack
packlab/packlab anim meine-szene.js --film -o out                # eigene Szene
```

Beim ersten Mal lädt `anim` three.js, esbuild und die Schrift für Untertitel über npm in den Cache. Fertige Dateien enthalten Mojangs Texturen und Töne: für eigene Videos in Ordnung, nicht als Textursammlung weitergeben und nicht in ein Repo legen.

## Mitgelieferte Szenen

| Gruppe | Szenen |
|---|---|
| Nachgemacht: ganze Filme | `film1` (30 s, Item-Wand, Ringbuch, Nacht am See, Flügel), `film2` (47 s, Selfie, Item-Wand, Titel, Tafel, Inventar, Hotbar, Flügel) |
| Nachgemacht: Clips | `playerkill`, `map`, `crafting`, `plan`, `armorset`, `server`, `enchant`, `launcher` |
| Nachgemacht: Einstellungen | aus Film 1 `itemwall`, `book`, `tridentdeath`; aus Film 2 `rec`, `growwall`, `xxl`, `board`, `panel`, `hotbar`, `wings` |
| Player-Kill mit Mace | `macekill` (kurz, durchsichtig), `macesmash` (Anlauf, Salto, Schlag von oben) |
| Neu | `intro`, `totemsave`, `chestloot`, `levelup` (durchsichtig), `creepercut` (durchsichtiger Übergang, Schnitt bei 1,5 s), `shortfilm` (39 s) |

Die nachgemachten Szenen folgen ihren Vorlagen auf das Bild genau: Schnitte, Zeiten, Kamera, Licht und Wortlaut sind ausgemessen. Die Figur im Anzug, die Karte, die Bauwerke und die Zeichnungen sind eigene, die Texturen von Mojang. Eine eigene Figur setzt man in `parts/people.js` ein.

## Was den Stil ausmacht

Aus zehn Vorlagen ausgemessen, jedes Bild angesehen:

1. **Schnell rein, kurz halten, schnell raus.** Ein Teil kommt in 0,1 bis 0,25 s an, schießt 8 bis 25 % über das Ziel hinaus und federt zurück. Danach steht es nie ganz still: langsame Fahrt von 3 bis 6 %, leichtes Kippen.
2. **Jeder Treffer hat vier Teile im selben Bild:** Blitz oder heller Rand, Kamerastoß, Ring oder Würfelsplitter, Ton. Der Stoß klingt in 0,2 bis 0,4 s ab.
3. **Ausholen vor jeder Bewegung**, 3 bis 6 Bilder lang, in die Gegenrichtung.
4. **Teile kommen nacheinander**, 0,04 bis 0,12 s versetzt, und der Ton wird dabei höher.
5. **Bewegungsunschärfe** auf allem Schnellen. Figuren im Stop-Motion-Stil wechseln dagegen nur alle 2 bis 3 Bilder die Pose.
6. **Tiefe:** dunkler, weicher Hintergrund, vorne heller Rand am Umriss, ein farbiges Licht von der Seite, unscharfe Ferne.
7. **Gesichter spielen mit:** Augen gehen vor dem Kopf, der Kopf vor dem Körper. Blinzeln beim Drehen. Ein Mund mit wenigen Formen reicht.
8. **Untertitel** Wort für Wort, jedes kommt in 0,1 s mit einem kleinen Sprung. Höchstens sechs Wörter auf einmal.
9. **Abgang:** Zusammenziehen, Zoom oder Kantenbild in 0,15 bis 0,3 s, dann sofort der nächste Clip.

## Eigene Szene

```js
import { Player, Cubes, poses, ring, seg, track, kick, light } from '/pfad/zu/packlab/anim/index.js';
import { kito, E } from '/pfad/zu/packlab/anim/parts/people.js';
import { meadow, NEED } from '/pfad/zu/packlab/anim/parts/meadow.js';

export default {
  title: 'Winken', w: 1920, h: 1080, fps: 30, dur: 3, samples: 12, text: { name: 'Kito' }, img: [], geo: [], blocks: NEED,
  sound: [{ t: 0.6, syn: 'whoosh', dur: .3 }, { t: 1, id: 'random.levelup', vol: .8 }],
  async make({ stage, scene, cam }) {
    const world = meadow(stage, {}), p = new Player(kito(), { eyes: E.kito }), C = new Cubes(100, { unlit: 1 }); scene.add(p, C);
    const stand = { armR: [4, 0, 6, 8], armL: [4, 0, 6, 8] }, wave = { ...stand, armR: [170, 0, -20, 30], mouth: [3, 1.2, .8] };
    return t => {
      p.set(poses(t, [[0, stand], [.6, wave, 'outBack', .2], [2.4, stand, 'inOutCubic', .2]]));
      C.begin(); ring(C, t - 1, [0, .1, 0], { n: 40, to: 3, col: light('#ffd45a', 4), normal: 'y' }); C.end();
      cam.position.set(0, 1.5 + kick(t - 1, 8, .2) * .1, track(t, [[0, 6], [1, 4, 'inOutSine']])); cam.lookAt(0, 1.2, 0);
      world.lights({ at: [0, 1, 0] }); stage.points = [{ pos: [1.5, 2, 2], col: [5, 3, 1.4], k: .4, r: 6 }];
    };
  }
};
```

- **Alles hängt nur von `t` ab.** Kein Zufall ohne festen Startwert (`hash(i, seed)`), kein Merken von Bild zu Bild. Nur so stimmen Vorschau, Video und Unschärfe überein.
- `img`, `geo`, `blocks`, `sound` nennen, was aus Mojangs Dateien gebraucht wird. Fehlt etwas, sagt der Befehl den Namen.
- Winkel in Grad. Figuren schauen zur Kamera (+Z), **ihr linker Arm ist im Bild rechts**. Der erste Winkel hebt Arm und Bein nach vorn (180 = senkrecht hoch), der dritte spreizt ab, der vierte beugt Ellbogen und Knie.
- `clear: true` macht den Hintergrund durchsichtig.

| Baustein | Wofür |
|---|---|
| `seg(t, a, b, ease)` | 0 bis 1 zwischen zwei Zeiten |
| `track(t, [[zeit, wert, ease], …])` | Werte über die Zeit |
| `poses(t, [[zeit, pose, ease, dauer], …])` | Figur von Pose zu Pose |
| `pop`, `spring`, `kick`, `wobble` | Aufspringen, Federn, Stoß, leises Zittern |
| `Player`, `Mob`, `item`, `text3d`, `Blocks` | Figur mit Knien, Ellbogen und Gesicht, Mojangs Mobs, dicke Items, Schrift aus Würfeln, Blöcke |
| `Cubes` mit `fly`, `ring`, `poof` | Splitter, Druckwellen, Rauch |
| `stage.layer(draw)` | flaches Bild über der Szene: Schrift, HUD, Balken |
| `stage.lens`, `stage.post` | Schärfe, Leuchten, Farbsaum, Zoomstoß, Vignette, Abblenden |
| `parts/` | fertige Figuren, Wiese am See, Ziegelwand, Tisch, Papier, Buch, Tafel, Truhe, HUD |

**Töne:** `id` ist ein Ton aus dem Spiel (`random.levelup`, `note.harp` …), `syn` ein gerechneter: `whoosh`, `rise`, `boom`, `hit`, `shine`, `tick`, `sub`, `night` (leise Nacht mit Wind und Grillen, damit Pausen nicht tot klingen). Musik liefert Mojang nicht mit. Melodien entstehen aus Notenblock-Tönen: `pitch: 2 ** (halbtöne / 12)`. Zu laute Stellen regelt der Mischer selbst herunter, die fertige Spur bleibt unter −1 dBFS.

## Mehrere Einstellungen zu einem Film schneiden

Jede Einstellung ist eine eigene Szene und lässt sich allein rechnen und prüfen. `reel` schneidet sie zusammen, samt Tönen:

```js
import { reel } from '/pfad/zu/packlab/anim/index.js'; import wand from './wand.js'; import buch from './buch.js';
export default reel([{ at: 0, scene: wand }, { at: 7.13, scene: buch, from: 0.5 }], { title: 'Mein Film', dur: 16, sound: [{ t: 0, syn: 'night', dur: 16, vol: .6 }] });
```

`at` ist die Filmzeit des Schnitts, `from` die Sekunde, bei der die Szene einsteigt. `shift: [zeit, sekunden, …]` zieht eine Stelle vor (Filmzeit, weich verbunden, negativ = später), ohne die Szene zu ändern. Ein Schnitt auf Bild `k` braucht ein `at` knapp unter `k/30`: 29,27 ergibt Bild 879, 29,262 ergibt 878. Die Bewegungsunschärfe reicht nie über einen Schnitt. Schnitte innerhalb einer Szene stehen in ihrem Feld `cuts`. Die beiden langen Filme liegen als Beispiel in `scenes/film1.js` und `scenes/film2.js`, ihre Einstellungen in `shots/`.

## Eine Vorlage nachmachen

1. **Bilder herausziehen und die Zeiten messen.** Erst die Schnitte, dann jeden Auftritt: Bild davor, erstes Bild, größtes Bild, Ruhelage. Zeiten in Filmzeit aufschreiben und so auch im Code verwenden (`T = t + T0`). Beim Nachschlagen eines Bildes zu `k/30` eine Millisekunde zugeben, sonst liefert das Runden das Bild davor, und der Nachbau läuft ein Bild zu spät.
2. **In den Pixeln der Vorlage bauen.** Lagen auf 1600×900 rechnen und Messwerte direkt eintragen: `curve(T, [zeit, wert, …])` für eine Größe, `homography` aus `parts/film2.js` für schräg stehende Flächen.
3. **Haltung, Kamera und Licht messen, nicht schätzen.** Ein beschriftetes Koordinatennetz über den Ausschnitt der Vorlage legen und die Ecken ablesen. Bei 3D-Szenen Standort, Bildwinkel und Bildmitte so lange anpassen, bis die Ecken eines bekannten Körpers (Tisch, Würfel) aufeinanderliegen, dann erst Lichter setzen. Bei flachen Figuren die Eckpunkte jedes Körperteils zu drei bis fünf Zeiten eintragen und dazwischen gleiten lassen, wie in `parts/duel.js`.
   **Ränder und Formen zuerst in Mojangs Texturen suchen.** Kanten, die auf einem gleichmäßigen Pixelraster liegen, sind fast immer eine Originaltextur (`textures/map`, `textures/ui`, `textures/gui`). Rasterweite messen, Zelle für Zelle mit der Datei vergleichen und nur ergänzen, was dort fehlt.
   **Schwingt eine gerade Kante leicht, läuft eine Welle durch die Lage.** Höhe, Länge und Tempo aus mehreren Bildern bestimmen, herausrechnen und das Bild mitteln: Danach ist die Vorlage scharf genug zum Ablesen. Aufnahmen haben oft ungleiche Bildabstände, deshalb die echten Zeitstempel aus `ffprobe` nehmen, nicht Bildnummer durch Bildrate.
4. **Paarweise vergleichen**, Vorlage links, Nachbau rechts, zur selben Zeit. Erst Lage und Größe, dann Farbe an denselben Stellen messen, zuletzt Unschärfe und Schein.
5. **Den ganzen Film klein rechnen** und als Bildfolge neben die Vorlage legen. Fehler an Schnitten sieht man nur dort. Dabei die Vorlage mit `fps=30:round=up` lesen: Ohne `round=up` zeigt ffmpeg sie bis zu ein halbes Bild zu früh.
6. **Zeitversatz messen statt schätzen.** Jedes eigene Bild mit den Vorlagenbildern von −0,1 bis +0,1 s vergleichen (klein, grau, Helligkeit angeglichen) und je halbe Sekunde den besten Versatz ausgeben. Was mehr als ein halbes Bild abweicht, mit `shift` richten.

| Baustein | Wofür |
|---|---|
| `curve(t, [t0, v0, t1, v1, …])` | gemessene Werte, weich verbunden |
| `stage.layer(draw, { under, gain, w, erase })` | Lage unter oder über der Szene, `gain: 1.35` ergibt reines Weiß, `erase` stanzt ein Loch |
| `shutter` in der Szene | Belichtung in Bildlängen, Zahl oder `t => …`. Beim Fallen etwa .25, beim Aufrollen von Papier fast 0. Im Original messen: Bild scharf rechnen, verwischen, bis es passt, durch das Tempo teilen |
| `stage.post` | `vigA` macht die Vignette rund oder breit, `zoom` zieht radial, `fade: [r, g, b, a]` blendet in eine Farbe, `opacity` blendet aus |
| `mat(…, { rim, bias })`, `stage.rim` | heller Rand am Umriss, je Material abschwächbar; `bias` schiebt gegen Flimmern nach vorn |
| `tex(…, { ink: true })` mit `mat(…, { ink: true })` | feine dunkle Schrift auf hellem Papier: bleibt dunkel, auch wenn sie klein oder schräg im Bild steht |
| `parts/framewall.js` | Wand aus Item-Rahmen, Fahrt daran entlang |
| `mappaper(paint, { inset, tone })` aus `parts/scroll.js` | Kartenpapier: Enden Pixel für Pixel aus `textures/map/map_background`, die Mitte verlängert. Das Bild wird mit derselben Papierform, nur kleiner, ausgeschnitten. Daher kommt der gezackte Innenrand |
| `parts/ringbook.js` | Ringbuch mit gebogenen Seiten |
| `parts/film2.js`, `parts/hotbar.js` | Pixelschrift, Ziegelwand, Federn, Hotbar mit Herzen und Hunger |
| `parts/duel.js` | zwei Angreifer mit Schwert und Dreizack, aus gemessenen Eckpunkten |
| `parts/table.js` | Verzauberungstisch, leuchtender Boden, Spiegelung, Zauberschrift, Lichtkreis |
| `parts/snowland.js` | Schneeland aus der Höhe, aus echten Blocksäulen gemalt |
| `gentleman({ dim })` aus `parts/people.js` | die Figur im Anzug, `dim` dunkelt Schlips und Brosche für Nachtszenen ab |

## Prüfen, bevor es fertig ist

1. Schlüsselbilder klein ansehen (`--at … --size 640x360 --samples 4`): vor dem Treffer, im Treffer, kurz danach, Ende.
2. Klein als Film (`--film --size 640x360 --samples 3`), Ablauf und Ton prüfen.
3. Erst dann in voller Größe rechnen. Eine Sekunde in 1920×1080 kostet auf vier CPU-Kernen etwa ein bis drei Minuten.

Schnelle Bewegungen brauchen mindestens 12 `samples`, starke Unschärfe im Hintergrund bis zu 48. Der Knopf „Video speichern“ auf der HTML-Seite nimmt in Echtzeit auf. Die Bildrate hängt dort vom Gerät ab, das genaue Ergebnis kommt aus `--film`.
