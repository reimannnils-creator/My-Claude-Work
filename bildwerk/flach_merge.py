import numpy as np
D='gpu/daten/';a=np.load(D+'flaechen.npy');z=[a]+[np.load(f'oi/fl{k}.npy') for k in(0,1)];i=[np.arange(len(a))]+[np.load(f'oi/fi{k}.npy') for k in(0,1)]
np.save(D+'flach.npy',np.concatenate(z));np.save(D+'flach_i.npy',np.concatenate(i).astype(np.int64));print('Flaechen',sum(map(len,i)))
