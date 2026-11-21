# Stage kit - Becker-style Minecraft stickman action (long 16:9 + Short 9:16 from ONE script)

Coloured 2D stickmen act over a Minecraft block world seen from the side: block-place pop, cracks + chips when blocks break, chests that open,
spinning item drops, particles, hotbar / hearts / timer / kill-feed / chat / scoreboard, camera cuts and follow shots, death desaturation,
vanilla Minecraft sounds + licensed music. Used by episodes 73/74 (Bedwars) and 75/76 (Speedrun); the v2 3D world (below) by 77/78 and 79/80.

```
pipeline/stagekit.js    JS renderer (canvas). Reads timeline.json["events"]. Every frame is a pure function of time.
pipeline/stagelib.py    Python authoring library: class Story (events + sounds), time map for the Short, audio mix.
pipeline/download_sounds.py   vanilla sounds -> assets/minecraft/sounds (+ manifest.json event -> files)
pipeline/download_music.sh    Scott Buckley (CC BY 4.0, credit needed) + Juhani Junkala (CC0) -> assets/music
pipeline/download_textures.sh vanilla textures -> assets/minecraft/textures
```
`assets/` stays out of git (Mojang / artist property); only the download scripts are committed.

## Episode recipe (long + Short)
```
episodes/NN_longform_<name>/   format.json {"w":1920,"h":1080,"crf":20}   scene.html (textures.js, engine, mckit, mc3d, stagekit)   story.py   build_audio.py
episodes/MM_minecraft_<name>-short/   format.json {"w":1080,"h":1920,"crf":21}   same scene.html   build_audio.py  (imports story.py of the long folder)
python3 pipeline/stagelib.py textures episodes/NN_...      # writes textures.list for everything the kit can draw (reports missing downloads)
./make.sh NN_...                                            # textures, audio, render, 12 stills + contact sheet, loudness check
STAGE_NOAUDIO=1 ./make.sh NN_... --stills 3,12.5,40 --out /tmp/x   # fast look at single frames (no audio)
```
`story.py` has `build()` -> Story, `music(total, s)`, `short_parts(s)` (list of `(story_start, story_end, speed)`) and `music_short(total, s)`.
The Short's `build_audio.py`: `s = story.build(); s.short_map(story.short_parts(s)); s.write(HERE); s.build_audio(HERE, music=story.music_short(total, s))`.

## World and camera
* Units are blocks, x right, y up. Block `(x, y)` covers `[x, x+1] x [y, y+1]`; the island surface is y = 0, a stickman's feet are at `(x, y)`.
* `s.cam(t, x, y, w, wp=None, cut=False, lin=False)`: centre `(x, y)` is drawn at 62 % of the height (landscape) / 44 % (portrait); `w` = visible width in blocks
  (landscape), `wp` = visible width in portrait (default 0.55 w). Keyframes blend with ease-in-out, `cut=True` jumps, `lin=True` blends linearly.
  `s.follow(actor_or_tuple, t0, t1, w, dx, dy, tau, cut=False)` = smoothed follow shot (a tuple follows the midpoint).
* A stickman is 1.8 blocks tall; sensible fight shots are `w = 11..14`, close-ups `w = 8..10`, establishing shots `w = 60..75`.

