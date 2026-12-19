import json
import os
from concurrent.futures import ThreadPoolExecutor

import pytest

from conftest import attack

CATALOG = os.path.join(
    os.path.dirname(__file__), "..", "..", "client", "src", "my-next-app", "public", "attack_json", "at.json"
)


# ---------- service ----------

def test_health_and_ready(client):
    assert client.get("/health").json()["status"] == "healthy"
    ready = client.get("/ready")
    assert ready.status_code == 200 and ready.json()["attacks_modelled"] >= 20


def test_every_response_carries_a_request_id(client):
    response = client.get("/health", headers={"X-Request-ID": "abc-123"})
    assert response.headers["X-Request-ID"] == "abc-123"
    assert client.get("/health").headers["X-Request-ID"]


def test_cors_allows_the_frontend_origin_only(client):
    ok = client.options("/api/analyze", headers={"Origin": "http://localhost:3000", "Access-Control-Request-Method": "POST"})
    assert ok.headers.get("access-control-allow-origin") == "http://localhost:3000"
    bad = client.options("/api/analyze", headers={"Origin": "http://evil.example", "Access-Control-Request-Method": "POST"})
    assert "access-control-allow-origin" not in bad.headers


# ---------- analyze ----------

def test_analyze_returns_findings(client, arch):
    response = client.post("/api/analyze", json={"architecture": arch})
    assert response.status_code == 200
    body = response.json()
    assert body["owasp_findings"] and body["stride_threats"] and body["mitre_attack_techniques"]
    assert 0 < body["risk_assessment"]["total_score"] <= 100
    assert body["risk_assessment"]["risk_level"] in {"LOW", "MEDIUM", "HIGH", "CRITICAL"}


def test_analyze_is_deterministic(client, arch):
    first = client.post("/api/analyze", json={"architecture": arch}).json()
    second = client.post("/api/analyze", json={"architecture": arch}).json()
    first.pop("timestamp"), second.pop("timestamp")
    assert first == second


def test_component_type_is_read_from_node_type(client):
    """The UI sends the component type in node.type; a name with no hints must still be recognised."""
    arch = {"nodes": [{"id": "a", "type": "database", "name": "Box A"}, {"id": "b", "type": "web_server", "name": "Box B"}],
            "connections": [{"id": "c", "source": "b", "target": "a", "properties": {"encrypted": False}}]}
    findings = client.post("/api/analyze", json={"architecture": arch}).json()["owasp_findings"]
    assert any("a" in f["affected_components"] for f in findings), "database 'a' should be named in a finding"


@pytest.mark.parametrize("node", [
    {"id": "x", "type": "web_server", "name": "X", "properties": None},
    {"id": "x", "type": "web_server", "name": None},
    {"id": "x"},
    {"id": 7, "type": "component", "name": "Generic"},
    {"id": "x", "type": "web_server", "properties": "not-a-dict", "position": "nowhere"},
])
def test_malformed_nodes_are_tolerated(client, node):
    response = client.post("/api/analyze", json={"architecture": {"nodes": [node], "connections": []}})
    assert response.status_code == 200


def test_connections_to_missing_nodes_are_ignored(client, arch):
    arch["connections"].append({"id": "ghost", "source": "web", "target": "does-not-exist"})
    arch["connections"].append({"id": "junk", "properties": None})
    assert client.post("/api/analyze", json={"architecture": arch}).status_code == 200


def test_empty_architecture(client):
    response = client.post("/api/analyze", json={"architecture": {"nodes": []}})
    assert response.status_code == 200


@pytest.mark.parametrize("body", [
    {},
    {"architecture": {}},
    {"architecture": {"nodes": "nope"}},
    {"architecture": {"nodes": [{"name": "no id"}]}},
    {"architecture": {"nodes": [{"id": "a"}, {"id": "a"}]}},
])
def test_invalid_bodies_get_422_with_a_structured_error(client, body):
    response = client.post("/api/analyze", json=body)
    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "invalid_request" and error["request_id"] and error["details"]


