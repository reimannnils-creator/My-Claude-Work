"""Licht-Netz auf dem Prozessor trainieren. python3 licht_cpu.py STUNDEN  (Stand in oi/licht.pt, anhalten mit touch oi/STOPP_L)"""
import os,sys,time,math,json;import numpy as np
D_='/home/claude/own/gpu/daten/';ST='/home/claude/own/oi/licht256.pt';NB=6000;G_=128*128*3*2+4
def werker(name,seed,zahl,ziel):
    import cv2,io;from PIL import Image;from multiprocessing import shared_memory as sm;sys.path.insert(0,'/home/claude/own/gpu');sys.path.insert(0,'/home/claude/own');from verlauf import flaechen
    os.nice(5);cv2.setNumThreads(1);R=np.random.default_rng(seed);ho=sm.SharedMemory(name=name);B=np.ndarray((NB,G_),np.uint8,ho.buf);DD=[]
    for p,g in json.load(open('/home/claude/own/tpu/licht_daten.json')):
        if os.path.exists(D_+p):DD.append((np.memmap(D_+p,np.uint8,'r'),np.load(D_+p+'.npy'),g))
    pg=np.array([d[2] for d in DD],float);pg/=pg.sum()
    ME=[(np.memmap(D_+f'mal_{q}.bin',np.uint8,'r'),np.load(D_+f'mal_{q}.bin.npy')) for q in 'ez'] if os.path.exists(D_+'mal_z.bin.npy') else None
    while True:
        if zahl.value>=NB and zahl.value>ziel.value:time.sleep(.02);continue
        if ME and R.random()<.24:      # Paar aus der eigenen Diffusion: gemalt -> Foto
            i=int(R.integers(len(ME[0][1])-1));f,k=[cv2.imdecode(b[o[i]:o[i+1]],1)[...,::-1] for b,o in ME]
            if R.random()<.5:f,k=f[:,::-1],k[:,::-1]
            for _ in range(4):X,Y=[int(np.clip(R.integers(-20,149),0,128)) for _ in 'xy'];s=zahl.value if zahl.value<NB else int(R.integers(NB));v=B[s];v[:49152]=f[Y:Y+128,X:X+128].reshape(-1);v[49152:-4]=k[Y:Y+128,X:X+128].reshape(-1);v[-4]=2;zahl.value+=1
            continue
        b,o,_=DD[int(R.choice(len(DD),p=pg))];i=int(R.integers(len(o)-1));a=cv2.imdecode(b[o[i]:o[i+1]],1)
        if a is None:continue
        a=a[...,::-1];a=np.ascontiguousarray(a[:,::-1] if R.random()<.5 else a);a=a if a.shape[:2] in((512,512),(256,256)) else cv2.resize(a,(512,512),interpolation=cv2.INTER_AREA);typ=0 if R.random()<.9 or ME is None else 1;k=cv2.resize(a,(256,256),interpolation=cv2.INTER_AREA);f=k
        if np.abs(k[::4,::4,0].astype(int)-k[::4,::4,2]).mean()<2.5:continue
        if typ==0:
            f=flaechen(k,float(R.uniform(48,95)),int(R.integers(4,10)))[1]
            if R.random()<.8:x=io.BytesIO();Image.fromarray(f).save(x,'WEBP',quality=int(R.integers(28,52)),method=1);f=np.array(Image.open(x).convert('RGB'))
            if R.random()<.45:q=R.uniform(.72,1.);w=int(256*q)//2*2;X,Y=[int(R.integers(0,257-w)) for _ in 'xy'];f=cv2.resize(f[Y:Y+w,X:X+w],(256,256),interpolation=cv2.INTER_LINEAR);e_=a.shape[0]//256;k=cv2.resize(a[e_*Y:e_*(Y+w),e_*X:e_*(X+w)],(256,256),interpolation=cv2.INTER_AREA if e_>1 else cv2.INTER_CUBIC)
        for _ in range(4):
            X,Y=[int(np.clip(R.integers(-20,149),0,128)) for _ in 'xy'];s=zahl.value if zahl.value<NB else int(R.integers(NB));v=B[s];v[:49152]=f[Y:Y+128,X:X+128].reshape(-1);v[49152:-4]=k[Y:Y+128,X:X+128].reshape(-1);v[-4]=typ;zahl.value+=1
