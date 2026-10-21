"""Text -> Chunks für die Synthese: Absätze, Sätze, Klauseln (max. ~25 Wörter) mit Pausenlängen aus der Interpunktion.

Arbeitet auf rohem **und** auf normalisiertem Text (``stimme.text.normalize`` verwirft Anführungszeichen und vereinheitlicht
Interpunktion): Abkürzungspunkte (``z. B.``, ``Dr.``, ``usw.``), Initialen (``A. Merkel``), Ordinalzahlen/Datum (``3. Oktober``),
Dezimal-/Uhrzeitpunkte (``14.30``) und Auslassungspunkte sind keine Satzenden; Schlussanführungszeichen bleiben beim Satz.
"""
from __future__ import annotations

import re
from dataclasses import dataclass

# Pause NACH dem Chunk in ms, nach dem letzten Satzzeichen des Chunks
PAUSE_MS: dict[str, int] = {".": 380, "!": 380, "?": 400, ":": 260, ";": 260, ",": 170, "": 100, "paragraph": 800}

_CLOSERS = "\"'”’“‘»«)]›"  # „…“ schließt im Deutschen mit “ (steht direkt nach dem Satzzeichen)
_OPENERS = "\"'„“‚‘»«([›"
_TERMINAL = ".!?…"

# Abkürzungen, nach denen nie ein Satz endet (klein, ohne Punkte)
_ABBR = {
    "z.b", "d.h", "u.a", "o.ä", "u.ä", "v.a", "i.d.r", "s.o", "s.u", "i.a", "z.t", "z.zt", "u.u", "e.v", "a.d", "i.v", "m.a.w",
    "bzw", "ca", "dr", "prof", "nr", "hr", "fr", "frl", "st", "str", "vgl", "ggf", "inkl", "evtl", "mio", "mrd", "tel", "abb",
    "bspw", "sog", "max", "min", "jh", "jhd", "geb", "gest", "ev", "kath", "bsp", "zzgl", "vs", "co", "dipl", "ing", "jr", "sen",
    "mr", "mrs", "ms", "hrsg", "aufl", "bd", "kap", "anm", "lt", "lfd", "pkt", "bes", "ggü", "mind", "ehem", "zus", "röm",
    "geb", "verh", "dt", "engl", "frz", "ital", "lat", "gr", "abs", "art", "fa", "no", "mwst", "ust", "kfz", "pkw", "lkw",
}
# Abkürzungen, die häufig ein Satz beschließen: Satzende nur, wenn ein Großbuchstabe folgt
_ABBR_MAYBE_FINAL = {"usw", "etc", "u.a.m", "ff", "f", "u.v.m", "u.s.w", "evtl", "o.ä", "u.ä"}
_MONTHS = {"januar", "februar", "märz", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "dezember",
           "jänner"}
_CONJ = {"und", "oder", "aber", "sondern", "denn", "dass", "weil", "wenn", "als", "damit", "sodass", "obwohl", "während",
         "bevor", "nachdem", "ob", "doch", "sowie", "dann", "wo", "wie", "der", "die", "das", "den", "dem", "mit", "für",
         # Englisch (Stimme "ljspeech"); keine Überschneidung mit häufigen deutschen Wörtern
         "and", "but", "or", "which", "that", "when", "while", "because", "although", "though", "if", "with", "for", "where",
         "whereas", "unless", "until", "after", "before", "whether", "since"}

_RUN = re.compile(r"(\.{2,}|…+|[.!?]+)([" + re.escape(_CLOSERS) + r"]*)")
_WS = re.compile(r"\s+")


@dataclass(frozen=True)
class Chunk:
    text: str  # sprechbarer Text, endet mit Satzzeichen
    pause_ms: int  # Pause nach dem Chunk
    kind: str  # "sentence" | "clause" | "hard" | "paragraph"


def words(text: str) -> list[str]:
    return text.split()


def is_speakable(text: str) -> bool:
    return any(ch.isalnum() for ch in text)


def _clean(text: str) -> str:
    text = "".join(" " if (ord(ch) < 32 and ch not in "\n") else ch for ch in text)
    return text.replace(" ", " ").replace("​", "")


