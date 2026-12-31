# Texturbibliothek Fassung 4 (Evara): Natur wie bisher, dazu Lack, Metall, Kunststoff, Glas, Geraete, Stoff, Papier/Keramik, Strasse, Mauer, Fassade, Studio, Boden, Essen, Blueten, Schuppen
import numpy as np,cv2,pickle,re
import texlib as A
from texlib import maps,feat,smoothlab,cap
import texlib3 as B3
from texlib3 import VAR,faerbe,R_
from voc import cap2
G=A.G+['rinde','lack','metall','kunststoff','glas','geraet','stoff','papier','strasse','mauer','fassade','studio','boden','essen','bluete','schuppe','glatt'];K={k:i for i,k in enumerate(G)}
_x=np.load('/home/claude/own/tex2/tex3.npy',mmap_mode='r');_n,_u=pickle.load(open('/home/claude/own/tex2/names3.pkl','rb'));_u=np.array(_u)
NEU={'car paint':'lack','car paint reflections':'lack','metal surfaces':'metall','worn and structured metal':'metall','plastic and rubber':'kunststoff','toy surfaces':'kunststoff','toy materials':'kunststoff','glass':'glas','electronics and screens':'geraet','device materials':'geraet','display contents':'geraet','fabric':'stoff','leather and plush':'stoff','plush and yarn':'stoff','shoes and bags materials':'stoff','paper and ceramic':'papier','asphalt and paving':'strasse','roads and paths':'strasse','brick and stone walls':'mauer','plaster and roofs':'mauer','house walls and roofs':'mauer','castle church and old stone':'mauer','building facades':'fassade','city from distance':'fassade','old town facades':'fassade','modern facades':'fassade','studio backdrops':'studio','advertising backgrounds':'studio','advertising scenes':'studio','floors and tables':'boden','floors rugs tables':'boden','food surfaces':'essen','food and drinks':'essen','bakery and sweets':'essen','fruit and vegetable skins':'essen','drinks and glass':'essen','dog and cat fur':'fell','more animal fur and skin':'fell','wild animal coats':'fell','pet and farm coats':'fell','feathers and wings':'feder','bird plumage':'feder','scales and shells':'schuppe','reptile fish insect surfaces':'schuppe','petals and plants':'bluete','flowers dense':'bluete','jewelry and cosmetics':'metall','precious and decorative materials':'metall','small things piles':'kunststoff','water surfaces extra':'wasser','skies extra':'himmel','ships trains planes materials':'metall','room walls and furniture':'boden','fox fur extra':'fell','fox fur structure':'fell','machine details':'metall','lights and glow':'studio','market food piles':'essen','dishes close':'essen','clothes and textiles extra':'stoff','tiles and mosaics':'mauer','smooth neutral surfaces':'glatt','soft blur surfaces':'glatt','premium product stages':'studio','calm short coats':'fell'}
RAUS={'blurred indoor backgrounds','blurred outdoor backgrounds','blurred rooms extra','nose skin','iris tissue','fox habitats blurred'}
def grp(n,t):
    if t in RAUS:return -1
    if t=='vehicle materials':return K['kunststoff'] if R_('tire|bumper|tarpaulin|tail light',n) else K['glas'] if R_('headlight|window',n) else K['stoff'] if 'seat' in n else K['lack'] if R_('paint|wrap',n) else K['metall']
    if t=='drinks and glass' and R_('glass|crystal',n):return K['glas']
    if t in('drinks and glass','food and drinks','paper and ceramic') and 'porcelain' in n:return K['papier']
    if t=='precious and decorative materials':return K['papier'] if R_('porcelain|wax|terracotta|ceramic|pearl',n) else K['lack'] if 'lacquer' in n else 10 if 'wood' in n else K['glas'] if 'facets' in n else K['metall']
    if t=='ships trains planes materials':return 10 if R_('wooden|deck|sleepers',n) else K['stoff'] if R_('sail|rope',n) else K['strasse'] if 'gravel' in n else K['metall']
    if t=='jewelry and cosmetics' and R_('cream|lipstick|powder|soap|foam|nail',n):return K['papier']
    if t=='room walls and furniture':return K['stoff'] if R_('fabric|velvet|leather|curtain',n) else 10 if R_('panel|rattan',n) else K['mauer'] if R_('wall|tile',n) else K['boden']
    if t=='castle church and old stone':return 10 if 'planks' in n else 5 if 'ivy' in n else K['metall'] if R_('iron|steel',n) else K['glas'] if 'stained' in n else K['mauer']
    if t=='house walls and roofs' and R_('siding|boards|log',n):return 10
    if t=='skies extra':return 1 if R_('cloud|cirrus|overcast',n) else 0
    if t=='roads and paths' and 'snow' in n:return 7
    if t=='fox ground extra':return 7 if R_('snow|frost',n) else 4 if R_('meadow|grass|stubble|reed',n) else 6 if 'stone' in n else 5
    if t=='landscape extra':return 7 if 'snowy' in n else 4 if R_('hills|field|terraces|savanna|heath|tundra|vineyard',n) and 'autumn' not in n and 'pine' not in n else 6 if R_('cliff|desert',n) else 5
    if t=='machine details' and R_('circuit|server|wires|cables',n):return K['geraet']
    if t=='aerial city and land':return K['fassade'] if R_('roofs|suburb|district|night|port|yard|parking|interchange',n) else 5 if 'canopy' in n else 4 if 'farmland' in n else 3 if 'dunes' in n else 6 if 'coast' in n else 2
    if t=='paper and craft':return K['studio'] if 'foil' in n else 10 if 'cork' in n else K['mauer'] if 'chalk' in n else K['papier']
    if t=='fire smoke ice drops':return 7 if R_('ice|snow|icicle',n) else 6 if 'lava' in n else 1 if R_('smoke|fog',n) else K['glas'] if R_('rain|bubbles',n) else 4 if 'dew' in n else K['studio']
    if t=='farm and garden':return 4 if R_('wheat|corn|lawn|hay',n) else 3 if R_('soil|gravel',n) else 10 if R_('fence planks',n) else K['bluete'] if R_('flower',n) else K['glas'] if 'greenhouse' in n else 5
    if t=='landscapes medium distance':return 7 if 'glacier' in n else 4 if R_('meadow|reed',n) else 6 if R_('cliff|canyon|scree|hillside|boulders',n) else 11 if 'birch' in n else 5
    if t=='underwater and shore':return 2 if R_('water|light|fish|tide|sea floor',n) else 3 if 'shell' in n else 6 if R_('pebbles|barnacles|mussels',n) else 7 if 'ice' in n else 10 if 'driftwood' in n else K['schuppe'] if 'coral' in n else 5
    if t=='shop shelves and rows':return K['stoff'] if 'shirts' in n else K['essen'] if R_('bread|fruit',n) else K['bluete'] if 'flower' in n else K['glas'] if R_('bottles|jars',n) else K['kunststoff']
    if t=='wood finishes extra':return 10
    if t in NEU:return K[NEU[t]]
    return B3.grp(n,t)
