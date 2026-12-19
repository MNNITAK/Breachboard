import pytest

from matching import matches_any, matches_keyword


@pytest.mark.parametrize("text,keyword,expected", [
    # the substring bugs this module exists to prevent
    ("Load Balancer", "ad", False),
    ("Service Mesh", "ci", False),
    ("Login Service", "log", False),
    ("Product Catalog", "log", False),
    ("Restore Job", "rest", False),
    ("Dashboard", "db", False),
    # short keywords match whole tokens, and plurals
    ("AD Server", "ad", True),
    ("Logs", "log", True),
    ("ids_ips", "ids", True),
    ("REST API", "api", True),
    # longer keywords may be prefixes
    ("authentication_service", "auth", True),
    ("PostgreSQL DB", "postgres", True),
    ("MySQL Database", "database", True),
    # phrases match as token sequences, last token as prefix
    ("Web Server", "web_server", True),
    ("web_server", "web server", True),
    ("Rate Limiter", "rate_limit", True),
    ("Server Web", "web_server", False),
    # empty input never matches
    ("", "database", False),
    ("Database", "", False),
])
def test_matches_keyword(text, keyword, expected):
    assert matches_keyword(text, keyword) is expected


def test_matches_any_checks_every_field_and_ignores_empty():
    assert matches_any(("", "firewall"), ["waf", "firewall"])
    assert not matches_any(("", None), ["firewall"])
    assert not matches_any(("Load Balancer",), ["ad", "ci", "log"])
