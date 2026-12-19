"""
Deterministic helpers that involve no model and no external data:

- starter_architecture: picks a starter diagram from keywords in a prompt.
  This is template selection, not AI generation, and the response says so.
- incident_patterns: common breach patterns relevant to the component types in
  a diagram. These are general, well-known patterns written for illustration.
  They are NOT records from the VERIS Community Database or any other dataset,
  and the response says so.
"""

from datetime import datetime, timezone
from typing import Any, Dict, List, Tuple


def _node(node_id: str, component_type: str, name: str, x: int, y: int) -> Dict[str, Any]:
    return {
        "id": node_id,
        "type": component_type,
        "name": name,
        "properties": {"component_type": component_type},
        "position": {"x": x, "y": y},
    }


def _conn(index: int, source: str, target: str, protocol: str = "HTTPS", encrypted: bool = True) -> Dict[str, Any]:
    return {
        "id": f"conn{index}",
        "source": source,
        "target": target,
        "type": "network",
        "properties": {"protocol": protocol, "encrypted": encrypted},
    }


def _ecommerce() -> Tuple[str, str, List[Dict], List[Dict]]:
    nodes = [
        _node("lb1", "load_balancer", "Load Balancer", 100, 250),
        _node("web1", "web_server", "Web Server 1", 320, 150),
        _node("web2", "web_server", "Web Server 2", 320, 350),
        _node("app1", "application_server", "App Server", 540, 250),
        _node("db1", "database", "Product Database", 760, 150),
        _node("cache1", "cache_server", "Redis Cache", 760, 350),
        _node("pay1", "payment_gateway", "Payment Gateway", 760, 520),
    ]
    conns = [
        _conn(1, "lb1", "web1"), _conn(2, "lb1", "web2"),
        _conn(3, "web1", "app1", "HTTP", False), _conn(4, "web2", "app1", "HTTP", False),
        _conn(5, "app1", "db1", "TCP", False), _conn(6, "app1", "cache1", "TCP", False),
        _conn(7, "app1", "pay1"),
    ]
    return "Generated E-commerce Platform", "e-commerce", nodes, conns


def _healthcare() -> Tuple[str, str, List[Dict], List[Dict]]:
    nodes = [
        _node("fw1", "firewall", "Perimeter Firewall", 100, 250),
        _node("web1", "web_server", "Patient Portal", 320, 250),
        _node("app1", "application_server", "EHR Application Server", 540, 250),
        _node("idp1", "identity_provider", "Staff Identity Provider", 540, 80),
        _node("db1", "database", "Patient Records Database", 760, 250),
        _node("bak1", "backup_server", "Backup Server", 760, 420),
        _node("siem1", "siem", "SIEM", 320, 80),
    ]
    conns = [
        _conn(1, "fw1", "web1"), _conn(2, "web1", "app1"),
        _conn(3, "app1", "idp1"), _conn(4, "app1", "db1", "TCP", False),
        _conn(5, "db1", "bak1", "TCP", False), _conn(6, "app1", "siem1"),
    ]
    return "Generated Healthcare System", "healthcare", nodes, conns


def _banking() -> Tuple[str, str, List[Dict], List[Dict]]:
    nodes = [
        _node("fw1", "firewall", "Perimeter Firewall", 100, 250),
        _node("waf1", "waf", "Web Application Firewall", 320, 250),
        _node("api1", "api_gateway", "API Gateway", 540, 250),
        _node("app1", "application_server", "Core Banking Service", 760, 250),
        _node("idp1", "identity_provider", "Customer Identity Provider", 540, 80),
        _node("db1", "database", "Transaction Database", 980, 250),
        _node("sec1", "secrets_manager", "Key Management Service", 980, 80),
        _node("pay1", "payment_gateway", "Payment Network Gateway", 980, 420),
    ]
    conns = [
        _conn(1, "fw1", "waf1"), _conn(2, "waf1", "api1"), _conn(3, "api1", "app1"),
        _conn(4, "api1", "idp1"), _conn(5, "app1", "db1", "TLS"), _conn(6, "app1", "sec1"),
        _conn(7, "app1", "pay1"),
    ]
    return "Generated Banking Platform", "banking", nodes, conns


def _web_app() -> Tuple[str, str, List[Dict], List[Dict]]:
    nodes = [
        _node("user1", "user_device", "Users", 100, 250),
        _node("web1", "web_server", "Web Server", 320, 250),
        _node("app1", "application_server", "Application Server", 540, 250),
        _node("db1", "database", "Database", 760, 170),
        _node("cache1", "cache_server", "Cache", 760, 340),
    ]
    conns = [
        _conn(1, "user1", "web1", "HTTP", False), _conn(2, "web1", "app1", "HTTP", False),
        _conn(3, "app1", "db1", "TCP", False), _conn(4, "app1", "cache1", "TCP", False),
    ]
    return "Generated Web Application", "web_application", nodes, conns


_STARTERS = [
    (("e-commerce", "ecommerce", "shopping", "store", "retail"), _ecommerce),
    (("healthcare", "hospital", "medical", "clinic", "patient"), _healthcare),
    (("banking", "bank", "financial", "finance", "fintech", "payment"), _banking),
]


