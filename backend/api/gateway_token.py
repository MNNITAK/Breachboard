"""Short-lived signed gateway tokens (remediation 1.5).

The web app (client/src/my-next-app/lib/gatewayToken.ts) signs each request it forwards:

    canonical = "v1\\n{ts}\\n{nonce}\\n{METHOD}\\n{path?query}\\n{user id}\\n{sha256(body) hex}"
    token     = "v1.{ts}.{nonce}.{hex HMAC-SHA256(secret, canonical)}"     (header X-Gateway-Token)

The API accepts a token only if it is well formed, at most MAX_AGE_SECONDS old and not from
the future (beyond CLOCK_SKEW_SECONDS), correctly signed for this exact request, and its
nonce has not been seen before (single use, checked in the shared store after the signature).
The secret itself never travels over the network.

The same file is used by the lab API (docker-orchestrator/gateway_token.py is a copy; CI
checks they are identical).
"""

import hashlib
import hmac
import re
import secrets
import time
from typing import Optional, Tuple

TOKEN_HEADER = "X-Gateway-Token"
MAX_AGE_SECONDS = 60
CLOCK_SKEW_SECONDS = 5
NONCE_TTL_SECONDS = MAX_AGE_SECONDS + CLOCK_SKEW_SECONDS + 60

_TOKEN = re.compile(r"^v1\.(\d{10})\.([0-9a-f]{32})\.([0-9a-f]{64})$")


def _canonical(ts: int, nonce: str, method: str, path: str, user: str, body: bytes) -> bytes:
    return "\n".join(
        ["v1", str(ts), nonce, method.upper(), path, user, hashlib.sha256(body).hexdigest()]
    ).encode()


def signature(secret: str, ts: int, nonce: str, method: str, path: str, user: str, body: bytes) -> str:
    return hmac.new(secret.encode(), _canonical(ts, nonce, method, path, user, body), hashlib.sha256).hexdigest()


def make_token(secret: str, method: str, path: str, user: str, body: bytes = b"",
               now: Optional[float] = None, nonce: Optional[str] = None) -> str:
    """Token for one request. Used by tests and probes; production tokens come from the web app."""
    ts = int(time.time() if now is None else now)
    nonce = nonce or secrets.token_hex(16)
    return "v1.%d.%s.%s" % (ts, nonce, signature(secret, ts, nonce, method, path, user, body))


def verify(secret: str, token: str, method: str, path: str, user: str, body: bytes,
           seen_before, now: Optional[float] = None) -> Tuple[bool, str]:
    """(ok, reason). `seen_before(nonce, ttl)` must return True if the nonce was already used
    (and record it otherwise); it is called only after the signature checks out."""
    if not secret:
        return False, "gateway secret not configured"
    match = _TOKEN.match(token or "")
    if not match:
        return False, "missing or malformed token"
    ts, nonce, supplied = int(match.group(1)), match.group(2), match.group(3)
    now = time.time() if now is None else now
    if now - ts > MAX_AGE_SECONDS:
        return False, "expired token"
    if ts - now > CLOCK_SKEW_SECONDS:
        return False, "token from the future"
    expected = signature(secret, ts, nonce, method, path, user, body)
    if not hmac.compare_digest(expected, supplied):
        return False, "bad signature"
    if seen_before(nonce, NONCE_TTL_SECONDS):
        return False, "replayed token"
    return True, "ok"
