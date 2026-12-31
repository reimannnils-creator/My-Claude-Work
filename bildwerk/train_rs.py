import torch,torch.nn.functional as F,numpy as np,time,sys,math,cv2,pickle,os
from nets import *;from texlib import smoothlab;from collage import *
from uhr import time
torch.set_num_threads(2);mins=float(sys.argv[1]);BS=12;R=np.random.default_rng(1)
N=int(np.load('data/nhi.npy'));H=np.load('data/hi512.npy',mmap_mode='r');B=np.load('data/hinat.npy',mmap_mode='r');LB=np.load('data/hilab.npy',mmap_mode='r');RG=pickle.load(open('data/hireg.pkl','rb'))
from texlib import TF,TG;RM=remap(TF,TG);RG=[(a,RM[b]) for a,b in RG]
if not os.path.exists('data/hiae.npy'):
    A=AE();A.load_state_dict(torch.load('ae.pt')['m']);A.eval().to(memory_format=torch.channels_last);O=np.lib.format.open_memmap('data/hiae.npy','w+',np.uint8,(N,128,128,3))
    for j in range(0,N,32):
        x=torch.from_numpy(np.stack([cv2.resize(H[i],(128,128),interpolation=cv2.INTER_AREA) for i in range(j,min(N,j+32))])).permute(0,3,1,2).float()/127.5-1
        with torch.no_grad(),torch.autocast('cpu',torch.bfloat16): z=A.enc(x).float();z=z+torch.rand(len(z),1,1,1)*.35*torch.randn_like(z);y=A.dec(z).float()
        O[j:j+len(x)]=((y.clamp(-1,1)+1)*127.5).byte().permute(0,2,3,1).numpy()
    O.flush();print('Vorlagen fertig',flush=True)
AEI=np.load('data/hiae.npy',mmap_mode='r')
FH=np.load('data/foxhi.npy',mmap_mode='r');NF=len(FH)
if not os.path.exists('data/foxhiae.npy'):
    A=AE();A.load_state_dict(torch.load('ae.pt')['m']);A.eval().to(memory_format=torch.channels_last);O=np.zeros((NF,128,128,3),np.uint8)
    for j in range(0,NF,32):
        x=torch.from_numpy(np.stack([cv2.resize(a,(128,128),interpolation=cv2.INTER_AREA) for a in FH[j:j+32]])).permute(0,3,1,2).float()/127.5-1
        with torch.no_grad(),torch.autocast('cpu',torch.bfloat16): z=A.enc(x).float();z=z+torch.rand(len(z),1,1,1)*.35*torch.randn_like(z);y=A.dec(z).float()
        O[j:j+len(x)]=((y.clamp(-1,1)+1)*127.5).byte().permute(0,2,3,1).numpy()
    np.save('data/foxhiae.npy',O)
FA=np.load('data/foxhiae.npy')
def up(a,s=128): return cv2.resize(a,(s,s),interpolation=cv2.INTER_LINEAR)
def item():
    i=R.integers(0,N);m=R.random();fx=m<.55 and R.random()<.2;i=int(R.integers(0,NF)) if fx else i;c=np.zeros((8,32,32),np.float32);sg=R.choice([0,.06,.06,.12])*(.8+.4*R.random());E=None
    if m<.2: # doppelte Aufloesung
        y0,x0=R.integers(0,33,2)*4;y=(FH[i][128:384,128:384] if fx else B[i])[y0:y0+128,x0:x0+128].astype(np.float32);q=cv2.GaussianBlur(y,(0,0),.6+.5*R.random());x=up(cv2.resize(q,(64,64),interpolation=cv2.INTER_AREA));C=cv2.resize(y,(32,32),interpolation=cv2.INTER_AREA);c[7]=1;mode=0
        if R.random()<.5:sg=0
    else:
        ky,kx=R.integers(0,97,2);y=(FH if fx else H)[i][ky*4:ky*4+128,kx*4:kx*4+128].astype(np.float32)
        if m<.55:
            a=(FA if fx else AEI)[i].astype(np.float32);p=cv2.copyMakeBorder(a,2,2,2,2,cv2.BORDER_REPLICATE)[ky:ky+36,kx:kx+36];x=up(p,144)[8:136,8:136];C=a[ky:ky+32,kx:kx+32];mode=0
            if R.random()<.6:sg=0
            if R.random()<.25: w=R.random();x=x*w+y*(1-w)
        else:
            mode=1;l=cv2.copyMakeBorder(LB[i],2,2,2,2,cv2.BORDER_REPLICATE)[ky:ky+36,kx:kx+36];L=smoothlab(l,144)[8:136,8:136];col,t=RG[i];a=AEI[i].astype(np.float32);C=a[ky:ky+32,kx:kx+32]
            x=up(cv2.copyMakeBorder(a,2,2,2,2,cv2.BORDER_REPLICATE)[ky:ky+36,kx:kx+36],144)[8:136,8:136];h=hint(L,t,kx*4,ky*4,int(R.integers(1<<20)))*((x.mean(2)+40)/165)*R.uniform(.25,1.1);x=np.clip(x+h[...,None],0,255);w=R.random()**.5;x=x*w+y*(1-w)
            if R.random()<.55:E=edges(L,int(R.choice([3,5,7])))
            if R.random()<.15:sg=0
    if R.random()<.5:
        y,x,C=y[:,::-1],x[:,::-1],C[:,::-1];E=None if E is None else E[:,::-1]
    y=y/127.5-1;x=x/127.5-1;x=x+2*sg*R.standard_normal(x.shape)
    if E is not None:
        n=.35*R.standard_normal(x.shape)+cv2.GaussianBlur(np.ascontiguousarray(x),(0,0),4);x=np.where(E[...,None]>0,n,x);c[4]=cv2.resize(np.ascontiguousarray(E),(32,32),interpolation=cv2.INTER_AREA)
    c[:3]=(C/127.5-1).transpose(2,0,1);c[3]=sg*8;c[5]=R.standard_normal((32,32));c[6]=mode
    return x.transpose(2,0,1).astype(np.float32),y.transpose(2,0,1).astype(np.float32),c,mode
