"""Licht-Netz (Farbflaechen -> Foto) mit Texturen weitertrainieren, fuer die CPU gebaut. python3 licht_tex.py STUNDEN   Paare: texpaare.py (tpx mit Texturen, tpf Farbflaechen, tpk Foto), mal_z/mal_e (gemalt -> Foto). Stand: oi/licht_tex.pt"""
import os,sys,time;H='/home/claude/own';sys.path[:0]=[H,H+'/gpu'];import numpy as np,torch,torch.nn as nn,torch.nn.functional as F,cv2;from licht_net import Licht256;from nets import AE;from safetensors.torch import load_file
torch.set_num_threads(2);cv2.setNumThreads(1);D_=H+'/gpu/daten/';STD=float(sys.argv[1]);BS=int(os.environ.get('BS','8'));S=128;dev='cpu';cl=dict(memory_format=torch.channels_last);amp=lambda:torch.autocast('cpu',torch.bfloat16);L4=lambda x:F.leaky_relu(x,.2)*1.38;ST=H+'/oi/licht_tex.pt';START=H+'/oi/licht256.pt'
MW,SW=torch.tensor([.485,.456,.406]),torch.tensor([.229,.224,.225]);v=load_file('/home/claude/vgg/vgg16.safetensors')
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
class V(nn.Module):
    def __init__(s):super().__init__();s.k=[0,2,'M',5,7,'M',10,12,14,'M',17,19,21];s.c=nn.ModuleDict({str(k):nn.Conv2d(v[f'features.{k}.weight'].shape[1],v[f'features.{k}.weight'].shape[0],3,padding=1) for k in s.k if k!='M'});[(s.c[k].weight.data.copy_(v[f'features.{k}.weight']),s.c[k].bias.data.copy_(v[f'features.{k}.bias'])) for k in s.c]
    def forward(s,x):
        x=((x+1)/2-MW.view(1,3,1,1))/SW.view(1,3,1,1);x=x.contiguous(**cl);o=[]
        for k in s.k:
            if k=='M':x=F.max_pool2d(x,2);continue
            x=s.c[str(k)](x);o.append(x) if k in(2,7,14,21) else None;x=F.relu(x)
        return o

VG=V().to(**cl);[p.requires_grad_(False) for p in VG.parameters()]
B={c:(np.memmap(D_+c+'.bin',np.uint8,'r'),np.load(D_+c+'.bin.npy')) for c in('tpx','tpf','tpk','mal_e','mal_z')};bild=lambda c,i:cv2.imdecode(B[c][0][B[c][1][i]:B[c][1][i+1]],1)[...,::-1];n1=len(B['tpk'][1])-1;n2=len(B['mal_z'][1])-1;R=np.random.default_rng(int(time.time()));PR=np.random.default_rng(1).permutation(n1)[:12];TR=np.setdiff1d(np.arange(n1),PR);print(n1,'Paare mit Texturen,',n2,'gemalte',flush=True)
def satz():
    A=np.empty((BS,S,S,3),np.float32);Y=A.copy();T=np.zeros(BS,np.float32)
    for k in range(0,BS,2):
        if R.random()<.18:a=bild('mal_e',i:=int(R.integers(n2))).astype(np.float32);y=bild('mal_z',i);T[k:k+2]=1
        else:
            i=int(TR[R.integers(len(TR))]);f=bild('tpf',i).astype(np.float32);y=bild('tpk',i);a=f
            if R.random()<.8:a=f+R.uniform(.3,1.15)*(bild('tpx',i).astype(np.float32)-f)
        if R.random()<.5:a,y=a[:,::-1],y[:,::-1]
        if T[k]==0 and R.random()<.5:q=R.uniform(.8,1.);w=int(256*q)//2*2;X,Z=R.integers(0,257-w,2);a,y=[cv2.resize(np.ascontiguousarray(u[Z:Z+w,X:X+w]),(256,256),interpolation=cv2.INTER_LINEAR if n==0 else cv2.INTER_CUBIC) for n,u in enumerate((a,y))]
        for d in(0,1):X,Z=[int(np.clip(R.integers(-20,149),0,128)) for _ in 'xy'];A[k+d]=a[Z:Z+S,X:X+S];Y[k+d]=y[Z:Z+S,X:X+S]
    t=lambda q:(torch.from_numpy(q).permute(0,3,1,2)/127.5-1).contiguous(**cl);return t(A),t(Y),torch.from_numpy(T)
