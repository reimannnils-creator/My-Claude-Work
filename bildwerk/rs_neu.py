"""Schaerfungsnetz auf die Ausgaben des Licht-Netzes abstimmen. python3 rs_neu.py daten ANZAHL | python3 rs_neu.py MINUTEN  -> oi/rs6.pt"""
import sys;sys.path.insert(0,'gpu');import torch,torch.nn.functional as F,numpy as np,cv2,os,time,io
from nets import RS,PN;from PIL import Image;torch.set_num_threads(2);D_='gpu/daten/';cl=dict(memory_format=torch.channels_last);amp=lambda:torch.autocast('cpu',torch.bfloat16)
if sys.argv[1]=='daten':
    from verlauf import flaechen;from licht_net import Licht256;from concurrent.futures import ThreadPoolExecutor as TP
    N=int(sys.argv[2]);R=np.random.default_rng(77);m=Licht256();m.load_state_dict({k:v.float() for k,v in torch.load('oi/licht256.pt',map_location='cpu',weights_only=False)['e'].items()});m.eval().to(**cl);Q=[(np.memmap(D_+n,np.uint8,'r'),np.load(D_+n+'.npy'),g) for n,g in(('gross.bin',.5),('neu512.bin',.34),('fuchsgross.bin',.16))];p=np.array([q[2] for q in Q])
    X=np.lib.format.open_memmap('oi/rs6_x.npy','w+',np.uint8,(N,256,256,3));Y=np.lib.format.open_memmap('oi/rs6_y.npy','w+',np.uint8,(N,512,512,3));t0=time.time();cv2.setNumThreads(1)
    def lade(_):
        while 1:
            b,o,_g=Q[int(R.choice(3,p=p))];i=int(R.integers(len(o)-1));a=cv2.imdecode(b[o[i]:o[i+1]],1)
            if a is None or min(a.shape[:2])<500:continue
            a=a[...,::-1];a=cv2.resize(a,(512,512),interpolation=cv2.INTER_AREA) if a.shape[:2]!=(512,512) else np.ascontiguousarray(a);k=cv2.resize(a,(256,256),interpolation=cv2.INTER_AREA)
            if np.abs(k[::4,::4,0].astype(int)-k[::4,::4,2]).mean()<2.5 or cv2.Laplacian(cv2.cvtColor(a,cv2.COLOR_RGB2GRAY),cv2.CV_32F).var()<25:continue
            f=flaechen(k,float(R.uniform(38,75)),int(R.integers(4,8)))[1];x=io.BytesIO();Image.fromarray(f).save(x,'WEBP',quality=int(R.integers(34,50)),method=1);return a,np.array(Image.open(x).convert('RGB')) if R.random()<.85 else k
    for j in range(0,N,8):
        q=[lade(0) for _ in range(min(8,N-j))];x=torch.from_numpy(np.stack([k for _,k in q])).permute(0,3,1,2).float().div(127.5).sub(1).contiguous(**cl)
        with torch.no_grad(),amp():y=m(x,torch.zeros(len(q)))
        X[j:j+len(q)]=((y.float().clamp(-1,1)+1)*127.5).round().byte().permute(0,2,3,1).numpy();Y[j:j+len(q)]=np.stack([a for a,_ in q])
        if j%400==0:print(j,round(time.time()-t0),flush=True)
    X.flush();Y.flush();print('FERTIG',round(time.time()-t0));sys.exit()
TOT=float(sys.argv[1]);R=np.random.default_rng(int(time.time()));X=np.load('oi/rs6_x.npy',mmap_mode='r');Y=np.load('oi/rs6_y.npy',mmap_mode='r');N=len(X);BS=16
from safetensors.torch import load_file;v=load_file('/home/claude/vgg/vgg16.safetensors');import torch.nn as nn
class VG(nn.Module):
    def __init__(s):super().__init__();s.k=[0,2,'M',5,7,'M',10,12,14];s.c=nn.ModuleDict({str(k):nn.Conv2d(v[f'features.{k}.weight'].shape[1],v[f'features.{k}.weight'].shape[0],3,padding=1) for k in s.k if k!='M'});[(s.c[k].weight.data.copy_(v[f'features.{k}.weight']),s.c[k].bias.data.copy_(v[f'features.{k}.bias'])) for k in s.c]
    def forward(s,x):
        x=((x+1)/2-torch.tensor([.485,.456,.406]).view(1,3,1,1))/torch.tensor([.229,.224,.225]).view(1,3,1,1);x=x.contiguous(**cl);o=[]
        for k in s.k:
            if k=='M':x=F.max_pool2d(x,2);continue
            x=s.c[str(k)](x);o.append(x) if k in(2,7,14) else None;x=F.relu(x)
        return o
