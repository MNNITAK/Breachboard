"""
Architecture hardening: turns rule-engine findings into a proposed, more secure
architecture.

Two entry points:
- heal_architecture: general hardening driven by the OWASP findings.
- correct_for_attack: adds exactly the controls that the attack catalog says
  block one specific attack, then the caller re-validates the result so the
  "prevented" flag is computed rather than assumed.

A control is either a component placed on the diagram (a WAF, a SIEM) or a
practice recorded on the nodes it protects under properties.security_controls
(input validation, account lockout). Both are visible to the rule engines.

All output is deterministic: the same input always yields the same proposal.
"""

import copy
import hashlib
from typing import Any, Dict, List, Optional, Tuple

# control keyword -> (display name, component type from the UI registry, description, deployment steps)
COMPONENT_CONTROLS: Dict[str, Tuple[str, str, str, List[str]]] = {
    "firewall": ("Next-Generation Firewall", "firewall", "Perimeter traffic filtering with application control",
                 ["Place the firewall at the network edge", "Default-deny inbound, allow-list required ports"]),
    "waf": ("Web Application Firewall", "waf", "Filters injection and cross-site scripting at the HTTP layer",
            ["Deploy the WAF in front of web applications", "Enable the OWASP Core Rule Set", "Log and review blocked requests"]),
    "ids_ips": ("Intrusion Detection/Prevention System", "ids_ips", "Detects and blocks known attack traffic",
                ["Mirror or inline critical network segments", "Tune signatures and alert routing"]),
    "load_balancer": ("Application Load Balancer", "load_balancer", "Distributes traffic and absorbs load spikes",
                      ["Put the load balancer in front of web servers", "Configure health checks"]),
    "rate_limiter": ("API Gateway with Rate Limiting", "api_gateway", "Throttles abusive clients",
                     ["Define per-client request limits", "Return 429 with Retry-After"]),
    "api_gateway": ("API Gateway", "api_gateway", "Central authentication, validation and throttling for APIs",
                    ["Route all API traffic through the gateway", "Enforce authentication and schema validation"]),
    "cdn": ("Content Delivery Network", "cdn", "Absorbs volumetric traffic at the edge",
            ["Serve public content through the CDN", "Hide origin addresses"]),
    "ddos_protection": ("DDoS Protection Service", "cdn", "Scrubs volumetric and protocol attacks",
                        ["Enable always-on DDoS mitigation", "Set alerting thresholds"]),
    "vpn": ("VPN Gateway", "vpn_gateway", "Encrypted tunnel for administrative and site-to-site traffic",
            ["Require VPN for administrative access", "Use modern ciphers only"]),
    "mfa": ("Multi-Factor Authentication", "identity_provider", "Second factor for all interactive logins",
            ["Enforce MFA for every account", "Prefer phishing-resistant factors"]),
    "authentication": ("Identity Provider", "identity_provider", "Central authentication with SSO",
                       ["Integrate applications with the identity provider", "Disable local accounts"]),
    "rbac": ("Identity and Access Management (RBAC)", "identity_provider", "Role-based authorization",
             ["Define roles with least privilege", "Review role assignments regularly"]),
    "pam": ("Privileged Access Management", "privileged_access_management", "Vaults and brokers privileged sessions",
            ["Move admin credentials into the vault", "Record privileged sessions"]),
    "privileged_access_management": ("Privileged Access Management", "privileged_access_management",
                                     "Vaults and brokers privileged sessions",
                                     ["Move admin credentials into the vault", "Record privileged sessions"]),
    "encryption": ("Key Management Service", "secrets_manager", "Manages encryption keys and secrets",
                   ["Encrypt data at rest with managed keys", "Rotate keys on a schedule"]),
    "backup_system": ("Automated Backup System", "backup_server", "Scheduled, versioned backups",
                      ["Back up critical data stores", "Test restores regularly"]),
    "immutable_backup": ("Immutable Backup Vault", "backup_server", "Write-once backups that ransomware cannot alter",
                         ["Enable object lock on backup storage", "Keep an offline copy"]),
    "edr": ("Endpoint Detection and Response (EDR)", "endpoint_protection", "Detects and contains malicious behaviour on hosts",
            ["Deploy agents to servers and workstations", "Enable automatic isolation"]),
    "antivirus": ("Anti-Malware Protection", "endpoint_protection", "Blocks known malware on hosts",
                  ["Deploy to all endpoints", "Keep signatures current"]),
    "email_security": ("Email Security Gateway", "email_server", "Filters phishing and malicious attachments",
                       ["Route inbound mail through the gateway", "Enforce SPF, DKIM and DMARC"]),
    "dlp": ("Data Loss Prevention", "dlp_system", "Detects and blocks sensitive data leaving the network",
            ["Classify sensitive data", "Block unapproved transfers"]),
    "siem": ("Security Information and Event Management", "siem", "Central log collection, correlation and alerting",
             ["Forward logs from every component", "Create alerts for critical events"]),
    "monitoring": ("Security Monitoring", "monitoring_server", "Continuous monitoring of security events",
                   ["Collect metrics and security logs", "Define on-call alerting"]),
    "network_monitoring": ("Network Detection and Monitoring", "ids_ips", "Observes traffic for exfiltration and anomalies",
                           ["Monitor egress traffic volumes", "Alert on unusual destinations"]),
    "resource_monitoring": ("Resource Usage Monitoring", "monitoring_server", "Alerts on abnormal compute consumption",
                            ["Baseline CPU and memory usage", "Alert on sustained anomalies"]),
    "egress_filtering": ("Egress Filtering Firewall", "firewall", "Restricts outbound connections to approved destinations",
                         ["Default-deny outbound traffic", "Allow-list required destinations"]),
    "network_segmentation": ("Internal Segmentation Firewall", "firewall", "Separates network zones to stop lateral movement",
                             ["Split workloads into zones", "Allow only required inter-zone flows"]),
    "dns_filtering": ("DNS Filtering Resolver", "dns_server", "Blocks malicious and tunnelling domains",
                      ["Force all DNS through the resolver", "Block newly registered and known-bad domains"]),
    "secure_dns": ("Secure DNS Resolver", "dns_server", "Validating, encrypted DNS resolution",
                   ["Enable DNSSEC validation", "Use DNS over TLS for upstream queries"]),
    "cspm": ("Cloud Security Posture Management (CSPM)", "vulnerability_scanner", "Continuously checks cloud configuration",
             ["Connect all cloud accounts", "Fix critical misconfigurations first"]),
    "ueba": ("User Behaviour Analytics (UEBA)", "siem", "Flags unusual activity by insiders and compromised accounts",
             ["Baseline normal user behaviour", "Alert on deviations"]),
    "credential_monitoring": ("Credential Exposure Monitoring", "monitoring_server", "Detects leaked and reused credentials",
                              ["Check logins against breach corpora", "Force resets for exposed accounts"]),
    "iot_security": ("IoT Security Gateway", "firewall", "Isolates and inspects IoT device traffic",
                     ["Place devices in a dedicated zone", "Allow only required protocols"]),
    "runtime_security": ("Container Runtime Security", "endpoint_protection", "Detects malicious behaviour inside containers",
                         ["Deploy runtime sensors to every node", "Block privileged containers"]),
    "supply_chain_security": ("Software Supply Chain Scanner", "vulnerability_scanner", "Scans dependencies and build artefacts",
                              ["Scan dependencies on every build", "Fail builds on critical findings"]),
}

