# HTML Dungeons – Architektur & Vertrag für Mitwirkende (auch Subagenten)

Dieses Dokument ist **verbindlich**. Es beschreibt Aufbau, Schnittstellen, Dateibesitz, Test- und Git-Regeln.
Sprache im Spiel: **Deutsch**. Kommentare im Code: Deutsch, knapp.

## 1. Harte Regeln

1. **Eine einzige HTML-Datei** als Ergebnis: `htmldungeons/htmldungeons.html` wird von `python3 htmldungeons/build.py` erzeugt.
   Quellen: `src/style.css` + `src/css/*.css` + `src/body.html` + `src/js/*.js` (in Namensreihenfolge, alles in **einer** IIFE).
2. **Keine Bibliotheken**, kein Three.js, keine fremden (auch keine MIT-)Codes, keine Schriftarten-Dateien, keine Bilder-Dateien.
   Alles prozedural: Grafik (WebGL2, eigene Shader), Texturen (prozedural gemalt), Modelle (Mesh-Baukasten), Musik/SFX (WebAudio).
3. **Keine Links/URLs** in der Datei (auch nicht in Kommentaren/Strings): kein `http(s):`, kein `<a>`, kein `href="…"`, kein `fetch`,
   kein `import()`, kein externes `src`, kein CSS-`url()` außer `data:`. `build.py` bricht sonst ab.
4. **Komplett offline**, WebGL2. Spielstände als Textdatei `.spielstand` (70_save.js) – Format nicht brechen.
5. **Urheberrecht**: Spiel ist *ähnlich* zu einem bekannten Dungeon-Crawler, aber **alle Namen, Figuren, Orte, Texte, Designs sind eigen**.
   Keine Markennamen (kein „Minecraft“, „Creeper“, „Enderman“, „Illager“ …), keine nachgebauten Originalfiguren/Logos/Texturen.
6. **Bestehende Schnittstellen nicht brechen** (Signaturen, Registry-Namen, IDs von Leveln/Gegnern/Bossen/Items/Materialien).
   Erweitern ist erlaubt; Umbenennen/Löschen nur, wenn alle Nutzer in *eigenen* Dateien liegen.
7. Ladereihenfolge: Dateien werden alphabetisch zusammengefügt. `function`-Deklarationen sind überall nutzbar (Hoisting),
   `const`/`class` erst **nach** ihrer Datei. Top-Level-Code darf nur auf Dinge aus **früheren** Dateien zugreifen.
   Register (`regMesh`, `regEnemy`, `CUTSCENE.reg`, `UI.reg`, `regDress`, `ENEMY_MODELS[...] = …`) sind in späteren Dateien problemlos.
   **Achtung TDZ:** `regMesh(...)`/`new MB()` auf oberster Ebene nur in Dateien, die **nach `11_mesh.js`** sortiert sind (Nummer ≥ 12);
   `CUTSCENE.reg` nur **nach `50_cutscene.js`**; `UI.reg` nur **nach `60_ui_core.js`**; `regDress`/`AMBIENT_FX` nur **nach `35_dress.js`**.
   In früheren Dateien (z. B. 07_models.js) Meshes nur *innerhalb* von Funktionen registrieren, die zur Laufzeit laufen,
   oder die Registrierungen in eine eigene spätere Datei legen (z. B. `12a_mesh_humanoid.js`).

## 2. Bauen & Testen

```bash
python3 htmldungeons/build.py                      # baut die HTML-Datei, prüft Links und JS-Syntax (node --check)
node htmldungeons/tools/smoke.cjs --quick          # Rauchtest: DB-Konsistenz, Menüs, 2 Level, Gegner, Artefakte, Speichern
node htmldungeons/tools/shot.cjs --out=/pfad/bild.png --steps="level:c1l1;;shot:/pfad/a.png;;hub;;shot:/pfad/b.png"
```

* Die Container-GPU ist **SwiftShader (Software)**: ~1–5 Bilder/s. Für Tests `--q=0` oder `--q=1` und kleine Fenster (Standard 960×540).
  `shot.cjs` überspringt Zwischensequenzen automatisch (`G.noCutscenes = true`); mit `--cut` laufen sie (langsam!).
