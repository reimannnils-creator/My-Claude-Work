import cv2
import torch,numpy as np,json,struct,pickle,base64,io,sys,os,re
from PIL import Image
from nets import *;from voc import V,M,NM;from export import build
def b64(b): return base64.b64encode(b).decode()
def blob(h,body): j=json.dumps(h,separators=(',',':'),ensure_ascii=False).encode();j+=b' '*(-len(j)%4);return struct.pack('<I',len(j))+j+body
st=np.load('data/lstat.npy') if os.path.exists('data/lstat.npy') else np.stack([np.zeros(8),np.ones(8)])
def get(p,f,k=None):
    if os.path.exists(p): q=torch.load(p,weights_only=False,map_location='cpu');return q[k] if k else q
    print('ACHTUNG: ohne',p);return f().state_dict()
cfg=dict(V=len(V),C=8,c=192,d=384,L=8,h=6,T=16)
G='gpu/stand/';lade=lambda p:torch.load(G+p,weights_only=False,map_location='cpu');sch=lade('scharf.pt')
def erw(q):      # Netze, die den neuen Wortschatz noch nicht kennen: neue Woerter wirken dort wie ein mittleres Wort
    e=q['emb.weight'].float()
    if len(e)<len(V):q=dict(q);q['emb.weight']=torch.cat([e,e[1:196].mean(0,keepdim=True).repeat(len(V)-len(e),1)]).half();print('Wortschatz ergaenzt',len(e),'->',len(V))
    return q
mods={'d.':erw(lade('haupt.pt')['ema']),'a.':sch['a'],'r.':sch['r'],'l.':{k:v.float() for k,v in torch.load('oi/licht256.pt',weights_only=False,map_location='cpu')['e'].items()}}
if os.path.exists('oi/rs7.pt'):mods['s.']={k:v.float() for k,v in torch.load('oi/rs7.pt',weights_only=False,map_location='cpu')['m'].items()}      # Schaerfung 256 -> 512 -> 1024, groesser, auf das Licht-Netz abgestimmt
elif os.path.exists('oi/rs6.pt'):_n,_a=torch.load('oi/rs6.pt',weights_only=False,map_location='cpu')['m'],torch.load('gpu/stand/scharf.pt',weights_only=False,map_location='cpu')['r'];mods['s.']={k:.7*_n[k].float()+.3*_a[k].float() for k in _n}      # Schaerfung 256 -> 512 -> 1024, auf das Licht-Netz abgestimmt
mods['z.']=torch.load('zuord4.pt',weights_only=False,map_location='cpu');mods['y.']=torch.load('zuord4f.pt',weights_only=False,map_location='cpu')
if os.path.exists(G+'frei.pt'):mods['f.']=lade('frei.pt')['ema']
else:
    from nets_gpu import Frei;print('ACHTUNG: Freisteller noch ungelernt');mods['f.']=Frei().state_dict()
mods['x']={'.'+k:v for k,v in erw(lade('fuchs.pt')['ema']).items()}
UR=[]
if os.path.exists('urteil.pt'):      # eigener Pruefer: ein Kopf fuer alles, einer fuer Fuechse
    for k,q in zip(('uh.','uf.'),(lambda o:(o['h'],o['f']))(torch.load('urteil.pt',weights_only=False))):mods[k]=dict(m=q['m'],s=q['s'],W=q['W'],b=q['B']);UR.append(dict(k=q['k'],w=q['w'],max=q.get('max',1.5),echt=q.get('echt',.5)))
n=build(mods,dict(cfg,u=UR,mu=[float(x) for x in st[0]],sd=[float(x) for x in st[1]],rn=6,L2=4),'/tmp/net.bin');print('Netz',n/1e6)
from texlib4 import TX,TF,TG,TT,TMEAN,NM,FU,ALT,TE,TEN
import texlib as ALTE
nu=len(TX);bl=list(TX);names=[a for a,_ in NM];an=[a for a,_ in ALTE.NM_]
def such(*w):return [i for i,n in enumerate(names) if n in w]
tr=dict(holz=[i for i,(a,t) in enumerate(NM) if 'wood boards' in t or t=='special wood surfaces' and any(q in a for q in('weathered','rough sawn','old barn','mossy','driftwood','bamboo','olive'))],stein=[i for i,(a,t) in enumerate(NM) if t=='rock and stone' and any(q in a for q in('granite','limestone','sandstone','slate','marble'))],boden=[i for i,(a,t) in enumerate(NM) if 'wood boards' in t and 'knothole' not in a],etikett=[],banner=[])
for k,L in dict(etikett=['blank old parchment','blank paper'],banner=['white linen','blank banner cloth']).items():
    for n in L:tr[k].append(len(bl));bl.append(ALTE.TX[an.index(n)])
