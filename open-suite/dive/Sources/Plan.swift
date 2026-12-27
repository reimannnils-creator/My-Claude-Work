import Foundation
import os

/// Ein Schritt, den Dive ohne Internet selbst erledigt.
enum Quick: Equatable {
    case open(String, new: Bool = false) // App öffnen, bei Pages und Co. gleich mit leerem Dokument
    case way(String, [Memory.Step]) // ein gelernter Klickweg für diesen Satz
    case quit(String)               // App beenden
    case press(String, String)      // Taste, und was dabei passiert
    case site(String, String)       // Adresse, und wie sie heißt
    case click(String)              // Knopf oder Link mit dieser Beschriftung
    case write(String)              // Text ins aktive Feld tippen
    case draw(Drawing)              // ein einfaches Bild auf den Bildschirm malen
    case note(String)               // etwas auf den Bildschirm schreiben
    case wipe                       // Gemaltes wegwischen
    case mark(String)               // etwas auf dem Bildschirm umkreisen
    case menu(String)               // Menüpunkt der vorderen App
    case hold(Hold)                 // Taste, Maustaste oder Knopf gedrückt halten
    case release                    // wieder loslassen
    case move(Move)                 // Bewegung im Spiel
    case glide(Glide)               // mit zwei Fingern scrollen oder zoomen
    case quitMine                   // alles schließen, was Dive selbst geöffnet hat

    /// Danach wird nach dem Anhalten nicht noch einmal angefangen.
    var isHolding: Bool { if case .hold = self { return true }; if case .move = self { return true }; return false }
}

/// Was in einem Satz steckt: die Schritte, die lokal gehen, und ob für den Rest Claude nötig ist.
struct Plan: Equatable {
    var steps: [Quick] = []
    var rest = false
    /// Auch der letzte Schritt darf laufen, bevor der Satz zu Ende ist (harmlos und ganz sicher erkannt).
    var early = false
    /// So lange noch abwarten, ob der Satz weitergeht.
    var hold = 0.12
    static let ask = Plan(rest: true)
    static let ignore = Plan()
    var isIgnore: Bool { steps.isEmpty && !rest }
    static func == (a: Plan, b: Plan) -> Bool { a.steps == b.steps && a.rest == b.rest }
}

/// Holt aus einem Satz heraus, wonach gesucht, worauf geklickt und was getippt werden soll.
/// Ob der Satz das überhaupt meint, entscheidet das kleine Modell.
enum Slots {
    private static let joints: Set<String> = ["und", "dann", "danach", "anschließend"]
    private static let softeners: Set<String> = ["bitte", "mal", "jetzt", "doch", "gleich", "noch", "auch", "kurz", "schnell", "einmal"]
    /// Damit fängt ein Auftrag gern an, ohne dass es schon das Verb wäre.
    private static let lead = softeners.union(joints).union(["nun", "erstmal", "erst", "zuerst", "so", "ok", "okay", "also", "hey", "dive", "als", "nächstes"])
    static let verbs: Set<String> = ["öffne", "öffnen", "starte", "mach", "mache", "geh", "gehe", "such", "suche", "google", "googel", "klick", "klicke", "drück", "drücke",
        "schreib", "schreibe", "tipp", "tippe", "scroll", "scrolle", "zoom", "zoome", "schließ", "schließe", "beende", "spiel", "spiele", "zeig", "zeige", "lies", "kopier", "kopiere", "füg", "füge",
        "wechsel", "wechsle", "lad", "lade", "speicher", "speichere", "bau", "baue", "mal", "male", "zeichne", "wisch", "wische", "umkreise", "wähl", "wähle", "schick", "schicke", "stell", "stelle", "erstell", "erstelle",
        "lösch", "lösche", "ändere", "sag", "nimm", "zieh", "ziehe", "markier", "markiere", "ruf", "hol", "bring", "leg", "lege", "fang", "erklär", "erkläre", "übersetz", "übersetze",
        "halt", "halte", "lauf", "laufe", "renn", "renne", "spring", "springe", "dreh", "drehe", "schau", "guck", "setz", "setze", "grab", "hau", "schlag", "iss", "schleich"]

