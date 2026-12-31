"""Diffusion auf der TPU (JAX). python3 haupt.py NAME STUNDEN [16|32]  - NAME haupt oder fuchs; 16 = 128er Bilder, 32 = 256er Bilder"""
import os,sys,time,math,pickle,json;import numpy as np,jax,jax.numpy as jnp
from jx import *
H=os.path.dirname(os.path.abspath(__file__));D_=os.environ.get('DATEN',H+'/daten/');AUS=os.environ.get('AUS',H+'/stand/');os.makedirs(AUS,exist_ok=True);TEST=int(os.environ.get('TEST','0'))
NAME,STD,R_=sys.argv[1],float(sys.argv[2]),int(sys.argv[3]) if len(sys.argv)>3 else 16;BS=int(os.environ.get('BS','1024' if R_==16 else '320'));K=5 if TEST else 100;cfgj=json.load(open(H+'/worte.json'));FM=cfgj['fm'];TIER=np.zeros(cfgj['V'],bool);TIER[cfgj['tier']]=True;TIER=jnp.asarray(TIER)
print(jax.devices(),jax.__version__,flush=True);t0=time.time()
def laden(name):
    p=AUS+name+'.npz' if os.path.exists(AUS+name+'.npz') else H+'/start_'+name+'.npz';q=np.load(p);cfg=json.loads(str(q['cfg']));return {k[2:]:jnp.asarray(q[k],jnp.float32) for k in q.files if k.startswith('m/')},{k[2:]:jnp.asarray(q[k],jnp.float32) for k in q.files if k.startswith('e/')},cfg,int(q['it']) if 'it' in q.files else 0