q=torch.load(ST if os.path.exists(ST) else START,map_location='cpu',weights_only=False);g,d=Licht256(),Geg();g.load_state_dict({k:x.float() for k,x in q['g'].items()});d.load_state_dict({k:x.float() for k,x in q['d'].items()});g.to(**cl);d.to(**cl);e={k:x.float().clone() for k,x in q['e'].items()};it=q['it'];og=torch.optim.Adam(g.parameters(),2e-4,betas=(.8,.99));od=torch.optim.Adam(d.parameters(),2e-4,betas=(.5,.99));gs,ds,vs=(torch.compile(g),torch.compile(d),VG) if os.environ.get('KOMP') else (g,d,VG)
def sichern(nr):
    h=lambda q:{k:x.half() for k,x in q.items()};torch.save(dict(g=h(g.state_dict()),e=h(e),d=h(d.state_dict()),it=it),ST+'.t');os.replace(ST+'.t',ST);m=Licht256();m.load_state_dict(e);m.eval().to(**cl);O=[]
    with torch.no_grad(),amp():
        for i in PR[:8]:x=torch.from_numpy(bild('tpx',i).copy()).permute(2,0,1)[None].float()/127.5-1;y=m(x.contiguous(**cl),torch.zeros(1),torch.randn(1,1,256,256,generator=torch.Generator().manual_seed(3))).float().clamp(-1,1);O.append(np.vstack([bild('tpx',i),((y[0]+1)*127.5).round().byte().permute(1,2,0).numpy(),bild('tpk',i)]))
    cv2.imwrite(H+f'/oi/lt_{nr:03d}.jpg',np.hstack(O)[...,::-1],[1,92])
sp=F.softplus;n=0;M=[];t0=time.time();le=t0;nr=1
if not os.environ.get('PROBE'):sichern(0)
while (fr:=(time.time()-t0)/3600/STD)<1:
    a,y,t=satz();a=(a+.015*torch.rand(BS,1,1,1)*torch.randn_like(a)).contiguous(**cl);lr=2e-4*min(1,(n+1)/100)*(1 if fr<.5 else .05+.95*(1-(fr-.5)/.5));og.param_groups[0]['lr']=lr;od.param_groups[0]['lr']=lr;it+=1;n+=1
    with amp():p=gs(a,t,torch.randn(BS,1,S,S));vp=vs(p)
    with torch.no_grad(),amp():vy=vs(y)
    p=p.float();vl=sum(k*(b.float()-r.float()).abs().mean() for b,r,k in zip(vp,vy,(.25,.25,.5,1.)));l1=(p-y).abs().mean();lt=(F.avg_pool2d(p,8)-F.avg_pool2d(y,8)).abs().mean();[k.requires_grad_(False) for k in d.parameters()]
    with amp():of,ff=ds(p,a)
    with torch.no_grad(),amp():_,fr_=ds(y,a)
    adv=sum(sp(-o).mean() for o in of)/2;fm=sum((b.float()-r.float()).abs().mean() for b,r in zip(ff,fr_))/len(ff);w=min(1,n/150);L=l1+3*lt+.55*vl+w*(.25*adv+1.2*fm);og.zero_grad();L.backward();nn.utils.clip_grad_norm_(g.parameters(),2.);og.step();[k.requires_grad_(True) for k in d.parameters()]
    with amp():a_,_=ds(y,a);b_,_=ds(p.detach(),a)
    ld=(sum(sp(-o).mean() for o in a_)+sum(sp(o).mean() for o in b_))/2;Ld=ld
    if it%16==0:yy=y[:2].detach().clone().requires_grad_(True);o,_=d(yy,a[:2]);gy=torch.autograd.grad(sum(k.sum((1,2,3)).sum() for k in o),yy,create_graph=True)[0];Ld=Ld+8*(gy**2).sum((1,2,3)).mean()/1000
    od.zero_grad();Ld.backward();nn.utils.clip_grad_norm_(d.parameters(),2.);od.step()
    with torch.no_grad():ks=list(e);ms=g.state_dict();torch._foreach_lerp_([e[k] for k in ks],[ms[k] for k in ks],1-min(.998,(5+n)/(15+n)))
    M.append([x.item() for x in(l1,vl,adv,ld)])
    if time.time()-le>int(os.environ.get('TAKT','900')) or os.environ.get('PROBE') and n%5==0:
        print(time.strftime('%H:%M:%S'),f'{fr*100:.0f}% Schritt {it}',np.round(np.mean(M,0),3),f'{len(M)*BS/(time.time()-le):.1f}/s',flush=True);M=[]
        if not os.environ.get('PROBE'):sichern(nr);nr+=1
        elif n>=20:break
        le=time.time()
if not os.environ.get('PROBE'):sichern(nr);print('FERTIG',it,flush=True)
