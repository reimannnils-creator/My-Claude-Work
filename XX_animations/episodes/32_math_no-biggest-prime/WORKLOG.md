# WORKLOG - The shortest proof that there is no biggest prime

## 1. Idea & hook
A grid of primes ticks by and ends in a question mark in the first seconds; the proof then fits on one screen. Payoff: the surprising factorisation 59 x 509.

## 2. Facts & numbers
Computed in `scene.js` (console.assert): 2 x 3 x 5 x 7 x 11 x 13 = 30030, 30031 mod p = 1 for all six primes, 30031 = 59 x 509, both factors prime and not in the list. The proof shown is Euclid's; note that N = product + 1 is not always prime (here it is not), the argument only needs a prime factor outside the list.

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
e1: the primes tick by during the first sentence, the question mark after the pause; e2: the list boxes during the number list (evenly spread over the sentence); e3: product and "+ 1" while the sentence is spoken; e4: one remainder line every 0.5 s; e5: card 1 on "So it is prime", card 2 after the pause, "THE LIST WAS INCOMPLETE" after the second pause; e6: the factorisation on the first words, the two "new" boxes after the pause; FOLLOW on the last pause.

## 4. Visual design
Black background; header y=320; list boxes 124 x 104 px at y=470; remainder lines 44 px monospace (y 810-1090); cards 860 x 200 px; captions y=1190.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub eleven_multilingual_v2, voice river -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 32_math_no-biggest-prime --stills <times> --out /tmp/s
./make.sh 32_math_no-biggest-prime
```

## 6. Problems & fixes
* First draft had two columns of remainder lines that overlapped -> one column at 44 px.
* Card title and the final red sentence were too wide -> 48 px / 52 px.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): loudest effect under speech is -18.8 dB (e2), all others -19.9 dB or lower.
* Loudness: `work/checks/final_video.txt`; 33.50 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 0.9, 1.8, 3.0, 5.2, 7.2, 9.0, 11.3, 12.2, 14.0, 15.5, 15.8, 17.0, 19.3, 20.5, 22.0, 24.5, 27.0, 28.5, 30.2, 32.0 s, and the contact sheet.
* Open: not listened to by a human.
