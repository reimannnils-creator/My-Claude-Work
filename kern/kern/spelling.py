"""Rechtschreib-Trainingsdaten (Deutsch + Englisch) ohne fremde KI.

Aus korrekten Sätzen werden gezielt typische Fehler erzeugt. Die Sätze kommen aus
- Texten (Deutsch: Wikipedia über FineWiki, Englisch: FineWeb-Edu), ausgewählt mit good_sentences(), und
- einer eingebauten Liste kurzer, korrekter Alltagssätze (builtin_sentences()), damit auch
  einfache Sätze trainiert werden, wie Nutzer sie tippen ("Ich glaube, dass er morgen kommt.").

Das Modell lernt, den fehlerhaften Satz zu korrigieren: Die Antwort nennt zuerst den
korrigierten Satz und danach die Änderungen. Nur etwa 10 % der Aufgaben (CLEAN_P) enthalten
keinen Fehler; dann lautet die Antwort, dass der Satz korrekt ist. Das schützt vor
übertriebenem "Korrigieren", ist aber selten genug, damit das Modell echte Fehler nicht übersieht.

Häufige echte Fehler werden bevorzugt eingebaut, wenn der Satz dafür passt: das/dass (auch
zusammen mit dem fehlenden Komma), seit/seid, wider/wieder, Standard/Standart und Ende/Ente
(nur in festen Wendungen wie "am Ende"). Verwechslungen wie ihr/ihm werden bewusst nicht erzeugt.
Ein klein geschriebener Satzanfang wird nur in einem Teil der Aufgaben eingebaut (CASE_START_P).
"""
from __future__ import annotations

import random
import re
from functools import lru_cache
from typing import Dict, Iterable, List, Optional, Set, Tuple

from .safety import unsafe_reason

CLEAN_P = 0.1          # Anteil der Aufgaben ohne Fehler
DASS_PRIORITY = 0.75   # Wahrscheinlichkeit, dass das/dass zuerst drankommt, wenn der Satz "dass" enthält
DAS_PRIORITY = 0.3     # dasselbe für ", das" (Relativpronomen -> fälschlich "dass")
CONF_PRIORITY = 0.5    # dasselbe für seit/seid, wider/wieder, Standard, Ende
DASS_COMMA_P = 0.6     # Anteil der das/dass-Fehler, bei denen zusätzlich das Komma fehlt
# Anteil der Aufgaben, in denen auch der Satzanfang klein sein darf (er passt fast immer und stünde sonst in
# jeder zweiten Korrektur); lässt sich sonst kein Fehler einbauen, bleibt er als Ausweg
CASE_START_P = 0.3

# Häufige Falschschreibungen: richtig -> falsch. Kleingeschriebene Wörter werden auch am
# Satzanfang (großgeschrieben) gefunden; die Großschreibung bleibt beim Fehler erhalten.
DE_COMMON = {
    "Rhythmus": "Rhytmus", "Maschine": "Maschiene", "voraus": "vorraus",
    "wiederum": "wiederrum", "Adresse": "Addresse", "nämlich": "nähmlich",
    "Galerie": "Gallerie", "Paket": "Packet", "Reparatur": "Reperatur", "Entgelt": "Entgeld",
    "endgültig": "entgültig", "tolerant": "tollerant", "Interesse": "Intresse", "Religion": "Relegion",
    "Lizenz": "Lizens", "Hobby": "Hobbie", "Atmosphäre": "Athmosphäre",
    "Dilettant": "Dilletant", "Karriere": "Karierre", "Satellit": "Sattelit", "Zentrum": "Zentrumm",
    "ziemlich": "ziehmlich", "dementsprechend": "dementsprächend", "Akkusativ": "Akusativ",
    "Billard": "Billiard", "Boykott": "Boykot", "Diskussion": "Diskusion", "Ekstase": "Extase",
    "Gratulation": "Grathulation", "Hygiene": "Hygene", "Kommission": "Komission", "Lebensmittel": "Lebensmitel",
    "Nachbar": "Nachbahr", "Pflicht": "Plficht", "Spaß": "Spass", "Rhetorik": "Retorik",
    "tot": "tod", "Imbiss": "Imbis", "Schifffahrt": "Schiffahrt", "selbstständig": "selbständich",
    "vielleicht": "vieleicht", "wahrscheinlich": "warscheinlich", "eigentlich": "eigendlich",
    "endlich": "entlich", "gar nicht": "garnicht", "Bescheid": "Bescheit", "Rückgrat": "Rückrat",
    "interessant": "intressant", "Tipp": "Tip", "kaputt": "kaput", "spazieren": "spatzieren",
    "nummerieren": "numerieren", "Matratze": "Matraze", "Ingenieur": "Ingeneur",
}
DE_OLD = {"muss": "muß", "dass": "daß", "musste": "mußte", "Fluss": "Fluß", "lässt": "läßt", "bisschen": "bißchen"}
# Vor diesen Wörtern steht in korrektem Text ein Pflichtkomma (Nebensatz bzw. entgegensetzende
# Konjunktion). Entfernt wird nur ein vorhandenes Komma; damit entsteht ein echter Fehler, außer bei
# formelhaften Nebensätzen ("wenn möglich", "falls nötig"), bei denen das Komma wegfallen darf.
# Diese werden deshalb übersprungen (_COMMA_FORMULA).
# "wie" fehlt hier bewusst: Vor angehängten Beispielen ("Obstsorten, wie Äpfel") und in "wie gesagt"
# ist das Komma freigestellt. Nur die eingebauten Sätze, in denen "wie" eine indirekte Frage
# einleitet ("Ich weiß nicht, wie das funktioniert."), nutzen DE_SUBJ_BUILTIN.
DE_SUBJ = ["dass", "weil", "obwohl", "wenn", "damit", "nachdem", "bevor", "sodass", "ob", "während", "falls",
           "sobald", "seitdem", "bis", "warum", "wann", "wo", "aber", "sondern", "denn", "sonst"]
DE_SUBJ_BUILTIN = DE_SUBJ + ["wie"]
# Großgeschriebene Wörter, deren Kleinschreibung ebenfalls zulässig ist (recht haben, bei weitem, ohne
# weiteres, seit langem, du/dein in Briefen) oder einen anderen, gültigen Satz ergibt (Ihnen -> ihnen).
# Aus ihnen macht case_noun keinen Fehler.
CASE_OPTIONAL = {"Recht", "Weitem", "Weiteres", "Langem", "Kurzem", "Neuem", "Beste", "Möglichste", "Dein", "Deine",
                 "Deinen", "Deinem", "Deiner", "Deines", "Dich", "Dir", "Euch", "Euer", "Eure", "Euren", "Eurem",
                 "Eurer", "Ihnen", "Ihre", "Ihren", "Ihrem", "Ihrer", "Ihres"}
