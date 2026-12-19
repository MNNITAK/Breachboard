#!/usr/bin/env bash
# Runs ON the VM as root: installs the lab control API behind Caddy (automatic HTTPS).
#   sudo bash setup-lab-api.sh <domain>
# Expects /tmp/lab-api.tar.gz (docker-orchestrator and docker-components/attacker). On first
# install also /tmp/lab-api.env (LAB_SHARED_SECRET=...); on updates the existing secret is kept.
set -euo pipefail
DOMAIN="${1:?usage: setup-lab-api.sh <domain>}"
LAB=/opt/insightx-lab
export DEBIAN_FRONTEND=noninteractive

echo "--> Packages (Caddy, FastAPI, Uvicorn from Debian)"
apt-get update -qq
apt-get install -y -qq caddy python3-fastapi python3-uvicorn >/dev/null

echo "--> Service user (in the docker group, no login shell)"
id insightx-lab >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin insightx-lab
usermod -aG docker insightx-lab

echo "--> Code"
tar -xzf /tmp/lab-api.tar.gz -C "$LAB"
for d in "$LAB"/docker-components/*/; do mkdir -p "$d/data"; chown insightx-lab: "$d/data"; done

echo "--> Attacker image (runs each attack on the lab's internal network only)"
docker build -q -t insightx/attacker "$LAB/docker-components/attacker" >/dev/null
docker image prune -f >/dev/null

echo "--> Settings (secret readable by root only; systemd passes it to the service)"
install -d -m 700 /etc/insightx-lab
if [ -f /tmp/lab-api.env ]; then
  install -m 600 /tmp/lab-api.env /etc/insightx-lab/lab-api.env
  cat >> /etc/insightx-lab/lab-api.env <<'ENV'
LAB_PUBLISH_PORTS=false
LAB_INTERNAL_NETWORK=true
LAB_MEMORY_LIMITS=database_server=320m,user_workstation=200m,firewall=96m,web_server=64m
LAB_ENV_TTL_SECONDS=900
ENV
elif [ ! -f /etc/insightx-lab/lab-api.env ]; then
  echo "No /tmp/lab-api.env and no existing settings: provide LAB_SHARED_SECRET first." >&2
  exit 1
fi
grep -q '^LAB_INTERNAL_NETWORK=' /etc/insightx-lab/lab-api.env || echo 'LAB_INTERNAL_NETWORK=true' >> /etc/insightx-lab/lab-api.env
rm -f /tmp/lab-api.env /tmp/lab-api.tar.gz

cat > /etc/systemd/system/insightx-lab-api.service <<UNIT
[Unit]
Description=InsightX lab control API
After=docker.service network-online.target
Requires=docker.service

[Service]
User=insightx-lab
Group=insightx-lab
SupplementaryGroups=docker
WorkingDirectory=$LAB/docker-orchestrator
EnvironmentFile=/etc/insightx-lab/lab-api.env
ExecStart=/usr/bin/python3 -m uvicorn lab_api:app --host 127.0.0.1 --port 8090 --no-server-header
Restart=on-failure
RestartSec=5
NoNewPrivileges=true
ProtectSystem=strict
ReadWritePaths=$LAB/docker-components /run/docker.sock
ProtectHome=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
UNIT

echo "--> Caddy: HTTPS for $DOMAIN, proxy to the API on loopback"
cat > /etc/caddy/Caddyfile <<CADDY
$DOMAIN {
	encode gzip
	request_body {
		max_size 1MB
	}
	header {
		Strict-Transport-Security "max-age=31536000"
		X-Content-Type-Options nosniff
		-Server
	}
	reverse_proxy 127.0.0.1:8090
}
CADDY

systemctl daemon-reload
systemctl enable --now insightx-lab-api >/dev/null
systemctl restart insightx-lab-api
systemctl reload caddy || systemctl restart caddy
sleep 3
systemctl is-active insightx-lab-api caddy
curl -fsS http://127.0.0.1:8090/health && echo