## Story API (stagelib.Story)
| call | what it does |
|---|---|
| `fill(x0,y0,x1,y1, block|fn)` | blocks that exist from the start (no sound, no animation) |
| `place(t,x,y,block)` / `brk(t,x,y,dur)` / `pop(t,x,y)` | placed with pop + vanilla place sound / cracks 0-9 then chips + break sound / instant removal |
| `tnt(t,x,y,fuse,r2)` | TNT block that blinks, explodes (removes cells with dx²+dy² <= r2 above y = min_y), returns the explosion time |
| `actor(id,x,y,color,name,hold)` | stickman; `go(a,t,dur,x,y,mode)` modes walk run bridge sneak jump (arc) fall knock; `teleport`, `vis` |
| `act(a,t,kind,dur)` | swing mine place throw cheer hurt shock eat point wave crouch |
| `hold(a,t,item)` | item in the hand (sword, axe, block ...); definitions in `ITEMS` / `BLOCKS` of stagelib.py |
| `hit(t,attacker,victim)` | swing + red flash + knock-back arc + sparks + sounds; `bridge`, `fall_into_void` helpers |
| `chest(t,x,y,open=,close=)`, `bed(...)`, `villager(...)` | chest with lid animation + glow, bed, shop villager (vanilla model) |
| `drop(t,item,x,y,rx,ry)` / `pickup(t,id,actor)` | item hops out, spins and bobs, flies into the actor |
| `burst(t,kind,x,y)` | chips poof spark xp explode firework confetti rocket; `explode()`, `firework()` wrap them with shake/flash/sound |
| `proj(...)`, `streaks(...)` | flying arrow / pearl / fireball sprite on a parabola; white speed lines |
| `title`, `feed`, `chat`, `sidebar`, `hotbar`, `hearts`, `set_timer`, `flash`, `shake`, `grade`, `fade` | HUD, screen effects (`grade(t,dur,sat,bright,vig)` = death desaturation) |
| `snd(t,event,gain)` / `syn(t,name,...)` | vanilla sound event (see manifest.json) / synthesised effect (ding whoosh boom ...) |

Sounds come with automatic material sounds (place / break / footsteps from the block under the feet). `prio` 2 = always in the Short, 1 = dropped while the Short runs fast,
0 = only at normal speed.

## Mobs and big effects (stagekit_mobs.js, load after stagekit.js; needs the mob textures: `stagelib.py textures <ep> entity_enderman_enderman entity_enderman_enderman_eyes entity_blaze entity_end_crystal_end_crystal entity_enderdragon_dragon`)
| call | what it does |
|---|---|
| `mob(id, kind, t, x, y, face, size, gone)` | kind `enderman` (3.1 blocks, glowing eyes), `blaze` (hovering head + 12 orbiting rods), `crystal` (two rotating cubes + glow, y = top of the pillar), `dragon` (33 vanilla cubes, flapping wings) |
| `mpath(id, [[t,x,y,face?,smooth?,arc?], ...])` | movement; two points with the same time = teleport; `mact(id,t,kind,dur)` = hurt / die / scream / shoot / armsup; `mpose(id,t,to,dur)` dragon 0 flying, 1 perched with lowered head |
| `sprite(t,item,x,y,...)`, `endportal(t,x0,y0,x1,y1)`, `beam(...)`, `beam_mobs(t,dur,from,to)`, `rays(t,dur,x,y)` | eye in a frame, End portal starfield, glowing line (crystal heals dragon), light rays (dragon dies) |
| `set_bg(t,name)`, `toast(t,text,item)` | background switch (sky cave nether end), vanilla advancement toast |
`mc3d.drawBoxes` got `swingZ2` (a second rotation per part) for the wing tips. `node pipeline/thumb.js <ep> <t> out.png` renders one clean frame without HUD for thumbnails.

## Short = time map
`short_map(parts)` maps the Short's time to story time piecewise-linearly (`speed` > 1 = fast forward, jumps = cuts, the same story part may appear twice = cold-open teaser).
Events marked `s.only("short", event)` exist only in the Short. The camera uses `wp` (narrower portrait width), the HUD re-flows for 9:16 (no scoreboard, hotbar above the
Shorts UI zone). Sound times are mapped with the same table; quiet effects are thinned out in fast parts.

## Audio
`Story.build_audio()`: vanilla samples (random variant + pitch), music with side-chain ducking under loud effects, soft limiter, two-pass loudness to -14 LUFS
(true peak -4 dBFS before AAC; the AAC encode adds up to 2.5 dB, final file <= -2 dBFS). Music helpers: `music_segment(name,start,length,...)`.
Music must have a credit line in the description (Scott Buckley: `"<Title>" by Scott Buckley - released under CC-BY 4.0. www.scottbuckley.com.au`).