    /// Fängt damit etwas an, ist es ein neuer Auftrag, auch ohne „und“: „Öffne Pages, leg eine Tabelle an, mach sie blau“
    private static let heads: Set<String> = ["öffne", "starte", "mach", "mache", "leg", "lege", "erstell", "erstelle", "füg", "füge", "schreib", "schreibe", "tippe", "klick", "klicke", "wähle", "drück", "drücke", "zeichne", "male", "färbe",
        "gib", "gebe", "nenn", "nenne", "bau", "setz", "setze", "schließ", "schließe", "scrolle", "zoome", "ziehe", "markier", "markiere", "lösch", "lösche", "speicher", "speichere", "kopier", "kopiere", "dreh", "drehe", "stelle", "baue", "ändere", "geh", "gehe"]
    /// Diese Wörter vor dem Verb heißen: Hier fängt kein neuer Auftrag an („wenn ich öffne“).
    private static let leans: Set<String> = ["ich", "du", "wir", "er", "sie", "man", "nicht", "zu", "nach", "wort", "auf", "das", "die", "der"]
    /// Ab `i` beginnt ein neuer Auftrag, obwohl kein „und“ davorsteht.
    private static func turns(_ words: [String], _ i: Int, _ now: [String]) -> Bool {
        guard now.count >= 2, heads.contains(Segmenter.plain(words[i])), !leans.contains(Segmenter.plain(words[i - 1])),
              let f = now.lazy.map(Segmenter.plain).first(where: { !lead.contains($0) }), heads.contains(f) else { return false }
        // Diktierter Text bleibt ganz: „Schreib ich komme gleich mach schon mal Tee“
        let so = now.joined(separator: " ")
        return !["schreib", "schreibe", "tippe"].contains(f) || write(so) == nil && now.count <= 9
    }

    /// So hört ein Auftrag auf, wenn das Verb hinten steht: „Pages öffnen und eine Tabelle anlegen und die blau machen“
    private static let tails: Set<String> = {
        let all = ["öffnen", "starten", "machen", "suchen", "klicken", "drücken", "schreiben", "tippen", "scrollen", "zoomen", "schließen", "beenden", "spielen", "kopieren", "einfügen", "hinzufügen", "wechseln", "laden", "speichern", "sichern",
            "bauen", "malen", "zeichnen", "wählen", "auswählen", "erstellen", "löschen", "ändern", "anlegen", "setzen", "drehen", "ziehen", "markieren", "färben", "einfärben", "exportieren", "einstellen", "umbenennen", "aufmachen", "zumachen"]
        return Set(all + all.map { ($0.hasSuffix("en") ? $0.dropLast(2) : $0.dropLast(1)) + "st" } + ["wechselst", "änderst", "speicherst", "sicherst", "öffnest", "startest", "beendest", "zeichnest", "lädst"])
    }()
    /// Vor dem „und“ oder „dann“ steht schon ein ganzer Auftrag, auch wenn danach kein Verb kommt.
    private static func closes(_ now: [String], _ joint: ArraySlice<String>) -> Bool {
        let w = now.map(Segmenter.plain)
        guard w.count > 1, !w.contains(where: ["wenn", "falls", "sobald", "schreib", "schreibe", "tippe", "tipp"].contains) else { return false }
        if tails.contains(w[w.count - 1]) { return true }
        // „Öffne Pages, dann eine Tabelle“, aber „mach es danach groß“ bleibt ein Auftrag.
        return joint.contains { ["dann", "danach", "anschließend"].contains(Segmenter.plain($0)) } && (w.first { !lead.contains($0) }).map(["öffne", "starte"].contains) == true
    }

