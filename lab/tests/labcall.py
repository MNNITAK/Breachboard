#!/usr/bin/env python3
"""Call the Lab API on loopback the way the web app does: signed gateway token, user id.

Usage (on the VM, as root so it can read the secret):
  labcall.py METHOD PATH [JSON_BODY]        prints the response body; exit 1 on HTTP >= 400
Environment: LAB_URL (default http://127.0.0.1:8090), LAB_USER (default lab-test),
LAB_ENV_FILE (default /etc/insightx-lab/lab-api.env). The secret is never printed.
"""
import json
import os
import sys
import urllib.error
import urllib.request

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "docker-orchestrator"))
import gateway_token  # noqa: E402


def secret() -> str:
    with open(os.environ.get("LAB_ENV_FILE", "/etc/insightx-lab/lab-api.env")) as handle:
        for line in handle:
            if line.startswith("LAB_SHARED_SECRET="):
                return line.split("=", 1)[1].strip()
    raise SystemExit("LAB_SHARED_SECRET not found")


def main() -> int:
    method, path = sys.argv[1].upper(), sys.argv[2]
    body = sys.argv[3].encode() if len(sys.argv) > 3 else b""
    user = os.environ.get("LAB_USER", "lab-test")
    token = gateway_token.make_token(secret(), method, path, user, body)
    request = urllib.request.Request(
        os.environ.get("LAB_URL", "http://127.0.0.1:8090") + path, data=body or None, method=method,
        headers={"X-User-Id": user, gateway_token.TOKEN_HEADER: token, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(request, timeout=200) as response:
            print(response.read().decode())
            return 0
    except urllib.error.HTTPError as exc:
        print(exc.read().decode())
        return 1


if __name__ == "__main__":
    sys.exit(main())
