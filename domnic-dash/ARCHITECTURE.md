# Domnic Dash – Architektur & Schnittstellen (verbindlich für alle Module)

Eigenes, originales 3D-Endless-Runner-Spiel. Spieler = rollende Kugel ("Domnic") mit vielen Kugel-Skins.
**Keine** fremden Marken, Figuren, Namen, Logos, Musik oder Level nachbauen – alles ist eigenständig
(eigene Zonen, eigene Bots, eigener Boss "VEKTOR", eigene Optik). Nur Genre-Mechaniken (3 Spuren,
Springen, Ausweichen, Sammeln, Dash, Homing-Angriff, Boss-QTE, Missionen, Shop) sind Vorbild.

Ziel: PC (Browser oder Desktop-Wrapper), **komplett offline** (eine einzelne HTML-Datei, alles inline,
keine CDNs, keine externen Assets). Steuerung: Tastatur, Maus-Wischen, Touch-Wischen (Touch-PCs), Gamepad.
Grafik: "perfekt" – stilisiert, hochwertig, satte Farben, PBR + Emissive + Bloom, weiche Schatten nahe
dem Spieler, Nebel, animierter Himmel; 60 FPS auf Mittelklasse-PC (Qualitätsstufen low/medium/high/ultra).

## Technik
- **Eigene WebGL-Engine DashGL** (`src/engine/`, Spezifikation `ENGINE.md`), `import * as E from '../engine/index.js'`.
  **Kein three.js, keine Bibliotheken, kein Fremdcode, keine URLs/Links (auch nicht in Kommentaren), keine Netzwerk-APIs.**
  Verbotene Bezeichner: `THREE.`, `WebGLRenderer`, `BufferGeometry`, `MeshStandardMaterial`, `mat4.create(`; keine
  Lizenz-/Copyright-Kommentare. Ausgabe: `dist/domnic-dash-offline.html` mit CSP `connect-src 'none'`.
  Prüfung: `python3 <skill>/scripts/check_offline.py` und `mobile_check.py` (Skill general-html-game-deployment).
- esbuild bündelt nur (Werkzeug, nicht im Produkt).
- Build: `node build.mjs [--entry src/dev/x.js] [--out /pfad/x.html] [--dev]` → eine HTML-Datei.
  **Agenten bauen NIE nach `dist/DomnicDash.html`** (gehört dem Lead), sondern mit `--out` in ihr Scratch-Verzeichnis.
- Test/Screenshot: `node tools/shot.mjs --html <datei> --out <png> [--wait ms] [--eval "js"] [--then ms] [--w 1280 --h 720] [--touch]`
  (Headless-Chromium mit Software-WebGL – FPS dort sind NICHT aussagekräftig; Screenshots ansehen mit dem Read-Tool.)
- Keine neuen npm-Abhängigkeiten (Ausnahme: UI-Agent darf `@fontsource/*`-Schriften installieren).
- Keine Allokationen pro Frame in heißen Schleifen (Vektoren wiederverwenden), Geometrien/Materialien teilen,
  `InstancedMesh` für viele gleiche Objekte, Object-Pooling. Ziel: < 250 Draw-Calls, < 600k Dreiecke.

## Koordinaten & Konventionen (src/core/config.js)
- 1 Einheit = 1 m. Boden: y = 0. Spieler rollt Richtung **-Z** und bleibt bei **z = 0**.
- Welt-Objekte haben eine Streckenposition `s`; ihr Mesh steht bei `z = -(s - run.s)` (run.s = gelaufene Distanz).
- Spuren: `lane ∈ {0,1,2}`, `x = laneX(lane) = (lane-1) * 2.4`. Fahrbahn-Halbbreite `TRACK_HALF_WIDTH` = 4.2.
- Kugel: Radius 0.55 (normal), 0.3 im "Schrumpf-Roll" (Taste runter). Kugel-Ursprung = Kugelmitte.
- Höhen-Konventionen `HEIGHTS` (für Hindernis-Meshes UND Kollision verbindlich):
  - `lowBarrier` 0.95 (springen), `highBarBottom` 0.75 / `highBarTop` 3.6 (Torbogen: nur mit Schrumpf-Roll drunter durch),
    `wall` 4.2 (Spur wechseln), `spikes` 0.45 (springen), `flyer` 1.5 (Schwebe-Bot-Mittelhöhe).
