# Song 2 — shared spec for all builders

Goal: a complete, modern-sounding song (pop / hip-hop / rock crossover, 96 BPM, A minor, ~3:15) in which **every
sound and every note is produced by code** (numpy / scipy / pedalboard). No downloaded models, samples or sound fonts,
no network. Only the vocal takes come from outside (speech models); they are handled by the vocal builder.

Why a rebuild: the first attempt sounded like thin synthwave and had a high, squeaky voice. This version must sound like
a current radio song: punchy trap-influenced drums and 808 bass in the verses, a big rock chorus (live-feeling drums,
distorted guitars, wide synths and strings), warm low male vocals.

## Files and environment

* Code: `/home/user/My-Claude-Work/tools/song2/` (this folder). `structure.py` is the single source of truth for
  tempo, key, form, chords per bar, arrangement (`ARR`), lyric lines and hook melody. Read it first, do not edit it.
  `python structure.py` prints the form.
* Python: `/tmp/claude-0/-home-user-My-Claude-Work/5499eaa0-05e3-580c-9777-18ac2159b91f/scratchpad/sing2/venv/bin/python`
  (numpy, scipy, pyworld, pedalboard, matplotlib, cmudict; ffmpeg is on the PATH). Run your script with
  `-W ignore` from the `tools/song2` folder.
* Audio data root: `/tmp/claude-0/-home-user-My-Claude-Work/5499eaa0-05e3-580c-9777-18ac2159b91f/scratchpad/song2/`
  with `stems/` (your output), `work/` (scratch, previews), `tts/` (spoken takes, vocal builder only).
* Old code you may copy from (read-only): `/home/user/My-Claude-Work/tools/song/instrumental.py` (polyBLEP saw,
  supersaw, drum synths, put-into-bus helper) and `/home/user/My-Claude-Work/tools/song/vocals.py` (WORLD vocoder).
* Do not git-commit, do not edit other builders' files, do not write outside `tools/song2/` and the audio data root.

## Output contract (every builder)

* Each stem is a stereo 44.1 kHz float32 WAV written with `scipy.io.wavfile.write` to `stems/<name>.wav`, exactly
  `structure.TOTAL_SAMPLES` samples long, silence where the part does not play. Peak <= 0.9, no master limiter, keep
  the natural dynamics. The lead does the loudness balancing between stems, so do not spend effort on that.
* Follow `structure.timeline()` / `sections()` exactly: bar positions, chords (`chord`, with the section's key `shift`
  in semitones; chorus3 is transposed +2), `ARR[section]` levels and tags. 0 = silent, 1 = full.
* Provide a CLI: `python <yourmodule>.py` renders everything; `python <yourmodule>.py --only chorus1,verse1` renders
  only those sections (other bars silent) into `work/` for quick checks. Cache nothing that goes stale silently.
* Final answer (max 150 words, English): files written, what the part does per section, measured facts (peak, RMS,
  spectral balance) and the weaknesses you know of. Be factual; you cannot listen, say so where it matters.

## Quality bar (nobody can listen while building, so verify with measurements)

* Check your work with numbers and pictures: render the chorus and a verse first, plot a spectrogram PNG and look at it
  with the Read tool, measure RMS per bar, octave-band balance (target tilt relative to the 1 kHz band:
  63 Hz +4.5, 125 +3.5, 250 +2, 500 +1, 1k 0, 2k -3, 4k -8, 8k -15, 16k -23 dB for the full mix) and clipping.
* Human feel: micro-timing (+-5..12 ms), velocity variation, no two bars identical for long, a fill or variation every
  2-4 bars, section transitions (fills, risers, pickups, cuts to silence), different takes for repeated sections
  (verse2 busier than verse1, chorus2 bigger than chorus1, chorus3 biggest).
* Low end clean: nothing below ~35 Hz except the 808, bass content below ~120 Hz mono, no mud at 200-400 Hz.
  Highs not brittle: avoid aliasing (oversample nonlinear stages by 4x or use polyBLEP), avoid harsh 4-8 kHz.
* The vocal sits at 200 Hz - 4 kHz (male, low). Do not fill that band with dense sustained sounds when the vocal plays:
  pads/guitars/keys should leave room (high-pass / carve, sparser rhythms under rap verses).
* Stereo: kick, snare, 808, bass, lead vocal centre; guitars double-tracked hard left/right; pads, strings, arps wide.
* Use pedalboard (Reverb, Compressor, Distortion, Chorus, Delay, EQ filters) where it helps; synthesize impulse
  responses or room sounds yourself if you need them.

## Roles

