# Scharfe Fuchs-Ausschnitte aus den CC0-Fotos (iNaturalist/GBIF, gemeinfreie Fotos): Fuchs im Bild finden, Maske schaetzen, Ausschnitt waehlen
import sys;sys.path.insert(0,'/home/claude/dino');sys.path.insert(0,'gpu');import torch,numpy as np,cv2,pickle,time,torch.nn.functional as F
from lade import dino;import foxgpu as X_
torch.set_num_threads(2);torch.set_grad_enabled(False);cv2.setNumThreads(1);D=dino();mu=torch.tensor([.485,.456,.406])[None,:,None,None];sd=torch.tensor([.229,.224,.225])[None,:,None,None]
def mk(a,n):      # Liste gleich grosser RGB-Bilder -> Merkmale je Feld und Gesamt
    x=torch.from_numpy(np.stack(a)).permute(0,3,1,2).float()/255
    with torch.autocast('cpu',torch.bfloat16):h=D.forward_features((x-mu)/sd)
    return F.normalize(h['x_norm_patchtokens'].float(),dim=-1),F.normalize(h['x_norm_clstoken'].float(),dim=-1)
if __name__=='__main__':
    t=time.time();J=[i for i in range(len(X_.E)) if X_.MK[i] is not None];J=J[::max(1,len(J)//900)];P=[];Y=[]
    for i in range(0,len(J),32):
        p,_=mk([cv2.resize(np.ascontiguousarray(X_.E[j][0]),(224,224),interpolation=cv2.INTER_CUBIC) for j in J[i:i+32]],16);P.append(p.reshape(-1,384));Y.append(torch.from_numpy(np.stack([cv2.resize(X_.MK[j][0].astype(np.float32),(16,16),interpolation=cv2.INTER_AREA) for j in J[i:i+32]])).reshape(-1))
    P=torch.cat(P);Y=torch.cat(Y);o=(Y<.1)|(Y>.9);P=P[o]*19.6;Y=(Y[o]>.5).float();torch.set_grad_enabled(True);L=torch.nn.Linear(384,1);op=torch.optim.AdamW(L.parameters(),3e-3,weight_decay=.05)
    for k in range(800):
        j=torch.randint(0,len(P),(4096,));l=F.binary_cross_entropy_with_logits(L(P[j])[:,0],Y[j]);op.zero_grad();l.backward();op.step()
    torch.set_grad_enabled(False);print('Feld-Pruefer richtig',((L(P)[:,0]>0)==(Y>.5)).float().mean().item(),len(P),round(time.time()-t),flush=True);torch.save(L.state_dict(),'oi/fuchsfeld.pt')
    A=pickle.load(open('inat/fox.pkl','rb'))+[(f'{q}{i}',b) for i,(q,b) in enumerate(pickle.load(open('inat/foxmehr.pkl','rb')))];O=[]
    B={}
    def lauf(g,v):
        p,c=mk([x[1] for x in v],0);h,w=g;m=torch.sigmoid(L(p*19.6)[...,0]).reshape(len(v),h,w).numpy()
        for (i,a,f),q in zip(v,m):
            n,lb,st,_=cv2.connectedComponentsWithStats((q>.5).astype(np.uint8),connectivity=4)
            if n<2:continue
            k=1+int(st[1:,4].argmax());x,y,bw,bh,ar=st[k];zw=np.sort(st[1:,4])[::-1];O.append((A[i][0],i,[x/w,y/h,(x+bw)/w,(y+bh)/h],ar/(h*w),(zw[1]/zw[0] if n>2 else 0),float(q[lb==k].mean()),f))
    for i,(k,b) in enumerate(A):
        a=cv2.imdecode(np.frombuffer(b,np.uint8),1)
        if cv2.cvtColor(a,cv2.COLOR_BGR2HSV)[...,1].mean()<14:continue
        H,W=a.shape[:2];s=392/max(H,W);h,w=max(8,round(H*s/14)),max(8,round(W*s/14));B.setdefault((h,w),[]).append((i,cv2.resize(a[...,::-1],(w*14,h*14),interpolation=cv2.INTER_AREA),(H,W)))
        if len(B[h,w])>=12:lauf((h,w),B.pop((h,w)))
        if i%600==0:print(i,len(A),len(O),round(time.time()-t),flush=True)
    for g,v in B.items():lauf(g,v)
    pickle.dump(O,open('oi/fuchsorte.pkl','wb'));print('FERTIG',len(O),round(time.time()-t))