- **Curved World** (src/core/bend.js): `installBend()` patcht ALLE Standard-Materialien (Vertex-Biegung abhängig von
  Entfernung vor der Kamera). Ausnahme: `material.userData.noBend = true` (Himmel, Overlays). Wer selbst
  `onBeforeCompile` setzt, ruft darin `patchShader(shader, material)` auf. Eigene `ShaderMaterial`s mit Weltgeometrie:
  `BEND_GLSL` einfügen und `worldPos = dd_bend(worldPos)` anwenden. Geometrie entlang Z fein genug unterteilen
  (≤ 2 m pro Segment), sonst biegt sie sich nicht sichtbar. `setBend(h, v)` setzt die Krümmung (macht die Welt).
  `bendVector(v3)` = CPU-Variante (z. B. für Bildschirm-Projektion).

## Modul-Besitz (jeder Agent ändert NUR seine Dateien)
| Bereich | Dateien | Besitzer |
|---|---|---|
| Build, Kern, Daten, Einstieg | `build.mjs`, `index.html`, `src/main.js`, `src/core/*`, `src/data/*`, `tools/*`, diese Datei | Lead |
| Render-Pipeline, Welt, Zonen, Himmel, Strecke, Deko | `src/render/**`, `src/world/**`, `src/dev/world-*` | WELT |
| Kugel/Charakter + Skins + Vorschaubilder | `src/art/ball/**`, `src/dev/ball-*` | KUGEL |
| Hindernisse, Bots, Sammelobjekte, Power-ups, Set-Pieces, Boss-Mesh, Partikel-FX | `src/art/entities/**`, `src/fx/**`, `src/dev/entities-*` | ENTITIES |
| Sound-Effekte + prozedurale Musik | `src/audio/**`, `src/dev/audio-*` | AUDIO |
| Spiel-Logik, Spieler-Physik, Kamera, Spawner, Muster, Boss-Kampf, Tutorial | `src/game/**`, `src/dev/game-*` | GAMEPLAY |
| Menüs, HUD, Shop, Missionen, Daily, Erfolge, Rangliste, Einstellungen | `src/ui/**`, `src/meta/**`, `src/dev/ui-*` | UI |

Regel: Die exportierte API des eigenen Moduls muss jederzeit funktionsfähig bleiben (andere bauen parallel
gegen sie). Neues erst in neuen Dateien entwickeln und den Einstieg umstellen, wenn es baut und läuft.
Brauchst du eine Änderung an fremden Dateien → im Abschlussbericht beschreiben, nicht selbst ändern.

## Verdrahtung (src/main.js)
```
installBend(); save.load();
input    = createInput(canvas)                         // src/core/input.js
pipeline = createPipeline(canvas, save.data.settings.quality)
world    = createWorld(pipeline)
fx       = createFX(pipeline.scene)
audio    = createAudio(save)
art      = { createBall, createEntity, renderSkinThumbnails, fx }
game     = createGame({ THREE, pipeline, world, art, fx, audio, bus, save, input })
ui       = createUI(uiRoot, { THREE, pipeline, world, art, fx, audio, bus, save, input, game })
Frame:   input.update(dt); game.update(dt); audio.update(dt); ui.update(dt); pipeline.render(dt)
window.__dd = { THREE, pipeline, world, fx, audio, art, game, ui, save, bus, input }   // für Tests
```
`game.update` ruft intern `world.update(...)` und `fx.update(...)` auf.

## APIs

### Render-Pipeline – `src/render/pipeline.js` (WELT)
```
createPipeline(canvas, quality) → {
  renderer, scene, camera (PerspectiveCamera), sun (DirectionalLight, castShadow), quality,
  resize(), setQuality('low'|'medium'|'high'|'ultra'),
  setSpeedEffect(0..1)        // Speed-Lines / radiale Unschärfe / leichte chromatische Aberration (Dash)
  setFlash(cssColor, 0..1)    // kurzer Vollbild-Blitz (Treffer, Power-up); klingt selbst ab
  setVignette(cssColor, 0..1) // z. B. rot bei 0 Splittern
  render(dt), stats: { fps, drawCalls, triangles }
}
```
Kamera-Position/-Blick setzt GAMEPLAY jeden Frame; Pipeline nur Projektion/FOV-Defaults.

