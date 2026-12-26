"""Rechtschreib-Trainingsdaten (Deutsch + Englisch) ohne fremde KI.

Aus korrekten Sätzen (Wikipedia, FineWeb2-HQ, FineWeb-Edu) werden gezielt typische
Fehler erzeugt. Das Modell lernt, den fehlerhaften Satz zu korrigieren und die
Änderungen zu benennen. Etwa 20 % der Aufgaben enthalten keinen Fehler; dann lautet
die richtige Antwort, dass der Satz korrekt ist (gegen übertriebenes "Korrigieren").
"""
from __future__ import annotations

import random
import re
from typing import Callable, Dict, Iterable, Iterator, List, Optional, Sequence, Tuple

# Häufige Falschschreibungen: richtig -> falsch
DE_COMMON = {
    "Standard": "Standart", "Rhythmus": "Rhytmus", "Maschine": "Maschiene", "voraus": "vorraus",
    "wiederum": "wiederrum", "Adresse": "Addresse", "Widerspruch": "Wiederspruch", "nämlich": "nähmlich",
    "Galerie": "Gallerie", "Paket": "Packet", "Reparatur": "Reperatur", "Entgelt": "Entgeld",
    "endgültig": "entgültig", "tolerant": "tollerant", "Interesse": "Intresse", "Religion": "Relegion",
    "Lizenz": "Lizens", "Gebiet": "Gebiet", "Hobby": "Hobbie", "Atmosphäre": "Athmosphäre",
    "Dilettant": "Dilletant", "Karriere": "Karierre", "Satellit": "Sattelit", "Zentrum": "Zentrumm",
    "ziemlich": "ziehmlich", "dementsprechend": "dementsprächend", "Akkusativ": "Akusativ",
    "Billard": "Billiard", "Boykott": "Boykot", "Diskussion": "Diskusion", "Ekstase": "Extase",
    "Gratulation": "Grathulation", "Hygiene": "Hygene", "Kommission": "Komission", "Lebensmittel": "Lebensmitel",
    "Nachbar": "Nachbahr", "Pflicht": "Plficht", "Spaß": "Spass", "Rhetorik": "Retorik", "seid": "seit",
    "wider": "wieder", "tot": "tod", "Imbiss": "Imbis", "Schifffahrt": "Schiffahrt", "selbstständig": "selbständich",
}
DE_SS = [("ß", "ss")]  # Straße -> Strasse (in Deutschland falsch)
DE_OLD = {"muss": "muß", "dass": "daß", "musste": "mußte", "Fluss": "Fluß", "lässt": "läßt", "bisschen": "bißchen"}
DE_SUBJ = ["dass", "weil", "obwohl", "wenn", "damit", "nachdem", "bevor", "sodass", "ob", "während"]

EN_COMMON = {
    "receive": "recieve", "separate": "seperate", "definitely": "definately", "occurred": "occured",
    "necessary": "neccessary", "accommodate": "accomodate", "until": "untill", "believe": "beleive",
    "beginning": "begining", "government": "goverment", "environment": "enviroment", "tomorrow": "tommorow",
    "embarrass": "embarass", "existence": "existance", "occasion": "occassion", "publicly": "publically",
    "argument": "arguement", "calendar": "calender", "independent": "independant", "privilege": "priviledge",
}
EN_HOMOPHONES = [("their", "there"), ("there", "their"), ("its", "it's"), ("your", "you're"), ("than", "then"),
                 ("affect", "effect"), ("to", "too"), ("lose", "loose")]

SENT_RE = re.compile(r"(?<=[.!?])\s+(?=[A-ZÄÖÜ])")
WORD_RE = re.compile(r"\b[\wäöüÄÖÜß]+\b")


def good_sentences(text: str, min_len: int = 40, max_len: int = 220) -> List[str]:
    out = []
    for s in SENT_RE.split(text.replace("\n", " ")):
        s = s.strip()
        if not (min_len <= len(s) <= max_len) or s[-1] not in ".!?":
            continue
        if any(x in s for x in ("http", "www.", "@", "|", "[", "]", "{", "}", "  ", "\t", "©", "...")):
            continue
        letters = sum(ch.isalpha() for ch in s)
        if letters < 0.75 * len(s) or sum(ch.isdigit() for ch in s) > 6:
            continue
        out.append(s)
    return out