def test_malformed_json_gets_422(client):
    response = client.post("/api/analyze", content="{not json", headers={"Content-Type": "application/json"})
    assert response.status_code == 422


def test_too_many_nodes_rejected(client):
    nodes = [{"id": str(i), "type": "web_server"} for i in range(501)]
    assert client.post("/api/analyze", json={"architecture": {"nodes": nodes}}).status_code == 422


def test_oversized_body_rejected(client):
    huge = {"architecture": {"nodes": [{"id": "a", "name": "x" * 2_100_000}]}}
    assert client.post("/api/analyze", json=huge).status_code == 413


def test_internal_errors_do_not_leak_details(client, arch, api_module, monkeypatch):
    def boom(_architecture):
        raise RuntimeError("secret-internal-path /etc/passwd")
    monkeypatch.setattr(api_module.scanner, "scan_architecture", boom)
    response = client.post("/api/analyze", json={"architecture": arch})
    assert response.status_code == 500
    assert "secret-internal-path" not in response.text
    assert response.json()["error"]["code"] == "internal_error"


def test_concurrent_analyses_do_not_mix_findings(client, arch):
    """Parallel scans of different architectures must match their serial results exactly."""
    hardened = {
        "metadata": {"security_level": "high"},
        "nodes": [
            {"id": "fw", "type": "firewall", "name": "Firewall"},
            {"id": "idp", "type": "identity_provider", "name": "Identity Provider"},
            {"id": "app", "type": "application_server", "name": "App"},
        ],
        "connections": [{"id": "c", "source": "fw", "target": "app", "properties": {"protocol": "HTTPS", "encrypted": True}}],
    }

    def summary(architecture):
        body = client.post("/api/analyze", json={"architecture": architecture}).json()
        return (
            sorted(f["rule_id"] for f in body["owasp_findings"]),
            sorted(t["threat_id"] for t in body["stride_threats"]),
            sorted(t["technique_id"] for t in body["mitre_attack_techniques"]),
            body["risk_assessment"]["total_score"],
        )

    expected = {0: summary(arch), 1: summary(hardened)}
    assert expected[0] != expected[1]
    with ThreadPoolExecutor(max_workers=16) as pool:
        results = list(pool.map(summary, [arch, hardened] * 40))
    for index, result in enumerate(results):
        assert result == expected[index % 2]


# ---------- heal ----------

def test_heal_adds_controls_and_measures_the_reduction(client, arch):
    body = client.post("/api/heal", json={"architecture": arch}).json()
    healed = body["healed_architecture"]
    summary = body["healing_summary"]
    assert len(healed["nodes"]) > len(arch["nodes"])
    assert all(c["properties"]["encrypted"] for c in healed["connections"])
    assert summary["risk_score_after"] < summary["overall_risk_score"]
    expected = round((summary["overall_risk_score"] - summary["risk_score_after"]) / summary["overall_risk_score"] * 100, 1)
    assert body["recommendations"]["risk_reduction"] == f"{expected:.1f}%"


def test_heal_does_not_mutate_the_original_nodes(client, arch):
    healed = client.post("/api/heal", json={"architecture": arch}).json()["healed_architecture"]
    original_ids = {n["id"] for n in arch["nodes"]}
    assert original_ids <= {n["id"] for n in healed["nodes"]}
    added = [n for n in healed["nodes"] if n["id"] not in original_ids]
    assert added and all(n["properties"]["added_by"] == "insightx_hardening" for n in added)
    assert all(n["type"] == n["properties"]["component_type"] for n in added)


def test_heal_is_idempotent_on_its_own_output(client, arch):
    """Healing a healed architecture must not keep adding the same controls."""
    once = client.post("/api/heal", json={"architecture": arch}).json()["healed_architecture"]
    again = client.post("/api/heal", json={"architecture": {k: once[k] for k in ("metadata", "nodes", "connections", "network_zones")}}).json()
    assert again["changes_summary"]["components_added"] == 0
    assert again["changes_summary"]["connections_modified"] == 0


