"""Word error rate of a transcript against the lyrics (in song order), to check how intelligible the vocal is."""
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import structure as S


def norm(t):
    t = t.lower().replace("5.5", " five point five ").replace("-", " ")
    t = re.sub(r"[^a-z' ]", " ", t)
    return t.split()


def wer(ref, hyp):
    d = list(range(len(hyp) + 1))
    for i, r in enumerate(ref, 1):
        prev, d[0] = d[0], i
        for j, h in enumerate(hyp, 1):
            cur = min(d[j] + 1, d[j - 1] + 1, prev + (r != h))
            prev, d[j] = d[j], cur
    return d[-1] / len(ref)


if __name__ == "__main__":
    ref = norm(" ".join(S.LINES[b["line"]][1] for b in S.timeline() if b["line"]))
    for p in sys.argv[1:]:
        hyp = norm(Path(p).read_text())
        print(f"{Path(p).name}: {len(ref)} Referenzwörter, {len(hyp)} erkannt, Wortfehlerrate {wer(ref, hyp) * 100:.1f} %")
