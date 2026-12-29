"""Kuratierte Aufgaben zu HTML, CSS und JavaScript (Deutsch + Englisch), ohne fremde KI.

Jede Aufgabe hat mehrere Frage-Varianten je Sprache und genau eine Antwort pro
Sprache: vollständiger, moderner Code in einem ```html-, ```css- oder
```javascript-Block, danach ein bis drei Sätze Erklärung. Die Fragen nennen immer
das gewünschte Ergebnis so genau, dass die Antwort eindeutig ist (Lehre aus
tldr_bash: mehrdeutige Fragen bringen dem Modell nur die Form bei, nicht den Inhalt).

Code wird nur einmal geschrieben. Sprachabhängige Stellen (sichtbare Texte,
Kommentare, lang-Attribut) stehen als ⟦deutsch|englisch⟧ im Code und werden pro
Sprache aufgelöst. Bezeichner im Code sind in beiden Sprachen englisch.

Öffentliche Funktionen:
  all_tasks()                      -> alle Aufgaben mit aufgelösten Fragen, Antworten, Nachfragen
  web_conversations(n, seed, ...)  -> Chat-Gespräche im Format von kern.smalltalk
"""
from __future__ import annotations

import random
import re
import textwrap
from typing import Dict, List, Optional, Sequence, Tuple

SOURCE = "web_basics"
KINDS = ("html", "css", "js", "combo")

_LOC = re.compile(r"⟦([^⟦⟧|]*)\|([^⟦⟧|]*)⟧")


def loc(text: str, lang: str) -> str:
    """Löst ⟦deutsch|englisch⟧ für die Sprache "de" oder "en" auf."""
    idx = 1 if lang == "de" else 2
    return _LOC.sub(lambda m: m.group(idx), text)


def _code(s: str) -> str:
    return textwrap.dedent(s).strip("\n")


def H(code: str, label: Optional[str] = None) -> Tuple[str, str, Optional[str]]:
    """HTML-Block (label: optionale Zwischenzeile vor dem Block, ebenfalls ⟦de|en⟧ oder "de|en")."""
    return ("html", _code(code), label)


def C(code: str, label: Optional[str] = None) -> Tuple[str, str, Optional[str]]:
    """CSS-Block."""
    return ("css", _code(code), label)


def J(code: str, label: Optional[str] = None) -> Tuple[str, str, Optional[str]]:
    """JavaScript-Block."""
    return ("javascript", _code(code), label)


def _label(label: str, lang: str) -> str:
    if "⟦" in label:
        return loc(label, lang)
    de, _, en = label.partition("|")
    return de if lang == "de" else (en or de)


# Rohdaten aller Aufgaben (Reihenfolge = Reihenfolge der Definition)
_RAW: List[Dict] = []


def _add(tid: str, kind: str, de: Sequence[str], en: Sequence[str], blocks: Sequence[Tuple], de_text: str,
         en_text: str, *, ctx: Optional[str] = None, run=None, follow: Optional[Tuple] = None) -> None:
    """Registriert eine Aufgabe.

    kind:   "html", "css", "js" oder "combo"
    ctx:    Art des Codes für passende allgemeine Nachfragen:
            "page" (ganze HTML-Seite), "body"/"head" (HTML-Ausschnitt), "css",
            "dom" (JS mit HTML-Elementen), "browser" (JS nur im Browser), "node" (reines JS),
            "module" oder "none" (keine allgemeinen Nachfragen)
    run:    nur für reines JS: True = die Kommentare hinter console.log sind die erwartete
            Ausgabe (in Reihenfolge), str = erwartete Gesamtausgabe, None = nur ausführen
    follow: aufgabenspezifische Nachfrage ([Fragen de], Antwort de, [Fragen en], Antwort en)
    """
    if ctx is None:
        if kind == "combo":
            ctx = "page"
        elif kind == "html":
            ctx = "page" if any("<!DOCTYPE html>" in b[1] for b in blocks) else "body"
        elif kind == "css":
            ctx = "css"
        else:
            ctx = "node"
    _RAW.append({"id": tid, "kind": kind, "de": list(de), "en": list(en), "blocks": list(blocks),
                 "text": {"de": de_text, "en": en_text}, "ctx": ctx, "run": run, "follow": follow})


def _answer(t: Dict, lang: str) -> str:
    parts: List[str] = []
    for lang_tag, code, label in t["blocks"]:
        if label:
            parts.append(_label(label, lang) + ":")
        parts.append(f"```{lang_tag}\n{loc(code, lang)}\n```")
    parts.append(loc(t["text"][lang], lang))
    return "\n\n".join(parts)


# ---------------------------------------------------------------------------- allgemeine Nachfragen
# Passen zu jeder Aufgabe der jeweiligen Art und sind deshalb immer korrekt.
_LINK_TAGS = '<link rel="stylesheet" href="style.css">\n<script src="script.js" defer></script>'

GENERIC_FOLLOW: Dict[str, List[Tuple[List[str], str, List[str], str]]] = {
    "page": [
        (["Wie öffne ich die Seite im Browser?", "Und wie sehe ich mir das an?", "Wie kann ich das testen?"],
         "Speichere den Code in einer Datei mit der Endung `.html`, zum Beispiel `index.html`, und öffne sie per "
         "Doppelklick oder zieh sie in ein Browserfenster. Nach jeder Änderung lädst du die Seite mit F5 neu.",
         ["How do I open the page in a browser?", "And how do I view it?", "How can I test this?"],
         "Save the code in a file ending in `.html`, for example `index.html`, and open it by double-clicking it or "
         "dragging it into a browser window. After each change, reload the page with F5."),
        (["Wofür ist die Zeile mit viewport?", "Was macht das meta viewport?"],
         "`<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">` sorgt dafür, dass Smartphones "
         "die Seite in Gerätebreite darstellen, statt eine verkleinerte Desktop-Ansicht zu zeigen. Ohne diese Zeile "
         "wirkt Text auf dem Handy winzig.",
         ["What is the viewport line for?", "What does the meta viewport tag do?"],
         "`<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">` makes phones render the page at "
         "device width instead of showing a shrunken desktop view. Without it, text looks tiny on mobile."),
        (["Was bedeutet <!DOCTYPE html>?", "Wozu dient die erste Zeile mit DOCTYPE?"],
         "`<!DOCTYPE html>` sagt dem Browser, dass es sich um ein HTML5-Dokument handelt, und schaltet den "
         "Standardmodus ein. Ohne diese Zeile rendern Browser im Quirks-Modus, in dem manche CSS-Regeln anders wirken.",
         ["What does <!DOCTYPE html> mean?", "Why is there a DOCTYPE line at the top?"],
         "`<!DOCTYPE html>` tells the browser that this is an HTML5 document and switches on standards mode. Without "
         "it, browsers render in quirks mode, where some CSS rules behave differently."),
    ],
    "body": [
        (["Wo füge ich das ein?", "Wo kommt der Code hin?"],
         "Der Ausschnitt gehört in den `<body>` deiner HTML-Seite, genau an die Stelle, an der er erscheinen soll.",
         ["Where do I put this?", "Where does this code go?"],
         "The snippet goes inside the `<body>` of your HTML page, exactly where you want it to appear."),
    ],
    "head": [
        (["Wo füge ich das ein?", "Gehört das in den body?"],
         "Diese Zeilen gehören in den `<head>` der Seite, also zwischen `<head>` und `</head>`, nicht in den `<body>`. Dort stehen "
         "Angaben über die Seite, die nicht direkt sichtbar sind.",
         ["Where do I put this?", "Does this go in the body?"],
         "These lines belong in the page's `<head>`, between `<head>` and `</head>`, not in the `<body>`. That is where information "
         "about the page goes that is not shown directly."),
    ],
    "css": [
        (["Wie binde ich das CSS in meine Seite ein?", "Wo schreibe ich das CSS hin?", "Wie verknüpfe ich das mit meiner HTML-Datei?"],
         "Speichere die Regeln in einer Datei `style.css` und binde sie im `<head>` deiner Seite ein:\n\n"
         "```html\n<link rel=\"stylesheet\" href=\"style.css\">\n```\n\n"
         "Alternativ schreibst du die Regeln direkt in ein `<style>`-Element im `<head>`.",
         ["How do I add this CSS to my page?", "Where do I put the CSS?", "How do I connect this to my HTML file?"],
         "Save the rules in a file called `style.css` and link it in the `<head>` of your page:\n\n"
         "```html\n<link rel=\"stylesheet\" href=\"style.css\">\n```\n\n"
         "Alternatively, put the rules directly inside a `<style>` element in the `<head>`."),
    ],
    "dom": [
        (["Wie binde ich das Skript in meine Seite ein?", "Wo kommt der JavaScript-Code hin?", "Wie verbinde ich das JS mit dem HTML?"],
         "Speichere den Code als `script.js` und binde ihn im `<head>` mit `defer` ein:\n\n"
         "```html\n<script src=\"script.js\" defer></script>\n```\n\n"
         "Durch `defer` läuft das Skript erst, wenn das HTML vollständig eingelesen ist, sodass `querySelector` die "
         "Elemente findet.",
         ["How do I add the script to my page?", "Where does the JavaScript code go?", "How do I connect the JS to the HTML?"],
         "Save the code as `script.js` and include it in the `<head>` with `defer`:\n\n"
         "```html\n<script src=\"script.js\" defer></script>\n```\n\n"
         "With `defer`, the script runs only after the HTML has been fully parsed, so `querySelector` can find the "
         "elements."),
    ],
    "browser": [
        (["Wie kann ich das ausprobieren?", "Wo führe ich das aus?"],
         "Öffne die Entwicklerwerkzeuge deines Browsers mit F12, wechsle zum Reiter „Konsole“ und füge den Code dort "
         "ein. In einer Seite bindest du ihn mit `<script src=\"script.js\" defer></script>` ein.",
         ["How can I try this out?", "Where do I run this?"],
         "Open your browser's developer tools with F12, switch to the Console tab and paste the code there. In a page, "
         "include it with `<script src=\"script.js\" defer></script>`."),
    ],
    "node": [
        (["Wie kann ich das ausprobieren?", "Wo führe ich das aus?", "Wie starte ich den Code?"],
         "Speichere den Code zum Beispiel als `test.js` und starte ihn im Terminal mit `node test.js`. Alternativ "
         "fügst du ihn in die Browser-Konsole ein (F12, Reiter „Konsole“).",
         ["How can I try this out?", "Where do I run this?", "How do I run the code?"],
         "Save the code as, for example, `test.js` and run it in a terminal with `node test.js`. Alternatively, paste "
         "it into the browser console (F12, Console tab)."),
    ],
}
# Zusätzlich für ganze Seiten mit <style> und <script>
GENERIC_FOLLOW_COMBO = [
    (["Kann ich CSS und JavaScript in eigene Dateien auslagern?", "Wie trenne ich CSS und JS vom HTML?"],
     "Ja. Verschiebe den Inhalt von `<style>` in `style.css` und den von `<script>` in `script.js` und binde beide "
     "im `<head>` ein:\n\n```html\n" + _LINK_TAGS + "\n```\n\n"
     "Durch `defer` läuft das Skript wie vorher erst, wenn das HTML eingelesen ist.",
     ["Can I move the CSS and JavaScript into separate files?", "How do I split CSS and JS out of the HTML?"],
     "Yes. Move the contents of `<style>` into `style.css` and the contents of `<script>` into `script.js`, then "
     "include both in the `<head>`:\n\n```html\n" + _LINK_TAGS + "\n```\n\n"
     "With `defer`, the script still runs only after the HTML has been parsed."),
]


# ============================================================================ HTML
_add("html_page_h1", "html",
     ["Erstelle eine einfache HTML-Seite mit einer Überschrift.", "Schreib mir eine simple HTML-Seite mit einer Überschrift.",
      "Wie sieht eine minimale HTML-Seite mit einer h1-Überschrift aus?", "Gib mir den Code für eine einfache Webseite, die nur eine Überschrift zeigt."],
     ["Create a simple HTML page with a heading.", "Write me a basic HTML page with one heading.",
      "What does a minimal HTML page with an h1 heading look like?", "Give me the code for a simple web page that only shows a heading."],
     [H("""
        <!DOCTYPE html>
        <html lang="⟦de|en⟧">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>⟦Meine Seite|My Page⟧</title>
        </head>
        <body>
          <h1>⟦Willkommen auf meiner Seite|Welcome to my page⟧</h1>
        </body>
        </html>
        """)],
     "Der `<head>` enthält Zeichensatz, Viewport und den Titel im Browser-Tab, der `<body>` den sichtbaren Inhalt. "
     "`<h1>` ist die Hauptüberschrift der Seite.",
     "The `<head>` holds the character set, the viewport and the title shown in the browser tab, the `<body>` holds "
     "the visible content. `<h1>` is the main heading of the page.",
     follow=(["Wie mache ich die Überschrift rot?", "Und wie ändere ich die Farbe der Überschrift?"],
             "Füge im `<head>` ein `<style>`-Element hinzu:\n\n```html\n<style>\n  h1 {\n    color: red;\n  }\n</style>\n```\n\n"
             "Die Regel gilt für alle `<h1>`-Elemente der Seite.",
             ["How do I make the heading red?", "And how do I change the heading's color?"],
             "Add a `<style>` element inside the `<head>`:\n\n```html\n<style>\n  h1 {\n    color: red;\n  }\n</style>\n```\n\n"
             "The rule applies to every `<h1>` element on the page."))

_add("html_page_h1_p", "html",
     ["Erstelle eine einfache HTML-Seite mit Überschrift und Absatz.", "Schreib eine HTML-Seite mit einer Überschrift und einem Textabsatz.",
      "Wie baue ich eine Webseite mit Titel-Überschrift und einem Absatz darunter?", "HTML-Seite mit h1 und einem p-Absatz, bitte."],
     ["Create a simple HTML page with a heading and a paragraph.", "Write an HTML page with one heading and one paragraph of text.",
      "How do I build a web page with a heading and a paragraph below it?", "HTML page with an h1 and a p paragraph, please."],
     [H("""
        <!DOCTYPE html>
        <html lang="⟦de|en⟧">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>⟦Meine erste Seite|My First Page⟧</title>
        </head>
        <body>
          <h1>⟦Hallo Welt|Hello World⟧</h1>
          <p>⟦Das ist meine erste Webseite. Hier steht ein kurzer Absatz.|This is my first web page. Here is a short paragraph.⟧</p>
        </body>
        </html>
        """)],
     "`<h1>` ist die Hauptüberschrift, `<p>` ein Absatz. Browser setzen zwischen Absätzen automatisch einen Abstand.",
     "`<h1>` is the main heading and `<p>` is a paragraph. Browsers add spacing between paragraphs automatically.")

_add("html_boilerplate", "html",
     ["Wie sieht das Grundgerüst einer HTML5-Seite mit eingebundenem CSS und JavaScript aus?", "Gib mir ein HTML5-Template mit style.css und script.js.",
      "HTML-Grundgerüst mit externer CSS- und JS-Datei", "Wie binde ich style.css und script.js in ein HTML-Grundgerüst ein?"],
     ["What does an HTML5 boilerplate with linked CSS and JavaScript look like?", "Give me an HTML5 template that includes style.css and script.js.",
      "HTML boilerplate with an external CSS and JS file", "How do I include style.css and script.js in an HTML skeleton?"],
     [H("""
        <!DOCTYPE html>
        <html lang="⟦de|en⟧">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>⟦Projekt|Project⟧</title>
          <link rel="stylesheet" href="style.css">
          <script src="script.js" defer></script>
        </head>
        <body>
          <main>
            <h1>⟦Projekt|Project⟧</h1>
          </main>
        </body>
        </html>
        """)],
     "`<link>` lädt das Stylesheet, `<script>` mit `defer` lädt das Skript und führt es erst aus, wenn das HTML "
     "vollständig eingelesen ist. Beide Dateien liegen im selben Ordner wie die HTML-Datei.",
     "`<link>` loads the stylesheet, and `<script>` with `defer` loads the script and runs it only after the HTML has "
     "been fully parsed. Both files sit in the same folder as the HTML file.")

_add("html_lang", "html",
     ["Wie gebe ich in HTML die Sprache der Seite an?", "Wofür ist das lang-Attribut im html-Tag?", "Wie sage ich dem Browser, dass meine Seite auf Deutsch ist?"],
     ["How do I set the language of an HTML page?", "What is the lang attribute on the html tag for?", "How do I tell the browser my page is in English?"],
     [H("""
        <!DOCTYPE html>
        <html lang="⟦de|en⟧">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>⟦Startseite|Home⟧</title>
        </head>
        <body>
          <p>⟦Diese Seite ist auf Deutsch.|This page is in English.⟧</p>
          <p lang="⟦en|de⟧">⟦This sentence is in English.|Dieser Satz ist auf Deutsch.⟧</p>
        </body>
        </html>
        """)],
     "⟦`lang=\"de\"`|`lang=\"en\"`⟧ am `<html>`-Element legt die Sprache der ganzen Seite fest, einzelne Elemente können "
     "eine andere Sprache bekommen. Screenreader wählen damit die richtige Aussprache, und Browser nutzen es für "
     "Silbentrennung und Übersetzung.",
     "⟦`lang=\"de\"`|`lang=\"en\"`⟧ on the `<html>` element sets the language of the whole page, and single elements "
     "can override it. Screen readers use it to pick the right pronunciation, and browsers use it for hyphenation "
     "and translation.")

_add("html_charset", "html",
     ["Warum werden Umlaute auf meiner Webseite falsch angezeigt?", "Meine Seite zeigt komische Zeichen statt ä, ö, ü. Was tun?",
      "Wie stelle ich den Zeichensatz UTF-8 in HTML ein?"],
     ["Why are special characters like é shown incorrectly on my web page?", "My page shows strange symbols instead of accented letters. What should I do?",
      "How do I set the UTF-8 character encoding in HTML?"],
     [H("""
        <head>
          <meta charset="utf-8">
          <title>⟦Umlaute: ä ö ü ß|Accents: é ñ ü⟧</title>
        </head>
        """)],
     "`<meta charset=\"utf-8\">` muss ganz am Anfang des `<head>` stehen. Speichere die Datei außerdem in deinem "
     "Editor als UTF-8, sonst passen Angabe und Datei nicht zusammen.",
     "`<meta charset=\"utf-8\">` must come right at the start of the `<head>`. Also save the file as UTF-8 in your "
     "editor, otherwise the declaration and the file do not match.", ctx="head")

_add("html_link", "html",
     ["Wie erstelle ich einen Link in HTML?", "Wie verlinke ich auf eine andere Webseite?", "HTML-Code für einen Hyperlink",
      "Wie mache ich einen klickbaren Link zu einer anderen Seite meiner Website?"],
     ["How do I create a link in HTML?", "How do I link to another website?", "HTML code for a hyperlink",
      "How do I make a clickable link to another page of my site?"],
     [H("""
        <a href="https://example.com">⟦Zur Beispielseite|Go to the example site⟧</a>
        <a href="⟦kontakt|contact⟧.html">⟦Kontakt|Contact⟧</a>
        """)],
     "`href` enthält das Ziel: eine vollständige Adresse für fremde Seiten oder einen relativen Pfad für Seiten im "
     "eigenen Projekt. Der Text zwischen den Tags ist der sichtbare, klickbare Linktext.",
     "`href` holds the target: a full URL for external sites or a relative path for pages in your own project. The "
     "text between the tags is the visible, clickable link text.")

_add("html_link_new_tab", "html",
     ["Wie öffne ich einen Link in einem neuen Tab?", "Link in neuem Fenster öffnen HTML", "Was muss ich schreiben, damit sich ein Link in einem neuen Tab öffnet?"],
     ["How do I open a link in a new tab?", "Open a link in a new window with HTML", "What do I write so a link opens in a new tab?"],
     [H("""
        <a href="https://example.com" target="_blank" rel="noopener noreferrer">⟦Beispielseite (neuer Tab)|Example site (new tab)⟧</a>
        """)],
     "`target=\"_blank\"` öffnet den Link in einem neuen Tab. `rel=\"noopener noreferrer\"` verhindert, dass die "
     "fremde Seite über `window.opener` auf deine Seite zugreift.",
     "`target=\"_blank\"` opens the link in a new tab. `rel=\"noopener noreferrer\"` prevents the other page from "
     "accessing your page through `window.opener`.")

_add("html_anchor_jump", "html",
     ["Wie springe ich mit einem Link zu einem Abschnitt auf derselben Seite?", "Sprungmarke in HTML erstellen", "Wie verlinke ich auf eine Stelle weiter unten auf der Seite?"],
     ["How do I link to a section on the same page?", "Create a jump link (anchor) in HTML", "How do I link to a spot further down the page?"],
     [H("""
        <a href="#⟦kontakt|contact⟧">⟦Zum Kontakt springen|Jump to contact⟧</a>

        <section id="⟦kontakt|contact⟧">
          <h2>⟦Kontakt|Contact⟧</h2>
          <p>⟦Schreib uns eine E-Mail.|Send us an email.⟧</p>
        </section>
        """)],
     "Der Link verweist mit `#` auf die `id` des Zielelements, und der Browser scrollt beim Klick dorthin. Jede `id` "
     "darf auf einer Seite nur einmal vorkommen.",
     "The link points to the target element's `id` with `#`, and the browser scrolls there on click. Each `id` may "
     "appear only once per page.")

_add("html_mailto_tel", "html",
     ["Wie erstelle ich einen Link, der eine E-Mail öffnet?", "mailto-Link und Telefon-Link in HTML", "Wie mache ich eine Telefonnummer auf dem Handy anklickbar?"],
     ["How do I create a link that opens an email?", "mailto link and phone link in HTML", "How do I make a phone number clickable on mobile?"],
     [H("""
        <a href="mailto:info@example.com">info@example.com</a>
        <a href="tel:+49301234567">+49 30 1234567</a>
        """)],
     "`mailto:` öffnet das E-Mail-Programm mit der Adresse als Empfänger, `tel:` startet auf dem Smartphone einen "
     "Anruf. Schreib die Telefonnummer im `href` ohne Leerzeichen und mit Ländervorwahl.",
     "`mailto:` opens the email program with the address as the recipient, and `tel:` starts a call on a phone. "
     "Write the phone number in the `href` without spaces and with the country code.")

_add("html_download", "html",
     ["Wie biete ich eine Datei zum Download an?", "HTML-Link, der eine PDF herunterlädt", "Download-Link in HTML erstellen"],
     ["How do I offer a file for download?", "HTML link that downloads a PDF", "Create a download link in HTML"],
     [H("""
        <a href="⟦dateien/preisliste|files/price-list⟧.pdf" download>⟦Preisliste herunterladen (PDF)|Download price list (PDF)⟧</a>
        """)],
     "Das Attribut `download` weist den Browser an, die Datei zu speichern statt sie zu öffnen. Das funktioniert nur "
     "für Dateien von derselben Domain.",
     "The `download` attribute tells the browser to save the file instead of opening it. This only works for files "
     "from the same domain.")

_add("html_img", "html",
     ["Wie füge ich ein Bild mit Alternativtext ein?", "Wie binde ich ein Bild in HTML ein?", "HTML-Code für ein Bild mit alt-Text",
      "Wie zeige ich ein Foto auf meiner Webseite an?"],
     ["How do I add an image with alt text?", "How do I embed an image in HTML?", "HTML code for an image with alt text",
      "How do I show a photo on my web page?"],
     [H("""
        <img src="⟦bilder/hund|images/dog⟧.jpg" alt="⟦Ein brauner Hund spielt im Park mit einem Ball|A brown dog playing with a ball in the park⟧" width="800" height="600">
        """)],
     "`src` ist der Pfad zum Bild, `alt` beschreibt den Inhalt für Screenreader und wird angezeigt, wenn das Bild "
     "nicht lädt. `width` und `height` reservieren den Platz, damit die Seite beim Laden nicht springt.",
     "`src` is the path to the image, and `alt` describes its content for screen readers and is shown if the image "
     "fails to load. `width` and `height` reserve the space so the page does not jump while loading.")

_add("html_img_link", "html",
     ["Wie mache ich ein Bild zu einem Link?", "Bild anklickbar machen HTML", "Wie verlinke ich ein Logo auf die Startseite?"],
     ["How do I make an image a link?", "Make an image clickable in HTML", "How do I link a logo to the home page?"],
     [H("""
        <a href="/">
          <img src="logo.svg" alt="⟦Zur Startseite|Go to home page⟧" width="120" height="40">
        </a>
        """)],
     "Das `<img>` steht einfach innerhalb des `<a>`-Elements. Weil das Bild der einzige Inhalt des Links ist, "
     "beschreibt der `alt`-Text das Linkziel.",
     "The `<img>` simply goes inside the `<a>` element. Because the image is the link's only content, the `alt` text "
     "describes where the link goes.")

_add("html_figure", "html",
     ["Wie gebe ich einem Bild eine Bildunterschrift?", "Bild mit Bildunterschrift in HTML", "Wofür sind figure und figcaption?"],
     ["How do I add a caption to an image?", "Image with a caption in HTML", "What are figure and figcaption for?"],
     [H("""
        <figure>
          <img src="⟦leuchtturm|lighthouse⟧.jpg" alt="⟦Weißer Leuchtturm an einer felsigen Küste|White lighthouse on a rocky coast⟧" width="800" height="533">
          <figcaption>⟦Der Leuchtturm bei Sonnenuntergang.|The lighthouse at sunset.⟧</figcaption>
        </figure>
        """)],
     "`<figure>` fasst Bild und Beschriftung zu einer Einheit zusammen, `<figcaption>` ist die sichtbare "
     "Bildunterschrift. Der `alt`-Text bleibt trotzdem nötig, weil er das Bild selbst beschreibt.",
     "`<figure>` groups the image and its caption into one unit, and `<figcaption>` is the visible caption. You still "
     "need the `alt` text, because it describes the image itself.")

_add("html_picture", "html",
     ["Wie liefere ich verschiedene Bildgrößen für Handy und Desktop aus?", "Responsive Bilder mit srcset in HTML", "Wie nutze ich srcset und sizes?"],
     ["How do I serve different image sizes for mobile and desktop?", "Responsive images with srcset in HTML", "How do I use srcset and sizes?"],
     [H("""
        <img
          src="⟦berg|mountain⟧-800.jpg"
          srcset="⟦berg|mountain⟧-400.jpg 400w, ⟦berg|mountain⟧-800.jpg 800w, ⟦berg|mountain⟧-1600.jpg 1600w"
          sizes="(max-width: 600px) 100vw, 800px"
          alt="⟦Schneebedeckter Berg vor blauem Himmel|Snow-covered mountain under a blue sky⟧"
          width="800" height="533">
        """)],
     "`srcset` listet die Bildvarianten mit ihrer Breite, `sizes` sagt dem Browser, wie breit das Bild angezeigt "
     "wird. Der Browser lädt dann die kleinste passende Datei, `src` dient als Rückfall.",
     "`srcset` lists the image variants with their widths, and `sizes` tells the browser how wide the image will be "
     "displayed. The browser then loads the smallest file that fits, and `src` is the fallback.")

_add("html_ul", "html",
     ["Wie erstelle ich eine Aufzählungsliste in HTML?", "Ungeordnete Liste in HTML", "Wie mache ich eine Liste mit Punkten?",
      "HTML-Code für eine Stichpunktliste"],
     ["How do I create a bulleted list in HTML?", "Unordered list in HTML", "How do I make a list with bullet points?",
      "HTML code for a bullet list"],
     [H("""
        <ul>
          <li>⟦Äpfel|Apples⟧</li>
          <li>⟦Brot|Bread⟧</li>
          <li>⟦Milch|Milk⟧</li>
        </ul>
        """)],
     "`<ul>` steht für eine ungeordnete Liste, jeder Eintrag ist ein `<li>`. Der Browser zeigt standardmäßig Punkte "
     "vor den Einträgen.",
     "`<ul>` stands for an unordered list, and each item is an `<li>`. By default the browser shows bullets in front "
     "of the items.")

_add("html_ol", "html",
     ["Wie erstelle ich eine nummerierte Liste in HTML?", "Geordnete Liste mit Zahlen in HTML", "Wie mache ich eine Schritt-für-Schritt-Liste mit Nummern?"],
     ["How do I create a numbered list in HTML?", "Ordered list with numbers in HTML", "How do I make a step-by-step list with numbers?"],
     [H("""
        <ol>
          <li>⟦Wasser kochen|Boil water⟧</li>
          <li>⟦Nudeln hineingeben|Add the pasta⟧</li>
          <li>⟦Nach 10 Minuten abgießen|Drain after 10 minutes⟧</li>
        </ol>
        """)],
     "`<ol>` nummeriert die `<li>`-Einträge automatisch. Mit `start=\"5\"` beginnt die Zählung bei 5, mit "
     "`reversed` läuft sie rückwärts.",
     "`<ol>` numbers the `<li>` items automatically. With `start=\"5\"` counting starts at 5, and `reversed` makes "
     "it count down.")

_add("html_nested_list", "html",
     ["Wie verschachtele ich Listen in HTML?", "Liste mit Unterpunkten in HTML", "Wie mache ich eine Unterliste innerhalb einer Liste?"],
     ["How do I nest lists in HTML?", "List with sub-items in HTML", "How do I put a sub-list inside a list?"],
     [H("""
        <ul>
          <li>⟦Obst|Fruit⟧
            <ul>
              <li>⟦Äpfel|Apples⟧</li>
              <li>⟦Birnen|Pears⟧</li>
            </ul>
          </li>
          <li>⟦Gemüse|Vegetables⟧</li>
        </ul>
        """)],
     "Die Unterliste steht innerhalb eines `<li>`, nicht direkt im `<ul>`. Nur `<li>` darf ein direktes Kind von "
     "`<ul>` oder `<ol>` sein.",
     "The sub-list goes inside an `<li>`, not directly inside the `<ul>`. Only `<li>` may be a direct child of "
     "`<ul>` or `<ol>`.")

_add("html_dl", "html",
     ["Wie erstelle ich eine Begriffsliste mit Erklärungen in HTML?", "Wofür ist das dl-Element?", "Glossar in HTML mit dl, dt und dd"],
     ["How do I create a list of terms with definitions in HTML?", "What is the dl element for?", "Glossary in HTML with dl, dt and dd"],
     [H("""
        <dl>
          <dt>HTML</dt>
          <dd>⟦Beschreibt die Struktur einer Webseite.|Describes the structure of a web page.⟧</dd>
          <dt>CSS</dt>
          <dd>⟦Legt das Aussehen fest.|Defines the appearance.⟧</dd>
          <dt>JavaScript</dt>
          <dd>⟦Macht die Seite interaktiv.|Makes the page interactive.⟧</dd>
        </dl>
        """)],
     "`<dl>` ist eine Beschreibungsliste: `<dt>` enthält den Begriff, `<dd>` die Erklärung dazu. Sie eignet sich für "
     "Glossare, FAQs und Schlüssel-Wert-Angaben.",
     "`<dl>` is a description list: `<dt>` holds the term and `<dd>` its description. It suits glossaries, FAQs and "
     "key-value details.")

_add("html_table", "html",
     ["Wie erstelle ich eine Tabelle in HTML?", "HTML-Tabelle mit Kopfzeile", "Wie baue ich eine Tabelle mit Überschriften für die Spalten?",
      "Gib mir den Code für eine einfache Tabelle mit drei Spalten."],
     ["How do I create a table in HTML?", "HTML table with a header row", "How do I build a table with column headings?",
      "Give me the code for a simple table with three columns."],
     [H("""
        <table>
          <thead>
            <tr>
              <th scope="col">⟦Name|Name⟧</th>
              <th scope="col">⟦Stadt|City⟧</th>
              <th scope="col">⟦Alter|Age⟧</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Anna</td>
              <td>⟦Hamburg|London⟧</td>
              <td>28</td>
            </tr>
            <tr>
              <td>Ben</td>
              <td>⟦München|Dublin⟧</td>
              <td>34</td>
            </tr>
          </tbody>
        </table>
        """)],
     "`<tr>` ist eine Zeile, `<th>` eine Kopfzelle und `<td>` eine Datenzelle. `<thead>` und `<tbody>` trennen "
     "Kopf und Inhalt, und `scope=\"col\"` sagt Screenreadern, dass die Kopfzelle für die ganze Spalte gilt.",
     "`<tr>` is a row, `<th>` is a header cell and `<td>` is a data cell. `<thead>` and `<tbody>` separate header "
     "and body, and `scope=\"col\"` tells screen readers that the header applies to the whole column.",
     follow=(["Wie verbinde ich zwei Zellen zu einer?", "Wie geht eine Zelle über zwei Spalten?"],
             "Mit `colspan` erstreckt sich eine Zelle über mehrere Spalten:\n\n```html\n<tr>\n  <td colspan=\"2\">"
             "Summe</td>\n  <td>62</td>\n</tr>\n```\n\nFür mehrere Zeilen gibt es entsprechend `rowspan`.",
             ["How do I merge two cells into one?", "How does a cell span two columns?"],
             "Use `colspan` to make a cell span several columns:\n\n```html\n<tr>\n  <td colspan=\"2\">Total</td>\n"
             "  <td>62</td>\n</tr>\n```\n\nFor several rows, use `rowspan`."))

_add("html_table_caption", "html",
     ["Wie gebe ich einer HTML-Tabelle eine Beschriftung und eine Summenzeile?", "Tabelle mit caption und tfoot", "Wofür sind caption und tfoot in einer Tabelle?"],
     ["How do I give an HTML table a caption and a totals row?", "Table with caption and tfoot", "What are caption and tfoot for in a table?"],
     [H("""
        <table>
          <caption>⟦Ausgaben im März|Expenses in March⟧</caption>
          <thead>
            <tr>
              <th scope="col">⟦Posten|Item⟧</th>
              <th scope="col">⟦Betrag|Amount⟧</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>⟦Miete|Rent⟧</td>
              <td>⟦750 €|$750⟧</td>
            </tr>
            <tr>
              <td>⟦Lebensmittel|Groceries⟧</td>
              <td>⟦300 €|$300⟧</td>
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">⟦Summe|Total⟧</th>
              <td>⟦1050 €|$1050⟧</td>
            </tr>
          </tfoot>
        </table>
        """)],
     "`<caption>` ist der Titel der Tabelle und muss direkt nach `<table>` stehen. `<tfoot>` enthält Fußzeilen wie "
     "Summen, und `scope=\"row\"` macht die Kopfzelle zur Zeilenüberschrift.",
     "`<caption>` is the table's title and must come right after `<table>`. `<tfoot>` holds footer rows such as "
     "totals, and `scope=\"row\"` makes the header cell a row heading.")


_add("html_form_contact", "html",
     ["Erstelle ein Kontaktformular mit Label, Eingabefeld und Button.", "Wie baue ich ein HTML-Formular mit Name, E-Mail und Nachricht?",
      "HTML-Formular mit Labels und Absende-Button", "Schreib mir ein einfaches Kontaktformular in HTML."],
     ["Create a contact form with labels, inputs and a button.", "How do I build an HTML form with name, email and message?",
      "HTML form with labels and a submit button", "Write me a simple contact form in HTML."],
     [H("""
        <form action="/⟦kontakt|contact⟧" method="post">
          <label for="name">⟦Name|Name⟧</label>
          <input type="text" id="name" name="name" autocomplete="name" required>

          <label for="email">⟦E-Mail|Email⟧</label>
          <input type="email" id="email" name="email" autocomplete="email" required>

          <label for="message">⟦Nachricht|Message⟧</label>
          <textarea id="message" name="message" rows="5" required></textarea>

          <button type="submit">⟦Absenden|Send⟧</button>
        </form>
        """)],
     "Jedes `<label>` ist über `for` mit der `id` seines Feldes verbunden, so wird es vorgelesen und ein Klick auf "
     "den Text fokussiert das Feld. `required` und `type=\"email\"` lassen den Browser die Eingaben vor dem Absenden "
     "prüfen, `name` bestimmt den Schlüssel der gesendeten Daten.",
     "Each `<label>` is connected to its field's `id` via `for`, so screen readers announce it and clicking the text "
     "focuses the field. `required` and `type=\"email\"` make the browser check the input before sending, and `name` "
     "sets the key of the submitted data.")