* Mehrere Agenten teilen sich **4 CPU-Kerne**: Browser-Läufe immer über die Platzvergabe (max. 2 gleichzeitig) starten:
  `htmldungeons/tools/browser.sh node htmldungeons/tools/shot.cjs …` (gilt auch für smoke.cjs). Timeout großzügig (5–10 min).
* Schritte von `shot.cjs`: `hub`, `title`, `level:<id>` (z. B. `level:c3l2`), `rift:<tiefe>`, `wait:<ms>`, `frames:<n>`, `key:<Code>`,
  `shot:<datei>`, `js:<Ausdruck>` (Seitenkontext: `g = window.__game`, `G = g.G`). Beispiel: `js:G.player.x+=4`.
* Screenshots **ansehen** (Read-Werkzeug auf die PNG) und visuell iterieren. Ziel ist Qualität, nicht nur „läuft“.
* `window.__game` enthält: `G, GAME, UI, CUTSCENE, SAVE, LEVEL_BY_ID, LEVELS, riftSpec, DB, ENEMIES, spawnEnemy, genItem, RNG, BIOMES,
  HUD, INPUT, MB, MESHES, MESH_INFO, regMesh, buildMesh, bakeInto, MAT, M4, FX`. Renderer: `G.R`. Zeichenhaken für Tests: `G.drawHooks = [(R) => …]`.

## 3. Grafik-Grundlagen

* Welt: Blockwelt (`05_voxel.js`, `VoxelWorld`), Chunks 16×16, Texturarray (`06_textures.js`). Bleibt die Basis (Boden, Mauern, Klippen).
* **Echte Modelle** (`11_mesh.js`, Mesh-Baukasten `MB`) – darauf baut die Neugestaltung auf. Blöcke nur noch für Gelände;
  Figuren, Requisiten, Pflanzen, Felsen, Gebäude, Waffen = **Meshes**.
* Licht: Sonne + Himmel/Boden-Halbkugel + bis zu 16 Punktlichter (`R.addLight(x,y,z,radius,r,g,b)`), Schattenkarte, HDR, Bloom, ACES.
* Umgebung je Biom (`BIOMES[id].env`): `sunDir, sunCol, skyCol, groundCol, fogCol, fogDen, fogHeight, zenith, horizon, stars, shadowExtent, wind`.

### 3.1 Mesh-Baukasten `MB` (11_mesh.js)

```js
regMesh('auen_eiche1', (m) => {            // ID-Präfix = eigenes Paket! Wird beim ersten Gebrauch gebaut + hochgeladen.
  m.color('#6b4a2b').mat('bark');           // Farbe (sRGB-Hex) [, Leuchten], Material (Name aus MATERIALS oder -1)
  m.cyl(0.3, 0.18, 2.6, 9, { rings: 4, noise: 0.25, seed: 4 });   // Zylinder entlang +Y (r unten, r oben, Höhe, Segmente)
  m.save().t(0, 2.4, 0).ry(0.3).rz(0.6); m.tube([[0,0,0],[0.4,0.6,0],[0.9,0.9,0.2]], (t) => 0.12 * (1 - t) + 0.02, 7); m.restore();
  m.color('#4f8f3a').mat('leaf').wind(0.8); m.save().t(0, 3, 0); m.foliage(1.5, 26, { seed: 7 }); m.restore();
});
```