# Controls that are practices or settings rather than components. They are recorded
# on the nodes they protect. keyword -> (description, deployment step)
PRACTICE_CONTROLS: Dict[str, Tuple[str, str]] = {
    "input_validation": ("Validate and parameterise all input", "Use parameterised queries and schema validation"),
    "content_security_policy": ("Content Security Policy headers", "Send a strict Content-Security-Policy header"),
    "tls": ("TLS on every connection", "Enforce TLS 1.2+ and redirect plain HTTP"),
    "account_lockout": ("Account lockout after failed logins", "Lock or delay accounts after repeated failures"),
    "captcha": ("CAPTCHA on repeated failures", "Challenge clients after failed login attempts"),
    "patch_management": ("Timely patching", "Patch critical vulnerabilities within days"),
    "user_training": ("Security awareness training", "Run regular phishing simulations and training"),
    "least_privilege": ("Least-privilege access", "Remove unused permissions and standing admin rights"),
    "oauth": ("OAuth 2.0 / OIDC authorization", "Require scoped access tokens on every API call"),
    "api_key_management": ("Managed, rotated API keys", "Issue per-client keys and rotate them"),
    "security_context": ("Restricted container security context", "Run containers as non-root with a read-only filesystem"),
    "pod_security": ("Pod security standards", "Enforce the restricted pod security standard"),
    "code_signing": ("Signed build artefacts", "Sign artefacts and verify signatures at deploy time"),
    "sbom": ("Software bill of materials", "Generate and review an SBOM for every release"),
    "policy_as_code": ("Policy as code", "Enforce infrastructure policy in the deployment pipeline"),
    "security_groups": ("Restrictive security groups", "Allow only required ports between workloads"),
    "firmware_updates": ("Signed firmware updates", "Apply vendor firmware updates on a schedule"),
    "secure_cookies": ("Secure, HttpOnly session cookies", "Set Secure, HttpOnly and SameSite on session cookies"),
    "session_timeout": ("Session timeout", "Expire idle sessions"),
    "dnssec": ("DNSSEC", "Sign zones and validate responses"),
}