    /// Teilt „öffne Safari und geh auf YouTube“ in zwei Teile. „Tim und Struppi“ bleibt ganz.
    static func clauses(_ sentence: String) -> [String] {
        let words = sentence.split(whereSeparator: \.isWhitespace).map(String.init)
        var out: [[String]] = [[]], i = 0
        while i < words.count {
            var j = i
            func paints(_ k: Int) -> Bool { // „… und mal ein Herz“
                k + 1 < words.count && Segmenter.plain(words[k]) == "mal" && ["ein", "eine", "einen", "mir", "zwei", "drei", "noch"].contains(Segmenter.plain(words[k + 1]))
            }
            while j < words.count, joints.contains(Segmenter.plain(words[j])) || (j > i && softeners.contains(Segmenter.plain(words[j])) && !paints(j)) { j += 1 }
            if i == 0, j > 0, j < words.count, verbs.contains(Segmenter.plain(words[j])) { i = j; continue } // „Und dann mach …“
            if j > i, !out[out.count - 1].isEmpty, j == words.count || verbs.contains(Segmenter.plain(words[j])) || closes(out[out.count - 1], words[i..<j]) {
                if j < words.count { out.append([]) }
                i = j
            } else if i > 0, j == i, turns(words, i, out[out.count - 1]) {
                out.append([words[i]]); i += 1
            } else {
                out[out.count - 1].append(words[i]); i += 1
            }
        }
        return out.map { $0.joined(separator: " ").trimmingCharacters(in: CharacterSet(charactersIn: " ,.!?;")) }.filter { !$0.isEmpty }
    }

    /// Dabei kommt gern noch etwas nach, das alles ändert, oder es ist gar kein Auftrag.
    private static let open: Set<String> = ["sag", "schick", "schicke", "erklär", "erkläre", "übersetz", "übersetze", "brief", "nachricht", "mail", "email", "whatsapp", "sms",
        "nicht", "kein", "keine", "wenn", "falls", "sobald", "bis", "bevor", "außer", "entweder", "oder"]
    private static let does = verbs.union(heads).union(tails).subtracting(["mal", "halt", "sag", "lies", "schau", "guck", "fang"])
    /// Lässt sich dieser Teil schon ausführen, während du den nächsten sagst? Diktierter Text wartet (da kommt gern
    /// noch, was drinstehen soll), ebenso alles, was sich nicht zurücknehmen lässt.
    static func standsAlone(_ clause: String) -> Bool {
        let w = Segmenter.plain(clause).split(separator: " ").map(String.init), low = clause.lowercased()
        return w.count > 1 && w.contains(where: does.contains) && !w.contains(where: open.contains) && !delicate.contains(where: low.contains) && write(clause) == nil
    }

    private static let asks: Set<String> = ["kannst", "könntest", "ich", "du", "wir"]
    /// Ist schon mitten im Satz klar, dass das ein Auftrag ist? Dann fängt Dive mit dem an, was sich zurücknehmen lässt.
    static func isClear(_ text: String) -> Bool {
        let w = Segmenter.plain(text).split(separator: " ").map(String.init)
        guard w.count >= 3, let f = w.first(where: { !lead.contains($0) }), does.contains(f) || asks.contains(f) || w[0] == "mal" else { return false }
        return standsAlone(text) && !takesBack(text)
    }
    static func joins(_ word: String) -> Bool { joints.contains(word) }
    private static let light: Set<String> = ["der", "die", "das", "den", "dem", "des", "ein", "eine", "einen", "einem", "einer", "eines", "in", "im", "ins", "an", "am", "auf", "aus", "mit", "von", "vom", "zu", "zum", "zur", "für", "bei", "und", "dann",
        "mir", "uns", "dir", "ich", "du", "es", "sie", "er", "wir", "bitte", "mal", "jetzt", "nun", "doch", "auch", "noch", "so", "also", "okay", "ok", "kannst", "könntest", "hier", "da", "mein", "meine", "meinen", "dein", "deine"]
    /// So viele Wörter mit eigener Bedeutung sind es schon.
    static func weight(_ text: String) -> Int { Segmenter.plain(text).split(separator: " ").count { !light.contains(String($0)) } }
    /// „Erstelle in Blockbench …“: Die App kann schon aufgehen, bevor der Satz zu Ende ist.
    /// „Mit Karten“ oder „mit Fotos“ meint meistens keine App.
    private static let everyday: Set<String> = ["karten", "notizen", "fotos", "musik", "kontakte", "erinnerungen", "bücher", "nachrichten", "vorschau", "wetter", "aktien", "home", "mail", "kalender", "rechner", "podcasts", "würfel", "kurzbefehle"]
    static func within(_ text: String, _ apps: [String]) -> String? {
        let w = text.split(whereSeparator: \.isWhitespace).map(String.init)
        for (i, x) in w.enumerated() where ["in", "im", "mit", "bei"].contains(Segmenter.plain(x)) {
            for n in [3, 2, 1] where i + n < w.count {
                let name = Hands.squash(w[(i + 1)...(i + n)].joined(separator: " "))
                if name.count >= 4, !name.contains("appstore"), let app = apps.first(where: { Hands.squash($0) == name }), !["mit", "bei"].contains(Segmenter.plain(x)) || !everyday.contains(name) { return app }
            }
        }
        return nil
    }