def test_heal_ids_are_stable_across_calls(client, arch):
    a = client.post("/api/heal", json={"architecture": arch}).json()["healed_architecture"]
    b = client.post("/api/heal", json={"architecture": arch}).json()["healed_architecture"]
    assert [n["id"] for n in a["nodes"]] == [n["id"] for n in b["nodes"]]


def test_pdf_report(client, arch):
    response = client.post("/api/healing-report/pdf", json={"architecture": arch})
    assert response.status_code == 200
    assert response.headers["content-type"] == "application/pdf"
    assert response.content.startswith(b"%PDF-") and len(response.content) > 2000


def test_pdf_report_escapes_markup_in_names(client, arch):
    arch["metadata"]["company_name"] = "<b>Acme & Sons</b> <script>"
    arch["nodes"][0]["name"] = "<para>broken"
    response = client.post("/api/healing-report/pdf", json={"architecture": arch})
    assert response.status_code == 200 and response.content.startswith(b"%PDF-")


# ---------- attacks ----------

def test_validate_attack_possible(client, arch):
    body = client.post("/api/validate-attack", json={"attack": attack("SQL Injection"), "architecture": arch}).json()
    assert body["is_valid"] and body["can_proceed"] and body["attack_possible"]
    assert body["security_analysis"]["attack_feasibility"] == "HIGH"
    assert "Web Application Firewall" in body["missing_components"]
    assert "db" in body["security_analysis"]["vulnerability_assessment"]["vulnerable_components"]


def test_validate_unknown_attack(client, arch):
    response = client.post("/api/validate-attack", json={"attack": attack("Made Up Attack"), "architecture": arch})
    body = response.json()
    assert response.status_code == 200
    assert body["is_valid"] is False and body["can_proceed"] is False and body["modelled"] is False
    assert "no rule model" in body["error_message"] and body["security_analysis"]["reason"]


def test_every_catalog_attack_validates_without_error(client, arch):
    with open(CATALOG, encoding="utf-8") as handle:
        attacks = json.load(handle)["attacks"]
    assert len(attacks) == 20
    for entry in attacks:
        response = client.post("/api/validate-attack", json={"attack": attack(entry["attack_name"], entry["attack_id"]), "architecture": arch})
        assert response.status_code == 200, entry["attack_name"]
        assert response.json()["modelled"] is True, f"{entry['attack_name']} has no rule model"


@pytest.mark.parametrize("name", ["SQL Injection", "Cross-Site Scripting (XSS)", "Ransomware Attack",
                                  "Man-in-the-Middle (MitM)", "Data Exfiltration"])
def test_correction_actually_prevents_the_attack(client, arch, name):
    before = client.post("/api/validate-attack", json={"attack": attack(name), "architecture": arch}).json()
    assert before["can_proceed"], f"{name} should be possible against the weak architecture"

    corrected = client.post("/api/correct-architecture", json={"attack": attack(name), "architecture": arch}).json()
    assert corrected["attack_mitigation"]["was_possible"] is True
    assert corrected["attack_mitigation"]["prevented"] is True
    summary = corrected["change_summary"]
    assert summary["total_changes"] == (
        len(summary["added_components"]) + len(summary["modified_components"]) + len(summary["encrypted_connections"])
    ) > 0
    assert all({"id", "type", "label", "reason"} <= set(c) for c in summary["added_components"])
    assert all({"id", "changes", "reason"} <= set(c) for c in summary["modified_components"])
    assert corrected["new_architecture"]["components"] == corrected["new_architecture"]["nodes"]

    new_arch = {k: corrected["new_architecture"][k] for k in ("metadata", "nodes", "connections", "network_zones")}
    after = client.post("/api/validate-attack", json={"attack": attack(name), "architecture": new_arch}).json()
    assert after["can_proceed"] is False, "the 'prevented' flag must agree with a fresh validation"


def test_correct_unknown_attack_is_a_client_error(client, arch):
    response = client.post("/api/correct-architecture", json={"attack": attack("Made Up Attack"), "architecture": arch})
    assert response.status_code == 422


