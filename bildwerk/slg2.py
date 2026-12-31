exec(open('slg.py').read().split("reihe(A_,B_,g=3.5,n=16,heun=None)")[0])
import sys
H=['horse green field','lion grass','owl branch forest','swan lake','elephant savanna','deer forest','eagle flight blue sky','mountain lake reflection blue sky','forest mist river','night star mountain']
K=['portrait fuchszwei bear snow','portrait fuchszwei wolf night','portrait fuchsdrei lion moose rock','standing fuchsdrei squirrel sheep meadow','standing fuchszwei cow forest tree autumn','standing fuchsdrei lion bear snow flock','portrait fuchsdrei squirrel goat beach ocean sunset']
Lh=[enc(p) for p in H];Lf=[pad([I['fuchszahl']]+[I[q] for q in z.split()]) for z in K];Z=[]
def r2(gh,gwh,Bh,gf,gwf,Bf,lo=.05,hi=.95):
    a=dec(lauf(A_,Lh,[enc('')]*len(H),seed=11,n=16,heun=None,g=gh,gw=gwh,w=Aus(A_,Bh),lo=lo,hi=hi));b=dec(lauf(B_,Lf,[pad([I['fuchszahl']])]*len(K),seed=12,n=16,heun=None,g=gf,gw=gwf,w=Aus(B_,Bf),lo=lo,hi=hi));Z.append(np.hstack(list(a)+list(b)));cv2.imwrite('/tmp/slg2.png',np.vstack(Z)[...,::-1]);print(len(Z),flush=True)
r2(3.5,0,[3],2.7,0,[3])
r2(3.5,.7,[3],3.5,1.2,[3])
r2(3.5,1.3,[4],3.5,1.2,[4])
r2(3.5,1.,[3],3.5,1.6,[4],.25)
r2(5,1.3,[3],5,1.6,[4])
