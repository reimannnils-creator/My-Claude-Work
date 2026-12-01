// Prüfung von App-Store-Transaktionen (StoreKit 2, signiertes JWS mit x5c-Kette bis zur Apple Root CA G3).

// SHA-256-Fingerabdruck der „Apple Root CA - G3“ (öffentliches Apple-Zertifikat).
const APPLE_ROOT_G3_SHA256 = "63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179";

export const PRODUCTS = {
  "strawmind.plus.monthly": { plan: "plus", months: 1 },
  "strawmind.plus.yearly": { plan: "plus", months: 12 },
  "strawmind.pro.monthly": { plan: "pro", months: 1 },
  "strawmind.pro.yearly": { plan: "pro", months: 12 },
  "strawmind.business.monthly": { plan: "business", months: 1 },
  "strawmind.business.yearly": { plan: "business", months: 12 },
};

const b64url = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=")), (c) => c.charCodeAt(0));
const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

// Minimaler DER-Leser
function readTLV(bytes, pos) {
  const tag = bytes[pos];
  let len = bytes[pos + 1];
  let hdr = 2;
  if (len & 0x80) {
    const n = len & 0x7f;
    len = 0;
    for (let i = 0; i < n; i++) len = (len << 8) | bytes[pos + 2 + i];
    hdr = 2 + n;
  }
  return { tag, start: pos, hdr, len, end: pos + hdr + len, value: bytes.subarray(pos + hdr, pos + hdr + len) };
}
function children(bytes) {
  const out = [];
  let p = 0;
  while (p < bytes.length) { const t = readTLV(bytes, p); out.push(t); p = t.end; }
  return out;
}
function oid(bytes) {
  const parts = [Math.floor(bytes[0] / 40), bytes[0] % 40];
  let v = 0;
  for (let i = 1; i < bytes.length; i++) { v = (v << 7) | (bytes[i] & 0x7f); if (!(bytes[i] & 0x80)) { parts.push(v); v = 0; } }
  return parts.join(".");
}

function parseCert(der) {
  const cert = readTLV(der, 0);
  const [tbs, sigAlg, sigVal] = children(cert.value);
  const tbsBytes = cert.value.subarray(tbs.start, tbs.end);
  const algOid = oid(children(sigAlg.value)[0].value);
  const sig = sigVal.value.subarray(1); // erstes Byte = ungenutzte Bits
  // SubjectPublicKeyInfo finden: in TBS das Element mit SEQ{SEQ{OID ecPublicKey,...},BITSTRING}
  const tbsKids = children(tbs.value);
  let spki = null;
  let curve = null;
  for (const k of tbsKids) {
    if (k.tag !== 0x30) continue;
    const inner = children(k.value);
    if (inner.length === 2 && inner[0].tag === 0x30 && inner[1].tag === 0x03) {
      const algKids = children(inner[0].value);
      if (algKids[0]?.tag === 0x06 && oid(algKids[0].value) === "1.2.840.10045.2.1") {
        spki = tbs.value.subarray(k.start, k.end);
        const c = algKids[1] && oid(algKids[1].value);
        curve = c === "1.3.132.0.34" ? "P-384" : c === "1.2.840.10045.3.1.7" ? "P-256" : null;
      }
    }
  }
  const hash = algOid === "1.2.840.10045.4.3.3" ? "SHA-384" : algOid === "1.2.840.10045.4.3.2" ? "SHA-256" : null;
  return { tbs: tbsBytes, sig, hash, spki: spki ? new Uint8Array(spki) : null, curve };
}

function derSigToRaw(sig, size) {
  const seq = readTLV(sig, 0);
  const [r, s] = children(seq.value);
  const fix = (v) => {
    let b = v.value;
    while (b.length > size && b[0] === 0) b = b.subarray(1);
    const out = new Uint8Array(size);
    out.set(b, size - b.length);
    return out;
  };
  const raw = new Uint8Array(size * 2);
  raw.set(fix(r), 0);
  raw.set(fix(s), size);
  return raw;
}

async function importKey(parsed) {
  return crypto.subtle.importKey("spki", parsed.spki, { name: "ECDSA", namedCurve: parsed.curve }, false, ["verify"]);
}

async function verifyCertSignedBy(child, issuer) {
  const key = await importKey(issuer);
  const size = issuer.curve === "P-384" ? 48 : 32;
  return crypto.subtle.verify({ name: "ECDSA", hash: child.hash }, key, derSigToRaw(child.sig, size), child.tbs);
}

export async function verifyJws(jws) {
  const [h, p, s] = String(jws || "").split(".");
  if (!h || !p || !s) throw new Error("Ungültiges JWS");
  const header = JSON.parse(new TextDecoder().decode(b64url(h)));
  if (header.alg !== "ES256" || !Array.isArray(header.x5c) || header.x5c.length < 3) throw new Error("Unerwartetes Signaturformat");
  const ders = header.x5c.map(b64);
  const rootHash = hex(await crypto.subtle.digest("SHA-256", ders[ders.length - 1]));
  if (rootHash !== APPLE_ROOT_G3_SHA256) throw new Error("Zertifikatskette endet nicht bei Apple");
  const certs = ders.map(parseCert);
  for (let i = 0; i < certs.length - 1; i++) {
    if (!(await verifyCertSignedBy(certs[i], certs[i + 1]))) throw new Error("Zertifikatskette ungültig");
  }
  const leafKey = await importKey(certs[0]);
  const ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, leafKey, b64url(s), new TextEncoder().encode(`${h}.${p}`));
  if (!ok) throw new Error("Signatur ungültig");
  return JSON.parse(new TextDecoder().decode(b64url(p)));
}

// Aus der Nutzer-ID abgeleitete UUID, die die App als appAccountToken mitschickt.
export function accountToken(userId) {
  const h = String(userId).toLowerCase().replace(/[^0-9a-f]/g, "").padEnd(32, "0").slice(0, 32);
  // 24 Hex-Zeichen der ID vollständig übernehmen, Versions- und Varianten-Nibble einfügen.
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(12, 15)}-8${h.slice(15, 18)}-${h.slice(18, 30)}`;
}