te=[]
for t,(n,_) in zip(TE,TEN):te.append(dict(n=n,i=len(bl)));bl.append(t)
B=[];O=[0]
for t in bl:
    b=io.BytesIO();Image.fromarray(t).save(b,'WEBP',quality=66,method=4);B.append(b.getvalue());O.append(O[-1]+len(B[-1]))
LAY=pickle.load(open('oi/vorlagen256.pkl','rb')) if os.path.exists('oi/vorlagen256.pkl') else [];LAY=[q for q in LAY if not q[1]];lo=O[-1];SCH=set(pickle.load(open('oi/hoch.pkl','rb')))
for t_,fu_,w_,_u,_i in LAY:B.append(w_);O.append(O[-1]+len(w_))
li=O[len(bl):];RG=[];_c={}
for t_,*_ in LAY:
    k_=t_[0] if t_ else 0;RG.append(min(60,_c.get(k_,0))//6);_c[k_]=_c.get(k_,0)+1
UL=sorted({q[3] for q in LAY});lay=dict(t=[[int(i) for i in t_] for t_,*_ in LAY],r=RG,u=UL,ui=[UL.index(q[3]) for q in LAY],i=[x-lo for x in li],o=lo,w={},s=''.join('2' if q[4]>=2*10**7 else '1' if q[4]>=10**7 or q[4] in SCH else '0' for q in LAY)) if LAY else None;O=O[:len(bl)+1];print('Vorlagen',len(LAY),(li[-1]-lo)/1e6 if LAY else 0)
import csv;UQ0={r[0]:r[1] for r in csv.reader(open('quellen/openimages_urheber.csv'))};FV=pickle.load(open('oi/fuchsvorl.pkl','rb'));fi=[sum(len(x) for x in B)]      # ganze Fuchsbilder als Farbflaechen (CC BY 2.0), dazu die Fuchsmaske zum Umfaerben
for q in FV:
    for w_ in q[4:6]:B.append(w_);fi.append(fi[-1]+len(w_))
fv=dict(a=[q[0] for q in FV],v=[q[1] for q in FV],f=[q[2] for q in FV],o=[q[3] for q in FV],i=fi,u=[UQ0.get(q[6],'unbekannt') for q in FV]);print('Fuchsbilder',len(FV),(fi[-1]-fi[0])/1e6)
# Fell fuer die Textur-Hilfe: nur feine, gleichmaessige Haare (keine Locken, Flecken, Streifen, Haut, Zweifarbiges)
def _grob(t):
    a=cv2.cvtColor(np.asarray(t),cv2.COLOR_RGB2GRAY).astype(np.float32);h=a-cv2.GaussianBlur(a,(0,0),13);return cv2.GaussianBlur(h,(0,0),4).std()/(h.std()+1e-3)
_nein={2342,2326,3548,2325,732,748,3416,1500,3241,1503,3551,3679,3242,723,3389,3601,1474,742,726,778,798,762,813,795,810,794,809,1682,1698,782,766,1692,1705,1689,1499,3604}
fe=[int((TG[i]!=8 or (_grob(TX[i])<(.6 if FU[i] else .5) and i not in _nein)) and (TG[i] not in(4,5,11,19,20,21,23) or _grob(TX[i])<(.5 if TG[i]<12 else .42))) for i in range(nu)];print('fein: Fell',sum(fe[i] for i in range(nu) if TG[i]==8),*[(int(g),sum(fe[i] for i in range(nu) if TG[i]==g),int((np.asarray(TG)==g).sum())) for g in(4,5,11,19,20,21,23)])
tex=blob(dict(fe=fe,fv=fv,lay=lay,n=nu,neu=int((~ALT).sum()),g=[int(x) for x in TG],fu=[int(x) for x in FU],t=[sorted(int(i) for i in q) for q in TT],i=O,tr=tr,te=te),TF.astype('<f4').tobytes()+TMEAN.astype('<f4').tobytes()+b''.join(B));print('Texturen',nu,len(tex)/1e6,{k:len(v) for k,v in tr.items()})
F=pickle.load(open('fonts/fonts2.pkl','rb'));o=[0]
for f in F:o.append(o[-1]+len(f[2]))
ti=lambda n:' '.join(w if w in('sc','tt') and 0 else w.capitalize() for w in n.split('-'))
font=blob(dict(n=[ti(f[0]) for f in F],i=o),b''.join(f[2] for f in F));print('Schriften',len(font)/1e6)
SH={'fuchszahl':'Fuchs','fuchszwei':'von vorn','fuchsdrei':'von der Seite','flaechenmodus':'Flächen'}
de=[''];
for l in open('lex.txt').read().split('\n')+open('lex2.txt').read().split('\n'):
    if ':' in l:
        k,v=l.strip().split(':');w=v.split(',')[0];de.append(SH.get(k,k if k in('gold','rest') or not w else w))
from voc import ANI,OBJ
from voc import M2
m={**{k:v for k,v in M.items() if v<196},**M2};
for z in '''rose rosen tulpe tulpen sonnenblume sonnenblumen orchidee lilie gänseblümchen mohn:flower;küken huhn henne hahn:chicken;welpe welpen dackel mops pudel labrador schäferhund golden:dog;kätzchen kater:cat;fohlen stute hengst pony:horse;kalb stier bulle:cow;lamm:sheep;kaninchen häschen:rabbit;adler:eagle;falke habicht bussard:hawk;krähe rabe:crow;spatz meise amsel rotkehlchen:bird;kakadu ara:parrot;kröte:frog;leguan gecko eidechse:lizard;orca buckelwal:whale;goldfisch:fish;schimpanse gorilla affe:monkey;nilpferd:hippo;nashorn:rhino;cabrio limousine kombi suv taxi:car;transporter lieferwagen kleinbus:van;laster lastwagen lkw:truck;doppeldecker reisebus:bus;stiefel stiefelette:boots;pumps sneaker turnschuh turnschuhe:shoe;becher:cup;schüssel schale:bowl;krug kanne:jar;hammer:hammer;schraubenschlüssel:wrench;schraubenzieher schraubendreher:tool;koffer:suitcase;ranzen schulranzen rucksack:backpack;handtasche tasche:bag;armbanduhr:watch;wecker wanduhr:clock;couch sofa:sofa;flügel klavier:piano;notebook macbook:laptop;smartphone:phone;fotoapparat spiegelreflexkamera:camera;taschenlampe fernbedienung toaster mikrowelle waschmaschine taschenrechner:device;lippenstift:cosmetics;würfel:dice;drachen:kite;heißluftballon:balloon;kürbis:pumpkin;paprika:pepper;möhre karotte:vegetable;wassermelone:fruit;zitrone:lemon;erdbeere:strawberry;hamburger cheeseburger:burger;törtchen muffin cupcake:cupcake;torte kuchen:cake;croissant brötchen:bread;pfannkuchen:food;keks plätzchen:cookie;ente erpel:duck;schwan:swan;gans:goose;pfanne topf:pot;löffel:spoon;messer:knife;kerze:candle;schildkröte:turtle;igel:hedgehog;waschbär:raccoon;polarfuchs silberfuchs rotfuchs:fox;eisbär:bear;schneeleopard gepard jaguar:leopard;maus hamster:mouse;esel maultier:donkey;ziege ziegenbock:goat'''.split(';'):
    ws,z_=z.split(':')
    if z_ in V:
        for w_ in ws.split():m.setdefault(w_,V.index(z_))
    else:print('ohne Wort',z_)
assert len(de)==len(V),(len(de),len(V))
LEX=json.dumps(dict(v=V,d=de,m=m,ani=sorted(int(i) for i in ANI),obj=sorted(int(i) for i in OBJ),z=json.load(open('oi/zusatz.json')) if os.path.exists('oi/zusatz.json') else []),ensure_ascii=False,separators=(',',':'))
js=open('nn.js').read()+'\n'+open('collage.js').read()+'\n'+open('app/app.js').read().replace('%%LEX%%',LEX).replace('/* --- Malen --- */',open('app/szene.js').read()+'/* --- Malen --- */')
js=js.replace("if(typeof module!=='undefined')module.exports={NN,Bild};",'').replace("if(typeof module!=='undefined')module.exports=Collage;",'')
h=open('app/index.src.html').read().replace('%%JS%%',js).replace('%%NET%%',b64(open('/tmp/net.bin','rb').read())).replace('%%TEX%%',b64(tex)).replace('%%FONT%%',b64(font))
os.makedirs('out',exist_ok=True);open('out/bildwerk.html','w').write(h);print('HTML',len(h)/1e6,'MB')
