# Handverlesene CC0-Fuechse freistellen: Feld-Pruefer (DINO) gibt Vorschlag, GrabCut zieht die Kante
from fuchs_hoch import *
por,ste=pickle.load(open('/tmp/ps.pkl','rb')) if not __import__('os').path.exists('oi/fuchs_ps.pkl') else pickle.load(open('oi/fuchs_ps.pkl','rb'));pickle.dump((por,ste),open('oi/fuchs_ps.pkl','wb'));R=pickle.load(open('oi/fuchs384.pkl','rb'));L=torch.nn.Linear(384,1);L.load_state_dict(torch.load('oi/fuchsfeld.pt'))
# (Bild, Blick, Ausschnitt x0 y0 Kante in Anteilen)
P_='4l 6f:.1,0,.8 11f:.25,0,.75 13f:.3,.25,.7 16f 18f 20f:.15,.2,.75 21f:.15,.1,.75 23f:.25,0,.75 27f:.1,0,.85 29f 30r 36f:.05,.2,.8 38r 41l 43f:.05,.05,.8 44l:.1,0,.7 58f:.05,0,.8 66l:0,0,.7 72r 73f:.25,.1,.65 85l 102r:.1,0,.9 103f 92f 35l:.0,.0,.85 40f:.35,0,.65 45r:.3,.15,.65 17f:0,0,.6 14f:.15,0,.7 2f:.2,.1,.6 128f 131f:.1,.0,.8 34f:.15,0,.7'.split()
S_='13f:.05,0,.75 29l:.15,0,.8 57f:.2,.05,.7 40l:0,0,.6 47r:.35,.25,.6 101r:.35,.2,.6 102f:0,.1,.65 100f:.25,0,.6 90r:.4,.15,.55 75r:.15,.15,.75 97l:0,.05,.6 83r:.35,0,.6 165l:0,.1,.7 125f:0,.0,.75 21f:.15,.15,.6 28l:.0,.0,.65 5r:.4,.05,.6 6r:.4,.1,.6'.split()
G_='1l 2r 3r 4f 5r 6r 7r 10r 12r 13f 14r 15l 16l 20l 21f 22r 24l 25r 27r 28l 29f 30l 33r 34f 36l 38f 40l 41l 42r 43r 44r 47r 48r 49r 50f 51r 53f 55r 57f 58l 59r 61r 66r 69r 70r 71l 78l 80r 82r 83r 84l 85l 86r 88r 90r 91l 92r 97l 99r 100f 101r 102l 105l 110r 111r 113r 114r 115l 116r 122l 123l 124f 125l 129l 131r 132f 140l 144l 146r 152r 153r 156l 163l 164l 167f 169l'.split()
def teil(s):
    a,*b=s.split(':');return int(a[:-1]),a[-1],[float(x) for x in b[0].split(',')] if b else [0,0,1]
J=[('p',por[i],v,b) for i,v,b in map(teil,P_)]+[('p',ste[i],v,b) for i,v,b in map(teil,S_)]+[('s',ste[i],v,b) for i,v,b in map(teil,G_)]
def feld(a):
    p,_=mk([cv2.resize(a,(448,448),interpolation=cv2.INTER_CUBIC)],0);q=torch.sigmoid(L(p*19.6)[...,0]).reshape(32,32).numpy();return cv2.GaussianBlur(cv2.resize(q,(256,256),interpolation=cv2.INTER_CUBIC),(0,0),3)
def schnitt(a,g,it=5):
    try:cv2.grabCut(a[...,::-1].copy(),g,None,np.zeros((1,65)),np.zeros((1,65)),it,cv2.GC_INIT_WITH_MASK)
    except cv2.error:pass
    return ((g==1)|(g==3)).astype(np.uint8)
def maske(a,art_,q,v):
    if v==0:g=np.where(q>.85,1,np.where(q>.5,3,np.where(q>.18,2,0))).astype(np.uint8);m=schnitt(a,g)
    else:                 # weiter Rand darf dazukommen (Ohren, Beine), sicher ist nur der weite Hintergrund
        k0=(q>.5).astype(np.uint8);w=cv2.dilate(k0,np.ones((31,31),np.uint8));h=cv2.erode(k0,np.ones((9,9),np.uint8));g=np.where((q>.8)&(h>0),1,np.where(k0>0,3,np.where(w>0,2,0))).astype(np.uint8);m=schnitt(a,g,8)
    n,lb,st,_=cv2.connectedComponentsWithStats(m,connectivity=4)
    if n<2:return m
    m=(lb==1+int(st[1:,4].argmax())).astype(np.uint8);m=cv2.medianBlur(m,5);gr=300 if art_=='p' else 25;r=cv2.copyMakeBorder(1-m,1,1,1,1,cv2.BORDER_CONSTANT,value=1);cv2.floodFill(r,None,(0,0),2);n,lb,st,_=cv2.connectedComponentsWithStats((r[1:-1,1:-1]==1).astype(np.uint8))
    for k in range(1,n):
        if st[k,4]<gr:m[lb==k]=1
    if art_=='s':m=cv2.morphologyEx(m,cv2.MORPH_OPEN,np.ones((3,3),np.uint8))
    return m
if __name__=='__main__':
    O=[];B=[]
    for k,(art_,i,v,b) in enumerate(J):
        a=cv2.imdecode(np.frombuffer(R[i][3],np.uint8),1)[...,::-1];x,y,s=[int(q*384) for q in b];s=min(s,384-x,384-y);a=cv2.resize(np.ascontiguousarray(a[y:y+s,x:x+s]),(256,256),interpolation=cv2.INTER_AREA if s>=256 else cv2.INTER_CUBIC);q=feld(a);mm=[maske(a,art_,q,0),maske(a,art_,q,1)];O.append((art_,int(i),v,a,mm,R[i][0]));B.append(np.vstack([cv2.resize(np.where(m[...,None]>0,a,np.uint8([[(40,200,60)]])),(128,128),interpolation=cv2.INTER_AREA) for m in mm]));cv2.putText(B[-1],f'{k}{v}',(2,124),0,.45,(255,0,0),1)
    pickle.dump(O,open('oi/fuchsteile.pkl','wb'));N=15
    while len(B)%N:B.append(np.zeros((256,128,3),np.uint8))
    for s in(0,1):cv2.imwrite(f'/tmp/ft{s}.jpg',np.vstack([np.hstack(B[k:k+N]) for k in range(s*75,min(len(B),s*75+75),N)])[...,::-1],[1,88]);print(len(O))