def _typo(word: str, rnd: random.Random) -> str:
    if len(word) < 4:
        return word
    i = rnd.randrange(1, len(word) - 1)
    k = rnd.random()
    if k < 0.3:  # Buchstabendreher
        return word[:i] + word[i + 1] + word[i] + word[i + 2:]
    if k < 0.55:  # Buchstabe fehlt
        return word[:i] + word[i + 1:]
    if k < 0.8:  # doppelt
        return word[:i] + word[i] + word[i:]
    return word[:i] + rnd.choice("aeinrst") + word[i + 1:]


def corrupt_de(s: str, rnd: random.Random, n_err: int) -> Tuple[str, List[str]]:
    """Baut bis zu n_err Fehler ein. Gibt (fehlerhafter Satz, Beschreibungen) zurück."""
    notes: List[str] = []
    ops = ["common", "dass", "ss", "old", "case_noun", "case_start", "comma", "typo", "typo"]
    rnd.shuffle(ops)
    t = s
    for op in ops:
        if len(notes) >= n_err:
            break
        if op == "common":
            cands = [w for w in DE_COMMON if re.search(rf"\b{re.escape(w)}\b", t)]
            if cands:
                w = rnd.choice(cands)
                t = re.sub(rf"\b{re.escape(w)}\b", DE_COMMON[w], t, count=1)
                notes.append(f"„{DE_COMMON[w]}“ → „{w}“")
        elif op == "dass":
            if re.search(r", dass\b", t):
                t = t.replace(", dass", ", das", 1)
                notes.append("„das“ → „dass“ (Konjunktion)")
            elif re.search(r", das (\w+) ", t) and rnd.random() < 0.5:
                t = t.replace(", das ", ", dass ", 1)
                notes.append("„dass“ → „das“ (Relativpronomen/Artikel)")
        elif op == "ss" and "ß" in t:
            w = next((m.group(0) for m in WORD_RE.finditer(t) if "ß" in m.group(0)), None)
            if w:
                t = t.replace(w, w.replace("ß", "ss"), 1)
                notes.append(f"„{w.replace('ß', 'ss')}“ → „{w}“")
        elif op == "old":
            cands = [w for w in DE_OLD if re.search(rf"\b{w}\b", t)]
            if cands:
                w = rnd.choice(cands)
                t = re.sub(rf"\b{w}\b", DE_OLD[w], t, count=1)
                notes.append(f"„{DE_OLD[w]}“ → „{w}“ (neue Rechtschreibung)")
        elif op == "case_noun":
            words = [m for m in WORD_RE.finditer(t) if m.start() > 0 and m.group(0)[0].isupper() and len(m.group(0)) > 3]
            if words:
                m = rnd.choice(words)
                w = m.group(0)
                t = t[:m.start()] + w[0].lower() + w[1:] + t[m.end():]
                notes.append(f"„{w[0].lower() + w[1:]}“ → „{w}“ (Großschreibung)")
        elif op == "case_start" and t[0].isupper():
            first = WORD_RE.match(t)
            if first:
                w = first.group(0)
                t = w[0].lower() + t[1:]
                notes.append(f"Satzanfang groß: „{w}“")
        elif op == "comma":
            for c in DE_SUBJ:
                if f", {c} " in t:
                    t = t.replace(f", {c} ", f" {c} ", 1)
                    notes.append(f"Komma vor „{c}“ ergänzt")
                    break
        elif op == "typo":
            words = [m for m in WORD_RE.finditer(t) if len(m.group(0)) >= 5]
            if words:
                m = rnd.choice(words)
                w = m.group(0)
                bad = _typo(w, rnd)
                if bad != w:
                    t = t[:m.start()] + bad + t[m.end():]
                    notes.append(f"„{bad}“ → „{w}“")
    return t, notes


