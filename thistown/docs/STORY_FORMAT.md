# Story format (stories/*.json)

A story is one Short (25-45 s). The engine turns it into a Roblox-style 3D video. Each **beat** is one
narrated sentence/shot; its length is the length of the voice clip (+ a short pause), so *you never write
durations for narrated beats*.

```jsonc
{
  "id": "2026-11-30_slug",              // unique, also the folder name in work/ and out/
  "topic": "short topic label",          // used for the performance report (keep labels consistent)
  "title": "In This Town, The Pizza Guy Shows Up Before You Order",   // MUST start with "In This Town", <= 100 chars, never roblox/animation/animated
  "description": "1-2 sentences + call to action.",
  "hashtags": ["shorts","thistown","story","roblox","robloxstory"],   // the first three are shown next to the title: no roblox/animation there
  "tags": ["this town", "in this town", ...],         // optional, else channel defaults
  "music": {"mood": "suspense", "seed": 3, "level": 0.24},    // moods: lofi suspense upbeat sad hype mystery
  "world": {"location": "suburb", "time": "night", "weather": "clear", "seed": 11},
  "hook_text": "IN THIS TOWN...\nTHE PIZZA ARRIVES EARLY",   // big text at the top during beat 0 (optional, \n for 2 lines)
  "thumb_time": 1.2,                     // second used for the thumbnail frame
  "watermark": "@animatedthistown",      // default, set "" to hide
  "cast": { "me": {...}, "tony": {...} },
  "props": [ {"type":"pizza_box","id":"box1","at":[-26.6,0.55,-8.6],"yaw":0.5,"pitch":0,"scale":1,"opts":{}} ],
  "beats": [ {...}, ... ]
}
```

## world
* `location`: `street` (downtown, shops, cars), `suburb` (houses, lawns), `park`, `forest`, `school` (outside),
  and interiors `living_room`, `bedroom`, `kitchen`, `classroom`, `shop_inside`.
* `time`: `day`, `noon`, `sunset`, `dawn`, `night`.  `weather`: `clear`, `cloudy`, `rain`, `snow`, `fog`.
* Add new locations in `engine/world.js` (`TT.Locations.name = (W, o) => {...}`); new props in `engine/props.js`.

### Anchors (named stand points; use as `"anchor:name"` or just `"name"`)
* street: `center road north_walk south_walk crosswalk curb_n curb_s bench1 bench2 mailbox1 bus_stop` and
  `<shop>_door` / `<shop>_front` for north shops `pizza bakery market cafe toys arcade`, south shops `bank pharmacy burger ice police`
* suburb: `house1_door .. house12_door mailbox1 center road north_walk south_walk` (house1..6 north side, 7..12 south side)
* park: `pond_edge fountain swing slide bench1..bench4 center path crossing`
* forest: `bench1 center path deep edge`  - school: `school_door bench1 center yard field`
* living_room: `sofa tv_front chair door window couch_front center`  - bedroom: `bed bedside desk door window center`
* kitchen: `chair0..chair4 door fridge_front window center`  - classroom: `seat00..seat23 door board_front center`
* shop_inside: `counter_front behind_counter door center`
* Anchors with `seat` are for sitting: walk there, then `{"anim":"sit"}`.
* Any point can also be written as `[x, z]` (or `[x, y, z]`). The street runs along x (road at z=0, sidewalks at z=+-7.5).

