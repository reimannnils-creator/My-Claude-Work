"""Licht-Netz auf der GPU trainieren. python3 licht_gpu.py STUNDEN (Stand in stand/licht256.pt)"""
import os,sys,time,math,json;import numpy as np
H_=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,H_);D_=H_+'/daten/';ST=H_+'/stand/licht256.pt';NB=int(os.environ.get('NB','30000'));G_=128*128*3*2+4
def werker(name,seed,zahl,ziel):
    import cv2,io;from PIL import Image;from multiprocessing import shared_memory as sm;from verlauf import flaechen
    os.nice(5);cv2.setNumThreads(1);R=np.random.default_rng(seed);ho=sm.SharedMemory(name=name);B=np.ndarray((NB,G_),np.uint8,ho.buf);DD=[]
    for p,g in json.load(open(H_+'/licht_daten.json')):
        if os.path.exists(D_+p):DD.append((np.memmap(D_+p,np.uint8,'r'),np.load(D_+p+'.npy'),g))
    pg=np.array([d[2] for d in DD],float);pg/=max(1e-9,pg.sum());TP=[(np.memmap(D_+f'tp{q}.bin',np.uint8,'r'),np.load(D_+f'tp{q}.bin.npy')) for q in 'xfk'] if os.path.exists(D_+'tpk.bin.npy') else None      # Paare mit Texturen aus der App (texpaare.py)
    ME=[(np.memmap(D_+f'mal_{q}.bin',np.uint8,'r'),np.load(D_+f'mal_{q}.bin.npy')) for q in 'ez'] if os.path.exists(D_+'mal_z.bin.npy') else None
    while True:
        if zahl.value>=NB and zahl.value>ziel.value:time.sleep(.02);continue
        if ME and R.random()<.24:      # Paar aus der eigenen Diffusion: gemalt -> Foto
            i=int(R.integers(len(ME[0][1])-1));f,k=[cv2.imdecode(b[o[i]:o[i+1]],1)[...,::-1] for b,o in ME]
            if R.random()<.5:f,k=f[:,::-1],k[:,::-1]
            for _ in range(4):X,Y=[int(np.clip(R.integers(-20,149),0,128)) for _ in 'xy'];s=zahl.value if zahl.value<NB else int(R.integers(NB));v=B[s];v[:49152]=f[Y:Y+128,X:X+128].reshape(-1);v[49152:-4]=k[Y:Y+128,X:X+128].reshape(-1);v[-4]=2;zahl.value+=1
            continue
        if TP and (not DD or R.random()<float(os.environ.get('TPQ','.8'))):
            i=int(R.integers(12,len(TP[2][1])-1));x_,f,k=[cv2.imdecode(b[o[i]:o[i+1]],1)[...,::-1] for b,o in TP]
            if R.random()<.8:f=np.clip(f.astype(np.float32)+R.uniform(.3,1.15)*(x_.astype(np.float32)-f),0,255).astype(np.uint8)
            if R.random()<.5:f,k=f[:,::-1],k[:,::-1]
            if R.random()<.5:w=int(256*R.uniform(.8,1.))//2*2;X,Y=[int(R.integers(0,257-w)) for _ in 'xy'];f=cv2.resize(np.ascontiguousarray(f[Y:Y+w,X:X+w]),(256,256),interpolation=cv2.INTER_LINEAR);k=cv2.resize(np.ascontiguousarray(k[Y:Y+w,X:X+w]),(256,256),interpolation=cv2.INTER_CUBIC)
            for _ in range(4):X,Y=[int(np.clip(R.integers(-20,149),0,128)) for _ in 'xy'];s=zahl.value if zahl.value<NB else int(R.integers(NB));v=B[s];v[:49152]=f[Y:Y+128,X:X+128].reshape(-1);v[49152:-4]=k[Y:Y+128,X:X+128].reshape(-1);v[-4]=0;zahl.value+=1
            continue
        b,o,_=DD[int(R.choice(len(DD),p=pg))];i=int(R.integers(len(o)-1));a=cv2.imdecode(b[o[i]:o[i+1]],1)
        if a is None:continue
        a=a[...,::-1];a=np.ascontiguousarray(a[:,::-1] if R.random()<.5 else a);a=a if a.shape[:2] in((512,512),(256,256)) else cv2.resize(a,(512,512),interpolation=cv2.INTER_AREA);typ=0 if R.random()<.9 or ME is None else 1;k=cv2.resize(a,(256,256),interpolation=cv2.INTER_AREA);f=k
        if np.abs(k[::4,::4,0].astype(int)-k[::4,::4,2]).mean()<2.5:continue
        if typ==0:
            f=flaechen(k,float(R.uniform(*map(float,os.environ.get('SCHW','48,95').split(',')))),int(R.integers(4,10)))[1]
            if R.random()<.8:x=io.BytesIO();Image.fromarray(f).save(x,'WEBP',quality=int(R.integers(34,56)),method=1);f=np.array(Image.open(x).convert('RGB'))
            if R.random()<.45:q=R.uniform(.72,1.);w=int(256*q)//2*2;X,Y=[int(R.integers(0,257-w)) for _ in 'xy'];f=cv2.resize(f[Y:Y+w,X:X+w],(256,256),interpolation=cv2.INTER_LINEAR);e_=a.shape[0]//256;k=cv2.resize(a[e_*Y:e_*(Y+w),e_*X:e_*(X+w)],(256,256),interpolation=cv2.INTER_AREA if e_>1 else cv2.INTER_CUBIC)
        for _ in range(4):
            X,Y=[int(np.clip(R.integers(-20,149),0,128)) for _ in 'xy'];s=zahl.value if zahl.value<NB else int(R.integers(NB));v=B[s];v[:49152]=f[Y:Y+128,X:X+128].reshape(-1);v[49152:-4]=k[Y:Y+128,X:X+128].reshape(-1);v[-4]=typ;zahl.value+=1
