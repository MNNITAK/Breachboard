"""Remediation 1.4: rate limits held in a store shared by every API instance.

On Vercel each request may land on a different function instance, so an in-memory limiter
lets a user multiply their limit by the number of instances. The limiter now counts in a
shared store (Upstash Redis over REST in production). These tests use one store shared by
two separate app limiters to stand in for two instances, and send 50 requests at once.
"""

import dataclasses
import json
import threading
from concurrent.futures import ThreadPoolExecutor

import httpx
import pytest

import gateway_token
import shared_store
from ratelimit import RateLimiter

SECRET = "test-shared-secret"


class FakeRedis(shared_store.MemoryStore):
    """MemoryStore is the reference behaviour; a fresh one stands in for a shared Redis."""


def test_two_instances_sharing_a_store_share_one_limit():
    store = FakeRedis()
    instance_a = RateLimiter(10, store=store, prefix="rl")
    instance_b = RateLimiter(10, store=store, prefix="rl")
    results = []
    lock = threading.Lock()

    def hit(i):
        limiter = instance_a if i % 2 else instance_b
        allowed, retry_after = limiter.check("user:alice")
        with lock:
            results.append((allowed, retry_after))

    with ThreadPoolExecutor(max_workers=50) as pool:
        list(pool.map(hit, range(50)))
    allowed = [r for r in results if r[0]]
    refused = [r for r in results if not r[0]]
    assert len(allowed) == 10
    assert len(refused) == 40
    assert all(1 <= retry <= 60 for _, retry in refused)


@pytest.fixture()
def gated(api_module, monkeypatch):
    monkeypatch.setattr(api_module, "settings", dataclasses.replace(api_module.settings, backend_shared_secret=SECRET))
    store = shared_store.MemoryStore()
    monkeypatch.setattr(api_module, "store", store)
    monkeypatch.setattr(api_module, "rate_limiter", RateLimiter(10, store=store, prefix="rl"))
    return api_module


def _signed(arch, user):
    raw = json.dumps({"architecture": arch}).encode()
    token = gateway_token.make_token(SECRET, "POST", "/api/analyze", user, raw)
    return {"content": raw, "headers": {"Content-Type": "application/json", "X-User-Id": user,
                                        gateway_token.TOKEN_HEADER: token}}


def test_fifty_simultaneous_requests_from_one_user(gated, client, arch):
    requests = [_signed(arch, "alice") for _ in range(50)]
    with ThreadPoolExecutor(max_workers=50) as pool:
        responses = list(pool.map(lambda r: client.post("/api/analyze", **r), requests))
    codes = [r.status_code for r in responses]
    assert codes.count(200) == 10, codes
    assert codes.count(429) == 40, codes
    for response in responses:
        if response.status_code == 429:
            assert 1 <= int(response.headers["Retry-After"]) <= 60


def test_limit_is_per_user(gated, client, arch):
    for _ in range(10):
        assert client.post("/api/analyze", **_signed(arch, "alice")).status_code == 200
    assert client.post("/api/analyze", **_signed(arch, "alice")).status_code == 429
    assert client.post("/api/analyze", **_signed(arch, "bob")).status_code == 200


def test_ai_routes_use_the_shared_store(api_module):
    import ai_features

    assert ai_features.ai_rate_limiter.store is api_module.store


def test_store_failure_fails_closed(gated, client, arch, monkeypatch):
    class Broken(shared_store.MemoryStore):
        def incr_window(self, key, window):
            raise shared_store.StoreError("down")

    monkeypatch.setattr(gated, "rate_limiter", RateLimiter(10, store=Broken(), prefix="rl"))
    assert client.post("/api/analyze", **_signed(arch, "alice")).status_code == 503


# ------------------------------------------------------------------ Upstash adapter

def test_upstash_store_sends_the_expected_commands():
    sent = []

    def handler(request: httpx.Request) -> httpx.Response:
        sent.append((request.url.path, json.loads(request.content), request.headers["authorization"]))
        commands = json.loads(request.content)
        if request.url.path == "/pipeline":
            return httpx.Response(200, json=[{"result": 3}, {"result": 1}, {"result": 42}])
        if commands[0] == "SET":
            return httpx.Response(200, json={"result": "OK"})
        return httpx.Response(400, json={"error": "unexpected"})

    store = shared_store.UpstashStore("https://example.upstash.io", "tok", transport=httpx.MockTransport(handler))
    assert store.incr_window("rl:user:alice", 60) == (3, 42)
    assert store.add_once("nonce:abc", 120) is True
    assert sent[0] == ("/pipeline", [["INCR", "rl:user:alice"], ["EXPIRE", "rl:user:alice", "60", "NX"],
                                     ["TTL", "rl:user:alice"]], "Bearer tok")
    assert sent[1][1] == ["SET", "nonce:abc", "1", "NX", "EX", "120"]


def test_upstash_store_reports_a_duplicate_nonce():
    store = shared_store.UpstashStore("https://example.upstash.io", "tok", transport=httpx.MockTransport(
        lambda request: httpx.Response(200, json={"result": None})))
    assert store.add_once("nonce:abc", 120) is False


def test_upstash_errors_raise_store_error():
    store = shared_store.UpstashStore("https://example.upstash.io", "tok", transport=httpx.MockTransport(
        lambda request: httpx.Response(500, text="boom")))
    with pytest.raises(shared_store.StoreError):
        store.incr_window("k", 60)


def test_store_is_chosen_from_the_environment(monkeypatch):
    monkeypatch.delenv("UPSTASH_REDIS_REST_URL", raising=False)
    monkeypatch.delenv("KV_REST_API_URL", raising=False)
    assert isinstance(shared_store.from_env(), shared_store.MemoryStore)
    monkeypatch.setenv("KV_REST_API_URL", "https://example.upstash.io")
    monkeypatch.setenv("KV_REST_API_TOKEN", "tok")
    store = shared_store.from_env()
    assert isinstance(store, shared_store.UpstashStore)
    assert store.describe() == "upstash"
