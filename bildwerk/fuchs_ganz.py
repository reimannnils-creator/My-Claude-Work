# Ganze Fuchsfotos (Open Images, CC BY 2.0) quadratisch um den Fuchs zuschneiden -> oi/fuchs_ganz.pkl {Nr: (JPEG 512, Foto-Id, t)}
import sys,re,pickle,requests,cv2,numpy as np;from concurrent.futures import ThreadPoolExecutor as TP
s=requests.Session();s.mount('https://',requests.adapters.HTTPAdapter(pool_maxsize=16));R=pickle.load(open('oi/fuchs_roh.pkl','rb'));cv2.setNumThreads(1)
def g(i):
    r=R[i];b=r[2][1];im=cv2.imdecode(np.frombuffer(s.get(f'https://open-images-dataset.s3.amazonaws.com/train/{r[1]}.jpg',timeout=30).content,np.uint8),1);H,W=im.shape[:2];x0,x1,y0,y1=b[0]*W,b[1]*W,b[2]*H,b[3]*H;m=max(x1-x0,y1-y0);t=int(min(min(H,W),m*1.42));X=int(np.clip((x0+x1)/2-t/2,0,W-t));Y=int(np.clip((y0+y1)/2-t*.52,0,H-t));a=im[Y:Y+t,X:X+t];cut=max(0,(x1-x0)-t)/(x1-x0)
    return i,(cv2.imencode('.jpg',cv2.resize(a,(512,512),interpolation=cv2.INTER_AREA if t>512 else cv2.INTER_CUBIC),[1,93])[1].tobytes(),r[1],t,round(cut,2),((x0-X)/t,(x1-X)/t,(y0-Y)/t,(y1-Y)/t))
with TP(12) as e:G=dict(e.map(g,range(len(R))))
pickle.dump(G,open('oi/fuchs_ganz.pkl','wb'));I=[i for i in G if G[i][2]>=300 and G[i][3]<.12];print(len(G),len(I));S=112;W=16;Z=[]
for i in I:a=cv2.resize(cv2.imdecode(np.frombuffer(G[i][0],np.uint8),1),(S,S),interpolation=cv2.INTER_AREA);cv2.rectangle(a,(0,0),(25,12),(255,255,255),-1);cv2.putText(a,str(i),(1,10),0,.38,(0,0,255),1);Z.append(a)
while len(Z)%W:Z.append(Z[0]*0+255)
Z=[np.hstack(Z[i:i+W]) for i in range(0,len(Z),W)]
for p in range(0,len(Z),13):cv2.imwrite(f'/tmp/fg_{p//13}.jpg',np.vstack(Z[p:p+13]),[1,86])
print(len(range(0,len(Z),13)))