Zustand: `color(hex, em?)`, `emissive(e)`, `mat(name)`, `wind(0..1)` (Wind-Ausschlag der Vertices), `ao(0..1)`, `uvs(skala)`.
Transformation: `save()/restore()` (sichert auch Farbe/Material/Wind), `t(x,y,z)`, `rx/ry/rz(rad)`, `s(x,y,z)` (negativ erlaubt).
Formen (lokal, Ursprung unten-mittig wo sinnvoll):
`box(w,h,d,{bevel, skipBottom, skipTop, aoBottom})` (bevel = abgerundete Kanten), `cyl(r0,r1,h,seg,{caps,flat,noise,rings,seed,noBottom})`,
`cone(r,h,seg)`, `sphere(r,{seg,rings,noise,seed,flat,hemi,sy})`, `capsule(r,h,seg)`, `torus(R,r,seg,side)` (XZ-Ebene),
`lathe([[r,y],…],seg)` (Drehkörper), `extrude([[x,y],…],tiefe)` (konvex/sternförmig, Tiefe entlang Z), `card(w,h,{bend,windTop})`
(doppelseitige Fläche in XY), `blade(w,h,lean)` (Grashalm), `rock(r,{seed,noise,sy})` (kantiger Fels), `crystal(r,h)`,
`plane(w,d)`, `disc(r,seg)`, `wedge(w,h,d)` (Dach/Keil, First entlang Z), `tube(punkte, r|[r…]|(t)=>r, seg,{caps})`,
`foliage(r, anzahl,{seed,size,sy,wind})` (Blätterbüschel aus Karten), `triFlat(a,b,c,uvA,uvB,uvC)`, `quadFlat(a,b,c,d)`, `v(…)` (Rohvertex).
Nachbearbeitung: `jitter(stärke, seed)` (Farbstreuung je Dreieck), `shadeByHeight(y0,y1,k)` (unten dunkler), `add(andererMB, tint?)`, `bounds()`.
Vertexformat: pos, Normale, UV (Meter·2 Kacheln), Farbe+Leuchten, Material, Wind, AO. Gezeichnet **beidseitig** (kein Culling).
**Budget** (echte GPU ok, aber sparsam): Figur 1–6k Dreiecke gesamt, Requisit 100–2k, Baum 0.5–3k, Boss bis 15k.
Glatte Rundungen über Segmentzahl (8–16), nicht über Millionen Dreiecke.

Materialien (`MAT`, Graustufen-Muster × Modellfarbe; Namen fix): `cloth leather chain plate wood fur bone skin stone leaf scale crystal robe
gold hair bark glow feather slime rune brick thatch moss ice sand metal gem paper rope shingle plank cobble marble dirt snow lava smooth fabric wicker ornate`.

### 3.2 Zeichnen

* Instanzen pro Bild: `R.pushMesh(id, mat4, r=1,g=1,b=1, leuchten=0, blitz=0, alpha=1)` – Tönung multipliziert die Vertexfarben.
  Bequem: `R.pushMeshAt(id, x,y,z, ry=0, skala=1|[x,y,z], r,g,b, leuchten, blitz, alpha, rx, rz)`. Liefert `false`, wenn das Mesh fehlt.
* Statische Deko: `R.createStatic(mb)` → in `world.statics` eintragen (wird gecullt, gibt Schatten). Für Level: **35_dress.js** benutzen.
* Alte Boxen bleiben verfügbar: `R.pushBox(m, r,g,b, em, flash, alpha, mat)`, `R.pushCube(...)` – für Neues bitte Meshes.
* Partikel `R.pushParticle(...)`/`FX.*` (08_particles.js), Bodenmarkierungen `R.pushDecal(x,y,z,r,typ,r,g,b,a,…)`.
* Mesh vorab bauen (Ladebildschirm): `G.R.getMesh(id)`. Mesh neu bauen: `G.R.dropMesh(id)`.

### 3.3 Figuren (Rigs) – 07_models.js

* Teile-Hierarchie: `mkDef([{ n, p, piv, off, s, c, em, m, hide, mesh, ms, mr }, …])`, `mkRig(def)`, `drawRig(R, rig, rootMatrix, opts)`.
  * Box-Teil: `s:[w,h,d]` + `c` + `m` (Material).
  * **Mesh-Teil**: `mesh:'id'` oder `['id1','id2']`, `off` (Versatz am Gelenk), `ms` (Skalierung Zahl|[x,y,z]), `mr` ([rx,ry,rz]),
    `c` = Tönung (Standard weiß = Vertexfarben). `opts.colors[n]` überschreibt die Tönung pro Teil.
  * `def.kind` wählt die Animation (`humanoid, quad, bug, flyer, slime, wraith, golem, dragon` …). Neue Körperbaupläne:
    `ANIMS[kind] = (rig, s) => {...}` (s: `walk, phase, t, atk{kind,p,combo,side}, roll, air, hurt, dead, cast, aim, spin, flags…`).
  * Gelenk-/Teilnamen der Humanoiden sind Vertrag: `root, torso, head, armL, armR, handL, handR, legL, legR, footL, footR`
    (+ Zubehör wie `eyeL eyeR nose hair hairBack beard hood helmet crown cape robe pack padL padR belt chest core`; siehe `humanoidDef`).
    Animationen und Anhänge greifen darüber zu (`handR` Waffe, `handL` Schild/Bogen). Neue Teile dürfen hinzukommen.