def test_attack_name_is_required(client, arch):
    bad = attack("")
    assert client.post("/api/validate-attack", json={"attack": bad, "architecture": arch}).status_code == 422


# ---------- simulation ----------

def test_scenarios_reference_real_nodes(client, arch):
    body = client.post("/api/vm-attack-scenarios", json={"architecture": arch}).json()
    assert body["total_count"] == len(body["scenarios"]) > 3
    assert "simulation" in body["simulation_note"].lower()
    ids = [s["id"] for s in body["scenarios"]]
    assert len(ids) == len(set(ids)), "scenario ids must be unique"
    for scenario in body["scenarios"]:
        assert 0 <= scenario["success_probability"] <= 1


def test_execute_reports_compromised_node_ids(client, arch):
    result = client.post("/api/vm-attack-execute", json={
        "architecture": arch, "attack_id": "component_database_brute_force", "config": {"intensity": "high"}}).json()
    assert result["status"] == "completed" and result["success"] is True
    assert result["compromised_nodes"] == ["db"]
    assert result["canvas_updates"]["db"]["status"] == "compromised"
    assert result["attack_timeline"]
    assert set(result["compromised_nodes"]) <= {n["id"] for n in arch["nodes"]}


def test_execute_every_scenario(client, arch):
    scenarios = client.post("/api/vm-attack-scenarios", json={"architecture": arch}).json()["scenarios"]
    node_ids = {n["id"] for n in arch["nodes"]}
    for scenario in scenarios:
        response = client.post("/api/vm-attack-execute", json={"architecture": arch, "attack_id": scenario["id"], "config": {}})
        assert response.status_code == 200, scenario["id"]
        assert set(response.json()["compromised_nodes"]) <= node_ids


def test_execute_unknown_scenario_is_404(client, arch):
    response = client.post("/api/vm-attack-execute", json={"architecture": arch, "attack_id": "nope", "config": {}})
    assert response.status_code == 404


def test_status_of_finished_and_unknown_runs(client, arch):
    run = client.post("/api/vm-attack-execute", json={"architecture": arch, "attack_id": "mitre_t1190", "config": {}}).json()
    status = client.get(f"/api/vm-attack-status/{run['execution_id']}")
    assert status.status_code == 200 and status.json()["status"] == "completed"
    assert client.get("/api/vm-attack-status/unknown").status_code == 404


def test_concurrent_runs_do_not_share_state(client, arch):
    """Two different architectures simulated in parallel must each report only their own nodes."""
    other = {"nodes": [{"id": "only-db", "type": "database", "name": "Solo DB"}], "connections": []}

    def run(architecture):
        return client.post("/api/vm-attack-execute", json={
            "architecture": architecture, "attack_id": "component_database_brute_force", "config": {}}).json()

    with ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(run, [arch, other] * 12))

    for index, result in enumerate(results):
        expected = ["db"] if index % 2 == 0 else ["only-db"]
        assert result["compromised_nodes"] == expected


def test_combined_analysis(client, arch):
    body = client.post("/api/combined-analysis", json={"architecture": arch}).json()
    assert body["analysis_type"] == "combined"
    assert body["vm_attack_scenarios"]["executed_scenarios"] == 3
    assert len(body["combined_recommendations"]["immediate"]) <= 10


# ---------- starters and patterns ----------

@pytest.mark.parametrize("prompt,expected", [
    ("an online shopping store", "e-commerce"),
    ("hospital patient system", "healthcare"),
    ("a fintech banking app", "banking"),
    ("something unrelated", None),
])
def test_generate_architecture_picks_a_template(client, prompt, expected):
    body = client.post("/api/generate-architecture", json={"prompt": prompt}).json()
    assert body["success"] and body["generation_method"] == "template"
    assert body["matched_template"] == expected
    arch = body["architecture"]
    node_ids = {n["id"] for n in arch["nodes"]}
    assert all(c["source"] in node_ids and c["target"] in node_ids for c in arch["connections"])
    # a generated architecture must be analysable as-is
    assert client.post("/api/analyze", json={"architecture": arch}).status_code == 200


