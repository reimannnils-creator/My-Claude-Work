#!/usr/bin/env python3
"""tools/envelope.py - loudness envelope of a voice line, per film frame.
Prints one character per frame (1/40 s): ' ' quiet ... '#' loud, to find
where words and pauses are, so shots can time things to the spoken words."""
import sys, wave
import numpy as np
for path in sys.argv[1:]:
    w = wave.open(path)
    x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768
    n = w.getframerate() // 40
    rms = [float(np.sqrt(np.mean(x[i:i + n] ** 2))) for i in range(0, len(x), n)]
    db = [20 * np.log10(r + 1e-9) for r in rms]
    chars = ' .:-=+*#'
    line = ''.join(chars[max(0, min(7, int((d + 50) / 6)))] for d in db)
    print(path.split('/')[-1], len(rms), '|' + line + '|')