# Typische Schweizer ss-Schreibungen (Strasse, gross, heisst). Solche Webtext-Sätze werden für
# Deutsch nicht verwendet, weil die ss-Regel "Strasse" als Fehler lehrt.
_CH_SS = re.compile(r"(?i)\b(?:gross|grösse|strasse|heiss|weiss|grüss|gruss|ausser|äusser|draussen|fuss|füsse|"
                    r"spass|schliess|regelmässig|mässig|gemäss|massnahme|massstab|liess|hiess|süss|fliess|giess|"
                    r"reiss|beiss|fleiss)\w*")
_COMMA_FORMULA = ("(?:bereits |schon )?(?:gesagt|erwähnt|besprochen|vereinbart|versprochen|angekündigt|gewohnt|"
                  "üblich|nötig|möglich|gewünscht|erforderlich)\\b")
# Rechtschreibung vor 1996 (in Zitaten und alten Texten): solche Sätze sind für Deutsch keine korrekte Vorlage.
# "ß" nach kurzem Vokal ist heute "ss" (daß, muß, Schluß, Prozeß, bißchen, läßt); nach langem Vokal und
# Doppellaut bleibt es (Fuß, groß, Maß, Spaß, weiß, ließ, Gefäß, süß).
_OLD_DE = re.compile(
    r"\b(?:[Dd]aß|[Ss]odaß)\b|[Mm]uß(?!e)|[Mm]üß(?!ig)|[Ll][aä]ß|(?<![eEaAäÄ])iß|"
    r"(?:[Ss]chlu|[Ff]lu|[Nn]u|[Kk]u|[Gg]u|[Gg]enu|[Ss]chu|[Ss]tu|[Dd]ru|[Ww]u)ß|[Rr]ußland|(?<![iI])eß|"
    r"[Ss]chl[oö]ß|[Gg]enoß|[Ss]proß|[Gg]eschoß|\b(?:er|be|ver|ab|an|um)?schoß\b|\b[Tt]?[Rr]oß\b|\bfloß\b|\bgoß\b|"
    r"(?:[Hh]|[Nn]|(?<![Ss])[Pp]|[Ff]|[Bb]|[Kk]r)aß(?:t|te|ten)?\b|[Aa]mboß|[Hh]äßlich|[Gg]äßchen|\b[Nn]äß|[Ww]äßr|"
    r"[Kk]üß|[Nn]üßchen|[Tt]schüß|[Ss]chiffahr|Brennessel|Ballettänz|Stoffetz|Schrittempo|Bettuch|"
    r"[Nn]umerier|[Pp]lazier|Känguruh|\brauh\b|\bRoheit|[Ss]tengel|\bGemse|\bTips?\b|\b[Ww]ieviel|"
    r"\b[Ii]rgend (?:etwas|jemand)|\bleid tu|\b(?:[Hh]eute|[Gg]estern|[Mm]orgen) "
    r"(?:abend|mittag|nacht|nachmittag|vormittag)\b|\b[Ii]n bezug\b|"
    r"\b(?:[Ii]m (?:allgemeinen|besonderen|einzelnen|folgenden|übrigen|wesentlichen)|[Dd]es (?:weiteren|öfteren))\b"
    r"(?! [A-ZÄÖÜ])")  # vor einem Nomen ist die Kleinschreibung richtig ("im folgenden Abschnitt")
# Schreibfehler und Markup, die in Wikipedia-Sätzen trotzdem vorkommen
_BROKEN_DE = re.compile(r"\s[,;:.!?](?:\s|$)|\.\.|\*|†|\$")

# Verwechslungen mit Bedeutungsunterschied: (Muster für die richtige Form, Ersatz, Erklärung).
DE_CONFUSIONS: List[Tuple["re.Pattern[str]", str, str]] = [
    (re.compile(r"\b([Ss])eit\b"), r"\1eid", "„seit“ ist zeitlich: seit gestern"),
    (re.compile(r"\b([Ss])eid\b"), r"\1eit", "„seid“ ist eine Form von „sein“: ihr seid"),
    (re.compile(r"\b([Ww])ieder\b"), r"\1ider", "„wieder“ bedeutet „noch einmal“"),
    (re.compile(r"\b((?:[Ee]r|[Zz]u)?[Ww])ider(\w*)"), r"\1ieder\2", "„wider“ bedeutet „gegen“ oder „zurück“"),
    (re.compile(r"\b([Ss])tandard(\w*)"), r"\1tandart\2", "„Standard“ endet auf d"),
    (re.compile(r"\b([Aa]m|[Zz]um|[Vv]om|[Zz]u) Ende\b"), r"\1 Ente", "„Ende“ bedeutet „Schluss“"),
]

EN_COMMON = {
    "receive": "recieve", "separate": "seperate", "definitely": "definately", "occurred": "occured",
    "necessary": "neccessary", "accommodate": "accomodate", "until": "untill", "believe": "beleive",
    "beginning": "begining", "government": "goverment", "environment": "enviroment", "tomorrow": "tommorow",
    "embarrass": "embarass", "existence": "existance", "occasion": "occassion", "publicly": "publically",
    "argument": "arguement", "calendar": "calender", "independent": "independant", "privilege": "priviledge",
    "a lot": "alot", "really": "realy", "which": "wich", "weird": "wierd", "friend": "freind",
    "because": "becuase", "beautiful": "beatiful", "different": "diffrent", "probably": "probaly",
    "address": "adress", "business": "buisness", "Wednesday": "Wensday", "restaurant": "restaraunt",
    "library": "libary", "interesting": "intresting", "surprise": "suprise", "knowledge": "knowlege",
    "immediately": "immediatly", "successful": "succesful", "truly": "truely", "writing": "writting",
    "finally": "finaly", "grateful": "greatful", "received": "recieved", "surprised": "suprised",
}
EN_HOMOPHONES = [("their", "there"), ("there", "their"), ("they're", "their"), ("its", "it's"), ("it's", "its"),
                 ("your", "you're"), ("you're", "your"), ("than", "then"), ("then", "than"), ("affect", "effect"), ("affects", "effects"),
                 ("to", "too"), ("too", "to"), ("lose", "loose"), ("were", "where"), ("whose", "who's"),
                 ("who's", "whose"), ("quite", "quiet")]
