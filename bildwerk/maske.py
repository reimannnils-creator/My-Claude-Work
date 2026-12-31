import numpy as np,cv2,pickle,sys
cv2.setNumThreads(1);from joblib import Parallel,delayed
src=open('foxlat3.py').read();src=src[src.index('def L(s)'):src.index('CX=[')];D=pickle.load(open('data/fox3.pkl','rb'));NA=np.load('data/foxnah.npy')
from foxpose import P as PP,S as SS
exec(src)
def mk(a,p):
    a=cv2.resize(np.ascontiguousarray(a),(160,160),interpolation=cv2.INTER_AREA);b=a[...,::-1].copy();m=np.full((160,160),cv2.GC_PR_BGD,np.uint8);ys,xs=np.mgrid[:160,:160]
    if p==1:e=((xs-80)/58)**2+((ys-88)/62)**2;ker=((xs-80)/26)**2+((ys-88)/32)**2
    else:e=((xs-80)/70)**2+((ys-85)/56)**2;ker=((xs-80)/36)**2+((ys-85)/20)**2
    m[e<1]=cv2.GC_PR_FGD;m[ker<1]=cv2.GC_FGD;m[:4]=cv2.GC_BGD;m[4:24,:14]=cv2.GC_BGD;m[4:24,-14:]=cv2.GC_BGD
    if p==2:m[-6:]=cv2.GC_BGD
    bg,fg=np.zeros((1,65)),np.zeros((1,65))
    try:cv2.grabCut(b,m,None,bg,fg,5,cv2.GC_INIT_WITH_MASK)
    except cv2.error:return None
    k=((m==1)|(m==3)).astype(np.uint8);k=cv2.morphologyEx(k,cv2.MORPH_OPEN,np.ones((3,3),np.uint8));n,l,s,_=cv2.connectedComponentsWithStats(k)
    if n<2:return None
    j=1+np.argmax(s[1:,4]);k=(l==j).astype(np.uint8);k=cv2.morphologyEx(k,cv2.MORPH_CLOSE,np.ones((5,5),np.uint8));h=cv2.copyMakeBorder(1-k,1,1,1,1,cv2.BORDER_CONSTANT,value=1);n,l,s,_=cv2.connectedComponentsWithStats(h,connectivity=4);bgc=l[0,0];k=(l[1:-1,1:-1]!=bgc).astype(np.uint8)
    L=cv2.cvtColor(a,cv2.COLOR_RGB2LAB).astype(np.float32);kk=k>0;r=cv2.dilate(k,np.ones((9,9),np.uint8))-cv2.dilate(k,np.ones((3,3),np.uint8));ri=k-cv2.erode(k,np.ones((9,9),np.uint8))
    if r.sum()<50 or ri.sum()<50:return None
    g=cv2.Canny(cv2.GaussianBlur(b,(3,3),0),40,100)>0;ed=cv2.dilate(g.astype(np.uint8),np.ones((3,3),np.uint8));kon=cv2.morphologyEx(k,cv2.MORPH_GRADIENT,np.ones((3,3),np.uint8))>0;inn=kon.copy();inn[[0,1,-1,-2]]=0;inn[:,[0,1,-1,-2]]=0
    gu=dict(area=kk.mean(),far=float(np.linalg.norm(L[r>0].mean(0)-L[ri>0].mean(0))),kante=float(ed[inn].mean()) if inn.sum() else 0,rand=float(np.r_[k[0],k[:,0],k[:,-1]].mean()),voll=float(k.sum()/cv2.contourArea(cv2.convexHull(cv2.findContours(k,0,2)[0][0]))) if k.sum()>200 else 0)
    return k,gu
if __name__=='__main__':
    Q=[(E[i][0],E[i][1]) for i in range(len(E))];r=Parallel(2)(delayed(mk)(*q) for q in Q);pickle.dump(r,open('data/foxmask.pkl','wb'));G=[(i,x[1]) for i,x in enumerate(r) if x];print(len(Q),len(G))
    sc=lambda g:g['kante']*1.+min(g['far'],45)/45-2*g['rand']-(2 if not .14<g['area']<.7 else 0)
    o=sorted(G,key=lambda x:-sc(x[1]));print([round(sc(o[int(len(o)*q)][1]),2) for q in(0,.1,.25,.5,.75)])
    R=[]
    for a in range(0,min(2000,len(o)),100):
        i=o[a][0]
    pick=[o[int(k)][0] for k in np.linspace(0,1300,96)];z=[]
    for i in pick:
        a=cv2.resize(E[i][0],(160,160));k=r[i][0][...,None];z.append(np.where(k>0,a,np.uint8([255,0,255])))
    cv2.imwrite('/tmp/mk.png',np.vstack([np.hstack([cv2.resize(x,(110,110),interpolation=cv2.INTER_AREA) for x in z[j:j+16]]) for j in range(0,96,16)])[...,::-1])