**A — `a_drums.py`: drums, 808, fx.** Stems `drums`, `bass808`, `fx`, and `work/kick_times.npy` (array of
[time_s, velocity] for every kick and 808 hit, used for sidechain ducking by the mixer).
Drum kits built by synthesis: a trap kit (tight punchy kick with sub, snappy snare layered with clap and short
reverb, crisp closed hats with 16th/triplet rolls and velocity patterns, open hat, rim, shaker, perc) and a bigger
rock kit for choruses (full snare with room, toms, crash, open 8th hats, anthemic kick pattern). Patterns per `drums`
tag in `ARR`: none, sparse, trap (backbeat on 2 and 4, syncopated kick, hats with rolls), build (snare roll
and rising hats into the chorus), rock, drop (post-chorus: kick + sub only, big gaps), halftime (snare on 3), trap_hard
(double-time hats, extra kicks), fade. Bridge: bars 0-3 halftime, bars 4-7 build. Fills in the last bar of sections.
808: tuned sine/soft-clipped bass following `root_midi`, with slides on chord changes, rests, 1/8 and 1/16 rhythms that
lock to the kick, a short click/harmonics layer so it is audible on small speakers; level follows `ARR.bass808`.
fx tags: ticks (typing / cursor-blink ticks), riser, riser_last, impact, crash, reverse_last, fadeout (also tape stop
or filtered drop into the verse where it fits).

**B1 — `b1_guitars.py`: guitars.** Stems `gtr_dist`, `gtr_clean`. Electric guitar by physical-model synthesis
(Karplus-Strong or a better string model with pick noise, string-to-string detune), chords as power chords (root,
fifth, octave) for `gtr_dist`: palm-muted 8th/16th chugs (pre, verse3), open sustained and strummed power chords
(chorus), double-tracked left/right with independent timing and tuning; amp simulation (high-pass, pre-EQ, oversampled
tanh/asymmetric clipping stages, mid boost, synthesized cabinet IR, noise gate, light room reverb). `gtr_clean`:
arpeggiated or chorus-chord patterns, compressor, chorus/delay (dotted-eighth), occasional hammer-on/slide accents.
Roots and chords from `structure.chord_tones` / `root_midi` (guitar range E2-E5). Levels follow `ARR.gtr_dist`,
`ARR.gtr_clean`. Bridge and intro: clean only. Add fills / pick scrapes / feedback swell at section starts where fitting.

**B2 — `b2_keys.py`: keys, pad, strings.** Stems `keys`, `pad`, `strings`. `keys`: electric-piano (FM/Rhodes style
with tremolo and light drive) comping in rhythmic patterns that leave space for the rap, sustained chords in the bridge.
`pad`: warm detuned-saw pad with slow filter movement, wide, high-passed, with swells into sections. `strings`: ensemble
(bowed saws or additive with ensemble chorus and vibrato) with legato lines: sustained chords, rising lines in pre
choruses, counter-melodies and octave runs in choruses (follow the chord of each bar, use voice leading).
Levels follow `ARR.keys`, `ARR.pad`, `ARR.strings`.

**B3 — `b3_bass_lead.py`: picked bass, lead, arp.** Stems `bass_pick`, `lead`, `arp`. `bass_pick`: electric bass
guitar (string model, pick attack, mild drive, mono) playing 8th-note driving patterns with fills, locked to the kick of
the rock kit in choruses (kick on 1, the "and" of 2, 3; check `a_drums.py` pattern descriptions in SPEC, assume
four-on-the-floor-ish anthemic kicks). `lead`: synth lead (saw/square blend, portamento, vibrato, delay + reverb) that
plays the sung hook melody (`structure.hook_for(bar)`) one octave above the vocal in choruses at `ARR.lead` level, the
two-bar instrumental hook in `post` sections (use chorus bars 0 and 1 of `HOOK["chorus"]`), a short motif in the intro.
`arp`: plucked / bell arpeggios (16th and 8th patterns, ping-pong delay, wide) following the chords at `ARR.arp`.

**C — `c_vocals.py`: vocals (started later, spoken takes arrive in `tts/<line id>.wav`).** See the vocal brief given
to that builder.


## Revision 2 (user feedback: harder hip-hop/rock, fits an animated music video, clearer voice)

Changes in `structure.py`: tempo is now **100 BPM**; guitars also play in the verses (palm-muted riffs, verse3 heavy);
picked bass also in verse2/verse3; new `fx` tags and a `SWING` constant (0.57, 16th swing for the trap verses); `SCENES`
holds the video scene markers. Re-render everything from the new structure (all builders read it).

New fx tags (builder A, stem `sfx` in addition to `fx`): `whoosh` = noise/tonal sweep that rises into the downbeat of the
section (starts about one beat before the bar line, 0.8-1.2 s); `stinger` = short cinematic hit (synth/brass-like hit plus
cymbal swell and a low impact) on the downbeat of a chorus, an animation scene-cut accent; `glitch` = short stutter /
bit-crush / tape-stop fill in the last beat of a bar before a section change; `pixel` = playful square-wave blips and
arpeggio sparkles (retro game / cartoon feel) in intro, post and outro. Keep these tasteful and short, never in the way of
the vocal.

Target sound: harder and more aggressive than version 1: punchier kick and snare (transient preserved, parallel
compression), more 808 weight and saturation, rock chorus louder and denser, heavier tighter guitars with a bit of bite at
2-4 kHz, a catchy signature guitar riff, more call-and-response and hype. Animated-video feel: bright, colourful,
dynamic, lots of clear section accents. The vocal must be clearly intelligible: nothing may sit on top of it in 1-4 kHz
for long (the mixer ducks the competing mids automatically while the lead vocal is active, but arrange sparsely there).
New optional stems: `sfx` (A), `brass` and `glock` (B2).
