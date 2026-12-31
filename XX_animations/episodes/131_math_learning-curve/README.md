# 131_math_learning-curve - Why does learning feel slower over time? (neon style, Math)

Skill = ln(1 + hours): the first hour adds ln 2 = 0.69, the tenth hour only ln(11/10) = 0.10; the curve flattens but a logarithm is unbounded (ln(1 + h) = 2.5 at h = 11.2 and keeps growing), so progress is still rising, it just gets harder to see. 23 s.

Facts: ln 2 = 0.693; ln 11 - ln 10 = 0.0953; e^2.5 - 1 = 11.18.
Rebuild: `./make.sh 131_math_learning-curve`. Scheduled via Zernio: Sat 05.12. (see youtube/WEEK_LOG.md). Rendered with the upgraded encoder (crf 14, preset slow, tune animation, bt709).
Look: pipeline/neonkit.js (black background, additive neon strokes, soft bloom, hook question on top, word-by-word captions, tiny watermark). Voice: storm via Claude Hub ElevenLabs (eleven_multilingual_v2).