EN_APOSTROPHE = {"don't": "dont", "doesn't": "doesnt", "didn't": "didnt", "isn't": "isnt", "wasn't": "wasnt",
                 "aren't": "arent", "can't": "cant", "couldn't": "couldnt", "won't": "wont", "I'm": "Im",
                 "I've": "Ive", "I'll": "Ill", "let's": "lets"}

# Nach Abkürzungen ("z. B.", "Dr.", "U.S.") und Ordnungszahlen ("am 3. Oktober", "im 19. Jahrhundert") wird
# nicht getrennt, sonst entstehen Bruchstücke, die als korrekte Sätze in die Antworten gingen.
_ABBREV = ("Dr", "Nr", "St", "Mr", "Ms", "Mrs", "Jr", "Sr", "Mt", "ca", "vgl", "bzw", "bspw", "Prof", "Mio", "Mrd",
           "Str", "Abs", "Jh", "sog", "ggf", "evtl", "inkl", "geb", "gest", "Hrsg", "Bd", "Tel", "Fa", "Hr", "Fr", "vs")
SENT_RE = re.compile(r"(?<!\b[A-Za-zÄÖÜäöü]\.)(?<!\b\d\.)(?<!\b\d\d\.)"
                     + "".join(rf"(?<!\b{a}\.)" for a in _ABBREV) + r"(?<=[.!?])\s+(?=[A-ZÄÖÜ])")
_ABBREV_END = re.compile(r"\b\w\.$")  # endet auf ein Einzelbuchstaben-Kürzel ("U.S.", "z.")
_MOJIBAKE = re.compile("Ã|Â|â€|ââ|\ufffd")  # falsch dekodiertes UTF-8 im Webtext ("6,5 ââ%", "fÃ¼r")
WORD_RE = re.compile(r"\b[\wäöüÄÖÜß]+\b")
_FIRST_WORD = re.compile(r"[\w’']+")  # erstes Wort samt Apostroph ("Don't", "Geht's")
_DASS_COMMA = re.compile(r", dass\b")
_DASS_ANY = re.compile(r"\b([Dd])ass\b")
_DAS_REL = re.compile(r", das (\w+)\b")

