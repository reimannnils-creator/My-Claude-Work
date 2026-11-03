# Super Joh Bros – Schnittstellen (Vertrag zwischen den Modulen)

Eigenes, originales Jump'n'Run. **Kein Nachbau eines bestehenden Spiels**: keine bekannten
Figuren, keine bekannten Melodien, keine nachgebauten Original-Level, kein nachgeahmter Look.
Genre-typische Mechaniken (laufen, springen, Gegner zertreten, Kisten, Power-ups, Röhren,
Zielfahne, Burgen mit Boss) sind erlaubt – alles Inhaltliche ist neu erfunden.

## Technik
- Am Ende EINE Offline-HTML-Datei (`super-joh-bros-offline.html`), erzeugt von `build.py`,
  das `src/*.js` in fester Reihenfolge zusammenfügt:
  `sprites.js → audio.js → levels.js → engine.js → enemies.js → main.js`
- Jede Datei: reines JavaScript, `'use strict'`, eine IIFE, hängt ihre API an das globale
  Objekt `window.SJB` (`window.SJB = window.SJB || {}`).
- **Verboten** in allen Dateien: URLs/Links (auch in Kommentaren – kein `http`), `fetch`,
  XHR, WebSocket, externe Dateien, Bibliotheken, kopierter Fremdcode, Lizenztexte,
  das Wort „Copyright“.
- Kommentare und Texte im Spiel auf Deutsch.
- Keine Objekte pro Frame unnötig neu anlegen.

## Einheiten
- Kachel = 16×16 Pixel. Welt-Koordinaten in Pixeln, y wächst nach **unten**.
- Sichtbare Höhe: 15 Kacheln (240 px). Breite je nach Bildschirm.

---------------------------------------------------------------------------------------
## 1. sprites.js  →  `SJB.buildSprites()`

Gibt zurück: `{ canvas, frames }`
- `canvas`: ein `HTMLCanvasElement` (Atlas), max. 1024×1024, transparent wo leer.
- `frames`: Objekt `name → { x, y, w, h }` (Pixel im Atlas). Zwischen Frames 1 px Abstand
  (gegen Ausfransen).
- Alle Grafiken per Code gemalt (Pixel-Art über Pixel-Arrays/Paletten, `fillRect`).
  Alle Figuren schauen **nach rechts**; Spiegelung macht die Engine.
- Ursprung jedes Frames: oben links. Füße stehen auf der Unterkante.

### Spieler „Joh“ (originale Figur)
Ein fröhliches Kind mit **orangefarbener Strickmütze mit Bommel**, **grüner Jacke**,
blauer Hose, großen weißen Turnschuhen, runder Nase, Sommersprossen. Kein Schnurrbart,
keine Latzhose, keine rote Mütze.
- Klein 16×16: `joh_s_stand, joh_s_run1, joh_s_run2, joh_s_run3, joh_s_jump, joh_s_skid,
  joh_s_dead, joh_s_climb1, joh_s_climb2, joh_s_swim1, joh_s_swim2`
- Groß 16×32: `joh_b_stand, joh_b_run1, joh_b_run2, joh_b_run3, joh_b_jump, joh_b_skid,
  joh_b_duck, joh_b_climb1, joh_b_climb2, joh_b_swim1, joh_b_swim2, joh_b_throw`
- Feuer-Joh 16×32 (weiße Jacke, rote Mütze-Streifen o. ä. Farbwechsel): gleiche Namen mit
  `joh_f_…` statt `joh_b_…`
- Übergang klein→groß: `joh_m_stand` 16×24 (mittelgroß)

### Kacheln 16×16, je Thema
Themen: `wiese, hoehle, himmel, wasser, burg, schnee`. Name: `t_<thema>_<kachel>`.
Kacheln: `ground` (Oberfläche, z. B. Gras), `dirt` (Inneres), `brick`, `block` (hart),
`q1, q2, q3` (animierte Fragekiste – originales Symbol, z. B. Stern statt „?“ erlaubt),
`used` (leere Kiste), `pipe_tl, pipe_tr, pipe_l, pipe_r` (Röhre oben links/rechts, Schaft
links/rechts), `semi` (Plattform, nur von oben begehbar), `bridge`, `cannon_top`,
`cannon_base`, `note` (Sprungfederblock).
Themenunabhängig (`t_…`): `t_lava1, t_lava2` (Oberfläche animiert), `t_lavadeep`,
`t_water_top1, t_water_top2, t_water`, `t_spike`, `t_vine`, `t_vine_top`, `t_pole`,
`t_pole_top` (Kugel), `t_chain`, `t_axe1, t_axe2` (Burg-Schalter zum Bridge-Einsturz – als
**Hebel/Kristall** gestaltet, nicht als Axt), `t_ice` (Eisblock, rutschig), `t_conveyor1..2`.