def corrupt_en(s: str, rnd: random.Random, n_err: int) -> Tuple[str, List[str]]:
    notes: List[str] = []
    ops = ["common", "homophone", "i", "case_start", "typo", "typo"]
    rnd.shuffle(ops)
    t = s
    for op in ops:
        if len(notes) >= n_err:
            break
        if op == "common":
            cands = [w for w in EN_COMMON if re.search(rf"\b{w}\b", t)]
            if cands:
                w = rnd.choice(cands)
                t = re.sub(rf"\b{w}\b", EN_COMMON[w], t, count=1)
                notes.append(f'"{EN_COMMON[w]}" → "{w}"')
        elif op == "homophone":
            for a, b in rnd.sample(EN_HOMOPHONES, len(EN_HOMOPHONES)):
                if re.search(rf"\b{re.escape(a)}\b", t):
                    t = re.sub(rf"\b{re.escape(a)}\b", b, t, count=1)
                    notes.append(f'"{b}" → "{a}"')
                    break
        elif op == "i" and " I " in t:
            t = t.replace(" I ", " i ", 1)
            notes.append('"i" → "I"')
        elif op == "case_start" and t[0].isupper():
            t = t[0].lower() + t[1:]
            notes.append("capitalised the first word")
        elif op == "typo":
            words = [m for m in WORD_RE.finditer(t) if len(m.group(0)) >= 5]
            if words:
                m = rnd.choice(words)
                w = m.group(0)
                bad = _typo(w, rnd)
                if bad != w:
                    t = t[:m.start()] + bad + t[m.end():]
                    notes.append(f'"{bad}" → "{w}"')
    return t, notes


DE_PROMPTS = ["Korrigiere die Rechtschreibung: {x}", "Bitte verbessere die Fehler in diesem Satz:\n{x}",
              "Ist dieser Satz richtig geschrieben?\n„{x}“", "Kannst du das korrigieren? {x}",
              "Rechtschreibung und Grammatik prüfen:\n{x}", "Verbessere bitte: {x}", "korrigier mal: {x}",
              "Finde die Fehler: {x}"]
EN_PROMPTS = ["Fix the spelling: {x}", "Please correct the mistakes in this sentence:\n{x}",
              "Is this sentence spelled correctly?\n\"{x}\"", "Proofread this: {x}", "Correct this please: {x}"]


def make_task(sentence: str, lang: str, rnd: random.Random) -> Optional[Dict]:
    clean_p = 0.2
    if rnd.random() < clean_p:
        bad, notes = sentence, []
    else:
        n = rnd.choice([1, 1, 2, 2, 3])
        bad, notes = (corrupt_de if lang == "de" else corrupt_en)(sentence, rnd, n)
        if not notes or bad == sentence:
            return None
    prompts = DE_PROMPTS if lang == "de" else EN_PROMPTS
    q = rnd.choice(prompts).format(x=bad)
    if not notes:
        a = ("Der Satz ist korrekt geschrieben, ich finde keine Fehler." if lang == "de"
             else "The sentence is spelled correctly; I don't see any mistakes.")
    else:
        if lang == "de":
            head = rnd.choice(["Korrigiert:", "Richtig geschrieben:", "Verbesserte Fassung:"])
            a = f"{head}\n{sentence}\n\nÄnderungen:\n" + "\n".join(f"- {n}" for n in notes)
        else:
            a = f"Corrected:\n{sentence}\n\nChanges:\n" + "\n".join(f"- {n}" for n in notes)
    return {"messages": [{"role": "user", "content": q}, {"role": "assistant", "content": a}],
            "source": f"spelling_{lang}", "lang": lang}


def spelling_tasks(texts: Iterable[str], lang: str, n: int, seed: int = 0) -> List[Dict]:
    rnd = random.Random(seed)
    out: List[Dict] = []
    for text in texts:
        for s in good_sentences(text):
            if rnd.random() < 0.35:  # nicht jeden Satz eines Dokuments nehmen
                continue
            t = make_task(s, lang, rnd)
            if t:
                out.append(t)
                if len(out) >= n:
                    return out
    return out
