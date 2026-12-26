"""Live-Log eines laufenden Kaggle-Kernels lesen: python kaggle/watch.py SLUG [SEKUNDEN] [ZEILEN]"""
import json, os, sys, time, urllib.request
slug = sys.argv[1]
secs = float(sys.argv[2]) if len(sys.argv) > 2 else 100
n = int(sys.argv[3]) if len(sys.argv) > 3 else 12
user = os.environ.get("KAGGLE_USER", "cubeddreki")
st = json.loads(urllib.request.urlopen(f"https://www.kaggle.com/api/v1/kernels/status?userName={user}&kernelSlug={slug}", timeout=30).read())
print("Status:", st.get("status"), st.get("failureMessage", ""))
lines = []
t0 = time.time()
try:
    r = urllib.request.urlopen(f"https://www.kaggle.com/api/v1/kernels/logs/stream/{user}/{slug}", timeout=secs)
    ctype = r.headers.get("Content-Type", "")
    if "event-stream" not in ctype:
        data = json.loads(r.read().decode())
        lines = "".join(x.get("data", "") for x in data).splitlines()
    else:
        while time.time() - t0 < secs:
            raw = r.readline()
            if not raw:
                break
            raw = raw.decode("utf-8", "replace").strip()
            if raw.startswith("data: "):
                try:
                    d = json.loads(raw[6:])
                    lines += d.get("data", "").splitlines()
                except ValueError:
                    if "END_OF_LOG" in raw:
                        break
except Exception as e:
    lines.append(f"(Stream beendet: {type(e).__name__})")
lines = [l for l in lines if "socket.cpp" not in l and "errno: 97" not in l]
print("\n".join(lines[-n:]))