_add("html_form_login", "html",
     ["Wie baue ich ein Login-Formular mit Benutzername und Passwort?", "HTML-Anmeldeformular", "Login-Maske in HTML erstellen"],
     ["How do I build a login form with username and password?", "HTML sign-in form", "Create a login form in HTML"],
     [H("""
        <form action="/login" method="post">
          <label for="username">⟦Benutzername|Username⟧</label>
          <input type="text" id="username" name="username" autocomplete="username" required>

          <label for="password">⟦Passwort|Password⟧</label>
          <input type="password" id="password" name="password" autocomplete="current-password" required>

          <button type="submit">⟦Anmelden|Sign in⟧</button>
        </form>
        """)],
     "`type=\"password\"` verbirgt die Eingabe, und die `autocomplete`-Werte helfen Passwort-Managern beim Ausfüllen. "
     "Passwörter immer mit `method=\"post\"` und über HTTPS senden, nie per GET in der Adresse.",
     "`type=\"password\"` hides the input, and the `autocomplete` values help password managers fill in the form. "
     "Always send passwords with `method=\"post\"` over HTTPS, never via GET in the URL.")

_add("html_input_types", "html",
     ["Welche Eingabetypen gibt es in HTML5?", "Zeig mir verschiedene input-Typen wie Datum, Zahl und Farbe.", "HTML-Eingabefelder für Datum, Zahl, Telefon und Farbe"],
     ["What input types are there in HTML5?", "Show me different input types like date, number and color.", "HTML input fields for date, number, phone and color"],
     [H("""
        <label for="birthday">⟦Geburtstag|Birthday⟧</label>
        <input type="date" id="birthday" name="birthday">

        <label for="amount">⟦Anzahl (1 bis 10)|Quantity (1 to 10)⟧</label>
        <input type="number" id="amount" name="amount" min="1" max="10" step="1">

        <label for="phone">⟦Telefon|Phone⟧</label>
        <input type="tel" id="phone" name="phone" autocomplete="tel">

        <label for="color">⟦Lieblingsfarbe|Favorite color⟧</label>
        <input type="color" id="color" name="color" value="#3366ff">

        <label for="volume">⟦Lautstärke|Volume⟧</label>
        <input type="range" id="volume" name="volume" min="0" max="100">
        """)],
     "Der Typ bestimmt, welches Bedienelement der Browser zeigt, etwa einen Datumswähler oder auf dem Handy eine "
     "Zifferntastatur. `min`, `max` und `step` begrenzen Zahlen- und Schiebereglerwerte.",
     "The type decides which control the browser shows, such as a date picker or a numeric keypad on phones. `min`, "
     "`max` and `step` limit number and slider values.")

_add("html_select", "html",
     ["Wie erstelle ich ein Dropdown-Menü in einem HTML-Formular?", "Auswahlliste mit select und option", "HTML-Dropdown mit vorausgewählter Option"],
     ["How do I create a dropdown in an HTML form?", "Select list with select and option", "HTML dropdown with a preselected option"],
     [H("""
        <label for="country">⟦Land|Country⟧</label>
        <select id="country" name="country">
          <option value="">⟦Bitte wählen|Please choose⟧</option>
          <option value="de" selected>⟦Deutschland|Germany⟧</option>
          <option value="at">⟦Österreich|Austria⟧</option>
          <option value="ch">⟦Schweiz|Switzerland⟧</option>
        </select>
        """)],
     "Jede `<option>` hat einen `value`, der beim Absenden gesendet wird, und einen sichtbaren Text. `selected` legt "
     "die vorausgewählte Option fest.",
     "Each `<option>` has a `value` that is submitted and a visible text. `selected` sets the preselected option.")

_add("html_radio", "html",
     ["Wie mache ich Radiobuttons in HTML?", "Optionsfelder, von denen nur eins auswählbar ist", "Radio-Buttons mit fieldset und legend"],
     ["How do I make radio buttons in HTML?", "Option buttons where only one can be selected", "Radio buttons with fieldset and legend"],
     [H("""
        <fieldset>
          <legend>⟦Versandart|Shipping method⟧</legend>

          <input type="radio" id="standard" name="shipping" value="standard" checked>
          <label for="standard">⟦Standard|Standard⟧</label>

          <input type="radio" id="express" name="shipping" value="express">
          <label for="express">⟦Express|Express⟧</label>
        </fieldset>
        """)],
     "Radiobuttons mit demselben `name` bilden eine Gruppe, in der immer nur einer ausgewählt sein kann. `<fieldset>` "
     "und `<legend>` geben der Gruppe eine Überschrift, die Screenreader mit vorlesen.",
     "Radio buttons with the same `name` form a group in which only one can be selected. `<fieldset>` and `<legend>` "
     "give the group a heading that screen readers announce.")

_add("html_checkbox", "html",
     ["Wie erstelle ich Checkboxen in HTML?", "Kontrollkästchen zum Anhaken in einem Formular", "HTML-Checkbox mit Label"],
     ["How do I create checkboxes in HTML?", "Tick boxes in a form", "HTML checkbox with a label"],
     [H("""
        <input type="checkbox" id="newsletter" name="newsletter" value="yes">
        <label for="newsletter">⟦Newsletter abonnieren|Subscribe to the newsletter⟧</label>

        <input type="checkbox" id="terms" name="terms" required>
        <label for="terms">⟦Ich akzeptiere die AGB|I accept the terms⟧</label>
        """)],
     "Checkboxen sind unabhängig voneinander an- oder abwählbar. Nicht angehakte Checkboxen werden beim Absenden gar "
     "nicht übertragen, und `required` erzwingt das Anhaken.",
     "Checkboxes can be ticked or unticked independently. Unticked checkboxes are not submitted at all, and "
     "`required` forces the box to be ticked.")

_add("html_textarea", "html",
     ["Wie erstelle ich ein mehrzeiliges Textfeld?", "Textarea in HTML mit Platzhalter", "Großes Eingabefeld für längere Texte in HTML"],
     ["How do I create a multi-line text field?", "Textarea in HTML with a placeholder", "Large input field for longer text in HTML"],
     [H("""
        <label for="comment">⟦Kommentar|Comment⟧</label>
        <textarea id="comment" name="comment" rows="6" maxlength="500" placeholder="⟦Was möchtest du sagen?|What would you like to say?⟧"></textarea>
        """)],
     "`rows` legt die sichtbare Höhe in Zeilen fest und `maxlength` die maximale Zeichenzahl. Anders als `<input>` "
     "braucht `<textarea>` ein schließendes Tag, und ein Startwert steht zwischen den Tags.",
     "`rows` sets the visible height in lines and `maxlength` the maximum number of characters. Unlike `<input>`, "
     "`<textarea>` needs a closing tag, and a default value goes between the tags.")

_add("html_validation_attrs", "html",
     ["Wie prüfe ich Formulareingaben ohne JavaScript?", "HTML-Validierung mit required, minlength und pattern", "Wie erzwinge ich eine fünfstellige Postleitzahl im Formular?"],
     ["How do I validate form input without JavaScript?", "HTML validation with required, minlength and pattern", "How do I require a five-digit ZIP code in a form?"],
     [H("""
        <form>
          <label for="zip">⟦Postleitzahl|ZIP code⟧</label>
          <input type="text" id="zip" name="zip" inputmode="numeric" pattern="[0-9]{5}" required
                 title="⟦Genau fünf Ziffern|Exactly five digits⟧">

          <label for="nickname">⟦Spitzname (mindestens 3 Zeichen)|Nickname (at least 3 characters)⟧</label>
          <input type="text" id="nickname" name="nickname" minlength="3" maxlength="20" required>

          <button type="submit">⟦Speichern|Save⟧</button>
        </form>
        """)],
     "Der Browser blockiert das Absenden und zeigt eine Meldung, wenn eine Regel verletzt ist. `pattern` ist ein "
     "regulärer Ausdruck für den ganzen Wert, `title` erklärt das erwartete Format; auf dem Server musst du trotzdem "
     "noch einmal prüfen.",
     "The browser blocks submission and shows a message if a rule is broken. `pattern` is a regular expression for "
     "the whole value, and `title` explains the expected format; you still have to validate again on the server.")

_add("html_datalist", "html",
     ["Wie biete ich Vorschläge in einem Eingabefeld an?", "Autovervollständigung mit datalist in HTML", "Eingabefeld mit Vorschlagsliste ohne JavaScript"],
     ["How do I offer suggestions in an input field?", "Autocomplete with datalist in HTML", "Input field with a suggestion list without JavaScript"],
     [H("""
        <label for="browser">⟦Lieblingsbrowser|Favorite browser⟧</label>
        <input list="browsers" id="browser" name="browser">
        <datalist id="browsers">
          <option value="Firefox"></option>
          <option value="Chrome"></option>
          <option value="Safari"></option>
          <option value="Edge"></option>
        </datalist>
        """)],
     "Das Attribut `list` verbindet das Eingabefeld mit der `id` der `<datalist>`. Der Browser schlägt passende "
     "Werte vor, freie Eingaben bleiben aber erlaubt.",
     "The `list` attribute links the input to the `id` of the `<datalist>`. The browser suggests matching values, "
     "but free text is still allowed.")

_add("html_file_upload", "html",
     ["Wie lade ich eine Datei über ein HTML-Formular hoch?", "Datei-Upload-Feld nur für Bilder", "Formular mit input type file"],
     ["How do I upload a file with an HTML form?", "File upload field for images only", "Form with input type file"],
     [H("""
        <form action="/upload" method="post" enctype="multipart/form-data">
          <label for="photo">⟦Foto auswählen|Choose a photo⟧</label>
          <input type="file" id="photo" name="photo" accept="image/*">
          <button type="submit">⟦Hochladen|Upload⟧</button>
        </form>
        """)],
     "Für Datei-Uploads braucht das Formular `method=\"post\"` und `enctype=\"multipart/form-data\"`. `accept` "
     "filtert die Auswahl im Dateidialog, ersetzt aber keine Prüfung auf dem Server.",
     "File uploads need `method=\"post\"` and `enctype=\"multipart/form-data\"` on the form. `accept` filters the "
     "file picker, but it does not replace a check on the server.")

_add("html_search_form", "html",
     ["Wie baue ich ein Suchfeld in HTML?", "Suchformular mit Suchfeld und Button", "HTML-Suchleiste für meine Website"],
     ["How do I build a search box in HTML?", "Search form with a search field and button", "HTML search bar for my website"],
     [H("""
        <form action="/⟦suche|search⟧" method="get" role="search">
          <label for="q">⟦Suche|Search⟧</label>
          <input type="search" id="q" name="q" placeholder="⟦Suchbegriff eingeben|Enter a search term⟧">
          <button type="submit">⟦Suchen|Search⟧</button>
        </form>
        """)],
     "Mit `method=\"get\"` landet der Suchbegriff in der Adresse, ⟦etwa `/suche?q=katzen`|for example `/search?q=cats`⟧. "
     "`role=\"search\"` kennzeichnet das Formular für Hilfstechnologien als Suchbereich.",
     "With `method=\"get\"` the search term ends up in the URL, ⟦etwa `/suche?q=katzen`|for example `/search?q=cats`⟧. "
     "`role=\"search\"` marks the form as a search region for assistive technology.")

_add("html_label_for", "html",
     ["Warum sollte ich label-Elemente in Formularen benutzen?", "Wie verbinde ich ein Label mit einem Eingabefeld?", "Was macht das for-Attribut beim label?"],
     ["Why should I use label elements in forms?", "How do I connect a label to an input?", "What does the for attribute on a label do?"],
     [H("""
        <label for="city">⟦Stadt|City⟧</label>
        <input type="text" id="city" name="city">

        <label>
          <input type="checkbox" name="remember">
          ⟦Angemeldet bleiben|Stay signed in⟧
        </label>
        """)],
     "Ein Label wird entweder über `for` und die passende `id` verbunden oder umschließt das Feld direkt. Dann liest "
     "ein Screenreader den Text vor, und ein Klick auf das Label aktiviert das Feld, was gerade bei kleinen "
     "Checkboxen hilft.",
     "A label is connected either through `for` and the matching `id` or by wrapping the field directly. Screen "
     "readers then announce the text, and clicking the label activates the field, which helps especially with small "
     "checkboxes.")

_add("html_button", "html",
     ["Wie erstelle ich einen Button in HTML?", "Was ist der Unterschied zwischen button type submit und type button?", "HTML-Schaltfläche, die kein Formular absendet"],
     ["How do I create a button in HTML?", "What is the difference between button type submit and type button?", "HTML button that does not submit a form"],
     [H("""
        <form>
          <button type="submit">⟦Absenden|Submit⟧</button>
          <button type="button" id="preview">⟦Vorschau|Preview⟧</button>
          <button type="reset">⟦Zurücksetzen|Reset⟧</button>
        </form>
        """)],
     "`type=\"submit\"` sendet das Formular ab und ist der Standard innerhalb eines Formulars, `type=\"reset\"` setzt "
     "die Felder zurück. `type=\"button\"` tut von selbst nichts und ist für Aktionen per JavaScript gedacht.",
     "`type=\"submit\"` submits the form and is the default inside a form, while `type=\"reset\"` resets the fields. "
     "`type=\"button\"` does nothing by itself and is meant for actions handled by JavaScript.")

_add("html_nav", "html",
     ["Wie schreibe ich das HTML für eine Navigationsleiste?", "Semantisches HTML für ein Navigationsmenü", "Navigationsmenü mit nav und Liste in HTML"],
     ["How do I write the HTML for a navigation bar?", "Semantic HTML for a navigation menu", "Navigation menu with nav and a list in HTML"],
     [H("""
        <nav aria-label="⟦Hauptmenü|Main menu⟧">
          <ul>
            <li><a href="/" aria-current="page">⟦Start|Home⟧</a></li>
            <li><a href="/⟦ueber-uns|about⟧">⟦Über uns|About⟧</a></li>
            <li><a href="/blog">Blog</a></li>
            <li><a href="/⟦kontakt|contact⟧">⟦Kontakt|Contact⟧</a></li>
          </ul>
        </nav>
        """)],
     "`<nav>` kennzeichnet einen Navigationsbereich, die Links stehen in einer Liste. `aria-current=\"page\"` markiert "
     "für Screenreader die aktuelle Seite und lässt sich per CSS hervorheben.",
     "`<nav>` marks a navigation region, and the links sit in a list. `aria-current=\"page\"` marks the current page "
     "for screen readers and can be highlighted with CSS.")

_add("html_breadcrumb", "html",
     ["Wie erstelle ich eine Brotkrümelnavigation in HTML?", "Breadcrumb-Navigation semantisch umsetzen", "HTML für einen Pfad wie Start > Blog > Artikel"],
     ["How do I create breadcrumb navigation in HTML?", "Semantic breadcrumb navigation", "HTML for a trail like Home > Blog > Article"],
     [H("""
        <nav aria-label="⟦Brotkrümelnavigation|Breadcrumb⟧">
          <ol>
            <li><a href="/">⟦Start|Home⟧</a></li>
            <li><a href="/blog">Blog</a></li>
            <li><a href="/blog/⟦html-tipps|html-tips⟧" aria-current="page">⟦HTML-Tipps|HTML tips⟧</a></li>
          </ol>
        </nav>
        """)],
     "Die Brotkrümel sind eine geordnete Liste, weil die Reihenfolge eine Bedeutung hat. Die Trennzeichen fügst du "
     "per CSS hinzu, etwa mit `li + li::before { content: \"/\" / \"\"; }`; der leere Alternativtext nach dem "
     "zweiten Schrägstrich sorgt dafür, dass Screenreader sie nicht vorlesen.",
     "The breadcrumbs are an ordered list because the order matters. Add the separators with CSS, for example "
     "`li + li::before { content: \"/\" / \"\"; }`; the empty alternative text after the second slash keeps "
     "screen readers from reading them out.")

_add("html_semantic_layout", "html",
     ["Wie baue ich eine Seite mit semantischen HTML5-Elementen auf?", "Seitenstruktur mit header, nav, main, aside und footer",
      "Welche semantischen Tags benutze ich für Kopfbereich, Inhalt und Fußzeile?", "Erstelle eine HTML-Seite mit Header, Hauptbereich, Seitenleiste und Footer."],
     ["How do I structure a page with semantic HTML5 elements?", "Page structure with header, nav, main, aside and footer",
      "Which semantic tags do I use for the header, content and footer?", "Create an HTML page with a header, main area, sidebar and footer."],
     [H("""
        <!DOCTYPE html>
        <html lang="⟦de|en⟧">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>⟦Mein Blog|My Blog⟧</title>
        </head>
        <body>
          <header>
            <h1>⟦Mein Blog|My Blog⟧</h1>
            <nav aria-label="⟦Hauptmenü|Main menu⟧">
              <a href="/">⟦Start|Home⟧</a>
              <a href="/⟦archiv|archive⟧">⟦Archiv|Archive⟧</a>
            </nav>
          </header>

          <main>
            <article>
              <h2>⟦Erster Beitrag|First post⟧</h2>
              <p>⟦Hier steht der Inhalt des Artikels.|The article content goes here.⟧</p>
            </article>
          </main>

          <aside>
            <h2>⟦Über mich|About me⟧</h2>
            <p>⟦Ein paar Sätze zur Person.|A few sentences about the author.⟧</p>
          </aside>

          <footer>
            <p>&copy; 2025 ⟦Mein Blog|My Blog⟧</p>
          </footer>
        </body>
        </html>
        """)],
     "`<header>`, `<nav>`, `<main>`, `<aside>` und `<footer>` beschreiben die Bedeutung der Bereiche, statt nur "
     "`<div>` zu verwenden. Suchmaschinen und Screenreader erkennen so sofort, wo der Hauptinhalt steht, und `<main>` "
     "gibt es nur einmal pro Seite.",
     "`<header>`, `<nav>`, `<main>`, `<aside>` and `<footer>` describe what each area means instead of using plain "
     "`<div>` elements. Search engines and screen readers can then see right away where the main content is, and "
     "there is only one `<main>` per page.")

_add("html_article", "html",
     ["Wie schreibe ich einen Blogartikel in semantischem HTML?", "Artikel mit Datum und Autor in HTML auszeichnen", "Wofür ist das time-Element?"],
     ["How do I write a blog post in semantic HTML?", "Mark up an article with a date and author in HTML", "What is the time element for?"],
     [H("""
        <article>
          <header>
            <h2>⟦Fünf Tipps für sauberes HTML|Five tips for clean HTML⟧</h2>
            <p>⟦Veröffentlicht am|Published on⟧ <time datetime="2025-03-14">⟦14. März 2025|March 14, 2025⟧</time> ⟦von der Redaktion|by the editorial team⟧</p>
          </header>
          <p>⟦Sauberes HTML ist leichter zu pflegen und für alle zugänglich.|Clean HTML is easier to maintain and accessible to everyone.⟧</p>
        </article>
        """)],
     "`<article>` steht für einen in sich geschlossenen Inhalt wie einen Beitrag oder eine Nachricht. `<time "
     "datetime>` liefert das Datum zusätzlich maschinenlesbar im Format JJJJ-MM-TT.",
     "`<article>` stands for self-contained content such as a post or a news item. `<time datetime>` also provides "
     "the date in machine-readable form as YYYY-MM-DD.")

_add("html_card", "html",
     ["Wie schreibe ich das HTML für eine Produktkarte mit Bild, Titel und Button?", "Karten-Komponente in semantischem HTML", "HTML-Struktur für eine Info-Karte"],
     ["How do I write the HTML for a product card with an image, title and button?", "Card component in semantic HTML", "HTML structure for an info card"],
     [H("""
        <article class="card">
          <img src="⟦rucksack|backpack⟧.jpg" alt="⟦Grauer Rucksack mit zwei Seitentaschen|Gray backpack with two side pockets⟧" width="400" height="300">
          <h3>⟦Wanderrucksack|Hiking backpack⟧</h3>
          <p>⟦Leicht, wasserabweisend und mit 30 Litern Volumen.|Light, water-repellent and holds 30 liters.⟧</p>
          <p><strong>⟦49,90 €|$49.90⟧</strong></p>
          <button type="button">⟦In den Warenkorb|Add to cart⟧</button>
        </article>
        """)],
     "`<article>` passt, weil die Karte für sich allein verständlich ist. Die Klasse `card` dient als Haken für das "
     "Styling per CSS.",
     "`<article>` fits because the card makes sense on its own. The `card` class is the hook for styling it with CSS.")


_add("html_video", "html",
     ["Wie binde ich ein Video in HTML ein?", "Video mit Steuerelementen auf der Webseite abspielen", "HTML-Code für ein MP4-Video mit Vorschaubild"],
     ["How do I embed a video in HTML?", "Play a video with controls on a web page", "HTML code for an MP4 video with a poster image"],
     [H("""
        <video controls width="640" height="360" poster="⟦vorschau|poster⟧.jpg" preload="metadata">
          <source src="⟦film|movie⟧.webm" type="video/webm">
          <source src="⟦film|movie⟧.mp4" type="video/mp4">
          ⟦Dein Browser kann dieses Video nicht abspielen.|Your browser cannot play this video.⟧
        </video>
        """)],
     "`controls` zeigt Wiedergabe-Knöpfe, `poster` ein Vorschaubild vor dem Start. Der Browser nimmt die erste "
     "`<source>`, deren Format er unterstützt, und der Text erscheint nur, wenn gar kein Video möglich ist.",
     "`controls` shows the playback buttons and `poster` shows a preview image before playback. The browser uses the "
     "first `<source>` whose format it supports, and the text only appears if no video can be played.")

_add("html_audio", "html",
     ["Wie binde ich eine Audiodatei in HTML ein?", "MP3 auf der Webseite abspielen", "Audio-Player mit Steuerelementen in HTML einbauen"],
     ["How do I embed an audio file in HTML?", "Play an MP3 on a web page", "Audio player in HTML"],
     [H("""
        <audio controls preload="none">
          <source src="podcast.mp3" type="audio/mpeg">
          ⟦Dein Browser unterstützt kein Audio.|Your browser does not support audio.⟧
        </audio>
        """)],
     "`<audio controls>` zeigt einen Player mit Start, Pause und Lautstärke. `preload=\"none\"` lädt die Datei erst, "
     "wenn jemand auf Abspielen klickt.",
     "`<audio controls>` shows a player with play, pause and volume. `preload=\"none\"` only loads the file once "
     "someone presses play.")

_add("html_headings", "html",
     ["Wie verwende ich Überschriften h1 bis h6 richtig?", "Welche Überschriften-Hierarchie ist in HTML richtig?", "Wie gliedere ich Überschriften auf einer Webseite?"],
     ["How do I use headings h1 to h6 correctly?", "What is the correct heading hierarchy in HTML?", "How should I structure headings on a web page?"],
     [H("""
        <h1>⟦Rezepte|Recipes⟧</h1>
        <h2>⟦Kuchen|Cakes⟧</h2>
        <h3>⟦Apfelkuchen|Apple pie⟧</h3>
        <h3>⟦Käsekuchen|Cheesecake⟧</h3>
        <h2>⟦Suppen|Soups⟧</h2>
        <h3>⟦Tomatensuppe|Tomato soup⟧</h3>
        """)],
     "Nutze eine `<h1>` als Hauptüberschrift und darunter `<h2>`, `<h3>` und so weiter ohne Stufen zu überspringen. "
     "Wähle die Ebene nach der Gliederung, nicht nach der Schriftgröße, denn die Größe regelst du mit CSS.",
     "Use one `<h1>` as the main heading and then `<h2>`, `<h3>` and so on without skipping levels. Choose the level "
     "by the outline, not by font size, because size is controlled with CSS.")

_add("html_strong_em", "html",
     ["Wie mache ich Text fett oder kursiv in HTML?", "Was ist der Unterschied zwischen strong und b?", "Text hervorheben mit strong und em"],
     ["How do I make text bold or italic in HTML?", "What is the difference between strong and b?", "Emphasize text with strong and em"],
     [H("""
        <p><strong>⟦Achtung:|Warning:⟧</strong> ⟦Der Herd ist|The stove is⟧ <em>⟦sehr|very⟧</em> ⟦heiß.|hot.⟧</p>
        <p>⟦Der Begriff|The term⟧ <i lang="la">⟦carpe diem|carpe diem⟧</i> ⟦stammt aus dem Lateinischen.|comes from Latin.⟧</p>
        """)],
     "`<strong>` markiert wichtigen Text und `<em>` eine Betonung, beide haben also eine Bedeutung. `<b>` und `<i>` "
     "ändern nur die Darstellung, `<i>` passt etwa für Fremdwörter.",
     "`<strong>` marks important text and `<em>` marks stress emphasis, so both carry meaning. `<b>` and `<i>` only "
     "change the look, and `<i>` fits foreign words, for example.")

_add("html_br_hr", "html",
     ["Wie mache ich einen Zeilenumbruch in HTML?", "Wofür sind br und hr?", "Neue Zeile innerhalb eines Absatzes in HTML"],
     ["How do I add a line break in HTML?", "What are br and hr for?", "New line inside a paragraph in HTML"],
     [H("""
        <p>
          ⟦Musterstraße 1|1 Example Street⟧<br>
          ⟦12345 Musterstadt|Springfield 12345⟧
        </p>
        <hr>
        <p>⟦Ein neues Thema beginnt hier.|A new topic starts here.⟧</p>
        """)],
     "`<br>` erzwingt einen Zeilenumbruch innerhalb eines Textes, etwa in Adressen oder Gedichten. `<hr>` trennt "
     "zwei Themenabschnitte; beide Elemente haben kein schließendes Tag, und für Abstände nimmst du CSS statt "
     "mehrerer `<br>`.",
     "`<br>` forces a line break inside text, such as in addresses or poems. `<hr>` separates two topical sections; "
     "neither element has a closing tag, and you should use CSS for spacing instead of several `<br>` tags.")

_add("html_entities", "html",
     ["Wie schreibe ich Sonderzeichen wie < und & in HTML?", "HTML-Entities für Copyright und geschütztes Leerzeichen", "Wie zeige ich spitze Klammern als Text in HTML an?"],
     ["How do I write special characters like < and & in HTML?", "HTML entities for copyright and non-breaking space", "How do I show angle brackets as text in HTML?"],
     [H("""
        <p>⟦Die Bedingung lautet|The condition is⟧ a &lt; b &amp;&amp; b &gt; c.</p>
        <p>&copy; 2025 ⟦Beispiel GmbH|Example Ltd.⟧</p>
        <p>⟦Gewicht:|Weight:⟧ 10&nbsp;kg</p>
        """)],
     "`&lt;`, `&gt;` und `&amp;` stehen für `<`, `>` und `&`, die sonst als HTML gelesen würden. `&nbsp;` ist ein "
     "geschütztes Leerzeichen, an dem nicht umgebrochen wird, und `&copy;` ergibt das Copyright-Zeichen.",
     "`&lt;`, `&gt;` and `&amp;` stand for `<`, `>` and `&`, which would otherwise be read as HTML. `&nbsp;` is a "
     "non-breaking space where no line break happens, and `&copy;` gives the copyright sign.")

_add("html_comment", "html",
     ["Wie schreibe ich einen Kommentar in HTML?", "HTML-Kommentar Syntax", "Wie kommentiere ich Code in einer HTML-Datei aus?"],
     ["How do I write a comment in HTML?", "HTML comment syntax", "How do I comment out code in an HTML file?"],
     [H("""
        <!-- ⟦Das ist ein Kommentar und wird nicht angezeigt|This is a comment and is not displayed⟧ -->
        <p>⟦Sichtbarer Text|Visible text⟧</p>

        <!--
        <p>⟦Dieser Absatz ist auskommentiert.|This paragraph is commented out.⟧</p>
        -->
        """)],
     "Alles zwischen `<!--` und `-->` ignoriert der Browser, auch über mehrere Zeilen. Kommentare sind aber im "
     "Quelltext für alle sichtbar, schreib also nichts Vertrauliches hinein.",
     "The browser ignores everything between `<!--` and `-->`, even across several lines. Comments are still "
     "visible to anyone in the page source, so never put anything confidential in them.", ctx="none")

_add("html_blockquote", "html",
     ["Wie zeichne ich ein Zitat in HTML aus?", "Wofür sind blockquote und q?", "Zitat mit Quellenangabe in HTML"],
     ["How do I mark up a quote in HTML?", "What are blockquote and q for?", "Quote with a source in HTML"],
     [H("""
        <figure>
          <blockquote>
            <p>⟦Einfachheit ist die höchste Stufe der Vollendung.|Simplicity is the ultimate sophistication.⟧</p>
          </blockquote>
          <figcaption>⟦Ein bekanntes Sprichwort|A well-known saying⟧</figcaption>
        </figure>

        <p>⟦Sie sagte:|She said:⟧ <q>⟦Wir sehen uns morgen.|See you tomorrow.⟧</q></p>
        """)],
     "`<blockquote>` ist für längere, abgesetzte Zitate, `<q>` für kurze Zitate im Fließtext, wobei der Browser die "
     "Anführungszeichen selbst setzt. Die Quelle steht in einer `<figcaption>`.",
     "`<blockquote>` is for longer quotes set apart from the text, and `<q>` is for short inline quotes, where the "
     "browser adds the quotation marks itself. The source goes in a `<figcaption>`.")

_add("html_code_pre", "html",
     ["Wie zeige ich Programmcode auf einer Webseite an?", "Code-Beispiel mit pre und code in HTML", "Wie bleibt die Einrückung von Code in HTML erhalten?"],
     ["How do I show program code on a web page?", "Code example with pre and code in HTML", "How do I keep code indentation in HTML?"],
     [H("""
        <p>⟦Tippe|Type⟧ <code>npm install</code> ⟦ins Terminal.|into the terminal.⟧</p>

        <pre><code>function greet(name) {
          return "Hello " + name;
        }</code></pre>
        """)],
     "`<code>` kennzeichnet Code im Fließtext, `<pre>` erhält Leerzeichen und Zeilenumbrüche. Zeichen wie `<` im "
     "Code musst du als `&lt;` schreiben.",
     "`<code>` marks code inside text, and `<pre>` keeps spaces and line breaks. Characters like `<` inside the code "
     "must be written as `&lt;`.")

_add("html_details", "html",
     ["Wie baue ich ein aufklappbares Element ohne JavaScript?", "Akkordeon mit details und summary", "FAQ mit aufklappbaren Antworten in HTML"],
     ["How do I build a collapsible element without JavaScript?", "Accordion with details and summary", "FAQ with expandable answers in HTML"],
     [H("""
        <details>
          <summary>⟦Wie lange dauert der Versand?|How long does shipping take?⟧</summary>
          <p>⟦In der Regel zwei bis drei Werktage.|Usually two to three business days.⟧</p>
        </details>

        <details open>
          <summary>⟦Kann ich zurückgeben?|Can I return items?⟧</summary>
          <p>⟦Ja, innerhalb von 30 Tagen.|Yes, within 30 days.⟧</p>
        </details>
        """)],
     "`<summary>` ist die immer sichtbare Zeile, ein Klick darauf klappt den restlichen Inhalt auf oder zu. Mit "
     "`open` ist der Bereich anfangs geöffnet, und die Tastaturbedienung ist eingebaut.",
     "`<summary>` is the always-visible line, and clicking it expands or collapses the rest of the content. With "
     "`open` the section starts expanded, and keyboard support is built in.")

_add("html_progress_meter", "html",
     ["Wie zeige ich einen Fortschrittsbalken in HTML an?", "Wofür sind progress und meter?", "Ladebalken ohne JavaScript in HTML"],
     ["How do I show a progress bar in HTML?", "What are progress and meter for?", "Progress bar without JavaScript in HTML"],
     [H("""
        <label for="upload">⟦Upload-Fortschritt|Upload progress⟧</label>
        <progress id="upload" value="70" max="100">70 %</progress>

        <label for="disk">⟦Speicher belegt|Disk usage⟧</label>
        <meter id="disk" value="0.8" min="0" max="1" low="0.5" high="0.9">80 %</meter>
        """)],
     "`<progress>` zeigt den Fortschritt einer Aufgabe, `<meter>` einen Messwert in einem bekannten Bereich. Mit "
     "`low` und `high` färbt der Browser den Messwert je nach Bereich anders ein.",
     "`<progress>` shows how far a task has come, and `<meter>` shows a measurement within a known range. With `low` "
     "and `high` the browser colors the meter differently depending on the range.")

_add("html_mark_abbr", "html",
     ["Wie markiere ich Text gelb wie mit einem Textmarker?", "Wofür sind mark und abbr in HTML?", "Abkürzung mit Erklärung in HTML"],
     ["How do I highlight text like with a marker?", "What are mark and abbr for in HTML?", "Abbreviation with an explanation in HTML"],
     [H("""
        <p>⟦Die Prüfung ist am|The exam is on⟧ <mark>⟦Montag|Monday⟧</mark>.</p>
        <p><abbr title="HyperText Markup Language">HTML</abbr> ⟦ist die Sprache des Webs.|is the language of the web.⟧</p>
        """)],
     "`<mark>` hebt Text hervor und wird standardmäßig gelb hinterlegt. `<abbr>` kennzeichnet eine Abkürzung, und "
     "`title` liefert die ausgeschriebene Form als Tooltip.",
     "`<mark>` highlights text and has a yellow background by default. `<abbr>` marks an abbreviation, and `title` "
     "gives the full form as a tooltip.")

_add("html_footer", "html",
     ["Wie baue ich einen Footer mit Copyright und Links?", "Fußzeile einer Webseite in HTML", "HTML-Footer mit Impressum und Datenschutz"],
     ["How do I build a footer with copyright and links?", "Footer of a web page in HTML", "HTML footer with legal and privacy links"],
     [H("""
        <footer>
          <p>&copy; 2025 ⟦Beispiel GmbH|Example Ltd.⟧</p>
          <nav aria-label="⟦Rechtliches|Legal⟧">
            <a href="/⟦impressum|imprint⟧">⟦Impressum|Imprint⟧</a>
            <a href="/⟦datenschutz|privacy⟧">⟦Datenschutz|Privacy⟧</a>
          </nav>
        </footer>
        """)],
     "`<footer>` enthält Angaben am Ende der Seite wie Copyright und rechtliche Links. Ein zweites `<nav>` braucht "
     "ein eigenes `aria-label`, damit Screenreader die Menüs unterscheiden können.",
     "`<footer>` holds information at the end of the page, such as copyright and legal links. A second `<nav>` needs "
     "its own `aria-label` so screen readers can tell the menus apart.")

_add("html_meta_seo", "html",
     ["Wie füge ich eine Meta-Beschreibung für Suchmaschinen hinzu?", "Welche Meta-Tags brauche ich für SEO?", "Seitentitel und Beschreibung für Google festlegen"],
     ["How do I add a meta description for search engines?", "Which meta tags do I need for SEO?", "Set the page title and description for Google"],
     [H("""
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>⟦Frische Brötchen online bestellen – Bäckerei Beispiel|Order fresh bread online – Example Bakery⟧</title>
          <meta name="description" content="⟦Bestelle Brötchen und Kuchen online und hol sie morgens frisch ab.|Order bread and cakes online and pick them up fresh in the morning.⟧">
        </head>
        """)],
     "Der `<title>` erscheint als Überschrift im Suchergebnis und im Browser-Tab, die `description` oft als Text "
     "darunter. Beide sollten pro Seite einzigartig sein und den Inhalt treffend beschreiben.",
     "The `<title>` appears as the headline in search results and in the browser tab, and the `description` often "
     "as the text below it. Both should be unique for each page and describe its content accurately.", ctx="head")

