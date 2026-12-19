"""BACKEND_SHARED_SECRET: the hosted API only answers requests forwarded by the signed-in web app."""

import dataclasses

import pytest

SECRET = "test-shared-secret"


@pytest.fixture()
def gated(api_module, monkeypatch):
    monkeypatch.setattr(api_module, "settings", dataclasses.replace(api_module.settings, backend_shared_secret=SECRET))
    return api_module


def test_open_when_no_secret_is_configured(client, arch):
    assert client.post("/api/analyze", json={"architecture": arch}).status_code == 200


def test_probes_stay_open(gated, client):
    for path in ("/", "/health", "/ready"):
        assert client.get(path).status_code == 200


@pytest.mark.parametrize("headers", [{}, {"X-Backend-Key": "wrong"}, {"X-Backend-Key": ""}])
def test_requests_without_the_secret_are_refused(gated, client, arch, headers):
    response = client.post("/api/analyze", json={"architecture": arch}, headers=headers)
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "unauthorized"


def test_docs_are_not_public(gated, client):
    assert client.get("/docs").status_code == 401
    assert client.get("/openapi.json").status_code == 401


def test_requests_with_the_secret_pass(gated, client, arch):
    response = client.post("/api/analyze", json={"architecture": arch}, headers={"X-Backend-Key": SECRET, "X-User-Id": "user_1"})
    assert response.status_code == 200


def test_rate_limit_is_per_signed_in_user(gated, client, arch, monkeypatch):
    from ratelimit import RateLimiter

    monkeypatch.setattr(gated, "rate_limiter", RateLimiter(1))
    alice = {"X-Backend-Key": SECRET, "X-User-Id": "alice"}
    bob = {"X-Backend-Key": SECRET, "X-User-Id": "bob"}
    assert client.post("/api/analyze", json={"architecture": arch}, headers=alice).status_code == 200
    assert client.post("/api/analyze", json={"architecture": arch}, headers=alice).status_code == 429
    # Same address, different user: not affected by Alice's limit.
    assert client.post("/api/analyze", json={"architecture": arch}, headers=bob).status_code == 200


def test_user_header_is_ignored_without_the_secret(api_module):
    from starlette.requests import Request

    scope = {"type": "http", "headers": [(b"x-user-id", b"mallory")], "client": ("1.2.3.4", 1)}
    assert api_module._client_key(Request(scope), verified=False) == "ip:1.2.3.4"
    assert api_module._client_key(Request(scope), verified=True) == "user:mallory"