# ---------------------------------------------------------------- eingebaute Alltagssätze
# Kurz, korrekt (neue Rechtschreibung), ohne Namen. Viele enthalten genau die Stellen, an
# denen echte Fehler passieren (dass, seit/seid, wieder/wider, ß, Kommas vor Nebensätzen),
# einige zeigen die richtige Verwendung des Gegenstücks (das als Relativpronomen, Ente).
BUILTIN_DE: Tuple[str, ...] = (
    # dass + Komma
    "Ich glaube, dass er morgen kommt.",
    "Ich hoffe, dass du bald wieder gesund bist.",
    "Sie sagt, dass der Zug Verspätung hat.",
    "Ich weiß, dass du das kannst.",
    "Es ist schön, dass ihr gekommen seid.",
    "Wir freuen uns, dass alles geklappt hat.",
    "Er hat mir erzählt, dass er umziehen will.",
    "Ich finde es gut, dass du fragst.",
    "Dass du heute Zeit hast, freut mich sehr.",
    "Mir ist klar, dass das nicht einfach ist.",
    "Ich bin sicher, dass wir das schaffen.",
    "Es tut mir leid, dass ich zu spät bin.",
    "Der Arzt hat gesagt, dass ich mich ausruhen soll.",
    "Ich bin froh, dass die Woche vorbei ist.",
    "Es ist wichtig, dass wir pünktlich sind.",
    "Ich habe gehört, dass das Konzert ausverkauft ist.",
    "Schade, dass du nicht kommen kannst.",
    "Ich wusste nicht, dass du Gitarre spielst.",
    "Es kann sein, dass es später wird.",
    "Pass auf, dass du nicht ausrutschst.",
    "Wir haben so viel gegessen, dass wir satt sind.",
    "Er spricht so leise, dass ich ihn kaum verstehe.",
    "Ich hoffe, dass das Wetter hält.",
    "Ich denke, dass wir früher losfahren sollten.",
    "Sie hat versprochen, dass sie anruft.",
    "Ich merke, dass ich müde werde.",
    "Glaubst du, dass es heute noch schneit?",
    "Dass es so schnell geht, hätte ich nicht gedacht.",
    # weitere Nebensätze mit Pflichtkomma
    "Kannst du mir sagen, ob der Laden heute geöffnet ist?",
    "Ich weiß nicht, ob ich morgen Zeit habe.",
    "Sag mir bitte Bescheid, wenn du angekommen bist.",
    "Wir treffen uns, wenn es nicht regnet.",
    "Wenn du Zeit hast, können wir zusammen kochen.",
    "Wenn es regnet, nehme ich einen Schirm mit.",
    "Ich rufe dich an, sobald ich zu Hause bin.",
    "Er bleibt zu Hause, weil er krank ist.",
    "Ich gehe heute früh ins Bett, weil ich müde bin.",
    "Weil der Bus nicht kam, bin ich gelaufen.",
    "Ich ziehe eine Jacke an, weil es draußen kalt ist.",
    "Obwohl es kalt war, sind wir spazieren gegangen.",
    "Wir gehen schwimmen, obwohl das Wasser kalt ist.",
    "Sie lacht, obwohl sie traurig ist.",
    "Bevor du gehst, mach bitte das Licht aus.",
    "Nachdem wir gegessen hatten, gingen wir spazieren.",
    "Während ich koche, deckst du den Tisch.",
    "Ich lerne jeden Tag, damit ich die Prüfung bestehe.",
    "Falls du Hilfe brauchst, melde dich einfach.",
    "Ich warte, bis du fertig bist.",
    "Ich weiß nicht, wie das funktioniert.",
    "Kannst du mir erklären, wie man das macht?",
    "Weißt du, wann der Film anfängt?",
    "Ich frage mich, warum er nicht anruft.",
    "Ich habe vergessen, wo ich das Auto geparkt habe.",
    "Er hat gesagt, er kommt später.",
    "Du musst nicht mitkommen, wenn du nicht willst.",
    "Wir müssen uns beeilen, sonst verpassen wir den Zug.",
    # aber, sondern, denn
    "Das Wetter ist heute schön, aber morgen soll es regnen.",
    "Ich wollte anrufen, aber ich hatte keine Zeit.",
    "Er ist nicht müde, sondern hungrig.",
    "Ich trinke keinen Kaffee, sondern Tee.",
    "Ich bleibe heute zu Hause, denn ich bin erkältet.",
    "Wir nehmen den Bus, denn das Auto ist kaputt.",
    # seit / seid
    "Seit gestern ist das Wetter schön.",
    "Seit drei Wochen lerne ich Spanisch.",
    "Ich wohne seit zwei Jahren in dieser Stadt.",
    "Seitdem er joggt, fühlt er sich besser.",
    "Er spielt seit seiner Kindheit Klavier.",
    "Seit wann wohnst du hier?",
    "Seit Montag habe ich Urlaub.",
    "Ich warte schon seit einer Stunde.",
    "Das Geschäft ist seit Jahren erfolgreich.",
    "Ich kenne sie seit der Schulzeit.",
    "Ihr seid immer herzlich willkommen.",
    "Seid ihr schon fertig?",
    "Wo seid ihr gerade?",
    "Ihr seid echt nett.",
    "Ihr seid die besten Freunde, die man sich wünschen kann.",
    "Seid bitte leise, das Baby schläft.",
    "Seid ihr morgen zu Hause?",
    "Ihr seid aber früh dran!",
    # das als Relativpronomen
    "Das Buch, das ich gerade lese, ist spannend.",
    "Das Auto, das vor dem Haus steht, gehört meinem Nachbarn.",
    "Das Kind, das dort spielt, ist mein Neffe.",
    "Ich habe ein Lied gehört, das mir sehr gefällt.",
    "Das Haus, in dem wir wohnen, ist alt.",
    "Das ist das Beste, was mir passieren konnte.",
    "Das Fahrrad, das im Keller steht, ist kaputt.",
    # wieder / wider
    "Er kommt morgen wieder.",
    "Kannst du das bitte noch einmal wiederholen?",
    "Wir sehen uns bald wieder.",
    "Er hat sich wieder beruhigt.",
    "Es ist schon wieder Montag.",
    "Ich bin gleich wieder da.",
    "Das widerspricht allem, was du gestern gesagt hast.",
    "Sie hat ihm sofort widersprochen.",
    "Ich kann ihm nicht widersprechen.",
    "Der Geruch ist wirklich widerlich.",
    "Gegen den Plan gab es viel Widerstand.",
    "Wider Erwarten hat es geklappt.",
    "Das Wasser spiegelt das Licht wider.",
    # Standard
    "Das ist bei uns der Standard.",
    "Die Standardeinstellung ist meistens die beste.",
    "Die Standardantwort hilft hier leider nicht.",
    "Dieses Gerät erfüllt alle Standards.",
    # Ende / Ente
    "Am Ende des Tages war ich sehr müde.",
    "Der Film ist gleich zu Ende.",
    "Zum Ende des Monats wird das Geld knapp.",
    "Bis zum Ende der Woche bin ich unterwegs.",
    "Auf dem Teich schwimmt eine Ente.",
    "Die Ente watschelt über die Wiese.",
    "Endlich ist das Wochenende da.",
    "Wir haben endlich eine Wohnung gefunden.",
    # häufig falsch geschriebene Wörter
    "Vielleicht regnet es morgen.",
    "Vielleicht sehen wir uns morgen.",
    "Wahrscheinlich komme ich etwas später.",
    "Das Paket kommt wahrscheinlich morgen.",
    "Eigentlich wollte ich heute früher gehen.",
    "Ich habe das gar nicht gewusst.",
    "Ich habe gar keine Lust.",
    "Das ist ziemlich teuer.",
    "Das finde ich sehr interessant.",
    "Das ist ein interessanter Vorschlag.",
    "Das Paket ist heute angekommen.",
    "Kannst du mir deine Adresse schicken?",
    "Die Maschine ist schon wieder kaputt.",
    "Die Reparatur hat drei Tage gedauert.",
    "Danke für den Tipp!",
    "Gib mir bitte Bescheid.",
    "Ich habe nämlich keine Zeit.",
    "Der Rhythmus des Liedes ist schnell.",
    "Die Galerie ist am Sonntag geöffnet.",
    "Mein Hobby ist das Fotografieren.",
    "Wir haben eine lange Diskussion geführt.",
    "Die neue Matratze ist sehr bequem.",
    # ß und ss
    "Die Straße ist heute gesperrt.",
    "Draußen ist es heute sehr heiß.",
    "Wir gehen zu Fuß zur Schule.",
    "Das macht mir großen Spaß.",
    "Ich weiß es leider nicht.",
    "Viele Grüße an deine Familie!",
    "Der Hund ist größer als die Katze.",
    "Bitte schließ die Tür.",
    "Sie lässt dich schön grüßen.",
    "Wie heißt du?",
    "Ich muss heute noch einkaufen.",
    "Er musste lange warten.",
    "Ich habe ein bisschen Hunger.",
    "Der Fluss ist im Sommer fast ausgetrocknet.",
    "Am Samstag spielen wir Fußball.",
    # Alltag
    "Wie spät ist es?",
    "Wie geht es dir heute?",
    "Mir geht es gut, danke.",
    "Was machst du am Wochenende?",
    "Hast du heute Abend Zeit?",
    "Wir treffen uns morgen früh am Bahnhof.",
    "Am Montag habe ich einen Termin beim Arzt.",
    "Ich trinke morgens gern einen Kaffee.",
    "Kommst du heute Abend mit ins Kino?",
    "Das Essen war sehr lecker.",
    "Ich habe den Bus verpasst.",
    "Der Zug fährt um acht Uhr ab.",
    "Kannst du mir bitte helfen?",
    "Ich verstehe die Frage nicht.",
    "Wir fahren im Sommer ans Meer.",
    "Meine Schwester wohnt in einer kleinen Wohnung.",
    "Wir haben viel gelacht und lange geredet.",
    "Im Winter wird es früh dunkel.",
    "Die Kinder spielen im Garten.",
    "Der Kuchen schmeckt sehr gut.",
    "Ich habe heute keine Lust zu kochen.",
    "Lass uns morgen weiterreden.",
    "Kannst du das Fenster bitte öffnen?",
    "Das Konzert beginnt um zwanzig Uhr.",
    "Mein Handy ist leer, ich muss es aufladen.",
    "Ich freue mich auf die Ferien.",
    "Wir haben uns lange nicht gesehen.",
    "Entschuldigung, wo ist der Bahnhof?",
    "Ich hätte gern ein Glas Wasser.",
    "Das Restaurant hat montags geschlossen.",
    "Der Laden öffnet um neun Uhr.",
    "Heute ist mein erster Tag im neuen Job.",
    "Ich lese gerade ein spannendes Buch.",
    "Das Wasser ist zu kalt zum Baden.",
    "Mein Bruder ist zwei Jahre älter als ich.",
    "Die Katze schläft auf dem Sofa.",
    "Ich habe meinen Schlüssel verloren.",
    "Wir sollten mehr Wasser trinken.",
    "Kommt ihr heute Abend auch?",
    "Ich habe heute sehr viel zu tun.",
    "Danke für deine Hilfe!",
    "Schönen Abend noch!",
    "Gute Nacht und schlaf gut!",
    "Herzlichen Glückwunsch zum Geburtstag!",
    "Bis morgen!",
    "Ich komme gleich.",
    "Ist das dein Fahrrad?",
    "Wir essen heute Abend Pizza.",
    "Ich habe eine Frage zu meiner Rechnung.",
    "Bitte ruf mich zurück.",
    "Der Termin wurde auf Freitag verschoben.",
    "Ich bin um sieben Uhr aufgestanden.",
    "Ich habe gestern lange gearbeitet.",
    "Das ist mir egal.",
    "Woher kommst du?",
    "Ich komme aus einer kleinen Stadt im Norden.",
    "Morgen soll es schneien.",
    "Er ist gestern Abend spät nach Hause gekommen.",
    "Wir haben im Urlaub viele Fotos gemacht.",
    "Das Licht im Flur ist kaputt.",
    "Meine Oma backt den besten Kuchen.",
    "Die Nachbarn feiern heute eine Party.",
    "Hast du schon gefrühstückt?",
    "Das war ein schöner Tag.",
)