_g=np.array([grp(*x) for x in _n]);_fuchs=np.array([t.startswith('fox fur') for _,t in _n]);_teil=np.array([t in('nose skin','iris tissue') for _,t in _n]);_ort=np.array([t.startswith('fox habitats') for _,t in _n])
kl=lambda a:cv2.resize(np.ascontiguousarray(a),(160,160),interpolation=cv2.INTER_AREA)
_i=np.where((_g>=0)&~_teil&~_ort)[0];_j=B3._j
TX=np.concatenate([np.stack([kl(_x[i]) for i in _i]),A.TX[_j]]);TG=np.concatenate([_g[_i],A.TG[_j]]);NM=[_n[i] for i in _i]+[A.NM_[j] for j in _j];FU=np.concatenate([_fuchs[_i],np.zeros(len(_j),bool)]);ALT=np.concatenate([np.zeros(len(_i),bool),np.ones(len(_j),bool)])
FARB={'red','blue','green','yellow','white','black','gray','orange','pink','purple','brown','beige','golden','silver','turquoise','colorful','close','surface','light','dark','bright','warm','cold','old','clear'}
from voc import V,I
_f={I[w] for w in FARB if w in I};TT=[set(cap2(a.lower()+'. '+b.lower(),6))-_f for a,b in NM]
TE=np.stack([kl(_x[i]) for i in np.where(_teil)[0]]);TEN=[_n[i] for i in np.where(_teil)[0]]
def _tf():
    import os;p='/home/claude/own/tex2/tf4.npy'
    if os.path.exists(p) and len(np.load(p))==len(TX):return np.load(p)
    f=feat(np.stack([maps(t).reshape(-1,9).mean(0) for t in TX])).astype(np.float32);np.save(p,f);return f
TF=_tf();TMEAN=TX.reshape(len(TX),-1,3).mean(1)
if __name__=='__main__':
    print(len(TX),'Texturen, alt',ALT.sum(),'Fuchs',FU.sum(),[(G[g],int((TG==g).sum())) for g in range(len(G))])
    for g in range(12,27):print(G[g],[NM[i][0] for i in np.where(TG==g)[0]][::9][:14])
    fehlt=sorted({t for (n,t),g in zip(_n,_g) if g<0});print('nicht zugeordnet:',fehlt)
