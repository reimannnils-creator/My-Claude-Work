import sys, os, json, subprocess, numpy as np, torch
from transformers import AutoTokenizer, AutoModelForCausalLM
path = sys.argv[1]; d, f = os.path.split(path)
B='/home/claude/lotse/dev/linux/.build/release/EngineTest'
tok = AutoTokenizer.from_pretrained(d, gguf_file=f)
texts = json.load(open('texts.json'))
mine = json.loads(subprocess.run([B,'tokenize',path,'texts.json'],capture_output=True).stdout)
bad=0
for t, m, rt in zip(texts, mine['ids'], mine['roundtrip']):
    ref = tok.encode(t, add_special_tokens=False)
    if ref != m:
        bad+=1
        if bad<=4: print('TOKMISMATCH', repr(t)[:50], '\n ref', ref[:20], '\n me ', m[:20])
print('token mismatches', bad, 'of', len(texts))
msgs=[{"role":"user","content":"Was ist die Hauptstadt von Frankreich? Antworte in einem Satz."}]
try:
    ids = tok.apply_chat_template(msgs, add_generation_prompt=True)
    if isinstance(ids, dict) or hasattr(ids, 'input_ids'): ids = ids['input_ids']
except Exception as e:
    print('no chat template', e); ids = tok.encode("Die Hauptstadt von Frankreich ist")
ids = list(ids)
s = ','.join(map(str, ids))
o = subprocess.run([B,'logits',path,s,'/tmp/mine.bin','10'],capture_output=True,text=True); print(o.stdout.strip(), o.stderr.strip()[:300])
torch.set_num_threads(2)
model = AutoModelForCausalLM.from_pretrained(d, gguf_file=f, torch_dtype=torch.float32).eval()
with torch.no_grad():
    x = torch.tensor([ids]); lg = model(x).logits[0,-1].numpy().astype(np.float32)
    g = model.generate(x, max_new_tokens=10, do_sample=False)[0, len(ids):].tolist()
print('ref gen', ','.join(map(str,g)), '|', tok.decode(g))
a = np.fromfile('/tmp/mine.bin', dtype=np.float32); b = lg
print(f'maxabs={np.abs(a-b).max():.4g} cos={float(np.dot(a,b)/np.linalg.norm(a)/np.linalg.norm(b)):.6f} argmax {a.argmax()} vs {b.argmax()}')
