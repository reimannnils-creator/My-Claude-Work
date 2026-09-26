## Scene 7 — Motion  (F6961–F8160, 1200 frames)
Blink glides, the S-curve of acceleration next to him

Music: 3:4 polyrhythm: a plucked voice in threes against a woodblock in fours per bar.

Shots:
- **040** F6961–F7140 (180 frames, local 0–179) "Like a machine": Blink glides across the frame at constant speed, stiff; a speed readout stays flat; a metronome-like tick.
- **041** F7141–F7300 (160 frames, local 0–159) "Speed up, slow down": Same glide, eased; next to him a graph of position over time draws an S-curve, a dot riding it.
- **042** F7301–F7500 (200 frames, local 0–199) "translate": Live code: 'translate:240px 0;' 0 -> 240 with ease-in-out; an S-curve plot on the right is drawn from the same value.
- **043** F7501–F7660 (160 frames, local 0–159) "Onion skin": Top view: ghosts of Blink every 4 frames show the spacing - tight at both ends, wide in the middle.
- **044** F7661–F7820 (160 frames, local 0–159) "Five curves": Five small Blinks race in lanes, each with a different easing (linear, in, out, in-out, back), labelled.
- **045** F7821–F8000 (180 frames, local 0–179) "Overshoot": The camera follows Blink who glides and settles with a little overshoot and wobble; motion lines.
- **046** F8001–F8160 (160 frames, local 0–159) "Watch this": Blink stops at a marked spot, crouches in anticipation (squash) - the frame is ready for the jump (transition).

Narration (subtitles appear automatically; start = film frame; dur = spoken length in frames):
- n39 F6990–F7026 (shot 40 local 29–65) narrator: "Now, motion."
- n40 F7060–F7149 (shot 40 local 99–188) narrator: "At constant speed, Blink moves like a machine."
- n41 F7175–F7248 (shot 41 local 34–107) narrator: "Real things speed up, then slow down."
- n42 F7390–F7453 (shot 42 local 89–152) narrator: "That S-shaped curve is called easing."
- n43 F7530–F7606 (shot 43 local 29–105) BLINK: "Slow in, slow out. Very relaxing."
- n44 F7690–F7765 (shot 44 local 29–104) narrator: "Five curves. Five different characters."
- n45 F7850–F7918 (shot 45 local 29–97) narrator: "A little overshoot makes it feel alive."
- n46 F8030–F8062 (shot 46 local 29–61) BLINK: "Okay. Watch this."

Live code lines (timeline.json livecode):
- id `glide` line `translate:240px 0;` shots 42; types from F7321 (done F7355), fade F7470–F7500; bind {"0":"--x"}
  keys: {"--x":[{"F":7321,"v":0},{"F":7381,"v":0},{"F":7461,"v":240,"ease":"inOutCubic"}]}
  plan: Types F7321-7355; the number shows the live value 0. Glides 0 -> 240 over F7381-7461 (80 frames, ease-in-out) and ends on the verbatim value. The S-curve plot is drawn from the same value.

## Scene 8 — Gravity  (F8161–F9360, 1200 frames)
Jump as a parabola, landing with squash

Music: Bouncy bass on root and fifth; jumps are square waves with falling pitch, landings are low sine impulses.

Shots:
- **047** F8161–F8320 (160 frames, local 0–159) "The jump": Side view: Blink jumps; a dotted trail marks his position every frame and forms a parabola.
- **048** F8321–F8500 (180 frames, local 0–179) "An equation": Graph paper: the parabola y = v*t - g*t^2/2 plots itself, with the formula; Blink rides the curve.
- **049** F8501–F8700 (200 frames, local 0–199) "translate y": Live code: 'translate:0 -160px;' 0 -> -160 -> 0; a height gauge on the right shows the value.
- **050** F8701–F8860 (160 frames, local 0–159) "scale": Live code: 'scale:1.3 0.7;' - landing slowed down, Blink squashes 1 1 -> 1.3 0.7 -> 1 1; bounding box guides.
- **051** F8861–F9020 (160 frames, local 0–159) "Floor level": Low camera at floor level: a landing in slow motion, with squash and stretch phases labelled (stretch, contact, squash, recover).
- **052** F9021–F9200 (180 frames, local 0–179) "Bounces": Wide: a series of decreasing bounces, each landing sends a ripple along the floor.
- **053** F9201–F9360 (160 frames, local 0–159) "Up there": Blink jumps high; the camera tilts up with him into black sky, first stars appear (transition).

