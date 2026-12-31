# Auswahl der Fuchs-Teile; bei stehenden Fuechsen den Boden zwischen den Beinen entfernen
import sys;sys.path.insert(0,'gpu');import pickle,numpy as np,cv2;import foxgpu as X_
O=pickle.load(open('oi/fuchsteile.pkl','rb'))
P_='3:1f 5:1f 8:1f 9:1f 10:1f 11:1f 12:1f 15:1f 20:1f 28:0f 29:1f 30:1f 31:1f 32:1f 33:1f 40:1f 41:1f 39:1f 0:1l 14:1l 16:1l 18:1l 21:1l 35:1l 37:1l 25:1l 46:1l 49:0l 13:1r 19:0r 22:1r 38:1r 45:1r 50:1r 43:1r'.split()
S_='52:1l 75:0l 76:0l 79:0l 91:1l 109:1l 102:1l 113:1l 119:1l 121:0l 128:0l 137:0l 97:0l 78:1l 103:0l 53:0r 56:0r 58:0r 60:0r 62:0r 67:0r 69:0r 74:1r 85:0r 87:0r 89:1r 92:0r 96:0r 101:1r 104:0r 105:0r 106:1r 110:0r 112:1r 115:0r 118:0r 131:1r 55:0f 77:0f 88:0f 111:1f 123:0f 127:1f'.split()
def beine(a,m):
    ys,xs=np.where(m>0);y0,y1=ys.min(),ys.max()+1;h=y1-y0;L=cv2.cvtColor(a,cv2.COLOR_RGB2LAB).astype(np.float32);ob=(m>0);ob[y0+int(h*.5):]=0
    ring=(cv2.dilate(m,np.ones((25,25),np.uint8))>0)&(m==0);ring[:y0+int(h*.35)]=0
    def gmm(p,k):
        p=p.astype(np.float32);c=cv2.kmeans(p,k,None,(3,20,.5),3,cv2.KMEANS_PP_CENTERS)[2];return c
    if ring.sum()<200:return m
    cb=gmm(L[ring],5);un=np.zeros_like(ob);un[y0+int(h*.5):]=1;un=un&(m>0);cf=gmm(L[ob],5);w=np.float32([.7,1,1])
    dun=(L[...,0]<62)   # dunkle Laeufe zaehlen immer zum Fuchs
    db=np.min([(((L-c)*w)**2).sum(-1) for c in cb],0);df=np.min([(((L-c)*w)**2).sum(-1) for c in cf],0);weg=un&(db<df*.8)&~dun;weg=cv2.morphologyEx(weg.astype(np.uint8),cv2.MORPH_OPEN,np.ones((3,3),np.uint8));r=m.copy();r[weg>0]=0;r=cv2.medianBlur(r,3);n,lb,st,_=cv2.connectedComponentsWithStats(r,connectivity=8)
    return (lb==1+int(st[1:,4].argmax())).astype(np.uint8) if n>1 else m
if __name__=='__main__':
    E=[];B=[]
    for art_,L in(('p',P_),('s',S_)):
        for s in L:
            k,r=s.split(':');o=O[int(k)];a,m=o[3],o[4][int(r[0])].copy();v=r[1]
            if art_=='s':m=beine(a,m)
            else:       # Portraet laeuft unten aus dem Bild
                ys=np.where(m.any(1))[0];y1=ys.max()+1
                if y1<250:n_=min(256,y1);a=cv2.resize(a[:n_,(256-n_)//2:(256-n_)//2+n_],(256,256),interpolation=cv2.INTER_CUBIC);m=cv2.resize(m[:n_,(256-n_)//2:(256-n_)//2+n_],(256,256),interpolation=cv2.INTER_NEAREST)
            E.append((art_,v,a,m,X_.art(a,m),o[5]));z=cv2.resize(np.where(m[...,None]>0,a,np.uint8([[(40,200,60)]])),(160,160),interpolation=cv2.INTER_AREA);cv2.putText(z,f'{len(E)-1}{v} {E[-1][4]}',(2,155),0,.45,(255,0,0),1);B.append(z)
    pickle.dump(E,open('oi/fuchswahl.pkl','wb'));N=12
    while len(B)%N:B.append(np.zeros((160,160,3),np.uint8))
    cv2.imwrite('/tmp/fw.jpg',np.vstack([np.hstack(B[k:k+N]) for k in range(0,len(B),N)])[...,::-1],[1,90]);print(len(E))
