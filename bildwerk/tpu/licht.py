"""Licht-Netz: macht aus Farbflaechen (oder aus einem gemalten 256er Bild) ein scharfes 512er Foto. Gegnerisch trainiert. python3 licht.py STUNDEN"""
import os,sys,time,math,json,threading,queue;import numpy as np
H=os.path.dirname(os.path.abspath(__file__));D_=os.environ.get('DATEN',H+'/daten/');AUS=os.environ.get('AUS',H+'/stand/');TEST=int(os.environ.get('TEST','0'));BS=int(os.environ.get('BS','32'))
C0,C1,C2,C3,CH=96,160,256,320,64
def werker(name,n,seed,frei,voll,PK):      # eigener Prozess: Foto lesen, Farbflaechen bilden, Ausschnitt waehlen
    import cv2,io;from PIL import Image;from multiprocessing import shared_memory as sm;sys.path.insert(0,H);from segpy import seg
    cv2.setNumThreads(1);R=np.random.default_rng(seed);ho=sm.SharedMemory(name=name);G=128*128*3+256*256*3+4;B=np.ndarray((n,G),np.uint8,ho.buf);DD=[]
    for p,g in PK:o=np.load(D_+p+'.npy');DD.append((np.memmap(D_+p,np.uint8,'r'),o,g))
    pg=np.array([d[2] for d in DD],float);pg/=pg.sum()
    while True:
        s=frei.get();b,o,_=DD[int(R.choice(len(DD),p=pg))];i=int(R.integers(len(o)-1));a=cv2.imdecode(b[o[i]:o[i+1]],1)
        if a is None:frei.put(s);continue
        a=a[...,::-1]
        if a.shape[0]!=512:a=cv2.resize(a,(512,512),interpolation=cv2.INTER_AREA)
        if R.random()<.5:a=a[:,::-1]
        a=np.ascontiguousarray(a);typ=0 if R.random()<.68 else 1;k=cv2.resize(a,(256,256),interpolation=cv2.INTER_AREA)
        if typ==0:
            f=seg(k,float(R.uniform(65,150)),int(R.integers(5,12)))[2]
            if R.random()<.8:x=io.BytesIO();Image.fromarray(f).save(x,'WEBP',quality=int(R.integers(34,62)),method=2);f=np.array(Image.open(x).convert('RGB'))
            if R.random()<.45:      # Vorlage wird in der App oft etwas vergroessert
                q=R.uniform(.72,1.);w=int(256*q)//2*2;X,Y=[int(R.integers(0,257-w)) for _ in 'xy'];f=cv2.resize(f[Y:Y+w,X:X+w],(256,256),interpolation=cv2.INTER_LINEAR);a=cv2.resize(a[2*Y:2*Y+2*w,2*X:2*X+2*w],(512,512),interpolation=cv2.INTER_CUBIC)
        else:f=k
        X,Y=[int(R.integers(0,129)) for _ in 'xy'];v=B[s];v[:49152]=f[Y:Y+128,X:X+128].reshape(-1);v[49152:49152+196608]=a[2*Y:2*Y+256,2*X:2*X+256].reshape(-1);v[-4]=typ;voll.put(s)