Narration (subtitles appear automatically; start = film frame; dur = spoken length in frames):
- n47 F8190–F8255 (shot 47 local 29–94) narrator: "When Blink jumps, that's not a drawing."
- n48 F8300–F8345 (shot 47 local 139–184) narrator: "It's an equation for gravity."
- n49 F8575–F8670 (shot 49 local 74–169) narrator: "Up by one hundred sixty pixels. Then gravity wins."
- n50 F8745–F8835 (shot 50 local 44–134) narrator: "Landing, he squashes. Wider, and flatter."
- n51 F8890–F8938 (shot 51 local 29–77) BLINK: "It doesn't hurt. It's just math."
- n52 F9045–F9108 (shot 52 local 24–87) narrator: "Every bounce loses a little energy."
- n53 F9230–F9259 (shot 53 local 29–58) BLINK: "Whoa. Look up there."

Live code lines (timeline.json livecode):
- id `jump` line `translate:0 -160px;` shots 49; types from F8511 (done F8547), fade F8680–F8700; bind {"1":"--y"}
  keys: {"--y":[{"F":8511,"v":0},{"F":8571,"v":0},{"F":8601,"v":-160,"ease":"outQuad"},{"F":8631,"v":0,"ease":"inQuad"},{"F":8641,"v":0},{"F":8656,"v":-80,"ease":"outQuad"},{"F":8671,"v":0,"ease":"inQuad"}]}
  plan: Types F8511-8547 showing 0. Jump F8571-8631: out-quad up to -160, in-quad down (an exact parabola). A small second hop to -80.
- id `squash` line `scale:1.3 0.7;` shots 50; types from F8711 (done F8737), fade F8830–F8860; bind {"0":"--sx","1":"--sy"}
  keys: {"--sx":[{"F":8711,"v":1},{"F":8771,"v":1},{"F":8791,"v":1.3,"ease":"outCubic"},{"F":8821,"v":1,"ease":"outBack"}],"--sy":[{"F":8711,"v":1},{"F":8771,"v":1},{"F":8791,"v":0.7,"ease":"outCubic"},{"F":8821,"v":1,"ease":"outBack"}]}
  plan: Types F8711-8737. Blink drops in and touches the floor at F8771; squash to 1.30 0.70 by F8791, recovers with overshoot to 1 1 by F8821. Two decimals so Blink is never drawn in visible steps.

## Scene 9 — The seed  (F9361–F10320, 960 frames)
Starfield from a seed; 42 to 43 rearranges everything, back to 42: identical

Music: A bell pattern chosen by seeded(42); it changes with seed 43 and returns identically with 42.

Shots:
- **054** F9361–F9560 (200 frames, local 0–199) "Stars": A starfield fades in star by star; a small Blink sits on a horizon line looking up.
- **055** F9561–F9760 (200 frames, local 0–199) "seeded": Live code: 'rnd = seeded(42);' left; Blink on the right looks at the brightest star chosen by the same seed.
- **056** F9761–F9920 (160 frames, local 0–159) "43": 42 -> 43: every star flies to a new position, Blink's gaze follows a new brightest star.
- **057** F9921–F10120 (200 frames, local 0–199) "Back to 42": 43 -> 42: the stars return exactly; a check overlay compares positions: 0 differences.
- **058** F10121–F10320 (200 frames, local 0–199) "Stars to samples": The stars drop onto a horizontal axis and become the sample points of a wave (transition to scene 10).

Narration (subtitles appear automatically; start = film frame; dur = spoken length in frames):
- n54 F9390–F9448 (shot 54 local 29–87) narrator: "These stars look random. They're not."
- n55 F9640–F9720 (shot 55 local 79–159) narrator: "They grow from a seed: the number forty-two."
- n56 F9790–F9874 (shot 56 local 29–113) narrator: "Change it to forty-three, and every star moves."
- n57 F9955–F10026 (shot 57 local 34–105) narrator: "Back to forty-two. Every star comes home."
- n58 F10140–F10211 (shot 58 local 19–90) BLINK: "Same seed, same sky. Every time."

Live code lines (timeline.json livecode):
- id `seed` line `rnd = seeded(42);` shots 55,56,57; types from F9601 (done F9633), fade F10080–F10120; bind {"0":"--seed"}
  keys: {"--seed":[{"F":9601,"v":42},{"F":9820,"v":42},{"F":9821,"v":43,"ease":"step"},{"F":9980,"v":43},{"F":9981,"v":42,"ease":"step"}]}
  plan: Types F9601-9633. 42 until F9820, 43 from F9821 (stars rearrange), 42 again from F9981 (identical). Stars and Blink's gaze are generated from --seed read back from Blink.

