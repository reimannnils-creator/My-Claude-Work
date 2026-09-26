## Scene 1 — The cursor  (F1–F960, 960 frames)
Black, terminal appears, cursor blinks, opens its eyes at F720: Blink

Music: Only the 110 Hz root, a sine that fades in from silence; a slow breath of vibrato.

Shots:
- **001** F1–F200 (200 frames, local 0–199) "Power on": Pure black. A phosphor dot ignites in the centre, stretches into a horizontal line (CRT power-on), then opens vertically into the outline of a terminal window.
- **002** F201–F360 (160 frames, local 0–159) "The prompt": Wide, frontal: the terminal window with a prompt line. A small square orange cursor blinks on the beat. Lots of empty space.
- **003** F361–F520 (160 frames, local 0–159) "Close on the cursor": Slow push-in until the prompt text leaves frame left; the cursor is large, off-centre on the right third. Faint scanlines.
- **004** F521–F640 (120 frames, local 0–119) "Side angle": 3D: the prompt line seen from a low side angle (perspective, rotateY), the cursor's blinks leave a trail of faint afterimages along the line.
- **005** F641–F800 (160 frames, local 0–159) "Eyes open": Extreme close-up, cursor fills most of the frame, centred. It stops blinking, holds, and at F720 two pixel eyes open. Blink is born.
- **006** F801–F960 (160 frames, local 0–159) "Hello": Pull back: Blink looks left, right, then at the camera and says hi; the terminal returns around him, he hops up onto the prompt line.

Narration (subtitles appear automatically; start = film frame; dur = spoken length in frames):
- n01 F340–F395 (shot 2 local 139–194) narrator: "This is a cursor. And it's waiting."
- n02 F520–F576 (shot 3 local 159–215) narrator: "It blinks. That's all it can do."
- n03 F745–F789 (shot 5 local 104–148) narrator: "Well. Almost all."
- n04 F850–F856 (shot 6 local 49–55) BLINK: "Hi."

## Scene 2 — The sentence  (F961–F1920, 960 frames)
The film prompt types itself into the terminal, Enter at F1760

Music: The fifth (3/2 = 165 Hz) joins as a soft triangle; slow tremolo; typing clicks from filtered noise.

Shots:
- **007** F961–F1160 (200 frames, local 0–199) "A single sentence": Top of an empty terminal page; the prompt '>' appears and the first words of the film prompt type themselves in. Blink sits small at the edge and watches.
- **008** F1161–F1360 (200 frames, local 0–199) "Words": Tight, tilted close-up on the text as it types, the camera drifts along the line with the caret; words pop slightly as they complete.
- **009** F1361–F1520 (160 frames, local 0–159) "Over the shoulder": Blink in the foreground, large and out of focus-ish on the left (seen from behind), the sentence in the background; his eyes follow the caret.
- **010** F1521–F1740 (220 frames, local 0–219) "The whole sentence": Wide frontal: the full sentence complete, wrapped over lines; the caret waits at the end. A long, calm hold. Blink glances at the Enter key hint.
- **011** F1741–F1920 (180 frames, local 0–179) "Enter": Graphic close-up of a return glyph; at F1760 it flashes orange, the sentence line jumps up and the screen below fills with fast scrolling lines (transition).

Narration (subtitles appear automatically; start = film frame; dur = spoken length in frames):
- n05 F990–F1072 (shot 7 local 29–111) narrator: "This entire film starts with a single sentence."
- n06 F1200–F1256 (shot 8 local 39–95) narrator: "Somebody typed it into a terminal."
- n07 F1420–F1463 (shot 9 local 59–102) BLINK: "That's a lot for one sentence."
- n08 F1600–F1643 (shot 10 local 79–122) narrator: "One key is left."
- n09 F1800–F1819 (shot 11 local 59–78) BLINK: "Here we go."

## Scene 3 — The answer  (F1921–F2880, 960 frames)
The answer streams in; Blink jumps out of the terminal, tilts curiously

Music: The first pulse: a low sine thump on every beat, a triangle bass on the root.

Shots:
- **012** F1921–F2100 (180 frames, local 0–179) "The answer streams": Columns of real code stream upward in dim grey, keywords catching the light in orange; three columns at different speeds (parallax).
- **013** F2101–F2260 (160 frames, local 0–159) "Out of the code": The camera pushes into the stream inside a terminal window; characters gather into an orange block which bursts out through the window frame: Blink jumps out.
- **014** F2261–F2460 (200 frames, local 0–199) "And me": Blink lands on an empty floor line, the terminal now small in the background left. He looks back at it, then at us: 'And me.' Ends tilting his head to -8deg.
- **015** F2461–F2720 (260 frames, local 0–259) "rotate": Live code: 'rotate:-8deg;' types in on the left, Blink large on the right tilts -8 -> 8 -> 0, a protractor arc shows the angle.
- **016** F2721–F2880 (160 frames, local 0–159) "So what's the plan?": Low angle: Blink walks along the floor line, which becomes the axis of a timeline; the camera tilts down to look along it (transition to the plan).

Narration (subtitles appear automatically; start = film frame; dur = spoken length in frames):
- n10 F1950–F2032 (shot 12 local 29–111) narrator: "The answer came from Claude Opus 5.5,"
- n11 F2045–F2105 (shot 12 local 124–184) narrator: "a model made by Anthropic."
- n12 F2140–F2196 (shot 13 local 39–95) narrator: "Not as a video. As code."
- n13 F2300–F2313 (shot 14 local 39–52) BLINK: "And me."
- n14 F2380–F2472 (shot 14 local 119–211) narrator: "Blink came out of that code. Curious, it seems."
- n15 F2560–F2637 (shot 15 local 99–176) narrator: "One line of CSS tilts his head."
- n16 F2745–F2772 (shot 16 local 24–51) BLINK: "So what's the plan?"

Live code lines (timeline.json livecode):
- id `rotate` line `rotate:-8deg;` shots 15; types from F2481 (done F2505), fade F2690–F2720; bind {"0":"--rot"}
  keys: {"--rot":[{"F":2521,"v":-8},{"F":2581,"v":8,"ease":"inOutCubic"},{"F":2641,"v":0,"ease":"outBack"}]}
  plan: Blink already tilts -8 while the line types (F2481-2505). -8 -> 8 in 60 frames (in-out), 8 -> 0 in 60 frames with a small overshoot. Line stays until F2720.

