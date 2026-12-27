// Beispielsätze für Minecraft. Gelten nur, solange das Spiel vorne ist: node trainieren.js --spiel --schreiben
// Neue Beispiele einfach ergänzen. Was hier „task“ heißt, macht Claude mit Hinsehen.
const L = s => s.split('|').map(x => x.trim()).filter(Boolean);
const moves = {
  walk: L('Geh vorwärts|Lauf|Lauf los|Geh nach vorne|Lauf geradeaus|Geh weiter|Lauf weiter|Geh los|Vorwärts|Nach vorne|Geh fünf Blöcke vor|Lauf zehn Blöcke geradeaus|Geh ein Stück vor|Geh ein bisschen nach vorne|Beweg dich vorwärts|Lauf drei Sekunden|Geh einfach geradeaus|Lauf nach vorne|Drei Schritte vor|Immer weiter geradeaus|Lauf wieder los|Geh wieder los|Lauf jetzt weiter|Lauf ein Stück|Geh vor'),
  sprint: L('Renn|Renn los|Sprinte|Lauf schnell|Renn geradeaus|Schneller laufen|Renn weg|Lauf so schnell du kannst|Sprinte nach vorne|Renn zwanzig Blöcke|Lauf schneller|Renn schnell weiter|Beeil dich lauf'),
  back: L('Geh zurück|Geh rückwärts|Zurück|Lauf rückwärts|Geh zwei Blöcke zurück|Einen Schritt zurück|Geh nach hinten|Rückwärts|Weg von der Kante|Lauf ein Stück zurück|Drei Schritte zurück'),
  left: L('Geh nach links|Lauf nach links|Einen Schritt nach links|Geh zwei Blöcke nach links|Seitwärts nach links|Nach links gehen|Ein Stück nach links laufen|Weich nach links aus|Links rüber'),
  right: L('Geh nach rechts|Lauf nach rechts|Einen Schritt nach rechts|Geh zwei Blöcke nach rechts|Seitwärts nach rechts|Nach rechts gehen|Ein Stück nach rechts laufen|Weich nach rechts aus|Rechts rüber'),
  jump: L('Spring|Springe|Spring mal|Hüpf|Spring hoch|Spring dreimal|Einmal springen|Jump|Hüpf hoch|Spring zweimal|Springen|Spring über den Block|Spring drüber'),
  sneak: L('Schleich|Schleichen|Duck dich|Geh in die Hocke|Schleich vorwärts|Ducken|Bleib geduckt|Sneaken|Mach dich klein|Schleiche'),
  halt: L('Bleib stehen|Hör auf zu laufen|Nicht weiterlaufen|Lass los|Steh still|Stehen bleiben|Hör auf|Anhalten bitte|Nicht mehr laufen|Bleib da stehen|Hör auf abzubauen|Nicht mehr schleichen|Steh wieder auf|Hör auf zu rennen'),
  dig: L('Bau das ab|Bau den Block ab|Bau ab|Hau den Block weg|Grab|Grab da|Bau den Stein ab|Brich den Block ab|Mach den Block kaputt|Abbauen|Bau das mal ab|Hau das weg|Bau diesen Block ab|Linke Maustaste gedrückt halten|Weiter abbauen|Weiter graben|Grab weiter runter|Buddel|Zerstör den Block'),
  hit: L('Schlag zu|Hau drauf|Greif an|Schlag|Schlag ihn|Hau ihn|Angriff|Kämpf|Schlag dreimal zu|Hau den Zombie|Schlag auf das Monster|Zuschlagen|Attacke|Linksklick'),
  use: L('Setz den Block|Setz einen Block hin|Platzier den Block|Stell den Block hin|Mach die Tür auf|Öffne die Tür|Mach die Tür zu|Öffne die Kiste|Mach die Truhe auf|Benutz das|Rechtsklick|Block setzen|Leg den Block hin|Drück den Hebel|Öffne die Werkbank|Setz die Fackel|Stell eine Fackel hin|Öffne den Ofen|Leg dich ins Bett'),
  eat: L('Iss was|Iss|Iss das Fleisch|Essen|Iss das Brot|Trink den Trank|Trink das|Ich habe Hunger iss was|Iss den Apfel|Mal was essen'),
  inventory: L('Öffne das Inventar|Inventar|Mach das Inventar auf|Inventar auf|Zeig das Inventar|Inventar zu|Mach das Inventar wieder zu|Schließ das Inventar|Zeig mir meine Sachen|Rucksack auf|Kiste wieder zu|Mach die Kiste zu'),
  menu: L('Spielmenü|Mach das Menü auf|Zurück ins Spiel|Zurück zum Spiel|Menü auf|Menü zu|Escape|Drück Escape|Weiterspielen|Spiel pausieren|Mach das Menü zu'),
  turn_left: L('Dreh dich nach links|Schau nach links|Guck nach links|Links gucken|Dreh nach links|Nach links drehen|Dreh dich ein bisschen nach links|Schau ein Stück nach links|Links schauen|Kopf nach links|Dreh dich neunzig Grad nach links|Blick nach links'),
  turn_right: L('Dreh dich nach rechts|Schau nach rechts|Guck nach rechts|Rechts gucken|Dreh nach rechts|Nach rechts drehen|Dreh dich ein bisschen nach rechts|Schau ein Stück nach rechts|Rechts schauen|Kopf nach rechts|Dreh dich neunzig Grad nach rechts|Blick nach rechts'),
  turn_around: L('Dreh dich um|Umdrehen|Schau hinter dich|Guck nach hinten|Dreh um|Einmal umdrehen|Was ist hinter mir dreh dich um|Kehrt|Schau mal nach hinten'),
  look_up: L('Schau nach oben|Guck hoch|Schau hoch|Blick nach oben|Guck in den Himmel|Schau zum Himmel hoch|Blick in den Himmel|Kopf hoch|Guck nach oben|Schau ein bisschen höher|Weiter nach oben schauen'),
  look_down: L('Schau nach unten|Guck runter|Schau auf den Boden|Blick nach unten|Guck auf den Boden|Kopf runter|Guck nach unten|Schau ein bisschen tiefer|Schau ganz nach unten'),
  slot: L('Nimm das dritte Item|Slot drei|Nimm Platz fünf|Nimm den ersten Gegenstand|Wechsel auf Slot zwei|Platz vier|Nimm das Zweite|Nummer sieben in die Hand|Nimm die Nummer eins|Wähl den fünften Platz|Slot neun|Nimm den letzten Slot|Nimm den vierten'),
};
// Dafür muss jemand hinsehen und planen.
const task = L(`Bau ein Haus|Bau mir ein kleines Haus aus Holz|Such einen Baum|Fäll den Baum|Fäll einen Baum|Hol Holz|Sammel Holz|Bau eine Brücke|Geh zum Dorf|Geh zu dem Baum da|Lauf zum Wasser|Geh in die Höhle|Such Diamanten|Töte das Schwein|Töte den Zombie|Mach mir eine Werkbank|Bau eine Werkbank|Stell eine Spitzhacke her
|Mach eine Holzspitzhacke|Crafte ein Schwert|Bau einen Turm|Grab dich nach unten bis zum Stein|Geh nach Hause|Such mein Haus|Folge dem Weg|Pflanz Weizen an|Zähm den Wolf|Leg die Sachen in die Kiste|Räum mein Inventar auf|Zieh die Rüstung an|Schlaf im Bett|Überleb die Nacht|Spiel Minecraft|Spiel für mich|Spiel weiter
|Starte eine neue Welt|Öffne meine Welt|Geh auf einen Server|Schreib hallo in den Chat|Stell den Kreativmodus ein|Mach es Tag|Bau weiter|Nochmal|Mach das nochmal|Mach weiter|Was siehst du|Wo bin ich|Wie viel Leben habe ich noch|Was habe ich im Inventar|Welcher Block ist das|Was ist das für ein Tier|Was ist das hier für ein Block|Wie baue ich einen Ofen|Bau eine Mauer um das Haus
|Klick auf Einzelspieler|Geh aus der Höhle raus|Lauf um den Baum herum|Nimm die Spitzhacke|Nimm das Schwert|Hol mir das Item da|Sammel das auf|Flieh vor dem Creeper|Geh über die Brücke|Kletter die Leiter hoch|Schwimm ans Ufer|Bau die ganze Wand ab|Bau zehn Blöcke Stein ab|Setz zehn Blöcke in eine Reihe|Bau eine Treppe|Lauf bis zum Berg
|Dreh dich zum Dorf|Schau dir das Haus an|Finde ein Dorf|Mach Licht in die Höhle|Such Kohle|Schmelz das Eisen|Reite auf dem Pferd|Geh angeln|Wirf das weg|Ja|Nein|Genau|Das andere|Stell die Grafik runter|Ändere die Mausempfindlichkeit|Mach die Welt zu und speicher|Beende Minecraft|Tausch mit dem Dorfbewohner`);
// Das gehört zum Mac und nicht zum Spiel.
const system = L(`Lauter|Mach lauter|Leiser|Mach leiser|Ton aus|Musik an|Musik aus|Nächstes Lied|Öffne Safari|Öffne Pages|Öffne Discord|Geh auf YouTube|Such auf YouTube nach Minecraft Tutorials|Such nach einem Bauplan für ein Haus|Google wie man einen Ofen baut|Öffne die Einstellungen vom Mac|Neuer Tab|Mach ein Bildschirmfoto|Schließ Safari
|Beende Pages|Mach die Fotos App auf|Heller|Mach den Bildschirm dunkler|Vollbild|Mach das Vollbild|Fenster minimieren|Mal ein Herz auf den Bildschirm|Wisch das weg|Schreib hallo auf den Bildschirm|Öffne den Rechner|Kopier das|Alles markieren|Halte W gedrückt|Halte die Leertaste gedrückt|Halte Shift drei Sekunden gedrückt
|Schließ alle Apps die du geöffnet hast|Mach alles wieder zu|Schreib Claude dass er weitermachen soll|Zu laut|Zu leise|Stell den Ton ab`);
const ignore = L(`Wir essen heute Abend Pizza|Mama wann gibt es Essen|Hast du deine Hausaufgaben gemacht|Ich gehe jetzt duschen|Komm mal runter das Essen ist fertig|Oh Mann ist das schwer|Boah cool|Das gibts doch nicht|Der Hund muss noch raus|Ich bin so müde|Haha das war lustig|Alter war das knapp|Oh nein ein Creeper|Papa kommt gleich
|Kannst du mir mal das Wasser geben|Ich glaube es regnet gleich|Gestern haben wir im Garten gespielt|Weißt du noch letztes Jahr|Hast du das gesehen|Wie war dein Tag|Tim hat gesagt er kommt später|Wo sind meine Schuhe|Das Video war echt gut|Ich muss gleich los`);
const T = (l, s) => s.split('|').map(x => [x.trim(), l]);
module.exports = {
  sets: { task, system, ignore, ...moves }, never: ['task'],
  tests: [
    ...T('walk', 'Lauf mal geradeaus|Geh acht Blöcke nach vorne|Geh mal vor|Jetzt lauf wieder los|Lauf bitte weiter'), ...T('sprint', 'Renn mal los|Sprinte zehn Blöcke|Lauf ganz schnell'), ...T('back', 'Geh mal ein Stück zurück|Lauf fünf Blöcke rückwärts'),
    ...T('left', 'Geh drei Blöcke nach links|Mach einen Schritt nach links'), ...T('right', 'Geh drei Blöcke nach rechts|Mach einen Schritt nach rechts'), ...T('jump', 'Und jetzt spring|Spring fünfmal|Hüpf mal'), ...T('sneak', 'Schleich mal|Geh geduckt'),
    ...T('halt', 'Bleib mal stehen|Jetzt nicht mehr laufen|Hör auf damit'), ...T('dig', 'Bau den Block da ab|Mach den Stein kaputt|Grab weiter|Bau das bitte ab'), ...T('hit', 'Schlag mal zu|Greif ihn an|Hau zu'),
    ...T('use', 'Setz da einen Block hin|Mach mal die Tür auf|Öffne mal die Truhe|Stell die Werkbank hin'), ...T('eat', 'Iss mal was|Iss das Steak'), ...T('inventory', 'Mach mal das Inventar auf|Inventar bitte'),
    ...T('turn_left', 'Guck mal nach links|Dreh dich weiter nach links'), ...T('turn_right', 'Guck mal nach rechts|Dreh dich weiter nach rechts'), ...T('turn_around', 'Dreh dich mal um|Schau mal hinter dich'), ...T('look_up', 'Guck mal nach oben|Schau in den Himmel'), ...T('look_down', 'Guck mal runter|Schau mal auf den Boden'),
    ...T('slot', 'Nimm Slot vier|Nimm den dritten Slot|Wechsel auf Platz eins'),
    ...T('task', 'Bau mir ein Schloss|Hol mir zehn Holz|Such ein Dorf|Töte die Kuh|Mach eine Steinspitzhacke|Geh zu dem Haus|Bau eine Treppe nach oben|Fäll mal den Baum da|Spiel mal selbst weiter|Pflanz einen Baum|Was ist das für ein Block|Schreib im Chat ich komme gleich'),
    ...T('system', 'Mach mal lauter|Öffne mal Safari|Such auf YouTube nach Redstone|Mach die Musik aus|Beende Blockbench|Halte die linke Maustaste gedrückt'), ...T('ignore', 'Oh Gott ist das dunkel hier unten Mama|Wann kommt Papa nach Hause|Das Essen ist gleich fertig|Haha voll gut'),
  ],
};