P,E,cfg,IT=laden(NAME)
def pos(q):         # Platznummern auf 16x16 Felder strecken
    n=R_*R_//4;v=q['ip']
    if v.shape[1]!=n:s=int(v.shape[1]**.5);q=dict(q,ip=jax.image.resize(v.reshape(1,s,s,-1),(1,R_//2,R_//2,v.shape[-1]),'bilinear').reshape(1,n,-1))
    return q
P,E=pos(P),pos(E);RP={k:jnp.asarray(v) for k,v in dict(a=np.random.randn(768,cfg['d'])/cfg['d']**.5,ab=np.zeros(768),b=np.random.randn(64,768)/768**.5,bb=np.zeros(64)).items()} if 'rp.a' not in P else {k:P.pop('rp.'+k) for k in('a','ab','b','bb')}
RP={k:v.astype(jnp.float32) for k,v in RP.items()};E={k:v for k,v in E.items() if not k.startswith('rp.')}
dd=np.load(D_+f'{NAME}{R_}.npz',mmap_mode='r') if os.path.exists(D_+f'{NAME}{R_}.npz') else None
lad=lambda n:np.load(D_+f'{NAME}{R_}_{n}.npy',mmap_mode='r')
Z=jnp.asarray(np.array(lad('z')));N=Z.shape[1];NV=Z.shape[0];T=jnp.asarray(np.array(lad('t')),jnp.int32);W=jnp.asarray(np.cumsum(np.array(lad('w'),np.float64)/np.sum(lad('w'))),jnp.float32);ME=jnp.asarray(np.array(lad('me')).reshape(-1,64,64)) if os.path.exists(D_+f'{NAME}{R_}_me.npy') else None;MI=jnp.asarray(np.array(lad('mi'))) if ME is not None else None
print('Daten',Z.shape,None if ME is None else ME.shape,round(time.time()-t0),'s',flush=True)
def worte(k,t,fest):
    k=jax.random.split(k,8);B=t.shape[0];u=lambda i,*s:jax.random.uniform(k[i],s);r=u(0,B,1);da=t>0;ar=jnp.arange(16)[None]
    if fest:keep=u(1,B,16)<.88;keep=keep.at[:,0].set(True);keep=jnp.where(r<.1,ar==0,keep);pos_=jnp.broadcast_to(ar.astype(jnp.float32),(B,16))
    else:
        keep=u(1,B,16)<jnp.maximum(u(2,B,1)**.7,.15);keep=keep|(TIER[t]&(u(3,B,16)<.85));keep=jnp.where(r<.7,keep,True)&~(r<.1);pos_=jnp.where(u(4,B,1)<.25,u(5,B,16)*16,ar.astype(jnp.float32))
    keep=keep&da;o=jnp.argsort(jnp.where(keep,pos_,99.),1);return jnp.take_along_axis(t*keep,o,1)
SCH=.3 if R_==16 else .7;FEST=NAME=='fuchs'
def verlust(par,k,fr):
    p,rp=par;k=jax.random.split(k,6);i=jnp.clip(jnp.searchsorted(W,jax.random.uniform(k[0],(BS,))),0,N-1);v=jax.random.randint(k[1],(BS,),0,NV);z=Z[v,i].astype(jnp.float32)/28.;w=worte(k[2],T[i],FEST);n=jax.random.normal(k[3],z.shape);t=jax.nn.sigmoid(jax.random.normal(k[4],(BS,))+SCH);q=t[:,None,None,None]
    o,h=diff(p,(1-q)*z+q*n,t,w,cfg);l=((o-(n-z))**2).mean();c=jnp.float32(0)
    if ME is not None:
        a=silu(h.astype(jnp.float32)@rp['a'].T+rp['ab'])@rp['b'].T+rp['bb'];s=int(a.shape[1]**.5)
        if s==16:a=a.reshape(BS,8,2,8,2,64).mean((2,4)).reshape(BS,64,64)
        m=ME[i];m=jnp.where((v%2==1)[:,None,None],m.reshape(BS,8,8,64)[:,:,::-1].reshape(BS,64,64),m).astype(jnp.float32);g=(a*m).sum(-1)/(jnp.linalg.norm(a,axis=-1)*jnp.linalg.norm(m,axis=-1)+1e-6);gut=(MI[i]&(v<2)).astype(jnp.float32);c=(g.mean(1)*gut).sum()/jnp.maximum(gut.sum(),1);l2=l+.5*(1-c)*jnp.where(fr<.7,1.,.4)
    else:l2=l
    return l2,(l,c)
MLR,ALR=float(os.environ.get('MLR','.014')),float(os.environ.get('ALR','8e-4'))
def adam(g,m,v,p,lr,s,b1=.9,b2=.98):m=b1*m+(1-b1)*g;v=b2*v+(1-b2)*g*g;return p-lr*(m/(1-b1**s))/(jnp.sqrt(v/(1-b2**s))+1e-8),m,v
def schritt(st,k):
    p,rp,e,m1,m2,s,fr0,dfr=st;s=s+1;fr=fr0+dfr*s;(_,(l,c)),g=jax.value_and_grad(verlust,has_aux=True)((p,rp),k,fr);g,gr=g;ad=[k_ for k_ in p if not ist_muon(k_,p[k_])];no=jnp.sqrt(sum((g[k_]**2).sum() for k_ in ad));cl=jnp.minimum(1.,1./(no+1e-6));no2=jnp.sqrt(sum((x**2).sum() for x in gr.values()));cr=jnp.minimum(1.,1./(no2+1e-6))
    lr=jnp.minimum(1.,s/300)*jnp.where(fr<.5,1.,.04+.96*.5*(1+jnp.cos(jnp.pi*(jnp.minimum(1.,fr)-.5)/.5)));P2,M1,M2={},{},{}
    for k_ in p:
        if ist_muon(k_,p[k_]):M1[k_]=.95*m1[k_]+g[k_];P2[k_]=p[k_]-MLR*lr*muon_u(M1[k_],g[k_]);M2[k_]=m2[k_]
        else:P2[k_],M1[k_],M2[k_]=adam(g[k_]*cl,m1[k_],m2[k_],p[k_],ALR*lr,s)
    P2['emb.weight']=P2['emb.weight'].at[0].set(0.);R2={}
    for k_ in rp:R2[k_],M1['rp.'+k_],M2['rp.'+k_]=adam(gr[k_]*cr,m1['rp.'+k_],m2['rp.'+k_],rp[k_],1e-3,s)
    d=jnp.minimum(.9998,(100+s)/(110+s));e={k_:e[k_]*d+P2[k_]*(1-d) for k_ in e};return (P2,R2,e,M1,M2,s,fr0,dfr),(l,c)
@jax.jit
def viele(st,k):return jax.lax.scan(schritt,st,jax.random.split(k,K))
null=lambda:{**{k:jnp.zeros_like(v) for k,v in P.items()},**{'rp.'+k:jnp.zeros_like(v) for k,v in RP.items()}}
ae=np.load(H+'/ae.npz');AP={k:jnp.asarray(ae[k],jnp.float32) for k in ae.files if k not in('MU','SD')};MU,SD=jnp.asarray(ae['MU']),jnp.asarray(ae['SD'])
@jax.jit
def malen(e,w,u,k,g):
    n=22;ts=np.linspace(1,0,n+1);ts=1.4*ts/(1+.4*ts) if R_==16 else 2.*ts/(1+ts);x=jax.random.normal(k,(w.shape[0],R_,R_,8));alt=None;dv=1.
    for i,(a,b) in enumerate(zip(ts[:-1],ts[1:])):
        o=diff(e,jnp.concatenate([x,x]),jnp.full((2*len(w),),float(a)),jnp.concatenate([w,u]),cfg,aux=False);c,q=jnp.split(o,2);y=q+(g if .06<a<.985 else 1.)*(c-q)
        if .05<a<.95:y=y+1.*(c-diff(e,x,jnp.full((len(w),),float(a)),w,cfg,aux=False,aus=cfg.get('aus',3)))
        d=float(b-a);x=x+d*(y+(0 if alt is None or i==n-1 else .5*d/dv*(y-alt)));alt=y;dv=d
    return x
dek=jax.jit(lambda z:ae_dec(AP,(z*SD+MU).astype(jnp.bfloat16)).astype(jnp.float32))
PR=cfgj['probe_'+NAME];PW=jnp.asarray([w[0] for w in PR]);PU=jnp.asarray([w[1] for w in PR])
def probe(e,nr):
    try:probe_(e,nr)
    except Exception as x:print('Probe:',repr(x)[:300],flush=True)
def probe_(e,nr):
    import cv2;z=malen(e,PW,PU,jax.random.PRNGKey(5),4. if FEST else 5.);b=np.concatenate([np.asarray(dek(z[i:i+8])) for i in range(0,len(z),8)]);b=((np.clip(b,-1,1)+1)*127.5).round().astype(np.uint8);cv2.imwrite(f'{AUS}{NAME}{R_}_{nr:03d}.jpg',np.vstack([np.hstack(list(b[i:i+8])) for i in range(0,len(b),8)])[...,::-1],[1,92])
def sichern(st):
    h=lambda q:{k:np.asarray(v).astype(np.float16) for k,v in q.items()};z={**{'m/'+k:v for k,v in h(st[0]).items()},**{'m/rp.'+k:v for k,v in h(st[1]).items()},**{'e/'+k:v for k,v in h(st[2]).items()}}
    if not all(np.isfinite(v).all() for v in z.values()):print('NICHT ENDLICH',flush=True);return False
    np.savez(AUS+NAME+'.t.npz',cfg=json.dumps(cfg),it=IT+int(st[5]),**z);os.replace(AUS+NAME+'.t.npz',AUS+NAME+'.npz');return True
st=(P,RP,E,null(),null(),jnp.int32(0),jnp.float32(0),jnp.float32(1e-9));key=jax.random.PRNGKey(int(time.time())%99999);t1=None;letzt=time.time();nr=0;L_=[]
if not TEST:probe(E,999)
while True:
    key,k=jax.random.split(key);a=time.time();st,(l,c)=viele(st,k);l=float(l.mean());c=float(c.mean());b=time.time();L_.append((l,c))
    if t1 is None:t1=b;print('uebersetzt',round(b-a),'s',flush=True);continue
    fr=(b-t1)/3600/STD;st=st[:6]+(jnp.float32(fr)-st[5]*jnp.float32((b-a)/K/3600/STD),jnp.float32((b-a)/K/3600/STD))
    if not math.isfinite(l):print('Verlust nicht endlich, Abbruch',flush=True);break
    if b-letzt>(20 if TEST else 420) or fr>=1:
        letzt=b;ok=sichern(st);probe(st[2],nr) if not TEST or fr>=1 else None;nr+=1;q=np.mean(L_[-40:],0);print(time.strftime('%H:%M:%S'),f'{NAME}{R_} {fr*100:.0f}% Schritt {IT+int(st[5])} Verlust {q[0]:.4f} Lehrer {q[1]:.3f} {BS*K/(b-a):.0f} Bilder/s',flush=True)
    if fr>=1:break
print('FERTIG',NAME,flush=True)
