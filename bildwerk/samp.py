"""Malverfahren vergleichen. python3 samp.py NETZ SCHLECHT"""
import sys;NE,BAD=sys.argv[1:3];SA=int(sys.argv[3]) if len(sys.argv)>3 else 51;sys.argv=['x',str(SA)];src=open('/home/claude/own/blatt6.py').read();src=src[:src.index('hn,fn=netz4(')];exec(src)
sys.path.insert(0,'/home/claude/own/gpu');import nets,schnell;schnell.an(nets)
def lad(p,k='ema'):q=torch.load(p,map_location='cpu',weights_only=False);m=nets.Diff(**q['cfg']);m.load_state_dict({a:v.float() for a,v in q[k].items()});return m.eval()
@torch.no_grad()
def maler(m,W,seed,g=7.,gw=1.5,aus=3,n=24,lo=.06,hi=.985,bad=None,sh=1.4,rs=0.):
    w=torch.tensor(np.array(W));u=torch.zeros_like(w);x=torch.randn(len(w),8,16,16,generator=torch.Generator().manual_seed(seed));ts=np.linspace(1,0,n+1);ts=sh*ts/(1+(sh-1)*ts);alt=None;dv=1
    for k,(a,b) in enumerate(zip(ts[:-1],ts[1:])):
        A=torch.full((len(w),),float(a));m.aus=-1;c=m(x,A,w).float();y=c
        if lo<a<hi:
            q=m(x,A,u).float();y=q+g*(c-q)
            if rs:e=x+0;p=c.std((1,2,3),keepdim=True)/y.std((1,2,3),keepdim=True);y=y*(rs*p+1-rs)
        if .05<a<.95 and gw:
            if bad is not None:s=bad(x,A,w).float()
            else:m.aus=aus;s=m(x,A,w).float();m.aus=-1
            y=y+gw*(c-s)
        d=float(b-a);x=x+d*(y+(0 if alt is None or k==n-1 else .5*d/dv*(y-alt)));alt=y;dv=d
    return x
if __name__=='__main__':
    m=lad(NE);bad=lad(BAD) if BAD!='-' else None;PW=[pad(w) for w in WE];O=[]
    for nm,kw in (('jetzt',{}),('Bereich',dict(hi=.88,lo=.2)),('g4',dict(g=4.)),('g4 rs',dict(g=7.,rs=.7)),('auto',dict(g=4.,gw=2.,bad=bad))):
        if nm=='auto' and bad is None:continue
        x=Tn(dec(maler(m,PW,SA,**kw)));x=u8(licht(hoch2(r0,x),1));O.append(np.hstack(list(x)));print(nm,flush=True)
    cv2.imwrite('/tmp/v.jpg',np.vstack(O)[...,::-1],[1,90])
