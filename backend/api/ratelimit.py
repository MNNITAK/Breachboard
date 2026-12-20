"""Fixed one-minute window rate limiter over a shared store (remediation 1.4).

Counts live in shared_store (Upstash Redis in production), so the limit holds across every
API instance. Store failures raise shared_store.StoreError; callers answer 503 (fail closed).
"""

from typing import Optional, Tuple

import shared_store

WINDOW_SECONDS = 60


class RateLimiter:
    def __init__(self, per_minute: int, store=None, prefix: str = "rl") -> None:
        self.per_minute = per_minute
        self.store = store if store is not None else shared_store.MemoryStore()
        self.prefix = prefix

    def check(self, key: str) -> Tuple[bool, Optional[int]]:
        """(allowed, retry_after_seconds). retry_after is None when allowed."""
        if self.per_minute <= 0:
            return True, None
        count, reset_in = self.store.incr_window("%s:%s" % (self.prefix, key), WINDOW_SECONDS)
        if count > self.per_minute:
            return False, reset_in
        return True, None

    def allow(self, key: str) -> bool:
        return self.check(key)[0]