_add("html_favicon", "html",
     ["Wie füge ich ein Favicon zu meiner Webseite hinzu?", "Icon im Browser-Tab anzeigen", "HTML-Code für ein Favicon"],
     ["How do I add a favicon to my website?", "Show an icon in the browser tab", "HTML code for a favicon"],
     [H("""
        <link rel="icon" href="/favicon.ico" sizes="32x32">
        <link rel="icon" href="/icon.svg" type="image/svg+xml">
        <link rel="apple-touch-icon" href="/apple-touch-icon.png">
        """)],
     "Die `<link>`-Tags gehören in den `<head>`, moderne Browser nehmen bevorzugt das SVG. `apple-touch-icon` ist ein "
     "PNG mit 180 × 180 Pixeln für den Startbildschirm von iPhones.",
     "The `<link>` tags go in the `<head>`, and modern browsers prefer the SVG. `apple-touch-icon` is a 180 × 180 "
     "pixel PNG for the iPhone home screen.", ctx="head")

_add("html_skip_link", "html",
     ["Wie baue ich einen Link zum Überspringen der Navigation?", "Skip-Link für Barrierefreiheit", "Was ist ein Zum-Inhalt-springen-Link?"],
     ["How do I build a link to skip the navigation?", "Skip link for accessibility", "What is a skip to content link?"],
     [H("""
        <body>
          <a class="skip-link" href="#main">⟦Zum Inhalt springen|Skip to content⟧</a>
          <nav aria-label="⟦Hauptmenü|Main menu⟧">
            <a href="/">⟦Start|Home⟧</a>
          </nav>
          <main id="main">
            <h1>⟦Inhalt|Content⟧</h1>
          </main>
        </body>
        """)],
     "Der Skip-Link ist das erste fokussierbare Element und springt per Tastatur direkt zum `<main>`. Mit CSS "
     "blendest du ihn meist aus und zeigst ihn erst bei `:focus`.",
     "The skip link is the first focusable element and lets keyboard users jump straight to `<main>`. With CSS it is "
     "usually hidden and only shown on `:focus`.", ctx="none")

_add("html_svg_inline", "html",
     ["Wie zeichne ich einen Kreis mit SVG direkt im HTML?", "Inline-SVG in HTML einbetten", "Einfache SVG-Grafik in eine Webseite einfügen"],
     ["How do I draw a circle with SVG directly in HTML?", "Embed inline SVG in HTML", "Add a simple SVG graphic to a web page"],
     [H("""
        <svg width="120" height="120" viewBox="0 0 120 120" role="img" aria-label="⟦Blauer Kreis|Blue circle⟧">
          <circle cx="60" cy="60" r="50" fill="steelblue" />
          <text x="60" y="66" text-anchor="middle" fill="white" font-size="18">SVG</text>
        </svg>
        """)],
     "`viewBox` legt das Koordinatensystem fest, `cx`, `cy` und `r` sind Mittelpunkt und Radius des Kreises. "
     "`role=\"img\"` mit `aria-label` gibt der Grafik einen zugänglichen Namen.",
     "`viewBox` sets the coordinate system, and `cx`, `cy` and `r` are the circle's center and radius. `role=\"img\"` "
     "with `aria-label` gives the graphic an accessible name.")

_add("html_iframe", "html",
     ["Wie binde ich eine andere Seite mit einem iframe ein?", "iframe in HTML richtig verwenden", "Externe Seite in meine Webseite einbetten"],
     ["How do I embed another page with an iframe?", "Using an iframe in HTML correctly", "Embed an external page in my website"],
     [H("""
        <iframe src="https://example.com" title="⟦Beispielseite|Example page⟧" width="600" height="400" loading="lazy"></iframe>
        """)],
     "`title` beschreibt den eingebetteten Inhalt für Screenreader, `loading=\"lazy\"` lädt ihn erst, wenn er in die "
     "Nähe des sichtbaren Bereichs kommt. Viele Seiten verbieten das Einbetten, dann bleibt der Rahmen leer.",
     "`title` describes the embedded content for screen readers, and `loading=\"lazy\"` only loads it when it comes "
     "near the visible area. Many sites forbid embedding, in which case the frame stays empty.")

_add("html_lazy_img", "html",
     ["Wie lade ich Bilder erst, wenn man hinscrollt?", "Lazy Loading für Bilder in HTML", "Bilder verzögert laden ohne JavaScript"],
     ["How do I load images only when the user scrolls to them?", "Lazy loading images in HTML", "Load images later without JavaScript"],
     [H("""
        <img src="⟦galerie/foto-12|gallery/photo-12⟧.jpg" alt="⟦Sonnenblumenfeld im Sommer|Sunflower field in summer⟧" width="600" height="400" loading="lazy">
        """)],
     "Mit `loading=\"lazy\"` lädt der Browser das Bild erst kurz bevor es sichtbar wird. Bilder ganz oben auf der "
     "Seite solltest du nicht lazy laden, sonst erscheinen sie später.",
     "With `loading=\"lazy\"` the browser only loads the image shortly before it becomes visible. Do not lazy-load "
     "images at the very top of the page, or they will appear later.")

_add("html_canvas_markup", "html",
     ["Wie lege ich eine Zeichenfläche mit canvas an?", "Wofür ist das canvas-Element in HTML?", "HTML canvas mit fester Größe einfügen"],
     ["How do I add a drawing surface with canvas?", "What is the canvas element for in HTML?", "Add an HTML canvas with a fixed size"],
     [H("""
        <canvas id="drawing" width="400" height="200">
          ⟦Dein Browser unterstützt kein Canvas.|Your browser does not support canvas.⟧
        </canvas>
        """)],
     "`<canvas>` ist eine leere Fläche, auf die du per JavaScript zeichnest. `width` und `height` legen die "
     "Auflösung in Pixeln fest, der Text dazwischen erscheint nur ohne Canvas-Unterstützung.",
     "`<canvas>` is an empty surface you draw on with JavaScript. `width` and `height` set its resolution in pixels, "
     "and the text inside only appears without canvas support.")

_add("html_address", "html",
     ["Wie zeichne ich Kontaktdaten in HTML aus?", "Wofür ist das address-Element?", "Adresse und E-Mail semantisch in HTML"],
     ["How do I mark up contact details in HTML?", "What is the address element for?", "Address and email in semantic HTML"],
     [H("""
        <address>
          ⟦Beispiel GmbH|Example Ltd.⟧<br>
          ⟦Musterstraße 1, 12345 Musterstadt|1 Example Street, Springfield⟧<br>
          <a href="mailto:info@example.com">info@example.com</a>
        </address>
        """)],
     "`<address>` enthält Kontaktangaben zum Betreiber der Seite oder zum Autor eines Artikels. Der Browser zeigt den "
     "Inhalt standardmäßig kursiv an.",
     "`<address>` holds contact details for the site owner or the author of an article. Browsers display it in italics "
     "by default.")


# ============================================================================ CSS
_add("css_button_blue", "css",
     ["Erstelle einen Button mit blauem Hintergrund und runden Ecken.", "Wie style ich einen blauen Button mit abgerundeten Ecken in CSS?",
      "CSS für einen blauen Knopf mit runden Ecken", "Mach mir einen schönen blauen Button mit border-radius."],
     ["Create a button with a blue background and rounded corners.", "How do I style a blue button with rounded corners in CSS?",
      "CSS for a blue button with rounded corners", "Make me a nice blue button with border-radius."],
     [H("""
        <button class="btn" type="button">⟦Klick mich|Click me⟧</button>
        """),
      C("""
        .btn {
          background-color: #2563eb;
          color: #fff;
          border: none;
          border-radius: 8px;
          padding: 0.6rem 1.2rem;
          font-size: 1rem;
          cursor: pointer;
          transition: background-color 0.2s ease;
        }

        .btn:hover {
          background-color: #1d4ed8;
        }

        .btn:focus-visible {
          outline: 3px solid #1d4ed8;
          outline-offset: 2px;
        }
        """)],
     "`border-radius` rundet die Ecken ab, `padding` gibt dem Text Luft. Beim Überfahren mit der Maus wird der Button "
     "dank `transition` sanft dunkler, und `:focus-visible` zeigt bei Tastaturbedienung einen deutlichen Rahmen.",
     "`border-radius` rounds the corners, and `padding` gives the text some room. On hover the button turns darker "
     "smoothly thanks to `transition`, and `:focus-visible` shows a clear outline for keyboard users.",
     follow=(["Und wie mache ich den Button ganz rund wie eine Pille?", "Wie bekomme ich komplett runde Enden?"],
             "Setze einen sehr großen Radius:\n\n```css\n.btn {\n  border-radius: 999px;\n}\n```\n\n"
             "Der Browser begrenzt den Radius auf die halbe Höhe, deshalb werden die Enden vollständig rund.",
             ["And how do I make the button fully round like a pill?", "How do I get completely round ends?"],
             "Use a very large radius:\n\n```css\n.btn {\n  border-radius: 999px;\n}\n```\n\n"
             "The browser caps the radius at half the height, so the ends become fully round."))

_add("css_center", "css",
     ["Wie zentriere ich ein Element horizontal und vertikal?", "Element mit CSS in der Mitte zentrieren", "Wie bekomme ich ein div genau in die Mitte der Seite?",
      "Element zentrieren mit Flexbox und Grid"],
     ["How do I center an element horizontally and vertically?", "Center an element in the middle with CSS", "How do I put a div exactly in the middle of the page?",
      "Center an element with Flexbox and Grid"],
     [C("""
        .container {
          display: flex;
          justify-content: center;
          align-items: center;
          min-height: 100vh;
        }
        """, "⟦Mit Flexbox|With Flexbox⟧"),
      C("""
        .container {
          display: grid;
          place-items: center;
          min-height: 100vh;
        }
        """, "⟦Mit Grid|With Grid⟧")],
     "Beide Regeln gehören an das Elternelement, das Kind wird dann waagerecht und senkrecht zentriert. "
     "`min-height: 100vh` macht den Container so hoch wie das Fenster, sonst gibt es senkrecht keinen Platz zum "
     "Zentrieren.",
     "Both rules go on the parent element, and the child is then centered horizontally and vertically. "
     "`min-height: 100vh` makes the container as tall as the window, otherwise there is no vertical room to center in.",
     follow=(["Und wenn ich nur horizontal zentrieren will?", "Wie zentriere ich nur waagerecht?"],
             "Für einen Block mit fester Breite reicht `margin-inline: auto`:\n\n```css\n.box {\n  max-width: 40rem;\n"
             "  margin-inline: auto;\n}\n```\n\nText innerhalb eines Elements zentrierst du dagegen mit "
             "`text-align: center`.",
             ["And if I only want to center horizontally?", "How do I center only horizontally?"],
             "For a block with a limited width, `margin-inline: auto` is enough:\n\n```css\n.box {\n  max-width: 40rem;\n"
             "  margin-inline: auto;\n}\n```\n\nTo center text inside an element, use `text-align: center` instead."))

_add("css_center_text", "css",
     ["Wie zentriere ich Text in CSS?", "Überschrift mittig ausrichten", "Text in der Mitte eines Elements ausrichten"],
     ["How do I center text in CSS?", "Center a heading", "Align text in the middle of an element"],
     [C("""
        h1 {
          text-align: center;
        }
        """)],
     "`text-align: center` richtet den Text innerhalb seines Elements mittig aus. Es wirkt auf Inline-Inhalte, nicht "
     "auf das Element selbst.",
     "`text-align: center` centers the text inside its element. It affects inline content, not the element itself.")

_add("css_center_block", "css",
     ["Wie zentriere ich einen Block mit fester Breite horizontal?", "Inhaltsbereich mit maximaler Breite mittig setzen", "margin auto zum Zentrieren verwenden"],
     ["How do I center a fixed-width block horizontally?", "Center a content area with a maximum width", "Use margin auto to center"],
     [C("""
        .content {
          max-width: 60rem;
          margin-inline: auto;
          padding-inline: 1rem;
        }
        """)],
     "`margin-inline: auto` verteilt den freien Platz links und rechts gleichmäßig, das funktioniert aber nur mit "
     "begrenzter Breite. `padding-inline` sorgt auf schmalen Bildschirmen für Abstand zum Rand.",
     "`margin-inline: auto` splits the free space evenly on the left and right, but it only works with a limited "
     "width. `padding-inline` keeps some distance from the edge on narrow screens.")

_add("css_variables", "css",
     ["Wie benutze ich CSS-Variablen?", "Custom Properties in CSS definieren und verwenden", "Farben zentral als Variablen in CSS festlegen",
      "Was sind CSS-Variablen und wie funktionieren sie?"],
     ["How do I use CSS variables?", "Define and use custom properties in CSS", "Store colors centrally as variables in CSS",
      "What are CSS variables and how do they work?"],
     [C("""
        :root {
          --color-primary: #2563eb;
          --color-text: #1f2937;
          --radius: 8px;
          --space: 1rem;
        }

        body {
          color: var(--color-text);
        }

        .button {
          background-color: var(--color-primary);
          border-radius: var(--radius);
          padding: calc(var(--space) / 2) var(--space);
        }

        .card {
          border: 2px solid var(--color-accent, var(--color-primary));
        }
        """)],
     "Variablen beginnen mit `--` und werden mit `var()` gelesen, in `:root` gelten sie für die ganze Seite. Der "
     "zweite Wert in `var()` ist ein Rückfallwert, falls die Variable nicht gesetzt ist.",
     "Variables start with `--` and are read with `var()`, and when defined on `:root` they apply to the whole page. "
     "The second value inside `var()` is a fallback in case the variable is not set.")

_add("css_dark_mode", "css",
     ["Wie mache ich einen Dark Mode mit CSS-Variablen?", "Dunkles Design automatisch nach Systemeinstellung mit prefers-color-scheme",
      "Dark Mode nur mit CSS umsetzen", "Wie passe ich die Farben an, wenn der Nutzer den dunklen Modus eingeschaltet hat?"],
     ["How do I build a dark mode with CSS variables?", "Dark theme based on system settings with prefers-color-scheme",
      "Dark mode with CSS only", "How do I change colors when the user has dark mode turned on?"],
     [C("""
        :root {
          color-scheme: light dark;
          --bg: #ffffff;
          --text: #1f2937;
          --link: #1d4ed8;
        }

        @media (prefers-color-scheme: dark) {
          :root {
            --bg: #111827;
            --text: #e5e7eb;
            --link: #93c5fd;
          }
        }

        body {
          background-color: var(--bg);
          color: var(--text);
        }

        a {
          color: var(--link);
        }
        """)],
     "Die Farben stehen als Variablen in `:root`, und die Media Query `prefers-color-scheme: dark` überschreibt sie, "
     "wenn das System auf dunkel steht. `color-scheme` sorgt dafür, dass auch Formularfelder und Scrollleisten "
     "passend dunkel dargestellt werden.",
     "The colors live in variables on `:root`, and the `prefers-color-scheme: dark` media query overrides them when "
     "the system is set to dark. `color-scheme` makes form controls and scrollbars switch to dark styling as well.",
     follow=(["Kann man den Dark Mode auch per Button umschalten?", "Wie schalte ich das manuell um?"],
             "Ja. Lege für beide Modi eine Klasse mit eigenem `color-scheme` an und schalte per JavaScript um, "
             "ausgehend vom gerade sichtbaren Modus:\n\n"
             "```css\n:root.dark {\n  color-scheme: dark;\n  --bg: #111827;\n  --text: #e5e7eb;\n  --link: #93c5fd;\n}\n\n"
             ":root.light {\n  color-scheme: light;\n  --bg: #ffffff;\n  --text: #1f2937;\n  --link: #1d4ed8;\n}\n```\n\n"
             "```javascript\nconst root = document.documentElement;\nconst button = document.querySelector(\"#theme-toggle\");\n"
             "button.addEventListener(\"click\", () => {\n  const isDark = root.classList.contains(\"dark\") ||\n"
             "    (!root.classList.contains(\"light\") && matchMedia(\"(prefers-color-scheme: dark)\").matches);\n"
             "  root.classList.toggle(\"dark\", !isDark);\n  root.classList.toggle(\"light\", isDark);\n});\n```\n\n"
             "`:root.dark` und `:root.light` sind spezifischer als `:root` in der Media Query und gewinnen deshalb "
             "immer, so klappt das Umschalten in beide Richtungen. Der Button braucht dafür die `id` `theme-toggle`.",
             ["Can I also toggle dark mode with a button?", "How do I switch it manually?"],
             "Yes. Add a class with its own `color-scheme` for each mode and switch with JavaScript, starting from "
             "the mode that is currently visible:\n\n"
             "```css\n:root.dark {\n  color-scheme: dark;\n  --bg: #111827;\n  --text: #e5e7eb;\n  --link: #93c5fd;\n}\n\n"
             ":root.light {\n  color-scheme: light;\n  --bg: #ffffff;\n  --text: #1f2937;\n  --link: #1d4ed8;\n}\n```\n\n"
             "```javascript\nconst root = document.documentElement;\nconst button = document.querySelector(\"#theme-toggle\");\n"
             "button.addEventListener(\"click\", () => {\n  const isDark = root.classList.contains(\"dark\") ||\n"
             "    (!root.classList.contains(\"light\") && matchMedia(\"(prefers-color-scheme: dark)\").matches);\n"
             "  root.classList.toggle(\"dark\", !isDark);\n  root.classList.toggle(\"light\", isDark);\n});\n```\n\n"
             "`:root.dark` and `:root.light` are more specific than `:root` in the media query, so they always win "
             "and switching works in both directions. The button needs the `id` `theme-toggle` for this."))

_add("css_media_query", "css",
     ["Wie schreibe ich eine Media Query für Smartphones und Desktop?", "Responsive CSS mit Media Queries", "Wie ändere ich das Layout ab einer bestimmten Bildschirmbreite?",
      "Mobile-first Media Query Beispiel"],
     ["How do I write a media query for phones and desktop?", "Responsive CSS with media queries", "How do I change the layout from a certain screen width?",
      "Mobile-first media query example"],
     [C("""
        .layout {
          display: grid;
          grid-template-columns: 1fr;
          gap: 1rem;
        }

        @media (min-width: 768px) {
          .layout {
            grid-template-columns: 2fr 1fr;
          }
        }

        @media (min-width: 1200px) {
          .layout {
            grid-template-columns: 1fr 3fr 1fr;
          }
        }
        """)],
     "Mobile first: Die Grundregel gilt für kleine Bildschirme, und jede `min-width`-Query ergänzt ab der genannten "
     "Breite. So bekommt das Handy eine Spalte, das Tablet zwei und ein großer Bildschirm drei.",
     "Mobile first: the base rule applies to small screens, and each `min-width` query adds to it from that width "
     "upward. That gives phones one column, tablets two and large screens three.")

_add("css_responsive_grid", "css",
     ["Wie baue ich ein responsives Layout, das sich automatisch an die Bildschirmbreite anpasst?", "Responsive Kartenraster mit CSS Grid ohne Media Queries",
      "Grid mit auto-fit und minmax", "Wie ordne ich Karten so an, dass auf dem Handy eine und am Desktop mehrere nebeneinander stehen?"],
     ["How do I build a responsive layout that adapts to the screen width automatically?", "Responsive card grid with CSS Grid and no media queries",
      "Grid with auto-fit and minmax", "How do I arrange cards so phones show one and desktops show several side by side?"],
     [C("""
        .grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
          gap: 1.5rem;
        }
        """)],
     "`auto-fit` legt so viele Spalten an, wie mit mindestens 250 Pixeln Breite hineinpassen, und `1fr` verteilt den "
     "Rest gleichmäßig. Auf dem Handy entsteht so eine Spalte, auf breiten Bildschirmen entstehen mehrere, ganz ohne "
     "Media Query.",
     "`auto-fit` creates as many columns as fit with at least 250 pixels each, and `1fr` shares the remaining space "
     "evenly. Phones get one column and wide screens get several, without any media query.")

_add("css_flex_row", "css",
     ["Wie ordne ich Elemente mit Flexbox nebeneinander an?", "Divs nebeneinander statt untereinander", "Flexbox mit Abstand zwischen den Elementen"],
     ["How do I place elements side by side with Flexbox?", "Divs next to each other instead of stacked", "Flexbox with spacing between the items"],
     [C("""
        .row {
          display: flex;
          gap: 1rem;
          align-items: center;
        }
        """)],
     "`display: flex` stellt die direkten Kinder in eine Reihe, `gap` setzt den Abstand zwischen ihnen. "
     "`align-items: center` richtet sie senkrecht mittig aus.",
     "`display: flex` puts the direct children in a row, and `gap` sets the space between them. `align-items: "
     "center` aligns them vertically in the middle.")

_add("css_flex_space_between", "css",
     ["Wie setze ich ein Logo links und das Menü rechts in eine Zeile?", "Flexbox: Elemente an den Rand verteilen mit space-between", "Header mit Logo links und Links rechts in CSS"],
     ["How do I put a logo on the left and the menu on the right in one row?", "Flexbox: push items to the edges with space-between", "Header with logo left and links right in CSS"],
     [C("""
        .header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 1rem 2rem;
        }
        """)],
     "`justify-content: space-between` schiebt das erste Kind an den linken und das letzte an den rechten Rand. Bei "
     "mehr als zwei Kindern wird der Platz gleichmäßig dazwischen verteilt.",
     "`justify-content: space-between` pushes the first child to the left edge and the last one to the right edge. "
     "With more than two children, the space is shared evenly between them.")

_add("css_flex_wrap", "css",
     ["Wie lasse ich Flex-Elemente in die nächste Zeile umbrechen?", "Flexbox Umbruch mit flex-wrap", "Elemente sollen bei wenig Platz in eine neue Reihe rutschen"],
     ["How do I let flex items wrap to the next line?", "Flexbox wrapping with flex-wrap", "Items should move to a new row when space runs out"],
     [C("""
        .tags {
          display: flex;
          flex-wrap: wrap;
          gap: 0.5rem;
        }

        .tags > * {
          flex: 0 0 auto;
        }
        """)],
     "Ohne `flex-wrap: wrap` quetscht Flexbox alle Kinder in eine Zeile. Mit Umbruch rutschen sie in die nächste "
     "Zeile, sobald der Platz nicht mehr reicht, und `gap` gilt dann auch zwischen den Zeilen.",
     "Without `flex-wrap: wrap`, Flexbox squeezes all children into one line. With wrapping they move to the next "
     "line once space runs out, and `gap` then also applies between the lines.")

_add("css_flex_column", "css",
     ["Wie ordne ich Elemente mit Flexbox untereinander an?", "Flexbox in Spaltenrichtung mit flex-direction column", "Flex-Elemente untereinander statt nebeneinander anordnen"],
     ["How do I stack elements vertically with Flexbox?", "Flexbox in column direction with flex-direction column", "Make a flex container vertical"],
     [C("""
        .stack {
          display: flex;
          flex-direction: column;
          gap: 0.75rem;
        }
        """)],
     "`flex-direction: column` dreht die Hauptachse, die Kinder stehen dann untereinander. Dadurch wirkt "
     "`justify-content` senkrecht und `align-items` waagerecht.",
     "`flex-direction: column` turns the main axis, so the children are stacked. As a result, `justify-content` "
     "works vertically and `align-items` horizontally.")

_add("css_flex_grow", "css",
     ["Wie füllt ein Flex-Element den restlichen Platz aus?", "Suchfeld soll die restliche Breite einnehmen", "Was bedeutet flex: 1?"],
     ["How does a flex item fill the remaining space?", "Search field should take the remaining width", "What does flex: 1 mean?"],
     [H("""
        <form class="search">
          <input type="search" name="q" aria-label="⟦Suche|Search⟧">
          <button type="submit">⟦Suchen|Search⟧</button>
        </form>
        """),
      C("""
        .search {
          display: flex;
          gap: 0.5rem;
        }

        .search input {
          flex: 1;
          min-width: 0;
        }
        """)],
     "`flex: 1` lässt das Eingabefeld wachsen, bis es den freien Platz neben dem Button füllt. `min-width: 0` "
     "erlaubt ihm, bei wenig Platz auch schmaler als seine Standardbreite zu werden.",
     "`flex: 1` lets the input grow until it fills the free space next to the button. `min-width: 0` allows it to "
     "shrink below its default width when space is tight.")

_add("css_grid_columns", "css",
     ["Wie mache ich ein Raster mit drei gleich breiten Spalten?", "CSS Grid mit 3 Spalten", "Drei Spalten nebeneinander mit grid-template-columns"],
     ["How do I make a grid with three equal columns?", "CSS Grid with 3 columns", "Three columns side by side with grid-template-columns"],
     [C("""
        .grid {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 1rem;
        }
        """)],
     "`repeat(3, 1fr)` erzeugt drei Spalten, die sich den Platz gleichmäßig teilen. Weitere Kinder füllen "
     "automatisch die nächste Zeile.",
     "`repeat(3, 1fr)` creates three columns that share the space evenly. Additional children automatically fill "
     "the next row.")

_add("css_grid_areas", "css",
     ["Wie baue ich ein Seitenlayout mit grid-template-areas?", "Layout mit Header, Seitenleiste, Inhalt und Footer in CSS Grid", "Benannte Grid-Bereiche in CSS"],
     ["How do I build a page layout with grid-template-areas?", "Layout with header, sidebar, content and footer in CSS Grid", "Named grid areas in CSS"],
     [C("""
        .page {
          display: grid;
          grid-template-areas:
            "header header"
            "sidebar main"
            "footer footer";
          grid-template-columns: 220px 1fr;
          grid-template-rows: auto 1fr auto;
          min-height: 100vh;
        }

        .page > header { grid-area: header; }
        .page > aside { grid-area: sidebar; }
        .page > main { grid-area: main; }
        .page > footer { grid-area: footer; }

        @media (max-width: 700px) {
          .page {
            grid-template-areas: "header" "main" "sidebar" "footer";
            grid-template-columns: 1fr;
          }
        }
        """)],
     "Jede Zeichenkette in `grid-template-areas` ist eine Zeile, die Namen legen fest, welcher Bereich wo liegt. Auf "
     "schmalen Bildschirmen ordnet die Media Query alles in einer Spalte an, ohne das HTML zu ändern.",
     "Each string in `grid-template-areas` is one row, and the names decide where each area goes. On narrow screens "
     "the media query arranges everything in one column without changing the HTML.")

_add("css_sticky_footer", "css",
     ["Wie bleibt der Footer immer unten, auch wenn die Seite wenig Inhalt hat?", "Sticky Footer mit CSS", "Footer am unteren Rand halten"],
     ["How do I keep the footer at the bottom even when the page has little content?", "Sticky footer with CSS", "Keep the footer at the bottom edge"],
     [C("""
        body {
          margin: 0;
          min-height: 100vh;
          display: flex;
          flex-direction: column;
        }

        main {
          flex: 1;
        }
        """)],
     "Der `body` ist mindestens so hoch wie das Fenster, und `main` wächst mit `flex: 1` in den freien Platz. Dadurch "
     "wird der Footer nach unten geschoben und rutscht bei langem Inhalt ganz normal mit.",
     "The `body` is at least as tall as the window, and `main` grows into the free space with `flex: 1`. That pushes "
     "the footer to the bottom, and with long content it simply moves down as usual.")


_add("css_navbar", "css",
     ["Wie erstelle ich eine horizontale Navigationsleiste mit CSS?", "Navigationsleiste mit Flexbox stylen", "Menü nebeneinander statt als Liste untereinander",
      "Baue eine Navigationsleiste mit HTML und CSS."],
     ["How do I create a horizontal navigation bar with CSS?", "Style a navigation bar with Flexbox", "Menu items side by side instead of a stacked list",
      "Build a navigation bar with HTML and CSS."],
     [H("""
        <nav class="navbar" aria-label="⟦Hauptmenü|Main menu⟧">
          <a class="logo" href="/">⟦Mein Shop|My Shop⟧</a>
          <ul>
            <li><a href="/" aria-current="page">⟦Start|Home⟧</a></li>
            <li><a href="/⟦produkte|products⟧">⟦Produkte|Products⟧</a></li>
            <li><a href="/⟦kontakt|contact⟧">⟦Kontakt|Contact⟧</a></li>
          </ul>
        </nav>
        """),
      C("""
        .navbar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 1rem;
          padding: 0.75rem 1.5rem;
          background-color: #1f2937;
        }

        .navbar ul {
          display: flex;
          gap: 1.5rem;
          margin: 0;
          padding: 0;
          list-style: none;
        }

        .navbar a {
          color: #f9fafb;
          text-decoration: none;
        }

        .navbar a:hover,
        .navbar a[aria-current="page"] {
          text-decoration: underline;
        }
        """)],
     "Flexbox stellt Logo und Liste nebeneinander, `space-between` schiebt sie an die Ränder. `list-style: none` "
     "entfernt die Aufzählungspunkte, und `flex-wrap` lässt das Menü auf schmalen Bildschirmen umbrechen.",
     "Flexbox puts the logo and the list side by side, and `space-between` pushes them to the edges. `list-style: "
     "none` removes the bullets, and `flex-wrap` lets the menu wrap on narrow screens.")

_add("css_transition", "css",
     ["Wie mache ich einen weichen Übergang beim Hover?", "CSS-Transition für Farbe und Größe", "Animation beim Überfahren mit der Maus ohne JavaScript",
      "Wie funktioniert transition in CSS?"],
     ["How do I make a smooth transition on hover?", "CSS transition for color and size", "Animate on mouse hover without JavaScript",
      "How does transition work in CSS?"],
     [C("""
        .card {
          background-color: #ffffff;
          transition: background-color 0.3s ease, transform 0.3s ease, box-shadow 0.3s ease;
        }

        .card:hover {
          background-color: #eff6ff;
          transform: scale(1.03);
          box-shadow: 0 8px 20px rgb(0 0 0 / 0.15);
        }
        """)],
     "`transition` nennt die Eigenschaften, ihre Dauer und die Beschleunigungskurve. Ändert sich ein Wert, etwa beim "
     "`:hover`, animiert der Browser den Wechsel, und `transform` lässt sich dabei besonders flüssig animieren.",
     "`transition` lists the properties, their duration and the easing curve. When a value changes, such as on "
     "`:hover`, the browser animates the change, and `transform` animates especially smoothly.")

_add("css_keyframes", "css",
     ["Wie erstelle ich eine Animation mit @keyframes?", "Element mit CSS einblenden lassen", "Fade-in-Animation mit CSS bauen",
      "CSS-Animation, die beim Laden abläuft"],
     ["How do I create an animation with @keyframes?", "Fade an element in with CSS", "Fade-in animation in CSS",
      "CSS animation that runs on page load"],
     [C("""
        @keyframes fade-in {
          from {
            opacity: 0;
            transform: translateY(10px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        .fade-in {
          animation: fade-in 0.6s ease-out both;
        }
        """)],
     "`@keyframes` beschreibt die Zustände der Animation, `animation` verknüpft sie mit Name, Dauer und Kurve. Der "
     "Wert `both` hält das Element vor dem Start unsichtbar und am Ende im Endzustand.",
     "`@keyframes` describes the states of the animation, and `animation` applies it with a name, duration and "
     "easing. The `both` value keeps the element invisible before the start and in its final state at the end.")

_add("css_spinner", "css",
     ["Wie baue ich einen Lade-Spinner nur mit CSS?", "Drehender Ladekreis in CSS", "Loading-Animation ohne Bilder"],
     ["How do I build a loading spinner with CSS only?", "Spinning loading circle in CSS", "Loading animation without images"],
     [H("""
        <div class="spinner" role="status">
          <span class="visually-hidden">⟦Wird geladen …|Loading …⟧</span>
        </div>
        """),
      C("""
        .spinner {
          width: 40px;
          height: 40px;
          border: 4px solid #e5e7eb;
          border-top-color: #2563eb;
          border-radius: 50%;
          animation: spin 0.8s linear infinite;
        }

        @keyframes spin {
          to {
            transform: rotate(360deg);
          }
        }

        .visually-hidden {
          position: absolute;
          width: 1px;
          height: 1px;
          padding: 0;
          margin: -1px;
          overflow: hidden;
          clip-path: inset(50%);
          white-space: nowrap;
          border: 0;
        }
        """)],
     "Ein runder Rahmen mit einer andersfarbigen Oberkante dreht sich endlos um sich selbst. `role=\"status\"` mit "
     "dem versteckten Text lässt Screenreader ansagen, dass etwas lädt; `.visually-hidden` blendet den Text nur "
     "optisch aus.",
     "A round border with a differently colored top edge spins endlessly. `role=\"status\"` with the hidden text "
     "lets screen readers announce that something is loading; `.visually-hidden` only hides the text visually.")

_add("css_card", "css",
     ["Wie style ich eine Karte mit Schatten und runden Ecken?", "CSS für eine Card-Komponente", "Box mit Schatten, Rahmen und Innenabstand"],
     ["How do I style a card with a shadow and rounded corners?", "CSS for a card component", "Box with a shadow, border and padding"],
     [C("""
        .card {
          max-width: 22rem;
          padding: 1.5rem;
          background-color: #ffffff;
          border: 1px solid #e5e7eb;
          border-radius: 12px;
          box-shadow: 0 4px 12px rgb(0 0 0 / 0.08);
        }

        .card img {
          display: block;
          width: 100%;
          height: auto;
          border-radius: 8px;
        }
        """)],
     "`box-shadow` nimmt horizontalen und vertikalen Versatz, Unschärfe und Farbe, hier ein dezentes, halbtransparentes "
     "Schwarz. Das Bild passt sich mit `width: 100%` der Kartenbreite an.",
     "`box-shadow` takes a horizontal and vertical offset, a blur and a color, here a subtle semi-transparent black. "
     "The image fits the card width with `width: 100%`.")

_add("css_gradient", "css",
     ["Wie mache ich einen Farbverlauf als Hintergrund?", "CSS linear-gradient Beispiel", "Hintergrund mit Verlauf von Blau nach Lila"],
     ["How do I make a gradient background?", "CSS linear-gradient example", "Background with a gradient from blue to purple"],
     [C("""
        .hero {
          background: linear-gradient(135deg, #2563eb, #7c3aed);
          color: #ffffff;
        }

        .badge {
          background: radial-gradient(circle, #fde68a, #f59e0b);
        }
        """)],
     "`linear-gradient` verläuft in der angegebenen Richtung, hier 135 Grad, also diagonal von oben links nach unten "
     "rechts. `radial-gradient` verläuft kreisförmig von der Mitte nach außen.",
     "`linear-gradient` runs in the given direction, here 135 degrees, which is diagonal from top left to bottom "
     "right. `radial-gradient` runs in a circle from the center outward.")

_add("css_reset", "css",
     ["Wie sieht ein einfacher CSS-Reset aus?", "Was ist box-sizing border-box und warum sollte ich es benutzen?", "Grundlegende CSS-Einstellungen für ein neues Projekt"],
     ["What does a simple CSS reset look like?", "What is box-sizing border-box and why should I use it?", "Basic CSS settings for a new project"],
     [C("""
        *,
        *::before,
        *::after {
          box-sizing: border-box;
        }

        body {
          margin: 0;
          line-height: 1.5;
          font-family: system-ui, sans-serif;
        }

        img,
        video {
          display: block;
          max-width: 100%;
          height: auto;
        }

        button,
        input,
        textarea,
        select {
          font: inherit;
        }
        """)],
     "Mit `box-sizing: border-box` zählen Innenabstand und Rahmen zur angegebenen Breite, das macht Größen "
     "berechenbar. Die übrigen Regeln entfernen den Standardrand, verhindern zu breite Bilder und geben "
     "Formularfeldern dieselbe Schrift wie dem Text.",
     "With `box-sizing: border-box`, padding and border are included in the given width, which makes sizes "
     "predictable. The other rules remove the default margin, stop images from overflowing and give form controls the "
     "same font as the text.")