def split_paragraphs(text: str) -> list[str]:
    """Absätze = durch Leerzeilen getrennte Blöcke. Einfache Zeilenumbrüche werden zu Leerzeichen; fehlt am Zeilenende ein
    Satzzeichen und beginnt die nächste Zeile groß (Überschrift/Listenpunkt), entsteht ein Punkt (Pause)."""
    text = _clean(text).replace("\r\n", "\n").replace("\r", "\n")
    out: list[str] = []
    for block in re.split(r"\n\s*\n+", text):
        cur = ""
        for ln in (x.strip() for x in block.split("\n")):
            if not ln:
                continue
            if cur and cur[-1] not in _TERMINAL + ",;:-" + _CLOSERS and not ln[0].islower():
                cur += "."
            cur = f"{cur} {ln}".strip()
        if cur:
            out.append(_WS.sub(" ", cur))
    return out


def _token_before(text: str, pos: int) -> str:
    """Wort direkt vor ``pos`` (ohne führende Öffner)."""
    s = pos
    while s > 0 and not text[s - 1].isspace():
        s -= 1
    return text[s:pos].lstrip(_OPENERS)


def _next_char(text: str, pos: int) -> str:
    j = pos
    while j < len(text) and text[j].isspace():
        j += 1
    return text[j] if j < len(text) else ""


def _next_word(text: str, pos: int) -> str:
    m = re.match(r"\s*[" + re.escape(_OPENERS) + r"]*([^\W\d_]+|\d+)", text[pos:])
    return m.group(1) if m else ""


def _is_boundary(text: str, m: re.Match) -> bool:
    run, closers = m.group(1), m.group(2)
    end = m.end()
    if end >= len(text):
        return True
    if not text[end].isspace():  # 14.30 / www.x.de / 3.5 / "Hallo?!Wer"
        return False
    nxt = _next_char(text, end)
    if not nxt:
        return True
    starts_new = nxt.isupper() or nxt.isdigit() or nxt in _OPENERS
    if run in ("!", "?", "!?", "?!", "!!", "??") or (run and run[0] in "!?"):
        return starts_new or not closers
    if run.startswith("..") or run.startswith("…"):
        return nxt.isupper()
    # einzelner Punkt
    tok = _token_before(text, m.start(1))
    low = tok.lower().rstrip(".")
    if low in _ABBR_MAYBE_FINAL:
        return nxt.isupper()
    if low in _ABBR:
        return False
    if len(tok) == 1 and tok.isalpha():  # Initiale / "z. B."
        return False
    if tok.isdigit():  # Ordinalzahl/Datum vs. Jahr/Menge am Satzende
        if _next_word(text, end).lower() in _MONTHS:
            return False
        return nxt.isupper() and int(tok) > 31
    return starts_new


def split_sentences(text: str) -> list[str]:
    """Teilt einen Absatz in Sätze; Schlussanführungszeichen bleiben beim Satz, Abkürzungs-/Ordinalpunkte trennen nicht."""
    text = _WS.sub(" ", _clean(text)).strip()
    if not text:
        return []
    out, start = [], 0
    for m in _RUN.finditer(text):
        if _is_boundary(text, m):
            out.append(text[start:m.end()].strip())
            start = m.end()
    if text[start:].strip():
        out.append(text[start:].strip())
    return [s for s in out if s]


def _candidates(sentence: str) -> list[int]:
    """Schnittpositionen (Index NACH dem Satzzeichen) für Klauselgrenzen."""
    cands = [m.end() for m in re.finditer(r"[,;:](?=\s)", sentence)]
    cands += [m.end() for m in re.finditer(r"\s[–—-]\s", sentence)]
    return sorted(set(cands))


def _hard_split(sentence: str) -> tuple[str, str]:
    ws = sentence.split()
    mid = len(ws) // 2
    lo, hi = max(3, int(len(ws) * 0.35)), min(len(ws) - 3, int(len(ws) * 0.65))
    best = mid
    for i in range(lo, hi + 1):  # bevorzugt vor Konjunktion/Artikel nahe der Mitte
        if ws[i].lower() in _CONJ and abs(i - mid) < abs(best - mid) + (0 if ws[best].lower() in _CONJ else 10**6):
            best = i
    left, right = " ".join(ws[:best]), " ".join(ws[best:])
    return left, right


