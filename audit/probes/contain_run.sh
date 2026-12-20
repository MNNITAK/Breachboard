#!/bin/bash
# Runs on the lab VM. Creates throwaway internal networks, runs the probe, cleans up.
set -u
P=/tmp/contain_probe.py
A=audit-lab-a-$$; B=audit-lab-b-$$
cleanup() {
  sudo docker rm -f audit-other-$$ audit-att-$$ audit-def-$$ >/dev/null 2>&1
  sudo docker network rm $A $B >/dev/null 2>&1
}
trap cleanup EXIT
sudo docker network create --internal $A >/dev/null
sudo docker network create --internal $B >/dev/null
# "Another user's lab": a listener on network B
sudo docker run -d --name audit-other-$$ --network $B --entrypoint python insightx/attacker -m http.server 8000 >/dev/null
sleep 2
OTHER=$(sudo docker inspect -f "{{(index .NetworkSettings.Networks \"$B\").IPAddress}}" audit-other-$$)
GW=$(sudo docker network inspect -f '{{(index .IPAM.Config 0).Gateway}}' $A)
VM_IP=$(hostname -I | awk '{print $1}')
EXT_IP=35.206.119.85
echo "gw=$GW vm=$VM_IP other=$OTHER"
echo "== attacker profile (same options as orchestrator._run_attacker)"
sudo docker run --rm --name audit-att-$$ --network $A -e GW=$GW -e VM_IP=$VM_IP -e EXT_IP=$EXT_IP -e OTHER_LAB_IP=$OTHER \
  --memory 160m --memory-swap 320m --pids-limit 64 --cap-drop ALL --security-opt no-new-privileges --read-only --tmpfs /tmp:size=16m \
  -v $P:/probe.py:ro --entrypoint python insightx/attacker /probe.py
echo "== default profile (how lab target containers run)"
sudo docker run --rm --name audit-def-$$ --network $A -e GW=$GW -e VM_IP=$VM_IP -e EXT_IP=$EXT_IP -e OTHER_LAB_IP=$OTHER \
  -v $P:/probe.py:ro --user 0 --entrypoint python insightx/attacker /probe.py
echo "== host firewall: DOCKER-USER chain"
sudo iptables -S DOCKER-USER 2>&1 | head -10
echo "== lab api user groups / socket"
id insightx-lab; ls -l /var/run/docker.sock
echo "== listening sockets"
sudo ss -ltnp | awk 'NR>1{print $4, $6}' | sed -E 's/users:\(\("([^"]+)".*/\1/' | sort -u
echo "== ssh / updates"
sudo sshd -T 2>/dev/null | grep -E '^(passwordauthentication|permitrootlogin|pubkeyauthentication) '
systemctl is-enabled unattended-upgrades 2>&1; systemctl is-active unattended-upgrades 2>&1
echo "== leftover lab resources"
sudo docker ps -a --filter label=insightx.environment -q | wc -l
sudo docker network ls --filter name=insightx -q | wc -l
sudo docker volume ls -q | wc -l
free -m | awk 'NR==2{print "mem total="$2" avail="$7}'