    private static let tricky = ["programmier", "recherchier", "vergleich", "analysier", "präsentation", "zusammenfass", "fass zusammen", "entwirf", "entwerf", "berechne", "plane ", "planung", "steuererkl", "3d", "modellier"]
    private static let shapes = ["modell", "figur", "skin", "haus", "schloss", "auto", "roboter", "charakter", "tier", "schwert", "turm", "baum", "möbel", "würfel", "quader", "textur", "minecraft"]
    /// Dafür nimmt Dive das stärkere Modell: 3D-Bauen, Recherche, lange Aufträge mit vielen Teilen.
    static func isHard(_ text: String, in app: String) -> Bool {
        let low = Segmenter.plain(text), n = low.split(separator: " ").count
        if tricky.contains(where: low.contains) || n > 28 || clauses(text).count >= 5 { return true }
        return (app == "blockbench" || low.contains("blockbench")) && n >= 3 && shapes.contains(where: low.contains)
    }

    /// Damit nimmst du etwas zurück oder willst etwas anderes.
    private static let backs: Set<String> = ["nein", "ne", "nee", "nicht", "kein", "keine", "stattdessen", "lieber", "vergiss", "falsch", "sondern", "abbrechen", "brich", "halt", "stopp", "stop", "warte", "moment", "zurück", "rückgängig", "quatsch", "anders", "andere", "anderes", "doch"]
    static func takesBack(_ sentence: String) -> Bool { Segmenter.plain(sentence).split(separator: " ").contains { backs.contains(String($0)) } }
    /// Ein weiterer Punkt deiner Liste, während Dive noch am vorigen arbeitet: kommt hinten dran, statt ihn zu ersetzen.
    static func adds(_ sentence: String) -> Bool {
        guard !takesBack(sentence), let c = clauses(sentence).first else { return false }
        let w = Segmenter.plain(c).split(separator: " ").map(String.init)
        guard w.count > 1, let f = w.first(where: { !lead.contains($0) }) else { return false }
        return heads.contains(f) || ["bau", "such", "suche", "spiel", "spiele", "wechsel", "wechsle", "tipp", "scroll", "zoom", "lad", "lade", "leg", "färb", "schick", "schicke"].contains(f)
            || tails.contains(w[w.count - 1]) || w[0] == "mal" && w.count > 2
    }

    /// Teilt am ersten „und“ oder „dann“ mitten im Satz. nil: Da ist keins.
    static func halves(_ clause: String) -> (String, String)? {
        let w = clause.split(whereSeparator: \.isWhitespace).map(String.init)
        guard let i = w.indices.dropFirst().first(where: { joints.contains(Segmenter.plain(w[$0])) }) else { return nil }
        let rest = w[i...].drop { joints.contains(Segmenter.plain($0)) }
        return rest.isEmpty || w[..<i].allSatisfy({ joints.contains(Segmenter.plain($0)) }) ? nil : (w[..<i].joined(separator: " "), rest.joined(separator: " "))
    }

