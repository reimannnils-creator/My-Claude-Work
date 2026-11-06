# Erzeugt winzige Zufallsmodelle (GGUF) mit beliebigen Quantisierungstypen für den GPU-Emulatortest.
import sys, numpy as np, gguf
from gguf import GGMLQuantizationType as Q
rng = np.random.default_rng(42)
BS = {Q.F32:(1,4), Q.F16:(1,2), Q.BF16:(1,2), Q.Q4_0:(32,18), Q.Q4_1:(32,20), Q.Q5_0:(32,22), Q.Q5_1:(32,24), Q.Q8_0:(32,34),
      Q.Q2_K:(256,84), Q.Q3_K:(256,110), Q.Q4_K:(256,144), Q.Q5_K:(256,176), Q.Q6_K:(256,210), Q.IQ4_NL:(32,18), Q.IQ4_XS:(256,136)}
HALVES = {Q.Q4_0:[0], Q.Q4_1:[0,2], Q.Q5_0:[0], Q.Q5_1:[0,2], Q.Q8_0:[0], Q.Q2_K:[80,82], Q.Q3_K:[108], Q.Q4_K:[0,2], Q.Q5_K:[0,2], Q.Q6_K:[208], Q.IQ4_NL:[0], Q.IQ4_XS:[0]}
def qmat(rows, cols, qt, scale=0.05):
    if qt == Q.F32: return rng.normal(0, scale, (rows, cols)).astype(np.float32), None
    if qt == Q.F16: return rng.normal(0, scale, (rows, cols)).astype(np.float16), None
    bs, bb = BS[qt]
    nb = cols // bs
    raw = rng.integers(0, 256, size=(rows, nb, bb), dtype=np.uint8)
    if qt == Q.BF16:
        f = rng.normal(0, scale, (rows, cols)).astype(np.float32)
        b = (f.view(np.uint32) >> 16).astype(np.uint16)
        return b.view(np.uint8).reshape(rows, cols*2), qt
    for off in HALVES[qt]:
        h = rng.uniform(0.002, 0.02, size=(rows, nb)).astype(np.float16)
        raw[:, :, off:off+2] = h.view(np.uint8).reshape(rows, nb, 2)
    if qt == Q.Q4_1 or qt == Q.Q5_1:  # min m klein halten
        h = rng.uniform(-0.02, 0.02, size=(rows, nb)).astype(np.float16); raw[:, :, 2:4] = h.view(np.uint8).reshape(rows, nb, 2)
    return raw.reshape(rows, nb*bb), qt

def build(path, arch, qt, emb_qt=None):
    E, FF, H, KV, V, L = 256, 512, 4, 2, 600, 3
    HD = 128 if arch == 'qwen3' else (64 if arch != 'gemma3' else 64)
    w = gguf.GGUFWriter(path, arch)
    w.add_block_count(L); w.add_context_length(256); w.add_embedding_length(E); w.add_feed_forward_length(FF)
    w.add_head_count(H); w.add_head_count_kv(KV); w.add_layer_norm_rms_eps(1e-6); w.add_rope_freq_base(10000.0)
    w.add_key_length(HD); w.add_value_length(HD)
    if arch == 'gemma3':
        w.add_sliding_window(8); w.add_uint32('gemma3.attention.sliding_window_pattern', 2)
    w.add_tokenizer_model('gpt2')
    toks = [f't{i}' for i in range(V)]
    w.add_token_list(toks); w.add_token_types([1]*V); w.add_token_merges([])
    def add(name, arr_qt):
        arr, t = arr_qt
        if t is None: w.add_tensor(name, arr)
        else: w.add_tensor(name, arr, raw_dtype=t)
    def vec(name, n, center=1.0):
        w.add_tensor(name, (center + rng.normal(0, 0.1, n)).astype(np.float32))
    add('token_embd.weight', qmat(V, E, emb_qt or qt, 0.5))
    vec('output_norm.weight', E)
    if arch == 'llama':
        add('output.weight', qmat(V, E, qt))
        w.add_tensor('rope_freqs.weight', np.linspace(1, 8, HD//2).astype(np.float32))
    for l in range(L):
        p = f'blk.{l}.'
        vec(p+'attn_norm.weight', E); vec(p+'ffn_norm.weight', E)
        add(p+'attn_q.weight', qmat(H*HD, E, qt)); add(p+'attn_k.weight', qmat(KV*HD, E, qt)); add(p+'attn_v.weight', qmat(KV*HD, E, qt))
        add(p+'attn_output.weight', qmat(E, H*HD, qt if (H*HD) % 256 == 0 or BS.get(qt,(1,1))[0] == 32 else Q.Q8_0))
        add(p+'ffn_gate.weight', qmat(FF, E, qt)); add(p+'ffn_up.weight', qmat(FF, E, qt)); add(p+'ffn_down.weight', qmat(E, FF, qt))
        if arch == 'qwen2':
            for n, d in [('attn_q', H*HD), ('attn_k', KV*HD), ('attn_v', KV*HD)]: vec(p+n+'.bias', d, 0.0)
        if arch in ('qwen3', 'gemma3'):
            vec(p+'attn_q_norm.weight', HD); vec(p+'attn_k_norm.weight', HD)
        if arch == 'gemma3':
            vec(p+'post_attention_norm.weight', E); vec(p+'post_ffw_norm.weight', E)
    w.write_header_to_file(); w.write_kv_data_to_file(); w.write_tensors_to_file(); w.close()

arch, qtn, out = sys.argv[1], sys.argv[2], sys.argv[3]
build(out, arch, getattr(Q, qtn))
print('wrote', out)