# Which finding keywords call for which control during general healing.
_HEAL_TRIGGERS: List[Tuple[Tuple[str, ...], str]] = [
    (("firewall",), "firewall"),
    (("waf", "injection"), "waf"),
    (("intrusion", "monitoring"), "ids_ips"),
    (("denial of service", "redundancy"), "load_balancer"),
    (("authentication",), "authentication"),
    (("encryption", "cryptographic"), "encryption"),
    (("backup", "integrity"), "backup_system"),
    (("logging", "siem"), "siem"),
]


def _stable_suffix(architecture: Dict[str, Any]) -> str:
    """Short id suffix derived from the node ids, so repeated runs give the same ids."""
    ids = ",".join(sorted(str(n.get("id", "")) for n in architecture.get("nodes", [])))
    return hashlib.sha1(ids.encode("utf-8")).hexdigest()[:8]


def _next_position(architecture: Dict[str, Any], index: int) -> Dict[str, float]:
    """Lay new nodes out in a row above the existing diagram."""
    xs = [n.get("position", {}).get("x", 0) for n in architecture.get("nodes", []) if isinstance(n.get("position"), dict)]
    ys = [n.get("position", {}).get("y", 0) for n in architecture.get("nodes", []) if isinstance(n.get("position"), dict)]
    left = min(xs) if xs else 100
    top = (min(ys) if ys else 200) - 160
    return {"x": left + index * 220, "y": top}


def _control_node(control: str, suffix: str, position: Dict[str, float]) -> Dict[str, Any]:
    name, component_type, description, _steps = COMPONENT_CONTROLS[control]
    return {
        "id": f"{control}_{suffix}",
        "type": component_type,
        "component_type": component_type,
        "name": name,
        "properties": {
            "component_type": component_type,
            "description": description,
            "category": "security",
            "tier": "security",
            "added_by": "insightx_hardening",
            "control": control,
        },
        "position": position,
    }


def _has_node_for(architecture: Dict[str, Any], control: str) -> bool:
    return any(n.get("properties", {}).get("control") == control for n in architecture.get("nodes", []))


def _encrypt_connections(architecture: Dict[str, Any]) -> List[str]:
    """Mark every unencrypted connection as encrypted. Returns the ids changed."""
    changed = []
    for conn in architecture.get("connections", []):
        props = conn.setdefault("properties", {})
        if not isinstance(props, dict):
            props = conn["properties"] = {}
        if props.get("encrypted"):
            continue
        props["encrypted"] = True
        protocol = str(props.get("protocol", "") or "")
        if protocol.lower() == "http":
            props["protocol"] = "HTTPS"
        elif not protocol:
            props["protocol"] = "TLS"
        changed.append(str(conn.get("id", f"{conn.get('source')}->{conn.get('target')}")))
    return changed


def heal_architecture(original: Dict[str, Any], finding_titles_for) -> Dict[str, Any]:
    """
    General hardening: add the controls the findings call for and encrypt all connections.

    finding_titles_for(architecture) returns the OWASP finding titles for an
    architecture. Adding a control can surface a finding that was masked before,
    so the proposal is re-scanned until it stops changing (a fixed point), which
    also makes healing an already-healed architecture a no-op.
    """
    healed = copy.deepcopy(original)
    suffix = _stable_suffix(original)
    modified = _encrypt_connections(healed)

    added: List[Dict[str, Any]] = []
    for _round in range(len(_HEAL_TRIGGERS) + 1):
        titles = [t.lower() for t in finding_titles_for(healed)]
        new_this_round = 0
        for keywords, control in _HEAL_TRIGGERS:
            if any(kw in title for kw in keywords for title in titles) and not _has_node_for(healed, control):
                node = _control_node(control, suffix, _next_position(original, len(added)))
                healed["nodes"].append(node)
                added.append(node)
                new_this_round += 1
        if not new_this_round:
            break

    metadata = healed.setdefault("metadata", {})
    if added or modified:
        metadata["security_level"] = "high"
        metadata["description"] = (
            f"Hardened architecture: {len(added)} security control(s) added, "
            f"{len(modified)} connection(s) encrypted"
        )

    improvements = [COMPONENT_CONTROLS[n["properties"]["control"]][2] for n in added]
    if modified:
        improvements.append(f"Encrypted {len(modified)} previously unencrypted connection(s)")

    return {
        "id": f"arch_healed_{suffix}",
        "metadata": metadata,
        "nodes": healed["nodes"],
        "connections": healed.get("connections", []),
        "network_zones": healed.get("network_zones", []),
        "changes_summary": {
            "components_added": len(added),
            "connections_modified": len(modified),
            "security_controls_added": [n["properties"]["component_type"] for n in added],
            "improvements": improvements,
        },
    }