    /// Wörter ohne „bitte“, „mal“ und Ähnliches am Anfang.
    private static func after(_ heads: Set<String>, _ clause: String) -> [String]? {
        var w = clause.split(whereSeparator: \.isWhitespace).map(String.init)
        func low(_ i: Int) -> String { i < w.count ? Segmenter.plain(w[i]) : "" }
        while !w.isEmpty, !heads.contains(low(0)), softeners.contains(low(0)) || ["und", "dann", "ok", "okay", "kannst", "könntest", "du", "so", "also"].contains(low(0)) { w.removeFirst() }
        guard heads.contains(low(0)) else { return nil }
        w.removeFirst()
        while !w.isEmpty, softeners.contains(low(0)) { w.removeFirst() }
        while let l = w.last, ["bitte"].contains(Segmenter.plain(l)) { w.removeLast() }
        return w
    }
    private static func strip(_ w: [String], _ heads: Set<String>) -> [String] {
        var w = w
        while let f = w.first, heads.contains(Segmenter.plain(f)) { w.removeFirst() }
        return w
    }
    private static func tidy(_ w: [String]) -> String { w.joined(separator: " ").trimmingCharacters(in: CharacterSet(charactersIn: " ,.!?;:„“\"")) }

    // MARK: Suchen

    /// Wo sich direkt suchen lässt. @ steht für den Suchtext.
    private static let engines: [String: (String, String)] = [
        "google": ("https://www.google.com/search?q=@", "Google"), "youtube": ("https://www.youtube.com/results?search_query=@", "YouTube"),
        "wikipedia": ("https://de.wikipedia.org/w/index.php?search=@", "Wikipedia"), "amazon": ("https://www.amazon.de/s?k=@", "Amazon"),
        "ebay": ("https://www.ebay.de/sch/i.html?_nkw=@", "eBay"), "github": ("https://github.com/search?q=@", "GitHub"),
        "maps": ("https://www.google.com/maps/search/@", "Google Maps"), "googlemaps": ("https://www.google.com/maps/search/@", "Google Maps"),
        "googlebilder": ("https://www.google.com/search?udm=2&q=@", "Google Bilder"), "bilder": ("https://www.google.com/search?udm=2&q=@", "Google Bilder"),
        "mcpedl": ("https://mcpedl.com/?s=@", "MCPEDL"), "curseforge": ("https://www.curseforge.com/search?search=@", "CurseForge"),
        "reddit": ("https://www.reddit.com/search/?q=@", "Reddit"), "duckduckgo": ("https://duckduckgo.com/?q=@", "DuckDuckGo"), "bing": ("https://www.bing.com/search?q=@", "Bing"),
        "pinterest": ("https://www.pinterest.de/search/pins/?q=@", "Pinterest"), "ecosia": ("https://www.ecosia.org/search?q=@", "Ecosia"),
    ]
    /// Das liegt auf dem Mac oder auf der Seite, nicht im Internet.
    private static let local: Set<String> = ["datei", "dateien", "ordner", "knopf", "einstellung", "einstellungen", "wort", "stelle", "seite", "hier", "app", "programm", "mail", "email", "nachricht", "notiz", "foto", "fotos", "tab"]

    /// Die zuletzt geöffnete Seite: „Geh auf YouTube“ … „such nach Katzen“ meint YouTube.
    static let recent = OSAllocatedUnfairLock(initialState: ("", Date.distantPast))
    static func engine(for address: String) -> String? {
        guard let host = URL(string: address)?.host() else { return nil }
        return engines.first { k, e in k != "google" && k != "bilder" && URL(string: e.0.replacingOccurrences(of: "@", with: ""))?.host()?.replacingOccurrences(of: "www.", with: "") == host.replacingOccurrences(of: "www.", with: "") && !e.0.contains("google") }?.key
    }

