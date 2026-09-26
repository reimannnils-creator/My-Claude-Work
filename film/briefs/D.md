## Scene 10 — Music from waves  (F10321–F11760, 1440 frames)
Sine waves add up to the music that is playing, Blink surfs

Music: All voices: bass, pad, arpeggio, lead, kick, hats; the Math.sin tone with rising w.

Shots:
- **059** F10321–F10500 (180 frames, local 0–179) "One wave": One sine wave at 110 Hz drawn slowly across the frame, a single orange dot tracing it.
- **060** F10501–F10680 (180 frames, local 0–179) "Ratios": Four stacked waves labelled 1/1, 3/2, 5/4, 2/1 with their frequencies, drawn from the same formulas as the sound.
- **061** F10681–F10860 (180 frames, local 0–179) "The sum": The stacked waves slide together and add up into the actual music signal at this moment.
- **062** F10861–F11040 (180 frames, local 0–179) "Math.sin": Live code: 's += Math.sin(w*t);' - w rises, the wave gets denser and the tone higher.
- **063** F11041–F11220 (180 frames, local 0–179) "Surf": Blink surfs on the live sum wave, tilting with its slope.
- **064** F11221–F11400 (180 frames, local 0–179) "Lissajous": An oscilloscope: the fifth (3:2) drawn as a Lissajous figure in the centre, the drum noise as sparkles.
- **065** F11401–F11580 (180 frames, local 0–179) "Climax": All voices at once: spectrum bars pulse on the beat around Blink, 48000 samples per second readout.
- **066** F11581–F11760 (180 frames, local 0–179) "Flat line": The wave calms and flattens into a text baseline on which subtitles will sit (transition to scene 11).

Narration (subtitles appear automatically; start = film frame; dur = spoken length in frames):
- n59 F10345–F10394 (shot 59 local 24–73) narrator: "Nobody composed this music."
- n60 F10430–F10475 (shot 59 local 109–154) narrator: "Every note is a wave."
- n61 F10525–F10586 (shot 60 local 24–85) narrator: "A root of one hundred ten hertz."
- n62 F10600–F10695 (shot 60 local 99–194) narrator: "Above it, simple ratios, like three over two."
- n63 F10720–F10779 (shot 61 local 39–98) narrator: "Add the waves up, and you hear the sum."
- n64 F10935–F11000 (shot 62 local 74–139) narrator: "Raise w, and the pitch goes up."
- n65 F11080–F11101 (shot 63 local 39–60) BLINK: "Surf's up!"
- n66 F11250–F11333 (shot 64 local 29–112) narrator: "Drums are noise, shaped by an envelope."
- n67 F11420–F11490 (shot 65 local 19–89) narrator: "Forty-eight thousand numbers, every second."
- n68 F11600–F11628 (shot 66 local 19–47) narrator: "And the voice you're hearing?"

Live code lines (timeline.json livecode):
- id `wave` line `s += Math.sin(w*t);` shots 62; types from F10881 (done F10917), fade F11010–F11040; bind {} readout {"label":"w","prop":"--w","dp":2} highlight {"token":"w"}
  keys: {"--w":[{"F":10881,"v":1},{"F":10931,"v":1},{"F":10991,"v":4,"ease":"inOutSine"}]}
  plan: No literal number: 'w' is orange and a readout 'w = 1.00' shows the value of --w. Types F10881-10917. w rises 1 -> 4 (F10931-10991): the wave gets 4x denser and the tone rises from 110 Hz to 440 Hz (same formula in audio/music.js).

## Scene 11 — The voice  (F11761–F12720, 960 frames)
Narration lines with start frames, subtitle snaps in exactly

Music: Low and sparse to leave room for the voice: soft root and 7/4 colour, gentle pulse.

Shots:
- **067** F11761–F11940 (180 frames, local 0–179) "The script": The narration script as a list: start frame, speaker, text - scrolling slowly, the current line highlighted.
- **068** F11941–F12120 (180 frames, local 0–179) "Start frames": A frame ruler; each line is a block placed at its start frame, Blink's lines in orange.
- **069** F12121–F12320 (200 frames, local 0–199) "f0 = sec * 30": Live code: 'f0 = sec * 30;' with a live readout of sec; at the right frame the subtitle below snaps in.
- **070** F12321–F12520 (200 frames, local 0–199) "A higher voice": Two voice waveforms side by side, narrator and Blink, Blink's pitched higher; Blink speaks, his subtitle is orange.
- **071** F12521–F12720 (200 frames, local 0–199) "Snap": Extreme close-up on a subtitle snapping in on its exact frame, frame counter beside it (transition).

