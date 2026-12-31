# Flaechen-Bibliothek fuer Evara: Farbflaechen echter Fotos, die auch ohne Einzelheiten noch als ihr Motiv erkannt werden (Pruefer), dazu Landschaften, Staedte und Raeume sowie Fuchs-Vorlagen
import numpy as np,torch,pickle,cv2,io,sys
from PIL import Image
from voc import *;sys.path.insert(0,'gpu');from segpy import seg
T,Q=pickle.load(open('gpu/daten/alle.pkl','rb'));Q=np.array(Q)
try:T=pickle.load(open('gpu/daten/worte.pkl','rb'))
except Exception:pass
o=np.load('gpu/daten/alle.bin.npy');b=np.memmap('gpu/daten/alle.bin',np.uint8,'r');R=np.random.default_rng(6)
FA=[I[w] for w in 'red blue green yellow white black gray orange pink purple brown beige golden silver turquoise'.split() if w in I]
def flach(j,fein=0):
    a=cv2.resize(cv2.imdecode(b[o[j]:o[j+1]],1)[...,::-1],(128,128),interpolation=cv2.INTER_AREA);n,l,f=seg(a)
    return (n,seg(a,110.,8)[2]) if fein else (n,f)
import csv;OI0=int(np.where(Q==3)[0][0]);OIDS=pickle.load(open('oi/benutzt.pkl','rb'));URH={r_[0]:r_[1] for r_ in csv.reader(open('quellen/openimages_urheber.csv'))}
wer=lambda i:(URH.get(OIDS[i-OI0],'unbekannt') or 'unbekannt')[:40] if Q[i]==3 else ''
def packen(f):
    a=cv2.resize(f,(112,112),interpolation=cv2.INTER_AREA);x=io.BytesIO();Image.fromarray(a).save(x,'WEBP',quality=55,method=6);return x.getvalue()
