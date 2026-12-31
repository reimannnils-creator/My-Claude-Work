# Baut words.js (Textverstehen genau wie in der App) und lex.json
import re,json,sys,shutil,os
O=sys.argv[1];os.chdir('/home/claude/own')
h=open('out/bildwerk.html').read();i=h.index('LEX={')+4;LEX,_=json.JSONDecoder().raw_decode(h[i:])
a=open('app/app.js').read()
teil=a[a.index('/* --- Text verstehen'):a.index('/* --- Daten --- */')]
js='const LEX='+json.dumps(LEX,ensure_ascii=False)+",NW=w=>LEX.v.indexOf(w),FM=NW('flaechenmodus');\n"+teil+'''
function rng(s){let a=s>>>0;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
const d=JSON.parse(require('fs').readFileSync(0,'utf8')),v=verstehe(d.p,''),fw=d.fuchs||v.ids.includes(NW('fox'));let ids=v.ids.slice(0,14),leer=[];
if(fw){const o=fuchsWahl(d.p,ids);ids=fuchsIds(o,rng(d.seed));leer=[NW('fuchszahl')];}
process.stdout.write(JSON.stringify({ids,leer,fuchs:fw,grund:[...new Set(ids.map(i=>LEX.b[i]||i))],deutsch:v.ids.map(i=>LEX.d[i]),fremd:v.fremd.slice(0,8)}));
'''
open(O+'/words.js','w').write(js);json.dump(LEX,open(O+'/lex.json','w'),ensure_ascii=False)
shutil.copy('gpu/nets.py',O);shutil.copy('licht_net.py',O)
