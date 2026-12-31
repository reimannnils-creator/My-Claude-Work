# Zuordner fuer 27 Oberflaechen: Farbflaeche + Lage + Beschreibung -> welche Art Oberflaeche gehoert hierhin
import torch,torch.nn as nn,torch.nn.functional as F,numpy as np,cv2,pickle,time,sys
from voc import *;import zuord as Z;from zuord import regions,W_,FUR,BIRD
from texlib4 import TX,TG,TF,TT,FU,ALT,K,G,feat
torch.set_num_threads(2);NG=len(G);NV=len(V);GEN=np.where(~FU)[0]
HOLZ=W_('tree','forest','branch','pine','palm','squirrel','owl','bush','wood');BLU=W_('flower','rose','tulip','sunflower','lavender','daisy','orchid','cherryblossom','poppy','bee','butterfly','ladybug')
SCH=W_('fish','lizard','snake','frog','turtle','crocodile','shark','dolphin','whale','octopus','jellyfish','starfish','snail','ladybug','butterfly','bee','dragonfly','insect','spider','crab','seal','elephant','rhino','hippo')
FELL2=FUR|W_('pig','donkey','hedgehog','raccoon','otter','mouse','guineapig','panda');FED=BIRD|W_('pigeon','crow','ostrich','hummingbird','kingfisher','woodpecker','turkey')
# Gegenstand -> Oberflaechen (Gruppe: Neigung, kleiner = lieber)
_o=lambda **k:{K[a]:b for a,b in k.items()}
OG={}
def setz(w,**k):
    for x in w.split():
        if x in I:OG[I[x]]=_o(**k)
setz('car sportscar oldtimer van toycar bus truck',lack=-.35,glas=.1,metall=.25,kunststoff=.2);setz('motorcycle tractor engine',lack=0,metall=-.1,kunststoff=.1);setz('bicycle wheel',metall=0,kunststoff=0,lack=.2)
setz('train tram airplane helicopter drone',metall=-.2,lack=0,glas=.2);setz('rail crane station',metall=0,strasse=0);setz('boat ship sailboat',metall=0,holz=.1,stoff=.2) if 0 else setz('boat ship sailboat',metall=0,sonst=.1,stoff=.2)
setz('phone tablet laptop computer screen keyboard computermouse headphones camera lens speaker radio controller robot circuit cable printer microphone device',geraet=-.35,kunststoff=.1,metall=.15,glas=.2);setz('watch clock',metall=-.2,geraet=0,glas=.1)
setz('toy bricks dice chess puzzle ball balloon pen button',kunststoff=-.3,lack=.25,sonst=.3);setz('teddy doll',stoff=-.4,kunststoff=.4);setz('kite flag shirt dress hat bag backpack suitcase shoe boots curtain sofa bed umbrella rope',stoff=-.35,kunststoff=.4)
setz('bottle glass jar lamp glasses perfume wine beer juice',glas=-.25,kunststoff=.2,essen=.1);setz('cup bowl plate vase pot teapot candle soap cosmetics',papier=-.3,glas=.2,metall=.25);setz('book box pencil',papier=-.2,sonst=.2,stoff=.4)
setz('scissors key coin can tool hammer screw wrench knife spoon fork jewelry ring chain trumpet drum',metall=-.35,kunststoff=.35,lack=.4);setz('guitar piano violin table chair shelf bench basket',sonst=-.3,lack=.1,boden=.4)
for x in GR['essen']:OG[x]=_o(essen=-.45)
STR=W_('street','road','highway','asphalt','car','bus','truck','motorcycle','bicycle','path','city','village');FAS=W_('street','city','skyline','skyscraper','building','house','shop','village','harbor','office');MAU=W_('building','house','castle','church','tower','temple','ruin','brick','roof','wall','stairs','lighthouse','window','door','bridge','statue','fountain','barn','concrete');STU=W_('studio','product','advert');INN=GR['raum']|W_('table')
def allowed(tok,X,P0=True):
    s=set(tok);n=len(X);cx,cy,sz=X[:,3],X[:,4],X[:,5];P=np.full((n,NG),9.,np.float32)
    ob=[OG[i] for i in tok if i in OG];stu=bool(s&STU);inn=bool(s&INN)
    P[:,:11]=Z.allowed(tok,X);P[:,8]=9;P[:,9]=9;P[:,10]=1.1;P[:,K['glatt']]=.42      # ohne passende Oberflaeche lieber glatt als Holz
    mid=(np.abs(cx)<.6)&(np.abs(cy)<.72)&(sz<.95);kern=(np.abs(cx)<.42)&(np.abs(cy)<.5)&(sz<.8);rand=~mid
    if s&HOLZ:P[:,11]=np.where(X[:,7]>X[:,6]*1.25,-.15,.75)
    if s&FELL2:P[mid,8]=-.4
    if s&FED:P[mid,9]=-.4
    if s&SCH:P[mid,K['schuppe']]=-.25
    if s&BLU:P[:,K['bluete']]=-.1
    if s&STR:P[cy>.05,K['strasse']]=0
    if s&FAS:P[cy<.55,K['fassade']]=0
    if s&MAU:P[:,K['mauer']]=0
    if stu:P[:,K['studio']]=np.where(kern,.7,-.3)
    if inn:P[cy>.0,K['boden']]=0;P[cy<.5,K['mauer']]=np.minimum(P[cy<.5,K['mauer']],.2);P[:,K['stoff']]=np.minimum(P[:,K['stoff']],.4)
    for j,o in enumerate(ob[:3]):
        for g,b in o.items():P[mid,g]=np.minimum(P[mid,g],b+(0 if j==0 else .2)-(.15*kern[mid]))
    for w,g in(('metal','metall'),('plastic','kunststoff'),('leather','stoff'),('fabric','stoff'),('paper','papier'),('concrete','mauer'),('marble','boden'),('ceramic','papier'),('rust','metall'),('transparent','glas'),('wooden','sonst')):
        if I[w] in s:P[:,K[g]]=np.minimum(P[:,K[g]],-.1)
    if ob and not(s&(Z.SKY|Z.GRA|Z.LAU|Z.WAT|Z.FEL|STR|FAS|MAU)) and not stu:P[rand,K['studio']]=np.minimum(P[rand,K['studio']],.35);P[rand,K['boden']]=np.minimum(P[rand,K['boden']],.35);P[rand,K['mauer']]=np.minimum(P[rand,K['mauer']],.45)
    b=P.min(1)>8
    if b.any():P[b]=.8
    return P
