#!/usr/bin/env python3
"""
asc_sign_multi.py – wie asc_sign.py (Lotse), aber für mehrere Bundle-IDs in einem Lauf (App + Widget-Erweiterung):
legt Bundle-IDs an (falls neu), ein Apple-Distribution-Zertifikat nur für diesen Lauf und je Bundle-ID ein App-Store-Profil.

  prepare <arbeitsordner> <bundle-id> [<bundle-id> ...]  -> dist.key, dist.cer, profile-0.mobileprovision, profile-1..., state.json
  cleanup <arbeitsordner>                                -> löscht die Profile und widerruft das Zertifikat dieses Laufs (IDs aus state.json)

Umgebung: ASC_KEY_FILE (Pfad zur .p8), ASC_KEY_ID, ASC_ISSUER_ID. Benötigt: pip install pyjwt cryptography
Gibt nie Schlüssel oder Profilinhalte aus.
"""
import base64, json, os, subprocess, sys, time, urllib.error, urllib.request
import jwt

API = "https://api.appstoreconnect.apple.com/v1"


def token():
    key = open(os.environ["ASC_KEY_FILE"]).read()
    now = int(time.time())
    return jwt.encode({"iss": os.environ["ASC_ISSUER_ID"], "iat": now, "exp": now + 900, "aud": "appstoreconnect-v1"},
                      key, algorithm="ES256", headers={"kid": os.environ["ASC_KEY_ID"], "typ": "JWT"})


def call(method, path, body=None):
    req = urllib.request.Request(API + path, method=method, data=json.dumps(body).encode() if body else None,
                                 headers={"Authorization": "Bearer " + token(), "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            raw = r.read()
            return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        detail = e.read().decode(errors="replace")
        try:
            errs = json.loads(detail).get("errors", [])
            detail = " | ".join(f"{x.get('title')}: {x.get('detail')}" for x in errs) or detail
        except Exception:
            pass
        raise SystemExit(f"App Store Connect {e.code} bei {method} {path}: {detail[:600]}")


def bundle_id(identifier):
    found = call("GET", f"/bundleIds?filter[identifier]={identifier}&limit=200")["data"]
    bid = next((b["id"] for b in found if b["attributes"]["identifier"] == identifier), None)
    if bid:
        print(f"Bundle-ID vorhanden: {identifier}")
        return bid
    name = "bettervok " + identifier.split(".")[-1] + " ci"
    bid = call("POST", "/bundleIds", {"data": {"type": "bundleIds", "attributes": {
        "identifier": identifier, "name": name, "platform": "IOS"}}})["data"]["id"]
    print(f"Bundle-ID angelegt: {identifier}")
    return bid


def prepare(work, bundles):
    os.makedirs(work, exist_ok=True)
    ids = [bundle_id(b) for b in bundles]
    ssl = "/usr/bin/openssl" if os.path.exists("/usr/bin/openssl") else "openssl"
    key, csr = os.path.join(work, "dist.key"), os.path.join(work, "dist.csr")
    subprocess.run([ssl, "genrsa", "-out", key, "2048"], check=True, capture_output=True)
    subprocess.run([ssl, "req", "-new", "-key", key, "-subj", "/CN=better-vok CI/", "-out", csr], check=True, capture_output=True)
    existing = call("GET", "/certificates?filter[certificateType]=DISTRIBUTION&limit=200")["data"]
    print(f"Vorhandene Apple-Distribution-Zertifikate: {len(existing)}")
    cert = call("POST", "/certificates", {"data": {"type": "certificates", "attributes": {
        "certificateType": "DISTRIBUTION", "csrContent": open(csr).read()}}})["data"]
    open(os.path.join(work, "dist.cer"), "wb").write(base64.b64decode(cert["attributes"]["certificateContent"]))
    print("Apple-Distribution-Zertifikat erstellt.")
    state = {"certificate": cert["id"], "profiles": []}
    json.dump(state, open(os.path.join(work, "state.json"), "w"))
    stamp = time.strftime("%Y%m%d%H%M%S")
    for i, (bundle, bid) in enumerate(zip(bundles, ids)):
        name = f"BVCI {i} {stamp}"
        prof = call("POST", "/profiles", {"data": {"type": "profiles",
            "attributes": {"name": name, "profileType": "IOS_APP_STORE"},
            "relationships": {"bundleId": {"data": {"type": "bundleIds", "id": bid}},
                              "certificates": {"data": [{"type": "certificates", "id": cert["id"]}]}}}})["data"]
        open(os.path.join(work, f"profile-{i}.mobileprovision"), "wb").write(base64.b64decode(prof["attributes"]["profileContent"]))
        state["profiles"].append({"id": prof["id"], "name": name, "uuid": prof["attributes"]["uuid"], "bundle": bundle, "file": f"profile-{i}.mobileprovision"})
        json.dump(state, open(os.path.join(work, "state.json"), "w"))
        print(f"Profil erstellt: {name} für {bundle}")


def cleanup(work):
    path = os.path.join(work, "state.json")
    if not os.path.exists(path):
        print("Nichts aufzuräumen (kein state.json).")
        return
    state = json.load(open(path))
    failed = False
    for p in state.get("profiles", []):
        try:
            call("DELETE", f"/profiles/{p['id']}")
            print(f"Profil gelöscht: {p['name']}")
        except SystemExit as e:
            failed = True
            print(f"WARNUNG: {e}")
    if state.get("certificate"):
        try:
            call("DELETE", f"/certificates/{state['certificate']}")
            print("Zertifikat dieses Laufs widerrufen.")
        except SystemExit as e:
            failed = True
            print(f"WARNUNG: {e}")
    if failed:
        raise SystemExit("Aufräumen nicht vollständig – bitte im Developer-Portal prüfen.")


if __name__ == "__main__":
    if len(sys.argv) >= 4 and sys.argv[1] == "prepare": prepare(sys.argv[2], sys.argv[3:])
    elif len(sys.argv) == 3 and sys.argv[1] == "cleanup": cleanup(sys.argv[2])
    else: raise SystemExit("Aufruf: asc_sign_multi.py prepare <arbeitsordner> <bundle-id>... | cleanup <arbeitsordner>")
