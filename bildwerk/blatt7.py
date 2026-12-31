import numpy as np,pickle,cv2
src=open('/home/claude/own/blatt6.py').read();src=src[:src.index('hn,fn=netz4(')];exec(src)
S2=pickle.load(open('/tmp/schritte2.pkl','rb'));Z=np.load('/tmp/b7.npz');A=np.stack([d['fertig'] for d in S2[:8]]);B=np.stack([d['fertig'] for d in S2[8:]]);C,D=Z['c'],Z['d'];np.savez('/tmp/b7.npz',a=A,b=B,c=C,d=D)
s=open('/home/claude/own/blatt6.py').read();exec(s[s.index('def blatt('):s.index("blatt([('Evara'")])
blatt([('Evara',A,P[:8]),('Evara Fuchs',B,P[8:])],'out/Ergebnisse Vorschau 6 Teil 1.jpg');blatt([('Diffusion Fuchs',D,P[8:]),('Diffusion',C,P[:8])],'out/Ergebnisse Vorschau 6 Teil 2.jpg')