def assign(X,M,tok,P=None):
    P=allowed(tok,X) if P is None else P;J=GEN;D=np.sqrt(((feat(M)[:,None]-TF[None,J])**2).sum(-1))+P[:,TG[J]]+.06*ALT[J];s=set(tok);b=np.array([.25*min(2,len(s&TT[j])) for j in J],np.float32);return J[(D-b[None]).argmin(1)]
class ZN(nn.Module):
    def __init__(s,nv=NV,o=5+NG): super().__init__();s.a=nn.Linear(15+nv,256);s.b=nn.Linear(256,256);s.c=nn.Linear(256,o)
    def forward(s,x): return s.c(F.silu(s.b(F.silu(s.a(x)))))
def mh(t):
    a=np.zeros(NV,np.float32);a[[i for i in t]]=1;return a
def lerne(X,Y,II,MH,S,st):
    m=ZN();o=torch.optim.AdamW(m.parameters(),2e-3,weight_decay=.02);sz=X[:,5].clamp(.05,1);h=len(X)*19//20
    for it in range(S):
        for g in o.param_groups:g['lr']=2e-3*(1-it/S)
        j=torch.randint(0,h,(1024,));p=MH[II[j]]*(torch.rand(1024,NV)<torch.rand(1024,1)*1.2);y=m(torch.cat([X[j],p],1));w=sz[j];l=(F.cross_entropy(y[:,5:],Y[j,5].long(),reduction='none')*w).mean()
        if st:l=l+(F.smooth_l1_loss(y[:,:5],Y[j,:5],reduction='none').mean(1)*w).mean()*4
        o.zero_grad();l.backward();o.step()
    with torch.no_grad():
        j=torch.arange(h,len(X));y=m(torch.cat([X[j],MH[II[j]]],1))[:,5:].argmax(1)==Y[j,5].long();print('Treffer',y.float().mean().item(),'nach Groesse',(y*sz[j]).sum().item()/sz[j].sum().item(),flush=True)
    return m.state_dict()
