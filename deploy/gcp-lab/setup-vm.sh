#!/usr/bin/env bash
# Runs ON the VM (as root), called by create-vm.sh while the VM briefly has internet access.
# Adds swap, installs Docker, unpacks the lab and builds its four images, so the lab
# can run afterwards with no internet access at all.
set -euo pipefail

LAB=/opt/insightx-lab
OWNER="${SUDO_USER:-$(logname 2>/dev/null || echo root)}"

echo "--> 2 GB swap (the e2-micro has 1 GB of RAM)"
if ! swapon --show | grep -q /swapfile; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile >/dev/null
  swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi
echo 'vm.swappiness=10' > /etc/sysctl.d/90-insightx-lab.conf
sysctl -q --system

echo "--> Docker"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -y -q --no-install-recommends docker.io python3-docker python3-yaml ca-certificates
mkdir -p /etc/docker
cat > /etc/docker/daemon.json <<'JSON'
{ "log-driver": "local", "log-opts": { "max-size": "10m", "max-file": "2" } }
JSON
systemctl enable --now docker
systemctl restart docker
usermod -aG docker "$OWNER" || true

echo "--> Lab files in $LAB"
mkdir -p "$LAB"
tar -xzf /tmp/insightx-lab.tar.gz -C "$LAB"
chown -R "$OWNER": "$LAB"

echo "--> Building images (one at a time to stay within memory)"
build() { echo "    $2"; docker build -q -t "$2" "$LAB/docker-components/$1" >/dev/null; }
build web_server       insightx/vulnerable-nginx
build database_server  insightx/vulnerable-mysql
build firewall         insightx/virtual-firewall
build user_workstation insightx/vulnerable-workstation
build attacker         insightx/attacker
docker builder prune -af >/dev/null

echo "--> Lab settings for every login shell"
cat > /etc/profile.d/insightx-lab.sh <<'ENV'
# Lab ports listen on loopback only; reach them through an SSH tunnel.
export LAB_BIND_HOST=127.0.0.1
# Memory caps sized for a 1 GB VM with 2 GB swap.
export LAB_MEMORY_LIMITS="database_server=320m,user_workstation=200m,firewall=96m,web_server=64m"
ENV

rm -f /tmp/insightx-lab.tar.gz
docker images --format '    {{.Repository}}:{{.Tag}}  {{.Size}}' | grep insightx
free -m
