## Scene 14 — Lock-in  (F15601–F16560, 960 frames)
100 shots run together as a film strip, music and voice lock in

Music: Full groove that locks in on the downbeat, all voices tight to the beat.

Shots:
- **088** F15601–F15800 (200 frames, local 0–199) "Film strip": A long horizontal film strip of real miniature shots (each tile is the actual shot page at a frame) scrolls past.
- **089** F15801–F16000 (200 frames, local 0–199) "Lock in": Three tracks align: picture, music waveform, voice blocks; they slide into sync and lock with a click.
- **090** F16001–F16200 (200 frames, local 0–199) "-framerate 30": Live code: '-framerate 30' - the 30 pulses on every beat and Blink pulses with it.
- **091** F16201–F16380 (180 frames, local 0–179) "And me": Many copies of Blink from different shots appear in a row and wave; they merge into one.
- **092** F16381–F16560 (180 frames, local 0–179) "Speeding strip": The strip accelerates into a blur of frames and tiles into a grid (transition to the mosaic).

Narration (subtitles appear automatically; start = film frame; dur = spoken length in frames):
- n86 F15625–F15690 (shot 88 local 24–89) narrator: "Now all one hundred shots run together."
- n87 F15820–F15910 (shot 89 local 19–109) narrator: "Music and voice lock in, frame for frame."
- n88 F16030–F16094 (shot 90 local 29–93) narrator: "Thirty frames a second, on the beat."
- n89 F16230–F16273 (shot 91 local 29–72) BLINK: "That's me. And me. And me."

Live code lines (timeline.json livecode):
- id `framerate` line `-framerate 30` shots 90; types from F16021 (done F16045), fade F16170–F16200; bind {"0":"--fr"} pulse --beat
  keys: {"--fr":[{"F":16021,"v":30}]}
  plan: The value stays 30; --beat (0..1, a decaying pulse on every beat from F16061) scales the orange 30 and Blink together.

## Scene 15 — The mosaic  (F16561–F17280, 720 frames)
Mosaic of 100 mini shots forms the title

Music: Wide pad chord, shimmering high partials, no drums.

Shots:
- **093** F16561–F16740 (180 frames, local 0–179) "Mosaic": 10 x 10 mosaic of all 100 shots (real miniature pages), tiles light up one by one.
- **094** F16741–F16920 (180 frames, local 0–179) "Title": The mosaic dims to form the title 'Frame by Frame: A Written Movie' across its tiles.
- **095** F16921–F17100 (180 frames, local 0–179) "Honest": Title holds; below it, three plain lines: synthetic voice, music from math, an idea from a human.
- **096** F17101–F17280 (180 frames, local 0–179) "Recede": Mosaic tiles fall away one by one into black, leaving the terminal prompt (transition).

Narration (subtitles appear automatically; start = film frame; dur = spoken length in frames):
- n90 F16590–F16617 (shot 93 local 29–56) narrator: "It isn't perfect."
- n91 F16700–F16753 (shot 93 local 139–192) narrator: "It needed a human with an idea."
- n92 F16880–F16956 (shot 94 local 139–215) narrator: "The voice is synthetic. The music is math."
- n93 F17080–F17130 (shot 95 local 159–209) narrator: "The idea came from a person."

## Scene 16 — Back to the cursor  (F17281–F18000, 720 frames)
Blink crawls back into the cursor; Frame 18000 / 18000; silence from F17940

Music: Everything falls away to the 110 Hz root, fading out; silence from F17940.

Shots:
- **097** F17281–F17460 (180 frames, local 0–179) "Back home": Blink walks back to the terminal prompt, looking over his shoulder.
- **098** F17461–F17640 (180 frames, local 0–179) "opacity": Live code: 'opacity:1;' 1 -> 0 as Blink shrinks into the cursor position.
- **099** F17641–F17820 (180 frames, local 0–179) "What will you type?": Only the cursor remains, blinking; Blink's last line; the frame counter reaches the end.
- **100** F17821–F18000 (180 frames, local 0–179) "Frame 18000 / 18000": The terminal shows 'Frame 18000 / 18000'; from F17940 silence; the cursor blinks a few more times, then black.

Narration (subtitles appear automatically; start = film frame; dur = spoken length in frames):
- n94 F17310–F17369 (shot 97 local 29–88) narrator: "Everything started with a blinking cursor."
- n95 F17560–F17591 (shot 98 local 99–130) BLINK: "So... what will you type?"

Live code lines (timeline.json livecode):
- id `opacity` line `opacity:1;` shots 98; types from F17481 (done F17499), fade F17610–F17640; bind {"0":"--op"}
  keys: {"--op":[{"F":17481,"v":1},{"F":17521,"v":1},{"F":17601,"v":0,"ease":"inOutSine"}]}
  plan: Types F17481-17499. 1 -> 0 over F17521-17601 while Blink shrinks back into the cursor position.

