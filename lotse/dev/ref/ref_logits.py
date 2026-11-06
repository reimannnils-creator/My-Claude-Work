import sys, json, numpy as np, torch, os
from transformers import AutoModelForCausalLM
gguf_path = sys.argv[1]; ids = [int(x) for x in sys.argv[2].split(',')]; out = sys.argv[3]; ngen = int(sys.argv[4]) if len(sys.argv)>4 else 0
d, f = os.path.split(gguf_path)
torch.set_num_threads(2)
model = AutoModelForCausalLM.from_pretrained(d, gguf_file=f, torch_dtype=torch.float32)
model.eval()
with torch.no_grad():
    x = torch.tensor([ids])
    o = model(x)
    logits = o.logits[0, -1].numpy().astype(np.float32)
    logits.tofile(out)
    gen = []
    if ngen:
        g = model.generate(x, max_new_tokens=ngen, do_sample=False)
        gen = g[0, len(ids):].tolist()
print('ref gen', ','.join(map(str, gen)))