BUILTIN_EN: Tuple[str, ...] = (
    "I think he is coming tomorrow.",
    "I hope you feel better soon.",
    "We will meet if it doesn't rain.",
    "Can you help me with this?",
    "I don't know where my keys are.",
    "Their house is next to the park.",
    "There is a cat in the garden.",
    "There are two apples on the table.",
    "They're going to the cinema tonight.",
    "It's raining again today.",
    "The dog wagged its tail.",
    "Your bag is on the table.",
    "You're welcome to join us.",
    "She is taller than her brother.",
    "We had dinner and then watched a film.",
    "Then we went home.",
    "I'm too tired to go out.",
    "It was too cold to swim.",
    "I want to go to the beach.",
    "Don't lose your ticket.",
    "The weather affects my mood.",
    "I believe you are right.",
    "I received your message yesterday.",
    "Please keep these files separate.",
    "I will definitely call you tomorrow.",
    "It isn't necessary to bring anything.",
    "We can't wait until the weekend.",
    "The meeting starts at nine o'clock.",
    "I've lived in this city for two years.",
    "Where were you last night?",
    "Whose jacket is this?",
    "Who's coming to the party?",
    "Thank you for your help!",
    "See you tomorrow!",
    "How are you today?",
    "What are you doing this weekend?",
    "I need to buy some bread and milk.",
    "The train was late again.",
    "My phone battery is almost empty.",
    "Could you please close the window?",
    "I usually drink coffee in the morning.",
    "We went for a walk in the park.",
    "The children are playing outside.",
    "This cake tastes really good.",
    "I didn't hear the alarm this morning.",
    "She doesn't like cold weather.",
    "He won't be home before eight.",
    "Let's meet at the station.",
    "I'm sorry I'm late.",
    "I forgot my umbrella at home.",
    "The shop opens at ten.",
    "Our neighbors are very friendly.",
    "Do you have time tonight?",
    "I'll send you the address later.",
    "The restaurant is closed on Mondays.",
    "My sister works at the library.",
    "It was a beautiful day.",
    "We have a lot of work to do.",
    "I'm looking forward to the holidays.",
    "Can you tell me what time it is?",
    "The bus leaves in five minutes.",
    "I'm not sure if this is correct.",
    "He said that he would call later.",
    "If you need help, just ask.",
    "Although it was cold, we went swimming.",
    "Because the bus was late, I walked.",
    "I'll wait until you are ready.",
    "We stayed at home because it was raining.",
    "The beginning of the movie was boring.",
    "I really enjoyed the concert.",
    "My friend lives in a small town.",
    "The government announced new rules.",
    "We need to protect the environment.",
    "That is a very interesting idea.",
    "Please write your name here.",
    "I have a question about my bill.",
    "The kids lost their ball in the river.",
    "I usually go to bed at eleven.",
    "Could you speak a bit more slowly?",
    "Happy birthday to you!",
    "Have a nice evening!",
    "Good night and sleep well!",
    "Is this your bike?",
    "I can't find my glasses.",
    "We should drink more water.",
    "The movie was better than I expected.",
    "The room is quite small but cozy.",
    "Our meeting is on Wednesday.",
    "I was surprised by the news.",
    "We finally found a nice apartment.",
)


_BUILTIN_DE_SET = frozenset(BUILTIN_DE)


def _plain_cap(word: str) -> bool:
    """Nur der erste Buchstabe groß ("Haus", "Don't"), keine Abkürzung wie "NATO" oder "HTML"."""
    return word[:1].isupper() and not any(ch.isupper() for ch in word[1:])


def builtin_sentences(lang: str) -> List[str]:
    """Die eingebauten kurzen Alltagssätze ("de" oder "en") als neue Liste."""
    if lang == "de":
        return list(BUILTIN_DE)
    if lang == "en":
        return list(BUILTIN_EN)
    raise ValueError(f"unbekannte Sprache: {lang!r}")


def good_sentences(text: str, min_len: int = 40, max_len: int = 220) -> List[str]:
    out = []
    for s in SENT_RE.split(text.replace("\n", " ")):
        s = s.strip()
        if not (min_len <= len(s) <= max_len) or s[-1] not in ".!?" or _ABBREV_END.search(s) or _MOJIBAKE.search(s):
            continue
        if any(x in s for x in ("http", "www.", "@", "|", "[", "]", "{", "}", "  ", "\t", "©", "...")):
            continue
        letters = sum(ch.isalpha() for ch in s)
        if letters < 0.75 * len(s) or sum(ch.isdigit() for ch in s) > 6:
            continue
        out.append(s)
    return out


# ---------------------------------------------------------------- Fehler einbauen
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