def correct_for_attack(
    original: Dict[str, Any],
    missing_controls: List[str],
    vulnerable_component_ids: List[str],
    requires_encryption: bool,
) -> Dict[str, Any]:
    """
    Add the controls that block one attack.

    Component controls become new nodes. Practice controls are recorded on the
    vulnerable nodes (or on every node if none was identified).
    """
    corrected = copy.deepcopy(original)
    suffix = _stable_suffix(original)

    added_components: List[Dict[str, Any]] = []
    modified: Dict[str, Dict[str, Any]] = {}
    improvements: List[str] = []
    techniques: List[str] = []
    steps: List[str] = []
    unmapped: List[str] = []

    practice_targets = [
        n for n in corrected.get("nodes", []) if str(n.get("id")) in set(vulnerable_component_ids)
    ] or list(corrected.get("nodes", []))

    def record_change(node_id: str, change: str, reason: str) -> None:
        entry = modified.setdefault(node_id, {"id": node_id, "changes": [], "reason": reason})
        if change not in entry["changes"]:
            entry["changes"].append(change)

    new_index = 0
    for control in missing_controls:
        if control in COMPONENT_CONTROLS:
            name, component_type, description, control_steps = COMPONENT_CONTROLS[control]
            if not _has_node_for(corrected, control):
                node = _control_node(control, suffix, _next_position(original, new_index))
                corrected["nodes"].append(node)
                new_index += 1
                added_components.append({"id": node["id"], "type": component_type, "label": name, "reason": description})
            improvements.append(description)
            techniques.append(name)
            steps.extend(control_steps)
        elif control in PRACTICE_CONTROLS:
            description, step = PRACTICE_CONTROLS[control]
            for node in practice_targets:
                props = node.setdefault("properties", {})
                controls = props.setdefault("security_controls", [])
                if control not in controls:
                    controls.append(control)
                    record_change(str(node.get("id")), description, step)
            improvements.append(description)
            techniques.append(description)
            steps.append(step)
        else:
            unmapped.append(control)

    encrypted_connections: List[str] = []
    if requires_encryption:
        encrypted_connections = _encrypt_connections(corrected)
        if encrypted_connections:
            improvements.append(f"Encrypted {len(encrypted_connections)} previously unencrypted connection(s)")
            techniques.append("TLS on every connection")
            steps.append("Enforce TLS on every connection")

    return {
        "id": f"arch_corrected_{suffix}",
        "metadata": corrected.get("metadata", {}),
        "nodes": corrected["nodes"],
        "connections": corrected.get("connections", []),
        "network_zones": corrected.get("network_zones", []),
        "added_components": added_components,
        "modified_components": list(modified.values()),
        "encrypted_connections": encrypted_connections,
        "security_improvements": improvements,
        "mitigation_techniques": techniques,
        "deployment_steps": steps,
        "unmapped_controls": unmapped,
    }


def estimate_cost_band(cvss_score: float) -> str:
    """Rough order-of-magnitude cost band. An estimate, not a quote."""
    if cvss_score >= 9.0:
        return "$$$$ (roughly $50,000 - $100,000)"
    if cvss_score >= 7.0:
        return "$$$ (roughly $20,000 - $50,000)"
    if cvss_score >= 4.0:
        return "$$ (roughly $5,000 - $20,000)"
    return "$ (roughly $1,000 - $5,000)"


def estimate_total_cost(recommendations: List[Dict[str, Any]]) -> int:
    cost_map = {"CRITICAL": 75000, "HIGH": 35000, "MEDIUM": 12500, "LOW": 3000}
    return sum(cost_map.get(rec.get("priority", "MEDIUM"), 10000) for rec in recommendations[:10])


def estimate_timeline(recommendations: List[Dict[str, Any]]) -> str:
    critical = sum(1 for r in recommendations if r.get("priority") == "CRITICAL")
    high = sum(1 for r in recommendations if r.get("priority") == "HIGH")
    if critical > 5:
        return "6-12 months"
    if critical > 0 or high > 10:
        return "3-6 months"
    return "1-3 months"


def control_label(control: str) -> Optional[str]:
    if control in COMPONENT_CONTROLS:
        return COMPONENT_CONTROLS[control][0]
    if control in PRACTICE_CONTROLS:
        return PRACTICE_CONTROLS[control][0]
    return None