* Anhänge: `rig.attach[key] = { bone, boxes:[bx(...)|mx(...)], off, rot, scale, em }`. `mx(meshId, o, ms, rot, c, em)` = Mesh-Anhang.
  Listen aus `bx`/`mx` mit beliebiger Matrix zeichnen: `pushParts(R, liste, mat4, {flash, alpha, emBoost})`.
* **Überschreib-Register** (Daten bleiben unverändert, Modelle werden ersetzt):
  * `ENEMY_MODELS[gegnerId] = () => rigDef` (auch Bosse: Gegner-ID `boss_<bossId>`, z. B. `boss_dornenwaechter`).
  * `NPC_MODELS[schlüssel] = (o) => rigDef` (Dorfbewohner/Begleiter, vom Tier-/NPC-Paket definiert).
  * `WEAPON_MODELS[art] = (col, it?) => [bx|mx, …]` (07c_weapons.js), `ICON_PAINT[art] = (P) => …` (Symbole, 60_ui_core.js).
* Waffenarten (`def.model` der Waffen-Definition): `schwert axt hammer dolche speer sense stab klauen keule faust bogen armbrust langbogen schild fackel`.
  Waffen-Definitionen (Item-Pakete) haben `model` (Art), `col: { metal, wood, acc, glow, em }` und optional `variant: 0..3`.
  `weaponBoxes(art, col)` bekommt in `col` zusätzlich `variant` und `id` (Definitions-ID) – das Waffenmodell-Paket kann damit
  Varianten und Sondermodelle für einzigartige Waffen bauen (`WEAPON_MODELS[art](col)` → Liste aus `bx`/`mx`).
* Rüstungs-Aussehen (`DB.sets[id].look`): `helm{style,col,col2,crest,mat,em,feather,tip}`, `chest{shirt,sleeve,mat,shoulders,cape,robe,plate,belt,glow,pack}`,
  `legs{pants,mat}`, `boots{shoes,mat}`. helm.style ∈ `helm hood hat cap crown horns mask band visor antlers` (+ neue Stile, die das
  Humanoid-Paket dokumentiert und mit Rückfall auf `helm` behandelt). Unbekannte Felder werden ignoriert.

## 4. Spielwelt

* `BIOMES[id]` (30_biomes.js): `palette, env, deco, enemies, elite, ambient, song, tint, id`. Biom-IDs:
  `auen nebelforst glutschlucht frostgipfel moorgrund kristallhoehlen prismawelt aschenzitadelle lager riss`.
  **Biom-Pakete ändern 30_biomes.js nicht**, sondern überschreiben in ihrer eigenen Datei (läuft später), z. B.
  `Object.assign(BIOMES.auen.env, { fogDen: 0.012 })`, `BIOMES.auen.deco = BIOMES.auen.deco.filter((d) => d.k !== 'tree')`.
* Levelgenerator `generateLevel(spec)` (31_levelgen.js) → `L = { W, D, H, rooms, corr, floor, region, isCorr, walk, hmap, lights, fires, props, pools, rng }`.
* **Deko-System** (35_dress.js): `regDress(biomId, (D) => { … })`. Läuft am Ende von `Run.build()`.
  `D.grass({density, colors, h, w, on, tip})`, `D.scatter({ids|fn, on, density, scale, jitter, avoid, reserve, tilt, tint, minWall, maxWall, area, max})`,
  `D.mesh(id,x,y,z,ry,sc,{rx,rz,tint})`, `D.custom(x,z,(mb)=>…)`, Abfragen `D.topAt(x,z)`, `D.kindAt`, `D.groundY`, `D.wallDist[k]`,
  `D.free/ block(x,z,r)`, `D.rng`, `D.q` (Qualitätsfaktor 0.35/0.65/1). Filter `on`: `walk edge open wall wallEdge wallDeep blocked water
  shore lava lavaEdge room corr any` oder Funktion. Deko hat **keine Kollision** → große Objekte nie auf `walk`, außer bewusst am Rand.
