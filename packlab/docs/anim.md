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
| Player-Kill mit Mace | `macekill` (kurz, durchsichtig), `macesmash` (Anlauf, Salto, Schlag von oben) |
| Neu | `intro`, `totemsave`, `chestloot`, `levelup` (durchsichtig), `creepercut` (durchsichtiger Übergang, Schnitt bei 1,5 s), `shortfilm` (39 s) |
| Nachgemacht | `playerkill`, `map`, `crafting`, `plan`, `armorset`, `server`, `enchant`, `launcher`, `itemwall`, `book`, `wings`, `tridentdeath`, `rec`, `xxl`, `board`, `panel`, `hotbar` |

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

**Töne:** `id` ist ein Ton aus dem Spiel (`random.levelup`, `note.harp` …), `syn` ein gerechneter: `whoosh`, `rise`, `boom`, `hit`, `shine`, `tick`, `sub`, `night` (leise Nacht mit Wind und Grillen, damit Pausen nicht tot klingen). Musik liefert Mojang nicht mit. Melodien entstehen aus Notenblock-Tönen: `pitch: 2 ** (halbtöne / 12)`.

## Prüfen, bevor es fertig ist

1. Schlüsselbilder klein ansehen (`--at … --size 640x360 --samples 4`): vor dem Treffer, im Treffer, kurz danach, Ende.
2. Klein als Film (`--film --size 640x360 --samples 3`), Ablauf und Ton prüfen.
3. Erst dann in voller Größe rechnen. Eine Sekunde in 1920×1080 kostet auf vier CPU-Kernen etwa ein bis drei Minuten.

Schnelle Bewegungen brauchen mindestens 12 `samples`, starke Unschärfe im Hintergrund bis zu 48. Der Knopf „Video speichern“ auf der HTML-Seite nimmt in Echtzeit auf. Die Bildrate hängt dort vom Gerät ab, das genaue Ergebnis kommt aus `--film`.