_add("css_font", "css",
     ["Wie ändere ich die Schriftart in CSS?", "Schriftart für die ganze Seite festlegen", "font-family mit Ausweichschriften"],
     ["How do I change the font in CSS?", "Set the font for the whole page", "font-family with fallback fonts"],
     [C("""
        body {
          font-family: "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
          font-size: 1rem;
          line-height: 1.6;
        }

        h1,
        h2 {
          font-family: Georgia, "Times New Roman", serif;
          font-weight: 700;
        }
        """)],
     "Der Browser nimmt die erste Schrift der Liste, die installiert ist, und am Ende steht immer eine generische "
     "Familie wie `sans-serif`. Namen mit Leerzeichen setzt du in Anführungszeichen.",
     "The browser uses the first font in the list that is installed, and the list always ends with a generic family "
     "such as `sans-serif`. Put names that contain spaces in quotes.")

_add("css_font_face", "css",
     ["Wie binde ich eine eigene Schriftart mit @font-face ein?", "Eigene Webfont ohne Google Fonts einbinden", "Lokale Schriftdatei in CSS verwenden"],
     ["How do I add a custom font with @font-face?", "Use a custom web font without Google Fonts", "Use a local font file in CSS"],
     [C("""
        @font-face {
          font-family: "Inter";
          src: url("fonts/inter.woff2") format("woff2");
          font-weight: 400;
          font-style: normal;
          font-display: swap;
        }

        body {
          font-family: "Inter", system-ui, sans-serif;
        }
        """)],
     "`@font-face` gibt der Schriftdatei einen Namen, den du danach in `font-family` verwendest. WOFF2 ist das "
     "am stärksten komprimierte Webfont-Format, und `font-display: swap` zeigt den Text sofort in einer Ersatzschrift, bis die Datei "
     "geladen ist.",
     "`@font-face` gives the font file a name that you then use in `font-family`. WOFF2 is the best-compressed "
     "web font format, and `font-display: swap` shows the text in a fallback font right away until the file has loaded.")

_add("css_fluid_type", "css",
     ["Wie passe ich die Schriftgröße fließend an die Bildschirmbreite an?", "Responsive Schriftgröße mit clamp", "Überschrift soll auf dem Handy kleiner und am Desktop größer sein"],
     ["How do I scale font size smoothly with the screen width?", "Responsive font size with clamp", "Heading should be smaller on phones and larger on desktop"],
     [C("""
        h1 {
          font-size: clamp(1.75rem, 1rem + 3vw, 3rem);
        }
        """)],
     "`clamp(min, bevorzugt, max)` wächst mit der Fensterbreite, bleibt aber zwischen 1,75rem und 3rem. Der "
     "`rem`-Anteil im Mittelwert sorgt dafür, dass Zoomen weiterhin funktioniert.",
     "`clamp(min, preferred, max)` grows with the window width but stays between 1.75rem and 3rem. The `rem` part in "
     "the middle value keeps browser zoom working.")

_add("css_units", "css",
     ["Was ist der Unterschied zwischen px, em und rem?", "Welche CSS-Einheit soll ich für Schriftgrößen nehmen?", "rem und em in CSS erklärt"],
     ["What is the difference between px, em and rem?", "Which CSS unit should I use for font sizes?", "rem and em in CSS explained"],
     [C("""
        html {
          font-size: 100%;
        }

        p {
          font-size: 1rem;
        }

        .small {
          font-size: 0.875rem;
        }

        .button {
          font-size: 1.125rem;
          padding: 0.5em 1em;
        }

        .divider {
          border-top: 1px solid #d1d5db;
        }
        """)],
     "`rem` bezieht sich auf die Schriftgröße des `<html>`-Elements, meist 16 Pixel, und respektiert die "
     "Browsereinstellung des Nutzers. `em` bezieht sich auf die Schriftgröße des Elements selbst, ideal für "
     "Abstände, die mitwachsen sollen, und `px` passt für feste Details wie dünne Linien.",
     "`rem` is relative to the font size of the `<html>` element, usually 16 pixels, and respects the user's browser "
     "setting. `em` is relative to the element's own font size, which suits spacing that should scale with it, and "
     "`px` fits fixed details such as thin lines.")

_add("css_links", "css",
     ["Wie style ich Links mit Hover-Effekt?", "Linkfarbe und Unterstreichung in CSS ändern", "CSS für a:hover und a:focus-visible"],
     ["How do I style links with a hover effect?", "Change link color and underline in CSS", "CSS for a:hover and a:focus-visible"],
     [C("""
        a {
          color: #1d4ed8;
          text-decoration: underline;
          text-underline-offset: 3px;
        }

        a:hover {
          color: #1e40af;
          text-decoration-thickness: 2px;
        }

        a:focus-visible {
          outline: 2px solid currentColor;
          outline-offset: 2px;
        }
        """)],
     "`:hover` gilt beim Überfahren mit der Maus, `:focus-visible` bei Tastaturbedienung. Lass die Unterstreichung "
     "im Fließtext stehen, damit Links auch ohne Farbunterscheidung erkennbar bleiben.",
     "`:hover` applies when the mouse is over the link and `:focus-visible` when it is reached by keyboard. Keep the "
     "underline in body text so links stay recognizable even without color.")

_add("css_hide", "css",
     ["Wie blende ich ein Element mit CSS aus?", "Was ist der Unterschied zwischen display none und visibility hidden?", "Element nur für Screenreader sichtbar machen"],
     ["How do I hide an element with CSS?", "What is the difference between display none and visibility hidden?", "Make an element visible to screen readers only"],
     [C("""
        .hidden {
          display: none;
        }

        .invisible {
          visibility: hidden;
        }

        .visually-hidden {
          position: absolute;
          width: 1px;
          height: 1px;
          padding: 0;
          margin: -1px;
          overflow: hidden;
          clip-path: inset(50%);
          white-space: nowrap;
          border: 0;
        }
        """)],
     "`display: none` entfernt das Element komplett aus dem Layout und auch für Screenreader. `visibility: hidden` "
     "macht es unsichtbar, aber der Platz bleibt frei, und `.visually-hidden` versteckt es nur optisch, sodass "
     "Screenreader es weiterhin vorlesen.",
     "`display: none` removes the element from the layout entirely, including for screen readers. `visibility: "
     "hidden` makes it invisible but keeps its space, and `.visually-hidden` only hides it visually so screen readers "
     "still read it.")

_add("css_position_badge", "css",
     ["Wie positioniere ich ein Element absolut in der Ecke eines anderen?", "Badge oben rechts auf einer Karte platzieren", "position relative und absolute zusammen verwenden"],
     ["How do I position an element absolutely in the corner of another?", "Place a badge in the top right of a card", "Use position relative and absolute together"],
     [H("""
        <div class="product">
          <span class="badge">⟦Neu|New⟧</span>
          <img src="⟦schuh|shoe⟧.jpg" alt="⟦Roter Laufschuh|Red running shoe⟧" width="300" height="200">
        </div>
        """),
      C("""
        .product {
          position: relative;
        }

        .badge {
          position: absolute;
          top: 0.5rem;
          right: 0.5rem;
          padding: 0.2rem 0.6rem;
          background-color: #dc2626;
          color: #ffffff;
          border-radius: 999px;
          font-size: 0.8rem;
        }
        """)],
     "Ein absolut positioniertes Element richtet sich nach dem nächsten positionierten Vorfahren, hier `.product` mit "
     "`position: relative`. `top` und "
     "`right` geben den Abstand zu dessen oberer rechter Ecke an.",
     "An absolutely positioned element is placed relative to its nearest positioned ancestor, here `.product` with "
     "`position: relative`. `top` "
     "and `right` set the distance from that ancestor's top right corner.")

_add("css_sticky_header", "css",
     ["Wie bleibt der Header beim Scrollen oben kleben?", "Sticky Header mit position sticky", "Navigationsleiste oben fixieren beim Scrollen"],
     ["How do I keep the header stuck to the top while scrolling?", "Sticky header with position sticky", "Keep the navigation bar at the top when scrolling"],
     [C("""
        .site-header {
          position: sticky;
          top: 0;
          z-index: 10;
          background-color: #ffffff;
          border-bottom: 1px solid #e5e7eb;
        }
        """)],
     "`position: sticky` mit `top: 0` lässt den Header normal mitscrollen, bis er den oberen Rand erreicht, und hält "
     "ihn dann dort fest. Der Hintergrund verhindert, dass Inhalt durchscheint, und `z-index` legt ihn über den Rest.",
     "`position: sticky` with `top: 0` lets the header scroll normally until it reaches the top edge and then keeps "
     "it there. The background stops content from showing through, and `z-index` puts it above the rest.")

_add("css_fixed_button", "css",
     ["Wie platziere ich einen Button fest unten rechts im Fenster?", "Fixierter Nach-oben-Button mit CSS", "Element mit position fixed in der Ecke halten"],
     ["How do I place a button fixed in the bottom right of the window?", "Fixed back-to-top button with CSS", "Keep an element in the corner with position fixed"],
     [C("""
        .to-top {
          position: fixed;
          right: 1.5rem;
          bottom: 1.5rem;
          padding: 0.75rem 1rem;
          border-radius: 999px;
          box-shadow: 0 4px 12px rgb(0 0 0 / 0.2);
        }
        """)],
     "`position: fixed` bezieht sich auf das Browserfenster, das Element bleibt also beim Scrollen an derselben Stelle. "
     "`right` und `bottom` legen den Abstand zur Fensterecke fest.",
     "`position: fixed` is relative to the browser window, so the element stays in the same place while scrolling. "
     "`right` and `bottom` set the distance from the window corner.")


_add("css_img_responsive", "css",
     ["Wie mache ich Bilder responsive?", "Bild soll nie breiter als sein Container sein", "Bilder automatisch an die Bildschirmgröße anpassen"],
     ["How do I make images responsive?", "An image should never be wider than its container", "Scale images to the screen size automatically"],
     [C("""
        img {
          max-width: 100%;
          height: auto;
        }
        """)],
     "`max-width: 100%` verkleinert das Bild, sobald der Container schmaler ist, vergrößert es aber nie über seine "
     "echte Breite. `height: auto` erhält dabei das Seitenverhältnis.",
     "`max-width: 100%` shrinks the image when the container is narrower but never enlarges it beyond its real width. "
     "`height: auto` keeps the aspect ratio.")

_add("css_object_fit", "css",
     ["Wie bekommen alle Bilder dieselbe Größe, ohne verzerrt zu werden?", "Wofür ist object-fit: cover gut?", "Vorschaubilder gleich groß zuschneiden"],
     ["How do I make all images the same size without distorting them?", "object-fit cover in CSS", "Crop thumbnails to the same size"],
     [C("""
        .thumb {
          width: 100%;
          aspect-ratio: 4 / 3;
          object-fit: cover;
        }
        """)],
     "`aspect-ratio` gibt allen Bildern dasselbe Format, und `object-fit: cover` füllt die Fläche, wobei überstehende "
     "Ränder abgeschnitten werden. Mit `object-fit: contain` wäre stattdessen das ganze Bild sichtbar.",
     "`aspect-ratio` gives all images the same shape, and `object-fit: cover` fills the area while cropping the "
     "overflowing edges. With `object-fit: contain` the whole image would be visible instead.")

_add("css_hero_bg", "css",
     ["Wie setze ich ein Hintergrundbild, das den ganzen Bereich ausfüllt?", "Hero-Bereich mit Hintergrundbild und Text darüber", "background-image cover und center"],
     ["How do I set a background image that fills the whole area?", "Hero section with a background image and text on top", "background-image cover and center"],
     [C("""
        .hero {
          min-height: 60vh;
          display: grid;
          place-items: center;
          color: #ffffff;
          background-image:
            linear-gradient(rgb(0 0 0 / 0.45), rgb(0 0 0 / 0.45)),
            url("⟦bilder/strand|images/beach⟧.jpg");
          background-size: cover;
          background-position: center;
        }
        """)],
     "`background-size: cover` skaliert das Bild so, dass es die Fläche vollständig bedeckt, `center` hält den "
     "wichtigsten Teil in der Mitte. Der halbtransparente Verlauf darüber dunkelt das Bild ab, damit der weiße Text "
     "gut lesbar ist.",
     "`background-size: cover` scales the image so it covers the whole area, and `center` keeps the most important "
     "part in the middle. The semi-transparent gradient on top darkens the image so the white text stays readable.")

_add("css_round_avatar", "css",
     ["Wie mache ich ein Bild kreisrund?", "Rundes Profilbild mit CSS", "Avatar als Kreis darstellen"],
     ["How do I make an image perfectly round?", "Round profile picture with CSS", "Show an avatar as a circle"],
     [C("""
        .avatar {
          width: 96px;
          height: 96px;
          border-radius: 50%;
          object-fit: cover;
        }
        """)],
     "`border-radius: 50%` macht aus einem Quadrat einen Kreis, deshalb müssen Breite und Höhe gleich sein. "
     "`object-fit: cover` verhindert, dass nicht quadratische Fotos verzerrt werden.",
     "`border-radius: 50%` turns a square into a circle, which is why width and height must be equal. `object-fit: "
     "cover` keeps non-square photos from being distorted.")

_add("css_table", "css",
     ["Wie style ich eine HTML-Tabelle schön mit CSS?", "Tabelle mit Rahmen und abwechselnden Zeilenfarben", "Zebra-Streifen für Tabellenzeilen"],
     ["How do I style an HTML table nicely with CSS?", "Table with borders and alternating row colors", "Zebra stripes for table rows"],
     [C("""
        table {
          width: 100%;
          border-collapse: collapse;
        }

        th,
        td {
          padding: 0.5rem 0.75rem;
          border-bottom: 1px solid #e5e7eb;
          text-align: left;
        }

        thead th {
          background-color: #f3f4f6;
        }

        tbody tr:nth-child(even) {
          background-color: #f9fafb;
        }
        """)],
     "`border-collapse: collapse` verschmilzt die Zellrahmen zu einfachen Linien. `:nth-child(even)` färbt jede "
     "zweite Zeile, das erleichtert das Lesen breiter Tabellen.",
     "`border-collapse: collapse` merges the cell borders into single lines. `:nth-child(even)` colors every second "
     "row, which makes wide tables easier to read.")

_add("css_form", "css",
     ["Wie style ich Eingabefelder in einem Formular?", "CSS für Input-Felder mit Fokus-Rahmen", "Formular schöner gestalten mit CSS"],
     ["How do I style input fields in a form?", "CSS for input fields with a focus ring", "Make a form look nicer with CSS"],
     [C("""
        label {
          display: block;
          margin-bottom: 0.25rem;
          font-weight: 600;
        }

        input:not([type="checkbox"], [type="radio"]),
        textarea {
          box-sizing: border-box;
          width: 100%;
          padding: 0.5rem 0.75rem;
          margin-bottom: 1rem;
          border: 1px solid #d1d5db;
          border-radius: 6px;
          font: inherit;
        }

        input:focus,
        textarea:focus {
          outline: 2px solid #2563eb;
          outline-offset: 1px;
          border-color: #2563eb;
        }

        input:user-invalid,
        textarea:user-invalid {
          border-color: #dc2626;
        }
        """)],
     "Labels stehen als Block über den Feldern, die Felder nehmen die volle Breite ein, und `box-sizing: border-box` "
     "rechnet Innenabstand und Rahmen mit ein, damit sie nicht über den Rand ragen (Checkboxen und Radiobuttons sind "
     "ausgenommen). Der Fokusrahmen zeigt, wo "
     "getippt wird, und `:user-invalid` färbt ungültige Felder erst rot, nachdem der Nutzer sie bearbeitet hat, "
     "nicht schon beim Laden.",
     "Labels sit above the fields as blocks, and the fields take the full width; `box-sizing: border-box` includes "
     "padding and border in that width so they don't overflow (checkboxes and radio buttons are left out). The "
     "focus ring shows where you are "
     "typing, and `:user-invalid` only turns invalid fields red after the user has edited them, not right on page "
     "load.")

_add("css_focus_visible", "css",
     ["Wie mache ich den Tastaturfokus gut sichtbar?", "Fokus-Rahmen nur bei Tastaturbedienung anzeigen", "Was ist :focus-visible in CSS?"],
     ["How do I make keyboard focus clearly visible?", "Show the focus ring only for keyboard users", "What is :focus-visible in CSS?"],
     [C("""
        :focus-visible {
          outline: 3px solid #1d4ed8;
          outline-offset: 2px;
        }
        """)],
     "`:focus-visible` greift, wenn der Browser einen sichtbaren Fokus für sinnvoll hält, vor allem bei Bedienung mit "
     "der Tab-Taste. Entferne den Fokusrahmen nie ganz ohne Ersatz, sonst finden sich Tastaturnutzer nicht zurecht.",
     "`:focus-visible` applies when the browser decides a visible focus is useful, mainly when navigating with the "
     "Tab key. Never remove the focus ring without a replacement, or keyboard users get lost.")

_add("css_ellipsis", "css",
     ["Wie kürze ich zu langen Text mit drei Punkten ab?", "Wie funktioniert text-overflow: ellipsis?", "Einzeiliger Text mit Auslassungspunkten am Ende"],
     ["How do I cut off long text with three dots?", "Text-overflow ellipsis in CSS", "Single-line text with an ellipsis at the end"],
     [C("""
        .truncate {
          overflow: hidden;
          white-space: nowrap;
          text-overflow: ellipsis;
        }
        """)],
     "Alle drei Eigenschaften sind nötig: kein Umbruch, abgeschnittener Überlauf und die Auslassungspunkte. Das "
     "Element braucht außerdem eine begrenzte Breite, sonst gibt es nichts abzuschneiden.",
     "All three properties are needed: no wrapping, clipped overflow and the ellipsis. The element also needs a "
     "limited width, otherwise there is nothing to cut off.")

_add("css_line_clamp", "css",
     ["Wie begrenze ich Text auf drei Zeilen mit Punkten am Ende?", "Mehrzeiliger Text mit Auslassungspunkten", "Wie benutze ich line-clamp in CSS?"],
     ["How do I limit text to three lines with dots at the end?", "Multi-line text with an ellipsis", "line-clamp in CSS"],
     [C("""
        .excerpt {
          display: -webkit-box;
          -webkit-box-orient: vertical;
          -webkit-line-clamp: 3;
          overflow: hidden;
        }
        """)],
     "`-webkit-line-clamp` schneidet nach der angegebenen Zeilenzahl ab und setzt Auslassungspunkte. Die "
     "Schreibweise mit Präfix funktioniert in allen aktuellen Browsern, braucht aber die beiden `-webkit-box`-Zeilen.",
     "`-webkit-line-clamp` cuts the text after the given number of lines and adds an ellipsis. The prefixed syntax "
     "works in all current browsers but needs the two `-webkit-box` lines.")

_add("css_selectors", "css",
     ["Was ist der Unterschied zwischen einem Klassen- und einem ID-Selektor?", "CSS-Selektoren für Klasse, ID und Element", "Wann nehme ich in CSS einen Punkt und wann eine Raute?"],
     ["What is the difference between a class selector and an ID selector?", "CSS selectors for class, ID and element", "When do I use a dot and when a hash in CSS?"],
     [C("""
        p {
          color: #374151;
        }

        .note {
          color: #1d4ed8;
        }

        #intro {
          font-size: 1.25rem;
        }

        article p {
          margin-bottom: 1rem;
        }
        """)],
     "`p` trifft alle Absätze, `.note` alle Elemente mit `class=\"note\"` und `#intro` das eine Element mit "
     "`id=\"intro\"`. `article p` trifft nur Absätze innerhalb eines `<article>`; Klassen sind meist die bessere "
     "Wahl, weil IDs eine sehr hohe Spezifität haben.",
     "`p` matches all paragraphs, `.note` matches every element with `class=\"note\"` and `#intro` the single element "
     "with `id=\"intro\"`. `article p` only matches paragraphs inside an `<article>`; classes are usually the better "
     "choice because IDs have very high specificity.")

_add("css_pseudo_elements", "css",
     ["Wie funktionieren ::before und ::after?", "Inhalt mit CSS vor ein Element setzen", "Pseudo-Elemente in CSS Beispiel"],
     ["How do ::before and ::after work?", "Add content before an element with CSS", "Pseudo-elements in CSS example"],
     [C("""
        .required::after {
          content: " *";
          color: #dc2626;
        }

        .quote::before {
          content: "⟦„|“⟧";
        }

        .quote::after {
          content: "⟦“|”⟧";
        }
        """)],
     "`::before` und `::after` erzeugen ein zusätzliches Element am Anfang oder Ende des Inhalts, das nur mit "
     "`content` erscheint. Sie eignen sich für Dekoration, wichtiger Text gehört aber ins HTML.",
     "`::before` and `::after` create an extra element at the start or end of the content, and it only appears with "
     "`content`. They suit decoration, but important text belongs in the HTML.")

_add("css_underline_anim", "css",
     ["Wie animiere ich eine Unterstreichung beim Hover?", "Linie unter dem Link wächst beim Überfahren", "Animierter Unterstrich mit ::after"],
     ["How do I animate an underline on hover?", "Line under a link grows on hover", "Animated underline with ::after"],
     [C("""
        .fancy-link {
          position: relative;
          text-decoration: none;
        }

        .fancy-link::after {
          content: "";
          position: absolute;
          left: 0;
          bottom: -2px;
          width: 100%;
          height: 2px;
          background-color: currentColor;
          transform: scaleX(0);
          transform-origin: left;
          transition: transform 0.25s ease;
        }

        .fancy-link:hover::after,
        .fancy-link:focus-visible::after {
          transform: scaleX(1);
        }
        """)],
     "Das `::after`-Element ist die Linie und startet mit `scaleX(0)` unsichtbar. Beim Hover wächst sie von links "
     "auf volle Breite, und `transform` lässt sich flüssig animieren.",
     "The `::after` element is the line and starts invisible with `scaleX(0)`. On hover it grows from the left to "
     "full width, and `transform` animates smoothly.")

_add("css_tooltip", "css",
     ["Wie baue ich einen Tooltip nur mit CSS?", "Hinweis beim Überfahren anzeigen ohne JavaScript", "Tooltip mit data-Attribut und attr()"],
     ["How do I build a tooltip with CSS only?", "Show a hint on hover without JavaScript", "Tooltip with a data attribute and attr()"],
     [H("""
        <button type="button" class="tooltip" data-tip="⟦In die Zwischenablage kopieren|Copy to clipboard⟧">⟦Kopieren|Copy⟧</button>
        """),
      C("""
        .tooltip {
          position: relative;
        }

        .tooltip::after {
          content: attr(data-tip);
          position: absolute;
          bottom: calc(100% + 6px);
          left: 50%;
          transform: translateX(-50%);
          padding: 0.25rem 0.5rem;
          background-color: #111827;
          color: #ffffff;
          font-size: 0.8rem;
          white-space: nowrap;
          border-radius: 4px;
          opacity: 0;
          pointer-events: none;
          transition: opacity 0.2s;
        }

        .tooltip:hover::after,
        .tooltip:focus-visible::after {
          opacity: 1;
        }
        """)],
     "`attr(data-tip)` holt den Text aus dem HTML-Attribut, `::after` zeigt ihn über dem Button an. Für wichtige "
     "Informationen ist ein reiner CSS-Tooltip nicht ideal, weil Screenreader Pseudo-Inhalte unterschiedlich "
     "behandeln.",
     "`attr(data-tip)` reads the text from the HTML attribute, and `::after` shows it above the button. A pure CSS "
     "tooltip is not ideal for important information, because screen readers handle generated content "
     "inconsistently.")

_add("css_aspect_ratio", "css",
     ["Wie halte ich ein Seitenverhältnis von 16 zu 9 in CSS?", "Responsive Video-Container mit aspect-ratio", "Element mit festem Seitenverhältnis"],
     ["How do I keep a 16:9 aspect ratio in CSS?", "Responsive video container with aspect-ratio", "Element with a fixed aspect ratio"],
     [C("""
        .video {
          width: 100%;
          aspect-ratio: 16 / 9;
        }
        """)],
     "`aspect-ratio: 16 / 9` berechnet die Höhe automatisch aus der Breite. Das eignet sich für eingebettete Videos "
     "und Bilder, die auf jeder Bildschirmgröße gleich proportioniert sein sollen.",
     "`aspect-ratio: 16 / 9` calculates the height automatically from the width. That suits embedded videos and "
     "images that should keep their proportions on every screen size.")

_add("css_smooth_scroll", "css",
     ["Wie aktiviere ich sanftes Scrollen zu Ankern?", "Smooth Scrolling mit CSS", "Weiches Scrollen beim Klick auf einen Sprunglink"],
     ["How do I enable smooth scrolling to anchors?", "Smooth scrolling with CSS", "Smooth scrolling when clicking a jump link"],
     [C("""
        @media (prefers-reduced-motion: no-preference) {
          html {
            scroll-behavior: smooth;
          }
        }

        [id] {
          scroll-margin-top: 5rem;
        }
        """)],
     "`scroll-behavior: smooth` lässt Sprunglinks sanft scrollen, die Media Query schaltet das nur ein, wenn der "
     "Nutzer keine reduzierten Bewegungen eingestellt hat. `scroll-margin-top` an allen Sprungzielen hält Abstand zu "
     "einem festen Header.",
     "`scroll-behavior: smooth` makes jump links scroll smoothly, and the media query only enables it when the user "
     "has not asked for reduced motion. `scroll-margin-top` on all jump targets leaves room for a fixed header.")

_add("css_reduced_motion", "css",
     ["Wie berücksichtige ich in CSS, dass jemand weniger Animationen möchte?", "prefers-reduced-motion verwenden", "Animationen abschalten für Nutzer mit Bewegungsempfindlichkeit"],
     ["How do I respect users who want fewer animations in CSS?", "Using prefers-reduced-motion", "Turn off animations for motion-sensitive users"],
     [C("""
        @media (prefers-reduced-motion: reduce) {
          *,
          *::before,
          *::after {
            animation-duration: 0.01ms !important;
            animation-iteration-count: 1 !important;
            transition-duration: 0.01ms !important;
            scroll-behavior: auto !important;
          }
        }
        """)],
     "Die Media Query greift, wenn im Betriebssystem reduzierte Bewegung eingestellt ist. Animationen und Übergänge "
     "laufen dann praktisch sofort ab, statt ganz entfernt zu werden, damit Skripte, die auf ihr Ende warten, "
     "weiter funktionieren.",
     "The media query applies when reduced motion is enabled in the operating system. Animations and transitions "
     "then finish almost instantly instead of being removed, so scripts waiting for them to end keep working.")

_add("css_print", "css",
     ["Wie passe ich eine Webseite für den Druck an?", "Druck-Stylesheet mit @media print", "Navigation beim Ausdrucken ausblenden"],
     ["How do I adjust a web page for printing?", "Print stylesheet with @media print", "Hide the navigation when printing"],
     [C("""
        @media print {
          nav,
          footer,
          .no-print {
            display: none;
          }

          body {
            color: #000000;
            background: none;
          }

          a[href^="http"]::after {
            content: " (" attr(href) ")";
          }
        }
        """)],
     "Die Regeln in `@media print` gelten nur beim Drucken und in der Druckvorschau. Hier verschwinden Menüs, und "
     "externe Links bekommen ihre Adresse in Klammern dahinter, damit sie auf Papier nachvollziehbar bleiben.",
     "The rules inside `@media print` only apply when printing and in print preview. Here the menus disappear and "
     "external links get their address in parentheses so they still make sense on paper.")


_add("css_list_style", "css",
     ["Wie entferne ich die Aufzählungspunkte einer Liste?", "Liste ohne Punkte und ohne Einrückung", "Was macht list-style: none?"],
     ["How do I remove the bullets from a list?", "List without bullets and without indentation", "list-style none in CSS"],
     [C("""
        .plain-list {
          list-style: none;
          margin: 0;
          padding: 0;
        }
        """)],
     "`list-style: none` entfernt die Punkte, und weil Browser Listen standardmäßig einrücken, setzt du auch "
     "`padding` und `margin` auf null. Die Liste bleibt im HTML trotzdem eine Liste, was für Screenreader nützlich "
     "ist; Safari mit VoiceOver kündigt solche Listen allerdings nicht mehr als Liste an, mit `role=\"list\"` am "
     "`<ul>` bleibt die Semantik überall erhalten.",
     "`list-style: none` removes the bullets, and since browsers indent lists by default, you also set `padding` and "
     "`margin` to zero. In the HTML it is still a list, which is useful for screen readers; Safari with VoiceOver no "
     "longer announces such lists as lists, though, and `role=\"list\"` on the `<ul>` keeps the semantics everywhere.")

_add("css_columns", "css",
     ["Wie teile ich Text in zwei Spalten wie in einer Zeitung?", "Mehrspaltiger Text mit CSS columns", "Zeitungslayout mit column-count"],
     ["How do I split text into two columns like a newspaper?", "Multi-column text with CSS columns", "Newspaper layout with column-count"],
     [C("""
        .article-text {
          columns: 2 20rem;
          column-gap: 2rem;
          column-rule: 1px solid #e5e7eb;
        }
        """)],
     "`columns: 2 20rem` erzeugt höchstens zwei Spalten, die mindestens 20rem breit sind, auf schmalen Bildschirmen "
     "bleibt es also bei einer. `column-rule` zieht eine Trennlinie zwischen den Spalten.",
     "`columns: 2 20rem` creates at most two columns that are at least 20rem wide, so narrow screens keep a single "
     "column. `column-rule` draws a dividing line between the columns.")

_add("css_z_index", "css",
     ["Wie lege ich ein Element über ein anderes mit z-index?", "Warum funktioniert mein z-index nicht?", "Stapelreihenfolge von Elementen in CSS"],
     ["How do I place one element above another with z-index?", "Why is my z-index not working?", "Stacking order of elements in CSS"],
     [C("""
        .modal-backdrop {
          position: fixed;
          inset: 0;
          z-index: 100;
          background-color: rgb(0 0 0 / 0.5);
        }

        .modal {
          position: fixed;
          top: 50%;
          left: 50%;
          transform: translate(-50%, -50%);
          z-index: 101;
        }
        """)],
     "Höhere `z-index`-Werte liegen weiter vorne, das wirkt aber nur bei positionierten Elementen sowie bei Flex- und "
     "Grid-Kindern. Wirkt er trotzdem nicht, liegt das Element meist in einem Elternelement mit eigenem "
     "Stapelkontext, etwa durch `transform` oder `opacity` unter 1.",
     "Higher `z-index` values are closer to the front, but this only works on positioned elements and on flex and "
     "grid children. If it still does not work, the element usually sits inside a parent with its own stacking "
     "context, for example created by `transform` or `opacity` below 1.")

_add("css_transform_hover", "css",
     ["Wie vergrößere ich ein Bild beim Hover?", "Zoom-Effekt beim Überfahren mit transform scale", "Bild in einer Karte beim Hover leicht vergrößern"],
     ["How do I enlarge an image on hover?", "Zoom effect on hover with transform scale", "Slightly enlarge an image inside a card on hover"],
     [C("""
        .zoom {
          overflow: hidden;
          border-radius: 8px;
        }

        .zoom img {
          display: block;
          width: 100%;
          transition: transform 0.4s ease;
        }

        .zoom:hover img {
          transform: scale(1.08);
        }
        """)],
     "`transform: scale(1.08)` vergrößert das Bild um 8 Prozent, ohne das Layout zu verschieben. `overflow: hidden` "
     "am Container schneidet den überstehenden Rand ab.",
     "`transform: scale(1.08)` enlarges the image by 8 percent without shifting the layout. `overflow: hidden` on the "
     "container clips the overflowing edge.")

_add("css_gallery", "css",
     ["Wie baue ich eine Bildergalerie mit CSS Grid?", "Bilder-Raster mit gleich großen Kacheln", "Fotogalerie responsive mit Grid"],
     ["How do I build an image gallery with CSS Grid?", "Image grid with equal-sized tiles", "Responsive photo gallery with Grid"],
     [C("""
        .gallery {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
          gap: 0.75rem;
        }

        .gallery img {
          width: 100%;
          aspect-ratio: 1;
          object-fit: cover;
          border-radius: 6px;
        }
        """)],
     "`auto-fill` mit `minmax` füllt jede Zeile mit so vielen Kacheln wie möglich. `aspect-ratio: 1` und "
     "`object-fit: cover` machen alle Bilder gleich große Quadrate, ohne sie zu verzerren.",
     "`auto-fill` with `minmax` fills each row with as many tiles as fit. `aspect-ratio: 1` and `object-fit: cover` "
     "turn all images into equal squares without distorting them.")

_add("css_container_min", "css",
     ["Wie baue ich einen Container mit maximaler Breite und Seitenabstand in einer Zeile?", "Container mit min() in CSS", "Inhalt begrenzen mit width min"],
     ["How do I build a container with a maximum width and side padding in one line?", "Container with min() in CSS", "Limit content width with width min"],
     [C("""
        .container {
          width: min(100% - 2rem, 70rem);
          margin-inline: auto;
        }
        """)],
     "`min()` nimmt den kleineren Wert: auf schmalen Bildschirmen die volle Breite minus 2rem, sonst höchstens 70rem. "
     "`margin-inline: auto` zentriert den Container.",
     "`min()` takes the smaller value: on narrow screens the full width minus 2rem, otherwise at most 70rem. "
     "`margin-inline: auto` centers the container.")

_add("css_calc", "css",
     ["Wie rechne ich in CSS mit calc?", "Breite berechnen: volle Breite minus Seitenleiste", "calc() mit verschiedenen Einheiten"],
     ["How do I do math in CSS with calc?", "Calculate a width: full width minus a sidebar", "calc() with mixed units"],
     [C("""
        .sidebar {
          width: 250px;
        }

        .content {
          width: calc(100% - 250px);
        }

        .hero {
          min-height: calc(100vh - 4rem);
        }
        """)],
     "`calc()` rechnet beim Rendern auch mit gemischten Einheiten wie Prozent und Pixeln. Um `+` und `-` müssen "
     "Leerzeichen stehen, sonst ist der Ausdruck ungültig.",
     "`calc()` computes values at render time, even with mixed units such as percent and pixels. `+` and `-` must "
     "have spaces around them, otherwise the expression is invalid.")

_add("css_selection", "css",
     ["Wie ändere ich die Farbe von markiertem Text?", "Wofür ist ::selection in CSS?", "Eigene Farbe beim Markieren von Text"],
     ["How do I change the color of selected text?", "::selection in CSS", "Custom color when text is selected"],
     [C("""
        ::selection {
          background-color: #fde68a;
          color: #111827;
        }
        """)],
     "`::selection` gilt für den Bereich, den der Nutzer mit der Maus oder Tastatur markiert. Achte auf genug Kontrast "
     "zwischen Hintergrund und Textfarbe.",
     "`::selection` applies to the range the user selects with the mouse or keyboard. Make sure there is enough "
     "contrast between the background and the text color.")