    static func search(_ clause: String, on place: String? = nil) -> Quick? {
        guard var w = after(["such", "suche", "google", "googel", "googele", "finde", "find"], clause), !w.isEmpty else { return nil }
        w = strip(w, ["mir", "im", "internet", "web", "netz", "online"])
        let saidGoogle = Segmenter.plain(clause).contains("goog")
        var engine = saidGoogle ? engines["google"]! : place.flatMap { engines[$0] } ?? engines["google"]!
        func low(_ i: Int) -> String { Segmenter.plain(w[i]) }
        // „auf YouTube nach …“ am Anfang oder „… auf YouTube“ am Ende
        if w.count > 2, ["auf", "bei", "in"].contains(low(0)) {
            if w.count > 3, let e = engines[Hands.squash(w[1] + w[2])] { engine = e; w.removeFirst(3) } else if let e = engines[Hands.squash(w[1])] { engine = e; w.removeFirst(2) } else { return nil }
        } else if w.count > 2, ["auf", "bei", "in"].contains(low(w.count - 2)), let e = engines[Hands.squash(w[w.count - 1])] {
            engine = e; w.removeLast(2)
        } else if w.count > 2, ["im", "in"].contains(low(w.count - 2)), ["internet", "netz", "web"].contains(low(w.count - 1)) { w.removeLast(2) }
        w = strip(w, ["nach"])
        if w.count > 1, ["dem", "den", "der", "einem", "einer"].contains(low(0)) { w.removeFirst() }
        guard !w.isEmpty, !w.contains(where: { local.contains(Segmenter.plain($0)) }) else { return nil }
        let q = tidy(w)
        guard q.count > 1, q.count < 200, let safe = q.addingPercentEncoding(withAllowedCharacters: .alphanumerics) else { return nil }
        return .site(engine.0.replacingOccurrences(of: "@", with: safe), "\(engine.1): \(q)")
    }

    // MARK: Webseiten

    private static let sites: [String: String] = [
        "youtube": "youtube.com", "google": "google.com", "wikipedia": "de.wikipedia.org", "amazon": "amazon.de", "ebay": "ebay.de", "kleinanzeigen": "kleinanzeigen.de", "github": "github.com",
        "netflix": "netflix.com", "disneyplus": "disneyplus.com", "disney": "disneyplus.com", "twitch": "twitch.tv", "reddit": "reddit.com", "discord": "discord.com/app", "instagram": "instagram.com",
        "tiktok": "tiktok.com", "facebook": "facebook.com", "whatsapp": "web.whatsapp.com", "whatsappweb": "web.whatsapp.com", "twitter": "x.com", "pinterest": "pinterest.de", "spotify": "open.spotify.com",
        "minecraft": "minecraft.net", "mojang": "mojang.com", "mcpedl": "mcpedl.com", "curseforge": "curseforge.com", "modrinth": "modrinth.com", "planetminecraft": "planetminecraft.com", "lego": "lego.com",
        "blockbench": "blockbench.net", "claude": "claude.ai", "anthropic": "anthropic.com", "apple": "apple.com", "icloud": "icloud.com", "gmail": "mail.google.com", "googlemaps": "maps.google.com",
        "maps": "maps.google.com", "googledrive": "drive.google.com", "googledocs": "docs.google.com", "googlebilder": "images.google.com", "googletranslate": "translate.google.com", "googleübersetzer": "translate.google.com",
        "deepl": "deepl.com", "duolingo": "duolingo.com", "scratch": "scratch.mit.edu", "roblox": "roblox.com", "steam": "store.steampowered.com", "epicgames": "epicgames.com", "tagesschau": "tagesschau.de",
        "spiegel": "spiegel.de", "ard": "ardmediathek.de", "ardmediathek": "ardmediathek.de", "zdf": "zdf.de", "kika": "kika.de", "wetter": "wetter.com", "wettercom": "wetter.com", "chefkoch": "chefkoch.de",
        "figma": "figma.com", "canva": "canva.com", "notion": "notion.so", "stackoverflow": "stackoverflow.com", "npm": "npmjs.com", "vercel": "vercel.com", "huggingface": "huggingface.co", "chatgpt": "chatgpt.com",
        "2048": "play2048.co", "play2048": "play2048.co", "chess": "chess.com", "lichess": "lichess.org", "poki": "poki.com",
    ]
    private static let endings: Set<String> = ["de", "com", "net", "org", "io", "ai", "at", "ch", "tv", "eu", "gg", "dev", "edu", "info"]