def batch():
    I=[item() for _ in range(BS)];return [torch.from_numpy(np.stack([a[k] for a in I])).contiguous(memory_format=torch.channels_last) for k in range(3)]+[torch.tensor([float(a[3]) for a in I])]
m=RS().to(memory_format=torch.channels_last);D=PatchD(3,40).to(memory_format=torch.channels_last);tag=sys.argv[2]
if os.path.exists(tag+'.pt'): q=torch.load(tag+'.pt');m.load_state_dict(q['m']);D.load_state_dict(q['D']);print('weiter')
print(sum(p.numel() for p in m.parameters())/1e6,'Mio',flush=True)
o=torch.optim.AdamW(m.parameters(),5e-4,betas=(.8,.99));oD=torch.optim.AdamW(D.parameters(),4e-4,betas=(.5,.99));ema={k:v.clone() for k,v in m.state_dict().items()};t0=t1=time.time();it=0;S=np.zeros(5);td=0
def grad(a): return a[...,1:]-a[...,:-1],a[...,1:,:]-a[...,:-1,:]
W0=300 if os.path.exists(tag+'.pt') else 1500
while (fr:=(time.time()-t0)/60/mins)<1:
    for g in o.param_groups:g['lr']=5e-4*min(1,it/200)*(1 if fr<.6 else .06+.94*(1-(fr-.6)/.4))
    a=time.time();x,y,c,mo=batch();td+=time.time()-a
    with torch.autocast('cpu',torch.bfloat16): p=m(x,c)
    p=p.float();w=(1-.6*mo)[:,None,None,None];l1=((p-y).abs()*w).mean();l2=(F.avg_pool2d(p,4)-F.avg_pool2d(y,4)).abs().mean();lg=sum(((u-v).abs()*w).mean() for u,v in zip(grad(p),grad(y)));loss=l1+1.5*l2+lg;ld=la=fm=torch.zeros(1)
    if it>W0:
        with torch.autocast('cpu',torch.bfloat16): dr,_=D(y);df,_=D(p.detach())
        ld=F.softplus(-dr.float()).mean()+F.softplus(df.float()).mean();oD.zero_grad();ld.backward();oD.step()
        with torch.autocast('cpu',torch.bfloat16): df,ff=D(p);
        with torch.no_grad(),torch.autocast('cpu',torch.bfloat16): _,fr_=D(y)
        la=F.softplus(-df.float()).mean();fm=sum((u.float()-v.float()).abs().mean() for u,v in zip(ff,fr_));k=min(1,(it-W0)/800);loss=loss*(1-.5*k)+k*(.07*la+.7*fm)
    o.zero_grad();loss.backward();torch.nn.utils.clip_grad_norm_(m.parameters(),1.);o.step();it+=1;d=min(.999,(1+it)/(10+it))
    with torch.no_grad():
        for k_,v in m.state_dict().items():ema[k_].lerp_(v,1-d)
    S+=[l1.item(),l2.item(),ld.item(),la.item(),fm.item()]
    if it%200==0:print(it,np.round(S/200,3),round(200*BS/(time.time()-t1)),'img/s Daten',round(td/(time.time()-t1),2),round((time.time()-t0)/60),'min',flush=True);S*=0;td=0;t1=time.time();torch.save(dict(m=ema,D=D.state_dict()),tag+'.pt')
torch.save(dict(m=ema,D=D.state_dict()),tag+'.pt')
