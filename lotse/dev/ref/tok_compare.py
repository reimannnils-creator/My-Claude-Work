import json, sys, subprocess
from tokenizers import Tokenizer
tk = Tokenizer.from_file(sys.argv[1])
texts = json.load(open('texts.json'))
out = subprocess.run([sys.argv[2], 'tokenize', sys.argv[3], 'texts.json'], capture_output=True)
mine = json.loads(out.stdout)
print(out.stderr.decode().strip())
bad = 0
for t, m, rt in zip(texts, mine['ids'], mine['roundtrip']):
    ref = tk.encode(t, add_special_tokens=False).ids
    if ref != m or not rt:
        bad += 1
        print('MISMATCH', repr(t)[:60], 'rt', rt); print(' ref', ref[:30]); print(' me ', m[:30])
print('mismatches', bad, 'of', len(texts))