_add("css_placeholder", "css",
     ["Wie style ich den Platzhaltertext in einem Eingabefeld?", "Farbe des placeholder ändern", "Wie benutze ich ::placeholder?"],
     ["How do I style the placeholder text in an input?", "Change the placeholder color", "::placeholder in CSS"],
     [C("""
        input::placeholder,
        textarea::placeholder {
          color: #6b7280;
          opacity: 1;
        }
        """)],
     "`::placeholder` trifft den grauen Hinweistext, solange das Feld leer ist. `opacity: 1` gleicht aus, dass "
     "manche Browser wie Firefox Platzhalter zusätzlich abschwächen.",
     "`::placeholder` targets the gray hint text while the field is empty. `opacity: 1` compensates for browsers "
     "such as Firefox that dim placeholders further by default.")

_add("css_disabled", "css",
     ["Wie style ich einen deaktivierten Button?", "CSS für button:disabled", "Ausgegrauter Button, der nicht klickbar aussieht"],
     ["How do I style a disabled button?", "CSS for button:disabled", "Grayed-out button that does not look clickable"],
     [C("""
        button:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
        """)],
     "`:disabled` trifft Buttons und Formularfelder mit dem Attribut `disabled`. `cursor: not-allowed` zeigt beim "
     "Überfahren an, dass keine Aktion möglich ist.",
     "`:disabled` matches buttons and form fields with the `disabled` attribute. `cursor: not-allowed` shows on hover "
     "that no action is possible.")

_add("css_comment", "css",
     ["Wie schreibe ich einen Kommentar in CSS?", "CSS-Kommentar Syntax", "Wie kommentiere ich CSS-Regeln aus?"],
     ["How do I write a comment in CSS?", "CSS comment syntax", "How do I comment out CSS rules?"],
     [C("""
        /* ⟦Hauptfarben der Seite|Main colors of the page⟧ */
        :root {
          --primary: #2563eb;
        }

        /*
        .old-banner {
          display: block;
        }
        */
        """)],
     "CSS kennt nur Blockkommentare zwischen `/*` und `*/`, sie dürfen über mehrere Zeilen gehen. Zeilenkommentare mit "
     "`//` gibt es in CSS nicht.",
     "CSS only has block comments between `/*` and `*/`, and they may span several lines. Line comments with `//` do "
     "not exist in CSS.")

_add("css_scroll_snap", "css",
     ["Wie baue ich ein horizontales Karussell nur mit CSS?", "Wie funktioniert Scroll Snap in CSS?", "Bilder seitlich wischen und einrasten lassen"],
     ["How do I build a horizontal carousel with CSS only?", "Scroll snap in CSS", "Swipe images sideways and snap into place"],
     [C("""
        .carousel {
          display: flex;
          gap: 1rem;
          overflow-x: auto;
          scroll-snap-type: x mandatory;
        }

        .carousel > * {
          flex: 0 0 80%;
          scroll-snap-align: center;
        }
        """)],
     "`overflow-x: auto` macht die Reihe seitlich scrollbar, `scroll-snap-type` lässt sie an den Elementen einrasten. "
     "Jedes Kind ist 80 Prozent breit, sodass das nächste schon ein Stück zu sehen ist.",
     "`overflow-x: auto` makes the row scroll sideways, and `scroll-snap-type` makes it snap to the items. Each child "
     "is 80 percent wide, so the next one already peeks in.")

_add("css_first_last", "css",
     ["Wie style ich nur das erste oder letzte Element einer Liste?", "first-child und last-child in CSS", "Trennlinie zwischen Listeneinträgen, aber nicht nach dem letzten"],
     ["How do I style only the first or last element of a list?", "first-child and last-child in CSS", "Divider between list items but not after the last one"],
     [C("""
        .menu li {
          border-bottom: 1px solid #e5e7eb;
        }

        .menu li:last-child {
          border-bottom: none;
        }

        .menu li:first-child {
          font-weight: 700;
        }
        """)],
     "`:first-child` und `:last-child` treffen das erste und letzte Kind des Elternelements. So bekommt jeder "
     "Eintrag eine Trennlinie außer dem letzten.",
     "`:first-child` and `:last-child` match the first and last child of the parent element. That gives every item a "
     "divider except the last one.")


# ============================================================================ JavaScript (DOM)
_add("js_click", "js",
     ["Wie reagiere ich in JavaScript auf einen Klick?", "Klick-Ereignis mit addEventListener", "Wie führe ich Code aus, wenn jemand auf einen Button klickt?",
      "JavaScript onclick Beispiel mit addEventListener"],
     ["How do I react to a click in JavaScript?", "Click event with addEventListener", "How do I run code when someone clicks a button?",
      "JavaScript click handler example with addEventListener"],
     [H("""
        <button type="button" id="greet">⟦Hallo sagen|Say hello⟧</button>
        <p id="output"></p>
        """),
      J("""
        const button = document.querySelector("#greet");
        const output = document.querySelector("#output");

        button.addEventListener("click", () => {
          output.textContent = "⟦Hallo! Du hast geklickt.|Hello! You clicked.⟧";
        });
        """)],
     "`querySelector` sucht das Element über einen CSS-Selektor, `addEventListener` registriert die Funktion für das "
     "Ereignis `click`. `textContent` setzt den Text sicher, ohne HTML auszuwerten.",
     "`querySelector` finds the element with a CSS selector, and `addEventListener` registers the function for the "
     "`click` event. `textContent` sets the text safely without parsing HTML.", ctx="dom")

_add("js_counter", "js",
     ["Wie baue ich einen Zähler-Button in JavaScript?", "Button, der bei jedem Klick eine Zahl hochzählt", "Klickzähler mit JavaScript",
      "Erstelle einen Button, der zählt, wie oft er geklickt wurde."],
     ["How do I build a counter button in JavaScript?", "Button that increases a number on every click", "Click counter with JavaScript",
      "Create a button that counts how often it was clicked."],
     [H("""
        <button type="button" id="counter">⟦Klicks|Clicks⟧: <span id="count">0</span></button>
        """),
      J("""
        const button = document.querySelector("#counter");
        const countDisplay = document.querySelector("#count");
        let count = 0;

        button.addEventListener("click", () => {
          count++;
          countDisplay.textContent = count;
        });
        """)],
     "Die Variable `count` ist mit `let` deklariert, weil sich ihr Wert ändert. Bei jedem Klick wird sie um eins "
     "erhöht und die Anzeige im `<span>` aktualisiert.",
     "The `count` variable is declared with `let` because its value changes. On every click it goes up by one and the "
     "display in the `<span>` is updated.", ctx="dom",
     follow=(["Wie füge ich einen Zurücksetzen-Button hinzu?", "Und wie setze ich den Zähler wieder auf null?"],
             "Ergänze einen zweiten Button mit eigenem Listener:\n\n```html\n<button type=\"button\" id=\"reset\">"
             "Zurücksetzen</button>\n```\n\n```javascript\nconst resetButton = document.querySelector(\"#reset\");\n\n"
             "resetButton.addEventListener(\"click\", () => {\n  count = 0;\n  countDisplay.textContent = count;\n});\n```\n\n"
             "Der Listener setzt dieselbe Variable `count` zurück und aktualisiert die Anzeige.",
             ["How do I add a reset button?", "And how do I set the counter back to zero?"],
             "Add a second button with its own listener:\n\n```html\n<button type=\"button\" id=\"reset\">Reset</button>\n```\n\n"
             "```javascript\nconst resetButton = document.querySelector(\"#reset\");\n\n"
             "resetButton.addEventListener(\"click\", () => {\n  count = 0;\n  countDisplay.textContent = count;\n});\n```\n\n"
             "The listener resets the same `count` variable and updates the display."))

_add("js_toggle_class", "js",
     ["Wie schalte ich eine CSS-Klasse mit JavaScript um?", "classList.toggle Beispiel", "Klasse bei Klick hinzufügen und wieder entfernen",
      "Wie blende ich ein Menü per Klick ein und aus?"],
     ["How do I toggle a CSS class with JavaScript?", "classList.toggle example", "Add and remove a class on click",
      "How do I show and hide a menu on click?"],
     [H("""
        <button type="button" id="menu-button" aria-expanded="false" aria-controls="menu">⟦Menü|Menu⟧</button>
        <ul id="menu" class="menu">
          <li><a href="/">⟦Start|Home⟧</a></li>
          <li><a href="/blog">Blog</a></li>
        </ul>
        """),
      C("""
        .menu {
          display: none;
        }

        .menu.open {
          display: block;
        }
        """),
      J("""
        const menuButton = document.querySelector("#menu-button");
        const menu = document.querySelector("#menu");

        menuButton.addEventListener("click", () => {
          const isOpen = menu.classList.toggle("open");
          menuButton.setAttribute("aria-expanded", String(isOpen));
        });
        """)],
     "`classList.toggle(\"open\")` fügt die Klasse hinzu, wenn sie fehlt, und entfernt sie sonst. Der Rückgabewert "
     "sagt, ob die Klasse jetzt gesetzt ist, damit hält `aria-expanded` Screenreader auf dem Laufenden.",
     "`classList.toggle(\"open\")` adds the class if it is missing and removes it otherwise. The return value tells "
     "you whether the class is now set, which keeps `aria-expanded` up to date for screen readers.", ctx="dom")

_add("js_text_content", "js",
     ["Wie ändere ich den Text eines Elements mit JavaScript?", "textContent oder innerHTML, was ist besser?", "Überschrift per JavaScript ändern"],
     ["How do I change an element's text with JavaScript?", "textContent or innerHTML, which is better?", "Change a heading with JavaScript"],
     [H("""
        <h1 id="title">⟦Alter Titel|Old title⟧</h1>
        """),
      J("""
        const title = document.querySelector("#title");
        title.textContent = "⟦Neuer Titel|New title⟧";
        """)],
     "`textContent` ersetzt den Text und behandelt alles als reinen Text. `innerHTML` wertet HTML aus und ist bei "
     "Nutzereingaben gefährlich, weil so fremder Code eingeschleust werden kann.",
     "`textContent` replaces the text and treats everything as plain text. `innerHTML` parses HTML and is dangerous "
     "with user input, because it can let someone inject code.", ctx="dom")

_add("js_style", "js",
     ["Wie ändere ich die Farbe eines Elements mit JavaScript?", "CSS-Eigenschaft per JavaScript setzen", "element.style in JavaScript verwenden"],
     ["How do I change an element's color with JavaScript?", "Set a CSS property with JavaScript", "Using element.style in JavaScript"],
     [H("""
        <p id="message">⟦Hallo|Hello⟧</p>
        """),
      J("""
        const message = document.querySelector("#message");
        message.style.color = "crimson";
        message.style.backgroundColor = "#fef3c7";
        message.style.setProperty("--highlight", "gold");
        """)],
     "CSS-Eigenschaften mit Bindestrich werden in `style` zu camelCase, aus `background-color` wird also "
     "`backgroundColor`. Für CSS-Variablen nutzt du `setProperty`, und für größere Änderungen ist eine Klasse mit "
     "`classList` meist sauberer.",
     "CSS properties with hyphens become camelCase in `style`, so `background-color` becomes `backgroundColor`. Use "
     "`setProperty` for CSS variables, and for larger changes a class with `classList` is usually cleaner.", ctx="dom")

_add("js_create_element", "js",
     ["Wie füge ich mit JavaScript ein neues Element in die Seite ein?", "createElement und append Beispiel", "Listeneintrag per JavaScript hinzufügen"],
     ["How do I add a new element to the page with JavaScript?", "createElement and append example", "Add a list item with JavaScript"],
     [H("""
        <ul id="list"></ul>
        """),
      J("""
        const list = document.querySelector("#list");
        const fruits = ["⟦Apfel|Apple⟧", "⟦Banane|Banana⟧", "⟦Kirsche|Cherry⟧"];

        for (const fruit of fruits) {
          const item = document.createElement("li");
          item.textContent = fruit;
          list.append(item);
        }
        """)],
     "`document.createElement` erzeugt ein neues Element, das erst mit `append` in der Seite erscheint. Über "
     "`textContent` bekommt es seinen Text.",
     "`document.createElement` creates a new element, which only appears on the page once you `append` it. It gets "
     "its text through `textContent`.", ctx="dom")

_add("js_remove_element", "js",
     ["Wie entferne ich ein Element mit JavaScript?", "Element aus dem DOM löschen", "Hinweisbox per Klick schließen und entfernen"],
     ["How do I remove an element with JavaScript?", "Delete an element from the DOM", "Close and remove a notice box on click"],
     [H("""
        <div id="notice">
          ⟦Cookies helfen uns beim Bereitstellen der Seite.|Cookies help us provide this site.⟧
          <button type="button" id="close-notice">⟦Schließen|Close⟧</button>
        </div>
        """),
      J("""
        const notice = document.querySelector("#notice");
        const closeButton = document.querySelector("#close-notice");

        closeButton.addEventListener("click", () => {
          notice.remove();
        });
        """)],
     "`element.remove()` nimmt das Element samt Inhalt aus der Seite. Ein Element nur auszublenden geht mit "
     "`element.hidden = true`.",
     "`element.remove()` takes the element and its content out of the page. To only hide an element, use "
     "`element.hidden = true`.", ctx="dom")

_add("js_input_live", "js",
     ["Wie lese ich den Wert eines Eingabefelds mit JavaScript?", "Text aus einem Input live anzeigen", "input-Ereignis in JavaScript"],
     ["How do I read the value of an input field with JavaScript?", "Show text from an input live", "input event in JavaScript"],
     [H("""
        <label for="name">⟦Dein Name|Your name⟧</label>
        <input type="text" id="name">
        <p id="preview"></p>
        """),
      J("""
        const nameInput = document.querySelector("#name");
        const preview = document.querySelector("#preview");

        nameInput.addEventListener("input", () => {
          const name = nameInput.value.trim();
          preview.textContent = name ? `⟦Hallo|Hello⟧, ${name}!` : "";
        });
        """)],
     "Das Ereignis `input` feuert bei jeder Änderung, `value` enthält den aktuellen Text. `trim()` entfernt "
     "Leerzeichen am Anfang und Ende, und der Template-String setzt den Namen ein.",
     "The `input` event fires on every change, and `value` holds the current text. `trim()` removes spaces at the "
     "start and end, and the template string inserts the name.", ctx="dom")

_add("js_form_submit", "js",
     ["Wie fange ich das Absenden eines Formulars mit JavaScript ab?", "Formulardaten mit FormData auslesen", "preventDefault beim submit-Ereignis"],
     ["How do I intercept a form submission with JavaScript?", "Read form data with FormData", "preventDefault on the submit event"],
     [H("""
        <form id="signup">
          <label for="email">⟦E-Mail|Email⟧</label>
          <input type="email" id="email" name="email" required>
          <button type="submit">⟦Anmelden|Sign up⟧</button>
        </form>
        <p id="result"></p>
        """),
      J("""
        const form = document.querySelector("#signup");
        const result = document.querySelector("#result");

        form.addEventListener("submit", (event) => {
          event.preventDefault();
          const data = new FormData(form);
          const email = data.get("email");
          result.textContent = `⟦Danke, wir schreiben an|Thanks, we will write to⟧ ${email}.`;
          form.reset();
        });
        """)],
     "`event.preventDefault()` verhindert, dass die Seite neu geladen wird. `FormData` liest alle Felder über ihr "
     "`name`-Attribut aus, und die eingebaute Prüfung durch `required` läuft trotzdem vorher.",
     "`event.preventDefault()` stops the page from reloading. `FormData` reads all fields by their `name` attribute, "
     "and the built-in check from `required` still runs first.", ctx="dom")

_add("js_validation", "js",
     ["Wie prüfe ich eine Eingabe mit JavaScript und zeige eine Fehlermeldung?", "Eingabevalidierung in JavaScript", "E-Mail-Feld mit JavaScript validieren",
      "Passwortlänge prüfen und Fehlermeldung anzeigen"],
     ["How do I validate input with JavaScript and show an error message?", "Input validation in JavaScript", "Validate an email field with JavaScript",
      "Check the password length and show an error"],
     [H("""
        <form id="register" novalidate>
          <label for="email">⟦E-Mail|Email⟧</label>
          <input type="email" id="email" name="email" required aria-describedby="email-error">
          <p id="email-error" class="error" aria-live="polite"></p>

          <label for="password">⟦Passwort (mindestens 8 Zeichen)|Password (at least 8 characters)⟧</label>
          <input type="password" id="password" name="password" minlength="8" required aria-describedby="password-error">
          <p id="password-error" class="error" aria-live="polite"></p>

          <button type="submit">⟦Registrieren|Register⟧</button>
        </form>
        """),
      J("""
        const form = document.querySelector("#register");

        function validate(input, errorElement) {
          if (input.validity.valueMissing) {
            errorElement.textContent = "⟦Bitte fülle dieses Feld aus.|Please fill in this field.⟧";
          } else if (input.validity.typeMismatch) {
            errorElement.textContent = "⟦Bitte gib eine gültige E-Mail-Adresse ein.|Please enter a valid email address.⟧";
          } else if (input.validity.tooShort) {
            errorElement.textContent = `⟦Mindestens|At least⟧ ${input.minLength} ⟦Zeichen.|characters.⟧`;
          } else {
            errorElement.textContent = "";
          }
          input.setAttribute("aria-invalid", String(!input.validity.valid));
          return input.validity.valid;
        }

        form.addEventListener("submit", (event) => {
          const emailOk = validate(form.email, document.querySelector("#email-error"));
          const passwordOk = validate(form.password, document.querySelector("#password-error"));
          if (!emailOk || !passwordOk) {
            event.preventDefault();
          }
        });
        """)],
     "`novalidate` schaltet die Browser-Meldungen ab, die Regeln aus `required`, `type` und `minlength` gelten aber "
     "weiter und stehen in `input.validity`. Die Fehlermeldungen sind per `aria-describedby` mit den Feldern "
     "verbunden, und das Absenden wird nur bei Fehlern verhindert.",
     "`novalidate` turns off the browser's own messages, but the rules from `required`, `type` and `minlength` still "
     "apply and are available in `input.validity`. The error messages are linked to the fields with "
     "`aria-describedby`, and submission is only blocked when there are errors.", ctx="dom")

_add("js_keydown", "js",
     ["Wie reagiere ich auf Tastendrücke in JavaScript?", "keydown-Ereignis und event.key", "Etwas ausführen, wenn Escape gedrückt wird"],
     ["How do I react to key presses in JavaScript?", "keydown event and event.key", "Run something when Escape is pressed"],
     [H("""
        <p id="last-key">⟦Drück eine Taste.|Press a key.⟧</p>
        """),
      J("""
        const lastKey = document.querySelector("#last-key");

        document.addEventListener("keydown", (event) => {
          if (event.key === "Escape") {
            lastKey.textContent = "⟦Escape gedrückt|Escape pressed⟧";
            return;
          }
          lastKey.textContent = `⟦Taste|Key⟧: ${event.key}`;
        });
        """)],
     "`event.key` enthält den Namen der gedrückten Taste, etwa `\"a\"`, `\"Enter\"` oder `\"Escape\"`. Der Listener "
     "hängt am `document`, damit er unabhängig vom fokussierten Element greift.",
     "`event.key` holds the name of the pressed key, such as `\"a\"`, `\"Enter\"` or `\"Escape\"`. The listener is "
     "attached to `document` so it works no matter which element has focus.", ctx="dom")

_add("js_clock", "js",
     ["Wie zeige ich die aktuelle Uhrzeit mit JavaScript an?", "Digitale Uhr, die sich jede Sekunde aktualisiert", "Uhrzeit live auf der Webseite anzeigen",
      "JavaScript-Uhr mit setInterval"],
     ["How do I show the current time with JavaScript?", "Digital clock that updates every second", "Show the time live on a web page",
      "JavaScript clock with setInterval"],
     [H("""
        <p>⟦Es ist|It is⟧ <time id="clock"></time></p>
        """),
      J("""
        const clock = document.querySelector("#clock");

        function updateClock() {
          const now = new Date();
          clock.textContent = now.toLocaleTimeString("⟦de-DE|en-US⟧");
          clock.dateTime = now.toISOString();
        }

        updateClock();
        setInterval(updateClock, 1000);
        """)],
     "`toLocaleTimeString` formatiert die Zeit passend zur Sprache, ⟦hier als 14:05:09|here as 2:05:09 PM⟧. Die Funktion "
     "läuft einmal sofort und dann per `setInterval` jede Sekunde.",
     "`toLocaleTimeString` formats the time for the given locale, ⟦hier als 14:05:09|here as 2:05:09 PM⟧. The function "
     "runs once right away and then every second via `setInterval`.", ctx="dom")

_add("js_countdown", "js",
     ["Wie baue ich einen Countdown in JavaScript?", "Countdown-Timer, der von 60 Sekunden herunterzählt", "Timer, der rückwärts zählt und am Ende eine Meldung zeigt",
      "Countdown mit setInterval und clearInterval"],
     ["How do I build a countdown in JavaScript?", "Countdown timer that counts down from 60 seconds", "Timer that counts backwards and shows a message at the end",
      "Countdown with setInterval and clearInterval"],
     [H("""
        <p id="timer">01:00</p>
        """),
      J("""
        const timer = document.querySelector("#timer");
        let secondsLeft = 60;

        function format(seconds) {
          const minutes = String(Math.floor(seconds / 60)).padStart(2, "0");
          const rest = String(seconds % 60).padStart(2, "0");
          return `${minutes}:${rest}`;
        }

        const intervalId = setInterval(() => {
          secondsLeft--;
          timer.textContent = format(secondsLeft);
          if (secondsLeft === 0) {
            clearInterval(intervalId);
            timer.textContent = "⟦Zeit abgelaufen!|Time is up!⟧";
          }
        }, 1000);
        """)],
     "`setInterval` zieht jede Sekunde eins ab, `padStart` sorgt für zwei Stellen wie in `00:59`. Bei null stoppt "
     "`clearInterval` den Timer und die Meldung erscheint.",
     "`setInterval` subtracts one every second, and `padStart` keeps two digits as in `00:59`. At zero, "
     "`clearInterval` stops the timer and the message appears.", ctx="dom")

_add("js_countdown_date", "js",
     ["Wie zähle ich in JavaScript die Tage, Stunden und Minuten bis zu einem Datum herunter?", "Countdown bis Silvester in JavaScript", "Verbleibende Zeit bis zu einem Termin anzeigen"],
     ["How do I count down the days, hours and minutes until a date in JavaScript?", "Countdown to New Year in JavaScript", "Show the remaining time until an event"],
     [H("""
        <p id="countdown"></p>
        """),
      J("""
        const countdown = document.querySelector("#countdown");
        const target = new Date(new Date().getFullYear() + 1, 0, 1);
        const intervalId = setInterval(update, 1000);
        update();

        function update() {
          const diff = target - Date.now();
          if (diff <= 0) {
            countdown.textContent = "⟦Frohes neues Jahr!|Happy New Year!⟧";
            clearInterval(intervalId);
            return;
          }
          const days = Math.floor(diff / 86400000);
          const hours = Math.floor((diff % 86400000) / 3600000);
          const minutes = Math.floor((diff % 3600000) / 60000);
          const seconds = Math.floor((diff % 60000) / 1000);
          countdown.textContent = `${days} ⟦Tage|days⟧, ${hours} ⟦Std.|h⟧, ${minutes} ⟦Min.|min⟧, ${seconds} ⟦Sek.|s⟧`;
        }
        """)],
     "Zieht man zwei Daten voneinander ab, erhält man die Differenz in Millisekunden. Daraus ergeben sich mit Division "
     "und Rest die Tage, Stunden, Minuten und Sekunden; das Ziel ist hier der 1. Januar des nächsten Jahres.",
     "Subtracting two dates gives the difference in milliseconds. Division and remainder turn that into days, hours, "
     "minutes and seconds; the target here is January 1 of next year.", ctx="dom")


_add("js_fetch_json", "js",
     ["Wie lade ich JSON-Daten von einer API mit fetch?", "fetch mit async/await und Fehlerbehandlung", "Daten von einer JSON-API abrufen in JavaScript",
      "Wie benutze ich fetch in JavaScript?"],
     ["How do I load JSON data from an API with fetch?", "fetch with async/await and error handling", "Get data from a JSON API in JavaScript",
      "How do I use fetch in JavaScript?"],
     [J("""
        async function loadUsers() {
          try {
            const response = await fetch("https://jsonplaceholder.typicode.com/users");
            if (!response.ok) {
              throw new Error(`HTTP ${response.status}`);
            }
            const users = await response.json();
            for (const user of users) {
              console.log(user.name, user.email);
            }
          } catch (error) {
            console.error("⟦Laden fehlgeschlagen:|Loading failed:⟧", error.message);
          }
        }

        loadUsers();
        """)],
     "`fetch` liefert ein Promise mit der Antwort, `await response.json()` wandelt den Text in JavaScript-Objekte um. "
     "Wichtig: `fetch` wirft bei Statuscodes wie 404 keinen Fehler, deshalb prüft `response.ok` das selbst, und "
     "`catch` fängt zusätzlich Netzwerkfehler ab.",
     "`fetch` returns a promise with the response, and `await response.json()` turns the text into JavaScript "
     "objects. Important: `fetch` does not throw on status codes like 404, so `response.ok` checks that, and `catch` "
     "also handles network errors.", ctx="browser",
     follow=(["Und wie zeige ich die Namen auf der Seite an statt in der Konsole?", "Wie bringe ich die Daten in eine Liste im HTML?"],
             "Erzeuge für jeden Eintrag ein `<li>` und hänge es an eine Liste mit der `id` `users` an:\n\n"
             "```javascript\nconst list = document.querySelector(\"#users\");\n\nfor (const user of users) {\n"
             "  const item = document.createElement(\"li\");\n  item.textContent = `${user.name} (${user.email})`;\n"
             "  list.append(item);\n}\n```\n\n"
             "Der Code ersetzt die `for`-Schleife mit `console.log`, im HTML steht dazu `<ul id=\"users\"></ul>`.",
             ["And how do I show the names on the page instead of the console?", "How do I put the data into a list in the HTML?"],
             "Create an `<li>` for each entry and append it to a list with the `id` `users`:\n\n"
             "```javascript\nconst list = document.querySelector(\"#users\");\n\nfor (const user of users) {\n"
             "  const item = document.createElement(\"li\");\n  item.textContent = `${user.name} (${user.email})`;\n"
             "  list.append(item);\n}\n```\n\n"
             "This replaces the `for` loop with `console.log`, and the HTML needs `<ul id=\"users\"></ul>`."))

_add("js_fetch_post", "js",
     ["Wie sende ich JSON-Daten per POST mit fetch?", "fetch POST-Request mit JSON-Body", "Daten an einen Server schicken mit fetch"],
     ["How do I send JSON data with a POST request using fetch?", "fetch POST request with a JSON body", "Send data to a server with fetch"],
     [J("""
        async function createPost(title, body) {
          const response = await fetch("https://jsonplaceholder.typicode.com/posts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ title, body, userId: 1 }),
          });
          if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
          }
          return response.json();
        }

        createPost("⟦Hallo|Hello⟧", "⟦Mein erster Beitrag|My first post⟧")
          .then((post) => console.log("⟦Angelegt mit ID|Created with ID⟧", post.id))
          .catch((error) => console.error(error.message));
        """)],
     "`method`, `headers` und `body` stehen im zweiten Argument von `fetch`. `JSON.stringify` wandelt das Objekt in "
     "Text um, und der Header `Content-Type` sagt dem Server, dass JSON kommt.",
     "`method`, `headers` and `body` go in the second argument of `fetch`. `JSON.stringify` turns the object into "
     "text, and the `Content-Type` header tells the server that JSON is coming.", ctx="browser")

_add("js_fetch_timeout", "js",
     ["Wie breche ich einen fetch-Aufruf nach einigen Sekunden ab?", "Timeout für fetch in JavaScript", "fetch mit AbortSignal.timeout"],
     ["How do I cancel a fetch call after a few seconds?", "Timeout for fetch in JavaScript", "fetch with AbortSignal.timeout"],
     [J("""
        async function fetchWithTimeout(url, ms = 5000) {
          try {
            const response = await fetch(url, { signal: AbortSignal.timeout(ms) });
            return await response.json();
          } catch (error) {
            if (error.name === "TimeoutError") {
              console.error(`⟦Keine Antwort nach|No response after⟧ ${ms} ms`);
            } else {
              console.error(error.message);
            }
            return null;
          }
        }

        fetchWithTimeout("https://jsonplaceholder.typicode.com/todos/1").then((data) => console.log(data));
        """)],
     "`AbortSignal.timeout(ms)` bricht die Anfrage nach der angegebenen Zeit ab, und `fetch` wirft dann einen "
     "`TimeoutError`. Andere Fehler wie fehlendes Netz landen im selben `catch`.",
     "`AbortSignal.timeout(ms)` cancels the request after the given time, and `fetch` then throws a `TimeoutError`. "
     "Other errors such as no network end up in the same `catch`.", ctx="browser")

_add("js_localstorage", "js",
     ["Wie speichere ich Daten im Browser mit localStorage?", "Wert im localStorage speichern und wieder auslesen", "Daten dauerhaft im Browser speichern mit JavaScript"],
     ["How do I store data in the browser with localStorage?", "Save a value to localStorage and read it back", "Store data permanently in the browser with JavaScript"],
     [J("""
        localStorage.setItem("username", "Anna");

        const name = localStorage.getItem("username");
        console.log(name); // Anna

        // ⟦Wieder löschen|Delete it again⟧: localStorage.removeItem("username");
        """)],
     "`localStorage` speichert Schlüssel-Wert-Paare als Text, die auch nach dem Schließen des Browsers erhalten "
     "bleiben. `getItem` liefert `null`, wenn es den Schlüssel nicht gibt; speichere dort keine Passwörter, weil "
     "jedes Skript der Seite mitlesen kann.",
     "`localStorage` stores key-value pairs as text that survive closing the browser. `getItem` returns `null` if the "
     "key does not exist; never store passwords there, because every script on the page can read it.", ctx="browser")

_add("js_localstorage_json", "js",
     ["Wie speichere ich ein Objekt oder Array im localStorage?", "localStorage mit JSON.stringify und JSON.parse", "Einstellungen als Objekt im Browser speichern"],
     ["How do I store an object or array in localStorage?", "localStorage with JSON.stringify and JSON.parse", "Save settings as an object in the browser"],
     [J("""
        const settings = { theme: "dark", fontSize: 18 };
        localStorage.setItem("settings", JSON.stringify(settings));

        function loadSettings() {
          const saved = localStorage.getItem("settings");
          if (!saved) {
            return { theme: "light", fontSize: 16 };
          }
          try {
            return JSON.parse(saved);
          } catch {
            return { theme: "light", fontSize: 16 };
          }
        }

        console.log(loadSettings().theme); // dark
        """)],
     "`localStorage` kann nur Text speichern, deshalb wandelt `JSON.stringify` das Objekt um und `JSON.parse` wieder "
     "zurück. Der Rückfallwert greift, wenn noch nichts gespeichert ist oder der Inhalt kaputt ist.",
     "`localStorage` can only store text, so `JSON.stringify` converts the object and `JSON.parse` converts it back. "
     "The fallback is used when nothing has been saved yet or the content is broken.", ctx="browser")

_add("js_debounce", "js",
     ["Wie schreibe ich eine Debounce-Funktion in JavaScript?", "Suche erst ausführen, wenn der Nutzer aufhört zu tippen", "Was ist Debounce und wie setze ich es um?",
      "Debounce für ein Eingabefeld"],
     ["How do I write a debounce function in JavaScript?", "Run a search only after the user stops typing", "What is debounce and how do I implement it?",
      "Debounce for an input field"],
     [H("""
        <label for="search">⟦Suche|Search⟧</label>
        <input type="search" id="search">
        """),
      J("""
        function debounce(fn, delay = 300) {
          let timeoutId;
          return (...args) => {
            clearTimeout(timeoutId);
            timeoutId = setTimeout(() => fn(...args), delay);
          };
        }

        const searchInput = document.querySelector("#search");

        const search = debounce((term) => {
          console.log("⟦Suche nach:|Searching for:⟧", term);
        }, 400);

        searchInput.addEventListener("input", (event) => search(event.target.value));
        """)],
     "Jeder neue Aufruf löscht den laufenden Timer und startet einen neuen, die Funktion läuft also erst, wenn 400 "
     "Millisekunden lang nichts passiert ist. So wird nicht bei jedem Tastendruck gesucht.",
     "Every new call clears the pending timer and starts a new one, so the function only runs once nothing has "
     "happened for 400 milliseconds. That way the search does not run on every keystroke.", ctx="dom")

_add("js_throttle", "js",
     ["Wie begrenze ich, wie oft eine Funktion beim Scrollen läuft?", "Throttle-Funktion in JavaScript", "Was ist der Unterschied zwischen Throttle und Debounce?"],
     ["How do I limit how often a function runs while scrolling?", "Throttle function in JavaScript", "What is the difference between throttle and debounce?"],
     [J("""
        function throttle(fn, interval = 200) {
          let last = 0;
          return (...args) => {
            const now = Date.now();
            if (now - last >= interval) {
              last = now;
              fn(...args);
            }
          };
        }

        window.addEventListener("scroll", throttle(() => {
          console.log("⟦Scrollposition:|Scroll position:⟧", window.scrollY);
        }, 200));
        """)],
     "Throttle lässt die Funktion höchstens einmal pro Intervall laufen, auch wenn das Ereignis ständig feuert. "
     "Debounce wartet dagegen, bis eine Pause entsteht, und läuft dann nur einmal.",
     "Throttle runs the function at most once per interval, even if the event fires constantly. Debounce instead "
     "waits for a pause and then runs only once.", ctx="browser")

_add("js_delegation", "js",
     ["Was ist Event-Delegation in JavaScript?", "Ein Klick-Listener für viele Listeneinträge", "Klicks auf dynamisch hinzugefügte Elemente abfangen"],
     ["What is event delegation in JavaScript?", "One click listener for many list items", "Handle clicks on dynamically added elements"],
     [H("""
        <ul id="todo-list">
          <li>⟦Einkaufen|Shopping⟧ <button type="button" class="delete">⟦Löschen|Delete⟧</button></li>
          <li>⟦Sport|Workout⟧ <button type="button" class="delete">⟦Löschen|Delete⟧</button></li>
        </ul>
        """),
      J("""
        const list = document.querySelector("#todo-list");

        list.addEventListener("click", (event) => {
          const button = event.target.closest(".delete");
          if (button) {
            button.closest("li").remove();
          }
        });
        """)],
     "Statt jedem Button einen eigenen Listener zu geben, hört ein einziger Listener an der Liste mit, weil Klicks "
     "nach oben weitergereicht werden. `closest` findet den geklickten Button, und das funktioniert auch für "
     "Einträge, die später hinzukommen.",
     "Instead of giving every button its own listener, a single listener on the list catches the clicks, because "
     "events bubble up. `closest` finds the clicked button, and this also works for items added later.", ctx="dom")

_add("js_query_all", "js",
     ["Wie wähle ich mehrere Elemente mit JavaScript aus?", "querySelectorAll und forEach", "Allen Elementen mit einer Klasse einen Listener geben"],
     ["How do I select several elements with JavaScript?", "querySelectorAll and forEach", "Add a listener to every element with a class"],
     [H("""
        <button type="button" class="color-button" data-color="tomato">⟦Rot|Red⟧</button>
        <button type="button" class="color-button" data-color="seagreen">⟦Grün|Green⟧</button>
        <button type="button" class="color-button" data-color="royalblue">⟦Blau|Blue⟧</button>
        """),
      J("""
        const buttons = document.querySelectorAll(".color-button");

        buttons.forEach((button) => {
          button.addEventListener("click", () => {
            document.body.style.backgroundColor = button.dataset.color;
          });
        });
        """)],
     "`querySelectorAll` liefert eine NodeList aller passenden Elemente, über die `forEach` läuft. `dataset.color` "
     "liest das Attribut `data-color` aus.",
     "`querySelectorAll` returns a NodeList of all matching elements, which `forEach` loops over. `dataset.color` "
     "reads the `data-color` attribute.", ctx="dom")