if __name__=='__main__':
    q=torch.load('oi/pruefer.pt',weights_only=False);C=q['C'];ci={c:k for k,c in enumerate(C)};ix=np.load('oi/ix_vf.npy');K=np.load('oi/cls_vf.npy').astype(np.float32)*19.6;P=K@q['L']['weight'].numpy().T+q['L']['bias'].numpy();P=P-np.median(P,0);r=(-P).argsort(1).argsort(1)
    G={}
    for a,i in enumerate(ix):
        if Q[i] in(4,5):continue          # nur gemeinfreie, CC0- und CC-BY-Fotos als Vorlage
        G.setdefault(T[i][0] if T[i] else 0,[]).append((a,i))
    VIEL={I[w]:n for w,n in dict(car=130,dog=90,cat=90,horse=60,truck=50,airplane=50,bicycle=50,motorcycle=50,bus=40,phone=60,laptop=45,bottle=50,toy=50,teddy=45,shoe=40,watch=40,house=60,building=60,castle=36,church=36,train=45,boat=50,lion=36,elephant=36,tiger=36,owl=36,cup=36,camera=36,flower=60,bird=36,sofa=30,chair=36,table=36).items() if w in I}
    AUS=[];stat={}
    for k,v in G.items():
        if not k or V[k] in('doll','can','flag'):continue         # Figuren, Markendosen und Hoheitszeichen kommen nicht in die Bibliothek
        if V[k] in('hat','shirt','dress'):v=[x for x in v if set(T[x[1]])&{I['studio'],I['product']}]
        if V[k]=='toy':v=[x for x in v if set(T[x[1]])&{I[w] for w in 'car truck wheel airplane train helicopter ball wooden tractor bus toycar'.split()}]
        eng=V[k] in 'bottle beer wine juice box book perfume cosmetics tool wrench screen truck van bus'.split()
        if k in ci:s={a:P[a,ci[k]]-.35*min(r[a,ci[k]],12) for a,_ in v}
        else:s={a:R.random() for a,_ in v}
        v=sorted(v,key=lambda x:-s[x[0]]);N=VIEL.get(k,24);N0=N;N=int(N*2.4);v=v[:max(6,int(len(v)*(.6 if k in GR['fahrzeug'] else .5)))];n=0;fz={}
        for a,i in v:
            if n>=N:break
            f=next((c for c in T[i][1:4] if c in FA),0)
            if fz.get(f,0)>=max(3,N*.28):continue
            z,fl=flach(i,1)
            if not 4<=z<=(150 if k in GR['fahrzeug'] or k in GR['stadt'] or k in GR['raum'] or k in ANI else 48 if eng and k not in GR['fahrzeug'] else 80):continue
            fz[f]=fz.get(f,0)+1;n+=1;AUS.append(([int(x) for x in T[i][:12]],0,packen(fl),wer(i),int(i)))
        stat[V[k]]=n
    # zweite Auswahl: erkennt der Pruefer das Motiv auch auf der fertigen, verkleinerten Vorlage? Beste zuerst, Rest faellt weg
    sys.path.insert(0,'/home/claude/dino');from lade import dino
    torch.set_grad_enabled(False);torch.set_num_threads(2);dn=dino();mu=torch.tensor([.485,.456,.406])[None,:,None,None];sd=torch.tensor([.229,.224,.225])[None,:,None,None];KF=[]
    for a in range(0,len(AUS),64):
        x=torch.from_numpy(np.stack([np.array(Image.open(io.BytesIO(q_[2])).convert('RGB').resize((112,112))) for q_ in AUS[a:a+64]])).permute(0,3,1,2).float()/255
        with torch.autocast('cpu',torch.bfloat16):h=dn.forward_features((x-mu)/sd)['x_norm_clstoken']
        KF.append(torch.nn.functional.normalize(h.float(),dim=-1).numpy())
    P2=np.concatenate(KF)*19.6@q['L']['weight'].numpy().T+q['L']['bias'].numpy();P2=P2-np.median(P,0)*0;r2=(-(P2-np.median(P2,0))).argsort(1).argsort(1);NEU=[]
    for k in dict.fromkeys(a[0][0] for a in AUS):
        J=[i for i,a in enumerate(AUS) if a[0][0]==k];N=VIEL.get(k,24)
        if k in ci:J.sort(key=lambda i:-(P2[i,ci[k]]-.5*min(int(r2[i,ci[k]]),12)))
        NEU+=[AUS[i] for i in J[:N]]
    AUS=NEU;print('Motive',len(AUS))
    M=(ANI|OBJ)|{I[w] for w in('animal',)};n=np.bincount(np.concatenate([np.array(t,int) for t in T if len(t)]),minlength=len(V))+1.;c=[i for i in np.where(np.isin(Q,(0,2)))[0] if len(T[i])>=3 and not set(T[i])&M];w=np.array([max((1/n[x])**.5 for x in T[i]) for i in c]);w/=w.sum();k=0
    for i in R.choice(c,2600,replace=False,p=w):
        z,fl=flach(i,1)
        if 6<=z<=110 and k<1700:AUS.append(([int(x) for x in T[i][:12]],0,packen(fl),'',int(i)));k+=1
    print('Szenen',k)
    import os;s_={int(x) for x in open('oi/aus_ids.txt').read().split()} if os.path.exists('oi/aus_ids.txt') else set();AUS=[a for a in AUS if a[4] not in s_]      # von Hand aussortiert (Logos, Figuren, Gesichter)
    pickle.dump(AUS,open('oi/vorlagen.pkl','wb'));B=[len(a[2]) for a in AUS];print('gesamt',len(AUS),sum(B)/1e6,'MB, Mittel',np.mean(B))
    Z=[]
    for h in(0,):
        for a in R.choice(sum(x[1]==0 for x in AUS),120,replace=False):
            im=cv2.resize(cv2.cvtColor(np.array(Image.open(io.BytesIO(AUS[a][2])).convert('RGB')),cv2.COLOR_RGB2BGR),(110,110));e=np.full((22,110,3),255,np.uint8);cv2.putText(e,' '.join(V[x] for x in AUS[a][0][:3]),(1,14),0,.32,(0,0,0),1,16);Z.append(np.vstack([im,e]))
    cv2.imwrite('/tmp/vorl.jpg',np.vstack([np.hstack(Z[i:i+15]) for i in range(0,120,15)]))
