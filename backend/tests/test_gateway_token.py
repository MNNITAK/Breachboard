"""Remediation 1.5: short-lived signed gateway tokens instead of a static shared secret.

The web app signs every forwarded request: HMAC-SHA256 over method, path and query, user id,
body hash, timestamp and a single-use nonce. The API refuses missing, expired, future-dated,
wrongly signed, tampered and replayed tokens. The static X-Backend-Key header is no longer accepted.
"""

import dataclasses
import hashlib
import hmac
import json

import pytest

import gateway_token
import shared_store

SECRET = "test-shared-secret"

# Cross-language test vector: client/src/my-next-app/tests/gatewayToken.test.ts checks the same value.
VECTOR = {
    "secret": "vector-secret",
    "ts": 1700000000,
    "nonce": "0123456789abcdef0123456789abcdef",
    "method": "POST",
    "path": "/api/analyze?x=1",
    "user": "user_1",
    "body": b'{"a":1}',
}
VECTOR_SIGNATURE = "c96f4f983f4e85082118dcdd70960abf1f49e683bdd44ba67717e41cb0edcbe8"


def reference_signature(v):
    canonical = "\n".join(["v1", str(v["ts"]), v["nonce"], v["method"], v["path"], v["user"],
                           hashlib.sha256(v["body"]).hexdigest()])
    return hmac.new(v["secret"].encode(), canonical.encode(), hashlib.sha256).hexdigest()


def test_signature_matches_the_documented_canonical_form():
    v = VECTOR
    token = gateway_token.make_token(v["secret"], v["method"], v["path"], v["user"], v["body"],
                                     now=v["ts"], nonce=v["nonce"])
    assert token == "v1.%d.%s.%s" % (v["ts"], v["nonce"], reference_signature(v))
    # Fixed value so the TypeScript signer can be checked against the same bytes.
    assert reference_signature(v) == VECTOR_SIGNATURE


# ------------------------------------------------------------------ through the API

@pytest.fixture()
def gated(api_module, monkeypatch):
    monkeypatch.setattr(api_module, "settings", dataclasses.replace(api_module.settings, backend_shared_secret=SECRET))
    monkeypatch.setattr(api_module, "store", shared_store.MemoryStore())
    return api_module


def signed(path, body, user="user_1", secret=SECRET, method="POST", **kwargs):
    raw = json.dumps(body).encode()
    token = gateway_token.make_token(secret, method, path, user, raw, **kwargs)
    return {"content": raw, "headers": {"Content-Type": "application/json", "X-User-Id": user,
                                        gateway_token.TOKEN_HEADER: token}}


def test_valid_token_is_accepted(gated, client, arch):
    assert client.post("/api/analyze", **signed("/api/analyze", {"architecture": arch})).status_code == 200


def test_missing_token_is_refused(gated, client, arch):
    response = client.post("/api/analyze", json={"architecture": arch}, headers={"X-User-Id": "user_1"})
    assert response.status_code == 401


def test_static_shared_secret_is_no_longer_accepted(gated, client, arch):
    response = client.post("/api/analyze", json={"architecture": arch},
                           headers={"X-Backend-Key": SECRET, "X-User-Id": "user_1"})
    assert response.status_code == 401


def test_expired_token_is_refused(gated, client, arch):
    import time

    request = signed("/api/analyze", {"architecture": arch}, now=time.time() - gateway_token.MAX_AGE_SECONDS - 5)
    assert client.post("/api/analyze", **request).status_code == 401


def test_future_dated_token_is_refused(gated, client, arch):
    import time

    request = signed("/api/analyze", {"architecture": arch}, now=time.time() + 300)
    assert client.post("/api/analyze", **request).status_code == 401


def test_token_signed_with_the_wrong_key_is_refused(gated, client, arch):
    request = signed("/api/analyze", {"architecture": arch}, secret="not-the-secret")
    assert client.post("/api/analyze", **request).status_code == 401


def test_replayed_token_is_refused(gated, client, arch):
    request = signed("/api/analyze", {"architecture": arch})
    assert client.post("/api/analyze", **request).status_code == 200
    replay = client.post("/api/analyze", **request)
    assert replay.status_code == 401
    assert "replay" in replay.json()["error"]["message"].lower()


def test_changing_the_user_breaks_the_signature(gated, client, arch):
    request = signed("/api/analyze", {"architecture": arch}, user="alice")
    request["headers"]["X-User-Id"] = "mallory"
    assert client.post("/api/analyze", **request).status_code == 401


def test_changing_the_body_breaks_the_signature(gated, client, arch):
    request = signed("/api/analyze", {"architecture": arch})
    request["content"] = request["content"].replace(b"Acme", b"Evil")
    assert client.post("/api/analyze", **request).status_code == 401


def test_token_for_another_path_is_refused(gated, client, arch):
    request = signed("/api/healing", {"architecture": arch})
    assert client.post("/api/analyze", **request).status_code == 401


def test_probes_stay_open(gated, client):
    for path in ("/", "/health", "/ready"):
        assert client.get(path).status_code == 200


def test_docs_are_not_public(gated, client):
    assert client.get("/docs").status_code == 401
    assert client.get("/openapi.json").status_code == 401


def test_user_header_is_ignored_without_a_valid_token(api_module):
    from starlette.requests import Request

    scope = {"type": "http", "headers": [(b"x-user-id", b"mallory")], "client": ("1.2.3.4", 1)}
    assert api_module._client_key(Request(scope), verified=False) == "ip:1.2.3.4"
    assert api_module._client_key(Request(scope), verified=True) == "user:mallory"