if __name__=='__main__':
    t=time.time();R=np.random.default_rng(3);XX,YY,II,TK=[],[],[],[];a=0
    if 'fuchs' not in sys.argv:
        H=np.load('data/hi512.npy',mmap_mode='r');TA=pickle.load(open('data/hitok.pkl','rb'));ix=np.sort(R.permutation(int(np.load('data/nhi.npy')))[:7000]);HI,HT=pickle.load(open('oi/gross.pkl','rb'));jx=np.sort(R.permutation(len(HI))[:9000])
        import os;CA='oi/regs.pkl';ca=pickle.load(open(CA,'rb')) if os.path.exists(CA) else None;neu=[]
        for q,i in [(0,i) for i in ix]+[(1,i) for i in jx]:
            if ca:X,M,tk=ca[a];n=len(X)
            else:big=np.ascontiguousarray(H[i]) if q==0 else cv2.imdecode(np.frombuffer(HI[i],np.uint8),1)[...,::-1].copy();tk=TA[i] if q==0 else HT[i];n,l,f,X,M=regions(cv2.resize(big,(128,128),interpolation=cv2.INTER_AREA),big);neu.append((X,M.astype(np.float32),tk))
            b=assign(X,M,tk);XX.append(X);YY.append(np.concatenate([feat(M)[:,3:8],TG[b][:,None]],1));II+=[a]*n;TK.append(tk);a+=1
            if a%2000==0:print(a,round(time.time()-t),flush=True)
        if not ca:pickle.dump(neu,open(CA,'wb'))
        o=R.permutation(sum(map(len,XX)));x,y=torch.from_numpy(np.concatenate(XX)[o]),torch.from_numpy(np.concatenate(YY)[o]).float();print(dict(zip(G,np.bincount(y[:,5].long(),minlength=NG))));torch.save(lerne(x,y,torch.tensor(II)[o],torch.from_numpy(np.stack([mh(q) for q in TK])),8000,1),'zuord4.pt')

    # Fuchs-Netz: weiss durch die Masken, welche Flaeche Fell ist; Umgebung jetzt auch Stadt, Garten, Strasse
    sys.path.insert(0,'gpu');import foxgpu as X_
    XX,YY,II,TK=[],[],[],[];T,O,G_=X_.gruende();o=np.load(X_.D_+'alle.bin.npy');bb=np.memmap(X_.D_+'alle.bin',np.uint8,'r');J=list(X_.KOMP);KS=[k for k in G_ if G_[k]];t=time.time();a=0
    while a<6000:
        k=KS[R.integers(len(KS))];q=G_[k][R.integers(len(G_[k]))];bt=[x for x in T[q] if x in O][:7];bg=cv2.imdecode(bb[o[q]:o[q+1]],1)[...,::-1];j=J[R.integers(len(J))];s=int(R.integers(1<<30))
        try:im,tk=X_.einsetzen(j,bg,bt,np.random.default_rng(s))
        except Exception:continue
        w0=X_.wetter;X_.wetter=lambda im,R:(im,[])
        try:p=X_.einsetzen(j,np.zeros_like(bg)+np.uint8([255,0,255]),bt,np.random.default_rng(s))[0]
        finally:X_.wetter=w0
        mk=(np.abs(p.astype(int)-p[2,2].astype(int)).sum(2)>90).astype(np.float32);n,l,f,X,M=regions(cv2.resize(im,(128,128),interpolation=cv2.INTER_AREA),cv2.resize(im,(512,512),interpolation=cv2.INTER_CUBIC));mk=cv2.resize(mk,(128,128),interpolation=cv2.INTER_AREA);fa=np.bincount(l.ravel(),mk.ravel(),n)/np.bincount(l.ravel(),minlength=n)
        P=allowed([x for x in tk if x not in X_.ANI],X);P[:,8]=9;P[:,9]=9;b=assign(X,M,bt,P=P);g=np.where(fa>.5,8,TG[b]);XX.append(X);YY.append(np.concatenate([np.zeros((n,5),np.float32),g[:,None]],1));II+=[a]*n;TK.append(tk);a+=1
        if a%1500==0:print('Fuchs',a,round(time.time()-t),flush=True)
    o=R.permutation(sum(map(len,XX)));x,y=torch.from_numpy(np.concatenate(XX)[o]),torch.from_numpy(np.concatenate(YY)[o]).float();print(np.bincount(y[:,5].long(),minlength=NG));torch.save(lerne(x,y,torch.tensor(II)[o],torch.from_numpy(np.stack([mh(q) for q in TK])),6000,0),'zuord4f.pt');print('FERTIG')