def test_generate_architecture_rejects_empty_and_huge_prompts(client):
    assert client.post("/api/generate-architecture", json={"prompt": ""}).status_code == 422
    assert client.post("/api/generate-architecture", json={"prompt": "x" * 2001}).status_code == 422


def test_case_studies_are_labelled_illustrative(client):
    body = client.post("/api/analyze-case-studies", json={
        "nodes": [{"id": "1", "data": {"component_type": "web_server"}}, {"id": "2", "data": {"component_type": "database"}}],
        "edges": [], "architecture_name": "x"}).json()
    assert body["meta"]["data_source"] == "illustrative" and body["meta"]["disclaimer"]
    assert len(body["similar_cases"]) == 2
    assert all(case["illustrative"] for case in body["similar_cases"])
    assert not any("VCDB" in case["incident_id"] for case in body["similar_cases"])
    assert body["meta"]["vcdb_available"] is False


def test_case_studies_accept_the_ui_body_shape(client, arch):
    body = client.post("/api/analyze-case-studies", json={"architecture": arch, "attack": None}).json()
    assert {case["asset"] for case in body["similar_cases"]} == {"Web Application", "Database Server"}


def test_heal_accepts_the_ui_heal_shape(client):
    """The heal view sends component_type at the top level of each node and no node type."""
    arch = {"metadata": {"company_name": "X", "version": "1"},
            "nodes": [{"id": "a", "component_type": "database", "name": "Box", "properties": {}}], "connections": []}
    body = client.post("/api/heal", json={"architecture": arch}).json()
    assert isinstance(body["recommendations"]["risk_reduction"], str)
    assert isinstance(body["changes_summary"]["security_controls_added"], list)
    assert any("a" in f["affected_components"] for f in body["vulnerability_analysis"]["vulnerable_attacks"])


# ---------- rate limiting ----------

def test_rate_limiter_blocks_after_the_limit(api_module):
    limiter = api_module._RateLimiter(per_minute=3)
    assert [limiter.allow("1.2.3.4") for _ in range(4)] == [True, True, True, False]
    assert limiter.allow("5.6.7.8"), "limits are per client"
    assert api_module._RateLimiter(per_minute=0).allow("x"), "0 disables the limiter"


def test_rate_limited_request_gets_429(client, arch, api_module, monkeypatch):
    monkeypatch.setattr(api_module, "rate_limiter", api_module._RateLimiter(per_minute=1))
    assert client.post("/api/analyze", json={"architecture": arch}).status_code == 200
    blocked = client.post("/api/analyze", json={"architecture": arch})
    assert blocked.status_code == 429 and blocked.headers["Retry-After"] == "60"
    assert client.get("/health").status_code == 200, "GET health checks are never rate limited"


def test_vm_scenario_ids_are_unique_and_each_one_runs(client):
    # Two unencrypted links make the same OWASP rule fire twice.
    arch = {
        "metadata": {"company_name": "Dup"},
        "nodes": [
            {"id": "web", "type": "web_server", "name": "Web", "properties": {}},
            {"id": "db1", "type": "database", "name": "Orders DB", "properties": {}},
            {"id": "db2", "type": "database", "name": "Users DB", "properties": {}},
        ],
        "connections": [
            {"id": "c1", "source": "web", "target": "db1", "type": "network", "properties": {"encrypted": False}},
            {"id": "c2", "source": "web", "target": "db2", "type": "network", "properties": {"encrypted": False}},
        ],
    }
    scenarios = client.post("/api/vm-attack-scenarios", json={"architecture": arch}).json()["scenarios"]
    ids = [s["id"] for s in scenarios]
    assert len(ids) == len(set(ids))
    repeated = [i for i in ids if i.endswith("_2")]
    assert repeated, "expected a rule that fired twice"
    run = client.post("/api/vm-attack-execute", json={"architecture": arch, "attack_id": repeated[0], "config": {}})
    assert run.status_code == 200