Narration (subtitles appear automatically; start = film frame; dur = spoken length in frames):
- n69 F11785–F11882 (shot 67 local 24–121) narrator: "Synthetic, too. Every line is written down first."
- n70 F11960–F12007 (shot 68 local 19–66) narrator: "Each line gets a start frame."
- n71 F12165–F12225 (shot 69 local 44–104) narrator: "Seconds times thirty gives the frame."
- n72 F12340–F12403 (shot 70 local 19–82) BLINK: "I get my own voice. A little higher."
- n73 F12545–F12626 (shot 71 local 24–105) narrator: "The subtitle snaps in on exactly that frame."

Live code lines (timeline.json livecode):
- id `f0` line `f0 = sec * 30;` shots 69; types from F12141 (done F12167), fade F12290–F12320; bind {} readout {"label":"sec","prop":"--sec","dp":2}
  keys: {"--sec":[{"F":12141,"v":404.67},{"F":12320,"v":410.63,"ease":"linear"}]}
  plan: The 30 stays (it is the frame rate); the readout 'sec' runs in real film time (linear, intentional: it is a clock). f0 = sec*30 is shown under it and the subtitle snaps in when f0 reaches its start frame.

## Scene 12 — Recording  (F12721–F14160, 1440 frames)
Several browser windows record shots in parallel, frame counter races

Music: Fast sixteenth-note arpeggio, driving hats, bass on the beat.

Shots:
- **072** F12721–F12900 (180 frames, local 0–179) "Three browsers": Three browser windows side by side, each recording a different shot, each with its own frame counter.
- **073** F12901–F13080 (180 frames, local 0–179) "The pipeline": Diagram: set time -> screenshot -> ffmpeg -> segment; tokens (frames) travel along the pipes.
- **074** F13081–F13260 (180 frames, local 0–179) "Waiting for the picture": A single frame: the clock is set, the page settles, the shutter closes - slow and precise.
- **075** F13261–F13440 (180 frames, local 0–179) "shot = 72": Live code: 'shot = 72;' counts to 100; Blink rides on top of a growing column of rendered shots.
- **076** F13441–F13620 (180 frames, local 0–179) "No files": Frames stream through a pipe without ever landing on a disk icon; the disk stays empty.
- **077** F13621–F13800 (180 frames, local 0–179) "Segments": Segments stack up like bricks, numbered, each a finished shot.
- **078** F13801–F13980 (180 frames, local 0–179) "Joined": The 100 segments slide together into one long strip, 'concat, no re-encode'.
- **079** F13981–F14160 (180 frames, local 0–179) "Something's wrong": Blink watches a playback monitor; he squints and leans in, one frame looks off (transition to scene 13).

Narration (subtitles appear automatically; start = film frame; dur = spoken length in frames):
- n74 F12745–F12787 (shot 72 local 24–66) narrator: "Then comes the recording."
- n75 F12850–F12937 (shot 72 local 129–216) narrator: "Three browsers at once, each playing its own shot."
- n76 F13090–F13188 (shot 74 local 9–107) narrator: "Nothing runs in real time. Each frame waits for its picture."
- n77 F13320–F13344 (shot 75 local 59–83) BLINK: "Are we there yet?"
- n78 F13460–F13543 (shot 76 local 19–102) narrator: "No frame is ever saved as an image file."
- n79 F13580–F13635 (shot 76 local 139–194) narrator: "They flow straight into the encoder."
- n80 F13820–F13894 (shot 78 local 19–93) narrator: "One hundred segments, joined without loss."
- n81 F14010–F14049 (shot 79 local 29–68) BLINK: "Wait. Something looks wrong."

Live code lines (timeline.json livecode):
- id `shot` line `shot = 72;` shots 75; types from F13281 (done F13299), fade F13410–F13440; bind {"0":"--shot"}
  keys: {"--shot":[{"F":13311,"v":72},{"F":13395,"v":100,"ease":"linear"}]}
  plan: Types F13281-13299. Counts 72 -> 100 (linear, a counter: one shot every 3 frames). Blink rides on top of a column whose height is --shot.