    static func site(_ clause: String) -> Quick? {
        guard var w = after(["geh", "gehe", "öffne", "ruf", "rufe", "zeig", "zeige", "besuch", "besuche", "starte", "mach", "bring", "wechsel", "wechsle"], clause) else { return nil }
        w = strip(w, ["mir", "mich", "auf", "zu", "nach", "die", "der", "seite", "webseite", "website", "internetseite", "homepage", "von", "zur"])
        while let l = w.last, ["auf", "öffnen", "gehen"].contains(Segmenter.plain(l)) { w.removeLast() }
        guard !w.isEmpty, w.count <= 5 else { return nil }
        if let host = sites[Hands.squash(w.joined())] { return .site("https://" + host, tidy(w)) }
        // Eine richtig gesagte Adresse: „bettervok.de“ oder „bettervok punkt de“
        let said = w.joined(separator: " ").lowercased().replacingOccurrences(of: " punkt ", with: ".").replacingOccurrences(of: " ", with: "")
            .trimmingCharacters(in: CharacterSet(charactersIn: ".,!?"))
        let parts = said.split(separator: ".").map(String.init)
        guard parts.count >= 2, endings.contains(parts.last!), said.range(of: "^[a-z0-9.-]+$", options: .regularExpression) != nil else { return nil }
        return .site("https://" + said, said)
    }

    // MARK: Klicken

    /// Dafür muss jemand hinsehen.
    private static let vague: Set<String> = ["da", "dort", "hier", "das", "den", "die", "es", "ihn", "drauf", "darauf", "dahin", "hin", "erste", "ersten", "erstes", "zweite", "zweiten", "zweites", "dritte", "dritten", "letzte", "letzten",
        "oben", "unten", "links", "rechts", "mitte", "roten", "rote", "grünen", "grüne", "blauen", "blaue", "gelben", "gelbe", "schwarzen", "weißen", "großen", "große", "kleinen", "kleine", "nächsten", "nächste", "anderen", "andere", "neben", "über", "unter"]
    /// Folgen, die sich nicht zurücknehmen lassen: Da denkt Claude mit und fragt, wo es nötig ist.
    static let weighty = ["kauf", "bestell", "bezahl", "zahlungspfl", "lösch", "entfern", "install", "abonn", "zustimm", "akzept", "erlaub", "zulass", "papierkorb", "formatier", "zurücksetz", "kündig", "überweis", "delete", "buy", "pay", "agree", "allow"]

    /// Nur ein Name ohne „klick auf“: Da darf noch weniger schiefgehen.
    static let delicate = weighty + ["send", "schick", "abmeld", "beend", "veröffentl", "teilen", "neustart", "ausschalt"]

    static func click(_ clause: String) -> Quick? {
        guard var w = after(["klick", "klicke", "drück", "drücke", "tipp", "tippe", "wähl", "wähle"], clause) else { return nil }
        w = strip(w, ["auf", "den", "die", "das", "dem", "der", "knopf", "button", "link", "taste", "menüpunkt", "namens", "mit"])
        while let l = w.last, ["an", "aus", "drauf", "knopf", "button", "link", "taste"].contains(Segmenter.plain(l)) { w.removeLast() }
        guard !w.isEmpty, w.count <= 6, !w.contains(where: { vague.contains(Segmenter.plain($0)) }) else { return nil }
        let name = tidy(w), low = name.lowercased()
        guard Hands.squash(name).count >= 2, !weighty.contains(where: low.contains) else { return nil }
        return .click(name)
    }

    // MARK: Tippen

    /// Nach diesen Wörtern soll Claude sich den Text ausdenken oder etwas anderes tun.
    private static let compose: Set<String> = ["ein", "eine", "einen", "einer", "mir", "ihm", "ihr", "ihnen", "uns", "an", "auf", "in", "claude", "dem", "der", "den", "die", "das", "was", "etwas", "weiter", "alles", "über", "noch", "darüber",
        "dass", "dazu", "daß", "zurück", "groß", "hin", "da", "hier", "mama", "papa", "oma", "opa", "zwei", "drei", "code", "nochmal", "um", "ab", "auf den", "es"]