if __name__=='__main__':
    import multiprocessing as mp;from multiprocessing import shared_memory as sm;import torch,torch.nn as nn,torch.nn.functional as F,cv2;sys.path.insert(0,'/home/claude/own');from licht_net import *;from nets import AE;from safetensors.torch import load_file
    KR='/home/claude/own/oi/krops.bin';fest=os.path.exists(KR);zahl,ziel=mp.Value('l',0),mp.Value('l',0)
    if fest:Bf=np.memmap(KR,np.uint8,'r');Bf=Bf.reshape(-1,G_);NB=len(Bf);zahl.value=NB
    else:ho=sm.SharedMemory(create=True,size=NB*G_);Bf=np.ndarray((NB,G_),np.uint8,ho.buf);wp=mp.Process(target=werker,args=(ho.name,int(time.time())%9999,zahl,ziel),daemon=True);wp.start()
    STD=float(sys.argv[1]);BS=int(os.environ.get('BS','12'));torch.set_num_threads(2);cl=dict(memory_format=torch.channels_last);amp=lambda:torch.autocast('cpu',torch.bfloat16);L4=lambda x:F.leaky_relu(x,.2)*1.38
    class Geg(nn.Module):
        def __init__(s):
            super().__init__()
            for a in 'ab':
                for i,(p,q) in enumerate(((24,64),(256,128),(512,256),(256,256),(256,1))):c=nn.Conv2d(p,q,3,padding=1);nn.init.normal_(c.weight,std=(.3 if i==4 else 1)/(p*9)**.5);nn.init.zeros_(c.bias);setattr(s,a+str(i),c)
        def forward(s,y,c):
            o,f=[],[]
            for a in 'ab':
                x=L4(getattr(s,a+'0')(F.pixel_unshuffle(torch.cat([y,c],1),2)));f.append(x);x=L4(getattr(s,a+'1')(F.pixel_unshuffle(x,2)));f.append(x);x=L4(getattr(s,a+'2')(F.pixel_unshuffle(x,2)));f.append(x);x=L4(getattr(s,a+'3')(x));f.append(x);o.append(getattr(s,a+'4')(x).float());y,c=F.avg_pool2d(y,2),F.avg_pool2d(c,2)
            return o,f
    v=load_file('/home/claude/vgg/vgg16.safetensors')
    class V(nn.Module):
        def __init__(s):super().__init__();s.k=[0,2,'M',5,7,'M',10,12,14,'M',17,19,21];s.c=nn.ModuleDict({str(k):nn.Conv2d(v[f'features.{k}.weight'].shape[1],v[f'features.{k}.weight'].shape[0],3,padding=1) for k in s.k if k!='M'});[(s.c[k].weight.data.copy_(v[f'features.{k}.weight']),s.c[k].bias.data.copy_(v[f'features.{k}.bias'])) for k in s.c]
        def forward(s,x):
            x=((x+1)/2-torch.tensor([.485,.456,.406]).view(1,3,1,1))/torch.tensor([.229,.224,.225]).view(1,3,1,1);x=x.contiguous(**cl);o=[]
            for k in s.k:
                if k=='M':x=F.max_pool2d(x,2);continue
                x=s.c[str(k)](x);o.append(x) if k in(2,7,14,21) else None;x=F.relu(x)
            return o
    VG=V().to(**cl);[p.requires_grad_(False) for p in VG.parameters()];AE_=AE();AE_.load_state_dict({k:q.float() for k,q in torch.load('/home/claude/own/gpu/stand/scharf.pt',map_location='cpu',weights_only=False)['a'].items()});AE_.eval().to(**cl);SD=torch.from_numpy(np.load(D_+'lstat.npy')[1]).float().view(1,-1,1,1)
    g,d=Licht256().to(**cl),Geg().to(**cl);it=0
    if os.path.exists(ST):q=torch.load(ST,map_location='cpu',weights_only=False);g.load_state_dict({k:x.float() for k,x in q['g'].items()});d.load_state_dict({k:x.float() for k,x in q['d'].items()});e={k:x.float() for k,x in q['e'].items()};it=q['it']
    else:e={k:x.clone() for k,x in g.state_dict().items()}
    og,od=torch.optim.Adam(g.parameters(),4e-4,betas=(.8,.99)),torch.optim.Adam(d.parameters(),3e-4,betas=(.5,.99));GA=int(os.environ.get('GAB','4000'));WR=int(os.environ.get('WARM','2500'))
    if os.path.exists(ST+'.o'):
        try:q=torch.load(ST+'.o',map_location='cpu',weights_only=False);og.load_state_dict(q['og']);od.load_state_dict(q['od'])
        except Exception as x:print('Optimierer neu',x)
    gs,ds=(torch.compile(g),torch.compile(d)) if os.environ.get('KOMP','1')=='1' else (g,d)
    PF=np.load('/home/claude/own/tpu/licht_probe.npz')
    def sichern(nr,bild=True):
        h=lambda q:{k:x.half() for k,x in q.items()};torch.save(dict(g=h(g.state_dict()),e=h(e),d=h(d.state_dict()),it=it),ST+'.t');os.replace(ST+'.t',ST);torch.save(dict(og=og.state_dict(),od=od.state_dict()),ST+'.o')
        if bild:
            m=Licht256();m.load_state_dict(e);m.eval().to(**cl);O=[]
            with torch.no_grad(),amp():
                for i in range(0,len(PF['x']),4):O.append(m((torch.from_numpy(PF['x'][i:i+4]).permute(0,3,1,2).float()/127.5-1).contiguous(**cl),torch.from_numpy(PF['t'][i:i+4]).float()).float())
            o=((torch.cat(O).clamp(-1,1)+1)*127.5).round().byte().permute(0,2,3,1).numpy();cv2.imwrite(f'/tmp/licht_{nr:03d}.jpg',np.vstack([np.hstack(list(o[i:i+6])) for i in range(0,24,6)])[...,::-1],[1,91])
    while zahl.value<600:time.sleep(1)
    R=np.random.default_rng();t0=time.time();le=t0;nr=0;M=[];n=0;print('Start',it,flush=True);sp=F.softplus;stop='/home/claude/own/oi/STOPP_L'
    while True:
        fr=(time.time()-t0)/3600/STD
        if fr>=1 or os.path.exists(stop):break
        q=np.stack([Bf[k] for k in R.integers(0,min(NB,zahl.value),BS)]);a=torch.from_numpy(q[:,:49152].reshape(BS,128,128,3).copy()).permute(0,3,1,2).float()/127.5-1;y=torch.from_numpy(q[:,49152:-4].reshape(BS,128,128,3).copy()).permute(0,3,1,2).float()/127.5-1;sp_=R.random()<.5;a,y=(a.flip(3),y.flip(3)) if sp_ else (a,y);ty=torch.from_numpy(q[:,-4].astype(np.float32));t=ty.clamp(max=1);ziel.value=NB+int(n*BS*.6)
        with torch.no_grad():
            j=ty==1
            if j.any():
                with amp():z=AE_.enc(a[j].contiguous(**cl)).float()
                z=z+SD*.28*torch.rand(len(z),1,1,1)*torch.randn_like(z)
                with amp():a[j]=AE_.dec(z).float().clamp(-1,1)
            a=a+.02*torch.rand(BS,1,1,1)*torch.randn_like(a)
        x=a.contiguous(**cl);y=y.contiguous(**cl);c=x;it+=1;n+=1;w=min(1,max(0,(it-GA)/1500));AB=float(os.environ.get('AB','.65'));lr=min(1,n/60)*(1 if fr<AB else .05+.95*(1-(fr-AB)/(1-AB)))
        for o,l in((og,4e-4),(od,3e-4)):
            for k in o.param_groups:k['lr']=l*lr
        r_=torch.randn(BS,1,128,128)
        with amp():p=gs(x,t,r_)
        sl=slice(None)
        with amp():
            vp=VG(p[sl])
            with torch.no_grad():vy=VG(y[sl])
        vl=sum(k*(b.float()-r.float()).abs().mean() for b,r,k in zip(vp,vy,(.25,.25,.5,1.)));l1=(p-y).abs().mean();lt=(F.avg_pool2d(p,8)-F.avg_pool2d(y,8)).abs().mean();L=l1+3*lt+.55*vl;adv=torch.zeros(())
        if it>WR:
            [k.requires_grad_(False) for k in d.parameters()]
            if w>0:
                with amp():of,ff=ds(p,c)
                with torch.no_grad(),amp():_,fr_=ds(y,c)
                adv=sum(sp(-o).mean() for o in of)/2;fm=sum((b.float()-r.float()).abs().mean() for b,r in zip(ff,fr_))/len(ff);L=L+w*(.22*adv+1.2*fm)
        og.zero_grad();L.backward();gn=nn.utils.clip_grad_norm_(g.parameters(),2.);og.step() if torch.isfinite(gn) else None;ld=torch.zeros(())
        if it>WR:
            [k.requires_grad_(True) for k in d.parameters()]
            with amp():a_,_=ds(y,c);b_,_=ds(p.detach(),c)
            ld=(sum(sp(-o).mean() for o in a_)+sum(sp(o).mean() for o in b_))/2;Ld=ld
            if it%16==0:
                yy=y[:2].detach().clone().requires_grad_(True);o,_=d(yy,c[:2]);gy=torch.autograd.grad(sum(k.sum((1,2,3)).sum() for k in o),yy,create_graph=True)[0];Ld=Ld+8*(gy**2).sum((1,2,3)).mean()/1000
            od.zero_grad();Ld.backward();gn=nn.utils.clip_grad_norm_(d.parameters(),2.);od.step() if torch.isfinite(gn) else None
        b=min(.999,(10+it)/(20+it))
        with torch.no_grad():
            ks=list(e);ms=g.state_dict();torch._foreach_lerp_([e[k] for k in ks],[ms[k] for k in ks],1-b)
        M.append([float(l1),float(vl),float(adv),float(ld)])
        if time.time()-le>(600 if n>150 else 90):
            q=np.mean(M,0);print(time.strftime('%H:%M:%S'),f'{fr*100:.0f}% Schritt {it} L1 {q[0]:.4f} VGG {q[1]:.3f} G {q[2]:.3f} D {q[3]:.3f} {len(M)*BS/(time.time()-le):.1f}/s neu {zahl.value}',flush=True);le=time.time();M=[];sichern(nr);nr+=1
    sichern(nr);print('FERTIG',it,flush=True);fest or (wp.terminate(),ho.unlink());os._exit(0)
