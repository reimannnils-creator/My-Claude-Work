# neue Tierfotos in das Trainingsformat bringen: bilder2.bin (160er JPEG) + tok2.pkl; grosse Fassungen an gross.bin anhaengen
import pickle,glob,numpy as np,cv2,sys
sys.path.insert(0,'gpu');from voc import I,V,ANI;from foxlat_tk import tk
from collections import Counter
B=[];T=[];G=[];GT=[]
for f in sorted(glob.glob('inat3/*.pkl')+glob.glob('inat3b/*.pkl')):
    k=f.split('_')[1][:-4];w=[I[k]]
    for i,b,g in pickle.load(open(f,'rb')):
        a=cv2.imdecode(np.frombuffer(b,np.uint8),1)[...,::-1];t=w+[q for q in tk(a) if q not in w];B.append(b);T.append(t)
        if g and len(g)<130000:G.append(g);GT.append(t)
o=np.cumsum([0]+[len(b) for b in B]);open('gpu/daten/bilder2.bin','wb').write(b''.join(B));np.save('gpu/daten/bilder2.bin.npy',o);pickle.dump(T,open('gpu/daten/tok2.pkl','wb'));print(len(B),o[-1]/1e6,'MB',Counter(V[t[0]] for t in T).most_common())
import os
if not os.path.exists('gpu/daten/gross_alt.npy'):
    r=np.random.default_rng(0).permutation(len(G))[:3500];q=np.load('gpu/daten/gross.bin.npy');os.rename('gpu/daten/gross.bin.npy','gpu/daten/gross_alt.npy')
    with open('gpu/daten/gross.bin','ab') as h:
        assert h.tell()==q[-1]
        for i in r:h.write(G[i])
    np.save('gpu/daten/gross.bin.npy',np.concatenate([q,q[-1]+np.cumsum([len(G[i]) for i in r])]));A=pickle.load(open('gpu/daten/grosstok.pkl','rb'));pickle.dump(list(A)+[GT[i] for i in r],open('gpu/daten/grosstok.pkl','wb'));print('gross',len(A)+len(r),os.path.getsize('gpu/daten/gross.bin')/1e6)
z=np.random.default_rng(2).choice(len(B),60,replace=False);cv2.imwrite('/tmp/i3.jpg',np.vstack([np.hstack([cv2.resize(cv2.imdecode(np.frombuffer(B[i],np.uint8),1),(110,110)) for i in z[j:j+15]]) for j in range(0,60,15)]))