    static func write(_ clause: String) -> Quick? {
        guard let w = after(["schreib", "schreibe", "tipp", "tippe", "diktier"], clause), let f = w.first, !compose.contains(Segmenter.plain(f)) else { return nil }
        // „Schreib darunter ein Gedicht“ will ein Gedicht, nicht diese Wörter.
        let what = w.drop { ["darunter", "drunter", "darüber", "drüber", "daneben", "dahinter", "davor", "hier", "dort", "da", "unten", "oben", "rein", "hinein"].contains(Segmenter.plain($0)) }
        if what.count < w.count, let g = what.first, compose.contains(Segmenter.plain(g)) { return nil }
        let t = w.joined(separator: " ").trimmingCharacters(in: .whitespaces)
        return t.isEmpty || t.count > 600 ? nil : .write(t)
    }

    // MARK: Malen

    private static let wall: Set<String> = ["bildschirm", "schirm", "monitor", "display"]
    static func draw(_ clause: String) -> Quick? {
        var w = after(["mal", "male", "malst", "zeichne", "zeichnest", "malen", "zeichnen"], clause) ?? clause.split(whereSeparator: \.isWhitespace).map(String.init)
        w = strip(w, ["kannst", "könntest", "du", "mir", "uns", "bitte", "ich", "will", "möchte", "auf"])
        if let l = w.last, ["malen", "zeichnen"].contains(Segmenter.plain(l)) { w.removeLast() }
        return w.isEmpty || w.count > 12 ? nil : Motif.picture(w.map(Segmenter.plain)).map { .draw($0) }
    }

    /// „Schreib Hallo Oma auf den Bildschirm“
    static func note(_ clause: String) -> Quick? {
        guard var w = after(["schreib", "schreibe"], clause), let i = w.lastIndex(where: { wall.contains(Segmenter.plain($0)) }) else { return nil }
        if i == w.count - 1, i > 2, Segmenter.plain(w[i - 2]) == "auf" { w.removeLast(3) } else if i == 2, w.count > 3, Segmenter.plain(w[0]) == "auf" { w.removeFirst(3) } else { return nil }
        guard let f = w.first, !compose.contains(Segmenter.plain(f)) else { return nil }
        return .note(tidy(w))
    }

    static func onWall(_ clause: String) -> Bool { clause.split(whereSeparator: \.isWhitespace).contains { wall.contains(Segmenter.plain(String($0))) } }

    static func mark(_ clause: String) -> Quick? {
        guard var w = after(["umkreis", "umkreise", "umkreisen", "markier", "markiere", "kreis", "kreise", "zeig", "zeige", "wo", "umrande", "umrahme"], clause) else { return nil }
        w = strip(w, ["mir", "mal", "wo", "ist", "der", "die", "das", "den", "knopf", "button", "wort", "link", "steht", "hier", "zum", "zu", "für"])
        while let l = w.last, ["ist", "ein", "an", "knopf", "button", "steht", "bitte", "rot"].contains(Segmenter.plain(l)) { w.removeLast() }
        let talk: Set<String> = ["finde", "findet", "ich", "man", "kann", "sind", "mein", "meine", "meinen", "liegt", "geht", "gibt", "es", "wir", "war"]
        guard !w.isEmpty, w.count <= 5, !w.contains(where: { vague.contains(Segmenter.plain($0)) || talk.contains(Segmenter.plain($0)) }), Hands.squash(w.joined()).count > 2 else { return nil }
        return .mark(tidy(w))
    }

    // MARK: Beenden

    static func quit(_ clause: String, _ apps: AppIndex) -> Quick? {
        let all = Set(Segmenter.plain(clause).split(separator: " ").map(String.init))
        if !all.isDisjoint(with: ["alle", "alles", "deine", "die"]), !all.isDisjoint(with: ["alles", "apps", "programme", "anwendungen"]),
           all.isDisjoint(with: ["fenster", "tabs", "tab", "außer", "bis", "nur", "meine", "sofort", "dokumente", "dateien"]) { return .quitMine }
        guard let w = after(["schließ", "schließe", "beende", "mach", "mache"], clause) else { return nil }
        let words = w.map(Segmenter.plain).filter { !["zu", "die", "das", "app", "programm", "aus"].contains($0) }
        guard !words.isEmpty, words.count <= 4, !words.contains("alle"), !words.contains("alles"), let e = apps.exact(words.joined()) else { return nil }
        return .quit(e.name)
    }
}
