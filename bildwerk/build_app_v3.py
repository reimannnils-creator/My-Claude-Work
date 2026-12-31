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
mods={'d.':lade('haupt.pt')['ema'],'a.':sch['a'],'r.':sch['r'],'e.':lade('detail.pt')['ema']}
from zuord3 import ZN
mods['z.']=get('zuord3.pt',ZN);mods['y.']=get('zuord3f.pt',ZN)
if os.path.exists(G+'frei.pt'):mods['f.']=lade('frei.pt')['ema']
else:
    from nets_gpu import Frei;print('ACHTUNG: Freisteller noch ungelernt');mods['f.']=Frei().state_dict()
mods['x']={'.'+k:v for k,v in lade('fuchs.pt')['ema'].items()}
n=build(mods,dict(cfg,mu=[float(x) for x in st[0]],sd=[float(x) for x in st[1]],rn=6,L2=4),'/tmp/net.bin');print('Netz',n/1e6)
from texlib3 import TX,TF,TG,TT,TMEAN,NM,FU,ALT,TE,TEN
import texlib as ALTE
nu=len(TX);bl=list(TX);names=[a for a,_ in NM];an=[a for a,_ in ALTE.NM_]
def such(*w):return [i for i,n in enumerate(names) if n in w]
tr=dict(holz=[i for i,(a,t) in enumerate(NM) if 'wood boards' in t or t=='special wood surfaces' and any(q in a for q in('weathered','rough sawn','old barn','mossy','driftwood','bamboo','olive'))],stein=[i for i,(a,t) in enumerate(NM) if t=='rock and stone' and any(q in a for q in('granite','limestone','sandstone','slate','marble'))],etikett=[],banner=[])
for k,L in dict(etikett=['blank old parchment','blank paper'],banner=['white linen','blank banner cloth']).items():
    for n in L:tr[k].append(len(bl));bl.append(ALTE.TX[an.index(n)])
te=[]
for t,(n,_) in zip(TE,TEN):te.append(dict(n=n,i=len(bl)));bl.append(t)
B=[];O=[0]
for t in bl:
    b=io.BytesIO();Image.fromarray(t).save(b,'WEBP',quality=66,method=4);B.append(b.getvalue());O.append(O[-1]+len(B[-1]))
tex=blob(dict(n=nu,neu=int((~ALT).sum()),g=[int(x) for x in TG],fu=[int(x) for x in FU],t=[sorted(int(i) for i in q) for q in TT],i=O,tr=tr,te=te),TF.astype('<f4').tobytes()+TMEAN.astype('<f4').tobytes()+b''.join(B));print('Texturen',nu,len(tex)/1e6,{k:len(v) for k,v in tr.items()})
F=pickle.load(open('fonts/fonts2.pkl','rb'));o=[0]
for f in F:o.append(o[-1]+len(f[2]))
ti=lambda n:' '.join(w if w in('sc','tt') and 0 else w.capitalize() for w in n.split('-'))
font=blob(dict(n=[ti(f[0]) for f in F],i=o),b''.join(f[2] for f in F));print('Schriften',len(font)/1e6)
SH={'fuchszahl':'Fuchs','fuchszwei':'von vorn','fuchsdrei':'von der Seite','flaechenmodus':'Flächen'}
de=[''];
for l in open('lex.txt'):
    if ':' in l:
        k,v=l.strip().split(':');w=v.split(',')[0];de.append(SH.get(k,k if k in('gold','rest') or not w else w))
m={**{k:v for k,v in M.items() if v<196}};
LEX=json.dumps(dict(v=V,d=de,m=m),ensure_ascii=False,separators=(',',':'))
js=open('nn.js').read()+'\n'+open('collage.js').read()+'\n'+open('app/app.js').read().replace('%%LEX%%',LEX)
js=js.replace("if(typeof module!=='undefined')module.exports={NN,Bild};",'').replace("if(typeof module!=='undefined')module.exports=Collage;",'')
h=open('app/index.src.html').read().replace('%%JS%%',js).replace('%%NET%%',b64(open('/tmp/net.bin','rb').read())).replace('%%TEX%%',b64(tex)).replace('%%FONT%%',b64(font))
os.makedirs('out',exist_ok=True);open('out/bildwerk.html','w').write(h);print('HTML',len(h)/1e6,'MB')
