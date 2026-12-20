#!/usr/bin/env bash
# Two-account test for the Lab API (remediation 1.8). Run on the lab VM as root:
#   sudo bash lab/tests/two_account_test.sh
# User A starts a real lab. User B, using A's environment id, tries to read it, list and run
# attacks on it, and delete it. Every attempt must be refused (404) and A's lab must survive.
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"
PY=/opt/insightx-lab/venv/bin/python
as() { local user=$1; shift; LAB_USER="$user" "$PY" "$HERE/labcall.py" "$@"; }
status_code() {  # HTTP status for user $1, method $2, path $3, body $4
  local out; out=$(LAB_USER="$1" "$PY" - "$2" "$3" "${4:-}" <<'PY'
import os, sys, urllib.request, urllib.error
sys.path.insert(0, "/opt/insightx-lab/docker-orchestrator")
import gateway_token
secret = [l.split("=", 1)[1].strip() for l in open("/etc/insightx-lab/lab-api.env") if l.startswith("LAB_SHARED_SECRET=")][0]
method, path, body = sys.argv[1], sys.argv[2], sys.argv[3].encode()
user = os.environ["LAB_USER"]
req = urllib.request.Request("http://127.0.0.1:8090" + path, data=body or None, method=method, headers={
    "X-User-Id": user, "Content-Type": "application/json",
    gateway_token.TOKEN_HEADER: gateway_token.make_token(secret, method, path, user, body)})
try:
    print(urllib.request.urlopen(req, timeout=200).status)
except urllib.error.HTTPError as e:
    print(e.code)
PY
); echo "$out"; }

fail=0
expect() {  # description, expected, actual
  if [ "$2" = "$3" ]; then echo "PASS  $1 -> $3"; else echo "FAIL  $1: expected $2, got $3"; fail=1; fi
}

ENV=$(as user_A POST /lab/environments \
  '{"architecture":{"nodes":[{"id":"w","type":"web_server","name":"Web"},{"id":"d","type":"mysql_database","name":"DB"}]}}' \
  | python3 -c 'import json,sys; print(json.load(sys.stdin)["environment"]["environment_id"])')
echo "user_A started $ENV"

expect "B reads A's lab"            404 "$(status_code user_B GET /lab/environments/$ENV)"
expect "B lists attacks on A's lab" 404 "$(status_code user_B GET /lab/environments/$ENV/attacks)"
expect "B attacks A's lab"          404 "$(status_code user_B POST /lab/environments/$ENV/attacks '{"attack_id":"port_scan"}')"
expect "B deletes A's lab"          404 "$(status_code user_B DELETE /lab/environments/$ENV)"
expect "B starts a second lab"      409 "$(status_code user_B POST /lab/environments '{"architecture":{"nodes":[{"id":"w","type":"web_server"}]}}')"
B_STATUS=$(as user_B GET /lab/status | python3 -c 'import json,sys; d=json.load(sys.stdin); print(d["mine"], d["environment"])')
expect "B's status hides A's lab"   "False None" "$B_STATUS"
expect "A's lab still exists"       200 "$(status_code user_A GET /lab/environments/$ENV)"
expect "A can attack own lab"       200 "$(status_code user_A POST /lab/environments/$ENV/attacks '{"attack_id":"port_scan"}')"
expect "A deletes own lab"          200 "$(status_code user_A DELETE /lab/environments/$ENV)"
echo "RESULT: $([ $fail = 0 ] && echo PASS || echo FAIL)"
exit $fail
