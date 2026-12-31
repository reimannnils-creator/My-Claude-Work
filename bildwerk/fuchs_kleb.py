# Evara Fuchs: Farbflaechen eines echten Fuchses (CC0) auf Farbflaechen einer echten Landschaft setzen; Fell, Blick, Ort und Wetter waehlbar
import sys;sys.path.insert(0,'gpu');import pickle,numpy as np,cv2,io;from PIL import Image;from segpy import seg;from verlauf import flaechen;import foxgpu as X_;from voc import *
OK=dict(pf=[0,1,2,3,4,5,7,8,9,10,11,12,14,15,16,17],pl=[18,20,21,23,24,26,27],pr=[29,30,31,32,33],sl=[35,36,37,38,39,40,42,47,48],sr=[50,51,52,53,54,55,57,58,60,61,62,63,66,67,68,69],sf=[72,73,74,75,77])
def packe():            # -> oi/fuchsvorl.pkl: (Art, Blick, Fell, RGBA-WEBP 256)
    E=pickle.load(open('oi/fuchswahl.pkl','rb'));N=[]
    for q,L in OK.items():
        for i in L:
            a,v,im,m,f,_=E[i];g=np.where(m[...,None]>0,im,cv2.inpaint(im,(1-cv2.erode(m,np.ones((3,3),np.uint8))),3,cv2.INPAINT_TELEA) if 0 else im);fl=flaechen(np.ascontiguousarray(g),58.,5)[1];al=cv2.GaussianBlur(cv2.erode(m,np.ones((3,3),np.uint8)).astype(np.float32),(0,0),.9);x=io.BytesIO();Image.fromarray(np.dstack([fl,(al*255).round().astype(np.uint8)])).save(x,'WEBP',quality=45,method=6,alpha_quality=70);N.append((q[0],q[1],f,x.getvalue()))
    pickle.dump(N,open('oi/fuchsvorl.pkl','wb'));print(len(N),sum(len(q[3]) for q in N)/1e3,'KB');return N
def kleben(q,bg,fell,R,G=256):      # q=(art,blick,fell,webp), bg 256er Farbflaechen
    im=np.array(Image.open(io.BytesIO(q[3])).convert('RGBA'));a,al=im[...,:3].copy(),im[...,3].astype(np.float32)/255
    if fell and fell!=q[2]:a=X_.faerben(a,(al>.4).astype(np.uint8),fell,R)
    ys,xs=np.where(al>.3);y0,y1,x0,x1=ys.min(),ys.max()+1,xs.min(),xs.max()+1;p=q[0]=='p';li,re=al[:,:3].mean()>.05,al[:,-3:].mean()>.05
    b=bg.astype(np.float32)
    if p:b=cv2.GaussianBlur(b,(0,0),R.uniform(2.,4.5));sc=R.uniform(.92,1.08)*min(1.25,G*.86/(y1-y0))
    else:b=cv2.GaussianBlur(b,(0,0),.8);sc=R.uniform(.62,.82)*G/max(x1-x0,(y1-y0)*1.05)
    if li or re:sc=max(sc,1.)
    w,h=int((x1-x0)*sc),int((y1-y0)*sc);fa=cv2.resize(a[y0:y1,x0:x1],(w,h),interpolation=cv2.INTER_AREA if sc<1 else cv2.INTER_LINEAR).astype(np.float32);fm=cv2.resize(al[y0:y1,x0:x1],(w,h),interpolation=cv2.INTER_AREA if sc<1 else cv2.INTER_LINEAR)
    X=0 if li else G-w if re else int(np.clip(R.normal((G-w)/2,G*.05),-w*.05,G-w*.95));Y=G-h if p else int(np.clip(R.uniform(.84,.94)*G-h,4,G-h))
    um=b[max(0,Y):].reshape(-1,3).mean(0);gl=um.mean();f=fa*(1+(np.clip((gl/118)**.55,.42,1.22)-1)*.8);f=f*(1+(um/max(1,gl)-1)*.26)
    if not p:s=np.zeros((G,G),np.float32);cv2.ellipse(s,(int(X+w/2),int(Y+h-3)),(int(w*.42),max(3,int(h*.05))),0,0,360,1,-1);b=b*(1-.45*cv2.GaussianBlur(s,(0,0),5))[...,None]
    xa,xb,ya,yb=max(0,X),min(G,X+w),max(0,Y),min(G,Y+h);k=fm[ya-Y:yb-Y,xa-X:xb-X,None]
    if not p:k=k*np.clip((h-np.arange(ya-Y,yb-Y))/7.,.25,1)[:,None,None]     # Pfoten sinken leicht in den Boden
    b[ya:yb,xa:xb]=b[ya:yb,xa:xb]*(1-k)+f[ya-Y:yb-Y,xa-X:xb-X]*k;return np.clip(b,0,255).astype(np.uint8)
if __name__=='__main__':packe()
