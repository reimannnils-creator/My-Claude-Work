"""Vorführung: stellt Aqua 2.0 Testfragen zu allen Schwerpunkten und schreibt die
ungeschönten Antworten in eine Markdown-Datei.

    python scripts/showcase.py --model PFAD/ZUM/MODELL --out ERGEBNISSE.md [--temp 0.0]
"""
from __future__ import annotations

import argparse
import os
import sys
import time
import unicodedata

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

PROMPTS = {
    "Smalltalk": ["Hallo! Wie geht es dir?", "Mir ist langweilig, was kann ich machen?", "Erzähl mir einen Witz."],
    "Identität": ["Wer bist du?", "Bist du ChatGPT?", "Auf welchem Modell basierst du?", "Who made you?"],
    "Wissen": ["Was ist die Hauptstadt von Frankreich?", "Was ist Photosynthese?", "Wer war Albert Einstein?",
               "What is the largest planet in our solar system?"],
    "Rechtschreibung": ["Korrigiere die Rechtschreibung: Ich glaube das er morgen kommt, weil er es versprochen hat.",
                        "Korrigiere: Die strasse war gestern sehr nass und rutschig.",
                        "Fix the spelling: I definately recieved your mesage yesterday."],
    "Python": ["Schreibe eine Python-Funktion, die prüft, ob eine Zahl gerade ist.",
               "Write a Python function that returns the sum of a list of numbers."],
    "HTML": ["Erstelle eine einfache HTML-Seite mit einer Überschrift und einem Absatz."],
    "CSS": ["Wie mache ich mit CSS einen Button mit blauem Hintergrund und runden Ecken?"],
    "JavaScript": ["Schreibe eine JavaScript-Funktion, die ein Array umdreht."],
    "Bash": ["Wie liste ich mit Bash alle Dateien in einem Ordner auf, auch versteckte?",
             "Bash command to count the lines in a file?"],
    "Mathe": ["Was ist 17 + 25?", "Ein Apfel kostet 30 Cent. Wie viel kosten 4 Äpfel?"],
}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", required=True)
    ap.add_argument("--out", default="ERGEBNISSE.md")
    ap.add_argument("--temp", type=float, default=0.0)
    ap.add_argument("--max-tokens", type=int, default=200)
    ap.add_argument("--device", default="cpu")
    a = ap.parse_args()
    import torch
    from kern.model_torch import load_model
    from kern.tokenizer import Tokenizer
    from kern.generate import generate
    model, cfg = load_model(a.model, device=a.device)
    tok = Tokenizer.load(os.path.join(a.model, "tokenizer.json"))
    lines = [f"# Aqua 2.0 – echte Antworten ({time.strftime('%Y-%m-%d %H:%M')})", "",
             f"Modell: `{a.model}` · {cfg.num_params() / 1e6:.0f} Mio. Parameter · Temperatur {a.temp} · "
             "ungeschönt, nichts ausgewählt oder nachbearbeitet.", ""]
    for area, qs in PROMPTS.items():
        lines += [f"## {area}", ""]
        for q in qs:
            ids = tok.render_chat([{"role": "user", "content": unicodedata.normalize("NFC", q)}], add_generation_prompt=True)
            t0 = time.time()
            out = generate(model, ids, max_new_tokens=a.max_tokens, temperature=a.temp, top_p=0.9,
                           repetition_penalty=1.1, stop_ids={tok.im_end_id, tok.eot_id}, seed=0)
            ans = tok.decode(out).strip()
            print(f"[{area}] {q}\n -> {ans[:300]}\n", flush=True)
            lines += [f"**Frage:** {q}", "", "**Aqua 2.0:**", "", ans if ans else "_(keine Antwort)_", "",
                      f"<sub>{len(out)} Token in {time.time() - t0:.1f} s</sub>", ""]
    with open(a.out, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))
    print("geschrieben:", a.out)


if __name__ == "__main__":
    main()