### Deko (Hintergrund, beliebige Größe, Namen fest)
`d_hill_big` (80×35), `d_hill_small` (48×19), `d_bush1` (32×16), `d_bush3` (64×16),
`d_cloud1` (32×24), `d_cloud3` (64×24), `d_tree` (16×48), `d_fence` (16×16),
`d_castle` (80×80, Burg am Levelende), `d_castle_big` (144×176), `d_flag` (16×16 Fahne
an der Zielstange), `d_castleflag` (16×16), `d_snowman` (16×32), `d_coral` (16×32),
`d_torch1, d_torch2` (16×16), `d_stalactite` (16×32), `d_mushroomtree` (48×48, Pilzbaum)

### Gegenstände 16×16 (sofern nicht anders)
`taler1..taler4` (sich drehende Münze, original: Taler mit „J“-Prägung), `taler_pop1..4`
(kleiner, aus Kisten), `brezel` (Wachstums-Power-up: goldene Brezel mit Augen),
`pepper1, pepper2` (Feuer-Power-up: Peperoni), `star1, star2` (Sternkeks, Unbesiegbarkeit),
`herz` (1-Up: grünes Herz mit Mütze), `fire1..fire4` (8×8 Feuerball des Spielers),
`shard` (8×8 Ziegelstück), `puff1..puff3` (Staubwolke), `sparkle1..3` (8×8 Glitzer),
`num_0..num_9` (4×6 Ziffern für Punkteanzeigen), `num_1up` (16×6 „1UP“),
`checkpoint1, checkpoint2` (16×32 Zwischenfahne), `plat_l, plat_m, plat_r` (16×8
bewegliche Plattform), `spring1, spring2, spring3` (16×16/16×24/16×32 Sprungfeder),
`key` optional.

### Gegner (originale Wesen, alle nach rechts schauend)
- `mopp_w1, mopp_w2` 16×16 (Staubflusen-Wollknäuel mit grimmigen Augen), `mopp_flat` 16×8,
  `mopp_dead` (umgedreht).
- `schnecko_w1, schnecko_w2` 16×24 (Schnecke mit Helm-Haus, grün), `schnecko_shell` 16×16,
  `schnecko_shell2` (Schnecke guckt raus); rot: `rschnecko_w1, rschnecko_w2,
  rschnecko_shell` (dreht an Kanten um).
- `flatter_f1, flatter_f2` 16×16 (fliegender Käfer mit Propeller-Flügeln).
- `stachli_w1, stachli_w2` 16×16 (Igel mit Stacheln, kann nicht zertreten werden).
- `zacki1, zacki2` 16×24 (Schnapp-Blume, wächst aus Röhren).
- `kugel` 16×16 (Kanonen-Geschoss: grimmige Eichel-Kugel).
- `fisch1, fisch2` 16×16 (Unterwasser).
- `glut1, glut2` 16×16 (Lava-Blase, springt aus Lava).
- `wolki1, wolki2` 16×24 (Wolken-Wesen das Stachel-Eier wirft), `ei1, ei2` 16×16.
- `hammer_w1, hammer_w2` 16×24 (Gnom, der Schraubenschlüssel wirft), `wrench1..4` 16×16.
- `boss1, boss2, boss_jump, boss_hurt` 32×32: **Baron Grollhorn** (lila Gehörnter mit Umhang
  und Krone), `boss_fire1, boss_fire2` 24×8 (Feuerstoß).
