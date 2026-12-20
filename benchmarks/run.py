#!/usr/bin/env python3
"""Run the Breachboard benchmark against the analysis engine and score it.

    python benchmarks/run.py                 # all designs, writes benchmarks/results/<date>-<commit>.{json,md}
    python benchmarks/run.py --no-write      # print the summary only

The engine is called through the product's own HTTP endpoint (POST /api/analyze) in-process,
so the benchmark measures exactly what a user sees. Needs the backend's Python 3.11+ dependencies.

Scoring (see README.md): each finding is mapped to an issue class by the adapter (by rule id only).
A finding is a true positive if an expected issue has the same class and shares a component with it
(or the finding is design-wide, which counts but is reported as "unlocalised"). Findings matching an
`acceptable_extra` entry are neither credited nor penalised. Everything else is a false positive.
"""
from __future__ import annotations

import argparse
import datetime as _dt
import hashlib
import json
import os
import subprocess
import sys
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional, Set

import yaml

HERE = Path(__file__).resolve().parent
REPO = HERE.parent
DESIGNS = HERE / "designs"
LOCK = HERE / "labels.lock"

LEVELS = {"info": 0, "low": 1, "medium": 2, "high": 3, "critical": 4}
DESIGN_WIDE = "*"

TARGETS = {
    "recall_critical_high": 0.85,
    "precision": 0.70,
    "severity_within_one": 0.80,
    "critical_on_good_designs": 0,
    "max_findings_per_root_cause": 2,
}


# --------------------------------------------------------------------------- labels

def labels_digest() -> str:
    """sha256 over every label input: issue classes and each design's design/expected files."""
    h = hashlib.sha256()
    files = [HERE / "issue_classes.yaml"] + sorted(DESIGNS.glob("*/design.yaml")) + sorted(DESIGNS.glob("*/expected.yaml"))
    for path in files:
        h.update(str(path.relative_to(HERE)).encode() + b"\0" + path.read_bytes() + b"\0")
    return h.hexdigest()


def load_designs(only: Optional[Iterable[str]] = None) -> List[Dict[str, Any]]:
    wanted = set(only or [])
    out = []
    for folder in sorted(p for p in DESIGNS.iterdir() if p.is_dir()):
        if wanted and folder.name not in wanted:
            continue
        design = yaml.safe_load((folder / "design.yaml").read_text())
        expected = yaml.safe_load((folder / "expected.yaml").read_text())
        out.append({"id": folder.name, "design": design, "expected": expected})
    return out


# --------------------------------------------------------------------------- engine

def analyze_in_process():
    """A callable design -> /api/analyze JSON, using the backend app in this process."""
    backend = REPO / "backend"
    for sub in ("api", "rules"):
        sys.path.insert(0, str(backend / sub))
    sys.path.insert(0, str(backend))
    os.environ.setdefault("RATE_LIMIT_PER_MINUTE", "0")
    os.environ.pop("BACKEND_SHARED_SECRET", None)
    from fastapi.testclient import TestClient  # noqa: E402
    import security_agent_rulebased as api  # noqa: E402

    client = TestClient(api.app)

    def call(design: Dict[str, Any]) -> Dict[str, Any]:
        response = client.post("/api/analyze", json={"architecture": design})
        if response.status_code != 200:
            return {"error": f"HTTP {response.status_code}: {response.text[:300]}"}
        return response.json()

    return call


# --------------------------------------------------------------------------- normalising findings

def _threat_severity(likelihood: str, impact: str) -> str:
    """The engine's own STRIDE rating (backend/rules/security_scanner.py, _threat_to_cvss and the
    thresholds in _calculate_risk_score). Used only when a threat carries no `severity` field."""
    l_score = {"high": 3, "medium": 2, "low": 1}.get(str(likelihood).lower(), 2)
    i_score = {"critical": 4, "high": 3, "medium": 2, "low": 1}.get(str(impact).lower(), 2)
    cvss = min(10.0, l_score * i_score * 0.8)
    if cvss >= 9.0:
        return "critical"
    if cvss >= 7.0:
        return "high"
    if cvss >= 4.0:
        return "medium"
    return "low"


