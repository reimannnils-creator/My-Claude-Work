"""JAX- und PyTorch-Modell müssen mit denselben Gewichten dieselben Logits liefern;
KV-Cache-Dekodierung muss dem vollen Vorwärtsdurchlauf entsprechen."""
import os, sys, numpy as np
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.environ.setdefault("JAX_PLATFORMS", "cpu")
import jax, jax.numpy as jnp, torch
from kern.config import PRESETS, ModelConfig
from kern import model_jax as mj
from kern.model_torch import KernModel, jax_to_torch_state, torch_to_jax_params
from kern.train import _flat


def _setup(tie=False):
    cfg = ModelConfig.from_dict({**PRESETS["test"].to_dict(), "tie_embeddings": tie})
    params = mj.init_params(cfg, jax.random.PRNGKey(0))
    flat = _flat(params)
    m = KernModel(cfg)
    m.load_state_dict(jax_to_torch_state(flat, cfg), strict=not tie)
    return cfg, params, flat, m.eval()


def test_logits_match():
    for tie in (False, True):
        cfg, params, flat, m = _setup(tie)
        toks = np.random.default_rng(0).integers(0, cfg.vocab_size, size=(2, 37)).astype(np.int32)
        # JAX rechnet in bf16; Vergleich daher mit fp32-Version der Parameter über eine Toleranz.
        lj = np.asarray(mj.logits_fn(params, jnp.asarray(toks), cfg))
        with torch.no_grad():
            lt = m(torch.from_numpy(toks).long())[0].float().numpy()
        err = np.abs(lj - lt).max() / (np.abs(lt).max() + 1e-6)
        assert err < 0.05, err
        # argmax weitgehend gleich
        agree = (lj.argmax(-1) == lt.argmax(-1)).mean()
        assert agree > 0.9, agree


def test_roundtrip_names():
    cfg, params, flat, m = _setup()
    back = torch_to_jax_params(m.state_dict(), cfg)
    for k, v in flat.items():
        assert np.allclose(back[k], v, atol=1e-6), k


def test_kv_cache_matches_full():
    cfg, params, flat, m = _setup()
    toks = torch.from_numpy(np.random.default_rng(1).integers(0, cfg.vocab_size, size=(1, 20))).long()
    with torch.no_grad():
        full = m(toks)[0][0]
        cache = m.new_cache(1, 64, "cpu", torch.float32)
        out = []
        lg, cache = m(toks[:, :7], cache, 0)
        out.append(lg[0])
        lg, cache = m(toks[:, 7:12], cache, 7)  # mehrere Token mit Cache
        out.append(lg[0])
        for i in range(12, 20):
            lg, cache = m(toks[:, i:i + 1], cache, i)
            out.append(lg[0])
        inc = torch.cat(out, 0)
    assert torch.allclose(full, inc, atol=1e-4), (full - inc).abs().max()


def test_loss_match():
    cfg, params, flat, m = _setup()
    toks = np.random.default_rng(2).integers(0, cfg.vocab_size, size=(2, 65)).astype(np.int32)
    inp, tgt = toks[:, :-1], toks[:, 1:]
    mask = np.ones_like(tgt, dtype=np.float32)
    lj, (nj, _) = mj.loss_fn(params, jnp.asarray(inp), jnp.asarray(tgt), jnp.asarray(mask), cfg, chunk=32)
    with torch.no_grad():
        lt, nt, _ = m.loss(torch.from_numpy(inp).long(), torch.from_numpy(tgt).long(), torch.from_numpy(mask), chunk=32)
    assert abs(float(nj) - float(nt)) < 0.02, (float(nj), float(nt))


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn(); print("ok", name)
