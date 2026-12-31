"""Trainingssatz fuer das Flaechen-Netz (Text -> Farbflaechen). Je Motiv die am besten erkennbaren Fotos, vereinfacht zu Farbflaechen (128 Punkte, Schwelle 150), einmal normal und einmal gespiegelt mit dem eigenen Autoencoder kodiert.
-> gpu/daten/fl_z.npy (2n,8,16,16 int8), fl_me.npy (n,64,64), fl_t.npy (n,16), fl_h.npy (Hauptwort). Woerter: 0..424 wie voc.py, ab 425 die Zusatzwoerter (flnetz/worte_neu.json)"""
import sys;sys.path[:0]=['.','gpu','luecke','/home/claude/dino'];import numpy as np,cv2,torch,time,pickle,json;import torch.nn.functional as F;from multiprocessing import Pool;from voc import V,I,ANI,OBJ;from verlauf import flaechen
from zusatz import L as ZL
rk=lambda a:np.argsort(np.argsort(a))/max(1,len(a));NW=[a for a,*_ in ZL if a not in('cactusx','snail','chick')];NI={w:len(V)+n for n,w in enumerate(NW)};JE=int(sys.argv[1]) if len(sys.argv)>1 else 170
def farbe(a,w):
    h=cv2.cvtColor(a[26:112,20:108],cv2.COLOR_RGB2HSV);H,S,B=[h[...,i].ravel() for i in(0,1,2)];m=(S>105)&(B>70);c={k:float((v&m).mean()) for k,v in {'red':((H<8)|(H>171)),'orange':(H>=8)&(H<18),'yellow':(H>=18)&(H<34),'green':(H>=34)&(H<85),'blue':(H>=92)&(H<130),'pink':(H>=145)&(H<=171)}.items()};k=max(c,key=lambda k:c[k]*(.45 if k in('green','blue') else 1));return k if c[k]>(.42 if k in('green','blue') else .17) else None
q=np.load('gpu/daten/klar_p.npz');P,S,h,t1,y=q['p'],q['s'],q['haupt'],q['t1'],q['y'];kx=np.load('gpu/daten/klar.npz')['ix'];TT=pickle.load(open('gpu/daten/worte.pkl','rb'));o=np.load('gpu/daten/alle.bin.npy');b=np.memmap('gpu/daten/alle.bin',np.uint8,'r')
J=[]          # (Quelle, Schluessel, Woerter, Hauptwort)
for i in range(1,len(V)):
    ix=kx[h[kx]==i]
    if not len(ix) or V[i] in('fox','clear','modern','old','small','wide','tall','standing','sign','flag'):continue
    r=rk(S[ix])+.6*rk(P[ix])+.25*t1[ix];J+=[(0,int(j),[i]+[w for w in TT[j] if w!=i][:15],i) for j in ix[np.argsort(-r)[:JE]]]
print(len(J),'aus dem grossen Satz',flush=True);FO=[]
FARBOBJ=set('tractor tram toycar sportscar oldtimer barn dress shirt train ring robot rose tulip fireengine convertible offroad sailboat hydrant'.split())
GRUND={'aurora':'night sky star','barn':'meadow sky','citylights':'city night','highway':'road sky','hummingbird':'bird','kingfisher':'bird','pigeon':'bird','peacock':'bird','oldtimer':'car','sportscar':'car road','tram':'street city','station':'train','volcano':'mountain sky','waterfall':'river rock water','moon':'night sky','rainbow':'sky','savanna':'tree grass sky','marsh':'river reed grass','insect':'close','glacier':'ice mountain','drone':'sky','neon':'night','bricks':'toy','toycar':'toy','puzzle':'toy','rail':'train','road_autumn':'autumn road tree','road_canyon':'road canyon','road_coast':'road coast ocean','road_desert':'road desert sky','road_field':'road field sky','road_forest':'road forest tree','road_mountain':'road mountain sky','road_snow':'road snow winter','road_sunset':'road sunset sky'}
FN=['luecke/fotos.pkl','luecke/fotos2.pkl','luecke/fotos3.pkl'];KA=['luecke/kand.pkl','luecke/kand2.pkl','luecke/kand3.pkl'];AUSW={'robot','controller','can','neon'}      # dort ueberwiegen Filmfiguren und Marken: nur gesichtete Fotos
ges={v[0]:v[2] for v in pickle.load(open('oi/luecke_hoch.pkl','rb')).values()};BASE={a:c for a,_,c,_ in ZL}
def lad(z):
    cv2.setNumThreads(1);k,j,t,hw=z
    if k==0:a=cv2.imdecode(b[o[j]:o[j+1]],1)
    else:a=cv2.imdecode(np.frombuffer(FO[k-1][j][1],np.uint8),1)
    a=cv2.resize(a,(128,128),interpolation=cv2.INTER_AREA)[...,::-1].copy();t=list(t)
    if k:
        w=(V+NW)[hw]
        if w in FARBOBJ:
            c=farbe(a,w)
            if c:t.insert(1,I[c])
        g=cv2.cvtColor(a[85:],cv2.COLOR_RGB2HSV)
        if float(((g[...,0]>=33)&(g[...,0]<85)&(g[...,1]>60)&(g[...,2]>45)).mean())>.5:t+=[I['meadow'],I['grass']]
    t=list(dict.fromkeys(t))[:16];f=flaechen(a,150.,8)[1];return a,f,t+[0]*(16-len(t))
