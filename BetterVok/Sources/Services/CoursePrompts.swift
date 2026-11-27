import Foundation

// ============================================================================
// Prompts für die Kurserstellung. Alle verlangen strikt JSON. Kleine lokale Modelle bekommen eine kurze Fassung
// mit Beispiel und ohne Anreicherung (die kommt danach in kleinen Stapeln).
// ============================================================================

enum CoursePrompts {

    static let subjectList = "en (Englisch), la (Latein), fr (Französisch), es (Spanisch), it (Italienisch), bio (Biologie), ma (Mathe), ge (Geschichte), ch (Chemie), xx (anderes Fach)"

    // MARK: Struktur aus Material

    /// - Parameters:
    ///   - pageLabel: „Seite 2 von 3“ oder „Text“
    ///   - material: strukturierter Text („# Überschrift“, „a | b“) oder roher Text
    ///   - withImage: das Foto liegt der Nachricht bei (Cloud-Modell mit Bildverständnis)
    ///   - small: kurze Fassung für kleine Modelle (Gemma 1B, Qwen 0,6B, Apple)
    ///   - enrich: Beispielsätze und Eselsbrücken gleich mitliefern lassen (nur große Modelle)
    static func structure(pageLabel: String, material: String, withImage: Bool, small: Bool, enrich: Bool,
                          level: String, subjectHint: String?, titleHint: String?) -> [ChatMessage] {
        var system = """
        Du bist ein sorgfältiger Lehrer-Assistent. Aus Material von einer Schulseite (Foto oder Text) baust du Lernkarten für eine Lern-App.
        Antworte NUR mit gültigem JSON, ohne Text davor oder danach und ohne Markdown.

        Format:
        {"subject":"en","kind":"vocab","title":"Kurzer Titel","units":[{"title":"Einheitstitel","cards":[{"a":"bread","b":"Brot"},{"a":"to cook","b":"kochen"}]}]}

        """
        if small {
            system += """
            Regeln:
            1. kind "vocab": a = Wort in der Fremdsprache, b = deutsche Bedeutung. kind "qa": a = Begriff oder Frage, b = kurze Antwort.
            2. Nimm nur auf, was im Material steht. Erfinde nichts.
            3. Fremdsprache links (a), Deutsch rechts (b). Englische Verben mit "to".
            4. Eine Einheit je Überschrift ("# ..."), sonst 8 bis 12 Karten je Einheit.
            5. Lass Seitenzahlen und Aufgabenanweisungen weg. Keine doppelten Karten.
            subject ist eines von: \(subjectList).
            """
        } else {
            system += """
            Regeln:
            1. subject ist eines von: \(subjectList).
            2. kind "vocab": a = Wort oder Wendung in der Fremdsprache, b = deutsche Bedeutung. kind "qa": a = Begriff oder Frage, b = kurze Antwort oder Erklärung.
            3. Nimm nur auf, was im Material steht. Erfinde keine Einträge. Lass Überschriften, Seitenzahlen, Aufgabenanweisungen (zum Beispiel "Fülle die Lücken aus"), Zahlenreihen und Sätze ohne Lernwert weg.
            4. Korrigiere offensichtliche Lesefehler der Texterkennung (0 statt o, l statt I, abgeschnittene Wörter), aber ändere keine richtigen Wörter.
            5. Fremdsprache links (a), Deutsch rechts (b), auch wenn das Material es andersherum zeigt. Englische Verben mit "to". Mehrere Bedeutungen mit " / " trennen.
            6. Teile in Einheiten (units) nach Überschriften oder Themen. Gibt es keine, mache Einheiten mit je 8 bis 12 Karten. Einheitstitel kurz (höchstens 4 Wörter).
            7. Keine doppelten Karten.
            """
            if enrich {
                system += """

                8. Ergänze je Karte, wenn du sicher bist: "ex" = kurzer Beispielsatz in der Fremdsprache, der das Wort aus a enthält, "ex_tr" = deutsche Übersetzung des Satzes, "mnemonic" = kurze Eselsbrücke auf Deutsch (nur wenn sie wirklich hilft). Sonst weglassen.
                """
            }
        }

        var hints: [String] = []
        if let s = subjectHint, !s.isEmpty { hints.append("Fach laut Nutzer: \(s).") }
        if !level.isEmpty { hints.append("Klassenstufe: \(level).") }
        if let t = titleHint, !t.isEmpty { hints.append("Titelwunsch: \(t).") }
        var user = "\(pageLabel).\n"
        if !hints.isEmpty { user += hints.joined(separator: " ") + "\n" }
        if withImage {
            user += "Das Bild ist maßgeblich. Die Texterkennung unten hilft beim Lesen, kann aber Fehler haben (besonders bei Handschrift). Vergleiche beides und nimm das Richtige.\n"
        }
        user += "Struktur des Materials: \"# \" = Überschrift, \" | \" trennt Spalten einer Tabelle.\n---\n"
        user += material.isEmpty ? "(Die Texterkennung hat nichts geliefert. Lies das Bild.)" : material
        user += "\n---\nAntworte nur mit dem JSON."
        return [ChatMessage(.system, system), ChatMessage(.user, user)]
    }