### Welt – `src/world/world.js` (WELT)
```
createWorld(pipeline) → {
  zones (= ZONES aus src/data/zones.js), zone (aktuelles Zonen-Objekt),
  reset(s0 = 0, zoneId = 'sunreef'),          // neuer Lauf / Menü
  setZone(zoneId, { instant=false }),         // weicher Übergang (Himmel, Nebel, Licht, Deko)
  update(dt, ctx),  // ctx = { s, speed, scroll (Distanz in diesem Frame), time, playerX, dash (bool), menu (bool) }
                    // setzt Krümmung (setBend) als Funktion von s, recycelt Fahrbahn-Segmente & Deko, Sonne/Schatten folgen
  bendAt(s) → {h, v}                          // optional, für Kamera
  zoneGateAt?                                  // optional
}
```
Die Welt ist für Fahrbahn (3 Spuren, sichtbare Spur-Markierungen), Ränder, Umgebung, Himmel, Wasser/Lava,
Wolken, Licht, Nebel und Zonen-Übergänge (z. B. Tor/Portal + Farbüberblendung) zuständig.

### Kugel – `src/art/ball/index.js` (KUGEL)
```
createBall(skinId) → {
  object3d,                // Group, Ursprung = Kugelmitte. GAMEPLAY setzt position.
  setSkin(id),
  update(dt, st),          // st = { speed, scroll, airborne, shrink (0..1), dash, shield, magnet, multiplier,
                           //        invuln (blinken), hurt (0..1), trick (null|'flipF'|'flipB'|'spinL'|'spinR'|'twirl'),
                           //        lean (-1..1), homing (bool), mood ('normal'|'happy'|'hurt'|'focused'|'dizzy'), menu (bool) }
  dispose()
}
renderSkinThumbnails(renderer, ids, size=256) → Promise<Map<id, dataURL>>   // für Shop-Karten
```
Rollen (Rotation passend zur Geschwindigkeit), Augen/Visor bleiben nach vorn gerichtet und blinzeln, Squash & Stretch
bei Sprung/Landung, Schrumpf-Optik, Dash-Aura, Schild-Blase, Magnet-Effekt, Spur/Trail hinter der Kugel.

### Entities – `src/art/entities/index.js` (ENTITIES)
```
createEntity(kind, opts = { zone, length, height, color }) → { kind, object3d, update(dt, t, ctx), setState?(s), reset(), dispose() }
```
Ursprung: Bodenmitte der Spur (y = 0), mittig in Z – außer bei schwebenden Objekten (Ursprung = Objektmitte;
GAMEPLAY setzt die Höhe). Maße müssen HEIGHTS einhalten. `opts.zone` = Zonen-Id für thematische Varianten.

