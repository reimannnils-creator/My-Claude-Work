# Episode guide: how a video in `XX_animations` is built

Every video lives in **one self-contained folder** `episodes/NN_name/`. Everything needed to understand, rebuild and fix it is in there.

## Required folder layout

```
episodes/NN_name/
  README.md           what the video is, one-paragraph idea, index of every file in the folder
  WORKLOG.md          chronological record of ALL work steps (template below)
  script.md           narration + storyboard table + upload title/description/tags + fact notes
  voice_lines.json    every spoken line: text, voice, speed, model, ElevenLabs file id, sha256, seconds (written by pipeline/fetch_voice.py)
  build_audio.py      timeline + events + sound mix        (writes timeline.json, audio/mix.wav, work/stems/*)
  scene.html scene.js the animation (canvas, pure function of time)
  [textures.list]     only for Minecraft videos: name -> original texture path
  textures.js         generated (data URIs of the textures)
  timeline.json       generated: cue times of every voice line + all events (single source of truth for picture AND sound)
  audio/voice/*.mp3   the spoken lines (source)       audio/mix.flac  final mix (lossless)
  assets/textures/**  own copies of the Minecraft textures used (Minecraft videos)
  work/logs/*.log     build_audio.log (contains the masking check), render.log, stills.log, textures.log
  work/checks/final_video.txt   duration, resolution, loudness of the delivered file
  work/stems/*.mp3    voice / sfx / music exactly as mixed
  work/stills/*.png + contact_sheet.png   12 evenly spaced frames
  work/MANIFEST.sha256   checksums of every file
  out/NN_name.mp4     the video
```

`./make.sh NN_name` (run in `XX_animations/`) produces everything under `audio/`, `work/`, `out/`. `./make.sh NN_name --stills 2,5,9 --out /tmp/x` renders only preview frames (fast, use it while iterating). **Never hand-edit generated files.**

## WORKLOG.md template (fill every section, in order, with real numbers)

1. **Idea & hook**: what the viewer sees/hears in the first second, the single aha, the punchline.
2. **Facts & numbers**: every claim, how it was verified (paste the python one-liner and its output).
3. **Script & timing**: line ids, durations, detected pauses (from `work/logs/build_audio.log` / `timeline.json`), which event hangs on which word.
4. **Visual design**: layout (y positions), colours, what moves when, why.
5. **Build steps**: the exact commands you ran, in order.
6. **Problems & fixes**: for each problem: symptom -> cause -> fix (including things that looked wrong in stills).
7. **Final checks**: masking report (all lines), loudness, duration, stills reviewed (list the times), open points.

## Pipeline API (read the files, do not rewrite them)

* `pipeline/engine.js` (always loaded): canvas `ctx` 1080x1920, `TL` (= timeline.json), `cue(id)`, `prog`, `clamp`, `lerp`, `ease.{inOut,out,in,outBack,outElastic,outBounce}`, `rng(seed)`, `text(s,x,y,{size,color,glow,glowBlur,alpha,align,stroke,strokeW,font,weight})`, `measure`, `glowLine`, `glowCircle`, `roundRect`, `buildCaptions([{cue,text}])` + `drawCaptions(caps,t,{y,size,maxW,hi,strokeW})` (karaoke captions snapped to detected pauses), `drawStick(...)` stickman, `MONO`, `FONT`. The page must define `function draw(t)`.
* `pipeline/mathkit.js` (math videos): colours `Y G R B`, `win`, `ring`, `textRuns`, `popIn/withPop`, `dot`, `line`, `polyline`, `drawScenes(t,[[fn,a,b],...])` cross-fades, `followPill`.
* `pipeline/audio_lib.py`: `build_timeline(HERE, SEQUENCE)` (SEQUENCE items: `{"id","pause":s}`, `{"id","voice":"voice/x.mp3","gap":s}`, `{"id","voice":...,"over":cue,"offset":s}`), `write_timeline(HERE,cues,total,events)`, `Mixer` (`add_voice`, `add_sfx`, `set_music`, `masking_report(cues,duck_sfx)`, `render(duck,duck_sfx)`), `export_stems(mx, dir)`, `master()`, sounds `sfx_tick/pop/ding/sparkle/thud/hit/break/xp/cricket`, `whistle`, music `music_math(total,bpm,seed)`, `music_minecraft`.
* Templates to copy: `episodes/04_math_axioms/` (calm math, no stickman) and `episodes/05_minecraft_java-vs-bedrock/` (Minecraft).

## Style rules (hard requirements)

* **Math Bites:** pure black background, colours yellow `#FFD60A`, light green `#7CFF6B`, red `#FF3B30`, blue `#3EA6FF` only, **no stickman**, brand tags `XX_animations` (alpha .38, y=96) and `MATH BITES #n` (y=146). English narration, ElevenLabs voice `river` (already generated, do not regenerate). Captions `y=1190, size=64`. Keep important content between y=250 and y=1100 (Shorts UI covers the bottom ~330 px and the top ~250 px).
* **Hook in the first second** (title card or the striking visual at t=0), **one aha**, **a punchline/clear payoff at the end**, then "Follow for more". Target length <= 45 s (what the voice lines give).
* **Show real examples with real numbers computed in code**, never invented numbers on screen.
* **Sound:** tonal accents only (`tick/pop/ding/sparkle/thud`), **no noise-based effects** (the user dislikes hiss). `SFX_LEVEL = 0.3`, `DUCK_SFX = 0.9`, chimes go *after* a word, never on it. The `masking_report` must show every spoken line at **<= -9 dB** (aim for <= -10). Music: `music_math(total+0.6, bpm=58, seed=...)` scaled to RMS 0.02, `duck=0.5`.
* Animations calm and readable, no flashing.
* Do not use emoji glyphs in the canvas (fonts lack them).

## Verification before you call a video done

1. `./make.sh NN_name --stills t1,t2,... --out <scratch dir>` at every event (hook, each new idea, end) and look at the images (contact sheet via `python3 pipeline/contact_sheet.py <dir> <out.png> 5 330`). Check: nothing overlaps, nothing clipped at the edges, text readable, captions don't collide with content.
2. `./make.sh NN_name` (full build). Read `work/logs/build_audio.log` (masking), `work/checks/final_video.txt` (loudness about -14 LUFS, true peak <= -1.5 dBFS), open `work/stills/contact_sheet.png`.
3. Check that picture and sound sync: events come from `timeline.json`, so verify a few by computing from the log.
4. WORKLOG.md, README.md, script.md complete.

## Licence note

Minecraft textures are Mojang's property; they are copied into `assets/textures` of the episodes that use them for reproducibility. Use only under Mojang's guidelines for videos / fan content.
