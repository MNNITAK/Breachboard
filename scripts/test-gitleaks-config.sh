#!/usr/bin/env bash
# Tests .gitleaks.toml against fake secrets generated at run time (none are stored in the repo).
#
# MUST be caught:  GitHub token, Groq key (inline in Markdown too), MongoDB URI with a password.
# MUST be ignored: placeholders and the known fake values in the intentionally vulnerable lab.
#
# Usage: scripts/test-gitleaks-config.sh [path-to-gitleaks]   (exit 0 = all cases pass)
set -euo pipefail

GITLEAKS="${1:-gitleaks}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CONFIG="$ROOT/.gitleaks.toml"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

rand() { LC_ALL=C tr -dc 'A-Za-z0-9' </dev/urandom | head -c "$1"; }

fail=0
# check <name> <expect: caught|ignored> <relative path> <content>
check() {
  local name="$1" expect="$2" path="$3" content="$4" repo="$WORK/$1"
  mkdir -p "$repo/$(dirname "$path")"
  git -C "$repo" init -q
  printf '%s\n' "$content" >"$repo/$path"
  git -C "$repo" add -A
  git -C "$repo" -c user.name=t -c user.email=t@example.invalid commit -qm case
  local got=ignored
  if ! "$GITLEAKS" git "$repo" --config "$CONFIG" --redact --no-banner --log-level error >/dev/null 2>&1; then
    got=caught
  fi
  if [ "$got" = "$expect" ]; then
    echo "PASS  $name ($expect)"
  else
    echo "FAIL  $name: expected $expect, got $got"
    fail=1
  fi
}

# --- must be caught -----------------------------------------------------------
check github-token        caught  repo_check/.env        "GITHUB_TOKEN=ghp_$(rand 36)"
check groq-env            caught  test_1/.env            "GROQ_API_KEY=gsk_$(rand 52)"
check groq-markdown       caught  backend/README.md      "- **API Key**: \`gsk_$(rand 52)\`"
check mongodb-srv         caught  .env.local             "MONGODB_URI=mongodb+srv://appuser:$(rand 20)@cluster0.abcde.mongodb.net/app"
check mongodb-plain       caught  config.py              "DB = 'mongodb://root:$(rand 16)@10.0.0.5:27017/admin'"

# --- must be ignored ----------------------------------------------------------
check mongodb-placeholder ignored info.md                "mongodb+srv://h9:<db_password>@h9.example.mongodb.net/"
check env-example         ignored .env.example           "MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>/db"
check your-api-key        ignored HEALING_TROUBLESHOOTING.md 'curl https://api.groq.com/openai/v1/models -H "Authorization: Bearer YOUR_API_KEY"'
check lab-sk-test         ignored docker-components/web_server/webapp/index.html "const stripeKey = 'sk_test_12345abcdefghijklmnop';"
check lab-session-token   ignored docker-components/web_server/webapp/index.html "                session_token: 'abc123def456ghi789',"
check lab-payment-key     ignored docker-components/database_server/init/01-init.sql "('payment_gateway_key', 'pk_test_123456789', TRUE),"
check jwt-header-example  ignored test_1/attack.json     '"session_token_issued": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."'

exit $fail
