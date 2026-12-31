import sys;from fuehrung import *;from foxmerk import FELL,LINKS,RECHTS,FLOCKEN
v={'f':[I['fuchszwei']],'l':[I['fuchsdrei'],LINKS],'r':[I['fuchsdrei'],RECHTS]}
def T(p,b,c,*o):return pad([I['fuchszahl'],I['portrait' if p==1 else 'standing']]+v[b]+([I[FELL[c]]] if c else [])+[FLOCKEN if x=='flocken' else I[x] for x in o])
M=[(1,'f','orange','meadow','grass'),(1,'l','rot','forest','tree'),(1,'r','gold','mountain'),(1,'f','weiss','snow','winter'),(1,'f','schwarz','night'),(1,'l','grau','ocean','beach'),(1,'r','orange','sunset'),(1,'f','braun','rain','forest'),
(2,'f','orange','meadow'),(2,'l','rot','snow'),(2,'r','gold','desert','sand'),(2,'l','weiss','snow','flocken'),(2,'r','schwarz','mist','field'),(2,'l','grau','rock','cliff'),(2,'r','orange','lake','sunset'),(2,'f','braun','autumn','forest')]
if __name__=='__main__':
    f,_=load('/tmp/fox3.pt');S=int(sys.argv[1]) if len(sys.argv)>1 else 5;L=[T(*m) for m in M]*2;x=lauf(f,L,[pad([I['fuchszahl']])]*len(L),g=3.,n=26,seed=S);d=dec(x);np.save('/tmp/fd.npy',d);cv2.imwrite('/tmp/ft.png',np.vstack([np.hstack(list(d[i:i+8])) for i in range(0,32,8)])[...,::-1])
