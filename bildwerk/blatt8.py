"""Probenblatt Vorschau 7: Evara und Evara Fuchs aus der App (/tmp/schritte2.pkl), beide Diffusionsnetze neu. python3 blatt8.py SAAT"""
import sys;src=open('/home/claude/own/blatt6.py').read();src=src[:src.index('hn,fn=netz4(')];exec(src)
S2=pickle.load(open('/tmp/schritte2.pkl','rb'));AB_=u8(fest(licht(Tn(np.stack([d['tx'] for d in S2])),0)));A,B=AB_[:8],AB_[8:];C=diffusion(WE,0,8);print('Diffusion',flush=True);D=diffusion(WF,1,8);np.savez('/tmp/b8.npz',a=A,b=B,c=C,d=D)
s=open('/home/claude/own/blatt6.py').read();exec(s[s.index('def blatt('):s.index("blatt([('Evara'")])
blatt([('Evara',A,P[:8]),('Evara Fuchs',B,P[8:])],'out/Ergebnisse Vorschau 7 Teil 1.jpg');blatt([('Diffusion Fuchs',D,P[8:]),('Diffusion',C,P[:8])],'out/Ergebnisse Vorschau 7 Teil 2.jpg')