| kind | Bedeutung | Maße / Hinweise |
|---|---|---|
| `shard` | Splitter (Währung) | ~0.5 hoch, schwebend (Ursprung Mitte), dreht/pulsiert selbst |
| `prism` | Prisma (Premium) | ~0.8, regenbogen-schillernd |
| `pu_magnet` `pu_shield` `pu_multiplier` `pu_dash` `pu_megashard` | Power-ups | Kapsel/Orb ~1.0 mit klarem Symbol, schwebend |
| `obstacle_low` | Sperre | Breite ≤ 2.1, Tiefe ≤ 0.8, Höhe 0.95 |
| `obstacle_arch` | Torbogen | Panel 2.2 breit, y 0.75 … 3.6 (Unterkante frei) |
| `obstacle_wall` | Block | 2.2 breit, 4.2 hoch, Länge `opts.length` (2…14, mittig in Z) |
| `obstacle_spikes` | Stachelfeld | 2.1 × 1.2, Höhe 0.45 |
| `obstacle_mover` | wandernder Block | 2.0 breit, 2.2 hoch (GAMEPLAY bewegt x) |
| `bot_crawler` | Boden-Bot (zerstörbar) | ~1.5 breit, 0.9 hoch |
| `bot_flyer` | Schwebe-Drohne (zerstörbar) | Ursprung Mitte, Unterkante ≥ 0.9 bei y=1.5 |
| `bot_spiked` | Stachel-Bot (nicht angreifbar) | ~1.4 breit, 1.3 hoch |
| `bot_roller` | rollender Bot (kommt entgegen) | Rad ~1.2 Ø, `update` dreht Rad |
| `speedpad` | Turbo-Pad | flach 2.0 × 2.4, animierte Pfeile |
| `spring` | Sprungfeder/Launchpad | 1.8 × 1.8, `setState('fire')` |
| `ramp` | Schanze | 2.2 breit, 6 lang, steigt nach -Z bis 1.6 |
| `loop` | Looping-Ring | Ring über alle 3 Spuren, Radius 6, Ursprung Bodenmitte |
| `boss_vektor` | Boss-Maschine | ~6 breit, schwebend, `setState('idle'|'attack'|'charge'|'hurt'|'overheat'|'defeated')`, `weakPoint` (Object3D) |
| `boss_mine` | Mine | ~1.0, pulsiert rot |
| `boss_laser` | Laser über alle Spuren | `opts.height` 'low' (y 0…0.6) / 'high' (y 0.75…1.35) |
| `homing_reticle` | Ziel-Markierung | rotierende Ringe, Ursprung Mitte |

### FX – `src/fx/particles.js` (ENTITIES)
```
createFX(scene) → { burst(kind, position: Vector3, opts = { color, count, scale }), update(dt, scroll), clear() }
kind ∈ 'shard','prism','scatter','explosion','bigExplosion','dust','spark','powerup','shieldBreak','confetti',
       'speedpad','trick','dashBurst','landing','homingHit'
```
Partikel liegen im Weltraum und wandern mit `scroll` (+Z) mit. GPU-freundlich (Points/Instancing, Pools).

### Audio – `src/audio/audio.js` (AUDIO)
```
createAudio(save) → {
  unlock(), sfx(name, opts = { pitch, volume, pan }), music(id | null), setVolumes(music, sfx),
  setIntensity(0..1), setPaused(bool), update(dt)
}
music id ∈ 'menu','sunreef','crystal','neon','ember','cloud','frost','boss','results'
sfx ∈ 'shard','prism','jump','land','shrink','lane','hit','shardLoss','death','dashStart','dashEnd','homing',
      'enemyDestroy','powerup','shieldBreak','magnet','spring','speedpad','trick','trickLand','loop','nearMiss',
      'bossWarning','bossAppear','bossLaser','bossMine','bossHit','bossDefeat','qteOk','qteFail',
      'countdown','go','revive','zoneChange','rankUp','missionComplete','reward','uiClick','uiHover','uiBuy','uiError','uiOpen','wheelTick','highscore'
```
Alles prozedural (WebAudio), eigene Kompositionen. GAMEPLAY steuert die Musik (menu/zone/boss/results), UI nur UI-Sounds.

### Spiel – `src/game/game.js` (GAMEPLAY)
```
createGame(ctx) → {
  state,                         // 'menu'|'countdown'|'run'|'paused'|'reviveOffer'|'gameover'
  startRun({ boosts: { headStart, shield, scoreBoost } }),
  pause(), resume(), revive(), declineRevive(), quitToMenu(),
  setSkin(id),                   // Kugel im Szenenbild wechseln (Vorschau)
  setMenuView('main'|'skins'|'shop'|'missions'|'other'),   // Kamera-Einstellung im Menü
  update(dt),
  debug: { autopilot (bool), setZone(id), spawnBoss(), godMode (bool), setSpeed(v), teleport(s) }
}
```

### UI – `src/ui/ui.js` (UI)
```
createUI(root, ctx) → { update(dt) }
```
DOM-Overlay über dem Canvas. Lauscht auf Bus-Events, ruft Spiel-API direkt auf. Einstellungen: speichert in
`save.data.settings` (`save.setSetting`) und ruft `pipeline.setQuality`, `audio.setVolumes` direkt auf.
Missionen/Erfolge/Daily/Rangliste/Shop-Logik liegen in `src/meta/*` (UI-Besitz).

