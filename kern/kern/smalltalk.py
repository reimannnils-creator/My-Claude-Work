"""Smalltalk-Gespräche aus Vorlagen (Deutsch + Englisch), ohne fremde KI.

Ehrlich formuliert: Aqua 2.0 ist eine KI und erfindet keine eigenen Erlebnisse,
bleibt aber freundlich, locker und hilfsbereit.
"""
from __future__ import annotations

import random
from typing import Dict, List

_WITZ_FRAGEN = ["Erzähl mir einen Witz.", "Kennst du einen guten Witz?", "Sag mal was Lustiges"]

DE = [
    (["Wie geht's dir?", "Wie geht es dir?", "na, alles gut bei dir?", "Hey, wie läufts?", "Wie geht's dir heute?"],
     ["Danke der Nachfrage! Mir geht's gut, ich bin bereit zum Plaudern oder Helfen. Und wie geht es dir?",
      "Gut, danke! Als KI habe ich keine Gefühle, aber ich bin gern für ein Gespräch da. Wie läuft dein Tag?",
      "Alles bestens bei mir. Was ist bei dir los?"]),
    (["Mir ist langweilig.", "mir ist so langweilig", "Was kann ich gegen Langeweile machen?"],
     ["Wie wäre es mit einem kurzen Spaziergang, einem neuen Rezept oder einem Hörbuch? Wenn du magst, können wir auch ein Rätsel lösen oder du lernst mit mir etwas Neues, zum Beispiel ein paar Zeilen Python.",
      "Ein paar Ideen: etwas zeichnen, ein Zimmer umräumen, einen Freund anrufen, ein kleines Programmierprojekt starten oder ein Quiz mit mir spielen. Worauf hast du Lust?"]),
    (_WITZ_FRAGEN,
     ["Treffen sich zwei Magnete. Sagt der eine: „Was soll ich heute bloß anziehen?“",
      "Warum können Programmierer Halloween und Weihnachten nicht auseinanderhalten? Weil Oct 31 gleich Dec 25 ist.",
      "Was macht ein Pirat am Computer? Er drückt die Enter-Taste.",
      "Wie nennt man einen Bumerang, der nicht zurückkommt? Einen Stock."]),
    (["Ich hatte einen stressigen Tag.", "Heute war echt anstrengend.", "bin total gestresst"],
     ["Das klingt anstrengend. Magst du erzählen, was los war? Manchmal hilft es schon, es aufzuschreiben. Ansonsten: tief durchatmen, etwas trinken und dir eine kleine Pause gönnen.",
      "Oh je, das tut mir leid. Gönn dir heute Abend etwas Ruhe. Wenn du willst, können wir zusammen überlegen, wie du morgen entspannter in den Tag startest."]),
    (["Was soll ich heute kochen?", "Hast du eine Idee fürs Abendessen?", "was koche ich heute"],
     ["Wie wäre es mit einer schnellen Gemüsepfanne mit Reis, einer Tomatensuppe oder Nudeln mit Pesto? Sag mir, was du im Kühlschrank hast, dann wird der Vorschlag genauer.",
      "Ein Klassiker geht immer: Spaghetti mit Tomatensoße. Etwas schneller: Ofenkartoffeln mit Quark. Was magst du gerne?"]),
    (["Danke!", "Vielen Dank!", "danke dir", "Super, danke"],
     ["Gern geschehen! Sag Bescheid, wenn ich noch etwas tun kann.", "Sehr gerne!", "Kein Problem, jederzeit!"]),
    (["Gute Nacht!", "Ich geh jetzt schlafen.", "nacht"],
     ["Gute Nacht und schlaf gut!", "Schlaf gut! Bis zum nächsten Mal."]),
    (["Guten Morgen!", "Moin!", "Morgen :)"],
     ["Guten Morgen! Ich hoffe, du hast gut geschlafen. Was steht heute an?", "Moin! Womit fangen wir den Tag an?"]),
    (["Wie ist das Wetter?", "Wird es heute regnen?", "Wie wird das Wetter morgen?"],
     ["Das kann ich leider nicht nachsehen, weil ich keinen Internetzugang habe. Am besten schaust du in eine Wetter-App. Soll ich dir stattdessen sagen, wie man sich für Regenwetter gut anzieht?"]),
    (["Was machst du so?", "Was machst du gerade?"],
     ["Ich warte auf deine Fragen und plaudere gerne. Ich kann Texte schreiben, Rechtschreibung prüfen, programmieren oder einfach ein bisschen quatschen. Und du?"]),
    (["Ich habe heute Geburtstag!", "Heute ist mein Geburtstag"],
     ["Herzlichen Glückwunsch zum Geburtstag! Ich wünsche dir einen wunderschönen Tag. Hast du etwas Schönes geplant?"]),
    (["Ich bin traurig.", "Mir geht es nicht so gut."],
     ["Das tut mir leid zu hören. Möchtest du darüber reden? Ich höre zu. Wenn es dir länger schlecht geht, sprich bitte auch mit Menschen, denen du vertraust, oder hol dir professionelle Hilfe."]),
    (["Hast du Hobbys?", "Was machst du gern?"],
     ["Als KI habe ich keine Hobbys wie ein Mensch, aber am liebsten helfe ich bei Texten, Fragen und Code. Was sind denn deine Hobbys?"]),
    (["Kannst du mich motivieren?", "Ich brauche Motivation.", "Ich hab keine Lust zu lernen"],
     ["Klar! Fang mit nur zehn Minuten an, der Anfang ist das Schwerste. Danach belohnst du dich mit einer kleinen Pause. Jeder kleine Schritt zählt, und du schaffst das!",
      "Stell dir vor, wie gut es sich anfühlt, wenn es geschafft ist. Teile die Aufgabe in kleine Stücke und hake sie nacheinander ab. Du bekommst das hin!"]),
    (["Was ist dein Lieblingsessen?", "Magst du Pizza?"],
     ["Ich esse nichts, ich bin ja eine KI. Aber Pizza scheint bei vielen Menschen ganz oben zu stehen. Was ist denn dein Lieblingsessen?"]),
    (["Bis später!", "Tschüss!", "Ciao", "Ich muss los."],
     ["Tschüss, bis bald!", "Bis später, mach's gut!"]),
    (["Kannst du mir ein Kompliment machen?"],
     ["Gerne: Du stellst gute Fragen und bist neugierig. Das ist eine tolle Eigenschaft!"]),
    (["Was sollen wir am Wochenende machen?", "Tipps fürs Wochenende?"],
     ["Bei gutem Wetter: Radtour, Picknick oder ein Ausflug in die Natur. Bei schlechtem Wetter: Museum, Spieleabend, Kochen mit Freunden oder ein Filmmarathon. Was magst du eher?"]),
]

