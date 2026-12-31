import pyarrow.parquet as pq,glob,re,pickle,numpy as np
from collections import Counter
SC=r'landscape|mountain|desert|dune|lake|ocean|sea|beach|river|waterfall|forest|meadow|valley|canyon|cliff|coast|shore|hill|horizon|sunset|sunrise|sky|cloud|glacier|volcano|island|savanna|savannah|field|grassland|marsh|wetland|pond|stream|snow|aurora|milky way|stars'
AN=r'deer|elk|moose|horse|cow|cattle|sheep|goat|dog|cat|fox|wolf|bear|lion|tiger|leopard|cheetah|elephant|giraffe|zebra|camel|rhinoceros|rhino|hippo|hippopotamus|antelope|buffalo|bison|kangaroo|monkey|rabbit|squirrel|bird|eagle|hawk|owl|duck|swan|goose|geese|heron|egret|seagull|gull|pelican|flamingo|penguin|parrot|peacock|butterfly|dolphin|whale|seal|turtle|fish|frog|lizard|bee|seals|otter'
BAD=r'\b(man|woman|men|women|boy|girl|people|person|child|children|group of|he is|she is|soldier|player|poster|screenshot|text|logo|diagram|drawing|painting|illustration|map|car|cars|airplane|aircraft|train|bus|building|buildings|street|city|room|indoor|kitchen|office|statue|museum|table|plate|food|black and white|black-and-white|collage|couple|crowd|vintage|old photograph|helicopter|jet|motorcycle|truck|cityscape|tattoo|toy|baby|hand|hands|stadium|church|castle|cemetery|sign)\b'
rs,ra,rb=[re.compile(x) for x in (r'\b('+SC+r')s?\b',r'\b('+AN+r')s?\b',BAD)]
rows=[];n=0
for f in sorted(glob.glob('meta/cc0*.parquet')):
    t=pq.read_table(f,columns=['url','caption','width','height','aesthetic_score']).to_pydict()
    for u,c,w,h,a in zip(*t.values()):
        n+=1
        if not c: continue
        c=c.strip().lower()
        if rb.search(c): continue
        s=len(set(rs.findall(c)));an=ra.findall(c)
        if s<3 and not an: continue
        if not w or min(w,h)<500 or max(w,h)/min(w,h)>2.2: continue
        rows.append((u,c,w,h,a or 0,s,tuple(sorted(set(an)))))
pickle.dump(rows,open('meta/rows.pkl','wb'))
print(n,len(rows)); A=np.array([(r[2]*r[3]/1e6,r[4],r[5],len(r[6])) for r in rows])
print('animals',(A[:,3]>0).sum(),'scenery',(A[:,2]>=3).sum(),'both',((A[:,3]>0)&(A[:,2]>=3)).sum())
print('MP pct',np.percentile(A[:,0],[5,10,25,50,75,90])); print('aes',Counter(A[:,1].astype(int)))
print(Counter(x for r in rows for x in r[6]).most_common(60)); print(rows[5][1],'\n',rows[5000][1])
