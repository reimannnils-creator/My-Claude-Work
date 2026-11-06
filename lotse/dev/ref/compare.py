import sys, numpy as np
a = np.fromfile(sys.argv[1], dtype=np.float32); b = np.fromfile(sys.argv[2], dtype=np.float32)
n = min(len(a), len(b))
a, b = a[:n], b[:n]
cos = float(np.dot(a,b)/np.linalg.norm(a)/np.linalg.norm(b))
print(f'n={n} maxabs={np.abs(a-b).max():.4g} meanabs={np.abs(a-b).mean():.4g} cos={cos:.6f} argmax {a.argmax()} vs {b.argmax()} top5 {np.argsort(-a)[:5].tolist()} vs {np.argsort(-b)[:5].tolist()}')
