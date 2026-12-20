#!/usr/bin/env bash
# Lab lifecycle test (remediation 1.2). Run on the lab VM as root, ideally in the background:
#   sudo nohup bash lab/tests/lifecycle_test.sh > /var/tmp/lifecycle.log 2>&1 &
#
# Labs 1-9: create (web + database), run port_scan, delete through the Lab API.
# Lab 10:   create, then SIGKILL the Lab API and keep it stopped, so only the reaper
#           (breachboard-lab-reaper.timer) can clean up. Wait 25 minutes.
# CHECK 1:  zero lab containers, networks and new volumes.
# Labs 11-20 with the API restarted, then CHECK 2.
# Exit 0 only if both checks pass. The API is always restarted at the end.
set -u
KEY=$(grep '^LAB_SHARED_SECRET=' /etc/insightx-lab/lab-api.env | cut -d= -f2-)
B=http://127.0.0.1:8090
WAIT_SECONDS="${WAIT_SECONDS:-1500}"
api() { curl -s -m 200 -H "X-Lab-Key: $KEY" -H "X-User-Id: lifecycle-test" -H 'Content-Type: application/json' "$@"; }
ts() { date -u +%H:%M:%S; }
VOLUMES_AT_START=$(docker volume ls -q | sort)
trap 'systemctl start insightx-lab-api' EXIT

counts() {
  local new_volumes
  new_volumes=$(comm -13 <(echo "$VOLUMES_AT_START") <(docker volume ls -q | sort) | grep -c . || true)
  echo "containers=$(docker ps -aq --filter label=breachboard.lab_id | wc -l)" \
       "networks=$(docker network ls -q --filter label=breachboard.lab_id | wc -l)" \
       "new_volumes=$new_volumes"
}

one_lab() {  # $1 = lab number, $2 = "kill" to kill the API after creating
  local env
  env=$(api -X POST $B/lab/environments \
    -d '{"architecture":{"nodes":[{"id":"w","type":"web_server","name":"Web"},{"id":"d","type":"mysql_database","name":"DB"}]}}' \
    | python3 -c 'import json,sys; print(json.load(sys.stdin).get("environment",{}).get("environment_id",""))' 2>/dev/null)
  if [ -z "$env" ]; then echo "$(ts) lab $1: create FAILED"; return 1; fi
  if [ "${2:-}" = kill ]; then
    echo "$(ts) lab $1 ($env): created; killing the Lab API mid-lab"
    systemctl kill -s SIGKILL insightx-lab-api; sleep 1; systemctl stop insightx-lab-api
    echo "$(ts) lab $1: API state $(systemctl is-active insightx-lab-api); resources now: $(counts)"
    return 0
  fi
  api -X POST $B/lab/environments/$env/attacks -d '{"attack_id":"port_scan"}' >/dev/null
  api -X DELETE $B/lab/environments/$env >/dev/null
  echo "$(ts) lab $1 ($env): done; $(counts)"
}

check() {
  local c; c=$(counts); echo "$(ts) CHECK $1: $c"
  [ "$c" = "containers=0 networks=0 new_volumes=0" ]
}

fail=0
for i in $(seq 1 9); do one_lab "$i" || fail=1; done
one_lab 10 kill || fail=1
echo "$(ts) waiting ${WAIT_SECONDS}s with the Lab API down (reaper only)"
sleep "$WAIT_SECONDS"
journalctl -u breachboard-lab-reaper --since "-$((WAIT_SECONDS / 60 + 1))min" --no-pager -o cat | grep '^{' | grep -v '"containers": \[\], "networks": \[\], "volumes": \[\]' || true
check 1 || fail=1

systemctl start insightx-lab-api; sleep 5
for i in $(seq 11 20); do one_lab "$i" || fail=1; done
check 2 || fail=1
echo "$(ts) RESULT: $([ $fail = 0 ] && echo PASS || echo FAIL)"
exit $fail
