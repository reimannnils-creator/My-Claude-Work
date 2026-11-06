import gguf, numpy as np, subprocess, glob, sys
B='/home/claude/lotse/dev/linux/.build/release/EngineTest'
for path in sorted(glob.glob('/home/claude/models/*.gguf')):
    r = gguf.GGUFReader(path)
    seen = {}
    for t in r.tensors:
        if len(t.shape) >= 2 and t.tensor_type.name not in seen: seen[t.tensor_type.name] = t
    for name, t in seen.items():
        rows = 3
        out = subprocess.run([B, 'dequant', path, t.name, str(rows), '/tmp/dq.bin'], capture_output=True, text=True)
        n = int(t.shape[0]) * rows
        try:
            ref = gguf.quants.dequantize(t.data, t.tensor_type).reshape(-1)[:n]
        except Exception as e:
            print(path.split('/')[-1], name, 'ref fail', e); continue
        mine = np.fromfile('/tmp/dq.bin', dtype=np.float32)
        ok = len(mine) == n and np.allclose(ref, mine, atol=1e-6, rtol=1e-5)
        print(f"{path.split('/')[-1][:34]:34} {name:7} {t.name:28} {'OK' if ok else 'FAIL'} maxdiff={np.abs(ref-mine[:n]).max() if len(mine)>=n else 'len'}")
