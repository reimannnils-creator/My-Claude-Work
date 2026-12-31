"""Zahlen statt Augenmass: Abstand der gemalten Bilder zu echten Fotos (KID auf DINO-Merkmalen, kleiner ist besser) und Anteil, bei dem das bestellte Motiv unter den 5 aehnlichsten Motiven ist. python3 messen.py N"""
import sys;NN=int(sys.argv[1]);sys.argv=['x','-','-','51'];exec(open('/tmp/samp.py').read().split("if __name__")[0]);import time
sys.path.insert(0,'/home/claude/dino');from lade import dino;DN=dino().eval();M_,S_=[torch.tensor(q)[None,:,None,None] for q in([.485,.456,.406],[.229,.224,.225])]
q=np.load('gpu/daten/klar.npz');ix,h=q['ix'],q['h'];Z=np.load('gpu/daten/z.npy',mmap_mode='r')[0];TT=pickle.load(open('gpu/daten/worte.pkl','rb'));from collections import Counter
R=np.random.default_rng(9);c=Counter(h.tolist());p=np.array([c[a]**-.6 for a in h]);TI=[w for w in c if w in set(ANI)|set(OBJ)]
@torch.no_grad()
def mm(z):
    o=[]
    for i in range(0,len(z),32):
        x=dec(torch.as_tensor(z[i:i+32]).float());x=torch.as_tensor(np.asarray(x)) if not torch.is_tensor(x) else x
        if x.shape[-1]==3:x=x.permute(0,3,1,2).float()/127.5-1
        with torch.autocast('cpu',torch.bfloat16):o.append(DN.forward_features(((F.interpolate(x,size=168,mode='bicubic')+1)/2-M_)/S_)['x_norm_clstoken'].float())
    return torch.cat(o)
def kid(a,b):
    d=a.shape[1];k=lambda x,y:(x@y.T/d+1)**3;n,m=len(a),len(b);A,B,C=k(a,a),k(b,b),k(a,b);return float((A.sum()-A.trace())/(n*(n-1))+(B.sum()-B.trace())/(m*(m-1))-2*C.mean())
if __name__=='__main__':
    t=time.time();e=np.concatenate([R.permutation(ix[h==w])[:14] for w in TI]);eh=np.concatenate([[w]*min(14,(h==w).sum()) for w in TI]);E=mm(Z[e].astype(np.float32)/28.);mu=E.mean(0);En=F.normalize(E-mu,dim=-1);ZE=F.normalize(torch.stack([En[eh==w].mean(0) for w in TI]),dim=-1);print('echt',len(e),round(time.time()-t),'s',flush=True)
    j=R.choice(np.flatnonzero(np.isin(h,TI)),NN,p=p[np.isin(h,TI)]/p[np.isin(h,TI)].sum(),replace=False);W=[pad(list(TT[i])[:5]) for i in ix[j]];zi=torch.tensor([TI.index(a) for a in h[j]]);f=mm(Z[ix[j]].astype(np.float32)/28.);sc=lambda f:float(((F.normalize(f-mu,dim=-1)@ZE.T).topk(5,-1)[1]==zi[:,None]).any(1).float().mean());print('echte Fotos: KID %.3f Motiv %.2f'%(kid(f,E),sc(f)),flush=True)
    N=lad('gpu/cpu_h/haupt.pt');A=lad('gpu/stand/haupt.pt');bad=A
    for nm,m,kw in (('altes Netz',A,{}),('neues Netz',N,{}),('Bereich .2-.88',N,dict(hi=.88,lo=.2)),('Bereich .1-.94',N,dict(hi=.94,lo=.1)),('g4',N,dict(g=4.)),('g5 gw2.2 Bereich',N,dict(g=5.,gw=2.2,hi=.9,lo=.15)),('ohne Form',N,dict(gw=0.))):
        z=torch.cat([maler(m,W[i:i+32],900+i,**kw) for i in range(0,NN,32)]);f=mm(z.numpy());print('%-18s KID %.3f Motiv %.2f'%(nm,kid(f,E),sc(f)),round(time.time()-t),'s',flush=True)
