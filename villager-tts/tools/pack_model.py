"""Packs a Piper .onnx voice small enough for the offline browser page.

Big float32 weights are stored blockwise as 8-bit (one float32 scale per 256 values, ~0.4 % error);
the page rebuilds them to float32 and writes them back into the model at their byte offsets.

    python tools/pack_model.py voice.onnx out_prefix [--check voice.onnx.json]

writes out_prefix.skel.onnx (the model with the big weights zeroed), out_prefix.q8 (int8 blocks + scales) and
out_prefix.json (tensor table). With --check it also synthesises a sentence with the original and the
rebuilt model and prints the difference.
"""
import argparse, json, os
import numpy as np
import onnx
from onnx import numpy_helper, TensorProto

BLOCK = 256
MIN_SIZE = 4096


def pack(path, prefix):
    """skel = the original .onnx with the big weights zeroed (gzips to ~1 MB); the page writes the
    rebuilt float32 values back at their byte offsets."""
    raw = bytearray(open(path, "rb").read())
    m = onnx.load(path)
    table, q_parts, off_q = [], [], 0
    for t in m.graph.initializer:
        if t.data_type != TensorProto.FLOAT or not t.raw_data:
            continue
        a = numpy_helper.to_array(t).astype(np.float32).ravel()
        if a.size < MIN_SIZE:
            continue
        rd = bytes(t.raw_data)
        pos = raw.find(rd)
        assert pos >= 0 and raw.find(rd, pos + 1) < 0, t.name
        n = a.size
        pad = (-n) % BLOCK
        blocks = np.concatenate([a, np.zeros(pad, np.float32)]).reshape(-1, BLOCK)
        scale = np.abs(blocks).max(axis=1) / 127.0
        scale[scale == 0] = 1.0
        q = np.clip(np.round(blocks / scale[:, None]), -127, 127).astype(np.int8)
        qb = q.tobytes() + scale.astype(np.float32).tobytes()
        table.append({"name": t.name, "n": int(n), "file_offset": pos, "q_offset": off_q, "blocks": int(blocks.shape[0])})
        q_parts.append(qb)
        raw[pos:pos + len(rd)] = bytes(len(rd))
        off_q += len(qb)
    with open(prefix + ".skel.onnx", "wb") as fh:
        fh.write(raw)
    with open(prefix + ".q8", "wb") as fh:
        for qb in q_parts:
            fh.write(qb)
    json.dump({"block": BLOCK, "size": len(raw), "tensors": table}, open(prefix + ".json", "w"))
    return prefix


def unpack_to_onnx(prefix, out_path):
    """Python twin of the page's rebuild (used by --check)."""
    meta = json.load(open(prefix + ".json"))
    q = open(prefix + ".q8", "rb").read()
    raw = bytearray(open(prefix + ".skel.onnx", "rb").read())
    B = meta["block"]
    for info in meta["tensors"]:
        nb = info["blocks"]
        qa = np.frombuffer(q, np.int8, nb * B, info["q_offset"]).reshape(nb, B).astype(np.float32)
        sc = np.frombuffer(q, np.float32, nb, info["q_offset"] + nb * B)
        a = (qa * sc[:, None]).ravel()[:info["n"]].astype(np.float32).tobytes()
        raw[info["file_offset"]:info["file_offset"] + len(a)] = a
    open(out_path, "wb").write(raw)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("onnx")
    ap.add_argument("prefix")
    ap.add_argument("--check", metavar="CONFIG_JSON")
    a = ap.parse_args()
    pack(a.onnx, a.prefix)
    sizes = {s: os.path.getsize(a.prefix + s) for s in (".skel.onnx", ".q8")}
    print("packed:", sizes, "original:", os.path.getsize(a.onnx))
    if a.check:
        import shutil, tempfile, wave
        from piper import PiperVoice, SynthesisConfig
        tmp = tempfile.mkdtemp()
        rebuilt = os.path.join(tmp, "rebuilt.onnx")
        unpack_to_onnx(a.prefix, rebuilt)
        shutil.copy(a.check, rebuilt + ".json")
        text = "Hello, Player. I have green, fresh emeralds for you." if "en_" in a.onnx else "Hallo Reisender! Ich habe frische Smaragde für dich."
        outs = []
        for p, cfgp in ((a.onnx, a.check), (rebuilt, rebuilt + ".json")):
            v = PiperVoice.load(p, cfgp)
            w = os.path.join(tmp, os.path.basename(p) + ".wav")
            with wave.open(w, "wb") as wf:
                v.synthesize_wav(text, wf, syn_config=SynthesisConfig(noise_scale=0.0, noise_w_scale=0.0))
            with wave.open(w) as wf:
                outs.append(np.frombuffer(wf.readframes(wf.getnframes()), np.int16).astype(np.float64))
            print("wrote", w)
        n = min(map(len, outs))
        x, y = outs[0][:n], outs[1][:n]
        print("length", len(outs[0]), len(outs[1]), "SNR dB", 10 * np.log10((x ** 2).sum() / (((x - y) ** 2).sum() + 1e-9)))


if __name__ == "__main__":
    main()