## cast
Fastest way: **presets** (`TT.CAST` in `engine/characters.js`) - any field can be overridden next to `preset`:
```json
"me":  {"preset":"me", "face":"smile", "acc":["cap","sunglasses"], "at":[-29.6,-8.7], "yaw":1.75},
"mia": {"preset":"mia", "face":"grin", "at":"anchor:door", "hair":{"style":"bob","color":"red"}}
```
Presets: `me` (blue hoodie, red cap, star - the narrator, always use it) `mia ben tony lily mrs grandpa cop teacher kid nerd cool chef punk ghost`.
Custom character (everything optional):
```json
"sam": {"name":"sam", "skin":"tan", "shirt":"#c0392b", "pants":"#2c3e50", "outfit":"polo", "face":"smile",
        "hair":{"style":"messy","color":"black"}, "beard":"stubble", "eyes":"#3d7ab8", "lashes":false,
        "graphic":{"type":"star","color":"#ffd23a","size":0.1,"x":0.27,"y":0.3}, "acc":["glasses"], "at":[1,2], "yaw":0}
```
* `skin`: yellow tan brown dark pale peach gray (or hex). `eyes`: iris colour, `lashes:true` adds lashes.
* `hair.style`: short messy spiky long bob pony pigtails bun braid curly afro mohawk buzz swept sidefringe granny balding none.
  hair textures are chosen per style (silk / wavy / curly), override with `hair.texture`. `hair.color`: black darkbrown brown ginger red blond white gray blue pink green purple (or hex). Hair on top of the head hides automatically while a hat is worn.
* `outfit`: tee vneck polo hoodie jacket stripes sweater flannel (each has its own photo fabric: jersey / fleece / leather / chunky knit / plaid; override with `fabric`: jersey fleece leather knit_chunky plaid fabric knit denim). `sleeve`: short long none (default: long for hoodie/jacket). `shirt2`: jacket inner shirt / waist band colour.
  `graphic` on the chest: type star heart smiley bolt pizza circle text (+ `text`), colour, size, x, y (0..1 on the chest). `stripe` + `stripes` (count) for horizontal stripes.
  `shoes` / `sole` colours, `shorts:true`, `belt` colour (or `false`), `beard`: stubble mustache goatee full.
* `acc`: cap cap_blue cap_black cap_back beanie tophat crown sunglasses glasses headphones scarf backpack mask bowtie cape star.
  Accessories can be toggled with `{"wear":"sunglasses"}` / `{"unwear":"sunglasses"}`. Colours: `capColor`, `beanieColor`, `scarfColor`, `packColor`, `capeColor`. Also `scale`.
* `tools/char_sheet.mjs <specs.json> <out.png> front|three|side|back|head|face` renders a line-up (or the expression sheet) to check a design.
* `at` start position (anchor or `[x,z]`), `yaw` facing in radians (0 = facing +z = towards the default camera,
  `1.5708` = facing +x, `3.14` = facing -z, `-1.5708` = facing -x).
* The narrator/main character is **`me`** (`{"preset":"me"}`: yellow skin, blue hoodie with star, jeans, red cap, sunglasses). Keep it identical in every story.

## beats
```jsonc
{
  "say": "Narration text for this beat (spoken by ONE voice).",    // omit for a silent beat (then give "dur")
  "hold": 0.4,                    // extra pause after speech (default 0.22 s)
  "shot": { "cam":"medium", "on":"tony", "az":15, "dist":10, "h":5, "fov":0.85, "move":"push", "amt":0.14, "shake":0.05, "punch":true },
  "do":  [ {...acts...} ],
  "fx":  [ {"name":"shake","at":1.8,"dur":0.4,"amp":0.35} ],
  "sfx": ["gasp", {"name":"stinger","at":"55%"}],
  "top": "text shown at the top during this beat",
  "caption": false                // hide the burned-in captions for this beat
}
```
`at` values are seconds from the beat start, or `"50%"`, or `"end-1.5"`. Because beat length depends on the voice,
prefer small absolute values (< 2 s) or percentages.

### shot
* `cam`: `wide` (street-level overview, fits several actors), `full` (full body), `medium` (waist up),
  `close` (head and shoulders), `extreme`, `low` (looking up), `high`/`top` (looking down), `side`, `follow`, `ots`.
* `on`: an actor id, a list of ids (camera frames them all), a prop id, `[x,z]` or `[x,y,z]`.
* `az`: camera angle in degrees relative to the actor's facing (close/medium/follow/side) or to +z (wide/full).
  Negative = camera to the left. The engine automatically moves the camera when it would end up inside a building
  and hides trees/lamps/cars that stand between camera and subject.