def _component_resolver(design: Dict[str, Any]):
    by_id = {n["id"]: n["id"] for n in design.get("nodes") or []}
    by_name = {}
    for n in design.get("nodes") or []:
        by_name.setdefault(str(n.get("name", "")).strip().lower(), n["id"])
    by_conn = {c["id"]: (c["source"], c["target"]) for c in design.get("connections") or []}

    def resolve(refs: Iterable[Any]) -> Set[str]:
        out: Set[str] = set()
        for ref in refs or []:
            ref = str(ref)
            if ref in by_id:
                out.add(ref)
            elif ref in by_conn:
                out.update(by_conn[ref])
            elif ref.strip().lower() in by_name:
                out.add(by_name[ref.strip().lower()])
        return out or {DESIGN_WIDE}

    return resolve


def normalise(design: Dict[str, Any], result: Dict[str, Any], adapter: Dict[str, Any]) -> List[Dict[str, Any]]:
    resolve = _component_resolver(design)
    findings = []
    for f in result.get("owasp_findings") or []:
        rule = f.get("rule_id", "")
        findings.append({"source": "owasp", "rule": rule, "title": f.get("title"),
                         "severity": str(f.get("severity", "medium")).lower(),
                         "components": resolve(f.get("affected_components")),
                         "class": f.get("issue_class", adapter["owasp"].get(rule))})
    for t in result.get("stride_threats") or []:
        rule = "-".join(str(t.get("threat_id", "")).split("-")[:3])
        severity = t.get("severity") or _threat_severity(t.get("likelihood", "medium"), t.get("impact", "medium"))
        findings.append({"source": "stride", "rule": rule, "title": t.get("title"), "severity": str(severity).lower(),
                         "components": resolve([t.get("affected_asset")]),
                         "class": t.get("issue_class", adapter["stride"].get(rule))})
    for m in result.get("mitre_attack_techniques") or []:
        rule = m.get("technique_id", "")
        findings.append({"source": "mitre", "rule": rule, "title": m.get("name"),
                         "severity": str(m.get("severity", "medium")).lower(),
                         "components": resolve(m.get("affected_components")),
                         "class": m.get("issue_class", adapter["mitre"].get(rule))})
    return findings


# --------------------------------------------------------------------------- scoring

def _overlaps(finding_components: Set[str], label_components: List[str]) -> bool:
    return DESIGN_WIDE in finding_components or bool(finding_components & set(label_components))


def score_design(expected: Dict[str, Any], findings: List[Dict[str, Any]]) -> Dict[str, Any]:
    issues = expected.get("issues") or []
    acceptable = expected.get("acceptable_extra") or []
    per_issue = {i["id"]: {"issue": i, "findings": [], "localised": False} for i in issues}
    tp = fp = neutral = 0
    detail = []
    for f in findings:
        hits = [i for i in issues if f["class"] and f["class"] == i["class"] and _overlaps(f["components"], i["components"])]
        if hits:
            tp += 1
            verdict = "true_positive"
            for i in hits:
                per_issue[i["id"]]["findings"].append(f)
                if DESIGN_WIDE not in f["components"]:
                    per_issue[i["id"]]["localised"] = True
        elif any(f["class"] and f["class"] == a["class"] and _overlaps(f["components"], a["components"]) for a in acceptable):
            neutral += 1
            verdict = "acceptable"
        else:
            fp += 1
            verdict = "false_positive"
        detail.append({**f, "components": sorted(f["components"]), "verdict": verdict})

    issue_results = []
    for iid, entry in per_issue.items():
        found = entry["findings"]
        best = max((LEVELS.get(f["severity"], 2) for f in found), default=None)
        want = LEVELS[entry["issue"]["severity"]]
        issue_results.append({
            "id": iid, "class": entry["issue"]["class"], "expected_severity": entry["issue"]["severity"],
            "detected": bool(found), "localised": entry["localised"], "findings": len(found),
            "reported_severity": next((k for k, v in LEVELS.items() if v == best), None) if best is not None else None,
            "severity_within_one": best is not None and abs(best - want) <= 1,
        })
    return {"true_positives": tp, "false_positives": fp, "acceptable": neutral,
            "issues": issue_results, "findings": detail}


