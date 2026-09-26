## Scene 4 — The plan  (F2881–F4320, 1440 frames)
A timeline builds up, 100 shot blocks snap into place

Music: Steady pulse, a plucked arpeggio of 1, 5/4, 3/2, 2 in eighths; snaps when blocks land.

Shots:
- **017** F2881–F3040 (160 frames, local 0–159) "A line": A single horizontal line draws itself across the frame with eased speed; ruler ticks drop onto it: 0:00 ... 10:00.
- **018** F3041–F3240 (200 frames, local 0–199) "Sixteen scenes": Sixteen scene segments pop up on the ruler one after another on the beat, numbered 1-16, with their names in small type.
- **019** F3241–F3420 (180 frames, local 0–179) "One hundred shots": 100 shot blocks fall from above in a seeded order and snap into place under the scenes with a little bounce.
- **020** F3421–F3600 (180 frames, local 0–179) "Beats and frames": Zoom into scene 6: its seven shots as blocks with frame counts; a beat grid (20 frames per beat) pulses underneath at 90 BPM.
- **021** F3601–F3840 (240 frames, local 0–239) "const FPS": Live code: 'const FPS = 30;' counts 1 -> 30; 30 boxes fill one second, Blink hops from box to box on the right.
- **022** F3841–F4000 (160 frames, local 0–159) "18,000": A counter races from 0 to 18000 while a dense grid of tiny frame cells fills the screen; 10:00 x 30 = 18000 appears as a formula.
- **023** F4001–F4180 (180 frames, local 0–179) "In all of them": Blink walks along a film strip of frames that scrolls past; in every frame cell a tiny Blink appears as he passes.
- **024** F4181–F4320 (140 frames, local 0–139) "Into a frame": The camera dives into one single frame cell until it fills the screen (zoom transition into scene 5).

Narration (subtitles appear automatically; start = film frame; dur = spoken length in frames):
- n17 F2900–F2928 (shot 17 local 19–47) narrator: "First, a plan."
- n18 F3050–F3136 (shot 18 local 9–95) narrator: "Ten minutes, split into sixteen scenes."
- n19 F3250–F3340 (shot 19 local 9–99) narrator: "One hundred shots, each one snapping into place."
- n20 F3440–F3511 (shot 20 local 19–90) narrator: "The music runs at ninety beats per minute."
- n21 F3535–F3612 (shot 20 local 114–191) narrator: "One beat is exactly twenty frames."
- n22 F3785–F3838 (shot 21 local 184–237) narrator: "Thirty frames make one second."
- n23 F3890–F3965 (shot 22 local 49–124) narrator: "Ten minutes make eighteen thousand frames."
- n24 F4050–F4076 (shot 23 local 49–75) BLINK: "And I'm in all of them."
- n25 F4200–F4250 (shot 24 local 19–69) narrator: "But not one of them is a picture."

Live code lines (timeline.json livecode):
- id `fps` line `const FPS = 30;` shots 21; types from F3621 (done F3649), fade F3810–F3840; bind {"0":"--fps"}
  keys: {"--fps":[{"F":3661,"v":1},{"F":3777,"v":30,"ease":"linear"}]}
  plan: Types F3621-3649 (the number shows the live value 1). Counts 1 -> 30 linearly (intentional: a counter), one step every 4 frames, F3661-3777, ending on the verbatim 30. 30 boxes fill one second; Blink stands on box number --fps.

## Scene 5 — A web page  (F4321–F5760, 1440 frames)
Zoom out of the image: it sits inside a browser window, next to it the shot file's source

Music: Warm filtered sawtooth pad on 1 - 5/4 - 3/2, hi-hat ticks on the off-beats.

Shots:
- **025** F4321–F4500 (180 frames, local 0–179) "It's a web page": Starts full-frame on Blink standing in a scene; zooms out to reveal the frame is the viewport of a browser window with an address bar.
- **026** F4501–F4680 (180 frames, local 0–179) "The source": Split screen: the browser slides left, the shot's HTML source slides in on the right and scrolls to its @keyframes.
- **027** F4681–F4860 (180 frames, local 0–179) "Keyframe and curve": One keyframe rule is highlighted; the easing curve of that rule is drawn beside it and a dot runs along it while Blink moves in sync.
- **028** F4861–F5040 (180 frames, local 0–179) "One hundred files": Pull back: a 10x10 wall of little browser windows, shots/001.html ... shots/100.html, each with its own tiny animation.
- **029** F5041–F5220 (180 frames, local 0–179) "?f=120": An address bar types 'shots/033.html?f=120'; the page below freezes on exactly that frame, a frame number badge appears.
- **030** F5221–F5400 (180 frames, local 0–179) "Stop the clock": A big clock face sweeps, then stops; the hand is dragged by code to exact positions, a readout shows __t in ms.
- **031** F5401–F5580 (180 frames, local 0–179) "transition": Live code: 'transition:none;' - Blink stops gliding and moves in hard frame steps, with onion-skin ghosts of each frame.
- **032** F5581–F5760 (180 frames, local 0–179) "Click": Shutter rhythm: each frame flashes, gets captured and flies into a stack; the stack becomes Blink at the centre (transition to scene 6).

Narration (subtitles appear automatically; start = film frame; dur = spoken length in frames):
- n26 F4345–F4426 (shot 25 local 24–105) narrator: "Look closer. This frame is a web page."
- n27 F4525–F4580 (shot 26 local 24–79) narrator: "Next to it is the file that draws it."
- n28 F4705–F4776 (shot 27 local 24–95) narrator: "Each movement is a keyframe and a curve."
- n29 F4890–F4970 (shot 28 local 29–109) narrator: "One hundred files. Each one an animation."
- n30 F5070–F5145 (shot 29 local 29–104) narrator: "And every moment of them is a web page."
- n31 F5245–F5303 (shot 30 local 24–82) narrator: "Recording in real time would stutter."
- n32 F5350–F5419 (shot 30 local 129–198) narrator: "So time is stopped, and set by hand."
- n33 F5470–F5530 (shot 31 local 69–129) BLINK: "No transitions. No surprises."
- n34 F5605–F5675 (shot 32 local 24–94) narrator: "Set the time. Take a picture. Next frame."

Live code lines (timeline.json livecode):
- id `transition` line `transition:none;` shots 31; types from F5421 (done F5451), fade F5550–F5580; bind {} highlight {"token":"none"} bindText {"--tr":"none"}
  keys: {}
  plan: No number in this line: the orange token is the keyword 'none', written to Blink as --tr and read back. From F5460 Blink only moves in whole frame steps (no in-between), onion-skin ghosts show each frame.

