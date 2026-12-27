// Diese Sätze kommen im Training nicht vor. Nur zum Prüfen.
const T = (l, s) => s.split('|').map(x => [x.trim(), l]);
// Zweiter Satz vom 27.12.2026: Alltagssprache, Bildbearbeitung und Zoomen. Geschrieben, bevor damit gerechnet wurde.
const neu = [
  ...T('zoom_in', 'Zoom mal rein|Kannst du ein bisschen ranzoomen|Geh mal näher dran|Zoom noch weiter rein|Bitte näher ranzoomen|Mach die Ansicht mal größer|Ich möchte es näher sehen'),
  ...T('zoom_out', 'Zoom mal raus|Kannst du etwas rauszoomen|Geh mal weiter weg|Das ist mir zu nah|Zoom wieder ganz raus|Mach die Ansicht mal kleiner|Ich will das Ganze sehen zoom raus'),
  ...T('ask', 'Zoom auf die Nase|Zoom auf den roten Knopf|Zoom auf hundert Prozent|Mach das Bild doppelt so groß|Mach den Radierer größer|Scroll bis zu den Bewertungen|Scroll runter bis zum Impressum|Nimm mal den Buntstift|Neue Ebene bitte|Mach den Himmel blauer|Schneid das Bild zu|Mach das Foto bunter|Schieb das ein Stück nach rechts|Ein bisschen mehr davon|Zu viel mach weniger|Dreh das andersrum|Setz den Text in die Mitte|Exportier das als JPEG'),
  ...T('volume_up', 'Ich hör kaum was|Dreh den Ton mal hoch'), ...T('volume_down', 'Das ist viel zu laut hier mach leiser|Dreh den Ton mal runter'), ...T('mute', 'Mach mal lautlos'), ...T('play_pause', 'Stopp mal das Video|Mach die Musik wieder an'), ...T('next_track', 'Mach mal ein anderes Lied'),
  ...T('undo', 'Ups das war falsch mach das rückgängig|Geh einen Schritt zurück mach es ungeschehen|Nimm das nochmal zurück'), ...T('redo', 'Stell das wieder her'), ...T('save', 'Kannst du das eben speichern|Sicher mal das Dokument'), ...T('copy', 'Kopier mal den Text'), ...T('paste', 'Und jetzt füg es ein'), ...T('select_all', 'Wähl mal alles aus'),
  ...T('new_tab', 'Ich hätte gern einen neuen Tab'), ...T('close_tab', 'Mach diesen Tab bitte weg'), ...T('back', 'Bring mich zurück zur letzten Seite'), ...T('reload', 'Lad das mal neu'), ...T('fullscreen', 'Mach das Video auf Vollbild'), ...T('minimize', 'Leg das mal ins Dock'),
  ...T('scroll_down', 'Geh mal ein Stück runter|Zeig mir mehr weiter unten'), ...T('scroll_up', 'Geh mal wieder ein Stück hoch'), ...T('brightness_up', 'Mach das Display bitte heller'), ...T('brightness_down', 'Der Bildschirm ist viel zu hell'),
  ...T('ignore', 'Das Bild an der Wand hängt schief|Kommst du nachher mit raus|Geh mal weg da ich will sitzen|Ich komme gleich runter|Papa ist noch nicht näher gekommen'),
  ...T('app', 'Mach mal Pixelmator auf|Öffne bitte die Vorschau'), ...T('quit', 'Mach Pixelmator zu'),
];
module.exports = [
  ...T('search', 'Such nach dem Wetter in Berlin|Google mal wie hoch der Eiffelturm ist|Such auf YouTube nach Minecraft Häusern|Such einen Kuchen für Geburtstage|Such mal Delfine auf Wikipedia'),
  ...T('site', 'Geh auf Wikipedia|Geh mal auf YouTube|Öffne bitte die Webseite von Netflix|Geh auf spiegel.de|Ruf mal Pinterest auf'), ...T('click', 'Und dann klick auf Exportieren|Klick auf Fortfahren|Drück mal auf Hinzufügen|Klick bitte auf Neue Datei|Tipp auf Herunterladen'),
  ...T('write', 'Schreib ich bin gleich da|Tippe Hallo Welt|Schreib schöne Grüße aus Hamburg'), ...T('quit', 'Schließ Blockbench|Schließ bitte Blockbench|Mach die Notizen zu|Beende mal den Kalender'),
  ...T('ask', 'Schreib einen Aufsatz über Delfine|Such in meinen Dateien nach dem Zeugnis|Klick auf den dritten Eintrag|Schreib Oma dass wir kommen'),
  ...T('app', 'Mach mal Safari auf|Kannst du die Fotos App aufmachen|Starte Blockbench bitte|Öffne die Systemeinstellungen|Ich brauche den Taschenrechner|Öffne jetzt GitHub Desktop|Kannst du bitte Pages starten|Mach die Notizen auf|Lass uns Blockbench öffnen|Zeig mir den Kalender|Öffne schnell Mail|Öffne Final Cut'),
  ...T('ask', 'Klick auf den blauen Knopf|Bau mir in Blockbench ein Schwert|Spiel 2048 im Browser|Wie viel Uhr ist es|Schreib Claude hallo|Öffne Safari und such nach dem Wetter|Lösch die Datei|Schick das ab|Nein nicht das andere|Schreib einen Brief an meine Lehrerin|Kauf das|Mach mal weiter|Öffne Pages und mach ein neues leeres Dokument|Öffne den dritten Link|Mach das Licht aus|Mach das Fenster ein bisschen kleiner|Mach das Wort dort rot|Lies mir den Text vor|Wo finde ich die Einstellungen|Erstell eine Tabelle mit meinen Noten|Schreib das Wort lauter|Speicher das Bild auf dem Schreibtisch|Mach den Tab zu und geh auf Google|Such mir ein Bild von einem Drachen'),
  ...T('ignore', 'Hast du meinen Schlüssel gesehen|Ich glaube es regnet gleich|Wann kommt Papa nach Hause|Das Essen ist gleich fertig|Ich war gestern beim Fußball|Kannst du mir mal die Butter reichen'),
  ...T('new_tab', 'Mach mal einen Tab auf'), ...T('close_tab', 'Tab zu|Schließ mal den Tab'), ...T('reopen_tab', 'Mach den Tab wieder auf'),
  ...T('close_window', 'Mach bitte dieses Fenster zu'), ...T('back', 'Geh mal eine Seite zurück'), ...T('reload', 'Lade die Seite neu'), ...T('copy', 'Kopiere das bitte mal'), ...T('paste', 'Füg es bitte ein'),
  ...T('undo', 'Mach den letzten Schritt rückgängig'), ...T('select_all', 'Bitte einmal alles markieren'), ...T('save', 'Speicher das mal ab'), ...T('fullscreen', 'Mach mal Vollbild'),
  ...T('volume_up', 'Dreh die Musik lauter|Mach das bisschen lauter|Kannst du lauter machen|Noch lauter'), ...T('volume_down', 'Mach mal bitte die Musik etwas leiser|Viel leiser|Mach die Lautstärke runter|Kannst du das leiser machen'), ...T('mute', 'Schalte den Ton aus|Ton bitte aus'),
  ...T('play_pause', 'Mach mal Musik an|Halt das Video an'), ...T('next_track', 'Mach das nächste Lied an'), ...T('brightness_up', 'Das ist mir zu dunkel|Mach heller'), ...T('brightness_down', 'Mach mal dunkler'),
  ...T('scroll_down', 'Noch weiter runter|Scroll mal nach unten'), ...T('scroll_up', 'Scroll wieder hoch|Geh nach oben'), ...T('to_top', 'Scroll ganz nach oben'), ...T('to_end', 'Scroll ganz nach unten'), ...T('enter', 'Drück mal Enter'), ...T('escape', 'Drück mal Escape'),
  ...T('draw', 'Mal mir mal ein Herz|Zeichne bitte einen Tannenbaum|Male einen Schneemann auf den Bildschirm|Kannst du ein Pferd malen|Mal zwei blaue Kreise|Schreib guten Morgen Mama auf den Bildschirm'),
  ...T('wipe', 'Wisch das bitte weg|Mach die Zeichnung wieder weg|Radier die Zeichnung aus'),
  ...T('mark', 'Umkreise mal den Knopf Teilen|Zeig mir wo Drucken ist|Wo ist der Knopf Exportieren'),
  ...T('ask', 'Lösch das Foto|Mach das Bild kleiner|Halt mir den Platz frei im Kalender|Schließ alle Tabs'),
  ...T('hold', 'Halte D gedrückt|Halte die Taste W vier Sekunden gedrückt|Drück und halte die Leertaste|Halt mal die linke Maustaste gedrückt|Halte den Knopf Sprechen gedrückt|Halte den Pfeil nach unten gedrückt'), ...T('release', 'Lass die Taste wieder los|Lass jetzt los|Bitte loslassen'),
  ...T('quit', 'Schließ mal alle Apps die du aufgemacht hast|Mach bitte alle Apps zu|Beende alles was du geöffnet hast'),
  ...T('draw', 'Schreib auf den Bildschirm hallo|Zeichne einen Pfeil auf den Knopf'), // was davon nur Claude kann, entscheidet Plan.swift
  ...neu,
];
module.exports.neu = neu.length;
