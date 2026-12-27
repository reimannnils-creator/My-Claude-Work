"""Push a Kaggle script kernel via the REST API (www.kaggle.com/api/v1), with full control over accelerator and image."""
import json, os, sys, urllib.request, argparse
TPU_IMAGE = "gcr.io/kaggle-private-byod/python-tpuvm@sha256:23e6d70013b4c5544818e7f85cfb09493f2bc6f156cae94f16c7e546c76f9165"
GPU_IMAGE = "gcr.io/kaggle-private-byod/python@sha256:fc720c15545eb096a510e1f085b17fc118387a007599424d953a4f327b71cacf"
ap = argparse.ArgumentParser()
ap.add_argument("slug"); ap.add_argument("script")
ap.add_argument("--acc", choices=["tpu", "gpu", "cpu"], default="cpu")
ap.add_argument("--kernel-src", action="append", default=[])
ap.add_argument("--dataset-src", action="append", default=[])
ap.add_argument("--no-internet", action="store_true")
a = ap.parse_args()
USER = os.environ.get("KAGGLE_USER", "cubeddreki")
a.kernel_src = [s if "/" in s else f"{USER}/{s}" for s in a.kernel_src]  # ohne Nutzer: eigener Kernel
body = {"slug": USER + "/" + a.slug, "newTitle": a.slug, "text": open(a.script).read(), "language": "python",
        "kernelType": "script", "isPrivate": True, "enableInternet": not a.no_internet,
        "enableGpu": a.acc == "gpu", "enableTpu": a.acc == "tpu",
        "datasetDataSources": a.dataset_src, "competitionDataSources": [], "kernelDataSources": a.kernel_src,
        "modelDataSources": [], "categoryIds": []}
if a.acc == "tpu":
    body["machineShape"] = "TpuV5E8"; body["dockerImage"] = TPU_IMAGE
elif a.acc == "gpu":
    body["machineShape"] = "NvidiaTeslaT4"; body["dockerImage"] = GPU_IMAGE
req = urllib.request.Request("https://www.kaggle.com/api/v1/kernels/push", data=json.dumps(body).encode(),
                             headers={"Content-Type": "application/json"}, method="POST")
try:
    r = urllib.request.urlopen(req, timeout=120); d = json.loads(r.read().decode())
    print(json.dumps({k: d.get(k) for k in ("ref", "versionNumber", "error", "invalidKernelSources", "invalidDatasetSources")}))
    if d.get("error") or d.get("invalidKernelSources") or d.get("invalidDatasetSources"):
        sys.exit(1)  # sonst startet der Kernel still ohne diese Eingaben
except urllib.error.HTTPError as e:
    print("ERR", e.code, e.read().decode()[:2000]); sys.exit(1)
