import re
from words import norm
V=['<pad>'];M={}
for l in open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)),'lex.txt')):
    if ':' in l:
        k,v=l.strip().split(':');V.append(k)
        for w in [k]+v.split(','): M.setdefault(w.strip(),len(V)-1)
NM={}
for w,i in M.items(): NM.setdefault(norm(w),i);NM.setdefault(w,i)
EX={'see','still','fall','spring','coat','bill','track','buck','stand','bear','bears','mirror','ast','weg','tan','trail','crop','spot','fir','horn','ruhig','flat','tern','wood','building','plain','stall','ship','dock','spray','lying','capped','ground','calm','alone','close','deep','bright','ring','strom','ara','flach'}
I={w:i for i,w in enumerate(V)}
def cap(c):
    r=[];c='.'.join(c.split('.')[:4])
    b=re.search(r'\b(a|an|the|black|brown|polar|grizzly|two|this|three) (large |small |young |big )?bears?\b',c)
    for w in re.findall(r"[a-z]+",c):
        i=0 if w in EX else (M.get(w) or NM.get(norm(w)))
        if i and i not in r:r.append(i)
    if b:r.append(I['bear'])
    if re.search(r'close-up|close up|closeup',c) and I['close'] not in r:r.append(I['close'])
    if re.search(r'milky way|night sky|starry',c):
        for k in('star','night'):
            if I[k] not in r:r.append(I[k])
    return r[:20]
ANI=set(range(I['animal'],I['flock']))
# --- Erweiterung fuer 'alles': Fahrzeuge, Stadt, Raeume, Geraete, Spielzeug, Kleinkram, Essen, Material, Aufnahmeart ---
import os as _o
GR={};M2={};NEU0=len(V);_g=''
for l in open(_o.path.join(_o.path.dirname(_o.path.abspath(__file__)),'lex2.txt')):
    l=l.strip()
    if l.startswith('@'):_g=l[1:]
    elif ':' in l:
        k,v=l.split(':');V.append(k);I[k]=len(V)-1;GR.setdefault(_g,set()).add(len(V)-1)
        for w in [k]+v.split(','):M2.setdefault(w.strip(),len(V)-1)
ANI|=GR['tier2']
OBJ=set().union(*[GR[g] for g in('fahrzeug','geraet','spielzeug','kleinkram','essen')])
# Woerter, die in englischen Bildtexten etwas anderes heissen als im Deutschen
EX2=set('laden bank bad can rad her dom tor tee tau ring latte cap port platform station handy square single key button mutter kran korb hut boot rat dose store box gericht tasche topf print display pc chip schale emu stoff alt round pattern row jet art modern old brand chain stall flat nut pan hai rabe leather product interior plate park steps bell gate wall walls machine device brass wire wires platform chain fork port'.split())-{'plate','wall','walls','wire','leather','pattern','round','jet','old','modern','interior','machine','device','chain','gate','platform','park'}
N2={};NIE=set('seen regal tier tiers stern strand strands falls stalls stall shade shades spots tal rosa ei wal lilas alms rind platform platforms gate gates coat coats spheres sphere does bills bank banks feeding bull wales see still park parks rad roller boot can cap port fall falls grass gras gra'.split())-{'park','parks','grass','boot','gate','gates'}
for w,i in M2.items():
    if ' ' not in w and w not in EX2:N2.setdefault(norm(w),i);N2.setdefault(w,i)
P2=[(re.compile(r'\b'+re.escape(w)+r's?\b'),i) for w,i in M2.items() if ' ' in w]
AB=[I[x] for x in('house','road','boat','glow')]
def cap2(c,n=4):       # englischer Bildtext -> alte und neue Woerter in Reihenfolge ihres Vorkommens
    c='.'.join(c.lower().split('.')[:n]);r=[]
    for p,i in P2:
        m=p.search(c)
        if m:r.append((m.start(),i))
    for m in re.finditer(r'[a-z]+',c):
        w=m.group()
        if w in NIE:continue
        if w=='grass':r.append((m.start(),I['grass']));continue
        i=N2.get(w) or N2.get(norm(w))
        if i is None and w not in EX:i=M.get(w) or NM.get(norm(w))
        if i:r.append((m.start(),i))
    o=[]
    for _,i in sorted(r):
        if i not in o:o.append(i)
    if re.search(r'close-up|close up|closeup|macro',c) and I['close'] not in o:o.append(I['close'])
    if re.search(r'milky way|night sky|starry',c):o+=[I[k] for k in('star','night') if I[k] not in o]
    return o[:18]
