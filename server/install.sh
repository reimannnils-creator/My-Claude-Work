#!/bin/bash
# Installiert die Sprach-API auf Debian/Ubuntu. Aufruf im entpackten Paket:  sudo bash install.sh <hostname>
# Erneutes Ausführen aktualisiert Programm und Modell; der Schlüssel bleibt erhalten.
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Bitte mit sudo starten"; exit 1; }
HOST=${1:?Hostname fehlt}
cd "$(dirname "$0")"
Z=/opt/sprachki; ENVF=/etc/sprachki.env; CF=/etc/caddy/Caddyfile
export DEBIAN_FRONTEND=noninteractive
if ! command -v caddy >/dev/null && ss -ltnH '( sport = :80 or sport = :443 )' | grep -q .; then
  echo "Port 80 oder 443 ist schon belegt - Abbruch, nichts geändert:"; ss -ltnp '( sport = :80 or sport = :443 )'; exit 1
fi
apt-get update -qq
apt-get install -y -qq python3 python3-venv caddy curl openssl >/dev/null
id sprachki >/dev/null 2>&1 || useradd --system --home "$Z" --shell /usr/sbin/nologin sprachki
mkdir -p "$Z"
rm -rf "$Z/sprachki" "$Z/modell"
cp -r sprachki modell_final requirements.txt "$Z/"; mv "$Z/modell_final" "$Z/modell"
[ -x "$Z/venv/bin/python" ] || python3 -m venv "$Z/venv"
"$Z/venv/bin/pip" install -q -r "$Z/requirements.txt"
chown -R root:root "$Z"; chmod -R a+rX "$Z"
if [ ! -f "$ENVF" ]; then
  # key.sha256 aus dem Paket verwenden, sonst neuen Schlüssel erzeugen und einmal anzeigen
  if [ -s key.sha256 ]; then S=$(cat key.sha256); else K="sk-sprachki-$(openssl rand -hex 24)"; S=$(printf %s "$K" | sha256sum | cut -d' ' -f1); echo "DEIN SCHLÜSSEL: $K"; fi
  (umask 077; printf 'SPRACHKI_KEY_SHA256=%s\nSPRACHKI_MODELL=%s\n' "$S" "$Z/modell" > "$ENVF")
fi
cat > /etc/systemd/system/sprachki.service <<U
[Unit]
Description=SprachKI API
After=network.target
[Service]
User=sprachki
WorkingDirectory=$Z
EnvironmentFile=$ENVF
Environment=PYTHONDONTWRITEBYTECODE=1
ExecStart=$Z/venv/bin/python -m sprachki.server
Restart=always
RestartSec=3
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
[Install]
WantedBy=multi-user.target
U
if ! grep -q "sprachki" "$CF" 2>/dev/null; then
  # Die mitgelieferte Beispielseite ersetzen, eine eigene Konfiguration nur ergänzen
  [ -f "$CF" ] && cp "$CF" "$CF.vor-sprachki"
  if grep -q "/usr/share/caddy" "$CF" 2>/dev/null; then : > "$CF"; fi
  printf '\n# sprachki\n%s {\n\trequest_body {\n\t\tmax_size 64KB\n\t}\n\treverse_proxy 127.0.0.1:8801\n}\n' "$HOST" >> "$CF"
fi
caddy validate --config "$CF" --adapter caddyfile >/dev/null 2>&1 || { echo "Caddyfile ungültig"; exit 1; }
if command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; fi
systemctl daemon-reload
systemctl enable -q sprachki caddy
systemctl restart sprachki caddy
for i in $(seq 60); do curl -fs http://127.0.0.1:8801/health >/dev/null && break; sleep 1; done
curl -fs http://127.0.0.1:8801/health || { journalctl -u sprachki -n 30 --no-pager; exit 1; }
echo; for i in $(seq 30); do curl -fs "https://$HOST/health" && { echo; echo "Fertig: https://$HOST"; exit 0; }; sleep 2; done
echo "Dienst läuft, HTTPS antwortet noch nicht (Firewall beim Anbieter, Port 80/443?):"; journalctl -u caddy -n 15 --no-pager; exit 1