def starter_architecture(prompt: str) -> Dict[str, Any]:
    """Pick a starter architecture by keyword. Falls back to a generic web application."""
    text = (prompt or "").lower()
    builder = _web_app
    matched = False
    for keywords, candidate in _STARTERS:
        if any(kw in text for kw in keywords):
            builder, matched = candidate, True
            break

    company, arch_type, nodes, connections = builder()
    return {
        "architecture": {
            "metadata": {
                "company_name": company,
                "architecture_type": arch_type,
                "description": f"Starter {arch_type} architecture for: {prompt.strip()[:200]}",
                "security_level": "medium",
                "generated_at": datetime.now(timezone.utc).isoformat(),
                "generation_method": "template",
            },
            "nodes": nodes,
            "connections": connections,
            "network_zones": [],
        },
        "matched_template": arch_type if matched else None,
    }


# (keywords in component types, pattern)
_PATTERNS: List[Tuple[Tuple[str, ...], Dict[str, str]]] = [
    (("web", "application_server", "api"), {
        "pattern_id": "PATTERN-WEB-INJECTION",
        "action": "Hacking",
        "asset": "Web Application",
        "impact_overall_rating": "Major",
        "summary": "Injection flaw in a public web application used to read customer records from the backing database.",
        "risk": "Web applications exposed to injection attacks",
        "recommendation": "Put a web application firewall in front of web apps and use parameterised queries",
    }),
    (("database", "data_warehouse"), {
        "pattern_id": "PATTERN-DB-RANSOMWARE",
        "action": "Malware",
        "asset": "Database Server",
        "impact_overall_rating": "Major",
        "summary": "Database server encrypted by ransomware after an attacker reached it from a compromised application host.",
        "risk": "Database servers reachable from application hosts without segmentation",
        "recommendation": "Encrypt data at rest, segment the data tier, and keep immutable backups",
    }),
    (("payment",), {
        "pattern_id": "PATTERN-PAY-PHISHING",
        "action": "Social Engineering",
        "asset": "Payment System",
        "impact_overall_rating": "Severe",
        "summary": "Payment system administrators phished for credentials, which were then used to alter payment flows.",
        "risk": "Payment systems administered with password-only accounts",
        "recommendation": "Require phishing-resistant MFA and privileged access management for payment administrators",
    }),
    (("identity", "auth"), {
        "pattern_id": "PATTERN-IDP-CREDENTIAL-STUFFING",
        "action": "Hacking",
        "asset": "Authentication Service",
        "impact_overall_rating": "Moderate",
        "summary": "Reused passwords from an unrelated breach replayed against a login service that had no rate limiting.",
        "risk": "Login endpoints without rate limiting or MFA",
        "recommendation": "Add MFA, rate limiting and breached-password checks to login",
    }),
    (("storage", "cloud"), {
        "pattern_id": "PATTERN-CLOUD-MISCONFIG",
        "action": "Error",
        "asset": "Cloud Storage",
        "impact_overall_rating": "Major",
        "summary": "Storage bucket left publicly readable, exposing internal documents.",
        "risk": "Cloud storage exposed through misconfiguration",
        "recommendation": "Block public access by default and scan cloud configuration continuously",
    }),
]

DISCLAIMER = (
    "Illustrative breach patterns matched to the component types in this diagram. "
    "These are general patterns, not records from a real incident database."
)


def incident_patterns(component_types: List[str]) -> Dict[str, Any]:
    """Return illustrative breach patterns relevant to the given component types."""
    types = [str(t).lower() for t in component_types if t]
    cases: List[Dict[str, Any]] = []
    risks: List[str] = []
    recommendations: List[str] = []

    for keywords, pattern in _PATTERNS:
        matched = sorted({t for t in types if any(kw in t for kw in keywords)})
        if not matched:
            continue
        cases.append({
            "incident_id": pattern["pattern_id"],
            "industry": "Illustrative",
            "country": "n/a",
            "actor": "External",
            "action": pattern["action"],
            "asset": pattern["asset"],
            "impact_overall_rating": pattern["impact_overall_rating"],
            "summary": pattern["summary"],
            "matched_components": matched,
            "illustrative": True,
        })
        risks.append(pattern["risk"])
        recommendations.append(pattern["recommendation"])

    if not any("firewall" in t or t == "waf" for t in types):
        risks.append("No network perimeter control in the diagram")
        recommendations.append("Add a firewall at the network edge")
    if not any("backup" in t for t in types):
        risks.append("No backup system in the diagram, so ransomware recovery is unplanned")
        recommendations.append("Add automated, tested backups")

    return {
        "similar_cases": cases,
        "analysis": {
            "risk_patterns": risks,
            "recommendations": recommendations,
        },
        "meta": {
            "data_source": "illustrative",
            "vcdb_available": False,
            "search_strategy": "Illustrative patterns matched by component type",
            "disclaimer": DISCLAIMER,
            "total_cases_analyzed": len(_PATTERNS),
            "patterns_matched": len(cases),
            "analysis_timestamp": datetime.now(timezone.utc).isoformat(),
        },
    }