* Ambient-Partikel je Biom: `BIOMES[id].ambient = 'name'` + `AMBIENT_FX[name] = (run, player, dt) => { FX.add(…) }` (35_dress.js).
* Umgebungsleben: `spawnWildlife(run)` (falls definiert) wird nach der Deko aufgerufen (Level) – das Lager ruft es selbst auf.
* Requisiten (32_props.js): `Prop`-Unterklassen mit `draw(R)`/`update(dt)`/`interact()`; Gegenstände am Boden `Pickup`.

## 5. Zwischensequenzen (50_cutscene.js)

`CUTSCENE.reg(id, async (C, params) => { … }, { restoreSong })`. Kontext `C`:
Kamera `cam(pos,target,fov)`, `move(pos,target,dur,{fov,ease,roll})`, `path(punkte,ziele,dur,{fov,ease})`, `orbit(center,r,h,a0,a1,dur)`,
`follow(actor,off,lookOff,dur,fov)`, `shake(v)`, `slowmo(s)`; Text `say(wer,text,dur?)`, `sayNoWait`, `title(kicker,name,sub,dur)`,
`letterbox(on)`, `fade(to,dur)`; Ton `music(name)`, `sfx(name,v)`; Schauspieler `actor(def|()=>def,{x,z,y,yaw,scale,weapon,offhand,aura,alpha,fly})`
→ `CineActor` (`walkTo(x,z,speed)`, `face(x,z)`, `faceNow`, `pose({sit|kneel|cheer|wave|point|cast…})`, `act('slash'|…)`),
`hero(o)`, `hidePlayer(h)`, `remove(a)`, `ground(x,z)`, `wait(s)`. Überspringen wirft `CUT_SKIP` – nach jedem `await` gilt die Szene ggf. als abgebrochen.
**Automatische Auslöser (IDs = Vertrag):**
* `intro` – erster Besuch im Lager (neues Spiel). `finale` – nach Level `c8l6`.
* `lv_<levelId>` – vor einem Level (statt `levelIntro`), einmalig (z. B. `lv_c1l1`, Kapitelanfänge `lv_c2l1` …). Alternativ `spec.story`.
* `out_<levelId>` – nach Abschluss eines Levels, einmalig, vor dem Ergebnisbildschirm.
* `hub_<levelId>` – bei Rückkehr ins Lager nach diesem Level, einmalig.
* `boss_<bossId>` – Boss-Auftritt (statt `bossIntro`); params `{ boss, def, run, room }`.
* Allgemein: `levelIntro`, `bossIntro`.
Level-IDs: `c<Kapitel 1-8>l<1-6>` (Boss je `c?l6`), geheime `s1`–`s6`. Boss-IDs: `dornenwaechter spinnerin sandkoloss eisherold moorhexe echofresser prismadrache morvaine`.
Kapitel/Level-Namen: `CHAPTERS`, `LEVELS` (34_campaign.js). Lager heißt **Lichtwacht**, das Land **Aldenmark**.

## 6. Oberfläche (DOM)

* `#ui` enthält alles. Bildschirme: `UI.reg(id, { build(el, data, inst), update?(dt, inst), onKey?, dim, noEsc, close? })`, `UI.open(id, data)`, `UI.close()`, `UI.closeAll()`.
* Gemeinsame Bausteine (60_ui_core.js): `UI.toast(text, art)`, `UI.floatText`, `UI.showTip/hideTip`, `UI.itemTipHTML(it, vergleich)`, `UI.dialog`, `UI.confirm`,
  `itemSlot(it, o)`, `ICON.get(it)` (Datenbild), `menuButtons(el, items)`, `drawPixelLogo(text, scale, o)`.
