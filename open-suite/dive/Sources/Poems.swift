import Foundation
import os

/// Eigene kurze Gedichte, damit „schreib ein Gedicht“ sofort losgeht. Für andere Themen dichtet Claude.
enum Poems {
    static let all: [String: [String]] = [
        "": ["Der Tag klappt leise auf sein Licht,\nein Vogel probt sein erstes Lied.\nDie Eile kommt, ich folge nicht\nund schau, was vor dem Fenster zieht.\n\nEin Blatt, ein Schatten, etwas Wind,\nmehr braucht der Morgen heute nicht.\nWer kurz mal nichts tut, der gewinnt\nein kleines Stück vom großen Licht.",
             "Ein Boot aus Papier\nfährt los aus dem Zimmer,\ndie Welle sind wir,\ndas Ufer ist immer.\n\nEs trägt keine Fracht,\nnur Fragen und Träume,\nund segelt bei Nacht\ndurch wartende Räume.",
             "Ich sammle Kleinigkeiten ein:\nden Regenduft, den Kieselstein,\nden Satz, der mir im Ohr noch klingt,\nden Bus, der pünktlich Freunde bringt.\n\nUnd ist die Tasche abends voll,\ndann weiß ich, was ich schreiben soll."],
        "winter": ["Der Schnee legt sich auf Dach und Draht,\ndie Straße geht auf Socken.\nDer Garten schläft in weißer Saat\naus lauter leisen Flocken.\n\nEin Fenster leuchtet, warm und klein,\nder Atem malt darauf.\nBleib noch ein bisschen mit mir hier drin,\nder Frühling wacht schon auf."],
        "weihnacht": ["Die Kerze zählt die Stunden mit,\nes duftet süß im ganzen Haus.\nVom Flur her klingt ein leiser Schritt,\ndann macht wer alle Lampen aus.\n\nJetzt glänzt der Baum, jetzt wird es still,\nund jeder denkt für sich daran,\nwas man nicht kaufen kann noch will\nund trotzdem gern verschenken kann."],
        "frühling": ["Ein Krokus klopft von unten an,\ndie Erde macht ihm auf.\nDie Sonne tut, so gut sie kann,\nund legt noch Wärme drauf.\n\nDie Jacke bleibt im Schrank allein,\ndas Fahrrad quietscht vor Glück.\nEs riecht nach Gras und Sonnenschein,\ndas Leben kommt zurück."],
        "sommer": ["Das Eis tropft schneller, als man schleckt,\nder Asphalt flimmert, weich und warm.\nDie Grille hat den Takt entdeckt,\ndas Handtuch hängt mir überm Arm.\n\nDer Abend will nicht dunkel sein,\ner bleibt noch auf, genau wie wir,\nund schenkt uns einen Rest vom Schein\nund Sterne überm Gartentür."],
        "herbst": ["Der Wind blättert den Ahorn um\nund liest ihn Seite für Seite.\nDie Blätter drehen sich leise herum\nund tanzen hinaus in die Weite.\n\nEin Igel raschelt sich sein Bett,\nder Nebel zieht die Decke zu.\nAuch Abschied kann, so bunt, so nett,\nein Anfang sein. Was meinst denn du?"],
        "meer": ["Das Meer erzählt und wiederholt\nseit immer seinen einen Satz.\nDie Sonne hat ihn überholt\nund nimmt am Horizont jetzt Platz.\n\nIch halte eine Muschel fest,\ndarin rauscht alles noch einmal,\nund was die Flut mir übrig lässt,\nist Salz und Glanz und ein Stück Schal."],
        "katz": ["Die Katze wohnt nicht hier bei mir,\nich wohne eher hier bei ihr.\nSie prüft mein Buch, sie prüft mein Bett,\nsie findet nur das Warme nett.\n\nUnd ruf ich sie, dann kommt sie nicht.\nDoch lösche ich am Abend Licht,\ndann schnurrt es leise an mein Ohr:\nIch hatte dich heut trotzdem vor."],
        "hund": ["Er freut sich, wenn ich gehe, kaum,\nund wenn ich komme, wie im Traum.\nEr kennt den Weg, er kennt den Wind,\ner weiß, wo alle Stöcke sind.\n\nEr fragt nicht viel, er hört mir zu\nund legt den Kopf auf meinen Schuh.\nWer so geliebt wird, Tag für Tag,\nder merkt erst, was er selber mag."],
        "freund": ["Ein Freund ist wie ein zweites Licht,\nman merkt es erst im Dunkeln.\nEr sagt nicht viel, er drängt mich nicht,\ner bringt den Rest zum Funkeln.\n\nWir lachen über nichts zu zweit\nund schweigen über vieles.\nEr ist der beste Teil der Zeit\nund nicht der Rest des Spieles."],
        "nacht": ["Die Stadt klappt ihre Fenster zu,\nder Mond geht seine Runde.\nDie Ampel blinkt für niemand, du,\nund still wird jede Stunde.\n\nEin letzter Bus trägt Licht vorbei,\ndann ist die Straße Meer.\nDie Nacht macht alle Träume frei\nund gibt sie morgen her."],
        "minecraft": ["Aus einem Block wird bald ein Haus,\naus Holz und Stein und Licht.\nDer Creeper kommt, ich schau nicht raus\nund öffne besser nicht.\n\nIch grabe tief, ich finde Glanz,\ndie Fackel zeigt den Gang.\nDann baue ich den Turm noch ganz\nund schau dem Morgen lang."],
        "lieb": ["Ich hab dir nichts mitgebracht,\nnur diesen Weg zu dir,\nein Lachen, halb für mich gedacht\nund halb schon lange hier.\n\nUnd fragst du, was es heißen soll,\ndann weiß ich keinen Reim.\nMein Herz ist nur auf einmal voll,\nund bei dir ist daheim."],
        "mama": ["Du weißt, wo alle Dinge sind,\ndu hörst, was ich nicht sage.\nFür dich bleib ich ein bisschen Kind\nan jedem meiner Tage.\n\nDu hast mir Mut in jede Tasche\nganz heimlich mitgesteckt.\nIch hab, so oft ich danach hasche,\nihn immer dort entdeckt."],
    ]
    private static let more = ["schnee": "winter", "weihnachten": "weihnacht", "weihnacht": "weihnacht", "advent": "weihnacht", "strand": "meer", "see": "meer", "ozean": "meer", "kätzchen": "katz", "kater": "katz", "freundschaft": "freund", "mond": "nacht", "stern": "nacht", "liebe": "lieb", "mutter": "mama", "mutti": "mama"]