def summarise(per_design: List[Dict[str, Any]]) -> Dict[str, Any]:
    all_issues = [(d, i) for d in per_design for i in d["score"]["issues"]]
    crit_high = [i for _, i in all_issues if LEVELS[i["expected_severity"]] >= 3]
    detected = [i for _, i in all_issues if i["detected"]]
    tp = sum(d["score"]["true_positives"] for d in per_design)
    fp = sum(d["score"]["false_positives"] for d in per_design)
    good = [d for d in per_design if d["category"] == "good"]
    per_cause = [i["findings"] for i in detected]

    def ratio(a: int, b: int) -> Optional[float]:
        return round(a / b, 3) if b else None

    return {
        "designs": len(per_design),
        "designs_with_errors": [d["id"] for d in per_design if d.get("error")],
        "expected_issues": len(all_issues),
        "expected_critical_high": len(crit_high),
        "recall_critical_high": ratio(sum(i["detected"] for i in crit_high), len(crit_high)),
        "recall_critical_high_localised": ratio(sum(i["localised"] for i in crit_high), len(crit_high)),
        "recall_all": ratio(len(detected), len(all_issues)),
        "precision": ratio(tp, tp + fp),
        "true_positives": tp,
        "false_positives": fp,
        "acceptable_findings": sum(d["score"]["acceptable"] for d in per_design),
        "severity_within_one": ratio(sum(i["severity_within_one"] for i in detected), len(detected)),
        "good_designs": len(good),
        "findings_on_good_designs": sum(len(d["score"]["findings"]) for d in good),
        "critical_on_good_designs": sum(1 for d in good for f in d["score"]["findings"] if f["severity"] == "critical"),
        "high_on_good_designs": sum(1 for d in good for f in d["score"]["findings"] if f["severity"] == "high"),
        "critical_high_on_unknown_designs": sum(1 for d in per_design if d["category"] == "unknown"
                                                for f in d["score"]["findings"] if LEVELS.get(f["severity"], 2) >= 3),
        "findings_on_empty_design": sum(len(d["score"]["findings"]) for d in per_design if d["category"] == "edge"),
        "findings_per_root_cause_mean": round(sum(per_cause) / len(per_cause), 2) if per_cause else None,
        "findings_per_root_cause_max": max(per_cause) if per_cause else None,
        "root_causes_within_target": ratio(sum(1 for n in per_cause if n <= TARGETS["max_findings_per_root_cause"]), len(per_cause)),
    }


def verdicts(summary: Dict[str, Any]) -> Dict[str, str]:
    def at_least(key, target):
        v = summary[key]
        return "n/a" if v is None else ("met" if v >= target else "not met")
    return {
        "recall_critical_high >= 0.85": at_least("recall_critical_high", TARGETS["recall_critical_high"]),
        "precision >= 0.70": at_least("precision", TARGETS["precision"]),
        "severity_within_one >= 0.80": at_least("severity_within_one", TARGETS["severity_within_one"]),
        "critical_on_good_designs == 0": "met" if summary["critical_on_good_designs"] == 0 else "not met",
        "findings_per_root_cause_max <= 2": "n/a" if summary["findings_per_root_cause_max"] is None else
            ("met" if summary["findings_per_root_cause_max"] <= TARGETS["max_findings_per_root_cause"] else "not met"),
    }


# --------------------------------------------------------------------------- output

def git(*args: str) -> str:
    try:
        return subprocess.run(["git", *args], cwd=REPO, capture_output=True, text=True, check=True).stdout.strip()
    except Exception:
        return "unknown"


