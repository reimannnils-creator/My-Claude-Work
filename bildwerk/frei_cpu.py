"""Freisteller auf dem Prozessor lernen. python frei_cpu.py STUNDEN"""
import sys,time,math,os,pickle,threading,queue;import numpy as np,cv2,torch,torch.nn.functional as F
from nets_gpu import Frei
torch.set_num_threads(2);cv2.setNumThreads(1);STD=float(sys.argv[1]);D='gpu/daten/';O=np.load(D+'frei.bin.npy');B=np.memmap(D+'frei.bin',np.uint8,'r');N=(len(O)-1)//2;HO=np.load(D+'bilder.bin.npy');HB=np.memmap(D+'bilder.bin',np.uint8,'r');NH=len(HO)-1;cl=torch.channels_last
def lade(i):return np.dstack([cv2.imdecode(B[O[2*i]:O[2*i+1]],1)[...,::-1],cv2.imdecode(B[O[2*i+1]:O[2*i+2]],0)])
def bsp(R,S):                   # ein Trainingsbild: drehen, zoomen, spiegeln, oft auf fremden Hintergrund kleben
    a=lade(int(R.integers(200,N)));w=R.uniform(-15,15) if R.random()<.6 else 0;s=S/288*R.uniform(.8,1.45);M=cv2.getRotationMatrix2D((144+R.uniform(-40,40),144+R.uniform(-40,40)),w,s);M[:,2]+=S/2-144
    if R.random()<.5:a=a[:,::-1]
    a=cv2.warpAffine(a,M,(S,S),flags=cv2.INTER_LINEAR if s>.7 else cv2.INTER_AREA,borderMode=cv2.BORDER_REFLECT_101);m=a[...,3:].astype(np.float32)/255;b=a[...,:3].astype(np.float32)
    if R.random()<.55 and m.mean()>.02:
        j=int(R.integers(NH));h=cv2.imdecode(HB[HO[j]:HO[j+1]],1)[...,::-1];q=int(R.integers(90,161));y,x=R.integers(0,161-q,2);h=cv2.resize(h[y:y+q,x:x+q],(S,S),interpolation=cv2.INTER_CUBIC).astype(np.float32)*R.uniform(.7,1.15);k=np.clip((m-.12)/.76,0,1);b=b*k+h*(1-k);m=k
        if R.random()<.5:b=cv2.GaussianBlur(b,(0,0),R.uniform(.3,.7))
    c=R.uniform(.8,1.2)*(1+R.uniform(-.12,.12,3));b=(b-110)*R.uniform(.75,1.25)+110;b=np.clip(b*c+R.uniform(-15,15),0,255)
    if R.random()<.08:b[:]=b.mean(2,keepdims=True)
    if R.random()<.2:b=cv2.resize(cv2.resize(b,(S//2,S//2),interpolation=cv2.INTER_AREA),(S,S))
    if R.random()<.25:b=b+R.normal(0,R.uniform(2,10),b.shape)
    return (b/127.5-1).astype(np.float32).transpose(2,0,1),m.transpose(2,0,1)
P='frei_cpu.pt';m=Frei();it=0;el=0.
if os.path.exists(P):q=torch.load(P,weights_only=False);m.load_state_dict(q['m']);eF=q['ema'];it=q['it'];el=q['el']
else:eF={k:v.clone() for k,v in m.state_dict().items()}
m=m.to(memory_format=cl);o=torch.optim.AdamW(m.parameters(),1e-3,betas=(.9,.99),weight_decay=.01)
if os.path.exists(P) and 'o' in q:o.load_state_dict(q['o'])
gx=lambda z:(z[...,1:]-z[...,:-1],z[...,1:,:]-z[...,:-1,:])
def pruef(nr):
    e=Frei();e.load_state_dict(eF);e.eval();A=np.stack([cv2.resize(lade(i),(256,256),interpolation=cv2.INTER_AREA) for i in range(200)]);x=torch.from_numpy(A).permute(0,3,1,2).float()/255
    with torch.no_grad(),torch.autocast('cpu',torch.bfloat16):p=torch.cat([e(x[j:j+20,:3]*2-1) for j in range(0,200,20)]).float().sigmoid()
    a=x[:,3:];iou=(((p>.5)&(a>.5)).sum((1,2,3))/((p>.5)|(a>.5)).sum((1,2,3)).clamp(min=1)).mean().item();z=x[:32,:3]*p[:32]+torch.tensor([.8,0,.35])[None,:,None,None]*(1-p[:32]);z=(z*255).byte().permute(0,2,3,1).numpy()[:,::2,::2];cv2.imwrite('/tmp/frei_cpu.jpg',np.vstack([np.hstack(list(z[j:j+16])) for j in(0,16)])[...,::-1]);return iou,(p-a).abs().mean().item()
R=np.random.default_rng(int(time.time()));t0=time.time();ls=time.time();L=[]
KO={128:32/40/3600,192:16/18/3600,256:1/3600}
while (fr:=el/STD)<1:
    S=128 if fr<.3 else 192 if fr<.7 else 256;BS={128:32,192:16,256:10}[S];X,Y=zip(*[bsp(R,S) for _ in range(BS)]);x=torch.from_numpy(np.stack(X)).contiguous(memory_format=cl);a=torch.from_numpy(np.stack(Y));lr=1.2e-3*min(1,(it+1)/300)*(.03+.97*.5*(1+math.cos(math.pi*fr)))
    for g in o.param_groups:g['lr']=lr
    with torch.autocast('cpu',torch.bfloat16):p=m(x)
    p=p.float();s=p.sigmoid();w=1+2*(F.max_pool2d(a,7,1,3)+F.max_pool2d(-a,7,1,3));l=(F.binary_cross_entropy_with_logits(p,a,reduction='none')*w).mean()+(1-(2*(s*a).sum((1,2,3))+1)/((s*s).sum((1,2,3))+(a*a).sum((1,2,3))+1)).mean()+(s-a).abs().mean()+2*sum((e-f).abs().mean() for e,f in zip(gx(s),gx(a)))
    o.zero_grad();l.backward();torch.nn.utils.clip_grad_norm_(m.parameters(),1.);o.step();it+=1;el+=KO[S];L.append(l.item())
    with torch.no_grad():
        a_,b_=[],[]
        for k,v in m.state_dict().items():a_.append(eF[k]);b_.append(v)
        torch._foreach_lerp_(a_,b_,1-min(.998,(1+it)/(10+it)))
    if it%50==0:print(it,S,round(np.mean(L[-50:]),3),f'{fr*100:.1f} %',f'{it and 50*BS/(time.time()-ls):.1f} Bilder/s',flush=True);ls=time.time()
    if it%500==0:
        torch.save(dict(m=m.state_dict(),ema=eF,it=it,el=el,o=o.state_dict()),P+'.t');os.replace(P+'.t',P);print('PRUEFUNG IoU %.4f Abweichung %.4f'%pruef(it),flush=True);ls=time.time()
torch.save(dict(m=m.state_dict(),ema=eF,it=it,el=STD),P);print('FERTIG IoU %.4f Abweichung %.4f'%pruef(it),flush=True)
