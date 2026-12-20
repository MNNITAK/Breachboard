"""
InsightX rule-based security API.

Deterministic analysis of an architecture diagram with OWASP Top 10, STRIDE and
MITRE ATT&CK rules. No LLM and no network calls: the same input always gives
the same output.

Run:  python backend/api/security_agent_rulebased.py
  or: uvicorn security_agent_rulebased:app --app-dir backend/api --port 8000
"""

import logging
import os
import sys
import time
import uuid
from collections import OrderedDict, deque
from datetime import datetime, timezone
from threading import Lock
from typing import Any, Deque, Dict, List, Optional

_API_DIR = os.path.dirname(os.path.abspath(__file__))
_RULES_DIR = os.path.join(_API_DIR, "..", "rules")
for _path in (_API_DIR, _RULES_DIR):
    if _path not in sys.path:
        sys.path.insert(0, _path)

import uvicorn
from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, Field, field_validator

from attack_simulator import RuleBasedAttackSimulator
from taxonomy import default_zone, zone_trust
from config import settings
from ratelimit import RateLimiter as _RateLimiter
import gateway_token
import shared_store
from enhanced_vm_attack_engine import EnhancedVMAttackEngine
from hardening import (
    control_label,
    correct_for_attack,
    estimate_cost_band,
    estimate_timeline,
    estimate_total_cost,
    heal_architecture as build_healed_architecture,
)
from reporting import build_healing_report
from security_scanner import RuleBasedSecurityScanner, SecurityAssessment
from starters import incident_patterns, starter_architecture
import ai_features

logging.basicConfig(
    level=getattr(logging, settings.log_level, logging.INFO),
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
)
logger = logging.getLogger("insightx.api")

API_VERSION = "2.1.0"
SIMULATION_NOTE = (
    "Model-based simulation. Outcomes come from reference vulnerability profiles for each "
    "component type, not from probing real systems. Data assets and accounts shown are examples."
)

app = FastAPI(
    title="InsightX Rule-Based Security API",
    version=API_VERSION,
    description="Deterministic OWASP, STRIDE and MITRE ATT&CK analysis of architecture diagrams.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "X-Request-ID", gateway_token.TOKEN_HEADER, "X-User-Id"],
    expose_headers=["X-Request-ID"],
)


# ==================== Middleware ====================

# Counters and nonces live in a store shared by every instance (Upstash Redis when configured).
store = shared_store.default_store()
rate_limiter = _RateLimiter(settings.rate_limit_per_minute, store=store, prefix="rl")

# Endpoints that stay open when BACKEND_SHARED_SECRET is set: liveness probes only.
_OPEN_PATHS = frozenset({"/", "/health", "/ready"})


async def _gateway_verified(request: Request):
    """(ok, reason): the request carries a valid, unused signed token from the web app (gateway_token.py).
    The static X-Backend-Key header is not accepted any more."""
    path = request.url.path + ("?" + request.url.query if request.url.query else "")
    body = await request.body()
    return gateway_token.verify(
        settings.backend_shared_secret,
        request.headers.get(gateway_token.TOKEN_HEADER, ""),
        request.method,
        path,
        request.headers.get("X-User-Id", ""),
        body,
        lambda nonce, ttl: not store.add_once("nonce:" + nonce, ttl),
    )


def _client_key(request: Request, verified: bool) -> str:
    """Rate-limit key: the signed-in user when the trusted web app vouches for one, else the address."""
    user = request.headers.get("X-User-Id", "").strip()[:128]
    if verified and user:
        return f"user:{user}"
    return f"ip:{request.client.host if request.client else 'unknown'}"


def _error(status: int, code: str, message: str, request_id: str, details: Any = None) -> JSONResponse:
    body: Dict[str, Any] = {"error": {"code": code, "message": message, "request_id": request_id}, "detail": message}
    if details is not None:
        body["error"]["details"] = details
    return JSONResponse(status_code=status, content=body, headers={"X-Request-ID": request_id})