## Bus-Events (src/core/events.js)
Eingabe → `input` `{ action }` mit action ∈ left,right,up,down,dash,attack,pause,blur(Fokusverlust)

Spiel → UI/Meta (emittiert GAMEPLAY):
| Event | Payload |
|---|---|
| `game:state` | `{ state }` |
| `run:start` | `{ skin, boosts }` |
| `countdown` | `{ n }` (3,2,1,0=LOS) |
| `hud` | `{ score, shards, distance, dash (0..1), dashActive, dashReady, multiplier, powerups:[{id, remaining, duration}], speed, combo }` (jeder Frame) |
| `popup` | `{ text, kind: 'score'|'good'|'great'|'perfect'|'warn'|'info', screen?: {x,y} }` |
| `zone` | `{ id, name, subtitle, index }` |
| `powerup` | `{ id, duration }` |
| `hit` | `{ shardsLost, shardsLeft }` |
| `homing` | `{ available }` |
| `trick` | `{ name, points, perfect }` |
| `boss` | `{ phase: 'warning'|'appear'|'fight'|'vulnerable'|'hit'|'defeated', hp, maxHp, name }` |
| `qte` | `{ active, sequence:['left','up',…], index, timeLeft, timeTotal, result?: 'ok'|'fail' }` |
| `tutorial` | `{ id, text, gesture: 'swipe-left'|'swipe-right'|'swipe-up'|'swipe-down'|'tap'|'dash'|null, keys }` / `{ id: null }` = ausblenden |
| `reviveOffer` | `{ cost, currency: 'prisms', timeout, free, canAfford, count }` |
| `run:end` | `{ score, distance, shards, shardBonus, prisms, enemies, tricks, bosses, maxCombo, duration, newHighScore, skin, multiplier }` |
| `stat` | `{ type, n = 1, value? }` – type ∈ jump, shrink, lane, shard, prism, enemy, homingChain(value=Kettenlänge), trick, dash, powerup(value=id), bossDefeat, zone(value=id), distance(n=Meter), nearMiss, hit, revive, loop, spring, speedpad |

Meta → alle: `mission:progress`, `mission:complete` `{ mission }`, `rank:up` `{ rank }`, `achievement` `{ id, name }`,
`save:changed` `{ key }` (vom Save-Modul).

## Spielregeln (Kurzfassung, Details bei GAMEPLAY)
- Splitter sammeln → Puffer: Treffer mit ≥1 Splitter = alle verlieren (Skin "Chrom": Hälfte) + 2 s unverwundbar;
  Treffer mit 0 Splittern = Absturz → Wiederbelebungs-Angebot (Prismen, steigende Kosten `reviveCost`) → Ergebnis.
- Dash-Leiste füllt sich durch Splitter/Bots; voll → Dash (Tempo ×1.7, unverwundbar, zerstört Hindernisse, Magnet).
- Homing-Angriff (Tippen/Klick/F/Enter), wenn ein angreifbarer Bot in Reichweite ist; Ketten möglich.
- Springen (hoch), Schrumpf-Roll (runter; in der Luft: Schnellfall), Spurwechsel (links/rechts).
- In der Luft auf Bots landen zerstört sie (außer Stachel-Bot). Schrumpf-Roll zerstört Boden-Bots.
- Federn/Schanzen → Luftabschnitt mit Tricks (Wischen in der Luft), Speed-Pads, Loopings.
- Boss VEKTOR (erst bei 2200 m, dann alle 3000 m): Minen + Laser ausweichen, dann QTE-Wischfolge → 3 Treffer.
- Power-ups: Magnet, Schild, x2-Punkte, Dash-Füllung, Mega-Splitter (+50). Dauer per Upgrade (`src/data/balance.js`).
- Punkte-Multiplikator = Missionsrang (`save.data.missions.rank`) × Power-up × Skin-Bonus.
- Zonen wechseln alle 1500 m in Reihenfolge `ZONES`; Tempo steigt stetig (`SPEED`).