* `move`: `push` (slow zoom in, default except wide), `pull`, `orbit`, `orbit_back`, `rise`, `drop`, `pan`, `static`.
* Vary the shots! Alternate wide / medium / close, keep every shot 2-4 s, start each story with a close or medium shot with motion.

### acts (`do`)  - every act has `who` (actor or prop id), `at`, and one of:
* movement: `{"walk":[x,z] | "anchor:name" | "actorId", "dur":3}` , `{"run":...}`, `{"sneak":...}`, `{"place":[x,z],"yaw":..}` (teleport; use for flashbacks/cuts)
* `{"turn":"tony"}` (face a target or angle), `{"look":"tony"}` (head only, `"look":null` to stop)
* `{"anim":"wave","dur":1.6}` - clips: idle walk run sneak wave wave_both point point_up talk nod shake_head shock jump cheer laugh
  cry sad think shrug facepalm scared cower hide sit sit_floor dance headbang knock push phone hold_up carry carry_low carry
  thumbs fall faint sleep bow spin drive swim pray flex salute lean stumble.  `{"anim":null}` clears an overlay.
  Persistent clips (sit, sleep, cry, sad, scared, think, phone, carry...) last until the next `anim`; others last `dur` (default 1.6 s).
* `{"face":"shock"}` - faces: smile grin laugh shock surprised scared sad cry angry worried wink smirk sleep neutral
* `{"hold":{"item":"pizza_box","hand":"left","pos":[-1.5,-0.35,0.95],"rot":[0,0.8,0],"scale":0.85}}` / `{"hold":null}` - items: any prop (phone bag letter flashlight pizza pizza_box gift key book mug camera chest cake sword boombox ball ...)
* `{"emote":"!"}` bubble over the head (`!` `?` `...` `<3` `z` `$`), `{"show":true}` / `{"hide":true}` (appear with a pop / vanish)
* `{"wear":"sunglasses"}` / `{"unwear":"sunglasses"}`
* props: `{"who":"car1","drive":{"to":[x,z],"dur":3}}` , `{"who":"box1","tween":{"pos":[x,y,z],"yaw":1,"scale":2},"dur":1}`;
  `{"who":"me","attach":"car1"}` puts an actor into a car (driver seat) until `"attach":null`.
* sound/effects as acts: `{"sfx":"door","at":1}`, `{"fx":"flash"}`.

### fx / sfx
* fx: `shake`, `flash`, `red` (red pulse), `glitch`, `fade_in`, `fade_out`.
* sfx: whoosh (automatic at every cut) pop ding knock door creak thud boom impact gasp heartbeat horn camera alarm sparkle scratch
  error fail success stinger riser step (automatic while walking) splash laugh bruh switch.  Aliases: vine_boom, jumpscare, record_scratch ...
* `python3 tools/audio.py list` prints the current names.

## Props (type names)
tree pine bush flowerbed rock pond fountain lamp bench mailbox hydrant trash crate cone fence traffic_light bus_stop signpost billboard
balloon flag manhole car bus building shop house school skyscraper sofa chair table coffee_table tv bed desk bookshelf fridge counter shelf
window door painting clock rug plant floor_lamp ceiling_lamp locker school_desk whiteboard stairs swing slide hoop ball soccer_goal phone
bag letter flashlight pizza pizza_box gift key book mug camera chest cake sword boombox dog cat mystery_box ghost note
(`note` takes `"opts":{"text":"..."}`; `signpost` `"opts":{"text":"STOP"}`; `car` `"opts":{"color":"#d62b2b"}`.)

## Checklist before rendering
1. `node tools/preview_story.mjs stories/x.json /tmp/prev auto 360 640` and LOOK at every still: faces visible, no black/blocked frames,
   no actor inside a wall, captions readable.
2. Every beat has a different, motivated camera; actors that talk are in frame; props that matter are visible and big enough.
3. Total narration 30-45 s (8-12 beats of 8-16 words). Last line loops back to the first.
