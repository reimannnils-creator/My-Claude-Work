import sys;from sample import *
pad=lambda t:(t+[0]*16)[:16]
@torch.no_grad()
def lauf(m,L,U,n=26,g=3.,seed=0,sh=1.4,w=None,gw=0.,resc=0.,lo=.05,hi=.985,heun=False):
    """m: Modell, w: schwache Vorversion. v = v_u + g(v_c-v_u) + gw(v_c-w_c)"""
    B=len(L);W=torch.tensor(L);U=torch.tensor(U);x=torch.randn(B,8,16,16,generator=torch.Generator().manual_seed(seed));T=torch.linspace(1,0,n+1);T=sh*T/(1+(sh-1)*T)
    def v_(x,ti):
        gg=g if lo<ti<hi else 1.;ga=gw if lo<ti<hi else 0.;k=2 if gg!=1 else 1
        with torch.autocast('cpu',torch.bfloat16):
            o=m(torch.cat([x]*k),torch.full((k*B,),ti),torch.cat([W,U])[:k*B]).float()
            q=w(x,torch.full((B,),ti),W).float() if ga and w is not None else None
        c=o[:B];v=c if k==1 else o[B:]+gg*(c-o[B:])
        if q is not None:v=v+ga*(c-q)
        if resc and k==2:
            x0c=x-ti*c;x0=x-ti*v;s=x0c.std((1,2,3),keepdim=True)/x0.std((1,2,3),keepdim=True);x0=x0*(resc*s+1-resc);v=(x-x0)/ti
        return v
    alt=None
    for i in range(n):
        a,b=float(T[i]),float(T[i+1]);v=v_(x,a)
        if heun and b>0: x1=x+(b-a)*v;x=x+(b-a)*.5*(v+v_(x1,b))
        elif alt is not None and heun is None: r=(b-a)/(a-alt[1]);x=x+(b-a)*(v+.5*r*(v-alt[0]))
        else:x=x+(b-a)*v
        alt=(v,a)
    return x
if __name__=='__main__':
    m,_=load('/tmp/diff.pt');w,_=load('diff_6000.pt');f,_=load('/tmp/fox.pt');fw,_=load('fox_v1.pt')
    P=['mountain lake reflection blue sky','sunset ocean orange cloud','waterfall rock moss green forest','tropical beach palm turquoise water','forest fog tree','horse green field','mountain snow peak cloud']
    K=[('portrait fuchszwei','green grass'),('portrait fuchszwei','snow white'),('portrait fuchsdrei','autumn brown'),('standing fuchsdrei','green grass'),('standing fuchszwei','snow white')]
    L=[enc(p) for p in P];Lf=[pad([I['fuchszahl']]+[I[q] for q in (z+' '+p).split()]) for z,p in K];O=[]
    for kw in (dict(g=3.5),dict(g=3.5,resc=.7),dict(g=2.,gw=1.5),dict(g=2.5,gw=2.5,resc=.5),dict(g=3.5,resc=.7,heun=None)):
        a=dec(lauf(m,L,[enc('')]*7,seed=5,**({**kw,'w':w} if 'gw' in kw else kw)));b=dec(lauf(f,Lf,[pad([I['fuchszahl']])]*5,seed=6,**({**kw,'g':max(1.5,kw['g']-1),'w':fw} if 'gw' in kw else {**kw,'g':kw['g']-1})));O.append(np.hstack(list(a)+list(b)))
    cv2.imwrite('/tmp/fu.png',np.vstack(O)[...,::-1])