- `freund` 16×24 (befreiter Glühwurm-Freund „Funki“ am Ende der Burgen),
  `lina1, lina2` 16×32 (Joh's Freundin Lina am Ende des Spiels, mit Pferdeschwanz).
- Bei Unbekanntem: Ersatzframe `missing` (16×16 Magenta-Schachbrett) muss existieren.

### Titel
`logo` (bis 256×96): Schriftzug „SUPER JOH BROS“ in eigener Pixel-Schrift.

---------------------------------------------------------------------------------------
## 2. audio.js  →  `SJB.Audio`

Alles synthetisch per WebAudio (Oszillatoren, Rauschen, Hüllkurven), **eigene Melodien**.
```
SJB.Audio.init()               // beim ersten Tipp/Taste; erzeugt AudioContext (iOS-sicher)
SJB.Audio.music(name)          // startet Musikstück in Schleife, beendet vorheriges
SJB.Audio.stopMusic()
SJB.Audio.sfx(name)            // Effekt sofort abspielen
SJB.Audio.setMuted(bool) / SJB.Audio.isMuted()
SJB.Audio.setMusicVolume(0..1) / SJB.Audio.setSfxVolume(0..1)
SJB.Audio.suspend() / SJB.Audio.resume()   // App-Wechsel
SJB.Audio.setTempo(factor)     // z. B. 1.4 wenn Zeit knapp wird
```
Alle Funktionen dürfen vor `init()` gerufen werden und tun dann nichts (kein Fehler).
Musik: `title, wiese, hoehle, himmel, wasser, burg, schnee, stern` (Unbesiegbarkeit),
`boss`, `ziel` (einmalig, Level geschafft), `burg_ende` (einmalig), `gameover` (einmalig),
`tot` (einmalig, Leben verloren), `finale` (Abspann, Schleife).
SFX: `jump, jump_big, stomp, kick, bump, break, coin, powerup_appear, powerup, shrink,
oneup, fireball, fire_hit, pipe, flag, die, pause, beep (Zeitbonus-Zählen), vine, spring,
boss_hit, boss_die, bridge_fall, checkpoint, splash, cannon, firework, select`.

---------------------------------------------------------------------------------------
## 3. levels.js  →  `SJB.LEVELS` (Array) und `SJB.WORLD_NAMES`

```
SJB.LEVELS = [ {
  id: '1-1', name: 'Grashüpfer-Wiese', theme: 'wiese', music: 'wiese', time: 400,
  bg: '#6fb7ff',                     // Himmelsfarbe
  areas: {
    main: { map: [ '....', ... ],   // gleich lange Zeilen, mind. 15, Zeile 0 = oben
            theme: 'wiese', music: 'wiese', bg: '#6fb7ff' },   // optional überschreiben
    bonus: { map: [...], theme: 'hoehle', music: 'hoehle', bg: '#000000' }
  },
  pipes: [ { area: 'main', col: 57, row: 9, dir: 'down', to: { area: 'bonus', col: 2, row: 2 } },
           { area: 'bonus', col: 13, row: 11, dir: 'right', to: { area: 'main', col: 163, row: 9, out: 'up' } } ],
  // col/row = linke obere Kachel der Röhrenöffnung. dir: in welche Richtung Joh hineingeht.
  // to: Ziel (Kachel, auf der Joh erscheint), out: 'up' = steigt aus Röhre nach oben
} ]
```
### Kachel-Legende (ein Zeichen = eine Kachel)
```
.  leer                         #  Boden (Thema)          X  harter Block
B  Ziegel                       ?  Fragekiste mit Taler   M  Fragekiste mit Power-up
C  Ziegel mit 10 Talern         *  Ziegel mit Sternkeks   H  versteckte Kiste mit 1-Up (unsichtbar)
U  Ziegel mit 1-Up              V  Ziegel mit Ranke        o  Taler (frei schwebend)
[ ]  Röhre oben links/rechts    { }  Röhre Schaft links/rechts
=  halbdurchlässige Plattform   _  Brücke (Burg, stürzt ein beim Boss-Sieg)
~  Wasseroberfläche  w  Wasser   ^  Lava-Oberfläche  v  tiefe Lava
A  Stacheln (verletzen)         I  Eis (rutschig, fest)   N  Notenblock (federnd)
T  Kanone (oben)  t  Kanonen-Sockel                       c  Kette (Deko)
G  Zielstange (Fuß; Stange wächst automatisch 9 Kacheln hoch, Burg steht 4 Kacheln rechts)
Q  Zwischenfahne (Checkpoint)   E  Hebel/Kristall am Ende der Boss-Brücke
L  Lina (Ende Spiel)            F  Funki (Ende Burg)
P  Startpunkt Joh               (alles weitere: Gegner/Objekte)
g  Mopp      k  Schnecko grün    r  Schnecko rot          f  Flatter (fliegt auf und ab)
s  Stachli   z  Zacki (setze z auf das Feld direkt ÜBER der linken Röhrenkachel)
h  Fisch     l  Glut (setze l in die Lava-Oberfläche)     y  Wolki
m  Hammer-Gnom   b  Boss Baron Grollhorn
p  bewegliche Plattform waagrecht (3 Kacheln breit, startet hier)
j  bewegliche Plattform senkrecht      d  Fallplattform   n  Sprungfeder
u  Busch (Deko, Boden darunter)  e  Wolke (Deko)  i  Hügel (Deko)  a  Baum (Deko)
```
Deko-Zeichen und Gegner-Zeichen gelten als leere Luft.
Der Abgrund: einfach keine Bodenkacheln bis unten – Joh fällt aus dem Bild.

---------------------------------------------------------------------------------------
## 4. Engine ↔ Gegner  (engine.js stellt bereit, enemies.js nutzt)
Wird beschrieben, sobald engine.js steht (siehe Kopf von `src/engine.js`).