@app.middleware("http")
async def request_context(request: Request, call_next):
    request_id = request.headers.get("X-Request-ID", "")[:64] or uuid.uuid4().hex
    request.state.request_id = request_id
    started = time.perf_counter()

    if request.method == "POST":
        length = request.headers.get("content-length")
        if length and length.isdigit() and int(length) > settings.max_body_bytes:
            return _error(413, "payload_too_large", "Request body is too large", request_id)

    verified = False
    gated = bool(settings.backend_shared_secret) and request.method != "OPTIONS" and request.url.path not in _OPEN_PATHS
    if gated:
        try:
            verified, reason = await _gateway_verified(request)
        except shared_store.StoreError:
            logger.exception("shared store unavailable while checking a gateway token [%s]", request_id)
            return _error(503, "unavailable", "Temporarily unavailable, try again shortly", request_id)
        if not verified:
            logger.warning("refused %s %s: %s [%s]", request.method, request.url.path, reason, request_id)
            message = "Replayed request refused" if reason == "replayed token" else "Sign in to use this API"
            return _error(401, "unauthorized", message, request_id)
    request.state.client_key = _client_key(request, verified)

    if request.method == "POST":
        try:
            allowed, retry_after = rate_limiter.check(request.state.client_key)
        except shared_store.StoreError:
            logger.exception("rate-limit store unavailable [%s]", request_id)
            return _error(503, "unavailable", "Temporarily unavailable, try again shortly", request_id)
        if not allowed:
            response = _error(429, "rate_limited", "Too many requests, slow down", request_id)
            response.headers["Retry-After"] = str(retry_after)
            return response

    response = await call_next(request)
    elapsed_ms = (time.perf_counter() - started) * 1000
    response.headers["X-Request-ID"] = request_id
    response.headers["X-Response-Time-ms"] = f"{elapsed_ms:.1f}"
    logger.info("%s %s -> %s in %.1f ms [%s]", request.method, request.url.path, response.status_code, elapsed_ms, request_id)
    return response


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError):
    details = [{"field": ".".join(str(p) for p in e.get("loc", [])[1:]), "problem": e.get("msg", "")} for e in exc.errors()]
    return _error(422, "invalid_request", "Request body is not valid", getattr(request.state, "request_id", ""), details)


@app.exception_handler(HTTPException)
async def http_error(request: Request, exc: HTTPException):
    return _error(exc.status_code, "http_error", str(exc.detail), getattr(request.state, "request_id", ""))


@app.exception_handler(Exception)
async def unhandled_error(request: Request, exc: Exception):
    request_id = getattr(request.state, "request_id", "")
    logger.exception("Unhandled error on %s %s [%s]", request.method, request.url.path, request_id)
    # Never leak exception text to clients; the request id ties the response to the log line.
    return _error(500, "internal_error", "Internal server error", request_id)


# ==================== Request models ====================