_add("js_dom_ready", "js",
     ["Wie warte ich, bis das HTML geladen ist, bevor mein Skript läuft?", "Wann brauche ich DOMContentLoaded?", "Mein querySelector gibt null zurück, warum?"],
     ["How do I wait until the HTML has loaded before my script runs?", "DOMContentLoaded in JavaScript", "My querySelector returns null, why?"],
     [J("""
        document.addEventListener("DOMContentLoaded", () => {
          const title = document.querySelector("h1");
          console.log(title.textContent);
        });
        """)],
     "Läuft ein Skript im `<head>` ohne `defer`, existieren die Elemente noch nicht und `querySelector` liefert "
     "`null`. `DOMContentLoaded` feuert, sobald das HTML eingelesen ist; einfacher ist `<script src=\"script.js\" "
     "defer>`, dann brauchst du den Listener nicht.",
     "If a script in the `<head>` runs without `defer`, the elements do not exist yet and `querySelector` returns "
     "`null`. `DOMContentLoaded` fires as soon as the HTML has been parsed; simpler still is `<script "
     "src=\"script.js\" defer>`, which makes the listener unnecessary.", ctx="dom")

_add("js_scroll_top", "js",
     ["Wie baue ich einen Nach-oben-Button mit JavaScript?", "Sanft nach oben scrollen per Klick", "window.scrollTo mit smooth"],
     ["How do I build a back-to-top button with JavaScript?", "Scroll smoothly to the top on click", "window.scrollTo with smooth"],
     [H("""
        <button type="button" id="to-top" hidden>⟦Nach oben|Back to top⟧</button>
        """),
      J("""
        const toTop = document.querySelector("#to-top");

        window.addEventListener("scroll", () => {
          toTop.hidden = window.scrollY < 400;
        });

        toTop.addEventListener("click", () => {
          window.scrollTo({ top: 0, behavior: "smooth" });
        });
        """)],
     "Der Button erscheint erst, wenn mehr als 400 Pixel gescrollt wurden. `scrollTo` mit `behavior: \"smooth\"` "
     "scrollt sanft an den Seitenanfang.",
     "The button only appears after scrolling more than 400 pixels. `scrollTo` with `behavior: \"smooth\"` scrolls "
     "smoothly back to the top of the page.", ctx="dom")

_add("js_clipboard", "js",
     ["Wie kopiere ich Text mit JavaScript in die Zwischenablage?", "Kopieren-Button mit navigator.clipboard", "Text per Klick kopieren"],
     ["How do I copy text to the clipboard with JavaScript?", "Copy button with navigator.clipboard", "Copy text on click"],
     [H("""
        <code id="code">npm install</code>
        <button type="button" id="copy">⟦Kopieren|Copy⟧</button>
        """),
      J("""
        const copyButton = document.querySelector("#copy");
        const code = document.querySelector("#code");

        copyButton.addEventListener("click", async () => {
          try {
            await navigator.clipboard.writeText(code.textContent);
            copyButton.textContent = "⟦Kopiert!|Copied!⟧";
          } catch {
            copyButton.textContent = "⟦Kopieren fehlgeschlagen|Copy failed⟧";
          }
        });
        """)],
     "`navigator.clipboard.writeText` gibt ein Promise zurück, deshalb ist der Listener `async`. Die Funktion geht nur "
     "auf HTTPS-Seiten oder `localhost` und nur als Reaktion auf eine Nutzeraktion wie einen Klick.",
     "`navigator.clipboard.writeText` returns a promise, which is why the listener is `async`. It only works on HTTPS "
     "pages or `localhost`, and only in response to a user action such as a click.", ctx="dom")

_add("js_char_counter", "js",
     ["Wie zeige ich an, wie viele Zeichen noch übrig sind?", "Zeichenzähler für ein Textfeld", "Restzeichen bei einer textarea anzeigen"],
     ["How do I show how many characters are left?", "Character counter for a text field", "Show remaining characters for a textarea"],
     [H("""
        <label for="bio">⟦Über dich|About you⟧</label>
        <textarea id="bio" maxlength="200" rows="4"></textarea>
        <p id="remaining" aria-live="polite">200 ⟦Zeichen übrig|characters left⟧</p>
        """),
      J("""
        const bio = document.querySelector("#bio");
        const remaining = document.querySelector("#remaining");

        bio.addEventListener("input", () => {
          const left = bio.maxLength - bio.value.length;
          remaining.textContent = `${left} ⟦Zeichen übrig|characters left⟧`;
        });
        """)],
     "`maxLength` liest das Attribut `maxlength`, `value.length` ist die aktuelle Länge. `aria-live=\"polite\"` lässt "
     "Screenreader die Änderung ansagen, ohne den Nutzer zu unterbrechen.",
     "`maxLength` reads the `maxlength` attribute, and `value.length` is the current length. `aria-live=\"polite\"` "
     "lets screen readers announce the change without interrupting the user.", ctx="dom")

_add("js_password_toggle", "js",
     ["Wie zeige ich ein Passwort per Klick an und verstecke es wieder?", "Passwort-anzeigen-Button mit JavaScript", "Input type password in text umschalten"],
     ["How do I show and hide a password on click?", "Show password button with JavaScript", "Switch input type password to text"],
     [H("""
        <label for="password">⟦Passwort|Password⟧</label>
        <input type="password" id="password" autocomplete="current-password">
        <button type="button" id="toggle-password" aria-pressed="false">⟦Passwort anzeigen|Show password⟧</button>
        """),
      J("""
        const password = document.querySelector("#password");
        const toggle = document.querySelector("#toggle-password");

        toggle.addEventListener("click", () => {
          const visible = password.type === "password";
          password.type = visible ? "text" : "password";
          toggle.setAttribute("aria-pressed", String(visible));
        });
        """)],
     "Das Umschalten von `type` zwischen `password` und `text` macht die Eingabe sichtbar oder versteckt sie wieder. "
     "Die Beschriftung bleibt gleich, und `aria-pressed` teilt Screenreadern mit, ob der Button gerade gedrückt ist; "
     "wechselnder Text plus `aria-pressed` würde widersprüchlich angesagt.",
     "Switching `type` between `password` and `text` shows or hides the input. The label stays the same, and "
     "`aria-pressed` tells screen readers whether the button is currently pressed; changing text plus `aria-pressed` "
     "would be announced in a contradictory way.", ctx="dom")

_add("js_intersection", "js",
     ["Wie blende ich Elemente ein, sobald sie ins Bild scrollen?", "IntersectionObserver Beispiel", "Animation beim Scrollen starten ohne scroll-Ereignis"],
     ["How do I fade in elements as they scroll into view?", "IntersectionObserver example", "Start an animation on scroll without the scroll event"],
     [C("""
        .reveal {
          opacity: 0;
          transform: translateY(20px);
          transition: opacity 0.5s ease, transform 0.5s ease;
        }

        .reveal.visible {
          opacity: 1;
          transform: none;
        }
        """),
      J("""
        const observer = new IntersectionObserver((entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              entry.target.classList.add("visible");
              observer.unobserve(entry.target);
            }
          }
        }, { threshold: 0.2 });

        document.querySelectorAll(".reveal").forEach((element) => observer.observe(element));
        """)],
     "Der Observer meldet, sobald mindestens 20 Prozent eines Elements sichtbar sind, und die Klasse `visible` startet "
     "den CSS-Übergang. Mit `unobserve` passiert das nur einmal pro Element, und das ist sparsamer als ein "
     "`scroll`-Listener.",
     "The observer reports as soon as at least 20 percent of an element is visible, and the `visible` class starts the "
     "CSS transition. With `unobserve` this happens only once per element, and it is cheaper than a `scroll` "
     "listener.", ctx="dom")

_add("js_canvas", "js",
     ["Wie zeichne ich mit JavaScript auf ein Canvas?", "Rechteck und Kreis auf canvas zeichnen", "Canvas 2D-Kontext Beispiel"],
     ["How do I draw on a canvas with JavaScript?", "Draw a rectangle and a circle on a canvas", "Canvas 2D context example"],
     [H("""
        <canvas id="drawing" width="300" height="150"></canvas>
        """),
      J("""
        const canvas = document.querySelector("#drawing");
        const ctx = canvas.getContext("2d");

        ctx.fillStyle = "steelblue";
        ctx.fillRect(20, 20, 100, 60);

        ctx.beginPath();
        ctx.arc(200, 75, 40, 0, Math.PI * 2);
        ctx.fillStyle = "tomato";
        ctx.fill();
        """)],
     "`getContext(\"2d\")` liefert das Zeichenwerkzeug, `fillRect` zeichnet ein gefülltes Rechteck ab der Ecke 20, 20. "
     "`arc` beschreibt einen Kreis mit Mittelpunkt, Radius und Winkeln im Bogenmaß, und `fill` füllt ihn.",
     "`getContext(\"2d\")` returns the drawing context, and `fillRect` draws a filled rectangle starting at the corner "
     "20, 20. `arc` describes a circle with a center, a radius and angles in radians, and `fill` fills it.", ctx="dom")

_add("js_image_preview", "js",
     ["Wie zeige ich eine Vorschau eines ausgewählten Bildes an, bevor es hochgeladen wird?", "Bildvorschau beim Datei-Upload mit JavaScript", "URL.createObjectURL für ein Bild"],
     ["How do I show a preview of a selected image before uploading it?", "Image preview on file upload with JavaScript", "URL.createObjectURL for an image"],
     [H("""
        <label for="photo">⟦Bild auswählen|Choose an image⟧</label>
        <input type="file" id="photo" accept="image/*">
        <div id="preview"></div>
        """),
      J("""
        const photoInput = document.querySelector("#photo");
        const preview = document.querySelector("#preview");

        photoInput.addEventListener("change", () => {
          const file = photoInput.files[0];
          if (!file) {
            return;
          }
          const img = document.createElement("img");
          img.src = URL.createObjectURL(file);
          img.alt = "⟦Vorschau des ausgewählten Bildes|Preview of the selected image⟧";
          img.width = 300;
          img.addEventListener("load", () => URL.revokeObjectURL(img.src));
          preview.replaceChildren(img);
        });
        """)],
     "`files[0]` ist die gewählte Datei, und `URL.createObjectURL` erzeugt eine lokale Adresse dafür, ohne etwas "
     "hochzuladen. Sobald das Bild geladen ist, gibt `revokeObjectURL` den Speicher wieder frei, und "
     "`replaceChildren` ersetzt eine ältere Vorschau.",
     "`files[0]` is the chosen file, and `URL.createObjectURL` creates a local address for it without uploading "
     "anything. Once the image has loaded, `revokeObjectURL` frees the memory, and `replaceChildren` replaces an "
     "older preview.", ctx="dom")


# ============================================================================ JavaScript (Sprache, läuft auch in Node)
_add("js_reverse_array", "js",
     ["Wie drehe ich ein Array in JavaScript um?", "Array umdrehen in JavaScript", "Reihenfolge eines Arrays umkehren, ohne das Original zu ändern",
      "Wie kehre ich die Elemente eines Arrays um?"],
     ["How do I reverse an array in JavaScript?", "Reverse an array in JavaScript", "Reverse the order of an array without changing the original",
      "How do I flip the elements of an array?"],
     [J("""
        const numbers = [1, 2, 3, 4, 5];

        const reversed = [...numbers].reverse();
        console.log(reversed); // [5, 4, 3, 2, 1]
        console.log(numbers); // [1, 2, 3, 4, 5]
        """)],
     "`reverse()` ändert das Original-Array direkt, deshalb kopiert `[...numbers]` es vorher. In aktuellen Browsern "
     "und Node gibt es dafür auch `numbers.toReversed()`, das ebenfalls ein neues Array liefert.",
     "`reverse()` changes the original array in place, so `[...numbers]` copies it first. Current browsers and Node "
     "also offer `numbers.toReversed()`, which likewise returns a new array.", run=True,
     follow=(["Und wie drehe ich einen String um?", "Geht das auch mit Text?"],
             "Zerlege den String in Zeichen, drehe sie um und füge sie wieder zusammen:\n\n```javascript\n"
             "const word = \"Hallo\";\nconst reversedWord = [...word].reverse().join(\"\");\n"
             "console.log(reversedWord); // ollaH\n```\n\n"
             "Der Spread-Operator `[...word]` zerlegt nach Unicode-Zeichen und hält so viele Emojis zusammen, die "
             "`split(\"\")` zerreißt. Zusammengesetzte Emojis wie Flaggen oder Hauttöne trennt aber auch er; dafür "
             "gibt es `Intl.Segmenter`.",
             ["And how do I reverse a string?", "Does this also work with text?"],
             "Split the string into characters, reverse them and join them again:\n\n```javascript\n"
             "const word = \"Hello\";\nconst reversedWord = [...word].reverse().join(\"\");\n"
             "console.log(reversedWord); // olleH\n```\n\n"
             "The spread operator `[...word]` splits by Unicode code point and so keeps many emojis intact that "
             "`split(\"\")` breaks apart. It still splits combined emojis such as flags or skin tones; for those "
             "there is `Intl.Segmenter`."))

_add("js_map", "js",
     ["Wie verdopple ich alle Zahlen in einem Array mit map?", "Array.map in JavaScript erklärt", "Jedes Element eines Arrays umwandeln"],
     ["How do I double every number in an array with map?", "Array.map in JavaScript explained", "Transform every element of an array"],
     [J("""
        const prices = [10, 25, 40];

        const doubled = prices.map((price) => price * 2);
        console.log(doubled); // [20, 50, 80]

        const labels = prices.map((price) => `${price} €`);
        console.log(labels); // ["10 €", "25 €", "40 €"]
        """)],
     "`map` ruft die Funktion für jedes Element auf und sammelt die Rückgabewerte in einem neuen Array gleicher Länge. "
     "Das Original bleibt unverändert.",
     "`map` calls the function for every element and collects the return values in a new array of the same length. "
     "The original stays unchanged.", run=True)

_add("js_filter", "js",
     ["Wie filtere ich ein Array in JavaScript?", "Nur gerade Zahlen aus einem Array behalten", "Array.filter Beispiel mit Objekten"],
     ["How do I filter an array in JavaScript?", "Keep only the even numbers in an array", "Array.filter example with objects"],
     [J("""
        const numbers = [1, 2, 3, 4, 5, 6];
        const even = numbers.filter((n) => n % 2 === 0);
        console.log(even); // [2, 4, 6]

        const users = [
          { name: "Anna", age: 17 },
          { name: "Ben", age: 22 },
          { name: "Lena", age: 30 },
        ];
        const adults = users.filter((user) => user.age >= 18);
        console.log(adults.map((user) => user.name)); // ["Ben", "Lena"]
        """)],
     "`filter` behält nur die Elemente, für die die Funktion `true` zurückgibt, und liefert ein neues Array. "
     "`n % 2 === 0` prüft, ob eine Zahl gerade ist.",
     "`filter` keeps only the elements for which the function returns `true` and returns a new array. `n % 2 === 0` "
     "checks whether a number is even.", run=True)

_add("js_reduce", "js",
     ["Wie berechne ich die Summe eines Arrays mit reduce?", "Array.reduce in JavaScript erklärt", "Alle Zahlen in einem Array addieren"],
     ["How do I calculate the sum of an array with reduce?", "Array.reduce in JavaScript explained", "Add up all the numbers in an array"],
     [J("""
        const numbers = [4, 8, 15, 16, 23, 42];

        const sum = numbers.reduce((total, n) => total + n, 0);
        console.log(sum); // 108

        const max = numbers.reduce((a, b) => Math.max(a, b));
        console.log(max); // 42
        """)],
     "`reduce` führt die Elemente zu einem einzigen Wert zusammen, `total` ist das bisherige Zwischenergebnis. Der "
     "Startwert `0` sorgt dafür, dass auch ein leeres Array einfach 0 ergibt statt eines Fehlers.",
     "`reduce` combines the elements into a single value, and `total` is the running result. The start value `0` "
     "makes an empty array simply return 0 instead of throwing an error.", run=True)

_add("js_cart_total", "js",
     ["Wie berechne ich den Gesamtpreis eines Warenkorbs in JavaScript?", "Summe aus Preis mal Menge mit reduce", "Warenkorb-Summe aus einem Array von Objekten"],
     ["How do I calculate the total price of a shopping cart in JavaScript?", "Sum of price times quantity with reduce", "Cart total from an array of objects"],
     [J("""
        const cart = [
          { item: "⟦Buch|Book⟧", price: 12.5, quantity: 2 },
          { item: "⟦Stift|Pen⟧", price: 1.2, quantity: 5 },
          { item: "⟦Heft|Notebook⟧", price: 3, quantity: 1 },
        ];

        const total = cart.reduce((sum, entry) => sum + entry.price * entry.quantity, 0);
        console.log(total.toFixed(2)); // 34.00
        """)],
     "`reduce` addiert für jeden Eintrag Preis mal Menge zum Zwischenstand. `toFixed(2)` liefert einen String mit "
     "genau zwei Nachkommastellen für die Anzeige.",
     "`reduce` adds price times quantity of each entry to the running total. `toFixed(2)` returns a string with "
     "exactly two decimal places for display.", run=True)

_add("js_find", "js",
     ["Wie finde ich ein Objekt mit einer bestimmten ID in einem Array?", "Wie benutze ich Array.find?", "Erstes passendes Element in einem Array suchen"],
     ["How do I find an object with a specific ID in an array?", "Array.find in JavaScript", "Find the first matching element in an array"],
     [J("""
        const products = [
          { id: 1, name: "⟦Tisch|Table⟧" },
          { id: 2, name: "⟦Stuhl|Chair⟧" },
          { id: 3, name: "⟦Lampe|Lamp⟧" },
        ];

        const chair = products.find((product) => product.id === 2);
        console.log(chair.name); // ⟦Stuhl|Chair⟧

        const missing = products.find((product) => product.id === 99);
        console.log(missing); // undefined

        const index = products.findIndex((product) => product.id === 3);
        console.log(index); // 2
        """)],
     "`find` liefert das erste Element, für das die Funktion `true` ergibt, oder `undefined`, wenn keines passt. "
     "`findIndex` gibt stattdessen die Position zurück, bei keinem Treffer `-1`.",
     "`find` returns the first element for which the function returns `true`, or `undefined` if none matches. "
     "`findIndex` returns the position instead, and `-1` if there is no match.", run=True)

_add("js_sort_numbers", "js",
     ["Wie sortiere ich Zahlen in JavaScript richtig?", "Warum sortiert sort() meine Zahlen falsch?", "Array von Zahlen aufsteigend und absteigend sortieren"],
     ["How do I sort numbers correctly in JavaScript?", "Why does sort() sort my numbers wrong?", "Sort an array of numbers ascending and descending"],
     [J("""
        const numbers = [10, 1, 5, 100, 25];

        console.log([...numbers].sort()); // [1, 10, 100, 25, 5]

        const ascending = [...numbers].sort((a, b) => a - b);
        console.log(ascending); // [1, 5, 10, 25, 100]

        const descending = [...numbers].sort((a, b) => b - a);
        console.log(descending); // [100, 25, 10, 5, 1]
        """)],
     "Ohne Vergleichsfunktion sortiert `sort()` als Text, deshalb steht 100 vor 25. `(a, b) => a - b` sortiert "
     "numerisch aufsteigend, und weil `sort()` das Original ändert, wird vorher mit `[...numbers]` kopiert.",
     "Without a compare function `sort()` sorts as text, which is why 100 comes before 25. `(a, b) => a - b` sorts "
     "numerically ascending, and because `sort()` changes the original, `[...numbers]` copies it first.", run=True)

_add("js_sort_objects", "js",
     ["Wie sortiere ich ein Array von Objekten nach Namen?", "Strings mit Umlauten richtig sortieren mit localeCompare", "Objekte nach einer Eigenschaft sortieren"],
     ["How do I sort an array of objects by name?", "Sort strings with accents correctly using localeCompare", "Sort objects by a property"],
     [J("""
        const people = [
          { name: "Zoe", age: 31 },
          { name: "⟦Ömer|Émile⟧", age: 45 },
          { name: "anton", age: 22 },
        ];

        const byName = [...people].sort((a, b) => a.name.localeCompare(b.name, "⟦de|en⟧"));
        console.log(byName.map((p) => p.name)); // ["anton", "⟦Ömer|Émile⟧", "Zoe"]

        const byAge = [...people].sort((a, b) => a.age - b.age);
        console.log(byAge.map((p) => p.age)); // [22, 31, 45]
        """)],
     "`localeCompare` vergleicht Texte nach den Regeln der Sprache, sortiert Buchstaben wie ⟦Ö|É⟧ also korrekt ein "
     "und achtet nicht auf die reine Zeichennummer. Für Zahlen reicht die Differenz `a.age - b.age`.",
     "`localeCompare` compares text by the rules of the language, so letters like ⟦Ö|É⟧ are sorted correctly instead "
     "of by their raw character code. For numbers, the difference `a.age - b.age` is enough.", run=True)

_add("js_unique", "js",
     ["Wie entferne ich doppelte Werte aus einem Array?", "Duplikate aus einem Array löschen in JavaScript", "Array mit eindeutigen Werten mit Set"],
     ["How do I remove duplicate values from an array?", "Remove duplicates from an array in JavaScript", "Array with unique values using Set"],
     [J("""
        const tags = ["html", "css", "html", "js", "css"];

        const unique = [...new Set(tags)];
        console.log(unique); // ["html", "css", "js"]
        """)],
     "Ein `Set` speichert jeden Wert nur einmal, und der Spread-Operator macht daraus wieder ein Array. Die "
     "Reihenfolge des ersten Auftretens bleibt dabei erhalten.",
     "A `Set` stores each value only once, and the spread operator turns it back into an array. The order of first "
     "appearance is preserved.", run=True)

_add("js_template_strings", "js",
     ["Wie benutze ich Template-Strings in JavaScript?", "Variablen in einen String einsetzen mit Backticks", "Mehrzeilige Strings in JavaScript"],
     ["How do I use template strings in JavaScript?", "Insert variables into a string with backticks", "Multi-line strings in JavaScript"],
     [J("""
        const name = "Anna";
        const items = 3;

        console.log(`⟦Hallo|Hello⟧ ${name}, ⟦du hast|you have⟧ ${items} ⟦Artikel im Warenkorb.|items in your cart.⟧`); // ⟦Hallo|Hello⟧ Anna, ⟦du hast|you have⟧ 3 ⟦Artikel im Warenkorb.|items in your cart.⟧
        console.log(`2 + 3 = ${2 + 3}`); // 2 + 3 = 5

        const html = `
          <li>${name}</li>
        `;
        console.log(html.trim()); // <li>Anna</li>
        """)],
     "Template-Strings stehen in Backticks, und `${...}` setzt beliebige Ausdrücke ein. Sie dürfen über mehrere Zeilen "
     "gehen, ohne dass du `\\n` schreiben musst.",
     "Template strings use backticks, and `${...}` inserts any expression. They can span several lines without "
     "writing `\\n`.", run=True)

_add("js_arrow_functions", "js",
     ["Wie schreibe ich Pfeilfunktionen in JavaScript?", "Arrow Functions erklärt", "Unterschied zwischen function und Pfeilfunktion"],
     ["How do I write arrow functions in JavaScript?", "Arrow functions explained", "Difference between function and an arrow function"],
     [J("""
        function add(a, b) {
          return a + b;
        }

        const addArrow = (a, b) => a + b;
        const square = (x) => x * x;
        const makeUser = (name) => ({ name, active: true });

        console.log(add(2, 3)); // 5
        console.log(addArrow(2, 3)); // 5
        console.log(square(4)); // 16
        console.log(makeUser("Ben")); // { name: "Ben", active: true }
        """)],
     "Besteht der Körper nur aus einem Ausdruck, gibt die Pfeilfunktion ihn ohne `return` zurück, ein Objekt muss "
     "dann in Klammern stehen. Pfeilfunktionen haben kein eigenes `this`, deshalb passen sie gut für Callbacks, aber "
     "nicht als Objektmethoden.",
     "If the body is a single expression, the arrow function returns it without `return`, and an object must then be "
     "wrapped in parentheses. Arrow functions have no `this` of their own, so they suit callbacks but not object "
     "methods.", run=True)

_add("js_let_const", "js",
     ["Was ist der Unterschied zwischen let, const und var?", "Wann benutze ich const und wann let?", "Variablen deklarieren in modernem JavaScript"],
     ["What is the difference between let, const and var?", "When do I use const and when let?", "Declaring variables in modern JavaScript"],
     [J("""
        const pi = 3.14159;
        console.log(pi * 2); // 6.28318

        let score = 0;
        score += 10;
        console.log(score); // 10

        const list = [1, 2];
        list.push(3);
        console.log(list); // [1, 2, 3]

        if (true) {
          const insideBlock = "⟦nur hier sichtbar|only visible here⟧";
          console.log(insideBlock); // ⟦nur hier sichtbar|only visible here⟧
        }
        console.log(typeof insideBlock); // undefined
        """)],
     "`const` verbietet eine neue Zuweisung, der Inhalt eines Arrays oder Objekts darf sich aber ändern. `let` ist für "
     "Werte, die neu zugewiesen werden, und beide gelten nur im umgebenden Block; `var` ist veraltet, weil es "
     "funktionsweit gilt.",
     "`const` prevents reassignment, but the contents of an array or object may still change. `let` is for values "
     "that get reassigned, and both are scoped to the surrounding block; `var` is outdated because it is "
     "function-scoped.", run=True)

_add("js_equality", "js",
     ["Was ist der Unterschied zwischen == und === in JavaScript?", "Warum sollte ich === statt == verwenden?", "Strikter Vergleich in JavaScript"],
     ["What is the difference between == and === in JavaScript?", "Why should I use === instead of ==?", "Strict equality in JavaScript"],
     [J("""
        console.log(5 == "5"); // true
        console.log(5 === "5"); // false
        console.log(0 == false); // true
        console.log(0 === false); // false
        console.log(null == undefined); // true
        console.log(null === undefined); // false
        """)],
     "`==` wandelt die Typen vor dem Vergleich um, was zu überraschenden Ergebnissen führt. `===` vergleicht Wert und "
     "Typ ohne Umwandlung und ist deshalb fast immer die richtige Wahl.",
     "`==` converts the types before comparing, which leads to surprising results. `===` compares value and type "
     "without conversion, so it is almost always the right choice.", run=True)

_add("js_destructuring", "js",
     ["Wie funktioniert Destrukturierung in JavaScript?", "Werte aus einem Objekt in Variablen holen", "Array- und Objekt-Destrukturierung Beispiel"],
     ["How does destructuring work in JavaScript?", "Get values from an object into variables", "Array and object destructuring example"],
     [J("""
        const user = { name: "Lena", age: 29, city: "⟦Köln|Leeds⟧" };
        const { name, age } = user;
        console.log(name, age); // Lena 29

        const { city: hometown, country = "⟦unbekannt|unknown⟧" } = user;
        console.log(hometown, country); // ⟦Köln|Leeds⟧ ⟦unbekannt|unknown⟧

        const [first, , third] = [10, 20, 30];
        console.log(first, third); // 10 30

        let a = 1;
        let b = 2;
        [a, b] = [b, a];
        console.log(a, b); // 2 1
        """)],
     "Bei Objekten zählen die Namen der Eigenschaften, bei Arrays die Position. Mit `city: hometown` benennst du um, "
     "mit `= \"⟦unbekannt|unknown⟧\"` setzt du einen Standardwert, und `[a, b] = [b, a]` tauscht zwei Variablen.",
     "For objects the property names matter, for arrays the position. `city: hometown` renames, `= "
     "\"⟦unbekannt|unknown⟧\"` sets a default value, and `[a, b] = [b, a]` swaps two variables.", run=True)

_add("js_spread", "js",
     ["Wie füge ich zwei Arrays in JavaScript zusammen?", "Spread-Operator für Arrays und Objekte", "Objekte zusammenführen und kopieren mit ..."],
     ["How do I merge two arrays in JavaScript?", "Spread operator for arrays and objects", "Merge and copy objects with ..."],
     [J("""
        const fruits = ["⟦Apfel|apple⟧", "⟦Birne|pear⟧"];
        const vegetables = ["⟦Karotte|carrot⟧"];
        const all = [...fruits, ...vegetables];
        console.log(all); // ["⟦Apfel|apple⟧", "⟦Birne|pear⟧", "⟦Karotte|carrot⟧"]

        const defaults = { theme: "light", fontSize: 16 };
        const userSettings = { fontSize: 20 };
        const settings = { ...defaults, ...userSettings };
        console.log(settings); // { theme: "light", fontSize: 20 }
        """)],
     "`...` entpackt die Elemente eines Arrays oder die Eigenschaften eines Objekts in ein neues. Bei gleichen "
     "Schlüsseln gewinnt der hintere Wert, ideal für Standardwerte mit Überschreibungen.",
     "`...` unpacks an array's elements or an object's properties into a new one. With duplicate keys the later value "
     "wins, which is ideal for defaults with overrides.", run=True)

_add("js_optional_chaining", "js",
     ["Was bedeuten ?. und ?? in JavaScript?", "Optional Chaining und Nullish Coalescing", "Wie greife ich sicher auf verschachtelte Eigenschaften zu?"],
     ["What do ?. and ?? mean in JavaScript?", "Optional chaining and nullish coalescing", "How do I safely access nested properties?"],
     [J("""
        const order = { customer: { name: "Tom" } };

        console.log(order.customer?.name); // Tom
        console.log(order.shipping?.address); // undefined

        const count = 0;
        console.log(count || 10); // 10
        console.log(count ?? 10); // 0
        """)],
     "`?.` bricht ab und liefert `undefined`, wenn der Teil davor `null` oder `undefined` ist, statt einen Fehler zu "
     "werfen. `??` nimmt den Ersatzwert nur bei `null` oder `undefined`, während `||` auch bei `0` oder `\"\"` "
     "ersetzt.",
     "`?.` stops and returns `undefined` if the part before it is `null` or `undefined`, instead of throwing. `??` only "
     "uses the fallback for `null` or `undefined`, while `||` also replaces `0` or `\"\"`.", run=True)


_add("js_class", "js",
     ["Wie schreibe ich eine Klasse in JavaScript?", "Klassen mit constructor und Methoden in JavaScript", "Objektorientierung in JavaScript mit class"],
     ["How do I write a class in JavaScript?", "Classes with a constructor and methods in JavaScript", "Object-oriented programming in JavaScript with class"],
     [J("""
        class BankAccount {
          #balance = 0;

          constructor(owner) {
            this.owner = owner;
          }

          deposit(amount) {
            if (amount <= 0) {
              throw new Error("⟦Betrag muss positiv sein|Amount must be positive⟧");
            }
            this.#balance += amount;
          }

          get balance() {
            return this.#balance;
          }
        }

        const account = new BankAccount("Anna");
        account.deposit(50);
        account.deposit(25);
        console.log(account.owner, account.balance); // Anna 75
        """)],
     "Der `constructor` läuft bei `new` und setzt die Startwerte, Methoden stehen direkt im Klassenkörper. `#balance` "
     "ist ein privates Feld, das nur innerhalb der Klasse lesbar ist, und der Getter `balance` gibt es kontrolliert "
     "nach außen.",
     "The `constructor` runs on `new` and sets the initial values, and methods are written directly in the class "
     "body. `#balance` is a private field that can only be read inside the class, and the `balance` getter exposes "
     "it in a controlled way.", run=True)

_add("js_inheritance", "js",
     ["Wie funktioniert Vererbung mit extends in JavaScript?", "Klasse von einer anderen Klasse erben lassen", "super() in JavaScript-Klassen"],
     ["How does inheritance with extends work in JavaScript?", "Make one class inherit from another", "super() in JavaScript classes"],
     [J("""
        class Animal {
          constructor(name) {
            this.name = name;
          }

          speak() {
            return `${this.name} ⟦macht ein Geräusch.|makes a sound.⟧`;
          }
        }

        class Dog extends Animal {
          speak() {
            return `${this.name} ⟦bellt.|barks.⟧`;
          }
        }

        const animal = new Animal("⟦Tier|Animal⟧");
        const dog = new Dog("Bello");
        console.log(animal.speak()); // ⟦Tier macht ein Geräusch.|Animal makes a sound.⟧
        console.log(dog.speak()); // ⟦Bello bellt.|Bello barks.⟧
        console.log(dog instanceof Animal); // true
        """)],
     "`extends` übernimmt alle Methoden der Elternklasse, und `Dog` überschreibt hier nur `speak`. Hätte `Dog` einen "
     "eigenen `constructor`, müsste er zuerst `super(name)` aufrufen, bevor er `this` benutzt.",
     "`extends` inherits all methods of the parent class, and `Dog` only overrides `speak` here. If `Dog` had its own "
     "`constructor`, it would have to call `super(name)` before using `this`.", run=True)

_add("js_promise", "js",
     ["Wie erstelle ich ein Promise in JavaScript?", "Promise mit resolve und reject Beispiel", "Was ist ein Promise und wie benutze ich then und catch?"],
     ["How do I create a promise in JavaScript?", "Promise with resolve and reject example", "What is a promise and how do I use then and catch?"],
     [J("""
        function rollDice() {
          return new Promise((resolve, reject) => {
            setTimeout(() => {
              const value = Math.floor(Math.random() * 6) + 1;
              if (value === 1) {
                reject(new Error("⟦Eine Eins, verloren!|A one, you lose!⟧"));
              } else {
                resolve(value);
              }
            }, 500);
          });
        }

        rollDice()
          .then((value) => console.log("⟦Gewürfelt:|Rolled:⟧", value))
          .catch((error) => console.error(error.message))
          .finally(() => console.log("⟦Fertig|Done⟧"));
        """)],
     "Ein Promise steht für ein Ergebnis, das erst später feststeht: `resolve` meldet Erfolg, `reject` einen Fehler. "
     "`then` bekommt den Wert, `catch` den Fehler, und `finally` läuft in beiden Fällen.",
     "A promise stands for a result that is only known later: `resolve` reports success and `reject` an error. "
     "`then` receives the value, `catch` the error, and `finally` runs in both cases.")

_add("js_async_await", "js",
     ["Wie benutze ich async und await mit try/catch?", "Fehlerbehandlung bei async/await", "Asynchronen Code lesbar schreiben mit await"],
     ["How do I use async and await with try/catch?", "Error handling with async/await", "Write readable asynchronous code with await"],
     [J("""
        const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

        async function loadProfile(id) {
          await wait(100);
          if (id < 1) {
            throw new Error("⟦Ungültige ID|Invalid ID⟧");
          }
          return { id, name: "⟦Gast|Guest⟧" };
        }

        async function main() {
          try {
            const profile = await loadProfile(1);
            console.log(profile.name); // ⟦Gast|Guest⟧
            await loadProfile(0);
          } catch (error) {
            console.error(`⟦Fehler|Error⟧: ${error.message}`); // ⟦Fehler: Ungültige ID|Error: Invalid ID⟧
          }
        }

        main();
        """)],
     "`await` pausiert die `async`-Funktion, bis das Promise erfüllt ist, und liefert dessen Wert. Ein abgelehntes "
     "Promise wird an dieser Stelle zu einem normalen Fehler, den `try`/`catch` abfängt.",
     "`await` pauses the `async` function until the promise settles and returns its value. A rejected promise turns "
     "into a regular error at that point, which `try`/`catch` handles.", run=True)

