# WORKLOG - 18 Top comment

## 1. Idea & hook
"I'm new at YouTube and don't know what to do, so I animated what the top comment says" - a meta format that doubles as the call to action: the video asks for the next comment idea. Hook: host confused in the first second, then the comment becomes a short action movie.

## 2. Facts & numbers
None. Comment author and like count are fictional.

## 3. Script & timing
Five host lines (see `script.md`), a 9.6 s silent action block. Pauses detected in the clips (`timeline.json`) drive the staging: h1 is split at its two pauses (Hey! / I'm new at YouTube, / and I don't know...), h3 highlight runs from the start of speech to the pause before "Okay!", all effects sit on pauses or in the silent block.

## 4. Visual design
Hut: spruce wall, plank floor, log beams/pillars, window, torch with flickering glow, crafting table with laptop; HUD counter "SUBSCRIBERS: 0" in the Minecraft font. Comment card in dark YouTube style with the creeper face as avatar. Field: sunset gradient, square pixel sun, stars, two hill layers with trees, tinted grass/dirt, warm vignette. Creeper = 6 textured boxes (vanilla UV unfolding, 64x32 skin) drawn with an orthographic yaw/pitch projection and affine texture mapping, face culling by projected orientation, painter's sorting, leg swing; wooden sword = voxel-extruded 16x16 sprite (3D slab) with black outline. Effects: slash arc, hit-stop, splinters, knockback along a bezier with shrinking size, far blast + shock ring + smoke column, screen shake/zoom, white flash. Scene changes: block dissolve in creeper greens.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub gpt_4o_mini_tts, voice cedar -> pipeline/fetch_voice.py)
./make.sh 18_minecraft_top-comment --stills 3.4,5.5,9.5,13,15,16.2,16.5,17.5 --out /tmp/s18
./make.sh 18_minecraft_top-comment
```

## 6. Problems & fixes
* The `sun.png` texture rendered as a black square -> the sun is drawn as a gradient square.
* White impact circle hid the creeper -> smaller and shorter.
* Sword ghost trail fanned out during the wind-up -> only during the last 0.1 s before the hit.
* Sword on the shoulder covered the face on the walk away -> carried low in front.
* Typed comment overflowed the card -> shorter text.
* Characters were small in the field -> scale 1.7 / creeper texel 12.5.

## 7. Final checks
* Masking: `work/logs/build_audio.log` - loudest effect under speech is -18.5 dB or lower (limit -9 dB).
* Loudness: `work/checks/`; -14.4 LUFS, peak -1.8 dBFS, 29.23 s, 1080x1920, 30 fps.
* Stills reviewed at 0.6, 2, 3.4, 5.5, 7.2, 9.5, 10.5, 11.9, 13, 14.5, 15 to 20.8, 22.2, 23.5, 25.5, 26.5, 27.8 s and the contact sheet.
* Open: not listened to by a human; the creeper's hiss is a tonal pulse train, not the vanilla sound.