    /// Das Thema aus einem Wort, falls es dafür ein Gedicht gibt.
    static func theme(_ word: String) -> String? {
        let w = word.lowercased()
        return w.isEmpty ? nil : all[w] != nil ? w : more[w] ?? stems[Memory.stem(w)]
    }
    /// Dieselben Themen in gekürzter Form, so wie das Gedächtnis sie vergleicht („Winter“ wird dort „wint“).
    private static let stems: [String: String] = Dictionary(all.keys.filter { !$0.isEmpty }.map { (Memory.stem($0), $0) } + more.map { (Memory.stem($0.key), $0.value) }, uniquingKeysWith: { a, _ in a })
    private static let last = OSAllocatedUnfairLock(initialState: [String: Int]())
    /// Jedes Mal ein anderes, solange der Vorrat reicht.
    static func pick(_ theme: String) -> String? {
        guard let list = all[theme], !list.isEmpty else { return nil }
        let i = last.withLock { l -> Int in let n = l[theme].map { ($0 + 1) % list.count } ?? Int.random(in: 0..<list.count); l[theme] = n; return n }
        // Jede Zeile beginnt groß, sonst verbessern Pages und Co. das mitten im Gedicht.
        return list[i].split(separator: "\n", omittingEmptySubsequences: false).map { $0.prefix(1).uppercased() + $0.dropFirst() }.joined(separator: "\n")
    }
}