def split_clauses(sentence: str, max_words: int = 25) -> list[tuple[str, str]]:
    """Zerlegt zu lange Sätze rekursiv an Komma/Semikolon/Doppelpunkt/Strich (balanciert), sonst hart.

    Liefert ``(Text, Art)``; Art ``clause`` (an Interpunktion), ``hard`` (ohne Interpunktion geteilt) oder ``sentence`` (letzter Teil).
    """
    sentence = sentence.strip()
    if len(words(sentence)) <= max_words:
        return [(sentence, "sentence")]
    best, best_cost = None, None
    for pos in _candidates(sentence):
        left, right = sentence[:pos].strip(), sentence[pos:].strip()
        nl, nr = len(words(left)), len(words(right))
        if nl < 3 or nr < 3 or not is_speakable(left) or not is_speakable(right):
            continue
        if best_cost is None or abs(nl - nr) < best_cost:
            best, best_cost = (left, right), abs(nl - nr)
    kind = "clause"
    if best is None:
        left, right = _hard_split(sentence)
        best, kind = (left.rstrip(" ,;:-") + ",", right), "hard"
    head = split_clauses(best[0], max_words)
    head[-1] = (head[-1][0], kind)
    return head + split_clauses(best[1], max_words)


def _terminal_char(text: str) -> str:
    t = text.rstrip(_CLOSERS + " ")
    return t[-1] if t and t[-1] in ".!?,;:" else ""


def _finish(text: str, kind: str) -> tuple[str, int]:
    """Stellt sicher, dass der Chunk mit Satzzeichen endet (für die Intonation), und liefert die Pause danach."""
    t = text.strip()
    core = t.rstrip(_CLOSERS + " ")
    if core.endswith("…") or core.endswith(".."):
        core = core.rstrip(".…") + "."
        t = core + t[len(t.rstrip(_CLOSERS + " ")):]
    if kind == "hard":
        return t, PAUSE_MS[""]
    last = core[-1] if core else ""
    if last in ".!?,;:":
        return t, PAUSE_MS[last]
    if last == "-":
        return core.rstrip("- ") + ",", PAUSE_MS[","]
    return t + ".", PAUSE_MS["."]


def plan_chunks(paragraph: str, max_words: int = 25, first_max_words: int | None = None) -> list[Chunk]:
    """Chunks eines (normalisierten) Absatzes; ``first_max_words`` begrenzt nur den allerersten Chunk (kurze Latenz)."""
    chunks: list[Chunk] = []
    for sent in split_sentences(paragraph):
        if not is_speakable(sent):
            continue
        limit = first_max_words if (first_max_words and not chunks) else max_words
        parts = split_clauses(sent, limit)
        # nach dem ersten, kürzeren Chunk gilt für den Rest des ersten Satzes wieder das normale Limit
        if first_max_words and not chunks and len(parts) > 1:
            head, rest = parts[0], parts[1:]
            merged = " ".join(t for t, _ in rest)
            parts = [head] + (split_clauses(merged, max_words) if len(words(merged)) > max_words else [(merged, rest[-1][1])])
        for text, kind in parts:
            if not is_speakable(text):
                continue
            t, pause = _finish(text, kind)
            chunks.append(Chunk(t, pause, kind if kind != "sentence" else "sentence"))
    return chunks


def plan_text(text: str, normalize=None, max_words: int = 25, first_max_words: int | None = None) -> list[Chunk]:
    """Rohtext -> Chunks: Absätze, ``normalize`` je Absatz (optional), Sätze/Klauseln; Absatzende bekommt die lange Pause."""
    chunks: list[Chunk] = []
    paras = split_paragraphs(text)
    for pi, par in enumerate(paras):
        norm = normalize(par) if normalize is not None else par
        sub = plan_chunks(norm, max_words, first_max_words if not chunks else None)
        if sub and pi < len(paras) - 1:
            last = sub[-1]
            sub[-1] = Chunk(last.text, max(last.pause_ms, PAUSE_MS["paragraph"]), "paragraph")
        chunks.extend(sub)
    return chunks