def markdown(report: Dict[str, Any]) -> str:
    s, v = report["summary"], report["targets"]
    lines = [
        f"# Benchmark run {report['run_at']}",
        "",
        f"- Engine commit: `{report['commit']}`{' (uncommitted changes)' if report['dirty'] else ''}",
        f"- Adapter: `{report['adapter']}`",
        f"- Labels sha256: `{report['labels_sha256']}` ({'matches labels.lock' if report['labels_match_lock'] else '**DOES NOT MATCH labels.lock: labels changed since freeze**'})",
        "- Labels are provisional and need external review; numbers are only as good as the labels.",
        "",
        "| Measure | Value | Target | Status |",
        "|---|---|---|---|",
        f"| Recall on critical/high issues | {s['recall_critical_high']} | ≥ 0.85 | {v['recall_critical_high >= 0.85']} |",
        f"| … of which localised to the right component | {s['recall_critical_high_localised']} | | |",
        f"| Precision | {s['precision']} ({s['true_positives']} TP / {s['false_positives']} FP) | ≥ 0.70 | {v['precision >= 0.70']} |",
        f"| Severity within one level | {s['severity_within_one']} | ≥ 0.80 | {v['severity_within_one >= 0.80']} |",
        f"| Critical findings on good designs | {s['critical_on_good_designs']} (high: {s['high_on_good_designs']}, all: {s['findings_on_good_designs']}) | 0 | {v['critical_on_good_designs == 0']} |",
        f"| Findings per root cause (mean / max) | {s['findings_per_root_cause_mean']} / {s['findings_per_root_cause_max']} | max ≤ 2 | {v['findings_per_root_cause_max <= 2']} |",
        f"| Critical/high claims on the unconfigured design | {s['critical_high_on_unknown_designs']} | 0 | |",
        f"| Findings on the empty design | {s['findings_on_empty_design']} | 0 | |",
        f"| Recall, all severities | {s['recall_all']} | | |",
        "",
        "## Per design",
        "",
        "| Design | Category | Issues found | TP | FP | Acceptable |",
        "|---|---|---|---|---|---|",
    ]
    for d in report["designs"]:
        sc = d["score"]
        found = sum(i["detected"] for i in sc["issues"])
        lines.append(f"| {d['id']} | {d['category']} | {found}/{len(sc['issues'])} | {sc['true_positives']} | "
                     f"{sc['false_positives']} | {sc['acceptable']} |" + (f" error: {d['error']}" if d.get("error") else ""))
    lines += ["", "## Missed critical/high issues", ""]
    missed = [(d["id"], i) for d in report["designs"] for i in d["score"]["issues"]
              if not i["detected"] and LEVELS[i["expected_severity"]] >= 3]
    lines += [f"- {did}: `{i['id']}` ({i['class']}, {i['expected_severity']})" for did, i in missed] or ["- none"]
    return "\n".join(lines) + "\n"


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--adapter", default=str(HERE / "adapters" / "engine-v0.yaml"))
    parser.add_argument("--design", action="append", help="run only this design (repeatable)")
    parser.add_argument("--no-write", action="store_true")
    args = parser.parse_args(argv)

    adapter = yaml.safe_load(Path(args.adapter).read_text())
    digest = labels_digest()
    locked = LOCK.read_text().split()[0] if LOCK.exists() else None
    analyze = analyze_in_process()

    designs = []
    for item in load_designs(args.design):
        result = analyze(item["design"])
        entry = {"id": item["id"], "category": item["expected"]["category"]}
        if "error" in result:
            entry["error"] = result["error"]
            findings: List[Dict[str, Any]] = []
        else:
            findings = normalise(item["design"], result, adapter)
            entry["risk_score"] = (result.get("risk_assessment") or {}).get("total_score")
        entry["score"] = score_design(item["expected"], findings)
        designs.append(entry)

    summary = summarise(designs)
    commit = git("rev-parse", "--short", "HEAD")
    report = {
        "run_at": _dt.datetime.now(_dt.timezone.utc).isoformat(timespec="seconds"),
        "commit": commit,
        "dirty": bool(git("status", "--porcelain", "--", "backend")),
        "adapter": os.path.relpath(args.adapter, REPO),
        "labels_sha256": digest,
        "labels_match_lock": digest == locked,
        "summary": summary,
        "targets": verdicts(summary),
        "designs": designs,
    }
    md = markdown(report)
    print(md)
    if not args.no_write and not args.design:
        out = HERE / "results"
        out.mkdir(exist_ok=True)
        stem = f"{_dt.date.today().isoformat()}-{commit}"
        (out / f"{stem}.json").write_text(json.dumps(report, indent=1, default=sorted))
        (out / f"{stem}.md").write_text(md)
        print(f"written: benchmarks/results/{stem}.json and .md")
    return 0


if __name__ == "__main__":
    sys.exit(main())
