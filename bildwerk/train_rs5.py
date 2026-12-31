import torch,torch.nn.functional as F,numpy as np,cv2,sys,os
from uhr import time
from nets import *
torch.set_num_threads(2);TOT=float(sys.argv[1]);R=np.random.default_rng(int(time.time()));H=np.load('data/hi512.npy',mmap_mode='r');FH=np.load('data/foxhi.npy',mmap_mode='r');NH=5500;NF=len(FH);BS=12
def quelle(i):return H[i] if i<NH else FH[i-NH]
if not os.path.exists('data/ae256.npy'):
    A=AE();A.load_state_dict(torch.load('ae.pt')['m']);A.eval().to(memory_format=torch.channels_last);O=np.lib.format.open_memmap('data/ae256_t.npy','w+',np.uint8,(NH+NF,256,256,3));SD=torch.from_numpy(np.load('data/lstat.npy')[1]).float()[None,:,None,None]
    for j in range(0,NH+NF,8):
        x=torch.from_numpy(np.stack([cv2.resize(quelle(i),(256,256),interpolation=cv2.INTER_AREA) for i in range(j,min(NH+NF,j+8))])).permute(0,3,1,2).float()/127.5-1
        with torch.no_grad(),torch.autocast('cpu',torch.bfloat16):z=A.enc(x).float();z=z+SD*torch.rand(len(z),1,1,1)*.25*torch.randn_like(z);y=A.dec(z).float()
        O[j:j+len(x)]=((y.clamp(-1,1)+1)*127.5).byte().permute(0,2,3,1).numpy()
        if j%1600==0:print('Vorlage',j,flush=True)
    O.flush();os.replace('data/ae256_t.npy','data/ae256.npy')
Q=np.load('data/ae256.npy',mmap_mode='r')
def batch():
    X=np.empty((BS,3,128,128),np.float32);Y=X.copy();C=np.zeros((BS,8,32,32),np.float32)
    for k in range(BS):
        i=R.integers(0,NH) if R.random()<.82 else NH+R.integers(0,NF);y0,x0=R.integers(0,97,2)*2;y=quelle(i)[y0*2:y0*2+128,x0*2:x0*2+128] if 1 else 0;a=cv2.copyMakeBorder(Q[i][max(0,y0-4):y0+68,max(0,x0-4):x0+68],4 if y0<4 else 0,4 if y0>188 else 0,4 if x0<4 else 0,4 if x0>188 else 0,cv2.BORDER_REPLICATE)
        dy=4 if y0>=4 else 4;x=cv2.resize(a,(a.shape[1]*2,a.shape[0]*2),interpolation=cv2.INTER_LINEAR)[8:136,8:136];c=cv2.resize(Q[i][y0:y0+64,x0:x0+64],(32,32),interpolation=cv2.INTER_AREA)
        if R.random()<.5:x,y,c=x[:,::-1],y[:,::-1],c[:,::-1]
        X[k]=(x/127.5-1).transpose(2,0,1);Y[k]=(y/127.5-1).transpose(2,0,1);C[k,:3]=(c/127.5-1).transpose(2,0,1);C[k,5]=R.standard_normal((32,32));C[k,7]=1
    return [torch.from_numpy(a).contiguous(memory_format=torch.channels_last) for a in(X,Y,C)]
m=RS().to(memory_format=torch.channels_last);D=PatchD(6,48).to(memory_format=torch.channels_last);el=0.;it=0
if os.path.exists('rs5.pt'):q=torch.load('rs5.pt');m.load_state_dict(q['m']);D.load_state_dict(q['D']);el,it=q['el'],q['it'];print('weiter',el)
else:m.load_state_dict(torch.load('rs_alt.pt')['m'])
o=torch.optim.AdamW(m.parameters(),4e-4,betas=(.8,.99));oD=torch.optim.AdamW(D.parameters(),4e-4,betas=(.5,.99));ema={k:v.clone() for k,v in m.state_dict().items()}
CM=torch.tensor([[.3,.59,.11],[.5,-.5,0],[-.25,-.25,.5]])
def struktur(p,y):
    p,y=[torch.einsum('ij,bjhw->bihw',CM,a) for a in(p,y)];l=0
    for k,(w,g) in enumerate(((1.,8),(.7,4),(.4,4))):
        P=[]
        for a in(p,y):
            u=F.pixel_unshuffle(a,2).view(a.shape[0],3,4,a.shape[2]//2,-1);A,B_,C_,D_=u.unbind(2);P.append(torch.stack([A+B_-C_-D_,A-B_+C_-D_,A-B_-C_+D_],2).flatten(1,2)*.5)
        e=[F.avg_pool2d((a*a+1e-5).sqrt(),g,g//2) for a in P];l=l+w*((e[0]-e[1]).abs().mean()+.025*(e[0].log()-e[1].log()).abs().mean());p,y=F.avg_pool2d(p,2),F.avg_pool2d(y,2)
    return l
grad=lambda a:(a[...,1:]-a[...,:-1],a[...,1:,:]-a[...,:-1,:]);t0=time.time()-el*60;t1=time.time();S=np.zeros(5)
while (fr:=(time.time()-t0)/60/TOT)<1:
    lr=min(1,(it+1)/200)*(1 if fr<.5 else .05+.95*(1-(fr-.5)/.5));o.param_groups[0]['lr']=4e-4*lr;oD.param_groups[0]['lr']=4e-4*lr;x,y,c=batch()
    with torch.autocast('cpu',torch.bfloat16):p=m(x,c)
    p=p.float();l1=(p-y).abs().mean();l2=(F.avg_pool2d(p,2)-F.avg_pool2d(y,2)).abs().mean();lg=sum((u-v).abs().mean() for u,v in zip(grad(p),grad(y)));st=struktur(p,y);BX=F.interpolate(F.avg_pool2d(x,2),scale_factor=2.,mode='bilinear');J=lambda a:torch.cat([a,BX],1)
    with torch.autocast('cpu',torch.bfloat16):dr,_=D(J(y));df,_=D(J(p.detach()))
    ld=F.softplus(-dr.float()).mean()+F.softplus(df.float()).mean();oD.zero_grad();ld.backward();oD.step()
    with torch.autocast('cpu',torch.bfloat16):df,ff=D(J(p))
    with torch.no_grad(),torch.autocast('cpu',torch.bfloat16):_,fr_=D(J(y))
    la=F.softplus(-df.float()).mean();fm=sum((u.float()-v.float()).abs().mean() for u,v in zip(ff,fr_));k=min(1,it/600);loss=.25*l1+1.5*l2+.3*lg+3.*st+k*(.05*la+.7*fm)
    o.zero_grad();loss.backward();torch.nn.utils.clip_grad_norm_(m.parameters(),1.);o.step();it+=1;d=min(.999,(1+it)/(10+it))
    with torch.no_grad():
        for k_,v in m.state_dict().items():ema[k_].lerp_(v,1-d)
    S+=[l1.item(),st.item(),ld.item(),la.item(),fm.item()]
    if it%200==0:print(it,np.round(S/200,3),round(200*BS/(time.time()-t1)),'img/s',round((time.time()-t0)/60),'min',flush=True);S*=0;t1=time.time();torch.save(dict(m=ema,D=D.state_dict(),el=(time.time()-t0)/60,it=it),'rs5.pt.t');os.replace('rs5.pt.t','rs5.pt')
torch.save(dict(m=ema,D=D.state_dict(),el=TOT,it=it),'rs5.pt')
