"""Verkleinert ONNX-Modelle für die Offline-HTML-Version.

- fp16: große float32-Gewichte als float16 speichern, im Modell per Cast zurück auf float32
  (Rechnung bleibt float32 → läuft überall, Qualität praktisch unverändert, Datei halb so groß)
- q8:   dynamische 8-Bit-Quantisierung (nur für Modelle, die das vertragen, z. B. ISNet)
"""

from __future__ import annotations

import sys

import numpy as np
import onnx
from onnx import TensorProto, helper, numpy_helper


def to_fp16_weights(src: str, dst: str, min_elems: int = 1024) -> None:
    model = onnx.load(src)
    g = model.graph
    new_inits, casts = [], []
    for init in g.initializer:
        if init.data_type == TensorProto.FLOAT and int(np.prod(init.dims or [1])) >= min_elems:
            arr = numpy_helper.to_array(init).astype(np.float16)
            half = numpy_helper.from_array(arr, init.name + "__fp16")
            new_inits.append(half)
            casts.append(helper.make_node("Cast", [half.name], [init.name], to=TensorProto.FLOAT,
                                          name=init.name + "__cast"))
        else:
            new_inits.append(init)
    del g.initializer[:]
    g.initializer.extend(new_inits)
    nodes = list(g.node)
    del g.node[:]
    g.node.extend(casts + nodes)
    onnx.save(model, dst)


def to_q8(src: str, dst: str) -> None:
    from onnxruntime.quantization import QuantType, quantize_dynamic

    quantize_dynamic(src, dst, weight_type=QuantType.QUInt8)


if __name__ == "__main__":
    mode, src, dst = sys.argv[1:4]
    (to_fp16_weights if mode == "fp16" else to_q8)(src, dst)
