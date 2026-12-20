#!/usr/bin/env bash
# Breachboard lab host firewall (remediation 1.1). Installed as /usr/local/sbin/breachboard-lab-firewall.
#
#   apply  - (re)create the rules; idempotent
#   check  - verify every rule is present, re-apply if not, write the status file the Lab API reads
#   remove - delete the rules (for uninstall only)
#
# Lab networks are Docker internal bridges on /24s of LAB_SUBNET_POOL (default 10.213.0.0/20).
# INPUT:       drop everything from the pool to the VM itself (gateway IP, internal IP, any port).
# DOCKER-USER: allow traffic only within one /24; drop everything else into or out of the pool.
set -euo pipefail

POOL="${LAB_SUBNET_POOL:-10.213.0.0/20}"
STATUS_DIR=/run/breachboard-lab
STATUS_FILE="$STATUS_DIR/firewall.json"
IN_CHAIN=BREACHBOARD-LAB-IN
FWD_CHAIN=BREACHBOARD-LAB-FWD

subnets() {  # every /24 in the pool
  python3 - "$POOL" <<'PY'
import ipaddress, sys
for net in ipaddress.ip_network(sys.argv[1]).subnets(new_prefix=24):
    print(net)
PY
}

ensure_chain() { iptables -N "$1" 2>/dev/null || true; }

apply() {
  ensure_chain DOCKER-USER          # Docker creates it too; harmless if it already exists
  ensure_chain "$IN_CHAIN"
  ensure_chain "$FWD_CHAIN"

  iptables -F "$IN_CHAIN"
  iptables -A "$IN_CHAIN" -j DROP
  iptables -C INPUT -s "$POOL" -j "$IN_CHAIN" 2>/dev/null || iptables -I INPUT 1 -s "$POOL" -j "$IN_CHAIN"

  iptables -F "$FWD_CHAIN"
  while read -r net; do
    iptables -A "$FWD_CHAIN" -s "$net" -d "$net" -j RETURN
  done < <(subnets)
  iptables -A "$FWD_CHAIN" -j DROP
  for dir in -s -d; do
    iptables -C DOCKER-USER "$dir" "$POOL" -j "$FWD_CHAIN" 2>/dev/null \
      || iptables -I DOCKER-USER 1 "$dir" "$POOL" -j "$FWD_CHAIN"
  done
}

missing_rules() {  # prints one line per missing rule
  iptables -C INPUT -s "$POOL" -j "$IN_CHAIN" 2>/dev/null || echo "INPUT -s $POOL -j $IN_CHAIN"
  iptables -C "$IN_CHAIN" -j DROP 2>/dev/null || echo "$IN_CHAIN DROP"
  for dir in -s -d; do
    iptables -C DOCKER-USER "$dir" "$POOL" -j "$FWD_CHAIN" 2>/dev/null || echo "DOCKER-USER $dir $POOL -j $FWD_CHAIN"
  done
  iptables -C "$FWD_CHAIN" -j DROP 2>/dev/null || echo "$FWD_CHAIN DROP"
  # The first rule in INPUT that matches the pool must be ours (nothing may ACCEPT it earlier).
  first=$(iptables -S INPUT | grep -n -- "-s $POOL" | head -1 | cut -d: -f2- || true)
  [ "$first" = "-A INPUT -s $POOL -j $IN_CHAIN" ] || echo "INPUT rule is not first for $POOL"
}

write_status() {  # $1 = ok (true/false), rest = missing rules
  local ok="$1"; shift
  install -d -m 755 "$STATUS_DIR"
  python3 - "$STATUS_FILE" "$ok" "$POOL" "$@" <<'PY'
import json, os, sys, time
path, ok, pool, missing = sys.argv[1], sys.argv[2] == "true", sys.argv[3], sys.argv[4:]
tmp = path + ".tmp"
with open(tmp, "w") as f:
    json.dump({"ok": ok, "pool": pool, "missing": missing, "checked_at": time.time()}, f)
os.chmod(tmp, 0o644)
os.replace(tmp, path)
PY
}

check() {
  mapfile -t missing < <(missing_rules)
  if [ "${#missing[@]}" -gt 0 ]; then
    echo "missing: ${missing[*]}; re-applying" >&2
    apply
    mapfile -t missing < <(missing_rules)
  fi
  if [ "${#missing[@]}" -eq 0 ]; then
    write_status true
    echo "ok"
  else
    write_status false "${missing[@]}"
    echo "FAILED: ${missing[*]}" >&2
    return 1
  fi
}

remove() {
  iptables -D INPUT -s "$POOL" -j "$IN_CHAIN" 2>/dev/null || true
  for dir in -s -d; do iptables -D DOCKER-USER "$dir" "$POOL" -j "$FWD_CHAIN" 2>/dev/null || true; done
  for chain in "$IN_CHAIN" "$FWD_CHAIN"; do iptables -F "$chain" 2>/dev/null || true; iptables -X "$chain" 2>/dev/null || true; done
  write_status false "rules removed"
}

case "${1:-}" in
  apply) apply && check ;;
  check) check ;;
  remove) remove ;;
  *) echo "usage: $0 apply|check|remove" >&2; exit 2 ;;
esac