# Schreibvarianten, die ein Tippfehler zufällig treffen kann und die trotzdem korrekt sind
# (colour/color, travelled/traveled, centre/center, Thunfisch/Tunfisch ...). _variant_key bildet
# beide Formen auf denselben Schlüssel ab; solche "Fehler" werden verworfen.
_VARIANT_PAIRS = {
    "en": (("aluminium", "aluminum"), ("ageing", "aging"), ("mould", "mold"), ("smoulder", "smolder"),
           ("storey", "story"), ("whiskey", "whisky"), ("practise", "practice"), ("focuss", "focus")),
    "de": (("thunfisch", "tunfisch"), ("spaghetti", "spagetti"), ("joghurt", "jogurt"), ("panther", "panter"),
           ("myrrhe", "myrre"), ("aufwändig", "aufwendig")),
}
_RE_END = re.compile(r"(?<=[bcdfgkmnptvz])re(?=s?$|d$)")  # centre -> center, metres -> meters


def _variant_key(word: str, lang: str) -> str:
    w = word.lower()
    for a, b in _VARIANT_PAIRS[lang]:
        w = w.replace(a, b)
    if lang == "en":
        w = w.replace("our", "or").replace("ll", "l").replace("dgement", "dgment").replace("ae", "e")
        w = w.replace("oe", "e").replace("iz", "is").replace("yz", "ys").replace("nce", "nse")
        w = _RE_END.sub("er", w)
    else:
        w = w.replace("nzi", "nti")  # Potenzial/Potential, essenziell/essentiell
    return w


def _is_variant(word: str, bad: str, lang: str) -> bool:
    """True, wenn bad nur eine andere zulässige Schreibweise von word ist (kein echter Fehler)."""
    return _variant_key(word, lang) == _variant_key(bad, lang)


@lru_cache(maxsize=None)
def _word_re(word: str) -> "re.Pattern[str]":
    """Muster für ein ganzes Wort; ein kleingeschriebenes Wort darf am Satzanfang groß stehen."""
    if word[0].islower():
        return re.compile(rf"\b[{word[0]}{word[0].upper()}]{re.escape(word[1:])}\b")
    return re.compile(rf"\b{re.escape(word)}\b")


def _same_case(found: str, repl: str) -> str:
    """Übernimmt die Großschreibung des ersten Buchstabens von found auf repl."""
    if found[:1].isupper() and repl[:1].islower():
        return repl[0].upper() + repl[1:]
    return repl


def _touched(text: str, touched: Set[str]) -> bool:
    return any(w in touched for w in WORD_RE.findall(text))


def _mark(text: str, touched: Set[str]) -> None:
    """Merkt sich veränderte Wörter, damit kein zweiter Fehler dasselbe Wort trifft
    (sonst würden die Änderungshinweise eine falsche Form als richtig nennen)."""
    touched.update(WORD_RE.findall(text))


def _dict_cands(t: str, table: Dict[str, str], touched: Set[str]):
    out = []
    for good, bad in table.items():
        m = _word_re(good).search(t)
        if m and not _touched(m.group(0), touched):
            out.append((m, _same_case(m.group(0), bad)))
    return out


def _typo_cands(t: str, touched: Set[str]) -> list:
    """Wörter für Tippfehler: nur Buchstaben (keine Zahlen wie "1990er"), mindestens 5 Zeichen,
    unverändert, nicht Teil von "don't"/"geht's"."""
    return [m for m in WORD_RE.finditer(t) if m.group(0).isalpha() and len(m.group(0)) >= 5
            and m.group(0) not in touched
            and t[m.start() - 1:m.start()] not in ("'", "’") and t[m.end():m.end() + 1] not in ("'", "’")]


def _de_order(s: str, rnd: random.Random) -> List[str]:
    """Reihenfolge der Fehlerarten; häufige echte Fehler kommen bevorzugt zuerst, wenn der Satz passt."""
    ops = ["common", "conf", "dass", "ss", "old", "case_noun", "comma", "typo", "typo"]
    if rnd.random() < CASE_START_P:
        ops.append("case_start")
    rnd.shuffle(ops)
    front = []
    if _DASS_ANY.search(s):
        if rnd.random() < DASS_PRIORITY:
            front.append("dass")
    elif _DAS_REL.search(s) and rnd.random() < DAS_PRIORITY:
        front.append("dass")
    if any(p.search(s) for p, _, _ in DE_CONFUSIONS) and rnd.random() < CONF_PRIORITY:
        front.append("conf")
    return front + [o for o in ops if o not in front]


class _Edit:
    """Fehlerhafter Satz im Aufbau. Merkt sich, wo jede Änderung steht, damit die Hinweise
    am Ende in Lesereihenfolge ausgegeben werden."""

    def __init__(self, s: str):
        self.t = s
        self.recs: List[Tuple[int, str]] = []

    def __len__(self) -> int:
        return len(self.recs)

    def put(self, start: int, end: int, new: str, *notes: str) -> None:
        d = len(new) - (end - start)
        self.recs = [(p + d if p > start else p, n) for p, n in self.recs]
        self.recs.extend((start, n) for n in notes)
        self.t = self.t[:start] + new + self.t[end:]

    def notes(self) -> List[str]:
        return [n for _, n in sorted(self.recs, key=lambda r: r[0])]


def _case_start(e: _Edit, touched: Set[str], note: str) -> None:
    """Satzanfang klein ("Heute" -> "heute"); `note` mit {w} = richtige Form."""
    t = e.t
    first = _FIRST_WORD.match(t) if t[0].isupper() else None
    if first and _plain_cap(first.group(0)) and not _touched(first.group(0), touched):
        w = first.group(0)
        bad = w[0].lower() + w[1:]
        e.put(0, len(w), bad, note.format(w=w))
        _mark(bad, touched)


