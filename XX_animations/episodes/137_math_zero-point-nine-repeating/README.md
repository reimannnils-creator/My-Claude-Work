# 137_math_zero-point-nine-repeating - Is 0.999... = 1? (1/3 proof + shrinking gap)

Clean look v2 (`pipeline/cleankit.js`, no neon pink/blue; owner 05.12.): two infinite decimals (0.999... vs 1.000...), unit bar in thirds, 1/3 = 0.333..., x3 flips every digit 3 -> 9 and fills the bar, 3/3 = 1; then the gap 1 - 0.99..9 = 10^-n shrinks to scale until the dots merge, zeros stream, '= 0'. 27 s.

Facts: 1/3 = 0.333..., 3 * 1/3 = 1, and 1 - sum_{k<=n} 9*10^-k = 10^-n -> 0 (asserted with Fractions in build_audio.py).
Rebuild: `./make.sh 137_math_zero-point-nine-repeating`. Scheduled via Zernio for Sun 06.12.2026 (see youtube/WEEK_LOG.md). Rendered with the encoder settings crf 14, preset slow, tune animation, bt709.
Voices (owner: no female narrator): storm (narrator, male) via Claude Hub ElevenLabs (eleven_multilingual_v2).
