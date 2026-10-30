# 31_math_third-times-three - Math! 1/3 + 1/3 + 1/3 = 0.9999? (Math Bites #17, 26.7 s)

Three thirds make one - but 0.3333 + 0.3333 + 0.3333 = 0.9999? The long division 1 / 3 has remainder 1 in every step, so the threes never stop; every finite copy 0.33..3 x 3 = 0.99..9 falls short by exactly 10^-n; only the endless version is exact: 0.999... = 1. (A different angle from episode 23, which gave three proofs.)

Final video: `out/31_math_third-times-three.mp4` (1080x1920, 30 fps, 26.67 s, about -14.4 LUFS).

Files: `script.md`, `WORKLOG.md`, `voice_lines.json` + `audio/voice/*.mp3` (voice `river`), `build_audio.py`, `scene.html` / `scene.js`, `work/` (logs incl. masking check, loudness check, stills, MANIFEST), `out/`.
Rebuild: `cd XX_animations && ./make.sh 31_math_third-times-three`