def corrupt_de(s: str, rnd: random.Random, n_err: int) -> Tuple[str, List[str]]:
    """Baut bis zu n_err Fehler ein. Gibt (fehlerhafter Satz, Beschreibungen) zurück.

    Jede Beschreibung nennt "falsch → richtig", in der Reihenfolge des Satzes; ein Fehler
    (das/dass ohne Komma) kann zwei Beschreibungen liefern."""
    e = _Edit(s)
    touched: Set[str] = set()
    for op in _de_order(s, rnd):
        if len(e) >= n_err:
            break
        t = e.t
        if op == "common":
            cands = _dict_cands(t, DE_COMMON, touched)
            if cands:
                m, bad = rnd.choice(cands)
                e.put(m.start(), m.end(), bad, f"„{bad}“ → „{m.group(0)}“")
                _mark(bad, touched)
        elif op == "conf":
            cands = [(m, repl, expl) for p, repl, expl in DE_CONFUSIONS
                     for m in [p.search(t)] if m and not _touched(m.group(0), touched)]
            if cands:
                m, repl, expl = rnd.choice(cands)
                bad = m.expand(repl)
                e.put(m.start(), m.end(), bad, f"„{bad}“ → „{m.group(0)}“ ({expl})")
                _mark(bad, touched)
        elif op == "dass":
            m = _DASS_COMMA.search(t)
            if m and not _touched(m.group(0), touched):  # ", dass" -> " das" (Komma fehlt auch) oder ", das"
                if rnd.random() < DASS_COMMA_P:
                    e.put(m.start(), m.end(), " das", "„das“ → „dass“ (Konjunktion)", "Komma vor „dass“ ergänzt")
                else:
                    e.put(m.start(), m.end(), ", das", "„das“ → „dass“ (Konjunktion)")
                touched.add("das")
                continue
            m = _DASS_ANY.search(t)
            if m and not _touched(m.group(0), touched):  # "Dass ..." am Satzanfang, "ohne dass", Komma schon weg
                bad = m.group(1) + "as"
                e.put(m.start(), m.end(), bad, f"„{bad}“ → „{m.group(0)}“ (Konjunktion)")
                touched.add(bad)
                continue
            m = _DAS_REL.search(t)
            if m and rnd.random() < 0.5 and not _touched(m.group(0), touched):
                # ", das ist" / ", das heißt": Demonstrativpronomen; ", das ich ...": Relativpronomen;
                # ", das Auto" / ", das neue Auto": Artikel. Der Hinweis legt sich deshalb nicht fest.
                e.put(m.start(), m.start() + 5, ", dass", "„dass“ → „das“ (Pronomen oder Artikel, keine Konjunktion)")
                touched.add("dass")
        elif op == "ss":
            cands = [m for m in WORD_RE.finditer(t) if "ß" in m.group(0) and m.group(0) not in touched]
            if cands:
                m = rnd.choice(cands)
                bad = m.group(0).replace("ß", "ss")
                e.put(m.start(), m.end(), bad, f"„{bad}“ → „{m.group(0)}“")
                _mark(bad, touched)
        elif op == "old":
            cands = _dict_cands(t, DE_OLD, touched)
            if cands:
                m, bad = rnd.choice(cands)
                e.put(m.start(), m.end(), bad, f"„{bad}“ → „{m.group(0)}“ (neue Rechtschreibung)")
                _mark(bad, touched)
        elif op == "case_noun":
            words = [m for m in WORD_RE.finditer(t) if m.start() > 0 and m.group(0)[0].isupper()
                     and m.group(0)[1:].islower() and m.group(0).isalpha() and len(m.group(0)) > 3
                     and m.group(0) not in touched and m.group(0) not in CASE_OPTIONAL]
            if words:
                m = rnd.choice(words)
                w = m.group(0)
                bad = w[0].lower() + w[1:]
                e.put(m.start(), m.end(), bad, f"„{bad}“ → „{w}“ (Großschreibung)")
                _mark(bad, touched)
        elif op == "case_start":
            _case_start(e, touched, "Satzanfang groß: „{w}“")
        elif op == "comma":
            subj = DE_SUBJ_BUILTIN if s in _BUILTIN_DE_SET else DE_SUBJ
            cands = [c for c in subj if f", {c} " in t and c not in touched
                     and not re.search(rf", {c} {_COMMA_FORMULA}", s)]  # im Originalsatz prüfen
            if cands:
                c = rnd.choice(cands)
                i = t.index(f", {c} ")
                e.put(i, i + 1, "", f"Komma vor „{c}“ ergänzt")
        elif op == "typo":
            words = _typo_cands(t, touched)
            if words:
                m = rnd.choice(words)
                w = m.group(0)
                bad = _typo(w, rnd)
                if bad != w and not _is_variant(w, bad, "de"):
                    e.put(m.start(), m.end(), bad, f"„{bad}“ → „{w}“")
                    _mark(bad, touched)
    if not e:  # nichts anderes passt ("Wie spät ist es?")
        _case_start(e, touched, "Satzanfang groß: „{w}“")
    return e.t, e.notes()


def corrupt_en(s: str, rnd: random.Random, n_err: int) -> Tuple[str, List[str]]:
    """Englisches Gegenstück zu corrupt_de (Tippfehler, Homophone, Apostrophe, Großschreibung)."""
    e = _Edit(s)
    touched: Set[str] = set()
    ops = ["common", "homophone", "apostrophe", "i", "typo", "typo"]
    if rnd.random() < CASE_START_P:
        ops.append("case_start")
    rnd.shuffle(ops)
    for op in ops:
        if len(e) >= n_err:
            break
        t = e.t
        if op in ("common", "apostrophe", "homophone"):
            if op == "homophone":
                cands = []
                for good, bad in EN_HOMOPHONES:
                    m = _word_re(good).search(t)
                    if m and not _touched(m.group(0), touched):
                        cands.append((m, _same_case(m.group(0), bad)))
            else:
                cands = _dict_cands(t, EN_COMMON if op == "common" else EN_APOSTROPHE, touched)
            if cands:
                m, bad = rnd.choice(cands)
                e.put(m.start(), m.end(), bad, f'"{bad}" → "{m.group(0)}"')
                _mark(bad, touched)
        elif op == "i":
            m = re.search(r"(?<= )I(?=[ '])", t)
            if m and "I" not in touched:
                e.put(m.start(), m.end(), "i", '"i" → "I"')
                touched.update({"I", "i"})
        elif op == "case_start":
            _case_start(e, touched, 'capital letter at the start: "{w}"')
        elif op == "typo":
            words = _typo_cands(t, touched)
            if words:
                m = rnd.choice(words)
                w = m.group(0)
                bad = _typo(w, rnd)
                if bad != w and not _is_variant(w, bad, "en"):
                    e.put(m.start(), m.end(), bad, f'"{bad}" → "{w}"')
                    _mark(bad, touched)
    if not e:
        _case_start(e, touched, 'capital letter at the start: "{w}"')
    return e.t, e.notes()


