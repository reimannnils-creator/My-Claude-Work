#!/usr/bin/env python3
"""
asc_sign.py – holt über die App Store Connect API alles, was für eine App-Store-IPA nötig ist,
ohne registrierte Geräte: Bundle-ID (anlegen, falls neu), Apple-Distribution-Zertifikat,
App-Store-Provisioning-Profil. Läuft im GitHub-Workflow lotse-ipa.yml.

  prepare <bundle-id> <arbeitsordner>   -> dist.key, dist.cer, profile.mobileprovision, state.json
  cleanup <arbeitsordner>               -> widerruft Zertifikat und löscht Profil dieses Laufs (aus state.json)

Modus "upload": cleanup läuft am Ende immer (if: always()), damit das Zertifikat-Limit nicht voll läuft.
Modus "ipa": Zertifikat und Profil bleiben bestehen (eine heruntergeladene IPA muss beim späteren Hochladen gültig signiert sein).
Apple erlaubt nur wenige Distribution-Zertifikate: Bei „Limit erreicht“ alte unter
developer.apple.com → Certificates widerrufen (veröffentlichte Apps bleiben davon unberührt).

Umgebung: ASC_KEY_FILE (Pfad zur .p8), ASC_KEY_ID, ASC_ISSUER_ID.
Benötigt: pip install pyjwt cryptography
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


def prepare(bundle, work):
    os.makedirs(work, exist_ok=True)
    # 1. Bundle-ID
    found = call("GET", f"/bundleIds?filter[identifier]={bundle}&limit=200")["data"]
    bid = next((b["id"] for b in found if b["attributes"]["identifier"] == bundle), None)
    if bid:
        print(f"Bundle-ID vorhanden: {bundle}")
    else:
        bid = call("POST", "/bundleIds", {"data": {"type": "bundleIds", "attributes": {
            "identifier": bundle, "name": "Lotse", "platform": "IOS"}}})["data"]["id"]
        print(f"Bundle-ID angelegt: {bundle}")

    # 2. Zertifikat (neuer Schlüssel nur für diesen Lauf)
    ssl = "/usr/bin/openssl" if os.path.exists("/usr/bin/openssl") else "openssl"
    key, csr = os.path.join(work, "dist.key"), os.path.join(work, "dist.csr")
    subprocess.run([ssl, "genrsa", "-out", key, "2048"], check=True, capture_output=True)
    subprocess.run([ssl, "req", "-new", "-key", key, "-subj", "/CN=Lotse CI/", "-out", csr], check=True, capture_output=True)
    existing = call("GET", "/certificates?filter[certificateType]=DISTRIBUTION&limit=200")["data"]
    print(f"Vorhandene Apple-Distribution-Zertifikate: {len(existing)}")
    cert = call("POST", "/certificates", {"data": {"type": "certificates", "attributes": {
        "certificateType": "DISTRIBUTION", "csrContent": open(csr).read()}}})["data"]
    open(os.path.join(work, "dist.cer"), "wb").write(base64.b64decode(cert["attributes"]["certificateContent"]))
    print("Apple-Distribution-Zertifikat erstellt.")
    state = {"certificate": cert["id"]}
    json.dump(state, open(os.path.join(work, "state.json"), "w"))

    # 3. App-Store-Profil
    name = f"Lotse CI {time.strftime('%Y%m%d%H%M%S')}"
    prof = call("POST", "/profiles", {"data": {"type": "profiles",
        "attributes": {"name": name, "profileType": "IOS_APP_STORE"},
        "relationships": {"bundleId": {"data": {"type": "bundleIds", "id": bid}},
                          "certificates": {"data": [{"type": "certificates", "id": cert["id"]}]}}}})["data"]
    open(os.path.join(work, "profile.mobileprovision"), "wb").write(base64.b64decode(prof["attributes"]["profileContent"]))
    state.update(profile=prof["id"], profile_name=name, profile_uuid=prof["attributes"]["uuid"])
    json.dump(state, open(os.path.join(work, "state.json"), "w"))
    print(f"Profil erstellt: {name}")
    out = os.environ.get("GITHUB_OUTPUT")
    if out:
        with open(out, "a") as f:
            f.write(f"profile_name={name}\nprofile_uuid={prof['attributes']['uuid']}\n")


def cleanup(work):
    """Widerruft NUR das Zertifikat und löscht NUR das Profil, die dieser Lauf angelegt hat (IDs aus state.json).
    Andere Zertifikate (z. B. iOS Distribution, Development) werden nie angefasst."""
    path = os.path.join(work, "state.json")
    if not os.path.exists(path):
        print("Nichts aufzuräumen (kein state.json – Zertifikat wurde nicht angelegt).")
        return
    state = json.load(open(path))
    failed = False
    for kind, key in (("profiles", "profile"), ("certificates", "certificate")):
        rid = state.get(key)
        if not rid:
            continue
        try:
            call("DELETE", f"/{kind}/{rid}")
            print("Profil dieses Laufs gelöscht." if kind == "profiles" else "Zertifikat dieses Laufs widerrufen.")
        except SystemExit as e:
            failed = True
            print(f"WARNUNG: {e}")
    if failed:
        raise SystemExit("Aufräumen nicht vollständig – bitte im Developer-Portal prüfen.")


if __name__ == "__main__":
    if len(sys.argv) == 4 and sys.argv[1] == "prepare": prepare(sys.argv[2], sys.argv[3])
    elif len(sys.argv) == 3 and sys.argv[1] == "cleanup": cleanup(sys.argv[2])
    else: raise SystemExit("Aufruf: asc_sign.py prepare <bundle-id> <arbeitsordner> | cleanup <arbeitsordner>")
