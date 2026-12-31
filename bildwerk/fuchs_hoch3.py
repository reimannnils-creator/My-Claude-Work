from fuchs_hoch import *
R=pickle.load(open('oi/fuchs384.pkl','rb'));C=[];M_=[];Sh=[];t=time.time();L=torch.nn.Linear(384,1);L.load_state_dict(torch.load('oi/fuchsfeld.pt'))
for i in range(0,len(R),24):
    a=[cv2.imdecode(np.frombuffer(r[3],np.uint8),1)[...,::-1] for r in R[i:i+24]];p,c=mk([cv2.resize(x,(224,224),interpolation=cv2.INTER_AREA) for x in a],0);C.append(c);M_.append(torch.sigmoid(L(p*19.6)[...,0]).reshape(-1,16,16));Sh+=[cv2.Laplacian(cv2.cvtColor(cv2.resize(x,(256,256),interpolation=cv2.INTER_AREA),7),cv2.CV_32F).var() for x in a]
C=torch.cat(C).numpy();M_=torch.cat(M_).numpy();E=[cv2.resize(np.ascontiguousarray(e[0]),(224,224),interpolation=cv2.INTER_CUBIC) for e in X_.E];CE=torch.cat([mk(E[i:i+32],0)[1] for i in range(0,len(E),32)]).numpy()
np.savez('oi/fuchs384m.npz',C=C,M=M_,Sh=np.array(Sh),CE=CE);S=C@CE.T;print(len(R),round(time.time()-t),'naehe',np.percentile(np.sort(S,1)[:,-8:].mean(1),[10,50,90]))