    /// Zweiter Versuch, wenn die Antwort kein lesbares JSON war.
    static func retry(previous: [ChatMessage], reply: String) -> [ChatMessage] {
        var m = previous
        m.append(ChatMessage(.assistant, String(reply.prefix(1500))))
        m.append(ChatMessage(.user, "Das war kein gültiges JSON. Antworte jetzt NUR mit dem JSON-Objekt im genannten Format, ohne Erklärung."))
        return m
    }

    // MARK: Anreicherung (Beispielsatz, Übersetzung, Eselsbrücke)

    static func enrichment(items: [(index: Int, card: Card)], subjectName: String, kind: CourseKind, level: String) -> [ChatMessage] {
        let system: String
        if kind == .vocab {
            system = """
            Du ergänzt Vokabelkarten für Schüler. Antworte NUR mit gültigem JSON ohne Markdown:
            {"cards":[{"i":0,"ex":"Beispielsatz in der Fremdsprache","ex_tr":"deutsche Übersetzung","mnemonic":"Eselsbrücke"}]}
            Regeln: Der Beispielsatz enthält das Wort aus a (Verben ohne "to" sind in Ordnung), ist kurz (höchstens 12 Wörter), einfach und alltagsnah. ex_tr übersetzt den Satz ins Deutsche. mnemonic ist eine kurze Eselsbrücke auf Deutsch, nur wenn sie wirklich hilft, sonst "". Übernimm "i" unverändert. Erfinde keine neuen Karten.
            """
        } else {
            system = """
            Du ergänzt Lernkarten für Schüler. Antworte NUR mit gültigem JSON ohne Markdown:
            {"cards":[{"i":0,"mnemonic":"Eselsbrücke"}]}
            Regeln: mnemonic ist eine kurze, einprägsame Merkhilfe auf Deutsch (höchstens ein Satz), nur wenn sie wirklich hilft, sonst "". Übernimm "i" unverändert.
            """
        }
        var user = "Fach: \(subjectName)."
        if !level.isEmpty { user += " Klassenstufe: \(level)." }
        user += "\nKarten (Nummer: a = b):\n"
        for item in items { user += "\(item.index): \(item.card.a) = \(item.card.b)\n" }
        user += "Antworte nur mit dem JSON."
        return [ChatMessage(.system, system), ChatMessage(.user, user)]
    }

    // MARK: Fehlende Übersetzungen

    static func translations(items: [(index: Int, card: Card)], subjectName: String) -> [ChatMessage] {
        let system = """
        Du übersetzt Vokabeln für Schüler ins Deutsche. Antworte NUR mit gültigem JSON ohne Markdown:
        {"cards":[{"i":0,"b":"deutsche Übersetzung"}]}
        Kurz, die häufigste Bedeutung. Wenn du unsicher bist, lass b leer. Übernimm "i" unverändert.
        """
        var user = "Sprache: \(subjectName).\nWörter (Nummer: Wort):\n"
        for item in items { user += "\(item.index): \(item.card.a)\n" }
        user += "Antworte nur mit dem JSON."
        return [ChatMessage(.system, system), ChatMessage(.user, user)]
    }
}