V=VG().to(**cl);[p.requires_grad_(False) for p in V.parameters()];L4=lambda x:F.leaky_relu(x,.2)*1.38
class Geg(nn.Module):
    def __init__(s):
        super().__init__()
        for i,(p,q) in enumerate(((24,64),(256,128),(512,192),(192,192),(192,1))):c=nn.Conv2d(p,q,3,padding=1);nn.init.normal_(c.weight,std=(.3 if i==4 else 1)/(p*9)**.5);nn.init.zeros_(c.bias);setattr(s,'a'+str(i),c)
    def forward(s,y,c):
        f=[];x=L4(s.a0(F.pixel_unshuffle(torch.cat([y,c],1),2)));f.append(x);x=L4(s.a1(F.pixel_unshuffle(x,2)));f.append(x);x=L4(s.a2(F.pixel_unshuffle(x,2)));f.append(x);x=L4(s.a3(x));f.append(x);return s.a4(x).float(),f
m,d=RS().to(**cl),Geg().to(**cl);it=0
if os.path.exists('oi/rs6.pt'):q=torch.load('oi/rs6.pt',weights_only=False);m.load_state_dict(q['m']);d.load_state_dict(q['d']);it=q['it']
else:m.load_state_dict({k:x.float() for k,x in torch.load('gpu/stand/scharf.pt',map_location='cpu',weights_only=False)['r'].items()})
e={k:x.clone() for k,x in m.state_dict().items()};o=torch.optim.Adam(m.parameters(),3e-4,betas=(.8,.99));oD=torch.optim.Adam(d.parameters(),3e-4,betas=(.5,.99));t0=time.time();sp=F.softplus;S=np.zeros(4);n=0;le=t0
def einsetzen(x,y):      # x 256er Ausschnitt [B,3,72,72] mit Rand -> Netz-Eingaben fuer 128
    u=F.interpolate(x,scale_factor=2.,mode='bilinear',align_corners=False)[:,:,8:136,8:136];C=torch.zeros(len(x),8,32,32);C[:,:3]=F.avg_pool2d(x[:,:,4:68,4:68],2);C[:,5]=torch.randn(len(x),32,32);C[:,7]=1;return u,C
while (fr:=(time.time()-t0)/60/TOT)<1:
    I=R.integers(0,N,BS);a,b=np.empty((BS,72,72,3),np.uint8),np.empty((BS,128,128,3),np.uint8)
    for k,i in enumerate(I):
        y0,x0=R.integers(2,93,2)*2;a[k]=X[i,y0-4:y0+68,x0-4:x0+68];b[k]=Y[i,y0*2:y0*2+128,x0*2:x0*2+128]
        if R.random()<.5:a[k]=a[k,:,::-1].copy();b[k]=b[k,:,::-1].copy()
    T=lambda q:torch.from_numpy(q).permute(0,3,1,2).float().div(127.5).sub(1);u,C=einsetzen(T(a),0);y=T(b).contiguous(**cl);u=u.contiguous(**cl);lr=min(1,(n+1)/100)*(1 if fr<.55 else .05+.95*(1-(fr-.55)/.45));o.param_groups[0]['lr']=3e-4*lr;oD.param_groups[0]['lr']=3e-4*lr
    with amp():p=m(u,C)
    p=p.float();l1=(p-y).abs().mean();lt=(F.avg_pool2d(p,8)-F.avg_pool2d(y,8)).abs().mean()
    with amp():
        vp=V(p)
        with torch.no_grad():vy=V(y)
    vl=sum(w*(f.float()-g.float()).abs().mean() for f,g,w in zip(vp,vy,(.35,.35,.6)));k=min(1,max(0,(it-60)/400));[q.requires_grad_(False) for q in d.parameters()]
    with amp():of,ff=d(p,u)
    with torch.no_grad(),amp():_,fr_=d(y,u)
    ga=sp(-of).mean();fm=sum((f.float()-g.float()).abs().mean() for f,g in zip(ff,fr_))/4;L=l1+3*lt+.45*vl+k*(.16*ga+1.*fm);o.zero_grad();L.backward();torch.nn.utils.clip_grad_norm_(m.parameters(),1.);o.step();[q.requires_grad_(True) for q in d.parameters()]
    with amp():r,_=d(y,u);f,_=d(p.detach(),u)
    ld=(sp(-r).mean()+sp(f).mean());Ld=ld/2
    if it%16==0:yy=y[:3].detach().clone().requires_grad_(True);q,_=d(yy,u[:3]);g=torch.autograd.grad(q.sum((1,2,3)).sum(),yy,create_graph=True)[0];Ld=Ld+8*(g**2).sum((1,2,3)).mean()/1000
    oD.zero_grad();Ld.backward();torch.nn.utils.clip_grad_norm_(d.parameters(),2.);oD.step();it+=1;n+=1;z=min(.998,(5+n)/(15+n))
    with torch.no_grad():
        for k_,x in m.state_dict().items():e[k_].lerp_(x,1-z)
    S+=[float(l1),float(vl),float(ga),float(ld)]
    if n%200==0:print(it,np.round(S/200,3),round(200*BS/(time.time()-le),1),'/s',round((time.time()-t0)/60,1),'min',flush=True);S*=0;le=time.time();torch.save(dict(m=e,d=d.state_dict(),it=it),'oi/rs6.pt.t');os.replace('oi/rs6.pt.t','oi/rs6.pt')
torch.save(dict(m=e,d=d.state_dict(),it=it),'oi/rs6.pt');print('FERTIG',it)
