# Dieselben Netze in JAX (fuer TPU, GPU oder Prozessor). Gewichte heissen wie in PyTorch, damit sie hin und her wandern koennen.
import jax,jax.numpy as jnp,numpy as np,math
from jax import lax
DN=('NHWC','OIHW','NHWC')
def conv(p,k,x,s=1,pad=1):
    return lax.conv_general_dilated(x,p[k+'.weight'].astype(x.dtype),(s,s),[(pad,pad)]*2,dimension_numbers=DN)+p[k+'.bias'].astype(x.dtype)
def lin(p,k,x):return x@p[k+'.weight'].astype(x.dtype).T+p[k+'.bias'].astype(x.dtype)
def unsh(x,r=2):
    B,H,W,C=x.shape;return x.reshape(B,H//r,r,W//r,r,C).transpose(0,1,3,5,2,4).reshape(B,H//r,W//r,C*r*r)
def shuf(x,r=2):
    B,H,W,C=x.shape;c=C//(r*r);return x.reshape(B,H,W,c,r,r).transpose(0,1,4,2,5,3).reshape(B,H*r,W*r,c)
def rn(x):return x*lax.rsqrt(jnp.mean(x.astype(jnp.float32)**2,-1,keepdims=True)+1e-4).astype(x.dtype)
silu=jax.nn.silu
def cb(p,k,x,c):
    a,b=jnp.split(lin(p,k+'.t',c)[:,None,None,:],2,-1);return x+conv(p,k+'.b',silu(conv(p,k+'.a',silu(rn(x)*(1+a)+b))))
def blk(p,k,x,c,h,dt):
    B,N,D=x.shape;a=(p[k+'.ad'].astype(dt)+c);a=[a[:,i][:,None] for i in range(6)]
    q,kk,v=jnp.split(lin(p,k+'.qkv',rn(x).astype(dt)*(1+a[1])+a[0]).reshape(B,N,3*h,D//h).transpose(0,2,1,3),3,1)
    nz=lambda z:z*lax.rsqrt((z.astype(jnp.float32)**2).sum(-1,keepdims=True)+1e-6).astype(dt)
    w=jax.nn.softmax((nz(q)*10@nz(kk).swapaxes(-1,-2)).astype(jnp.float32),-1).astype(dt);y=(w@v).transpose(0,2,1,3).reshape(B,N,D)
    x=x+(a[2]*lin(p,k+'.o',y)).astype(x.dtype);z=rn(x).astype(dt)*(1+a[4])+a[3];f,g=jnp.split(lin(p,k+'.fg',z),2,-1);return x+(a[5]*lin(p,k+'.p',silu(f)*g)).astype(x.dtype)
def diff(p,x,t,w,cfg,dt=jnp.bfloat16,aus=-1,aux=True,remat=False):       # x: B,H,W,8 (NHWC)  t: B  w: B,16
    L,d,h=cfg['L'],cfg['d'],cfg['h'];f=jnp.exp(-math.log(10000)*jnp.arange(128)/128);a=t[:,None]*1000*f[None]
    e=p['emb.weight'][w];m=(w>0).astype(jnp.float32)[...,None];pool=(e*m).sum(1)/jnp.maximum(m.sum(1),1)
    c=silu(lin(p,'te.2',silu(lin(p,'te.0',jnp.concatenate([jnp.cos(a),jnp.sin(a)],1).astype(dt))))+lin(p,'pt',pool.astype(dt)));M=lin(p,'mod',c).reshape(-1,6,d)
    x=conv(p,'i',x.astype(dt));x=cb(p,'e1',x,c);u=cb(p,'e2',x,c);B,H,W,C=u.shape;n=H*W//4
    y=jnp.concatenate([lin(p,'dn',unsh(u).reshape(B,n,4*C))+p['ip'].astype(dt),(e+p['tp']).astype(dt)],1).astype(jnp.float32);S=[];mh=None
    bl=(lambda i,y:jax.checkpoint(lambda y:blk(p,f'b.{i}',y,M,h,dt))(y)) if remat else (lambda i,y:blk(p,f'b.{i}',y,M,h,dt))
    for i in range(L):
        if i>=L-L//2:y=lin(p,f'sk.{i-(L-L//2)}',jnp.concatenate([y,S.pop()],-1))
        if i!=aus:y=bl(i,y)
        if i==2:mh=y[:,:n]
        if i<L//2:S.append(y)
    y=lin(p,'up',rn(y[:,:n]).astype(dt)).reshape(B,H//2,W//2,4*C)
    x=conv(p,'mg',jnp.concatenate([shuf(y),u],-1),pad=0);x=cb(p,'d2',cb(p,'d1',x,c),c);r=x*lax.rsqrt(jnp.mean(x.astype(jnp.float32)**2,-1,keepdims=True)+1e-4).astype(dt)*p['no.g'].astype(dt);x=conv(p,'o',silu(r)).astype(jnp.float32)
    return (x,mh) if aux else x
def rb(p,k,x):return x+conv(p,k+'.b',silu(conv(p,k+'.a',silu(rn(x)*p[k+'.n.g'].astype(x.dtype)))))
def ae_enc(p,x,k='enc'):       # -1..1 NHWC -> latent (roh)
    y=conv(p,k+'.1',unsh(x));y=rb(p,k+'.2',y);y=conv(p,k+'.3.1',unsh(y),pad=0);y=rb(p,k+'.4',y);y=conv(p,k+'.5.1',unsh(y),pad=0);y=rb(p,k+'.7',rb(p,k+'.6',y));y=rn(y)*p[k+'.8.g'].astype(y.dtype);return conv(p,k+'.10',silu(y),pad=0)
def ae_dec(p,z,k='dec'):
    y=conv(p,k+'.0',z)
    for i in(1,2,3):y=rb(p,f'{k}.{i}',y)
    y=shuf(conv(p,k+'.4.0',y,pad=0))
    for i in(5,6,7):y=rb(p,f'{k}.{i}',y)
    y=shuf(conv(p,k+'.8.0',y,pad=0));y=rb(p,k+'.10',rb(p,k+'.9',y));y=rn(y)*p[k+'.11.g'].astype(y.dtype);return shuf(conv(p,k+'.13',silu(y)))
# --- Optimierer ---
def ist_muon(k,v):return v.ndim==2 and k.startswith(('b.','sk.','dn','up.','pt')) and not k.endswith('ad')
def muon_u(m,G,mom=.95):
    u=(G+mom*m).reshape(m.shape[0],-1);T=u.shape[0]>u.shape[1];u=u.T if T else u;u=u/(jnp.linalg.norm(u)+1e-7)
    for _ in range(5):A=u@u.T;u=3.4445*u+(-4.775*A+2.0315*A@A)@u
    u=u.T if T else u;return u.reshape(m.shape)*max(1,m.shape[0]/m.shape[1])**.5