for f,p in zip(FN,KA):
    R=pickle.load(open(f,'rb'));FO.append(R);T=pickle.load(open(p,'rb'))[2]
for k,R in enumerate(FO,1):
    M=pickle.load(open(['luecke/rang.pkl','luecke/rang2.pkl','luecke/rang3.pkl'][k-1],'rb'));n0=len(J);N,X,Q=pickle.load(open(['luecke/merk.pkl','luecke/merk2.pkl','luecke/merk3.pkl'][k-1],'rb'));X=X.astype(np.float32);X-=X.mean(0);X/=np.linalg.norm(X,axis=1,keepdims=True);T=pickle.load(open(KA[k-1],'rb'))[2];da=set()
    for w in M:
        if w in('cactusx','snail','chick') or w in AUSW and k==1:
            if w in AUSW:J+=[(k,i,[I[w]]+[I[x] for x in GRUND.get(w,'').split() if x in I],I[w]) for i,t in ges.items() if t[0]==w and i in R]
            continue
        jj=[n for n,i in enumerate(N) if w in T[i] and Q[n,3]==0 and Q[n,0]>6 and 22<Q[n,2]<240 and i in R]
        if len(jj)<6:continue
        jj=np.array(jj);Y=X[jj];c=Y.mean(0)
        for _ in range(3):t_=Y@c;c=Y[np.argsort(-t_)[:max(6,len(jj)//2)]].mean(0)
        g=jj[np.argsort(-(Y@c))[:min(JE,int(len(jj)*.75)+1)]]
        if w in NI:hw=NI[w];ws=[hw]+[I[x] for x in BASE[w] if x in I]
        elif w.startswith('road_'):hw=I['road'];ws=[I[x] for x in GRUND[w].split() if x in I]
        elif w in I:hw=I[w];ws=[hw]+[I[x] for x in GRUND.get(w,'').split() if x in I]
        else:continue
        for n in g:
            if N[n] not in da:da.add(N[n]);J.append((k,N[n],ws,hw))
    print(FN[k-1],len(J)-n0,flush=True)
if __name__=='__main__':
    json.dump(NW,open('flnetz/worte_neu.json','w'));print(len(J),'Fotos',len(set(z[3] for z in J)),'Motive,',len(NW),'neue Woerter',flush=True)
    from nets import AE;from lade import dino;cl=torch.channels_last;torch.set_num_threads(2);torch.set_grad_enabled(False);ae=AE();ae.load_state_dict({k:v.float() for k,v in torch.load('gpu/ae.pt',map_location='cpu').items()});ae.eval();s=torch.from_numpy(np.load('gpu/daten/lstat.npy')).float();MU,SD=s[0][None,:,None,None],s[1][None,:,None,None];n=len(J);Z=np.lib.format.open_memmap('gpu/daten/fl_z.npy','w+',np.int8,(2*n,8,16,16));ME=np.load('gpu/daten/me.npy',mmap_mode='r')[0];KM=np.empty((n,64,64),np.int8);T=np.empty((n,16),np.int16);t0=time.time();DN=dino().eval();pm,pv=torch.load('gpu/stand/pca.pt',map_location='cpu',weights_only=False);m_,s_=[torch.tensor(q)[None,:,None,None] for q in([.485,.456,.406],[.229,.224,.225])];tn=lambda B:(torch.from_numpy(np.ascontiguousarray(B)).permute(0,3,1,2).float()/127.5-1).contiguous(memory_format=cl)
    enc=lambda B:(((ae.enc(tn(B)).float()-MU)/SD)*28).round().clamp(-127,127).to(torch.int8).numpy()
    def MF(B):
        x=tn(B);q=F.interpolate(x,size=168,mode='bicubic',align_corners=False);h=DN.forward_features(((q+1)/2-m_)/s_)['x_norm_patchtokens'].float();h=F.adaptive_avg_pool2d(h.transpose(1,2).reshape(len(B),-1,12,12),8).flatten(2).transpose(1,2);h=(h-pm)@pv;return (F.normalize(h.float(),dim=-1)*127).round().to(torch.int8).numpy()
    with torch.autocast('cpu',torch.bfloat16),Pool(1) as p:
        G=p.imap(lad,J,32)
        for i in range(0,n,64):
            B=[next(G) for _ in range(min(64,n-i))];F_=np.stack([x[1] for x in B]);Z[i:i+len(B)]=enc(F_);Z[n+i:n+i+len(B)]=enc(F_[:,:,::-1]);T[i:i+len(B)]=[x[2] for x in B]
            e=[j for j,z in enumerate(J[i:i+64]) if z[0]]
            for j,z in enumerate(J[i:i+64]):
                if not z[0]:KM[i+j]=ME[z[1]]
            if e:KM[[i+j for j in e]]=MF(np.stack([B[j][0] for j in e]))
            if i%6400==0:print(i,round(time.time()-t0),'s',flush=True)
    np.save('gpu/daten/fl_me.npy',KM);np.save('gpu/daten/fl_t.npy',T);np.save('gpu/daten/fl_h.npy',np.array([z[3] for z in J],np.int16));print('FERTIG',n,round(time.time()-t0))
