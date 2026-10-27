# WORKLOG - 13 Pickaxe tiers, ranked

## 1. Idea & hook
Hook (first frame): title "PICKAXE TIERS", an empty tier strip, the stickman with a wooden pickaxe next to a log. A ranking video where each tier is shown by *doing* it (right pickaxe, right block, right drop), with hard cuts between tiers ("cut"). The tier strip at the top fills up. Single aha/punchline: gold is the odd one out - the golden pickaxe is wood tier, so gold ore drops nothing ("Why? I mean... what is this?!") and the golden pickaxe slides into the wooden slot ("GOLD = WOOD TIER").

## 2. Facts & numbers
* Gold tools = wooden mining level; gold ore needs iron or better -> breaks, drops nothing. Diamond ore needs iron+, ancient debris needs diamond+ (netherite pickaxe ok), copper ore needs stone+. Copper pickaxe exists since 1.21.9. Known game rules, not re-verified in a live game in this session.
* Ancient debris drops itself (not netherite scrap) -> the drop item shown is the debris block texture. (A first draft showed netherite scrap; fixed because it is wrong.)
* No numbers on screen.

## 3. Script & timing
Voice clips from `voice_lines.json`. The tier names are short (0.65-0.91 s) so each tier = name clip + 1.25 s action pause (`a_<id>`). Per tier: 3 hits at +0.12 / +0.40 / +0.68 s into the action pause (block breaks on the third), item pops out, picked up at break + 0.5 s. Slot reveal 0.02 s after the end of the spoken name (SFX pop). Gold: action pause 1.75 s (hits, break, 1 s of staring), then `tq` starts. `te`: pickaxe slide 18.89 -> 19.69, ding at arrival (inside the 1.29-1.50 s pause of the clip), FOLLOW at the end of that pause (19.94 s).
Event times: tier starts 2.03 / 4.07 / 5.97 / 7.97 / 9.82 / 11.72 / 13.85; breaks 3.50 / 5.40 / 7.40 / 9.25 / 11.15 / 13.28 / 15.55.

## 4. Visual design
Mining scene drawn with a 1.25x zoom (pivot 620,1200), HUD (title, strip, tier name, bubble, captions, FOLLOW) unscaled. Environments (static canvases): forest (sky + grass), cave (stone walls darkened + torch), deepslate cave, Nether (netherrack + warm glow); gold uses the stone cave again. Block 240 px (15x scaled textures, crisp), original `destroy_stage_*` crack overlays, 22 chips cut from the block texture, item drop with shadow, spin and sparkles, flying into the stickman. Pickaxe sprite (150 px) rotated with the arm angle, black outline from the sprite silhouette. Tier strip: 7 vanilla-style slots (128 px), active tier framed yellow, icons are the pickaxe textures. Captions only for narrator lines t0 and te (y=1460); tier names are shown by the strip + a Minecraft-font label.

## 5. Build steps
```
cd XX_animations
python3 pipeline/fetch_voice.py <batch.json>      # voice clips (earlier)
./make.sh 13_minecraft_pickaxe-tiers --stills 0.5,2.2,2.9,3.5,4.4,6.0,8.2,10.3,12.1,13.2,14.0,14.3,14.9,15.6,16.5,17.4,18.6,19.9 --out /tmp/s13
./make.sh 13_minecraft_pickaxe-tiers              # final build
```

## 6. Problems & fixes
* My `strip()` helper in scene.js collided with `strip()` in `pipeline/mckit.js` (global scope) -> renamed to `slotsStrip`.
* Slide ding sat on the spoken "like wood" (-9.3 dB) -> slide moved to start at +0.45 s, ding placed inside the pause after the sentence (now -19 dB).
* Scene looked small in the first still -> 1.25x zoom for the mining scene.
* Ancient debris dropped netherite scrap -> corrected to the debris block.

## 7. Final checks
* Masking: t0 / tw / tg / tq -99 dB (no effect on speech), ts -20.0, tc -16.4, ti -17.8, td -12.8, tn -17.2, te -19.0 dB -> all <= -9 dB.
* Loudness -14.6 LUFS, LRA 3.5 LU, true peak -1.9 dBFS; 21.57 s, 1080x1920, 30 fps.
* Stills reviewed at 0.5, 2.2, 2.9, 3.5, 4.4, 4.8, 6.0, 8.2, 9.6, 10.3, 12.1, 13.2, 13.3, 14.0, 14.3, 14.9, 15.6, 15.8, 16.5, 17.4, 18.6, 19.6, 19.9 s and the contact sheet.
* Open: not listened to by a human; the break moment of each tier and hit timing is only checked in stills.