## Lessons learned
* Far background things must be SMALLER than the foreground (fixed pixel size), otherwise they turn into grey slabs at close-ups.
* One time-function for everything: positions, cracks, chips, sounds and camera are all derived from event times, so picture and sound cannot drift.
* Never let a follow camera average in an actor that fell into the void (follow the survivor only).
* Check every new scene with `--stills` at the event times first (explosion, title, clutch ...), then render.
* `follow()` samples the actor's position when it is called: call it AFTER the movement of that scene has been written, otherwise the camera stands still.
* `fill(x0,y0,x1,y1)` needs y0 <= y1 (a downward range silently fills nothing).
* Dark backgrounds need a contrast to the foreground blocks (nether: background darker than the netherrack ground).

## 3D world (v2, episodes 77-80) - `pipeline/world3d.js` + `pipeline/vendor/three.min.js` (three.js r149, MIT)
`s.use_3d(look={"bloom": .2, "vig": .3, "warm": "#ffd9a0"})` renders all blocks, props and mobs with three.js (WebGL via SwiftShader in headless Chromium; textures are
data URIs from textures.js) under the 2D overlays (stickmen, particles, HUD). The camera looks along -z; the action plane is layer z = 0 and maps exactly to the
2D mapping, so all old calls keep working.
| call | what it does |
|---|---|
| `fill(..., z=, depth=)`, `place/brk/pop(..., z=)` | blocks in depth layers (z = 0 action plane, z > 0 behind); `tnt()` also clears the layers behind |
| `terrain(kind, ...)` | static background: `hills` (x0,x1,z0,z1,y,rise,trees), `islands` (x0,x1,z0,z1,y,dy,n), `wall` (x0,x1,y0,y1,z0,z1,id,ores), `slab`, `pillars` (list) |
| `actor(..., model="player", skin="steve"/"alex"/"kai"..., armor="iron"/"diamond"/"leather", armorColor=)` | 3D Minecraft player posed from the same moves / acts (walk run jump knock fall swing mine place flip kick punch block crouch die cheer) |
| `zmove(a, t, z, dur)` | a 3D player steps into another depth lane (bridges behind the action, sneaking past in the back) |
| `villager(..., z=)`, mob event key `z3` | props / mobs one or more layers back |
| `act(a, t, "flip"/"kick"/"punch"/"block"/"taunt"/"die")` | new moves for stickmen and players; sword swings of stickmen draw a white trail |
| `ground_y(a, t)` | height a movement ends on (knock-backs no longer keep the arc height) |
| `filter_music(x, spans, cutoff)`, `gain_spans(x, spans)`, `lowpass(x)` | the music "filter" (low-pass copy crossfaded in, sweeps out) and lifts for quiet passages |
| `speed_map(slow)` | slow motion inside the long video (time map like the Short) |
Stickmen use `beckerStick` (flat colour, round caps, filled head, no outline, no face); `style="classic"` brings back the v1 look.
Render speed: about 5 frames/s at 1080p for island maps, slower for big hill landscapes. Lessons: keep background terrain of one region out of the camera of the next
(ranges / regions far apart); 3D player skins must be in textures.list (now always included); `fade(keep=True)` holds until the next fade starts.

### v3 additions (episodes 77-80)
| call | what it does |
|---|---|
| `facezoom(a, t, dur, w, w1, dy, dx)` | camera punches in on the actor's head (w blocks wide, slow push to w1), then eases back; name tags are hidden while a zoom runs |
| `short_map([(start, TOTAL, 1.0)])` on the long video | starts the long video later (on the title) without touching the story times |
| `use_3d(look)` keys `contrast`, `sat` | contrast / saturation filter before the vignette (`{"contrast": 1.12, "sat": 1.05}`) |
| `pipeline/phonk.py` `track(total, [(t0, t1, kind)])` | own phonk (cowbell, 808, kick, claps, hats, pad, risers); every section gets whole bars at ~140 BPM |
