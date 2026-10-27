"""Verify that colouring Vogel seeds by n mod m shows m spiral arms (m = 21, 34) for N seeds."""
import numpy as np, math, collections, sys
N=int(sys.argv[1]) if len(sys.argv)>1 else 200
phi=(1+5**.5)/2; ga=2*math.pi/phi**2
n=np.arange(1,N+1); P=np.c_[np.sqrt(n)*np.cos(n*ga), np.sqrt(n)*np.sin(n*ga)]
D=np.sqrt(((P[:,None]-P[None])**2).sum(2)); np.fill_diagonal(D,1e9)
nn=np.sort(D,1)[:,0]
print("N =",N)
for m,n0 in ((21,60),(34,80)):
    # (1) share of seeds (n>=n0) whose index differs by exactly m from one of their 4 nearest neighbours
    ok=0;tot=0
    for i in range(n0,N+1):
        idx=np.argsort(D[i-1])[:4]+1
        tot+=1; ok+= any(abs(int(j)-i)==m for j in idx)
    # (2) arms: link n and n+m (same residue) if their distance is below 1.6x the local nearest-neighbour distance
    parent=list(range(N+1))
    def find(a):
        while parent[a]!=a: parent[a]=parent[parent[a]]; a=parent[a]
        return a
    links=0
    for i in range(n0,N-m+1):
        j=i+m
        if D[i-1,j-1] < 2.0*max(nn[i-1],nn[j-1]): parent[find(i)]=find(j); links+=1
    comps=collections.Counter(find(i) for i in range(n0,N+1))
    arms={}
    for root in comps: pass
    res=collections.defaultdict(set)
    for i in range(n0,N+1): res[i%m].add(find(i))
    print(f"m={m}: seeds n>={n0}: {ok}/{tot} have index difference {m} among their 4 nearest neighbours;",
          f"{len(comps)} connected arms (n,n+{m} linked), {len(res)} residues, each residue forms one arm: {all(len(v)==1 for v in res.values())}")
    # (3) which index differences dominate in the outer ring
    cnt=collections.Counter()
    for i in range(n0,N+1):
        for j in np.argsort(D[i-1])[:4]+1: cnt[abs(int(j)-i)]+=1
    print("   nearest-neighbour index differences (n>=%d):"%n0, cnt.most_common(4))