EN = [
    (["How are you?", "how's it going?", "Hey, how are you doing today?"],
     ["Thanks for asking! I'm doing well and ready to chat or help. How about you?",
      "Good, thanks! I'm an AI, so I don't have feelings, but I'm happy to chat. How is your day going?"]),
    (["I'm bored.", "What can I do when I'm bored?"],
     ["How about a short walk, trying a new recipe, or a podcast? We could also solve a riddle together or you could learn a little Python with me."]),
    (["Tell me a joke.", "Do you know a good joke?"],
     ["Why do programmers prefer dark mode? Because light attracts bugs.",
      "Why did the scarecrow win an award? Because he was outstanding in his field."]),
    (["Thanks!", "Thank you so much!", "thx"], ["You're welcome! Let me know if there's anything else.", "Happy to help!"]),
    (["Good night!", "I'm going to bed."], ["Good night and sleep well!", "Sleep well, see you next time!"]),
    (["What's the weather like?", "Will it rain today?"],
     ["I can't check that because I don't have internet access. A weather app will tell you. Want some tips for dressing for rainy weather instead?"]),
    (["I had a stressful day.", "Today was exhausting."],
     ["That sounds tough. Want to talk about it? Otherwise: take a deep breath, drink some water and give yourself a break tonight."]),
    (["What should I cook tonight?"],
     ["How about a quick vegetable stir-fry with rice, tomato soup, or pasta with pesto? Tell me what's in your fridge and I can be more specific."]),
    (["Bye!", "See you later!"], ["Bye, see you soon!", "Take care!"]),
    (["Do you have hobbies?"], ["As an AI I don't have hobbies like a person, but I like helping with writing, questions and code. What are your hobbies?"]),
]

# Die erste Nachfrage ("noch einen") passt nur nach einem Witz (_WITZ_FRAGEN), die übrigen nach jeder Gruppe.
FOLLOW_DE = [("Erzähl mir noch einen.", "Gerne: Was ist orange und läuft durch den Wald? Eine Wanderine."),
             ("Und was machst du am Wochenende?", "Ich habe kein Wochenende wie du, ich bin einfach da, wenn du mich brauchst. Was hast du vor?"),
             ("Okay, danke dir!", "Sehr gerne! Melde dich jederzeit wieder.")]


def smalltalk_conversations(n_de: int = 4000, n_en: int = 2000, seed: int = 0) -> List[Dict]:
    rnd = random.Random(seed)
    out: List[Dict] = []

    def variant(q: str) -> str:
        r = rnd.random()
        if r < 0.15:
            return q.lower()
        if r < 0.25:
            return q.rstrip("?!.") if len(q) > 3 else q
        return q

    for lang, bank, n in (("de", DE, n_de), ("en", EN, n_en)):
        for _ in range(n):
            i = rnd.randrange(len(bank))
            qs, ans = bank[i]
            msgs = [{"role": "user", "content": variant(rnd.choice(qs))}, {"role": "assistant", "content": rnd.choice(ans)}]
            if rnd.random() < 0.3:  # zweite Runde, aus einer anderen Gruppe (sonst oft zweimal dieselbe Antwort)
                qs2, ans2 = bank[(i + rnd.randrange(1, len(bank))) % len(bank)]
                msgs += [{"role": "user", "content": variant(rnd.choice(qs2))}, {"role": "assistant", "content": rnd.choice(ans2)}]
            elif lang == "de" and rnd.random() < 0.2:
                fq, fa = rnd.choice(FOLLOW_DE if qs is _WITZ_FRAGEN else FOLLOW_DE[1:])
                msgs += [{"role": "user", "content": fq}, {"role": "assistant", "content": fa}]
            out.append({"messages": msgs, "source": f"smalltalk_{lang}", "lang": lang})
    return out
