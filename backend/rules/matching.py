"""
Keyword matching for component detection.

The rule engines decide what a node is (a database, a firewall, an auth service)
from its name and component type. Plain substring checks misfire badly: "ad"
matches "Load Balancer", "ci" matches "Service", "log" matches "Login". This
module matches on whole tokens instead.

Rules:
- Text is lower-cased and split into alphanumeric tokens ("ids_ips" -> ids, ips).
- A multi-token keyword ("web server", "api_gateway") must appear as a
  contiguous token sequence; its last token may be a prefix ("rate_limit"
  matches "Rate Limiter").
- A single-token keyword of up to 3 characters must equal a token (or its plural).
- A longer single-token keyword may also be a token prefix, so "auth" matches
  "authentication" and "postgres" matches "postgresql".
- A text that is exactly a catalog component type (taxonomy.py) also matches the
  roles of that type, so "document_database" counts as a database and
  "key_management_service" as encryption. Each role is matched on its own, so
  tokens never combine across the type and its roles.
"""

import re
from functools import lru_cache
from typing import Iterable, List

from taxonomy import roles_for

_TOKEN_RE = re.compile(r"[a-z0-9]+")

# Longer keywords that are common word prefixes and must match exactly.
_EXACT_ONLY = {"rest", "edge", "user", "data", "public", "private"}


def tokenize(text: str) -> List[str]:
    return _TOKEN_RE.findall((text or "").lower())


# Rules ask the same (text, keyword) question many times per scan; the answer never changes.
@lru_cache(maxsize=65536)
def matches_keyword(text: str, keyword: str) -> bool:
    if _matches_text(text, keyword):
        return True
    return any(_matches_text(role, keyword) for role in roles_for((text or "").strip().lower()))


def _matches_text(text: str, keyword: str) -> bool:
    tokens = tokenize(text)
    kw_tokens = tokenize(keyword)
    if not tokens or not kw_tokens:
        return False

    if len(kw_tokens) > 1:
        span = len(kw_tokens)
        head, last = kw_tokens[:-1], kw_tokens[-1]
        return any(
            tokens[i:i + span - 1] == head and tokens[i + span - 1].startswith(last)
            for i in range(len(tokens) - span + 1)
        )

    kw = kw_tokens[0]
    if len(kw) <= 3 or kw in _EXACT_ONLY:
        return any(tok == kw or tok == kw + "s" for tok in tokens)
    return any(tok.startswith(kw) for tok in tokens)


def matches_any(texts: Iterable[str], keywords: Iterable[str]) -> bool:
    """True if any keyword matches any of the given text fields."""
    texts = [t for t in texts if t]
    return any(matches_keyword(str(text), kw) for kw in keywords for text in texts)
