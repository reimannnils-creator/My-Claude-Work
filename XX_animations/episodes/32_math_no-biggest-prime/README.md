# 32_math_no-biggest-prime - The shortest proof that there is no biggest prime (Math Bites #18, 33.5 s)

Euclid's proof with a concrete example: assume the primes run out with 2, 3, 5, 7, 11, 13; multiply them and add one: 30031; it leaves remainder 1 for every prime on the list, so it is prime or has a prime factor that is not on the list - the list was incomplete (30031 = 59 x 509, two new primes).

Final video: `out/32_math_no-biggest-prime.mp4` (1080x1920, 30 fps, 33.50 s, about -14.4 LUFS).

Files: `script.md`, `WORKLOG.md`, `voice_lines.json` + `audio/voice/*.mp3` (voice `river`), `build_audio.py`, `scene.html` / `scene.js`, `work/` (logs incl. masking check, loudness check, stills, MANIFEST), `out/`.
Rebuild: `cd XX_animations && ./make.sh 32_math_no-biggest-prime`
