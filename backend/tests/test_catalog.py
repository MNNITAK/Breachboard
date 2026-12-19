"""The shared component catalog: roles reach the rule engines, zones reach the boundary rules."""

import glob
import os
import re
import subprocess
import sys

from matching import matches_any
from owasp_rules import OWASPRuleEngine
from taxonomy import CATEGORIES, TAXONOMY, ZONES

ROOT = os.path.join(os.path.dirname(__file__), "..", "..")
APP = os.path.join(ROOT, "client", "src", "my-next-app", "app")


def ui_component_types():
    """Every component_type the web app's library defines (registry plus catalog files)."""
    files = [os.path.join(APP, "utils", "componentRegistry.ts")] + [
        f for f in glob.glob(os.path.join(APP, "catalog", "*.ts"))
        if os.path.basename(f) not in ("taxonomy.ts", "protocols.ts", "index.ts")
    ]
    types = []
    for path in files:
        with open(path, encoding="utf-8") as handle:
            types += re.findall(r"^\s+component_type:\s*['\"]([a-z0-9_]+)['\"]", handle.read(), re.M)
    return types


def test_ui_library_defines_exactly_the_catalog_once():
    types = ui_component_types()
    duplicates = sorted({t for t in types if types.count(t) > 1})
    assert not duplicates, f"defined more than once: {duplicates}"
    assert set(types) == set(TAXONOMY), {
        "missing in UI": sorted(set(TAXONOMY) - set(types)),
        "unknown to catalog": sorted(set(types) - set(TAXONOMY)),
    }


def test_generated_frontend_catalog_is_in_sync():
    script = os.path.join(ROOT, "scripts", "export_component_catalog.py")
    result = subprocess.run([sys.executable, script, "--check"], capture_output=True, text=True)
    assert result.returncode == 0, result.stdout + result.stderr


def test_catalog_is_well_formed():
    for name, entry in TAXONOMY.items():
        assert re.fullmatch(r"[a-z0-9_]+", name)
        assert entry.category in CATEGORIES, name
        assert entry.label and entry.description, name
        assert entry.default_zone is None or entry.default_zone in ZONES, name


def test_roles_make_new_types_count_as_what_they_are():
    def is_(component_type, keywords):
        return matches_any(("", component_type), keywords)

    database = ['database', 'db', 'postgres', 'mysql', 'mongo']
    assert is_("document_database", database)
    assert is_("wide_column_store", database)
    assert is_("vector_database", database)
    assert is_("key_management_service", ['encryption', 'kms', 'vault', 'hsm'])
    assert is_("mfa_service", ['mfa', 'multi-factor', '2fa', 'totp'])
    assert is_("oauth_authorization_server", ['auth', 'identity', 'oauth', 'oidc', 'saml'])
    assert is_("log_aggregator", ['log', 'siem', 'splunk', 'elk'])
    assert is_("ingress_controller", ['load_balancer', 'load balancer', 'alb', 'elb'])
    assert is_("ddos_protection", ['rate_limit', 'throttle'])
    # Roles do not leak: a cache is not a database, a status page is not an auth service.
    assert not is_("metrics_store", database)
    assert not is_("status_page", ['auth', 'identity', 'oauth'])
    # Only exact catalog types expand; free text is matched as before.
    assert not matches_any(("my document_database notes",), ['mongo'])


def test_internet_is_not_counted_as_a_network_segment():
    engine = OWASPRuleEngine()
    nodes = [{"properties": {"zone": "internet"}}] + [{"properties": {}} for _ in range(3)]
    assert len(engine._detect_network_zones(nodes, [])) == 1


def _node(node_id, node_type, **props):
    return {"id": node_id, "type": node_type, "name": node_id, "properties": props}


def test_internet_to_database_is_reported_as_database_exposed(client):
    arch = {
        "metadata": {"company_name": "Acme"},
        "nodes": [_node("net", "internet"), _node("docs", "document_database", zone="private_subnet")],
        "connections": [{"id": "c1", "source": "net", "target": "docs", "type": "database_query",
                         "properties": {"encrypted": False}}],
        "network_zones": [],
    }
    threats = client.post("/api/analyze", json={"architecture": arch}).json()["stride_threats"]
    ids = {t["threat_id"] for t in threats}
    assert "STRIDE-I-001-docs" in ids, "internet-facing database not detected"
    assert "STRIDE-TB-001-c1" in ids, "unencrypted cross-boundary flow not detected"


def test_same_zone_traffic_is_not_a_boundary_crossing(client):
    arch = {
        "metadata": {"company_name": "Acme"},
        "nodes": [_node("app", "microservice", zone="private_subnet"),
                  _node("db", "relational_database", zone="private_subnet")],
        "connections": [{"id": "c1", "source": "app", "target": "db", "type": "database_query",
                         "properties": {"encrypted": False}}],
        "network_zones": [],
    }
    threats = client.post("/api/analyze", json={"architecture": arch}).json()["stride_threats"]
    assert "STRIDE-TB-001-c1" not in {t["threat_id"] for t in threats}
    assert "STRIDE-I-001-db" not in {t["threat_id"] for t in threats}