* CSS: Basis-Thema in `src/style.css` (Variablen `--ink --gold --panel --edge --r0..--r3 --font --fontH`), Bereichsdateien in `src/css/`:
  `20_hud 30_menus 32_title 35_loading 40_inventory 45_shops 50_maps 60_cutscene`. Jedes UI-Paket schreibt nur in seine CSS-Datei.
* Nur System-Schriften (keine Webfonts). Symbole selbst malen (Canvas → `toDataURL`) oder als Inline-SVG.

## 7. Spielsysteme (Kurz)

* Globaler Zustand `G` (15_entity.js): `profile, run, player, mode ('title'|'hub'|'level'), settings, R, cam, camCtl, time, dt, cutscene, uiBlock`.
* Items: `DB.melee/ranged/sets/artifacts/talismans/effects/enchants` mit `regMelee/regRanged/regSet/regArtifact/regTalisman/regEffect/regEnchant`.
  Hooks (`HOOK_NAMES`): `onHit onKill onHurt onRoll onArtifact onPotion onTick onShoot onFinal onJumpAttack onCrit onDodge onLowHp`.
* Gegner: `regEnemy({ id, name, ai, model, … })`, KI `ENEMY_AI[name]`, Bosse `regBoss`, Angriffe `BOSS_ATTACKS`.
* Kampf (41_combat.js): `dealDamage`, `spawnProjectile`, `spawnZone`, `telegraph`, `explode`, `chainLightning`, `meleeSweep`.

## 8. Dateibesitz & Git (für parallele Pakete)

* Jedes Paket arbeitet in **eigenem Git-Worktree** auf eigenem Branch `hd/<paket>` und ändert **nur eigene Dateien** (siehe Auftrag).
  Neue Dateien sind erwünscht (eindeutige Namen mit Paket-Präfix-Nummer, z. B. `37a_kit_auen.js`).
* Fremde Dateien: höchstens **3 einzeilige Hook-Aufrufe** mit `typeof …` -Schutz, jeweils im Abschlussbericht nennen. Sonst Wünsche im Bericht notieren.
* **Nie** `htmldungeons/htmldungeons.html` committen (Build-Ergebnis): vor dem Commit `git checkout -- htmldungeons/htmldungeons.html`.
  Nie `git add -A`/`git add .` – nur eigene Pfade. Nicht pushen, nicht mergen, keine fremden Branches anfassen.
* Commit-Nachricht auf Deutsch, Zeilen am Ende:
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` und `Claude-Session: https://claude.ai/code/session_011udUdXiKj7BJwdfZ1GHKZi`.
* Vor dem Commit: `python3 htmldungeons/build.py` muss OK sein; mindestens ein `shot.cjs`-Lauf ohne Fehler im eigenen Bereich.

## 9. Blockgröße und Umfang (Stand Oktober)

* **Feine Blöcke:** Konstante `VOX = 2` (01_util.js). Die Spiellogik – Level-Gitter `L.*`, Kollision (`groundAt/clearAt/raycast`), `world.get/set`, Koordinaten – bleibt in **Welteinheiten** (1 Einheit = 1 grobe Zelle).
  Nur das Meshen (`buildChunk` in 05_voxel.js) und die Texturkoordinaten (Voxel-Shader: `fract(vWP*VOX)`) arbeiten mit der halben Kantenlänge → 4 Blöcke je Spielerhöhe (≈ 2,06 Einheiten).
* **Kamera/Sichtfeld:** Einstellungen `fov` (45–110°, Standard 72) und `camDist` (Kameraabstand 0,6–2×, Standard 1,2).
* **Umfang bewusst schlank (Zielzahlen):** Effekte 28 (+4 nur einzigartig), Verzauberungen 10, Talismane 10, Artefakte 14, Nahkampfwaffen 24 (8 einzigartig), Fernkampf 10 (3 einzigartig), Rüstungs-Sets 10 (3 einzigartig); Zwischensequenzen: Prolog, Finale, 8 Kapitelanfänge, 7 Kapitelenden, 8 Boss-Auftritte.
* **Untere HUD-Leiste:** Pixel-Darstellung (61_hud.js): Pixel-Schrift 3×5 (`PXF`, `pxLabel`), Pixel-Herz (`pxHeartDraw`), Pixel-Balken (`pxBar`), Symbole (`pxIcon`).
