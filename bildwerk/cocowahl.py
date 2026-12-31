# Bilder mit genau einem grossen Motiv und exakter Maske, nur freie Lizenzen (CC-BY, CC-BY-SA, keine bekannten Rechte, US-Regierung)
import json,sys,pickle,collections
d=json.load(open(sys.argv[1]));print({l['id']:l['name'] for l in d['licenses']});fr={4,5,7,8}
im={i['id']:i for i in d['images'] if i['license'] in fr};cat={c['id']:(c['name'],c['supercategory']) for c in d['categories']};A=collections.defaultdict(list)
for a in d['annotations']:
    if a['image_id'] in im:A[a['image_id']].append(a)
o=[]
for i,L in A.items():
    f=im[i]['width']*im[i]['height'];L.sort(key=lambda a:-a['area']);b=L[0]
    if b['iscrowd'] or not isinstance(b['segmentation'],list):continue
    r=b['area']/f
    if not .06<r<.7:continue
    if len(L)>1 and L[1]['area']>.35*b['area'] :continue
    n,s=cat[b['category_id']]
    if s in('furniture','kitchen','indoor','electronic','appliance','food') and s!='animal' and r<.12:continue
    if n in('dining table','bed','couch','bench'):continue
    o.append((im[i]['coco_url'],b['segmentation'],[q['segmentation'] for q in L[1:6] if isinstance(q['segmentation'],list) and q['area']>.04*b['area']],n,s,im[i]['license'],im[i]['flickr_url']))
print(len(im),len(o),collections.Counter(x[4] for x in o).most_common());pickle.dump(o,open(sys.argv[2],'wb'))