# ---------------------------------------------------------------- Aufgaben
DE_PROMPTS = ["Korrigiere die Rechtschreibung: {x}", "Bitte verbessere die Fehler in diesem Satz:\n{x}",
              "Ist dieser Satz richtig geschrieben?\n„{x}“", "Kannst du das korrigieren? {x}",
              "Rechtschreibung und Grammatik prüfen:\n{x}", "Verbessere bitte: {x}", "korrigier mal: {x}",
              "Finde die Fehler: {x}", "Korrigiere: {x}", "korrigiere: {x}", "Ist das richtig so? {x}",
              "Bitte Rechtschreibung prüfen: {x}", "Stimmt die Rechtschreibung? {x}", "Korrigiere bitte: {x}",
              "Ist der Satz so richtig? „{x}“", "Prüfe bitte die Rechtschreibung:\n{x}", "Schreibt man das so? {x}",
              "Korrigiere den Satz: {x}", "{x}\nIst das so richtig?"]
EN_PROMPTS = ["Fix the spelling: {x}", "Please correct the mistakes in this sentence:\n{x}",
              "Is this sentence spelled correctly?\n\"{x}\"", "Proofread this: {x}", "Correct this please: {x}",
              "Correct: {x}", "correct this: {x}", "Is this right? {x}", "Check the spelling: {x}",
              "Is the spelling correct? {x}", "Fix any mistakes: {x}", "Spell check: {x}",
              "Can you correct this? {x}", "{x}\nIs this correct?"]
CLEAN_ANSWER = {"de": "Der Satz ist korrekt geschrieben, ich finde keine Fehler.",
                "en": "The sentence is spelled correctly; I don't see any mistakes."}
DE_HEADS = ["Korrigiert:", "Richtig geschrieben:", "Verbesserte Fassung:"]
EN_HEADS = ["Corrected:", "Corrected version:", "Here is the corrected sentence:"]


def make_task(sentence: str, lang: str, rnd: random.Random, clean_p: float = CLEAN_P) -> Optional[Dict]:
    """Eine Aufgabe aus einem korrekten Satz; None, wenn sich kein Fehler einbauen ließ.

    Antwortformat: Überschrift, korrigierter Satz, Leerzeile, "Änderungen:"/"Changes:" mit
    einer Zeile "- falsch → richtig" je Änderung."""
    if rnd.random() < clean_p:
        bad, notes = sentence, []
    else:
        n = rnd.choice([1, 1, 2, 2, 3])
        bad, notes = (corrupt_de if lang == "de" else corrupt_en)(sentence, rnd, n)
        # ein Tippfehler kann ein obszönes Wort ergeben (Buchstabe fehlt oder ist vertauscht)
        if not notes or bad == sentence or unsafe_reason(bad) == "explicit":
            return None
    prompts = DE_PROMPTS if lang == "de" else EN_PROMPTS
    q = rnd.choice(prompts).format(x=bad)
    if not notes:
        a = CLEAN_ANSWER["de" if lang == "de" else "en"]
    elif lang == "de":
        a = f"{rnd.choice(DE_HEADS)}\n{sentence}\n\nÄnderungen:\n" + "\n".join(f"- {n}" for n in notes)
    else:
        a = f"{rnd.choice(EN_HEADS)}\n{sentence}\n\nChanges:\n" + "\n".join(f"- {n}" for n in notes)
    return {"messages": [{"role": "user", "content": q}, {"role": "assistant", "content": a}],
            "source": f"spelling_{lang}", "lang": lang}


def _builtin_tasks(lang: str, n: int, rnd: random.Random) -> List[Dict]:
    """n Aufgaben aus der eingebauten Liste (Sätze reihum, Fehler jedes Mal neu; keine doppelten Fragen)."""
    sents = builtin_sentences(lang)
    out: List[Dict] = []
    seen: Set[str] = set()
    order: List[str] = []
    tries = 0
    while len(out) < n and tries < 50 * n + 100:
        tries += 1
        if not order:
            order = sents[:]
            rnd.shuffle(order)
        t = make_task(order.pop(), lang, rnd)
        if t and t["messages"][0]["content"] not in seen:
            seen.add(t["messages"][0]["content"])
            out.append(t)
    return out


def _web_sentence(s: str, lang: str) -> Optional[str]:
    """Satz aus good_sentences() als korrekte Vorlage: normale Leerzeichen, oder None, wenn er nicht taugt
    (klein beginnendes Bruchstück, ungepaarte Klammern; Deutsch auch Schweizer ss, alte Rechtschreibung,
    Wikipedia-Reste, fremde Schrift oder ungepaarte Anführungszeichen)."""
    s = " ".join(s.replace("\u00ad", "").split())  # auch geschützte Leerzeichen
    if not s or s[0].islower() or s.count("(") != s.count(")"):
        return None
    if lang == "de" and (_CH_SS.search(s) or _OLD_DE.search(s) or _BROKEN_DE.search(s) or s.count("„") != s.count("“")
                         or any(ch.isalpha() and ord(ch) >= 0x250 for ch in s)):
        return None
    return s


def spelling_tasks(texts: Iterable[str], lang: str, n: int, seed: int = 0,
                   mix_builtin: float = 0.3) -> List[Dict]:
    """Bis zu n Rechtschreib-Aufgaben, gemischt in zufälliger Reihenfolge.

    mix_builtin ist der Anteil der Aufgaben aus den eingebauten Alltagssätzen, der Rest
    stammt aus den Sätzen der Webtexte. Reichen die Texte nicht, wird die Zahl der
    eingebauten Aufgaben anteilig gekürzt, damit der Anteil stimmt. Nur eingebaute
    Aufgaben (ohne Texte): mix_builtin=1.0."""
    if not 0.0 <= mix_builtin <= 1.0:
        raise ValueError(f"mix_builtin muss zwischen 0 und 1 liegen: {mix_builtin}")
    rnd = random.Random(seed)
    n_builtin = int(round(n * mix_builtin))
    n_web = n - n_builtin
    web: List[Dict] = []
    if n_web > 0:
        for text in texts:
            for s in good_sentences(text):
                s = _web_sentence(s, lang)
                if s is None:
                    continue
                if rnd.random() < 0.35:  # nicht jeden Satz eines Dokuments nehmen
                    continue
                t = make_task(s, lang, rnd)
                if t:
                    web.append(t)
                    if len(web) >= n_web:
                        break
            if len(web) >= n_web:
                break
        if len(web) < n_web:
            n_builtin = min(n_builtin, int(round(len(web) * mix_builtin / (1.0 - mix_builtin))))
    out = web + _builtin_tasks(lang, n_builtin, rnd)
    rnd.shuffle(out)
    return out