_add("js_promise_all", "js",
     ["Wie führe ich mehrere asynchrone Aufgaben gleichzeitig aus?", "Was macht Promise.all und wann brauche ich es?", "Mehrere fetch-Aufrufe parallel abwarten"],
     ["How do I run several asynchronous tasks at the same time?", "Promise.all in JavaScript", "Wait for several fetch calls in parallel"],
     [J("""
        const delay = (value, ms) => new Promise((resolve) => setTimeout(() => resolve(value), ms));

        async function main() {
          const start = Date.now();
          const results = await Promise.all([delay("A", 300), delay("B", 100), delay("C", 200)]);
          console.log(results); // ["A", "B", "C"]
          console.log(Date.now() - start < 500); // true

          const settled = await Promise.allSettled([delay("ok", 50), Promise.reject(new Error("⟦kaputt|broken⟧"))]);
          console.log(settled.map((r) => r.status)); // ["fulfilled", "rejected"]
        }

        main();
        """)],
     "Die drei Aufgaben laufen ab dem Aufruf von `delay(...)` bereits parallel. `Promise.all` wartet auf alle und "
     "liefert die Ergebnisse in der ursprünglichen Reihenfolge, die Gesamtzeit entspricht also der langsamsten "
     "Aufgabe. Schlägt eine fehl, scheitert `Promise.all` sofort, "
     "während `Promise.allSettled` auf alle wartet und jeden Status meldet.",
     "The three tasks already run in parallel once `delay(...)` is called; `Promise.all` waits for all of them and "
     "returns the results in the original order, so the total time equals the slowest task. If one fails, "
     "`Promise.all` rejects immediately, while `Promise.allSettled` waits for all of "
     "them and reports each status.", run=True)

_add("js_json", "js",
     ["Wie wandle ich ein Objekt in JSON um und zurück?", "JSON.stringify und JSON.parse erklärt", "JSON in JavaScript verarbeiten"],
     ["How do I convert an object to JSON and back?", "JSON.stringify and JSON.parse explained", "Working with JSON in JavaScript"],
     [J("""
        const book = { title: "⟦Der kleine Drache|The Little Dragon⟧", pages: 120, tags: ["⟦Kinder|kids⟧", "⟦Abenteuer|adventure⟧"] };

        const json = JSON.stringify(book);
        console.log(json); // {"title":"⟦Der kleine Drache|The Little Dragon⟧","pages":120,"tags":["⟦Kinder|kids⟧","⟦Abenteuer|adventure⟧"]}

        const copy = JSON.parse(json);
        console.log(copy.pages + 1); // 121

        console.log(JSON.stringify({ a: 1, b: [2, 3] }, null, 2));
        """)],
     "`JSON.stringify` macht aus einem Objekt einen Text, `JSON.parse` liest ihn wieder ein. Mit dem dritten Argument "
     "`2` wird das JSON mit zwei Leerzeichen eingerückt und gut lesbar; Funktionen und `undefined` gehen dabei "
     "verloren.",
     "`JSON.stringify` turns an object into text, and `JSON.parse` reads it back. The third argument `2` indents the "
     "JSON with two spaces for readability; functions and `undefined` are lost in the process.",
     run='{"title":"⟦Der kleine Drache|The Little Dragon⟧","pages":120,"tags":["⟦Kinder|kids⟧","⟦Abenteuer|adventure⟧"]}\n121\n'
         '{\n  "a": 1,\n  "b": [\n    2,\n    3\n  ]\n}')

_add("js_json_safe_parse", "js",
     ["Wie fange ich Fehler bei JSON.parse ab?", "Ungültiges JSON sicher einlesen", "JSON.parse wirft SyntaxError, was tun?"],
     ["How do I catch errors from JSON.parse?", "Parse invalid JSON safely", "JSON.parse throws a SyntaxError, what should I do?"],
     [J("""
        function safeParse(text, fallback = null) {
          try {
            return JSON.parse(text);
          } catch (error) {
            if (error instanceof SyntaxError) {
              return fallback;
            }
            throw error;
          }
        }

        console.log(safeParse('{"ok": true}')); // { ok: true }
        console.log(safeParse("{kaputt}")); // null
        console.log(safeParse("", [])); // []
        """)],
     "`JSON.parse` wirft bei ungültigem Text einen `SyntaxError`, den `try`/`catch` abfängt. Andere Fehler werden "
     "weitergeworfen, damit echte Programmfehler nicht still verschwinden.",
     "`JSON.parse` throws a `SyntaxError` on invalid text, which `try`/`catch` handles. Other errors are rethrown so "
     "real bugs do not disappear silently.", run=True)

_add("js_custom_error", "js",
     ["Wie werfe ich einen eigenen Fehler in JavaScript?", "Eigene Fehlerklasse mit extends Error", "throw new Error und try catch finally erklärt"],
     ["How do I throw my own error in JavaScript?", "Custom error class with extends Error", "throw new Error and try catch finally explained"],
     [J("""
        class ValidationError extends Error {
          constructor(field, message) {
            super(message);
            this.name = "ValidationError";
            this.field = field;
          }
        }

        function checkAge(age) {
          if (!Number.isInteger(age) || age < 0) {
            throw new ValidationError("age", "⟦Alter muss eine ganze Zahl ab 0 sein|Age must be a whole number from 0⟧");
          }
          return age;
        }

        try {
          checkAge(-3);
        } catch (error) {
          if (error instanceof ValidationError) {
            console.log(`${error.field}: ${error.message}`); // age: ⟦Alter muss eine ganze Zahl ab 0 sein|Age must be a whole number from 0⟧
          } else {
            throw error;
          }
        } finally {
          console.log("⟦Prüfung beendet|Check finished⟧"); // ⟦Prüfung beendet|Check finished⟧
        }
        """)],
     "`throw` bricht die Funktion ab und springt zum nächsten passenden `catch`. Eine eigene Fehlerklasse lässt sich "
     "mit `instanceof` gezielt erkennen, und `finally` läuft immer, ob ein Fehler auftrat oder nicht.",
     "`throw` stops the function and jumps to the nearest matching `catch`. A custom error class can be recognized "
     "precisely with `instanceof`, and `finally` always runs, whether an error occurred or not.", run=True)

_add("js_string_methods", "js",
     ["Welche wichtigen String-Methoden gibt es in JavaScript?", "Text in Großbuchstaben umwandeln und Leerzeichen am Anfang und Ende entfernen", "split, join, includes und replace in JavaScript"],
     ["What are the important string methods in JavaScript?", "Convert text to uppercase and trim surrounding spaces", "split, join, includes and replace in JavaScript"],
     [J("""
        const text = "  ⟦Hallo schöne Welt|Hello wonderful world⟧  ";

        console.log(text.trim()); // ⟦Hallo schöne Welt|Hello wonderful world⟧
        console.log(text.trim().toUpperCase()); // ⟦HALLO SCHÖNE WELT|HELLO WONDERFUL WORLD⟧
        console.log(text.includes("⟦Welt|world⟧")); // true
        console.log(text.trim().split(" ")); // ⟦["Hallo", "schöne", "Welt"]|["Hello", "wonderful", "world"]⟧
        console.log(["a", "b", "c"].join("-")); // a-b-c
        console.log("2025-03-14".replaceAll("-", ".")); // 2025.03.14
        console.log("JavaScript".slice(0, 4)); // Java
        """)],
     "Strings sind unveränderlich, jede Methode gibt einen neuen String zurück. `includes` prüft auf einen Teilstring, "
     "`split` zerlegt in ein Array und `join` fügt ein Array wieder zusammen. `trim()` entfernt Leerzeichen an den "
     "Rändern, `replaceAll(\" \", \"\")` alle.",
     "Strings are immutable, so every method returns a new string. `includes` checks for a substring, `split` breaks "
     "it into an array and `join` puts an array back together. `trim()` removes spaces at both ends, "
     "`replaceAll(\" \", \"\")` removes all of them.", run=True)

_add("js_capitalize", "js",
     ["Wie mache ich den ersten Buchstaben eines Strings groß?", "Ersten Buchstaben großschreiben in JavaScript", "Jedes Wort mit großem Anfangsbuchstaben schreiben"],
     ["How do I capitalize the first letter of a string?", "Uppercase the first letter in JavaScript", "Capitalize every word in a string"],
     [J("""
        const capitalize = (word) => word.charAt(0).toUpperCase() + word.slice(1);

        console.log(capitalize("⟦banane|banana⟧")); // ⟦Banane|Banana⟧

        const titleCase = (sentence) => sentence.split(" ").map(capitalize).join(" ");
        console.log(titleCase("⟦der schnelle fuchs|the quick fox⟧")); // ⟦Der Schnelle Fuchs|The Quick Fox⟧
        """)],
     "`charAt(0).toUpperCase()` macht den ersten Buchstaben groß, `slice(1)` hängt den Rest unverändert an. Für jedes "
     "Wort zerlegt `split` den Satz, `map` wendet die Funktion an und `join` fügt ihn wieder zusammen.",
     "`charAt(0).toUpperCase()` uppercases the first letter, and `slice(1)` appends the rest unchanged. For every "
     "word, `split` breaks up the sentence, `map` applies the function and `join` puts it back together.", run=True)

_add("js_palindrome", "js",
     ["Wie prüfe ich, ob ein Wort ein Palindrom ist?", "Palindrom-Check in JavaScript", "Funktion, die prüft, ob ein Text rückwärts gleich ist"],
     ["How do I check whether a word is a palindrome?", "Palindrome check in JavaScript", "Function that checks whether text reads the same backwards"],
     [J("""
        function isPalindrome(text) {
          const clean = text.toLowerCase().replace(/[^a-z0-9äöüß]/g, "");
          return clean === [...clean].reverse().join("");
        }

        console.log(isPalindrome("Anna")); // true
        console.log(isPalindrome("⟦Reliefpfeiler|Was it a car or a cat I saw?⟧")); // true
        console.log(isPalindrome("⟦Hallo|Hello⟧")); // false
        """)],
     "Zuerst werden Groß- und Kleinschreibung, Leerzeichen und Satzzeichen entfernt, dann wird der Text mit seiner "
     "Umkehrung verglichen. Der reguläre Ausdruck behält nur Buchstaben und Ziffern.",
     "First the case, spaces and punctuation are removed, then the text is compared with its reverse. The regular "
     "expression keeps only letters and digits.", run=True)

_add("js_word_count", "js",
     ["Wie zähle ich, wie oft jedes Wort in einem Text vorkommt?", "Worthäufigkeit mit reduce in JavaScript", "Wörter in einem String zählen"],
     ["How do I count how often each word appears in a text?", "Word frequency with reduce in JavaScript", "Count the words in a string"],
     [J("""
        const text = "⟦der hund und der ball und der garten|the dog and the ball and the garden⟧";
        const words = text.split(/\\s+/);

        console.log(words.length); // 8

        const counts = words.reduce((acc, word) => {
          acc[word] = (acc[word] ?? 0) + 1;
          return acc;
        }, {});
        console.log(counts); // ⟦{ der: 3, hund: 1, und: 2, ball: 1, garten: 1 }|{ the: 3, dog: 1, and: 2, ball: 1, garden: 1 }⟧
        """)],
     "`split(/\\s+/)` trennt an beliebig vielen Leerzeichen, `words.length` ist die Wortzahl. `reduce` baut ein Objekt "
     "auf, in dem jedes Wort als Schlüssel seine Anzahl speichert.",
     "`split(/\\s+/)` splits on any run of whitespace, and `words.length` is the word count. `reduce` builds an object "
     "in which each word is a key that stores its count.", run=True)

_add("js_group_by", "js",
     ["Wie gruppiere ich ein Array von Objekten nach einer Eigenschaft?", "Wie mache ich ein Group-by in JavaScript?", "Produkte nach Kategorie gruppieren"],
     ["How do I group an array of objects by a property?", "Group by in JavaScript", "Group products by category"],
     [J("""
        const products = [
          { name: "⟦Apfel|Apple⟧", category: "⟦Obst|fruit⟧" },
          { name: "⟦Lauch|Leek⟧", category: "⟦Gemüse|vegetables⟧" },
          { name: "⟦Birne|Pear⟧", category: "⟦Obst|fruit⟧" },
        ];

        const byCategory = products.reduce((groups, product) => {
          (groups[product.category] ??= []).push(product.name);
          return groups;
        }, {});

        console.log(byCategory); // ⟦{ Obst: ["Apfel", "Birne"], "Gemüse": ["Lauch"] }|{ fruit: ["Apple", "Pear"], vegetables: ["Leek"] }⟧
        """)],
     "`??=` legt für jede neue Kategorie ein leeres Array an, danach wird der Name hineingeschoben. In aktuellen "
     "Umgebungen erledigt `Object.groupBy(products, (p) => p.category)` dasselbe mit ganzen Objekten.",
     "`??=` creates an empty array for each new category, and then the name is pushed into it. In current "
     "environments, `Object.groupBy(products, (p) => p.category)` does the same with whole objects.", run=True)

_add("js_object_loop", "js",
     ["Wie durchlaufe ich alle Schlüssel und Werte eines Objekts?", "Object.entries mit for...of", "Über ein Objekt iterieren in JavaScript"],
     ["How do I loop over all keys and values of an object?", "Object.entries with for...of", "Iterate over an object in JavaScript"],
     [J("""
        const stock = { ⟦aepfel|apples⟧: 12, ⟦birnen|pears⟧: 0, ⟦kirschen|cherries⟧: 30 };

        for (const [fruit, amount] of Object.entries(stock)) {
          console.log(`${fruit}: ${amount}`);
        }

        console.log(Object.keys(stock).length); // 3
        """)],
     "`Object.entries` liefert ein Array aus Paaren `[Schlüssel, Wert]`, das `for...of` mit Destrukturierung "
     "durchläuft. `Object.keys` und `Object.values` geben nur die Schlüssel oder nur die Werte.",
     "`Object.entries` returns an array of `[key, value]` pairs, which `for...of` walks through with destructuring. "
     "`Object.keys` and `Object.values` return only the keys or only the values.",
     run="⟦aepfel|apples⟧: 12\n⟦birnen|pears⟧: 0\n⟦kirschen|cherries⟧: 30\n3")

_add("js_loops", "js",
     ["Wie durchlaufe ich ein Array in JavaScript?", "Was ist der Unterschied zwischen for...of, forEach und der for-Schleife?", "Welche Schleife nehme ich für Arrays?"],
     ["How do I loop through an array in JavaScript?", "for...of, forEach and the classic for loop", "Which loop should I use for arrays?"],
     [J("""
        const colors = ["⟦rot|red⟧", "⟦grün|green⟧", "⟦blau|blue⟧"];

        for (const color of colors) {
          console.log(color);
        }

        colors.forEach((color, index) => {
          console.log(index, color);
        });

        for (let i = colors.length - 1; i >= 0; i--) {
          console.log(colors[i]);
        }
        """)],
     "`for...of` ist die lesbarste Wahl und erlaubt `break`, `forEach` liefert zusätzlich den Index. Die klassische "
     "`for`-Schleife lohnt sich, wenn du rückwärts oder in Schritten zählen willst.",
     "`for...of` is the most readable choice and allows `break`, while `forEach` also gives you the index. The classic "
     "`for` loop is worth it when you want to count backwards or in steps.",
     run="⟦rot|red⟧\n⟦grün|green⟧\n⟦blau|blue⟧\n0 ⟦rot|red⟧\n1 ⟦grün|green⟧\n2 ⟦blau|blue⟧\n⟦blau|blue⟧\n⟦grün|green⟧\n⟦rot|red⟧")


_add("js_random_int", "js",
     ["Wie erzeuge ich eine zufällige ganze Zahl zwischen zwei Werten?", "Zufallszahl zwischen 1 und 10 in JavaScript", "Math.random für einen Würfel"],
     ["How do I generate a random whole number between two values?", "Random number between 1 and 10 in JavaScript", "Math.random for a dice roll"],
     [J("""
        function randomInt(min, max) {
          return Math.floor(Math.random() * (max - min + 1)) + min;
        }

        const dice = randomInt(1, 6);
        console.log(dice >= 1 && dice <= 6); // true

        const colors = ["⟦rot|red⟧", "⟦grün|green⟧", "⟦blau|blue⟧"];
        const randomColor = colors[randomInt(0, colors.length - 1)];
        console.log(colors.includes(randomColor)); // true
        """)],
     "`Math.random()` liefert eine Zahl von 0 bis unter 1, die Formel skaliert sie auf den Bereich und `Math.floor` "
     "rundet ab, sodass `min` und `max` beide vorkommen können. Für Passwörter oder Tokens nimm stattdessen "
     "`crypto.getRandomValues`.",
     "`Math.random()` returns a number from 0 up to but not including 1, the formula scales it to the range, and "
     "`Math.floor` rounds down so that both `min` and `max` can occur. For passwords or tokens, use "
     "`crypto.getRandomValues` instead.", run=True)

_add("js_number_format", "js",
     ["Wie formatiere ich einen Preis als Euro mit JavaScript?", "Zahl mit Tausenderpunkt und zwei Nachkommastellen ausgeben", "Intl.NumberFormat für Währungen"],
     ["How do I format a price as currency with JavaScript?", "Print a number with thousands separators and two decimals", "Intl.NumberFormat for currencies"],
     [J("""
        const price = 1234.5;

        const formatted = new Intl.NumberFormat("⟦de-DE|en-US⟧", { style: "currency", currency: "⟦EUR|USD⟧" }).format(price);
        console.log(formatted); // ⟦1.234,50 €|$1,234.50⟧

        console.log((0.1 + 0.2).toFixed(2)); // 0.30
        """)],
     "`Intl.NumberFormat` setzt Tausendertrennzeichen, Dezimalzeichen und Währungssymbol passend zur Sprache. "
     "`toFixed(2)` liefert einen String mit zwei Nachkommastellen, eignet sich also für die Anzeige, nicht zum "
     "Weiterrechnen.",
     "`Intl.NumberFormat` uses the thousands separator, decimal mark and currency symbol of the given locale. "
     "`toFixed(2)` returns a string with two decimal places, so it is meant for display, not for further math.",
     run=True)

_add("js_date_format", "js",
     ["Wie formatiere ich ein Datum in JavaScript?", "Datum als TT.MM.JJJJ ausgeben", "toLocaleDateString Beispiel"],
     ["How do I format a date in JavaScript?", "Print a date as MM/DD/YYYY", "toLocaleDateString example"],
     [J("""
        const date = new Date(2025, 2, 14);

        console.log(date.toLocaleDateString("⟦de-DE|en-US⟧")); // ⟦14.3.2025|3/14/2025⟧
        console.log(date.toLocaleDateString("⟦de-DE|en-US⟧", { day: "2-digit", month: "2-digit", year: "numeric" })); // ⟦14.03.2025|03/14/2025⟧
        console.log(date.toLocaleDateString("⟦de-DE|en-US⟧", { weekday: "long", day: "numeric", month: "long" })); // ⟦Freitag, 14. März|Friday, March 14⟧
        """)],
     "Achtung: Bei `new Date(Jahr, Monat, Tag)` zählen die Monate ab 0, die 2 steht also für März. "
     "`toLocaleDateString` formatiert passend zur Sprache, und die Optionen legen fest, welche Teile wie erscheinen.",
     "Careful: in `new Date(year, month, day)` months start at 0, so 2 means March. `toLocaleDateString` formats the "
     "date for the locale, and the options decide which parts appear and how.", run=True)

_add("js_days_between", "js",
     ["Wie berechne ich die Anzahl der Tage zwischen zwei Daten?", "Differenz zwischen zwei Daten in Tagen berechnen", "Tage bis zu einem Datum ausrechnen"],
     ["How do I calculate the number of days between two dates?", "Difference between two dates in days in JavaScript", "Work out the days until a date"],
     [J("""
        function daysBetween(a, b) {
          const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
          const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
          return Math.round((utcB - utcA) / 86400000);
        }

        console.log(daysBetween(new Date(2025, 0, 1), new Date(2025, 11, 31))); // 364
        console.log(daysBetween(new Date(2025, 2, 29), new Date(2025, 2, 31))); // 2
        """)],
     "Die Funktion rechnet beide Tage in UTC um, damit eine Zeitumstellung das Ergebnis nicht um eine Stunde "
     "verfälscht. 86400000 sind die Millisekunden eines Tages.",
     "The function converts both days to UTC so a daylight saving change cannot skew the result by an hour. 86400000 "
     "is the number of milliseconds in a day.", run=True)

_add("js_max_min", "js",
     ["Wie finde ich die größte und kleinste Zahl in einem Array?", "Maximum und Minimum eines Arrays in JavaScript", "Math.max mit einem Array benutzen"],
     ["How do I find the largest and smallest number in an array?", "Maximum and minimum of an array in JavaScript", "Use Math.max with an array"],
     [J("""
        const temperatures = [12, -3, 25, 8, 17];

        console.log(Math.max(...temperatures)); // 25
        console.log(Math.min(...temperatures)); // -3

        const average = temperatures.reduce((sum, t) => sum + t, 0) / temperatures.length;
        console.log(average); // 11.8
        """)],
     "`Math.max` und `Math.min` erwarten einzelne Zahlen, der Spread-Operator `...` packt das Array dafür aus. Der "
     "Durchschnitt ist die Summe geteilt durch die Anzahl.",
     "`Math.max` and `Math.min` expect separate numbers, so the spread operator `...` unpacks the array. The average "
     "is the sum divided by the count.", run=True)

_add("js_some_every", "js",
     ["Wie prüfe ich, ob mindestens ein oder alle Elemente eine Bedingung erfüllen?", "Wie benutze ich some und every in JavaScript?", "includes, some und every bei Arrays"],
     ["How do I check whether at least one or all elements meet a condition?", "some and every in JavaScript", "includes, some and every on arrays"],
     [J("""
        const scores = [72, 88, 95, 64];

        console.log(scores.some((s) => s > 90)); // true
        console.log(scores.every((s) => s >= 50)); // true
        console.log(scores.every((s) => s >= 70)); // false
        console.log(scores.includes(88)); // true
        console.log(scores.indexOf(100)); // -1
        """)],
     "`some` ist wahr, sobald ein Element passt, `every` nur, wenn alle passen; beide hören auf, sobald das Ergebnis "
     "feststeht. `includes` prüft auf einen bestimmten Wert, und `indexOf` liefert dessen Position oder `-1`.",
     "`some` is true as soon as one element matches, `every` only if all do; both stop as soon as the result is "
     "known. `includes` checks for a specific value, and `indexOf` returns its position or `-1`.", run=True)

_add("js_array_mutation", "js",
     ["Wie füge ich Elemente zu einem Array hinzu oder entferne sie?", "push, pop, shift, unshift und splice erklärt", "Element an einer bestimmten Stelle aus einem Array löschen"],
     ["How do I add or remove elements in an array?", "push, pop, shift, unshift and splice explained", "Delete an element at a specific position in an array"],
     [J("""
        const queue = ["b", "c"];

        queue.push("d");
        console.log(queue); // ["b", "c", "d"]

        queue.unshift("a");
        console.log(queue); // ["a", "b", "c", "d"]

        const last = queue.pop();
        const first = queue.shift();
        console.log(first, last, queue); // a d ["b", "c"]

        const letters = ["x", "y", "z"];
        letters.splice(1, 1);
        console.log(letters); // ["x", "z"]

        const withoutX = letters.filter((l) => l !== "x");
        console.log(withoutX, letters); // ["z"] ["x", "z"]
        """)],
     "`push` und `pop` arbeiten am Ende, `unshift` und `shift` am Anfang, und `splice(index, anzahl)` entfernt an "
     "einer beliebigen Stelle. Alle diese Methoden ändern das Array selbst; `filter` liefert dagegen ein neues Array.",
     "`push` and `pop` work at the end, `unshift` and `shift` at the start, and `splice(index, count)` removes "
     "anywhere. All of these methods change the array itself, whereas `filter` returns a new array.", run=True)

_add("js_string_to_number", "js",
     ["Wie wandle ich einen String in eine Zahl um?", "parseInt, parseFloat und Number in JavaScript", "Warum ergibt \"5\" + 3 in JavaScript 53?"],
     ["How do I convert a string to a number?", "parseInt, parseFloat and Number in JavaScript", "Why does \"5\" + 3 give 53 in JavaScript?"],
     [J("""
        console.log("5" + 3); // 53
        console.log(Number("5") + 3); // 8
        console.log(parseInt("42px", 10)); // 42
        console.log(parseFloat("3.5 kg")); // 3.5
        console.log(Number("42px")); // NaN
        console.log(Number.isNaN(Number("abc"))); // true
        """)],
     "Mit `+` und einem String verkettet JavaScript Texte, deshalb musst du Eingaben vorher umwandeln. `Number` "
     "verlangt einen sauberen Zahlentext, `parseInt` und `parseFloat` lesen bis zum ersten ungültigen Zeichen, und "
     "`Number.isNaN` erkennt fehlgeschlagene Umwandlungen.",
     "With `+` and a string, JavaScript concatenates text, so you must convert input first. `Number` requires a clean "
     "numeric string, `parseInt` and `parseFloat` read up to the first invalid character, and `Number.isNaN` detects "
     "failed conversions.", run=True)

_add("js_shuffle", "js",
     ["Wie mische ich ein Array zufällig?", "Wie funktioniert der Fisher-Yates-Shuffle?", "Reihenfolge eines Arrays zufällig vertauschen"],
     ["How do I shuffle an array randomly?", "Fisher-Yates shuffle in JavaScript", "Randomize the order of an array"],
     [J("""
        function shuffle(array) {
          const result = [...array];
          for (let i = result.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [result[i], result[j]] = [result[j], result[i]];
          }
          return result;
        }

        const cards = ["A", "K", "Q", "J", "10"];
        const mixed = shuffle(cards);
        console.log(mixed.length); // 5
        console.log([...mixed].sort().join() === [...cards].sort().join()); // true
        """)],
     "Der Fisher-Yates-Algorithmus tauscht jedes Element von hinten nach vorne mit einem zufälligen davor, so ist "
     "jede Reihenfolge gleich wahrscheinlich. Das verbreitete `sort(() => Math.random() - 0.5)` mischt dagegen nicht "
     "gleichmäßig.",
     "The Fisher-Yates algorithm swaps each element, from the back to the front, with a random earlier one, so every "
     "order is equally likely. The common `sort(() => Math.random() - 0.5)` does not shuffle evenly.", run=True)

_add("js_closure", "js",
     ["Was ist eine Closure in JavaScript?", "Funktion, die sich Werte merkt", "Closures einfach erklärt mit Beispiel"],
     ["What is a closure in JavaScript?", "A function that remembers values", "Closures explained simply with an example"],
     [J("""
        function createCounter(start = 0) {
          let count = start;
          return {
            increment: () => ++count,
            reset: () => {
              count = start;
              return count;
            },
          };
        }

        const counter = createCounter(10);
        console.log(counter.increment()); // 11
        console.log(counter.increment()); // 12
        console.log(counter.reset()); // 10
        """)],
     "Die zurückgegebenen Funktionen behalten Zugriff auf `count`, auch nachdem `createCounter` längst beendet ist. "
     "Von außen kommt man an `count` nur über diese Funktionen heran, so bleibt der Wert geschützt.",
     "The returned functions keep access to `count` even after `createCounter` has finished. From the outside, `count` "
     "can only be reached through these functions, which keeps the value protected.", run=True)

_add("js_modules", "js",
     ["Wie exportiere und importiere ich Funktionen mit ES-Modulen?", "import und export in JavaScript", "JavaScript-Code auf mehrere Dateien aufteilen"],
     ["How do I export and import functions with ES modules?", "import and export in JavaScript", "Split JavaScript code into several files"],
     [J("""
        export function add(a, b) {
          return a + b;
        }

        export const PI = 3.14159;
        """, "⟦Datei|File⟧ `math.js`"),
      J("""
        import { add, PI } from "./math.js";

        console.log(add(2, 3));
        console.log(PI);
        """, "⟦Datei|File⟧ `main.js`"),
      H("""
        <script type="module" src="main.js"></script>
        """, "⟦Einbinden im HTML|Include it in the HTML⟧")],
     "`export` macht Funktionen und Werte für andere Dateien verfügbar, `import` holt sie mit Pfad und Dateiendung "
     "herein. Module brauchen `type=\"module\"` und müssen über einen Webserver geladen werden, weil Browser Module "
     "von `file://` blockieren.",
     "`export` makes functions and values available to other files, and `import` brings them in with the path and "
     "file extension. Modules need `type=\"module\"` and must be served by a web server, because browsers block "
     "modules loaded from `file://`.", ctx="module")

_add("js_url_params", "js",
     ["Wie lese ich Parameter aus der URL mit JavaScript?", "URLSearchParams Beispiel", "Query-String auslesen, etwa ?seite=2"],
     ["How do I read parameters from the URL with JavaScript?", "URLSearchParams example", "Read the query string, such as ?page=2"],
     [J("""
        const url = new URL("https://example.com/⟦produkte|products⟧?⟦seite|page⟧=2&sort=⟦preis|price⟧");

        console.log(url.searchParams.get("⟦seite|page⟧")); // 2
        console.log(url.searchParams.get("sort")); // ⟦preis|price⟧
        console.log(url.searchParams.get("filter")); // null

        url.searchParams.set("⟦seite|page⟧", "3");
        console.log(url.toString()); // https://example.com/⟦produkte|products⟧?⟦seite|page⟧=3&sort=⟦preis|price⟧
        """)],
     "`searchParams.get` liefert den Wert eines Parameters als String oder `null`. Auf der aktuellen Seite nimmst du "
     "`new URLSearchParams(window.location.search)`.",
     "`searchParams.get` returns a parameter's value as a string or `null`. For the current page, use "
     "`new URLSearchParams(window.location.search)`.", run=True)

_add("js_structured_clone", "js",
     ["Wie kopiere ich ein verschachteltes Objekt vollständig?", "Wie mache ich eine tiefe Kopie (Deep Copy) in JavaScript?", "Warum ändert meine Kopie auch das Original?"],
     ["How do I fully copy a nested object?", "Deep copy in JavaScript", "Why does my copy also change the original?"],
     [J("""
        const original = { name: "Lena", address: { city: "⟦Bremen|York⟧" } };

        const shallow = { ...original };
        shallow.address.city = "⟦Kiel|Bath⟧";
        console.log(original.address.city); // ⟦Kiel|Bath⟧

        const deep = structuredClone(original);
        deep.address.city = "⟦Ulm|Hull⟧";
        console.log(original.address.city); // ⟦Kiel|Bath⟧
        """)],
     "Der Spread-Operator kopiert nur die oberste Ebene, verschachtelte Objekte werden weiterhin geteilt. "
     "`structuredClone` erstellt eine vollständige, unabhängige Kopie, kann aber keine Funktionen kopieren.",
     "The spread operator only copies the top level, so nested objects are still shared. `structuredClone` creates a "
     "complete, independent copy, but it cannot copy functions.", run=True)


# ============================================================================ Kombiniert (HTML + CSS + JS)
_add("combo_todo", "combo",
     ["Erstelle eine To-do-Liste mit HTML, CSS und JavaScript.", "Baue eine einfache To-do-App im Browser.", "To-do-Liste mit Hinzufügen, Abhaken und Löschen in JavaScript",
      "Schreib mir eine Aufgabenliste, die im localStorage gespeichert wird."],
     ["Create a to-do list with HTML, CSS and JavaScript.", "Build a simple to-do app in the browser.", "To-do list with add, check off and delete in JavaScript",
      "Write me a task list that is saved in localStorage."],
     [H("""
        <!DOCTYPE html>
        <html lang="⟦de|en⟧">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>⟦To-do-Liste|To-do List⟧</title>
          <style>
            body {
              font-family: system-ui, sans-serif;
              max-width: 30rem;
              margin: 2rem auto;
              padding: 0 1rem;
            }

            form {
              display: flex;
              gap: 0.5rem;
            }

            #todo-input {
              flex: 1;
              padding: 0.5rem;
            }

            ul {
              list-style: none;
              padding: 0;
            }

            li {
              display: flex;
              align-items: center;
              gap: 0.5rem;
              padding: 0.5rem 0;
              border-bottom: 1px solid #e5e7eb;
            }

            li span {
              flex: 1;
            }

            li.done span {
              text-decoration: line-through;
              color: #6b7280;
            }

            .visually-hidden {
              position: absolute;
              width: 1px;
              height: 1px;
              overflow: hidden;
              clip-path: inset(50%);
              white-space: nowrap;
            }
          </style>
        </head>
        <body>
          <h1>⟦Meine Aufgaben|My Tasks⟧</h1>

          <form id="todo-form">
            <label for="todo-input" class="visually-hidden">⟦Neue Aufgabe|New task⟧</label>
            <input type="text" id="todo-input" placeholder="⟦Neue Aufgabe|New task⟧" required>
            <button type="submit">⟦Hinzufügen|Add⟧</button>
          </form>

          <ul id="todo-list"></ul>

          <script>
            const form = document.querySelector("#todo-form");
            const input = document.querySelector("#todo-input");
            const list = document.querySelector("#todo-list");

            let todos = JSON.parse(localStorage.getItem("todos") ?? "[]");

            function save() {
              localStorage.setItem("todos", JSON.stringify(todos));
            }

            function render() {
              list.replaceChildren();
              todos.forEach((todo) => {
                const item = document.createElement("li");
                item.classList.toggle("done", todo.done);

                const checkbox = document.createElement("input");
                checkbox.type = "checkbox";
                checkbox.checked = todo.done;
                checkbox.setAttribute("aria-label", `${todo.text}: ⟦erledigt|done⟧`);
                checkbox.addEventListener("change", () => {
                  todo.done = checkbox.checked;
                  item.classList.toggle("done", todo.done);
                  save();
                });

                const text = document.createElement("span");
                text.textContent = todo.text;

                const remove = document.createElement("button");
                remove.type = "button";
                remove.textContent = "⟦Löschen|Delete⟧";
                remove.setAttribute("aria-label", ⟦`${todo.text} löschen`|`Delete ${todo.text}`⟧);
                remove.addEventListener("click", () => {
                  todos = todos.filter((other) => other !== todo);
                  save();
                  render();
                });

                item.append(checkbox, text, remove);
                list.append(item);
              });
            }

            form.addEventListener("submit", (event) => {
              event.preventDefault();
              const text = input.value.trim();
              if (!text) {
                return;
              }
              todos.push({ text, done: false });
              input.value = "";
              save();
              render();
            });

            render();
          </script>
        </body>
        </html>
        """)],
     "Die Aufgaben liegen als Array von Objekten in `todos` und werden nach jeder Änderung per `JSON.stringify` im "
     "`localStorage` gespeichert, sodass sie ein Neuladen überstehen. `render()` baut die Liste nach dem Hinzufügen und "
     "Löschen neu auf, beim Abhaken wechselt nur die Klasse `done`, damit der Tastaturfokus bleibt, und "
     "`textContent` sorgt dafür, dass eingegebener Text nie als HTML ausgeführt wird.",
     "The tasks live as an array of objects in `todos` and are saved to `localStorage` with `JSON.stringify` after "
     "every change, so they survive a reload. `render()` rebuilds the list after adding and deleting, while checking "
     "off only toggles the `done` class so keyboard focus stays put, and `textContent` makes sure "
     "typed text is never run as HTML.",
     follow=(["Wie lösche ich alle erledigten Aufgaben auf einmal?", "Kannst du noch einen Button zum Aufräumen ergänzen?"],
             "Füge unter der Liste einen Button hinzu:\n\n```html\n<button type=\"button\" id=\"clear-done\">"
             "Erledigte löschen</button>\n```\n\nUnd im Skript vor `render();` diesen Listener:\n\n```javascript\n"
             "document.querySelector(\"#clear-done\").addEventListener(\"click\", () => {\n"
             "  todos = todos.filter((todo) => !todo.done);\n  save();\n  render();\n});\n```\n\n"
             "`filter` behält nur die offenen Aufgaben und liefert ein neues Array, das `todos` ersetzt.",
             ["How do I delete all completed tasks at once?", "Can you add a button to clean up?"],
             "Add a button below the list:\n\n```html\n<button type=\"button\" id=\"clear-done\">"
             "Clear completed</button>\n```\n\nAnd add this listener to the script before `render();`:\n\n```javascript\n"
             "document.querySelector(\"#clear-done\").addEventListener(\"click\", () => {\n"
             "  todos = todos.filter((todo) => !todo.done);\n  save();\n  render();\n});\n```\n\n"
             "`filter` keeps only the open tasks and returns a new array that replaces `todos`."))

