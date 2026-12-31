"""Ganze Fuchsfotos -> viele Fassungen (Ausschnitt, gespiegelt, Fell umgefaerbt, Wetter) -> Kurzformen + Lehrer-Merkmale. python fuchs_kod.py [FASSUNGEN]  daten/fn.pkl -> fz.npy, fme.npy, ft.npy, fw.npy"""
import os,sys,time,pickle,numpy as np,cv2;H=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,H);D_=H+'/daten/'
import foxgpu as X;from voc import I;from multiprocessing import Pool
K=int(sys.argv[1]) if len(sys.argv)>1 else 40;A=pickle.load(open(D_+'fn.pkl','rb'));O=dict(wiese=['grass','meadow','field'],wald=['forest'],schnee=['snow','winter'],fels=['rock'],nacht=['night'],strasse=['road','path'],herbst=['autumn'],wueste=['desert','sand'],meer=['beach','ocean'],garten=['garden'],blumen=['flower'],stadt=['city','street']);NF=I['fuchszahl']
def eins(i):
    cv2.setNumThreads(1);R=np.random.default_rng(1000+i);j,m,p,v,fe,orte=A[i];a0=cv2.imdecode(np.frombuffer(j,np.uint8),1)[...,::-1].copy();m=np.unpackbits(m)[:25600].reshape(160,160);B=np.empty((K,128,128,3),np.uint8);T=np.zeros((K,16),np.int64);Fe=[]
    for k in range(K):
        a,mm=a0,m;f=fe;q=v
        if fe in('orange','rot','gold','braun') and R.random()<.34:
            z=R.choice(['weiss','schwarz','grau','rot','gold','braun','orange'],p=[.24,.22,.18,.14,.08,.1,.04])
            if z!=f:a=X.faerben(a,m,z,R);f=z
        t=[]
        if R.random()<.55:a,t=X.wetter(a.astype(np.float32),R);a=np.clip(a,0,255).astype(np.uint8)
        if R.random()<.5:a=a[:,::-1];q={'l':'r','r':'l'}.get(q,q)
        s=160*R.uniform(.8,1.);x,y=R.uniform(0,160-s,2);a=cv2.warpAffine(np.ascontiguousarray(a),np.float32([[128/s,0,-x*128/s],[0,128/s,-y*128/s]]),(128,128),flags=cv2.INTER_AREA if s>128 else cv2.INTER_LINEAR)
        if R.random()<.4:a=np.clip(a.astype(np.float32)*R.uniform(.92,1.08)*R.uniform(.98,1.02,3)+R.uniform(-5,5),0,255).astype(np.uint8)
        w=[NF,I['portrait' if p=='p' else 'standing']]+([I['fuchszwei']] if q=='f' else [I['fuchsdrei'],X.LINKS if q=='l' else X.RECHTS] if q else [])+[I[X.FELL[f]]]+list(t)
        for o in orte:u=O[o];w.append(I[u[int(R.integers(len(u)))]])
        B[k]=a;T[k,:len(w[:16])]=w[:16];Fe.append(f)
    return B,T,Fe
if __name__=='__main__':
    import torch,torch.nn.functional as F;from nets import AE;dev='cuda' if torch.cuda.is_available() else 'cpu';L_=lambda p:torch.load(p,map_location='cpu',weights_only=False);t0=time.time();n=len(A)
    P_=Pool(2);G=P_.imap(eins,range(n),4);ae=AE().to(dev);ae.load_state_dict({k:v.float() for k,v in L_(H+'/ae.pt').items()});ae.eval();s=torch.from_numpy(np.load(D_+'lstat.npy')).float().to(dev);MU,SD=s[0][None,:,None,None],s[1][None,:,None,None];PCA=[q.to(dev) for q in L_(H+'/stand/pca.pt')]
    if os.environ.get('DINO'):sys.path.insert(0,os.environ['DINO']);from lade import dino;DN=dino().to(dev).eval()
    else:DN=torch.hub.load('facebookresearch/dinov2','dinov2_vits14_reg',trust_repo=True,verbose=False).to(dev).eval()
    M,S=[torch.tensor(q,device=dev)[None,:,None,None] for q in([.485,.456,.406],[.229,.224,.225])];Z=np.empty((n*K,8,16,16),np.int8);E=np.empty((n*K,64,64),np.int8);T=np.zeros((n*K,16),np.int64);Fe=[];pr=[]
    with torch.no_grad(),torch.autocast(dev,torch.float16 if dev=='cuda' else torch.bfloat16):
        for i,(B,t,f) in enumerate(G):
            x=torch.from_numpy(B).to(dev).permute(0,3,1,2).float()/127.5-1;z=(ae.enc(x.contiguous(memory_format=torch.channels_last)).float()-MU)/SD;y=F.interpolate(x,size=168,mode='bicubic',align_corners=False);h=DN.forward_features(((y+1)/2-M)/S)['x_norm_patchtokens'].float();h=F.adaptive_avg_pool2d(h.transpose(1,2).reshape(K,-1,12,12),8).flatten(2).transpose(1,2);h=(h-PCA[0])@PCA[1]
            k=slice(i*K,i*K+K);Z[k]=(z*28).round().clamp(-127,127).to(torch.int8).cpu().numpy();E[k]=(F.normalize(h.float(),dim=-1)*127).round().to(torch.int8).cpu().numpy();T[k]=t;Fe+=f
            if i<140:pr.append(B[i%K])
            if i%300==0:print(i,'/',n,round(time.time()-t0),'s',flush=True)
    c={f:Fe.count(f) for f in set(Fe)};w=np.array([(c['orange']/c[f])**.45 for f in Fe]);wz=np.bincount(T.ravel(),minlength=500)
    for o in O.values():
        for u in o:
            j=(T==I[u]).any(1)
            if j.sum():w[j]*=min(2.2,(n*K*.12/j.sum())**.35) if j.sum()<n*K*.12 else 1
    print(c,'Gewicht',w.min(),w.max());np.save(D_+'fw.npy',w);np.save(D_+'ft.npy',T);np.save(D_+'fme.npy',E);np.save(D_+'fz.npy',Z);cv2.imwrite(H+'/stand/fuchs_daten.jpg',np.vstack([np.hstack(pr[j:j+14]) for j in range(0,140,14)])[...,::-1],[1,88]);print('FERTIG',Z.shape,round(time.time()-t0),'s',flush=True)