if __name__=='__main__':
    import multiprocessing as mp;from multiprocessing import shared_memory as sm;mp.set_start_method('spawn')
    PK=[(p,g) for p,g in json.load(open(H+'/licht_daten.json')) if os.path.exists(D_+p)];n=BS*24;G=128*128*3+256*256*3+4;ho=sm.SharedMemory(create=True,size=n*G);B=np.ndarray((n,G),np.uint8,ho.buf);frei,voll=mp.Queue(),mp.Queue();[frei.put(i) for i in range(n)];NW=int(os.environ.get('NW',max(2,(os.cpu_count() or 4)-3)));ps=[mp.Process(target=werker,args=(ho.name,n,int(time.time())%9999*100+i,frei,voll,PK),daemon=True) for i in range(NW)];[p.start() for p in ps];print('Werker',NW,PK,flush=True)
    import jax,jax.numpy as jnp;from jx import *;from functools import partial;STD=float(sys.argv[1]);print(jax.devices(),flush=True);os.makedirs(AUS,exist_ok=True)
    bf=jnp.bfloat16;R0=np.random.default_rng(3);P={}
    def neu(k,o,i,s=3,g=1.):P[k+'.weight']=np.float32(R0.standard_normal((o,i,s,s))*g/(i*s*s)**.5);P[k+'.bias']=np.zeros(o,np.float32)
    def nrb(k,c):P[k+'.n.g']=np.ones(c,np.float32);neu(k+'.a',c,c);neu(k+'.b',c,c,3,.05)
    neu('i',C0,20)
    for k,c,m in(('e0',C0,2),('e1',C1,2),('e2',C2,3),('m',C3,4),('d2',C2,3),('d1',C1,3),('d0',C0,3),('h',CH,2)):[nrb(f'{k}.{j}',c) for j in range(m)]
    for k,a,b in(('n1',4*C0,C1),('n2',4*C1,C2),('n3',4*C2,C3),('u2',C3,4*C2),('u1',C2,4*C1),('u0',C1,4*C0),('uh',C0,4*CH)):neu(k,b,a,1)
    for k,c in(('s2',C2),('s1',C1),('s0',C0)):neu(k,c,2*c,1)
    P['no.g']=np.ones(CH,np.float32);neu('o',12,CH,3,.05)
    def licht(p,x,t,r):        # x: B,H,W,3 (256er Raster)  t: Art 0 Flaechen, 1 gemalt   r: Zufall B,H,W,1
        B_,H_,W_,_=x.shape;y=jnp.concatenate([x,jnp.broadcast_to(t[:,None,None,None],(B_,H_,W_,1)).astype(x.dtype),r],-1).astype(bf);y=conv(p,'i',unsh(y));S=[]
        bl=lambda k,m,y:__import__('functools').reduce(lambda a,j:rb(p,f'{k}.{j}',a),range(m),y)
        y=bl('e0',2,y);S.append(y);y=conv(p,'n1',unsh(y),pad=0);y=bl('e1',2,y);S.append(y);y=conv(p,'n2',unsh(y),pad=0);y=bl('e2',3,y);S.append(y);y=conv(p,'n3',unsh(y),pad=0);y=bl('m',4,y)
        for u,s,k,m in(('u2','s2','d2',3),('u1','s1','d1',3),('u0','s0','d0',3)):y=shuf(conv(p,u,y,pad=0));y=conv(p,s,jnp.concatenate([y,S.pop()],-1),pad=0);y=bl(k,m,y)
        y=shuf(conv(p,'uh',y,pad=0));y=bl('h',2,y);y=rn(y)*p['no.g'].astype(bf);d=shuf(conv(p,'o',silu(y))).astype(jnp.float32);return jax.image.resize(x,(B_,2*H_,2*W_,3),'bilinear')+d
    # Gegner: zwei Stufen, sieht Bild und Eingabe
    R0=np.random.default_rng(4);G_P=P;P={}
    for s in 'ab':
        neu(s+'0',64,24,3);neu(s+'1',128,256,3);neu(s+'2',256,512,3);neu(s+'3',256,256,3);neu(s+'4',1,256,3,.3)
    D_P=P;P=None;lr_=lambda x:jnp.where(x>0,x,.2*x)*1.38
    def gegner(d,y,c):
        o=[];f=[]
        for s in 'ab':
            x=unsh(jnp.concatenate([y,c],-1).astype(bf));x=lr_(conv(d,s+'0',x));f.append(x);x=lr_(conv(d,s+'1',unsh(x)));f.append(x);x=lr_(conv(d,s+'2',unsh(x)));f.append(x);x=lr_(conv(d,s+'3',x));f.append(x);o.append(conv(d,s+'4',x).astype(jnp.float32));pool=lambda a:a.reshape(a.shape[0],a.shape[1]//2,2,a.shape[2]//2,2,3).mean((2,4));y,c=pool(y),pool(c)
        return o,f
    vg=np.load(H+'/vgg.npz');VG={k:jnp.asarray(vg[k],bf) for k in vg.files};ML=jnp.asarray([.485,.456,.406]);SL=jnp.asarray([.229,.224,.225])
    def vgg(x):        # Lehrer nur beim Training
        x=(((x+1)/2-ML)/SL).astype(bf);o=[]
        for i,k in enumerate(('0','2','M','5','7','M','10','12','14','M','17','19','21')):
            if k=='M':x=jax.lax.reduce_window(x,-jnp.inf,jax.lax.max,(1,2,2,1),(1,2,2,1),'VALID');continue
            x=conv(VG,k,x)
            if k in('2','7','14','21'):o.append(x)
            x=jax.nn.relu(x)
        return o
    ae=np.load(H+'/ae.npz');AP={k:jnp.asarray(ae[k],jnp.float32) for k in ae.files if k not in('MU','SD')};SD=jnp.asarray(ae['SD'])
    tw=lambda f:jax.tree_util.tree_map(jnp.asarray,f);p4=lambda a:a.reshape(a.shape[0],a.shape[1]//8,8,a.shape[2]//8,8,3).mean((2,4));sp=jax.nn.softplus
    GPT=AUS+'licht.npz';IT=0
    if os.path.exists(GPT) or os.path.exists(H+'/start_licht.npz'):
        q=np.load(GPT if os.path.exists(GPT) else H+'/start_licht.npz');G_P={k[2:]:np.float32(q[k]) for k in q.files if k.startswith('m/')};E_P={k[2:]:np.float32(q[k]) for k in q.files if k.startswith('e/')};D_P={k[2:]:np.float32(q[k]) for k in q.files if k.startswith('d/')};IT=int(q['it'])
    else:E_P=G_P
    st=dict(g=tw(G_P),e=tw(E_P),d=tw(D_P));nl=lambda q:jax.tree_util.tree_map(jnp.zeros_like,q);st.update(mg=nl(st['g']),vg=nl(st['g']),md=nl(st['d']),vd=nl(st['d']),s=jnp.int32(IT));tm=jax.tree_util.tree_map
    def eingabe(a,t,k):
        x=a.astype(jnp.float32)/127.5-1;k1,k2,k3=jax.random.split(k,3);z=ae_enc(AP,x.astype(bf)).astype(jnp.float32);z=z+SD*.28*jax.random.uniform(k1,(len(x),1,1,1))*jax.random.normal(k2,z.shape);r=jnp.clip(ae_dec(AP,z.astype(bf)).astype(jnp.float32),-1,1);x=jnp.where(t[:,None,None,None]>0,r,x);return jax.lax.stop_gradient(x+.02*jax.random.normal(k3,x.shape)*jax.random.uniform(k1,(len(x),1,1,1)))
    @partial(jax.jit,static_argnums=5)
    def schritt(st,a,y,t,k,r1):
        k=jax.random.split(k,3);x=eingabe(a,t,k[0]);y=y.astype(jnp.float32)/127.5-1;rz=jax.random.normal(k[1],x.shape[:3]+(1,));c=jax.image.resize(x,y.shape,'bilinear');s=st['s']+1;w=jnp.clip((s-1500)/2000,0,1);lr=jnp.minimum(1.,s/500)*st['lr']
        def LG(g):
            p=licht(g,x,t,rz);v=0.
            for a_,b_,q in zip(vgg(p),VY,(.25,.25,.5,1.)):v=v+q*jnp.abs(a_.astype(jnp.float32)-b_).mean()
            of,ff=gegner(st['d'],p,c);adv=sum(sp(-o).mean() for o in of)/2;fm=sum(jnp.abs(a_.astype(jnp.float32)-b_.astype(jnp.float32)).mean() for a_,b_ in zip(ff,FR))/len(ff);l1=jnp.abs(p-y).mean();lt=jnp.abs(p4(p)-p4(y)).mean();return l1*1.+3*lt+.55*v+w*(.22*adv+1.2*fm),(l1,v,adv,p)
        VY=[jax.lax.stop_gradient(q.astype(jnp.float32)) for q in vgg(y)];_,FR=gegner(st['d'],y,c)
        (_,(l1,v,adv,p)),gg=jax.value_and_grad(LG,has_aux=True)(st['g']);pf=jax.lax.stop_gradient(p)
        def LD(d):
            a_,_=gegner(d,y,c);b_,_=gegner(d,pf,c);l=sum(sp(-q).mean()+sp(q).mean() for q in a_[:0])+sum(sp(-q).mean() for q in a_)/2+sum(sp(q).mean() for q in b_)/2
            if r1:n4=max(2,len(y)//4);gy=jax.grad(lambda z:sum(q.sum((1,2,3)).sum() for q in gegner(d,z,c[:n4])[0]))(y[:n4]);l=l+16*.5*1.*(gy**2).sum((1,2,3)).mean()/1000.
            return l
        ld,gd=jax.value_and_grad(LD)(st['d'])
        def adam(q,g,m,u,lr,b1):
            no=jnp.sqrt(sum((z**2).sum() for z in jax.tree_util.tree_leaves(g)));cl=jnp.minimum(1.,2./(no+1e-6));g=tm(lambda z:jnp.nan_to_num(z)*cl,g);m=tm(lambda a,b:b1*a+(1-b1)*b,m,g);u=tm(lambda a,b:.99*a+.01*b*b,u,g);s_=s-st['s0'];return tm(lambda q,a,b:q-lr*(a/(1-b1**s_))/(jnp.sqrt(b/(1-.99**s_))+1e-8),q,m,u),m,u
        g,mg,vg_=adam(st['g'],gg,st['mg'],st['vg'],3e-4*lr,.5);d,md,vd=adam(st['d'],gd,st['md'],st['vd'],3e-4*lr*jnp.where(s>800,1.,0.),0.5);b=jnp.minimum(.999,(10+s)/(20+s));e=tm(lambda a,c_:a*b+c_*(1-b),st['e'],g);return dict(st,g=g,d=d,e=e,mg=mg,vg=vg_,md=md,vd=vd,s=s),jnp.stack([l1,v,adv,ld])
    st['s0']=jnp.int32(IT);st['lr']=jnp.float32(1.);key=jax.random.PRNGKey(int(time.time())%9999);LQ=queue.Queue(6)
    def holer():
        while True:
            s=[voll.get() for _ in range(BS)];q=B[s];[frei.put(i) for i in s];LQ.put((q[:,:49152].reshape(BS,128,128,3).copy(),q[:,49152:-4].reshape(BS,256,256,3).copy(),q[:,-4].astype(np.float32)))
    threading.Thread(target=holer,daemon=True).start();import cv2
    PF=np.load(H+'/licht_probe.npz');mal=jax.jit(lambda e,x,t,k:licht(e,x,t,jax.random.normal(k,x.shape[:3]+(1,))))
    def probe(nr):
        O=[]
        for i in range(0,len(PF['x']),4):O.append(np.asarray(mal(st['e'],jnp.asarray(PF['x'][i:i+4].astype(np.float32)/127.5-1),jnp.asarray(PF['t'][i:i+4],jnp.float32),jax.random.PRNGKey(1))))
        o=((np.clip(np.concatenate(O),-1,1)+1)*127.5).round().astype(np.uint8);cv2.imwrite(f'{AUS}licht_{nr:03d}.jpg',np.vstack([np.hstack(list(o[i:i+6])) for i in range(0,len(o)//6*6,6)])[...,::-1],[1,90])
    def sichern():
        z={f'{a}/{k}':np.asarray(v).astype(np.float16) for a,q in(('m','g'),('e','e'),('d','d')) for k,v in st[q].items()}
        if not all(np.isfinite(v).all() for v in z.values()):print('NICHT ENDLICH',flush=True);return
        np.savez(AUS+'licht.t.npz',it=int(st['s']),**z);os.replace(AUS+'licht.t.npz',GPT)
    t1=None;letzt=time.time();nr=0;L=[];n_=0;tl=time.time()
    while True:
        a,y,t=LQ.get();key,k=jax.random.split(key);st,l=schritt(st,a,y,t,k,n_%16==0);n_+=1;L.append(l)
        if n_==20:np.asarray(l);t1=time.time();print('uebersetzt',round(t1-letzt),'s',flush=True)
        if t1 is None:continue
        if n_%50==0:
            fr=(time.time()-t1)/3600/STD;st['lr']=jnp.float32(1. if fr<.6 else .05+.95*(1-min(1,(fr-.6)/.4)))
            if time.time()-letzt>(60 if TEST else 420) or fr>=1:
                q=np.mean([np.asarray(z) for z in L[-300:]],0);print(time.strftime('%H:%M:%S'),f'licht {fr*100:.0f}% Schritt {int(st["s"])} L1 {q[0]:.4f} VGG {q[1]:.3f} G {q[2]:.3f} D {q[3]:.3f} {len(L)*BS/(time.time()-tl):.0f} Bilder/s',flush=True);L=[];tl=letzt=time.time();sichern();probe(nr);nr+=1
            if fr>=1:break
    print('FERTIG licht',flush=True);[p.terminate() for p in ps];os._exit(0)
