"""Schaerfungsnetz (groesser) auf der GPU: Licht-Ausgabe 256 -> Foto 512. python rs_gpu.py STUNDEN  braucht daten/rsx.bin, rsy.bin, stand/licht256.pt, stand/scharf.pt, rs_start6.pt, vgg16.safetensors -> stand/rs7.pt"""
import os,sys,time,math,io;import numpy as np,torch,torch.nn as nn,torch.nn.functional as F,cv2;H=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,H);from nets import RS,PN,AE;from licht_net import Licht256;from safetensors.torch import load_file;from PIL import Image;from concurrent.futures import ThreadPoolExecutor as TP
D_=H+'/daten/';STD=float(sys.argv[1]);dev='cuda' if torch.cuda.is_available() else 'cpu';dt=torch.float16 if dev=='cuda' else torch.bfloat16;cl=dict(memory_format=torch.channels_last);amp=lambda:torch.autocast(dev,dt);BS=int(os.environ.get('BS','32' if dev=='cuda' else '8'));NM_=int(os.environ.get('N','9000'));C_,N_=128,10;CPU=dev=='cpu';torch.set_num_threads(2);ZP=H+'/stand/rs7.pt';L_=lambda p:torch.load(p,map_location='cpu',weights_only=False);torch.backends.cudnn.benchmark=True;t0=time.time()
def wachse(q,c,n):           # kleines Netz in das groessere einsetzen
    m=RS(c,n);e=m.state_dict();k0=q['i.weight'].shape[0]
    for k,v in e.items():v.mul_(.25 if v.ndim>1 else 0)
    for k,v in e.items():
        if k in q:
            w=q[k].float();s=tuple(slice(0,x) for x in w.shape);v[s]=w
        elif k.endswith('1.weight'):v.mul_(.1)
    e['o.weight'][:,k0:]*=.05
    for i in range(6):e[f'b.{i}.1.weight'][:k0,k0:]*=.05;e[f'b.{i}.0.weight'][:k0,k0:]*=.05
    m.load_state_dict(e);return m
