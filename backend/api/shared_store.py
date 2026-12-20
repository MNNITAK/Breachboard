"""Store shared by every API instance, for rate-limit counters and single-use nonces (1.4, 1.5).

Production: Upstash Redis over its REST API (UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN,
or the KV_REST_API_URL / KV_REST_API_TOKEN names the Vercel integration sets).
Without those settings the store is in memory: correct for one process (tests, local use,
the single-process lab API) but NOT shared between Vercel function instances. describe()
says which one is active so /ready can report it honestly.

Failures raise StoreError; callers fail closed (503) rather than skipping the check.
"""

import os
import threading
import time
from typing import Dict, Optional, Tuple

import httpx


class StoreError(Exception):
    """The shared store could not be reached or answered unexpectedly."""


class MemoryStore:
    """In-process store (one instance only)."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._counters: Dict[str, Tuple[int, float]] = {}
        self._keys: Dict[str, float] = {}

    def describe(self) -> str:
        return "memory (this instance only)"

    def _sweep(self, now: float) -> None:
        if len(self._counters) + len(self._keys) < 10_000:
            return
        self._counters = {k: v for k, v in self._counters.items() if v[1] > now}
        self._keys = {k: v for k, v in self._keys.items() if v > now}

    def incr_window(self, key: str, window: int) -> Tuple[int, int]:
        """Increment the counter for a fixed window; returns (count, seconds until the window resets)."""
        now = time.monotonic()
        with self._lock:
            self._sweep(now)
            count, expires = self._counters.get(key, (0, 0.0))
            if expires <= now:
                count, expires = 0, now + window
            count += 1
            self._counters[key] = (count, expires)
            return count, max(1, int(expires - now + 0.999))

    def add_once(self, key: str, ttl: int) -> bool:
        """Record key for ttl seconds. True if it was new, False if it already existed."""
        now = time.monotonic()
        with self._lock:
            self._sweep(now)
            if self._keys.get(key, 0.0) > now:
                return False
            self._keys[key] = now + ttl
            return True


class UpstashStore:
    """Upstash Redis REST API (shared by all instances)."""

    def __init__(self, url: str, token: str, transport: Optional[httpx.BaseTransport] = None,
                 timeout: float = 2.0) -> None:
        self._client = httpx.Client(base_url=url.rstrip("/"), timeout=timeout, transport=transport,
                                    headers={"Authorization": "Bearer %s" % token})

    def describe(self) -> str:
        return "upstash"

    def _post(self, path: str, payload):
        try:
            response = self._client.post(path, json=payload)
        except httpx.HTTPError as exc:
            raise StoreError("shared store unreachable: %s" % type(exc).__name__) from exc
        if response.status_code != 200:
            raise StoreError("shared store answered HTTP %d" % response.status_code)
        try:
            return response.json()
        except ValueError as exc:
            raise StoreError("shared store answered non-JSON") from exc

    def incr_window(self, key: str, window: int) -> Tuple[int, int]:
        results = self._post("/pipeline", [["INCR", key], ["EXPIRE", key, str(window), "NX"], ["TTL", key]])
        try:
            if any("error" in r for r in results):
                raise StoreError("shared store error: %s" % [r.get("error") for r in results if "error" in r])
            count, ttl = int(results[0]["result"]), int(results[2]["result"])
        except (TypeError, KeyError, IndexError, ValueError) as exc:
            raise StoreError("unexpected pipeline reply") from exc
        return count, ttl if ttl > 0 else window

    def add_once(self, key: str, ttl: int) -> bool:
        reply = self._post("/", ["SET", key, "1", "NX", "EX", str(ttl)])
        if not isinstance(reply, dict) or "error" in reply:
            raise StoreError("shared store error on SET")
        return reply.get("result") == "OK"


def from_env():
    url = os.environ.get("UPSTASH_REDIS_REST_URL") or os.environ.get("KV_REST_API_URL") or ""
    token = os.environ.get("UPSTASH_REDIS_REST_TOKEN") or os.environ.get("KV_REST_API_TOKEN") or ""
    if url.strip() and token.strip():
        return UpstashStore(url.strip(), token.strip())
    return MemoryStore()


_default = None
_default_lock = threading.Lock()


def default_store():
    """The process-wide store (created from the environment on first use)."""
    global _default
    with _default_lock:
        if _default is None:
            _default = from_env()
        return _default
