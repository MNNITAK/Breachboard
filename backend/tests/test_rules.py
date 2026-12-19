import copy

from attack_simulator import RuleBasedAttackSimulator
from security_scanner import RuleBasedSecurityScanner

scanner = RuleBasedSecurityScanner()
simulator = RuleBasedAttackSimulator()


def _norm(arch):
    """Mirror the API's normalisation: component type in both places."""
    arch = copy.deepcopy(arch)
    for node in arch["nodes"]:
        node.setdefault("properties", {})["component_type"] = node["type"]
    return arch


def test_weak_architecture_produces_findings(arch):
    result = scanner.scan_architecture(_norm(arch))
    rule_ids = {f.rule_id for f in result.owasp_findings}
    assert "OWASP-A01-001" in rule_ids, "no auth component must be flagged"
    assert any(r.startswith("OWASP-A02") for r in rule_ids), "unencrypted links must be flagged"
    assert 0 < result.risk_score.total_score <= 100
    assert result.stride_threats and result.mitre_techniques


def test_scan_is_deterministic(arch):
    a = scanner.scan_architecture(_norm(arch))
    b = scanner.scan_architecture(_norm(arch))
    assert a.risk_score.total_score == b.risk_score.total_score
    assert [f.rule_id for f in a.owasp_findings] == [f.rule_id for f in b.owasp_findings]


def test_load_balancer_is_not_mistaken_for_auth(arch):
    """Regression: 'ad' inside 'Load Balancer' used to satisfy the auth check."""
    result = scanner.scan_architecture(_norm(arch))
    assert "OWASP-A01-001" in {f.rule_id for f in result.owasp_findings}


def test_adding_an_identity_provider_clears_the_missing_auth_finding(arch):
    arch["nodes"].append({"id": "idp", "type": "identity_provider", "name": "Identity Provider", "properties": {}})
    result = scanner.scan_architecture(_norm(arch))
    assert "OWASP-A01-001" not in {f.rule_id for f in result.owasp_findings}


def test_encrypting_connections_lowers_risk(arch):
    before = scanner.scan_architecture(_norm(arch)).risk_score.total_score
    for conn in arch["connections"]:
        conn["properties"] = {"protocol": "HTTPS", "encrypted": True}
    after = scanner.scan_architecture(_norm(arch)).risk_score.total_score
    assert after < before


def test_compliance_reports_only_real_checks(arch):
    status = scanner.scan_architecture(_norm(arch)).compliance_status
    assert set(status) == {"owasp_top_10_violations", "baseline_controls"}
    controls = status["baseline_controls"]
    assert controls["total"] == 6 and 0 <= controls["passed"] <= 6
    assert "not a PCI-DSS" in controls["note"]


def test_empty_architecture_does_not_crash():
    result = scanner.scan_architecture({"metadata": {}, "nodes": [], "connections": []})
    assert result.risk_score.total_score >= 0


def test_sql_injection_possible_then_blocked_by_controls(arch):
    norm = _norm(arch)
    before = simulator.validate_attack("SQL Injection", norm)
    assert before.modelled and before.is_possible
    assert set(before.missing_controls) == {"waf", "input_validation"}
    assert before.mitre_techniques == ["T1190"]
    assert 0 <= before.confidence <= 1

    norm["nodes"].append({"id": "waf", "type": "waf", "name": "WAF", "properties": {"component_type": "waf"}})
    norm["nodes"][2]["properties"]["security_controls"] = ["input_validation"]
    after = simulator.validate_attack("SQL Injection", norm)
    assert not after.is_possible
    assert set(after.blocking_controls) == {"waf", "input_validation"}


def test_ui_attack_names_resolve_to_the_catalog():
    for ui_name, key in [
        ("Brute Force Authentication", "Brute Force Attack"),
        ("Distributed Denial of Service (DDoS)", "DDoS Attack"),
        ("Man-in-the-Middle (MitM)", "Man-in-the-Middle (MITM)"),
        ("sql injection", "SQL Injection"),
    ]:
        assert simulator.resolve_attack_name(ui_name) == key


def test_unknown_attack_is_reported_as_unmodelled_not_possible(arch):
    result = simulator.validate_attack("Quantum Teleport Attack", _norm(arch))
    assert result.modelled is False and result.is_possible is False


def test_attack_without_its_target_component_is_not_possible(arch):
    result = simulator.validate_attack("IoT Device Compromise", _norm(arch))
    assert result.modelled and not result.is_possible


def test_confidence_never_exceeds_one(arch):
    norm = _norm(arch)
    for name in simulator.attack_catalog:
        assert 0 <= simulator.validate_attack(name, norm).confidence <= 1, name