class Architecture(BaseModel):
    metadata: Dict[str, Any] = Field(default_factory=dict)
    nodes: List[Dict[str, Any]]
    connections: List[Dict[str, Any]] = Field(default_factory=list)
    network_zones: Optional[List[Dict[str, Any]]] = Field(default_factory=list)

    @field_validator("nodes")
    @classmethod
    def _check_nodes(cls, nodes: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        if len(nodes) > settings.max_nodes:
            raise ValueError(f"too many nodes (limit {settings.max_nodes})")
        seen = set()
        for node in nodes:
            node_id = node.get("id")
            if node_id is None or str(node_id) == "":
                raise ValueError("every node needs an id")
            if str(node_id) in seen:
                raise ValueError(f"duplicate node id: {node_id}")
            seen.add(str(node_id))
        return nodes

    @field_validator("connections")
    @classmethod
    def _check_connections(cls, connections: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        if len(connections) > settings.max_connections:
            raise ValueError(f"too many connections (limit {settings.max_connections})")
        return connections


class ArchitectureRequest(BaseModel):
    architecture: Architecture


class ConfiguredAttack(BaseModel):
    attack_id: str = Field(max_length=100)
    attack_name: str = Field(min_length=1, max_length=200)
    category: str = Field(default="", max_length=100)
    configured_at: str = Field(default="", max_length=64)
    parameters: Dict[str, Any] = Field(default_factory=dict)


class AttackRequest(BaseModel):
    attack: ConfiguredAttack
    architecture: Architecture


class VMAttackRequest(BaseModel):
    architecture: Architecture
    attack_id: str = Field(min_length=1, max_length=200)
    config: Dict[str, Any] = Field(default_factory=dict)


class ArchitectureGenerationRequest(BaseModel):
    prompt: str = Field(min_length=1, max_length=2000)


class CaseStudyAnalysisRequest(BaseModel):
    """Either {architecture: {nodes: [...]}} (what the UI sends) or a flat {nodes: [...]}."""
    architecture: Optional[Dict[str, Any]] = None
    nodes: List[Dict[str, Any]] = Field(default_factory=list, max_length=500)
    edges: List[Dict[str, Any]] = Field(default_factory=list, max_length=2000)
    architecture_name: str = Field(default="", max_length=200)
    attack: Optional[Dict[str, Any]] = None


# ==================== Shared state ====================

scanner = RuleBasedSecurityScanner()
attack_simulator = RuleBasedAttackSimulator()

# Finished simulation runs, kept for the status endpoint. Bounded and in memory.
_MAX_EXECUTIONS = 200
_executions: "OrderedDict[str, Dict[str, Any]]" = OrderedDict()
_executions_lock = Lock()

_GENERIC_NODE_TYPES = {"", "component", "custom", "default", "node"}


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _arch_dict(architecture: Architecture) -> Dict[str, Any]:
    """
    Convert the request model to the dict the rule engines expect.

    The UI sends the component type in node.type, while the engines read
    node.properties.component_type. Both are filled here so every engine sees
    the same thing, and missing or malformed properties never crash a rule.
    """
    nodes: List[Dict[str, Any]] = []
    for raw in architecture.nodes:
        node = dict(raw)
        props = node.get("properties")
        props = dict(props) if isinstance(props, dict) else {}
        node_type = str(node.get("type") or "")
        component_type = str(props.get("component_type") or node.get("component_type") or "")
        if not component_type and node_type.lower() not in _GENERIC_NODE_TYPES:
            component_type = node_type
        props["component_type"] = component_type
        # Trust zone: the zone frame the node was drawn in, else the catalog default
        # (clients and outside services sit on the internet).
        zone = str(props.get("zone") or default_zone(component_type.lower()) or "").strip()
        if zone:
            props["zone"] = zone
            trust = zone_trust(zone)
            if trust is not None and "trust_level" not in props:
                props["trust_level"] = trust
        node["properties"] = props
        node["type"] = component_type or node_type
        node["name"] = str(node.get("name") or node.get("label") or component_type or node.get("id"))
        nodes.append(node)

    node_ids = {str(n.get("id")) for n in nodes}
    zones = {str(n.get("id")): n["properties"].get("zone") for n in nodes}
    connections: List[Dict[str, Any]] = []
    for raw in architecture.connections:
        conn = dict(raw)
        # A connection to a node that is not in the diagram cannot be analysed.
        if str(conn.get("source")) not in node_ids or str(conn.get("target")) not in node_ids:
            continue
        props = conn.get("properties")
        props = dict(props) if isinstance(props, dict) else {}
        # Stamp both ends' zones so boundary rules (e.g. "database reachable from
        # the internet") can see where traffic comes from.
        for end, key in (("source", "source_zone"), ("target", "target_zone")):
            zone = zones.get(str(conn.get(end)))
            if zone and not props.get(key):
                props[key] = zone
        conn["properties"] = props
        conn["type"] = str(conn.get("type") or "")
        connections.append(conn)

    return {
        "metadata": dict(architecture.metadata or {}),
        "nodes": nodes,
        "connections": connections,
        "network_zones": list(architecture.network_zones or []),
    }


def _analysis_response(assessment: SecurityAssessment) -> Dict[str, Any]:
    return {
        "architecture_id": assessment.architecture_id,
        "timestamp": assessment.timestamp,
        "risk_assessment": {
            "total_score": assessment.risk_score.total_score,
            "risk_level": assessment.risk_score.risk_level,
            "severity_breakdown": assessment.risk_score.severity_breakdown,
            "owasp_violations": assessment.risk_score.owasp_violations,
            "stride_threats": assessment.risk_score.stride_threats,
            "mitre_techniques": assessment.risk_score.mitre_techniques,
        },
        "owasp_findings": [
            {
                "rule_id": f.rule_id,
                "title": f.title,
                "description": f.description,
                "severity": f.severity.value,
                "owasp_category": f.owasp_category.value,
                "affected_components": f.affected_components,
                "cvss_score": f.cvss_score,
                "cwe_id": f.cwe_id,
                "mitigation": f.mitigation,
                "confidence": f.confidence,
            }
            for f in assessment.owasp_findings
        ],
        "stride_threats": [
            {
                "threat_id": t.threat_id,
                "category": t.category.value,
                "title": t.title,
                "description": t.description,
                "affected_asset": t.affected_asset,
                "likelihood": t.likelihood,
                "impact": t.impact,
                "attack_vector": t.attack_vector,
                "mitigations": t.mitigations,
            }
            for t in assessment.stride_threats
        ],
        "mitre_attack_techniques": [
            {
                "technique_id": tech.technique_id,
                "name": tech.name,
                "tactic": tech.tactic.value,
                "description": tech.description,
                "possible": tech.possible,
                "affected_components": tech.affected_components,
                "attack_path": tech.attack_path,
                "detection_methods": tech.detection_methods,
                "mitigations": tech.mitigations,
            }
            for tech in assessment.mitre_techniques
            if tech.possible
        ],
        "recommendations": assessment.recommendations,
        "compliance_status": assessment.compliance_status,
    }


def _heal_response(architecture: Dict[str, Any]) -> Dict[str, Any]:
    assessment = scanner.scan_architecture(architecture)
    # Only the OWASP engine drives which controls to add, so the fixed-point loop runs that alone.
    healed = build_healed_architecture(
        architecture, lambda arch: [f.title for f in scanner.owasp_findings(arch)]
    )

    # Re-scan the proposal so the reduction is measured, not assumed.
    after = scanner.scan_architecture({
        "metadata": healed["metadata"],
        "nodes": healed["nodes"],
        "connections": healed["connections"],
        "network_zones": healed["network_zones"],
    })
    before_score = assessment.risk_score.total_score
    after_score = after.risk_score.total_score
    reduction = round((before_score - after_score) / before_score * 100, 1) if before_score > 0 else 0.0

    total_findings = assessment.risk_score.owasp_violations + assessment.risk_score.stride_threats
    controls = assessment.compliance_status.get("baseline_controls", {})
    recs = assessment.recommendations

    return {
        "healing_summary": {
            "original_architecture_id": assessment.architecture_id,
            "analysis_timestamp": assessment.timestamp,
            "total_vulnerabilities_found": total_findings,
            "overall_risk_score": before_score,
            "risk_score_after": after_score,
            "security_posture": assessment.risk_score.risk_level,
            "security_posture_after": after.risk_score.risk_level,
            "mitigations_applied": healed["changes_summary"]["components_added"]
            + healed["changes_summary"]["connections_modified"],
        },
        "vulnerability_analysis": {
            "overall_risk_score": before_score,
            "security_posture": assessment.risk_score.risk_level,
            "total_vulnerabilities": total_findings,
            "severity_breakdown": assessment.risk_score.severity_breakdown,
            "vulnerable_attacks": [
                {
                    "attack_name": f.title,
                    "attack_id": f.rule_id,
                    "vulnerable": True,
                    "severity": f.severity.value.upper(),
                    "affected_components": f.affected_components,
                    "impact": f.description,
                    "likelihood": "high" if f.cvss_score >= 7.0 else "medium",
                }
                for f in assessment.owasp_findings[:20]
            ],
            "architecture_weaknesses": [f.title for f in assessment.owasp_findings],
            "compliance_violations": [
                f"{category}: {count} finding(s)"
                for category, count in assessment.compliance_status.get("owasp_top_10_violations", {}).items()
            ],
        },
        "healed_architecture": healed,
        "recommendations": {
            "immediate_actions": [
                {
                    "action": rec["title"],
                    "priority": rec["priority"],
                    "effort": rec.get("estimated_effort", "Medium"),
                    "cost": estimate_cost_band(rec.get("cvss_score", 5.0)),
                    "impact": rec["description"],
                }
                for rec in recs[:20]
                if rec["priority"] in ("CRITICAL", "HIGH")
            ],
            "short_term_improvements": [rec["title"] for rec in recs[20:40]],
            "long_term_initiatives": [
                "Run regular penetration tests against the deployed system",
                "Set up continuous security monitoring with on-call response",
                "Review this threat model whenever the architecture changes",
            ],
            "monitoring_guidelines": [
                "Collect security logs from every component in one place",
                "Alert on authentication failures, privilege changes and unusual egress",
                "Review alerts and access logs weekly",
            ],
            "compliance_requirements": [
                f"Baseline controls present: {controls.get('passed', 0)} of {controls.get('total', 0)}"
            ] if controls else [],
            "estimated_total_cost": f"${estimate_total_cost(recs):,} (indicative)",
            "implementation_timeline": estimate_timeline(recs),
            "risk_reduction": f"{reduction:.1f}%",
        },
        "changes_summary": healed["changes_summary"],
    }


# ==================== Service endpoints ====================

@app.get("/")
def read_root():
    return {
        "service": "InsightX Rule-Based Security API",
        "version": API_VERSION,
        "mode": "rule-based",
        "frameworks": ["OWASP Top 10 2021", "STRIDE", "MITRE ATT&CK"],
        "docs": "/docs",
    }


@app.get("/health")
def health_check():
    """Liveness: the process is up."""
    return {
        "status": "healthy",
        "mode": "rule-based",
        "llm_dependency": False,
        "version": API_VERSION,
        "frameworks": ["OWASP Top 10 2021", "STRIDE", "MITRE ATT&CK"],
    }


@app.get("/ready")
def readiness_check():
    """Readiness: the rule engines actually run."""
    probe = {
        "metadata": {},
        "nodes": [{"id": "probe", "type": "web_server", "name": "Probe", "properties": {"component_type": "web_server"}}],
        "connections": [],
        "network_zones": [],
    }
    scanner.scan_architecture(probe)
    # Honest about where rate limits and nonces are kept: "memory" means per instance only.
    return {"status": "ready", "attacks_modelled": len(attack_simulator.attack_catalog),
            "shared_store": store.describe()}


# ==================== Analysis ====================

@app.post("/api/analyze")
def analyze_architecture(request: ArchitectureRequest):
    """Analyse an architecture with the OWASP, STRIDE and MITRE ATT&CK rules."""
    assessment = scanner.scan_architecture(_arch_dict(request.architecture))
    return _analysis_response(assessment)


@app.post("/api/heal")
def heal_architecture(request: ArchitectureRequest):
    """Propose a hardened architecture and measure the risk reduction by re-scanning it."""
    return _heal_response(_arch_dict(request.architecture))


@app.post("/api/healing-report/pdf")
def healing_report_pdf(request: ArchitectureRequest):
    """PDF version of the hardening proposal for the given architecture."""
    architecture = _arch_dict(request.architecture)
    pdf = build_healing_report(architecture, _heal_response(architecture))
    return Response(
        content=pdf,
        media_type="application/pdf",
        headers={"Content-Disposition": 'attachment; filename="insightx-hardening-report.pdf"'},
    )


# ==================== Attack validation ====================

@app.post("/api/validate-attack")
def validate_attack(request: AttackRequest):
    """Decide whether a named attack is feasible against the architecture."""
    architecture = _arch_dict(request.architecture)
    attack_name = request.attack.attack_name
    assessment = scanner.scan_architecture(architecture)
    result = attack_simulator.validate_attack(attack_name, architecture, assessment)

    if not result.modelled:
        recommendation = f"'{attack_name}' has no rule model, so it cannot be evaluated."
    elif result.is_possible:
        recommendation = (
            f"{attack_name} is possible ({result.confidence * 100:.0f}% confidence). "
            f"{len(result.vulnerable_components)} component(s) are exposed. "
            "Add the recommended controls."
        )
    else:
        recommendation = f"{attack_name} is not feasible against this architecture as drawn."

    feasibility = "LOW"
    if result.is_possible:
        feasibility = "HIGH" if result.confidence >= 0.7 else "MEDIUM"

    return {
        "is_valid": result.modelled,
        "attack_id": request.attack.attack_id,
        "validation_timestamp": _now(),
        "can_proceed": result.is_possible,
        "attack_possible": result.is_possible,
        "modelled": result.modelled,
        "security_analysis": {
            "attack_feasibility": feasibility,
            "confidence_score": round(result.confidence * 100, 1),
            "vulnerability_assessment": {
                "vulnerable_components": result.vulnerable_components,
                "attack_surface": len(result.vulnerable_components),
                "exploitable_paths": result.attack_path,
                "severity": result.severity,
            },
            "reason": recommendation,
            "overall_security_level": {"LOW": "high", "MEDIUM": "medium", "HIGH": "low", "CRITICAL": "low"}.get(
                assessment.risk_score.risk_level, "medium"
            ),
            "vulnerability_score": assessment.risk_score.total_score,
            "affected_nodes": result.vulnerable_components,
            "recommended_actions": [control_label(c) or c for c in result.recommended_controls],
            "reasons": result.reasons,
            "mitre_techniques": result.mitre_techniques,
            "overall_risk_score": assessment.risk_score.total_score,
            "affected_owasp_categories": result.found_vulnerabilities[:5],
            "controls_present": result.blocking_controls,
            "recommended_controls": [control_label(c) or c for c in result.recommended_controls],
        },
        "missing_components": [control_label(c) or c for c in result.missing_controls],
        "recommendation": recommendation,
        "error_message": None if result.modelled else recommendation,
    }


@app.post("/api/correct-architecture")
def correct_architecture(request: AttackRequest):
    """Add the controls that block a named attack, then re-validate the result."""
    architecture = _arch_dict(request.architecture)
    attack_name = request.attack.attack_name
    assessment = scanner.scan_architecture(architecture)
    before = attack_simulator.validate_attack(attack_name, architecture, assessment)

    if not before.modelled:
        raise HTTPException(status_code=422, detail=f"'{attack_name}' has no rule model, so no correction can be derived")

    attack_def = attack_simulator.attack_catalog[attack_simulator.resolve_attack_name(attack_name)]
    corrected = correct_for_attack(
        architecture,
        missing_controls=before.missing_controls,
        vulnerable_component_ids=before.vulnerable_components,
        requires_encryption=bool(attack_def.get("requires_unencrypted")),
    )
    corrected_arch = {
        "metadata": corrected["metadata"],
        "nodes": corrected["nodes"],
        "connections": corrected["connections"],
        "network_zones": corrected["network_zones"],
    }
    after = attack_simulator.validate_attack(attack_name, corrected_arch)
    risk_after = scanner.scan_architecture(corrected_arch).risk_score.total_score
    total_changes = (
        len(corrected["added_components"]) + len(corrected["modified_components"]) + len(corrected["encrypted_connections"])
    )

    return {
        "original_architecture_id": assessment.architecture_id,
        "correction_timestamp": _now(),
        # "components" is the name the UI uses for nodes; both are returned.
        "new_architecture": {"id": corrected["id"], **corrected_arch, "components": corrected_arch["nodes"]},
        "change_summary": {
            "total_changes": total_changes,
            "added_components": corrected["added_components"],
            "modified_components": corrected["modified_components"],
            "removed_components": [],
            "added_connections": [],
            "encrypted_connections": corrected["encrypted_connections"],
            "security_improvements": corrected["security_improvements"],
            "mitigated_vulnerabilities": before.found_vulnerabilities,
            "architecture_changes": (
                f"Added {len(corrected['added_components'])} security component(s), hardened "
                f"{len(corrected['modified_components'])} existing component(s) and encrypted "
                f"{len(corrected['encrypted_connections'])} connection(s) against {attack_name}"
            ),
        },
        "attack_mitigation": {
            "attack_id": request.attack.attack_id,
            "attack_name": attack_name,
            "was_possible": before.is_possible,
            # Computed by re-running the validation on the corrected architecture.
            "prevented": not after.is_possible,
            "confidence": round(1.0 - after.confidence, 2),
            "mitigation_techniques": corrected["mitigation_techniques"],
            "security_controls_added": [c["label"] for c in corrected["added_components"]],
            "risk_score_before": assessment.risk_score.total_score,
            "risk_score_after": risk_after,
            "risk_reduction": f"{assessment.risk_score.total_score:.1f} -> {risk_after:.1f}",
            "remaining_reasons": after.reasons if after.is_possible else [],
        },
        "implementation_guidance": {
            "priority": "HIGH" if before.is_possible else "MEDIUM",
            "estimated_cost": estimate_cost_band(before.confidence * 10),
            "required_expertise": ["Security Architecture", "Network Security"],
            "deployment_steps": corrected["deployment_steps"],
        },
    }


# ==================== Attack simulation ====================

def _scenario_summary(scenario: Dict[str, Any]) -> Dict[str, Any]:
    return {**scenario, "affected_components": scenario.get("target_components", [])}


@app.get("/api/analysis-options")
def get_analysis_options():
    return {
        "options": [
            {"id": "regular", "name": "Security Analysis", "description": "OWASP, STRIDE and MITRE ATT&CK rule analysis",
             "icon": "shield", "available": True},
            {"id": "vm_attack", "name": "Attack Simulation", "description": "Model-based attack scenarios against the diagram",
             "icon": "target", "available": True},
            {"id": "combined", "name": "Combined Analysis", "description": "Security analysis plus the top attack scenarios",
             "icon": "zap", "available": True},
        ]
    }


@app.post("/api/vm-attack-scenarios")
def get_vm_attack_scenarios(request: ArchitectureRequest):
    """Attack scenarios applicable to this architecture."""
    architecture = _arch_dict(request.architecture)
    scenarios = [_scenario_summary(s) for s in EnhancedVMAttackEngine().get_attack_options(architecture)]
    return {
        "scenarios": scenarios,
        "total_count": len(scenarios),
        "architecture_id": str(architecture["metadata"].get("id") or architecture["metadata"].get("company_name") or "unknown"),
        "generated_at": _now(),
        "simulation_note": SIMULATION_NOTE,
    }


def _run_scenario(architecture: Dict[str, Any], scenario: Dict[str, Any], config: Dict[str, Any]) -> Dict[str, Any]:
    # A fresh engine per run: the engine keeps per-run state, so it must not be shared across requests.
    engine = EnhancedVMAttackEngine()
    started = _now()
    result = engine.execute_vm_attack_with_canvas_updates(architecture, scenario, config)
    canvas_state = result.get("canvas_state", {})

    compromised = [node_id for node_id, state in canvas_state.items() if state.get("status") == "compromised"]
    timeline: List[str] = []
    for phase in result.get("attack_phases", []):
        timeline.append(f"Phase {phase.get('phase_number')}: {phase.get('phase_name')}")
        for hit in phase.get("successful_compromises", []):
            vulns = ", ".join(v.get("vulnerability", "") for v in hit.get("vulnerabilities_exploited", [])) or "weak configuration"
            timeline.append(f"Compromised {hit.get('target_component')} via {vulns}")
        for miss in phase.get("failed_attempts", []):
            timeline.append(f"{miss.get('target')} held: {miss.get('reason')}")
    if not timeline:
        timeline.append("No attack phase applied to the components in this diagram")

    return {
        "execution_id": result.get("simulation_id", uuid.uuid4().hex),
        "status": "completed",
        "start_time": started,
        "end_time": _now(),
        "success": bool(compromised),
        "canvas_updates": {nid: st for nid, st in canvas_state.items() if st.get("status") != "safe"},
        "compromised_nodes": compromised,
        "attack_timeline": timeline,
        "simulation_note": SIMULATION_NOTE,
        "result": result,
    }


@app.post("/api/vm-attack-execute")
def execute_vm_attack(request: VMAttackRequest):
    """Run one attack scenario against the architecture (model-based simulation)."""
    architecture = _arch_dict(request.architecture)
    scenarios = EnhancedVMAttackEngine().get_attack_options(architecture)
    scenario = next((s for s in scenarios if s.get("id") == request.attack_id), None)
    if scenario is None:
        raise HTTPException(status_code=404, detail=f"Unknown attack scenario for this architecture: {request.attack_id}")

    outcome = {"attack_id": request.attack_id, **_run_scenario(architecture, scenario, request.config)}
    with _executions_lock:
        _executions[outcome["execution_id"]] = {
            "attack_id": request.attack_id,
            "status": outcome["status"],
            "progress": 100,
            "canvas_updates": outcome["canvas_updates"],
            "last_update": outcome["end_time"],
        }
        while len(_executions) > _MAX_EXECUTIONS:
            _executions.popitem(last=False)
    return outcome


@app.get("/api/vm-attack-status/{execution_id}")
def get_vm_attack_status(execution_id: str):
    """Status of a finished run. Runs are synchronous, so a known id is always completed."""
    with _executions_lock:
        record = _executions.get(execution_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Unknown execution id")
    return {"execution_id": execution_id, **record}


@app.post("/api/combined-analysis")
def perform_combined_analysis(request: ArchitectureRequest):
    """Rule analysis plus the first three attack scenarios."""
    architecture = _arch_dict(request.architecture)
    analysis = _analysis_response(scanner.scan_architecture(architecture))
    scenarios = EnhancedVMAttackEngine().get_attack_options(architecture)
    results = {s["id"]: _run_scenario(architecture, s, {"intensity": "medium"}) for s in scenarios[:3]}
    return {
        "analysis_type": "combined",
        "regular_analysis": analysis,
        "vm_attack_scenarios": {
            "total_scenarios": len(scenarios),
            "executed_scenarios": len(results),
            "scenarios": [_scenario_summary(s) for s in scenarios],
            "results": results,
        },
        "combined_risk_score": analysis["risk_assessment"]["total_score"],
        "combined_recommendations": {
            "immediate": analysis["recommendations"][:10],
            "vm_specific": [f"Mitigate: {s['name']}" for s in scenarios[:5]],
        },
        "simulation_note": SIMULATION_NOTE,
        "timestamp": _now(),
    }


# ==================== Optional AI features ====================

app.include_router(ai_features.build_router(scanner, Architecture, _arch_dict, _analysis_response))


# ==================== Starters and patterns ====================

@app.post("/api/generate-architecture")
def generate_architecture(request: ArchitectureGenerationRequest):
    """Starter architecture chosen by keyword from the prompt (template selection, not AI)."""
    starter = starter_architecture(request.prompt)
    architecture = starter["architecture"]
    arch_type = architecture["metadata"]["architecture_type"]
    matched = starter["matched_template"] is not None
    return {
        "success": True,
        "architecture": architecture,
        "generation_method": "template",
        "matched_template": starter["matched_template"],
        "message": (
            f"Loaded the {arch_type} starter template with {len(architecture['nodes'])} components."
            if matched else
            f"No specific template matched the prompt, so a generic web application starter "
            f"with {len(architecture['nodes'])} components was loaded."
        ),
    }


@app.post("/api/analyze-case-studies")
def analyze_case_studies(request: CaseStudyAnalysisRequest):
    """Illustrative breach patterns relevant to the diagram's component types."""
    nodes = request.nodes
    if request.architecture and isinstance(request.architecture.get("nodes"), list):
        nodes = request.architecture["nodes"]
    if len(nodes) > settings.max_nodes:
        raise HTTPException(status_code=422, detail=f"too many nodes (limit {settings.max_nodes})")

    component_types = []
    for node in nodes:
        if not isinstance(node, dict):
            continue
        data = node.get("data") if isinstance(node.get("data"), dict) else {}
        props = node.get("properties") if isinstance(node.get("properties"), dict) else {}
        component_types.append(
            props.get("component_type") or data.get("component_type") or data.get("type")
            or node.get("component_type") or node.get("type") or ""
        )
    return incident_patterns(component_types)


if __name__ == "__main__":
    logger.info("Starting InsightX API on http://%s:%s (docs at /docs)", settings.host, settings.port)
    uvicorn.run(app, host=settings.host, port=settings.port, log_level=settings.log_level.lower())
