import mirror_json as J
ok = 0; bad = 0
def t(label, cond):
    global ok, bad
    if cond: ok += 1
    else: bad += 1; print('FEHLER:', label)
good = '{"subject":"en","kind":"vocab","title":"Food","units":[{"title":"Basics","cards":[{"a":"bread","b":"Brot","ex":"I like bread.","ex_tr":"Ich mag Brot."},{"a":"to cook","b":"kochen"}]}]}'
p = J.parse_course(good); t('gut', p and p['subject'] == 'en' and len(p['units'][0]['cards']) == 2 and p['units'][0]['cards'][0]['exTr'] == 'Ich mag Brot.')
p = J.parse_course('Klar, hier ist dein Kurs:\n```json\n' + good + '\n```\nViel Spaß!'); t('Zaun+Prosa', p and p['title'] == 'Food')
p = J.parse_course('```json\n' + good[:-20]); t('Zaun offen+abgeschnitten', p is not None)
trunc = '{"subject":"en","kind":"vocab","title":"Food","units":[{"title":"Basics","cards":[{"a":"bread","b":"Brot"},{"a":"cheese","b":"Käse"},{"a":"butt'
p = J.parse_course(trunc); t('abgeschnitten mitten im Wort', p and len(p['units'][0]['cards']) == 2)
trunc2 = '{"title":"T","units":[{"title":"U1","cards":[{"a":"x","b":"y","ex":["s","t"],"mnemonic":"abc'
p = J.parse_course(trunc2); t('abgeschnitten nach ex-Array', p and p['units'][0]['cards'][0]['ex'] == 's' and p['units'][0]['cards'][0]['exTr'] == 't')
p = J.parse_course('{"units":[{"title":"A","cards":[{"a":"x","b":"y"},]},],}'); t('hängende Kommas', p and len(p['units'][0]['cards']) == 1)
p = J.parse_course('{"title":"T","units":[{"title":"A","cards":[{"a":"the house","b":"das "Haus" hier"}]}]}'); t('innere Anführungszeichen', p and p['units'][0]['cards'][0]['b'] == 'das "Haus" hier')
p = J.parse_course('{"title":"T","units":[{"title":"A","cards":[{"a":"x","b":"zeile1\nzeile2"}]}]}'); t('roher Zeilenumbruch', p and p['units'][0]['cards'][0]['b'] == 'zeile1 zeile2')
p = J.parse_course('[["bread","Brot"],["cheese","Käse","I eat cheese.","Ich esse Käse."]]'); t('Paar-Listen', p and len(p['units'][0]['cards']) == 2 and p['units'][0]['cards'][1]['exTr'] == 'Ich esse Käse.')
p = J.parse_course('{"cards":[{"front":"bread","back":["Brot","Brotlaib"]}]}'); t('Alias + Liste', p and p['units'][0]['cards'][0]['b'] == 'Brot / Brotlaib')
p = J.parse_course('<think>Ich überlege {"a":1}</think>{"units":[{"title":"A","cards":[{"a":"x","b":"y"}]}]}'); t('think-Block', p and len(p['units']) == 1)
p = J.parse_course('Tut mir leid, das kann ich nicht.'); t('kein JSON', p is None)
p = J.parse_course('{"units":[]}'); t('leer', p is None)
p = J.parse_course('{"units":[{"title":"A","cards":[{"a":"","b":"y"},{"a":"ok","b":"ja"}]}]}'); t('a leer verworfen', p and len(p['units'][0]['cards']) == 1)
e = J.extract('{"cards":[{"i":0,"ex":"We eat.","ex_tr":"Wir essen."}]}'); t('enrich extract', isinstance(e, dict))
print('ok', ok, 'fehler', bad)
