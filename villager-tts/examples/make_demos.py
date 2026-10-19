"""Render the demo files in this folder:  python examples/make_demos.py"""

from __future__ import annotations

import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, ".."))

from villagertts import VillagerTTS  # noqa: E402
from villagertts.audio_io import write_wav  # noqa: E402
from villagertts.events import EVENT_LIST, VARIANTS  # noqa: E402

SR = 44100


def gap(seconds: float) -> np.ndarray:
    return np.zeros(int(seconds * SR), dtype=np.float32)


def join(parts, pause=0.5) -> np.ndarray:
    out = []
    for p in parts:
        out += [p, gap(pause)]
    return np.concatenate(out)


def save(name: str, x: np.ndarray) -> None:
    path = os.path.join(HERE, name)
    write_wav(path, x, SR)
    print(f"{name:28s} {len(x) / SR:5.1f} s")


def main() -> None:
    tts = VillagerTTS(sr=SR, mode="speech")

    save("01_hallo.wav", tts.synthesize(
        "Hallo Reisender! Ich habe frische Smaragde für dich. Möchtest du handeln?").samples)
    save("02_hello.wav", tts.synthesize(
        "Hello traveler! I have fresh emeralds for you. Would you like to trade?").samples)
    save("03_satzmelodie.wav", join([
        tts.synthesize(t).samples for t in
        ("Das ist ein Brot.", "Das ist ein Brot?", "Das ist ein Brot!", "Das ist ein Brot...",
         "Das ist ein Brot, sagte er.")], 0.6))

    save("07_gemurmel.wav", VillagerTTS(sr=SR, mode="mumble").synthesize(
        "Hallo Reisender! Ich habe frische Smaragde für dich. Möchtest du handeln?").samples)

    evs = []
    for name in EVENT_LIST:
        for v in range(VARIANTS[name]):
            evs.append(tts.event(name, v).samples)
    save("04_geraeusche.wav", join(evs, 0.45))

    voices = []
    for name in ("villager", "tief", "hoch", "trader", "elder", "nitwit", "baby", "zombie"):
        voices.append(VillagerTTS(voice=name, sr=SR, mode="speech").synthesize(
            "Hallo Reisender! Hast du Brot für mich?").samples)
    save("05_stimmen.wav", join(voices, 0.7))

    save("06_zahlen_und_text.wav", tts.synthesize(
        "Heute kostet das Brot 3 Smaragde. Zwei Äpfel gibt es für 5! Aber nur, wenn du "
        "[pause 400ms] nett fragst. [yes] [no]").samples)


if __name__ == "__main__":
    main()
