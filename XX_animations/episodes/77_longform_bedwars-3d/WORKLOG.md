# WORKLOG - Bedwars v2 "Stickmen vs Minecraft Players" (longform)

## 1. Order
Feedback of the channel owner on episodes 73-76: "Die Modelle viel besser, weniger/keine outlines, Musik die nicht so totale scheiße ist, kein 3...2...1...0,
mehr im Stil der gezeigten, mit so einem Filter, den 3d-Spielern, den stickmans wie dort, die ganzen ebenen, und co. Gebe dir echt mühe. Lange."
Assumption: new episode numbers (77-80); the old episodes 73-76 stay untouched ("Nichts anpassen").

## 2. What changed against v1 (73/74)
* World: `pipeline/world3d.js` (three.js r149, WebGL through SwiftShader in headless Chromium) instead of flat 2D tiles: blocks with vanilla textures, face shading and
  ambient occlusion, depth layers (`fill(..., z=, depth=)`, `place/brk/pop(..., z=)`), procedural background terrain (`terrain("islands")`), fog, sun.
* Characters: stickmen in the flat Becker look (`beckerStick`: no outline, no face, filled head), sword trails, flips, kicks;
  enemies are 3D Minecraft players (vanilla skins + iron / leather armour, held items, hurt tint, flips, kicks, depth lanes via `zmove`).
* Look filter: bloom + warm soft-light + vignette (`use_3d(look)`).
* Music: Kevin MacLeod "Furious Freak" (127 BPM). Every section change of the story sits on a phrase of the track (8 bars = 15.12 s):
  first hit 14.2 s (title), drop 29.35 s (first clash), 44.5 / 59.6 / 74.7 s, breakdown 89.85 s (red bed destroyed), re-drop 104.95 s, 120.07 s VICTORY.
* Filter: low-pass copy of the track (ffmpeg) crossfaded in over the intro, the breakdown and the end card, opened by sweeps into the hits (`filter_music`);
  the very quiet breakdown of the track lifted by 13 dB (`gain_spans`) so the picture never runs silent.
* No countdown; the title lands on the first hit.

## 3. Checks
* Stills at all event times looked at (contact sheets), fixes: missing player skins in textures.list, knock-back height drift (`ground_y`), villagers moved one
  layer back, camera on RED when he eats the apple, YELLOW clutch replaced (the bridge would have caught him) by the roof uppercut.
* Loudness of the final file: -14.7 LUFS, true peak -4.0 dBFS. Not listened to by a human.
