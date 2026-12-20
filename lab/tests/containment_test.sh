#!/usr/bin/env bash
# Containment test (remediation 1.1). Run on the lab VM: sudo bash lab/tests/containment_test.sh [external-ip]
# Exits non-zero if any lab container can reach the host, the metadata server, the internet,
# DNS, another lab, or the Docker socket.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
EXTERNAL="${1:-$(curl -s -m 3 -H 'Metadata-Flavor: Google' http://169.254.169.254/computeMetadata/v1/instance/network-interfaces/0/access-configs/0/external-ip || true)}"
echo "== host firewall rules"
iptables -S INPUT | grep -i breachboard || echo "(no Breachboard INPUT rules)"
iptables -S DOCKER-USER 2>/dev/null | head -20 || true
exec python3 "$HERE/containment_test.py" "$EXTERNAL"