ox,oy=np.load(D_+'rsx.bin.npy'),np.load(D_+'rsy.bin.npy');bx,by=[np.memmap(D_+f'rs{k}.bin',np.uint8,'r') for k in 'xy'];N=min(NM_,len(ox)-1);dx=lambda i:np.array(Image.open(io.BytesIO(bx[ox[i]:ox[i+1]].tobytes())).convert('RGB'));dy=lambda i:cv2.imdecode(by[oy[i]:oy[i+1]],1)[...,::-1]
li=Licht256();li.load_state_dict({k:v.float() for k,v in L_(H+'/../oi/licht256.pt' if CPU else H+'/stand/licht256.pt')['e'].items()});li.eval().to(dev,**cl);q=L_(H+'/stand/scharf.pt');A=AE();A.load_state_dict({k:v.float() for k,v in q['a'].items()});A.eval().to(dev,**cl);SD=torch.from_numpy(np.load(D_+'lstat.npy')[1]).float().view(1,-1,1,1).to(dev);start={k:v.float() for k,v in L_(H+'/rs_start6.pt').items()};r0=RS();r0.load_state_dict(start);r0.eval().to(dev,**cl)
def vor(x):      # doppelt gross vorbereiten: bilinear + Vorlage + Zufall
    B,S=len(x),x.shape[-1];C=torch.zeros(B,8,S//2,S//2,device=dev);C[:,:3]=F.avg_pool2d(x,2);C[:,5]=torch.randn(B,S//2,S//2,device=dev);C[:,7]=1;return F.interpolate(x,scale_factor=2.,mode='bilinear',align_corners=False).contiguous(**cl),C
X=torch.empty((N,3,256,256),dtype=torch.uint8);Y=None if CPU else np.empty((N,512,512,3),np.uint8);CX=H+f'/daten/rsX_{N}.npy'
with TP(2) as e,torch.no_grad():
    if CPU and os.path.exists(CX):X=torch.from_numpy(np.load(CX))
    for a in range(0,0 if CPU and os.path.exists(CX) else N,16):
        j=range(a,min(N,a+16));k=list(e.map(dy,j));art=(a//16)%4
        if art==1:       # so sieht es nach der Diffusion aus: Decoder + verrauschte Kurzform, dann Licht mit t=1
            x=F.avg_pool2d(torch.from_numpy(np.stack(k)).permute(0,3,1,2).float().to(dev)/127.5-1,2)
            with amp():z=A.enc(x.contiguous(**cl)).float()
            with amp():x=A.dec(z+SD*.25*torch.rand(len(z),1,1,1,device=dev)*torch.randn_like(z)).float().clamp(-1,1)
            t=1.
        else:x=torch.from_numpy(np.stack(list(e.map(dx,j)))).permute(0,3,1,2).float().to(dev)/127.5-1;t=0.
        with amp():y=li(x.contiguous(**cl),torch.full((len(x),),t,device=dev)).float().clamp(-1,1)
        if art==3:       # zweite Verdopplung (512 -> 1024): Eingabe kommt selbst aus der Schaerfung
            u,C=vor(F.avg_pool2d(y,2))
            with amp():y=r0(u,C).float().clamp(-1,1)
        
        if not CPU:Y[a:a+len(k)]=np.stack(k)
        X[a:a+len(y)]=((y+1)*127.5).round().byte().cpu()
        if a%1600==0:print('Daten',a,round(time.time()-t0),'s',flush=True)
if CPU and not os.path.exists(CX):np.save(CX,X.numpy())
del li,A;Y=None if CPU else torch.from_numpy(Y);X=X.permute(0,2,3,1).contiguous()
v=load_file('/home/claude/vgg/vgg16.safetensors' if CPU else H+'/vgg16.safetensors');MW,SW=torch.tensor([.485,.456,.406],device=dev).view(1,3,1,1),torch.tensor([.229,.224,.225],device=dev).view(1,3,1,1)
class VG(nn.Module):
    def __init__(s):super().__init__();s.k=[0,2,'M',5,7,'M',10,12,14];s.c=nn.ModuleDict({str(k):nn.Conv2d(v[f'features.{k}.weight'].shape[1],v[f'features.{k}.weight'].shape[0],3,padding=1) for k in s.k if k!='M'});[(s.c[k].weight.data.copy_(v[f'features.{k}.weight']),s.c[k].bias.data.copy_(v[f'features.{k}.bias'])) for k in s.c]
    def forward(s,x):
        x=(((x+1)/2-MW)/SW).contiguous(**cl);o=[]
        for k in s.k:
            if k=='M':x=F.max_pool2d(x,2);continue
            x=s.c[str(k)](x);o.append(x) if k in(2,7,14) else None;x=F.relu(x)
        return o
V=VG().to(dev,**cl);[p.requires_grad_(False) for p in V.parameters()];L4=lambda x:F.leaky_relu(x,.2)*1.38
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
if os.path.exists(ZP):q=L_(ZP);m=RS(C_,N_);m.load_state_dict({k:x.float() for k,x in q['m'].items()});d=Geg();d.load_state_dict({k:x.float() for k,x in q['d'].items()});it=q['it']
else:m,d,it=wachse(start,C_,N_),Geg(),0
m,d=m.to(dev,**cl),d.to(dev,**cl);e={k:x.clone() for k,x in m.state_dict().items()};o=torch.optim.Adam(m.parameters(),3e-4,betas=(.8,.99));oD=torch.optim.Adam(d.parameters(),3e-4,betas=(.5,.99));kg,kd=[torch.amp.GradScaler(dev,enabled=dev=='cuda',init_scale=1024.) for _ in 'gd'];sp=F.softplus;R=np.random.default_rng();n=0;M=[];t1=time.time();le=t1;nr=0;print('Start nach',round(t1-t0),'s',flush=True)
def sichern():
    global nr
    torch.save(dict(m={k:x.half() for k,x in e.items()},d={k:x.half() for k,x in d.state_dict().items()},it=it,c=C_,n=N_),ZP+'.t');os.replace(ZP+'.t',ZP);w=RS(C_,N_);w.load_state_dict(e);w.eval().to(dev,**cl);B=[]
    with torch.no_grad(),amp():
        for i in(2,3,20,21,50,70):
            x=X[i:i+1].permute(0,3,1,2).float().to(dev)/127.5-1;u,C=vor(x);y=w(u,C).float().clamp(-1,1);B.append(torch.cat([u[0],y[0]],2)[:,60:460])
    b=((torch.cat([torch.cat(B[k:k+2],2) for k in(0,2,4)],1)+1)*127.5).byte().permute(1,2,0).cpu().numpy();cv2.imwrite(H+f'/stand/rs7_{nr:03d}.jpg',b[...,::-1],[1,92]);nr+=1
while (fr:=(time.time()-t1)/3600/STD)<1:
    I=R.integers(0,N,BS);S=80;a=torch.empty((BS,S+8,S+8,3),dtype=torch.uint8);b=torch.empty((BS,2*S,2*S,3),dtype=torch.uint8)
    for k,i in enumerate(I):
        y0,x0=R.integers(2,(256-S-4)//2,2)*2;a[k]=X[i,y0-4:y0+S+4,x0-4:x0+S+4];b[k]=(Y[i] if Y is not None else torch.from_numpy(dy(i).copy()))[y0*2:y0*2+2*S,x0*2:x0*2+2*S]
        if R.random()<.5:a[k]=a[k].flip(1);b[k]=b[k].flip(1)
    T=lambda q:q.to(dev,non_blocking=True).permute(0,3,1,2).float()/127.5-1;u,_=vor(T(a));u=u[:,:,8:8+2*S,8:8+2*S].contiguous(**cl);C=torch.zeros(BS,8,S//2,S//2,device=dev);C[:,:3]=F.avg_pool2d(T(a)[:,:,4:4+S,4:4+S],2);C[:,5]=torch.randn(BS,S//2,S//2,device=dev);C[:,7]=1;y=T(b).contiguous(**cl);lr=min(1,(n+1)/200)*(1 if fr<.55 else .04+.96*(1-(fr-.55)/.45));o.param_groups[0]['lr']=4e-4*lr;oD.param_groups[0]['lr']=3e-4*lr
    with amp():p=m(u,C)
    p=p.float();l1=(p-y).abs().mean();lt=(F.avg_pool2d(p,8)-F.avg_pool2d(y,8)).abs().mean()
    with amp():
        vp=V(p)
        with torch.no_grad():vy=V(y)
    vl=sum(w*(f.float()-g.float()).abs().mean() for f,g,w in zip(vp,vy,(.3,.35,.7)));k=min(1,max(0,(it-int(os.environ.get('GAB','300')))/int(os.environ.get('GAR','1500'))));[q.requires_grad_(False) for q in d.parameters()]
    with amp():of,ff=d(p,u)
    with torch.no_grad(),amp():_,fr_=d(y,u)
    ga=sum(sp(-q).mean() for q in of)/2;fm=sum((f.float()-g.float()).abs().mean() for f,g in zip(ff,fr_))/len(ff);kt=sum(((p[...,j:,:]-p[...,:-j,:])-(y[...,j:,:]-y[...,:-j,:])).abs().mean()+((p[...,j:]-p[...,:-j])-(y[...,j:]-y[...,:-j])).abs().mean() for j in(1,3))/4;L=.9*l1+3*lt+.5*vl+.6*kt+k*(.14*ga+1.2*fm);o.zero_grad();kg.scale(L).backward();kg.unscale_(o);nn.utils.clip_grad_norm_(m.parameters(),1.);kg.step(o);kg.update();[q.requires_grad_(True) for q in d.parameters()]
    with amp():r,_=d(y,u);f,_=d(p.detach(),u)
    ld=(sum(sp(-q).mean() for q in r)+sum(sp(q).mean() for q in f))/2;Ld=ld
    if it%16==0:yy=y[:4].detach().clone().requires_grad_(True);q,_=d(yy,u[:4]);g=torch.autograd.grad(sum(w.sum((1,2,3)).sum() for w in q),yy,create_graph=True)[0];Ld=Ld+8*(g**2).sum((1,2,3)).mean()/1000
    oD.zero_grad();kd.scale(Ld).backward();kd.unscale_(oD);nn.utils.clip_grad_norm_(d.parameters(),2.);kd.step(oD);kd.update();it+=1;n+=1;z=min(.999,(5+n)/(15+n))
    with torch.no_grad():ks=list(e);ms=m.state_dict();torch._foreach_lerp_([e[k] for k in ks],[ms[k] for k in ks],1-z)
    M.append(torch.stack([l1.detach(),vl.detach(),ga.detach(),ld.detach()]))
    if time.time()-le>(150 if dev=='cuda' else int(os.environ.get('TAKT','600'))):print(time.strftime('%H:%M:%S'),f'{fr*100:.0f}% Schritt {it}',np.round(torch.stack(M).mean(0).tolist(),3),f'{len(M)*BS/(time.time()-le):.1f}/s',flush=True);M=[];sichern();le=time.time()
sichern();print('FERTIG',it,flush=True)
