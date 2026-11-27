import math
SR = 44100
def render(freq, dur, gain=0.5, wave='sine', sweep=None):
    n = max(1, int(dur * SR)); phase = 0.0; attack = min(0.005, dur * 0.2); fade = min(0.012, dur * 0.3); out = []
    for i in range(n):
        t = i / SR; f = freq + (sweep - freq) * (t / dur) if sweep else freq; phase += 2 * math.pi * f / SR
        v = math.sin(phase) if wave == 'sine' else ((2 / math.pi) * math.asin(math.sin(phase)) if wave == 'triangle' else 0.75 * math.sin(phase) + 0.2 * math.sin(2 * phase) + 0.05 * math.sin(3 * phase))
        env = t / attack if t < attack else math.exp(-3.2 * (t - attack) / max(0.001, dur - attack))
        rem = dur - t
        if rem < fade: env *= max(0, rem / fade)
        out.append(max(-1, min(1, v * env * gain)))
    return out
tests = [(880, .03, .22), (523.25, .07, .45), (783.99, .16, .5), (220, .11, .5, 'triangle'), (300, .32, .35, 'soft', 900), (1046.5, .3, .5, 'soft'), (330, .28, .45, 'triangle', 200)]
for t in tests:
    s = render(*t); peak = max(abs(x) for x in s); print(t[:3], 'Spitze %.2f' % peak, 'Ende %.4f' % abs(s[-1]), 'Start %.4f' % abs(s[0]))
    assert peak <= 1.0 and abs(s[-1]) < 0.02
print('ok')
