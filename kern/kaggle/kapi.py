"""Sparsame Kaggle-Steuerung (REST unter www.kaggle.com/api/v1) mit Rückoff bei HTTP 429.

Funktionen: status, push, upload_dataset, wait_done, log_text, output_files, download_output.
Wichtig: Kaggle sperrt die Kernel-API bei zu vielen Anfragen für längere Zeit.
Deshalb fragt `wait_done` nur alle `poll` Sekunden (Standard 10 min) und wartet
bei 429 automatisch länger.
"""
from __future__ import annotations

import json
import os
import sys
import time
import urllib.error
import urllib.request
from typing import Dict, List, Optional

API = "https://www.kaggle.com/api/v1"
USER = os.environ.get("KAGGLE_USER", "cubeddreki")
TPU_IMAGE = "gcr.io/kaggle-private-byod/python-tpuvm@sha256:23e6d70013b4c5544818e7f85cfb09493f2bc6f156cae94f16c7e546c76f9165"
GPU_IMAGE = "gcr.io/kaggle-private-byod/python@sha256:fc720c15545eb096a510e1f085b17fc118387a007599424d953a4f327b71cacf"


def _log(msg: str) -> None:
    print(time.strftime("%H:%M:%S"), msg, flush=True)


def _req(path: str, body: Optional[Dict] = None, method: Optional[str] = None, timeout: int = 120,
         max_wait: float = 6 * 3600) -> Dict:
    """Eine Anfrage; bei 429 mit wachsender Pause erneut (bis max_wait Sekunden)."""
    url = path if path.startswith("http") else API + path
    data = json.dumps(body).encode() if body is not None else None
    waited, pause = 0.0, 300.0
    while True:
        req = urllib.request.Request(url, data=data, method=method or ("POST" if data else "GET"),
                                     headers={"Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return json.loads(r.read().decode() or "{}")
        except urllib.error.HTTPError as e:
            if e.code == 429 and waited < max_wait:
                _log(f"Kaggle drosselt (429) - warte {pause / 60:.0f} min")
                time.sleep(pause)
                waited += pause
                pause = min(pause * 1.5, 1800)
                continue
            raise RuntimeError(f"HTTP {e.code} für {path}: {e.read().decode()[:300]}") from None


def quota() -> Dict:
    return _req("/kernels.KernelsApiService/GetAcceleratorQuotaStatistics", {})


def upload_dataset(slug: str, path: str, license_name: str = "apache-2.0", poll: float = 20,
                   timeout_s: float = 1800) -> str:
    """Eine Datei als neuen privaten Datensatz hochladen und warten, bis er bereit ist. Gibt "<nutzer>/<slug>"
    zurück (als dataset_sources für push)."""
    size = os.path.getsize(path)
    blob = _req("/blobs.BlobApiService/StartBlobUpload",
                {"type": "DATASET", "name": os.path.basename(path), "contentLength": size,
                 "lastModifiedEpochSeconds": int(os.path.getmtime(path))})
    with open(path, "rb") as f:  # Datei wird gestreamt; die Ziel-URL trägt ihre Berechtigung selbst
        req = urllib.request.Request(blob["createUrl"], data=f, method="PUT",
                                     headers={"Content-Length": str(size), "Content-Type": "application/octet-stream"})
        with urllib.request.urlopen(req, timeout=3600) as r:
            r.read()
    _log(f"hochgeladen: {path} ({size / 1e6:.0f} MB)")
    res = _req("/datasets.DatasetApiService/CreateDataset",
               {"ownerSlug": USER, "slug": slug, "title": slug, "licenseName": license_name, "isPrivate": True,
                "files": [{"token": blob["token"]}]})
    if res.get("error"):
        raise RuntimeError(f"Datensatz nicht angelegt: {res}")
    t0 = time.time()
    while True:
        try:
            st = _req("/datasets.DatasetApiService/GetDatasetStatus", {"ownerSlug": USER, "datasetSlug": slug})
        except RuntimeError as e:
            if "HTTP 403" not in str(e):
                raise
            _log(f"Status von {slug} nicht abfragbar (403) - angelegt, Verarbeitung nicht geprüft")
            return f"{USER}/{slug}"
        if str(st.get("status", "")).lower() == "ready":
            _log(f"Datensatz bereit: {USER}/{slug}")
            return f"{USER}/{slug}"
        if time.time() - t0 > timeout_s:
            raise RuntimeError(f"Datensatz {slug} nicht bereit: {st}")
        time.sleep(poll)


def status(slug: str) -> Dict:
    return _req(f"/kernels/status?userName={USER}&kernelSlug={slug}")


def push(slug: str, script_path: str, acc: str = "cpu", kernel_sources: Optional[List[str]] = None,
         dataset_sources: Optional[List[str]] = None, internet: bool = True) -> Dict:
    body = {"slug": f"{USER}/{slug}", "newTitle": slug, "text": open(script_path, encoding="utf-8").read(),
            "language": "python", "kernelType": "script", "isPrivate": True, "enableInternet": internet,
            "enableGpu": acc == "gpu", "enableTpu": acc == "tpu",
            "datasetDataSources": dataset_sources or [], "competitionDataSources": [],
            "kernelDataSources": [s if "/" in s else f"{USER}/{s}" for s in (kernel_sources or [])],
            "modelDataSources": [], "categoryIds": []}
    if acc == "tpu":
        body.update(machineShape="TpuV5E8", dockerImage=TPU_IMAGE)
    elif acc == "gpu":
        body.update(machineShape="NvidiaTeslaT4", dockerImage=GPU_IMAGE)
    r = _req("/kernels/push", body)
    if r.get("error") or r.get("invalidKernelSources") or r.get("invalidDatasetSources"):
        raise RuntimeError(f"Push fehlgeschlagen: {r}")
    _log(f"gestartet: {slug} (Version {r.get('versionNumber')}, {acc})")
    return r


def wait_done(slug: str, poll: float = 600, timeout_h: float = 13) -> str:
    """Wartet, bis der Kernel fertig ist. Rückgabe: 'complete', 'error' oder 'cancelAcknowledged'."""
    t0 = time.time()
    time.sleep(min(poll, 120))
    while time.time() - t0 < timeout_h * 3600:
        st = status(slug)
        s = st.get("status", "")
        if s in ("complete", "error", "cancelAcknowledged", "cancelRequested"):
            _log(f"{slug}: {s} {st.get('failureMessage') or ''}")
            return s
        time.sleep(poll)
    return "timeout"


def log_text(slug: str) -> str:
    r = _req(f"/kernels/output?userName={USER}&kernelSlug={slug}")
    log = r.get("log") or ""
    try:
        return "".join(x.get("data", "") for x in json.loads(log))
    except ValueError:
        return log


def output_files(slug: str) -> List[Dict]:
    r = _req(f"/kernels/output?userName={USER}&kernelSlug={slug}")
    return r.get("files", [])


def download_output(slug: str, names: List[str], dest: str) -> List[str]:
    """Lädt ausgewählte Ausgabedateien (signierte URLs auf www.kaggleusercontent.com)."""
    os.makedirs(dest, exist_ok=True)
    got = []
    for f in output_files(slug):
        fn = f.get("fileName", "")
        if any(fn == n or fn.endswith("/" + n) or fn.startswith(n.rstrip("*")) and n.endswith("*") for n in names):
            p = os.path.join(dest, fn)
            os.makedirs(os.path.dirname(p), exist_ok=True)
            with urllib.request.urlopen(f["url"], timeout=600) as r, open(p + ".part", "wb") as out:
                while True:
                    b = r.read(1 << 22)
                    if not b:
                        break
                    out.write(b)
            os.replace(p + ".part", p)
            got.append(p)
            _log(f"geladen: {fn}")
    return got


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "quota"
    if cmd == "quota":
        print(json.dumps(quota(), indent=1))
    elif cmd == "status":
        print(status(sys.argv[2]))
    elif cmd == "log":
        print(log_text(sys.argv[2])[-int(sys.argv[3]) if len(sys.argv) > 3 else -5000:])
    elif cmd == "files":
        for f in output_files(sys.argv[2]):
            print(f.get("fileName"), f.get("size", ""))
