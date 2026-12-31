# Fehlende Landschafts- und Stadtvorlagen nachlegen: beste Treffer des eigenen Pruefers im ganzen Fotobestand
import sys;sys.argv=['x','1'];from urteil import *;from vorlagen import flach,packen,wer,Q as QQ,T as TT_
torch.set_grad_enabled(False);U=torch.load('urteil.pt',weights_only=False)['h'];X=torch.from_numpy(np.load('/tmp/uX.npy',mmap_mode='r')[:,U['b']].astype(np.float32));ix=np.load('/tmp/uix.npy');S=(((X-U['m'])/U['s'])@U['W'].T+U['B']).numpy();wp={w:a for a,w in enumerate(U['w'])}
L=pickle.load(open('oi/vorlagen_s.pkl','rb'));da={q[4] for q in L};AUS=set(int(x) for x in open('oi/aus_ids.txt').read().split());NT=(set(ANI)|set(OBJ))-{I['animal']}
WO='bridge forest waterfall village street road river skyline city tree livingroom kitchen harbor church castle lake sea ocean island cliff canyon volcano glacier snow night star sunrise field meadow hill rock cave jungle swamp train station tower temple ruin palm garden park room bedroom bathroom office shop market tunnel highway windmill barn boat ship statue fountain cloud storm rainbow autumn fog'.split()
neu=[];B_=[]
for w in WO:
    k=I.get(w);
    if k is None or k not in wp or k in NT:continue
    hab=sum(1 for q in L if q[0] and q[0][0]==k);fehlt=max(0,26-hab)
    if not fehlt:continue
    c=wp[k];J=[a for a in range(len(ix)) if k in TT_[ix[a]] and QQ[ix[a]] in(0,1,2,3) and int(ix[a]) not in da and int(ix[a]) not in AUS and not set(TT_[ix[a]])&NT];J=sorted(J,key=lambda a:-S[a,c])[:fehlt*2];n=0;z=[]
    for a in J:
        if n>=fehlt or S[a,c]<.4:break
        i=int(ix[a]);m,fl=flach(i,1)
        if m<4:continue
        t=[k]+[int(x) for x in TT_[i] if x!=k][:11];neu.append((t,0,packen(fl),wer(i),i));da.add(i);n+=1;z.append(cv2.resize(fl,(80,80),interpolation=cv2.INTER_AREA))
    print(w,hab,'+',n,end='; ')
    if z:
        im=np.hstack(z+[np.zeros((80,80,3),np.uint8)]*(26-len(z)));im=np.ascontiguousarray(im);cv2.putText(im,w,(2,12),0,.42,(255,0,0),1);B_.append(im)
print('\nneu',len(neu));pickle.dump(neu,open('oi/vorlagen_plus.pkl','wb'));cv2.imwrite('/tmp/plus.jpg',np.vstack(B_)[...,::-1],[1,88])