if __name__=='__main__':
    import multiprocessing as mp;from multiprocessing import shared_memory as sm;import torch,torch.nn as nn,torch.nn.functional as F,cv2;from licht_net import *;from nets import AE;from safetensors.torch import load_file
    ho=sm.SharedMemory(create=True,size=NB*G_);Bf=np.ndarray((NB,G_),np.uint8,ho.buf);zahl,ziel=mp.Value('l',0),mp.Value('l',0);WP=[mp.Process(target=werker,args=(ho.name,int(time.time())%9999+k*777,zahl,ziel),daemon=True) for k in range(max(1,os.cpu_count()))];[w.start() for w in WP]
    STD=float(sys.argv[1]);dev=os.environ.get('DEV','cuda');BS=int(os.environ.get('BS','40'));dt=torch.float16 if dev=='cuda' and not torch.cuda.is_bf16_supported(including_emulation=False) else torch.bfloat16;torch.backends.cudnn.benchmark=True;cl=dict(memory_format=torch.channels_last);amp=lambda:torch.autocast(dev,dt);L4=lambda x:F.leaky_relu(x,.2)*1.38
    MW,SW=torch.tensor([.485,.456,.406],device=dev),torch.tensor([.229,.224,.225],device=dev)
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
    v=load_file(H_+'/vgg16.safetensors')
    class V(nn.Module):
        def __init__(s):super().__init__();s.k=[0,2,'M',5,7,'M',10,12,14,'M',17,19,21];s.c=nn.ModuleDict({str(k):nn.Conv2d(v[f'features.{k}.weight'].shape[1],v[f'features.{k}.weight'].shape[0],3,padding=1) for k in s.k if k!='M'});[(s.c[k].weight.data.copy_(v[f'features.{k}.weight']),s.c[k].bias.data.copy_(v[f'features.{k}.bias'])) for k in s.c]
        def forward(s,x):
            x=((x+1)/2-MW.view(1,3,1,1))/SW.view(1,3,1,1);x=x.contiguous(**cl);o=[]
            for k in s.k:
                if k=='M':x=F.max_pool2d(x,2);continue
                x=s.c[str(k)](x);o.append(x) if k in(2,7,14,21) else None;x=F.relu(x)
            return o
    VG=V().to(dev,**cl);[p.requires_grad_(False) for p in VG.parameters()];AE_=AE();AE_.load_state_dict({k:q.float() for k,q in torch.load(H_+'/stand/scharf.pt',map_location='cpu',weights_only=False)['a'].items()});AE_.eval().to(dev,**cl);SD=torch.from_numpy(np.load(D_+'lstat.npy')[1]).float().view(1,-1,1,1).to(dev)
    g,d=Licht256().to(dev,**cl),Geg().to(dev,**cl);it=0
    if os.path.exists(ST):q=torch.load(ST,map_location='cpu',weights_only=False);g.load_state_dict({k:x.float() for k,x in q['g'].items()});d.load_state_dict({k:x.float() for k,x in q['d'].items()});e={k:x.float().to(dev) for k,x in q['e'].items()};it=q['it']
    else:e={k:x.clone() for k,x in g.state_dict().items()}
    og,od=torch.optim.Adam(g.parameters(),4e-4,betas=(.8,.99)),torch.optim.Adam(d.parameters(),3e-4,betas=(.5,.99));GA=int(os.environ.get('GAB','4000'));WR=int(os.environ.get('WARM','2500'))
    if os.path.exists(ST+'.o'):
        try:q=torch.load(ST+'.o',map_location='cpu',weights_only=False);og.load_state_dict(q['og']);od.load_state_dict(q['od'])
        except Exception as x:print('Optimierer neu',x)
    gs,ds=(torch.compile(g),torch.compile(d)) if os.environ.get('KOMP','0')=='1' else (g,d);kg,kd=[torch.amp.GradScaler(dev,enabled=dt==torch.float16,init_scale=2048.) for _ in 'gd']
    PF=np.load(H_+'/licht_probe.npz')
    def sichern(nr,bild=True):
        h=lambda q:{k:x.half() for k,x in q.items()};torch.save(dict(g=h(g.state_dict()),e=h(e),d=h(d.state_dict()),it=it),ST+'.t');os.replace(ST+'.t',ST);pass
        if bild:
            m=Licht256();m.load_state_dict(e);m.eval().to(dev,**cl);O=[]
            with torch.no_grad(),amp():
                for i in range(0,len(PF['x']),4):O.append(m((torch.from_numpy(PF['x'][i:i+4]).permute(0,3,1,2).float()/127.5-1).to(dev).contiguous(**cl),torch.from_numpy(PF['t'][i:i+4]).float().to(dev)).float().cpu())
            o=((torch.cat(O).clamp(-1,1)+1)*127.5).round().byte().permute(0,2,3,1).numpy();cv2.imwrite(H_+f'/stand/licht_{nr:03d}.jpg',np.vstack([np.hstack(list(o[i:i+6])) for i in range(0,24,6)])[...,::-1],[1,91])
    while zahl.value<3000:time.sleep(1)
    R=np.random.default_rng();t0=time.time();le=t0;nr=0;M=[];n=0;print('Start',it,flush=True);sp=F.softplus;stop=H_+'/STOPP_L'
    while True:
        fr=(time.time()-t0)/3600/STD
        if fr>=1 or os.path.exists(stop):break
        q=Bf[R.integers(0,min(NB,zahl.value),BS)];a=torch.from_numpy(q[:,:49152].reshape(BS,128,128,3).copy()).to(dev).permute(0,3,1,2).float()/127.5-1;y=torch.from_numpy(q[:,49152:-4].reshape(BS,128,128,3).copy()).to(dev).permute(0,3,1,2).float()/127.5-1;ty=torch.from_numpy(q[:,-4].astype(np.float32)).to(dev);t=ty.clamp(max=1);ziel.value=NB+int(n*BS*.6)
        with torch.no_grad():
            j=ty==1
            if j.any():
                with amp():z=AE_.enc(a[j].contiguous(**cl)).float()
                z=z+SD*.28*torch.rand(len(z),1,1,1,device=dev)*torch.randn_like(z)
                with amp():a[j]=AE_.dec(z).float().clamp(-1,1)
            a=a+.02*torch.rand(BS,1,1,1,device=dev)*torch.randn_like(a)
        x=a.contiguous(**cl);y=y.contiguous(**cl);c=x;it+=1;n+=1;w=min(1,max(0,(it-GA)/1500));lr=min(1,n/200)*(1 if fr<.55 else .04+.96*(1-(fr-.55)/.45))
        for o,l in((og,4e-4),(od,3e-4)):
            for k in o.param_groups:k['lr']=l*lr
        r_=torch.randn(BS,1,128,128,device=dev)
        with amp():p=gs(x,t,r_)
        sl=slice(None)
        with amp():
            vp=VG(p[sl])
            with torch.no_grad():vy=VG(y[sl])
        vl=sum(k*(b.float()-r.float()).abs().mean() for b,r,k in zip(vp,vy,(.25,.25,.5,1.)));l1=(p-y).abs().mean();lt=(F.avg_pool2d(p,8)-F.avg_pool2d(y,8)).abs().mean();L=l1+3*lt+.55*vl;adv=torch.zeros((),device=dev)
        if it>WR:
            [k.requires_grad_(False) for k in d.parameters()]
            if w>0:
                with amp():of,ff=ds(p,c)
                with torch.no_grad(),amp():_,fr_=ds(y,c)
                adv=sum(sp(-o).mean() for o in of)/2;fm=sum((b.float()-r.float()).abs().mean() for b,r in zip(ff,fr_))/len(ff);L=L+w*(.22*adv+1.2*fm)
        og.zero_grad();kg.scale(L).backward();kg.unscale_(og);nn.utils.clip_grad_norm_(g.parameters(),2.);kg.step(og);kg.update();ld=torch.zeros(())
        if it>WR:
            [k.requires_grad_(True) for k in d.parameters()]
            with amp():a_,_=ds(y,c);b_,_=ds(p.detach(),c)
            ld=(sum(sp(-o).mean() for o in a_)+sum(sp(o).mean() for o in b_))/2;Ld=ld
            if it%16==0:
                yy=y[:2].detach().clone().requires_grad_(True);o,_=d(yy,c[:2]);gy=torch.autograd.grad(sum(k.sum((1,2,3)).sum() for k in o),yy,create_graph=True)[0];Ld=Ld+8*(gy**2).sum((1,2,3)).mean()/1000
            od.zero_grad();kd.scale(Ld).backward();kd.unscale_(od);nn.utils.clip_grad_norm_(d.parameters(),2.);kd.step(od);kd.update()
        b=min(.999,(10+it)/(20+it))
        with torch.no_grad():
            ks=list(e);ms=g.state_dict();torch._foreach_lerp_([e[k] for k in ks],[ms[k] for k in ks],1-b)
        M.append(torch.stack([k.detach().float() for k in(l1,vl,adv,ld.to(dev))]))
        if time.time()-le>(150 if n>400 else 60):
            q=torch.stack(M).mean(0).tolist();print(time.strftime('%H:%M:%S'),f'{fr*100:.0f}% Schritt {it} L1 {q[0]:.4f} VGG {q[1]:.3f} G {q[2]:.3f} D {q[3]:.3f} {len(M)*BS/(time.time()-le):.1f}/s neu {zahl.value}',flush=True);le=time.time();M=[];sichern(nr);nr+=1
    sichern(nr);print('FERTIG',it,flush=True);[w.terminate() for w in WP];ho.unlink();os._exit(0)
