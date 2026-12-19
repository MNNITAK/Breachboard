"""In-memory sliding-window rate limiter (single process)."""

import time
from collections import deque
from threading import Lock
from typing import Deque, Dict


class RateLimiter:
    """Sliding one-minute window per client address, in memory (single process)."""

    def __init__(self, per_minute: int):
        self.per_minute = per_minute
        self._hits: Dict[str, Deque[float]] = {}
        self._lock = Lock()

    def allow(self, key: str) -> bool:
        if self.per_minute <= 0:
            return True
        now = time.monotonic()
        with self._lock:
            hits = self._hits.setdefault(key, deque())
            while hits and now - hits[0] > 60:
                hits.popleft()
            if len(hits) >= self.per_minute:
                return False
            hits.append(now)
            if len(self._hits) > 10_000:  # bound memory under address churn
                for stale in [k for k, v in self._hits.items() if not v or now - v[-1] > 60]:
                    del self._hits[stale]
            return True