_add("combo_counter", "combo",
     ["Baue eine Zähler-Seite mit Plus, Minus und Zurücksetzen.", "HTML-Seite mit Zähler und drei Buttons", "Zähler-App mit HTML, CSS und JavaScript"],
     ["Build a counter page with plus, minus and reset.", "HTML page with a counter and three buttons", "Counter app with HTML, CSS and JavaScript"],
     [H("""
        <!DOCTYPE html>
        <html lang="⟦de|en⟧">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>⟦Zähler|Counter⟧</title>
          <style>
            body {
              display: grid;
              place-items: center;
              min-height: 100vh;
              margin: 0;
              font-family: system-ui, sans-serif;
            }

            output {
              display: block;
              font-size: 4rem;
              text-align: center;
            }

            .buttons {
              display: flex;
              gap: 0.5rem;
            }

            button {
              font-size: 1.25rem;
              padding: 0.5rem 1rem;
            }
          </style>
        </head>
        <body>
          <main>
            <output id="value" aria-live="polite">0</output>
            <div class="buttons">
              <button type="button" id="minus">−</button>
              <button type="button" id="reset">⟦Zurücksetzen|Reset⟧</button>
              <button type="button" id="plus">+</button>
            </div>
          </main>

          <script>
            const valueDisplay = document.querySelector("#value");
            let value = 0;

            function update(newValue) {
              value = newValue;
              valueDisplay.textContent = value;
            }

            document.querySelector("#plus").addEventListener("click", () => update(value + 1));
            document.querySelector("#minus").addEventListener("click", () => update(value - 1));
            document.querySelector("#reset").addEventListener("click", () => update(0));
          </script>
        </body>
        </html>
        """)],
     "Alle Buttons rufen dieselbe Funktion `update` auf, die den Wert setzt und die Anzeige aktualisiert. `<output>` mit "
     "`aria-live` lässt Screenreader jede Änderung ansagen.",
     "All buttons call the same `update` function, which sets the value and refreshes the display. `<output>` with "
     "`aria-live` lets screen readers announce every change.")

_add("combo_dark_toggle", "combo",
     ["Baue einen Dark-Mode-Umschalter, der sich die Wahl merkt.", "Dark Mode per Button mit CSS-Variablen und localStorage", "Hell-Dunkel-Schalter für meine Webseite"],
     ["Build a dark mode toggle that remembers the choice.", "Dark mode button with CSS variables and localStorage", "Light and dark switch for my website"],
     [H("""
        <!DOCTYPE html>
        <html lang="⟦de|en⟧">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>Dark Mode</title>
          <style>
            :root {
              --bg: #ffffff;
              --text: #1f2937;
            }

            :root.dark {
              --bg: #111827;
              --text: #e5e7eb;
              color-scheme: dark;
            }

            body {
              background-color: var(--bg);
              color: var(--text);
              font-family: system-ui, sans-serif;
              transition: background-color 0.3s, color 0.3s;
            }
          </style>
        </head>
        <body>
          <button type="button" id="theme-toggle" aria-pressed="false">⟦Dunkler Modus|Dark mode⟧</button>
          <h1>⟦Hallo!|Hello!⟧</h1>

          <script>
            const root = document.documentElement;
            const toggle = document.querySelector("#theme-toggle");
            const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
            const saved = localStorage.getItem("theme");

            function applyTheme(dark) {
              root.classList.toggle("dark", dark);
              toggle.setAttribute("aria-pressed", String(dark));
            }

            applyTheme(saved ? saved === "dark" : prefersDark);

            toggle.addEventListener("click", () => {
              const dark = !root.classList.contains("dark");
              applyTheme(dark);
              localStorage.setItem("theme", dark ? "dark" : "light");
            });
          </script>
        </body>
        </html>
        """)],
     "Die Farben stehen als CSS-Variablen, und die Klasse `dark` am `<html>`-Element überschreibt sie. Beim Laden gilt "
     "zuerst die gespeicherte Wahl, sonst die Systemeinstellung über `matchMedia`, und jeder Klick speichert die neue "
     "Wahl im `localStorage`.",
     "The colors are CSS variables, and the `dark` class on the `<html>` element overrides them. On load the saved "
     "choice wins, otherwise the system setting from `matchMedia` is used, and every click stores the new choice in "
     "`localStorage`.")

_add("combo_modal", "combo",
     ["Wie baue ich ein modales Fenster mit dem dialog-Element?", "Popup-Dialog mit Öffnen- und Schließen-Button", "Modal in HTML, CSS und JavaScript ohne Bibliothek"],
     ["How do I build a modal window with the dialog element?", "Popup dialog with open and close buttons", "Modal in HTML, CSS and JavaScript without a library"],
     [H("""
        <!DOCTYPE html>
        <html lang="⟦de|en⟧">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>⟦Dialog|Dialog⟧</title>
          <style>
            dialog {
              max-width: 24rem;
              border: none;
              border-radius: 12px;
              padding: 1.5rem;
            }

            dialog::backdrop {
              background-color: rgb(0 0 0 / 0.5);
            }
          </style>
        </head>
        <body>
          <button type="button" id="open-dialog">⟦Newsletter abonnieren|Subscribe to newsletter⟧</button>

          <dialog id="dialog" aria-labelledby="dialog-title">
            <h2 id="dialog-title">⟦Newsletter|Newsletter⟧</h2>
            <p>⟦Einmal im Monat die besten Tipps.|The best tips once a month.⟧</p>
            <form method="dialog">
              <button value="close">⟦Schließen|Close⟧</button>
            </form>
          </dialog>

          <script>
            const dialog = document.querySelector("#dialog");
            document.querySelector("#open-dialog").addEventListener("click", () => {
              dialog.showModal();
            });
          </script>
        </body>
        </html>
        """)],
     "`showModal()` öffnet den Dialog über der Seite, sperrt den Hintergrund und setzt den Fokus hinein. Ein Button in "
     "einem `<form method=\"dialog\">` schließt ihn ohne weiteres JavaScript, und die Escape-Taste funktioniert "
     "automatisch.",
     "`showModal()` opens the dialog above the page, blocks the background and moves focus inside. A button in a "
     "`<form method=\"dialog\">` closes it without extra JavaScript, and the Escape key works automatically.")

_add("combo_tabs", "combo",
     ["Wie baue ich Tabs mit HTML, CSS und JavaScript?", "Registerkarten, die beim Klick den Inhalt wechseln", "Barrierefreie Tab-Komponente ohne Bibliothek"],
     ["How do I build tabs with HTML, CSS and JavaScript?", "Tabs that switch content on click", "Accessible tab component without a library"],
     [H("""
        <!DOCTYPE html>
        <html lang="⟦de|en⟧">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>Tabs</title>
          <style>
            [role="tablist"] {
              display: flex;
              gap: 0.25rem;
              border-bottom: 2px solid #e5e7eb;
            }

            [role="tab"] {
              padding: 0.5rem 1rem;
              border: none;
              background: none;
              cursor: pointer;
            }

            [role="tab"][aria-selected="true"] {
              border-bottom: 2px solid #2563eb;
              margin-bottom: -2px;
              font-weight: 600;
            }

            [role="tabpanel"] {
              padding: 1rem 0;
            }
          </style>
        </head>
        <body>
          <div role="tablist" aria-label="⟦Produktinfos|Product info⟧">
            <button type="button" role="tab" id="tab-1" aria-controls="panel-1" aria-selected="true">⟦Beschreibung|Description⟧</button>
            <button type="button" role="tab" id="tab-2" aria-controls="panel-2" aria-selected="false" tabindex="-1">⟦Bewertungen|Reviews⟧</button>
          </div>
          <div role="tabpanel" id="panel-1" aria-labelledby="tab-1">
            <p>⟦Ein robuster Rucksack für jeden Tag.|A sturdy backpack for every day.⟧</p>
          </div>
          <div role="tabpanel" id="panel-2" aria-labelledby="tab-2" hidden>
            <p>⟦4,8 von 5 Sternen|4.8 out of 5 stars⟧</p>
          </div>

          <script>
            const tabs = document.querySelectorAll('[role="tab"]');

            function selectTab(selected) {
              tabs.forEach((tab) => {
                const active = tab === selected;
                tab.setAttribute("aria-selected", String(active));
                tab.tabIndex = active ? 0 : -1;
                document.getElementById(tab.getAttribute("aria-controls")).hidden = !active;
              });
              selected.focus();
            }

            tabs.forEach((tab, index) => {
              tab.addEventListener("click", () => selectTab(tab));
              tab.addEventListener("keydown", (event) => {
                if (event.key === "ArrowRight") {
                  selectTab(tabs[(index + 1) % tabs.length]);
                } else if (event.key === "ArrowLeft") {
                  selectTab(tabs[(index - 1 + tabs.length) % tabs.length]);
                }
              });
            });
          </script>
        </body>
        </html>
        """)],
     "Jeder Tab zeigt über `aria-controls` auf sein Panel, und beim Klick wird nur dieses Panel sichtbar. Die "
     "ARIA-Rollen und die Pfeiltasten-Steuerung machen die Tabs auch mit Tastatur und Screenreader bedienbar.",
     "Each tab points to its panel through `aria-controls`, and a click shows only that panel. The ARIA roles and "
     "arrow-key support make the tabs usable with a keyboard and screen readers too.")

_add("combo_stopwatch", "combo",
     ["Baue eine Stoppuhr mit Start, Stopp und Zurücksetzen.", "Stoppuhr in JavaScript mit Hundertstelsekunden", "Timer-Seite mit HTML, CSS und JavaScript"],
     ["Build a stopwatch with start, stop and reset.", "Stopwatch in JavaScript with hundredths of a second", "Timer page with HTML, CSS and JavaScript"],
     [H("""
        <!DOCTYPE html>
        <html lang="⟦de|en⟧">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>⟦Stoppuhr|Stopwatch⟧</title>
          <style>
            #time {
              font-family: ui-monospace, monospace;
              font-size: 3rem;
            }
          </style>
        </head>
        <body>
          <p id="time">00:00.00</p>
          <button type="button" id="start">Start</button>
          <button type="button" id="stop">⟦Stopp|Stop⟧</button>
          <button type="button" id="reset">⟦Zurücksetzen|Reset⟧</button>

          <script>
            const display = document.querySelector("#time");
            let startTime = 0;
            let elapsed = 0;
            let timerId = null;

            function format(ms) {
              const minutes = String(Math.floor(ms / 60000)).padStart(2, "0");
              const seconds = String(Math.floor((ms % 60000) / 1000)).padStart(2, "0");
              const hundredths = String(Math.floor((ms % 1000) / 10)).padStart(2, "0");
              return `${minutes}:${seconds}.${hundredths}`;
            }

            document.querySelector("#start").addEventListener("click", () => {
              if (timerId !== null) {
                return;
              }
              startTime = Date.now() - elapsed;
              timerId = setInterval(() => {
                elapsed = Date.now() - startTime;
                display.textContent = format(elapsed);
              }, 10);
            });

            document.querySelector("#stop").addEventListener("click", () => {
              clearInterval(timerId);
              timerId = null;
            });

            document.querySelector("#reset").addEventListener("click", () => {
              clearInterval(timerId);
              timerId = null;
              elapsed = 0;
              display.textContent = format(0);
            });
          </script>
        </body>
        </html>
        """)],
     "Die Zeit wird aus `Date.now()` berechnet statt mitgezählt, deshalb bleibt die Stoppuhr genau, auch wenn das "
     "Intervall mal verzögert feuert. Beim erneuten Start rechnet `Date.now() - elapsed` die bisherige Zeit mit ein.",
     "The time is calculated from `Date.now()` instead of being counted up, so the stopwatch stays accurate even if "
     "the interval fires late. When restarting, `Date.now() - elapsed` includes the time already measured.")


_add("combo_fetch_users", "combo",
     ["Baue eine Seite, die Daten von einer JSON-API lädt und als Liste anzeigt.", "HTML-Seite mit fetch, Ladeanzeige und Fehlermeldung", "Nutzerliste von einer API laden und anzeigen"],
     ["Build a page that loads data from a JSON API and shows it as a list.", "HTML page with fetch, a loading message and an error message", "Load a list of users from an API and display it"],
     [H("""
        <!DOCTYPE html>
        <html lang="⟦de|en⟧">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>⟦Nutzer|Users⟧</title>
          <style>
            body {
              font-family: system-ui, sans-serif;
              max-width: 40rem;
              margin: 2rem auto;
              padding: 0 1rem;
            }

            .error {
              color: #b91c1c;
            }
          </style>
        </head>
        <body>
          <h1>⟦Nutzer|Users⟧</h1>
          <p id="status" aria-live="polite">⟦Wird geladen …|Loading …⟧</p>
          <ul id="users"></ul>

          <script>
            const statusText = document.querySelector("#status");
            const list = document.querySelector("#users");

            async function loadUsers() {
              try {
                const response = await fetch("https://jsonplaceholder.typicode.com/users");
                if (!response.ok) {
                  throw new Error(`HTTP ${response.status}`);
                }
                const users = await response.json();
                list.replaceChildren(...users.map((user) => {
                  const item = document.createElement("li");
                  item.textContent = `${user.name} (${user.email})`;
                  return item;
                }));
                statusText.textContent = `${users.length} ⟦Nutzer geladen|users loaded⟧`;
              } catch (error) {
                statusText.textContent = `⟦Fehler beim Laden|Failed to load⟧: ${error.message}`;
                statusText.classList.add("error");
              }
            }

            loadUsers();
          </script>
        </body>
        </html>
        """)],
     "`fetch` holt die Daten, `response.ok` erkennt HTTP-Fehler, und `catch` fängt zusätzlich Netzwerkfehler ab. "
     "`map` erzeugt aus jedem Nutzer ein `<li>`, und `replaceChildren` setzt alle auf einmal in die Liste.",
     "`fetch` gets the data, `response.ok` detects HTTP errors, and `catch` also handles network errors. `map` turns "
     "each user into an `<li>`, and `replaceChildren` puts them all into the list at once.")

_add("combo_quiz", "combo",
     ["Baue ein kleines Quiz mit HTML, CSS und JavaScript.", "Quiz-Seite mit mehreren Fragen und Punktestand", "Multiple-Choice-Quiz im Browser programmieren"],
     ["Build a small quiz with HTML, CSS and JavaScript.", "Quiz page with several questions and a score", "Program a multiple-choice quiz in the browser"],
     [H("""
        <!DOCTYPE html>
        <html lang="⟦de|en⟧">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>Quiz</title>
          <style>
            body {
              font-family: system-ui, sans-serif;
              max-width: 30rem;
              margin: 2rem auto;
              padding: 0 1rem;
            }

            #answers {
              display: grid;
              gap: 0.5rem;
            }

            #answers button {
              padding: 0.75rem;
              font-size: 1rem;
            }
          </style>
        </head>
        <body>
          <h1>Quiz</h1>
          <p id="question"></p>
          <div id="answers"></div>
          <p id="feedback" aria-live="polite"></p>

          <script>
            const questions = [
              { text: "⟦Wofür steht HTML?|What does HTML stand for?⟧", options: ["HyperText Markup Language", "High Tech Modern Language", "Home Tool Markup Language"], correct: 0 },
              { text: "⟦Mit welcher CSS-Eigenschaft änderst du die Textfarbe?|Which CSS property changes the text color?⟧", options: ["font-color", "color", "text-color"], correct: 1 },
              { text: "⟦Welches Schlüsselwort deklariert eine Konstante in JavaScript?|Which keyword declares a constant in JavaScript?⟧", options: ["var", "let", "const"], correct: 2 },
            ];

            const questionText = document.querySelector("#question");
            const answers = document.querySelector("#answers");
            const feedback = document.querySelector("#feedback");
            let current = 0;
            let score = 0;

            function showQuestion() {
              const q = questions[current];
              questionText.textContent = q.text;
              answers.replaceChildren(...q.options.map((option, index) => {
                const button = document.createElement("button");
                button.type = "button";
                button.textContent = option;
                button.addEventListener("click", () => answer(index));
                return button;
              }));
            }

            function answer(index) {
              if (index === questions[current].correct) {
                score++;
                feedback.textContent = "⟦Richtig!|Correct!⟧";
              } else {
                feedback.textContent = "⟦Leider falsch.|Sorry, that's wrong.⟧";
              }
              current++;
              if (current < questions.length) {
                showQuestion();
              } else {
                questionText.textContent = `⟦Fertig! Du hast|Done! You got⟧ ${score} ⟦von|out of⟧ ${questions.length} ⟦Punkten.|points.⟧`;
                answers.replaceChildren();
              }
            }

            showQuestion();
          </script>
        </body>
        </html>
        """)],
     "Die Fragen stehen als Array von Objekten im Code, `correct` ist der Index der richtigen Antwort. Für jede Frage "
     "werden die Antwort-Buttons neu erzeugt, und am Ende zeigt die Seite den Punktestand.",
     "The questions are an array of objects in the code, and `correct` is the index of the right answer. The answer "
     "buttons are created anew for each question, and at the end the page shows the score.")

_add("combo_calculator", "combo",
     ["Baue einen einfachen Taschenrechner mit HTML und JavaScript.", "Rechner mit zwei Eingabefeldern und Auswahl der Rechenart", "Taschenrechner-Seite ohne eval"],
     ["Build a simple calculator with HTML and JavaScript.", "Calculator with two input fields and a choice of operation", "Calculator page without eval"],
     [H("""
        <!DOCTYPE html>
        <html lang="⟦de|en⟧">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>⟦Rechner|Calculator⟧</title>
          <style>
            form {
              display: flex;
              flex-wrap: wrap;
              align-items: center;
              gap: 0.5rem;
              font-family: system-ui, sans-serif;
            }

            input {
              width: 6rem;
            }
          </style>
        </head>
        <body>
          <form id="calculator">
            <input type="number" id="a" step="any" required aria-label="⟦Erste Zahl|First number⟧">
            <select id="operator" aria-label="⟦Rechenart|Operation⟧">
              <option value="+">+</option>
              <option value="-">−</option>
              <option value="*">×</option>
              <option value="/">÷</option>
            </select>
            <input type="number" id="b" step="any" required aria-label="⟦Zweite Zahl|Second number⟧">
            <button type="submit">=</button>
            <output id="result" aria-live="polite"></output>
          </form>

          <script>
            const form = document.querySelector("#calculator");
            const result = document.querySelector("#result");

            const operations = {
              "+": (x, y) => x + y,
              "-": (x, y) => x - y,
              "*": (x, y) => x * y,
              "/": (x, y) => (y === 0 ? NaN : x / y),
            };

            form.addEventListener("submit", (event) => {
              event.preventDefault();
              const a = Number(document.querySelector("#a").value);
              const b = Number(document.querySelector("#b").value);
              const op = document.querySelector("#operator").value;
              const value = operations[op](a, b);
              result.textContent = Number.isNaN(value) ? "⟦Division durch 0 geht nicht|Cannot divide by 0⟧" : value;
            });
          </script>
        </body>
        </html>
        """)],
     "Jede Rechenart ist eine Pfeilfunktion in einem Objekt, so braucht der Rechner kein unsicheres `eval`. `Number` "
     "wandelt die Eingaben in Zahlen um, und die Division durch null wird abgefangen.",
     "Each operation is an arrow function in an object, so the calculator needs no unsafe `eval`. `Number` converts "
     "the inputs into numbers, and division by zero is caught.")

_add("combo_landing", "combo",
     ["Erstelle eine responsive Landingpage mit Navigation, Hero-Bereich und Footer.", "Komplette Startseite mit mobilem Menü-Button", "Responsive Webseite mit Hamburger-Menü in HTML, CSS und JS"],
     ["Create a responsive landing page with navigation, a hero section and a footer.", "Complete home page with a mobile menu button", "Responsive website with a hamburger menu in HTML, CSS and JS"],
     [H("""
        <!DOCTYPE html>
        <html lang="⟦de|en⟧">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>⟦Café Sonne|Sunny Café⟧</title>
          <style>
            * {
              box-sizing: border-box;
            }

            body {
              margin: 0;
              font-family: system-ui, sans-serif;
              line-height: 1.5;
            }

            header {
              display: flex;
              flex-wrap: wrap;
              justify-content: space-between;
              align-items: center;
              padding: 1rem 1.5rem;
              background-color: #78350f;
              color: #ffffff;
            }

            header a {
              color: inherit;
              text-decoration: none;
            }

            #menu-button {
              display: none;
            }

            nav ul {
              display: flex;
              gap: 1.5rem;
              margin: 0;
              padding: 0;
              list-style: none;
            }

            .hero {
              display: grid;
              place-items: center;
              min-height: 60vh;
              padding: 2rem;
              text-align: center;
              background: linear-gradient(135deg, #fef3c7, #fcd34d);
            }

            .features {
              display: grid;
              grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
              gap: 1.5rem;
              max-width: 60rem;
              margin: 2rem auto;
              padding: 0 1.5rem;
            }

            footer {
              padding: 1rem;
              text-align: center;
              background-color: #f3f4f6;
            }

            @media (max-width: 640px) {
              #menu-button {
                display: block;
              }

              nav {
                display: none;
                width: 100%;
              }

              nav.open {
                display: block;
              }

              nav ul {
                flex-direction: column;
                gap: 0.5rem;
                padding-top: 1rem;
              }
            }
          </style>
        </head>
        <body>
          <header>
            <a href="/"><strong>⟦Café Sonne|Sunny Café⟧</strong></a>
            <button type="button" id="menu-button" aria-expanded="false" aria-controls="main-nav">⟦Menü|Menu⟧</button>
            <nav id="main-nav" aria-label="⟦Hauptmenü|Main menu⟧">
              <ul>
                <li><a href="#⟦angebot|menu⟧">⟦Angebot|Menu⟧</a></li>
                <li><a href="#⟦zeiten|hours⟧">⟦Öffnungszeiten|Opening hours⟧</a></li>
                <li><a href="#⟦kontakt|contact⟧">⟦Kontakt|Contact⟧</a></li>
              </ul>
            </nav>
          </header>

          <main>
            <section class="hero">
              <div>
                <h1>⟦Frischer Kaffee, jeden Morgen|Fresh coffee every morning⟧</h1>
                <p>⟦Hausgemachter Kuchen und Frühstück ab 8 Uhr.|Homemade cake and breakfast from 8 a.m.⟧</p>
              </div>
            </section>

            <section class="features">
              <article id="⟦angebot|menu⟧">
                <h2>⟦Angebot|Menu⟧</h2>
                <p>⟦Espresso, Cappuccino und Tee aus fairem Handel.|Espresso, cappuccino and fair-trade tea.⟧</p>
              </article>
              <article id="⟦zeiten|hours⟧">
                <h2>⟦Öffnungszeiten|Opening hours⟧</h2>
                <p>⟦Montag bis Samstag, 8 bis 18 Uhr.|Monday to Saturday, 8 a.m. to 6 p.m.⟧</p>
              </article>
              <article id="⟦kontakt|contact⟧">
                <h2>⟦Kontakt|Contact⟧</h2>
                <p><a href="mailto:hallo@example.com">hallo@example.com</a></p>
              </article>
            </section>
          </main>

          <footer>
            <p>&copy; 2025 ⟦Café Sonne|Sunny Café⟧</p>
          </footer>

          <script>
            const menuButton = document.querySelector("#menu-button");
            const nav = document.querySelector("#main-nav");

            menuButton.addEventListener("click", () => {
              const open = nav.classList.toggle("open");
              menuButton.setAttribute("aria-expanded", String(open));
            });
          </script>
        </body>
        </html>
        """)],
     "Auf breiten Bildschirmen stehen die Links per Flexbox nebeneinander, unter 640 Pixeln blendet die Media Query "
     "sie aus und zeigt den Menü-Button. Der Button schaltet mit `classList.toggle` die Klasse `open` um, und das "
     "Feature-Raster passt sich mit `auto-fit` von selbst an.",
     "On wide screens the links sit side by side with Flexbox, and below 640 pixels the media query hides them and "
     "shows the menu button. The button toggles the `open` class with `classList.toggle`, and the feature grid adapts "
     "by itself with `auto-fit`.")

_add("combo_guess_number", "combo",
     ["Programmiere ein Zahlenraten-Spiel für den Browser.", "Spiel: Zahl zwischen 1 und 100 erraten mit Tipps höher oder tiefer", "Zahlenraten in HTML und JavaScript"],
     ["Program a number guessing game for the browser.", "Game: guess a number between 1 and 100 with higher or lower hints", "Number guessing in HTML and JavaScript"],
     [H("""
        <!DOCTYPE html>
        <html lang="⟦de|en⟧">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>⟦Zahlenraten|Guess the Number⟧</title>
          <style>
            body {
              font-family: system-ui, sans-serif;
              text-align: center;
              margin-top: 3rem;
            }

            input {
              width: 5rem;
              font-size: 1.25rem;
            }
          </style>
        </head>
        <body>
          <h1>⟦Errate die Zahl (1 bis 100)|Guess the number (1 to 100)⟧</h1>
          <form id="game">
            <label for="guess">⟦Dein Tipp|Your guess⟧</label>
            <input type="number" id="guess" min="1" max="100" required>
            <button type="submit">⟦Raten|Guess⟧</button>
          </form>
          <p id="hint" aria-live="polite"></p>

          <script>
            const form = document.querySelector("#game");
            const guessInput = document.querySelector("#guess");
            const hint = document.querySelector("#hint");
            let secret = Math.floor(Math.random() * 100) + 1;
            let attempts = 0;

            form.addEventListener("submit", (event) => {
              event.preventDefault();
              const guess = Number(guessInput.value);
              attempts++;
              if (guess < secret) {
                hint.textContent = "⟦Höher!|Higher!⟧";
              } else if (guess > secret) {
                hint.textContent = "⟦Tiefer!|Lower!⟧";
              } else {
                hint.textContent = `⟦Richtig! Du hast|Correct! You needed⟧ ${attempts} ⟦Versuche gebraucht. Neue Runde gestartet.|attempts. A new round has started.⟧`;
                secret = Math.floor(Math.random() * 100) + 1;
                attempts = 0;
              }
              guessInput.select();
            });
          </script>
        </body>
        </html>
        """)],
     "Die Geheimzahl entsteht mit `Math.floor(Math.random() * 100) + 1` und liegt damit zwischen 1 und 100. `min`, "
     "`max` und `required` am Eingabefeld lassen nur gültige Tipps zu, und nach einem Treffer beginnt sofort eine "
     "neue Runde.",
     "The secret number comes from `Math.floor(Math.random() * 100) + 1`, so it lies between 1 and 100. `min`, `max` "
     "and `required` on the input only allow valid guesses, and after a correct guess a new round starts right away.")

_add("combo_slider", "combo",
     ["Baue einen Bilder-Slider mit Weiter- und Zurück-Button.", "Bildkarussell in HTML, CSS und JavaScript", "Einfache Diashow für Fotos ohne Bibliothek"],
     ["Build an image slider with next and previous buttons.", "Image carousel in HTML, CSS and JavaScript", "Simple photo slideshow without a library"],
     [H("""
        <!DOCTYPE html>
        <html lang="⟦de|en⟧">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>⟦Bilder-Slider|Image Slider⟧</title>
          <style>
            .slider {
              position: relative;
              max-width: 40rem;
              margin: 2rem auto;
              overflow: hidden;
            }

            .track {
              display: flex;
              transition: transform 0.4s ease;
            }

            .track img {
              flex: 0 0 100%;
              width: 100%;
              aspect-ratio: 16 / 9;
              object-fit: cover;
            }

            .slider button {
              position: absolute;
              top: 50%;
              transform: translateY(-50%);
              padding: 0.5rem 0.75rem;
              font-size: 1.5rem;
            }

            #prev {
              left: 0.5rem;
            }

            #next {
              right: 0.5rem;
            }
          </style>
        </head>
        <body>
          <div class="slider">
            <div class="track" id="track">
              <img src="⟦bild|photo⟧-1.jpg" alt="⟦Sonnenaufgang am See|Sunrise at the lake⟧">
              <img src="⟦bild|photo⟧-2.jpg" alt="⟦Wald im Nebel|Forest in the fog⟧">
              <img src="⟦bild|photo⟧-3.jpg" alt="⟦Berge im Schnee|Mountains in the snow⟧">
            </div>
            <button type="button" id="prev" aria-label="⟦Vorheriges Bild|Previous image⟧">‹</button>
            <button type="button" id="next" aria-label="⟦Nächstes Bild|Next image⟧">›</button>
          </div>

          <script>
            const track = document.querySelector("#track");
            const slideCount = track.children.length;
            let index = 0;

            function show(newIndex) {
              index = (newIndex + slideCount) % slideCount;
              track.style.transform = `translateX(-${index * 100}%)`;
            }

            document.querySelector("#prev").addEventListener("click", () => show(index - 1));
            document.querySelector("#next").addEventListener("click", () => show(index + 1));
          </script>
        </body>
        </html>
        """)],
     "Alle Bilder stehen in einer Flex-Reihe, und `translateX` schiebt die Reihe um jeweils 100 Prozent weiter. Der "
     "Rest der Division mit `%` sorgt dafür, dass nach dem letzten Bild wieder das erste kommt.",
     "All images sit in a flex row, and `translateX` moves the row by 100 percent at a time. The remainder from `%` "
     "makes the first image follow the last one.")

_add("combo_notes", "combo",
     ["Baue einen Notizblock, der den Text automatisch im Browser speichert.", "Textfeld, dessen Inhalt nach dem Neuladen erhalten bleibt", "Notizen mit localStorage automatisch speichern"],
     ["Build a notepad that saves the text automatically in the browser.", "Text field whose content survives a reload", "Save notes automatically with localStorage"],
     [H("""
        <!DOCTYPE html>
        <html lang="⟦de|en⟧">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>⟦Notizen|Notes⟧</title>
          <style>
            body {
              font-family: system-ui, sans-serif;
              max-width: 40rem;
              margin: 2rem auto;
              padding: 0 1rem;
            }

            textarea {
              box-sizing: border-box;
              width: 100%;
              min-height: 50vh;
              padding: 0.75rem;
              font: inherit;
            }
          </style>
        </head>
        <body>
          <label for="notes">⟦Meine Notizen|My notes⟧</label>
          <textarea id="notes"></textarea>
          <p id="saved" aria-live="polite"></p>

          <script>
            const notes = document.querySelector("#notes");
            const saved = document.querySelector("#saved");
            let timeoutId;

            notes.value = localStorage.getItem("notes") ?? "";

            notes.addEventListener("input", () => {
              clearTimeout(timeoutId);
              timeoutId = setTimeout(() => {
                localStorage.setItem("notes", notes.value);
                saved.textContent = `⟦Gespeichert um|Saved at⟧ ${new Date().toLocaleTimeString("⟦de-DE|en-US⟧")}`;
              }, 500);
            });
          </script>
        </body>
        </html>
        """)],
     "Beim Laden holt das Skript den gespeicherten Text aus dem `localStorage`, `?? \"\"` greift beim ersten Besuch. "
     "Gespeichert wird per Debounce erst 500 Millisekunden nach dem letzten Tastendruck, nicht bei jedem Zeichen.",
     "On load the script reads the saved text from `localStorage`, and `?? \"\"` covers the first visit. Saving is "
     "debounced to 500 milliseconds after the last keystroke instead of happening on every character.")


# ============================================================================ Öffentliche Funktionen
def _followups(t: Dict, lang: str) -> Tuple[List[Tuple[List[str], str]], List[Tuple[List[str], str]]]:
    """(aufgabenspezifische, allgemeine) Nachfragen als Listen von (Fragen, Antwort)."""
    idx_q, idx_a = (0, 1) if lang == "de" else (2, 3)
    specific: List[Tuple[List[str], str]] = []
    if t["follow"]:
        f = t["follow"]
        specific.append(([loc(q, lang) for q in f[idx_q]], loc(f[idx_a], lang)))
    generic = [(list(g[idx_q]), g[idx_a]) for g in GENERIC_FOLLOW.get(t["ctx"], [])]
    if t["kind"] == "combo":
        generic += [(list(g[idx_q]), g[idx_a]) for g in GENERIC_FOLLOW_COMBO]
    return specific, generic


def all_tasks() -> List[Dict]:
    """Alle Aufgaben, pro Sprache aufgelöst.

    Felder: id, kind, ctx, questions {de, en}, answer {de, en}, blocks {de, en} (Listen von (Sprache, Code)),
    followups {de, en} (Listen von (Fragen, Antwort)), run {de, en} (True, None oder erwartete Ausgabe).
    """
    out: List[Dict] = []
    for t in _RAW:
        item = {"id": t["id"], "kind": t["kind"], "ctx": t["ctx"], "questions": {}, "answer": {}, "blocks": {},
                "followups": {}, "run": {}}
        for lang in ("de", "en"):
            item["questions"][lang] = list(t[lang])
            item["answer"][lang] = _answer(t, lang)
            item["blocks"][lang] = [(b[0], loc(b[1], lang)) for b in t["blocks"]]
            spec, gen = _followups(t, lang)
            item["followups"][lang] = spec + gen
            item["run"][lang] = loc(t["run"], lang) if isinstance(t["run"], str) else t["run"]
        out.append(item)
    return out


def task_counts() -> Dict[str, int]:
    """Anzahl der Aufgaben je Art (html, css, js, combo)."""
    counts = {k: 0 for k in KINDS}
    for t in _RAW:
        counts[t["kind"]] += 1
    return counts


def _variant(rnd: random.Random, q: str) -> str:
    r = rnd.random()
    if r < 0.15:
        return q.lower()
    if r < 0.25 and len(q) > 3:
        return q.rstrip("?!.")
    return q


def web_conversations(n: int, seed: int = 0, de_share: float = 0.55) -> List[Dict]:
    """n zufällige Gespräche im Format von kern.smalltalk (source="web_basics").

    Die Aufgaben werden reihum aus einem gemischten Stapel gezogen, damit bei großem n jede Aufgabe gleich oft
    vorkommt. Etwa 10 % der Gespräche haben eine passende Nachfrage als zweiten Nutzerzug.
    """
    rnd = random.Random(seed)
    deck: List[Dict] = []
    out: List[Dict] = []
    for _ in range(n):
        if not deck:
            deck = list(_RAW)
            rnd.shuffle(deck)
        t = deck.pop()
        lang = "de" if rnd.random() < de_share else "en"
        msgs = [{"role": "user", "content": _variant(rnd, rnd.choice(t[lang]))},
                {"role": "assistant", "content": _answer(t, lang)}]
        if rnd.random() < 0.10:
            specific, generic = _followups(t, lang)
            pool = specific if specific and (not generic or rnd.random() < 0.6) else generic
            if pool:
                qs, a = rnd.choice(pool)
                msgs += [{"role": "user", "content": _variant(rnd, rnd.choice(qs))},
                         {"role": "assistant", "content": a}]
        out.append({"messages": msgs, "source": SOURCE, "lang": lang})
    return out
