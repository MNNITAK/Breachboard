"""Tests for the benchmark's scoring (not for the engine). Run: python -m pytest benchmarks/test_run.py"""
import run

DESIGN = {"nodes": [{"id": "db", "name": "Customer DB"}, {"id": "web", "name": "Web"}],
          "connections": [{"id": "c1", "source": "web", "target": "db"}]}
EXPECTED = {"category": "bad",
            "issues": [{"id": "x", "class": "exposed-datastore", "severity": "critical", "components": ["db"]}],
            "acceptable_extra": [{"class": "weak-authentication", "components": ["db"]}]}
ADAPTER = {"owasp": {"R1": "exposed-datastore", "R2": "weak-authentication", "R3": None, "R4": "exposed-datastore"},
           "stride": {"STRIDE-I-001": "exposed-datastore"}, "mitre": {"T1": None}}


def findings(result):
    return run.normalise(DESIGN, result, ADAPTER)


def test_match_needs_same_class_and_component():
    fs = findings({"owasp_findings": [
        {"rule_id": "R1", "severity": "critical", "affected_components": ["db"]},   # TP
        {"rule_id": "R4", "severity": "high", "affected_components": ["web"]},      # right class, wrong component: FP
        {"rule_id": "R3", "severity": "low", "affected_components": ["db"]},        # unmapped: FP
        {"rule_id": "R2", "severity": "medium", "affected_components": ["db"]},     # acceptable: neutral
    ]})
    s = run.score_design(EXPECTED, fs)
    assert (s["true_positives"], s["false_positives"], s["acceptable"]) == (1, 2, 1)
    assert s["issues"][0]["detected"] and s["issues"][0]["localised"]


def test_design_wide_finding_counts_but_is_not_localised():
    s = run.score_design(EXPECTED, findings({"owasp_findings": [
        {"rule_id": "R1", "severity": "critical", "affected_components": ["architecture"]}]}))
    assert s["issues"][0]["detected"] and not s["issues"][0]["localised"]


def test_names_and_connection_ids_resolve_to_nodes():
    fs = findings({"owasp_findings": [{"rule_id": "R1", "severity": "high", "affected_components": ["customer db"]}],
                   "stride_threats": [{"threat_id": "STRIDE-I-001-c1", "affected_asset": "c1", "likelihood": "high", "impact": "critical"}]})
    assert fs[0]["components"] == {"db"}
    assert fs[1]["components"] == {"web", "db"} and fs[1]["severity"] == "critical"


def test_severity_within_one_and_findings_per_cause():
    s = run.score_design(EXPECTED, findings({"owasp_findings": [
        {"rule_id": "R1", "severity": "medium", "affected_components": ["db"]},
        {"rule_id": "R1", "severity": "medium", "affected_components": ["db"]},
        {"rule_id": "R1", "severity": "medium", "affected_components": ["db"]}]}))
    issue = s["issues"][0]
    assert issue["findings"] == 3 and issue["severity_within_one"] is False  # medium vs critical is two levels


def test_summary_counts_critical_on_good_designs():
    good = {"category": "good", "issues": [], "acceptable_extra": []}
    s = run.score_design(good, findings({"owasp_findings": [{"rule_id": "R1", "severity": "critical", "affected_components": ["db"]}]}))
    summary = run.summarise([{"id": "g", "category": "good", "score": s}])
    assert summary["critical_on_good_designs"] == 1 and summary["precision"] == 0.0
    assert run.verdicts(summary)["critical_on_good_designs == 0"] == "not met"


def test_engine_supplied_class_wins_over_adapter():
    fs = findings({"owasp_findings": [{"rule_id": "R3", "issue_class": "exposed-datastore", "severity": "high",
                                       "affected_components": ["db"]}]})
    assert fs[0]["class"] == "exposed-datastore"


def test_every_label_is_well_formed():
    import yaml
    classes = set(yaml.safe_load((run.HERE / "issue_classes.yaml").read_text())["classes"])
    designs = run.load_designs()
    assert len(designs) >= 30
    for d in designs:
        ids = {n["id"] for n in d["design"].get("nodes") or []}
        e = d["expected"]
        assert e["status"] == "provisional – needs external review"
        for i in (e.get("issues") or []) + (e.get("acceptable_extra") or []):
            assert i["class"] in classes, (d["id"], i)
            assert set(i["components"]) <= ids, (d["id"], i)
        for i in e.get("issues") or []:
            assert i["severity"] in run.LEVELS and i["reason"], (d["id"], i)
    cats = [d["expected"]["category"] for d in designs]
    assert cats.count("good") >= 8 and cats.count("bad") >= 10 and cats.count("breach") >= 4


def test_adapter_parses_and_covers_every_engine_rule():
    import re
    import yaml
    adapter = yaml.safe_load((run.HERE / "adapters" / "engine-v0.yaml").read_text())
    rules = run.REPO / "backend" / "rules"
    owasp = set(re.findall(r'rule_id="(OWASP-A\d\d-\d{3})"', (rules / "owasp_rules.py").read_text()))
    stride = set(re.findall(r'threat_id=f?"(STRIDE-[A-Z]-\d{3})', (rules / "stride_rules.py").read_text()))
    mitre = set(re.findall(r'"(T\d{4}(?:\.\d{3})?)"', (rules / "mitre_attack_mapper.py").read_text()))
    assert owasp <= set(adapter["owasp"]), owasp - set(adapter["owasp"])
    assert stride <= set(adapter["stride"]), stride - set(adapter["stride"])
    assert mitre <= set(adapter["mitre"]), mitre - set(adapter["mitre"])
