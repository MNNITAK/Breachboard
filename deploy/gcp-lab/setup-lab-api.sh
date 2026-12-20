#!/usr/bin/env bash
# Runs ON the VM as root: installs the lab control API behind Caddy (automatic HTTPS).
#   sudo bash setup-lab-api.sh <domain>
# Expects /tmp/lab-api.tar.gz (docker-orchestrator, docker-components/attacker, deploy/gcp-lab/lab-firewall.sh,
# lab/tests; see README "Install or update it"). On first
# install also /tmp/lab-api.env (LAB_SHARED_SECRET=...); on updates the existing secret is kept.
set -euo pipefail
DOMAIN="${1:?usage: setup-lab-api.sh <domain>}"
LAB=/opt/insightx-lab
export DEBIAN_FRONTEND=noninteractive

echo "--> Packages (Caddy, Python venv)"
apt-get update -qq
apt-get install -y -qq caddy python3-venv >/dev/null

echo "--> Service user (in the docker group, no login shell)"
id insightx-lab >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin insightx-lab
usermod -aG docker insightx-lab

echo "--> Code"
tar -xzf /tmp/lab-api.tar.gz -C "$LAB"
for d in "$LAB"/docker-components/*/; do mkdir -p "$d/data"; chown insightx-lab: "$d/data"; done

echo "--> Python dependencies, pinned (docker-orchestrator/requirements.txt), in $LAB/venv"
[ -x "$LAB/venv/bin/python" ] || python3 -m venv "$LAB/venv"
"$LAB/venv/bin/pip" install -q --disable-pip-version-check -r "$LAB/docker-orchestrator/requirements.txt"

echo "--> Attacker image (runs each attack on the lab's internal network only)"
docker build -q -t insightx/attacker "$LAB/docker-components/attacker" >/dev/null
docker image prune -f >/dev/null

echo "--> Host firewall for lab networks (remediation 1.1): applied now, at boot, whenever Docker"
echo "    restarts, and before the Lab API starts; checked every minute"
install -m 755 "$LAB/deploy/gcp-lab/lab-firewall.sh" /usr/local/sbin/breachboard-lab-firewall
cat > /etc/systemd/system/breachboard-lab-firewall.service <<'UNIT'
[Unit]
Description=Breachboard lab host firewall (drop lab networks to the host and between labs)
After=docker.service
PartOf=docker.service

[Service]
Type=oneshot
RemainAfterExit=yes
ExecStart=/usr/local/sbin/breachboard-lab-firewall apply
ExecReload=/usr/local/sbin/breachboard-lab-firewall apply

[Install]
WantedBy=docker.service multi-user.target
UNIT
cat > /etc/systemd/system/breachboard-lab-firewall-check.service <<'UNIT'
[Unit]
Description=Verify (and re-apply) the Breachboard lab firewall; writes /run/breachboard-lab/firewall.json
After=docker.service

[Service]
Type=oneshot
ExecStart=/usr/local/sbin/breachboard-lab-firewall check
UNIT
cat > /etc/systemd/system/breachboard-lab-firewall-check.timer <<'UNIT'
[Unit]
Description=Check the Breachboard lab firewall every minute

[Timer]
OnBootSec=30s
OnUnitActiveSec=60s
AccuracySec=5s

[Install]
WantedBy=timers.target
UNIT

echo "--> Reaper (remediation 1.2): removes labelled lab resources older than 20 minutes, every 5 minutes,"
echo "    independent of the Lab API"
cat > /etc/systemd/system/breachboard-lab-reaper.service <<UNIT
[Unit]
Description=Remove Breachboard lab containers, networks and volumes older than 20 minutes
After=docker.service
Requires=docker.service

[Service]
Type=oneshot
User=insightx-lab
Group=insightx-lab
SupplementaryGroups=docker
WorkingDirectory=$LAB/docker-orchestrator
ExecStart=$LAB/venv/bin/python $LAB/docker-orchestrator/lab_reaper.py
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
UNIT
cat > /etc/systemd/system/breachboard-lab-reaper.timer <<'UNIT'
[Unit]
Description=Run the Breachboard lab reaper every 5 minutes

[Timer]
OnBootSec=2min
OnUnitActiveSec=5min
AccuracySec=10s

[Install]
WantedBy=timers.target
UNIT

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
After=docker.service network-online.target breachboard-lab-firewall.service
Requires=docker.service breachboard-lab-firewall.service

[Service]
User=insightx-lab
Group=insightx-lab
SupplementaryGroups=docker
WorkingDirectory=$LAB/docker-orchestrator
EnvironmentFile=/etc/insightx-lab/lab-api.env
# "+" runs as root: re-apply and verify the firewall every time the API starts.
ExecStartPre=+/usr/local/sbin/breachboard-lab-firewall apply
ExecStart=$LAB/venv/bin/python -m uvicorn lab_api:app --host 127.0.0.1 --port 8090 --no-server-header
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
systemctl enable --now breachboard-lab-firewall.service breachboard-lab-firewall-check.timer \
  breachboard-lab-reaper.timer >/dev/null
systemctl enable --now insightx-lab-api >/dev/null
systemctl restart insightx-lab-api
systemctl reload caddy || systemctl restart caddy
sleep 3
systemctl is-active insightx-lab-api caddy
curl -fsS http://127.0.0.1:8090/health && echo
