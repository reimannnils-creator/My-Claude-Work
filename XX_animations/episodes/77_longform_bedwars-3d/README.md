# 77_longform_bedwars-3d - Bedwars v2 "Stickmen vs Minecraft Players" (longform, 2:14, 16:9)

Remake of the Bedwars animation in the v2 style the channel owner asked for: a real 3D Minecraft world (three.js: floating islands in several depth layers,
fog, sun, shaded blocks), flat Becker-style stickmen without outlines (RED + YELLOW) against 3D Minecraft players with skins and armour (STEVE + ALEX),
a soft bloom / vignette look filter, no countdown, and music with a low-pass "filter" on the intro, the breakdown and the end card.

Story: spawns, generator, shop, YELLOW builds the defence -> title on the first hit of the music -> bridges + loot chest (ALEX sneaks past behind them on a
bridge in the back layer) -> DROP: RED vs STEVE (clash, flip, kick, uppercut into the void) -> ALEX attacks YELLOW at the red base (uppercut onto the roof,
flip kick back) -> RED crosses over, reflects a fireball, TNT: BLUE BED DESTROYED -> ALEX knocks YELLOW into a gap she broke into the bridge -> FINAL KILL on
STEVE -> pearl home, arrows (dodge, cut, hit), RED re-bridges the gap and is one second too late: RED BED DESTROYED (breakdown, filtered music, stare-down)
-> re-drop: 2 v 1 against ALEX, pearl chase, YELLOW reflects her fireball, double hit, FINAL KILL -> VICTORY, fireworks, end card.

Final video: `out/77_longform_bedwars-3d.mp4` (1920x1080, 30 fps, 134.0 s, -14.7 LUFS, true peak -4.0 dBFS). Thumbnail: `out/thumbnail.png` (`make_thumbnail.py`).
Music: "Furious Freak" by Kevin MacLeod (incompetech.com), CC BY 4.0 (credit in `UPLOAD.md`). The 9:16 Short of the same script is episode 78.

Files: `story.py` (choreography, shared with the Short), `build_audio.py`, `scene.html`, `textures.list`, `UPLOAD.md`, `WORKLOG.md`, `make_thumbnail.py`, `work/`, `out/`.
Rebuild: `cd XX_animations && ./make.sh 77_longform_bedwars-3d` (about 13 min render). Kit documentation: `pipeline/STAGE.md` (section "3D world").
